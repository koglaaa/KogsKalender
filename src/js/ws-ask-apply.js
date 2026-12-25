/* ---- Workspace: the proposals of the assistant, adding them and taking them back ----
   waApply(ids)     the only place that writes proposals, called by a click. It reads the calendar again and stops what
                    has changed since ("changed": the next click goes on). Then one after the other; event and document
                    ids are stored right after each write. "saving" is stored before: whatever is not "added" after that
                    may exist already, so the next try looks for it in Google first (tried) and never makes a second one.
   waTakeBack(ids)  removes exactly what was created, or moves a block back
   The writing itself is done by the functions of the week planner, the task blocks and the meals. */
const WA_KINDS = {
  event: () => "Event",
  task: () => "New task",
  block: (a) => (a.from ? "Move the task" : "Time for the task"),
  session: () => "Session",
  buy: () => "New lines",
};
const WA_STALE = 2 * 6e4;
/* {ids, at, back}: running now */
let waAct = null;
/* ids whose box is not ticked */
const waOff = new Set();

/* ---------- what is possible ---------- */
const waHas = (a) => !!(a.eventId || a.docId);
const waAhead = (plan) => !!plan?.eventId && parseDT(plan.end) > new Date();
/* why it cannot be added any more, "" when it can. The part that is in Google already only has to be linked. */
function waDead(a) {
  if (a.type === "block") {
    const it = items.get(a.taskId);
    if (!it || it.done) return "The task is done or deleted.";
    if (allSplit(it)) return "The task has been split into parts.";
  }
  if (a.type === "session") {
    const goal = lfGoal(a.goalId);
    if (!goal || goal.archived) return "The goal is no longer there.";
  }
  return a.s && !a.tried && a.s < Date.now() ? "This time is over. Choose another one." : "";
}
/* "saving" of a window that was closed counts as failed after a while */
const waFailed = (a) =>
  a.status === "failed" || (a.status === "saving" && !waAct && Date.now() - (a.at || 0) > WA_STALE);
const waTicked = (a) => waIsOpen(a) && !waDead(a) && !waOff.has(a.id);

/* ---------- before writing ---------- */
/* our own event of an earlier try whose answer got lost; never one the user made or that belongs to something else.
   The task or goal of the proposal itself may be linked to it already. */
function waLostEvent(a, fresh) {
  const own = a.taskId || "wa-" + a.id,
    tasks = [...items.values()].filter((it) => it.id !== own),
    sessions = lfSessions().filter((x) => x.g !== a.goalId);
  const taken = new Set([
    ...waActions().map((x) => x.eventId),
    ...tasks.map((it) => it.plan?.eventId),
    ...sessions.map((x) => x.id),
  ]);
  return fresh.find((x) => x.own && !taken.has(x.id) && x.s === a.s && x.e === a.e && x.name === a.name);
}
const waHitText = (h) =>
  `overlaps ${h.by === "proposal" ? "the proposal " : ""}“${h.name}” (${lfTime(h.s)}–${lfTime(h.e)})`;
/* → {go, fields}: go = write it now */
function waReview(a, fresh, unread) {
  const stop = (err, more) => ({ go: false, fields: { status: "changed", err, ...more } }),
    dead = waDead(a);
  if (dead) return a.tried ? { go: false, fields: { status: "failed", err: dead } } : stop(dead);
  if (a.s && unread)
    return { go: false, fields: { err: `The calendar could not be read, so nothing was written. ${unread}` } };
  const go = { status: "saving", at: Date.now(), err: null, tried: true };
  if (a.eventId || !a.s) return { go: true, fields: go };
  const lost = a.tried && waLostEvent(a, fresh);
  if (lost) return { go: true, fields: { ...go, eventId: lost.id, calId: calIds[lost.cat] } };
  if (a.type === "block" && !a.tried) {
    const it = items.get(a.taskId),
      base = waBase(it);
    if (base !== a.base) {
      const from = waAhead(it.plan) ? it.plan.eventId : "";
      return stop("The task was changed. Check the time and add it again.", {
        base,
        from,
        name: waText(it.title),
        cat: it.cat,
      });
    }
    Object.assign(go, { was: it.plan || null, moved: waAhead(it.plan) });
  }
  const clash = waClash([a], fresh)[a.id] || [],
    known = (a.clash || []).map((h) => h.key),
    news = clash.filter((h) => !known.includes(h.key));
  if (news.length) return stop(`It now ${waHitText(news[0])}.`, { clash, unread: false });
  return { go: true, fields: go };
}

