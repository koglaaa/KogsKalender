/* ---- Workspace: Today, the page that shows the day, the week ahead and the products at one glance ----
   Three columns: the day (this file), the outlook (ws-today-week.js) and food, training and money (ws-today-side.js).
   Unknown is never shown as nothing: a calendar that was not read and food without a copy each say so.

   THE PAGE FITS THE WINDOW AND STANDS STILL. On a computer each card has a fixed place in the grid (HM_COLS), so nothing
   that happens inside one moves another. Rows that may give way carry data-h, a number: when a card is too low for its
   rows, hmFit() hides the one with the highest number first. Nothing disappears silently: the card then shows "+3", which
   opens the whole list. Rows that are no entry of their own (free time, a heading) carry data-q and are not counted.
     A CARD   hmCard(id, {title, product, act, sub, right, body, foot, cls}); act: {lf, …data} of a click on its heading.
              Only a card whose content changed is drawn again (hmDraw).
     TIME     hmT(min) → "1h 25m", the short form of this page */
const HM_COLS = [
  { cards: ["agenda"], w: 38 },
  { cards: ["ahead", "goals", "due"], w: 31 },
  { cards: ["food", "training", "money"], w: 31 },
];
/* the height of a card in its column: "Next 7 days" and Table end on one line. The rest of the column shares what is left */
const HM_ROWS = { agenda: "1fr", ahead: "var(--hTop)", goals: "var(--hGoals)", due: "var(--hDue)", food: "var(--hTop)", training: "var(--hmTrain)", money: "1fr" };
/* without a card below that takes the rest, the upper one gets it */
const hmRowsOf = (ids) => ids.map((id) => `minmax(0,${HM_ROWS[id] === "var(--hTop)" && !ids.some((x) => ["goals", "due", "money"].includes(x)) ? "1fr" : HM_ROWS[id]})`).join(" ");
const HM_I = {
  play: '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>',
  pause: '<path d="M8.500 6v12M15.500 6v12" stroke-width="2.600"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  move: '<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M10 13l3 2-3 2"/>',
  flag: '<path d="M6 21V4M6 4.500h11.500l-2.500 4 2.500 4H6"/>',
  warn: '<path d="M12 4l9 15.500H3zM12 10v4.500M12 17v.200"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4"/>',
  spark: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M12 9.500l1 1.500 1.500 1-1.500 1-1 1.500-1-1.500-1.500-1 1.500-1z"/>',
  goal: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>',
  full: '<path d="M4 20V11M10 20V7M16 20V4M21 20H3"/>',
  back: '<path d="M9 7L4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2"/>',
  eye: '<path d="M2.500 12s3.500-6.500 9.500-6.500S21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  cart: '<path d="M3 4.500h2.500l2 11h10.500l2-8H6.200M9 19.500v.200M17 19.500v.200"/>',
  enter: '<path d="M19 6v6H6M10 8l-4 4 4 4"/>',
  bowl: '<path d="M3.500 11.500h17a8.500 8.500 0 0 1-5.500 8h-6a8.500 8.500 0 0 1-5.500-8zM8 8c-1-1.500 1-2.500 0-4M12 8c-1-1.500 1-2.500 0-4M16 8c-1-1.500 1-2.500 0-4"/>',
};
const hmI = (name, size = 16) => `<svg class="hmI" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HM_I[name]}</svg>`;
const hmT = (min) => {
  const m = Math.max(0, Math.round(min)),
    h = Math.floor(m / 60);
  return !h ? `${m}m` : m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
};

