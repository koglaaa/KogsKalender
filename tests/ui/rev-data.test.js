// Independent review, data and security: nothing foreign runs, nothing is overwritten, lost or given away.
// Run: node tests/ui/rev-data.test.js [test name]
const assert = require('assert'), app = require('./harness.js');
const { seed, events, at, iso, task } = require('./seed.js'), { spring } = require('./life-seed.js');

const tests = {};
const winter = (fn, { docs = {}, ...extra } = {}) => app({ ...structuredClone(seed), ...docs }, fn, { events: structuredClone(events), ...extra });
const inSpring = (fn, { docs = {}, ...extra } = {}) =>
  app({ ...structuredClone(spring.docs), ...docs }, fn, { now: spring.now, events: structuredClone(spring.events), ...extra });
const toast = page => page.locator('#tMsg').innerText();
/* another device changes a document: this window hears of it (now) or not yet */
const elsewhere = (page, id, fields, now = true) => page.evaluate(([i, f, n]) => {
  window.__docs.set(i, { ...window.__docs.get(i), ...f });
  if (n) window.__emit();
}, [id, fields, now]);
/* calendar calls of this tool wait until free() is called */
const hold = (page, tool) => page.evaluate(t => {
  window.__gate = new Promise(r => { window.__free = r; });
  window.T(`{const real=mcp.callTool;mcp.callTool=async(s,t,a,o)=>{if(t===${JSON.stringify(t)})await window.__gate;return real(s,t,a,o)}}`);
}, tool);
const free = page => page.evaluate(() => window.__free());

/* D01: the description of an invitation comes from outside and must stay text */
tests.html = () => winter(async ({ page, T, go }) => {
  await go(500);
  await page.evaluate(() => {
    window.T(`evs.Uni.find(e=>e.id==='ev-1').description='Room 4<br>second <img src="nothing:" onerror="window.__ran=1"><b>line</b>'`);
  });
  await T('openEvDetails("Uni","ev-1")');
  assert.equal(await page.locator('.ddn').innerText(), 'Room 4\nsecond line');
  await T('$("ddlg").close();openEvEdit("Uni","ev-1")');
  assert.equal(await page.inputValue('#eNote'), 'Room 4\nsecond line');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await page.evaluate(() => window.__ran), undefined, 'code from an event was run');
});

/* D02: a form that was open while another device changed the task stores only what was typed here */
tests.form = () => winter(async ({ page, T, go, docs, calls }) => {
  await go(500);
  await elsewhere(page, 'b', { plan: { ...seed.b.plan, calId: 'u' } }); await go(200);
  await T('openForm("b")'); await go(100);
  await elsewhere(page, 'b', { note: 'Room 12', due: '2026-12-24', subs: [{ t: 'Read', d: true }],
    plan: { ...seed.b.plan, calId: 'u', start: '2026-12-22T18:00', end: '2026-12-22T19:00' } });
  await page.evaluate(() => { const e = window.__events.u.find(x => x.id === 'ev-b'); e.start.dateTime = '2026-12-22T18:00:00+01:00'; e.end.dateTime = '2026-12-22T19:00:00+01:00'; });
  await go(100);
  await page.fill('#fTitle', 'Grade the quiz'); await page.click('#fSave'); await go(800);
  let b = (await docs()).b;
  assert.equal(b.title, 'Grade the quiz');
  assert.equal(b.note, 'Room 12'); assert.equal(b.due, '2026-12-24');
  assert.deepEqual(b.subs, [{ t: 'Read', d: true }]);
  assert.equal(b.plan.start, '2026-12-22T18:00', 'the block stays where it was moved');
  assert.equal((await calls('update_event')).at(-1)[1].startTime, '2026-12-22T18:00:00');
  /* what was typed counts, also when it was changed elsewhere, and a block added elsewhere stays linked */
  await T('openForm("a")'); await go(100);
  await elsewhere(page, 'a', { note: 'theirs', plan: { eventId: 'ev-2', calId: 't', start: '2026-12-22T17:00', end: '2026-12-22T18:00' } }); await go(100);
  await page.fill('#fNote', 'mine'); await page.click('#fSave'); await go(500);
  b = (await docs()).a;
  assert.equal(b.note, 'mine'); assert.equal(b.plan?.eventId, 'ev-2');
});

