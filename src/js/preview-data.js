/* ---- Preview: the made-up data (see preview.js) ----
   A busy Friday, 25.12.2026, with the week around it and a holiday from Wednesday on. Every activity is one record: a
   calendar event, and with it the task, the session of a goal or the logged time that belongs to it, linked by id.
     pvFixture() → {docs: Map id → document, events: [event with cal]} */
const pvMs = (d, t) => +new Date(`${d}T${t}:00`);
const pvDay = (n) => (n > 31 ? `2027-01-${String(n - 31).padStart(2, "0")}` : `2026-12-${String(n).padStart(2, "0")}`);
const PV_CAL = { Uni: "u", Tutoring: "t", Privat: "p" };

/* [id, day of December, from, to, title, category, {task, done, goal, state}]; day 32 is the first of January */
const PV_EVENTS = [
  ["breakfast", 25, "08:00", "08:30", "Breakfast", "Privat"],
  ["ica2", 25, "08:30", "10:00", "Course A ICA 2 korrigieren", "Tutoring", { task: { due: 25 }, done: 1 }],
  ["meeting", 25, "10:00", "10:30", "Meeting with Alex", "Uni"],
  ["review", 25, "10:30", "12:30", "Seminar Paper – Literature Review", "Uni", { task: { due: 27 }, done: 1 }],
  ["lunch", 25, "12:30", "13:30", "Lunch with Sam", "Privat"],
  ["group", 25, "14:00", "16:00", "Course A Group Assignment korrigieren", "Tutoring", { task: { due: 43 } }],
  ["call", 25, "15:45", "16:15", "Call with Robin", "Privat"],
  ["upper", 25, "17:00", "18:15", "Upper Body", "Privat", { goal: "training" }],
  ["dinner", 25, "19:00", "20:00", "Dinner with friends", "Privat"],
  ["read25", 25, "21:30", "22:00", "Read Atomic Habits", "Privat", { goal: "reading" }],
  ["push", 21, "17:00", "18:15", "Push", "Privat", { goal: "training", state: "done" }],
  ["pull", 23, "18:30", "19:45", "Pull", "Privat", { goal: "training", state: "done" }],
  ["family", 26, "12:30", "14:30", "Family lunch", "Privat"],
  ["study26", 26, "16:00", "18:00", "Focused study", "Uni", { goal: "study" }],
  ["read26", 26, "21:00", "21:30", "Read Atomic Habits", "Privat", { goal: "reading" }],
  ["prepare", 27, "15:00", "16:00", "Holiday preparation", "Privat"],
  ["uni27", 27, "17:00", "18:00", "University work", "Uni", { goal: "uni" }],
  ["mon1", 28, "09:00", "12:00", "Course A ICA 2 corrections", "Tutoring", { task: { due: 43 } }],
  ["mon2", 28, "13:00", "16:00", "Course A Group Assignment corrections", "Tutoring", { task: { due: 43 } }],
  ["mon3", 28, "16:30", "20:30", "Course B Projekt 4 corrections", "Tutoring", { task: { due: 42 } }],
  ["tue1", 29, "09:00", "12:00", "Course A Group Assignment 2 corrections", "Tutoring", { task: { due: 43 } }],
  ["tue2", 29, "13:00", "17:00", "Course B Projekt 3 corrections", "Tutoring", { task: { due: 42 } }],
  ["tue3", 29, "17:30", "19:30", "Course B Vorbereitung", "Tutoring", { task: { due: 42 } }],
  ["tue4", 29, "19:30", "21:30", "Course B Projektquiz 4", "Tutoring", { task: { due: 42 } }],
  ["shop", 30, "08:45", "10:15", "Grocery shopping", "Privat", { task: { due: 30 } }],
  ["drive", 30, "13:00", "15:45", "Drive to Lake Blue", "Privat"],
  ["unpack", 30, "16:00", "17:00", "Unpack and settle in", "Privat", { task: { due: 30 } }],
  ["friends", 30, "19:00", "21:45", "Dinner with friends", "Privat"],
  ["leg", 31, "09:00", "09:45", "Leg Day", "Privat", { goal: "training" }],
  ["walk31", 31, "10:30", "11:30", "Lakeside walk", "Privat", { goal: "walking" }],
  ["nye", 31, "16:00", "18:30", "New Year's Eve preparations", "Privat", { task: { due: 31 } }],
  ["party", 31, "18:00", "23:59", "New Year's Eve party", "Privat"],
  ["brunch", 32, "11:00", "12:30", "Late brunch", "Privat"],
  ["walk32", 32, "14:00", "15:00", "New Year's walk", "Privat", { goal: "walking" }],
  ["relax", 32, "15:00", "17:30", "Relaxed afternoon", "Privat"],
  ["games", 32, "19:45", "23:00", "Board game evening", "Privat"],
];
/* tasks without a time: [id, title, category, minutes, due] */
const PV_TASKS = [
  ["timesheet", "Submit timesheet", "Tutoring", 10, 24],
  ["emails", "Reply to student emails", "Tutoring", 20, 25],
  ["ica3", "Prepare ICA 3", "Tutoring", 45, 26],
  ["dentist", "Book dentist appointment", "Privat", 5, 0],
  ["draft", "Seminar Paper – First draft", "Uni", 360, 39],
];
/* goals with their days in this week: done {day: amount}; what is planned comes from the events */
const PV_GOALS = [
  ["training", "Training", "fitness", "sessions", 3, 75, {}],
  ["reading", "Reading", "reading", "days", 5, 30, { 21: 1, 22: 1, 24: 1 }],
  ["walking", "Walking", "fitness", "sessions", 3, 60, { 22: 1, 24: 1 }],
  ["meals", "Balanced meals", "food", "meals", 5, 0, { 21: 1, 22: 1, 23: 1, 25: 1 }],
  ["study", "Focused study", "study", "h", 7, 120, { 21: 1, 22: 2, 25: 2 }],
  ["uni", "University work", "study", "h", 4, 60, { 21: 1, 23: 2 }],
  ["weekly", "Weekly review", "career", "times", 1, 20, { 21: 1 }],
];
/* the weeks before, from the day the goals begin: a week without entries would read as a week missed */
const PV_BEFORE = {
  training: { 7: 1, 9: 1, 11: 1, 14: 1, 16: 1, 18: 1 },
  reading: { 7: 1, 8: 1, 10: 1, 11: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 19: 1 },
  walking: { 8: 1, 10: 1, 13: 1, 15: 1, 19: 1 },
  meals: { 7: 1, 8: 1, 9: 1, 11: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 20: 1 },
  study: { 7: 2, 9: 2, 10: 2, 14: 2, 16: 2, 17: 3 },
  uni: { 8: 2, 10: 2, 15: 2, 18: 2 },
  weekly: { 13: 1, 14: 1 },
};
/* December: [day, amount, what for]. The sum is 984 */
const PV_SPENT = [[1, 84, "Transport pass"], [2, 23, "Groceries"], [4, 41, "Dinner"], [5, 67, "Groceries"], [8, 12, "Lunch"], [9, 38, "Books"], [11, 54, "Groceries"], [12, 129, "Winter shoes"], [14, 9, "Coffee"], [16, 46, "Groceries"], [18, 88, "Presents"], [19, 142, "Presents"], [21, 31, "Pharmacy"], [22, 73, "Groceries"], [23, 118, "Train tickets"], [24, 29, "Bakery"]];
const PV_TRIP = [[10, 150, "Accommodation"], [20, 77, "Ski rental"], [22, 35, "Fuel"]];

