/* ---- Meals view: recipe list, the dialog for recipes from before 3.5, and the meal preferences ----
   Recipes are written and changed in Morrow Table. One that only exists here (_mr_) can still be changed here. */
const LMV_TIMES = [20, 30, 45];
let lmvQ = "",
  lmvFav = false,
  lmvMax = 0,
  lmvForm = null;

/* ---------- list ---------- */
/* what finds a recipe beside its name */
const lmvFoundBy = (r) => [...(r.tags || []), ...(r.ing || []).map((i) => i.n)].filter(Boolean);
function lmvFiltered(recipes) {
  const q = lmvQ.trim();
  return recipes
    .filter((r) => !lmvFav || r.fav)
    .filter((r) => !lmvMax || (lmvMinutes(r) !== null && lmvMinutes(r) <= lmvMax))
    .filter((r) => !q || sxRank(q, [r.name, ...lmvFoundBy(r)].join(" ")))
    .sort(
      (a, b) =>
        (q && sxRank(q, b.name) - sxRank(q, a.name)) ||
        !!b.fav - !!a.fav ||
        String(a.name).localeCompare(String(b.name)),
    );
}
function lmvRecipeRow(r) {
  const id = esc(r.id),
    min = lmvMinutes(r);
  const facts = [
    min === null ? "" : min + " min",
    r.n?.protein != null ? `${r.n.protein} g protein` : "",
    r.serves ? "serves " + lfNum(r.serves) : "",
  ];
  /* found by an ingredient: it is named, because the row would not show why */
  const by = lmvQ.trim()
    ? sxSnippet(
        r.name,
        (r.ing || []).map((i) => i.n),
        lmvQ,
      )
    : "";
  return `<li class="lmvRec" draggable="true" data-lmvdrag="r:${id}">${mwPic(r, "s")}<button type="button" class="lmvStar${r.fav ? " on" : ""}" data-lf="lmvStar" data-id="${id}" aria-pressed="${!!r.fav}" aria-label="Favourite: ${esc(r.name)}">${r.fav ? "★" : "☆"}</button><span class="lmvName" tabindex="0" role="button" data-lf="lmvEdit" data-id="${id}"><b>${esc(r.name)}</b><small>${by ? "with " + by + " · " : ""}${esc(facts.filter(Boolean).join(" · "))}</small></span><button type="button" class="tb lmvMini" data-once data-lf="lmvAddCook" data-id="${id}" title="Add it to “Cooking this week”, without a day">Add</button></li>`;
}
/* the recipes for one meal: time that evening first, then the reasons */
function lmvFitRow({ r, fit, why, no }) {
  const id = esc(r.id),
    min = lmvMinutes(r);
  const facts = no
    ? [min === null ? "" : min + " min", no]
    : [
        fit.serve ? `eat ${lwHm(fit.serve)}` : "",
        min === null ? "time not known" : min + " min",
        r.active != null && r.active !== min ? r.active + " min of work" : "",
        r.serves ? "serves " + lfNum(r.serves) : "",
        r.n?.protein != null ? `${r.n.protein} g protein` : "",
        ...why.filter((x) => x !== "much protein").slice(0, 2),
      ];
  return `<li class="lmvRec${no ? " no" : ""}" draggable="true" data-lmvdrag="r:${id}">${mwPic(r, "s")}<span class="lmvName" tabindex="0" role="button" data-lf="lmvEdit" data-id="${id}"><b>${r.fav ? "★ " : ""}${esc(r.name)}</b><small>${esc(facts.filter(Boolean).join(" · "))}</small></span><button type="button" class="tb lmvMini" data-lf="mgForSlot" data-id="${id}" aria-label="Add ${esc(r.name)} to the plan">Add to plan</button></li>`;
}
function lmvListHtml(recipes) {
  if (mg.slot) {
    const shown = new Set(lmvFiltered(recipes).map((r) => r.id)),
      list = mgFits(mg.slot).filter((x) => shown.has(x.r.id));
    return list.length
      ? `<ul>${list.map(lmvFitRow).join("")}</ul>`
      : `<div class="lfNone"><p>${mpOccOf(mg.slot) === "breakfast" ? "No recipe has the tag “breakfast”." : "No recipe matches."}</p></div>`;
  }
  const list = lmvFiltered(recipes);
  return list.length
    ? `<ul>${list.map(lmvRecipeRow).join("")}</ul>`
    : `<div class="lfNone"><p>No recipe matches.</p></div>`;
}
const LMV_NO_RECIPES = `<div class="lfNone"><p>No recipes yet. Morrow Table has ten to start with, or you write your own there.</p><button type="button" class="tb" data-lf="wtTab" data-page="cook">Open Recipes</button></div>`;
function lmvRecipePanel(ctx) {
  const n = ctx.recipes.length;
  const chip = (lf, label, on, data = "") =>
    `<button type="button" class="lmvChip" data-lf="${lf}" aria-pressed="${on}"${data}>${label}</button>`;
  const filters = n
    ? `<div class="lmvFilter"><input type="search" id="lmvQ" class="lmvIn" placeholder="Search" aria-label="Search recipes" value="${esc(lmvQ)}">${chip("lmvOnlyFav", "★", lmvFav, ' aria-label="Favourites only"')}${LMV_TIMES.map((t) => chip("lmvTime", "≤ " + t, lmvMax === t, ` data-min="${t}" aria-label="At most ${t} minutes"`)).join("")}</div>`
    : "";
  return lfPanel("lmvRecP", {
    title: mg.slot ? lmvSlotName(mg.slot) : "Recipes",
    sub: mg.slot ? "" : n ? String(n) : "",
    actions: mg.slot
      ? `<button type="button" class="tb" data-lf="mgSlotOff">Show all recipes</button>`
      : `<button type="button" class="tb" data-lf="wtTab" data-page="cook/new">New recipe</button>`,
    body: filters + `<div id="lmvList">${n ? lmvListHtml(ctx.recipes) : LMV_NO_RECIPES}</div>`,
    cls: `${n ? "lfGrow " : ""}lmvRecipes`,
    flush: true,
  });
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "lmvQ") return;
  lmvQ = e.target.value;
  $("lmvList").innerHTML = lmvListHtml(lmvRecipes());
});
LF_ACT.lmvOnlyFav = () => {
  lmvFav = !lmvFav;
  lfDraw();
};
LF_ACT.lmvTime = (b) => {
  lmvMax = lmvMax === +b.dataset.min ? 0 : +b.dataset.min;
  lfDraw();
};
LF_ACT.lmvStar = (b) => {
  const id = b.dataset.id;
  return lmvDo(() => {
    const r = lmvRecipes().find((x) => x.id === id);
    return r ? { ["_mr_" + id]: { ...lmvKeepRecipe(id)["_mr_" + id], fav: !r.fav } } : null;
  }, "Favourite changed");
};
LF_ACT.lmvAddCook = (b) => lmvCook(b.dataset.id, lmvRecipes().find((r) => r.id === b.dataset.id)?.serves || 2);
/* ---------- recipe dialog ---------- */
/* an ingredient as the line it was typed from */
const lmvLine = (i) =>
  [i.q == null ? "" : String(Math.round(i.q * 1000) / 1000), i.u === "pcs" ? "" : i.u, i.n].filter(Boolean).join(" ");
