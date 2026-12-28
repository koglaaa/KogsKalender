// Page test harness: runs index.html in a headless browser with a mock database and a mock Google Calendar.
// Synthetic data only. Usage (inside a tests/ui/*.test.js file):
//   const app = require('./harness.js');
//   app(seedDocs, async ({ page, T, go }) => { ... assert ... }, options).catch(app.die);
const fs = require('fs'), os = require('os'), path = require('path');
const { execSync } = require('child_process');

function loadPlaywright() {
  const tried = ['playwright', process.env.PLAYWRIGHT];
  for (const name of tried) {
    if (!name) continue;
    try { return require(name); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(root, 'playwright'));
}
const { chromium } = loadPlaywright();

/* Runs inside the page before the app. Everything it exposes starts with __ . */
const mock = ({ seed, events, calendars, pageSize, dbHold, persist, tourDone, preview }) => {
  if (window !== top) return;         // not in the frame of Morrow Table
  if (preview && !localStorage.getItem('morrow-example')) localStorage.setItem('morrow-example', 'on');   // the made-up day of src/js/preview.js
  if (tourDone) localStorage.setItem('todo-tour-seen', JSON.stringify(tourDone));
  /* persist: documents survive page.reload(), as they do on the server */
  const kept = persist && sessionStorage.getItem('mock-db');
  const docs = new Map(Object.entries(kept ? JSON.parse(kept) : seed)), subs = [], wait = ms => new Promise(r => setTimeout(r, ms));
  let n = 0;
  window.__docs = docs;
  window.__log = [];                  // successful database writes: [op, id, value]
  window.__calls = [];                // calendar calls that did not fail: [tool, args]
  window.__watched = [];              // arguments of every watched calendar read
  window.__dbFail = () => false;      // (op, id) => true makes a database write fail
  window.__calFail = () => false;     // (tool, args) => true makes a calendar call fail
  const snap = () => ({
    metadata: { fromCache: false },
    docs: [...docs].map(([id, v]) => ({ id, exists: true, data: () => structuredClone(v) })) });
  const emit = window.__emit = () => setTimeout(() => subs.forEach(f => f(snap())), 5);
  const write = async (kind, id, value, apply) => {
    await wait(3);
    if (window.__dbFail(kind, id)) throw new Error('mock: ' + kind + ' ' + id + ' failed');
    apply();
    if (persist) sessionStorage.setItem('mock-db', JSON.stringify(Object.fromEntries(docs)));
    window.__log.push([kind, id, structuredClone(value)]);
    emit();
  };
  const doc = (id = 'n' + ++n) => ({
    id,
    get: async () => ({ exists: docs.has(id), data: () => structuredClone(docs.get(id)) }),
    set: v => write('set', id, v, () => docs.set(id, structuredClone(v))),
    update: v => write('update', id, v, () => {
      if (!docs.has(id)) throw new Error('not found');
      docs.set(id, { ...docs.get(id), ...structuredClone(v) });
    }),
    delete: () => write('delete', id, null, () => docs.delete(id)) });
  const col = { doc, get: async () => snap(), onSnapshot: f => { subs.push(f); if (!dbHold) emit(); } };   // dbHold: until __emit()

  const ev = window.__events = { u: [], t: [], p: [], ...events }, watches = [];   // u Uni, t Tutoring, p Privat
  const cal = a => !a.calendarId || a.calendarId === 'primary' ? 'p' : a.calendarId;
  const when = x => new Date(x.dateTime || x.date);
  const list = a => {                 // at most pageSize events per answer, the rest behind nextPageToken
    const all = (ev[cal(a)] || []).filter(e => when(e.end) > new Date(a.startTime) && when(e.start) < new Date(a.endTime));
    const from = +a.pageToken || 0, to = from + Math.min(a.pageSize || 250, pageSize || 250);
    return { payload: { events: structuredClone(all.slice(from, to)),
      ...(to < all.length ? { nextPageToken: String(to) } : {}) } };
  };
  const fire = window.__fire = () => setTimeout(() =>
    watches.forEach(w => w.on && w.f(w.tool === 'get_values' ? window.__sheet(w.a) : { type: 'data', result: list(w.a) })), 5);
  window.__sheet = () => ({ type: 'error', error: { code: 'tool_error', message: 'Unable to parse range: nutrition!A1:A400' } });
  const find = id => Object.values(ev).flat().find(e => e.id === id);
  const tools = {
    list_calendars: () => ({ payload: { calendars: structuredClone(calendars ||
      [{ id: 'u', summary: 'Uni' }, { id: 't', summary: 'Tutoring' }, { id: 'p', summary: 'Privat' }]) } }),
    list_events: list,
    get_event: a => ({ payload: { event: structuredClone(find(a.eventId)) } }),
    create_event: a => {
      const e = { id: 'g' + ++n, summary: a.summary, description: a.description,
        start: { dateTime: a.startTime }, end: { dateTime: a.endTime } };
      ev[cal(a)].push(e); fire();
      return { payload: { id: e.id } };
    },
    update_event: a => {
      const e = find(a.eventId);
      if (!e) throw { code: 'not_found' };
      if (a.startTime) { e.start = { dateTime: a.startTime }; e.end = { dateTime: a.endTime }; }
      if (a.summary) e.summary = a.summary;
      fire();
      return { payload: {} };
    },
    delete_event: a => {
      for (const k in ev) ev[k] = ev[k].filter(e => e.id !== a.eventId);
      fire();
      return {};
    },
    get_values: a => { const r = window.__sheet(a); if (r.error) throw r.error; return r.result; },
    update_values: a => { window.__written?.(a); return { payload: {} }; },
    create_file: a => ({ payload: { id: "f" + ++n, title: a.title } }) };
  const mcp = {
    invalidate: async () => { fire(); },
    watchTool: (server, tool, a, f) => { window.__watched.push(structuredClone(a)); const w = { tool, a, f, on: true }; watches.push(w); fire(); return () => { w.on = false; }; },
    callTool: async (server, tool, a) => {
      await wait(5);
      if (window.__calFail(tool, a)) throw { code: 'upstream_error' };
      window.__calls.push([tool, structuredClone(a ?? null)]);
      if (!tools[tool]) throw { code: 'unknown_tool' };
      return tools[tool](a);
    } };
  window.claude = { use: async k => k === 'db' ? { collection: () => col } : k === 'mcp' ? mcp : null };
};

/* every release id of the feature tour: tests see it as already watched unless they ask for it (tour: true) */
const releaseIds = () => [...fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', 'releases.js'), 'utf8')
  .matchAll(/^ {4}id: "([^"]+)"/gm)].map(m => m[1]);

/* Temporary copy of the app with window.T (eval inside the app's own scope) and without web fonts.
   edit(html) can set up the copy differently, for example a constant a private copy fills in. */
function appCopy(edit = html => html) {
  const html = edit(fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8'));
  /* just before the closing brace of the app's block, which the European date fields follow */
  const mark = /\n\}\s*\n\/\* European date/g;
  if ([...html.matchAll(mark)].length !== 1) throw new Error('hook position not found in index.html');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-')), file = path.join(dir, 'app.html');
  fs.writeFileSync(file, html.replace(mark, m => '\nwindow.T=s=>eval(s);' + m)
    .replace(/<link[^>]*googleapis[^>]*>/g, ''));
  return { dir, file };
}

async function launch() {
  const args = process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : [];
  try { return await chromium.launch({ args }); }
  catch (first) {
    try { return await chromium.launch({ args, channel: 'chrome' }); }
    catch (e) { throw first; }
  }
}

/* Open the app with seed documents and run fn({ page, T, go, errs, docs, calls }).
   go(ms) moves the fake clock. T(code) evaluates code in the app; a returned promise is not awaited (move the clock).
   Fails when the page throws an uncaught error. */
async function app(seed, fn, {
  events = {}, now = '2026-12-22T14:00:00+01:00', tz = 'Europe/Vienna',
  viewport = { width: 1440, height: 900 }, colorScheme = 'light', hash = '', calendars, pageSize, dbHold, edit, tour = false, persist = false, preview = false,
  phone = false   // an iPhone: touch, no hover, no scrollbar
} = {}) {
  const { dir, file } = appCopy(edit);
  let browser;
  try {
    browser = await launch();
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : viewport, colorScheme, timezoneId: tz,
      ...(phone ? { isMobile: true, hasTouch: true } : {}) });
    await context.route(/^https?:/, route => route.abort());
    /* storage of a file: page can get lost on reload, so a test that reloads gets a web address */
    const url = persist ? 'http://app.test/' : 'file://' + file;
    if (persist) await context.route(url + '**', route => route.fulfill({ path: file, contentType: 'text/html' }));
    const page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e.stack || e)));
    page.setDefaultTimeout(10000);
    /* real milliseconds for measurements: the clock below is a fake one */
    await page.addInitScript(() => { const now = performance.now.bind(performance); window.__real = now; });
    /* time stands still except in go(): otherwise it also runs in real time, so on a busy machine the app's
       background timers (the archive save after 3 s) fire in the middle of a test */
    await page.clock.install({ time: new Date(+new Date(now) - 1000) });
    await page.clock.pauseAt(new Date(now));
    const done = tour ? null : releaseIds();
    const docsAtStart = done ? { _tour: { seen: done }, ...seed } : seed;
    await page.addInitScript(mock, { seed: docsAtStart, events, calendars, pageSize, dbHold, persist, tourDone: done, preview });
    const go = (ms = 300) => page.clock.runFor(ms);
    await page.goto(url + hash);
    await go(500);
    const T = code => page.evaluate(c => { const r = window.T(c); return r instanceof Promise ? undefined : r; }, code);
    const docs = () => page.evaluate(() => Object.fromEntries(window.__docs));
    const calls = tool => page.evaluate(t => window.__calls.filter(c => !t || c[0] === t), tool || null);
    const pageFailure = () => new Error('uncaught error in the page:\n' + errs.join('\n'));
    let result;
    try { result = await fn({ page, T, go, errs, docs, calls }); }
    catch (e) {
      if (errs.length) console.error(pageFailure().message);
      throw e;
    }
    if (errs.length) throw pageFailure();
    return result;
  } finally {
    if (browser) await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
/* The page clock does not advance timers inside the sandboxed Table frame. */
app.frameTimers = async (frame, delays) => {
  await frame.evaluate(delays => {
    let now = 0, id = 0;
    const pending = new Map(), watched = new Set(delays), nativeSet = window.setTimeout, nativeClear = window.clearTimeout;
    window.setTimeout = (fn, delay, ...args) => {
      if (!watched.has(delay)) return nativeSet(fn, delay, ...args);
      const token = { id: ++id };
      pending.set(token, { at: now + delay, fn, args });
      return token;
    };
    window.clearTimeout = token => {
      if (pending.has(token)) pending.delete(token);
      else nativeClear(token);
    };
    window.__advanceTestTimers = ms => {
      now += ms;
      for (const [token, timer] of pending) {
        if (timer.at > now) continue;
        pending.delete(token);
        timer.fn.apply(window, timer.args);
      }
    };
  }, delays);
  return ms => frame.evaluate(ms => window.__advanceTestTimers(ms), ms);
};
/* for .catch(app.die) */
app.die = e => { console.error(e && e.stack || e); process.exit(1); };
module.exports = app;
