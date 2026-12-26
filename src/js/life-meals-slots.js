/* ---- Meals view: what a slot can hold (popover, drag and drop) ---- */
let lmvDrag = null;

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
/* how long the recipe says it keeps; null = not known, then nothing is refused but it is said */
const lmvKeeps = (b) => (b.frozen ? null : lmNumber(lmvRecipes().find((r) => r.id === b.recipe)?.keeps));
const lmvPast = (b, day) => !!b.d && lmvKeeps(b) !== null && day > lfAdd(b.d, lmvKeeps(b));
function lmvRefusal(b, key) {
  if (!b) return "That batch is gone.";
  if (b.slots.includes(key)) return "";
  if (b.d && key.slice(0, 10) < b.d) return `${b.name} is cooked on ${lfDayText(b.d)}, after this meal.`;
  if (lmvPast(b, key.slice(0, 10)))
    return `${b.name} keeps ${lfCount(lmvKeeps(b), "days")} as you set, so not until ${lfDayText(key.slice(0, 10))}.`;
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
    .filter(
      (b) => b.left && !b.slots.includes(key) && (!b.d || (b.d <= day && lfDiff(b.d, day) <= 10 && !lmvPast(b, day))),
    )
    .sort((a, b) => String(a.d || "9").localeCompare(String(b.d || "9")));
}
function lmvWhen(b, day) {
  if (!b.d) return "no cooking day yet";
  /* planned and done are different things: a day that has passed cooks nothing by itself */
  const said = b.done
    ? `cooked ${lfDayText(b.d)}`
    : b.d >= lfToday()
      ? `to cook ${lfDayText(b.d)}`
      : `planned ${lfDayText(b.d)}, not marked cooked`;
  return `${said}${b.d !== day && !b.frozen && lmvKeeps(b) === null ? " · storage time not given" : ""}`;
}
function lmvFillHtml(key) {
  const day = key.slice(0, 10),
    free = lmvFreeFor(key),
    recipes = lmvDishList().sort((a, b) => !!b.fav - !!a.fav || String(a.name).localeCompare(String(b.name)));
  const left = free.length
    ? `<div class="lmvSec">Portions still free</div><div class="lmvOpts">${free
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
    : `<p class="lfQuiet">No recipes yet. Add one under Recipes on the right.</p>`;
  const other = Object.entries(LMV_KINDS)
    .map(
      ([k, t]) =>
        `<button type="button" class="tb" data-once data-lf="lmvKind" data-slot="${esc(key)}" data-kind="${k}">${t}</button>`,
    )
    .join("");
  return `<h4>${esc(lmvSlotName(key))}</h4>${left}${cook}<div class="lmvSec">Something else</div><div class="lmvKinds">${other}</div>`;
}
/* cooking and the diary are in Morrow Table; ticking "Eaten" here logs nothing there */
function lmvNowHtml(key, slot) {
  const b = lmvBatches().get(slot.batch);
  if (!b || Math.abs(lfDiff(lfToday(), key.slice(0, 10))) > 1) return "";
  const cook = b.done ? "" : mgCookLink(b.recipe),
    log =
      key.slice(0, 10) <= lfToday()
        ? '<button type="button" class="tb lmvMini" data-lf="wtTab" data-page="today">Log it in the diary</button>'
        : "";
  return cook || log ? `<div class="lmvKinds">${cook}${log}</div>` : "";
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
  return `<h4>${esc(t.name)}</h4><p class="lmvHint">${esc(lmvSlotName(key))}${t.kind ? " · " + esc(t.kind) : ""}</p>${marks}${lmvNowHtml(key, slot)}<div class="lfPopA"><button type="button" class="tb" data-lf="lmvSwap" data-slot="${k}">Change</button><button type="button" class="tb dng" data-once data-lf="lmvClear" data-slot="${k}">Clear</button></div>`;
}
LF_ACT.lmvSlot = (cell) => {
  const key = cell.dataset.slot,
    full = lmvWeek(lmvWeekId(key.slice(0, 10))).slots[key];
  /* while a plan is open, an empty meal asks for its recipe on the right */
  if (!full && mgOn() && mg.tab === "guide" && key.slice(0, 10) >= lfToday()) return mgPickSlot(key);
  /* where the panel is open it shows the meal; otherwise a small window beside it */
  if (mwOpen()) return mwSelect(key);
  return lfPop(cell, full ? lmvFullHtml(key) : lmvFillHtml(key), lmvSlotName(key));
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
  mg.swap = false;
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
  if (field === "ok" && lmvWeek(lmvWeekId(slot.slice(0, 10))).slots[slot]?.log)
    return toast("This meal is logged in Morrow Table. Delete the entry there to undo it.");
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
  /* some browsers start no drag without data */
  e.dataTransfer.setData("text/plain", el.innerText.split("\n")[0] || "meal");
  e.dataTransfer.effectAllowed = "copyMove";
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
  e.dataTransfer.dropEffect = lmvDrag[0] === "r" || lmvDrag[0] === "b" || (lmvDrag[0] === "m" && (e.ctrlKey || e.metaKey)) ? "copy" : "move";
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
  if (kind === "s") mgSesDrop(id, mpDayOf(key));
  else if (kind === "w") mwMove(id, key);
  /* with Ctrl the meal stays and comes a second time */
  else if (kind === "m") id !== key && (e.ctrlKey || e.metaKey ? mgCopy(id, key) : mgMove(id, key));
  else if (kind === "b" && mgOn() && !msSaved(key)) mgDropPortion(id, key);
  else if (kind === "b") lmvAssign(id, key);
  else if (mgOn()) mgDropRecipe(id, key);
  else if (msSaved(key)) toast(`${lmvSlotName(key)} is planned already. Remove that meal first.`);
  else lmvCook(id, lmvRecipes().find((r) => r.id === id)?.serves || 2, key);
});

/* while a plan is made everything goes into the draft; what is saved is only changed by itself */
function mgDropNo(key) {
  if (mpDayOf(key) < lfToday()) return "That day has passed.";
  return msSaved(key) && !mg.d.replace.includes(key) ? `${lmvSlotName(key)} is saved already. Remove that meal first.` : "";
}
function mgDropRecipe(id, key) {
  const no = mgDropNo(key),
    r = mgRecipes().find((x) => x.id === id);
  if (no) return toast(no);
  mg.slot = "";
  mgDo((d) => mgPut(d, key, r));
}
function mgDropPortion(id, key) {
  const no = mgDropNo(key);
  if (no) return toast(no);
  if (!mgReadyLeft().some((p) => p.id === id)) return toast("No portion of it is free, or nobody said how long it keeps.");
  mgDo((d) => mrdPut(d, id, key));
}

/* ---------- what was cooked lately ---------- */
/* recipes cooked in the two weeks before the shown one, or already in it */
function lmvRecent(mon) {
  return [-14, -7, 0].flatMap((n) =>
    Object.values(lmvWeek(lmvWeekId(lfAdd(mon, n))).batches)
      .filter(Boolean)
      .map((b) => b.recipe),
  );
}
