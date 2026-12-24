/* ---- Life, next week: the assistant's questions ----
   nwQuestions(ctx) → [{id, label}]: what was answered, and what is still open. Nothing that is known is asked.
   A question draws its card with NW_CARDS[kind](ctx, id) and is answered through nwAnswer(). While it is shown,
   nwPreview(ctx) → [{s,e,name}] is drawn into the calendar, so that a proposal is seen before it is taken.
   nw.pick = {id, list:[{s,e,name,note,on}]}: the times to choose from while "Other times" is open. */
/* training, then study, then reading and the rest; shopping and cooking come last */
const NW_STAGES = { fitness: 1, study: 2, career: 2, reading: 3, private: 4, travel: 4, food: 5 };
const NW_GIFTS = /gift|geschenk|christmas shopping|weihnachtseinkauf/i;
const NW_FAMILY = /famil|christmas|weihnacht|dinner|lunch|essen|parents|eltern/i;
const NW_SHOP_HOURS = { from: 9, to: 18 };

/* ---------- what there is to ask ---------- */
const nwOwn = (id) => nw.ops.filter((o) => o.q === id);
const nwDrafts = (id) => nwOwn(id).filter(nwOpen);
const nwAnswered = (id) => nw.answers.q[id];
function nwQuestions(ctx) {
  const out = [{ id: "week", label: "Week" }];
  const add = (id, label, open) => (nwAnswered(id) || open) && out.push({ id, label });
  const special = nw.mode === "special";
  if (nw.mode === "travel") add("away", "Away", true);
  if (special) {
    add("family", "Family", nwFamilyTimes(ctx).length > 0);
    add("gifts", "Gifts and errands", !ctx.busy.some((x) => NW_GIFTS.test(x.name)) && lfToday() < nwEve());
  }
  const quiet = nw.ops.some((o) => o.kind === "rest") || ctx.keepfree.length;
  add("rest", special ? "Protected time" : "Rest", !quiet && nwRestTimes(ctx).length > 0);
  add("tasks", "Tasks", nwTasks().length > 0);
  const stage = (g) => NW_STAGES[g.area] || 2;
  for (const g of [...ctx.goals].sort((a, b) => stage(a) - stage(b)))
    add("goal:" + g.id, g.name, g.open > nw.ops.filter((o) => o.goalId === g.id && nwOpen(o)).length);
  add("meals", "Meals", !!nwMeals());
  return out;
}
/* the question to show; when nothing is left it is the review */
function nwStep(ctx) {
  const list = nwQuestions(ctx);
  if (nw.step === "review" || nw.step === "done" || list.some((q) => q.id === nw.step)) return nw.step;
  return list.find((q) => !nwAnswered(q.id))?.id || "review";
}
/* stores the answer in one line and goes on to the next open question */
function nwAnswer(id, text) {
  nw.answers.q = { ...nw.answers.q, [id]: { t: text } };
  nw.resume = "";
  nw.pick = null;
  nw.jump = true;
  nw.step = nwQuestions(nwCtx()).find((q) => !nwAnswered(q.id))?.id || "review";
}
function nwGoTo(id) {
  nw.resume = "";
  nw.step = id;
  nw.pick = null;
  nw.jump = true;
  nwTouch();
  lfDraw();
}
LF_ACT.nwStep = (b) => nwGoTo(b.dataset.q);
/* from the review: the first question that is still open, else the last one */
LF_ACT.nwQs = () => {
  const list = nwQuestions(nwCtx());
  nwGoTo((list.find((q) => !nwAnswered(q.id)) || list.at(-1)).id);
};
/* a question answered again starts from the calendar without its earlier drafts; locked ones stay */
const nwDrop = (id) => {
  nw.ops = nw.ops.filter((o) => o.q !== id || !nwOpen(o) || o.locked);
};
function nwNotPlaced(id, unplaced) {
  const un = { ...nw.answers.un };
  delete un[id];
  if (unplaced?.length) un[id] = unplaced.map(({ name, why, n }) => ({ name, why, n }));
  nw.answers.un = un;
}

/* ---------- building blocks of a card ---------- */
/* one answer: a full-width button with its consequence */
const nwBtn = (lf, label, small = "", data = {}, cls = "") =>
  `<button type="button" class="nwA ${cls}" data-lf="${lf}"${lfData(data)}><b>${esc(label)}</b>${small ? `<small>${esc(small)}</small>` : ""}</button>`;
const nwCard = (title, text, body) =>
  `<section class="nwC" tabindex="-1" aria-labelledby="nwCt"><h3 id="nwCt">${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}${body}</section>`;
