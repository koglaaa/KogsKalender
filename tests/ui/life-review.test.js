// Life review: the weekly clicker end to end, month and quarter, reviews over New Year, the year page, exports, and
// deleting all Life data without touching tasks, logged time or the calendar.
const assert = require('assert'), app = require('./harness.js');
const { spring, december, goals, at, add } = require('./life-seed.js');

const open = (seed, fn, extra = {}) => app(seed.docs || {}, async ctx => {
  const { page, go, T, docs } = ctx;
  await go(1500);
  await fn({ ...ctx,
    text: sel => page.locator(sel).innerText(),
    toast: () => page.locator('#tMsg').innerText(),
    click: async sel => { await page.locator(sel).first().click(); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(700); },
    undo: async () => { await page.click('#tUndo'); await go(700); },
    review: async key => { await T(`lfGo("review"${key ? `,{key:"${key}"}` : ''})`); await go(700); },
    doc: async id => (await docs())[id],
    /* the files that were saved */
    files: async () => page.evaluate(() => window.__files) });
}, { now: seed.now, events: seed.events, hash: '#life', ...extra });
const downloads = page => page.evaluate(() => {
  window.__files = {};
  const use = window.claude.use;
  window.claude.use = async k => k === 'downloads' ? { save: async f => { if (window.__declined) throw { code: 'declined' }; window.__files[f.filename] = f.data; } } : use(k);
});
/* Monday after the last week of the seed */
const monday = { ...spring, now: '2027-04-05T09:00:00+02:00' };

const weekly = () => open(monday, async ({ page, go, T, text, click, toast, undo, review, doc }) => {
  await review();
  assert.match(await text('#rvP'), /Week 13/, 'the last finished week comes first');
  assert.match(await text('#rvP h3'), /too little, about right or too much/);
  const gym = await doc('_lg_gym');
  await click('[data-lf="rvAnswer"][data-v="high"]');
  await page.keyboard.press('1'); await go(500);                             // energy by key
  assert.match(await text('#rvP h3'), /Keep the routines/);
  const top = () => page.locator('.rvU li').evaluateAll(l => l.map(x => x.getBoundingClientRect().top));
  const was = await top();
  await click('[data-id="gym"][data-v="less"]'); await click('[data-id="evening"][data-v="more"]');
  assert.match(await text('.rvU'), /3 → 2 sessions a week/); assert.match(await text('.rvU'), /4 → 6 days a week/);
  assert.deepStrictEqual(await top(), was, 'nothing moves');
  await click('[data-lf="rvNext"]'); await page.fill('#rvNote', '  <b>Keep</b> Friday free '); await click('[data-lf="rvNext"]');
  assert.match(await text('#rvP'), /<b>Keep<\/b> Friday free/);
  assert.equal(await doc('_lv_2027-W13'), undefined, 'nothing is stored before "Save review"');
  assert.deepStrictEqual(await doc('_lg_gym'), gym);
  await click('[data-lf="rvSave"]');
  assert.match(await toast(), /Week 13 saved, 2 changes from Mon 12\.4\./);

  const r = await doc('_lv_2027-W13');
  assert.deepStrictEqual([r.answers.load, r.answers.energy, r.answers.note], ['high', 'low', '<b>Keep</b> Friday free']);
  assert.deepStrictEqual(r.stats.changes.map(c => [c.id, c.from, c.to, c.at]), [['gym', '3', '2 sessions a week', '2027-04-12'], ['evening', '4', '6 days a week', '2027-04-12']]);
  assert.ok(r.stats.worked > 0);
  // from next Monday on; this week and the weeks before keep their target
  const target = (id, d) => T(`lfWeekTarget(lfGoal("${id}"), "${d}", []).target`);
  assert.deepStrictEqual([await target('gym', '2027-03-29'), await target('gym', '2027-04-05'), await target('gym', '2027-04-12')], [3, 3, 2]);
  assert.deepStrictEqual([await target('evening', '2027-04-05'), await target('evening', '2027-04-12')], [4, 6]);
  assert.equal((await doc('_lg_gym')).hist.at(-1).at, '2027-04-12');

  // finished: figures, answers, changes; the way to the next week
  assert.match(await text('#rvP'), /reviewed Mon 5\.4\./); assert.equal(await page.locator('[data-lf="rvPlan"]').count(), 1);
  // one Undo takes back the review and its changes
  await undo();
  assert.equal(await doc('_lv_2027-W13'), undefined); assert.equal((await doc('_lg_gym')).level, 'std');
});
const planNext = () => open(monday, async ({ T, go, click, review }) => {
  await review('2027-W12'); await click('[data-lf="rvPlan"]');
  assert.equal(await T('lfCurrentView().id'), 'week');
});
/* skipping is fine: every step can stay empty, and an old open week is not asked for again */
const skipped = () => open(monday, async ({ page, T, review, click, doc, text }) => {
  await review('2027-W13');
  for (let i = 0; i < 4; i++) await click('[data-lf="rvNext"]');
  await click('[data-lf="rvSave"]');
  assert.deepStrictEqual((await doc('_lv_2027-W13')).answers, { load: '', energy: '', note: '', keep: {} });
  assert.match(await text('#rvP'), /Everything stays as it is/);
  assert.equal(await T('lfRvOpen().includes("2027-W10")'), false);
  await review('2027-W10'); assert.match(await text('#rvP'), /Week 10/, 'late is fine too');
});
const failing = () => open(monday, async ({ page, review, click, doc, text, toast, T }) => {
  await review('2027-W13'); await click('[data-v="right"]'); await click('[data-v="normal"]'); await click('[data-id="gym"][data-v="less"]');
  await click('[data-lf="rvNext"]'); await click('[data-lf="rvNext"]');
  await page.evaluate(() => { window.__dbFail = (op, id) => id === '_lv_2027-W13' || id === '_lg_gym'; });
  await click('[data-lf="rvSave"]');
  assert.equal(await doc('_lv_2027-W13'), undefined); assert.equal((await doc('_lg_gym')).level, 'std');
  assert.doesNotMatch(await toast(), /saved,|saved$/);
  assert.equal(await page.locator('[data-lf="rvSave"]').count(), 1, 'the answers are still there');
  await page.evaluate(() => { window.__dbFail = () => false; });
  await click('[data-lf="rvSave"]');
  assert.equal((await doc('_lv_2027-W13')).answers.load, 'right');
});
const draft = () => open(monday, async ({ page, go, review, click, text }) => {
  await review('2027-W13'); await click('[data-v="right"]');
  await page.reload(); await go(2000); await review();
  assert.match(await text('#rvP h3'), /How much energy/, 'goes on where it was left');
}, { persist: true });

