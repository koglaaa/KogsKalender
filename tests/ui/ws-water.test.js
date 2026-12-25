// Water: the same amounts on Today and in Morrow Table, taking back, a failed write, and a new day.
const assert = require('assert'), app = require('./harness.js');

app({}, async ({ page, go, T, docs }) => {
  await go(1500); await T('setTab("today")'); await go(600);
  const shown = () => page.locator('#hmWater .hwN').innerText(), glasses = async () => Object.values((await docs())['_lh_2027-04'] || {}).filter(Boolean).map(x => x.ml);
  const add = async () => { await page.click('#hmWater [data-lf="hwAdd"]'); await go(700); };
  assert.equal(await shown(), '0.00 / 2.50 L');
  await add(); await add();
  assert.equal(await shown(), '0.50 / 2.50 L'); assert.deepStrictEqual(await glasses(), [250, 250]);
  await page.click('#tUndo'); await go(700);
  assert.equal(await shown(), '0.25 / 2.50 L', 'undo takes one glass back');

  // a write that fails: nothing is shown as drunk
  await page.evaluate(() => { window.__dbFail = () => true; }); await add();
  assert.equal(await shown(), '0.25 / 2.50 L');
  await page.evaluate(() => { window.__dbFail = () => false; });

  // own amount, target and correction
  await page.click('#hmWater .hmT'); await go(300);
  await page.fill('#hwOwn', '330'); await page.click('[data-lf="hwOwn"]'); await go(700);
  assert.equal(await shown(), '0.58 / 2.50 L');
  await page.fill('#hwOwn', '99999'); await page.click('[data-lf="hwOwn"]'); await go(700);
  assert.equal(await shown(), '0.58 / 2.50 L', 'an impossible amount is refused');
  await page.click('.hwLs [aria-label^="Remove 330"]'); await go(700);
  await page.fill('#hwGoal', '3000'); await page.click('[data-lf="hwGoal"]'); await go(700);
  assert.equal(await shown(), '0.25 / 3.00 L'); assert.equal((await docs())._ws.water, 3000);

  // Morrow Table shows it and changes it
  await T('setTab("food")'); await page.waitForTimeout(800); await go(1500);
  const frame = page.frames().find(f => f !== page.mainFrame()), table = () => frame.evaluate(() => document.querySelector('.water').closest('.panel').innerText);
  await frame.evaluate(() => App.go('#today')); await go(500);
  assert.match(await table(), /0\.25 \/ 3\.00 L/);
  await frame.evaluate(() => document.querySelector('[data-k="water-500"]').click()); await page.waitForTimeout(300); await go(900); await page.waitForTimeout(200);
  assert.match(await table(), /0\.75 \/ 3\.00 L/);
  await T('setTab("today")'); await go(500); assert.equal(await shown(), '0.75 / 3.00 L');
  // the same removal twice
  const id = await T('hwDay().list.at(-1).id');
  await T(`void hwDrop("${id}")`); await go(500); await T(`void hwDrop("${id}")`); await go(500);
  assert.equal(await shown(), '0.25 / 3.00 L');

  // tomorrow begins at zero, and today stays stored
  await page.clock.fastForward(20 * 36e5); await go(61000);
  assert.equal(await shown(), '0.00 / 3.00 L'); assert.equal(await T('hwDay("2027-04-01").ml'), 250);
}, { now: '2027-04-01T10:00:00+02:00', viewport: { width: 1081, height: 750 } }).then(() => console.log('ok ws-water'), app.die);
