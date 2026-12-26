/* ---- Plan my meals: which meals (first decide what to eat), the bar below the planner, food that is ready ----

     msOn()              the week is the place to select meals now (step "slots")
     msCell(key, ctx, pic)   one meal of the week while meals are selected. Click, or press and draw over several
     msPanelHtml(d)      the same selection as days and meals, on the right. Both write d.sel, nothing is planned by it
     msBar()             undo, progress and the one button that goes on, in every step of the planner
     mrdList(d)          portions at home that could take the place of a planned meal: [{p, key}]
   A saved meal is never selected by a day or a stroke, only by a click on itself (d.replace). */
const msOn = () => mgOn() && mg.d.step === "slots" && mg.tab === "guide";
let msPaint = null;
const MS_SETS = [
  ["Mon–Thu", [1, 2, 3, 4]],
  ["Mon–Fri", [1, 2, 3, 4, 5]],
  ["Whole week", [1, 2, 3, 4, 5, 6, 0]],
];
const msSaved = (key) => lmvWeek(lmvWeekId(mpDayOf(key))).slots[key];
/* can be selected with a stroke or a day: it is still to come and nothing is saved there */
const msFree = (key) => mpDayOf(key) >= lfToday() && !msSaved(key);
const msHas = (d, key) => !!d.sel?.includes(key);
const msKeys = (days, meals) => days.flatMap((x) => meals.map((m) => `${x}.${m}`)).filter(msFree);
/* what is usual: the days and meals of the preferences, without what is saved, over or in the calendar */
function msUsual(d) {
  const covered = lmvProposals(mg.mon);
  return msKeys(d.days, d.meals).filter((k) => !covered.has(k));
}
/* the first look at the selection: the usual meals, and what is planned already */
function msStart(d) {
  if (!d.selDef) d.sel = [...new Set([...(d.sel || []), ...msUsual(d)])].sort();
  d.selDef = true;
}
function msSet(d, keys, on) {
  const covered = lmvProposals(mg.mon),
    sel = new Set(d.sel || []);
  for (const k of keys) {
    if (on) {
      sel.add(k);
      if (covered.has(k)) d.where[k] = "home";
    } else if (!d.plan[k]?.lock) {
      sel.delete(k);
      delete d.where[k];
      delete d.plan[k];
      d.cover = d.cover?.filter((x) => x !== k) || null;
      d.ahead = d.ahead?.filter((x) => x !== k) || null;
    }
  }
  d.sel = [...sel].sort();
  mgTidy(d);
}
const msDo = (keys, on) => mgDo((d) => msSet(d, keys, on));