const nwAll = (n) => (n === 1 ? "Take it" : n === 2 ? "Take both" : `Take all ${n}`);
/* the times of nw.pick as switches */
function nwChips() {
  const chip = (x, i) =>
    `<button type="button" class="nwCh" data-lf="nwPick" data-i="${i}" aria-pressed="${!!x.on}"><b>${esc(x.label || nwSpanOf(x))}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</button>`;
  return `<div class="nwChs">${nw.pick.list.map(chip).join("")}</div>`;
}
LF_ACT.nwPick = (b) => {
  const x = nw.pick?.list[+b.dataset.i];
  if (!x) return;
  x.on = !x.on;
  lfDraw();
};
LF_ACT.nwNoPick = () => {
  nw.pick = null;
  lfDraw();
};
function nwNewOp(fields) {
  const base = "w_" + (fields.goalId || fields.taskId || fields.batchId || fields.kind) + "_" + fields.s;
  let id = base;
  for (let i = 2; nw.ops.some((o) => o.id === id); i++) id = base + "_" + i;
  return { id, status: "draft", src: "proposal", cat: "Privat", ...fields };
}

/* ---------- 1 the week ---------- */
const nwSpecial = (ctx) => lwSpecial(nw.week, { modes: lfModes(), events: ctx.busy });
/* what the calendar and the tasks say about the week: [label, text] */
function nwFacts(ctx) {
  if (!ctx.cal.ok) return [["Calendar", ctx.cal.text + (ctx.cal.off ? " You can plan a draft without it." : "")]];
  const timed = ctx.busy.filter((x) => x.kind === "event"),
    { days, busyMin, freeMin } = ctx.load;
  const top = [...days].sort((a, b) => b.busyMin - a.busyMin)[0];
  const facts = [
    [
      "Fixed",
      timed.length
        ? `${lfCount(timed.length, "events")}, ${hTxt(busyMin)}, most on ${lfDayText(top.d)}`
        : "no events yet",
    ],
    ["Free", `${hTxt(freeMin)} on ${nwSpanText(nw.week)}, until 22:00 each day`],
  ];
  const planned = ctx.goals.flatMap((g) => g.sessions.map((x) => ({ ...x, name: g.name }))).sort((a, b) => a.s - b.s);
  if (planned.length) facts.push(["Planned", planned.map((x) => `${x.name} ${nwWhen(x)}`).join(", ")]);
  const due = [...items.values()]
    .filter((t) => !t.done && !isPart(t) && t.due && t.due <= nwEnd() && (t.due >= nw.week || t.due < lfToday()))
    .sort((a, b) => a.due.localeCompare(b.due));
  const dueText = (t) => `${t.title} (${t.due < lfToday() ? "overdue" : lfDayText(t.due).slice(0, 3)})`;
  if (due.length)
    facts.push([
      "Due",
      due.slice(0, 3).map(dueText).join(", ") + (due.length > 3 ? ` and ${due.length - 3} more` : ""),
    ]);
  const odd = nwDays()
    .map((d) => [d, lwHolidays(d.slice(0, 4)).get(d)])
    .filter((x) => x[1])
    .map(([d, name]) => `${name} ${lfDayText(d)}`);
  const long = [...new Set(ctx.busy.filter((x) => x.kind !== "event").map((x) => lfModeName(x.name)))].slice(0, 3);
  if (odd.length || long.length) facts.push(["Unusual", [...new Set([...odd, ...long])].join(", ")]);
  return facts;
}
/* the likely type first, with where it comes from */
function nwTypeChoice(ctx) {
  const own = nwLifeMode(),
    special = nwSpecial(ctx);
  if (nw.mode) return { type: nw.mode, why: "chosen" };
  if (own !== "normal") return { type: own, why: "from your special periods" };
  const type = { christmas: "special", travel: "travel", exam: "exam" }[special.kind];
  return type ? { type, why: "suggested", name: special.name } : { type: "normal", why: "" };
}
/* a draft from an earlier visit: said in words, and opened only on a click */
function nwResumeHtml() {
  if (!nw.resume) return "";
  const n = nw.ops.filter((o) => nwOpen(o) && o.kind !== "rest").length;
  const what = n ? `with ${lfCount(n, "new blocks")}` : "with your answers";
  const label = nw.resume === "review" ? "Resume review" : "Resume the questions";
  return `<div class="nwRe"><span>You have a draft for this week, ${what}.</span><button type="button" class="tb pri" data-lf="nwStep" data-q="${esc(nw.resume)}">${label}</button></div>`;
}
function nwWeekCard(ctx) {
  const pick = nwTypeChoice(ctx),
    types = Object.keys(NW_TYPES).filter(
      (k) => k !== "special" || pick.type === k || nwSpecial(ctx).kind === "christmas",
    );
  types.sort((a, b) => (b === pick.type) - (a === pick.type));
  const answers = types.map((k) => {
    const [name, does] = NW_TYPES[k];
    return nwBtn(
      "nwType",
      name,
      does + (k === pick.type && pick.why ? ` · ${pick.why}` : ""),
      { type: k },
      k === pick.type ? "pri" : "",
    );
  });
  const facts = nwFacts(ctx)
    .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
    .join("");
  const keep = ["exam", "holiday", "recovery"].includes(nw.mode) && nwLifeMode() !== nw.mode;
  const foot = keep
    ? `<p class="nwMore">Counts for this week only. <button type="button" class="nwLk" data-lf="nwKeepMode">Save it as a special period</button></p>`
    : "";
  const ask = pick.why === "suggested" ? "Is this a special week?" : "What kind of week is it?";
  const text = pick.name ? `${pick.name}. You decide what it means for your plan.` : "";
  return `${nwResumeHtml()}<dl class="lfAb nwFa">${facts}</dl>${nwCard(ask, text, `<div class="nwAs">${answers.join("")}</div>${foot}`)}`;
}
LF_ACT.nwType = (b) =>
  nwDo(() => {
    const type = b.dataset.type;
    nw.mode = type === nwLifeMode() ? null : type;
    if (type !== "travel" && nw.answers.away) nwAwaySet([], false);
    nwAnswer("week", NW_TYPES[type][0]);
  });
