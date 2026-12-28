/* ---- Meal planning on a computer: seven rows for the days, and one panel beside them ----

   Where there is room beside the week (mgBeside) the days are rows and the meals are columns. The narrow page and the
   phone keep the grid of life-meals.js.
     mwGridHtml(ctx)     the week
     mwPanel(ctx)        what the panel shows instead of its tab: the chosen meal (mg.sel) or recipe (mg.rec), else ""
     mwWeekPanel(ctx)    the tab "Week": what is planned, what is missing, what can be prepared
     mwPrepPanel(ctx)    the tab "Preparation": dishes, portions without a meal, missing ingredients */

/* ---------- pictures ---------- */
/* A photo is long. It stands once in a style rule and is used by its class, so that drawing the page again stays cheap */
const mwPics = new Map();
let mwCourseSlot = "";
let mwSheet = null;
function mwPicCls(r) {
  const url = wtPicOf(r),
    old = mwPics.get(r.id);
  if (old?.url === url) return old.cls;
  mwSheet ||= document.head.appendChild(document.createElement("style"));
  const cls = "mwp" + (old ? old.n : mwPics.size),
    n = old ? old.n : mwPics.size;
  mwPics.set(r.id, { url, cls, n });
  mwSheet.append(
    `.${cls}{background-image:url("${url.replace(/["\\\n]/g, (c) => "\\" + c.charCodeAt(0).toString(16) + " ")}")}\n`,
  );
  return cls;
}
const mwPic = (r, cls = "") => `<span class="mwPic ${cls} ${r ? mwPicCls(r) : ""}" aria-hidden="true"></span>`;
const MW_ICONS = {
  out: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18M17 21v-7m0 0c-2 0-3-2-3-5s1.500-6 3-6z"/>',
  takeaway: '<path d="M5 8h14l-1 13H6zM9 11V7a3 3 0 0 1 6 0v4"/>',
  quick: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  none: '<path d="M6 12h12"/>',
  skip: '<path d="M6 12h12"/>',
  provided: '<path d="M4 18h16M6 15a6 6 0 0 1 12 0M12 9V6"/>',
  add: '<path d="M12 6v12M6 12h12"/>',
};
const mwIcon = (k) =>
  `<span class="mwPic icon" aria-hidden="true"><svg viewBox="0 0 24 24">${MW_ICONS[k] || MW_ICONS.none}</svg></span>`;
const MW_KINDS = { quick: "Quick meal", out: "Eating out", takeaway: "Takeaway", none: "Skipped" };

/* the tooltip says how it is known: from the diary of Morrow Table, or ticked here */
const mwEaten = (slot) => `<i class="lmvOk" title="${slot.log ? "Logged in the diary" : "Ticked here"}">✓ Eaten</i>`;
/* ---------- facts ---------- */
const mwQty = (a) => (a.u === "pcs" && a.q ? `${lmQty(a)} ${a.q === 1 ? "piece" : "pieces"}` : lmQty(a));
/* what one drawing needs beside ctx; the list of the week is counted once */
function mwMore(ctx) {
  if (ctx.mw) return ctx.mw;
  const items = lmvShopData((mgDraftShop(ctx) || ctx).week).flatMap((g) => g.items),
    miss = new Map();
  for (const i of items.filter(lmvMissing)) for (const n of i.from) miss.set(n, (miss.get(n) || 0) + 1);
  const holidays = new Map(lmvDays(ctx.mon).map((d) => [d, lwHolidays(d.slice(0, 4)).get(d)]));
  return (ctx.mw = { items, miss, holidays, byId: new Map(ctx.recipes.map((r) => [r.id, r])) });
}
const mwRecipe = (ctx, id) => mwMore(ctx).byId.get(id);
/* what is at home for a recipe: [{n, need, at, state: "ok"|"miss"|"look", listed}] */
function mwHave(r, portions, ctx) {
  const stock = lmStock(lmvPantry(ctx.week.id), Date.now()),
    listed = lmvListed(),
    f = r.serves && portions ? portions / r.serves : 1;
  return (r.ing || []).map((i) => {
    const need = lmUnit(i.q, i.u),
      own = (stock.get(lmKey(i.n)) || []).filter((x) => x.fresh);
    if (need.q !== null) need.q = lmRound(need.q * f);
    const same = own.filter((x) => x.q !== null && x.u === need.u),
      at = same.length ? { q: lfSum(same.map((x) => x.q)), u: need.u } : null;
    const state = !own.length ? "miss" : need.q === null ? "ok" : at ? (at.q >= need.q ? "ok" : "miss") : "look";
    return { n: i.n, need, at, state, listed: state === "miss" && listed.has(lmKey(i.n)) };
  });
}
function mwHaveHtml(list) {
  const word = (x) =>
    x.state === "ok"
      ? "at home"
      : x.state === "look"
        ? "check at home"
        : `${x.at ? mwQty(x.at) + " at home" : "missing"}${x.listed ? ", on your list" : ""}`;
  return `<ul class="mwIng">${list.map((x) => `<li class="${x.state}"><i aria-hidden="true"></i><span>${esc(x.n)}</span><b>${esc(mwQty(x.need))}</b><small>${esc(word(x))}</small></li>`).join("")}</ul>`;
}
/* the empty meals of the shown week from today on, without those that the calendar probably covers */
function mwOpenKeys() {
  const { slots } = lmvWeek(lmvWeekId(mg.mon)),
    covered = lmvProposals(mg.mon);
  return lmvDays(mg.mon)
    .filter((d) => d >= lfToday())
    .flatMap((d) => LM_MEALS.map((m) => `${d}.${m}`))
    .filter((k) => !slots[k] && !covered.has(k));
}
/* the meals of a week by what is known about them. Only what is planned or was chosen counts: a lunch nobody asked for is
   not missing. all: how many that are */
