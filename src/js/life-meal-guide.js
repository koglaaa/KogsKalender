/* ---- Plan my meals: the Guide, the panel on the right of the week ----

   Three ways over one draft (life-meal-draft.js). "Plan for me" shows one plan with its reasons, "Plan with me" asks only
   what is not known yet, "I'll plan myself" helps with single meals. All three end in the check (life-meal-apply.js).
     mgSide(ctx)      the right column: the tabs Guide, Recipes, Prep and the open one
     MG_ASK           the questions in their order: {id, when(d) → is it needed, card(d) → html} */
const mgBtn = (lf, label, small = "", data = {}, cls = "") => nwBtn(lf, label, small, data, cls);
const mgCard = (title, text, body) =>
  `<section class="nwC mgC" tabindex="-1" aria-labelledby="mgCt"><h3 id="mgCt">${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}${body}</section>`;
const mgList = (list) => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list.at(-1));
const MG_NUM = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const mgWord = (n) => MG_NUM[n] || String(n);
const mgCap = (s) => s[0].toUpperCase() + s.slice(1);
const mgWd = (d) => LF_WEEKDAYS[lfParse(d).getDay()];
const mgSpan = (s, e) => `${lfDayText(lfYmd(s))} ${lwHm(s)}–${lwHm(e)}`;
const mgHome = (day) => (day?.home ? `${day.est ? "about " : ""}${lwHm(day.home)}` : "");
/* "Mon, Tue and Thu" for slot keys */
const mgDaysOf = (keys) => mgList([...new Set(keys.map((k) => mgWd(mpDayOf(k))))]);

/* ---------- the right column ---------- */
const MG_TABS = [
  ["week", "Week"],
  ["guide", "Plan"],
  ["recipes", "Recipes"],
  ["prep", "Preparation"],
];
/* beside each other the week has the whole height for itself, so the dishes have their own tab. In one column they stand below it */
const mgBeside = () => matchMedia("(min-width: 901px)").matches;
/* the panel can be put away for a wider week; the device remembers it */
const MG_SIDE_KEY = "todo-meals-side";
function mgShut() {
  try {
    return mgBeside() && localStorage.getItem(MG_SIDE_KEY) === "1";
  } catch {
    return false;
  }
}
function mgSetShut(on) {
  try {
    if (on) localStorage.setItem(MG_SIDE_KEY, "1");
    else localStorage.removeItem(MG_SIDE_KEY);
  } catch (e) {
    console.error(e);
  }
}
LF_ACT.mgSideToggle = () => {
  mgSetShut(!mgShut());
  lfDraw();
  document.querySelector("#life .mgSideBtn")?.focus({ preventScroll: true });
};
function mgSide(ctx) {
  /* in one column the week has said it all above */
  const list = MG_TABS.filter(([id]) => id !== "week" || mgBeside());
  if (!list.some(([id]) => id === mg.tab)) mg.tab = list[0][0];
  if (mgShut())
    return `<button type="button" class="tb mgSideBtn shut" data-lf="mgSideToggle" aria-expanded="false" title="Show the panel"><i aria-hidden="true">‹</i><span>Week and recipes</span></button>`;
  const tabs = list
    .map(
      ([id, label]) =>
        `<button type="button" class="chip" data-lf="mgTab" data-tab="${id}" aria-pressed="${mg.tab === id}">${label}</button>`,
    )
    .join("");
  const body =
    (mgBeside() && mwPanel(ctx)) ||
    { week: mwWeekPanel, guide: mgGuidePanel, recipes: lmvRecipePanel, prep: mgBeside() ? mwPrepPanel : mgPrepPanels }[
      mg.tab
    ](ctx);
  const shut = mgBeside()
    ? `<button type="button" class="tb mgSideBtn" data-lf="mgSideToggle" aria-expanded="true" aria-label="Hide the panel" title="Hide the panel: a wider week">›</button>`
    : "";
  return `<div class="mgHead"><div class="dkgrp lfVs mgTabs" role="group" aria-label="Right side">${tabs}</div>${shut}</div>${body}`;
}
function mgShow(tab) {
  mgSetShut(false);
  mg.tab = tab === "cook" ? "prep" : tab;
  mg.sel = mg.rec = "";
  mg.swap = false;
  if (tab !== "recipes") mg.slot = "";
  lfDraw();
}
LF_ACT.mgTab = (b) => mgShow(b.dataset.tab);

function mgGuidePanel() {
  const d = mg.d,
    on = mgOn(d);
  const undo = on
    ? `<button type="button" class="tb mgU" data-lf="mgUndo" aria-label="Undo" title="Undo"${mg.undo.length ? "" : " disabled"}>↶</button><button type="button" class="tb mgU" data-lf="mgRedo" aria-label="Redo" title="Redo"${mg.redo.length ? "" : " disabled"}>↷</button>`
    : "";
  return lfPanel("mgGuideP", {
    title: "Plan my meals",
    sub: on ? "Draft, autosaved" : "",
    actions: undo,
    body: mgGuideHtml(d),
    cls: "lfGrow mgGuide",
  });
}
function mgGuideHtml(d) {
  if (lfAdd(mg.mon, 6) < lfToday()) return mgCard("This week is over", "Go to a later week to plan its meals.", "");
  if (d.status === "saved") return mgSavedHtml(d);
  if (!d.way) return mgStartHtml(d);
  const ways = `<div class="dkgrp mgWays" role="group" aria-label="How to plan">${MG_WAYS.map(([v, label]) => `<button type="button" class="chip" data-lf="mgWay" data-way="${v}" aria-pressed="${d.way === v}">${label}</button>`).join("")}</div>`;
  if (d.step === "check") return ways + mgCheckHtml(d);
  if (d.step.startsWith("one:")) return ways + mgAskHtml(d, d.step.slice(4), true);
  if (d.step === "compare") return ways + mgCompareHtml(d);
  if (d.way === "guided") return ways + mgAskHtml(d, d.step || mgNext(d));
  return ways + (d.way === "self" ? mgSelfHtml(d) : mgPlanHtml(d));
}

