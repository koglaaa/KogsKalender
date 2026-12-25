// The Life goal engine (src/js/life-core.js) without a page: plain data in, figures out.
// Run: node tests/life.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'life-core.js'), 'utf8');
const names = 'lfYmd,lfAdd,lfDiff,lfWeekStart,lfWeekKey,lfWeeks,lfModeOn,lfLevel,lfRampLevel,lfWeekTarget,lfExpected,' +
  'lfStats,lfSimulate,lfCapacity,lfHeat,lfRandom,lfFisher,lfSpearman,lfPatterns,lfPatternNeeds,lfCandidates,lfInsights,lfPush,' +
  'lfCoverState,lfSteadyWords,lfWrapped,lfQty,lfDayText,lfDeltas,lfAsOf,lfChange,LF_SOURCES,LF_AREAS';
const L = new Function(src + ';return {' + names + '}')();

const eq = assert.deepStrictEqual;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.011, (msg || '') + ' ' + a + ' != ' + b);
const at = (d, h = 12, m = 0) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h, m).getTime();
/* no NaN or Infinity anywhere in a result */
const finite = (x, where = 'result') => {
  if (typeof x === 'number') assert.ok(Number.isFinite(x), where + ' = ' + x);
  else if (x && typeof x === 'object') for (const k of Object.keys(x)) finite(x[k], where + '.' + k);
  else if (typeof x === 'string') assert.ok(!/NaN|Infinity|undefined/.test(x), where + ' = ' + x);
};
const year = { from: '2027-01-01', to: '2027-12-31' };
const gym = { id: 'gym', name: 'Gym', area: 'fitness', kind: 'rhythm', unit: 'sessions', min: 2, std: 3, stretch: 4,
  level: 'std', ramp: false, minutes: 60, prio: 2, ...year };
const save = { id: 'save', name: 'Save 10,000', area: 'finance', kind: 'total', unit: '€', start: 0, target: 10000,
  step: 500, prio: 2, ...year };
const books = { id: 'books', name: 'Books', area: 'reading', kind: 'total', unit: 'books', start: 0, target: 12,
  step: 1, minutesPer: 360, ...year };
const trip = { id: 'trip', name: 'Trip', area: 'travel', kind: 'steps', from: '2027-01-01', to: '2027-04-03',
  steps: [{ id: 's1', t: 'Book train', due: '2027-03-06' }, { id: 's2', t: 'Pack', due: '2027-04-01' }] };
const ent = (g, list) => list.map(([d, v]) => ({ g, d, v }));
/* n sessions on the first n days of every week from `monday` */
const weekly = (g, monday, weeks, n) => {
  const out = [];
  for (let w = 0; w < weeks; w++) for (let i = 0; i < n; i++) out.push({ g, d: L.lfAdd(monday, w * 7 + i), v: 1 });
  return out;
};

// ISO weeks at the year change and around the clock changes
eq(L.lfWeekStart('2027-01-01'), '2026-12-28');
eq(L.lfWeekKey('2027-01-01'), '2026-W53');
eq(L.lfWeekKey('2027-01-03'), '2026-W53');
eq(L.lfWeekKey('2027-01-04'), '2027-W01');
eq(L.lfWeekKey(at('2027-03-28')), '2027-W12');
eq(L.lfWeekStart('2027-03-28'), '2027-03-22');
eq(L.lfWeekKey('2027-10-31'), '2027-W43');
eq(L.lfWeekStart(new Date(2027, 9, 31, 23, 30)), '2027-10-25');
eq(L.lfAdd('2027-03-27', 2), '2027-03-29');
eq(L.lfAdd('2027-10-30', 2), '2027-11-01');
eq(L.lfDiff('2027-03-22', '2027-03-29'), 7);
eq(L.lfDiff('2027-10-25', '2027-11-01'), 7);
eq(L.lfWeeks('2027-03-22', '2027-04-05'), ['2027-03-22', '2027-03-29', '2027-04-05']);
eq(L.lfWeekTarget(gym, '2027-03-22', []).target, 3);
eq(L.lfWeekTarget(gym, '2027-10-25', []).days, 7);

// text
eq(L.lfQty(save, 3250), '€3,250');
eq(L.lfQty({ unit: 'h' }, 2.5), '2.5 h');
eq(L.lfQty(gym, 1), '1 session');
eq(L.lfQty(gym, 3), '3 sessions');
eq(L.lfDayText('2027-01-09'), 'Sat 9.1.');

// modes and levels
const modes = [{ id: 'e', kind: 'exam', from: '2027-01-11', to: '2027-01-24' },
  { id: 'h', kind: 'holiday', from: '2027-01-18', to: '2027-01-21' }];
eq(L.lfModeOn(modes, '2027-01-12'), 'exam');
eq(L.lfModeOn(modes, '2027-01-19'), 'holiday', 'the later-starting mode wins');
eq(L.lfModeOn(modes, '2027-02-01'), 'normal');
eq(L.lfLevel(gym, 'exam'), 'min');
eq(L.lfLevel({ area: 'study', level: 'min', stretch: 20 }, 'exam'), 'stretch');
eq(L.lfLevel({ area: 'study', level: 'min' }, 'exam'), 'std');
eq(L.lfLevel(gym, 'holiday'), 0);
eq(L.lfLevel(gym, 'recovery'), 'min');

