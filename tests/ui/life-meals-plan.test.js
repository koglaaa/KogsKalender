// "Plan my meals" in Morrow Table: the cases of its specification, with made-up recipes and calendars.
// Run: node tests/ui/life-meals-plan.test.js [case]
const assert = require('assert'), app = require('./harness.js');

const rec = (name, total, serves, lines, more = {}) => ({ name, serves, active: Math.min(total, 20), total, tags: [], steps: 'Cook it.', fav: false,
  ing: lines.split(';').map(l => { const [q, u, ...n] = l.split(' '); return { n: n.join(' '), q: +q, u, aisle: '' }; }), ...more });
const slow = {
  _mr_chili: rec('Chili', 50, 4, '400 g minced beef;400 g canned beans', { keeps: 4 }),
  _mr_lentils: rec('Lentil stew', 45, 4, '300 g lentils;2 pcs carrots', { keeps: 4 }),
  _mr_rice: rec('Tomato rice', 40, 4, '300 g rice;400 g canned tomatoes', { keeps: 4 }),
  _mr_gnocchi: rec('Gnocchi', 30, 2, '400 g gnocchi;200 g spinach', { keeps: 2 }),
};
const quick = {
  _mr_wrap: rec('Chicken wrap', 10, 1, '1 pcs wrap;100 g chicken breast', { fav: true }),
  _mr_toast: rec('Salmon toast', 10, 1, '2 pcs toast;80 g smoked salmon', { fav: true }),
  _mr_omelette: rec('Omelette', 10, 1, '3 pcs eggs;50 g feta', { fav: true }),
};
const oats = { _mr_oats: rec('Overnight oats', 5, 1, '60 g oats;120 ml milk', { tags: ['breakfast'] }) };
const docs = { _life_2026: { year: 2026, meals: true }, _life_2027: { year: 2027, meals: true }, ...slow, ...oats };
const iso = (d, h) => `${d}T${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}:00+01:00`;
const ev = (d, a, b, summary, location = 'Campus') => ({ id: summary.replace(/\W/g, '') + d, summary, location, start: { dateTime: iso(d, a) }, end: { dateTime: iso(d, b) } });
const early = { u: ['11', '12', '13', '14'].map(d => ev('2027-01-' + d, 9, 16, 'Seminar')), t: [], p: [] };
const late = { u: [ev('2027-01-11', 9, 16, 'Seminar'), ev('2027-01-12', 9, 19.5, 'Lecture'), ev('2027-01-13', 12, 19.75, 'Workshop'), ev('2027-01-14', 10, 19.5, 'Seminar')], t: [], p: [] };
const W = '_mw_2027-W02', D = '_mp_2027-W02';

const open = (o, fn) => app(o.docs || docs, async ctx => {
  const { page, go, T } = ctx;
  await go(1200); await T(`lfGo("meals","${o.week || '2027-01-11'}")`); await go(1500); await T('mgShow("guide")'); await go(300);
  const cell = k => `.lmvCell[data-slot="${k}"]`;
  await fn({ ...ctx, cell,
    click: async sel => { await page.click(sel); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(700); },
    act: async (name, data = '') => { await page.click(`[data-lf="${name}"]${data}`); await go(700); },
    text: sel => page.locator(sel).first().innerText(),
    draft: async (id = D) => (await ctx.docs())[id],
    names: async (id = D) => Object.fromEntries(Object.entries((await ctx.docs())[id].plan).map(([k, m]) => [k, m.name])),
    save: async () => { await page.click('[data-lf="mgCheck"]'); await go(500); await page.click('[data-lf="mgSave"]'); await go(2500); },
    events: () => page.evaluate(() => Object.values(window.__events).flat().filter(e => /^Cook/.test(e.summary)).map(e => [e.id, e.start.dateTime, e.end.dateTime])) });
}, { now: '2027-01-07T10:00:00+01:00', events: late, hash: '#life', ...o });

