// The assistant: tools of the allowed areas only, proposals, adding with failures and new clashes, taking back.
// Claude is a function in the page that calls the tools. Run: node tests/ui/ws-ask.test.js [test name]
const assert = require('assert'), app = require('./harness.js');
const { spring, iso } = require('./life-seed.js');

const ev = (id, summary, d, h1, h2) => ({ id, summary, start: { dateTime: iso(d, h1) }, end: { dateTime: iso(d, h2) } });
const SAT = '2027-04-03', FRI = '2027-04-02';
/* reply(input, opts, tool) runs in the page; tool(name, input) → {ok} or {error} */
const open = (fn, { docs = {}, sample = true, ...extra } = {}) => app({ ...structuredClone(spring.docs), ...docs }, async ctx => {
  const { page, go, T } = ctx;
  await go(1000);
  await page.evaluate(has => {
    const use = window.claude.use;
    window.__asked = [];
    const sample = async (input, opts) => {
      const names = opts.tools.map(t => t.name);
      window.__asked.push({ input: structuredClone(input), names, cache: 'cache' in opts });
      const tool = async (name, x) => {
        const t = opts.tools.find(y => y.name === name);
        if (!t) return { error: 'no such tool' };
        try { return { ok: structuredClone(await t.execute(x)) }; } catch (e) { return { error: e.message }; }
      };
      return window.__reply(input, opts, tool);
    };
    window.claude.use = async k => k === 'sample' ? (has ? sample : null) : use(k);
  }, sample);
  await T('setTab("assistant")'); await go(1000);
  const h = { ...ctx,
    text: sel => page.locator(sel).first().innerText(),
    count: sel => page.locator(sel).count(),
    click: async (sel, ms = 3000) => { await page.locator(sel).first().click(); await go(ms); },
    /* code: the body of reply */
    ask: async (q, code, ms = 3000) => {
      await page.evaluate(c => { window.__reply = new Function('input', 'opts', 'tool', `return (async()=>{${c}})()`); window.__got = null; }, code);
      await page.fill('#waQ', q); await page.press('#waQ', 'Enter'); await go(ms);
      return page.evaluate(() => window.__got);
    },
    asked: () => page.evaluate(() => window.__asked),
    chat: async () => (await ctx.docs())._wa,
    written: async () => (await ctx.calls()).filter(c => /create|update|delete/.test(c[0])),
    all: () => page.evaluate(() => Object.values(window.__events).flat()),
    stored: () => page.evaluate(() => window.__log.map(x => x[1]).filter(id => id !== '_wa')) };
  h.states = async () => (await h.chat()).msgs.flatMap(m => m.actions || []).map(a => a.status);
  await page.evaluate(() => { window.__log.length = 0; });
  await fn(h);
}, { now: spring.now, events: structuredClone(spring.events), ...extra });
const propose = (actions, text = 'Here are some proposals.') =>
  `window.__got = await tool('propose', { actions: ${JSON.stringify(actions)} }); return { text: ${JSON.stringify(text)} };`;
const session = (d, h) => ({ type: 'session', goalId: 'gym', start: `${d}T${h}:00`, end: `${d}T${h + 1}:00` });
const dentist = { type: 'event', name: 'Dentist', cat: 'Privat', start: FRI + 'T10:00', end: FRI + 'T11:00', place: 'Main street', note: 'Bring the card' };

