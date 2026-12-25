// Review of time and planning, the pure parts: days without a clock, learned lengths, weeks at the turn of the year.
// Run: node tests/rev-time.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const part = (code, tag) => code.match(new RegExp(`/\\*${tag}-CORE-START\\*/([\\s\\S]*?)/\\*${tag}-CORE-END\\*/`))[1];
const L = new Function(read('life-core.js') + part(read('core-time.js'), 'TL') + ';return {lfAdd,lfDiff,lfDow,lfYmd,lfParse,lfWeekKey,lfWeekTarget,lfStats,tlWeekKey}')();
const E = new Function(part(read('tasks-estimate.js'), 'TE') + ';return {teKey,teUsual}')();
const eq = assert.deepStrictEqual;

/* ---------- days: the same answers as the calendar of the computer, over clock changes, leap days and New Year ---------- */
{
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  for (let i = 0, d = new Date(2023, 10, 20); i < 1700; i++, d.setDate(d.getDate() + 1)) {
    const s = ymd(d);
    for (const n of [-366, -31, -1, 0, 1, 6, 59]) {
      const x = new Date(d); x.setDate(x.getDate() + n);
      eq(L.lfAdd(s, n), ymd(x));
      eq(L.lfDiff(s, ymd(x)), n);
    }
    eq(L.lfDow(s), (d.getDay() + 6) % 7);
    eq(L.lfWeekKey(s), L.tlWeekKey(+d), 'goals and logged time name the same week: ' + s);
  }
  eq(L.lfAdd(new Date(2026, 11, 31, 23, 59), 1), '2027-01-01');
  eq(L.lfWeekKey('2027-01-03'), '2026-W53');
}

/* ---------- a first week that is not whole asks for its share only ---------- */
{
  const goal = { id: 'g', kind: 'rhythm', unit: 'sessions', std: 3, min: 1, level: 'std', from: '2026-12-31', to: '2027-12-31' };
  eq(L.lfWeekTarget(goal, '2026-12-28', []).target, 2, 'Thursday to Sunday of three a week');
  const s = L.lfStats(goal, [{ g: 'g', d: '2027-01-01', v: 1 }, { g: 'g', d: '2027-01-02', v: 1 }], +new Date(2027, 0, 5, 9), []);
  eq(s.recent[0].target, 2);
  eq(s.hitWeeks, { hit: 1, of: 1 });
}

/* ---------- learned lengths ---------- */
eq(E.teKey('Grade ICA 2'), 'grade ica');
eq(E.teKey('  Grade ICA #13 (copy)'), 'grade ica');
eq(E.teKey('Übung 3.2: Lösung'), 'übung lösung');
eq(E.teKey('Notes 24.12.2026'), 'notes');
eq(E.teKey('12'), '', 'only a number compares with nothing');
eq(E.teKey(null), '');
const c = (id, title, worked, planned = 0, at = id) => ({ id, title, worked, planned, at });
const three = [c(1, 'Grade ICA 1', 200, 180), c(2, 'Grade ICA 2', 224, 180), c(3, 'grade ica 3', 1000, 0)];
eq(E.teUsual('Grade ICA 4', three.slice(0, 2)), null, 'two are not enough');
eq(E.teUsual('Grade ICA 4', [...three.slice(0, 2), c(3, 'Grade ICA 3', 0, 60)]), null, 'one without logged time does not count');
eq(E.teUsual('Grade essays 4', three), null);
eq(E.teUsual('7', three), null);
{
  const u = E.teUsual('Grade ICA 4', three);
  eq([u.min, u.planned, u.n, u.cases.map(x => x.id)], [225, 180, 3, [3, 2, 1]], 'median, not misled by the one of 16 hours');
  eq(E.teUsual('Grade ICA 4', [...three, c(4, 'Grade ICA 9', 300)]).min, 260, 'an even number: the middle of the two');
  const many = Array.from({ length: 25 }, (_, i) => c(i + 1, 'Grade ICA ' + i, i < 15 ? 60 : 120));
  const v = E.teUsual('Grade ICA', many);
  eq([v.n, v.min, v.planned], [10, 120, 0], 'the newest ten');
  eq(E.teUsual('Mail', [c(1, 'Mail', 1), c(2, 'Mail', 2), c(3, 'Mail', 2)]).min, 5, 'never zero');
}
console.log('ok rev-time');
