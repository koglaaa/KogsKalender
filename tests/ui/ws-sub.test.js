// Pages inside Train, Ledger and Utility: the overview opens first, the others are announced, one notice each, and the
// address, the way back and the sidebar agree. Run: node tests/ui/ws-sub.test.js
const assert = require('assert'), app = require('./harness.js');

const PAGES = { train: ['workouts', 'routines', 'progress'], ledger: ['transactions', 'budgets', 'savings'], utility: ['tools', 'presets', 'history'] };
const NOTICE = 'This is an experimental preview. The full version is still in development.';
app({ _life_2027: { year: 2027, meals: true } }, async ({ page, go, T }) => {
  await go(1000);
  const hash = () => page.evaluate(() => location.hash.slice(1)), notices = () => page.locator('#ws .wsPre').allInnerTexts();
  const on = () => page.locator('.wsTabs [aria-pressed="true"]:visible, #tabs [aria-pressed="true"]:visible').first().innerText();
  for (const [product, pages] of Object.entries(PAGES)) {
    await T(`wsGo("${product}")`); await go(400);
    assert.deepStrictEqual([await hash(), await on(), await notices()], [product, 'Overview', [NOTICE]]);
    for (const p of pages) {
      await page.locator(`.wsTabs [data-page="${p}"]`).focus(); await page.keyboard.press('Enter'); await go(400);
      assert.equal(await hash(), `${product}/${p}`);
      assert.deepStrictEqual(await notices(), [NOTICE]);
      assert.equal((await page.locator('#ws .wsSoon').innerText()).toLowerCase().replace(/\s+/g, ' '), `${p} coming soon`);
    }
    // the sidebar leads to the overview again
    await T(`wsGo("${product}")`); await go(400);
    assert.equal(await on(), 'Overview');
  }
  await page.goBack(); await go(400);
  assert.equal(await hash(), 'utility/history');
  await page.goForward(); await go(400);
  assert.equal(await hash(), 'utility');
  await T('wsOpen("#train/nothing")'); await go(300);
  assert.equal(await hash(), 'utility', 'an unknown page changes nothing');
  // Plan, Goals and Table are no previews; they open with their overview too
  for (const p of ['calendar', 'goals', 'food']) { await T('wsGo("' + p + '")'); await go(900); assert.equal(await on(), 'Overview'); assert.equal(await page.locator('.wsPre:visible').count(), 0); }
  await T('wtGo("#shopping")'); await go(600); await T('wsGo("today")'); await go(400); await T('wsGo("food")'); await go(600);
  assert.equal(await on(), 'Overview');
}).catch(app.die);
