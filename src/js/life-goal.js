/* ---- Life view "Goals": the list by area, one goal in detail, and the ways back when it is behind ----
   lfGo("goals", goalId) opens a goal. The dialog to create and edit is in life-goal-form.js. */
let lfByWeek = true;

/* ---------- list ---------- */
function lfListRow(goal, on) {
  const s = lfStatsOf(goal.id);
  return `<button type="button" class="lfLi${on ? " on" : ""}" data-lf="pickGoal" data-id="${esc(goal.id)}" aria-current="${on}"><b>${esc(goal.name)}</b>${
    goal.archived ? "" : lfStateHtml(goal, s)
  }<small>${esc(lfRowRule(goal, s))}</small></button>`;
}
function lfListPanel(goals, archived, id) {
  const areas = [...new Set(goals.map((g) => g.area))];
  const group = (a) =>
    `<h5 aria-level="3">${esc(LF_AREA_NAMES[a] || "Other")}</h5>${goals
      .filter((g) => g.area === a)
      .map((g) => lfListRow(g, g.id === id))
      .join("")}`;
  const old = archived.length
    ? `<details data-keep="arch"${archived.some((g) => g.id === id) ? " open" : ""}><summary>Archived (${archived.length})</summary>${archived.map((g) => lfListRow(g, g.id === id)).join("")}</details>`
    : "";
  return lfPanel("lfListP", {
    title: "Goals",
    sub: String(goals.length),
    actions: `<button type="button" class="tb" data-lf="newGoal">+ Add goal</button>`,
    body: `<div class="lfList">${areas.map(group).join("")}${old}</div>`,
    flush: true,
  });
}
LF_ACT.pickGoal = (b) => lfGo("goals", b.dataset.id);
LF_ACT.newGoal = () => lfGoalForm(null);
LF_ACT.editGoal = (b) => lfGoalForm(b.dataset.id);

/* ---------- figures ---------- */
const lfKpi = (name, value, small = "", cls = "") =>
  `<div class="kpi ${cls}"><span>${esc(name)}</span><b>${esc(value)}</b><small>${esc(small)}</small></div>`;
