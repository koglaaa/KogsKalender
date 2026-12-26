/* ---- Life, next week: review, writing to Google, taking it back; the view itself ----
   nwApply()          the only place that writes the draft: reads Google again, goes back to the review when something
                      new is in the way, then writes one block after the other and stores each result. A block that
                      failed is looked up before it is tried again, so a retry never makes a second copy.
   nwTakeBack(ids)    removes exactly the events that were created, their sessions and task links
   nwBook(goal,s,e)   one session outside a draft (LF_ACT.schedule: data-goal, data-s, data-e in ms)
   LF_ACT.planweek    opens the view; data-week (a Monday) is optional
   A cooking block writes its eventId into its batch of _mw_<week>. */

/* ---------- one event ---------- */
const nwErrText = (e) => (e?.said ? e.message : e?.code ? errText(e) : e?.message || "Google did not answer.");
/* more: further fields of the event, such as location → {eventId, cal} */
async function nwCreate({ name, cat = "Privat", s, e, more = {} }) {
  const ids = await getCalIds(),
    cal = calFor(ids, cat);
  const r = await createEvent({
    ...{ summary: name, calendarId: cal, startTime: iso(new Date(s)), endTime: iso(new Date(e)) },
    description: APPMARK,
    ...more,
  });
  const eventId = evIdOf(r);
  if (!eventId) throw { message: "Google did not confirm the event.", said: true };
  return { eventId, cal };
}
/* the task's own block, linked as everywhere in the app; a past block of the task stays where it is */
/* one session of a long task becomes a part of it, as in the part planner. The first one also keeps what gets no time
   this week as a part of its own, so that the estimate stays true */
async function nwCreatePart(op) {
  const it = items.get(op.taskId);
  if (!it || it.done) throw { message: "The task is done or deleted.", said: true };
  const minutes = (op.e - op.s) / LW_MIN,
    chosen = nw.ops.filter((o) => o.taskId === op.taskId && !nwIsOff(o)),
    make = (id, title, effort) => ({ ...{ title, effort, cat: it.cat, due: it.due || "", time: it.time || "", flexible: !!it.flexible }, ...{ note: "", done: false, created: Date.now(), repeat: "", subs: [], parent: it.id, id } });
  let child = op.childId || "",
    more = {};
  if (!child) {
    const first = !chosen.some((o) => o.childId),
      left = Math.round((op.total || 0) - lfSum(chosen.map((o) => (o.e - o.s) / LW_MIN))),
      lines = [[(child = col.doc().id), op.name, `Part ${op.part} of ${op.parts}`, minutes]];
    if (first && left >= 15) lines.push([(more.restId = col.doc().id), it.title + " (rest)", "Remaining work", left]);
    for (const [id, title, , effort] of lines) if (!(await put(id, bare(make(id, title, effort))))) throw { message: "The part could not be stored.", said: true };
    const subs = [...nwSubsOf(it), ...lines.map(([id, , t]) => ({ t, child: id }))];
    if (!(await patch(it.id, { subs, effort: 0 }))) {
      await delDocs(lines.map((x) => x[0]));
      throw { message: "The task could not be split.", said: true };
    }
    nwSubs.set(it.id, { subs, at: Date.now() });
    if (first) more.wasEffort = +it.effort || 0;
    more.childId = child;
  }
  try {
    const { eventId, cal } = await nwCreate(op);
    return { eventId, cal, more };
  } catch (e) {
    throw Object.assign(e instanceof Error || typeof e === "object" ? e : {}, { more });
  }
}
/* the part goes with its block; without parts the task has its own estimate again */
async function nwDropPart(op) {
  const it = items.get(op.taskId),
    gone = [op.childId, op.restId].filter(Boolean);
  if (op.wasEffort) nwPartsEffort.set(op.taskId, op.wasEffort);
  if (it) {
    const subs = nwSubsOf(it).filter((s) => !gone.includes(s.child)),
      effort = !subs.some((s) => s.child) && nwPartsEffort.get(op.taskId);
    if (!(await patch(it.id, { subs, ...(effort && { effort }) }))) return false;
    nwSubs.set(it.id, { subs, at: Date.now() });
  }
  await delDocs(gone);
  return true;
}
const nwPartsEffort = new Map();
/* the parts as they were just stored: the snapshot with them may still be on its way */
const nwSubs = new Map();
const nwSubsOf = (it) => {
  const x = nwSubs.get(it.id);
  return x && Date.now() - x.at < 20000 ? x.subs : it.subs || [];
};
/* an event that is there already goes to its new time */
async function nwMoveEvent({ mv }, s, e) {
  await mcp.callTool(GC, "update_event", { eventId: mv.eventId, calendarId: mv.calId, startTime: iso(new Date(s)), endTime: iso(new Date(e)), notificationLevel: "NONE" });
  return { eventId: mv.eventId, cal: mv.calId };
}
async function nwCreateTask(op) {
  if (op.parts > 1) return nwCreatePart(op);
  const it = items.get(op.taskId);
  if (!it || it.done) throw { message: "The task is done or deleted.", said: true };
  if (it.plan && parseDT(it.plan.end) > new Date()) throw { message: "The task has a block already.", said: true };
  const plan = await placeBlock({ ...it, plan: null }, new Date(op.s), new Date(op.e));
  return { eventId: plan.eventId, cal: plan.calId, was: it.plan || null };
}
const nwPlanOf = (op) => ({
  ...{ eventId: op.eventId, calId: op.calId, start: pKey(new Date(op.s)), end: pKey(new Date(op.e)) },
});
async function nwLinkMoved({ mv, goalId }, s, e) {
  const ok = await linkTimes(mv.eventId, new Date(s), new Date(e)),
    old = goalId && lfSessions().find((x) => x.id === mv.eventId);
  if (!old) return ok;
  const { id, ...fields } = old;
  return (await lfSessionSet(mv.eventId, { ...fields, s, e })) && ok;
}
async function nwBatch(s, op, eventId) {
  /* cooked on the Sunday before, a dish stands with the week it is for. All dishes of one session share the block */
  const id = lmvBatches().get(op.batchId)?.doc || "_mw_" + s.key,
    week = lmvWeek(id),
    own = week.batches[op.batchId];
  if (!own) return true;
  const batches = { ...week.batches };
  for (const [k, b] of Object.entries(batches)) if (b && (k === op.batchId || (own.ses && b.ses === own.ses))) batches[k] = { ...b, eventId };
  return lfSaveDoc(id, { batches });
}
/* what belongs to the new event inside the app: the session, the task, the batch */
async function nwLink(s, op) {
  if (op.mv) return nwLinkMoved(op, op.s, op.e);
  if (op.goalId) {
    const fields = { g: op.goalId, s: op.s, e: op.e, cal: op.calId, cat: op.cat, state: "planned" };
    return lfSessionSet(op.eventId, op.step ? { ...fields, step: op.step } : fields);
  }
  if (op.taskId) return patch(op.childId || op.taskId, { plan: nwPlanOf(op), planGone: null, lastPlan: null });
  return op.batchId ? nwBatch(s, op, op.eventId) : true;
}

