/* ---- Life view "What if": one goal under other assumptions, and all goals against the hours of a week ----
   Nothing here is stored before "Apply". lfGo("sim", goalId) opens it with that goal.
     lfWi      the scenario of the chosen goal: {id, amount, target, to, level}; only what was moved is set
     lfWiLv    goal id → level tried in the weekly capacity */
let lfWi = { id: "" },
  lfWiLv = {},
  lfWiFrom = "today",
  lfWiShown = "";
const LF_WI_MONTH = 365.25 / 84; /* weeks in a month */

/* ---------- the scenario ---------- */
const lfWiGoals = () => lfGoals().filter((g) => !(g.to < lfToday()));
function lfWiGoal() {
  const all = lfWiGoals(),
    wanted = lfArg("sim");
  if (wanted) {
    lfArgs.delete("sim");
    if (wanted !== lfWi.id) lfWi = { id: wanted };
  }
  const first = all.find((g) => lfNowGoal(g).kind === "total") || all[0];
  if (!all.some((g) => g.id === lfWi.id)) lfWi = { id: first?.id || "" };
  return all.find((g) => g.id === lfWi.id) || null;
}
const lfWiTouched = () => ["amount", "target", "to", "level"].some((k) => lfWi[k] != null);
/* totals with a small weekly rate read better per month */
const lfWiPer = (g) => (g.kind === "total" ? "month" : "week");
const lfWiSteady = (c, n) => (c.per === "week" && lfWhole(c.g) && c.g.unit !== "€" ? lfSteadyWords(n) : "");
/* everything the panels show, for the goal as it is and for the scenario */
function lfWiCalc(goal) {
  const g = lfFill(lfNowGoal(goal), lfToday()),
    entries = lfEntries(goal),
    stats = lfStatsOf(goal.id),
    per = lfWiPer(g),
    weekly = (n) => (per === "month" ? (n * 12 * 7) / 365.25 : n);
  const base = lfSimulate(goal, entries, Date.now(), lfModes());
  const opts = {};
  if (lfWi.to) opts.to = lfWi.to;
  if (g.kind === "total" && lfWi.target != null) opts.target = lfWi.target;
  if (lfRhythm(g) && lfWi.level) opts.level = lfWi.level;
  const plain = lfSimulate(goal, entries, Date.now(), lfModes(), opts);
  const need = per === "month" ? (plain.needMonth ?? plain.need * LF_WI_MONTH) : plain.need;
  const own = stats.early ? null : per === "month" ? stats.pace * LF_WI_MONTH : stats.pace;
  /* what the plan asks for: shown as long as there is no pace of one's own, and for another level */
  const asked = lfRhythm(g) ? lfAmount(g, opts.level || g.level) : need;
  const start = lfWi.level ? asked : (own ?? asked),
    amount = lfWi.amount ?? start;
  /* nothing moved and a pace of one's own: exactly the forecast of the goal's page */
  const free = lfWi.amount == null && !(stats.early || lfWi.level);
  /* the plan's own rate is taken unrounded and without the detour over an average month */
  const asPlanned = lfWi.amount == null && own == null && g.kind === "total";
  const rate = asPlanned ? plain.need : weekly(amount);
  const sim = free ? plain : lfSimulate(goal, entries, Date.now(), lfModes(), { ...opts, perWeek: rate });
  const target = lfWi.target ?? (g.kind === "total" ? stats.target : lfRound(sim.forecast - sim.surplus));
  /* rounding must not put the day the target is reached behind the end of the plan */
  if (asPlanned) sim.finish = lfWi.to || g.to;
  return { goal, g, stats, base, sim, per, need, own, amount, target, to: lfWi.to || g.to };
}
/* the goal as "Apply" would store it, without a date: the fields that change */
function lfWiChanges(c) {
  const { g } = c,
    out = {};
  if (lfWi.to && lfWi.to !== g.to) out.to = lfWi.to;
  if (lfWi.target != null && lfWi.target !== g.target) out.target = lfWi.target;
  if (!lfRhythm(g)) {
    if (g.kind === "total" && lfWi.amount != null)
      out.catchUp = { per: c.per, n: lfRound(lfWi.amount, 1), at: lfToday() };
    return out;
  }
  const n = lfWi.amount,
    level = lfWi.level || g.level || "std";
  if (n == null || n === lfAmount(g, level)) {
    if (level !== (g.level || "std")) out.level = level;
  } else if (n > 0) {
    /* another amount becomes the standard; minimum and stretch give way when they have to */
    Object.assign(out, { std: n, level: "std" });
    if (g.min > n) out.min = n;
    if (g.stretch > 0 && g.stretch < n) out.stretch = n;
  }
  return out;
}

