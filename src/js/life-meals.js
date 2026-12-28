/* ---- Meals view: data, writes, the week grid and what the week planner reads ----

   Parts: life-meals.js (this), -slots.js (slot popover, drag), -shop.js (cooking and shopping), -recipes.js (recipe list,
   dialog, preferences). "Plan my meals": life-meal-plan.js (engine), -draft.js, -guide.js, -prep.js, -apply.js.

   FOR THE WEEK PLANNER
     lfWeekMeals(weekKey) → {cook:[{batchId,recipeId,name,minutes,day|null}] (not cooked and without a calendar block), shop:{minutes,n}|null,
                             open:n (chosen meals from today on that are empty)}
                             a cooking session counts once, under its first dish, in the week it is cooked in
     lfMealCooked(weekKey, batchId, on) → R | false     marks a batch of that week as cooked
     lfGo("meals", "yyyy-mm-dd" | weekKey) opens that week. */
const LMV_FOLD_KEY = "todo-meals-breakfast";
const LMV_LUNCH_KEY = "todo-meals-lunch";
const LMV_MEAL_NAMES = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const lmvMealTitle = (name, slot) => [name, ...(slot?.courses || []).map((course) => course.name)].filter(Boolean).join(" · ");
const LMV_KINDS = { quick: "Quick meal", out: "Eating out", takeaway: "Takeaway", none: "Nothing" };
let lmvMon = "",
  lmvArgSeen,
  lmvQueue = Promise.resolve();

/* ---------- reading ---------- */
function lmvMondayOf(key) {
  const m = /^(\d{4})-W(\d\d)$/.exec(key);
  if (!m) return lfWeekStart(key);
  return lfAdd(lfWeekStart(m[1] + "-01-04"), (+m[2] - 1) * 7);
}
const lmvMonday = () => lmvMon || lfWeekStart(lfToday());
const lmvDays = (mon = lmvMonday()) => [0, 1, 2, 3, 4, 5, 6].map((i) => lfAdd(mon, i));
const lmvWeekId = (day) => "_mw_" + lfWeekKey(day);
/* a week with every part present (an undone field is stored as null) */
/* A meal that was logged in Morrow Table is eaten here too, as long as the entry is there. That is only shown and never
   stored (lmvWrite takes it out again), so deleting the entry is enough to undo it. */
function lmvAte(slots) {
  const ate = (wtFood()?.ate || []).filter((k) => slots?.[k] && !slots[k].ok);
  return ate.length
    ? { ...slots, ...Object.fromEntries(ate.map((k) => [k, { ...slots[k], ok: true, log: true }])) }
    : slots || {};
}
const lmvUnlog = (slots) =>
  Object.fromEntries(
    Object.entries(slots).map(([k, s]) => {
      if (!s?.log) return [k, s];
      const { ok, log, ...own } = s;
      return [k, own];
    }),
  );
function lmvWeek(id) {
  const d = lfDoc(id) || {};
  return {
    id,
    /* the shopping list as it was last confirmed by Morrow Table: {at, n, skip: keys left to own lines} */
    list: d.list || null,
    slots: lmvAte(d.slots),
    batches: d.batches || {},
    extra: d.extra || [],
    have: d.have || {},
    bought: d.bought || {},
    /* cooking sessions of the plan: {id: {s, e, dishes:[batchId], slots, eventId?, calId?}} */
    sessions: d.sessions || {},
  };
}
const lmvWeeks = () => lfDocs("_mw_").map((w) => ({ ...w, slots: lmvAte(w.slots) }));
/* Recipes belong to Morrow Table and are read from there as they are now. A document _mr_ is one of 2026 from here, or the
   copy that is kept once a recipe was planned: with it the week stays complete while Morrow Table cannot be read.
   Favourite and note are kept here. */
