// F5: the slot planner reaches further, shows fixed and flexible appointments, and saves with one Undo.
const assert = require('assert'), app = require('./harness.js'), { task, event } = require('./seed.js');

const pad = n => String(n).padStart(2, '0');
const local = (day, h, m = 0) => `2026-12-${pad(day)}T${pad(h)}:${pad(m)}`;
/* a day some days after 22.12.2026 as "yyyy-mm-dd", and a timed event on it */
const day = n => new Date(Date.UTC(2026, 11, 22 + n)).toISOString().slice(0, 10);
const on = (id, n, h1, h2, summary = id, extra = {}) => ({ id, summary,
  start: { dateTime: day(n) + `T${pad(h1)}:00:00+01:00` }, end: { dateTime: day(n) + `T${pad(h2)}:00:00+01:00` },
  ...extra });
const block = (title, d, h1, h2, due, eventId, extra = {}) => task(title, 'Uni', due,
  { effort: (h2 - h1) * 60, plan: { start: local(d, h1), end: local(d, h2), calId: 'u', eventId }, ...extra });

const seed = {
  a: task('Grade assignments', 'Uni', '2027-01-07', { time: '17:00', effort: 90 }),
  w: block('Write report', 22, 15, 17, '2026-12-27', 'f1', { note: 'First draft\nsecond line' }),
  r: block('Read paper', 23, 13, 15, '2026-12-29', 'f2'),
  t: block('Tight one', 24, 10, 12, '2026-12-24', 'f3'),
  s: block('Started already', 22, 8, 10, '2026-12-30', 'f0')
};
const events = () => ({
  u: [event('f0', 'Started already', 22, 8, 10), event('f1', 'Write report', 22, 15, 17),
    event('f2', 'Read paper', 23, 13, 15), event('f3', 'Tight one', 24, 10, 12), event('x1', 'Lecture', 23, 9, 11)],
  t: [], p: [event('x2', 'Sport', 22, 18, 19),
    on('full', 2, 8, 10, 'Before'), on('full2', 2, 12, 21, 'After')]
});
const NOW = { now: '2026-12-22T09:00:00+01:00' };
const run = (fn, opts = {}) => app(seed, async ctx => {
  await ctx.page.emulateMedia({ reducedMotion: 'reduce' });
  await fn(helpers(ctx));
}, { events: events(), ...NOW, ...opts });

function helpers(ctx) {
  const { page, T, go } = ctx;
  const h = {
    ...ctx,
    open: async (id = 'a') => { await T(`openPlan('${id}')`); await go(2000); },
    days: () => page.$$eval('#plList [data-day]', l => l.map(x => x.dataset.day)),
    box: () => page.$eval('#pdlg', d => { const r = d.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }),
    top: () => page.$eval('#plList', l => l.scrollTop),
    msg: () => page.locator('#plTimes .tfMsg').innerText(),
    ok: () => page.locator('#pOk').innerText(),
    value: k => page.inputValue('#pl' + k),
    async type(k, text) {
      await page.fill('#pl' + k, text); await page.press('#pl' + k, 'Tab'); await go(200);
    },
    at: id => page.$eval(`#plList [data-ev="${id}"]`, e => e.closest('[data-day]').dataset.day + ' '
      + e.getAttribute('aria-label').split(', ')[1]),
    reads: () => page.evaluate(() => window.__calls.filter(c => c[0] === 'list_events').length),
    writes: () => page.evaluate(() => window.__calls.filter(c => /create|update|delete/.test(c[0]))),
    times: () => page.evaluate(() => Object.fromEntries(Object.values(window.__events).flat()
      .map(e => [e.id, e.start.dateTime && [Date.parse(e.start.dateTime), Date.parse(e.end.dateTime)]])))
  };
  return h;
}

