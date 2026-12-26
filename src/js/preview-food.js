/* ---- Preview: the made-up food (see preview-data.js) ----
   Recipes, two weeks of meals, and what Morrow Table keeps: pantry, shopping list and diary. Everything is matched by
   name, so one thing has one spelling everywhere. All values are invented.
     pvFood(docs, at)   adds _mr_, _mw_ and _wn to the documents and writes Morrow Table's state */

/* [id, name, portions, active, total, keeps, [kcal, protein, fat], tags, fav, "name amount unit; …", steps, note];
   the carbs of a portion are what is left of the kcal */
const PV_RECIPES = [
  ["yoghurt", "Greek yoghurt, blueberries and granola", 1, 5, 5, 1, [380, 28, 12], "breakfast quick", 1, "Greek yoghurt 250 g; Blueberries 80 g; Granola 50 g; Honey 1 tsp; Cinnamon 1 g",
    "Spoon the yoghurt into a bowl. Top with blueberries and granola. Finish with honey and cinnamon.", "Takes a jar to work if the granola stays separate."],
  ["wraps", "Chicken avocado wraps", 2, 15, 15, 1, [610, 46, 24], "lunch quick", 0, "Wraps 4 pc; Chicken breast 300 g; Avocado 1 pc; Cream cheese 60 g; Lettuce 60 g",
    "Fry the chicken in strips. Spread the wraps with cream cheese. Add lettuce, avocado and chicken. Roll up and halve.", "Wrap in paper for the next day and keep cold."],
  ["salmon", "Teriyaki salmon with rice", 4, 15, 25, 2, [690, 44, 24], "dinner high-protein", 1, "Salmon 600 g; Spring onions 4 pc; Rice 300 g; Teriyaki sauce 120 ml; Broccoli 400 g",
    "Cook the rice. Steam the broccoli. Fry the salmon for 3 minutes on each side. Add the teriyaki sauce and let it thicken. Serve with spring onions.", "Rice and broccoli keep 2 days; reheat the salmon gently."],
  ["pasta", "Tomato pasta with spinach", 2, 10, 20, 3, [540, 22, 12], "dinner lunch quick", 0, "Pasta 200 g; Canned tomatoes 400 g; Spinach 150 g; Parmesan 40 g; Garlic cloves 2 pc; Olive oil 1 tbsp",
    "Cook the pasta. Fry the garlic in the oil. Simmer the tomatoes for 10 minutes. Fold in the spinach and pasta. Top with parmesan.", "Keep a splash of pasta water for reheating."],
  ["burger", "Homemade burgers", 4, 30, 35, 1, [720, 42, 34], "dinner guests", 0, "Minced beef 600 g; Burger buns 4 pc; Lettuce 80 g; Tomatoes 200 g; Cheddar 120 g; Red onions 1 pc; Pickles 80 g",
    "Shape four patties and season them. Fry for 4 minutes on each side. Melt the cheddar on top. Toast the buns. Build the burgers with the vegetables.", "Raw patties can be frozen, separated by paper."],
  ["raclette", "Raclette", 4, 20, 60, 2, [920, 48, 52], "dinner guests", 1, "Raclette cheese 800 g; Potatoes 1200 g; Ham 200 g; Pickles 200 g; Pearl onions 150 g; Baguette 1 pc",
    "Boil the potatoes in their skins. Cut cheese and ham. Set out pickles, onions and bread. Melt everything in the pans at the table.", "Leftover potatoes make a good fried lunch."],

  ["eggs-toast", "Scrambled eggs, chicken ham, cottage cheese and toast", 1, 15, 15, 1, [650, 52, 30], "breakfast high-protein quick", 0, "Eggs 3 pc; Chicken ham 60 g; Cottage cheese 100 g; Toast slices 2 pc; Butter 10 g",
    "Whisk the eggs. Melt the butter in a pan on low heat. Stir the eggs until just set. Toast the bread. Serve with ham and cottage cheese.", "Best eaten fresh."],
  ["oats", "Protein overnight oats", 1, 5, 10, 3, [480, 38, 10], "breakfast high-protein meal-prep quick", 0, "Oats 60 g; Skyr 150 g; Milk 100 ml; Protein powder 20 g; Blueberries 50 g",
    "Mix oats, Skyr, milk and protein powder in a jar. Close it and chill overnight. Top with blueberries in the morning.", "Make three jars at once; they keep 3 days."],
  ["pancakes", "Banana protein pancakes", 2, 20, 20, 1, [520, 40, 14], "breakfast high-protein", 1, "Bananas 2 pc; Eggs 4 pc; Oats 60 g; Protein powder 40 g; Butter 10 g; Blueberries 80 g",
    "Blend bananas, eggs, oats and protein powder. Rest the batter for 3 minutes. Fry small pancakes in butter. Turn when bubbles show. Serve with blueberries.", "Cold pancakes keep 1 day in a box."],
  ["avo-toast", "Avocado and poached egg toast", 1, 10, 15, 1, [470, 24, 24], "breakfast quick", 0, "Toast slices 2 pc; Avocado 1 pc; Eggs 2 pc; Lemon 0.5 pc; Salt 2 g",
    "Simmer water and swirl it. Poach the eggs for 3 minutes. Toast the bread. Mash the avocado with lemon and salt. Put the eggs on top.", "Lemon keeps the other avocado half green."],
  ["burrito", "Breakfast burrito", 2, 20, 20, 1, [580, 42, 24], "breakfast high-protein", 0, "Wraps 2 pc; Eggs 4 pc; Chicken ham 80 g; Cheddar 60 g; Kidney beans 120 g; Salsa 80 g",
    "Warm the beans. Scramble the eggs with the ham. Heat the wraps in a dry pan. Fill with eggs, beans, cheese and salsa. Fold and brown on both sides.", "Wrapped in foil it keeps until the next morning."],
  ["skyr", "Apple cinnamon Skyr bowl", 1, 5, 5, 1, [390, 35, 7], "breakfast snack quick high-protein", 0, "Skyr 250 g; Apples 1 pc; Cinnamon 2 g; Honey 1 tbsp; Granola 30 g",
    "Dice the apple. Stir cinnamon and honey into the Skyr. Top with apple and granola.", "Cut the apple just before eating."],
  ["pesto", "Chicken pesto pasta", 2, 15, 25, 3, [720, 55, 24], "dinner lunch high-protein meal-prep", 0, "Pasta 200 g; Chicken breast 350 g; Pesto 80 g; Cherry tomatoes 200 g; Parmesan 30 g",
    "Cook the pasta. Fry the chicken in pieces. Halve the tomatoes and add them for 2 minutes. Toss everything with the pesto. Sprinkle with parmesan.", "Good cold as a lunch box."],
  ["stirfry", "Beef and broccoli stir-fry", 2, 20, 25, 3, [650, 48, 20], "dinner high-protein quick", 0, "Beef strips 350 g; Broccoli 300 g; Soy sauce 3 tbsp; Garlic cloves 2 pc; Rice 150 g; Ginger 15 g",
    "Cook the rice. Sear the beef in a very hot pan and take it out. Fry broccoli, garlic and ginger. Return the beef and add the soy sauce. Serve on the rice.", "Cut the beef the evening before."],
  ["airfryer", "Air-fryer chicken with potato wedges", 2, 15, 35, 3, [680, 58, 18], "dinner high-protein", 0, "Chicken breast 400 g; Potatoes 500 g; Olive oil 1 tbsp; Paprika powder 5 g; Green beans 250 g; Salt 4 g",
    "Cut the potatoes into wedges. Toss them with oil, paprika and salt. Air-fry for 15 minutes. Add the seasoned chicken for another 18 minutes. Boil the beans.", "Re-crisp the wedges in the air fryer."],
  ["tuscan", "Creamy Tuscan chicken", 2, 20, 30, 3, [710, 56, 40], "dinner high-protein", 0, "Chicken breast 400 g; Cream 150 ml; Sun-dried tomatoes 60 g; Spinach 100 g; Parmesan 30 g; Garlic cloves 2 pc",
    "Brown the chicken on both sides. Fry garlic and tomatoes in the same pan. Pour in the cream. Stir in spinach and parmesan. Simmer the chicken in the sauce for 8 minutes.", "Reheat on low heat so the sauce does not split."],
  ["bolognese", "Spaghetti Bolognese", 4, 20, 40, 3, [760, 45, 24], "dinner lunch meal-prep freezes-well", 0, "Spaghetti 400 g; Minced beef 500 g; Canned tomatoes 800 g; Tomato paste 2 tbsp; Carrots 150 g; Onions 1 pc; Garlic cloves 2 pc",
    "Dice onion, carrots and garlic. Brown the beef. Add the vegetables and tomato paste. Simmer with the tomatoes for 25 minutes. Cook the spaghetti.", "The sauce freezes for 3 months."],
  ["honey-salmon", "Honey garlic salmon", 2, 15, 25, 2, [640, 43, 26], "dinner high-protein quick", 0, "Salmon 300 g; Honey 2 tbsp; Garlic cloves 3 pc; Soy sauce 2 tbsp; Rice 130 g; Broccoli 300 g",
    "Cook the rice. Mix honey, garlic and soy sauce. Sear the salmon skin side down. Pour in the glaze and baste for 4 minutes. Steam the broccoli.", "Eat within 2 days."],
  ["caesar", "Chicken Caesar salad", 1, 20, 20, 1, [510, 48, 24], "lunch high-protein quick", 0, "Chicken breast 180 g; Lettuce 150 g; Parmesan 20 g; Croutons 30 g; Caesar dressing 2 tbsp",
    "Fry the chicken and slice it. Wash and tear the lettuce. Toss it with the dressing. Top with chicken, croutons and parmesan.", "Pack the dressing separately."],
  ["chicken-burger", "Crispy chicken burger", 2, 25, 30, 1, [730, 51, 28], "dinner high-protein", 0, "Chicken breast 300 g; Burger buns 2 pc; Breadcrumbs 60 g; Eggs 1 pc; Lettuce 40 g; Tomatoes 100 g; Mayonnaise 2 tbsp",
    "Flatten the chicken. Dip it in egg and breadcrumbs. Fry until golden on both sides. Toast the buns. Build with mayonnaise, lettuce and tomato.", "Breaded pieces can be frozen raw."],
  ["curry", "Thai red curry with chicken", 3, 20, 30, 3, [740, 49, 32], "dinner meal-prep freezes-well", 0, "Chicken thighs 500 g; Coconut milk 400 ml; Red curry paste 50 g; Bell peppers 2 pc; Rice 200 g; Thai basil 15 g",
    "Cook the rice. Fry the curry paste for a minute. Add the chicken and brown it. Pour in the coconut milk and simmer for 12 minutes. Add peppers and basil.", "Freezes well without the rice."],
  ["schnitzel", "Wiener Schnitzel with potato salad", 2, 35, 45, 1, [890, 48, 40], "dinner guests", 0, "Veal cutlets 320 g; Breadcrumbs 100 g; Flour 50 g; Eggs 2 pc; Potatoes 500 g; Cucumber 0.5 pc; Vegetable stock 150 ml",
    "Boil and slice the potatoes. Dress them warm with stock and cucumber. Pound the cutlets thin. Coat in flour, egg and breadcrumbs. Fry in plenty of hot fat.", "Potato salad is better after an hour."],
  ["spaetzle", "Käsespätzle with fried onions", 3, 30, 35, 2, [820, 32, 36], "dinner vegetarian", 1, "Spätzle 500 g; Mountain cheese 200 g; Onions 3 pc; Butter 40 g; Flour 20 g; Chives 10 g",
    "Slice the onions into rings and flour them. Fry them golden in half the butter. Warm the Spätzle in the rest. Fold in the cheese until it strings. Top with onions and chives.", "Reheats best in a pan."],
  ["steak", "Steak with rosemary potatoes", 2, 25, 35, 1, [780, 61, 36], "dinner high-protein", 0, "Beef steaks 450 g; Potatoes 500 g; Rosemary 5 g; Olive oil 2 tbsp; Green beans 200 g; Herb butter 30 g",
    "Roast the potato cubes with oil and rosemary for 25 minutes. Boil the beans. Sear the steaks for 3 minutes on each side. Rest them for 5 minutes. Serve with herb butter.", "Take the steaks out of the fridge 30 minutes early."],
  ["burrito-bowl", "Chicken burrito bowls", 4, 25, 45, 4, [650, 52, 18], "lunch dinner meal-prep high-protein", 0, "Chicken thighs 600 g; Rice 280 g; Kidney beans 240 g; Sweetcorn 280 g; Cheddar 100 g; Salsa 200 g; Avocado 2 pc",
    "Cook the rice. Season and fry the chicken. Warm beans and corn. Divide everything into four boxes. Add avocado and salsa on the day.", "Four lunch boxes; keep salsa apart."],
  ["chilli", "Turkey chilli con carne", 5, 25, 50, 4, [580, 47, 14], "dinner lunch meal-prep freezes-well high-protein", 1, "Turkey mince 600 g; Kidney beans 480 g; Canned tomatoes 800 g; Onions 2 pc; Garlic cloves 3 pc; Bell peppers 2 pc; Olive oil 2 tbsp; Rice 250 g",
    "Fry onions and garlic in the oil. Brown the turkey. Add peppers, tomatoes and beans. Simmer for 30 minutes. Serve with rice.", "Freezes well in single portions."],
  ["couscous", "Mediterranean chicken couscous", 4, 20, 35, 4, [610, 49, 20], "lunch dinner meal-prep high-protein", 0, "Chicken breast 600 g; Couscous 280 g; Bell peppers 2 pc; Cucumber 1 pc; Feta 150 g; Lemon 1 pc; Olive oil 2 tbsp; Parsley 30 g",
    "Pour hot water over the couscous and cover. Fry the chicken in pieces. Dice peppers and cucumber. Mix with lemon, oil and parsley. Crumble the feta on top.", "Four boxes for the week; add cucumber fresh if possible."],
  ["sweet-potato", "Beef mince and sweet potato bowls", 4, 20, 40, 4, [690, 51, 26], "dinner lunch meal-prep", 0, "Minced beef 600 g; Sweet potatoes 800 g; Spinach 150 g; Feta 100 g; Paprika powder 5 g; Olive oil 1 tbsp",
    "Roast the sweet potato cubes with oil for 30 minutes. Brown the beef with paprika. Wilt the spinach in the pan. Divide into bowls. Crumble feta on top.", "Keeps 4 days, freezes without the feta."],
  ["shake", "Chocolate banana protein shake", 1, 5, 5, 1, [340, 35, 6], "snack breakfast quick high-protein", 0, "Protein powder 30 g; Milk 200 ml; Bananas 1 pc; Oats 10 g; Cocoa powder 5 g",
    "Put everything into the blender. Add a few ice cubes. Blend for 30 seconds.", "Drink straight away."],
  ["cottage", "Cottage cheese and berries", 1, 5, 5, 1, [260, 29, 8], "snack quick high-protein", 0, "Cottage cheese 200 g; Blueberries 80 g; Frozen raspberries 50 g; Honey 1 tsp; Lemon 0.25 pc",
    "Thaw the raspberries for a few minutes. Spoon the cottage cheese into a bowl. Add the berries, honey and a little lemon zest.", "A quick evening snack."],
];

