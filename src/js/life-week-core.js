/*LW-CORE-START*/
/* Week draft engine: plain data in, plain data out; nothing here writes anywhere. Uses the lf date helpers
   and lfMinOfDay of life-core.js. No input is changed; new arrays/objects are returned.

   Conventions
     d, week   "yyyy-mm-dd" (week: any day of it, usually the Monday)     s, e, now, after, until   ms, local time
     hours     number (18.5) or "18:30"            prefs   {days:[0-6] as Date.getDay (0 = Sunday), from, to}
     op        {id, kind:"session"|"cook"|"shop"|"task"|"rest"|"event", goalId?, taskId?, batchId?, recipeId?, name, cat,
                s, e, locked?, overlapOk?, okWith?:[key], status:"draft"|"saved"|"failed", eventId?, err?,
                src:"proposal"|"user"|"ai"}
     windows   [{d, from, to}] in hours: the only time anything is proposed in
     keepfree  [{d, from?, to?}] (whole day without from/to)
     avoid     {goalId:[d]}
     caps      {opMin:240, count:3, dayMin:null, byDay:{d:{…}}}   per day: drafted minutes, drafted blocks, events + drafts
     blocksFor (op or item) -> [{s,e,name,pol}] where this activity may not be (life-week-rules.js)
     pre, post minutes an op needs before and after it, such as the way there

   lwWindows(week, {from=8, to=22}={}) -> 7 windows, Monday first
   lwBusy(events) -> [{id,s,e,name,cat,kind,free,blocks,own?}] sorted by s. own: false = not made by the app. In: s/e as ms, Date or ISO string,
        kind "event"(default)|"multi"|"allday". blocks=false for multi, allday and free ones.
   lwConflicts(ops, busy, {now, keepfree}={}) -> Map opId -> [{with,name,type:"event"|"op"|"past"|"rest"|"rule"|"ask",min,key,ok}]
        Only ops with a conflict; saved ops are not listed. ok=true: accepted by the user (never for "past").
   lwAccept(op, conflicts) -> op copy with overlapOk and okWith: exactly these overlaps are accepted
   lwSlots({busy, ops, windows, minutes, goalId, prefs, after, until, keepfree, avoid:[d], taken:[d], distinct,
            buffer=15, max=3, spread}) -> [{d,s,e,inPrefs,why}] best first; taken = days that already have this goal
   lwPropose({goals, tasks, busy, ops, windows, caps, now, keepfree, avoid, buffer=15})
        goals [{id,name,cat,left,minutes=60,prefs,prio=2,due,distinct,days:[d],kind?:"cook"}]; left = sessions open
              this week INCLUDING the ones already in ops
        tasks [{id,name,cat,minutes=60,due,prio=2,prefs}]; a task with an op is skipped
        -> {ops: only the new ops, unplaced:[{name,why,n,goalId?,taskId?}]}
   lwLoad(busy, ops, windows) -> {days:[{d,busyMin,opMin,freeMin}], busyMin, opMin, freeMin}; inside the windows
   lwReconcile(ops, busy) -> ops; a "failed" op whose event exists after all becomes "saved" with its eventId
   lwRevalidate(ops, freshBusy, {now, keepfree}={}) -> {ok:[op], changed:[{op,conflicts}]}; saved ops in neither
   lwApplyPlan(ops, {busy}={}) -> [{key,opId,kind,name,cat,s,e,op}] in time order. key is stable per op. Saved ops,
        ops with an eventId and (with busy) failed ops found in the calendar are left out.
   lwParse(text, {week, goals}) -> [cmd, ...] or null (null as soon as any part is not understood)
        {cmd:"keepfree",d,from?,to?} {cmd:"move",goal,d,at?,old?,part?} {cmd:"count",goal,n} {cmd:"avoid",goal,d}
        {cmd:"before",name,d}       goal = goal id, from/to/at = "HH:MM"; hours 1-6 without am/pm mean afternoon.
        old = the day the session is taken from, part = "m"|"a"|"e" (morning, afternoon, evening)
        Cooking needs a goal with area "food" (or id "cook") in goals.
   lwOtherWeek(text, week, today) -> true when the text says "next/this week" and means another one than `week`
   lwCheckCmd(cmd, {week, goals}) -> clean copy of the command or null (use for every AI answer)
   lwRun(state, cmd) -> {ops, answers, changed, notes:[text]}
        state {week, ops, goals (as in lwPropose), busy, windows, caps, now, answers:{keepfree,avoid,count,before}}
        cmd must have passed lwCheckCmd (lwRun checks again). Saved and locked ops are never moved or removed.
        Pass answers.keepfree / answers.avoid on to lwPropose, lwSlots and lwConflicts.
   lwHolidays(year) -> Map d -> English name (Austria)
   lwShopNote(d) -> "closed" | "check hours" | ""   (groceries only)
   lwSpecial(week, {modes, events}={}) -> {kind:"christmas"|"travel"|"exam"|"normal", name}; a question to ask,
        name may contain calendar text (escape it) */

const LW_MIN = 6e4;
const LW_STEP = 15 * LW_MIN;
const LW_CAPS = { opMin: 240, count: 3, dayMin: null };

/* ---------- time ---------- */
const lwMs = (x) => (x == null ? NaN : +new Date(x));
/* minutes after midnight -> ms; built from the calendar date so that DST days stay right */
function lwAt(d, min) {
  const x = lfParse(d);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate(), 0, min).getTime();
}
const lwSpan = (w) => [lwAt(w.d, lfMinOfDay(w.from, 0)), lwAt(w.d, lfMinOfDay(w.to, 1440))];
const lwHm = (ms) => String(new Date(ms).getHours()).padStart(2, "0") + ":" + lwPad(new Date(ms).getMinutes());
const lwPad = (n) => String(n).padStart(2, "0");
const lwLen = (list) => list.reduce((m, [a, b]) => m + (b - a), 0) / LW_MIN;
const lwCut = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/* sorted union of [s,e] pairs inside [lo,hi] */
function lwUnion(list, lo, hi) {
  const out = [];
  const cut = list.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => b > a);
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function lwWindows(week, { from = 8, to = 22 } = {}) {
  const monday = lfWeekStart(week);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => ({ d: lfAdd(monday, i), from, to }));
}

