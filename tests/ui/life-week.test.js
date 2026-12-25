// "Your next week": the whole flow by clicks, sentences with and without AI, conflicts, writing with failures and
// retries, taking it back, resume after a reload, New Year and the clock change, keyboard and mouse, life modes,
// one session from a proposal. Run: node tests/ui/life-week.test.js [test name]
const assert = require('assert'), app = require('./harness.js');
const { spring, december, goals, iso, at } = require('./life-seed.js'), { task } = require('./seed.js');

const KEY = '_lw_2027-W14', DAY = 864e5;
const ev = (id, summary, d, h1, h2, more = {}) => ({ id, summary, start: { dateTime: iso(d, h1) }, end: { dateTime: iso(d, h2) }, ...more });
const allDay = (id, summary, from, to) => ({ id, summary, start: { date: from }, end: { date: to } });
/* two routines and a few tasks: enough to see everything, few enough to follow */
const docsWith = (ids, extra = {}) => {
  const docs = structuredClone(spring.docs);
  for (const id of Object.keys(docs)) if (/^_lg_/.test(id) && !ids.includes(id.slice(4))) delete docs[id];
  return { ...docs, ...extra };
};
const seed = (ids = ['gym', 'run'], extra = {}) => ({ now: spring.now, docs: docsWith(ids, extra), events: structuredClone(spring.events) });

const open = (s, fn, extra = {}) => app(s.docs, async ctx => {
  const { page, go, T, docs } = ctx;
  await go(1000); await T('nwLookNow = "hours"'); await T('lfGo("week")'); await go(1000);
  const h = { ...ctx,
    text: sel => page.locator(sel).first().innerText(),
    count: sel => page.locator(sel).count(),
    click: async sel => { await page.locator(sel).first().click(); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(400); },
    say: async t => { await page.fill('#nwSay', t); await page.press('#nwSay', 'Enter'); await go(600); },
    ops: () => T('nw.ops.map(o => ({ ...o }))'),
    apply: async () => { await page.click('[data-lf="nwApply"]'); await go(5000); },
    toast: () => page.locator('#tMsg').innerText(),
    draft: async () => { await go(1500); return (await docs())[KEY]; },
    all: () => page.evaluate(() => Object.values(window.__events).flat()),
    written: async () => (await ctx.calls()).filter(c => /create|update|delete/.test(c[0])),
    sessions: async () => Object.values(await docs()).flatMap(d => Object.entries(d)).filter(([k, v]) => /^b_/.test(k) && v) };
  /* answers everything with its first proposal until the review */
  h.takeAll = async (until = 'review') => {
    if (await T('nw.step') === 'start') await h.click('[data-way="guided"]');
    for (let i = 0; i < 16 && await T('nw.step') !== until; i++) await h.click('.nwC .nwA.pri');
    assert.equal(await T('nw.step'), until);
  };
  await fn(h);
}, { now: s.now, events: s.events, hash: '#life', ...extra });

/* "Plan with me": every question, writing, taking back */
const flow = () => open(seed(['gym', 'run', 'paper'], { late: task('Return the books', 'Privat', '2027-03-30', { effort: 45 }) }), async h => {
  const { page, T, go, text, click, count } = h;
  assert.match(await text('#nwCalP .pnh'), /5\.–11\.4\./, 'from Thursday on the coming week');
  assert.match(await text('.nwFa'), /Appointments\s+5 events, 12\.5 h/);
  assert.equal(await count('.nwEv'), 5);
  await click('[data-way="guided"]');
  assert.match(await text('.nwC h3'), /calendar complete/);
  await click('.nwC .nwA.pri');
  // rest comes first, so that nothing is put into it; it stays a draft unless the box is ticked
  assert.match(await text('.nwC h3'), /keep free/);
  await click('.nwC .nwA.pri');
  assert.match(await text('.nwC'), /Return the books\s+overdue since Tue 30\.3\./);
  assert.match(await text('.nwC'), /Write the outline[\s\S]*Hand in the seminar paper/);
  await click('.nwTs li:has-text("Read chapter four") label:has-text("Next week")');
  assert.equal(await count('.nwGh'), 2, 'the calendar shows what would be planned');
  await click('.nwC .nwA.pri');
  assert.match(await text('.nwC h3'), /How busy/);
  await click('[data-lf="nwLevel"][data-v="relaxed"]');
  assert.equal(await T('nwPct()'), 40);
  // goals: one time less, a part of the day, another goal not at all
  await click('[data-g="gym"][data-by="-1"]');
  await page.selectOption('.nwGs li:has-text("Go to the gym") select', { label: 'Mornings' }); await go();
  await click('[data-g="run"][data-by="-1"]'); await click('[data-g="run"][data-by="-1"]');
  await click('.nwC .nwA.pri');
  const gym = (await h.ops()).filter(o => o.goalId === 'gym');
  assert.equal(gym.length, 2); assert.ok(gym.every(o => new Date(o.s).getHours() < 12));
  assert.equal((await h.ops()).filter(o => o.goalId === 'run').length, 0);
  // an earlier answer can be opened again from the list of answers
  assert.equal(await T('nw.step'), 'review');
  await T('nwGoTo("goals")'); await go(); await click('[data-g="run"][data-by="1"]'); await click('.nwC .nwA.pri');
  assert.equal((await h.ops()).filter(o => o.goalId === 'run').length, 1);
  assert.match(await text('.nwC'), /Kept free\s+.*not added to your calendar/);
  assert.equal((await h.written()).length, 0, 'nothing is written before the click');
  const before = await h.all(), n = (await h.ops()).filter(o => o.kind !== 'rest').length;
  // groups and single blocks can be left out
  await page.locator('[data-lfc="nwOffKind"][data-k="goals"]').uncheck(); await go();
  assert.match(await text('[data-lf="nwApply"]'), new RegExp(`Add ${n - 3} to Google Calendar`));
  await page.locator('[data-lfc="nwOffKind"][data-k="goals"]').check(); await go();
  await click('.nwRv li:has-text("Run outside") input');
  await h.apply();
  assert.match(await text('.nwC h3'), /planned/);
  const calls = await h.written();
  assert.equal(calls.length, n - 1); assert.ok(calls.every(c => c[0] === 'create_event' && c[1].description === 'Scheduled from ToDo'));
  const after = await h.all();
  assert.deepStrictEqual(after.filter(e => before.some(b => b.id === e.id)), before, 'existing events are untouched');
  const mine = (await h.sessions()).filter(([, v]) => v.s >= at('2027-04-05', 0));
  assert.deepStrictEqual(mine.map(([, v]) => v.g).sort(), ['gym', 'gym', 'paper']);
  const plan = (await h.docs()).late.plan;
  assert.equal(after.find(e => e.id === plan.eventId).summary, 'Return the books');
  assert.equal((await h.docs())._life_2027?.goals, undefined);
  // one Undo removes exactly what was created
  await page.click('#tUndo'); await go(5000);
  assert.deepStrictEqual(await h.all(), before);
  assert.equal((await h.sessions()).filter(([, v]) => v.s >= at('2027-04-05', 0)).length, 0);
  assert.equal((await h.docs()).late.plan, null);
  await h.apply(); await click('[data-lf="nwCalendar"]');
  assert.deepStrictEqual(await T('[tab, ymd(anchor)]'), ['plan', '2027-04-05']);
});