// proration: 3 days of 3 per week = 1.29, 5 days = 2.14
eq(L.lfWeekTarget(gym, '2026-12-28', []), { target: 1, paused: false, days: 3, level: 'std' });
eq(L.lfWeekTarget(gym, '2027-12-27', []).target, 2);
eq(L.lfWeekTarget(gym, '2027-01-11', modes).target, 2);
/* 4 holiday days, 3 exam days at 2 = 0.86 */
eq(L.lfWeekTarget(gym, '2027-01-18', modes), { target: 1, paused: false, days: 3, level: null });
/* 4 exam days at 2 and 3 normal days at 3 = 2.43 */
eq(L.lfWeekTarget(gym, '2027-01-04', [{ kind: 'exam', from: '2027-01-04', to: '2027-01-07' }]).target, 2);
eq(L.lfWeekTarget(gym, '2027-01-04', [{ kind: 'holiday', from: '2027-01-01', to: '2027-01-10' }]).paused, true);
const rare = { ...gym, std: 0.5, min: 0.5 };
eq(L.lfWeekTarget({ ...rare, from: '2027-01-07' }, '2027-01-04', []).target, 1, '4 days that round to 0 give 1');
eq(L.lfWeekTarget({ ...rare, from: '2027-01-08' }, '2027-01-04', []).target, 0);
eq(L.lfWeekTarget({ ...gym, unit: 'h', std: 2.5 }, '2026-12-28', []).target, 1, 'hours round to halves');

// ramp: minimum for the first 28 days
const ramp = { ...gym, ramp: true, from: '2027-01-04' };
eq(L.lfRampLevel(ramp, '2027-01-31'), 'min');
eq(L.lfRampLevel(ramp, '2027-02-01'), 'std');
eq(L.lfWeekTarget(ramp, '2027-01-25', []).target, 2);
eq(L.lfWeekTarget(ramp, '2027-02-01', []).target, 3);

// expected
eq(L.lfExpected(gym, at('2027-01-13'), []), 4, 'weeks 1 + 3, 2 days of this week floor to 0');
eq(L.lfExpected(gym, at('2027-01-16'), []), 6);
eq(L.lfExpected(gym, at('2026-12-30'), []), 0);
near(L.lfExpected(save, at('2027-07-02'), []), 4986.3);
const summer = [{ kind: 'holiday', from: '2027-02-01', to: '2027-02-28' }];
near(L.lfExpected(books, at('2027-03-01'), summer), 12 * 31 / 337, 'holidays do not count');
near(L.lfExpected(save, at('2027-03-01'), summer), 10000 * 59 / 365, 'for finance they do');
eq(L.lfExpected(trip, at('2027-03-06'), []), 1);
eq(L.lfStats(gym, [], at('2027-02-01'), []).target, 156, '1 + 51 weeks of 3 + 2');

// savings over 2027
const paid = ent('save', [['2027-01-01', 1000], ['2027-02-01', 1000], ['2027-03-01', 1050]]);
let s = L.lfStats(save, paid, at('2027-03-02'), []);
finite(s);
eq(s.value, 3050);
near(s.expected, 1643.84);
near(s.diff, 1406.16);
eq([s.state, s.early, s.bufferDays, s.pct], ['ahead', false, 51, 31]);
near(s.pace, 256.25, '2050 in 56 days');
near(s.forecast, 14178.57);
near(s.need, 160.03);
near(s.needMonth, 699.51);
eq(s.finish, '2027-09-08');

// books ahead and behind, with days of buffer
const read = dates => dates.map(d => ({ g: 'books', d, v: 1 }));
s = L.lfStats(books, read(['2027-05-10', '2027-05-20', '2027-06-01', '2027-06-10']), at('2027-07-02'), []);
eq([s.state, s.bufferDays, s.value], ['behind', -60, 4]);
near(s.pace, 0.5);
near(s.forecast, 17);
s = L.lfStats(books, read(['2027-02-01', '2027-04-01', '2027-06-01']), at('2027-07-02'), []);
eq([s.state, s.bufferDays], ['risk', -91]);
near(s.forecast, 6.25);
s = L.lfStats(books, ent('books', [['2027-06-01', 9]]), at('2027-07-02'), []);
eq([s.state, s.bufferDays], ['ahead', 92]);

// early flag: 14 days and 3 entries; a time source needs 3 different days
const three = ent('books', [['2027-01-02', 1], ['2027-01-02', 1], ['2027-01-03', 1]]);
s = L.lfStats(books, three, at('2027-01-14'), []);
eq([s.early, s.forecast, s.finish], [true, null, null], '13 days');
eq(L.lfStats(books, three, at('2027-01-15'), []).early, false);
eq(L.lfStats(books, three.slice(1), at('2027-02-01'), []).early, true);
eq(L.lfStats({ ...books, source: { type: 'time' } }, three, at('2027-02-01'), []).early, true);

