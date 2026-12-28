/* Meals engine: recipes, portions, shopping list, leftovers. Pure; needs lfYmd and lfAdd (life-core.js).
   Nothing here mutates its input, saves anything or makes nutrition or food-safety claims.

   SHAPES
   recipe  {name,serves,active,total,keeps?,tags:[],ing:[{n,q,u,aisle}],steps,fav,note}
   recipes Map id→recipe, object id→recipe, or array of recipes with .id
   week    {slots:{"ymd.breakfast|lunch|dinner":{kind,batch?,ok?,bal?}},
            batches:{id:{recipe,name,portions,d,done?}}, extra:[{n,q,u}], have:{key:true}, bought:{key:[amount]}}
           bought = what was in the list when it was ticked (true in older weeks: whatever is needed)
   weeks   one week or an array of weeks. Batch ids must be unique across weeks: a slot of a later week
           may use a batch of an earlier one, so pass both.
   pantry  {items:{key:{n,q,u,at,exp?}}} (at, exp: "yyyy-mm-dd" or ms)
   amount  {q: number|null, u}   q null means "some"
   today   "yyyy-mm-dd", Date or ms; defaults to now

   API
   lmKey(name) → join key ("Tomatoes" → "tomato"); use it for have, bought and pantry.items keys
   lmUnit(q,u) → amount in base units "g" | "ml" | "pcs", or the unknown unit unchanged (lower case)
   lmParseIng(line) → {n,q,u} | null
   lmQty({q,u}) → "1.2 kg", "½", "3", "some"
   lmAisle(name) → one of LM_AISLES
   lmPortions(weeks) → [{id,recipe,name,d,done,ses,frozen,made,planned,eaten,left,over,slots:[slotKey]}]
       planned = cook/left slots using the batch (eaten ones included), left = portions not assigned,
       over = slots beyond the portions made. A slot changed to another kind, or removed, frees its portion.
   lmShopping(week,recipes,pantry,today) → [{aisle, items:[item]}] in LM_AISLES order
       item {key,n,aisle,need:[amount],have:[amount],uncertain,stock:[{q,u,at}],buy:[amount],
             from:[recipe names],extra,ticked,bought,got:[amount],used:[amount]}
       used = what the cooked batches of the week needed of it.
       bought = nothing is missing after what was bought (got); more of it needed later is in buy again.
       need = recipes (scaled portions/serves; done batches left out) plus week.extra.
       have = confirmed stock (at most 14 days old, not expired); it is not taken off extras.
       uncertain = there is stock that was NOT subtracted (old, expired, no amount, other unit): "please check";
       stock lists it. ticked = week.have[key], then buy is empty.
   lmReserve(pantry,weeks,recipes) → the pantry without what the batches of these weeks, not cooked yet, will use:
       one kilo of rice covers the week it is needed in first, not every week.
   lmSuggest(recipes,{maxMin,recent:[recipeId],pantry,tags:[],avoid:[word],today})
       → [{id,recipe,name,score,fits,reasons:[text]}], best first. avoid removes a recipe entirely (text match
       on recipe name, tags, ingredient names; no translation, not an allergen check). maxMin only ranks
       lower and sets fits:false.
   lmLeft(weeks,today,recipes) → [{id,recipe,name,d,cooked,left,free,next:[slotKey],late:[slotKey],
       useBy,past,note}] for batches cooked or due by today with portions not eaten. left = not eaten,
       free = not assigned. useBy only when the recipe has keeps, else null and note "check yourself".
       late = planned meals after useBy. cooked false = not confirmed by the user.
   lmCovered(weekStart,events,week?) → [{slot,kind:"out",eventId,name}] proposals from timed calendar events
       {id,s,name,kind?}; slots already filled in week are skipped.
   lmCounts(weeks) → [{d,v:1,match:"home"|"balanced"|"prep",ref}] sorted by date; the caller filters by
       goal.source.match and adds g. home: eaten cook/left slot. balanced: slot with ok and bal.
       prep: batch marked done. */
