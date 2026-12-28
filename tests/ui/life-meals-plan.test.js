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
    click: async sel => { await page.click(sel); await go(400); },
    act: async (name, data = '') => { await page.locator(`[data-lf="${name}"]${data}`).first().click(); await go(600); },
    text: sel => page.locator(sel).first().innerText(),
    bar: () => page.locator('.msBar').innerText(),
    draft: async (id = D) => (await ctx.docs())[id],
    names: async (id = D) => Object.fromEntries(Object.entries((await ctx.docs())[id].plan).map(([k, m]) => [k, m.name])),
    apply: async () => { await page.click('[data-lf="mgCheck"]'); await go(500); await page.click('.msBar .pri'); await go(400); await page.click('.msBar .pri'); await go(400); },
    save: async () => { await page.click('[data-lf="mgSave"]'); await go(2500); },
    events: re => page.evaluate(r => Object.values(window.__events).flat().filter(e => new RegExp(r).test(e.summary)).map(e => [e.id, e.start.dateTime, e.end.dateTime]), re || '^Cook ahead') });
}, { now: '2027-01-07T10:00:00+01:00', events: late, hash: '#life', viewport: { width: 1366, height: 768 }, ...o });
const start = async ({ act }, way) => act('mgWay', `[data-way="${way}"]`);
const auto = async t => { await start(t, 'auto'); await t.act('mgRegen'); };
const day = n => '2027-01-' + n;

/* 1: Mon–Thu, breakfast and dinner. 9: what is saved already is as it was. 7: saved once, nothing twice */
const regular = () => open({ events: early, docs: { ...docs, [W]: { slots: { '2027-01-16.dinner': { kind: 'cook', batch: 'sat' } },
  batches: { sat: { recipe: 'chili', name: 'Chili', portions: 4, d: '2027-01-16' } } } } }, async t => {
  const { act, bar, draft, docs: all, apply, save, page, names, events, T, go } = t;
  await start(t, 'auto');
  assert.match(await t.text('#mgGuideP'), /8 meals selected\s+4 breakfasts · 4 dinners/);
  assert.deepStrictEqual((await draft()).plan, {}, 'choosing plans nothing');
  await act('mgRegen');
  const plan = await names();
  assert.equal(Object.keys(plan).length, 8);
  assert.ok(Object.keys(plan).every(k => /1[1-4]\.(breakfast|dinner)$/.test(k)), 'no lunch, no weekend');
  assert.match(await bar(), /8\/8 meals planned/);
  assert.deepStrictEqual((await draft()).sessions, [], 'home early: nothing is cooked ahead');
  const before = (await all())[W];
  assert.deepStrictEqual([Object.keys(before.slots), before.batches.sat.portions], [['2027-01-16.dinner'], 4], 'the draft writes nothing into the week');
  await apply();
  assert.match(await t.text('#mrP'), /What should Morrow do\?[^]*Add ingredients to the shopping list/);
  await act('mrGo', '[data-v="eat"]');
  await page.fill(`.mrTi[data-slot="${day(11)}.dinner"]`, '18:10'); await page.keyboard.press('Tab'); await go(500);
  await page.fill(`.mrMn [data-slot="${day(11)}.dinner"]`, '45'); await page.keyboard.press('Tab'); await go(500);
  assert.match(await t.text('.mrT em'), /eat 18:55/);
  await act('mrGo', '[data-v="do"]');
  await page.check('[data-box="cook"]'); await go(500);
  await T('(LF_ACT.mgSave(), LF_ACT.mgSave(), 1)'); await go(3000);
  const w = (await all())[W];
  assert.deepStrictEqual(w.slots['2027-01-16.dinner'], { kind: 'cook', batch: 'sat' }, 'the Saturday meal is as it was');
  assert.equal(Object.keys(w.slots).length, 9);
  assert.ok((await events('^Cook: ')).some(e => /11T18:10/.test(e[1]) || +new Date(e[1]) === +new Date('2027-01-11T18:10:00+01:00')), 'at the time that was typed');
  assert.equal((await events('^Cook: ')).length, 4, 'only what was ticked goes into the calendar');
  assert.equal((await events('^Dinner|^Groceries')).length, 0);
  const sent = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}').shop || {}).filter(x => !x.del).map(x => x.name));
  assert.ok(sent.length > 1 && new Set(sent).size === sent.length, 'nothing twice: ' + sent);
  assert.match(await t.text('#mwWeekP'), /Your plan is applied/);
  await act('mgTakeBack'); await page.click('#lfAskDlg [data-lf="askYes"]'); await page.waitForTimeout(300); await go(2500);
  assert.deepStrictEqual(Object.keys((await all())[W].slots), ['2027-01-16.dinner']);
  assert.equal((await events('^Cook: ')).length, 0);
  assert.equal(Object.keys(await names()).length, 8, 'a draft again');
});