/* ---------- calendar ---------- */
function lwBusy(events) {
  return (events || [])
    .map((x) => {
      const kind = x.kind === "multi" || x.kind === "allday" ? x.kind : "event";
      const free = !!x.free;
      const base = { id: x.id || "", s: lwMs(x.s), e: lwMs(x.e), name: x.name || "", cat: x.cat || "" };
      const more = Object.fromEntries(["own", "dl", "series"].filter((k) => x[k] != null).map((k) => [k, x[k]]));
      return { ...base, kind, free, blocks: kind === "event" && !free, ...more };
    })
    .filter((x) => x.e > x.s)
    .sort((a, b) => a.s - b.s || a.e - b.e);
}
/* events that take time; accepts raw or normalised lists */
const lwHard = (busy) => lwBusy(busy).filter((x) => x.blocks);
const lwKept = (keepfree) => (keepfree || []).map((k) => lwSpan(k));

function lwLoad(busy, ops, windows) {
  const hard = lwHard(busy).map((x) => [x.s, x.e]);
  const own = (ops || []).filter((o) => o.kind !== "rest").map((o) => [o.s, o.e]);
  const days = (windows || []).map((w) => {
    const [lo, hi] = lwSpan(w);
    const busyMin = lwLen(lwUnion(hard, lo, hi));
    const opMin = lwLen(lwUnion(hard.concat(own), lo, hi)) - busyMin;
    return { d: w.d, busyMin, opMin, freeMin: (hi - lo) / LW_MIN - busyMin - opMin };
  });
  const sum = (k) => days.reduce((m, x) => m + x[k], 0);
  return { days, busyMin: sum("busyMin"), opMin: sum("opMin"), freeMin: sum("freeMin") };
}

/* ---------- conflicts ---------- */
const lwKey = (id, s, e) => id + "@" + s + "-" + e;
function lwHit(op, other, type) {
  const min = lwCut(op.s, op.e, other.s, other.e) / LW_MIN;
  if (!min) return null;
  const key = lwKey(other.id, other.s, other.e);
  const ok = !!op.overlapOk && (!op.okWith || op.okWith.includes(key));
  return { with: other.id, name: other.name || "", type, min: Math.round(min), key, ok };
}
function lwOpHits(op, ops, hard, { now, keepfree, blocksFor }) {
  const out = [];
  if (now != null && op.s < lwMs(now)) {
    const min = Math.round((Math.min(op.e, lwMs(now)) - op.s) / LW_MIN);
    out.push({ with: "", name: "", type: "past", min, key: "past", ok: false });
  }
  const self = op.eventId || op.mv?.eventId;
  for (const ev of hard) if (!self || ev.id !== self) out.push(lwHit(op, ev, "event"));
  const inCal = new Set(hard.map((x) => x.id));
  for (const o of ops) {
    /* a saved op that is in the calendar is already counted as an event */
    if (o.id === op.id || (o.eventId && inCal.has(o.eventId))) continue;
    const type = o.kind === "rest" || op.kind === "rest" ? "rest" : "op";
    const hit = lwHit(op, o, type);
    if (hit && o.overlapOk && (!o.okWith || o.okWith.includes(lwKey(op.id, op.s, op.e)))) hit.ok = true;
    out.push(hit);
  }
  for (const k of keepfree || []) {
    const [s, e] = lwSpan(k);
    out.push(lwHit(op, { id: "keep:" + k.d, name: "Kept free", s, e }, "rest"));
  }
  /* days on which this activity is paused or not decided */
  for (const b of op.kind === "rest" || !blocksFor ? [] : blocksFor(op))
    out.push(lwHit(op, { id: "rule:" + b.name, name: b.name, s: b.s, e: b.e }, b.pol === "ask" ? "ask" : "rule"));
  return out.filter(Boolean);
}
function lwConflicts(ops, busy, opts = {}) {
  const hard = lwHard(busy),
    map = new Map();
  for (const op of ops || []) {
    if (op.status === "saved") continue;
    const hits = lwOpHits(op, ops, hard, opts);
    if (hits.length) map.set(op.id, hits);
  }
  return map;
}
const lwAccept = (op, conflicts) => ({
  ...op,
  overlapOk: true,
  okWith: (conflicts || []).filter((c) => c.type !== "past").map((c) => c.key),
});

/* ---------- applying ---------- */
function lwReconcile(ops, busy) {
  const list = lwBusy(busy);
  const used = new Set((ops || []).map((o) => o.eventId).filter(Boolean));
  return (ops || []).map((op) => {
    if (op.status !== "failed" || op.eventId) return op;
    /* never an event the user made: taking the block back would delete it */
    const same = (x) => x.s === op.s && x.e === op.e && x.name === op.name;
    const ev = list.find((x) => x.id && x.own !== false && !used.has(x.id) && same(x));
    if (!ev) return op;
    used.add(ev.id);
    const { err, ...rest } = op;
    return { ...rest, status: "saved", eventId: ev.id };
  });
}
const lwWritten = (op) => op.status === "saved" || !!op.eventId;
function lwRevalidate(ops, freshBusy, opts = {}) {
  const all = lwReconcile(ops, freshBusy);
  const map = lwConflicts(all, freshBusy, opts);
  const ok = [],
    changed = [];
  for (const op of all) {
    if (lwWritten(op)) continue;
    const conflicts = (map.get(op.id) || []).filter((c) => !c.ok);
    if (conflicts.length) changed.push({ op, conflicts });
    else ok.push(op);
  }
  return { ok, changed };
}
function lwApplyPlan(ops, { busy } = {}) {
  return (busy ? lwReconcile(ops, busy) : ops || [])
    .filter((op) => !lwWritten(op))
    .sort((a, b) => a.s - b.s || String(a.id).localeCompare(String(b.id)))
    .map((op) => {
      const { id, kind, name, cat, s, e } = op;
      return { key: "lw:" + id, opId: id, kind, name, cat, s, e, op };
    });
}

