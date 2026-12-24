// index.html is what src/ builds, the check notices a difference, and the built script parses.
// Run: node tests/build.test.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const build = (dir, ...args) => spawnSync(process.execPath, [path.join(dir, 'build.js'), ...args], { encoding: 'utf8' });

const real = build(root, '--check');
assert.strictEqual(real.status, 0, 'index.html differs from src/: run node build.js\n' + real.stderr);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes(`const APP_VERSION = "${require('../package.json').version}"`), 'the version under Settings is the one of package.json');
const scripts = [...html.matchAll(/<script>\n([^]*?)\n?<\/script>/g)].map(m => m[1]);
assert.strictEqual(scripts.length, 1, 'one script in index.html');
new vm.Script(scripts[0], { filename: 'index.html script' });
// All files share one scope, where a second function of the same name silently replaces the first. In a strict block it
// is a syntax error that names the function.
const strict = code => new vm.Script(`'use strict';{${code}\n}`, { filename: 'one name used by two files' });
strict(scripts[0]);
assert.throws(() => strict('function a() {}\nfunction a() {}'), /already been declared/);

const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-build-'));
try {
  for (const name of ['build.js', 'index.html', 'src'])
    fs.cpSync(path.join(root, name), path.join(copy, name), { recursive: true });
  assert.strictEqual(build(copy, '--check').status, 0);

  fs.appendFileSync(path.join(copy, 'index.html'), '\n<!-- edited by hand -->\n');
  const edited = build(copy, '--check');
  assert.strictEqual(edited.status, 1);
  assert.match(edited.stderr, /differs from src/);

  fs.writeFileSync(path.join(copy, 'src', 'js', 'forgotten.js'), '');
  const forgotten = build(copy);
  assert.strictEqual(forgotten.status, 1);
  assert.match(forgotten.stderr, /not listed in build\.js: src\/js\/forgotten\.js/);
} finally {
  fs.rmSync(copy, { recursive: true, force: true });
}
console.log('ok build');
