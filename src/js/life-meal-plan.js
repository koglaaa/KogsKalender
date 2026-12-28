/*MP-CORE-START*/
/* "Plan my meals": which evenings are difficult, what fits them, and whether cooking ahead earns its time.
   Plain data in, plain data out; nothing is stored or written here and no input is changed. Uses life-core.js (days),
   life-week-core.js (lwAt, shops, holidays) and life-meal-core.js (names, stock). Tests: tests/life-meal-plan.test.js.

   slot key   "yyyy-mm-dd.breakfast|lunch|dinner"        times in ms, local; lengths in minutes
   prefs      MP_PREFS with the user's own values. Hours as numbers (18.5)
   event      {id, name, s, e, kind:"event"|"multi"|"allday", free?, own?, loc?, train?, draft?}
              own = made by this app; draft = only planned in Your next week

   mpDay({d, events, prefs, home?, kitchen?, trip?, shop?}) → what is known about being at home on this day
        {d, home (ms, back for the evening), est (a guess), empty, kitchen, free:[{s,e,eatBy}], spans, why:[text], train}
        kitchen "full"|"reheat"|"provided"|"none"|"ask". home = "HH:MM" said by the user. shop: minutes added on the way home
   mpFit(day, {total, clean, eat}, prefs, occ) → {start, serve, end, tier} | null
        tier 0 in the preferred time · 1 outside it, but quick enough to be fine · 2 late
   mpTimes(recipe, prefs, kind) → {total, active, clean, eat, known}      kind "fresh" | "left"
   mpPool(recipes, prefs, occ) → {ok:[recipe], out:[{recipe, why}]}
   mpRank(pool, ctx) → [{r, score, why:[text]}]        score 0..1 from the signals that exist
   mpEvening(day, pool, prefs) → {level:"easy"|"tight"|"busy"|"impossible"|"off", n, quick, best}
   mpWindows({days, mon, minutes, before, now}) → [{d, s, e}] in which a session could be, best first
   mpSequence(dishes, prefs) → {total, active, steps:[{s, e, text, hands}], est}     minutes from the start
   mpPlan(input) → {options:[option], evenings, asks}  up to three plans that differ, best first
   option     {id, label, meals:{slotKey: meal}, sessions:[session], open:[{key, why}], notes:[text], m (figures)}
   meal       {kind:"fresh"|"prep"|"extra"|"stock", recipe, name, batch, ses?, from?, start, serve, tier, lock?}
   session    {id, d, s, e, min, dishes:[{recipe, name, batch, portions}], slots:[slotKey]}
   mpShopping({needs, days, now, learned, prefs}) → {trip:{d,s,way,note}|null, late:[need], closed:[d]}
   mpTraining(day, meal, minutes, prefs) → [{s, e, how, ok, why}]
   mpLearn(log) → what repeated itself in approved weeks    mpAffinity(log) → Map recipe → -1..1 */
const MP_PREFS = {
  ...{ people: 1, from: 18, to: 20, hard: 22, quick: 20, eat: 25, clean: 10, reheat: 10, settle: 0 },
  ...{ way: 30, shop: 20, gymGap: 60, gymWay: 30, shower: 15, maxActive: null, maxMin: null },
  ...{ oven: true, freezer: true, repeat: 2, wPref: 40, wDiv: 40, wPantry: 20, protein: true, emptyHome: true },
  ...{ days: [1, 2, 3, 4], meals: ["breakfast", "dinner"], breakfast: "", learn: true, remind: false, learnShop: true },
};
const MP_DAY = [6.5, 24];
const MP_OCC = { breakfast: [6.5, 10.5], lunch: [11.5, 14.5] };
const MP_GAP = 20;
const MP_EASY = 3;
const MP_PORTION = 5;
const MP_TIDY = 15;
const MP_UNSURE = 40;
const MP_TRAIN = /\b(gym|fitness|training|workout|krafttraining|laufen|run|running|swim|schwimmen|yoga|tennis|padel|football|fußball|basketball|bouldern|climbing|volleyball)\b/i;
const MP_WAY = /\b(zug|zugfahrt|train to|train from|fahrt|heimfahrt|anreise|rückreise|abreise|commute|way home|heimweg|bus to|flight|flug|travel)\b/i;
const MP_REMOTE = /\b(online|remote|zoom|teams|webex|google meet|skype|home ?office|distance|videocall|video call|call|telefonat)\b|https?:/i;
const MP_DESK = /korrektur|correct|lernen|study|studying|vorbereit|prepar|hausübung|homework|assignment|schreiben|writing|lesen|reading|planung|review|cook|koch|meal prep/i;
const MP_ERRAND = /\b(einkauf|einkaufen|groceries|shopping|supermarkt)\b/i;

/* "Seminar (Tag 2/4)" and "seminar" are one thing */
const mpNameKey = (name) =>
  lmFold(String(name || "").replace(/\(.*?\)/g, " "))
    .replace(/[^\p{L}]+/gu, " ")
    .trim();
/* where an event takes place: "home" | "away" | "way" (its own travel), and whether that is sure */
function mpPlace(ev, places = {}) {
  const said = places[mpNameKey(ev.name)],
    name = String(ev.name || "");
  if (said === "home" || said === "away") return { at: said, sure: true, said: true, train: said === "away" && (ev.train || MP_TRAIN.test(name)) };
  if (ev.train || MP_TRAIN.test(name)) return { at: "away", sure: !!ev.loc || !!ev.train, train: true };
  if (MP_REMOTE.test(ev.loc || "") || MP_REMOTE.test(name)) return { at: "home", sure: true };
  if (MP_WAY.test(name)) return { at: "way", sure: true };
  if (ev.loc) return { at: "away", sure: true };
  if (MP_ERRAND.test(name)) return { at: "way", sure: false };
  if (ev.own || MP_DESK.test(name)) return { at: "home", sure: false };
  return { at: "away", sure: false };
}
const mpMin = (n) => n * LW_MIN;
const mpHour = (d, h) => lwAt(d, Math.round(h * 60));
const mpClean = (text) => String(text).replace(/\s*\((?:Tag|Day) \d+.*?\)/i, "");

