/* ---- Plan my meals: "Plan with me", one question after the other ----

   The answers only say what the plan should look like. No recipe is chosen before "Generate meal plan", and going back
   changes nothing.
     MA_ASK        the questions in their order: {id, part, when(d) → is it needed, card(d) → html}
     maDo(change)  one answer. It never goes on by itself
     mgSesPlan(d)  turns the answers into what the engine asks for, right before it plans */
const MG_WHERE = {
  home: "At home",
  packed: "Take along",
  out: "Eat out",
  provided: "Food provided",
  skip: "Skip",
  open: "Not sure",
};
const MG_KITCHEN = {
  full: "Full kitchen",
  reheat: "Only warming up",
  provided: "Meals are provided",
  none: "No kitchen",
};
const mgSwitch = (lf, label, on, data = {}, off = false) =>
  `<button type="button" class="nwCh mgCh" data-lf="${lf}"${lfData(data)} aria-pressed="${on}"${off ? " disabled" : ""}><b>${esc(label)}</b></button>`;
const maMain = (d = mg.d) => mgSlots(d).filter((k) => !mpLight(k));
/* every selected meal, also those that are eaten elsewhere */
const maAll = (d) => (d.sel || []).filter(msFree);
const MA_PARTS = ["Meals", "Your week", "Cooking", "Wishes"];
const MA_ASK = [
  { id: "week", part: 1, card: maWeek },
  { id: "where", part: 1, card: maWhere },
  { id: "home", part: 1, when: (d) => maMain(d).some((k) => mpOccOf(k) === "dinner"), card: maHome },
  { id: "kitchen", part: 1, when: (d) => mgKitchens(d).length > 0 || Object.keys(d.kitchenAt || {}).length > 0, card: mgAskKitchen },
  { id: "how", part: 2, when: (d) => maMain(d).length > 0, card: maHow },
  { id: "effort", part: 2, when: (d) => maMain(d).length > 2, card: maEffort },
  { id: "prep", part: 2, when: (d) => ["ahead", "mix"].includes(d.how) && maMain(d).length > 1, card: maPrep },
  { id: "variety", part: 3, when: (d) => maMain(d).length > 1, card: maVariety },
  { id: "rest", part: 3, when: (d) => mgSlots(d).some((k) => mpOccOf(k) === "breakfast"), card: maRest },
  { id: "wishes", part: 3, card: maWishes },
];
const maList = (d) => MA_ASK.filter((q) => (!q.when || q.when(d)) && (q.id !== "kitchen" || mgKnown().trips.length));
const maDo = (change) =>
  mgDo((d) => {
    change(d);
    mgTidy(d);
  });
/* the parts keep their number whatever is asked: no "3 of 7" that turns into "4 of 5" */
function maHtml(d, id, single = false) {
  const list = maList(d),
    i = list.findIndex((q) => q.id === id),
    q = i < 0 ? list[0] : list[i],
    last = i === list.length - 1;
  if (single)
    return `${(MA_ASK.find((x) => x.id === id) || q).card(d)}<div class="mgNav stay"><span class="lfSp"></span><button type="button" class="tb pri" data-lf="mgDone">Done</button></div>`;
  const parts = `<ol class="maP" aria-label="Steps">${MA_PARTS.map((t, n) => `<li class="${n < q.part ? "done" : ""}${n === q.part ? "now" : ""}"${n === q.part ? ' aria-current="step"' : ""}>${n < q.part ? `<button type="button" data-lf="maTo" data-q="${n ? list.find((x) => x.part === n)?.id || "" : "slots"}">${t}</button>` : `<span>${t}</span>`}</li>`).join("")}</ol>`;
  const next = last
    ? `<button type="button" class="tb pri" data-lf="mgRegen">${d.gen ? "Generate again" : "Generate meal plan"}</button>`
    : `<button type="button" class="tb pri" data-lf="maNext">Continue</button>`;
  return `${parts}${q.card(d)}<div class="mgNav stay"><button type="button" class="tb" data-lf="maBack">Back</button><span class="lfSp"></span>${next}</div>`;
}
const maGo = (by) =>
  mgDo(
    (d) => {
      const list = maList(d),
        i = list.findIndex((q) => q.id === d.step);
      d.step = list[i + by]?.id || (by < 0 ? "slots" : d.step);
    },
    { quiet: true },
  );
