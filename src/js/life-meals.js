/* ---- Meals view: data, writes, the week grid and what the week planner reads ----

   Parts: life-meals.js (this), -slots.js (slot popover, drag, suggestions), -shop.js (cooking and shopping),
   -recipes.js (recipe list, dialog, preferences).

   FOR THE WEEK PLANNER
     lfWeekMeals(weekKey) → {cook:[{batchId,recipeId,name,minutes,day|null}] (not cooked and without a calendar block), shop:{minutes,n}|null,
                             open:n (empty lunches and dinners from today on)}
     lfMealCooked(weekKey, batchId, on) → R | false     marks a batch of that week as cooked
     lfGo("meals", "yyyy-mm-dd" | weekKey) opens that week. */
const LMV_FOLD_KEY = "todo-meals-breakfast";
const LMV_MEAL_NAMES = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };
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
function lmvWeek(id) {
  const d = lfDoc(id) || {};
  return {
    slots: d.slots || {},
    batches: d.batches || {},
    extra: d.extra || [],
    have: d.have || {},
    bought: d.bought || {},
  };
}
const lmvWeeks = () => lfDocs("_mw_");
/* Recipes belong to Morrow Table and are read from there as they are now. A document _mr_ is one of 2026 from here, or the
   copy that is kept once a recipe was planned: with it the week stays complete while Morrow Table cannot be read.
   Favourite and note are kept here. */
