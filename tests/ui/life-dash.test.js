// Life tab: opening it, quick log with undo, sessions, editing with history, steps, rebalance, delete, every kind and
// state in both themes, escaping, no phone view.
const assert = require('assert'), app = require('./harness.js');
const { spring, december, goals } = require('./life-seed.js');

const open = (seed, fn, extra = {}) => app(seed.docs || {}, async ctx => {
  const { page, go, docs } = ctx;
  await go(1000);
  await fn({ ...ctx,
    text: sel => page.locator(sel).innerText(),
    click: async sel => { await page.click(sel); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(600); },
    undo: async () => { await page.click('#tUndo'); await go(600); },
    toast: () => page.locator('#tMsg').innerText(),
    goal: async id => (await docs())['_lg_' + id],
    entries: async id => Object.values(await docs()).flatMap(d => Object.entries(d)).filter(([k, v]) => /^c_/.test(k) && v && v.g === id).map(([, v]) => v),
    row: id => `#lfGoalsP tr[data-id="${id}"]` });
}, { now: seed.now, events: seed.events, hash: '#life', ...extra });

const tabAndKeys = () => open(spring, async ({ page, go, T, text, click }) => {
  assert.equal(await T('tab'), 'life', 'the address opens the tab');
  assert.match(await text('#life'), /Week 13 · Quarter 2 · 25% of the year/);
  await click('#wsNav [data-to="calendar"]');
  assert.ok(await page.locator('#life').isHidden());
  await page.keyboard.press('4'); await go();
  assert.equal(await T('tab + location.hash'), 'life#goals');
  await page.keyboard.press('ArrowRight'); await go();
  assert.equal(await T('tab'), 'life', 'arrows do nothing here');
  assert.equal(await T('LF_VIEWS.map(v => v.id).slice(0,1)[0]'), 'dash');
  // the badge comes from the function another module sets
  await T('lfSetBadge(() => 0); render()'); await go();
  assert.equal(await page.locator('#wsNav .lfBdg').count(), 0);
  await T('lfSetBadge(() => 3); render()'); await go();
  assert.equal(await text('#wsNav .lfBdg'), '3');
  // the next year can be chosen, so that it can be planned before it starts
  assert.deepStrictEqual(await page.locator('#lfYr option').allInnerTexts(), ['2027', '2028']);
  // typed numbers, German and English
  const typed = { '1.050,50': 1050.5, '1,050.50': 1050.5, '1,5': 1.5, '6.500': 6500, '6,500': 6500, '0,125': 0.125, '1.000.000': 1e6, '2 h': 2, '€20': 20, '-1.234': -1234 };
  for (const [t, n] of Object.entries(typed)) assert.equal(await T(`lfTyped(${JSON.stringify(t)})`), n, t);
  for (const t of ['1h30', 'abc', '', '1,2,3']) assert.equal(await T(`Number.isNaN(lfTyped(${JSON.stringify(t)}))`), true, t);
  // everything fits the window: the page itself does not scroll
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'no page scroll');
});

