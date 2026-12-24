// Meals view: starters to slot, portions and leftovers, shopping list and pantry, suggestions, recipe dialog,
// planner functions, goals from meals, escaping, failing writes and both themes. Made-up data only.
const assert = require('assert'), app = require('./harness.js');
const { spring, at, iso } = require('./life-seed.js');

const rec = (name, total, serves, lines, extra = {}) => ({ name, serves, active: 15, total, tags: ['vegetarian'], steps: '', fav: false,
  ing: lines.split(';').map(l => { const [q, u, ...n] = l.split(' '); return { n: n.join(' '), q: +q, u: u === '-' ? '' : u, aisle: '' }; }), ...extra });
const recipes = {
  _mr_pasta: rec('Tomato pasta', 25, 2, '200 g pasta;400 g canned tomatoes;1 - onion', { fav: true }),
  _mr_soup: rec('Lentil soup', 40, 4, '250 g red lentils;2 - carrots;1 - onion;1.2 l vegetable stock', { keeps: 3, tags: ['vegetarian', 'batch'] }),
  _mr_curry: rec('Chickpea curry with coconut and spinach', 35, 4, '480 g chickpeas;400 ml coconut milk;250 g rice'),
  _mr_oats: rec('Overnight oats', 5, 1, '60 g oats;120 ml milk;1 - banana', { tags: ['quick'] }),
  _mr_chili: rec('Chili with beans', 50, 4, '400 g minced beef;400 g canned beans;2 - onions', { tags: ['batch'] }),
};
const W12 = '_mw_2027-W12', W13 = '_mw_2027-W13', W14 = '_mw_2027-W14';
const meals = {
  ...structuredClone(spring.docs),
  _life_2027: { ...spring.docs._life_2027, meals: true },
  ...recipes,
  _lg_cook: { ...spring.docs._lg_cook, source: { type: 'meals', match: 'home' } },
  _lg_bal: { ...spring.docs._lg_cook, name: 'Balanced meals', source: { type: 'meals', match: 'balanced' } },
  [W12]: { slots: { '2027-03-28.dinner': { kind: 'cook', batch: 'chili1', ok: true } },
    batches: { chili1: { recipe: 'chili', name: 'Chili with beans', portions: 3, d: '2027-03-28', done: true } } },
  [W13]: { slots: {
      '2027-03-29.breakfast': { kind: 'quick', ok: true },
      '2027-03-29.dinner': { kind: 'cook', batch: 'soup1', ok: true, bal: true },
      '2027-03-30.lunch': { kind: 'left', batch: 'soup1', ok: true },
      '2027-03-30.dinner': { kind: 'takeaway' },
      '2027-03-31.lunch': { kind: 'left', batch: 'chili1' },
      '2027-03-31.dinner': { kind: 'cook', batch: 'pasta1' } },
    batches: { soup1: { recipe: 'soup', name: 'Lentil soup', portions: 4, d: '2027-03-29', done: true },
      pasta1: { recipe: 'pasta', name: 'Tomato pasta', portions: 2, d: '2027-03-31' } },
    extra: [{ n: 'dish soap', q: null, u: '' }] },
  _mp: { items: { pasta: { n: 'pasta', q: 500, u: 'g', at: '2027-03-01' } } },
};
const events = { ...spring.events, p: [...spring.events.p,
  { id: 'din', summary: 'Dinner with Alex', start: { dateTime: iso('2027-04-01', 19) }, end: { dateTime: iso('2027-04-01', 21) } }] };
module.exports = { meals, events };

const open = (docs, fn, extra = {}) => app(docs, async ctx => {
  const { page, go, T } = ctx;
  await go(1000); await T('lfGo("meals")'); await go(900);
  await fn({ ...ctx,
    click: async sel => { await page.click(sel); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(600); },
    text: sel => page.locator(sel).first().innerText(),
    doc: async id => (await ctx.docs())[id],
    toast: () => page.locator('#tMsg').innerText(),
    undo: async () => { await page.click('#tUndo'); await go(600); },
    cell: k => `.lmvCell[data-slot="${k}"]` });
}, { now: spring.now, events, hash: '#life', ...extra });