/* ---------- applying ---------- */
const nwSet = (s, id, fields) => {
  s.ops = s.ops.map((o) => (o.id === id ? { ...o, ...fields } : o));
};
const nwIsOff = (o) => nw.answers.off.includes(o.id);
/* the blocks this click would write */
const nwChosen = () =>
  nw.ops.filter((o) => o.status !== "saved" && !nwIsOff(o) && (o.kind !== "rest" || nw.answers.restCal));
async function nwWriteOne(s, id) {
  s.run.at = id;
  lfDraw();
  const op = () => s.ops.find((o) => o.id === id);
  try {
    if (!op().eventId) {
      const o = op(),
        { eventId, cal, was, more } = await (o.mv ? nwMoveEvent(o, o.s, o.e) : o.taskId ? nwCreateTask(o) : nwCreate(o));
      nwSet(s, id, { eventId, calId: cal, ...(was && { was }), ...more });
    }
    const linked = await nwLink(s, op());
    nwSet(
      s,
      id,
      linked ? { status: "saved", err: null } : { err: "It is in the calendar, but could not be linked here." },
    );
  } catch (e) {
    console.error(e);
    nwSet(s, id, { err: nwErrText(e), ...e?.more });
  }
  s.run.done++;
  s.dirty = true;
  await nwSave(s);
}
/* a new event in the way: nothing is written, the review shows it */
function nwBackToReview(s, changed) {
  const { op, conflicts } = changed[0],
    more = changed.length > 1 ? ` ${changed.length - 1} more blocks are affected.` : "";
  s.run = null;
  s.step = "review";
  s.msg = `Your calendar has changed: ${op.name} (${nwWhen(op)}) ${nwHitText(conflicts[0])}.${more} Nothing was written.`;
  s.jump = true;
}
/* → the ids to write, or null when there is something new to decide */
async function nwCheck(s, ids) {
  const fresh = await nwFresh(lfParse(s.week), lfParse(lfAdd(s.week, 7)));
  s.ops = lwReconcile(s.ops, fresh).map((o) =>
    o.eventId && o.status === "saved" && ids.includes(o.id) ? nwFound(o, fresh) : o,
  );
  const mine = s.ops.filter(
    (o) => ids.includes(o.id) || o.status === "saved" || (o.kind === "rest" && !s.answers.off.includes(o.id)),
  );
  const moving = mine.filter((o) => o.mv && !o.eventId),
    left = fresh.filter((x) => !moving.some((o) => o.mv.eventId === x.id));
  const { changed } = lwRevalidate(mine, left, { now: Date.now(), keepfree: s.answers.keepfree, blocksFor: nwBlocksFor });
  for (const op of moving.filter((o) => ids.includes(o.id))) {
    const now = fresh.find((x) => x.id === op.mv.eventId);
    /* there already: a move whose answer got lost */
    if (now && now.s === op.s && now.e === op.e) continue;
    if (!now || now.s !== op.mv.s || now.e !== op.mv.e) changed.push({ op, conflicts: [{ type: "moved", name: op.name, min: 0 }] });
  }
  const bad = changed.filter((c) => ids.includes(c.op.id));
  if (!bad.length) return ids;
  await refreshCalendar();
  nwBackToReview(s, bad);
  return null;
}
/* found again in Google after a lost answer: it still has to be linked here */
const nwFound = (o, fresh) => {
  const cat = fresh.find((x) => x.id === o.eventId)?.cat || o.cat;
  const plan = items.get(o.taskId)?.plan;
  const more = { status: "failed", calId: calIds[cat], err: "It is in the calendar, but not linked here yet." };
  return { ...o, ...more, ...(plan && plan.eventId !== o.eventId && { was: plan }) };
};
/* the calendar shows a block whose answer got lost: from now on it is that event and cannot be moved away from it,
   which would leave a copy behind */