const lfOffCls = (s) => (s.state === "risk" ? "kBad" : s.state === "behind" ? "kWarn" : "");
function lfTotalKpis(g, s) {
  const over = s.state === "done",
    month = s.needMonth != null,
    gap = lfRound(s.value - s.expected);
  const rate = month ? lfQty(g, s.needMonth) : s.need == null ? "–" : lfQty(g, lfRound(s.need, 1)),
    pace = month ? s.pace * (365.25 / 84) : s.pace;
  return [
    lfKpi(g.balance ? "Balance" : "So far", lfQty(g, s.value), `${s.pct}% of ${lfQty(g, s.target)}, ${lfQty(g, Math.max(0, lfRound(s.target - s.value)))} left`, lfOffCls(s)),
    lfKpi(
      gap > 0 ? "Ahead of plan" : "Behind plan",
      gap ? lfQty(g, Math.abs(gap)) : "–",
      gap ? `${lfQty(g, s.expected)} planned by now` : `exactly on it, ${lfQty(g, s.expected)}`,
    ),
    lfKpi(
      month ? "Needed a month" : "Needed a week",
      over ? "–" : rate,
      over ? "nothing left" : s.early ? "to reach the target" : `now ${lfQty(g, lfRound(pace, 1))}`,
    ),
    over
      ? lfKpi("Target reached", s.finish ? lfDM(s.finish) : "–", "done")
      : lfKpi(
          "Forecast",
          s.forecast == null ? "–" : lfQty(g, lfWhole(g) ? Math.round(s.forecast) : s.forecast),
          s.forecast == null ? "from 3 entries and 2 weeks on" : s.finish ? `target reached ${lfDM(s.finish)}` : "by " + lfDM(g.to),
        ),
  ];
}
/* "1 left, next Fri 17:00": the week first, it is what can still be changed */
function lfWeekLine(goal, s) {
  const x = lfGoalWeek(goal, lfWeekStart(lfToday()), lfSessions()),
    next = x.mine.filter((e) => e.state === "planned" && e.s > Date.now()).sort((a, b) => a.s - b.s)[0],
    when = next ? `next ${LF_WEEKDAYS[new Date(next.s).getDay()]} ${hmMs(next.s)}` : "";
  return [s.week.left ? lfQty(goal, s.week.left) + " left" : "done", s.week.left && !when ? "nothing planned" : when].filter(Boolean).join(", ");
}
function lfRhythmKpis(g, s) {
  const n = s.recent.length,
    done = lfSum(s.recent.map((w) => w.done)),
    all = lfSum(s.recent.map((w) => w.target)),
    { hit, of } = s.hitWeeks;
  return [
    lfKpi(
      "This week",
      s.week.paused ? "–" : `${lfNum(s.week.done)} of ${lfNum(s.week.target)}`,
      s.week.paused ? "no target" : lfWeekLine(g, s),
    ),
    lfKpi(
      n > 1 ? `Last ${n} weeks` : "Last week",
      n ? `${lfNum(done)} of ${lfNum(all)}` : "–",
      n ? `${hit} of ${of} weeks reached` : "no finished week yet",
    ),
    lfKpi(
      "This year",
      lfNum(s.value),
      s.forecast == null ? `${lfNum(s.expected)} planned until now` : `forecast ${lfNum(Math.round(s.forecast))} of ${lfNum(s.target)}`,
    ),
  ];
}
function lfStepKpis(g, s) {
  const next = lfNextStep(g),
    left = lfDiff(lfToday(), g.to);
  return [
    lfKpi("Done", `${s.value} of ${s.target}`, `${s.pct}%`),
    lfKpi(
      "Due by now",
      String(s.expected),
      s.value >= s.expected ? "all done" : lfCount(s.expected - s.value, "steps") + " open",
      lfOffCls(s),
    ),
    lfKpi("Next step", next?.due ? lfDayText(next.due) : "–", next ? next.t : "nothing open"),
    lfKpi("Time left", left < 0 ? "–" : lfCount(left, "days"), "until " + lfDM(g.to)),
  ];
}
function lfLimitKpis(g, s) {
  const word = g.period === "week" ? "week" : "month",
    wait = s.state === "waiting",
    left = lfDiff(lfToday(), lfPeriod(g, lfToday()).end) + 1;
  return [
    lfKpi("This " + word, wait ? "–" : lfQty(g, s.value), "of " + lfQty(g, s.target), s.value > s.target ? "kBad" : ""),
    lfKpi(
      "Still free",
      wait ? "–" : lfQty(g, Math.max(0, s.target - s.value)),
      wait ? "not started" : "for " + lfCount(left, "days"),
    ),
    lfKpi(
      "Heading for",
      s.projected == null ? "–" : lfQty(g, s.projected),
      s.projected == null ? "after a quarter of the " + word : "by the end of the " + word,
      s.state === "behind" ? "kWarn" : "",
    ),
    lfKpi("Kept", s.kept.of ? `${s.kept.hit} of ${s.kept.of}` : "–", `finished ${word}s`),
  ];
}
/* before the start or the first entry: what it asks for, because nothing is known about the rest */
function lfWaitKpis(g, s) {
  const [main, sub] = lfFigures(g, s),
    weeks = Math.max(1, Math.round((lfDiff(g.from, g.to) + 1) / 7)),
    hours = lfGoalHours(g, lfRampLevel(g, g.from));
  const list = [
    lfKpi(s.state === "waiting" ? "Starts" : "Started", lfDayText(g.from), lfInDays(g.from)),
    lfKpi("Target", main, sub),
    lfKpi("Runs", lfCount(weeks, "weeks"), "until " + lfDM(g.to)),
  ];
  if (lfRhythm(g)) list.push(lfKpi("In total", lfQty(g, s.target), "over the whole period"));
  if (g.kind === "total")
    list.push(
      s.needMonth == null
        ? lfKpi("Needed a week", lfQty(g, lfRound(s.need, 1)), "for the target")
        : lfKpi("Needed a month", lfQty(g, Math.ceil(s.needMonth)), "for the target"),
    );
  if (hours) list.push(lfKpi("Your time", lfNum(hours) + " h", "a week"));
  return list;
}
function lfKpis(goal, s) {
  const g = lfFill(lfNowGoal(goal), lfToday());
  const make = { total: lfTotalKpis, steps: lfStepKpis, limit: lfLimitKpis }[g.kind] || lfRhythmKpis,
    list = ["waiting", "nodata"].includes(s.state) ? lfWaitKpis(g, s) : make(g, s);
  return `<div class="kpis lfKp" style="--n:${list.length}">${list.join("")}</div>`;
}
/* the resolution and its settings, as [name, text] */
function lfAbout(goal) {
  const g = lfFill(lfNowGoal(goal), lfToday()),
    p = g.prefs || {},
    s = lfStatsOf(goal.id),
    out = [["Goal", lfRule({ ...goal, catchUp: null }, s)]];
  if (lfRhythm(g)) {
    const levels = LF_LEVELS.filter((l) => g[l] > 0);
    if (levels.length > 1)
      out.push([
        levels.map((l) => LF_LEVEL_NAMES[l].toLowerCase()).join(", "),
        levels.map((l) => lfNum(g[l])).join(", "),
      ]);
    if (g.minutes && g.unit !== "h") out.push(["Each time", effTxt(g.minutes)]);
  }
  if (g.cue) out.push(["When", g.cue]);
  if (p.days?.length || p.from != null) out.push(["Good times", lfPrefText(p)]);
  if (!lfManual(g)) {
    const word = g.source.match && g.source.type !== "meals" ? ` with “${g.source.match}”` : "";
    out.push(["Counts", LF_SOURCE_TEXT[g.source.type].replace("from ", "") + word]);
  }
  out.push(["Runs", `${lfDM(g.from)} to ${lfDM(g.to)}`], ["Priority", { 1: "high", 3: "low" }[g.prio] || "normal"]);
  return out;
}
/* "Tue, Thu 17:00–20:00" */
function lfPrefText(p) {
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => p.days?.includes(d)).map((d) => LF_WEEKDAYS[d]);
  const hours = p.from != null && p.to ? `${whText(p.from)}–${whText(p.to)}` : "";
  return [days.join(", "), hours].filter(Boolean).join(" ");
}

