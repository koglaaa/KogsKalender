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
/* what is missing for a day; got: something for it was bought */
function hmMissing(d) {
  const recipes = lmvRecipes(),
    own = [...hmCook(d).values()],
    pantry = lmvPantry();
  const known = own.filter((b) => recipes.some((r) => r.id === b.recipe && r.ing?.length));
  if (!known.length) return { cook: own.length, known: 0, buy: [], check: [], got: false };
  const { week } = known[0],
    items_ = lmShopping({ batches: Object.fromEntries(known.map((b, i) => [i, b])), extra: [], have: week.have, bought: week.bought }, recipes, pantry, lfToday()).flatMap((g) => g.items);
  return { cook: own.length, known: known.length, buy: items_.filter((i) => i.buy.length && !i.bought), check: items_.filter((i) => !i.buy.length && i.uncertain), got: items_.some((i) => i.bought) };
}
const hmBuyText = (i) => {
  const a = i.buy.find((x) => x.q !== null);
  return `${esc(i.n)}${a ? ` <small>${esc(wfAmount(a))}</small>` : ""}`;
};
/* the meals of today: [{meal, name, state: "ok" eaten | "over" its time is past | "", slot, batch, t}]. A snack stands
   there only when one is planned (slot "<day>.snack"). In the order of the day; at: the hour a meal counts from */