function nwAdoptLost() {
  if (nw.run || !nw.ops.some((o) => o.status === "failed" && !o.eventId) || !nwCal().ok) return;
  const busy = nwBusy(),
    ops = lwReconcile(nw.ops, busy);
  if (ops.every((o, i) => o.eventId === nw.ops[i].eventId)) return;
  nw.ops = ops.map((o, i) => (o.eventId && !nw.ops[i].eventId ? nwFound(o, busy) : o));
  Object.assign(nw, { undo: [], redo: [] });
  nwTouch();
}
async function nwApply() {
  const s = nw,
    ctx = nwCtx(),
    ids = nwChosen().map((o) => o.id);
  if (s.run || nwBlockedBy(ctx)) return;
  clearTimeout(nwSaveT);
  s.run = { ids, done: 0, at: "", n: ids.length };
  s.msg = "";
  s.say = null;
  lfDraw();
  try {
    if (!(await nwCheck(s, ids))) return;
    /* "failed" until proven otherwise: when the window closes in between, the next try looks the event up first */
    const before = s.ops;
    for (const id of ids) nwSet(s, id, { status: "failed", err: "Not confirmed yet." });
    s.dirty = true;
    if (!(await nwSave(s))) {
      s.ops = before;
      s.msg = "Your plan could not be saved, so nothing was added to your calendar.";
      return;
    }
    /* moves first: they make the room that new blocks may need */
    const plan = lwApplyPlan(s.ops)
        .sort((a, b) => !!b.op.mv - !!a.op.mv)
        .map((x) => x.opId),
      relink = ids.filter((id) => !plan.includes(id));
    for (const id of [...relink, ...plan.filter((x) => ids.includes(x))]) await nwWriteOne(s, id);
    nwFinish(s, ids);
  } catch (e) {
    console.error(e);
    s.msg = `Your calendar could not be read again, so nothing was written. ${nwErrText(e)}`;
  } finally {
    s.run = null;
    lfDraw();
  }
}
function nwFinish(s, ids) {
  const now = s.ops.filter((o) => ids.includes(o.id)),
    saved = now.filter((o) => o.status === "saved"),
    failed = now.length - saved.length;
  s.answers.last = [...new Set([...(s.status === "part" ? s.answers.last || [] : []), ...saved.map((o) => o.id)])];
  s.status = failed ? "part" : "applied";
  /* what is written is not a draft any more; it is taken back with its own Undo */
  Object.assign(s, { undo: [], redo: [], jump: true, step: failed ? "review" : "done", dirty: true });
  nwSave(s);
  refreshCalendar();
  const undo = s.answers.last;
  if (failed) return toast(`${saved.length} added, ${failed} failed. You can try the failed ones again.`, null, 9000);
  /* the week may have been opened again since */
  const back = () => nwTakeBack(nw?.key === s.key ? nw : s, undo);
  toast(`${lfCount(undo.length, "blocks")} ${saved.every((o) => o.mv) ? "moved in" : "added to"} your calendar`, back, 10000);
}
LF_ACT.nwApply = () => nwApply();

/* ---------- taking it back ---------- */
/* true when the event and everything linked to it is gone; the links go first: the app would take a missing event of
   a task for one deleted by hand, and a session without its event would count as planned for ever */
async function nwUnmake(s, op) {
  if (op.mv) {
    try {
      /* moved again since, by hand or on the phone: that time counts */
      const now = (await nwFresh(lfParse(s.week), lfParse(lfAdd(s.week, 7)))).find((x) => x.id === op.eventId);
      if (now?.s !== op.s || now.e !== op.e) return false;
      await nwMoveEvent(op, op.mv.s, op.mv.e);
    } catch (e) {
      console.error(e);
      return false;
    }
    return !!(await nwLinkMoved(op, op.mv.s, op.mv.e));
  }
  if (op.childId) return (await deleteOld(op.eventId, op.calId)) && nwDropPart(op);
  const task = op.taskId && items.get(op.taskId),
    linked = task?.plan?.eventId === op.eventId;
  if (linked && !(await patch(op.taskId, { plan: op.was || null }))) return false;
  const session = lfFind("b_", op.eventId),
    unlinked = session && (await lfSessionSet(op.eventId, null));
  if (session && !unlinked) return false;
  if (!(await deleteOld(op.eventId, op.calId))) {
    if (linked) await patch(op.taskId, { plan: nwPlanOf(op) });
    if (unlinked) await unlinked.undo();
    return false;
  }
  if (op.batchId) await nwBatch(s, op, null);
  return true;
}
async function nwTakeBack(s, ids) {
  if (s.run) return;
  s.run = { ids, done: 0, at: "", n: ids.length, back: true };
  if (nw === s) lfDraw();
  const left = [];
  try {
    await getCalIds();
    for (const op of s.ops.filter((o) => ids.includes(o.id) && o.eventId)) {
      if (await nwUnmake(s, op)) nwSet(s, op.id, { ...{ status: "draft", eventId: null, calId: null, was: null, err: null }, ...(op.childId && { childId: null, restId: null, wasEffort: null }) });
      else left.push(op);
      s.run.done++;
    }
  } catch (e) {
    console.error(e);
    left.push(...s.ops.filter((o) => ids.includes(o.id) && o.eventId));
  }
  s.run = null;
  /* what is gone is gone, whatever another window has stored meanwhile */
  s.at = Date.now();
  s.answers.last = left.map((o) => o.id);
  /* an older state would call the removed blocks written */
  Object.assign(s, { undo: [], redo: [], step: "review", status: left.length ? "part" : "draft" });
  Object.assign(s, { jump: true, dirty: true });
  await nwSave(s);
  await refreshCalendar();
  lfDraw();
  if (left.length)
    toast(
      left.every((o) => o.mv)
        ? `Not moved back: ${nwList(left.map((o) => o.name))}. The time was changed since, or Google did not answer.`
        : `Still in your calendar: ${nwList(left.map((o) => o.name))}. Please delete it there.`,
      null,
      12000,
    );
  else if (s.ops.some((o) => ids.includes(o.id) && !o.mv)) toast("Removed from your calendar again. The blocks are still in your plan.");
  else toast("Back at the old times. The new times are still in your plan.");
}
LF_ACT.nwTakeBack = () => nwTakeBack(nw, nw.answers.last || []);

