// Run: node tests/timelog.test.js  (reads the pure time-log block from index.html)
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const core = html.match(/\/\*TL-CORE-START\*\/([\s\S]*?)\/\*TL-CORE-END\*\//)[1];
const T = new Function(core + ';return {tlMinutes,tlOverlap,tlConflicts,tlSum,tlFmt,tlBuild,tlValidate,tlCell,tlDecimal,tlDmy,tlDay,tlRange,tlInRange,tlCsv,tlLateMin,tlWeekendMin,tlUnlogged}')();
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('ok', m); };
const at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
const now = at(21, 12, 0);
const a = { id: 'a', startMs: at(21, 9, 20), endMs: at(21, 10, 0) };
const b = { id: 'b', startMs: at(21, 10, 15), endMs: at(21, 10, 50) };

// S1
ok(T.tlMinutes(a) === 40, '40 min');
ok(T.tlSum([a, b]) === 75, 'sum 75');
ok(T.tlFmt(75) === '1:15', 'fmt 1:15');
ok(T.tlConflicts([a, b], { startMs: at(21, 9, 50), endMs: at(21, 10, 5) }).length === 1, 'overlaps only a');
ok(T.tlConflicts([a], { startMs: at(21, 10, 0), endMs: at(21, 10, 30) }).length === 0, 'adjacent is not overlap');
ok(T.tlConflicts([a], { startMs: at(21, 9, 0), endMs: at(21, 9, 30) }, 'a').length === 0, 'editing excludes itself');
const c = T.tlBuild('2026-12-21', '09:20', 90);
ok(c && c.endMs - c.startMs === 90 * 6e4, 'build 90 min');
ok(T.tlBuild('bad', '09:20', 90) === null, 'reject bad date');
ok(T.tlValidate(c, now) === null, 'valid past entry');
ok(/future/.test(T.tlValidate(T.tlBuild('2026-12-22', '09:00', 60), now)), 'future rejected');
ok(/24/.test(T.tlValidate({ startMs: 0, endMs: 25 * 36e5 }, 1e15)), 'over 24 h rejected');

// S2 CSV
ok(T.tlCell('=1+1') === "'=1+1", 'formula injection escaped');
ok(T.tlCell('a;b') === '"a;b"', 'semicolon quoted');
ok(T.tlCell('say "hi"') === '"say ""hi"""', 'quotes doubled');
ok(T.tlDecimal(90) === '1,50', 'decimal comma');
ok(T.tlDmy('2026-12-21') === '21.12.2026', 'dd.mm.yyyy');
const csv = T.tlCsv([{ ...a, course: 'Course A', activity: 'Correction', title: 'Quiz', note: '', source: 'manual' }]);
ok(csv.charCodeAt(0) === 0xFEFF, 'UTF-8 BOM');
ok(csv.split('\r\n')[1].startsWith('21.12.2026;09:20;10:00;0,67;40;Course A;Correction;Quiz'), 'csv row content');
const r = T.tlRange('week', at(23, 12, 0)); // Wed 23 Dec 2026
ok(new Date(r.from).getDay() === 1 && r.to - r.from === 7 * 864e5, 'week starts Monday, 7 days');
ok(T.tlInRange([a], r).length === 1 && T.tlInRange([{ startMs: at(21, 9, 0), endMs: at(21, 10, 0) }], T.tlRange('week', now)).length === 1, 'range filter');
// S4 limits
const late = { startMs: at(21, 19, 30), endMs: at(21, 21, 0) };
ok(T.tlLateMin([late]) === 60, 'after 20:00 counts 60 min');
ok(T.tlWeekendMin([{ startMs: at(19, 10, 0), endMs: at(19, 12, 0) }, a]) === 120, 'weekend Saturday counted, Monday not');
// S3 review
const cands = [{ id: 't1', key: 't1|x', startMs: a.startMs, endMs: a.endMs }, { id: 't2', key: 't2|y', startMs: b.startMs, endMs: b.endMs }];
ok(T.tlUnlogged(cands, [{ taskId: 't1', startMs: a.startMs, endMs: a.endMs }], new Set()).map(x => x.id).join() === 't2', 'logged block not offered');
ok(T.tlUnlogged(cands, [], new Set(['t2|y'])).map(x => x.id).join() === 't1', 'dismissed not offered');

console.log(fail ? 'FAILURES ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
