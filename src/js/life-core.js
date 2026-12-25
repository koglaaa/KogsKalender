/*LF-CORE-START*/
/* Life goals: plain calculations. Dates are "yyyy-mm-dd" strings, weeks are ISO (Monday first).
   Entries are {g: goal id, d: date, v: amount}; goals and stats objects carry the goal's id. */
const LF_DAY_MS = 864e5;
const LF_LEVELS = ["min", "std", "stretch"];
const LF_AREAS = ["fitness", "reading", "food", "study", "career", "finance", "travel", "private"];
/* what feeds a goal's entries; all but "manual" are collected by the store */
const LF_SOURCES = ["manual", "time", "tasks", "meals"];
/* values whose earlier versions are kept in goal.hist */
const LF_VERSIONED = ["min", "std", "stretch", "level", "minutes", "target", "to", "period", "ramp", "distinct"];
const LF_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* ---------- dates ---------- */
/* Date, ms or "yyyy-mm-dd" → "yyyy-mm-dd" in local time */
function lfYmd(x) {
  if (typeof x === "string") return x.slice(0, 10);
  const d = new Date(x);
  return d.getFullYear() + "-" + lfPad(d.getMonth() + 1) + "-" + lfPad(d.getDate());
}
const lfPad = (n) => String(n).padStart(2, "0");
/* "yyyy-mm-dd" → Date at local midnight */
function lfParse(s) {
  const [y, m, d] = lfYmd(s).split("-").map(Number);
  return new Date(y, m - 1, d);
}
/* number of the day since 1970 and back: counting days needs no clock and no time zone, and the figures of a goal
   ask for thousands of days */
const lfDayNo = (s) => {
  const x = lfYmd(s);
  return Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) / LF_DAY_MS;
};
const lfDayTexts = new Map();
function lfDayOf(no) {
  let s = lfDayTexts.get(no);
  if (!s) {
    const d = new Date(no * LF_DAY_MS);
    s = d.getUTCFullYear() + "-" + lfPad(d.getUTCMonth() + 1) + "-" + lfPad(d.getUTCDate());
    lfDayTexts.set(no, s);
  }
  return s;
}
/* n calendar days later */
const lfAdd = (s, n) => lfDayOf(lfDayNo(s) + n);
/* calendar days from a to b */
const lfDiff = (a, b) => lfDayNo(b) - lfDayNo(a);
/* 0 = Monday; day 0 was a Thursday */
const lfDow = (s) => (((lfDayNo(s) + 3) % 7) + 7) % 7;
const lfWeekStart = (d) => lfAdd(d, -lfDow(d));
/* "2027-W13"; the ISO year is the year of the week's Thursday */
function lfWeekKey(d) {
  const thu = lfAdd(lfWeekStart(d), 3);
  const year = thu.slice(0, 4);
  return year + "-W" + lfPad(Math.floor(lfDiff(year + "-01-01", thu) / 7) + 1);
}
/* Mondays of all weeks that touch from..to */
function lfWeeks(from, to) {
  const out = [];
  for (let w = lfWeekStart(from); w <= lfYmd(to); w = lfAdd(w, 7)) out.push(w);
  return out;
}

/* ---------- numbers and text ---------- */
const lfN = (x, or = 0) => (Number.isFinite(x) ? x : or);
const lfRound = (x, digits = 2) => Math.round(x * 10 ** digits) / 10 ** digits;
const lfClamp = (lo, hi, x) => Math.min(hi, Math.max(lo, x));
const lfSum = (list) => list.reduce((m, x) => m + x, 0);
/* 3250.55 → "3,250.6" */
function lfNum(n) {
  const [int, dec] = String(Math.abs(lfRound(lfN(n), 1))).split(".");
  return (n <= -0.05 ? "-" : "") + int.replace(/\B(?=(\d{3})+$)/g, ",") + (dec ? "." + dec : "");
}
const lfCount = (n, word) => lfNum(n) + " " + (lfRound(n, 1) === 1 ? word.replace(/s$/, "") : word);
/* an amount in the goal's unit: "€3,250", "2.5 h", "1 session" */
function lfQty(goal, n) {
  const unit = goal.unit || (goal.area === "finance" ? "€" : "sessions");
  if (unit === "€") return (n < 0 ? "-€" : "€") + lfNum(Math.abs(Math.round(n)));
  if (unit === "h") return lfNum(n) + " h";
  return lfCount(n, unit);
}
/* one entry as it was typed: "€12.50"; sums and forecasts stay in whole euros */
function lfQtyTyped(goal, n) {
  const cents = Math.round(Math.abs(n) * 100) % 100;
  if (!cents || !/^-?€/.test(lfQty(goal, 1))) return lfQty(goal, n);
  return lfQty(goal, Math.trunc(n)).replace(/^-?/, n < 0 ? "-" : "") + "." + String(cents).padStart(2, "0");
}
/* "Sat 9.1." */
function lfDayText(d) {
  const x = lfParse(d);
  return LF_WEEKDAYS[x.getDay()] + " " + x.getDate() + "." + (x.getMonth() + 1) + ".";
}

/* ---------- versions ---------- */
/* the goal with the values that were valid on day d; hist entries hold what was valid BEFORE their date.
   Only go back from the result, never forward: later days need the stored goal. */
function lfAsOf(goal, d) {
  const day = lfYmd(d);
  const later = (goal.hist || []).filter((h) => h.at && lfYmd(h.at) > day);
  if (!later.length) return goal;
  const out = { ...goal };
  /* latest first, so that the earliest of them wins */
  for (const h of later.sort((a, b) => (lfYmd(a.at) < lfYmd(b.at) ? 1 : -1))) {
    const values = { ...h };
    delete values.at;
    Object.assign(out, values);
  }
  return out;
}
/* new goal with `changes` valid from atYmd on. Changes pending for later days are replaced. */
function lfChange(goal, changes, atYmd) {
  const at = lfYmd(atYmd),
    same = (a, b) => (a ?? null) === (b ?? null),
    then = lfAsOf(goal, at);
  /* a value that is only pending for a later day is still a change on this one */
  if (LF_VERSIONED.every((k) => !(k in changes) || (same(changes[k], goal[k]) && same(changes[k], then[k])))) {
    const plain = Object.entries(changes).filter(([k]) => !LF_VERSIONED.includes(k));
    return { ...goal, ...Object.fromEntries(plain) };
  }
  const before = lfAsOf(goal, lfAdd(at, -1)),
    next = { ...then, ...changes };
  const hist = (goal.hist || []).filter((h) => h.at && lfYmd(h.at) < at);
  const keys = LF_VERSIONED.filter((k) => k in before || k in next);
  /* a second change on one day keeps the values from before the first; null = was not set */
  if (keys.some((k) => !same(before[k], next[k])))
    hist.push({ at, ...Object.fromEntries(keys.map((k) => [k, before[k] ?? null])) });
  return { ...next, hist };
}

/* ---------- modes and levels ---------- */
/* "exam" | "holiday" | "recovery" | "normal"; of overlapping modes the later-starting one wins */
function lfModeOn(modes, d) {
  const day = lfYmd(d);
  let best = null;
  for (const m of modes || []) if (m.from <= day && day <= m.to && (!best || m.from >= best.from)) best = m;
  return best ? best.kind : "normal";
}
/* level name for a day in this mode, or 0 when the goal is paused */
function lfLevel(goal, mode) {
  if (mode === "holiday" && !goal.demo) return 0;
  if (mode === "recovery") return "min";
  if (mode === "exam") return goal.area !== "study" ? "min" : goal.stretch > 0 ? "stretch" : "std";
  return goal.level || "std";
}
/* a new routine starts small for 28 days */
const lfRamping = (goal, d) => !!goal.ramp && !!goal.from && lfDiff(goal.from, d) >= 0 && lfDiff(goal.from, d) < 28;
const lfRampLevel = (goal, d) => (lfRamping(goal, d) ? "min" : goal.level || "std");
/* weekly amount of a level (sessions or hours); a missing level falls back to std, then min */
const lfAmount = (goal, level) => (level ? lfN(goal[level], lfN(goal.std, lfN(goal.min))) : 0);
const lfInGoal = (goal, d) => (!goal.from || d >= goal.from) && (!goal.to || d <= goal.to);

/* the week's target: each day in from..to adds a seventh of its level.
   level: the one level of all its days, or null when the week is mixed. days: days that count. */
function lfWeekTarget(goal, weekStart, modes) {
  let sum = 0,
    days = 0;
  const levels = new Set();
  for (let i = 0; i < 7; i++) {
    const d = lfAdd(weekStart, i);
    if (!lfInGoal(goal, d)) continue;
    const g = lfAsOf(goal, d);
    if (!lfInGoal(g, d)) continue;
    let level = lfLevel(g, lfModeOn(modes, d));
    if (level && lfRamping(g, d)) level = "min";
    levels.add(level);
    const amount = lfAmount(g, level);
    if (amount > 0) days++;
    sum += amount / 7;
  }
  const unit = goal.unit === "h" ? 0.5 : 1;
  let target = Math.round(sum / unit + 1e-9) * unit;
  if (!target && sum > 0 && days >= 4) target = unit;
  return { target, paused: !target, days, level: levels.size === 1 ? [...levels][0] || null : null };
}