/* ---------- start ---------- */
/* which evenings leave little time, before anything is planned */
function mgHard() {
  const p = mgPrefs(),
    pool = mpPool(mgRecipes(p), p).ok;
  return mgDinners()
    .map((key) => ({ key, day: mgDay(mpDayOf(key)) }))
    .filter((x) => x.day)
    .map((x) => ({ ...x, ev: mpEvening(x.day, pool, p, mpOccOf(x.key)) }));
}
function mgStartHtml(d) {
  const slots = mgSlots(d),
    dinners = mgHard(),
    hard = dinners.filter((x) => ["tight", "busy", "impossible"].includes(x.ev.level));
  const recipes = lmvRecipes().length;
  const open = slots.length ? [] : mwOpenKeys();
  const text = !recipes
    ? "Add a few recipes in Morrow Table first, so that there is something to plan with."
    : open.length
      ? `${mgCap(lfCount(open.length, "meals"))} without a plan: ${mgList(open.slice(0, 3).map((k) => `${mgWd(mpDayOf(k))} ${mpOccOf(k)}`))}${open.length > 3 ? ` and ${open.length - 3} more` : ""}.`
      : !slots.length
        ? "To plan more days or to change the week, choose how."
        : `${lfCount(slots.length, "meals")} to plan on ${mgDaysOf(slots)}. ${
            hard.length
              ? `${mgDaysOf(hard.map((x) => x.key))} ${hard.length === 1 ? "leaves" : "leave"} little time to cook.`
              : dinners.length
                ? "There is time to cook every evening."
                : ""
          }`;
  const ways = MG_WAYS.map(([v, label, does], i) =>
    mgBtn("mgWay", label, does, { way: v }, i ? "mgW" : "mgW pri"),
  ).join("");
  const add = `<button type="button" class="nwA pri" data-lf="wtTab" data-page="cook"><b>Open Recipes</b></button>`;
  return (
    mgCard(
      recipes && !slots.length && !open.length ? "Every meal is planned" : "How do you want to plan this week?",
      text,
      `<div class="nwAs">${recipes ? ways : add}</div>`,
    ) + mgDaysHtml(dinners)
  );
}
/* the evenings with the time at home; every guess can be opened */
/* where the day is spent, and what the kitchen there allows */
const mgPlaceText = (day) =>
  day.trip && !mg.d.home[day.d]
    ? mpClean(day.trip.name)
    : day.home
      ? "home " + mgHome(day)
      : day.empty
        ? "nothing planned"
        : "at home";
const mgKitchenText = (day) =>
  day.kitchen === "ask"
    ? "Confirm kitchen"
    : { full: day.trip ? "full kitchen" : "", reheat: "only warm up", provided: "meals there", none: "no kitchen" }[
        day.kitchen
      ] || "";
const MG_LEVEL = {
  easy: "time to cook",
  tight: "little time",
  busy: "too late to cook",
  impossible: "no time",
  off: "kitchen not known",
};
function mgLevelText(x) {
  if (x.ev.level === "off")
    return x.day.kitchen === "ask" ? "is there a kitchen?" : MG_KITCHEN[x.day.kitchen]?.toLowerCase() || MG_LEVEL.off;
  return MG_LEVEL[x.ev.level];
}
function mgDaysHtml(list) {
  if (!list.length) return "";
  const row = (x) =>
    `<li><button type="button" class="mgDay" data-lf="mgHomePop" data-d="${mpDayOf(x.key)}"><b>${esc(lfDayText(mpDayOf(x.key)))}</b><span>${esc(mgPlaceText(x.day))}${x.day.trip && x.day.kitchen === "full" ? ", full kitchen" : ""}</span><em class="l-${x.ev.level}">${esc(mgLevelText(x))}</em></button></li>`;
  return `<div class="mgDays"><h4>Your evenings</h4><ul>${list.map(row).join("")}</ul><p class="lfQuiet">Click a day to see why, or to correct it.</p></div>`;
}
LF_ACT.mgWay = (b) => {
  const { way } = b.dataset,
    cal = nwCal();
  if (way !== "self" && !cal.ok && !cal.off) return toast("Your calendar is still being read. Try again in a moment.");
  mg.tab = "guide";
  const open = mwOpenKeys();
  mgDo((d) => {
    const first = !d.way;
    /* nothing left on the usual days: then it is about the other empty meals of the week */
    if (first && !mgSlots(d).length) for (const k of open) d.where[k] = "home";
    d.way = way;
    d.status = "draft";
    /* what is there already stays: only gaps are filled when the way changes */
    if (way === "auto") mgPlanInto(d, { gaps: !first });
    if (way === "guided") mgPlanInto(d, { gaps: !first });
    if (way === "self") mgTidy(d);
    d.step = way === "guided" ? mgNext(d) : "";
  });
};

/* ---------- the plan and its reasons ---------- */
/* evenings of the plan in words, taken from the calendar */
function mgWhy(d) {
  const all = mgHard().filter((x) => d.plan[x.key]),
    late = all.filter((x) => ["tight", "busy", "impossible"].includes(x.ev.level)),
    easy = all.filter((x) => x.ev.level === "easy"),
    out = [];
  for (const x of late.slice(0, 3)) {
    const { day } = x,
      name = mgWd(day.d);
    if (day.home)
      out.push(`${name}: home at ${mgHome(day)}${day.train ? `, ${day.train.name} at ${lwHm(day.train.s)}` : ""}.`);
    else if (day.train) out.push(`${name}: ${day.train.name} at ${lwHm(day.train.s)}.`);
    else out.push(`${name}: ${x.ev.level === "tight" ? "only few recipes fit" : "no recipe fits in time"}.`);
  }
  if (late.length > 3) out.push(`${mgDaysOf(late.slice(3).map((x) => x.key))}: little time too.`);
  const away = all.filter((x) => x.day.trip && x.day.kitchen === "full");
  if (away.length)
    out.push(
      `${mgDaysOf(away.map((x) => x.key))}: ${mpClean(away[0].day.trip.name)}, with a full kitchen as you said.`,
    );
  if (easy.length) out.push(`${mgDaysOf(easy.map((x) => x.key))}: time to cook.`);
  return out;
}
function mgHead(d) {
  const prep = Object.values(d.plan).filter((m) => m.kind === "prep").length,
    extra = Object.entries(d.plan).filter(([, m]) => m.kind === "extra"),
    n = Object.keys(d.plan).filter((k) => mpOccOf(k) !== "breakfast").length;
  if (d.sessions.length)
    return `Prepare ${mgWord(prep)} ${prep === 1 ? "dinner" : "dinners"} on ${mgList(d.sessions.map((s) => NW_DAY_NAMES[lfParse(s.d).getDay()]))}`;
  if (extra.length) return `Cook extra for ${mgDaysOf(extra.map(([k]) => k))}`;
  if (!n) return Object.keys(d.plan).length ? "Breakfast is planned" : "Nothing planned yet";
  return Object.values(d.plan).some((m) => m.kind === "stock")
    ? "Use what is ready, cook the rest fresh"
    : "Cook fresh, no cooking ahead";
}
const mgPortionsOf = (s) => lfSum(s.dishes.map((x) => x.portions));
function mgSesHtml(s, more = "") {
  const facts = [
    lfCount(mgPortionsOf(s), "portions"),
    s.dishes.length === 1 ? "1 dish" : s.dishes.length + " dishes",
  ].join(" · ");
  return `<div class="mgSes" data-ses="${esc(s.id)}"><b>${esc(mgSpan(s.s, s.e))}</b><span>${esc(s.dishes.map((x) => `${x.name} × ${x.portions}`).join(", "))}</span><small>For ${esc(mgList(s.slots.map((k) => lfDayText(mpDayOf(k)).replace(/ .*/, "") + (mpOccOf(k) === "dinner" ? "" : " " + mpOccOf(k)))))} · ${facts}</small>${more}</div>`;
}
const mgSesActs = (s) =>
  `<span class="mgSa"><button type="button" class="tb lmvMini" data-lf="mgSesTime" data-id="${esc(s.id)}">Change the time</button><button type="button" class="tb lmvMini" data-lf="mgSesDrop" data-id="${esc(s.id)}">Remove</button></span>`;
