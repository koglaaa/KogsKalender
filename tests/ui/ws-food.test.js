// The Morrow Table page: the app in its frame, its storage, what Today learns from it, recipes for Meals and back,
// what it may ask for, names from outside as plain text. Made-up data only. Run: node tests/ui/ws-food.test.js [shot.png]
const assert = require('assert'), app = require('./harness.js');
const { full: file } = require('./ws-food-data.js');

app({}, async ({ page, T, go, docs }) => {
  const see = async () => { await page.waitForTimeout(150); await go(600); };
  const until = async (what, ok) => { for (let i = 0; i < 40; i++) { if (await ok()) return; await page.waitForTimeout(100); await go(200); } throw new Error('never came: ' + what); };
  const text = sel => page.locator(sel).first().innerText();
  const click = async sel => { await page.click(sel); await see(); };
  const recipes = async () => Object.keys(await docs()).filter(k => k.startsWith('_mr_')).sort();
  const table = page.frameLocator('#wtFrame');

  await T('setTab("today")'); await go(600);
  assert.match(await text('#wsFood'), /Pantry\s+Nothing stored yet/);
  assert.strictEqual(await page.locator('#wtFrame').count(), 0, 'the app is made when it is first opened');

  await click('#wsFood [data-lf="wsGo"]');
  await until('the app', () => table.locator('#nav a').count());
  assert.match(await text('.wsHead'), /Kept on this device only/);
  assert.strictEqual(await page.getAttribute('#wtFrame', 'sandbox'), 'allow-scripts allow-forms');
  assert.strictEqual(await page.locator('#ws a[href*="://"], #wtBox a').count(), 0, 'nothing here leads out of Morrow');

  // the frame takes the rest of the window, no more
  const box = await page.locator('#wtFrame').boundingBox();
  assert.ok(box.y + box.height <= 900 && box.y + box.height > 860, 'frame ends at ' + (box.y + box.height));
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the page itself does not scroll');

  // something entered there is kept, reaches Today, and its recipes can be taken over
  const frame = page.frames().find(f => f !== page.mainFrame());
  const advanceFrame = await app.frameTimers(frame, [1500]);
  await frame.evaluate(f => { Store.replace(KN.mergeData(Store.state, f).state); }, file());
  await advanceFrame(1500);
  await until('the summary', async () => (await docs())._wn);
  const stored = (await docs())._wn;
  assert.doesNotMatch(JSON.stringify(stored), /Secret cake|kcal|4321/);
  assert.ok(await page.evaluate(() => /Minced meat/.test(localStorage.getItem('kogsnutrition-v1'))));
  // its recipes are there for the meals at once, without copies
  assert.strictEqual(await T('lmvDishList().length'), 2);
  assert.deepStrictEqual(await recipes(), []);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

  // another page and back: the app keeps its place
  await frame.evaluate(() => App.go('#pantry')); await see();
  await T('setTab("today")'); await go(600);
  assert.ok(await page.locator('#wtBox').isHidden());
  assert.match(await text('#wsFood'), /Pantry\s+2 expired · 3 expiring soon/);
  await T('setTab("food")'); await see();
  assert.match(await table.locator('#page').innerText(), /Minced meat/);

  // what Meal planning has for today stands there, and follows a change
  await T('lmvSetSlot(lfToday() + ".dinner", { kind: "quick", note: "Lentil soup" }, "x")'); await see();
  await T('setTab("today")'); await go(600); await T('setTab("food")'); await see();
  await frame.evaluate(() => App.go('#today')); await see();
  assert.match(await table.locator('#page').innerText(), /Dinner[^]*Lentil soup[^]*Log as eaten/);
  await frame.evaluate(() => App.go('#pantry')); await see();

  // it can ask for its own things only
  const ask = (op, arg) => frame.evaluate(([o, a]) => HOST.ask(o, a).then(v => ({ v }), e => ({ code: e.code, say: e.say })), [op, arg]);
  assert.strictEqual((await ask('look', 'https://example.com/?x=1')).code, 'bad');
  assert.match((await ask('look', 'https://world.openfoodfacts.org/api/v2/product/1.json')).say, /only in the installed Morrow app/);
  await ask('store', { k: 'todo-tour-seen', v: 'x' });
  assert.notStrictEqual(await page.evaluate(() => localStorage.getItem('todo-tour-seen')), 'x');
  await ask('store', { k: 'kogsnutrition-test', v: '1' });
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('kogsnutrition-test')), '1');
  assert.strictEqual((await ask('file', '../private')).code, 'bad');
  assert.match((await ask('photos', [])).say, /cannot read photos in this view/);
  assert.strictEqual((await ask('sheet', '{"app":"Key","op":"get"}')).code, 'bad');
  await ask('keep', [{ id: 'p1', at: 1, data: 'x' }]);
  assert.strictEqual((await ask('pictures')).v.length, 1);
  await page.emulateMedia({ colorScheme: 'dark' }); await see();
  assert.strictEqual(await frame.evaluate(() => document.documentElement.dataset.theme), 'dark');

  // names from outside stay text in Morrow
  const bad = '<img src=x onerror="window.__hit=1">', evil = file();
  evil.state.recipes = { q: { id: 'q', name: bad, serves: 1, ing: [], steps: [] } };
  await T(`wtSummary({ text: ${JSON.stringify(JSON.stringify(evil))} })`); await see();
  await T('(lf.plans.get(lfYear()) || {}).meals'); await T('lfGo("meals")'); await see();
  assert.strictEqual(await page.locator('#life img, #ws img').count(), 0);
  assert.strictEqual(await page.evaluate(() => window.__hit), undefined);
}, { now: '2026-12-22T14:00:00+01:00' }).then(() => console.log('ok ws-food page')).catch(app.die);
