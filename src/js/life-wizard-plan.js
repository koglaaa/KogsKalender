/* ---- Life questionnaire: the growing side column, the weekly balance, the summary and saving ----
   Used by "What if" too: lfBalanceBar, lfBalanceKey, lfStepField, lfYearSum, lfGoalText. */

/* ---------- a goal in words ---------- */
/* "3 sessions a week, 60 min each" */
function lfGoalText(g) {
  if (g.kind === "steps") return lfCount((g.steps || []).length, "steps") + " with dates";
  if (g.kind === "total") {
    if (g.balance) return `balance, from ${lfQty(g, lfN(g.start))}`;
    const month = lfRound((g.target - lfN(g.start)) / Math.max(1, lfMonths(g.from, g.to)), 1);
    return month >= 1 ? lfQty(g, month) + " a month" : `by ${lfDM(g.to)}`;
  }
  if (g.kind === "limit") return `at most, a ${g.period === "week" ? "week" : "month"}`;
  const each = g.minutes > 0 ? (g.unit === "h" ? `, in blocks of ${g.minutes} min` : `, ${g.minutes} min each`) : "";
  return `${lfQty(g, lfAmount(g, g.level || "std"))} a week${each}`;
}
/* what the goal adds up to by the end of its period */
function lfYearSum(g, modes) {
  if (g.kind === "steps") return lfCount((g.steps || []).length, "steps");
  if (g.kind !== "rhythm" && !lfRhythm(g)) return lfQty(g, lfN(g.target));
  const n = lfSum(lfWeeks(g.from, g.to).map((w) => lfWeekTarget(g, w, modes).target));
  return lfQty(g, g.unit === "h" ? Math.round(n) : n);
}

/* ---------- the weekly balance ---------- */
const LF_CAP = { sleep: 8, daily: 3, fixed: 30, buffer: 0.15 };
const LF_BAL = [
  ["sleep", "Sleep", "sleepH"],
  ["daily", "Daily life", "dailyH"],
  ["fixed", "Fixed", "fixedH"],
  ["buffer", "Buffer", "bufferH"],
  ["goals", "Goals", "goalsH"],
];
/* 168 hours as one bar; what is over the edge is drawn in red */
function lfBalanceBar(c) {
  const all = Math.max(c.total, c.total - c.left),
    part = (cls, h, name) =>
      h > 0
        ? `<i class="${cls}" style="width:${lfPct(h / all)}%" data-tip="${esc(name)}: ${lfNum(h)} h a week"></i>`
        : "";
  const over = Math.max(0, -c.left);
  const cells = LF_BAL.map(([cls, name, k]) => part(cls, k === "goalsH" ? Math.max(0, c.goalsH - over) : c[k], name));
  return `<span class="lfBal" role="img" aria-label="${esc(lfBalanceText(c))}">${cells.join("")}${part("over", over, "Too much")}</span>`;
}
const lfBalanceKey = () =>
  `<span class="lfBalK">${LF_BAL.map(([cls, name]) => `<span><i class="${cls}"></i>${name}</span>`).join("")}</span>`;
const lfBalanceText = (c) => (c.over ? `${lfNum(-c.left)} h more than a week has` : `${lfNum(c.left)} h stay open after your goals`);

/* ---------- number fields with − and + ---------- */
/* k names the value; act gets (field or button) with data-k and, for a button, data-by */
function lfStepField(k, v, { by = 1, unit = "", label = "", act = "wzNum", cls = "" } = {}) {
  const btn = (n, t, word) =>
    `<button type="button" data-lf="${act}" data-k="${esc(k)}" data-by="${n}" tabindex="-1" aria-label="${word}: ${esc(label)}">${t}</button>`;
  return `<span class="lfzNum ${cls}">${btn(-by, "−", "Less")}<input data-lfc="${act}" data-k="${esc(k)}" data-fid="${esc(k)}" inputmode="decimal" autocomplete="off" aria-label="${esc(label)}" value="${esc(lfNum(v))}">${btn(by, "+", "More")}${unit ? `<em>${esc(unit)}</em>` : ""}</span>`;
}
/* the number a click or a typed value asks for; NaN when it is none */
function lfStepValue(el, now) {
  return el.dataset.by ? Math.max(0, lfRound(now + +el.dataset.by)) : lfTyped(el.value);
}

