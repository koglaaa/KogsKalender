// B2: editing an entry that has pauses must not shorten it.
const assert = require('assert'), app = require('./harness.js'), { task, entry, at } = require('./seed.js');

const pause = { from: at(22, 9, 30), to: at(22, 9, 45) };
const seed = {
  a: task('Task one', 'Uni', '2026-12-30'),
  _tl_1: entry(22, 9, 0, 11, 0, 'a', 'Task one', { pauses: [pause], endMs: at(22, 11, 0) + 21000 }),
  _tl_2: entry(22, 12, 0, 13, 0, 'a', 'Task one')
};
const line = page => page.locator('#lPz');
const net = e => e.endMs - e.startMs - e.pauses.reduce((m, p) => m + p.to - p.from, 0);

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await T("openLog(null,'1',{})"); await go();
    assert.equal(await page.inputValue('#lDur'), '2:00', 'duration is start to end');
    assert.equal(await line(page).innerText(), 'Pauses 0:15 · net 1:45');
    await page.fill('#lNote', 'only the note');
    await page.click('#lSave'); await go();
    const e = (await docs())._tl_1, was = seed._tl_1;
    assert.equal(e.note, 'only the note');
    assert.deepEqual([e.startMs, e.endMs, e.pauses, e.source], [was.startMs, was.endMs, was.pauses, 'timer']);
    assert.equal(net(e), net(was));
  });

  // shortening past a pause clips it; the line follows the fields
  await app(seed, async ({ page, T, go, docs }) => {
    await T("openLog(null,'1',{})"); await go();
    await page.fill('#lDur', '0:40');
    assert.equal(await line(page).innerText(), 'Pauses 0:10 · net 0:30');
    await page.click('#lSave'); await go();
    const e = (await docs())._tl_1;
    assert.equal(e.endMs, at(22, 9, 40));
    assert.deepEqual(e.pauses, [{ from: at(22, 9, 30), to: at(22, 9, 40) }]);
  });

  // clicking another entry in the list does not move the list
  await app(seed, async ({ page, T, go }) => {
    await T("openLog('a','1',{})"); await go();
    const top = () => page.evaluate(() => Math.round(document.querySelector('#lList').getBoundingClientRect().top));
    await page.waitForTimeout(600); // let the dialog's opening animation finish (real time)
    const before = await top();
    await page.click('#lList [data-ledit="2"]'); await go(); await page.waitForTimeout(600);
    assert.equal(await line(page).isVisible(), false);
    assert.equal(await top(), before);
  });
  // no pauses anywhere: no line at all
  await app({ a: seed.a, _tl_2: seed._tl_2 }, async ({ page, T, go }) => {
    await T("openLog('a','2',{})"); await go();
    assert.equal(await page.evaluate(() => document.getElementById('lPz').hidden), true);
  });
})().catch(app.die);

// follow-up: a move (other time or other day) takes the pauses along; only a new length clips them
(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await T("openLog(null,'1',{})"); await go();
    await page.fill('#lStart', '07:00');
    assert.equal(await line(page).innerText(), 'Pauses 0:15 · net 1:45');
    await page.click('#lSave'); await go();
    let e = (await docs())._tl_1;
    const was = seed._tl_1, H2 = 2 * 36e5, D1 = 24 * 36e5;
    assert.deepEqual([e.startMs, e.endMs], [was.startMs - H2, was.endMs - H2]);
    assert.deepEqual(e.pauses, [{ from: pause.from - H2, to: pause.to - H2 }]);
    await T("openLog(null,'1',{})"); await go();
    await page.fill('#lDate', '2026-12-21');
    await page.click('#lSave'); await go();
    e = (await docs())._tl_1;
    assert.equal(e.startMs, was.startMs - H2 - D1);
    assert.deepEqual(e.pauses, [{ from: pause.from - H2 - D1, to: pause.to - H2 - D1 }]);
    assert.equal(net(e), net(was));
  });
})().catch(app.die);
