// Reading a KogsNutrition backup (src/js/ws-food-core.js) without a page. Made-up data only.
// Run: node tests/ws-food.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { file, at } = require('./ui/ws-food-data.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const core = (f, mark) => read(f).split(`/*${mark}-CORE-START*/`)[1].split(`/*${mark}-CORE-END*/`)[0];
const F = new Function(read('life-core.js') + core('life-meal-core.js', 'LM') + core('ws-food-core.js', 'WF') +
  ';return {wfParse,wfSummary,wfStock,wfRecipes,wfRecipeDiff,wfDecode}')();
const eq = assert.deepStrictEqual;
const names = (list) => list.map((x) => x.name);

/* errors, never a throw */
const error = (text) => { const r = F.wfParse(text); assert.strictEqual(r.ok, false, String(text).slice(0, 80)); return r.error; };
assert.match(error('{"app":"Kogs'), /not JSON/);
assert.match(error('[1]'), /not a Morrow Table backup/);
assert.match(error('null'), /not a Morrow Table backup/);
assert.match(error('{"app":"Other","v":1}'), /not a Morrow Table backup/);
assert.match(error(JSON.stringify(file({ v: 2 }))), /newer/);
for (const bad of [{ v: 0 }, { at: 'x' }, { at: 1e300 }, { state: null }, { state: { lots: [], moves: {} } },
  { state: { lots: {}, moves: {}, shop: 'x' } }]) assert.match(error(JSON.stringify(file(bad))), /damaged/);
assert.match(error(' '.repeat(8 * 1024 * 1024 + 1)), /too large/);
assert.match(error(undefined), /could not be read/);

/* the summary */
const r = F.wfParse(JSON.stringify(file())), s = r.summary;
assert.ok(r.ok);
eq([r.at, s.v, s.at, s.recipes], [at, 3, at, 2]);
eq(s.stock.find((x) => x.name === 'Milk'),
  { name: 'Milk', q: 750, u: 'ml', loc: 'fridge', kind: 'food', date: { kind: 'use_by', d: '2026-12-23' } });
assert.ok(!names(s.stock).includes('Empty jar'), 'used up stock is left out');
eq(s.stock.find((x) => x.name === 'Salt').date, null);
eq(names(s.shop), ['Apples', 'Bread']);
eq(s.shop[0], { name: 'Apples', q: 6, u: 'pc', aisle: 'produce', checked: false });
eq(s.shop[1], { name: 'Bread', q: null, u: '', aisle: 'bakery', checked: true });
eq(s.logged, { from: '2026-12-16', to: '2026-12-22', days: 3 });
assert.doesNotMatch(JSON.stringify(s), /Secret cake|kcal|4321/);
eq(F.wfSummary({ lots: {}, moves: {} }, at, '2026-12-22').logged, null, 'no diary is unknown, not 0');

/* hostile content */
const odd = F.wfParse(JSON.stringify(file({ state: {
  lots: { a: null, b: 7, c: { id: 'c', name: 'x'.repeat(500), unit: {}, loc: 'moon', date: { kind: 'use_by', d: '2026-13-40' } } },
  moves: { m: { lotId: 'c', q: 1 }, n: { lotId: 'c', q: '5' }, o: 3 }, shop: { s: { name: 5, bought: false } },
  recipes: { z: { name: 'R', ing: 'no', tags: [1, 't'], serves: '4', steps: {} } } } })));
eq(odd.summary.stock, [{ name: 'x'.repeat(120), q: 1, u: '', loc: null, kind: 'food', date: null }]);
eq(odd.summary.shop, []);
eq(odd.recipes[0].data, { name: 'R', serves: null, active: null, total: null, keeps: null, tags: ['t'], ing: [], steps: '',
  fav: false, note: '' });
const many = { lots: {}, moves: {}, shop: {}, recipes: {} };
for (let i = 0; i < 450; i++) {
  many.lots['l' + i] = { id: 'l' + i, name: 'L' + i };
  many.moves['m' + i] = { lotId: 'l' + i, q: 1 };
  many.shop['s' + i] = { name: 'S' + i, bought: false };
  many.recipes['r' + i] = { name: 'R' + i };
}
const big = F.wfSummary(many, at, '2026-12-22');
eq([big.stock.length, big.shop.length, big.recipes, F.wfRecipes(many).length], [400, 200, 300, 300]);

/* departments of KogsNutrition become aisles; without a known one the name decides */
const aisles = (list) => F.wfSummary({ lots: {}, moves: {}, shop: Object.fromEntries(list.map(([aisle, name], i) =>
  ['s' + i, { name, aisle, bought: false }])) }, at, '2026-12-22').shop.map((x) => x.aisle);
eq(aisles([['Fruit & vegetables', 'X'], ['Bread & bakery', 'X'], ['Dairy & eggs', 'X'], ['Meat & sausage', 'X'], ['Fish', 'X'],
  ['Frozen', 'X'], ['Pasta, rice & grains', 'X'], ['Cans & jars', 'X'], ['Spices, oil & sauces', 'X'], ['Breakfast & baking', 'X'],
  ['Sweets & snacks', 'X'], ['Drinks', 'X'], ['Household & care', 'X']]),
['produce', 'bakery', 'dairy', 'meat & fish', 'meat & fish', 'frozen', 'dry goods', 'dry goods', 'dry goods', 'dry goods',
  'dry goods', 'drinks', 'household']);