/* ---------- goal figures ---------- */
/* fills the fields the figures rely on; the year of `today` when from/to are missing */
function lfFill(goal, today) {
  const y = today.slice(0, 4);
  return { ...goal, from: goal.from || y + "-01-01", to: goal.to || y + "-12-31" };
}
const lfRhythm = (goal) => !["total", "steps", "limit"].includes(goal.kind);
const lfMine = (goal, e) => !!e && (!e.g || !goal.id || e.g === goal.id);
/* balance goals: each entry is the new balance → differences, counted from goal.start */
function lfDeltas(goal, entries) {
  if (!goal.balance || goal.kind !== "total") return entries || [];
  let last = lfN(goal.start);
  return [...(entries || [])]
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : lfN(a.at) - lfN(b.at)))
    .map((e) => {
      const v = lfRound(lfN(e.v, last) - last);
      last += v;
      return { ...e, v };
    });
}
/* "distinct" routines count a day once, however often it was logged */
function lfDistinct(list) {
  const days = new Map();
  for (const e of list) if (e.v > 0 && !days.has(e.d)) days.set(e.d, { ...e, v: 1 });
  return [...days.values()];
}
/* the goal's entries as they count */
function lfOwn(goal, entries) {
  const own = (entries || []).filter((e) => lfMine(goal, e) && e.d && lfInGoal(goal, e.d));
  return goal.distinct && lfRhythm(goal) ? lfDistinct(own) : lfDeltas(goal, own);
}
const lfTotalV = (list) => lfSum(list.map((e) => lfN(e.v)));
/* savings go on during holidays */
const lfCounts = (goal, modes, d) => goal.area === "finance" || !!goal.demo || lfModeOn(modes, d) !== "holiday";
/* days from a to b (both included) that are not holiday */
function lfDays(goal, modes, a, b) {
  let n = 0;
  for (let d = a; d <= b; d = lfAdd(d, 1)) if (lfCounts(goal, modes, d)) n++;
  return n;
}
/* share of a total goal's line that lies before `day` (0..1) */
function lfLineShare(goal, modes, day) {
  if (day <= goal.from) return 0;
  if (day > goal.to) return 1;
  const all = lfDays(goal, modes, goal.from, goal.to);
  return all ? lfDays(goal, modes, goal.from, lfAdd(day, -1)) / all : 0;
}
/* sum of week targets for the finished days before `day`; the running week counts by finished days */
function lfRhythmLine(goal, modes, day) {
  let sum = 0;
  for (const w of lfWeeks(goal.from, goal.to)) {
    if (w >= day) break;
    const t = lfWeekTarget(goal, w, modes);
    if (lfAdd(w, 6) < day) sum += t.target;
    else {
      let all = 0,
        done = 0;
      for (let i = 0; i < 7; i++) {
        const d = lfAdd(w, i),
          g = lfAsOf(goal, d);
        if (!lfInGoal(g, d) || !lfAmount(g, lfLevel(g, lfModeOn(modes, d)))) continue;
        all++;
        if (d < day) done++;
      }
      sum += all ? Math.floor((t.target * done) / all + 1e-9) : 0;
    }
  }
  return sum;
}
/* where the goal should be by now: an amount, or for steps the number of steps due */
function lfExpected(goal, now, modes) {
  const today = lfYmd(now),
    g = lfFill(goal.kind === "total" || goal.kind === "steps" ? lfAsOf(goal, today) : goal, today);
  if (g.kind === "limit") return lfLimitStats(lfAsOf(g, today), [], today).expected;
  if (g.kind === "steps") return (g.steps || []).filter((s) => s.due && s.due <= today).length;
  if (g.kind === "total") {
    const start = lfN(g.start);
    return start + (lfN(g.target) - start) * lfLineShare(g, modes, today);
  }
  return lfRhythmLine(g, modes, today);
}
/* amount per week over the last 56 days (or since the start), holidays left out */
function lfPace(goal, list, today, modes) {
  const last = today < goal.to ? today : goal.to;
  if (last < goal.from) return 0;
  const first = lfAdd(last, 1 - Math.min(56, lfDiff(goal.from, last) + 1));
  const sum = lfTotalV(list.filter((e) => e.d >= first && e.d <= last));
  return (sum / Math.max(7, lfDays(goal, modes, first, last))) * 7;
}
/* too little history for a forecast: under 14 days or under 3 entries (time source: 3 days) */
function lfEarly(goal, list, today) {
  const past = list.filter((e) => e.d <= today);
  const n = goal.source && goal.source.type === "time" ? new Set(past.map((e) => e.d)).size : past.length;
  return lfDiff(goal.from, today) < 14 || n < 3;
}
/* months from a to b, partial months as fractions */
function lfMonths(a, b) {
  let n = 0;
  for (let d = a; d <= b; d = lfAdd(d, 1)) {
    const x = lfParse(d);
    n += 1 / new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  }
  return n;
}
/* day on which `rest` more is reached at `pace` per week; null when more than 3 years away */
function lfReach(goal, modes, today, rest, pace) {
  if (!(pace > 0)) return null;
  let days = Math.ceil((rest / pace) * 7 - 1e-9),
    d = today < goal.from ? lfAdd(goal.from, -1) : today;
  if (days > 1100) return null;
  while (days > 0) {
    d = lfAdd(d, 1);
    if (lfCounts(goal, modes, d)) days--;
  }
  return d;
}
/* what lies ahead at `pace`; pace null = too early to say. need/needMonth are null after `to` */
function lfOutlook(goal, modes, today, { value, target, pace }) {
  const next = today < goal.from ? goal.from : lfAdd(today, 1);
  const weeks = lfDays(goal, modes, next, goal.to) / 7;
  const rest = Math.max(0, target - value);
  const over = today > goal.to;
  return {
    forecast: pace == null ? null : lfRound(value + pace * weeks),
    finish: pace == null || !rest ? null : lfReach(goal, modes, today, rest, pace),
    need: over ? null : lfRound(rest / Math.max(1, weeks)),
    needMonth: over || goal.area !== "finance" ? null : lfRound(rest / Math.max(1, lfMonths(next, goal.to))),
  };
}
/* date of the entry that took a total to its target */
function lfReachedOn(list, start, target) {
  let v = start;
  for (const e of [...list].sort((a, b) => (a.d < b.d ? -1 : 1))) {
    v += lfN(e.v);
    if (v >= target) return e.d;
  }
  return null;
}
/* finished, not paused weeks, oldest first */
function lfPastWeeks(goal, list, today, modes) {
  const out = [];
  for (const w of lfWeeks(goal.from, goal.to)) {
    const end = lfAdd(w, 6);
    if (end >= today) break;
    const t = lfWeekTarget(goal, w, modes);
    if (!t.target) continue;
    const done = lfTotalV(list.filter((e) => e.d >= w && e.d <= end));
    out.push({ start: w, key: lfWeekKey(w), done, target: t.target, level: t.level });
  }
  return out;
}
/* this week's figures; total and steps goals have no weekly target */
function lfThisWeek(goal, list, today, modes) {
  const w = lfWeekStart(today),
    end = lfAdd(w, 6);
  const done = lfTotalV(list.filter((e) => e.d >= w && e.d <= end));
  const last = end < goal.to ? end : goal.to;
  const daysLeft = today < goal.from || today > goal.to ? 0 : lfDiff(today, last) + 1;
  if (!lfRhythm(goal)) return { done, target: 0, left: 0, daysLeft, paused: false };
  const t = lfWeekTarget(goal, w, modes);
  return { done, target: t.target, left: Math.max(0, t.target - done), daysLeft, paused: t.paused };
}
/* weekly rate of the first resolution */
function lfFirstRate(goal) {
  const h = (goal.hist && goal.hist[0]) || {};
  const days = lfDiff(goal.from, h.to || goal.to) + 1;
  return (lfN(h.target, lfN(goal.target)) - lfN(goal.start)) / Math.max(1, days / 7);
}
function lfTotalState(goal, s) {
  const start = lfN(goal.start);
  const tol = Math.max(lfN(goal.step, 1), 0.03 * (s.target - start));
  if (s.diff > tol) return "ahead";
  if (s.diff >= -tol) return "on";
  const short = !s.early && s.forecast != null && s.forecast < 0.9 * s.target;
  const steep = !s.early && s.need != null && s.need > 1.5 * lfFirstRate(goal);
  return short || steep ? "risk" : "behind";
}
function lfRhythmState(recent) {
  const target = lfSum(recent.map((w) => w.target));
  if (!target) return "on";
  const ratio = lfSum(recent.map((w) => w.done)) / target;
  return ratio >= 1.15 ? "ahead" : ratio >= 0.95 ? "on" : ratio >= 0.7 ? "behind" : "risk";
}
const lfOpenSteps = (goal) => (goal.steps || []).filter((s) => !s.done);
function lfStepState(goal, today) {
  const late = lfOpenSteps(goal).filter((s) => s.due && s.due < today);
  if (!late.length) return "on";
  return late.length >= 2 || late.some((s) => lfDiff(s.due, today) > 14) ? "risk" : "behind";
}

