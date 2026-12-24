// The walk of the golden check: which screens, buttons and cards are visited.
const { local, planned } = require('./golden.js');
const { at } = require('./seed.js');

const tab = (s, t) => s.click(`#tabs [data-tab="${t}"]`, 'tab ' + t, 0, 800);

/* ---------- Overview ---------- */
async function overview(s) {
  await s.snap('overview');
  for (const k of ['today', 'soon', 'later'])
    for (const v of ['list', 'inbox', 'detail']) await s.click(`#plan [data-vwk="${k}"][data-vwv="${v}"]`);
  await s.click('.laterw>h2', 'later folded');
  await s.click('#plan .oside li.item [data-fold]', 'fold parts');
  await s.click('#plan .oside li.item [data-fold]', 'open parts');
  await s.T("partPick.set('g',new Set(['g3']));render()");
  await s.snap('picked part');
  for (const c of ['Uni', 'Tutoring', 'Privat', 'all']) await s.click(`#cats [data-cat="${c}"]`);
  await s.set('#q', 'zzz', 'input');
  await s.set('#q', 'course', 'input');
  await s.set('#q', '', 'input');
  await s.click('#plan a.pev[data-evtask="b"]', 'select block');
  await s.click('#plan a.pev[data-evtask="g2"]', 'select part block');
  for (const b of ['#wNext', '#wPrev', '#wNow', '#zIn', '#zOut']) await s.click(b);
}

/* ---------- Tasks ---------- */
async function desk(s) {
  await tab(s, 'aufgaben');
  for (const g of ['cat', 'sched', 'due']) await s.click(`[data-dkgroup="${g}"]`);
  for (const k of ['title', 'due', 'eff', 'pl', 'un', 'parts']) await s.click(`[data-dksort="${k}"]`);
  for (const id of ['a', 'd', 'g', 'e']) await s.click(`tr[data-dsel="${id}"]`);
  await s.click('[data-dkpick="a"]');
  await s.click('[data-dkpick="c"]', 'bulk bar');
  await s.click('[data-dkall]');
  await s.click('[data-dkweek]:not([data-dkweek=""])', 'one week');
  await s.click('[data-dkweek=""]');
  await s.click('[data-tpl="0"]', 'template open');
  await s.click('[data-tpl="1"]', 'second template');
  for (const v of ['week', 'done', 'all', 'open']) await s.click(`#views [data-view="${v}"]`);
  await s.click('#views [data-compact]', 'compact');
  await s.click('#views [data-view="done"]', 'done compact');
}

/* ---------- the bulk bar's buttons ---------- */
async function bulk(s) {
  await tab(s, 'aufgaben');
  const pick = async ids => {
    for (const id of ids) await s.click(`[data-dkpick="${id}"]`, 'pick ' + id);
  };
  await pick(['c', 'i']);
  await s.click('[data-dkb="clear"]');
  await pick(['c', 'i']);
  await s.click('[data-dkb="due"]', 'set without a date');
  await s.set('#dkBDue', '2027-01-05');
  await s.click('[data-dkb="due"]', 'set deadline', 0, 1500);
  await s.set('#dkBCat', 'Tutoring');
  await s.click('[data-dkb="cat"]', 'set category', 0, 3000);
  await pick(['a']);
  await s.click('[data-dkb="sched"]', 'all have blocks', 0, 3000);
  await s.T('dkPick.clear();render()');
  await pick(['g', 'd', 'i', 'k']);
  await s.click('[data-dkb="sched"]', 'schedule', 0, 12000);
  await pick(['c', 'e']);
  await s.click('[data-dkb="done"]', 'mark done', 0, 5000);
  await s.click('#tUndo', 'undo done', 0, 5000);
  await pick(['j', 'e']);
  await s.T("window.__calFail=t=>t==='create_event';window.__dbFail=(op,id)=>id==='e'");
  await s.click('[data-dkb="sched"]', 'schedule with failures', 0, 8000);
  await s.T('dkPick.clear();render()');
  await pick(['j', 'e']);
  await s.set('#dkBDue', '2027-01-08');
  await s.click('[data-dkb="due"]', 'deadline with failures', 0, 3000);
}

