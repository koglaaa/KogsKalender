/* ---- Plan my meals: the Guide, the panel on the right of the week ----

   Three ways over one draft (life-meal-draft.js). First the meals are selected (life-meal-scope.js), then "Plan for me"
   plans them, "Plan with me" asks before it does (life-meal-ask.js), "I'll plan myself" opens the recipes. Whatever the way,
   the draft is the same and ends in the review (life-meal-review.js).
     mgSide(ctx)      the right column: Week, Recipes, Preparation, or the planner with its three ways */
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
/* the planner has the place for itself: its three ways stand where the tabs were, and the week needs no second menu */
function mgSide(ctx) {
  /* in one column the week has said it all above */
  const list = MG_TABS.filter(([id]) => id !== "week" || mgBeside());
  if (mg.tab !== "guide" && !list.some(([id]) => id === mg.tab)) mg.tab = list[0][0];
  if (mgShut())
    return `<button type="button" class="tb mgSideBtn shut" data-lf="mgSideToggle" aria-expanded="false" title="Show the panel"><i aria-hidden="true">‹</i><span>${mgOn() ? "Plan my meals" : "Week and recipes"}</span></button>`;
  const planner = mg.tab === "guide" && mgOn();
  if (planner) {
    const ways = MG_WAYS.map(([v, label]) => `<button type="button" class="chip" data-lf="mgWay" data-way="${v}" aria-pressed="${mg.d.way === v}">${label}</button>`).join("");
    const top = `<div class="mgHead"><div class="dkgrp lfVs mgTabs" role="group" aria-label="How to plan">${ways}</div><button type="button" class="tb mgSideBtn" data-lf="mgLeave" aria-label="Leave the planner" title="Leave the planner. The draft stays">×</button></div>${mgRemoveBtn()}`;
    return top + ((mgBeside() && !mrOn() && !msOn() && mwPanel(ctx)) || mgGuidePanel(ctx));
  }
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
  /* no way was chosen: a saved plan is not replaced by looking */
  if (mg.tab !== "guide" && mg.d.status === "draft" && !mg.d.way) mg.key = "";
  mg.sel = mg.rec = mg.slot = "";
  mg.swap = false;
  lmvFindOff();
  lfDraw();
}
LF_ACT.mgTab = (b) => mgShow(b.dataset.tab);
LF_ACT.mgLeave = () => mgShow(mgBeside() ? "week" : "recipes");