/* [batch, recipe, portions, day of December (32 = 1 January), cooked] */
const PV_COOK = [
  ["oats-21", "oats", 1, 21, 1], ["bolognese-21", "bolognese", 4, 21, 1], ["eggs-22", "eggs-toast", 1, 22, 1], ["oats-23", "oats", 1, 23, 1], ["chilli-23", "chilli", 5, 23, 1],
  ["skyr-24", "skyr", 1, 24, 1], ["schnitzel-24", "schnitzel", 2, 24, 1], ["yoghurt-25", "yoghurt", 1, 25, 1], ["wraps-25", "wraps", 1, 25, 1], ["shake-25", "shake", 1, 25],
  ["salmon-25", "salmon", 4, 25], ["pancakes-26", "pancakes", 1, 26], ["pasta-26", "pasta", 2, 26], ["avo-27", "avo-toast", 1, 27], ["couscous-27", "couscous", 4, 27],
  ["oats-28", "oats", 1, 28], ["airfryer-28", "airfryer", 2, 28], ["eggs-29", "eggs-toast", 1, 29], ["skyr-30", "skyr", 1, 30], ["burger-30", "burger", 4, 30],
  ["pancakes-31", "pancakes", 2, 31], ["raclette-31", "raclette", 4, 31],
];
/* "day.meal": batch (the first meal of a batch cooks it), or [kind, note]; then what else the slot says */
const PV_MEALS = {
  "21.breakfast": "oats-21", "21.lunch": ["out", "Canteen with the course team"], "21.dinner": "bolognese-21",
  "22.breakfast": "eggs-22", "22.lunch": ["none"], "22.dinner": ["takeaway", "Sushi"],
  "23.breakfast": "oats-23", "23.lunch": "bolognese-21", "23.dinner": "chilli-23",
  "24.breakfast": "skyr-24", "24.lunch": "chilli-23", "24.dinner": ["schnitzel-24", { n: 2 }],
  "25.breakfast": "yoghurt-25", "25.lunch": "wraps-25", "25.snack": ["shake-25", { t: "16:30" }], "25.dinner": ["salmon-25", { t: "19:00", n: 4 }],
  "26.breakfast": "pancakes-26", "26.dinner": "pasta-26",
  "27.breakfast": "avo-27", "27.lunch": "pasta-26", "27.dinner": "couscous-27",
  "28.breakfast": "oats-28", "28.lunch": "couscous-27", "28.dinner": ["airfryer-28", { n: 2 }],
  "29.breakfast": "eggs-29", "29.lunch": "couscous-27", "29.dinner": "chilli-23",
  "30.breakfast": "skyr-30", "30.lunch": ["quick", "Sandwiches for the drive"], "30.dinner": ["burger-30", { n: 4 }],
  "31.breakfast": ["pancakes-31", { n: 2 }], "31.lunch": ["out", "Café by the lake"], "31.dinner": ["raclette-31", { n: 3 }],
  "32.lunch": "raclette-31", "32.dinner": ["takeaway", "Pizza"],
  "33.breakfast": ["quick", "Bread rolls and fruit"], "33.dinner": ["out", "Inn at Lake Blue"],
};

