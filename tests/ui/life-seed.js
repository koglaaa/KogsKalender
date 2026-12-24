// Made-up data for the Life tab at two moments. Synthetic only; the same on every run.
//   const { spring, december } = require('./life-seed.js');
//   app(spring.docs, fn, { now: spring.now, events: spring.events, hash: '#life' })
// spring:   Thu 1.4.2027 10:00, a plan that started on 1.1., three months of entries. Goals by id:
//             gym on, run behind, evening on (days, distinct), books ahead, cook nodata, thesis hours from logged time,
//             paper steps overdue, course done, savings at risk, eatout limit (month), trip steps on track, swim waiting
//           sessions: s-gym1 planned today 17:30, s-gym2 planned Sat, s-run1 planned last Tue and not confirmed, s-run0 missed
//           modes: exam 25.1.–7.2., holiday 24.5.–30.5.; reviews W11, W12, 2027-02; one archived goal: piano
// december: Thu 24.12.2026 10:00, the plan for 2027 with 7 goals that have not started
const { task, event } = require('./seed.js');

const DAY = 864e5, two = n => String(n).padStart(2, '0');
const utc = d => Date.parse(d + 'T00:00:00Z');
const add = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
const dow = d => (new Date(utc(d)).getUTCDay() + 6) % 7;                       // 0 = Monday
const zone = d => d >= '2027-03-28' && d < '2027-10-31' ? '+02:00' : '+01:00'; // Vienna
const iso = (d, h, m = 0) => `${d}T${two(h)}:${two(m)}:00${zone(d)}`;
const at = (d, h, m = 0) => Date.parse(iso(d, h, m));
const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const year = { from: '2027-01-01', to: '2027-12-31', created: at('2026-12-28', 18) };
const manual = { type: 'manual' };
const step = (id, t, due, done) => ({ id, t, due, done: !!done, doneAt: done ? at(done, 17) : null });
const capacity = { sleep: 8, daily: 3, fixed: 38, buffer: 0.15 };

const goals = {
  gym: { name: 'Go to the gym', area: 'fitness', kind: 'rhythm', unit: 'sessions', min: 2, std: 3, stretch: 4, level: 'std',
    minutes: 60, prio: 1, cat: 'Privat', source: manual, cue: 'Right after the last class of the day',
    prefs: { days: [2, 4, 6], from: 17, to: 20 }, ...year },
  run: { name: 'Run outside', area: 'fitness', kind: 'rhythm', unit: 'sessions', min: 1, std: 2, stretch: 3, level: 'std',
    minutes: 45, prio: 2, cat: 'Privat', source: manual, ...year,
    hist: [{ at: '2027-02-15', min: 1, std: 1, stretch: 3, level: 'std', minutes: 45, to: '2027-12-31' }] },
  evening: { name: 'Read in the evening', area: 'reading', kind: 'rhythm', unit: 'days', distinct: true, min: 2, std: 4, stretch: 6,
    level: 'std', minutes: 30, prio: 2, cat: 'Privat', source: manual, ...year },
  books: { name: 'Finish 24 books', area: 'reading', kind: 'total', unit: 'books', start: 0, target: 24, step: 1, prio: 3,
    source: manual, ...year },
  cook: { name: 'Cook at home', area: 'food', kind: 'rhythm', unit: 'meals', min: 2, std: 4, level: 'std', minutes: 45, prio: 2,
    source: manual, ...year, from: '2027-03-08' },
  thesis: { name: 'Write the thesis', area: 'study', kind: 'rhythm', unit: 'h', min: 5, std: 8, stretch: 12, level: 'std', prio: 1,
    cat: 'Uni', source: { type: 'time', cat: 'Uni', match: 'thesis' }, ...year },
  paper: { name: 'Hand in the seminar paper', area: 'study', kind: 'steps', unit: 'steps', prio: 1, cat: 'Uni', source: manual, ...year,
    to: '2027-05-14', steps: [step('p1', 'Agree on the topic', '2027-02-05', '2027-02-03'), step('p2', 'Collect the sources', '2027-02-26', '2027-03-01'),
      step('p3', 'Write the outline', '2027-03-24'), step('p4', 'First draft', '2027-04-16'), step('p5', 'Get feedback', '2027-04-30'),
      step('p6', 'Hand it in', '2027-05-14')] },
  course: { name: 'Online course', area: 'career', kind: 'total', unit: 'units', start: 0, target: 12, step: 1, prio: 2, source: manual,
    ...year, to: '2027-06-30' },
  savings: { name: 'Save for a reserve', area: 'finance', kind: 'total', unit: '€', start: 0, target: 4000, step: 50, prio: 1,
    source: manual, ...year },
  eatout: { name: 'Eating out', area: 'finance', kind: 'limit', unit: '€', period: 'month', target: 150, prio: 3, source: manual, ...year },
  trip: { name: 'Two weeks by train', area: 'travel', kind: 'steps', unit: 'steps', prio: 2, cat: 'Privat', source: manual, ...year,
    to: '2027-08-07', steps: [step('t1', 'Fix the dates', '2027-02-15', '2027-02-12'), step('t2', 'Set the budget', '2027-03-15', '2027-03-10'),
      step('t3', 'Book the trains', '2027-04-15'), step('t4', 'Book the rooms', '2027-05-10'), step('t5', 'Pack', '2027-08-05')] },
  swim: { name: 'Swim in the lake', area: 'private', kind: 'rhythm', unit: 'sessions', min: 1, std: 1, level: 'std', minutes: 60, prio: 3,
    source: manual, ...year, from: '2027-05-15', to: '2027-09-15' },
  piano: { name: 'Practise the piano', area: 'private', kind: 'rhythm', unit: 'sessions', min: 1, std: 2, level: 'std', source: manual,
    archived: true, ...year },
};

