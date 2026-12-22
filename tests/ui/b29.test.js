// B29: a missing calendar is never replaced by the main one, and every read follows all result pages.
const assert = require('assert'), app = require('./harness.js'), { task, iso, event } = require('./seed.js');
const { aiAdd, todo } = require('./util.js');

const NOT_FOUND = /Calendar “Uni” not found in Google\. No block was created\./;
const calendars = [{ id: 't', summary: 'Tutoring' }, { id: 'p', summary: 'Privat' }];
const seed = { a: task('Task one', 'Uni', '2026-12-30') };
const created = page => page.evaluate(() => window.__calls.filter(c => c[0] === 'create_event').length);
const many = (cal, n) => [...Array(n).keys()].map(i =>
  event(cal + i, 'Item ' + i, 22 + (i % 3), 8 + (i % 10), 9 + (i % 10)));

(async () => {
  await app(seed, async ({ page, T, go, calls }) => {
    const msg = () => page.locator('#tMsg').innerText();
    const ids = await page.evaluate(() => window.__watched.map(a => a.calendarId));
    assert.ok(ids.length && ids.every(id => id === 't' || id === 'p'), 'only existing calendars are read: ' + ids);
    // schedule
    await T("openPlan('a')"); await go(2000);
    await page.click('#plNext .sug >> nth=0'); await page.click('#pOk'); await go(1000);
    assert.match(await page.locator('#pBody').innerText(), NOT_FOUND);
    await page.click('#pCancel');
    // quick add
    await T("qa={day:'2026-12-28',startMin:540,dur:60,cat:'Uni',kind:'task',el:document.createElement('div')};" +
      "qa.el.innerHTML='<input class=qat value=Quick>';saveQA()");
    await go(1500);
    assert.match(await msg(), NOT_FOUND);
    // Add with AI, block
    await aiAdd(page, T, go, [todo('From AI', { block: ['2026-12-28T09:00', '2026-12-28T10:00'] })]);
    await page.click('#aiSave'); await go(1500);
    assert.match(await page.locator('#aiOut').innerText(), NOT_FOUND);
    await page.click('#aiX');
    // bulk scheduling
    await T("dkPick.add('a');dkBulk('sched')"); await go(2000);
    assert.match(await msg(), NOT_FOUND);
    assert.equal(await created(page), 0, 'nothing was created anywhere');
    // Privat still works and goes to the main calendar
    await T("qa={day:'2026-12-28',startMin:540,dur:60,cat:'Privat',kind:'task',el:document.createElement('div')};" +
      "qa.el.innerHTML='<input class=qat value=Mine>';saveQA()");
    await go(1500);
    assert.equal((await calls('create_event'))[0][1].calendarId, 'p');
  }, { calendars });

  // more events than fit in one page
  await app({}, async ({ page, T, go }) => {
    assert.equal(await T('evs.Uni.length'), 600, 'calendar view');
    assert.equal(await T('tevs.Uni.length'), 200, 'today');
    await page.evaluate(() => { window.T('busyBetween(new Date(2026,11,21),new Date(2026,11,29))')
      .then(r => { window.__busy = r.length; }); });
    await go(2000);
    assert.equal(await page.evaluate(() => window.__busy), 600, 'slot search');
    await page.evaluate(() => { window.T('ctxEvents().then(()=>ctxRaw.length)'); });
    await go(6000);
    assert.equal(await T('ctxRaw.length'), 600, 'context for Add with AI');
    assert.ok(await page.evaluate(() => window.__calls.some(c => c[1]?.pageToken)));
  }, { events: { u: many('u', 600), t: [], p: [] } });
})().catch(app.die);
