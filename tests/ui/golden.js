// Golden check: rich made-up states of every screen, captured as normalised HTML (plus field values, dialogs,
// toasts and writes), so that a refactoring can be compared with the build before it. Synthetic data only.
const app = require('./harness.js'), { task, entry, at, iso } = require('./seed.js');

const AREAS = ['#sum', '#cats', '#views', '#tabs', '#calMode', '#list', '#plan', '#cal', '#time', '#aiOut'];

/* Runs in the page. Takes a snapshot of what is drawn and of what was written since the last one. */
const shot = areas => {
  /* the fitted panes' height depends on the running entrance animations: leave the number out */
  const squeeze = s => String(s).replace(/\s+/g, ' ')
    .replace(/(data-fit="[^"]*" style="(?:max-)?height: )[\d.]+px/g, '$1*').trim();
  const vals = el => [...el.querySelectorAll('input,select,textarea')].map(f =>
    `${f.type}:${f.value}${f.checked ? ':x' : ''}${f.disabled ? ':off' : ''}`).join('|');
  const scroll = el => [...el.querySelectorAll('.tlScroll,.tlSide,.pgrid,.oside,.dktbl,.dkdet')]
    .map(e => e.scrollLeft + ',' + e.scrollTop).join(';');
  const out = {};
  for (const s of areas) {
    const el = document.querySelector(s);
    if (el.hidden) { out[s] = 'hidden'; continue; }
    out[s] = squeeze(el.innerHTML) + '\nvalues ' + vals(el) + '\nscroll ' + scroll(el);
  }
  for (const d of document.querySelectorAll('dialog[open],#tlPop:not([hidden]),#tlMenu:not([hidden])'))
    out['open ' + d.id] = squeeze(d.innerText) + '\nvalues ' + vals(d);
  const chip = document.getElementById('tlChip');
  out.chip = chip.hidden ? 'hidden' : squeeze(chip.innerText);
  const t = id => document.getElementById(id);
  out.toast = [t('tMsg').textContent, t('tUndo').style.display, t('tLog').textContent].join(' / ');
  out.body = [document.body.className, document.body.dataset.tab, document.title, location.hash].join(' / ');
  out.focus = document.activeElement ? document.activeElement.tagName + ' ' +
    [...document.activeElement.attributes].map(a => a.name + '=' + a.value).join(' ') : '';
  out.writes = JSON.stringify(window.__log.splice(0));
  out.calls = JSON.stringify(window.__calls.splice(0).filter(c => /create|update|delete/.test(c[0])));
  return out;
};

/* ---------- seed ---------- */
const local = (d, h, m = 0) => iso(d, h, m).slice(0, 16);
const planned = (d, h1, h2, id, cal = 'u') => ({ start: local(d, h1), end: local(d, h2), calId: cal, eventId: id });
const old = (iso1, iso2, taskId, title, extra = {}) =>
  ({ startMs: Date.parse(iso1), endMs: Date.parse(iso2), pauses: [], taskId, title, course: '',
    activity: 'Preparation', note: '', source: 'manual', ...extra });

