/* ---- Plan my meals: saving, and taking it back ----

   Nothing leaves the draft before "Apply weekly plan" in the review (life-meal-review.js). Each destination has its own box:
   the meal plan, the shopping list of Morrow Table, and what goes into the calendar. Right before saving the calendar is
   asked again; when the plan does not fit any more, it says so and saves nothing.
   Everything written has an id from the draft (batches, sessions) or is looked up first (events, list), so saving twice, or
   again after a failure, adds nothing twice. d.fail lists what did not work: [{what:"cal"|"shop", id, text}]. */
const mgSesName = (s) => `Cook ahead: ${s.dishes.map((x) => x.name).join(", ")}`;
/* what Morrow does: the calendar only when it is asked for, and then again the next time */
const MG_BOX = { shop: true, cal: false, cook: false, eat: false, trip: false, rem: false };
const mgBoxes = (d) => ({ ...MG_BOX, ...mgPrefs().box, ...d.box });
/* every entry the plan could put into the calendar: [{id, box, name, s, e, more}]. The review shows them, saving writes
   those whose box is ticked */
function mgJobs(d) {
  const p = mgPrefs(),
    out = [],
    add = (id, box, name, s, e, more = {}) => s && e > s && s > Date.now() && out.push({ id, box, name, s, e, more });
  for (const s of d.sessions) add(s.id, "cal", mgSesName(s), s.s, s.e);
  const keys = Object.keys(d.plan)
    .filter((k) => !mpLight(k) && d.plan[k].serve)
    .sort(mpByDay);
  for (const k of keys) {
    const m = d.plan[k];
    if (m.kind === "fresh") add("c:" + k, "cook", `Cook: ${m.name}`, m.start, m.serve);
    add("e:" + k, "eat", `${LMV_MEAL_NAMES[mpOccOf(k)]}: ${m.name}`, m.serve, m.serve + p.eat * LW_MIN);
  }
  const trip = d.tripSet || mgTripAt(d);
  if (trip) add("trip", "trip", "Groceries", trip.s, trip.e);
  /* the evening before: what has to thaw, and that there is something to cook */
  for (const k of keys)
    if (d.plan[k].frozen) {
      const at = lwAt(lfAdd(mpDayOf(k), -1), 1140);
      add("r:" + k, "rem", `Take ${d.plan[k].name} out of the freezer`, at, at + 15 * LW_MIN);
    }
  for (const s of d.sessions) {
    const at = lwAt(lfAdd(s.d, -1), 1140);
    add("r:" + s.id, "rem", `Get ready to cook ahead: ${s.dishes.map((x) => x.name).join(", ")}`, at, at + 15 * LW_MIN);
  }
  return out;
}
function mgTripAt(d) {
  const { trip } = mgTripFor(mgShopNeed(d).needs);
  return trip ? { s: trip.s, e: trip.s + trip.min * LW_MIN } : null;
}