/* ---------- fixed hours from the calendar ---------- */
/* {weeks: hours of the next four weeks, h: suggestion} or null */
let lfWzCal = null;
/* hours of appointments per week; own blocks, planned sessions, all-day and free events do not count */
function lfWzHours(events, from) {
  const own = new Set(lfSessions().map((x) => x.id));
  const spans = events
    .filter((e) => e.start?.dateTime && e.end?.dateTime && e.status !== "cancelled" && !own.has(e.id))
    .filter((e) => e.transparency !== "transparent" && !String(e.description || "").includes(APPMARK))
    .map((e) => [+new Date(e.start.dateTime), +new Date(e.end.dateTime)])
    .filter(([s, e]) => e - s < LF_DAY_MS);
  return [0, 7, 14, 21].map((d) => {
    const a = +lfParse(lfAdd(from, d)),
      b = +lfParse(lfAdd(from, d + 7));
    return lfRound(lfUnion(spans, a, b) / 60, 1);
  });
}
async function lfWzCalendar() {
  const from = lfAdd(lfWeekStart(lfToday()), 7);
  try {
    if (calIds && mcp) {
      const args = Object.keys(calIds).map((cat) => rangeArgs(cat, lfParse(from), lfParse(lfAdd(from, 28))));
      const weeks = lfWzHours((await Promise.all(args.map((a) => readEvents(a)))).flat(), from);
      /* holidays and free weeks would make the usual week look too light: the two fullest count */
      const [a, b] = [...weeks].sort((x, y) => y - x);
      lfWzCal = a > 0 ? { weeks, h: Math.round((a + b) / 2) } : null;
    }
    if (typeof lfModeProposals === "function")
      lfWzFound = ((await lfModeProposals()) || [])
        .filter((m) => LF_MODE_NAMES[m.kind] && m.from && m.to)
        .map(({ kind, from: a, to, note, name }) => ({
          kind,
          from: lfYmd(a),
          to: lfYmd(to),
          note: note || name || "",
        }));
  } catch (e) {
    /* without the calendar the questions still work */
    console.error(e);
  }
  lfWzArrived();
}
function lfWzCap(st) {
  const v = lfWzPlain(st.ans.capacity) || {};
  return {
    sleep: v.sleep ?? LF_CAP.sleep,
    daily: v.daily ?? LF_CAP.daily,
    fixed: v.fixed ?? lfWzCal?.h ?? LF_CAP.fixed,
    buffer: v.buffer ?? LF_CAP.buffer,
  };
}
const lfWzBalance = (st, goals = lfWzActive(st).map((x) => x.goal)) => lfCapacity(goals, lfWzCap(st));

/* ---------- side column ---------- */
function lfWzSideList(st, active) {
  const modes = lfWzPeriods(st);
  return lfWzAreas(st)
    .concat(LF_AREAS.filter((x) => !lfWzAreas(st).includes(x)))
    .map((area) => {
      const own = active.filter((x) => x.goal.area === area);
      if (!own.length && !lfWzAreas(st).includes(area)) return "";
      const rows = own.map(({ key, goal }) => {
        const isNew = !lfWzSeen.has(key);
        return `<li class="${isNew ? "new" : ""}"><b title="${esc(goal.name)}">${esc(goal.name)}</b><em>${esc(lfYearSum(goal, modes))}</em><small>${esc(lfGoalText(goal))}</small></li>`;
      });
      return `<h4>${esc(LF_AREA_NAMES[area])}</h4><ul>${rows.join("") || '<li class="no">no goal yet</li>'}</ul>`;
    })
    .join("");
}
function lfWzSideDraw() {
  const st = lfWz,
    active = lfWzActive(st),
    c = lfWzBalance(st),
    asked = lfWzPlain(st.ans.capacity) || st.at === "capacity";
  const n = active.length;
  const list = lfWzSideList(st, active);
  const body = list
    ? `<div class="lfzList"><p class="lfzCap"><span>Goal</span><span>by 31.12.</span></p>${list}</div>`
    : `<div class="lfzList"><p class="lfzNone">Every answer becomes a goal here, with what it adds up to by the end of the year and the hours it takes.</p></div>`;
  const basis = asked
    ? `next to ${lfNum(c.sleepH)}\u00a0h sleep, ${lfNum(c.dailyH)}\u00a0h daily life and ${lfNum(c.fixedH)}\u00a0h fixed`
    : "with 8 h sleep and usual days assumed until you set them";
  const html = `<header><h3>Your ${st.year} so far</h3><span>${n ? lfCount(n, "goals") : ""}</span></header>${body}<footer><p><b>${lfNum(c.goalsH)} h</b> a week for your goals</p>${lfBalanceBar(c)}<p class="${c.over ? "bad" : ""}"><strong>${lfBalanceText(c)}</strong> <span>${basis}</span></p></footer>`;
  const box = $("lfWzSide"),
    top = box.querySelector(".lfzList")?.scrollTop || 0;
  if (lfHtml(box, html)) {
    box.querySelector(".lfzList").scrollTop = top;
    box.querySelector("li.new")?.scrollIntoView({ block: "nearest" });
  }
  for (const x of active) lfWzSeen.add(x.key);
}