function mwCover(ctx) {
  const out = { ate: 0, plan: 0, off: 0, cal: [], open: [], gone: 0, all: 0 };
  for (const d of lmvDays(ctx.mon))
    for (const m of MS_MEALS) {
      const key = `${d}.${m}`,
        s = ctx.week.slots[key];
      if (s) out[s.kind === "none" ? "off" : s.ok ? "ate" : "plan"]++;
      else if (mgOn() && mg.d.plan[key]) out.plan++;
      else if (mgOffKind(key)) out.off++;
      else if (m === "snack" && !ctx.scope(key)) continue;
      else if (ctx.covered.has(key) && d >= ctx.today) out.cal.push(key);
      else if (!ctx.scope(key)) continue;
      else if (d < ctx.today) out.gone++;
      else out.open.push(key);
    }
  out.all = out.ate + out.plan + out.off + out.cal.length + out.open.length + out.gone;
  return out;
}
/* a selected meal of the draft that is eaten elsewhere or left out */
const mgOffKind = (key) => (mgOn() && !mg.d.plan[key] && msFree(key) && msHas(mg.d, key) && ["out", "provided", "skip"].includes(mg.d.where[key]) ? mg.d.where[key] : "");

/* ---------- one meal ---------- */
function mwCellHtml(key, ctx) {
  if (msOn()) return msCell(key, ctx);
  const draft = mgOn() && mg.d.plan[key],
    /* a saved meal that is planned anew shows what it becomes */
    slot = draft && mg.d.replace.includes(key) ? null : ctx.week.slots[key],
    day = key.slice(0, 10),
    meal = key.slice(11),
    past = day < ctx.today,
    label = `${LMV_MEAL_NAMES[meal]} ${lfDayText(day)}`,
    small = meal === "snack",
    pic = (r) => (small ? "" : mwPic(r)),
    cls = `lmvCell mwCell${small ? " sn" : ""}${ctx.lit?.has(key) ? " lit" : ""}${mg.sel === key || mg.slot === key ? " pick" : ""}`,
    at = `data-lf="lmvSlot" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}"`,
    attrs = `tabindex="0" role="button" ${at}`;
  const cell = (kind, img, name, line, more = "") =>
    `<div class="${cls} ${kind}" ${attrs}${more} aria-label="${esc(`${label}: ${name}`)}" title="${esc(name)}">${small ? "" : img}<div class="mwT"><b>${esc(name)}</b><small>${line}</small></div></div>`;
  if (slot && slot.kind !== "cook" && slot.kind !== "left") {
    const ok = slot.ok && slot.kind !== "none" ? mwEaten(slot) : "";
    return cell(
      `full off k-${esc(slot.kind)}${slot.ok ? " ate" : ""}`,
      mwIcon(slot.kind),
      slot.note || MW_KINDS[slot.kind] || "Meal",
      `${ok}${slot.note || ok ? `<i>${esc(MW_KINDS[slot.kind] || "")}</i>` : slot.kind === "none" ? "<i>No meal planned</i>" : ""}`,
    );
  }
  if (slot) {
    const t = lmvSlotText(key, slot, ctx.batches),
      b = ctx.batches.get(slot.batch),
      r = b && mwRecipe(ctx, b.recipe),
      name = lmvMealTitle(t.name, slot),
      min = lmvMinutes(r),
      /* a breakfast or snack says nothing about cooking when it is made on its day */
      first = t.kind === "Cook" || (mpLight(key) && !t.kind);
    let line = "";
    if (t.warn) line = `<i class="lmvWarn">${esc(mgCap(t.warn))}</i>`;
    else if (slot.ok) line = mwEaten(slot);
    else if (!first)
      line = `<i class="left">${b?.frozen ? "From the freezer" : b?.ses && b.d ? (b.done ? "Prepared " : "Prep on ") + mgWd(b.d) : b?.d ? "Leftovers from " + mgWd(b.d) : "Leftovers"}</i>`;
    else if (b.done) line = '<i class="lmvOk">Cooked</i>';
    else if (past) line = "<i>Not marked as cooked</i>";
    else {
      const n = mwMore(ctx).miss.get(b.name) || 0;
      line = `${min === null || r?.food ? "" : `<i>${min} min</i>`}${n ? `<i class="miss">${n} missing</i>` : '<i class="ok">All at home</i>'}`;
    }
    const drag = slot.ok || past ? "" : ` draggable="true" data-lmvdrag="w:${esc(key)}"`;
    return cell(`full k-${esc(slot.kind)}${slot.ok ? " ate" : ""}`, mwPic(r), name, line, drag);
  }
  if (draft) {
    const r = mwRecipe(ctx, draft.recipe),
      name = lmvMealTitle(draft.name, draft),
      { text, warn } = mgCellSay(key, draft, r);
    return `<div class="${cls} draft k-${draft.kind === "fresh" ? "cook" : "left"}" tabindex="0" role="button" draggable="true" data-lmvdrag="m:${esc(key)}" data-lf="mgMeal1" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}" title="${esc(name)}" aria-label="${esc(`${label}: ${name}, draft${draft.lock ? ", locked" : ""}`)}">${pic(r)}<div class="mwT"><b>${esc(name)}</b><small>${text ? `<i class="${warn ? "lmvWarn" : draft.kind === "fresh" ? "" : "left"}">${esc(text)}</i>` : ""}</small></div>${draft.lock ? MG_LOCK : ""}</div>`;
  }
  const off = mgOffKind(key);
  if (off)
    return `<div class="${cls} full off draft none" tabindex="0" role="button" data-lf="mgOffPop" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}" aria-label="${esc(`${label}: ${MG_WHERE[off]}`)}">${small ? "" : mwIcon(off)}<div class="mwT"><b>${MG_WHERE[off]}</b></div></div>`;
  const c = ctx.covered.get(key);
  if (c)
    return `<div class="${cls} prop" ${at}>${mwIcon("out")}<div class="mwT"><b tabindex="0" role="button" ${at} aria-label="${esc(`${label}: calendar ${c.name}`)}">${esc(c.name)}</b><button type="button" class="mwLink" data-lf="lmvOut" data-slot="${esc(key)}">Mark as out</button></div></div>`;
  if (past)
    return `<div class="${cls} empty past" ${attrs} aria-label="${esc(label + ": nothing noted")}"><span>Nothing noted</span></div>`;
  const known = meal === "dinner" || meal === "lunch" ? mgDay(day) : null,
    no =
      known &&
      { reheat: "Only warming up possible", provided: "Meals are provided", none: "No kitchen here" }[known.kitchen];
  if (no)
    return `<div class="${cls} empty shut" ${attrs} aria-label="${esc(`${label}: ${no}`)}"><span>${no}</span></div>`;
  return `<div class="${cls} empty" ${attrs} aria-label="${esc(label + ": open")}"><span>${small ? "+" : `+ Add ${meal}`}</span></div>`;
}
const MG_LOCK =
  '<i class="mgLock" title="Locked: it stays when recipes are suggested again"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"/></svg></i>';