/* the same review open in two windows: the changes are made once. A begun review waits while another is opened */
const twice = () => open(monday, async ({ page, T, go, review, click, doc, text }) => {
  await review('2027-W13'); await click('[data-v="right"]'); await click('[data-v="normal"]'); await click('[data-id="gym"][data-v="less"]');
  await review('2027-03'); await review('2027-W13');
  assert.match(await text('.rvU'), /3 → 2 sessions a week/, 'not lost');
  await page.evaluate(() => { window.__docs.set('_lv_2027-W13', { at: 7, answers: { load: 'low' }, stats: { changes: [] } }); window.__emit(); });
  await go(500);
  assert.match(await text('#rvP'), /reviewed/);
  assert.equal(await page.locator('[data-lf="rvSave"]').count(), 0);
  assert.equal((await doc('_lg_gym')).level, 'std');
});

const month = () => open(spring, async ({ page, review, text, click, doc, T }) => {
  await review('2027-03');
  const table = await text('.rvT');
  assert.match(table, /March 2027/i); assert.match(table, /Month before/i);
  assert.match(table, /first 1 session a week, now 2 sessions a week/, 'the resolution as it was made');
  assert.match(table, /12 of 12 sessions/); assert.match(table, /\+9 points/);
  await page.selectOption('#rvFrom', 'month'); await click('[data-id="gym"][data-v="more"]');
  await click('[data-lf="rvNext"]'); await click('[data-lf="rvNext"]'); await click('[data-lf="rvSave"]');
  assert.equal((await doc('_lv_2027-03')).stats.changes[0].at, '2027-05-01');
  assert.equal(await T('lfAsOf(lfGoal("gym"), "2027-04-30").level + lfAsOf(lfGoal("gym"), "2027-05-01").level'), 'stdstretch');
  await review('2027-Q1');
  assert.match(await text('.rvT'), /Quarter before/i); assert.match(await text('#rvP'), /1\.1\. to 31\.3\./);
});
const steps = () => open(spring, async ({ T }) => {
  const step = (g, way) => T(`lfRvStep(${JSON.stringify(g)}, "${way}", "2027-04-05")`);
  const base = { kind: 'rhythm', unit: 'sessions', level: 'std', from: '2027-01-01' };
  assert.deepStrictEqual((await step({ ...base, std: 1 }, 'less')), null, 'zero is not a routine');
  assert.deepStrictEqual((await step({ ...base, std: 2 }, 'more')).changes, { std: 3 });
  assert.deepStrictEqual((await step({ ...base, min: 2, std: 3 }, 'less')).changes, { level: 'min' });
  assert.deepStrictEqual((await step({ ...base, min: 2, std: 3, level: 'min' }, 'less')).changes, { min: 1 }, 'the levels above stay');
  assert.deepStrictEqual((await step({ ...base, min: 2, std: 2 }, 'less')).changes, { std: 1, min: 1 }, 'the minimum never lies above');
});