/* ---------- Time tab: drawing ---------- */
async function timeDay(s) {
  await tab(s, 'time');
  const keys = await s.page.$$eval('#time .tlIn [data-tlsel]', l => l.map(e => e.dataset.tlsel));
  for (const k of keys) {
    const sel = `#time .tlIn [data-tlsel="${k}"]`;
    await s.click(sel, 'select ' + k);
    await s.click('#time .tlSelP .x', 'close ' + k);
  }
  await s.click('#time [data-tlgo="full"]');
  await s.click('#time [data-tlgo="full"]');
}
async function timeDays(s) {
  await tab(s, 'time');
  for (let i = 0; i < 4; i++) await s.click('#time [data-tlday="-1"]', 'back');
  await s.click('#time [data-tlday="0"]', 'today');
  for (let i = 0; i < 3; i++) await s.click('#time [data-tlday="1"]', 'forward');
  await s.click('#time [data-tlday="0"]', 'today again');
  for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 't']) {
    await s.page.keyboard.press(k);
    await s.go(500);
    await s.snap('key ' + k);
  }
  /* keyboard on a bar and on a work log row */
  await s.page.focus('#time .tlIn [data-tlsel]');
  await s.page.keyboard.press('Enter');
  await s.go(400);
  await s.snap('bar by keyboard');
  await s.page.focus('#time tr[data-tledit]');
  await s.page.keyboard.press('Enter');
  await s.go(400);
  await s.snap('row by keyboard');
  await s.close();
}

/* ---------- Time tab: every button ---------- */
async function timeActions(s) {
  await tab(s, 'time');
  await s.click('#time [data-tlgo="log"]');
  await s.close();
  await s.click('#time tr[data-tledit]', 'edit from row');
  await s.close();
  await s.click('#time .tlA[data-tledit]', 'edit from bar');
  await s.close();
  await s.click('#time [data-tlgo="report"]', 'week report');
  await s.click('#time [data-tlgo="view"][data-v="day"]');
  await s.click('#time [data-tlgo="rno"]');
  await s.click('#tUndo', 'undo skip');
  await s.click('#time [data-tlgo="rlog"]');
  await s.click('#tUndo', 'undo log');
  await s.click('#time .tlIn [data-tlsel="e:ev-1"]', 'select event');
  await s.click('#time [data-tlgo="logfor"]', 'log other (event)');
  await s.close();
  await s.click('#time .tlSelP .x', 'close');
  const keys = await s.page.$$eval('#time .tlIn [data-tlsel]', l => l.map(e => e.dataset.tlsel));
  for (const k of keys) {
    await s.click(`#time .tlIn [data-tlsel="${k}"]`, 'select ' + k);
    if (await s.count('#time [data-tlgo="logplan"]')) {
      await s.click('#time [data-tlgo="logplan"]', 'log as planned ' + k);
      await s.click('#tUndo', 'undo it');
    }
    if (await s.count('#time [data-tlgo="logfor"]')) {
      await s.click('#time [data-tlgo="logfor"]', 'log other ' + k);
      await s.close();
    }
    if (await s.count('#time [data-tlgo="mvrest"]')) {
      await s.click('#time [data-tlgo="mvrest"]', 'change ' + k, 0, 900);
      await s.close();
    }
    await s.click('#time .tlSelP .x', 'close ' + k);
  }
  await s.click('#time [data-tlgo="save"]', 'save logs', 0, 2000);
  await s.close();
  await s.click('#time [data-tlgo="start"]', 'start next', 0, 1500);
  await s.click('#time [data-tlgo="since"]', 'since');
  await s.close();
  for (const a of ['pause', 'resume']) {
    await s.T(`document.querySelector('#time').insertAdjacentHTML('beforeend','<button data-tlgo="${a}">x</button>')`);
    await s.click(`#time [data-tlgo="${a}"]`, a, 0, 800);
  }
}