/* ---------- slots ---------- */
function lwInPrefs(prefs, s, e, d) {
  if (!prefs) return true;
  /* confirmed habits: a weekday with a part of the day */
  const habit = (x) => {
    const [from, to] = LW_PART_HOURS[x.part];
    return lfParse(d).getDay() === x.dow && s >= lwAt(d, lfMinOfDay(from)) && e <= lwAt(d, lfMinOfDay(to));
  };
  if (prefs.also?.some(habit)) return true;
  if (prefs.days && prefs.days.length && !prefs.days.includes(lfParse(d).getDay())) return false;
  return s >= lwAt(d, lfMinOfDay(prefs.from, 0)) && e <= lwAt(d, lfMinOfDay(prefs.to, 1440));
}
/* everything that may not be overlapped; a buffer around events and blocks */
function lwBlocked(q) {
  const pad = (q.buffer ?? 15) * LW_MIN;
  const list = lwHard(q.busy).map((x) => [x.s - pad, x.e + pad]);
  for (const o of q.ops || []) {
    const p = o.kind === "rest" ? 0 : pad;
    list.push([o.s - Math.max(p, (o.pre || 0) * LW_MIN), o.e + Math.max(p, (o.post || 0) * LW_MIN)]);
  }
  return list.concat(lwKept(q.keepfree), (q.blocks || []).map((b) => [b.s, b.e]));
}
/* free quarter-hour starts of one day */
function lwStarts(w, q, blocked) {
  const [lo, hi] = lwSpan(w);
  const taken = lwUnion(blocked, lo, hi);
  const len = q.minutes * LW_MIN,
    end = Math.min(hi, q.until == null ? hi : lwMs(q.until));
  const from = Math.max(lo, q.after == null ? lo : lwMs(q.after));
  const out = [];
  for (let s = Math.ceil(from / LW_STEP) * LW_STEP; s + len <= end; s += LW_STEP)
    if (!taken.some(([a, b]) => s < b && s + len > a)) out.push({ d: w.d, s, e: s + len });
  return out;
}
function lwWhy(c) {
  const parts = [c.inPrefs ? "in your preferred time" : "outside your preferred time"];
  if (c.same) parts.push("second one that day");
  else if (c.near) parts.push("next to another day with it");
  parts.push(c.load ? "day has " + Math.round(c.load / 6) / 10 + " h planned" : "nothing else that day");
  return parts.join(", ");
}
/* candidates of one day with what the ranking needs */
function lwDayCands(w, q, blocked) {
  const own = (q.ops || []).filter((o) => q.goalId && o.goalId === q.goalId).map((o) => lfYmd(o.s));
  const days = own.concat(q.taken || []);
  const same = days.includes(w.d);
  if ((q.avoid || []).includes(w.d) || (q.distinct && same)) return [];
  const near = !!q.spread && (days.includes(lfAdd(w.d, -1)) || days.includes(lfAdd(w.d, 1)));
  const l = lwLoad(q.busy, q.ops, [w]).days[0];
  const load = l.busyMin + l.opMin;
  return lwStarts(w, q, blocked)
    .map((c) => ({ ...c, inPrefs: lwInPrefs(q.prefs, c.s, c.e, c.d), same, near, load }))
    .sort((a, b) => b.inPrefs - a.inPrefs || a.s - b.s);
}
const lwRank = (a, b) => b.inPrefs - a.inPrefs || a.same - b.same || a.near - b.near || a.load - b.load || a.s - b.s;
/* how work is spread: as early as possible, or on few days so that the others stay free */
const LW_RANKS = {
  early: (a, b) => a.d.localeCompare(b.d) || b.inPrefs - a.inPrefs || a.s - b.s,
  late: (a, b) => b.d.localeCompare(a.d) || b.inPrefs - a.inPrefs || a.s - b.s,
  few: (a, b) => b.inPrefs - a.inPrefs || b.load - a.load || a.s - b.s,
};
/* one per day first; further times of a day only when there are too few days */
function lwSlots(q) {
  if (!(q.minutes > 0)) return [];
  const blocked = lwBlocked(q),
    max = q.max ?? 3;
  const perDay = (q.windows || []).map((w) => lwDayCands(w, q, blocked)).filter((l) => l.length);
  const rank = q.asap ? (a, b) => a.s - b.s : LW_RANKS[q.strategy] || lwRank;
  const out = perDay.map((l) => l[0]).sort(rank);
  const rest = perDay.flat().sort(rank);
  for (const c of rest) {
    if (out.length >= max) break;
    if (!out.some((x) => lwCut(x.s, x.e, c.s, c.e) > 0)) out.push(c);
  }
  return out.slice(0, max).map((c) => ({ d: c.d, s: c.s, e: c.e, inPrefs: c.inPrefs, why: lwWhy(c) }));
}