/* the stretches away from home, with the way there and back. A way that stands in the calendar is not added again */
function mpAway(list, prefs) {
  const out = list.filter((x) => x.place.at !== "home");
  return out.map((x, i) => {
    const near = (y, gap) => y && y.place.at === "way" && gap >= 0 && gap <= mpMin(45);
    const own = x.place.at === "way",
      way = own ? 0 : x.place.train ? prefs.gymWay : prefs.way,
      before = near(out[i - 1], x.s - (out[i - 1]?.e ?? 0)) ? 0 : way,
      after = near(out[i + 1], (out[i + 1]?.s ?? 0) - x.e) ? 0 : way;
    return { ...x, from: x.s - mpMin(before), till: x.e + mpMin(after + (x.place.train ? prefs.shower : 0)) };
  });
}
function mpDay({ d, events, prefs, home = "", kitchen = "", trip = null, shop = 0 }) {
  const lo = mpHour(d, MP_DAY[0]),
    hi = mpHour(d, MP_DAY[1]);
  const day = (events || [])
    .filter((x) => x.kind === "event" && !x.free && x.s < hi && x.e > lo)
    .map((x) => ({ ...x, place: mpPlace(x, prefs.places) }))
    .sort((a, b) => a.s - b.s);
  let away = mpAway(day, prefs);
  const why = [];
  if (home) {
    const at = lwAt(d, lfMinOfDay(home, 1080));
    away = [{ name: "You said so", s: lo, e: at, from: lo, till: at, place: { at: "away", sure: true, said: true } }, ...away.filter((x) => x.from >= at)];
  }
  /* a gap at home that is hardly longer than taking off the shoes is none: from one place straight to the next */
  const spans = [];
  for (const x of away) {
    const last = spans.at(-1);
    if (last && x.from - last.till < mpMin(MP_GAP)) {
      last.till = Math.max(last.till, x.till);
      last.list.push(x);
    } else spans.push({ from: x.from, till: x.till, list: [x] });
  }
  for (const s of spans) s.till += s.list.at(-1).place.at === "home" || home ? 0 : mpMin(prefs.settle || 0);
  const block = (s) => s.list.every((x) => x.place.train);
  /* back for the evening: after the last thing that is not training */
  const last = spans.filter((s) => !block(s) && s.till > mpHour(d, 12) && s.from < mpHour(d, prefs.hard)).at(-1);
  if (last && shop) last.till += mpMin(shop);
  const busy = day.filter((x) => x.place.at === "home").map((x) => [x.s, x.e]);
  const shut = [...busy, ...spans.map((s) => [s.from, s.till])];
  const free = lrMinus(lo, hi, shut).map(([s, e]) => {
    const next = spans.find((x) => Math.abs(x.from - e) < LW_MIN && x.list[0].place.train);
    return { s, e, eatBy: next ? e - mpMin(prefs.gymGap) : e };
  });
  const main = last?.list.filter((x) => !x.place.train).at(-1),
    /* days somewhere else: "home at 12:30" would be about the wrong kitchen */
    there = trip && !home;
  if (there) why.push(`${mpClean(trip.name)}.`);
  else if (home) why.push(`Home at ${home}, as you said.`);
  else if (main) {
    const back = Math.round((last.till - main.e) / LW_MIN) - shop;
    why.push(`${mpClean(main.name)} ends at ${lwHm(main.e)}.`);
    if (last.list.at(-1) === main && back > 0) why.push(`${back} min to get home.`);
    if (shop) why.push(`${shop} min for shopping on the way.`);
    if (!main.place.sure) why.push("The calendar does not say where it is, so this is a guess.");
  } else if (!day.length) why.push("Nothing in the calendar. Assumed at home.");
  else why.push("Nothing away from home before the evening.");
  const train = away.find((x) => x.place.train && x.till > mpHour(d, 16));
  if (train) why.push(`${mpClean(train.name)} ${lwHm(train.s)}–${lwHm(train.e)}${train.draft ? " (a draft in Your next week)" : ""}.`);
  return {
    ...{ d, free, spans, why, train: train ? { id: train.id, s: train.s, e: train.e, name: train.name, draft: !!train.draft } : null },
    ...{ home: last && !there ? last.till : null, est: !home && !there && (main ? !main.place.sure : !day.length && !prefs.emptyKnown), empty: !day.length },
    ...{ kitchen: kitchen || (trip ? "ask" : "full"), trip, events: day },
  };
}

/* ---------- recipes ---------- */
const mpTags = (r) => (r.tags || []).map(lmFold);
const mpHasTag = (r, re) => mpTags(r).some((t) => re.test(t));
/* what a recipe is for: "breakfast", "cooked" (lunch and dinner) and "snack", one or more. What the user said (r.cats)
   comes first, then the tags, then what its name says */