const regular = () => open({ events: early, docs: { ...docs, [W]: { slots: { '2027-01-16.dinner': { kind: 'cook', batch: 'sat' } },
  batches: { sat: { recipe: 'chili', name: 'Chili', portions: 4, d: '2027-01-16' } } } } }, async ({ act, text, draft, docs: all, save, page, names }) => {
  assert.match(await text('#mgGuideP'), /8 meals to plan on Mon, Tue, Wed and Thu/);
  await act('mgWay', '[data-way="guided"]');
  await act('mgFri');
  assert.match(await text('#mgGuideP'), /9 meals to plan/);
  await act('mgFri');
  await act('mgWay', '[data-way="auto"]');
  const plan = await names();
  assert.equal(Object.keys(plan).length, 8);
  assert.ok(Object.keys(plan).every(k => /1[1-4]\.(breakfast|dinner)$/.test(k)), 'no lunch, no weekend');
  assert.deepStrictEqual((await draft()).sessions, [], 'home early: nothing is cooked ahead');
  await act('mgAnew');
  const before = (await all())[W];
  assert.deepStrictEqual([Object.keys(before.slots), before.batches.sat.portions], [['2027-01-16.dinner'], 4]);
  await save();
  const w = (await all())[W];
  assert.deepStrictEqual(w.slots['2027-01-16.dinner'], { kind: 'cook', batch: 'sat' }, 'the Saturday meal is as it was');
  assert.equal(Object.keys(w.slots).length, 9);
  assert.equal(await page.locator('[data-lf="mgAgain"]').count(), 0, 'nothing is left to plan');
});

const busy = () => open({}, async ({ act, draft, text, events, page, go, docs: all }) => {
  await act('mgWay', '[data-way="auto"]');
  const d = await draft();
  assert.equal(d.sessions.length, 1);
  assert.deepStrictEqual(d.sessions[0].slots, ['2027-01-12.dinner', '2027-01-13.dinner', '2027-01-14.dinner']);
  assert.match(await text('#mgGuideP'), /Prepare three dinners on Sunday/);
  assert.deepStrictEqual(await events(), [], 'a draft writes nothing into the calendar');
  assert.equal((await all())[W], undefined, 'nor into the week');
  // declined: it does not come back this week, also after a reload
  await act('mgFresh');
  assert.deepStrictEqual((await draft()).sessions, []);
  await act('mgAnew');
  assert.deepStrictEqual((await draft()).sessions, []);
  await page.evaluate(() => { window.T('mg.key = "", 1'); window.T('lfDraw()'); }); await go(500);
  await act('mgAnew');
  assert.deepStrictEqual((await draft()).sessions, []);
});
/* favourites that take ten minutes: no session is needed */
const quickOnes = () => open({ docs: { ...docs, ...quick } }, async ({ act, draft }) => {
  await act('mgWay', '[data-way="auto"]');
  const d = await draft();
  assert.deepStrictEqual([d.sessions, d.open], [[], []]);
});

/* 28.12.2026 to 3.1.2027: the session is on the Sunday before, in another week */
const crossYear = () => open({ week: '2026-12-28', now: '2026-12-22T10:00:00+01:00',
  events: { u: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(d => ev(d, 10, 19.5, 'Workshop')), t: [], p: [] } },
async ({ act, draft, docs: all, save, events, page, T, go, text }) => {
  const id = '_mp_2026-W53';
  await act('mgWay', '[data-way="auto"]');
  let d = await draft(id);
  assert.equal(d.sessions[0].d, '2026-12-27');
  assert.deepStrictEqual(Object.keys(d.plan).filter(k => k.endsWith('dinner')).sort(), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(x => x + '.dinner'));
  assert.equal(d.sessions[0].dishes.reduce((n, x) => n + x.portions, 0), 4);
  assert.match(await text('.mgSesBar, [data-lmvdrag^="s:"]'), /Sun 27\.12\./);

  // the calendar fails the first time: the plan is kept, and trying again makes one entry only
  await page.evaluate(() => { window.__calFail = t => t === 'create_event'; });
  await save();
  assert.match(await text('#mgGuideP'), /Not in your calendar[\s\S]*Try again/);
  const w = (await all())['_mw_2026-W53'];
  assert.equal(Object.keys(w.slots).length, 8);
  assert.deepStrictEqual(await events(), []);
  await page.evaluate(() => { window.__calFail = () => false; });
  await act('mgRetry'); await go(2000);
  const made = await events();
  assert.equal(made.length, 1);
  assert.match(made[0][1], /^2026-12-27/);
  await T('LF_ACT.mgRetry()'); await go(2000);
  assert.equal((await events()).length, 1, 'not a second time');
  assert.deepStrictEqual(Object.keys((await all())['_mw_2026-W53'].batches).sort(), Object.keys(w.batches).sort());

  // the planner counts it in the week it is cooked in, and only until it stands in the calendar
  assert.deepStrictEqual((await T('lfWeekMeals("2026-W52")')).cook, []);
  assert.deepStrictEqual((await T('lfWeekMeals("2026-W53")')).cook, []);

  // taking it back removes the block and the meals
  await act('mgTakeBack'); await page.click('#lfAskDlg [data-lf="askYes"]'); await page.waitForTimeout(300); await go(2500);
  assert.deepStrictEqual(await events(), []);
  assert.deepStrictEqual((await all())['_mw_2026-W53'].slots, {});
  d = await draft(id);
  assert.deepStrictEqual([d.status, Object.keys(d.plan).length], ['draft', 8]);
});
/* the Sunday is taken: another day, or nothing, but never over the appointment */
const blocked = () => open({ events: { ...late, p: [ev('2027-01-10', 8, 22, 'Family day', 'Linz')] } }, async ({ act, draft }) => {
  await act('mgWay', '[data-way="auto"]');
  assert.ok((await draft()).sessions.every(s => s.d !== '2027-01-10'));
});