/* the fields all three kinds share */
function lfBase(goal, value, target) {
  const start = goal.kind === "total" ? lfN(goal.start) : 0;
  return {
    value: lfRound(value),
    target: lfRound(target),
    pct: target > start ? Math.max(0, Math.round(((value - start) / (target - start)) * 100)) : 0,
    bufferDays: null,
    hitWeeks: { hit: 0, of: 0 },
    recent: [],
    before: 0,
    pace: 0,
    need: null,
    needMonth: null,
    forecast: null,
    finish: null,
    early: false,
  };
}
function lfStepStats(goal, today, modes) {
  const steps = goal.steps || [],
    done = steps.filter((s) => s.done).length;
  const weeks = lfDays(goal, modes, lfAdd(today, 1), goal.to) / 7;
  const s = lfBase(goal, done, steps.length);
  s.expected = lfExpected(goal, today, modes);
  s.need = today > goal.to ? null : lfRound((steps.length - done) / Math.max(1, weeks));
  s.state = today < goal.from ? "waiting" : steps.length && done >= steps.length ? "done" : lfStepState(goal, today);
  return s;
}
function lfTotalStats(goal, list, today, modes) {
  const start = lfN(goal.start),
    target = lfN(goal.target),
    value = start + lfTotalV(list);
  const s = lfBase(goal, value, target);
  s.early = lfEarly(goal, list, today);
  s.before = start + lfTotalV(list.filter((e) => e.d <= lfAdd(today, -7)));
  s.expected = lfRound(lfExpected(goal, today, modes));
  const pace = lfPace(goal, list, today, modes);
  Object.assign(s, lfOutlook(goal, modes, today, { value, target, pace: s.early ? null : pace }), {
    pace: lfRound(pace),
  });
  const perDay = (target - start) / Math.max(1, lfDays(goal, modes, goal.from, goal.to));
  s.bufferDays = perDay > 0 ? Math.round((value - s.expected) / perDay) : 0;
  s.diff = lfRound(s.value - s.expected); // the state rules need it
  if (value >= target && target > start) {
    s.finish = lfReachedOn(list, start, target);
    s.state = "done";
  } else s.state = today < goal.from ? "waiting" : lfTotalState(goal, s);
  return s;
}
function lfRhythmStats(goal, list, today, modes) {
  const value = lfTotalV(list);
  const target = lfSum(lfWeeks(goal.from, goal.to).map((w) => lfWeekTarget(goal, w, modes).target));
  const past = lfPastWeeks(goal, list, today, modes);
  const s = lfBase(goal, value, target);
  s.early = lfEarly(goal, list, today);
  s.before = lfTotalV(list.filter((e) => e.d <= lfAdd(today, -7)));
  s.expected = lfExpected(goal, today, modes);
  s.recent = past.slice(-4);
  s.hitWeeks = { hit: past.filter((w) => w.done >= w.target).length, of: past.length };
  const pace = lfPace(goal, list, today, modes);
  Object.assign(s, lfOutlook(goal, modes, today, { value, target, pace: s.early ? null : pace }), {
    pace: lfRound(pace),
  });
  if (today < goal.from) s.state = "waiting";
  else if (target > 0 && value >= target) s.state = "done";
  else if (today <= goal.to && lfWeekTarget(goal, lfWeekStart(today), modes).paused) s.state = "paused";
  else s.state = lfRhythmState(s.recent);
  return s;
}
/* the week or calendar month of a limit goal that holds day d */
function lfPeriod(goal, d) {
  if (goal.period === "week") return { start: lfWeekStart(d), end: lfAdd(lfWeekStart(d), 6) };
  const x = lfParse(d);
  return { start: d.slice(0, 8) + "01", end: lfYmd(new Date(x.getFullYear(), x.getMonth() + 1, 0)) };
}
/* finished periods within the limit; periods without any entry are unknown, so not counted */
function lfKept(goal, list, today) {
  const kept = { hit: 0, of: 0 };
  for (let p = lfPeriod(goal, goal.from); p.end < today && p.start <= goal.to; p = lfPeriod(goal, lfAdd(p.end, 1))) {
    const own = list.filter((e) => e.d >= p.start && e.d <= p.end);
    if (!own.length) continue;
    kept.of++;
    if (lfTotalV(own) <= lfN(lfAsOf(goal, p.end).target) + 1e-9) kept.hit++;
  }
  return kept;
}
/* a ceiling per period: value = this period's sum (after `to`: the last one) */
function lfLimitStats(goal, list, today) {
  const ref = today < goal.from ? goal.from : today > goal.to ? goal.to : today;
  const p = lfPeriod(goal, ref),
    target = lfN(goal.target);
  const value = lfTotalV(list.filter((e) => e.d >= p.start && e.d <= p.end));
  const len = lfDiff(p.start, p.end) + 1,
    passed = today < goal.from ? 0 : lfDiff(p.start, ref) + 1;
  const s = lfBase(goal, value, target);
  /* too little of the period gone to project */
  s.projected = passed * 4 >= len ? lfRound((value / passed) * len) : null;
  s.forecast = s.projected;
  s.expected = lfRound((target * passed) / len);
  s.kept = lfKept(goal, list, today);
  const over = value > target + 1e-9 || (s.projected != null && s.projected > target + 1e-9);
  s.state = today < goal.from ? "waiting" : over ? "behind" : "on";
  return s;
}
/* started a week ago or more and nothing was ever logged: unknown, not zero */
function lfMissing(goal, entries, today, state) {
  if (goal.kind === "steps" || ["waiting", "paused", "done"].includes(state)) return false;
  return lfDiff(goal.from, today) >= 7 && !(entries || []).some((e) => lfMine(goal, e));
}
/* all figures of one goal. Pass the stored goal and the raw entries. Beyond the plan's list: needMonth (finance),
   recent (last 4 finished weeks), before (value 7 days ago). pace and need are per week; bufferDays only for
   total goals; projected and kept only for limits */
function lfStats(goal, entries, now, modes) {
  const today = lfYmd(now),
    cur = lfFill(lfAsOf(goal, today), today);
  /* routines read the version of each day themselves */
  const g = lfRhythm(cur) ? lfFill(goal, today) : cur;
  const list = lfOwn(g, entries);
  const make = { total: lfTotalStats, limit: lfLimitStats, steps: null };
  const kind = lfRhythm(g) ? "rhythm" : g.kind;
  const s = kind === "steps" ? lfStepStats(g, today, modes) : (make[kind] || lfRhythmStats)(g, list, today, modes);
  s.diff = lfRound(s.value - s.expected);
  s.week = lfThisWeek(g, list, today, modes);
  if (lfMissing(g, entries, today, s.state)) s.state = "nodata";
  return s;
}

/* ---------- simulator ---------- */
/* last day of every month in from..to, ending with `to` */
function lfMonthEnds(from, to) {
  const out = [];
  let x = lfParse(from);
  for (;;) {
    const end = lfYmd(new Date(x.getFullYear(), x.getMonth() + 1, 0));
    out.push(end < to ? end : to);
    if (end >= to) return out;
    x = lfParse(lfAdd(end, 1));
  }
}
/* the planned amount at the end of day d */
function lfPlanAt(goal, modes, d) {
  if (goal.kind === "steps") return (goal.steps || []).filter((s) => s.due && s.due <= d).length;
  if (goal.kind === "total") goal = lfAsOf(goal, d);
  const next = lfAdd(d, 1);
  if (goal.kind !== "total") return lfRhythmLine(goal, modes, next);
  const start = lfN(goal.start);
  return lfRound(start + (lfN(goal.target) - start) * lfLineShare(goal, modes, next));
}
/* chart points: actual values up to today, the scenario afterwards */
function lfSimPoints(goal, list, today, modes, { value, pace }) {
  return lfMonthEnds(goal.from, goal.to).map((d) => {
    let v = null;
    if (goal.kind === "steps") {
      if (d <= today) v = (goal.steps || []).filter((s) => s.done && lfYmd(s.doneAt || s.due || today) <= d).length;
    } else if (d <= today) {
      v = (goal.kind === "total" ? lfN(goal.start) : 0) + lfTotalV(list.filter((e) => e.d <= d));
    } else if (pace != null) {
      const next = today < goal.from ? goal.from : lfAdd(today, 1);
      v = value + (pace * lfDays(goal, modes, next, d)) / 7;
    }
    return { d, plan: lfPlanAt(goal, modes, d), value: v == null ? null : lfRound(v) };
  });
}
/* a limit has no trajectory: what each month took against the limit for its days */
function lfSimLimit(goal, entries, today) {
  const g = lfFill(goal, today),
    list = lfOwn(g, entries),
    s = lfLimitStats(lfFill(lfAsOf(goal, today), today), list, today);
  const points = lfMonthEnds(g.from, g.to).map((d) => {
    const month = d.slice(0, 7),
      cap = lfN(lfAsOf(g, d).target),
      days = +lfPeriod({}, d).end.slice(8);
    const plan = g.period === "week" ? lfRound((cap * days) / 7) : cap;
    const value = d.slice(0, 7) <= today.slice(0, 7) ? lfTotalV(list.filter((e) => e.d.startsWith(month))) : null;
    return { d, plan, value };
  });
  const surplus = s.projected == null ? null : lfRound(s.projected - s.target);
  return { points, forecast: s.projected, surplus, need: null, needMonth: null, finish: null };
}
/* what if: another amount per week or month, target, end date or level. Without changes = lfStats */
function lfSimulate(goal, entries, now, modes, opts = {}) {
  const today = lfYmd(now);
  if (goal.kind === "limit") return lfSimLimit(goal, entries, today);
  const changes = {};
  if (opts.to) changes.to = opts.to;
  if (opts.level) changes.level = opts.level;
  if (opts.target != null && goal.kind === "total") changes.target = opts.target;
  /* from today on only, so that past weeks keep their targets */
  const g = lfFill(lfChange(lfFill(goal, today), changes, today), today);
  const list = lfOwn(g, entries),
    s = lfStats(g, entries, today, modes);
  const target = opts.target != null ? opts.target : s.target;
  let pace = s.early ? null : lfPace(g, list, today, modes);
  if (opts.level && g.kind !== "total") pace = lfAmount(g, opts.level);
  if (opts.perMonth != null) pace = (opts.perMonth * 12 * 7) / 365.25;
  if (opts.perWeek != null) pace = opts.perWeek;
  const steps = g.kind === "steps";
  const out = lfOutlook(g, modes, today, { value: s.value, target, pace: steps ? null : pace });
  return {
    points: lfSimPoints(g, list, today, modes, { value: s.value, pace: steps ? null : pace }),
    forecast: out.forecast,
    surplus: out.forecast == null ? null : lfRound(out.forecast - target),
    need: out.need,
    needMonth: out.needMonth,
    finish: s.value >= target ? s.finish : out.finish,
  };
}