LF_ACT.maNext = () => {
  maGo(1);
  const box = document.querySelector("#mgGuideP > .pnb");
  if (box) box.scrollTop = 0;
};
LF_ACT.maBack = () => maGo(-1);
LF_ACT.maTo = (b) => mgDo((d) => (d.step = b.dataset.q || "slots"), { quiet: true });
/* one answer of a few: [value, label, small] */
const maOpts = (field, list, now) =>
  `<div class="maO" role="group">${list.map(([v, label, small]) => `<button type="button" class="nwCh mgCh maC${small ? " two" : ""}" data-lf="maSet" data-f="${field}" data-v="${v}" aria-pressed="${v === now}"><b>${esc(label)}</b>${small ? `<small>${esc(small)}</small>` : ""}</button>`).join("")}</div>`;
LF_ACT.maSet = (b) => maDo((d) => (d[b.dataset.f] = b.dataset.f === "nSes" ? +b.dataset.v : b.dataset.v));
const maDays = (keys) => [...new Set(keys.map(mpDayOf))];
const maChips = (lf, days, on, data = {}) =>
  `<div class="mgRow days">${days.map((x) => mgSwitch(lf, mgWd(x), on(x), { d: x, ...data })).join("")}</div>`;

/* ---------- your week ---------- */
function maWeek(d) {
  const { wk } = d,
    trips = mgKnown().trips.filter((t) => t.days.some((x) => lmvDays(mg.mon).includes(x) && x >= lfToday())),
    any = wk.busy || wk.travel || wk.guests || wk.kitchen,
    days = maDays(maAll(d)),
    main = maAll(d).filter((k) => !mpLight(k));
  const row = (id, label, small, more = "") =>
    `<button type="button" class="nwCh mgCh maC two" data-lf="maWk" data-v="${id}" aria-pressed="${!!wk[id]}"><b>${label}</b><small>${small}</small></button>${wk[id] ? more : ""}`;
  return mgCard(
    "Anything unusual this week?",
    trips.length ? `In your calendar: ${mgList(trips.map((t) => mpClean(t.name)))}.` : "Several answers are possible.",
    `<div class="maO"><button type="button" class="nwCh mgCh maC" data-lf="maWk" data-v="" aria-pressed="${!any}"><b>A regular week</b></button>${row("busy", "Busy", "dishes of 30 minutes at most")}${row(
      "travel",
      "Away",
      "no meals on these days",
      maChips("maAway", days, (x) => maAll(d).filter((k) => mpDayOf(k) === x).every((k) => d.where[k] === "skip")),
    )}${row(
      "guests",
      "Guests",
      "more portions for some meals",
      `<div class="maG"><label class="mgPl"><span>People at the table</span><span class="lmvStep"><button type="button" class="tb" data-lf="maPeople" data-by="-1" aria-label="Fewer people"${(wk.n || 2) <= 2 ? " disabled" : ""}>−</button><em>${wk.n || 2}</em><button type="button" class="tb" data-lf="maPeople" data-by="1" aria-label="More people">+</button></span></label><div class="maK">${main.map((k) => mgSwitch("maGuest", maName(k), !!d.ppl[k], { slot: k })).join("")}</div></div>`,
    )}${row(
      "kitchen",
      "Little use of the kitchen",
      "only warming up on these days",
      maChips("maNoK", days, (x) => mgDay(x)?.kitchen === "reheat"),
    )}</div>`,
  );
}
const maName = (k) => `${mgWd(mpDayOf(k))} ${mpOccOf(k)}`;
LF_ACT.maWk = (b) =>
  maDo((d) => {
    const { v } = b.dataset,
      off = v ? (d.wk[v] ? [v] : []) : ["busy", "travel", "guests", "kitchen"];
    if (v && !d.wk[v]) d.wk = { ...d.wk, [v]: true };
    for (const x of off) {
      const had = d.wk[x];
      d.wk = { ...d.wk, [x]: false };
      if (!had) continue;
      /* what the answer had changed goes with it */
      if (x === "travel") for (const k of maAll(d)) if (d.where[k] === "skip") delete d.where[k];
      if (x === "guests") d.ppl = {};
      if (x === "kitchen") for (const y of maDays(maAll(d))) if (d.kitchen[y] === "reheat") mgKitchenSet(d, y, "");
    }
  });
