// F6: one Date · Start · Duration · End row everywhere, by keyboard alone, and nothing moves while typing.
const assert = require('assert'), app = require('./harness.js'), { task, entry, event, iso } = require('./seed.js');
const { todo, aiAdd } = require('./util.js');

const seed = {
  a: task('Task one', 'Uni', '2026-12-30', { effort: 90, time: '17:00' }),
  n: task('No estimate', 'Uni', '', { effort: 0 }),
  b: task('Linked', 'Uni', '2026-12-30', { effort: 90, time: '17:00',
    plan: { start: iso(24, 9), end: iso(24, 10), calId: 'u', eventId: 'ev-b' } }),
  _tl_1: entry(22, 9, 0, 10, 0, 'a', 'Task one')
};
const events = () => ({ u: [event('ev-b', 'Linked', 24, 9, 10), event('ev-x', 'Lesson', 25, 10, 12),
  { id: 'ev-long', summary: 'Trip', start: { dateTime: iso(25, 9) }, end: { dateTime: iso(27, 9) } },
  { id: 'ev-day', summary: 'Holiday', start: { date: '2026-12-23' }, end: { date: '2026-12-24' } }], t: [], p: [] });

/* everything about one row, driven by the keyboard */
function driver({ page, go }, host, ids) {
  const sel = k => ids[k];
  const d = {
    host: page.locator(host),
    async type(k, text) {
      await page.focus(sel(k));
      await page.keyboard.press('Control+a');
      if (text) await page.keyboard.type(text); else await page.keyboard.press('Delete');
      await page.keyboard.press('Tab');
      await go(100);
    },
    async clear() { for (const k of ['e', 'd', 's', 'date']) await d.type(k, ''); },
    async press(name) {
      await d.host.getByRole('button', { name, exact: true }).focus();
      await page.keyboard.press('Enter');
      await go(100);
    },
    val: k => page.inputValue(sel(k)),
    all: async () => [await d.val('s'), await d.val('d'), await d.val('e')],
    italic: () => Promise.all(['s', 'd', 'e'].map(k =>
      page.$eval(sel(k), i => getComputedStyle(i).fontStyle === 'italic'))),
    msg: () => d.host.locator('.tfMsg').innerText(),
    fixes: () => d.host.locator('.tfMsg button').allInnerTexts(),
    /* where everything is, seen from the top of the row; `after` is something below the row */
    places: after => page.evaluate(([h, a]) => {
      const root = document.querySelector(h), base = root.getBoundingClientRect();
      const els = [...root.querySelectorAll('input[data-tri], .tfBtns, .tfMsg'), document.querySelector(a)];
      return els.map(e => { const r = e.getBoundingClientRect();
        return [Math.round(r.left - base.left), Math.round(r.top - base.top), Math.round(r.width),
          Math.round(r.height)]; });
    }, [host, after])
  };
  return d;
}

/* the F6 table. est: the place has an estimate of 1:30; due: it has a deadline at 17:00 */
async function table(d, { est, due, after, name }) {
  await d.clear();
  const start = await d.places(after);
  const still = async step => assert.deepEqual(await d.places(after), start,
    name + ': moved at ' + step + JSON.stringify([await d.places(after), start]));
  await d.type('s', '930'); await still('start 930');
  if (est) {
    assert.deepEqual(await d.all(), ['09:30', '1:30', '11:00'], name);
    assert.deepEqual(await d.italic(), [false, true, true], name);
  } else assert.deepEqual(await d.all(), ['09:30', '', ''], name);
  await d.type('e', '12'); await still('end 12');
  assert.deepEqual(await d.all(), ['09:30', '2:30', '12:00'], name);
  await d.press('Length 1:00'); await still('length button');
  assert.deepEqual(await d.all(), ['09:30', '1:00', '10:30'], name);
  assert.deepEqual(await d.italic(), [false, false, true], name);

  if (due) {
    await d.clear();
    await d.press('End at deadline'); await still('end at deadline');
    assert.deepEqual(await d.all(), [est ? '15:30' : '', est ? '1:30' : '', '17:00'], name);
    if (est) assert.deepEqual(await d.italic(), [true, true, false], name);
  }

  for (const [button, want] of [['Make it 3:30 long', ['09:30', '3:30', '13:00']],
    ['Start 12:00', ['12:00', '1:00', '13:00']], ['End 10:30', ['09:30', '1:00', '10:30']]]) {
    await d.clear();
    await d.type('s', '9:30'); await d.type('d', '1,0'); await d.type('e', '1300'); await still('three typed');
    assert.deepEqual(await d.all(), ['09:30', '1:00', '13:00'], name + ': nothing is changed');
    assert.deepEqual(await d.fixes(), ['Make it 3:30 long', 'Start 12:00', 'End 10:30'], name);
    await d.press(button); await still(button);
    assert.deepEqual(await d.all(), want, name + ': ' + button);
    assert.deepEqual(await d.fixes(), []);
  }
}

