// Water: the same amounts on Today and in Morrow Table, taking back, a failed write, and a new day.
const assert = require('assert'), app = require('./harness.js');

app({}, async ({ page, go, T, docs }) => {
  await go(1500); await T('setTab("today")'); await go(600);
  const shown = () => page.locator('#hmWater .hwN').innerText(), glasses = async () => Object.values((await docs())['_lh_2027-04'] || {}).filter(Boolean).map(x => x.ml);
  const add = async () => { await page.click('#hmWater [data-ml="250"]'); await go(700); };
  assert.equal(await shown(), '0.00 / 2.00 L');
  await add(); await add();
  assert.equal(await shown(), '0.50 / 2.00 L'); assert.deepStrictEqual(await glasses(), [250, 250]);
  assert.equal(await page.locator('#toast.show, #tUndo:visible').count(), 0, 'no message: the way back stands next to the glasses');
  await page.click('#hmWater [data-lf="hwUndo"]'); await go(700);
  assert.equal(await shown(), '0.25 / 2.00 L', 'undo takes one glass back');
  // shown at once, before anything is stored, and quick clicks all count; the card itself is not drawn again
  const quick = await page.evaluate(() => { const b = document.querySelector('#hmWater [data-ml="250"]'), foot = document.getElementById('hmWater'), n = () => document.querySelector('#hmWater .hwN').innerText, out = []; for (let i = 0; i < 3; i++) { b.click(); out.push(n()); } document.querySelector('.hwU').click(); out.push(n(), foot === document.getElementById('hmWater')); return out; });
  assert.deepStrictEqual(quick, ['0.50 / 2.00 L', '0.75 / 2.00 L', '1.00 / 2.00 L', '0.75 / 2.00 L', true]); await go(900);
  assert.deepStrictEqual(await glasses(), [250, 250, 250]); assert.equal(await shown(), '0.75 / 2.00 L');
  for (const n of [1, 2]) { await page.click('#hmWater [data-lf="hwUndo"]'); await go(300 * n); }
  assert.equal(await shown(), '0.25 / 2.00 L');

  // a write that fails: nothing is shown as drunk
  await page.evaluate(() => { window.__dbFail = () => true; }); await add();
  assert.equal(await shown(), '0.25 / 2.00 L');
  await page.evaluate(() => { window.__dbFail = () => false; });

  // the large glass, the way back, and no field for amounts or the target on this page
  await page.click('#hmWater [data-ml="500"]'); await go(700);
  assert.equal(await shown(), '0.75 / 2.00 L');
  await page.click('#hmWater [data-lf="hwUndo"]'); await go(700);
  assert.equal(await shown(), '0.25 / 2.00 L'); assert.equal(await page.locator('#hmWater input, #hmWater select').count(), 0);
  await T('void WT_OPS.water({ target: 3000 })'); await go(700);
  assert.equal(await shown(), '0.25 / 3.00 L'); assert.equal((await docs())._ws.water, 3000);

  // Morrow Table shows it and changes it
  await T('setTab("food")'); await page.waitForTimeout(800); await go(1500);
  const frame = page.frames().find(f => f !== page.mainFrame()), table = () => frame.evaluate(() => document.querySelector('.wat').innerText);
  await frame.evaluate(() => App.go('#today')); await go(500);
  assert.match(await table(), /0\.25 of 3\.00 L/);
  await frame.evaluate(() => document.querySelector('[data-k="w-500"]').click()); await page.waitForTimeout(300); await go(900); await page.waitForTimeout(200);
  assert.match(await table(), /0\.75 of 3\.00 L/);
  await T('setTab("today")'); await go(500); assert.equal(await shown(), '0.75 / 3.00 L');
  // the same glass handed over twice counts once
  for (const n of [1, 2]) { await T(`void WT_OPS.water({ id: "same", d: "2027-04-01", at: 1, ml: 300 })`); await go(400 * n); }
  assert.equal((await glasses()).filter(x => x === 300).length, 1); await T('void WT_OPS.water({ drop: "same" })'); await go(500);
  // the same removal twice
  const id = await T('hwDay().list.at(-1).id');
  await T(`void WT_OPS.water({ drop: "${id}" })`); await go(500); await T(`void WT_OPS.water({ drop: "${id}" })`); await go(500);
  assert.equal(await shown(), '0.25 / 3.00 L');

  // tomorrow begins at zero, and today stays stored
  await page.clock.fastForward(20 * 36e5); await go(61000);
  assert.equal(await shown(), '0.00 / 3.00 L'); assert.equal(await T('hwDay("2027-04-01").ml'), 250);
}, { now: '2027-04-01T10:00:00+02:00', viewport: { width: 1081, height: 750 } }).then(() => console.log('ok ws-water'), app.die);