/* days away, separately stored: asked once, decided per activity; the entry itself is never touched */
const LAKE = [1, 2, 3].map(n => ev('lake' + n, `Lake (Tag ${n}/3)`, '2027-04-0' + (6 + n), 8, 22));
const lake = (ids, extra) => { const s = seed(ids, extra); s.events.p.push(...structuredClone(LAKE)); return s; };
const dayOf = o => new Date(o.s + 2 * 36e5).toISOString().slice(0, 10), AWAY = ['2027-04-07', '2027-04-08', '2027-04-09'];
const trip = () => open(lake(['gym', 'run', 'cook'], { must: task('Sign the form', 'Privat', '2027-04-08', { effort: 30 }) }), async h => {
  const { page, T, go, text, click, count } = h, before = await h.all();
  await click('[data-way="guided"]'); await click('.nwC .nwA.pri');
  assert.match(await text('.nwC h3'), /How does “Lake” change/);
  assert.equal(await count('.nwAway, .nwBd'), await count('.nwAway, .nwBd'));
  await click('.nwC .nwA.pri');
  assert.match(await text('.nwC h3'), /Can you train during “Lake”/);
  await click('[data-lf="nwGym"][data-v="some"]'); await click('.nwCh:has-text("Thu")'); await click('[data-lf="nwGym"][data-v="days"]');
  assert.match(await text('.nwC h3'), /while you are away/);
  assert.equal(await page.locator('input[name="nwP_cook"], input[name="nwP_goal:cook"]').first().isVisible(), true);
  await page.locator('[data-act="cat:Privat"][value="ask"]').check({ force: true }); await go();
  await click('.nwC .nwA.pri');
  await h.takeAll();
  const ops = await h.ops();
  assert.ok(ops.filter(o => AWAY.includes(dayOf(o))).every(o => ['gym', 'run'].includes(o.goalId) && dayOf(o) === '2027-04-08'), JSON.stringify(ops.map(o => [o.name, dayOf(o)])));
  assert.ok(!ops.some(o => o.goalId === 'cook' && AWAY.includes(dayOf(o))));
  assert.ok(dayOf(ops.find(o => o.taskId === 'must')) < '2027-04-07', 'the task comes before the trip');
  assert.match(await text('.nwPill'), /^Away Wed–Fri/);
  // another way of planning keeps the answers and the blocks
  const plain = l => l.map(o => [o.id, o.s]);
  await click('[data-way="self"]'); assert.deepStrictEqual(plain(await h.ops()), plain(ops));
  await click('[data-way="guided"]'); assert.equal(await T('nw.step'), 'review');
  // what changes the trip changes only what is not possible any more
  await T('nwGoTo(nwTripId(nw.trips[0]) + ":what")'); await go(); await click('[data-lf="nwTripIs"][data-v="free"]');
  assert.ok(!(await h.ops()).some(o => AWAY.includes(dayOf(o))));
  assert.deepStrictEqual(await h.all(), before);
  assert.equal((await h.docs())._life_2027?.modes?.length ?? 0, spring.docs._life_2027?.modes?.length ?? 0, 'only this week');
});
const tripLater = () => open(lake(['gym', 'run']), async h => {
  const { T, go, text, click } = h;
  await click('[data-way="auto"]');
  assert.match(await text('.nwC h3'), /How does “Lake” change/, 'the only question of the automatic way');
  await click('[data-lf="nwTripIs"][data-v="later"]'); await go();
  assert.equal(await T('nw.step'), 'auto');
  const ops = await h.ops();
  assert.ok(ops.length > 2); assert.ok(!ops.some(o => AWAY.includes(dayOf(o))), 'no answer is not a yes');
  assert.match(await text('.nwNe'), /Lake\s+not answered yet/);
  // new dates in Google: asked again
  await h.page.evaluate(() => { window.__events.p = window.__events.p.filter(e => e.id !== 'lake3'); });
  await click('[data-lf="nwStep"][data-q$=":what"]'); await click('[data-lf="nwTripIs"][data-v="usual"]');
  assert.ok((await h.ops()).length >= ops.length);
});

/* "Plan for me": one click, three plans, a long task in parts, written and taken back */
const auto = () => open(seed(['gym', 'run'], { long: task('Grade the projects', 'Tutoring', '2027-04-09', { effort: 300 }) }), async h => {
  const { page, T, go, text, click, count } = h;
  await click('[data-way="auto"]'); await go();
  assert.match(await text('.nwC h3'), /Here is your week/);
  let ops = await h.ops();
  const parts = ops.filter(o => o.taskId === 'long');
  assert.equal(parts.reduce((m, o) => m + o.e - o.s, 0), 300 * 6e4); assert.ok(parts.length > 1 && parts.every(o => dayOf(o) <= '2027-04-09'));
  await click('[data-lf="nwCompare"]');
  assert.ok(await count('.nwC .nwWs .nwWy') >= 2);
  await click('.nwWs .nwWy:not(.pri)');
  assert.notDeepStrictEqual((await h.ops()).map(o => [o.name, o.s]), ops.map(o => [o.name, o.s]));
  await page.keyboard.press('Control+z'); await go();
  assert.deepStrictEqual((await h.ops()).map(o => o.id), ops.map(o => o.id));
  // a block moved by hand stays where it is when everything is planned again
  const gym = ops.find(o => o.goalId === 'gym');
  await T(`nwMove(${JSON.stringify(gym.id)}, ${at('2027-04-10', 9)}, ${at('2027-04-10', 10)})`); await go();
  await click('[data-lf="nwRegen"]');
  assert.ok((await h.ops()).some(o => o.goalId === 'gym' && o.s === at('2027-04-10', 9) && o.locked));
  // every part gets its own task under the long one; nothing is lost and nothing doubled
  await click('[data-lf="nwStep"][data-q="review"]');
  const before = await h.all(), docs = await h.docs();
  await h.apply(); await go(4000);
  const made = Object.values(await h.docs()).filter(d => d.parent === 'long');
  assert.equal(made.length, parts.length); assert.equal(made.reduce((m, d) => m + d.effort, 0), 300);
  assert.ok(made.every(d => d.plan?.eventId)); assert.equal((await h.docs()).long.subs.length, parts.length);
  await page.click('#tUndo'); await go(6000);
  assert.deepStrictEqual(await h.all(), before);
  const back = await h.docs();
  assert.equal(Object.values(back).filter(d => d.parent === 'long').length, 0);
  assert.equal(back.long.effort, 300); assert.deepStrictEqual(back.long.subs || [], docs.long.subs || []);
});