/* ---------- in words ---------- */
const lfWiQty = (g, n) => lfQty(g, lfWhole(g) ? Math.round(n) : n);
const lfWiRate = (c, n) => `${lfQty(c.g, c.g.unit === "€" ? n : lfRound(n, 1))} a ${c.per}`;
const lfWiSame = (c) => Math.abs(c.sim.surplus) < (lfWhole(c.g) ? 0.5 : 1);
function lfWiSentence(c) {
  const { g, sim, stats, target } = c;
  if (stats.state === "done" && !lfWiTouched()) return `You have reached ${lfWiQty(g, stats.target)} already.`;
  const gap = lfWiQty(g, Math.abs(sim.surplus)),
    same = lfWiSame(c);
  const where = same ? "right on the target" : `${gap} ${sim.surplus > 0 ? "above" : "below"} the target`;
  const need = stats.value >= target ? "" : `; needed: ${lfWiRate(c, c.need)}`;
  return `Projected ${lfWiQty(g, sim.forecast)} by ${lfDM(c.to)}, ${where}${need}.`;
}
function lfWiBasis(c) {
  const { stats } = c;
  const early =
    stats.state === "waiting"
      ? `Starts ${lfDM(c.g.from)}, so there is no pace of your own yet.`
      : "There are too few entries for a pace of your own yet.";
  if (c.own == null)
    return `${early} ${lfWi.amount == null ? "Shown: you do exactly what the plan needs" : "Shown: the amount you set"}, ${lfWiRate(c, c.amount)}.`;
  if (lfWi.amount == null && !lfWi.level) {
    const words = lfWiSteady(c, c.own);
    return `At the pace of your last weeks, ${lfWiRate(c, c.own)}${words ? `: ${words}` : ""}.`;
  }
  return `With ${lfWiRate(c, c.amount)}. Your pace now is ${lfWiRate(c, c.own)}.`;
}
function lfWiKpis(c) {
  const { g, sim, base, stats } = c,
    known = base.forecast != null;
  const now = (text) => (known ? "at your pace: " + text : "no pace of your own yet");
  const same = lfWiSame(c),
    diff = (n) => (same ? "On it" : `${g.unit === "€" ? lfWiQty(g, Math.abs(n)) : lfNum(Math.abs(lfWhole(g) ? Math.round(n) : n))} ${n > 0 ? "above" : "below"}`);
  const cell = (name, v, sub, cls) => lfKpi(name, v, sub, cls);
  const off = sim.surplus < 0 && !same ? (sim.forecast < c.target * 0.9 ? "kBad" : "kWarn") : "";
  const total = g.kind === "total";
  return `<div class="kpis lfKp" style="--n:${total ? 4 : 3}">${cell("Projected", lfWiQty(g, sim.forecast), now(lfWiQty(g, base.forecast)), off)}${cell("Against the target", diff(sim.surplus), `the target of ${lfWiQty(g, c.target)}`)}${cell(`Needed a ${c.per}`, stats.value >= c.target ? "–" : lfQty(g, c.g.unit === "€" ? c.need : lfRound(c.need, 1)), `until ${lfDM(c.to)}`)}${total ? cell("Target reached", sim.finish ? lfDM(sim.finish) : "–", base.finish ? now(lfDM(base.finish)) : known ? "not at your pace" : "no pace of your own yet") : ""}</div>`;
}