/* what is at home: [name, amount left, unit, place, best before (day of December, 0 = none; negative = use by),
   amount bought where most of it has been used] */
const PV_STOCK = [
  ["Greek yoghurt", 500, "g", "fridge", 34], ["Cream cheese", 115, "g", "fridge", 26], ["Chicken breast", 700, "g", "fridge", -27], ["Blueberries", 250, "g", "fridge", 27], ["Mushrooms", 250, "g", "fridge", 27],
  ["Broccoli", 500, "g", "fridge", 28], ["Skyr", 500, "g", "fridge", 28], ["Avocado", 3, "pc", "fridge", 29], ["Eggs", 12, "pc", "fridge", 40], ["Chicken ham", 150, "g", "fridge", -30],
  ["Cottage cheese", 450, "g", "fridge", 31], ["Bell peppers", 4, "pc", "fridge", 33], ["Lemon", 3, "pc", "fridge", 42], ["Feta", 200, "g", "fridge", 50], ["Cheddar", 150, "g", "fridge", 48],
  ["Parmesan", 150, "g", "fridge", 60], ["Sour cream", 150, "g", "fridge", 22], ["Milk", 350, "ml", "fridge", 31, 1500], ["Butter", 60, "g", "fridge", 52, 250], ["Pesto", 40, "g", "fridge", 45, 190],
  ["Chicken thighs", 600, "g", "freezer", 75], ["Turkey mince", 600, "g", "freezer", 60], ["Frozen peas", 750, "g", "freezer", 200], ["Frozen raspberries", 300, "g", "freezer", 220], ["Frozen spinach", 450, "g", "freezer", 190],
  ["Bread rolls", 6, "pc", "freezer", 55], ["Vanilla ice cream", 500, "ml", "freezer", 150],
  ["Rice", 800, "g", "pantry", 160], ["Pasta", 500, "g", "pantry", 200], ["Canned tomatoes", 1600, "g", "pantry", 300], ["Couscous", 500, "g", "pantry", 240], ["Kidney beans", 480, "g", "pantry", 400],
  ["Granola", 350, "g", "pantry", 120], ["Teriyaki sauce", 250, "ml", "pantry", 90], ["Soy sauce", 200, "ml", "pantry", 250], ["Honey", 250, "ml", "pantry", 330], ["Coconut milk", 400, "ml", "pantry", 210],
  ["Red curry paste", 110, "g", "pantry", 170], ["Toast slices", 12, "pc", "pantry", 33], ["Bananas", 5, "pc", "pantry", 30], ["Apples", 4, "pc", "pantry", 40], ["Onions", 5, "pc", "pantry", 46],
  ["Garlic cloves", 14, "pc", "pantry", 58], ["Potatoes", 700, "g", "pantry", 44], ["Cocoa powder", 120, "g", "pantry", 280], ["Cinnamon", 35, "g", "pantry", 400], ["Paprika powder", 40, "g", "pantry", 350],
  ["Salt", 400, "g", "pantry", 0], ["Tortilla chips", 150, "g", "pantry", 20], ["Oats", 200, "g", "pantry", 140, 1000], ["Olive oil", 150, "ml", "pantry", 365, 750], ["Protein powder", 160, "g", "pantry", 270, 900],
  ["Wraps", 4, "pc", "pantry", 37],
];
/* own lines of the shopping list: [name, amount, unit, ticked] */
const PV_SHOP = [["Milk", 2, "l"], ["Coffee", 500, "g"], ["Kitchen roll", 1, "pack"], ["Sparkling wine", 2, "pc"], ["Orange juice", 2, "l"], ["Bread", 1, "pc"], ["Mandarins", 1000, "g"], ["Dishwasher tabs", 1, "pack"], ["Toothpaste", 1, "pc"], ["Candles", 1, "pack"],
  ["Toilet paper", 1, "pack", 1], ["Kitchen towels", 1, "pack"], ["Sparkling water", 6, "l", 1]];
