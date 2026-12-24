// B24: a failed field update must not overwrite the whole task; the toggle lock ends with the work.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');

(async () => {
  await app({ a: task('Task one', 'Uni', '2026-12-30') }, async ({ page, T, go, docs }) => {
    // a note typed on another device, not yet seen here
    await page.evaluate(() => {
      window.__docs.get('a').note = 'typed elsewhere';
      window.__dbFail = op => op === 'update';
    });
    await page.evaluate(() => { window.T("patch('a',{effort:30})").then(ok => { window.__ok = ok; }); });
    await go();
    const d = (await docs()).a;
    assert.equal(d.note, 'typed elsewhere');
    assert.equal(d.effort, 60);
    assert.equal(await page.evaluate(() => window.__ok), false, 'patch reports the failure');
    await page.evaluate(() => { window.__dbFail = () => false; });
    await page.evaluate(() => { window.T("patch('a',{effort:30})").then(ok => { window.__ok = ok; }); });
    await go();
    assert.equal(await page.evaluate(() => window.__ok), true);

    // the lock ends with the work, but a fast double click stays ignored for 700 ms
    await T("toggle('a')"); await go(50);
    assert.equal((await docs()).a.done, true);
    await T("toggle('a')"); await go(50);
    assert.equal((await docs()).a.done, true, 'second click right away does nothing');
    await go(700);
    await T("toggle('a')"); await go(50);
    assert.equal((await docs()).a.done, false);
    // an Undo may call toggle right after the action
    await go(700);
    await T("toggle('a')"); await go(50);
    await T("toggle('a',true)"); await go(50);
    assert.equal((await docs()).a.done, false);
  });
})().catch(app.die);