// edge cases never give NaN or Infinity
for (const [goal, list, now] of [
  [gym, [], '2027-05-05'], [save, [], '2027-05-05'], [trip, [], '2027-05-05'],
  [gym, [], '2026-12-30'], [save, paid, '2028-02-02'], [gym, [], '2028-02-02'],
  [{ ...save, start: 500, target: 100 }, paid, '2027-05-05'], [{ ...trip, steps: undefined }, [], '2027-03-05'],
  [{ id: 'x' }, [], '2027-05-05'], [{ id: 'x', kind: 'total' }, [], '2027-05-05'],
  [{ id: 'x', kind: 'steps' }, [], '2027-05-05'], [{ ...save, archived: true }, paid, '2027-12-31'],
]) {
  finite(L.lfStats(goal, list, at(now), []));
  finite(L.lfSimulate(goal, list, at(now), []));
}
eq(L.lfStats(gym, [], new Date(2026, 11, 30), []).state, 'waiting');
s = L.lfStats(save, paid, at('2028-02-02'), []);
eq([s.need, s.forecast, s.state], [null, 3050, 'risk']);
s = L.lfStats({ ...save, target: 3000 }, paid, at('2027-04-02'), []);
eq([s.state, s.finish, s.need], ['done', '2027-03-01', 0]);
s = L.lfStats({ ...trip, steps: undefined }, [], at('2027-03-05'), []);
eq([s.value, s.target, s.pct, s.state], [0, 0, 0, 'on']);
eq(L.lfStats(trip, [], at('2027-03-10'), []).state, 'behind');
eq(L.lfStats(trip, [], at('2027-03-21'), []).state, 'risk', 'more than 14 days overdue');
eq(L.lfStats(trip, [], at('2027-04-02'), []).state, 'risk', 'two overdue');

// rhythm state from the last 4 finished weeks
const feb = at('2027-02-08');
const stateWith = n => L.lfStats(gym, weekly('gym', '2027-01-11', 4, n), feb, []).state;
eq([stateWith(4), stateWith(3), stateWith(2), stateWith(1)], ['ahead', 'on', 'risk', 'risk']);
s = L.lfStats(gym, [...weekly('gym', '2027-01-11', 4, 2), ...weekly('gym', '2027-01-25', 1, 1)], feb, []);
eq(s.state, 'behind', '9 of 12');
eq(s.week, { done: 0, target: 3, left: 3, daysLeft: 7, paused: false });
eq(s.hitWeeks, { hit: 1, of: 6 });
eq(L.lfStats(gym, [], feb, [{ kind: 'holiday', from: '2027-02-08', to: '2027-02-14' }]).state, 'paused');

// the simulator agrees with the figures when nothing is changed
for (const [goal, list] of [[save, paid], [gym, weekly('gym', '2027-01-04', 8, 2)]]) {
  const st = L.lfStats(goal, list, at('2027-03-02'), summer);
  const sim = L.lfSimulate(goal, list, at('2027-03-02'), summer);
  eq([sim.forecast, sim.finish, sim.need], [st.forecast, st.finish, st.need]);
  eq(sim.points.length, 12);
  near(sim.points[11].value, st.forecast);
  near(sim.points[11].plan, goal === save ? 10000 : st.target);
}
let sim = L.lfSimulate(save, paid, at('2027-03-02'), [], { perWeek: 100, target: 8000 });
near(sim.forecast, 3050 + 100 * 304 / 7);
near(sim.surplus, sim.forecast - 8000);
near(sim.points[0].value, 1000);
near(L.lfSimulate(save, paid, at('2027-03-02'), [], { perMonth: 304.375 }).forecast, 3050 + 70 * 304 / 7);
near(L.lfSimulate(gym, [], at('2027-03-02'), [], { level: 'stretch' }).forecast, 4 * 304 / 7);

// capacity: 168 - 56 sleep - 21 daily - 40 fixed = 51, 15% buffer
const study = { id: 'study', name: 'Study', area: 'study', kind: 'rhythm', unit: 'h', min: 30, std: 35, stretch: 40,
  level: 'std', prio: 3, ...year };
const balance = { sleep: 8, daily: 3, fixed: 40, buffer: 0.15 };
let cap = L.lfCapacity([gym, books, study, trip], balance);
finite(cap);
eq([cap.total, cap.sleepH, cap.dailyH, cap.fixedH, cap.bufferH, cap.free], [168, 56, 21, 40, 7.65, 43.35]);
eq(cap.rows.map(r => r.h), [3, 1.38, 35]);
eq([cap.goalsH, cap.left, cap.over, cap.fixes], [39.38, 3.97, false, []]);
cap = L.lfCapacity([gym, books, study], { ...balance, fixed: 50 });
eq([cap.left, cap.over], [-4.53, true]);
eq(cap.fixes, [{ id: 'study', name: 'Study', from: 'std', to: 'min', saves: 5 }]);
cap = L.lfCapacity([gym, study], { ...balance, fixed: 50 }, { levels: { study: 'stretch' } });
eq(cap.fixes[0], { id: 'study', name: 'Study', from: 'stretch', to: 'min', saves: 10 });
finite(L.lfCapacity([], {}));

// heat: distinct goals per day
const heat = L.lfHeat({ gym: ent('gym', [['2027-01-05', 1], ['2027-01-05', 1]]), books: read(['2027-01-05']),
  save: ent('save', [['2026-12-31', 5]]) }, [gym, books, save], 2027);
