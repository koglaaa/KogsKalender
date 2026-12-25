/* ---- Life: "Your next week", the draft: which week, what is known about it, autosave, undo ----

   Files: life-week-core.js, life-week-rules.js (the engine, plain data) · life-week.js (this one: state and figures) ·
   life-week-plan.js (places tasks, meals and goals; repairs, alternatives) · life-week-ask.js (the questions) ·
   life-week-trip.js (days away and other special days) · life-week-self.js (planning by hand) · life-week-auto.js
   (opening page, "Plan for me") · life-week-say.js (typed sentences) · life-week-grid.js, life-week-days.js (the week
   calendar) · life-week-apply.js (review, writing to Google, taking it back, the view itself) · life-week-replan.js
   (changes in the middle of a week) · life-week-prefs.js (lasting preferences). Prefix nw.

   There is one draft for each week, whatever way it is planned. The three ways ("auto", "guided", "self") only show it
   differently, so changing between them loses nothing.

   nw       the open draft: {week (Monday), key ("2027-W14"), way, mode, step, answers, ops, status, at, …}
     way      "" not chosen · "auto" · "guided" · "self"
     mode     null = as the life modes say, else "normal"|"exam"|"holiday"|"recovery"|"special", for this week only
     step     "start", the id of the question shown (life-week-ask.js), "auto", "self", "replan", "review", "done"
     answers  {q:{<question>:{t:text}}, keepfree, avoid:{goalId|act:[d]}, count, before (as in lwRun),
               want:{goalId:sessions}, tasks:{id:"plan"|"next"|"leave"|"self"|"flex"}, est:{taskId:min}, due:{taskId:d},
               trips:{key:trip} (life-week-rules.js), auto:{act:value}, days:{d:kind}, level, spread, part:{goalId:"m"|"a"|"e"},
               flex:{goalId:n}, prep:[id], split:{taskId:false}, tier ("min"|"stretch"|""), late (evenings may be used for tasks), drafted,
               off:[opId] (not to be written), un:{<group>:[{name,why,n,key}]}, restCal, last}
     ops      as in life-week-core.js, plus q (its question), step (goal step), calId, was (the task's old plan),
              part, parts (session of a long task), mv {eventId, calId, s, e} (an event that is moved, not created)
              A block that was put somewhere by hand is locked: planning again leaves it alone.
   nwDo(fn, merge)  every change of the draft: one undo step, autosave, redraw. merge: same key within 1.5 s = one step
   Stored in _lw_<key>, lasting preferences in _lw_prefs. Only nwApply, nwTakeBack and nwBook write to Google. */