/* ---------- shopping ---------- */
/* one trip before the first cooking that needs something. needs: [{at}] */
function mgTripFor(needs) {
  return mpShopping({ needs, days: mgKnown().days, now: Date.now(), learned: mgShopDay()?.v ?? null, prefs: mgPrefs() });
}
/* when each planned dish is cooked */
function mgCookAt(d) {
  const at = new Map();
  for (const s of d.sessions) for (const x of s.dishes) at.set(x.batch, s.s);
  for (const [k, m] of Object.entries(d.plan)) if (m.kind === "fresh") at.set(m.batch, Math.min(at.get(m.batch) ?? Infinity, m.start ?? lwAt(mpDayOf(k), mpLight(k) ? 420 : 1080)));
  return at;
}
/* the week as it will be, for the shopping list: nothing is written */
function mgWeekAfter(d) {
  const w = lmvWeek("_mw_" + mg.key),
    { slots, batches } = mgBuild(d),
    gone = Object.keys(mgReplaced(d));
  const own = Object.fromEntries(Object.entries(slots).filter(([k]) => lmvWeekId(mpDayOf(k)) === "_mw_" + mg.key)),
    stay = Object.fromEntries(Object.entries(w.batches).filter(([b]) => !gone.includes(b)));
  return { ...w, slots: { ...w.slots, ...own }, batches: { ...stay, ...batches }, have: { ...w.have, ...d.have } };
}
/* saved dishes that nobody eats any more once their meals are planned anew: they are not cooked and not bought */
function mgReplaced(d) {
  const w = lmvWeek("_mw_" + mg.key),
    out = {};
  for (const k of d.replace) {
    if (!d.plan[k] && !["out", "provided", "skip"].includes(d.where[k])) continue;
    const id = w.slots[k]?.batch,
      b = lmvBatches().get(id);
    if (b && !b.done && w.batches[id] && b.slots.every((x) => d.replace.includes(x))) out[id] = w.batches[id];
  }
  return out;
}
function mgShopNeed(d) {
  const week = mgWeekAfter(d),
    items = lmvShopData(week)
      .flatMap((g) => g.items)
      .filter(lmvMissing);
  const { byId, at } = { byId: new Map(mgRecipes().map((r) => [r.id, r])), at: mgCookAt(d) };
  const needs = [...at]
    .filter(([batch]) => {
      const r = byId.get(week.batches[batch]?.recipe);
      return r && (r.ing || []).some((i) => items.some((x) => x.key === lmKey(i.n)));
    })
    .map(([batch, t]) => ({ key: batch, at: t }));
  return { items, needs };
}
function mgShopLine(d) {
  const { items, needs } = mgShopNeed(d);
  if (!items.length) return "";
  const { trip, late } = mgTripFor(needs);
  const lateText = late.length ? " Some of it is needed before a shop is open: check what you have at home." : "";
  if (!trip) return `${lfCount(items.length, "ingredients")} to buy, but no shop is open before you cook. Check what you have at home, or cook later.`;
  const day = `${lfDayText(trip.d)}${trip.way ? ` on the way home, from ${lwHm(trip.s)}` : ` around ${lwHm(trip.s)}`}`,
    usual = mgShopDay()?.v === lfParse(trip.d).getDay() ? ", your usual shopping day" : "";
  return `${lfCount(items.length, "ingredients")} to buy: ${day}${usual}.${trip.note === "check hours" ? " Shops may close early that day." : ""}${lateText}`;
}

/* ---------- the check ---------- */
function mgMealText(key, m) {
  if (m.kind === "prep") {
    const s = mg.d.sessions.find((x) => x.id === m.ses);
    return `prep on ${s ? lfDayText(s.d) : "an earlier day"}${m.frozen ? ", frozen: take it out the day before" : ""}`;
  }
  if (m.kind === "extra") return `leftovers from ${lfDayText(mpDayOf(m.from || key))}`;
  if (m.kind === "stock") return m.frozen ? "ready at home, in the freezer" : "ready at home";
  if (mpLight(key)) return "";
  return m.start ? `cook ${lwHm(m.start)}, eat ${lwHm(m.serve)}` : "cook fresh";
}
/* what the plan asks of the user that is not as they like it */
function mgWarnings(d) {
  const p = mgPrefs(),
    out = [];
  for (const [k, m] of Object.entries(d.plan).sort()) {
    if (mpLight(k)) continue;
    const day = lfDayText(mpDayOf(k));
    if (m.bad) out.push(`${day}: ${m.name} ${m.no || "does not fit the time at home"}.`);
    else if (m.tier === 2) out.push(`${day}: ${m.name} would be ready at ${lwHm(m.serve)}, later than ${lwHm(lwAt(mpDayOf(k), p.to * 60))}.`);
  }
  return out;
}
/* training around the dinners; only a proposal, the times are chosen in Your next week */
function mgTrainHtml(d) {
  const goals = [...lf.goals.values()].filter((g) => !g.archived && g.area === "fitness" && lfRhythm(g) && g.minutes !== 0);
  if (!goals.length) return "";
  const min = goals[0].minutes || 60,
    p = mgPrefs();
  const rows = lmvDays(mg.mon)
    .map((x) => ({ day: mgDay(x), meal: d.plan[x + ".dinner"] }))
    .filter((x) => x.day && x.meal)
    .map(({ day, meal }) => ({ day, t: mpTraining(day, meal, min, p)[0] }))
    .filter((x) => x.t);
  if (!rows.length) return "";
  const text = ({ day, t }) => `<li><b>${esc(mgWd(day.d))}</b> ${t.ok ? `${lwHm(t.s)}–${lwHm(t.e)}, ${esc(t.why)}` : "no room beside dinner"}</li>`;
  return `<details class="mgTrain" data-keep="mgTrain"><summary>When you could train</summary><ul>${rows.map(text).join("")}</ul><button type="button" class="tb" data-lf="view" data-view="week">Open Your next week</button></details>`;
}
/* ticked once, it is ticked the next time too */
LF_ACT.mgBox = (f) => {
  const box = { ...mgBoxes(mg.d), [f.dataset.box]: f.checked };
  mgPrefSave({ box });
  mgDo((d) => (d.box = box), { quiet: true });
};

