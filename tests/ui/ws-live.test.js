// A phone and Morrow on the computer, one database. curl is the real one; the database, its sign-in and the script of the sheet
// are the stand-ins of Morrow Table's own tests. Needs the folder of KogsScanner (TABLE_DIR, else beside this one).
const assert = require('assert'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const TABLE = process.env.TABLE_DIR || path.join(__dirname, '../../../kogsscanner');
if (!fs.existsSync(path.join(TABLE, 'nutrition/tests/devices.js'))) { console.log('skipped ws-live: KogsScanner is not here'); process.exit(0); }
const app = require('./harness.js'), { world } = require(path.join(TABLE, 'nutrition/tests/devices.js'));

(async () => {
  const w = await world({}), phone = await w.device('phone');
  const run = (t, o) => phone.evaluate(([t, o]) => App.run({ t, ...o }), [t, o]);
  await run('recipe.save', { recipe: { id: 'r1', name: 'Käse-Lachs „Süß“', serves: 2, total: 20, ing: [{ n: 'Lachs', q: 300, u: 'g' }], steps: ['Kochen.'] } });
  const seen = [], procs = new Map(); let bad = false;
  try {
    await app({}, async ({ page, T, go, docs, errs }) => {
      /* the installed app: a program that is started, its input, what it says, and that it can be ended */
      await page.exposeFunction('__spawn', (id, args, input) => {
        seen.push(args.join(' '));
        const conf = input.replace(/https:\/\/live\.firebaseio\.com/g, w.live.url).replace(/https:\/\/(identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword)/, w.live.url + '/auth').replace(/https:\/\/securetoken\.googleapis\.com\/v1\/token/, w.live.url + '/token').replace(/"=https"/g, '"=http,https"');
        const p = spawn('curl', args, { env: { ...process.env, NO_PROXY: '*', no_proxy: '*' } }); procs.set(id, p);
        p.stdout.setEncoding('utf8'); const tell = (e, x) => page.evaluate(([i, e, x]) => window.__on[i]?.[e]?.(x), [id, e, x]).catch(() => {});
        p.stdout.on('data', d => tell('data', d)); p.on('close', c => tell('close', c)); p.stdin.end(conf);
      });
      await page.exposeFunction('__kill', id => { procs.get(id)?.kill(); });
      await page.evaluate(() => { let n = 0; window.__on = {}; window.__perm = 'prompt';
        window.__dk = { permissions: { state: async () => window.__perm, request: async () => { window.__perm = 'granted'; return { 'full-access': 'granted' }; } },
          childProcess: { spawn: (c, a) => { const id = ++n, h = window.__on[id] = {}; let text = ''; return { stdin: { write: async t => { text += t; }, end: async () => window.__spawn(id, a, text) }, stdout: { on: (e, f) => { h.data = f; } }, on: (e, f) => { h[e] = f; }, kill: async () => window.__kill(id) }; } } }; });
      await T('wuInit(window.__dk)');
      const until = async (f, what, n = 100) => { const t = Date.now(); for (let i = 0; i < n; i++) { if (await f()) return Date.now() - t; await go(150); await page.waitForTimeout(30); } throw new Error('did not happen: ' + what); };
      await T('setTab("food")'); await until(() => page.frames().length > 1, 'the frame'); const table = page.frames().at(-1);
      await until(() => table.evaluate(() => !!window.App?.go), 'the app');
      await table.evaluate(() => App.go('#more/sync')); await go(300);
      const form = table.locator('form').first();
      await form.locator('textarea').fill('const firebaseConfig = { apiKey: "AIzaSyTestTestTestTestTest", databaseURL: "https://live.firebaseio.com" };');
      await form.locator('input[type=email]').fill('me@example.com'); await form.locator('input[type=password]').fill('right-password'); // Morrow shows the frame a little smaller at this size; the tool's own click does not know that and lands below the button
      const inside = await form.evaluate(f => { const r = f.querySelector('button[type=submit]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: innerWidth }; });
      const frame = await (await table.frameElement()).boundingBox(), scale = frame.width / inside.w;
      const press = () => page.mouse.click(frame.x + inside.x * scale, frame.y + inside.y * scale), why = t => form.getByText(t).waitFor({ timeout: 8000 });
      // what stops the sign-in is said as it is
      await T('wuInit(null)'); await press(); await why('needs the installed Morrow app');
      await page.evaluate(() => { const d = window.__dk.childProcess, real = d.spawn; window.__real = () => { d.spawn = real; }; d.spawn = () => { const on = {}; return { stdin: { write: async () => {}, end: async () => on.close(35) }, stdout: { on() {} }, on: (e, f) => { on[e] = f; }, kill: async () => {} }; }; });
      await T('wuInit(window.__dk)'); await form.locator('button[type=submit]').evaluate(b => b.click()); await why('(curl 35)'); await page.evaluate(() => window.__real());
      await form.locator('button[type=submit]').evaluate(b => b.click()); console.log('ok   why a sign-in did not work');
      await until(() => table.evaluate(() => Syncing.state().s === 'ok'), 'live sync on the computer');
      await until(() => table.evaluate(() => Store.state.recipes.r1?.name === 'Käse-Lachs „Süß“'), 'the recipe of the phone');
      assert.ok(!seen.some(a => /refresh|auth=|right-password/.test(a)), 'no secret among the arguments');
      console.log('ok   signed in through curl, umlauts arrive whole');
      // shopping both ways
      await run('shop.add', { items: [{ name: 'Hühnerbrust', q: 500, u: 'g' }] });
      await until(() => table.evaluate(() => Object.values(Store.state.shop).some(i => i.name === 'Hühnerbrust')), 'shopping on the computer');
      await table.evaluate(() => { const i = Object.values(Store.state.shop)[0]; App.run({ t: 'shop.check', itemId: i.id, checked: true }); });
      await until(() => phone.evaluate(() => Object.values(Store.state.shop)[0].checked), 'the tick on the phone'); console.log('ok   shopping both ways');
      // water: phone → Today of Morrow → phone
      const today = await phone.evaluate(() => App.today());
      await phone.evaluate(() => Plan.drink(App.today(), 500));
      await until(() => T('hwDay().ml').then(x => x === 500), 'the glass in Morrow');
      await T('setTab("today")'); await go(500); await page.click('#hmWater [data-ml="250"]');
      await until(() => phone.evaluate(() => Plan.water(App.today()).ml === 750), 'the glass of Morrow on the phone');
      await phone.evaluate(() => Plan.undoWater(App.today())); const rest = await phone.evaluate(() => Plan.water(App.today()).ml); assert.ok(rest === 250 || rest === 500); await until(() => T('hwDay().ml').then(x => x === rest), 'taken back in Morrow');
      await page.click('#hmWater [data-lf="hwUndo"]'); await until(() => phone.evaluate(() => Plan.water(App.today()).ml === 0), 'taken back on the phone'); await go(1500);
      assert.equal(await T('hwDay().ml'), 0); console.log('ok   water both ways, nothing twice');
      // the plan: phone → Meal planning → phone
      const day = await phone.evaluate(() => KN.addDays(App.today(), 1));
      const plan = () => phone.evaluate(d => { const x = Plan.at(d, 'dinner'); return x && [x.kind, x.recipeId, !!x.want]; }, day);
      await phone.evaluate(d => Plan.set(d, 'dinner', { kind: 'cook', recipeId: 'r1', portions: 2, t: '19:00' }), day);
      const slot = k => T(`JSON.stringify(lmvWeek(lmvWeekId("${day}")).slots["${k}"] || null)`).then(JSON.parse);
      await until(async () => (await slot(day + '.dinner'))?.kind === 'cook', 'the dish in Meal planning');
      await until(async () => (await plan())?.[2] === false, 'taken over, said to the phone'); assert.deepStrictEqual(await plan(), ['cook', 'r1', false]);
      assert.equal(await T(`Object.keys(lmvWeek(lmvWeekId("${day}")).batches).length`), 1);
      await phone.evaluate(d => Plan.move(d + '.dinner', d + '.lunch'), day);
      await until(async () => (await slot(day + '.lunch'))?.kind === 'cook' && !(await slot(day + '.dinner')), 'moved in Meal planning');
      await until(() => phone.evaluate(d => !Plan.at(d, 'dinner') && Plan.at(d, 'lunch')?.recipeId === 'r1' && !Plan.at(d, 'lunch').want, day), 'moved on the phone');
      assert.equal(await T(`Object.keys(lmvWeek(lmvWeekId("${day}")).batches).length`), 1, 'still one dish to cook');
      await phone.evaluate(d => Plan.set(d, 'lunch', { kind: 'none' }), day); await until(async () => (await slot(day + '.lunch'))?.kind === 'none', 'skipped');
      assert.equal(await T(`Object.keys(lmvWeek(lmvWeekId("${day}")).batches).length`), 0, 'nothing left to cook');
      await T(`void lmvSetSlot("${day}.breakfast", { kind: "out", note: "Café" }, "")`); await until(() => phone.evaluate(d => Plan.at(d, 'breakfast')?.name === 'Café', day), 'a change of Morrow on the phone');
      console.log('ok   meal plan both ways');
      // "Plan my meals" on the phone: a dish for two days, one meal provided; next week, saved in one step
      const mon = await phone.evaluate(() => KN.addDays(KN.monday(App.today()), 7)), [a, b, c] = [0, 1, 2].map(n => new Date(Date.parse(mon) + n * 864e5).toISOString().slice(0, 10));
      await phone.evaluate(([a, b, c]) => {
        const k = [a + '.dinner', b + '.lunch', c + '.lunch'], meals = { [k[1]]: { kind: 'left', from: k[0], recipeId: 'r1' }, [k[0]]: { kind: 'cook', recipeId: 'r1' }, [k[2]]: { kind: 'none', name: 'Food provided' } };
        App.run(MealPlan.ops({ sel: k, meals }, 1, 'x'));
      }, [a, b, c]);
      const wk = () => T(`JSON.stringify(lmvWeek(lmvWeekId("${a}")))`).then(JSON.parse);
      await until(async () => { const { slots } = await wk(); return slots[c + '.lunch'] && slots[b + '.lunch'] && slots[a + '.dinner']; }, 'the plan of the phone in Meal planning');
      const { slots, batches } = await wk(), dish = batches[slots[a + '.dinner'].batch];
      assert.deepStrictEqual([slots[b + '.lunch'].kind, slots[b + '.lunch'].batch, slots[c + '.lunch'].note], ['left', slots[a + '.dinner'].batch, 'Food provided']);
      assert.deepStrictEqual([Object.keys(batches).length, dish.portions, dish.d, !!dish.done], [1, 2, a, false]);
      await until(() => phone.evaluate(d => Plan.at(d, 'lunch')?.name === 'Food provided' && !Plan.at(d, 'lunch').want, c), 'taken over, said to the phone');
      console.log('ok   a week planned on the phone');
      // Morrow is closed, the phone goes on; opened again it catches up
      assert.deepStrictEqual(errs?.filter?.(e => !/mock/.test(e)) || [], []);
      if (process.argv[2]) { await T('setTab("food")'); await go(500); await table.evaluate(() => App.go('#more/sync')); await go(400); await page.screenshot({ path: process.argv[2] }); }
    }, { now: new Date().toISOString(), viewport: { width: 1081, height: 750 } });
    assert.deepStrictEqual(phone.errors, []);
  } catch (e) { bad = true; console.error(e); }
  for (const p of procs.values()) p.kill();
  await w.close();
  if (!bad) console.log('ok ws-live');
  process.exit(bad ? 1 : 0);
})();