/* ---------- capacity screen ---------- */
function lfWzCapRows(st, c) {
  const cap = lfWzCap(st);
  const row = (cls, name, hint, field, h) =>
    `<tr class="${cls}"><td><i class="${cls}"></i></td><td><b>${name}</b><small>${hint}</small></td><td>${field}</td><td class="n">${lfNum(h)} h</td></tr>`;
  const step = (k, v, by, unit, label) => lfStepField("cap." + k, v, { by, unit, label });
  const cal = lfWzCal
    ? `Your calendar has ${lfWzCal.weeks.map(lfNum).join(", ")} h in the next four weeks. The two fullest give ${lfNum(lfWzCal.h)} h.${cap.fixed === lfWzCal.h ? "" : ` <button type="button" class="lfTx" data-lf="wzCal">Use ${lfNum(lfWzCal.h)} h</button>`}`
    : lfWzPlain(st.ans.capacity)?.fixed == null
      ? "Lectures, work, appointments. Your calendar cannot be read right now: 30 h is only a guess."
      : "Lectures, work, appointments.";
  const n = lfWzActive(st).length;
  return `<table class="lfzCt"><tbody>${row("sleep", "Sleep", "", step("sleep", cap.sleep, 0.5, "h a night", "Sleep"), c.sleepH)}${row("daily", "Daily life", "Meals, housework, ways, shopping.", step("daily", cap.daily, 0.5, "h a day", "Daily life"), c.dailyH)}${row("fixed", "Fixed appointments", cal, step("fixed", cap.fixed, 1, "h a week", "Fixed appointments"), c.fixedH)}${row("buffer", "Buffer", "For what nobody can plan.", step("buffer", cap.buffer * 100, 5, "% of the rest", "Buffer"), c.bufferH)}${row("goals", "Your goals", "At the levels chosen now.", `<span class="lfzMu">${lfCount(n, "goals")}</span>`, c.goalsH)}</tbody><tfoot>${row(c.over ? "over" : "left", c.over ? "Too much" : "Left open", "", "", Math.abs(c.left))}</tfoot></table>`;
}
/* first days of the next two months after the start, for a staggered beginning */
function lfWzLater(st) {
  const first = lfParse(lfWzStart(st)),
    from = (n) => lfYmd(new Date(first.getFullYear(), first.getMonth() + n, 1));
  /* a start in the last days of a month: not two starts within a few days */
  const skip = lfDiff(lfWzStart(st), from(1)) < 14 ? 1 : 0;
  return [from(1 + skip), from(2 + skip)];
}
/* five routines at the start, the next two a month later, the rest after that; important ones first */
function lfWzStagger(st) {
  const [one, two] = lfWzLater(st),
    list = lfWzRoutines(st)
      .filter((x) => !lfWzStarted(x.old))
      .sort((a, b) => lfN(a.goal.prio, 2) - lfN(b.goal.prio, 2));
  const room = Math.max(0, 5 - lfWzRoutines(st).filter((x) => lfWzStarted(x.old)).length);
  return list.slice(room).map((x, i) => ({ ...x, from: i < 2 ? one : two }));
}
/* the balance at the start and after each later start: [{from, c}] */
function lfWzStages(st) {
  const goals = lfWzActive(st).map((x) => x.goal),
    start = lfWzStart(st);
  const days = [...new Set(goals.map((g) => (g.from > start ? g.from : start)))].sort();
  return days.map((from) => ({
    from,
    c: lfWzBalance(
      st,
      goals.filter((g) => !(g.from > from)),
    ),
  }));
}
const lfWzStageText = (st) =>
  lfWzStages(st)
    .map(({ from, c }) => `from ${lfDM(from)}: ${lfBalanceText(c)}`)
    .join(" · ");
