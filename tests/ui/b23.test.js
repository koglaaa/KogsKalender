// B23: "Save logs" must not lose time when any of its writes fails.
const assert = require('assert'), app = require('./harness.js'), { task, entry, at } = require('./seed.js');
const { reset, failNthWrite } = require('./util.js');

const seed = {
  a: task('Task one', 'Uni', '2026-12-30'),
  _tl_1: entry(22, 9, 0, 10, 0, 'a', 'Task one'),
  _tl_2: entry(22, 10, 0, 11, 0, 'a', 'Task one', { note: 'second half' }),
  _tl_3: entry(22, 12, 0, 12, 0, 'a', 'Task one', { endMs: at(22, 12, 0) + 20000 })
};
const sum = d => Object.entries(d).filter(([k]) => k.startsWith('_tl_'))
  .reduce((m, [, e]) => m + e.endMs - e.startMs - (e.pauses || []).reduce((n, p) => n + p.to - p.from, 0), 0);
const MIN = 60000, TOTAL = 120 * MIN;
const archived = d => d['_ar_w_2026-W52'].entries;

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    const save = async () => {
      await T('tlSaveLogs()'); await go(1500);
      await page.evaluate(() => document.querySelector('#savedlg[open]')?.close());
    };
    await reset(page, go, seed);
    await save();
    const writes = await page.evaluate(() => window.__log.length);
    assert.equal(sum(await docs()), TOTAL);
    assert.ok(writes >= 7, 'several writes to fail: ' + writes);
    assert.deepEqual((await docs())._tl_1.mergedFrom, ['2']);

    for (let k = 1; k <= writes; k++) {
      await reset(page, go, seed);
      await failNthWrite(page, k);
      await save();
      assert.ok(sum(await docs()) >= TOTAL, `write ${k} failed: no time lost`);
      assert.match(await page.locator('#tMsg').innerText(), /failed/, `write ${k} failed: says so`);
      await page.evaluate(() => { window.__dbFail = () => false; });
      await save();
      const d = await docs();
      assert.equal(sum(d), TOTAL, `write ${k} failed: second run gives the right total`);
      assert.deepEqual(archived(d).filter(e => e.removed && e.id === '2'), [], `write ${k}: merged, not deleted`);
      assert.equal(archived(d).filter(e => !e.removed).reduce((m, e) => m + e.net, 0), 120, `write ${k}: archive`);
    }

    // Undo restores everything; a failing Undo says so and Save logs still gives the right total
    await reset(page, go, seed);
    await T('tlSaveLogs()'); await go(1500);
    await page.click('#svUndo'); await go(1500);
    assert.equal(sum(await docs()), sum(seed));
    for (let k = 1; k <= 3; k++) {
      await reset(page, go, seed);
      await T('tlSaveLogs()'); await go(1500);
      await failNthWrite(page, k);
      await page.click('#svUndo'); await go(1500);
      assert.match(await page.locator("#tMsg").innerText(), /Undo failed/, `undo write ${k} `);
      assert.ok(sum(await docs()) >= TOTAL, `undo write ${k}: no time lost`);
      await page.evaluate(() => { window.__dbFail = () => false; });
      await save();
      assert.equal(sum(await docs()), TOTAL, `undo write ${k}: total after saving again`);
    }

    // the automatic weekly save waits while Save logs runs
    await reset(page, go, seed);
    await T("window.__syncs=0;tlArchSync=(f=>async()=>{window.__syncs++;return f()})(tlArchSync)");
    await T('tlSaving++;tlArchSoon()'); await go(10000);
    assert.equal(await T('window.__syncs'), 0);
    await T('tlSaving--'); await go(4000);
    assert.equal(await T('window.__syncs'), 1);
  });
})().catch(app.die);