/* what is still open, with the reason of the engine, or what is missing to go on */
function mgOpenHtml(d) {
  if (!d.open.length) return "";
  const row = (x) =>
    `<li><button type="button" class="mgDay" data-lf="mgPick" data-slot="${esc(x.key)}"><b>${esc(lfDayText(mpDayOf(x.key)))}</b><span>${LMV_MEAL_NAMES[mpOccOf(x.key)].toLowerCase()}${x.why ? ": " + esc(x.why) : ""}</span><em>choose</em></button></li>`;
  return `<div class="mgDays"><h4>${lfCount(d.open.length, "meals")} still to plan</h4><ul>${d.open.map(row).join("")}</ul></div>`;
}
/* the trips whose kitchen nobody has told yet, when a planned meal depends on it */
const mgKitchens = (d) =>
  mgKnown().trips.filter((t) => t.days.some((x) => !mgKitchenOf(d, x, t) && mgSlots(d).some((k) => mpDayOf(k) === x)));
/* the answer only matters when cooking ahead is worth a thought */
const mgKeepsAsk = () => mgResult().asks.includes("keeps") && (mg.d.strat === "prep" || mgResult().hard.length > 1);
/* what would make a better plan possible: one hint at a time */
function mgHint(d) {
  const p = mgPrefs(),
    slots = mgSlots(d),
    trip = mgKitchens(d)[0];
  if (trip)
    return `<div class="mgHint"><span><b>${esc(trip.name)}</b>: will there be a kitchen?</span><button type="button" class="tb" data-lf="mgOne" data-q="kitchen">Answer</button></div>`;
  if (slots.some((k) => mpOccOf(k) === "breakfast") && !mpPool(mgRecipes(p), p, "breakfast").ok.length)
    return mgBreakfastOffer();
  if (mgKeepsAsk() && !d.declined)
    return `<div class="mgHint"><span>How long do your dishes keep? Only then can they be cooked for more than the next day.</span><button type="button" class="tb" data-lf="mgKeeps">Say how long</button></div>`;
  return "";
}
function mgUsualHtml(d) {
  const usual = mgLearned().strat;
  return usual && !d.strat && mg.res?.options.find((o) => o.id === d.got)?.strat === usual.v
    ? `<p class="lfQuiet">You did it this way in ${usual.n} of your last ${usual.of} weeks.</p>`
    : "";
}
function mgPlanHtml(d) {
  const why = mgWhy(d),
    n = Object.keys(d.plan).length,
    other = mgResult().options.length > 1;
  const ses = d.sessions.map((s) => mgSesHtml(s, mgSesActs(s))).join("");
  const shop = n ? mgShopLine(d) : "";
  const acts = [
    n ? mgBtn("mgCheck", "Check the plan", "then save it", {}, "pri") : "",
    d.sessions.length
      ? mgBtn("mgFresh", "Don't cook ahead", "cook fresh this week", {})
      : !d.declined
        ? ""
        : mgBtn("mgAhead", "Cook ahead after all", "", {}),
    other ? mgBtn("mgCompare", "Compare plans", lfCount(mgResult().options.length, "plans")) : "",
    mgBtn("mgAnew", "Suggest other recipes", "locked meals stay"),
    mgBtn("mgOne", "Change days and meals", "", { q: "days" }),
  ].join("");
  return `${mgCard(
    mgHead(d),
    why.join(" "),
    `${ses}${d.notes.map((x) => `<p class="mgNote">${esc(x)}</p>`).join("")}${shop ? `<p class="mgNote">${esc(shop)}</p>` : ""}${mgUsualHtml(d)}<div class="nwAs">${acts}</div>`,
  )}${mgHint(d)}${mgOpenHtml(d)}${mgDaysHtml(mgHard())}`;
}
LF_ACT.mgCheck = () => mgDo((d) => (d.step = "check"), { quiet: true });
LF_ACT.mgBack = () =>
  mgDo(
    (d) => (d.step = d.way === "guided" && d.step !== "check" ? mgPrev(d) : d.way === "guided" ? mgAsks(d).at(-1) : ""),
    { quiet: true },
  );
LF_ACT.mgCompare = () => mgDo((d) => (d.step = "compare"), { quiet: true });
LF_ACT.mgOne = (b) => {
  mg.tab = "guide";
  mgDo((d) => (d.step = "one:" + b.dataset.q), { quiet: true });
};
LF_ACT.mgDone = () => mgDo((d) => (d.step = d.way === "guided" ? mgNext(d) : ""), { quiet: true });
LF_ACT.mgFresh = () =>
  mgAnswer("prep", (d) => {
    Object.assign(d, { declined: true, strat: "fresh", pick: "", cover: null, ses: null, ses2: null });
    /* a locked prepared meal cannot stay without its session */
    for (const [k, m] of Object.entries(d.plan)) if (m.kind === "prep") delete d.plan[k];
  });
LF_ACT.mgAhead = () => mgAnswer("prep", (d) => Object.assign(d, { declined: false, strat: "prep", pick: "" }));
LF_ACT.mgAnew = () =>
  mgDo((d) => {
    d.seed++;
    mgPlanInto(d);
  });

/* ---------- comparing ---------- */
const MG_KIND_TEXT = {
  fresh: ["Cook fresh", "Every dinner is cooked on its day."],
  extra: ["Cook extra", "A bigger dinner on a free evening also covers the next one."],
  prep: ["Cook ahead", "One cooking session covers the evenings with little time."],
};
function mgCompareHtml(d) {
  const { options } = mgResult(),
    top = Math.max(...options.map((o) => o.m.week));
  const cols = [
    ["Separate cooking session", (m) => (m.session ? effTxt(m.session) : "none")],
    ["Work on the days", (m) => effTxt(m.week) || "none"],
    ["Different dishes", (m) => String(m.dishes)],
    ["Later than you like", (m) => (m.late + m.quick ? lfCount(m.late + m.quick, "dinners") : "none")],
    ["To buy", (m) => lfCount(m.buy, "ingredients")],
    ["Not planned", (m) => (m.none ? lfCount(m.none, "meals") : "none")],
  ];
  const head = options.map((o) => `<th scope="col">${MG_KIND_TEXT[o.strat][0]}</th>`).join(""),
    rows = cols
      .map(
        ([label, f]) =>
          `<tr><th scope="row">${label}</th>${options.map((o) => `<td>${esc(f(o.m))}</td>`).join("")}</tr>`,
      )
      .join(""),
    use = options
      .map(
        (o) =>
          `<td>${o.id === d.got ? '<span class="mgIn">In your draft</span>' : `<button type="button" class="tb" data-lf="mgUse" data-id="${o.id}">Use this</button>`}</td>`,
      )
      .join("");
  /* time that only moves from the week to the weekend is not time saved */
  const ahead = options.find((o) => o.m.session && top > o.m.week),
    moved = ahead
      ? `Cooking ahead takes ${effTxt(top - ahead.m.week)} of work off your weekdays. It needs ${effTxt(ahead.m.session)} on ${mgList(ahead.sessions.map((s) => lfDayText(s.d)))}`.replace(
          /\.?$/,
          ".",
        )
      : "";
  const noStore =
    !ahead && mgResult().asks?.includes("keeps")
      ? "Cooking on one day for several is not in the comparison, because most of your recipes do not say how long they keep. Enter it at the recipe under “Keeps”."
      : "";
  return (
    mgCard(
      "Compare plans",
      "All of them are for the same meals, with warming up and cleaning.",
      `<div class="mgCmpW"><table class="mgCmp"><thead><tr><td></td>${head}</tr></thead><tbody>${rows}<tr><td></td>${use}</tr></tbody></table></div>${moved || noStore ? `<p class="mgNote">${moved || noStore}</p>` : ""}<ul class="mgKinds">${options.map((o) => `<li><b>${MG_KIND_TEXT[o.strat][0]}</b> ${esc(o.sessions.length ? mgSpan(o.sessions[0].s, o.sessions[0].e) + ". " : "")}${MG_KIND_TEXT[o.strat][1]}</li>`).join("")}</ul>`,
    ) + `<div class="mgNav"><button type="button" class="tb" data-lf="mgDone">Back to the plan</button></div>`
  );
}
LF_ACT.mgUse = (b) =>
  mgDo((d) => {
    const o = mgResult().options.find((x) => x.id === b.dataset.id);
    if (!o) return;
    d.pick = o.id;
    d.declined = false;
    mgTake(d, o);
    d.step = d.way === "guided" ? mgNext(d) : "";
  });