/* ---------- saving ---------- */
/* the draft as slots, batches and sessions of the meal weeks */
function mgBuild(d) {
  const slots = {},
    batches = {},
    sessions = {},
    p = mgPrefs();
  for (const s of d.sessions) {
    sessions[s.id] = { s: s.s, e: s.e, dishes: s.dishes.map((x) => x.batch), slots: s.slots };
    for (const x of s.dishes) batches[x.batch] = { recipe: x.recipe, name: x.name, portions: x.portions, d: s.d, ses: s.id };
  }
  const table = new Map(mgPortions(p).filter((x) => x.table).map((x) => [x.id, x]));
  for (const [k, m] of Object.entries(d.plan)) {
    if (m.kind === "fresh") batches[m.batch] = { recipe: m.recipe, name: m.name, portions: mgMade(d, m.batch), d: mpDayOf(k) };
    if (m.kind === "stock" && table.has(m.batch))
      batches[m.batch] = { recipe: "", name: m.name, portions: table.get(m.batch).left, d: lfToday(), done: true, origin: "stock" };
    const n = mgPpl(d, k);
    slots[k] = {
      kind: m.kind === "fresh" ? "cook" : "left",
      batch: m.batch,
      ...(n > 1 && { n }),
      ...(m.courses?.length && {
        courses: m.courses.map((course) => ({
          ...course,
          recipe: course.recipe,
          name: course.name,
          portions: course.portions,
        })),
      }),
      ...(m.serve && { t: lwHm(m.serve) }),
    };
  }
  /* cooked without a meal: portions that are free */
  for (const x of d.extras || []) batches[x.id] = { recipe: x.recipe, name: x.name, portions: x.portions, d: x.d || null };
  /* decided without cooking */
  for (const k of d.sel || []) {
    const how = !slots[k] && msFreeOr(d, k) && d.where[k];
    if (how === "out") slots[k] = { kind: "out" };
    if (how === "provided") slots[k] = { kind: "none", note: "Food provided" };
    if (how === "skip") slots[k] = { kind: "none" };
  }
  return { slots, batches, sessions };
}
/* nothing saved there, or it was picked to be planned anew */
const msFreeOr = (d, k) => msFree(k) || (mpDayOf(k) >= lfToday() && d.replace.includes(k));
/* portions of a dish that is cooked for its meals, or more when that was asked for */
const mgMade = (d, batch) =>
  Math.max(
    lfSum(
      Object.keys(d.plan)
        .filter((k) => d.plan[k].batch === batch)
        .map((k) => mgPpl(d, k)),
    ),
    d.more?.[batch] || 0,
  );