const MP_CATS = ["breakfast", "cooked", "snack"];
const MP_AS_BREAKFAST = /\b(porridge|overnight oats|muesli|musli|granola|pancakes?|scrambled eggs?|skyr bowl|yogh?urt bowl|breakfast)\b/;
const MP_AS_SNACK = /\b(shake|smoothie|protein bars?|snack|riegel)\b/;
function mpCats(r) {
  if (r.cats?.length) return MP_CATS.filter((c) => r.cats.includes(c));
  const main = mpHasTag(r, /^(lunch|mittagessen|dinner|abendessen)$/),
    name = lmFold(r.name);
  let out = [mpHasTag(r, /^(breakfast|fruhstuck)$/) && "breakfast", main && "cooked", mpHasTag(r, /^snacks?$/) && "snack"].filter(Boolean);
  if (!out.length) out = MP_AS_BREAKFAST.test(name) ? ["breakfast"] : MP_AS_SNACK.test(name) ? ["snack"] : ["cooked"];
  return out;
}
const mpIsBreakfast = (r) => mpCats(r).includes("breakfast");
const mpSteps = (r) => (Array.isArray(r.steps) ? r.steps.join("\n") : String(r.steps || ""));
const mpNeedsOven = (r) => mpHasTag(r, /^(oven|ofen|backofen)$/) || /\b(oven|backofen|bake|backen|roast)\b/i.test(mpSteps(r));
/* minutes that need no hands, only when the steps say that something cooks by itself */
const MP_PASSIVE = /simmer|köchel|koch.* lassen|bake|backen|oven|ofen|roast|rest\b|ruhen|ziehen|marinat|chill|kühl|boil/i;
function mpTimes(r, prefs, kind = "fresh") {
  const eat = lfN(r?.eat, prefs.eat);
  if (kind === "left") return { total: lfN(r?.reheat, prefs.reheat), active: 5, clean: 5, eat, known: true, left: true };
  const total = lmNumber(r.total) ?? lmNumber(r.active),
    statedActive = lmNumber(r.active),
    passive = MP_PASSIVE.test(mpSteps(r)),
    hasTotal = total !== null,
    known = hasTotal && (statedActive !== null || !passive);
  const all = hasTotal ? Math.max(total, lfN(r.active, 0)) : MP_UNSURE;
  return { total: all, active: Math.min(all, statedActive ?? (passive ? 0 : all)), clean: prefs.clean, eat, known };
}
function mpPool(recipes, prefs, occ = "dinner") {
  const ok = [],
    out = [];
  for (const r of recipes) {
    const t = mpTimes(r, prefs);
    let why = "";
    const light = occ === "breakfast" || occ === "snack";
    if (!mpCats(r).includes(light ? occ : "cooked")) continue;
    if (lmAvoided(r, prefs.avoid)) why = "contains something you avoid";
    else if (!prefs.oven && mpNeedsOven(r)) why = "needs an oven";
    else if (!light && prefs.maxMin && t.total > prefs.maxMin) why = `takes longer than ${prefs.maxMin} min`;
    else if (!light && prefs.maxActive && !t.known) why = "active time is not known";
    else if (!light && prefs.maxActive && t.active > prefs.maxActive) why = `more than ${prefs.maxActive} min of work`;
    if (why) out.push({ recipe: r, why });
    else ok.push(r);
  }
  return { ok, out };
}
/* what a dish is mostly made of: the first meat or fish (else the first ingredient), and what it stands on */
function mpKind(r) {
  const ing = r.ing || [],
    aisle = (i) => (LM_AISLES.includes(i.aisle) && i.aisle !== "other" ? i.aisle : lmAisle(i.n)),
    main = ing.find((i) => aisle(i) === "meat & fish") || ing[0],
    base = ing.find((i) => i !== main && aisle(i) === "dry goods");
  const last = (i) => (i ? lmKey(i.n).split(" ").at(-1) : "");
  return { main: last(main), base: last(base), tags: mpTags(r).filter((t) => !/^(quick|batch|vegetarian|vegan|breakfast|dinner|lunch|snack|high protein)$/.test(t)) };
}
/* 0 = nothing in common, 1 = the same dish */
function mpAlike(a, b) {
  if (a.id === b.id) return 1;
  const x = mpKind(a),
    y = mpKind(b);
  return (x.main && x.main === y.main ? 0.45 : 0) + (x.base && x.base === y.base ? 0.25 : 0) + (x.tags.some((t) => y.tags.includes(t)) ? 0.15 : 0);
}
/* ctx {prefs, used:[recipe], recent:[recipeId], stock (lmStock) | null, soon:Set of keys, affinity: Map, seed} */
function mpRank(pool, ctx) {
  const { prefs, used = [], recent = [], stock = null, soon = new Set(), affinity = new Map(), seed = 0, want = null } = ctx;
  const liked = (prefs.tags || []).map(lmFold),
    anyFav = pool.some((r) => r.fav),
    anyRich = prefs.protein && pool.some((r) => r.n?.protein != null && r.n?.kcal > 0);
  const list = pool.map((r) => {
    const why = [],
      parts = [];
    const like = [];
    if (anyFav) like.push(r.fav ? 1 : 0.35);
    if (liked.length) like.push(mpTags(r).some((t) => liked.includes(t)) ? 1 : 0.3);
    if (affinity.size) like.push(0.5 + (affinity.get(r.id) || 0) / 2);
    if (anyRich && r.n?.protein != null && r.n?.kcal > 0) {
      const share = Math.min(1, (r.n.protein * 4) / r.n.kcal / 0.4);
      like.push(share);
      if (share >= 0.75) why.push("much protein");
    }
    if (like.length) parts.push([prefs.wPref, like.reduce((a, b) => a + b, 0) / like.length]);
    if (r.fav) why.push("favourite");
    const near = Math.max(0, ...used.map((u) => mpAlike(r, u))),
      again = recent.includes(r.id) ? 0.6 : 0;
    parts.push([prefs.wDiv, 1 - Math.max(near, again)]);
    if (used.length && near === 0) why.push("something different");
    if (stock) {
      const ing = r.ing || [],
        have = ing.filter((i) => stock.get(lmKey(i.n))?.some((s) => s.fresh)),
        due = ing.filter((i) => soon.has(lmKey(i.n)));
      parts.push([prefs.wPantry, ing.length ? Math.min(1, have.length / ing.length + (due.length ? 0.3 : 0)) : 0]);
      if (due.length) why.push(`uses ${due[0].n} soon`);
      else if (have.length > 1) why.push(`${have.length} ingredients at home`);
    }
    const wish = want?.size ? (r.ing || []).find((i) => want.has(lmKey(i.n))) : null;
    if (wish) why.unshift(`uses ${wish.n}, as you wished`);
    const sum = parts.reduce((m, [w]) => m + w, 0);
    return { r, score: (wish ? 0.4 : 0) + (sum ? parts.reduce((m, [w, v]) => m + w * v, 0) / sum : 0), why };
  });
  list.sort((a, b) => b.score - a.score || String(a.r.name).localeCompare(String(b.r.name)) || (a.r.id < b.r.id ? -1 : 1));
  if (!seed || list.length < 2) return list;
  /* "another suggestion": the next of the good ones, the same for the same number */
  const good = list.filter((x) => x.score >= list[0].score - 0.25),
    n = seed % good.length;
  return [...good.slice(n), ...good.slice(0, n), ...list.slice(good.length)];
}

/* ---------- one meal on one day ---------- */
function mpFit(day, t, prefs, occ = "dinner") {
  /* with only a way to warm things up nothing is cooked; breakfast is assembled, not cooked */
  if (day.kitchen !== "full" && !(day.kitchen === "reheat" && (t.left || occ === "breakfast"))) return null;
  const [from, to] = MP_OCC[occ] || [prefs.from, prefs.to],
    hard = mpHour(day.d, occ === "dinner" ? prefs.hard : to),
    a = mpHour(day.d, from),
    b = mpHour(day.d, to);
  let best = null;
  for (const f of day.free) {
    const first = f.s + mpMin(t.total),
      last = Math.min(hard, f.eatBy - mpMin(t.eat), f.e - mpMin(t.eat + t.clean));
    if (last < first) continue;
    /* as early as the preferred time allows; before it only when nothing else is left, for example before training */
    const serve = Math.min(Math.max(first, a), last);
    if (serve < a - mpMin(occ === "dinner" ? 90 : 0)) continue;
    const tier = serve >= a && serve <= b ? 0 : serve < a || t.left || t.total <= prefs.quick ? 1 : 2,
      hit = { start: serve - mpMin(t.total), serve, end: serve + mpMin(t.eat + t.clean), tier };
    if (!best || tier < best.tier) best = hit;
  }
  return best;
}
/* tight = only one or two dishes in the preferred time, or a quick one later; busy = nothing that would be fine */
function mpEvening(day, pool, prefs, occ = "dinner") {
  if (day.kitchen !== "full") return { level: "off", n: 0, quick: 0, best: null };
  const fits = pool.map((r) => ({ r, fit: mpFit(day, mpTimes(r, prefs), prefs, occ) })).filter((x) => x.fit),
    n = fits.filter((x) => x.fit.tier === 0).length,
    quick = fits.filter((x) => x.fit.tier === 1).length;
  const level = n >= Math.min(MP_EASY, Math.max(1, pool.length)) ? "easy" : n || quick ? "tight" : fits.length ? "busy" : "impossible";
  return { level, n, quick, best: fits.length ? Math.min(...fits.map((x) => x.fit.serve)) : null };
}

