// The week draft engine (src/js/life-week-core.js) without a page.
// Run: node tests/life-week.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const names = 'lfAdd,lfYmd,lwWindows,lwBusy,lwConflicts,lwAccept,lwSlots,lwPropose,lwLoad,lwReconcile,' +
  'lwRevalidate,lwApplyPlan,lwParse,lwOtherWeek,lwCheckCmd,lwRun,lwHolidays,lwShopNote,lwSpecial';
const L = new Function(read('life-core.js') + read('life-week-core.js') + ';return {' + names + '}')();

const eq = assert.deepStrictEqual, ok = assert.ok;
const at = (d, h = 12, m = 0) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h, m).getTime();
const ev = (id, d, h1, h2, more) => ({ id, name: id, s: at(d, 0, h1 * 60), e: at(d, 0, h2 * 60), ...more });
const op = (id, d, h1, h2, more) =>
  ({ ...ev(id, d, h1, h2), kind: 'session', status: 'draft', src: 'proposal', ...more });
const hm = (ms) => new Date(ms).toTimeString().slice(0, 5);
const when = (o) => L.lfYmd(o.s) + ' ' + hm(o.s);
const MON = '2027-01-04', day = (i) => L.lfAdd(MON, i);
const windows = L.lwWindows(MON);
const gym = { id: 'gym', name: 'Gym', area: 'fitness', cat: 'Privat', left: 3, minutes: 60 };
const cook = { id: 'cook', name: 'Cooking', area: 'food', kind: 'cook', left: 2, minutes: 45 };
const books = { id: 'books', name: 'Reading', area: 'reading', left: 4, minutes: 30, distinct: true };
/* no two blocks overlap each other or come within 15 min of a busy event */
const clear = (ops, busy) => {
  const gap = 15 * 6e4;
  for (const o of ops) {
    for (const b of L.lwBusy(busy).filter((x) => x.blocks))
      ok(o.e <= b.s - gap || o.s >= b.e + gap, when(o) + ' too close to ' + b.id);
    for (const p of ops) if (p !== o) ok(o.e <= p.s || o.s >= p.e, when(o) + ' overlaps');
    ok(new Date(o.s).getMinutes() % 15 === 0);
  }
};

/* ---------- busy and load ---------- */
const mixed = [ev('b', day(0), 10, 11), ev('a', day(0), 9, 10.5), ev('multi', day(0), 8, 20, { kind: 'multi' }),
  ev('all', day(0), 0, 24, { kind: 'allday' }), ev('free', day(0), 12, 13, { free: true }), ev('bad', day(0), 9, 9)];
const busy = L.lwBusy(mixed);
eq(busy.length, 5);
eq(busy.filter((x) => x.blocks).map((x) => x.id), ['a', 'b']);
eq(L.lwBusy(busy), busy);
eq(L.lwBusy([{ id: 'i', s: '2027-01-04T09:00:00+01:00', e: new Date(at(day(0), 10)) }])[0].s, at(day(0), 9));
const load = L.lwLoad(mixed, [op('o', day(0), 10.5, 12), op('p', day(0), 11.5, 12)], windows);
eq(load.days[0], { d: day(0), busyMin: 120, opMin: 60, freeMin: 14 * 60 - 180 });
eq([load.busyMin, load.opMin, load.freeMin], [120, 60, 7 * 840 - 180]);

/* ---------- conflicts ---------- */
const events = [ev('dentist', day(1), 10, 11)];
const ops = [op('x', day(1), 10.5, 11.5), op('y', day(1), 11, 12), op('r', day(2), 18, 22, { kind: 'rest' }),
  op('z', day(2), 19, 20), op('n', day(3), 10, 11), op('s', day(1), 10, 11, { status: 'saved', eventId: 'dentist' })];
