// Independent review, data and security: nothing foreign runs, nothing is overwritten, lost or given away.
// Run: node tests/ui/rev-data.test.js [test name]
const assert = require('assert'), app = require('./harness.js');
const { seed, events, at, iso, task } = require('./seed.js'), { spring } = require('./life-seed.js');

const tests = {};
const winter = (fn, { docs = {}, ...extra } = {}) => app({ ...structuredClone(seed), ...docs }, fn, { events: structuredClone(events), ...extra });
const inSpring = (fn, { docs = {}, ...extra } = {}) =>
  app({ ...structuredClone(spring.docs), ...docs }, fn, { now: spring.now, events: structuredClone(spring.events), ...extra });
const toast = page => page.locator('#tMsg').innerText();
/* another device changes a document: this window hears of it (now) or not yet */
const elsewhere = (page, id, fields, now = true) => page.evaluate(([i, f, n]) => {
  window.__docs.set(i, { ...window.__docs.get(i), ...f });
  if (n) window.__emit();
}, [id, fields, now]);
/* calendar calls of this tool wait until free() is called */
const hold = (page, tool) => page.evaluate(t => {
  window.__gate = new Promise(r => { window.__free = r; });
  window.T(`{const real=mcp.callTool;mcp.callTool=async(s,t,a,o)=>{if(t===${JSON.stringify(t)})await window.__gate;return real(s,t,a,o)}}`);
}, tool);
const free = page => page.evaluate(() => window.__free());

/* D01: the description of an invitation comes from outside and must stay text */
tests.html = () => winter(async ({ page, T, go }) => {
  await go(500);
  await page.evaluate(() => {
    window.T(`evs.Uni.find(e=>e.id==='ev-1').description='Room 4<br>second <img src="nothing:" onerror="window.__ran=1"><b>line</b>'`);
  });
  await T('openEvDetails("Uni","ev-1")');
  assert.equal(await page.locator('.ddn').innerText(), 'Room 4\nsecond line');
  await T('$("ddlg").close();openEvEdit("Uni","ev-1")');
  assert.equal(await page.inputValue('#eNote'), 'Room 4\nsecond line');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await page.evaluate(() => window.__ran), undefined, 'code from an event was run');
});

/* D02: a form that was open while another device changed the task stores only what was typed here */
tests.form = () => winter(async ({ page, T, go, docs, calls }) => {
  await go(500);
  await elsewhere(page, 'b', { plan: { ...seed.b.plan, calId: 'u' } }); await go(200);
  await T('openForm("b")'); await go(100);
  await elsewhere(page, 'b', { note: 'Room 12', due: '2026-12-24', subs: [{ t: 'Read', d: true }],
    plan: { ...seed.b.plan, calId: 'u', start: '2026-12-22T18:00', end: '2026-12-22T19:00' } });
  await page.evaluate(() => { const e = window.__events.u.find(x => x.id === 'ev-b'); e.start.dateTime = '2026-12-22T18:00:00+01:00'; e.end.dateTime = '2026-12-22T19:00:00+01:00'; });
  await go(100);
  await page.fill('#fTitle', 'Grade the quiz'); await page.click('#fSave'); await go(800);
  let b = (await docs()).b;
  assert.equal(b.title, 'Grade the quiz');
  assert.equal(b.note, 'Room 12'); assert.equal(b.due, '2026-12-24');
  assert.deepEqual(b.subs, [{ t: 'Read', d: true }]);
  assert.equal(b.plan.start, '2026-12-22T18:00', 'the block stays where it was moved');
  assert.equal((await calls('update_event')).at(-1)[1].startTime, '2026-12-22T18:00:00');
  /* what was typed counts, also when it was changed elsewhere, and a block added elsewhere stays linked */
  await T('openForm("a")'); await go(100);
  await elsewhere(page, 'a', { note: 'theirs', plan: { eventId: 'ev-2', calId: 't', start: '2026-12-22T17:00', end: '2026-12-22T18:00' } }); await go(100);
  await page.fill('#fNote', 'mine'); await page.click('#fSave'); await go(500);
  b = (await docs()).a;
  assert.equal(b.note, 'mine'); assert.equal(b.plan?.eventId, 'ev-2');
});

/* D03: while Google is slow, a change made on another device is not written over */
tests.slow = () => winter(async ({ page, T, go, docs }) => {
  await go(500);
  await elsewhere(page, 'b', { plan: { ...seed.b.plan, calId: 'u' } }); await go(200);
  await hold(page, 'get_event');
  await page.evaluate(() => { window.__events.u.find(e => e.id === 'ev-b').description = 'Scheduled from ToDo'; });
  await T('toggle("b")'); await go(200);
  assert.equal((await docs()).b.done, true);
  await elsewhere(page, 'b', { note: 'Points in the list', title: 'Grade quiz 3' }); await go(100);
  await free(page); await go(800);
  let b = (await docs()).b;
  assert.ok(!b.plan && b.lastPlan, 'the block was released');
  assert.equal(b.note, 'Points in the list'); assert.equal(b.title, 'Grade quiz 3');
  /* scheduling, and its Undo */
  await hold(page, 'create_event');
  await T('plBook(items.get("a"),new Date(2026,11,23,14),new Date(2026,11,23,15)).then(b=>{window.__booked=b})'); await go(200);
  await elsewhere(page, 'a', { note: 'new note' }); await go(100);
  await free(page); await go(500);
  b = (await docs()).a;
  assert.ok(b.plan?.eventId); assert.equal(b.note, 'new note');
  await elsewhere(page, 'a', { effort: 45 }); await go(100);
  await T('plUndo(window.__booked,[])'); await go(500);
  b = (await docs()).a;
  assert.ok(!b.plan); assert.equal(b.note, 'new note'); assert.equal(b.effort, 45);
});

(async () => {
  const only = process.argv[2];
  for (const [name, fn] of Object.entries(tests)) {
    if (only && name !== only) continue;
    await fn();
    console.log('ok ' + name);
  }
})().catch(app.die);
