/* ---- Life questionnaire: the questions as data, and the goals that follow from the answers ----

   A QUESTION {id, area, text, hint, type, …}
     area      asked only when this area was chosen; without it always asked
     type      "num" (default): large numbers, a click answers and goes on. "choice": the same with words.
               The others (look, areas, pair, when, cues, capacity, modes, notify, summary) are drawn in LF_WZ_DRAW.
     options   numbers, or [[value, title, small line]] for "choice"
     unit      word after the number; max: highest typed value; small(n): the line under a number
     when(a)   asked only when true. a(id) → the answer, or null when it is skipped, does not apply or is not asked
     secs      how long it takes, for "about 3 min left" (default 5)
     toGoal(n, a) → fields of the goal the answer stands for. The goal keeps the question's id in `q`.
     like(g)   finds a goal made by hand that means the same, so that a second run does not add it again
     read(old) → the answer an existing plan stands for; old(id) → its goal of question id, or undefined
   A new question only needs an entry here. */
const lfWzRange = (n, cap = 99, half = false) => {
  const by = half ? 0.5 : 1,
    round = (x) => Math.round(x / by) * by;
  const small = n <= 6 && !half;
  return {
    min: Math.max(by, small ? n - 1 : round(n * 0.7)),
    std: n,
    stretch: Math.max(n, Math.min(cap, small ? n + 1 : round(n * 1.3))),
  };
};
const lfWzWeekly = (name, unit, n, more = {}) => {
  const { cap, half, ...rest } = more;
  return { name, kind: "rhythm", unit, level: "std", source: { type: "manual" }, ...lfWzRange(n, cap, half), ...rest };
};
const lfWzYearly = (name, unit, target, more = {}) => ({
  ...{ name, kind: "total", unit, start: 0, target, step: 1, source: { type: "manual" } },
  ...more,
});
const lfWzLike = (area, words) => (g) => g.area === area && words.test(g.name || "");
const lfWzStd = (id) => (old) => old(id)?.std;
const lfWzTarget = (id) => (old) => old(id)?.target;
const lfWzMinutes = (id) => (old) => old(id)?.minutes || undefined;
const lfWzTracks = (what) => (a) => [what, "both"].includes(a("track"));

