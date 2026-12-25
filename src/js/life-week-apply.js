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
async function nwCreateTask(op) {
  const it = items.get(op.taskId);
  if (!it || it.done) throw { message: "The task is done or deleted.", said: true };
  if (it.plan && parseDT(it.plan.end) > new Date()) throw { message: "The task has a block already.", said: true };
  const plan = await placeBlock({ ...it, plan: null }, new Date(op.s), new Date(op.e));
  return { eventId: plan.eventId, cal: plan.calId, was: it.plan || null };
}
const nwPlanOf = (op) => ({
  ...{ eventId: op.eventId, calId: op.calId, start: pKey(new Date(op.s)), end: pKey(new Date(op.e)) },
});
async function nwBatch(s, op, eventId) {
  const id = "_mw_" + s.key,
    batches = lfDoc(id)?.batches;
  if (!batches?.[op.batchId]) return true;
  return lfSaveDoc(id, { batches: { ...batches, [op.batchId]: { ...batches[op.batchId], eventId } } });
}
/* what belongs to the new event inside the app: the session, the task, the batch */
async function nwLink(s, op) {
  if (op.goalId) {
    const fields = { g: op.goalId, s: op.s, e: op.e, cal: op.calId, cat: op.cat, state: "planned" };
    return lfSessionSet(op.eventId, op.step ? { ...fields, step: op.step } : fields);
  }
  if (op.taskId) return patch(op.taskId, { plan: nwPlanOf(op), planGone: null, lastPlan: null });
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
      const { eventId, cal, was } = await (op().taskId ? nwCreateTask(op()) : nwCreate(op()));
      nwSet(s, id, { eventId, calId: cal, ...(was && { was }) });
    }
    const linked = await nwLink(s, op());
    nwSet(
      s,
      id,
      linked ? { status: "saved", err: null } : { err: "It is in the calendar, but could not be linked here." },
    );
  } catch (e) {
    console.error(e);
    nwSet(s, id, { err: nwErrText(e) });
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
  const { changed } = lwRevalidate(mine, fresh, { now: Date.now(), keepfree: s.answers.keepfree });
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
      s.msg = "The draft could not be stored, so nothing was written.";
      return;
    }
    const plan = lwApplyPlan(s.ops).map((x) => x.opId),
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
  toast(`${lfCount(undo.length, "blocks")} added to your calendar`, back, 10000);
}
LF_ACT.nwApply = () => nwApply();

/* ---------- taking it back ---------- */
/* true when the event and everything linked to it is gone; the links go first: the app would take a missing event of
   a task for one deleted by hand, and a session without its event would count as planned for ever */
async function nwUnmake(s, op) {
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
      if (await nwUnmake(s, op)) nwSet(s, op.id, { status: "draft", eventId: null, calId: null, was: null, err: null });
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
    toast(`Still in your calendar: ${nwList(left.map((o) => o.name))}. Please delete it there.`, null, 12000);
  else toast("Removed from your calendar again. The draft is still here.");
}
LF_ACT.nwTakeBack = () => nwTakeBack(nw, nw.answers.last || []);

