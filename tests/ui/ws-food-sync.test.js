// Morrow Table over the Google Sheet: connecting, reading, writing, a change from the iPhone, a damaged state, no
// connection, disconnecting. Made-up data only. Run: node tests/ui/ws-food-sync.test.js [shot.png]
const assert = require('assert'), app = require('./harness.js');
const { full: file, at, rows } = require('./ws-food-data.js');
const ID = 'made-up-sheet-id-0123456789';

app({}, async ({ page, T, go, docs, calls }) => {
  const see = async () => { await page.waitForTimeout(150); await go(600); };
  const until = async (what, ok) => { for (let i = 0; i < 40; i++) { if (await ok()) return; await page.waitForTimeout(100); await go(300); } throw new Error('never came: ' + what); };
  const text = sel => page.locator(sel).first().innerText();
  const click = async sel => { await page.click(sel); await see(); };
  /* a sheet of the test: tab -> column A */
  const send = async (values, error) => {
    await page.evaluate(([v, error]) => {
      window.__tabs ||= {};
      if (v) window.__tabs.nutrition = v;
      window.__sheet = a => {
        const [tab, to] = a.range.split('!A1:A');
        if (error) return { type: 'error', error };
        if (!window.__tabs[tab]) return { type: 'error', error: { code: 'tool_error', message: 'Unable to parse range: ' + a.range } };
        return { type: 'data', result: { payload: { values: window.__tabs[tab].slice(0, +to) } } };
      };
      window.__written = a => { window.__tabs[a.range.split('!')[0]] = structuredClone(a.values); };
      window.__fire();
    }, [values, error]);
    await see();
  };
  const stores = () => page.evaluate(() => window.__log.filter(l => l[1] === '_wn').length);
  const watched = () => page.evaluate(() => window.__watched.filter(a => a.spreadsheetId));
  const state = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('kogsnutrition-v1') || '{}')));

  await T('setTab("food")'); await see();
  assert.deepStrictEqual(await watched(), [], 'nothing is read before a sheet is entered');
  await send(rows(file(), 3, 500));
  const sheet = async () => { await click('[data-lf="wtMore"]'); await click('[data-lf="wfSheetDlg"]'); };
  await sheet();
  await page.fill('#wfSheet', 'no link');
  await click('[data-lf="wfConnect"]');
  assert.match(await text('#tMsg'), /not the link/);
  await page.fill('#wfSheet', `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`);
  await click('[data-lf="wfConnect"]');
  assert.strictEqual((await docs())._ws.foodSheet, ID);
  assert.deepStrictEqual(await watched(), [{ spreadsheetId: ID, range: 'nutrition!A1:A400' }]);

  // what is in the sheet arrives in the app and on Today
  await until('the pantry', async () => Object.keys((await state()).lots || {}).length === 8);
  // the meal plan and the water target of Morrow go into the sheet for the phone, and nothing else does
  await until('the meal plan in the sheet', async () => /slot~|day~/.test(await page.evaluate(() => window.__tabs.nutrition.map(r => r[0]).join(''))));
  await go(3000); await see();
  assert.ok((await calls('update_values'))[0][1].values.length >= rows(file(), 3, 500).length, 'rows of the longer state before are emptied');
  const joined = v => { const x = JSON.parse(v.slice(1).map(r => String(r[0]).slice(1)).join('')); return x.state || x; };
  const mine = joined(await page.evaluate(() => window.__tabs.nutrition)), theirs = joined(rows(file(), 3, 500));
  for (const k of ['foods', 'diary', 'lots', 'moves', 'recipes', 'shop', 'buys']) assert.deepStrictEqual(mine[k], theirs[k], k + ' stays as it was');
  assert.deepStrictEqual(Object.keys(mine.profile).sort(), ['f', 'up', 'waterTarget'].filter(k => k in mine.profile));
  let wn = (await docs())._wn;
  assert.doesNotMatch(JSON.stringify(wn), /Secret cake|kcal/);
  assert.match(await text('.wsHead'), /Last change today 14:00/);
  assert.strictEqual(await page.locator('dialog[open]').count(), 0, 'recipes are not offered by themselves');
  const n = await stores();
  await send(await page.evaluate(() => window.__tabs.nutrition));
  assert.strictEqual(await stores(), n, 'the same state is not stored again');

  // something entered here goes into the sheet, with a number far above the last one
  const frame = page.frames().find(f => f !== page.mainFrame());
  const change = name => frame.evaluate(name => { const s = structuredClone(Store.fresh()); s.shop[name] = { ...Object.values(s.shop)[0], id: name, name, up: Date.now() }; s.rev++; Store.replace(s); }, name);
  await change('Oranges');
  const meta = () => page.evaluate(() => JSON.parse(window.__tabs.nutrition[0][0]));
  await until('the written sheet', async () => (await meta()).rev > 1000 && /Oranges/.test(await page.evaluate(() => window.__tabs.nutrition.map(r => r[0]).join(''))));
  const put = (await calls('update_values')).at(-1)[1];
  assert.strictEqual(put.spreadsheetId, ID);
  assert.strictEqual(put.range, `nutrition!A1:A${put.values.length}`);
  assert.match(put.values.map(r => r[0]).join(''), /Oranges/);
  await until('Today knows', async () => (await docs())._wn.shop.some(s => s.name === 'Oranges'));

  // the iPhone changed something meanwhile: both changes stay
  const phone = await page.evaluate(() => { const v = window.__tabs.nutrition, x = JSON.parse(v.slice(1).map(r => r[0].slice(1)).join('')); return x; });
  phone.state.shop.phone = { ...Object.values(phone.state.shop)[0], id: 'phone', name: 'Figs', up: Date.now() };
  phone.at += 1000;
  const rev = (await meta()).rev + 1;
  await page.evaluate(v => { window.__tabs.nutrition = v; }, rows(phone, rev));
  await change('Leeks');
  await until('both changes', async () => { const s = await page.evaluate(() => window.__tabs.nutrition.map(r => r[0]).join('')); return /Figs/.test(s) && /Leeks/.test(s) && /Oranges/.test(s); });
  assert.ok((await state()).shop.phone, 'and the app shows the change of the iPhone');

  // half a sheet or no connection keeps the data and says so
  const good = await page.evaluate(() => window.__tabs.nutrition), last = (await docs())._wn.rev;
  await send([[JSON.stringify({ ...JSON.parse(good[0][0]), rev: last + 1 })], [good[1][0].slice(0, 50)]]);
  assert.match(await text('.wsHead'), /incomplete/);
  assert.strictEqual((await docs())._wn.rev, last);
  await send(null, { code: 'needs_reauth', message: 'x' });
  assert.match(await text('.wsHead'), /reconnected/);
  await send(good);
  assert.match(await text('.wsHead'), /Last change/);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

  assert.strictEqual(await T('lmvDishList().length'), 2, 'the recipes of the sheet are there for the meals');
  await sheet();
  await click('[data-lf="wfUnlink"]');
  assert.strictEqual((await docs())._ws.foodSheet, '');
  const writes = (await calls('update_values')).length;
  await see();
  assert.match(await text('.wsHead'), /Kept on this device only/);
  assert.ok((await state()).shop.phone, 'the data stays');
  await page.waitForTimeout(500); await go(5000);
  assert.strictEqual((await calls('update_values')).length, writes, 'nothing is written any more');
}, { now: '2026-12-22T14:00:00+01:00' }).then(() => console.log('ok ws-food sync')).catch(app.die);