function lmvRecipes() {
  const stored = lfDocs("_mr_"),
    all = new Map(stored.map((r) => [r.id, r]));
  for (const { id, data } of wfLiveRecipes(stored)) all.set(id, { ...data, id });
  const live = new Map((wfLink.recipes || []).map((r) => [r.id, r.n]));
  const own = [...all.values()].map((r) => ({
    ...r,
    id: r.id.slice(4),
    n: live.get(r.id) || live.get("_mr_kn-" + r.id.slice(4)) || null,
  }));
  return [...own, ...MF_FOODS];
}
/* without the single foods for a snack */
const lmvDishList = () => lmvRecipes().filter((r) => !r.food);
/* the id a recipe has in Morrow Table, "" while it is not known there. Ids differ: what Morrow stores must be safe as the
   name of a document. Every link into Morrow Table goes through here */
const lmvTid = (id) => (wfLink.recipes || []).find((r) => r.id === "_mr_" + id || r.id === "_mr_kn-" + id)?.tid || "";
/* opens a recipe: in Morrow Table, or the copy kept here when it is not there (any more) */
function lmvOpenRecipe(id) {
  if (MF_FOODS.some((x) => x.id === id)) return toast("A single food has no recipe.");
  const tid = lmvTid(id);
  if (tid) return wtGo("#cook/" + encodeURIComponent(tid));
  if (lfDoc("_mr_" + id)) return lmvRecipeDialog(id);
  return toast("This recipe is not in Morrow Table any more.");
}
/* fields for the copy of a recipe that has none yet, for a write together with what plans it */
function lmvKeepRecipe(id) {
  const r = lfDoc("_mr_" + id) ? null : lmvRecipes().find((x) => x.id === id);
  if (!r || r.food) return {};
  const { id: own, n, ...data } = r;
  return { ["_mr_" + own]: data };
}
/* what is at home: the stock of Morrow Table, and what was noted here before it had one. With a week: without what the
   weeks before it still need */
const lmvOwnStock = () => lfDoc("_mp")?.items || {};
function lmvPantry(weekId = "") {
  const items = {},
    today = lfToday();
  (wtFood()?.stock || []).forEach((x, i) => {
    if (x.kind !== "batch") items["table " + i] = { n: x.name, q: x.q, u: x.u, at: today, exp: x.date?.d };
  });
  const there = new Set(Object.values(items).map((x) => lmKey(x.n)));
  for (const [key, x] of Object.entries(lmvOwnStock())) if (x && !there.has(lmKey(x.n || key))) items[key] = x;
  const from = lmvWeekId(today),
    before = weekId ? lmvWeeks().filter((w) => w.id >= from && w.id < weekId) : [];
  return before.length ? lmReserve({ items }, before, lmvRecipes()) : { items };
}
/* a new year keeps the preferences of the one before until it has its own: words to avoid must not get lost */
function lmvPrefs() {
  const years = [...lf.plans.keys()].sort((a, b) => b - a),
    from = [lfYear(), ...years].find((y) => lfPlan(y)?.mealPrefs);
  return { avoid: [], tags: [], maxMin: null, ...lfPlan(from)?.mealPrefs };
}
const lmvMinutes = (r) => r?.total ?? r?.active ?? null;
/* id → the portions of every batch, with the document that holds it */
function lmvBatches() {
  const weeks = lmvWeeks(),
    home = new Map();
  for (const w of weeks) for (const [id, b] of Object.entries(w.batches || {})) if (b) home.set(id, w.id);
  const names = new Map(lmvRecipes().map((r) => [r.id, r.name]));
  return new Map(
    lmPortions(weeks).map((p) => [
      p.id,
      { ...p, doc: home.get(p.id), name: names.get(p.recipe) || p.name || "Recipe" },
    ]),
  );
}
/* timed events of the loaded calendars */
const lmvEvents = () =>
  allEvents(false)
    .filter((x) => !x.allDay)
    .map((x) => ({ id: x.ev.id, s: +x.s, name: x.ev.summary }));
/* slotKey → calendar meal that probably covers it */
const lmvProposals = (mon) => new Map(lmCovered(mon, lmvEvents(), lmvWeek(lmvWeekId(mon))).map((c) => [c.slot, c]));

