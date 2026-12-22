// B26: logged and running work keeps the link to its block or calendar event.
const assert = require('assert'), app = require('./harness.js'), { task, at, iso, event } = require('./seed.js');

const plan = { start: iso(22, 9), end: iso(22, 10), cal: 'u', eventId: 'ev-a' };
const seed = { a: task('Task one', 'Uni', '2026-12-30', { plan }) };
const events = { u: [event('ev-a', 'Task one', 22, 9, 10)], t: [event('ev-2', 'Sample lesson', 22, 13, 14)] };
const entries = async docs => Object.entries(await docs()).filter(([k]) => k.startsWith('_tl_')).map(([, v]) => v);
const key = 't:a|' + plan.start;
const toTime = async (T, go) => { await T("setTab('time')"); await go(); };

(async () => {
  // "Log as planned" from the timeline
  await app(seed, async ({ page, T, go, docs }) => {
    await toTime(T, go);
    await T(`tlSel=${JSON.stringify(key)};renderTime()`); await go();
    await page.click('[data-tlgo="logplan"]'); await go();
    assert.equal((await entries(docs))[0].blockKey, key);
  }, { events });

  // "Log" in the To review card
  await app(seed, async ({ page, T, go, docs }) => {
    await toTime(T, go);
    await page.click('[data-tlgo="rlog"]'); await go();
    assert.equal((await entries(docs))[0].blockKey, key);
  }, { events });

  // a running timer for a calendar event is linked to it at once
  const run = { taskId: '', eventKey: 'e:ev-2', blockKey: 'e:ev-2', cat: 'Tutoring', title: 'Sample lesson', course: '',
    activity: 'Session', startMs: at(22, 13), pauses: [], pausedAt: null, entryId: 'r1' };
  await app({ ...seed, _timer: run }, async ({ page, T, go }) => {
    await toTime(T, go);
    const onPlan = await page.locator('#time').getByText('On plan').locator('..').innerText();
    assert.match(onPlan, /50 %/, '60 of 120 planned minutes were worked during the block: ' + onPlan);
  }, { events });

  // moving an entry to another task drops the old block link
  const old = { startMs: at(22, 9), endMs: at(22, 10), pauses: [], taskId: 'a', title: 'Task one', course: '',
    activity: 'Preparation', note: '', source: 'timer', blockKey: key };
  await app({ ...seed, b: task('Task two', 'Uni', '2026-12-30'), _tl_1: old }, async ({ page, T, go, docs }) => {
    await T("openLog(null,'1',{})"); await go();
    await page.selectOption('#lTaskSel', 'b'); await go();
    await page.click('#lSave'); await go();
    assert.equal((await docs())._tl_1.blockKey, '');
  }, { events });
})().catch(app.die);
