// B1: a failed write while stopping the timer must not lose the session.
const assert = require('assert'), app = require('./harness.js'), { task, iso, event } = require('./seed.js');

const seed = { a: task('Task one', 'Uni', '2026-12-30'), b: task('Task two', 'Uni', '2026-12-30') };
const entries = d => Object.keys(d).filter(k => k.startsWith('_tl_'));
const fail = (page, src) => page.evaluate(s => { window.__dbFail = new Function('op', 'id', 'return ' + s); }, src);
const MIN = 60000;

(async () => {
  // entry write fails: the timer keeps running and a second Stop logs the time
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go();
    await go(10 * MIN);
    await fail(page, "id.startsWith('_tl_')");
    await T('tlStop(false)'); await go();
    assert.ok((await docs())._timer, 'timer document still there');
    assert.equal(await T('!!tlTimer'), true, 'timer still running in the app');
    assert.match(await page.locator('#tMsg').innerText(), /Could not stop/);
    assert.equal(entries(await docs()).length, 0);
    await fail(page, 'false');
    await T('tlStop(false)'); await go();
    const d = await docs();
    assert.ok(!d._timer);
    assert.equal(entries(d).length, 1);
    const e = d[entries(d)[0]];
    assert.ok(e.endMs - e.startMs >= 10 * MIN);
  });

  // start B while saving A fails: A keeps running, B does not start
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await fail(page, "id.startsWith('_tl_')");
    await T("tlStart('b')"); await go();
    assert.equal((await docs())._timer.taskId, 'a');
    assert.match(await page.locator('#tMsg').innerText(), /new one was not started/);
  });

  // entry written but timer delete fails: a second Stop does not create a second entry
  await app(seed, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await fail(page, "op === 'delete' && id === '_timer'");
    await T('tlStop(false)'); await go();
    assert.ok((await docs())._timer);
    await fail(page, 'false');
    await T('tlStop(false)'); await go();
    assert.equal(entries(await docs()).length, 1);
  });

  // two stops of one timer (two tabs): exactly one entry
  await app(seed, async ({ T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await T('window.__old = tlTimer'); await T('tlStop(false)'); await go();
    await T('tlTimer = window.__old'); await T('tlStop(false)'); await go();
    assert.equal(entries(await docs()).length, 1);
  });

  // a timer started before this change has no entryId: still one entry per timer
  await app({ ...seed, _timer: { taskId: 'a', blockKey: '', title: 'Task one', activity: 'Preparation',
    startMs: Date.parse(iso(22, 13)), pauses: [], pausedAt: null } }, async ({ T, go, docs }) => {
    await T('tlStop(false)'); await go();
    assert.equal(entries(await docs()).length, 1);
  });

  // Finish and next, its Undo, and Discard with Undo
  const planned = (title, h) => task(title, 'Uni', '2026-12-30',
    { plan: { start: iso(22, h), end: iso(22, h + 1), calId: 'u', eventId: 'ev' + h } });
  const events = { u: [event('ev14', 'Task one', 22, 14, 15), event('ev16', 'Task two', 22, 16, 17)] };
  await app({ a: planned('Task one', 14), b: planned('Task two', 16) }, async ({ page, T, go, docs }) => {
    await T("tlStart('a')"); await go(10 * MIN);
    await T('tlFinishNext()'); await go(2000);
    let d = await docs();
    assert.equal(d.a.done, true);
    assert.equal(d._timer.taskId, 'b');
    assert.equal(entries(d).length, 1);
    await page.click('#tUndo'); await go(2000);
    d = await docs();
    assert.equal(d.a.done, false);
    assert.equal(d._timer.taskId, 'a');
    assert.equal(entries(d).length, 0);
    await go(5 * MIN);
    await T("document.querySelector('#tlMenu [data-tm=\"discard\"]').click()"); await go();
    assert.ok(!(await docs())._timer);
    await page.click('#tUndo'); await go();
    assert.equal((await docs())._timer.taskId, 'a');
  }, { events });
})().catch(app.die);