/* ---------- writing one ---------- */
const waSaid = (message) => ({ message, said: true });
const waPlan = (a) => ({ eventId: a.eventId, calId: a.calId, start: waStamp(a.s), end: waStamp(a.e) });
async function waWriteEvent(a, keep) {
  if (a.eventId) return;
  const more = { ...(a.place && { location: a.place }), ...(a.note && { description: a.note + "\n\n" + APPMARK }) },
    { eventId, cal } = await nwCreate({ name: a.name, cat: a.cat, s: a.s, e: a.e, more });
  await keep({ eventId, calId: cal });
}
async function waWriteBlock(a, keep, it, warn) {
  const was = a.was;
  if (!a.eventId) {
    const place = (plan) => placeBlock({ ...it, plan }, new Date(a.s), new Date(a.e), undefined, warn);
    let plan;
    try {
      plan = await place(a.moved ? was : null);
    } catch (e) {
      /* the old block was deleted in Google: then this is a new one */
      if (!a.moved || !goneErr(e)) throw e;
      plan = await place(null);
    }
    await keep({ eventId: plan.eventId, calId: plan.calId });
  } else if (a.moved && was.eventId !== a.eventId) await deleteOld(was.eventId, was.calId);
  if (!(await patch(it.id, { plan: waPlan(a), planGone: null, lastPlan: null })))
    throw waSaid("It is in the calendar, but could not be linked to the task.");
}
const WA_WRITE = {
  event: waWriteEvent,
  async session(a, keep) {
    await waWriteEvent(a, keep);
    if (!(await lfSessionSet(a.eventId, { g: a.goalId, s: a.s, e: a.e, cal: a.calId, cat: a.cat })))
      throw waSaid("It is in the calendar, but could not be linked to the goal.");
  },
  block(a, keep, warn) {
    const it = items.get(a.taskId);
    if (!it || it.done) throw waSaid("The task is done or deleted.");
    return waWriteBlock(a, keep, it, warn);
  },
  /* the id of the task comes from the proposal, so that a second try meets the same document */
  async task(a, keep, warn) {
    const id = "wa-" + a.id,
      block = a.s ? { start: waStamp(a.s), end: waStamp(a.e) } : null;
    const doc = aiDoc({
      title: a.name,
      cat: a.cat,
      due: a.due,
      time: a.time,
      effort: a.effort,
      repeat: "",
      note: a.note,
      block,
    });
    const there = items.has(id) || (await col.doc(id).get()).exists;
    if (!there && !(await put(id, doc))) throw waSaid("The task could not be stored.");
    await keep({ docId: id });
    if (block) await waWriteBlock(a, keep, { ...doc, ...items.get(id), id }, warn);
  },
  /* the lines carry the id of the proposal: only these are taken back */
  async buy(a, keep) {
    const id = "_mw_" + a.week,
      mine = () => lmvWeek(id).extra.some((x) => x.wa === a.id),
      marks = { have: {}, bought: {} };
    const add = (w) => {
      for (const x of a.items) {
        const key = lmKey(x.n);
        w.extra.push({ ...x, wa: a.id });
        /* as when it is typed in: bought or at home before does not count for a new line */
        for (const f of ["have", "bought"])
          if (w[f][key]) {
            marks[f][key] = w[f][key];
            delete w[f][key];
          }
      }
      return ["extra", "bought", "have"];
    };
    if (!mine() && !(await lmvWrite(() => lmvChange(id, add)))) throw waSaid("The shopping list could not be stored.");
    await keep({ docId: id, marks });
  },
};
/* a: the action as it was stored a moment ago */
async function waWriteOne(a) {
  const id = a.id,
    warn = [];
  waAct.at = id;
  waDraw();
  /* a copy with all ids is written at the end too, in case one of these writes failed */
  const kept = {},
    keep = (fields) => {
      Object.assign(a, fields);
      Object.assign(kept, fields);
      return waSet([id], () => kept);
    };
  let end;
  try {
    await WA_WRITE[a.type](a, keep, warn);
    end = { status: "added", err: warn.join(" ") || null };
  } catch (e) {
    console.error(e);
    end = { status: "failed", err: nwErrText(e) };
  }
  await waSet([id], () => ({ ...kept, ...end }));
  return end.status === "added";
}