/* ---------- by hand ---------- */
function mgSelfHtml(d) {
  const n = Object.keys(d.plan).length,
    slots = mgSlots(d),
    ses = d.sessions.map((s) => mgSesHtml(s, mgSesActs(s))).join("");
  const acts = [
    n ? mgBtn("mgCheck", "Check the plan", lfCount(n, "meals"), {}, "pri") : "",
    d.open.length ? mgBtn("mgFill", "Plan the rest for me", `${lfCount(d.open.length, "meals")}, yours stay`) : "",
    mgBtn("mgOne", "Add a cooking session", "for several days", { q: "when" }),
    mgBtn("mgOne", "Change days and meals", "", { q: "days" }),
  ].join("");
  return `${mgCard(
    slots.length ? "Click a meal in the week" : "Every chosen meal is planned",
    slots.length ? "Recipes that fit your time that day are shown first. You can also drag a recipe onto a day." : "",
    `${ses}<div class="nwAs">${acts}</div>`,
  )}${mgHint(d)}${mgOpenHtml(d)}`;
}
LF_ACT.mgFill = () => mgReplan({ gaps: true });
/* a slot is chosen: the recipes on the right are for it */
function mgPickSlot(key) {
  mgSetShut(false);
  mg.sel = mg.rec = "";
  mg.swap = false;
  mg.slot = key;
  mg.tab = "recipes";
  lfPopClose();
  lfDraw();
}
LF_ACT.mgPick = (b) => mgPickSlot(b.dataset.slot);

/* ---------- the questions ---------- */
const MG_WHERE = {
  home: "At home",
  packed: "Take along",
  out: "Eat out",
  provided: "Provided",
  skip: "Skip",
  open: "Not sure",
};
const MG_KITCHEN = {
  full: "Full kitchen",
  reheat: "Only warming up",
  provided: "Meals are provided",
  none: "No kitchen",
};
const mgAhead = (d) => d.strat === "prep" || (d.sessions.length > 0 && !d.declined);
const MG_ASK = [
  { id: "days", card: mgAskDays },
  { id: "where", card: mgAskWhere },
  { id: "home", when: (d) => mgUnsure(d).length, card: mgAskHome },
  { id: "kitchen", when: (d) => d.ans.kitchen || mgKitchens(d).length, card: mgAskKitchen },
  { id: "prep", when: () => mgDinners().length > 1, card: mgAskPrep },
  { id: "when", when: mgAhead, card: mgAskWhen },
  { id: "cover", when: mgAhead, card: mgAskCover },
  { id: "variety", when: (d) => mgAhead(d) && (d.cover || d.sessions[0]?.slots || []).length > 1, card: mgAskVariety },
  { id: "rest", when: (d) => mgSlots(d).some((k) => mpOccOf(k) === "breakfast"), card: mgAskRest },
];
/* evenings where the time at home is a guess that matters: other recipes fit when it is wrong by an hour */
function mgUnsure(d) {
  const p = mgPrefs(),
    pool = mpPool(mgRecipes(p), p).ok;
  return mgDinners().filter((k) => {
    const day = mgDay(mpDayOf(k));
    if (!day || day.kitchen !== "full" || (!day.est && !d.home[day.d]) || !day.home) return !!d.home[mpDayOf(k)];
    const later = {
      ...day,
      free: day.free.map((f) => (Math.abs(f.s - day.home) < LW_MIN ? { ...f, s: f.s + 60 * LW_MIN } : f)),
    };
    return mpEvening(day, pool, p).level !== mpEvening(later, pool, p).level;
  });
}
const mgAsks = (d) => MG_ASK.filter((q) => !q.when || q.when(d)).map((q) => q.id);
const mgNext = (d, after = "") => {
  const ids = mgAsks(d),
    i = after ? ids.indexOf(after) : -1;
  return ids.slice(i + 1).find((id) => !d.ans[id]) || ids.find((id) => !d.ans[id]) || "check";
};
const mgPrev = (d) => {
  const ids = mgAsks(d),
    i = ids.indexOf(d.step);
  return ids[Math.max(0, i - 1)];
};
/* single: one question opened from a finished plan, with "Done" instead of the row of questions */
function mgAskHtml(d, id, single = false) {
  const q = MG_ASK.find((x) => x.id === id);
  if (!q) return mgPlanHtml(d);
  const ids = mgAsks(d),
    i = ids.indexOf(id);
  const top = single ? "" : `<p class="mgStep"><span>Question ${i + 1} of ${ids.length}</span></p>`;
  const nav = single
    ? `<div class="mgNav"><button type="button" class="tb pri" data-lf="mgDone">Done</button></div>`
    : `<div class="mgNav">${i > 0 ? `<button type="button" class="tb" data-lf="mgBack">Back</button>` : ""}<span class="lfSp"></span><button type="button" class="tb pri" data-lf="mgSkipAsk" data-q="${id}">Next</button></div>`;
  return top + q.card(d) + nav;
}
/* what is shown is taken as it is */
LF_ACT.mgSkipAsk = (b) =>
  mgDo((d) => ((d.ans[b.dataset.q] = true), (d.step = mgNext(d, b.dataset.q))), { quiet: true });
const mgSwitch = (lf, label, on, data = {}, off = false) =>
  `<button type="button" class="nwCh mgCh" data-lf="${lf}"${lfData(data)} aria-pressed="${on}"${off ? " disabled" : ""}><b>${esc(label)}</b></button>`;
const mgStay = (change) =>
  mgDo((d) => {
    change(d);
    if (d.way !== "self") mgPlanInto(d);
    else mgTidy(d);
  });