LF_ACT.maAway = (b) =>
  maDo((d) => {
    const keys = maAll(d).filter((k) => mpDayOf(k) === b.dataset.d),
      off = keys.every((k) => d.where[k] === "skip");
    for (const k of keys) off ? delete d.where[k] : (d.where[k] = "skip");
  });
LF_ACT.maNoK = (b) => maDo((d) => mgKitchenSet(d, b.dataset.d, mgDay(b.dataset.d)?.kitchen === "reheat" ? "" : "reheat"));
LF_ACT.maPeople = (b) =>
  maDo((d) => {
    const n = Math.max(2, (d.wk.n || 2) + +b.dataset.by);
    d.wk = { ...d.wk, n };
    for (const k of Object.keys(d.ppl)) d.ppl[k] = n;
  });
LF_ACT.maGuest = (b) =>
  maDo((d) => {
    const { slot } = b.dataset;
    if (d.ppl[slot]) delete d.ppl[slot];
    else d.ppl[slot] = d.wk.n || 2;
  });

/* where: only the selected meals, a column at a time or one by one */
function maWhere(d) {
  const keys = maAll(d),
    days = maDays(keys),
    meals = MS_MEALS.filter((m) => keys.some((k) => mpOccOf(k) === m));
  const sel = (key) =>
    `<select class="lfSel" data-lfc="mgWhere" data-slot="${esc(key)}" aria-label="${esc(lmvSlotName(key))}">${lfOptions(Object.entries(MG_WHERE), mgWhere(key, d) || "home")}</select>`;
  return mgCard(
    "Where will you eat?",
    "Food is planned for “at home” and “take along”.",
    `<div class="mgGrid maW" style="--c:${meals.length}"><b>All</b>${meals.map((m) => `<select class="lfSel" data-lfc="maWhereAll" data-m="${m}" aria-label="All ${esc(LMV_MEAL_NAMES[m])}">${lfOptions([["", LMV_MEAL_NAMES[m] + " …"], ...Object.entries(MG_WHERE)], "")}</select>`).join("")}${days.map((x) => `<b title="${esc(lfDayText(x))}">${esc(mgWd(x))}</b>${meals.map((m) => (keys.includes(`${x}.${m}`) ? sel(`${x}.${m}`) : "<span></span>")).join("")}`).join("")}</div>`,
  );
}
const maWhereSet = (d, keys, v) => {
  for (const k of keys) {
    if (v === "home" && !lmvProposals(mg.mon).has(k)) delete d.where[k];
    else d.where[k] = v;
    /* eaten elsewhere: nothing is cooked for it */
    if (!MG_FOOD.includes(v)) delete d.plan[k];
    else mgRefit(d, k);
  }
};
LF_ACT.mgWhere = (f) => maDo((d) => maWhereSet(d, [f.dataset.slot], f.value));
LF_ACT.maWhereAll = (f) => f.value && maDo((d) => maWhereSet(d, maAll(d).filter((k) => mpOccOf(k) === f.dataset.m), f.value));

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
function maHome(d) {
  const days = maDays(maMain(d).filter((k) => mpOccOf(k) === "dinner")).map(mgDay).filter(Boolean),
    cal = nwCal().ok;
  return mgCard(
    "When will you be home?",
    cal ? "From your calendar. Correct what is not right." : "Your calendar could not be read. Say when you are home.",
    `<ul class="mgLines maH">${days.map((x) => `<li><span><b>${esc(lfDayText(x.d))}</b></span>${mgHomeSel(d, x)}<details data-keep="why${x.d}"><summary aria-label="Why ${esc(lfDayText(x.d))}">Why?</summary><small>${esc(x.why.join(" "))}</small></details></li>`).join("")}</ul>`,
  );
}
/* one day is different from what was thought: its meals get their times again, the recipes stay */
const mgOnlyDay = (day, change) =>
  mgDo((d) => {
    change(d);
    mg.known = null;
    for (const k of Object.keys(d.plan)) if (mpDayOf(k) === day) mgRefit(d, k);
    if (d.way) mgTidy(d);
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
  if (mgOn()) mgDo((d) => Object.keys(d.plan).forEach((k) => mgRefit(d, k)), { quiet: true });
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
LF_ACT.mgKitchen = (b) => maDo((d) => b.dataset.days.split(",").forEach((x) => mgKitchenSet(d, x, b.dataset.v)));

/* ---------- cooking ---------- */
const maHard = () => mgHard().filter((x) => ["tight", "busy", "impossible"].includes(x.ev.level)).map((x) => x.key);
function maHow(d) {
  const hard = maHard(),
    ready = mgReadyLeft(d).filter((p) => maMain(d).some((k) => !p.until || mpDayOf(k) <= p.until)),
    best = hard.length > 1 ? "mix" : "fresh",
    tip = (v, text) => (v === best ? "suggested: " : "") + text;
  return mgCard(
    "How would you like to cook?",
    hard.length > 1
      ? `${mgDaysOf(hard)} leave little time. Preparing dishes ahead could save time on these days.`
      : hard.length
        ? `Only ${mgDaysOf(hard)} leaves little time to cook.`
        : "There is time to cook on every selected day.",
    `${maOpts(
      "how",
      [
        ["", "Let Morrow decide", "whatever saves the most work"],
        ["fresh", "Cook fresh", tip("fresh", "each dish on its day")],
        ["mix", "Combine both", tip("mix", hard.length > 1 ? `ahead for ${mgDaysOf(hard)}` : "ahead for some meals")],
        ["ahead", "Prepare meals ahead", "one or two sessions for all of them"],
        ...(ready.length ? [["ready", "Use what is ready", mgList(ready.slice(0, 2).map((p) => p.name)) + ", then fresh"]] : []),
      ],
      d.how,
    )}<button type="button" class="hmGo maCmp" data-lf="mgCompare">Compare the ways to cook</button>`,
  );
}
function maEffort(d) {
  const n = maMain(d).length,
    times = (e) => mgLimits({ effort: e }, n, mgPrefs()).maxCook;
  const say = (e) => `about ${times(e) === 1 ? "once" : times(e) === 2 ? "twice" : times(e) + " times"} for ${lfCount(n, "meals")}`;
  return mgCard(
    "How often do you want to cook?",
    "Fewer times means bigger portions and leftovers, as long as the dishes keep.",
    maOpts(
      "effort",
      [
        ["", "Let Morrow decide", ""],
        ["little", "As little as possible", say("little")],
        ["few", "A few times", say("few")],
        ["most", "Most days", say("most")],
        ["every", "Every day", "a fresh dish each time"],
      ],
      d.effort,
    ),
  );
}
const MG_LENS = [60, 90, 120, 150, 180];
const maLen = (d) => d.ses?.min || 120;
/* the meals that are prepared: what was said, else by the way of cooking */
function maCover(d) {
  const main = maMain(d);
  if (d.ahead) return d.ahead.filter((k) => main.includes(k));
  const hard = maHard();
  return d.how === "ahead" ? main : hard.length > 1 ? hard : main.slice(0, Math.ceil(main.length / 2));
}
function maPrep(d) {
  const main = maMain(d),
    now = maCover(d),
    set = (label, list) => (list.length > 1 ? mgSwitch("maAheadSet", label, msSame(list, now), { set: list.join() }) : ""),
    upTo = (days) => main.filter((k) => msSetDays(days).includes(mpDayOf(k)));
  return mgCard(
    "What should be prepared ahead?",
    `${lfCount(now.length, "meals")}. The exact time follows in the review.`,
    `<div class="mgRow">${set("Mon–Wed", upTo([1, 2, 3]))}${set("Mon–Thu", upTo([1, 2, 3, 4]))}${set("All", main)}</div><div class="maK">${main.map((k) => mgSwitch("maAhead", maName(k), now.includes(k), { slot: k })).join("")}</div><h4>In how many sessions?</h4>${maOpts("nSes", [[1, "One"], [2, "Two, fresher later"]], d.nSes)}<h4>How much time in all?</h4><div class="mgRow">${MG_LENS.map((n) => mgSwitch("maLen", effTxt(n), n === maLen(d), { n })).join("")}</div>`,
  );
}
LF_ACT.maAhead = (b) =>
  maDo((d) => {
    const now = maCover(d),
      { slot } = b.dataset;
    d.ahead = (now.includes(slot) ? now.filter((k) => k !== slot) : [...now, slot]).sort();
  });
LF_ACT.maAheadSet = (b) => maDo((d) => (d.ahead = b.dataset.set.split(",")));
LF_ACT.maLen = (b) => maDo((d) => (d.ses = { min: +b.dataset.n }));
/* free times at home before the first covered meal */
function mgWins(d, min, cover = maCover(d)) {
  const first = [...cover].sort()[0],
    before = first ? lwAt(mpDayOf(first), 0) : lwAt(lfAdd(mg.mon, 5), 0),
    { days } = mgKnown(),
    get = (end) => mpWindows({ days, mon: mg.mon, minutes: min, before: end, now: Date.now() });
  const early = get(before);
  return (early.length || !first ? early : get(lwAt(mpDayOf(first), 1140))).filter((w, i, all) => all.findIndex((x) => x.s === w.s) === i);
}
function mgSesPlan(d) {
  if (!d.how) return;
  const ahead = ["ahead", "mix"].includes(d.how);
  Object.assign(d, { strat: d.how === "fresh" ? "fresh" : ahead ? "prep" : "", declined: d.how === "fresh", pick: "" });
  if (!ahead) return void Object.assign(d, { cover: null, ses: null, ses2: null });
  const cover = maCover(d),
    len = maLen(d),
    keep = d.ses?.s && d.sessions.some((s) => s.own);
  d.cover = cover;
  d.ses2 = null;
  if (d.nSes === 2 && cover.length > 1) {
    const min = Math.max(60, Math.round(len / 2 / 15) * 15),
      first = mgWins(d, min, cover)[0],
      half = [...cover].sort()[Math.floor(cover.length / 2)];
    const second =
      first &&
      mpWindows({ days: mgKnown().days.filter((x) => x.d > first.d), mon: mg.mon, minutes: min, before: lwAt(mpDayOf(half), 1140), now: Date.now() }).sort((a, b) => b.s - a.s)[0];
    if (second) {
      d.ses = { d: first.d, s: first.s, min, all: len };
      d.ses2 = { d: second.d, s: second.s, min };
      return;
    }
  }
  if (!keep) d.ses = { min: d.ses?.all || len };
}

/* ---------- wishes ---------- */
const MA_ARR = [
  ["alt", "In turn", "A · B · A · B"],
  ["pair", "One after the other", "A · A · B · B"],
];
function maVariety(d) {
  const often = mgPrefs().repeat,
    again = ["twice", "max"].includes(d.vary) || (!d.vary && ["ahead", "mix"].includes(d.how));
  return mgCard(
    "How much variety?",
    `Your preferences allow the same dish ${often === 1 ? "once" : often === 2 ? "twice" : often + " times"} a week.`,
    `${maOpts(
      "vary",
      [
        ["", "Repeat when it is convenient", "within your preferences"],
        ["diff", "Something different every day", "needs the most cooking"],
        ["twice", "The same dish twice", "half the cooking"],
        ["max", "As few dishes as possible", "this goes beyond your preferences"],
      ],
      d.vary,
    )}${again ? `<h4>Repeated dishes</h4>${maOpts("arr", MA_ARR, d.arr || "alt")}` : ""}`,
  );
}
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
  lfDraw();
};
function maRest(d) {
  const p = mgPrefs(),
    list = mpPool(mgRecipes(p), p, "breakfast").ok,
    usual = list.find((r) => r.id === p.breakfast) || (list.length === 1 ? list[0] : null),
    n = mgSlots(d).filter((k) => mpOccOf(k) === "breakfast").length;
  if (!list.length) return mgCard("What about breakfast?", `${lfCount(n, "breakfasts")} selected.`, mgBreakfastOffer());
  return mgCard(
    "What about breakfast?",
    `${lfCount(n, "breakfasts")} selected.`,
    `${maOpts(
      "rest",
      [
        usual ? ["usual", "My usual breakfast", usual.name] : ["usual", "Whatever suits", ""],
        ...(list.length > 1 ? [["rotate", "Different recipes", lfCount(list.length, "recipes")], ["alt", "Alternate between a few", "choose them below"]] : []),
        ["open", "I choose them myself", "they stay open in the plan"],
      ],
      d.rest,
    )}${d.rest === "alt" ? `<div class="maK one">${list.map((r) => mgSwitch("maBrk", r.name, d.brk.includes(r.id), { id: r.id })).join("")}</div>` : ""}`,
  );
}
LF_ACT.maBrk = (b) => maDo((d) => (d.brk = d.brk.includes(b.dataset.id) ? d.brk.filter((x) => x !== b.dataset.id) : [...d.brk, b.dataset.id]));
function maWishes(d) {
  const all = mgRecipes().filter((r) => !r.food && mpCats(r).includes("cooked")),
    must = d.must.map((id) => all.find((r) => r.id === id)).filter(Boolean);
  return mgCard(
    "Any wishes?",
    "All of this is optional.",
    `<label class="maL">A recipe you definitely want<select class="lfSel" data-lfc="maMust">${lfOptions([["", "Choose a recipe"], ...all.filter((r) => !d.must.includes(r.id)).map((r) => [r.id, r.name]).sort((a, b) => a[1].localeCompare(b[1]))], "")}</select></label>${must.length ? `<div class="maT">${must.map((r) => `<button type="button" class="tb" data-lf="maMustNo" data-id="${esc(r.id)}" aria-label="Remove ${esc(r.name)}">${esc(r.name)} <span aria-hidden="true">×</span></button>`).join("")}</div>` : ""}<label class="maL">Ingredients to use up<input type="text" class="lmvIn" data-lfc="maText" data-f="useT" value="${esc(d.useT)}" placeholder="spinach, feta" autocomplete="off"></label><label class="maL">Ingredients to avoid this week<input type="text" class="lmvIn" data-lfc="maText" data-f="avoidT" value="${esc(d.avoidT)}" placeholder="mushrooms" autocomplete="off"></label><p class="mgNote">${lfCount(mgSlots(d).length, "meals")} will be planned. Locked meals stay.</p>`,
  );
}
LF_ACT.maMust = (f) => f.value && maDo((d) => (d.must = [...d.must, f.value]));
LF_ACT.maMustNo = (b) => maDo((d) => (d.must = d.must.filter((x) => x !== b.dataset.id)));
LF_ACT.maText = (f) => maDo((d) => (d[f.dataset.f] = f.value.trim()));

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
  if (mgOn()) mgDo((d) => Object.keys(d.plan).forEach((k) => mgRefit(d, k)), { quiet: true });
  else lfDraw();
};