/* ---------- adding ---------- */
async function waApply(ids) {
  if (waAct) return;
  waAct = { ids, at: "", back: false };
  waDraw();
  try {
    const list = ids.map(waFind).filter((a) => a && (waIsOpen(a) || waFailed(a) || a.status === "saving")),
      timed = list.filter((a) => a.s && !waDead(a));
    let r = { list: [] };
    if (timed.length)
      r = await waRead(lfYmd(Math.min(...timed.map((a) => a.s))), lfYmd(Math.max(...timed.map((a) => a.e))));
    const go = [];
    const stored = await waSet(ids, (a) => {
      /* the copy stored now: another window may have been faster */
      const busy = a.status === "saving" && Date.now() - (a.at || 0) < WA_STALE;
      if (busy || !(waIsOpen(a) || ["failed", "saving"].includes(a.status))) return null;
      const { go: ok, fields } = waReview(a, r.list, r.error);
      if (ok) go.push(structuredClone({ ...a, ...fields }));
      return fields;
    });
    if (!stored) return;
    let n = 0;
    for (const a of go) if (await waWriteOne(a)) n++;
    const left = list.length - n;
    if (go.length && list.some((a) => a.s)) await refreshCalendar();
    if (n || left)
      toast(`${lfCount(n, "proposals")} added${left ? `, ${left} not. The reason is beside each one.` : "."}`);
  } finally {
    waAct = null;
    waDraw();
  }
}

/* ---------- taking back ---------- */
/* "" when it is gone, else why it stays */
const WA_STAYS = "It could not be removed. Please try again.";
async function waUndoEvent(a, taskId) {
  if (!a.eventId) return "";
  const x = { ...a, taskId };
  return (await nwUnmake(null, { ...x, kind: a.type })) ? "" : WA_STAYS;
}
const WA_BACK = {
  event: (a) => waUndoEvent(a),
  session(a) {
    const session = lfFind("b_", a.eventId)?.value;
    if (session && session.state !== "planned") return "The session is already marked as done or missed, so it stays.";
    return waUndoEvent(a);
  },
  async block(a) {
    if (!a.moved) return waUndoEvent(a, a.taskId);
    const it = items.get(a.taskId),
      p = it?.plan;
    if (
      !it ||
      it.done ||
      p?.eventId !== a.eventId ||
      waStamp(parseDT(p.start)) !== waStamp(a.s) ||
      waStamp(parseDT(p.end)) !== waStamp(a.e)
    )
      return "The block or its task was changed since, so it stays as it is.";
    const plan = await placeBlock(it, parseDT(a.was.start), parseDT(a.was.end));
    return (await patch(it.id, { plan })) ? "" : "The block was moved back, but the task could not be updated.";
  },
  async task(a) {
    const it = items.get(a.docId);
    if (it && (it.done || tlFor(it.id).length || (it.subs || []).length))
      return "The task has been worked on, so it stays.";
    const stays = await waUndoEvent(a, a.docId);
    if (stays) return stays;
    if (!it) return "";
    await col.doc(a.docId).delete();
    return "";
  },
  async buy(a) {
    const back = (w) => {
      w.extra = w.extra.filter((x) => x.wa !== a.id);
      for (const f of ["have", "bought"]) w[f] = { ...a.marks?.[f], ...w[f] };
      return ["extra", "have", "bought"];
    };
    return (await lmvWrite(() => lmvChange(a.docId, back))) ? "" : WA_STAYS;
  },
};
async function waTakeBack(ids) {
  if (waAct) return;
  waAct = { ids, at: "", back: true };
  waDraw();
  let left = 0;
  try {
    /* asked of the database: what another window has done counts too */
    const chat = (await col.doc("_wa").get()).data();
    for (const a of (chat?.msgs || []).flatMap((m) => m.actions || [])) {
      const id = a.id;
      if (!ids.includes(id) || !waHas(a)) continue;
      waAct.at = id;
      waDraw();
      let err;
      try {
        if (a.eventId) await getCalIds();
        err = await WA_BACK[a.type](a);
      } catch (e) {
        console.error(e);
        err = nwErrText(e);
      }
      if (err) left++;
      const gone = { status: "back", eventId: null, calId: null, docId: null, was: null, tried: false, err: null };
      await waSet([id], () => (err ? { err } : gone));
    }
    await refreshCalendar();
    toast(left ? `${lfCount(left, "entries")} stayed. The reason is beside each one.` : "Taken back.");
  } catch (e) {
    fail(e);
  } finally {
    waAct = null;
    waDraw();
  }
}