/* [day, name, amount, unit, cents] */
const PV_BUYS = [[5, "Rice", 1000, "g", 249], [5, "Pasta", 500, "g", 129], [5, "Olive oil", 750, "ml", 899], [11, "Protein powder", 900, "g", 2499], [11, "Oats", 1000, "g", 179], [11, "Frozen peas", 750, "g", 219],
  [16, "Milk", 1500, "ml", 195], [16, "Butter", 250, "g", 249], [16, "Turkey mince", 600, "g", 649], [22, "Chicken breast", 700, "g", 899], [22, "Greek yoghurt", 500, "g", 229], [22, "Eggs", 12, "pc", 399]];

const pvDate = (n) => lfAdd("2026-12-31", n - 31);

/* the two weeks as documents */
function pvWeeks() {
  const weeks = {};
  const week = (day) => (weeks["_mw_" + lfWeekKey(pvDate(day))] ||= { slots: {}, batches: {}, extra: [], have: {}, bought: {} });
  for (const [id, r, portions, day, done] of PV_COOK)
    week(day).batches["pv-b-" + id] = { recipe: "kn-pv-" + r, name: PV_RECIPES.find((x) => x[0] === r)[1], portions, d: pvDate(day), done: !!done, ...((id === "bolognese-21" || id === "chilli-23") && { frozen: true }) };
  const cooking = new Set();
  for (const [key, what] of Object.entries(PV_MEALS)) {
    const [day, meal] = key.split("."),
      [a, b] = [what].flat(),
      made = PV_COOK.some((x) => x[0] === a),
      slot = made ? { kind: cooking.has(a) ? "left" : "cook", batch: "pv-b-" + a, ...b } : { kind: a, ...(b && { note: b }) };
    cooking.add(a);
    /* everything before today, and today until now, is eaten */
    if (+day < 25 || (+day === 25 && (meal === "breakfast" || meal === "lunch"))) slot.ok = true;
    week(+day).slots[`${pvDate(+day)}.${meal}`] = slot;
  }
  return weeks;
}

