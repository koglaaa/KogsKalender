/* ---- Life insights: the facts the engine needs, the inbox, patterns and briefing ----
     lfCtx()       context of lfInsights: stats, sessions, free slots of today and the next 7 days, next week, meals
     lfNiNow(on)   {ctx, all, list}: list = open insights, all = also hidden ones. Kept until the data changes, for five
                   minutes at most; on = true works it out again
   Slots are only named while the calendar is known: ctx.free is null without it. Days outside the range the current tab
   has loaded come from the last look, if that is not older than half an hour.
   Every action asks lfNiNow(true) first, so an old card can never act on old data. */
const LF_NI_FRESH = 5 * 6e4;
const LF_NI_LOOK = 30 * 6e4;
const LF_NI_GAP = 15 * 6e4;
/* a dismissed one is hidden this long, a snoozed one for a week at most: that tells the two apart. No insight lives
   longer than the days in between, because the keys carry their period */
const LF_NI_OFF = 60 * LF_DAY_MS;
const LF_NI_SEEN = "todo-life-insights-seen";

/* ---------- the calendar as it was seen last ---------- */
/* day → {at, list: [{id, s, e, name, own}]}; own: a block the app itself made */
const lfNiDays = new Map();
let lfNiGone = [];
const lfNiCalReady = () => !!calIds && !calErr && !!Object.keys(calIds).length;
const lfNiAll = (map) => Object.keys(calIds).every((cat) => Array.isArray(map[cat]));
/* events that take time, with the days they touch */
function lfNiEvents() {
  const own = new Set(lfFields("b_").map((x) => x.id));
  return allEvents(false)
    .filter((x) => !x.allDay && !x.dld && x.ev.transparency !== "transparent" && !isBlk(x.ev) && x.end > x.s)
    .map((x) => ({
      ...{ id: x.ev.id, s: +x.s, e: +x.end, cat: x.cat, name: x.ev.summary || "" },
      own: own.has(x.ev.id) || String(x.ev.description || "").includes(APPMARK),
    }));
}
/* takes over the loaded days and notes appointments that were there before and are not any more */
function lfNiLook(now) {
  if (!lfNiCalReady()) return;
  const [a, b] = rangeNow().map((d) => lfYmd(+d)),
    today = lfYmd(now),
    events = lfNiEvents(),
    ids = new Set(events.map((x) => x.id));
  const week = lfNiAll(evs),
    day = lfNiAll(tevs);
  for (let i = 0; i < 21; i++) {
    const d = lfAdd(lfWeekStart(today), i);
    if (!(week && d >= a && d < b) && !(day && d === today)) continue;
    const from = +lfParse(d),
      to = +lfParse(lfAdd(d, 1)),
      list = events.filter((x) => x.s < to && x.e > from);
    for (const x of lfNiDays.get(d)?.list || [])
      if (!ids.has(x.id) && !x.own && x.s >= now && x.e - x.s >= 30 * 6e4 && x.s < now + 7 * LF_DAY_MS)
        lfNiGone.push(x);
    lfNiDays.set(d, { at: now, list });
  }
  lfNiGone = lfNiGone.filter((x, i, l) => x.s > now && !ids.has(x.id) && l.findIndex((y) => y.id === x.id) === i);
}
/* the events of a day, or null when they are not known */
function lfNiDay(d, now) {
  const look = lfNiDays.get(d);
  return lfNiCalReady() && look && now - look.at < LF_NI_LOOK ? look.list : null;
}
/* hours to look for free time in: working hours, widened by the times the goals and the plan prefer */
function lfNiHours(d, prefs) {
  const day = lfParse(d),
    w = dayWindow(day);
  let from = w.from * 60,
    to = w.to * 60;
  for (const p of prefs) {
    if (p.days?.length && !p.days.includes(day.getDay())) continue;
    from = Math.min(from, lfMinOfDay(p.from, from));
    to = Math.max(to, lfMinOfDay(p.to, to));
  }
  const at = (min) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min).getTime();
  return [at(from), at(to)];
}
/* free time of today and the next 7 days, or null when the calendar is not known */
function lfNiFree(now, goals, plan) {
  const out = [],
    prefs = [plan.prefs, ...goals.map((g) => g.prefs)].filter(Boolean);
  let known = false;
  for (let i = 0; i <= 7; i++) {
    const d = lfAdd(lfYmd(now), i),
      list = lfNiDay(d, now);
    if (!list) continue;
    known = true;
    const [a, b] = lfNiHours(d, prefs);
    let from = Math.max(a, now);
    for (const x of [...list].sort((p, q) => p.s - q.s)) {
      if (x.s - LF_NI_GAP > from) out.push({ s: from, e: Math.min(b, x.s - LF_NI_GAP) });
      from = Math.max(from, x.e + LF_NI_GAP);
    }
    if (b > from) out.push({ s: from, e: b });
  }
  return known ? out.filter((f) => f.e - f.s >= LF_NI_GAP) : null;
}