/* ---------- one row ---------- */
function waWhen(a) {
  if (a.type === "buy") return a.items.map((x) => [x.q, x.u, x.n].filter(Boolean).join(" ")).join(", ");
  const parts = [];
  if (a.s) {
    const next = lfYmd(a.e) !== lfYmd(a.s) && lfTime(a.e) !== "00:00" ? " " + lfDayText(lfYmd(a.e)) : "";
    parts.push(`${lfDayText(lfYmd(a.s))} ${lfTime(a.s)}–${lfTime(a.e)}${next}`, effTxt((a.e - a.s) / 6e4));
  } else if (a.effort) parts.push(effTxt(a.effort));
  if (a.due) parts.push(`due ${lfDayText(a.due)}${a.time ? " " + a.time : ""}`);
  return parts.join(" · ") || "no deadline";
}
function waWhere(a) {
  if (a.type === "buy") return `Shopping list, week ${+a.week.slice(-2)}`;
  const cal = `Google Calendar “${a.cat}”`;
  if (a.type === "task") return a.s ? `Tasks, ${cal}` : `Tasks, ${a.cat}`;
  return a.type === "session" ? `${cal}, ${PRODUCTS.goals.name}` : cal;
}
const waCap = (s) => s[0].toUpperCase() + s.slice(1);
function waNotes(a, pairs) {
  if (a.status === "added") return a.err ? [a.err] : [];
  if (a.status === "back") return [];
  if (waFailed(a) || a.status === "changed") {
    const why = a.err || "It was not confirmed.";
    return [a.status === "changed" ? `Changed since the proposal. ${why}` : why];
  }
  const hits = [...(a.clash || []), ...(pairs[a.id] || [])].map(waHitText),
    dead = waDead(a);
  return [
    ...(dead ? [dead] : []),
    ...(a.err ? [a.err] : []),
    ...(hits.length
      ? [waCap(hits.slice(0, 3).join(", ")) + (hits.length > 3 ? ` and ${hits.length - 3} more` : "") + "."]
      : []),
    ...(a.unread && !a.err ? ["The calendar could not be read, so overlaps are unknown."] : []),
  ];
}
function waState(a) {
  if (waAct?.at === a.id) return waAct.back ? "removing …" : "adding …";
  if (waFailed(a)) return "failed";
  if (a.status === "saving") return "adding …";
  return { draft: "", changed: "", added: "added", back: "taken back" }[a.status];
}
function waRowHtml(a, pairs, live) {
  const open = waIsOpen(a),
    id = esc(a.id),
    off = live || waAct ? " disabled" : "",
    notes = waNotes(a, pairs),
    state = waState(a);
  const box = open
    ? `<input type="checkbox" id="waT_${id}" data-lfc="waTick" data-id="${id}" aria-label="Select ${esc(a.name)}"${waTicked(a) ? " checked" : ""}${waDead(a) ? " disabled" : off}>`
    : `<i class="waTk" aria-hidden="true">${a.status === "added" ? "✓" : ""}</i>`;
  const edit =
    open && a.s && !live
      ? `<button type="button" class="tb" data-lf="waEdit" data-id="${id}"${off}>Change</button>`
      : "";
  const extra = [a.place, a.note].filter(Boolean).join(" · ");
  return `<li class="waR ${waFailed(a) ? "failed" : a.status}">${box}<div><b>${a.cat ? `<span class="dot d-${esc(a.cat)}"></span>` : ""}${esc(a.name)}</b><p>${esc(waWhen(a))}</p><small>${esc(WA_KINDS[a.type](a))} · ${esc(waWhere(a))}</small>${
    extra ? `<small class="waX">${esc(extra)}</small>` : ""
  }${notes.map((n) => `<small class="waW">${esc(n)}</small>`).join("")}</div><span class="waE">${state ? `<em>${state}</em>` : ""}${edit}</span></li>`;
}

