/* ---- Meals view: what a slot can hold (popover, drag and drop) and "Suggest a week" ---- */
let lmvDrag = null,
  lmvPlan = [];

/* ---------- changes to slots ---------- */
const lmvSlotName = (key) => `${LMV_MEAL_NAMES[key.slice(11)]} ${lfDayText(key.slice(0, 10))}`;
function lmvSetSlot(key, slot, text) {
  return lmvDo(
    () =>
      lmvChange(lmvWeekId(key.slice(0, 10)), (w) => {
        if (slot) w.slots[key] = slot;
        else if (w.slots[key]) delete w.slots[key];
        else return null;
        return ["slots"];
      }),
    text,
  );
}
/* eaten / balanced of one slot */
const lmvFlag = (key, field) =>
  lmvDo(
    () =>
      lmvChange(lmvWeekId(key.slice(0, 10)), (w) => {
        const slot = w.slots[key];
        if (!slot) return null;
        const next = { ...slot };
        if (next[field]) delete next[field];
        else next[field] = true;
        w.slots[key] = next;
        return ["slots"];
      }),
    `${lmvSlotName(key)} changed`,
  );
/* why a batch cannot go into a slot, or "" */
function lmvRefusal(b, key) {
  if (!b) return "That batch is gone.";
  if (b.slots.includes(key)) return "";
  if (b.d && key.slice(0, 10) < b.d) return `${b.name} is cooked on ${lfDayText(b.d)}, after this meal.`;
  return b.left ? "" : `No portion of ${b.name} is left.`;
}
/* a portion of a batch into a slot; a batch without a day is cooked on that day */
function lmvAssign(batchId, key) {
  const b = lmvBatches().get(batchId),
    why = lmvRefusal(b, key);
  if (why) return toast(why);
  if (b.slots.includes(key)) return;
  const day = key.slice(0, 10),
    id = lmvWeekId(day);
  return lmvDo(
    () => {
      const now = lmvBatches().get(batchId);
      if (!now || lmvRefusal(now, key)) return null;
      return lmvChange(id, (w) => {
        const own = w.batches[batchId],
          cookDay = now.d || (own ? day : null);
        if (own && !own.d) w.batches[batchId] = { ...own, d: day };
        const first = cookDay === day && !now.slots.some((k) => k.startsWith(day) && w.slots[k]?.kind === "cook");
        w.slots[key] = { kind: first ? "cook" : "left", batch: batchId };
        return own && !own.d ? ["slots", "batches"] : ["slots"];
      });
    },
    `${lmvSlotName(key)}: ${b.name}`,
  );
}
/* a new batch of a recipe; with a slot it is cooked for that meal */
function lmvCook(recipeId, portions, key) {
  const r = lmvRecipes().find((x) => x.id === recipeId);
  if (!r) return;
  const batchId = lfNewId(),
    day = key ? key.slice(0, 10) : null,
    id = lmvWeekId(day || lmvMonday());
  return lmvDo(
    () => ({
      ...lmvKeepRecipe(recipeId),
      ...lmvChange(id, (w) => {
        w.batches[batchId] = { recipe: recipeId, name: r.name, portions, d: day };
        if (!key) return ["batches"];
        w.slots[key] = { kind: "cook", batch: batchId };
        return ["slots", "batches"];
      }),
    }),
    key ? `${lmvSlotName(key)}: ${r.name}` : `${r.name} added to cooking this week`,
  );
}

