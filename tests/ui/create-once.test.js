// One event never becomes two: a double click, a lost answer, a reload, a clear refusal; and a calendar that is only
// partly read is never shown as an empty day. Made-up data only. Run: node tests/ui/create-once.test.js
const assert = require('assert'), app = require('./harness.js'), { event } = require('./seed.js');
const INP = { summary: 'Dentist', calendarId: 'p', startTime: '2026-12-23T10:00:00', endTime: '2026-12-23T11:00:00' };
const helpers = ({ page, go }) => ({
  make: async () => {
    await page.evaluate(() => { window.__r = null; });
    await page.evaluate(i => { window.T(`getCalIds().then(()=>createEvent(${JSON.stringify(i)})).then(r=>{window.__r={id:evIdOf(r)}},e=>{window.__r={err:e.message||e.code}})`); }, INP);
    await go(1000);
    return page.evaluate(() => window.__r);
  },
  dentists: () => page.evaluate(() => window.__events.p.filter(e => e.summary === 'Dentist').length),
  /* Google makes the event, the answer gets lost; blind: it cannot be read afterwards either */
  lose: blind => page.evaluate(([i, b]) => {
    let made = false;
    window.__calFail = tool => {
      if (tool === 'list_events') return b && made;
      if (tool !== 'create_event' || made) return made && tool === 'create_event';
      made = true;
      window.__events.p.push({ id: 'lost1', summary: i.summary, start: { dateTime: i.startTime }, end: { dateTime: i.endTime } });
      return true;
    };
  }, [INP, blind]),
  heal: () => page.evaluate(() => { window.__calFail = () => false; }),
});

(async () => {
  await app({}, async x => {
    const h = helpers(x);
    // two calls at the same moment are one event
    await x.T(`getCalIds().then(()=>Promise.all([createEvent(${JSON.stringify(INP)}),createEvent(${JSON.stringify(INP)})]))`);
    await x.go(1000);
    assert.equal(await h.dentists(), 1);
    assert.equal(await x.page.evaluate(() => localStorage.getItem('todo-creating')), '{}', 'nothing is left open');
    // later the same event may be wanted again
    assert.ok((await h.make()).id); assert.equal(await h.dentists(), 2);
  });
  await app({}, async x => {
    const h = helpers(x);
    await h.lose(false);
    assert.deepEqual(await h.make(), { id: 'lost1' }, 'found right away');
    assert.equal(await h.dentists(), 1);
  });
  await app({}, async x => {
    const h = helpers(x);
    await h.lose(true);
    assert.ok((await h.make()).err);
    assert.match((await h.make()).err, /cannot be read right now. Nothing was added/, 'no blind second try');
    await x.page.reload(); await x.go(1000);
    await x.page.evaluate(i => { window.__events.p.push({ id: 'lost1', summary: i.summary, start: { dateTime: i.startTime }, end: { dateTime: i.endTime } }); }, INP);
    assert.deepEqual(await h.make(), { id: 'lost1' }, 'found after a reload');
    assert.equal(await h.dentists(), 1);
  }, { persist: true });
  await app({}, async x => {
    const h = helpers(x);
    // an equal event of the user's own is not taken for ours
    await x.page.evaluate(i => { window.__events.p.push({ id: 'own', summary: i.summary, start: { dateTime: i.startTime }, end: { dateTime: i.endTime } }); window.__fire(); }, INP);
    await x.go(500);
    await x.page.evaluate(() => { window.__calFail = t => t === 'create_event'; });
    assert.ok((await h.make()).err);
    await h.heal();
    assert.notEqual((await h.make()).id, 'own'); assert.equal(await h.dentists(), 2);
  });
  // one calendar of three does not answer
  await app({}, async ({ page, T, go }) => {
    await page.evaluate(() => {
      const use = window.claude.use;
      window.claude.use = async k => {
        const m = await use(k);
        if (k !== 'mcp') return m;
        return { ...m, watchTool: (s, tool, a, f) => a.calendarId === 'u' ? (setTimeout(() => f({ type: 'error', error: { code: 'upstream_error' } }), 5), () => {}) : m.watchTool(s, tool, a, f) };
      };
    });
    await T('calStarted=false,calIds=null,mcp=null,rangeKey="",tKey="",startCal()'); await go(1000);
    await T('setTab("today")'); await go(1000);
    assert.match(await page.locator('#wsAgenda').innerText(), /not reachable/);
    assert.doesNotMatch(await page.locator('#ws').innerText(), /Nothing in the calendar|No more appointments/);
    assert.equal(await T('lfCalReady()'), false);
  }, { events: { p: [event('a', 'Lunch', 22, 15, 16)] } });
  console.log('ok');
})().catch(app.die);
