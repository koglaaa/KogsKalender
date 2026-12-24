// KogsNutrition over the Google Sheet: connecting, waiting, a new state, the same state, a damaged one, disconnecting.
// Made-up data only. Run: node tests/ui/ws-food-sync.test.js
const assert = require('assert'), app = require('./harness.js');
const { file, at, rows } = require('./ws-food-data.js');
const ID = 'made-up-sheet-id-0123456789';

app({}, async ({ page, T, go, docs }) => {
  const see = async () => { await page.waitForTimeout(100); await go(600); };
  const text = sel => page.locator(sel).first().innerText();
  const click = async sel => { await page.click(sel); await see(); };
  const send = async values => {
    await page.evaluate(v => { window.__sheet = () => v.error ? { type: 'error', error: v.error } : { type: 'data', result: { payload: v } }; window.__fire(); }, values);
    await see();
  };
  const stores = () => page.evaluate(() => window.__log.filter(l => l[1] === '_wn').length);
  const watched = () => page.evaluate(() => window.__watched.filter(a => a.spreadsheetId));

  await T('setTab("food")'); await see();
  assert.deepStrictEqual(await watched(), [], 'nothing is read before a sheet is entered');
  await click('[data-keep="wfAuto"] summary');
  await page.fill('#wfSheet', 'no link');
  await click('[data-lf="wfConnect"]');
  assert.match(await text('#tMsg'), /not the link/);
  await page.fill('#wfSheet', `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`);
  await click('[data-lf="wfConnect"]');
  assert.strictEqual((await docs())._ws.foodSheet, ID);
  assert.deepStrictEqual(await watched(), [{ spreadsheetId: ID, range: 'nutrition!A1:A400' }]);
  assert.match(await text('#wfStartP'), /has not sent anything yet/);

  await send({ values: rows(file(), 3, 500) });
  let wn = (await docs())._wn;
  assert.deepStrictEqual([wn.rev, wn.at], [3, at]);
  assert.doesNotMatch(JSON.stringify(wn), /Secret cake|kcal/);
  assert.match(await text('.wsHead'), /Last change today 12:00 · updates by itself/);
  assert.strictEqual(await page.locator('dialog[open]').count(), 0, 'recipes are not offered by themselves');
  assert.strictEqual(await stores(), 1);
  await send({ values: rows(file(), 3, 500) });
  assert.strictEqual(await stores(), 1, 'the same state is not stored again');

  // a summary made by an older version of this page is made again, once
  await T('wsPut("_wn", { ...wsDoc("_wn"), v: 1, shop: [] })'); await see();
  await T('wfLink.rev = null');
  await send({ values: rows(file(), 3, 500) });
  wn = (await docs())._wn;
  assert.deepStrictEqual([wn.rev, wn.v, wn.shop.length], [3, 2, 2]);

  // an older clock on the other device: the number of the sheet counts, not the time
  await send({ values: rows(file({ at: at - 6e4 }), 4) });
  assert.strictEqual((await docs())._wn.rev, 4);

  // half a sheet or no connection keeps the data and says so
  await send({ values: rows(file(), 5, 500).slice(0, 3) });
  assert.match(await text('.wsHead'), /incomplete/);
  assert.strictEqual((await docs())._wn.rev, 4);
  await send({ error: { code: 'needs_reauth', message: 'x' } });
  assert.match(await text('.wsHead'), /reconnected/);
  await send({ values: rows(file(), 5) });
  assert.match(await text('.wsHead'), /updates by itself/);

  await click('[data-lf="wfRecipesOf"]');
  assert.match(await text('#wfDlg'), /Take over 2 recipes/i);
  await click('#wfDlg [data-lf="close"] >> nth=1');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

  assert.strictEqual(await page.locator('[data-lf="wfRemove"]').count(), 0, 'a synced copy would come back at once');
  if (!(await page.locator('[data-lf="wfUnlink"]').isVisible())) await click('[data-keep="wfAuto"] summary');
  await click('[data-lf="wfUnlink"]');
  assert.strictEqual((await docs())._ws.foodSheet, '');
  await send({ values: rows(file(), 9) });
  assert.strictEqual((await docs())._wn.rev, 5, 'no longer read');
  assert.match(await text('.wsHead'), /does not update by itself/);
}, { now: '2026-12-22T14:00:00+01:00' }).then(() => console.log('ok ws-food sync')).catch(app.die);