/* ---------- the ways back ---------- */
const lfNextMonday = () => lfAdd(lfWeekStart(lfToday()), 7);
/* the state the goal would have after the change, in words */
function lfThen(next) {
  return lfStateOf(next, lfStats(next, lfEntries(next), Date.now(), lfModes()))[1].toLowerCase();
}
const lfRoundTo = (x, step) => Math.max(step, Math.round(x / step) * step);
function lfTotalWays(goal, g, s) {
  const month = s.needMonth != null,
    n = month ? Math.ceil(s.needMonth) : Math.ceil((s.need || 0) * 10) / 10,
    pace = lfRound(month ? s.pace * (365.25 / 84) : s.pace, 1),
    per = month ? "month" : "week",
    out = [];
  if (n > 0) {
    const catchUp = { per, n, at: lfToday() };
    out.push({
      id: "catch",
      title: "Catch up",
      main: `${lfQty(g, n)} a ${per}`,
      text: `until ${lfDM(g.to)}, now ${lfQty(g, pace)} a ${per}`,
      next: { ...goal, catchUp },
    });
  }
  if (s.finish && s.finish > g.to)
    out.push({
      id: "extend",
      title: "More time",
      main: `until ${lfDM(s.finish)}`,
      text: `instead of ${lfDM(g.to)}, at your current pace`,
      next: lfChange(goal, { to: s.finish }, lfToday()),
    });
  const step = lfN(g.step, s.target > 500 ? 50 : 1),
    low = s.forecast == null ? 0 : lfRoundTo(s.forecast, step);
  if (low > s.value && low < s.target)
    out.push({
      id: "lower",
      title: "Lower the target",
      main: lfQty(g, low),
      text: `instead of ${lfQty(g, s.target)}, what your pace gives by ${lfDM(g.to)}`,
      next: lfChange(goal, { target: low }, lfToday()),
    });
  return out;
}
function lfRhythmWays(goal, g, s) {
  const level = g.level || "std",
    amount = lfAmount(g, level),
    gap = lfSum(s.recent.map((w) => w.target - w.done)),
    unit = g.unit === "h" ? 0.5 : 1,
    more = amount + Math.max(unit, Math.ceil(gap / 4 / unit) * unit),
    monday = lfNextMonday(),
    out = [];
  out.push({
    id: "catch",
    title: "Catch up",
    main: `${lfQty(g, more)} a week`,
    text: `for about 4 weeks makes up the ${lfQty(g, gap)} missed`,
    next: { ...goal, catchUp: { per: "week", n: more, at: lfToday() } },
  });
  const lower = LF_LEVELS.slice(0, LF_LEVELS.indexOf(level))
    .filter((l) => g[l] > 0 && g[l] < amount)
    .pop();
  if (lower)
    out.push({
      id: "level",
      title: "Lower the level",
      main: `${lfQty(g, g[lower])} a week`,
      text: `${LF_LEVEL_NAMES[lower].toLowerCase()} instead of ${lfNum(amount)}, from ${lfDayText(monday)}`,
      later: "Past weeks keep their target",
      next: lfChange(goal, { level: lower }, monday),
    });
  const real = Math.max(unit, Math.round(lfMean(s.recent.map((w) => w.done)) / unit) * unit);
  if (real < amount && real !== g[lower])
    out.push({
      id: "real",
      title: "Set what you manage",
      main: `${lfQty(g, real)} a week`,
      text: `your average of the last weeks, from ${lfDayText(monday)}`,
      later: "Past weeks keep their target",
      next: lfChange(goal, { [level]: real, ...(g.min > real ? { min: real } : {}) }, monday),
    });
  return out;
}
function lfStepWays(goal, g) {
  const today = lfToday(),
    late = lfOpenSteps(g).filter((x) => x.due && x.due < today),
    first = late.map((x) => x.due).sort()[0];
  if (!first) return [];
  const week = lfAdd(today, 7),
    n = lfDiff(first, today) + 7;
  const move = (fn) => {
    const steps = goal.steps.map((x) => (x.done || !x.due ? x : { ...x, due: fn(x) })),
      last = steps
        .map((x) => x.due || "")
        .sort()
        .pop();
    const next = { ...goal, steps };
    return last > g.to ? lfChange(next, { to: last }, today) : next;
  };
  return [
    {
      id: "week",
      title: "One more week",
      main: lfDayText(week),
      text: `for ${late.length === 1 ? "the overdue step" : "the " + late.length + " overdue steps"}, the others stay`,
      next: move((x) => (x.due < today ? week : x.due)),
    },
    {
      id: "all",
      title: "Move everything",
      main: `${n} days later`,
      text: "all open steps, the distances between them stay",
      next: move((x) => lfAdd(x.due, n)),
    },
  ];
}
function lfLimitWays(goal, g, s) {
  const p = lfPeriod(g, lfToday()),
    left = lfDiff(lfToday(), p.end) + 1,
    free = s.target - s.value,
    by = g.unit === "€" || g.area === "finance" ? 10 : 1,
    out = [];
  if (free > 0)
    out.push({
      id: "keep",
      title: "Stay within",
      main: `${lfQty(g, free)} left`,
      text: `for ${lfCount(left, "days")}`,
      next: null,
    });
  const to = Math.ceil(Math.max(s.value, s.projected || 0) / by) * by;
  out.push({
    id: "raise",
    title: "Raise the limit",
    main: `${lfQty(g, to)} a ${g.period === "week" ? "week" : "month"}`,
    text: `instead of ${lfQty(g, s.target)}, from today`,
    next: lfChange(goal, { target: to }, lfToday()),
  });
  return out;
}
/* {id, title, main, text, later, next}: next is the whole goal as it would be stored, null = nothing to store */
function lfWays(goal, s) {
  if (s.state !== "behind" && s.state !== "risk") return [];
  const g = lfFill(lfNowGoal(goal), lfToday());
  /* a routine or limit that has ended: there is no week left to change */
  if (g.to < lfToday() && (lfRhythm(g) || g.kind === "limit")) return [];
  const make = { total: lfTotalWays, steps: lfStepWays, limit: lfLimitWays }[g.kind] || lfRhythmWays;
  return make(goal, g, s);
}
function lfWaysPanel(goal, s) {
  const ways = lfWays(goal, s);
  if (!ways.length) return "";
  const tile = (w) => {
    const agreed = w.id === "catch" && goal.catchUp;
    const btn = !w.next
      ? ""
      : agreed
        ? `<button type="button" class="tb" data-once data-lf="wayOff" data-id="${esc(goal.id)}">Drop this</button>`
        : `<button type="button" class="tb" data-once data-lf="way" data-id="${esc(goal.id)}" data-way="${w.id}">Apply</button>`;
    const then =
      w.id === "catch"
        ? agreed
          ? "Agreed on " + lfDM(goal.catchUp.at)
          : "Target stays"
        : w.next
          ? w.later || "Then: " + lfThen(w.next)
          : "";
    const main = agreed ? `${lfQty(lfNowGoal(goal), goal.catchUp.n)} a ${goal.catchUp.per}` : w.main;
    return `<div class="lfWay"><span>${esc(w.title)}</span><b>${esc(main)}</b><small>${esc(w.text)}</small><div><em>${esc(then)}</em>${btn}</div></div>`;
  };
  return lfPanel("lfWaysP", {
    title: "Rebalance",
    sub: "choose one, it can be undone",
    body: `<div class="lfWays">${ways.map(tile).join("")}</div>`,
    flush: true,
  });
}
/* stores a whole goal; undo stores the old one again */
async function lfReplaceGoal(old, next, text) {
  if (!(await lfSaveGoal(next))) return false;
  return lfDid({ undo: () => lfSaveGoal(old) }, text);
}
LF_ACT.way = async (b) => {
  const goal = lfGoal(b.dataset.id),
    way = lfWays(goal, lfStatsOf(goal.id)).find((w) => w.id === b.dataset.way);
  if (way?.next) await lfReplaceGoal(goal, way.next, `${goal.name}: ${way.title.toLowerCase()}, ${way.main}`);
};
LF_ACT.wayOff = async (b) => {
  const goal = lfGoal(b.dataset.id),
    next = { ...goal };
  delete next.catchUp;
  await lfReplaceGoal(goal, next, `${goal.name}: no extra amount any more`);
};