/*LM-CORE-START*/
const LM_MEALS = ["breakfast", "lunch", "dinner"];
const LM_AISLES = ["produce", "dairy", "meat & fish", "bakery", "dry goods", "frozen", "drinks", "household", "other"];
const LM_STOCK_DAYS = 14;
/* unit word → [base unit, factor] */
const LM_UNITS = {};
for (const [base, factor, words] of [
  ["g", 1, "g gr gram grams gramm"],
  ["g", 10, "dag dkg deka"],
  ["g", 1000, "kg kilo kilos kilogram kilograms kilogramm"],
  ["ml", 1, "ml milliliter millilitre"],
  ["ml", 10, "cl"],
  ["ml", 100, "dl deciliter deziliter"],
  ["ml", 1000, "l lt liter litre liters litres"],
  ["ml", 15, "tbsp tbs tablespoon tablespoons el esslöffel"],
  ["ml", 5, "tsp teaspoon teaspoons tl teelöffel"],
  ["pcs", 1, "pcs pc piece pieces stk stück stueck x"],
])
  for (const w of words.split(" ")) LM_UNITS[w] = [base, factor];
/* counted things that stay their own unit; spellings of one unit are joined */
const LM_PACKS = {};
for (const words of [
  "can cans tin tins dose dosen",
  "pinch pinches prise prisen",
  "cup cups tasse tassen",
  "clove cloves zehe zehen",
  "bunch bunches bund",
  "pack packs package packages pkg packung packungen pkt",
  "slice slices scheibe scheiben",
])
  for (const w of words.split(" ")) LM_PACKS[w] = words.split(" ")[0];
/* plurals that no suffix rule gets right */
const LM_PLURALS = {
  tomaten: "tomate", zwiebeln: "zwiebel", kartoffeln: "kartoffel", karotten: "karotte", möhren: "möhre",
  eier: "ei", äpfel: "apfel", bananen: "banane", zitronen: "zitrone", gurken: "gurke", bohnen: "bohne",
  linsen: "linse", nudeln: "nudel", birnen: "birne", orangen: "orange", erdbeeren: "erdbeere", pilze: "pilz",
  nüsse: "nuss", semmeln: "semmel", leaves: "leaf", loaves: "loaf", halves: "half", cookies: "cookie",
}; // prettier-ignore