const HM_AT = { breakfast: 8, lunch: 12.5, snack: 16, dinner: 19 };
function hmMeals(now) {
  const d = lfToday(),
    { slots } = lmvWeek(lmvWeekId(d)),
    batches = lmvBatches(),
    recipes = lmvRecipes(),
    h = now.getHours() + now.getMinutes() / 60;
  const out = [...LM_MEALS, "snack"].flatMap((meal) => {
    const key = `${d}.${meal}`,
      slot = slots[key],
      [hh, mm] = (slot?.t || "").split(":").map(Number),
      at = slot?.t ? hh + (mm || 0) / 60 : HM_AT[meal];
    if (!slot && meal === "snack") return [];
    const over = h >= Math.max(HM_OVER[meal] ?? 22, slot?.t ? at + 1 : 0),
      label = LMV_MEAL_NAMES[meal] || "Snack";
    if (!slot) return [{ meal, label, at, state: over ? "over" : "", none: true }];
    const batch = batches.get(slot.batch),
      text = lmvSlotText(key, slot, batches);
    return [{ meal, label, at, name: text.name, kind: text.kind, slot, batch, state: slot.ok ? "ok" : over ? "over" : "", t: slot.t || "", min: batch && !batch.done ? lmvMinutes(recipes.find((r) => r.id === batch.recipe)) : null }];
  });
  out.sort((a, b) => a.at - b.at);
  return { all: out, next: out.find((x) => !x.none && !x.state) || null };
}
/* pictures of recipes lie in this browser (Morrow Table keeps them); read once */
let hmPics = null;
function hmPic(recipe) {
  if (!hmPics) {
    hmPics = new Map();
    if (!pvOn)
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
/* "Greek yoghurt, blueberries and granola" → "Greek yoghurt" in a row; the whole name is in the title */
const hmDish = (name) => (name.length > 24 ? name.split(",")[0] : name);
function hmNextMeal(x) {
  const facts = [x.t && x.label, x.min && `${x.min} min to cook`, x.batch?.done && "already cooked", !x.batch && x.kind].filter(Boolean),
    name = x.batch ? `<button type="button" class="nm" data-lf="hmRecipe" data-id="${esc(x.batch.recipe)}" title="${esc(x.name)}: open the recipe">${esc(x.name)}</button>` : `<span class="nm" title="${esc(x.name)}">${esc(x.name)}</span>`;
  return `<div class="hmNext"><span class="hmPicB">${x.batch ? hmPic(x.batch.recipe) : hmI("bowl", 30)}</span><div><p class="hmFacts"><b>Up next · ${esc(x.t || x.label)}</b></p>${name}<p class="hmFacts">${esc(facts.join(" · "))}</p></div></div>`;
}
/* the meal of today that the missing things belong to; "" when there are several */
function hmMissFor() {
  const d = lfToday(),
    { slots } = lmvWeek(lmvWeekId(d)),
    cook = hmCook(d),
    meals = [...LM_MEALS, "snack"].filter((m) => cook.has(slots[`${d}.${m}`]?.batch));
  return meals.length === 1 ? meals[0] : "";
}
/* one line: is everything there for what is cooked today? No groceries by name, they stand in Morrow Table */
function hmShopState(all, { buy, check, known, cook, got }) {
  const left = all.filter((x) => x.state !== "ok" && !(x.none && x.state));
  if (left.length && left.every((x) => x.none)) return { text: "Plan today’s meals", lf: "wsGo", to: "meals" };
  if (buy.length) return { text: `${lfCount(buy.length, "items")} missing`, cls: "warn", lf: "hmBuy" };
  if (cook > known) return { text: "Some ingredients unknown", lf: "wtTab", page: "shopping" };
  if (check.length) return { text: `${lfCount(check.length, "amounts")} to check`, lf: "wtTab", page: "pantry" };
  return { text: got ? "Shopping done" : "Everything ready", cls: "ok", lf: "wtTab", page: "shopping" };
}
function hmPantryState(s) {
  const open = { lf: "wtTab", page: "pantry/dates" };
  if (!s) return { text: "Nothing stored yet", lf: "wtTab", page: "pantry" };
  const late = [...s.blocked, ...s.check].length;
  if (!late && !s.soon.length) return { ...open, text: "All good", cls: "ok" };
  return { ...open, cls: "warn", text: [late && `${late} expired`, s.soon.length && `${s.soon.length} expiring soon`].filter(Boolean).join(" · ") };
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
/* cooked portions for tomorrow that are still frozen */
function hmThaw() {
  const d = lfAdd(lfToday(), 1),
    { slots } = lmvWeek(lmvWeekId(d)),
    batches = lmvBatches();
  return [...new Set(LM_MEALS.map((m) => batches.get(slots[`${d}.${m}`]?.batch)).filter((b) => b?.frozen && b.done).map((b) => b.name))];
}
wsAddCard({
  ...{ id: "food", label: "Morrow Table", order: 70 },
  render(now) {
    const food = wtFood(),
      plan = lfHasView("meals"),
      { all, next } = plan ? hmMeals(now) : { all: [], next: null };
    const name = (x) =>
      x.none
        ? `<span class="nm none">Not planned</span>`
        : x.batch
          ? `<button type="button" class="nm" data-lf="hmRecipe" data-id="${esc(x.batch.recipe)}" title="${esc(x.name)}: open the recipe">${esc(hmDish(x.name))}</button>`
          : `<span class="nm" title="${esc(x.name)}">${esc(hmDish(x.name))}</span>`;
    const end = (x) => (x.none ? `<button type="button" class="hmGo" data-lf="wsGo" data-to="meals" aria-label="Plan ${esc(x.label)}">Plan</button>` : x.state === "ok" ? `<small class="ok">Eaten</small>` : `<small>${esc(x.t)}</small>`);
    /* with little room, what was eaten makes way for what is missing */
    const row = (x, i) => `<li class="${x.state ? "past" : ""}"${x.state === "ok" ? ` data-h="${345 - i}"` : ""}><span class="tm">${x.label}</span>${name(x)}${end(x)}</li>`,
      meals = all.filter((x) => x !== next && !(x.none && x.state)).map(row).join("");
    const line = (label, { text, cls = "", ...act }, i) => {
      const { lf, ...data } = act;
      return `<li class="${cls}" data-h="${330 + i}"><button type="button" data-lf="${lf}"${lfData(data)}><b>${label}</b><span>${cls ? hmI(cls === "ok" ? "check" : "warn", 14) : ""}${esc(text)}</span><i aria-hidden="true">›</i></button></li>`;
    };
    const lines = [plan && ["Shopping", hmShopState(all, hmMissing(lfToday()))], ["Pantry", hmPantryState(food && wfStock(food, lfToday()))]].filter(Boolean);
    return hmCard("wsFood", {
      ...{ title: "Table", product: "table", act: { lf: "wsGo", to: "food" }, cls: "pTable hmFood" },
      body: `${next ? hmNextMeal(next) : ""}${meals ? `<ul class="hmL hmMeals">${meals}</ul>` : ""}${next || meals || !plan ? "" : `<p class="hmQuiet">No more meals today.</p>`}<ul class="hmLines">${lines.map(([k, x], i) => line(k, x, i)).join("")}</ul>`,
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