const hands = () => open({}, async ({ page, go, act, click, cell, draft, names, save, docs: all, T, events }) => {
  await act('mgWay', '[data-way="auto"]');
  const first = await names();
  // the three ways share one draft
  await act('mgWay', '[data-way="self"]'); await act('mgWay', '[data-way="guided"]');
  assert.deepStrictEqual(await names(), first);
  await act('mgWay', '[data-way="auto"]');
  assert.deepStrictEqual(await names(), first);
  // a locked breakfast stays when everything else is planned again
  await click(cell('2027-01-11.breakfast')); await act('mgLockIt');
  await act('mgAnew');
  const d = await draft();
  assert.equal(d.plan['2027-01-11.breakfast'].lock, true);
  // move without a mouse drag, undo, redo
  const was = await names();
  await click(cell('2027-01-12.dinner')); await page.selectOption('#lfPop [data-lfc="mgMoveTo"]', '2027-01-14.dinner'); await go(700);
  const moved = await names();
  assert.deepStrictEqual([moved['2027-01-12.dinner'], moved['2027-01-14.dinner']], [was['2027-01-14.dinner'], was['2027-01-12.dinner']]);
  await act('mgUndo'); assert.deepStrictEqual(await names(), was);
  await act('mgRedo'); assert.deepStrictEqual(await names(), moved);
  // the same by dragging
  await page.dragAndDrop(cell('2027-01-12.dinner'), cell('2027-01-14.dinner')); await go(700);
  assert.deepStrictEqual(await names(), was);
  // read again from the store: the draft is still there
  await page.evaluate(() => { window.T('mg.key = "", 1'); window.T('lfDraw()'); }); await go(500);
  assert.deepStrictEqual(await names(), was);
  assert.match(await page.locator('#mgGuideP').innerText(), /Draft, autosaved/);
  // approved twice at once: one plan, one block, one shopping list
  await act('mgCheck');
  await T('(LF_ACT.mgSave(), LF_ACT.mgSave(), 1)'); await go(3000);
  await T('LF_ACT.mgSave()'); await go(2500);
  assert.equal((await events()).length, 1);
  const w = (await all())[W];
  assert.equal(Object.keys(w.slots).length, 8);
  const sent = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}').shop || {}).filter(x => !x.del).map(x => x.name));
  assert.equal(new Set(sent).size, sent.length, 'nothing twice: ' + sent);
});

const session = () => open({}, async ({ page, go, act, draft, text }) => {
  await act('mgWay', '[data-way="auto"]');
  const was = (await draft()).sessions[0];
  // Start and Duration are typed, the end follows
  await act('mgSesTime'); assert.match(await text('dialog[open]'), /Start[\s\S]*Duration[\s\S]*End/);
  await page.keyboard.press('Escape'); await go(300);
  assert.equal(await page.locator('[data-lmvdrag^="s:"]').count(), 1);
  // dropped on a day of the week
  await page.dragAndDrop('[data-lmvdrag^="s:"]', '.lmvCell[data-slot="2027-01-11.dinner"]'); await go(700);
  assert.equal((await draft()).sessions[0].d, '2027-01-11');
  await act('mgUndo');
  await act('mgSesDrop');
  assert.deepStrictEqual((await draft()).sessions, []);
  await act('mgUndo');
  assert.deepStrictEqual((await draft()).sessions[0].s, was.s);
});