/* ---------- New Year ---------- */
const newYear = () => {
  const docs = { ...spring.docs, _lg_gym: { ...goals.gym, from: '2026-10-01' },
    _life_2026: { year: 2026, started: '2026-10-01', modes: [] },
    '_lc_2026-12': { c_x1: { g: 'gym', d: '2026-12-29', v: 1, at: 1, src: 'manual' } },
    '_lc_2027-01': { c_x2: { g: 'gym', d: '2027-01-02', v: 1, at: 1, src: 'manual' } } };
  for (const k of Object.keys(docs)) if (/^_lc_2027-0[2-4]|^_lv_/.test(k)) delete docs[k];
  return open({ now: '2027-01-04T09:00:00+01:00', docs }, async ({ T, review, text, click, doc }) => {
    assert.deepStrictEqual(await T('lfRvOpen()'), ['2026-W53', '2026-12', '2026-Q4']);
    assert.deepStrictEqual(await T('(({ from, to, name, before }) => [from, to, name, before])(lfRvPeriod("2026-W53"))'), ['2026-12-28', '2027-01-03', 'Week 53', '2026-W52']);
    assert.equal(await T('lfRvPeriod("2027-W01").before'), '2026-W53');
    assert.equal(await T('lfRvPeriod("2027-01").before + lfRvPeriod("2027-Q1").before'), '2026-122026-Q4');
    // both days count, although they lie in two years
    assert.equal(await T('lfRvFigures("2026-W53").rows.find(r => r.goal.id === "gym").done'), 2);
    await review('2026-W53');
    assert.match(await text('#rvP'), /28\.12\.2026 to 3\.1\./);
    await click('[data-v="right"]'); await click('[data-v="normal"]');
    if (await T('!!document.querySelector(".rvU")')) await click('[data-lf="rvNext"]');
    await click('[data-lf="rvNext"]'); await click('[data-lf="rvSave"]');
    assert.ok((await doc('_lv_2026-W53')).at);
    assert.deepStrictEqual(await T('lfRvOpen()'), ['2026-12', '2026-Q4']);
  });
};

