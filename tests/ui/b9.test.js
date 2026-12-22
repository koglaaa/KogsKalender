// B9: work that has not happened yet cannot be logged as done.
const assert = require('assert'), app = require('./harness.js'), { task, iso } = require('./seed.js');

const plan = { start: iso(22, 15), end: iso(22, 16), cal: 'u', eventId: 'ev-a' };
const seed = { a: task('Task one', 'Uni', '2026-12-30', { plan }) };
const key = 't:a|' + plan.start;
const show = async (T, go) => { await T("setTab('time')"); await go(); await T(`tlSel=${JSON.stringify(key)};renderTime()`); await go(); };
const button = page => page.locator('[data-tlgo="logplan"]').count();
const count = async docs => Object.keys(await docs()).filter(k => k.startsWith('_tl_')).length;

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await show(T, go);
    assert.equal(await button(page), 0, 'no "Log as planned" before the block has ended');
    // the dialog refuses an end in the future
    await T("openLog('a',null,{})"); await go();
    await page.fill('#lStart', '13:00');
    await page.fill('#lDur', '2:00');
    await page.click('#lSave'); await go();
    assert.match(await page.locator('#lWarn').innerText(), /end is in the future/i);
    assert.equal(await count(docs), 0);
    // the AI dates are checked too
    assert.deepEqual(await T("[okDate('2026-02-31'),okDT('2026-12-22T25:70'),okDate('2026-12-31'),okDT('2026-12-22T23:59')]"),
      [false, false, true, true]);
    assert.equal(await T("cleanTime({kind:'log',date:'2026-02-31',title:'x'}).date"), '', 'not silently moved to today');
  });
  await app(seed, async ({ page, T, go, docs }) => {
    await show(T, go);
    assert.equal(await button(page), 1);
    await page.click('[data-tlgo="logplan"]'); await go();
    assert.equal(await count(docs), 1);
  }, { now: '2026-12-22T16:05:00+01:00' });
})().catch(app.die);
