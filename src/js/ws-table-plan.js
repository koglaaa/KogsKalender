/* ---- Workspace: changes of the meal plan that come from Morrow Table ----
   The plan belongs to Meal planning. Morrow Table has a copy of it on every device; a meal that was changed there arrives here
   as one row {d, meal, kind, name, recipeId, portions, batch, cook, t, n, courses} and becomes a slot and, for a dish, a
   batch. The same row a second time changes nothing: the batch has the id that Morrow Table gave it.
   Meal planning then tells the plan again (wtPlanSay), and that is how the other side knows that it was taken over. */
const WT_KINDS = ["cook", "left", "quick", "takeaway", "out", "none", "empty"];
const wtRecipe = (tid) => {
  const r = (wfLink.recipes || []).find((x) => x.tid === tid),
    ids = r ? [r.id.slice(4), r.id.slice(4).replace(/^kn-/, "")] : [];
  return lmvRecipes().find((x) => ids.includes(x.id));
};
function wtPlanPeople(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw wtFail("bad");
  return n;
}
function wtPlanCourses(value, people) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw wtFail("bad");
  return value.map((course) => {
    if (!course || typeof course !== "object" || Array.isArray(course)) throw wtFail("bad");
    const ref = String(course.recipe || course.recipeId || "").trim(),
      recipe = lmvRecipes().find((item) => item.id === ref) || (course.recipeId ? wtRecipe(course.recipeId) : null),
      id = recipe?.id || ref,
      name = String(course.name || recipe?.name || id).trim(),
      portions = course.portions == null ? lmNumber(recipe?.serves) ?? people ?? 1 : Number(course.portions);
    if (!name || !Number.isFinite(portions) || portions <= 0) throw wtFail("bad");
    return { ...course, recipe: id, name, portions };
  });
}
async function wtPlanTake(row = {}) {
  const { d, meal, kind } = row,
    key = `${d}.${meal}`,
    dish = kind === "cook" || kind === "left";
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || ![...LM_MEALS, "snack"].includes(meal) || !WT_KINDS.includes(kind)) throw wtFail("refused");
  if (!lfHasView("meals")) throw wtFail("refused", "Meal planning is switched off in Morrow.");
  if (dm?.part[lmvWeekId(d)]?.slots?.[key]) throw wtFail("refused", "This meal belongs to the example.");
  const hasPeople = Object.hasOwn(row, "n"),
    people = hasPeople ? wtPlanPeople(row.n) : undefined,
    hasCourses = Object.hasOwn(row, "courses"),
    courses = hasCourses ? wtPlanCourses(row.courses, people) : undefined,
    portions = row.portions == null ? null : lmNumber(row.portions);
  if (row.portions != null && (!Number.isFinite(portions) || portions <= 0)) throw wtFail("bad");
  if (!dish && courses?.length) throw wtFail("bad");
  if (dish && !wtRecipe(row.recipeId)) await wtFreshFood();
  const r = dish && wtRecipe(row.recipeId);
  if (dish && !r) throw wtFail("refused", "Meal planning does not know this recipe.");
  let same = false;
  const saved = await lmvWrite(() => {
    const weeks = new Map(),
      week = (id) => weeks.get(id) || weeks.set(id, structuredClone(lmvWeek(id))).get(id),
      all = lmvBatches(),
      w = week(lmvWeekId(d)),
      old = w.slots[key],
      n = hasPeople ? people : old?.n,
      slotCourses = dish ? (hasCourses ? courses : old?.courses || []) : [];
    if (kind === "empty") delete w.slots[key];
    else if (!dish)
      w.slots[key] = {
        kind,
        ...(n != null && { n }),
        ...(row.name && (kind !== "none" || row.name === "Food provided") && { note: row.name }),
        ...(row.t && { t: row.t }),
      };
    else {
      const id = row.batch || `kn-${d}-${meal}`,
        b = all.get(id),
        prior = (b?.slots || []).filter((slotKey) => slotKey !== key).reduce((sum, slotKey) => {
          const saved = week(lmvWeekId(slotKey.slice(0, 10))).slots[slotKey];
          return sum + Math.max(1, lmNumber(saved?.n) || 1);
        }, 0),
        used = prior + Math.max(1, lmNumber(n) || 1);
      /* leftovers that only Morrow Table knows: cooked already, and as many portions as are planned */
      if (!b)
        w.batches[id] = { recipe: r.id, name: r.name, portions: portions || (kind === "cook" ? r.serves || 1 : 1), d: kind === "cook" || !(row.cook < d) ? d : row.cook, ...(kind === "left" && { done: true, there: true }) };
      else {
        const x = week(b.doc).batches[id];
        if (x.there) x.portions = Math.max(lmNumber(x.portions) || 0, portions || 0, used);
        else if (kind === "cook" && !x.done) Object.assign(x, { d }, portions && { portions });
      }
      w.slots[key] = { kind, batch: id, ...(n != null && { n }), ...(slotCourses.length && { courses: slotCourses }), ...(row.t && { t: row.t }) };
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
