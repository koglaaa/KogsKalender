// B30: only a clear "not found" or a cancelled event removes a task's block.
const assert = require('assert'), app = require('./harness.js'), { task, event } = require('./seed.js');

const planned = (title, id, extra = {}) => task(title, 'Uni', '2026-12-30',
  { plan: { start: '2026-12-23T10:00', end: '2026-12-23T11:00', calId: 'u', eventId: id, ...extra } });
const seed = { a: planned('One', 'e1') };
const events = { u: [], t: [], p: [] };
/* replace the get_event answer */
const answer = (page, src) => page.evaluate(s => {
  window.__answer = new Function('return ' + s);
  if (window.__wrapped) return;
  window.__wrapped = true;
  window.T('mcp.callTool=(c=>async(sv,t,a,o)=>{if(t!=="get_event")return c(sv,t,a,o);' +
    'window.__asked.push(a.eventId);const r=window.__answer();if(r instanceof Error)throw r;return r})(mcp.callTool)');
}, src);
const run = async (T, go) => { await T('reconcile()'); await go(1000); };

(async () => {
  await app({}, async ({ page, T, go, docs }) => {
    const setup = async src => {
      await page.evaluate(() => { window.__asked = []; });
      await answer(page, src);
      await page.evaluate(s => { window.__docs.clear(); window.__docs.set('a', s.a); window.__emit(); }, seed);
      await T('recDone.clear()'); await go(200);
    };
    for (const unclear of ['({payload:{}})', '({})', 'new Error("Google is not reachable")']) {
      await setup(unclear);
      await run(T, go);
      assert.ok((await docs()).a.plan, 'kept: ' + unclear);
      const asked = await page.evaluate(() => window.__asked.length);
      await run(T, go);
      assert.ok(await page.evaluate(() => window.__asked.length) > asked, 'checked again: ' + unclear);
    }
    for (const gone of ['({payload:{event:{id:"e1",status:"cancelled"}}})', 'new Error("404 not found")']) {
      await setup(gone);
      await run(T, go);
      const a = (await docs()).a;
      assert.equal(a.planGone, true, 'removed: ' + gone);
      assert.ok(!a.plan);
    }
  }, { events });

  // more than 40 blocks are all checked
  const lots = Object.fromEntries([...Array(45).keys()].map(i => ['t' + i, planned('T' + i, 'x' + i)]));
  await app(lots, async ({ page, T, go }) => {
    await go(5000);
    const asked = await page.evaluate(() => new Set(window.__calls.filter(c => c[0] === 'get_event')
      .map(c => c[1].eventId)).size);
    assert.equal(asked, 45);
  }, { events });

  // the same event id in another calendar is another event
  const other = { id: 'e1', summary: 'Invitation', start: { dateTime: '2026-12-23T15:00:00+01:00' },
    end: { dateTime: '2026-12-23T16:00:00+01:00' } };
  await app(seed, async ({ T, go, docs }) => {
    await run(T, go);
    assert.equal((await docs()).a.plan.start, '2026-12-23T10:00', 'not moved to the other calendar\'s time');
  }, { events: { u: [event('e1', 'One', 23, 10, 11)], t: [other], p: [] } });
})().catch(app.die);
