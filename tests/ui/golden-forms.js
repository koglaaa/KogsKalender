// The dialogs of the golden check: task form, log dialog, event form, timer start and the clicks on the Overview.
const { at } = require('./seed.js');

const openDialogs = async (s, label, code, wait = 600) => {
  await s.T(code);
  await s.go(wait);
  await s.snap(label);
};
async function taskForm(s) {
  for (const id of ['', 'a', 'd', 'g', 'g2', 'f', 'i', 'c', 'gone']) {
    await openDialogs(s, 'form ' + (id || 'new'), `openForm(${JSON.stringify(id || null)})`);
    await s.close();
  }
  await openDialogs(s, 'form with another effort', `items.get('c').effort=25;openForm('c')`);
  await s.close();
  await openDialogs(s, 'form again', `openForm('a')`);
  await s.set('#fTitle', 'Renamed task', 'input');
  await s.click('#fSave', 'save', 0, 2500);
  await openDialogs(s, 'new with block', `openForm(null)`);
  await s.set('#fTitle', 'Fresh', 'input');
  await s.T(`fBlockFields().set({date:'2026-12-23',s:600,d:60});$('fBlock').checked=true;setKind('both')`);
  await s.click('#fSave', 'save new', 0, 2500);
}
async function logDialog(s) {
  const opens = [`openLog(null,null,{})`, `openLog('a',null,{})`, `openLog('g2',null,{})`, `openLog('',null,
    {start:'2026-12-22T12:30',minutes:45,course:'C',activity:'Admin'})`, `openLog('d',null,{start:'2026-12-22T08:00'})`,
    `openLog('a','1')`, `openLog('b','2b')`, `openLog('','ev')`, `openLog('e','4')`, `openLog('a','gone')`];
  for (const code of opens) {
    await openDialogs(s, code, code);
    await s.close();
  }
  const submit = async label => s.click('#lSave', label, 0, 1500);
  await openDialogs(s, 'log new', `openLog(null,null,{})`);
  await submit('nothing entered');
  await openDialogs(s, 'times', `logFields().set({date:'2026-12-22',s:570,d:30})`);
  await submit('overlap warning');
  await submit('keep both');
  await s.click('#tUndo', 'undo', 0, 1500);
  await openDialogs(s, 'log part', `openLog('g2',null,{start:'2026-12-20T09:00',minutes:30})`);
  await s.click('#lMore', 'save and next', 0, 1500);
  await s.set('#lNote', 'second', 'input');
  await submit('second one');
  await openDialogs(s, 'log event', `tlEvFind('e:ev-1');openLog('e:ev-1',null,{start:'2026-12-20T11:00',minutes:30})`);
  await submit('save event time');
  await openDialogs(s, 'log general', `openLog('',null,{start:'2026-12-20T13:00',minutes:30})`);
  await s.set('#lCourse', 'Some course', 'input');
  await submit('save general');
  await openDialogs(s, 'edit', `openLog('a','1')`);
  await s.set('#lNote', 'changed', 'input');
  await submit('save edit');
  await s.click('#tUndo', 'undo edit', 0, 1500);
  await openDialogs(s, 'move entry', `openLog('a','5')`);
  await s.set('#lTaskSel', 'b');
  await submit('save moved');
  await openDialogs(s, 'failing', `window.__dbFail=()=>true;openLog('a','1')`);
  await submit('save fails');
}
async function eventForm(s) {
  const open = (cat, id) => openDialogs(s, 'event ' + id, `openEvEdit('${cat}','${id}')`);
  for (const [cat, id] of [['Uni', 'ev-1'], ['Uni', 'ev-b'], ['Uni', 'ev-all'], ['Privat', 'ev-mt']]) {
    await open(cat, id);
    await s.close();
  }
  const save = label => s.click('#eSave', label, 0, 2500);
  await open('Uni', 'ev-1');
  await save('nothing changed');
  await open('Uni', 'ev-1');
  await s.set('#eTitle', ' ', 'input');
  await save('no title');
  await s.set('#eTitle', 'New name', 'input');
  await s.set('#eLoc', 'New place', 'input');
  await s.set('#eNote', 'New note', 'input');
  await save('renamed');
  await open('Uni', 'ev-b');
  await s.T(`evTimes.set({date:'2026-12-23',s:600,e:660});evTouched=true`);
  await save('moved');
  await s.close();
  await open('Uni', 'ev-all');
  await s.T(`evTimes.set({date:'2026-12-28'})`);
  await save('all day moved');
  await open('Uni', 'ev-1');
  await s.T(`window.__calFail=()=>true`);
  await s.set('#eTitle', 'Fails', 'input');
  await save('failing');
}
async function starting(s) {
  const run = (label, code) => openDialogs(s, label, code, 1500);
  await run('start task', `tlStart('b','t:b|2026-12-22T15:00')`);
  await run('start late block', `tlStart('a','t:a|2026-12-22T09:00')`);
  await run('start event', `tlStart('','e:ev-2')`);
  await run('start quiet', `tlStart('g2','',true)`);
  await run('start since', `tlStart('c','',false,${at(22, 13)})`);
  await run('start general', `tlStart('','')`);
  await run('start fails', `window.__dbFail=(op,id)=>id==='_timer';tlStart('a','')`);
}
async function planClicks(s) {
  const click = async (sel, keys, label) => {
    await s.page.locator(sel).first().dispatchEvent('click', keys);
    await s.go(500);
    await s.snap(label);
  };
  await click('#plan .oside li.part[data-pkey]', { ctrlKey: true }, 'pick a part');
  await click('#plan .oside li.part[data-pkey] >> nth=1', { ctrlKey: true }, 'pick a second');
  await click('#plan .oside li.part[data-pkey] >> nth=1', { shiftKey: true }, 'unpick');
  await click('#plan .oside li.part[data-part="g2"]', {}, 'select part');
  await click('#plan .oside li.part[data-part="g2"]', {}, 'unselect part');
  await click('#plan .oside li.item[data-id="o"] .t', {}, 'select row');
  await click('#plan .oside li.item[data-id="o"] .t', {}, 'unselect row');
  await click('#plan .oside li.item[data-id="h"] .t', {}, 'row in another week');
  await click('#wNow', {}, 'back');
  await click('#plan .oside li.item[data-id="j"] .t', {}, 'row without block');
  await click('#plan a.pev[data-evtask="a"]', {}, 'block of a task');
  await click('#plan a.pev[data-e1="ev-1"]', {}, 'plain event');
  await click('#plan .oside li.item[data-id="o"] [data-open] >> nth=0', {}, 'open');
}
module.exports = {
  taskForm: { fn: taskForm }, logDialog: { fn: logDialog }, eventForm: { fn: eventForm },
  starting: { fn: starting }, planClicks: { fn: planClicks }
};
