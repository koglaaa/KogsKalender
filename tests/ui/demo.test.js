// Demo data: shown on top of the real data, never written into another document, Google or the sheet, gone with one click.
// Run: node tests/ui/demo.test.js
const assert = require('assert'), app = require('./harness.js');
const M = 'demo-data-', at = (d, t) => `${d}T${t}:00+01:00`, stamp = +new Date('2026-12-20T12:00:00+01:00');
const real = {
  mine: { title: 'My own task', cat: 'Privat', due: '2026-12-31', done: false, subs: [] },
  _life_2027: { year: 2027, meals: true, modes: [{ id: 'h', kind: 'holiday', from: '2026-12-30', to: '2027-01-02' }] },
  _mr_soup: { name: 'Soup', serves: 2, active: 5, total: 20, tags: [], steps: '', ing: [{ n: 'leek', q: 2, u: 'pcs', aisle: 'produce' }] },
  '_mw_2026-W53': { slots: { '2026-12-29.dinner': { kind: 'cook', batch: 'own' } }, batches: { own: { recipe: 'soup', name: 'Soup', portions: 2, d: '2026-12-29' } } },
};
const demo = {
  name: 'Test', made: stamp,
  own: {
    [M + 't']: { title: 'Pack the bags', cat: 'Privat', due: '2026-12-31', done: false, subs: [], plan: { eventId: M + 'e', calId: 'p', start: '2026-12-31T16:00', end: '2026-12-31T17:00' } },
    ['_lg_' + M + 'g']: { name: 'Holiday walks', area: 'fitness', kind: 'rhythm', level: 'std', min: 2, std: 2, unit: 'sessions', from: '2026-12-28', to: '2027-01-03', source: { type: 'manual' }, demo: true },
    ['_lg_' + M + 'b']: { name: 'Holiday budget', area: 'finance', kind: 'limit', period: 'week', target: 450, unit: '€', from: '2026-12-28', to: '2027-01-03', source: { type: 'manual' }, demo: true },
    ['_mr_kn-' + M + 'r']: { name: 'Demo stew', serves: 1, active: 5, total: 20, tags: [], steps: '', ing: [{ n: 'carrot', q: 3, u: 'pcs', aisle: 'produce' }] },
  },
  part: {
    '_lc_2026-12': { ['b_' + M + 'w']: { g: M + 'g', s: Date.parse(at('2026-12-31', '10:00')), e: Date.parse(at('2026-12-31', '11:00')), cal: 'p', cat: 'Privat', state: 'planned' }, ['c_' + M + 'm']: { g: M + 'b', d: '2026-12-30', v: 65, note: 'Groceries', at: 1, src: 'manual' } },
    '_mw_2026-W53': { slots: { '2026-12-31.dinner': { kind: 'cook', batch: M + 'x' } }, batches: { [M + 'x']: { recipe: 'kn-' + M + 'r', name: 'Demo stew', portions: 1, d: '2026-12-31' } } },
  },
  events: [
    { id: M + 'e', cat: 'Privat', summary: 'Pack the bags', description: 'Scheduled from ToDo', start: { dateTime: at('2026-12-31', '16:00') }, end: { dateTime: at('2026-12-31', '17:00') } },
    { id: M + 'w', cat: 'Privat', summary: 'Holiday walk', start: { dateTime: at('2026-12-31', '10:00') }, end: { dateTime: at('2026-12-31', '11:00') } },
  ],
  table: {
    lots: { [M + 'l']: { id: M + 'l', kind: 'food', foodId: null, name: 'Demo milk', unit: 'g', loc: 'fridge', date: { kind: 'use_by', d: '2027-01-01' }, at: stamp, up: stamp } },
    moves: { [M + 'v']: { id: M + 'v', lotId: M + 'l', q: 500, why: 'add', ref: M + 'l', at: stamp, up: stamp } },
    shop: { [M + 's']: { id: M + 's', name: 'Demo carrots', q: 3, u: 'pc', aisle: '', need: ['Demo stew'], src: 'recipe', foodId: null, checked: false, bought: false, at: stamp, up: stamp } },
    recipes: {},
  },
};
const own = { id: 'r1', summary: 'Real event', start: { dateTime: at('2026-12-31', '12:00') }, end: { dateTime: at('2026-12-31', '13:00') } };
const untouched = (docs) => {
  const rest = Object.fromEntries(Object.entries(docs).filter(([id]) => id !== '_demo' && !/^_(ws|ar_)/.test(id)));
  assert.ok(!JSON.stringify(rest).includes(M), 'nothing made up outside of _demo');
  return rest;
};
const writes = ['create_event', 'update_event', 'delete_event', 'update_values', 'create_file'];