/* ---------- the panel ---------- */
const waGroup = (id) => (waMsgs().find((m) => m.id === id)?.actions || []).filter((a) => a.status !== "off");
function waGroupHtml(m, question, pairs, live) {
  const list = live ? m.actions : waGroup(m.id);
  const act = (lf, text, on, cls = "") =>
    `<button type="button" class="tb ${cls}" data-lf="${lf}" data-id="${esc(m.id)}"${on && !waAct ? "" : " disabled"}>${text}</button>`;
  const n = list.filter(waTicked).length,
    failed = list.filter(waFailed).length,
    added = list.filter((a) => a.status !== "saving" && waHas(a)).length,
    open = list.some(waIsOpen);
  const buttons = live
    ? `<span class="lfQuiet">Ready when the answer is finished.</span>`
    : [
        open ? act("waAdd", `Add ${n} selected`, n, "pri") : "",
        failed ? act("waAgain", `Try again (${failed})`, true, open ? "" : "pri") : "",
        added ? act("waBack", `Take back (${added})`, true) : "",
        open || failed ? act("waDismiss", "Dismiss", true) : "",
      ].join("");
  return `<section class="waG"><h4>${esc(waText(question, 90))}<small>${wsAgo(m.at)}</small></h4><ul>${list.map((a) => waRowHtml(a, pairs, live)).join("")}</ul><div class="waGb">${buttons}</div></section>`;
}
/* how fresh each area is, so that an empty panel still says something */
function waFreshHtml() {
  const on = waScopes(),
    food = wsDoc("_wn"),
    last = Math.max(0, ...[...tlMap.values()].map((e) => e.startMs)),
    tasks = [...items.values()].filter((it) => !it.done && !isPart(it)).length,
    goals = waGoalList({ goals: true, money: on.money }).length,
    hidden = waGoalList({ goals: true, money: true }).length - goals;
  const text = {
    calendar: calErr || "Read from Google for each answer",
    tasks: lfCount(tasks, "open tasks"),
    goals: goals || hidden ? `${lfCount(goals, "goals")}${hidden ? `, ${lfCount(hidden, "money goals")} left out` : ""}` : "No goals yet",
    hours: last ? "Last entry " + wsAgo(last) : "Nothing logged yet",
    food: food ? "Last change " + wsAgo(food.at) : "Nothing in Morrow Table yet",
    money: "Money goals with amounts",
  };
  const row = ([id, label, tip]) =>
    `<li class="${on[id] ? "" : "off"}"><label class="chk" title="${esc(tip)}"><input type="checkbox" id="waOn_${id}" data-lfc="waScope" data-id="${id}"${on[id] ? " checked" : ""}${waRun ? " disabled" : ""}>${label}</label><span>${esc(on[id] ? text[id] : "Switched off, not read")}</span></li>`;
  return `<ul class="waFr">${WA_AREAS.map(row).join("")}</ul>`;
}
function waSideHtml() {
  const msgs = waMsgs(),
    groups = [],
    all = [...waActions().filter((a) => waIsOpen(a)), ...(waRun?.actions || [])],
    pairs = waClash(all, []);
  if (waRun?.actions.length) groups.push(waGroupHtml(waRun, waRun.q, pairs, true));
  for (let i = msgs.length - 1; i > 0; i--)
    if (waGroup(msgs[i].id).length) groups.push(waGroupHtml(msgs[i], msgs[i - 1].text, pairs, false));
  const open = waActions().filter(waIsOpen).length;
  const read = lfPanel("waRead", { title: "What Guide may read", body: waFreshHtml() });
  return (groups.length ? lfPanel("waProps", { title: "Proposals", sub: open ? `${open} not added yet` : "", body: groups.join("") }) : "") + read;
}
LF_ACT.waTick = (f) => {
  if (f.checked) waOff.delete(f.dataset.id);
  else waOff.add(f.dataset.id);
  waDraw();
};
const waIds = (b, which) =>
  waGroup(b.dataset.id)
    .filter(which)
    .map((a) => a.id);
