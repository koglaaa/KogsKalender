// B27: the archive's figures for a past block follow the logs; its planned times stay as saved.
const assert = require('assert'), app = require('./harness.js'), { task, entry, at } = require('./seed.js');

const block = { key: 't:a|old', day: '2026-12-15', taskId: 'a', title: 'Task one', cat: 'Uni', task: 'Task one', part: '',
  planStart: at(15, 9), planEnd: at(15, 10), calStart: at(15, 9), calEnd: at(15, 10), plannedMin: 60, moved: false,
  extra: false, done: false, status: 'worked', workedMin: 60, sessions: ['1'], kind: 'task' };
const seed = { a: task('Task one', 'Uni', '2026-12-30'),
  '_ar_w_2026-W51': { level: 'week', key: '2026-W51', entries: [], blocks: [block], events: [] } };
const week = async docs => (await docs())['_ar_w_2026-W51'].blocks;

const run = entries => app({ ...seed, ...entries }, async ({ T, go, docs }) => {
  await T('tlArchSync()'); await go(1000);
  const rows = await week(docs);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].planStart, rows[0].planEnd], [block.planStart, block.planEnd]);
  return rows[0];
});

(async () => {
  const gone = await run({});
  assert.deepEqual([gone.workedMin, gone.status, gone.sessions], [0, 'missed', []], 'entry deleted');
  const shorter = await run({ _tl_1: entry(15, 9, 0, 9, 30, 'a', 'Task one') });
  assert.deepEqual([shorter.workedMin, shorter.status], [30, 'worked'], 'entry shortened or restored');
})().catch(app.die);
