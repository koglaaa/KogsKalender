/* ---- Life dashboard: what needs a decision, how every goal stands, this week, hours and the year ----
   Reused by other views: lfRule, lfStateOf, lfStateHtml, lfFigures, lfBarHtml, lfOutOf, lfQuickHtml, lfLogPop, lfDid. */

/* ---------- goals in words ---------- */
const LF_LEVEL_NAMES = { min: "Minimum", std: "Standard", stretch: "Stretch" };
const lfNowGoal = (goal) => lfAsOf(goal, lfToday());
/* amounts are typed in by hand; the other sources count by themselves */
const lfManual = (goal) => !goal.source || goal.source.type === "manual" || !goal.source.type;
const LF_SOURCE_TEXT = { time: "from logged time", tasks: "from finished tasks", meals: "from the meal plan" };
/* "7 of 24 books", "€1,050 of €4,000" */
function lfOutOf(goal, a, b) {
  const all = lfQty(goal, b);
  return (goal.unit === "€" || (!goal.unit && goal.area === "finance") ? lfQty(goal, a) : lfNum(a)) + " of " + all;
}
/* sessions, books, days: no half ones in forecasts and on axes */
const lfWhole = (goal) => goal.unit !== "h" && goal.unit !== "€" && goal.area !== "finance";
const lfNextStep = (goal) =>
  lfOpenSteps(goal).sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9")))[0] || null;
/* the resolution in one line, or what was agreed to catch up */
function lfRule(goal, s) {
  const g = lfNowGoal(goal),
    c = goal.catchUp;
  if (c && s && (s.state === "behind" || s.state === "risk")) return `Catching up: ${lfQty(g, c.n)} a ${c.per}`;
  if (g.kind === "steps") {
    const next = lfNextStep(g);
    return next ? `Next: ${next.t || "a step"}${next.due ? ", " + lfDayText(next.due) : ""}` : "All steps done";
  }
  if (g.kind === "total") return `${lfQty(g, lfN(g.target))} by ${lfDM(g.to || lfYear() + "-12-31")}`;
  if (g.kind === "limit") return `At most ${lfQty(g, lfN(g.target))} a ${g.period === "week" ? "week" : "month"}`;
  const level = lfRamping(g, lfToday()) ? "min" : g.level || "std";
  return `${lfQty(g, lfAmount(g, level))} a week, ${LF_LEVEL_NAMES[level].toLowerCase()}`;
}
/* behind in the last weeks; the figure the state is based on */
function lfRecentGap(goal, s) {
  const gap = lfSum(s.recent.map((w) => w.target - w.done));
  return lfQty({ ...goal, unit: goal.unit === "h" ? "h" : goal.unit }, Math.abs(lfRound(gap, 1)));
}
function lfLimitState(goal, s) {
  if (s.state === "on") return ["sOk", "Within the limit"];
  return s.value > s.target ? ["sBad", lfQty(goal, s.value - s.target) + " over"] : ["sWarn", "Heading over"];
}
function lfOffState(goal, s) {
  const cls = s.state === "risk" ? "sBad" : "sWarn";
  if (goal.kind === "steps") {
    const late = lfOpenSteps(goal).filter((x) => x.due && x.due < lfToday()).length;
    return [cls, lfCount(late, "steps") + " overdue"];
  }
  if (goal.kind === "total") {
    const n = Math.abs(s.bufferDays);
    return [cls, n ? lfCount(n, "days") + " behind" : "Behind"];
  }
  return [cls, lfRecentGap(goal, s) + " behind"];
}
/* [class, words] */
function lfStateOf(goal, s) {
  const g = lfNowGoal(goal);
  const plain = {
    waiting: ["sMute", "Starts " + lfDM(g.from || lfYear() + "-01-01")],
    paused: ["sMute", "Paused this week"],
    nodata: ["sMute", "No entries yet"],
    done: ["sOk", "Reached"],
  }[s.state];
  if (plain) return plain;
  if (g.kind === "limit") return lfLimitState(g, s);
  if (s.state === "behind" || s.state === "risk") return lfOffState(g, s);
  if (s.state === "ahead" && g.kind === "total" && s.bufferDays > 0)
    return ["sOk", lfCount(s.bufferDays, "days") + " ahead"];
  return ["sOk", s.state === "ahead" ? "Ahead" : "On track"];
}
/* a routine in one week, the answer Today and Goals share: {goal, unit, target, entries, done, mine, ahead, state} */
function lfGoalWeek(goal, week, sessions) {
  const g = lfNowGoal(goal),
    end = lfAdd(week, 6),
    { target } = lfWeekTarget(goal, week, lfModes()),
    entries = lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => e.d >= week && e.d <= end),
    done = lfTotalV(entries),
    mine = sessions.filter((x) => x.g === goal.id && lfYmd(x.s) >= week && lfYmd(x.s) <= end),
    next = mine.filter((x) => x.state === "planned" && x.e > Date.now()),
    ahead = g.unit === "h" ? lfRound(lfSum(next.map((x) => (x.e - x.s) / 36e5))) : next.length;
  const state = lfCoverState(done, ahead, target, end < lfToday());
  return { goal, unit: g.unit === "h" ? "h" : "", target, entries, done, mine, ahead, state };
}
/* [class, words] for where the goal stands now. A weekly routine answers whether this week is covered; how the weeks
   before went (lfStateOf) stays in its figures and in the ways back */