/* ---------- layout ---------- */
const wsCardList = () => [...WS_CARDS].sort((a, b) => a.order - b.order);
const wsShown = () => {
  const hidden = wsSet().cards;
  return wsCardList().filter((c) => hidden[c.id] !== false && c.need());
};
function hmCard(id, { title, product = "", act = null, sub = "", right = "", body = "", foot = "", cls = "" }) {
  const name = `<b role="heading" aria-level="2">${esc(title)}</b>`,
    tile = product ? wsTile(product) : "",
    { lf, ...data } = act || {};
  const head = act ? `<button type="button" class="hmT" data-lf="${lf}"${lfData(data)}>${tile}${name}<span aria-hidden="true">›</span></button>` : `<span class="hmT">${tile}${name}</span>`;
  return { id, cls, html: `<div class="hmH">${head}${sub ? `<small>${sub}</small>` : ""}<span class="hmR"><button type="button" class="hmMore" data-lf="hmMore" data-id="${id}" hidden></button>${right}</span></div><div class="hmB">${body}</div>${foot}` };
}
function hmHeadHtml(now) {
  const n = lfNiGoals().length ? lfNiNow().list.length : 0,
    date = now.toLocaleDateString("en-GB", isPhone() ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "long", day: "numeric", month: "long" });
  const ask = `<form class="wsAskQ hmAsk" id="wsQuick">${hmI("spark", 17)}<input id="wsQuickQ" autocomplete="off" placeholder="Ask Guide or quickly add something…" aria-label="Ask Guide or add something"><kbd aria-hidden="true">/</kbd><button type="submit" aria-label="Send to Guide" title="Send to Guide">${hmI("enter", 15)}</button></form>`;
  const ins = `<button type="button" class="tb hmBell" data-lf="insAll" title="Insights: suggestions, what you snoozed, and notifications" aria-label="Insights${n ? `, ${n} new` : ""}">${hmI("bell", 18)}${n ? `<i>${n}</i>` : ""}</button>`;
  return wsHeadHtml({ title: date, note: `Week ${isoWeek(now)}`, mid: ask, acts: `${ins}<button type="button" class="tb pri" data-lf="wsNew" title="New task (n)">New task</button>`, cls: "hmHead" });
}
const hmBriefHtml = (now) => `<p>${hmBrief(now).map(({ t, act: { lf, ...data } = {} }) => (lf ? `<button type="button" data-lf="${lf}"${lfData(data)}>${esc(t)}</button>` : `<span>${esc(t)}</span>`)).join('<i aria-hidden="true">·</i>')}</p>${pvOn ? `<button type="button" class="hmPv" data-lf="pvOff" title="Made-up data. Your own data is untouched and comes back when you leave.">Example data<b>Exit</b></button>` : ""}`;
/* draws what changed: the head, the line below it, and each card for itself */
function hmDraw(el) {
  const now = new Date(),
    cards = new Map(wsShown().map((c) => [c.id, c])),
    cols = HM_COLS.map(({ cards: ids, w }) => ({ w, ids: ids.filter((id) => cards.has(id)) })).filter((c) => c.ids.length),
    key = JSON.stringify(cols);
  if (el.querySelector(".hmG")?.dataset.k !== key) {
    hmStay.clear();
    const col = ({ ids }) => `<div class="hmCol" style="grid-template-rows:${hmRowsOf(ids)}">${ids.map((id) => `<section class="hm" data-card="${id}"></section>`).join("")}</div>`;
    el.innerHTML = `<div class="hmTop"></div><div class="hmBrief"></div><div class="wsBody" data-fit><div class="hmG n${cols.length}" style="--cols:${cols.map((c) => `minmax(0,${c.w}fr)`).join(" ")}">${cols.map(col).join("") || `<p class="lfQuiet">All cards are hidden. <button type="button" class="tb" data-lf="wsSettings">Choose cards</button></p>`}</div></div>`;
    el.querySelector(".hmG").dataset.k = key;
  }
  lfHtml(el.querySelector(".hmTop"), hmHeadHtml(now));
  lfHtml(el.querySelector(".hmBrief"), hmBriefHtml(now));
  for (const box of el.querySelectorAll("[data-card]")) {
    const { id, cls, html } = cards.get(box.dataset.card).render(now);
    box.id = id;
    box.className = "hm " + cls;
    lfHtml(box, html);
  }
  hwPaint();
}
LF_ACT.pvOff = () => pvSet(false);
LF_ACT.pvOn = () => pvSet(true);
/* hides what has the least to say until every card fits */
/* what is left over goes to the rows of a card, up to a height of max */
function hmStretch(box, name, sel, max) {
  box.style.removeProperty(name);
  const rows = [...box.querySelectorAll(sel)].filter((x) => x.offsetHeight),
    last = [...box.children].filter((x) => x.offsetHeight).at(-1),
    rest = last ? box.clientHeight - (last.offsetTop + last.offsetHeight) - 6 : 0,
    base = parseFloat(getComputedStyle(box).getPropertyValue(name));
  if (rows.length && rest > 0) box.style.setProperty(name, Math.min(max, Math.floor(base + rest / rows.length)) + "px");
}
function hmFit(el = $("ws")) {
  const fits = !isPhone() && matchMedia("(min-width:1001px)").matches;
  for (const card of el.querySelectorAll(".hm")) {
    const box = card.querySelector(".hmB");
    if (!box) continue;
    const order = [...box.querySelectorAll("[data-h]")].sort((a, b) => b.dataset.h - a.dataset.h),
      tooHigh = () => box.scrollHeight > box.clientHeight + 1;
    box.classList.remove("hmOver");
    for (const x of order) x.hidden = !fits && +x.dataset.h >= 504;
    /* the past of the day is one line as soon as not all of it has room */
    const past = box.querySelector(".hmTl");
    past?.classList.remove("fold");
    if (fits) {
      if (past && tooHigh()) past.classList.add("fold");
      for (const x of order) {
        if (!tooHigh()) break;
        x.hidden = true;
      }
      for (const x of order.filter((y) => y.hidden).reverse()) {
        x.hidden = false;
        if (!tooHigh()) continue;
        x.hidden = true;
        break;
      }
      /* a very low window: rather a scrollbar than something that cannot be reached */
      if (tooHigh()) box.classList.add("hmOver");
    }
    /* a heading goes with the last of its rows */
    for (const h of box.querySelectorAll("[data-of]")) h.hidden = ![...box.querySelectorAll(`[data-in="${h.dataset.of}"]`)].some((x) => !x.hidden);
    if (fits) {
      if (past) hmStretch(box, "--hr", "li:not(.gap, .hmNow)", 40);
      if (card.dataset.card === "food") hmStretch(box, "--mr", "li", 36);
      if (card.dataset.card === "due") hmStretch(box, "--nr", "li", 46);
    }
    const more = card.querySelector(".hmMore"),
      n = box.querySelectorAll("[data-h][hidden]:not([data-q])").length;
    more.hidden = !n;
    more.textContent = `+${n}`;
    more.title = `Show ${n} more`;
  }
}
/* the whole list of a card; it follows the page while it is open */
let hmOpen = "";
function hmMoreBody() {
  const card = $(hmOpen);
  if (!card) return "";
  const all = card.querySelector(".hmB").cloneNode(true);
  for (const x of all.querySelectorAll("[hidden]")) x.hidden = false;
  all.querySelector(".hmTl")?.classList.remove("fold");
  all.classList.remove("hmOver");
  return `<div class="hm ${card.className}">${all.outerHTML}</div>`;
}
LF_ACT.hmMore = (b) => {
  hmOpen = b.dataset.id;
  lfDlg("hmDlg", { title: $(hmOpen).querySelector(".hmT b").textContent, body: hmMoreBody(), cls: "hmDlg" }).addEventListener("close", () => (hmOpen = ""), { once: true });
};
function hmDlgDraw() {
  const again = (id, html) => {
    const box = $(id)?.open && $(id).querySelector(".lfDb");
    if (!box) return;
    const kept = lfKeepState(box);
    lfHtml(box, html());
    lfRestoreState(box, kept);
  };
  if (hmOpen) again("hmDlg", hmMoreBody);
  again("ivDlg", lfNiDlgHtml);
}
const hmAfter = () => {
  if (tab !== "today" || !loaded) return;
  hmFit();
  hmDlgDraw();
};
addEventListener("resize", () => tab === "today" && (hmFit(), requestAnimationFrame(() => hmFit())));
LF_ACT.wsNew = () => openForm();
wsAddPage({
  id: "today",
  label: "Today",
  render: hmDraw,
  after() {
    hmAfter();
    /* fitPanes measures once more in the next frame */
    requestAnimationFrame(hmAfter);
  },
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "wsQuick") return;
  e.preventDefault();
  const text = $("wsQuickQ").value.trim();
  if (!text) return $("wsQuickQ").focus();
  $("wsQuickQ").value = "";
  setTab("assistant");
  wsAsk(text);
});
/* "now" and "in 20 min" move on by themselves; Morrow Table hears of a new day */
setInterval(() => {
  if (document.hidden) return;
  if (tab === "today" && !typingIn()) wsDraw();
  if (tab === "food") wtPlanSay();
}, 60000);

