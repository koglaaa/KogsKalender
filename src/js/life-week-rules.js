/*LR-CORE-START*/
/* What a week allows: plain data in, plain data out, nothing is stored or written here. Uses life-core.js and
   life-week-core.js (lw…). Tests: tests/life-week-rules.test.js.

   Activity ("act")  "cat:Uni" "cat:Tutoring" "cat:Privat" (tasks of that category) · "goal:<id>" · "cook" · "shop"
   Policy            "yes" may be planned · "flex" possible, but takes no time in the calendar · "ask" nothing before the
                     user has decided · "no" pause. Of several that apply, the strictest wins.
   Trip              a stretch of days that changes what is possible, usually an event of several days:
                     {key, ids:[event id], name, from, to (days), s, e (ms), sig, is, only?:[d], pol:{act|"*"|"task:<id>": policy},
                      win?:{act:[{d,from,to}]}, travel?, prep? (minutes)}
                     is: "" not asked · "later" · "away" · "home" · "free" · "usual"
                     Without an answer nothing is proposed in it. The event itself is never changed.

   lrTrips(busy, from, to)          stretches in the calendar that may change the plan; one per event, however it is stored
   lrTripPolicy(trip, act, task)    policy of this trip
   lrBlocks(trips, avoid, act, task) → [{s,e,name,pol}] where the activity may not be planned
   lrCapacity({busy, ops, windows, keepfree, trips, now}) → {days, win, fixed, planned, kept, away, open} in minutes.
                                    Every minute counts once, so the five parts add up to the window.
   lrScale({n, floor, days, left})  sessions that fit a week with fewer days, never squeezed into the rest
   lrChunks(minutes, longest)       a long task in sessions
   lrOccasions({trips, days})       what usually has to be arranged: [{id, label, minutes, before, has}]
   lrMetrics({ops, busy, windows})  figures to compare plans with     lrSame(a, b)  the same plan
   lrLearn(sessions, {min, now})    times that were chosen again and again
   lrParse(text, ctx) / lrCheck(cmd, ctx)   sentences beyond lwParse, and the check every command has to pass */
const LR_ORDER = { yes: 0, flex: 1, ask: 2, no: 3 };
const LR_DAY_KINDS = {
  rest: { label: "Rest", opMin: 0, count: 0 },
  light: { label: "Light", opMin: 120, count: 2 },
  normal: { label: "Normal", opMin: 240, count: 4 },
  intense: { label: "Intensive", opMin: 420, count: 7 },
};
const LR_LEVELS = { relaxed: 40, balanced: 65, productive: 80 };
/* all-day entries that only tell something */
const LR_INFO = /birthday|geburtstag|namenstag|anniversary|jahrestag|feiertag|public holiday|bank holiday|deadline|abgabe|frist|\bdue\b|reminder|erinnerung/i;
const LR_AWAY = /flight|flug|hotel|trip|travel|vacation|holiday|urlaub|reise|ferien|visit|besuch|silvester|new year|wochenende|weekend|\bam\b .*see|skifahren|skiing|camping/i;

const lrName = (title) =>
  String(title || "")
    .replace(/\s*\((?:Tag|Day) \d+\s*(?:\/|of|von)\s*\d+\)\s*/i, " ")
    .trim();
const lrDaysOf = (from, to) => Array.from({ length: lfDiff(from, to) + 1 }, (_, i) => lfAdd(from, i));

/* ---------- finding them ---------- */
function lrTrips(busy, from, to) {
  const list = (busy || [])
    .filter((x) => x.kind !== "event" && !x.dl && x.name)
    .map((x) => ({ id: x.id, name: lrName(x.name), s: x.s, e: x.e, multi: x.kind === "multi", free: x.free, series: x.series || "" }))
    .sort((a, b) => a.s - b.s);
  const out = [];
  for (const x of list) {
    const a = lfYmd(x.s),
      b = lfYmd(Math.max(x.s, x.e - 1));
    /* the days of one trip can be separate entries: same name, next day */
    const run = x.multi && out.find((t) => t.multi && t.name === x.name && a <= lfAdd(t.to, 1));
    if (run) {
      run.ids.push(x.id);
      run.e = Math.max(run.e, x.e);
      if (b > run.to) run.to = b;
    } else out.push({ key: x.series || x.id, ids: [x.id], name: x.name, from: a, to: b, s: x.s, e: x.e, multi: x.multi, free: x.free });
  }
  return out
    .filter((t) => t.to >= from && t.from <= to)
    .filter((t) => {
      if (LR_INFO.test(t.name)) return false;
      return (t.multi && t.to > t.from) || LR_AWAY.test(t.name) || !t.free;
    })
    .map(({ multi, free, ...t }) => ({ ...t, days: lrDaysOf(t.from, t.to), sig: t.from + "~" + t.to }));
}