LF_ACT.waAdd = (b) => waApply(waIds(b, waTicked));
LF_ACT.waAgain = (b) => waApply(waIds(b, waFailed));
LF_ACT.waBack = (b) => waTakeBack(waIds(b, (a) => a.status !== "saving" && waHas(a)));
LF_ACT.waDismiss = async (b) => {
  /* what is partly written stays in sight, so that it can be finished or taken back */
  const ids = waIds(b, (a) => waIsOpen(a) || (waFailed(a) && !waHas(a))),
    was = new Map(ids.map((id) => [id, waFind(id).status]));
  if (!ids.length) return toast("These are partly added. Try again or take them back first.");
  const mark = (status) => waSet(ids, (a) => (a.status === "added" ? null : { status: status(a) }));
  if (await mark(() => "off"))
    toast(`${lfCount(ids.length, "proposals")} dismissed`, async () => {
      await mark((a) => was.get(a.id));
      waDraw();
    });
  waDraw();
  return undefined;
};

/* ---------- another time ---------- */
let waEditAt = null;
LF_ACT.waEdit = (b) => {
  const a = waFind(b.dataset.id),
    html = `<div class="nwPo"><h4>${esc(a.name)}</h4><div id="waTf"></div><p class="lfErr" id="waTe" role="alert"></p><div class="lfPopA"><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-enter data-once data-lf="waEditSave" data-id="${esc(a.id)}">Save</button></div></div>`,
    pop = lfPop(b, html, "Change the time: " + a.name);
  if (!pop) return;
  waEditAt = timeFields($("waTf"), {
    ids: { date: "waTd", s: "waTs", d: "waTl", e: "waTx" },
    busy: tfBusy(() => [a.from]),
    onChange: () => ($("waTe").textContent = ""),
  });
  const s = new Date(a.s);
  waEditAt.set({ date: lfYmd(a.s), s: s.getHours() * 60 + s.getMinutes(), d: (a.e - a.s) / 6e4 }, { calc: "e" });
  lfPopPlace(pop, b.getBoundingClientRect());
  waEditAt.focus("s");
};
LF_ACT.waEditSave = async (b) => {
  const a = waFind(b.dataset.id),
    val = waEditAt.read(),
    say = (text) => ($("waTe").textContent = text);
  if (!val.ready) return say(val.error || "Enter a start and a length.");
  /* the same limits as for Claude; the due date and effort are not touched here */
  const raw = { ...a, effort: a.effort || null, start: waStamp(val.startMs), end: waStamp(val.endMs) },
    r = waCheck(raw, waCtx({}, true));
  if (!r.ok) return say(r.error);
  const next = { id: a.id, from: a.from, s: r.action.s, e: r.action.e };
  await waAddClashes([next], []);
  const fields = { s: next.s, e: next.e, clash: next.clash, unread: next.unread, status: "draft", err: null };
  if (a.type === "block") fields.base = waBase(items.get(a.taskId));
  const stored = await waSet([a.id], (x) => (waIsOpen(x) ? fields : null));
  if (!stored) return say("It could not be stored. Please try again.");
  lfPopClose();
  waDraw();
  return undefined;
};
