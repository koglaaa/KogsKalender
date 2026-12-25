/* ---- Today, the right column: food, training and money ---- */

/* ---------- food: what is eaten today, and whether everything for it is there ---------- */
/* the hour from which a meal is no longer the next one, as in Morrow Table */
const HM_OVER = { breakfast: 10.5, lunch: 14.5, dinner: 22 };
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
function hmMealRows(now) {
  const d = lfToday(),
    { slots } = lmvWeek(lmvWeekId(d)),
    batches = lmvBatches(),
    h = now.getHours() + now.getMinutes() / 60;
  const next = LM_MEALS.find((m) => h < HM_OVER[m] && slots[`${d}.${m}`] && !slots[`${d}.${m}`].ok);
  return LM_MEALS.map((meal) => {
    const key = `${d}.${meal}`,
      slot = slots[key],
      over = h >= HM_OVER[meal],
      name = `<span class="tm">${LMV_MEAL_NAMES[meal]}</span>`;
    if (!slot) return `<li class="none${over ? " past" : ""}">${name}<span class="nm0">Not planned</span>${over ? "" : `<button type="button" class="hmGo" data-lf="wsGo" data-to="meals" aria-label="Plan ${LMV_MEAL_NAMES[meal].toLowerCase()}">Plan</button>`}</li>`;
    const t = lmvSlotText(key, slot, batches),
      b = batches.get(slot.batch),
      state = slot.ok ? '<small class="ok">✓ eaten</small>' : "";
    const what = b ? `<button type="button" class="nm" data-lf="hmRecipe" data-id="${esc(b.recipe)}" title="Open the recipe">${esc(t.name)}</button>` : `<span class="nm0">${esc(t.name)}</span>`,
      kind = slot.ok || !t.kind ? "" : `<em>${esc(t.kind === "Cook" ? (b?.done ? "cooked" : "cook") : t.kind.toLowerCase())}</em>`;
    return `<li${meal === next ? ' title="Your next meal"' : ""} class="${meal === next ? "next" : slot.ok || over ? "past" : ""}">${name}${what}${kind}${state}</li>`;
  }).join("");
}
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
  ...{ id: "food", label: "Food", order: 70 },
  render(now) {
    const food = wtFood(),
      plan = lfHasView("meals"),
      today_ = plan ? hmMissing(lfToday()) : null,
      s = food && wfStock(food, lfToday());
    const list = food ? food.shop.filter((x) => !x.checked).length : 0,
      lines = [];
    if (today_?.buy.length)
      lines.push(
        `<p class="hmBuy"><b>Buy today</b> ${today_.buy.slice(0, 8).map(hmBuyText).join(", ")}${today_.buy.length > 8 ? ` and ${today_.buy.length - 8} more` : ""}</p>`,
      );
    else if (today_?.known) lines.push(`<p class="hmOk">✓ Everything for today is at home</p>`);
    if (today_?.check.length) lines.push(`<p class="hmFl" data-h="330"><b>Check</b> ${today_.check.map((i) => esc(i.n)).join(", ")}</p>`);
    const soon = s ? [...s.blocked.map((x) => [x, "do not use"]), ...[...s.check, ...s.soon].map((x) => [x, x.date.d < lfToday() ? "check it" : lfInDays(x.date.d)])] : [];
    if (soon.length)
      lines.push(`<p class="hmFl soon" data-h="350"><b>Use soon</b> ${soon.slice(0, 3).map(([x, t]) => `${esc(x.name)} <small>${t}</small>`).join(", ")}${soon.length > 3 ? ` <button type="button" class="hmGo" data-lf="wtTab" data-page="pantry/dates">+${soon.length - 3}</button>` : ""}</p>`);
    if (s?.portions.length) lines.push(`<p class="hmFl" data-h="345"><b>Ready to eat</b> ${s.portions.slice(0, 3).map((x) => esc(x.name)).join(", ")}${s.portions.length > 3 ? ` +${s.portions.length - 3}` : ""}</p>`);
    const next = plan ? hmTomorrow() : [];
    if (next.length) lines.push(`<p class="hmFl" data-h="340"><b>For tomorrow</b> ${next.join(" · ")}</p>`);
    /* the general list only when today needs nothing, so that the two are never mixed up */
    if (list && !today_?.buy.length) {
      const open = food.shop.filter((x) => !x.checked);
      lines.push(`<p class="hmFl" data-h="400"><b>On your list</b> ${open.slice(0, 10).map((x) => esc(x.name)).join(", ")}${open.length > 10 ? ` and ${open.length - 10} more` : ""}</p>`);
    }
    if (!food) lines.push(`<p class="hmQuiet">Nothing in Morrow Table yet, so what is at home is not known.</p>`);
    return hmCard("wsFood", {
      ...{ title: "Food", act: { lf: "wsGo", to: "food" }, cls: "pTable hmFood" },
      right: list ? `<button type="button" class="hmGo" data-lf="wtTab" data-page="shopping" title="The whole shopping list, not only for today">Shopping list ${list}</button>` : "",
      body: `${plan ? `<ul class="hmL hmMeals">${hmMealRows(now)}</ul>` : ""}${lines.join("")}`,
      hint: hmHint("food", (i) => i.type === "shop" && !!today_?.buy.length),
    });
  },
});

