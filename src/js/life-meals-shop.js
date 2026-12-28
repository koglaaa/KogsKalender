/* ---- Meals view: cooking this week, and what is missing for it ---- */

/* ---------- cooking this week ---------- */
function lmvBatchRow(b, days) {
  const id = esc(b.id),
    dayOpts = [["", "No day"], ...days.map((d) => [d, lfDayText(d)])];
  if (b.d && !days.includes(b.d)) dayOpts.push([b.d, lfDayText(b.d)]);
  const day = !b.d
    ? ""
    : b.done
      ? `cooked ${lfDayText(b.d)} · `
      : b.d >= lfToday()
        ? `to cook ${lfDayText(b.d)} · `
        : "not marked cooked · ";
  const assigned = `${day}${b.planned} of ${lmNumber(b.made)} assigned`;
  const cooked = b.origin !== "stock",
    done = cooked
      ? `<label class="lmvDone"><input type="checkbox" data-lfc="lmvCooked" data-id="${id}"${b.done ? " checked" : ""}>cooked</label>`
      : '<span class="lmvDone">Ready at home</span>';
  return `<div class="lmvBatch${b.done ? " cooked" : ""}" draggable="true" data-lmvdrag="b:${id}"><b title="${esc(b.name)}">${esc(b.name)}</b><span class="lmvStep"><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="-1" aria-label="Fewer portions"${b.made <= 1 ? " disabled" : ""}>−</button><em>${esc(lfNum(b.made))}</em><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="1" aria-label="More portions">+</button></span><select class="lfSel" data-lfc="lmvDay" data-id="${id}" aria-label="Cooking day of ${esc(b.name)}">${lfOptions(dayOpts, b.d || "")}</select><span class="lmvAs${b.over ? " lmvWarn" : ""}">${b.over ? `${b.over} more than made` : assigned}</span>${done}<button type="button" class="lfX" data-lf="lmvDrop" data-id="${id}" aria-label="Remove ${esc(b.name)}" title="Remove">×</button></div>`;
}
/* portions of earlier weeks that are still free */
function lmvEarlier(ctx) {
  const mine = ctx.week.batches;
  return [...ctx.batches.values()].filter(
    (b) => !mine[b.id] && b.left && b.d && b.d < ctx.mon && lfDiff(b.d, ctx.mon) <= 7,
  );
}
/* the dishes of the shown week */
const lmvDishes = (ctx) =>
  [...ctx.batches.values()]
    /* also what is cooked in these days for the week after; breakfast is a routine and stands in the week only */
    .filter((b) => (ctx.week.batches[b.id] || (b.d >= ctx.mon && b.d <= lfAdd(ctx.mon, 6))) && !lmvIsBreakfast(b))
    .sort((a, b) => String(a.d || "9").localeCompare(String(b.d || "9")) || a.name.localeCompare(b.name));
function lmvCookPanel(ctx) {
  const own = lmvDishes(ctx);
  const rows = own.map((b) => lmvBatchRow(b, lmvDays())).join("");
  const earlier = lmvEarlier(ctx)
    .map(
      (b) =>
        `<span class="lmvLeft" draggable="true" data-lmvdrag="b:${esc(b.id)}"><b>${esc(b.name)}</b> ${lfCount(b.left, "portions")} free · ${esc(lmvWhen(b, lfToday() > ctx.mon ? lfToday() : ctx.mon))}</span>`,
    )
    .join("");
  const bars = mgSesBar(ctx, (s) => s.d >= ctx.mon);
  const body =
    (bars ? `<div class="mgBars">${bars}</div>` : "") +
    (rows ||
      (bars || mgOn()
        ? ""
        : `<div class="lfNone"><p>Nothing to cook yet. Click an empty meal, or drag a recipe onto a day.</p></div>`)) +
    (earlier
      ? `<div class="lmvEarlier"><span class="lmvSec">Left from last week, drag onto a meal</span>${earlier}</div>`
      : "");
  /* a panel without anything to say would only take the room */
  if (!body) return "";
  const open = lmvOpenSlots(ctx.mon).filter((k) => !(mgOn() && mg.d.plan[k])).length;
  return lfPanel("lmvCookP", {
    title: "Cooking this week",
    sub: own.length ? "Drag a dish onto a meal to use a portion" : "",
    actions: open ? `<span class="lmvCount">${lfCount(open, "meals")} to plan</span>` : "",
    body,
    cls: rows ? "lfGrow" : "",
    flush: true,
  });
}
/* changes one batch of the shown week */
const lmvBatch = (batchId, fields, text) =>
  lmvDo(
    () =>
      lmvChange(lmvBatches().get(batchId)?.doc || lmvShown(), (w) => {
        const b = w.batches[batchId];
        if (!b) return null;
        w.batches[batchId] = { ...b, ...(typeof fields === "function" ? fields(b) : fields) };
        return ["batches"];
      }),
    text,
  );