/* ---------- capacity ---------- */
/* hours per week a goal costs at a level */
function lfGoalHours(goal, level) {
  if (goal.kind === "total") {
    if (!(goal.minutesPer > 0) || !goal.from || !goal.to) return 0;
    const weeks = Math.max(1, (lfDiff(goal.from, goal.to) + 1) / 7);
    return (Math.max(0, lfN(goal.target) - lfN(goal.start)) * goal.minutesPer) / 60 / weeks;
  }
  if (goal.kind === "steps" || goal.kind === "limit") return 0;
  const amount = lfAmount(goal, level || goal.level || "std");
  return goal.unit === "h" ? amount : (amount * lfN(goal.minutes, 60)) / 60;
}
/* lowers levels, lowest priority (3) first, until `missing` hours are saved */
function lfFixes(goals, levels, missing) {
  const fixes = [];
  const order = goals.filter(lfRhythm).sort((a, b) => lfN(b.prio, 2) - lfN(a.prio, 2));
  for (const g of order) {
    const from = levels[g.id] || g.level || "std";
    let to = from,
      saves = 0;
    while (saves < missing - 1e-9 && LF_LEVELS.indexOf(to) > 0) {
      const lower = LF_LEVELS[LF_LEVELS.indexOf(to) - 1];
      saves += lfGoalHours(g, to) - lfGoalHours(g, lower);
      to = lower;
    }
    if (saves <= 0) continue;
    fixes.push({ id: g.id, name: g.name || "", from, to, saves: lfRound(saves) });
    missing -= saves;
    if (missing <= 1e-9) break;
  }
  return fixes;
}
/* the weekly balance in hours. sleep: per night, daily: per day, fixed: per week, buffer: share of free time */
function lfCapacity(goals, capacity, { levels = {} } = {}) {
  const c = capacity || {},
    active = (goals || []).filter((g) => !g.archived);
  const sleepH = lfN(c.sleep) * 7,
    dailyH = lfN(c.daily) * 7,
    fixedH = lfN(c.fixed);
  const open = 168 - sleepH - dailyH - fixedH;
  const bufferH = lfRound(Math.max(0, open) * lfN(c.buffer, 0.15));
  const free = lfRound(open - bufferH);
  const rows = active
    .map((g) => ({ id: g.id, name: g.name || "", h: lfRound(lfGoalHours(g, levels[g.id])) }))
    .filter((r) => r.h > 0);
  const goalsH = lfRound(lfSum(rows.map((r) => r.h)));
  const left = lfRound(free - goalsH);
  const fixes = left < 0 ? lfFixes(active, levels, -left) : [];
  return { total: 168, sleepH, dailyH, fixedH, bufferH, free, goalsH, left, over: left < 0, rows, fixes };
}

/* ---------- heatmap ---------- */
/* Map day → {n: goals active that day, level 0–4}. entriesByGoal: Map or object id → entries */
function lfHeat(entriesByGoal, goals, year) {
  const days = new Map();
  /* spending is not an activity */
  for (const g of (goals || []).filter((g) => g.kind !== "limit")) {
    const list = entriesByGoal instanceof Map ? entriesByGoal.get(g.id) : (entriesByGoal || {})[g.id];
    for (const e of list || []) {
      if (!e.d || !e.d.startsWith(year + "-") || !(e.v > 0)) continue;
      if (!days.has(e.d)) days.set(e.d, new Set());
      days.get(e.d).add(g.id);
    }
  }
  return new Map([...days].map(([d, ids]) => [d, { n: ids.size, level: Math.min(4, ids.size) }]));
}