const lfWzNames = (list) =>
  list.length > 2 ? `${list[0]}, ${list[1]} and ${list.length - 2} more` : list.join(" and ");
function lfWzFixRows(st, c) {
  const later = lfWzStagger(st).filter((x) => x.goal.from !== x.from),
    many = lfWzRoutines(st).length > 5;
  const row = (title, text, act, k = "") =>
    `<li><div><b>${esc(title)}</b><small>${esc(text)}</small></div><button type="button" class="tb" data-lf="${act}" data-k="${esc(k)}">Take it</button></li>`;
  const out = c.fixes.map((f) =>
    row(
      `${f.name}: ${LF_LEVEL_NAMES[f.to].toLowerCase()} instead of ${LF_LEVEL_NAMES[f.from].toLowerCase()}`,
      `saves ${lfNum(f.saves)} h a week`,
      "wzFix",
      f.id,
    ),
  );
  if (later.length && many)
    out.unshift(
      row(
        `Start ${lfWzNames(later.map((x) => x.goal.name))} later`,
        `Five routines first, the others from ${lfDM(later[0].from)}${later[later.length - 1].from === later[0].from ? "" : " and " + lfDM(later[later.length - 1].from)}. New routines hold better one after the other.`,
        "wzLater",
      ),
    );
  return out;
}
function lfWzDrawCapacity(st) {
  const c = lfWzBalance(st),
    fixes = lfWzFixRows(st, c),
    stages = lfWzStages(st).length > 1 ? lfWzStageText(st) : "";
  const saved = lfSum(c.fixes.map((f) => f.saves));
  const all =
    c.fixes.length > 1
      ? `<button type="button" class="tb pri" data-lf="wzFixAll">Take all ${c.fixes.length} levels</button>`
      : "";
  const back = st.before ? `<button type="button" class="tb" data-lf="wzFixBack">Take the changes back</button>` : "";
  const head = c.over
    ? `<h4 class="bad">${lfBalanceText(c)}</h4>`
    : `<h4>${c.left < 5 ? "It fits, but only just" : "It fits"}: ${lfBalanceText(c)}</h4>`;
  const text = c.over
    ? saved < -c.left - 0.01
      ? "Lower levels alone are not enough. Take something out on the summary, or start some of it later."
      : "One click each. The goals stay, they only get smaller."
    : fixes.length
      ? `${lfWzRoutines(st).length} weekly routines at once are a lot, even when the hours fit.`
      : "Nothing has to change. You can go on.";
  return `<div class="lfzCapG"><div class="lfzWk"><p><b>168 h</b> a week</p>${lfBalanceBar(c)}</div>${lfWzCapRows(st, c)}<div class="lfzFix"><div class="h"><div>${head}<p>${esc(text)}${stages ? "<br>" + esc(stages) : ""}</p></div>${back}${all}</div>${fixes.length ? `<ul>${fixes.join("")}</ul>` : ""}</div></div>`;
}
/* remembers the draft before the first fix, so that all of them can be taken back */
function lfWzEdit(changes, fix) {
  if (fix && !lfWz.before) lfWz.before = structuredClone(lfWz.edits);
  for (const [key, fields] of Object.entries(changes)) lfWz.edits[key] = { ...lfWz.edits[key], ...fields };
  lfWzChanged();
}
const lfWzTakeFixes = (list) => lfWzEdit(Object.fromEntries(list.map((f) => [f.id, { level: f.to }])), true);
LF_ACT.wzFix = (b) => lfWzTakeFixes(lfWzBalance(lfWz).fixes.filter((f) => f.id === b.dataset.k));
LF_ACT.wzFixAll = () => lfWzTakeFixes(lfWzBalance(lfWz).fixes);
LF_ACT.wzLater = () => lfWzEdit(Object.fromEntries(lfWzStagger(lfWz).map((x) => [x.key, { from: x.from }])), true);
LF_ACT.wzFixBack = () => {
  /* only what the fixes set: a name or amount typed since then stays */
  const { before } = lfWz;
  for (const [key, now] of Object.entries(lfWz.edits)) {
    for (const k of ["level", "from"]) {
      delete now[k];
      if (before[key]?.[k] !== undefined) now[k] = before[key][k];
    }
  }
  delete lfWz.before;
  lfWzChanged();
};
LF_ACT.wzCal = () => lfWzPut("cap.fixed", lfWzCal.h);

