/* ---- Today, the right column: Morrow Table, Morrow Train and Morrow Ledger ---- */

/* ---------- food: what is eaten today, and whether everything for it is there ---------- */
/* the hour from which a meal is no longer the next one, as in Morrow Table */
const HM_OVER = { breakfast: 10.5, lunch: 14.5, snack: 18, dinner: 22 };
/* the dishes of a day that still have to be cooked, for the ingredients they need: Map id → batch */
function hmCook(d) {
  const out = new Map();
  for (const w of lmvWeeks()) for (const [id, b] of Object.entries(w.batches || {})) if (b && !b.done && b.d === d) out.set(id, { ...b, week: w });
  return out;
}
/* what is missing for a day, after what the days before it take from the pantry */
function hmMissing(d, before = []) {
  const recipes = lmvRecipes(),
    own = [...hmCook(d).values()],
    pantry = before.length ? lmReserve(lmvPantry(), before.map((b) => ({ batches: Object.fromEntries([...hmCook(b)]) })), recipes) : lmvPantry();
  const known = own.filter((b) => recipes.some((r) => r.id === b.recipe && r.ing?.length));
  if (!known.length) return { cook: own.length, known: 0, buy: [], check: [] };
  const { week } = known[0],
    items_ = lmShopping({ batches: Object.fromEntries(known.map((b, i) => [i, b])), extra: [], have: week.have, bought: week.bought }, recipes, pantry, lfToday()).flatMap((g) => g.items);
  return { cook: own.length, known: known.length, buy: items_.filter((i) => i.buy.length && !i.bought), check: items_.filter((i) => !i.buy.length && i.uncertain) };
}
const hmBuyText = (i) => {
  const a = i.buy.find((x) => x.q !== null);
  return `${esc(i.n)}${a ? ` <small>${esc(wfAmount(a))}</small>` : ""}`;
};
/* the meals of today: [{meal, name, state: "ok" eaten | "over" its time is past | "", slot, batch, t}]. A snack stands
   there only when one is planned (slot "<day>.snack") */