/* ---------- popover ---------- */
/* portions of earlier cooking that a slot could use: cooked before it, at most 10 days */
function lmvFreeFor(key) {
  const day = key.slice(0, 10);
  return [...lmvBatches().values()]
    .filter((b) => b.left && !b.slots.includes(key) && (!b.d || (b.d <= day && lfDiff(b.d, day) <= 10)))
    .sort((a, b) => String(a.d || "9").localeCompare(String(b.d || "9")));
}
function lmvWhen(b, day) {
  if (!b.d) return "no cooking day yet";
  const keeps = lmNumber(lmvRecipes().find((r) => r.id === b.recipe)?.keeps),
    past = keeps !== null && day > lfAdd(b.d, keeps);
  return `cooked ${lfDayText(b.d)}${past ? ` · after the ${keeps} days you set` : ""}`;
}
function lmvFillHtml(key) {
  const day = key.slice(0, 10),
    free = lmvFreeFor(key),
    recipes = lmvRecipes().sort((a, b) => !!b.fav - !!a.fav || String(a.name).localeCompare(String(b.name)));
  const left = free.length
    ? `<div class="lmvSec">Leftovers and open portions</div><div class="lmvOpts">${free
        .map(
          (b) =>
            `<button type="button" class="lmvOpt" data-lf="lmvTake" data-slot="${esc(key)}" data-batch="${esc(b.id)}"><b>${esc(b.name)}</b><small>${lfCount(b.left, "portions")} free · ${esc(lmvWhen(b, day))}</small></button>`,
        )
        .join("")}</div>`
    : "";
  const cook = recipes.length
    ? `<div class="lmvSec">Cook a recipe</div><select id="lmvRec" data-lfc="lmvServes" aria-label="Recipe">${lfOptions(
        recipes.map((r) => [r.id, r.name]),
        recipes[0].id,
      )}</select><div class="lmvCookRow">${lfStepper("lmvPort", "Portions", recipes[0].serves || 2)}<button type="button" class="tb pri" data-once data-enter data-lf="lmvCookHere" data-slot="${esc(key)}">Cook</button></div>`
    : `<p class="lfQuiet">No recipes yet. Add one in the list on the right.</p>`;
  const other = Object.entries(LMV_KINDS)
    .map(
      ([k, t]) =>
        `<button type="button" class="tb" data-once data-lf="lmvKind" data-slot="${esc(key)}" data-kind="${k}">${t}</button>`,
    )
    .join("");
  return `<h4>${esc(lmvSlotName(key))}</h4>${left}${cook}<div class="lmvSec">Something else</div><div class="lmvKinds">${other}</div>`;
}
function lmvFullHtml(key) {
  const slot = lmvWeek(lmvWeekId(key.slice(0, 10))).slots[key];
  if (!slot) return lmvFillHtml(key);
  const t = lmvSlotText(key, slot, lmvBatches()),
    later = key.slice(0, 10) > lfToday(),
    k = esc(key);
  const chip = (field, label, off) =>
    `<button type="button" class="tb${slot[field] ? " on" : ""}" data-once data-lf="lmvMark" data-slot="${k}" data-field="${field}" aria-pressed="${!!slot[field]}"${off ? " disabled" : ""}>${label}</button>`;
  const marks =
    slot.kind === "none"
      ? ""
      : `<div class="lmvKinds">${chip("ok", "Eaten ✓", later && !slot.ok)}${chip("bal", "Balanced ✓")}</div><p class="lmvHint">${
          later ? "Eaten can be ticked on the day. " : ""
        }Balanced means what you call balanced; it counts once the meal is eaten.</p>`;
  return `<h4>${esc(t.name)}</h4><p class="lmvHint">${esc(lmvSlotName(key))}${t.kind ? " · " + esc(t.kind) : ""}</p>${marks}<div class="lfPopA"><button type="button" class="tb" data-lf="lmvSwap" data-slot="${k}">Change</button><button type="button" class="tb dng" data-once data-lf="lmvClear" data-slot="${k}">Clear</button></div>`;
}
LF_ACT.lmvSlot = (cell) => {
  const key = cell.dataset.slot,
    full = lmvWeek(lmvWeekId(key.slice(0, 10))).slots[key];
  lfPop(cell, full ? lmvFullHtml(key) : lmvFillHtml(key), lmvSlotName(key));
};
LF_ACT.lmvServes = (select) => {
  const r = lmvRecipes().find((x) => x.id === select.value);
  $("lmvPort").value = r?.serves || 2;
};
LF_ACT.lmvCookHere = async (b) => {
  const n = lfTyped($("lmvPort").value),
    id = $("lmvRec").value;
  if (!(n > 0)) return $("lmvPort").focus();
  lfPopClose();
  await lmvCook(id, n, b.dataset.slot);
};
LF_ACT.lmvTake = async (b) => {
  const { batch, slot } = b.dataset;
  lfPopClose();
  await lmvAssign(batch, slot);
};
LF_ACT.lmvKind = async (b) => {
  const { kind, slot } = b.dataset;
  lfPopClose();
  await lmvSetSlot(slot, { kind }, `${lmvSlotName(slot)}: ${LMV_KINDS[kind]}`);
};
LF_ACT.lmvSwap = (b) => {
  const pop = $("lfPop");
  pop.innerHTML = lmvFillHtml(b.dataset.slot);
  pop.querySelector("button,select")?.focus();
};
LF_ACT.lmvClear = async (b) => {
  const key = b.dataset.slot,
    slot = lmvWeek(lmvWeekId(key.slice(0, 10))).slots[key],
    batch = lmvBatches().get(slot?.batch);
  lfPopClose();
  await lmvSetSlot(
    key,
    null,
    `${lmvSlotName(key)} cleared${batch ? `. 1 portion of ${batch.name} is free again` : ""}`,
  );
};
/* the popover stays open and shows the new state */
LF_ACT.lmvMark = async (b) => {
  const { slot, field } = b.dataset;
  await lmvFlag(slot, field);
  if ($("lfPop")?.contains(b)) $("lfPop").innerHTML = lmvFullHtml(slot);
};
LF_ACT.lmvOut = async (b) => {
  const key = b.dataset.slot,
    c = lmvProposals(lmvMonday()).get(key);
  if (c) await lmvSetSlot(key, { kind: "out", note: c.name }, `${lmvSlotName(key)}: eating out`);
};
LF_ACT.lmvAte = (b) => {
  const day = b.dataset.d;
  return lmvDo(
    () =>
      lmvChange(lmvWeekId(day), (w) => {
        const keys = LM_MEALS.map((m) => day + "." + m).filter((k) => lmvUnconfirmed(w.slots[k]));
        for (const k of keys) w.slots[k] = { ...w.slots[k], ok: true };
        return keys.length ? ["slots"] : null;
      }),
    `${lfDayText(day)}: eaten as planned`,
  );
};