const lmvNameOf = (batchId) => lmvBatches().get(batchId)?.name || "Dish";
LF_ACT.lmvPortions = (b) =>
  lmvBatch(
    b.dataset.id,
    (x) => ({ portions: Math.max(1, (lmNumber(x.portions) || 0) + +b.dataset.by) }),
    `${lmvNameOf(b.dataset.id)}: portions changed`,
  );
LF_ACT.lmvDay = (f) =>
  lmvBatch(f.dataset.id, { d: f.value || null }, `${lmvNameOf(f.dataset.id)}: cooking day changed`);
LF_ACT.lmvCooked = (f) => {
  const batch = lmvBatches().get(f.dataset.id);
  if (!batch || batch.origin === "stock") return;
  return lmvBatch(
    f.dataset.id,
    (x) => {
      const next = { ...x, done: f.checked };
      if (f.checked) {
        next.origin = "cooked";
        next.completedAt = lfToday();
      } else {
        delete next.completedAt;
        if (next.origin === "cooked") delete next.origin;
      }
      return next;
    },
    `${lmvNameOf(f.dataset.id)}: ${f.checked ? "cooked" : "not cooked yet"}`,
  );
};
/* the batch and every meal that was to use it */
LF_ACT.lmvDrop = (b) => {
  const id = b.dataset.id,
    name = lmvNameOf(id),
    block = lmvWeeks().some((w) => w.batches?.[id]?.eventId);
  return lmvDo(
    () => {
      const changes = {};
      for (const w of lmvWeeks())
        Object.assign(
          changes,
          lmvChange(w.id, (week) => {
            const keys = [];
            for (const [k, s] of Object.entries(week.slots))
              if (s?.batch === id) (delete week.slots[k], (keys[0] = "slots"));
            if (week.batches[id]) (delete week.batches[id], keys.push("batches"));
            return keys.length ? keys : null;
          }),
        );
      return changes;
    },
    `${name} removed from cooking${block ? ". Its block stays in your calendar" : ""}`,
  );
};

/* ---------- what the week still needs ---------- */
/* The shopping list itself is in Morrow Table: what is missing here goes there with one click, and what is bought there
   comes back as stock. */
const lmvAmounts = (list) => list.map((a) => lmQty(a)).join(" + ");
const lmvMissing = (item) => item.buy.length > 0 && !item.bought;
/* names on the shopping list of Morrow Table, as keys */
const lmvListed = () => new Set((wtFood()?.shop || []).map((x) => lmKey(x.name)));
/* What somebody has put on the list by hand is not asked for a second time, as long as it is enough: a line without an
   amount, or one with at least what the week needs. A line that a plan has sent never counts, it belongs to its week.
   After the first sending the week remembers which needs were left to such lines (list.skip) */