/* ---------- one changed number, from the balance or the summary ---------- */
const LF_WZ_LENGTH = { gym: "gymMin", readDays: "readMin", study: "studyMin" };
const lfWzRow = (key) => lfWzGoals(lfWz).find((x) => x.key === key);
const lfWzAmountOf = (g) => (lfRhythm(g) ? g.std : g.target);
/* k: "cap.sleep", or "amount|key" and "minutes|key" of a goal */
function lfWzNow(k) {
  if (k.startsWith("cap.")) return lfWzCap(lfWz)[k.slice(4)] * (k === "cap.buffer" ? 100 : 1);
  const [what, key] = k.split("|"),
    g = lfWzRow(key).goal;
  return what === "amount" ? lfWzAmountOf(g) : lfN(g.minutes);
}
function lfWzPutCap(k, n) {
  const most = { sleep: 14, daily: 14, fixed: 110, buffer: 60 }[k],
    v = lfClamp(0, most, n);
  lfWz.ans.capacity = { ...lfWzCap(lfWz), [k]: k === "buffer" ? v / 100 : v };
}
function lfWzPutGoal(what, key, n) {
  const q = lfWzQ(key),
    { goal } = lfWzRow(key);
  if (!(n > 0) || (what === "amount" && goal.balance && n <= goal.start)) return;
  if (what === "minutes") {
    if (LF_WZ_LENGTH[key]) lfWz.ans[LF_WZ_LENGTH[key]] = Math.min(n, 600);
    else lfWz.edits[key] = { ...lfWz.edits[key], minutes: Math.min(n, 600) };
    return;
  }
  const v = Math.min(n, q?.max || (lfRhythm(goal) ? 70 : 1e7), goal.distinct ? 7 : Infinity);
  if (q) lfWz.ans[key] = q.type === "pair" ? { ...lfWzAnswers(lfWz)(key), target: v } : v;
  else lfWz.edits[key] = { ...lfWz.edits[key], amount: v };
}
function lfWzPut(k, n) {
  if (Number.isFinite(n)) {
    if (k.startsWith("cap.")) lfWzPutCap(k.slice(4), n);
    else lfWzPutGoal(...k.split("|"), n);
  }
  /* also after a refused value: the field shows the real one again */
  $("lfWzQ").lfLast = "";
  lfWzChanged();
}
LF_ACT.wzNum = (el) => lfWzPut(el.dataset.k, lfStepValue(el, lfWzNow(el.dataset.k)));

/* ---------- summary ---------- */
const lfWzMoneyStep = (n) => (n >= 5000 ? 500 : n >= 1000 ? 100 : 10);
function lfWzAmountHtml(key, g) {
  if (g.kind === "steps") return `<span class="lfzMu">${lfCount(g.steps.length, "steps")}</span>`;
  const n = lfWzAmountOf(g),
    euro = g.unit === "€";
  const unit = lfRhythm(g)
    ? `${euro ? "€" : lfWzWord(g.unit, n)} a week`
    : `${euro ? "€" : lfWzWord(g.unit || "", n)}${g.kind === "limit" ? " a " + (g.period || "month") : ""}`;
  return lfStepField("amount|" + key, n, { by: euro ? lfWzMoneyStep(n) : 1, unit, label: g.name + ", amount" });
}
const lfWzSelect = (k, options, value, label) =>
  `<select data-lfc="wzPickOf" data-k="${esc(k)}" data-fid="${esc(k)}" aria-label="${esc(label)}">${lfOptions(options, value)}</select>`;