/* ---------- the review ---------- */
/* why the draft cannot be written now, "" when it can */
function nwBlockedBy(ctx) {
  if (!ctx.cal.ok) return ctx.cal.off ? "The calendar is not connected, so nothing can be added." : ctx.cal.text;
  const list = nwChosen(),
    bad = list.filter((o) => nwHits(ctx, o).length).length;
  if (!list.length) return nw.ops.some(nwOpen) ? "Nothing is ticked." : "There are no new blocks.";
  return bad ? "Some blocks overlap. Move them or keep both." : "";
}
const NW_GROUPS = [
  ["tasks", "Tasks", (o) => !!o.taskId || !!o.step],
  ["goals", "Goals", (o) => !!o.goalId && !o.step],
  ["rest", "Everything else", (o) => !o.goalId && !o.taskId && !o.step],
];
/* ticks or unticks many at once */
function nwOffAll(ids, on) {
  nwDo(() => {
    const rest = nw.answers.off.filter((x) => !ids.includes(x));
    nw.answers.off = on ? rest : [...rest, ...ids];
  });
}
LF_ACT.nwOffDay = (f) => nwOffAll(nw.ops.filter((o) => nwOpen(o) && lfYmd(o.s) === f.dataset.d).map((o) => o.id), f.checked);
LF_ACT.nwOffKind = (f) => nwOffAll(nw.ops.filter((o) => nwOpen(o) && NW_GROUPS.find((g) => g[0] === f.dataset.k)[2](o)).map((o) => o.id), f.checked);
const nwBoxOf = (lf, data, list, label) => `<label class="nwCk"><input type="checkbox" data-lfc="${lf}"${lfData(data)}${list.some((o) => !nwIsOff(o)) ? " checked" : ""}${nw.run ? " disabled" : ""}>${label}</label>`;
const NW_WORDS = { cook: "cooking", shop: "shopping", task: "task", rest: "kept free", event: "event" };
function nwOf(ctx, o) {
  if (o.mv) return `moves here from ${nwWhen(o.mv)}`;
  if (o.kind !== "session") return NW_WORDS[o.kind] || "";
  return o.step ? `step of ${lfGoal(o.goalId)?.name || "a goal"}` : `session of ${effTxt((o.e - o.s) / 6e4)}`;
}
function nwRowState(o) {
  if (nw.run?.at === o.id) return '<em class="nwSt">adding …</em>';
  if (o.status === "saved") return '<em class="nwSt ok">✓ in the calendar</em>';
  if (o.status === "failed" && !nw.run) return `<em class="nwSt bad">failed</em>`;
  return "";
}
function nwReviewRow(ctx, o) {
  const hits = nwHits(ctx, o),
    saved = o.status === "saved",
    id = esc(o.id);
  const box = saved
    ? '<i class="nwTick" aria-hidden="true">✓</i>'
    : `<input type="checkbox" data-lfc="nwOff" data-op="${id}" aria-label="Add ${esc(o.name)}, ${esc(nwWhen(o))}"${nwIsOff(o) ? "" : " checked"}${nw.run ? " disabled" : ""}>`;
  const allowed = (ctx.conf.get(o.id) || []).some((c) => c.ok) ? " · overlap allowed" : "";
  const err = o.status === "failed" && !nw.run ? o.err || "Not written." : hits.map(nwHitText).join(", ");
  const small =
    err && !nwIsOff(o)
      ? `<small class="red">${esc(err[0].toUpperCase() + err.slice(1))}</small>`
      : `<small>${esc(nwOf(ctx, o) + allowed + (o.mv ? "" : ` · ${o.cat || "Privat"} calendar`))}</small>`;
  const fix = hits.length && !nwIsOff(o) && !nw.run ? nwFixes(hits, id) : "";
  return `<li class="${hits.length && !nwIsOff(o) ? "clash" : ""}">${box}<time>${nwClock(o.s)}–${nwClock(o.e)}</time><span><b>${esc(o.name)}</b>${small}</span>${fix}${nwRowState(o)}</li>`;
}
const nwFixes = (hits, id) =>
  `<span class="nwFx"><button type="button" class="tb" data-lf="nwElse" data-op="${id}">Find another time</button>${hits.some((c) => c.type === "past") ? "" : `<button type="button" class="tb" data-lf="nwAllow" data-op="${id}">Keep both</button>`}</span>`;
