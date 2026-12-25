// Test runner without dependencies: the core tests and every tests/ui/*.test.js, 4 at a time.
// Run: node tests/run.js [filter]
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..'), PARALLEL = 4, TIMEOUT_MS = 180000;
const filter = process.argv[2] || '';
const files = ['tests/timelog.test.js', 'tests/life.test.js', 'tests/life-week.test.js', 'tests/life-week-rules.test.js', 'tests/life-meal.test.js', 'tests/life-meal-plan.test.js', 'tests/ws-food.test.js', 'tests/build.test.js',
  'tests/ws-ask.test.js', 'tests/checks.test.js', 'tests/rev-time.test.js',
  ...fs.readdirSync(path.join(__dirname, 'ui')).filter(f => f.endsWith('.test.js')).sort().map(f => 'tests/ui/' + f)
].filter(f => f.includes(filter));
if (!files.length) { console.log('no test file matches "' + filter + '"'); process.exit(1); }

const run = file => new Promise(resolve => {
  const started = Date.now();
  let out = '', timedOut = false;
  const child = spawn(process.execPath, [path.join(root, file)],
    { cwd: root, env: { ...process.env, TZ: 'Europe/Vienna' } });
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, TIMEOUT_MS);
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  child.on('close', code => {
    clearTimeout(timer);
    if (timedOut) out += `\ntimed out after ${TIMEOUT_MS / 1000} s`;
    resolve({ file, ok: code === 0 && !timedOut, out, seconds: (Date.now() - started) / 1000 });
  });
});

(async () => {
  const queue = [...files], failed = [];
  const worker = async () => {
    while (queue.length) {
      const r = await run(queue.shift());
      console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.file} (${r.seconds.toFixed(1)} s)`);
      if (!r.ok) failed.push(r);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  for (const r of failed) console.log(`\n--- ${r.file}\n${r.out.split('\n').filter(l => !/^ok /.test(l)).join('\n').trim()}`);
  console.log(`\n${files.length - failed.length}/${files.length} test files passed`);
  process.exit(failed.length ? 1 : 0);
})();
