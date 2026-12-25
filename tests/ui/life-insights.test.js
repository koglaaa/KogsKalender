// Life insights: every action, outdated cards, snooze and dismiss, patterns, and notifications (limit, quiet hours,
// privacy, two windows, permission states with a mock of the installed app).
const assert = require('assert'), app = require('./harness.js');
const { spring, december, goals, at, add } = require('./life-seed.js');

const open = (seed, fn, extra = {}) => app(seed.docs || {}, async ctx => {
  const { page, go, T, docs } = ctx;
  await go(1500);
  await fn({ ...ctx,
    /* hours at once: every timer that is due runs one time; then a bit more than a minute step by step */
    jump: async (ms, then = 65000) => { await page.clock.fastForward(ms - then); await go(then); },
    text: sel => page.locator(sel).innerText(),
    toast: () => page.locator('#tMsg').innerText(),
    click: async sel => { await page.locator(sel).first().click(); if (/askYes/.test(sel)) await page.waitForTimeout(300); await go(700); },
    undo: async () => { await page.click('#tUndo'); await go(700); },
    view: async id => { await T(`lfGo("${id}")`); await go(700); },
    keys: () => T('lfNiNow(true).list.map(i => i.key)'),
    find: part => T(`lfNiNow(true).all.find(i => i.key.includes("${part}")) || null`),
    set: async (id, v) => { await page.evaluate(([k, x]) => { window.__docs.set(k, x); window.__emit(); }, [id, v]); await go(700); },
    goal: async id => (await docs())['_lg_' + id],
    /* runs app code that returns a promise; the clock moves while it runs */
    run: async (code, ms = 2500) => {
      await page.evaluate(c => { window.__r = 'open'; Promise.resolve(window.T(c)).then(r => { window.__r = r ?? null; }); }, code);
      await go(ms);
      return page.evaluate(() => window.__r);
    } });
}, { now: seed.now, events: seed.events, hash: '#life', ...extra });
const row = part => `#ivBox [data-key*="${part}"]`;

/* ---------- context and speed ---------- */
const context = () => open(spring, async ({ T, page, go, docs }) => {
  const free = await T('lfCtx().free');
  assert.ok(free.length > 5 && free.every(f => f.e > f.s && f.s >= at('2027-04-01', 10)));
  const hit = (a, b) => free.some(f => f.s < b && f.e > a);
  assert.ok(!hit(at('2027-04-01', 10), at('2027-04-01', 13)), 'the appointment of today is not free');
  assert.ok(!hit(at('2027-04-01', 17, 30), at('2027-04-01', 18, 30)), 'the planned session is not free');
  const week = await T('lfCtx().week');
  assert.ok(week.plannedH > 0 && week.capacityH > 0 && week.daysWithWork > 0, JSON.stringify(week));
  assert.equal(await T('lfNiNow() === lfNiNow()'), true, 'kept');
  await T('window.__k = lfNiNow()'); await go(5 * 6e4 + 1000);
  assert.equal(await T('lfNiNow() === window.__k'), false, 'worked out again after five minutes');
  // the seed of three months has to stay far away from anything that can be felt
  const t = process.hrtime.bigint();
  await T('for (let i = 0; i < 20; i++) { lf.cache.clear(); lfNiNow(true); }');
  const ms = Number(process.hrtime.bigint() - t) / 1e6 / 20;
  // the shared machines of GitHub are several times slower than a laptop
  assert.ok(ms < (process.env.CI ? 250 : 50), `took ${ms.toFixed(1)} ms`);
  assert.equal(Object.keys(await docs()).includes('_ls'), false, 'looking writes nothing');
});
const noCalendar = () => open(spring, async ({ T, page, go, view }) => {
  await T('calErr = new Error("offline"); lfNiNow(true)');
  assert.equal(await T('lfCtx().free'), null, 'unknown is not free');
  assert.equal(await T('lfNiNow().list.some(i => i.action?.kind === "schedule")'), false);
  await view('insights');
  assert.match(await page.locator('#ivBrf').innerText(), /Not available right now/);
});
/* an appointment that goes away while the page is open leaves an offer for its time, until the page is closed */
const freed = () => open(spring, async ({ page, go, find }) => {
  assert.equal(await find('freed'), null);
  await page.evaluate(() => { window.__events.p = window.__events.p.filter(e => e.id !== 'p1'); window.__fire(); });
  await go(1500);
  const i = await find('freed');
  assert.ok(i.score >= 65); assert.equal(i.action.kind, 'schedule');
  assert.equal(await page.evaluate(() => [...Object.keys(localStorage)].some(k => localStorage[k].includes('Dinner'))), false, 'memory only');
});

