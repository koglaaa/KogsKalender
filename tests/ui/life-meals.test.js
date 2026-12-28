// Meals view: starters to slot, portions and leftovers, shopping list and pantry, suggestions, recipe dialog,
// planner functions, goals from meals, escaping, failing writes and both themes. Made-up data only.
const assert = require('assert'), app = require('./harness.js');
const { spring, at, iso } = require('./life-seed.js');

const rec = (name, total, serves, lines, extra = {}) => ({ name, serves, active: 15, total, tags: ['vegetarian'], steps: '', fav: false,
  ing: lines.split(';').map(l => { const [q, u, ...n] = l.split(' '); return { n: n.join(' '), q: +q, u: u === '-' ? '' : u, aisle: '' }; }), ...extra });
const recipes = {
  _mr_pasta: rec('Tomato pasta', 25, 2, '200 g pasta;400 g canned tomatoes;1 - onion', { fav: true }),
  _mr_soup: rec('Lentil soup', 40, 4, '250 g red lentils;2 - carrots;1 - onion;1.2 l vegetable stock', { keeps: 4, tags: ['vegetarian', 'batch'] }),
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
  await go(1000); await T('lfGo("meals")'); await go(900); await T('mgShow("guide")'); await go(300);
  await fn({ ...ctx,
    /* a meal opens a small window here, as it does while the panel is hidden; the panel itself: see panel() */
    click: async sel => { const pop = /^\.lmvCell\S+$/.test(sel); if (pop) await T('mgSetShut(true)'); await page.click(sel); if (pop) await T('mgSetShut(false)'); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(600); },
    text: sel => page.locator(sel).first().innerText(),
    doc: async id => (await ctx.docs())[id],
    toast: () => page.locator('#tMsg').innerText(),
    undo: async () => { await page.click('#tUndo'); await go(600); },
    dishes: async () => { const was = await T('mg.tab'); await T('mgShow("cook")'); await go(300); const t = await page.locator('#lmvCookP').innerText(); await T(`mgShow("${was}")`); await go(300); return t; },
    tab: async t => { await page.click(`[data-lf="mgTab"][data-tab="${t}"]`); await go(500); },
    cell: k => `.lmvCell[data-slot="${k}"]` });
}, { now: spring.now, events, hash: '#life', ...extra });