/* "I'll plan myself": item then time, time then item, typed, dragged, back into the list */
const self = () => open(seed(['gym', 'run'], { long: task('Grade the projects', 'Tutoring', '2027-04-09', { effort: 120 }) }), async h => {
  const { page, T, go, text, click, count } = h;
  await click('[data-way="self"]');
  assert.equal((await h.ops()).length, 0);
  const row = n => `.nwTr:has-text("${n}")`;
  await click(row('Go to the gym'));
  assert.ok(await count('.nwZn, .nwZo, [class*="nwZ"]') > 0, 'free times are marked');
  assert.match(await text('.nwTb'), /Best: \w{3} \d\d:\d\d/);
  await page.locator('[data-lf="nwPutAt"]').first().focus(); await page.keyboard.press('Enter'); await go();
  assert.equal((await h.ops()).length, 1);
  // typed
  if (!await count('.nwTb')) await click(row('Go to the gym'));
  await click('[data-lf="nwPutElse"]'); await page.fill('#nwPd', '2027-04-10'); await page.fill('#nwPs', '11:00'); await page.press('#nwPs', 'Tab'); await click('[data-lf="nwPutTyped"]');
  assert.ok((await h.ops()).some(o => o.s === at('2027-04-10', 11)));
  if (await count('.nwTb')) await click('[data-lf="nwSel"][data-key=""]');
  const spot = async (d, hh) => { const b = await page.locator(`.nwCo[data-d="${d}"]`).boundingBox(), [a, z] = await T('[+document.querySelector(".nwG").dataset.h0, +document.querySelector(".nwG").dataset.h1]'); return [b.x + b.width / 2, b.y + (hh - a) / (z - a) * b.height + 3]; };
  // a time first, then what goes there
  await page.mouse.click(...await spot('2027-04-11', 13)); await go();
  await click('#lfPop [data-lf="nwPutHere"]:has-text("Run outside")');
  assert.ok((await h.ops()).some(o => o.goalId === 'run' && o.s === at('2027-04-11', 13)));
  // dragged from the list into the week, and out of it again
  const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0] + 20, a[1] + 10); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); await go(); };
  const mid = async sel => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + 10]; };
  await drag(await mid(row('Grade the projects')), await spot('2027-04-10', 13));
  let op = (await h.ops()).find(o => o.taskId === 'long');
  assert.ok(op && dayOf(op) === '2027-04-10' && op.locked, JSON.stringify(op));
  // in two halves
  await click(`.nwOp[data-op="${op.id}"]`); await click('[data-lf="nwHalf"]');
  assert.deepStrictEqual((await h.ops()).filter(o => o.taskId === 'long').map(o => (o.e - o.s) / 6e4), [60, 60]);
  const run = (await h.ops()).find(o => o.goalId === 'run');
  await drag(await mid(`.nwOp[data-op="${run.id}"]`), await mid('.nwC h3'));
  assert.ok(!(await h.ops()).some(o => o.id === run.id)); assert.equal(await count(row('Run outside')), 1);
  // the rest automatically, what was placed stays
  const mine = (await h.ops()).map(o => [o.id, o.s]);
  await click('[data-lf="nwFill"]');
  const now = await h.ops();
  for (const [id, s] of mine) assert.equal(now.find(o => o.id === id)?.s, s);
  assert.equal(now.filter(o => o.goalId === 'gym').length, 3);
  assert.equal((await h.written()).length, 0);
});

/* something came up in the running week: only blocks of the app move, by moving their event */
const replan = () => {
  const s = seed(['gym'], { call: task('Call the office', 'Privat', '2027-04-03', { effort: 30, plan: { eventId: 'own1', cal: 'p' } }) });
  s.events.p.push(ev('own1', 'Call the office', '2027-04-02', 10, 11, { description: 'Scheduled from ToDo' }), ev('priv', 'Dentist', '2027-04-02', 12, 13));
  return open(s, async h => {
  const { page, T, go, text, click } = h;
  await T('LF_ACT.nwReplan({dataset:{}})'); await go(1000);
  assert.match(await text('.nwC h3'), /no longer works/);
  await click('.lfRd label:has-text("Tomorrow")');
  assert.match(await text('.nwTs'), /Call the office/); assert.ok(!/Dentist/.test(await text('.nwTs')));
  const before = await h.all();
  await click('[data-lf="nwMoveGo"]');
  assert.match(await text('.nwC h3'), /Check the new times/);
  assert.match(await text('.nwRv'), /moves here from Fri 10:00/);
  assert.deepStrictEqual(await h.all(), before);
  await h.apply();
  const moved = (await h.all()).find(e => e.id === 'own1');
  const ms = e => +new Date(e.start.dateTime.length > 19 ? e.start.dateTime : e.start.dateTime + '+02:00');
  assert.ok(ms(moved) !== at('2027-04-02', 10)); assert.equal((await h.all()).length, before.length);
  assert.deepStrictEqual((await h.all()).find(e => e.id === 'priv'), before.find(e => e.id === 'priv'));
  // moved once more in Google: taking back leaves that time alone
  await page.evaluate(d => { const e = window.__events.p.find(x => x.id === 'own1'); window.__was = structuredClone(e); e.start.dateTime = d; }, iso('2027-04-04', 9));
  await T('nwTakeBack(nw, nw.answers.last)'); await go(4000);
  assert.match(await h.toast(), /Not moved back: Call the office/);
  await page.evaluate(() => { window.__events.p.find(e => e.id === 'own1').start.dateTime = window.__was.start.dateTime; });
  await T('nwTakeBack(nw, nw.answers.last)'); await go(4000);
  assert.match(await h.toast(), /Back at the old times/);
  assert.equal(ms((await h.all()).find(e => e.id === 'own1')), at('2027-04-02', 10));
  });
};

/* the whole way without a mouse */
const keys = () => open(seed(['gym', 'run']), async h => {
  const { page, T, go } = h;
  const to = async sel => {
    for (let i = 0; i < 90; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(s => !!document.activeElement?.matches(s), sel)) return; }
    assert.fail('not reached by Tab: ' + sel);
  };
  await to('[data-way="guided"]'); await page.keyboard.press('Enter'); await go();
  for (let i = 0; i < 12 && await T('nw.step') !== 'review'; i++) { await to('.nwC .nwA.pri'); await page.keyboard.press('Enter'); await go(); }
  assert.equal(await T('nw.step'), 'review');
  await to('[data-lf="nwApply"]'); await page.keyboard.press('Enter'); await go(5000);
  assert.equal((await h.written()).length, (await h.ops()).filter(o => o.kind !== 'rest').length);
});

/* the seven days reach the bottom of their panel, in a small and in a large window */
const fill = () => open(seed(['gym']), async h => {
  const { page, T, go } = h;
  for (const [width, height] of [[1081, 750], [1920, 1080]]) {
    await page.setViewportSize({ width, height }); await T('nwLookNow = "days", lfDraw(), 1'); await go(600);
    const gap = await page.evaluate(() => { return document.querySelector('#nwCalP .pnb').getBoundingClientRect().bottom - document.querySelector('.nwDy:last-child').getBoundingClientRect().bottom; });
    assert.ok(gap < 3, `${width}x${height}: ${gap} px left over`);
  }
});