LF_ACT.nwKeepMode = () => lfModeForm({ kind: nw.mode, from: nw.week, to: nwEnd() });

/* ---------- 2 Christmas: family time and errands ---------- */
/* the day before the first holiday of the week */
const nwEve = () => nwDays().find((d) => /-12-24$/.test(d)) || nwDays()[0];
/* a noon and an evening on the three days, as far as they are free and still to come */
function nwFamilyTimes(ctx) {
  const days = nwDays().filter((d) => /-12-2[456]$/.test(d));
  const spans = days.flatMap((d) => [
    [d, 12, 15, "midday"],
    [d, 18, 22, "evening"],
  ]);
  return spans
    .map(([d, from, to, part]) => ({
      ...{ s: lwAt(d, from * 60), e: lwAt(d, to * 60), name: "Family time", label: `${lfDayText(d)} ${part}` },
    }))
    .filter((x) => x.s > ctx.now && !ctx.busy.some((b) => b.blocks && lwCut(x.s, x.e, b.s, b.e)));
}
function nwFamilyCard(ctx) {
  const known = ctx.busy.filter((x) => x.kind === "event" && NW_FAMILY.test(x.name));
  if (nw.pick?.id !== "family" || (ctx.cal.ok && !nw.pick.cal)) {
    const has = nwDrafts("family").map((o) => o.s);
    nw.pick = { id: "family", cal: ctx.cal.ok, list: nwFamilyTimes(ctx).map((x) => ({ ...x, on: has.includes(x.s) })) };
  }
  const n = nw.pick.list.filter((x) => x.on).length;
  const text = known.length
    ? `Already in the calendar: ${known.map((x) => `${x.name} ${nwWhen(x)}`).join(", ")}.`
    : "Nothing that looks like family time is in the calendar yet.";
  const done = n
    ? nwBtn(
        "nwTake",
        `Add ${n === 1 ? "this" : "these " + n}`,
        "as drafts, the times can be changed",
        { q: "family" },
        "pri",
      )
    : nwBtn("nwNone", "That is all", "", { q: "family" }, "pri");
  return nwCard("Is any family time missing?", text, nwChips() + `<div class="nwAs">${done}</div>`);
}
/* one block before Christmas Eve on days when shops are open */
function nwGiftItem() {
  const windows = nwDays()
    .filter((d) => d < nwEve() && lwShopNote(d) !== "closed")
    .map((d) => ({ d, ...NW_SHOP_HOURS }));
  return { q: "gifts", kind: "shop", name: "Gifts and errands", minutes: 90, windows, want: 1 };
}

