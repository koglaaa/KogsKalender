/* ---- Workspace: reading a Morrow Table backup (no DOM, no storage) ----
   The file is {app:"KogsNutrition", v:1, at, state}. It is untrusted: only the expected types are taken, strings are
   cut and lists capped. Needs life-core.js (dates) and LM_AISLES (life-meal-core.js).
     wfParse(text) → {ok:true, at, summary, recipes} | {ok:false, error}
     wfSummary(state, atMs, todayYmd) → what is stored. Of the diary only the number of days with an entry.
     wfStock(summary, todayYmd) → {soon, check, blocked, portions, rest}, judged on the day it is shown
     wfDecode(values) → the file as it is kept in the Google Sheet, see ws-food-sync.js
     wfRecipes(state) → [{id, data}] as _mr_ documents
     wfRecipeDiff(recipes, stored: Map id → doc) → {fresh, changed, same} */
/*WF-CORE-START*/
const WF_MAX = { text: 8 * 1024 * 1024, stock: 400, shop: 200, recipes: 300, ing: 100 };
/* raise it when wfSummary changes: a stored summary is then made again from the same file */
const WF_V = 4;
const WF_ATE_DAYS = 60;
const WF_LOCS = ["pantry", "fridge", "freezer"];
const WF_DATES = ["best_before", "use_by"];
/* departments of Morrow Table, today's and those before 24.12.2026 → aisle here. "" = the name of the product decides */
const WF_DEPTS = {
  "fruit & vegetables": "produce",
  "fruit & veg": "produce",
  "bread & bakery": "bakery",
  bread: "bakery",
  "dairy & eggs": "dairy",
  chilled: "dairy",
  "meat & sausage": "meat & fish",
  fish: "meat & fish",
  "pasta, rice & grains": "dry goods",
  "cans & jars": "dry goods",
  "spices, oil & sauces": "dry goods",
  "sauces & spices": "dry goods",
  "breakfast & baking": "dry goods",
  "sweets & snacks": "dry goods",
  "household & care": "household",
  other: "",
};
function wfAisle(aisle, name) {
  const key = wfStr(aisle, 60).toLowerCase(),
    known = Object.hasOwn(WF_DEPTS, key) ? WF_DEPTS[key] : key;
  return LM_AISLES.includes(known) ? known : lmAisle(name);
}
const wfObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const wfStr = (x, n = 120) => (typeof x === "string" ? x.slice(0, n).trim() : "");
/* a number from 0 on, or unknown */
const wfNum = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
const wfList = (x) => (wfObj(x) ? Object.values(x).filter(wfObj) : []);
const wfIsDay = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && lfYmd(lfParse(s)) === s;

function wfParse(text) {
  const no = (error) => ({ ok: false, error });
  if (typeof text !== "string") return no("This file could not be read.");
  if (text.length > WF_MAX.text) return no("This file is too large to be a Morrow Table backup.");
  let file;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return no("This file is not JSON. Choose the file saved by More > Backup > Save.");
  }
  if (!wfObj(file) || file.app !== "KogsNutrition") return no("This is not a Morrow Table backup.");
  if (typeof file.v === "number" && file.v > 1)
    return no("This backup comes from a newer Morrow Table. This page cannot read it yet.");
  const damaged = "This backup is damaged. Save a new one in Morrow Table.";
  const { state, at } = file,
    /* 2000 to 2200 */
    goodAt = typeof at === "number" && at > 9.4e11 && at < 7.3e12;
  if (file.v !== 1 || !goodAt || !wfObj(state) || !wfObj(state.lots) || !wfObj(state.moves)) return no(damaged);
  if (["shop", "diary", "recipes"].some((k) => state[k] !== undefined && !wfObj(state[k]))) return no(damaged);
  try {
    return { ok: true, at, summary: wfSummary(state, at, lfYmd(at)), recipes: wfRecipes(state) };
  } catch (e) {
    return no(damaged);
  }
}

/* soonest date first, without a date last */
const wfByDate = (a, b) => (a.date?.d || "9999").localeCompare(b.date?.d || "9999") || a.name.localeCompare(b.name);

