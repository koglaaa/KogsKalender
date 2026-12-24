/* ---- Life: "Your next week", the draft: which week, what is known about it, autosave, undo ----

   Files: life-week.js (this one: state and figures) · life-week-ask.js (the assistant's questions) ·
   life-week-away.js (days away) ·
   life-week-say.js (typed sentences) · life-week-grid.js (the week calendar) · life-week-apply.js (review, writing
   to Google, taking it back, LF_ACT.schedule, LF_ACT.planweek, the view itself). Prefix nw.

   nw       the open draft: {week (Monday), key ("2027-W14"), mode, step, answers, ops, status, at, …}
     mode     null = as the life modes say, else "normal"|"exam"|"holiday"|"recovery"|"travel"|"special", for this
              week only
     step     id of the question shown: "week" "away" "family" "gifts" "tasks" "meals" "goal:<id>" "rest", "review", "done"
     answers  {q:{<question>:{t:text}}, keepfree, avoid, count, before (as in lwRun), want:{goalId:sessions},
               tasks:{id:"next"|"leave"}, off:[opId] (not to be written), un:{<question>:[{name,why,n}]}, restCal, last}
     ops      as in life-week-core.js, plus q (its question), step (goal step), calId, was (the task's old plan)
   nwDo(fn, merge)  every change of the draft: one undo step, autosave, redraw. merge: same key within 1.5 s = one step
   Stored in _lw_<key>. Only nwApply, nwTakeBack and nwBook write to Google. */
const NW_AHEAD = 8;
const NW_SAVE_MS = 1200;
const NW_TYPES = {
  normal: ["Normal week", "your usual weekly targets"],
  exam: ["Exam week", "study up to its stretch target, other routines at their minimum"],
  travel: ["Travel week", "you choose the days away, the others run at the minimum"],
  holiday: ["Holiday week", "routines pause"],
  recovery: ["Recovery week", "every routine at its minimum"],
  special: ["Christmas week", "routines at their minimum, plus gifts, family and quiet time"],
};
let nw = null,
  nwSaveT = 0;

/* ---------- which week ---------- */
const nwThisWeek = () => lfWeekStart(lfToday());
/* from Thursday on people plan the coming week */
const nwDefaultWeek = () => lfAdd(nwThisWeek(), lfDow(lfToday()) >= 3 ? 7 : 0);
const nwDays = () => lwWindows(nw.week).map((w) => w.d);
const nwEnd = () => lfAdd(nw.week, 6);
const nwInWeek = (ms) => ms >= lwAt(nw.week, 0) && ms < lwAt(nwEnd(), 1440);
function nwSpanText(week) {
  const a = lfParse(week),
    b = lfParse(lfAdd(week, 6));
  const from = a.getDate() + "." + (a.getMonth() === b.getMonth() ? "" : a.getMonth() + 1 + ".");
  return from + "–" + b.getDate() + "." + (b.getMonth() + 1) + ".";
}

/* ---------- load and store ---------- */
const nwDocId = (key) => "_lw_" + key;
const nwSorted = (ops) => [...ops].sort((a, b) => a.s - b.s || (a.id < b.id ? -1 : 1));
function nwMake(week) {
  const key = lfWeekKey(week),
    doc = lfDoc(nwDocId(key)) || {},
    a = doc.answers || {};
  return {
    week: lfWeekStart(week),
    key,
    mode: doc.mode || null,
    /* a stored draft is not opened in the middle: the week and its commitments come first, with the way back into it */
    step: doc.step === "done" ? "done" : "week",
    resume: doc.step && !["week", "done"].includes(doc.step) ? doc.step : "",
    answers: { ...a, q: a.q || {}, want: a.want || {}, tasks: a.tasks || {}, un: a.un || {}, off: a.off || [] },
    ops: nwSorted(Object.values(doc.ops || {}).filter(Boolean)),
    status: doc.status || "draft",
    at: doc.at || 0,
    ...{ undo: [], redo: [], dirty: false, saving: "", pick: null, say: null, run: null, msg: "", jump: true },
  };
}
/* the open draft; reads a newer copy that another window has stored, as long as nothing is unsaved here */
function nwGet() {
  if (!nw || nw.week < nwThisWeek()) nw = nwMake(nwDefaultWeek());
  const doc = lf.raw.get(nwDocId(nw.key));
  if (doc && doc.at > nw.at && !nw.dirty && !nw.run) nw = { ...nwMake(nw.week), step: doc.step || "week", resume: "" };
  return nw;
}
function nwOpenWeek(week) {
  /* opened again it would be read before the last change is stored */
  if (nw?.run || nw?.week === lfWeekStart(week)) return;
  nwSave();
  lfPopClose();
  nw = nwMake(week);
  watchRange();
  lfDraw();
}
const nwPlain = (s) => ({ mode: s.mode, step: s.step, answers: s.answers, ops: s.ops, status: s.status });
/* another window has stored this week in the meantime: which blocks are in the calendar is taken from there, or they
   could be written a second time and not be taken back any more */