/* ---------- 3 tasks ---------- */
const nwLastWeek = () => lfDoc(nwDocId(lfWeekKey(lfAdd(nw.week, -7))))?.answers?.tasks || {};
/* overdue or due by the end of the week plus three days, long enough for a block, and without a coming one */
function nwTaskFits(t) {
  if (t.done || isPart(t) || allSplit(t) || !t.due || nw.ops.some((o) => o.taskId === t.id && !nwOpen(o))) return false;
  const late = t.due < lfToday();
  if ((!late && t.due < nw.week) || t.due > lfAdd(nwEnd(), 3)) return false;
  if (+t.effort && +t.effort < 30) return false;
  return !t.plan?.end || parseDT(t.plan.end) < new Date();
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
        rows.push({
          id: "step:" + s.id,
          step: s.id,
          goalId: g.id,
          name: s.t || "Step",
          due: s.due,
          cat: g.cat,
          of: g.name,
        });
  return rows;
}
function nwTasks() {
  const before = nwLastWeek();
  const tasks = [...items.values()].filter(nwTaskFits).map((t) => ({
    ...{ id: t.id, name: t.title, cat: t.cat, est: estOf(t), due: t.due, time: t.time, moved: before[t.id] === "next" },
  }));
  return [...tasks, ...nwDueSteps()]
    .sort((a, b) => !!b.moved - !!a.moved || a.due.localeCompare(b.due))
    .slice(0, 8)
    .map((t) => ({ ...t, minutes: Math.min(180, Math.max(30, t.est || 60)) }));
}
/* what is chosen on the card, before that the last answer, before that "plan" */
const nwTaskPick = (t) => (nw.pick?.id === "tasks" && nw.pick.by[t.id]) || nw.answers.tasks[t.id] || "plan";
/* proposes the chosen tasks; a deadline early in the day needs the block the day before */
function nwTaskPlan(ctx) {
  const keep = nw.ops.filter((o) => o.q !== "tasks" || !nwOpen(o) || o.locked);
  const chosen = nwTasks().filter((t) => nwTaskPick(t) === "plan" && !(t.step && keep.some((o) => o.step === t.step)));
  const due = (t) => (t.time && t.time < "12:00" && t.due > nw.week ? lfAdd(t.due, -1) : t.due);
  const tasks = chosen.map((t) => ({ ...t, due: due(t) }));
  const r = lwPropose({ ...nwAsked(ctx, keep), windows: nwDays().map(nwWorkWindow), tasks });
  const ops = r.ops.map((o) => {
    const t = chosen.find((x) => x.id === o.taskId);
    const { taskId, ...rest } = o;
    return t.step ? { ...rest, kind: "session", goalId: t.goalId, step: t.step, q: "tasks" } : { ...o, q: "tasks" };
  });
  return { ops, unplaced: r.unplaced };
}
function nwWorkWindow(d) {
  const w = dayWindow(lfParse(d));
  return { d, from: w.from, to: w.to };
}
function nwTaskRow(t) {
  const late = t.due < lfToday(),
    pick = nwTaskPick(t);
  const radio = ([v, label]) =>
    `<label><input type="radio" name="nwT_${esc(t.id)}" value="${v}" data-lfc="nwTask" data-id="${esc(t.id)}" data-v="${v}"${v === pick ? " checked" : ""}><span>${label}</span></label>`;
  const length =
    t.est > t.minutes
      ? `first ${effTxt(t.minutes)} of ${effTxt(t.est)}`
      : effTxt(t.minutes) + (t.est || t.step ? "" : " assumed");
  const facts = [
    late ? "overdue since " + lfDayText(t.due) : "due " + lfDayText(t.due),
    length,
    t.of || "",
    t.moved ? "moved from last week" : "",
  ];
  return `<li><span><b>${esc(t.name)}</b><small${late ? ' class="red"' : ""}>${esc(facts.filter(Boolean).join(" · "))}</small></span><span class="lfRd" role="radiogroup" aria-label="${esc(t.name)}">${[
    ["plan", "Plan"],
    ["next", "Next week"],
    ["leave", "Leave"],
  ]
    .map(radio)
    .join("")}</span></li>`;
}
LF_ACT.nwTask = (f) => {
  nw.pick = { id: "tasks", list: [], by: { ...(nw.pick?.id === "tasks" ? nw.pick.by : {}), [f.dataset.id]: f.value } };
  lfDraw();
};
function nwTasksCard(ctx) {
  const list = nwTasks(),
    { ops, unplaced } = nwTaskPlan(ctx),
    n = list.filter((t) => nwTaskPick(t) === "plan").length;
  const label = n ? `Plan ${n === 1 ? "this task" : `these ${n} tasks`}` : "Go on without a task block";
  const small = unplaced.length
    ? `${unplaced.length} without room: ${unplaced[0].why}`
    : ops.length
      ? nwTimes(ops)
      : "";
  const text = "Overdue, or due soon without time in the calendar. A planned block is linked to its task.";
  const body = `<ul class="nwTs">${list.map(nwTaskRow).join("")}</ul><div class="nwAs">${nwBtn("nwTasks", label, small, {}, "pri")}</div>`;
  return nwCard(`${lfCount(list.length, "tasks")} without a block`, text, body);
}
LF_ACT.nwTasks = () => {
  const list = nwTasks(),
    { ops, unplaced } = nwTaskPlan(nwCtx()),
    picks = Object.fromEntries(list.map((t) => [t.id, nwTaskPick(t)]));
  nwDo(() => {
    nwDrop("tasks");
    nw.ops.push(...ops);
    nw.answers.tasks = Object.fromEntries(
      Object.entries({ ...nw.answers.tasks, ...picks }).filter(([, v]) => v !== "plan"),
    );
    nwNotPlaced("tasks", unplaced);
    const count = (v) => Object.values(picks).filter((x) => x === v).length;
    const parts = [
      [ops.length, "planned"],
      [count("next"), "next week"],
      [count("leave"), "left"],
    ];
    nwAnswer(
      "tasks",
      parts
        .filter((x) => x[0])
        .map((x) => x.join(" "))
        .join(", ") || "none planned",
    );
  });
};