/* ---------- an insight and what can be done about it ---------- */
LF_ACT.hmHint = (b) => {
  const i = lfNiNow().all.find((x) => x.key === b.dataset.key);
  if (!i) return toast("No longer needed.");
  const key = lfData({ key: i.key }),
    data = lfData(lfNiData(i)),
    label = lfNiLabel(i);
  const go = (label ? `<button type="button" class="tb pri" data-lf="hmGo"${data}>${esc(label)}</button>` : "") + (i.action?.alt ? `<button type="button" class="tb" data-lf="hmGo" data-no="1"${data}>${esc(i.action.alt)}</button>` : "");
  const later = (when, text) => `<button type="button" class="lfTx" data-once data-lf="insSnooze"${key} data-when="${when}">${text}</button>`;
  lfPop(
    b,
    lfMask(`<h4>${esc(i.title)}</h4><p class="lfAskT">${esc(i.text)}</p><p class="hmWhy">${esc(i.why)}</p><div class="lfPopA">${go}</div><div class="hmLater">Remind me ${later("day", "tomorrow")}${later("week", "next week")}<button type="button" class="lfTx" data-once data-lf="hmOff"${key}>Dismiss</button></div>`),
    i.title,
  );
};
/* the action needs a button that stays: the hint takes over what the button in the popover carries */
LF_ACT.hmGo = (b, e) => {
  const at = lfPopFor,
    { lf, ...data } = b.dataset;
  lfPopClose();
  delete at.dataset.no;
  Object.assign(at.dataset, data);
  return LF_ACT.insGo(at, e);
};
LF_ACT.hmOff = async (b) => {
  await LF_ACT.hideInsight(b);
  lfPopClose();
};


