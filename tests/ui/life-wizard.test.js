// Life questionnaire and "What if": the path, the draft, saving in one go, a second run, the weekly balance, scenarios.
const assert = require('assert'), app = require('./harness.js');
const { failNthWrite } = require('./util.js'), { spring, december } = require('./life-seed.js');

const open = (seed, fn, extra = {}) => app(seed.docs || {}, async ctx => {
  const { page, go, docs, T } = ctx;
  await go(1000);
  const x = { ...ctx,
    text: sel => page.locator(sel).innerText(),
    click: async sel => { await page.click(sel); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(500); },
    key: async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await go(60); } },
    at: () => page.locator('#lfWzQ').getAttribute('data-q'),
    pick: async v => { await page.click(`.lfzO[data-v="${v}"]`); await go(60); },
    goals: async () => Object.entries(await docs()).filter(([k]) => k.startsWith('_lg_')).map(([k, v]) => ({ id: k.slice(4), ...v })),
    life: async () => Object.keys(await docs()).filter(k => /^_l/.test(k)),
    start: async () => { await T('LF_ACT.wizard()'); await go(400); },
    undo: async () => { await page.click('#tUndo'); await go(700); } };
  await fn(x);
}, { now: seed.now, events: seed.events, hash: '#life', ...extra });
const empty = { now: december.now };
/* look back skipped, areas ticked by their number, first question on screen */
const upTo = async ({ start, click, key }, areas) => { await start(); await click('[data-lf="wzSkip"]'); await key(...areas, 'Enter'); };

/* five areas with the mouse only; counts the clicks */
const fiveAreas = () => open(empty, async x => {
  const { page, start, at, text, click, goals, docs, calls, go } = x;
  await start();
  let n = 0;
  const c = async sel => { n++; await page.click(sel); await go(80); };
  await c('[data-lf="wzSkip"]');
  for (const a of ['fitness', 'reading', 'food', 'study', 'finance']) await c(`.lfzO[data-v="${a}"]`);
  await c('[data-lf="wzNext"]');
  const answers = { gym: 3, gymMin: 60, sport: 1, readDays: 5, readMin: 20, books: 24, balanced: 7, home: 5, cook: 1, study: 10, studyMin: 90, saving: 5000 };
  const seen = [];
  for (let i = 0; i < 30 && (await at()) !== 'summary'; i++) {
    const q = await at(); seen.push(q);
    if (answers[q]) await c(`.lfzO[data-v="${answers[q]}"]`);
    else if (q === 'track') await c('[data-lf="wzNa"]');
    else if (q === 'when') await c('.lfzO >> nth=2');
    else await c('[data-lf="wzNext"]');
  }
  assert.deepStrictEqual(seen, ['gym', 'gymMin', 'sport', 'readDays', 'readMin', 'books', 'balanced', 'home', 'cook', 'study', 'studyMin',
    'saving', 'track', 'when', 'cues', 'capacity', 'modes', 'notify'], 'no question for an area that was not chosen, no follow-up without need');
  assert.ok(n <= 25, n + ' clicks up to the summary');
  assert.equal((await goals()).length, 0, 'nothing is stored before Start');
  await click('[data-lf="wzSave"]');
  const all = await goals(), of = q => all.find(g => g.q === q), d = await docs();
  assert.equal(all.length, 9);
  const has = (q, want) => assert.deepStrictEqual(Object.fromEntries(Object.keys(want).map(k => [k, of(q)[k]])), want, q);
  has('gym', { kind: 'rhythm', area: 'fitness', unit: 'sessions', min: 2, std: 3, stretch: 4, level: 'std', minutes: 60, ramp: true, from: '2027-01-01', to: '2027-12-31', cat: 'Privat' });
  has('readDays', { kind: 'rhythm', distinct: true, unit: 'days', std: 5, minutes: 20 });
  has('books', { kind: 'total', target: 24, unit: 'books', minutesPer: undefined });
  has('balanced', { kind: 'rhythm', source: { type: 'meals', match: 'balanced' }, minutes: 0, std: 7 });
  has('home', { source: { type: 'meals', match: 'home' }, minutes: 0 });
  has('cook', { source: { type: 'meals', match: 'prep' }, minutes: 60 });
  has('study', { unit: 'h', source: { type: 'time', cat: 'Uni' }, std: 10, minutes: 90, cat: 'Uni' });
  has('saving', { kind: 'total', unit: '€', target: 5000 });
  const p = d._life_2027;
  assert.deepStrictEqual([p.year, p.started, p.meals, p.planDay, p.prefs], [2027, '2027-01-01', true, 0, { days: [], from: 17, to: 21 }]);
  assert.deepStrictEqual([p.capacity.sleep, p.capacity.daily, p.capacity.buffer], [8, 3, 0.15]);
  assert.deepStrictEqual([p.notify.level, p.notify.max, p.notify.quietFrom, p.notify.quietTo], ['balanced', 3, 21, 8]);
  assert.ok(!all.some(g => 'title' in g || 'id' in g && g.id === g.q), 'no title, own ids');
  const writes = (await calls()).filter(([t]) => /create|update|delete/.test(t));
  assert.equal(writes.length, 0, 'nothing in the calendar');
  assert.match(await text('#life'), /Go to the gym/);
  await x.undo();
  assert.deepStrictEqual(await x.life(), [], 'undo takes everything back');
  await start();
  assert.match(await text('#lfWzQ'), /Your plan/, 'and the answers are there again');
});