/* ---------- entries of three months ---------- */
const entries = () => {
  const months = {}, next = random(20270401);
  let n = 0;
  const put = (d, g, v, extra = {}) => {
    const doc = '_lc_' + d.slice(0, 7);
    (months[doc] = months[doc] || {})['c_e' + ++n] = { g, d, v, at: at(d, 20), src: 'manual', ...extra };
  };
  const often = (g, days, share) => {
    for (let d = '2027-01-01'; d < '2027-04-01'; d = add(d, 1))
      if (days.includes(dow(d)) && next() < (d >= '2027-01-25' && d <= '2027-02-07' ? share * 0.6 : share)) put(d, g, 1);
  };
  often('gym', [1, 3, 5], 0.99);
  often('run', [2, 6], 0.55);
  often('evening', [0, 1, 2, 3, 6], 0.85);
  ['01-12', '01-24', '02-04', '02-14', '02-27', '03-10', '03-21', '03-30'].forEach((d, i) =>
    put('2027-' + d, 'books', 1, i % 3 ? {} : { note: ['A novel', 'Essays', 'A history'][i / 3] }));
  for (let i = 0; i < 12; i++) put(add('2027-01-06', i * 6), 'course', 1);
  [['01-05', 150], ['01-30', 100], ['02-15', 100], ['02-28', 50], ['03-29', 150]].forEach(([d, v]) => put('2027-' + d, 'savings', v));
  [['01-09', 34], ['01-17', 28], ['01-23', 41], ['02-06', 38], ['02-13', 52], ['02-20', 47], ['02-27', 36], ['03-06', 31], ['03-13', 44],
    ['03-20', 27], ['03-28', 39], ['04-01', 12]].forEach(([d, v]) => put('2027-' + d, 'eatout', v));
  return months;
};
const session = (g, d, h, m, min, state = 'planned') =>
  ({ g, s: at(d, h, m), e: at(d, h, m) + min * 6e4, cal: 'p', cat: 'Privat', state });
const withSessions = months => {
  Object.assign(months['_lc_2027-04'], { 'b_s-gym1': session('gym', '2027-04-01', 17, 30, 60), 'b_s-gym2': session('gym', '2027-04-03', 10, 0, 60) });
  Object.assign(months['_lc_2027-03'], { 'b_s-run1': session('run', '2027-03-30', 18, 0, 45), 'b_s-run0': session('run', '2027-03-24', 18, 0, 45, 'missed') });
  return months;
};

/* ---------- logged work ---------- */
const work = () => {
  const out = {}, next = random(77);
  let n = 0;
  const log = (d, h, min, title, cat, extra = {}) => {
    out['_tl_w' + ++n] = { startMs: at(d, h), endMs: at(d, h) + min * 6e4, pauses: [], taskId: '', title, cat, course: '',
      activity: 'Preparation', note: '', source: 'timer', ...extra };
  };
  for (let d = '2027-01-04'; d < '2027-04-01'; d = add(d, 1)) {
    if ([0, 2, 3].includes(dow(d))) log(d, 9, 120 + Math.round(next() * 5) * 15, 'Thesis chapter', 'Uni', { activity: 'Writing' });
    if (dow(d) === 1) log(d, 14, 90, 'Seminar reading', 'Uni');
    if ([1, 4].includes(dow(d))) log(d, 16, 75 + Math.round(next() * 3) * 15, 'Sample lesson', 'Tutoring', { activity: 'Teaching' });
  }
  return out;
};