function hmMeals(now) {
  const d = lfToday(),
    { slots } = lmvWeek(lmvWeekId(d)),
    batches = lmvBatches(),
    recipes = lmvRecipes(),
    h = now.getHours() + now.getMinutes() / 60;
  const out = [...LM_MEALS, "snack"].flatMap((meal) => {
    const key = `${d}.${meal}`,
      slot = slots[key];
    if (!slot && meal === "snack") return [];
    const over = h >= (HM_OVER[meal] ?? 22),
      label = LMV_MEAL_NAMES[meal] || "Snack";
    if (!slot) return [{ meal, label, state: over ? "over" : "", none: true }];
    const batch = batches.get(slot.batch),
      text = lmvSlotText(key, slot, batches);
    return [{ meal, label, name: text.name, kind: text.kind, slot, batch, state: slot.ok ? "ok" : over ? "over" : "", t: slot.t || "", min: batch && !batch.done ? lmvMinutes(recipes.find((r) => r.id === batch.recipe)) : null }];
  });
  return { all: out, next: out.find((x) => !x.none && !x.state && x.meal !== "snack") || out.find((x) => !x.none && !x.state) || null };
}
/* pictures of recipes lie in this browser (Morrow Table keeps them); read once */
let hmPics = null;
function hmPic(recipe) {
  if (!hmPics) {
    hmPics = new Map();
    wtPicWork("readonly", (s) => s.getAll()).then(
      (list) => {
        for (const r of list || []) if (/^data:image\/(jpeg|png|webp);base64,/.test(r.data || "")) hmPics.set(r.id, r.data);
        if (hmPics.size && tab === "today") wsDraw();
      },
      (e) => console.warn("pictures", e),
    );
  }
  const src = hmPics.get(lmvTid(recipe));
  return src ? `<img src="${esc(src)}" alt="" decoding="async">` : hmI("bowl", 30);
}
function hmNextMeal(x, missing) {
  const facts = [x.min && `${x.min} min to cook`, x.batch && !x.batch.done && x.batch.portions > 1 && `${x.batch.portions} portions`, x.batch?.done && "already cooked", !x.batch && x.kind].filter(Boolean),
    buy = missing?.buy || [];
  const ready = buy.length
    ? `<button type="button" class="hmMiss" data-lf="hmBuy">${hmI("cart", 14)}<span><b>${buy.length} missing:</b> ${esc(hmAnd(buy.map((i) => i.n)))}</span></button>`
    : missing?.known
      ? `<p class="hmOk">${hmI("check", 14)}Everything is at home</p>`
      : `<p class="hmFacts"></p>`;
  const name = x.batch ? `<button type="button" class="nm" data-lf="hmRecipe" data-id="${esc(x.batch.recipe)}" title="Open the recipe">${esc(x.name)}</button>` : `<span class="nm">${esc(x.name)}</span>`;
  return `<div class="hmNext"><span class="hmPicB">${x.batch ? hmPic(x.batch.recipe) : hmI("bowl", 30)}</span><div><p class="hmFacts"><b>${esc(x.label)}${x.t ? `, ${esc(x.t)}` : ""}</b>${facts.length ? ` · ${esc(facts.join(" · "))}` : ""}</p>${name}${ready}</div></div>`;
}
/* what is missing for today, with the way to the whole list */
LF_ACT.hmBuy = (b) => {
  const { buy } = hmMissing(lfToday());
  lfPop(
    b,
    `<h4>Missing for today</h4><ul class="lfPl">${buy.map((i) => `<li><span>${hmBuyText(i)}</span></li>`).join("")}</ul><div class="lfPopA"><button type="button" class="tb" data-lf="wtTab" data-page="shopping">Open the shopping list</button></div>`,
    "Missing for today",
  );
};
LF_ACT.hmRecipe = (b) => lmvOpenRecipe(b.dataset.id);
/* what has to be thought of for tomorrow: portions to thaw, a cooking session, things to buy */
function hmTomorrow() {
  const d = lfAdd(lfToday(), 1),
    { slots } = lmvWeek(lmvWeekId(d)),
    batches = lmvBatches(),
    thaw = [...new Set(LM_MEALS.map((m) => batches.get(slots[`${d}.${m}`]?.batch)).filter((b) => b?.frozen && b.done).map((b) => b.name))],
    { buy } = hmMissing(d, [lfToday()]),
    prep = wtNextPrep();
  return [
    thaw.length && `Thaw ${esc(thaw.join(", "))}`,
    buy.length && `${lfCount(buy.length, "things")} to buy: ${buy.slice(0, 3).map((i) => esc(i.n)).join(", ")}${buy.length > 3 ? " …" : ""}`,
    prep?.d === d && `Cook ahead ${prep.from}`,
  ].filter(Boolean);
}
wsAddCard({
  ...{ id: "food", label: "Morrow Table", order: 70 },
  render(now) {
    const food = wtFood(),
      plan = lfHasView("meals"),
      { all, next } = plan ? hmMeals(now) : { all: [], next: null },
      missing = plan ? hmMissing(lfToday()) : null,
      s = food && wfStock(food, lfToday()),
      list = food ? food.shop.filter((x) => !x.checked).length : 0;
    const rows = all.filter((x) => x !== next && !(x.none && x.state === "over")),
      open = rows.filter((x) => x.none);
    const row = (x) => `<li class="${x.state ? "past" : ""}"><span class="rail">${x.state === "ok" ? hmI("check", 13) : ""}</span><span class="tm">${x.label}</span>${x.batch ? `<button type="button" class="nm" data-lf="hmRecipe" data-id="${esc(x.batch.recipe)}" title="${esc(x.name)}">${esc(x.name)}</button>` : `<span class="nm" title="${esc(x.name)}">${esc(x.name)}</span>`}<small>${x.state === "ok" ? "" : esc(x.t)}</small></li>`;
    const meals = rows.filter((x) => !x.none).map(row).join(""),
      toPlan = plan && open.length ? `<div class="hmOpenM"><span>${esc(hmAnd(open.map((x) => x.label)))} not planned</span><button type="button" class="hmGo" data-lf="wsGo" data-to="meals">Plan meals</button></div>` : "";
    const soon = s ? [...s.blocked.map((x) => [x, "do not use"]), ...[...s.check, ...s.soon].map((x) => [x, x.date.d < lfToday() ? "check it" : lfInDays(x.date.d)])] : [],
      lines = [];
    if (soon.length) lines.push(["Use soon", soon.slice(0, 2).map(([x, t]) => `${esc(x.name)} <small>${t}</small>`).join(", ") + (soon.length > 2 ? ` +${soon.length - 2}` : ""), "pantry/dates", "soon"]);
    const after = plan ? hmTomorrow() : [];
    if (after.length) lines.push(["Tomorrow", after.join(" · "), "today", ""]);
    if (s?.portions.length) lines.push(["Ready", s.portions.slice(0, 3).map((x) => esc(x.name)).join(", "), "pantry", ""]);
    if (missing?.check.length) lines.push(["Check", missing.check.map((i) => esc(i.n)).join(", "), "pantry", ""]);
    if (list) lines.push(["To buy", food.shop.filter((x) => !x.checked).slice(0, 8).map((x) => esc(x.name)).join(", "), "shopping", ""]);
    if (!food) lines.push(["At home", "Nothing in Morrow Table yet", "pantry", ""]);
    const none = next || meals || toPlan || lines.length ? "" : `<p class="hmQuiet">No more meals planned for today. <button type="button" class="hmGo" data-lf="wsGo" data-to="meals">Plan meals</button></p>`;
    return hmCard("wsFood", {
      ...{ title: "Table", product: "table", act: { lf: "wsGo", to: "food" }, cls: "pTable hmFood" },
      right: list ? `<button type="button" class="hmGo" data-lf="wtTab" data-page="shopping" title="The whole shopping list">${hmI("cart", 15)}${list}<span class="vh"> on the shopping list</span></button>` : "",
      body: `${none}${next ? hmNextMeal(next, missing) : ""}${meals ? `<ul class="hmL hmMeals">${meals}</ul>` : ""}${toPlan}${lines.length ? `<ul class="hmLines">${lines.map(([k, v, page, cls], i) => `<li class="${cls}" data-h="${330 + i}"><button type="button" data-lf="wtTab" data-page="${page}"><b>${k}</b><span>${v}</span></button></li>`).join("")}</ul>` : ""}`,
      foot: hwFootHtml(),
    });
  },
});