/* ---------- chart ---------- */
function lfWiChart(c) {
  const { goal, g, sim, base } = c,
    today = lfToday(),
    start = g.kind === "total" ? lfN(g.start) : 0,
    to = c.to > g.to ? c.to : g.to;
  let sum = start;
  const own = lfOwn(lfFill(goal, today), lfEntries(goal)).filter((e) => e.d <= today),
    value = today < g.from ? [] : [{ d: g.from, v: start }];
  for (const e of own) value.push({ d: e.d, v: (sum = lfRound(sum + e.v)) });
  if (value.length) value.push({ d: today < g.to ? today : g.to, v: sum });
  const from = { d: today < g.from ? g.from : today, v: sum };
  const line = (x) => {
    const later = x.points.filter((p) => p.d > today && p.value != null).map((p) => ({ d: p.d, v: p.value }));
    return later.length ? [from, ...later] : [];
  };
  const moved = lfWiTouched() || base.forecast == null;
  const money = g.unit === "€" || (!g.unit && g.area === "finance");
  return lfLines("sim", {
    ...{ from: g.from, to, today, value, ahead: line(sim), pace: moved ? line(base) : [] },
    name: moved ? "scenario" : "at your pace",
    plan: [{ d: g.from, v: start }, ...base.points.map((p) => ({ d: p.d, v: p.plan }))],
    fmt: (n) => (money ? lfQty(g, n) : lfNum(lfWhole(g) ? Math.round(n) : n)),
    whole: lfWhole(g),
    label: `${goal.name}: ${lfWiSentence(c)}`,
  });
}

