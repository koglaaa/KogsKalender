// I4: month, quarter and year archives no longer hold copies of the calendar events (quarter and year: nor
// of the blocks), planned-only periods get a file too, and the CSV files stay byte for byte the same.
const assert = require('assert'), crypto = require('crypto'), app = require('./harness.js');
const { entry, task } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const ms = s => Date.parse(s + '+01:00');
const blk = (day, h, title, extra = {}) => ({ key: 't:' + title + '|' + day + 'T' + h, taskId: '', title, task: title,
  part: '', cat: 'Uni', kind: 'task', day, planStart: ms(`${day}T${h}:00`), planEnd: ms(`${day}T${h}:00`) + 36e5,
  calStart: ms(`${day}T${h}:00`), calEnd: ms(`${day}T${h}:00`) + 36e5, moved: false, extra: false, done: false,
  plannedMin: 60, sessions: [], firstStart: null, lastEnd: null, workedMin: 0, pauseMin: 0, delayMin: null,
  carriedMin: null, carriedFrom: null, ownMin: null, lateOwn: false, early: false, durDeltaMin: null,
  status: 'missed', carriedFromTitle: '', ...extra });
const event = (day, h) => ({ key: 'e:' + day + h, day, kind: 'event', title: 'Sample event', cat: 'Uni',
  start: ms(`${day}T${h}:00`), end: ms(`${day}T${h}:00`) + 36e5, muted: false });
const session = (day, h, title, extra) => {
  const start = ms(`${day}T${h}:00`);
  return { startMs: start, endMs: start + 45 * 6e4, pauses: [], taskId: '', title, course: '', activity: 'Admin',
    note: '', source: 'timer', ...extra };
};
const week = (key, blocks, events) => ({ kind: 'week', key, entries: [], blocks, events, updated: 1 });
const DAYS = [['2026-02-03', '2026-W06'], ['2026-05-12', '2026-W20'], ['2026-09-15', '2026-W38'],
  ['2026-12-15', '2026-W51']];
const seed = { a: task('Sample task', 'Uni', '2026-12-30') };
DAYS.forEach(([day, key], i) => {
  const worked = blk(day, '09', 'Sample prep'), lone = blk(day, '14', 'Sample lone');
  seed['_tl_' + i] = session(day, '09', 'Sample prep', { blockKey: worked.key });
  seed['_ar_w_' + key] = week(key, [worked, lone], [event(day, '11')]);
});
/* a month with a planned block but no logged time */
seed['_ar_w_2026-W28'] = week('2026-W28', [blk('2026-07-07', '10', 'Sample plan only')], []);

/* SHA-256 of the files the code before this change wrote for this data (periods with logged time) */
const GOLDEN = {
  '2026-W06 (2.2.-8.2.).csv': 'd31f2c5a3933cac2', '2026-W20 (11.5.-17.5.).csv': '6410e8ea48bc06af',
  '2026-W38 (14.9.-20.9.).csv': '2ff6b4dd1332a7f8', '2026-W51 (14.12.-20.12.).csv': 'cbfe9ea662cff0e4',
  '2026-W28 (6.7.-12.7.).csv': '2262ac2cb60de88e', '2026-W52 (21.12.-27.12.).csv': 'e6a792af1737ad60',
  '2026-02 February.csv': 'd31f2c5a3933cac2', '2026-05 May.csv': '6410e8ea48bc06af',
  '2026-09 September.csv': '2ff6b4dd1332a7f8', '2026-12 December.csv': 'cbfe9ea662cff0e4',
  '2026-Q1.csv': 'd31f2c5a3933cac2', '2026-Q2.csv': '6410e8ea48bc06af', '2026-Q3.csv': '05994d7813dcfed9',
  '2026-Q4.csv': 'cbfe9ea662cff0e4', '2026.csv': '90bcdea221abf2f9'
};
const hash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
const csvs = async page => Object.fromEntries(Object.entries(await files(page))
  .filter(([p]) => p.endsWith('.csv')).map(([p, t]) => [p.slice(p.lastIndexOf('/') + 1), t]));
const save = async (page, T, go) => {
  await T('tlSaveLogs()'); await go(2000);
  await page.evaluate(() => document.getElementById('savedlg').close());
};

/* made as the previous version did: every period document with its blocks and events */
const fat = docs => {
  for (const [id, d] of Object.entries(docs)) {
    if (!/^_ar_[mqy]_/.test(id)) continue;
    const weeks = Object.entries(docs).filter(([k]) => k.startsWith('_ar_w_')).map(([, v]) => v);
    const inside = x => x >= d.from && x < d.to;
    d.blocks = weeks.flatMap(w => w.blocks).filter(b => inside(b.planStart)).sort((a, b) => a.planStart - b.planStart);
    d.events = weeks.flatMap(w => w.events || []).filter(e => inside(e.start));
    delete d.planSig;
  }
  return docs;
};