/* docId → fields: the meals go to their own weeks, batches and sessions to the week of the plan */
function mgWrites(d) {
  const { slots, batches, sessions } = mgBuild(d),
    home = "_mw_" + mg.key,
    out = {};
  for (const r of new Set(Object.values(batches).map((b) => b.recipe).filter(Boolean))) Object.assign(out, lmvKeepRecipe(r));
  const ids = new Set([home, ...Object.keys(slots).map((k) => lmvWeekId(mpDayOf(k)))]);
  for (const id of ids)
    Object.assign(
      out,
      lmvChange(id, (w) => {
        for (const [k, slot] of Object.entries(slots)) {
          /* filled by hand in the meantime: that stays, unless this plan was to replace it */
          if (lmvWeekId(mpDayOf(k)) !== id || (w.slots[k] && (w.slots[k].batch !== slot.batch || w.slots[k].kind !== slot.kind) && !d.replace.includes(k))) continue;
          w.slots[k] = slot;
        }
        if (id !== home) return ["slots"];
        for (const b of Object.keys(d.beforeB || {})) delete w.batches[b];
        w.have = { ...w.have, ...d.have };
        for (const [b, x] of Object.entries(batches)) w.batches[b] = { ...w.batches[b], ...x };
        for (const [s, x] of Object.entries(sessions)) w.sessions[s] = { ...w.sessions[s], ...x };
        return ["slots", "batches", "sessions", "have"];
      }),
    );
  return out;
}
/* the calendar as it is now: what does not fit any more */
function mgRecheck(d, list) {
  const p = mgPrefs(),
    own = new Set(Object.values(d.cal).map((x) => x.eventId)),
    { events } = mgEvents(),
    google = list.filter((x) => !own.has(x.id)),
    loc = new Map(events.map((x) => [x.id, x])),
    known = google.map((x) => ({ ...loc.get(x.id), ...x })),
    recipes = new Map(mgRecipes(p).map((r) => [r.id, r])),
    out = [];
  for (const s of d.sessions) {
    if (d.cal[s.id]) continue;
    const hit = known.find((x) => x.kind === "event" && !x.free && x.s < s.e && x.e > s.s && !(x.own && x.name === mgSesName(s)));
    if (hit) out.push(`${hit.name} (${mgSpan(hit.s, hit.e)}) overlaps your cooking session.`);
    if (s.s < Date.now()) out.push("The start of the cooking session is over.");
  }
  const drafts = events.filter((x) => x.draft);
  for (const [k, m] of Object.entries(d.plan)) {
    const day = mpDayOf(k),
      was = mgDay(day);
    if (mpOccOf(k) !== "dinner" || !was || m.bad || m.own || mgWhere(k, d) === "packed") continue;
    const now = mpDay({ d: day, events: [...known, ...drafts].filter((x) => x.kind === "event" && lfYmd(x.s) === day), prefs: p, home: d.home[day] || "", kitchen: mgKitchenOf(d, day, was.trip), trip: was.trip }),
      t = mpTimes(recipes.get(m.recipe) || {}, p, m.kind === "fresh" ? "fresh" : "left");
    if (!mpFit(now, t, p)) out.push(`${lfDayText(day)}: ${m.name} does not fit any more.${now.home ? ` You are home at ${lwHm(now.home)}.` : ""}`);
  }
  return out;
}
const mgSay = (text) => {
  mg.run = text;
  lfDraw();
};
async function mgSaveCal(d, id, op, fresh) {
  if (d.cal[id]) return;
  const there = fresh.find((x) => x.own && x.name === op.name && x.s === op.s && x.e === op.e),
    made = there ? { eventId: there.id, cal: null } : await nwCreate(op);
  d.cal[id] = { eventId: made.eventId, cal: made.cal || calFor(await getCalIds(), op.cat || "Privat"), s: op.s, e: op.e };
  await mgStore();
}
/* the shopping list. d.shop = {state: "wait"|"ok"|"off", res, at}; "wait" is stored first, so that a page closed in the
   middle does not say that all is well */
