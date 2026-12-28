// The Life meals engine (src/js/life-meal-core.js) without a page: plain data in, figures out.
// Run: node tests/life-meal.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const names = 'lmKey,lmUnit,lmParseIng,lmQty,lmAisle,lmPortions,lmShopping,lmReserve,lmSuggest,lmLeft,lmCovered,lmCounts,' +
  'LM_AISLES';
const core = read('life-meal-core.js').split('/*LM-CORE-START*/')[1].split('/*LM-CORE-END*/')[0];
const L = new Function(read('life-core.js') + core + ';return {' + names + '}')();
const eq = assert.deepStrictEqual;
const at = (d, h = 12) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h).getTime();
const flat = (groups) => Object.fromEntries(groups.flatMap((g) => g.items).map((i) => [i.key, i]));
const g = (q) => ({ q, u: 'g' });
const ml = (q) => ({ q, u: 'ml' });
const pcs = (q) => ({ q, u: 'pcs' });
const some = { q: null, u: '' };

/* units, keys, parsing, display, aisles */
eq(L.lmUnit(1.2, 'kg'), g(1200));
eq(L.lmUnit('1,5', 'l'), ml(1500));
eq(L.lmUnit(2, 'EL'), ml(30));
eq(L.lmUnit(1, 'TL'), ml(5));
eq(L.lmUnit(3, 'dag'), g(30));
eq(L.lmUnit(2, 'Stk.'), pcs(2));
eq(L.lmUnit(2, ''), pcs(2));
eq(L.lmUnit(2, 'Dosen'), { q: 2, u: 'can' });
eq(L.lmUnit(undefined, ''), some);
eq(L.lmUnit(1, 'constructor'), { q: 1, u: 'constructor' });
for (const [a, b] of [['Tomato', 'tomatoes'], ['Tomate', 'Tomaten'], ['egg', 'Eggs'], ['Ei', 'Eier'],
  ['berry', 'Berries'], ['red  onion', 'Red Onions']]) eq(L.lmKey(a), L.lmKey(b), a);
eq(L.lmKey('hummus'), 'hummus');
for (const [line, n, q, u] of [['200 g rice', 'rice', 200, 'g'], ['200g rice', 'rice', 200, 'g'],
  ['2 EL Öl', 'Öl', 2, 'el'], ['1/2 onion', 'onion', 0.5, ''], ['1½ l Milch', 'Milch', 1.5, 'l'],
  ['1,5 kg Kartoffeln', 'Kartoffeln', 1.5, 'kg'], ['1 1/2 cups of flour', 'flour', 1.5, 'cup'], ['salt', 'salt', null, ''],
  ['Milch 1 l', 'Milch', 1, 'l'], ['2-3 onions', 'onions', 3, ''], ['1 lemon', 'lemon', 1, ''], ['7up', '7up', null, ''],
  ['1.000 g Mehl', 'Mehl', 1000, 'g'], ['1.250 kg flour', 'flour', 1.25, 'kg'],
  ['- 2 Dosen Tomaten', 'Tomaten', 2, 'can']]) eq(L.lmParseIng(line), { n, q, u }, line);
eq(L.lmParseIng('  '), null);
eq(L.lmParseIng('200 g'), null);
eq([g(1200), ml(1500), pcs(0.5), pcs(1.5), pcs(3), g(333.333), { q: 2, u: 'can' }, some].map(L.lmQty),
  ['1.2 kg', '1.5 l', '½', '1½', '3', '333 g', '2 can', 'some']);
for (const [n, aisle] of [['Tomatoes', 'produce'], ['Kirschtomaten', 'produce'], ['Milch', 'dairy'], ['eggs', 'dairy'],
  ['eggplant', 'other'], ['coconut milk', 'dry goods'], ['chicken breast', 'meat & fish'], ['Vollkornbrot', 'bakery'],
  ['rice', 'dry goods'], ['frozen peas', 'frozen'], ['orange juice', 'drinks'], ['Spülmittel', 'household'],
  ['steak', 'other'], ['cream', 'dairy'], ['ice cream', 'frozen'], ['Schwein', 'meat & fish'],
  ['Olivenöl', 'dry goods']]) eq(L.lmAisle(n), aisle, n);