/* ---------- writing ---------- */
/* one change after the other: build() sees what the one before has stored. build() → {docId: fields | null} */
function lmvWrite(build) {
  const run = lmvQueue.then(async () => {
    const changes = build();
    if (!changes) return false;
    const done = [];
    for (const [id, fields] of Object.entries(changes)) {
      const r = await lfSaveDoc(id, fields?.slots ? { ...fields, slots: lmvUnlog(fields.slots) } : fields);
      if (!r) {
        for (const x of done.reverse()) await x.undo();
        return false;
      }
      done.push(r);
    }
    return { ok: true, undo: () => lmvUndo(done) };
  });
  lmvQueue = run.catch((e) => console.error(e));
  return run;
}
function lmvUndo(done) {
  const run = lmvQueue.then(async () => {
    for (const r of [...done].reverse()) if (!(await r.undo())) return false;
    return true;
  });
  lmvQueue = run.catch((e) => console.error(e));
  return run;
}
const lmvDo = async (build, text) => lfDid(await lmvWrite(build), text);
/* edit(copy of the week) changes it and returns the names of the changed fields, or null */
function lmvChange(id, edit) {
  const week = lmvWeek(id),
    keys = edit(week);
  return keys ? { [id]: Object.fromEntries(keys.map((k) => [k, week[k]])) } : null;
}

/* ---------- for the week planner ---------- */
const lmvShopCount = (week) =>
  lmShopping(week, lmvRecipes(), lmvPantry(week.id))
    .flatMap((g) => g.items)
    .filter((i) => i.buy.length && !i.bought).length;
function lfWeekMeals(weekKey) {
  const mon = lmvMondayOf(weekKey),
    id = "_mw_" + weekKey,
    week = lmvWeek(id),
    byId = new Map(lmvRecipes().map((r) => [r.id, r]));
  const end = lfAdd(mon, 6),
    all = lmvBatches(),
    items = new Map();
  /* a preceding Sunday belongs to the week before, although the dishes stand with the week they are for */
  for (const { id: doc, batches } of lmvWeeks())
    for (const [batchId, b] of Object.entries(batches || {})) {
      const here = b && (b.d ? b.d >= mon && b.d <= end : doc === id);
      if (!here || b.done || b.eventId || lmvIsBreakfast(all.get(batchId))) continue;
      const r = byId.get(b.recipe),
        ses = b.ses && lmvWeek(doc).sessions[b.ses],
        key = ses ? b.ses : batchId;
      if (items.has(key)) continue;
      items.set(
        key,
        ses
          ? { batchId, recipeId: b.recipe, name: "Cook ahead", minutes: Math.round((ses.e - ses.s) / 6e4), day: b.d }
          : { batchId, recipeId: b.recipe, name: r?.name || b.name, minutes: lmvMinutes(r) ?? 30, day: b.d || null },
      );
    }
  const cook = [...items.values()];
  const n = lmvShopCount(week);
  return { cook, shop: n ? { minutes: 45, n } : null, open: lmvOpenSlots(mon).length };
}
const lmvIsBreakfast = (b) => !!b?.slots.length && b.slots.every(mpLight);
/* the days and meals that are planned in a week: those of its plan, else the usual ones */
function lmvScope(mon) {
  const plan = lfDoc(mgDocId(lfWeekKey(mon))),
    d = plan?.v ? plan : mg.mon === mon && mg.d ? mg.d : mgNew(mon);
  return (key) => MG_FOOD.includes(mgWhere(key, d));
}
/* chosen meals from today on that are empty and that no calendar meal covers */
function lmvOpenSlots(mon) {
  const week = lmvWeek(lmvWeekId(mon)),
    covered = lmvProposals(mon),
    scope = lmvScope(mon),
    today = lfToday();
  return lmvDays(mon)
    .filter((d) => d >= today)
    .flatMap((d) => LM_MEALS.map((m) => d + "." + m))
    .filter((k) => scope(k) && !week.slots[k] && !covered.has(k));
}
const lfMealCooked = (weekKey, batchId, on) =>
  lmvWrite(() =>
    lmvChange("_mw_" + weekKey, (w) => {
      const batch = w.batches[batchId];
      if (!batch || batch.origin === "stock") return null;
      const next = { ...batch, done: !!on };
      if (on) {
        next.origin = "cooked";
        next.completedAt = lfToday();
      } else {
        delete next.completedAt;
        if (next.origin === "cooked") delete next.origin;
      }
      w.batches[batchId] = next;
      return ["batches"];
    }),
  );