/* opening shows one month; More adds the next steps without moving the list or the window */
async function ranges() {
  await run(async h => {
    const { page, go } = h;
    await h.open();
    let days = await h.days();
    assert.equal(days[0], '2026-12-22');
    assert.equal(days.at(-1), '2027-01-21', 'one month');
    assert.match(await page.locator('.plMore').innerText(), /Show 1 more month, until Mon 22\.02\.2027/);
    assert.equal(await h.value('Start'), '', 'nothing is chosen for you');
    assert.equal(await h.value('Dur'), '1:30', 'the estimate is suggested');
    assert.equal(await page.locator('#pOk').isDisabled(), true);
    const size = await h.box();
    await page.$eval('#plList', l => { l.scrollTop = l.scrollHeight; });
    let top = await h.top();
    await page.click('.plMore'); await go(1000);
    assert.equal(await h.top(), top, 'More keeps the scroll position');
    assert.equal((await h.days()).at(-1), '2027-02-21', 'two months');
    assert.match(await page.locator('.plMore').innerText(), /Show 3 more months, until Sat 22\.05\.2027/);
    // the third step is not loaded yet: loading rows, and no free time on a day that is not there
    await page.$eval('#plList', l => { l.scrollTop = l.scrollHeight; });
    top = await h.top();
    await page.focus('.plMore'); await page.keyboard.press('Enter');
    assert.equal(await page.locator('#plList .plLoad').count(), 1, 'loading rows');
    assert.match(await page.locator('#plList .plLoad').innerText(), /Loading/);
    assert.equal((await h.days()).at(-1), '2027-02-21');
    await go(2000);
    assert.equal(await h.top(), top);
    assert.equal(await page.locator('#plList .plLoad').count(), 0);
    assert.equal((await h.days()).at(-1), '2027-05-21', 'five months');
    await page.click('.plMore'); await go(3000);
    assert.equal((await h.days()).at(-1), '2027-12-21', '12 months');
    assert.equal(await page.locator('.plMore').count(), 0);
    assert.match(await page.locator('.plEnd').innerText(), /type the date/);
    assert.deepEqual(await h.box(), size, 'the window never changes size');
  });
}

/* a typed date four months ahead is loaded and scrolled to; over 250 events are all read */
async function typedDate() {
  // without an offset: local time, also in summer
  const many = [...Array(300).keys()].map(i => {
    const d = day(100 + Math.floor(i / 10)), h = 8 + (i % 10);
    return { id: 'm' + i, summary: 'm' + i,
      start: { dateTime: `${d}T${pad(h)}:00:00` }, end: { dateTime: `${d}T${pad(h + 1)}:00:00` } };
  });
  const all = events(); all.u.push(...many);
  await run(async h => {
    const { page, go } = h;
    await h.open();
    const size = await h.box();
    await h.type('Date', '30.4.'); await go(3000);
    const row = page.locator('#plList [data-day="2027-04-30"]');
    assert.equal(await row.count(), 1);
    const seen = await row.evaluate(r => { const a = r.getBoundingClientRect(),
      b = r.closest('#plList').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; });
    assert.ok(seen, 'scrolled into view');
    // 30 days of 10 events from 01.04.2027: more than one page of 250
    assert.equal(await page.locator('#plList [data-ev^="m"]').count(), 300);
    const last = page.locator('#plList [data-day="2027-04-30"]');
    assert.equal(await last.locator('.plF').innerText(), '18:15', 'the last events are respected');
    await h.type('Start', '9');
    assert.match(await h.msg(), /Ends after the deadline/);
    assert.deepEqual(await h.box(), size);
    // beyond a year it is loaded as well
    await h.type('Date', '1.3.2028'); await go(8000);
    assert.equal(await page.locator('#plList [data-day="2028-03-01"]').count(), 1);
  }, { events: all });
}