/* shopping: scaling, adding up, g and ml apart, missing quantities */
const recipes = new Map([
  ['a', { name: 'Soup', serves: 2, total: 30, keeps: 3, tags: ['vegetarian'],
    ing: [{ n: 'Tomato', q: 2, u: '' }, { n: 'flour', q: 100, u: 'g' }, { n: 'salt' }, { n: 'milk', q: 100, u: 'ml' }] }],
  ['b', { name: 'Stew', serves: 4, total: 60, fav: true, tags: ['batch'],
    ing: [{ n: 'tomatoes', q: 4, u: 'pcs' }, { n: 'Flour', q: 0.5, u: 'kg' }, { n: 'Flour', q: 50, u: 'ml' },
      { n: 'salt', q: null }, { n: 'milk', q: 1, u: 'dl' }, { n: 'peanut butter' }] }]]);
const week = { batches: { b1: { recipe: 'a', portions: 4, d: '2027-03-02' }, b2: { recipe: 'b', portions: 4 } } };
let shop = flat(L.lmShopping(week, recipes, null, '2027-03-01'));
eq(shop.tomato.need, [pcs(8)]);
eq(shop.tomato.from, ['Soup', 'Stew']);
eq(shop.flour.need, [g(700), ml(50)]);
eq(shop.flour.buy, [g(700), ml(50)]);
eq(shop.milk.buy, [ml(300)]);
eq(shop.salt.need, [some]);
eq(L.lmShopping(week, recipes).map((x) => x.aisle), ['produce', 'dairy', 'dry goods']);
eq(flat(L.lmShopping(week, Object.fromEntries(recipes))).tomato.need, [pcs(8)]);
/* done batches, unknown recipes and zero portions need nothing */
eq(L.lmShopping({ batches: { x: { recipe: 'a', portions: 2, done: true }, y: { recipe: 'no', portions: 2 },
  z: { recipe: 'a', portions: 0 } } }, recipes), []);

/* pantry: only recent stock is subtracted, the rest is flagged */
const pantry = { items: {
  flour: { n: 'Flour', q: 1, u: 'kg', at: '2027-02-28' },
  milk: { n: 'milk', q: 1, u: 'l', at: '2027-02-14' },
  tomato: { n: 'Tomatoes', q: 3, u: '', at: at('2027-02-15') },
  salt: { n: 'salt', at: '2027-02-28' },
} };
shop = flat(L.lmShopping(week, recipes, pantry, '2027-03-01'));
eq(shop.flour.buy, [ml(50)], 'grams of stock never cover millilitres');
eq([shop.flour.have, shop.flour.uncertain], [[g(1000)], false]);
eq(shop.milk.buy, [ml(300)], '15 days old');
eq([shop.milk.have, shop.milk.uncertain, shop.milk.stock], [[], true, [{ q: 1000, u: 'ml', at: '2027-02-14' }]]);
eq(shop.tomato.buy, [pcs(5)], '14 days old still counts');
eq(shop.salt.buy, []);
const expired = { items: { milk: { n: 'milk', q: 1, u: 'l', at: '2027-03-01', exp: '2027-02-27' } } };
eq(flat(L.lmShopping(week, recipes, expired, '2027-03-01')).milk.uncertain, true);
/* ticked, bought, extras (stock is not taken off what the user adds by hand) */
shop = flat(L.lmShopping({ ...week, have: { tomato: true }, bought: { milk: true },
  extra: [{ n: 'Flour', q: 200, u: 'g' }, { n: 'sponge', q: 1 }] }, recipes, pantry, '2027-03-01'));
eq([shop.tomato.buy, shop.tomato.ticked, shop.milk.bought], [[], true, true]);
/* bought for one dish, then a second one is added; then the first one is cooked */
const rice = { r: { name: 'Rice', serves: 2, ing: [{ n: 'rice', q: 200, u: 'g' }, { n: 'salt', q: null, u: '' }] } };
const dish = (done) => ({ recipe: 'r', portions: 2, d: '2027-03-01', done });
const buyRice = (batches) => flat(L.lmShopping({ batches, bought: { rice: [g(200)], salt: [some] } }, rice, null, '2027-03-01'));
let list = buyRice({ a: dish() });
eq([list.rice.bought, list.salt.bought], [true, true]);
list = buyRice({ a: dish(), b: dish() });
eq([list.rice.bought, list.rice.buy, list.salt.bought], [false, [g(200)], true]);
list = buyRice({ a: dish(true), b: dish() });
eq([list.rice.bought, list.rice.buy], [false, [g(200)]]);
eq(shop.flour.buy, [ml(50), g(200)]);
eq([shop.sponge.aisle, shop.sponge.extra, shop.sponge.buy], ['household', true, [pcs(1)]]);
eq(flat(L.lmShopping({ extra: [{ n: 'constructor' }] }, recipes)).constructor.ticked, false);