app({ ...real, _demo: demo }, async ({ page, T, go, docs, calls }) => {
  await go(3000);
  const today = await page.locator('#ws').innerText();
  for (const text of ['Holiday walk', 'Real event', 'Pack the bags', 'Demo stew', '1 expiring soon', 'Holiday budget']) assert.ok(today.includes(text), text + ' stands on Today');
  assert.equal(await T('lfWeekTarget(lf.goals.get("demo-data-g"), "2026-12-28", lfModes()).target'), 2, 'the holiday mode does not pause it');
  assert.equal(await T('lfStatsOf("demo-data-b").value'), 65);

  // use it: every change stays in _demo, a change of something real goes to its own document
  await T(`patch("${M}t", { done: true, doneAt: Date.now() })`); await go(600);
  await T(`lfConfirmSession("${M}w", true)`); await go(600);
  await T(`lfCheckIn("${M}b", { v: 12 })`); await go(600);
  await T(`lfMealCooked("2026-W53", "${M}x", true)`); await go(600);
  await T('lfMealCooked("2026-W53", "own", true)'); await go(600);
  await T(`placeBlock({ ...items.get("${M}t"), plan: null }, atH(today(), 20), atH(today(), 21))`); await go(1500);
  await T(`mcp.callTool(GC, "update_event", { eventId: "${M}w", calendarId: "p", startTime: "2026-12-31T11:00:00", endTime: "2026-12-31T12:00:00" })`); await go(900);
  await T('patch("mine", { note: "x" })'); await go(600);
  let all = await docs(), rest = untouched(all);
  assert.equal(all._demo.own[M + 't'].done, true);
  assert.equal(all._demo.part['_lc_2026-12']['b_' + M + 'w'].state, 'done');
  assert.equal(all._demo.part['_mw_2026-W53'].batches[M + 'x'].done, true);
  assert.equal(all._demo.events.length, 3, 'a new block for a made-up task is made up too');
  assert.ok(all._demo.events.find((e) => e.id === M + 'w').start.dateTime.includes('T11:00'));
  assert.equal(rest['_lc_2026-12'], undefined, 'no document is made for the demo alone');
  assert.deepEqual(rest['_mw_2026-W53'].batches, { own: { ...real['_mw_2026-W53'].batches.own, done: true, origin: 'cooked', completedAt: '2026-12-31' } });
  assert.equal(rest.mine.note, 'x');
  assert.deepEqual((await calls()).filter(([tool]) => writes.includes(tool)), [], 'nothing was sent to Google');
  assert.ok(!JSON.stringify(await page.evaluate(() => window.T('wbDocuments()'))).includes(M), 'nor would it be in the backup');

  // Morrow Table: in its frame, but not in the storage of this browser and not in what goes to the sheet
  assert.deepEqual(await T('lmvNeeds(lmvWeek("_mw_2026-W53")).filter((x) => /carrot/.test(x.key)).map((x) => x.key)'), [], 'its groceries are not sent to Shopping');
  await T('wsGo("food")'); await go(2500);
  const frame = page.frames().find((f) => f !== page.mainFrame());
  await T('wtGo("#shopping")'); await go(1500);
  assert.match(await frame.locator('body').innerText(), /Demo carrots/);
  const text = await T('dmTableIn(JSON.stringify({ v: 1, rev: 3, lots: { a: { id: "a" } }, moves: { b: { id: "b", lotId: "a" }, c: { id: "c", lotId: "demo-data-l" } }, shop: {} }))');
  assert.match(text, /Demo carrots/);
  const back = JSON.parse(await page.evaluate((t) => window.T(`dmTableOut(${JSON.stringify(t)})`), text));
  for (const [k, v] of Object.entries(back)) if (v && typeof v === 'object' && !Object.keys(v).length && !['shop', 'recipes'].includes(k)) delete back[k]; // empty tables
  assert.deepEqual(back, { v: 1, rev: 3, lots: { a: { id: 'a' } }, moves: { b: { id: 'b', lotId: 'a' } }, shop: {}, recipes: {} });
  assert.ok(!JSON.stringify(await page.evaluate(() => localStorage.getItem('kogsnutrition-v1'))).includes('Demo carrots'));

  // a made-up meal that is logged as eaten belongs to the demo, and so does nothing of the list that Morrow sends
  await T('wtGo("#")'); await go(1500);
  // (the shared meal plan leaves made-up meals out, so the entry is made without the button)
  assert.ok(!(await frame.evaluate(() => JSON.stringify(Store.state.plan))).includes('Demo stew'), 'a made-up meal never goes into the shared plan');
  await frame.evaluate(() => App.run({ t: 'diary.add', d: '2026-12-31', meal: 'dinner', slot: '2026-12-31.dinner#demo-data-', name: 'Demo stew', n: { kcal: 500 } })); await go(1500);
  assert.equal(await T('Object.values(JSON.parse(localStorage.getItem(DM_TABLE_KEY)).state.diary).length'), 1, 'the entry is kept with the demo');
  assert.equal(await T('lmvWeek("_mw_2026-W53").slots["2026-12-31.dinner"].log'), true, 'and shown as eaten in the plan');
  await T('lfMealCooked("2026-W53", "own", false)'); await go(600);
  await T('lmvSendList("_mw_2026-W53").then((r) => (window.sent = r), (e) => (window.sent = e.code))'); await go(2000);
  assert.ok((await T('window.sent'))?.added >= 1, 'the list is confirmed');
  untouched(await docs());
  const inTable = await page.evaluate(() => localStorage.getItem('kogsnutrition-v1'));
  assert.match(inTable, /leek/i, 'what the real dish needs is there');
  assert.ok(!/demo-data-|carrot|Demo stew/.test(inTable), 'nothing of it in the real data of Morrow Table');
  rest = untouched(await docs());

  // one click and a yes: the demo is gone, the rest is as it was
  await T('wsGo("today")'); await go(500);
  await page.click('#wsNav [data-lf="dmRemove"]'); await go(400);
  await page.click('[data-lf="askYes"]'); await go(1500);
  const after = await docs();
  assert.equal(after._demo, undefined);
  assert.deepEqual(untouched(after), rest);
  const left = await page.locator('#ws').innerText();
  assert.ok(left.includes('Real event') && !/Holiday walk|Pack the bags|Demo|€450/.test(left));
  assert.equal(await page.locator('[data-lf="dmRemove"]').count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('morrow-demo-table')), null);
  assert.deepEqual((await calls()).filter(([tool]) => writes.includes(tool)), []);
  console.log('ok demo');
}, { events: { p: [own] }, now: '2026-12-31T08:00:00+01:00', hash: '#today' }).catch(app.die);
