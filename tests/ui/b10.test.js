// B10: deleting or renaming parts keeps the parent task consistent; broken old data repairs itself in display.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');

const kid = (title, extra = {}) => task(title, 'Uni', '2026-12-30', { parent: 'p', ...extra });
const seed = {
  p: task('Parent', 'Uni', '2026-12-30', { subs: [
    { t: 'One', d: false, child: 'c1' }, { t: 'Two', d: false, child: 'c2' }, { t: 'List item', d: true }] }),
  c1: kid('Parent – One'), c2: kid('Parent – Two'),
  // old broken data: the child of "Gone" no longer exists
  q: task('Broken', 'Uni', '2026-12-30', { subs: [{ t: 'Gone', d: false, child: 'nope' }, { t: 'Here', d: false }] })
};

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    const row = id => page.locator(`#list li.item[data-id="${id}"]`).first();
    const writes = () => page.evaluate(() => window.__log.length);
    await T("setTab('aufgaben')"); await go();
    await T("dkSel='q';renderDesk()"); await go();
    assert.match(await row('q').innerText(), /0\/1|0 of 1/, 'dead sub not counted');
    assert.equal(await writes(), 0, 'viewing writes nothing');
    // the last live part finishes the parent
    await T("toggleSub('q',1,true)"); await go(1000);
    assert.equal((await docs()).q.done, true, 'parent finishes with a dead sub in the list');

    // deleting a part removes its line; Undo restores both
    await T("openForm('c2')"); await go();
    await page.click('#fDel'); await go(1000);
    let d = await docs();
    assert.equal(d.c2, undefined);
    assert.deepEqual(d.p.subs.map(s => s.t), ['One', 'List item']);
    await page.click('#tUndo'); await go(1000);
    d = await docs();
    assert.equal(d.c2.title, 'Parent – Two');
    assert.deepEqual(d.p.subs, seed.p.subs);

    const submit = async lines => {
      await T("openForm('p')"); await go();
      await page.fill('#fSubs', lines.join('\n')); await page.click('#fSave'); await go(1000);
      return (await docs()).p.subs;
    };
    // renaming a linked line keeps the link; no new empty part appears
    let subs = await submit(['One', 'Two renamed', 'List item']);
    assert.deepEqual(subs.map(s => [s.t, s.child]), [['One', 'c1'], ['Two renamed', 'c2'], ['List item', undefined]]);
    // exact text first, even when the order changes, and each old part only once
    subs = await submit(['Two renamed', 'First renamed', 'List item', 'List item']);
    assert.deepEqual(subs.map(s => s.child), ['c2', 'c1', undefined, undefined]);
    assert.deepEqual(subs.map(s => s.d), [false, false, true, false]);
    // a linked part with no line left is kept, and the app says so
    subs = await submit(['Two renamed', 'List item']);
    assert.deepEqual(subs.map(s => s.child).filter(Boolean), ['c2', 'c1']);
    assert.match(await page.locator('#tMsg').innerText(), /First renamed.*kept/);
    assert.ok((await docs()).c1);

    // a failed write while deleting a part changes nothing
    // the app's own weekly archive is saved in the background and is not part of the delete
    const own = async () => Object.fromEntries(Object.entries(await docs()).filter(([id]) => !id.startsWith('_ar_')));
    for (const k of [1, 2]) {
      const before = await own();
      await page.evaluate(n => { let i = 0; window.__dbFail = () => ++i === n; }, k);
      await T("openForm('c1')"); await go();
      await page.click('#fDel'); await go(1000);
      assert.match(await page.locator('#tMsg').innerText(), /failed/i);
      assert.deepEqual(await own(), before, 'write ' + k);
      await page.evaluate(() => { window.__dbFail = () => false; });
    }
  });
})().catch(app.die);