/* D03: while Google is slow, a change made on another device is not written over */
tests.slow = () => winter(async ({ page, T, go, docs }) => {
  await go(500);
  await elsewhere(page, 'b', { plan: { ...seed.b.plan, calId: 'u' } }); await go(200);
  await hold(page, 'get_event');
  await page.evaluate(() => { window.__events.u.find(e => e.id === 'ev-b').description = 'Scheduled from ToDo'; });
  await T('toggle("b")'); await go(200);
  assert.equal((await docs()).b.done, true);
  await elsewhere(page, 'b', { note: 'Points in the list', title: 'Grade quiz 3' }); await go(100);
  await free(page); await go(800);
  let b = (await docs()).b;
  assert.ok(!b.plan && b.lastPlan, 'the block was released');
  assert.equal(b.note, 'Points in the list'); assert.equal(b.title, 'Grade quiz 3');
  /* scheduling, and its Undo */
  await hold(page, 'create_event');
  await T('plBook(items.get("a"),new Date(2026,11,23,14),new Date(2026,11,23,15)).then(b=>{window.__booked=b})'); await go(200);
  await elsewhere(page, 'a', { note: 'new note' }); await go(100);
  await free(page); await go(500);
  b = (await docs()).a;
  assert.ok(b.plan?.eventId); assert.equal(b.note, 'new note');
  await elsewhere(page, 'a', { effort: 45 }); await go(100);
  await T('plUndo(window.__booked,[])'); await go(500);
  b = (await docs()).a;
  assert.ok(!b.plan); assert.equal(b.note, 'new note'); assert.equal(b.effort, 45);
});

/* D05: an Undo that could not be stored says so and stays there to be tried again */
tests.undo = () => winter(async ({ page, T, go, docs }) => {
  await go(500);
  const undo = async () => { await page.click('#tUndo'); await go(300); };
  /* a task made from a calendar event */
  await T('openEvDetails("Uni","ev-1")'); await go(100);
  const before = Object.keys(await docs()).length;
  await page.click('#dTask'); await go(300);
  assert.equal(Object.keys(await docs()).length, before + 1);
  await page.evaluate(() => { window.__dbFail = () => true; });
  await undo();
  assert.equal(await toast(page), 'Undo failed. Please try again.');
  await page.evaluate(() => { window.__dbFail = () => false; });
  await undo();
  assert.equal(Object.keys(await docs()).length, before, 'the second Undo works');
});

