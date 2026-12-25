// What a week allows (src/js/life-week-rules.js) without a page: trips, policies, capacity, long tasks, occasions, sentences.
// Run: node tests/life-week-rules.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const names = 'lfAdd,lfYmd,lwWindows,lwBusy,lrTrips,lrTripPolicy,lrBlocks,lrCapacity,lrScale,lrChunks,lrOccasions,lrMetrics,lrSame,lrLearn,lrParse,lrCheck';
const L = new Function(read('life-core.js') + read('life-week-core.js') + read('life-week-rules.js') + ';return {' + names + '}')();
const eq = assert.deepStrictEqual, ok = assert.ok;
const at = (d, h = 12, m = 0) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h, m).getTime();
const MON = '2026-12-28', days = Array.from({ length: 7 }, (_, i) => L.lfAdd(MON, i)), windows = L.lwWindows(MON);
const ev = (id, name, d, a, b, more) => ({ id, name, s: at(d, a), e: at(d, b), ...more });

/* finding trips: separate days with the same name are one trip, birthdays and deadlines are none */
const attersee = [1, 2, 3, 4].map((n) => ev('a' + n, `Silvester am Attersee (Tag ${n}/4)`, L.lfAdd('2026-12-29', n), 8, 22, { kind: 'multi' }));
const long = { id: 'l', name: 'Skiing', s: at('2026-12-26', 0), e: at('2026-12-29', 0), kind: 'multi' };
const all = (d, name) => ({ id: name, name, s: at(d, 0), e: at(L.lfAdd(d, 1), 0), kind: 'allday' });
const busy = L.lwBusy([...attersee, long, all('2026-12-29', 'Birthday of Anna'), all('2026-12-30', 'Abgabe Projekt'), ev('x', 'Seminar', '2026-12-28', 9, 12)]);
const trips = L.lrTrips(busy, MON, days[6]);
eq(trips.map((t) => [t.name, t.from, t.to, t.ids.length]).sort(), [['Silvester am Attersee', '2026-12-30', '2027-01-02', 4], ['Skiing', '2026-12-26', '2026-12-28', 1]]);
ok(trips.every((t) => !t.is), 'nothing is decided for the user');
eq(L.lrTrips(L.lwBusy([]), MON, days[6]), []);

/* policies: a missing answer is never a yes */
const trip = { key: 'a1', name: 'Attersee', from: '2026-12-30', to: '2027-01-02', s: at('2026-12-30', 8), e: at('2027-01-02', 22) };
eq(L.lrTripPolicy(trip, 'goal:gym'), 'ask');
eq(L.lrTripPolicy({ ...trip, is: 'later', pol: { '*': 'yes' } }, 'goal:gym'), 'ask');
eq(L.lrTripPolicy({ ...trip, is: 'away', pol: { '*': 'no', 'goal:read': 'flex', 'task:t1': 'yes' } }, 'cat:Uni', 't1'), 'yes');
eq(L.lrTripPolicy({ ...trip, is: 'away', pol: { '*': 'no', 'goal:read': 'flex' } }, 'goal:read'), 'flex');
eq(L.lrTripPolicy({ ...trip, is: 'away', pol: {} }, 'cook'), 'ask');
eq(L.lrTripPolicy({ ...trip, is: 'free', pol: { '*': 'yes' } }, 'cook'), 'no');
eq(L.lrTripPolicy({ ...trip, is: 'usual' }, 'cook'), 'yes');
/* the gym on Friday 9–12 only, travel and packing block everything, a day that is excluded */
const gymTrip = { ...trip, is: 'away', pol: { '*': 'no', 'goal:gym': 'yes' }, win: { 'goal:gym': [{ d: '2027-01-01', from: '09:00', to: '12:00' }] }, travel: 90, prep: 60 };
const gymAt = (h) => L.lrBlocks([gymTrip], {}, 'goal:gym').some((b) => b.s < at('2027-01-01', h + 1) && b.e > at('2027-01-01', h));
eq([8, 9, 11, 12].map(gymAt), [true, false, false, true]);
const names2 = L.lrBlocks([gymTrip], {}, 'goal:gym').map((b) => b.name);
ok(names2.includes('Travel: Attersee') && names2.includes('Packing: Attersee'));
eq(L.lrBlocks([], { 'goal:gym': ['2026-12-29'] }, 'goal:gym').map((b) => [b.s, b.pol]), [[at('2026-12-29', 0), 'no']]);
eq(L.lrBlocks([], { 'goal:gym': ['2026-12-29'] }, 'cook'), []);

/* capacity: every minute once, whatever lies on top of each other */
const cap = L.lrCapacity({ busy, ops: [{ id: 'o', kind: 'task', s: at('2026-12-28', 11), e: at('2026-12-28', 14) }, { id: 'r', kind: 'rest', s: at('2026-12-29', 18), e: at('2026-12-29', 22) }],
  windows, keepfree: [], trips: [trip] });