function lfStandOf(goal, s) {
  const g = lfNowGoal(goal);
  if (!lfRhythm(g) || !["behind", "risk", "on", "ahead"].includes(s.state)) return lfStateOf(goal, s);
  if (g.to && g.to < lfToday()) return ["sMute", "Ended"];
  const x = lfGoalWeek(goal, lfWeekStart(lfToday()), lfSessions());
  if (!x.target) return ["sMute", "No target this week"];
  if (x.state === "hit") return ["sOk", "Reached"];
  if (x.state === "ok") return ["sOk", "On track"];
  return ["sWarn", lfQty(g, lfRound(x.target - x.done - x.ahead)) + " to plan"];
}
function lfStateHtml(goal, s) {
  const [cls, text] = lfStandOf(goal, s);
  return `<span class="lfSt ${cls}">${esc(text)}</span>`;
}
function lfWaitingFigures(g) {
  if (g.kind === "steps")
    return [lfCount((g.steps || []).length, "steps"), "first due " + lfDM(lfNextStep(g)?.due || g.to)];
  if (g.kind === "total")
    return [lfQty(g, lfN(g.target)), g.balance || g.start ? "from " + lfQty(g, lfN(g.start)) : "to go"];
  if (g.kind === "limit") return [lfQty(g, lfN(g.target)), "a " + (g.period === "week" ? "week" : "month")];
  const w = lfWeekStart(lfAdd(g.from || lfToday(), 6));
  return [lfQty(g, lfWeekTarget(g, w, lfModes()).target), "in the first full week"];
}
function lfTotalFigures(g, s) {
  const by = s.early
    ? "too early for a forecast"
    : "forecast " + lfQty(g, lfWhole(g) ? Math.round(s.forecast) : s.forecast);
  return [lfOutOf(g, s.value, s.target), s.state === "done" ? "reached " + lfDM(s.finish || lfToday()) : by];
}
function lfLimitFigures(g, s) {
  const left = lfDiff(lfToday(), lfPeriod(g, lfToday()).end) + 1;
  const sub = s.projected == null ? lfCount(left, "days") + " left" : "heading for " + lfQty(g, s.projected);
  return [lfOutOf(g, s.value, s.target), sub];
}
/* [main figure, small line] */
function lfFigures(goal, s) {
  const g = lfNowGoal(goal);
  if (s.state === "waiting") return lfWaitingFigures(g);
  if (s.state === "nodata") {
    const week = g.kind !== "total" && g.kind !== "limit" && g.kind !== "steps" && s.week.target;
    return [week ? lfOutOf(g, 0, week) + " this week" : lfOutOf(g, 0, s.target), "nothing logged"];
  }
  if (g.kind === "steps")
    return [lfOutOf({ unit: "steps" }, s.value, s.target), s.expected ? s.expected + " due by now" : "none due yet"];
  if (g.kind === "total") return lfTotalFigures(g, s);
  if (g.kind === "limit") return lfLimitFigures(g, s);
  const n = s.recent.length,
    done = lfSum(s.recent.map((w) => w.done)),
    all = lfSum(s.recent.map((w) => w.target));
  const sub = n ? `${lfNum(done)} of ${lfNum(all)} in the last ${n === 1 ? "week" : n + " weeks"}` : "first week";
  return [s.week.paused ? "No target" : lfOutOf(g, s.week.done, s.week.target) + " this week", sub];
}

/* ---------- progress ---------- */
const lfPct = (x) => lfRound(lfClamp(0, 100, x * 100), 1);
/* a bar with a mark where the goal should be by now; more = projected end of the period */
function lfTrack({ share, mark, more = 0, cls = "", tip = "" }) {
  return `<span class="lfBar ${cls}" data-tip="${esc(tip)}">${more > share ? `<i class="pr" style="width:${lfPct(more)}%"></i>` : ""}<i style="width:${lfPct(share)}%"></i>${
    mark == null ? "" : `<b style="left:${lfPct(mark)}%"></b>`
  }</span>`;
}
/* the last finished weeks and the running one as small columns */
function lfWeekStrip(goal, s) {
  const g = lfNowGoal(goal),
    today = lfToday(),
    full = lfFill(goal, today);
  const past = lfPastWeeks(full, lfOwn(full, lfEntries(goal)), today, lfModes()).slice(-12);
  const weeks = [...past, { start: lfWeekStart(today), done: s.week.done, target: s.week.target, now: true }];
  const col = (w) => {
    const share = w.target ? Math.min(1, w.done / w.target) : 0,
      tip = `${w.now ? "This week" : "Week of " + lfDM(w.start)}: ${lfOutOf(g, w.done, w.target)}`;
    return `<span class="${w.now ? "now" : ""}${w.target && share >= 1 ? " hit" : ""}" data-tip="${esc(tip)}"><i style="height:${lfPct(share)}%"></i></span>`;
  };
  return `<span class="lfWks">${weeks.map(col).join("")}</span>`;
}
function lfStepBar(goal, s) {
  const steps = goal.steps || [];
  if (steps.length > 16 || !steps.length)
    return lfTrack({ share: s.pct / 100, mark: steps.length ? s.expected / steps.length : null });
  const cell = (x, i) =>
    `<span class="${x.done ? "hit" : ""}${i < s.expected ? " due" : ""}" data-tip="${esc(lfStepTip(x))}"></span>`;
  const sorted = [...steps].sort(
    (a, b) => !!b.done - !!a.done || String(a.due || "9").localeCompare(String(b.due || "9")),
  );
  return `<span class="lfStp">${sorted.map(cell).join("")}</span>`;
}
const lfStepTip = (x) => `${x.t || "Step"}: ${x.done ? "done" : x.due ? "due " + lfDayText(x.due) : "no date"}`;
function lfBarHtml(goal, s) {
  const g = lfNowGoal(goal);
  if (s.state === "nodata")
    return lfTrack({ share: 0, cls: "none", tip: "Nothing has been logged, so nothing is known" });
  if (g.kind === "steps") return lfStepBar(g, s);
  if (lfRhythm(g)) {
    if (s.state !== "waiting") return lfWeekStrip(goal, s);
    const n = lfAmount(g, lfRampLevel(g, g.from || lfToday()));
    return `<span class="lfWks wait">${"<span></span>".repeat(Math.min(13, Math.max(1, Math.round(n))))}</span>`;
  }
  if (g.kind === "limit") {
    const t = s.target || 1;
    const tip = `${lfOutOf(g, s.value, s.target)}${s.projected == null ? "" : ", heading for " + lfQty(g, s.projected)}`;
    return lfTrack({
      share: s.value / t,
      more: (s.projected || 0) / t,
      mark: s.state === "waiting" ? null : s.expected / t,
      cls: s.value > t ? "over" : "",
      tip,
    });
  }
  const start = lfN(g.start),
    span = s.target - start || 1;
  const tip = `Now ${lfQty(g, s.value)}, should be ${lfQty(g, s.expected)}`;
  return lfTrack({
    share: (s.value - start) / span,
    mark: ["waiting", "done"].includes(s.state) ? null : (s.expected - start) / span,
    tip,
  });
}