eq([...heat], [['2027-01-05', { n: 2, level: 2 }]]);

// Fisher and Spearman against known values
near(L.lfFisher(3, 1, 1, 3), 0.4857);
assert.ok(Math.abs(L.lfFisher(1, 9, 11, 3) - 0.0027594561852) < 1e-9);
assert.ok(Math.abs(L.lfSpearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 7]) - 0.8207826816681233) < 1e-9);
eq(L.lfSpearman([1, 2, 3], [4, 4, 4]), 0);

// patterns: real effects are found
const block = (hour, status, workedMin, cat = 'Uni') => ({ hour, status, workedMin, plannedMin: 60, cat });
const blocks = [];
for (let i = 0; i < 10; i++) blocks.push(block(9, 'done', 90), block(19, i < 2 ? 'done' : 'missed', i < 2 ? 90 : 0));
const weeks = [];
for (let i = 0; i < 12; i++) {
  const exam = i % 3 === 0;
  weeks.push({ key: 'w' + i, exam, values: { gym: exam ? 0.3 : 1, a: i / 12, b: i / 12 + 0.01 } });
}
const found = L.lfPatterns({ weeks, blocks, names: { gym: 'Gym', a: 'Reading', b: 'Cooking' } });
finite(found);
eq(found.map(p => p.id), ['duration:Uni', 'daytime', 'exam:gym', 'pair:a:b']);
eq(found[0].stat, 1.5);
eq(found[2].text, 'Gym is 70 points lower in exam weeks');
for (const p of found) assert.ok(/^n = \d+ .*Association, not proof of a cause\.$/.test(p.detail), p.detail);
// too little data gives nothing
eq(L.lfPatterns({ weeks: weeks.slice(0, 7), blocks: blocks.slice(0, 7), names: {} }), []);
eq(L.lfPatterns({}), []);
// pure noise gives few false hits
let hits = 0;
for (let seed = 1; seed <= 40; seed++) {
  const r = L.lfRandom(seed);
  const noise = {
    weeks: Array.from({ length: 16 }, () => ({ exam: r() < 0.3, values: { a: r(), b: r(), c: r(), d: r() } })),
    blocks: Array.from({ length: 60 }, () => {
      const worked = r() < 0.7;
      return block(8 + Math.floor(r() * 13), worked ? 'done' : 'missed', worked ? 50 + r() * 20 : 0);
    }),
  };
  hits += L.lfPatterns(noise).length;
}
assert.ok(hits <= 10, 'false hits in 40 runs: ' + hits);

// insights
const plan = { year: 2027, started: '2027-01-01', modes: [], prefs: { days: [1, 2, 3, 4, 5, 6], from: '17:00',
  to: '21:00' }, notify: { level: 'balanced', max: 3, areas: {}, quietFrom: '22:00', quietTo: '07:00' } };
const ctx = (now, goals, lists = {}, extra = {}) => ({ now, plan, goals, sessions: [], free: null,
  reviews: new Set(), state: {}, week: {}, ...extra,
  stats: new Map(goals.map(g => [g.id, L.lfStats(g, lists[g.id] || [], now, (extra.plan || plan).modes)])) });
const run = c => {
  const out = L.lfInsights(c);
  finite(out);
  return out;
};
const of = (c, type) => run(c).find(i => i.type === type);
const thu = at('2027-03-04');
const full = { gym: weekly('gym', '2027-01-04', 8, 3) };

// confirm: ended within 7 days and still planned
const session = (s, state = 'planned', id = 'ev1') => ({ id, g: 'gym', s, e: s + 36e5, state });
let i = of(ctx(thu, [gym], full, { sessions: [session(at('2027-03-03', 18))] }), 'confirm');
eq([i.key, i.score, i.action.label, i.action.alt, i.action.sessionId], ['confirm:gym:ev1', 90, 'Yes', 'No', 'ev1']);
eq(of(ctx(thu, [gym], full, { sessions: [session(at('2027-02-24', 18))] }), 'confirm'), undefined);
eq(of(ctx(thu, [gym], full, { sessions: [session(at('2027-03-03', 18), 'done')] }), 'confirm'), undefined);
eq(of(ctx(thu, [gym], full, { sessions: [session(at('2027-03-05', 18))] }), 'confirm'), undefined);

// opportunity: a slot of the session's length within the preferred hours
const free = [{ s: at('2027-03-04', 16, 30), e: at('2027-03-04', 17, 30) },
  { s: at('2027-03-05', 18), e: at('2027-03-05', 23) }];
i = of(ctx(thu, [gym], full, { free }), 'opportunity');
eq(i.action, { kind: 'schedule', label: 'Schedule', goalId: 'gym', s: at('2027-03-05', 18), e: at('2027-03-05', 19) });
eq([i.key, i.text], ['opportunity:gym:2027-W09', 'Free on Fri 5.3. at 18:00.']);
eq(of(ctx(thu, [gym], full, { free: null }), 'opportunity'), undefined);
/* meals and tasks count by themselves: no session is offered for them */
for (const type of ['meals', 'tasks'])
  eq(of(ctx(thu, [{ ...gym, minutes: type === 'meals' ? 0 : 60, source: { type } }], full, { free }), 'opportunity'), undefined);