const starters = () => open({ _life_2027: { year: 2027, meals: true } }, async ({ page, go, click, text, doc, docs, cell, toast, undo }) => {
  assert.match(await text('#lmvShopP'), /Empty\. It fills from what you cook/);
  assert.match(await text('#lmvCookP'), /Nothing to cook yet/);
  await click(cell('2027-04-03.dinner'));
  assert.match(await text('#lfPop'), /No recipes yet/);
  await page.keyboard.press('Escape');
  await page.check('#lmvSt0'); await page.check('#lmvSt2'); await click('[data-lf="lmvStarters"]');
  let all = Object.entries(await docs()).filter(([k]) => k.startsWith('_mr_')).map(([, v]) => v);
  assert.deepStrictEqual(all.map(r => r.name).sort(), ['Lentil soup', 'Tomato pasta']);
  await undo();
  assert.ok(!Object.keys(await docs()).some(k => k.startsWith('_mr_')));
  await click('[data-lf="lmvStarters"]');

  // starter → slot: popover, recipe, portions from serves
  await click(cell('2027-04-03.dinner'));
  await page.selectOption('#lmvRec', { label: 'Lentil soup' });
  assert.equal(await page.inputValue('#lmvPort'), '4');
  const box = await page.locator(cell('2027-04-04.dinner')).boundingBox();
  await click('[data-lf="lmvCookHere"]');
  assert.deepStrictEqual(await page.locator(cell('2027-04-04.dinner')).boundingBox(), box, 'nothing moved');
  const week = await doc(W13), [id, batch] = Object.entries(week.batches)[0];
  assert.deepStrictEqual([batch.portions, batch.d], [4, '2027-04-03']);
  assert.deepStrictEqual(week.slots['2027-04-03.dinner'], { kind: 'cook', batch: id });
  assert.match(await text(cell('2027-04-03.dinner')), /Lentil soup\s+Cook/);
  assert.match(await text('#lmvCookP'), /1 of 4 assigned/);

  // shopping list, ticks, hand-added item, copy
  const shop = await text('#lmvShopP');
  for (const t of [/PRODUCE/i, /red lentils/, /250 g/, /to buy/]) assert.match(shop, t);
  await page.check('[aria-label="Bought: red lentils"]'); await go(600);
  await click('.lmvItem:has-text("carrot") [data-lf="lmvHave"]');
  let w = await doc(W13);
  assert.ok(Object.keys(w.bought).length === 1 && Object.keys(w.have).length === 1);
  assert.equal((await docs())._mp, undefined, 'pantry only on request');
  await page.fill('#lmvAdd', '2 l milk'); await page.press('#lmvAdd', 'Enter'); await go(600);
  assert.equal(await page.inputValue('#lmvAdd'), '');
  assert.deepStrictEqual((await doc(W13)).extra, [{ n: 'milk', q: 2, u: 'l' }]);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } } }));
  await click('[data-lf="lmvCopy"]');
  const copied = await page.evaluate(() => window.__copied);
  assert.match(copied, /Dairy\n- milk: 2 l/);
  assert.ok(!/lentils|carrot/.test(copied), 'bought and owned stay off');
  await click('[aria-label="Remove milk"]');
  assert.deepStrictEqual((await doc(W13)).extra, []);
  assert.match(await toast(), /Removed/);
});