function lfWzStartHtml(st, { key, goal, old }) {
  if (lfWzStarted(old)) return `<span class="lfzMu">running</span>`;
  if (goal.kind === "steps") return "";
  const days = [...new Set([lfWzStart(st), ...lfWzLater(st), goal.from])].sort();
  return lfWzSelect(
    "from|" + key,
    days.map((d) => [d, lfDM(d)]),
    goal.from,
    "Start of " + goal.name,
  );
}
function lfWzSumRow(st, x, i, list) {
  const { key, goal, old } = x,
    first = !i || list[i - 1].goal.area !== goal.area,
    was = old && lfGoalText(lfNowGoal(old)) + lfWzAmountOf(old);
  const changed = old && was !== lfGoalText(goal) + lfWzAmountOf(goal);
  const now = changed
    ? "until now " + (lfRhythm(old) ? lfGoalText(lfNowGoal(old)) : lfQty(old, lfNowGoal(old).target))
    : old
      ? "as it is"
      : goal.cue ||
        LF_SOURCE_TEXT[goal.source?.type] ||
        (goal.ramp ? "minimum for the first four weeks" : lfGoalText(goal));
  const weekly = lfRhythm(goal);
  const level = weekly
    ? lfWzSelect(
        "level|" + key,
        LF_LEVELS.map((l) => [l, `${LF_LEVEL_NAMES[l]} · ${lfNum(lfAmount(goal, l))}`]),
        goal.level || "std",
        "Level of " + goal.name,
      )
    : "";
  const length =
    weekly && goal.minutes > 0
      ? lfStepField("minutes|" + key, goal.minutes, {
          ...{ by: goal.minutes > 30 ? 15 : 5, unit: "min", label: goal.name + ", length" },
        })
      : "";
  const prio = lfWzSelect(
    "prio|" + key,
    [
      ["1", "High"],
      ["2", "Normal"],
      ["3", "Low"],
    ],
    String(goal.prio || 2),
    "Priority of " + goal.name,
  );
  const h = lfGoalHours(goal, goal.level);
  return `<tr class="${first ? "first" : ""}"><td>${first ? lfAreaTag(goal.area) : ""}</td><td class="nm"><input data-lfc="wzName" data-k="${esc(key)}" data-fid="n${esc(key)}" maxlength="80" autocomplete="off" aria-label="Name" value="${esc(goal.name)}"><small title="${esc(now)}">${esc(now)}</small></td><td>${lfWzAmountHtml(key, goal)}</td><td>${length}</td><td>${level}</td><td>${prio}</td><td>${lfWzStartHtml(st, x)}</td><td class="n">${h > 0 ? lfNum(h) + " h" : "–"}</td><td><button type="button" class="lfX" data-lf="wzDrop" data-k="${esc(key)}" aria-label="Remove ${esc(goal.name)}" title="${old ? "End this goal" : "Remove"}">×</button></td></tr>`;
}
function lfWzFacts(st) {
  const cap = lfWzCap(st),
    when = lfWzPlain(st.ans.when),
    n = lfWzNotify(st),
    look = lfWzPlain(st.ans.look) || {},
    periods = lfWzPeriods(st);
  const facts = [
    ["capacity", "Week", `${lfNum(cap.sleep)} h sleep, ${lfNum(cap.daily)} h daily life, ${lfNum(cap.fixed)} h fixed`],
    ["when", "Good times", (when && lfPrefText(when)) || "any time"],
    ["modes", "Special periods", periods.map((m) => `${LF_MODE_NAMES[m.kind]} ${lfWzSpan(m)}`).join(", ") || "none"],
    ["notify", "Notifications", `${n.level}, at most ${n.max} a day, planning day ${WH_DAYS[n.planDay]}`],
    [
      "look",
      "Looking back",
      look.word ? `word of the year: ${look.word}` : look.good || look.leave ? "noted" : "left out",
    ],
  ];
  const path = lfWzPath(st);
  return facts
    .filter(([id]) => path.some((q) => q.id === id))
    .map(
      ([id, name, text]) =>
        `<div><dt>${name}</dt><dd title="${esc(text)}">${esc(text)}</dd><button type="button" class="lfTx" data-lf="wzGo" data-q="${id}" aria-label="Change: ${name}">Change</button></div>`,
    )
    .join("");
}
/* what is left out on purpose, and what an existing plan loses */
function lfWzSumNotes(st, all) {
  const gone = all
    .filter((x) => x.gone)
    .map(
      (x) =>
        `<li><b>${esc(x.goal.name)}</b><small>will be archived, its entries stay</small><button type="button" class="tb" data-lf="wzKeep" data-k="${esc(x.key)}">Keep it</button></li>`,
    );
  const skipped = lfWzPath(st)
    .filter((q) => q.area && st.ans[q.id]?.skip && st.was[q.id] == null)
    .map(
      (q) =>
        `<li><b>${esc(q.text)}</b><small>skipped</small><button type="button" class="tb" data-lf="wzGo" data-q="${q.id}">Answer</button></li>`,
    );
  return gone.length + skipped.length ? `<ul class="lfzPer">${gone.join("")}${skipped.join("")}</ul>` : "";
}
function lfWzDrawSummary(st) {
  const all = lfWzGoals(st),
    list = all.filter((x) => !x.gone);
  const heads = ["", "Goal", "Amount", "Each", "Level", "Priority", "From", "Week", ""];
  const table = list.length
    ? `<table class="lfzSt"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${list.map((x, i) => lfWzSumRow(st, x, i, list)).join("")}</tbody></table>`
    : `<p class="lfzNote">No goals yet. Add one here, or go through the questions.</p>`;
  return `${table}<div class="lfzAct"><button type="button" class="tb" data-lf="wzOwn">+ Goal of your own</button><button type="button" class="tb" data-lf="wzOwn" data-steps="1">+ Milestones with dates</button><small>Milestones suit a thesis, an application or a trip.</small></div>${lfWzSumNotes(st, all)}<dl class="lfzDl">${lfWzFacts(st)}</dl>`;
}
LF_ACT.wzPickOf = (f) => {
  const [what, key] = f.dataset.k.split("|");
  lfWzEdit({ [key]: { [what]: what === "prio" ? +f.value : f.value } });
};
LF_ACT.wzName = (f) => {
  const name = f.value.trim();
  if (name) return lfWzEdit({ [f.dataset.k]: { name } });
  f.value = lfWzRow(f.dataset.k).goal.name;
};
LF_ACT.wzDrop = (b) => {
  const { k } = b.dataset;
  if (k.startsWith("g:")) lfWz.drop.push(k.slice(2));
  else if (k.startsWith("o:")) lfWz.own = lfWz.own.filter((x) => x.key !== k);
  else lfWz.ans[k] = { na: true };
  lfWzChanged();
};
LF_ACT.wzKeep = (b) => {
  const { goal, key, old } = lfWzRow(b.dataset.k);
  lfWz.drop = lfWz.drop.filter((id) => id !== old.id);
  if (!lfWzAreas(lfWz).includes(goal.area))
    lfWz.ans.areas = LF_AREAS.filter((x) => x === goal.area || lfWzAreas(lfWz).includes(x));
  if (lfWz.ans[key]?.na) lfWz.ans[key] = lfWz.was[key];
  /* a limit or a balance is only asked after "track something else" */
  if (["spend", "worth"].includes(key)) lfWz.ans.track = lfWz.was.track;
  lfWzChanged();
};