/* ---------- controls ---------- */
/* a round highest value for a slider that shows n */
function lfWiTop(n, whole) {
  const mag = 10 ** Math.floor(Math.log10(Math.max(n, 1e-6)));
  const top = [1, 1.5, 2, 3, 4, 5, 7.5, 10].map((x) => x * mag).find((x) => x >= n) || n;
  return whole ? Math.max(4, Math.ceil(top)) : lfRound(top);
}
function lfWiSlide(k, label, v, { by, top, unit, sub }) {
  return `<div class="lfwiC"><div><span>${esc(label)}</span>${lfStepField(k, v, { by, label, act: "wiSet" })}</div><input type="range" data-wi="${k}" min="0" max="${lfRound(Math.max(top, v))}" step="${by}" value="${lfRound(v, 2)}" aria-label="${esc(label)}, slider"><small>${esc(unit)}${sub ? `<span data-wis="${k}">${esc(sub)}</span>` : ""}</small></div>`;
}
/* months between the end now and the end tried */
const lfWiShift = (d, n) => {
  const x = lfParse(d),
    last = new Date(x.getFullYear(), x.getMonth() + n + 1, 0),
    atEnd = lfParse(lfAdd(d, 1)).getDate() === 1;
  return lfYmd(atEnd ? last : new Date(x.getFullYear(), x.getMonth() + n, Math.min(x.getDate(), last.getDate())));
};
function lfWiEnd(c) {
  const btn = (n, t) =>
    `<button type="button" class="tb" data-lf="wiEnd" data-by="${n}" aria-label="${t} ${n < 0 ? "earlier" : "later"}">${t}</button>`;
  return `<div class="lfwiC"><div><span>End date</span></div><div class="lfwiE">${btn(-1, "− 1 month")}<input type="date" id="lfWiTo" data-lfc="wiTo" aria-label="End date" value="${esc(c.to)}">${btn(1, "+ 1 month")}</div></div>`;
}
function lfWiStep(g, n) {
  if (g.unit === "€") return n >= 2000 ? 100 : n >= 200 ? 25 : 10;
  if (g.unit === "h") return 0.5;
  return g.kind === "total" ? 0.5 : 1;
}
function lfWiControls(c) {
  const { g, own } = c,
    rhythm = lfRhythm(g),
    n = lfRound(c.amount, g.unit === "€" ? 0 : 1);
  const word = g.unit === "€" ? "€" : g.unit || "sessions";
  /* two levels with the same amount are one choice */
  const one = rhythm && g.min > 0 && g.min === g.std,
    at = lfWi.amount == null ? lfWi.level || (own == null ? g.level || "std" : "") : "";
  const levels = rhythm
    ? `<div class="lfwiC"><div><span>Level</span></div>${lfRadios(
        "wiLevel",
        LF_LEVELS.filter((l) => g[l] > 0 && !(one && l === "min")).map((l) => [l, `${one && l === "std" ? "Minimum and standard" : LF_LEVEL_NAMES[l]} ${lfNum(g[l])}`]),
        one && at === "min" ? "std" : at,
        'data-lfc="wiLevel"',
      )}</div>`
    : "";
  const amount = lfWiSlide("amount", rhythm ? "Amount a week" : "Amount a month", n, {
    ...{ by: lfWiStep(g, c.need), top: lfWiTop(Math.max(c.need, own || 0) * 2, false), unit: `${word} a ${c.per}` },
    sub: own == null ? "" : `your pace ${lfQty(g, g.unit === "€" ? own : lfRound(own, 1))}`,
  }) + (lfWiSteady(c, n) && lfWi.amount != null ? `<small class="lfwiW">${esc(lfWiSteady(c, n))}</small>` : "");
  const target =
    g.kind === "total"
      ? lfWiSlide("target", "Target", c.target, {
          by: g.unit === "€" ? (g.target >= 2000 ? 100 : 10) : 1,
          top: lfWiTop(lfN(g.target) * 1.6, lfWhole(g)),
          unit: g.unit === "€" ? "€" : word,
          sub: `now ${lfQty(g, g.target)}`,
        })
      : "";
  return levels + amount + target + lfWiEnd(c);
}
function lfWiApplyRow(c, changes) {
  const any = Object.keys(changes).length > 0;
  const running = c.g.from <= lfToday();
  const when = running ? `<div class="w">${lfWiWhen("wiFrom")}</div>` : "";
  return `<div class="lfwiA">${when}<span class="lfSp"></span><button type="button" class="tb" data-lf="wiReset"${lfWiTouched() ? "" : " disabled"}>Reset</button><button type="button" class="tb pri" data-once data-lf="wiApply"${any ? "" : " disabled"}>Change this goal</button></div>`;
}
const lfWiWhen = (name) =>
  lfRadios(
    name,
    [
      ["today", "from today"],
      ["monday", "from " + lfDayText(lfNextMonday())],
    ],
    lfWiFrom,
    'data-lfc="wiFrom"',
  );