/* ---------- logging ---------- */
/* says what happened and offers to take it back; r = {undo} of the store, false = the user has been told */
function lfDid(r, text) {
  if (!r) return false;
  lfDraw();
  toast(text, async () => {
    if (await r.undo()) lfDraw();
    else toast("Undo failed: nothing was changed back.");
  });
  return true;
}
const lfStepOf = (goal) => lfN(goal.step, goal.unit === "€" || goal.area === "finance" ? 50 : 1);
async function lfLog(goalId, { d = lfToday(), v, note }) {
  const goal = lfNowGoal(lfGoal(goalId)),
    id = await lfCheckIn(goalId, { d, v, note });
  if (!id) return false;
  const what = goal.balance ? "balance " + lfQtyTyped(goal, v) : (v < 0 ? "" : "+") + lfQtyTyped(goal, v);
  return lfDid(
    { undo: () => lfRemoveEntry(goalId, id) },
    `${goal.name}: ${what}${d === lfToday() ? "" : ", " + lfDayText(d)}`,
  );
}
function lfQuickHtml(goal, s) {
  const g = lfNowGoal(goal),
    id = esc(goal.id);
  if (s.state === "waiting") return "";
  if (g.kind === "steps") {
    const next = lfNextStep(g);
    if (!next) return "";
    return `<button type="button" class="tb" data-once data-lf="step" data-id="${id}" data-step="${esc(next.id)}" title="Done: ${esc(next.t || "step")}">Tick off</button>`;
  }
  if (!lfManual(g)) return `<small class="lfAuto">${esc(LF_SOURCE_TEXT[g.source.type] || "automatic")}</small>`;
  const more = (label, cls = "") =>
    `<button type="button" class="tb ${cls}" data-lf="logPop" data-id="${id}" aria-label="${esc(g.name)}: log another amount or day" title="Another amount or day">${label}</button>`;
  if (g.balance) return more("New balance");
  if (g.kind === "limit" && !g.step) return more("Add amount");
  const step = lfStepOf(g),
    text = "+" + (g.unit === "€" || g.unit === "h" || g.area === "finance" ? lfQty(g, step) : lfNum(step));
  return `<span class="lfQ"><button type="button" class="tb" data-lf="quick" data-id="${id}" aria-label="${esc(g.name)}: log ${esc(lfQty(g, step))} today">${esc(text)}</button>${more("▾", "mo")}</span>`;
}
LF_ACT.quick = (b) => lfLog(b.dataset.id, { v: lfStepOf(lfNowGoal(lfGoal(b.dataset.id))) });
LF_ACT.step = async (b) => {
  const goal = lfGoal(b.dataset.id),
    step = goal?.steps?.find((x) => x.id === b.dataset.step);
  if (!step) return;
  lfDid(await lfStepToggle(goal.id, step.id), `${step.t || "Step"} ${step.done ? "is open again" : "done"}`);
};

