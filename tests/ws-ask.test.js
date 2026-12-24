// The checks of the assistant (src/js/ws-ask-core.js) without a page.
// Run: node tests/ws-ask.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const { waCheck, waClash, waSame, waTrim, waSpan, waFree, waFormat, WA_BYTES } = new Function(
  read('life-core.js') + read('ws-ask-core.js') + ';return {waCheck,waClash,waSame,waTrim,waSpan,waFree,waFormat,WA_BYTES}')();
const eq = assert.deepStrictEqual, ok = assert.ok;
const ms = s => +new Date(s), now = ms('2027-03-25T10:00');
const ctx = { now, week: '2027-W12',
  tasks: [{ id: 't1', name: 'Read chapter four', cat: 'Uni', due: '2027-03-30', time: '12:00', from: 'ev9' },
    { id: 't2', name: 'Old one', cat: 'Privat', due: '2027-03-01' }, { id: 't3', name: 'In parts', cat: 'Uni', split: true }],
  goals: [{ id: 'gym', name: 'Gym', cat: 'Privat', from: '2027-01-01', to: '2027-04-10' }] };
const good = (raw, c = ctx) => { const r = waCheck(raw, c); ok(r.ok, r.error); return r.action; };
const bad = (raw, why, c = ctx) => { const r = waCheck(raw, c); eq(r.ok, false); assert.match(r.error, why); };
const event = more => ({ type: 'event', name: 'Dentist', cat: 'Privat', start: '2027-03-26T17:00', end: '2027-03-26T18:00', ...more });

/* events */
eq(good(event({ place: ' Main  street ', evil: 1, eventId: 'x', status: 'added' })),
  { type: 'event', name: 'Dentist', cat: 'Privat', s: ms('2027-03-26T17:00'), e: ms('2027-03-26T18:00'), place: 'Main street', note: '' });
eq(good(event({ name: 'x'.repeat(900) })).name.length, 200);
eq(good(event({ start: '2027-03-26T16:00:00Z', end: '2027-03-26T18:00:00+01:00' })).s, ms('2027-03-26T17:00'), 'offsets are read');
for (const raw of [null, 'x', {}, { type: 'delete' }, { type: 'constructor' }, { type: 'toString' }]) bad(raw, /type must be/);
bad(event({ name: ' ' }), /name is missing/); bad(event({ name: { a: 1 } }), /name is missing/);
bad(event({ cat: 'Arbeit' }), /Uni, Tutoring, Privat/);
bad(event({ start: '2027-03-25T09:00', end: '2027-03-25T11:00' }), /in the past/);
bad(event({ start: '2027-09-01T09:00', end: '2027-09-01T11:00' }), /120 days/);
bad(event({ end: '2027-03-26T17:04' }), /5 minutes/); bad(event({ end: '2027-03-26T16:00' }), /5 minutes/);
bad(event({ end: '2027-03-27T06:00' }), /12 hours/);
for (const start of ['2027-02-30T10:00', 'tomorrow', '2027-03-26', 17, null]) bad(event({ start }), /start must be a real/);
bad(event({ start: '2027-03-28T02:30', end: '2027-03-28T04:00' }), /does not exist/);
/* tasks */
eq(good({ type: 'task', name: 'Pack', cat: 'Privat' }), { type: 'task', name: 'Pack', cat: 'Privat', due: '', time: '', effort: 0, note: '' });
const task = { type: 'task', name: 'Pack', cat: 'Privat', due: '2027-03-26', time: '12:00', effort: 60 };
eq(good({ ...task, start: '2027-03-26T11:00', end: '2027-03-26T12:00' }).e, ms('2027-03-26T12:00'));
bad({ ...task, start: '2027-03-26T11:30', end: '2027-03-26T12:30' }, /before the deadline/);
bad({ ...task, start: '2027-03-26T11:30' }, /end must be/);
bad({ ...task, due: '2027-03-24' }, /due must be/); bad({ ...task, time: '25:00' }, /14:00/); bad({ ...task, effort: 2 }, /minutes/);
/* blocks and sessions: only what is known */
const at = (s, e) => ({ start: '2027-' + s, end: '2027-' + e });
eq(good({ type: 'block', taskId: 't1', name: 'Other', cat: 'Privat', ...at('03-29T10:00', '03-29T11:00') }),
  { type: 'block', taskId: 't1', name: 'Read chapter four', cat: 'Uni', s: ms('2027-03-29T10:00'), e: ms('2027-03-29T11:00'), from: 'ev9' });
