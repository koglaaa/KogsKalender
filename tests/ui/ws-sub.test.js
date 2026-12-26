// Products with one page so far (Train, Ledger, Utility) and the way back into a product: no page is announced that does
// not exist, old links to one lead to the overview, the sidebar opens a product where it was left.
// Run: node tests/ui/ws-sub.test.js
const assert = require('assert'), app = require('./harness.js');

const SOON = { train: ['workouts', 'routines', 'progress'], ledger: ['transactions', 'budgets', 'savings'], utility: ['tools', 'presets', 'history'] };
app({ _life_2027: { year: 2027, meals: true } }, async ({ page, go, T }) => {
  await go(1000);
  const hash = () => page.evaluate(() => location.hash.slice(1));
  const on = () => page.locator('.wsTabs [aria-pressed="true"]:visible, #tabs [aria-pressed="true"]:visible').first().innerText();
  const side = async to => { await page.click(`#wsNav [data-to="${to}"]`); await go(700); };
  for (const [product, pages] of Object.entries(SOON)) {
    await T(`wsGo("${product}")`); await go(400);
    assert.equal(await hash(), product);
    assert.equal(await page.locator('.wsTabs:visible').count(), 0, 'one page needs no tabs');
    assert.doesNotMatch(await page.locator('#ws').innerText(), /coming soon|preview|in development/i);
    for (const p of pages) {
      await T('wsGo("today")'); await go(200);
      await T(`wsOpen("#${product}/${p}")`); await go(400);
      assert.equal(await hash(), product, `an old link to ${p} opens the overview`);
    }
  }
  await T('wsOpen("#train/nothing")'); await go(300);
  assert.equal(await hash(), 'utility', 'an unknown page changes nothing');
  await page.keyboard.press('Control+f'); await page.locator('#ckq').fill('routines'); await go(400);
  assert.equal(await page.locator('#ckl [role="option"]', { hasText: /^\s*Routines/ }).count(), 0, 'the search does not offer them');
  await page.keyboard.press('Escape'); await go(200);

  // opened directly, a product starts with its overview
  for (const p of ['calendar', 'goals', 'food']) { await T('wsGo("' + p + '")'); await go(900); assert.equal(await on(), 'Overview'); }
  // from the sidebar it opens where it was left; a second click leads to the overview; Today is always Today
  await T('wtGo("#shopping")'); await go(600); await side('today'); assert.equal(await T('tab'), 'today');
  await side('food'); assert.equal(await on(), 'Shopping'); assert.equal(await hash(), 'table/shopping');
  await side('food'); assert.equal(await on(), 'Overview');
  await T('setTab("aufgaben")'); await go(400); await side('goals'); await side('calendar');
  assert.equal(await T('tab'), 'aufgaben');
  await side('calendar'); assert.equal(await T('tab'), 'plan');
}).then(() => console.log('ok ws-sub'), app.die);