/* ---------- 4 meals (only when the meals module is there) ---------- */
function nwMeals() {
  if (typeof lfWeekMeals !== "function") return null;
  try {
    const m = lfWeekMeals(nw.key),
      saved = nw.ops.filter((o) => !nwOpen(o));
    const cook = (m?.cook || []).filter((c) => !saved.some((o) => o.batchId === c.batchId));
    const shop = m?.shop && !saved.some((o) => o.kind === "shop" && o.q === "meals") ? m.shop : null;
    return cook.length || shop ? { cook, shop, open: m.open || 0 } : null;
  } catch (e) {
    console.error(e);
    return null;
  }
}
/* places `items` one after the other: {ops, unplaced} */
function nwPlaceAll(ctx, base, list) {
  const ops = [],
    unplaced = [];
  for (const it of list) {
    const q = { ...nwAsked(ctx, [...base, ...ops]), ...it, taken: ops.map((o) => lfYmd(o.s)), max: 1 };
    const windows = lwRoom({ ...q, windows: it.windows || ctx.windows }, q.ops, it.minutes);
    const after = Math.max(ctx.now, it.afterShop ? ops.find((o) => o.kind === "shop")?.e || 0 : 0);
    const [slot] = lwSlots({ ...q, windows, after });
    if (slot) ops.push(nwNewOp({ ...it.op, name: it.name, s: slot.s, e: slot.e }));
    else unplaced.push({ name: it.name, why: `no free time of ${it.minutes} min`, n: 1 });
  }
  return { ops, unplaced };
}
function nwMealPlan(ctx) {
  const m = nwMeals(),
    base = nw.ops.filter((o) => o.q !== "meals" || !nwOpen(o) || o.locked);
  const shops = nwDays()
    .filter((d) => lwShopNote(d) !== "closed")
    .map((d) => ({ d, ...NW_SHOP_HOURS }));
  /* the day chosen in the meal plan stays, unless it is over */
  const cookOn = (day) => day && lfParse(lfAdd(day, 1)) > ctx.now && ctx.windows.filter((w) => w.d === day);
  const shop = m.shop && {
    ...{ name: "Groceries", minutes: m.shop.minutes || 45, windows: shops, asap: true },
    op: { kind: "shop", q: "meals" },
  };
  const cook = m.cook.map((c) => ({
    ...{ name: c.name, minutes: c.minutes || 45, prefs: { from: 16, to: 20.5 }, spread: true, afterShop: true },
    ...(cookOn(c.day)?.length && { windows: cookOn(c.day) }),
    op: { kind: "cook", q: "meals", batchId: c.batchId },
  }));
  return nwPlaceAll(ctx, base, [shop, ...cook].filter(Boolean));
}
function nwMealsCard(ctx) {
  const m = nwMeals(),
    { ops, unplaced } = nwMealPlan(ctx);
  const what = [
    m.cook.length ? lfCount(m.cook.length, "meals") + " to cook" : "",
    m.shop ? "one trip for " + lfCount(m.shop.n || 0, "items") : "",
  ].filter(Boolean);
  const notes = ops
    .filter((o) => o.kind === "shop" && lwShopNote(o.s) === "check hours")
    .map((o) => `Shops may close early on ${lfDayText(lfYmd(o.s))}, please check.`);
  if (unplaced.length) notes.push(`No room for ${nwList(unplaced.map((u) => u.name))}.`);
  if (m.open) notes.push(`${lfCount(m.open, "meals")} still undecided.`);
  const rows = ops.map((o) => `<li><span><b>${esc(o.name)}</b><small>${esc(nwSpanOf(o))}</small></span></li>`).join("");
  const take = ops.length ? nwBtn("nwMeals", nwAll(ops.length), "as drafts, drag them to other times", {}, "pri") : "";
  const more =
    m.open && lfHasView("meals")
      ? `<button type="button" class="nwA" data-lf="view" data-view="meals"><b>Decide the meals first</b></button>`
      : "";
  const body = `<ul class="nwTs">${rows}</ul><div class="nwAs">${take}${more}${nwBtn("nwNone", "Skip this week", "", { q: "meals" })}</div>`;
  return nwCard("When do you shop and cook?", [nwList(what) + ".", ...notes].join(" "), body);
}
LF_ACT.nwMeals = () => {
  const { ops, unplaced } = nwMealPlan(nwCtx());
  nwDo(() => {
    nwDrop("meals");
    nw.ops.push(...ops);
    nwNotPlaced("meals", unplaced);
    nwAnswer("meals", nwTimes(ops));
  });
};