/* ---------- cooking ahead ---------- */
/* days a dish keeps, as the user knows it: null = never said. Frozen: until it is thawed, no limit is assumed here */
function mpKeeps(r, prefs) {
  if (r.freeze && prefs.freezer) return { days: 30, frozen: true };
  const days = lmNumber(r.keeps);
  return { days, frozen: false };
}
/* unknown storage: the next day at most, never further */
function mpReach(r, prefs, from, d) {
  const k = mpKeeps(r, prefs),
    n = lfDiff(from, d);
  return n >= 0 && n <= (k.days ?? 1);
}
function mpWindows({ days, mon, minutes, before, now = 0, want = null }) {
  const out = [];
  for (const day of days) {
    if (day.kitchen !== "full" || lwAt(day.d, 0) >= before) continue;
    const weekend = [0, 6].includes(lfParse(day.d).getDay());
    const lo = Math.max(mpHour(day.d, 10), now),
      hi = Math.min(mpHour(day.d, weekend ? 19 : 21.5), before);
    for (const f of day.free) {
      const s = Math.ceil(Math.max(f.s, lo) / LW_STEP) * LW_STEP,
        e = Math.min(f.e, hi);
      if (e - s < mpMin(minutes)) continue;
      /* the late afternoon keeps the day in one piece; on a working day right after coming home */
      const like = weekend ? mpHour(day.d, 16) : s,
        at = Math.max(s, Math.min(like, e - mpMin(minutes)));
      out.push({ d: day.d, s: at, e: at + mpMin(minutes), from: s, till: e });
      if (weekend && at - s >= mpMin(minutes) + mpMin(60)) out.push({ d: day.d, s, e: s + mpMin(minutes), from: s, till: e, early: true });
    }
  }
  const sunday = lfAdd(mon, -1),
    rank = (w) => (want && w.d === want ? -1 : 0) + (w.d === sunday ? 0 : 1) + (w.early ? 0.5 : 0);
  return out.sort((a, b) => rank(a) - rank(b) || b.s - a.s);
}
/* one cook: hands are never in two pots. Time without hands only counts where the steps speak of it, one dish in the
   oven at a time. The longest waits come first */
function mpSequence(dishes, prefs) {
  const steps = [];
  let hands = 0,
    oven = 0,
    end = 0,
    active = 0,
    est = false;
  const list = dishes
    .map((x) => {
      const t = mpTimes(x.r, prefs),
        wait = MP_PASSIVE.test(mpSteps(x.r)) ? t.total - (t.active ?? 0) : 0;
      if (!t.known || !mpSteps(x.r)) est = true;
      return { ...x, t, wait, work: t.total - wait };
    })
    .sort((a, b) => b.wait - a.wait || b.work - a.work);
  for (const x of list) {
    const s = hands;
    hands += x.work;
    active += Math.min(x.work, x.t.active);
    steps.push({ s, e: hands, text: `${x.r.name}: prepare and cook${x.portions ? `, ${lfCount(x.portions, "portions")}` : ""}`, hands: true });
    if (x.wait) {
      const from = mpNeedsOven(x.r) ? Math.max(hands, oven) : hands;
      steps.push({ s: from, e: from + x.wait, text: `${x.r.name}: cooks by itself, stay close`, hands: false });
      if (mpNeedsOven(x.r)) oven = from + x.wait;
      end = Math.max(end, from + x.wait);
    }
  }
  const pack = Math.max(hands, end),
    n = list.length * MP_PORTION;
  if (!list.length) return { total: 0, active: 0, steps: [], est };
  steps.push({ s: pack, e: pack + n, text: "Portion, cool and label", hands: true });
  steps.push({ s: pack + n, e: pack + n + MP_TIDY, text: "Clean up", hands: true });
  return { total: pack + n + MP_TIDY, active: active + n + MP_TIDY, steps: steps.sort((a, b) => a.s - b.s || b.hands - a.hands), est };
}
/* which dish for which day. "alt" A/B/A/B, "pair" A/A/B/B, "one", "max" as many as there are */
function mpSpread(n, dishes, variety) {
  const k = dishes;
  if (k <= 1) return Array(n).fill(0);
  if (variety === "pair") return Array.from({ length: n }, (_, i) => Math.min(k - 1, Math.floor((i * k) / n)));
  return Array.from({ length: n }, (_, i) => i % k);
}
/* no dish more often than the user likes, as long as nobody asked for one dish only */
const mpWanted = (variety, n, room, repeat = 2) =>
  variety === "one" ? 1 : variety === "max" ? n : Math.min(room, Math.max(["alt", "pair"].includes(variety) ? 2 : 1, Math.min(2, Math.ceil(n / 2)), Math.ceil(n / Math.max(1, repeat))));
/* the dishes of one session: as many as wanted, as long as the time allows it */
function mpDishes(ctx, slots, win, variety) {
  const { prefs } = ctx,
    before = (r) => slots.filter((k) => mpReach(r, prefs, win.d, k.slice(0, 10))).length;
  const often = (r) => ctx.rank.used.filter((u) => u.id === r.id).length,
    can = ctx.dinner.filter((r) => before(r) && ctx.buyable(r, win.s)),
    rare = can.filter((r) => often(r) < prefs.repeat),
    pool = rare.length ? rare : can,
    must = (r) => ctx.input.must?.includes(r.id) && !often(r),
    room = Math.round((win.e - win.s) / LW_MIN);
  const want = Math.min(mpWanted(variety, slots.length, slots.length, prefs.repeat), pool.length);
  for (let k = want; k > 0; k--) {
    const picked = [];
    for (let i = 0; i < k; i++) {
      const ranked = mpRank(
        pool.filter((r) => !picked.includes(r)),
        { ...ctx.rank, used: [...ctx.rank.used, ...picked], seed: i ? 0 : ctx.rank.seed },
      );
      /* what keeps longest comes before what is only liked */
      const best = ranked.sort((a, b) => must(b.r) - must(a.r) || before(b.r) - before(a.r)).find((x) => mpSequence([...picked, x.r].map((r) => ({ r })), prefs).total <= room);
      if (!best) break;
      picked.push(best.r);
    }
    if (picked.length < k && k > 1) continue;
    if (!picked.length) return { picked, short: want };
    return { picked, short: picked.length < want ? want : 0 };
  }
  return { picked: [], short: want };
}