/* the popover: another amount, another day, a note */
function lfLogFields(goal) {
  const g = lfNowGoal(goal),
    unit = g.unit || (g.area === "finance" ? "€" : "sessions");
  const v = g.balance || g.kind === "limit" ? "" : String(lfStepOf(g));
  return `<div class="lfTwo"><label>${g.balance ? "New balance" : "Amount"} (${esc(unit)})<input id="lfV" inputmode="decimal" autocomplete="off" value="${esc(v)}" autofocus></label>
<label>Day<input type="date" id="lfD" value="${lfToday()}"></label></div><label>Note<input id="lfN" autocomplete="off" maxlength="200" placeholder="optional"></label><p class="lfErr" id="lfE" role="alert"></p>
<div class="lfPopA"><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-enter data-once data-lf="log" data-id="${esc(goal.id)}">Save</button></div>`;
}
const lfLogGoals = () => lfGoals().filter((g) => g.kind !== "steps" && lfManual(g) && !(g.from > lfToday()));
function lfLogPop(anchor, goal) {
  const pop = lfPop(
    anchor,
    `<h4>${esc(goal.name)}</h4><div id="lfLogF">${lfLogFields(goal)}</div>`,
    "Log " + goal.name,
  );
  $("lfV")?.select();
  return pop;
}
LF_ACT.logPop = (b) => {
  lfLogPop(b, lfGoal(b.dataset.id));
};
LF_ACT.checkin = (b) => {
  const list = lfLogGoals();
  if (!list.length) return toast("All your goals count by themselves.");
  const opts = list.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
  lfPop(
    b,
    `<h4>Check in</h4><label>Goal<select id="lfG" data-lfc="logGoal" autofocus>${opts}</select></label><div id="lfLogF">${lfLogFields(list[0])}</div>`,
    "Check in",
  );
};
LF_ACT.logGoal = (field) => {
  $("lfLogF").innerHTML = lfLogFields(lfGoal(field.value));
};
/* "1.050,50", "1,050.50", "1,5", "6.500" (thousands), "2 h" and "€20" → number; NaN when it is none ("1h30") */
function lfTyped(text) {
  let t = String(text).replace(/[€\s]/g, "").replace(/h$/i, "");
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(",", ".");
  return t && /^-?\d+(\.\d+)?$/.test(t) ? +t : NaN;
}
/* what is wrong with an amount and a day typed for the goal; "" = nothing. Days outside the goal would not count */
function lfEntryWrong(stored, v, d) {
  const goal = lfFill(stored, lfToday());
  if (!Number.isFinite(v)) return "Enter a number.";
  if (!d) return "Enter a day like 7.1.";
  if (d > lfToday()) return "This day is still to come.";
  return lfInGoal(goal, d) ? "" : `The goal runs from ${lfDM(goal.from)} to ${lfDM(goal.to)}`;
}
LF_ACT.log = async (b) => {
  const goal = lfGoal(b.dataset.id),
    v = lfTyped($("lfV").value),
    d = $("lfD").value,
    wrong = lfEntryWrong(goal, v, d);
  $("lfE").textContent = wrong;
  if (!wrong && (await lfLog(goal.id, { d, v, note: $("lfN").value.trim() || undefined }))) lfPopClose();
};

/* ---------- panel: goals ---------- */
/* what the row and the head of the panel say already is not said again: "standard" is the rule, a goal that waits has its
   whole target in the line under the name, and only a gentler start is worth a figure */
const lfRowRule = (goal, s) => lfRule(goal, s).replace(/, standard$/, "");
function lfRowFigures(goal, s) {
  const g = lfNowGoal(goal);
  if (s.state !== "waiting") {
    const all = lfFigures(goal, s);
    /* the unit stands in the rule under the name */
    return lfRhythm(g) && all[0].endsWith(" this week") ? [`${lfNum(s.week.done || 0)} of ${lfNum(s.week.target)}${g.unit === "h" ? " h" : ""} this week`, all[1]] : all;
  }
  if (!lfRhythm(g)) return g.kind === "total" && (g.balance || g.start) ? ["", "from " + lfQty(g, lfN(g.start))] : g.kind === "steps" ? lfFigures(goal, s) : ["", ""];
  const first = lfWeekTarget(g, lfWeekStart(lfAdd(g.from || lfToday(), 6)), lfModes()).target,
    level = lfRamping(g, lfToday()) ? "min" : g.level || "std";
  return ["", first < lfAmount(g, level) ? "starts with " + lfQty(g, first) : ""];
}
function lfGoalRow(goal, i, list) {
  const s = lfStatsOf(goal.id),
    [main, sub] = lfRowFigures(goal, s),
    first = !i || list[i - 1].area !== goal.area,
    name = goal.name || "Goal";
  return `<tr class="${first ? "first" : ""}" tabindex="0" data-lf="openGoal" data-id="${esc(goal.id)}"><td class="lfTa">${first ? lfAreaTag(goal.area) : ""}</td><td class="lfTn"><b title="${esc(name)}">${esc(name)}</b><small>${esc(lfRowRule(goal, s))}</small></td><td class="lfTp">${lfBarHtml(goal, s)}</td><td class="lfTf"${main ? ` title="${esc(main + (sub ? ", " + sub : ""))}"` : ""}>${main ? `<b>${esc(main)}</b>` : ""}${sub ? `<small>${esc(sub)}</small>` : ""}</td><td class="lfTs">${lfStateHtml(goal, s)}</td><td class="lfTq">${lfQuickHtml(goal, s)}</td></tr>`;
}
const lfNeedsYou = (goal, s) => s.state === "nodata" || /^s(Bad|Warn)$/.test(lfStandOf(goal, s)[0]);
function lfGoalsPanel(goals) {
  const off = goals.filter((g) => lfNeedsYou(g, lfStatsOf(g.id))).length,
    waiting = goals.every((g) => lfStatsOf(g.id).state === "waiting"),
    /* one start for all stands here once instead of in every row */
    starts = waiting ? [...new Set(goals.map((g) => g.from || lfYear() + "-01-01"))] : [];
  const sub = `${goals.length} ${waiting ? "ready" : "active"}${waiting ? (starts.length === 1 ? `, ${goals.length > 1 ? "all start" : "starts"} on ${lfDM(starts[0])}` : "") : off ? `, ${off} ${off === 1 ? "needs" : "need"} a decision` : ", all on track"}`;
  const key = waiting ? "" : `<span class="lfKey"><i></i>should be here</span>`;
  const body = goals.length
    ? `<table class="lfT${starts.length === 1 ? " soon" : ""}" style="--n:${goals.length}"><colgroup><col class="a"><col class="n"><col class="p"><col class="f"><col class="s"><col class="q"></colgroup><tbody>${goals.map(lfGoalRow).join("")}</tbody></table>`
    : `<div class="lfNone"><p>No goals for ${lfYear()} yet.</p><button type="button" class="tb pri" data-lf="newGoal">Add a goal</button></div>`;
  const add = goals.length ? `<button type="button" class="tb" data-lf="newGoal">+ Add goal</button>` : "";
  return lfPanel("lfGoalsP", {
    title: "Goals",
    sub: goals.length ? sub : "",
    actions: key + add,
    body,
    flush: true,
    cls: "lfGrow",
  });
}
LF_ACT.openGoal = (b) => lfGo("goals", b.dataset.id);