/* days, and which meals */
const MG_DAYSETS = [
  ["Mon–Thu", [1, 2, 3, 4]],
  ["Mon–Fri", [1, 2, 3, 4, 5]],
  ["Whole week", [1, 2, 3, 4, 5, 6, 0]],
];
function mgAskDays(d) {
  const all = lmvDays(mg.mon),
    today = lfToday(),
    set = (list) => all.filter((x) => list.includes(lfParse(x).getDay())),
    same = (list) => set(list).join() === d.days.filter((x) => all.includes(x)).join();
  const fri = all[4] + ".dinner",
    friOnly = !d.days.includes(all[4]) && d.where[fri] === "home";
  return mgCard(
    "Which days should be planned?",
    "Days that are not chosen stay free. What is already planned there stays.",
    `<div class="mgRow">${MG_DAYSETS.map(([label, list]) => mgSwitch("mgDaySet", label, same(list), { set: list.join() })).join("")}</div><div class="mgRow days">${all.map((x) => mgSwitch("mgDayOne", mgWd(x), d.days.includes(x), { d: x }, x < today)).join("")}</div>${
      d.days.includes(all[4])
        ? ""
        : `<div class="mgRow">${mgSwitch("mgFri", "Only dinner on Friday", friOnly, { slot: fri }, all[4] < today)}</div>`
    }<h4>Which meals?</h4><div class="mgRow">${LM_MEALS.map((m) => mgSwitch("mgMealOn", LMV_MEAL_NAMES[m], d.meals.includes(m), { m })).join("")}</div><p class="lfQuiet">${mgCap(lfCount(mgSlots(d).length, "meals"))} to plan.</p>`,
  );
}
LF_ACT.mgDaySet = (b) =>
  mgStay(
    (d) => (d.days = lmvDays(mg.mon).filter((x) => b.dataset.set.split(",").map(Number).includes(lfParse(x).getDay()))),
  );
LF_ACT.mgDayOne = (b) =>
  mgStay((d) => (d.days = lmvDays(mg.mon).filter((x) => d.days.includes(x) !== (x === b.dataset.d))));
LF_ACT.mgFri = (b) =>
  mgStay((d) =>
    d.where[b.dataset.slot] === "home" ? delete d.where[b.dataset.slot] : (d.where[b.dataset.slot] = "home"),
  );
LF_ACT.mgMealOn = (b) => mgStay((d) => (d.meals = LM_MEALS.filter((m) => d.meals.includes(m) !== (m === b.dataset.m))));

/* where: day × meal */
function mgAskWhere(d) {
  const today = lfToday(),
    days = lmvDays(mg.mon).filter(
      (x) => x >= today && (d.days.includes(x) || LM_MEALS.some((m) => d.where[x + "." + m])),
    ),
    covered = lmvProposals(mg.mon),
    week = lmvWeek("_mw_" + mg.key);
  const cell = (key) => {
    if (week.slots[key]) return '<span class="lfQuiet">planned</span>';
    const now = covered.has(key) && !d.where[key] ? "out" : mgWhere(key, d) || "open";
    return `<select class="lfSel" data-lfc="mgWhere" data-slot="${esc(key)}" aria-label="${esc(lmvSlotName(key))}">${lfOptions(Object.entries(MG_WHERE), now)}</select>`;
  };
  return mgCard(
    "Where will you eat?",
    "Meals at home and food you take along are planned. The others stay out. “Provided” means that food is there, for example at an event.",
    `<div class="mgGrid"><span></span>${LM_MEALS.map((m) => `<b>${LMV_MEAL_NAMES[m]}</b>`).join("")}${days.map((x) => `<b title="${esc(lfDayText(x))}">${esc(mgWd(x))}</b>${LM_MEALS.map((m) => cell(x + "." + m)).join("")}`).join("")}</div>`,
  );
}
LF_ACT.mgWhere = (f) => mgStay((d) => (d.where[f.dataset.slot] = f.value));

/* when home */
const mgTimeOpts = (from, to, step = 15) =>
  Array.from({ length: Math.floor(((to - from) * 60) / step) + 1 }, (_, i) =>
    lwHm(lwAt("2026-01-01", from * 60 + i * step)),
  );
function mgHomeSel(d, x) {
  const own = d.home[x.d],
    guess = x.home ? lwHm(x.home) : "",
    list = [...new Set([...mgTimeOpts(12, 23), ...(own ? [own] : [])])].sort();
  return `<select class="lfSel" data-lfc="mgHomeAt" data-d="${x.d}" aria-label="At home on ${esc(lfDayText(x.d))}">${lfOptions([["", own ? "from the calendar" : guess ? "about " + guess : "at home all day"], ...list.map((t) => [t, t])], own || "")}</select>`;
}
function mgAskHome(d) {
  const days = mgUnsure(d).map((k) => mgDay(mpDayOf(k)));
  return mgCard(
    "When will you be home?",
    "The calendar does not say enough about these days, and it changes what you can cook.",
    `<ul class="mgLines">${days.map((x) => `<li><span><b>${esc(lfDayText(x.d))}</b><small>${esc(x.why.join(" "))}</small></span>${mgHomeSel(d, x)}</li>`).join("")}</ul>`,
  );
}
const mgOnlyDay = (day, change) =>
  mgDo((d) => {
    change(d);
    mg.known = null;
    if (!d.way) return;
    if (d.way === "self") mgTidy(d);
    else mgPlanInto(d, { only: [day] });
  });
LF_ACT.mgHomeAt = (f) => {
  lfPopClose();
  mgOnlyDay(f.dataset.d, (d) => (f.value ? (d.home[f.dataset.d] = f.value) : delete d.home[f.dataset.d]));
};
/* the same for one day, from the week and from the list of evenings; asked where an event is, it is remembered by its name */
LF_ACT.mgHomePop = (b) => {
  const x = mgDay(b.dataset.d);
  if (!x) return;
  const asked = x.events.filter(
    (e) => !e.own && !e.place.train && e.place.at !== "way" && (!e.place.sure || e.place.said),
  );
  const places = [...new Map(asked.map((e) => [mpNameKey(e.name), e])).entries()]
    .slice(0, 3)
    .map(
      ([key, e]) =>
        `<div class="mgPl"><span>${esc(mpClean(e.name))} is</span><select class="lfSel" data-lfc="mgPlace" data-name="${esc(key)}" aria-label="Where is ${esc(mpClean(e.name))}">${lfOptions(
          [
            ["", "not said"],
            ["home", "at home"],
            ["away", "away from home"],
          ],
          e.place.said ? e.place.at : "",
        )}</select></div>`,
    )
    .join("");
  lfPop(
    b,
    `<h4>${esc(lfDayText(x.d))}</h4><p class="lmvHint">${esc(x.why.join(" "))}</p><label class="mgPl"><span>I am home at</span>${mgHomeSel(mg.d, x)}</label><label class="mgPl"><span>Kitchen</span><select class="lfSel" data-lfc="mgKitchenAt" data-d="${x.d}">${lfOptions([...(x.kitchen === "ask" ? [["", "not said"]] : []), ...Object.entries(MG_KITCHEN)], x.kitchen === "ask" ? "" : x.kitchen)}</select></label>${places ? `<div class="lmvSec">Remembered for every week</div>${places}` : ""}`,
    lfDayText(x.d),
  );
};
LF_ACT.mgKitchenAt = (f) => {
  lfPopClose();
  mgOnlyDay(f.dataset.d, (d) => mgKitchenSet(d, f.dataset.d, f.value));
};
LF_ACT.mgPlace = async (f) => {
  const places = { ...mgPrefs().places };
  if (f.value) places[f.dataset.name] = f.value;
  else delete places[f.dataset.name];
  lfPopClose();
  if (!(await mgPrefSave({ places }))) return;
  mg.known = null;
  if (mgOn() && mg.d.way !== "self") mgReplan();
  else lfDraw();
};