/* ---------- what is allowed ---------- */
function lrTripPolicy(t, act, task) {
  if (!t.is || t.is === "later") return "ask";
  if (t.is === "usual") return "yes";
  if (t.is === "free") return "no";
  const p = t.pol || {};
  return (task && p["task:" + task]) || p[act] || p["*"] || "ask";
}
const lrStrict = (list) => list.reduce((a, b) => (LR_ORDER[b] > LR_ORDER[a] ? b : a), "yes");
/* the time a trip covers, as pairs; chosen days only when it changes a part of them */
function lrSpans(t) {
  if (!t.only) return [[t.s, t.e]];
  return t.only.map((d) => [lwAt(d, 0), lwAt(d, 1440)]);
}
const lrOnDay = (t, d) => t.is !== "usual" && lrSpans(t).some(([s, e]) => lwCut(s, e, lwAt(d, 0), lwAt(d, 1440)) > 0);
/* the pieces of [s,e] that are not in `cuts` */
function lrMinus(s, e, cuts) {
  const out = [];
  let at = s;
  for (const [a, b] of lwUnion(cuts, s, e)) {
    if (a > at) out.push([at, a]);
    at = b;
  }
  if (at < e) out.push([at, e]);
  return out;
}
function lrBlocks(trips, avoid, act, task) {
  const out = (avoid?.[act] || []).map((d) => ({ s: lwAt(d, 0), e: lwAt(d, 1440), name: "Not on " + lfDayText(d), pol: "no" }));
  for (const t of trips || []) {
    if (t.is === "usual") continue;
    const pol = lrTripPolicy(t, act, task),
      add = (s, e, name, p) => e > s && out.push({ s, e, name, pol: p, trip: t.key });
    for (const [s, e] of lrSpans(t)) {
      if (pol !== "yes") add(s, e, t.name, pol);
      else if (t.win?.[act]) for (const [a, b] of lrMinus(s, e, t.win[act].map(lwSpan))) add(a, b, t.name, "no");
    }
    if (!t.is || t.is === "later" || t.is === "home") continue;
    /* the way there and back, and packing before it, keep everybody busy */
    if (t.travel) {
      add(t.s, t.s + t.travel * LW_MIN, "Travel: " + t.name, "no");
      if (!t.open) add(t.e - t.travel * LW_MIN, t.e, "Travel: " + t.name, "no");
    }
    if (t.prep) add(t.s - t.prep * LW_MIN, t.s, "Packing: " + t.name, "no");
  }
  return out;
}

/* ---------- time ---------- */
function lrCapacity({ busy, ops, windows, keepfree, trips, now = 0 }) {
  const fixed = lwHard(busy).map((x) => [x.s, x.e]),
    own = (ops || []).filter((o) => o.kind !== "rest").map((o) => [o.s - (o.pre || 0) * LW_MIN, o.e + (o.post || 0) * LW_MIN]),
    kept = (ops || []).filter((o) => o.kind === "rest").map((o) => [o.s, o.e]).concat(lwKept(keepfree)),
    away = (trips || []).filter((t) => t.is !== "usual").flatMap((t) => {
      const more = t.is && t.is !== "later" && t.prep ? [[t.s - t.prep * LW_MIN, t.s]] : [];
      return lrSpans(t).concat(more);
    });
  const days = (windows || []).map((w) => {
    const [a, hi] = lwSpan(w),
      lo = Math.min(hi, Math.max(a, now));
    let list = [],
      sum = 0;
    const part = (more) => {
      list = list.concat(more);
      const all = lwLen(lwUnion(list, lo, hi)),
        n = all - sum;
      sum = all;
      return n;
    };
    const win = (hi - lo) / LW_MIN;
    const x = { d: w.d, win, fixed: part(fixed), planned: part(own), kept: part(kept), away: part(away) };
    return { ...x, open: win - sum };
  });
  const total = (k) => lfSum(days.map((x) => x[k]));
  return { days, ...Object.fromEntries(["win", "fixed", "planned", "kept", "away", "open"].map((k) => [k, total(k)])) };
}
function lrScale({ n, floor = 0, days = 7, left = 7 }) {
  if (left >= days) return n;
  if (left <= 0) return 0;
  return Math.min(n, left, Math.max(Math.round((n * left) / days), Math.min(floor, left)));
}
function lrChunks(minutes, longest = 120) {
  if (minutes <= longest + 30) return [minutes];
  const n = Math.ceil(minutes / longest),
    one = Math.ceil(minutes / n / 15) * 15,
    out = Array(n - 1).fill(one);
  return [...out, Math.max(15, minutes - one * (n - 1))];
}