const seed = () => ({
  a: task('Prepare <sample> worksheet', 'Tutoring', '2026-12-23',
    { effort: 90, note: 'Note "one"', plan: planned(22, 9, 11, 'ev-a', 't') }),
  b: task('Grade practice quiz', 'Uni', '2026-12-22', { plan: planned(22, 15, 16, 'ev-b'), time: '18:00' }),
  c: task('Water the plants', 'Privat', '2026-12-28', { repeat: 'weekly', effort: 15, flexible: true }),
  d: task('Read chapter three', 'Uni', '2026-12-24',
    { subs: [{ t: 'First half', d: true }, { t: 'Second half', d: false }], effort: 0 }),
  e: task('Send summary', 'Tutoring', '2026-12-18', { planGone: true, time: '12:00' }),
  f: task('Tidy the desk', 'Privat', '2026-12-21', { done: true, doneAt: at(21, 18) }),
  g: task('Plan the course', 'Uni', '2027-01-15', { effort: 0, subs: [
    { t: 'Outline', child: 'g1' }, { t: 'Slides', child: 'g2' }, { t: 'Handout', child: 'g3' }, { t: 'Loose', d: false }] }),
  g1: task('Plan the course: Outline', 'Uni', '2027-01-15', { parent: 'g', done: true, doneAt: at(22, 8) }),
  g2: task('Plan the course: Slides', 'Uni', '2027-01-15', { parent: 'g', effort: 120, plan: planned(23, 14, 16, 'ev-g2') }),
  g3: task('Plan the course: Handout', 'Uni', '2026-12-26', { parent: 'g', effort: 60 }),
  h: task('Late block', 'Uni', '2026-12-23', { effort: 120, plan: planned(28, 10, 12, 'ev-h') }),
  i: task('Someday <b>idea</b>', 'Privat', '', { effort: 0 }),
  j: task('Due today, unplanned', 'Tutoring', '2026-12-22', { effort: 45 }),
  k: task('Far away', 'Uni', '2027-03-01', { repeat: 'monthly' }),
  l: task('Done today', 'Uni', '2026-12-22', { done: true, doneAt: at(22, 10) }),
  m: task('Morning block passed', 'Uni', '2026-12-29', { plan: planned(22, 7, 8, 'ev-m') }),
  n: task('Yesterday block', 'Uni', '2026-12-29', { plan: planned(21, 10, 11, 'ev-n') }),
  o: task('Partly done', 'Uni', '2026-12-29', { effort: 120, plan: planned(24, 10, 11, 'ev-o'),
    progress: { pct: 40, atMin: 0 } }),
  _tl_1: entry(22, 9, 0, 10, 30, 'a', 'Prepare <sample> worksheet', { pauses: [{ from: at(22, 9, 45), to: at(22, 9, 55) }] }),
  _tl_2: entry(22, 11, 0, 11, 45, 'd', 'Read chapter three', { note: 'first <half>' }),
  _tl_2b: entry(22, 11, 20, 12, 10, 'b', 'Grade practice quiz', { activity: 'Correction', source: 'manual' }),
  _tl_2c: entry(22, 6, 0, 6, 40, '', 'General work', { source: 'plan' }),
  _tl_ev: entry(22, 8, 5, 8, 55, '', 'Sample seminar', { eventKey: 'e:ev-1', cat: 'Uni', activity: 'Teaching' }),
  _tl_3: entry(21, 19, 30, 21, 0, 'b', 'Grade practice quiz', { activity: 'Correction' }),
  _tl_4: entry(19, 10, 0, 14, 0, 'e', 'Send summary', { course: 'Course one' }),
  _tl_5: entry(8, 14, 0, 15, 30, 'a', 'Prepare <sample> worksheet'),
  _tl_6: entry(18, 9, 0, 10, 0, 'g2', 'Plan the course › Slides', { course: 'Slides' }),
  _tl_7: entry(17, 9, 0, 9, 45, 'o', 'Partly done'),
  _tl_q: old('2026-10-05T10:00:00+02:00', '2026-10-05T12:00:00+02:00', 'a', 'Prepare <sample> worksheet'),
  _tl_y: old('2026-03-09T10:00:00+01:00', '2026-03-09T11:30:00+01:00', 'e', 'Send summary', { course: 'Course one' }),
  _templates: { list: [{ name: 'Sheet', title: 'Sheet #', cat: 'Uni', days: 7, subs: [['Write', 60], ['Check', 30]] },
    { name: 'Plain', title: 'Plain', cat: 'Privat', days: 3, subs: [], effort: 30 }] },
  '_dp_2026-12-22': { moves: { ['t:b|' + local(22, 15)]: { s: at(22, 16), e: at(22, 17) } },
    extras: [{ key: 'x:1', taskId: 'o', title: 'Partly done', cat: 'Uni', s: at(22, 19), e: at(22, 20) }] }
});

const ev = (id, summary, d1, h1, d2, h2, extra = {}) =>
  ({ id, summary, start: { dateTime: iso(d1, h1) }, end: { dateTime: iso(d2, h2) }, ...extra });