/* a kitchen on a trip */
function mgAskKitchen(d) {
  const trips = mgKnown().trips.filter((t) =>
    t.days.some((x) => mgSlots(d).some((k) => mpDayOf(k) === x) || mgKitchenOf(d, x, t)),
  );
  const one = (t) => {
    const days = t.days.filter((x) => lmvDays(mg.mon).includes(x) && x >= lfToday()),
      said = (x) => mgKitchenOf(d, x, t),
      now = days.every((x) => said(x) === said(days[0])) ? said(days[0]) : "";
    return `<h4>${esc(t.name)}, ${esc(mgList([...new Set([days[0], days.at(-1)])].map(lfDayText)).replace(" and ", " to "))}</h4><div class="mgRow">${Object.entries(
      MG_KITCHEN,
    )
      .map(([v, label]) => mgSwitch("mgKitchen", label, now === v, { v, days: days.join() }))
      .join("")}</div>${
      days.length > 1
        ? `<details class="mgBy" data-keep="mgBy"><summary>Choose for each day</summary><ul class="mgLines">${days.map((x) => `<li><span><b>${esc(lfDayText(x))}</b></span><select class="lfSel" data-lfc="mgKitchenAt" data-d="${x}" aria-label="Kitchen on ${esc(lfDayText(x))}">${lfOptions([["", "not said"], ...Object.entries(MG_KITCHEN)], said(x))}</select></li>`).join("")}</ul></details>`
        : ""
    }`;
  };
  return mgCard(
    "Will you have a kitchen there?",
    "With “only warming up”, food you cooked at home is planned, if you can take it along.",
    trips.map(one).join(""),
  );
}
LF_ACT.mgKitchen = (b) => mgStay((d) => b.dataset.days.split(",").forEach((x) => mgKitchenSet(d, x, b.dataset.v)));

/* prepare this week? the best plan comes first */
function mgAskPrep(d) {
  const { options, hard } = mgResult(),
    byKind = (s) => options.find((o) => o.strat === s),
    best = options[0],
    prep = byKind("prep"),
    stock = mgPortions().length;
  const small = {
    fresh: "each dinner on its day",
    extra: "more on a free evening, for the next one",
    prep: prep?.sessions[0]
      ? `${mgSpan(prep.sessions[0].s, prep.sessions[0].e)}, ${lfCount(prep.sessions[0].slots.length, "dinners")}`
      : "choose the time and the days",
  };
  const list = [
    ["prep", "Cook ahead", small.prep],
    ...(byKind("extra") ? [["extra", "Cook a little extra", small.extra]] : []),
    ["fresh", "Cook fresh", small.fresh],
    ...(stock ? [["stock", "Use what is ready", `${stock} ${stock === 1 ? "dish" : "dishes"} at home`]] : []),
  ].sort((a, b) => (b[0] === best.strat) - (a[0] === best.strat));
  const why = hard.length
    ? `${mgDaysOf(hard)} ${hard.length === 1 ? "leaves" : "leave"} little time to cook.`
    : "There is time to cook every evening, so cooking ahead is not needed.";
  return mgCard(
    "Do you want to cook ahead this week?",
    why,
    `<div class="nwAs">${list.map(([v, label, text], i) => mgBtn("mgStrat", label + (i ? "" : " (suggested)"), text, { v }, i ? "" : "pri")).join("")}${mgBtn("mgWay", "Decide it myself", "place every meal", { way: "self" })}</div>`,
  );
}
LF_ACT.mgStrat = (b) =>
  mgAnswer("prep", (d) => {
    const { v } = b.dataset;
    Object.assign(d, { strat: v, pick: "", declined: v !== "prep" });
    if (v !== "prep") {
      Object.assign(d, { cover: null, ses: null, ses2: null });
      for (const [k, m] of Object.entries(d.plan)) if (m.kind === "prep") delete d.plan[k];
    }
    d.step = d.step.startsWith("one:") ? "" : d.step;
  });

/* when: real gaps at home */
const MG_LENS = [60, 90, 120, 150];
const mgSesLen = (d) => d.ses?.min || d.sessions[0]?.min || 120;
function mgWins(d, min = mgSesLen(d)) {
  const dinners = mgDinners(),
    first = (d.cover || []).filter((k) => mpOccOf(k) === "dinner").sort()[0] || dinners.at(-1),
    before = first ? lwAt(mpDayOf(first), 1200) : lwAt(lfAdd(mg.mon, 5), 0);
  return mpWindows({ days: mgKnown().days, mon: mg.mon, minutes: min, before, now: Date.now() })
    .filter((w, i, all) => all.findIndex((x) => x.s === w.s) === i)
    .slice(0, 5);
}
function mgAskWhen(d) {
  const min = mgSesLen(d),
    wins = mgWins(d, min),
    at = d.sessions[0]?.s,
    own = d.sessions[0] && !wins.some((w) => w.s === at);
  const small = (w) => {
    const trip = mgTripFor([{ at: w.s }]);
    return trip.trip || !mgResult().options.length
      ? w.d === lfAdd(mg.mon, -1)
        ? "the Sunday before"
        : ""
      : "shops are closed until then, only with food at home";
  };
  return mgCard(
    "When do you want to cook?",
    wins.length
      ? "These are free times at home. Nothing is put into your calendar yet."
      : "There is no free time of this length before the first dinner. Try a shorter one, or choose your own.",
    `<div class="mgRow">${MG_LENS.map((n) => mgSwitch("mgLen", effTxt(n), n === min, { n })).join("")}</div><div class="nwAs">${wins.map((w) => mgBtn("mgWin", mgSpan(w.s, w.e), small(w), { s: w.s, min }, w.s === at ? "pri" : "")).join("")}${own ? mgBtn("mgSesTime", mgSpan(d.sessions[0].s, d.sessions[0].e), "your time", { id: d.sessions[0].id }, "pri") : ""}${mgBtn("mgSesTime", "Choose another time", "")}${
      d.ses2
        ? mgBtn("mgOneSes", "Back to one session", mgSpan(d.ses2.s, d.ses2.s + d.ses2.min * LW_MIN))
        : wins.length > 1
          ? mgBtn("mgTwoSes", "Split into two sessions", "fresher at the end of the week")
          : ""
    }</div>`,
  );
}
/* the time is chosen: the dinners it can cover follow, unless they were chosen */
const mgWhen = (s, min) => (d) => {
  Object.assign(d, { ses: { d: lfYmd(s), s, min }, strat: "prep", declined: false, pick: "" });
  if (d.way === "self" || !d.cover) d.cover = mgDefaultCover(d, s);
};
function mgDefaultCover(d, s) {
  const after = mgDinners().filter((k) => mpDayOf(k) > lfYmd(s)),
    hard = mgHard()
      .filter((x) => after.includes(x.key) && ["tight", "busy", "impossible"].includes(x.ev.level))
      .map((x) => x.key);
  return hard.length > 1 ? hard : after.slice(0, 4);
}
/* in "I'll plan myself" a session covers what is still open; what was placed stays */
const mgSesAnswer = (id, change) => {
  if (mg.d.way !== "self") return mgAnswer(id, change);
  return mgDo((d) => {
    change(d);
    mgPlanInto(d, { gaps: true });
    d.step = "one:cover";
  });
};
LF_ACT.mgLen = (b) =>
  mgDo((d) => {
    d.ses = { ...(d.ses || { d: d.sessions[0]?.d }), min: +b.dataset.n };
    if (d.way !== "self") mgPlanInto(d);
  });