/* ---------- a meal while meals are selected ---------- */
function msCell(key, ctx, pics = true) {
  const d = mg.d,
    slot = msSaved(key),
    day = mpDayOf(key),
    on = msHas(d, key),
    past = day < ctx.today,
    draft = d.plan[key],
    calendar = ctx.covered.get(key),
    swap = slot && d.replace.includes(key),
    label = lmvSlotName(key);
  if (past && !slot) return `<div class="lmvCell mwCell msC past" data-slot="${esc(key)}"><span></span></div>`;
  const name = slot
      ? lmvSlotText(key, slot, ctx.batches).name
      : draft
        ? draft.name
        : calendar && !on
          ? calendar.name
          : "",
    note = slot
      ? past || slot.ok
        ? ""
        : swap
          ? "Will be replaced"
          : "Planned, stays"
      : draft
        ? draft.lock
          ? "Locked"
          : "Draft"
        : calendar && !on
          ? "In your calendar"
          : "";
  const r = pics && (slot ? mwRecipe(ctx, ctx.batches.get(slot.batch)?.recipe) : draft && mwRecipe(ctx, draft.recipe)),
    can = !past && !slot?.ok,
    say = slot ? (swap ? "will be replaced" : "planned, stays") : on ? "selected" : "not selected";
  return `<div class="lmvCell mwCell msC${on || swap ? " on" : ""}${slot ? " kept" : ""}${name ? " full" : ""}" data-slot="${esc(key)}"${can ? ` tabindex="0" role="checkbox" aria-checked="${on || !!swap}" data-lf="msKey"` : ""} aria-label="${esc(`${label}: ${name ? name + ", " : ""}${say}`)}">${r && mpOccOf(key) !== "snack" ? mwPic(r) : ""}${name ? `<div class="mwT"><b>${esc(name)}</b><small><i>${note}</i></small></div>` : ""}${can ? '<i class="msTick" aria-hidden="true"></i>' : ""}</div>`;
}
/* the keyboard clicks without a pointer; the pointer is handled below */
LF_ACT.msKey = (cell, e) => {
  if (e.detail) return;
  msToggle(cell.dataset.slot);
};
function msToggle(key) {
  if (msSaved(key)) return msReplace(key);
  if (mg.d.plan[key]?.lock) return toast("This meal is locked. Unlock or remove it first.");
  msDo([key], !msHas(mg.d, key));
}
/* a saved meal is only planned again when it was clicked itself */
function msReplace(key) {
  mgDo((d) => {
    const on = d.replace.includes(key);
    d.replace = on ? d.replace.filter((k) => k !== key) : [...d.replace, key];
    msSet(d, [key], !on);
  });
}
const msCount = (keys) => {
  const by = MS_MEALS.map((m) => [m, keys.filter((k) => mpOccOf(k) === m).length]).filter(([, n]) => n);
  return by.map(([m, n]) => `${n} ${m === "lunch" && n > 1 ? "lunches" : m + (n > 1 ? "s" : "")}`).join(" · ");
};
document.addEventListener("pointerdown", (e) => {
  if (!msOn() || e.button || mg.run) return;
  const cell = e.target.closest?.("#life .msC[data-lf]");
  if (!cell) return;
  const key = cell.dataset.slot;
  e.preventDefault();
  cell.focus({ preventScroll: true });
  if (!msFree(key) || mg.d.plan[key]?.lock) return msToggle(key);
  msPaint = { on: !msHas(mg.d, key), keys: new Set() };
  msTouch(cell);
});
/* a cell changes once per stroke */
function msTouch(cell) {
  const key = cell?.dataset.slot;
  if (!key || msPaint.keys.has(key) || !msFree(key) || mg.d.plan[key]?.lock) return;
  msPaint.keys.add(key);
  cell.classList.toggle("on", msPaint.on);
  cell.setAttribute("aria-checked", String(msPaint.on));
  const sel = new Set(mg.d.sel);
  for (const k of msPaint.keys) msPaint.on ? sel.add(k) : sel.delete(k);
  const out = $("msSum");
  if (out) out.innerHTML = msSumHtml([...sel]);
}
document.addEventListener("pointermove", (e) => {
  if (!msPaint) return;
  for (const p of e.getCoalescedEvents?.() || [e]) msTouch(document.elementFromPoint(p.clientX, p.clientY)?.closest?.(".msC[data-lf]"));
  msTouch(document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".msC[data-lf]"));
});
function msEnd() {
  if (!msPaint) return;
  const { on, keys } = msPaint;
  msPaint = null;
  msDo([...keys], on);
}
document.addEventListener("pointerup", msEnd);
document.addEventListener("pointercancel", msEnd);
/* a whole day or a whole kind of meal: everything on, or off when it is on already */
function msLine(keys) {
  const free = keys.filter(msFree);
  if (free.length) msDo(free, !free.every((k) => msHas(mg.d, k)));
}
LF_ACT.msDay = (b) => msLine(["breakfast", "lunch", "dinner"].map((m) => `${b.dataset.d}.${m}`));
LF_ACT.msCol = (b) => msLine(lmvDays(mg.mon).map((x) => `${x}.${b.dataset.m}`));
LF_ACT.msAll = () => msDo(msKeys(lmvDays(mg.mon), LM_MEALS), true);
LF_ACT.msNone = () => msDo(msKeys(lmvDays(mg.mon), MS_MEALS), false);