/* D06: one document with fields of the wrong kind does not stop the app, and it is not rewritten by reading it */
tests.bad = () => inSpring(async ({ page, T, go, docs }) => {
  const task = { title: 'Odd', cat: 'Uni', due: '', effort: 60, subs: [], done: false, created: 1 };
  const odd = {
    o1: { ...task, due: 20270402, note: 5 }, o2: { ...task, subs: ['Read', null, { t: 'Write', d: true }] }, o3: { ...task, subs: { a: 1 } },
    o4: { ...task, plan: {} }, o5: { ...task, plan: { eventId: 'e', calId: 'u', start: null, end: null } }, o6: { ...task, plan: 'x' },
    o7: { ...task, done: true, lastPlan: { start: 1, end: 2 } },
    _tl_o: { startMs: Date.parse('2027-04-01T06:00:00Z'), endMs: Date.parse('2027-04-01T07:00:00Z'), title: 5, pauses: [null] },
    _timer: { startMs: Date.parse('2027-04-01T07:30:00Z'), title: null, pauses: {} },
    '_dp_2027-04-01': { moves: { x: null }, extras: [null, {}] }, '_ar_w_2027-W10': { entries: [null], blocks: [null] },
    _life_2028: { year: 2028, modes: [null] }, _lg_o: { name: 'Odd goal', kind: 'steps', steps: [null] },
    '_lc_2027-05': { c_x: { g: 'gym' }, c_y: { g: 'gym', d: 20270501 }, b_z: 'x' },
    _ws: { order: null, cards: null }, _wn: { at: 1, stock: [null] }, _wa: { msgs: [null] },
  };
  await page.evaluate(o => { for (const id in o) window.__docs.set(id, o[id]); window.__emit(); }, odd);
  await go(1000);                                   // throws when a page could not be drawn
  for (const view of ['setTab("today")', 'setTab("plan")', 'setTab("kalender")', 'setTab("aufgaben")', 'st.view="all";render()',
    'setTab("time")', 'tlView="archive";render()', 'setTab("life");lfGo("dash")', 'lfGo("goals")', 'lfGo("insights")', 'lfGo("week")', 'setTab("assistant")',
    ...['o1', 'o2', 'o3', 'o4', 'o5', 'o6'].map(id => `openForm("${id}");$("dlg").close()`)]) {
    await T(view); await go(200);
  }
  assert.deepEqual(await T('items.get("o2").subs'), [{ t: 'Read', d: false }, { t: 'Write', d: true }]);
  const now = await docs();
  for (const id of ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', '_tl_o', '_lg_o']) assert.deepEqual(now[id], odd[id], id + ' was rewritten');
});

/* D07: with "Show amounts" off no amount of money is in the page: not in text, a tip or a label */
tests.money = () => inSpring(async ({ page, T, go }) => {
  await T('wsSave({money:false})'); await go(300);
  await T('setTab("ledger")'); await go(500);
  const html = () => page.evaluate(() => [...document.querySelectorAll('section[id^=wl]')].map(e => e.outerHTML).join(''));
  const amounts = async () => (await html()).match(/(?<!\+)€\d[\d.,]*/g);
  assert.equal(await amounts(), null);
  await T('wsSave({money:true})'); await go(300);
  assert.ok((await amounts()).length > 3, 'they are there when switched on');
  /* the card that leads Today, for a goal in € outside Finance */
  await elsewhere(page, '_lg_savings', { area: 'travel' });
  await T('wsSave({money:false})'); await go(300);
  await T('{const l=lfNiNow(true).list;l.unshift(...l.splice(l.findIndex(i=>i.goalId==="savings"),1))}');
  assert.match(await T('lfNiCard(wsDecisions()[0])'), /€\d/);
  assert.match(await T('wsLeadHtml(new Date())'), /••••/); assert.doesNotMatch(await T('wsLeadHtml(new Date())'), /€\d/);
});

/* D08: the assistant sees an insight only when every area it tells about is on, also when one is switched off meanwhile */
tests.guide = () => inSpring(async ({ page, T, go, docs }) => {
  await elsewhere(page, '_lg_trip2', { name: 'Trip money', area: 'travel', kind: 'total', unit: '€', start: 0, target: 4000, prio: 1,
    from: '2027-01-01', to: '2027-12-31', created: 1, source: { type: 'manual' } }); await go(300);
  const all = { calendar: true, tasks: true, goals: true, hours: true, food: true, money: true };
  const read = (off, tool) => page.evaluate(c => window.T(c), `(async()=>{
    const list=[["opportunity","gym","fitness"],["warning","trip2","travel"],["warning","savings","finance"],["warning","run","fitness"],["capacity",,"plan"],["recovery",,"plan"],["meal",,"food"],["shop",,"food"]];
    lfNiNow(true).list=list.map(([type,goalId,area],i)=>({type,goalId,area,key:"k"+i,title:type+(goalId?":"+goalId:""),text:"",score:1}));
    const run=waRun={id:"r",scopes:{...${JSON.stringify(all)},...${JSON.stringify(off)}},used:[],actions:[],drop:[]};
    try{const out=await waTools(run).find(t=>t.name==="${tool}").execute({});return {out,used:run.used.map(u=>u.a)}}
    catch(e){return {error:e.message}}finally{waRun=null}})()`);
  await T(`wsSave({scopes:${JSON.stringify(all)}})`); await go(300);
  const titles = async off => (await read(off, 'insights_get')).out.insights.map(i => i.title);
  assert.equal((await titles({})).length, 8);
  assert.deepEqual(await titles({ calendar: false }), ['warning:trip2', 'warning:savings', 'warning:run', 'meal', 'shop']);
  assert.deepEqual(await titles({ food: false, hours: false }), ['opportunity:gym', 'warning:trip2', 'warning:savings', 'warning:run', 'capacity']);
  assert.ok(!(await titles({ money: false })).some(t => /trip2|savings/.test(t)));
  const goals = (await read({ money: false }, 'goals_get')).out.goals.map(g => g.id);
  assert.ok(goals.includes('gym') && !goals.includes('trip2') && !goals.includes('savings'));
  assert.deepEqual((await read({}, 'insights_get')).used.sort(), ['calendar', 'food', 'goals', 'hours', 'money']);
  /* switched off in another window while the answer is being written */
  await elsewhere(page, '_ws', { scopes: { ...all, tasks: false } }); await go(300);
  const late = await read({}, 'tasks_list');
  assert.match(late.error, /switched this area off/); assert.equal(late.out, undefined);
});

/* D09: saving one setting leaves alone what another device has just changed in the others */
tests.settings = () => inSpring(async ({ page, T, go, docs }) => {
  await T('wsSave({scopes:{tasks:true}})'); await go(300);
  await elsewhere(page, '_ws', { scopes: { tasks: false }, foodSheet: 'abc' }, false);   // this window does not know yet
  await T('wsSave({money:true})'); await go(300);
  const ws = (await docs())._ws;
  assert.deepEqual(ws.scopes, { tasks: false }, 'the assistant may read tasks again');
  assert.equal(ws.foodSheet, 'abc'); assert.equal(ws.money, true);
});

/* D10: on the days the clock changes, the planner puts a block where the scale says */
tests.dst = async () => {
  for (const [now, day] of [['2027-03-26T09:00:00Z', '2027-03-28'], ['2027-10-29T08:00:00Z', '2027-10-31']])
    await app({ a: { title: 'Read', cat: 'Uni', due: '', effort: 60, subs: [], done: false, created: 1 } }, async ({ T, go }) => {
      await go(300); await T('openPlan("a")'); await go(500);
      const [ms, left, scale] = await T(`[plTime('${day}',600),plPct(parse('${day}'),+parseDT('${day}T10:00')),plScale()]`);
      assert.equal(await T(`hmMs(${ms})`), '10:00', day);
      assert.ok(Math.abs(left - (10 - scale[0]) / (scale[1] - scale[0]) * 100) < 0.01, day + ': 10:00 is drawn at ' + left);
    }, { now });
};

/* D11: a double click on "Save" logs the time once */
tests.twice = () => winter(async ({ page, T, go, docs }) => {
  await go(500);
  const logs = async () => Object.keys(await docs()).filter(k => k.startsWith('_tl_')).length, before = await logs();
  await T('openLog("a",null,{start:"2026-12-22T08:00",minutes:30})'); await go(200);
  await page.locator('#lf button[type=submit]').last().dblclick(); await go(500);
  assert.equal(await logs(), before + 1);
  await T('openLog("a",null,{start:"2026-12-21T08:00",minutes:30})'); await go(200);
  await page.locator('#lf button[type=submit]').last().click(); await go(500);
  assert.equal(await logs(), before + 2, 'the next one is stored again');
});

(async () => {
  const only = process.argv[2];
  for (const [name, fn] of Object.entries(tests)) {
    if (only && name !== only) continue;
    await fn();
    console.log('ok ' + name);
  }
})().catch(app.die);
