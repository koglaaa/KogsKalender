// The daily copy in Google Drive: off by itself, on by a click, once a day, failures said, Morrow Table included.
// Made-up data only. Run: node tests/ui/ws-backup.test.js
const assert = require('assert'), app = require('./harness.js');
const { file, rows } = require('./ws-food-data.js'), { task } = require('./seed.js');
const SHEET = 'made-up-sheet-id-0123456789';

(async () => {
  await app({ a: task('Return the books', 'Privat', '2027-03-30'), _ws: { foodSheet: SHEET, backup: { folder: 'plan-folder', foodFolder: 'table-folder' } } }, async ({ page, T, go, docs, calls }) => {
    const files = async () => (await calls()).filter(c => c[0] === 'create_file').map(c => c[1]);
    const row = () => page.locator('.wsCon li:has-text("Backup in Google Drive")').innerText();
    await page.evaluate(v => { window.__sheet = () => ({ type: 'data', result: { payload: { values: v } } }); }, rows(file(), 3, 500));
    await go(3000);
    assert.deepStrictEqual(await files(), [], 'nothing is saved before it is switched on');
    await T('LF_ACT.wsLinks()');
    assert.match(await row(), /Off\n/);
    await page.evaluate(() => { window.__calFail = t => t === 'create_file'; });
    await page.click('#wbOnB'); await go(1500);
    assert.match(await row(), /could not be saved[\s\S]*No copy yet/);
    assert.strictEqual((await docs())._ws.backup.at, undefined, 'a failed copy does not count');
    await page.evaluate(() => { window.__calFail = () => false; });
    await page.click('#wbNowB'); await go(1500);
    const [plan, table, more] = await files();
    assert.strictEqual(more, undefined);
    assert.match(plan.title, /^morrow-plan-\d{4}-\d\d-\d\d\.json$/);
    assert.deepStrictEqual([plan.parentId, table.parentId, plan.disableConversionToGoogleType], ['plan-folder', 'table-folder', true]);
    assert.strictEqual(JSON.parse(plan.textContent).documents.a.title, 'Return the books');
    assert.strictEqual(JSON.parse(table.textContent).app, 'KogsNutrition');
    assert.match(await row(), /Last copy/);
    await T('render()'); await go(2000);
    assert.strictEqual((await files()).length, 2, 'once a day');
    await T('wsSave({ backup: { ...wsDoc("_ws").backup, at: Date.now() - 864e5 } })');
    await T('wbState.tried = 0'); await T('render()'); await go(2000);
    assert.strictEqual((await files()).length, 4, 'the next day by itself');
    await page.click('#wbOffB'); await go(500);
    assert.match(await row(), /Off\n/);
    assert.strictEqual((await docs())._ws.foodSheet, SHEET, 'other settings stay');
  });
  console.log('ok ws-backup');
})().catch(app.die);