function lmvIsOnList(week, item) {
  if (week.list && !(week.list.skip || []).includes(item.key)) return false;
  const own = (wtFood()?.shop || []).filter((x) => !x.checked && !x.week && lmKey(x.name) === item.key);
  return own.some((x) => x.q == null || item.buy.every((a) => a.q !== null && LMV_UNITS[a.u] === x.u && x.q >= a.q));
}
function lmvItemHtml(item, listed, preview) {
  const k = esc(item.key),
    missing = lmvMissing(item),
    why = item.ticked ? "you have it" : item.bought ? "bought" : "in stock",
    tip = item.from.length ? "For " + item.from.join(", ") : "Added by hand";
  const ask =
    item.uncertain && missing
      ? `<small class="lmvCheck">Check: ${esc(item.stock.map((s) => lmQty(s) + (s.at && s.at !== lfToday() ? " from " + lfDM(s.at) : " at home")).join(", "))}</small>`
      : "";
  const drop =
    !preview && item.extra && !item.from.length
      ? `<button type="button" class="lfX" data-lf="lmvUnextra" data-key="${k}" aria-label="Remove ${esc(item.n)}" title="Remove">×</button>`
      : "";
  const have =
    !preview && (missing || item.ticked)
      ? `<button type="button" class="tb lmvMini" data-lf="lmvHave" data-key="${k}" aria-label="${esc(item.n)}: ${item.ticked ? "needed after all" : "I have it"}">${item.ticked ? "Needed" : "Have it"}</button>`
      : "";
  return `<li class="lmvItem${missing ? "" : " own"}"><span data-tip="${esc(tip)}"><b>${esc(item.n)}</b>${ask}</span><em>${esc(missing ? lmvAmounts(item.buy) : why)}</em>${
    missing && listed.has(item.key) ? '<i class="lmvOn">on Shopping</i>' : ""
  }${have}${drop}</li>`;
}
function lmvPantryHtml() {
  const rows = Object.entries(lmvOwnStock())
    .filter(([, x]) => x)
    .map(
      ([key, x]) =>
        `<li><span>${esc(x.n || key)}</span><em>${esc(x.q == null ? "some" : lmQty(x))}${x.at ? " · " + lfDM(x.at) : ""}</em><button type="button" class="lfX" data-lf="lmvGone" data-key="${esc(key)}" aria-label="Remove ${esc(x.n || key)}">×</button></li>`,
    )
    .join("");
  return rows
    ? `<details class="lmvPantry" data-keep="lmvPantry"><summary>Noted here before Morrow Table had a pantry</summary><ul>${rows}</ul></details>`
    : "";
}
function lmvShopData(week) {
  return lmShopping(week, lmvRecipes(), lmvPantry(week.id));
}
/* ---------- the list in Morrow Table ----------
   Morrow says everything a week needs, Morrow Table makes its list fit it and answers with what it has changed
   ({added, changed, removed}, op "shop.plan" there). So sending twice, or again after a lost answer, adds nothing twice, own
   lines and own amounts stay, and what was bought is not asked for again. Only an answer counts as done:
   week.list = {at, n}.
     lmvNeeds(week)              the needs as Morrow Table takes them
     lmvSendList(weekId)         → the answer; throws when there was none
     lmvListState(week)          what would change, {sig, state: "ask"|"ok"|"off", res}; asks in the background */