let c = L.lwConflicts(ops, events, { now: at(day(3), 10, 30), keepfree: [{ d: day(3), from: '10:45' }] });
eq(c.get('x').map((h) => [h.type, h.min, h.with]).filter((h) => h[2] !== ''),
  [['event', 30, 'dentist'], ['op', 30, 'y']]);
ok(c.get('z').some((h) => h.type === 'rest' && h.min === 60));
eq(c.get('n').map((h) => [h.type, h.min]), [['past', 30], ['rest', 15]]);
ok(!c.has('s'), 'saved ops are not listed');
const accepted = L.lwAccept(ops[0], c.get('x'));
c = L.lwConflicts([accepted, ops[1]], events);
ok(c.get('x').every((h) => h.ok), 'accepted overlaps are kept and marked');
ok(c.get('y').every((h) => h.ok));

/* ---------- revalidation ---------- */
let drafts = [op('a', day(0), 18, 19), op('b', day(1), 18, 19), accepted];
eq(L.lwRevalidate(drafts, events).changed, []);
let rev = L.lwRevalidate(drafts, [...events, ev('new', day(0), 18.5, 19.5)]);
eq(rev.changed.map((x) => [x.op.id, x.conflicts[0].with]), [['a', 'new']]);
eq(rev.ok.map((o) => o.id), ['b', 'x']);
/* an existing event moved to where an op sits */
rev = L.lwRevalidate(drafts, [ev('dentist', day(1), 18, 19)]);
eq(rev.changed.map((x) => x.op.id), ['b']);
/* an accepted event that moves is a new conflict */
rev = L.lwRevalidate(drafts, [ev('dentist', day(1), 10.75, 11.5)]);
eq(rev.changed.map((x) => x.op.id), ['x']);
/* a new event on an accepted op also stops */
rev = L.lwRevalidate(drafts, [...events, ev('other', day(1), 11, 11.25)]);
eq(rev.changed.map((x) => x.op.id), ['x']);

/* ---------- apply and retry ---------- */
drafts = [op('b', day(1), 18, 19, { name: 'Gym' }), op('a', day(0), 18, 19, { name: 'Gym' }),
  op('c', day(2), 18, 19, { name: 'Gym' })];
let plan = L.lwApplyPlan(drafts);
eq(plan.map((w) => [w.opId, w.key]), [['a', 'lw:a'], ['b', 'lw:b'], ['c', 'lw:c']]);
const after = [{ ...drafts[0], status: 'failed', err: 'timeout' }, { ...drafts[1], status: 'saved', eventId: 'g1' },
  { ...drafts[2], status: 'failed' }];
eq(L.lwApplyPlan(after).map((w) => w.key), ['lw:b', 'lw:c']);
/* the write of b reached Google although it was reported as failed */
const cal = [ev('g1', day(0), 18, 19, { name: 'Gym' }), ev('g2', day(1), 18, 19, { name: 'Gym' })];
eq(L.lwApplyPlan(after, { busy: cal }).map((w) => w.opId), ['c']);
const rec = L.lwReconcile(after, cal);
eq([rec[0].status, rec[0].eventId, rec[0].err], ['saved', 'g2', undefined]);
rev = L.lwRevalidate(after, cal);
eq([rev.ok.map((o) => o.id), rev.changed], [['c'], []]);
eq(L.lwApplyPlan(rec.map((o) => ({ ...o, status: 'saved' }))), []);
eq(L.lwRevalidate(rec.map((o) => ({ ...o, status: 'saved' })), cal), { ok: [], changed: [] });

