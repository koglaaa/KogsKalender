// The "Add with AI" part of the golden check: cards of every kind and state, and everything one can do on them.
const { at } = require('./seed.js');

const todo = (title, extra = {}) => ({ kind: 'todo', title, cat: 'Uni', due: '2026-12-30', time: '', effort: 60,
  repeat: '', note: '', subs: [], ...extra });
const event = (title, extra = {}) => ({ kind: 'event', title, cat: 'Uni', start: '2026-12-23T11:00',
  end: '2026-12-23T12:00', location: '', note: '', ...extra });
const allDay = (title, date, lastDate) => ({ kind: 'event', title, cat: 'Privat', allDay: true, date, lastDate,
  location: '', note: '' });
const log = (extra = {}) => ({ kind: 'log', ref: 'a', title: 'worksheet', date: '2026-12-22',
  ls: { s: '12:00', d: '1:00', e: '' }, activity: '', note: 'made <up>', ...extra });
const tmr = (action, extra = {}) => ({ kind: 'timer', action, ref: '', title: '', since: '', ...extra });
const parts = [{ t: 'One', d: false, min: 60, start: '' }, { t: 'Two <2>', d: false, min: 0, start: '' }];

const CARDS = () => [
  event('Seminar <x>', { location: 'Room', note: 'Bring things' }),
  event('Clashing', { start: '2026-12-22T09:30', end: '2026-12-22T10:30' }),
  allDay('One day', '2026-12-28', '2026-12-28'),
  allDay('Several days', '2026-12-28', '2026-12-30'),
  todo('Plain', { due: '', effort: 0, repeat: 'weekly', note: 'n' }),
  todo('With block', { time: '12:00', effort: 75, block: { start: '2026-12-23T10:00', end: '2026-12-23T11:15' },
    when: 'tomorrow morning' }),
  todo('Guessed', { block: { start: '2026-12-29T09:00', end: '2026-12-29T10:00' }, blockGuess: true, when: 'after it' }),
  todo('Guessed without words', { block: { start: '2026-12-29T13:00', end: '2026-12-29T14:00' }, blockGuess: true }),
  todo('Parts', { subs: parts, notBefore: '2026-12-23' }),
  todo('Part blocks', { partBlocks: true, subs: [{ t: 'First', d: false, min: 90, start: '2026-12-28T09:00' },
    { t: 'Second', d: false, min: 45, start: '' }] })
];
const STATES = () => [
  { ...todo('Ok'), state: 'ok' }, { ...todo('Ok text'), state: 'ok', okMsg: 'Added, but <careful>' },
  { ...event('Ok event'), state: 'ok' }, { ...todo('Busy'), state: 'busy' },
  { ...todo('Failed'), state: 'err', err: 'It <failed>' }, { ...todo('Warned'), err: 'Check this' },
  { ...todo('Saved already'), savedId: 'b', state: 'err', err: 'Block failed' },
  { ...todo('Refining'), rf: 'due Friday', rfBusy: true }, { ...event('Refine failed'), rfErr: 'Nope' },
  { ...log(), state: 'ok', okMsg: 'Logged it' }, { ...log(), state: 'busy' }, { ...log(), state: 'err', err: 'Bad' },
  { ...log(), err: 'Overlaps', warn: true }, { ...log(), err: 'Wrong' },
  { ...tmr('stop'), state: 'ok' }, { ...tmr('start'), state: 'err', err: 'No' }
];
const TIMECARDS = () => [
  log(), log({ ref: '', title: '', date: '', ls: { s: '', d: '', e: '' } }), log({ ref: 'g2', activity: 'Correction' }),
  log({ ref: 'e:ev-1', ls: { s: '08:00', d: '', e: '09:00' } }), log({ ref: 'e:gone' }),
  tmr('start', { ref: 'b', since: '13:00' }), tmr('start', { title: 'something' }), tmr('start', { ref: 'e:ev-2' }),
  tmr('stop'), tmr('pause'), tmr('resume'), tmr('finish')
];