function nwMerge(s) {
  const doc = lf.raw.get(nwDocId(s.key));
  if (s.run || !doc || !(doc.at > s.at)) return;
  const theirs = Object.values(doc.ops || {}).filter(Boolean),
    mine = new Map(s.ops.map((o) => [o.id, o]));
  for (const o of theirs) if (o.eventId || mine.get(o.id)?.eventId) mine.set(o.id, structuredClone(o));
  s.ops = nwSorted([...mine.values()]);
  if (doc.answers?.last) s.answers.last = [...doc.answers.last];
  Object.assign(s, { undo: [], redo: [] });
}
/* → true when stored or nothing to store */
async function nwSave(s = nw) {
  clearTimeout(nwSaveT);
  if (!s?.dirty) return true;
  nwMerge(s);
  s.dirty = false;
  s.at = Date.now();
  const ops = Object.fromEntries(s.ops.map((o) => [o.id, o]));
  const ok = await lfSaveDoc(nwDocId(s.key), { ...nwPlain(s), ops, week: s.key, from: s.week, at: s.at });
  if (!ok) s.dirty = true;
  s.saving = ok ? "Draft saved" : "Not saved";
  if (s === nw && lfCurrentView()?.id === "week") lfDraw();
  return !!ok;
}
function nwTouch() {
  nw.dirty = true;
  clearTimeout(nwSaveT);
  nwSaveT = setTimeout(nwSave, NW_SAVE_MS);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) nwSave();
});
addEventListener("pagehide", () => nwSave());

/* ---------- changes and undo ---------- */
function nwDo(fn, merge = "") {
  if (nw.run) return;
  const before = structuredClone(nwPlain(nw));
  fn();
  nw.ops = nwSorted(nw.ops);
  const same = merge && nw.mergeKey === merge && Date.now() - nw.mergeAt < 1500;
  if (!same) nw.undo.push(before);
  if (nw.undo.length > 80) nw.undo.shift();
  Object.assign(nw, { redo: [], mergeKey: merge, mergeAt: Date.now(), msg: "" });
  if (!nw.say?.busy) nw.say = null;
  nwTouch();
  lfDraw();
}
function nwBack(from, to) {
  if (nw.run || !nw[from].length) return;
  nw[to].push(structuredClone(nwPlain(nw)));
  Object.assign(nw, nw[from].pop(), { pick: null, say: null, mergeKey: "", msg: "" });
  lfPopClose();
  nwTouch();
  lfDraw();
}
LF_ACT.nwUndo = () => nwBack("undo", "redo");
LF_ACT.nwRedo = () => nwBack("redo", "undo");
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || tab !== "life" || lfCurrentView()?.id !== "week") return;
  const key = e.key.toLowerCase();
  if ((key !== "z" && key !== "y") || document.querySelector("dialog[open]")) return;
  /* typed text has its own undo */
  if (e.target.matches?.("input:not([type=checkbox],[type=radio]),textarea")) return;
  e.preventDefault();
  if (key === "y" || e.shiftKey) LF_ACT.nwRedo();
  else LF_ACT.nwUndo();
});
LF_ACT.nwOver = async () => {
  const s = nw,
    saved = s.ops.filter((o) => o.eventId).length;
  const kept = saved ? " What is already in your calendar stays there." : "";
  const text = "The answers and drafts of this week are removed." + kept;
  if (!(await lfAsk({ title: "Start this week over?", text, yes: "Start over", danger: true }))) return;
  if (nw !== s || s.run) return;
  clearTimeout(nwSaveT);
  s.dirty = false;
  if (!(await lfSaveDoc(nwDocId(s.key), null))) return;
  nw = nwMake(s.week);
  lfDraw();
};
LF_ACT.nwWeek = (b) => nwOpenWeek(b.dataset.week);