/* ---------- drag a batch or a recipe onto a slot ---------- */
document.addEventListener("dragstart", (e) => {
  const el = e.target.closest?.("#life [data-lmvdrag]");
  if (!el) return;
  lmvDrag = el.dataset.lmvdrag;
  e.dataTransfer.setData("text/plain", "");
  e.dataTransfer.effectAllowed = "copy";
  lfPopClose();
});
document.addEventListener("dragend", () => {
  lmvDrag = null;
  for (const x of document.querySelectorAll(".lmvOver")) x.classList.remove("lmvOver");
});
document.addEventListener("dragover", (e) => {
  const cell = lmvDrag && e.target.closest?.("[data-lmvdrop]");
  for (const x of document.querySelectorAll(".lmvOver")) if (x !== cell) x.classList.remove("lmvOver");
  if (!cell) return;
  e.preventDefault();
  cell.classList.add("lmvOver");
});
document.addEventListener("drop", (e) => {
  const cell = lmvDrag && e.target.closest?.("[data-lmvdrop]");
  if (!cell) return;
  e.preventDefault();
  const [kind, id] = [lmvDrag.slice(0, 1), lmvDrag.slice(2)];
  lmvDrag = null;
  cell.classList.remove("lmvOver");
  const key = cell.dataset.lmvdrop;
  if (kind === "b") lmvAssign(id, key);
  else lmvCook(id, lmvRecipes().find((r) => r.id === id)?.serves || 2, key);
});