/* portions: one batch over several days and into the next week */
const cook = (batch, extra) => ({ kind: 'cook', batch, ...extra });
const left = (batch, extra) => ({ kind: 'left', batch, ...extra });
const w1 = { batches: { s: { recipe: 'a', name: 'Soup', portions: 4, d: '2026-12-30', done: true } },
  slots: { '2026-12-30.dinner': cook('s', { ok: true, bal: true }), '2027-01-01.lunch': left('s') } };
const w2 = { slots: { '2027-01-04.dinner': left('s') } };
const p = (weeks) => L.lmPortions(weeks)[0];
const figures = (x) => [x.made, x.planned, x.eaten, x.left, x.over];
eq(figures(p(w1)), [4, 2, 1, 2, 0]);
eq(figures(p([w1, w2])), [4, 3, 1, 1, 0]);
/* a cancelled meal returns the portion, it never adds one */
for (const cancelled of [{ kind: 'out', batch: 's' }, { kind: 'none' }, null]) {
  const w = { ...w1, slots: { ...w1.slots, '2027-01-01.lunch': cancelled } };
  eq(figures(p([w, w2])), [4, 2, 1, 2, 0]);
}
/* more planned than made */
const many = { slots: Object.fromEntries([5, 6, 7].map((d) => ['2027-01-0' + d + '.lunch', left('s')])) };
eq(figures(p([w1, w2, many])), [4, 6, 1, 0, 2]);

/* Morrow meal integrity acceptance cases: C01–C03 and composed, optional, and multi-course meals */
{
  const people = { ...w1, slots: {
    '2026-12-30.dinner': cook('s', { n: 2 }),
    '2027-01-01.lunch': left('s', { n: 2 }),
  } };
  eq(figures(p(people)), [4, 4, 0, 0, 0], 'C01: people eating are distinct from portions made');
  eq(figures(p([people, w2])), [4, 5, 0, 0, 1], 'C01: repeated meals preserve each slot person count');

  const cooked = L.lmCounts([{ batches: {
    reserved: { recipe: 'a', portions: 2, d: '2026-12-25', done: true, origin: 'stock' },
    prepared: { recipe: 'a', portions: 2, d: '2026-12-25', done: true, origin: 'cooked', completedAt: '2026-12-26' },
  } }]);
  eq(cooked.filter((x) => x.match === 'prep').map((x) => [x.ref, x.d]), [['prepared', '2026-12-26']], 'C02: reservations are not cooking events');

  const food = new Map([
    ['broth', { id: 'broth', name: 'Rindsuppe', serves: 4, ing: [{ n: 'beef bones', q: 1, u: 'kg' }] }],
    ['goulash', { id: 'goulash', name: 'Rindsgulasch', serves: 4, ing: [{ n: 'beef', q: 800, u: 'g' }],
      components: [{ recipe: 'broth', portions: 4 }] }],
    ['roast', { id: 'roast', name: 'Schweinsbraten', serves: 4, ing: [{ n: 'pork', q: 1200, u: 'g' }],
      components: [{ recipe: 'gravy', portions: 4 }, { recipe: 'dumplings', portions: 2 }] }],
    ['gravy', { id: 'gravy', name: 'Gravy', serves: 2, ing: [{ n: 'stock', q: 250, u: 'ml' }] }],
    ['dumplings', { id: 'dumplings', name: 'Dumplings', serves: 4, ing: [{ n: 'flour', q: 100, u: 'g' }] }],
    ['dough', { id: 'dough', name: 'Pizza base', serves: 2, ing: [{ n: 'flour', q: 300, u: 'g' }] }],
    ['margherita', { id: 'margherita', name: 'Margherita topping', serves: 1, ing: [{ n: 'tomatoes', q: 100, u: 'g' }] }],
    ['salami', { id: 'salami', name: 'Salami topping', serves: 1, ing: [{ n: 'salami', q: 80, u: 'g' }] }],
    ['pizza', { id: 'pizza', name: 'Pizza variants', serves: 2, components: [
      { recipe: 'dough', portions: 2 }, { recipe: 'dough', portions: 2 },
      { recipe: 'margherita', portions: 1 }, { recipe: 'salami', portions: 1 },
    ] }],
    ['steak', { id: 'steak', name: 'Steak', serves: 2, ing: [{ n: 'steak', q: 300, u: 'g' }] }],
    ['lobster', { id: 'lobster', name: 'Lobster', serves: 2, ing: [{ n: 'lobster', q: 1, u: 'pcs' }] }],
    ['surf', { id: 'surf', name: 'Surf & Turf', serves: 2, components: [
      { recipe: 'steak', portions: 2, optional: true, selected: true },
      { recipe: 'lobster', portions: 2, optional: true, selected: false },
    ] }],
    ['oysters', { id: 'oysters', name: 'Oysters', serves: 2, ing: [{ n: 'oysters', q: 6, u: 'pcs' }] }],
    ['tiramisu', { id: 'tiramisu', name: 'Tiramisu', serves: 2, ing: [{ n: 'mascarpone', q: 250, u: 'g' }] }],
  ]);
  const needs = (batches, slots = {}) => flat(L.lmShopping({ batches, slots }, food, null, '2026-12-27'));
  const goulash = needs({ stew: { recipe: 'goulash', portions: 4 } });
  eq([goulash['beef bone'].need, goulash.rindsuppe], [[g(1000)], undefined], 'C04: nested homemade broth resolves once to its ingredients');
  const roast = needs({ roast: { recipe: 'roast', portions: 8 } });
  eq([roast.pork.need, roast.stock.need, roast.flour.need], [[g(2400)], [ml(1000)], [g(100)]], 'C05: each Schweinsbraten component scales independently');
  const pizza = needs({ pizza: { recipe: 'pizza', portions: 2 } });
  eq([pizza.flour.need, pizza.tomato.need, pizza.salami.need], [[g(600)], [g(100)], [g(80)]], 'C06: shared pizza base is aggregated once at its total portions');
  const surf = needs({ surf: { recipe: 'surf', portions: 2 } });
  eq([surf.steak.need, surf.lobster], [[g(300)], undefined], 'C07: only selected optional Surf & Turf components count');
  const courses = needs({ oyster: { recipe: 'oysters', portions: 2 } }, {
    '2026-12-28.dinner': { kind: 'cook', batch: 'oyster', courses: [{ recipe: 'tiramisu', name: 'Tiramisu', portions: 2 }] },
  });
  eq([courses.oyster.need, courses.mascarpone.need], [[pcs(6)], [g(250)]], 'C08: distinct dinner courses share one slot');
  const eaten = needs({ oyster: { recipe: 'oysters', portions: 2, done: true } }, {
    '2026-12-28.dinner': { kind: 'cook', batch: 'oyster', ok: true, courses: [{ recipe: 'tiramisu', name: 'Tiramisu', portions: 2 }] },
  });
  eq([eaten.mascarpone], [undefined], 'a course of an eaten meal is not bought again');
}