const LMV_UNITS = {
  g: "g",
  ml: "ml",
  pcs: "pc",
  pack: "pack",
  can: "pack",
  bunch: "pc",
  cup: "cup",
  clove: "clove",
  pinch: "pinch",
  slice: "slice",
};
function lmvNeeds(week) {
  /* what a demo dish needs stays here: Shopping is shared with other devices */
  return lmvShopData(dmStrip(week)).flatMap((g) =>
    g.items
      .filter((x) => lmvMissing(x) && !lmvIsOnList(week, x))
      .flatMap((x) =>
        /* two amounts that cannot be added up are two lines; one that Morrow Table cannot count goes without its number */
        x.buy.map((a) => {
          const u = a.q === null ? null : LMV_UNITS[a.u] || null,
            used = u ? x.used?.find((y) => y.q !== null && y.u === a.u)?.q || 0 : 0;
          return { key: `${x.key}|${a.q === null ? "" : a.u}`, name: x.n, q: u ? a.q : null, u, need: x.from, used };
        }),
      ),
  );
}
const lmvAskList = (week, dry) => wtAsk("shop", { plan: week.id.slice(4), items: lmvNeeds(week), dry });
async function lmvSendList(weekId) {
  /* what is at home may have changed a second ago */
  await wtFreshFood();
  const week = lmvWeek(weekId),
    skip = lmvShopData(dmStrip(week)).flatMap((g) =>
      g.items.filter((x) => lmvMissing(x) && lmvIsOnList(week, x)).map((x) => x.key),
    ),
    n = lmvNeeds(week).length,
    res = await lmvAskList(week, false);
  await lmvWrite(() => ({ [weekId]: { list: { at: Date.now(), n, ...(skip.length && { skip }) } } }));
  await wtFreshFood();
  return res;
}
let lmvAsked = { sig: "", state: "", res: null };
function lmvListState(week) {
  const sig = JSON.stringify([week.id, lmvNeeds(week), wtFood()?.shop]);
  if (lmvAsked.sig !== sig && !isPhone()) {
    const mine = (lmvAsked = {
      sig,
      state: "ask",
      res: lmvAsked.res && lmvAsked.id === week.id ? lmvAsked.res : null,
      id: week.id,
    });
    lmvAskList(week, true)
      .then((res) => Object.assign(mine, { state: "ok", res }))
      .catch((e) => Object.assign(mine, { state: "off", res: null, code: e?.code }))
      .then(() => lmvAsked === mine && lfCurrentView()?.id === "meals" && !typingIn() && lfDraw());
  }
  return lmvAsked.sig === sig ? lmvAsked : { state: "off", res: null };
}
const lmvChanges = (res) => (res ? res.added + res.changed + res.removed : 0);
/* "3 added, 1 changed" */
const lmvResText = (r) =>
  [r.added && `${r.added} added`, r.changed && `${r.changed} changed`, r.removed && `${r.removed} removed`]
    .filter(Boolean)
    .join(", ");
function lmvShopPanel(ctx) {
  const groups = lmvShopData(ctx.week),
    listed = lmvListed(),
    all = groups.flatMap((g) => g.items),
    missing = all.filter(lmvMissing),
    rest = all.filter((x) => !lmvMissing(x)),
    sent = ctx.week.list;
  const list = groups
    .map((g) => [g.aisle, g.items.filter(lmvMissing)])
    .filter(([, items]) => items.length)
    .map(
      ([aisle, items]) =>
        `<section><h5>${esc(aisle)}</h5><ul>${items.map((x) => lmvItemHtml(x, listed, ctx.preview)).join("")}</ul></section>`,
    )
    .join("");
  const none = all.length
    ? "Everything for this week is at home."
    : "Pick a dish for a day, and what is missing for it stands here.";
  const body =
    ((list && `<div class="lmvCols">${list}</div>`) || `<div class="lfNone"><p>${none}</p></div>`) +
    (rest.length
      ? `<details class="lmvPantry" data-keep="lmvRest"><summary>At home or bought (${rest.length})</summary><ul>${rest.map((x) => lmvItemHtml(x, listed, ctx.preview)).join("")}</ul></details>`
      : "") +
    lmvPantryHtml() +
    mgStaplesHtml(ctx);
  return lfPanel("lmvShopP", {
    title: ctx.preview ? "Missing for your draft" : "Missing for this week",
    sub: missing.length ? lfCount(missing.length, "items") : "",
    actions:
      missing.length && !ctx.preview
        ? `<button type="button" class="tb" data-lf="lmvCopy" title="Copy the list as text">Copy</button>`
        : "",
    body,
    foot: missing.length || (sent && !ctx.preview) ? lmvShopFoot(ctx) : "",
    cls: `${all.length ? "lfGrow " : ""}lmvShop`,
    flush: true,
  });
}
function lmvShopFoot(ctx) {
  if (ctx.preview)
    return `<span class="lfQuiet">Goes on your shopping list when you save the plan.</span><span class="lfSp"></span><button type="button" class="tb" data-lf="wtTab" data-page="shopping">Open Shopping</button>`;
  const now = lmvListState(ctx.week),
    k = lmvChanges(now.res),
    sent = ctx.week.list;
  const there = !sent && !lmvNeeds(ctx.week).length;
  const text = lmvSending
      ? "Updating the list …"
      : there
        ? "All of it is on your shopping list already."
        : now.state === "off" && !isPhone()
          ? "Morrow Table did not answer yet."
          : !k && now.res
            ? "Your shopping list is up to date."
            : sent && now.res
              ? `Your plan changed: ${lmvResText(now.res)}.`
              : "",
    label = sent
      ? "Update shopping list"
      : `Put ${lfCount(now.res?.added || lmvNeeds(ctx.week).length, "items")} on the shopping list`;
  const send =
    !there && (k || !now.res)
      ? `<button type="button" class="tb pri" data-lf="lmvSend"${lmvSending ? " disabled" : ""}>${label}</button>`
      : "";
  return `<span class="lfQuiet" role="status">${text}</span><span class="lfSp"></span>${send || `<button type="button" class="tb" data-lf="wtTab" data-page="shopping">Open Shopping</button>`}`;
}
let lmvSending = false;
LF_ACT.lmvSend = async () => {
  if (lmvSending) return;
  lmvSending = true;
  lfDraw();
  try {
    const r = await lmvSendList(lmvShown());
    toast(lmvChanges(r) ? `Shopping list: ${lmvResText(r)}` : "Your shopping list is up to date already.");
  } catch (e) {
    console.error(e);
    toast(
      "Morrow Table did not answer, so the list may not be changed. Try again: nothing is added twice.",
      null,
      8000,
    );
  }
  lmvSending = false;
  lfDraw();
};
/* single things for the list that belong to no plan */
const lmvTell = (list) =>
  list.length &&
  wtTell({
    say: "add",
    items: list.map((n) => ({
      name: n,
      foodId: null,
      q: null,
      u: null,
      aisle: "",
      need: ["always at home"],
      src: "me",
    })),
  });