/* by day: another day, another time, a suggestion, a block that is in the calendar already; mouse and keyboard, in every way */
const dragDays = () => {
  const s = seed(['gym'], { call: task('Call the office', 'Privat', '2027-04-09', { effort: 30, plan: { eventId: 'own1', cal: 'p', start: '2027-04-08T10:00', end: '2027-04-08T11:00' } }) });
  s.events.p.push(ev('own1', 'Call the office', '2027-04-08', 10, 11, { description: 'Scheduled from ToDo' }), ev('priv', 'Dentist', '2027-04-08', 12, 13));
  return open(s, async h => {
  const { page, T, go, click, count } = h, before = await h.all();
  await T('nwLookNow = "days", nwSetWay("guided"), nwGoTo("goals"), 1'); await go();
  const mid = async sel => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const drag = async (a, b, stop) => { await go(400); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0], a[1] + 6); if (a[0] !== b[0]) await page.mouse.move(a[0] - 40, a[1] + 6); await page.mouse.move(...b, { steps: 3 }); if (stop) return; await page.mouse.up(); await go(); };
  const at15 = async (d, hh) => { const b = await page.locator(`.nwDy[data-d="${d}"] .nwDr`).boundingBox(); return [b.x + (hh - 7) / 15 * b.width, b.y + b.height / 2]; };
  // a suggestion becomes a block that stays
  const n = await count('li.gh'); assert.ok(n > 0);
  await drag(await mid('li.gh'), await at15('2027-04-10', 10));
  let op = (await h.ops())[0];
  assert.deepStrictEqual([op.s, op.locked, op.goalId], [at('2027-04-10', 10), true, 'gym']); assert.equal(await count('li.gh'), n - 1);
  const chip = `li.op [data-op="${op.id}"]`, now = async () => (await h.ops()).find(o => o.id === op.id);
  // straight up: the day changes, the time stays; in each of the three ways
  let day = 10;
  for (const way of ['guided', 'auto', 'self']) {
    await T(`nw.answers.drafted = true, nwSetWay("${way}"), nwLookNow = "days", lfDraw(), 1`); await go();
    const from = await mid(chip), to = await at15('2027-04-0' + (day = day === 10 ? 9 : day - 2), 8);
    await drag(from, [from[0], to[1]]);
    assert.equal((await now()).s, at('2027-04-0' + day, 10), way);
    assert.equal(await count('#lfPop, .nwDt2'), 0);
  }
  // aside and back: the time under the place it was taken from
  { const p = await mid(chip), b = await page.locator('.nwDr').first().boundingBox(), under = Math.round((420 + (p[0] - b.x) / b.width * 900) / 15) * 15, d = '2027-04-0' + day, t = await now();
    await drag(p, [p[0] + 0.5, p[1]]); assert.equal((await now()).s, at(d, 0) + Math.min(under, 1320 - (t.e - t.s) / 6e4) * 6e4); await T('LF_ACT.nwUndo()'); await go(); }
  // onto an appointment: said while dragging; Escape leaves everything as it was
  const old = (await now()).s;
  await drag(await mid(chip), await at15('2027-04-08', 12), true);
  assert.match(await h.text('.nwDt2'), /Thu 8\.4\. 12:00[\s\S]*overlaps Dentist/);
  await page.keyboard.press('Escape'); await page.mouse.up(); await go(); assert.equal((await now()).s, old);
  // keyboard: right is later, down is the next day
  await page.focus(chip); await page.keyboard.press('ArrowRight'); await go(); await page.keyboard.press('ArrowDown'); await go();
  assert.equal((await now()).s, old + 15 * 6e4 + DAY); assert.ok(await page.evaluate(q => document.activeElement.matches(q), chip));
  // a block of the app moves after the check, an appointment never
  assert.equal(await count('.nwDc [data-ev]'), 1);
  await drag(await mid('.nwDc [data-ev="own1"]'), await at15('2027-04-10', 15));
  const mv = (await h.ops()).find(o => o.mv);
  assert.deepStrictEqual([mv.s, mv.mv.eventId, mv.taskId], [at('2027-04-10', 15), 'own1', 'call']);
  assert.deepStrictEqual(await h.all(), before, 'nothing is written by dragging');
  // by the hour it can be dragged too
  await T('LF_ACT.nwUndo(), nwLookNow = "hours", lfDraw(), 1'); await go();
  const box = await page.locator('.nwEv.mine').boundingBox(), col = await page.locator('.nwCo[data-d="2027-04-09"]').boundingBox();
  await drag([box.x + 20, box.y + 8], [col.x + 20, box.y + 8]);
  assert.equal((await h.ops()).find(o => o.mv).s, at('2027-04-09', 10));
  await T('nwGoTo("review")'); await go(); await h.apply();
  assert.equal((await h.all()).filter(e => e.summary === 'Call the office').length, 1);
  });
};

/* the morning begins at eight, or when the user says so */
const morning = () => {
  const s = seed(['gym']); s.docs._lg_gym.prefs = { from: '06:00', to: '12:00' };
  return open(s, async h => {
  const { T, go, page } = h, early = async () => (await h.ops()).filter(o => o.goalId === 'gym').map(o => new Date(o.s + 2 * 36e5).getUTCHours());
  await T('nwSetWay("auto")'); await go(1500);
  assert.ok((await early()).length && (await early()).every(x => x >= 8 && x < 12), String(await early()));
  // proposals of an earlier version are moved, what was put there by hand stays
  const [a, b] = (await h.ops()).filter(o => o.goalId === 'gym');
  await T(`nw.ops = nw.ops.map(o => o.id === "${a.id}" ? { ...o, s: o.s - 7200000 * 2, e: o.e - 7200000 * 2 } : o.id === "${b.id}" ? { ...o, s: lwAt(lfYmd(o.s), 360), e: lwAt(lfYmd(o.s), 420), locked: true } : o), nw.first = 0, lfDraw(), 1`); await go();
  const now = (await early()).sort((x, y) => x - y); assert.equal(now[0], 6); assert.ok(now.slice(1).every(x => x >= 8), String(now));
  await T('LF_ACT.nwPrefs()'); await go(); await page.selectOption('[data-k="first"]', '10'); await go(800);
  assert.equal(await T('nwPref().first'), 10); assert.ok((await early()).filter(x => x !== 6).every(x => x >= 10));
  });
};

/* nothing to add is an answer too */
const nothing = () => open(seed([]), async h => {
  const { T, go, text, click } = h, before = await h.all();
  await T('nwGoTo("review")'); await go();
  assert.match(await text('.nwC h3'), /No new blocks yet/);
  await click('[data-lf="nwStep"][data-q="done"]');
  assert.match(await text('.nwC h3'), /stays as it is/);
  assert.deepStrictEqual(await h.all(), before); assert.equal((await h.written()).length, 0);
});

