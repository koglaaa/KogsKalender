// Run: node tests/timelog.test.js  (reads the pure time-log block from src/js/core-time.js)
process.env.TZ = 'Europe/Vienna'; // the clock-change checks need a zone with summer time
const fs = require('fs');
const path = require('path');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'core-time.js'), 'utf8');
const core = source.match(/\/\*TL-CORE-START\*\/([\s\S]*?)\/\*TL-CORE-END\*\//)[1];
const T = new Function(core + ';return {tlMinutes,tlOverlap,tlConflicts,tlSum,tlFmt,tlBuild,tlValidate,tlCell,tlDecimal,tlDmy,tlDay,tlRange,tlInRange,tlOutsideMin,tlDaysFrom,tlNewHours,tlWeekendMin,tlUnlogged,tlPauseMin,tlSegments,tlRestMin,tlFreeSlot,tlPushBack,tlGaps,tlOverlapMin,tlAssign,tlNet,tlKeep,tlTaskGroups,tlCsvTasks,tlWeekKey,tlMonthKey,tlArchMerge,tlClean,tlLvlKey,tlDelaySplit,tlBlockRecs,tlBlockMerge,tlFrozen,tlRealTime,tfTime,parseDur,tfDate,tfNew,tfCalc,tfClash,tfFix,tfPickLen,tfDue,tfStep,tfDayGuess,tfHM,tfLen,timeModel,tlLanes}')();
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
for (const v of [' =1+1', '   +1', '  -cmd', '\n@SUM(A1)', '\t x'])
  ok(T.tlCell(v).replace(/^"/, '').startsWith("'"), 'formula after leading spaces: ' + JSON.stringify(v));
ok(T.tlCell('  two words = fine') === '  two words = fine', 'other leading spaces stay as they are');
ok(T.tlCell('a;b') === '"a;b"', 'semicolon quoted');
ok(T.tlCell('say "hi"') === '"say ""hi"""', 'quotes doubled');
ok(T.tlDecimal(90) === '1,50', 'decimal comma');
ok(T.tlDmy('2026-12-21') === '21.12.2026', 'dd.mm.yyyy');
const csv = T.tlCsvTasks([{ ...a, activity: 'Correction', note: '', source: 'manual' }], () => ({ task: 'Quiz', part: 'Course A' }));
ok(csv.charCodeAt(0) === 0xFEFF, 'UTF-8 BOM');
ok(csv.split('\r\n')[1].startsWith('Quiz;Course A;1;21.12.2026;09:20;10:00;0;0:40;0,67;Correction;;manual'), 'csv row content');
const r = T.tlRange('week', at(23, 12, 0)); // Wed 23 Dec 2026
ok(new Date(r.from).getDay() === 1 && r.to - r.from === 7 * 864e5, 'week starts Monday, 7 days');
ok(T.tlInRange([a], r).length === 1 && T.tlInRange([{ startMs: at(21, 9, 0), endMs: at(21, 10, 0) }], T.tlRange('week', now)).length === 1, 'range filter');
// S4 limits
const late = { startMs: at(21, 19, 30), endMs: at(21, 21, 0) };
ok(T.tlOutsideMin([late], [{ from: '', days: T.tlDaysFrom(8, 20) }]) === 60, 'outside 08:00-20:00 counts 60 min');
ok(T.tlWeekendMin([{ startMs: at(19, 10, 0), endMs: at(19, 12, 0) }, a]) === 120, 'weekend Saturday counted, Monday not');
// S3 review
const cands = [{ id: 't1', key: 't1|x', startMs: a.startMs, endMs: a.endMs }, { id: 't2', key: 't2|y', startMs: b.startMs, endMs: b.endMs }];
ok(T.tlUnlogged(cands, [{ taskId: 't1', startMs: a.startMs, endMs: a.endMs }], new Set()).map(x => x.id).join() === 't2', 'logged block not offered');
ok(T.tlUnlogged(cands, [], new Set(['t2|y'])).map(x => x.id).join() === 't1', 'dismissed not offered');

// Time tab: pauses, segments, ripple (planner-only shift), gaps, on-plan, block assignment
const withPause = { startMs: at(21, 9, 0), endMs: at(21, 11, 0), pauses: [{ from: at(21, 10, 0), to: at(21, 10, 15) }] };
ok(T.tlPauseMin(withPause) === 15, 'pause 15 min');
ok(T.tlMinutes(withPause) === 105, 'net = gross minus pause (105)');
ok(T.tlSegments(withPause).length === 2, 'two work segments around the pause');
// F3: the rest after "Continue later", the next free slot and blocks moved back by a long one
const rm = (planned, blockLogged, estimate, taskLogged) => T.tlRestMin({ planned, blockLogged, estimate, taskLogged });
ok(rm(120, 48, 120, 48) === 72, 'F3 planned 2:00, worked 0:48: rest 1:12');
ok(rm(60, 70, 180, 70) === 110, 'F3 block used up: estimate minus logged');
ok(rm(60, 70, 60, 70) === 0 && rm(60, 70, 0, 70) === 0, 'F3 used up and nothing estimated: not planned');
ok(rm(0, 0, 90, 30) === 60, 'F3 no block: estimate minus logged');
const span = (d1, h1, m1, h2, m2) => ({ s: at(d1, h1, m1), e: at(d1, h2, m2) });
const win = (d, h1, h2) => ({ from: at(d, h1, 0), to: at(d, h2, 0) });
const slot = (busy, windows, len) => { const x = T.tlFreeSlot(busy, windows, len); return x && x.s; };
ok(slot([], [{ from: at(21, 15, 3), to: at(21, 22, 0) }], 72) === at(21, 15, 15), 'F3 starts on a quarter hour');
ok(slot([span(21, 16, 0, 17, 0)], [{ from: at(21, 15, 3), to: at(21, 22, 0) }], 60) === at(21, 17, 15),
  'F3 15 minutes away from an appointment');
ok(slot([span(25, 8, 0, 20, 0)], [{ from: at(25, 21, 30), to: at(25, 22, 0) }, win(25, 8, 20), win(28, 8, 20)], 60)
  === at(28, 8, 0), 'F3 Friday evening to Monday morning');
ok(T.tlFreeSlot([span(21, 8, 0, 22, 0)], [win(21, 8, 22)], 30) === null, 'F3 full day: nothing');
const fixed = [span(21, 13, 0, 14, 0)];
const back = T.tlPushBack([{ key: 'b', ...span(21, 12, 0, 13, 0) }, { key: 'c', ...span(21, 16, 0, 17, 0) }],
  fixed, at(21, 12, 32), at(21, 22, 0));
ok(back.length === 1 && back[0].s === at(21, 14, 0), 'F3 overlapped block moves past the fixed event, others stay');
ok(T.tlPushBack([{ key: 'z', ...span(21, 20, 0, 22, 0) }], [], at(21, 21, 0), at(21, 22, 0))[0].stuck === true,
  'F3 no room before 22:00');
ok(T.tlGaps([a, b], 5, 180).length === 1 && T.tlGaps([a, b], 5, 180)[0].min === 15, 'gap of 15 min between entries');
ok(T.tlOverlapMin([{ s: at(21, 9, 0), e: at(21, 10, 0) }], [a]) === 40, 'on-plan overlap 40 min');
const blocks = [{ key: 'k1', taskId: 't', s: at(21, 9, 0), e: at(21, 10, 0) }, { key: 'k2', taskId: 't', s: at(21, 15, 0), e: at(21, 16, 0) }];
const asg = T.tlAssign(blocks, [{ taskId: 't', startMs: at(21, 9, 10), endMs: at(21, 9, 50) }, { taskId: 't', startMs: at(21, 15, 20), endMs: at(21, 15, 40) }]);
ok(asg.get('k1').length === 1 && asg.get('k2').length === 1, 'entries assigned to nearest block of same task');

// Work chunks: sessions under 60 s dropped, pauses only from 60 s
const sec = s => s * 1000;
const s1 = { id: 's1', startMs: at(21, 9, 0), endMs: at(21, 9, 0) + sec(59) };
ok(!T.tlKeep(s1), 'session of 59 s is not kept');
ok(T.tlKeep({ startMs: at(21, 9, 0), endMs: at(21, 9, 1) }), 'session of 60 s is kept');
const sp = { startMs: at(21, 9, 0), endMs: at(21, 10, 0), pauses: [{ from: at(21, 9, 10), to: at(21, 9, 10) + sec(40) }, { from: at(21, 9, 30), to: at(21, 9, 35) }] };
ok(T.tlPauseMin(sp) === 5, 'pause of 40 s ignored, pause of 5 min counted');
ok(T.tlMinutes(sp) === 55, 'net 55 min');
const tiny = { startMs: at(21, 9, 0), endMs: at(21, 9, 1) + sec(30), pauses: [{ from: at(21, 9, 0) + sec(10), to: at(21, 9, 0) + sec(50) }] };
ok(T.tlKeep(tiny), 'short pause does not reduce a 90 s session below 60 s');
// Task-first CSV: sessions under their task, task total = sum of sessions
const info = e => ({ task: e.task, part: e.part });
const L = [
  { id: 'x1', task: 'Task A', part: 'Part 2', startMs: at(21, 9, 30), endMs: at(21, 11, 0), activity: 'Correction' },
  { id: 'x2', task: 'Task A', part: 'Part 3', startMs: at(21, 11, 30), endMs: at(21, 13, 31), activity: 'Correction' },
  { id: 'x3', task: 'Task A', part: 'Grades', startMs: at(21, 13, 31), endMs: at(21, 13, 31) + sec(26) },
  { id: 'x4', task: 'Task B', part: '', startMs: at(21, 14, 0), endMs: at(21, 14, 45) }];
const G = T.tlTaskGroups(L, info);
ok(G.length === 2 && G[0].sessions.length === 2 && G[0].net === 211, 'task A: 2 sessions, 26 s session dropped, 3:31 total');
const csvT = T.tlCsvTasks(L, info);
ok(csvT.includes('Task A;Total (2 sessions);;;;;0;3:31;3,52') && csvT.includes('All tasks;Total (3 sessions);;;;;;4:16;4,27'), 'CSV has task and overall totals');
// Archive keys and merge
ok(T.tlWeekKey(at(21, 12, 0)) === '2026-W52' && T.tlWeekKey(new Date(2027, 0, 1).getTime()) === '2026-W53' && T.tlMonthKey(at(21, 12, 0)) === '2026-12', 'ISO week and month keys');
const m1 = T.tlArchMerge([{ id: 'a', startMs: 1 }, { id: 'b', startMs: 2 }], [{ id: 'a', startMs: 1 }], 99);
ok(m1.length === 2 && m1.find(e => e.id === 'b').removed === 99 && !m1.find(e => e.id === 'a').removed, 'archive keeps deleted entries with a removed date');
ok(T.tlArchMerge(m1, [{ id: 'a', startMs: 1 }], 120).find(e => e.id === 'b').removed === 99, 'removed date stays stable');

// Save logs clean-up
const C = T.tlClean([
  { id: 'c1', taskId: 't', course: 'A', startMs: at(21, 9, 0), endMs: at(21, 10, 0), pauses: [{ from: at(21, 9, 10), to: at(21, 9, 10) + sec(30) }] },
  { id: 'c2', taskId: 't', course: 'A', startMs: at(21, 10, 0) + sec(20), endMs: at(21, 10, 30) },
  { id: 'c3', taskId: 't', course: 'A', startMs: at(21, 11, 0), endMs: at(21, 11, 0) + sec(40) },
  { id: 'c4', taskId: 'u', course: '', startMs: at(21, 10, 15), endMs: at(21, 10, 45) },
  { id: 'c5', taskId: 't', course: 'B', startMs: at(21, 10, 30) + sec(10), endMs: at(21, 11, 0) }]);
ok(C.pz === 1, 'clean: short pause removed');
ok(C.short.length === 1 && C.del.has('c3'), 'clean: 40 s session removed');
ok(C.merged.length === 1 && C.merged[0][0] === 'c1' && C.merged[0][1] === 'c2' && C.keep.find(e => e.id === 'c1').endMs === at(21, 10, 30), 'clean: stop/start within 60 s merged');
ok(!C.del.has('c5'), 'clean: other part is not merged');
ok(C.warn.some(w => w.id === 'c4' && /overlaps/.test(w.why)), 'clean: overlap with another task is flagged');
ok(T.tlLvlKey('q', at(21, 12, 0)) === '2026-Q4' && T.tlLvlKey('y', at(21, 12, 0)) === '2026', 'quarter and year keys');

// Delay split: carried-over vs own
const D = T.tlDelaySplit([
  { key: 'b1', s: at(21, 8, 0), first: at(21, 9, 15), last: at(21, 10, 15) },
  { key: 'b2', s: at(21, 9, 0), first: at(21, 10, 15), last: at(21, 11, 0) },
  { key: 'b3', s: at(21, 11, 30), first: at(21, 11, 50), last: at(21, 12, 30) },
  { key: 'b4', s: at(21, 12, 0), first: at(21, 12, 45), last: null }]);
ok(D.get('b1').own === 75 && D.get('b1').inh === 0, 'first block: 75 min own delay');
ok(D.get('b2').delay === 75 && D.get('b2').inh === 75 && D.get('b2').own === 0 && D.get('b2').from === 'b1', 'second block: 75 carried, 0 own');
ok(D.get('b3').inh === 0 && D.get('b3').own === 20, 'buffer absorbs: previous ended 11:00 before 11:30, 20 min own');
ok(D.get('b4').inh === 30 && D.get('b4').own === 15, 'partly carried: 30 carried + 15 own');

// plan vs actual records (raw archive data)
const PB = [
  { key: 'p2', taskId: 'x2', title: 'Part 2', cat: 'Tutoring', s: at(21, 8, 45), e: at(21, 9, 45), os: at(21, 8, 45), oe: at(21, 9, 45) },
  { key: 'p3', taskId: 'x3', title: 'Part 3', cat: 'Tutoring', s: at(21, 9, 45), e: at(21, 12, 0), os: at(21, 9, 45), oe: at(21, 12, 0) },
  { key: 'p4', taskId: 'x4', title: 'Open tasks', cat: 'Uni', s: at(21, 15, 15), e: at(21, 16, 45) },
  { key: 'p5', taskId: 'x5', title: 'Never done', cat: 'Uni', s: at(21, 10, 0), e: at(21, 10, 30) },
];
const PS = [
  { id: 's2', taskId: 'x2', startMs: at(21, 9, 30), endMs: at(21, 11, 0) },
  { id: 's3', taskId: 'x3', startMs: at(21, 11, 30), endMs: at(21, 13, 31) },
  { id: 's4', taskId: 'x4', startMs: at(21, 15, 4), endMs: at(21, 15, 50) },
];
const R = new Map(T.tlBlockRecs(PB, PS, at(21, 16, 0)).map(r => [r.key, r]));
ok(R.get('p2').delayMin === 45 && R.get('p2').ownMin === 45 && R.get('p2').lateOwn && R.get('p2').durDeltaMin === 30, 'block 1: +45 own late, worked 30 min longer');
ok(R.get('p3').delayMin === 105 && R.get('p3').carriedMin === 75 && R.get('p3').ownMin === 30 && R.get('p3').carriedFrom === 'p2', 'block 2: 105 = 75 carried + 30 own');
ok(R.get('p4').early && R.get('p4').delayMin === -11 && R.get('p4').status === 'worked', 'block 3: 11 min early');
ok(R.get('p5').status === 'missed' && R.get('p5').firstStart === null, 'block 4: missed, no actual');
ok(R.get('p2').sessions.join() === 's2' && R.get('p2').plannedMin === 60 && R.get('p2').workedMin === 90, 'sessions linked, planned 60, worked 90');
const frozen = T.tlBlockMerge([{ ...R.get('p2'), planStart: at(21, 8, 0), planEnd: at(21, 9, 0), plannedMin: 60 }], [R.get('p2')], '2026-12-22');
ok(frozen[0].planStart === at(21, 8, 0) && frozen[0].workedMin === 90, 'past day: plan frozen, actual recomputed');
const gone = T.tlBlockMerge([R.get('p5')], [], '2026-12-22');
ok(gone.length === 1 && gone[0].key === 'p5', 'block that left the plan later is kept');
const pcsv = T.tlCsvTasks(PS, e => ({ task: e.taskId, part: '' }), [...R.values()].map(r => ({ ...r, task: r.taskId })));
ok(/Start delay \(min\);Carried over \(min\)/.test(pcsv) && /;105;75;;30;yes;;-14;worked/.test(pcsv), 'one CSV: session rows carry the delay split columns');
ok(/x5;;no session;21\.12\.2026;/.test(pcsv) && /;missed/.test(pcsv), 'missed block has its own row');
ok(pcsv.includes('x2;Total (1 session);;;;;0;1:30;1,50'), 'task totals unchanged');

// B4: an entry that moved to another period is alive, so it is not listed as deleted there
const moved = T.tlArchMerge([{ id: 'a', startMs: 1 }, { id: 'b', startMs: 2 }], [], 99, null, new Set(['a']));
ok(moved.length === 1 && moved[0].id === 'b' && moved[0].removed === 99, 'moved entry dropped, deleted one kept');

// B23: a session already merged by an interrupted run is removed, not counted again
const sess = (id, h1, h2, extra = {}) => ({ id, startMs: at(21, h1, 0), endMs: at(21, h2, 0), taskId: 't', ...extra });
const first = T.tlClean([sess('p', 9, 10), sess('q', 10, 11)]);
ok(first.keep.length === 1 && first.keep[0].mergedFrom.join() === 'q', 'merge remembers the merged id');
const again = T.tlClean([first.keep[0], sess('q', 10, 11)]);
ok(again.keep.length === 1 && again.del.has('q') && again.keep[0].endMs === at(21, 11, 0), 'not counted twice');

// B25: overlapping intervals are counted once
const hm = (h, m = 0) => at(21, h, m);
const twoPz = { startMs: hm(9), endMs: hm(10), pauses: [{ from: hm(9, 10), to: hm(9, 30) }, { from: hm(9, 20), to: hm(9, 40) }] };
ok(T.tlPauseMin(twoPz) === 30 && T.tlMinutes(twoPz) === 30, 'B25: overlapping pauses count once (30)');
const inner = [{ startMs: hm(9), endMs: hm(12) }, { startMs: hm(9, 30), endMs: hm(10) }, { startMs: hm(12, 30), endMs: hm(13) }];
const gp = T.tlGaps(inner, 5, 180);
ok(gp.length === 1 && gp[0].from === hm(12) && gp[0].min === 30, 'B25: a session inside a longer one makes no gap');
const twin = [{ startMs: hm(9), endMs: hm(10) }, { startMs: hm(9), endMs: hm(10) }];
ok(T.tlOverlapMin([{ s: hm(9), e: hm(10) }], twin) === 60, 'B25: two sessions at once are 60 min on plan');
ok(T.tlOverlapMin([{ s: hm(9), e: hm(10) }, { s: hm(9, 30), e: hm(10) }], [twin[0]]) === 60, 'B25: blocks too');
ok(T.tlSum(twin) === 120, 'B25: worked stays the sum of all sessions');

// B26: an entry that names its block stays with it
const two = [{ key: 'k1', taskId: 't', s: hm(9), e: hm(10) }, { key: 'k2', taskId: 't', s: hm(15), e: hm(16) },
  { key: 'o', taskId: 'other', s: hm(12), e: hm(13) }];
const named = T.tlAssign(two, [{ taskId: 't', blockKey: 'k2', startMs: hm(9), endMs: hm(10) },
  { taskId: 't', blockKey: 'o', startMs: hm(9, 5), endMs: hm(10) },
  { taskId: 't', blockKey: 'gone', startMs: hm(14), endMs: hm(15) }]);
ok(named.get('k2').length === 2 && named.get('k1').length === 1, 'B26: blockKey first, then the nearest block');
ok(named.get('o').length === 0, 'B26: a block of another task is not taken over');
const w = T.tlClean([{ id: 'e1', taskId: '', eventKey: 'e:x', startMs: hm(9), endMs: hm(10) },
  { id: 'e2', taskId: '', startMs: hm(11), endMs: hm(12) }]).warn;
ok(w.length === 1 && w[0].id === 'e2', 'B26: no "no task" warning for work on a calendar event');

// B6: a block that was moved today is not kept a second time; past days and calendar events are
const rec = (key, day, start) => ({ key, day, planStart: start, planEnd: start + 36e5, plannedMin: 60 });
const movedToday = T.tlBlockMerge([rec('t:a|15', '2026-12-22', at(22, 15, 0))], [rec('t:a|17', '2026-12-22', at(22, 17, 0))], '2026-12-22');
ok(movedToday.length === 1 && movedToday[0].key === 't:a|17', 'B6: today\'s rescheduled block appears once');
const kept = T.tlBlockMerge([rec('t:a|p', '2026-12-21', at(21, 15, 0)), rec('e:x', '2026-12-22', at(22, 9, 0))], [], '2026-12-22');
ok(kept.length === 2, 'B6: a past block and an event that is not loaded stay');

// B27: past days keep the saved plan, the work figures are calculated from the logs again
const saved = { key: 't:a|x', day: '2026-12-21', taskId: 'a', title: 'A', cat: 'Uni', planStart: hm(9), planEnd: hm(10),
  calStart: hm(9), calEnd: hm(10), moved: false, extra: false, done: false, status: 'worked', workedMin: 60 };
const froz = T.tlFrozen([saved], [], '2026-12-21', '2026-12-22');
const redo = T.tlBlockRecs(froz, [], at(22, 12, 0));
ok(redo.length === 1 && redo[0].workedMin === 0 && redo[0].status === 'missed' && redo[0].planStart === hm(9),
  'B27: deleted work leaves the planned times and clears the worked figures');
ok(T.tlFrozen([saved], [], '2026-12-22', '2026-12-22').length === 0, 'B27: today is taken from the live plan');
const extraLive = { key: 'e:new', s: hm(11), e: hm(12) };
ok(T.tlFrozen([saved], [extraLive], '2026-12-21', '2026-12-22').length === 2, 'B27: new blocks are added');

// B8: "Save logs" only joins the same kind of work, and keeps every note
const piece = (id, s, e, extra) => ({ id, taskId: 't', course: 'A', startMs: s, endMs: e, activity: 'Preparation', ...extra });
const kinds = T.tlClean([piece('a', hm(9), hm(10), { note: 'one' }), piece('b', hm(10), hm(11), { activity: 'Correction', note: 'two' })]);
ok(kinds.merged.length === 0 && kinds.keep.length === 2, 'B8: another activity is not merged');
ok(T.tlClean([piece('a', hm(9), hm(10), { eventKey: 'e:1' }), piece('b', hm(10), hm(11), { eventKey: 'e:2' })]).merged.length === 0,
  'B8: another calendar event is not merged');
const joined = T.tlClean([piece('a', hm(9), hm(10), { note: 'one' }), piece('b', hm(10), hm(11), { note: 'two' }),
  piece('c', hm(11), hm(12), { note: 'two' })]);
ok(joined.keep.length === 1 && joined.keep[0].note === 'one · two', 'B8: notes are joined, repeats once');

// B9: nothing in the future is logged as done, and impossible dates or times are refused
const clock = at(22, 14, 0);
ok(/end is in the future/.test(T.tlValidate({ startMs: at(22, 13, 0), endMs: at(22, 14, 6) }, clock) || ''), 'B9: end 6 min ahead rejected');
ok(T.tlValidate({ startMs: at(22, 13, 0), endMs: at(22, 14, 5) }, clock) === null, 'B9: end 5 min ahead allowed');
ok(T.tlBuild('2026-02-31', '10:00', 60) === null && T.tlBuild('2026-13-01', '10:00', 60) === null, 'B9: 31.02. and month 13 rejected');
ok(T.tlBuild('2026-12-21', '25:70', 60) === null && T.tlBuild('2026-12-21', '10:60', 60) === null, 'B9: 25:70 rejected');
ok(T.tlBuild('2027-03-28', '02:30', 60) === null, 'B9: a time the clock change skips is rejected');
ok(T.tlBuild('2027-03-28', '03:30', 60) !== null && T.tlBuild('2027-10-31', '02:30', 60) !== null, 'B9: other clock-change times work');
ok(T.tlRealTime(2028, 2, 29, 0, 0) !== null && T.tlRealTime(2027, 2, 29, 0, 0) === null, 'B9: leap day');

// B7 + F4: everything outside the working hours of that day counts, pauses excluded
const vers = [{ from: '', days: T.tlDaysFrom(8, 20) }];
const out = (s, e, extra) => T.tlOutsideMin([{ startMs: s, endMs: e, ...extra }], vers);
ok(out(hm(0, 30), hm(2)) === 90, 'B7: 00:30-02:00 gives 90');
ok(out(hm(6), hm(9)) === 120, 'B7: 06:00-09:00 gives 120');
ok(out(hm(19), hm(21), { pauses: [{ from: hm(20), to: hm(20, 30) }] }) === 30, 'B7: 19:00-21:00 with a pause gives 30');
ok(out(hm(20), hm(22), { pauses: [{ from: hm(20), to: hm(21) }] }) === 60, 'B7: 20:00-22:00 with 1 h pause gives 60');
ok(out(at(19, 11, 0), at(19, 13, 0)) === 120, 'B7: Saturday 11-13 gives 120');
ok(out(at(22, 9, 0), at(22, 12, 0)) === 0, 'B7: Tuesday 09-12 gives 0');
ok(T.tlWeekendMin([{ startMs: at(20, 23, 0), endMs: hm(1) }]) === 60, 'B7: Sunday 23:00 to Monday 01:00 is 60 min weekend');
const friOff = T.tlNewHours(vers, T.tlDaysFrom(8, 20).map((d, i) => (i === 5 ? { ...d, on: false } : d)), '2026-12-22');
const fri = day => T.tlOutsideMin([{ startMs: at(day, 9, 0), endMs: at(day, 10, 0) }], friOff);
ok(fri(25) === 60 && fri(18) === 0, 'F4: Friday off counts from the change on; older Fridays keep their figure');
ok(friOff.length === 2 && friOff[0].from === '' && friOff[1].from === '2026-12-22', 'F4: the first version covers the past');
const twice = T.tlNewHours(friOff, T.tlDaysFrom(9, 20), '2026-12-22');
ok(twice.length === 2 && twice[1].days[1].from === 9, 'F4: a second change on the same day replaces the first');
ok(T.tlNewHours(friOff, T.tlDaysFrom(8, 20), '2026-12-22').length === 1, 'F4: changing back leaves no new version');
ok(T.tlNewHours(vers, T.tlDaysFrom(8, 20), '2026-12-22') === vers, 'F4: no change, no new version');
// clock-change days (both Sundays): real time counts, the windows follow the wall clock
const mar = (d, h, m = 0) => new Date(2027, 2, d, h, m).getTime(), oct = (d, h, m = 0) => new Date(2027, 9, d, h, m).getTime();
const one = (s, e) => [{ startMs: s, endMs: e }];
ok(T.tlOutsideMin(one(mar(28, 1), mar(28, 4)), vers) === 120 && T.tlWeekendMin(one(mar(28, 1), mar(28, 4))) === 120,
  '28.03.2027: 01:00-04:00 is 2 h');
ok(T.tlOutsideMin(one(oct(31, 1), oct(31, 4)), vers) === 240 && T.tlWeekendMin(one(oct(31, 1), oct(31, 4))) === 240,
  '31.10.2027: 01:00-04:00 is 4 h');
const sunOn = [{ from: '', days: T.tlDaysFrom(8, 20).map((d, i) => (i === 0 ? { ...d, on: true } : d)) }];
ok(T.tlOutsideMin(one(mar(28, 0), mar(29, 0)), sunOn) === 11 * 60, '28.03.2027 as a working day: 11 h outside');
ok(T.tlOutsideMin(one(oct(31, 0), oct(31, 24)), sunOn) === 13 * 60, '31.10.2027 as a working day: 13 h outside');
ok(T.tlOutsideMin(one(mar(29, 7), mar(29, 9)), vers) === 60, 'the Monday after: 07-09 gives 60');
ok(T.tlMinutes({ startMs: mar(28, 1), endMs: mar(28, 4), pauses: [{ from: mar(28, 1, 30), to: mar(28, 3, 30) }] }) === 60,
  '28.03.2027: a pause over the skipped hour');
ok(T.tlGaps([...one(oct(31, 1), oct(31, 2)), ...one(oct(31, 3), oct(31, 4))], 5, 180)[0].min === 120, '31.10.2027: gap of 2 h');

// F6: time fields, typed text
const tt = (x, end) => T.tfTime(x, end);
ok([['9', 540], ['930', 570], ['9.30', 570], ['9:30', 570], ['9,30', 570], ['0930', 570], ['9h30', 570],
  ['1700', 1020], ['23:59', 1439], ['0', 0]].every(([x, m]) => tt(x) === m), 'F6 times: 9, 930, 9.30, 9:30');
ok(tt('24:00') === null && tt('2400') === null && tt('24') === null, 'F6 no start at 24:00');
ok(tt('24:00', true) === 1440 && tt('24', true) === 1440 && tt('24:15', true) === null, 'F6 end 24:00');
ok(['', '25', '9:60', 'abc', '093', '12345', '9:5'].every(x => tt(x) === null), 'F6 not a time');
ok([['90', 90], ['1,5', 90], ['1.5', 90], ['1h30', 90], ['1:40', 100], ['2h', 120], ['45 min', 45], ['2 Std', 120],
  ['1h40', 100], ['100', 100], ['2', 120], ['', 0], ['x', 0]].every(([x, m]) => T.parseDur(x) === m), 'F6 lengths');
const td = (x, past) => T.tfDate(x, '2026-12-22', past);
ok(td('7.1.') === '2027-01-07' && td('7.1') === '2027-01-07' && td('22.12.') === '2026-12-22', 'F6 next such day');
ok(td('07.01.2027') === '2027-01-07' && td('7.1.27') === '2027-01-07' && td('2027-01-07') === '2027-01-07', 'F6 years');
ok(td('31.12.') === '2026-12-31' && td('21.12.') === '2027-12-21', 'F6 yesterday means next year');
ok(td('21.12.', true) === '2026-12-21' && td('31.12.', true) === '2025-12-31', 'F6 past: the last such day');
ok(td('29.2.') === '2028-02-29' && td('31.2.') === null && td('31.2.2027') === null && td('abc') === null,
  'F6 impossible dates');
ok(T.tfHM(1440) === '24:00' && T.tfHM(0) === '00:00' && T.tfHM(-30) === '23:30' && T.tfLen(90) === '1:30', 'F6 text');

// F6: the calculation table
const row = (vals, est) => {
  const st = T.tfNew();
  for (const [k, x] of Object.entries(vals)) { st.v[k] = x; st.src[k] = 'user'; }
  return T.tfCalc(st, est);
};
const is = (st, s, d, e, src) => st.v.s === s && st.v.d === d && st.v.e === e
  && [st.src.s, st.src.d, st.src.e].join() === src;
let st = row({ s: 570 }, 90);
ok(is(st, 570, 90, 660, 'user,est,calc'), 'F6 start 930: 1:30 and 11:00 suggested');
st.v.e = 720; st.src.e = 'user'; T.tfCalc(st, 90);
ok(is(st, 570, 150, 720, 'user,calc,user'), 'F6 then end 12: length 2:30');
T.tfPickLen(st, 60, 90);
ok(is(st, 570, 60, 630, 'user,user,calc'), 'F6 then length 1:00: end 10:30');
ok(is(T.tfDue(row({}, 90), '2026-12-30', 1020, 90), 930, 90, 1020, 'calc,est,user'), 'F6 end at deadline');
st = row({ s: 570, d: 60, e: 780 }, 90);
ok(T.tfClash(st) && is(st, 570, 60, 780, 'user,user,user'), 'F6 three typed: nothing changes');
ok(is(T.tfFix(row({ s: 570, d: 60, e: 780 }), 'd'), 570, 210, 780, 'user,calc,user'), 'F6 fix: make it 3:30 long');
ok(is(T.tfFix(row({ s: 570, d: 60, e: 780 }), 's'), 720, 60, 780, 'calc,user,user'), 'F6 fix: start 12:00');
ok(is(T.tfFix(row({ s: 570, d: 60, e: 780 }), 'e'), 570, 60, 630, 'user,user,calc'), 'F6 fix: end 10:30');
ok(is(row({ s: 840 }, 0), 840, null, null, 'user,,'), 'F6 no estimate: length and end stay empty');
ok(is(row({}, 90), null, 90, null, ',est,'), 'F6 a new row only suggests the estimate');
ok(is(row({ e: 1020 }, 90), 930, 90, 1020, 'calc,est,user'), 'F6 backwards from an end');
ok(is(row({ s: 1380, e: 1320 }), 1380, 1380, 1320, 'user,calc,user'), 'F6 end before start: next day, 23:00 long');
ok(is(row({ s: 1380, d: 60 }), 1380, 60, 1440, 'user,user,calc'), 'F6 ends at 24:00');
ok(is(row({ s: 1380, d: 120 }), 1380, 120, 60, 'user,user,calc'), 'F6 ends the next day');
ok(!T.tfClash(row({ s: 1380, d: 60, e: 1440 })) && !T.tfClash(row({ s: 0, d: 1440, e: 1440 })), 'F6 24:00 fits');

// F6: arrow keys
const step = (st0, k, up, fine) => T.tfStep(st0, k, up, fine, 0);
ok(step(row({ s: 540 }), 's', true).v.s === 555 && step(row({ s: 540 }), 's', false, true).v.s === 535, 'F6 15 and 5');
ok(step(row({ s: 0 }), 's', false).v.s === 1425, 'F6 wraps at midnight');
ok(step(row({ e: 1425 }), 'e', true).v.e === 1440, 'F6 an end steps to 24:00');
ok(step(row({ d: 15 }), 'd', false).v.d === 5 && step(row({ d: 5 }), 'd', false).v.d === 5, 'F6 never under 5 min');
ok(step(row({}), 's', true).v.s === 540 && step(row({}), 'd', true).v.d === 60, 'F6 an empty field: 9:00 or 1:00');
st = step(row({ d: 60, e: 720 }), 's', true);
ok(st.v.s === 675 && st.v.e === 735 && st.src.e === 'calc', 'F6 stepping the start keeps a typed length');

// F6: the suggested day
const guess = (vals, past) => T.tfDayGuess(row(vals, 60), at(22, 14, 0), past);
ok(guess({ s: 900 }).date === '2026-12-22' && guess({ s: 900 }).src.date === 'calc', 'F6 today');
ok(guess({ s: 540 }).date === '2026-12-23', 'F6 tomorrow when the time has passed');
ok(guess({ s: 540 }, true).date === '2026-12-22' && guess({ s: 900 }, true).date === '2026-12-21', 'F6 past: yesterday');
ok(guess({ e: 540 }).date === '2026-12-23' && guess({ d: 60 }).date === '', 'F6 only a time gives a day');

// C3: the model of the Time tab's day, without a page
const block = (key, h1, h2, extra = {}) => ({ key, kind: 'task', taskId: key, s: at(21, h1, 0), e: at(21, h2, 0), ...extra });
const dayPlan = [block('t:1', 8, 9), block('t:2', 9, 10), block('t:3', 10, 11, { done: true }),
  { key: 'e:x', kind: 'event', s: at(21, 8, 30), e: at(21, 9, 30) },
  { key: 'e:y', kind: 'event', s: at(21, 15, 0), e: at(21, 16, 0) },
  { key: 'e:m', kind: 'multi', s: at(21, 8, 0), e: at(21, 22, 0) }];
const worked = [{ id: '2', taskId: 't:2', blockKey: 't:2', startMs: at(21, 9, 40), endMs: at(21, 10, 20), pauses: [] },
  { id: '1', taskId: 't:1', blockKey: 't:1', startMs: at(21, 8, 10), endMs: at(21, 9, 30), pauses: [] },
  { id: 'y', eventKey: 'e:y', startMs: at(21, 15, 0), endMs: at(21, 15, 30), pauses: [] },
  { id: 'gone', startMs: at(20, 9, 0), endMs: at(20, 10, 0) }];
const model = (timer, now = at(21, 18, 0)) => T.timeModel(new Date(at(21, 13, 0)),
  { now, plan: dayPlan, entries: worked, timer, hours: vers });
let m = model(null);
ok(m.isToday && m.d0 === at(21, 0, 0) && m.d1 === at(22, 0, 0), 'C3 day borders');
ok(m.ents.map(e => e.id).join() === '1,2,y' && m.run === null && m.acts === m.ents, 'C3 sessions of the day, in order');
ok(m.blocks.map(b => b.key).join() === 't:1,t:2,t:3,e:y', 'C3 blocks: tasks and events that were worked on');
ok(m.lanes.n === 2 && m.lanes.items.length === 5 && m.multi.length === 1, 'C3 overlapping plan items get rows');
ok(m.stats.get('t:1').delay === 10 && m.stats.get('t:1').own === 10, 'C3 own delay');
ok(m.stats.get('t:2').delay === 40 && m.stats.get('t:2').inh === 30 && m.stats.get('t:2').own === 10
  && m.stats.get('t:2').from === 't:1', 'C3 carried delay');
ok(m.stats.get('t:3').missed === false && m.stats.get('e:y').act === 30, 'C3 done block not missed');
ok(JSON.stringify(m.kpis) === JSON.stringify({ planned: 240, plannedSoFar: 240, actual: 150, onPlan: m.kpis.onPlan,
  pauses: 0, late: 2, lateAvg: 10, early: 0, carried: 30, missed: 0, outside: 0 }), 'C3 figures ' + JSON.stringify(m.kpis));
m = model({ taskId: 'a', title: 'A', startMs: at(21, 17, 0), blockKey: 't:3' });
ok(m.run.endMs === at(21, 18, 0) && m.acts.length === 4 && m.runBlockKey === 't:3', 'C3 running timer counts until now');
ok(model({ startMs: at(21, 17, 0), pausedAt: at(21, 17, 20) }).run.endMs === at(21, 17, 20), 'C3 paused timer');
ok(model({ startMs: at(22, 1, 0) }, at(22, 2, 0)).run === null, 'C3 timer of another day');
const later = model(null, at(23, 12, 0));
ok(!later.isToday && later.kpis.plannedSoFar === 240, 'C3 a past day counts all of its plan');
ok(model(null, at(20, 12, 0)).kpis.plannedSoFar === 0, 'C3 a future day has nothing so far');

/* a session over midnight */
{
  const night = { id: 'n', taskId: 'a', title: 'A', startMs: at(20, 23, 0), endMs: at(21, 1, 0), pauses: [] },
    block = { key: 't:n', kind: 'task', taskId: 'a', title: 'A', s: at(21, 9, 0), e: at(21, 10, 0) },
    day = (d, e) => T.timeModel(new Date(2026, 11, d), { now: at(22, 12, 0), plan: d === 21 ? [block] : [], entries: [e], timer: null, hours: [{ from: '', days: T.tlDaysFrom(8, 20) }] });
  ok(day(20, night).kpis.actual === 120 && day(21, night).kpis.actual === 0, 'T07 over midnight: counts once, on the evening');
  ok(day(21, night).acts.length === 1 && day(21, night).log.length === 0, 'T07 still drawn on the next day');
  ok(day(21, night).stats.get('t:n').first === null, 'T07 not the work of the next day\'s block');
  const early = { ...night, startMs: at(20, 23, 50), blockKey: 't:n' };
  ok(day(21, early).stats.get('t:n').act === 70, 'T07 begun early for this block: belongs to it');
}

console.log(fail ? 'FAILURES ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