/* ---------- patterns ---------- */
/* repeatable random numbers, so the same data always gives the same patterns */
function lfRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function lfShuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const lfMean = (l) => (l.length ? lfSum(l) / l.length : 0);
function lfMedian(list) {
  const l = [...list].sort((a, b) => a - b),
    m = Math.floor(l.length / 2);
  return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
}
/* two-sided Fisher exact test of the table [[a,b],[c,d]] */
function lfFisher(a, b, c, d) {
  const fact = [0];
  for (let i = 1; i <= a + b + c + d; i++) fact[i] = fact[i - 1] + Math.log(i);
  const choose = (n, k) => fact[n] - fact[k] - fact[n - k];
  const r1 = a + b,
    r2 = c + d,
    k = a + c;
  const prob = (x) => Math.exp(choose(r1, x) + choose(r2, k - x) - choose(r1 + r2, k));
  const seen = prob(a);
  let p = 0;
  for (let x = Math.max(0, k - r2); x <= Math.min(k, r1); x++) if (prob(x) <= seen * (1 + 1e-7)) p += prob(x);
  return Math.min(1, p);
}
/* ranks 1..n, ties get their average */
function lfRanks(list) {
  const sorted = [...list].sort((a, b) => a - b);
  return list.map((v) => (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2 + 1);
}
function lfPearson(x, y) {
  const mx = lfMean(x),
    my = lfMean(y);
  const xy = lfSum(x.map((v, i) => (v - mx) * (y[i] - my)));
  const d = Math.sqrt(lfSum(x.map((v) => (v - mx) ** 2)) * lfSum(y.map((v) => (v - my) ** 2)));
  return d ? xy / d : 0;
}
const lfSpearman = (x, y) => lfPearson(lfRanks(x), lfRanks(y));
/* share of 2000 shuffles whose statistic is at least as extreme as the real one */
function lfPermutation(values, stat) {
  const random = lfRandom(1),
    seen = Math.abs(stat(values)),
    pool = [...values];
  let hits = 0;
  for (let i = 0; i < 2000; i++) if (Math.abs(stat(lfShuffle(pool, random))) >= seen - 1e-9) hits++;
  return (hits + 1) / 2001;
}
/* view: the figures behind it, {bars: [{label, v (1 = 100%), n}]} or {dots: [[x, y], ...]} */
const lfPattern = (id, text, n, what, stat, p, view) => ({
  id,
  text,
  detail: "n = " + n + " " + what + ". Association, not proof of a cause.",
  n,
  stat: lfRound(stat),
  p: p == null ? null : lfRound(p, 4),
  view,
});
const lfWorked = (b) => b.status === "done" || b.workedMin > 0;
/* 1: blocks that usually run longer or shorter than planned */
function lfDurationPatterns(blocks) {
  const byCat = new Map();
  for (const b of blocks) {
    if (!(b.workedMin > 0 && b.plannedMin > 0)) continue;
    const cat = b.cat || "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat).push(b.workedMin / b.plannedMin);
  }
  const out = [];
  for (const [cat, ratios] of byCat) {
    const m = lfMedian(ratios);
    if (ratios.length < 8 || (m < 1.2 && m > 0.8)) continue;
    const bars = [
      { label: "planned", v: 1 },
      { label: "worked", v: m, n: ratios.length },
    ];
    const text = cat + " blocks usually take " + Math.round(m * 100) + "% of the planned time";
    out.push(lfPattern("duration:" + cat, text, ratios.length, "blocks", m, null, { bars }));
  }
  return out;
}
/* 2: time of day against the share of blocks worked; the clearest of the three pairs */
function lfDayTimePattern(blocks) {
  const groups = [
    ["before 12:00", (h) => h < 12],
    ["from 12:00 to 17:00", (h) => h >= 12 && h < 17],
    ["from 17:00", (h) => h >= 17],
  ].map(([label, has]) => {
    const own = blocks.filter((b) => (b.status === "done" || b.status === "missed") && has(b.hour));
    return { label, n: own.length, hit: own.filter(lfWorked).length };
  });
  const full = groups.filter((g) => g.n >= 8),
    pairs = [];
  for (let i = 0; i < full.length; i++) for (let j = i + 1; j < full.length; j++) pairs.push([full[i], full[j]]);
  let best = null;
  for (const pair of pairs) {
    const [a, b] = pair.sort((x, y) => y.hit / y.n - x.hit / x.n);
    const diff = a.hit / a.n - b.hit / b.n;
    /* corrected for the number of pairs looked at */
    const p = lfFisher(a.hit, a.n - a.hit, b.hit, b.n - b.hit) * pairs.length;
    if (diff >= 0.2 - 1e-9 && p < 0.05 && (!best || p < best.p)) best = { a, b, diff, p };
  }
  if (!best) return [];
  const pct = (g) => Math.round((g.hit / g.n) * 100) + "%";
  const { a, b } = best;
  const text =
    "Blocks " + a.label + " are worked more often (" + pct(a) + ") than blocks " + b.label + " (" + pct(b) + ")";
  const bars = full.map((g) => ({ label: g.label, v: g.hit / g.n, n: g.n }));
  return [lfPattern("daytime", text, a.n + b.n, "blocks", best.diff, best.p, { bars })];
}
/* 3: exam weeks against normal weeks, per goal */
function lfExamPatterns(weeks, names) {
  const out = [];
  for (const id of new Set(weeks.flatMap((w) => Object.keys(w.values || {})))) {
    const own = weeks.filter((w) => Number.isFinite((w.values || {})[id]));
    const k = own.filter((w) => w.exam).length;
    if (k < 3 || own.length - k < 3 || own.length < 8) continue;
    const values = [...own.filter((w) => w.exam), ...own.filter((w) => !w.exam)].map((w) => w.values[id]);
    const stat = (v) => lfMean(v.slice(0, k)) - lfMean(v.slice(k));
    const diff = stat(values);
    if (Math.abs(diff) < 0.25 - 1e-9) continue;
    const p = lfPermutation(values, stat);
    if (p >= 0.05) continue;
    const points = Math.round(Math.abs(diff) * 100);
    const text = (names[id] || id) + " is " + points + " points " + (diff < 0 ? "lower" : "higher") + " in exam weeks";
    const bars = [
      { label: "normal weeks", v: lfMean(values.slice(k)), n: own.length - k },
      { label: "exam weeks", v: lfMean(values.slice(0, k)), n: k },
    ];
    out.push(lfPattern("exam:" + id, text, own.length, "weeks", diff, p, { bars }));
  }
  return out;
}
/* rank correlation of two goals over their common weeks, or null with under 8 */
function lfPair(weeks, a, b) {
  const own = weeks.filter((w) => Number.isFinite((w.values || {})[a]) && Number.isFinite(w.values[b]));
  if (own.length < 8) return null;
  const dots = own.map((w) => [w.values[a], w.values[b]].map((v) => lfRound(v)));
  const x = lfRanks(own.map((w) => w.values[a])),
    y = lfRanks(own.map((w) => w.values[b]));
  const rho = lfPearson(x, y);
  const p = Math.abs(rho) >= 0.5 ? lfPermutation(y, (v) => lfPearson(x, v)) : 1;
  return { a, b, n: own.length, rho, p, dots };
}
/* 4: goals that go together, Holm-corrected over all pairs */
function lfPairPatterns(weeks, names) {
  const ids = [...new Set(weeks.flatMap((w) => Object.keys(w.values || {})))].sort();
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => lfPair(weeks, a, b))).filter(Boolean);
  pairs.sort((x, y) => x.p - y.p);
  const out = [];
  for (let i = 0; i < pairs.length && pairs[i].p < 0.05 / (pairs.length - i); i++) {
    const { a, b, n, rho, p, dots } = pairs[i];
    const how = rho > 0 ? " tend to go well in the same weeks" : " tend to trade off against each other";
    const text = (names[a] || a) + " and " + (names[b] || b) + how;
    out.push(lfPattern("pair:" + a + ":" + b, text, n, "weeks", rho, p, { dots }));
  }
  return out;
}
/* data = {weeks:[{key,values:{goalId:done/target},exam}], blocks:[{hour,plannedMin,workedMin,status,cat}], names} */
function lfPatterns(data) {
  const { weeks = [], blocks = [], names = {} } = data || {};
  return [
    ...lfDurationPatterns(blocks),
    ...lfDayTimePattern(blocks),
    ...lfExamPatterns(weeks, names),
    ...lfPairPatterns(weeks, names),
  ];
}

/* what each kind of pattern needs and how much of it there is: [{id, label, have, need, unit}] */
function lfPatternNeeds(data) {
  const { weeks = [], blocks = [] } = data || {},
    most = (list) => Math.max(0, ...list);
  const perCat = new Map();
  for (const b of blocks) if (b.workedMin > 0 && b.plannedMin > 0) perCat.set(b.cat, (perCat.get(b.cat) || 0) + 1);
  const part = (b) => (b.hour < 12 ? 0 : b.hour < 17 ? 1 : 2),
    asked = blocks.filter((b) => b.status === "done" || b.status === "missed");
  /* two parts of the day are compared, so the second fullest one decides */
  const parts = [0, 1, 2].map((i) => asked.filter((b) => part(b) === i).length).sort((a, b) => b - a);
  const known = weeks.filter((w) => Object.keys(w.values || {}).length);
  return [
    { id: "pair", label: "Goals that go together", have: known.length, need: 8, unit: "weeks" },
    { id: "exam", label: "Exam weeks", have: known.filter((w) => w.exam).length, need: 3, unit: "exam weeks" },
    { id: "duration", label: "Planned and real length", have: most([...perCat.values()]), need: 8, unit: "blocks" },
    { id: "daytime", label: "Best time of day", have: parts[1], need: 8, unit: "blocks in a second part of the day" },
  ];
}

/* ---------- insights ---------- */
const LF_PRIVATE = {
  confirm: "Did a planned session happen?",
  opportunity: "There is a free slot for a finance goal.",
  warning: "A finance goal needs a look.",
  deadline: "A finance step is due soon.",
  travel: "A finance step is due soon.",
  milestone: "A finance goal reached a milestone.",
  forecast: "A finance goal is running ahead.",
  suggest: "A finance goal has a level suggestion.",
  nodata: "A finance goal has no entries yet.",
};
/* a date at the end of a sentence brings its own full stop: "5.10.." → "5.10." */
const lfStop = (text) => text.replace(/\.\.(?=\s|$)/g, ".");
/* one insight; goal is null for those about the whole plan (their area is "plan") */
function lfInsight(type, goal, keyParts, score, fields) {
  const out = {
    key: [type, goal && goal.id, ...keyParts].filter(Boolean).join(":"),
    type,
    area: goal ? goal.area : "plan",
    score,
    action: null,
    ...fields,
  };
  for (const k of ["title", "text", "why"]) if (out[k]) out[k] = lfStop(out[k]);
  if (goal) out.goalId = goal.id;
  if (goal && goal.area === "finance") out.private = LF_PRIVATE[type];
  return out;
}
const lfName = (goal) => goal.name || "Goal";
const lfTime = (ms) => lfPad(new Date(ms).getHours()) + ":" + lfPad(new Date(ms).getMinutes());

function lfConfirms(ctx) {
  const now = +new Date(ctx.now),
    out = [];
  for (const b of ctx.sessions || []) {
    const goal = (ctx.goals || []).find((g) => g.id === b.g && !g.archived);
    const stats = goal && ctx.stats.get(goal.id);
    if (!goal || b.state !== "planned" || !(b.e < now) || b.e < now - 7 * LF_DAY_MS) continue;
    if (stats && stats.state === "paused") continue;
    const id = b.id || b.g + "@" + b.s;
    out.push(
      lfInsight("confirm", goal, [id], 90, {
        title: "Did " + lfName(goal) + " happen?",
        text: "Planned " + lfDayText(lfYmd(b.s)) + ", " + lfTime(b.s) + " to " + lfTime(b.e) + ".",
        why: "The session ended and is not yet marked as done or missed.",
        action: { kind: "confirm", label: "Yes", alt: "No", goalId: goal.id, sessionId: id },
      }),
    );
  }
  return out;
}
/* "18:30" or 18.5 → minutes after midnight */
function lfMinOfDay(x, or) {
  if (Number.isFinite(x)) return x * 60;
  const m = /^(\d{1,2}):(\d{2})/.exec(x || "");
  return m ? +m[1] * 60 + +m[2] : or;
}
/* first free slot of `minutes` between now and Sunday; prefs.days as in Date.getDay (0 = Sunday) */
function lfFindSlot(free, prefs, now, minutes) {
  const sunday = lfAdd(lfWeekStart(now), 6),
    p = prefs || {};
  for (const f of [...free].sort((a, b) => a.s - b.s)) {
    const day = lfParse(lfYmd(f.s));
    if (lfYmd(day) > sunday || (p.days && p.days.length && !p.days.includes(day.getDay()))) continue;
    const at = (min) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min).getTime();
    /* start on a quarter hour */
    const s = Math.ceil(Math.max(f.s, +new Date(now), at(lfMinOfDay(p.from, 0))) / 9e5) * 9e5;
    if (Math.min(f.e, at(lfMinOfDay(p.to, 1440))) - s >= minutes * 6e4) return { s, e: s + minutes * 6e4 };
  }
  return null;
}
/* planned, not yet confirmed sessions of a goal in the week of `monday`, in the goal's unit */
function lfPlanned(sessions, goal, monday) {
  const own = (sessions || []).filter(
    (b) => b.g === goal.id && b.state === "planned" && lfWeekStart(lfYmd(b.s)) === monday,
  );
  return goal.unit === "h" ? lfSum(own.map((b) => (b.e - b.s) / 36e5)) : own.length;
}
/* 1.8 a week as something one can do: "about 2 a week, with one lighter week in five". "" for whole numbers.
   Tenths, so the weeks average exactly the figure beside it */
