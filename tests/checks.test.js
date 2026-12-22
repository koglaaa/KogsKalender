// The checks of the forms (src/js/form-checks.js) without a page: plain data in, problems out.
// Run: node tests/checks.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', name), 'utf8');
/* the pure time block and the checks, with nothing of the page around them */
const load = names => new Function(read('core-time.js') + read('form-checks.js') + ';return {' + names + '}')();
const { taskProblems, eventProblems, aiAddQuestions, aiCardProblems, aiLogProblems, aiSince, tfNew } =
  load('taskProblems,eventProblems,aiAddQuestions,aiCardProblems,aiLogProblems,aiSince,tfNew');

const said = problems => problems.map(p => p.field + ': ' + p.message);
const fine = { error: '' };

// task form
const task = extra => said(taskProblems({ title: 'T', eventOnly: false, wantBlock: false, block: fine, ...extra }));
assert.deepStrictEqual(task({}), []);
assert.deepStrictEqual(task({ title: '', wantBlock: true, block: { error: 'x' } }), ['title: Please enter a title']);
assert.deepStrictEqual(task({ block: { error: 'Please pick a date and start time' } }), [], 'no block wanted');
assert.deepStrictEqual(task({ wantBlock: true }), []);
assert.deepStrictEqual(task({ wantBlock: true, block: { error: 'Please pick a date and start time' } }),
  ['block: Please pick a date and start time for the calendar block.']);
assert.deepStrictEqual(task({ eventOnly: true, block: { error: 'Please enter a duration or an end time' } }),
  ['block: Please enter a duration or an end time.']);
assert.deepStrictEqual(task({ wantBlock: true, block: { error: 'Start + duration does not match' } }),
  ['block: Start + duration does not match.']);
// event form
const event = extra => said(eventProblems(
  { title: 'E', allDay: false, touched: true, times: { date: '2026-12-22', error: '' }, ...extra }));
const noEnd = { date: '2026-12-22', error: 'Please enter a duration or an end time' };
assert.deepStrictEqual(event({}), []);
assert.deepStrictEqual(event({ title: '', times: { date: '' } }), ['title: Please enter a title.']);
assert.deepStrictEqual(event({ times: { date: '', error: 'x' } }), ['date: Please enter a valid date (dd.mm.yyyy).']);
assert.deepStrictEqual(event({ times: noEnd }), ['times: Please enter a duration or an end time.']);
assert.deepStrictEqual(event({ times: noEnd, touched: false }), []);
assert.deepStrictEqual(event({ times: noEnd, allDay: true }), []);
// Add with AI: the questions before saving
const todo = extra => ({ kind: 'todo', title: 'A', due: '2026-12-30', effort: 60, ...extra });
const asked = cards => aiAddQuestions(cards).map(q => q.field + ': ' + q.message);
assert.deepStrictEqual(asked([todo()]), []);
assert.deepStrictEqual(asked([todo({ blockGuess: true }), todo({ title: 'B', due: '', blockGuess: true })]),
  ['sureg: Please check the block time first (A, B).', 'sure: 1 task is missing a deadline or duration.']);
assert.deepStrictEqual(asked([todo({ due: '' }), todo({ effort: 0 }), { kind: 'event' }]),
  ['sure: 2 tasks are missing a deadline or duration.']);
assert.deepStrictEqual(asked([todo({ due: '', blockGuess: true, state: 'ok' })]), [], 'saved cards are left alone');

// task and event cards
assert.deepStrictEqual(said(aiCardProblems(todo({ tfErr: 'Odd', block: {} }))), ['times: Odd.']);
assert.deepStrictEqual(aiCardProblems(todo({ tfErr: 'Odd' })), [], 'no block');
assert.deepStrictEqual(said(aiCardProblems({ kind: 'event', tfErr: 'Odd' })), ['times: Odd.']);
assert.deepStrictEqual(aiCardProblems({ kind: 'event', tfErr: 'Odd', allDay: true }), []);

// log cards
const now = new Date(2026, 11, 22, 14, 0).getTime();
/* a time row's state with typed values */
const times = (date, s, d, e = null) =>
  Object.assign(tfNew(), { date, v: { s, d, e }, src: { date: 'user', s: 'user', d: 'user', e: e ? 'user' : '' } });
const logged = (tf, tfErr) => said(aiLogProblems({ tf, tfErr }, now));
assert.deepStrictEqual(logged(times('2026-12-22', 600, 60)), []);
assert.deepStrictEqual(logged(times('2026-12-22', 600, null)), ['times: Enter two of start, duration and end.']);
assert.deepStrictEqual(logged(undefined), ['times: Enter two of start, duration and end.']);
assert.deepStrictEqual(logged(times('2026-12-25', 600, 60)), ['times: The start is in the future; plan it instead']);
assert.deepStrictEqual(logged(times('2026-12-22', 600, 60, 720), 'Mismatch'), ['times: Mismatch.']);
assert.deepStrictEqual(logged(times('2026-12-22', 600, 60), 'Please type a start'), ['times: Please type a start.']);

// "Since" of a start card
assert.deepStrictEqual(aiSince('', now), { since: null });
assert.deepStrictEqual(aiSince('xx', now), { error: 'Since: enter a time like 09:10.' });
assert.deepStrictEqual(aiSince('13:00', now), { since: now - 36e5 });
assert.deepStrictEqual(aiSince('23:00', now), { error: 'Since is in the future.' });
console.log('ok checks');