/* lots and moves; a cooked batch holds what has not been eaten */
function pvStockTable(table, at) {
  const move = (lotId, q, why, ref, when = at) => {
    const id = "pv-m-" + Object.keys(table.moves).length;
    table.moves[id] = { id, lotId, q, why, ref, at: when, up: when };
    return id;
  };
  const lot = (id, x, q, why) => {
    table.lots[id] = { id, kind: "food", foodId: null, recipeId: null, loc: "pantry", bought: null, opened: null, cooked: null, frozen: null, n: null, ...x, at, up: at };
    move(id, q, why, id);
  };
  for (const [name, q, unit, loc, until, added] of PV_STOCK) {
    const id = "pv-l-" + name.toLowerCase().replace(/\W+/g, "-");
    const date = until ? { kind: until < 0 ? "use_by" : "best_before", d: pvDate(Math.abs(until)) } : { kind: "unknown", d: null };
    /* counted pieces, not packs */
    lot(id, { name, unit, loc, date, ...(unit === "pc" && { pack: false, unitFrom: "me" }), bought: "2026-12-22", frozen: loc === "freezer" ? "2026-12-16" : null }, added || q, "add");
    if (!added) continue;
    /* used up in two goes */
    const gone = added - q,
      half = Math.round(gone / 2);
    move(id, -half, "eat", "pv-used", pvMs("2026-12-21", "08:00"));
    move(id, half - gone, "cook", "pv-used", pvMs("2026-12-23", "18:00"));
  }
  return { move, lot };
}

