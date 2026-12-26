/* ---- Single foods for a snack: planned and shopped like a dish, without anybody writing a recipe ----
   They only exist here (food: true). They are never stored as recipes and never sent to Morrow Table's recipes; what is
   missing of them goes on the shopping list like any other ingredient. No nutrition values: nobody looked them up. */
const MF_FOODS = [
  ["apple", "Apple", [["Apples", 1, "pcs", "produce"]]],
  ["banana", "Banana", [["Bananas", 1, "pcs", "produce"]]],
  ["berries", "Berries", [["Berries", 125, "g", "produce"]]],
  ["cottage", "Cottage cheese and berries", [["Cottage cheese", 200, "g", "dairy"], ["Berries", 100, "g", "produce"]]],
  ["skyr", "Skyr", [["Skyr", 200, "g", "dairy"]]],
  ["yoghurt", "Yoghurt", [["Yoghurt", 180, "g", "dairy"]]],
  ["shake", "Protein shake", [["Protein powder", 30, "g", "dry goods"], ["Milk", 300, "ml", "dairy"]]],
  ["bar", "Protein bar", [["Protein bars", 1, "pcs", "dry goods"]]],
  ["nuts", "Nuts", [["Nuts", 30, "g", "dry goods"]]],
  ["veg", "Carrots and hummus", [["Carrots", 2, "pcs", "produce"], ["Hummus", 50, "g", "dairy"]]],
].map(([id, name, ing]) => ({
  ...{ id: "food-" + id, name, food: true, serves: 1, active: 0, total: 0, keeps: null, fav: false, note: "", steps: "" },
  tags: ["snack"],
  ing: ing.map(([n, q, u, aisle]) => ({ n, q, u, aisle })),
})); // prettier-ignore