/* one line about a meal of the draft: when or how it gets there. A meal of the future is never "cooked" already */
function mgCellSay(key, m, r) {
  const ses = m.ses && mg.d.sessions.find((s) => s.id === m.ses),
    min = lmvMinutes(r);
  if (m.bad) return { text: ses ? "Check the cooking day" : "Does not fit the time", warn: true };
  if (m.tier === 2) return { text: `Late, ${lwHm(m.serve)}`, warn: true };
  if (m.kind === "stock") return { text: m.frozen ? "From the freezer" : "Ready at home" };
  if (m.kind === "prep") return { text: ses ? `Prep on ${mgWd(ses.d)}` : "Prepared ahead" };
  if (m.kind === "extra") return { text: m.from ? `Leftovers from ${mgWd(mpDayOf(m.from))}` : "Leftovers" };
  return { text: r?.food || min === null ? "" : `${min} min` };
}
/* a meal without cooking: something else, or plan it after all */
LF_ACT.mgOffPop = (cell) => {
  const key = cell.dataset.slot,
    now = mg.d.where[key];
  lfPop(
    cell,
    `<h4>${esc(lmvSlotName(key))}</h4><p class="lmvHint">${MG_WHERE[now]}. Nothing is cooked for it.</p><div class="lmvKinds">${["out", "provided", "skip"].map((v) => `<button type="button" class="tb${v === now ? " on" : ""}" data-lf="mgOffSet" data-slot="${esc(key)}" data-v="${v}" aria-pressed="${v === now}">${MG_WHERE[v]}</button>`).join("")}</div><div class="lfPopA"><button type="button" class="tb" data-lf="mgPick" data-slot="${esc(key)}">Choose a recipe</button><button type="button" class="tb" data-lf="mgOffSet" data-slot="${esc(key)}" data-v="home">Leave it open</button></div>`,
    lmvSlotName(key),
  );
};
LF_ACT.mgOffSet = (b) => {
  lfPopClose();
  mgDo((d) => {
    maWhereSet(d, [b.dataset.slot], b.dataset.v);
    mgTidy(d);
  });
};

/* ---------- the week ---------- */
function mwDayHtml(d, ctx) {
  const past = d < ctx.today,
    date = lfParse(d),
    known = past ? null : mgDay(d),
    kitchen =
      known && nwCal().ok
        ? { ask: "Confirm kitchen access", reheat: "Only warming up", provided: "Meals provided", none: "No kitchen" }[
            known.kitchen
          ] || (known.trip ? "Full kitchen" : "")
        : "",
    home =
      known && nwCal().ok
        ? known.home
          ? `Home ${known.est ? "about " : ""}${lwHm(known.home)}`
          : known.trip
            ? ""
            : "At home"
        : "",
    what = mwMore(ctx).holidays.get(d) || (known?.trip ? mpClean(known.trip.name) : ""),
    unmarked = past && LM_MEALS.some((m) => lmvUnconfirmed(ctx.week.slots[`${d}.${m}`])),
    text = kitchen || home;
  const time = text
    ? `<button type="button" class="mgAt${known.kitchen === "ask" ? " ask" : ""}" data-lf="mgHomePop" data-d="${d}" title="${esc(known.why.join(" "))}" aria-label="${esc(`${lfDayText(d)}, ${text}. Open to correct it`)}">${esc(text)}</button>`
    : "";
  const all = unmarked
    ? `<button type="button" class="mwLink" data-once data-lf="lmvAte" data-d="${d}" title="Mark this day as eaten as planned">✓ Mark all as eaten</button>`
    : "";
  if (msOn() && !past)
    return `<button type="button" class="mwDay pickD${d === ctx.today ? " now" : ""}" role="rowheader" data-lf="msDay" data-d="${d}" title="Select or clear the whole day" aria-label="Select or clear ${esc(lfDayText(d))}"><span class="mwD"><b>${LF_WEEKDAYS[date.getDay()]}</b> ${date.getDate()}</span>${what ? `<span class="mwWhat">${esc(what)}</span>` : ""}${text ? `<span class="mwWhat">${esc(text)}</span>` : ""}</button>`;
  return `<div class="mwDay${d === ctx.today ? " now" : ""}${past ? " past" : ""}" role="rowheader"><span class="mwD"><b>${LF_WEEKDAYS[date.getDay()]}</b> ${date.getDate()}${d === ctx.today ? "<em>Today</em>" : ""}</span>${what ? `<span class="mwWhat" title="${esc(what)}">${esc(what)}</span>` : ""}${time}${all}</div>`;
}
function mwGridHtml(ctx) {
  const before = mgSesBar(ctx, (s) => s.d < ctx.mon),
    row = (d) =>
      `<div class="mwRow${d === ctx.today ? " now" : ""}${d < ctx.today ? " past" : ""}" role="row">${mwDayHtml(d, ctx)}${MS_MEALS.map((m) => mwCellHtml(`${d}.${m}`, ctx)).join("")}</div>`,
    head = (m) =>
      msOn()
        ? `<button type="button" role="columnheader" class="pickM" data-lf="msCol" data-m="${m}" title="Select or clear the whole column">${LMV_MEAL_NAMES[m] || "Snack"}</button>`
        : `<span role="columnheader">${LMV_MEAL_NAMES[m] || "Snack"}</span>`;
  return `${before ? `<div class="mgBefore">${before}</div>` : ""}<div class="mwGrid" role="table" aria-label="Meals of the week"><div class="mwRow mwHd" role="row"><span>Day</span>${MS_MEALS.map(head).join("")}</div>${lmvDays(ctx.mon).map(row).join("")}</div>`;
}
/* the week in one line, below it */
function mwFoot(ctx) {
  const c = mwCover(ctx),
    n = c.ate + c.plan + c.off + c.cal.length,
    cook = lmvDishes(ctx).filter((b) => !b.done).length,
    miss = mwMore(ctx).items.filter(lmvMissing).length,
    go = (tab, text) => `<button type="button" class="hmGo" data-lf="mgTab" data-tab="${tab}">${text}</button>`;
  return `<span class="mwSum">${c.all ? `<b>${n} of ${c.all}</b> meals planned` : "No meal planned yet"}</span>${go("prep", cook ? `${cook} to cook` : "Nothing to cook")}${go("prep", miss ? `${lfCount(miss, "ingredients")} missing` : "Nothing missing")}`;
}