const NW_AHEAD = 8;
const NW_SAVE_MS = 1200;
const NW_TYPES = {
  normal: ["Normal week", "your usual weekly targets"],
  exam: ["Exam week", "study up to its stretch target, other routines at their minimum"],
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

/* ---------- lasting preferences ---------- */
/* first (the hour before which nothing is planned), auto {act: "auto"|"ask"|"manual"|"flex"|"ignore"}, level, spread, block (longest session of a task, minutes),
   learn (how often before a habit is offered), times {goalId:[{dow, part, until?}]}, no [habit not to be offered],
   profiles [{id, name, is, pol}] */
const NW_PREFS_ID = "_lw_prefs";
function nwPref() {
  const p = lfDoc(NW_PREFS_ID) || {};
  return {
    ...{ level: "balanced", spread: "balanced", block: 120, learn: 4, first: 8, ...p },
    ...{ auto: p.auto || {}, times: p.times || {}, no: p.no || [], profiles: p.profiles || [] },
  };
}
async function nwPrefSave(fields) {
  const { id, ...old } = nwPref();
  const r = await lfSaveDoc(NW_PREFS_ID, { ...old, ...fields });
  if (lfCurrentView()?.id === "week") lfDraw();
  return r;
}
/* how an activity is planned: this week's answer, else the lasting one */
const nwAuto = (act) => nw.answers.auto?.[act] || nwPref().auto[act] || "auto";
const nwLevel = () => nw.answers.level ?? nwPref().level;
const nwSpread = () => nw.answers.spread || nwPref().spread;

/* ---------- load and store ---------- */
const nwDocId = (key) => "_lw_" + key;
const nwSorted = (ops) => [...ops].sort((a, b) => a.s - b.s || (a.id < b.id ? -1 : 1));
function nwMake(week) {
  const key = lfWeekKey(week),
    doc = lfDoc(nwDocId(key)) || {},
    a = nwOldAnswers(doc, week);
  return {
    week: lfWeekStart(week),
    key,
    way: doc.way || "",
    mode: doc.mode === "travel" ? null : doc.mode || null,
    /* a stored draft is not opened in the middle: the week and its commitments come first, with the way back into it */
    step: doc.step === "done" && (doc.way || Object.values(doc.ops || {}).some((o) => o?.eventId)) ? "done" : "start",
    resume: doc.step && !["week", "start", "done"].includes(doc.step) ? doc.step : "",
    answers: {
      ...a,
      ...{ q: a.q || {}, want: a.want || {}, tasks: a.tasks || {}, un: a.un || {}, off: a.off || [] },
      ...{ trips: a.trips || {}, auto: a.auto || {}, days: a.days || {}, est: a.est || {}, due: a.due || {} },
      ...{ flex: a.flex || {}, part: a.part || {}, prep: a.prep || [] },
    },
    ops: nwSorted(Object.values(doc.ops || {}).filter(Boolean)),
    status: doc.status || "draft",
    at: doc.at || 0,
    ...{ undo: [], redo: [], dirty: false, saving: "", pick: null, say: null, run: null, msg: "", jump: true },
    ...{ trips: [], sel: "", alts: null },
  };
}
/* drafts of before 2.0: days away were whole days of a "travel week" */
function nwOldAnswers(doc, week) {
  const a = doc.answers || {};
  if (doc.mode !== "travel" || !a.away?.length || a.trips) return a;
  const { away, ...rest } = a,
    [from, to] = [away[0], away.at(-1)];
  const trip = {
    ...{ key: "own_" + from, ids: [], manual: true, name: "Away", from, to, only: away, is: "away", pol: { "*": "no" } },
    ...{ s: lwAt(from, 0), e: lwAt(to, 1440), sig: from + "~" + to },
  };
  return { ...rest, keepfree: (a.keepfree || []).filter((k) => !k.away || k.from), trips: { [trip.key]: trip } };
}
/* the open draft; reads a newer copy that another window has stored, as long as nothing is unsaved here */
function nwGet() {
  if (!nw || nw.week < nwThisWeek()) nw = nwMake(nwDefaultWeek());
  const doc = lf.raw.get(nwDocId(nw.key));
  if (doc && doc.at > nw.at && !nw.dirty && !nw.run) nw = { ...nwMake(nw.week), step: doc.step || "start", resume: "" };
  return nw;
}
function nwOpenWeek(week) {
  /* opened again it would be read before the last change is stored */
  if (nw?.run || nw?.week === lfWeekStart(week)) return;
  nwSave();
  lfPopClose();
  nw = nwMake(week);
  if (lfCurrentView()?.id === "week") watchRange();
  lfDraw();
}
/* the way is not part of an undo step: going back never throws anybody out of the way they plan in */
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
  const ok = await lfSaveDoc(nwDocId(s.key), { ...nwPlain(s), way: s.way, ops, week: s.key, from: s.week, at: s.at });
  if (!ok) s.dirty = true;
  s.saving = ok ? "Saved" : "Not saved";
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
  Object.assign(nw, { redo: [], mergeKey: merge, mergeAt: Date.now(), msg: "", alts: null });
  if (!nw.say?.busy) nw.say = null;
  nwTouch();
  lfDraw();
}
function nwBack(from, to) {
  if (nw.run || !nw[from].length) return;
  nw[to].push(structuredClone(nwPlain(nw)));
  Object.assign(nw, nw[from].pop(), { pick: null, say: null, mergeKey: "", msg: "", alts: null });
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
  const text = "All answers and planned blocks of this week are deleted." + kept;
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
  return { id: ev.id || "", s: +s, e: +end, name: ev.summary || "(no title)", cat, kind, free, own, dl: !!dld };
}
/* everything that was read, also of the weeks after this one */
const nwBusyAll = () => lwBusy(allEvents(false).map(nwEvent));
function nwBusy(all = nwBusyAll()) {
  const a = lwAt(nw.week, 0),
    b = lwAt(nwEnd(), 1440),
    moved = new Set(nw.ops.filter((o) => o.mv && nwOpen(o) && !nwIsOff(o)).map((o) => o.mv.eventId));
  /* an event that the draft moves stands at its new time only */
  return all.filter((x) => x.s < b && x.e > a && !moved.has(x.id));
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
const nwActOf = (x) => {
  if (x.goalId) return "goal:" + x.goalId;
  if (x.kind === "cook" || x.kind === "shop") return x.kind;
  return x.kind === "event" || x.kind === "rest" ? "" : "cat:" + (x.cat || "Privat");
};
/* where this activity cannot be: trips, and days it was ruled out for */
function nwBlocksFor(x) {
  const act = nwActOf(x);
  return act ? lrBlocks(nw.trips, nw.answers.avoid, act, x.taskId) : [];
}
/* days with at least two hours in which the activity may be planned */
function nwOpenDays(act) {
  const blocks = lrBlocks(nw.trips, null, act).map((b) => [b.s, b.e]);
  return nwDays().filter((d) => lwLen(lrMinus(lwAt(d, 480), lwAt(d, 1320), blocks)) >= 120);
}
const nwTripDays = (trips = nw.trips) => nwDays().filter((d) => trips.some((t) => lrOnDay(t, d)));
/* preferred time: this week's wish, else the goal's own, plus the habits that were confirmed */
function nwPrefTimes(g, prefs) {
  const part = nw.answers.part[g.id];
  if (part) return { days: prefs.days, from: LW_PART_HOURS[part][0], to: LW_PART_HOURS[part][1] };
  const also = (nwPref().times[g.id] || []).filter((t) => !t.until || t.until >= nw.week);
  return also.length ? { ...prefs, also } : prefs;
}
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
  /* days away make the week shorter, they do not squeeze its routines into the rest */
  const level = (k) => Math.ceil(lfAmount(g, k) * per - 1e-9),
    usual = Math.ceil(lfWeekTarget(goal, nw.week, nwModes()).target * per - 1e-9),
    /* an alternative plan aims at another level, but never at more than nothing in a paused week */
    aim = usual && nw.answers.tier ? Math[nw.answers.tier === "min" ? "min" : "max"](usual, level(nw.answers.tier)) : usual,
    act = "goal:" + goal.id,
    days = nwDays().filter((d) => lfInGoal(goal, d)),
    left = nwOpenDays(act).filter((d) => days.includes(d)).length,
    rec = lrScale({ n: aim, floor: hours ? 0 : level("min"), days: days.length, left });
  const target = nw.answers.want[goal.id] ?? rec;
  const auto = nwAuto(act),
    open = Math.max(0, Math.ceil(target - done - planned - 1e-9));
  /* possible on a trip without an appointment, and what the user made flexible */
  const onTrip = nw.trips.some((t) => lrTripPolicy(t, act) === "flex" && t.is && t.is !== "later"),
    flex = auto === "flex" ? open : Math.max(nw.answers.flex[goal.id] || 0, onTrip ? Math.max(0, usual - Math.max(target, rec)) : 0);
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
      prefs: nwPrefTimes(goal, nwPrefs(g)),
      sessions,
    },
    ...{ act, auto, usual, rec, flex, onTrip, hours, daysLeft: left, min: Math.min(level("min"), usual), std: level("std"), stretch: level("stretch") },
    ...{ target, have: done + planned, done, open },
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
  return nwDays().map((d) => ({ d, from: Math.max(nwPref().first, Math.min(dayWindow(lfParse(d)).from, ...early)), to: 22 }));
}
/* what is known about the trips of this week: the calendar says when, the answers say what they mean */
function nwTripList(all, known) {
  const own = nw.answers.trips,
    from = nw.week,
    to = nwEnd(),
    here = (t) => t.from <= to && t.to >= from;
  /* a trip that goes on from another week was explained there already */
  const before = lfDocs("_lw_")
    .filter((x) => x.week && x.week !== nw.key)
    .flatMap((x) => Object.values(x.answers?.trips || {}))
    .filter((t) => t && here(t) && t.is);
  if (!known) return Object.values(own).filter(here);
  const list = lrTrips(all, from, to).map((t) => {
    const whole = { ...t, s: lwAt(t.from, 0), e: lwAt(t.to, 1440) },
      same = (x) => x.key === t.key || x.ids?.some((id) => t.ids.includes(id));
    const at = Object.values(own).find(same) || before.find(same);
    if (!at) return { ...whole, is: "" };
    if (at.sig !== t.sig) return { ...whole, key: at.key, pol: at.pol, is: "", again: true };
    return { ...whole, ...at, ids: t.ids, name: t.name, days: t.days };
  });
  const hand = [...Object.values(own), ...before].filter((t) => t.manual && here(t) && !t.gone),
    seen = new Set(Object.values(own).filter((t) => t.gone).map((t) => t.key));
  for (const t of hand) if (!list.some((x) => x.key === t.key) && !seen.has(t.key)) list.push({ days: lrDaysOf(t.from, t.to), ...t });
  return list.sort((a, b) => a.s - b.s);
}
/* how full a day may get: what was chosen, else a suggestion from the day itself */
function nwDayIdea(d, load) {
  if ([0, 6].includes(lfParse(d).getDay())) return "light";
  const l = load?.days.find((x) => x.d === d);
  return l && l.busyMin >= 420 ? "light" : "normal";
}
const nwDayKind = (ctx, d) => nw.answers.days[d] || nwDayIdea(d, ctx.load);
/* everything one drawing or one decision needs */
function nwCtx() {
  const cal = nwCal(),
    all = nwBusyAll();
  nw.trips = nwTripList(all, cal.ok);
  const busy = nwBusy(all),
    goals = nwGoals(),
    now = Date.now();
  const windows = nwWindows(goals),
    keepfree = nw.answers.keepfree || [];
  /* a failed block that is in the calendar after all does not clash with itself */
  const conf = lwConflicts(lwReconcile(nw.ops, busy), busy, { now, keepfree, blocksFor: nwBlocksFor });
  const load = lwLoad(busy, nw.ops, windows),
    ctx = { cal, all, busy, goals, now, windows, keepfree, conf, load, trips: nw.trips };
  /* a fuller or calmer week changes every day a little, not only the sum; a day that was set by hand stays as set */
  const more = lfClamp(0.6, 1.4, nwPct() / 65);
  const cap = (d) => {
    const k = LR_DAY_KINDS[nwDayKind(ctx, d)];
    return nw.answers.days[d] ? k : { opMin: Math.round((k.opMin * more) / 15) * 15, count: k.count && Math.max(1, Math.round(k.count * more)) };
  };
  ctx.caps = { ...LW_CAPS, byDay: Object.fromEntries(nwDays().map((d) => [d, cap(d)])) };
  ctx.cap = lrCapacity({ busy, ops: nw.ops, windows, keepfree, trips: nw.trips, now });
  return ctx;
}
const nwState = (ctx) => ({
  ...{ week: nw.week, ops: nw.ops, goals: ctx.goals, busy: ctx.busy, windows: ctx.windows, now: ctx.now },
  ...{ answers: nw.answers, caps: ctx.caps, blocksFor: nwBlocksFor },
});
const nwAsked = (ctx, ops) => ({
  ...{ busy: ctx.busy, ops, windows: ctx.windows, now: ctx.now },
  ...{ keepfree: ctx.keepfree, avoid: nw.answers.avoid, caps: ctx.caps, blocksFor: nwBlocksFor },
});
/* what stands in the way of this block and is not accepted; protected time only counts when it is written too */
function nwHits(ctx, op) {
  if (op.kind === "rest" && !nw.answers.restCal) return [];
  return (ctx.conf.get(op.id) || []).filter((c) => !c.ok);
}
function nwHitText(c) {
  if (c.type === "past") return "is in the past";
  if (c.type === "rule") return /^(Travel|Packing): /.test(c.name) ? `falls into ${c.name[0].toLowerCase() + c.name.slice(1)}` : /^Not on /.test(c.name) ? `should not be ${c.name.slice(4)}` : `is skipped during “${c.name}”`;
  if (c.type === "ask") return `is not answered for “${c.name}”`;
  if (c.type === "moved") return "was moved or deleted in Google meanwhile";
  return `overlaps ${c.name || "another block"} by ${effTxt(c.min)}`;
}
const nwClock = (ms) => hmMs(ms);
const nwDayOf = (ms) => LF_WEEKDAYS[new Date(ms).getDay()];
const nwWhen = (o) => `${nwDayOf(o.s)} ${nwClock(o.s)}`;
const nwSpanOf = (o) => `${lfDayText(lfYmd(o.s))} ${nwClock(o.s)}–${nwClock(o.e)}`;
const nwTimes = (list) => nwList([...list].sort((a, b) => a.s - b.s).map(nwWhen));
const nwList = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1));
