// B12: a block moved back and forth in Google is followed every time.
const assert = require('assert'), app = require('./harness.js'), { task, event, iso } = require('./seed.js');

const seed = { a: task('Block', 'Uni', '2026-12-30',
  { plan: { start: '2026-12-23T15:00', end: '2026-12-23T16:00', calId: 'u', eventId: 'ev' } }) };
const events = { u: [event('ev', 'Block', 23, 15, 16)], t: [], p: [] };

(async () => {
  await app(seed, async ({ page, go, docs }) => {
    const move = async h => {
      await page.evaluate(([s, e]) => {
        Object.assign(window.__events.u[0], { start: { dateTime: s }, end: { dateTime: e } });
        window.__fire();
      }, [iso(23, h), iso(23, h + 1)]);
      await go(1000);
      return (await docs()).a.plan.start.slice(11);
    };
    for (const h of [17, 15, 17, 15, 17]) assert.equal(await move(h), h + ':00');
    // a failed write is tried again at the next refresh
    await page.evaluate(() => { window.__dbFail = () => true; });
    assert.equal(await move(19), '17:00');
    await page.evaluate(() => { window.__dbFail = () => false; });
    assert.equal(await move(19), '19:00');
  }, { events });
})().catch(app.die);
