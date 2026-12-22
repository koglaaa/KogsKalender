// B28: a CSV that could not be written (open in Excel) is written at the next save; the others are not held up.
const assert = require('assert'), app = require('./harness.js'), { entry } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const MSG = '1 file could not be updated, it is probably open';
const seed = { _tl_1: entry(21, 9, 0, 10, 0, '', 'Sample task') };
const stale = page => page.evaluate(() => JSON.parse(localStorage.getItem('todo-arch-stale') || '[]'));

(async () => {
  await app(seed, async ({ page, T, go }) => {
    await fakeDisk(page);
    await T('tlDiskSetup()'); await go();
    await T('tlSaveLogs()'); await go(1000);
    const path = lv => T(`tlDiskDocPath('${lv}',tlLvlKey('${lv}',${seed._tl_1.startMs}))`);
    const week = await path('w'), month = await path('m');
    assert.match((await files(page))[week], /Sample task/);
    await page.evaluate(p => window.__locked.add(p), week);
    await page.evaluate(() => {
      window.__docs.set('_tl_1', { ...window.__docs.get('_tl_1'), title: 'Renamed task', note: 'changed' });
      window.__emit();
    });
    await go(100);
    await T('tlSaveLogs()'); await go(1000);
    let now = await files(page);
    assert.match(now[month], /changed/, 'the other files are still written');
    assert.doesNotMatch(now[week], /changed/);
    assert.deepEqual(await stale(page), ['_ar_w_2026-W52']);
    assert.match(await page.locator('#toast').innerText(), new RegExp(MSG));
    await T("tlView='archive';setTab('time');renderTime()"); await go();
    assert.match(await page.locator('#time .tlDisk').innerText(), new RegExp(MSG));
    // nothing new to save, but the file is still behind
    await page.evaluate(() => window.__locked.clear());
    await T('tlArchSync()'); await go(1000);
    now = await files(page);
    assert.match(now[week], /changed/, 'written at the next save');
    assert.deepEqual(await stale(page), []);
  });
})().catch(app.die);