/* ---------- a whole week ---------- */
const mpCopy = (x) => structuredClone(x);
const mpId = (ctx, ...p) => "p" + lfSafe([ctx.key, ...p].join("|")).split("_").at(-1);
const mpByDay = (a, b) => (a < b ? -1 : 1);
const mpDayOf = (k) => k.slice(0, 10);
const mpOccOf = (k) => k.slice(11);
/* breakfasts and snacks: no time at the stove to plan, repeated on purpose */
const mpLight = (k) => /\.(breakfast|snack)$/.test(k);
function mpContext(input) {
  const prefs = { ...MP_PREFS, ...input.prefs },
    recipes = [...input.recipes].sort((a, b) => (a.id < b.id ? -1 : 1)),
    days = new Map(input.days.map((x) => [x.d, x]));
  const stock = input.pantry ? lmStock(input.pantry, input.now) : null,
    today = lfYmd(input.now),
    soon = new Set(Object.values(input.pantry?.items || {}).filter((x) => x?.exp && lfYmd(x.exp) >= today && lfDiff(today, lfYmd(x.exp)) <= 4).map((x) => lmKey(x.n)));
  const dinner = mpPool(recipes, prefs).ok,
    atHome = (r) => !!stock && (r.ing || []).every((i) => stock.get(lmKey(i.n))?.some((s) => s.fresh));
  /* an open shop between now and the cooking; else only what is at home for sure */
  const canShop = (at) => {
    for (let d = today; d <= lfYmd(at); d = lfAdd(d, 1)) {
      if (lwShopNote(d) === "closed") continue;
      if (Math.max(input.now, mpHour(d, 8)) + mpMin(30) <= Math.min(at, mpHour(d, 19))) return true;
    }
    return false;
  };
  return {
    ...{ input, prefs, recipes, days, stock, soon, dinner, canShop, atHome, key: input.key || "" },
    byId: new Map(recipes.map((r) => [r.id, r])),
    buyable: (r, at) => (input.pantryOnly ? atHome(r) : canShop(at) || atHome(r)),
    rank: { prefs, stock, soon, recent: input.recent || [], affinity: input.affinity || new Map(), used: [], seed: input.seed || 0, want: new Set((input.want || []).map(lmKey)) },
  };
}
/* one plan: strat "fresh" | "extra" | "prep"; cover = the meals a session is for */
function mpBuild(ctx, { strat, cover = [], ses = null, variety = "auto", label, id }) {
  const { input, prefs, days, byId } = ctx,
    keep = Object.entries(input.locked || {}).filter(([k]) => input.slots.includes(k) || input.locked[k]?.lock),
    meals = Object.fromEntries(keep.map(([k, m]) => [k, mpCopy(m)])),
    open = [],
    notes = [];
  const sessions = (input.sessions || []).filter((s) => Object.values(meals).some((m) => m.ses === s.id)).map(mpCopy);
  for (const s of sessions) s.slots = s.slots.filter((k) => meals[k]?.ses === s.id);
  const todo = input.slots.filter((k) => !meals[k]).sort(mpByDay);
  const used = Object.values(meals).flatMap((m) => (byId.has(m.recipe) ? [byId.get(m.recipe)] : []));
  const left = (r) => mpTimes(r, prefs, "left");
  const put = (key, meal) => {
    meals[key] = meal;
    todo.splice(todo.indexOf(key), 1);
  };
  /* breakfast is a routine of its own: repeated on purpose, never part of the variety of the evenings. Snacks change */
  const early = mpPool(ctx.recipes, prefs, "breakfast").ok,
    bites = mpPool(ctx.recipes, prefs, "snack").ok,
    counts = { breakfast: 0, snack: 0 };
  for (const key of todo.filter(mpLight)) {
    const day = days.get(mpDayOf(key)),
      occ = mpOccOf(key),
      i = counts[occ]++,
      leave = (why) => {
        open.push({ key, why });
        todo.splice(todo.indexOf(key), 1);
      };
    if (occ === "breakfast" && !["full", "reheat"].includes(day?.kitchen)) {
      leave(mpWhyOpen(ctx, day, 0, key));
      continue;
    }
    if (occ === "breakfast" && input.rest === "open") {
      leave("left open");
      continue;
    }
    const all = occ === "snack" ? bites : early,
      picked = occ === "breakfast" && input.rest === "alt" ? all.filter((r) => input.brk?.includes(r.id)) : [],
      own = occ === "breakfast" && !picked.length && input.rest !== "rotate" ? all.find((r) => r.id === prefs.breakfast) || (all.length === 1 ? all[0] : null) : null,
      list = picked.length ? picked.map((r) => ({ r })) : mpRank(all, { ...ctx.rank, used: [] }),
      r = own || list[i % Math.max(1, list.length)]?.r;
    if (r) put(key, { kind: "fresh", recipe: r.id, name: r.name, batch: mpId(ctx, "f", key), start: null, serve: null, tier: 0 });
    else leave(occ === "snack" ? "no snack that suits you" : "no breakfast recipe yet");
  }
  const level = (key) => mpEvening(days.get(mpDayOf(key)), ctx.dinner, prefs, mpOccOf(key)).level,
    hardness = { impossible: 0, busy: 1, tight: 2, easy: 3, off: 4 };
  const hardFirst = [...todo].sort((a, b) => hardness[level(a)] - hardness[level(b)] || mpByDay(a, b));
  /* portions that exist already go to the hardest evenings, each one once */
  if (input.useStock)
    for (const p of input.portions || []) {
      let n = p.left;
      for (const key of [...hardFirst]) {
        const d = mpDayOf(key);
        if (!n || meals[key] || !todo.includes(key) || (p.until && d > p.until) || (p.d && d < p.d)) continue;
        if (!p.until && p.d && lfDiff(p.d, d) > 1) continue;
        const fit = mpFit(days.get(d), left(byId.get(p.recipe) || {}), prefs, mpOccOf(key));
        if (!fit || n < prefs.people) continue;
        n -= prefs.people;
        put(key, { kind: "stock", recipe: p.recipe || "", name: p.name, batch: p.id, ...(p.frozen && { frozen: true }), ...fit });
        if (byId.has(p.recipe)) used.push(byId.get(p.recipe));
      }
    }
  /* one or more sessions */
  const wins = strat === "prep" ? (ses ? [].concat(ses) : []) : [];
  let rest = cover.filter((k) => todo.includes(k)).sort(mpByDay);
  wins.forEach((win, i) => {
    const next = wins[i + 1],
      mine = rest.filter((k) => lwAt(mpDayOf(k), 0) >= lwAt(win.d, 0) && (!next || mpDayOf(k) <= next.d));
    const fits = mine.filter((k) => {
      const fit = mpFit(days.get(mpDayOf(k)), left({}), prefs, mpOccOf(k));
      return fit && fit.serve >= win.e;
    });
    const { picked, short } = mpDishes({ ...ctx, rank: { ...ctx.rank, used } }, fits, win, variety);
    if (short && picked.length) notes.push(`${lfCount(short, "dishes").replace(/dishe$/, "dish")} would take longer than this session, so it is ${picked.length}.`);
    if (!picked.length) return;
    const sid = mpId(ctx, "s", win.d, i, input.seed || 0),
      dishes = picked.map((r) => ({ recipe: r.id, name: r.name, batch: mpId(ctx, "b", sid, r.id), portions: 0 })),
      order = mpSpread(fits.length, picked.length, variety),
      slots = [];
    fits.forEach((k, n) => {
      /* the pattern first, but never a dish on a day it does not keep for */
      const can = (x) => mpReach(byId.get(dishes[x].recipe), prefs, win.d, mpDayOf(k)),
        x = can(order[n]) ? order[n] : dishes.findIndex((_, j) => can(j));
      if (x < 0) return;
      const dish = dishes[x],
        r = byId.get(dish.recipe);
      dish.portions += prefs.people;
      slots.push(k);
      put(k, { kind: "prep", recipe: r.id, name: r.name, batch: dish.batch, ses: sid, frozen: mpKeeps(r, prefs).frozen, ...mpFit(days.get(mpDayOf(k)), left(r), prefs, mpOccOf(k)) });
    });
    const real = dishes.filter((x) => x.portions);
    if (!real.length) return;
    used.push(...real.flatMap((x) => Array(Math.round(x.portions / prefs.people)).fill(byId.get(x.recipe))));
    sessions.push({ id: sid, d: win.d, s: win.s, e: win.e, min: Math.round((win.e - win.s) / LW_MIN), dishes: real, slots });
    rest = rest.filter((k) => !slots.includes(k));
  });
  /* what stays fresh: the evening with the fewest dishes to choose from is served first */
  const choices = (key) =>
    ctx.dinner
      .map((r) => ({ r, fit: mpFit(days.get(mpDayOf(key)), mpTimes(r, prefs), prefs, mpOccOf(key)) }))
      .filter((x) => x.fit && ctx.buyable(x.r, x.fit.start));
  const count = (r) => used.filter((u) => u.id === r.id).length;
  const meant = (m) => Object.values(meals).filter((x) => x.batch === m.batch).length;
  const extraFor = (key, most = prefs.repeat) => {
    const d = mpDayOf(key),
      packed = input.packed?.includes(key);
    const from = Object.entries(meals)
      .filter(([k, m]) => m.kind === "fresh" && mpOccOf(k) === "dinner" && mpDayOf(k) < d && meant(m) < most && !m.lock && byId.has(m.recipe) && mpReach(byId.get(m.recipe), prefs, mpDayOf(k), d))
      .sort((a, b) => mpByDay(b[0], a[0]))[0];
    const fit = from && (packed ? { start: null, serve: null, tier: 0 } : mpFit(days.get(d), left(byId.get(from[1].recipe)), prefs, mpOccOf(key)));
    return fit ? { kind: "extra", recipe: from[1].recipe, name: from[1].name, batch: from[1].batch, from: from[0], ...fit } : null;
  };
  const later = [],
    boxed = todo.filter((k) => input.packed?.includes(k));
  for (const { key, list } of todo.map((key) => ({ key, list: choices(key) })).sort((a, b) => a.list.length - b.list.length || mpByDay(a.key, b.key))) {
    if (boxed.includes(key)) continue;
    const hard = hardness[level(key)] < 3 || days.get(mpDayOf(key)).kitchen === "reheat";
    if (strat === "extra" && hard) {
      later.push({ key, list });
      continue;
    }
    mpFresh(key, list);
  }
  function mpFresh(key, list) {
    const tier = Math.min(...list.map((x) => x.fit.tier)),
      fine = list.filter((x) => x.fit.tier === tier),
      rare = fine.filter((x) => count(x.r) < prefs.repeat),
      least = Math.min(...fine.map((x) => count(x.r))),
      /* more often than the user likes is better than an empty meal; the notes say so */
      few = rare.length ? rare : fine.filter((x) => count(x.r) === least);
    if (!few.length) {
      const day = days.get(mpDayOf(key));
      open.push({ key, why: mpWhyOpen(ctx, day, fine.length, key) });
      todo.splice(todo.indexOf(key), 1);
      return;
    }
    const wished = list.filter((x) => x.fit.tier < 2 && input.must?.includes(x.r.id) && !count(x.r)),
      best = mpRank(
        (wished.length ? wished : few).map((x) => x.r),
        { ...ctx.rank, used },
      )[0];
    used.push(best.r);
    put(key, { kind: "fresh", recipe: best.r.id, name: best.r.name, batch: mpId(ctx, "f", key), why: best.why, ...list.find((x) => x.r === best.r).fit });
  }
  for (const { key, list } of later.sort((a, b) => mpByDay(a.key, b.key))) {
    const meal = extraFor(key);
    if (meal) put(key, meal);
    else mpFresh(key, list);
  }
  /* food to take along is what was cooked the evening before */
  for (const key of boxed.filter((k) => todo.includes(k))) {
    const meal = extraFor(key, Math.max(2, prefs.repeat));
    if (meal) put(key, meal);
    else {
      open.push({ key, why: "nothing cooked before it to take along" });
      todo.splice(todo.indexOf(key), 1);
    }
  }
  /* not more cooking than was wanted: a later dinner is eaten from an earlier one, as far as that keeps */
  const cooks = () => Object.entries(meals).filter(([k, m]) => !mpLight(k) && m.kind === "fresh");
  if (input.maxCook) {
    const main = Object.keys(meals).filter((k) => !mpLight(k)).length,
      most = input.extraMax || Math.max(prefs.repeat, Math.ceil(main / input.maxCook));
    for (let go = true; go && cooks().length + sessions.length > input.maxCook; ) {
      go = false;
      for (const [key, m] of cooks().sort((a, b) => mpByDay(b[0], a[0]))) {
        if (m.lock || meant(m) > 1 || input.must?.includes(m.recipe)) continue;
        const meal = extraFor(key, most);
        if (!meal || meal.batch === m.batch) continue;
        meals[key] = meal;
        go = true;
        break;
      }
    }
    const n = cooks().length + sessions.length;
    if (n > input.maxCook) notes.push(`You cook ${n} times instead of ${input.maxCook}: the dishes do not keep long enough, or nobody said how long they do.`);
  }
  /* a dish more often than the user likes is said, never hidden */
  const often = new Map();
  for (const [k, m] of Object.entries(meals)) if (!mpLight(k)) often.set(m.recipe || m.name, [...(often.get(m.recipe || m.name) || []), m.name]);
  for (const [, names] of often) if (names.length > prefs.repeat) notes.push(`${names[0]} is planned ${names.length} times, you like at most ${prefs.repeat}. More recipes that fit, or a longer cooking session, would change that.`);
  for (const id of input.must || []) if (byId.has(id) && !Object.values(meals).some((m) => m.recipe === id)) notes.push(`${byId.get(id).name} did not fit any of the selected meals.`);
  open.sort((a, b) => mpByDay(a.key, b.key));
  return mpFigures(ctx, { id, label, strat, meals, sessions, open, notes });
}
function mpWhyOpen(ctx, day, n, key) {
  if (day.kitchen === "ask") return "kitchen not known yet";
  if (day.kitchen === "provided") return "meals are provided";
  if (day.kitchen === "reheat") return "only warming up there, nothing cooked before keeps until then";
  if (day.kitchen !== "full") return "no kitchen that day";
  if (!ctx.recipes.length) return "no recipes yet";
  if (!ctx.dinner.length) return "no recipe passes your preferences";
  if (n) return `every dish that fits is planned ${ctx.prefs.repeat} times already`;
  if (!ctx.canShop(lwAt(day.d, 1200)) && !ctx.input.pantryOnly) return "shops are closed until then";
  return ctx.input.pantryOnly ? "not everything for a dish is at home" : mpOccOf(key) === "lunch" ? "you are not at home long enough. Take something along, or choose a recipe" : "no dish fits the time at home";
}
/* the figures plans are compared by. All of them count the same meals, with reheating and cleaning up */
function mpFigures(ctx, o) {
  const { prefs, byId } = ctx,
    dinners = Object.entries(o.meals).filter(([k]) => !mpLight(k));
  let week = 0,
    shop = new Set();
  for (const [, m] of dinners) {
    const r = byId.get(m.recipe),
      t = mpTimes(r || {}, prefs, m.kind === "fresh" ? "fresh" : "left");
    week += t.active + t.clean;
    if (r && m.kind !== "stock") for (const i of r.ing || []) if (!ctx.stock?.get(lmKey(i.n))?.some((s) => s.fresh)) shop.add(lmKey(i.n));
  }
  let ahead = 0,
    weekend = 0,
    total = 0;
  for (const s of o.sessions) {
    const q = mpSequence(s.dishes.map((x) => ({ r: byId.get(x.recipe) })).filter((x) => x.r), prefs);
    ahead += q.active;
    total += s.min;
    if ([0, 6].includes(lfParse(s.d).getDay())) weekend += s.min;
  }
  const waste = lfSum(o.sessions.flatMap((s) => s.dishes.map((x) => Math.max(0, x.portions - prefs.people * s.slots.filter((k) => o.meals[k]?.batch === x.batch).length))));
  const names = dinners.map(([, m]) => m.recipe || m.name),
    quick = dinners.filter(([, m]) => m.tier === 1 && m.serve > mpHour(new Date(m.serve), prefs.to)).length;
  /* a prepared meal on an evening with time to cook is a loss: what is fresh stays fresh */
  const needless = dinners.filter(([k, x]) => x.kind === "prep" && mpEvening(ctx.days.get(mpDayOf(k)), ctx.dinner, prefs, mpOccOf(k)).level === "easy").length;
  const m = {
    ...{ none: o.open.length, open: o.open.filter((x) => !mpLight(x.key)).length, late: dinners.filter(([, x]) => x.tier === 2).length, quick },
    ...{ week, ahead, session: total, weekend, dishes: new Set(names).size, buy: shop.size, waste, n: dinners.length },
  };
  m.cost = m.week + m.ahead + m.weekend * 0.5 + m.quick * 12 + m.waste * 20 + (m.n - m.dishes) * 8 + needless * 20;
  return { ...o, m };
}
const mpSign = (o) => JSON.stringify([Object.entries(o.meals).map(([k, m]) => [k, m.kind, m.recipe, m.batch]).sort(), o.sessions.map((s) => [s.d, s.s, s.min])]);
const mpShape = (o) => JSON.stringify([Object.entries(o.meals).map(([k, m]) => [k, m.kind === "fresh"]).sort(), o.sessions.map((s) => s.d)]);
/* input {key, slots, days:[mpDay], recipes, prefs, now, mon, locked, sessions, portions, pantry|null, recent, affinity, seed,
          strat ""|"fresh"|"extra"|"prep"|"stock", declined, cover:[key]|null, ses:{d,s,min}|[…]|null, variety, rest} */