/* ---------- chart ---------- */
const lfLegend = (list) =>
  `<span class="lfLg">${list.map(([cls, t]) => `<span><i class="${cls}"></i>${t}</span>`).join("")}</span>`;
function lfTrajectory(goal, s) {
  const g = lfFill(lfNowGoal(goal), lfToday()),
    today = lfToday(),
    entries = lfEntries(goal),
    sim = lfSimulate(goal, entries, Date.now(), lfModes()),
    start = g.kind === "total" ? lfN(g.start) : 0;
  let sum = start;
  const own = lfOwn(lfFill(goal, today), entries).filter((e) => e.d <= today),
    value = today < g.from ? [] : [{ d: g.from, v: start }];
  for (const e of own) value.push({ d: e.d, v: (sum = lfRound(sum + e.v)) });
  const end = today < g.to ? today : g.to;
  if (value.length) value.push({ d: end, v: sum });
  const later =
    s.forecast == null || s.state === "done" ? [] : sim.points.filter((p) => p.d > today && p.value != null);
  const ahead = later.length ? [{ d: today, v: sum }, ...later.map((p) => ({ d: p.d, v: p.value }))] : [];
  return lfLines("goal", {
    ...{ from: g.from, to: g.to, today, value, ahead },
    plan: [{ d: g.from, v: start }, ...sim.points.map((p) => ({ d: p.d, v: p.plan }))],
    fmt: (n) =>
      g.unit === "€" || (!g.unit && g.area === "finance") ? lfQty(g, n) : lfNum(lfWhole(g) ? Math.round(n) : n),
    whole: lfWhole(g),
    label: `${goal.name}: ${lfFigures(goal, s).join(", ")}`,
  });
}
/* a routine week by week against its target */
function lfWeekChart(goal) {
  const today = lfToday(),
    full = lfFill(goal, today),
    list = lfOwn(full, lfEntries(goal)),
    now = lfWeekStart(today);
  const cols = lfWeeks(full.from, full.to).map((w, i, all) => {
    const t = lfWeekTarget(full, w, lfModes()),
      done = lfTotalV(list.filter((e) => e.d >= w && e.d <= lfAdd(w, 6))),
      mode = lfModeOn(lfModes(), lfAdd(w, 3));
    const monthOf = (x) => lfParse(lfAdd(x, 3) < full.from ? full.from : lfAdd(x, 3)).getMonth(),
      month = monthOf(w);
    const what = w > now ? `target ${lfQty(goal, t.target)}` : lfOutOf(goal, done, t.target);
    return {
      label: !i || monthOf(all[i - 1]) !== month ? (isPhone() && month % 2 ? "" : MON[month]) : "",
      tip: `Week ${+lfWeekKey(w).slice(-2)}, from ${lfDM(w)}\n${t.paused ? "Paused" : what}${mode === "normal" ? "" : "\n" + LF_MODE_NAMES[mode]}`,
      ...{ v: done, cap: t.target, now: w === now, next: w >= now, hit: !!t.target && done >= t.target },
    };
  });
  return lfColumns("goal", { cols, fmt: lfNum, whole: lfWhole(goal), label: `${goal.name}, week by week` });
}
function lfLimitChart(goal, s) {
  const g = lfNowGoal(goal),
    month = lfToday().slice(0, 7);
  const cols = lfSimulate(goal, lfEntries(goal), Date.now(), lfModes()).points.map((p) => ({
    label: MON[+p.d.slice(5, 7) - 1],
    tip: `${MON[+p.d.slice(5, 7) - 1]}\n${p.value == null ? "limit " + lfQty(g, p.plan) : lfOutOf(g, p.value, p.plan)}`,
    ...{
      v: p.value,
      cap: p.plan,
      now: p.d.startsWith(month),
      over: p.value > p.plan,
      hit: p.value <= p.plan,
      next: p.value == null || p.d.startsWith(month),
    },
  }));
  return lfColumns("goal", {
    cols,
    fmt: (n) => (g.unit === "€" || g.area === "finance" ? lfQty(g, n) : lfNum(n)),
    whole: lfWhole(g),
    label: `${goal.name}: ${lfFigures(goal, s).join(", ")}`,
  });
}
function lfChartPanel(goal, s) {
  const g = lfNowGoal(goal);
  if (g.kind === "limit")
    return lfPanel("lfChartP", {
      title: "Month by month",
      actions: lfLegend([
        ["v", "used"],
        ["o", "over"],
        ["c", "limit"],
      ]),
      body: lfLimitChart(goal, s),
      cls: "chart",
    });
  const rhythm = lfRhythm(g),
    weeks = rhythm && lfByWeek;
  const pick = rhythm
    ? `<span class="dkgrp">${[
        [1, "By week"],
        [0, "Whole year"],
      ]
        .map(
          ([v, t]) =>
            `<button type="button" class="chip" data-lf="byWeek" data-v="${v}" aria-pressed="${!!v === lfByWeek}">${t}</button>`,
        )
        .join("")}</span>`
    : "";
  const legend = weeks
    ? lfLegend([
        ["v", "target reached"],
        ["w", "below"],
        ["c", "target"],
      ])
    : lfLegend([
        ["v", "actual"],
        ...(s.forecast == null || s.state === "done" ? [] : [["f", "forecast"]]),
        ["p", "plan"],
      ]);
  return lfPanel("lfChartP", {
    title: weeks ? "Week by week" : "Trajectory",
    actions: legend + pick,
    body: weeks ? lfWeekChart(goal) : lfTrajectory(goal, s),
    cls: "chart",
  });
}
LF_ACT.byWeek = (b) => {
  lfByWeek = b.dataset.v === "1";
  lfDraw();
};

