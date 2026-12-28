// "Plan my meals" (src/js/life-meal-plan.js) without a page: the acceptance cases of the specification, made-up data.
// Run: node tests/life-meal-plan.test.js
process.env.TZ = 'Europe/Vienna';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
const store = read('life-store.js'), safe = store.slice(store.indexOf('function lfSafe('), store.indexOf('const lfNewId'));
const names = 'MP_PREFS,mpDay,mpPlace,mpFit,mpTimes,mpPool,mpRank,mpEvening,mpWindows,mpSequence,mpPlan,mpShopping,mpTraining,mpLearn,mpAffinity,mpShopDay,mpSpread,lfAdd,lwHm';
const L = new Function(['life-core.js', 'life-week-core.js', 'life-week-rules.js', 'life-meal-core.js', 'life-meal-plan.js'].map(read).join('\n') + safe + ';return {' + names + '}')();
const eq = assert.deepStrictEqual, ok = assert.ok;
const at = (d, h, m = 0) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h, m).getTime();
const MON = '2026-12-28', SUN = '2026-12-27', NOW = at('2026-12-22', 10);
const P = { ...L.MP_PREFS, way: 60, to: 19.5, hard: 21, quick: 0, gymGap: 120 };
const dish = (id, total, extra = {}) => ({ id, name: 'Dish ' + id, serves: 2, active: Math.min(total, 20), total, tags: [], keeps: 4, steps: 'Simmer for a while.',
  ing: [{ n: id + 'fish', q: 200, u: 'g', aisle: 'meat & fish' }, { n: id + 'grain', q: 100, u: 'g', aisle: 'dry goods' }], ...extra });
const slow = ['a', 'b', 'c', 'd'].map((x, i) => dish(x, 40 + i * 5)), fast = ['q', 'r', 's', 't'].map((x) => dish(x, 10));
const ev = (d, a, b, name = 'Seminar', more = {}) => ({ id: name + d, name, s: at(d, Math.floor(a), (a % 1) * 60), e: at(d, Math.floor(b), Math.round((b % 1) * 60)), kind: 'event', loc: 'Campus', ...more });
const span = (from, n) => Array.from({ length: n }, (_, i) => L.lfAdd(from, i));
const daysOf = (events, prefs = P, more = {}) => span('2026-12-22', 13).map((d) => L.mpDay({ d, events, prefs, ...more[d] }));
const dinners = (from, n) => span(from, n).map((d) => d + '.dinner');
const plan = (o) => L.mpPlan({ key: 'w', now: NOW, mon: MON, prefs: P, recipes: slow, pantry: null, ...o });
const t = L.lwHm;

/* 16:30 + 60 min = 17:30, once */
const tue = '2026-12-29';
eq(t(L.mpDay({ d: tue, events: [ev(tue, 9, 16.5)], prefs: P }).home), '17:30');
eq(t(L.mpDay({ d: tue, events: [ev(tue, 9, 16.5), ev(tue, 16.5, 17.5, 'Zugfahrt', { loc: '' })], prefs: P }).home), '17:30', 'a way in the calendar is not added again');
const remote = L.mpDay({ d: tue, events: [ev(tue, 9, 16.5, 'Seminar', { loc: 'https://zoom.us/j/1' })], prefs: P });
eq([remote.home, remote.est], [null, false], 'no way home from a remote seminar');
eq(L.mpDay({ d: tue, events: [ev(tue, 9, 16.5, 'Lecture', { loc: '' })], prefs: P }).est, true, 'no place in the calendar: a guess');
eq(L.mpDay({ d: tue, events: [], prefs: P }).est, true);
eq(t(L.mpDay({ d: tue, events: [ev(tue, 9, 16.5)], prefs: P, home: '18:10' }).home), '18:10');
eq(L.mpPlace({ name: 'Lecture (Tag 2/4)' }, { lecture: 'home' }).at, 'home', 'what the user said about a name');
/* two visits home stay two */
const twice = L.mpDay({ d: tue, events: [ev(tue, 9, 12), ev(tue, 16, 17)], prefs: P });
eq(twice.free.map((f) => [t(f.s), t(f.e)]), [['06:30', '08:00'], ['13:00', '15:00'], ['18:00', '00:00']]);