function mpPlan(input) {
  const ctx = mpContext(input),
    { prefs, days } = ctx,
    dinners = input.slots.filter((k) => !mpLight(k) && !input.locked?.[k]).sort(mpByDay);
  const evenings = Object.fromEntries(dinners.map((k) => [k, mpEvening(days.get(mpDayOf(k)), ctx.dinner, prefs, mpOccOf(k))]));
  const warm = (k) => days.get(mpDayOf(k)).kitchen === "reheat",
    hard = dinners.filter((k) => ["busy", "impossible", "tight"].includes(evenings[k].level) || warm(k)),
    home = dinners.filter((k) => evenings[k].level !== "off" || warm(k));
  const options = [mpBuild(ctx, { id: "fresh", strat: "fresh", label: "Cook fresh" })];
  if (hard.length) options.push(mpBuild(ctx, { id: "extra", strat: "extra", label: "Cook extra the evening before" }));
  const asks = [];
  const ahead = (cover, id, label) => {
    if (!cover.length || (cover.length === 1 && !input.cover)) return;
    const min = lfN(input.ses?.min, cover.length > 2 ? 120 : 90),
      first = lwAt(mpDayOf(cover[0]), 1440),
      wins = input.ses?.s
        ? [{ d: lfYmd(input.ses.s), s: input.ses.s, e: input.ses.s + mpMin(min) }]
        : mpWindows({ days: input.days, mon: input.mon, minutes: min, before: first, now: input.now, want: input.ses?.d || null }).filter((w) => (input.ses?.d ? w.d === input.ses.d : w.d <= mpDayOf(cover[0])));
    /* a dinner on the day of the session itself is only covered when it was chosen */
    const all = input.ses2 ? [wins[0], { d: lfYmd(input.ses2.s), s: input.ses2.s, e: input.ses2.s + mpMin(input.ses2.min) }].filter(Boolean) : wins.slice(0, 1);
    if (!all.length) return;
    const list = input.cover ? cover : cover.filter((k) => mpDayOf(k) > all[0].d);
    const o = mpBuild(ctx, { id, strat: "prep", cover: list, ses: all, variety: input.variety || "auto", label });
    if (o.sessions.length) options.push(o);
    else if (ctx.dinner.some((r) => mpKeeps(r, prefs).days === null)) asks.push("keeps");
    /* dishes that would do, if it were known how long they keep: worth a question when it is most of them */
    if (ctx.dinner.filter((r) => mpKeeps(r, prefs).days === null).length * 2 > ctx.dinner.length) asks.push("keeps");
  };
  if (input.cover) ahead(input.cover.filter((k) => dinners.includes(k)), "prep", "Prepare the dinners you chose");
  else {
    if (hard.length > 1) ahead(hard, "prep", `Prepare ${lfCount(hard.length, "dinners")}`);
    if (home.length > hard.length && home.length > 1) ahead(home, "all", `Prepare ${lfCount(home.length, "dinners")}`);
  }
  const order = (a, b) => a.m.open - b.m.open || a.m.late - b.m.late || a.m.cost - b.m.cost || a.m.session - b.m.session;
  const by = { prep: ["prep", "all"], fresh: ["fresh"], extra: ["extra"], stock: ["fresh"] }[input.strat];
  const seen = new Set(),
    list = options
      .sort((a, b) => (by ? by.includes(b.id) - by.includes(a.id) : 0) || order(a, b))
      .filter((o) => !(input.declined && o.sessions.length && !by?.includes(o.id)))
      .filter((o) => !seen.has(mpSign(o)) && !seen.has(mpShape(o)) && seen.add(mpSign(o)) && seen.add(mpShape(o)));
  /* one of each kind, so that there is something to compare */
  const kinds = new Set(),
    three = list.filter((o) => !kinds.has(o.strat) && kinds.add(o.strat));
  return { options: three, evenings, asks: [...new Set(asks)], hard };
}

