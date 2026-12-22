// Golden check: every screen and card state draws without a page error.
// Before and after a refactoring, compare the HTML with an earlier build as well:
//   GOLDEN_REF=HEAD node tests/ui/golden.test.js        (any git ref; "HEAD" = the last commit)
//   GOLDEN_ONLY=time,ai ...                             (only sessions whose name contains one of these)
const assert = require('assert'), path = require('path');
const { execFileSync } = require('child_process');
const app = require('./harness.js'), { capture } = require('./golden.js'), all = require('./golden-states.js');

const only = (process.env.GOLDEN_ONLY || '').split(',').filter(Boolean);
const sessions = Object.fromEntries(Object.entries(all).filter(([n]) => !only.length || only.some(o => n.includes(o))));

/* where two long lines first differ, with some text around the place */
function difference(a = '', b = '') {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const cut = s => JSON.stringify(s.slice(Math.max(0, i - 120), i + 200));
  return `  before ${cut(a)}\n  now    ${cut(b)}`;
}
function compare(before, now) {
  const bad = [];
  now.forEach(([label, areas], k) => {
    const [oldLabel, oldAreas] = before[k] || [];
    if (oldLabel !== label) return bad.push(`${label}: the earlier build gave "${oldLabel}" here`);
    for (const key of new Set([...Object.keys(areas), ...Object.keys(oldAreas)]))
      if (areas[key] !== oldAreas[key]) bad.push(`${label} · ${key}\n${difference(oldAreas[key], areas[key])}`);
  });
  assert.equal(now.length, before.length, 'same number of states');
  assert.ok(!bad.length, `${bad.length} differences, the first ones:\n${bad.slice(0, 6).join('\n')}`);
}

(async () => {
  const now = await capture(sessions);
  assert.ok(now.length, 'no states');
  const missing = now.filter(([label]) => label.endsWith('(missing)')).map(([label]) => label);
  assert.ok(!missing.length, 'controls missing in the walk:\n' + missing.join('\n'));
  const ref = process.env.GOLDEN_REF;
  if (ref) {
    const root = path.join(__dirname, '..', '..');
    const old = execFileSync('git', ['show', ref + ':index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 });
    compare(await capture(sessions, { edit: () => old }), now);
  }
  console.log(`ok ${now.length} states${ref ? ' identical to ' + ref : ''}`);
})().catch(app.die);