/* ---------- names and units ---------- */
function lmOne(word) {
  if (Object.hasOwn(LM_PLURALS, word)) return LM_PLURALS[word];
  /* German compounds: "Kirschtomaten" like "Tomaten" */
  const end = Object.keys(LM_PLURALS).find((p) => p.length >= 5 && word.endsWith(p));
  if (end) return word.slice(0, -end.length) + LM_PLURALS[end];
  if (/(ss|us|is)$/.test(word) || word.length < 4) return word;
  if (/ies$/.test(word)) return word.slice(0, -3) + "y";
  if (/(oes|ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  return word.replace(/s$/, "");
}
/* join key; without the characters a stored field name must not have */
function lmKey(name) {
  const words = String(name || "")
    .toLowerCase()
    .replace(/[./[\]*~]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length) words.push(lmOne(words.pop()));
  return words.join(" ");
}
const lmRound = (x) => Math.round(x * 1000) / 1000;
/* number or "1,5" → number; anything else → null */
function lmNumber(x) {
  const n = typeof x === "string" && x.trim() ? Number(x.trim().replace(",", ".")) : x;
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function lmUnit(q, u) {
  const word = String(u || "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  const n = lmNumber(q);
  if (Object.hasOwn(LM_UNITS, word)) {
    const [base, factor] = LM_UNITS[word];
    return { q: n === null ? null : lmRound(n * factor), u: base };
  }
  if (!word) return { q: n, u: n === null ? "" : "pcs" };
  return { q: n, u: Object.hasOwn(LM_PACKS, word) ? LM_PACKS[word] : word };
}

/* ---------- typing and display ---------- */
const LM_FRACTIONS = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const LM_NUM = "(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*[¼½¾⅓⅔])?|[¼½¾⅓⅔])";
/* "1 1/2", "1½", "0,5" → number */
function lmAmountText(text) {
  let sum = 0;
  for (const part of text.match(/\d+\/\d+|\d+(?:[.,]\d+)?|[¼½¾⅓⅔]/g)) {
    const [a, b] = part.split("/");
    if (b !== undefined) sum += +b ? a / b : 0;
    else sum += LM_FRACTIONS[part] || lmNumber(part);
  }
  return lmRound(sum);
}
/* {q,u,n} from "<number> [unit] <name>", or null when the line does not start with a number */
function lmLeading(text) {
  const m = text.match(new RegExp("^(?:" + LM_NUM + "\\s*[-–]\\s*)?(" + LM_NUM + ")(\\s*)(.*)$"));
  if (!m) return null;
  const [, num, gap, rest] = m;
  const [, word, tail] = rest.match(/^(\p{L}*)\.?\s*(.*)$/u);
  const unit = word.toLowerCase();
  const known = Object.hasOwn(LM_UNITS, unit) || Object.hasOwn(LM_PACKS, unit);
  /* "1.000 g" is a thousand, "1.250 kg" is not */
  const plain = LM_UNITS[unit]?.[1] === 1 && unit !== "x" ? num.replace(/^(\d{1,3})[.,](\d{3})$/, "$1$2") : num;
  if (known) return { q: lmAmountText(plain), u: LM_PACKS[unit] || unit, n: tail };
  /* "7up" is a name, not seven of "up" */
  return gap || !rest ? { q: lmAmountText(num), u: "", n: rest } : null;
}
function lmParseIng(line) {
  const text = String(line || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[-•*]\s*/, "");
  let hit = lmLeading(text);
  if (!hit) {
    const end = text.match(new RegExp("^(.*?\\D)\\s+(" + LM_NUM + ")\\s*(\\p{L}+)\\.?$", "u"));
    const unit = end ? end[3].toLowerCase() : "";
    if (end && (Object.hasOwn(LM_UNITS, unit) || Object.hasOwn(LM_PACKS, unit)))
      hit = { q: lmAmountText(end[2]), u: LM_PACKS[unit] || unit, n: end[1] };
  }
  if (!hit) hit = { q: null, u: "", n: text };
  hit.n = hit.n.replace(/^(of|von)\s+/i, "").trim();
  return hit.n ? { n: hit.n, q: hit.q, u: hit.u } : null;
}
function lmFraction(n) {
  const whole = Math.floor(n + 0.005);
  const rest = n - whole;
  const sign = Object.keys(LM_FRACTIONS).find((k) => Math.abs(LM_FRACTIONS[k] - rest) < 0.006);
  if (sign) return (whole || "") + sign;
  return String(Math.round(n * 100) / 100);
}
function lmQty(amount) {
  let { q, u = "" } = amount || {};
  q = lmNumber(q);
  if (q === null) return "some";
  if ((u === "g" || u === "ml") && q >= 1000) [q, u] = [q / 1000, u === "g" ? "kg" : "l"];
  if (u === "g" || u === "ml") return (q >= 10 ? Math.round(q) : Math.round(q * 10) / 10) + " " + u;
  if (u === "kg" || u === "l") return Math.round(q * 100) / 100 + " " + u;
  return lmFraction(q) + (u && u !== "pcs" ? " " + u : "");
}

/* ---------- aisles ---------- */
/* checked in this order: "coconut milk" is dry goods before "milk" makes it dairy */
const LM_AISLE_WORDS = [
  ["frozen", "frozen,tk,tiefkühl,tiefgekühlt,ice cream,eis"],
  ["household", "paper papier foil folie soap seife detergent spülmittel sponge schwamm bag beutel napkin serviette"],
  ["dry goods", "coconut milk,kokosmilch,peanut butter,tomato paste,tomatenmark,canned,passata,stock,broth,brühe," +
    "suppe,sauce,soße,oil,öl,olivenöl,rapsöl,sonnenblumenöl,vinegar,essig,flour,mehl,sugar,zucker,salt,salz,black pepper,pfeffer,spice,gewürz," +
    "powder,pulver,dried,getrocknet"],
  ["dairy", "milk milch yogurt yoghurt joghurt cheese käse butter cream sahne obers rahm quark topfen egg ei " +
    "feta mozzarella parmesan tofu"],
  ["meat & fish", "meat fleisch chicken huhn hähnchen hühnerbrust beef rind pork schwein turkey pute ham schinken " +
    "sausage wurst bacon speck fish fisch salmon lachs tuna thunfisch shrimp garnele hackfleisch faschiertes mince"],
  ["drinks", "water wasser juice saft coffee kaffee tea tee beer bier wine wein lemonade limonade"],
  ["bakery", "bread brot roll semmel brötchen baguette toast tortilla wrap pita bun croissant gebäck"],
  ["produce", "tomato tomate potato kartoffel erdäpfel onion zwiebel garlic knoblauch carrot karotte möhre pepper " +
    "paprika cucumber gurke zucchini salad salat lettuce spinach spinat broccoli brokkoli mushroom pilz " +
    "champignon pea apple apfel banana banane lemon zitrone lime limette orange berry beere pear birne avocado herb " +
    "kräuter parsley petersilie basil basilikum ginger ingwer leek lauch cabbage kraut pumpkin kürbis"],
  ["dry goods", "rice reis pasta nudel spaghetti penne oat haferflocken lentil linse bean bohne chickpea " +
    "kichererbse couscous bulgur quinoa nut nuss honey honig muesli müsli cereal noodle"],
]; // prettier-ignore
/* whole word, or the end of a compound ("Kirschtomaten") */
function lmHasWord(words, entry) {
  return words.some((w) => w === entry || (entry.length >= 4 && w.endsWith(entry)));
}
function lmAisle(name) {
  const words = lmKey(name)
    .split(/[^\p{L}]+/u)
    .map(lmOne);
  const all = " " + words.join(" ") + " ";
  for (const [aisle, list] of LM_AISLE_WORDS) {
    const entries = list.split(list.includes(",") ? "," : " ");
    if (entries.some((e) => (e.includes(" ") ? all.includes(" " + e + " ") : lmHasWord(words, e)))) return aisle;
  }
  return "other";
}

/* ---------- portions and leftovers ---------- */
const lmList = (x) => (Array.isArray(x) ? x : x ? [x] : []);
/* [[id, recipe]] from any of the three forms */
function lmRecipes(recipes) {
  if (recipes instanceof Map) return [...recipes];
  if (Array.isArray(recipes)) return recipes.map((r) => [r.id, r]);
  return Object.entries(recipes || {});
}
/* slotKey → slot over all weeks; a deleted field is null */
function lmSlots(weeks) {
  const out = new Map();
  for (const week of lmList(weeks))
    for (const [key, slot] of Object.entries(week?.slots || {})) if (slot) out.set(key, slot);
  return out;
}
const lmHome = (slot) => slot.kind === "cook" || slot.kind === "left";
const lmSlotOrder = (a, b) => {
  const [da, ma] = a.split(".");
  const [db, mb] = b.split(".");
  return da.localeCompare(db) || LM_MEALS.indexOf(ma) - LM_MEALS.indexOf(mb);
};
function lmPortions(weeks) {
  const slots = [...lmSlots(weeks)].filter(([, s]) => lmHome(s)).sort((a, b) => lmSlotOrder(a[0], b[0]));
  const batches = new Map();
  for (const week of lmList(weeks))
    for (const [id, b] of Object.entries(week?.batches || {})) if (b) batches.set(id, b);
  return [...batches].map(([id, b]) => {
    const mine = slots.filter(([, s]) => s.batch === id);
    const made = lmNumber(b.portions) || 0,
      /* n: portions of one meal, when more than one person eats */
      count = (list) => list.reduce((m, [, s]) => m + Math.max(1, lmNumber(s.n) || 1), 0),
      planned = count(mine);
    return {
      id,
      recipe: b.recipe,
      name: b.name,
      d: b.d,
      done: !!b.done,
      origin: b.origin || "",
      completedAt: b.completedAt || null,
      ses: b.ses || null,
      frozen: !!b.frozen,
      made,
      planned,
      eaten: count(mine.filter(([, s]) => s.ok)),
      left: Math.max(0, made - planned),
      over: Math.max(0, planned - made),
      slots: mine.map(([key]) => key),
    };
  });
}
function lmLeft(weeks, today = Date.now(), recipes) {
  const day = lfYmd(today);
  const slots = lmSlots(weeks);
  const byId = new Map(lmRecipes(recipes));
  const out = [];
  for (const p of lmPortions(weeks)) {
    const cooked = p.done || p.eaten > 0;
    const left = Math.max(0, p.made - p.eaten);
    if (!left || (!cooked && !(p.d && p.d <= day))) continue;
    const keeps = lmNumber(byId.get(p.recipe)?.keeps);
    const useBy = keeps !== null && p.d ? lfAdd(p.d, keeps) : null;
    const next = p.slots.filter((k) => !slots.get(k).ok);
    out.push({
      id: p.id,
      recipe: p.recipe,
      name: p.name,
      d: p.d,
      cooked,
      left,
      free: p.left,
      next,
      late: useBy ? next.filter((k) => k.slice(0, 10) > useBy) : [],
      useBy,
      past: !!useBy && useBy < day,
      note: useBy ? "" : "check yourself",
    });
  }
  return out.sort((a, b) => (a.useBy || a.d || "").localeCompare(b.useBy || b.d || ""));
}

/* ---------- shopping ---------- */
/* key → [{q,u,at,fresh}] */
function lmStock(pantry, today) {
  const day = lfYmd(today);
  const out = new Map();
  for (const [key, item] of Object.entries(pantry?.items || {})) {
    if (!item) continue;
    const amount = lmUnit(item.q, item.u);
    if (amount.q === 0) continue;
    const at = item.at ? lfYmd(item.at) : null;
    const fresh = !!at && lfAdd(at, LM_STOCK_DAYS) >= day && !(item.exp && lfYmd(item.exp) < day);
    const id = lmKey(item.n || key);
    if (!out.has(id)) out.set(id, []);
    out.get(id).push({ ...amount, at, fresh });
  }
  return out;
}
/* sums amounts of one unit; "some" is kept once, apart from the numbers */
function lmAddAmount(list, { q, u }) {
  const same = list.find((a) => (q === null ? a.q === null : a.q !== null && a.u === u));
  if (!same) list.push({ q, u: q === null ? "" : u });
  else if (q !== null) same.q = lmRound(same.q + q);
}
function lmNeed(lines, ing, factor, from) {
  const key = lmKey(ing?.n);
  if (!key) return;
  if (!lines.has(key)) {
    const aisle = LM_AISLES.includes(ing.aisle) ? ing.aisle : lmAisle(ing.n);
    lines.set(key, { key, n: ing.n.trim(), aisle, recipe: [], extra: [], from: [] });
  }
  const line = lines.get(key);
  const amount = lmUnit(ing.q, ing.u);
  if (amount.q !== null) amount.q = lmRound(amount.q * factor);
  lmAddAmount(from === null ? line.extra : line.recipe, amount);
  if (from && !line.from.includes(from)) line.from.push(from);
}
function lmComponentNeeds(lines, components, factor, serves, byId, from, path) {
  const grouped = new Map();
  for (const component of components || []) {
    if (!component || ((component.optional || component.required === false) && component.selected !== true)) continue;
    const id = component.recipe || component.recipeId;
    if (!id) continue;
    const portions = lmNumber(component.portions) ?? serves ?? 1;
    const entry = grouped.get(id) || { portions: 0, name: component.name || "" };
    entry.portions += portions * factor;
    if (!entry.name && component.name) entry.name = component.name;
    grouped.set(id, entry);
  }
  for (const [id, component] of grouped) {
    const recipe = byId.get(id);
    if (!recipe) {
      lmNeed(lines, { n: component.name || id, q: null, u: "" }, 1, from);
      continue;
    }
    lmRecipeNeeds(lines, recipe, component.portions, byId, [], path);
  }
}
function lmRecipeNeeds(lines, recipe, portions, byId, extra = [], path = new Set()) {
  if (!recipe) return;
  const id = recipe.id || recipe.name;
  if (path.has(id)) throw new Error(`Recipe component cycle at ${recipe.name || id}`);
  const nextPath = new Set(path);
  nextPath.add(id);
  const serves = lmNumber(recipe.serves),
    count = lmNumber(portions),
    factor = serves && count !== null ? count / serves : 1;
  for (const ing of recipe.ing || []) lmNeed(lines, ing, factor, recipe.name || "");
  lmComponentNeeds(lines, [...(recipe.components || []), ...(extra || [])], factor, serves, byId, recipe.name || "", nextPath);
}
/* what is still missing after the confirmed stock, and whether something needs a look */
function lmSubtract(need, stock) {
  const have = [];
  for (const s of stock) if (s.fresh && s.q !== null) lmAddAmount(have, s);
  const anyFresh = stock.some((s) => s.fresh);
  const buy = [];
  for (const a of need) {
    if (a.q === null) {
      if (!anyFresh) buy.push({ ...a });
      continue;
    }
    const q = lmRound(a.q - (have.find((h) => h.u === a.u)?.q || 0));
    if (q > 0) buy.push({ q, u: a.u });
  }
  const numbers = need.filter((a) => a.q !== null);
  const unused = stock.filter((s) => !s.fresh || (numbers.length && !numbers.some((a) => a.u === s.u)));
  /* stock that covers everything makes the rest irrelevant */
  const check = buy.length ? unused : [];
  return { have, buy, uncertain: check.length > 0, stock: check.map(({ q, u, at }) => ({ q, u, at })) };
}
/* what is left to buy after the bought amounts, less what cooked batches have used of them */
function lmAfterBought(buy, got, used) {
  return buy.flatMap((a) => {
    const have = got.find((h) => (a.q === null ? h.q === null : h.q !== null && h.u === a.u));
    if (!have || a.q === null) return have ? [] : [a];
    const gone = used.find((x) => x.q !== null && x.u === a.u)?.q || 0;
    const q = lmRound(a.q - Math.max(0, have.q - gone));
    return q > 0 ? [{ q, u: a.u }] : [];
  });
}
function lmItem(line, stock, week, used) {
  const ticked = !!(week.have && Object.hasOwn(week.have, line.key) && week.have[line.key]);
  const sub = lmSubtract(line.recipe, line.recipe.length ? stock.get(line.key) || [] : []);
  const need = line.recipe.map((a) => ({ ...a }));
  for (const a of line.extra) {
    lmAddAmount(need, a);
    lmAddAmount(sub.buy, a);
  }
  const mark = week.bought && Object.hasOwn(week.bought, line.key) ? week.bought[line.key] : null;
  const got = Array.isArray(mark) ? mark : [];
  const missing = got.length ? lmAfterBought(sub.buy, got, used) : sub.buy;
  const bought = mark === true || (Array.isArray(mark) && !missing.length);
  return {
    key: line.key,
    n: line.n,
    aisle: line.aisle,
    need,
    ...sub,
    buy: ticked ? [] : bought ? sub.buy : missing,
    uncertain: !ticked && sub.uncertain,
    from: line.from,
    extra: line.extra.length > 0,
    ticked,
    bought,
    got,
    used,
  };
}
/* a course is cooked with its meal: what was eaten needs nothing any more */
const lmCourseDone = (slot, course) => !!(course.done || slot.ok);
function lmShopping(week, recipes, pantry, today = Date.now()) {
  const byId = new Map(lmRecipes(recipes));
  const lines = new Map(),
    cooked = new Map();
  for (const batch of Object.values(week?.batches || {})) {
    const recipe = batch && byId.get(batch.recipe);
    const portions = lmNumber(batch?.portions);
    if ((!recipe && !batch?.components?.length) || portions === 0) continue;
    const to = batch.done ? cooked : lines;
    if (recipe) lmRecipeNeeds(to, recipe, portions, byId, batch.components || []);
    else lmComponentNeeds(to, batch.components, 1, 1, byId, batch.name || "", new Set());
  }
  for (const slot of Object.values(week?.slots || {}))
    for (const course of slot?.courses || []) {
      if (!course || ((course.optional || course.required === false) && course.selected !== true)) continue;
      const recipe = byId.get(course.recipe || course.recipeId),
        portions = lmNumber(course.portions) ?? lmNumber(recipe?.serves) ?? 1,
        to = lmCourseDone(slot, course) ? cooked : lines;
      if (recipe) lmRecipeNeeds(to, recipe, portions, byId, course.components || []);
      else lmNeed(to, { n: course.name || course.recipe || course.recipeId, q: null, u: "" }, 1, null);
    }
  for (const ing of week?.extra || []) lmNeed(lines, ing, 1, null);
  const stock = lmStock(pantry, today);
  const items = [...lines.values()].map((line) => lmItem(line, stock, week, cooked.get(line.key)?.recipe || []));
  items.sort((a, b) => a.n.localeCompare(b.n));
  return LM_AISLES.map((aisle) => ({ aisle, items: items.filter((i) => i.aisle === aisle) })).filter(
    (g) => g.items.length,
  );
}

function lmReserve(pantry, weeks, recipes) {
  const byId = new Map(lmRecipes(recipes)),
    lines = new Map();
  for (const week of lmList(weeks))
    for (const b of Object.values(week?.batches || {})) {
      const recipe = b && !b.done && byId.get(b.recipe),
        portions = lmNumber(b?.portions),
        components = b && !b.done ? b.components || [] : [];
      if ((!recipe && !components.length) || !portions) continue;
      if (recipe) lmRecipeNeeds(lines, recipe, portions, byId, components);
      else lmComponentNeeds(lines, components, 1, 1, byId, b.name || "", new Set());
    }
  for (const week of lmList(weeks))
    for (const slot of Object.values(week?.slots || {}))
      for (const course of slot?.courses || []) {
        if (!course || lmCourseDone(slot, course) || ((course.optional || course.required === false) && course.selected !== true)) continue;
        const recipe = byId.get(course.recipe || course.recipeId);
        if (recipe) lmRecipeNeeds(lines, recipe, lmNumber(course.portions) ?? lmNumber(recipe.serves) ?? 1, byId, course.components || []);
        else lmNeed(lines, { n: course.name || course.recipe || course.recipeId, q: null, u: "" }, 1, null);
      }
  if (!lines.size) return pantry;
  const items = {};
  for (const [key, item] of Object.entries(pantry?.items || {})) {
    const have = item && lmUnit(item.q, item.u),
      need = have && have.q !== null && lines.get(lmKey(item.n || key))?.recipe.find((a) => a.q !== null && a.u === have.u);
    if (!need) items[key] = item;
    else {
      const take = Math.min(need.q, have.q);
      need.q = lmRound(need.q - take);
      items[key] = { ...item, n: item.n || key, q: lmRound(have.q - take), u: have.u };
    }
  }
  return { ...pantry, items };
}

/* ---------- suggestions ---------- */
/* lower case without accents, so "Nüsse" also matches "nuss" */
const lmFold = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
/* errs on the side of excluding; very short words only at a word's start or end ("ei" is not in "Reis") */
function lmAvoided(recipe, avoid) {
  const texts = [recipe.name, ...(recipe.tags || []), ...(recipe.ing || []).map((i) => i?.n)];
  const words = texts.flatMap((t) => lmFold(t + " " + lmKey(t)).split(/[^\p{L}\p{N}]+/u));
  const hay = texts.map((t) => lmFold(t) + " | " + lmFold(lmKey(t))).join(" | ");
  return lmList(avoid).some((raw) => {
    const forms = [lmFold(raw).trim(), lmFold(lmKey(raw))].filter(Boolean);
    return forms.some((f) => (f.length > 3 ? hay.includes(f) : words.some((w) => w.startsWith(f) || w.endsWith(f))));
  });
}
function lmScore(id, recipe, opts, stock) {
  const reasons = [];
  let score = 0;
  const minutes = lmNumber(recipe.total) ?? lmNumber(recipe.active);
  const max = lmNumber(opts.maxMin);
  const fits = max === null || (minutes !== null && minutes <= max);
  if (max !== null && minutes === null) reasons.push("time unknown");
  else if (max !== null) reasons.push(fits ? minutes + " min fits" : minutes + " min, longer than " + max);
  if (!fits) score -= minutes === null ? 20 : 100;
  const tags = (recipe.tags || []).map(lmFold);
  const liked = lmList(opts.tags).filter((t) => tags.includes(lmFold(t)));
  score += 10 * liked.length;
  if (liked.length) reasons.push(liked.join(", "));
  const have = (recipe.ing || []).filter((i) => stock.get(lmKey(i?.n))?.some((s) => s.fresh)).length;
  if (have) {
    score += 4 * have;
    reasons.push("uses " + have + (have === 1 ? " ingredient" : " ingredients") + " you have");
  }
  if (recipe.fav) {
    score += 6;
    reasons.push("favourite");
  }
  if (lmList(opts.recent).includes(id)) {
    score -= 15;
    reasons.push("cooked recently");
  }
  return { id, recipe, name: recipe.name, score, fits, reasons };
}
function lmSuggest(recipes, opts = {}) {
  const stock = lmStock(opts.pantry, opts.today ?? Date.now());
  return lmRecipes(recipes)
    .filter(([, r]) => r && !lmAvoided(r, opts.avoid))
    .map(([id, r]) => lmScore(id, r, opts, stock))
    .sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
}

/* ---------- calendar and goals ---------- */
const lmWord = (list) => new RegExp("(?<!\\p{L})(?:" + list + ")(?!\\p{L})", "iu");
const LM_MEAL_WORDS = [
  ["breakfast", lmWord("breakfast|brunch|frühstück")],
  ["lunch", lmWord("lunch|mittagessen")],
  ["dinner", lmWord("dinner|supper|abendessen")],
];
const LM_MEAL_ANY = lmWord("(?:familien|weihnachts|team|firmen|geburtstags)?essen");
/* blocks for preparing food are not a covered meal */
const LM_MEAL_NOT = /(?<!\p{L})(cook|koch|shop|einkauf|prep|buy)/iu;
/* meal named by the event, or for a plain "Essen" the one its start time suggests */
function lmMealOf(name, start) {
  if (LM_MEAL_NOT.test(name)) return null;
  const hit = LM_MEAL_WORDS.find(([, re]) => re.test(name));
  if (hit) return hit[0];
  if (!LM_MEAL_ANY.test(name)) return null;
  const hour = start.getHours();
  return hour < 11 ? "breakfast" : hour < 15 ? "lunch" : "dinner";
}
function lmCovered(weekStart, events, week) {
  const from = lfYmd(weekStart);
  const to = lfAdd(from, 6);
  const out = new Map();
  for (const e of events || []) {
    if (e.kind === "allday" || e.kind === "multi" || e.s == null) continue;
    const start = new Date(e.s);
    const day = lfYmd(start.getTime());
    if (day < from || day > to) continue;
    const meal = lmMealOf(String(e.name || ""), start);
    const slot = day + "." + meal;
    if (!meal || out.has(slot) || week?.slots?.[slot]) continue;
    out.set(slot, { slot, kind: "out", eventId: e.id, name: e.name });
  }
  return [...out.values()].sort((a, b) => lmSlotOrder(a.slot, b.slot));
}
function lmCounts(weeks) {
  const list = weeks instanceof Map ? [...weeks.values()] : lmList(weeks);
  const out = new Map();
  const add = (match, ref, d) => out.set(match + " " + ref, { d, v: 1, match, ref });
  for (const [key, slot] of lmSlots(list)) {
    if (!slot.ok) continue;
    if (lmHome(slot)) add("home", key, key.slice(0, 10));
    if (slot.bal && slot.kind !== "none") add("balanced", key, key.slice(0, 10));
  }
  for (const week of list)
    for (const [id, b] of Object.entries(week?.batches || {}))
      if (b?.done && b.origin !== "stock" && (b.completedAt || b.d)) add("prep", id, b.completedAt || b.d);
  return [...out.values()].sort((a, b) => a.d.localeCompare(b.d));
}

/*LM-CORE-END*/
