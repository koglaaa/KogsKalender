// Example day: off until it is switched on, a full made-up day that touches nothing real, one click to leave, a switch in Settings.
const assert = require('assert'), app = require('./harness.js');

app({}, async ({ page, go, T, docs }) => {
  await go(2500); await T('setTab("today")'); await go(800);
  const loaded = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => window.T); await go(2500); };
  const text = () => page.locator('#ws').innerText(), real = JSON.stringify(await docs());
  assert.match(await page.locator('.hmHead h2').innerText(), /Friday,? 25 December/);
  assert.match(await text(), /€984[^]*€516/); assert.equal(await page.locator('.hmHead ~ * .hm, .hm').count(), 7);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the page fits the window');

  // the food: 30 recipes, both weeks say their shopping list is current, and today's dinner lacks exactly two things
  const food = await T(`(() => { const f = pvFixture(), t = JSON.parse(localStorage.getItem('kogsnutrition-v1'));
    return { mr: [...f.docs.keys()].filter(k => k.startsWith('_mr_')).length, lists: ['_mw_2026-W52', '_mw_2026-W53'].map(k => f.docs.get(k).list.n),
      lots: Object.keys(t.lots).length, open: Object.values(t.shop).filter(x => !x.checked && !x.bought).length,
      missing: Object.values(t.shop).filter(x => x.plan && ['Salmon', 'Spring onions'].includes(x.name)).map(x => [x.name, x.q, x.u].join(' ')) }; })()`);
  assert.equal(food.mr, 30); assert.equal(food.lots, 55); assert.equal(food.open, 29); assert.deepEqual(food.lists, [5, 13]);
  assert.deepEqual(food.missing.sort(), ['Salmon 600 g', 'Spring onions 4 pc']);

  // hidden amounts leave no figure behind, neither in the text nor in a tooltip or label
  await page.click('.hmEye'); await go(500);
  assert.doesNotMatch(await page.locator('#wsMon').evaluate(e => e.outerHTML), /€\s?\d/);

  // clicks work and stay in memory
  await page.click('#hmWater [data-ml="500"]'); await go(800);
  assert.match(await page.locator('#hmWater .hwN').innerText(), /1\.75 \/ 2\.00 L/);
  assert.equal(JSON.stringify(await docs()), real, 'nothing reaches the real storage');
  assert.equal(await page.evaluate(() => localStorage.getItem('morrow-example')), 'on');

  // Exit: the real data and the real clock
  await page.click('.hmPv'); await loaded();
  assert.equal(await page.evaluate(() => localStorage.getItem('morrow-example')), 'off');
  await T('setTab("today")'); await go(600);
  assert.match(await page.locator('.hmHead h2').innerText(), /1 April/); assert.doesNotMatch(await text(), /€984/);
  await T('pvSet(true)'); await loaded();
  assert.equal(await T('pvOn'), true);
}, { preview: true, persist: true, now: '2027-04-01T10:00:00+02:00', viewport: { width: 1366, height: 768 } }).then(() => console.log('ok preview'), app.die);
