// Life store: documents stay out of the tasks, writes are all or nothing, confirmations and imports never double.
const assert = require('assert'), app = require('./harness.js'), { task, event } = require('./seed.js');

const at = (d, h = 12, m = 0) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`);
const year = { from: '2027-01-01', to: '2027-12-31' };
const gym = { name: 'Gym', area: 'fitness', kind: 'rhythm', unit: 'sessions', min: 2, std: 3, level: 'std', minutes: 60,
  prio: 1, ...year };
const uni = { name: 'Uni hours', area: 'study', kind: 'rhythm', unit: 'h', std: 10, level: 'std',
  source: { type: 'time', cat: 'Uni', match: 'sample' }, ...year };
const chores = { name: 'Chores', area: 'private', kind: 'total', unit: 'chores', target: 50,
  source: { type: 'tasks', cat: 'Privat', match: 'plants' }, ...year };
const seed = {
  a: task('Water the plants', 'Privat', '2027-03-01', { done: true, doneAt: at('2027-03-01') }),
  b: task('Prepare sample sheet', 'Uni', '2027-03-08'),
  _life_2027: { year: 2027, started: '2027-01-01', modes: [], title: 'never a task' },
  _lg_gym: gym, _lg_uni: uni, _lg_chores: chores,
  '_lc_2027-03': { b_ev1: { g: 'gym', s: at('2027-03-02', 17), e: at('2027-03-02', 18), cat: 'Privat', state: 'planned' },
    b_ev2: { g: 'uni', s: at('2027-03-02', 9), e: at('2027-03-02', 11), cat: 'Uni', state: 'planned' } },
  '_lv_2027-W08': { at: 1, answers: {} }, _ls: { hide: {} }, _lw_2027_x: { week: 'x' }, _mr_1: { name: 'Soup' },
  '_mw_2027-W09': { slots: {} }, _mp: { items: {} },
  _tl_1: { startMs: at('2027-03-02', 9), endMs: at('2027-03-02', 10, 30), pauses: [], taskId: 'b', title: 'Prepare sample sheet' },
  _tl_2: { startMs: at('2027-03-03', 9), endMs: at('2027-03-03', 10), pauses: [], taskId: '', title: 'Other', cat: 'Uni' },
};
/* the Google event of ev1 was moved to the next day */
const events = { p: [{ id: 'ev1', summary: 'Gym', start: { dateTime: '2027-03-03T18:00:00+01:00' },
  end: { dateTime: '2027-03-03T19:00:00+01:00' } }] };

const helpers = ({ page, go, T, docs }) => ({
  /* runs app code that returns a promise or a value, and gives its result */
  async run(code) {
    await page.evaluate(c => {
      window.__r = undefined;
      Promise.resolve(window.T(c)).then(r => { window.__last = r; window.__r = JSON.stringify(r ?? null); });
    }, code);
    await go(600);
    const r = await page.evaluate(() => window.__r);
    assert.notEqual(r, undefined, 'no result: ' + code);
    return JSON.parse(r);
  },
  checks: async goal => Object.values(await docs()).flatMap(d => Object.entries(d))
    .filter(([k, v]) => k.startsWith('c_') && v && v.g === goal).map(([k, v]) => ({ ...v, id: k.slice(2) })),
  async inbox(id, value) {
    await page.evaluate(([k, v]) => { window.__docs.set(k, v); window.__emit(); }, [id, value]);
    await go(600);
  },
  fail: rule => page.evaluate(r => { window.__dbFail = new Function('return ' + r)(); }, rule || '() => false'),
});

const reading = () => app(seed, async ctx => {
  const { page, T, go, docs } = ctx, { run } = helpers(ctx);
  // old-version safety: no Life document is a task or a time entry
  assert.deepStrictEqual(await T('[...items.keys()].sort()'), ['a', 'b']);
  assert.deepStrictEqual(await T('[...tlMap.keys()].sort()'), ['1', '2']);
  assert.equal(await T('lf.raw.size'), 11);
  assert.ok(!(await page.locator('body').innerText()).includes('never a task'));

  assert.equal(await T('lfYear()'), 2027);
  assert.deepStrictEqual(await T('lfGoals().map(g => g.id)'), ['gym', 'uni', 'chores']);
  await T('lfGoal("gym").name = "changed"');
  assert.equal(await T('lfGoal("gym").name'), 'Gym', 'a copy');
  assert.deepStrictEqual(await T('[...lfReviewKeys()]'), ['2027-W08']);
  assert.deepStrictEqual(await T('lfDocs("_mr_")'), [{ name: 'Soup', id: '1' }].map(x => ({ ...x, id: '_mr_1' })));

  // time source: hours of the category that match; tasks source: finished tasks
  assert.deepStrictEqual(await T('lfEntries("uni").map(e => [e.d, e.v, e.src, e.id])'), [['2027-03-02', 1.5, 'time', '1']]);
  assert.deepStrictEqual(await T('lfEntries("chores").map(e => [e.d, e.v, e.src, e.id])'), [['2027-03-01', 1, 'task', 'a']]);
  // a moved event moves the session
  await go(1000);
  assert.equal(await T('lfSessions().find(s => s.id === "ev1").s'), at('2027-03-03', 18));

  // stats are kept until a write, a snapshot or the next minute
  assert.equal(await T('lfStatsOf("chores") === lfStatsOf("chores")'), true);
  await T('window.__kept = lfStatsOf("chores")');
  await go(61000);
  assert.equal(await T('lfStatsOf("chores") === window.__kept'), false, 'a new minute');
  await T('window.__kept = lfStatsOf("gym")');
  assert.equal(await run('lfCheckIn("gym", {}).then(Boolean)'), true);
  assert.equal(await T('lfStatsOf("gym").value - window.__kept.value'), 1);

  // other documents and the insight state
  assert.equal((await run('lfSaveDoc("_mp", { items: { rice: { q: 1 } }, title: "x" })')).ok, true);
  assert.deepStrictEqual((await docs())._mp, { items: { rice: { q: 1 } } });
  assert.equal(await run('lfSaveDoc("a", { note: 1 })'), false, 'only Life documents');
  assert.equal(await run('lfInsightState(s => { s.hide.k = 5; }).then(r => r.ok)'), true);
  assert.deepStrictEqual((await docs())._ls.hide, { k: 5 });
  assert.equal(await run('window.__u = null, lfSaveReview("2027-03", { answers: { good: "x" } }).then(r => r.undo())'), true);
  assert.equal((await docs())['_lv_2027-03'], undefined);
  assert.equal(await run('lfSavePlan(2028, { look: { word: "calm" } }).then(r => r.ok)'), true);
  assert.equal((await docs())._life_2028.year, 2028);
  assert.equal(await T('lfYear()'), 2027);
  await T('lfSetYear(2028)');
  assert.equal(await T('lfYear()'), 2028);
}, { now: '2027-03-04T12:00:00+01:00', events });

const writing = () => app(seed, async ctx => {
  const { docs, T } = ctx, { run, checks, fail } = helpers(ctx);
  // two check-ins at once, in a month that has no document yet
  const ids = await run('Promise.all([lfCheckIn("gym", { d: "2027-02-01" }), lfCheckIn("gym", { d: "2027-02-02" })])');
  assert.ok(ids.every(x => typeof x === 'string'));
  assert.equal((await checks('gym')).length, 2);
  await run('Promise.all([lfCheckIn("gym", { d: "2027-02-03" }), lfCheckIn("gym", { d: "2027-02-04" })])');
  assert.equal((await checks('gym')).length, 4);
  // a month written elsewhere, not yet seen here, is updated and not replaced
  await ctx.page.evaluate(() => window.__docs.set('_lc_2027-04', { c_far: { g: 'gym', d: '2027-04-01', v: 1 } }));
  await run('lfCheckIn("gym", { d: "2027-04-02" })');
  assert.equal(Object.keys((await docs())['_lc_2027-04']).length, 2);

  // failed writes report false and change nothing
  const before = await docs();
  await fail('() => true');
  for (const code of ['lfCheckIn("gym", {})', 'lfSaveGoal({ name: "New", area: "private", kind: "total" })',
    'lfArchiveGoal("gym", true)', 'lfDeleteGoal("gym")', 'lfConfirmSession("ev1", true)', 'lfSavePlan(2027, { look: 1 })',
    `lfRemoveEntry("gym", "${ids[0]}")`])
    assert.equal(await run(code), false, code);
  assert.deepStrictEqual(await docs(), before);
  assert.equal(await T('lfGoals().length'), 3);
  // one failing step of many: the others are taken back
  await fail('(op, id) => id === "_lc_2027-03"');
  assert.equal(await run('lfDeleteGoal("gym")'), false);
  assert.deepStrictEqual(await docs(), before);
  await fail();

  // delete with undo
  assert.equal(await run('lfDeleteGoal("gym").then(u => (window.__undo = u, typeof u))'), 'function');
  assert.equal((await docs())._lg_gym, undefined);
  assert.equal((await checks('gym')).length, 0);
  assert.equal((await docs())['_lc_2027-03'].b_ev1, null);
  assert.equal(await run('window.__undo()'), true);
  assert.deepStrictEqual((await docs())._lg_gym, before._lg_gym);
  assert.equal((await checks('gym')).length, 6);
  assert.ok((await docs())['_lc_2027-03'].b_ev1);

  // goals, steps, entries
  const id = await run('lfSaveGoal({ name: "Trip", area: "travel", kind: "steps", steps: [{ id: "s1", t: "Book" }] })');
  assert.deepStrictEqual([(await docs())['_lg_' + id].from, (await docs())['_lg_' + id].to], ['2027-03-04', '2027-12-31']);
  await run(`lfStepToggle("${id}", "s1")`);
  assert.equal((await docs())['_lg_' + id].steps[0].done, true);
  await run(`lfEditEntry("gym", "${ids[0]}", { d: "2027-05-01", v: 2 })`);
  assert.equal((await docs())['_lc_2027-05']['c_' + ids[0]].v, 2);
  assert.equal((await docs())['_lc_2027-02']['c_' + ids[0]], null);
  assert.equal(await run(`lfSaveGoal(lfChange(lfGoal("gym"), { std: 2 }, "2027-03-08")).then(Boolean)`), true);
  assert.equal((await docs())._lg_gym.hist[0].std, 3);
}, { now: '2027-03-04T12:00:00+01:00', events });

const sessions = () => app(seed, async ctx => {
  const { docs } = ctx, { run, checks } = helpers(ctx);
  // confirming twice, at once and again, gives one check-in with the moved day
  await run('Promise.all([lfConfirmSession("ev1", true), lfConfirmSession("ev1", true)])');
  await run('lfConfirmSession("ev1", true)');
  let own = await checks('gym');
  assert.equal(own.length, 1);
  assert.deepStrictEqual([own[0].d, own[0].v, own[0].src], ['2027-03-03', 1, 'block']);
  assert.equal((await docs())['_lc_2027-03'].b_ev1.c, own[0].id);
  // undo and missed take it back
  await run('lfConfirmSession("ev1", null)');
  assert.equal((await checks('gym')).length, 0);
  assert.equal((await docs())['_lc_2027-03'].b_ev1.state, 'planned');
  await run('lfConfirmSession("ev1", true)');
  await run('lfConfirmSession("ev1", false)');
  assert.equal((await checks('gym')).length, 0);
  assert.equal((await docs())['_lc_2027-03'].b_ev1.state, 'missed');
  // a goal that counts logged time gets no check-in
  await run('lfConfirmSession("ev2", true)');
  assert.equal((await checks('uni')).length, 0);
  assert.equal((await docs())['_lc_2027-03'].b_ev2.state, 'done');
  // nor does one that counts finished tasks or meals: it would count twice
  for (const type of ['tasks', 'meals']) {
    const g = await run(`lfSaveGoal({ name: "Cook ahead", area: "food", kind: "rhythm", unit: "sessions", std: 1, source: { type: "${type}", match: "prep" } })`);
    await run(`lfSessionSet("${type}1", { g: "${g}", s: ${at('2027-03-02', 17)}, e: ${at('2027-03-02', 18)} })`);
    await run(`lfConfirmSession("${type}1", true)`);
    assert.equal((await checks(g)).length, 0, type);
  }
  // new and removed sessions
  await run('lfSessionSet("ev_3", { g: "gym", s: new Date(2027, 3, 5, 18), e: new Date(2027, 3, 5, 19) })');
  assert.equal((await docs())['_lc_2027-04'].b_ev_3.state, 'planned');
  await run('lfSessionSet("ev_3", null)');
  assert.equal((await docs())['_lc_2027-04'].b_ev_3, null);
}, { now: '2027-03-04T12:00:00+01:00', events });

const imports = () => app(seed, async ctx => {
  const { docs, T } = ctx, { run, checks, inbox } = helpers(ctx);
  const doc = extra => ({ source: 'app', id: '7', type: 'session', area: 'fitness', name: 'Workout',
    start: '2027-03-01T07:00:00+01:00', end: '2027-03-01T08:00:00+01:00', rev: 1, ...extra });
  await inbox('_lx_app_7', doc());
  let own = await checks('gym');
  assert.deepStrictEqual(own.map(e => [e.d, e.v, e.src, e.ext]), [['2027-03-01', 1, 'import', 'app:7']]);
  assert.equal((await docs())._lx_app_7.seen, 1);
  // again, also from two places at once, and as a fresh copy of the same revision
  await run('Promise.all([lfImport(), lfImport()])');
  await inbox('_lx_app_7', doc());
  assert.equal((await checks('gym')).length, 1);
  // edited: the same entry moves
  await inbox('_lx_app_7', doc({ rev: 2, start: '2027-03-02T07:00:00+01:00', end: '2027-03-02T08:00:00+01:00' }));
  own = await checks('gym');
  assert.deepStrictEqual(own.map(e => e.d), ['2027-03-02']);
  // deleted
  await inbox('_lx_app_7', doc({ rev: 3, deleted: true }));
  assert.equal((await checks('gym')).length, 0);
  // a typed check-in of that day gets the mark instead of a second entry, and keeps it when deleted
  const manual = await run('lfCheckIn("gym", { d: "2027-03-01" })');
  await inbox('_lx_app_8', doc({ id: '8' }));
  own = await checks('gym');
  assert.deepStrictEqual(own.map(e => [e.id, e.src, e.ext]), [[manual, 'manual', 'app:8']]);
  await inbox('_lx_app_8', doc({ id: '8', rev: 2, deleted: true }));
  own = await checks('gym');
  assert.deepStrictEqual(own.map(e => [e.id, e.ext]), [[manual, null]]);
  // no goal: stays in the inbox
  await inbox('_lx_app_9', doc({ id: '9', area: 'reading' }));
  assert.deepStrictEqual(await T('lfInboxOpen().map(x => x.docId)'), ['_lx_app_9']);
  assert.equal((await docs())._lx_app_9.seen, undefined);
  // a confirmed block and its import count once
  await inbox('_lx_app_10', doc({ id: '10', start: '2027-03-03T18:00:00+01:00', end: '2027-03-03T19:00:00+01:00' }));
  await run('lfConfirmSession("ev1", true)');
  assert.equal((await checks('gym')).length, 2);
}, { now: '2027-03-04T12:00:00+01:00', events });

const years = () => Promise.all([
  [{}, '2026-11-30T12:00:00+01:00', 2026],
  [{}, '2026-12-01T12:00:00+01:00', 2027],
  [{ _life_2026: { year: 2026 }, _life_2027: { year: 2027 } }, '2026-12-05T12:00:00+01:00', 2026],
  [{ _life_2027: { year: 2027 } }, '2026-10-05T12:00:00+01:00', 2027],
  [{ _life_2026: { year: 2026 } }, '2027-03-05T12:00:00+01:00', 2027],
].map(([docs, now, want]) => app(docs, async ({ T }) => assert.equal(await T('lfYear()'), want, now), { now })));

(async () => {
  for (const test of [reading, writing, sessions, imports, years]) await test();
  console.log('ok life-store');
})().catch(app.die);
