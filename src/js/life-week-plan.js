/* ---- Life, next week: placing the work, the meals and the goals ----
   Everything that puts blocks into a draft without the user's hand goes through nwPlace(). It only uses time that is
   really there: never over an event, never in protected time, never on days on which the activity is paused or not
   decided, and never above the limit of a day. What does not fit is returned with the reason.

   an item   {key, q, name, minutes, op:{kind, cat, goalId?|taskId?|batchId?|step?, part?, parts?}, due?, prefs?, windows?,
              distinct?, days?, strategy?, asap?, afterShop?, extra (beyond the minimum: stops at the week's limit)}
   nwTaskList(ctx)          the tasks that could be planned, with what is known about their length
   nwTaskItems / nwMealItems / nwPrepItems / nwGoalItems      items of one kind
   nwDraftAll(ctx) → {ops, un}   a whole draft: protected time, preparation, tasks by deadline, meals, minimum of the
                            goals, then the rest of the goals. Locked, written and moved blocks stay where they are.
   nwAlts(ctx)              up to three plans that really differ, each made with other answers (nwWith) */
const NW_SHOP_HOURS = { from: 9, to: 18 };
const NW_SPREADS = [
  ["balanced", "Balanced", "on the days with the most free time"],
  ["early", "Early", "as soon as possible"],
  ["few", "Few days", "on few days, so that others stay free"],
  ["late", "Late", "close to the deadline"],
  ["manual", "I choose", "you choose the times yourself"],
];
const nwFixedOp = (o) => !nwOpen(o) || !!o.locked || !!o.mv;
function nwNewOp(fields, among = nw.ops) {
  const base = "w_" + (fields.goalId || fields.taskId || fields.batchId || fields.kind) + "_" + fields.s;
  let id = base;
  for (let i = 2; among.some((o) => o.id === id); i++) id = base + "_" + i;
  return { id, status: "draft", src: "proposal", cat: "Privat", ...fields };
}

/* ---------- how much ---------- */
const nwPct = () => {
  const l = nwLevel();
  return LR_LEVELS[l] || lfClamp(10, 100, +l || 65);
};
/* the most this week should take: a share of the open time, and never more than its days allow */
function nwLimit(ctx) {
  const open = ctx.cap.open + ctx.cap.planned,
    days = lfSum(ctx.cap.days.map((x) => Math.min(x.open + x.planned, ctx.caps.byDay[x.d].opMin)));
  return Math.round(Math.min((open * nwPct()) / 100, days) / 15) * 15;
}

/* ---------- the placer ---------- */
const nwMinutes = (ops) => lfSum(ops.filter((o) => o.kind !== "rest" && nwOpen(o)).map((o) => (o.e - o.s) / LW_MIN));
function nwPlace(ctx, base, items, limit = nwLimit(ctx)) {
  const ops = [],
    un = new Map();
  const miss = (it, why) => {
    const old = un.get(it.key);
    if (old) old.n++;
    else un.set(it.key, { key: it.key, name: it.name, why, n: 1 });
  };
  for (const it of items) {
    const all = [...base, ...ops],
      same = all.filter((o) => (it.op.taskId ? o.taskId === it.op.taskId : it.op.goalId && o.goalId === it.op.goalId));
    if (it.extra && nwMinutes(all) + it.minutes > limit) {
      miss(it, `the week would be busier than ${hTxt(limit)}`);
      continue;
    }
    const shop = it.afterShop && all.find((o) => o.kind === "shop"),
      asked = { ...nwAsked(ctx, all), windows: it.windows || ctx.windows };
    const item = { ...it, ...it.op, days: [...(it.days || []), ...same.map((o) => lfYmd(o.s))] },
      q = { ...lwItemQuery(asked, item, all, Math.max(ctx.now, shop?.e || 0)), avoid: nw.answers.avoid?.[it.op.goalId] };
    if (it.asap) q.asap = true;
    let [slot] = lwSlots({ ...q, windows: lwRoom(asked, all, it.minutes) });
    /* a deadline or the minimum of a goal may fill a day more than planned, but not a day whose measure the user has set */
    if (!slot && it.push) {
      const byDay = Object.fromEntries(Object.entries(ctx.caps.byDay).map(([d, c]) => [d, nw.answers.days[d] ? c : LR_DAY_KINDS.intense]));
      [slot] = lwSlots({ ...q, windows: lwRoom({ ...asked, caps: { ...ctx.caps, byDay } }, all, it.minutes) });
    }
    if (slot) ops.push(nwNewOp({ ...it.op, name: it.name, q: it.q, s: slot.s, e: slot.e }, all));
    else miss(it, lwWhyNot(asked, item, q));
  }
  return { ops, un: [...un.values()] };
}

