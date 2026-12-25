// Review of time and planning: redraws without a change, forgotten timers, sessions over midnight, the review queue,
// and lengths learned from finished work.
const assert = require('assert');
const app = require('./harness.js');
const { task, entry, at, iso } = require('./seed.js');
const { spring } = require('./life-seed.js');
const block = (day, h1, h2, extra = {}) =>
  ({ start: iso(day, h1).slice(0, 16), end: iso(day, h2).slice(0, 16), cal: 'u', eventId: 'x', ...extra });
/* the browser reports a closed dialog a moment later, in real time */
const closed = async go => { await new Promise(r => setTimeout(r, 120)); await go(1000); };
const said = page => page.locator('#tMsg').innerText();

/* counts how often the page is drawn while fn runs */
const draws = async (page, fn) => {
  await page.evaluate(() => { window.__n = 0; if (!window.__o) {
    window.__o = new MutationObserver(() => window.__n++);
    for (const id of ['ws', 'plan', 'time', 'life', 'list', 'sum', 'cats', 'views', 'fPanel']) window.__o.observe(document.getElementById(id), { childList: true, subtree: true }); } });
  await fn();
  return page.evaluate(() => window.__n);
};

const redraws = () => app({ a: task('Read chapter', 'Uni', '2026-12-24', { subs: [] }), _tl_1: entry(21, 9, 0, 10, 0, 'a', 'Read chapter') }, async ({ page, T, go, docs }) => {
  await go(6000);                                          // the archive is stored
  const emit = async () => { await page.evaluate(() => window.__emit()); await go(300); };
  for (const hash of ['#today', '#calendar', '#tasks', '#time']) {
    await T(`wsOpen('${hash}')`); await go(1500);
    assert.strictEqual(await draws(page, emit), 0, hash + ': the same data again draws nothing');
  }
  const change = async () => { await page.evaluate(() => { const d = window.__docs.get('a'); window.__docs.set('a', { ...d, title: 'Read chapter five' }); }); await emit(); };
  await T(`wsOpen('#tasks')`); await go(300);
  assert.ok(await draws(page, change) > 0, 'a change from another device is drawn');
  assert.ok((await page.locator('#list').innerText()).includes('Read chapter five'));
  /* only the archive changed: Time shows it, the calendar does not */
  const saveWeek = async n => { await page.evaluate(n => { const k = '_ar_w_2026-W52', d = window.__docs.get(k); window.__docs.set(k, { ...d, updated: n }); }, n); await emit(); };
  await T(`wsOpen('#calendar')`); await go(1000);
  assert.strictEqual(await page.locator('#list').innerHTML(), '', 'no hidden task list behind the calendar');
  assert.strictEqual(await draws(page, () => saveWeek(5)), 0, 'a saved week of the archive does not draw the calendar');
  assert.strictEqual(await T(`tlArch.get('_ar_w_2026-W52').updated`), 5, '... but it is known');
  await T(`wsOpen('#time')`); await go(1000);
  assert.ok(await draws(page, () => saveWeek(6)) > 0, 'under Time it is drawn');
  await go(6000);                                          // the new title reaches the archive
  const before = await page.evaluate(() => window.__log.length);
  await emit(); await go(6000);
  assert.strictEqual(await page.evaluate(() => window.__log.length), before, 'and nothing is written');
  /* the mark behind the pressed button is placed again where the buttons were hidden before */
  await T(`wsOpen('#tasks')`); await go(600);
  const gap = await page.evaluate(() => { const v = document.getElementById('views'), on = v.querySelector('[aria-pressed=true]').getBoundingClientRect(), i = v.querySelector('.ind').getBoundingClientRect(); return Math.abs(on.left - i.left) + Math.abs(on.right - i.right); });
  assert.ok(gap < 2, 'mark behind the pressed view: ' + gap);
});

/* the same figures as before the check-ins are kept with them, also after a new one */
const figures = () => app(spring.docs, async ({ T, go }) => {
  const n = () => T(`lfStatsOf('gym').value + '/' + lfEntries('gym').length`);
  const [a, len] = (await n()).split('/').map(Number);
  await T(`lfCheckIn('gym')`); await go(500);
  assert.strictEqual(await n(), a + 1 + '/' + (len + 1));
}, { now: spring.now, events: spring.events, hash: '#goals' });