/* ---------- training ---------- */
/* sessions of the fitness goals; a planned one is never shown as done */
function wsTraining() {
  const goals = new Map(
      lfGoals()
        .filter((g) => g.area === "fitness")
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
wsAddCard({
  ...{ id: "training", label: "Training", order: 80 },
  need: () => lfGoals().some((g) => g.area === "fitness"),
  render() {
    const { rows, open, next } = hmTraining(),
      done = rows.filter((r) => r.state === "done").length;
    const row = (r, i) => {
      const name = esc(r.goal.name),
        yn = (yes, text) => `<button type="button" class="hmGo" data-once data-lf="wtDone" data-id="${esc(r.id)}" data-yes="${yes}" aria-label="${text}: ${name}, ${lfDayText(r.d)}">${text}</button>`;
      const state = { done: '<small class="ok">✓ Completed</small>', missed: "<small>Missed</small>", planned: `<small class="at">${lfTime(r.s)}</small>`, ask: `<small>Done?</small>${yn(1, "Yes")}${yn("", "No")}` }[r.state];
      return `<li class="${r.state === "done" || r.state === "missed" ? "past" : r.d === lfToday() ? "next" : ""}" data-h="${i < 3 ? 80 + i : 280 + i}"><span class="tm">${esc(lfDayText(r.d).replace(/\.\d+\.$/, ""))}</span><button type="button" class="nm" data-lf="openGoal" data-id="${esc(r.goal.id)}">${name}</button>${state}</li>`;
    };
    const list = rows.length ? rows : next;
    return hmCard("wsTrain", {
      ...{ title: "Training", act: { lf: "wsGo", to: "train" }, cls: "pTrain hmTrain" },
      sub: rows.length ? `${done} of ${rows.length} done` : list.length ? "none this week, next week:" : "",
      right: open ? `<button type="button" class="hmGo" data-lf="wtPlanWeek">${open} to schedule</button>` : "",
      body: list.length ? `<ul class="hmL">${list.map(row).join("")}</ul>` : `<p class="hmQuiet">No session this week.</p>`,
      hint: hmHint("training", (i) => i.type === "confirm"),
    });
  },
});

/* ---------- money: small on purpose, Morrow Ledger is still to come ---------- */
wsAddCard({
  ...{ id: "money", label: "Ledger", order: 90 },
  need: () => lfGoals().some((g) => g.area === "finance"),
  render() {
    const shown = wsSet().money;
    const row = (g, i) => `<li data-h="${i < 1 ? 90 : 480 + i}"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(g.id)}">${esc(g.name)}</button>${shown ? wsMoneyLine(g, lfStatsOf(g.id)) : `<span class="fig" aria-label="hidden">••••</span>`}</li>`;
    return hmCard("wsMon", {
      ...{ title: "Ledger", act: { lf: "wsGo", to: "ledger" }, cls: "pLedger hmMon" },
      right: `<button type="button" class="hmGo" data-lf="wsPeek" aria-pressed="${shown}">${shown ? "Hide" : "Show"}</button>`,
      body: `<ul class="hmL">${lfGoals().filter((g) => g.area === "finance").map(row).join("")}</ul>`,
      hint: hmHint("money"),
    });
  },
});
/* remaining and ahead are two figures: what is left to the target, and the distance to where it should be by now */
function wsMoneyLine(g, s) {
  const total = g.kind === "total" && !["waiting", "nodata"].includes(s.state),
    gap = total ? lfRound(s.value - s.expected) : 0;
  const more = total
    ? `${lfQty(g, Math.max(0, s.target - s.value))} remaining, ${gap ? `${lfQty(g, Math.abs(gap))} ${gap > 0 ? "ahead" : "behind"}` : "on plan"}`
    : lfStateOf(g, s)[1];
  return `<span class="fig">${esc(lfFigures(g, s)[0])}<small>${esc(more)}</small></span>`;
}
LF_ACT.wsPeek = () => wsChange({ money: !wsSet().money });
