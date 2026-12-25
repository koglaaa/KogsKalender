// Search and keyboard use: matching and marking, the task table, finished tasks, recipes, the palette, dialogs, names and
// contrast on every page. Made-up data only. Run: node tests/ui/rev-search.test.js [name of one part]
const assert = require('assert'), app = require('./harness.js');
const { seed, events, task } = require('./seed.js');
const { spring } = require('./life-seed.js');
const open = (docs, fn, extra = {}) => app(structuredClone(docs), async ctx => { await ctx.go(1000); await fn(ctx); },
  { events: structuredClone(events), ...extra });
const inSpring = (fn, docs = {}, extra = {}) => open({ ...spring.docs, ...docs }, fn, { now: spring.now, events: structuredClone(spring.events), ...extra });

const matching = () => open({}, async ({ T }) => {
  const rank = (q, t) => T(`sxRank(${JSON.stringify(q)}, ${JSON.stringify(t)})`), mark = (q, t) => T(`sxMarkHtml(${JSON.stringify(q)}, ${JSON.stringify(t)})`);
  // the whole text, its start, the start of a word, inside a word, all words in any order
  const order = [];
  for (const t of ['Goal', 'Goal list', 'My goal', 'Megagoal']) order.push(await rank('goal', t));
  assert.deepStrictEqual(order, [5, 4, 3, 2]);
  assert.strictEqual(await rank('4 projekt', 'Projekt 4'), 1);
  assert.strictEqual(await rank('projekt 5', 'Projekt 4'), 0);
  // umlauts and ß in both ways to write them, also mixed in one query
  for (const [q, t] of [['Mueller', 'Müller'], ['muller', 'Müller'], ['Müller', 'Mueller'], ['strasse', 'Straße'], ['Straße', 'Strasse'], ['kuerbis fur', 'Kürbis für zwei']]) assert.ok(await rank(q, t), q + ' finds ' + t);
  // the second letter of ae or ss is no letter of the text
  for (const [q, t] of [['es', 'Grüße'], ['el', 'Müll'], ['se', 'Maß elf']]) assert.strictEqual(await rank(q, t), 0, q + ' is not in ' + t);
  // whole letters are marked, once, in the order of the text
  assert.strictEqual(await mark('strasse', 'Alte Straße 5'), 'Alte <b class="sx">Straße</b> 5');
  assert.strictEqual(await mark('kuerb', 'Kürbis'), '<b class="sx">Kürb</b>is');
  assert.strictEqual(await mark('rice chicken', 'Chicken with rice'), '<b class="sx">Chicken</b> with <b class="sx">rice</b>');
  assert.strictEqual(await mark('market', 'Supermarket visit'), 'Super<b class="sx">market</b> visit');
  assert.strictEqual(await mark('to go', 'Go to the photo'), '<b class="sx">Go</b> <b class="sx">to</b> the photo');
  assert.strictEqual(await mark('<b>', 'a <b> & [c'), 'a <b class="sx">&lt;b&gt;</b> &amp; [c');
  for (const q of ['C++', '[', '\\', '(']) assert.ok(await rank(q, 'x ' + q + ' y'), q);
  // letters that take more than one place, and marks that stand alone
  assert.strictEqual(await mark('plan', '😀 plan'), '😀 <b class="sx">plan</b>');
  assert.strictEqual(await mark('muller', 'Mu\u0308ller x'), '<b class="sx">Müller</b> x');
  // a typing mistake is only corrected to a word that exists
  const fix = (q, ...t) => T(`sxCorrect(${JSON.stringify(q)}, ${JSON.stringify(t)})`);
  assert.strictEqual(await fix('calender', 'Calendar and tasks'), 'calendar');
  assert.strictEqual(await fix('Kürbsi suppe', 'Suppe mit Kürbis'), 'kürbis suppe');
  assert.strictEqual(await fix('kuerbsi', 'Suppe mit Kürbis'), 'kürbis');
  assert.strictEqual(await fix('projcet', 'All projects'), 'project');
  assert.strictEqual(await fix('project', 'All projects'), '');
  assert.strictEqual(await fix('gym', 'Gum'), '');
  assert.strictEqual(await fix('2027-04-01', '2027-04-02'), '');
});