/* ---------- the same on the right ---------- */
/* the days and meals in use; what is not selected at all counts with the usual ones, so that a click finds its partner */
function msAxes(d) {
  const sel = (d.sel || []).filter(msFree),
    days = lmvDays(mg.mon).filter((x) => sel.some((k) => mpDayOf(k) === x)),
    meals = MS_MEALS.filter((m) => sel.some((k) => mpOccOf(k) === m));
  return { sel, days, meals };
}
const msSame = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const msSetDays = (list) => lmvDays(mg.mon).filter((x) => list.includes(lfParse(x).getDay()));
LF_ACT.msSetD = (b) => {
  const { meals } = msAxes(mg.d),
    want = msKeys(msSetDays(b.dataset.set.split(",").map(Number)), meals.length ? meals : mg.d.meals);
  mgDo((d) => {
    msSet(d, msKeys(lmvDays(mg.mon), MS_MEALS), false);
    msSet(d, want, true);
  });
};
LF_ACT.msD = (b) => {
  const { days, meals } = msAxes(mg.d),
    { d } = b.dataset;
  if (days.includes(d)) msDo(msKeys([d], MS_MEALS), false);
  else msDo(msKeys([d], meals.length ? meals : mg.d.meals), true);
};
LF_ACT.msM = (b) => {
  const { days, meals } = msAxes(mg.d),
    { m } = b.dataset;
  if (meals.includes(m)) msDo(msKeys(lmvDays(mg.mon), [m]), false);
  else msDo(msKeys(days.length ? days : mg.d.days, [m]), true);
};
const msSumHtml = (sel) => {
  const n = sel.length;
  return `<b>${n ? lfCount(n, "meals") + " selected" : "No meal selected yet"}</b><span>${n ? esc(msCount(sel)) : "Click or draw over meals in the week, or use the buttons above."}</span>`;
};
function msPanelHtml(d) {
  const { sel, days, meals } = msAxes(d),
    all = lmvDays(mg.mon),
    today = lfToday(),
    even = msSame(sel, msKeys(days, meals)),
    preset = even && sel.length ? MS_SETS.find(([, list]) => msSame(days, [...new Set(msKeys(msSetDays(list), meals).map(mpDayOf))]) && msSetDays(list).some((x) => x >= today)) : null,
    kept = all.flatMap((x) => LM_MEALS.map((m) => `${x}.${m}`)).filter((k) => mpDayOf(k) >= today && msSaved(k) && !d.replace.includes(k)).length;
  const old = Object.keys(d.plan).length,
    fresh = d.open.length,
    unlocked = Object.values(d.plan).filter((m) => !m.lock).length;
  const go = !sel.length
    ? `<button type="button" class="tb pri" disabled>${d.way === "guided" ? "Continue" : "Start planning"}</button>`
    : d.way === "guided"
      ? `<button type="button" class="tb pri" data-lf="msGo">Continue</button>`
      : d.way === "self"
        ? `<button type="button" class="tb pri" data-lf="msGo">Choose recipes</button>`
        : old
          ? `${unlocked ? `<button type="button" class="tb" data-lf="mgRegen">Plan all again</button>` : ""}<button type="button" class="tb pri" data-lf="${fresh ? "mgFill" : "msGo"}">${fresh ? `Plan ${lfCount(fresh, "open meals")}` : "Back to the plan"}</button>`
          : `<button type="button" class="tb pri" data-lf="mgRegen">Start planning</button>`;
  const tick = (lf, label, on, data, off = false) => mgSwitch(lf, label, on, data, off);
  return `<section class="nwC mgC msP" tabindex="-1" aria-labelledby="mgCt"><h3 id="mgCt">Which meals should be planned?</h3><h4>Which days?</h4><div class="msR four">${MS_SETS.map(([label, list]) => tick("msSetD", label, preset?.[0] === label, { set: list.join() })).join("")}<span class="nwCh mgCh msCus"${preset ? "" : ' data-on="1"'}><b>Custom</b></span></div><div class="mgRow days">${all.map((x) => tick("msD", mgWd(x), days.includes(x), { d: x }, x < today)).join("")}</div><h4>Which meals?</h4><div class="msR two">${MS_MEALS.map((m) => tick("msM", { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" }[m], meals.includes(m), { m })).join("")}</div><div class="msAll"><button type="button" class="hmGo" data-lf="msAll">Select all</button><button type="button" class="hmGo" data-lf="msNone"${sel.length ? "" : " disabled"}>Clear selection</button></div>${kept ? `<p class="mgNote">${mgCap(lfCount(kept, "meals"))} ${kept === 1 ? "is" : "are"} planned already and ${kept === 1 ? "stays" : "stay"}. Click one in the week to plan it anew.</p>` : ""}</section><div class="mgNav stay msGo"><p id="msSum" role="status">${msSumHtml(d.sel || [])}</p><div>${go}</div></div>`;
}
/* selected: the questions, the recipes, or back to the plan */
LF_ACT.msGo = () => mgDo((d) => (d.step = d.way === "guided" ? "week" : ""), { quiet: true });
LF_ACT.msOpen = () => {
  mg.tab = "guide";
  mg.slot = mg.sel = "";
  mgDo(
    (d) => {
      msStart(d);
      d.step = "slots";
    },
    { quiet: true },
  );
};