/* ---------- 5 routines, and errands that are placed the same way ---------- */
function nwItemOf(ctx, id) {
  if (id === "gifts") return { ...nwGiftItem(), want: nwDrafts("gifts").length || 1 };
  const g = ctx.goals.find((x) => "goal:" + x.id === id);
  if (!g) return null;
  const drafts = nw.ops.filter((o) => o.goalId === g.id && nwOpen(o)).length;
  /* nobody cooks before breakfast because the evening is full */
  const windows = ctx.windows
    .filter((w) => g.runs.includes(w.d))
    .map((w) => (g.area === "food" ? { ...w, from: Math.max(w.from, 11) } : w));
  return { ...g, q: id, kind: "session", goalId: g.id, windows, want: g.open, drafts };
}
/* the ops this question would add to what is there already */
function nwItemPlan(ctx, it) {
  if (it.kind === "session") {
    const r = lwPropose({ ...nwAsked(ctx, nw.ops), windows: it.windows, goals: [it], tasks: [] });
    return { ops: r.ops.map((o) => ({ ...o, q: it.q })), unplaced: r.unplaced };
  }
  if (nwDrafts(it.q).length) return { ops: [], unplaced: [] };
  return nwPlaceAll(ctx, nw.ops, [{ ...it, op: { kind: it.kind, q: it.q } }]);
}
const nwItemDrafts = (it) => (it.goalId ? nw.ops.filter((o) => o.goalId === it.goalId && nwOpen(o)) : nwDrafts(it.q));
/* an event that sounds like this routine but is not counted for it */
function nwLookalikes(ctx, it) {
  const known = new Set([...lfSessions().map((x) => x.id), ...nw.ops.map((o) => o.eventId).filter(Boolean)]);
  return ctx.busy.filter(
    (x) => x.kind === "event" && x.id && !known.has(x.id) && lwGoalFor(x.name.toLowerCase(), ctx.goals) === it.goalId,
  );
}
function nwItemText(it, plan) {
  const per = `${effTxt(it.minutes)} each`,
    fit = plan.ops.length ? `${nwTimes(plan.ops)} ${plan.ops.length === 1 ? "fits" : "fit"}.` : "";
  const missing = plan.unplaced[0]
    ? ` No room for ${plan.unplaced[0].n === 1 && plan.ops.length ? "one more" : plan.ops.length ? plan.unplaced[0].n + " more" : "it"}: ${plan.unplaced[0].why}.`
    : "";
  if (!it.goalId) return `One block of ${effTxt(it.minutes)} while the shops are open. ${fit}${missing}`;
  if (!it.open) return "The week has all its sessions.";
  const have = it.have ? `${lfNum(Math.min(it.have, it.target))} of ${it.target} done or planned, ` : "";
  return `${have}${it.open} to place, ${per}. ${fit}${missing}`;
}
function nwItemCard(ctx, id) {
  const it = nwItemOf(ctx, id);
  if (!it)
    return nwCard(
      "This routine is no longer there",
      "",
      `<div class="nwAs">${nwBtn("nwNone", "Go on", "", { q: id }, "pri")}</div>`,
    );
  if (nw.pick?.id === id) return nwPickCard(it);
  const plan = nwItemPlan(ctx, it),
    own = nwItemDrafts(it),
    n = plan.ops.length;
  const slots = plan.ops.length ? nwOpsNote(ctx, plan.ops, it) : "";
  const list = [];
  if (n) list.push(nwBtn("nwTake", own.length ? `Add ${n} more` : nwAll(n), slots, { q: id }, "pri"));
  if (own.length)
    list.push(
      nwBtn("nwKeep", own.length === 1 ? "Keep it" : `Keep these ${own.length}`, "", { q: id }, n ? "" : "pri"),
    );
  for (const x of it.goalId ? nwLookalikes(ctx, it).slice(0, 2) : [])
    list.push(nwBtn("nwCount", `Count “${x.name}”`, `${nwSpanOf(x)}, already in your calendar`, { q: id, ev: x.id }));
  list.push(nwBtn("nwOther", "Other times", "choose from what is free", { q: id }));
  const total = it.open;
  if (it.goalId && total > 1)
    list.push(nwBtn("nwFewer", "Fewer this week", `${total - 1} instead of ${total}`, { q: id }));
  list.push(nwBtn("nwNone", own.length ? "None this week" : "Skip this week", "", { q: id }));
  const text = own.length ? `In the draft: ${nwTimes(own)}. ${n ? nwItemText(it, plan) : ""}` : nwItemText(it, plan);
  return nwCard(it.name, text, `<div class="nwAs">${list.join("")}</div>`);
}
const nwOpsNote = (ctx, ops, it) =>
  ops.every((o) => lwInPrefs(it.prefs, o.s, o.e, lfYmd(o.s)))
    ? it.prefs
      ? "in your preferred time"
      : ""
    : "partly outside your preferred time";
LF_ACT.nwTake = (b) => {
  const id = b.dataset.q,
    ctx = nwCtx();
  if (nw.pick?.id === id) return nwTakePicked(id);
  const it = nwItemOf(ctx, id),
    plan = nwItemPlan(ctx, it);
  nwDo(() => {
    nw.ops.push(...plan.ops);
    nwNotPlaced(id, plan.unplaced);
    nwAnswer(id, nwTimes(nwItemDrafts(it)));
  });
};
LF_ACT.nwKeep = (b) => nwDo(() => nwAnswer(b.dataset.q, nwTimes(nwItemDrafts(nwItemOf(nwCtx(), b.dataset.q)))));
const NW_NONE = { family: "nothing to add", rest: "nothing protected" };
LF_ACT.nwNone = (b) =>
  nwDo(() => {
    const id = b.dataset.q,
      goal = id.startsWith("goal:") && id.slice(5);
    nwDrop(id);
    if (goal) nw.ops = nw.ops.filter((o) => o.goalId !== goal || !nwOpen(o) || o.locked);
    nwNotPlaced(id);
    nwAnswer(id, NW_NONE[id] || "skipped this week");
  });
