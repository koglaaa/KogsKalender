/* ---- Workspace: changes of the meal plan that come from Morrow Table ----
   The plan belongs to Meal planning. Morrow Table has a copy of it on every device; a meal that was changed there arrives here
   as one row {d, meal, kind, name, recipeId, portions, batch, cook, t} and becomes a slot and, for a dish, a batch. The same
   row a second time changes nothing: the batch has the id that Morrow Table gave it.
   Meal planning then tells the plan again (wtPlanSay), and that is how the other side knows that it was taken over. */
const WT_KINDS = ["cook", "left", "quick", "takeaway", "out", "none", "empty"];
const wtRecipe = (tid) => {
  const r = (wfLink.recipes || []).find((x) => x.tid === tid),
    ids = r ? [r.id.slice(4), r.id.slice(4).replace(/^kn-/, "")] : [];
  return lmvRecipes().find((x) => ids.includes(x.id));
};
async function wtPlanTake(row = {}) {
  const { d, meal, kind } = row,
    key = `${d}.${meal}`,
    dish = kind === "cook" || kind === "left";
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || ![...LM_MEALS, "snack"].includes(meal) || !WT_KINDS.includes(kind)) throw wtFail("refused");
  if (!lfHasView("meals")) throw wtFail("refused", "Meal planning is switched off in Morrow.");
  if (dm?.part[lmvWeekId(d)]?.slots?.[key]) throw wtFail("refused", "This meal belongs to the example.");
  if (dish && !wtRecipe(row.recipeId)) await wtFreshFood();
  const r = dish && wtRecipe(row.recipeId);
  if (dish && !r) throw wtFail("refused", "Meal planning does not know this recipe.");
  let same = false;
  const saved = await lmvWrite(() => {
    const weeks = new Map(),
      week = (id) => weeks.get(id) || weeks.set(id, structuredClone(lmvWeek(id))).get(id),
      all = lmvBatches(),
      w = week(lmvWeekId(d)),
      old = w.slots[key];
    if (kind === "empty") delete w.slots[key];
    else if (!dish) w.slots[key] = { kind, ...(row.name && (kind !== "none" || row.name === "Food provided") && { note: row.name }), ...(row.t && { t: row.t }) };
    else {
      const id = row.batch || `kn-${d}-${meal}`,
        b = all.get(id),
        used = (b?.slots || []).filter((k) => k !== key).length + 1;
      /* leftovers that only Morrow Table knows: cooked already, and as many portions as are planned */
      if (!b)
        w.batches[id] = { recipe: r.id, name: r.name, portions: row.portions || (kind === "cook" ? r.serves || 1 : 1), d: kind === "cook" || !(row.cook < d) ? d : row.cook, ...(kind === "left" && { done: true, there: true }) };
      else {
        const x = week(b.doc).batches[id];
        if (x.there) x.portions = Math.max(x.portions, used);
        else if (kind === "cook" && !x.done) Object.assign(x, { d }, row.portions && { portions: row.portions });
      }
      w.slots[key] = { kind, batch: id, ...(row.t && { t: row.t }) };
    }
    /* a dish that no meal needs any more is not cooked */
    const gone = old?.batch !== w.slots[key]?.batch && all.get(old?.batch);
    if (gone && !gone.done && gone.slots.every((k) => k === key)) delete week(gone.doc).batches[gone.id];
    const changes = Object.fromEntries(
      [...weeks]
        .filter(([id, x]) => JSON.stringify([x.slots, x.batches]) !== JSON.stringify([lmvWeek(id).slots, lmvWeek(id).batches]))
        .map(([id, x]) => [id, { slots: x.slots, batches: x.batches }]),
    );
    same = !Object.keys(changes).length;
    return same ? null : { ...(dish && lmvKeepRecipe(r.id)), ...changes };
  });
  if (!saved && !same) throw wtFail("offline");
  wtPlanSay();
  if (tab === "life" && !typingIn()) lfDraw();
  return true;
}
/* what the calendar has on a day, as context for its meals: [{t, name}], a day-long event without a time */
const wtCal = (d, all) =>
  dayEvents(all, new Date(d + "T00:00"))
    .slice(0, 6)
    .map((x) => ({ t: x.allDay || ymd(x.s) !== d ? "" : hm(x.s), name: String(x.ev.summary || "").slice(0, 80) }));
/* one glass from Morrow Table, with the id it has there, so that the same glass never counts twice */
async function wtWater(x = {}) {
  let r;
  if (x.id) {
    if (!/^[\w:.-]{1,80}$/.test(x.id) || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !(x.ml > 0 && x.ml <= HW_MAX)) throw wtFail("bad");
    r = await lfSaveDoc(hwDoc(x.d), { ["w_" + x.id]: { d: x.d, at: x.at, ml: Math.round(x.ml) } });
  } else if (x.drop) r = await lfSaveDoc(hwDoc(lfToday()), { ["w_" + x.drop]: null });
  else if (x.target >= 250 && x.target <= 10000) r = await wsSave({ water: Math.round(x.target) });
  if (!r) throw wtFail("offline");
  hwPaint();
  wtPlanSay();
  return true;
}
Object.assign(WT_OPS, { plan: wtPlanTake, water: wtWater });