/* ---------- proposal ---------- */
/* windows of the days where one more block of `minutes` stays within the caps */
function lwRoom(q, ops, minutes) {
  const caps = { ...LW_CAPS, ...q.caps };
  return (q.windows || []).filter((w) => {
    const day = { ...caps, ...caps.byDay?.[w.d] };
    const own = ops.filter((o) => o.kind !== "rest" && lfYmd(o.s) === w.d);
    const opMin = lwLen(own.map((o) => [o.s, o.e]));
    if (own.length + 1 > day.count || opMin + minutes > day.opMin) return false;
    if (day.dayMin == null) return true;
    const l = lwLoad(q.busy, ops, [w]).days[0];
    return l.busyMin + l.opMin + minutes <= day.dayMin;
  });
}
function lwItemQuery(q, item, ops, after) {
  const overdue = item.due && q.windows.length && item.due < q.windows[0].d;
  return {
    busy: q.busy,
    ops,
    minutes: item.minutes,
    goalId: item.goalId,
    prefs: item.prefs,
    after,
    until: item.due && !overdue ? lwAt(item.due, 1440) : null,
    keepfree: q.keepfree,
    avoid: (q.avoid || {})[item.goalId],
    blocks: q.blocksFor?.(item),
    strategy: item.strategy,
    taken: item.days,
    distinct: item.distinct,
    buffer: q.buffer,
    spread: true,
    max: 1,
    asap: !!overdue,
  };
}
function lwWhyNot(q, item, base) {
  const before = base.until ? " before the end of " + lfDayText(item.due) : "";
  if (lwSlots({ ...base, windows: q.windows }).length) return "the days with free time are busy enough" + before;
  if (base.blocks?.length && lwSlots({ ...base, windows: q.windows, blocks: null }).length)
    return "the only free time is on days you skip it" + before;
  const loose = { ...base, windows: q.windows, keepfree: null, avoid: null, blocks: null };
  if (lwSlots(loose).length) return "the only free time is on days you keep free" + before;
  if (item.distinct && lwSlots({ ...loose, distinct: false }).length) return "every free day already has one";
  return "no free time of " + item.minutes + " min" + before;
}
/* one entry per block still to place, in placing order: deadline, then priority, then in turns */
function lwQueue(goals, tasks, ops) {
  const out = [];
  for (const g of goals || []) {
    const have = ops.filter((o) => o.goalId === g.id && (o.kind === "session" || o.kind === "cook")).length;
    const item = { goalId: g.id, name: g.name || "", cat: g.cat || "Privat", minutes: g.minutes || 60 };
    const more = { kind: g.kind === "cook" ? "cook" : "session", prio: g.prio || 2, due: g.due || "" };
    const rest = { prefs: g.prefs, distinct: !!g.distinct, days: g.days };
    for (let turn = 0; turn < (g.left || 0) - have; turn++) out.push({ ...item, ...more, ...rest, turn });
  }
  for (const t of tasks || []) {
    if (ops.some((o) => o.taskId === t.id)) continue;
    const item = { taskId: t.id, name: t.name || "", cat: t.cat || "Privat", minutes: t.minutes || 60 };
    out.push({ ...item, kind: "task", prio: t.prio || 2, due: t.due || "", prefs: t.prefs, turn: 0 });
  }
  const due = (x) => x.due || "9999";
  return out.sort((a, b) => due(a).localeCompare(due(b)) || a.prio - b.prio || a.turn - b.turn);
}
function lwNewOp(item, slot, ops) {
  const base = "w_" + (item.goalId || item.taskId) + "_" + slot.s;
  let id = base;
  for (let i = 2; ops.some((o) => o.id === id); i++) id = base + "_" + i;
  const ref = item.goalId ? { goalId: item.goalId } : item.taskId ? { taskId: item.taskId } : {};
  const { kind, name, cat } = item;
  return { id, kind, ...ref, name, cat, s: slot.s, e: slot.e, status: "draft", src: "proposal" };
}
function lwPropose(q) {
  const all = [...(q.ops || [])],
    made = [],
    unplaced = new Map();
  const full = { ...q, windows: q.windows || [] };
  for (const item of lwQueue(q.goals, q.tasks, all)) {
    const base = lwItemQuery(full, item, all, q.now);
    const [slot] = lwSlots({ ...base, windows: lwRoom(full, all, item.minutes) });
    if (slot) {
      const op = lwNewOp(item, slot, all);
      all.push(op);
      made.push(op);
      continue;
    }
    const key = item.goalId || "task:" + item.taskId;
    const ref = item.goalId ? { goalId: item.goalId } : { taskId: item.taskId };
    if (unplaced.has(key)) unplaced.get(key).n++;
    else unplaced.set(key, { ...ref, name: item.name, why: lwWhyNot(full, item, base), n: 1 });
  }
  return { ops: made, unplaced: [...unplaced.values()] };
}

/* ---------- holidays and special weeks ---------- */
/* Gregorian Easter (anonymous algorithm) */
function lwEaster(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return y + "-" + lwPad(Math.floor(n / 31)) + "-" + lwPad((n % 31) + 1);
}
function lwHolidays(year) {
  const easter = lwEaster(Number(year));
  const fixed = (md, name) => [year + "-" + md, name];
  const moved = (days, name) => [lfAdd(easter, days), name];
  const list = [
    fixed("01-01", "New Year's Day"),
    fixed("01-06", "Epiphany"),
    moved(1, "Easter Monday"),
    fixed("05-01", "Labour Day"),
    moved(39, "Ascension Day"),
    moved(50, "Whit Monday"),
    moved(60, "Corpus Christi"),
    fixed("08-15", "Assumption Day"),
    fixed("10-26", "National Day"),
    fixed("11-01", "All Saints' Day"),
    fixed("12-08", "Immaculate Conception"),
    fixed("12-25", "Christmas Day"),
    fixed("12-26", "St Stephen's Day"),
  ];
  return new Map(list.sort((a, b) => a[0].localeCompare(b[0])));
}
function lwShopNote(d) {
  const day = lfYmd(d),
    md = day.slice(5);
  if (lfParse(day).getDay() === 0) return "closed";
  /* shops may open on 8.12. although it is a holiday */
  if (md === "12-08" || md === "12-24" || md === "12-31") return "check hours";
  return lwHolidays(day.slice(0, 4)).has(day) ? "closed" : "";
}
const LW_TRAVEL = /(flight|flug|hotel|trip|travel|vacation|holiday|urlaub|reise|ferien)/i;
function lwSpecial(week, { modes, events } = {}) {
  const from = lfWeekStart(week),
    to = lfAdd(from, 6);
  const days = lwWindows(from).map((w) => w.d);
  if (days.some((d) => /-12-2[456]$/.test(d))) return { kind: "christmas", name: "Christmas week" };
  const trip = lwBusy(events).find(
    (x) => x.kind !== "event" && LW_TRAVEL.test(x.name) && x.s < lwAt(to, 1440) && x.e > lwAt(from, 0),
  );
  if (trip) return { kind: "travel", name: "Travel week: " + trip.name };
  if ((modes || []).some((m) => m.kind === "exam" && m.from <= to && m.to >= from))
    return { kind: "exam", name: "Exam week" };
  return { kind: "normal", name: "Normal week" };
}