/* one session less, the card stays to show what that means */
LF_ACT.nwFewer = (b) =>
  nwDo(() => {
    const it = nwItemOf(nwCtx(), b.dataset.q);
    nw.answers.want = { ...nw.answers.want, [it.goalId]: Math.ceil(it.have) + it.open - 1 };
    const spare = nwItemDrafts(it).filter((o) => !o.locked);
    if (it.drafts > it.open - 1 && spare.length) nw.ops = nw.ops.filter((o) => o !== spare.at(-1));
    nw.step = b.dataset.q;
  });
/* an event that was there already becomes a session of the routine; the event itself is not touched */
LF_ACT.nwCount = async (b) => {
  const x = nwBusy().find((e) => e.id === b.dataset.ev),
    g = b.dataset.q.slice(5);
  if (!x) return;
  const r = await lfSessionSet(x.id, { g, s: x.s, e: x.e, cal: calIds?.[x.cat] || "", cat: x.cat });
  lfDid(r, `“${x.name}” counts for ${lfGoal(g)?.name || "the routine"}`);
};

/* ---------- choosing other times ---------- */
LF_ACT.nwOther = (b) => {
  const ctx = nwCtx(),
    id = b.dataset.q,
    it = nwItemOf(ctx, id),
    own = nwItemDrafts(it).filter((o) => !o.locked);
  const rest = nw.ops.filter((o) => !own.includes(o));
  const plan = own.length ? own : nwItemPlan(ctx, it).ops;
  const q = { ...nwAsked(ctx, rest), windows: it.windows, minutes: it.minutes, prefs: it.prefs, spread: true, max: 8 };
  const free = lwSlots({
    ...q,
    after: ctx.now,
    goalId: it.goalId,
    avoid: nw.answers.avoid?.[it.goalId],
    taken: it.days,
  });
  const list = plan.map((o) => ({ s: o.s, e: o.e, on: true }));
  for (const x of free)
    if (list.length < 8 && !list.some((y) => lwCut(x.s, x.e, y.s, y.e))) list.push({ s: x.s, e: x.e });
  for (const x of list) x.note = lwInPrefs(it.prefs, x.s, x.e, lfYmd(x.s)) ? "" : "outside your preferred time";
  nw.pick = { id, list: list.sort((a, c) => a.s - c.s) };
  nw.jump = true;
  lfDraw();
};
function nwPickCard(it) {
  const n = nw.pick.list.filter((x) => x.on).length;
  const text = nw.pick.list.length
    ? `Choose the times that suit you${it.goalId ? ", " + it.want + " would reach the week’s target" : ""}.`
    : "There is no free time of this length in the week.";
  const body = `${nwChips()}<div class="nwAs">${n ? nwBtn("nwTake", `Take ${n === 1 ? "this time" : `these ${n}`}`, "", { q: it.q }, "pri") : ""}${nwBtn("nwNoPick", "Back")}</div>`;
  return nwCard(it.name, text, body);
}
/* the chosen times replace the drafts of the question */
function nwTakePicked(id) {
  const chosen = nw.pick.list.filter((x) => x.on),
    it = nwItemOf(nwCtx(), id) || {};
  const made = { family: { kind: "event" }, rest: { kind: "rest" } }[id];
  nwDo(() => {
    nwDrop(id);
    if (it.goalId) nw.ops = nw.ops.filter((o) => o.goalId !== it.goalId || !nwOpen(o) || o.locked);
    const base = made || {
      kind: it.kind,
      name: it.name,
      cat: it.cat || "Privat",
      ...(it.goalId && { goalId: it.goalId }),
    };
    for (const { s, e, name } of chosen)
      nw.ops.push(nwNewOp({ ...base, ...(made && { name }), q: id, s, e, src: "user" }));
    nwNotPlaced(id);
    nwAnswer(id, id === "rest" ? nwList(chosen.map((x) => x.label)) : nwTimes(chosen));
  });
}