/* ---------- steps ---------- */
function lfStepsPanel(goal) {
  const today = lfToday(),
    due = (x) => {
      if (x.done) return x.doneAt ? `<small>done ${lfDM(lfYmd(x.doneAt))}</small>` : "<small>done</small>";
      if (!x.due) return "<small>no date</small>";
      const late = x.due < today;
      return `<small class="${late ? "red" : ""}">${lfDayText(x.due)}, ${late ? lfCount(lfDiff(x.due, today), "days") + " late" : lfInDays(x.due)}</small>`;
    };
  const list = [...(goal.steps || [])].sort(
    (a, b) => !!a.done - !!b.done || String(a.due || "9").localeCompare(String(b.due || "9")),
  );
  const row = (x) =>
    `<li class="${x.done ? "done" : ""}"><button type="button" class="lfCk" data-once data-lf="step" data-id="${esc(goal.id)}" data-step="${esc(x.id)}" aria-pressed="${!!x.done}" aria-label="${esc(x.t || "Step")}: ${x.done ? "open again" : "done"}">${x.done ? "✓" : ""}</button><span>${esc(x.t || "Step")}</span>${due(x)}</li>`;
  return lfPanel("lfStepsP", {
    title: "Steps",
    actions: `<button type="button" class="tb" data-lf="editGoal" data-id="${esc(goal.id)}">Change steps</button>`,
    body: list.length
      ? `<ul class="lfSteps">${list.map(row).join("")}</ul>`
      : `<p class="lfQuiet">No steps yet. Add the first ones with “Change steps”.</p>`,
    flush: true,
    cls: "lfGrow",
  });
}