/* ---------- the events of a day ---------- */
const wsDayEvents = (d) => dayEvents(allEvents(false), d).filter((x) => !x.dld);
/* a stay or a trip that fills the day, also as one event of 08:00 to 22:00 for each day: "Name (Tag 2/4)" */
const HM_PART = /\s*\((?:Tag|Day)\s*(\d+)\s*\/\s*(\d+)\)\s*$/i;
const hmIsSpan = (x) => x.allDay || HM_PART.test(x.ev.summary || "") || x.end - x.s >= 11 * 36e5;
const hmName = (x) => (x.ev.summary || "Event").replace(HM_PART, "");
const hmMin = (list, a, b) => lfUnion(list.map((x) => [+x.s, +x.end]), +a, +b);
/* {spans, list}: what fills the day, and its appointments. Those that do not block the time are appointments too */
function hmDay(d) {
  const all = wsDayEvents(d);
  return { spans: all.filter(hmIsSpan), list: all.filter((x) => !hmIsSpan(x)) };
}
/* time that is work: everything outside "Privat", and blocks of tasks that are not private */
const hmWork = (x) => x.cat !== "Privat" && x.ev.transparency !== "transparent";
const hmHours = (min) => `${lfNum(Math.round(min / 30) / 2)}h`;
const wsEvButton = (x) =>
  x.ev.id
    ? `<button type="button" class="nm" data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.ev.id)}" title="Show details">${esc(hmName(x))}</button>`
    : `<b>${esc(hmName(x))}</b>`;
LF_ACT.wsEvent = (b) => openEvDetails(b.dataset.cat, b.dataset.id);
LF_ACT.wsRetry = () => planRetry();

/* the words of a list: "a, b and c" */
const hmAnd = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1));
const hmWhen = (d) => {
  const n = lfDiff(lfToday(), lfYmd(+d));
  return n === 0 ? "today" : n === 1 ? "tomorrow" : "on " + d.toLocaleDateString("en-GB", { weekday: "long" });
};

/* ---------- the line below the head: the situation in two or three facts, each with its way to the place ----------
   No long names and no groceries: those stand where the click leads. [{t, act}] */
function hmBrief(now) {
  if (!lfCalReady() || calErr) return [];
  const { list, spans } = hmDay(today()),
    acts = hmActs(now),
    left = acts.filter((x) => x.e > now && !x.done),
    out = [];
  const pair = left.flatMap((x) => x.clash.filter((y) => y.s >= x.s && y.e > now).map((y) => [x, y]))[0];
  if (pair) out.push({ t: `${hmMinT(hmBoth(...pair))} overlap at ${hmMs(pair[1].s)}`, act: { lf: "hmPlan", d: lfToday() } });
  const { buy } = lfHasView("meals") ? hmMissing(lfToday()) : { buy: [] },
    meal = buy.length && hmMissFor();
  if (buy.length) out.push({ t: `${lfCount(buy.length, "ingredients")} missing for ${meal ? (LMV_MEAL_NAMES[meal] || "snack").toLowerCase() : "today"}`, act: { lf: "hmBuy" } });
  const next = left.find((x) => x.s > now);
  if (next && next.s - now <= 60 * 6e4 && !pair) out.push({ t: `Next appointment in ${hmMinT((next.s - now) / 6e4)}` });
  const days = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ d: addDays(today(), i), ...hmDay(addDays(today(), i)) })),
    names = new Set(spans.map(hmName)),
    trip = !spans.length && days.find((x) => x.spans.some((y) => !names.has(hmName(y))));
  if (out.length < 3 && trip) {
    /* from tomorrow on, as in "Next 7 days"; what is left of today stands in the card of the day */
    const before = days.filter((x) => x.d < trip.d),
      work = lfSum(before.map((x) => hmMin(x.list.filter(hmWork), x.d, addDays(x.d, 1)))),
      name = (x) => x.d.toLocaleDateString("en-GB", { weekday: "long" }),
      span = before.length > 1 ? `from tomorrow to ${name(before.at(-1))}` : "tomorrow";
    out.push({ t: work >= 60 ? `${hmHours(work)} of work ${span}, then away` : `Away ${hmWhen(trip.d).replace(/^on /, "from ")}`, act: { lf: "hmPlan", d: ymd(trip.d) } });
  }
  if (out.length < 3 && !trip) {
    const [top] = days.map((x) => ({ d: x.d, min: hmMin(x.list.filter(hmWork), x.d, addDays(x.d, 1)) })).sort((a, b) => b.min - a.min);
    if (top.min >= 480) out.push({ t: `${hmHours(top.min)} of work ${hmWhen(top.d)}`, act: { lf: "hmPlan", d: ymd(top.d) } });
  }
  if (!out.length) out.push({ t: left.length ? `Your day ends at ${hmMs(Math.max(...left.map((x) => x.e)))}` : "Nothing else is planned for today" });
  return out;
}