/* only the areas that are on; what each tool gives */
const areas = () => open(async h => {
  const { page, click, ask, text } = h;
  const all = `const r = {}; for (const [n, x] of [['calendar_get_days', { from: '${FRI}', to: '${SAT}' }], ['calendar_free_time', { from: '${FRI}', to: '${SAT}' }],
    ['tasks_list', {}], ['goals_get', {}], ['insights_get', {}], ['hours_logged', { from: '2027-03-22', to: '2027-03-28' }], ['food_get', {}]]) r[n] = await tool(n, x);
    window.__got = r; return { text: 'Done.' };`;
  let r = await ask('Everything?', all);
  assert.deepStrictEqual(r.calendar_get_days.ok.events.map(e => e.name), ['Sample lesson', 'Dinner with friends', 'Go to the gym']);
  assert.equal(r.calendar_get_days.ok.events[0].start, FRI + 'T16:00');
  assert.ok(r.calendar_free_time.ok.days[0].free.some(f => f.end === FRI + 'T15:45'), '15 min before an event');
  assert.match(r.calendar_free_time.ok.days[1].dayOff, /light/);
  assert.equal(r.tasks_list.ok.tasks.length, 3);
  assert.ok(r.goals_get.ok.goals.some(g => g.id === 'gym' && g.canPlan && g.planned.length === 2));
  assert.ok(!/savings|Save for a reserve|Eating out/.test(JSON.stringify(r)), 'money is off');
  assert.ok(r.hours_logged.ok.minutesByCategory.Uni > 0);
  assert.match(r.food_get.ok.kogsNutrition, /unknown/);
  assert.match(await text('.waUs'), /Used: Calendar 2\.4\.–3\.4\. \(read 10:00\), Tasks, Goals, Insights, Hours 22\.3\.–28\.3\., Food \(meal plan/);
  assert.equal((await h.asked())[0].cache, false);
  await click('[data-id="money"]'); await click('[data-id="tasks"]'); await click('[data-id="calendar"]');
  r = await ask('Again?', all);
  assert.match(JSON.stringify(r.goals_get), /Save for a reserve/);
  assert.equal(r.tasks_list.error, 'no such tool'); assert.equal(r.calendar_free_time.error, 'no such tool');
  const last = (await h.asked()).at(-1);
  assert.deepStrictEqual(last.names, ['goals_get', 'insights_get', 'hours_logged', 'food_get', 'propose']);
  assert.match(last.input.at(-1).content, /Switched off: Calendar, Tasks/);
  assert.ok(last.input.some(m => /left out/.test(m.content)), 'an answer from an area that is off now is not sent again');
  const p = await ask('Plan', propose([{ type: 'block', taskId: 'a', start: FRI + 'T10:00', end: FRI + 'T11:00' }, { ...dentist, start: FRI + 'T16:00', end: FRI + 'T17:00' }]));
  assert.match(p.ok.results[0].error, /switched off/);
  assert.ok(p.ok.results[1].accepted && !/Sample lesson/.test(JSON.stringify(p)), 'a clash does not tell what the calendar holds');
  assert.match(await text('.waW'), /Overlaps “Sample lesson”/);
  assert.deepStrictEqual((await h.docs())._ws.scopes, { calendar: false, tasks: false, goals: true, hours: true, food: true, money: true });
  assert.equal((await h.written()).length, 0);
});

/* nothing before the click, a part of it, a failure in the middle, again, taking back */
const adding = () => open(async h => {
  const { page, click, ask, text, count } = h, before = await h.all(), docsBefore = await h.docs();
  const r = await ask('Plan something', propose([session(SAT, 14), dentist, { type: 'block', taskId: 'b', start: '2027-04-05T14:00', end: '2027-04-05T16:00' },
    { type: 'task', name: 'Buy a ticket', cat: 'Privat', due: '2027-04-06', start: '2027-04-05T17:00', end: '2027-04-05T17:30' },
    { type: 'buy', items: [{ n: 'Oats', q: 500, u: 'g' }] }, { ...dentist, cat: 'Work' }, { ...dentist, start: '2027-03-01T10:00' }, dentist, { type: 'delete', id: 'p1' }]));
  assert.deepStrictEqual(r.ok.results.map(x => x.accepted), [true, true, true, true, true, false, false, false, false]);
  assert.match(r.ok.results[5].error, /cat must be/); assert.match(r.ok.results[6].error, /past/); assert.match(r.ok.results[7].error, /already/);
  assert.equal(await count('.waR'), 5);
  assert.deepStrictEqual(await h.stored(), []); assert.equal((await h.written()).length, 0, 'nothing before the click');
  assert.equal(await h.T('wsOpenProposals()'), 5);
  await click('.waR:has-text("Dentist") input');
  assert.match(await text('[data-lf="waAdd"]'), /Add 4 selected/);
  await page.evaluate(() => { let n = 0; window.__calFail = t => t === 'create_event' && ++n === 2; });
  await click('[data-lf="waAdd"]', 6000);
  assert.deepStrictEqual(await h.states(), ['added', 'draft', 'failed', 'added', 'added']);
  assert.match(await text('.waR.failed'), /not reachable/);
  let all = await h.all();
  assert.equal(all.length, before.length + 2);
  assert.ok(!all.some(e => e.summary === 'Dentist'));
  let docs = await h.docs();
  const gym = all.find(e => e.summary === 'Go to the gym' && !before.some(b => b.id === e.id));
  assert.equal(docs['_lc_2027-04']['b_' + gym.id].g, 'gym'); assert.equal(gym.description, 'Scheduled from ToDo');
  const ticket = Object.entries(docs).find(([, d]) => d.title === 'Buy a ticket');
  assert.equal(ticket[1].plan.start, '2027-04-05T17:00');
  assert.deepStrictEqual(docs['_mw_2027-W13'].extra.map(x => x.n), ['Oats']);
  await page.evaluate(() => { window.__calFail = () => false; });
  await click('[data-lf="waAgain"]', 6000);
  assert.deepStrictEqual(await h.states(), ['added', 'draft', 'added', 'added', 'added']);
  assert.equal((await h.docs()).b.plan.start, '2027-04-05T14:00');
  all = await h.all(); assert.equal(all.length, before.length + 3);
  /* the other one, with place and note */
  await click('.waR:has-text("Dentist") input'); await click('[data-lf="waAdd"]', 6000);
  const made = (await h.written()).at(-1)[1];
  assert.equal(made.location, 'Main street'); assert.match(made.description, /Bring the card\s+Scheduled from ToDo/);
  assert.equal(await count('[data-lf="waAdd"]'), 0);
  await click('[data-lf="waBack"]', 8000);
  assert.deepStrictEqual(await h.states(), Array(5).fill('back'));
  assert.deepStrictEqual(await h.all(), before, 'exactly what was there before');
  docs = await h.docs();
  assert.ok(!docs[ticket[0]]); assert.ok(!docs.b.plan); assert.deepStrictEqual(docs['_mw_2027-W13'].extra, []);
  assert.ok(!docs['_lc_2027-04']['b_' + gym.id]); assert.deepStrictEqual(docs.a, docsBefore.a);
});

/* the event exists but its answer never came: found again instead of made twice */
const lost = () => open(async h => {
  const { page, click, ask } = h, before = (await h.all()).length;
  await ask('Plan', propose([{ ...dentist, place: '', note: '' }, session(SAT, 14)]));
  await page.evaluate(() => {
    /* Google has the events, but their ids cannot be stored */
    window.__dbFail = (op, id) => id === '_wa' && window.__log.filter(x => x[1] === '_wa').length >= 2 && !window.__heal;
  });
  await click('[data-lf="waAdd"]', 6000);
  assert.deepStrictEqual(await h.states(), ['saving', 'saving'], 'stored before writing');
  assert.equal((await h.all()).length, before + 2);
  await page.evaluate(() => { window.__heal = true; });
  await h.go(130000); await h.T('wsDraw()'); await h.go(500);
  assert.equal(await h.count('.waR.failed'), 2);
  const creates = async () => (await h.calls('create_event')).length, n = await creates();
  await click('[data-lf="waAgain"]', 6000);
  assert.equal(await creates(), n); assert.equal((await h.all()).length, before + 2);
  assert.deepStrictEqual(await h.states(), ['added', 'added']);
});

/* what changed since the proposal asks again; moving a block and back */
const changed = () => open(async h => {
  const { page, click, ask, text } = h;
  await ask('Plan', propose([dentist, { type: 'block', taskId: 'a', start: FRI + 'T12:00', end: FRI + 'T13:00' }, { type: 'block', taskId: 'c', start: SAT + 'T12:00', end: SAT + 'T13:00' }]));
  await page.evaluate(e => { window.__events.p.push(e); const a = window.__docs.get('a'); window.__docs.set('a', { ...a, title: 'Prepare another worksheet' });
    window.__docs.set('c', { ...window.__docs.get('c'), done: true }); window.__emit(); }, ev('new1', 'Phone call', FRI, 10, 11));
  await page.evaluate(() => document.activeElement.blur()); await h.go(500);
  assert.match(await text('.waR:has-text("Water")'), /done or deleted/);
  await click('[data-lf="waAdd"]', 5000);
  assert.equal((await h.written()).length, 0);
  assert.deepStrictEqual(await h.states(), ['changed', 'changed', 'draft']);
  assert.match(await text('.waR'), /Changed since the proposal\. It now overlaps “Phone call” \(10:00–11:00\)/);
  assert.match(await text('.waR:has-text("another worksheet")'), /task was changed/);
  await click('[data-lf="waAdd"]', 5000);
  assert.deepStrictEqual(await h.states(), ['added', 'added', 'draft']);
  /* a second answer moves the block; taking that back moves it to where it was */
  const first = (await h.docs()).a.plan;
  await ask('Later', propose([{ type: 'block', taskId: 'a', start: FRI + 'T13:00', end: FRI + 'T14:00' }]));
  await click('[data-lf="waAdd"]', 5000);
  assert.deepStrictEqual((await h.docs()).a.plan, { ...first, start: FRI + 'T13:00', end: FRI + 'T14:00' });
  await click('[data-lf="waBack"]', 5000);
  assert.deepStrictEqual((await h.docs()).a.plan, first);
  /* another time by hand, checked against the calendar */
  await ask('Again', propose([{ ...dentist, name: 'Check-up', start: SAT + 'T15:00', end: SAT + 'T16:00' }]));
  await click('.waR:has-text("Check-up") [data-lf="waEdit"]');
  await page.fill('#waTs', '1030'); await page.press('#waTs', 'Tab'); await h.go(500);
  await click('[data-lf="waEditSave"]');
  assert.match(await text('.waR:has-text("Check-up")'), /10:30–11:30[\s\S]*Overlaps “Go to the gym”/);
  await click('[data-lf="waDismiss"]');
  assert.equal(await h.count('.waR:has-text("Check-up")'), 0);
  await page.click('#tUndo'); await h.go(1000);
  assert.equal(await h.count('.waR:has-text("Check-up")'), 1);
});

/* stopping, refusals, an unreadable calendar */
const trouble = () => open(async h => {
  const { page, click, ask, text } = h;
  await ask('Long one', `opts.onText({ text: 'First part' }); opts.signal.addEventListener('abort', () => { window.__aborted = true; });
    window.__late = () => tool('propose', { actions: [${JSON.stringify(dentist)}] }); await new Promise(() => {});`);
  assert.match(await text('#waLive'), /First part/);
  await click('[data-lf="waStop"]');
  assert.equal(await page.evaluate(() => window.__aborted), true);
  assert.match(await text('.waA'), /First part\s+Stopped\./);
  assert.match((await page.evaluate(() => window.__late())).error, /stopped/);
  assert.equal(await h.count('.waR'), 0);
  await page.fill('#waQ', '');
  await ask('Not allowed?', `throw { code: 'not_granted' };`);
  assert.match(await text('.waNo'), /not allowed to answer/); assert.equal(await page.inputValue('#waQ'), 'Not allowed?');
  await ask('Too fast?', `throw { code: 'rate_limited' };`);
  assert.match(await text('.waNo'), /few minutes/); assert.equal(await page.inputValue('#waQ'), 'Too fast?');
  assert.equal((await h.chat()).msgs.length, 2, 'a question without an answer is not kept');
  await page.evaluate(() => { window.__calFail = t => t === 'list_events'; });
  const r = await ask('Free?', `window.__got = await tool('calendar_free_time', { from: '${FRI}', to: '${SAT}' }); return { text: 'I do not know.' };`);
  assert.equal(r.ok.unreadable, true); assert.ok(!r.ok.days && !r.ok.events);
  assert.match(await page.locator('.waUs').last().innerText(), /could not be read/);
  await ask('Plan', propose([dentist]));
  assert.match(await text('.waR'), /overlaps are unknown/);
  await click('[data-lf="waAdd"]', 5000);
  assert.match(await text('.waR'), /nothing was written/); assert.equal((await h.written()).length, 0);
  assert.deepStrictEqual(await h.states(), ['draft']);
});

/* foreign text stays text; the conversation is there after a reload; a new one */
const kept = () => open(async h => {
  const { page, go, click, ask, text } = h, evil = '<img src=x onerror="window.__evil=1">';
  await ask(evil, propose([{ ...dentist, name: evil, note: evil }], evil + ' **bold**'));
  assert.equal(await h.count('#ws img'), 0); assert.equal(await page.evaluate(() => window.__evil), undefined);
  assert.match(await text('.waA'), /<img src=x/); assert.equal(await text('.waA b'), 'bold');
  await page.reload(); await go(1500); await h.T('setTab("assistant")'); await go(1500);
  assert.match(await text('.waA'), /<img src=x/); assert.equal(await h.count('.waR'), 1); assert.equal(await h.count('#ws img'), 0);
  /* another window was faster: its "added" is not overwritten */
  await page.evaluate(() => { const d = structuredClone(window.__docs.get('_wa')); d.msgs[1].actions[0].status = 'added'; window.__docs.set('_wa', d); });
  await click('[data-lf="waAdd"]', 4000);
  assert.deepStrictEqual(await h.states(), ['added']); assert.equal((await h.written()).length, 0);
  await page.evaluate(() => { const d = structuredClone(window.__docs.get('_wa')); d.msgs[1].actions[0].status = 'draft'; window.__docs.set('_wa', d); window.__emit(); }); await go(500);
  await page.fill('#waQ', 'half typed'); await click('[data-lf="waNew"]');
  assert.match(await text('#lfAskDlg'), /1 proposal not added/);
  await page.click('[data-lf="askYes"]'); await page.waitForTimeout(200); await go(1000);
  assert.equal(await h.chat(), undefined); assert.equal(await h.count('.waQs'), 4);
  assert.equal(await page.inputValue('#waQ'), 'half typed');
}, { persist: true });

/* without Claude: said plainly, the shortcuts work; Today hands its question over */
const without = () => open(async h => {
  const { page, text, click } = h;
  await page.click('.waQs'); await h.go(500);
  assert.match(await text('.waNo'), /only works while this page is open in Claude/);
  assert.equal(await page.inputValue('#waQ'), 'What should I do today?');
  await click('.waNo [data-to="today"]');
  await page.fill('#wsQuickQ', 'From today'); await page.press('#wsQuickQ', 'Enter'); await h.go(1000);
  assert.match(await text('.waNo'), /open in Claude/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'no page scroll');
}, { sample: false });

/* food from the copy of KogsNutrition: its age and what is past its date are said */
const food = () => open(async h => {
  assert.match(await h.text('.waSt'), /What can I cook with what is at home/);
  const { ok } = await h.ask('Cook?', `window.__got = await tool('food_get', {}); return { text: 'Rice.' };`);
  assert.equal(ok.kogsNutrition.daysOld, 3); assert.deepStrictEqual(ok.kogsNutrition.stock.map(x => x.name), ['Milk', 'Rice']);
  assert.match(ok.kogsNutrition.stock[0].over, /do not use/); assert.equal(ok.kogsNutrition.portions[0].name, 'Chili');
  assert.match(await h.text('.waUs'), /Food \(copy of 29\.3\.\)/);
}, { docs: { _wn: { v: 1, at: Date.parse(iso('2027-03-29', 12)), readAt: Date.parse(iso('2027-03-30', 12)), recipes: 0, logged: null,
  shop: [{ name: 'Apples', q: 6, u: 'pc', aisle: 'produce', checked: false }],
  stock: [{ name: 'Milk', q: 1, u: 'pc', loc: 'fridge', kind: 'food', date: { kind: 'use_by', d: '2027-03-31' } },
    { name: 'Rice', q: 800, u: 'g', loc: 'pantry', kind: 'food', date: null }, { name: 'Chili', q: 3, u: 'portion', loc: 'freezer', kind: 'batch', date: null }] } } });

const tests = { food, areas, adding, lost, changed, trouble, kept, without };
(async () => {
  for (const [name, run] of Object.entries(tests)) {
    if (process.argv[2] && process.argv[2] !== name) continue;
    await run();
    console.log('ok ' + name);
  }
})().catch(app.die);
