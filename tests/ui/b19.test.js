// B19: a new CSV format reaches the existing files, also when file access is ready before the data.
const assert = require('assert'), app = require('./harness.js'), { at } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const rec = { id: '1', startMs: at(15, 9), endMs: at(15, 10), pauses: [], taskId: '', task: 'Sample task', part: '',
  activity: 'Admin', note: '', source: 'timer', net: 60, pauseMin: 0 };
const seed = { _tl_1: { startMs: at(15, 9), endMs: at(15, 10), pauses: [], taskId: '', title: 'Sample task' },
  '_ar_w_2026-W51': { level: 'week', key: '2026-W51', entries: [rec], blocks: [], events: [] } };
const fmt = page => page.evaluate(() => localStorage.getItem('todo-arch-fmt-hours'));

(async () => {
  await app(seed, async ({ page, T, go }) => {
    await page.evaluate(() => localStorage.setItem('todo-arch-fmt-hours', '2'));
    await fakeDisk(page);
    const path = await T("tlDisk.root=TL_DISK_DEFAULT;tlDiskDocPath('w','2026-W51')");
    await fakeDisk(page, { [path]: 'old format' });
    await T('tlDiskSetup()'); await go();
    assert.equal((await files(page))[path], 'old format', 'no data yet: the file is left alone');
    assert.equal(await fmt(page), '2', 'the new format number is not stored yet');
    await page.evaluate(() => window.__emit()); await go(5000);
    assert.match((await files(page))[path], /Sample task/, 'rewritten once the data is there');
    assert.equal(await fmt(page), '3');
  }, { dbHold: true });
})().catch(app.die);