/* ---------- tasks ---------- */
const nwLastWeek = () => lfDoc(nwDocId(lfWeekKey(lfAdd(nw.week, -7))))?.answers?.tasks || {};
/* {min, how}: what is left of the estimate, else what such tasks usually took, else an hour */
function nwLength(t, cases) {
  const own = nw.answers.est[t.id];
  if (own) return { min: own, how: "" };
  const est = estOf(t),
    done = tlSum(tlTaskEntries(t.id));
  if (est) return { min: Math.max(15, est - done), how: done && est > done ? `left of ${effTxt(est)}` : "" };
  const usual = teUsual(t.title, cases);
  return usual ? { min: usual.min, how: "usual length" } : { min: 60, how: "assumed" };
}
/* steps of goals that are due by then count as tasks */
function nwDueSteps() {
  const planned = new Set(
    lfSessions()
      .filter((x) => x.state === "planned")
      .map((x) => x.step),
  );
  for (const o of nw.ops) if (o.step && !nwOpen(o)) planned.add(o.step);
  const rows = [];
  /* around New Year the steps of both years */
  const goals = [nw.week, nwEnd()].flatMap((d) => lfGoals({ year: +d.slice(0, 4) }));
  for (const g of new Map(goals.map((x) => [x.id, x])).values())
    for (const s of g.kind === "steps" ? lfOpenSteps(g) : [])
      if (s.due && s.due <= nwEnd() && (s.due >= nw.week || s.due < lfToday()) && !planned.has(s.id))
        rows.push({ id: "step:" + s.id, step: s.id, goalId: g.id, name: s.t || "Step", due: s.due, cat: g.cat, of: g.name });
  return rows;
}
/* open, without a block ahead, and not only the heading of its own parts */
function nwTaskOpen(t) {
  if (t.done || !t.title || kidDocs(t).some((k) => !k.done) || allSplit(t)) return false;
  if (nw.ops.some((o) => o.taskId === t.id && !nwOpen(o))) return false;
  return !t.plan?.end || parseDT(t.plan.end) < new Date();
}
/* the tasks of this week first; group "now": due soon or long enough to start early, "later": the rest can wait */
function nwTaskList() {
  const before = nwLastWeek(),
    cases = teCases(),
    split = nw.answers.split || {},
    block = nwPref().block;
  const rows = [...items.values()].filter(nwTaskOpen).map((t) => {
    const len = nwLength(t, cases),
      due = nw.answers.due[t.id] || dkDueOf(t) || "",
      par = partOf(t);
    const late = !!due && due < lfToday(),
      soon = late || (due >= nw.week && due <= lfAdd(nwEnd(), 3)) || (due > nwEnd() && len.min >= 120 && due <= lfAdd(nwEnd(), 14));
    return {
      ...{ id: t.id, name: par ? `${par.title}: ${partName(t)}` : t.title, cat: t.cat, due, late, time: t.time || "" },
      ...{ min: len.min, how: len.how, small: len.min < 30, group: due && soon && len.min >= 30 ? "now" : "later" },
      moved: before[t.id] === "next",
    };
  });
  for (const s of nwDueSteps()) {
    const min = nw.answers.est[s.id] || 60;
    rows.push({ ...s, min, how: nw.answers.est[s.id] ? "" : "assumed", late: s.due < lfToday(), group: "now", time: "" });
  }
  for (const t of rows) {
    if (t.moved) t.group = "now";
    t.act = "cat:" + (t.cat || "Privat");
    const auto = nwAuto(t.act);
    t.preset = auto === "ignore" ? "leave" : auto === "manual" ? "self" : auto === "flex" ? "flex" : t.group === "now" ? "plan" : "leave";
    t.pick = nw.answers.tasks[t.id] || t.preset;
    t.parts = t.step || split[t.id] === false ? [Math.min(t.min, 240)] : lrChunks(t.min, block);
  }
  const due = (t) => t.due || "9999";
  return rows.sort((a, b) => (a.group === b.group ? 0 : a.group === "now" ? -1 : 1) || due(a).localeCompare(due(b)) || b.min - a.min);
}
const nwTaskById = (id) => nwTaskList().find((t) => t.id === id);
function nwWorkWindow(d) {
  const w = dayWindow(lfParse(d));
  return { d, from: Math.min(w.to, Math.max(w.from, nwPref().first)), to: w.to };
}
/* one task as items, without the sessions that have a block already */
function nwTaskItems(t, base) {
  const have = base.filter((o) => (t.step ? o.step === t.step : o.taskId === t.id)).length,
    /* a deadline early in the day needs the block the day before */
    due = t.time && t.time < "12:00" && t.due > nw.week ? lfAdd(t.due, -1) : t.due,
    n = t.parts.length,
    spread = nwSpread();
  return t.parts.slice(have).map((minutes, i) => ({
    ...{ key: "task:" + t.id, q: "tasks", name: n > 1 ? `${t.name} (${have + i + 1}/${n})` : t.name, minutes, due },
    push: !!t.due && t.due <= lfAdd(nwEnd(), 1),
    windows: nw.answers.late ? null : nwDays().map(nwWorkWindow),
    ...(spread !== "balanced" && { strategy: spread }),
    op: {
      ...(t.step ? { kind: "session", goalId: t.goalId, step: t.step } : { kind: "task", taskId: t.id }),
      ...{ cat: t.cat || "Privat", ...(n > 1 && { part: have + i + 1, parts: n, total: t.min }), due: t.due || "" },
    },
  }));
}

