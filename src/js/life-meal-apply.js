/* ---- Plan my meals: the check, saving, and taking it back ----

   Nothing leaves the draft before "Save the plan". Each destination has its own box: the meal plan, the cooking sessions in
   the calendar, the shopping list of Morrow Table, a shopping trip. Right before saving the calendar is asked again; when
   the plan does not fit any more, it says so and saves nothing.
   Everything written has an id from the draft (batches, sessions) or is looked up first (events, list), so saving twice, or
   again after a failure, adds nothing twice. d.fail lists what did not work: [{what:"cal"|"shop", id, text}]. */
const mgSesName = (s) => `Cook ahead: ${s.dishes.map((x) => x.name).join(", ")}`;
const mgBoxes = (d) => ({ cal: true, shop: true, trip: false, ...d.box });

/* ---------- shopping ---------- */
/* one trip before the first cooking that needs something. needs: [{at}] */
function mgTripFor(needs) {
  return mpShopping({ needs, days: mgKnown().days, now: Date.now(), learned: mgShopDay()?.v ?? null, prefs: mgPrefs() });
}
/* when each planned dish is cooked */
function mgCookAt(d) {
  const at = new Map();
  for (const s of d.sessions) for (const x of s.dishes) at.set(x.batch, s.s);
  for (const [k, m] of Object.entries(d.plan)) if (m.kind === "fresh") at.set(m.batch, Math.min(at.get(m.batch) ?? Infinity, m.start ?? lwAt(mpDayOf(k), mpOccOf(k) === "breakfast" ? 420 : 1080)));
  return at;
}
/* the week as it will be, for the shopping list: nothing is written */
function mgWeekAfter(d) {
  const w = lmvWeek("_mw_" + mg.key),
    { slots, batches } = mgBuild(d);
  const own = Object.fromEntries(Object.entries(slots).filter(([k]) => lmvWeekId(mpDayOf(k)) === "_mw_" + mg.key));
  return { ...w, slots: { ...w.slots, ...own }, batches: { ...w.batches, ...batches } };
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
    return `cooked ${s ? lfDayText(s.d) : "before"}${m.frozen ? ", frozen: take it out the day before" : ""}`;
  }
  if (m.kind === "extra") return `cooked ${lfDayText(mpDayOf(m.from || key))}`;
  if (m.kind === "stock") return "ready at home";
  if (mpOccOf(key) === "breakfast") return "";
  return m.start ? `cook ${lwHm(m.start)}, eat ${lwHm(m.serve)}` : "cook fresh";
}
/* what the plan asks of the user that is not as they like it */
function mgWarnings(d) {
  const p = mgPrefs(),
    out = [];
  for (const [k, m] of Object.entries(d.plan).sort()) {
    if (mpOccOf(k) === "breakfast") continue;
    const day = lfDayText(mpDayOf(k));
    if (m.bad) out.push(`${day}: ${m.name} does not fit the time at home.`);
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
function mgCheckHtml(d) {
  const keys = Object.keys(d.plan).sort(),
    dinners = keys.filter((k) => mpOccOf(k) !== "breakfast"),
    mornings = keys.length - dinners.length,
    box = mgBoxes(d),
    { items, needs } = mgShopNeed(d),
    { trip } = mgTripFor(needs),
    listed = !!lmvWeek("_mw_" + mg.key).list;
  const row = (k) => {
    const m = d.plan[k];
    return `<li><b>${esc(mgWd(mpDayOf(k)))}</b><span>${esc(m.name)}<small>${esc(mgMealText(k, m))}</small></span></li>`;
  };
  const check = (id, label, small, on, off = false) =>
    `<label class="mgBox"><input type="checkbox" data-lfc="mgBox" data-box="${id}"${on ? " checked" : ""}${off ? " disabled" : ""}><span><b>${esc(label)}</b><small>${esc(small)}</small></span></label>`;
  const boxes = [
    check("plan", "Meal plan", `${lfCount(keys.length, "meals")}${d.open.length ? `, ${d.open.length} not planned` : ""}`, true, true),
    d.sessions.length ? check("cal", d.sessions.length === 1 ? "Cooking session in the calendar" : "Cooking sessions in the calendar", d.sessions.map((s) => mgSpan(s.s, s.e)).join(", "), box.cal) : "",
    items.length || listed ? check("shop", listed ? "Update the shopping list" : "Shopping list", `${lfCount(items.length, "ingredients")} to buy. Your own items stay.`, box.shop) : "",
    trip ? check("trip", "Shopping in the calendar", mgSpan(trip.s, trip.s + trip.min * LW_MIN), box.trip) : "",
  ].join("");
  const warn = [...(mg.warn || []), ...mgWarnings(d)].map((x) => `<li>${esc(x)}</li>`).join("");
  const busy = !!mg.run;
  return (
    mgCard(
      "Does this work for you?",
      "",
      `<ul class="mgSum">${mornings ? `<li><b>${mornings} ×</b><span>${esc([...new Set(keys.filter((k) => mpOccOf(k) === "breakfast").map((k) => d.plan[k].name))].join(", "))}<small>breakfast</small></span></li>` : ""}${dinners.map(row).join("")}</ul>${d.sessions.map((s) => mgSesHtml(s)).join("")}${warn ? `<ul class="mgWarn" role="alert">${warn}</ul>` : ""}<h4>What should be saved?</h4><div class="mgBoxes">${boxes}</div>${mgTrainHtml(d)}`,
    ) + `<div class="mgNav stay"><button type="button" class="tb" data-lf="mgBack">Back to the plan</button><span class="lfSp"></span>${keys.length ? `<button type="button" class="tb pri" data-lf="mgSave"${busy ? " disabled" : ""}>${busy ? esc(mg.run) : mg.warn ? "Save it anyway" : "Save the plan"}</button>` : ""}</div>`
  );
}
LF_ACT.mgBox = (f) => mgDo((d) => (d.box = { ...mgBoxes(d), [f.dataset.box]: f.checked }), { quiet: true });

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
    const day = mpDayOf(k);
    if (m.kind === "fresh") {
      const uses = Object.values(d.plan).filter((x) => x.batch === m.batch).length;
      batches[m.batch] = { recipe: m.recipe, name: m.name, portions: uses * p.people, d: day };
    }
    if (m.kind === "stock" && table.has(m.batch)) batches[m.batch] = { recipe: "", name: m.name, portions: table.get(m.batch).left, d: lfToday(), done: true };
    slots[k] = { kind: m.kind === "fresh" ? "cook" : "left", batch: m.batch, ...(p.people > 1 && { n: p.people }) };
  }
  return { slots, batches, sessions };
}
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
          if (lmvWeekId(mpDayOf(k)) !== id || (w.slots[k] && w.slots[k].batch !== slot.batch && !d.replace.includes(k))) continue;
          w.slots[k] = slot;
        }
        if (id !== home) return ["slots"];
        for (const [b, x] of Object.entries(batches)) w.batches[b] = { ...w.batches[b], ...x };
        for (const [s, x] of Object.entries(sessions)) w.sessions[s] = { ...w.sessions[s], ...x };
        return ["slots", "batches", "sessions"];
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
    if (mpOccOf(k) !== "dinner" || !was || m.bad) continue;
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
  const jobs = box.cal ? d.sessions.map((s) => ({ id: s.id, op: { name: mgSesName(s), s: s.s, e: s.e, more: {} } })) : [];
  if (box.trip && d.tripAt) jobs.push({ id: "trip", op: { name: "Groceries", s: d.tripAt.s, e: d.tripAt.e } });
  for (const { id, op } of jobs)
    try {
      await mgSaveCal(d, id, op, fresh);
    } catch (e) {
      console.error(e);
      failed.push({ what: "cal", id, text: `${id === "trip" ? "Shopping" : "Cooking"} ${mgSpan(op.s, op.e)}: ${nwErrText(e)}` });
    }
  const linked = d.sessions.filter((s) => d.cal[s.id]);
  if (linked.length)
    await lmvWrite(() =>
      lmvChange("_mw_" + mg.key, (w) => {
        for (const s of linked) {
          const { eventId, cal } = d.cal[s.id];
          if (w.sessions[s.id]) w.sessions[s.id] = { ...w.sessions[s.id], eventId, calId: cal };
          for (const x of s.dishes) if (w.batches[x.batch]) w.batches[x.batch] = { ...w.batches[x.batch], eventId };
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
      box = mgBoxes(d);
    try {
      fresh = await nwFresh(from, lfParse(lfAdd(mg.mon, 7)));
    } catch (e) {
      console.error(e);
      /* without the calendar the meals can still be saved; nothing is said to be checked */
      if ((box.cal && d.sessions.length) || box.trip) {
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
    const { trip } = mgTripFor(mgShopNeed(d).needs);
    d.tripAt = trip ? { s: trip.s, e: trip.s + trip.min * LW_MIN } : null;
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
  const took = [...new Set(Object.entries(d.plan).filter(([k]) => mpOccOf(k) !== "breakfast").map(([, m]) => m.recipe).filter(Boolean))],
    line = { week: mg.key, strat: d.sessions.length ? "prep" : Object.values(d.plan).some((m) => m.kind === "extra") ? "extra" : "fresh", days: [...new Set(Object.keys(d.plan).map((k) => lfParse(mpDayOf(k)).getDay()))].sort(), took, out: (d.out || []).filter((r) => !took.includes(r)) };
  await mgPrefSave({ log: [...p.log.filter((x) => x.week !== mg.key), line].sort((a, b) => (a.week < b.week ? -1 : 1)).slice(-26) });
}

/* ---------- after saving ---------- */
function mgSavedHtml(d) {
  const broken = mgBroken(),
    n = Object.keys(d.plan).length,
    cal = Object.keys(d.cal).filter((x) => x !== "trip").length,
    open = lmvOpenSlots(mg.mon).length;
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
  const text = [`${lfCount(n, "meals")} planned.`, cal ? `${lfCount(cal, "cooking sessions")} in your calendar.` : "", mg.run || list].filter(Boolean).join(" ");
  return (
    off +
    mgCard(
      "Your meals are planned",
      text,
      `${fail}${noList}${d.sessions.map((s) => mgSesHtml(s)).join("")}<div class="nwAs">${open ? mgBtn("mgAgain", "Plan the other meals", lfCount(open, "meals"), {}, "pri") : ""}${mgBtn("mgTab", "What to buy and cook", "", { tab: "prep" }, open ? "" : "pri")}${mgBtn("mgTakeBack", "Take the plan back", "out of the week and the calendar")}</div>`,
    )
  );
}
/* a new draft for what is open; keep: the days that are planned again although something is there */
function mgFresh(replace = []) {
  const old = mg.d,
    d = mgNew(mg.mon);
  Object.assign(d, { days: old.days, meals: old.meals, where: old.where, home: old.home, kitchen: old.kitchen, kitchenAt: old.kitchenAt || {}, declined: old.declined, replace, way: "auto", kept: old.kept });
  /* one evening alone is no reason to cook ahead */
  if (replace.length) Object.assign(d, { days: [], where: { ...old.where, [replace[0]]: "home" }, declined: true });
  Object.assign(mg, { d, undo: [], redo: [], res: null, known: null, warn: null });
  mgPlanInto(d);
  mgStore();
  lfDraw();
}
LF_ACT.mgAgain = () => mgFresh();
LF_ACT.mgFix = (b) => mgFresh([b.dataset.slot]);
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
            if (w.slots[k]?.batch !== s.batch || w.slots[k].ok) continue;
            if (d.before?.[k]) w.slots[k] = d.before[k];
            else delete w.slots[k];
          }
          const used = new Set(lmvWeeks().flatMap((x) => Object.values(x.id === id ? w.slots : x.slots || {})).map((x) => x?.batch));
          for (const b of Object.keys(batches)) if (w.batches[b] && !w.batches[b].done && (!used.has(b) || Object.values(slots).some((s) => s.batch === b && !Object.values(w.slots).some((x) => x?.batch === b)))) delete w.batches[b];
          for (const s of Object.keys(sessions)) if (!left.includes(s)) delete w.sessions[s];
          return ["slots", "batches", "sessions"];
        }),
      ),
    ),
  );
  let listOk = true;
  if (ok) {
    Object.assign(d, { status: "draft", step: "", fail: [], shop: null });
    if (lmvWeek("_mw_" + mg.key).list)
      listOk = await lmvSendList("_mw_" + mg.key).then(
        () => true,
        (e) => (console.error(e), false),
      );
  }
  Object.assign(mg, { run: "", known: null });
  await mgStore();
  refreshCalendar();
  lfDraw();
  if (!ok) toast("The meals could not be taken back. Please try again.");
  else if (left.length) toast(`Still in your calendar: ${lfCount(left.length, "blocks")}. Please delete it there.`, null, 9000);
  else if (!listOk) toast("Taken back, but Morrow Table did not answer: the shopping list still has the items of this plan.", null, 9000);
  else toast("Taken back. The plan is a draft again.");
};