/* ---------- the bar ---------- */
const mrOn = () => mgOn() && mg.d.step === "check" && mg.tab === "guide";
/* the meals that count: selected ones that need food. Eating out, provided and skipped are decided, not missing */
function msProgress(d = mg.d) {
  const slots = mgSlots(d),
    n = slots.filter((k) => d.plan[k]).length,
    dishes = new Set(Object.values(d.plan).map((m) => m.recipe || m.name)).size;
  return { n, of: slots.length, open: slots.filter((k) => !d.plan[k]), dishes: dishes + (d.extras?.length || 0) };
}
function msBar() {
  const d = mg.d,
    p = msProgress(d),
    some = Object.keys(d.plan).length > 0 || d.extras.length > 0,
    review = mrOn(),
    busy = !!mg.run;
  const off = (list) => (list.length && !busy ? "" : " disabled");
  const left = `<button type="button" class="tb mgU" data-lf="mgUndo" title="Undo"${off(mg.undo)}><span aria-hidden="true">↶</span> Undo</button><button type="button" class="tb mgU" data-lf="mgRedo" title="Redo"${off(mg.redo)}><span aria-hidden="true">↷</span> Redo</button>`;
  const text = !some && !d.gen
      ? p.of
        ? `<b>${lfCount(p.of, "meals")} selected</b>`
        : "<b>Nothing planned yet</b>"
      : d.way === "self" && !p.open.length
        ? `<b>${lfCount(p.n, "meals")} planned</b>`
        : `<b>${p.n}/${p.of} meals planned</b>`,
    more = some ? `<span>${p.dishes === 1 ? "1 dish" : p.dishes + " dishes"}</span>` : "",
    open = some && p.open.length ? `<button type="button" class="hmGo" data-lf="mgPick" data-slot="${esc(p.open[0])}">${p.open.length} open</button>` : "",
    bar = p.of ? `<i class="msM" aria-hidden="true"><i style="width:${Math.round((p.n / p.of) * 100)}%"></i></i>` : "";
  const rev = review ? mrBarHtml(d) : "";
  return `<div class="msBar" role="region" aria-label="Your draft">${left}<span class="msT" role="status">${bar}${text}${more}${open}</span><button type="button" class="tb msX" data-lf="msDiscard"${busy ? " disabled" : ""}>Discard draft</button>${
    rev || `<button type="button" class="tb${some ? " pri" : ""}" data-lf="mgCheck"${some && !busy ? "" : " disabled"}>Finish &amp; review</button>`
  }</div>`;
}
LF_ACT.msDiscard = async () => {
  const yes = await lfAsk({ title: "Discard this draft?", text: "The draft of this week is emptied. Saved meals, your calendar and the shopping list stay as they are.", yes: "Discard draft", danger: true });
  if (!yes || mg.run) return;
  const before = mg.d;
  Object.assign(mg, { d: mgNew(mg.mon), undo: [], redo: [], res: null, known: null, warn: null, slot: "", sel: "", rec: "", tab: "week" });
  await mgStore();
  lfDraw();
  toast("Draft discarded", async () => {
    Object.assign(mg, { d: before, known: null, tab: "guide" });
    await mgStore();
    lfDraw();
  });
};