/* ---------- panel: insights ---------- */
/* before the start: how long until then, and whether the week has room for it */
function lfStartCards(goals) {
  const plan = lfPlan(),
    from = goals.map((g) => g.from || lfYear() + "-01-01").sort()[0];
  const cards = [
    lfCard({
      title: `${lfYear()} starts ${lfInDays(from)}`,
      text: `${lfCount(goals.length, "goals")} ready. Until then you can change them freely.`,
      action: { lf: "view", label: "Look through goals", data: { view: "goals" } },
    }),
  ];
  if (!plan?.capacity) return cards.join("");
  const c = lfCapacity(goals, plan.capacity);
  cards.push(
    lfCard({
      title: c.over ? "More planned than the week holds" : "The week has room for it",
      text: `Your goals take ${lfNum(c.goalsH)} h a week, ${lfNum(c.free)} h are free.`,
      bad: c.over,
      action: lfHasView("sim") ? { lf: "view", label: "Check the balance", data: { view: "sim" } } : null,
    }),
  );
  return cards.join("");
}
/* used until life-insights.js fills the slot: the goals that are off, worst first */
function lfPlainCards(goals) {
  if (goals.length && goals.every((g) => lfStatsOf(g.id).state === "waiting")) return lfStartCards(goals);
  const rank = { sBad: 0, sWarn: 1 },
    of = (g) => lfStandOf(g, lfStatsOf(g.id));
  return goals
    .filter((g) => lfNeedsYou(g, lfStatsOf(g.id)))
    .sort((a, b) => (rank[of(a)[0]] ?? 2) - (rank[of(b)[0]] ?? 2))
    .slice(0, 3)
    .map((g) => {
      const s = lfStatsOf(g.id),
        none = s.state === "nodata",
        now = lfNowGoal(g);
      const text = none
        ? "Log the first one, or adjust the goal."
        : now.kind === "limit"
          ? lfFigures(g, s).join(", ") + "."
          : lfRhythm(now)
            ? lfFigures(g, s)[0] + "."
            : lfWarningWhy(now, s, lfToday());
      return lfCard({
        title: none ? `${g.name}: no entries yet` : `${g.name}: ${of(g)[1].toLowerCase()}`,
        text,
        area: g.area,
        bad: of(g)[0] === "sBad",
        action: { lf: "openGoal", label: "Open goal", data: { id: g.id } },
      });
    })
    .join("");
}
function lfInsightsPanel(goals) {
  const cards = LF_SLOTS.insights ? LF_SLOTS.insights() : lfPlainCards(goals),
    n = LF_SLOTS.insightCount?.() || 0;
  const all = `<button type="button" class="tb" data-lf="insAll">All insights${n > 3 ? ` (${n})` : ""}</button>`;
  const quiet = goals.length
    ? "Nothing to decide. Your goals are on track."
    : "Suggestions appear here once you have goals.";
  return lfPanel("lfInsP", {
    cls: "lfStrip",
    title: "To decide",
    actions: all,
    body: `<div class="lfInsG">${cards || `<p class="lfQuiet">${quiet}</p>`}</div>`,
  });
}

