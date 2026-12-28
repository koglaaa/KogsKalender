/* ---- Plan my meals: the draft of a week, the preferences, and what is known about the days ----

   One draft per week in _mp_<week>, shared by the three ways of planning, by the grid, the Guide and the Prep tab:
     {v, way ""|"auto"|"guided"|"self", step, ans:{question:true}, status "draft"|"saved", at,
      days:[ymd], meals:["breakfast","lunch","dinner"], where:{slot:"home|packed|out|provided|skip|open"},
      home:{ymd:"HH:MM"}, kitchen:{ymd:"full|reheat|provided|none"}, kitchenAt:{ymd: the trip it was said for, "" = none},
      strat, declined, cover:[slot]|null, ses:{d,s?,min}|null, ses2, variety, rest, pantryOnly, seed,
      plan:{slot:meal}, sessions:[session], open:[{key,why}], m, notes, replace:[slot],
      cal:{jobId:{eventId,cal,s,e}}, wrote:{…}, fail:[…],
      since 3.8 also  sel:[slot]|null the selected meals (null: an older plan, days × meals), selDef, gen (was planned once),
      wk, how, effort, vary, arr, nSes, brk, must, useT, avoidT (answers), ppl:{slot:n}, noReady:[portion id],
      extras:[{id,recipe,name,portions,d}] dishes without a meal, rev the open part of the review, tripSet, have:{key}}      meal, session and option: see life-meal-plan.js
   Preferences and what was learned: _mp_prefs = MP_PREFS + {places:{name:"home"|"away"}, recipes:{id:{keeps,freeze}}, log:[…]}.

   mgDo(change)            one undoable change of the draft, stored at once    mgSet(fields)   the same with fields
   mgPlanInto(d,{gaps})    chooses recipes; what is locked stays. gaps: only what is open. It runs for the buttons that say
                           so (mgGenerate): no answer, time or selection does it by itself
   mgInput(d)              what the engine gets       mgDay(ymd)   what is known about one day */
const MG_PREFS_ID = "_mp_prefs";
const MG_WAYS = [
  ["auto", "Plan for me", "Choose your meals and let Morrow fill the week."],
  ["guided", "Plan with me", "Choose your meals and answer a few questions."],
  ["self", "I'll plan myself", "Browse recipes and place them directly into your week."],
];
const MG_FOOD = ["home", "packed"];
/* key: the week it was read for; res: the plans of the last round (made again when missing); undo and redo hold drafts */
let mg = {
  key: "",
  mon: "",
  d: null,
  undo: [],
  redo: [],
  res: null,
  tab: "week",
  slot: "",
  sel: "",
  rec: "",
  recN: 0,
  swap: false,
  run: "",
  warn: null,
  known: null,
  queue: Promise.resolve(),
};

/* ---------- preferences ---------- */
function mgPrefs() {
  const { id, ...own } = lfDoc(MG_PREFS_ID) || {},
    { avoid, tags, maxMin } = lmvPrefs();
  const p = { ...MP_PREFS, places: {}, recipes: {}, log: [], ...own };
  return { ...p, avoid, tags, maxMin, first: nwPref().first };
}
async function mgPrefSave(fields) {
  const { id, ...old } = lfDoc(MG_PREFS_ID) || {};
  return lfSaveDoc(MG_PREFS_ID, { ...old, ...fields });
}
/* what the approved weeks have in common, unless that is switched off */
const mgLearned = (p = mgPrefs()) => (p.learn ? mpLearn(p.log) : {});
const mgShopDay = (p = mgPrefs()) => (p.learnShop ? mpShopDay(wtFood()?.bought) : null);
/* recipes with what only this page knows about them */
function mgRecipes(p = mgPrefs()) {
  return lmvRecipes().map((r) => ({
    ...r,
    ...Object.fromEntries(Object.entries(p.recipes[r.id] || {}).filter(([, v]) => v != null)),
  }));
}