const starters = () => open({ _life_2027: { year: 2027, meals: true }, _mr_soup: recipes._mr_soup, _mr_pasta: recipes._mr_pasta }, async ({ page, go, click, text, doc, docs, cell, tab, dishes }) => {
  await tab('prep');
  assert.match(await text('#lmvShopP'), /Pick a dish for a day/);
  assert.match(await dishes(), /Nothing to cook yet/);

  // recipe → slot: popover, recipe, portions from serves
  await click(cell('2027-04-03.dinner'));
  await page.selectOption('#lmvRec', { label: 'Lentil soup' });
  assert.equal(await page.inputValue('#lmvPort'), '4');
  const box = await page.locator(cell('2027-04-04.dinner')).boundingBox();
  await click('[data-lf="lmvCookHere"]');
  assert.deepStrictEqual(await page.locator(cell('2027-04-04.dinner')).boundingBox(), box, 'nothing moved');
  const week = await doc(W13), [id, batch] = Object.entries(week.batches)[0];
  assert.deepStrictEqual([batch.portions, batch.d], [4, '2027-04-03']);
  assert.deepStrictEqual(week.slots['2027-04-03.dinner'], { kind: 'cook', batch: id });
  assert.match(await text(cell('2027-04-03.dinner')), /Lentil soup\s+40 min\s+4 missing/);
  assert.match(await dishes(), /3 of 4 portions free/);

  // what is missing, what is at home, as text
  assert.match(await text('#lmvShopP'), /red lentils\s+250 g/);
  await click('.lmvItem:has-text("carrot") [data-lf="lmvHave"]');
  const w = await doc(W13);
  assert.ok(Object.keys(w.have).length === 1);
  assert.equal((await docs())._mp, undefined, 'the pantry stays as it is');
  assert.match(await text('#lmvShopP'), /At home or bought \(1\)/);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copied = t; } } }));
  await click('[data-lf="lmvCopy"]');
  const copied = await page.evaluate(() => window.__copied);
  assert.match(copied, /red lentils: 250 g/);
  assert.ok(!/carrot/.test(copied), 'owned stays off');

  // what somebody has put on the list is not asked for again; after sending, only the lines left out then stay out
  const needs = (list, line = "{ name: 'onion', checked: false }") => page.evaluate(([l, o]) => window.T(`(() => { const was = wtLive; wtLive = { ...wtFood(), at: 9e15, shop: [${o}] };
    const out = lmvNeeds({ ...lmvWeek(lmvShown()), list: ${l} }).map((x) => x.name); wtLive = was; return out; })()`), [list, line]);
  // ... but only if it is enough, and never because another week's plan has sent it
  assert.ok((await needs('null', "{ name: 'red lentils', q: 100, u: 'g', checked: false }")).includes('red lentils'), 'too little on the list');
  assert.ok(!(await needs('null', "{ name: 'red lentils', q: 900, u: 'g', checked: false }")).includes('red lentils'));
  assert.ok((await needs('null', "{ name: 'red lentils', q: 900, u: 'g', week: '2027-W20', checked: false }")).includes('red lentils'), 'a line of another week');
  assert.deepStrictEqual(await page.evaluate(() => window.T('[LMV_UNITS.clove, LMV_UNITS.cup]')), ['clove', 'cup']);
  assert.ok(!(await needs('null')).includes('onion'));
  assert.ok((await needs('{ at: 1, n: 3 }')).includes('onion'), 'a line the plan itself has sent is kept up to date');
  assert.ok(!(await needs('{ at: 1, n: 2, skip: ["onion"] }')).includes('onion'));
  // planned is not done
  const when = (done, d) => page.evaluate(([x, y]) => window.T(`lmvWhen({ d: '${y}', done: ${x}, frozen: true }, lfToday())`), [done, d]);
  assert.match(await when(false, '2027-04-02'), /^to cook Fri 2\.4\./);
  assert.match(await when(false, '2027-03-29'), /not marked cooked/);
  assert.match(await when(true, '2027-03-29'), /^cooked Mon 29\.3\./);
  // one click puts the rest on the shopping list of Morrow Table, once
  await click('[data-lf="lmvSend"]');
  const listed = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}').shop || {}).filter(x => !x.del).map(x => x.name).sort());
  for (let i = 0; i < 40 && (await listed()).length < 3; i++) { await page.waitForTimeout(100); await go(200); }
  assert.deepStrictEqual(await listed(), ['onion', 'red lentils', 'vegetable stock']);
  for (let i = 0; i < 60 && await page.locator('[data-lf="lmvSend"]').count(); i++) { await page.waitForTimeout(100); await go(300); }
  assert.equal(await page.locator('[data-lf="lmvSend"]').count(), 0, 'not a second time');
});
const none = () => open({ _life_2027: { year: 2027, meals: true } }, async ({ click, text, cell, tab }) => {
  assert.match(await text('#mgGuideP'), /Add a few recipes/);
  await tab('recipes');
  assert.match(await text('.lmvRecipes'), /No recipes yet/);
  await click(cell('2027-04-03.dinner'));
  assert.match(await text('#lfPop'), /No recipes yet/);
});