/* ---------- a forgotten timer ---------- */
const running = (extra = {}) => ({ startMs: at(21, 19), pauses: [], pausedAt: null, taskId: 'a', blockKey: '', title: 'Read chapter', course: '', activity: 'Study', entryId: 'z1', ...extra });
const morning = { now: '2026-12-22T09:20:00+01:00' };
const forgotten = async () => {
  const seed = { a: task('Read chapter', 'Uni', '2026-12-24', { effort: 120, plan: block(21, 19, 21) }), b: task('Write', 'Uni', ''), _timer: running({ blockKey: 't:a|' + block(21, 19, 21).start }) };
  await app(seed, async ({ page, T, go, docs }) => {
    await go(2000);
    assert.match(await said(page), /“Read chapter” has been running since Mon 21\.12\. 19:00, 14:20 without a pause\. Forgotten\?/);
    assert.match(await page.locator('#tlChipSince').innerText(), /since Mon 19:00/);
    await page.click('#tlChipF'); await go();
    assert.ok(await page.locator('#fgdlg').isVisible(), 'asked before anything is logged');
    assert.match(await page.locator('#fgList').innerText(), /At Mon 21\.12\. 21:00 · logs 2:00\s*End of the planned block\s*At 09:20 · logs 14:20/);
    await page.click('[data-fg="0"]'); await closed(go);
    let d = await docs();
    assert.ok(d._timer && !d._tl_z1 && !d.a.done, 'cancel: runs on, nothing logged');
    /* a new timer does not end the old one behind its owner's back */
    await T(`tlStart('b','')`); await go(500);
    await page.keyboard.press('Escape'); await closed(go);
    assert.match(await said(page), /The timer keeps running\. The new one was not started/);
    assert.strictEqual((await docs())._timer.taskId, 'a');
    await page.click('#tlChipF'); await go();
    await page.fill('#fgIn', '18:00');
    assert.match(await page.locator('#fgErr').innerText(), /between Mon 21\.12\. 19:00 and now/);
    assert.ok(await page.locator('#fgOk').isDisabled());
    await page.fill('#fgIn', '20:30');
    assert.match(await page.locator('#fgErr').innerText(), /Ends Mon 21\.12\. 20:30 · logs 1:30/);
    await page.click('#fgOk'); await closed(go);
    d = await docs();
    assert.strictEqual(d._tl_z1.endMs, at(21, 20, 30));
    assert.ok(!d._timer && d.a.done, 'finished with the corrected end');
    await page.click('#tUndo'); await go(1000);
    d = await docs();
    assert.ok(d._timer && !d._tl_z1 && !d.a.done, 'one Undo takes all of it back');
  }, morning);
  /* a pause starts the count again, and a paused timer is not forgotten */
  await app({ ...seed, _timer: running({ pauses: [{ from: at(21, 21), to: at(22, 8) }] }) }, async ({ page, go, docs }) => {
    await go(2000);
    await page.click('#tlChipF'); await go(1000);
    assert.ok(!(await page.locator('#fgdlg').isVisible()));
    assert.ok((await docs())._tl_z1.endMs >= +new Date(morning.now));
  }, morning);
  await app({ ...seed, _timer: running({ pausedAt: at(21, 21) }) }, async ({ page, go, docs }) => {
    await page.click('#tlChipF'); await go(1000);
    assert.strictEqual((await docs())._tl_z1.endMs, at(21, 21), 'ends at the pause without a question');
  }, morning);
};

/* ---------- days, queue and reviews ---------- */
const midnight = () => app({ a: task('Read chapter', 'Uni', '2026-12-24', { plan: block(22, 16, 17) }), _tl_1: { ...entry(21, 23, 0, 23, 30, 'a', 'Read chapter'), endMs: at(22, 1) } }, async ({ page, T, go, docs }) => {
  await go(4000);
  await T(`wsOpen('#time')`); await go();
  const worked = async () => (await page.locator('#time .kpi', { hasText: 'Worked' }).first().innerText()).replace(/\s+/g, ' ');
  assert.match(await worked(), /Worked 0:00/, 'the session belongs to the evening it started');
  assert.ok(await page.locator('#time .tlA').count() > 0, 'its part after midnight is still seen on the timeline');
  await page.click('[data-tlday="-1"]'); await go();
  assert.match(await worked(), /Worked 2:00/);
  const today = (await docs())['_ar_w_2026-W52'].blocks.find(b => b.day === '2026-12-22');
  assert.strictEqual(today.workedMin, 0, 'and does not count for the block of the next day');
  assert.strictEqual(today.status, 'upcoming');
});
const queue = () => {
  const plan = block(22, 10, 11), key = 't:a|' + plan.start;
  const open = mv => app({ a: task('Read chapter', 'Uni', '2026-12-24', { plan }), '_dp_2026-12-22': { moves: { ...(mv && { [key]: mv }) }, extras: [] } },
    async ({ T }) => T(`tlCandidates().map(c => hmMs(c.startMs)).join()`));
  return Promise.all([
    open(null).then(x => assert.strictEqual(x, '10:00')),
    open({ s: at(22, 18), e: at(22, 19) }).then(x => assert.strictEqual(x, '', 'moved to the evening: nothing to review yet')),
    open({ s: at(22, 12), e: at(22, 13) }).then(x => assert.strictEqual(x, '12:00', 'moved and over: asked at its new time')),
    open({ s: at(22, 10), e: at(22, 11), gone: true }).then(x => assert.strictEqual(x, '', 'taken out of the plan'))]);
};
const worked = () => app({ a: task('Walk', 'Privat', ''), b: task('Read', 'Uni', '', { plan: block(21, 10, 12) }), _tl_1: entry(21, 10, 0, 12, 0, 'b', 'Read'),
  _tl_2: entry(21, 14, 0, 19, 0, 'a', 'Walk'), _tl_3: entry(21, 20, 0, 21, 0, '', 'General work') }, async ({ T, go }) => {
  await go(5000);
  assert.strictEqual(await T(`lfRvPlanned('2026-12-21','2026-12-27')`), 120);
  assert.strictEqual(await T(`lfRvWorked('2026-12-21','2026-12-27')`), 180, 'planned work is compared with work, not with a walk');
});