/* ---------- the day: every activity once ----------
   tlPlanItems() joins calendar, tasks and planner by the id of the event, so a task and its block are one. What is added
   here: the session of a goal that belongs to the event, overlaps, logged time.
     hmActs(now) → [{key, kind: "task" | "event", taskId, evId, cat, name, s, e, done, goal, clash: [act], logged: min}] */
const hmBoth = (a, b) => (Math.min(a.e, b.e) - Math.max(a.s, b.s)) / 6e4;
function hmActs(now) {
  const goals = new Map(lfSessions().map((x) => [x.id, x])),
    events = new Map(wsDayEvents(today()).map((x) => [x.ev.id, x])),
    d0 = +today(),
    day = tlPlanItems(today()).filter((x) => x.kind !== "multi" && !x.muted && !(x.kind === "event" && events.get(x.key.slice(2)) && hmIsSpan(events.get(x.key.slice(2)))));
  const acts = day.map((x) => {
    const it = items.get(x.taskId),
      evId = x.kind === "event" ? x.key.slice(2) : (it?.plan || it?.lastPlan)?.eventId || "",
      session = goals.get(evId);
    const logged = [...tlMap.values()].filter((e) => (x.taskId ? e.taskId === x.taskId : e.eventKey === x.key) && e.startMs >= d0).reduce((m, e) => m + tlNetMs({ ...e, pausedAt: e.endMs }, e.endMs) / 6e4, 0);
    return { ...x, evId, name: (x.title || "Event").replace(HM_PART, ""), done: x.done || session?.state === "done", goal: session?.g || "", free: events.get(evId)?.ev.transparency === "transparent", logged };
  });
  for (const x of acts) x.clash = x.free ? [] : acts.filter((y) => y !== x && !y.free && y.s < x.e && y.e > x.s);
  return acts;
}
/* the free times left today inside the planning hours, from 20 minutes on: [{s, e}]. The timeline shows exactly these,
   so they add up to what the head of the card calls free */
const HM_GAP = 20 * 6e4;
function hmFree(acts, now) {
  const w = dayWindow(today()),
    out = [];
  let to = Math.max(+now, +w.a);
  for (const x of [...acts.filter((y) => !y.free && y.e > now), { s: +w.b, e: +w.b }].sort((a, b) => a.s - b.s)) {
    const s = Math.min(x.s, +w.b);
    if (s - to >= HM_GAP) out.push({ s: to, e: s });
    to = Math.max(to, x.e);
  }
  return out;
}
const hmOpenAct = (x) => (x.taskId ? `data-lf="wsTask" data-id="${esc(x.taskId)}"` : `data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.evId)}"`);
const hmTick = (id, name, done) =>
  `<button type="button" class="hmCk${done ? " is" : ""}" role="checkbox" aria-checked="${!!done}" data-ck="${esc(id)}" title="${done ? "Done. Click to open it again" : "Hold briefly, or press Enter"}" aria-label="${done ? "Done, press to open again" : "Hold or press Enter to finish"}: ${esc(name)}">${hmI("check", 13)}</button>`;