LF_ACT.nwOff = (f) =>
  nwDo(() => {
    const off = nw.answers.off.filter((x) => x !== f.dataset.op);
    nw.answers.off = f.checked ? off : [...off, f.dataset.op];
  });
/* the next free time for a block that is in the way */
LF_ACT.nwElse = (b) => {
  const ctx = nwCtx(),
    op = nw.ops.find((o) => o.id === b.dataset.op),
    goal = ctx.goals.find((g) => g.id === op.goalId);
  const q = {
    ...nwAsked(
      ctx,
      nw.ops.filter((o) => o !== op),
    ),
    minutes: (op.e - op.s) / 6e4,
    max: 1,
    after: ctx.now,
  };
  const shops =
    op.kind === "shop" &&
    ctx.windows.filter((w) => lwShopNote(w.d) !== "closed").map((w) => ({ d: w.d, ...NW_SHOP_HOURS }));
  const task = items.get(op.taskId),
    until = task?.due && task.due >= lfToday() ? lwAt(task.due, 1440) : null;
  if (op.mv) q.after = Math.max(q.after, op.mv.e);
  const extra = {
    goalId: op.goalId,
    prefs: goal?.prefs,
    spread: true,
    distinct: goal?.distinct,
    avoid: nw.answers.avoid?.[op.goalId],
  };
  const [slot] = lwSlots({ ...q, ...extra, until, ...(shops && { windows: shops }) });
  if (!slot) return toast("There is no other free time of this length this week.");
  nwMove(op.id, slot.s, slot.e);
};
function nwCoverage(ctx) {
  return ctx.goals
    .filter((g) => g.target > 0)
    .map((g) => {
      const n = g.have + nwChosen().filter((o) => o.goalId === g.id && !o.eventId).length;
      return `${g.name} ${lfNum(Math.min(n, 99))}/${g.target}`;
    })
    .join(" · ");
}
function nwReviewFacts(ctx) {
  const chosen = nwChosen().filter((o) => o.kind !== "rest"),
    load = lwLoad(ctx.busy, chosen, ctx.windows),
    top = [...load.days].sort((a, b) => b.busyMin + b.opMin - a.busyMin - a.opMin)[0];
  const facts = [
    [
      "Time",
      `${hTxt(load.busyMin) || "0 h"} appointments, ${hTxt(load.opMin)} new, ${hTxt(ctx.cap.open) || "0 h"} free. Busiest day: ${lfDayText(top.d)} with ${hTxt(top.busyMin + top.opMin)}`,
    ],
  ];
  const cover = nwCoverage(ctx);
  if (cover) facts.push(["Your goals", cover]);
  const flex = nwFlexible(ctx);
  if (flex.length) facts.push(["Optional", flex.map((x) => x.name + (x.n > 1 ? " ×" + x.n : "")).join(", ") + ", no time is set"]);
  const next = nwTaskList().filter((t) => t.pick === "next");
  if (next.length) facts.push(["Next week", next.map((t) => t.name).join(", ")]);
  const rest = nw.ops.filter((o) => o.kind === "rest" && nwOpen(o)),
    kept = ctx.keepfree.map((k) => lfDayText(k.d));
  if (!nw.answers.restCal && (rest.length || kept.length))
    facts.push([
      "Kept free",
      [...rest.map((o) => lfDayText(lfYmd(o.s))), ...kept].join(", ") + ", not added to your calendar",
    ]);
  return facts;
}
function nwReviewHtml(ctx) {
  const list = nw.ops.filter((o) => o.kind !== "rest" || nw.answers.restCal || !nwOpen(o)),
    days = nwDays().filter((d) => list.some((o) => lfYmd(o.s) === d));
  const groups = days.map((d) => {
    const rows = list.filter((o) => lfYmd(o.s) === d);
    const open = rows.filter(nwOpen);
    return `<h4>${open.length > 1 ? nwBoxOf("nwOffDay", { d }, open, lfDayText(d)) : lfDayText(d)}</h4><ul class="nwRv">${rows.map((o) => nwReviewRow(ctx, o)).join("")}</ul>`;
  });
  const kinds = NW_GROUPS.map(([k, label, is]) => [k, label, list.filter((o) => nwOpen(o) && is(o))]).filter((x) => x[2].length).map(([k, label, l]) => nwBoxOf("nwOffKind", { k }, l, `${label} (${l.length})`)),
    needs = nwNeeds(ctx).filter(([text]) => !/\|.*(overlaps|in the past)/.test(text));
  const facts = nwFactsHtml(nwReviewFacts(ctx));
  if (!nw.ops.some((o) => o.kind !== "rest") && !nwChosen().length)
    return nwCard(
      "No new blocks yet",
      "Your calendar stays as it is, unless you add something.",
      `<div class="nwAs">${nwBtn("nwQs", "Back to planning", "", {}, "pri")}${nwBtn("nwStep", "Finish without changes", "your calendar stays as it is", { q: "done" })}</div>${facts}`,
    );
  const head = nw.msg ? `<p class="nwWarn" role="alert">${esc(nw.msg)}</p>` : "";
  return `<section class="nwC" tabindex="-1" aria-labelledby="nwCt"><h3 id="nwCt">${nw.ops.some((o) => nwOpen(o) && o.mv) ? "Check the new times" : "Check your week"}</h3><p>Only ticked blocks are added to your Google calendar.</p>${head}${kinds.length > 1 ? `<div class="nwKs">${kinds.join("")}</div>` : ""}${nwNeedsHtml(needs)}${groups.join("")}${facts}</section>`;
}
function nwDoneHtml(ctx) {
  const saved = nw.ops.filter((o) => o.status === "saved"),
    last = nw.answers.last || [];
  const rows = saved
    .map(
      (o) =>
        `<li><i class="nwTick" aria-hidden="true">✓</i><time>${nwWhen(o)}</time><span><b>${esc(o.name)}</b></span></li>`,
    )
    .join("");
  if (!saved.length)
    return nwCard(
      "Your week stays as it is",
      "Nothing was added to your calendar.",
      `<div class="nwAs">${nwBtn("nwQs", "Back to planning", "", {}, "pri")}${nwBtn("nwCalendar", "Go to the calendar")}</div>`,
    );
  const goals = nwCoverage(ctx);
  const text = `${lfCount(saved.length, "blocks")}, ${hTxt(saved.reduce((m, o) => m + (o.e - o.s) / 6e4, 0))}, in your Google calendar.${goals ? " Your goals: " + goals + "." : ""}`;
  const open = nw.ops.some((o) => nwOpen(o) && o.kind !== "rest");
  const answers = [
    nwBtn("nwCalendar", "Go to the calendar", "", {}, "pri"),
    open
      ? nwBtn("nwOn", "Continue planning", "")
      : nwBtn("nwReplan2", "Something came up", "move blocks to other times"),
    last.length
      ? nwBtn(
          "nwTakeBack",
          `Undo: remove ${last.length === 1 ? "this block" : `these ${last.length} blocks`} again`,
          saved.every((o) => o.mv) ? "back to their old times" : "your other appointments stay",
        )
      : "",
  ];
  return nwCard(
    saved.every((o) => o.mv) ? "The blocks have new times" : "Your week is planned",
    text,
    `<div class="nwAs">${answers.join("")}</div><ul class="nwRv nwDn">${rows}</ul>`,
  );
}
LF_ACT.nwReplan2 = () => nwGoTo("replan");
LF_ACT.nwCalendar = () => {
  anchor = lfParse(nw.week);
  setTab("plan");
};