/* ---------- commands ---------- */
const lwTime = (x) => typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(x);
function lwCheckCmd(cmd, { week, goals } = {}) {
  if (!cmd || typeof cmd !== "object" || !week) return null;
  const from = lfWeekStart(week);
  const dayOk = () => lwWindows(from).some((w) => w.d === cmd.d);
  const goalOk = () => (goals || []).some((g) => g.id === cmd.goal);
  const out = { cmd: cmd.cmd };
  if (cmd.cmd === "keepfree") {
    if (!dayOk()) return null;
    for (const k of ["from", "to"]) if (cmd[k] != null && !lwTime(cmd[k])) return null;
    if ((cmd.from || "00:00") >= (cmd.to || "24:00")) return null;
    return { ...out, d: cmd.d, ...(cmd.from && { from: cmd.from }), ...(cmd.to && { to: cmd.to }) };
  }
  if (cmd.cmd === "move") {
    if (!dayOk() || !goalOk() || (cmd.at != null && (!lwTime(cmd.at) || cmd.at === "24:00"))) return null;
    if (cmd.old != null && !lwWindows(from).some((w) => w.d === cmd.old)) return null;
    if (cmd.part != null && !Object.hasOwn(LW_PART_HOURS, cmd.part)) return null;
    const more = Object.fromEntries(["at", "old", "part"].filter((k) => cmd[k]).map((k) => [k, cmd[k]]));
    return { ...out, goal: cmd.goal, d: cmd.d, ...more };
  }
  if (cmd.cmd === "count")
    return goalOk() && Number.isInteger(cmd.n) && cmd.n >= 0 && cmd.n <= 14
      ? { ...out, goal: cmd.goal, n: cmd.n }
      : null;
  if (cmd.cmd === "avoid") return dayOk() && goalOk() ? { ...out, goal: cmd.goal, d: cmd.d } : null;
  if (cmd.cmd !== "before" || !dayOk() || typeof cmd.name !== "string") return null;
  const name = cmd.name.trim();
  return name && name.length <= 80 && !/[\u0000-\u001f]/.test(name) ? { ...out, name, d: cmd.d } : null;
}

/* ---------- sentences ---------- */
const LW_DAYS = {
  monday: 0,
  tuesday: 1,
  wednesday: 2,
  thursday: 3,
  friday: 4,
  saturday: 5,
  sunday: 6,
  mon: 0,
  tue: 1,
  tues: 1,
  wed: 2,
  thu: 3,
  thur: 3,
  thurs: 3,
  fri: 4,
  sat: 5,
  sun: 6,
  montag: 0,
  dienstag: 1,
  mittwoch: 2,
  donnerstag: 3,
  freitag: 4,
  samstag: 5,
  sonnabend: 5,
  sonntag: 6,
};
const LW_PARTS = {
  morning: "m",
  morgen: "m",
  vormittag: "m",
  afternoon: "a",
  nachmittag: "a",
  evening: "e",
  night: "e",
  abend: "e",
};
const LW_PART_HOURS = { m: ["06:00", "12:00"], a: ["12:00", "17:00"], e: ["17:00", "23:00"] };
const LW_NUMS = {
  once: 1,
  twice: 2,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  einmal: 1,
  zweimal: 2,
  dreimal: 3,
  viermal: 4,
  fünfmal: 5,
  ein: 1,
  eins: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
};
const LW_WORDS = {
  fitness: [
    "gym",
    "sport",
    "fitness",
    "fitnessstudio",
    "workout",
    "work out",
    "training",
    "train",
    "trainieren",
    "exercise",
  ],
  food: ["cook", "cooking", "kochen"],
  reading: ["read", "reading", "lesen"],
  study: ["study", "studying", "lernen"],
};
const LW_FILLER =
  /\b(please|bitte|i want to|i would like to|i'd like to|i wanna|can you|could you|kannst du|ich will|ich möchte|ich würde gerne?|this week|next week|diese woche|nächste woche|let's)\b/g;