/* ---------- the calendar of the week ---------- */
/* {ok, text}: text says why there are no events */
function nwCal() {
  if (calErr) return { ok: false, off: true, text: calErr };
  if (!calIds || calBusy || !Object.keys(calIds).every((k) => evs[k]))
    return { ok: false, text: "Reading your calendar …" };
  return { ok: true, text: "" };
}
/* an event of the app (see allEvents) in the shape the week engine takes */
function nwEvent({ cat, ev, s, end, allDay, dld }) {
  const long = allDay && lfDiff(lfYmd(s), lfYmd(end)) > 1;
  const kind = isBlk(ev) || long || /\(Tag \d/.test(ev.summary || "") ? "multi" : allDay ? "allday" : "event";
  const free = ev.transparency === "transparent" || !!dld;
  const own = String(ev.description || "").includes(APPMARK);
  return { id: ev.id || "", s: +s, e: +end, name: ev.summary || "(no title)", cat, kind, free, own };
}
function nwBusy() {
  const a = lwAt(nw.week, 0),
    b = lwAt(nwEnd(), 1440);
  const list = lwBusy(allEvents(false).map(nwEvent));
  return list.filter((x) => x.s < b && x.e > a);
}
/* the same, asked of Google now */
async function nwFresh(from, to) {
  const ids = await getCalIds();
  const read = async ([cat, calendarId]) => {
    const list = await readEvents({
      ...{ calendarId, startTime: iso(from), endTime: iso(to), orderBy: "startTime", pageSize: 250 },
    });
    return list
      .filter((ev) => ev && ev.status !== "cancelled" && evStart(ev))
      .map((ev) => {
        const s = evStart(ev);
        return nwEvent({ cat, ev, s, end: evEnd(ev) || s, allDay: !ev.start?.dateTime, dld: dlDone(ev, s) });
      });
  };
  return lwBusy((await Promise.all(Object.entries(ids).map(read))).flat());
}

/* ---------- targets of the week ---------- */
/* the life mode that covers most of the week */
function nwLifeMode() {
  const count = {};
  for (const d of nwDays()) {
    const kind = lfModeOn(lfModes(), d);
    count[kind] = (count[kind] || 0) + 1;
  }
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0];
}
const nwType = () => nw.mode || nwLifeMode();
/* the choice for this week stands in for the life modes, it is never stored as one */
function nwModes() {
  if (!nw.mode) return lfModes();
  if (nw.mode === "normal") return [];
  if (nw.mode === "travel") return nwAwayModes();
  return [{ kind: nw.mode === "special" ? "recovery" : nw.mode, from: nw.week, to: nwEnd() }];
}
/* the plan of the year the week ends in */
const nwPlan = () => lfPlan(+nwEnd().slice(0, 4)) || lfPlan() || {};
function nwPrefs(goal) {
  const p = goal.prefs || nwPlan().prefs;
  if (p) return p;
  return ["study", "career"].includes(goal.area) ? { from: 8, to: 20 } : { from: 17, to: 21 };
}
const nwOpen = (o) => o.status !== "saved" && !o.eventId;
/* one routine in sessions: how many the week asks for, has already, and still needs (drafts not counted) */
function nwItem(goal) {
  const g = lfAsOf(goal, nw.week),
    hours = goal.unit === "h",
    minutes = lfN(g.minutes, hours ? 90 : 60) || 60;
  const per = hours ? 60 / minutes : 1;
  const sessions = lfSessions().filter((x) => x.g === goal.id && x.state === "planned" && nwInWeek(x.s));
  const own = lfOwn(lfFill(goal, nw.week), lfEntries(goal)).filter((e) => e.d >= nw.week && e.d <= nwEnd());
  const done = lfTotalV(own) * per,
    planned = lfPlanned(sessions, goal, nw.week) * per;
  const target = nw.answers.want[goal.id] ?? Math.ceil(lfWeekTarget(goal, nw.week, nwModes()).target * per - 1e-9);
  const open = Math.max(0, Math.ceil(target - done - planned - 1e-9));
  const { id, name = "", area, cat = "Privat", prio = 2, distinct } = goal;
  return {
    ...{
      id,
      name,
      area,
      cat,
      prio,
      distinct: !!distinct || ["fitness", "food"].includes(area),
      minutes,
      prefs: nwPrefs(g),
      sessions,
    },
    ...{ target, have: done + planned, open },
    /* the engine counts every op of the goal, also those that are saved and therefore planned by now */
    left: open + nw.ops.filter((o) => o.goalId === goal.id && !nwOpen(o)).length,
    /* days on which the routine runs: inside its own dates and not on a holiday */
    runs: nwDays().filter((d) => lfInGoal(goal, d) && lfModeOn(nwModes(), d) !== "holiday"),
    days: [...own.map((e) => e.d), ...sessions.map((x) => lfYmd(x.s))],
  };
}
/* the routines this week can plan: with sessions of their own, not the ones that count by themselves */
function nwGoals() {
  const years = [...new Set([+nw.week.slice(0, 4), +nwEnd().slice(0, 4)])],
    all = new Map(years.flatMap((year) => lfGoals({ year })).map((g) => [g.id, g]));
  const fits = (g) =>
    lfRhythm(g) && g.minutes !== 0 && g.area !== "finance" && !["tasks", "meals"].includes(g.source?.type);
  return [...all.values()].filter(fits).map(nwItem);
}