/* ---------- a goal of your own ---------- */
LF_ACT.wzOwn = (b) => {
  const steps = !!b.dataset.steps,
    chosen = lfWzAreas(lfWz),
    first = steps ? ["study", "career", "travel"].find((x) => chosen.includes(x)) || "study" : chosen[0] || "private";
  const line = (x, i) =>
    `<div class="lfSe lfzSe"><input class="t" aria-label="Milestone ${i + 1}" maxlength="200" autocomplete="off" placeholder="${["First step", "Next step", "Next step", "Next step", "Last step"][i]}"><input type="date" class="d" aria-label="Due"></div>`;
  const amount = `<div class="lfTwo">${lfStepper("lfWzOn", "Times a week", 1)}${lfStepper("lfWzOm", "Minutes each time", 60, { by: 15 })}</div>`;
  const d = lfDlg("lfWzOwnDlg", {
    title: steps ? "Milestones with dates" : "Goal of your own",
    cls: "lfzOwn",
    body: `${lfRow("Name", `<input id="lfWzOt" aria-label="Name" maxlength="80" autocomplete="off" placeholder="${steps ? "Finish the thesis" : "Learn the guitar"}">`)}${lfRow("Area", `<select id="lfWzOa" aria-label="Area">${lfOptions(Object.entries(LF_AREA_NAMES), first)}</select>`)}${steps ? lfRow("Steps", Array.from({ length: 5 }, line).join(""), "top") : lfRow("How much", amount)}`,
    foot: `<p class="lfErr" id="lfWzOe" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-lf="wzOwnAdd"${steps ? ' data-steps="1"' : ""}>Add</button>`,
  });
  d.querySelector("#lfWzOt").focus();
};
function lfWzReadOwn(steps) {
  const own = { key: "o:" + lfNewId(), name: $("lfWzOt").value.trim(), area: $("lfWzOa").value };
  if (!steps) return { ...own, n: lfTyped($("lfWzOn").value), minutes: lfTyped($("lfWzOm").value) };
  own.steps = [...$("lfWzOwnDlg").querySelectorAll(".lfSe")]
    .map((row) => ({
      ...{ id: lfNewId(), t: row.querySelector(".t").value.trim(), done: false },
      due: row.querySelector('input[type="date"]').value || null,
    }))
    .filter((x) => x.t);
  return own;
}
LF_ACT.wzOwnAdd = (b) => {
  const own = lfWzReadOwn(!!b.dataset.steps);
  const wrong = !own.name
    ? "Give it a name."
    : own.steps
      ? own.steps.length
        ? ""
        : "Enter at least one step."
      : own.n > 0 && own.minutes > 0
        ? ""
        : "Enter how often and how long.";
  $("lfWzOe").textContent = wrong;
  if (wrong) return;
  lfWz.own.push(own);
  if (!lfWzAreas(lfWz).includes(own.area))
    lfWz.ans.areas = LF_AREAS.filter((x) => x === own.area || lfWzAreas(lfWz).includes(x));
  $("lfWzOwnDlg").close();
  lfWzChanged();
};