const PV_RECIPES = [
  ["yoghurt", "Greek yoghurt, blueberries and granola", 1, 5, ["breakfast"], [["Greek yoghurt", 250, "g"], ["Blueberries", 80, "g"], ["Granola", 50, "g"]], ["Spoon the yoghurt into a bowl.", "Top with blueberries and granola."]],
  ["wraps", "Chicken avocado wraps", 2, 15, ["quick"], [["Wraps", 4, "pcs"], ["Chicken breast", 300, "g"], ["Avocado", 1, "pcs"], ["Cream cheese", 60, "g"]], ["Fry the chicken in strips.", "Spread the wraps with cream cheese.", "Fill, roll up and halve."]],
  ["salmon", "Teriyaki salmon with rice", 4, 25, ["fish"], [["Salmon", 600, "g"], ["Spring onions", 4, "pcs"], ["Rice", 300, "g"], ["Teriyaki sauce", 120, "ml"], ["Broccoli", 400, "g"]], ["Cook the rice and steam the broccoli.", "Fry the salmon for 3 minutes on each side.", "Add the teriyaki sauce, serve with spring onions."]],
  ["pasta", "Tomato pasta with spinach", 2, 20, ["quick"], [["Pasta", 200, "g"], ["Canned tomatoes", 400, "g"], ["Spinach", 150, "g"], ["Parmesan", 40, "g"]], ["Cook the pasta.", "Simmer the tomatoes for 10 minutes.", "Fold in the spinach and top with parmesan."]],
  ["burger", "Homemade burgers", 4, 35, ["guests"], [["Minced beef", 600, "g"], ["Burger buns", 4, "pcs"], ["Lettuce", 80, "g"], ["Tomatoes", 200, "g"]], ["Shape four patties and season them.", "Fry for 4 minutes on each side.", "Toast the buns and build the burgers."]],
  ["raclette", "Raclette", 4, 60, ["guests"], [["Raclette cheese", 800, "g"], ["Potatoes", 1200, "g"], ["Ham", 200, "g"], ["Pickles", 200, "g"]], ["Boil the potatoes in their skins.", "Cut cheese and ham.", "Melt everything in the pans at the table."]],
];
/* [recipe, portions, day, meals "day.meal", cooked] */
const PV_COOK = [
  ["yoghurt", 1, 25, ["25.breakfast"], 1],
  ["wraps", 2, 25, ["25.lunch"], 1],
  ["salmon", 4, 25, ["25.dinner"]],
  ["pasta", 2, 26, ["26.dinner", "27.lunch"]],
  ["burger", 4, 30, ["30.dinner"]],
  ["raclette", 4, 31, ["31.dinner", "32.lunch"]],
];
/* [name, amount, unit, place, use by] */
const PV_STOCK = [["Rice", 800, "g", "pantry", 160], ["Teriyaki sauce", 250, "ml", "fridge", 90], ["Broccoli", 500, "g", "fridge", 28], ["Pasta", 500, "g", "pantry", 200], ["Canned tomatoes", 800, "g", "pantry", 300], ["Cream cheese", 115, "g", "fridge", 26], ["Greek yoghurt", 500, "g", "fridge", 34], ["Eggs", 6, "pc", "fridge", 36], ["Granola", 350, "g", "pantry", 120], ["Parmesan", 150, "g", "fridge", 60]];
const PV_SHOP = "Salmon, Spring onions, Spinach, Minced beef, Burger buns, Lettuce, Tomatoes, Raclette cheese, Potatoes, Ham, Pickles, Milk, Bread, Butter, Apples, Bananas, Coffee, Sparkling wine, Orange juice, Olive oil, Kitchen roll";
const PV_WATER = [["08:05", 250], ["10:05", 250], ["12:40", 500], ["14:10", 250]];