/* without an estimate a start alone suggests nothing */
async function noEstimate(d, name) {
  await d.clear();
  await d.type('s', '14:00');
  assert.deepEqual(await d.all(), ['14:00', '', ''], name);
}

/* a log records what happened: the estimate is a length button, never a suggested value */
async function estimateButtonOnly(d, name) {
  assert.deepEqual(await d.all(), ['', '', ''], name + ': nothing is assumed');
  assert.deepEqual(await d.host.locator('.tfBtns button.est').allInnerTexts(), ['1:30'], name);
  await d.type('s', '9');
  assert.deepEqual(await d.all(), ['09:00', '', ''], name + ': start only');
  await d.press('Length 1:30');
  assert.deepEqual(await d.all(), ['09:00', '1:30', '10:30'], name + ': one click');
}

const ids = (date, s, d, e) => ({ date, s, d, e });
const FORM = ids('#fbDate', '#fbTime', '#fbDur', '#fbEnd'), EV = ids('#eDate', '#eStart', '#eDur', '#eEnd');
const LOG = ids('#lDate', '#lStart', '#lDur', '#lEnd');
const card = (i, list) => ids(...list.map(k => `#aiOut [data-i="${i}"][data-e="${k}"]`));
/* without the opening animation of the dialogs, which would blur the positions */
const run = fn => app(seed, async ctx => { await ctx.page.emulateMedia({ reducedMotion: 'reduce' }); await fn(ctx); },
  { events: events() });
const openTask = async ({ page, T, go }, id) => {
  await T(id ? `openForm('${id}')` : 'openForm()'); await go();
  if (!id) await page.fill('#fTitle', 'New one');
  await page.focus('#fKind [data-tk="event"]'); await page.keyboard.press('Space'); await go();
};