/* ---------- the context ---------- */
/* the running year; in December, and as long as there is nothing else, the year that is being planned */
function lfNiYear() {
  const own = new Date().getFullYear();
  if (lf.plans.has(own)) return own;
  return [...lf.plans.keys()].filter((y) => y > own).sort((a, b) => a - b)[0] || own;
}
/* around New Year the goals of both years matter */
function lfNiGoals() {
  const y = new Date().getFullYear(),
    old = lfAdd(lfToday(), -7),
    byId = new Map([y - 1, y, y + 1].flatMap((year) => lfGoals({ year })).map((g) => [g.id, g]));
  return [...byId.values()].filter((g) => !(g.to && g.to < old));
}
/* `started` is filled in, so that no review is asked for a time before the first goal */
function lfNiPlan(goals = lfNiGoals()) {
  const year = lfNiYear(),
    plan = lfPlan(year) || {};
  const first = goals.map((g) => g.from || year + "-01-01").sort()[0] || year + "-01-01";
  /* in January the last month and quarter still belong to the plan of the year before */
  const started = [lfPlan(year - 1)?.started, plan.started || first].filter(Boolean).sort()[0];
  return { ...plan, year, modes: lfModes(), started };
}
/* days with logged work, or with an appointment for work or study */
function lfNiWork(now) {
  const today = lfYmd(now),
    worked = new Set(
      [...tlMap.values()].filter((e) => (items.get(e.taskId)?.cat || e.cat) !== "Privat").map((e) => lfYmd(e.startMs)),
    );
  const days = [1, 2, 3, 4, 5, 6, 7];
  return {
    daysWithWork: days.filter((i) => worked.has(lfAdd(today, -i))).length,
    nextDaysWithWork: days.filter((i) => lfNiDay(lfAdd(today, i), now)?.some((x) => x.cat !== "Privat")).length,
  };
}
/* next week in hours. The plan's fixed hours are in the calendar too, so the larger of the two counts */
function lfNiNextWeek(now, plan) {
  const c = plan.capacity,
    monday = lfAdd(lfWeekStart(now), 7),
    days = [0, 1, 2, 3, 4, 5, 6].map((i) => lfNiDay(lfAdd(monday, i), now));
  if (!c || days.includes(null)) return {};
  const own = new Set(lfFields("b_").map((x) => x.id)),
    all = [...new Map(days.flat().map((x) => [x.id, x])).values()],
    span = [+lfParse(monday), +lfParse(lfAdd(monday, 7))];
  const hours = (list) =>
    lfUnion(
      list.map((x) => [x.s, x.e]),
      ...span,
    ) / 60;
  const fixed = lfN(c.fixed);
  return {
    plannedH: lfRound(
      Math.max(fixed, hours(all.filter((x) => !own.has(x.id)))) + hours(all.filter((x) => own.has(x.id))),
      1,
    ),
    capacityH: lfRound(lfCapacity([], c).free + fixed, 1),
  };
}
/* the first cooking day to come and how many things are still to buy for its week */
function lfNiShop(weeks, today) {
  const recipes = lfDocs("_mr_"),
    pantry = lfDoc("_mp");
  for (const w of weeks) {
    const d = Object.values(w.batches || {})
      .filter((b) => b && !b.done && b.d >= today)
      .map((b) => b.d)
      .sort()[0];
    if (!d) continue;
    const items_ = lmShopping(w, recipes, pantry, today).flatMap((g) => g.items);
    return { week: w.id.slice(4), d, n: items_.filter((i) => !i.bought && i.buy.length).length };
  }
  return null;
}
/* null when no meals are planned at all: then an empty slot means nothing */
function lfNiMeals(now) {
  const today = lfYmd(now),
    tomorrow = lfAdd(today, 1),
    weeks = lfDocs("_mw_"),
    week = weeks.find((w) => w.id === "_mw_" + lfWeekKey(tomorrow));
  if (!lfHasView("meals") || !weeks.length) return null;
  const planned = Object.values(week?.slots || {}).some(Boolean),
    events = (lfNiDay(tomorrow, now) || []).map((x) => ({ ...x, kind: "event" }));
  const out = planned ? lmCovered(lfWeekStart(tomorrow), events, week).map((x) => x.slot) : [];
  const empty = ["lunch", "dinner"].filter(
    (m) => !week?.slots?.[tomorrow + "." + m] && !out.includes(tomorrow + "." + m),
  );
  const left = lmLeft(weeks, tomorrow, lfDocs("_mr_"))
    .filter((x) => x.cooked && x.free > 0 && !x.past)
    .map((x) => ({ name: x.name, n: x.free }));
  const near = weeks.filter((w) => w.id >= "_mw_" + lfWeekKey(today));
  return { tomorrow, empty: planned ? empty : [], left, shop: lfNiShop(near, today) };
}
function lfNiBuild(now) {
  lfNiLook(now);
  const goals = lfNiGoals(),
    plan = lfNiPlan(goals);
  return {
    ...{ now, plan, goals, free: lfNiFree(now, goals, plan), gone: lfNiGone, meals: lfNiMeals(now) },
    stats: new Map(goals.map((g) => [g.id, lfStatsOf(g.id)])),
    sessions: lfSessions(),
    week: { ...lfNiWork(now), ...lfNiNextWeek(now, plan) },
    reviews: lfReviewKeys(),
    state: lfInsightData(),
  };
}