eq(of(ctx(thu, [gym], full, { free: free.slice(0, 1) }), 'opportunity'), undefined);
eq(of(ctx(at('2027-03-01'), [gym], full, { free }), 'opportunity'), undefined, 'Monday, plenty of days left');
const three3 = [1, 2, 3].map(n => session(at('2027-03-05', 8 + n * 3), 'planned', 'p' + n));
eq(of(ctx(thu, [gym], full, { free, sessions: three3 }), 'opportunity'), undefined, 'all planned');

// warning: a routine only while this week is not covered, whatever the weeks before were; finance gets a private text
const lagging = { gym: weekly('gym', '2027-01-04', 8, 1) };
i = of(ctx(thu, [gym], lagging), 'warning');
eq([i.title, i.score, i.text], ['Gym: 3 sessions to plan', 55, '0 of 3 sessions done this week.']);
eq(of(ctx(thu, [gym], lagging, { sessions: [1, 2, 3].map(n => session(at('2027-03-05', 8 + n * 3), 'planned', 'c' + n)) }), 'warning'), undefined, 'covered by what is planned');
eq([L.lfCoverState(3, 0, 3), L.lfCoverState(2, 1, 3), L.lfCoverState(2, 0, 3), L.lfCoverState(2, 1, 3, true)], ['hit', 'ok', 'risk', 'miss']);
i = of(ctx(at('2027-07-02'), [save], { save: paid }), 'warning');
eq(i.private, 'A finance goal needs a look.');
assert.ok(i.why.includes('€3,050') && !/[€\d]/.test(i.private));
eq(of(ctx(thu, [gym], { gym: weekly('gym', '2027-01-04', 9, 3) }), 'warning'), undefined, 'this week reached');
eq(of(ctx(at('2027-01-10'), [gym]), 'warning'), undefined, 'early');

/* an amount with a part of one as something to do; the weeks must average the figure shown */
eq([1.8, 3.6, 2.5, 1.2, 0.4, 2, 1.96].map(L.lfSteadyWords), ['about 2 a week, with one lighter week in five', 'about 4 a week, with two lighter weeks in five',
  '2 and 3 in turns', 'about 1 a week, with one fuller week in five', 'about 4 weeks in ten with one', '', '']);

// capacity: next week's plan plus goal time that is not in it yet
i = of(ctx(thu, [gym], full, { week: { plannedH: 40, capacityH: 41 } }), 'capacity');
eq([i.key, i.text, i.action.kind], ['capacity:2027-W10', '2 h more than fits.', 'planweek']);
eq(of(ctx(thu, [gym], full, { week: { plannedH: 40, capacityH: 43 } }), 'capacity'), undefined);

// deadline and travel: one per goal, the higher score wins
i = of(ctx(thu, [{ ...trip, area: 'habit' }]), 'deadline');
eq([i.score, i.title], [85, 'Book train is due Sat 6.3.']);
eq(of(ctx(at('2027-02-01'), [{ ...trip, area: 'habit' }]), 'deadline'), undefined);
i = of(ctx(at('2027-03-10'), [trip]), 'travel');
eq([i.key, i.title], ['travel:trip:30', 'Trip in 24 days']);
eq(of(ctx(at('2027-03-01'), [trip]), 'travel'), undefined);
eq(run(ctx(thu, [trip])).filter(x => x.goalId).map(x => x.type), ['deadline'], 'one per goal');
eq(run(ctx(thu, [gym], { gym: weekly('gym', '2027-01-04', 8, 1) }, { sessions: [session(at('2027-03-02')), session(at('2027-03-03'), 'planned', 'ev2')] }))
  .filter(x => x.goalId === 'gym').map(x => x.type), ['confirm', 'confirm', 'warning'], 'confirm is exempt');

// milestone: passed within the last 7 days
i = of(ctx(thu, [save], { save: paid }), 'milestone');
eq([i.key, i.title], ['milestone:save:25', 'Save 10,000: 25% reached']);
eq(of(ctx(at('2027-03-20'), [save], { save: paid }), 'milestone'), undefined);
i = of(ctx(at('2027-01-29'), [{ ...gym, from: '2027-01-04' }], { gym: weekly('gym', '2027-01-04', 4, 3) }), 'milestone');
eq(i.title, 'Gym: 10 sessions reached');

// forecast
i = of(ctx(at('2027-03-15'), [save], { save: paid }), 'forecast');
eq([i.score, i.action.kind], [30, 'goal']);
eq(of(ctx(at('2027-03-15'), [{ ...save, target: 20000 }], { save: paid }), 'forecast'), undefined);

// recovery
i = of(ctx(thu, [], {}, { week: { daysWithWork: 7 } }), 'recovery');
eq([i.action.mode, i.why], ['recovery', 'Work on each of the last 7 days.']);
assert.ok(of(ctx(thu, [], {}, { week: { nextDaysWithWork: 7 } }), 'recovery'));
eq(of(ctx(thu, [], {}, { week: { daysWithWork: 6 } }), 'recovery'), undefined);

// review: Sunday 17:00 to Tuesday, first 5 days of a month and quarter
const reviews = (now, done = []) => run(ctx(now, [], {}, { reviews: new Set(done) }))
  .filter(x => x.type === 'review').map(x => x.action.review);