/* a trip over several days: the kitchen is asked for, and nothing is planned before */
const holiday = () => open({ events: { u: [], t: [], p: [{ id: 'ski', summary: 'Skiing trip', location: 'Zell am See', start: { date: '2027-01-12' }, end: { date: '2027-01-15' } }] } },
  async ({ act, text, draft, page, names }) => {
    await act('mgWay', '[data-way="auto"]');
    assert.match(await text('#mgGuideP'), /Skiing trip: will there be a kitchen\?/);
    assert.ok(!Object.keys(await names()).some(k => /1[234]\.dinner/.test(k)));
    await act('mgOne', '[data-q="kitchen"]');
    await page.locator('[data-lf="mgKitchen"][data-v="full"]').first().click(); await act('mgDone');
    assert.ok(Object.keys(await names()).some(k => /1[23]\.dinner/.test(k)));
    assert.equal((await draft()).kitchen['2027-01-12'], 'full');
  });

/* recipes without times or storage: said, not guessed */
const missing = () => open({ docs: { _life_2027: { year: 2027, meals: true }, ...oats, _mr_x: { ...slow._mr_chili, name: 'Goulash', total: null, active: null, keeps: null }, _mr_y: { ...slow._mr_rice, keeps: null }, _mr_z: { ...slow._mr_lentils, keeps: null } } },
  async ({ act, text, draft, page }) => {
    await act('mgWay', '[data-way="auto"]');
    const t = await text('#mgGuideP');
    assert.match(t, /How long do your dishes keep\?/);
    assert.ok((await draft()).sessions.every(s => s.slots.every(k => +new Date(k.slice(0, 10)) - +new Date(s.d) <= 864e5)), 'unknown storage: the next day at most');
    await act('mgKeeps'); assert.equal(await page.locator('dialog[open]').count(), 1);
  });

const stock = () => open({ docs: { ...docs, _mp: { items: { beef: { n: 'minced beef', q: 100, u: 'g', at: '2027-01-06' } } } } }, async ({ act, docs: all }) => {
  const before = JSON.stringify((await all())._mp);
  await act('mgWay', '[data-way="auto"]'); await act('mgCheck'); await act('mgBack'); await act('mgUndo');
  assert.equal(JSON.stringify((await all())._mp), before, 'a draft that is not saved changes no stock');
});

/* every step with the keyboard */
const keyboard = () => open({}, async ({ page, go, draft, docs: all }) => {
  const enter = async sel => { await page.locator(sel).first().focus(); await page.keyboard.press('Enter'); await go(700); };
  await enter('[data-lf="mgWay"][data-way="auto"]');
  await enter('.lmvCell[data-slot="2027-01-12.dinner"]');
  assert.ok(await page.locator('#lfPop').isVisible());
  await enter('#lfPop [data-lf="mgLockIt"]');
  assert.equal((await draft()).plan['2027-01-12.dinner'].lock, true);
  await enter('[data-lf="mgCheck"]'); await enter('[data-lf="mgSave"]'); await go(2500);
  assert.equal(Object.keys((await all())[W].slots).length, 8);
});

/* what Your next week has planned but not written into the calendar yet takes time too */
const nextWeek = () => { const at = h => +new Date(iso('2027-01-11', h));
  return open({ events: early, docs: { ...docs, '_lw_2027-W02': { week: '2027-W02', from: '2027-01-11', way: 'auto', status: 'draft', answers: { off: ['gone'] },
    ops: { a: { id: 'a', kind: 'goal', name: 'Course work', s: at(16.5), e: at(20.5), status: 'planned' }, gone: { id: 'gone', kind: 'goal', name: 'Left out', s: at(21), e: at(22), status: 'planned' } } } } },
  async ({ act, T, draft }) => {
    const names = await T('mgEvents().events.filter(e => e.draft).map(e => e.name)');
    assert.deepStrictEqual(names, ['Course work']);
    await act('mgWay', '[data-way="auto"]');
    const m = (await draft()).plan['2027-01-11.dinner'];
    assert.ok(!m || m.kind !== 'fresh' || m.start >= at(20.5) || m.end <= at(16.5), 'not cooked during the block');
  }); };