/* ---------- kept until something changes ---------- */
let lfNiKept = null,
  lfNiTimer = 0;
/* every write and snapshot empties lf.cache or replaces lf; the rest is compared by reference */
const lfNiSigns = () => [lf, tlMap, items, WH, calErr, rangeKey, ...Object.values(evs), "|", ...Object.values(tevs)];
function lfNiValid() {
  if (!lfNiKept || !lf.cache.has("insights") || Date.now() - lfNiKept.ctx.now >= LF_NI_FRESH) return false;
  const signs = lfNiSigns();
  return signs.length === lfNiKept.signs.length && signs.every((x, i) => x === lfNiKept.signs[i]);
}
function lfNiNow(again = false) {
  if (!again && lfNiValid()) return lfNiKept;
  const ctx = lfNiBuild(Date.now()),
    any = ctx.goals.length || lf.plans.size;
  lfNiKept = { ctx, signs: lfNiSigns(), all: any ? lfCandidates(ctx) : [], list: any ? lfInsights(ctx) : [] };
  lf.cache.set("insights", true);
  lfNiFirstSeen(lfNiKept.all);
  return lfNiKept;
}
const lfCtx = () => lfNiNow().ctx;
/* worked out in a pause, never inside the drawing of another tab or a key press */
function lfNiSoon() {
  if (lfNiTimer || !loaded) return;
  lfNiTimer = setTimeout(() => {
    lfNiTimer = 0;
    lfNiNow();
    lfPaintBadge();
  }, 150);
}
setInterval(() => {
  if (!loaded) return;
  if (!lfNiValid()) lfNiSoon();
  if (tab === "life" && !typingIn() && !lfPopFor) lfDraw();
}, LF_NI_FRESH);

/* when each one came up first, on this device: newer ones stand above equal older ones */
let lfNiFirst = {};
try {
  lfNiFirst = JSON.parse(localStorage.getItem(LF_NI_SEEN) || "{}");
} catch (e) {
  console.error(e);
}
function lfNiFirstSeen(all) {
  const next = Object.fromEntries(all.map((i) => [i.key, lfNiFirst[i.key] || Date.now()]));
  if (JSON.stringify(next) === JSON.stringify(lfNiFirst)) return;
  lfNiFirst = next;
  try {
    localStorage.setItem(LF_NI_SEEN, JSON.stringify(next));
  } catch (e) {
    console.error(e);
  }
}