/* ---------- the draft ---------- */
const mgDocId = (key) => "_mp_" + key;
function mgNew(mon) {
  const p = mgPrefs(),
    days = mgLearned(p).days?.v || p.days;
  return {
    ...{
      v: 1,
      week: lfWeekKey(mon),
      way: "",
      step: "",
      ans: {},
      status: "draft",
      at: Date.now(),
      born: Date.now().toString(36),
    },
    ...{
      days: lmvDays(mon).filter((d) => days.includes(lfParse(d).getDay())),
      meals: [...p.meals],
      where: {},
      home: {},
      kitchen: {},
      kitchenAt: {},
    },
    ...{
      strat: "",
      declined: false,
      cover: null,
      ses: null,
      ses2: null,
      variety: "auto",
      rest: "usual",
      pantryOnly: false,
      seed: 0,
    },
    ...{ sel: null, selDef: false, gen: false, wk: {}, how: "", effort: "", vary: "", arr: "", nSes: 1, ahead: null, brk: [], must: [] },
    ...{ useT: "", avoidT: "", ppl: {}, noReady: [], extras: [], more: {}, have: {}, rev: "eat", tripSet: null, asks: [] },
    ...{ plan: {}, sessions: [], open: [], notes: [], m: null, pick: "", replace: [], cal: {}, fail: [] },
  };
}
/* the draft of the shown week, read once per week; an empty one is only stored when something is decided */
function mgLoad(mon = lmvMonday()) {
  const key = lfWeekKey(mon);
  if (mg.key !== key) {
    const { id, ...stored } = lfDoc(mgDocId(key)) || {};
    mg = {
      ...mg,
      key,
      mon,
      d: mgUpgrade({ ...mgNew(mon), ...(stored.v ? stored : {}) }, mon),
      undo: [],
      redo: [],
      res: null,
      slot: "",
      sel: "",
      rec: "",
      swap: false,
      run: "",
      warn: null,
      known: null,
    };
  }
  return mg.d;
}
/* an open draft from before 3.8 gets its selected meals: what its days and meals meant, and what is planned already */
function mgUpgrade(d, mon) {
  if (d.sel || d.status === "saved" || !d.way) return d;
  const plan = Object.keys(d.plan);
  return {
    ...d,
    sel: [...new Set([...lmvDays(mon).flatMap((x) => MS_MEALS.map((m) => `${x}.${m}`)).filter((k) => MG_FOOD.includes(mgWhere(k, d))), ...plan])].sort(),
    selDef: true,
    gen: plan.length > 0,
    step: d.step === "check" ? "check" : plan.length ? "" : d.way === "self" ? "" : "slots",
  };
}
const mgOn = (d = mg.d) => !!d && d.status === "draft" && !!d.way;
/* the draft that is still open, of the shown week or of the next one that has one: what it needs is not on any list yet */
function mgOpenDraft() {
  const from = lfWeekKey(lfToday()),
    open = (d) => d?.v && d.status === "draft" && d.way && d.week >= from && Object.keys(d.plan || {}).length > 0;
  if (!(mg.key && open(mg.d)) && lfCurrentView()?.id !== "meals" && !mg.run) {
    const next = lfDocs("_mp_")
      .filter(open)
      .sort((a, b) => (a.week < b.week ? -1 : 1))[0];
    if (next) mgLoad(lmvMondayOf(next.week));
  }
  if (!mg.key || !open(mg.d)) return null;
  return { mon: mg.mon, label: lmvWeekLabel(mg.mon).split(" · ")[0], items: lmvNeeds(mgWeekAfter(mg.d)) };
}
/* one write after the other, always the newest state */
function mgStore() {
  const id = mgDocId(mg.key),
    d = structuredClone(mg.d);
  mg.queue = mg.queue.then(() => lfSaveDoc(id, d)).catch((e) => console.error(e));
  return mg.queue;
}
function mgDo(change, { quiet: still = false } = {}) {
  if (mg.run) return;
  const before = structuredClone(mg.d);
  change(mg.d);
  mg.known = mg.res = mg.warn = null;
  if (JSON.stringify(before) === JSON.stringify(mg.d)) return void lfDraw();
  mg.d.at = Date.now();
  if (!still) {
    mg.undo = [...mg.undo.slice(-49), before];
    mg.redo = [];
  }
  mgStore();
  lfDraw();
}
function mgStep(from, to) {
  if (!from.length || mg.run) return;
  to.push(mg.d);
  mg.d = from.pop();
  Object.assign(mg, { res: null, known: null, warn: null });
  mgStore();
  lfDraw();
}
LF_ACT.mgUndo = () => mgStep(mg.undo, mg.redo);
LF_ACT.mgRedo = () => mgStep(mg.redo, mg.undo);