const LF_QUESTIONS = [
  {
    ...{ id: "look", type: "look", secs: 15, text: "Before the plan: how was the last year?" },
    hint: "All optional, one line each is enough. Your answers come back in the reviews.",
  },
  {
    ...{ id: "areas", type: "areas", secs: 10, text: "Which areas matter to you this year?" },
    hint: "Only these are asked about. Three to five are easier to keep up than eight.",
  },
  /* fitness */
  {
    ...{
      id: "gym",
      area: "fitness",
      text: "How often do you want to go to the gym?",
      hint: "Per week, in a usual week.",
    },
    ...{ unit: "sessions", options: [1, 2, 3, 4, 5, 6], max: 14 },
    toGoal: (n, a) => lfWzWeekly("Go to the gym", "sessions", n, { minutes: a("gymMin") || 60 }),
    ...{ like: lfWzLike("fitness", /gym|workout|training|strength/i), read: lfWzStd("gym") },
  },
  {
    ...{
      id: "gymMin",
      area: "fitness",
      text: "How long is one gym session?",
      hint: "With the way there and changing.",
    },
    ...{ unit: "min", options: [45, 60, 75, 90, 120], max: 300 },
    ...{ when: (a) => !!a("gym"), read: lfWzMinutes("gym") },
  },
  {
    ...{
      id: "sport",
      area: "fitness",
      text: "And other sport?",
      hint: "Running, climbing, a team: sessions per week.",
    },
    ...{ unit: "sessions", options: [1, 2, 3, 4], max: 14 },
    toGoal: (n) => lfWzWeekly("Other sport", "sessions", n, { minutes: 60, prio: 3 }),
    ...{ like: lfWzLike("fitness", /sport|run|swim|climb|yoga|cycl|bike|team/i), read: lfWzStd("sport") },
  },
  /* reading */
  {
    ...{ id: "readDays", area: "reading", text: "On how many days a week do you want to read?" },
    ...{ hint: "A day counts once, however long you read.", unit: "days", options: [1, 2, 3, 5, 7], max: 7 },
    toGoal: (n, a) => lfWzWeekly("Read", "days", n, { cap: 7, distinct: true, minutes: a("readMin") || 20 }),
    ...{ like: (g) => g.area === "reading" && lfRhythm(g), read: lfWzStd("readDays") },
  },
  {
    ...{
      id: "readMin",
      area: "reading",
      text: "How long each time?",
      hint: "A length you can keep on a full day too.",
    },
    ...{ unit: "min", options: [10, 15, 20, 30, 45, 60], max: 240 },
    ...{ when: (a) => !!a("readDays"), read: lfWzMinutes("readDays") },
  },
  {
    ...{ id: "books", area: "reading", text: "How many books this year?", unit: "books", options: [6, 12, 18, 24, 36] },
    ...{ hint: "Finished books. Counted beside the reading days.", max: 300 },
    small: (n) => (n >= 12 ? `books, ${lfNum(n / 12)} a month` : `books, one every ${Math.round(52 / n)} weeks`),
    /* the reading days already carry the time */
    toGoal: (n, a) => lfWzYearly("Finish books", "books", n, { minutesPer: a("readDays") ? null : 360 }),
    ...{ like: (g) => g.area === "reading" && g.kind === "total", read: lfWzTarget("books") },
  },
  /* food */
  {
    ...{ id: "balanced", area: "food", text: "How many balanced meals a week?", unit: "meals" },
    hint: "You decide what balanced means for you. You mark it when you have eaten.",
    ...{ options: [3, 5, 7, 10, 14, 21], max: 21 },
    toGoal: (n) => lfWzWeekly("Balanced meals", "meals", n, { ...lfWzMeals("balanced"), cap: 21 }),
    ...{ like: lfWzLike("food", /balanced|healthy/i), read: lfWzStd("balanced") },
  },
  {
    ...{ id: "home", area: "food", text: "How many home-cooked meals a week?", unit: "meals" },
    hint: "Eating what you cooked earlier counts too. One meal can be balanced and home-cooked.",
    ...{ options: [2, 3, 5, 7, 10, 14], max: 21 },
    toGoal: (n) => lfWzWeekly("Home-cooked meals", "meals", n, { ...lfWzMeals("home"), cap: 21 }),
    ...{ like: lfWzLike("food", /home|cook at/i), read: lfWzStd("home") },
  },
  {
    ...{ id: "cook", area: "food", text: "How often do you want to cook for several days?", unit: "sessions" },
    hint: "Cooking sessions per week. They take the time, the meals themselves do not.",
    ...{ options: [1, 2, 3, 4], max: 10, small: (n) => (n === 1 ? "session, about 60 min" : "sessions, about 60 min") },
    toGoal: (n) => lfWzWeekly("Cook ahead", "sessions", n, { minutes: 60, source: { type: "meals", match: "prep" } }),
    ...{ like: lfWzLike("food", /ahead|prep|batch/i), read: lfWzStd("cook") },
  },
  /* study and career */
  {
    ...{ id: "study", area: "study", text: "How many hours of focused study a week?", unit: "h" },
    hint: "Without lectures. Counted from the time you log for Uni.",
    ...{ options: [5, 10, 15, 20, 25, 30], max: 70, small: () => "hours" },
    toGoal: (n, a) =>
      lfWzWeekly("Focused study", "h", n, {
        ...{ half: true, minutes: a("studyMin") || 90, prio: 1, cat: "Uni" },
        source: { type: "time", cat: "Uni" },
      }),
    like: (g) => g.area === "study" && g.unit === "h" && g.source?.type === "time" && !g.source.match,
    read: lfWzStd("study"),
  },
  {
    ...{ id: "studyMin", area: "study", text: "How long is a good study block?", unit: "min" },
    ...{ hint: "Study sessions are suggested in this length.", options: [30, 60, 90, 120], max: 300 },
    ...{ when: (a) => !!a("study"), read: lfWzMinutes("study") },
  },
  {
    ...{ id: "skill", area: "career", text: "How many hours a week for new skills?", unit: "h" },
    ...{ hint: "A course, a language, a project of your own.", options: [1, 2, 3, 5], max: 40 },
    small: (n) => (n === 1 ? "hour" : "hours"),
    toGoal: (n) => lfWzWeekly("Learn new skills", "h", n, { half: true, minutes: 60, cat: "Uni" }),
    ...{ like: (g) => g.area === "career" && g.unit === "h" && lfRhythm(g), read: lfWzStd("skill") },
  },
  /* finance */
  {
    ...{ id: "saving", area: "finance", text: "How much do you want to save this year?", unit: "€" },
    ...{ hint: "The amount you put aside in total.", options: [1000, 2500, 5000, 10000, 15000], max: 1e7 },
    small: (n) => lfQty({ unit: "€" }, n / 12) + " a month",
    toGoal: (n) => lfWzYearly("Savings", "€", n, { step: 50 }),
    like: (g) => g.area === "finance" && g.kind === "total" && !g.balance,
    read: lfWzTarget("saving"),
  },
  {
    ...{ id: "track", area: "finance", type: "choice", text: "Do you want to track something else?" },
    hint: "You enter the amounts yourself. No bank is connected.",
    options: [
      ["spend", "Spending", "against a limit per month"],
      ["worth", "Net worth", "the balance, now and then"],
      ["both", "Both", "a limit and the balance"],
    ],
    read: (old) => (old("spend") ? (old("worth") ? "both" : "spend") : old("worth") ? "worth" : undefined),
  },
  {
    ...{ id: "spend", area: "finance", text: "What is your spending limit per month?", unit: "€" },
    ...{ hint: "For what you want to watch, such as eating out.", options: [100, 200, 300, 500, 800], max: 1e6 },
    ...{ small: () => "a month", when: lfWzTracks("spend") },
    toGoal: (n) => ({
      ...{ name: "Spending", kind: "limit", unit: "€", period: "month", target: n },
      source: { type: "manual" },
    }),
    ...{ like: (g) => g.area === "finance" && g.kind === "limit", read: lfWzTarget("spend") },
  },
  {
    ...{ id: "worth", area: "finance", type: "pair", secs: 12, unit: "€", text: "Where does your net worth stand?" },
    ...{ hint: "Later you only enter the new balance.", when: lfWzTracks("worth") },
    toGoal: (n) => lfWzYearly("Net worth", "€", n.target, { start: n.start, balance: true, step: null }),
    like: (g) => g.area === "finance" && g.kind === "total" && !!g.balance,
    read: (old) => (old("worth") ? { start: lfN(old("worth").start), target: old("worth").target } : undefined),
  },
  /* travel */
  {
    ...{ id: "trips", area: "travel", text: "How many trips this year?", unit: "trips", options: [1, 2, 3, 4, 5] },
    ...{ hint: "Steps with dates for a trip can be added at the end.", max: 60 },
    toGoal: (n) => lfWzYearly("Trips", "trips", n, { cat: "Privat" }),
    ...{ like: lfWzLike("travel", /^trips|trips$/i), read: lfWzTarget("trips") },
  },
  {
    ...{ id: "daysOff", area: "travel", text: "How many days off this year?", unit: "days" },
    ...{ hint: "Whole days for holidays, at home or away.", options: [10, 15, 20, 25, 30], max: 200 },
    toGoal: (n) => lfWzYearly("Days off", "days", n, { cat: "Privat" }),
    ...{ like: lfWzLike("travel", /days? off|holiday days/i), read: lfWzTarget("daysOff") },
  },
  /* private */
  {
    ...{ id: "social", area: "private", text: "How often do you want to meet friends?", unit: "times" },
    ...{ hint: "Per week. Friends, family, a club.", options: [1, 2, 3, 4], max: 14 },
    small: (n) => (n === 1 ? "time a week" : "times a week"),
    toGoal: (n) => lfWzWeekly("Time with friends", "times", n, { minutes: 120 }),
    ...{ like: lfWzLike("private", /friend|social|family/i), read: lfWzStd("social") },
  },
  {
    ...{ id: "hobby", area: "private", text: "How often do you want time for a hobby?", unit: "sessions" },
    ...{ hint: "Per week. Music, photography, whatever is yours.", options: [1, 2, 3, 5], max: 14 },
    toGoal: (n) => lfWzWeekly("Hobby", "sessions", n, { minutes: 60, prio: 3 }),
    ...{ like: lfWzLike("private", /hobby|music|piano|guitar/i), read: lfWzStd("hobby") },
  },
  {
    ...{ id: "evenings", area: "private", text: "How many evenings a week do you keep free?", unit: "evenings" },
    ...{ hint: "Nothing is planned into them.", options: [1, 2, 3, 4], max: 7 },
    toGoal: (n) => lfWzWeekly("Protected evenings", "evenings", n, { cap: 7, distinct: true, minutes: 120 }),
    ...{ like: lfWzLike("private", /evening/i), read: lfWzStd("evenings") },
  },
  /* the week */
  {
    ...{ id: "when", type: "when", secs: 6, text: "When do your routines fit best?" },
    ...{ hint: "Free times are suggested there first.", when: (a, st) => lfWzRoutines(st).length > 0 },
  },
  {
    ...{ id: "cues", type: "cues", secs: 20, text: "What will set each routine off?" },
    hint: "“After …, I …” helps to begin. Click a suggestion or write your own, or leave it empty.",
    when: (a, st) => lfWzRoutines(st).length > 0,
  },
  {
    ...{ id: "capacity", type: "capacity", secs: 20, text: "Does it fit into a week?" },
    hint: "Set the first four rows once. The rest follows from your goals.",
  },
  {
    ...{ id: "modes", type: "modes", secs: 10, text: "Which weeks will be different?" },
    hint: "In exam periods study comes first and the rest drops to its minimum. In holidays routines pause.",
  },
  {
    ...{ id: "notify", type: "notify", secs: 10, text: "How often should Morrow remind you?" },
    hint: "While the app is open. This can be changed at any time.",
  },
  { id: "summary", type: "summary", secs: 25, text: "Your plan" },
];
/* meals are counted from the meal plan and cost no time of their own: cooking does */
const lfWzMeals = (match) => ({ minutes: 0, source: { type: "meals", match }, prio: 3 });
const lfWzQ = (id) => LF_QUESTIONS.find((q) => q.id === id);