const logging = () => open(spring, async ({ page, go, T, text, click, undo, toast, entries, row, docs }) => {
  const before = (await entries('gym')).length;
  const box = await page.locator(row('run')).boundingBox();
  await click(row('gym') + ' [data-lf="quick"]');
  assert.equal((await entries('gym')).length, before + 1);
  assert.match(await toast(), /Go to the gym: \+1 session/);
  assert.match(await text(row('gym')), /2 of 3 this week/);
  assert.deepStrictEqual(await page.locator(row('run')).boundingBox(), box, 'nothing moved');
  await undo();
  assert.equal((await entries('gym')).length, before);
  assert.match(await text(row('gym')), /1 of 3 this week/);

  // another amount and day; a wrong number and a day to come are refused
  await click(row('savings') + ' [data-lf="logPop"]');
  await page.fill('#lfV', 'abc'); await click('[data-lf="log"]');
  assert.match(await text('#lfE'), /number/);
  await page.fill('#lfV', '1.020,50'); await page.fill('#lfPop .eud', '9.4.2027'); await page.locator('#lfPop .eud').dispatchEvent('change');
  await click('[data-lf="log"]');
  assert.match(await text('#lfE'), /still to come/);
  await page.fill('#lfPop .eud', '30.3.2027'); await page.locator('#lfPop .eud').dispatchEvent('change');
  await page.fill('#lfN', 'Bonus'); await page.press('#lfN', 'Enter'); await go(600);
  assert.equal(await page.locator('#lfPop').count(), 0);
  const e = (await entries('savings')).find(x => x.note === 'Bonus');
  assert.deepStrictEqual([e.d, e.v, e.src], ['2027-03-30', 1020.5, 'manual']);

  // one click on a day of this week, then taking the entry away again
  await click('.lfBr .cOpen[data-id="run"][data-d="2027-03-31"]');
  assert.ok((await entries('run')).some(x => x.d === '2027-03-31'));
  await click('.lfBr .cDone[data-id="run"][data-d="2027-03-31"]');
  await click('#lfPop [data-lf="dropEntry"]');
  assert.ok(!(await entries('run')).some(x => x.d === '2027-03-31'));

  // a planned session that is over asks once
  await click('.lfBr .cAsk'); await click('#lfPop [data-yes="1"]');
  assert.equal((await docs())['_lc_2027-03']['b_s-run1'].state, 'done');
  assert.ok((await entries('run')).some(x => x.d === '2027-03-30' && x.src === 'block'));
  await undo();
  assert.equal((await docs())['_lc_2027-03']['b_s-run1'].state, 'planned');

  // not stored: said so, nothing shown as done
  await page.evaluate(() => { window.__dbFail = () => true; });
  await click(row('gym') + ' [data-lf="quick"]');
  assert.match(await toast(), /Saving failed/);
  assert.match(await text(row('gym')), /1 of 3 this week/);
  await T('1');
});

const editing = () => open(spring, async ({ page, go, T, text, click, undo, goal }) => {
  await T('lfGo("goals","gym")'); await go(500);
  await click('[data-lf="editGoal"]');
  await click('#lfGoalDlg [data-for="lfF_std"][data-by="1"]');
  await click('#lfGoalDlg .lfAt label:last-child');
  await click('[data-lf="saveGoal"]');
  let g = await goal('gym');
  assert.equal(g.std, 4);
  assert.deepStrictEqual([g.hist[0].at, g.hist[0].std], ['2027-04-05', 3], 'the old amount is kept, the new one starts on Monday');
  assert.match(await text('#lfGoalP'), /1 of 3/, 'this week keeps its target');
  assert.match(await text('#lfHistP'), /Standard 3 sessions → 4 sessions \(still to come\)/);
  await undo();
  g = await goal('gym');
  assert.equal(g.std, 3); assert.ok(!g.hist);

  // a new goal; changing the kind while the dialog is open keeps the name and draws other fields
  await click('[data-lf="newGoal"]');
  await click('[data-lf="saveGoal"]');
  assert.match(await text('#lfGe'), /name/);
  await page.fill('#lfF_name', 'Sketch every week');
  for (const kind of ['total', 'steps', 'limit', 'rhythm', 'steps']) { await click(`#lfGoalDlg label:has(input[name="kind"][value="${kind}"])`); }
  await page.fill('.lfSe:first-child .t', 'Buy paper');
  await click('[data-lf="saveGoal"]');
  assert.match(await text('#lfGoalP'), /Sketch every week/);
  assert.match(await text('#lfStepsP'), /Buy paper/);
  // what changed elsewhere while the dialog was open stays
  await T('lfGoalForm("paper")'); await page.fill('#lfF_name', 'The paper');
  await T('lfStepToggle("paper", "p3")'); await go(300);
  await click('[data-lf="saveGoal"]');
  g = await goal('paper');
  assert.deepStrictEqual([g.name, g.steps.find(s => s.id === 'p3').done], ['The paper', true]);
  // typing is not lost when data arrives in the background
  await click('[data-lf="newGoal"]');
  await page.fill('#lfF_name', 'Half typed');
  await page.evaluate(() => window.__emit()); await go(300);
  assert.equal(await page.inputValue('#lfF_name'), 'Half typed');
});

