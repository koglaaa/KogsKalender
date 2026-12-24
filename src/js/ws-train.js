/* ---- Workspace: the page of Morrow Train ----
   There is no app for workouts yet. The page gathers what Morrow Plan already knows about training: the sessions in the
   calendar and the fitness goals. It keeps no data of its own; wsTraining() is in ws-today.js. */
const wtRow = (x, goals) =>
  `<li><span class="tm">${lfDayText(lfYmd(x.s))}</span><span>${esc(goals.get(x.g).name)}</span><small>${hmMs(x.s)}–${hmMs(x.e)}</small></li>`;
function wtBody() {
  const { goals, ask, ahead } = wsTraining(),
    list = [...goals.values()];
  const note = lfPanel("wtNote", {
    title: "Workouts",
    body: `<p class="lfQuiet">There is no app for exercises and weights yet. Sessions and training goals are kept here.</p>`,
  });
  if (!list.length) {
    const start = lfPanel("wtStart", {
      title: "No training goal yet",
      body: `<p class="lfQuiet">With a goal such as “gym, 3 times a week” this page shows your sessions and your week.</p><button type="button" class="tb pri" data-lf="wizard">Start the questions</button>`,
      cls: "pTrain",
    });
    return [[start], [note]];
  }
  const next = lfPanel("wtNext", {
    title: "Planned sessions",
    body: ahead.length ? `<ul class="wsEv">${ahead.slice(0, 6).map((x) => wtRow(x, goals)).join("")}</ul>` : `<p class="lfQuiet">No session planned in the calendar.</p>`,
    actions: `<button type="button" class="tb" data-lf="wsGo" data-to="week">Plan sessions</button>`,
    cls: "pTrain",
  });
  const open = ask.length
    ? lfPanel("wtAsk", { title: "Did you train?", body: `<ul class="wsEv">${ask.map((x) => wtRow(x, goals)).join("")}</ul><p class="lfQuiet">Choose the day marked “?” under This week to confirm it.</p>` })
    : "";
  const mine = lfPanel("wtGoals", {
    title: "Training goals",
    body: `<ul class="wsMny">${list.map((g) => `<li><button type="button" class="nm" data-lf="openGoal" data-id="${esc(g.id)}">${esc(g.name)}</button><span>${esc(lfFigures(g, lfStatsOf(g.id))[0])}</span></li>`).join("")}</ul>`,
  });
  return [[next, open, lfWeekPanel(list)], [mine, note]];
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
      `<div class="wsHead"><h2>${brandLogo("train")}</h2><span class="lfHr">${WS_NEW}</span></div>
<div class="wsBody" data-fit><div class="wsCols n${one ? 1 : 2}" data-keep="wtCols">${html}</div></div>`,
    );
  },
});