/* ---------- slots ---------- */
const week = [ev('class', day(0), 8, 18), ev('work', day(2), 9, 12)];
let slots = L.lwSlots({ busy: week, windows, minutes: 60, prefs: { from: '18:00', to: '21:00' } });
eq(slots.length, 3);
eq(slots.map(when), [day(1) + ' 18:00', day(3) + ' 18:00', day(4) + ' 18:00']);
ok(slots.every((s) => s.inPrefs && s.why));
clear(slots, week);
slots = L.lwSlots({ busy: week, windows: [windows[0]], minutes: 60 });
eq(slots.map(when), [day(0) + ' 18:15', day(0) + ' 19:15', day(0) + ' 20:15']);
eq(L.lwSlots({ busy: week, windows: [windows[2]], minutes: 60, max: 1 }).map((s) => hm(s.s)), ['12:15']);
/* preferred weekdays win over the emptier day; outside them still offered */
slots = L.lwSlots({ busy: week, windows, minutes: 60, prefs: { days: [3], from: 18 }, max: 2 });
eq(slots.map((s) => [s.d, s.inPrefs]), [[day(2), true], [day(1), false]]);
/* spread: not the same day, not the next one */
slots = L.lwSlots({ windows, minutes: 60, goalId: 'gym', ops: [op('g', day(1), 18, 19, { goalId: 'gym' })],
  spread: true, max: 1 });
eq(slots[0].d, day(3));
eq(L.lwSlots({ windows, minutes: 60, avoid: [day(0)], keepfree: [{ d: day(1) }], max: 1 })[0].d, day(2));
eq(L.lwSlots({ windows, minutes: 60, after: at(day(5), 9, 5), until: at(day(5), 11), max: 1 }).map(when),
  [day(5) + ' 09:15']);
eq(L.lwSlots({ windows, minutes: 0 }), []);

/* ---------- proposal ---------- */
const bigWeek = [ev('c1', day(0), 9, 17), ev('c2', day(1), 9, 17), ev('c3', day(3), 12, 20)];
const goals = [{ ...gym, prefs: { from: '18:00', to: '21:00' }, prio: 1 }, cook, books];
const tasks = [{ id: 't1', name: 'Report', minutes: 120, due: day(1) }, { id: 't2', name: 'Mail', minutes: 30 }];
const res = L.lwPropose({ goals, tasks, busy: bigWeek, windows, ops: [] });
eq(res.unplaced, []);
eq(res.ops.length, 3 + 2 + 4 + 2);
eq(res.ops[0].taskId, 't1');
ok(res.ops[0].e <= at(day(1), 24));
clear(res.ops, bigWeek);
eq(new Set(res.ops.map((o) => o.id)).size, res.ops.length);
const daysOf = (list, id) => list.filter((o) => o.goalId === id).map((o) => L.lfYmd(o.s)).sort();
const gymDays = daysOf(res.ops, 'gym');
for (let i = 1; i < gymDays.length; i++) ok(L.lfAdd(gymDays[i - 1], 1) < gymDays[i], 'gym spread ' + gymDays);
eq(new Set(daysOf(res.ops, 'books')).size, 4);
ok(res.ops.filter((o) => o.goalId === 'gym').every((o) => hm(o.s) >= '18:00' && hm(o.e) <= '21:00'));
ok(res.ops.filter((o) => o.goalId === 'cook').every((o) => o.kind === 'cook'));
/* proposing again with the ops adds nothing */
eq(L.lwPropose({ goals, tasks, busy: bigWeek, windows, ops: res.ops }), { ops: [], unplaced: [] });
/* daily cap */
const many = { goals: [{ ...gym, left: 14, minutes: 90 }], windows, caps: { opMin: 100 } };
let r = L.lwPropose(many);
eq(r.ops.length, 7);
eq(r.unplaced, [{ goalId: 'gym', name: 'Gym', why: 'daily limit reached on every day with room', n: 7 }]);
r = L.lwPropose({ goals: [{ ...gym, left: 20, minutes: 30 }], windows });
eq(r.ops.length, 20);
for (const w of windows) ok(r.ops.filter((o) => L.lfYmd(o.s) === w.d).length <= 3);
r = L.lwPropose({ goals: [gym], windows: [windows[0]], busy: [], caps: { dayMin: 60 } });
eq([r.ops.length, r.unplaced[0].n], [1, 2]);
/* unplaced reasons */
const full = windows.map((w) => ev('f' + w.d, w.d, 8, 22));
r = L.lwPropose({ goals: [gym], tasks: [tasks[0]], busy: full, windows });
eq(r.unplaced.map((u) => u.why), ['no free time of 120 min before the end of Tue 5.1.', 'no free time of 60 min']);
r = L.lwPropose({ goals: [gym], windows, keepfree: windows.map((w) => ({ d: w.d })) });
eq(r.unplaced[0].why, 'only free on days you keep free or ruled out');
r = L.lwPropose({ goals: [{ ...books, left: 9 }], windows });
eq([r.ops.length, r.unplaced[0].why], [7, 'every free day already has one']);
/* an overdue task is placed as soon as possible; nothing lies in the past */
r = L.lwPropose({ tasks: [{ id: 'o', name: 'Old', due: '2026-12-01' }], windows, now: at(day(2), 14, 5) });
eq(r.ops.map(when), [day(2) + ' 14:15']);
ok(r.ops[0].s > at(day(2), 14, 5));
/* deadline first, then priority */
r = L.lwPropose({ goals: [{ ...gym, left: 1, prio: 3 }, { ...books, left: 1, prio: 1 }],
  tasks: [{ id: 'd', name: 'Due', due: day(6), prio: 3 }], windows });