/* ---------- what usually has to be arranged ---------- */
const LR_PREP = {
  gifts: ["Gifts", 90, /gift|geschenk|christmas shopping|weihnachtseinkauf/i],
  groceries: ["Groceries", 60, /grocer|shopping|einkauf|supermarkt|lebensmittel/i],
  pack: ["Packing", 45, /pack(?:en|ing)?\b/i],
  transport: ["Transport", 30, /transport|train|flight|flug|zug|bahn|bus\b|car|auto|anreise|ticket/i],
  stay: ["Accommodation", 30, /hotel|accommodation|unterkunft|airbnb|booking|zimmer/i],
  costs: ["Shared expenses", 15, /expense|split|kosten|abrechn/i],
  clean: ["Cleaning", 60, /clean|putzen|aufräumen/i],
  material: ["Exam material", 60, /material|unterlagen|summary|zusammenfassung|skript/i],
};
const LR_PREP_FOR = {
  christmas: ["gifts", "groceries", "clean", "transport"],
  newyear: ["groceries", "pack", "transport", "stay", "costs"],
  travel: ["pack", "transport", "stay"],
  exam: ["material"],
};
/* names: titles of events and tasks that may already cover it */
function lrOccasions({ days, trips = [], exam = false, names = [] }) {
  const kinds = [],
    away = trips.filter((t) => t.is === "away" && t.from >= days[0]);
  const eve = (md) => days.find((d) => d.endsWith(md));
  if (eve("-12-24")) kinds.push(["christmas", eve("-12-24")]);
  if (eve("-12-31") && (away.length || trips.some((t) => t.is === "home"))) kinds.push(["newyear", away.map((t) => t.from).sort()[0] || eve("-12-31")]);
  else if (away.length) kinds.push(["travel", away.map((t) => t.from).sort()[0]]);
  if (exam) kinds.push(["exam", ""]);
  const out = new Map();
  for (const [kind, before] of kinds)
    for (const id of LR_PREP_FOR[kind]) {
      const [label, minutes, re] = LR_PREP[id];
      if (!out.has(id)) out.set(id, { id, label, minutes, before, has: names.find((n) => re.test(n)) || "" });
    }
  return [...out.values()];
}

/* ---------- comparing plans ---------- */
const lrSign = (ops) =>
  ops
    .filter((o) => o.kind !== "rest")
    .map((o) => (o.goalId || o.taskId || o.batchId || o.kind) + "@" + o.s + "-" + o.e)
    .sort()
    .join();
const lrSame = (a, b) => lrSign(a) === lrSign(b);
function lrMetrics({ ops, busy, windows }) {
  const own = ops.filter((o) => o.kind !== "rest"),
    hard = lwHard(busy),
    len = (l) => lfSum(l.map((o) => (o.e - o.s) / LW_MIN));
  let evenings = 0,
    moves = 0;
  for (const w of windows) {
    const at = (x) => lwCut(x.s, x.e, lwAt(w.d, 1080), lwAt(w.d, 1320)) > 0;
    if (![...own, ...hard].some(at)) evenings++;
    const day = [...own, ...hard].filter((x) => lfYmd(x.s) === w.d);
    moves += Math.max(0, day.length - 1);
  }
  const work = own.filter((o) => o.taskId || o.kind === "task"),
    late = work.filter((o) => o.due && lfDiff(lfYmd(o.s), o.due) < 1).length;
  return { n: own.length, minutes: len(own), work: len(work), goals: len(own) - len(work), evenings, moves, late };
}