/* ---------- the days ---------- */
/* everything in the calendar, with the place, and what Your next week has planned but not written yet */
function mgEvents(list = allEvents(false)) {
  const p = mgPrefs(),
    sport = new Set([...lf.goals.values()].filter((g) => g.area === "fitness").map((g) => g.id)),
    known = new Map(lfSessions().map((x) => [x.id, x.g]));
  const mine = new Set(
    lfDocs("_mp_")
      .flatMap((x) => [...Object.entries(x.was || {}), ...Object.entries(x.cal || {})])
      .filter(([id]) => /^[cer]:/.test(id))
      .map(([, x]) => x.eventId),
  );
  const own = list.filter((x) => !mine.has(x.ev.id)).map((x) => {
    const ev = { ...nwEvent(x), loc: String(x.ev.location || "") };
    return sport.has(known.get(ev.id)) ? { ...ev, train: true } : ev;
  });
  const drafts = lfDocs("_lw_")
    .flatMap((w) =>
      Object.values(w.ops || {}).filter(
        (o) =>
          o && !o.eventId && !o.mv && !w.answers?.off?.includes(o.id) && !["cook", "shop", "rest"].includes(o.kind),
      ),
    )
    .map((o) => ({
      id: o.id,
      name: o.name,
      s: o.s,
      e: o.e,
      kind: "event",
      own: true,
      draft: true,
      loc: "",
      train: sport.has(o.goalId),
    }));
  return { events: [...own, ...drafts].filter((x) => x.e > x.s), places: p.places };
}
/* entries over several days; what they mean may be answered in Your next week already */
function mgTrips(events, from, to) {
  const said = lfDocs("_lw_").flatMap((w) => Object.values(w.answers?.trips || {}));
  return lrTrips(events, from, to)
    .map((t) => ({ ...t, is: said.find((x) => x.key === t.key || x.ids?.some((id) => t.ids.includes(id)))?.is || "" }))
    .filter((t) => t.is !== "usual");
}
/* the kitchen somebody told for a day. It belongs to the trip it was told for: when that has moved, it is asked again */
const mgTripName = (t) => (t ? mpNameKey(t.name) : "");
function mgKitchenOf(d, day, trip) {
  const at = d.kitchenAt?.[day];
  return at === undefined || at === mgTripName(trip) ? d.kitchen[day] || "" : "";
}
function mgKitchenSet(d, day, v) {
  if (v) d.kitchen[day] = v;
  else delete d.kitchen[day];
  d.kitchenAt = { ...d.kitchenAt, [day]: mgTripName(mgDay(day)?.trip) };
}
/* the days from today, or from the Thursday before the week, to its Sunday */
function mgKnown(fresh = null) {
  if (mg.known && !fresh) return mg.known;
  const p = mgPrefs(),
    { events } = mgEvents(fresh || undefined),
    today = lfToday(),
    from = [today, lfAdd(mg.mon, -4)].sort()[1],
    end = lfAdd(mg.mon, 6),
    trips = mgTrips(events, from, end),
    cal = nwCal();
  const days = [];
  for (let d = from; d <= end; d = lfAdd(d, 1)) {
    const trip = trips.find((t) => t.days.includes(d)),
      day = mpDay({
        d,
        events: events.filter((x) => x.kind === "event" && lfYmd(x.s) <= d && lfYmd(x.e) >= d),
        prefs: p,
        home: mg.d.home[d] || "",
        kitchen: mgKitchenOf(mg.d, d, trip),
        trip: trip || null,
      });
    if (!cal.ok) Object.assign(day, { est: true, why: ["The calendar could not be read.", ...day.why.slice(1)] });
    days.push(day);
  }
  const known = { days, trips, cal, by: new Map(days.map((x) => [x.d, x])) };
  if (!fresh) mg.known = known;
  return known;
}
const mgDay = (d) => mgKnown().by.get(d);
/* on Thursday and Friday: a next week without meals and with two evenings or more that leave little time to cook.
   Only for those who asked for it, and not once a plan was started, declined or saved */
