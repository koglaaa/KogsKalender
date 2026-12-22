// The checks of the forms (src/js/form-checks.js) without a page: plain data in, problems out.
// Run: node tests/checks.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', name), 'utf8');
/* the pure time block and the checks, with nothing of the page around them */
const load = names => new Function(read('core-time.js') + read('form-checks.js') + ';return {' + names + '}')();
const { taskProblems } = load('taskProblems');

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
console.log('ok checks');
