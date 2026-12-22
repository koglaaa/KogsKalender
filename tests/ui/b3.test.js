// B3: Undo must act on what was changed, not on whatever is open or running when it is clicked.
const assert = require('assert'), app = require('./harness.js'), { task, entry } = require('./seed.js');

const seed = {
  a: task('Task one', 'Uni', '2026-12-30'), b: task('Task two', 'Uni', '2026-12-30'),
  _tl_x: entry(22, 9, 0, 10, 0, 'a', 'Task one', { note: 'x before' }),
  _tl_y: entry(22, 11, 0, 12, 0, 'b', 'Task two', { note: 'y before' })
};
const MIN = 60000;

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await T("openLog(null,'x',{})"); await go();
    await page.fill('#lNote', 'x after');
    await page.click('#lSave'); await go();
    await T("openLog(null,'y',{})"); await go();
    await page.click('#lCancel');
    await page.click('#tUndo'); await go();
    const d = await docs();
    assert.deepEqual(d._tl_x, seed._tl_x);
    assert.deepEqual(d._tl_y, seed._tl_y);
  });

  // "Start changed" undo must not move the start of a later timer
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await T("tlPopOpen()"); await page.fill('#tpIn', '13:30'); await page.click('#tpSave'); await go();
    await page.evaluate(() => { window.__undo = window.T('undoFn'); });
    await T('tlStop(true)'); await go(); await T("tlStart('b')"); await go();
    const before = (await docs())._timer;
    await page.evaluate(() => window.__undo()); await go();
    assert.deepEqual((await docs())._timer, before);
  });

  // "Started at planned" must only move the timer it was offered for
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go();
    await page.evaluate(() => { window.__undo = window.T(
      "(()=>{const t=tlTimer;return ()=>tlRestart(t,{startMs:1000})})()"); });
    await T('tlStop(true)'); await go(); await T("tlStart('b')"); await go();
    const before = (await docs())._timer;
    await page.evaluate(() => window.__undo()); await go();
    assert.deepEqual((await docs())._timer, before);
  });

  // undoing a discard must not replace a timer started afterwards
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await T("document.querySelector('#tlMenu [data-tm=\"discard\"]').click()"); await go();
    await page.evaluate(() => { window.__undo = window.T('undoFn'); });
    await T("tlStart('b')"); await go();
    await page.evaluate(() => window.__undo()); await go();
    assert.equal((await docs())._timer.taskId, 'b');
    assert.match(await page.locator('#tMsg').innerText(), /Another timer is running/);
  });
})().catch(app.die);