function mgBusyNext(now) {
  const p = mgPrefs(),
    today = lfYmd(now);
  if (!p.remind || ![4, 5].includes(lfParse(today).getDay())) return null;
  const monday = lfAdd(lfWeekStart(today), 7),
    key = lfWeekKey(monday);
  if (lfDoc(mgDocId(key))?.v || Object.values(lfDoc("_mw_" + key)?.slots || {}).some(Boolean)) return null;
  const pool = mpPool(mgRecipes(p), { avoid: p.avoid, occ: "dinner" }).ok,
    days = lmvDays(monday).filter((d) => p.days.includes(lfParse(d).getDay()));
  const hard = days.filter((d) => {
    const events = lfNiDay(d, now)?.map((x) => ({ ...x, kind: "event" }));
    return events && ["tight", "busy", "impossible"].includes(mpEvening(mpDay({ d, events, prefs: p }), pool, p).level);
  });
  return hard.length > 1 ? { monday, days: hard } : null;
}

/* ---------- which meals ---------- */
const MS_MEALS = [...LM_MEALS, "snack"];
const mgWhere = (key, d = mg.d) =>
  d.where[key] ||
  (d.sel
    ? d.sel.includes(key) || d.cover?.includes(key)
      ? "home"
      : ""
    : d.days.includes(key.slice(0, 10)) && d.meals.includes(key.slice(11))
    ? "home"
    : key.slice(11) === "lunch"
      ? "out"
      : "");
/* the meals the plan is about: chosen, with food needed, not over, not filled by hand and not covered by the calendar */
function mgSlots(d = mg.d) {
  const today = lfToday(),
    covered = lmvProposals(mg.mon),
    out = [];
  const days = [...new Set([...lmvDays(mg.mon), ...(d.cover || []).map(mpDayOf)])].sort();
  for (const day of days)
    for (const meal of MS_MEALS) {
      const key = day + "." + meal,
        chosen = MG_FOOD.includes(mgWhere(key, d)) || d.cover?.includes(key);
      if (!chosen || day < today) continue;
      if (lmvWeek(lmvWeekId(day)).slots[key] && !d.replace.includes(key)) continue;
      if (covered.has(key) && !d.where[key]) continue;
      out.push(key);
    }
  return out;
}
const mgDinners = () => mgSlots().filter((k) => !mpLight(k));