/* ---------- the year ---------- */
const yearPage = () => open(spring, async ({ page, review, text, click, T }) => {
  await review('2027');
  const p = await text('#ypP');
  assert.match(p, /2027 so far/); assert.match(await text('#rvWks'), /Go to the gym[\s\S]*\/2/, 'the last weeks side by side'); assert.match(p, /8\s+of 24/); assert.match(p, /Most consistent\s+Go to the gym/); assert.match(p, /Busiest month\s+March/);
  assert.match(p, /1 session a week\s+2 sessions a week/); assert.match(p, /No entries for Cook at home/); assert.match(p, /Practise the piano[\s\S]*Stopped/);
  assert.doesNotMatch(p, /€/, 'amounts stay hidden'); assert.doesNotMatch(await page.locator('#ypP').innerHTML(), /€/, 'also in tooltips');
  await click('[data-lf="ypMoney"]');
  assert.match(await text('#ypP'), /€550 of €4,000/);
  await page.evaluate(() => { window.__print = 0; window.print = () => { window.__print += document.body.classList.contains('printYear') ? 1 : 9; }; });
  await click('[data-lf="ypPrint"]');
  assert.equal(await page.evaluate(() => window.__print), 1);
  // one sheet, also with a long list of goals
  await page.evaluate(() => document.body.classList.add('printYear'));
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  assert.equal((pdf.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, 1, 'one page of A4');
  await page.evaluate(() => document.body.classList.remove('printYear'));
});
const yourYear = () => open({ ...spring, now: '2028-01-10T10:00:00+01:00' }, async ({ T, review }) => {
  await review('2027');
  assert.equal(await T('lfRvYearPanel(2027).includes("Your 2027")'), true);
  assert.equal(await T('lfRvYearPanel(2027).includes("At the end")'), true);
});
const beforeStart = () => open(december, async ({ review, text }) => {
  await review(); assert.match(await text('#life'), /Your goals start in 8 days/);
});

/* ---------- data ---------- */
/* Settings > Data shows these controls */
const dataBox = (page) => page.evaluate(() => window.T(`(lfDlg('tData', { title: 'Data', body: lfGoalDataHtml() }), 0)`));
const evil = { ...spring, docs: { ...spring.docs, _lg_run: { ...goals.run, name: '=HYPERLINK("x")' },
  '_lc_2027-04': { ...spring.docs['_lc_2027-04'], c_evil: { g: 'gym', d: '2027-04-01', v: 1.5, at: 1, src: 'manual', note: '+cmd; "two"\nlines' } } } };
const exporting = () => open(evil, async ({ page, review, click, files, toast, docs }) => {
  await review('2027');
  assert.equal(await page.locator('#life [data-lf="rvExport"], #life [data-lf="rvDelete"]').count(), 0, 'not on the Reviews page');
  await dataBox(page);
  await click('[data-lf="rvExport"][data-v="goals"]');
  assert.match(await toast(), /not available/, 'without the capability nothing is claimed');
  await downloads(page);
  for (const v of ['goals', 'entries', 'all']) await click(`[data-lf="rvExport"][data-v="${v}"]`);
  assert.equal(await toast(), 'File saved');
  const f = await files();
  assert.deepStrictEqual(Object.keys(f), ['morrow-goals-2027-04-01.csv', 'morrow-goal-entries-2027-04-01.csv', 'morrow-goals-data-2027-04-01.json']);
  const g = f['morrow-goals-2027-04-01.csv'], e = f['morrow-goal-entries-2027-04-01.csv'];
  assert.equal(g.split('\r\n').length, 1 + Object.keys(goals).length + 1);
  assert.match(g, /^\uFEFFGoal;Area;/); assert.match(g, /Go to the gym/);
  for (const cell of (g + e).split(/;|\r\n/)) assert.doesNotMatch(cell, /^"?[=+@]/, 'a cell that would be a formula: ' + cell);
  assert.match(e, /2027-04-01"?;"?Go to the gym"?;"?Fitness"?;1,5;/); assert.match(e, /""two""/);
  const all = JSON.parse(f['morrow-goals-data-2027-04-01.json']).documents, stored = await docs();
  const life = Object.keys(stored).filter(k => /^_(life_|lg_|lc_|lv_|ls)/.test(k)).sort();
  assert.deepStrictEqual(Object.keys(all).sort(), life); assert.deepStrictEqual(all._lg_gym, stored._lg_gym);
  await page.evaluate(() => { window.__declined = 1; });
  await click('[data-lf="rvExport"][data-v="all"]'); assert.equal(await toast(), 'Export cancelled');
});
const deleting = () => open({ ...spring, docs: { ...spring.docs, _mr_1: { name: 'Soup' }, '_mw_2027-W13': { slots: {} }, _mp: { items: {} } } },
  async ({ page, review, click, docs, calls, undo, text, go }) => {
    const before = await docs(), life = k => /^_(life_|lg_|lc_|lv_|lx_|lw_|mr_|mw_|ls$|mp$)/.test(k);
    const rest = d => Object.fromEntries(Object.entries(d).filter(([k]) => !life(k) && !k.startsWith('_ar_')));
    await review('2027');
    await dataBox(page);
    await click('[data-lf="rvDelete"]'); await click('[data-lf="rvDeleteYes"]');
    assert.match(await text('#rvErr'), /Type the word delete/); assert.deepStrictEqual(Object.keys(await docs()).filter(life).sort(), Object.keys(before).filter(life).sort());
    await page.evaluate(() => window.T('nwGet(), nwDo(() => { nw.mode = "exam"; }), localStorage.setItem("todo-life-draft-2027", "{}"), 1'));
    await page.fill('#rvWord', 'Delete'); await click('[data-lf="rvDeleteYes"]'); await go(1000);
    await go(3000);
    const after = await docs();
    assert.equal(await page.evaluate(() => localStorage.getItem('todo-life-draft-2027')), null);
    assert.deepStrictEqual(Object.keys(after).filter(life).filter(k => k !== '_ls'), []);
    assert.deepStrictEqual(rest(after), rest(before), 'tasks and logged time are untouched');
    assert.ok(after.a && Object.keys(after).some(k => k.startsWith('_tl_')));
    for (const t of ['delete_event', 'update_event', 'create_event']) assert.equal((await calls(t)).length, 0);
    assert.match(await text('#tData .rvData'), /Nothing stored yet/);
    await page.evaluate(() => document.getElementById('tData').close());
    await undo(); await go(1000);
    const back = await docs();
    for (const k of Object.keys(before).filter(life)) assert.deepStrictEqual(back[k], before[k], k);
  });

(async () => {
  const only = process.argv[2];
  for (const test of [weekly, planNext, skipped, failing, draft, twice, month, steps, newYear, yearPage, yourYear, beforeStart, exporting, deleting]) {
    if (only && test.name !== only) continue;
    if (process.env.KEEP) { try { await test(); console.log('ok ' + test.name); } catch (e) { console.log('FAIL ' + test.name + '\n' + String(e.stack).slice(0, 1200)); } }
    else { await test(); console.log('ok ' + test.name); }
  }
})().catch(app.die);