const portions = () => open(meals, async ({ page, go, click, text, doc, cell, toast, undo, tab, dishes }) => {
  /* the message of the step before may lie over the last days */
  const drag = async (from, to) => { await page.evaluate(() => document.getElementById('toast').classList.remove('on')); await page.dragAndDrop(from, to); };
  await tab('recipes');
  // the earlier week's leftovers are offered first; taking and cancelling gives the portion back
  await click(cell('2027-04-01.lunch'));
  assert.match(await text('#lfPop'), /Portions still free[\s\S]*Chili with beans\s+1 portion free/);
  await click('#lfPop [data-batch="soup1"]');
  assert.deepStrictEqual((await doc(W13)).slots['2027-04-01.lunch'], { kind: 'left', batch: 'soup1' });
  assert.match(await dishes(), /1 of 4 portions free/);
  await click(cell('2027-04-01.lunch'));
  await click('#lfPop [data-lf="lmvClear"]');
  assert.match(await toast(), /1 portion of Lentil soup is free again/);
  assert.match(await dishes(), /2 of 4 portions free/);

  // drag a portion; no portion left and before cooking are refused
  // nor may it be older than the recipe says it keeps
  await tab('prep');
  await drag('[data-lmvdrag="b:soup1"] .mwT b', cell('2027-04-04.lunch')); await go(600);
  assert.match(await toast(), /Lentil soup keeps 4 days as you set/);
  await drag('[data-lmvdrag="b:soup1"] .mwT b', cell('2027-04-02.lunch')); await go(600);
  assert.equal((await doc(W13)).slots['2027-04-02.lunch'].batch, 'soup1');
  await drag('[data-lmvdrag="b:pasta1"] .mwT b', cell('2027-03-29.lunch')); await go(600);
  assert.match(await toast(), /after this meal/);
  await drag('[data-lmvdrag="b:pasta1"] .mwT b', cell('2027-04-01.lunch')); await go(600);
  await drag('[data-lmvdrag="b:pasta1"] .mwT b', cell('2027-04-02.lunch')); await go(600);
  assert.match(await toast(), /No portion of Tomato pasta is left/);
  await tab('recipes');
  await drag('[data-lmvdrag="r:oats"] .lmvName', cell('2027-04-03.breakfast')); await go(600);
  assert.match(await text(cell('2027-04-03.breakfast')), /Overnight oats/);

  // two quick clicks lose nothing
  await tab('prep');
  await page.evaluate(() => { const b = document.querySelector('[data-lf="lmvPortions"][data-id="soup1"][data-by="1"]'); b.click(); document.querySelector('[data-lf="lmvPortions"][data-id="soup1"][data-by="1"]').click(); });
  await go(900);
  assert.equal((await doc(W13)).batches.soup1.portions, 6);
  await page.evaluate(() => { window.T('lmvSetSlot("2027-04-04.lunch", {kind:"out"}); lmvSetSlot("2027-04-04.dinner", {kind:"quick"})'); });
  await go(900);
  let w = await doc(W13);
  assert.ok(w.slots['2027-04-04.lunch'] && w.slots['2027-04-04.dinner']);

  // a batch of this week feeds next week, when it keeps that long
  await page.evaluate(() => { window.T('lfSaveDoc("_mr_soup", { keeps: 7 })'); }); await go(500);
  await click('[data-lf="lmvShift"][data-by="7"]');
  assert.match(await text('#lmvGridP .pnh'), /5\.–11\.4\. · Week 14/);
  await click(cell('2027-04-05.dinner'));
  await click('#lfPop [data-batch="soup1"]');
  assert.deepStrictEqual((await doc(W14)).slots['2027-04-05.dinner'], { kind: 'left', batch: 'soup1' });
  assert.match(await dishes(), /Left from last week[\s\S]*Lentil soup/);
  assert.match(await text(cell('2027-04-05.dinner')), /Lentil soup\s+Leftovers/);
  await click('[data-lf="lmvShift"][data-by="0"]');

  // removing a batch removes its meals in both weeks, with one undo
  await click('[data-lf="lmvDrop"][data-id="soup1"]');
  assert.equal((await doc(W14)).slots['2027-04-05.dinner'], undefined);
  assert.equal((await doc(W13)).slots['2027-03-29.dinner'], undefined);
  await undo();
  assert.ok((await doc(W14)).slots['2027-04-05.dinner'] && (await doc(W13)).batches.soup1);
});