/* ---------- planning ---------- */
/* portions that were cooked, or will be, and belong to no meal yet; also those that only Morrow Table knows */
function mgPortions(p = mgPrefs()) {
  const today = lfToday(),
    until = (r, d) => (r && d && mpKeeps(r, p).days !== null ? lfAdd(d, mpKeeps(r, p).days) : null),
    recipes = new Map(mgRecipes(p).map((r) => [r.id, r]));
  const own = [...lmvBatches().values()]
    .filter((b) => b.left > 0 && b.d && lfDiff(b.d, mg.mon) <= 30)
    .map((b) => ({
      id: b.id,
      recipe: b.recipe,
      name: b.name,
      left: b.left,
      d: b.d,
      done: b.done,
      until: b.frozen ? null : until(recipes.get(b.recipe), b.d),
      frozen: b.frozen,
    }))
    .filter((b) => b.frozen || (b.until ? b.until >= today : lfDiff(b.d, today) <= 1));
  const names = new Set([...lmvBatches().values()].map((b) => lmFold(b.name)));
  const table = (wtFood()?.stock || [])
    .filter((x) => x.kind === "batch" && x.q >= 1 && !names.has(lmFold(x.name)) && x.date?.d >= today)
    .map((x) => ({
      id:
        "t" +
        lfSafe(x.name + x.date.d)
          .split("_")
          .at(-1),
      name: x.name,
      recipe: "",
      left: Math.floor(x.q),
      d: today,
      until: x.date.d,
      done: true,
      table: true,
    }));
  return [...own, ...table];
}
/* how often to cook, and how often one dish may come, from the answers */
function mgLimits(d, n, p) {
  const cook = { little: Math.ceil(n / 4), few: Math.ceil(n / 2.5), most: Math.max(1, n - 1) }[d.effort] || 0,
    vary = { twice: Math.ceil(n / 2), max: Math.ceil(n / 4) }[d.vary] || 0,
    both = [cook, vary].filter(Boolean);
  return {
    repeat: { diff: 1, twice: 2, max: Math.max(p.repeat, Math.ceil(n / Math.max(1, Math.ceil(n / 4)))) }[d.vary] || p.repeat,
    maxCook: both.length ? Math.max(1, Math.min(...both)) : 0,
    extraMax: d.vary === "diff" ? 1 : d.vary === "twice" ? 2 : 0,
  };
}
const mgWords = (text) =>
  String(text || "")
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
function mgInput(d = mg.d, { locked = null, known = mgKnown() } = {}) {
  const own = mgPrefs(),
    main = mgSlots(d).filter((k) => !mpLight(k)).length,
    limits = mgLimits(d, main, own),
    p = {
      ...own,
      repeat: limits.repeat,
      avoid: [...(own.avoid || []), ...mgWords(d.avoidT)],
      ...(d.wk?.busy && { maxMin: Math.min(own.maxMin || 30, 30) }),
    },
    slots = mgSlots(d),
    has = !!wtFood()?.stock?.length || Object.keys(lmvOwnStock()).length > 0;
  const lock = locked || Object.fromEntries(Object.entries(d.plan).filter(([k, m]) => m.lock && slots.includes(k)));
  return {
    ...{
      key: mg.key + d.born,
      mon: mg.mon,
      slots,
      days: known.days,
      recipes: mgRecipes(p),
      prefs: p,
      now: Date.now(),
      locked: lock,
      sessions: d.sessions,
    },
    ...{
      portions: mgReadyLeft(d),
      useStock: d.how === "ready",
      packed: slots.filter((k) => mgWhere(k, d) === "packed"),
      must: d.must,
      want: mgWords(d.useT),
      brk: d.brk,
      maxCook: limits.maxCook,
      extraMax: limits.extraMax,
      pantry: has ? lmvPantry("_mw_" + mg.key) : null,
      recent: lmvRecent(mg.mon),
      affinity: p.learn ? mpAffinity(p.log) : new Map(),
    },
    ...{
      seed: d.seed,
      strat: d.strat,
      declined: d.declined,
      cover: d.cover,
      ses: d.ses,
      ses2: d.ses2,
      variety: d.arr || (d.vary === "diff" ? "max" : d.vary === "max" ? "one" : d.variety),
      rest: d.rest,
      pantryOnly: d.pantryOnly,
    },
  };
}
/* the option that is taken: the one picked, else what earlier weeks had, when it is as good, else the best */
function mgChoose(res, d) {
  const best = res.options[0],
    usual = mgLearned().strat?.v,
    as = (o) => o.m.open <= best.m.open && o.m.late <= best.m.late;
  return (
    res.options.find((o) => o.id === d.pick) ||
    (!d.strat && res.options.find((o) => o.strat === usual && as(o))) ||
    best
  );
}
function mgTake(d, o) {
  Object.assign(d, {
    plan: structuredClone(o.meals),
    sessions: structuredClone(o.sessions),
    open: o.open,
    notes: o.notes,
    m: o.m,
    got: o.id,
  });
}
/* only: other days keep what they have, as long as they have something */
function mgPlanInto(d, { only = null, gaps = false } = {}) {
  mg.known = null;
  const stay =
    only || gaps
      ? Object.fromEntries(Object.entries(d.plan).filter(([k, m]) => m.lock || gaps || !only.includes(mpDayOf(k))))
      : null;
  const slots = mgSlots(d);
  const locked = stay && Object.fromEntries(Object.entries(stay).filter(([k]) => slots.includes(k)));
  mgSesPlan(d);
  mg.res = mpPlan(mgInput(d, { locked }));
  mgTake(d, mgChoose(mg.res, d));
  d.asks = mg.res.asks;
  d.gen = true;
  mgTidy(d);
}
/* ---------- single changes ---------- */
/* portions and meals of a session always follow the plan: nothing stale stays behind */
function mgTidy(d) {
  const uses = (batch) => Object.keys(d.plan).filter((k) => d.plan[k].batch === batch);
  for (const s of d.sessions) {
    for (const x of s.dishes) x.portions = Math.max(lfSum(uses(x.batch).map((k) => mgPpl(d, k))), x.min || 0);
    s.dishes = s.dishes.filter((x) => x.portions);
    s.slots = Object.keys(d.plan)
      .filter((k) => d.plan[k].ses === s.id)
      .sort();
  }
  d.sessions = d.sessions.filter((s) => s.dishes.length);
  /* leftovers of a dinner that is not cooked any more */
  const lost = new Map();
  for (const [k, m] of Object.entries(d.plan))
    if (m.kind === "extra" && !Object.values(d.plan).some((x) => x.kind === "fresh" && x.batch === m.batch)) {
      lost.set(k, `${m.name} is not cooked before it any more`);
      delete d.plan[k];
    }
  const slots = mgSlots(d);
  d.open = slots
    .filter((k) => !d.plan[k])
    .map((key) => (lost.has(key) ? { key, why: lost.get(key) } : d.open.find((x) => x.key === key) || { key, why: "" }));
}
/* how many eat a meal */
const mgPpl = (d, key) => d.ppl?.[key] || mgPrefs().people;
/* a meal belongs to the selected ones from now on */
function mgInclude(d, key) {
  if (d.sel && !d.sel.includes(key)) d.sel = [...d.sel, key].sort();
  if (!MG_FOOD.includes(mgWhere(key, d)) || (d.sel && lmvProposals(mg.mon).has(key))) d.where[key] = "home";
}
/* the time of a meal on its day. A time that was typed stays; what does not work is marked, never changed */
function mgRefit(d, key) {
  const m = d.plan[key];
  if (!m) return;
  delete m.bad;
  delete m.no;
  const ses = m.ses && d.sessions.find((s) => s.id === m.ses),
    p = mgPrefs(),
    recipe = mgRecipes(p).find((r) => r.id === m.recipe);
  if (!mpLight(key) && !m.own) {
    const day = mgDay(mpDayOf(key)),
      fit = day && mgWhere(key, d) !== "packed" ? mpFit(day, mpTimes(recipe || {}, p, m.kind === "fresh" ? "fresh" : "left"), p, mpOccOf(key)) : null;
    Object.assign(m, { start: fit?.start ?? null, serve: fit?.serve ?? null, tier: fit?.tier ?? 0 });
    if (day && !fit && mgWhere(key, d) !== "packed") m.bad = true;
  }
  if (ses && (m.serve || lwAt(mpDayOf(key), 1140)) < ses.e) Object.assign(m, { bad: true, no: `is cooked on ${mgSpan(ses.s, ses.e)}, after this meal` });
  else if (ses && recipe && !mpReach(recipe, p, ses.d, mpDayOf(key)))
    Object.assign(m, { bad: true, no: mpKeeps(recipe, p).days === null ? "nobody said how long it keeps" : `keeps ${lfCount(mpKeeps(recipe, p).days, "days")} after cooking` });
}
/* one meal by hand: it is locked, so that planning again does not touch it */
function mgPut(d, key, recipe, { course = false } = {}) {
  if (!recipe) return;
  const current = d.plan[key];
  if (course && !current) return;
  if (course) {
    const courses = current.courses || [];
    if (current.recipe === recipe.id || courses.some((x) => x.recipe === recipe.id)) return;
    current.courses = [...courses, { recipe: recipe.id, name: recipe.name, portions: mgPpl(d, key) }];
    mgTidy(d);
    return;
  }
  mgInclude(d, key);
  d.plan[key] = { kind: "fresh", recipe: recipe.id, name: recipe.name, batch: "p" + lfNewId(), tier: 0, lock: true, hand: true };
  mgRefit(d, key);
  mgTidy(d);
}
/* two meals change places, or one moves to an empty place; a portion never comes before it is cooked */
function mgSwap(d, a, b) {
  const x = d.plan[a],
    y = d.plan[b];
  /* a place that was not selected takes the selection along */
  if (d.sel && !d.sel.includes(b)) d.sel = d.sel.filter((k) => k !== a);
  for (const [key, m] of [
    [b, x],
    [a, y],
  ]) {
    if (!m) {
      delete d.plan[key];
      continue;
    }
    mgInclude(d, key);
    const { own, ...rest } = m;
    d.plan[key] = { ...rest, lock: true };
    mgRefit(d, key);
  }
  mgTidy(d);
}
/* the same meal once more: a portion more where that works, else cooked again */
function mgCopyTo(d, from, to) {
  const m = d.plan[from],
    r = m && mgRecipes().find((x) => x.id === m.recipe);
  if (!m || from === to) return;
  if (m.kind === "prep" && !mgMoveNo(d, from, to)) {
    mgInclude(d, to);
    const { own, ...rest } = m;
    d.plan[to] = { ...rest, lock: true };
    mgRefit(d, to);
    return void mgTidy(d);
  }
  if (r) mgPut(d, to, r);
  else toast("There is no second portion of it.");
}
/* why a prepared meal cannot go to another day, "" when it can */
function mgMoveNo(d, from, to) {
  const p = mgPrefs();
  for (const [m, key] of [
    [d.plan[from], to],
    [d.plan[to], from],
  ]) {
    if (!m) continue;
    const ses = m.ses && d.sessions.find((s) => s.id === m.ses),
      first =
        m.kind === "extra"
          ? Object.keys(d.plan).find((k) => d.plan[k].kind === "fresh" && d.plan[k].batch === m.batch)
          : null,
      cooked = ses ? ses.d : first ? mpDayOf(first) : null,
      recipe = mgRecipes(p).find((r) => r.id === m.recipe);
    if (cooked && mpDayOf(key) < cooked) return `${m.name} is cooked on ${lfDayText(cooked)}, after this meal.`;
    if (cooked && recipe && !mpReach(recipe, p, cooked, mpDayOf(key)))
      return `${m.name} is cooked on ${lfDayText(cooked)} and ${mpKeeps(recipe, p).days === null ? "nobody said how long it keeps" : `keeps ${lfCount(mpKeeps(recipe, p).days, "days")}`}.`;
  }
  return "";
}
/* the session at another time. Its meals stay; one that would come before it, or after what keeps, is marked */
function mgSesTo(id, s, e) {
  mgDo((d) => {
    const ses = d.sessions.find((x) => x.id === id);
    if (!ses) return;
    const min = Math.round((e - s) / LW_MIN);
    Object.assign(ses, { d: lfYmd(s), s, e, min, own: true });
    if (d.sessions.length === 1) d.ses = { d: ses.d, s, min };
    for (const k of Object.keys(d.plan)) if (d.plan[k].ses === id) mgRefit(d, k);
    mgTidy(d);
  });
}

/* ---------- accepted weeks ---------- */
/* a planned dinner that the calendar does not allow any more */
function mgBroken() {
  if (mg.d.status !== "saved" || !mgKnown().cal.ok) return [];
  const p = mgPrefs(),
    week = lmvWeek("_mw_" + mg.key),
    batches = lmvBatches(),
    recipes = new Map(mgRecipes(p).map((r) => [r.id, r]));
  return Object.entries(week.slots)
    .filter(
      ([k, s]) =>
        mpOccOf(k) === "dinner" &&
        k.slice(0, 10) >= lfToday() &&
        lmHome(s) &&
        !s.ok &&
        recipes.has(batches.get(s.batch)?.recipe),
    )
    .filter(([k, s]) => {
      const day = mgDay(mpDayOf(k)),
        r = recipes.get(batches.get(s.batch).recipe);
      return (
        day && !(mg.d.kept || []).includes(k) && !mpFit(day, mpTimes(r, p, s.kind === "cook" ? "fresh" : "left"), p)
      );
    })
    .map(([k, s]) => ({ key: k, name: batches.get(s.batch).name, day: mgDay(mpDayOf(k)) }));
}