LF_ACT.mgWin = (b) => mgSesAnswer("when", mgWhen(+b.dataset.s, +b.dataset.min));
LF_ACT.mgTwoSes = () =>
  mgDo((d) => {
    const { days } = mgKnown(),
      min = Math.max(60, Math.round(mgSesLen(d) / 2 / 15) * 15),
      dinners = mgDinners(),
      first = d.sessions[0]?.s ? { d: d.sessions[0].d, s: d.sessions[0].s } : mgWins(d, min)[0];
    if (!first) return;
    const half = dinners[Math.floor(dinners.length / 2)],
      second = mpWindows({
        days: days.filter((x) => x.d > first.d),
        mon: mg.mon,
        minutes: min,
        before: lwAt(mpDayOf(half), 1440),
        now: Date.now(),
      }).sort((a, b) => b.s - a.s)[0];
    if (!second) return void toast("There is no second free time before the later dinners.");
    d.ses = { d: first.d, s: first.s, min };
    d.ses2 = { d: second.d, s: second.s, min };
    Object.assign(d, { strat: "prep", declined: false, cover: d.cover || mgDefaultCover(d, first.s) });
    mgPlanInto(d);
  });
LF_ACT.mgOneSes = () =>
  mgDo((d) => {
    d.ses = { ...d.ses, min: Math.min(150, d.ses.min * 2) };
    d.ses2 = null;
    mgPlanInto(d);
  });
/* an own time, with Start, Duration and End as everywhere */
let mgSesFor = "";
LF_ACT.mgSesTime = (b) => {
  mgSesFor = b.dataset.id || "";
  const ses = mg.d.sessions.find((x) => x.id === mgSesFor),
    s = ses?.s ?? lwAt(lfAdd(mg.mon, -1), 960),
    min = ses?.min ?? mgSesLen(mg.d);
  lfDlg("mgSesDlg", {
    title: "When do you want to cook?",
    cls: "small",
    body: `<div id="mgTf"></div>`,
    foot: `<p class="lfErr" id="mgTfE" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-lf="mgSesOk">Use this time</button>`,
  });
  const at = new Date(s);
  mgTf = timeFields($("mgTf"), { guess: false });
  mgTf.set({ date: lfYmd(s), s: at.getHours() * 60 + at.getMinutes(), d: min }, { calc: "e" });
  mgTf.focus("s");
};
let mgTf = null;
LF_ACT.mgSesOk = () => {
  const v = mgTf.read(),
    say = (t) => ($("mgTfE").textContent = t);
  if (!v.ready) return say((v.error || "Enter a day, a start and a length") + ".");
  if (v.startMs < Date.now()) return say("This time is over.");
  $("mgSesDlg").close();
  if (mgSesFor) return mgSesTo(mgSesFor, v.startMs, v.endMs);
  return mgSesAnswer("when", mgWhen(v.startMs, v.dur));
};
LF_ACT.mgSesDrop = (b) => {
  if (mg.d.way !== "self") return LF_ACT.mgFresh();
  return mgDo((d) => {
    for (const [k, m] of Object.entries(d.plan)) if (m.ses === b.dataset.id) delete d.plan[k];
    Object.assign(d, { cover: null, ses: null, ses2: null });
    mgTidy(d);
  });
};

/* which dinners */
function mgCoverKeys(d) {
  const sun = lfAdd(mg.mon, -1),
    ses = d.sessions[0]?.d || d.ses?.d,
    days = [...(ses === sun && sun >= lfToday() ? [sun] : []), ...lmvDays(mg.mon)].filter(
      (x) => x >= lfToday() && (!ses || x >= ses),
    );
  return days.map((x) => x + ".dinner").filter((k) => !lmvWeek(lmvWeekId(mpDayOf(k))).slots[k]);
}
const mgCovered = (d) => d.cover || d.sessions.flatMap((s) => s.slots);
function mgAskCover(d) {
  const keys = mgCoverKeys(d),
    now = mgCovered(d),
    p = mgPrefs(),
    sun = lfAdd(mg.mon, -1) + ".dinner",
    days = (from, n) => Array.from({ length: n }, (_, i) => lfAdd(from, i) + ".dinner").filter((k) => keys.includes(k)),
    hard = mgHard()
      .filter((x) => ["tight", "busy", "impossible"].includes(x.ev.level))
      .map((x) => x.key);
  const set = (label, list) =>
    list.length ? mgSwitch("mgCover", label, list.join() === [...now].sort().join(), { set: list.join() }) : "";
  const got = d.sessions.flatMap((s) => s.slots),
    miss = now.filter((k) => !got.includes(k));
  return mgCard(
    "Which dinners should it cover?",
    `${lfCount(now.length, "dinners")}, ${p.people === 1 ? "one portion each" : lfCount(p.people, "portions") + " each"}: ${lfCount(now.length * p.people, "portions")}.`,
    `<div class="mgRow">${keys.includes(sun) ? set("Sun–Wed", days(lfAdd(mg.mon, -1), 4)) : ""}${set("Mon–Thu", days(mg.mon, 4))}${
      hard.length
        ? set(
            "Days with little time",
            hard.filter((k) => keys.includes(k)),
          )
        : ""
    }${mgSwitch("mgCover", "None", !now.length, { set: "" })}</div><div class="mgRow days dates">${keys.map((k) => mgSwitch("mgCoverOne", lfDayText(mpDayOf(k)), now.includes(k), { slot: k })).join("")}</div>${
      miss.length
        ? `<p class="mgNote">Not covered: ${esc(mgDaysOf(miss))}. ${mgResult().asks.includes("keeps") ? "Nobody said how long the dishes keep, or they do not keep that long." : "No dish keeps that long, or it does not fit."}</p>`
        : ""
    }${mgResult().asks.includes("keeps") ? mgBtn("mgKeeps", "Say how long dishes keep", "") : ""}`,
  );
}
const mgCoverSet = (list) =>
  mgDo((d) => {
    const own = d.way === "self";
    for (const s of d.sessions) for (const k of s.slots) if (d.plan[k]?.ses === s.id) delete d.plan[k];
    if (!list.length) Object.assign(d, { cover: null, declined: true, strat: "fresh", ses: null, ses2: null });
    else Object.assign(d, { cover: list, declined: false, strat: "prep" });
    mgPlanInto(d, { gaps: own });
  });