eq(aisles([['', 'Milch'], ['Meat & fish', 'Lachs'], ['My shelf', 'Bananen'], [null, 'Xyz'], ['constructor', 'Xyz']]),
  ['dairy', 'meat & fish', 'produce', 'other', 'other']);

/* the days something was bought on, twelve weeks back, each once */
const buys = (...days) => F.wfSummary({ lots: {}, moves: {}, buys: Object.fromEntries(days.map((d, i) => ['b' + i, { d }])) }, at, '2026-12-22').bought;
eq(buys('2026-12-19', '2026-12-12', '2026-12-19', '2026-01-03', '2026-12-30', 'x', null), ['2026-12-12', '2026-12-19']);
eq(s.bought, []);

/* nutrients of a portion, only when every amount is known */
const foods = { f1: { per: 'g', n: { kcal: 26, protein: 1 } }, f2: { per: 'g', n: { kcal: 40, protein: 1.1 }, piece: { q: 100, u: 'g' } } };
const portion = (ing, more = {}) => F.wfRecipes({ foods: { ...foods, ...more }, recipes: { r: { name: 'R', serves: 2, ing } } })[0].n;
eq(portion([{ n: 'pumpkin', q: 1, u: 'kg', foodId: 'f1' }, { n: 'onion', q: 1, u: 'pc', foodId: 'f2' }]), { kcal: 150, protein: 6 });
eq(portion([{ n: 'pumpkin', q: 800, u: 'g', foodId: 'f1' }, { n: 'salt', q: null, u: '', foodId: '' }]), { kcal: 104, protein: 4 }, 'salt to taste does not count');
for (const bad of [{ n: 'onion', q: 1, u: 'pc' }, { n: 'pumpkin', q: 1, u: 'pc', foodId: 'f1' }, { n: 'x', q: 1, u: 'ml', foodId: 'f1' }, { n: 'x', q: 5, u: 'g', foodId: 'constructor' }, { n: 'x', q: 5, u: 'g', foodId: 'loop' }])
  eq(portion([{ n: 'pumpkin', q: 800, u: 'g', foodId: 'f1' }, bad], { loop: { per: 'g', n: { kcal: null } } }), null);

/* groups are judged on the day they are shown */
const g = F.wfStock(s, '2026-12-22');
eq(names(g.soon), ['Milk', 'Yoghurt', 'Chili']);
eq(names(g.check), ['Cheese']);
eq(names(g.blocked), ['Minced meat']);
eq(names(g.portions), ['Chili']);
eq(names(g.rest), ['Rice', 'Salt']);
const later = F.wfStock(s, '2026-12-30');
eq(names(later.blocked), ['Minced meat', 'Milk']);
eq(names(later.check), ['Cheese', 'Yoghurt', 'Chili']);
eq(names(later.portions), ['Chili']);

/* recipes */
const [soup, toast] = r.recipes;
eq([soup.tid, soup.n, toast.tid], ['r1', null, 'r 2']);
eq([soup.id, soup.data.steps, soup.data.ing[1], soup.data.ing[0].aisle],
  ['_mr_kn-r1', 'Fry.\nSimmer.', { n: 'onion', q: 1, u: 'pcs', aisle: 'produce' }, 'produce']);
assert.match(toast.id, /^_mr_kn-r-2-[a-z0-9]+$/);
const diff = (stored) => {
  const d = F.wfRecipeDiff(r.recipes, new Map(stored));
  return [d.fresh.map((x) => x.id), d.changed.map((x) => x.id), d.same.map((x) => x.id)];
};
eq(diff([]), [[soup.id, toast.id], [], []]);
eq(diff([[soup.id, { ...soup.data, fav: true, note: 'mine' }]]), [[toast.id], [], [soup.id]]);
const edited = F.wfRecipeDiff(r.recipes, new Map([[soup.id, { ...soup.data, serves: 6, fav: true, note: 'mine' }]]));
eq([edited.changed[0].data.serves, edited.changed[0].data.fav, edited.changed[0].data.note], [4, true, 'mine']);
eq(diff([['_mr_r1', soup.data]]), [[toast.id], [], ['_mr_r1']]);
console.log('ok ws-food');

/* the file as it is kept in the Google Sheet */
const { rows } = require('./ui/ws-food-data.js');
eq([F.wfDecode(undefined), F.wfDecode([]), F.wfDecode([['']])], [null, null, null]);
const sheet = F.wfDecode(rows(file(), 7, 100));
eq([sheet.ok, sheet.rev, F.wfParse(sheet.text).at], [true, 7, at]);
eq(F.wfDecode([...rows(file(), 7, 100), [], ['']]).ok, true, 'empty rows behind it');
for (const cut of [rows(file(), 7, 100).slice(0, -1), [['x']], [['{}']], [['5']], [['{"rev":1,"len":0,"parts":0}']]])
  assert.match(F.wfDecode(cut).error, /incomplete/);
console.log('ok ws-food sheet');