const lmvShown = () => lmvWeekId(lmvMonday());
const lmvItem = (key) =>
  lmvShopData(lmvWeek(lmvShown()))
    .flatMap((g) => g.items)
    .find((i) => i.key === key);
/* changes the pantry items; edit(items) returns false when there is nothing to do */
function lmvStockChange(edit) {
  const items = { ...lmvOwnStock() };
  return edit(items) === false ? null : { _mp: { items } };
}
LF_ACT.lmvHave = (b) => {
  const key = b.dataset.key,
    item = lmvItem(key);
  if (!item) return;
  return lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        if (item.ticked) delete w.have[key];
        else w.have[key] = true;
        return ["have"];
      }),
    `${item.n}: ${item.ticked ? "needed after all" : "you have it"}`,
  );
};
/* pantry entries are matched by name, whatever key they were stored under */
const lmvStockKeys = (items, key) => Object.keys(items).filter((k) => items[k] && lmKey(items[k].n || k) === key);
LF_ACT.lmvGone = (b) =>
  lmvDo(
    () =>
      lmvStockChange((items) => {
        for (const k of lmvStockKeys(items, b.dataset.key)) delete items[k];
      }),
    "Removed from the pantry",
  );
LF_ACT.lmvUnextra = (b) =>
  lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        w.extra = w.extra.filter((x) => lmKey(x.n) !== b.dataset.key);
        return ["extra"];
      }),
    "Removed from the list",
  );
/* what is still to buy, by aisle */
function lmvShopText() {
  const groups = lmvShopData(lmvWeek(lmvShown()));
  const blocks = groups
    .map((g) => {
      const lines = g.items
        .filter((i) => i.buy.length && !i.bought)
        .map((i) => `- ${i.n}${i.buy.some((a) => a.q !== null) ? ": " + lmvAmounts(i.buy) : ""}`);
      return lines.length ? g.aisle[0].toUpperCase() + g.aisle.slice(1) + "\n" + lines.join("\n") : "";
    })
    .filter(Boolean);
  return [`Shopping ${lmvWeekLabel(lmvMonday())}`, ...blocks].join("\n\n");
}
LF_ACT.lmvCopy = async () => {
  const text = lmvShopText();
  try {
    await navigator.clipboard.writeText(text);
    toast("Shopping list copied");
  } catch (e) {
    console.error(e);
    const d = lfDlg("lmvCopyDlg", {
      title: "Copy the list",
      sub: "Copying is blocked here. Press Ctrl+C or Cmd+C.",
      cls: "small",
      body: `<textarea class="lmvCopyT" rows="14" readonly aria-label="Shopping list">${esc(text)}</textarea>`,
    });
    d.querySelector("textarea").select();
  }
};