const open = async (s, cards, msg = 'Please check and add.') => {
  /* the card window stays open: its "close" event arrives late and would drop the new cards */
  await s.T(`document.querySelectorAll('dialog[open]:not(#aidlg)').forEach(d=>d.close())`);
  await s.go(100);
  await s.T(`pending=${JSON.stringify(cards)};aiOpen('typed <text>');renderPending(${JSON.stringify(msg)});
    pending.forEach(p=>{if(!aiLocked(p))checkClash(p)})`);
  await s.go(1500);
  await s.snap('cards');
};
/* the state the handlers leave behind, which does not always show */
const state = async (s, label) => {
  const json = await s.T(`JSON.stringify(pending,(k,v)=>k.startsWith('_')||k==='tf'||k==='cxT'?undefined:v)`);
  await s.T(`window.__log.push(['state',${JSON.stringify(label)},${JSON.stringify(json)}])`);
  await s.snap('state after ' + label);
};
const e = (i, k) => `#aiOut [data-i="${i}"][data-e="${k}"]`;

async function cards(s) {
  await open(s, CARDS());
  await open(s, STATES());
  await open(s, []);
  await open(s, [], 'Nothing found.');
}
async function fields(s) {
  await open(s, CARDS());
  const sets = [[0, 'title', 'New title'], [0, 'title', '  '], [0, 'cat', 'Privat'], [0, 'cat', 'nope'],
    [0, 'loc', ' Somewhere '], [4, 'note', ' more '], [4, 'repeat', 'daily'], [4, 'due', '2027-01-02'],
    [4, 'time', '10:00'], [4, 'effort', '90'], [4, 'due', ''], [4, 'time', '10:00'], [2, 'date', '2026-12-29'],
    [3, 'lastDate', '2026-12-01'], [3, 'lastDate', '2027-01-01']];
  for (const [i, k, v] of sets) {
    await s.set(e(i, k), v);
    await state(s, k);
  }
  await s.set(e(0, 'title'), 'Typed only', 'input');
  await s.set(e(0, 'loc'), 'Typed place', 'input');
  await s.set(e(4, 'note'), 'Typed note', 'input');
  await state(s, 'typing');
  for (const [v, ev] of [['Renamed', 'change'], [' ', 'change'], ['Typed part', 'input']]) {
    await s.set('#aiOut [data-i="8"][data-k="0"][data-ps="t"]', v, ev);
    await state(s, 'part name');
  }
  await s.set('#aiOut [data-i="8"][data-k="1"][data-ps="m"]', '120');
  await state(s, 'part length');
  await s.set('#aiOut [data-rf="0"]', 'due Friday', 'input');
  await state(s, 'clarify text');
}
async function kinds(s) {
  await open(s, CARDS());
  const box = (i, k) => `#aiOut [data-pki="${i}"] [data-pkt="${k}"]`;
  const flips = [[0, 'task', true], [0, 'event', false], [0, 'task', false], [0, 'event', true], [0, 'task', false],
    [5, 'event', false], [5, 'event', true], [5, 'task', false], [8, 'event', true], [8, 'event', false],
    [9, 'task', false]];
  for (const [i, k, on] of flips) {
    await s.set(box(i, k), on);
    await state(s, k + ' ' + i);
  }
}
async function buttons(s) {
  await open(s, CARDS());
  await s.click('#aiOut [data-padd="4"]', '+ part', 0, 600);
  await s.click('#aiOut [data-padd="5"]', '+ part on a block', 0, 600);
  await state(s, 'added parts');
  await s.click('#aiOut [data-prm="8:0"]', 'remove part', 0, 600);
  await s.click('#aiOut [data-psug="8"]', 'suggest again', 0, 2000);
  await state(s, 'suggested');
  await s.set('#aiOut [data-rf="0"]', 'due Friday', 'input');
  await s.click('#aiOut [data-rfgo="0"]', 'clarify without AI', 0, 1000);
  await s.page.focus('#aiOut [data-rf="1"]');
  await s.page.keyboard.type('later');
  await s.page.keyboard.press('Enter');
  await s.go(1000);
  await s.snap('clarify by Enter');
  await s.T(`window.claude={use:async()=>({json:async()=>({items:[{kind:'event',title:'Answered',cat:'Uni',
    start:'2026-12-23T15:00'}]})})}`);
  await s.click('#aiOut [data-rfgo="0"]', 'clarify with AI', 0, 6000);
  await s.click('#aiOut [data-rm="0"]', 'discard one');
  await s.click('#aiOut #aiClear', 'discard all');
}
async function saveAll(s) {
  await open(s, CARDS());
  await s.click('#aiOut #aiSave', 'add: guess warning');
  await s.click('#aiOut #aiSave', 'add: missing warning');
  await s.click('#aiOut #aiSave', 'add all', 0, 8000);
  await state(s, 'saved');
  await s.click('#aiOut #aiClear', 'done');
}
async function saveFail(s) {
  await open(s, [event('No calendar'), todo('Block fails', { block: { start: '2026-12-23T10:00',
    end: '2026-12-23T11:00' } }), todo('Task fails'), todo('Parts fail', { partBlocks: true,
    subs: [{ t: 'First', d: false, min: 90, start: '2026-12-28T09:00' }] })]);
  await s.T(`window.__calFail=t=>t==='create_event';window.__dbFail=(op,id)=>window.__n=(window.__n||0)+1,
    window.__dbFail=(op)=>op==='set'&&(window.__n=(window.__n||0)+1)===2`);
  await s.click('#aiOut #aiSave', 'add with failures', 0, 5000);
  await state(s, 'failed');
  await s.T('window.__calFail=()=>false;window.__dbFail=()=>false');
  await s.click('#aiOut #aiSave', 'try again', 0, 5000);
  await state(s, 'retried');
}
async function timeCards(s) {
  await open(s, TIMECARDS());
  await s.set(e(0, 'lRef'), 'b');
  await s.set(e(0, 'lAct'), 'Teaching');
  await s.set(e(0, 'lNote'), ' changed ');
  await s.set(e(0, 'lNote'), 'typed', 'input');
  await s.set(e(5, 'since'), ' 12:30 ');
  await s.set(e(5, 'since'), '12:45', 'input');
  await s.set(e(5, 'lRef'), 'd');
  await state(s, 'time fields');
}
/* each time card on its own, with and without a running timer */
const act = async (s, card, label) => {
  await open(s, [card]);
  await s.click('#aiOut #aiSave', label, 0, 3000);
  await state(s, label);
};
async function timeSave(s) {
  for (const a of ['stop', 'pause', 'resume', 'finish']) await act(s, tmr(a), a + ' without timer');
  await act(s, tmr('start', { since: 'xx' }), 'bad since');
  await act(s, tmr('start', { since: '23:00' }), 'future since');
  await act(s, tmr('start', { ref: 'b', since: '13:00' }), 'start');
  await act(s, tmr('resume'), 'resume running');
  await act(s, tmr('pause'), 'pause');
  await act(s, tmr('pause'), 'pause again');
  await act(s, tmr('resume'), 'resume');
  await act(s, tmr('stop'), 'stop');
  await act(s, tmr('start', { ref: 'e:ev-2' }), 'start event');
  await act(s, tmr('finish'), 'finish event');
  await act(s, tmr('start', { ref: 'c' }), 'start task');
  await act(s, tmr('finish'), 'finish task');
  await act(s, log(), 'log, overlapping');
  await s.click('#aiOut #aiSave', 'log anyway', 0, 3000);
  await state(s, 'logged anyway');
  await act(s, log({ ls: { s: '', d: '', e: '' } }), 'log without times');
  await act(s, log({ date: '2026-12-25' }), 'log in the future');
  await act(s, log({ ls: { s: '12:00', d: '2:00', e: '13:00' } }), 'log, mismatch');
  await act(s, log({ ref: 'g2', date: '2026-12-20' }), 'log part');
  await act(s, log({ ref: 'e:ev-1', date: '2026-12-20' }), 'log event');
  await act(s, log({ ref: '', title: '', date: '2026-12-19' }), 'log general');
  await s.T('window.__dbFail=()=>true');
  await act(s, log({ date: '2026-12-16' }), 'log fails');
  await act(s, tmr('start'), 'start fails');
}