/* the panel on the right: a click shows the meal there and nothing in the week moves */
const panel = () => open(meals, async ({ page, go, text, doc, cell, tab }) => {
  await tab('week');
  const at = k => page.locator(cell(k)).boundingBox(), was = await at('2027-04-04.dinner');
  const act = async sel => { await page.click(sel); await go(700); };
  await act(cell('2027-04-03.dinner'));
  assert.equal(await page.locator('#lfPop:visible').count(), 0);
  assert.match(await text('#mwMealP'), /Portions still free[\s\S]*Tomato pasta[\s\S]*Suggestions[\s\S]*Something else/);
  await act('#mwMealP [data-lf="mwCook"]');
  const slot = (await doc(W13)).slots['2027-04-03.dinner'];
  assert.equal(slot.kind, 'cook');
  const made = (await doc(W13)).batches[slot.batch].portions;
  await act('#mwMealP [data-lf="lmvPortions"][data-by="1"]');
  assert.equal((await doc(W13)).batches[slot.batch].portions, made + 1);
  await act('#mwMealP [data-lf="mwSwap"]'); await act('#mwMealP [data-kind="out"]');
  assert.equal((await doc(W13)).slots['2027-04-03.dinner'].kind, 'out');
  await act('#mwMealP [data-lf="lmvClear"]');
  assert.equal((await doc(W13)).slots['2027-04-03.dinner'], undefined);
  await act('#mwMealP [data-lf="mwClose"]');
  assert.match(await text("#life .lmvView > .lfCol:last-child"), /Week at a glance/);
  assert.deepStrictEqual(await at('2027-04-04.dinner'), was, 'nothing moved');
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
  // the mark says how it is known: ticked here, or logged in Morrow Table
  const mark = (slot) => text(cell(slot) + ' .lmvOk');
  assert.equal(await mark('2027-03-29.breakfast'), '✓ Eaten');
  await T('(window.__wt = wtLive, wtLive = { at: 9e15, ate: ["2027-03-31.dinner"] }, lfDraw(), 0)'); await go(600);
  assert.equal(await mark('2027-03-31.dinner'), '✓ Eaten');
  assert.equal(await page.locator(cell('2027-03-31.dinner') + ' .lmvOk').getAttribute('title'), 'Logged in the diary');
  await T('(wtLive = window.__wt, lfDraw(), 0)'); await go(600);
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
  // breakfast folds in the narrow week, where the days stand beside each other
  await page.setViewportSize({ width: 880, height: 800 }); await T('(lfDraw(), 0)'); await go(600);
  await page.locator('[data-lf="lmvFold"]').first().click(); await go(600);
  assert.equal(await page.locator(cell('2027-03-29.breakfast')).count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('todo-meals-breakfast')), '1');
  await page.setViewportSize({ width: 1280, height: 720 }); await T('(lfDraw(), 0)'); await go(600);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'no page scroll');
});

const pantryAndPlanner = () => open(meals, async ({ go, text, doc, T, tab }) => {
  // old stock is asked again
  await tab('prep');
  assert.match(await text('#lmvShopP'), /Check: 500 g from 1\.3\./);

  // planner functions
  const plan = await T('lfWeekMeals("2027-W13")');
  assert.deepStrictEqual(plan.cook, [{ batchId: 'pasta1', recipeId: 'pasta', name: 'Tomato pasta', minutes: 25, day: '2027-03-31' }]);
  assert.equal(plan.shop.minutes, 45);
  assert.equal(typeof plan.open, 'number');
  await T('lfMealCooked("2027-W13", "pasta1", true)'); await go(600);
  assert.equal((await doc(W13)).batches.pasta1.done, true);
  assert.deepStrictEqual((await T('lfWeekMeals("2027-W13")')).cook, []);
  assert.deepStrictEqual(await T('lfWeekMeals("2027-W40")'), { cook: [], shop: null, open: 8 }, 'breakfast and dinner, Monday to Thursday');
});