/* ---------- shopping ---------- */
/* needs [{key, at (ms, when it is cooked)}]; learned: weekday 0–6 or null. One trip that comes before everything it is for */
function mpShopping({ needs, days, now, learned = null, prefs }) {
  const list = [...needs].sort((a, b) => a.at - b.at),
    closed = [];
  if (!list.length) return { trip: null, late: [], closed };
  const all = [],
    today = lfYmd(now),
    end = lfYmd(list.at(-1).at);
  for (let d = today; d <= end; d = lfAdd(d, 1)) {
    const note = lwShopNote(d);
    if (note === "closed") {
      closed.push(d);
      continue;
    }
    const day = days.find((x) => x.d === d),
      shut = mpHour(d, lfParse(d).getDay() === 6 || note ? 17 : 19.5),
      back = day?.spans.filter((s) => !s.list.every((x) => x.place.train)).at(-1),
      way = back && back.list.at(-1).e,
      gap = day ? day.free.find((f) => Math.min(f.e, shut) - Math.max(f.s, now, mpHour(d, 9)) >= mpMin(45)) : null;
    if (way && way > now && way >= mpHour(d, 9) && way + mpMin(prefs.shop) <= shut) all.push({ d, s: way, min: prefs.shop, way: true, note });
    else if (!day || gap) {
      const s = Math.max(gap?.s ?? 0, now, mpHour(d, d === today ? 9 : 10));
      if (s + mpMin(30) <= shut) all.push({ d, s: Math.ceil(s / LW_STEP) * LW_STEP, min: 45, way: false, note });
    }
  }
  const done = (t) => t.s + mpMin(t.min + (t.way ? prefs.way : 0)),
    first = list.find((n) => all.some((t) => done(t) <= n.at)),
    late = first ? list.slice(0, list.indexOf(first)) : list;
  if (!first) return { trip: null, late, closed };
  const fits = all.filter((t) => done(t) <= first.at),
    like = (t) => (learned !== null && lfParse(t.d).getDay() === learned ? 0 : 1) + (t.note ? 0.5 : 0);
  fits.sort((a, b) => like(a) - like(b) || b.way - a.way || b.s - a.s);
  return { trip: fits[0], late, closed };
}