/* ---------- suggest a week ---------- */
/* recipes cooked in the two weeks before the shown one, or already in it */
function lmvRecent(mon) {
  return [-14, -7, 0].flatMap((n) =>
    Object.values(lmvWeek(lmvWeekId(lfAdd(mon, n))).batches)
      .filter(Boolean)
      .map((b) => b.recipe),
  );
}
/* up to 3 recipes over the open lunches and dinners (never one tagged as breakfast): cooked for a dinner, the other portions for the meals after it */
function lmvProposeWeek(mon) {
  const prefs = lmvPrefs(),
    free = lmvOpenSlots(mon),
    recent = lmvRecent(mon),
    ranked = lmSuggest(lmvRecipes(), { ...prefs, recent, pantry: lmvPantry() }).filter(
      (s) => !(s.recipe.tags || []).some((t) => /^(breakfast|frühstück)$/i.test(t)),
    ),
    want = Math.min(3, Math.ceil(free.length / 3)),
    out = [];
  for (const s of ranked) {
    if (out.length >= want || !free.length) break;
    const spread = lfAdd(free[0].slice(0, 10), out.length ? 1 : 0),
      cook =
        free.find((k) => k.endsWith("dinner") && k.slice(0, 10) >= spread) ||
        free.find((k) => k.endsWith("dinner")) ||
        free[0],
      portions = lmNumber(s.recipe.serves) || 2;
    /* leftovers only as long as the recipe keeps, when the user has set that */
    const keeps = lmNumber(s.recipe.keeps),
      last = keeps === null ? "9" : lfAdd(cook.slice(0, 10), keeps);
    const rest = free
      .filter((k) => k.slice(0, 10) > cook.slice(0, 10) && k.slice(0, 10) <= last)
      .slice(0, Math.max(0, Math.floor(portions) - 1));
    const slots = [cook, ...rest];
    for (const k of slots) free.splice(free.indexOf(k), 1);
    const min = lmvMinutes(s.recipe),
      reasons = s.reasons.length ? s.reasons : min === null ? [] : [min + " min"];
    out.push({ recipe: s.id, name: s.name, reasons, portions, slots });
  }
  return out;
}
LF_ACT.lmvSuggest = () => {
  const mon = lmvMonday();
  lmvPlan = lmvProposeWeek(mon);
  const why = lmvRecipes().length
    ? lfAdd(mon, 6) < lfToday()
      ? "This week is over."
      : lmvOpenSlots(mon).length
        ? "No recipe passes your preferences."
        : "Every lunch and dinner from today on is filled."
    : "Add recipes in Morrow Table first.";
  const rows = lmvPlan
    .map(
      (p, i) =>
        `<label class="lmvProp"><input type="checkbox" data-lmvpick="${i}" checked><span><b>${esc(p.name)}</b><small>${esc(p.reasons.join(" · "))}</small><small>${lfCount(p.portions, "portions")}: ${esc(p.slots.map(lmvSlotName).join(", "))}</small></span></label>`,
    )
    .join("");
  lfDlg("lmvSugDlg", {
    title: "Suggest a week",
    sub: "A preview. Nothing is saved until you add it.",
    cls: "small",
    body: rows || `<p class="lfAskT">${why}</p>`,
    foot: `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Cancel</button>${rows ? '<button type="button" class="tb pri" data-once data-lf="lmvAccept">Add to week</button>' : ""}`,
  });
};
/* only into slots that are still empty */
LF_ACT.lmvAccept = async () => {
  const d = $("lmvSugDlg"),
    picked = [...d.querySelectorAll("[data-lmvpick]:checked")].map((x) => lmvPlan[+x.dataset.lmvpick]),
    mon = lmvMonday(),
    ids = picked.map(() => lfNewId());
  d.close();
  if (!picked.length) return;
  await lmvDo(
    () => ({
      ...Object.assign({}, ...picked.map((p) => lmvKeepRecipe(p.recipe))),
      ...lmvChange(lmvWeekId(mon), (w) => {
        picked.forEach((p, i) => {
          const slots = p.slots.filter((k) => !w.slots[k]);
          if (!slots.length) return;
          w.batches[ids[i]] = { recipe: p.recipe, name: p.name, portions: p.portions, d: slots[0].slice(0, 10) };
          slots.forEach((k, n) => (w.slots[k] = { kind: n ? "left" : "cook", batch: ids[i] }));
        });
        return ["slots", "batches"];
      }),
    }),
    `${lfCount(picked.length, "recipes")} added to the week`,
  );
};