const portions = () => open(meals, async ({ page, go, click, text, doc, cell, toast, undo }) => {
  // the earlier week's leftovers are offered first; taking and cancelling gives the portion back
  await click(cell('2027-04-01.lunch'));
  assert.match(await text('#lfPop'), /Leftovers and open portions[\s\S]*Chili with beans\s+1 portion free/);
  await click('#lfPop [data-batch="soup1"]');
  assert.deepStrictEqual((await doc(W13)).slots['2027-04-01.lunch'], { kind: 'left', batch: 'soup1' });
  assert.match(await text('#lmvCookP'), /3 of 4 assigned/);
  await click(cell('2027-04-01.lunch'));
  await click('#lfPop [data-lf="lmvClear"]');
  assert.match(await toast(), /1 portion of Lentil soup is free again/);
  assert.match(await text('#lmvCookP'), /2 of 4 assigned/);

  // drag a portion; no portion left and before cooking are refused
  await page.dragAndDrop('[data-lmvdrag="b:soup1"] > b', cell('2027-04-02.lunch')); await go(600);
  assert.equal((await doc(W13)).slots['2027-04-02.lunch'].batch, 'soup1');
  await page.dragAndDrop('[data-lmvdrag="b:pasta1"] > b', cell('2027-03-29.lunch')); await go(600);
  assert.match(await toast(), /after this meal/);
  await page.dragAndDrop('[data-lmvdrag="b:pasta1"] > b', cell('2027-04-01.lunch')); await go(600);
  await page.dragAndDrop('[data-lmvdrag="b:pasta1"] > b', cell('2027-04-02.lunch')); await go(600);
  assert.match(await toast(), /No portion of Tomato pasta is left/);
  await page.dragAndDrop('[data-lmvdrag="r:oats"] .lmvName', cell('2027-04-03.breakfast')); await go(600);
  assert.match(await text(cell('2027-04-03.breakfast')), /Overnight oats/);

  // two quick clicks lose nothing
  await page.evaluate(() => { const b = document.querySelector('[data-lf="lmvPortions"][data-id="soup1"][data-by="1"]'); b.click(); document.querySelector('[data-lf="lmvPortions"][data-id="soup1"][data-by="1"]').click(); });
  await go(900);
  assert.equal((await doc(W13)).batches.soup1.portions, 6);
  await page.evaluate(() => { window.T('lmvSetSlot("2027-04-04.lunch", {kind:"out"}); lmvSetSlot("2027-04-04.dinner", {kind:"quick"})'); });
  await go(900);
  let w = await doc(W13);
  assert.ok(w.slots['2027-04-04.lunch'] && w.slots['2027-04-04.dinner']);

  // a batch of this week feeds next week
  await click('[data-lf="lmvShift"][data-by="7"]');
  assert.match(await text('#lmvGridP .pnh'), /5\.–11\.4\. · Week 14/);
  await click(cell('2027-04-05.dinner'));
  await click('#lfPop [data-batch="soup1"]');
  assert.deepStrictEqual((await doc(W14)).slots['2027-04-05.dinner'], { kind: 'left', batch: 'soup1' });
  assert.match(await text('#lmvCookP'), /Left from last week[\s\S]*Lentil soup/);
  assert.match(await text(cell('2027-04-05.dinner')), /Lentil soup\s+Leftovers/);
  await click('[data-lf="lmvShift"][data-by="0"]');

  // removing a batch removes its meals in both weeks, with one undo
  await click('[data-lf="lmvDrop"][data-id="soup1"]');
  assert.equal((await doc(W14)).slots['2027-04-05.dinner'], undefined);
  assert.equal((await doc(W13)).slots['2027-03-29.dinner'], undefined);
  await undo();
  assert.ok((await doc(W14)).slots['2027-04-05.dinner'] && (await doc(W13)).batches.soup1);
});

const goals = () => open(meals, async ({ page, go, click, text, doc, cell, T }) => {
  const count = async id => T(`lfEntries("${id}").filter(e => e.src === "meals").length`);
  const home = await count('cook'), bal = await count('bal');
  assert.deepStrictEqual([home, bal], [3, 1]);
  await click(cell('2027-03-31.lunch'));
  await click('#lfPop [data-field="ok"]'); await click('#lfPop [data-field="bal"]');
  assert.deepStrictEqual([await count('cook'), await count('bal')], [4, 2]);
  await click('#lfPop [data-field="ok"]'); await click('#lfPop [data-field="ok"]');
  assert.deepStrictEqual([await count('cook'), await count('bal')], [4, 2], 'once only');
  await page.keyboard.press('Escape');
  // one click for a past day; the future cannot be ticked
  await click('[data-lf="lmvAte"][data-d="2027-03-31"]');
  assert.equal(await count('cook'), 5);
  assert.equal(await page.locator('[data-lf="lmvAte"][data-d="2027-03-31"]').count(), 0);
  await click(cell('2027-03-30.dinner')); await page.keyboard.press('Escape');
  await T('lmvSetSlot("2027-04-03.dinner", {kind:"quick"})'); await go(600);
  await click(cell('2027-04-03.dinner'));
  assert.ok(await page.locator('#lfPop [data-field="ok"]').isDisabled());
  await page.keyboard.press('Escape');
  // the calendar's dinner is only proposed
  assert.equal((await doc(W13)).slots['2027-04-01.dinner'], undefined);
  assert.match(await text(cell('2027-04-01.dinner')), /Dinner with Alex\s+Mark as out/);
  await click(cell('2027-04-01.dinner') + ' [data-lf="lmvOut"]');
  assert.deepStrictEqual((await doc(W13)).slots['2027-04-01.dinner'], { kind: 'out', note: 'Dinner with Alex' });
  // breakfast folds and stays folded
  await click('[data-lf="lmvFold"]');
  assert.equal(await page.locator(cell('2027-03-29.breakfast')).count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('todo-meals-breakfast')), '1');
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'no page scroll');
});