module.exports = {
  aiCards: { fn: cards }, aiFields: { fn: fields }, aiKinds: { fn: kinds }, aiButtons: { fn: buttons },
  aiSaveAll: { fn: saveAll }, aiSaveFail: { fn: saveFail }, aiTimeCards: { fn: timeCards },
  aiTimeSave: { fn: timeSave }
};

/* ---------- what is made of the AI's answer and of the typed text ---------- */
const ANSWERS = [
  null, { kind: 'x' }, { title: ' ' }, { kind: 'timer', action: 'start', title: 'worksheet', since: '9.10' },
  { kind: 'timer', action: 'stop', ref: 'a' }, { kind: 'timer', action: 'nope' },
  { kind: 'log', title: 'Grade practice quiz', minutes: 90, activity: 'Correction', start: '9:00' },
  { kind: 'log', ref: 'gone', date: '2026-02-30', minutes: 5000, note: 'n' },
  { kind: 'event', title: 'T', allDay: true, date: '2026-01-05' }, { kind: 'event', title: 'T', allDay: true },
  { kind: 'event', title: 'T', allDay: true, date: '2026-12-28', lastDate: '2026-12-30', location: 'L', note: 'N' },
  { kind: 'event', title: 'T', cat: 'Uni', start: '2026-12-23T23:30', end: '2026-12-23T10:00' },
  { kind: 'event', title: 'T', start: 'soon' },
  { kind: 'todo', title: ' A ', cat: 'nope', due: '2026-01-31', time: '12:00', effort: '100', repeat: 'weekly' },
  { kind: 'todo', title: 'B', due: 'never', time: '12:00', effort: 9999, repeat: 'x', note: 'n' },
  { kind: 'todo', title: 'C', subs: ['one', ' ', 5, {}, { name: 'two', min: 30 }, { title: 'three', effort: 60,
    block: { start: '2026-12-28T09:00' } }], wantsBlock: true, block: null },
  { kind: 'todo', title: 'D', subs: [{ t: 'a', start: '2026-01-10T09:00' }], partBlocks: true, effort: 45,
    block: { start: '2026-12-28T09:00', end: '2026-12-28T10:00' } },
  { kind: 'todo', title: 'E', effort: 90, block: { start: '2026-12-28T09:00', end: 'x' }, when: 'Monday' },
  { kind: 'todo', title: 'F', effort: 17, block: { start: '2026-12-28T09:00' } },
  { kind: 'todo', title: 'G', wantsBlock: 'true', when: 'today' },
  { kind: 'todo', title: 'H', wantsBlock: true, due: '2026-12-30', effort: 120 },
  { kind: 'todo', title: 'I', when: 'later', block: { start: 'x' } }
];
const TEXTS = [
  'Exam sheet. Parts: A, B und C je ca. 2,5h', 'Teile: Intro 30 min, Main 2h, Outro. Each part its own block',
  'Deadline 3 Wochen nach der Prüfung am 27.1.', 'due two weeks later 5.3.2027, subtasks: x; y', 'nothing special',
  'Schritte: eins, zwei'
];
const CARD = extra => ({ kind: 'todo', title: 't', due: '', effort: 0, subs: [], ...extra });
const BASES = [
  CARD(), CARD({ subs: [{ t: 'B', min: 0 }], blockGuess: true, block: { start: 's', end: 'e' }, when: 'w' }),
  CARD({ subs: [{ t: 'Intro', min: 0 }, { t: 'Main', min: 15 }, { t: 'Other', min: 0 }], effort: 200 }),
  CARD({ due: '2027-01-27' }), { kind: 'event', title: 't' }
];
async function parsing(s) {
  const run = (label, code) => state2(s, label, code);
  await run('clean', `${JSON.stringify(ANSWERS)}.map(clean)`);
  await run('fix', `${JSON.stringify(TEXTS)}.flatMap(t=>${JSON.stringify(BASES)}.map(b=>{fixFromText(b,t);return b}))`);
  await run('modes', `${JSON.stringify(ANSWERS)}.map(clean).filter(p=>p&&(p.kind==='todo'||p.kind==='event'))
    .flatMap(p=>['task','event','both'].map(m=>{const q=structuredClone(p);setPvMode(q,m);return q}))`);
}
const state2 = async (s, label, code) => {
  const json = await s.T(`JSON.stringify(${code},(k,v)=>k==='cxT'||k==='clash'?undefined:v)`);
  await s.T(`window.__log.push(['result',${JSON.stringify(label)},${JSON.stringify(json)}])`);
  await s.snap(label);
};
module.exports.aiParse = { fn: parsing };