const review = (good, hard, next) => ({ at: at('2027-03-28', 19), answers: { good, hard, next, load: 'right', energy: 'normal' }, stats: {} });
const springDocs = () => ({
  a: task('Prepare sample worksheet', 'Tutoring', '2027-04-02', { effort: 90 }),
  b: task('Read chapter four', 'Uni', '2027-04-06', { effort: 120 }),
  c: task('Water the plants', 'Privat', '2027-04-04', { effort: 15 }),
  _life_2027: { year: 2027, started: '2027-01-01', created: at('2026-12-28', 18), look: { good: '', leave: '', word: 'steady' }, capacity,
    modes: [{ id: 'm1', kind: 'exam', from: '2027-01-25', to: '2027-02-07', note: 'Winter exams' },
      { id: 'm2', kind: 'holiday', from: '2027-05-24', to: '2027-05-30', note: '' }],
    prefs: { days: [1, 2, 3, 4, 6], from: 17, to: 21 },
    notify: { level: 'balanced', max: 3, areas: {}, quietFrom: 21, quietTo: 8, morning: true, weekly: true, system: false } },
  ...Object.fromEntries(Object.entries(goals).map(([id, g]) => ['_lg_' + id, structuredClone(g)])),
  ...withSessions(entries()), ...work(),
  '_lv_2027-W11': review('Three good training days', 'Too little sleep', 'Start earlier'),
  '_lv_2027-W12': review('The draft moved on', 'A full Wednesday', 'Keep Friday free'),
  '_lv_2027-02': review('A calm month', 'Exams', 'More reading'),
});
const ev = (id, summary, d, h1, h2, m1 = 0, m2 = 0) =>
  ({ id, summary, start: { dateTime: iso(d, h1, m1) }, end: { dateTime: iso(d, h2, m2) } });
/* this week and the next: classes, lessons and the planned sessions */
const springEvents = () => {
  const u = [], t = [], p = [];
  for (const w of ['2027-03-29', '2027-04-05']) {
    u.push(ev('u1' + w, 'Sample seminar', add(w, 0), 9, 12), ev('u2' + w, 'Sample lecture', add(w, 2), 10, 12), ev('u3' + w, 'Writing time', add(w, 3), 9, 13));
    t.push(ev('t1' + w, 'Sample lesson', add(w, 1), 16, 17, 0, 30), ev('t2' + w, 'Sample lesson', add(w, 4), 16, 18));
  }
  p.push(ev('s-gym1', 'Go to the gym', '2027-04-01', 17, 18, 30, 30), ev('s-gym2', 'Go to the gym', '2027-04-03', 10, 11),
    ev('s-run1', 'Run outside', '2027-03-30', 18, 18, 0, 45), ev('p1', 'Dinner with friends', '2027-04-02', 19, 22),
    { id: 'p2', summary: 'Public holiday', start: { date: '2027-03-29' }, end: { date: '2027-03-30' } });
  return { u, t, p };
};

/* ---------- before the start ---------- */
const later = id => { const { hist, ...g } = structuredClone(goals[id]); return { ...g, ...year }; };
const fresh = steps => steps.map(s => ({ ...s, done: false, doneAt: null }));
const decemberDocs = () => ({
  a: task('Prepare sample worksheet', 'Tutoring', '2026-12-28', { effort: 90 }),
  _life_2027: { ...springDocs()._life_2027, started: null, modes: [{ id: 'm1', kind: 'exam', from: '2027-01-25', to: '2027-02-07', note: 'Winter exams' }] },
  _lg_gym: later('gym'), _lg_evening: later('evening'), _lg_books: later('books'), _lg_cook: later('cook'),
  _lg_savings: later('savings'), _lg_eatout: later('eatout'), _lg_trip: { ...later('trip'), steps: fresh(goals.trip.steps), to: '2027-08-07' },
  _tl_1: { startMs: at('2026-12-21', 9), endMs: at('2026-12-21', 11, 30), pauses: [], taskId: '', title: 'Seminar reading', cat: 'Uni', course: '',
    activity: 'Preparation', note: '', source: 'timer' },
  _tl_2: { startMs: at('2026-12-22', 16), endMs: at('2026-12-22', 17, 30), pauses: [], taskId: '', title: 'Sample lesson', cat: 'Tutoring',
    course: '', activity: 'Teaching', note: '', source: 'timer' },
});
const decemberEvents = () => ({
  u: [event('u1', 'Sample seminar', 21, 9, 12), event('u2', 'Sample lecture', 22, 10, 12)],
  t: [event('t1', 'Sample lesson', 22, 16, 18), event('t2', 'Sample lesson', 23, 15, 17)],
  p: [event('p1', 'Family dinner', 24, 18, 21)],
});

module.exports = {
  spring: { now: '2027-04-01T10:00:00+02:00', docs: springDocs(), events: springEvents() },
  december: { now: '2026-12-24T10:00:00+01:00', docs: decemberDocs(), events: decemberEvents() },
  goals, iso, at, add,
};