const undoAndOver = () => open(seed(), async ({ page, T, go, click, count, ops, text, draft, docs }) => {
  await T('nwSetWay("guided")'); await go(); await click('.nwPill'); await click('#lfPop [data-type="exam"]');
  assert.match(await text('.nwPill'), /Exam week/);
  assert.deepStrictEqual(await T('lfModes().length'), 2, 'only for this week');
  assert.equal(await T('nwCtx().goals.find(g => g.id === "gym").target'), 2, 'exam week: the minimum');
  await T('nwGoTo("goal:gym")'); await go(); await click('.nwC .nwA.pri');
  assert.equal((await ops()).length, 2);
  await page.keyboard.press('Control+z'); await go();
  assert.equal((await ops()).length, 0);
  await page.keyboard.press('Control+Shift+z'); await go();
  assert.equal((await ops()).length, 2);
  assert.equal(Object.keys((await draft()).ops).length, 2);
  await click('[data-lf="nwOver"]'); await click('#lfAskDlg [data-lf="close"]');
  assert.equal((await ops()).length, 2);
  await click('[data-lf="nwOver"]'); await click('[data-lf="askYes"]');
  assert.equal((await ops()).length, 0); assert.equal((await docs())[KEY], undefined);
  assert.match(await text('.nwC h3'), /How do you want to plan/);
  // the running week; weeks that are over cannot be chosen
  await click('[data-lf="nwWeek"]:has-text("This week")');
  assert.match(await text('#nwCalP .pnh'), /29\.3\.–4\.4\./);
  assert.equal(await count('[aria-label="Week before"]:disabled'), 1);
  assert.equal(await count('.nwNw'), 1);
  assert.equal(await count('[data-lf="nwReplan"]'), 1);
});

const resume = () => open(seed(), async h => {
  const { page, go, T, click, text } = h;
  await h.takeAll('goals');
  const ops = await h.ops(); await go(1500);
  assert.equal(await page.evaluate(k => window.__log.filter(x => x[1] === k).length, KEY), 1, 'quick answers are stored together');
  await page.reload(); await go(2500);
  assert.match(await text('.nwRe, .nwC h3'), /already started planning|How often do you want/);
  if (await h.count('.nwRe .pri')) await click('.nwRe .pri');
  assert.match(await text('.nwC h3'), /How often do you want/, 'the next open question');
  const same = l => l.map(o => [o.id, o.s, o.e]);
  assert.deepStrictEqual(same(await h.ops()), same(ops));
}, { persist: true });

const sentences = () => open(seed(['gym', 'run', 'cook']), async h => {
  const { page, text, click, ops, say, count } = h;
  await h.takeAll();
  const on = async (goal, d) => (await ops()).filter(o => o.goalId === goal && new Date(o.s).toISOString().startsWith(d)).length;
  await say('Keep Saturday free');
  assert.match(await text('.nwSaid'), /Understood\s+Saturday kept free/);
  assert.equal((await ops()).filter(o => o.kind !== 'rest' && new Date(o.s).toISOString().startsWith('2027-04-10')).length, 0);
  assert.equal(await count('.nwKp'), 1);
  await click('.nwSaid [data-lf="nwUndo"]');
  assert.equal(await count('.nwKp'), 0);
  assert.ok(await on('gym', '2027-04-10') > 0, 'the drafts are back');
  await say('Move gym to Friday at 19:00');
  assert.ok((await ops()).some(o => o.goalId === 'gym' && o.s === at('2027-04-09', 19)));
  await say('gym twice');
  assert.equal((await ops()).filter(o => o.goalId === 'gym').length, 2);
  // not a sentence the rules know, and no AI here: say which ones work, keep the text
  await say('somehow a bit less of everything');
  assert.match(await text('.nwSaid'), /AI is not available here[\s\S]*Keep Friday free/);
  assert.equal(await page.inputValue('#nwSay'), 'somehow a bit less of everything');
});

const withAi = () => open(seed(['gym', 'run', 'savings']), async h => {
  const { page, text, ops, say, count } = h;
  await h.takeAll();
  await page.evaluate(() => {
    const use = window.claude.use;
    window.claude.use = async k => k === 'sample' ? { json: async p => { window.__prompts.push(p); return window.__answer; } } : use(k);
    window.__prompts = [];
    window.__answer = { cmds: [{ cmd: 'keepfree', d: '2027-04-08', from: '18:00' }, { cmd: 'count', goal: 'run', n: 1 }] };
  });
  await say('my cousin comes over on Thursday night, one run is enough');
  assert.match(await text('.nwSaid'), /Thursday from 18:00 kept free · Run outside: 1 this week/);
  assert.equal((await ops()).filter(o => o.goalId === 'run').length, 1);
  const prompt = await page.evaluate(() => window.__prompts[0]);
  assert.match(prompt, /gym: Go to the gym/); assert.ok(!/reserve|€|Dinner with friends/.test(prompt), 'no money, no events');
  // answers that do not pass the check change nothing
  const before = await ops();
  for (const bad of [{ cmds: [{ cmd: 'keepfree', d: '2027-05-01' }] }, { cmds: [{ cmd: 'count', goal: 'nobody', n: 2 }] }, { cmds: [{ cmd: 'keepfree', d: '2027-04-08' }, { cmd: 'erase' }] }, 'nonsense', null]) {
    await page.evaluate(a => { window.__answer = a; }, bad);
    await say('something quite different, please');
    assert.match(await text('.nwSaid'), /could not turn that into a change/);
  }
  assert.deepStrictEqual(await ops(), before);
  assert.equal(await count('.nwSaid [data-lf="nwUndo"]'), 0);
});

const conflicts = () => open(seed(['gym']), async h => {
  const { page, go, T, text, click, count } = h;
  await h.takeAll();
  const op = (await h.ops()).find(o => o.kind === 'session');
  // a new event appears in Google just before Apply, and the page has not seen it
  await page.evaluate(([s, e]) => window.__events.p.push({ id: 'new', summary: 'Doctor <b>', start: { dateTime: new Date(s).toISOString() }, end: { dateTime: new Date(e).toISOString() } }), [op.s, op.e]);
  await h.apply();
  assert.equal((await h.written()).length, 0);
  assert.match(await text('.nwWarn'), /Your calendar has changed: Go to the gym .* overlaps Doctor <b> by 1 h.*Nothing was written/);
  assert.equal(await count('.nwOp.clash i'), 1);
  assert.match(await page.locator('.nwOp.clash').getAttribute('title'), /overlaps Doctor <b> by 1 h/);
  assert.equal(await count('[data-lf="nwApply"]:disabled'), 1);
  // on purpose: accepted once, but only this overlap
  await click('.nwRv [data-lf="nwAllow"]');
  assert.equal(await count('.nwOp.clash'), 0);
  assert.match(await text('.nwRv'), /overlap allowed/);
  await h.apply();
  assert.equal((await h.all()).filter(e => e.summary === 'Go to the gym' && +new Date(e.start.dateTime + '+02:00') === op.s).length, 1);
  await T('nwTakeBack(nw, nw.answers.last)'); await go(3000);
  // or another time for it
  await T('nw.ops = nw.ops.map(o => ({...o, overlapOk:false}))'); await T('lfDraw()'); await go();
  await click('[data-lf="nwElse"]');
  assert.equal(await count('.nwOp.clash'), 0);
  assert.notEqual((await h.ops()).find(o => o.id === op.id).s, op.s);
});