/* ---------- actions ---------- */
const confirming = () => open(spring, async ({ docs, click, toast, undo, view, find, text }) => {
  const state = async () => (await docs())['_lc_2027-03']['b_s-run1'].state;
  await view('dash');
  assert.match(await text('#life'), /Did Run outside happen\?/);
  await click('#life [data-lf="insGo"][data-key*="confirm"]:not([data-no])');
  assert.equal(await state(), 'done'); assert.match(await toast(), /Run outside: done/);
  await undo(); assert.equal(await state(), 'planned');
  await view('insights');
  await click(row('confirm') + '[data-no]');
  assert.equal(await state(), 'missed'); assert.match(await toast(), /marked as not done/);
  assert.equal(await find('confirm'), null);
});
const slot = '#ivBox [data-lf="insGo"][data-goal="thesis"][data-s]';
const scheduling = () => open(spring, async ({ page, T, go, view, click, toast, docs, calls }) => {
  await T('window.__plan = []; LF_ACT.schedule = b => { window.__plan.push({ ...b.dataset }); }');
  await view('insights');
  const [s, e] = await page.locator(slot).first().evaluate(b => [+b.dataset.s, +b.dataset.e]);
  assert.ok(s > at('2027-04-01', 10) && e > s);
  await click(slot);
  const plan = await page.evaluate(() => window.__plan);
  assert.deepStrictEqual([plan.length, plan[0].goal, +plan[0].s, +plan[0].e], [1, 'thesis', s, e]);
  assert.ok((await docs())._ls.acted, 'what was used is remembered');
  assert.equal((await calls('create_event')).length, 0, 'nothing is written to Google by itself');

  // taken in Google a second ago: nothing is planned and the time is not offered again
  const now = await page.locator(slot).first().evaluate(b => [+b.dataset.s, +b.dataset.e]);
  await page.evaluate(([a, b]) => window.__events.p.push({ id: 'new', summary: 'Sample call', start: { dateTime: new Date(a).toISOString() }, end: { dateTime: new Date(b).toISOString() } }), now);
  await click(slot);
  assert.equal((await page.evaluate(() => window.__plan)).length, 1);
  assert.match(await toast(), /taken now/);
  await go(1000);
  if (await page.locator(slot).count()) assert.notEqual(await page.locator(slot).first().evaluate(b => +b.dataset.s), now[0]);
});
const schedulingFails = () => open(spring, async ({ page, T, view, click, toast }) => {
  await T('window.__plan = 0; LF_ACT.schedule = () => { window.__plan++; }');
  await view('insights');
  await page.evaluate(() => { window.__calFail = t => t === 'list_events'; });
  await click(slot);
  assert.equal(await page.evaluate(() => window.__plan), 0);
  assert.match(await toast(), /could not be read, so nothing was planned/);
});
const places = () => open(spring, async ({ T, view, click, toast }) => {
  await view('insights');
  await click('#ivBox [data-lf="insGo"][data-key*="warning"]');
  assert.equal(await T('lfCurrentView().id'), 'goals');
  await view('insights');
  await click(row('review:2027-03') + '[data-lf="insGo"]');
  assert.deepStrictEqual(await T('[lfCurrentView().id, lfArg("review").key]'), ['review', '2027-03']);
  // "Plan next week" opens the view of the week
  assert.equal(await T('lfNiLabel({ action: { kind: "planweek", label: "Plan" } })'), 'Plan');
  await T('LF_NI_DO.planweek({ type: "capacity", key: "x" })');
  assert.equal(await T('lfCurrentView().id'), 'week');
});
/* the engine decides when; here each kind of action is run with the shape it hands over */
const levelAndRecovery = () => open(spring, async ({ page, T, go, goal, toast, undo, docs }) => {
  const before = await goal('gym');
  await T('void lfNiLevel({ type: "level", key: "level:gym", action: { goalId: "gym", level: "min" } })'); await go(700);
  const g = await goal('gym');
  assert.equal(g.level, 'min');
  assert.deepStrictEqual([g.hist.at(-1).at, g.hist.at(-1).level], ['2027-04-05', 'std'], 'this week keeps its target');
  assert.equal(await T('lfAsOf(lfGoal("gym"), "2027-04-04").level + lfAsOf(lfGoal("gym"), "2027-04-05").level'), 'stdmin');
  assert.match(await toast(), /minimum from Mon 5\.4\./);
  await undo(); assert.equal((await goal('gym')).level, before.level);

  const ask = '({ type: "recovery", key: "recovery:x", action: { from: "2027-04-03", to: "2027-04-04" } })';
  const modes = async () => (await docs())._life_2027.modes.length;
  /* a write takes real time too, so a slow machine needs more than one step of the clock */
  const settles = async (n) => { for (let i = 0; i < 20 && (await modes()) !== n; i++) await go(200); return modes(); };
  await T('void lfNiRecovery' + ask); await go(400);
  await page.locator('dialog[open] button', { hasText: 'Cancel' }).click(); await go(500);
  assert.equal(await modes(), 2, 'only after a yes');
  await T('void lfNiRecovery' + ask); await go(400);
  await page.locator('dialog[open] button', { hasText: 'Add recovery days' }).click(); await go(700);
  assert.equal(await settles(3), 3);
  assert.deepStrictEqual((({ kind, from, to }) => [kind, from, to])((await docs())._life_2027.modes[2]), ['recovery', '2027-04-03', '2027-04-04']);
  await undo(); assert.equal(await settles(2), 2);
  // asked again before the browser has reported the last "Cancel": only the new answer counts
  await T('window.__a = []; void lfAsk({ title: "a", text: "a" }).then((x) => __a.push("a" + x)); document.querySelector("#lfAskDlg").close(); void lfAsk({ title: "b", text: "b" }).then((x) => __a.push("b" + x))');
  for (let i = 0; i < 25 && !(await page.evaluate(() => window.__a.length)); i++) await page.waitForTimeout(200);
  assert.deepStrictEqual(await page.evaluate(() => window.__a), ['afalse']);
  await page.click('[data-lf="askYes"]');
  /* a slow machine reports the close later than 200 ms */
  for (let i = 0; i < 25 && (await page.evaluate(() => window.__a.length)) < 2; i++) await page.waitForTimeout(200);
  assert.deepStrictEqual(await page.evaluate(() => window.__a), ['afalse', 'btrue']);
});
const outdated = () => open(spring, async ({ page, T, view, click, toast, docs, go }) => {
  await view('insights');
  // another window has confirmed the session, and this one has not drawn it yet
  const doc = structuredClone((await docs())['_lc_2027-03']);
  doc['b_s-run1'].state = 'done';
  const button = await page.locator(row('confirm') + '[data-no]').evaluateHandle(b => b);
  await page.evaluate(([v]) => { window.__docs.set('_lc_2027-03', v); window.__emit(); }, [doc]);
  await go(700);
  const writes = await page.evaluate(() => window.__log.length);
  await page.evaluate(b => { window.__b = b; }, button);
  await T('void LF_ACT.insGo(window.__b, null)'); await go(700);
  assert.match(await toast(), /No longer needed/);
  assert.equal(await page.evaluate(() => window.__log.length), writes, 'nothing written');
  assert.equal((await docs())['_lc_2027-03']['b_s-run1'].state, 'done');
});