const recipeDialog = () => open(meals, async ({ page, go, click, text, doc, docs, undo, tab }) => {
  await tab('recipes');
  // new recipes are written in Morrow Table; one that only exists here can still be changed here
  await click('.lmvName[data-id="soup"]'); await click('[data-lf="lmvOpen"]');
  await page.fill('#lmvName', '');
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
  assert.deepStrictEqual([id, r.keeps, r.tags, r.ing[1].aisle], ['_mr_soup', 2, ['quick', 'cold'], 'other']);
  await click('[data-lf="lmvOpen"]');
  await click('[data-lf="lmvDelete"]'); await click('#lfAskDlg [data-lf="askYes"]');
  assert.equal(await find(), undefined);
  await undo();
  assert.ok(await find());

  // search and filters
  await click('[data-lf="mwClose"]');
  await page.fill('#lmvQ', 'chickpea'); await go(300);
  assert.equal(await page.locator('.lmvRec').count(), 1);
  await page.fill('#lmvQ', ''); await click('[data-lf="lmvTime"][data-min="30"]');
  assert.ok((await page.locator('.lmvRec').count()) < 6);

  await click('[data-lf="lmvPrefs"]');
  assert.match(await text('#lmvPrefDlg'), /looks for words[\s\S]*not an allergy check/);
  await page.fill('#lmvAvoid', 'coconut, beef'); await page.fill('#lmvMaxMin', '30');
  await click('[data-lf="lmvSavePrefs"]');
  assert.deepStrictEqual((await doc('_life_2027')).mealPrefs, { avoid: ['coconut', 'beef'], tags: [], maxMin: 30 });
  await click('[data-lf="lmvShift"][data-by="7"]'); await go(900); await click('[data-lf="mgOpen"]'); await click('[data-lf="mgWay"][data-way="auto"]'); await click('[data-lf="mgRegen"]');
  const plan = Object.values((await doc('_mp_2027-W14')).plan);
  assert.ok(plan.length && !plan.some(m => /coconut|Chili|soup/.test(m.name)), JSON.stringify(plan.map(m => m.name)));
});