/* Morrow Table itself: the usual breakfast becomes a recipe there, and a dish cooked there is marked in the plan */
const inTable = () => open({ docs: { ...docs, _mr_oats: undefined }, now: '2027-01-10T10:00:00+01:00' }, async ({ page, go, act, save, docs: all, T, names }) => {
  const table = () => page.evaluate(() => JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}').recipes || {});
  const until = async (f, what) => { for (let i = 0; i < 80; i++) { if (await f()) return; await page.waitForTimeout(100); await go(300); } assert.fail(what); };
  await act('mgWay', '[data-way="auto"]');
  await act('mgEggs');
  await until(async () => (await table())['breakfast-eggs'], 'the recipe arrives in Morrow Table');
  assert.match((await table())['breakfast-eggs'].name, /Eggs, toast/);
  await until(async () => Object.values(await names()).some(n => /Eggs, toast/.test(n)) || (await act('mgAnew'), false), 'and in the plan');
  await save();
  const week = (await all())[W], breakfast = Object.entries(week.batches).find(([, b]) => b.recipe === 'breakfast-eggs' || /Eggs, toast/.test(b.name));
  assert.ok(breakfast);
  await T('wtGo("#cook/breakfast-eggs")'); await go(1500);
  const frame = page.frames().find(f => f !== page.mainFrame());
  assert.ok(await frame.evaluate(() => typeof HOST.send === 'function' && !!HOST), 'the frame can talk');
  await frame.evaluate(() => HOST.send({ op: 'cooked', arg: { recipeId: 'breakfast-eggs', portions: 2 } }));
  await until(async () => (await all())[W].batches[breakfast[0]].done, 'cooked there is cooked here');
  assert.equal((await all())[W].batches[breakfast[0]].portions, 2);
});

/* the shopping list in Morrow Table: exact amounts, nothing twice, own things stay, and only an answer counts as done */
const shopping = () => open({ docs: { ...docs, _mr_omelette: rec('Omelette', 10, 1, '4 pcs eggs;1 can tomatoes;1 cup milk'),
  [W]: { slots: { '2027-01-12.dinner': { kind: 'cook', batch: 'b' } }, batches: { b: { recipe: 'omelette', name: 'Omelette', portions: 4, d: '2027-01-12' } } } } },
async ({ page, act, text, T, go, docs: all }) => {
  const frame = () => page.frames().find(f => f !== page.mainFrame());
  const op = o => frame().evaluate(o => void App.run(o, {}), o);
  const list = () => frame().evaluate(() => Object.values(P.st().shop).filter(x => !x.del && !x.bought).map(x => [x.name.toLowerCase(), x.q, x.u]).sort());
  await op({ t: 'shop.buy', name: 'Eggs', q: 6, u: 'pc', cents: null, d: '2027-01-02', stock: { loc: 'fridge', date: null } });
  await op({ t: 'shop.add', items: [{ name: 'Soap', foodId: null, q: 1, u: 'pc', aisle: '', need: [], src: 'me' }] });
  await go(1500);
  const want = [['eggs', 10, 'pc'], ['milk', 4, 'cup'], ['soap', 1, 'pc'], ['tomatoes', 4, 'pack']];
  await T('(mg.tab = "prep", lfDraw(), 1)'); await go(1200);
  // no answer: said, nothing counts as sent
  await T('(window.__tell = wtTell, wtTell = () => {}, WT_WAIT.ms = 300, 1)');
  await act('lmvSend'); await go(1500);
  assert.equal((await all())[W].list, undefined);
  await T('(wtTell = window.__tell, WT_WAIT.ms = 15000, 1)');
  await T('LF_ACT.lmvSend()'); await go(1500);
  assert.deepStrictEqual(await list(), want);
  assert.equal((await all())[W].list.n, 3);
  await T('LF_ACT.lmvSend()'); await go(1500);
  assert.deepStrictEqual(await list(), want, 'sending again changes nothing');
  assert.match(await text('.lmvShop'), /up to date/);
  // four of the ten eggs are bought: six are left to buy, also after sending again
  await frame().evaluate(() => { const i = Object.values(P.st().shop).find(x => /eggs/i.test(x.name)); App.run({ t: 'shop.buy', itemId: i.id, name: i.name, q: 4, u: 'pc', cents: null, d: '2027-01-07', stock: { loc: 'fridge', date: null } }, {}); });
  await go(1500);
  await T('LF_ACT.lmvSend()'); await go(1500);
  assert.deepStrictEqual((await list()).find(x => x[0] === 'eggs'), ['eggs', 6, 'pc']);
  // two portions less: the list follows, the own line stays
  await T(`lmvWrite(() => ({ "${W}": { batches: { b: { recipe: "omelette", name: "Omelette", portions: 3, d: "2027-01-12" } } } }))`); await go(1500);
  assert.match(await text('.lmvShop'), /Your plan changed/);
  await T('LF_ACT.lmvSend()'); await go(1500);
  assert.deepStrictEqual((await list()).map(x => x.slice(0, 2)), [['eggs', 2], ['milk', 3], ['soap', 1], ['tomatoes', 3]]);
});