/* the typed lines with their aisle: the one chosen here, else the usual one */
function lmvIngredients(text) {
  return text
    .split("\n")
    .map(lmParseIng)
    .filter(Boolean)
    .map((i) => ({ ...i, aisle: lmvForm.aisles.get(lmKey(i.n)) || lmAisle(i.n) }));
}
function lmvPreviewHtml(text) {
  const rows = lmvIngredients(text)
    .map((i) => {
      const unit = i.u && i.u !== "pcs" ? i.u : "";
      return `<tr><td>${esc(i.n)}</td><td>${i.q == null ? "some" : esc(lmQty({ q: i.q }))}</td><td>${esc(unit)}</td><td><select data-lfc="lmvAisle" data-key="${esc(lmKey(i.n))}" aria-label="Aisle of ${esc(i.n)}">${lfOptions(
        LM_AISLES.map((a) => [a, a]),
        i.aisle,
      )}</select></td></tr>`;
    })
    .join("");
  return rows
    ? `<table class="lmvPre"><thead><tr><th>Ingredient</th><th>Amount</th><th>Unit</th><th>Aisle</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="lmvHint">Each line becomes one entry here, for example “200 g rice”.</p>`;
}
function lmvRecipeBody(r) {
  const tags = (r.tags || []).join(", ");
  const num = (id, label, v, by, unit) => lfStepper(id, label, v ?? "", { by, unit });
  return `<div class="lmvForm"><div class="lmvCol">${lfIn("lmvName", "Name", r.name, 'maxlength="80"')}<div class="lmvThree">${num("lmvServes", "Serves", r.serves, 1)}${num("lmvActive", "Active", r.active, 5, "min")}${num("lmvTotal", "Total", r.total, 5, "min")}</div>${lfIn("lmvTags", "Tags, separated by commas", tags, 'placeholder="vegetarian, quick"')}<label>Ingredients, one per line<textarea id="lmvIng" rows="8" placeholder="200 g rice">${esc((r.ing || []).map(lmvLine).join("\n"))}</textarea></label><div id="lmvPre">${lmvPreviewHtml((r.ing || []).map(lmvLine).join("\n"))}</div></div><div class="lmvCol"><label>Steps<textarea id="lmvSteps" rows="10">${esc(r.steps || "")}</textarea></label>${lfIn("lmvNote", "Note", r.note)}${num("lmvKeeps", "Keeps n days in the fridge (your own experience)", r.keeps, 1, "days")}<label class="lfChk"><input type="checkbox" id="lmvFavF"${r.fav ? " checked" : ""}>Favourite</label></div></div>`;
}
function lmvRecipeDialog(id) {
  const r = lfDoc("_mr_" + id);
  if (!r) return;
  lmvForm = { id, old: r, aisles: new Map((r.ing || []).filter((i) => i.aisle).map((i) => [lmKey(i.n), i.aisle])) };
  const d = lfDlg("lmvRecDlg", {
    title: "Edit recipe",
    sub: wfLink.recipes ? "Kept in Meal planning only. It is not in Morrow Table." : "",
    body: lmvRecipeBody(r),
    foot: `<button type="button" class="tb dng" data-lf="lmvDelete">Delete recipe</button><p class="lfErr" id="lmvErr" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="lmvSave">Save changes</button>`,
  });
  d.querySelector("#lmvName").focus();
}
/* a recipe of Morrow Table opens there */
LF_ACT.lmvEdit = (el) => {
  /* from the list beside the week it opens there first, with the meals it can be planned for */
  if (!mwOpen() || !el.closest("#lmvRecP") || mg.slot) return lmvOpenRecipe(el.dataset.id);
  mg.rec = el.dataset.id;
  mg.recN = 0;
  mg.sel = "";
  lfDraw();
};
LF_ACT.lmvAisle = (s) => lmvForm.aisles.set(s.dataset.key, s.value);
document.addEventListener("input", (e) => {
  if (e.target.id === "lmvIng") $("lmvPre").innerHTML = lmvPreviewHtml(e.target.value);
});
/* the recipe in the dialog, or [field, message] */
function lmvReadRecipe() {
  const num = (id) => ($(id).value.trim() ? lfTyped($(id).value) : null);
  const r = {
    name: $("lmvName").value.trim(),
    serves: num("lmvServes"),
    active: num("lmvActive"),
    total: num("lmvTotal"),
    keeps: num("lmvKeeps"),
    tags: $("lmvTags")
      .value.split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    ing: lmvIngredients($("lmvIng").value),
    steps: $("lmvSteps").value.trim(),
    note: $("lmvNote").value.trim(),
    fav: $("lmvFavF").checked,
  };
  if (!r.name) return { bad: ["lmvName", "Give the recipe a name."] };
  const wrong = [
    ["lmvServes", r.serves],
    ["lmvActive", r.active],
    ["lmvTotal", r.total],
    ["lmvKeeps", r.keeps],
  ].find(([, v]) => Number.isNaN(v) || v < 0);
  if (wrong) return { bad: [wrong[0], "Enter a number here."] };
  if (!(r.serves > 0)) return { bad: ["lmvServes", "Enter how many it serves."] };
  return { recipe: r };
}
LF_ACT.lmvSave = async () => {
  const { recipe, bad } = lmvReadRecipe();
  $("lmvErr").textContent = bad ? bad[1] : "";
  if (bad) return $(bad[0]).focus();
  const id = "_mr_" + lmvForm.id;
  const r = await lmvWrite(() => ({ [id]: recipe }));
  if (!r) return;
  $("lmvRecDlg").close();
  lfDid(r, `${recipe.name} saved`);
};
LF_ACT.lmvDelete = async () => {
  const { id, old } = lmvForm;
  const yes = await lfAsk({
    title: "Delete recipe",
    text: `Delete “${old.name}”? Planned meals keep its name, but it drops off the shopping list.`,
    yes: "Delete",
    danger: true,
  });
  if (!yes) return;
  $("lmvRecDlg").close();
  await lmvDo(() => ({ ["_mr_" + id]: null }), `${old.name} deleted`);
};

