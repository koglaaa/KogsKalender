/* ---- Meals view: recipe list, starter recipes, the recipe dialog and the meal preferences ---- */
const LMV_TIMES = [20, 30, 45];
let lmvQ = "",
  lmvFav = false,
  lmvMax = 0,
  lmvForm = null;
const lmvStartPick = new Set();

/* ---------- list ---------- */
function lmvFiltered(recipes) {
  const q = lmvQ.trim().toLowerCase();
  return recipes
    .filter((r) => !lmvFav || r.fav)
    .filter((r) => !lmvMax || (lmvMinutes(r) !== null && lmvMinutes(r) <= lmvMax))
    .filter(
      (r) => !q || [r.name, ...(r.tags || []), ...(r.ing || []).map((i) => i.n)].join(" ").toLowerCase().includes(q),
    )
    .sort((a, b) => !!b.fav - !!a.fav || String(a.name).localeCompare(String(b.name)));
}
function lmvRecipeRow(r) {
  const id = esc(r.id),
    min = lmvMinutes(r);
  const facts = [
    min === null ? "" : min + " min",
    r.serves ? "serves " + lfNum(r.serves) : "",
    (r.tags || []).join(", "),
  ];
  return `<li class="lmvRec" draggable="true" data-lmvdrag="r:${id}"><button type="button" class="lmvStar${r.fav ? " on" : ""}" data-lf="lmvStar" data-id="${id}" aria-pressed="${!!r.fav}" aria-label="Favourite: ${esc(r.name)}">${r.fav ? "★" : "☆"}</button><span class="lmvName" tabindex="0" role="button" data-lf="lmvEdit" data-id="${id}"><b>${esc(r.name)}</b><small>${esc(facts.filter(Boolean).join(" · "))}</small></span><button type="button" class="tb lmvMini" data-once data-lf="lmvAddCook" data-id="${id}" title="Add to cooking this week">Cook</button></li>`;
}
function lmvListHtml(recipes) {
  const list = lmvFiltered(recipes);
  return list.length
    ? `<ul>${list.map(lmvRecipeRow).join("")}</ul>`
    : `<div class="lfNone"><p>No recipe matches.</p></div>`;
}
function lmvStarterHtml() {
  const rows = LM_STARTERS.map(
    (r, i) =>
      `<label class="lmvStarter"><input type="checkbox" data-lfc="lmvPickStart" data-i="${i}" id="lmvSt${i}"${lmvStartPick.has(i) ? " checked" : ""}><span>${esc(r.name)}</span><small>${r.total} min · serves ${r.serves}</small></label>`,
  ).join("");
  return `<div class="lmvStart"><p>No recipes yet. Tick the ones you cook, or add your own.</p>${rows}</div>`;
}
function lmvRecipePanel(ctx) {
  const n = ctx.recipes.length;
  const chip = (lf, label, on, data = "") =>
    `<button type="button" class="lmvChip" data-lf="${lf}" aria-pressed="${on}"${data}>${label}</button>`;
  const filters = n
    ? `<div class="lmvFilter"><input type="search" id="lmvQ" class="lmvIn" placeholder="Search" aria-label="Search recipes" value="${esc(lmvQ)}">${chip("lmvOnlyFav", "★", lmvFav, ' aria-label="Favourites only"')}${LMV_TIMES.map((t) => chip("lmvTime", "≤ " + t, lmvMax === t, ` data-min="${t}" aria-label="At most ${t} minutes"`)).join("")}</div>`
    : "";
  return lfPanel("lmvRecP", {
    title: "Recipes",
    sub: n ? String(n) : "",
    actions: `<button type="button" class="tb" data-lf="lmvNew">+ Recipe</button>`,
    body: filters + `<div id="lmvList">${n ? lmvListHtml(ctx.recipes) : lmvStarterHtml()}</div>`,
    foot: n
      ? ""
      : `<span class="lfSp"></span><button type="button" class="tb pri" data-once data-lf="lmvStarters">Add ticked recipes</button>`,
    cls: "lfGrow lmvRecipes",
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
    const r = lfDoc("_mr_" + id);
    return r ? { ["_mr_" + id]: { fav: !r.fav } } : null;
  }, "Favourite changed");
};
LF_ACT.lmvAddCook = (b) => lmvCook(b.dataset.id, lmvRecipes().find((r) => r.id === b.dataset.id)?.serves || 2);
LF_ACT.lmvPickStart = (f) => {
  if (f.checked) lmvStartPick.add(+f.dataset.i);
  else lmvStartPick.delete(+f.dataset.i);
};
LF_ACT.lmvStarters = () => {
  const picked = [...lmvStartPick].sort((a, b) => a - b).map((i) => LM_STARTERS[i]);
  if (!picked.length) return toast("Tick at least one recipe.");
  const ids = picked.map(() => lfNewId());
  return lmvDo(
    () => Object.fromEntries(picked.map((r, i) => ["_mr_" + ids[i], structuredClone(r)])),
    `${lfCount(picked.length, "recipes")} added`,
  );
};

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
  const old = id ? lfDoc("_mr_" + id) : null;
  if (id && !old) return;
  const r = old || { serves: 2, ing: [] };
  lmvForm = { id, old, aisles: new Map((r.ing || []).filter((i) => i.aisle).map((i) => [lmKey(i.n), i.aisle])) };
  const d = lfDlg("lmvRecDlg", {
    title: old ? "Edit recipe" : "New recipe",
    body: lmvRecipeBody(r),
    foot: `${old ? '<button type="button" class="tb dng" data-lf="lmvDelete">Delete</button>' : ""}<p class="lfErr" id="lmvErr" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="lmvSave">${old ? "Save changes" : "Add recipe"}</button>`,
  });
  d.querySelector("#lmvName").focus();
}
LF_ACT.lmvNew = () => lmvRecipeDialog(null);
LF_ACT.lmvEdit = (el) => lmvRecipeDialog(el.dataset.id);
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
  const id = "_mr_" + (lmvForm.id || lfNewId());
  const r = await lmvWrite(() => ({ [id]: recipe }));
  if (!r) return;
  $("lmvRecDlg").close();
  lfDid(r, `${recipe.name} ${lmvForm.old ? "saved" : "added"}`);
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
LF_ACT.lmvPrefs = () => {
  const p = lmvPrefs();
  lfDlg("lmvPrefDlg", {
    title: "Meal preferences",
    sub: "Used by “Suggest a week”.",
    cls: "small",
    body: `<div class="lmvCol">${lfIn("lmvAvoid", "Words to avoid, separated by commas", p.avoid.join(", "))}<p class="lmvHint">This is a word filter on recipe names, ingredients and tags. It is not an allergy check: check the ingredients yourself.</p>${lfStepper("lmvMaxMin", "Longest cooking time", p.maxMin ?? "", { by: 5, unit: "min", hint: "any" })}${lfIn("lmvLike", "Preferred tags, separated by commas", p.tags.join(", "))}</div>`,
    foot: `<p class="lfErr" id="lmvPErr" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="lmvSavePrefs">Save</button>`,
  });
  $("lmvAvoid").focus();
};
LF_ACT.lmvSavePrefs = async () => {
  const typed = $("lmvMaxMin").value.trim(),
    maxMin = typed ? lfTyped(typed) : null;
  if (typed && !(maxMin > 0)) {
    $("lmvPErr").textContent = "Enter minutes, or leave it empty.";
    return $("lmvMaxMin").focus();
  }
  const year = lfYear(),
    mealPrefs = { avoid: lmvWords($("lmvAvoid").value), tags: lmvWords($("lmvLike").value), maxMin };
  const r = await lfSavePlan(year, { mealPrefs });
  if (!r) return;
  $("lmvPrefDlg").close();
  lfDid(r, "Meal preferences saved");
};
