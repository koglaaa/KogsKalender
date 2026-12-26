/* ---- Workspace: the page of Morrow Ledger ----
   The money goals of Morrow Plan (area "finance") as a page of their own: what is saved or spent, what remains, whether it
   is ahead of the plan, and the last entries. It keeps no data of its own; goals and entries are those of Morrow Goals.
   Amounts follow the setting "Show amounts": hidden until asked for, here and on Today. */
const wlGoals = () => lfGoals().filter((g) => g.area === "finance");
const wlHide = (text) => (wsSet().money ? esc(text) : `<span class="wlDots" role="img" aria-label="hidden">••••</span>`);
const wlFact = (name, html, cls = "") => `<div class="kpi ${cls}"><span>${esc(name)}</span><b>${html}</b></div>`;

/* what a goal of each kind says about itself: [name, amount or text, class, is it an amount] */
function wlFacts(goal, s) {
  const g = lfNowGoal(goal),
    qty = (v) => lfQty(g, lfRound(v));
  if (["waiting", "nodata"].includes(s.state) || !["total", "limit"].includes(g.kind)) {
    const [, sub] = lfFigures(goal, s);
    return [["Status", s.state === "waiting" ? "starts " + lfDM(g.from) : sub, "", false]];
  }
  if (g.kind === "limit") {
    const word = g.period === "week" ? "week" : "month",
      over = s.value > s.target;
    return [
      [over ? "Over the limit" : "Still free", qty(Math.abs(s.target - s.value)), over ? "kBad" : "", true],
      ["Heading for", s.projected == null ? "too early to say" : qty(s.projected), s.state === "behind" ? "kWarn" : "", s.projected != null],
      [`This ${word} ends`, lfDM(lfPeriod(g, lfToday()).end), "", false],
    ];
  }
  const gap = lfRound(s.value - s.expected);
  return [
    ["Remaining", qty(Math.max(0, s.target - s.value)), "", true],
    [gap >= 0 ? "Ahead of plan" : "Behind plan", gap ? qty(Math.abs(gap)) : "exactly on plan", gap < 0 ? lfOffCls(s) || "kWarn" : "", !!gap],
    ["Target date", lfDM(g.to), "", false],
    ...(s.needMonth > 0 && s.state !== "done" ? [["Needed a month", qty(s.needMonth), "", true]] : []),
  ];
}
function wlGoalPanel(goal) {
  const s = lfStatsOf(goal.id),
    g = lfNowGoal(goal),
    known = !["waiting", "nodata"].includes(s.state),
    total = lfQty(g, s.target),
    id = esc(goal.id);
  const what = g.kind === "limit" ? "spent of" : g.balance ? "balance, target" : "saved of";
  const lead = known
    ? `<p class="wlSum"><b>${wlHide(lfQty(g, s.value))}</b><span>${what} ${wlHide(total)}</span></p>`
    : `<p class="wlSum"><b>${wlHide(total)}</b><span>${g.kind === "limit" ? "is the limit, nothing entered yet" : "to save, nothing entered yet"}</span></p>`;
  /* a bar gives the share away, so it is empty while the amounts are hidden */
  const month = known && goal.id === hmBudget()?.id;
  const bar = month && wsSet().money ? `<div class="hmMon wlCh">${hmChart(hmMonth(goal))}</div>` : `<div class="wlBar"${wsSet().money ? "" : ' style="visibility:hidden"'}>${lfBarHtml(goal, s)}</div>`;
  const list = wlFacts(goal, s);
  const facts = list
    .map(([name, v, cls, money]) => wlFact(name, money ? wlHide(v) : esc(v), cls))
    .join("");
  const add =
    lfManual(g) && s.state !== "waiting"
      ? `<button type="button" class="tb pri" data-lf="logPop" data-id="${id}">${g.balance ? "Enter new balance" : g.kind === "limit" ? "Add spending" : "Add contribution"}</button>`
      : "";
  const panel = lfPanel("wl_" + goal.id.replace(/\W/g, "_"), {
    title: goal.name || "Money goal",
    mark: lfStateHtml(goal, s),
    body: `${lead}${bar}<div class="kpis lfKp wlK" style="--n:${list.length}">${facts}</div><p class="wlAct">${add}<button type="button" class="tb" data-lf="openGoal" data-id="${id}">Open goal with history</button></p>`,
    cls: "pLedger",
  });
  /* the state and the tips of the bar name amounts too */
  return lfMask(panel);
}

/* the last entries of all money goals together */
function wlRecent(goals) {
  const list = goals
    .flatMap((g) => lfEntries(g).map((e) => ({ ...e, goal: g })))
    .sort((a, b) => b.d.localeCompare(a.d))
    .slice(0, 12);
  const row = (e) => {
    const g = lfNowGoal(e.goal);
    return `<li><span class="tm">${lfDayText(e.d)}</span><b>${esc(e.note || e.goal.name)}${e.note ? `<small>${esc(e.goal.name)}</small>` : ""}</b><span class="wlAmt">${wlHide((g.balance || g.kind === "limit" || e.v < 0 ? "" : "+") + lfQtyTyped(g, e.v))}</span></li>`;
  };
  return lfPanel("wlRecent", {
    title: "Latest entries",
    body: list.length
      ? `<ul class="wsEv wlEv">${list.map(row).join("")}</ul>`
      : `<p class="lfQuiet">Nothing entered yet. Contributions and spending appear here with their day and note.</p>`,
  });
}
function wlBody() {
  const month = hmBudget()?.id,
    goals = wlGoals().sort((a, b) => (b.id === month) - (a.id === month));
  if (goals.length) return [goals.map(wlGoalPanel), [wlRecent(goals)]];
  const start = lfPanel("wlStart", {
    title: "Your first money goal",
    body: `<p class="wlIntro">Name what you save for, the amount and the date. This page then shows what you have, what remains and whether you are ahead of your plan.</p>
<p class="wlAct"><button type="button" class="tb pri" data-lf="wlNew" data-kind="total">Add a savings goal</button><button type="button" class="tb" data-lf="wlNew" data-kind="limit">Set a monthly spending limit</button></p>`,
    cls: "pLedger",
  });
  return [[start], []];
}
LF_ACT.wlNew = (b) => {
  const kind = b.dataset.kind === "limit" ? "limit" : "total";
  lfGoalForm(null, { kind, area: "finance", unit: "€", ...(kind === "limit" && { period: "month" }) });
};
wsAddPage({
  id: "ledger",
  label: PRODUCTS.ledger.name,
  render(el) {
    const cols = wlBody(),
      one = isPhone(),
      shown = wsSet().money,
      some = wlGoals().length > 0;
    const html = (one ? [cols.flat()] : cols).map((c) => `<div class="wsCol">${c.join("")}</div>`).join("");
    const acts = some
      ? `<button type="button" class="tb" data-lf="wsPeek" aria-pressed="${shown}">${shown ? "Hide amounts" : "Show amounts"}</button><button type="button" class="tb" data-lf="wlNew" data-kind="total">+ Add savings goal</button><button type="button" class="tb" data-lf="wlNew" data-kind="limit">+ Add spending limit</button>`
      : "";
    lfHtml(
      el,
      wsSubPage({ acts, body: `<div class="wsCols n${one ? 1 : 2}" data-keep="wlCols">${html}</div>` }),
    );
  },
});