(async () => {
  let old;
  await app(seed, async ({ page, T, go, docs }) => {
    await fakeDisk(page);
    await T('tlDiskSetup()'); await go(5000);
    await save(page, T, go);
    const made = await csvs(page);
    if (process.env.PRINT) console.log(Object.fromEntries(Object.entries(made).map(([f, t]) => [f, hash(t)])));
    for (const [file, h] of Object.entries(GOLDEN)) assert.equal(hash(made[file] || ''), h, file);
    const d = await docs();
    for (const [id, doc] of Object.entries(d)) {
      if (!/^_ar_[mqy]_/.test(id)) continue;
      assert.ok(!('events' in doc), id + ' keeps no events');
      assert.equal('blocks' in doc, id.startsWith('_ar_m_'), id);
    }
    assert.ok(d['_ar_w_2026-W06'].events.length, 'weeks keep their events');
    // planned, nothing logged
    for (const id of ['_ar_m_2026-07', '_ar_q_2026-Q3', '_ar_y_2026']) assert.ok(d[id], id);
    assert.match(made['2026-07 July.csv'], /Sample plan only;;no session/);
    assert.match(made['2026-Q3.csv'], /Sample plan only;;no session/);
    old = fat(d);
    // saving again changes nothing
    await page.evaluate(() => { window.__log.length = 0; });
    await save(page, T, go);
    const written = await page.evaluate(() => window.__log.map(x => x[1]).filter(id => /^_ar_[mqy]_/.test(id)));
    assert.deepEqual(written, []);
    // a change in the plan only still reaches the year file
    await page.evaluate(() => {
      const w = window.__docs.get('_ar_w_2026-W28');
      w.blocks[0].title = w.blocks[0].task = 'Sample plan changed';
      window.__emit();
    });
    await go(200);
    await save(page, T, go);
    assert.match((await csvs(page))['2026.csv'], /Sample plan changed/);
  });

  // documents saved by the previous version load, and shrink at the next save
  await app(old, async ({ page, T, go, docs }) => {
    await T("tlView='archive';tlArchSel='y:2026';setTab('time');renderTime()"); await go(1000);
    assert.match(await page.locator('#time .arRep').innerText(), /Sample prep/);
    const before = await T("tlDiskCsv(tlArch.get('_ar_y_2026'))");
    await fakeDisk(page);
    await T('tlDiskSetup()'); await go(5000);
    await save(page, T, go);
    const d = await docs();
    assert.ok(!('events' in d._ar_y_2026) && !('blocks' in d._ar_y_2026) && !('events' in d['_ar_m_2026-02']));
    assert.equal(await T("tlDiskCsv(tlArch.get('_ar_y_2026'))"), before);
  });

  // a heavy year stays far below the size limit of one document
  const heavy = {};
  let n = 0;
  for (let w = 0; w < 52; w++) {
    const monday = Date.UTC(2025, 11, 29) + w * 7 * 864e5, blocks = [], events = [];
    const day = i => new Date(monday + (i % 5) * 864e5).toISOString().slice(0, 10);
    for (let i = 0; i < 25; i++) events.push(event(day(i), String(8 + Math.floor(i / 5)).padStart(2, '0')));
    for (let i = 0; i < 20; i++) {
      const h = String(13 + Math.floor(i / 5)).padStart(2, '0'), title = 'Sample recurring work item ' + i;
      blocks.push(blk(day(i), h, title));
      heavy['_tl_' + n++] = session(day(i), h, title, { note: 'a note of ordinary length', blockKey: blocks[i].key });
    }
    const key = '2026-W' + String(w + 1).padStart(2, '0');
    heavy['_ar_w_' + key] = week(key, blocks, events);
  }
  await app(heavy, async ({ T, go, docs }) => {
    await T("tlArchWrite([...tlMap.values()],['w','m','q','y']).then(f=>window.__out=f)"); await go(20000);
    const out = await T('window.__out');
    assert.ok(out.length > 60);
    assert.deepEqual(out.filter(f => f.skipped), []);
    const size = JSON.stringify((await docs())._ar_y_2026).length;
    console.log('year document: ' + size + ' characters');
    assert.ok(size < 600000, String(size));
  }, { now: '2026-12-31T12:00:00+01:00' });
})().catch(app.die);