const failures = () => open(seed(['gym', 'run']), async h => {
  const { page, go, text, count } = h;
  await h.takeAll();
  const n = (await h.ops()).filter(o => o.kind !== 'rest').length, old = (await h.all()).length;
  // the second one is refused, the third one is written but the answer gets lost
  await page.evaluate(() => {
    let k = 0;
    window.__calFail = (tool, a) => {
      // the look right after a lost answer fails as well, so the next try has to find it
      if (tool === 'list_events') return k > 1;
      if (tool !== 'create_event') return false;
      k++;
      if (k === 3) window.__events[a.calendarId === 'primary' ? 'p' : a.calendarId].push({ id: 'lost', summary: a.summary, description: a.description, start: { dateTime: a.startTime }, end: { dateTime: a.endTime } });
      return k === 2 || k === 3;
    };
  });
  await h.apply();
  assert.match(await h.toast(), new RegExp(`${n - 2} added, 2 failed`));
  assert.equal(await count('.nwSt.ok'), n - 2); assert.equal(await count('.nwSt.bad'), 2);
  assert.match(await text('[data-lf="nwApply"]'), /Try the failed ones again \(2\)/);
  await page.evaluate(() => { window.__calFail = () => false; });
  await h.apply();
  const all = await h.all();
  assert.equal(all.length, old + n, 'no second copy');
  assert.equal(new Set(all.map(e => e.summary + e.start.dateTime)).size, all.length);
  assert.ok((await h.sessions()).some(([k]) => k === 'b_lost'), 'the lost one is linked');
  assert.match(await text('.nwC h3'), /planned/);
  assert.match(await h.toast(), new RegExp(`${n} blocks added`));
  await page.click('#tUndo'); await go(5000);
  assert.equal((await h.all()).length, old);
  // the link to the goal could not be stored: the event is not written twice
  await page.evaluate(() => { window.__dbFail = (op, id) => /^_lc_/.test(id); });
  await h.apply();
  assert.match(await text('.nwRv'), /could not be linked/);
  await page.evaluate(() => { window.__dbFail = () => false; });
  await h.apply();
  assert.equal((await h.all()).length, old + n);
  // an event that cannot be removed stays known
  await page.evaluate(() => { window.__calFail = (t, a) => t === 'delete_event' && a.eventId === window.__events.p.at(-1).id; });
  await page.click('[data-lf="nwTakeBack"]'); await go(5000);
  assert.match(await h.toast(), /Still in your calendar/);
  assert.equal((await h.all()).length, old + 1);
  // the draft itself cannot be stored: nothing is written
  await page.evaluate(() => { window.__calFail = () => false; window.__dbFail = () => true; });
  const calls = (await h.written()).length;
  await h.apply();
  assert.equal((await h.written()).length, calls);
  assert.match(await text('.nwWarn'), /could not be saved, so nothing was added/);
});

/* two windows, stale undo, lost answers, a week that is opened again: nothing gets out of the app's sight */
const known = () => open(seed(['gym']), async h => {
  const { page, go, T, count } = h;
  await h.takeAll();
  const old = (await h.all()).length, n = (await h.ops()).filter(o => o.kind !== 'rest').length;
  // the other window applied; this one still has an older, unsaved draft
  const draft = await T('structuredClone(nwPlain(nw))');
  await h.apply();
  await T(`Object.assign(nw, ${JSON.stringify(draft)}, { at: 5, dirty: true }) && 1`);
  await T('void nwSave()'); await go(500);
  assert.equal(Object.values((await h.docs())[KEY].ops).filter(o => o.eventId).length, n, 'what is written stays known');
  // the toast is older than the draft on the screen
  await T('nwOpenWeek(lfAdd(nw.week, 7))'); await go(); await T('nwOpenWeek(lfAdd(nw.week, -7))'); await go(500);
  await T('nwDo(() => { nw.answers.restCal = true; }) || 1');
  await page.click('#tUndo'); await go(4000);
  assert.equal((await h.all()).length, old);
  assert.equal(await T('nw.answers.restCal'), true, 'the newer draft is kept');
  assert.equal(await count('[data-lf="nwUndo"]:disabled'), 1, 'no way back to blocks that are gone');
  await T('nwDo(() => { nw.answers.restCal = false; }) || 1'); await go();
  // the answer is lost, the event is there: it cannot be dragged away from its copy
  await page.evaluate(() => { let k = 0, blind = 1; window.__calFail = (tool, a) => {
    if (tool === 'list_events') return k === 1 && blind-- > 0;
    if (tool !== 'create_event' || k++) return false;
    window.__events[a.calendarId === 'primary' ? 'p' : a.calendarId].push({ id: 'lost', summary: a.summary, description: a.description, start: { dateTime: a.startTime }, end: { dateTime: a.endTime } });
    return true; }; });
  await h.apply();
  const lost = (await h.ops()).find(o => o.eventId === 'lost');
  assert.equal(lost.status, 'failed');
  assert.equal(await T(`nwMove(${JSON.stringify(lost.id)}, ${lost.s + 36e5}, ${lost.e + 36e5})`), false);
  await h.apply();
  assert.equal((await h.all()).length, old + n);
  // the session cannot be removed: its event stays too
  await page.evaluate(() => { window.__dbFail = (op, id) => /^_lc_/.test(id); });
  await T('nwTakeBack(nw, nw.answers.last)'); await go(5000);
  const left = (await h.all()).map(e => e.id);
  for (const [k] of await h.sessions()) if ((await h.ops()).some(o => 'b_' + o.eventId === k)) assert.ok(left.includes(k.slice(2)));
  assert.ok(left.length > old);
});
/* free time is only proposed once the calendar is known */
const restLater = () => open(seed(['gym']), async h => {
  const { page, T, go } = h;
  await T('nwGoTo("rest")'); await go();
  await T('(window.__evs = evs, evs = {}, nw.pick = null, lfDraw(), 1)');
  assert.ok(await T('nw.pick.list.length') > 0);
  await page.evaluate(() => window.T('evs = window.__evs, lfDraw(), 1'));
  assert.deepStrictEqual(await T('nw.pick.list.filter(x => nwBusy().some(b => b.blocks && lwCut(x.s, x.e, b.s, b.e))).length'), 0);
});

const offline = () => open(seed(['gym']), async h => {
  const { page, T, text, click, count, go } = h;
  assert.match(await text('#nwCalP .pnh'), /not reachable|not connected|Calendar error/i);
  await click('[data-way="auto"]'); await click('[data-lf="nwAnyway"]'); await T('nwLookNow = "hours", nwGoTo("review"), 1'); await go();
  assert.ok(await count('.nwOp') > 0, 'a draft works without the calendar');
  assert.equal(await count('[data-lf="nwApply"]:disabled'), 1);
  assert.match(await text('#nwWhy'), /not connected, so nothing can be added/);
  await page.evaluate(() => 1); await go();
}, { edit: html => html.replace('mcp = mcp || (await', 'throw { code: "server_not_connected" }; mcp = mcp || (await') });