const stepsWaysDelete = () => open(spring, async ({ page, go, T, text, click, undo, goal, entries, row }) => {
  await click(row('paper') + ' [data-lf="step"]');
  assert.ok((await goal('paper')).steps.find(s => s.id === 'p3').done);
  assert.match(await text(row('paper')), /On track/);
  await undo();
  assert.match(await text(row('paper')), /1 step overdue/);

  await click('#lfInsP [data-lf="insGo"][data-key*="savings"]');
  assert.match(await text('#lfWaysP'), /Catch up[\s\S]*€385 a month[\s\S]*More time[\s\S]*Lower the target[\s\S]*€2,000[\s\S]*Then: on track/);
  await click('[data-way="lower"]');
  let g = await goal('savings');
  assert.deepStrictEqual([g.target, g.hist[0].target], [2000, 4000]);
  assert.equal(await page.locator('#lfWaysP').count(), 0, 'nothing left to rebalance');
  await undo();
  await click('[data-way="extend"]');
  assert.equal((await goal('savings')).to, '2029-01-04');
  await undo();
  await click('[data-way="catch"]');
  g = await goal('savings');
  assert.deepStrictEqual([g.catchUp.per, g.catchUp.n, g.target], ['month', 385, 4000]);
  await T('lfGo("dash")'); await go();
  assert.match(await text(row('savings')), /Catching up: •••• a month/, 'amounts are hidden in the list');
  assert.doesNotMatch(await page.locator('#lfGoalsP').innerHTML(), /(?<!\+)€\d/, 'not even in a tooltip');
  await T('wsChange({ money: true })'); await go(600);
  assert.match(await text(row('savings')), /Catching up: €385 a month/);

  await T('lfGo("goals","books")'); await go();
  await click('[data-lf="editEntry"] >> nth=0'); await page.fill('#lfV', '2');
  await page.fill('#lfPop .eud', '30.12.2026'); await page.locator('#lfPop .eud').dispatchEvent('change'); await click('[data-lf="saveEntry"]');
  assert.match(await text('#lfE'), /goal runs from/, 'a day that would not count is refused');
  await page.fill('#lfPop .eud', '30.3.2027'); await page.locator('#lfPop .eud').dispatchEvent('change'); await click('[data-lf="saveEntry"]');
  assert.equal((await entries('books')).find(e => e.d === '2027-03-30').v, 2);
  await click('[data-lf="goalMore"]'); await click('#lfPop [data-lf="delGoal"]'); await click('#lfAskDlg [data-lf="close"] >> nth=1');
  assert.ok(await goal('books'), 'cancel keeps it');
  await click('[data-lf="goalMore"]'); await click('#lfPop [data-lf="delGoal"]'); await click('[data-lf="askYes"]');
  assert.equal(await goal('books'), undefined);
  assert.equal((await entries('books')).length, 0);
  await undo();
  assert.ok(await goal('books')); assert.equal((await entries('books')).length, 8);
  await click('[data-lf="goalMore"]'); await click('#lfPop [data-lf="archive"]');
  assert.ok((await page.locator('#lfListP details .lfLi').count()) >= 2);
});

/* every goal and state, with names that would be dangerous as HTML */
const evil = '<img src=x onerror="window.__evil=1">"\'&';
const everything = colorScheme => open({ ...spring, docs: {
  ...spring.docs,
  ...Object.fromEntries(Object.keys(goals).map(id => ['_lg_' + id, { ...spring.docs['_lg_' + id], name: evil + id, cue: evil, unit: spring.docs['_lg_' + id].unit }])),
  _lg_balance: { name: 'Balance ' + evil, area: 'finance', kind: 'total', balance: true, unit: '€', start: 500, target: 2000, from: '2027-01-01', to: '2027-12-31' },
  _lg_over: { name: 'Over ' + evil, area: 'finance', kind: 'limit', period: 'week', unit: evil, target: 10, from: '2027-01-01', to: '2027-12-31' },
  _lg_odd: { name: '', area: evil, kind: 'steps', steps: [{ id: evil, t: evil, due: null }], from: '2027-01-01', to: '2027-12-31' },
  '_lc_2027-05': { c_x: { g: 'over', d: '2027-04-01', v: 25, note: evil, at: 1, src: 'manual' }, c_y: { g: 'balance', d: '2027-03-20', v: 900, at: 1, src: 'manual' } },
} }, async ({ page, go, T, text }) => {
  const dash = await text('#life');
  for (const word of ['On track', 'days ahead', 'behind', 'overdue', 'No entries yet', 'Reached', 'Starts 15.5.', 'Within the limit', ' over', 'New balance', 'from logged time'])
    assert.ok(dash.includes(word), 'dashboard shows ' + word);
  for (const id of [...Object.keys(goals), 'balance', 'over', 'odd']) {
    await T(`lfGo("goals","${id}")`); await go(200);
    if (id !== 'odd') assert.ok((await text('#lfGoalP')).includes(id === 'balance' ? 'Balance <img' : id === 'over' ? 'Over <img' : evil + id), id);
    const chart = page.locator('.lfCh .bx');
    if (await chart.count()) { await chart.hover(); assert.ok((await text('#lfTip')).length > 4, 'values on hover: ' + id); }
    await T(`lfGoalForm("${id}")`); await go(100);
    await T('$("lfGoalDlg").close()');
  }
  // small limits rise by one, a finished routine offers no way back, a balance under its start stays in the chart
  assert.equal(await T('lfWays({ ...lfGoal("over"), area: "food" }, lfStatsOf("over")).find(w => w.id === "raise").next.target'), 44);
  assert.equal(await T('lfWays({ ...lfGoal("run"), to: "2027-03-20" }, { ...lfStatsOf("run"), state: "behind" }).length'), 0);
  assert.ok(await T('(() => { const h = lfLines("t", { from: "2027-01-01", to: "2027-12-31", today: "2027-04-01", plan: [{ d: "2027-01-01", v: 500 }, { d: "2027-12-31", v: 2000 }], value: [{ d: "2027-01-01", v: 500 }, { d: "2027-04-01", v: 200 }], fmt: String, label: "" }); return !/bottom:-/.test(h); })()'));
  await page.click('[data-lf="view"][data-view="dash"]'); await go();
  assert.equal(await page.evaluate(() => window.__evil), undefined, 'names never become HTML');
  assert.equal(await page.locator('#life img').count(), 0);
}, { colorScheme });