/* ---------- the tab "Week" ---------- */
const mwPart = (title, body, action = "") => `<section class="mwPart"><h3>${title}${action}</h3>${body}</section>`;
const mwGo = (lf, label, data = {}) =>
  `<button type="button" class="hmGo" data-lf="${lf}"${lfData(data)}>${label}</button>`;
function mwWeekPanel(ctx) {
  const c = mwCover(ctx),
    { items } = mwMore(ctx),
    miss = items.filter(lmvMissing),
    listed = lmvListed(),
    there = miss.filter((x) => listed.has(x.key)).length,
    done = c.ate + c.plan + c.off + c.cal.length,
    over = lfAdd(ctx.mon, 6) < ctx.today;
  const bar = [
    ["ate", c.ate, "eaten"],
    ["plan", c.plan, "planned"],
    ["off", c.off, "skipped"],
    ["cal", c.cal.length, "in your calendar"],
    ["open", c.open.length + c.gone, over ? "not noted" : "open"],
  ].filter(([, n]) => n);
  const cover = !c.all ? '<p class="mwNone">Nothing is planned for this week yet.</p>' : `<p class="mwBig"><b>${done}</b> of ${c.all} meals planned</p><div class="mwBar" aria-hidden="true">${bar.map(([k, n]) => `<i class="mb-${k}" style="flex:${n}"></i>`).join("")}</div><p class="mwKey">${bar.map(([k, n, t]) => `<span><i class="mb-${k}"></i>${n} ${t}</span>`).join("")}</p>`;
  const open = c.open.length
    ? `<div class="mwOpen">${c.open
        .slice(0, 3)
        .map(
          (k) =>
            `<button type="button" class="tb" data-lf="lmvSlot" data-slot="${k}">${esc(mgWd(mpDayOf(k)))} ${mpOccOf(k)}</button>`,
        )
        .join("")}${c.open.length > 3 ? mwGo("mgOpen", `and ${c.open.length - 3} more`) : ""}</div>`
    : c.cal.length && !over
      ? `<div class="mwOpen">${c.cal.map((k) => `<button type="button" class="tb" data-lf="lmvSlot" data-slot="${k}">${esc(mgWd(mpDayOf(k)))} ${mpOccOf(k)}: ${esc(ctx.covered.get(k).name)}</button>`).join("")}</div>`
      : "";
  const buy = miss.length
    ? `<ul class="mwList">${miss
        .slice(0, 4)
        .map((x) => `<li><span>${esc(x.n)}</span><b>${esc(x.buy.map(mwQty).join(" + "))}</b></li>`)
        .join(
          "",
        )}</ul><p class="mwUnder">${miss.length > 4 ? mwGo("mgTab", `${miss.length - 4} more`, { tab: "prep" }) : ""}<span>${there === miss.length ? "All on your shopping list" : there ? `${there} of them on your shopping list` : "Not on your shopping list yet"}</span></p>`
    : `<p class="mwNone">${items.length ? "Everything for the planned meals is at home." : "Plan a meal to see what it needs."}</p>`;
  const tips = mwTips(ctx);
  return lfPanel("mwWeekP", {
    title: "Week at a glance",
    cls: "lfGrow mwPanel",
    body:
      (mg.d.status === "saved" && !over ? mgSavedHtml(mg.d) : "") +
      mwPart(
        over
          ? "This week is over"
          : c.open.length
            ? `${lfCount(c.open.length, "meals")} not planned yet`
            : c.cal.length
              ? `${lfCount(c.cal.length, "meals")} to confirm`
              : c.all
                ? "Every chosen meal is planned"
                : "Your meals",
        cover + open,
        !over && (c.open.length || !c.all) ? mwGo("mgOpen", "Plan") : "",
      ) +
      mwPart(
        miss.length ? `${lfCount(miss.length, "ingredients")} to buy` : "Shopping",
        buy,
        mwGo("wtTab", "Open Shopping", { page: "shopping" }),
      ) +
      (tips
        ? mwPart("Prepare ahead", `<ul class="mwTips">${tips}</ul>`, mwGo("mgTab", "Preparation", { tab: "prep" }))
        : ""),
  });
}
/* free portions, dishes that feed several days, evenings with little time */
function mwTips(ctx) {
  const out = [],
    tip = (r, title, text) =>
      out.push(`<li>${mwPic(r, "s")}<span><b>${esc(title)}</b><small>${esc(text)}</small></span></li>`);
  for (const b of [...ctx.batches.values()].filter(
    (x) => x.left && x.d && x.d <= lfAdd(ctx.mon, 6) && x.d >= lfAdd(ctx.mon, -7) && !lmvIsBreakfast(x),
  ))
    tip(
      mwRecipe(ctx, b.recipe),
      b.name,
      `${lfCount(b.left, "portions")} without a meal${b.frozen ? ", in the freezer" : b.done ? "" : ", once it is cooked"}`,
    );
  for (const b of lmvDishes(ctx).filter(
    (x) => !x.done && !x.left && x.d >= ctx.today && new Set(x.slots.map(mpDayOf)).size > 1,
  ))
    tip(
      mwRecipe(ctx, b.recipe),
      b.name,
      `Cook ${lmNumber(b.made)} portions on ${mgWd(b.d)}, eat again on ${mgDaysOf(b.slots.filter((k) => mpDayOf(k) !== b.d))}`,
    );
  return out.slice(0, 3).join("");
}