eq(reviews(at('2027-03-14', 16)), []);
eq(reviews(at('2027-03-14', 17)), ['2027-W10']);
eq(reviews(at('2027-03-16')), ['2027-W10']);
eq(reviews(at('2027-03-17')), []);
eq(reviews(at('2027-04-02')), ['2027-03', '2027-Q1']);
eq(reviews(at('2027-04-02'), ['2027-03']), ['2027-Q1']);

// suggest a lower or higher level after 4 weeks
i = of(ctx(feb, [{ ...gym, std: 4, stretch: 5 }], { gym: weekly('gym', '2027-01-11', 4, 2) }), 'suggest');
eq(i.action.level, 'min', 'on a Monday with all days left, the weeks before weigh more than the open week');
const easy = ctx(feb, [gym], { gym: weekly('gym', '2027-01-11', 4, 4) });
i = of(easy, 'suggest');
eq([i.title, i.action.level], ['Raise Gym?', 'stretch']);
eq(of(ctx(feb, [{ ...gym, hist: [{ at: '2027-01-20', level: 'min' }] }], { gym: weekly('gym', '2027-01-11', 4, 4) }), 'suggest'),
  undefined, 'the level changed within the 4 weeks');
const slack = ctx(feb, [gym], { gym: weekly('gym', '2027-01-11', 4, 1) });
slack.stats.get('gym').state = 'on';
eq(of(slack, 'suggest').action.level, 'min');

// paused goals: deadlines only; archived goals: nothing
const holiday = { ...plan, modes: [{ kind: 'holiday', from: '2027-02-08', to: '2027-02-14' }] };
eq(run(ctx(feb, [gym], { gym: weekly('gym', '2027-01-11', 4, 4) }, { plan: holiday })).filter(x => x.goalId), []);
eq(run(ctx(thu, [{ ...trip, archived: true }])).filter(x => x.goalId), []);

// hidden keys, learning factor, priority
eq(run({ ...easy, state: { hide: { 'suggest:gym:2027-W06': feb + 1 } } }).some(x => x.type === 'suggest'), false);
assert.ok(of({ ...easy, state: { hide: { 'suggest:gym:2027-W06': feb - 1 } } }, 'suggest'));
eq(of(easy, 'suggest').score, 40);
eq(of({ ...easy, state: { acted: { suggest: 6 } } }, 'suggest').score, 60, 'factor capped at 1.5');
eq(of({ ...easy, state: { off: { suggest: 20 } } }, 'suggest').score, 20, 'at least 0.5');
eq(of({ ...easy, state: { off: { suggest: 2 } } }, 'suggest').score, 26.67);
eq(of({ ...easy, goals: [{ ...gym, prio: 1 }] }, 'suggest').score, 44);

// two goals are not offered the same hour, the more important one chooses first
const two = run(ctx(thu, [{ ...gym, id: 'b', prio: 3 }, { ...gym, prio: 1 }], { ...full, b: weekly('b', '2027-01-04', 8, 3) },
  { free: [{ s: at('2027-03-05', 17), e: at('2027-03-05', 21) }] })).filter(x => x.type === 'opportunity');
eq(two.map(x => [x.goalId, x.action.s]), [['gym', at('2027-03-05', 17)], ['b', at('2027-03-05', 18, 15)]]);

// a cancelled appointment: its time goes to the most important routine with something open
const lost = (h, m = 60) => ({ s: at('2027-03-05', h), e: at('2027-03-05', h) + m * 6e4 });
const open5 = [{ s: at('2027-03-05', 14), e: at('2027-03-05', 18) }];
const freed = (goals, more) => run(ctx(thu, goals, full, { free: open5, gone: [lost(15)], ...more })).filter(x => /gone/.test(x.title));
i = freed([gym])[0];
eq([i.type, i.score, i.title, i.text], ['opportunity', 65, 'Fri 5.3.: your 15:00 appointment is gone', 'Time for Gym?']);
eq([i.action.s, i.action.e], [at('2027-03-05', 15), at('2027-03-05', 16)], 'the freed hours, not the whole gap');
eq(freed([{ ...gym, prio: 3 }, { ...gym, id: 'swim', name: 'Swim', prio: 1 }])[0].goalId, 'swim');
eq(freed([gym], { gone: [lost(15, 45)] }), [], 'too short');
eq(freed([gym], { free: [] }), [], 'something else is there now');
eq(freed([gym], { free: null }), [], 'calendar missing');
eq(freed([gym], { sessions: three3 }), [], 'nothing open any more');