/* ---------- what is on now ---------- */
/* the running timer comes first; else what began last */
function hmCurrent(acts, now) {
  const on = acts.filter((x) => x.s <= now && x.e > now && !x.free),
    mine = tlTimer && acts.find((x) => (tlTimer.blockKey ? x.key === tlTimer.blockKey : x.taskId && x.taskId === tlTimer.taskId));
  if (mine) return mine;
  if (tlTimer) return { key: "timer", kind: "task", taskId: tlTimer.taskId, evId: "", cat: items.get(tlTimer.taskId)?.cat || tlTimer.cat || "", name: tlTimer.title || "General work", s: 0, e: 0, clash: [], logged: 0 };
  return on.filter((x) => !x.done).at(-1) || on.at(-1) || null;
}
const hmBtn = (to, icon, text, cls = "", data = "") => `<button type="button" class="tb ${cls}" data-once data-lf="hmDo" data-do="${to}"${data}>${hmI(icon, 14)}${text}</button>`;
function hmNowHtml(x, acts, now) {
  if (!x) return hmFreeHtml(acts, now);
  const run = !!tlTimer && (tlTimer.blockKey === x.key || (!!x.taskId && tlTimer.taskId === x.taskId) || x.key === "timer"),
    stop = run && !!tlTimer.pausedAt,
    tracked = x.logged + (run ? tlNetMs(tlTimer, +now) / 6e4 : 0),
    span = x.e ? (x.e - x.s) / 6e4 : 0,
    task = items.get(x.taskId),
    data = ` data-id="${esc(x.taskId || "")}" data-key="${esc(x.key)}"`;
  const left = x.done ? "Completed" : !span ? "" : x.e > now ? `${hmT((x.e - now) / 6e4)} left` : `ended ${hmMs(x.e)}`;
  const start = run ? (stop ? hmBtn("resume", "play", "Resume", "pri", data) : hmBtn("pause", "pause", "Pause", "pri", data)) : hmBtn("start", "play", "Start", "pri", data);
  const acts_ = x.done
    ? task ? hmBtn("tick", "back", "Open again", "", data) : ""
    : start + (task ? hmBtn("done", "check", "Finish", "", data) + (run ? hmBtn("later", "move", "Continue later", "", `${data} title="Log the time, leave the task open and plan the rest"`) : hmBtn("plan", "move", "Move", "", `${data} title="Choose another time"`)) : "");
  const said = tracked >= 1 ? `${hmT(tracked)} tracked${stop ? ", paused" : ""}` : run ? "tracking" : task ? "not tracked yet" : "";
  const bar = span
    ? `<div class="nowB" role="img" aria-label="${esc(`${hmT(tracked)} tracked of ${hmT(span)} planned`)}"><i style="width:${lfPct(tracked / span)}%"></i><u style="left:${lfPct((now - x.s) / (x.e - x.s))}%" title="Now"></u></div>`
    : `<div class="nowB"></div>`;
  return `<li class="hmNow c-${esc(x.cat)}${run ? " run" : ""}"><div class="nowK"><span><b>${x.done ? "Done" : "Now"}</b>${span ? `${hmMs(x.s)}–${hmMs(x.e)}` : `since ${hmMs(tlTimer.startMs)}`}${said ? ` · ${said}` : ""}</span><strong>${left}</strong></div><button type="button" class="nowT" ${hmOpenAct(x)} title="${esc(x.name)}">${esc(x.name)}</button>${bar}<div class="nowA">${acts_}</div></li>`;
}
/* nothing is on: how long, what comes, and what would fit */
function hmFreeHtml(acts, now) {
  const next = acts.find((x) => x.s > now),
    min = next ? (next.s - now) / 6e4 : 0,
    fit = hmTasks().find((x) => x.why !== "idea" && (!next || !x.it.effort || +x.it.effort <= min));
  const far = !next && [1, 2, 3, 4, 5, 6, 7].map((i) => hmDay(addDays(today(), i)).list[0]).find(Boolean);
  const text = next
    ? `Next: <b>${esc(next.name)}</b> at ${hmMs(next.s)}`
    : far
      ? `Next appointment ${far.s.toLocaleDateString("en-GB", { weekday: "long" })} at ${hm(far.s)}: <b>${esc(hmName(far))}</b>`
      : "Nothing is planned for the next days.";
  const go = fit ? `<button type="button" class="tb pri" data-once data-lf="hmDo" data-do="start" data-id="${esc(fit.it.id)}" data-key="">${hmI("play", 14)}<span>${esc(fit.it.title)}</span></button>` : next ? "" : `<button type="button" class="tb" data-lf="wsGo" data-to="week">Plan your next week</button>`;
  return `<li class="hmNow free"><div class="nowK"><span><b>Now</b>${hm(now)}</span><strong></strong></div><span class="nowT">${next ? `Free for ${hmT(min)}` : "You’re free for the rest of today."}</span><p class="nowN">${text}</p><div class="nowA">${go}<span>${fit?.it.effort ? `takes ${hmT(fit.it.effort)}` : ""}</span></div></li>`;
}
LF_ACT.hmDo = async (b) => {
  const { do: what, id, key } = b.dataset;
  if (what === "start") return tlStart(id, key || (id ? tlOpenBlockKey(id) : ""), false);
  if (what === "pause") return tlPause();
  if (what === "resume") return tlResume();
  if (what === "later") return tlStop(false, "later");
  if (what === "plan") return openPlan(id);
  if (what === "done" && tlTimer?.taskId === id) return tlStop(false, "end");
  return toggle(id);
};

