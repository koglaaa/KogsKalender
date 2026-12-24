// A made-up KogsNutrition backup, saved on 22.12.2026 at 12:00 (Vienna).
const at = +new Date('2026-12-22T12:00:00+01:00');
function file(over = {}) {
  const lots = {}, moves = {};
  const lot = (id, name, q, unit, loc, kind, d, more = {}) => {
    lots[id] = { id, kind: 'food', name, unit, loc, date: { kind, d }, ...more };
    moves['m' + id] = { id: 'm' + id, lotId: id, q, why: 'add' };
  };
  lot('a', 'Milk', 1000, 'ml', 'fridge', 'use_by', '2026-12-23');
  moves.used = { id: 'used', lotId: 'a', q: -250, why: 'eat' };
  lot('b', 'Yoghurt', 2, 'pc', 'fridge', 'best_before', '2026-12-24');
  lot('c', 'Cheese', 150, 'g', 'fridge', 'best_before', '2026-12-19');
  lot('d', 'Minced meat', 400, 'g', 'fridge', 'use_by', '2026-12-20');
  lot('e', 'Chili', 3, 'portion', 'freezer', 'best_before', '2026-12-25', { kind: 'batch' });
  lot('f', 'Rice', 800, 'g', 'pantry', 'best_before', '2028-03-01');
  lot('g', 'Salt', 500, 'g', 'pantry', 'unknown', null);
  lot('h', 'Empty jar', 0, 'g', 'pantry', 'unknown', null);
  const entry = (d) => ({ d, name: 'Secret cake', n: { kcal: 4321 } });
  return { app: 'KogsNutrition', v: 1, at, state: {
    v: 1, lots, moves,
    diary: { x: entry('2026-12-22'), y: entry('2026-12-22'), z: entry('2026-12-20'), w: entry('2026-12-16'), o: entry('2026-12-10') },
    shop: {
      s1: { name: 'Apples', q: 6, u: 'pc', aisle: 'produce', checked: false, bought: false },
      s2: { name: 'Bread', q: null, u: '', aisle: 'bakery', checked: true, bought: false },
      s3: { name: 'Old butter', q: 1, u: 'pc', aisle: 'dairy', checked: true, bought: true },
    },
    recipes: {
      r1: { id: 'r1', name: 'Pumpkin soup', serves: 4, active: 15, total: 40, keeps: 3, tags: ['batch'], fav: false, note: '',
        ing: [{ n: 'pumpkin', q: 800, u: 'g', aisle: 'vegetables' }, { n: 'onion', q: 1, u: 'pc', aisle: 'produce' }],
        steps: ['Fry.', 'Simmer.'] },
      'r 2': { id: 'r 2', name: 'Cheese toast', serves: 1, ing: [{ n: 'bread', q: null, u: '', aisle: 'bakery' }], steps: [] },
    },
  }, ...over };
}
/* the file as KRG Sync keeps it in column A of the sheet */
function rows(x, rev, size = 45000) {
  const text = JSON.stringify(x), parts = [];
  for (let i = 0; i < text.length; i += size) parts.push(['~' + text.slice(i, i + size)]);
  return [[JSON.stringify({ rev, at: x.at, len: text.length, parts: parts.length })], ...parts];
}
/* the same with everything that Morrow Table itself insists on */
function full(over) {
  const x = file(over), s = x.state, each = (t, f) => { for (const [id, r] of Object.entries(s[t] ||= {})) Object.assign(r, { id, at, up: at, ...f(r) }); };
  each('foods', () => ({}));
  each('buys', () => ({}));
  each('hints', () => ({}));
  each('marks', () => ({}));
  each('diary', () => ({ meal: 'lunch', moveIds: [], lotId: null }));
  each('lots', () => ({}));
  each('recipes', () => ({}));
  each('shop', () => ({ need: [] }));
  each('moves', () => ({}));
  Object.assign(s, { rev: 1, tomb: {}, profile: {}, done: [] });
  return x;
}
module.exports = { file, full, at, rows };