/* ---------- what is asked, in buttons ---------- */
/* the button's label, or "" when the place it leads to is not there */
function lfNiLabel(i) {
  const a = i.action;
  if (!a) return "";
  if (a.kind === "planweek") return lfHasView("week") ? a.label : "";
  if (a.kind === "schedule") return LF_ACT.schedule || lfHasView("week") ? a.label : "Open goal";
  return a.label;
}
const lfNiData = (i) => {
  const a = i.action || {};
  return { key: i.key, ...(a.kind === "schedule" ? { goal: a.goalId, s: a.s, e: a.e } : {}) };
};
const lfNiBad = (i) => i.type === "warning" && i.score >= 70;
/* the number on the tab: what should not wait. Less or more of it with the chosen setting */
const LF_NI_LOUD = { minimal: 85, balanced: 70, proactive: 50 };
function lfNiLoud() {
  const { ctx, list } = lfNiNow(),
    n = lfNtOf(ctx.plan);
  return list.filter((i) => i.action && i.score >= LF_NI_LOUD[n.level] && n.areas[i.area] !== false);
}
/* shown on the screen: no toast is needed for these any more */
const lfNiShown = new Set();
function lfNiCard(i) {
  lfNiShown.add(i.key);
  const label = lfNiLabel(i),
    data = lfNiData(i);
  const no = i.action?.alt
    ? `<button type="button" class="tb" data-once data-lf="insGo"${lfData({ ...data, no: 1 })}>${esc(i.action.alt)}</button>`
    : "";
  return lfCard({
    ...{ title: i.title, text: i.text, area: i.goalId || i.area === "food" ? i.area : "", bad: lfNiBad(i) },
    action: label ? { lf: "insGo", label, data } : null,
    more: no,
    hide: { key: i.key },
  });
}
LF_SLOTS.insights = () => {
  const goals = lfGoals();
  if (goals.length && goals.every((g) => lfStatsOf(g.id)?.state === "waiting")) return lfStartCards(goals);
  /* another year is shown: today's questions do not belong there */
  if (lfYear() !== lfNiYear()) return "";
  return lfNiNow().list.slice(0, 3).map(lfNiCard).join("");
};
LF_SLOTS.insightCount = () => (lfYear() === lfNiYear() ? lfNiNow().list.length : 0);
let lfNiCount = 0;
lfSetBadge(() => {
  if (lfNiValid()) lfNiCount = lfNiLoud().length;
  else lfNiSoon();
  return lfNiCount;
});

/* ---------- acting ---------- */
/* what became of an insight; it learns from acted and off. Best effort: a failed note must not hide the real result */
const lfNiNote = (fn) =>
  lfCommit(
    () => {
      const state = { hide: {}, acted: {}, off: {}, ...lfInsightData() };
      fn(state);
      return { changes: { _ls: lfDocChange("_ls", state) } };
    },
    { quiet: true },
  );
const lfNiActed = (i, hide) =>
  lfNiNote((state) => {
    state.acted[i.type] = lfN(state.acted[i.type]) + 1;
    if (hide) state.hide[i.key] = Date.now() + LF_NI_OFF;
  });
/* the button again after a redraw: a popover needs something to stand next to */
const lfNiButton = (b) =>
  b.isConnected ? b : document.querySelector(`#life [data-lf="insGo"][data-key="${CSS.escape(b.dataset.key)}"],#ws [data-lf="insGo"][data-key="${CSS.escape(b.dataset.key)}"]`) || b;