LF_ACT.mgCover = (b) => mgCoverSet(b.dataset.set ? b.dataset.set.split(",") : []);
LF_ACT.mgCoverOne = (b) => {
  const now = mgCovered(mg.d),
    k = b.dataset.slot;
  mgCoverSet((now.includes(k) ? now.filter((x) => x !== k) : [...now, k]).sort());
};

/* how many dishes, with the pattern */
const MG_VAR = [
  ["one", "One dish", (n) => Array(n).fill("A")],
  ["alt", "Two dishes in turn", (n) => Array.from({ length: n }, (_, i) => "AB"[i % 2])],
  ["pair", "Two dishes, one after the other", (n) => Array.from({ length: n }, (_, i) => (i < n / 2 ? "A" : "B"))],
  ["max", "As many as possible", (n) => Array.from({ length: n }, (_, i) => "ABCDEFG"[i])],
];
function mgAskVariety(d) {
  const n = mgCovered(d).length,
    now = d.variety === "auto" ? (d.sessions[0]?.dishes.length === 1 ? "one" : "alt") : d.variety;
  return mgCard(
    "How many different dishes?",
    d.notes[0] || "More dishes need more time in the kitchen.",
    `<div class="nwAs">${MG_VAR.map(([v, label, f]) => mgBtn("mgVar", label, f(n).join(" · "), { v }, v === now ? "pri" : "")).join("")}</div>${d.sessions.map((s) => mgSesHtml(s)).join("")}`,
  );
}
LF_ACT.mgVar = (b) =>
  mg.d.way === "self"
    ? mgDo((d) => ((d.variety = b.dataset.v), mgPlanInto(d, { gaps: true })))
    : mgAnswer("variety", (d) => (d.variety = b.dataset.v));

/* breakfast */
const MG_EGGS = {
  ...{
    name: "Eggs, toast & cottage cheese",
    serves: 1,
    active: null,
    total: null,
    keeps: null,
    fav: true,
    note: "",
    steps: "",
  },
  tags: ["breakfast", "savoury", "routine"],
  ing: [
    { n: "Eggs", q: 4, u: "pcs", aisle: "dairy" },
    { n: "Toast", q: null, u: "", aisle: "bakery" },
    { n: "Hofer Mediterraner Hühnerschinken", q: null, u: "", aisle: "meat & fish" },
    { n: "Cottage cheese", q: 0.5, u: "pack", aisle: "dairy" },
    { n: "Cucumber", q: null, u: "", aisle: "produce" },
  ],
};
const mgBreakfastOffer = () =>
  `<div class="mgHint"><span>No breakfast recipe yet. Is <b>${esc(MG_EGGS.name)}</b> your usual one?</span><button type="button" class="tb" data-once data-lf="mgEggs">Add it</button></div>`;
/* one recipe in both apps: the same id, so that it comes back from Morrow Table as this one */
LF_ACT.mgEggs = async () => {
  const id = "breakfast-eggs",
    ing = MG_EGGS.ing.map((i) => ({ ...i, u: i.u === "pcs" ? "pc" : i.u || null, aisle: "" }));
  if (!(await lfSaveDoc("_mr_" + id, MG_EGGS))) return;
  await mgPrefSave({ breakfast: id });
  wtTell({ say: "recipe", recipe: { ...MG_EGGS, id, ing, steps: [] } });
  toast(`${MG_EGGS.name} is in your recipes`);
  if (mgOn()) mgReplan({ gaps: true });
  else lfDraw();
};
function mgAskRest(d) {
  const p = mgPrefs(),
    list = mpPool(mgRecipes(p), p, "breakfast").ok,
    usual = list.find((r) => r.id === p.breakfast) || (list.length === 1 ? list[0] : null),
    n = mgSlots(d).filter((k) => mpOccOf(k) === "breakfast").length;
  if (!list.length) return mgCard("What about breakfast?", `${lfCount(n, "breakfasts")} to plan.`, mgBreakfastOffer());
  const now = d.rest;
  return mgCard(
    "What about breakfast?",
    `${lfCount(n, "breakfasts")} to plan. They do not change what is planned for dinner.`,
    `<div class="nwAs">${usual ? mgBtn("mgRest", "The usual one", usual.name, { v: "usual" }, now === "usual" ? "pri" : "") : ""}${list.length > 1 ? mgBtn("mgRest", "Something different each day", lfCount(list.length, "recipes"), { v: "rotate" }, now === "rotate" ? "pri" : "") : ""}${mgBtn("mgRest", "Leave breakfast open", "", { v: "open" }, now === "open" ? "pri" : "")}</div>${
      list.length > 1
        ? `<label class="mgPl"><span>My usual breakfast</span><select class="lfSel" data-lfc="mgUsual">${lfOptions([["", "none"], ...list.map((r) => [r.id, r.name])], p.breakfast || "")}</select></label>`
        : ""
    }`,
  );
}
LF_ACT.mgRest = (b) =>
  mgAnswer("rest", (d) => {
    d.rest = b.dataset.v;
    for (const k of Object.keys(d.plan)) if (mpOccOf(k) === "breakfast" && !d.plan[k].lock) delete d.plan[k];
  });
LF_ACT.mgUsual = async (f) => {
  if (await mgPrefSave({ breakfast: f.value })) mgReplan();
};

/* ---------- how long dishes keep ---------- */
LF_ACT.mgKeeps = () => {
  const p = mgPrefs(),
    list = mpPool(mgRecipes(p), p).ok.sort(
      (a, b) => (a.keeps == null ? 0 : 1) - (b.keeps == null ? 0 : 1) || a.name.localeCompare(b.name),
    );
  const opts = [
    ["", "not said"],
    ["0", "eat at once"],
    ...[1, 2, 3, 4, 5].map((n) => [String(n), lfCount(n, "days")]),
    ["f", "can be frozen"],
  ];
  lfDlg("mgKeepDlg", {
    title: "How long do your dishes keep?",
    sub: "In the fridge, as you handle it. Without an answer a dish is planned for the next day at most.",
    cls: "small",
    body: `<ul class="mgLines">${list.map((r) => `<li><span><b>${esc(r.name)}</b></span><select class="lfSel" data-keeps="${esc(r.id)}" aria-label="${esc(r.name)} keeps">${lfOptions(opts, r.freeze ? "f" : r.keeps == null ? "" : String(Math.min(5, r.keeps)))}</select></li>`).join("")}</ul>`,
    foot: `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="mgKeepsOk">Save</button>`,
  });
};
LF_ACT.mgKeepsOk = async () => {
  const recipes = { ...mgPrefs().recipes };
  for (const f of $("mgKeepDlg").querySelectorAll("[data-keeps]")) {
    const { freeze, keeps, ...rest } = recipes[f.dataset.keeps] || {};
    const next = f.value === "f" ? { ...rest, freeze: true } : f.value === "" ? rest : { ...rest, keeps: +f.value };
    if (Object.keys(next).length) recipes[f.dataset.keeps] = next;
    else delete recipes[f.dataset.keeps];
  }
  $("mgKeepDlg").close();
  if (!(await mgPrefSave({ recipes }))) return;
  mg.res = null;
  if (mgOn() && mg.d.way !== "self") mgReplan();
  else lfDraw();
};
