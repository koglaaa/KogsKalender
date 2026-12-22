// B16: after midnight, today's events, the Time tab and the Overview move on to the new day.
const assert = require('assert'), app = require('./harness.js'), { seed, events } = require('./seed.js');

const state = T => T('[ymd(tlDayD||today()),ymd(anchor),tKey]');

(async () => {
  // over midnight on the running clock (Sunday to Monday, so the week changes too)
  await app(seed, async ({ page, T, go }) => {
    await T("setTab('time')"); await go(1000);
    assert.deepEqual(await state(T), ['2026-12-27', '2026-12-27', '2026-12-27']);
    await go(3 * 60000);
    assert.deepEqual(await state(T), ['2026-12-28', '2026-12-28', '2026-12-28']);
    assert.match(await page.locator('#time').innerText(), /28\.12/);
    assert.ok(await page.evaluate(() => window.__watched.some(a => a.startTime.startsWith('2026-12-28T00:00'))),
      "today's events are read for the new day");
  }, { events, now: '2026-12-27T23:58:00+01:00' });

  // a laptop that slept: no timer ran, the page only becomes visible again
  await app(seed, async ({ page, T, go }) => {
    await T("setTab('time')"); await go(500);
    await page.clock.setSystemTime(new Date('2026-12-23T08:00:00+01:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await go(300);
    assert.deepEqual(await state(T), ['2026-12-23', '2026-12-23', '2026-12-23']);
    // a day the user chose stays
    await page.click('#time [data-tlday="-1"]'); await page.click('#time [data-tlday="-1"]'); await go(300);
    await page.clock.setSystemTime(new Date('2026-12-24T08:00:00+01:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await go(300);
    assert.equal((await state(T))[0], '2026-12-21');
    assert.equal((await state(T))[2], '2026-12-24');
  }, { events });
})().catch(app.die);