/* ---------- limits and steps: no forecast in the usual sense ---------- */
function lfWiLimit(goal) {
  const g = lfNowGoal(goal),
    now = lfToday().slice(0, 7),
    cap = lfWi.target ?? g.target,
    word = g.period === "week" ? "week" : "month";
  const points = lfSimulate(goal, lfEntries(goal), Date.now(), lfModes()).points,
    scale = g.period === "week" ? (d) => +lfPeriod({}, d).end.slice(8) / 7 : () => 1;
  const used = points.filter((p) => p.value > 0),
    past = used.filter((p) => p.d.slice(0, 7) < now),
    kept = past.filter((p) => p.value <= cap * scale(p.d)).length,
    mean = past.length ? lfSum(past.map((p) => p.value)) / past.length : null;
  const cols = points.map((p) => ({
    ...{ label: MON[+p.d.slice(5, 7) - 1], v: p.value, cap: lfRound(cap * scale(p.d)), now: p.d.startsWith(now) },
    ...{ over: p.value > cap * scale(p.d), hit: p.value != null, next: p.value == null || p.d.startsWith(now) },
    tip: `${MON[+p.d.slice(5, 7) - 1]}\n${p.value == null ? "limit " + lfQty(g, cap * scale(p.d)) : lfOutOf(g, p.value, cap * scale(p.d))}`,
  }));
  const text = past.length
    ? `With at most ${lfQty(g, cap)} a ${word} you would have kept ${kept} of ${lfCount(past.length, "months")}. You used ${lfQty(g, mean)} a month on average.`
    : `At most ${lfQty(g, cap)} a ${word}. No finished month with entries yet, so there is nothing to compare it with.`;
  const by = g.unit === "€" ? 10 : 1;
  return {
    controls: lfWiSlide("target", `Limit a ${word}`, cap, {
      ...{ by, top: lfWiTop(g.target * 2, false), unit: g.unit || "", sub: `now ${lfQty(g, g.target)}` },
    }),
    text,
    basis: "A limit has no forecast for the year: each " + word + " starts again at zero.",
    kpis: "",
    chart: lfColumns("sim", {
      cols,
      fmt: (n) => lfQty(g, n),
      whole: lfWhole(g),
      label: goal.name + ", month by month",
    }),
    legend: [
      ["v", "used"],
      ["o", "over"],
      ["c", "limit tried"],
    ],
    changes: lfWi.target != null && lfWi.target !== g.target ? { target: lfWi.target } : {},
    g,
  };
}
function lfWiSteps(goal) {
  const s = lfStatsOf(goal.id),
    next = lfNextStep(goal);
  const list = (goal.steps || [])
    .map(
      (x) =>
        `<li><b>${esc(x.t || "Step")}</b><span>${x.done ? "done" : x.due ? esc(lfDayText(x.due)) : "no date"}</span></li>`,
    )
    .join("");
  return {
    ...{ controls: "", kpis: "", legend: [], changes: null, g: goal },
    text: "There is no forecast for a goal made of steps.",
    basis: `Steps differ in size, so ${lfNum(s.value)} of ${lfNum(s.target)} done says nothing about the pace.${next ? " What counts is the next date." : ""}`,
    chart: `<ul class="lfwiS">${list}</ul><button type="button" class="tb" data-lf="openGoal" data-id="${esc(goal.id)}">Change the steps</button>`,
  };
}
/* the parts of both panels for the chosen goal */
function lfWiParts(goal) {
  const kind = lfNowGoal(goal).kind;
  if (kind === "steps") return lfWiSteps(goal);
  if (kind === "limit") return lfWiLimit(goal);
  const c = lfWiCalc(goal),
    moved = lfWiTouched() || c.base.forecast == null;
  return {
    ...{ g: c.g, c, controls: lfWiControls(c), text: lfWiSentence(c), basis: lfWiBasis(c), kpis: lfWiKpis(c) },
    ...{ chart: lfWiChart(c), changes: lfWiChanges(c) },
    legend: [
      ["v", "actual"],
      ["f", moved ? "scenario" : "at your pace"],
      ...(moved && c.own != null ? [["q", "at your pace"]] : []),
      ["p", "plan"],
    ],
  };
}

/* ---------- panels ---------- */
/* two names a line, so the usual number of goals is seen at once; the resolution is in the title and beside the result */
function lfWiPick(goals) {
  return `<div class="lfwiP">${goals
    .map(
      (g) =>
        `<button type="button" class="lfLi${g.id === lfWi.id ? " on" : ""}" data-lf="wiGoal" data-id="${esc(g.id)}" aria-pressed="${g.id === lfWi.id}" title="${esc(lfMask(`${g.name}: ${lfRule(g, lfStatsOf(g.id))}`))}"><b>${esc(g.name)}</b></button>`,
    )
    .join("")}</div>`;
}
const lfWiResult = (p) =>
  `<div class="lfwiT"><p>${esc(p.text)}</p><small>${esc(p.basis)}</small></div>${p.kpis}${p.legend.length ? `<div class="lfwiLg" id="lfWiLeg">${lfLegend(p.legend)}</div>` : ""}<div class="lfwiCh">${p.chart}</div>`;