const lists = async () => {
  const docs = { ...seed, k: task('Kürbis für Müller', 'Privat', '', { done: true, doneAt: 1782000000000 }), n: task('Order books', 'Uni', '2026-12-29', { note: 'x '.repeat(40) + 'at the Straße of books, second shelf' }) };
  await open(docs, async ({ page, T, go }) => {
    const search = async q => { await page.fill('#q', q); await go(200); return page.locator('#list').innerText(); };
    await T('setTab("aufgaben")'); await go(300);
    assert.match(await search('strasse shelf'), /Order books\s+… .*Straße of books, second shelf/, 'the note says why');
    const near = await search('worksheeet');
    assert.match(near, /Prepare sample worksheet/); assert.match(near, /Nothing matches “worksheeet”. Shown: “worksheet”/);
    assert.match(await search('qqqqq'), /No open tasks match “qqqqq”/);
    // the finished ones are found in the same way
    await T('st.view = "done"; render()'); await go(200);
    assert.match(await search('mueller kuerbis'), /1 of 2 finished tasks[^]*Kürbis für Müller/);
    assert.strictEqual(await page.locator('.dkarch .sx').count(), 2);
    assert.match(await search('qqqqq'), /No finished tasks match “qqqqq”/);
    await page.click('[data-dkclear="q"]'); await go(200);
    assert.match(await page.locator('#list').innerText(), /Tidy the desk/);
    assert.strictEqual(await T('document.activeElement.id'), 'q');
  });
  const recipe = (name, ...ing) => ({ name, serves: 2, tags: ['soup'], ing: ing.map(n => ({ n, q: 1, u: 'pc' })) });
  await inSpring(async ({ page, go }) => {
    await page.click('[data-lf="mgTab"][data-tab="recipes"]'); await go(300);
    const search = async q => { await page.fill('#lmvQ', q); await go(200); return page.locator('#lmvList').innerText(); };
    assert.match(await search('suppe kuerbis'), /Kürbissuppe/);
    const s = await search('spinach'); assert.match(s, /Big bowl[^]*with Baby spinach/, 'the ingredient is named: ' + s);
  }, { _mr_a: recipe('Kürbissuppe', 'Kürbis'), _mr_b: recipe('Big bowl', 'Rice', 'Baby spinach') }, { hash: '#table/meals' });
};

/* a task that a search or filter hides: nothing can be done with it, picked ones too */
const hidden = () => open(seed, async ({ page, T, go }) => {
  await T('setTab("aufgaben")'); await go(300);
  await T('dkSelect("a")'); await go(100);
  for (const id of ['a', 'e']) await page.click(`[data-dkpick="${id}"]`);
  assert.match(await page.locator('.dkbulk').innerText(), /2 selected/);
  await page.fill('#q', 'summary'); await go(200);
  assert.match(await page.locator('.dkbulk').innerText(), /1 selected · 1 more hidden/);
  assert.match(await page.locator('.dkdet').innerText(), /Select a task/);
  await page.click('.dkbulk [data-dkb="done"]'); await go(1500);
  const { a, e } = await page.evaluate(() => Object.fromEntries(window.__docs));
  assert.ok(e.done && !a.done, 'only the visible one');
  await T('dkPick.add("a"); st.q = "chapter"; render()'); await go(200);
  assert.strictEqual(await page.locator('.dkbulk').count(), 0);
  assert.strictEqual(await T('dkPicked().length'), 0);
});