/* a planned meal logged in Morrow Table is eaten in the plan, as long as the entry is there */
const logging = () => open({ now: '2027-01-12T12:00:00+01:00', docs: { ...docs, [W]: { slots: { '2027-01-12.dinner': { kind: 'cook', batch: 'b' }, '2027-01-12.lunch': { kind: 'out', note: 'Canteen' }, '2027-01-13.dinner': { kind: 'cook', batch: 'b', ok: true } }, batches: { b: { recipe: 'chili', name: 'Chili', portions: 4, d: '2027-01-12' } } } } },
async ({ page, T, go, docs: all }) => {
  const frame = () => page.frames().find(f => f !== page.mainFrame());
  const ok = async () => JSON.parse(await T(`JSON.stringify(Object.fromEntries(Object.entries(lmvWeek("${W}").slots).map(([k, s]) => [k.slice(8), !!s.ok])))`));
  await T('wtGo("#today")'); await go(1500);
  assert.match(await frame().locator('#page').innerText(), /Lunch[^]*Canteen/);
  const log = frame().getByRole('button', { name: 'Log as eaten: Chili' });
  await log.click(); await go(1500);
  assert.equal(await log.count(), 0);
  assert.deepStrictEqual(await ok(), { '12.dinner': true, '12.lunch': false, '13.dinner': true });
  assert.equal((await all())[W].slots['2027-01-12.dinner'].ok, undefined, 'shown, not stored');
  // a change of the week does not store it either
  await T(`lmvDo(() => lmvChange("${W}", (w) => { w.slots["2027-01-12.lunch"] = { kind: "quick" }; return ["slots"]; }), "x")`); await go(800);
  assert.equal((await all())[W].slots['2027-01-12.dinner'].ok, undefined);
  assert.equal((await all())[W].slots['2027-01-13.dinner'].ok, true, 'ticked by hand stays');
  // asked for twice: one entry. Deleted: only this meal is open again
  const id = await frame().evaluate(() => { App.run({ t: 'diary.add', d: '2027-01-12', meal: 'dinner', slot: '2027-01-12.dinner', name: 'Chili', n: {} }, {}); const l = Object.values(P.st().diary).filter(e => e.slot); return l.length === 1 && l[0].id; });
  assert.ok(id);
  await frame().evaluate(id => void App.run({ t: 'diary.del', entryId: id }, {}), id); await go(1500);
  assert.deepStrictEqual(await ok(), { '12.dinner': false, '12.lunch': false, '13.dinner': true });
});

if (require.main === module) (async () => {
  const only = process.argv[2];
  for (const t of [regular, busy, quickOnes, crossYear, blocked, hands, session, holiday, missing, stock, keyboard, nextWeek, inTable, shopping, logging]) {
    if (only && t.name !== only) continue;
    await t();
    console.log('ok ' + t.name);
  }
})().catch(app.die);
module.exports = { docs, late, early, slow, quick, oats, ev };