/* ---------- the tab "Preparation" ---------- */
/* one dish: drag it onto a meal to use a portion */
function mwDish(b, ctx) {
  const id = esc(b.id),
    r = mwRecipe(ctx, b.recipe),
    days = lmvDays(ctx.mon),
    n = b.done ? 0 : mwMore(ctx).miss.get(b.name) || 0,
    tid = !b.done && b.d === ctx.today && lmvTid(b.recipe);
  if (b.d && !days.includes(b.d)) days.push(b.d);
  const facts = [
    `<i class="${b.over ? "lmvWarn" : ""}">${b.over ? `${lfCount(b.over, "portions")} too few` : b.left ? `${lfNum(b.left)} of ${lfNum(b.made)} portions free` : `${lfCount(b.made, "portions")}, all planned`}</i>`,
    b.done ? "" : n ? `<i class="miss">${n} missing</i>` : '<i class="ok">All at home</i>',
  ];
  return `<div class="lmvBatch mwDish${b.done ? " cooked" : ""}" draggable="true" data-lmvdrag="b:${id}">${mwPic(r, "s")}<div class="mwT"><b>${esc(b.name)}</b><small>${facts.filter(Boolean).join("")}</small></div>${tid ? `<button type="button" class="tb lmvMini pri" data-lf="mgCookNow" data-id="${esc(tid)}">Cook</button>` : "<span></span>"}<button type="button" class="lfX" data-lf="lmvDrop" data-id="${id}" aria-label="Remove ${esc(b.name)}" title="Remove">×</button><div class="mwDo"><select class="lfSel" data-lfc="lmvDay" data-id="${id}" aria-label="Cooking day of ${esc(b.name)}">${lfOptions([["", "No day"], ...days.map((d) => [d, lfDayText(d)])], b.d || "")}</select><span class="lmvStep"><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="-1" aria-label="Fewer portions"${b.made <= 1 ? " disabled" : ""}>−</button><em>${esc(lfNum(b.made))}</em><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="1" aria-label="More portions">+</button></span><label class="lmvDone"><input type="checkbox" data-lfc="lmvCooked" data-id="${id}"${b.done ? " checked" : ""}>Cooked</label></div></div>`;
}
function mwPrepPanel(ctx) {
  const all = lmvDishes(ctx),
    todo = all.filter((b) => !b.done),
    done = all.filter((b) => b.done),
    bars = mgSesBar(ctx, (s) => s.d >= ctx.mon);
  const old = lmvEarlier(ctx);
  const body = `${bars ? `<div class="mgBars">${bars}</div>` : ""}${todo.map((b) => mwDish(b, ctx)).join("") || (bars ? "" : `<p class="mwNone pad">${done.length ? "Every dish of this week is cooked." : "Nothing to cook yet. The dishes stand here once meals are planned."}</p>`)}${
    done.length
      ? `<details class="mwDone" data-keep="mwDone"${done.some((b) => b.left) ? " open" : ""}><summary>Cooked · ${done.length}</summary>${done.map((b) => mwDish(b, ctx)).join("")}</details>`
      : ""
  }${old.length ? `<details class="mwDone" data-keep="mwOld" open><summary>Left from last week · ${old.length}</summary>${old.map((b) => mwDish(b, ctx)).join("")}</details>` : ""}`;
  const dishes = lfPanel("lmvCookP", {
    title: "Dishes to cook",
    sub: todo.length ? String(todo.length) : "",
    body,
    flush: true,
  });
  return `<div class="mwFlow" data-keep="mwPrep">${dishes}${mgCookPanel(ctx)}${lmvShopPanel(mgDraftShop(ctx) || ctx)}</div>`;
}

/* ---------- a chosen meal ---------- */
const mwOpen = () => mgBeside() && !mgShut();
function mwPanel(ctx) {
  if (mg.sel) return mwMealPanel(mg.sel, ctx);
  const r = mg.rec && mwRecipe(ctx, mg.rec);
  return r ? mwRecipePanel(r, ctx) : "";
}
const mwClose =
  '<button type="button" class="lfX" data-lf="mwClose" aria-label="Close" title="Back to the week">×</button>';
