/* ---- Workspace: the page of Morrow Train ----
   There is no app for workouts yet. The page gathers what Morrow Plan already knows about training: the sessions in the
   calendar and the fitness goals. It keeps no data of its own; wsTraining() is in ws-today.js. */
const wtRow = (x, goals, ask = false) => {
  const name = esc(goals.get(x.g).name),
    day = lfDayText(lfYmd(x.s));
  const answer = (yes, text) =>
    `<button type="button" class="tb" data-once data-lf="wtDone" data-id="${esc(x.id)}" data-yes="${yes}" aria-label="${text}: ${name}, ${day}">${text}</button>`;
  return `<li><span class="tm">${day}</span><span>${name}</span><small>${hmMs(x.s)}–${hmMs(x.e)}</small>${ask ? `<span class="wtYn">${answer(1, "Yes")}${answer("", "No")}</span>` : ""}</li>`;
};
LF_ACT.wtDone = (b) => lfConfirmSession(b.dataset.id, !!b.dataset.yes);
/* one line for each training goal of the running week: what is wanted, what stands in the calendar, what is done */
function wtWeek(list) {
  const week = lfWeekStart(lfToday()),
    end = lfAdd(week, 6),
    sessions = lfSessions();
  const row = (goal) => {
    const g = lfNowGoal(goal),
      t = lfWeekTarget(goal, week, lfModes()),
      done = lfTotalV(lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => e.d >= week && e.d <= end)),
      planned = sessions.filter((x) => x.g === goal.id && x.state === "planned" && x.e > Date.now() && lfYmd(x.s) <= end).length,
      later = goal.from > end ? `starts ${lfDM(goal.from)}` : "";
    const cells = later ? `<td colspan="3">${later}</td>` : `<td>${t.paused ? "paused" : esc(lfQty(g, t.target))}</td><td>${planned}</td><td><b>${lfNum(done)}</b></td>`;
    return `<tr><th scope="row"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(goal.id)}">${esc(goal.name)}</button></th>${cells}</tr>`;
  };
  return lfPanel("wtGoals", {
    title: "Training this week",
    sub: `${lfDM(week)} to ${lfDM(end)}`,
    actions: `<button type="button" class="tb pri" data-lf="wtPlanWeek">Plan sessions</button>`,
    body: `<table class="wtT"><thead><tr><th scope="col">Goal</th><th scope="col">Target</th><th scope="col">Scheduled</th><th scope="col">Done</th></tr></thead><tbody>${list.map(row).join("")}</tbody></table>`,
    cls: "pTrain",
  });
}
/* the week that the panel is about, although "Your next week" would open the next one from Thursday on */
LF_ACT.wtPlanWeek = () => {
  const week = lfWeekStart(lfToday()),
    other = nw && nw.week !== week && nw.status === "draft" && nw.ops.length ? nwSpanText(nw.week) : "";
  lfGo(lfHasView("week") ? "week" : "dash");
  if (!lfHasView("week")) return;
  nwOpenWeek(week);
  toast(`Sessions for this week, ${nwSpanText(week)}${other ? ` Your draft for ${other} is kept.` : ""}`);
};
function wtBody() {
  const { goals, ask, ahead } = wsTraining(),
    list = [...goals.values()];
  if (!list.length) {
    const start = lfPanel("wtStart", {
      title: "No training goal yet",
      body: `<p class="lfQuiet">With a goal such as “gym, 3 times a week” this page shows your sessions and your week.</p><button type="button" class="tb pri" data-lf="newGoal">Add a training goal</button>`,
      cls: "pTrain",
    });
    return [[start], []];
  }
  const next = ahead.length
    ? lfPanel("wtNext", {
        title: "Next sessions",
        body: `<ul class="wsEv">${ahead.slice(0, 6).map((x) => wtRow(x, goals)).join("")}</ul>`,
      })
    : "";
  const open = ask.length
    ? lfPanel("wtAsk", { title: "Did you train?", body: `<ul class="wsEv">${ask.map((x) => wtRow(x, goals, true)).join("")}</ul>` })
    : "";
  return [[wtWeek(list), open, next], [lfWeekPanel(list)]];
}
wsAddPage({
  id: "train",
  label: PRODUCTS.train.name,
  render(el) {
    const cols = wtBody(),
      one = isPhone();
    const html = (one ? [cols.flat()] : cols).map((c) => `<div class="wsCol">${c.join("")}</div>`).join("");
    lfHtml(
      el,
      wsSubPage({ body: `<div class="wsCols n${one ? 1 : 2}" data-keep="wtCols">${html}</div>` }),
    );
  },
});