/* ---------- Archive ---------- */
const arsel = async (s, v) => {
  await s.click(`#time [data-tlgo="asel"][data-v="${v}"]`, 'select ' + v);
};
async function archive(s) {
  await tab(s, 'time');
  await s.click('#time [data-tlgo="view"][data-v="archive"]', 'archive', 0, 1500);
  const folders = await s.page.$$eval('#time .arI', l => l.map(e => e.dataset.v));
  await s.click('#time [data-tlgo="atog"][data-v="q:2026-Q4"]', 'fold quarter');
  await s.click('#time [data-tlgo="atog"][data-v="q:2026-Q4"]', 'open quarter');
  for (const v of ['y:2026', 'q:2026-Q4', 'm:2026-12']) await arsel(s, v);
  const weeks = await s.page.$$eval('#time .arI[data-v^="w:"]', l => l.map(e => e.dataset.v));
  for (const w of weeks.slice(0, 4)) await arsel(s, w);
  await arsel(s, 'm:2026-12');
  await s.click('#time [data-tlgo="save"]', 'save logs', 0, 2000);
  await s.close();
  for (const v of ['y:2026', 'q:2026-Q4', 'q:2026-Q1', 'm:2026-12', 'm:2026-03', weeks[0]]) await arsel(s, v);
  for (const f of ['course one', 'nothing like this']) {
    await s.set('#arF', f, 'input');
    for (const v of ['y:2026', 'q:2026-Q4', 'm:2026-12', weeks[0]]) await arsel(s, v);
  }
  await s.set('#arF', '', 'input');
  await s.click('#time [data-tlgo="acsv"]');
  await s.T('window.__csv=[];window.claude={use:async k=>k==="downloads"?{save:async f=>window.__csv.push(f)}:null}');
  await s.click('#time [data-tlgo="acsv"]', 'csv saved');
  await out(s, 'csv', await s.T('JSON.stringify(window.__csv)'));
  await s.T('window.print=()=>{}');
  await s.click('#time [data-tlgo="aprint"]', 'print', 0, 100);
  await s.go(600);
  /* delete an entry, then restore it from the archive */
  await s.T('col.doc("_tl_4").delete()');
  await s.go(4500);
  await arsel(s, 'm:2026-12');
  await s.click('#time [data-tlgo="save"]', 'save after delete', 0, 2000);
  await s.close();
  await arsel(s, weeks[1]);
  await arsel(s, 'm:2026-12');
  await s.click('#time [data-tlgo="arestore"]', 'restore', 0, 4500);
  await s.click('#time [data-tlgo="view"][data-v="day"]', 'back to day');
  await out(s, 'folders', folders.join(','));
}
/* a value that is not on screen */
const out = (s, label, value) => s.T(`document.getElementById('tMsg').textContent=${JSON.stringify(label + ' ' + value)}`);

async function disk(s) {
  await tab(s, 'time');
  await s.T('window.__opened=[];tlDisk.dk={shell:{openPath:async p=>window.__opened.push(p)}};tlDisk.root="/tmp/x"');
  for (const st of ['reask', 'install', 'busy', 'error', 'ask', 'ready']) {
    await s.T(`tlDisk.state="${st}";tlDisk.err="made <up>";tlView="archive";renderTime()`);
    await s.snap('disk bar ' + st);
    await s.T('tlView="day";renderTime()');
    await s.snap('disk bar on day ' + st);
  }
  await s.T('tlView="archive";renderTime()');
  await s.click('#time [data-tlgo="diskopen"]');
  await s.click('#time [data-tlgo="diskroot"]');
  await s.close();
  await s.T('tlDisk.state="ask";renderTime()');
  await s.click('#time [data-tlgo="disk"]');
}