async function mgSend(d) {
  d.shop = { state: "wait", at: Date.now() };
  await mgStore();
  try {
    d.shop = { state: "ok", res: await lmvSendList("_mw_" + mg.key), n: lmvNeeds(lmvWeek("_mw_" + mg.key)).length, at: Date.now() };
  } catch (e) {
    console.error(e);
    d.shop = { state: "off", at: Date.now() };
  }
}
/* what did not work stays in d.fail; only that is tried again */
async function mgSaveRest(d, fresh) {
  const box = mgBoxes(d),
    failed = [];
  for (const { id, box: b, ...op } of d.jobs || [])
    try {
      if (box[b]) await mgSaveCal(d, id, op, fresh);
    } catch (e) {
      console.error(e);
      failed.push({ what: "cal", id, text: `${op.name}, ${mgSpan(op.s, op.e)}: ${nwErrText(e)}` });
    }
  const linked = d.sessions.filter((s) => d.cal[s.id]);
  const cooked = Object.keys(d.plan).filter((k) => d.cal["c:" + k]);
  if (linked.length || cooked.length)
    await lmvWrite(() =>
      lmvChange("_mw_" + mg.key, (w) => {
        for (const s of linked) {
          const { eventId, cal } = d.cal[s.id];
          if (w.sessions[s.id]) w.sessions[s.id] = { ...w.sessions[s.id], eventId, calId: cal };
          for (const x of s.dishes) if (w.batches[x.batch]) w.batches[x.batch] = { ...w.batches[x.batch], eventId };
        }
        /* a dish with its own block needs none in Your next week */
        for (const k of cooked) {
          const { batch } = d.plan[k];
          if (w.batches[batch]) w.batches[batch] = { ...w.batches[batch], eventId: d.cal["c:" + k].eventId };
        }
        return ["batches", "sessions"];
      }),
    );
  d.fail = failed;
  const week = lmvWeek("_mw_" + mg.key);
  if (!box.shop) d.shop = null;
  else if (d.shop?.state !== "ok" && (week.list || lmvNeeds(week).length)) {
    mgSay("Updating the shopping list …");
    await mgSend(d);
  }
}
LF_ACT.mgSave = async () => {
  if (mg.run) return;
  const { d, key } = mg,
    anyway = !!mg.warn;
  let fresh = [];
  mgSay("Looking at your calendar …");
  try {
    const from = lfParse(lfAdd(mg.mon, -7)),
      box = mgBoxes(d),
      jobs = mgJobs(d);
    try {
      fresh = await nwFresh(from, lfParse(lfAdd(mg.mon, 7)));
    } catch (e) {
      console.error(e);
      /* without the calendar the meals can still be saved; nothing is said to be checked */
      if (jobs.some((x) => box[x.box])) {
        mg.warn = ["Your calendar could not be read, so nothing was saved. Try again, or leave the calendar out."];
        return;
      }
    }
    const warn = mgRecheck(d, fresh.length ? fresh : nwBusyAll());
    if (warn.length && !anyway) {
      mg.warn = warn;
      return;
    }
    mgSay("Saving …");
    Object.assign(d, { jobs, beforeB: mgReplaced(d) });
    const before = Object.fromEntries(d.replace.map((k) => [k, lmvWeek(lmvWeekId(mpDayOf(k))).slots[k] || null]));
    if (!(await lmvWrite(() => mgWrites(d)))) {
      mg.warn = ["The plan could not be saved. Nothing was changed, please try again."];
      return;
    }
    Object.assign(d, { status: "saved", step: "", shop: null, savedAt: Date.now(), before });
    await mgStore();
    await mgSaveRest(d, fresh);
    mg.warn = null;
    await mgRemember(d);
    if (Object.keys(d.cal).length) refreshCalendar();
    mg.tab = mgBeside() ? "week" : "guide";
    toast(d.fail.length ? "Your plan is saved. Not everything reached your calendar." : "Your week is planned.");
  } catch (e) {
    console.error(e);
    mg.warn = ["Something went wrong while saving. Try again: nothing is added twice."];
  } finally {
    Object.assign(mg, { run: "", undo: [], redo: [], known: null });
    if (mg.key === key) await mgStore();
    lfDraw();
  }
};
LF_ACT.mgRetry = async () => {
  if (mg.run) return;
  mgSay("Trying again …");
  try {
    /* the list does not depend on the calendar */
    if (!mg.d.fail.length) await mgSaveRest(mg.d, []);
    else await mgSaveRest(mg.d, await nwFresh(lfParse(lfAdd(mg.mon, -7)), lfParse(lfAdd(mg.mon, 7))));
    refreshCalendar();
  } catch (e) {
    console.error(e);
    toast("Google did not answer. The rest of the plan is saved.");
  }
  mg.run = "";
  await mgStore();
  lfDraw();
};