LF_ACT.mwClose = () => {
  mg.sel = mg.rec = "";
  mg.swap = false;
  mwCourseSlot = "";
  lfDraw();
};
function mwSelect(key) {
  mg.sel = key;
  mg.rec = "";
  mg.swap = false;
  mwCourseSlot = "";
  mg.slot = "";
  lfPopClose();
  lfDraw();
  const p = $("mwMealP")?.querySelector(".pnb");
  if (p) p.scrollTop = 0;
}
const mwFacts = (r) =>
  [
    lmvMinutes(r) === null ? "" : lmvMinutes(r) + " min",
    r.n?.kcal != null ? `${lfNum(r.n.kcal)} kcal` : "",
    r.n?.protein != null ? `${lfNum(r.n.protein)} g protein` : "",
  ]
    .filter(Boolean)
    .join(" · ");
function mwMealPanel(key, ctx) {
  const slot = ctx.week.slots[key] || lmvWeek(lmvWeekId(key.slice(0, 10))).slots[key],
    title = lmvSlotName(key);
  if (!slot || mg.swap)
    return lfPanel("mwMealP", { title, cls: "lfGrow mwPanel", actions: mwClose, body: mwFillHtml(key, ctx) });
  const k = esc(key),
    b = ctx.batches.get(slot.batch),
    r = b && mwRecipe(ctx, b.recipe),
    t = lmvSlotText(key, slot, ctx.batches),
    later = mpDayOf(key) > ctx.today,
    near = Math.abs(lfDiff(ctx.today, mpDayOf(key))) <= 1,
    tid = b && !b.done && near && lmvTid(b.recipe);
  const eat =
    slot.kind === "none" || later
      ? ""
      : `<button type="button" class="tb${slot.ok ? " on" : tid ? "" : " pri"}" data-once data-lf="lmvMark" data-slot="${k}" data-field="ok" aria-pressed="${!!slot.ok}">${slot.ok ? "✓ Eaten" : "Mark as eaten"}</button>`;
  const acts = `<div class="mwActs">${tid ? `<button type="button" class="tb pri" data-lf="mgCookNow" data-id="${esc(tid)}">Start cooking</button>` : ""}${eat}${r ? `<button type="button" class="tb" data-lf="lmvEdit" data-id="${esc(r.id)}">Recipe</button>` : ""}</div>`;
  const state = t.warn
    ? mgCap(t.warn)
    : t.kind === "Cook" || (mpLight(key) && b && !t.kind)
      ? b.done
        ? "Cooked"
        : later || mpDayOf(key) === ctx.today
          ? "To cook"
          : "Not marked as cooked"
      : b?.frozen
        ? "From the freezer"
        : b?.d
          ? `Leftovers from ${lfDayText(b.d)}`
          : MW_KINDS[slot.kind] || t.kind;
  const head = `${r ? mwPic(r, "wide") : ""}<div class="mwHead"><h3>${esc(lmvMealTitle(t.name, slot))}</h3><p>${esc([state, r && mwFacts(r)].filter(Boolean).join(" · "))}</p></div>`;
  const id = b && esc(b.id),
    portions = b
      ? `<div class="mwPor"><span><b>Portions</b><small>${b.left ? `${lfNum(b.left)} without a meal` : `for ${lfCount(b.planned, "meals")}`}</small></span><span class="lmvStep"><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="-1" aria-label="Fewer portions"${b.made <= 1 ? " disabled" : ""}>−</button><em>${esc(lfNum(b.made))}</em><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="1" aria-label="More portions">+</button></span></div>`
      : "";
  const ing =
    r && t.kind === "Cook" && !b.done && r.ing?.length
      ? mwPart("Ingredients", mwHaveHtml(mwHave(r, lmNumber(b.made), ctx)))
      : "";
  const courses = (slot.courses || []).length
    ? `<section class="mwCourses"><h4>Courses</h4><ul>${slot.courses
        .map((course, index) => {
          const servings = Math.max(1, lmNumber(course.portions) || 1);
          return `<li><b>${esc(course.name)}</b><span class="lmvStep"><button type="button" class="tb" data-lf="mwCourseBy" data-slot="${k}" data-index="${index}" data-by="-1" aria-label="Fewer portions of ${esc(course.name)}"${servings <= 1 ? " disabled" : ""}>−</button><em>${lfCount(servings, "portion")}</em><button type="button" class="tb" data-lf="mwCourseBy" data-slot="${k}" data-index="${index}" data-by="1" aria-label="More portions of ${esc(course.name)}">+</button></span><button type="button" class="lfX" data-lf="mwCourseOut" data-slot="${k}" data-index="${index}" aria-label="Remove ${esc(course.name)}">×</button></li>`;
        })
        .join("")}</ul></section>`
    : "";
  const bal =
    slot.kind === "none"
      ? ""
      : `<button type="button" class="tb${slot.bal ? " on" : ""}" data-once data-lf="lmvMark" data-slot="${k}" data-field="bal" aria-pressed="${!!slot.bal}" title="Counts for your own balance once the meal is eaten">Balanced</button>`;
  return lfPanel("mwMealP", {
    title,
    cls: "lfGrow mwPanel",
    actions: mwClose,
    body: head + acts + portions + courses + ing,
    foot: `<button type="button" class="tb" data-lf="mwSwap">Change meal</button>${["cook", "left"].includes(slot.kind) ? `<button type="button" class="tb" data-lf="mwAddCourse" data-slot="${k}">Add a course</button>` : ""}${bal}<span class="lfSp"></span><button type="button" class="tb dng" data-once data-lf="lmvClear" data-slot="${k}">Remove</button>`,
  });
}
LF_ACT.mwSwap = () => {
  mwCourseSlot = "";
  mg.swap = true;
  lfDraw();
};
LF_ACT.mwAddCourse = (b) => {
  mwCourseSlot = b.dataset.slot;
  mg.swap = true;
  lfDraw();
};
/* recipes and other ways to fill a meal, best first */
function mwFillHtml(key, ctx) {
  const k = esc(key),
    addingCourse = mwCourseSlot === key,
    day = mpDayOf(key),
    occ = mpOccOf(key),
    x = day >= ctx.today ? mgDay(day) : null,
    free = lmvFreeFor(key);
  const fits = mgFits(key).filter((f) => !f.no),
    list = (fits.length ? fits : ctx.recipes.filter((r) => mpCats(r).includes(mgCatOf(key))).map((r) => ({ r, why: [] })))
      .slice(0, 14)
      .map((f) => ({ ...f, n: mwHave(f.r, f.r.serves, ctx).filter((i) => i.state === "miss").length }))
      /* what needs less shopping first */
      .sort((a, b) => (a.fit?.tier || 0) - (b.fit?.tier || 0) || a.n - b.n)
      .slice(0, 6);
  const row = (lf, data, r, name, text) =>
    `<li><button type="button" class="mwOpt" data-once data-lf="${lf}"${lfData(data)}>${mwPic(r, "s")}<span><b>${esc(name)}</b><small>${text}</small></span><i aria-hidden="true">+</i></button></li>`;
  const home =
    addingCourse
      ? `<p class="mwLead">Choose another recipe as a course for ${esc(lmvSlotName(key))}.</p>`
      : x?.home && occ === "dinner"
      ? `<p class="mwLead">Home ${x.est ? "about " : ""}${lwHm(x.home)}. Recipes that fit your time come first.</p>`
      : "";
  const left = !addingCourse && free.length
    ? mwPart(
        "Portions still free",
        `<ul class="mwOpts">${free
          .slice(0, 3)
          .map((b) =>
            row(
              "mwTake",
              { slot: key, batch: b.id },
              mwRecipe(ctx, b.recipe),
              b.name,
              `${lfCount(b.left, "portions")} · ${esc(b.frozen ? "in the freezer" : lmvWhen(b, day))}`,
            ),
          )
          .join("")}</ul>`,
      )
    : "";
  const cook = list.length
    ? mwPart(
        addingCourse ? "Add a course" : "Suggestions",
        `<ul class="mwOpts">${list
          .map(({ r, n }) =>
            row(
              addingCourse ? "mwCourse" : "mwCook",
              { slot: key, id: r.id },
              r,
              r.name,
              `${r.food || lmvMinutes(r) === null ? "" : lmvMinutes(r) + " min · "}${n ? `<em class="miss">${n} missing</em>` : '<em class="ok">All at home</em>'}`,
            ),
          )
          .join("")}</ul>`,
        mwGo(addingCourse ? "mgCoursePick" : "mgPick", "All recipes", { slot: key }),
      )
    : '<p class="mwNone">No recipes yet. Add one under Recipes.</p>';
  const other = addingCourse ? "" : mwPart(
    "Something else",
    `<div class="mwKinds">${Object.entries({
      out: "Eating out",
      takeaway: "Takeaway",
      quick: "Quick meal",
      none: "Skip",
    })
      .map(
        ([v, label]) =>
          `<button type="button" class="tb" data-once data-lf="lmvKind" data-slot="${k}" data-kind="${v}">${label}</button>`,
      )
      .join("")}</div>`,
  );
  return home + left + cook + other;
}
LF_ACT.mwTake = async (b) => {
  mg.swap = false;
  await lmvAssign(b.dataset.batch, b.dataset.slot);
};
LF_ACT.mwCook = async (b) => {
  mg.swap = false;
  mwCourseSlot = "";
  const r = lmvRecipes().find((x) => x.id === b.dataset.id);
  await lmvCook(b.dataset.id, r?.serves || 2, b.dataset.slot);
};
LF_ACT.mwCourse = async (b) => {
  const key = b.dataset.slot,
    recipe = lmvRecipes().find((x) => x.id === b.dataset.id);
  mg.swap = false;
  mwCourseSlot = "";
  if (!recipe) return;
  await lmvDo(
    () =>
      lmvChange(lmvWeekId(mpDayOf(key)), (week) => {
        const slot = week.slots[key];
        if (!slot || (slot.courses || []).some((course) => course.recipe === recipe.id) || lmvBatches().get(slot.batch)?.recipe === recipe.id) return null;
        const portions = Math.max(1, lmNumber(slot.n) || lmNumber(mgPrefs().people) || recipe.serves || 2);
        week.slots[key] = {
          ...slot,
          courses: [...(slot.courses || []), { recipe: recipe.id, name: recipe.name, portions }],
        };
        return ["slots"];
      }),
    `${recipe.name} added to ${lmvSlotName(key)}`,
  );
};
LF_ACT.mwCourseBy = (b) =>
  lmvDo(
    () =>
      lmvChange(lmvWeekId(mpDayOf(b.dataset.slot)), (week) => {
        const course = week.slots[b.dataset.slot]?.courses?.[+b.dataset.index];
        if (!course) return null;
        const current = lmNumber(course.portions) ?? lmNumber(week.slots[b.dataset.slot].n) ?? lmNumber(mgPrefs().people) ?? 1;
        course.portions = Math.max(1, current + +b.dataset.by);
        return ["slots"];
      }),
    "Course portions changed",
  );