/* ---------- 6 rest ---------- */
/* free evenings and whole free days of the week that are still to come */
function nwRestTimes(ctx) {
  const taken = [...ctx.busy.filter((x) => x.blocks), ...nw.ops.filter((o) => o.q !== "rest")];
  const free = (s, e) => s > ctx.now && !taken.some((x) => lwCut(s, e, x.s, x.e));
  return nwDays().flatMap((d) => {
    const we = [0, 6].includes(lfParse(d).getDay()),
      day = [lwAt(d, 540), lwAt(d, 1320)],
      evening = [lwAt(d, 1080), lwAt(d, 1320)];
    if (we && free(...day)) return [{ s: day[0], e: day[1], name: "Free day", label: `${lfDayText(d)} all day` }];
    return free(...evening)
      ? [{ s: evening[0], e: evening[1], name: "Free evening", label: `${lfDayText(d)} evening` }]
      : [];
  });
}
/* a free day at the weekend and the evening after the fullest day */
function nwRestIdea(ctx, list) {
  const load = (x) => ctx.load.days.find((y) => y.d === lfYmd(x.s)),
    weight = (x) => load(x).busyMin + load(x).opMin;
  const day = list.filter((x) => x.name === "Free day").at(-1),
    evening = list.filter((x) => x.name !== "Free day").sort((a, b) => weight(b) - weight(a));
  return [day, ...evening.slice(0, nwType() === "normal" || nwType() === "exam" ? 1 : 2)].filter(Boolean);
}
function nwRestCard(ctx) {
  /* chosen again once the calendar is known: before that every evening looks free */
  if (nw.pick?.id !== "rest" || (ctx.cal.ok && !nw.pick.cal)) {
    const list = nwRestTimes(ctx),
      has = nwDrafts("rest").map((o) => o.s),
      idea = nwAnswered("rest") ? [] : nwRestIdea(ctx, list);
    nw.pick = {
      id: "rest",
      cal: ctx.cal.ok,
      list: list.map((x) => ({ ...x, on: has.includes(x.s) || idea.includes(x) })),
    };
  }
  const n = nw.pick.list.filter((x) => x.on).length;
  const cal = `<label class="nwCk"><input type="checkbox" data-lfc="nwRestCal"${nw.answers.restCal ? " checked" : ""}>Also put it in the calendar</label>`;
  const take = n ? nwBtn("nwTake", `Protect ${n === 1 ? "this time" : `these ${n}`}`, "", { q: "rest" }, "pri") : "";
  const text = "Nothing else is proposed there. It stays in this plan only, unless you tick the box.";
  const none = nwBtn(
    "nwNone",
    n ? "No, leave the week open" : "Leave the week open",
    "",
    { q: "rest" },
    n ? "" : "pri",
  );
  return nwCard("Which time do you want to protect?", text, `${nwChips()}${cal}<div class="nwAs">${take}${none}</div>`);
}
LF_ACT.nwRestCal = (f) =>
  nwDo(() => {
    nw.answers.restCal = f.checked;
  });

/* ---------- the assistant's panel ---------- */
const NW_CARDS = {
  week: nwWeekCard,
  away: nwAwayCard,
  family: nwFamilyCard,
  gifts: nwItemCard,
  tasks: nwTasksCard,
  meals: nwMealsCard,
  goal: nwItemCard,
  rest: nwRestCard,
};
function nwCardHtml(ctx, step) {
  if (step === "review") return nwReviewHtml(ctx);
  if (step === "done") return nwDoneHtml(ctx);
  /* answered questions whose reason went away in the meantime */
  if ((step === "tasks" && !nwTasks().length) || (step === "meals" && !nwMeals()))
    return nwCard(
      "Nothing is open here any more",
      "",
      `<div class="nwAs">${nwBtn("nwOn", "Go on", "", {}, "pri")}</div>`,
    );
  return NW_CARDS[step.split(":")[0]](ctx, step);
}
LF_ACT.nwOn = () => nwGoTo(nwQuestions(nwCtx()).find((q) => !nwAnswered(q.id))?.id || "review");
/* the answered questions, one line each */
function nwRows(ctx, step) {
  return nwQuestions(ctx)
    .filter((q) => nwAnswered(q.id) && q.id !== step)
    .map((q) => {
      const drafts = q.id.startsWith("goal:")
        ? nw.ops.filter((o) => "goal:" + o.goalId === q.id && !o.step)
        : nwOwn(q.id);
      const now =
        ["tasks", "week"].includes(q.id) || !drafts.length
          ? nwAnswered(q.id).t
          : q.id === "rest"
            ? nwList(drafts.map((o) => `${nwWhen(o)}–${nwClock(o.e)}`))
            : nwTimes(drafts);
      return `<button type="button" class="nwR" data-lf="nwStep" data-q="${esc(q.id)}" title="Change this answer"><span>${esc(q.label)}</span><b>${esc(now)}</b></button>`;
    })
    .join("");
}
/* what the shown question would add */
function nwPreview(ctx, step) {
  const picked = nw.pick?.id === step ? nw.pick.list.filter((x) => x.on) : null;
  if (step === "tasks" && nwTasks().length) return nwTaskPlan(ctx).ops;
  if (step === "meals" && nwMeals()) return nwMealPlan(ctx).ops;
  if (picked) return picked.filter((x) => x.s).map((x) => ({ ...x, name: x.name || nwItemOf(ctx, step)?.name || "" }));
  const it = step === "gifts" || step.startsWith("goal:") ? nwItemOf(ctx, step) : null;
  return it ? nwItemPlan(ctx, it).ops : [];
}