/* asks Google again: the event may be only seconds old */
async function lfNiSlotFree(s, e) {
  const busy = await busyBetween(new Date(s), new Date(e));
  return !busy.some(([a, b]) => +a < e && +b > s);
}
async function lfNiSchedule(i, b, event) {
  const { s, e, goalId } = i.action;
  if (!LF_ACT.schedule && !lfHasView("week")) return lfGo("goals", goalId);
  let free = false;
  try {
    free = await lfNiSlotFree(s, e);
  } catch (x) {
    console.error(x);
    return toast("The calendar could not be read, so nothing was planned.");
  }
  if (!free) {
    /* the watched list may still be older than what Google just said */
    for (const [d, look] of lfNiDays) if (d === lfYmd(s)) look.list.push({ id: "taken" + s, s, e, cat: "", own: true });
    mcp?.invalidate?.(GC, "list_events")?.catch?.((x) => console.error(x));
    lf.cache.delete("insights");
    lfDraw();
    return toast("That time is taken now. Nothing was planned.");
  }
  if (!LF_ACT.schedule) lfGo("week", { goal: goalId });
  else if ((await LF_ACT.schedule(lfNiButton(b), event)) === false) return;
  lfNiActed(i);
}
async function lfNiLevel(i) {
  const goal = lfGoal(i.action.goalId),
    monday = lfNextMonday(),
    next = lfChange(goal, { level: i.action.level }, monday);
  if (!(await lfSaveGoal(next))) return;
  await lfNiActed(i);
  lfDid(
    { undo: () => lfSaveGoal(goal) },
    `${goal.name}: ${LF_LEVEL_NAMES[i.action.level].toLowerCase()} from ${lfDayText(monday)}`,
  );
}
async function lfNiRecovery(i) {
  const { from, to } = i.action,
    year = lfNiYear();
  const yes = await lfAsk({
    title: "Add recovery days?",
    text: `${lfDayText(from)} to ${lfDayText(to)}. Your routines count with their minimum on these days.`,
    yes: "Add recovery days",
  });
  if (!yes) return;
  const modes = [...(lfPlan(year)?.modes || []), { id: lfNewId(), kind: "recovery", from, to, note: "" }],
    r = await lfSavePlan(year, { modes });
  if (!r) return;
  await lfNiActed(i, true);
  lfDid(r, `Recovery from ${lfDayText(from)} to ${lfDayText(to)}`);
}
async function lfNiConfirm(i, no) {
  const r = await lfConfirmSession(i.action.sessionId, !no);
  if (!r) return;
  await lfNiActed(i);
  lfDid(r, `${lfGoal(i.goalId)?.name || "Session"}: ${no ? "marked as not done" : "done"}`);
}
const LF_NI_DO = {
  confirm: (i, b) => lfNiConfirm(i, b.dataset.no),
  schedule: lfNiSchedule,
  level: lfNiLevel,
  mode: lfNiRecovery,
  goal: (i) => (lfNiActed(i), lfGo("goals", i.action.goalId)),
  planweek: (i) => (lfNiActed(i), lfGo("week")),
  meals: (i) => (lfNiActed(i), lfGo("meals")),
  reviewNow: (i) => (lfNiActed(i), lfGo("review", { key: i.action.review, go: true })),
};
/* data-key names the insight. It is looked up again: what it says has to be true now */
LF_ACT.insGo = async (b, event) => {
  const i = lfNiNow(true).all.find((x) => x.key === b.dataset.key);
  if (!i?.action) {
    lfDraw();
    return toast("No longer needed. The list is up to date again.");
  }
  if (b.dataset.s && +b.dataset.s !== i.action.s) {
    lfDraw();
    return toast("That time is no longer free. The suggestion was updated.");
  }
  await LF_NI_DO[i.action.kind](i, b, event);
};
LF_ACT.hideInsight = async (b) => {
  const i = lfNiNow().all.find((x) => x.key === b.dataset.key);
  const r = await lfInsightState((state) => {
    state.hide = lfNiPrune(state.hide);
    state.hide[b.dataset.key] = Date.now() + LF_NI_OFF;
    if (i) state.off = { ...state.off, [i.type]: lfN(state.off?.[i.type]) + 1 };
  });
  lfDid(r, "Dismissed");
};
/* old entries go away on the way */
const lfNiPrune = (hide) => Object.fromEntries(Object.entries(hide || {}).filter(([, until]) => until > Date.now()));
const lfNiSnoozed = () => {
  const { ctx, all } = lfNiNow(),
    until = (i) => ctx.state.hide?.[i.key] || 0;
  return all
    .filter((i) => until(i) > Date.now() && until(i) - Date.now() < 9 * LF_DAY_MS)
    .map((i) => ({ ...i, until: until(i) }))
    .sort((a, b) => a.until - b.until);
};
/* six in the morning of tomorrow, or of next Monday */
const lfNiWake = (when) => {
  const d = lfParse(when === "week" ? lfNextMonday() : lfAdd(lfToday(), 1));
  return d.setHours(6, 0, 0, 0);
};
LF_ACT.insLater = (b) => {
  const go = (when, text, note) =>
    `<button type="button" class="tb" data-once data-lf="insSnooze" data-key="${esc(b.dataset.key)}" data-when="${when}">${text}<small>${note}</small></button>`;
  lfPop(
    b,
    `<h4>Remind me again</h4><div class="ivLt">${go("day", "Tomorrow", lfDayText(lfAdd(lfToday(), 1)))}${go("week", "Next week", lfDayText(lfNextMonday()))}</div>`,
    "Remind me again",
  );
};
LF_ACT.insSnooze = async (b) => {
  const until = lfNiWake(b.dataset.when);
  const r = await lfInsightState((state) => {
    state.hide = { ...lfNiPrune(state.hide), [b.dataset.key]: until };
  });
  if (lfDid(r, `Back on ${lfDayText(lfYmd(until))}`)) lfPopClose();
};
LF_ACT.insWake = async (b) => {
  const r = await lfInsightState((state) => {
    const { [b.dataset.key]: _, ...hide } = lfNiPrune(state.hide);
    state.hide = hide;
  });
  lfDid(r, "Open again");
};