/* ---------- panel: this week ---------- */
/* the running week, or the first full one while nothing has started */
function lfBoardWeek(goals) {
  const now = lfWeekStart(lfToday()),
    end = lfAdd(now, 6);
  if (goals.some((g) => !(g.from > end))) return now;
  const from = goals.map((g) => g.from).sort()[0];
  return from ? lfWeekStart(lfAdd(from, 6)) : now;
}
function lfBoardCell(goal, d, { entries, sessions }) {
  const g = lfNowGoal(goal),
    mine = entries.filter((e) => e.d === d && e.v > 0),
    own = sessions.filter((x) => lfYmd(x.s) === d),
    today = lfToday();
  const data = `data-id="${esc(goal.id)}" data-d="${d}"`,
    day = lfDayText(d),
    attr = (text) => `data-tip="${esc(text)}" aria-label="${esc(goal.name + ", " + text)}"`;
  if (mine.length) {
    const sum = lfTotalV(mine);
    const text = `${day}: ${lfQty(g, sum)}`,
      word = g.unit === "h" ? lfNum(sum) : sum > 1 ? lfNum(sum) : "";
    return `<button type="button" class="cDone${word ? " num" : ""}" data-lf="dayDone" ${data} ${attr(text)}>${word}</button>`;
  }
  const plan = own.find((x) => x.state === "planned");
  if (plan && plan.e > Date.now())
    return `<span class="cPlan" role="img" ${attr(`${day}: planned ${hmMs(plan.s)}–${hmMs(plan.e)}`)}></span>`;
  if (plan)
    return `<button type="button" class="cAsk" data-lf="dayAsk" data-ev="${esc(plan.id)}" ${attr(`${day}: planned ${hmMs(plan.s)}. Did it happen?`)}>?</button>`;
  if (d > today || !lfManual(g) || !lfInGoal(g, d)) return `<span class="cOff"></span>`;
  const missed = own.some((x) => x.state === "missed");
  return `<button type="button" class="cOpen${missed ? " cMiss" : ""}" data-lf="day" ${data} ${attr(`${day}: ${missed ? "did not happen" : "no entry"}. Click to log`)}></button>`;
}
function lfBoardRow(goal, week, sessions) {
  const g = lfNowGoal(goal),
    end = lfAdd(week, 6);
  const entries = lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => e.d >= week && e.d <= end),
    t = lfWeekTarget(goal, week, lfModes()),
    done = lfTotalV(entries);
  const mine = sessions.filter((x) => x.g === goal.id),
    cells = [0, 1, 2, 3, 4, 5, 6].map((i) => lfAdd(week, i));
  const sum = t.paused ? "paused" : `${lfNum(done)}/${lfNum(t.target)}${g.unit === "h" ? " h" : ""}`;
  return `<div class="lfBr"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(goal.id)}" title="${esc(goal.name)}">${esc(goal.name)}</button>${cells
    .map(
      (d) =>
        `<span class="c${d === lfToday() ? " td" : ""}">${lfBoardCell(goal, d, { entries, sessions: mine })}</span>`,
    )
    .join("")}<b class="${!t.paused && done >= t.target ? "hit" : ""}">${sum}</b></div>`;
}
/* the next dated steps of all goals, the overdue ones first */
function lfDueSteps(goals) {
  const list = goals
    .filter((g) => g.kind === "steps")
    .flatMap((g) =>
      lfOpenSteps(g)
        .filter((x) => x.due)
        .map((x) => ({ g, x })),
    )
    .sort((a, b) => a.x.due.localeCompare(b.x.due))
    .slice(0, 3);
  if (!list.length) return "";
  const row = ({ g, x }) =>
    `<li><button type="button" class="lfCk" data-once data-lf="step" data-id="${esc(g.id)}" data-step="${esc(x.id)}" aria-label="${esc(x.t || "Step")}: done"></button><button type="button" class="nm" data-lf="openGoal" data-id="${esc(g.id)}" title="${esc(g.name)}">${esc(x.t || "Step")}</button><small class="${x.due < lfToday() ? "red" : ""}">${lfDayText(x.due)}, ${lfInDays(x.due)}</small></li>`;
  return `<h5 aria-level="3">Next steps</h5><ul class="lfNs">${list.map(row).join("")}</ul>`;
}
function lfBoardFoot(sessions, more = "") {
  const next = sessions.find((x) => x.state === "planned" && x.s > Date.now()),
    goal = next && lfGoal(next.g);
  const text = goal
    ? `Next: <b>${esc(goal.name)}</b>, ${lfDayText(lfYmd(next.s))} ${hmMs(next.s)}–${hmMs(next.e)}`
    : "No session planned in the calendar";
  return `<span class="lfNext">${text}</span>${more}`;
}
function lfWeekPanel(goals) {
  const routines = goals.filter(lfRhythm),
    week = lfBoardWeek(routines),
    end = lfAdd(week, 6),
    running = week === lfWeekStart(lfToday());
  const rows = routines.filter((g) => !(g.from > end) && !(g.to && g.to < week)),
    sessions = lfSessions();
  const head = [0, 1, 2, 3, 4, 5, 6]
    .map((i) => lfAdd(week, i))
    .map(
      (d) =>
        `<span class="c${d === lfToday() ? " td" : ""}">${LF_WEEKDAYS[lfParse(d).getDay()][0]}<small>${lfParse(d).getDate()}</small></span>`,
    )
    .join("");
  const body = rows.length
    ? `<div class="lfBd"><div class="lfBr hd"><span class="nm"></span>${head}<b></b></div>${rows.map((g) => lfBoardRow(g, week, sessions)).join("")}</div>${lfDueSteps(goals)}`
    : lfDueSteps(goals) || `<p class="lfQuiet">Goals you do every week show up here, day by day.</p>`;
  return lfPanel("lfWeekP", {
    title: running ? "This week" : "First full week",
    sub: `${lfParse(week).getDate()}.${lfParse(week).getMonth() + 1}.–${lfParse(end).getDate()}.${lfParse(end).getMonth() + 1}.`,
    body,
    foot: rows.length
      ? lfBoardFoot(
          sessions,
          rows.some((g) => lfRamping(lfNowGoal(g), week) && lfWeekTarget(g, week, lfModes()).target < lfAmount(lfNowGoal(g), lfNowGoal(g).level || "std"))
            ? `<small class="lfRampN">The first four weeks start below your standard target.</small>`
            : "",
        )
      : "",
    cls: "lfGrow",
  });
}
LF_ACT.day = (b) => lfLog(b.dataset.id, { d: b.dataset.d, v: lfStepOf(lfNowGoal(lfGoal(b.dataset.id))) });
LF_ACT.dayDone = (b) => {
  const goal = lfGoal(b.dataset.id),
    d = b.dataset.d,
    list = lfEntries(goal).filter((e) => e.d === d);
  const row = (e) =>
    `<li><span>${esc(lfQtyTyped(goal, e.v))}${e.note ? `<small>${esc(e.note)}</small>` : ""}</span>${
      ["manual", "block", "import"].includes(e.src)
        ? `<button type="button" class="tb" data-lf="dropEntry" data-id="${esc(goal.id)}" data-entry="${esc(e.id)}">Remove</button>`
        : `<small>${esc(LF_SOURCE_TEXT[{ time: "time", task: "tasks", meals: "meals" }[e.src]] || "")}</small>`
    }</li>`;
  const more = lfManual(goal)
    ? `<div class="lfPopA"><button type="button" class="tb" data-lf="dayMore" data-id="${esc(goal.id)}" data-d="${d}">+ Add another</button></div>`
    : "";
  lfPop(
    b,
    `<h4>${esc(goal.name)}, ${lfDayText(d)}</h4><ul class="lfPl">${list.map(row).join("")}</ul>${more}`,
    goal.name,
  );
};
LF_ACT.dayMore = async (b) => {
  if (await LF_ACT.day(b)) lfPopClose();
};
LF_ACT.dropEntry = async (b) => {
  const goal = lfGoal(b.dataset.id),
    e = lfEntries(goal).find((x) => x.id === b.dataset.entry);
  if (!e) return;
  if (lfDid(await lfRemoveEntry(goal.id, e.id), `${goal.name}: entry of ${lfDayText(e.d)} removed`)) lfPopClose();
};
LF_ACT.dayAsk = (b) => {
  const x = lfSessions().find((y) => y.id === b.dataset.ev),
    goal = x && lfGoal(x.g);
  if (!goal) return;
  const btn = (yes, text) =>
    `<button type="button" class="tb${yes ? " pri" : ""}" data-once data-lf="happened" data-ev="${esc(x.id)}" data-yes="${yes ? 1 : 0}">${text}</button>`;
  lfPop(
    b,
    `<h4>${esc(goal.name)}</h4><p class="lfAskT">Planned ${lfDayText(lfYmd(x.s))} ${hmMs(x.s)}–${hmMs(x.e)}. Did it happen?</p><div class="lfPopA">${btn(false, "No")}${btn(true, "Yes, it did")}</div>`,
    goal.name,
  );
};
LF_ACT.happened = async (b) => {
  const yes = b.dataset.yes === "1",
    x = lfSessions().find((y) => y.id === b.dataset.ev);
  const r = await lfConfirmSession(b.dataset.ev, yes);
  if (lfDid(r, `${lfGoal(x.g)?.name || "Session"}: ${yes ? "done" : "marked as not done"}`)) lfPopClose();
};