/* ---------- training around dinner ---------- */
function mpTraining(day, meal, minutes, prefs) {
  const out = [],
    main = day.spans.filter((s) => !s.list.every((x) => x.place.train)).at(-1),
    away = main?.list.at(-1),
    limit = mpHour(day.d, 22);
  const add = (how, s, serveBy, why) => out.push({ how, s, e: s + mpMin(minutes), ok: s + mpMin(minutes) <= limit && serveBy, why });
  const clash = (s, e) => day.events.some((x) => !x.place.train && x.s < e && x.e > s);
  if (day.train) return [{ how: "fixed", s: day.train.s, e: day.train.e, ok: true, why: "in your calendar" }];
  if (away && away.e > mpHour(day.d, 12)) {
    const s = away.e + mpMin(prefs.gymWay),
      back = s + mpMin(minutes + prefs.shower + prefs.gymWay),
      eat = back + mpMin(meal && meal.kind !== "fresh" ? prefs.reheat : prefs.quick);
    add("direct", s, eat <= mpHour(day.d, prefs.hard) && !clash(s, s + mpMin(minutes)), `straight from ${mpClean(away.name)}, dinner from ${lwHm(eat)}`);
  }
  if (meal?.serve) {
    const s = meal.serve + mpMin(prefs.eat + prefs.gymGap + prefs.gymWay);
    add("after", s, !clash(s, s + mpMin(minutes)), `${prefs.gymGap} min after dinner, plus the way`);
  }
  return out.sort((a, b) => b.ok - a.ok || a.s - b.s);
}

/* ---------- what approved weeks have in common ---------- */
/* log [{week, strat, days:[0-6], took:[recipe], out:[recipe]}], newest last */
function mpAffinity(log) {
  const n = new Map();
  (log || []).slice(-12).forEach((w) => {
    for (const r of new Set(w.took || [])) n.set(r, (n.get(r) || 0) + 1);
    for (const r of new Set(w.out || [])) n.set(r, (n.get(r) || 0) - 1.5);
  });
  return new Map([...n].map(([r, v]) => [r, Math.max(-1, Math.min(1, v / 3))]));
}
function mpLearn(log) {
  const last = (log || []).slice(-6),
    out = {};
  if (last.length < 3) return out;
  const most = (values) => {
    const n = new Map();
    for (const v of values) n.set(v, (n.get(v) || 0) + 1);
    const [v, c] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
    return c >= 3 && c > last.length / 2 ? { v, n: c, of: last.length } : null;
  };
  const strat = most(last.map((w) => w.strat)),
    scope = most(last.map((w) => (w.days || []).join(",")));
  if (strat) out.strat = strat;
  if (scope?.v) out.days = { ...scope, v: scope.v.split(",").map(Number) };
  return out;
}
/* days groceries were bought on → the weekday of most of them */
function mpShopDay(days) {
  const list = [...new Set(days || [])],
    n = Array(7).fill(0);
  for (const d of list) n[lfParse(d).getDay()]++;
  const top = n.indexOf(Math.max(...n));
  return list.length >= 4 && n[top] >= 3 && n[top] >= list.length * 0.4 ? { v: top, n: n[top], of: list.length } : null;
}
/*MP-CORE-END*/