eq(r.ops.map((o) => o.taskId || o.goalId), ['d', 'books', 'gym']);

/* ---------- DST and New Year ---------- */
for (const monday of ['2027-03-22', '2027-10-25', '2026-12-28']) {
  const w = L.lwWindows(L.lfAdd(monday, 3));
  eq([w[0].d, w[6].d], [monday, L.lfAdd(monday, 6)]);
  eq(L.lwLoad([], [], w).freeMin, 7 * 840);
  const evs = [ev('sun', w[6].d, 9, 10), ev('sat', w[5].d, 8, 22)];
  const p = L.lwPropose({ goals: [{ ...gym, left: 7, distinct: true, prefs: { from: '18:00' } }], busy: evs,
    windows: w });
  eq(p.ops.length, 6);
  ok(p.ops.every((o) => hm(o.s) === '18:00' && o.e - o.s === 36e5), 'local time in ' + monday);
  clear(p.ops, evs);
}
eq(L.lwWindows('2027-01-02')[0].d, '2026-12-28');
/* the night the clock changes */
const night = [{ d: '2027-03-28', from: 0, to: 24 }, { d: '2027-10-31', from: 0, to: 24 }];
eq(L.lwLoad([], [], night).days.map((d) => d.freeMin), [23 * 60, 25 * 60]);

/* ---------- parsing ---------- */
const pg = [{ id: 'gym', name: 'Gym', area: 'fitness' }, { id: 'run', name: 'Running', area: 'fitness' },
  { id: 'cook', name: 'Cooking', area: 'food' }, { id: 'read', name: 'Reading', area: 'reading' },
  { id: 'uni', name: 'Exam prep', area: 'study' }];