// meals: a portion for an empty slot, the list before the first cooking day
const food = { tomorrow: '2027-03-05', empty: ['dinner'], left: [{ name: 'Lentil soup', n: 1 }], shop: { week: '2027-W09', d: '2027-03-06', n: 5 } };
i = of(ctx(thu, [], {}, { meals: food }), 'meal');
eq([i.key, i.title, i.text, i.area], ['meal:2027-03-05', "Tomorrow's dinner is open", '1 portion of Lentil soup is left.', 'food']);
eq(of(ctx(thu, [], {}, { meals: { ...food, empty: [] } }), 'meal'), undefined);
eq(of(ctx(thu, [], {}, { meals: { ...food, left: [] } }), 'meal'), undefined);
eq(of(ctx(thu, [], {}, { meals: food }), 'shop').title, 'Shopping before Sat 6.3.');
eq(of(ctx(thu, [], {}, { meals: { ...food, shop: { ...food.shop, n: 0 } } }), 'shop'), undefined);
eq(of(ctx(at('2027-03-01'), [], {}, { meals: food }), 'shop'), undefined, 'too early');
// a busy next week without meals, only when it was asked for
i = of(ctx(thu, [], {}, { meals: { nextWeek: { monday: '2027-03-08', days: ['2027-03-09', '2027-03-10'] } } }), 'mealweek');
eq([i.title, i.text, i.action], ["Next week's dinners are not planned", '2 evenings leave little time to cook.', { kind: 'meals', label: 'Plan my meals', monday: '2027-03-08' }]);
eq(of(ctx(thu, [], {}, { meals: { ...food, nextWeek: null } }), 'mealweek'), undefined);

// solved, over or already agreed: no reminder any more
const poor = { gym: weekly('gym', '2027-01-04', 8, 1) };
/* an agreed extra amount is about the weeks before: an open week is still open */
assert.ok(of(ctx(thu, [{ ...gym, catchUp: { at: '2027-03-01', n: 4, per: 'week' } }], poor), 'warning'));
eq(of(ctx(thu, [{ ...gym, to: '2027-02-28' }], poor), 'warning'), undefined, 'the goal has ended');
const raised = { ...gym, level: 'stretch', hist: [{ at: '2027-02-15', level: 'std' }] };
eq(of(ctx(feb, [raised], { gym: weekly('gym', '2027-01-11', 4, 4) }), 'suggest'), undefined, 'set for next week');
eq(L.lfCandidates({ ...easy, state: { hide: { 'suggest:gym:2027-W06': feb + 1 } } }).some(x => x.type === 'suggest'), true);

// what is still missing for patterns
eq(L.lfPatternNeeds({ weeks: weeks.slice(0, 5), blocks }).map(x => x.have), [5, 2, 12, 10]);
eq(L.lfPatternNeeds({}).map(x => [x.have, x.need]), [[0, 8], [0, 3], [0, 8], [0, 8]]);
eq(found[1].view.bars.map(b => b.n), [10, 10]);
eq(found[3].view.dots.length, 12);

// push: level, areas, quiet hours over midnight, daily limit
const list = [90, 60, 55, 40, 35].map((score, n) => ({ key: 'k' + n, score, area: n ? 'fitness' : 'plan' }));
const push = (notify, now = thu, state = {}) => L.lfPush(list, { notify }, state, now).map(x => x.key);
eq(push({ level: 'minimal', max: 9 }), ['k0']);
eq(push({ level: 'balanced', max: 9 }), ['k0', 'k1', 'k2']);
eq(push({ level: 'proactive', max: 9 }), ['k0', 'k1', 'k2', 'k3', 'k4']);
eq(push({ level: 'proactive', max: 2 }), ['k0', 'k1']);
eq(push({ level: 'balanced', max: 3, areas: { fitness: false } }), ['k0']);
eq(push({ max: 3 }, thu, { shown: { day: '2027-03-04', keys: ['k0'] } }), ['k1', 'k2']);
eq(push({ max: 3 }, thu, { shown: { day: '2027-03-03', keys: ['k0'] } }), ['k0', 'k1', 'k2']);
const quiet = { quietFrom: '22:00', quietTo: '07:00' };
eq(push(quiet, at('2027-03-04', 23)), []);
eq(push(quiet, at('2027-03-04', 6, 59)), []);
eq(push(quiet, at('2027-03-04', 7)).length, 3);
eq(push(quiet, at('2027-03-04', 21, 59)).length, 3);

// wrapped: original against final targets
const w = L.lfWrapped(ctx(at('2027-12-31'), [{ ...gym, hist: [{ at: '2027-01-01', std: 4 }] },
  { ...save, target: 3000, hist: [{ at: '2027-01-01', target: 2000 }] }, trip], { ...full, save: paid }));
finite(w);
eq([w.year, w.count, w.done, w.sessions, w.changed], [2027, 3, 1, 24, 2]);
eq(w.goals.map(g => [g.original, g.final]), [[4, 3], [2000, 3000], [2, 2]]);

// areas and sources
eq(L.LF_AREAS.length, 8);
assert.ok(L.LF_SOURCES.includes('meals'));

// limit: a ceiling per month or week
const spend = { id: 'spend', name: 'Takeaway', area: 'finance', kind: 'limit', period: 'month', target: 300,
  unit: '€', ...year };