/* ---------- inbox ---------- */
const snoozing = () => open(spring, async ({ page, T, go, view, click, keys, docs, toast, undo, text, jump }) => {
  await view('insights');
  const [key] = await keys(), rows = () => page.locator('#ivBox .ivR').count(), n = await rows();
  const boxes = () => page.locator('#ivBox .ivR').evaluateAll(l => l.map(x => x.getBoundingClientRect().top));
  const was = await boxes();
  await click('#ivBox .lfTx');
  assert.match(await text('#lfPop'), /Weight/); assert.deepStrictEqual(await boxes(), was, '"Why?" moves nothing');
  await page.keyboard.press('Escape'); await go();
  await click('#ivBox .ivL'); await click('#lfPop [data-when="day"]');
  assert.equal(await rows(), n - 1); assert.match(await toast(), /Back on Fri 2\.4\./);
  assert.equal((await docs())._ls.hide[key], at('2027-04-02', 6));
  await undo(); assert.equal(await rows(), n);
  await click('#ivBox .ivL'); await click('#lfPop [data-when="day"]');
  await click('[data-lf="insTab"][data-v="later"]');
  assert.equal(await rows(), 1); assert.match(await text('#ivBox'), /back Fri 2\.4\./);
  // hidden until six in the morning, then there again
  await jump(19 * 36e5); assert.equal((await keys()).includes(key), false, 'five in the morning');
  await jump(2 * 36e5); assert.equal((await keys()).includes(key), true, 'the next day');
  // to next week
  await click('[data-lf="insTab"][data-v="open"]');
  await T(`void LF_ACT.insSnooze({ dataset: { key: ${JSON.stringify(key)}, when: "week" } })`); await go(700);
  assert.equal((await docs())._ls.hide[key], at('2027-04-05', 6));
  await click('[data-lf="insTab"][data-v="later"]'); await click('[data-lf="insWake"]');
  assert.equal((await keys()).includes(key), true);
});
const dismissing = () => open(spring, async ({ page, view, click, keys, docs, undo, T, go }) => {
  await view('dash');
  const [key] = await keys(), type = key.split(':')[0];
  await click('#life [data-lf="hideInsight"]');
  assert.equal((await keys()).includes(key), false); assert.equal((await docs())._ls.off[type], 1);
  await view('insights'); await click('[data-lf="insTab"][data-v="later"]');
  assert.equal(await page.locator('#ivBox .ivR').count(), 0, 'dismissed is not snoozed');
  await T(`void LF_ACT.insWake({ dataset: { key: ${JSON.stringify(key)} } })`); await go(700);
  // a write that fails: the card stays and nothing claims success
  await page.evaluate(() => { window.__dbFail = () => true; });
  await view('dash'); await click('#life [data-lf="hideInsight"]');
  assert.equal((await keys()).includes(key), true);
  assert.doesNotMatch(await page.locator('#tMsg').innerText(), /^Dismissed/);
});
const badge = () => open(spring, async ({ page, text, T, go }) => {
  const n = +await text('#wsNav .lfBdg');
  assert.ok(n > 0 && n <= await T('lfNiNow().list.length'));
  await T('void lfNtSave({ level: "minimal" })'); await go(1000);
  assert.ok((+await page.locator('#wsNav .lfBdg').innerText().catch(() => 0)) <= n, 'minimal counts less');
});
const escaping = () => open({ ...spring, docs: { ...spring.docs, _lg_run: { ...goals.run, name: '<img src=x onerror=window.__x=1>' } } }, async ({ page, view, click }) => {
  for (const v of ['dash', 'insights']) await view(v);
  await click('#ivBox .lfTx');
  assert.equal(await page.evaluate(() => window.__x), undefined); assert.equal(await page.locator('#life img').count(), 0);
});