/* ---------- entries ---------- */
const LF_ENTRY_FROM = {
  manual: "by hand",
  block: "planned session",
  import: "imported",
  time: "logged time",
  task: "finished task",
  meals: "meal plan",
};
function lfEntryRow(goal, e) {
  const own = ["manual", "block", "import"].includes(e.src),
    data = `data-id="${esc(goal.id)}" data-entry="${esc(e.id)}"`;
  const acts = own
    ? `<button type="button" class="lfTx" data-lf="editEntry" ${data}>Edit</button><button type="button" class="lfTx" data-once data-lf="dropEntry" ${data}>Remove</button>`
    : "";
  return `<tr><td class="d">${lfDayText(e.d)}</td><td class="v">${esc(lfQtyTyped(goal, e.v))}</td><td class="nt" title="${esc(e.note || "")}">${esc(e.note || "")}</td><td class="mu">${LF_ENTRY_FROM[e.src] || "by hand"}</td><td class="ac">${acts}</td></tr>`;
}
function lfEntriesPanel(goal, s) {
  const g = lfNowGoal(goal),
    list = lfEntries(goal).reverse(),
    shown = list.slice(0, 150);
  const none =
    s.state === "waiting"
      ? `Entries start ${lfInDays(g.from)}.`
      : lfManual(g)
        ? goal.archived
          ? "No entries."
          : "No entries yet. Log the first one with the button above."
        : `No entries yet. They appear ${LF_SOURCE_TEXT[g.source.type] || "by themselves"}.`;
  return lfPanel("lfEntP", {
    title: "Entries",
    sub: list.length ? `${list.length}${shown.length < list.length ? ", the newest 150 shown" : ""}` : "",
    body: list.length
      ? `<table class="lfEt"><tbody>${shown.map((e) => lfEntryRow(g, e)).join("")}</tbody></table>`
      : `<p class="lfQuiet">${esc(none)}</p>`,
    flush: list.length > 0,
    cls: "lfGrow",
  });
}
LF_ACT.editEntry = (b) => {
  const goal = lfNowGoal(lfGoal(b.dataset.id)),
    e = lfEntries(goal.id).find((x) => x.id === b.dataset.entry);
  if (!e) return;
  lfPop(
    b,
    `<h4>Change entry</h4><div class="lfTwo"><label>${goal.balance ? "Balance" : "Amount"} (${esc(goal.unit || "sessions")})<input id="lfV" inputmode="decimal" autocomplete="off" value="${esc(String(e.v))}"></label><label>Day<input type="date" id="lfD" value="${esc(e.d)}"></label></div><label>Note<input id="lfN" autocomplete="off" maxlength="200" value="${esc(e.note || "")}"></label><p class="lfErr" id="lfE" role="alert"></p><div class="lfPopA"><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-enter data-once data-lf="saveEntry" data-id="${esc(goal.id)}" data-entry="${esc(e.id)}">Save</button></div>`,
    "Change entry",
  );
};
LF_ACT.saveEntry = async (b) => {
  const goal = lfGoal(b.dataset.id),
    v = lfTyped($("lfV").value),
    d = $("lfD").value,
    wrong = lfEntryWrong(goal, v, d);
  $("lfE").textContent = wrong;
  if (wrong) return;
  const r = await lfEditEntry(goal.id, b.dataset.entry, { d, v, note: $("lfN").value.trim() });
  if (lfDid(r, `${goal.name}: entry changed`)) lfPopClose();
};