/* ---------- meals (only when the meals module is there) ---------- */
function nwMeals() {
  if (typeof lfWeekMeals !== "function") return null;
  try {
    const m = lfWeekMeals(nw.key),
      saved = nw.ops.filter((o) => !nwOpen(o));
    const cook = (m?.cook || []).filter((c) => !saved.some((o) => o.batchId === c.batchId) && nwAuto("cook") !== "ignore");
    const shop = m?.shop && nwAuto("shop") !== "ignore" && !saved.some((o) => o.kind === "shop" && o.q === "meals") ? m.shop : null;
    return cook.length || shop ? { cook, shop, open: m.open || 0 } : null;
  } catch (e) {
    console.error(e);
    return null;
  }
}
const nwShopDays = (until = "") =>
  nwDays()
    .filter((d) => lwShopNote(d) !== "closed" && (!until || d < until))
    .map((d) => ({ d, from: Math.max(NW_SHOP_HOURS.from, nwPref().first), to: NW_SHOP_HOURS.to }));
function nwMealItems(ctx, base) {
  const m = nwMeals();
  if (!m) return [];
  /* the day chosen in the meal plan stays, unless it is over */
  const cookOn = (day) => day && lfParse(lfAdd(day, 1)) > ctx.now && ctx.windows.filter((w) => w.d === day);
  const shop = m.shop &&
    !base.some((o) => o.kind === "shop" && o.q === "meals") && {
      ...{ key: "shop", q: "meals", name: "Groceries", minutes: m.shop.minutes || 45, windows: nwShopDays(), asap: true },
      op: { kind: "shop", cat: "Privat" },
    };
  const cook = m.cook
    .filter((c) => !base.some((o) => o.batchId === c.batchId))
    .map((c) => ({
      ...{ key: "cook:" + c.batchId, q: "meals", name: c.name, minutes: c.minutes || 45, prefs: { from: 16, to: 20.5 }, afterShop: true },
      ...(cookOn(c.day)?.length && { windows: cookOn(c.day) }),
      op: { kind: "cook", cat: "Privat", batchId: c.batchId },
    }));
  return [shop, ...cook].filter(Boolean);
}

/* ---------- what a special week needs ---------- */
function nwOccasions(ctx) {
  const near = ctx.all.filter((x) => x.s > lwAt(lfAdd(nw.week, -7), 0) && x.kind === "event").map((x) => x.name),
    open = [...items.values()].filter((t) => !t.done).map((t) => t.title);
  return lrOccasions({ days: nwDays(), trips: nw.trips, exam: nwType() === "exam", names: [...near, ...open] }).filter(
    (x) => !x.before || x.before > lfToday(),
  );
}
function nwPrepItems(ctx, base) {
  return nwOccasions(ctx)
    .filter((x) => nw.answers.prep.includes(x.id) && !base.some((o) => o.prep === x.id))
    .map((x) => ({
      ...{ key: "prep:" + x.id, q: "prep", name: x.label, minutes: x.minutes, due: x.before ? lfAdd(x.before, -1) : "" },
      ...(["gifts", "groceries"].includes(x.id) && { windows: nwShopDays(x.before) }),
      op: { kind: ["gifts", "groceries"].includes(x.id) ? "shop" : "event", cat: "Privat", prep: x.id },
    }));
}

/* ---------- goals ---------- */
/* nobody cooks before breakfast because the evening is full */
const nwGoalWindows = (ctx, g) =>
  ctx.windows.filter((w) => g.runs.includes(w.d)).map((w) => (g.area === "food" ? { ...w, from: Math.max(w.from, 11) } : w));