/* 19:10 at home: 15 minutes are in time, 40 are late but possible until the hard limit */
const late = L.mpDay({ d: tue, events: [], prefs: P, home: '19:10' });
const fit = (day, min, prefs = P) => { const f = L.mpFit(day, L.mpTimes(dish('x', min), prefs), prefs); return f && [t(f.serve), f.tier]; };
eq([fit(late, 15), fit(late, 40), fit(late, 120)], [['19:25', 0], ['19:50', 2], null]);
eq(fit(late, 20, { ...P, to: 19, quick: 20 }), ['19:30', 1], 'a quick meal later is fine for who says so');

/* dinner 18:00–18:25, training 20:25 at the earliest; the way counts on its own */
const evening = L.mpDay({ d: tue, events: [ev(tue, 20.5, 21.5, 'Gym')], prefs: { ...P, gymWay: 0 }, home: '17:30' });
eq(fit(evening, 20, { ...P, gymWay: 0 }), ['18:00', 0]);
ok(!L.mpFit(L.mpDay({ d: tue, events: [ev(tue, 20, 21, 'Gym')], prefs: { ...P, gymWay: 0 }, home: '17:30' }), { total: 30, eat: 25, clean: 10 }, P)
  || t(L.mpFit(L.mpDay({ d: tue, events: [ev(tue, 20, 21, 'Gym')], prefs: { ...P, gymWay: 0 }, home: '17:30' }), { total: 30, eat: 25, clean: 10 }, P).serve) !== '18:00');
const train = L.mpTraining(L.mpDay({ d: tue, events: [], prefs: P, home: '17:30' }), { kind: 'fresh', serve: at(tue, 18) }, 60, { ...P, gymWay: 0 });
eq([train.at(-1).how, t(train.at(-1).s)], ['after', '20:25']);
/* straight from work to the gym: no visit home in between */
const direct = L.mpDay({ d: tue, events: [ev(tue, 9, 17), ev(tue, 17.75, 19, 'Gym')], prefs: P });
eq(direct.spans.length, 1);