LF_ACT.mwCourseOut = (b) =>
  lmvDo(
    () =>
      lmvChange(lmvWeekId(mpDayOf(b.dataset.slot)), (week) => {
        const slot = week.slots[b.dataset.slot],
          courses = slot?.courses || [];
        if (!courses[+b.dataset.index]) return null;
        slot.courses = courses.filter((_, index) => index !== +b.dataset.index);
        if (!slot.courses.length) delete slot.courses;
        return ["slots"];
      }),
    "Course removed",
  );

/* ---------- a chosen recipe ---------- */
function mwRecipePanel(r, ctx) {
  const n = mg.recN || r.serves || 2,
    open = [0, 7]
      .flatMap((by) => lmvDays(lfAdd(ctx.mon, by)))
      .filter((d) => d >= ctx.today)
      .flatMap((d) => ["dinner", "lunch", "breakfast", "snack"].map((m) => `${d}.${m}`))
      .filter((k) => mpCats(r).includes(mgCatOf(k)) && !msSaved(k) && !(mgOn() && mg.d.plan[k])),
    have = mwHave(r, n, ctx),
    miss = have.filter((x) => x.state === "miss").length;
  const add = open.length
    ? `<div class="mwAdd"><label class="mgPl"><span>Meal</span><select class="lfSel" id="mwTo">${lfOptions(
        open.map((k) => [k, lmvSlotName(k)]),
        open[0],
      )}</select></label><button type="button" class="tb pri" data-once data-lf="mwPlan" data-id="${esc(r.id)}">Add to plan</button></div>`
    : '<p class="mwNone">Every meal of these two weeks is planned.</p>';
  return lfPanel("mwMealP", {
    title: "Recipe",
    cls: "lfGrow mwPanel",
    actions: `<button type="button" class="tb" data-lf="lmvOpen" data-id="${esc(r.id)}">Open in Recipes</button>${mwClose}`,
    body: `${mwPic(r, "wide")}<div class="mwHead"><h3>${esc(r.name)}</h3><p>${esc(mwFacts(r))}</p></div>${add}<div class="mwPor"><span><b>Portions</b><small>${miss ? `${lfCount(miss, "ingredients")} missing` : "everything is at home"}</small></span><span class="lmvStep"><button type="button" class="tb" data-lf="mwPortions" data-by="-1" aria-label="Fewer portions"${n <= 1 ? " disabled" : ""}>−</button><em>${esc(lfNum(n))}</em><button type="button" class="tb" data-lf="mwPortions" data-by="1" aria-label="More portions">+</button></span></div>${mwPart("Ingredients", mwHaveHtml(have))}${mwPart("Suggested as", `<div class="mgRow">${[["breakfast", "Breakfast"], ["cooked", "Cooked meal"], ["snack", "Snack"]].map(([v, label]) => mgSwitch("mwCat", label, mpCats(r).includes(v), { id: r.id, v })).join("")}</div>`)}`,
  });
}
/* what a recipe is suggested for: found out from its tags and name until somebody says it here */
LF_ACT.mwCat = async (b) => {
  const { id, v } = b.dataset,
    p = mgPrefs(),
    now = mpCats(mgRecipes(p).find((r) => r.id === id) || {}),
    cats = now.includes(v) ? now.filter((c) => c !== v) : [...now, v];
  if (!cats.length) return toast("A recipe needs at least one kind of meal.");
  await mgPrefSave({ recipes: { ...p.recipes, [id]: { ...p.recipes[id], cats } } });
  lfDraw();
};
LF_ACT.lmvOpen = (b) => lmvOpenRecipe(b.dataset.id);
LF_ACT.mwPortions = (b) => {
  mg.recN = Math.max(1, (mg.recN || lmvRecipes().find((x) => x.id === mg.rec)?.serves || 2) + +b.dataset.by);
  lfDraw();
};
LF_ACT.mwPlan = async (b) => {
  const key = $("mwTo").value,
    n = mg.recN,
    r = mgRecipes().find((x) => x.id === b.dataset.id);
  if (!r) return;
  mg.rec = "";
  mg.recN = 0;
  if (mgOn() && lmvDays(mg.mon).includes(mpDayOf(key)))
    return mgDo((d) => {
      mgPut(d, key, r);
      if (n > mgPpl(d, key)) d.more = { ...d.more, [d.plan[key].batch]: n };
    });
  mg.sel = lmvDays(mg.mon).includes(mpDayOf(key)) ? key : "";
  await lmvCook(r.id, n || r.serves || 2, key);
};