/* C03: the shared meal view overlays the current diary, and meal-goal cache follows it immediately */
{
  const source = read('life-store.js'),
    entryStart = source.indexOf('function lfMealEntries'),
    entriesEnd = source.indexOf('\nfunction lfEntries', entryStart),
    statsStart = source.indexOf('function lfStatsOf'),
    statsEnd = source.indexOf('\n/* planned sessions;', statsStart);
  let logged = false;
  const slot = '2027-01-02.dinner',
    weeks = () => [{ slots: { [slot]: { kind: 'cook', batch: 'meal', ...(logged ? { ok: true, log: true } : {}) } } }],
    goal = { id: 'home', source: { type: 'meals', match: 'home' } },
    lf = { goals: new Map([['home', goal]]), cache: new Map() };
  const store = new Function(
    'lf', 'lmCounts', 'lmvWeeks', 'lfDocs', 'lfStats', 'lfModes',
    `${source.slice(entryStart, entriesEnd)}
     function lfEntries(goal) { return lfMealEntries(goal); }
     ${source.slice(statsStart, statsEnd)}
     return { lfMealEntries, lfStatsOf };`,
  )(lf, L.lmCounts, weeks, () => [], (_goal, entries) => entries.map((x) => x.id), () => []);
  const count = () => store.lfStatsOf('home');
  eq(count(), [], 'before diary log');
  logged = true;
  eq(count(), ['home:' + slot], 'diary log counts once');
  logged = false;
  eq(count(), [], 'deleting diary entry removes its overlay');
  logged = true;
  eq(count(), ['home:' + slot], 'relogging restores the metric');
}