const grid = () => open(seed(['gym']), async h => {
  const { page, go, click, count, ops, text } = h;
  await h.takeAll();
  const id = (await ops()).find(o => o.kind === 'session').id, sel = `.nwOp[data-op="${id}"]`;
  const op = async () => (await ops()).find(o => o.id === id);
  const first = await op();
  assert.match(await page.locator(sel).getAttribute('aria-label'), /Session planned: Go to the gym, Tue 6\.4\. 17:45–18:45.*Arrow keys move it/);
  const key = async k => { await page.keyboard.press(k); await go(); };
  await page.focus(sel);
  await key('ArrowDown'); await key('ArrowDown');
  assert.equal((await op()).s, first.s + 30 * 6e4);
  assert.ok(await page.evaluate(s => document.activeElement.matches(s), sel), 'the focus stays on it');
  await key('Shift+ArrowUp'); assert.equal((await op()).e - (await op()).s, 45 * 6e4);
  await key('ArrowRight'); assert.equal((await op()).s, first.s + 30 * 6e4 + DAY);
  // mouse: a day to the left, an hour up; then longer at the lower edge
  const box = await page.locator(sel).boundingBox(), body = await page.locator('.nwCo[data-d="2027-04-07"]').boundingBox();
  const hour = body.height / await page.evaluate(() => { const g = document.querySelector('.nwG').dataset; return g.h1 - g.h0; });
  const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); await page.mouse.up(); await go(); };
  const before = await op();
  await drag(box.x + box.width / 2, box.y + 8, -body.width, -hour);
  assert.equal((await op()).s, before.s - DAY - 36e5);
  assert.equal(await count('#lfPop'), 0, 'a drag is not a click');
  const b2 = await page.locator(sel).boundingBox();
  await go(400);
  await drag(b2.x + b2.width / 2, b2.y + b2.height - 4, 0, hour / 2);
  assert.equal((await op()).e - (await op()).s, 75 * 6e4);
  // popover: typed time, lock
  await go(400); await click(sel);
  await page.fill('#nwPs', '20:15'); await page.press('#nwPs', 'Tab'); await click('[data-lf="nwPopSave"]');
  assert.equal((await op()).s, at('2027-04-06', 20, 15));
  assert.equal((await op()).locked, true, 'placed by hand');
  await click(sel); await page.locator('[data-lfc="nwLock"]').uncheck(); await go(); await page.keyboard.press('Escape'); await go();
  assert.equal(!!(await op()).locked, false);
  // onto an event: outlined, marked and in words
  await click(sel); await page.fill('#nwPs', '16:00'); await page.press('#nwPs', 'Tab'); await go();
  assert.match(await text('.nwPo .tfMsg'), /overlaps Sample lesson/);
  await click('[data-lf="nwPopSave"]');
  assert.equal(await count(sel + '.clash i'), 1);
  assert.match(await text('.nwCn'), /1 overlap/);
  await page.focus(sel); await key('Delete');
  assert.equal(await op(), undefined);
  await page.keyboard.press('Control+z'); await go(); assert.ok(await op());
});