/* ---------- what comparable work took ---------- */
const usual = () => {
  const done = (n, effort, extra = {}) => task('Grade ICA ' + n, 'Tutoring', '2026-12-1' + n, { done: true, doneAt: at(10 + n, 18), effort, ...extra });
  const seed = { a1: done(1, 180), a2: done(2, 180), a3: done(3, 0, { subs: [{ t: 'Second half', child: 'k' }] }), k: task('Second half', 'Tutoring', '', { parent: 'a3', done: true, doneAt: at(13, 17) }),
    open: task('Grade ICA 4', 'Tutoring', '2026-12-28', { effort: 60 }), other: task('Read chapter 3', 'Uni', ''),
    _tl_1: entry(11, 9, 0, 12, 0, 'a1', ''), _tl_2: entry(12, 9, 0, 12, 45, 'a2', ''), _tl_3: entry(13, 9, 0, 11, 0, 'a3', ''), _tl_4: entry(13, 13, 0, 16, 0, 'k', ''), _tl_5: entry(20, 9, 0, 10, 0, 'open', '') };
  return app(seed, async ({ page, T, go, docs }) => {
    const line = async () => (await page.locator('#fUsual').innerText()).replace(/\s+/g, ' ').trim();
    const eff = () => page.locator('#fEff').inputValue();
    await T(`openForm('open')`); await go();
    assert.strictEqual(await line(), 'Usually 3 h 45 min (median of 3 finished, 3 h planned) Use 3 h 45 min Why?', 'parts count with their task');
    assert.strictEqual(await eff(), '60', 'the value does not change by itself');
    await page.click('#fUsualWhy');
    assert.deepStrictEqual((await page.locator('#fUsualL li').allInnerTexts()).map(t => t.replace(/\s+/g, ' ')),
      ['Grade ICA 3 Sun 13.12. 5 h 1 h planned', 'Grade ICA 2 Sat 12.12. 3 h 45 min 3 h planned', 'Grade ICA 1 Fri 11.12. 3 h 3 h planned']);
    await page.click('#fUsualUse'); await go();
    assert.strictEqual(await eff(), '225');
    assert.ok(!(await page.locator('#fUsualUse').isVisible()), 'nothing left to use');
    assert.ok((await docs()).open.effort === 60, 'nothing is stored before Save');
    await page.click('#fSave'); await go(1000);
    assert.strictEqual((await docs()).open.effort, 225);
    /* a new task: the line fills while typing and nothing moves */
    await T(`openForm(null)`); await go();
    const y = () => page.locator('#fFlex').evaluate(e => { let y = 0; for (; e; e = e.offsetParent) y += e.offsetTop; return y; });
    const y0 = await y();
    assert.strictEqual(await line(), '');
    await page.fill('#fTitle', 'Grade ICA 5');
    assert.match(await line(), /^Usually 3 h 45 min/);
    assert.strictEqual(await y(), y0, 'no layout shift');
    assert.strictEqual(await eff(), '0');
    await page.fill('#fTitle', 'Grade essays');
    assert.strictEqual(await line(), '');
    await page.click('[data-tk="event"]'); await page.click('[data-tk="task"]'); await go();
    assert.ok(!(await page.locator('#fUsual').isVisible()), 'an event has no effort');
    await page.click('#fCancel'); await go();
    await T(`openForm('a1')`); await go();
    assert.ok(!(await page.locator('#fUsual').isVisible()), 'a finished task needs no estimate');
  });
};

const tests = { redraws, figures, forgotten, midnight, queue, worked, usual };
(async () => {
  for (const [name, fn] of Object.entries(tests)) if (!process.argv[2] || process.argv[2] === name) { await fn(); console.log('ok ' + name); }
})().catch(app.die);