function lfSteadyWords(rate) {
  const tenths = Math.round(rate * 10),
    over = tenths % 10;
  if (!over || tenths <= 0) return "";
  const lo = (tenths - over) / 10,
    part = { 1: [1, "ten"], 2: [1, "five"], 3: [3, "ten"], 4: [2, "five"], 5: [1, "two"] }[over <= 5 ? over : 10 - over],
    word = ["", "one", "two", "three"][part[0]],
    weeks = part[0] > 1 ? " weeks" : " week";
  if (!lo) return `about ${tenths} weeks in ten with one`;
  return over < 5
    ? `about ${lo} a week, with ${word} fuller${weeks} in ${part[1]}`
    : over > 5
      ? `about ${lo + 1} a week, with ${word} lighter${weeks} in ${part[1]}`
      : `${lo} and ${lo + 1} in turns`;
}
/* ---------- this week: covered or not ---------- */
/* the one rule for a weekly goal, on Today and in Goals: done plus what is still to come against the week's target */
const lfCoverState = (done, ahead, target, over = false) =>
  done >= target ? "hit" : over ? "miss" : done + ahead >= target ? "ok" : "risk";
/* a routine is announced only while this week is not covered; the weeks before belong to the goal's own page */
function lfWeekWarning(ctx, goal, stats) {
  if (!["behind", "risk", "on", "ahead"].includes(stats.state) || !stats.week.target) return null;
  const now = +new Date(ctx.now),
    today = lfYmd(ctx.now);
  if (goal.to && goal.to < today) return null;
  const ahead = lfPlanned((ctx.sessions || []).filter((b) => b.e > now), goal, lfWeekStart(today)),
    { done, target, daysLeft } = stats.week;
  if (lfCoverState(done, ahead, target) !== "risk") return null;
  const miss = lfRound(target - done - ahead),
    /* as many sessions as days left: it should not wait any longer */
    late = Math.ceil(goal.unit === "h" ? (miss * 60) / lfN(goal.minutes, 60) : miss) >= daysLeft - 1;
  return lfInsight("warning", goal, [lfWeekKey(ctx.now)], late ? 55 : 15, {
    title: lfName(goal) + ": " + lfQty(goal, miss) + " to plan",
    text: lfNum(done) + " of " + lfQty(goal, target) + " done" + (ahead ? ", " + lfNum(ahead) + " planned." : " this week."),
    why: "This week is not covered yet, " + lfCount(daysLeft, "days") + " left.",
    action: { kind: "goal", label: "Open goal", goalId: goal.id },
  });
}
/* counted from meals or tasks, or without a length: a session in the calendar would mean nothing */
const lfBookable = (goal) =>
  goal.kind === "rhythm" && goal.minutes !== 0 && !["tasks", "meals"].includes((goal.source || {}).type);
function lfOpportunity(ctx, goal, stats) {
  if (!lfBookable(goal) || !ctx.free || !stats.week.left) return null;
  const monday = lfWeekStart(ctx.now);
  const open = stats.week.left - lfPlanned(ctx.sessions, goal, monday);
  if (open <= 0) return null;
  const minutes = lfN(goal.minutes, 60);
  const count = goal.unit === "h" ? Math.ceil((open * 60) / minutes) : Math.ceil(open);
  if (lfDow(lfYmd(ctx.now)) < 2 && count < stats.week.daysLeft - 1) return null;
  const slot = lfFindSlot(ctx.free, goal.prefs || (ctx.plan || {}).prefs, ctx.now, minutes);
  if (!slot) return null;
  const when = lfDayText(lfYmd(slot.s)) + " at " + lfTime(slot.s);
  return lfInsight("opportunity", goal, [lfWeekKey(ctx.now)], 60, {
    title: "Time for " + lfName(goal),
    text: "Free on " + when + ".",
    why:
      lfQty(goal, open) + " still open and not planned this week, " + lfCount(stats.week.daysLeft, "days") + " left.",
    action: { kind: "schedule", label: "Schedule", goalId: goal.id, s: slot.s, e: slot.e },
  });
}
/* {name, s, e} of an event that has disappeared → its hours, as far as they are free now */
function lfFreedSlot(ctx, minutes) {
  for (const x of ctx.gone || [])
    for (const f of ctx.free || []) {
      const s = Math.ceil(Math.max(x.s, f.s, +new Date(ctx.now)) / 9e5) * 9e5;
      if (Math.min(x.e, f.e) - s >= minutes * 6e4) return { gone: x, s, e: s + minutes * 6e4 };
    }
  return null;
}
/* an appointment was cancelled: its time goes to the most important routine that still has something open */
function lfFreed(ctx) {
  const monday = lfWeekStart(ctx.now),
    fits = [];
  for (const goal of ctx.goals || []) {
    const cur = lfAsOf(goal, ctx.now),
      stats = ctx.stats.get(goal.id);
    if (goal.archived || !lfBookable(cur) || !stats || stats.state === "paused" || !stats.week.left) continue;
    const open = stats.week.left - lfPlanned(ctx.sessions, cur, monday),
      slot = open > 0 && lfFreedSlot(ctx, lfN(cur.minutes, 60));
    if (slot && lfWeekStart(lfYmd(slot.s)) === monday) fits.push({ cur, open, slot });
  }
  const best = fits.sort((a, b) => lfN(a.cur.prio, 2) - lfN(b.cur.prio, 2) || b.open - a.open)[0];
  if (!best) return null;
  const { cur, open, slot } = best,
    day = lfYmd(slot.s) === lfYmd(ctx.now) ? "Your " : lfDayText(lfYmd(slot.s)) + ": your ";
  return lfInsight("opportunity", cur, ["freed", slot.gone.s], 65, {
    title: day + lfTime(slot.gone.s) + " appointment is gone",
    text: "Time for " + lfName(cur) + "?",
    why: lfQty(cur, open) + " still open and not planned this week. The time is free in your calendar.",
    action: { kind: "schedule", label: "Schedule", goalId: cur.id, s: slot.s, e: slot.e },
  });
}
/* ctx.meals = {tomorrow, empty: ["dinner"], left: [{name, n}], shop: null | {week, d, n},
                nextWeek: null | {monday, days: [d]} a busy week without meals, only when the user asked to be told} */