/* ---------- panel: time this week ---------- */
/* minutes of the spans inside a..b, overlaps counted once */
function lfUnion(spans, a, b) {
  let sum = 0,
    until = a;
  for (const [s, e] of spans.sort((x, y) => x[0] - y[0])) {
    const from = Math.max(s, until),
      to = Math.min(e, b);
    if (to > from) {
      sum += to - from;
      until = to;
    }
  }
  return sum / 6e4;
}
/* planned and worked minutes of a calendar this week; the goals' own sessions have their own line */
function lfCatTime(cat, a, b, own) {
  const spans = allEvents(false)
    .filter((x) => x.cat === cat && !x.allDay && !own.has(x.ev.id) && x.ev.transparency !== "transparent")
    .map((x) => [+x.s, +x.end]);
  const worked = [...tlMap.values()].filter(
    (e) => e.startMs >= a && e.startMs < b && (items.get(e.taskId)?.cat || e.cat) === cat,
  );
  return { plan: lfCalReady() ? lfUnion(spans, a, b) : null, done: tlSum(worked) };
}
function lfGoalTime(goals, sessions, a, b) {
  const from = lfYmd(a),
    to = lfYmd(b - 1);
  const list = goals.filter((g) => lfRhythm(g) && g.source?.type !== "time"),
    ids = new Set(list.map((g) => g.id));
  const done = list.map((g) => {
    const v = lfTotalV(lfOwn(lfFill(g, lfToday()), lfEntries(g)).filter((e) => e.d >= from && e.d <= to));
    return g.unit === "h" ? v * 60 : v * lfN(lfNowGoal(g).minutes);
  });
  const plan = sessions.filter((x) => ids.has(x.g) && x.s >= a && x.s < b && x.state !== "missed");
  return {
    plan: lfUnion(
      plan.map((x) => [x.s, x.e]),
      a,
      b,
    ),
    done: lfSum(done),
  };
}
function lfTimePanel(goals) {
  const week = lfWeekStart(lfToday()),
    a = +lfParse(week),
    b = +lfParse(lfAdd(week, 7)),
    sessions = lfSessions();
  const own = new Set(sessions.map((x) => x.id));
  const rows = [
    ["Uni", "var(--uni)", lfCatTime("Uni", a, b, own)],
    ["Tutoring", "var(--tut)", lfCatTime("Tutoring", a, b, own)],
    ["Goals", "var(--pri)", lfGoalTime(goals, sessions, a, b)],
  ];
  const max = Math.max(60, ...rows.flatMap(([, , t]) => [t.plan || 0, t.done]));
  const row = ([name, color, t]) => {
    const plan = t.plan == null ? "–" : tlFmt(t.plan);
    const tip = `${name}: ${tlFmt(t.done)} done, ${t.plan == null ? "calendar not available" : plan + " planned for the whole week"}`;
    return `<div class="lfTm" style="--c:${color}" data-tip="${esc(tip)}"><span>${name}</span><span class="lfTb"><i class="pl" style="width:${lfPct((t.plan || 0) / max)}%"></i><i style="width:${lfPct(t.done / max)}%"></i></span><b>${tlFmt(t.done)}</b><small>of ${plan}</small></div>`;
  };
  return lfPanel("lfTimeP", {
    title: "Time this week",
    sub: "done of planned, in hours",
    body: rows.map(row).join(""),
  });
}

