// Screenshots of the Meals view with made-up data.
// Run: node tests/ui/life-meals-shots.js <outdir> [name filter]
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring } = require('./life-seed.js');
const { meals, events } = require('./life-meals.test.js');

const out = process.argv[2], only = process.argv[3] || '';
if (!out) { console.error('usage: node tests/ui/life-meals-shots.js <outdir> [filter]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const run = (name, docs, colorScheme, viewport, walk) => {
  if (only && !name.includes(only)) return null;
  return app(docs, async ({ page, go, T }) => {
    const shot = async label => {
      await go(900);
      await page.screenshot({ path: path.join(out, `${name}-${label}.png`), animations: 'disabled' });
    };
    await go(1500);
    await T('lfGo("meals")'); await go(900);
    await walk({ page, go, T, shot });
  }, { now: spring.now, events, colorScheme, viewport, hash: '#life' });
};
const all = async ({ page, go, shot, T }) => {
  await shot('view');
  await page.click('[data-slot="2027-04-03.dinner"]'); await shot('pop-empty'); await page.keyboard.press('Escape');
  await page.click('[data-slot="2027-03-29.dinner"]'); await shot('pop-full'); await page.keyboard.press('Escape');
  await page.click('[data-tab="recipes"]'); await page.click('.lmvName'); await shot('recipe'); await page.keyboard.press('Escape');
  await page.click('[data-lf="lmvPrefs"]'); await shot('prefs'); await page.keyboard.press('Escape');
  await page.click('[data-tab="prep"]'); await page.click('.lmvPantry summary'); await page.locator('.lmvPantry').scrollIntoViewIfNeeded(); await shot('pantry');
  await page.click('[data-lf="lmvFold"]'); await shot('folded');
  await page.click('[data-tab="guide"]'); await page.click('[data-way="auto"]'); await shot('plan');
};

(async () => {
  const big = { width: 1440, height: 900 }, small = { width: 1280, height: 720 };
  for (const c of ['light', 'dark']) await run(c, meals, c, big, all);
  await run('small', meals, 'light', small, async ({ shot }) => shot('view'));
  await run('empty', { _life_2027: { year: 2027, meals: true } }, 'light', big, async ({ shot }) => shot('view'));
  console.log('screenshots in ' + out);
})().catch(app.die);