const ctx = { week: MON, goals: pg };
const keep = (i, more) => ({ cmd: 'keepfree', d: day(i), ...more });
const move = (goal, i, at_) => ({ cmd: 'move', goal, d: day(i), ...(at_ && { at: at_ }) });
const count = (goal, n) => ({ cmd: 'count', goal, n });
const avoid = (goal, i) => ({ cmd: 'avoid', goal, d: day(i) });
const before = (name, i) => ({ cmd: 'before', name, d: day(i) });
const evening = { from: '17:00', to: '23:00' };
const sentences = [
  ['Keep Friday completely free', [keep(4)]],
  ['Please keep Friday evening free.', [keep(4, evening)]],
  ['keep friday and saturday free', [keep(4), keep(5)]],
  ['Keep the weekend free', [keep(5), keep(6)]],
  ['Leave Tuesday after 6pm free', [keep(1, { from: '18:00' })]],
  ['Keep Monday free from 12 to 14:30', [keep(0, { from: '12:00', to: '14:30' })]],
  ['Nothing on Sunday', [keep(6)]],
  ['Move gym to Saturday', [move('gym', 5)]],
  ['Can you move the gym session from Monday to Thursday at 6?', null],
  ['Can you move the gym session from Monday to Thursday at 6', [{ ...move('gym', 3, '18:00'), old: MON }]],
  ['Shift running to Sunday at 9:30 am', [move('run', 6, '09:30')]],
  ['I want to cook twice, but not on Thursday', [count('cook', 2), avoid('cook', 3)]],
  ['gym 3 times', [count('gym', 3)]],
  ['Go to the gym only once this week', [count('gym', 1)]],
  ['2 gym sessions', [count('gym', 2)]],
  ['Skip reading this week', [count('read', 0)]],
  ['No running on Monday or Wednesday', [avoid('run', 0), avoid('run', 2)]],
  ["don't cook on Friday", [avoid('cook', 4)]],
  ['I need to buy gifts before Wednesday', [before('buy gifts', 2)]],
  ['Buy gifts and cards by Friday', null],
  ['Freitag frei halten', [keep(4)]],
  ['Halte den Freitagabend frei', [keep(4, evening)]],
  ['Am Samstag nichts planen', [keep(5)]],
  ['Sonntag ab 15 Uhr frei lassen', [keep(6, { from: '15:00' })]],
  ['Verschiebe Gym auf Samstag', [move('gym', 5)]],
  ['Bitte das Training am Dienstag nicht, Laufen auf Mittwoch um 7 Uhr verschieben', null],
  ['Gym auf Mittwoch um 7 Uhr verschieben', [move('gym', 2, '07:00')]],
  ['Ich möchte zweimal kochen, aber nicht am Donnerstag', [count('cook', 2), avoid('cook', 3)]],
  ['3 mal laufen', null],
  ['3 mal Running', [count('run', 3)]],
  ['Diese Woche nur einmal ins Fitnessstudio gehen', [count('gym', 1)]],
  ['Kein Lesen diese Woche', [count('read', 0)]],
  ['Am Donnerstag kein Gym', [avoid('gym', 3)]],
  ['Ich muss bis Mittwoch Geschenke kaufen', [before('Geschenke kaufen', 2)]],
  ['Geschenke vor Freitag besorgen', [before('Geschenke besorgen', 4)]],
  ['keep Friday free and move gym to Saturday', [keep(4), move('gym', 5)]],
  /* not understood */
  ['', null],
  ['hello', null],
  ['Friday was great', null],
  ['What is planned on Friday?', null],
  ['Do not keep Friday free', null],
  ["I don't want to move gym to Saturday", null],
  ['Move to Saturday', null],
  ['Move gym', null],
  ['Move the dentist to Monday', null],
  ['Delete everything on Monday', null],
  ['Gym was cancelled before Friday', null],
  ['cook 40 times', null],
  ['not on Thursday', null],
  ['Keep Friday free and tell me a joke', null],
  ['Sport dreimal', null],
  ['Ich habe am Freitag Geburtstag', null],
  ['Lösche alle Termine am Montag', null],
  ['Nicht am Montag verschieben', null],
];
for (const [text, want] of sentences) eq(L.lwParse(text, ctx), want, text);
/* the part of a day, the day it comes from, and a day that may belong to two routines */
const more = [
  ['Move gym to Saturday evening', [{ ...move('gym', 5), part: 'e' }]],
  ['Move gym to Saturday evening at 8', [move('gym', 5, '20:00')]],
  ['Verschiebe Gym von Donnerstag auf Samstag', [{ ...move('gym', 5), old: day(3) }]],
  ['Move the gym to Saturday, keep Friday free', [move('gym', 5), keep(4)]],
  ['Keep Friday evening from 8 free', [{ ...keep(4), from: '20:00', to: '23:00' }]],
  ['No gym on Friday evening', null],
  ['No gym and no cooking on Friday', null],
  ['Kein Gym und kein Kochen am Freitag', null],
];
for (const [text, want] of more) eq(L.lwParse(text, ctx), want, text);
eq(['Keep Friday free next week', 'Halte nächste Woche den Freitag frei', 'gym twice this week', 'gym twice'].map((t) =>
  L.lwOtherWeek(t, MON, day(2))), [true, true, false, false]);