/* ---------- history of the resolution ---------- */
const LF_FIELD_NAMES = {
  min: "Minimum",
  std: "Standard",
  stretch: "Stretch",
  level: "Level",
  minutes: "Minutes each",
  target: "Target",
  to: "End",
  period: "Period",
  ramp: "Slow start",
  distinct: "Once a day",
};
function lfFieldText(goal, key, v) {
  if (v == null || v === "") return "none";
  if (key === "level") return (LF_LEVEL_NAMES[v] || v).toLowerCase();
  if (key === "to") return lfDM(v);
  if (typeof v === "boolean") return v ? "on" : "off";
  return typeof v === "number" && key !== "minutes" ? lfQty(goal, v) : String(v);
}
/* newest first: {at, text} for every change */
function lfHistory(goal) {
  return (goal.hist || [])
    .filter((h) => h.at)
    .map((h) => {
      const after = lfAsOf(goal, h.at);
      const parts = LF_VERSIONED.filter((k) => k in h && (h[k] ?? null) !== (after[k] ?? null)).map(
        (k) => `${LF_FIELD_NAMES[k]} ${lfFieldText(goal, k, h[k])} → ${lfFieldText(goal, k, after[k])}`,
      );
      return { at: lfYmd(h.at), text: parts.join(", ") };
    })
    .filter((x) => x.text)
    .reverse();
}
function lfHistPanel(goal) {
  const list = lfHistory(goal),
    first = goal.created ? lfYmd(goal.created) : goal.from;
  const row = (at, text) => `<li><time>${lfDM(at)}</time><span>${esc(text)}</span></li>`;
  const rows = list.map((x) => row(x.at, x.text + (x.at > lfToday() ? " (still to come)" : ""))),
    about = lfAbout(goal).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`);
  return lfPanel("lfHistP", {
    title: "About this goal",
    body: `<dl class="lfAb">${about.join("")}</dl><h5 aria-level="3" class="lfHh">Changes</h5><ul class="lfHi">${rows.join("")}${first ? row(first, "Goal set") : ""}</ul>`,
    cls: "lfGrow",
  });
}

/* ---------- detail ---------- */
function lfDetailHead(goal, s) {
  const id = esc(goal.id),
    btn = (act, text, cls = "") =>
      `<button type="button" class="tb ${cls}" data-lf="${act}" data-id="${id}">${text}</button>`;
  const quick = lfQuickHtml(goal, s);
  const actions = goal.archived
    ? btn("archive", "Bring back") + btn("delGoal", "Delete", "dng")
    : `${quick ? quick + '<i class="lfSep"></i>' : ""}${btn("editGoal", "Edit")}<button type="button" class="tb" data-lf="goalMore" data-id="${id}" aria-haspopup="dialog">More ▾</button>`;
  return lfPanel("lfGoalP", {
    title: goal.name || "Goal",
    mark: lfAreaTag(goal.area) + (goal.archived ? '<span class="lfSt sMute">Archived</span>' : lfStateHtml(goal, s)),
    ...{ actions, body: lfKpis(goal, s), flush: true },
  });
}
function lfDetailHtml(goal) {
  const s = lfStatsOf(goal.id),
    steps = goal.kind === "steps";
  const bare = s.state === "waiting" && !steps && !lfEntries(goal).length;
  const low = bare
    ? lfHistPanel(goal)
    : steps
      ? lfStepsPanel(goal) + lfHistPanel(goal)
      : lfEntriesPanel(goal, s) + lfHistPanel(goal);
  return `${lfDetailHead(goal, s)}${steps ? "" : lfChartPanel(goal, s)}${goal.archived ? "" : lfWaysPanel(goal, s)}<div class="lfLow${bare ? " one" : ""}">${low}</div>`;
}
function lfGoalsHtml() {
  const all = lfGoals({ archived: true }),
    goals = all.filter((g) => !g.archived),
    archived = all.filter((g) => g.archived);
  if (!all.length) return lfWelcomeHtml(lfYear());
  const at = all.find((g) => g.id === lfArg("goals")) || goals[0] || archived[0];
  return `<div class="lfGv">${lfListPanel(goals, archived, at.id)}<div class="lfCol det" data-keep="det-${esc(at.id)}">${lfDetailHtml(at)}</div></div>`;
}
lfAddView({ id: "goals", label: "Goals", order: 30, render: (el) => lfHtml(el, lfGoalsHtml()) });

/* ---------- archive and delete ---------- */
/* apart from the everyday buttons, so neither is hit by accident */
LF_ACT.goalMore = (b) => {
  const id = esc(b.dataset.id);
  lfPop(
    b,
    `<div class="lfPopA"><button type="button" class="tb" data-lf="archive" data-id="${id}">Archive</button><button type="button" class="tb dng" data-lf="delGoal" data-id="${id}">Delete</button></div>`,
    "More",
  );
};
LF_ACT.archive = async (b) => {
  const goal = lfGoal(b.dataset.id),
    on = !goal.archived;
  lfPopClose();
  lfDid(await lfArchiveGoal(goal.id, on), `${goal.name} ${on ? "archived" : "is active again"}`);
};
LF_ACT.delGoal = async (b) => {
  const goal = lfGoal(b.dataset.id),
    n = lfFields("c_").filter((x) => x.value.g === goal.id).length;
  lfPopClose();
  const yes = await lfAsk({
    title: `Delete “${goal.name}”?`,
    text: `${n ? `Its ${n === 1 ? "entry is" : n + " entries are"} deleted too. ` : ""}Events in Google Calendar stay. To keep the figures, archive the goal instead.`,
    yes: "Delete goal",
    danger: true,
  });
  if (!yes) return;
  const undo = await lfDeleteGoal(goal.id);
  lfDid(undo && { undo }, `${goal.name} deleted`);
};