const pvN = (est) => ({ kcal: null, fat: null, sat: null, carb: null, sugar: null, fibre: null, protein: null, salt: null, ...est });

/* what was eaten: the eaten meals of the plan, and a snack that was just noted */
function pvDiary(table, weeks, { move, lot }) {
  const times = { breakfast: "08:10", lunch: "12:45", snack: "16:00", dinner: "19:30" };
  const entry = (d, meal, x) => {
    const id = "pv-d-" + Object.keys(table.diary).length,
      at = pvMs(d, times[meal]);
    table.diary[id] = { id, d, meal, note: "", foodId: null, lotId: null, q: null, u: null, moveIds: [], n: pvN(), ...x, at, up: at };
    return id;
  };
  const batches = Object.assign({}, ...Object.values(weeks).map((w) => w.batches));
  for (const w of Object.values(weeks))
    for (const [slot, s] of Object.entries(w.slots).sort((a, b) => a[0].localeCompare(b[0]))) {
      if (!s.ok || s.kind === "none") continue;
      const [d, meal] = slot.split("."),
        b = batches[s.batch];
      if (!b) {
        entry(d, meal, { slot, name: s.note });
        continue;
      }
      const recipe = table.recipes[b.recipe.slice(3)],
        { kcal, protein, carb, fat } = recipe.est;
      /* what was cooked for several meals is stock, and eating takes from it */
      const lotId = b.portions > 2 ? "pv-l-" + s.batch.slice(5) : null;
      if (lotId && !table.lots[lotId])
        lot(lotId, { kind: "batch", recipeId: recipe.id, name: recipe.name, unit: "portion", loc: "freezer", date: { kind: "best_before", d: lfAdd(b.d, 90) }, cooked: b.d, frozen: b.d, n: pvN(recipe.est) }, b.portions, "cook");
      const id = entry(d, meal, { slot, name: recipe.name, recipeId: recipe.id, q: 1, u: "portion", n: pvN({ kcal, protein, carb, fat }) });
      if (lotId) Object.assign(table.diary[id], { lotId, moveIds: [move(lotId, -1, "eat", id, table.diary[id].at)] });
    }
  entry("2026-12-23", "snack", { name: "Christmas biscuits" });
}