/* clicks and typing never ask Google, and no suggestion lies on a day that is not loaded */
async function requests() {
  await run(async h => {
    const { page, go } = h;
    await h.open();
    const before = await h.reads();
    for (const i of [0, 1, 2]) await page.click(`#plNext .sug >> nth=${i}`);
    await h.type('Start', '14'); await page.click('#plTimes [data-tfl="60"]');
    await page.click('#plList [data-day="2026-12-28"] .plBar', { position: { x: 100, y: 10 } }); await go(1000);
    assert.equal(await h.reads(), before, 'no request for a click');
    const loaded = Date.parse('2027-02-22');
    for (const t of await page.$$eval('[data-plpick]', l => l.map(x => +x.dataset.plpick))) assert.ok(t < loaded);
  });
}

/* the new block on flexible ones: they move on screen only, fixed ones and started ones never */
async function moving() {
  await run(async h => {
    const { page, go } = h;
    await h.open();
    assert.equal(await page.locator('#plList .plB.fx').count(), 3);
    for (const id of ['f0', 'x1', 'x2']) {
      assert.equal(await page.$eval(`[data-ev="${id}"]`, e => e.classList.contains('fx')), false, id + ' is fixed');
    }
    await h.type('Start', '1500');
    assert.equal(await h.at('f1'), '2026-12-23 15:15 to 17:15', 'next free time, same day after the old one first');
    assert.match(await h.msg(), /“Write report” moves to Wed 23\.12\. 15:15\./);
    assert.equal(await h.ok(), 'Add and move 1');
    assert.equal((await h.writes()).length, 0, 'only on screen');
    // away again: it goes back
    await h.type('Start', '12');
    assert.equal(await h.at('f1'), '2026-12-22 15:00 to 17:00');
    assert.equal(await h.ok(), 'Add to calendar');
    // a block that has started stays; the overlap with it is named
    await h.type('Start', '9');
    assert.equal(await h.at('f0'), '2026-12-22 08:00 to 10:00');
    // a fixed one too
    await h.type('Start', '18');
    assert.match(await h.msg(), /Overlaps with the fixed appointment “Sport”/);
    assert.equal(await h.at('x2'), '2026-12-22 18:00 to 19:00');
    // close to the deadline the due day is named
    await h.type('Date', '22.12.'); await h.type('Start', '1500');
    await go(100);
    const near = await page.evaluate(() => window.T("plMoveText({block:pl.byId.get('f1'),at:+new Date(2026,11,24,8)})"));
    assert.equal(near, '“Write report” moves to Thu 24.12. 08:00 (due Sun 27.12.)');
  });
}

/* no free time before its deadline: the block stays, the line is red and names the due day */
async function stuck() {
  const tight = { ...seed, t: block('Tight one', 22, 12, 14, '2026-12-22', 'f3', { time: '14:00' }) };
  const all = events();
  all.u.find(e => e.id === 'f3').start.dateTime = day(0) + 'T12:00:00+01:00';
  all.u.find(e => e.id === 'f3').end.dateTime = day(0) + 'T14:00:00+01:00';
  await app(tight, async ctx => {
    const h = helpers(ctx);
    await h.open();
    await h.type('Start', '11');
    assert.match(await h.msg(), /“Tight one” stays: no free time before its deadline, Tue 22\.12\./);
    assert.equal(await h.page.locator('#plTimes .tfMsg.tfWarn').count(), 1);
    assert.equal(await h.at('f3'), '2026-12-22 12:00 to 14:00');
    assert.equal(await h.ok(), 'Add to calendar');
  }, { events: all, ...NOW });
}

/* drag with the mouse: the new block, its edge, and a flexible one that then keeps its place */
async function dragging() {
  await run(async h => {
    const { page, go } = h;
    await h.open();
    await h.type('Start', '12');
    const drag = async (sel, dx, dy, edge) => {
      const b = await page.locator(sel).boundingBox(), x = edge ? b.x + b.width - 3 : b.x + 6, y = b.y + b.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 8 }); await page.mouse.up(); await go(300);
    };
    const hour = (await page.locator('#plList .plBar >> nth=0').boundingBox()).width / 14;
    await drag('#plList .plSel', hour, 0);
    assert.equal(await h.value('Start'), '13:00');
    await drag('#plList .plSel', hour / 2, 0, true);
    assert.equal(await h.value('Dur'), '2:00');
    await drag('[data-ev="f2"]', hour * 4, 0);
    assert.equal(await h.at('f2'), '2026-12-23 17:00 to 19:00');
    assert.equal(await h.ok(), 'Add and move 1');
    await h.type('Start', '830');
    assert.equal(await h.at('f2'), '2026-12-23 17:00 to 19:00', 'a time chosen by hand is kept');
    assert.equal((await h.writes()).length, 0);
  });
}