/* ---------- learning ---------- */
/* what was approved, one line per week; a second save of the week replaces the first */
async function mgRemember(d) {
  const p = mgPrefs();
  if (!p.learn) return;
  const took = [...new Set(Object.entries(d.plan).filter(([k]) => !mpLight(k)).map(([, m]) => m.recipe).filter(Boolean))],
    line = { week: mg.key, strat: d.sessions.length ? "prep" : Object.values(d.plan).some((m) => m.kind === "extra") ? "extra" : "fresh", days: [...new Set(Object.keys(d.plan).map((k) => lfParse(mpDayOf(k)).getDay()))].sort(), took, out: (d.out || []).filter((r) => !took.includes(r)) };
  await mgPrefSave({ log: [...p.log.filter((x) => x.week !== mg.key), line].sort((a, b) => (a.week < b.week ? -1 : 1)).slice(-26) });
}

/* ---------- after saving ---------- */
function mgSavedHtml(d) {
  const broken = mgBroken(),
    n = Object.keys(d.plan).length,
    cal = Object.keys(d.cal).length;
  const fail = d.fail.length
    ? `<ul class="mgWarn" role="alert">${d.fail.map((x) => `<li>Not in your calendar. ${esc(x.text)}</li>`).join("")}</ul><button type="button" class="tb pri" data-lf="mgRetry"${mg.run ? " disabled" : ""}>${mg.run ? esc(mg.run) : "Try again"}</button>`
    : "";
  const off = broken
    .map(
      (x) =>
        `<div class="mgHint warn"><span><b>${esc(lfDayText(mpDayOf(x.key)))}</b> changed: ${esc(x.name)} does not fit any more.${x.day.home ? ` You are home at ${mgHome(x.day)}.` : ""}</span><button type="button" class="tb" data-lf="mgFix" data-slot="${esc(x.key)}">Plan this day again</button><button type="button" class="tb" data-lf="mgKeep" data-slot="${esc(x.key)}">Keep it</button></div>`,
    )
    .join("");
  const noList = !mg.run && ["wait", "off"].includes(d.shop?.state)
    ? `<ul class="mgWarn" role="alert"><li>Your meal plan is saved. The shopping list is not confirmed yet, because Morrow Table did not answer.</li></ul>${d.fail.length ? "" : `<button type="button" class="tb pri" data-lf="mgRetry">Try the list again</button>`}`
    : "";
  const list = d.shop?.state === "ok" ? (d.shop.n ? `${lfCount(d.shop.n, "ingredients")} on your shopping list.` : "Nothing to buy for it.") : !d.shop && lmvNeeds(lmvWeek("_mw_" + mg.key)).length ? "The shopping list was not changed." : "";
  const text = [`${lfCount(n, "meals")} planned.`, cal ? `${lfCount(cal, "entries").replace("entrie", cal === 1 ? "entry" : "entrie")} in your calendar.` : "", mg.run || list].filter(Boolean).join(" ");
  return (
    off +
    mwPart(
      "Your plan is applied",
      `<p class="mwNone">${esc(text)}</p>${fail}${noList}<div class="mgActs"><button type="button" class="tb" data-lf="mgOpen">Plan more meals</button><button type="button" class="tb" data-lf="mgTakeBack" title="Out of the week, the calendar and the shopping list. It is a draft again">Take the plan back</button>${mgRemoveBtn()}</div>`,
    )
  );
}
/* a new draft beside a saved plan. It is stored with its first decision; the saved meals stay as they are */
function mgAnew(fields = {}) {
  const old = mg.d;
  const d = Object.assign(mgNew(mg.mon), { home: old.home, kitchen: old.kitchen, kitchenAt: old.kitchenAt || {}, kept: old.kept, was: { ...old.was, ...old.cal } }, fields);
  Object.assign(mg, { d, undo: [], redo: [], res: null, known: null, warn: null });
  return d;
}
/* one evening again: its saved meal is replaced once the new plan is applied */
LF_ACT.mgFix = (b) => {
  const { slot } = b.dataset;
  mgPlanInto(mgAnew({ way: "auto", sel: [slot], selDef: true, replace: [slot], where: { [slot]: "home" }, how: "fresh" }));
  mgStore();
  mgShow("guide");
};
LF_ACT.mgKeep = (b) => mgDo((d) => (d.kept = [...(d.kept || []), b.dataset.slot]), { quiet: true });
LF_ACT.mgTakeBack = async () => {
  const { d } = mg,
    events = Object.entries(d.cal);
  const yes = await lfAsk({
    title: "Take the plan back",
    text: `The meals of this plan leave the week${events.length ? ` and ${lfCount(events.length, "blocks")} your calendar` : ""}. The plan stays here as a draft.${lmvWeek("_mw_" + mg.key).list ? " What it put on the shopping list and is not bought yet leaves the list; your own items stay." : ""}`,
    yes: "Take it back",
  });
  if (!yes || mg.run) return;
  mgSay("Taking it back …");
  const left = [];
  for (const [id, x] of events) {
    let gone = false;
    try {
      gone = await deleteOld(x.eventId, x.cal);
    } catch (e) {
      console.error(e);
    }
    if (gone) delete d.cal[id];
    else left.push(id);
  }
  const { slots, batches, sessions } = mgBuild(d),
    weeks = new Set(["_mw_" + mg.key, ...Object.keys(slots).map((k) => lmvWeekId(mpDayOf(k)))]);
  const ok = await lmvWrite(() =>
    Object.assign(
      {},
      ...[...weeks].map((id) =>
        lmvChange(id, (w) => {
          /* eaten, or changed by hand since: that stays */
          for (const [k, s] of Object.entries(slots)) {
            if (!w.slots[k] || w.slots[k].batch !== s.batch || w.slots[k].kind !== s.kind || w.slots[k].ok) continue;
            if (d.before?.[k]) w.slots[k] = d.before[k];
            else delete w.slots[k];
          }
          const used = new Set(lmvWeeks().flatMap((x) => Object.values(x.id === id ? w.slots : x.slots || {})).map((x) => x?.batch));
          for (const b of Object.keys(batches)) if (w.batches[b] && !w.batches[b].done && (!used.has(b) || Object.values(slots).some((s) => s.batch === b && !Object.values(w.slots).some((x) => x?.batch === b)))) delete w.batches[b];
          if (id === "_mw_" + mg.key) Object.assign(w.batches, d.beforeB);
          for (const s of Object.keys(sessions)) if (!left.includes(s)) delete w.sessions[s];
          return ["slots", "batches", "sessions"];
        }),
      ),
    ),
  );
  let listOk = true;
  if (ok) {
    Object.assign(d, { status: "draft", step: "", fail: [], shop: null, jobs: [], beforeB: {} });
    if (lmvWeek("_mw_" + mg.key).list)
      listOk = await lmvSendList("_mw_" + mg.key).then(
        () => true,
        (e) => (console.error(e), false),
      );
  }
  Object.assign(mg, { run: "", known: null, tab: ok ? "guide" : mg.tab });
  await mgStore();
  refreshCalendar();
  lfDraw();
  if (!ok) toast("The meals could not be taken back. Please try again.");
  else if (left.length) toast(`Still in your calendar: ${lfCount(left.length, "blocks")}. Please delete it there.`, null, 9000);
  else if (!listOk) toast("Taken back, but Morrow Table did not answer: the shopping list still has the items of this plan.", null, 9000);
  else toast("Taken back. The plan is a draft again.");
};