function lmvRecipes() {
  const stored = lfDocs("_mr_"),
    all = new Map(stored.map((r) => [r.id, r]));
  for (const { id, data } of wfLiveRecipes(stored)) all.set(id, { ...data, id });
  return [...all.values()].map((r) => ({ ...r, id: r.id.slice(4) }));
}
/* fields for the copy of a recipe that has none yet, for a write together with what plans it */
function lmvKeepRecipe(id) {
  const r = lfDoc("_mr_" + id) ? null : lmvRecipes().find((x) => x.id === id);
  if (!r) return {};
  const { id: own, ...data } = r;
  return { ["_mr_" + own]: data };
}
/* what is at home: the stock of Morrow Table, and what was noted here before it had one */
const lmvOwnStock = () => lfDoc("_mp")?.items || {};
function lmvPantry() {
  const items = {},
    today = lfToday();
  (wsDoc("_wn")?.stock || []).forEach((x, i) => {
    if (x.kind !== "batch") items["table " + i] = { n: x.name, q: x.q, u: x.u, at: today, exp: x.date?.d };
  });
  const there = new Set(Object.values(items).map((x) => lmKey(x.n)));
  for (const [key, x] of Object.entries(lmvOwnStock())) if (x && !there.has(lmKey(x.n || key))) items[key] = x;
  return { items };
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
      const r = await lfSaveDoc(id, fields);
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
  lmShopping(week, lmvRecipes(), lmvPantry())
    .flatMap((g) => g.items)
    .filter((i) => i.buy.length && !i.bought).length;
function lfWeekMeals(weekKey) {
  const mon = lmvMondayOf(weekKey),
    id = "_mw_" + weekKey,
    week = lmvWeek(id),
    byId = new Map(lmvRecipes().map((r) => [r.id, r]));
  const cook = Object.entries(week.batches)
    .filter(([, b]) => b && !b.done && !b.eventId)
    .map(([batchId, b]) => {
      const r = byId.get(b.recipe);
      return { batchId, recipeId: b.recipe, name: r?.name || b.name, minutes: lmvMinutes(r) ?? 30, day: b.d || null };
    });
  const n = lmvShopCount(week);
  return { cook, shop: n ? { minutes: 45, n } : null, open: lmvOpenSlots(mon).length };
}
/* empty lunches and dinners from today on that no calendar meal covers */
function lmvOpenSlots(mon) {
  const week = lmvWeek(lmvWeekId(mon)),
    covered = lmvProposals(mon),
    today = lfToday();
  return lmvDays(mon)
    .filter((d) => d >= today)
    .flatMap((d) => ["lunch", "dinner"].map((m) => d + "." + m))
    .filter((k) => !week.slots[k] && !covered.has(k));
}
const lfMealCooked = (weekKey, batchId, on) =>
  lmvWrite(() =>
    lmvChange("_mw_" + weekKey, (w) => {
      if (!w.batches[batchId]) return null;
      w.batches[batchId] = { ...w.batches[batchId], done: !!on };
      return ["batches"];
    }),
  );

/* ---------- the grid ---------- */
function lmvFolded() {
  try {
    return localStorage.getItem(LMV_FOLD_KEY) === "1";
  } catch (e) {
    console.error(e);
    return false;
  }
}
LF_ACT.lmvFold = () => {
  try {
    localStorage.setItem(LMV_FOLD_KEY, lmvFolded() ? "0" : "1");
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
    kind: first ? "Cook" : "Leftovers",
    warn: b.d && day < b.d ? "before cooking" : b.over && b.slots.indexOf(key) >= b.made ? "no portion left" : "",
  };
}
function lmvCellHtml(key, ctx) {
  const slot = ctx.week.slots[key],
    day = key.slice(0, 10),
    meal = key.slice(11),
    label = `${LMV_MEAL_NAMES[meal]} ${lfDayText(day)}`,
    cls = `lmvCell${day === ctx.today ? " now" : ""}`,
    attrs = `tabindex="0" role="button" data-lf="lmvSlot" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}"`;
  if (slot) {
    const t = lmvSlotText(key, slot, ctx.batches);
    const marks = `${slot.ok ? '<i class="lmvOk">✓ eaten</i>' : ""}${slot.bal ? '<i class="lmvBal">balanced</i>' : ""}`;
    return `<div class="${cls} full k-${esc(slot.kind)}${slot.ok ? " ate" : ""}" ${attrs} aria-label="${esc(label + ": " + t.name)}"><b>${esc(t.name)}</b><small>${
      t.warn ? `<i class="lmvWarn">${esc(t.warn)}</i>` : marks || `<i>${esc(t.kind)}</i>`
    }</small></div>`;
  }
  const c = ctx.covered.get(key);
  if (c)
    return `<div class="${cls} prop" data-lf="lmvSlot" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}"><b tabindex="0" role="button" data-lf="lmvSlot" data-slot="${esc(key)}" aria-label="${esc(label + ": calendar " + c.name)}">${esc(c.name)}</b><button type="button" class="tb lmvMini" data-lf="lmvOut" data-slot="${esc(key)}">Mark as out</button></div>`;
  return `<div class="${cls} empty" ${attrs} aria-label="${esc(label + ": empty")}"><span aria-hidden="true">+</span></div>`;
}
function lmvDayHead(d, ctx) {
  const open =
    d < ctx.today && ["breakfast", "lunch", "dinner"].some((m) => lmvUnconfirmed(ctx.week.slots[d + "." + m]));
  const [wd, date] = lfDayText(d).split(" ");
  return `<div class="lmvDh${d === ctx.today ? " now" : ""}"><span><b>${wd}</b> ${date}</span>${
    open
      ? `<button type="button" class="tb lmvMini" data-once data-lf="lmvAte" data-d="${d}" title="Mark this day as eaten as planned">✓ as planned</button>`
      : ""
  }</div>`;
}
const lmvUnconfirmed = (slot) => !!slot && !slot.ok && slot.kind !== "none";
function lmvGridHtml(ctx) {
  const days = lmvDays(),
    folded = lmvFolded();
  const row = (meal) => {
    const fold =
      meal === "breakfast"
        ? `<button type="button" class="lmvFold" data-lf="lmvFold" aria-expanded="${!folded}" title="${folded ? "Show" : "Fold"} breakfast">${folded ? "▸" : "▾"} Breakfast</button>`
        : `<span>${LMV_MEAL_NAMES[meal]}</span>`;
    if (meal === "breakfast" && folded) {
      const n = days.filter((d) => ctx.week.slots[d + ".breakfast"]).length;
      return `<div class="lmvRl low">${fold}</div><div class="lmvLow">${n ? lfCount(n, "breakfasts") + " planned" : ""}</div>`;
    }
    return `<div class="lmvRl">${fold}</div>${days.map((d) => lmvCellHtml(d + "." + meal, ctx)).join("")}`;
  };
  return `<div class="lmvGrid"><div></div>${days.map((d) => lmvDayHead(d, ctx)).join("")}${LM_MEALS.map(row).join("")}</div>`;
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
  const nav = `<button type="button" class="tb" data-lf="lmvSuggest">Suggest a week</button><button type="button" class="tb" data-lf="lmvPrefs">Preferences</button><span class="lmvNav"><button type="button" class="tb" data-lf="lmvShift" data-by="-7" aria-label="Previous week">‹</button><button type="button" class="tb" data-lf="lmvShift" data-by="0"${now ? " disabled" : ""}>This week</button><button type="button" class="tb" data-lf="lmvShift" data-by="7" aria-label="Next week">›</button></span>`;
  return lfPanel("lmvGridP", {
    title: lmvWeekLabel(mon),
    actions: nav,
    body: lmvGridHtml(ctx),
    flush: true,
  });
}
LF_ACT.lmvShift = (b) => {
  lmvMon = +b.dataset.by ? lfAdd(lmvMonday(), +b.dataset.by) : "";
  lfPopClose();
  lfDraw();
  watchRange();
};

/* ---------- the view ---------- */
function lmvRender(el) {
  /* its recipes, stock and shopping list are needed here */
  if (!isPhone()) wtShow();
  const arg = lfArg("meals");
  if (arg !== lmvArgSeen) {
    lmvArgSeen = arg;
    if (arg) lmvMon = lmvMondayOf(arg);
  }
  const mon = lmvMonday(),
    ctx = {
      mon,
      today: lfToday(),
      week: lmvWeek(lmvWeekId(mon)),
      batches: lmvBatches(),
      recipes: lmvRecipes(),
      covered: lmvProposals(mon),
    };
  lfHtml(
    el,
    `<div class="lmvView"><div class="lfCol">${lmvGridPanel(ctx)}${lmvCookPanel(ctx)}</div><div class="lfCol">${Object.keys(ctx.week.batches).length ? lmvShopPanel(ctx) + lmvRecipePanel(ctx) : lmvRecipePanel(ctx) + lmvShopPanel(ctx)}</div></div>`,
  );
}
lfAddView({
  id: "meals",
  label: "Meal planning",
  order: 40,
  render: lmvRender,
  range: () => [lfParse(lmvMonday()), lfParse(lfAdd(lmvMonday(), 7))],
});
