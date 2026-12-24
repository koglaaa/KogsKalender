// Private settings (src/js/private.js): a private copy builds with its own file, with made-up values here.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const app = require('./harness.js'), { seed, events } = require('./seed.js');

const root = path.join(__dirname, '..', '..'), index = path.join(root, 'index.html');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-private-'));
const own = path.join(dir, 'mine.private.js'), out = path.join(dir, 'mine.html');
fs.writeFileSync(own, `const PRIVATE = {
  diskRoot: "X:/Made up/Hours archive",
  calendars: { Uni: "uni-fallback@example.test" },
  templates: [{ name: "Sample sheet", cat: "Uni", title: "Sheet #", days: 7, effort: 60, subs: [["Read", 30]] }],
  aiUser: "Alex",
  aiCity: "Wien",
  aiWorkWords: "Sprechstunde",
  aiEventExample: '"nach XY"',
  brand: { name: "Sample", suite: "Suite", logo: "", mark: "" },
};`);
const build = (...args) => spawnSync(process.execPath, [path.join(root, 'build.js'), ...args], { encoding: 'utf8' });

/* what the app does with the settings */
const look = async ({ T, page, go }) => {
  await page.evaluate(() => {
    const use = window.claude.use;
    window.__prompts = [];
    window.claude.use = async k => k !== 'sample' ? use(k) : { json: async p => {
      window.__prompts.push(p);
      return { items: [{ kind: 'todo', title: 'Essay', cat: 'Uni' }] };
    } };
  });
  await T('$("aiq").value="essay";$("ai").requestSubmit()');
  await go(3000);
  await T('pending[0].rf="longer";refine(0)');
  await go(3000);
  await T('getCalIds().then(ids=>window.__ids=ids)');
  await go(1000);
  const [first, second] = await page.evaluate(() => window.__prompts);
  return { first, second, ids: await page.evaluate(() => window.__ids),
    templates: await T('tplList().map(t=>t.name)'), disk: await T('PRIVATE.diskRoot') };
};
/* calendars without "Uni", so that the fallback ID shows */
const options = { events, calendars: [{ id: 't', summary: 'Tutoring' }, { id: 'p', summary: 'Privat' }] };

(async () => {
  const before = fs.readFileSync(index, 'utf8');
  for (const args of [['--private', own], ['--private', own, '--out', index],
    ['--private', own, '--out', path.join(root, 'tests', '..', 'index.html')], ['--private'], ['--nonsense']])
    assert.notStrictEqual(build(...args).status, 0, 'refused: ' + args.join(' '));
  const partial = path.join(dir, 'partial.js');
  fs.writeFileSync(partial, 'const PRIVATE = { aiUser: "Alex" };');
  assert.match(build('--private', partial, '--out', out).stderr, /lacks: diskRoot/);
  assert.strictEqual(fs.existsSync(out), false);
  const ok = build('--private', own, '--out', out);
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.strictEqual(fs.readFileSync(index, 'utf8'), before, 'index.html is untouched');

  const empty = await app(seed, look, options);
  assert.match(empty.first, /^Du hilfst dem Nutzer \(Zeitzone Europe\/Vienna\) beim/);
  assert.match(empty.first, /Kategorie: Korrekturen, Tutorium, Nachhilfe → Tutoring/);
  assert.match(empty.first, /"nach der LV", "nach dem Tutorium", "vor dem Essen"/);
  assert.match(empty.first, /Sagt der Nutzer, dass er/);
  assert.match(empty.second, /\nDer Nutzer ergänzt\/korrigiert dazu:[^]*wenn der Nutzer das sagt\./);
  assert.deepStrictEqual([empty.ids.Uni, empty.ids.Privat, empty.templates, empty.disk], [undefined, 'p', [], '']);

  const filled = await app(seed, look, { ...options, edit: () => fs.readFileSync(out, 'utf8') });
  assert.match(filled.first, /^Du hilfst Alex \(Wien, Zeitzone Europe\/Vienna\) beim/);
  assert.match(filled.first, /Korrekturen, Sprechstunde, Tutorium, Nachhilfe → Tutoring/);
  assert.match(filled.first, /"nach der LV", "nach XY", "nach dem Tutorium"/);
  assert.match(filled.first, /Sagt Alex, dass er/);
  assert.match(filled.second, /\nAlex ergänzt\/korrigiert dazu:[^]*wenn Alex das sagt\./);
  assert.doesNotMatch(filled.first + filled.second, /Nutzer/);
  assert.deepStrictEqual([filled.ids.Uni, filled.templates, filled.disk],
    ['uni-fallback@example.test', ['Sample sheet'], 'X:/Made up/Hours archive']);
})().catch(app.die).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
