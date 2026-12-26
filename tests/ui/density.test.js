// Overviews fit the window (LAYOUT.md): Today and Goals with the example day, at three sizes, with 3 to 20 goals.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process'), root = path.join(__dirname, '../..');
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT || path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'playwright')); }

(async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-')), 'copy.html');
  const mark = /\n\}\s*\n\/\* European date/, html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, mark);
  fs.writeFileSync(file, html.replace(mark, m => '\nwindow.T=s=>eval(s);' + m));
  const b = await pw.chromium.launch();
  await Promise.all([[1366, 768], [1536, 864], [1920, 1080]].map(async ([width, height]) => {
    const at = `${width}x${height}: `, c = await b.newContext({ viewport: { width, height }, timezoneId: 'Europe/Vienna', reducedMotion: 'reduce' });
    await c.route(/^https?:/, r => r.abort());
    const page = await c.newPage(), errors = [], T = s => page.evaluate(x => window.T(x), s), wait = ms => page.waitForTimeout(ms);
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => self === top && localStorage.setItem('morrow-example', 'on')); await page.goto('file://' + file); await page.waitForFunction(() => window.T?.('loaded')); await wait(1200); await T('(setTab("today"), 0)'); await wait(700);
    const scrolls = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

    const home = await page.evaluate(() => { const r = s => { const x = document.querySelector(s).getBoundingClientRect(); return { w: x.width, b: x.bottom }; };
      return { a: r('#hmAhead'), f: r('#wsFood'), days: [...document.querySelectorAll('.hmDay')].map(x => x.innerText), over: document.querySelectorAll('.hmOver').length, table: document.querySelector('#wsFood').innerText, needs: document.querySelector('#hmDue').innerText }; });
    assert.ok(await scrolls() <= 0, at + 'Today does not scroll'); assert.strictEqual(home.over, 0);
    assert.ok(Math.abs(home.a.w - home.f.w) < 1, at + 'equal columns'); assert.ok(Math.abs(home.a.b - home.f.b) < 1, at + 'end on one line');
    assert.strictEqual(home.days.length, 7);
    for (const d of home.days) assert.match(d, /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s*\d+\s+\S[^]*\s([\d.]+h|—)$/, at + d);
    assert.match(home.table, /2 items missing/); assert.match(home.table, /Eaten/); assert.doesNotMatch(home.table, /Salmon,|Spring onions/);
    assert.match(home.needs, /conflict\s+30 min overlap/);
    await page.click('.hmDays li:nth-child(4) button'); await wait(400);
    assert.strictEqual(await T('tab + ymd(anchor)'), 'plan2026-12-29', 'a day opens the calendar there');

    for (const n of [3, 6, 9, 12, 20]) {
      await T(`(() => { const D = pvAll().docs, own = (window.__own ||= [...D].filter(([k]) => k.startsWith("_lg_pv")).map((x) => structuredClone(x[1])));
        for (const k of [...D.keys()]) if (k.startsWith("_lg_")) D.delete(k);
        for (let i = 0; i < ${n}; i++) D.set("_lg_t" + i, { ...own[i % own.length], name: "Goal " + i });
        col.doc("zz").delete(); wsOpen("#goals"); return 1; })()`);
      await page.waitForFunction(k => document.querySelectorAll('#lfGoalsP tr').length === k, n); await wait(150);
      const g = await page.evaluate(() => { const e = document.querySelector('#lfGoalsP .pnb'); return { more: e.scrollHeight - e.clientHeight, row: Math.min(...[...e.querySelectorAll('tr')].map(x => x.offsetHeight)) }; });
      assert.ok(await scrolls() <= 0, at + 'Goals does not scroll as a page'); assert.ok(g.row >= 36, at + 'readable rows');
      /* 12 fit too, unless the timer bar takes its part of a low window */
      if (n !== 12) assert.strictEqual(g.more > 1, n === 20, `${at}${n} goals, ${g.more} px over`);
    }
    assert.deepStrictEqual(errors, []); await c.close();
  }));
  await b.close(); console.log('ok density');
})().catch(e => { console.error(e); process.exit(1); });
