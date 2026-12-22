// Made-up data for the smoke test and the screenshots, around the default harness time 22.12.2026 14:00.
const at = (day, h, m = 0) => Date.parse(`2026-12-${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`);
const iso = (day, h, m = 0) => `2026-12-${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`;
const task = (title, cat, due, extra = {}) =>
  ({ title, cat, due, time: '', effort: 60, repeat: '', note: '', subs: [], done: false, created: 1, ...extra });
const entry = (day, h1, m1, h2, m2, taskId, title, extra = {}) =>
  ({ startMs: at(day, h1, m1), endMs: at(day, h2, m2), pauses: [], taskId, title, course: '',
    activity: 'Preparation', note: '', source: 'timer', ...extra });
const event = (id, summary, day, h1, h2) => ({ id, summary, start: { dateTime: iso(day, h1) }, end: { dateTime: iso(day, h2) } });

const seed = {
  a: task('Prepare sample worksheet', 'Tutoring', '2026-12-23', { effort: 90 }),
  b: task('Grade practice quiz', 'Uni', '2026-12-22',
    { plan: { start: iso(22, 15), end: iso(22, 16), cal: 'u', eventId: 'ev-b' }, effort: 60 }),
  c: task('Water the plants', 'Privat', '2026-12-28', { repeat: 'weekly', effort: 15 }),
  d: task('Read chapter three', 'Uni', '', { subs: [{ t: 'First half', done: true }, { t: 'Second half', done: false }] }),
  e: task('Send summary', 'Tutoring', '2026-12-18', {}),
  f: task('Tidy the desk', 'Privat', '2026-12-21', { done: true, doneAt: at(21, 18) }),
  _tl_1: entry(22, 9, 0, 10, 30, 'a', 'Prepare sample worksheet', { pauses: [{ from: at(22, 9, 45), to: at(22, 9, 55) }] }),
  _tl_2: entry(22, 11, 0, 11, 45, 'd', 'Read chapter three', { note: 'first half' }),
  _tl_3: entry(21, 19, 30, 21, 0, 'b', 'Grade practice quiz', { activity: 'Correction' }),
  _tl_4: entry(19, 10, 0, 12, 0, 'e', 'Send summary'),
  _tl_5: entry(8, 14, 0, 15, 30, 'a', 'Prepare sample worksheet')
};
const events = {
  u: [event('ev-b', 'Grade practice quiz', 22, 15, 16), event('ev-1', 'Sample seminar', 22, 8, 9)],
  t: [event('ev-2', 'Sample lesson', 22, 17, 18), event('ev-3', 'Sample lesson', 23, 10, 12)],
  p: [event('ev-4', 'Sport', 24, 18, 19)]
};
module.exports = { seed, events, at, iso, task, entry, event };