/* ---------- the timeline ---------- */
function hmRow(x, i, now) {
  const past = x.e <= now,
    task = items.get(x.taskId),
    open = past && task && !x.done,
    clash = !past && x.clash.length ? `<em title="At the same time: ${esc(x.clash.map((y) => y.name).join(", "))}">${hmT(Math.max(...x.clash.map((y) => hmBoth(x, y))))} overlap</em>` : "";
  const mark = task ? hmTick(x.taskId, x.name, x.done) : `<span class="tlD${x.goal ? " goal" : ""}"${x.goal ? ' title="Session of a goal"' : ""}></span>`,
    side = open ? "still open" : hmT((x.e - x.s) / 6e4);
  return `<li class="c-${esc(x.cat)}${past ? " past" : ""}${x.done ? " done" : ""}${clash ? " clash" : ""}" ${past ? "data-past" : `data-h="${200 + i}"`}><time>${x.s < today() ? "…" : hmMs(x.s)}</time><span class="rail">${mark}</span><button type="button" class="nm" ${hmOpenAct(x)} title="${esc(`${x.name}, ${hmMs(x.s)}–${hmMs(x.e)}`)}">${esc(x.name)}</button>${clash}<small${open ? ' class="red"' : ""}>${side}</small></li>`;
}
function hmTimeline(acts, now) {
  const cur = hmCurrent(acts, now),
    past = acts.filter((x) => x.e <= now && x !== cur),
    rest = acts.filter((x) => x.e > now && x !== cur);
  const open = past.filter((x) => x.taskId && !x.done).length,
    min = lfUnion(past.map((x) => [x.s, x.e]), +today(), +now);
  const fold = past.length ? `<li class="foldB"><time></time><span class="rail"><span class="tlD ok">${hmI("check", 11)}</span></span><button type="button" class="nm" data-lf="hmPast">${past.length} earlier</button><small>${open ? `<span class="red">${open} still open</span> · ` : ""}${hmT(min)}</small></li>` : "";
  const gaps = hmFree(acts, now),
    rows = [];
  const gap = (g, text) => rows.push(`<li class="gap" data-q data-h="${300 + rows.length}"><time></time><span class="rail"></span><span>${hmT((g.e - g.s) / 6e4)} free${text}</span></li>`);
  /* right after a free moment "Free for 2h" says it already */
  if (!cur && gaps[0]?.s <= +now + 6e4) gaps.shift();
  rest.forEach((x, i) => {
    while (gaps.length && gaps[0].s < x.s) gap(gaps.shift(), "");
    rows.push(hmRow(x, i, now));
  });
  for (const g of gaps) gap(g, rest.length || cur ? ` until ${hmMs(g.e)}` : "");
  return `<ol class="hmTl">${fold}${past.map((x, j) => hmRow(x, j, now)).join("")}${hmNowHtml(cur, acts, now)}${rows.join("")}</ol>`;
}
LF_ACT.hmPast = (b) => {
  const now = new Date();
  lfPop(b, `<h4>Earlier today</h4><ol class="hmTl">${hmActs(now).filter((x) => x.e <= now).map((x, i) => hmRow(x, i, now)).join("")}</ol>`, "Earlier today");
};
const hmPart = (x) => HM_PART.exec(x.ev.summary || "") || [];
function hmSpans(spans) {
  return spans
    .map((x) => {
      const [, a, b] = hmPart(x),
        n = x.allDay ? Math.round((x.end - x.s) / 864e5) : 1,
        at = Math.round((today() - x.s) / 864e5) + 1;
      return `<button type="button" class="hmSpan c-${esc(x.cat)}" data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.ev.id || "")}"><b>${esc(hmName(x))}</b><small>${a ? `day ${a} of ${b}` : n > 1 && at > 0 ? `day ${at} of ${n}` : "all day"}</small></button>`;
    })
    .join("");
}

/* ---------- tasks without a time ---------- */
/* a time in the calendar, one that "Continue later" has placed, or one of a part */
const hmPlaced = (it) => tlNextPlaced([it, ...kidDocs(it)]) || [it.plan, ...liveSubs(it).map((s) => s.plan)].map((p) => p?.start || "").sort().at(-1) || "";
/* [{it, why, h}], what stands in the timeline of today left out. why: "late", "today", "soon" (due within two days and
   without a time), "idea" (everything else without a time) */