/* ---------- the grid ---------- */
/* breakfast is folded by the user, lunch too; where the week stands above the rest, lunch is folded until it is planned */
function lmvFolded(meal, ctx) {
  try {
    const own = localStorage.getItem(meal === "lunch" ? LMV_LUNCH_KEY : LMV_FOLD_KEY);
    if (own !== null) return own === "1";
  } catch (e) {
    console.error(e);
  }
  return (
    meal === "lunch" &&
    !mgBeside() &&
    !lmvDays(ctx.mon).some(
      (d) => ctx.week.slots[d + ".lunch"] || ctx.scope(d + ".lunch") || (mgOn() && mg.d.plan[d + ".lunch"]),
    )
  );
}
LF_ACT.lmvFold = (b) => {
  try {
    localStorage.setItem(
      b.dataset.meal === "lunch" ? LMV_LUNCH_KEY : LMV_FOLD_KEY,
      b.getAttribute("aria-expanded") === "true" ? "1" : "0",
    );
  } catch (e) {
    console.error(e);
  }
  lfDraw();
};
/* what a filled slot says: name, kind and whether it needs a look */
function lmvSlotText(key, slot, batches) {
  if (slot.kind !== "cook" && slot.kind !== "left")
    return { name: slot.note || LMV_KINDS[slot.kind] || "Meal", kind: slot.note ? LMV_KINDS[slot.kind] : "" };
  const b = batches.get(slot.batch),
    day = key.slice(0, 10);
  if (!b) return { name: "Removed recipe", kind: "Leftovers" };
  const first = b.d === day && b.slots.find((k) => k.startsWith(day)) === key;
  return {
    name: b.name,
    kind: mpLight(key) && first ? "" : first ? "Cook" : b.ses ? (b.done ? "Prepared " : "Prep on ") + mgWd(b.d) : b.frozen ? "Frozen" : "Leftovers",
    warn: b.d && day < b.d ? "before cooking" : b.over && b.slots.indexOf(key) >= b.made ? "no portion left" : "",
  };
}
function lmvCellHtml(key, ctx) {
  const slot = ctx.week.slots[key],
    day = key.slice(0, 10),
    meal = key.slice(11),
    label = `${LMV_MEAL_NAMES[meal]} ${lfDayText(day)}`,
    cls = `lmvCell${day === ctx.today ? " now" : ""}${ctx.lit?.has(key) ? " lit" : ""}`,
    attrs = `tabindex="0" role="button" data-lf="lmvSlot" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}"`;
  if (slot) {
    const t = lmvSlotText(key, slot, ctx.batches);
    const marks = `${slot.ok ? `<i class="lmvOk">✓ ${slot.log ? "logged" : "eaten"}</i>` : ""}${slot.bal ? '<i class="lmvBal">balanced</i>' : ""}`;
    return `<div class="${cls} full k-${esc(slot.kind)}${slot.ok ? " ate" : ""}" ${attrs} aria-label="${esc(label + ": " + t.name)}"><b>${esc(t.name)}</b><small>${
      t.warn ? `<i class="lmvWarn">${esc(t.warn)}</i>` : marks || `<i>${esc(t.kind)}</i>`
    }</small></div>`;
  }
  if (msOn()) return msCell(key, ctx, "");
  const draft = mgCell(key, ctx);
  if (draft) return draft;
  const c = ctx.covered.get(key);
  if (c)
    return `<div class="${cls} prop" data-lf="lmvSlot" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}"><b tabindex="0" role="button" data-lf="lmvSlot" data-slot="${esc(key)}" aria-label="${esc(label + ": calendar " + c.name)}">${esc(c.name)}</b><button type="button" class="tb lmvMini" data-lf="lmvOut" data-slot="${esc(key)}">Mark as out</button></div>`;
  const asked = ctx.scope(key),
    word = asked && day >= ctx.today ? "+ Add" : "";
  return `<div class="${cls} empty${asked ? "" : " flex"}${mg.slot === key ? " pick" : ""}" ${attrs} aria-label="${esc(label + (asked ? ": open" : ": empty"))}"><span aria-hidden="true">${word || "+"}</span></div>`;
}
function lmvDayHead(d, ctx) {
  const open =
    d < ctx.today && ["breakfast", "lunch", "dinner"].some((m) => lmvUnconfirmed(ctx.week.slots[d + "." + m]));
  const [wd, date] = lfDayText(d).split(" "),
    /* until when somebody is out, a guess in italics; days without a plan say so */
    known = d >= ctx.today && !isPhone() ? mgDay(d) : null,
    flex = d >= ctx.today && !LM_MEALS.some((m) => ctx.scope(d + "." + m) || ctx.week.slots[d + "." + m]);
  const text =
    !known || !nwCal().ok
      ? ""
      : mgKitchenText(known)
        ? mgKitchenText(known)
        : known.home
          ? "home " + lwHm(known.home)
          : flex
            ? "Flexible"
            : "at home";
  const chip = open
    ? `<button type="button" class="tb lmvMini" data-once data-lf="lmvAte" data-d="${d}" title="Mark this day as eaten as planned">✓ all eaten</button>`
    : text
      ? `<button type="button" class="mgAt${known.est ? " est" : ""}" data-lf="mgHomePop" data-d="${d}" title="${esc(known.why.join(" "))}" aria-label="${esc(`${lfDayText(d)}, ${text}${known.est ? ", a guess" : ""}. Open to correct it`)}">${text}</button>`
      : "";
  return `<div class="lmvDh${d === ctx.today ? " now" : ""}${flex ? " flex" : ""}"><span><b>${wd}</b> ${date}</span>${chip}</div>`;
}
const lmvUnconfirmed = (slot) => !!slot && !slot.ok && slot.kind !== "none";
function lmvGridHtml(ctx) {
  const days = lmvDays();
  const row = (meal) => {
    const folded = meal !== "dinner" && lmvFolded(meal, ctx),
      name = LMV_MEAL_NAMES[meal];
    const label =
      meal === "dinner"
        ? `<span>${name}</span>`
        : `<button type="button" class="lmvFold" data-lf="lmvFold" data-meal="${meal}" aria-expanded="${!folded}" title="${folded ? "Show" : "Fold"} ${meal}">${folded ? "▸" : "▾"} ${name}</button>`;
    if (folded) {
      const n = days.filter((d) => ctx.week.slots[`${d}.${meal}`] || (mgOn() && mg.d.plan[`${d}.${meal}`])).length;
      return `<div class="lmvRl low">${label}</div><div class="lmvLow">${n ? lfCount(n, meal + (meal === "lunch" ? "es" : "s")).replace("lunche", "lunch") + " planned" : ""}</div>`;
    }
    return `<div class="lmvRl">${label}</div>${days.map((d) => lmvCellHtml(`${d}.${meal}`, ctx)).join("")}`;
  };
  /* what is cooked before this week for it, only when there is something */
  const before = mgSesBar(ctx, (s) => s.d < ctx.mon);
  return `${before ? `<div class="mgBefore">${before}</div>` : ""}<div class="lmvGrid" style="--rows:${LM_MEALS.map((m) => (m !== "dinner" && lmvFolded(m, ctx) ? "30px" : "minmax(0,1fr)")).join(" ")}"><div></div>${days.map((d) => lmvDayHead(d, ctx)).join("")}${LM_MEALS.map(row).join("")}</div>`;
}
function lmvWeekLabel(mon) {
  const sun = lfAdd(mon, 6),
    a = lfParse(mon),
    b = lfParse(sun);
  const from = a.getDate() + "." + (a.getMonth() === b.getMonth() ? "" : a.getMonth() + 1 + ".");
  return `${from}–${b.getDate()}.${b.getMonth() + 1}. · Week ${+lfWeekKey(mon).slice(-2)}`;
}
function lmvGridPanel(ctx) {
  const mon = lmvMonday(),
    now = mon === lfWeekStart(lfToday());
  const nav = `<button type="button" class="tb${mgOn() || mg.d.status === "saved" ? "" : " pri"}" data-lf="mgOpen">${mgOn() && mg.tab !== "guide" ? "Continue planning" : "Plan my meals"}</button><button type="button" class="tb" data-lf="lmvPrefs">Preferences</button><span class="lmvNav"><button type="button" class="tb" data-lf="lmvShift" data-by="-7" aria-label="Previous week">‹</button><button type="button" class="tb" data-lf="lmvShift" data-by="0"${now ? " disabled" : ""}>This week</button><button type="button" class="tb" data-lf="lmvShift" data-by="7" aria-label="Next week">›</button></span>`;
  return lfPanel("lmvGridP", {
    title: lmvWeekLabel(mon),
    cls: "lmvWeekP",
    actions: nav,
    foot: mgBeside() && !mgOn() ? mwFoot(ctx) : "",
    body: mgBeside() ? mwGridHtml(ctx) : lmvGridHtml(ctx),
    flush: true,
  });
}
LF_ACT.mgOpen = () => {
  /* a saved week: a new draft for whatever is still open, the saved meals stay */
  if (mg.d.status === "saved") mgAnew();
  mgShow("guide");
  /* in one column the guide stands below the week */
  $("mgGuideP")?.scrollIntoView({ block: "nearest" });
};
LF_ACT.lmvShift = (b) => {
  if (mg.run) return;
  lmvMon = +b.dataset.by ? lfAdd(lmvMonday(), +b.dataset.by) : "";
  lfPopClose();
  lfDraw();
  watchRange();
};