/* every opening hour and both sides of midnight: New Year's shops */
ok(L.mpShopping({ needs: [{ key: 'x', at: at(SUN, 16) }], days: daysOf([]), now: at('2026-12-25', 11), prefs: P }).trip === null, 'closed 25, 26 and 27 December');
const trip = L.mpShopping({ needs: [{ key: 'x', at: at(MON, 18) }], days: daysOf([ev(MON, 9, 16)]), now: at('2026-12-25', 11), prefs: P });
eq([trip.trip.d, trip.trip.way, trip.closed], [MON, true, ['2026-12-25', '2026-12-26', SUN]]);
eq(L.mpShopDay(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-09']).v, 6);

/* fresh wins: home by six with dishes that fit */
const calm = daysOf(span(MON, 4).map((d) => ev(d, 9, 16.5)));
let r = plan({ slots: dinners(MON, 4), days: calm, recipes: [...slow, ...fast] });
eq([r.options[0].id, r.options[0].sessions.length, r.options[0].open.length], ['fresh', 0, 0]);
eq(new Set(Object.values(r.options[0].meals).map((m) => m.recipe)).size, 4, 'four different dishes without any history');
eq(Object.values(r.evenings).map((e) => e.level), Array(4).fill('easy'));

/* busy wins: three late returns and no quick dish → exactly those, on Sunday */
const busy = daysOf([ev(MON, 9, 16), ...span('2026-12-29', 3).map((d) => ev(d, 9, 18.75))]);
r = plan({ slots: dinners(MON, 4), days: busy });
const best = r.options[0];
eq([best.id, best.sessions[0].d, best.sessions[0].slots], ['prep', SUN, dinners('2026-12-29', 3)]);
eq([best.meals[MON + '.dinner'].kind, best.sessions[0].dishes.reduce((n, x) => n + x.portions, 0)], ['fresh', 3]);
ok(best.m.late === 0 && r.options.some((o) => o.id === 'fresh' && o.m.late === 3));
/* favourites of ten minutes change that */
eq(plan({ slots: dinners(MON, 4), days: busy.map((d) => d), recipes: fast, prefs: { ...P, to: 20.5 } }).options[0].id, 'fresh');
/* a refusal holds, also when it is planned again */
for (const seed of [0, 1, 2]) ok(plan({ slots: dinners(MON, 4), days: busy, declined: true, seed }).options.every((o) => !o.sessions.length));
/* deterministic */
eq(JSON.stringify(plan({ slots: dinners(MON, 4), days: busy })), JSON.stringify(plan({ slots: dinners(MON, 4), days: busy, recipes: [...slow].reverse() })));

/* storage: nobody said how long it keeps → nothing for Thursday, and it is asked */
r = plan({ slots: dinners(MON, 4), days: busy, recipes: slow.map((x) => ({ ...x, keeps: null })) });
ok(r.asks.includes('keeps') && r.options.every((o) => o.sessions.every((s) => s.slots.every((k) => k.slice(0, 10) <= MON))));
/* keeps three days: Sunday does not reach Thursday, frozen it does */
const reach = (x) => plan({ slots: dinners(MON, 4), days: busy, recipes: slow.map((y) => ({ ...y, ...x })), cover: dinners(MON, 4), strat: 'prep' }).options[0].sessions[0].slots.at(-1);
eq([reach({ keeps: 3 }), reach({ keeps: 3, freeze: true })], ['2026-12-30.dinner', '2026-12-31.dinner']);

/* across the year: Sunday to Wednesday, then Monday to Thursday; four portions, one session, nothing left behind */
const cross = (from) => plan({ slots: [SUN + '.dinner', ...dinners(MON, 4)], days: daysOf([]), cover: dinners(from, 4), strat: 'prep', ses: { d: SUN, s: at(SUN, 14), min: 120 } }).options[0];
for (const from of [SUN, MON]) {
  const o = cross(from);
  eq([o.sessions.length, o.sessions[0].dishes.reduce((n, x) => n + x.portions, 0), o.sessions[0].slots], [1, 4, dinners(from, 4)]);
}
ok(cross(MON).meals[SUN + '.dinner'].kind === 'fresh', 'no stale Sunday portion');
/* Sunday is taken: another evening, or two sessions */
const noSun = daysOf([ev(SUN, 8, 22, 'Family'), ev('2026-12-26', 8, 22, 'Family'), ...span('2026-12-29', 3).map((d) => ev(d, 9, 18.75))]);
r = plan({ slots: dinners(MON, 4), days: noSun, strat: 'prep' });
ok(r.options[0].sessions.every((s) => s.d !== SUN));
r = plan({ slots: dinners(MON, 4), days: daysOf([]), cover: dinners(MON, 4), strat: 'prep', ses: { s: at(SUN, 16), min: 90 }, ses2: { s: at(tue, 19), min: 90 } });
eq(r.options[0].sessions.length, 2);

/* patterns, and a session that is too short for two dishes */
eq([L.mpSpread(4, 2, 'alt'), L.mpSpread(4, 2, 'pair'), L.mpSpread(3, 1, 'alt')], [[0, 1, 0, 1], [0, 0, 1, 1], [0, 0, 0]]);
r = plan({ slots: dinners(MON, 4), days: busy, cover: dinners(MON, 4), strat: 'prep', variety: 'max', ses: { s: at(SUN, 16), min: 70 } });
ok(r.options[0].sessions[0].dishes.length < 4 && r.options[0].notes.length, 'the time limits the variety, and says so');
/* hands are never in two pots; without steps nothing is overlapped */
const quiet = [dish('a', 60, { steps: '' }), dish('b', 60, { steps: '' })].map((x) => ({ r: x }));
eq([L.mpSequence(quiet, P).total, L.mpSequence(quiet, P).est], [60 + 60 + 10 + 15, true]);
ok(L.mpSequence([{ r: dish('a', 60) }, { r: dish('b', 60) }], P).total < 145);
const restingDough = dish('dough', 2880, { active: null, steps: 'Let the dough rest for 48 hours.' }),
  doughTimes = L.mpTimes(restingDough, P),
  doughSequence = L.mpSequence([{ r: restingDough }], P);
eq([doughTimes.total, doughTimes.active, doughTimes.known], [2880, 0, false], 'passive rest is not inferred as hands-on work');
ok(doughSequence.total >= 2880 && doughSequence.active < 60 && doughSequence.est, '48 hours of rest adds no cooking credit');
eq(L.mpPool([restingDough], { ...P, maxActive: 120 }).out[0].why, 'active time is not known');

/* locked meals stay, portions are used once, and only as long as they keep */
r = plan({ slots: dinners(MON, 4), days: calm, locked: { [tue + '.dinner']: { kind: 'fresh', recipe: 'c', name: 'Dish c', batch: 'x', lock: true, tier: 0 } }, seed: 3 });
eq(r.options[0].meals[tue + '.dinner'].batch, 'x');
r = plan({ slots: dinners(MON, 4), days: busy, useStock: true, portions: [{ id: 'old', recipe: 'a', name: 'Dish a', left: 1, d: SUN, until: '2026-12-30' }] });
for (const o of r.options) eq(Object.values(o.meals).filter((m) => m.kind === 'stock').length, 1);

/* words to avoid hold in every plan; an unknown kitchen plans nothing */
r = plan({ slots: dinners(MON, 4), days: busy, prefs: { ...P, avoid: ['afish'] } });
ok(r.options.every((o) => Object.values(o.meals).every((m) => m.recipe !== 'a')));
r = plan({ slots: dinners(MON, 4), days: daysOf([], P, { '2026-12-30': { trip: 'Away' }, '2026-12-31': { trip: 'Away', kitchen: 'none' } }) });
eq(r.options[0].open.map((x) => x.why), ['kitchen not known yet', 'no kitchen that day']);
eq(plan({ slots: dinners(MON, 1), days: calm, recipes: [] }).options[0].open[0].why, 'no recipes yet');

/* breakfast repeats without touching the evenings */
const toast = dish('z', 10, { tags: ['breakfast'] }), both = span(MON, 4).flatMap((d) => [d + '.breakfast', d + '.dinner']);
r = plan({ slots: both, days: calm, recipes: [...slow, toast] });
eq([Object.values(r.options[0].meals).filter((m) => m.recipe === 'z').length, r.options[0].m.dishes, r.options[0].m.n], [4, 4, 4]);

/* ranking: a signal nobody has does not count, a real zero does */
const rank = (pool, ctx) => L.mpRank(pool, { prefs: P, ...ctx });
eq(rank(slow, {}).map((x) => x.score), [1, 1, 1, 1]);
eq(rank([slow[0], { ...slow[1], fav: true }], {})[0].r.id, 'b');
eq(rank([{ ...slow[0], n: { kcal: 600, protein: 15 } }, { ...slow[1], n: { kcal: 500, protein: 50 } }], {})[0].r.id, 'b');
/* learning */
const log = [1, 2, 3, 4].map((w) => ({ week: 'w' + w, strat: 'prep', days: [1, 2, 3, 4], took: ['a'], out: w > 2 ? ['b'] : [] }));
eq([L.mpLearn(log).strat, L.mpLearn(log).days.v, L.mpLearn(log.slice(0, 2))], [{ v: 'prep', n: 4, of: 4 }, [1, 2, 3, 4], {}]);
eq([L.mpAffinity(log).get('a'), L.mpAffinity(log).get('b')], [1, -1]);
/* days somewhere else: what is said about the place, and only prepared food where there is just a microwave */
const lake = { name: 'New Year at the lake (Day 1/3)', days: span('2026-12-30', 3) }, WED = '2026-12-30', THU = '2026-12-31';
const there = L.mpDay({ d: WED, events: [ev(WED, 10, 12.5)], prefs: P, trip: lake, kitchen: 'full' });
eq([there.home, there.est, there.why], [null, false, ['New Year at the lake.']], 'no time "at home" on a trip');
const micro = L.mpDay({ d: WED, events: [], prefs: P, trip: lake, kitchen: 'reheat' });
eq([!!L.mpFit(micro, L.mpTimes(slow[0], P), P), !!L.mpFit(micro, L.mpTimes(slow[0], P, 'left'), P)], [false, true]);
r = plan({ slots: dinners(MON, 4), days: daysOf([], P, { [WED]: { trip: lake, kitchen: 'reheat' }, [THU]: { trip: lake, kitchen: 'reheat' } }) });
for (const o of r.options) for (const d of [WED, THU]) ok(!o.meals[d + '.dinner'] || o.meals[d + '.dinner'].kind !== 'fresh', 'nothing is cooked fresh with only a microwave');
ok(r.options.some((o) => ['prep', 'extra'].includes(o.meals[WED + '.dinner']?.kind)), 'food from home is planned for it');
/* cleaning up belongs to the time before training */
const tight = L.mpDay({ d: tue, events: [ev(tue, 20, 21, 'Gym')], prefs: { ...P, gymWay: 0, gymGap: 0 }, home: '18:00' });
eq(L.mpFit(tight, { total: 90, eat: 25, clean: 10 }, P), null);
console.log('ok life-meal-plan');