const pantryAndSuggest = () => open(meals, async ({ page, go, click, text, doc, docs, T }) => {
  // old stock is asked again
  assert.match(await text('#lmvShopP'), /please check: 500 g from 1\.3\./);
  await click('[data-lf="lmvStill"]');
  assert.equal((await doc('_mp')).items.pasta.at, '2027-04-01');
  assert.ok(!/please check/.test(await text('#lmvShopP')));
  await click('.lmvPantry summary');
  await page.check('[data-lfc="lmvRemember"]');
  await click('.lmvItem:has-text("onion") [data-lf="lmvHave"]');
  assert.equal((await doc('_mp')).items.onion.at, '2027-04-01');
  assert.ok((await doc(W13)).have.onion);

  // a preview, nothing saved before it is accepted
  const before = JSON.stringify(await doc(W13));
  await click('[data-lf="lmvSuggest"]');
  assert.match(await text('#lmvSugDlg'), /Nothing is saved until you add it[\s\S]*portions:/);
  assert.equal(JSON.stringify(await doc(W13)), before);
  await click('#lmvSugDlg [data-lf="lmvAccept"]');
  const w = await doc(W13);
  assert.ok(Object.keys(w.batches).length > 2);
  assert.equal(w.slots['2027-04-01.dinner'], undefined, 'the calendar dinner stays free');
  assert.equal(w.slots['2027-03-31.dinner'].batch, 'pasta1', 'filled slots stay');

  // planner functions
  const plan = await T('lfWeekMeals("2027-W13")');
  assert.ok(plan.cook.length >= 2 && plan.cook.every(c => c.batchId && c.recipeId && c.name && c.minutes > 0));
  assert.equal(plan.shop.minutes, 45);
  assert.equal(typeof plan.open, 'number');
  await T('lfMealCooked("2027-W13", "pasta1", true)'); await go(600);
  assert.equal((await doc(W13)).batches.pasta1.done, true);
  assert.ok(!(await T('lfWeekMeals("2027-W13")')).cook.some(c => c.batchId === 'pasta1'));
  assert.deepStrictEqual(await T('lfWeekMeals("2027-W40")'), { cook: [], shop: null, open: 14 });
});

const recipeDialog = () => open(meals, async ({ page, go, click, text, doc, docs, undo }) => {
  await click('[data-lf="lmvNew"]');
  await click('[data-lf="lmvSave"]');
  assert.match(await text('#lmvErr'), /name/);
  await page.fill('#lmvName', 'Test salad');
  await page.fill('#lmvIng', '2 tomatoes\n150 g feta\n1 tbsp olive oil\nsalt');
  assert.match(await text('#lmvPre'), /tomatoes[\s\S]*feta\s+150\s+g[\s\S]*salt\s+some/);
  await page.selectOption('#lmvPre select[data-key="feta"]', 'other');
  await page.fill('#lmvKeeps', '2'); await page.fill('#lmvTags', 'quick, cold');
  await click('[data-lf="lmvSave"]');
  const find = async () => Object.entries(await docs()).find(([, v]) => v.name === 'Test salad');
  const [id, r] = await find();
  assert.deepStrictEqual([r.serves, r.keeps, r.tags, r.ing[1].aisle], [2, 2, ['quick', 'cold'], 'other']);
  await click(`.lmvName[data-id="${id.slice(4)}"]`);
  assert.match(await page.inputValue('#lmvIng'), /150 g feta/);
  assert.equal(await page.inputValue('#lmvPre select[data-key="feta"]'), 'other');
  await click('[data-lf="lmvDelete"]'); await click('#lfAskDlg [data-lf="askYes"]');
  assert.equal(await find(), undefined);
  await undo();
  assert.ok(await find());

  // search and filters
  await page.fill('#lmvQ', 'lentil'); await go(300);
  assert.equal(await page.locator('.lmvRec').count(), 1);
  await page.fill('#lmvQ', ''); await click('[data-lf="lmvTime"][data-min="30"]');
  assert.ok((await page.locator('.lmvRec').count()) < 6);

  await click('[data-lf="lmvPrefs"]');
  assert.match(await text('#lmvPrefDlg'), /word filter[\s\S]*not an allergy check/);
  await page.fill('#lmvAvoid', 'lentil, beef'); await page.fill('#lmvMaxMin', '30');
  await click('[data-lf="lmvSavePrefs"]');
  assert.deepStrictEqual((await doc('_life_2027')).mealPrefs, { avoid: ['lentil', 'beef'], tags: [], maxMin: 30 });
  await click('[data-lf="lmvSuggest"]');
  assert.ok(!/Lentil soup|Chili/.test(await text('#lmvSugDlg')));
});