function lfWiHtml() {
  const goal = lfWiGoal();
  if (!goal)
    return `<div class="lfWel pn"><div><h3>What if</h3><p>With a goal you can try here what another amount, target or date would mean, before you change anything.</p><button type="button" class="tb pri" data-lf="wizard">Plan ${lfYear()}</button></div></div>`;
  const goals = lfWiGoals(),
    p = lfWiParts(goal);
  const left =
    lfPanel("lfWiGoalP", {
      title: "Goal",
      sub: "choose one",
      body: lfWiPick(goals),
      flush: true,
      cls: "lfList lfGrow",
    }) +
    (p.changes
      ? lfPanel("lfWiCtlP", {
          title: "Try",
          sub: "nothing is saved until you apply it",
          body:
            p.controls +
            `<div id="lfWiApply">${lfWiApplyRow({ g: { from: lfFill(p.g, lfToday()).from } }, p.changes)}</div>`,
        })
      : "");
  const mid = lfPanel("lfChartP", {
    title: goal.name,
    body: `<div id="lfWiOut">${lfWiResult(p)}</div>`,
    cls: "lfGrow lfwiM",
  });
  return `<div class="lfwi"><div class="lfCol">${left}</div><div class="lfCol">${mid}</div><div class="lfCol">${lfWiCapPanel(goals)}</div></div>`;
}
lfAddView({
  ...{ id: "sim", label: "What if", order: 50 },
  show: () => lfGoals().length > 0,
  render: (el) => {
    const was = lfWiShown;
    if (!lfHtml(el, lfWiHtml()) || was === lfWi.id) return;
    lfWiShown = lfWi.id;
    /* after the tab has put the scroll positions back */
    queueMicrotask(() => el.querySelector(".lfLi.on")?.scrollIntoView({ block: "nearest" }));
  },
});

/* ---------- moving the controls ---------- */
/* while a slider moves only the results are drawn again, never the slider itself */
function lfWiShow(k, v) {
  const p = lfWiParts(lfWiGoal());
  $("lfWiOut").innerHTML = lfWiResult(p);
  $("lfWiApply").innerHTML = lfWiApplyRow({ g: { from: lfFill(p.g, lfToday()).from } }, p.changes);
  const field = $("lfWiCtlP").querySelector(`input[data-k="${k}"]`);
  if (field) field.value = lfNum(v);
  if (k === "amount") for (const r of $("lfWiCtlP").querySelectorAll('[name="wiLevel"]')) r.checked = false;
}
document.addEventListener("input", (e) => {
  const k = e.target.dataset?.wi;
  if (!k) return;
  lfWi[k] = +e.target.value;
  if (k === "amount") delete lfWi.level;
  lfWiShow(k, lfWi[k]);
});
document.addEventListener("change", (e) => {
  if (e.target.dataset?.wi) lfWiDraw();
});
/* typed texts would otherwise survive the redraw */
function lfWiDraw() {
  for (const f of document.querySelectorAll("#life .lfwi input"))
    if (/text|search/.test(f.type)) f.value = f.defaultValue;
  $("life").querySelector(".lfBody").lfLast = "";
  lfDraw();
}
LF_ACT.wiSet = (el) => {
  const { k, by } = el.dataset,
    goal = lfWiGoal(),
    g = lfNowGoal(goal),
    now = (g.kind === "limit" ? { target: lfWi.target ?? g.target } : lfWiCalc(goal))[k];
  let n = lfTyped(el.value);
  /* a button goes to the next round amount: 163 → 175 → 200 */
  if (by) n = Math.max(0, +by > 0 ? Math.floor(now / by + 1.001) * by : Math.ceil(now / -by - 1.001) * -by);
  if (k === "amount" && lfRhythm(g) && lfWhole(g)) n = Math.round(n);
  if (n >= 0 && (k === "amount" || n > 0)) {
    lfWi[k] = lfRound(n, 1);
    if (k === "amount") delete lfWi.level;
  }
  lfWiDraw();
};
LF_ACT.wiLevel = (f) => {
  lfWi.level = f.value;
  delete lfWi.amount;
  lfWiDraw();
};
function lfWiSetEnd(d) {
  const from = lfFill(lfNowGoal(lfWiGoal()), lfToday()).from,
    least = lfAdd(from > lfToday() ? from : lfToday(), 7);
  if (d < least) toast("The end must be at least a week ahead.");
  else lfWi.to = d;
  lfWiDraw();
}
LF_ACT.wiTo = (f) => f.value && lfWiSetEnd(f.value);
LF_ACT.wiEnd = (b) => lfWiSetEnd(lfWiShift(lfWi.to || lfFill(lfNowGoal(lfWiGoal()), lfToday()).to, +b.dataset.by));
LF_ACT.wiGoal = (b) => {
  lfWi = { id: b.dataset.id };
  lfWiDraw();
};
LF_ACT.wiReset = () => {
  lfWi = { id: lfWi.id };
  lfWiDraw();
};
LF_ACT.wiFrom = (f) => {
  lfWiFrom = f.value;
  lfWiDraw();
};
const lfWiDay = () => (lfWiFrom === "monday" ? lfNextMonday() : lfToday());
/* before its start a goal can be changed without leaving a trace of an earlier version */
const lfWiNext = (goal, changes) =>
  goal.from > lfToday() ? { ...goal, ...changes } : lfChange(goal, changes, lfWiDay());