/* the open part of the planner. Where recipes are chosen, they have the whole panel */
function mgGuidePanel(ctx) {
  const d = mg.d;
  if (mrOn()) return mrPanel(ctx);
  if (mgOn(d) && !msOn() && (mg.slot || (d.way === "self" && !d.step))) return lmvRecipePanel(ctx);
  return lfPanel("mgGuideP", {
    title: "Plan my meals",
    sub: mgOn(d) ? "Draft, saved as you go" : "",
    body: mgGuideHtml(d),
    cls: "lfGrow mgGuide",
  });
}
function mgGuideHtml(d) {
  if (lfAdd(mg.mon, 6) < lfToday()) return mgCard("This week is over", "Go to a later week to plan its meals.", "");
  if (d.status === "saved") return mgSavedHtml(d);
  if (!d.way) return mgStartHtml() + mgRemoveBtn();
  if (d.step === "slots") return msPanelHtml(d);
  if (d.step === "compare") return mgCompareHtml(d);
  if (d.step.startsWith("one:")) return maHtml(d, d.step.slice(4), true);
  if (d.step) return maHtml(d, d.step);
  return mgPlanHtml(d);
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
const MG_WAY_KEY = "todo-meals-way";
const MG_WAY_ICON = {
  auto: '<path d="M12 3l1.900 5.100L19 10l-5.100 1.900L12 17l-1.900-5.100L5 10l5.100-1.900zM19 15l.8 2.200L22 18l-2.200.8L19 21l-.8-2.200L16 18l2.200-.8z"/>',
  guided: '<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12.500h5"/>',
  self: '<path d="M8 11V5.500a1.500 1.500 0 0 1 3 0V10m0-.5V4.500a1.500 1.500 0 0 1 3 0V10m0-3.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-6 7-3 0-4.500-1.500-6-4.500L4 13.500c-.8-1.600 1.200-2.700 2.200-1.300L8 14"/>',
};
function mgStartHtml() {
  let last = "";
  try {
    last = localStorage.getItem(MG_WAY_KEY) || "";
  } catch (e) {
    console.error(e);
  }
  if (!lmvDishList().length)
    return mgCard(
      "How do you want to plan?",
      "Add a few recipes in Morrow Table first, so that there is something to plan with.",
      `<div class="nwAs"><button type="button" class="nwA pri" data-lf="wtTab" data-page="cook"><b>Open Recipes</b></button></div>`,
    );
  return mgCard(
    "How do you want to plan?",
    "First what to eat, then how to make it happen. You can change the way at any time.",
    `<div class="mgPick">${MG_WAYS.map(([v, label, does]) => `<button type="button" class="mgOpt" data-lf="mgWay" data-way="${v}"><svg viewBox="0 0 24 24" aria-hidden="true">${MG_WAY_ICON[v]}</svg><span><b>${label}${last === v ? "<em>last used</em>" : ""}</b><small>${does}</small></span><i aria-hidden="true">›</i></button>`).join("")}</div>`,
  );
}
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
/* another way keeps the draft as it is. Nothing is planned before it is asked for */
LF_ACT.mgWay = (b) => {
  const { way } = b.dataset;
  try {
    localStorage.setItem(MG_WAY_KEY, way);
  } catch (e) {
    console.error(e);
  }
  mg.tab = "guide";
  mg.slot = mg.sel = mg.rec = "";
  lmvFindOff();
  mgDo((d) => {
    d.way = way;
    d.status = "draft";
    d.sel ||= [];
    if (way === "self") {
      d.step = "";
      return mgTidy(d);
    }
    if (d.gen) return void (mgTidy(d), (d.step = ""));
    msStart(d);
    mgTidy(d);
    d.step = "slots";
  });
};
/* the recipes are chosen: for everything that is not locked, or only for what is open */
const mgGenerate = (how) => {
  const cal = nwCal();
  if (!cal.ok && !cal.off) return toast("Your calendar is still being read. Try again in a moment.");
  mg.slot = "";
  return mgDo((d) => {
    if (d.gen && !how) d.seed++;
    d.step = "";
    mgPlanInto(d, how);
  });
};
LF_ACT.mgRegen = () => mgGenerate();
LF_ACT.mgFill = () => mgGenerate({ gaps: true });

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
    n = Object.keys(d.plan).filter((k) => !mpLight(k)).length;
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
/* what is still open, with the reason of the engine, or what is missing to go on */
function mgOpenHtml(d) {
  if (!d.open.length) return "";
  const row = (x) =>
    `<li><button type="button" class="mgDay" data-lf="mgPick" data-slot="${esc(x.key)}"><b>${esc(lfDayText(mpDayOf(x.key)))}</b><span>${LMV_MEAL_NAMES[mpOccOf(x.key)].toLowerCase()}${x.why ? ": " + esc(x.why) : ""}</span><em>choose</em></button></li>`;
  return `<div class="mgDays"><h4>${lfCount(d.open.length, "meals")} still to plan</h4><ul>${d.open.map(row).join("")}</ul></div>`;
}
const mgKitchens = (d) =>
  mgKnown().trips.filter((t) => t.days.some((x) => !mgKitchenOf(d, x, t) && mgSlots(d).some((k) => mpDayOf(k) === x)));
/* what would make a better plan possible: one hint at a time */
function mgHint(d) {
  const p = mgPrefs(),
    slots = mgSlots(d),
    trip = mgKitchens(d)[0];
  if (trip)
    return `<div class="mgHint"><span><b>${esc(trip.name)}</b>: will there be a kitchen?</span><button type="button" class="tb" data-lf="mgOne" data-q="kitchen">Answer</button></div>`;
  if (slots.some((k) => mpOccOf(k) === "breakfast") && !mpPool(mgRecipes(p), p, "breakfast").ok.length)
    return mgBreakfastOffer();
  if (d.asks?.includes("keeps") && ["ahead", "mix"].includes(d.how))
    return `<div class="mgHint"><span>How long do your dishes keep? Only then can they be cooked for more than the next day.</span><button type="button" class="tb" data-lf="mgKeeps">Say how long</button></div>`;
  return "";
}
function mgPlanHtml(d) {
  const n = Object.keys(d.plan).length,
    why = mgWhy(d),
    locked = Object.values(d.plan).filter((m) => m.lock).length;
  if (!n && !d.open.length)
    return mgCard("Nothing is selected", "Select the meals you want to plan.", `<div class="nwAs">${mgBtn("msOpen", "Select meals", "", {}, "pri")}</div>`);
  const small = (lf, label, data = {}) => `<button type="button" class="tb" data-lf="${lf}"${lfData(data)}>${label}</button>`;
  const acts = [
    d.open.length && n ? small("mgFill", `Plan ${lfCount(d.open.length, "open meals")}`) : "",
    small("mgRegen", locked ? "Suggest others, keep locked" : "Suggest other recipes"),
    small("msOpen", "Change selection"),
    small("mgCompare", "Compare ways to cook"),
    d.way === "guided" ? small("mgOne", "Change my answers", { q: "" }) : "",
  ].join("");
  return `${mrdHtml(d)}${mgCard(
    n ? mgHead(d) : "No recipe was found",
    n ? "Click a meal in the week to change, lock or move it." : "",
    `${mgWarnHtml(d)}${d.notes.map((x) => `<p class="mgNote">${esc(x)}</p>`).join("")}<div class="mgActs">${acts}</div>`,
  )}${mgOpenHtml(d)}${mgHint(d)}${why.length ? `<details class="mgBy" data-keep="mgWhy"><summary>Why this plan</summary><ul>${why.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
}
/* meals that do not work as they are, each with a way out */
function mgWarnHtml(d) {
  const bad = Object.entries(d.plan).filter(([, m]) => m.bad).sort((a, b) => mpByDay(a[0], b[0]));
  return bad.length
    ? `<ul class="mgWarn" role="alert">${bad.map(([k, m]) => `<li><b>${esc(lmvSlotName(k))}</b>: ${esc(m.name)} ${esc(m.no || "does not fit the time at home")}. <button type="button" class="hmGo" data-lf="mgOther" data-slot="${esc(k)}">Suggest another</button></li>`).join("")}</ul>`
    : "";
}
LF_ACT.mgCheck = () => {
  mg.slot = mg.sel = mg.rec = "";
  mg.tab = "guide";
  mgSetShut(false);
  mgDo((d) => Object.assign(d, { step: "check", rev: "eat" }), { quiet: true });
};
LF_ACT.mgBack = () => mgDo((d) => (d.step = ""), { quiet: true });
/* from: where "Back" leads */
LF_ACT.mgCompare = () => mgDo((d) => ((d.cmpFrom = d.step), (d.step = "compare")), { quiet: true });
LF_ACT.mgOne = (b) => {
  mg.tab = "guide";
  mgDo((d) => (d.step = b.dataset.q ? "one:" + b.dataset.q : "week"), { quiet: true });
};
LF_ACT.mgDone = () => mgDo((d) => (d.step = d.step === "compare" ? d.cmpFrom || "" : ""), { quiet: true });

/* ---------- comparing ---------- */
const MG_KIND_TEXT = {
  fresh: ["Cook fresh", "Every dinner is cooked on its day."],
  extra: ["Cook extra", "A bigger dinner on a free evening also covers the next one."],
  prep: ["Cook ahead", "A cooking session covers several meals."],
};
/* every kind of plan for the selected meals, whatever was answered about cooking */
function mgOptions(d = mg.d) {
  const input = mgInput(d),
    own = d.cover?.filter((k) => input.slots.includes(k));
  mg.res = mpPlan({ ...input, strat: "", declined: false, cover: own?.length > 1 ? own : null, useStock: false });
  return mg.res;
}
function mgCompareHtml(d) {
  const { options } = mgOptions(d),
    /* ingredients are counted as in the draft and the review: for the whole week, breakfasts too */
    buy = new Map(options.map((o) => [o.id, mgShopNeed({ ...d, plan: o.meals, sessions: o.sessions }).items.length])),
    now = d.gen ? (d.sessions.length ? "prep" : Object.values(d.plan).some((m) => m.kind === "extra") ? "extra" : "fresh") : "",
    top = Math.max(...options.map((o) => o.m.week));
  const cols = [
    ["All work in the week", (m) => effTxt(m.week + m.ahead) || "none"],
    ["On the days", (m) => effTxt(m.week) || "none"],
    ["Cooking sessions", (m, o) => (o.sessions.length ? `${o.sessions.length} · ${effTxt(m.session)}` : "none")],
    ["Main dishes", (m) => String(m.dishes)],
    ["To buy, whole week", (m, o) => String(buy.get(o.id))],
    ["Late meals", (m) => (m.late + m.quick ? String(m.late + m.quick) : "none")],
    ["Not planned", (m) => (m.none ? String(m.none) : "none")],
  ];
  const head = options.map((o) => `<th scope="col">${MG_KIND_TEXT[o.strat][0]}</th>`).join(""),
    rows = cols
      .map(
        ([label, f]) =>
          `<tr><th scope="row">${label}</th>${options.map((o) => `<td>${esc(f(o.m, o))}</td>`).join("")}</tr>`,
      )
      .join(""),
    use = options
      .map(
        (o) =>
          `<td>${o.strat === now ? '<span class="mgIn">In your draft</span>' : `<button type="button" class="tb" data-lf="mgUse" data-id="${o.id}">Use this</button>`}</td>`,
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
    !ahead && mg.res.asks?.includes("keeps")
      ? "Cooking on one day for several is not in the comparison, because most of your recipes do not say how long they keep. Enter it at the recipe under “Keeps”."
      : "";
  return (
    mgCard(
      "Compare ways to cook",
      "All for the selected meals, with warming up and cleaning. Locked meals stay.",
      `<div class="mgCmpW"><table class="mgCmp"><thead><tr><td></td>${head}</tr></thead><tbody>${rows}<tr><td></td>${use}</tr></tbody></table></div>${moved || noStore ? `<p class="mgNote">${moved || noStore}</p>` : ""}<ul class="mgKinds">${options.map((o) => `<li><b>${MG_KIND_TEXT[o.strat][0]}</b> ${esc(o.sessions.length ? mgSpan(o.sessions[0].s, o.sessions[0].e) + ". " : "")}${MG_KIND_TEXT[o.strat][1]}</li>`).join("")}</ul>`,
    ) + `<div class="mgNav"><button type="button" class="tb" data-lf="mgDone">Back</button></div>`
  );
}
LF_ACT.mgUse = (b) =>
  mgDo((d) => {
    const o = mgOptions(d).options.find((x) => x.id === b.dataset.id);
    if (!o) return;
    Object.assign(d, { how: { fresh: "fresh", prep: "mix", extra: "" }[o.strat], strat: o.strat, declined: o.strat !== "prep", pick: o.id });
    /* before there is a plan it is an answer, afterwards it is the plan */
    if (d.gen) {
      mgTake(d, o);
      mgTidy(d);
    }
    d.step = d.cmpFrom || "";
  });
/* a slot is chosen: the recipes on the right are for it */
function mgPickSlot(key, course = false) {
  mgSetShut(false);
  mg.sel = mg.rec = "";
  mg.swap = false;
  mg.slot = key;
  mg.course = course;
  mg.tab = mgOn() ? "guide" : "recipes";
  if (msOn() || mrOn()) mg.d.step = "";
  lmvFindOff();
  lfPopClose();
  lfDraw();
}
LF_ACT.mgPick = (b) => mgPickSlot(b.dataset.slot);
LF_ACT.mgCoursePick = (b) => mgPickSlot(b.dataset.slot, true);