/* ---------- the view ---------- */
function nwBarHtml(ctx) {
  const next = lfAdd(nw.week, 7),
    prev = lfAdd(nw.week, -7),
    now = nwThisWeek(),
    off = nw.run ? " disabled" : "";
  const go = (week, text, label, on) =>
    `<button type="button" class="tb${nw.week === week ? " on" : ""}" data-lf="nwWeek" data-week="${week}"${on ? "" : " disabled"}${label ? ` aria-label="${label}"` : ""}>${text}</button>`;
  return `<span class="nwNav">${go(prev, "‹", "Week before", prev >= now && !off)}${go(now, "This week", "", !off)}${go(lfAdd(now, 7), "Next week", "", !off)}${go(next, "›", "Week after", next <= lfAdd(now, NW_AHEAD * 7) && !off)}</span>`;
}
function nwCalPanel(ctx, step) {
  const look = nwLook(),
    hours = look === "hours",
    keys = `<span class="lfKey nwK"><i class="a"></i>in the calendar</span><span class="lfKey nwK"><i class="b"></i>planned</span><span class="lfKey nwK"><i class="c">!</i>overlap</span><span class="lfKey nwK">${NW_LOCK} stays here</span>`;
  const state = ctx.cal.ok
    ? ""
    : `<span class="nwOffl${ctx.cal.off ? " off" : ""}" role="status">${esc(ctx.cal.text)}</span>`;
  return lfPanel("nwCalP", {
    scroll: true,
    title: nwSpanText(nw.week),
    sub: "week " + +nw.key.slice(-2),
    actions: `${state}${nwLookHtml()}${nwBarHtml(ctx)}`,
    body: ({ hours: nwGridHtml, changes: nwChangesHtml }[look] || nwDaysHtml)(ctx, (nwGhosts = nw.run ? [] : nwPreview(ctx, step))),
    foot: `${hours ? keys + '<span class="lfSp"></span>' : ""}<span>${tzNote() ? "This device is not on Vienna time" : hours ? nw.step === "self" ? "Click a free time to fill it" : "Drag a block to move it" : esc(nwTotals(ctx))}</span>${look !== "days" ? "" : `<span class="lfSp"></span><span>${nw.ops.some(nwOpen) || nwGhosts.length ? "Drag a block to move it" : ""}</span>`}`,
    flush: true,
  });
}
/* "4 new blocks · 1 conflict · 2 without room" */
function nwCounts(ctx) {
  const open = nw.ops.filter((o) => o.status !== "saved" && o.kind !== "rest"),
    drafts = open.filter((o) => !nwIsOff(o)),
    out = open.length - drafts.length,
    bad = nw.ops.filter((o) => nwOpen(o) && !nwIsOff(o) && nwHits(ctx, o).length),
    un = lfSum(
      Object.values(nw.answers.un)
        .flat()
        .map((u) => u.n || 1),
    );
  if (nw.step === "done" && !open.length) return "";
  const moves = drafts.filter((o) => o.mv).length,
    made = drafts.length - moves;
  const parts = made || (!moves && !out) ? [`<b>${lfCount(made, "new blocks")}</b>`] : [];
  if (moves) parts.push(`<b>${lfCount(moves, "moves")}</b>`);
  if (out) parts.push(`${out} not ticked`);
  if (bad.length)
    parts.push(
      `<button type="button" class="nwLk red" data-lf="nwShow" data-op="${esc(bad[0].id)}">${lfCount(bad.length, "overlaps")}</button>`,
    );
  if (un) parts.push(`${un} don't fit`);
  return parts.join(" · ");
}
LF_ACT.nwShow = (b) => {
  const el = document.querySelector(`#nwCalP [data-op="${CSS.escape(b.dataset.op)}"]`);
  el?.scrollIntoView({ block: "center" });
  el?.focus();
};
/* [button, line below the counts] */
function nwMainButton(ctx, step) {
  if (nw.run) {
    const at = `${nw.run.back ? "Removing" : "Adding"} ${Math.min(nw.run.done + 1, nw.run.n)} of ${nw.run.n} …`;
    return ['<button type="button" class="tb pri" disabled>Please wait</button>', at];
  }
  if (step === "done" && !nw.ops.some((o) => nwOpen(o) && !nwIsOff(o) && o.kind !== "rest"))
    return nw.ops.some((o) => nwOpen(o) && o.kind !== "rest")
      ? ['<button type="button" class="tb" data-lf="nwStep" data-q="review">Check the others</button>', "the rest is in your calendar"]
      : ["", ""];
  if (step === "start" || step === "replan") return ["", ""];
  if (step !== "review")
    return [
      nw.ops.some((o) => nwOpen(o) && o.kind !== "rest")
        ? `<button type="button" class="tb${NW_PAGES.includes(step) ? " pri" : ""}" data-lf="nwStep" data-q="review">Check the plan</button>`
        : '<button type="button" class="tb" data-lf="nwStep" data-q="review">Skip the questions</button>',
      "not in your calendar yet",
    ];
  const list = nwChosen(),
    back = '<button type="button" class="tb" data-lf="nwQs">Back</button>',
    moves = list.filter((o) => o.mv).length;
  if (!nw.ops.some((o) => o.kind !== "rest") && !list.length) return ["", "nothing is added"];
  const why = nwBlockedBy(ctx),
    failed = list.filter((o) => o.status === "failed").length;
  const label =
    failed && failed === list.length
      ? `Try the failed ones again (${failed})`
      : moves && moves === list.length
        ? `Move ${moves} in Google Calendar`
        : `Add ${list.length ? list.length + " " : ""}to Google Calendar`;
  return [
    `${back}<button type="button" class="tb pri" data-lf="nwApply" aria-describedby="nwWhy"${why ? " disabled" : ""}>${label}</button>`,
    why || "nothing is added before you click",
  ];
}
function nwAskPanel(ctx, step) {
  const list = nwQuestions(ctx),
    q = list.find((x) => x.id === step),
    stage = q?.stage ?? 5;
  const btn = (lf, text, label, on) =>
    `<button type="button" class="tb" data-lf="${lf}"${on && !nw.run ? "" : " disabled"} title="${label}">${text}</button>`;
  const used = nw.ops.length || Object.keys(nw.answers.q).length;
  const actions = !used && !nw.undo.length && !nw.redo.length ? "" : `${btn("nwUndo", "Undo", "Undo (Ctrl+Z)", nw.undo.length)}${btn("nwRedo", "Redo", "Redo (Ctrl+Shift+Z)", nw.redo.length)}${btn("nwOver", "Start over", "Delete all answers and planned blocks of this week", used)}`;
  const guided = nw.way === "guided" && (q || step === "review");
  const steps = guided ? `<ol class="nwPg" aria-label="Steps">${NW_STAGE_NAMES.map((name, k) => `<li class="${k === stage ? "on" : k < stage ? "ok" : ""}"${k === stage ? ' aria-current="step"' : ""}>${name}</li>`).join("")}</ol>` : "";
  const say = `<div class="nwIn"><input id="nwSay" autocomplete="off" maxlength="500" aria-label="Type what to change" placeholder="Type a change, e.g. Keep Friday free" title="${esc(NW_EXAMPLES)}"${nw.run ? " disabled" : ""}><button type="button" class="tb" data-lf="nwTell"${nw.run ? " disabled" : ""}>Change</button></div>`;
  const [button, why] = nwMainButton(ctx, step);
  const foot = `${say}<div class="nwFt"><span class="nwCn"><span>${nwCounts(ctx)}</span><small id="nwWhy" role="status">${esc(why)}</small></span>${button}</div>`;
  const rows = guided && step !== "review" ? nwRows(ctx, step) : "",
    title = { start: "Start", auto: "Plan for me", self: "Your list", replan: "Something came up", review: "Last step", done: "Done" }[step] || "Questions",
    open = list.filter((x) => !nwAnswered(x.id) && x.id !== step).length;
  return lfPanel("nwAskP", {
    title,
    sub: [guided && q ? (open ? `${open} left` : "last one") : "", nw.saving].filter(Boolean).join(" · "),
    actions,
    body: `${steps}${rows}${nwSayHtml()}${nwCardHtml(ctx, step)}`,
    foot,
  });
}
/* a new question comes into view and takes the focus from the button that is gone */
function nwJump(el) {
  const card = el.querySelector(".nwC"),
    body = card?.closest(".pnb");
  if (!body) return;
  body.scrollTop = Math.max(0, card.offsetTop - body.offsetTop - 60);
  if (document.activeElement === document.body) card.focus({ preventScroll: true });
}
function nwRender(el) {
  if (nwDrag?.on) return;
  nwGet();
  nwAdoptLost();
  const ctx = nwNotEarly(nwCtx()),
    step = (nw.step = nwStep(ctx));
  lfHtml(el, `<div class="nwV">${nwAskPanel(ctx, step)}${nwCalPanel(ctx, step)}</div>`);
  if (!nw.jump) return;
  nw.jump = false;
  /* after the frame has put the old scroll position back */
  queueMicrotask(() => nwJump(el));
}
lfAddView({
  ...{ id: "week", label: "Your next week", order: 20, render: nwRender },
  /* the week before for what was moved on, the weeks after for days away and deadlines */
  range: () => [lfParse(lfAdd(nwGet().week, -7)), lfParse(lfAdd(nw.week, 21))],
});
$("wPlan").addEventListener("click", () => wsGo("week"));
$("wReplan").addEventListener("click", () => LF_ACT.nwReplan());
LF_ACT.planweek = (b) => {
  const week = b?.dataset?.week;
  if (week && week >= nwThisWeek()) nwOpenWeek(week);
  lfGo("week");
};