bad({ type: 'block', taskId: 't1', ...at('03-30T11:30', '03-30T12:30') }, /before the deadline/);
good({ type: 'block', taskId: 't2', ...at('03-30T11:30', '03-30T12:30') });
bad({ type: 'block', taskId: 'nope', ...at('03-29T10:00', '03-29T11:00') }, /not an open task/);
bad({ type: 'block', taskId: 't3', ...at('03-29T10:00', '03-29T11:00') }, /parts/);
bad({ type: 'block', taskId: 't1' }, /switched off/, { ...ctx, tasks: null });
eq(good({ type: 'session', goalId: 'gym', ...at('03-29T17:00', '03-29T18:00') }).name, 'Gym');
bad({ type: 'session', goalId: 'gym', ...at('04-11T17:00', '04-11T18:00') }, /does not run/);
bad({ type: 'session', goalId: 't1', ...at('03-29T17:00', '03-29T18:00') }, /goals_get/);
bad({ type: 'session', goalId: 'gym' }, /switched off/, { ...ctx, goals: null });
/* shopping */
eq(good({ type: 'buy', items: [{ n: 'Oats', q: 500, u: 'g', x: 1 }, { n: 'Salt', u: 'g' }] }),
  { type: 'buy', name: 'Shopping', items: [{ n: 'Oats', q: 500, u: 'g' }, { n: 'Salt', q: null, u: '' }], week: '2027-W12' });
bad({ type: 'buy', items: [] }, /empty/); bad({ type: 'buy' }, /empty/); bad({ type: 'buy', items: [{ q: 1 }] }, /name n/);
bad({ type: 'buy', items: [{ n: 'Oats', q: -1 }] }, /positive/); bad({ type: 'buy', items: Array(41).fill({ n: 'a' }) }, /40/);

/* overlaps */
const a = (id, h1, h2, more) => ({ id, name: id, s: h1, e: h2, ...more });
const busy = [{ id: 'e1', name: 'Class', s: 10, e: 20, blocks: true }, { id: 'e2', name: 'Birthday', s: 0, e: 99, blocks: false }];
const hits = waClash([a('x', 5, 11), a('y', 20, 30), a('z', 25, 40), a('move', 12, 14, { from: 'e1' }), { id: 'buy' }], busy);
eq(Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, v.map(h => h.by + ':' + h.name)])),
  { x: ['event:Class'], y: ['proposal:z'], z: ['proposal:y'] }, 'touching is fine, the own block and all-day events do not count');
/* the same twice */
const ev = good(event());
ok(waSame(ev, good(event({ name: 'DENTIST', note: 'x' })))); ok(!waSame(ev, good(event({ end: '2027-03-26T18:30' }))));
ok(!waSame(ev, { ...ev, type: 'task' }));
ok(waSame({ type: 'buy', items: [{ n: 'A', q: 1 }, { n: 'b', q: null }] }, { type: 'buy', items: [{ n: 'B', q: null }, { n: 'a', q: 1 }] }));

/* the stored conversation stays small and starts with a question */
const msgs = n => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', text: 'ü'.repeat(4000) }));
const small = waTrim({ at: 1, msgs: msgs(61).slice(0, 60) });
ok(small.msgs.length <= 40 && small.msgs[0].role === 'user' && small.msgs.at(-1).id === 'm59' && small.at === 1);
ok(Buffer.byteLength(JSON.stringify(small.msgs)) <= WA_BYTES);

/* days */
eq(waSpan({ from: '2027-03-01', to: '2027-03-31' }, 31), ['2027-03-01', '2027-03-31']);
assert.throws(() => waSpan({ from: '2027-03-01', to: '2027-04-01' }, 31), /31 days/);
assert.throws(() => waSpan({ from: '2027-03-02', to: '2027-03-01' }, 31), /before/); assert.throws(() => waSpan({}, 31), /must be days/);
/* free time: 15 min around events, from now on, only useful gaps */
const T = h => ms('2027-03-26T' + h), day = { d: '2027-03-26', a: T('09:00'), b: T('18:00') };
const free = (list, min, at0 = now) => waFree(list, [day], min, at0)[0].free.map(f => [f.s, f.e].map(x => new Date(x).toTimeString().slice(0, 5)).join('-'));
const x = (s, e, blocks) => ({ s: T(s), e: T(e), blocks });
eq(free([], 30), ['09:00-18:00']);
eq(free([x('14:00', '15:00'), x('10:00', '12:00'), x('11:00', '11:30'), x('08:00', '20:00', false)], 30), ['09:00-09:45', '12:15-13:45', '15:15-18:00']);
eq(free([x('14:00', '15:00'), x('10:00', '12:00')], 120), ['15:15-18:00']);
eq(free([], 30, T('16:50')), ['17:00-18:00']); eq(free([x('08:00', '19:00')], 30), []);

/* the answer: nothing but its few formats becomes HTML */
eq(waFormat('Hello **you**\nand me\n\n- one\n- **two**\nend'),
  '<p>Hello <b>you</b><br>and me</p><ul><li>one</li><li><b>two</b></li></ul><p>end</p>');
eq(waFormat('<img src=x onerror="a()"> & **<b>**'), '<p>&lt;img src=x onerror=&quot;a()&quot;&gt; &amp; <b>&lt;b&gt;</b></p>');
eq(waFormat(null), '');
console.log('ok ws-ask');