const palette = () => {
  const docs = { x1: task('Goal essay', 'Uni', '2027-04-09', { note: 'A chapter on motivation' }), x2: task('Old gym contract', 'Privat', '', { done: true, doneAt: Date.parse('2027-03-01') }),
    x3: task('Pay the rent €850', 'Privat', '2027-04-03'), x4: task('Kitchen', 'Privat', '', { note: 'The landlord says 900 € is the limit' }),
    q: task('Thesis chapter', 'Uni', '2027-04-20', { subs: [{ t: 'Literature', child: 'p' }, { t: 'Text', done: false }] }), p: task('Literature', 'Uni', '', { parent: 'q' }),
    _mr_a: { name: 'Kürbissuppe', serves: 2, total: 35, ing: [{ n: 'Blattspinat', q: 1, u: 'pc' }] } };
  for (let i = 0; i < 12; i++) docs['g' + i] = task('Grade exam paper ' + i, 'Uni', '2027-04-12');
  return inSpring(async ({ page, T, go, calls }) => {
    const rows = () => page.locator('#ckl [role="option"]').allInnerTexts(), press = async k => { await page.keyboard.press(k); await go(300); };
    const find = async q => { if (!await page.locator('#cmdk[open]').count()) await press('Control+f'); await page.fill('#ckq', q); await go(100); return rows(); };
    const any = (list, re) => assert.ok(list.some(t => re.test(t)), re + ' in ' + JSON.stringify(list));
    // S01: a hit shows why it is one
    const goa = (await find('goa')).slice(0, -2);
    assert.ok(goa.length >= 3 && goa.every(t => /goa/i.test(t)), JSON.stringify(goa));
    any(await find('barcode'), /Scan a product\s+barcode/);
    any(await find('motivation'), /Goal essay\s+A chapter on motivation/);
    any(await find('spinat'), /Kürbissuppe\s+with Blattspinat/);
    // every kind of record, with what tells it from others
    const gym = await find('gym');
    any(gym, /Go to the gym[^]*Privat, Thu 1\.4\. 17:30 · Event/); any(gym, /Go to the gym[^]*Goal/); any(gym, /Old gym contract[^]*Done Mon 1\.3\. · Task/);
    assert.ok(gym.findIndex(t => /Old gym/.test(t)) > gym.findIndex(t => /Goal/.test(t)), 'finished ones last');
    any(await find('dark light'), /Appearance[^]*Setting/); any(await find('kuerbis'), /Kürbissuppe[^]*35 min · Recipe/); any(await find('recipes'), /Morrow Table · Page/);
    any(await find('kitchn'), /Kitchen/); assert.match(await page.locator('#ckE').innerText(), /Nothing matches “kitchn”\. Shown: “kitchen”/);
    // no amounts, and no hit that gives one away
    any(await find('rent'), /Pay the rent ••••/); any(await find('landlord'), /says •••• is the limit/);
    assert.ok((await find('850')).every(t => !/rent/.test(t)) && (await find('900')).every(t => !/Kitchen/.test(t)));
    // all tasks of a long list
    const many = await find('grade exam');
    assert.ok(many.length === 8, 'rows'); any(many, /Show all 12 open tasks with “grade exam”/);
    await page.locator('#ckl [role="option"]', { hasText: 'Show all' }).click(); await go(500);
    assert.strictEqual(await page.locator('#list tr[data-dsel]').count(), 12); assert.strictEqual(await page.inputValue('#q'), 'grade exam');
    // the keys: the mark moves, the list stays, both ends lead round; an input method keeps its own keys
    await find('grade');
    const at = () => page.evaluate(() => { const a = document.getElementById(document.getElementById('ckq').getAttribute('aria-activedescendant')); return [a.id, a.getAttribute('aria-selected'), document.querySelectorAll('#ckl [aria-selected="true"]').length]; });
    await page.evaluate(() => { window.__row = document.getElementById('ck0'); });
    await press('ArrowDown'); assert.deepStrictEqual(await at(), ['ck1', 'true', 1]);
    await press('ArrowUp'); await press('ArrowUp'); assert.deepStrictEqual(await at(), ['ck7', 'true', 1]);
    assert.ok(await page.evaluate(() => window.__row.isConnected), 'not drawn again');
    assert.ok(await page.evaluate(() => { const l = document.getElementById('ckl').getBoundingClientRect(), r = document.getElementById('ck7').getBoundingClientRect(); return r.bottom <= l.bottom + 1 && r.top >= l.top - 1; }), 'in view');
    for (const key of ['ArrowDown', 'Enter']) await page.evaluate(k => document.getElementById('ckq').dispatchEvent(new KeyboardEvent('keydown', { key: k, isComposing: true, bubbles: true, cancelable: true })), key);
    assert.deepStrictEqual(await at(), ['ck7', 'true', 1]); assert.strictEqual(await page.locator('#cmdk[open]').count(), 1);
    // Escape gives the focus back
    await press('Escape');
    await page.focus('#wsNav [data-lf="ckOpen"]'); await press('Enter'); assert.strictEqual(await T('document.activeElement.id'), 'ckq');
    await press('Escape'); assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.lf), 'ckOpen');
    // what each kind opens
    await find('literature'); await press('Enter'); assert.match(await page.locator('.dkdet h3').innerText(), /Thesis chapter/, 'a part opens its task');
    await find('old gym'); await press('Enter'); assert.strictEqual(await page.inputValue('#fTitle'), 'Old gym contract');
    // S05: a form that is open is not replaced
    await page.fill('#fTitle', 'typed'); await press('Control+f');
    assert.strictEqual(await page.locator('#cmdk[open]').count(), 0); assert.strictEqual(await page.inputValue('#fTitle'), 'typed');
    await press('Escape'); await press('Escape'); // typed text: the first Escape only asks
    await find('show amounts'); await press('Enter'); assert.strictEqual(await T('document.activeElement.id'), 'wsMoney'); await press('Escape');
    await find('go to the gym'); await page.locator('#ckl [role="option"]', { hasText: 'Event' }).first().click(); await go(300);
    assert.match(await page.locator('#ddlg').innerText(), /Go to the gym/); await press('Escape');
    // with the text itself
    await find('buy a lamp'); assert.match(await page.locator('#ckE').innerText(), /Nothing found for “buy a lamp”/);
    await press('Enter'); assert.strictEqual(await page.inputValue('#fTitle'), 'buy a lamp'); assert.strictEqual(await T('fKind'), 'task'); await press('Escape');
    await find('<b>x</b>'); assert.strictEqual(await page.locator('#ckl b:not(.sx):not([aria-hidden])').count(), 0);
    await page.locator('#ckl [role="option"]', { hasText: 'Ask Guide: <b>x</b>' }).click(); await go(500);
    assert.strictEqual(await T('tab'), 'assistant'); assert.strictEqual(await page.inputValue('#waQ'), '<b>x</b>', 'without Claude the question is kept');
    // used last, without the texts of new tasks
    await press('Control+f'); const last = await rows();
    assert.match(last[0], /Go to the gym[^]*Event/); assert.match(last[1], /Show amounts of money/); assert.ok(last.length <= 8);
    // the calendar cannot be read: said, not hidden
    await T('calErr = "Google Calendar is not reachable right now."'); await find('gym');
    assert.match(await page.locator('#ckE').innerText(), /the calendar could not be read/);
    assert.ok(!(await calls()).some(c => /create|update|delete/.test(c[0])));
  }, docs);
};
/* 2000 tasks: one key in the palette and in the search of the table, without drawing the rows (real time) */
const fast = () => {
  const docs = {};
  for (let i = 0; i < 2000; i++) docs['h' + i] = task('Übung Nummer ' + i + ' für Projektgruppe', 'Uni', i % 2 ? '2027-02-01' : '', { note: 'A longer note about the seminar and its Zusammenfassung ' + i });
  return open(docs, async ({ page, T, go }) => {
    const cdp = await page.context().newCDPSession(page);
    const ms = async code => { const all = []; for (let i = 0; i < 5; i++) { const from = process.hrtime.bigint(); await cdp.send('Runtime.evaluate', { expression: `window.T(${JSON.stringify(code)}); 0` }); all.push(Number(process.hrtime.bigint() - from) / 1e6); } return Math.min(...all); };
    await T('ckOpen()'); await go(100);
    const took = { palette: await ms('ckFind("projekt 19").hits.length'), one: await ms('ckFind("u").hits.length'), table: await ms('st.q = "projekt 19"; visible()'), mistake: await ms('st.q = "projektgrupe"; visible()') };
    console.log(Object.entries(took).map(([k, v]) => `${k} ${v.toFixed(0)} ms`).join(', '));
    for (const [k, v] of Object.entries(took)) assert.ok(v < 150, k + ' ' + v);       // 50 on an idle machine
  });
};