LF_ACT.wiApply = async () => {
  const goal = lfWiGoal(),
    { changes } = lfWiParts(goal);
  if (!changes || !Object.keys(changes).length) return;
  const next = lfWiNext(goal, changes);
  if (await lfReplaceGoal(goal, next, `${goal.name}: ${lfWiWhat(goal, changes)}`)) LF_ACT.wiReset();
};
/* "€5,000 by 31.12., €750 a month" */
function lfWiWhat(goal, ch) {
  const g = lfNowGoal(goal),
    parts = [];
  if (ch.std != null) parts.push(`${lfQty(g, ch.std)} a week`);
  else if (ch.level) parts.push(LF_LEVEL_NAMES[ch.level].toLowerCase());
  if (ch.target != null) parts.push("target " + lfQty(g, ch.target));
  if (ch.to) parts.push("until " + lfDM(ch.to));
  if (ch.catchUp) parts.push(`${lfQty(g, ch.catchUp.n)} a ${ch.catchUp.per}`);
  return parts.join(", ");
}

/* ---------- weekly capacity ---------- */
const lfWiCap = () => ({ ...LF_CAP, ...lfPlan()?.capacity });
const lfWiMoved = (goals) => goals.filter((g) => lfWiLv[g.id] && lfWiLv[g.id] !== (lfNowGoal(g).level || "std"));
function lfWiLevels(g) {
  const now = lfNowGoal(g),
    one = now.min > 0 && now.min === now.std,
    set = lfWiLv[g.id] || now.level || "std",
    at = one && set === "min" ? "std" : set;
  return `<span class="lfRd">${LF_LEVELS.filter((l) => !(one && l === "min")).map((l) => {
    const name = one && l === "std" ? "minimum and standard" : LF_LEVEL_NAMES[l].toLowerCase();
    return now[l] > 0
      ? `<label title="${name[0].toUpperCase() + name.slice(1)}"${one && l === "std" ? ' class="two"' : ""}><input type="radio" name="wiL_${esc(g.id)}" value="${l}" data-lfc="wiLv" data-id="${esc(g.id)}" aria-label="${esc(g.name)}: ${name}, ${lfNum(now[l])}"${l === at ? " checked" : ""}><span>${lfNum(now[l])}</span></label>`
      : `<label><span class="no">–</span></label>`;
  }).join("")}</span>`;
}
function lfWiCapPanel(all) {
  const goals = all.map(lfNowGoal),
    cap = lfWiCap(),
    c = lfCapacity(goals, cap, { levels: lfWiLv }),
    moved = lfWiMoved(all);
  const h = new Map(c.rows.map((r) => [r.id, r.h]));
  const rows = goals
    .filter((g) => lfRhythm(g) || h.has(g.id))
    .map((g) => {
      const was = lfRound(lfGoalHours(g, g.level)),
        n = h.get(g.id) || 0;
      const diff = lfRound(n - was);
      return `<tr><td class="nm" title="${esc(g.name)}">${esc(g.name)}</td><td>${lfRhythm(g) ? lfWiLevels(g) : `<small>${esc(lfQty(g, g.target))}</small>`}</td><td class="n">${n ? lfNum(n) + " h" : "–"}<small>${diff ? (diff > 0 ? "+" : "−") + lfNum(Math.abs(diff)) : ""}</small></td></tr>`;
    });
  const fixes = c.fixes.map(
    (f) =>
      `<li><span><b>${esc(f.name)}</b> ${LF_LEVEL_NAMES[f.to].toLowerCase()} instead of ${LF_LEVEL_NAMES[f.from].toLowerCase()}, saves ${lfNum(f.saves)} h</span><button type="button" class="tb" data-lf="wiFix" data-id="${esc(f.id)}" data-to="${f.to}">Try it</button></li>`,
  );
  const known = !!lfPlan()?.capacity,
    net = lfRound(lfSum(goals.map((g) => (h.get(g.id) || 0) - lfGoalHours(g, g.level || "std"))));
  const compared = moved.length
    ? `<p class="s"><b>${net ? `${net > 0 ? "+" : "−"}${lfNum(Math.abs(net))} h a week` : "The same hours"}</b> compared with your targets now.</p>`
    : "";
  const body = `<div class="lfwiB"><p class="${c.over ? "bad" : ""}"><b>${esc(lfBalanceText(c))}</b></p>${lfBalanceBar(c)}${lfBalanceKey()}<p class="s">${lfNum(cap.sleep)} h sleep, ${lfNum(cap.daily)} h daily life, ${lfNum(cap.fixed)} h fixed${known ? "" : " (assumed)"} <button type="button" class="lfTx" data-lf="wiCap">Change</button></p>${compared}</div>${fixes.length ? `<ul class="lfwiF">${fixes.join("")}</ul>` : ""}<table class="lfwiL"><thead><tr><th>Goal</th><th><span>Min</span><span>Std</span><span>Stretch</span></th><th>Week</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
  const running = all.some((g) => !(g.from > lfToday()));
  const foot = `${running ? lfWiWhen("wiFrom2") : ""}<span class="lfSp"></span><button type="button" class="tb" data-lf="wiLvReset"${moved.length ? "" : " disabled"}>Reset</button><button type="button" class="tb pri" data-once data-lf="wiLvApply"${moved.length ? "" : " disabled"}>Change weekly targets${moved.length ? ` (${moved.length})` : ""}</button>`;
  return lfPanel("lfWiCapP", {
    title: "Weekly capacity",
    sub: `${lfNum(c.goalsH)} h for goals`,
    body,
    foot,
    flush: true,
    cls: "lfGrow",
  });
}
LF_ACT.wiLv = (f) => {
  lfWiLv[f.dataset.id] = f.value;
  lfWiDraw();
};
LF_ACT.wiFix = (b) => {
  lfWiLv[b.dataset.id] = b.dataset.to;
  lfWiDraw();
};
LF_ACT.wiLvReset = () => {
  lfWiLv = {};
  lfWiDraw();
};
LF_ACT.wiCap = () => (lfPlan() ? lfWzOpen("capacity") : lfWzOpen());
/* all levels in one write */
LF_ACT.wiLvApply = async () => {
  const goals = lfWiMoved(lfWiGoals());
  if (!goals.length) return;
  const changes = {};
  for (const g of goals) {
    const next = lfWiNext(g, { level: lfWiLv[g.id] });
    delete next.id;
    changes["_lg_" + g.id] = lfDocChange("_lg_" + g.id, next);
  }
  const r = await lfCommit(() => ({ changes }));
  if (!r) return;
  lfWiLv = {};
  lfWiDraw();
  lfDid(r, goals.length === 1 ? `${goals[0].name}: level changed` : `${goals.length} levels changed`);
};