const paused = () => open({ ...spring, now: '2027-05-26T10:00:00+02:00' }, async ({ text, row }) => {
  assert.match(await text(row('gym')), /Paused this week/);
  assert.match(await text('#life .lfTop'), /Holiday/);
});
const beforeStart = () => open(december, async ({ page, go, text, click, T }) => {
  assert.match(await text('#life'), /Starts in 8 days/);
  assert.match(await text('#lfWeekP'), /First full week\s*4\.1\.–10\.1\./);
  assert.match(await text('#lfInsP'), /Your goals take 8 h a week/);
  assert.equal(await page.locator('#life [data-lf="quick"]').count(), 0);
  // changing a goal before it starts leaves no history
  await T('lfGo("goals","gym")'); await go();
  await click('[data-lf="editGoal"]');
  await click('#lfGoalDlg [data-for="lfF_std"][data-by="1"]'); await click('[data-lf="saveGoal"]');
  assert.deepStrictEqual(await T('[lfGoal("gym").std, lfGoal("gym").hist ?? null]'), [4, null]);
});
const empty = () => open({ now: december.now }, async ({ page, T, go, text, click }) => {
  assert.match(await text('#life'), /Plan 2027/);
  await T('LF_SLOTS.wizard = () => { window.__wizard = 1; }');
  await click('[data-lf="wizard"]');
  assert.equal(await page.evaluate(() => window.__wizard), 1);
  // another module plugs in a view and a click without touching these files
  await T('lfAddView({id:"zz",label:"Test view",order:15,render:el=>lfHtml(el,`<button data-lf="zzHit">hit</button>`)}); LF_ACT.zzHit=()=>{window.__hit=1}; lfDraw()');
  await go(); await click('[data-view="zz"]'); await click('[data-lf="zzHit"]');
  assert.equal(await page.evaluate(() => window.__hit), 1);
  await click('[data-view="dash"]'); await click('[data-lf="newGoal"]');
  await page.fill('#lfF_name', 'First goal'); await click('[data-lf="saveGoal"]');
  assert.match(await text('#lfGoalsP'), /First goal/);
});
const phone = () => open(spring, async ({ page, T }) => {
  assert.equal(await T('tab'), 'life');
  assert.ok(await page.locator('#lfGoalsP').isVisible());
  assert.ok(await page.locator('#tabs').isHidden(), 'the bar at the bottom replaces the tabs');
}, { viewport: { width: 390, height: 800 } });

(async () => {
  for (const test of [tabAndKeys, logging, editing, stepsWaysDelete, paused, beforeStart, empty, phone]) { await test(); console.log('ok ' + test.name); }
  for (const c of ['light', 'dark']) { await everything(c); console.log('ok everything ' + c); }
})().catch(app.die);
