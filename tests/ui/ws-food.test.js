// The KogsNutrition page: empty state, reading a file, damaged and older files, taking recipes over and back, the
// Today card, names from outside as plain text. Made-up data only. Run: node tests/ui/ws-food.test.js [shot.png]
const assert = require('assert'), app = require('./harness.js');
const { file, at } = require('./ws-food-data.js');

const upload = (page, data) => page.setInputFiles('#wfFile', { name: 'kogsnutrition.json', mimeType: 'application/json',
  buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });

app({}, async ({ page, T, go, docs }) => {
  const see = async () => { await page.waitForTimeout(100); await go(600); };
  const text = sel => page.locator(sel).first().innerText();
  const click = async sel => { await page.click(sel); await see(); };
  const load = async data => { await upload(page, data); await see(); };
  const recipes = async () => Object.keys(await docs()).filter(k => k.startsWith('_mr_')).sort();

  await T('setTab("today")'); await go(600);
  assert.match(await text('#wsFood'), /No copy of Morrow Table yet/);
  await click('#wsFood [data-lf="wsGo"]');
  assert.match(await text('#wfStartP'), /More > Backup > Save/);

  await load('not json');
  assert.match(await text('.wfErr'), /not JSON/);
  for (let i = 0; i < 20 && (await docs())._wn; i++) { await page.waitForTimeout(100); await go(200); }
  assert.ok(!(await docs())._wn);

  await load(file());
  assert.match(await text('#wfDlg'), /Take over 2 recipes/i);
  assert.strictEqual(await page.locator('#wfDlg input:checked').count(), 2);
  await click('[data-lf="wfTake"]');
  assert.strictEqual((await recipes()).length, 2);
  assert.match(await text('#tMsg'), /2 recipes taken over/);
  await click('#tUndo');
  assert.deepStrictEqual(await recipes(), []);

  const stored = (await docs())._wn;
  assert.strictEqual(stored.at, at);
  assert.doesNotMatch(JSON.stringify(stored), /Secret cake|kcal|4321/);
  assert.match(await text('.wsHead'), /Copy from today 12:00 · does not update by itself/);
  assert.match(await text('#wfSoon'), /Minced meat[^]*do not use[^]*Cheese[^]*check it[^]*Milk/);
  assert.match(await text('#wfSoon'), /750 ml/);
  assert.match(await text('#wfPortions'), /Chili[^]*3 portions/);
  assert.match(await text('#wfShop'), /Apples[^]*6 pcs[^]*Bread[^]*ticked/);
  assert.doesNotMatch(await text('#wfShop'), /Old butter/);
  assert.match(await text('#wfPantry'), /Rice[^]*Salt/);
  assert.match(await text('#wfDiary'), /3 of the last 7 days logged/);
  assert.strictEqual(await page.getAttribute('.wsHead a.pri', 'rel'), 'noopener');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await click('[data-lf="wfCopy"]');
  assert.match(await text('#tMsg'), /copied|Could not copy/);
  if (process.argv[2]) {
    await T('$("toast").classList.remove("on")'); await page.waitForTimeout(400);
    await page.screenshot({ path: process.argv[2] });
  }

  await load('{"app":"KogsNutrition","v":1,"at":5}');
  assert.match(await text('#tMsg'), /damaged/);
  assert.deepStrictEqual((await docs())._wn, stored);

  const older = file({ at: at - 864e5 });
  await load(older);
  assert.match(await text('#lfAskDlg'), /newer/);
  await click('#lfAskDlg [data-lf="close"] >> nth=1');
  assert.strictEqual((await docs())._wn.at, at);
  await load(older);
  await click('[data-lf="askYes"]');
  // the dialog answers with its close event, which a slow machine delivers late
  for (let i = 0; i < 20 && (await docs())._wn.at === at; i++) { await page.waitForTimeout(100); await go(200); }
  assert.strictEqual((await docs())._wn.at, at - 864e5);
  await click('#wfDlg [data-lf="close"] >> nth=1');

  await T('setTab("today")'); await go(600);
  const card = await text('#wsFood');
  assert.match(card, /do not use: Minced meat[^]*Use soon: Cheese[^]*Portions ready: Chili[^]*1 thing to buy[^]*yesterday/);

  const bad = '<img src=x onerror="window.__hit=1">';
  const evil = file({ at: at + 1000 });
  evil.state.lots.a.name = bad;
  evil.state.shop.s1.name = bad;
  evil.state.recipes = { q: { name: bad } };
  await T('setTab("food")'); await go(600);
  await click('.wfAlt summary');
  await page.fill('#wfPaste', JSON.stringify(evil));
  await click('[data-lf="wfPasted"]');
  assert.match(await text('#wfDlg'), /<img src=x/);
  await click('#wfDlg [data-lf="close"] >> nth=1');
  assert.match(await text('#wfSoon'), /<img src=x/);
  assert.match(await text('#wfShop'), /<img src=x/);
  assert.strictEqual(await page.locator('#ws img, #wfDlg img').count(), 0);
  assert.strictEqual(await page.evaluate(() => window.__hit), undefined);

  await click('[data-lf="wfRemove"]');
  await click('[data-lf="askYes"]');
  for (let i = 0; i < 20 && (await docs())._wn; i++) { await page.waitForTimeout(100); await go(200); }
  assert.ok(!(await docs())._wn);
  assert.match(await text('#wfStartP'), /No copy yet/);
}, { now: '2026-12-22T14:00:00+01:00' }).then(() => console.log('ok ws-food page')).catch(app.die);