/* ---------- panel: consistency ---------- */
let lfHeatGoal = "";
const LF_HEAT = { x: 34, y: 17, w: 13.7, h: 13.7, c: 11 };
function lfHeatCell(d, hit, state, from) {
  const [, m, day] = d.split("-").map(Number),
    x = LF_HEAT.x + (day - 1) * LF_HEAT.w,
    y = LF_HEAT.y + (m - from) * LF_HEAT.h,
    c = LF_HEAT.c;
  if (state === "off")
    return `<rect class="off" x="${lfRound(x + c / 2 - 1.2)}" y="${lfRound(y + c / 2 - 1.2)}" width="2.4" height="2.4" rx="1.2"/>`;
  const text = `${lfDayText(d)}: ${hit ? hit.text : "no entry"}`,
    in_ = hit ? 0 : 0.5;
  return `<rect class="${hit ? "l" + hit.level : "no"}${d === lfToday() ? " td" : ""}" x="${lfRound(x + in_)}" y="${lfRound(y + in_)}" width="${c - 2 * in_}" height="${c - 2 * in_}" rx="2.5" data-tip="${esc(text)}"/>`;
}
/* one row per month, one column per day: cells large enough to point at */
function lfHeatSvg(goals, year) {
  const today = lfToday(),
    byGoal = new Map(goals.map((g) => [g.id, lfOwn(lfFill(g, today), lfEntries(g))])),
    heat = lfHeat(byGoal, goals, year);
  const first = goals.map((g) => g.from || year + "-01-01").sort()[0] || year + "-01-01";
  let cells = "",
    known = 0;
  const until = String(year) === today.slice(0, 4) ? lfYmd(new Date(year, +today.slice(5, 7), 0)) : year + "-12-31";
  /* the months before the first goal and the ones to come would only be empty rows */
  const from = Math.min(+first.slice(5, 7), ...[...heat.keys()].map((d) => +d.slice(5, 7))),
    last = String(year) === today.slice(0, 4) ? +today.slice(5, 7) : 12,
    rows = Math.max(1, last - from + 1);
  for (let d = `${year}-${String(from).padStart(2, "0")}-01`; d <= until; d = lfAdd(d, 1)) {
    const h = heat.get(d),
      off = d > today || (d < first && !h);
    if (!off) known++;
    const names = h && goals.filter((g) => byGoal.get(g.id).some((e) => e.d === d && e.v > 0)).map((g) => g.name);
    cells += lfHeatCell(d, h && { level: goals.length === 1 ? 3 : h.level, text: names.join(", ") }, off ? "off" : "", from);
  }
  const months = MON.slice(from - 1, from - 1 + rows).map((m, i) => `<text x="0" y="${lfRound(LF_HEAT.y + i * LF_HEAT.h + 9)}">${m}</text>`).join(""),
    marks = [1, 5, 10, 15, 20, 25, 30]
      .map((n) => `<text class="d" x="${lfRound(LF_HEAT.x + (n - 1) * LF_HEAT.w + LF_HEAT.c / 2)}" y="9">${n}</text>`)
      .join("");
  const w = LF_HEAT.x + 31 * LF_HEAT.w - 2,
    h = LF_HEAT.y + rows * LF_HEAT.h - 2;
  const active = [...heat.keys()].filter((d) => d <= today).length;
  return {
    active,
    known,
    svg: `<svg class="lfHeat" viewBox="0 0 ${lfRound(w)} ${lfRound(h)}" role="img" aria-label="Days with an entry in ${year}: ${active} of ${known}">${marks}${months}${cells}</svg>`,
  };
}
function lfHeatPanel(goals) {
  const all = goals.filter((g) => g.kind !== "limit" && g.kind !== "steps");
  if (!all.some((g) => g.id === lfHeatGoal)) lfHeatGoal = "";
  const shown = lfHeatGoal ? all.filter((g) => g.id === lfHeatGoal) : all,
    { active, known, svg } = lfHeatSvg(shown, lfYear());
  /* nothing to look back on yet: no page of empty dots */
  if (!known || !all.some((g) => lfEntries(g).length)) return "";
  const opts = all
    .map((g) => `<option value="${esc(g.id)}"${g.id === lfHeatGoal ? " selected" : ""}>${esc(g.name)}</option>`)
    .join("");
  const pick = `<select class="lfSel" id="lfHeatG" data-lfc="heat" aria-label="Goal shown"><option value="">All goals</option>${opts}</select>`;
  const steps = lfHeatGoal
    ? `<i class="l3"></i>entry`
    : `<i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>1 to 4 goals`;
  return lfPanel("lfHeatP", {
    title: "Consistency",
    sub: known ? `${active} of ${known} days` : "",
    actions: pick,
    body:
      svg +
      `<div class="lfHk"><span><i class="no"></i>no entry</span><span>${steps}</span><span><i class="off"></i>${known ? "still to come" : "starts " + lfDM(shown.map((g) => g.from || "").sort()[0] || lfYear() + "-01-01")}</span></div>`,
  });
}
LF_ACT.heat = (field) => {
  lfHeatGoal = field.value;
  lfDraw();
};

/* ---------- the view ---------- */
LF_ACT.wizard = () => (LF_SLOTS.wizard ? LF_SLOTS.wizard() : lfGoalForm(null));
function lfWelcomeHtml(year) {
  return `<section class="pn lfWel"><div><h3>Plan ${year}</h3><p>Turn what you want from the year into a few goals, see each week what is due, and know early when something needs a change.</p>
<ul><li><b>Answer a few questions</b><span>One per screen, mostly clicks. About three minutes.</span></li><li><b>See whether it fits</b><span>Your goals are weighed against sleep, work and study.</span></li><li><b>Start on ${lfDM(year + "-01-01")}</b><span>Until then everything can still be changed.</span></li></ul>
<div class="lfWelA"><button type="button" class="tb pri" data-lf="wizard">Start the questions</button><button type="button" class="tb" data-lf="newGoal">Add a goal yourself</button></div></div></section>`;
}
function lfDashHtml() {
  const goals = lfGoals();
  if (!goals.length && !lfPlan()) return lfWelcomeHtml(lfYear());
  return `<div class="lfDash"><div class="lfCol">${lfInsightsPanel(goals)}${lfGoalsPanel(goals)}</div><div class="lfCol side" data-keep="side">${lfWeekPanel(goals)}${lfTimePanel(goals)}${lfHeatPanel(goals)}</div></div>`;
}
lfAddView({ id: "dash", label: "Overview", order: 10, render: (el) => lfHtml(el, lfDashHtml()) });
