// B22: the slot planner must never suggest a time on a day whose appointments it has not loaded.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');

const day = n => new Date(Date.UTC(2026, 11, 22 + n)).toISOString().slice(0, 10);
const busyDay = n => ({ id: 'busy' + n, summary: 'Booked', start: { dateTime: day(n) + 'T06:00:00+01:00' },
  end: { dateTime: day(n) + 'T22:00:00+01:00' } });
const calendar = (free, days = 45) => ({ u: [...Array(days).keys()].filter(n => !free.includes(n)).map(busyDay), t: [], p: [] });
const suggestions = async (page, T, go) => {
  await T("openPlan('a')"); await go(3000);
  return page.locator('#pBody .sug').allInnerTexts();
};

(async () => {
  for (const due of ['', day(30)]) {
    const seed = { a: task('Task one', 'Uni', due) };
    await app(seed, async ({ page, T, go }) => {
      assert.deepEqual(await suggestions(page, T, go), [], 'fully booked: nothing suggested, due ' + due);
      assert.equal(await page.locator('#pOk').isDisabled(), true);
    }, { events: calendar([]) });
    // free after day 11 is still found
    await app(seed, async ({ page, T, go }) => {
      const s = await suggestions(page, T, go);
      assert.ok(s.length, 'a slot on day 13, due ' + due);
      assert.match(s[0], /04\.01|4\.1\.|Jan/);
    }, { events: calendar([13]) });
  }

  // Add with AI parts: a later deadline reloads the calendar before suggesting
  const seed = {};
  await app(seed, async ({ page, T, go }) => {
    await T("pending=[{kind:'todo',title:'Parts',cat:'Uni',due:'2026-12-24',time:'',effort:60,repeat:'',note:''," +
      "partBlocks:true,subs:[{t:'One',min:60,start:''}]}];aiOpen('');renderPending();window.suggestParts(0,true)");
    await go(3000);
    await T("pending[0].due='2027-01-30';window.suggestParts(0,true)"); await go(3000);
    assert.equal(await T('pending[0].subs[0].start'), '', 'booked beyond the new deadline: no suggestion');
  }, { events: calendar([], 70) });
})().catch(app.die);