eq(L.lwOtherWeek('next week no gym', MON, '2026-12-31'), false);
eq(L.lwParse('Sport dreimal', { week: MON, goals: [pg[0]] }), [count('gym', 3)]);
eq(L.lwParse('cook twice', { week: MON, goals: [pg[0]] }), null);
eq(L.lwParse('Keep Friday free', { week: '2026-12-28', goals: [] }), [{ cmd: 'keepfree', d: '2027-01-01' }]);

/* ---------- checking AI output ---------- */
const bad = [null, 'move', {}, { cmd: 'delete', d: MON }, move('nope', 1), { cmd: 'move', goal: 'gym' },
  { cmd: 'move', goal: 'gym', d: '2027-01-11' }, { cmd: 'move', goal: 'gym', d: MON, at: '25:00' },
  { cmd: 'count', goal: 'gym', n: -1 }, { cmd: 'count', goal: 'gym', n: 2.5 }, { cmd: 'count', goal: 'gym', n: '2' },
  { cmd: 'count', goal: 'gym', n: 99 }, { cmd: 'keepfree', d: MON, from: '14:00', to: '12:00' },
  { cmd: 'keepfree', d: MON, from: 14 }, { cmd: 'avoid', goal: 'gym', d: 'Monday' }, { cmd: 'before', d: MON },
  { cmd: 'before', d: MON, name: '  ' }, { cmd: 'before', d: MON, name: 'x'.repeat(81) }];
for (const b of bad) eq(L.lwCheckCmd(b, ctx), null, JSON.stringify(b));
eq(L.lwCheckCmd({ ...move('gym', 1), eventId: 'z', extra: 1 }, ctx), move('gym', 1));

/* a user's own event of the same name and time is never taken for the app's */
const lost = [op('l', day(0), 10, 11, { status: 'failed' })];
const twin = (own) => [{ ...ev('x', day(0), 10, 11), name: 'l', own }];
eq(L.lwReconcile(lost, twin(false))[0].eventId, undefined);
eq(L.lwReconcile(lost, twin(true))[0].eventId, 'x');