function wfSummary(state, atMs, todayYmd) {
  const sums = new Map();
  for (const m of wfList(state.moves))
    if (typeof m.lotId === "string" && Number.isFinite(m.q)) sums.set(m.lotId, (sums.get(m.lotId) || 0) + m.q);
  const stock = [];
  for (const [key, lot] of Object.entries(wfObj(state.lots) ? state.lots : {})) {
    if (!wfObj(lot)) continue;
    const name = wfStr(lot.name),
      q = Math.round((sums.get(typeof lot.id === "string" ? lot.id : key) || 0) * 1000) / 1000;
    if (!name || !(q > 0) || !Number.isFinite(q)) continue;
    const date = wfObj(lot.date) && WF_DATES.includes(lot.date.kind) && wfIsDay(lot.date.d) ? lot.date : null;
    stock.push({
      name,
      q,
      u: ["g", "ml", "pc", "portion"].includes(lot.unit) ? lot.unit : "",
      loc: WF_LOCS.includes(lot.loc) ? lot.loc : null,
      kind: lot.kind === "batch" ? "batch" : "food",
      date: date && { kind: date.kind, d: date.d },
    });
  }
  const shop = wfList(state.shop)
    .filter((x) => x.bought === false && wfStr(x.name))
    .slice(0, WF_MAX.shop)
    .map((x) => ({
      name: wfStr(x.name),
      q: wfNum(x.q) || null,
      u: wfStr(x.u, 20),
      aisle: wfAisle(x.aisle, wfStr(x.name)),
      checked: x.checked === true,
      /* the week of the meal plan this line belongs to */
      ...(wfObj(x.plan) && wfStr(x.plan.k, 20) && { week: wfStr(x.plan.k, 20) }),
    }));
  let logged = null,
    ate = [];
  if (wfObj(state.diary)) {
    /* planned meals that were logged: "<day>.<meal>" of the meal plan */
    const old = lfAdd(todayYmd, -WF_ATE_DAYS);
    ate = [
      ...new Set(
        wfList(state.diary)
          .map((e) => wfStr(e.slot, 40).split("#")[0])
          .filter((s) => s && s >= old),
      ),
    ].sort();
    const from = lfAdd(todayYmd, -6),
      days = new Set(
        wfList(state.diary)
          .map((e) => e.d)
          .filter((d) => wfIsDay(d) && d >= from && d <= todayYmd),
      );
    logged = { from, to: todayYmd, days: days.size };
  }
  /* days on which something was bought, for the usual shopping day */
  const since = lfAdd(todayYmd, -84),
    bought = [
      ...new Set(
        wfList(state.buys)
          .map((b) => b.d)
          .filter((d) => wfIsDay(d) && d >= since && d <= todayYmd),
      ),
    ].sort();
  const recipes = Math.min(wfList(state.recipes).filter((r) => wfStr(r.name)).length, WF_MAX.recipes);
  /* cut after sorting: what has to be used first is never the part that falls away */
  return { v: WF_V, at: atMs, stock: stock.sort(wfByDate).slice(0, WF_MAX.stock), shop, logged, ate, recipes, bought };
}

/* the same rules as lotState in Morrow Table */
function wfState(item, todayYmd) {
  const d = item.date?.d;
  if (!d) return "nodate";
  if (d < todayYmd) return item.date.kind === "use_by" ? "blocked" : "check";
  return d <= lfAdd(todayYmd, 3) ? "soon" : "ok";
}

function wfStock(summary, todayYmd) {
  const out = { soon: [], check: [], blocked: [], portions: [], rest: [] };
  for (const item of [...(summary?.stock || [])].sort(wfByDate)) {
    const state = wfState(item, todayYmd),
      x = { ...item, state },
      due = state === "soon" || state === "check" || state === "blocked";
    if (due) out[state].push(x);
    if (x.kind === "batch" && state !== "blocked") out.portions.push(x);
    else if (x.kind !== "batch" && !due) out.rest.push(x);
  }
  return out;
}