/* ---------- saving ---------- */
/* the stored document of an existing goal after the changes, or null when nothing changed */
function lfWzNextGoal(old, goal) {
  const now = lfNowGoal(old),
    skip = ["id", "hist", "q"];
  const fields = Object.entries(goal).filter(
    ([k, v]) => !skip.includes(k) && JSON.stringify(v ?? null) !== JSON.stringify(now[k] ?? null),
  );
  if (!fields.length) return null;
  const changes = Object.fromEntries(fields);
  const next = lfWzStarted(old) ? lfChange(old, changes, lfToday()) : { ...old, ...changes };
  return goal.q ? { ...next, q: goal.q } : next;
}
function lfWzPlanFields(st) {
  const v = (id) => lfWzPlain(st.ans[id]),
    areas = lfWzAreas(st),
    out = { areas, meals: areas.includes("food") };
  if (v("look")) out.look = { good: "", leave: "", word: "", ...v("look") };
  if (v("capacity")) out.capacity = lfWzCap(st);
  if (v("modes")) out.modes = v("modes");
  if (v("when")) out.prefs = v("when");
  if (v("notify")) {
    const { planDay, ...notify } = lfWzNotify(st);
    Object.assign(out, { notify, planDay });
  }
  return out;
}
/* all documents of the plan as changes of one single write */
function lfWzWrites(st) {
  const changes = {},
    id = "_life_" + st.year,
    old = lf.raw.get(id);
  for (const x of lfWzGoals(st)) {
    if (x.old) {
      const doc = "_lg_" + x.old.id,
        stored = lf.goals.get(x.old.id);
      const next = x.gone ? { ...stored, archived: true } : lfWzNextGoal(stored, x.goal);
      if (!next) continue;
      delete next.id;
      changes[doc] = lfDocChange(doc, next);
    } else {
      const data = Object.fromEntries(Object.entries(x.goal).filter(([k, v]) => k !== "id" && v != null));
      /* a goal of one's own keeps its id, so that a second try after a failure does not add it again */
      changes["_lg_" + (x.key.startsWith("o:") ? x.key.slice(2) : lfNewId())] = { ...data, created: Date.now() };
    }
  }
  const plan = { ...old, ...lfWzPlanFields(st), year: st.year, started: old?.started || lfWzStart(st) };
  if (!old) plan.created = Date.now();
  const fields = lfDocChange(id, plan);
  if (Object.keys(fields).length) changes[id] = fields;
  return changes;
}
LF_ACT.wzSave = async () => {
  const st = lfWz,
    fresh = !lfPlan(st.year);
  const say = (text) => $("lfWzErr") && ($("lfWzErr").textContent = text);
  if (fresh && !lfWzActive(st).length) return say("Add at least one goal first.");
  say("");
  const changes = lfWzWrites(st);
  if (!Object.keys(changes).length) {
    lfWzForget(st.year);
    $("lfWzDlg").close();
    return toast("Nothing was changed.");
  }
  const r = await lfCommit(() => ({ changes }));
  if (!r) return say("Not saved, and nothing was changed. Your answers are still here: try again.");
  lfWzForget(st.year);
  lfWz = null;
  $("lfWzDlg").close();
  lfGo("dash");
  const undo = async () => {
    if (!(await r.undo())) return false;
    /* the answers come back with the undo */
    lfWz = st;
    lfWzKeep();
    return true;
  };
  lfDid(
    { undo },
    fresh ? `${st.year} is planned. Nothing was written to your calendar.` : `Plan for ${st.year} changed`,
  );
};