/* the sessions that are still missing: all minimums first, by priority, then what goes beyond them */
function nwGoalItems(ctx, base, goals) {
  const out = [];
  for (const g of goals) {
    const drafts = base.filter((o) => o.goalId === g.id && !o.step && nwOpen(o)).length,
      windows = nwGoalWindows(ctx, g);
    for (let i = drafts; i < g.open; i++)
      out.push({
        ...{ key: "goal:" + g.id, q: "goal:" + g.id, name: g.name, minutes: g.minutes, prefs: g.prefs, windows },
        ...{ distinct: g.distinct, days: g.days, extra: g.have + i >= g.min, push: g.have + i < g.min, turn: i, prio: g.prio || 2 },
        op: { kind: "session", goalId: g.id, cat: g.cat || "Privat" },
      });
  }
  return out.sort((a, b) => a.extra - b.extra || a.prio - b.prio || a.turn - b.turn);
}

/* ---------- a whole draft ---------- */
/* a free day at the weekend, or the evening after the fullest day */
function nwRestOps(ctx, base) {
  if (nwAnswered("rest") || nwLevel() === "productive" || base.some((o) => o.kind === "rest") || ctx.keepfree.length) return [];
  if (nw.trips.some((t) => ["away", "free"].includes(t.is)) && nwTripDays().length > 1) return [];
  const list = nwRestTimes(ctx, base);
  return nwRestIdea(ctx, list).map(({ s, e, name }) => nwNewOp({ kind: "rest", name, q: "rest", s, e }, base));
}
function nwDraftAll(ctx) {
  let ops = nw.ops.filter((o) => nwFixedOp(o) || o.q === "say" || (o.kind === "rest" && nwAnswered("rest")));
  const un = {},
    limit = nwLimit(ctx);
  const add = (key, items) => {
    const r = nwPlace(ctx, ops, items, limit);
    ops = [...ops, ...r.ops];
    if (r.un.length) un[key] = r.un;
  };
  ops = [...ops, ...nwRestOps(ctx, ops)];
  add("prep", nwPrepItems(ctx, ops));
  if (nwSpread() !== "manual")
    add(
      "tasks",
      nwTaskList()
        .filter((t) => t.pick === "plan")
        .flatMap((t) => nwTaskItems(t, ops)),
    );
  const meals = nwMealItems(ctx, ops);
  add(
    "meals",
    meals.filter((x) => nwAuto(x.op.kind) === "auto"),
  );
  /* the user's word on this week beats "ask me" */
  const goals = ctx.goals.filter((g) => g.auto === "auto" || (g.auto === "ask" && nw.answers.want[g.id] != null));
  add("goals", nwGoalItems(ctx, ops, goals));
  return { ops: nwSorted(ops), un };
}
/* the same with other answers; the draft itself does not change */
function nwWith(answers, fn) {
  const keep = { answers: nw.answers, ops: nw.ops, trips: nw.trips };
  nw.answers = { ...structuredClone(nw.answers), ...answers };
  try {
    return fn(nwCtx());
  } finally {
    Object.assign(nw, keep);
  }
}
const NW_PLANS = [
  ["relaxed", "Relaxed", "every goal at its minimum, more free time", { level: "relaxed", tier: "min" }],
  ["balanced", "Balanced", "your usual targets", { level: "balanced", tier: "" }],
  ["ambitious", "Ambitious", "goals at their stretch target", { level: "productive", tier: "stretch" }],
];
/* plans that differ in what is planned, not only in a time or two */
function nwAlts() {
  const out = [];
  for (const [id, label, does, answers] of NW_PLANS) {
    const plan = nwWith(answers, (ctx) => {
      const r = nwDraftAll(ctx);
      return { ...r, m: lrMetrics({ ops: r.ops, busy: ctx.busy, windows: ctx.windows }) };
    });
    const count = (ops) =>
      [...new Set(ops.map((o) => o.goalId || o.taskId || o.kind))]
        .map((k) => k + ops.filter((o) => (o.goalId || o.taskId || o.kind) === k).length)
        .sort()
        .join();
    if (!out.some((x) => count(x.ops) === count(plan.ops))) out.push({ id, label, does, answers, ...plan });
  }
  return out;
}
/* what stays possible without an appointment: [{name, n, minutes}] */
function nwFlexible(ctx) {
  const goals = ctx.goals
      .filter((g) => g.flex > 0 && g.auto !== "ignore")
      .map((g) => ({ id: "goal:" + g.id, name: g.name, n: Math.ceil(g.flex), minutes: g.minutes })),
    tasks = nwTaskList()
      .filter((t) => t.pick === "flex")
      .map((t) => ({ id: "task:" + t.id, name: t.name, n: 1, minutes: t.min }));
  return [...goals, ...tasks];
}