/* ---------- running timer ---------- */
const timer = extra => ({ startMs: at(22, 13, 10), pauses: [], title: '', taskId: '', entryId: 'run1', ...extra });
const TIMERS = {
  task: timer({ taskId: 'b', title: 'Grade practice quiz', blockKey: 't:b|' + local(22, 15) }),
  long: timer({ taskId: 'a', title: 'Prepare <sample> worksheet', blockKey: 't:a|' + local(22, 9), startMs: at(22, 10, 40) }),
  paused: timer({ taskId: 'g3', title: 'Plan the course › Handout', pausedAt: at(22, 13, 40),
    pauses: [{ from: at(22, 13, 20), to: at(22, 13, 25) }] }),
  event: timer({ eventKey: 'e:ev-2', cat: 'Tutoring', title: 'Sample lesson' }),
  none: timer({})
};
async function running(s) {
  await s.snap('overview');
  await tab(s, 'aufgaben');
  await tab(s, 'time');
  const keys = await s.page.$$eval('#time .tlIn [data-tlsel]', l => l.map(e => e.dataset.tlsel));
  for (const k of keys.filter((_, i) => i % 2 === 0)) await s.click(`#time .tlIn [data-tlsel="${k}"]`, 'select ' + k);
  await s.click('#time .tlA.run', 'running bar is not editable');
  await s.click('#time [data-tlgo="since"]', 'since');
}
const withTimer = t => () => ({ ...require('./golden.js').seed(), _timer: t });

/* ---------- month and week calendar, phone, narrow ---------- */
async function month(s) {
  await s.click('#calMode [data-mode="month"]', 'month', 0, 1000);
  for (const d of ['2026-12-22', '2026-12-23', '2026-12-30', '2026-12-06']) await s.click(`[data-day="${d}"]`);
  await s.click('#cats [data-cat="Uni"]', 'month Uni');
  await s.click('#cats [data-cat="all"]');
  await s.click('#wNext');
  await s.click('#wPrev');
  await s.click('[data-day="2026-12-22"]', 'pick again');
  await s.click('[data-openweek]', 'open week', 0, 1000);
}
async function phone(s) {
  await s.snap('overview');
  await tab(s, 'kalender');
  for (const m of ['week', 'agenda', 'month']) await s.click(`#calMode [data-mode="${m}"]`, 'phone ' + m, 0, 1000);
  await s.click('[data-day="2026-12-22"]');
  await s.click('#calMode [data-mode="week"]', 'week', 0, 1000);
  await s.click('#cal [data-pick="i"]', 'pick from pool');
  await s.click('#wNext');
  await tab(s, 'plan');
  for (const v of ['list', 'inbox', 'detail']) await s.click(`#plan [data-vwk="soon"][data-vwv="${v}"]`);
  await s.set('#q', 'course', 'input');
}
async function narrow(s) {
  await s.snap('overview');
  await tab(s, 'aufgaben');
  await tab(s, 'time');
  await s.click('#time [data-tlgo="view"][data-v="archive"]', 'archive', 0, 1500);
}
async function calTrouble(s) {
  await s.snap('calendar down');
  await s.click('#tabs [data-tab="aufgaben"]');
  await tab(s, 'time');
  await tab(s, 'plan');
  await s.T('calErr="Calendar <error>";calBusy=false;render()');
  await s.snap('error');
  await s.T('calErr="";calBusy=true;render()');
  await s.snap('busy');
}
async function empty(s) {
  await s.snap('overview');
  await tab(s, 'aufgaben');
  await tab(s, 'time');
  await s.click('#time [data-tlgo="view"][data-v="archive"]', 'archive', 0, 1500);
}

module.exports = {
  overview: { fn: overview },
  desk: { fn: desk },
  bulk: { fn: bulk },
  timeDay: { fn: timeDay },
  timeDays: { fn: timeDays },
  timeActions: { fn: timeActions },
  archive: { fn: archive },
  disk: { fn: disk },
  ...Object.fromEntries(Object.entries(TIMERS).map(([k, t]) => ['timer-' + k, { fn: running, docs: withTimer(t) }])),
  month: { fn: month },
  phone: { fn: phone, opts: { viewport: { width: 390, height: 800 } } },
  narrow: { fn: narrow, opts: { viewport: { width: 900, height: 800 } } },
  calTrouble: { fn: calTrouble, opts: { calendars: [] } },
  empty: { fn: empty, docs: () => ({}), opts: { events: { u: [], t: [], p: [] } } },
  ...require('./golden-forms.js'),
  ...require('./golden-ai.js')
};