/* ---------- patterns and briefing ---------- */
const patterns = () => open(december, async ({ page, view, go, text, T }) => {
  await view('insights'); await go(500);
  assert.match(await text('#ivPat'), /from 0 weeks and 0 planned blocks/);
  await page.click('#ivPat summary'); await go(300);
  assert.match(await text('#ivPat'), /8 more weeks/);
  assert.equal(await T('document.querySelectorAll("#ivPat .ivPt").length'), 0, 'nothing is claimed without data');
  assert.match(await text('#ivBox'), /Nothing to decide/);
});
const found = () => {
  const docs = { ...spring.docs };
  for (let w = 0; w < 12; w++) {
    const d = add('2027-01-04', w * 7);
    const block = (day, h, worked) => ({ key: day + h, day, title: 'Sample block', cat: 'Uni', kind: 'task', taskId: '', sessions: [],
      planStart: at(day, h), planEnd: at(day, h + 1), plannedMin: 60, workedMin: worked, done: false });
    docs['_ar_w_2027-W' + String(w + 1).padStart(2, '0')] = { entries: [], events: [], blocks: [block(d, 9, 80), block(add(d, 2), 18, w % 3 ? 0 : 70)] };
  }
  return open({ ...spring, docs }, async ({ T }) => {
    const list = await T('lfPatterns(lfNiPatternData()).map(p => [p.text, p.n, p.p])');
    assert.ok(list.some(([t]) => /before 12:00 are worked more often/.test(t)), JSON.stringify(list));
  });
};
const briefing = () => open(spring, async ({ view, click, text }) => {
  await view('insights');
  const day = await text('#ivBrf');
  assert.match(day, /09:00–13:00\s+Writing time/); assert.match(day, /17:30–18:30\s+Go to the gym/); assert.match(day, /Overdue\s+Write the outline/);
  await click('[data-lf="insBrief"][data-v="week"]');
  assert.match(await text('#ivBrf'), /Fri 2\.4\.\s+Sample lesson 16:00, Dinner with friends 19:00/);
});