const componentAuthoring = () => {
  const fixtures = {
    _mr_broth: rec('Rindsuppe', 30, 4, '1000 g beef bones'),
    _mr_goulash: rec('Rindsgulasch', 60, 4, '800 g beef'),
    _mr_gravy: rec('Gravy', 20, 2, '250 ml stock'),
    _mr_dumplings: rec('Dumplings', 30, 4, '100 g flour'),
    _mr_cabbage: rec('Braised cabbage', 25, 4, '400 g cabbage'),
    _mr_roast: rec('Schweinsbraten', 70, 4, '1200 g pork'),
    _mr_dough: rec('Pizza base', 60, 2, '300 g flour'),
    _mr_tomato: rec('Tomato topping', 15, 1, '100 g tomatoes'),
    _mr_salami: rec('Salami topping', 15, 1, '80 g salami'),
    _mr_pizza: rec('Pizza variants', 60, 2, '1 g salt'),
    _mr_steak: rec('Steak', 20, 2, '300 g steak'),
    _mr_lobster: rec('Lobster', 25, 2, '500 g lobster'),
    _mr_surf: rec('Surf & Turf', 30, 2, '1 g salt'),
  };
  return open({ ...meals, ...fixtures }, async ({ page, go, click, docs, tab, T }) => {
    await tab('recipes');
    const edit = async (id, components, fields = {}) => {
      await click(`.lmvName[data-id="${id}"]`);
      await click('[data-lf="lmvOpen"]');
      if (Object.hasOwn(fields, 'active')) await page.fill('#lmvActive', fields.active);
      if (Object.hasOwn(fields, 'total')) await page.fill('#lmvTotal', fields.total);
      if (Object.hasOwn(fields, 'steps')) await page.fill('#lmvSteps', fields.steps);
      for (let i = 0; i < components.length; i++) {
        const c = components[i], index = `[data-index="${i}"]`;
        await click('[data-lf="lmvComponentAdd"]');
        await page.selectOption(`[data-lfc="lmvCompRecipe"]${index}`, c.recipe);
        await page.fill(`[data-lfc="lmvCompPortions"]${index}`, String(c.portions));
        if (c.optional) {
          await page.check(`[data-lfc="lmvCompOptional"]${index}`);
          await go(100);
          if (!c.selected) {
            await page.locator(`[data-lfc="lmvCompSelected"]${index}`).evaluate(el => {
              el.checked = false;
              el.dispatchEvent(new Event('change', { bubbles: true }));
            });
          }
        }
      }
      await click('[data-lf="lmvSave"]');
      await click('[data-lf="mwClose"]');
    };
    await edit('goulash', [{ recipe: 'broth', portions: 4 }]);
    await edit('roast', [
      { recipe: 'gravy', portions: 4 },
      { recipe: 'dumplings', portions: 4 },
      { recipe: 'cabbage', portions: 4 },
    ]);
    await edit('dough', [], { active: '', total: '2880', steps: 'Let the dough rest for 48 hours.' });
    await edit('pizza', [
      { recipe: 'dough', portions: 2 },
      { recipe: 'dough', portions: 2 },
      { recipe: 'tomato', portions: 1 },
      { recipe: 'salami', portions: 1 },
    ]);
    await edit('surf', [
      { recipe: 'steak', portions: 2, optional: true, selected: true },
      { recipe: 'lobster', portions: 2, optional: true, selected: false },
    ]);

    await click('.lmvName[data-id="broth"]');
    await click('[data-lf="lmvOpen"]');
    await click('[data-lf="lmvComponentAdd"]');
    await page.selectOption('[data-lfc="lmvCompRecipe"]', 'goulash');
    await page.fill('[data-lfc="lmvCompPortions"]', '0');
    await click('[data-lf="lmvSave"]');
    assert.match(await page.locator('#lmvErr').innerText(), /positive portions/i);
    await page.fill('[data-lfc="lmvCompPortions"]', '1');
    await click('[data-lf="lmvSave"]');
    assert.match(await page.locator('#lmvErr').innerText(), /cycle/i);
    await click('[data-lf="close"]');
    assert.deepStrictEqual((await docs())._mr_broth.components, undefined, 'invalid/cyclic edits do not persist');

    const shop = async () => page.evaluate(() => window.T(`(() => {
      const recipes = lmvRecipes(), calc = (recipe, portions) => Object.fromEntries(lmShopping(
        { batches: { b: { recipe, portions } } }, recipes, null, "2027-03-01"
      ).flatMap(g => g.items).map(x => [x.key, x.need]));
      return { goulash: calc("goulash", 4), roast: calc("roast", 8), pizza: calc("pizza", 2), surf: calc("surf", 2) };
    })()`));
    const expected = {
      goulash: { 'beef bone': [{ q: 1000, u: 'g' }], beef: [{ q: 800, u: 'g' }] },
      roast: { pork: [{ q: 2400, u: 'g' }], stock: [{ q: 1000, u: 'ml' }], flour: [{ q: 200, u: 'g' }], cabbage: [{ q: 800, u: 'g' }] },
      pizza: { flour: [{ q: 600, u: 'g' }], tomato: [{ q: 100, u: 'g' }], salami: [{ q: 80, u: 'g' }], salt: [{ q: 1, u: 'g' }] },
      surf: { steak: [{ q: 300, u: 'g' }], salt: [{ q: 1, u: 'g' }] },
    };
    const saved = await docs(), actual = await shop();
    assert.deepStrictEqual(saved._mr_pizza.components.map(x => [x.recipe, x.portions]), [['dough', 2], ['dough', 2], ['tomato', 1], ['salami', 1]]);
    assert.deepStrictEqual(actual, expected, 'authored components drive recursive, independently scaled shopping totals: ' + JSON.stringify(actual));
    const doughTiming = await T(`(() => { const r = lmvRecipes().find(x => x.id === "dough"), t = mpTimes(r, mgPrefs()); return [r.active, r.total, t.total, t.active, t.known]; })()`);
    assert.deepStrictEqual(doughTiming, [null, 2880, 2880, 0, false], '48-hour passive rest is saved but not treated as hands-on cooking');
    await page.reload();
    await go(1200);
    assert.deepStrictEqual(await shop(), expected, 'saved recipe components still drive shopping after reload');
    assert.deepStrictEqual(await T(`(() => { const r = lmvRecipes().find(x => x.id === "dough"), t = mpTimes(r, mgPrefs()); return [r.active, r.total, t.total, t.active, t.known]; })()`), [null, 2880, 2880, 0, false]);
    const reloaded = await docs();
    assert.deepStrictEqual(reloaded._mr_roast.components.map(x => x.recipe), ['gravy', 'dumplings', 'cabbage']);
    assert.deepStrictEqual(reloaded._mr_surf.components.map(x => [x.recipe, x.optional, x.selected]), [['steak', true, true], ['lobster', true, false]]);
  }, { persist: true });
};