/* keyboard: day rows, blocks, descriptions, arrow keys */
async function keyboard() {
  await run(async h => {
    const { page, go } = h;
    await h.open();
    await page.focus('#plList [data-day="2026-12-28"] .plF button'); await page.keyboard.press('Enter'); await go(200);
    assert.deepEqual([await h.value('Date'), await h.value('Start')], ['28.12.2026', '08:00']);
    await page.focus('#plList .plSel'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await h.value('Start'), '08:20');
    await page.keyboard.press('ArrowDown');
    assert.equal(await h.value('Date'), '29.12.2026');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'plSel', 'the block keeps the focus');
    await page.focus('[data-ev="f1"]');
    assert.match(await page.locator('#plInfo').innerText(),
      /Write report · Tue 22\.12\. 15:00–17:00 · flexible, due Sun 27\.12\.\s+First draft/);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowLeft'); await go(200);
    assert.equal(await h.at('f1'), '2026-12-23 14:45 to 16:45');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.ev), 'f1');
    await page.focus('[data-ev="x1"]');
    assert.match(await page.locator('#plInfo').innerText(), /Lecture · Wed 23\.12\. 09:00–11:00 · fixed\s+No desc/);
    await page.keyboard.press('ArrowDown');
    assert.equal(await h.at('x1'), '2026-12-23 09:00 to 11:00', 'fixed appointments do not move');
    assert.equal((await h.writes()).length, 0);
  });
}

/* saving moves the flexible blocks in Google; one Undo restores everything */
async function saving() {
  await run(async h => {
    const { page, go, docs } = h;
    await h.open();
    const times = await h.times(), before = await docs();
    await h.type('Start', '1500');
    await page.click('#pOk'); await go(2000);
    assert.equal(await page.locator('#pdlg').evaluate(d => d.open), false);
    assert.equal(await page.locator('#cxdlg').evaluate(d => d.open), false, 'no "Make room?" afterwards');
    let d = await docs();
    assert.equal(d.a.plan.start, local(22, 15));
    assert.equal(d.w.plan.start, local(23, 15, 15), 'the moved task follows');
    assert.match(await page.locator('#tMsg').innerText(), /Scheduled: Grade assignments.*moved “Write report” to Wed/);
    await page.click('#tUndo'); await go(2000);
    d = await docs();
    assert.deepEqual(await h.times(), times, 'Google times are back, the new block is gone');
    assert.equal(d.a.plan, undefined);
    assert.deepEqual(d.w.plan, before.w.plan);
  });
  // one update fails: it is named, the rest is saved
  await run(async h => {
    const { page, go, docs } = h;
    await h.open();
    await h.type('Start', '1500');
    await page.evaluate(() => { window.__calFail = tool => tool === 'update_event'; });
    await page.click('#pOk'); await go(2000);
    assert.match(await page.locator('#tMsg').innerText(), /Could not move “Write report”, it stays where it was/);
    const d = await docs();
    assert.equal(d.a.plan.start, local(22, 15));
    assert.equal(d.w.plan.start, local(22, 15));
  });
}