function pvFixture() {
  const docs = new Map(),
    created = pvMs("2026-12-20", "18:00"),
    months = {},
    /* month documents of the goals: check-ins c_, sessions b_ */
    month = (d, k, v) => ((months["_lc_" + d.slice(0, 7)] ||= {})[k] = v),
    word = (s) => Object.entries(PRIVATE.previewWords || {}).reduce((t, [a, b]) => t.replaceAll(a, b), s);
  const events = PV_EVENTS.map(([id, day, from, to, name, cat, more = {}]) => {
    const d = pvDay(day),
      [s, e] = [pvMs(d, from), pvMs(d, to)],
      title = word(name),
      evId = "pv-" + id;
    if (more.task) {
      const plan = { eventId: evId, calId: PV_CAL[cat], start: `${d}T${from}`, end: `${d}T${to}` };
      docs.set("pv-t-" + id, { title, cat, due: pvDay(more.task.due), effort: (e - s) / 6e4, created, note: "", repeat: "", subs: [], done: !!more.done, ...(more.done ? { doneAt: e, lastPlan: plan } : { plan }) });
      if (more.done) docs.set("_tl_pv-" + id, { startMs: s, endMs: e, pauses: [], taskId: "pv-t-" + id, title, course: "", activity: "Preparation", note: "", source: "timer", blockKey: `t:pv-t-${id}|${d}T${from}`, created: e, edited: e });
    }
    if (more.goal) {
      const state = more.state || "planned";
      month(d, "b_" + evId, { g: "pv-" + more.goal, s, e, cal: PV_CAL[cat], cat, state, ...(state === "done" && { c: "s_" + evId }) });
      if (state === "done") month(d, "c_s_" + evId, { g: "pv-" + more.goal, d, v: 1, at: e, src: "block", s, e });
    }
    return { id: evId, cal: PV_CAL[cat], summary: title, description: more.task ? "Scheduled from ToDo" : "", status: "confirmed", start: { dateTime: new Date(s).toISOString() }, end: { dateTime: new Date(e).toISOString() } };
  });
  events.push({ id: "pv-trip", cal: "p", summary: word("Lake Blue"), status: "confirmed", start: { date: pvDay(30) }, end: { date: pvDay(34) } });
  for (const [id, title, cat, effort, due] of PV_TASKS) docs.set("pv-t-" + id, { title: word(title), cat, due: due ? pvDay(due) : "", effort, created, note: "", repeat: "", subs: [], done: false });
  docs.set("_timer", { taskId: "pv-t-group", blockKey: "t:pv-t-group|2026-12-25T14:00", title: word("Course A Group Assignment korrigieren"), course: "", activity: "Grading", startMs: pvMs("2026-12-25", "14:00"), pauses: [], pausedAt: null, entryId: "pv-now" });

  const goal = (id, x) => docs.set("_lg_pv-" + id, { cat: "Privat", created, from: "2026-12-07", to: "2027-01-31", prio: 2, source: { type: "manual" }, note: "", ...x });
  for (const [id, name, area, unit, std, minutes, done] of PV_GOALS) {
    goal(id, { name, area, unit, kind: "rhythm", level: "std", min: std, std, stretch: std + 1, minutes, ramp: false, ...(unit === "days" && { distinct: true }) });
    for (const [day, v] of Object.entries({ ...PV_BEFORE[id], ...done })) month(pvDay(+day), `c_pv-${id}-${day}`, { g: "pv-" + id, d: pvDay(+day), v, at: pvMs(pvDay(+day), "12:00"), src: "manual" });
  }
  month(pvDay(26), "b_pv-meal", { g: "pv-meals", s: pvMs(pvDay(26), "18:30"), e: pvMs(pvDay(26), "19:15"), cal: "p", cat: "Privat", state: "planned" });
  const limit = (id, name, target, list) => {
    goal(id, { name: word(name), area: "finance", kind: "limit", period: "month", unit: "€", step: 5, target, from: "2026-12-01" });
    for (const [day, v, note] of list) month(pvDay(day), `c_pv-${id}-${day}`, { g: "pv-" + id, d: pvDay(day), v, note, at: pvMs(pvDay(day), "18:00"), src: "manual" });
  };
  limit("budget", "Monthly budget", 1500, PV_SPENT);
  limit("trip", "Lake Blue holiday", 450, PV_TRIP);
  for (const [id, x] of Object.entries(months)) docs.set(id, x);
  docs.set("_life_2026", { year: 2026, started: "2026-12-07", created, modes: [{ id: "pv-m", kind: "holiday", from: pvDay(30), to: pvDay(33), note: "" }] });

  const at = created,
    table = { foods: {}, lots: {}, moves: {}, recipes: {}, shop: {}, diary: {} };
  for (const [id, name, serves, total, tags, ing, steps] of PV_RECIPES) {
    const own = { name, serves, active: total, total, keeps: 2, tags, fav: false, note: "" };
    docs.set("_mr_kn-pv-" + id, { ...own, steps: steps.join("\n"), ing: ing.map(([n, q, u]) => ({ n, q, u, aisle: lmAisle(n) })) });
    table.recipes["pv-" + id] = { id: "pv-" + id, ...own, steps, ing: ing.map(([n, q, u]) => ({ n, q, u: u === "pcs" ? "pc" : u, aisle: "", foodId: null })), at, up: at };
  }
  for (const [n, q, unit, loc, until] of PV_STOCK) {
    const id = "pv-l-" + n.toLowerCase().replace(/\W+/g, "-"),
      d = lfAdd("2026-12-31", until - 31);
    table.lots[id] = { id, kind: "food", foodId: null, recipeId: null, name: n, unit, loc, date: { kind: "best_before", d }, bought: "2026-12-19", opened: null, cooked: null, frozen: null, n: null, at, up: at };
    table.moves["pv-m-" + id] = { id: "pv-m-" + id, lotId: id, q, why: "add", ref: id, at, up: at };
  }
  PV_SHOP.split(", ").forEach((name, i) => (table.shop["pv-s-" + i] = { id: "pv-s-" + i, name, foodId: null, q: null, u: "", aisle: "", need: [], src: "me", checked: false, bought: false, at: at + i, up: at + i }));
  localStorage.setItem("kogsnutrition-v1", JSON.stringify({ v: 1, rev: 1, profile: { name: "" }, ...table }));
  docs.set("_wn", wfSummary(table, Date.now(), lfToday()));
  for (const d of ["2026-12-25", "2026-12-28"]) {
    const week = { slots: {}, batches: {}, extra: [], have: {}, bought: {} },
      key = lfWeekKey(d);
    for (const [r, portions, day, slots, done] of PV_COOK) {
      const id = `pv-b-${r}-${day}`;
      slots.forEach((k, i) => {
        const [n, meal] = k.split(".");
        if (lfWeekKey(pvDay(+n)) === key) week.slots[`${pvDay(+n)}.${meal}`] = { kind: i ? "left" : "cook", batch: id, ...(done && { ok: true }), ...(k === "25.dinner" && { t: "19:00" }) };
      });
      if (lfWeekKey(pvDay(day)) === key) week.batches[id] = { recipe: "kn-pv-" + r, name: PV_RECIPES.find((x) => x[0] === r)[1], portions, d: pvDay(day), done: !!done };
    }
    if (d === "2026-12-25") week.slots["2026-12-25.snack"] = { kind: "quick", note: "Protein shake", t: "16:30" };
    docs.set("_mw_" + key, week);
  }
  docs.set("_lh_2026-12", Object.fromEntries(PV_WATER.map(([t, ml], i) => ["w_pv" + i, { d: "2026-12-25", at: pvMs("2026-12-25", t), ml }])));
  docs.set("_ws", { money: true });
  docs.set("_tour", { seen: RELEASES.map((r) => r.id) });
  return { docs, events };
}