/* ---------- remove the plan ---------- */
/* the calendar entries Morrow made for the meals of the shown week, also those of an earlier plan; what belongs to an eaten meal stays */
function mgWeekCal(w, d) {
  const out = new Map(),
    ate = (id) => /^[ce]:/.test(id) && w.slots[id.slice(2)]?.ok;
  for (const [id, x] of [...Object.entries(d.was || {}), ...Object.entries(d.cal || {})]) if (x?.eventId && !ate(id)) out.set(x.eventId, x.cal);
  for (const s of Object.values(w.sessions)) if (s.eventId && !out.has(s.eventId)) out.set(s.eventId, s.calId);
  return out;
}
const mgHasPlan = () => {
  const w = lmvWeek("_mw_" + mg.key);
  return Object.values(w.slots).some((s) => !s.ok) || Object.keys(mg.d.plan).length > 0 || mgWeekCal(w, mg.d).size > 0;
};
const mgRemoveBtn = () =>
  mgHasPlan() ? `<button type="button" class="tb dng mgRemove" data-lf="mgRemove"${mg.run ? " disabled" : ""}>Remove plan</button>` : "";
LF_ACT.mgRemove = async () => {
  if (mg.run) return;
  const { key, mon } = mg,
    id = "_mw_" + key,
    n = Object.values(lmvWeek(id).slots).filter((s) => !s.ok).length,
    events = mgWeekCal(lmvWeek(id), mg.d).size;
  const yes = await lfAsk({
    title: "Remove plan",
    text: `${lmvWeekLabel(mon).split(" · ")[0]}: ${lfCount(n, "planned meals")}${events ? ` and ${events} calendar ${events === 1 ? "entry" : "entries"}` : ""} will be removed, with the draft of this week. Eaten meals, the pantry and the shopping list stay. This cannot be undone.`,
    yes: "Remove plan",
    danger: true,
  });
  if (!yes || mg.run || mg.key !== key) return;
  mgSay("Removing the plan …");
  const left = {};
  for (const [eventId, cal] of mgWeekCal(lmvWeek(id), mg.d)) {
    let gone = false;
    try {
      gone = await deleteOld(eventId, cal);
    } catch (e) {
      console.error(e);
    }
    if (!gone) left[eventId] = { eventId, cal };
  }
  await mg.queue;
  const rest = Object.keys(left).length;
  const ok = await lmvWrite(() => ({
    ...lmvChange(id, (w) => {
      for (const [k, s] of Object.entries(w.slots)) if (!s.ok) delete w.slots[k];
      /* cooked, or still eaten from in another week: that dish stays */
      const used = new Set(lmvWeeks().flatMap((x) => Object.values(x.id === id ? w.slots : x.slots || {})).map((s) => s?.batch));
      for (const [b, x] of Object.entries(w.batches)) if (!x.done && !used.has(b)) delete w.batches[b];
      w.sessions = {};
      return ["slots", "batches", "sessions"];
    }),
    /* an entry the calendar did not let go is kept in mind, so that the button can try again */
    [mgDocId(key)]: rest ? { ...mgNew(mon), was: left } : null,
  }));
  mg.run = "";
  if (ok) {
    mg.key = "";
    mgLoad(mon);
    mg.tab = "guide";
  }
  refreshCalendar();
  lfDraw();
  if (!ok) toast("The meals could not be removed. Please try again.");
  else if (rest) toast(`The meals are removed. Still in your calendar: ${rest}. Press Remove plan to try again.`, null, 9000);
  else toast("Plan removed.");
};