function lfMealInsights(ctx) {
  const m = ctx.meals,
    today = lfYmd(ctx.now),
    out = [];
  if (!m) return out;
  const portion = (m.left || [])[0];
  if (portion && (m.empty || []).length)
    out.push({
      ...lfInsight("meal", null, [m.tomorrow], 50, {
        title: "Tomorrow's " + m.empty[0] + " is open",
        text: lfCount(portion.n, "portions") + " of " + portion.name + (portion.n === 1 ? " is" : " are") + " left.",
        why: "No meal is planned for it, and the portion is not assigned to any other meal.",
        action: { kind: "meals", label: "Plan the meal" },
      }),
      area: "food",
    });
  if (m.nextWeek)
    out.push({
      ...lfInsight("mealweek", null, [m.nextWeek.monday], 55, {
        title: "Next week's dinners are not planned",
        text: lfCount(m.nextWeek.days.length, "evenings") + " leave little time to cook.",
        why: m.nextWeek.days.map(lfDayText).join(", ") + ": your calendar is full until late. You can switch this reminder off in the meal preferences.",
        action: { kind: "meals", label: "Plan my meals", monday: m.nextWeek.monday },
      }),
      area: "food",
    });
  const days = m.shop ? lfDiff(today, m.shop.d) : -1;
  if (m.shop && m.shop.n > 0 && days >= 0 && days <= 2)
    out.push({
      ...lfInsight("shop", null, [m.shop.week], 60, {
        title: "Shopping before " + (days ? lfDayText(m.shop.d) : "you cook today"),
        text: lfCount(m.shop.n, "items") + " still to buy for the meals you planned.",
        why: "The first cooking day is " + lfDayText(m.shop.d) + " and the list is not ticked off.",
        action: { kind: "meals", label: "Open the list" },
      }),
      area: "food",
    });
  return out;
}
function lfWarningWhy(goal, stats, today) {
  if (goal.kind === "steps") {
    const late = lfOpenSteps(goal)
      .filter((s) => s.due && s.due < today)
      .map((s) => s.due)
      .sort();
    return lfStop(lfCount(late.length, "steps") + " overdue, the oldest since " + lfDayText(late[0] || today) + ".");
  }
  if (goal.kind === "total") {
    const now = "Now " + lfQty(goal, stats.value) + ", the plan by today is " + lfQty(goal, stats.expected) + ".";
    if (stats.forecast == null) return now;
    return now + " Forecast " + lfQty(goal, stats.forecast) + " of " + lfQty(goal, stats.target) + ".";
  }
  const done = lfSum(stats.recent.map((w) => w.done)),
    target = lfSum(stats.recent.map((w) => w.target));
  const weeks = stats.recent.length === 1 ? "Last week" : "Last " + stats.recent.length + " weeks";
  return weeks + ": " + lfNum(done) + " of " + lfQty(goal, target) + " done.";
}
/* over the limit, or on the way there */
function lfLimitWarning(ctx, goal, stats) {
  if (stats.state !== "behind") return null;
  const over = stats.value > stats.target,
    week = goal.period === "week",
    today = lfYmd(ctx.now);
  const span = week ? "week" : "month";
  const now = lfQty(goal, stats.value) + " of " + lfQty(goal, stats.target) + " this " + span + ".";
  return lfInsight("warning", goal, [week ? lfWeekKey(today) : today.slice(0, 7)], 55, {
    title: lfName(goal) + (over ? " is over the limit" : " is heading over the limit"),
    text: over
      ? lfQty(goal, stats.value - stats.target) + " over."
      : "About " + lfQty(goal, stats.projected) + " by the end of the " + span + ".",
    why: now,
    action: { kind: "goal", label: "Open goal", goalId: goal.id },
  });
}
function lfNoData(ctx, goal, stats) {
  if (stats.state !== "nodata") return null;
  return lfInsight("nodata", goal, [lfWeekKey(ctx.now)], 50, {
    title: lfName(goal) + ": no entries yet",
    text: "Log the first one, or adjust the goal.",
    why: "Started " + lfDayText(lfFill(goal, lfYmd(ctx.now)).from) + " and nothing has been logged.",
    action: { kind: "goal", label: "Open goal", goalId: goal.id },
  });
}
function lfWarning(ctx, goal, stats) {
  if (goal.kind === "rhythm") return lfWeekWarning(ctx, goal, stats);
  /* a way back was agreed: it gets two weeks to work */
  if (goal.catchUp && lfDiff(goal.catchUp.at, lfYmd(ctx.now)) < 14) return null;
  if (goal.kind === "limit") return lfLimitWarning(ctx, goal, stats);
  if ((stats.state !== "behind" && stats.state !== "risk") || stats.early) return null;
  const risk = stats.state === "risk";
  const text =
    goal.kind === "total" && stats.need != null
      ? lfQty(goal, stats.need) + " per week would still reach the target."
      : "Adjust the plan or catch up.";
  return lfInsight("warning", goal, [lfWeekKey(ctx.now)], risk ? 80 : 55, {
    title: lfName(goal) + (risk ? " is at risk" : " is behind"),
    text,
    why: lfWarningWhy(goal, stats, lfYmd(ctx.now)),
    action: { kind: "goal", label: "Rebalance", goalId: goal.id },
  });
}
/* the nearest open step due within 14 days */
function lfDeadline(ctx, goal) {
  const today = lfYmd(ctx.now);
  const step = lfOpenSteps(goal)
    .filter((s) => s.due && s.due >= today && lfDiff(today, s.due) <= 14)
    .sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  if (!step) return null;
  const days = lfDiff(today, step.due);
  return lfInsight("deadline", goal, [step.id, lfWeekKey(ctx.now)], days <= 3 ? 85 : 50, {
    title: (step.t || "A step") + " is due " + lfDayText(step.due),
    text: lfName(goal) + ": " + (days ? lfCount(days, "days") + " left." : "due today."),
    why: "The step is open and due within 14 days.",
    action: { kind: "goal", label: "Open goal", goalId: goal.id },
  });
}
/* travel: goal.to is the trip date; one reminder each from 30, 14 and 7 days before */
function lfTravel(ctx, goal) {
  if (goal.area !== "travel" || !goal.to) return null;
  const days = lfDiff(lfYmd(ctx.now), goal.to),
    open = lfOpenSteps(goal).length;
  if (days < 0 || days > 30 || !open) return null;
  return lfInsight("travel", goal, [String(days <= 7 ? 7 : days <= 14 ? 14 : 30)], 65, {
    title: lfName(goal) + (days ? " in " + lfCount(days, "days") : " is today"),
    text: lfCount(open, "steps") + " still open.",
    why: "Date " + lfDayText(goal.to) + ", " + open + " of " + lfCount(goal.steps.length, "steps") + " open.",
    action: { kind: "goal", label: "Open goal", goalId: goal.id },
  });
}
/* a mark passed within the last 7 days */
function lfMilestone(ctx, goal, stats) {
  const start = lfN(goal.start),
    span = stats.target - start;
  let marks, at;
  if (goal.kind === "total" && span > 0) {
    marks = [25, 50, 75, 100];
    at = (v) => ((v - start) / span) * 100;
  } else if (goal.kind === "rhythm") {
    marks = [10, 25, 50, 100, 150, 200];
    at = (v) => v;
  } else return null;
  const mark = marks.filter((m) => at(stats.before) < m && at(stats.value) >= m).pop();
  if (!mark) return null;
  const total = goal.kind === "total";
  return lfInsight("milestone", goal, [String(mark)], 45, {
    title: lfName(goal) + ": " + (total ? mark + "% reached" : lfQty(goal, mark) + " reached"),
    text: "Now at " + lfQty(goal, stats.value) + ".",
    why: "It was " + lfQty(goal, stats.before) + " a week ago.",
  });
}
function lfForecast(ctx, goal, stats) {
  if (goal.kind !== "total" || stats.early || stats.state === "done" || stats.forecast == null) return null;
  const early = goal.to && stats.finish ? lfDiff(stats.finish, goal.to) : 0;
  if (stats.forecast < 1.1 * stats.target && early < 30) return null;
  return lfInsight("forecast", goal, [lfWeekKey(ctx.now)], 30, {
    title: lfName(goal) + " is heading past its target",
    text:
      early >= 30
        ? "At this pace the target is reached on " + lfDayText(stats.finish) + "."
        : "At this pace it ends at " + lfQty(goal, stats.forecast) + ".",
    why:
      lfQty(goal, stats.pace) +
      " per week lately, forecast " +
      lfQty(goal, stats.forecast) +
      " of " +
      lfQty(goal, stats.target) +
      ".",
    action: { kind: "goal", label: "Adjust target", goalId: goal.id },
  });
}
/* four weeks in a row far below or above the current level */
function lfSuggest(ctx, goal, stats, stored) {
  /* another level is already set for the coming week */
  if ((stored.level || "std") !== (goal.level || "std")) return null;
  const i = LF_LEVELS.indexOf(goal.level || "std");
  const weeks = stats.recent;
  if (goal.kind !== "rhythm" || stats.state === "nodata" || weeks.length < 4) return null;
  if (!weeks.every((w) => w.level === LF_LEVELS[i])) return null;
  const low = weeks.every((w) => w.done / w.target < 0.6),
    high = weeks.every((w) => w.done / w.target >= 1.3);
  const level = low ? LF_LEVELS[i - 1] : high ? LF_LEVELS[i + 1] : null;
  if (!level || !(goal[level] > 0)) return null;
  const word = { min: "minimum", std: "standard", stretch: "stretch" }[level];
  return lfInsight("suggest", goal, [lfWeekKey(ctx.now)], 40, {
    title: (low ? "Lower " : "Raise ") + lfName(goal) + "?",
    text: "The " + word + " level is " + lfQty(goal, goal[level]) + " per week.",
    why: lfWarningWhy(goal, stats, lfYmd(ctx.now)),
    action: { kind: "level", label: "Use " + word, goalId: goal.id, level },
  });
}
/* free time without a slot that was just offered, and without a pause after it */
const lfWithout = (free, { s, e }) =>
  free.flatMap((f) =>
    f.s < e && f.e > s
      ? [
          { s: f.s, e: s },
          { s: e + 9e5, e: f.e },
        ].filter((x) => x.e > x.s)
      : [f],
  );