/* ---------- training ---------- */
/* a walk is an activity of Morrow Goals, no workout */
const HM_WALK = /\b(walk|walks|walking|hikes?|hiking|steps|stroll|spazier\w*|wander\w*|schritte)\b/i;
/* sessions of the fitness goals; a planned one is never shown as done */
function wsTraining() {
  const goals = new Map(
      lfGoals()
        .filter((g) => g.area === "fitness" && !HM_WALK.test(g.name || ""))
        .map((g) => [g.id, g]),
    ),
    mine = lfSessions().filter((x) => goals.has(x.g)),
    now = Date.now();
  return {
    goals,
    ahead: mine.filter((x) => x.state === "planned" && x.e > now).sort((a, b) => a.s - b.s),
    ask: mine.filter((x) => x.state === "planned" && x.e <= now),
  };
}
/* the sessions of the running week, also training that was logged without one, and what still has no time */
function hmTraining() {
  const { goals } = wsTraining(),
    week = lfWeekStart(lfToday()),
    end = lfAdd(week, 6),
    here = (d) => d >= week && d <= end,
    rows = [];
  let open = 0;
  for (const goal of goals.values()) {
    const t = lfRhythm(goal) && !(goal.from > end) ? lfWeekTarget(goal, week, lfModes()) : null,
      mine = lfSessions().filter((x) => x.g === goal.id && here(lfYmd(x.s))),
      days_ = new Set(mine.map((x) => lfYmd(x.s)));
    for (const x of mine) rows.push({ goal, d: lfYmd(x.s), s: x.s, id: x.id, state: x.state === "planned" && x.e <= Date.now() ? "ask" : x.state });
    const extra = lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => here(e.d) && e.v > 0 && !days_.has(e.d));
    for (const e of extra) rows.push({ goal, d: e.d, s: +lfParse(e.d), state: "done" });
    if (t && !t.paused && lfNowGoal(goal).unit !== "h") open += Math.max(0, t.target - rows.filter((r) => r.goal === goal && r.state !== "missed").length);
  }
  return { rows: rows.sort((a, b) => a.s - b.s), open: Math.ceil(open), next: wsTraining().ahead.filter((x) => lfYmd(x.s) > end).slice(0, 3).map((x) => ({ goal: lfGoal(x.g), d: lfYmd(x.s), s: x.s, id: x.id, state: "planned" })) };
}
/* the workout as it is called in the calendar ("Push"), else the goal */
const hmWorkout = (r) => {
  const ev = r.id && allEvents(false).find((x) => x.ev.id === r.id);
  return ev ? hmName(ev) : r.goal.name;
};
wsAddCard({
  ...{ id: "training", label: "Morrow Train", order: 80 },
  need: () => wsTraining().goals.size > 0,
  render() {
    const { rows, open, next } = hmTraining(),
      done = rows.filter((r) => r.state === "done").length,
      list = rows.length ? rows : next;
    const row = (r, i) => {
      const name = esc(hmWorkout(r)),
        d = lfParse(r.d);
      const state = {
        done: `<span class="st ok" title="Completed">${hmI("check", 16)}</span>`,
        missed: '<span class="st">missed</span>',
        planned: `<span class="st at">${lfTime(r.s)}</span>`,
        ask: `<button type="button" class="hmGo" data-lf="dayAsk" data-ev="${esc(r.id)}">Done?</button>`,
      }[r.state];
      /* the ones to come stay longest */
      return `<li class="${r.state === "done" || r.state === "missed" ? "past" : r.d === lfToday() ? "next" : ""}" data-h="${(r.state === "done" ? 90 : 80) + i}"><span class="hmDn">${LF_WEEKDAYS[d.getDay()]}<b>${d.getDate()}</b></span><button type="button" class="nm" data-lf="openGoal" data-id="${esc(r.goal.id)}">${name}</button>${state}</li>`;
    };
    return hmCard("wsTrain", {
      ...{ title: "Train", product: "train", act: { lf: "wsGo", to: "train" }, cls: "pTrain hmTrain" },
      sub: rows.length ? `${done} of ${rows.length + open} completed` : list.length ? "next week" : "",
      right: open ? `<button type="button" class="hmGo" data-lf="wtPlanWeek" title="Find a time for them">${open} to plan</button>` : "",
      body: list.length ? `<ul class="hmL">${list.map(row).join("")}</ul>` : `<p class="hmQuiet">No workout planned. <button type="button" class="hmGo" data-lf="wtPlanWeek">Plan one</button></p>`,
    });
  },
});