/* the plan's lines, as op "shop.plan" of Morrow Table leaves them after the needs of lmvNeeds(), so that sending the week
   again would change nothing. A week takes from the stock what the weeks before have left. */
function pvPlanLines(table, weeks, recipes, at) {
  const items = {};
  wfSummary(table, Date.now(), lfToday()).stock.forEach((x, i) => {
    if (x.kind !== "batch") items["table " + i] = { n: x.name, q: x.q, u: x.u, at: lfToday(), exp: x.date?.d };
  });
  const before = [];
  for (const [id, week] of Object.entries(weeks).sort((a, b) => a[0].localeCompare(b[0]))) {
    const k = id.slice(4);
    let n = 0;
    for (const x of lmShopping(week, recipes, lmReserve({ items }, before, recipes)).flatMap((g) => g.items))
      for (const a of x.buy) {
        const u = a.q === null ? null : LMV_UNITS[a.u] || null,
          q = u ? a.q : null,
          key = `${x.key}|${a.u}`,
          lineId = `plan:${k}:${key}:0`;
        table.shop[lineId] = { id: lineId, name: x.n, foodId: null, q, u, aisle: "", need: x.from, src: "recipe", checked: false, bought: false, plan: { k, key, q, u }, at, up: at };
        n++;
      }
    week.list = { at: pvMs("2026-12-25", "09:00"), n };
    before.push(week);
  }
}

