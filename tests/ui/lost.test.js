// Nothing is lost silently: a failed Undo of a removed calendar block says so, and a .gitignore that cannot be
// read is never written over.
const assert = require('assert'), app = require('./harness.js'), { task, event, iso } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const block = id => ({ plan: { start: iso(28, 9).slice(0, 16), end: iso(28, 10).slice(0, 16), calId: 'u', eventId: id } });
const appEvent = (id, title) => ({ ...event(id, title, 28, 9, 10), description: 'Scheduled from ToDo' });
const seed = {
  a: task('Task A', 'Uni', '2026-12-30', block('ev-a')),
  b: task('Task B', 'Uni', '2026-12-30', { ...block('ev-b'), subs: [{ t: 'Step', d: false }] })
};
const events = { u: [appEvent('ev-a', 'Task A'), appEvent('ev-b', 'Task B')], t: [], p: [] };
const LOST = /Restored, but 1 calendar block could not be created again/;

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    const msg = () => page.locator('#tMsg').innerText();
    const noCreate = on => page.evaluate(x => { window.__calFail = tool => x && tool === 'create_event'; }, on);
    await noCreate(true);
    await T("deleteTask(items.get('a'))"); await go(2000);
    assert.equal((await docs()).a, undefined);
    await page.click('#tUndo'); await go(2000);
    assert.equal((await docs()).a.title, 'Task A');
    assert.match(await msg(), LOST);

    await T("toggleSub('b',0,true)"); await go(2000);
    assert.equal((await docs()).b.done, true);
    await page.click('#tUndo'); await go(2000);
    assert.equal((await docs()).b.done, false);
    assert.match(await msg(), LOST);

    // an unreadable .gitignore stays as it is; a readable one keeps its lines; a missing one is created
    const root = 'D:/work/repo', gi = root + '/.gitignore';
    const setup = async (start, locked) => {
      await fakeDisk(page, { [root + '/.git']: '', ...start });
      if (locked) await page.evaluate(() => { window.__disk.fs.readFile = async () => { throw new Error('mock: locked'); }; });
      await T(`localStorage.setItem("todo-arch-root","${root}/Hours archive")`);
      await T('tlDiskSetup()'); await go(3000);
      assert.equal(await T('tlDisk.root'), root + '/Hours archive');
      return (await files(page))[gi];
    };
    assert.equal(await setup({ [gi]: 'dist/' }, true), 'dist/');
    assert.match(await setup({ [gi]: 'dist/' }), /^dist\/\n[^]*Hours archive\/\n$/);
    assert.match(await setup({}), /Hours archive\/\n$/);
  }, { events });
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