/* ---------- learning ---------- */
const LR_PART_NAMES = { m: "morning", a: "afternoon", e: "evening" };
const lrPart = (ms) => {
  const h = new Date(ms).getHours();
  return h < 12 ? "m" : h < 17 ? "a" : "e";
};
/* sessions [{g, s, state}] that took place or are planned; the same weekday and part of the day at least `min` times in
   ten weeks → [{goal, dow (0 = Sunday), part, n}] */
function lrLearn(sessions, { min = 4, now }) {
  const count = new Map();
  for (const x of sessions) {
    if (x.state === "missed" || x.s < now - 70 * LF_DAY_MS || x.s > now + 7 * LF_DAY_MS) continue;
    const key = [x.g, new Date(x.s).getDay(), lrPart(x.s)].join("|");
    count.set(key, (count.get(key) || new Set()).add(lfYmd(x.s)));
  }
  return [...count]
    .filter(([, days]) => days.size >= min)
    .map(([key, days]) => {
      const [goal, dow, part] = key.split("|");
      return { goal, dow: +dow, part, n: days.size };
    })
    .sort((a, b) => b.n - a.n);
}

/* ---------- sentences ---------- */
const LR_ACT_WORDS = [
  [/^(university|uni|studium|university work|uni work)$/, ["cat:Uni"]],
  [/^(tutoring|tutoring work|teaching|unterricht)$/, ["cat:Tutoring"]],
  [/^(work|working|arbeit|arbeiten|all work)$/, ["cat:Tutoring", "cat:Uni"]],
  [/^(errands|personal tasks|erledigungen)$/, ["cat:Privat"]],
  [/^(shopping|groceries|einkaufen)$/, ["shop"]],
];
/* the activities a phrase means, [] when nobody can tell */
function lrActs(phrase, { goals, acts }) {
  const p = phrase
    .replace(/\b(all|any|my|the|mein|meine|meinen|alle|go to|going to|sessions?|blocks?|new)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const goal = lwGoalFor(p, goals);
  if (goal) return ["goal:" + goal];
  const hit = LR_ACT_WORDS.find(([re]) => re.test(p));
  if (hit) return hit[1].filter((a) => acts.includes(a));
  if (/^(cook|cooking|kochen|meal prep|meal preparation)$/.test(p) && acts.includes("cook")) return ["cook"];
  return [];
}
const LR_THERE = "(?:while|when|during|on|wenn|während|auf)\\b.*\\b(?:away|travell?ing|trip|there|holiday|vacation|weg|unterwegs|reise|urlaub)";
function lrParse(text, ctx) {
  if (typeof text !== "string" || text.length > 200) return null;
  const days = lwWindows(ctx.week).map((w) => w.d),
    eve = days.findIndex((d) => /-12-31$/.test(d));
  let t = lwNormal(text)
    .replace(/,/g, " ")
    .replace(/\btry to\b|\bversuche?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (eve >= 0) t = t.replace(/\b(?:new year's eve|silvester)\b/g, LW_TOKEN_DAYS[eve]);
  t = lwTokens(t);
  const acts = (p) => lrActs(p, ctx);
  const day = (tok) => days[+tok[1]];
  let m;
  if (/^(regenerate|replan|plan again|neu planen)( (the week|everything|the rest))?$|(regenerate|redo|replan|reschedule) the rest$/.test(t)) return [{ cmd: "regen" }];
  if (/\b(less intensive|less intense|lighter|more relaxed|calmer|weniger intensiv|ruhigere?)\b/.test(t)) return [{ cmd: "level", v: "relaxed" }];
  if (/\b(more intensive|more productive|more ambitious|fuller|intensivere?)\b/.test(t)) return [{ cmd: "level", v: "productive" }];
  if ((m = /^(?:schedule|plan) everything (?:except|but|apart from) (?:for )?(.+)$/.exec(t))) {
    const list = acts(m[1]);
    return list.length ? [...list.map((act) => ({ cmd: "auto", act, v: "manual" })), { cmd: "regen" }] : null;
  }
  if ((m = /^move (?:all )?(?:my )?flexible (?:tasks|blocks|activities) (?:to|onto) (@\d)$/.exec(t))) return [{ cmd: "gather", d: day(m[1]) }];
  if ((m = /^(?:move|shift|put|schedule|plan) (.+?) (?:to|into|in) (?:the )?(morning|afternoon|evening)s?$/.exec(t))) {
    const list = acts(m[1]).filter((a) => a.startsWith("goal:"));
    return list.length ? list.map((a) => ({ cmd: "part", goal: a.slice(5), part: LW_PARTS[m[2]] })) : null;
  }
  if ((m = new RegExp("^i (?:couldn't|can't|cannot|can not|won't) (?:go to |go |do )?(?:the )?(.+?) " + LR_THERE).exec(t))) {
    const list = acts(m[1]);
    return list.length ? list.map((act) => ({ cmd: "trip", act, to: "no" })) : null;
  }
  if ((m = new RegExp("^i (?:can|could) (?:still |also )?(?:go to |go |do )?(?:the )?(.+?) " + LR_THERE).exec(t))) {
    const list = acts(m[1]);
    return list.length ? list.map((act) => ({ cmd: "trip", act, to: ctx.reading?.(act) ? "flex" : "yes" })) : null;
  }
  if ((m = /^(?:don't|do not|dont|no|kein|keine) (?:schedule |plan |put )?(?:any )?(.+?) (after|from|before|until|nach|ab|vor) (@\d)$/.exec(t))) {
    const list = acts(m[1]),
      i = +m[3][1],
      from = /after|nach/.test(m[2]) ? i + 1 : i;
    const out = /before|until|vor/.test(m[2]) ? days.slice(0, i) : days.slice(from);
    return list.length && out.length ? list.flatMap((act) => out.map((d) => ({ cmd: "bar", act, d }))) : null;
  }
  if ((m = /^(?:finish|complete|erledige) (?:all )?(?:my |the )?(.+?) (?:before|by|vor|bis) (@\d)$/.exec(t))) {
    const words = m[1].replace(/\b(tasks?|work)\b/g, "").trim();
    const stem = words.replace(/(ions|ion|ing|s)$/, "");
    const ids = (ctx.tasks || [])
      .filter((x) => x.name.toLowerCase().includes(stem) || (/^correct/.test(stem) && /korrektur|correct|grading|grade/i.test(x.name)))
      .map((x) => x.id);
    return stem.length > 2 && ids.length ? [{ cmd: "finish", ids, d: day(m[2]) }] : null;
  }
  if ((m = /^(?:schedule|plan) (.+?)(?: sessions?)?(?: around .*)?$/.exec(t))) {
    const cmds = lwParse(m[1] + " sessions", ctx);
    return cmds?.every((c) => c.cmd === "count") ? cmds : null;
  }
  return null;
}
const LW_TOKEN_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
/* a clean copy of a command, or null. Every answer of the AI goes through here */
function lrCheck(cmd, ctx) {
  if (!cmd || typeof cmd !== "object") return null;
  const act = () => ctx.acts.includes(cmd.act),
    inWeek = () => lwWindows(ctx.week).some((w) => w.d === cmd.d);
  if (cmd.cmd === "regen") return { cmd: "regen" };
  if (cmd.cmd === "level") return Object.hasOwn(LR_LEVELS, cmd.v) ? { cmd: "level", v: cmd.v } : null;
  if (cmd.cmd === "auto") return act() && ["auto", "ask", "manual", "flex", "ignore"].includes(cmd.v) ? { cmd: "auto", act: cmd.act, v: cmd.v } : null;
  if (cmd.cmd === "part")
    return ctx.goals.some((g) => g.id === cmd.goal) && Object.hasOwn(LW_PART_HOURS, cmd.part) ? { cmd: "part", goal: cmd.goal, part: cmd.part } : null;
  if (cmd.cmd === "trip") return act() && Object.hasOwn(LR_ORDER, cmd.to) && ctx.trips?.length ? { cmd: "trip", act: cmd.act, to: cmd.to } : null;
  if (cmd.cmd === "bar") return act() && inWeek() ? { cmd: "bar", act: cmd.act, d: cmd.d } : null;
  if (cmd.cmd === "gather") return inWeek() ? { cmd: "gather", d: cmd.d } : null;
  if (cmd.cmd === "finish") {
    const ids = Array.isArray(cmd.ids) ? cmd.ids.filter((id) => (ctx.tasks || []).some((t) => t.id === id)) : [];
    return ids.length && inWeek() ? { cmd: "finish", ids, d: cmd.d } : null;
  }
  return lwCheckCmd(cmd, ctx);
}
/*LR-CORE-END*/