const newYear = () => open({ now: december.now, docs: december.docs, events: { p: [ev('n1', 'New Year walk', '2027-01-01', 14, 16)] } }, async h => {
  const { text, click, ops } = h;
  assert.match(await text('#nwCalP .pnh'), /28\.12\.–3\.1\.\s+week 53/);
  assert.match(await text('.nwFa'), /New Year's Day Fri 1\.1\./);
  await h.takeAll();
  const list = (await ops()).filter(o => o.kind === 'session');
  assert.ok(list.length && list.every(o => o.s >= at('2027-01-01', 0)), 'the goals start on 1.1.');
  await h.apply();
  assert.ok((await h.docs())['_lw_2026-W53'].status === 'applied');
  assert.ok(Object.keys((await h.docs())['_lc_2027-01']).some(k => /^b_/.test(k)));
  await click('[data-lf="nwTakeBack"]'); await h.go(3000);
  assert.equal((await h.all()).length, 1);
});
const clockChange = () => open({ ...seed(['gym']), now: '2027-03-18T10:00:00+01:00', events: { u: [ev('d1', 'Early shift', '2027-03-28', 9, 11)] } }, async h => {
  const { page, go, T, say, count } = h;
  await h.takeAll();
  await say('Move gym to Sunday at 18:00'); await say('Keep Sunday free from 12 to 14');
  const op = (await h.ops()).find(o => o.goalId === 'gym' && o.s > at('2027-03-28', 0));
  assert.equal(op.s, at('2027-03-28', 18));
  const top = async (sel, h0) => { const [a, b] = [await page.locator(sel).boundingBox(), await page.locator('.nwCo[data-d="2027-03-28"]').boundingBox()]; const [x, y] = await T('[+document.querySelector(".nwG").dataset.h0, +document.querySelector(".nwG").dataset.h1]'); return Math.abs((a.y - b.y) / b.height * (y - x) + x - h0) < 0.1; };
  assert.ok(await top(`.nwOp[data-op="${op.id}"]`, 18)); assert.ok(await top('.nwCo[data-d="2027-03-28"] .nwEv', 9)); assert.ok(await top('.nwKp', 12));
  await page.focus(`.nwOp[data-op="${op.id}"]`); await page.keyboard.press('ArrowLeft'); await go();
  assert.equal((await h.ops()).find(o => o.id === op.id).s, at('2027-03-27', 18), 'the same clock time');
  assert.equal(await count('.nwOp.clash'), 1, 'that day is protected');
});

const christmas = () => {
  const s = { now: '2026-12-17T10:00:00+01:00', docs: structuredClone(december.docs), events: structuredClone(december.events) };
  const { hist, ...gym } = goals.gym;
  s.docs._lg_gym = { ...gym, from: '2026-12-01' };
  return open(s, async h => {
    const { text, click, ops, count } = h;
    await click('[data-way="guided"]'); await click('.nwC .nwA.pri');
    assert.match(await text('.nwC'), /Is this a special week\?/);
    await click('[data-type="special"]');
    assert.match(await text('.nwC'), /Already in the calendar: Family dinner Thu 18:00/);
    await click('[data-lf="nwNone"]');
    assert.match(await text('.nwC'), /Gifts\s+1 h 30 min, before Thu 24\.12\./);
    await click('.nwCh:has-text("Gifts")'); await click('.nwC .nwA.pri');
    await h.takeAll();
    const gift = (await ops()).find(o => /Gifts/.test(o.name));
    assert.ok(gift.e < at('2026-12-24', 0));
    assert.equal((await ops()).filter(o => o.goalId === 'gym').length, 2, 'the minimum');
    // exam, holiday and recovery can be kept as a life mode
    await h.T('nwGoTo("week")'); await click('[data-type="holiday"]'); await h.T('nwGoTo("week")'); await h.go();
    await click('[data-lf="nwKeepMode"]'); await click('[data-lf="lfModeStore"]');
    const m = (await h.docs())._life_2027.modes.find(x => x.kind === 'holiday');
    assert.deepStrictEqual([m.from, m.to], ['2026-12-21', '2026-12-27']);
  });
};

const meals = () => open(seed(['gym'], { '_mw_2027-W14': { slots: {}, extra: [{ n: 'milk', q: 1, u: 'l' }, { n: 'bread' }], batches: { b1: { name: 'Lentil soup', portions: 3, d: '2027-04-08' } } } }), async h => {
  const { text, click, ops, docs, go } = h;
  await click('[data-way="guided"]');
  for (let i = 0; i < 9 && !await h.count('[data-lf="nwMeals"]'); i++) await click('.nwC .nwA.pri');
  assert.match(await text('.nwC'), /1 meal to cook and one trip for 2 items/);
  await click('[data-lf="nwMeals"]');
  const [shop, cook] = ['shop', 'cook'].map(k => ops().then(l => l.find(o => o.kind === k)));
  assert.ok((await shop).e <= (await cook).s, 'shopping first');
  assert.equal(new Date((await cook).s).toDateString(), 'Thu Apr 08 2027', 'on the day chosen in the meal plan');
  await h.takeAll(); await h.apply();
  const id = (await docs())['_mw_2027-W14'].batches.b1.eventId;
  assert.ok((await h.all()).some(e => e.id === id));
  await click('[data-lf="nwTakeBack"]'); await go(3000);
  assert.equal((await docs())['_mw_2027-W14'].batches.b1.eventId, null);
});

const lookalike = () => {
  const s = seed(['gym']);
  s.events.p.push(ev('own', 'Gym', '2027-04-06', 18, 19));
  return open(s, async h => {
    const { text, click } = h;
    await h.T('nwGoTo("goal:gym")'); await h.go();
    await click('[data-lf="nwCount"]');
    assert.match(await text('.nwC'), /1 of 3/);
    assert.equal((await h.written()).length, 0);
    assert.ok((await h.sessions()).some(([k, v]) => k === 'b_own' && v.g === 'gym'));
  });
};

const modes = () => {
  const s = seed(['gym']);
  s.events.u.push(allDay('x', 'Exam week', '2027-05-10', '2027-05-15'));
  s.events.p.push(ev('t1', 'Trip <i> (Tag 1/2)', '2027-04-17', 8, 20), ev('t2', 'Trip <i> (Tag 2/2)', '2027-04-18', 8, 20));
  return open(s, async h => {
    const { page, go, T, text, click, docs, count } = h;
    await click('.nwPill'); await click('[data-lf="nwKindModes"]'); await go(500);
    assert.match(await text('#lfModeL'), /Exam period[\s\S]*25\.1\.–7\.2\. · over · Winter exams[\s\S]*Holiday/);
    assert.match(await text('#lfModeI'), /Trip <i>\s+17\.4\.–18\.4\.[\s\S]*Exam week\s+10\.5\.–14\.5\./);
    await click('[data-lf="lfModeUse"][data-kind="exam"]');
    assert.equal(await page.inputValue('#lfModeN'), 'Exam week');
    await click('[data-lf="lfModeStore"]');
    let list = (await docs())._life_2027.modes;
    assert.deepStrictEqual(list.map(m => [m.kind, m.from, m.to]), [['exam', '2027-01-25', '2027-02-07'], ['exam', '2027-05-10', '2027-05-14'], ['holiday', '2027-05-24', '2027-05-30']]);
    assert.equal(await count('#lfModeI li'), 1, 'covered proposals are gone');
    // edit, a wrong range, remove, undo
    await click('#lfModeL li:nth-child(3) [data-lf="lfModeEdit"]');
    await T('$("lfModeB").value = "2027-05-01"'); await click('[data-lf="lfModeStore"]');
    assert.match(await text('#lfModeE'), /before the first/);
    await T('$("lfModeB").value = "2027-06-02"'); await click('.lfRd label:has(input[value="recovery"])');
    assert.match(await text('#lfModeT'), /minimum/);
    await click('[data-lf="lfModeStore"]');
    list = (await docs())._life_2027.modes;
    assert.deepStrictEqual([list.length, list[2].id, list[2].kind, list[2].to], [3, 'm2', 'recovery', '2027-06-02']);
    await click('#lfModeL li:nth-child(1) [data-lf="lfModeRemove"]');
    assert.equal((await docs())._life_2027.modes.length, 2);
    await T('undoFn()'); await go(500);
    assert.equal((await docs())._life_2027.modes.length, 3);
    await page.keyboard.press('Escape');
    // a mode over the week is known: it is the suggestion, and the targets follow it
    await T('lfModeSave({kind:"recovery",from:"2027-04-01",to:"2027-04-20"})'); await go(800);
    assert.match(await text('.nwPill'), /Recovery week/);
    await T('nwGoTo("goal:gym")'); await go();
    assert.match(await text('.nwC'), /2 still to plan/);
  });
};

const proposal = () => open(seed(['gym']), async h => {
  const { page, go, T, text, click, count } = h;
  await T('lfGo("dash")'); await go();
  const s = at('2027-04-07', 18), pop = async (a = s) => {
    await T(`(() => { const b = document.createElement("button"); b.id = "tryIt"; b.textContent = "x"; Object.assign(b.dataset, { lf: "schedule", goal: "gym", s: ${a}, e: ${a + 36e5} }); document.querySelector("#life .lfTop").append(b); })()`);
    await click('#tryIt');
  };
  await pop();
  assert.match(await text('#lfPop'), /Go to the gym\s+Wed 7\.4\. 18:00–19:00/);
  assert.equal((await h.written()).length, 0);
  await click('[data-lf="nwBook"]'); await go(1000);
  assert.equal((await h.written()).length, 1);
  assert.equal((await h.sessions()).filter(([, v]) => v.s === s).length, 1);
  await page.click('#tUndo'); await go(1000);
  assert.equal((await h.sessions()).filter(([, v]) => v.s === s).length, 0);
  assert.equal((await h.all()).filter(e => e.summary === 'Go to the gym').length, 2);
  // taken in the meantime
  await page.evaluate(([a, b]) => window.__events.t.push({ id: 'late', summary: 'Extra lesson', start: { dateTime: a }, end: { dateTime: b } }), [iso('2027-04-07', 18, 30), iso('2027-04-07', 20)]);
  await T('document.getElementById("tryIt")?.remove()'); await pop(); await click('[data-lf="nwBook"]'); await go(800);
  assert.match(await text('#nwBe'), /“Extra lesson” is there now/);
  // another time, through the planner
  await click('[data-lf="nwBookElse"]'); await go(1500);
  assert.match(await text('#plSum, #pdlg'), /Another time for/);
  assert.match(await text('#plSum'), /Google calendar “Privat”/);
  await click('#pOk'); await go(1500);
  assert.equal(await count('#pdlg[open]'), 0);
  assert.equal((await h.all()).filter(e => e.summary === 'Go to the gym').length, 3);
  // LF_ACT.planweek with a week
  await T('LF_ACT.planweek({dataset:{week:"2027-04-12"}})'); await go(800);
  assert.match(await text('#nwCalP .pnh'), /12\.–18\.4\./);
});

(async () => {
  const all = { flow, trip, tripLater, auto, self, keys, fill, dragDays, morning, replan, nothing, undoAndOver, resume, sentences, withAi, conflicts, failures, known, restLater, offline, grid, newYear, clockChange, christmas, meals, lookalike, modes, proposal };
  for (const [name, test] of Object.entries(all)) if (!process.argv[2] || name === process.argv[2]) { await test(); console.log('ok ' + name); }
})().catch(app.die);