/* ---------- money: the month in one line chart ----------
   A prototype of Morrow Ledger: the monthly budget is the largest goal of the kind "limit" for a month, its entries are
   what was spent. While amounts are hidden nothing is drawn, because the line alone would tell how the month goes. */
const hmBudget = () =>
  lfGoals()
    .filter((g) => g.area === "finance" && g.kind === "limit" && g.period !== "week" && g.from <= lfToday() && !(g.to && g.to < lfToday()))
    .sort((a, b) => lfN(lfNowGoal(b).target) - lfN(lfNowGoal(a).target))[0] || null;
function hmMonth(goal) {
  const { start, end } = lfPeriod(lfNowGoal(goal), lfToday()),
    len = lfDiff(start, end) + 1,
    at = lfDiff(start, lfToday()) + 1,
    target = lfN(lfNowGoal(goal).target),
    list = lfEntries(goal).filter((e) => e.d >= start && e.d <= lfToday());
  let sum = 0;
  const line = Array.from({ length: at }, (_, i) => {
    const own = list.filter((e) => e.d === lfAdd(start, i));
    sum = lfRound(sum + lfSum(own.map((e) => e.v)), 2);
    return { day: i + 1, sum, own };
  });
  return { start, len, at, target, line, sum, pace: (target * at) / len };
}
const hmEur = (n) => lfQty({ unit: "€" }, n);
function hmChart({ start, len, at, target, line, sum }) {
  const top = Math.max(target, sum) * 1.06 || 1,
    x = (d) => lfRound((d / len) * 100, 2),
    y = (v) => lfRound(100 - (v / top) * 100, 2),
    path = "M0 100" + line.map((p) => `L${x(p.day)} ${y(p.sum)}`).join("");
  const hits = line
    .map((p) => `<i style="left:${x(p.day - 1)}%;width:${x(1)}%" data-tip="${esc(`${lfDayText(lfAdd(start, p.day - 1))} ${hmEur(p.sum)} so far${p.own.length ? ` · ${p.own.map((e) => `${e.note || "Spending"} ${hmEur(e.v)}`).join(", ")}` : ""}`)}"></i>`)
    .join("");
  const days_ = [1, 8, 15, 22, len].filter((d) => Math.abs(d - at) > 2).map((d) => `<span style="left:${x(d - 0.5)}%">${d}</span>`).join("");
  return `<div class="hmCh" role="img" aria-label="${esc(`Spent ${hmEur(sum)} of ${hmEur(target)} by day ${at} of ${len}`)}"><div class="pl"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="gr" d="M0 ${y(target)}H100M0 ${y(target / 2)}H100"/><path class="ar" d="${path}L${x(at)} 100Z"/><path class="pc" d="M0 100L100 ${y(target)}"/><path class="ln" d="${path}"/></svg><em style="top:${y(target)}%">${hmEur(target)}</em><em style="top:${y(target / 2)}%">${hmEur(target / 2)}</em><b style="left:${x(at)}%;top:${y(sum)}%"></b>${hits}</div><div class="ax">${days_}<span class="on" style="left:${x(at - 0.5)}%">${at}</span></div></div>`;
}
wsAddCard({
  ...{ id: "money", label: "Morrow Ledger", order: 90 },
  render() {
    const shown = !!wsSet().money,
      all = lfGoals().filter((g) => g.area === "finance"),
      goal = hmBudget(),
      m = goal && hmMonth(goal),
      hide = (text) => (shown ? esc(text) : '<span class="wlDots" role="img" aria-label="hidden">••••</span>');
    const others = all.filter((g) => g.id !== goal?.id);
    const row = (g, i) => {
      const s = lfStatsOf(g.id),
        share = s.target ? Math.min(1, s.value / s.target) : 0;
      return `<li data-h="${(goal ? 480 : 90) + i}"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(g.id)}">${esc(g.name)}</button><span class="br"><i style="width:${shown ? lfPct(share) : 0}%"></i></span><span class="fig">${shown ? `<b>${hmEur(s.value)}</b> of ${hmEur(s.target)}` : hide("")}</span></li>`;
    };
    const gap = m ? Math.round(m.pace - m.sum) : 0,
      over = m && m.sum > m.target;
    const month = m
      ? `<div class="hmFig"><span><b>${hide(hmEur(m.sum))}</b>spent</span><span><b>${hide(hmEur(Math.abs(m.target - m.sum)))}</b>${over ? "over" : "left"}</span></div>${shown ? hmChart(m) : `<div class="hmCh off"><p>${hmI("eye", 18)}Amounts are hidden</p></div>`}<p class="hmPace${shown && gap < 0 ? " bad" : ""}"><span>${shown ? (gap ? `<b>${hmEur(Math.abs(gap))}</b> ${gap > 0 ? "below" : "above"} the planned pace` : "exactly at the planned pace") : "&nbsp;"}</span><span><i></i>planned</span></p>`
      : `<div class="hmNoB"><p>Set a monthly budget to see how your spending compares with it.</p><button type="button" class="tb" data-lf="wlNew" data-kind="limit">Set a budget</button></div>`;
    return hmCard("wsMon", {
      ...{ title: "Ledger", product: "ledger", act: { lf: "wsGo", to: "ledger" }, cls: "pLedger hmMon" },
      sub: m ? new Date().toLocaleDateString("en-GB", { month: "long" }) : "",
      right: `<button type="button" class="hmGo hmEye${shown ? "" : " off"}" data-lf="wsPeek" aria-pressed="${shown}" title="${shown ? "Hide amounts" : "Show amounts"}" aria-label="${shown ? "Hide amounts" : "Show amounts"}">${hmI("eye", 17)}</button>`,
      body: `${month}${others.length ? `<ul class="hmL hmPots">${others.map(row).join("")}</ul>` : ""}`,
    });
  },
});
LF_ACT.wsPeek = () => wsChange({ money: !wsSet().money });