/* ---------- running commands ---------- */
const base = { week: MON, goals: [gym, cook], busy: bigWeek, windows, answers: {} };
const start = L.lwPropose({ ...base, ops: [] }).ops;
const frozen = JSON.stringify(start);
const run = (cmd, state = {}) => L.lwRun({ ...base, ops: start, ...state }, cmd);
const gymDay = daysOf(start, 'gym')[0];
r = L.lwRun({ ...base, ops: start }, { cmd: 'keepfree', d: gymDay });
ok(r.changed && r.notes.length);
ok(r.ops.every((o) => L.lfYmd(o.s) !== gymDay));
eq(r.ops.length, start.length);
eq(r.answers.keepfree, [{ d: gymDay }]);
clear(r.ops, bigWeek);
r = run(avoid('gym', 0), {});
ok(!daysOf(r.ops, 'gym').includes(day(0)));
r = run(move('gym', 5));
eq(daysOf(r.ops, 'gym').filter((d) => d === day(5)).length, 1);
eq(r.ops.length, start.length);
r = run(move('gym', 0, '07:00'));
ok(r.ops.some((o) => when(o) === day(0) + ' 07:00' && o.src === 'user'));
r = run(move('gym', 6), { ops: [] });
eq(r.ops.map((o) => [o.goalId, L.lfYmd(o.s)]), [['gym', day(6)]]);
r = run({ ...move('gym', 5), part: 'e' });
ok(r.ops.some((o) => L.lfYmd(o.s) === day(5) && hm(o.s) >= '17:00' && o.goalId === 'gym'));
const two = [op('m', day(0), 10, 11, { goalId: 'gym' }), op('t', day(3), 10, 11, { goalId: 'gym' })];
r = run({ ...move('gym', 5), old: day(3) }, { ops: two });
eq(r.ops.map((o) => [o.id, L.lfYmd(o.s)]), [['m', day(0)], ['t', day(5)]]);
/* a session that is in the calendar already is not doubled */
r = run(move('gym', 5), { ops: [], goals: [{ ...gym, left: 0, sessions: [{ id: 'x' }] }] });
eq([r.ops, r.changed, r.notes.length], [[], false, 1]);
r = run(count('gym', 1));
eq(daysOf(r.ops, 'gym').length, 1);
r = run(count('gym', 5));
eq(daysOf(r.ops, 'gym').length, 5);
r = run(count('gym', 0), { ops: start.map((o) => ({ ...o, locked: true })) });
eq(r.ops.length, start.length);
ok(r.notes.length);
r = run(before('Buy gifts', 2));
let gift = r.ops.find((o) => o.name === 'Buy gifts');
ok(gift.kind === 'task' && gift.e <= at(day(2), 0));
r = run(before('Buy gifts', 1), { ops: [op('late', day(4), 10, 11, { name: 'buy gifts', kind: 'task' })] });
ok(r.ops.length === 1 && r.ops[0].id === 'late' && r.ops[0].e <= at(day(1), 0));
r = run({ cmd: 'move', goal: 'gym', d: '2030-01-01' });
eq([r.changed, r.ops.length], [false, start.length]);
const saved = [{ ...start[0], status: 'saved', eventId: 'g' }];
r = run({ cmd: 'keepfree', d: L.lfYmd(saved[0].s) }, { ops: saved });
eq(r.ops, saved);
eq(JSON.stringify(start), frozen, 'input ops are not changed');

/* ---------- holidays, shops, special weeks ---------- */
const hol = (y) => [...L.lwHolidays(y).keys()].map((d) => d.slice(5));
const AT = (a, b, c, d) => ['01-01', '01-06', a, '05-01', b, c, d, '08-15', '10-26', '11-01', '12-08', '12-25',
  '12-26'].sort();
eq(hol(2026), AT('04-06', '05-14', '05-25', '06-04'));
eq(hol(2027), AT('03-29', '05-06', '05-17', '05-27'));
eq(hol(2028), AT('04-17', '05-25', '06-05', '06-15'));
eq(L.lwHolidays(2027).get('2027-03-29'), 'Easter Monday');
eq(['2027-03-28', '2027-03-29', '2027-10-26', '2027-12-24', '2027-12-31', '2027-12-08', '2027-12-25', '2027-03-27',
  '2028-12-24'].map(L.lwShopNote),
  ['closed', 'closed', 'closed', 'check hours', 'check hours', 'check hours', 'closed', '', 'closed']);
eq(L.lwSpecial('2027-12-20').kind, 'christmas');
eq(L.lwSpecial('2026-12-21').kind, 'christmas');
eq(L.lwSpecial('2027-12-27').kind, 'normal');
eq(L.lwSpecial(MON, { modes: [{ kind: 'exam', from: '2027-01-10', to: '2027-01-30' }] }).kind, 'exam');
eq(L.lwSpecial(MON, { modes: [{ kind: 'exam', from: '2027-01-11', to: '2027-01-30' }] }).kind, 'normal');
eq(L.lwSpecial(MON, { events: [ev('Trip north', day(2), 0, 72, { kind: 'multi' })] }),
  { kind: 'travel', name: 'Travel week: Trip north' });

console.log('ok life-week');