function hmTasks() {
  const t0 = ymd(today()),
    out = [];
  for (const it of items.values()) {
    if (it.done || isPart(it) || it.id === tlTimer?.taskId) continue;
    const n = it.due ? days(it.due) : null,
      at = hmPlaced(it).slice(0, 10);
    if (at === t0) continue;
    if (n !== null && n < 0) out.push({ it, why: "late", rank: 0 });
    else if (n === 0) out.push({ it, why: "today", rank: 1 });
    else if (at > t0) continue;
    else if (n !== null && n <= 2) out.push({ it, why: "soon", rank: 2 });
    /* a deadline without enough time stands under "Needs attention" */
    else if (wsSet().cards.due === false || !hmDeadline(it)?.open) out.push({ it, why: "idea", rank: 3 });
  }
  return out.sort((a, b) => a.rank - b.rank || (a.it.due || "9").localeCompare(b.it.due || "9") || lfN(a.it.effort || 999) - lfN(b.it.effort || 999));
}
/* what was finished here stays in its place until the page is left, so that no row moves under the hand: id → place */
const hmStay = new Map();
function hmWaiting() {
  const list = hmTasks();
  const now = list.filter((x) => x.why !== "idea").map((x) => ({ ...x, id: x.it.id }));
  for (const [id, x] of [...hmStay].sort((a, b) => a[1].i - b[1].i)) {
    const it = items.get(id);
    if (!it) hmStay.delete(id);
    else if (it.done && !now.some((y) => y.id === id)) now.splice(x.i, 0, { ...x, it, id });
  }
  now.forEach((x, i) => hmStay.set(x.id, { why: x.why, i }));
  return { now, ideas: list.filter((x) => x.why === "idea").slice(0, 3) };
}
function hmTaskRow({ it, why }, h, group) {
  const id = esc(it.id),
    name = esc(it.title),
    n = it.due ? days(it.due) : null;
  const due = why === "late" ? (n === -1 ? "since yesterday" : `${-n} days late`) : why === "today" ? `due today${it.time ? " " + it.time : ""}` : n === 1 ? "due tomorrow" : n !== null ? `due ${lfDM(it.due)}` : "any time";
  return `<li class="t-${why}${it.done ? " done" : ""}" data-in="${group}" data-h="${h}"><span class="rail">${hmTick(it.id, it.title, it.done)}</span><button type="button" class="nm" data-lf="wsTask" data-id="${id}" title="${name}">${name}</button><span class="hmMeta"><small>${it.effort ? hmT(it.effort) : ""}</small><small class="due">${due}</small></span>${it.done ? "" : `<span class="hmHov"><button type="button" class="tb" data-lf="hmDo" data-do="plan" data-id="${id}" aria-label="Find a time: ${name}">${hmI("move", 14)}Plan</button><button type="button" class="tb" data-once data-lf="hmDo" data-do="start" data-id="${id}" aria-label="Start: ${name}">${hmI("play", 14)}Start</button></span>`}</li>`;
}
LF_ACT.wsStart = (b) => tlStart(b.dataset.id);

/* ---------- the card ---------- */
wsAddCard({
  ...{ id: "agenda", label: "Today", order: 10 },
  render(now) {
    const known = !!calIds && Object.keys(calIds).every((k) => evs[k]) && calReadAt > 0,
      base = { title: "Today", act: { lf: "wsGo", to: "calendar" }, cls: "hmDayC" };
    const note = calErr
      ? `<p class="wsStale" role="status">${esc(calErr)}${known ? ` Shown as read at ${hmMs(calReadAt)}.` : ""} <button type="button" class="tb" data-lf="wsRetry">Try again</button></p>`
      : "";
    const { now: tasks, ideas } = hmWaiting(),
      { spans } = hmDay(today()),
      away = spans.length > 0 || lfModeOn(lfModes(), lfToday()) === "holiday";
    const late = tasks.filter((x) => x.why === "late" && !x.it.done).length,
      min = lfSum(tasks.filter((x) => !x.it.done).map((x) => +x.it.effort || 0));
    const wait = tasks.length
      ? `<div class="hmSec" data-of="now"><b>Not scheduled yet</b><small>${late ? `<span class="red">${late} overdue</span>${min ? " · " : ""}` : ""}${min ? hmT(min) : ""}</small></div><ul class="hmL hmTk">${tasks.map((x, i) => hmTaskRow(x, (i < 3 && x.why !== "soon" ? 205 : 220) + i, "now")).join("")}</ul>`
      : "";
    const ahead = ideas.length && !away
      ? `<div class="hmSec" data-of="idea"><b>Get ahead</b><small>optional</small></div><ul class="hmL hmTk idea">${ideas.map((x, i) => hmTaskRow(x, 500 + i, "idea")).join("")}</ul>`
      : "";
    if ((note && !known) || (!note && !lfCalReady())) return hmCard("wsAgenda", { ...base, body: `${note || `<p class="hmQuiet">Reading your calendar …</p>`}${wait}${ahead}` });
    const acts = hmActs(now),
      all = lfUnion(acts.map((x) => [x.s, x.e]), +today(), +addDays(today(), 1)),
      done = lfSum([...tlMap.values()].filter((e) => e.startMs >= +today()).map((e) => tlNetMs({ ...e, pausedAt: e.endMs }, e.endMs) / 6e4)) + (tlTimer?.startMs >= +today() ? tlNetMs(tlTimer, +now) / 6e4 : 0),
      left = lfSum(hmFree(acts, now).map((x) => (x.e - x.s) / 6e4));
    const sub = acts.length
      ? `<span title="Appointments and tasks with a time; what overlaps counts once">${hmT(all)} planned</span>${done >= 1 ? ` · <span title="Time recorded with the timer today">${hmT(done)} tracked</span>` : ""}${left ? ` · <span title="The free times from now to ${hmMs(+dayWindow(today()).b)}">${hmT(left)} free</span>` : ""}`
      : "";
    return hmCard("wsAgenda", {
      ...{ ...base, sub },
      body: `${note}${hmSpans(spans)}${hmTimeline(acts, now)}${wait}${ahead}`,
    });
  },
});