const evil = '<img src=x onerror="window.__pwn=1">"\'&';
const hostile = () => open({ ...meals, _mr_evil: { ...rec(evil, 10, 2, '1 - x'), ing: [{ n: evil, q: 1, u: evil }], tags: [evil], steps: evil },
  [W13]: { slots: { '2027-03-29.lunch': { kind: 'out', note: evil }, '2027-03-29.dinner': { kind: 'cook', batch: 'e' } },
    batches: { e: { recipe: 'evil', name: evil, portions: 2, d: '2027-03-29' } }, extra: [{ n: evil, q: 1, u: evil }] },
  _mp: { items: { x: { n: evil, q: 1, u: evil, at: '2027-01-01' } } } },
  async ({ page, go, click, cell }) => {
    await click(cell('2027-03-29.dinner')); await page.keyboard.press('Escape');
    await click(cell('2027-04-03.dinner')); await page.keyboard.press('Escape');
    await click('.lmvName[data-id="evil"]'); await page.keyboard.press('Escape');
    await click('[data-lf="lmvSuggest"]'); await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.__pwn), undefined);
    assert.equal(await page.locator('#life img, dialog img, #lfPop img').count(), 0);
  }, { events: { p: [{ id: 'h', summary: 'Dinner ' + evil, start: { dateTime: iso('2027-04-02', 19) }, end: { dateTime: iso('2027-04-02', 20) } }] } });

const failing = () => open(meals, async ({ page, go, click, text, doc, cell, toast }) => {
  await page.evaluate(() => { window.__dbFail = () => true; });
  const before = JSON.stringify(await doc(W13));
  await click(cell('2027-04-03.dinner')); await click('#lfPop [data-kind="out"]');
  assert.match(await toast(), /Saving failed/);
  assert.equal(JSON.stringify(await doc(W13)), before);
  assert.ok(!/Eating out/.test(await text(cell('2027-04-03.dinner'))));
  await page.fill('#lmvAdd', 'bread'); await click('[data-lf="lmvAddItem"]');
  assert.equal(await page.inputValue('#lmvAdd'), 'bread', 'the text stays');
});

const hidden = () => app({ _life_2027: { year: 2027 } }, async ({ page, go, T }) => {
  await go(1000);
  assert.equal(await T('lfHasView("meals")'), false);
}, { now: spring.now, hash: '#life' });

/* the new year has no preferences of its own yet: the words to avoid still hold. Leftovers end when the recipe does */
const prefsStay = () => { const docs = structuredClone(meals); docs._life_2027.mealPrefs = { avoid: ['coconut'], tags: [], maxMin: null };
  docs._life_2028 = { year: 2028 };
  return open(docs, async ({ T }) => {
    await T('(lfSetYear(2028), 1)');
    assert.deepStrictEqual(await T('lmvPrefs().avoid'), ['coconut']);
    const plan = await T('lmvProposeWeek("2027-04-12")');
    assert.ok(plan.length && !plan.some(p => /coconut/.test(p.name)));
    const soup = plan.find(p => p.recipe === 'soup');
    if (soup) assert.ok(soup.slots.every(k => k.slice(0, 10) <= new Date(Date.parse(soup.slots[0].slice(0, 10)) + 3 * 864e5).toISOString().slice(0, 10)), soup.slots.join());
  }); };
const dark = () => open(meals, async ({ click, page }) => {
  await click('[data-lf="lmvSuggest"]'); await page.keyboard.press('Escape');
}, { colorScheme: 'dark', viewport: { width: 1280, height: 720 } });

if (require.main === module) (async () => {
  const only = process.argv[2];
  for (const t of [starters, portions, goals, pantryAndSuggest, recipeDialog, hostile, failing, prefsStay, hidden, dark]) {
    if (only && t.name !== only) continue;
    await t();
    console.log('ok ' + t.name);
  }
})().catch(app.die);