/* ---------- answers ---------- */
/* an answer is a value, {skip:true} (leave it as it is) or {na:true} (does not apply) */
const lfWzPlain = (v) => (v == null || v.skip || v.na ? null : v);
const lfWzAreas = (st) => lfWzPlain(st.ans.areas) || [];
/* the question is one this person gets, whether or not it is answered */
function lfWzAsked(st, q) {
  if (q.area && !lfWzAreas(st).includes(q.area)) return false;
  return !q.when || !!q.when(lfWzAnswers(st), st);
}
/* a(id) → the answer that counts; a skipped question keeps what the existing plan says */
function lfWzAnswers(st, ans = st.ans) {
  return (id) => {
    const q = lfWzQ(id);
    if (q.area && !lfWzAreas(st).includes(q.area)) return null;
    if (q.when && !["when", "cues"].includes(id) && !q.when(lfWzAnswers(st, ans), st)) return null;
    const v = ans[id];
    return v?.skip ? (st.was[id] ?? null) : lfWzPlain(v);
  };
}
const lfWzPath = (st) => LF_QUESTIONS.filter((q) => lfWzAsked(st, q));

/* ---------- goals ---------- */
/* question id → the active goal that already stands for it */
function lfWzOlds(year) {
  const all = lfGoals({ year }),
    out = new Map(),
    taken = new Set();
  const take = (q, g) => {
    if (!g) return;
    out.set(q.id, g);
    taken.add(g.id);
  };
  const asked = LF_QUESTIONS.filter((q) => q.toGoal);
  for (const q of asked)
    take(
      q,
      all.find((g) => g.q === q.id && !taken.has(g.id)),
    );
  for (const q of asked)
    if (!out.has(q.id))
      take(
        q,
        all.find((g) => !g.q && !taken.has(g.id) && g.kind !== "steps" && q.like(g)),
      );
  return { byQ: out, rest: all.filter((g) => !taken.has(g.id)) };
}
/* the day new goals begin: the first day of the year, or today when it is running */
const lfWzStart = (st) => (lfToday().startsWith(st.year + "-") ? lfToday() : st.year + "-01-01");
const lfWzStarted = (old) => !!old && (old.from || "") <= lfToday();
/* minimum, standard and stretch stay in order after one of them was changed */
function lfWzOrder(g) {
  if (!lfRhythm(g) || !(g.std > 0)) return g;
  return {
    ...g,
    ...(g.min > 0 ? { min: Math.min(g.min, g.std) } : {}),
    ...(g.stretch > 0 ? { stretch: Math.max(g.stretch, g.std) } : {}),
  };
}
/* what was set on the summary or the capacity screen. For goals without a question that includes the amount. */
function lfWzEdited(st, key, goal) {
  const { amount, ...e } = st.edits[key] || {};
  const out = { ...goal, ...e };
  if (amount != null) out[lfRhythm(goal) ? "std" : "target"] = amount;
  if (st.cues[key] != null) out.cue = st.cues[key] || null;
  return lfWzOrder(out);
}
/* the goal of an answered question: a new one, or the existing one with only what the answers changed */
function lfWzFromQuestion(st, q, n, old) {
  const next = q.toGoal(n, lfWzAnswers(st));
  if (!old) {
    const ramp = lfRhythm(next) && st.ans.ramp !== false && next.minutes !== 0;
    return {
      ...{ prio: 2, cat: LF_AREA_CAT[q.area] || "Privat", from: lfWzStart(st), to: st.year + "-12-31" },
      ...next,
      ...(ramp ? { ramp: true } : {}),
      ...{ q: q.id, area: q.area },
    };
  }
  const was = st.was[q.id] == null ? {} : q.toGoal(st.was[q.id], lfWzAnswers(st, st.was));
  const changed = Object.entries(next).filter(([k, v]) => k !== "name" && JSON.stringify(v) !== JSON.stringify(was[k]));
  return { ...lfNowGoal(old), ...Object.fromEntries(changed), q: q.id };
}
/* every goal of the draft: {key, goal (its id is the key), old, gone: "" | "area" | "na" | "drop"} */
function lfWzGoals(st) {
  const a = lfWzAnswers(st),
    { byQ, rest } = lfWzOlds(st.year),
    areas = lfWzAreas(st),
    out = [];
  const add = (key, goal, old, gone = "") => out.push({ key, goal: { ...goal, id: key }, old, gone });
  for (const q of LF_QUESTIONS.filter((x) => x.toGoal)) {
    const old = byQ.get(q.id),
      n = a(q.id);
    if (n != null) {
      if (old || st.was[q.id] == null || JSON.stringify(st.was[q.id]) !== JSON.stringify(n))
        add(q.id, lfWzEdited(st, q.id, lfWzFromQuestion(st, q, n, old)), old);
    } else if (old)
      add(q.id, lfNowGoal(old), old, !areas.includes(q.area) ? "area" : st.ans[q.id] === undefined ? "" : "na");
  }
  for (const old of rest) {
    const key = "g:" + old.id;
    add(
      key,
      lfWzEdited(st, key, lfNowGoal(old)),
      old,
      st.drop.includes(old.id) ? "drop" : areas.includes(old.area) ? "" : "area",
    );
  }
  /* one that a failed try has stored already is among the goals above */
  for (const own of st.own.filter((x) => !lf.goals.has(x.key.slice(2))))
    add(own.key, lfWzEdited(st, own.key, lfWzOwnGoal(st, own)), null);
  const place = (x) => LF_AREAS.indexOf(x.goal.area);
  return out.sort((x, y) => place(x) - place(y));
}
/* a goal added on the summary: a routine, or steps with dates */
function lfWzOwnGoal(st, own) {
  const base = {
    ...{ name: own.name, area: own.area, prio: 2, cat: LF_AREA_CAT[own.area] || "Privat" },
    ...{ from: lfWzStart(st), to: st.year + "-12-31", source: { type: "manual" } },
  };
  if (!own.steps) {
    const { name, unit, n, minutes } = { unit: "sessions", minutes: 60, ...own };
    return { ...base, ...lfWzWeekly(name, unit, n, { minutes }), ...(st.ans.ramp === false ? {} : { ramp: true }) };
  }
  const due = own.steps
    .map((s) => s.due)
    .filter(Boolean)
    .sort();
  const last = due[due.length - 1];
  return { ...base, kind: "steps", unit: "steps", steps: own.steps, ...(last ? { to: last } : {}) };
}
const lfWzActive = (st) => lfWzGoals(st).filter((x) => !x.gone);
/* weekly routines that take time of their own and therefore need a moment in the week */
function lfWzRoutines(st) {
  return lfWzActive(st).filter(({ goal }) => lfRhythm(goal) && goal.minutes !== 0);
}