const day = (id, summary, from, to) => ({ id, summary, start: { date: from }, end: { date: to } });
const events = () => ({
  u: [ev('ev-a', 'Prepare sample worksheet', 22, 9, 22, 11), ev('ev-b', 'Grade practice quiz', 22, 15, 22, 16),
    ev('ev-g2', 'Plan the course: Slides', 23, 14, 23, 16), ev('ev-h', 'Late block', 28, 10, 28, 12),
    ev('ev-m', 'Morning block passed', 22, 7, 22, 8), ev('ev-n', 'Yesterday block', 21, 10, 21, 11),
    ev('ev-o', 'Partly done', 24, 10, 24, 11),
    ev('ev-1', 'Sample seminar', 22, 8, 22, 9, { location: 'Room <1>' }),
    ev('ev-d', 'Deadline: hand in', 23, 12, 23, 13), ev('ev-dl', 'Abgabe: old', 21, 12, 21, 13),
    day('ev-all', 'All day thing', '2026-12-22', '2026-12-23')],
  t: [ev('ev-2', 'Sample lesson', 22, 17, 22, 18, { location: 'Room 2' }), ev('ev-3', 'Sample lesson', 23, 10, 23, 12),
    ev('ev-3b', 'Overlapping lesson', 23, 11, 23, 13), ev('ev-3c', 'Third', 23, 11, 23, 12),
    ev('ev-tr', 'Transparent', 24, 9, 24, 12, { transparency: 'transparent' })],
  p: [ev('ev-4', 'Sport', 24, 18, 24, 19), ev('ev-mt', 'Trip (Tag 1/2)', 26, 8, 26, 22),
    ev('ev-night', 'Night shift', 27, 22, 28, 2), ev('ev-early', 'Early', 29, 5, 29, 6),
    ...[1, 2, 3, 4, 5].map(n => ev('ev-x' + n, 'Extra ' + n, 30, 8 + n, 30, 9 + n))]
});

/* ---------- a session: open the app, give the steps a few verbs ---------- */
async function session(name, out, fn, options = {}, docs = seed()) {
  await app(docs, async ({ page, T, go }) => {
    let n = 0;
    const s = {
      page, T, go,
      async snap(label) { out.push([`${name} ${++n}: ${label}`, await page.evaluate(shot, AREAS)]); },
      /* click the i-th match through the DOM, so that hidden or covered controls work too */
      async click(sel, label = sel, i = 0, wait = 400) {
        const found = await page.evaluate(([q, k]) => {
          const el = document.querySelectorAll(q)[k];
          if (el) el.click();
          return !!el;
        }, [sel, i]);
        await go(wait);
        await s.snap(label + (i ? ' #' + i : '') + (found ? '' : ' (missing)'));
        return found;
      },
      count: sel => page.locator(sel).count(),
      async set(sel, value, type = 'change', label = sel, i = 0) {
        const found = await page.evaluate(([q, k, v, t]) => {
          const el = document.querySelectorAll(q)[k];
          if (!el) return false;
          if (el.type === 'checkbox') el.checked = v; else el.value = v;
          el.dispatchEvent(new Event(t, { bubbles: true }));
          return true;
        }, [sel, i, value, type]);
        await go(400);
        await s.snap(`${label} = ${value} (${type})${found ? '' : ' (missing)'}`);
      },
      /* close whatever an action opened */
      async close() {
        await page.evaluate(() => {
          document.querySelectorAll('dialog[open]').forEach(d => d.close());
          document.getElementById('tlPop').hidden = true;
          document.getElementById('tlMenu').hidden = true;
        });
        await go(100);
      }
    };
    /* a smooth scroll runs in real time: jump instead, so that the positions do not depend on the machine */
    await page.evaluate(() => {
      const scroll = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (o) { scroll.call(this, { ...o, behavior: 'instant' }); };
    });
    await go(4000);                       // the archive saves itself after 3 s
    await fn(s);
  }, { events: events(), ...options });
}

/* normalised snapshots of all sessions, 4 at a time */
async function capture(sessions, options = {}) {
  const names = Object.keys(sessions), results = {};
  const queue = [...names];
  const worker = async () => {
    while (queue.length) {
      const name = queue.shift(), out = results[name] = [];
      const { fn, opts = {}, docs } = sessions[name];
      try { await session(name, out, fn, { ...opts, ...options }, docs ? docs() : seed()); }
      catch (e) { e.message = name + ': ' + e.message; throw e; }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return names.flatMap(n => results[n]);
}
module.exports = { capture, seed, events, local, planned };