/* ---------- the review ---------- */
/* why the draft cannot be written now, "" when it can */
function nwBlockedBy(ctx) {
  if (!ctx.cal.ok) return ctx.cal.off ? "The calendar is not connected, this stays a draft." : ctx.cal.text;
  const list = nwChosen(),
    bad = list.filter((o) => nwHits(ctx, o).length).length;
  if (!list.length) return nw.ops.some(nwOpen) ? "Nothing is ticked." : "There are no new blocks.";
  return bad ? "Choose another time or allow the overlap first." : "";
}
const NW_WORDS = { cook: "cooking", shop: "shopping", task: "task", rest: "protected time", event: "event" };
function nwOf(ctx, o) {
  if (o.kind !== "session") return NW_WORDS[o.kind] || "";
  return o.step ? `step of ${lfGoal(o.goalId)?.name || "a goal"}` : `session of ${effTxt((o.e - o.s) / 6e4)}`;
}
function nwRowState(o) {
  if (nw.run?.at === o.id) return '<em class="nwSt">writing …</em>';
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
      : `<small>${esc(nwOf(ctx, o) + allowed)}</small>`;
  const fix = hits.length && !nwIsOff(o) && !nw.run ? nwFixes(hits, id) : "";
  return `<li class="${hits.length && !nwIsOff(o) ? "clash" : ""}">${box}<time>${nwClock(o.s)}–${nwClock(o.e)}</time><span><b>${esc(o.name)}</b>${small}</span>${fix}${nwRowState(o)}</li>`;
}
const nwFixes = (hits, id) =>
  `<span class="nwFx"><button type="button" class="tb" data-lf="nwElse" data-op="${id}">Other time</button>${hits.some((c) => c.type === "past") ? "" : `<button type="button" class="tb" data-lf="nwAllow" data-op="${id}">Allow</button>`}</span>`;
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
      `${hTxt(load.busyMin) || "0 h"} fixed, ${hTxt(load.opMin)} new, ${hTxt(load.freeMin)} free. Fullest: ${lfDayText(top.d)} with ${hTxt(top.busyMin + top.opMin)}`,
    ],
  ];
  const cover = nwCoverage(ctx);
  if (cover) facts.push(["Targets", cover]);
  const un = Object.values(nw.answers.un).flat();
  if (un.length)
    facts.push(["No room for", un.map((u) => `${u.name}${u.n > 1 ? " ×" + u.n : ""} (${u.why})`).join(", ")]);
  const rest = nw.ops.filter((o) => o.kind === "rest" && nwOpen(o)),
    kept = ctx.keepfree.map((k) => lfDayText(k.d));
  if (!nw.answers.restCal && (rest.length || kept.length))
    facts.push([
      "Protected",
      [...rest.map((o) => lfDayText(lfYmd(o.s))), ...kept].join(", ") + ", not written to the calendar",
    ]);
  return facts;
}
function nwReviewHtml(ctx) {
  const list = nw.ops.filter((o) => o.kind !== "rest" || nw.answers.restCal || !nwOpen(o)),
    days = nwDays().filter((d) => list.some((o) => lfYmd(o.s) === d));
  const groups = days.map((d) => {
    const rows = list.filter((o) => lfYmd(o.s) === d);
    return `<h4>${lfDayText(d)}</h4><ul class="nwRv">${rows.map((o) => nwReviewRow(ctx, o)).join("")}</ul>`;
  });
  const facts = nwReviewFacts(ctx)
    .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
    .join("");
  if (!nw.ops.some((o) => o.kind !== "rest") && !nwChosen().length)
    return nwCard(
      "No new blocks yet",
      "Your calendar stays as it is, unless you add something.",
      `<div class="nwAs">${nwBtn("nwQs", "Choose what to add", "back to the questions", {}, "pri")}${nwBtn("nwStep", "Finish without changes", "nothing is written", { q: "done" })}</div><dl class="lfAb nwFa">${facts}</dl>`,
    );
  const head = nw.msg ? `<p class="nwWarn" role="alert">${esc(nw.msg)}</p>` : "";
  return `<section class="nwC" tabindex="-1" aria-labelledby="nwCt"><h3 id="nwCt">Review</h3>${head}${groups.join("")}<dl class="lfAb nwFa">${facts}</dl></section>`;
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
      `<div class="nwAs">${nwBtn("nwQs", "Plan something after all", "back to the questions", {}, "pri")}${nwBtn("nwCalendar", "Go to the calendar")}</div>`,
    );
  const goals = nwCoverage(ctx);
  const text = `${lfCount(saved.length, "blocks")}, ${hTxt(saved.reduce((m, o) => m + (o.e - o.s) / 6e4, 0))}, in your Google calendar.${goals ? " Targets with them: " + goals + "." : ""}`;
  const open = nwQuestions(ctx).some((q) => !nwAnswered(q.id)) || nw.ops.some((o) => nwOpen(o) && o.kind !== "rest");
  const answers = [
    nwBtn("nwCalendar", "Go to the calendar", "", {}, "pri"),
    open
      ? nwBtn("nwOn", "Go on planning", "")
      : nwBtn("nwStep", "Change something", "back to the review", { q: "review" }),
    last.length
      ? nwBtn(
          "nwTakeBack",
          `Take back ${last.length === 1 ? "this block" : `these ${last.length} blocks`}`,
          "removes only what was added here",
        )
      : "",
  ];
  return nwCard(
    "Your week is planned",
    text,
    `<div class="nwAs">${answers.join("")}</div><ul class="nwRv nwDn">${rows}</ul>`,
  );
}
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
  const hours = nwLook() === "hours",
    keys =
    '<span class="lfKey nwK"><i class="a"></i>in the calendar</span><span class="lfKey nwK"><i class="b"></i>draft</span><span class="lfKey nwK"><i class="c">!</i>conflict</span>';
  const state = ctx.cal.ok
    ? ""
    : `<span class="nwOffl${ctx.cal.off ? " off" : ""}" role="status">${esc(ctx.cal.text)}</span>`;
  return lfPanel("nwCalP", {
    scroll: true,
    title: nwSpanText(nw.week),
    sub: "week " + +nw.key.slice(-2),
    actions: `${state}${nwLookHtml()}${nwBarHtml(ctx)}`,
    body: (hours ? nwGridHtml : nwDaysHtml)(ctx, nw.run ? [] : nwPreview(ctx, step)),
    foot: `${hours ? keys + '<span class="lfSp"></span>' : ""}<span>${tzNote() ? "This device is not on Vienna time" : hours ? "White is your working time. Drag a draft to move it" : esc(nwTotals(ctx))}</span>`,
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
  const parts = drafts.length || !out ? [`<b>${lfCount(drafts.length, "new blocks")}</b>`] : [];
  if (out) parts.push(`${out} left out`);
  if (bad.length)
    parts.push(
      `<button type="button" class="nwLk red" data-lf="nwShow" data-op="${esc(bad[0].id)}">${lfCount(bad.length, "conflicts")}</button>`,
    );
  if (un) parts.push(`${un} without room`);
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
    const at = `${nw.run.back ? "Taking back" : "Writing"} ${Math.min(nw.run.done + 1, nw.run.n)} of ${nw.run.n} …`;
    return ['<button type="button" class="tb pri" disabled>Please wait</button>', at];
  }
  if (step === "done" && !nw.ops.some((o) => nwOpen(o) && !nwIsOff(o) && o.kind !== "rest"))
    return nw.ops.some((o) => nwOpen(o) && o.kind !== "rest")
      ? ['<button type="button" class="tb" data-lf="nwStep" data-q="review">Open the review</button>', "the others are in your calendar"]
      : ["", ""];
  if (step !== "review")
    return [
      nw.ops.some((o) => nwOpen(o) && o.kind !== "rest")
        ? '<button type="button" class="tb pri" data-lf="nwStep" data-q="review">Review and apply</button>'
        : '<button type="button" class="tb" data-lf="nwStep" data-q="review">Skip to the review</button>',
      "nothing is written yet",
    ];
  const list = nwChosen(),
    back = '<button type="button" class="tb" data-lf="nwQs">Back to questions</button>';
  if (!nw.ops.some((o) => o.kind !== "rest") && !list.length) return ["", "nothing is written"];
  const why = nwBlockedBy(ctx),
    failed = list.filter((o) => o.status === "failed").length;
  const label =
    failed && failed === list.length
      ? `Retry failed (${failed})`
      : `Add ${list.length ? list.length + " " : ""}to Google Calendar`;
  return [
    `${back}<button type="button" class="tb pri" data-lf="nwApply" aria-describedby="nwWhy"${why ? " disabled" : ""}>${label}</button>`,
    why || "nothing is written before you click",
  ];
}
function nwAskPanel(ctx, step) {
  const list = nwQuestions(ctx),
    i = list.findIndex((q) => q.id === step),
    at = i < 0 ? list.length + 1 : i + 1;
  const btn = (lf, text, label, on) =>
    `<button type="button" class="tb" data-lf="${lf}"${on && !nw.run ? "" : " disabled"} title="${label}">${text}</button>`;
  const used = nw.ops.length || Object.keys(nw.answers.q).length;
  const actions = `${btn("nwUndo", "Undo", "Undo (Ctrl+Z)", nw.undo.length)}${btn("nwRedo", "Redo", "Redo (Ctrl+Shift+Z)", nw.redo.length)}${btn("nwOver", "Start over", "Remove all answers and drafts of this week", used)}`;
  const steps = step === "done" ? "" : `<div class="nwPg" aria-hidden="true">${Array.from({ length: list.length + 1 }, (_, k) => `<i class="${k + 1 === at ? "on" : k < list.length && nwAnswered(list[k].id) ? "ok" : ""}"></i>`).join("")}</div>`;
  const say = `<div class="nwIn"><input id="nwSay" autocomplete="off" maxlength="500" aria-label="Anything unusual this week?" placeholder="Anything unusual? e.g. Keep Friday free"${nw.run ? " disabled" : ""}><button type="button" class="tb" data-lf="nwTell"${nw.run ? " disabled" : ""}>Change</button></div>`;
  const [button, why] = nwMainButton(ctx, step);
  const foot = `${say}<div class="nwFt"><span class="nwCn"><span>${nwCounts(ctx)}</span><small id="nwWhy" role="status">${esc(why)}</small></span>${button}</div>`;
  const rows = nwRows(ctx, step);
  return lfPanel("nwAskP", {
    title: step === "review" ? "Review" : step === "done" ? "Done" : "Questions",
    sub: `${step === "done" ? "planned" : `step ${at} of ${list.length + 1}`}${nw.saving ? " · " + nw.saving : ""}`,
    actions,
    body: `${steps}${rows && step !== "review" ? `<div class="nwRs">${rows}</div>` : ""}${nwCardHtml(ctx, step)}${nwSayHtml()}`,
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
  const ctx = nwCtx(),
    step = (nw.step = nwStep(ctx));
  lfHtml(el, `<div class="nwV">${nwAskPanel(ctx, step)}${nwCalPanel(ctx, step)}</div>`);
  if (!nw.jump) return;
  nw.jump = false;
  /* after the frame has put the old scroll position back */
  queueMicrotask(() => nwJump(el));
}
lfAddView({
  ...{ id: "week", label: "Your next week", order: 20, render: nwRender },
  range: () => [lfParse(nwGet().week), lfParse(lfAdd(nw.week, 7))],
});
$("wPlan").addEventListener("click", () => wsGo("week"));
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
