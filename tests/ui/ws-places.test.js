// The map of places: every address opens its page, old ones too; back and reload; one entry of the sidebar is current; no
// page is called Life; search and commands; spacing; hidden amounts. Made-up data only. Run: node tests/ui/ws-places.test.js
const assert = require('assert'), app = require('./harness.js');
const { spring } = require('./life-seed.js');
const open = (fn, extra = {}) => app(structuredClone(spring.docs), async ctx => { await ctx.go(1000); await fn(ctx); },
  { now: spring.now, events: structuredClone(spring.events), ...extra });

const at = ({ T, page }) => async () => [await T('tab === "life" ? "life/" + lfCurrentView().id : tab'), await page.evaluate(() => location.hash)];
const addresses = () => open(async ctx => {
  const { page, go } = ctx, where = at(ctx);
  const to = async h => { await page.evaluate(x => { location.hash = x; }, h); await go(500); };
  const map = { today: 'today', 'next-week': 'life/week', guide: 'assistant', calendar: 'plan', tasks: 'aufgaben', projects: 'aufgaben', time: 'time',
    goals: 'life/dash', 'goals/list': 'life/goals', 'goals/what-if': 'life/sim', 'goals/reviews': 'life/review', 'table/meals': 'life/meals', table: 'food', train: 'train', ledger: 'ledger', utility: 'utility' };
  for (const [h, page_] of Object.entries(map)) {
    await to(h);
    assert.deepStrictEqual(await where(), [page_, '#' + h]);
    assert.strictEqual(await page.locator('#wsNav [aria-current="page"]').count(), 1, h + ': one current entry');
    assert.doesNotMatch(await page.locator('body').innerText(), /\bLife\b/, h);
  }
  // addresses from before 3.5
  for (const [h, page_] of Object.entries({ life: 'life/dash', overview: 'plan', gym: 'train', assistant: 'assistant', food: 'food', insights: 'today' })) {
    await to(h);
    assert.strictEqual((await where())[0], page_, h);
  }
  await to('tasks'); await to('goals/reviews');
  await page.goBack(); await go(500);
  assert.strictEqual((await where())[0], 'aufgaben', 'back');
  await page.goForward(); await go(500);
  assert.strictEqual((await where())[0], 'life/review', 'forward');
  await page.reload(); await go(2000);
  assert.strictEqual((await where())[0], 'life/review', 'after a reload');
}, { persist: true });

const palette = () => open(async ctx => {
  const { page, go, T } = ctx, where = at(ctx);
  const rows = () => page.locator('#ckl [role="option"]').allInnerTexts();
  await page.keyboard.press('Control+f'); await go(200);
  assert.ok((await rows()).length > 2, 'something to choose from before typing');
  await page.keyboard.type('gym go'); await go(200);
  assert.match((await rows())[0], /Go to the gym/, 'words in any order');
  await page.fill('#ckq', 'xqzv'); await go(200);
  assert.match(await page.locator('#cmdk').innerText(), /Nothing|No /i);
  await page.fill('#ckq', 'reviews'); await go(200);
  assert.ok((await rows()).length <= 8);
  assert.ok(await page.locator('#ckl [aria-selected="true"]').count() === 1 && await page.getAttribute('#ckq', 'aria-activedescendant'));
  await page.keyboard.press('Enter'); await go(500);
  assert.strictEqual((await where())[0], 'life/review');
  await T('ckOpen()'); await go(200);
  await page.fill('#ckq', '<img src=x onerror=window.__x=1>'); await go(200);
  assert.strictEqual(await page.evaluate(() => window.__x), undefined);
  await page.keyboard.press('Escape'); await go(200);
  assert.strictEqual(await page.locator('#cmdk[open]').count(), 0);
});

const settings = () => open(async ({ page, go, T, docs }) => {
  // spacing changes the rows, not the text
  const size = () => page.evaluate(() => { const r = document.querySelector('#list .dktbl tbody tr:not(.dkg)'); return [r.getBoundingClientRect().height, getComputedStyle(r.querySelector('td:nth-child(3)') || r).fontSize]; });
  await T('setTab("aufgaben")'); await go(500);
  await T('setUiDense("compact")'); await go(300); const [a, fa] = await size();
  await T('setUiDense("comfortable")'); await go(300); const [b, fb] = await size();
  assert.ok(b > a, a + ' < ' + b); assert.strictEqual(fa, fb);
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('todo-density')), 'comfortable');
  // amounts: hidden in every summary until switched on
  for (const v of ['dash', 'goals', 'insights', 'review']) {
    await T(`lfGo("${v}")`); await go(500);
    assert.doesNotMatch(await page.locator(v === 'insights' ? '#ws' : '#life').innerHTML(), /(?<!\+)€\d/, v);
  }
  await T('wsChange({ money: true })'); await T('lfGo("dash")'); await go(500);
  assert.match(await page.locator('#lfGoalsP').innerText(), /€\d/);
  // a card moves down and up again
  await T('LF_ACT.wsSettings()'); await go(300);
  await page.click('#wsDn_agenda'); await go(500);
  const after = (await docs())._ws.order;
  assert.ok(after.indexOf('agenda') === 1, after.join());
  await page.click('#wsUp_agenda'); await go(500);
  assert.strictEqual((await docs())._ws.order.indexOf('agenda'), 0);
});

(async () => {
  for (const t of [addresses, palette, settings]) { if (process.argv[2] && t.name !== process.argv[2]) continue; await t(); console.log('ok ' + t.name); }
})().catch(app.die);