function pvFood(docs, at) {
  const table = { foods: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, diary: {} },
    recipes = [];
  for (const [id, name, serves, active, total, keeps, [kcal, protein, fat], tags, fav, list, how, note] of PV_RECIPES) {
    const est = { kcal, protein, carb: Math.round((kcal - 4 * protein - 9 * fat) / 4), fat },
      own = { name, serves, active, total, keeps, tags: tags.split(" ").map((t) => t.replaceAll("-", " ")), fav: !!fav, note, est },
      steps = how.split(/(?<=\.) /),
      ing = list.split("; ").map((line) => {
        const [, n, q, u] = line.match(/^(.+) ([\d.]+) (\w+)$/);
        return { n, q: +q, u };
      });
    const doc = { ...own, steps: steps.join("\n"), ing: ing.map((i) => ({ ...i, u: i.u === "pc" ? "pcs" : i.u, aisle: lmAisle(i.n) })) };
    docs.set("_mr_kn-pv-" + id, doc);
    recipes.push({ ...doc, id: "kn-pv-" + id });
    table.recipes["pv-" + id] = { id: "pv-" + id, ...own, steps, ing: ing.map((i) => ({ ...i, aisle: "", foodId: null })), at, up: at };
  }
  const weeks = pvWeeks(),
    stock = pvStockTable(table, at);
  pvDiary(table, weeks, stock);
  pvPlanLines(table, weeks, recipes, at);
  PV_SHOP.forEach(([name, q, u, ticked], i) => (table.shop["pv-s-" + i] = { id: "pv-s-" + i, name, foodId: null, q, u, aisle: "", need: [], src: "me", checked: !!ticked, bought: false, at: at + i, up: at + i }));
  PV_BUYS.forEach(([day, name, q, u, cents], i) => (table.buys["pv-buy-" + i] = { id: "pv-buy-" + i, name, foodId: null, q, u, cents, store: "Corner Market", d: pvDate(day), itemId: null, at: pvMs(pvDate(day), "17:30"), up: pvMs(pvDate(day), "17:30") }));
  const profile = { name: "", track: "macros", targets: { kcal: 2300, protein: 160, carb: 240, fat: 75 } };
  localStorage.setItem("kogsnutrition-v1", JSON.stringify({ v: 1, rev: 1, profile, ...table }));
  docs.set("_wn", wfSummary(table, Date.now(), lfToday()));
  for (const [id, week] of Object.entries(weeks)) docs.set(id, week);
}