/* ---------- where something may be placed ---------- */
function nwWindows(goals = []) {
  const early = goals.map((g) => lfMinOfDay(g.prefs?.from, NaN) / 60).filter(Number.isFinite);
  return nwDays().map((d) => ({ d, from: Math.min(dayWindow(lfParse(d)).from, ...early), to: 22 }));
}
/* everything one drawing or one decision needs */
function nwCtx() {
  const cal = nwCal(),
    busy = nwBusy(),
    goals = nwGoals(),
    now = Date.now();
  const windows = nwWindows(goals),
    keepfree = nw.answers.keepfree || [];
  /* a failed block that is in the calendar after all does not clash with itself */
  const conf = lwConflicts(lwReconcile(nw.ops, busy), busy, { now, keepfree });
  return { cal, busy, goals, now, windows, keepfree, conf, load: lwLoad(busy, nw.ops, windows) };
}
const nwState = (ctx) => ({
  ...{ week: nw.week, ops: nw.ops, goals: ctx.goals, busy: ctx.busy, windows: ctx.windows, now: ctx.now },
  answers: nw.answers,
});
const nwAsked = (ctx, ops) => ({
  ...{ busy: ctx.busy, ops, windows: ctx.windows, now: ctx.now },
  ...{ keepfree: ctx.keepfree, avoid: nw.answers.avoid },
});
/* what stands in the way of this block and is not accepted; protected time only counts when it is written too */
function nwHits(ctx, op) {
  if (op.kind === "rest" && !nw.answers.restCal) return [];
  return (ctx.conf.get(op.id) || []).filter((c) => !c.ok);
}
function nwHitText(c) {
  if (c.type === "past") return "is in the past";
  return `overlaps ${c.name || "another block"} by ${effTxt(c.min)}`;
}
const nwClock = (ms) => hmMs(ms);
const nwDayOf = (ms) => LF_WEEKDAYS[new Date(ms).getDay()];
const nwWhen = (o) => `${nwDayOf(o.s)} ${nwClock(o.s)}`;
const nwSpanOf = (o) => `${lfDayText(lfYmd(o.s))} ${nwClock(o.s)}–${nwClock(o.e)}`;
const nwTimes = (list) => nwList([...list].sort((a, b) => a.s - b.s).map(nwWhen));
const nwList = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1));