for (const d of cap.days) eq(d.fixed + d.planned + d.kept + d.away + d.open, d.win);
eq([cap.days[0].fixed, cap.days[0].planned], [180, 120]);
eq(cap.fixed + cap.planned + cap.kept + cap.away + cap.open, cap.win);
eq(cap.days[2].open, 0);
eq(L.lrCapacity({ busy: [], ops: [], windows, now: at(days[6], 23) }).win, 0, 'the past is no room');

/* fewer days, fewer sessions; nothing is squeezed into the rest */
eq([L.lrScale({ n: 4, days: 7, left: 3 }), L.lrScale({ n: 3, floor: 2, days: 7, left: 1 }), L.lrScale({ n: 3, days: 7, left: 0 }), L.lrScale({ n: 3 })], [2, 1, 0, 3]);
for (const m of [15, 60, 150, 151, 300, 485]) eq(L.lrChunks(m).reduce((a, b) => a + b), m);
eq(L.lrChunks(300), [105, 105, 90]); eq(L.lrChunks(150), [150]);

/* occasions: one list without duplicates, what is there already is named */
const occ = L.lrOccasions({ days, trips: [{ ...trip, is: 'away' }], names: ['Groceries for the lake'] });
eq(new Set(occ.map((o) => o.id)).size, occ.length);
eq(occ.find((o) => o.id === 'groceries').has, 'Groceries for the lake');
eq(L.lrOccasions({ days, trips: [trip] }), [], 'not before the trip is explained');
eq(L.lrOccasions({ days: ['2027-03-01'] }), []);

/* figures and equality of plans */
const plan = [{ id: '1', kind: 'session', goalId: 'gym', s: at(MON, 18), e: at(MON, 19) }, { id: '2', kind: 'task', taskId: 't', s: at(MON, 13), e: at(MON, 14) }];
ok(L.lrSame(plan, [...plan].reverse())); ok(!L.lrSame(plan, plan.slice(1)));
const fig = L.lrMetrics({ ops: plan, busy: L.lwBusy([]), windows });
eq([fig.work, fig.goals, fig.evenings, fig.minutes], [60, 60, 6, 120]);

/* habits: from four different weeks on, missed ones do not count */
const wed = [0, 7, 14, 21].map((n) => ({ g: 'gym', s: at(L.lfAdd('2026-12-02', n), 18), state: 'done' })), now = at('2026-12-25');
eq(L.lrLearn(wed, { now }), [{ goal: 'gym', dow: 3, part: 'e', n: 4 }]);
eq(L.lrLearn([...wed.slice(1), wed[1], { ...wed[0], state: 'missed' }], { now }), []);

/* sentences */
const ctx = { week: MON, goals: [{ id: 'gym', name: 'Go to the gym', words: ['gym'] }, { id: 'read', name: 'Read a book' }], acts: ['goal:gym', 'goal:read', 'cat:Uni', 'cat:Tutoring', 'cat:Privat', 'cook', 'shop'],
  tasks: [{ id: 'k', name: 'Korrektur A' }, { id: 'p', name: 'Phone bill' }], trips: [trip], ops: [] };
const says = (t) => L.lrParse(t, ctx);
eq(says('Regenerate the rest'), [{ cmd: 'regen' }]);
eq(says('Make it less intensive'), [{ cmd: 'level', v: 'relaxed' }]);
eq(says("I can't go to the gym while I'm away"), [{ cmd: 'trip', act: 'goal:gym', to: 'no' }]);
eq(says('No tutoring after Wednesday').map((c) => c.d), days.slice(3));
eq(says('Finish all corrections before Wednesday'), [{ cmd: 'finish', ids: ['k'], d: '2026-12-30' }]);
eq(says('Move gym to the morning'), [{ cmd: 'part', goal: 'gym', part: 'm' }]);
eq(says('Schedule everything except tutoring').at(-1), { cmd: 'regen' });
eq(says('delete all my events'), null);
for (const t of ['Regenerate the rest', 'No tutoring after Wednesday', 'Move gym to the morning']) for (const c of says(t)) eq(L.lrCheck(c, ctx), c);
/* nothing outside the list gets through, whoever asks */
for (const bad of [null, 'regen', { cmd: 'delete' }, { cmd: 'level', v: 'constructor' }, { cmd: 'bar', act: 'goal:nobody', d: MON }, { cmd: 'bar', act: 'cook', d: '2027-03-01' }, { cmd: 'finish', ids: ['zz'], d: MON }, { cmd: 'part', goal: 'gym', part: 'toString' }])
  eq(L.lrCheck(bad, ctx), null, JSON.stringify(bad));
eq(L.lrCheck({ cmd: 'finish', ids: ['k', 'zz'], d: MON, extra: 1 }, ctx), { cmd: 'finish', ids: ['k'], d: MON });
console.log('ok life-week-rules');