/* the hook for "Change": the caller stores the choice, nothing goes to Google */
async function hook() {
  await run(async h => {
    const { page, T, go } = h;
    await T("openPlanner({task:'w',minutes:45,after:new Date(2026,11,23,0,0),title:'Rest of “Write report”'," +
      "onSave:async x=>{if(window.__no)throw new Error('Not saved: no room');window.__got=[+x.start,+x.end]}})");
    await go(2000);
    assert.equal(await page.locator('#pTitle').innerText(), 'Rest of “Write report”');
    assert.deepEqual([await h.value('Date'), await h.value('Start'), await h.value('Dur')],
      ['23.12.2026', '08:00', '0:45'], 'the first free time after the given one');
    assert.equal(await page.locator('#plList .plB.fx').count(), 0, 'nothing moves for a planner-only block');
    assert.equal(await h.ok(), 'Save');
    await page.evaluate(() => { window.__no = true; });
    await page.click('#pOk'); await go(500);
    assert.match(await page.locator('#plErr').innerText(), /Not saved: no room/);
    await page.evaluate(() => { window.__no = false; });
    await page.click('#pOk'); await go(500);
    assert.equal(await page.locator('#pdlg').evaluate(d => d.open), false);
    assert.deepEqual(await page.evaluate(() => window.__got),
      [Date.parse(local(23, 8) + ':00+01:00'), Date.parse(local(23, 8, 45) + ':00+01:00')]);
    assert.equal((await h.writes()).length, 0);
  });
}

/* "Schedule parts": the same range steps, fixed and flexible marking and loading rows */
async function partsDialog() {
  const split = { ...seed, p: task('Big one', 'Uni', '2027-01-20', { effort: 120, subs: [
    { t: 'One', d: false }, { t: 'Two', d: false }] }) };
  await app(split, async ({ page, T, go, docs }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await T("openParts('p')"); await go(3000);
    const days = () => page.$$eval('#spPlan [data-ppday]', l => l.map(x => x.dataset.ppday));
    const box = () => page.$eval('#spdlg', d => { const r = d.getBoundingClientRect(); return [r.y, r.height]; });
    const top = () => page.$eval('#spPlan .ppdays', l => l.scrollTop);
    assert.equal((await days()).at(-1), '2027-01-21', 'one month');
    assert.match(await page.locator('#spPlan [data-ppday="2026-12-22"] .bz.fx').getAttribute('title'),
      /Write report.*flexible/);
    assert.match(await page.locator('#spPlan [data-ppday="2026-12-23"] .bz:not(.fx)').getAttribute('title'),
      /Lecture.*fixed/);
    const size = await box();
    await page.$eval('#spPlan .ppdays', l => { l.scrollTop = l.scrollHeight; });
    const at = await top();
    await page.click('#spPlan .plMore'); await go(2000);
    assert.equal((await days()).at(-1), '2027-02-21');
    assert.equal(await top(), at, 'More keeps the scroll position');
    await page.$eval('#spPlan .ppdays', l => { l.scrollTop = l.scrollHeight; });
    await page.click('#spPlan .plMore');
    assert.equal(await page.locator('#spPlan .plLoad').count(), 1, 'loading rows');
    assert.equal((await days()).at(-1), '2027-02-21', 'no empty-looking days');
    await go(3000);
    assert.equal((await days()).at(-1), '2027-05-21');
    assert.deepEqual(await box(), size, 'the window never changes size');
    // a part placed three months ahead
    await page.locator('#spPlan [data-pbi="0"]').first().click(); await go(200);
    await page.locator('#spPlan [data-ppday="2027-03-15"]').click({ position: { x: 100, y: 10 } }); await go(500);
    assert.match(await page.locator('#spBody .pli >> nth=0').innerText(), /Mon 15\.3\./);
    await page.click('#spOk'); await go(3000);
    const made = Object.values(await docs()).find(d => d.title === 'Big one – One');
    assert.match(made.plan.start, /^2027-03-15T/);
  }, { events: events(), ...NOW });
}

(async () => {
  for (const part of [ranges, typedDate, requests, moving, stuck, dragging, keyboard, saving, hook, partsDialog]) {
    try { await part(); }
    catch (e) { console.error('in ' + part.name); throw e; }
  }
})().catch(app.die);