const bills = ent('spend', [['2027-01-05', 280], ['2027-02-03', 350], ['2027-04-02', 60]]);
s = L.lfStats(spend, bills, at('2027-04-05'), []);
finite(s);
eq([s.value, s.target, s.pct, s.state, s.projected], [60, 300, 20, 'on', null], 'under a quarter: no projection');
eq(s.kept, { hit: 1, of: 2 }, 'March has no entry: unknown');
s = L.lfStats(spend, ent('spend', [['2027-04-02', 100]]), at('2027-04-08'), []);
eq([s.projected, s.state], [375, 'behind']);
eq(L.lfStats(spend, ent('spend', [['2027-04-02', 301]]), at('2027-04-02'), []).state, 'behind', 'over');
const coffee = { ...spend, id: 'c', period: 'week', target: 3, unit: 'cups' };
s = L.lfStats(coffee, ent('c', [['2027-03-01', 1], ['2027-03-02', 1], ['2027-03-09', 1]]), at('2027-03-09'), []);
eq([s.value, s.projected, s.state, s.kept], [1, 3.5, 'behind', { hit: 1, of: 1 }]);
eq(L.lfCapacity([spend, gym], balance).rows.map(r => r.id), ['gym']);
eq(L.lfCapacity([{ ...spend, minutes: 60, std: 3 }], { ...balance, fixed: 160 }).fixes, []);
eq([...L.lfHeat({ spend: bills }, [spend], 2027)], []);
finite(L.lfSimulate(spend, bills, at('2027-04-08'), []));
eq(L.lfSimulate(spend, bills, at('2027-04-08'), []).points[1].value, 350);
const spent = ctx(at('2027-04-08'), [spend], { spend: ent('spend', [['2027-04-02', 320]]) });
i = of(spent, 'warning');
eq([i.key, i.title, i.why], ['warning:spend:2027-04', 'Takeaway is over the limit', '€320 of €300 this month.']);
assert.ok(!/\d/.test(i.private));
eq(L.lfWrapped(spent).goals[0].kept, { hit: 0, of: 0 });

// distinct: a day counts once
const days = { ...gym, id: 'rd', distinct: true };
eq(L.lfStats(days, ent('rd', [['2027-01-05', 1], ['2027-01-05', 1], ['2027-01-06', 3]]), at('2027-01-06'), []).value, 2);

// balance: check-ins are balances
const worth = { ...save, id: 'w', balance: true, start: 1000 };
const balances = ent('w', [['2027-03-01', 2500], ['2027-02-01', 1500]]);
eq(L.lfDeltas(worth, balances).map(e => e.v), [500, 1000]);
eq(L.lfStats(worth, balances, at('2027-03-02'), []).value, 2500);

// versions: a change never rewrites the past
const lower = L.lfChange(gym, { std: 2 }, '2027-02-01');
eq([lower.std, lower.hist.length, lower.hist[0].std, lower.hist[0].at], [2, 1, 3, '2027-02-01']);
eq([L.lfAsOf(lower, '2027-01-31').std, L.lfAsOf(lower, '2027-02-01').std], [3, 2]);
eq(L.lfWeekTarget(lower, '2027-01-25', []).target, 3);
eq(L.lfWeekTarget(lower, '2027-02-01', []).target, 2);
eq(L.lfExpected(lower, at('2027-02-08'), []), L.lfExpected(gym, at('2027-02-01'), []) + 2);
s = L.lfStats(lower, weekly('gym', '2027-01-11', 4, 3), at('2027-02-08'), []);
eq(s.recent.map(x => x.target), [3, 3, 3, 2]);
const twice = L.lfChange(lower, { std: 4, level: 'min' }, '2027-02-01');
eq([twice.hist.length, twice.hist[0].std, twice.hist[0].level, twice.std], [1, 3, 'std', 4]);
eq(L.lfChange(lower, { std: 3 }, '2027-02-01').hist, [], 'taken back the same day');
eq(L.lfChange(lower, { name: 'Lifting', std: 2 }, '2027-03-01').hist, lower.hist);
/* a future date: today keeps the old values; an earlier change replaces the pending one */
const later = L.lfChange(gym, { std: 4 }, '2027-06-07');
eq(L.lfStats(later, [], at('2027-03-02'), []).week.target, 3);
eq(L.lfWeekTarget(later, '2027-06-07', []).target, 4);
const sooner = L.lfChange(later, { std: 2 }, '2027-04-05');
eq([sooner.hist.length, sooner.hist[0].at, sooner.hist[0].std], [1, '2027-04-05', 3]);
/* the pending value, but from an earlier day; other fields leave the pending change alone */
const early = L.lfChange(later, { std: 4 }, '2027-04-05');
eq([early.hist[0].at, L.lfAsOf(early, '2027-04-05').std, L.lfAsOf(early, '2027-04-04').std], ['2027-04-05', 4, 3]);
eq(L.lfChange(later, { prio: 1 }, '2027-04-05').hist, later.hist);
eq(L.lfStats({ ...L.lfChange(save, { target: 20000 }, '2027-07-01') }, paid, at('2027-03-02'), []).target, 10000);

// nodata: missing is not zero
eq(L.lfStats(gym, [], at('2027-01-07'), []).state, 'risk');
eq(L.lfStats(gym, [], at('2027-01-08'), []).state, 'nodata');
eq(L.lfStats(save, [], at('2027-03-02'), []).state, 'nodata');
eq(L.lfStats(spend, [], at('2027-03-02'), []).state, 'nodata');
eq(L.lfStats(trip, [], at('2027-03-02'), []).state, 'on', 'steps are ticked, not logged');
const silent = ctx(at('2027-03-04'), [gym]);
eq(run(silent).filter(x => x.goalId).map(x => [x.type, x.score, x.action.kind]), [['nodata', 50, 'goal']]);

console.log('life tests passed');