/* amounts are hidden in what is read, never in what is being written: the note went back into the field as "Saved ••••" */
const note = () => inSpring(async ({ page, T, go }) => {
  const press = async lf => { await page.locator(`#life [data-lf="${lf}"]`).first().click(); await go(200); };
  await T('lfGo("review")'); await go(500);
  await T('lfRv.step = lfRvSteps(lfRvFigures(lfRv.key)).indexOf("note"); lfDraw()'); await go(200);
  await page.fill('#rvNote', 'Saved €50 and 20 € more'); await press('rvNext'); await press('rvBack');
  assert.strictEqual(await page.inputValue('#rvNote'), 'Saved €50 and 20 € more');
  await press('rvNext');
  assert.strictEqual(await T('lfRv.answers.note'), 'Saved €50 and 20 € more');
  const shown = await page.locator('#rvP').innerText(); assert.doesNotMatch(shown, /€\d/, 'hidden where it is only shown');
}, {}, { now: '2027-04-05T09:00:00+02:00' });

const PAGES = ['#today', '#next-week', '#guide', '#calendar', '#tasks', '#time', '#projects', '#goals', '#goals/list', '#goals/what-if', '#goals/reviews', '#table/meals', '#train', '#ledger', '#utility'];
/* on every page, light and dark: one first heading, no skipped level, every control and dialog has a name, no id twice,
   nothing under 24 px without room around it, text at 4.5:1 */