/* ---------- one session from a proposal elsewhere ---------- */
/* → {ok, undo} | {taken: text}; throws when Google does not take it */
async function nwBook(goalId, s, e) {
  const goal = lfGoal(goalId);
  if (!goal) throw { message: "The goal is no longer there.", said: true };
  const d = lfParse(lfYmd(s)),
    fresh = await nwFresh(d, addDays(d, 1));
  const op = { id: "one", kind: "session", name: goal.name, cat: goal.cat || "Privat", s, e, status: "draft" };
  const hit = lwConflicts([op], fresh, { now: Date.now() }).get("one")?.[0];
  if (hit) return { taken: hit.type === "past" ? "This time is over." : `“${hit.name}” is there now.` };
  const { eventId, cal } = await nwCreate(op);
  const stored = await lfSessionSet(eventId, { g: goalId, s, e, cal, cat: op.cat });
  const undo = async () => {
    const gone = await deleteOld(eventId, cal);
    if (gone) await lfSessionSet(eventId, null);
    await refreshCalendar();
    return gone;
  };
  if (!stored) {
    const end = (await undo())
      ? "so the calendar entry was removed again."
      : "and the calendar entry could not be removed. Please delete it in Google Calendar.";
    throw { message: "It could not be stored, " + end, said: true };
  }
  await refreshCalendar();
  return { ok: true, undo };
}
const nwBooked = (r, goal, s) => lfDid(r, `${goal.name}: ${lfDayText(lfYmd(s))} ${nwClock(s)} added to your calendar`);
LF_ACT.schedule = (b) => {
  const goal = lfGoal(b.dataset.goal),
    s = +b.dataset.s,
    e = +b.dataset.e;
  if (!goal || !(e > s)) return toast("This proposal is no longer valid.");
  const data = lfData({ goal: goal.id, s, e });
  lfPop(
    b,
    `<h4>${esc(goal.name)}</h4><p class="lfAskT">${esc(nwSpanOf({ s, e }))}, in “${esc(goal.cat || "Privat")}”</p><p class="lfErr" id="nwBe" role="alert"></p><div class="lfPopA"><button type="button" class="tb" data-lf="nwBookElse"${data}>Other time</button><button type="button" class="tb pri" data-once data-enter autofocus data-lf="nwBook"${data}>Add to calendar</button></div>`,
    "Plan a session: " + goal.name,
  );
};
LF_ACT.nwBook = async (b) => {
  const goal = lfGoal(b.dataset.goal),
    s = +b.dataset.s;
  const say = (text) => ($("nwBe") ? ($("nwBe").textContent = text) : toast(text));
  try {
    const r = await nwBook(goal.id, s, +b.dataset.e);
    if (r.taken) return say(`${r.taken} Choose another time.`);
    lfPopClose();
    nwBooked(r, goal, s);
  } catch (e) {
    console.error(e);
    say(nwErrText(e));
  }
};
LF_ACT.nwBookElse = (b) => {
  const goal = lfGoal(b.dataset.goal),
    s = +b.dataset.s;
  lfPopClose();
  return openPlanner({
    ...{ task: { id: "", title: goal.name, cat: goal.cat || "Privat" }, minutes: (+b.dataset.e - s) / 6e4 },
    ...{ after: new Date(Math.max(Date.now(), s)), title: "Another time for “" + goal.name + "”" },
    where: `Google calendar “${goal.cat || "Privat"}”`,
    onSave: async ({ start, end }) => {
      let r;
      try {
        r = await nwBook(goal.id, +start, +end);
      } catch (e) {
        throw new Error(nwErrText(e));
      }
      if (r.taken) throw new Error(r.taken);
      /* after the window has closed */
      setTimeout(() => nwBooked(r, goal, +start), 0);
    },
  });
};