/* ---------- the view ---------- */
/* a week asked for by a link; the days to read depend on it, so it is taken before they are named */
function lmvTakeArg() {
  const arg = lfArg("meals");
  if (arg === lmvArgSeen || mg.run) return;
  lmvArgSeen = arg;
  if (arg) lmvMon = lmvMondayOf(arg);
}
function lmvRender(el) {
  /* its recipes, stock and shopping list are needed here */
  if (!isPhone()) wtShow();
  /* while meals are being marked with the pointer the week stays as it is */
  if (msPaint) return;
  lmvTakeArg();
  const ctx = lmvCtx();
  lfHtml(
    el,
    `<div class="lmvView${mgShut() ? " shut" : ""}${mgOn() ? " mpl" : ""}${mrOn() ? " review" : ""}"><div class="lfCol">${lmvGridPanel(ctx)}${mgBeside() || mgOn() ? "" : lmvCookPanel(ctx)}</div><div class="lfCol">${mgSide(ctx)}</div>${mgOn() ? msBar() : ""}</div>`,
  );
}
/* everything one drawing needs. The calendar may have changed since the last one */
function lmvCtx() {
  const mon = lmvMonday();
  mgLoad(mon);
  mg.known = null;
  const ctx = {
    mon,
    today: lfToday(),
    week: lmvWeek(lmvWeekId(mon)),
    batches: lmvBatches(),
    recipes: mgRecipes(),
    covered: lmvProposals(mon),
    scope: lmvScope(mon),
  };
  return { ...ctx, lit: mgLit(ctx) };
}
lfAddView({
  id: "meals",
  label: "Meal planning",
  order: 40,
  render: lmvRender,
  /* the days before it too: cooking ahead and shopping happen there */
  range: () => (lmvTakeArg(), [lfParse(lfAdd(lmvMonday(), -4)), lfParse(lfAdd(lmvMonday(), 7))]),
});