const branches = () => open(empty, async x => {
  const { page, click, key, at, text, T, pick } = x;
  await upTo(x, ['1', '2']);
  assert.equal(await at(), 'gym');
  // no gym: no question about its length
  await click('[data-lf="wzNa"]');
  assert.equal(await at(), 'sport');
  await key('ArrowLeft');
  await pick(3); await pick(75); await key('2', '5');
  assert.equal(await at(), 'readMin');
  // back to the first answer: the later ones stay
  await key('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  assert.equal(await at(), 'gym');
  assert.equal(await page.locator('.lfzO[aria-pressed="true"]').getAttribute('data-v'), '3');
  await pick(4);
  assert.match(await text('#lfWzSide'), /Go to the gym[^]*4 sessions a week, 75 min each[^]*Other sport/);
  assert.equal(await T('lfWz.ans.readDays'), 5);
  // a value of one's own; nonsense and too much are refused
  await key('c');
  await page.fill('#lfWzOther', 'abc'); await key('Enter');
  assert.match(await text('#lfWzE'), /number/);
  await page.fill('#lfWzOther', '999'); await key('Enter');
  assert.match(await text('#lfWzE'), /At most 300/);
  await page.fill('#lfWzOther', '50'); await key('Enter');
  assert.equal(await T('lfWz.ans.gymMin'), 50);
  assert.equal(await at(), 'sport');
  await key('ArrowLeft');
  assert.match(await text('.lfzO[aria-pressed="true"]'), /50/);
  // the second click of a double click does not answer the next question
  await T('lfWzTo("gym")');
  await page.dblclick('.lfzO[data-v="2"]');
  assert.equal(await at(), 'gymMin');
  // skip leaves the goal out and offers it on the summary
  await T('lfWzTo("sport")'); await click('[data-lf="wzSkip"]');
  await T('lfWzTo("summary")');
  assert.match(await text('#lfWzQ'), /And other sport\?\s+skipped/);
  // an area taken away takes its goals along, but not the answers
  await T('lfWzTo("areas")'); await key('1');
  assert.ok(!/gym/.test(await text('#lfWzSide')));
  await key('1');
  assert.match(await text('#lfWzSide'), /Go to the gym/);
});

const reload = () => open(empty, async x => {
  const { page, go, at, text, key, T, start, click } = x;
  await upTo(x, ['1']);
  await key('3');
  assert.equal(await at(), 'gymMin');
  await page.reload(); await go(1500);
  await start();
  assert.equal(await at(), 'gymMin', 'goes on where it was');
  assert.match(await text('#lfWzSide'), /3 sessions a week/);
  await click('[data-lf="wzOver"]');
  await click('#lfAskDlg [data-lf="close"]');
  assert.equal(await T('lfWz.ans.gym'), 3, 'only after a yes');
  await click('[data-lf="wzOver"]'); await click('[data-lf="askYes"]');
  await page.waitForSelector('#lfWzQ[data-q="look"]');   // the dialog's close event does not follow the fake clock
  assert.equal(await T('lfWz.ans.gym'), undefined);
}, { persist: true });

const keyboardOnly = () => open(empty, async x => {
  const { page, key, at, start, goals, go, docs } = x;
  await start();
  await page.keyboard.type('Regular training'); await key('Enter', 'Tab', 'Tab');
  await page.keyboard.type('steady'); await key('Enter');
  assert.equal(await at(), 'areas');
  await key('1', '6', 'ArrowRight');
  await key('3', '2', 'ArrowDown', 'ArrowDown', 'Enter');   // gym 3, 60 min, sport: second answer by arrows
  assert.equal(await at(), 'saving');
  await key('3', '3', '1');                                 // 5,000; spending and net worth; 100 a month
  assert.equal(await at(), 'worth');
  await page.keyboard.type('2000'); await key('Tab'); await page.keyboard.type('1000'); await key('Enter');
  assert.equal(await at(), 'worth', 'a target below today is refused');
  await page.fill('#lfWzB', '6.500'); await key('Enter');
  assert.equal(await at(), 'when');
  await key('4');
  assert.equal(await at(), 'cues');
  await key('Enter'); await key('Enter'); await key('Enter');
  assert.equal(await at(), 'notify');
  await key('3', 'Enter');
  assert.equal(await at(), 'summary');
  await page.focus('[data-lf="wzSave"]'); await key('Enter'); await go(700);
  const all = await goals(), d = await docs();
  assert.deepStrictEqual(all.map(g => g.q).sort(), ['gym', 'saving', 'spend', 'sport', 'worth']);
  const worth = all.find(g => g.q === 'worth');
  assert.deepStrictEqual([worth.balance, worth.start, worth.target, worth.kind], [true, 2000, 6500, 'total']);
  assert.deepStrictEqual([d._life_2027.look.good, d._life_2027.look.word, d._life_2027.notify.max], ['Regular training', 'steady', 5]);
});

const failure = () => open(empty, async x => {
  const { page, key, T, text, click, life } = x;
  await upTo(x, ['1', '2', '6']);
  await key('3', '2', '2', '5', '3', '2', '2');
  await T('lfWzTo("summary")');
  await failNthWrite(page, 3);
  await click('[data-lf="wzSave"]');
  assert.match(await text('#lfWzErr'), /Not saved, and nothing was changed/);
  assert.deepStrictEqual(await life(), [], 'what was written before the failure is taken back');
  assert.ok(await page.locator('#lfWzDlg').isVisible());
  assert.ok(await page.evaluate(() => localStorage.getItem('todo-life-draft-2027')));
  await click('[data-lf="wzSave"]');
  assert.equal((await life()).filter(k => k.startsWith('_lg_')).length, 5, 'the second try stores everything once');
  assert.equal(await page.evaluate(() => localStorage.getItem('todo-life-draft-2027')), null);
});

/* an existing plan: what was not touched stays as it is, changes keep their history */
/* failure of the connection: neither the write nor taking it back works; the next try adds nothing twice */
const offline = () => open(empty, async x => {
  const { page, T, click, goals, text } = x;
  await x.start();
  await T('lfWz.own.push({ key: "o:own1", name: "Chess", area: "private", n: 1, minutes: 60 }), lfWz.ans.areas = ["fitness", "private"], lfWz.ans.gym = 3, lfWzTo("summary")');
  await page.evaluate(() => { let i = 0; window.__dbFail = () => ++i > 2; });
  await click('[data-lf="wzSave"]');
  assert.match(await text('#lfWzErr'), /Not saved/);
  assert.equal((await goals()).length, 2);
  await page.evaluate(() => { window.__dbFail = () => false; window.__emit(); }); await x.go(400);
  await click('[data-lf="wzSave"]');
  assert.deepStrictEqual((await goals()).map(g => g.name).sort(), ['Chess', 'Go to the gym']);
  assert.ok((await x.docs())._life_2027, 'the second try stored the plan');
});
/* a draft left open for a while does not undo what was changed elsewhere since */
const oldDraft = () => open(spring, async x => {
  const { page, T, go, click, docs, goals, start } = x;
  await start();
  await T('lfWzTo("saving")'); await x.pick(5000);
  await T('$("lfWzDlg").close()');
  await T('lfSavePlan(2027, { modes: [...lfPlan(2027).modes, { id: "m3", kind: "exam", from: "2027-06-07", to: "2027-06-20", note: "" }], capacity: { sleep: 7, daily: 3, fixed: 38, buffer: 0.15 } })');
  await go(400);
  await start(); await T('lfWzTo("summary")'); await go();
  await click('[data-lf="wzSave"]');
  const p = (await docs())._life_2027;
  assert.deepStrictEqual([p.modes.map(m => m.id), p.capacity.sleep], [['m1', 'm2', 'm3'], 7]);
  assert.equal((await goals()).find(g => g.id === 'savings').target, 5000, 'the answer of the draft counts');
});
/* the calendar answers late: a line half typed stays */
const lateCalendar = () => open(empty, async x => {
  const { page, T, start, go } = x;
  await start();
  await page.fill('#lfWz_good', 'One'); await page.press('#lfWz_good', 'Tab');
  await page.locator('#lfWz_leave').pressSequentially('Half ty');
  await T('lfWzArrived()'); await go();
  assert.deepStrictEqual([await page.inputValue('#lfWz_good'), await page.inputValue('#lfWz_leave')], ['One', 'Half ty']);
  await page.keyboard.type('ped');
  assert.equal(await page.inputValue('#lfWz_leave'), 'Half typed');
});
const secondRun = () => open(spring, async x => {
  const { page, start, at, text, click, goals, docs, T, go } = x;
  const before = await goals();
  await start();
  assert.equal(await at(), 'summary', 'opens with the goals there are');
  assert.equal(await page.locator('.lfzSt tbody tr').count(), before.filter(g => !g.archived).length);
  await click('[data-lf="wzSave"]');
  const same = await goals();
  assert.deepStrictEqual(same, before, 'saving without a change changes no goal');

  await start();
  await T('lfWzTo("gym")');
  assert.match(await text('#lfWzQ'), /In your plan now: 3 sessions/);
  await x.pick(4); await T('lfWzTo("summary")');
  await click('[data-lf="wzDrop"][data-k="g:thesis"]');
  await click('[data-lf="wzDrop"][data-k="books"]');
  assert.match(await text('#lfWzQ'), /Finish 24 books\s+will be archived/);
  await click('[data-lf="wzKeep"][data-k="books"]');
  await page.selectOption('[data-k="level|g:evening"], [data-k="level|readDays"]', 'min'); await go();
  await click('[data-lf="wzSave"]');
  const after = await goals(), g = id => after.find(y => y.id === id);
  assert.equal(after.length, before.length, 'nothing twice');
  assert.deepStrictEqual([g('gym').min, g('gym').std, g('gym').stretch, g('gym').name, g('gym').cue], [3, 4, 5, 'Go to the gym', before.find(y => y.id === 'gym').cue]);
  assert.deepStrictEqual([g('gym').hist.length, g('gym').hist[0].at, g('gym').hist[0].std], [1, '2027-04-01', 3], 'the past keeps its target');
  assert.equal(g('thesis').archived, true, 'archived, not deleted');
  assert.ok(!g('books').archived);
  assert.equal(g('evening').level, 'min');
  assert.deepStrictEqual(g('savings'), before.find(y => y.id === 'savings'));
  assert.equal(Object.values(await docs()).filter(d => d.year === 2027).length, 1);
  await x.undo();
  assert.equal((await goals()).find(y => y.id === 'gym').std, 3);
  assert.ok(!(await goals()).find(y => y.id === 'thesis').archived);
});

const capacity = () => open(empty, async x => {
  const { page, T, text, click, key, goals, go } = x;
  await upTo(x, ['1', '2', '4', '8']);
  await key('5', '2', '3', '7', '4');           // gym 5, 60 min, sport 3, reading 7 days, 30 min
  await T('lfWzAnswer(12)'); await T('lfWzAnswer(30)'); await T('lfWzAnswer(90)'); await go();
  await key('3', '3', '3');                     // friends, hobby, evenings
  assert.equal(await x.at(), 'when'); await key('4', 'Enter');
  assert.equal(await x.at(), 'capacity');
  // without appointments in the calendar the figure is named a guess
  assert.match(await text('#lfWzQ'), /only a guess/);
  await page.fill('[data-k="cap.fixed"][data-fid]', '40'); await key('Enter');
  const over = await T('lfWzBalance(lfWz)');
  assert.ok(over.over && over.fixes.length > 1);
  assert.equal(over.sleepH + over.dailyH + over.fixedH + over.bufferH + over.goalsH + over.left | 0, 168, 'the parts add up to the week');
  assert.match(await text('.lfzFix h4'), /more than a week has/);
  await click('.lfzFix li [data-lf="wzFix"]');
  const one = await T('lfWzBalance(lfWz)');
  assert.ok(Math.abs(one.left - over.left - over.fixes[0].saves) < 0.02, 'saves what it says');
  await click('[data-lf="wzFixAll"], [data-lf="wzFix"]');
  assert.ok(!(await T('lfWzBalance(lfWz)')).over, 'fits after all fixes');
  // more than five routines: the least important start later
  await click('[data-lf="wzLater"]');
  assert.match(await text('.lfzFix'), /from 1\.1\.[^]*from 1\.2\./);
  await T('lfWzEdit({ gym: { name: "Lift" } })');
  await click('[data-lf="wzFixBack"]');
  assert.equal(await T('lfWz.edits.gym.name'), 'Lift', 'a name typed after the fix stays');
  assert.equal((await T('lfWzBalance(lfWz)')).left, over.left);
  await click('[data-lf="wzLater"]');
  await T('lfWzTo("summary")'); await go();
  assert.ok(await page.evaluate(() => { const b = document.querySelector('#lfWzQ'); return b.scrollWidth <= b.clientWidth; }), 'the summary fits the width');
  // typing a number and clicking Start at once stores the typed number
  await page.fill('.lfzSt [data-k="amount|gym"][data-fid]', '4');
  await click('[data-lf="wzSave"]');
  const all = await goals();
  assert.equal(all.find(g => g.q === 'gym').std, 4);
  assert.ok(all.filter(g => g.kind === 'rhythm' && g.from === '2027-01-01').length <= 5);
  assert.ok(all.some(g => g.from === '2027-02-01'));
  assert.equal(all.find(g => g.q === 'books').minutesPer, undefined, 'reading days carry the time');
}, { viewport: { width: 1280, height: 720 } });

const calendarAndOwn = () => open(empty, async x => {
  const { page, T, text, click, key, goals, go } = x;
  await upTo(x, ['2', '4']);
  await click('[data-lf="wzNa"]');
  await T('lfWzAnswer(12)');
  assert.match(await text('#lfWzSide'), /1\.4 h/, 'books alone cost their own time');
  await T('lfWzTo("capacity")'); await go(300);
  assert.match(await text('#lfWzQ'), /10, 0, 20, 0 h in the next four weeks. The two fullest give 15 h/);
  await T('lfWzTo("summary")');
  await click('[data-lf="wzOwn"][data-steps]');
  await page.fill('#lfWzOt', 'Finish the <b>paper</b>');
  await page.fill('.lfzSe .t >> nth=0', 'Outline'); await page.fill('.lfzSe .eud >> nth=0', '1.3.2027'); await page.locator('.lfzSe .eud >> nth=0').dispatchEvent('change');
  await page.fill('.lfzSe .t >> nth=1', 'Hand in');
  await click('[data-lf="wzOwnAdd"]');
  await click('[data-lf="wzOwn"] >> nth=0');
  await page.fill('#lfWzOt', 'Learn chess'); await click('[data-lf="wzOwnAdd"]');
  assert.equal(await page.locator('#lfWzDlg td b').count(), 0, 'typed text is never HTML');
  await click('[data-lf="wzSave"]');
  const all = await goals(), steps = all.find(g => g.kind === 'steps');
  assert.deepStrictEqual([steps.name, steps.to, steps.steps.map(s => [s.t, s.due, s.done])], ['Finish the <b>paper</b>', '2027-03-01', [['Outline', '2027-03-01', false], ['Hand in', null, false]]]);
  assert.ok(all.some(g => g.name === 'Learn chess' && g.std === 1 && g.kind === 'rhythm'));
  assert.equal(all.find(g => g.q === 'books').minutesPer, 360);
}, { events: { u: [ev('a', '2026-12-28', 8, 18), ev('b', '2027-01-11', 8, 18), ev('c', '2027-01-13', 8, 18), { ...ev('d', '2027-01-14', 8, 18), transparency: 'transparent' }] } });
const ev = (id, d, a, b) => ({ id, summary: 'Sample class', start: { dateTime: `${d}T${String(a).padStart(2, '0')}:00:00+01:00` }, end: { dateTime: `${d}T${b}:00:00+01:00` } });

/* ---------- What if ---------- */
const scenario = () => open(spring, async x => {
  const { page, T, text, click, goals, go, undo } = x;
  for (const id of ['savings', 'gym', 'books', 'evening', 'run']) {
    await T(`lfGo("sim","${id}")`); await go();
    const [sim, stats] = await T('(c => [c.sim, c.stats])(lfWiCalc(lfWiGoal()))');
    assert.equal(sim.forecast, stats.forecast, id + ': unchanged, the same forecast as everywhere');
    assert.equal(sim.need, stats.need); assert.equal(sim.finish, stats.finish);
    assert.ok(await page.locator('[data-lf="wiApply"]').isDisabled());
  }
  await T('lfGo("sim","savings")'); await go(400);
  const before = (await goals()).find(g => g.id === 'savings');
  // moving the slider changes the result, and the slider itself is not replaced
  await page.evaluate(() => { const r = document.querySelector('[data-wi="amount"]'); r.mark = 1; r.value = 400; r.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.ok(await page.evaluate(() => document.querySelector('[data-wi="amount"]').mark === 1));
  assert.match(await text('.lfwiT'), /Projected €4,1\d\d by 31\.12\., €1\d\d above the target; needed: €385 a month\.\s+With €400 a month\. Your pace now is €163 a month/);
  await click('[data-lf="wiSet"][data-k="target"][data-by="100"]');
  assert.equal(await page.inputValue('input[data-k="target"]'), '4,100');
  await click('[data-lf="wiEnd"][data-by="1"]');
  assert.match(await text('.lfwiT'), /by 31\.1\.2028/);
  await click('[name="wiFrom"][value="monday"] + span');
  await click('[data-lf="wiApply"]');
  let g = (await goals()).find(y => y.id === 'savings');
  assert.deepStrictEqual([g.target, g.to, g.catchUp.n, g.catchUp.per], [4100, '2028-01-31', 400, 'month']);
  assert.deepStrictEqual([g.hist.length, g.hist[0].at, g.hist[0].target], [1, '2027-04-05', 4000]);
  assert.ok(await page.locator('[data-lf="wiReset"]').isDisabled(), 'the controls start again');
  await undo();
  g = (await goals()).find(y => y.id === 'savings');
  assert.deepStrictEqual([g.target, g.to, g.catchUp ?? null, g.hist ?? null], [before.target, before.to, null, null]);

  // typed value and reset
  await page.fill('input[data-k="amount"]', '500'); await page.keyboard.press('Enter'); await page.locator('input[data-k="amount"]').blur(); await go(300);
  assert.match(await text('.lfwiT'), /With €500 a month/);
  await click('[data-lf="wiReset"]');
  assert.equal(await page.inputValue('input[data-k="amount"]'), '163');

  // a routine: another level, or another amount
  await T('lfGo("sim","gym")'); await go(400);
  await click('[name="wiLevel"][value="stretch"] + span');
  assert.match(await text('.lfwiT'), /With 4 sessions a week/);
  await click('[data-lf="wiApply"]');
  assert.equal((await goals()).find(y => y.id === 'gym').level, 'stretch');
  await undo();
  await T('lfGo("sim","paper")'); await go(400);
  assert.match(await text('.lfwiT'), /no forecast for a goal made of steps/);
  assert.equal(await page.locator('[data-lf="wiApply"]').count(), 0);
  await T('lfGo("sim","eatout")'); await go(400);
  assert.match(await text('.lfwiT'), /would have kept 2 of 3 months/);
  await T('lfGo("sim","cook")'); await go(400);
  assert.match(await text('.lfwiT'), /too few entries for a pace of your own yet/);
});

const levels = () => open(spring, async x => {
  const { page, T, text, click, goals, undo, go } = x;
  await T('lfGo("sim")'); await go(400);
  const left = () => T('lfCapacity(lfWiGoals().map(lfNowGoal), lfWiCap(), {levels: lfWiLv}).left');
  const was = await left();
  await click('[data-lfc="wiLv"][data-id="gym"][value="stretch"] + span');
  await click('[data-lfc="wiLv"][data-id="run"][value="min"] + span');
  assert.ok(Math.abs(await left() - (was - 1 + 0.75)) < 0.01);
  assert.match(await text('[data-lf="wiLvApply"]'), /Change weekly targets \(2\)/);
  await failNthWrite(page, 2);
  await click('[data-lf="wiLvApply"]');
  assert.equal((await goals()).find(g => g.id === 'gym').level, 'std', 'all or nothing');
  await click('[data-lf="wiLvApply"]');
  let g = await goals();
  assert.deepStrictEqual(['gym', 'run'].map(id => g.find(y => y.id === id).level), ['stretch', 'min']);
  await undo();
  g = await goals();
  assert.deepStrictEqual(['gym', 'run'].map(id => g.find(y => y.id === id).level), ['std', 'std']);
  // too full: fixes to try
  const plan = (await x.docs())._life_2027;
  await page.evaluate(p => { window.__docs.set('_life_2027', { ...p, capacity: { ...p.capacity, fixed: 78 } }); window.__emit(); }, plan); await go(500);
  assert.match(await text('.lfwiB'), /more than a week has/);
  await click('[data-lf="wiFix"]');
  assert.ok(await page.locator('[data-lf="wiLvApply"]').isEnabled());
});

const early = () => open(december, async x => {
  const { T, text, click, goals, go } = x;
  await T('lfGo("sim","savings")'); await go(400);
  assert.match(await text('.lfwiT'), /Projected €4,000 by 31\.12\., right on the target; needed: €333 a month[^]*no pace of your own yet[^]*€333 a month/);
  await click('[data-lf="wiSet"][data-k="target"][data-by="100"]');
  await click('[data-lf="wiApply"]');
  const g = (await goals()).find(y => y.id === 'savings');
  assert.deepStrictEqual([g.target, g.hist ?? null], [4100, null], 'before the start a change leaves no earlier version');
});

(async () => {
  const all = { fiveAreas, branches, reload, keyboardOnly, failure, offline, oldDraft, lateCalendar, secondRun, capacity, calendarAndOwn, scenario, levels, early };
  for (const [name, f] of Object.entries(all)) {
    if (process.argv[2] && name !== process.argv[2]) continue;
    try { await f(); console.log('ok ' + name); } catch (e) { console.log('FAILED ' + name + '\n' + (e.stack || e).toString().slice(0, 900)); process.exitCode = 1; }
  }
})();