/* ---------- moving a planned meal ---------- */
/* A saved meal goes to an empty place of the same week. A dish that is cooked for it is cooked on the new day */
function mwMove(from, to) {
  if (from === to) return;
  const id = lmvWeekId(mpDayOf(from)),
    w = lmvWeek(id),
    slot = w.slots[from],
    b = lmvBatches().get(slot?.batch),
    day = mpDayOf(to);
  if (!slot || !b) return;
  if (lmvWeekId(day) !== id) return toast("Meals can be moved within one week.");
  if (w.slots[to]) return toast(`${lmvSlotName(to)} is planned already. Remove that meal first.`);
  if (day < lfToday()) return toast("That day has passed.");
  const cook = slot.kind === "cook" && !b.done && !!w.batches[b.id],
    rest = b.slots.filter((k) => k !== from);
  if (cook && rest.some((k) => mpDayOf(k) < day)) return toast(`${b.name} is eaten before that day too.`);
  if (!cook && b.d && day < b.d) return toast(`${b.name} is cooked on ${lfDayText(b.d)}, after this meal.`);
  return lmvDo(
    () =>
      lmvChange(id, (x) => {
        if (!x.slots[from] || x.slots[to]) return null;
        x.slots[to] = x.slots[from];
        delete x.slots[from];
        if (!cook) return ["slots"];
        x.batches[b.id] = { ...x.batches[b.id], d: day };
        return ["slots", "batches"];
      }),
    `${b.name} moved to ${lmvSlotName(to)}`,
  );
}