(async () => {
  // task form: new task, estimate from the effort list, deadline from the fields above
  await run(async ctx => {
    const { page, go, calls, docs } = ctx;
    await openTask(ctx);
    const d = driver(ctx, '#fBlockRow', FORM);
    assert.deepEqual([await d.val('date'), ...await d.all()], ['', '', '', ''], 'a new form starts empty');
    await page.fill('#fDue', '2026-12-30'); await page.fill('#fTime', '17:00');
    await page.selectOption('#fEff', '90'); await go();
    assert.deepEqual(await d.all(), ['', '1:30', ''], 'the estimate is suggested');
    await table(d, { est: true, due: true, after: '#fBlockNote', name: 'task form' });
    await page.selectOption('#fEff', '0'); await go();
    await noEstimate(d, 'task form');

    // the suggested day, the arrows, the clear button, the long night
    await d.clear(); await d.type('s', '9');
    assert.equal(await d.val('date'), '23.12.2026', 'tomorrow, 9:00 has passed');
    await d.type('s', '15'); assert.equal(await d.val('date'), '22.12.2026', 'today');
    await page.focus('#fbTime'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Shift+ArrowUp');
    assert.equal(await d.val('s'), '15:20');
    await page.keyboard.press('ArrowDown'); assert.equal(await d.val('s'), '15:05');
    await page.focus('#fbDate'); await page.keyboard.press('ArrowUp');
    assert.equal(await d.val('date'), '23.12.2026');
    await d.type('date', '7.1.'); assert.equal(await d.val('date'), '07.01.2027');
    await d.type('s', '2300'); await d.type('e', '2200');
    assert.equal(await d.val('d'), '23:00');
    assert.match(await d.msg(), /Ends the next day \(23:00 long\)/);
    await d.host.getByRole('button', { name: 'Clear end' }).click();
    assert.equal(await d.val('e'), '', 'cleared');
    // unreadable text stays as typed and blocks saving
    await d.type('s', '9x'); assert.equal(await d.val('s'), '9x');
    assert.match(await d.msg(), /Please type a start/);
    await page.focus('#fSave'); await page.keyboard.press('Enter'); await go(1000);
    assert.equal(await page.locator('#dlg').evaluate(x => x.open), true);
    assert.equal((await calls('create_event')).length, 0);
    // a mismatch blocks saving; the suggestion is accepted by saving
    await d.clear(); await d.type('s', '9'); await d.type('d', '60'); await d.type('e', '13');
    await page.focus('#fSave'); await page.keyboard.press('Enter'); await go(1000);
    assert.match(await page.locator('#dlg .dlgErr').innerText(), /doesn't match/);
    assert.equal((await calls('create_event')).length, 0);
    await d.clear(); await page.selectOption('#fEff', '90'); await d.type('s', '930');
    await page.focus('#fSave'); await page.keyboard.press('Enter'); await go(1500);
    const [[, made]] = await calls('create_event');
    assert.equal(Date.parse(made.startTime), Date.parse(iso(23, 9, 30)));
    assert.equal(Date.parse(made.endTime), Date.parse(iso(23, 11, 0)));
    assert.equal(Object.values(await docs()).find(x => x.title === 'New one').effort, 90);
  });

  // keyboard order: the × and calendar buttons are skipped
  await run(async ctx => {
    const { page } = ctx;
    await openTask(ctx);
    await page.focus('#fbDate');
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => document.activeElement.id || document.activeElement.ariaLabel));
    }
    assert.deepEqual(seen, ['fbTime', 'fbDur', 'fbEnd', 'Length 0:30', 'Length 0:45']);
    // a click right after typing is not lost
    await page.fill('#fbTime', '09:00');
    await page.fill('#fbEnd', ''); await page.focus('#fbEnd'); await page.keyboard.type('12');
    await page.click('#fBlockRow [data-tfl="120"]');
    assert.deepEqual([await page.inputValue('#fbDur'), await page.inputValue('#fbEnd')], ['2:00', '11:00']);
  });

  // event form: the linked task gives estimate and deadline
  await run(async ctx => {
    const { page, T, go, calls } = ctx;
    await T("openEvEdit('Uni','ev-b')"); await go();
    const d = driver(ctx, '#eTimes', EV);
    assert.deepEqual([await d.val('date'), ...await d.all()], ['24.12.2026', '09:00', '1:00', '10:00']);
    await table(d, { est: true, due: true, after: '#eLoc', name: 'event form' });
    await d.clear(); await d.type('date', '24.12.'); await d.type('s', '9');
    await d.type('d', '1'); await d.type('e', '11');
    await page.focus('#eSave'); await page.keyboard.press('Enter'); await go(1000);
    assert.match(await page.locator('#eErr').innerText(), /doesn't match/);
    assert.equal((await calls('update_event')).length, 0);
    await d.press('End 10:00');
    await d.type('s', '1030');
    assert.match(await d.msg(), /This time is free|Overlaps/);
    await page.focus('#eSave'); await page.keyboard.press('Enter'); await go(1500);
    const [[, args]] = await calls('update_event');
    assert.equal(Date.parse(args.startTime), Date.parse(iso(24, 10, 30)));

    // an unlinked event has no estimate; an overlap is named
    await T("openEvEdit('Uni','ev-x')"); await go();
    await noEstimate(driver(ctx, '#eTimes', EV), 'event form');
    await d.type('e', '15');
    await d.type('date', '24.12.'); await d.type('s', '1045'); await go(500);
    assert.match(await d.msg(), /Overlaps with “Linked”/);
    // renaming a long event leaves its times alone
    await T("$('edlg').close();openEvEdit('Uni','ev-long')"); await go();
    await page.fill('#eTitle', 'Trip again');
    await page.focus('#eSave'); await page.keyboard.press('Enter'); await go(1000);
    const last = (await calls('update_event')).pop()[1];
    assert.equal(last.summary, 'Trip again');
    assert.equal(last.startTime, undefined);
    // all-day: only the date can be changed
    await T("openEvEdit('Uni','ev-day')"); await go();
    assert.equal(await page.isDisabled('#eStart'), true);
    assert.match(await d.msg(), /All-day/);
  });

  // Log dialog: estimate of the chosen task, day looked for backwards
  await run(async ctx => {
    const { page, T, go, docs } = ctx;
    await T("openLog('a',null,{})"); await go();
    const d = driver(ctx, '#lTimes', LOG);
    await estimateButtonOnly(d, 'log dialog');
    await table(d, { est: false, due: false, after: '#lNote', name: 'log dialog' });
    await page.selectOption('#lTaskSel', 'n'); await go();
    await noEstimate(d, 'log dialog');
    await d.clear(); await d.type('s', '9'); assert.equal(await d.val('date'), '22.12.2026');
    await d.type('s', '1800'); assert.equal(await d.val('date'), '21.12.2026', 'yesterday');
    await d.type('date', '23.12.'); assert.equal(await d.val('date'), '23.12.2025', 'the last 23.12.');
    await d.press('Today'); assert.equal(await d.val('date'), '22.12.2026');
    await d.press('Yesterday'); assert.equal(await d.val('date'), '21.12.2026');
    await d.type('s', '9'); await d.type('d', '1'); await d.type('e', '13');
    await page.focus('#lSave'); await page.keyboard.press('Enter'); await go();
    assert.match(await page.locator('#lWarn').innerText(), /doesn't match/);
    await d.press('End 10:00');
    await page.focus('#lMore'); await page.keyboard.press('Enter'); await go(500);
    const made = Object.entries(await docs()).filter(([k]) => k.startsWith('_tl_') && k !== '_tl_1');
    assert.equal(made.length, 1);
    assert.equal(made[0][1].startMs, Date.parse(iso(21, 9)));
    assert.deepEqual([await d.val('date'), ...await d.all()], ['21.12.2026', '10:00', '', ''], 'add next');
  });

  // Add with AI: task block, event, time log
  await run(async ctx => {
    const { page, T, go, calls, docs } = ctx;
    const meet = { kind: 'event', title: 'Meet', cat: 'Uni', allDay: false, start: '2026-12-28T13:00',
      end: '2026-12-28T14:00', location: '' };
    const log = { kind: 'log', ref: 'a', title: 'Task one', date: '2026-12-22', ls: { s: '', d: '', e: '' },
      activity: '', note: '' };
    const block = todo('Card', { effort: 90, time: '17:00', block: ['2026-12-28T09:00', '2026-12-28T10:00'] });
    await aiAdd(page, T, go, [block, meet, log, { ...log, ref: 'n', title: 'No estimate' }]);
    const at = i => `#aiOut [data-tf][data-i="${i}"]`, up = i => `#aiOut .pv:has([data-tf][data-i="${i}"]) .rf, ` +
      `#aiOut .pv:has([data-tf][data-i="${i}"]) [data-e="lNote"]`;
    const b = driver(ctx, at(0), card(0, ['bDate', 'bTime', 'bDur', 'bEnd']));
    const e = driver(ctx, at(1), card(1, ['evDate', 'evTime', 'evDur', 'evEnd']));
    const l = driver(ctx, at(2), card(2, ['lDate', 'lS', 'lD', 'lE']));
    const n = driver(ctx, at(3), card(3, ['lDate', 'lS', 'lD', 'lE']));
    await table(b, { est: true, due: true, after: up(0), name: 'AI block' });
    await table(e, { est: false, due: false, after: up(1), name: 'AI event' });
    await noEstimate(e, 'AI event');
    await estimateButtonOnly(l, 'AI log');
    await table(l, { est: false, due: false, after: up(2), name: 'AI log' });
    await noEstimate(n, 'AI log');

    // the cards follow their rows
    await b.clear(); await b.type('date', '28.12.'); await b.type('s', '930'); await go(1000);
    assert.deepEqual(await T('pending[0].block'), { start: '2026-12-28T09:30', end: '2026-12-28T11:00' });
    await e.clear(); await e.type('date', '28.12.'); await e.type('s', '15'); await e.type('d', '45 min');
    await go(1000);
    const meetLine = page.locator('#aiOut .pv').nth(1).locator(':scope > div .d').first();
    assert.match(await meetLine.innerText(), /15:00 – 15:45/);
    await l.clear(); await l.type('s', '9');
    assert.deepEqual(await l.all(), ['09:00', '', ''], 'AI log: a start alone assumes no length');
    await l.press('Length 1:30');
    assert.match(await page.locator('#aiOut .pv').nth(2).locator(':scope > div .d').first().innerText(),
      /09:00–10:30/);
    await n.clear(); await n.type('s', '11'); await n.type('d', '1h'); await n.type('e', '1400');
    // a redraw keeps what was typed, readable or not
    await T('renderPending()'); await go();
    assert.deepEqual(await n.all(), ['11:00', '1:00', '14:00']);
    await e.type('s', '7y'); await T('renderPending()'); await go();
    assert.equal(await e.val('s'), '7y');
    // mismatches and unreadable text block only their own card
    await page.focus('#aiSave'); await page.keyboard.press('Enter'); await go(3000);
    assert.equal((await calls('create_event')).length, 1, 'only the task block');
    assert.match(await page.locator('#aiOut').innerText(), /Overlaps 1 logged entry/);
    await page.focus('#aiSave'); await page.keyboard.press('Enter'); await go(3000);
    const logs = async () => Object.entries(await docs()).filter(([k]) => k.startsWith('_tl_') && k !== '_tl_1');
    assert.equal((await logs()).length, 1, 'only the log that fits');
    assert.match(await page.locator('#aiOut').innerText(), /doesn't match the end/);
    assert.match(await page.locator('#aiOut').innerText(), /Please type a start/);
  });

  // the parts list and the timer's "Started at" take the same typed formats
  await run(async ({ page, T, go }) => {
    await aiAdd(page, T, go, [todo('Big', { subs: [{ t: 'One', d: false, min: 60, start: '' }] })]);
    for (const [text, min] of [['45 min', 45], ['1:40', 100], ['1,5', 90], ['1h30', 90]]) {
      await page.selectOption('#aiOut [data-ps="m"]', '__c');
      await page.fill('#aiOut input.durx', text); await page.keyboard.press('Enter'); await go(500);
      assert.equal(await T('pending[0].subs[0].min'), min, text);
    }
    await T("$('aidlg').close();tlStart('a')"); await go(500);
    await T("setTab('time');tlPopOpen()"); await go(500);
    await page.fill('#tpIn', '930'); await page.press('#tpIn', 'Tab');
    assert.equal(await page.inputValue('#tpIn'), '09:30');
    await page.focus('#tpIn'); await page.keyboard.press('ArrowUp');
    assert.equal(await page.inputValue('#tpIn'), '09:45');
    await page.keyboard.press('Shift+ArrowDown');
    assert.equal(await page.inputValue('#tpIn'), '09:40');
  });

  // the Log dialog's pause line follows arrow keys and length buttons
  const pauses = [{ from: Date.parse(iso(22, 11, 30)), to: Date.parse(iso(22, 11, 45)) }];
  const paused = entry(22, 11, 0, 13, 0, 'a', 'Task one', { pauses });
  await app({ ...seed, _tl_2: paused }, async ({ page, T, go }) => {
    await T("openLog(null,'2',{})"); await go();
    assert.equal(await page.inputValue('#lDur'), '2:00');
    await page.focus('#lDur'); await page.keyboard.press('ArrowUp'); await go();
    assert.equal(await page.locator('#lPz').innerText(), 'Pauses 0:15 · net 2:00');
    await page.click('#lTimes [data-tfl="60"]'); await go();
    assert.equal(await page.locator('#lPz').innerText(), 'Pauses 0:15 · net 0:45');
  });
})().catch(app.die);