/* ---------- notifications ---------- */
/* the installed app: what it was asked, and what it shows */
const desktop = state => `window.__sys = []; window.__asked = 0; window.__managed = 0; window.__state = ${JSON.stringify(state)};
  window.__dk = { notification: { show: async o => { window.__sys.push(o.body); } },
    permissions: { state: async () => window.__state, manage: async () => { window.__managed++; },
      request: async () => { window.__asked++; window.__state = window.__state === "prompt" ? "granted" : window.__state; return { notifications: window.__state }; } } };
  void lfNotifyInit(window.__dk)`;
const TOAST = '#toast.on #tMsg';
const shown = async (page, go, ms = 1000) => { await go(ms); return page.locator(TOAST).count(); };

const toasts = () => open(spring, async ({ page, T, go, docs, jump }) => {
  const last = async () => (await docs())._ls?.shown?.keys || [];
  assert.equal(await shown(page, go, 12000), 0, 'the Life tab says it already');
  await T('setTab("plan")'); await go(500);
  await page.click('#aiq'); // typing somewhere
  await go(61000); assert.deepStrictEqual(await last(), [], 'never while typing');
  await page.evaluate(() => document.activeElement.blur());
  await go(63000);
  const text = await page.locator('#tMsg').innerText();
  assert.match(text, /^Today: 17:30 Go to the gym\. 1 task due|^Today: 17:30 Go to the gym/);
  assert.deepStrictEqual(await last(), ['briefing:2027-04-01']);
  await jump(10 * 6e4); assert.equal((await last()).length, 1, 'not two in a row');
  for (let i = 0; i < 8; i++) await jump(30 * 6e4);
  assert.equal((await last()).length, 3, 'three a day at most');
  assert.equal(new Set(await last()).size, 3);
  await T('window.__n = lfNtDue().length'); assert.equal(await page.evaluate(() => window.__n), 0);
});
const dialogOpen = () => open(spring, async ({ page, T, go, docs }) => {
  await T('setTab("plan")'); await go(300);
  await T('void lfAsk({ title: "A question", text: "", yes: "Yes" })');
  await go(3 * 6e4);
  assert.equal((await docs())._ls, undefined, 'never over a dialog, and not used up either');
});
const quietHours = () => open({ ...spring, now: '2027-04-01T21:30:00+02:00' }, async ({ page, T, go, docs, jump }) => {
  await T('setTab("plan")'); await go(2 * 6e4);
  assert.equal((await docs())._ls, undefined, 'quiet in the evening');
  assert.ok(await T('lfNiNow().list.length') > 0, 'the inbox still has them');
  await jump(10 * 36e5); assert.equal((await docs())._ls, undefined, 'at half past seven');
  await jump(36e5); assert.equal((await docs())._ls.shown.day, '2027-04-02');
  assert.ok((await docs())._ls.shown.keys[0].startsWith('briefing:2027-04-02'));
  // one that was held back is not said later at night, on another day or once it no longer holds
  const still = (key, day) => T(`!!lfNtStill({ key: "${key}", day: "${day}" })`);
  assert.equal(await still('briefing:2027-04-02', '2027-04-02'), true);
  assert.equal(await still('briefing:2027-04-02', '2027-04-01'), false);
  assert.equal(await still('gone', '2027-04-02'), false);
  await jump(13.5 * 36e5);
  assert.equal(await T('lfNtStill({ key: lfNiNow().list[0].key, day: lfToday() })'), null);
});
const privacy = () => open(spring, async ({ T }) => {
  const texts = await T('lfNiNow(true).all.filter(i => i.area === "finance").map(lfNtText)');
  assert.ok(texts.length > 0);
  for (const t of texts) { assert.doesNotMatch(t, /€|\d|reserve|Eating/, t); assert.ok(t.length <= 300); }
  assert.equal(await T('lfNtText({ title: "x".repeat(400), text: "" }).length'), 300);
  assert.doesNotMatch(await T('lfNtMorning(lfCtx(), false)'), /€|reserve/);
});
const twoWindows = () => open(spring, async ({ page, run, docs, go }) => {
  // both claim the same one at the same moment: exactly one may show it
  assert.deepStrictEqual((await run('Promise.all([lfNtClaim("k1", 3), lfNtClaim("k1", 3)])')).filter(Boolean).length, 1);
  assert.equal(await run('lfNtClaim("k1", 3)'), false, 'said already');
  assert.deepStrictEqual((await docs())._ls.shown.keys, ['k1']);
  // the other window overwrites the mark while this one waits
  await page.evaluate(() => { window.__r = 'open'; window.T('lfNtClaim("k2", 3)').then(r => { window.__r = r; }); });
  await go(700);
  await page.evaluate(() => { const s = window.__docs.get('_ls'); s.shown.by.k2 = 'other'; window.__docs.set('_ls', s); window.__emit(); });
  await go(1500);
  assert.equal(await page.evaluate(() => window.__r), false);
  // the store does not answer: nothing is shown
  await page.evaluate(() => { window.__dbFail = () => true; });
  assert.equal(await run('lfNtClaim("k3", 3)'), false);
});
const browserOnly = () => open(spring, async ({ view, text, page, go }) => {
  await view('insights'); await page.click('[data-lf="ntOpen"]'); await go(300);
  assert.match(await text('#ivSet'), /only while the app is open/);
  assert.match(await text('#ivSet'), /System notifications need the installed app/);
  assert.equal(await page.locator('#ivSet .ivSy button').count(), 0);
});
const permission = () => open(spring, async ({ page, T, go, jump, view, click, text, docs }) => {
  await T(desktop('prompt')); await go(); await view('insights'); await page.click('[data-lf="ntOpen"]'); await go(300);
  assert.equal(await page.evaluate(() => window.__asked), 0, 'asks only after a click');
  await click('[data-lf="ntOn"]');
  assert.equal(await page.evaluate(() => window.__asked), 1);
  assert.deepStrictEqual(await page.evaluate(() => window.__sys), ['Notifications are on.']);
  assert.equal((await docs())._life_2027.notify.system, true);
  // the window is in the background: the system says it, once
  await page.evaluate(() => { document.hasFocus = () => false; });
  await go(3 * 6e4);
  const said = await page.evaluate(() => window.__sys);
  assert.equal(said.length, 2); assert.match(said[1], /^Today: /); assert.ok(said[1].length <= 300);
  await click('[data-lf="ntOff"]');
  assert.equal((await docs())._life_2027.notify.system, false);
  await jump(3 * 36e5); assert.equal((await page.evaluate(() => window.__sys)).length, 2, 'off is off');

  await T(desktop('denied')); await go(); await T('LF_ACT.ntOpen()'); await go(300);
  assert.match(await text('#ivSet'), /Not allowed for this app/); assert.equal(await page.locator('[data-lf="ntOn"]').count(), 0);
  await click('[data-lf="ntManage"]');
  assert.equal(await page.evaluate(() => window.__managed), 1); assert.equal(await page.evaluate(() => window.__asked), 0);
});
const settings = () => open(spring, async ({ page, T, go, view, click, docs }) => {
  const n = async () => (await docs())._life_2027.notify;
  await view('insights'); await click('[data-lf="ntOpen"]');
  await click('[data-lf="ntMax"][data-by="1"]'); assert.equal((await n()).max, 4);
  await page.selectOption('#nt_quietFrom', '20'); await go(700); assert.equal((await n()).quietFrom, 20);
  await page.locator('#nt_morning').uncheck(); await go(700); assert.equal((await n()).morning, false);
  await click('[data-lf="ntArea"][data-v="finance"]'); assert.equal((await n()).areas.finance, false);
  assert.equal(await T('lfNtDue().some(i => i.area === "finance")'), false);
  assert.equal((await n()).weekly, true, 'the rest stays');
});

(async () => {
  const only = process.argv[2];
  for (const test of [context, noCalendar, freed, confirming, scheduling, schedulingFails, places, levelAndRecovery, outdated, snoozing,
    dismissing, badge, escaping, patterns, found, briefing, toasts, dialogOpen, quietHours, privacy, twoWindows, browserOnly, permission, settings]) {
    if (only && test.name !== only) continue;
    if (process.env.KEEP) { try { await test(); console.log('ok ' + test.name); } catch (e) { console.log('FAIL ' + test.name + '\n' + String(e.stack).slice(0, 900)); } }
    else { await test(); console.log('ok ' + test.name); }
  }
})().catch(app.die);