/* ---------- food that is ready ---------- */
/* portions at home that no meal of the draft has taken yet, and that are known to keep: {…, left} */
const mrdKnown = (p) => p.done && (p.frozen || !!p.until);
function mgReadyLeft(d = mg.d) {
  return mgPortions()
    .filter(mrdKnown)
    .map((p) => ({
      ...p,
      left:
        p.left -
        lfSum(
          Object.keys(d.plan)
            .filter((k) => d.plan[k].kind === "stock" && d.plan[k].batch === p.id)
            .map((k) => mgPpl(d, k)),
        ),
    }))
    .filter((p) => p.left > 0);
}
/* the meals a portion could be, best first: what takes longest to cook that day, then what is still open */
function mrdSlots(p, d = mg.d) {
  const prefs = mgPrefs(),
    byId = new Map(mgRecipes(prefs).map((r) => [r.id, r])),
    own = byId.get(p.recipe);
  return mgSlots(d)
    .filter((k) => {
      const m = d.plan[k],
        day = mpDayOf(k);
      if (mpLight(k) || m?.lock || m?.kind === "stock" || (p.until && day > p.until) || p.left < mgPpl(d, k)) return false;
      if (!m && !d.gen && d.way !== "self") return false;
      /* the same dish twice in a row helps nobody */
      if (Object.entries(d.plan).some(([x, y]) => x !== k && y.name === p.name && Math.abs(lfDiff(mpDayOf(x), day)) <= 1)) return false;
      const at = mgDay(day);
      return !!at && (mgWhere(k, d) === "packed" || !!mpFit(at, mpTimes(own || {}, prefs, "left"), prefs, mpOccOf(k)));
    })
    .map((k) => {
      const m = d.plan[k],
        r = byId.get(m?.recipe);
      return { k, save: m?.kind === "fresh" && r ? Math.max(0, mpTimes(r, prefs).total + prefs.clean - prefs.reheat - 5) : m ? 0 : 1 };
    })
    .sort((a, b) => b.save - a.save || mpByDay(a.k, b.k));
}
function mrdList(d = mg.d) {
  return mgReadyLeft(d)
    .filter((p) => !d.noReady.includes(p.id))
    .map((p) => ({ p, slots: mrdSlots(p, d) }))
    .filter((x) => x.slots.length)
    /* what has to be eaten first comes first; the freezer can wait */
    .sort((a, b) => String(a.p.until || "9").localeCompare(String(b.p.until || "9")));
}
function mrdHtml(d) {
  const list = mrdList(d);
  if (!list.length) return "";
  const { p, slots } = list[0],
    { k, save } = slots[0],
    r = mgRecipes().find((x) => x.id === p.recipe),
    m = d.plan[k],
    facts = [`${lfCount(p.left, "portions")} available`, p.frozen ? "in the freezer" : `keeps until ${lfDayText(p.until)}`].join(" · ");
  return `<section class="mrd"><h4>Ready at home${list.length > 1 ? `<small>1 of ${list.length}</small>` : ""}</h4><div class="mrdT">${mwPic(r || { id: "x" + p.id, name: p.name, tags: [], ing: [] }, "s")}<span><b>${esc(p.name)}</b><small>${esc(facts)}</small></span></div><p>${m ? "Replace" : "Eat it as"} <b>${esc(mgWd(mpDayOf(k)))} ${mpOccOf(k)}</b>${m ? ` (${esc(m.name)})` : ""}?${save > 1 ? ` Saves about ${effTxt(save)} of cooking.` : ""}</p><div class="mrdA"><button type="button" class="tb pri" data-lf="mrdUse" data-id="${esc(p.id)}" data-slot="${esc(k)}">Use this meal</button>${slots.length > 1 ? `<button type="button" class="tb" data-lf="mrdPick" data-id="${esc(p.id)}">Choose another meal</button>` : ""}<button type="button" class="tb" data-lf="mrdNo" data-id="${esc(p.id)}">Dismiss</button></div></section>`;
}
/* the portion is reserved by the draft alone: taking the meal out gives it back, and nothing counts as eaten */
function mrdPut(d, id, key) {
  const p = mgReadyLeft(d).find((x) => x.id === id);
  if (!p) return;
  mgInclude(d, key);
  d.plan[key] = { kind: "stock", recipe: p.recipe || "", name: p.name, batch: p.id, tier: 0, lock: true, ...(p.frozen && { frozen: true }) };
  mgRefit(d, key);
  mgTidy(d);
}
LF_ACT.mrdUse = (b) => {
  lfPopClose();
  mgDo((d) => mrdPut(d, b.dataset.id, b.dataset.slot));
};
LF_ACT.mrdNo = (b) => mgDo((d) => (d.noReady = [...d.noReady, b.dataset.id]));
LF_ACT.mrdPick = (b) => {
  const x = mrdList().find((y) => y.p.id === b.dataset.id);
  if (!x) return;
  lfPop(
    b,
    `<h4>${esc(x.p.name)}</h4><p class="lmvHint">Which meal should it be?</p><div class="lmvOpts">${x.slots
      .map((s) => s.k)
      .sort()
      .map((k) => `<button type="button" class="lmvOpt" data-lf="mrdUse" data-id="${esc(x.p.id)}" data-slot="${esc(k)}"><b>${esc(lmvSlotName(k))}</b><small>${mg.d.plan[k] ? "instead of " + esc(mg.d.plan[k].name) : "still open"}</small></button>`)
      .join("")}</div>`,
    x.p.name,
  );
};