/* ---------- preferences ---------- */
const lmvWords = (text) =>
  text
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
/* asked once here; a week can differ in its own plan. Fields: [key, label, step, unit] */
const LMV_PREF = {
  ways: [
    ["way", "Way home", 5, "min"],
    ["shop", "Shopping on the way", 5, "min"],
    ["gymWay", "Way to training", 5, "min"],
    ["gymGap", "Between dinner and leaving for training", 15, "min"],
    ["shower", "Shower and changing", 5, "min"],
  ],
  meal: [
    ["eat", "Eating dinner", 5, "min"],
    ["clean", "Cleaning up", 5, "min"],
    ["reheat", "Warming up", 5, "min"],
    ["quick", "After the usual time, only dishes up to", 5, "min"],
  ],
  plan: [
    ["people", "People", 1, ""],
    ["repeat", "Same dinner in a week, at most", 1, "×"],
  ],
};
function lmvLearnedHtml(p) {
  const { strat, days } = mpLearn(p.log),
    shop = mpShopDay(wsDoc("_wn")?.bought);
  const facts = [
    strat
      ? `You ${{ prep: "cook ahead", extra: "cook a little extra", fresh: "cook fresh" }[strat.v]} (${strat.n} of the last ${strat.of} weeks).`
      : "",
    days ? `You plan ${mgList(days.v.map((x) => LF_WEEKDAYS[x]))} (${days.n} of ${days.of}).` : "",
    p.log.length
      ? `Dishes you kept are suggested earlier, dishes you took out later. ${lfCount(p.log.length, "weeks")} so far.`
      : "Nothing yet. It starts with the first plan you save.",
    shop ? `You usually shop on ${NW_DAY_NAMES[shop.v]}, from ${shop.of} receipts and purchases.` : "",
  ].filter(Boolean);
  return `<ul class="mgLearn">${facts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${p.log.length ? '<button type="button" class="tb" data-once data-lf="lmvForget">Forget what was learned</button>' : ""}`;
}
LF_ACT.lmvPrefs = () => {
  const p = mgPrefs();
  const num = ([key, label, by, unit]) => lfStepper("lmvP_" + key, label, p[key], { by, unit }),
    chk = (id, label, on) =>
      `<label class="lfChk"><input type="checkbox" id="lmvP_${id}"${on ? " checked" : ""}>${label}</label>`,
    time = (key, label, from, to) =>
      `<label>${label}<select class="lfSel" id="lmvP_${key}">${lfOptions(
        mgTimeOpts(from, to, 30).map((t) => [String(lfMinOfDay(t, 0) / 60), t]),
        String(p[key]),
      )}</select></label>`,
    part = (title, body) => `<fieldset class="mgSet"><legend>${title}</legend>${body}</fieldset>`;
  const breakfasts = mpPool(mgRecipes(p), p, "breakfast").ok;
  lfDlg("lmvPrefDlg", {
    title: "Meal preferences",
    sub: "Used by “Plan my meals”. A single week can differ.",
    body: `<div class="mgSets">${part(
      "Dinner",
      `<div class="lmvThree">${time("from", "Usually from", 16, 21)}${time("to", "to", 17, 22)}${time("hard", "Never after", 18, 23)}</div><div class="mgTwo">${LMV_PREF.meal.map(num).join("")}</div>`,
    )}${part("Ways and training", `<div class="mgTwo">${LMV_PREF.ways.map(num).join("")}</div>`)}${part(
      "Every week",
      `<span class="mgLbl">Days that are usually planned</span><div class="mgWds">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<label class="lfChk"><input type="checkbox" data-pday="${x}"${p.days.includes(x) ? " checked" : ""}>${LF_WEEKDAYS[x]}</label>`).join("")}</div><div class="mgTwo">${LMV_PREF.plan.map(num).join("")}</div><label>Usual breakfast<select class="lfSel" id="lmvP_breakfast">${lfOptions([["", "none"], ...breakfasts.map((r) => [r.id, r.name])], p.breakfast)}</select></label><p class="lmvHint">What it needs should always be at home. Missing things are offered for the shopping list.</p>`,
    )}${part(
      "Recipes",
      `${lfIn("lmvAvoid", "Words to avoid, separated by commas", p.avoid.join(", "))}<p class="lmvHint">This looks for words in names, ingredients and tags. It is not an allergy check.</p>${lfIn("lmvLike", "Tags you like, separated by commas", p.tags.join(", "))}<div class="mgTwo">${lfStepper("lmvMaxMin", "Longest cooking time", p.maxMin ?? "", { by: 5, unit: "min", hint: "any" })}${lfStepper("lmvP_maxActive", "Most work per dish", p.maxActive ?? "", { by: 5, unit: "min", hint: "any" })}</div><div class="mgWds">${chk("oven", "I have an oven", p.oven)}${chk("freezer", "I have a freezer", p.freezer)}${chk("protein", "High protein, fewer calories first", p.protein)}</div><button type="button" class="tb" data-lf="mgKeeps">How long do dishes keep?</button>`,
    )}${part(
      "What Morrow learned",
      `${lmvLearnedHtml(p)}<div class="mgWds">${chk("learn", "Learn from the plans I save", p.learn)}${chk("learnShop", "Learn my shopping day from receipts", p.learnShop)}${chk("remind", "Remind me on Thursday when next week looks busy", p.remind)}</div>`,
    )}</div>`,
    foot: `<p class="lfErr" id="lmvPErr" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="lmvSavePrefs">Save</button>`,
    cls: "mgPrefs",
  });
  $("lmvP_from").focus();
};
LF_ACT.lmvForget = async () => {
  const r = await mgPrefSave({ log: [] });
  if (!r) return;
  $("lmvPrefDlg").querySelector(".mgLearn").outerHTML = "<p>Forgotten.</p>";
  lfDid(r, "What was learned is forgotten");
};
/* the numbers of the dialog, or [field, message] */
function lmvReadPrefs() {
  const out = {};
  for (const [key, , , unit] of Object.values(LMV_PREF).flat()) {
    const v = lfTyped($("lmvP_" + key).value);
    if (!(v >= (unit === "min" ? 0 : 1)) || v > 600) return { bad: ["lmvP_" + key, "Enter a number here."] };
    out[key] = v;
  }
  for (const id of ["lmvMaxMin", "lmvP_maxActive"])
    if ($(id).value.trim() && !(lfTyped($(id).value) > 0)) return { bad: [id, "Enter minutes, or leave it empty."] };
  for (const key of ["from", "to", "hard"]) out[key] = +$("lmvP_" + key).value;
  if (out.from >= out.to) return { bad: ["lmvP_to", "The usual time ends before it starts."] };
  if (out.hard < out.to) return { bad: ["lmvP_hard", "This is before the end of the usual time."] };
  for (const key of ["oven", "freezer", "protein", "learn", "learnShop", "remind"]) out[key] = $("lmvP_" + key).checked;
  out.days = [...$("lmvPrefDlg").querySelectorAll("[data-pday]:checked")].map((x) => +x.dataset.pday);
  out.breakfast = $("lmvP_breakfast").value;
  out.maxActive = $("lmvP_maxActive").value.trim() ? lfTyped($("lmvP_maxActive").value) : null;
  return { prefs: out };
}
LF_ACT.lmvSavePrefs = async () => {
  const { prefs, bad } = lmvReadPrefs();
  $("lmvPErr").textContent = bad ? bad[1] : "";
  if (bad) return $(bad[0]).focus();
  const typed = $("lmvMaxMin").value.trim(),
    mealPrefs = {
      avoid: lmvWords($("lmvAvoid").value),
      tags: lmvWords($("lmvLike").value),
      maxMin: typed ? lfTyped(typed) : null,
    };
  const a = await lfSavePlan(lfYear(), { mealPrefs }),
    b = a && (await mgPrefSave(prefs));
  if (!b) return a?.undo();
  $("lmvPrefDlg").close();
  mg.res = null;
  if (mgOn() && mg.d.way !== "self") mgReplan();
  lfDid({ undo: async () => (await b.undo()) && a.undo() }, "Meal preferences saved");
};