/* ---------- recipes ---------- */
/* the fields that come from the file, in one shape, for a recipe of the file and for a stored one */
function wfRecipe(r) {
  const steps = Array.isArray(r.steps) ? r.steps.filter((s) => typeof s === "string").join("\n") : r.steps;
  return {
    name: wfStr(r.name),
    serves: wfNum(r.serves) || null,
    active: wfNum(r.active),
    total: wfNum(r.total),
    keeps: wfNum(r.keeps),
    tags: (Array.isArray(r.tags) ? r.tags : [])
      .map((t) => wfStr(t, 40))
      .filter(Boolean)
      .slice(0, 20),
    ing: (Array.isArray(r.ing) ? r.ing : [])
      .filter(wfObj)
      .slice(0, WF_MAX.ing)
      .map((i) => ({
        n: wfStr(i.n),
        q: wfNum(i.q),
        u: i.u === "pc" ? "pcs" : wfStr(i.u, 20),
        aisle: wfAisle(i.aisle, wfStr(i.n)),
      }))
      .filter((i) => i.n),
    steps: wfStr(steps, 10000),
  };
}
/* kcal and protein of one portion, only when every ingredient with an amount is known: a sum with gaps would mislead */
const WF_UNITS = {
  g: ["g", 1],
  dag: ["g", 10],
  kg: ["g", 1000],
  ml: ["ml", 1],
  cl: ["ml", 10],
  dl: ["ml", 100],
  l: ["ml", 1000],
  tsp: ["ml", 5],
  tbsp: ["ml", 15],
};
function wfBase(food, q, u) {
  const known = Object.hasOwn(WF_UNITS, u) ? WF_UNITS[u] : null;
  if (known) return { q: q * known[1], u: known[0] };
  const size = { pc: food.piece, pack: food.pack, portion: food.serving }[u];
  if (!wfObj(size) || !(size.q > 0) || size.u === "pack" || size.u === "portion" || (size.u === "pc" && u === "pc"))
    return null;
  return wfBase(food, q * size.q, size.u);
}
function wfNutrients(state, r) {
  const list = (Array.isArray(r.ing) ? r.ing : []).filter((i) => wfObj(i) && wfNum(i.q)),
    sum = { kcal: 0, protein: 0 };
  /* what the recipe states for a portion stands in where the ingredients have no values */
  const said =
    wfObj(r.est) && wfNum(r.est.kcal) !== null && wfNum(r.est.protein) !== null
      ? { kcal: r.est.kcal, protein: r.est.protein, est: true }
      : null;
  if (!list.length || !(wfNum(r.serves) > 0)) return said;
  for (const i of list) {
    const food =
        wfObj(state.foods) && typeof i.foodId === "string" && Object.hasOwn(state.foods, i.foodId)
          ? state.foods[i.foodId]
          : null,
      base = wfObj(food) && wfObj(food.n) ? wfBase(food, i.q, i.u) : null;
    if (!base || base.u !== food.per) return said;
    for (const k of ["kcal", "protein"]) {
      if (wfNum(food.n[k]) === null) return said;
      sum[k] += (food.n[k] * base.q) / 100;
    }
  }
  return { kcal: Math.round(sum.kcal / r.serves), protein: Math.round(sum.protein / r.serves) };
}
function wfRecipeId(key) {
  if (/^[A-Za-z0-9-]{1,80}$/.test(key)) return "_mr_kn-" + key;
  let h = 0;
  for (const ch of key) h = (Math.imul(h, 31) + ch.codePointAt(0)) | 0;
  return "_mr_kn-" + key.slice(0, 60).replace(/[^A-Za-z0-9-]/g, "-") + "-" + (h >>> 0).toString(36);
}
function wfRecipes(state) {
  return Object.entries(wfObj(state.recipes) ? state.recipes : {})
    .filter(([, r]) => wfObj(r) && wfStr(r.name))
    .slice(0, WF_MAX.recipes)
    .map(([key, r]) => ({
      id: wfRecipeId(typeof r.id === "string" && r.id ? r.id : key),
      /* what this app reads but does not store: the id over there, and the nutrients of a portion */
      tid: typeof r.id === "string" && r.id ? r.id : key,
      n: wfNutrients(state, r),
      data: { ...wfRecipe(r), fav: r.fav === true, note: wfStr(r.note, 1000) },
    }));
}
/* fav and note belong to this app once a recipe is here, so they do not count. A recipe that was taken over from here
   into Morrow Table and comes back keeps its own document. */
function wfRecipeDiff(recipes, stored) {
  const out = { fresh: [], changed: [], same: [] };
  for (const recipe of recipes) {
    const own = "_mr_" + recipe.id.slice("_mr_kn-".length),
      id = !stored.has(recipe.id) && stored.has(own) ? own : recipe.id,
      old = stored.get(id),
      x = { id, data: recipe.data };
    if (!old) out.fresh.push(x);
    else if (JSON.stringify(wfRecipe(old)) === JSON.stringify(wfRecipe(recipe.data))) out.same.push(x);
    else out.changed.push({ id, data: { ...recipe.data, fav: !!old.fav, note: old.note || "" } });
  }
  return out;
}
/* column A of the sheet: {rev, at, len, parts}, then the file in pieces with "~" in front.
   → null (nothing sent yet) | {ok:true, rev, text} | {ok:false, error} */
function wfDecode(values) {
  const cells = (Array.isArray(values) ? values : []).map((r) => (typeof r?.[0] === "string" ? r[0] : ""));
  if (!cells[0]) return null;
  let meta;
  try {
    meta = JSON.parse(cells[0]);
  } catch (e) {
    meta = null;
  }
  const text = wfObj(meta)
    ? cells
        .slice(1, 1 + wfNum(meta.parts))
        .map((s) => s.slice(1))
        .join("")
    : "";
  if (!text || text.length !== meta.len || wfNum(meta.rev) === null)
    return { ok: false, error: "The Google Sheet is incomplete. It is read again in a minute." };
  return { ok: true, rev: meta.rev, text };
}
/*WF-CORE-END*/