/* ---------- "Why?" ---------- */
/* the figures behind an insight as [name, value] */
function lfNiFacts(i) {
  const goal = i.goalId && lfGoal(i.goalId),
    s = goal && lfStatsOf(goal.id),
    { ctx } = lfNiNow(),
    out = [];
  if (goal && s) {
    const [main, sub] = lfFigures(goal, s);
    out.push(["Goal", lfRule({ ...goal, catchUp: null }, s)], ["Now", main]);
    if (sub) out.push(["", sub]);
    out.push(["State", lfStateOf(goal, s)[1]]);
  }
  if (i.type === "capacity")
    out.push(["In the calendar", lfNum(ctx.week.plannedH) + " h"], ["Room", lfNum(ctx.week.capacityH) + " h"]);
  if (i.type === "recovery")
    out.push(
      ["Last 7 days", ctx.week.daysWithWork + " with work"],
      ["Next 7", ctx.week.nextDaysWithWork + " with work"],
    );
  const n = ctx.state.off?.[i.type],
    word = i.score >= 70 ? "high" : i.score >= 50 ? "medium" : "low";
  out.push(["Weight", word + (n ? `, dismissed ${n === 1 ? "once" : n + " times"} before` : "")]);
  return out;
}
LF_ACT.insWhy = (b) => {
  const i = lfNiNow().all.find((x) => x.key === b.dataset.key);
  if (!i) return toast("No longer needed.");
  const facts = lfNiFacts(i).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`);
  lfPop(b, lfMask(`<h4>${esc(i.title)}</h4><p class="lfAskT">${esc(i.why)}</p><dl class="lfAb">${facts.join("")}</dl>`), "Why");
};

/* ---------- panel: inbox ---------- */
let lfNiTab = "open";
function lfNiSince(i) {
  const d = lfYmd(lfNiFirst[i.key] || Date.now());
  return d === lfToday() ? "new today" : "since " + lfDayText(d);
}
function lfNiRow(i) {
  const key = lfData({ key: i.key }),
    label = lfNiLabel(i),
    data = lfData(lfNiData(i)),
    snoozed = !!i.until,
    name = esc(i.title);
  if (!snoozed) lfNiShown.add(i.key);
  const act = snoozed
    ? `<button type="button" class="tb" data-once data-lf="insWake"${key}>Open again</button>`
    : (label ? `<button type="button" class="tb" data-once data-lf="insGo"${data}>${esc(label)}</button>` : "") +
      (i.action?.alt
        ? `<button type="button" class="tb" data-once data-lf="insGo" data-no="1"${data}>${esc(i.action.alt)}</button>`
        : "");
  const end = snoozed
    ? ""
    : `<button type="button" class="tb ivL" data-lf="insLater"${key} aria-label="Later: ${name}">Later ▾</button><button type="button" class="lfX" data-once data-lf="hideInsight"${key} aria-label="Dismiss: ${name}" title="Dismiss">×</button>`;
  const area = i.goalId || i.area === "food" ? lfAreaTag(i.area) : `<span class="lfAr">Plan</span>`;
  return `<li class="ivR${lfNiBad(i) ? " ivBad" : ""}${snoozed ? " ivZ" : ""}">${area}<div class="ivT"><b title="${name}">${name}</b><span title="${esc(i.text)}">${esc(i.text)}</span></div><small>${snoozed ? "back " + lfDayText(lfYmd(i.until)) : lfNiSince(i)}</small><button type="button" class="lfTx" data-lf="insWhy"${key} aria-label="Why: ${name}">Why?</button><span class="ivA"><span>${act}</span>${end}</span></li>`;
}
/* the number in the sidebar counts only what should not wait; the list says so, or the two would seem to disagree */
function lfNiInboxNote() {
  const n = lfNiLoud().length;
  return n ? `${n} should not wait, these come first` : "most important first";
}
function lfNiInbox() {
  const { list } = lfNiNow(),
    later = lfNiSnoozed();
  const open = [...list].sort(
    (a, b) => Math.round(b.score) - Math.round(a.score) || lfNiFirst[b.key] - lfNiFirst[a.key],
  );
  const rows = lfNiTab === "open" ? open : later;
  const chip = (id, text, n) =>
    `<button type="button" class="chip" data-lf="insTab" data-v="${id}" aria-pressed="${lfNiTab === id}">${text}${n ? " " + n : ""}</button>`;
  const none =
    lfNiTab === "open"
      ? "Nothing to decide. New suggestions appear here when a goal, your calendar or a deadline asks for one."
      : "Nothing is snoozed. With “Later” a suggestion goes away until tomorrow or next Monday.";
  return lfPanel("ivBox", {
    title: "Inbox",
    sub: lfNiTab === "open" && open.length ? lfNiInboxNote() : "",
    actions: `<span class="dkgrp">${chip("open", "Open", open.length)}${chip("later", "Snoozed", later.length)}</span>`,
    body: rows.length ? `<ul class="ivU">${rows.map(lfNiRow).join("")}</ul>` : `<p class="lfQuiet ivNo">${none}</p>`,
    flush: true,
    cls: rows.length ? "lfGrow" : "",
  });
}
LF_ACT.insTab = (b) => {
  lfNiTab = b.dataset.v;
  lfDraw();
};

/* ---------- panel: patterns ---------- */
/* finished weeks as shares of their target, and the planned blocks the time archive has kept */
function lfNiPatternData() {
  const weeks = new Map(),
    names = {},
    today = lfToday(),
    modes = lfModes();
  for (const goal of lfGoals({ archived: true, year: lfNiYear() }).filter(lfRhythm)) {
    const entries = lfEntries(goal),
      full = lfFill(goal, today);
    if (!entries.length) continue;
    names[goal.id] = goal.name || "Goal";
    for (const w of lfPastWeeks(full, lfOwn(full, entries), today, modes)) {
      const exam = lfModeOn(modes, lfAdd(w.start, 3)) === "exam";
      if (!weeks.has(w.start)) weeks.set(w.start, { key: w.key, exam, values: {} });
      weeks.get(w.start).values[goal.id] = w.done / w.target;
    }
  }
  const stored = [...tlArch].filter(([id]) => id.startsWith("_ar_w_")).flatMap(([, x]) => x.blocks || []);
  /* appointments are kept only when time was logged for them, so they say nothing about how often a block is worked */
  const status = (b) => (b.kind === "event" ? "event" : b.workedMin > 0 || b.done ? "done" : "missed");
  const blocks = stored
    .filter((b) => b.day < today && b.plannedMin > 0)
    .map((b) => ({
      ...{ hour: new Date(b.planStart).getHours(), plannedMin: b.plannedMin, workedMin: b.workedMin },
      ...{ status: status(b), cat: b.cat || "Other" },
    }));
  return { weeks: [...weeks].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, w]) => w), blocks, names };
}
let lfNiFound = null;
/* the tests take a moment, so they run after the page is drawn */
function lfNiPatterns() {
  const signs = [lf, tlArch, lfToday()];
  if (lfNiFound && signs.every((x, i) => x === lfNiFound.signs[i])) return lfNiFound;
  setTimeout(() => {
    const data = lfNiPatternData();
    lfNiFound = { signs, data, list: lfPatterns(data), needs: lfPatternNeeds(data) };
    if (tab === "life" && lfCurrentView().id === "insights" && !typingIn()) lfDraw();
  }, 30);
  return lfNiFound;
}
function lfNiPicture(view) {
  if (view.dots) {
    const top = Math.max(1, ...view.dots.flat()) * 1.05,
      at = (v) => lfRound((v / top) * 60, 1);
    const dots = view.dots.map(
      ([x, y]) => `<circle cx="${lfRound(4 + at(x), 1)}" cy="${lfRound(64 - at(y), 1)}" r="2.6"/>`,
    );
    return `<svg class="ivDt" viewBox="0 0 68 68" role="img" aria-label="One dot per week, the first goal to the right, the second upwards"><path d="M4 2V64H66"/>${dots.join("")}</svg>`;
  }
  const max = Math.max(1, ...view.bars.map((b) => b.v));
  return `<div class="ivBr">${view.bars
    .map(
      (b) =>
        `<span>${esc(b.label)}${b.n ? ` <small>(${b.n})</small>` : ""}</span><i><u style="width:${lfPct(b.v / max)}%"></u></i><b>${Math.round(b.v * 100)}%</b>`,
    )
    .join("")}</div>`;
}
function lfNiPattern(p) {
  const sure = p.p == null ? "median, no test" : "p = " + (p.p < 0.001 ? "under 0.001" : p.p.toFixed(3));
  const unit = p.id.startsWith("exam") || p.id.startsWith("pair") ? "weeks" : "blocks";
  return `<li>${lfNiPicture(p.view)}<div><b>${esc(p.text)}</b><small>n = ${p.n} ${unit}, ${sure}</small></div></li>`;
}
function lfNiNeed(x) {
  const left = x.need - x.have,
    word = left === 1 ? x.unit.replace(/s\b/, "") : x.unit;
  const text = left <= 0 ? "enough, nothing clear so far" : `${left} more ${word}`;
  return `<li><span>${esc(x.label)}</span>${lfTrack({ share: x.have / x.need, tip: `${x.have} of ${x.need} ${x.unit}` })}<small>${esc(text)}</small></li>`;
}
/* Only what was found, with the number of weeks or blocks behind it. What is still too little stays folded: a bar that is
   half full is no result */
function lfNiPatternPanel() {
  const found = lfNiPatterns();
  if (!found) return lfPanel("ivPat", { title: "Patterns", body: `<p class="lfQuiet">Looking through your weeks …</p>` });
  const { data, list, needs } = found,
    kinds = new Set(list.map((p) => p.id.split(":")[0])),
    open = needs.filter((x) => !kinds.has(x.id));
  const wait = open.length
    ? `<details class="ivWt" data-keep="ivWt"><summary>${list.length ? "What needs more weeks" : "Nothing to say yet: what each pattern still needs"}</summary><ul class="ivNd">${open.map(lfNiNeed).join("")}</ul></details>`
    : "";
  return lfPanel("ivPat", {
    title: "Patterns",
    sub: `from ${lfCount(data.weeks.length, "weeks")} and ${lfCount(data.blocks.length, "planned blocks")}`,
    body: (list.length ? `<ul class="ivPt">${list.map(lfNiPattern).join("")}</ul>` : "") + wait,
    foot: list.length ? "Things that happen together. That does not show that one causes the other." : "",
  });
}

/* ---------- panel: briefing ---------- */
let lfNiBrief = "day";
const lfNiMany = (list, max) =>
  list.slice(0, max).join(", ") + (list.length > max ? ` and ${list.length - max} more` : "");
/* appointments and planned sessions: one line each for a day, one line per day for a week */
function lfNiBriefPlan(ctx) {
  const today = lfYmd(ctx.now),
    names = new Map(ctx.sessions.map((s) => [s.id, ctx.goals.find((g) => g.id === s.g)?.name]));
  const of = (d) => (lfNiDay(d, ctx.now) || []).filter((x) => lfYmd(x.s) === d).sort((a, b) => a.s - b.s),
    name = (x) => names.get(x.id) || x.name || "Without a title";
  if (!lfNiDay(today, ctx.now)) return [["Calendar", "Not available right now."]];
  if (lfNiBrief === "day") {
    const list = of(today).map((x) => [`${lfTime(x.s)}–${lfTime(x.e)}`, name(x)]);
    return list.length ? list : [["Calendar", "Nothing today."]];
  }
  const out = [];
  for (let d = today; d <= lfAdd(lfWeekStart(today), 6); d = lfAdd(d, 1)) {
    const list = of(d).map((x) => `${name(x)} ${lfTime(x.s)}`);
    out.push([lfDayText(d), lfNiMany(list, 3) || "free"]);
  }
  return out;
}
function lfNiBriefDue(ctx) {
  const today = lfYmd(ctx.now),
    last = lfNiBrief === "day" ? today : lfAdd(lfWeekStart(today), 6);
  const steps = ctx.goals.flatMap((g) => lfOpenSteps(g).map((s) => ({ t: s.t || "Step", due: s.due }))),
    tasks = [...items.values()].filter((t) => !t.done).map((t) => ({ t: t.title, due: t.due }));
  return [...tasks, ...steps]
    .filter((x) => x.due && x.due <= last)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((x) => [x.due < today ? "Overdue" : lfDayText(x.due), x.t]);
}
function lfNiBriefPanel() {
  const { ctx } = lfNiNow(),
    b = lfBriefing(ctx, lfNiBrief),
    names = new Set(ctx.goals.map((g) => g.name)),
    due = lfNiBriefDue(ctx);
  const goals = b.lines.filter((l) => names.has(l.label)).map((l) => [l.label, l.text]);
  const part = (title, lines) =>
    lines.length
      ? `<h5 aria-level="3">${title}</h5><dl class="ivDl">${lines.map(([k, v]) => `<dt title="${esc(k)}">${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`
      : "";
  const chip = (id, text) =>
    `<button type="button" class="chip" data-lf="insBrief" data-v="${id}" aria-pressed="${lfNiBrief === id}">${text}</button>`;
  return lfPanel("ivBrf", {
    scroll: true,
    title: "Briefing",
    sub: b.title,
    actions: `<span class="dkgrp">${chip("day", "Today")}${chip("week", "This week")}</span>`,
    body: part(lfNiBrief === "day" ? "Appointments" : "Days", lfNiBriefPlan(ctx)) + part("Due", due) + part("Goals", goals),
  });
}
LF_ACT.insBrief = (b) => {
  lfNiBrief = b.dataset.v;
  lfDraw();
};

/* ---------- the view ---------- */
function lfNiHtml() {
  if (!lfNiGoals().length)
    return `<section class="pn lfWel"><div><h3>Insights</h3><p>As soon as you have goals, this page tells you when one needs a decision, where a free hour fits, and what your weeks have in common.</p><div class="lfWelA"><button type="button" class="tb pri" data-lf="newGoal">Add a goal</button></div></div></section>`;
  return `<div class="lfDash ivV"><div class="lfCol">${lfNiInbox()}${lfNiPatternPanel()}</div><div class="lfCol side" data-keep="ivSide">${lfNiBriefPanel()}</div></div>`;
}
lfAddView({ id: "insights", label: "Insights", order: 60, render: (el) => lfHtml(el, lfNiHtml()) });