const evil = '<img src=x onerror="window.__pwn=1">"\'&';
const hostile = () => open({ ...meals, _mr_evil: { ...rec(evil, 10, 2, '1 - x'), ing: [{ n: evil, q: 1, u: evil }], tags: [evil], steps: evil },
  [W13]: { slots: { '2027-03-29.lunch': { kind: 'out', note: evil }, '2027-03-29.dinner': { kind: 'cook', batch: 'e' } },
    batches: { e: { recipe: 'evil', name: evil, portions: 2, d: '2027-03-29' } }, extra: [{ n: evil, q: 1, u: evil }] },
  _mp: { items: { x: { n: evil, q: 1, u: evil, at: '2027-01-01' } } } },
  async ({ page, go, click, cell, tab }) => {
    await tab('recipes');
    await click(cell('2027-03-29.dinner')); await page.keyboard.press('Escape');
    await click(cell('2027-04-03.dinner')); await page.keyboard.press('Escape');
    await click('.lmvName[data-id="evil"]'); await page.keyboard.press('Escape');
    await tab('prep'); await click('[data-lf="mgOpen"]');
    for (const way of ['self', 'guided', 'auto']) await click(`[data-lf="mgWay"][data-way="${way}"]`);
    await click('[data-lf="mgRegen"]'); await click('[data-lf="mgCheck"]'); await click('.msBar .pri'); await click('.msBar .pri');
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
});

const hidden = () => app({ _life_2027: { year: 2027 } }, async ({ page, go, T }) => {
  await go(1000);
  assert.equal(await T('lfHasView("meals")'), true, 'a tab of Morrow Table, whatever the questionnaire said');
}, { now: spring.now, hash: '#life' });

/* the new year has no preferences of its own yet: the words to avoid still hold */
const prefsStay = () => { const docs = structuredClone(meals); docs._life_2027.mealPrefs = { avoid: ['coconut'], tags: [], maxMin: null };
  docs._life_2028 = { year: 2028 };
  return open(docs, async ({ T }) => {
    await T('(lfSetYear(2028), 1)');
    assert.deepStrictEqual(await T('lmvPrefs().avoid'), ['coconut']);
    const [ok, out] = await T('(() => { const p = mpPool(mgRecipes(), mgPrefs()); return [p.ok.map(r => r.name), p.out.map(x => x.recipe.name)]; })()');
    assert.ok(ok.length && !ok.some(n => /coconut/.test(n)) && out.some(n => /coconut/.test(n)));
  }); };
const dark = () => open(meals, async ({ click, tab }) => {
  await click('[data-lf="mgOpen"]'); await click('[data-lf="mgWay"][data-way="auto"]'); await click('[data-lf="mgRegen"]'); await click('[data-lf="mgLeave"]'); await tab('recipes'); await tab('prep');
}, { colorScheme: 'dark', viewport: { width: 1280, height: 720 } });

if (require.main === module) (async () => {
  const only = process.argv[2];
  for (const t of [starters, none, portions, panel, goals, pantryAndPlanner, recipeDialog, componentAuthoring, hostile, failing, prefsStay, hidden, dark]) {
    if (only && !only.split(',').includes(t.name)) continue;
    await t();
    console.log('ok ' + t.name);
  }
})().catch(app.die);