/* all candidates about single goals; a paused goal only gets deadlines */
function lfGoalInsights(ctx) {
  const rules = [lfOpportunity, lfNoData, lfWarning, lfDeadline, lfTravel, lfMilestone, lfForecast, lfSuggest];
  const hide = (ctx.state || {}).hide || {},
    byPrio = [...(ctx.goals || [])].sort((a, b) => lfN(a.prio, 2) - lfN(b.prio, 2));
  let free = ctx.free;
  return byPrio.flatMap((goal) => {
    const stats = ctx.stats.get(goal.id);
    if (goal.archived || !stats) return [];
    const cur = lfAsOf(goal, ctx.now);
    /* after its last day there is nothing left to change, only to be glad about */
    const own = stats.state === "paused" ? [lfDeadline] : cur.to && cur.to < lfYmd(ctx.now) ? [lfMilestone] : rules;
    const found = own.map((rule) => rule({ ...ctx, free }, cur, stats, goal)).filter(Boolean),
      best = found.reduce((a, i) => (a && a.score >= i.score ? a : i), null);
    /* two goals are not offered the same hour */
    if (best && best.type === "opportunity" && !(hide[best.key] > +new Date(ctx.now)))
      free = lfWithout(free, best.action);
    return found;
  });
}
/* next week: what is planned plus the goal time not yet in the calendar, against the capacity */
function lfCapacityInsight(ctx) {
  const w = ctx.week || {};
  if (!(w.capacityH > 0)) return null;
  const monday = lfAdd(lfWeekStart(ctx.now), 7),
    modes = (ctx.plan || {}).modes;
  let missing = 0;
  for (const g of (ctx.goals || []).filter((g) => !g.archived)) {
    const next = lfAsOf(g, monday);
    let h = lfGoalHours(next, next.level);
    if (g.kind === "rhythm") {
      const target = lfWeekTarget(g, monday, modes).target;
      h = g.unit === "h" ? target : (target * lfN(next.minutes, 60)) / 60;
    } else if (lfModeOn(modes, monday) === "holiday" || !lfInGoal(g, monday)) h = 0;
    const planned = (ctx.sessions || []).filter(
      (b) => b.g === g.id && b.state === "planned" && lfWeekStart(lfYmd(b.s)) === monday,
    );
    missing += Math.max(0, h - lfSum(planned.map((b) => (b.e - b.s) / 36e5)));
  }
  const need = lfN(w.plannedH) + missing;
  if (need <= w.capacityH + 1e-9) return null;
  return lfInsight("capacity", null, [lfWeekKey(monday)], 60, {
    title: "Next week is overbooked",
    text: lfNum(need - w.capacityH) + " h more than fits.",
    why:
      lfNum(lfN(w.plannedH)) +
      " h planned and " +
      lfNum(missing) +
      " h of goals still to place, capacity " +
      lfNum(w.capacityH) +
      " h.",
    action: { kind: "planweek", label: "Plan week" },
  });
}
/* week.daysWithWork: of the last 7 days; week.nextDaysWithWork: of the next 7 */
function lfRecovery(ctx) {
  const w = ctx.week || {},
    today = lfYmd(ctx.now);
  const past = w.daysWithWork >= 7,
    next = w.nextDaysWithWork >= 7;
  const mode = lfModeOn((ctx.plan || {}).modes, today);
  if ((!past && !next) || mode === "recovery" || mode === "holiday") return null;
  return lfInsight("recovery", null, [lfWeekKey(today)], 40, {
    title: "No free day in sight",
    text: "A few recovery days lower all targets to the minimum.",
    why: past ? "Work on each of the last 7 days." : "None of the next 7 days is free of work.",
    action: { kind: "mode", label: "Add recovery days", mode: "recovery", from: lfAdd(today, 1), to: lfAdd(today, 3) },
  });
}
/* the reviews that are due now: {key, name, end} */
function lfDueReviews(now) {
  const t = new Date(now),
    today = lfYmd(t),
    dow = lfDow(today),
    due = [];
  if ((dow === 6 && t.getHours() >= 17) || dow <= 1) {
    const monday = lfAdd(lfWeekStart(today), dow === 6 ? 0 : -7);
    due.push({ key: lfWeekKey(monday), name: "Weekly", end: lfAdd(monday, 6) });
  }
  if (t.getDate() <= 5) {
    const end = lfAdd(today, -t.getDate());
    due.push({ key: end.slice(0, 7), name: "Monthly", end });
    if (t.getMonth() % 3 === 0) {
      const q = Math.ceil(+end.slice(5, 7) / 3);
      due.push({ key: end.slice(0, 4) + "-Q" + q, name: "Quarterly", end });
    }
  }
  return due;
}
function lfReviewInsights(ctx) {
  const started = (ctx.plan || {}).started;
  return lfDueReviews(ctx.now)
    .filter((r) => !(ctx.reviews && ctx.reviews.has(r.key)) && !(started && started > r.end))
    .map((r) =>
      lfInsight("review", null, [r.key], 70, {
        title: r.name + " review",
        text: "A few minutes to look back and set the next step.",
        why: "The period ending " + lfDayText(r.end) + " has no review yet.",
        action: { kind: "reviewNow", label: "Review now", review: r.key },
      }),
    );
}
/* score × priority × how often this type was acted on rather than dismissed */
function lfWeigh(insight, goals, state) {
  const goal = goals.find((g) => g.id === insight.goalId);
  const prio = goal && goal.prio === 1 ? 1.1 : goal && goal.prio === 3 ? 0.9 : 1;
  const acted = lfN((state.acted || {})[insight.type]),
    off = lfN((state.off || {})[insight.type]);
  const learned = lfClamp(0.5, 1.5, (2 * (acted + 2)) / (acted + off + 4));
  return { ...insight, score: lfRound(insight.score * prio * learned) };
}
/* everything that applies now, hidden or not, best first */
function lfCandidates(ctx) {
  return [
    ...lfConfirms(ctx),
    ...lfGoalInsights(ctx),
    ...lfMealInsights(ctx),
    lfFreed(ctx),
    lfCapacityInsight(ctx),
    lfRecovery(ctx),
    ...lfReviewInsights(ctx),
  ]
    .filter(Boolean)
    .map((i) => lfWeigh(i, ctx.goals || [], ctx.state || {}))
    .sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
}
/* sorted insights: hidden keys dropped, at most one per goal (confirmations aside) */
function lfInsights(ctx) {
  const hide = (ctx.state || {}).hide || {},
    now = +new Date(ctx.now);
  const all = lfCandidates(ctx).filter((i) => !(hide[i.key] > now));
  const taken = new Set();
  return all.filter((i) => {
    if (!i.goalId || i.type === "confirm") return true;
    if (taken.has(i.goalId)) return false;
    taken.add(i.goalId);
    return true;
  });
}

/* ---------- notifications and summaries ---------- */
/* quietFrom..quietTo, also over midnight */
function lfQuiet(notify, now) {
  const from = lfMinOfDay(notify.quietFrom, null),
    to = lfMinOfDay(notify.quietTo, null);
  if (from == null || to == null || from === to) return false;
  const t = new Date(now),
    min = t.getHours() * 60 + t.getMinutes();
  return from < to ? min >= from && min < to : min >= from || min < to;
}
/* the insights to notify now */
function lfPush(insights, plan, state, now) {
  const n = (plan && plan.notify) || {};
  if (lfQuiet(n, now)) return [];
  const least = { minimal: 70, balanced: 50, proactive: 30 }[n.level] || 50;
  const shown = state && state.shown && state.shown.day === lfYmd(now) ? state.shown.keys || [] : [];
  return (insights || [])
    .filter((i) => i.score >= least && (n.areas || {})[i.area] !== false && !shown.includes(i.key))
    .slice(0, Math.max(0, lfN(n.max, 3) - shown.length));
}
/* the year's figures, with the first resolution next to the final one */
function lfWrapped(ctx) {
  const goals = (ctx.goals || [])
    .filter((g) => ctx.stats.get(g.id))
    .map((g) => {
      const s = ctx.stats.get(g.id),
        first = (g.hist && g.hist[0]) || {};
      const amount = g.kind === "rhythm" ? "std" : "target";
      return {
        id: g.id,
        name: lfName(g),
        area: g.area,
        kind: g.kind,
        unit: g.unit || "",
        value: s.value,
        target: s.target,
        pct: s.pct,
        done: s.state === "done",
        nodata: s.state === "nodata",
        hitWeeks: s.hitWeeks,
        ...(g.kind === "limit" ? { kept: s.kept, period: g.period || "month" } : {}),
        /* rhythm: sessions or hours per week; total: the target */
        original: g.kind === "steps" ? s.target : lfN(first[amount], lfN(g[amount])),
        final: g.kind === "steps" ? s.target : lfN(g[amount]),
      };
    });
  const rhythm = goals.filter((g) => g.kind === "rhythm");
  return {
    year: (ctx.plan && ctx.plan.year) || +lfYmd(ctx.now).slice(0, 4),
    goals,
    count: goals.length,
    done: goals.filter((g) => g.done).length,
    sessions: lfSum(rhythm.filter((g) => g.unit !== "h").map((g) => g.value)),
    hours: lfSum(rhythm.filter((g) => g.unit === "h").map((g) => g.value)),
    weeksHit: lfSum(rhythm.map((g) => g.hitWeeks.hit)),
    steps: lfSum(goals.filter((g) => g.kind === "steps").map((g) => g.value)),
    changed: goals.filter((g) => g.original !== g.final).length,
  };
}
/*LF-CORE-END*/