const LW_MUST = /^(i need to|i have to|i must|i've got to|ich muss noch|ich muss) /;
const LW_ACTION =
  /(^| )(buy|finish|submit|send|write|call|pay|prepare|clean|book|get|hand in|kaufen|besorgen|erledigen|abgeben|schicken|anrufen|bezahlen|vorbereiten|putzen|buchen|schreiben|fertig machen)( |$)/;

/* day words become "@0".."@6", with "~m|~a|~e" for a part of the day; "@w" is the weekend */
function lwTokens(text) {
  const days = Object.keys(LW_DAYS).join("|");
  const parts = Object.keys(LW_PARTS).join("|");
  const re = new RegExp(
    "(^| )(?:on |am |an |den |dem |the )?(?:next |nächsten |kommenden )?(" +
      days +
      ")s?( ?(?:" +
      parts +
      "))?(?=[ ,;]|$)",
    "g",
  );
  return text
    .replace(re, (m, sp, day, part) => sp + "@" + LW_DAYS[day] + (part ? "~" + LW_PARTS[part.trim()] : ""))
    .replace(/(^| )(?:(?:the|on the|am|das|über das) )?(?:weekend|wochenende)(?=[ ,;]|$)/g, "$1@w");
}
/* "6pm", "18.30", "18 uhr" -> "HH:MM" or null; part: the part of the day it was said with */
function lwClock(t, part) {
  const m = /^(\d{1,2})(?:[:.](\d\d))?\s?(am|pm|uhr|h)?$/.exec(t || "");
  if (!m) return null;
  let h = +m[1];
  if (m[3] === "pm" && h < 12) h += 12;
  else if (m[3] === "am" && h === 12) h = 0;
  else if (!m[3] && part) h += part !== "m" && h >= 1 && h < 12 ? 12 : 0;
  else if (m[3] !== "am" && h >= 1 && h <= 6) h += 12;
  return h < 24 && +(m[2] || 0) < 60 ? lwPad(h) + ":" + (m[2] || "00") : null;
}
/* goal id for a phrase: its name, else a word of its name, else the area the word belongs to */
function lwGoalFor(phrase, goals) {
  const p = phrase
    .replace(
      /\b(the|my|a|das|den|die|der|mein|meine|meinen|ins|zum|zur|to|go|going|gehen|do|machen|session|sessions|einheit|einheiten)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!p) return null;
  const list = goals || [];
  const one = (l) => (l.length === 1 ? l[0].id : null);
  const low = (g) => String(g.name || "").toLowerCase();
  const exact = list.filter((g) => low(g) === p);
  if (exact.length) return one(exact);
  const word = list.filter((g) => low(g).split(/\s+/).includes(p));
  if (word.length) return one(word);
  const area = Object.keys(LW_WORDS).find((a) => LW_WORDS[a].includes(p));
  if (!area) return null;
  const inArea = list.filter((g) => g.area === area || (area === "food" && g.id === "cook"));
  /* "sport" with two sports stays unclear; "kochen" means the goal called Cooking */
  const gymWord = ["fitnessstudio", "workout", "work out"].includes(p) ? "gym" : p;
  const words = area === "fitness" ? [gymWord] : LW_WORDS[area];
  const named = inArea.filter((g) => words.some((w) => low(g).includes(w)));
  return one(named.length ? named : inArea);
}
const LW_DAY = "@(?:[0-6](?:~[mae])?|w)";
const LW_LIST = LW_DAY + "(?: (?:(?:and|und|or|oder) )?" + LW_DAY + ")*";
const lwRe = (src) =>
  new RegExp("^" + src.replace(/DAYS/g, "(?<days>" + LW_LIST + ")").replace(/DAY/g, "(?<day>@[0-6](?:~[mae])?)") + "$");
/* the days of a token list with their part of day */
function lwDayList(tokens, week) {
  const monday = lfWeekStart(week);
  return (tokens.match(/@(?:[0-6](?:~[mae])?|w)/g) || [])
    .flatMap((t) => (t === "@w" ? ["@5", "@6"] : [t]))
    .map((t) => ({ d: lfAdd(monday, +t[1]), part: t.split("~")[1] }));
}
const LW_T = "(\\d{1,2}(?:[:.]\\d\\d)?(?: ?(?:am|pm|uhr|h))?)";
const LW_RANGE =
  "(?<range> (?:from|von) " +
  LW_T +
  " (?:to|till|until|bis) " +
  LW_T +
  "| (?:after|from|ab|nach) " +
  LW_T +
  "| (?:before|until|till|bis|vor) " +
  LW_T +
  ")?";
const LW_KEEP = [
  "(?:keep|leave|block|hold) DAYSRANGE (?:completely |totally |entirely )?(?:free|off|open)RANGE2",
  "block DAYSRANGE",
  "DAYSRANGE (?:completely |totally )?(?:free|off)",
  "(?:no plans|nothing|keine termine)(?: planned| planen)? DAYSRANGE",
  "DAYSRANGE (?:nothing|no plans|nichts|keine termine)(?: planen)?",
  "(?:halte?|lass|halt mir|lass mir) DAYSRANGE (?:komplett |ganz )?frei(?: halten)?",
  "DAYSRANGE (?:komplett |ganz )?frei(?: ?halten| lassen)?",
].map((p) => lwRe(p.replace("RANGE2", LW_RANGE.replace("<range>", "<range2>")).replace("RANGE", LW_RANGE)));
function lwKeep(text, ctx) {
  const m = LW_KEEP.map((re) => re.exec(text)).find(Boolean);
  if (!m) return null;
  const range = m.groups.range || m.groups.range2 || "";
  const typed = range.match(new RegExp(LW_T, "g")) || [];
  if (typed.some((t) => !lwClock(t))) return null;
  const toOnly = /^ (before|until|till|bis|vor) /.test(range);
  return lwDayList(m.groups.days, ctx.week).map(({ d, part }) => {
    const times = typed.map((t) => lwClock(t, part));
    let [from, to] = times.length === 2 ? times : toOnly ? [null, times[0]] : [times[0], null];
    if (part) [from, to] = [from || LW_PART_HOURS[part][0], to || LW_PART_HOURS[part][1]];
    return { cmd: "keepfree", d, ...(from && { from }), ...(to && { to }) };
  });
}
const LW_AVOID = [
  "(?:not|nicht) DAYS",
  "(?:no|kein|keine|keinen) (?<g>.+?) DAYS",
  "(?:don't|do not|dont) (?<g>.+?) DAYS",
  "(?<g>.+?) (?:not|nicht) DAYS",
  "(?:not|nicht) (?<g>.+?) DAYS",
  "DAYS (?:no|not|kein|keine|keinen|nicht) (?<g>.+?)",
  "DAYS (?<g>.+?) nicht",
].map(lwRe);
function lwAvoid(text, ctx, last) {
  const m = LW_AVOID.map((re) => re.exec(text)).find(Boolean);
  /* a rule holds for whole days: "not on Friday evening" would become more than was said */
  if (!m || m.groups.days.includes("~")) return null;
  const goal = m.groups.g ? lwGoalFor(m.groups.g, ctx.goals) : last;
  return goal ? lwDayList(m.groups.days, ctx.week).map(({ d }) => ({ cmd: "avoid", goal, d })) : null;
}
const LW_NUM = "(?<n>\\d{1,2}|" + Object.keys(LW_NUMS).join("|") + ")";
const LW_TIMES = "(?<n>\\d{1,2} ?(?:times|x|mal)|(?:" + Object.keys(LW_NUMS).join("|") + ")(?: ?(?:times|mal|x))?)";
const LW_COUNT = [
  "(?<g>.+?) (?:only |just |nur )?" + LW_TIMES,
  "(?:only |just |nur )?" + LW_TIMES + " (?<g>.+?)",
  "(?:only |just |nur )?" + LW_NUM + " (?<g>.+? (?:sessions?|einheiten?))",
].map(lwRe);
const LW_NONE = [
  "(?:no|skip|kein|keine|keinen) (?<g>.+?)",
  "(?<g>.+?) (?:auslassen|ausfallen lassen|skippen|streichen)",
].map(lwRe);
function lwCount(text, ctx) {
  const m = LW_COUNT.map((re) => re.exec(text)).find(Boolean);
  if (m) {
    const word = m.groups.n.replace(/ ?(times|mal|x)$/, "");
    const n = /^\d+$/.test(word) ? +word : (LW_NUMS[word] ?? LW_NUMS[m.groups.n]);
    const goal = lwGoalFor(m.groups.g, ctx.goals);
    return goal && n != null ? [{ cmd: "count", goal, n }] : null;
  }
  const none = LW_NONE.map((re) => re.exec(text)).find(Boolean);
  const goal = none && lwGoalFor(none.groups.g, ctx.goals);
  return goal ? [{ cmd: "count", goal, n: 0 }] : null;
}
const LW_AT = "(?: (?:at|um|@) " + LW_T.replace("(", "(?<at>") + ")?";
const LW_MOVE = [
  "(?:move|shift|put|schedule|push) (?<g>.+?)(?: from (?<old>@\\d)(?:~[mae])?)? (?:to |onto |for )?DAYAT",
  "do (?<g>.+?) DAYAT",
  "(?:verschieb|verschiebe|leg|lege|plane) (?<g>.+?)(?: von (?<old>@\\d)(?:~[mae])?)? (?:auf |nach |für )?DAYAT",
  "(?<g>.+?)(?: von (?<old>@\\d)(?:~[mae])?)? (?:auf |nach )?DAYAT (?:verschieben|legen)",
].map((p) => lwRe(p.replace("AT", LW_AT)));
function lwMove(text, ctx) {
  const m = LW_MOVE.map((re) => re.exec(text)).find(Boolean);
  if (!m) return null;
  const goal = lwGoalFor(m.groups.g, ctx.goals);
  const [{ d, part }] = lwDayList(m.groups.day, ctx.week);
  const at = m.groups.at ? lwClock(m.groups.at, part) : null;
  if (!goal || (m.groups.at && !at)) return null;
  const old = m.groups.old && lwDayList(m.groups.old, ctx.week)[0].d;
  return [{ cmd: "move", goal, d, ...(at ? { at } : part && { part }), ...(old && { old }) }];
}
const LW_BEFORE = ["(?<a>.+?) (?:before|by|bis|vor) DAY(?<b> .+)?", "(?:before|by|bis|vor) DAY (?<b>.+)"].map(lwRe);
/* "something before Wednesday": only with "I need to" or an action verb, so statements stay null */
function lwBefore(text, ctx, must) {
  const m = LW_BEFORE.map((re) => re.exec(text)).find(Boolean);
  if (!m) return null;
  const name = ((m.groups.a || "") + " " + (m.groups.b || "")).replace(/\s+/g, " ").trim();
  if (!name || name.includes("@") || (!must && !LW_ACTION.test(name))) return null;
  if (/(^| )(not|no|nicht|kein|keine|don't|move|keep|cancel|delete)( |$)/.test(name)) return null;
  const [{ d }] = lwDayList(m.groups.day, ctx.week);
  const written = name.split(" ").map((w) => ctx.words.get(w) || w);
  return [{ cmd: "before", name: written.join(" "), d }];
}
/* one clause -> commands, or null */
function lwClause(clause, ctx, last) {
  let text = clause.replace(/^(?:(?:and|but|und|aber|also|then|dann) )+/, "").trim();
  const must = LW_MUST.test(text);
  text = text.replace(LW_MUST, "");
  return (
    lwKeep(text, ctx) ||
    lwAvoid(text, ctx, last) ||
    lwCount(text, ctx) ||
    lwMove(text, ctx) ||
    lwBefore(text, ctx, must)
  );
}
/* the week shown is the one the commands are for */
function lwOtherWeek(text, week, today) {
  const said = /\b(?:(next|nächste[rn]?|kommende[rn]?)|this|diese[rn]?) (?:week|woche)\b/i.exec(text);
  return !!said && lfWeekStart(week) !== lfAdd(lfWeekStart(today), said[1] ? 7 : 0);
}
function lwNormal(text) {
  return String(text)
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[.!](?!\d)/g, ",")
    .replace(LW_FILLER, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function lwParse(text, { week, goals } = {}) {
  if (!week || typeof text !== "string" || text.length > 200) return null;
  const words = new Map((text.match(/[\p{L}\d'-]+/gu) || []).map((w) => [w.toLowerCase(), w]));
  const ctx = { week, goals, words };
  /* "and" between two days belongs to the day list */
  const clauses = lwTokens(lwNormal(text))
    .split(/[,;]| (?:but|aber) | (?:and|und) (?!@)|(?<!@\S{1,4}) (?:and|und) (?=@)/)
    .map((c) => c.trim())
    .filter(Boolean);
  const out = [];
  let last = null;
  for (const c of clauses) {
    const cmds = lwClause(c, ctx, last);
    if (!cmds) return null;
    /* "no gym and no cooking on Friday": the day may belong to both, so nobody guesses */
    if (cmds[0].cmd === "avoid" && out.at(-1)?.cmd === "count" && !out.at(-1).n) return null;
    out.push(...cmds);
    last = cmds.find((x) => x.goal)?.goal || last;
  }
  return out.length && out.every((x) => lwCheckCmd(x, ctx)) ? out : null;
}

/* ---------- running commands ---------- */
const lwFixed = (op) => lwWritten(op) || !!op.locked;
/* a new time for `op` among the given windows, with the answers so far */
function lwReslot(state, op, ops, answers, windows) {
  const goal = (state.goals || []).find((g) => g.id === op.goalId) || {};
  const { goalId, taskId, kind, cat } = op;
  const item = { ...goal, goalId, taskId, kind, cat, minutes: (op.e - op.s) / LW_MIN, due: "" };
  const q = { ...state, ...answers, windows: state.windows || [] };
  const base = lwItemQuery(
    q,
    item,
    ops.filter((o) => o.id !== op.id),
    state.now,
  );
  const room = lwRoom({ ...q, windows }, base.ops, item.minutes);
  return lwSlots({ ...base, windows: room })[0] || null;
}
/* moves the drafts that `bad` rejects; those without another place are dropped */
function lwClear(state, r, bad, windows) {
  for (const op of r.ops.filter(bad)) {
    if (lwFixed(op)) {
      r.notes.push(op.name + " stays: it is " + (op.locked ? "locked" : "already in the calendar"));
      continue;
    }
    const slot = lwReslot(state, op, r.ops, r.answers, windows);
    const i = r.ops.findIndex((o) => o.id === op.id);
    if (slot) r.ops[i] = { ...op, s: slot.s, e: slot.e };
    else r.ops.splice(i, 1);
    r.notes.push(op.name + (slot ? " moved to " + lfDayText(slot.d) : " removed: no other free time"));
    r.changed = true;
  }
}
function lwRunKeep(state, r, cmd) {
  const { cmd: _, ...keep } = cmd;
  r.answers.keepfree = [...(r.answers.keepfree || []), keep];
  r.changed = true;
  const [s, e] = lwSpan(keep);
  lwClear(state, r, (o) => o.kind !== "rest" && lwCut(o.s, o.e, s, e) > 0, state.windows || []);
}
function lwRunAvoid(state, r, cmd) {
  const old = (r.answers.avoid || {})[cmd.goal] || [];
  r.answers.avoid = { ...r.answers.avoid, [cmd.goal]: [...old.filter((d) => d !== cmd.d), cmd.d] };
  r.changed = true;
  lwClear(state, r, (o) => o.goalId === cmd.goal && lfYmd(o.s) === cmd.d, state.windows || []);
}
/* the draft of the goal to move: the one of the named day, the one on the target day for another time, else the first */
function lwRunMove(state, r, cmd) {
  const own = r.ops.filter((o) => o.goalId === cmd.goal && !lwFixed(o)).sort((a, b) => a.s - b.s);
  const goal = (state.goals || []).find((g) => g.id === cmd.goal);
  if (!cmd.at && !cmd.part && r.ops.some((o) => o.goalId === cmd.goal && lfYmd(o.s) === cmd.d))
    return r.notes.push(goal.name + " is already on " + lfDayText(cmd.d));
  let op = own.find((o) => lfYmd(o.s) === (cmd.old || cmd.d));
  if (!op && !cmd.old) op = own[0];
  /* what is in the calendar is not moved, and a second one next to it was not asked for */
  const there = r.ops.some((o) => o.goalId === cmd.goal) || (goal.left <= 0 && goal.sessions?.length);
  if (!op && there) return r.notes.push(goal.name + " is locked or already in the calendar, so it was not moved");
  if (!op && cmd.old) return r.notes.push("There is no planned block of " + goal.name + " on " + lfDayText(cmd.old));
  const made = !op;
  if (made) {
    const item = { goalId: goal.id, name: goal.name || "", cat: goal.cat || "Privat" };
    const slot = { s: 0, e: (goal.minutes || 60) * LW_MIN };
    op = lwNewOp({ ...item, kind: goal.kind === "cook" ? "cook" : "session" }, slot, r.ops);
  }
  /* what the user asks for now beats an earlier "not that day" */
  const avoid = { ...r.answers.avoid };
  if (avoid[cmd.goal]) avoid[cmd.goal] = avoid[cmd.goal].filter((d) => d !== cmd.d);
  let slot;
  if (cmd.at) {
    const s = lwAt(cmd.d, lfMinOfDay(cmd.at, 0));
    slot = { d: cmd.d, s, e: s + (op.e - op.s) };
  } else {
    const [from, to] = LW_PART_HOURS[cmd.part] || [];
    const windows = (state.windows || [])
      .filter((w) => w.d === cmd.d)
      /* the morning begins with the day, not at six */
      .map((w) => (cmd.part === "m" ? { d: w.d, from: Math.max(w.from, 6), to } : cmd.part ? { d: w.d, from, to } : w));
    const caps = { opMin: 1440, count: 99, dayMin: null };
    slot = lwReslot({ ...state, caps }, op, r.ops, { ...r.answers, avoid }, windows);
  }
  if (!slot) return r.notes.push("No free time for " + op.name + " on " + lfDayText(cmd.d));
  const moved = { ...op, s: slot.s, e: slot.e, src: "user", ...(made && { id: "w_" + cmd.goal + "_" + slot.s }) };
  if (made) r.ops.push(moved);
  else r.ops[r.ops.findIndex((o) => o.id === op.id)] = moved;
  r.answers.avoid = avoid;
  r.changed = true;
}
/* n = sessions of the goal this week, saved and locked ones included */
function lwRunCount(state, r, cmd) {
  r.answers.count = { ...r.answers.count, [cmd.goal]: cmd.n };
  r.changed = true;
  const own = r.ops.filter((o) => o.goalId === cmd.goal);
  const spare = own.filter((o) => !lwFixed(o)).sort((a, b) => b.s - a.s);
  const extra = new Set(spare.slice(0, Math.max(0, own.length - cmd.n)).map((o) => o.id));
  r.ops = r.ops.filter((o) => !extra.has(o.id));
  if (own.length - extra.size > cmd.n) r.notes.push("Locked or saved blocks stay");
  if (cmd.n <= own.length) return;
  const goal = state.goals.find((g) => g.id === cmd.goal);
  const q = { ...state, ...r.answers, goals: [{ ...goal, left: cmd.n }], tasks: [], ops: r.ops };
  const res = lwPropose(q);
  r.ops.push(...res.ops.map((o) => ({ ...o, src: "user" })));
  for (const u of res.unplaced) r.notes.push(u.name + ": " + u.n + " not placed, " + u.why);
}
/* finish before day d: move a draft of that name, else add a 30 min task block */
function lwRunBefore(state, r, cmd) {
  r.answers.before = [...(r.answers.before || []), { name: cmd.name, d: cmd.d }];
  r.changed = true;
  const until = lwAt(cmd.d, 0);
  const low = cmd.name.toLowerCase();
  const found = r.ops.find((o) => String(o.name).toLowerCase() === low);
  if (found && (lwFixed(found) || found.e <= until)) return;
  const item = { name: cmd.name, cat: "Privat", minutes: found ? (found.e - found.s) / LW_MIN : 30 };
  const others = r.ops.filter((o) => o !== found);
  const q = { ...state, ...r.answers, windows: state.windows || [] };
  const base = { ...lwItemQuery(q, item, others, state.now), until };
  const [slot] = lwSlots({ ...base, windows: lwRoom(q, others, item.minutes) });
  if (!slot) return r.notes.push("No free time for " + cmd.name + " before " + lfDayText(cmd.d));
  if (found) r.ops[r.ops.indexOf(found)] = { ...found, s: slot.s, e: slot.e };
  else {
    const id = "w_task_" + slot.s;
    const free = r.ops.some((o) => o.id === id) ? id + "_" + r.ops.length : id;
    const { name, cat } = item;
    r.ops.push({ id: free, kind: "task", name, cat, s: slot.s, e: slot.e, status: "draft", src: "user" });
  }
}
function lwRun(state, cmd) {
  const r = { ops: [...(state.ops || [])], answers: { ...state.answers }, changed: false, notes: [] };
  const clean = lwCheckCmd(cmd, state);
  if (!clean) {
    r.notes.push("Not understood");
    return r;
  }
  const run = { keepfree: lwRunKeep, avoid: lwRunAvoid, move: lwRunMove, count: lwRunCount, before: lwRunBefore };
  run[clean.cmd](state, r, clean);
  return r;
}
/*LW-CORE-END*/