/* leftovers: use by only with a keeps value, week over New Year */
let [l] = L.lmLeft([w1, w2], '2027-01-01', recipes);
eq([l.left, l.free, l.useBy, l.past, l.note], [3, 1, '2027-01-02', false, '']);
eq(l.next, ['2027-01-01.lunch', '2027-01-04.dinner']);
eq(l.late, ['2027-01-04.dinner']);
eq(L.lmLeft(w1, '2027-01-03', recipes)[0].past, true);
[l] = L.lmLeft(w1, '2027-01-01', new Map([['a', { name: 'Soup' }]]));
eq([l.useBy, l.past, l.note], [null, false, 'check yourself']);
eq(L.lmLeft({ batches: { f: { portions: 2, d: '2027-03-05' } } }, '2027-03-01'), [], 'not cooked yet');
eq(L.lmLeft({ batches: { f: { portions: 2, d: '2027-03-01' } } }, '2027-03-02')[0].cooked, false);

/* suggestions: avoid words are hard, the rest ranks */
const ids = (opts) => L.lmSuggest(recipes, opts).map((x) => x.id);
eq(ids(), ['b', 'a']);
eq(ids({ avoid: ['Peanut'] }), ['a']);
eq(ids({ avoid: ['nuts'] }), ['a']);
eq(ids({ avoid: ['vegetarian'] }), ['b']);
eq(ids({ avoid: ['tomatoes'] }), []);
eq(ids({ avoid: ['stew'] }), ['a']);
const one = (n, avoid) => L.lmSuggest([{ id: 1, name: 'x', ing: [{ n }] }], { avoid: [avoid] }).length;
eq([one('Reis', 'Ei'), one('Eier', 'Ei'), one('Rührei', 'Ei'), one('Haselnüsse', 'Nuss'), one('eggs', 'egg')],
  [1, 0, 0, 0, 0]);
const fast = L.lmSuggest(recipes, { maxMin: 40, tags: ['vegetarian'], recent: ['b'], pantry, today: '2027-03-01' });
eq(fast.map((x) => [x.id, x.fits]), [['a', true], ['b', false]]);
assert.ok(fast[0].reasons.includes('uses 3 ingredients you have'), fast[0].reasons.join());
assert.ok(fast[1].reasons.includes('cooked recently'));

/* calendar meals */
const ev = (id, d, h, name, kind = 'event') => ({ id, s: at(d, h), name, kind });
const events = [ev(1, '2026-12-28', 19, 'Family dinner'), ev(2, '2026-12-29', 12, 'Essen mit Team'),
  ev(3, '2027-01-03', 19, 'Abendessen'), ev(4, '2027-01-04', 19, 'Dinner'), ev(5, '2026-12-30', 9, 'Interessen messen'),
  ev(6, '2026-12-30', 17, 'Cook dinner'), ev(7, '2026-12-31', 0, 'Dinner', 'allday'),
  ev(8, '2027-01-01', 12, 'Lunch')];
eq(L.lmCovered('2026-12-28', events, { slots: { '2027-01-01.lunch': { kind: 'cook' } } }).map((c) => c.slot),
  ['2026-12-28.dinner', '2026-12-29.lunch', '2027-01-03.dinner']);

/* counts: one per slot, also when a slot is in two documents */
const counts = L.lmCounts([w1, w1, { slots: { '2027-01-02.lunch': { kind: 'out', ok: true, bal: true },
  '2027-01-02.dinner': { kind: 'cook', bal: true } } }]);
eq(counts.map((c) => c.match + ' ' + c.d).sort(),
  ['balanced 2026-12-30', 'balanced 2027-01-02', 'home 2026-12-30', 'prep 2026-12-30']);

/* empty data */
for (const empty of [undefined, null, {}, []]) {
  eq(L.lmPortions(empty), []);
  eq(L.lmShopping(empty, empty, empty), []);
  eq(L.lmSuggest(empty), []);
  eq(L.lmLeft(empty, '2027-01-01'), []);
  eq(L.lmCounts(empty), []);
}
eq(L.lmCovered('2027-01-04', undefined), []);

// what an earlier week still needs is not at home for the next one
{
  const pantry = { items: { rice: { n: 'Rice', q: 500, u: 'g' }, salt: { n: 'Salt', q: null } } },
    r = { pilaf: { name: 'Pilaf', serves: 2, ing: [{ n: 'rice', q: 200, u: 'g' }, { n: 'salt', q: 5, u: 'g' }] } },
    left = (batch) => L.lmReserve(pantry, [{ batches: { b: { recipe: 'pilaf', portions: 4, ...batch } } }], r).items.rice.q;
  eq([left({}), left({ done: true }), left({ portions: 10 })], [100, 500, 0]);
  eq(pantry.items.rice.q, 500);
}

console.log('ok life-meal');