const names = async () => {
  for (const colorScheme of ['light', 'dark']) await inSpring(async ({ page, T, go }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const check = where => page.evaluate(() => {
      const seen = e => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !e.closest('[aria-hidden="true"],[inert]'), bad = [], top = [...document.querySelectorAll('dialog[open]')].at(-1) || document;
      const say = (what, e) => bad.push(what + ': ' + e.outerHTML.replace(/\s+/g, ' ').slice(0, 130));
      const name = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.textContent || '').join('') || [...(e.labels || [])].map(l => l.textContent).join('')
        || e.textContent || e.querySelector('[aria-label],img[alt]')?.getAttribute('aria-label') || e.querySelector('img')?.alt || e.title || '').trim();
      for (const e of top.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex="0"],[role=button]')) if (seen(e) && !name(e)) say('no name', e);
      if (top !== document && !name(top.getAttribute('aria-labelledby') || top.getAttribute('aria-label') ? top : document.createElement('i'))) say('dialog without a name', top);
      const ids = new Map(); for (const e of document.querySelectorAll('[id]')) { if (ids.has(e.id)) say('id twice', e); ids.set(e.id, 1); }
      if (top === document) {
        const levels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(seen).map(h => [+(h.getAttribute('aria-level') || h.tagName[1]), h]).filter(([, h]) => !h.closest('#wsNav,dialog'));
        if (levels.filter(([l]) => l === 1).length !== 1) bad.push('first headings: ' + levels.filter(([l]) => l === 1).length);
        levels.forEach(([l, h], i) => { if (i && l > levels[i - 1][0] + 1) say(levels[i - 1][0] + ' to ' + l, h); });
      }
      /* contrast, where the ground is one plain colour */
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgba = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const lum = v => v.slice(0, 3).map(x => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0), over = (a, b) => a.slice(0, 3).map((x, i) => x * a[3] + b[i] * (1 - a[3]));
      const walk = document.createTreeWalker(top === document ? document.body : top, NodeFilter.SHOW_TEXT), done = new Set();
      while (walk.nextNode()) {
        const e = walk.currentNode.parentElement; if (!walk.currentNode.data.trim() || done.has(e) || !seen(e) || e.closest('button:disabled,[aria-disabled=true],option,svg,#wtBox,.trSr,.glide .chip')) continue; done.add(e);
        const s = getComputedStyle(e), stack = []; let p = e, plain = true;
        for (; p; p = p.parentElement) { const q = getComputedStyle(p); if (q.backgroundImage !== 'none' || q.opacity !== '1') plain = false; const b = rgba(q.backgroundColor); stack.push(b); if (b[3] > 0.99) break; }
        if (!plain || !p) continue;
        const bg = stack.reduceRight((under, b) => over(b, under), [255, 255, 255]), fg = over(rgba(s.color), bg), [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05), px = parseFloat(s.fontSize);
        if (ratio < (px >= 24 || (px >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.45)) say('contrast ' + ratio.toFixed(2), e);
      }
      return bad;
    }).then(bad => assert.deepStrictEqual(bad, [], colorScheme + ' ' + where));
    for (const h of PAGES) { await page.evaluate(x => { location.hash = x; }, h); await go(600); await check(h); }
    const shut = async () => { await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await go(200); };
    for (const code of ['LF_ACT.wsSettings()', 'LF_ACT.wsLinks()', 'ckOpen()', 'openForm()', 'openForm("e")', 'openPlan("e")', 'openParts("d")', 'lfGoalForm(null)', 'LF_ACT.ntOpen()', 'lfGoalForm(lfGoals().find(g => g.kind === "steps"))', 'lfGoalForm(lfGoals().find(g => g.kind === "total"))', 'lfGoalForm(lfGoals().find(g => g.source?.type === "time"))', '$("hrsB").click()', 'openLog("")', 'openEvDetails("Privat", allEvents(false).find(x => x.cat === "Privat").ev.id)', 'openEvEdit("Privat", allEvents(false).find(x => x.cat === "Privat").ev.id)']) {
      await T(code); await go(500);
      assert.strictEqual(await page.locator('dialog[open]').count(), 1, code);
      await check(code); await shut();
    }
  }, { ...seed, _ws: { money: true } }, { colorScheme });
};
/* what a click does works by key, and the control in use keeps the focus */
const keys = () => open(seed, async ({ page, T, go }) => {
  const press = async k => { await page.keyboard.press(k); await go(200); }, at = () => page.evaluate(() => { const a = document.activeElement; return a.id || Object.entries(a.dataset).map(x => x.join('=')).join(); });
  await T('setTab("aufgaben")'); await go(300);
  const sort = k => page.locator(`#list th[data-dksort="${k}"]`).getAttribute('aria-sort');
  await page.focus('[data-dkhead="title"]'); await press('Enter');
  assert.strictEqual(await sort('title'), 'ascending'); assert.strictEqual(await at(), 'dkhead=title');
  await press('Space'); assert.strictEqual(await sort('title'), 'descending');
  await page.focus('[data-dkgroup="cat"]'); await press('Enter'); assert.strictEqual(await at(), 'dkgroup=cat');
  await page.locator('.dkattn summary').click(); await go(100);
  const row = page.locator('[data-dksel]').first(), id = await row.getAttribute('data-dksel');
  await row.focus(); await press('Enter'); assert.strictEqual(await T('dkSel'), id);
  await page.fill('#q', 'qqqq'); await go(100); await page.focus('[data-dkclear="q"]'); await press('Enter'); assert.strictEqual(await at(), 'q');
  await T('setTab("plan")'); await go(300);
  const later = page.locator('[data-later]'); await later.focus(); const was = await later.getAttribute('aria-expanded');
  await press('Enter'); assert.notStrictEqual(await later.getAttribute('aria-expanded'), was); assert.strictEqual(await T('laterOpen'), was !== 'true');
}, { tour: false });

const parts = { matching, lists, hidden, palette, note, names, keys, fast };
(async () => {
  for (const [name, t] of Object.entries(parts)) { if (process.argv[2] && name !== process.argv[2]) continue; await t(); console.log('ok ' + name); }
})().catch(app.die);