/* 2: any pattern of meals, by buttons, by click and by drawing over the week */
const pattern = () => open({ events: early }, async t => {
  const { act, page, go, cell, text, bar, draft, names, click } = t;
  await start(t, 'auto');
  await act('msSetD', '[data-set="1,2,3,4,5"]');
  assert.match(await text('#msSum'), /10 meals/);
  await click(cell(day(12) + '.dinner')); await click(cell(day(15) + '.lunch'));
  assert.match(await text('#msSum'), /10 meals selected\s+5 breakfasts · 1 lunch · 4 dinners/);
  assert.deepStrictEqual((await draft()).plan, {});
  // drawn over three snacks, and taken back in one step
  const box = async k => { const b = await page.locator(cell(k)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await page.mouse.move(...await box(day(11) + '.snack')); await page.mouse.down(); await page.mouse.move(...await box(day(13) + '.snack'), { steps: 8 }); await page.mouse.up(); await go(500);
  assert.match(await text('#msSum'), /13 meals selected[^]*3 snacks/);
  await act('mgUndo');
  assert.match(await text('#msSum'), /10 meals selected/);
  await act('msNone');
  assert.ok(await page.locator('#mgGuideP .msGo .pri').isDisabled(), 'nothing selected, nothing to plan');
  await act('mgUndo');
  await act('mgRegen');
  const plan = Object.keys(await names());
  assert.equal(plan.length, 10);
  assert.ok(plan.includes(day(15) + '.lunch') && !plan.includes(day(12) + '.dinner'));
  assert.match(await bar(), /10\/10 meals planned/);
});

/* 3: late evenings, a session on Sunday, the same dishes in turn; answers alone choose no recipe */
const guided = () => open({}, async t => {
  const { act, page, go, text, draft, names, T } = t;
  await start(t, 'guided');
  await act('msGo');
  const to = async id => { for (let i = 0; i < 12 && (await T('mg.d.step')) !== id; i++) await act('maNext'); assert.equal(await T('mg.d.step'), id); };
  await to('home');
  assert.match(await text('#mgGuideP'), /When will you be home\?/);
  await to('how'); await act('maSet', '[data-v="ahead"]');
  await to('prep'); assert.match(await text('#mgGuideP'), /4 meals/);
  await to('variety'); await act('maSet', '[data-v="twice"]'); await act('maSet', '[data-v="alt"]');
  await act('maBack'); assert.equal(await T('mg.d.step'), 'prep');
  await to('wishes');
  assert.deepStrictEqual((await draft()).plan, {}, 'no recipe before it is asked for');
  await act('mgRegen');
  const n = await names(), d = await draft(), din = [11, 12, 13, 14].map(x => n[day(x) + '.dinner']);
  assert.equal(d.sessions.length, 1);
  assert.equal(new Date(d.sessions[0].s).getDay(), 0, 'on Sunday');
  assert.deepStrictEqual([din[0], din[1]], [din[2], din[3]], 'in turn: ' + din);
  assert.notEqual(din[0], din[1]);
  assert.match(await text('.mwGrid'), /Prep on Sun/);
  assert.doesNotMatch(await text('.mwGrid'), /Cooked ahead/i);
});

/* 4: by hand: breakfast, dinner, a snack, dragged and by button; a second time with Ctrl; undo and redo */
const self = () => open({ docs: { ...docs, ...quick } }, async t => {
  const { act, page, go, cell, text, names, bar, click, draft } = t;
  await start(t, 'self');
  assert.match(await text('#lmvRecP'), /Breakfast[^]*Cooked meals[^]*Snacks/);
  assert.doesNotMatch(await text('#lmvList'), /Overnight oats/, 'a breakfast is no cooked meal');
  const drag = async (name, k) => { await page.dragAndDrop(`.lmvRec:has-text("${name}")`, cell(k)); await go(600); };
  await drag('Chili', day(11) + '.dinner');
  await act('lmvCat', '[data-v="breakfast"]'); await drag('Overnight oats', day(11) + '.breakfast');
  await act('lmvCat', '[data-v="snack"]'); await drag('Apple', day(12) + '.snack');
  assert.deepStrictEqual(await names(), { [day(11) + '.dinner']: 'Chili', [day(11) + '.breakfast']: 'Overnight oats', [day(12) + '.snack']: 'Apple' });
  await act('mgUndo'); assert.equal(Object.keys(await names()).length, 2);
  await act('mgRedo'); assert.equal(Object.keys(await names()).length, 3);
  assert.match(await bar(), /3 meals planned/);
  // the place stays chosen while other recipes are looked through
  await click(cell(day(12) + '.dinner'));
  await act('lmvCat', '[data-v=""]');
  assert.match(await text('.lmvFor'), /Dinner Tue/);
  await page.fill('#lmvQ', 'lentil'); await go(300);
  await act('mgForSlot');
  assert.equal((await names())[day(12) + '.dinner'], 'Lentil stew');
  assert.equal(await page.inputValue('#lmvQ').catch(() => ''), 'lentil');
  await act('lmvReset');
  // moved, swapped, and copied with Ctrl
  await page.dragAndDrop(cell(day(11) + '.dinner'), cell(day(12) + '.dinner')); await go(600);
  assert.deepStrictEqual([(await names())[day(11) + '.dinner'], (await names())[day(12) + '.dinner']], ['Lentil stew', 'Chili']);
  await page.keyboard.down('Control'); await page.dragAndDrop(cell(day(11) + '.dinner'), cell(day(14) + '.dinner')); await page.keyboard.up('Control'); await go(600);
  assert.deepStrictEqual([(await names())[day(11) + '.dinner'], (await names())[day(14) + '.dinner']], ['Lentil stew', 'Lentil stew']);
  // without a mouse
  await click(cell(day(14) + '.dinner')); await page.selectOption('#lfPop [data-lfc="mgMoveTo"]', day(13) + '.dinner'); await go(600);
  assert.ok((await names())[day(13) + '.dinner'] && !(await names())[day(14) + '.dinner']);
  // the same draft in the other ways
  const was = await names();
  await start(t, 'auto'); await start(t, 'guided'); await start(t, 'self');
  assert.deepStrictEqual(await names(), was);
});

/* 5: a portion in the freezer is offered in every way of planning, taken once, and given back */
const ready = () => open({ docs: { ...docs, '_mw_2027-W01': { slots: {}, batches: { f: { recipe: 'chili', name: 'Chili', portions: 1, d: '2027-01-05', done: true, frozen: true } } } } }, async t => {
  const { act, text, names, draft, T, page, go } = t;
  const buy = async () => +(await T('mgShopNeed(mg.d).items.length'));
  await auto(t);
  assert.match(await text('.mrd'), /Chili[^]*1 portion available · in the freezer/);
  const before = await buy(), was = await names();
  await act('mrdUse');
  const k = Object.entries((await draft()).plan).find(([, m]) => m.kind === 'stock')[0];
  assert.equal(await page.locator('.mrd').count(), 0, 'one portion, one meal');
  assert.ok(await buy() <= before);
  assert.deepStrictEqual(Object.keys(await names()), Object.keys(was));
  for (const w of ['guided', 'self']) { await start(t, w); assert.equal(await page.locator('.mrd').count(), 0); }
  await page.click(t.cell(k)); await act('mgOut');
  assert.equal(await page.locator('.mrd').count(), 1, 'free again');
  await start(t, 'guided'); assert.equal(await page.locator('.mrd').count(), 1);
  await start(t, 'auto'); await act('mrdNo'); assert.equal(await page.locator('.mrd').count(), 0);
});

/* 6: automatic and by hand in one week: what was chosen stays, also when a lunch is left out or eaten elsewhere */
const mixed = () => open({ events: early, docs: { ...docs, ...quick } }, async t => {
  const { act, page, go, cell, names, draft, click, T, text, bar } = t;
  await auto(t);
  await click(cell(day(12) + '.dinner')); await act('mgPick'); await act('mgElse', '[data-v="out"]');
  await click(cell(day(11) + '.dinner')); await act('mgPick'); await page.fill('#lmvQ', 'Gnocchi'); await go(300); await act('mgForSlot');
  assert.match(await bar(), /7\/7 meals planned/);
  assert.match(await text('.mwGrid'), /Eat out/);
  await act('mgRegen');
  assert.equal((await names())[day(11) + '.dinner'], 'Gnocchi');
  assert.equal((await draft()).where[day(12) + '.dinner'], 'out');
  assert.ok(!(await names())[day(12) + '.dinner']);
});

/* 8: a session: times, portions, a dish that is removed stays away, and the same number of ingredients everywhere */
const session = () => open({}, async t => {
  const { act, page, go, draft, text, T, apply } = t;
  await auto(t);
  await page.click('[data-lf="mgCheck"]'); await go(400); await page.click('.msBar .pri'); await go(400);
  let d = await draft();
  assert.equal(d.sessions.length, 1);
  assert.match(await text('#mrP'), /Edit session[^]*Remove session[^]*Add session/);
  await page.locator(`#mrP .mrD.ses [data-lf="mgSesTime"][data-id="${d.sessions[0].id}"]`).click(); await go(600);
  assert.match(await text('dialog[open]'), /Edit this cooking session[^]*Start[^]*Duration[^]*End/);
  await page.keyboard.press('Escape'); await go(300);
  const gone = d.sessions[0].dishes[0];
  await act('mrOut', `[data-id="${gone.batch}"]`);
  const has = async () => JSON.stringify([(await draft()).plan, (await draft()).sessions]).includes(gone.batch);
  assert.ok(!await has());
  await act('mrGo', '[data-v="do"]'); await act('mrGo', '[data-v="prep"]'); await act('mgBack'); await page.click('[data-lf="mgCheck"]'); await go(400);
  assert.ok(!await has(), 'it does not come back');
  // the same count in the list and in the review
  await act('mrGo', '[data-v="do"]');
  const n = +(await T('mgShopNeed(mg.d).items.length')), shown = +/(\d+)\s+to buy/.exec(await text('.mrF'))[1];
  assert.equal(shown, n);
  await act('mgBack'); await act('mgLeave'); await act('mgTab', '[data-tab="prep"]');
  assert.equal(+(await T('lmvShopData(mgDraftShop(lmvCtx()).week).flatMap(g => g.items).filter(lmvMissing).length')), n);
  // a second session is a new one
  await act('mgOpen'); await page.click('[data-lf="mgCheck"]'); await go(400); await act('mrGo', '[data-v="prep"]');
  const was = (await draft()).sessions.map(s => s.id);
  await page.locator('.mrAdd [data-lf="mgSesTime"]').click(); await go(300);
  assert.match(await text('dialog[open]'), /Add a cooking session/);
  await page.locator('[data-lfc="mrSesK"]').first().check(); await page.click('[data-lf="mgSesOk"]'); await go(700);
  const now = (await draft()).sessions.map(s => s.id);
  if (now.length <= was.length) assert.fail('no new session: ' + await text('dialog[open]').catch(() => JSON.stringify(now)));
  await act('mrSesOut'); await act('mgUndo');
  assert.deepStrictEqual((await draft()).sessions.map(s => s.id), now);
});

/* 28.12.2026 to 3.1.2027: the session is on the Sunday before, in another week */
const crossYear = () => open({ week: '2026-12-28', now: '2026-12-22T10:00:00+01:00',
  events: { u: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(d => ev(d, 10, 19.5, 'Workshop')), t: [], p: [] } },
async t => {
  const { act, draft, docs: all, apply, save, events, page, T, go, text } = t, id = '_mp_2026-W53';
  await auto(t);
  let d = await draft(id);
  assert.equal(d.sessions[0].d, '2026-12-27');
  assert.deepStrictEqual(Object.keys(d.plan).filter(k => k.endsWith('dinner')).sort(), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(x => x + '.dinner'));
  assert.equal(d.sessions[0].dishes.reduce((n, x) => n + x.portions, 0), 4);
  assert.match(await text('.mgSesBar, [data-lmvdrag^="s:"]'), /Sun 27\.12\./);

  // the calendar fails the first time: the plan is kept, and trying again makes one entry only
  await page.evaluate(() => { window.__calFail = t => t === 'create_event'; });
  await apply(); await page.check('[data-box="cal"]'); await go(400); await save();
  assert.match(await text('#mwWeekP'), /Not in your calendar[\s\S]*Try again/);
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

  // applied again, "Remove plan" clears the week, the draft and every calendar entry of it
  await T('(LF_ACT.mgSave(), 1)'); await go(3000);
  assert.ok((await events()).length, 'in the calendar again');
  assert.ok(Object.keys((await all())['_mw_2026-W53'].slots).length);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await act('mgRemove'); await page.click('#lfAskDlg [data-lf="askYes"]'); await page.waitForTimeout(300); await go(2500);
  assert.deepStrictEqual(await events('.*Scheduled|^(Cook|Dinner|Lunch|Groceries|Get ready)'), []);
  const none = (await all())['_mw_2026-W53'];
  assert.deepStrictEqual([none.slots, none.batches, none.sessions], [{}, {}, {}]);
  assert.ok(!(await all())[id], 'the draft is gone');
  assert.equal(await page.locator('[data-lf="mgRemove"]').count(), 0, 'nothing left to remove');
});
/* the Sunday is taken: another day, or nothing, but never over the appointment */
const blocked = () => open({ events: { ...late, p: [ev('2027-01-10', 8, 22, 'Family day', 'Linz')] } }, async t => {
  await auto(t);
  assert.ok((await t.draft()).sessions.every(s => s.d !== '2027-01-10'));
});

/* a trip over several days: the kitchen is asked for, and nothing is planned before */
const holiday = () => open({ events: { u: [], t: [], p: [{ id: 'ski', summary: 'Skiing trip', location: 'Zell am See', start: { date: '2027-01-12' }, end: { date: '2027-01-15' } }] } },
  async t => {
    const { act, text, draft, page, names } = t;
    await auto(t);
    assert.match(await text('#mgGuideP'), /Skiing trip: will there be a kitchen\?/);
    assert.ok(!Object.keys(await names()).some(k => /1[234]\.dinner/.test(k)));
    await act('mgOne', '[data-q="kitchen"]');
    await page.locator('[data-lf="mgKitchen"][data-v="full"]').first().click(); await act('mgDone'); await act('mgFill');
    assert.ok(Object.keys(await names()).some(k => /1[23]\.dinner/.test(k)));
    assert.equal((await draft()).kitchen['2027-01-12'], 'full');
  });

/* recipes without times or storage: said, not guessed */
const missing = () => open({ docs: { _life_2027: { year: 2027, meals: true }, ...oats, _mr_x: { ...slow._mr_chili, name: 'Goulash', total: null, active: null, keeps: null }, _mr_y: { ...slow._mr_rice, keeps: null }, _mr_z: { ...slow._mr_lentils, keeps: null } } },
  async t => {
    const { act, draft, page } = t;
    await start(t, 'guided'); await act('msGo');
    for (let i = 0; i < 12 && (await t.T('mg.d.step')) !== 'how'; i++) await act('maNext');
    await act('maSet', '[data-v="ahead"]');
    while (await t.T('mg.d.step') !== 'wishes') await act('maNext');
    await act('mgRegen');
    assert.match(await t.text('#mgGuideP'), /How long do your dishes keep\?/);
    assert.ok((await draft()).sessions.every(s => s.slots.every(k => +new Date(k.slice(0, 10)) - +new Date(s.d) <= 864e5)), 'unknown storage: the next day at most');
    await act('mgKeeps'); assert.equal(await page.locator('dialog[open]').count(), 1);
  });

const stock = () => open({ docs: { ...docs, _mp: { items: { beef: { n: 'minced beef', q: 100, u: 'g', at: '2027-01-06' } } } } }, async t => {
  const { act, docs: all } = t, before = JSON.stringify((await all())._mp);
  await auto(t); await act('mgCheck'); await act('mgBack'); await act('mgUndo');
  assert.equal(JSON.stringify((await all())._mp), before, 'a draft that is not saved changes no stock');
});

/* C01: people eating each repeated meal survive approval and portion accounting */
const peopleCounts = () => open({ docs: {
  ...docs,
  _mr_broth: rec('Rindsuppe', 30, 4, '1000 g beef bones'),
  _mr_goulash: rec('Rindsgulasch', 60, 4, '800 g beef', { components: [{ recipe: 'broth', name: 'Rindsuppe', portions: 4 }] }),
} }, async t => {
  const { T, apply, save, docs: all } = t, first = '2027-01-11.dinner', second = '2027-01-12.dinner';
  await start(t, 'self');
  await T(`(() => {
    const r = mgRecipes().find(x => x.id === "goulash");
    mgPut(mg.d, "${first}", r);
    mg.d.ppl = { "${first}": 2, "${second}": 2 };
    mg.d.plan["${second}"] = { ...mg.d.plan["${first}"], batch: mg.d.plan["${first}"].batch };
    lfDraw();
    return 1;
  })()`);
  const built = await T('mgBuild(mg.d)');
  assert.deepStrictEqual([built.slots[first].n, built.slots[second].n, built.batches[built.slots[first].batch].portions], [2, 2, 4]);
  await apply();
  await save();
  const week = (await all())[W], batch = week.slots[first].batch, portion = await T(`lmPortions([lmvWeek("${W}")]).find(x => x.id === "${batch}")`);
  assert.deepStrictEqual([week.slots[first].n, week.slots[second].n, portion.made, portion.planned, portion.left], [2, 2, 4, 4, 0]);
  assert.deepStrictEqual([week.batches[batch].recipe, (await T(`lmShopping(lmvWeek("${W}"), lmvRecipes(), null, "2027-01-11").flatMap(g => g.items).find(x => x.key === "beef bone").need`))], ['goulash', [{ q: 1000, u: 'g' }]]);
});

/* six: a dinner slot can have separate courses with their own scaled recipes */
const multiCourse = () => open({ docs: {
  ...docs,
  _mr_oysters: rec('Oysters', 10, 2, '6 pcs oysters'),
  _mr_tiramisu: rec('Tiramisu', 20, 2, '250 g mascarpone'),
} }, async t => {
  const { T, page, draft } = t, key = '2027-01-11.dinner';
  await start(t, 'self');
  await T(`(() => { mgPut(mg.d, "${key}", mgRecipes().find(x => x.id === "oysters")); lfDraw(); return 1; })()`);
  await page.locator(`.lmvCell[data-slot="${key}"]`).click();
  await t.go(300);
  await t.act('mgCoursePick');
  await t.act('mgForSlot', '[data-id="tiramisu"]');
  const plan = (await draft()).plan[key], built = await T('mgBuild(mg.d)');
  assert.deepStrictEqual(plan.courses.map(x => x.name), ['Tiramisu']);
  assert.deepStrictEqual(built.slots[key].courses.map(x => x.recipe), ['tiramisu']);
  assert.ok((await T('mgShopNeed(mg.d).items.map(x => x.n)')).includes('mascarpone'), 'the selected course contributes its ingredients');
});

const savedCourse = () => open({ persist: true, docs: {
  ...docs,
  _mp_prefs: { people: 3 },
  _mr_oysters: rec('Oysters', 10, 2, '6 pcs oysters'),
  _mr_tiramisu: rec('Tiramisu', 20, 2, '250 g mascarpone'),
  [W]: {
    slots: { '2027-01-11.dinner': { kind: 'cook', batch: 'dinner' } },
    batches: { dinner: { recipe: 'oysters', name: 'Oysters', portions: 2, d: '2027-01-11' } },
  },
} }, async t => {
  const { page, act, docs: all } = t, key = '2027-01-11.dinner';
  await page.locator(`.lmvCell[data-slot="${key}"]`).click();
  await t.go(300);
  await act('mwAddCourse');
  await act('mwCourse', '[data-id="tiramisu"]');
  assert.deepStrictEqual((await all())[W].slots[key].courses.map(x => [x.recipe, x.portions]), [['tiramisu', 3]]);
  await act('mwCourseBy', '[data-by="1"]');
  assert.deepStrictEqual((await all())[W].slots[key].courses.map(x => x.portions), [4]);
  const need = await t.T(`lmShopping(lmvWeek("${W}"), lmvRecipes(), null, "2027-01-11").flatMap(g => g.items).map(x => x.key).sort()`);
  assert.deepStrictEqual(need, ['mascarpone', 'oyster']);
  await page.reload();
  await t.go(1200);
  assert.deepStrictEqual((await all())[W].slots[key].courses.map(x => [x.recipe, x.portions]), [['tiramisu', 4]]);
});

const tableRoundTrip = () => open({ docs: {
  ...docs,
  _mr_tiramisu: rec('Tiramisu', 20, 2, '250 g mascarpone'),
} }, async t => {
  const { T, page, go, docs: all } = t, key = '2027-01-11.dinner';
  await start(t, 'self');
  const row = await T(`(() => {
    const main = mgRecipes().find(x => x.id === "chili");
    mgPut(mg.d, "${key}", main);
    mg.d.ppl = { "${key}": 4 };
    mgPut(mg.d, "${key}", mgRecipes().find(x => x.id === "tiramisu"), { course: true });
    Object.assign(mg.d.plan["${key}"].courses[0], { portions: 3, optional: true, selected: false });
    const tableRecipe = (id, tid) => {
      const recipe = mgRecipes().find(x => x.id === id);
      return { id: "_mr_kn-" + id, tid, data: recipe };
    };
    wfLink.recipes = [tableRecipe("chili", "table-chili"), tableRecipe("tiramisu", "table-tiramisu")];
    const built = mgBuild(mg.d), slot = built.slots["${key}"], batch = built.batches[slot.batch];
    return { d: "2027-01-11", meal: "dinner", kind: slot.kind, name: batch.name, recipeId: "table-chili",
      portions: batch.portions, batch: slot.batch, n: slot.n,
      courses: slot.courses.map(x => ({ ...x, recipeId: "table-tiramisu" })) };
  })()`);
  await T(`(window.__take = wtPlanTake(${JSON.stringify(row)}).then(Boolean), 1)`);
  await go(1200);
  assert.equal(await page.evaluate(() => window.__take), true);
  const week = (await all())[W], slot = week.slots[key],
    fromBridge = await T(`wtPlan().find(x => x.d === "2027-01-11" && x.meal === "dinner")`);
  assert.deepStrictEqual([slot.n, slot.courses.map(x => [x.recipe, x.portions, x.optional, x.selected])], [4, [['tiramisu', 3, true, false]]]);
  assert.deepStrictEqual([fromBridge.n, fromBridge.courses.map(x => [x.recipeId, x.portions, x.optional, x.selected])], [4, [['table-tiramisu', 3, true, false]]]);
});

/* final approval keeps external meal records unless each slot was explicitly selected to replace */
const externalMeals = async () => {
  const slots = ['2027-01-11.dinner', '2027-01-12.dinner', '2027-01-13.dinner', '2027-01-14.dinner', '2027-01-15.dinner'],
    source = Object.fromEntries(slots.map((key, i) => [key, { kind: 'cook', batch: `phone-${i}`, origin: 'table' }])),
    batches = Object.fromEntries(slots.map((key, i) => [`phone-${i}`, { recipe: 'chili', name: `Phone meal ${i}`, portions: 2, d: key.slice(0, 10) }])),
    run = async (replace) => {
      let result;
      await open({ docs: { ...docs, [W]: { slots: source, batches } } }, async t => {
      const { T, apply, save, docs: all, draft, page } = t,
        planned = Object.fromEntries(slots.map((key, i) => [key, { kind: 'fresh', recipe: 'chili', name: `Replacement ${i}`, batch: `replacement-${i}`, tier: 0, own: true }]));
      await start(t, 'self');
      await T(`(() => { mg.d.plan = ${JSON.stringify(planned)}; mg.d.replace = ${JSON.stringify(replace)}; lfDraw(); return 1; })()`);
      await apply();
      await save();
      const snapshot = await all();
        result = { week: snapshot[W], keys: Object.keys(snapshot).filter(k => /_mw_|_mp_/.test(k)), draft: await draft(), review: await page.locator('#mrP').innerText().catch(() => '') };
      });
      return result;
    };
  let result = await run([]);
  assert.ok(result.week, JSON.stringify({ keys: result.keys, status: result.draft.status, plan: result.draft.plan, review: result.review }));
  let week = result.week;
  assert.deepStrictEqual(slots.map(key => week.slots[key].batch), slots.map((_, i) => `phone-${i}`), 'actual approval keeps all five external meals by default');
  result = await run([slots[0]]);
  week = result.week;
  assert.deepStrictEqual(slots.map(key => week.slots[key].batch), [`replacement-0`, ...slots.slice(1).map((_, i) => `phone-${i + 1}`)], 'actual approval replaces only an explicitly selected meal');
};

/* every step with the keyboard */
const keyboard = () => open({}, async ({ page, go, draft, docs: all }) => {
  const enter = async sel => { await page.locator(sel).first().focus(); await page.keyboard.press('Enter'); await go(600); };
  await enter('[data-lf="mgWay"][data-way="auto"]');
  await enter('.lmvCell[data-slot="2027-01-15.dinner"]');
  assert.ok((await draft()).sel.includes('2027-01-15.dinner'));
  await enter('[data-lf="mgRegen"]');
  await enter('.lmvCell[data-slot="2027-01-12.dinner"]');
  assert.ok(await page.locator('#lfPop').isVisible());
  await enter('#lfPop [data-lf="mgLockIt"]');
  assert.equal((await draft()).plan['2027-01-12.dinner'].lock, true);
  await enter('[data-lf="mgCheck"]'); await enter('.msBar .pri'); await enter('.msBar .pri'); await enter('[data-lf="mgSave"]'); await go(2500);
  assert.equal(Object.keys((await all())[W].slots).length, 9);
});

/* what Your next week has planned but not written into the calendar yet takes time too */
const nextWeek = () => { const at = h => +new Date(iso('2027-01-11', h));
  return open({ events: early, docs: { ...docs, '_lw_2027-W02': { week: '2027-W02', from: '2027-01-11', way: 'auto', status: 'draft', answers: { off: ['gone'] },
    ops: { a: { id: 'a', kind: 'goal', name: 'Course work', s: at(16.5), e: at(20.5), status: 'planned' }, gone: { id: 'gone', kind: 'goal', name: 'Left out', s: at(21), e: at(22), status: 'planned' } } } } },
  async t => {
    const { T, draft } = t;
    const names = await T('mgEvents().events.filter(e => e.draft).map(e => e.name)');
    assert.deepStrictEqual(names, ['Course work']);
    await auto(t);
    const m = (await draft()).plan['2027-01-11.dinner'];
    assert.ok(!m || m.kind !== 'fresh' || m.start >= at(20.5) || m.end <= at(16.5), 'not cooked during the block');
  }); };

/* Morrow Table itself: the usual breakfast becomes a recipe there, and a dish cooked there is marked in the plan */
const inTable = () => open({ docs: { ...docs, _mr_oats: undefined }, now: '2027-01-10T10:00:00+01:00' }, async t => {
  const { page, go, act, apply, save, docs: all, T, names } = t;
  const table = () => page.evaluate(() => JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}').recipes || {});
  const until = async (f, what) => { for (let i = 0; i < 80; i++) { if (await f()) return; await page.waitForTimeout(100); await go(300); } assert.fail(what); };
  await auto(t);
  await act('mgEggs');
  await until(async () => (await table())['breakfast-eggs'], 'the recipe arrives in Morrow Table');
  assert.match((await table())['breakfast-eggs'].name, /Eggs, toast/);
  await until(async () => Object.values(await names()).some(n => /Eggs, toast/.test(n)) || (await act('mgRegen'), false), 'and in the plan');
  await apply(); await save();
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
const logging = () => open({ viewport: undefined, now: '2027-01-12T12:00:00+01:00', docs: { ...docs, [W]: { slots: { '2027-01-12.dinner': { kind: 'cook', batch: 'b' }, '2027-01-12.lunch': { kind: 'out', note: 'Canteen' }, '2027-01-13.dinner': { kind: 'cook', batch: 'b', ok: true } }, batches: { b: { recipe: 'chili', name: 'Chili', portions: 4, d: '2027-01-12' } } } } },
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
  for (const t of [regular, pattern, guided, self, ready, mixed, session, crossYear, blocked, holiday, missing, stock, peopleCounts, multiCourse, savedCourse, tableRoundTrip, externalMeals, keyboard, nextWeek, inTable, shopping, logging]) {
    if (only && !only.split(',').includes(t.name)) continue;
    await t();
    console.log('ok ' + t.name);
  }
})().catch(app.die);
module.exports = { docs, late, early, slow, quick, oats, ev };
