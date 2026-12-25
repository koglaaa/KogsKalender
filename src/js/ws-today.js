/* ---- Workspace: Today, the page that shows the day, the week ahead and the products at one glance ----
   Three columns: the day (this file), the next seven days with goals and deadlines (ws-today-week.js), and food, training
   and money (ws-today-side.js). Each card leads to the page that owns the detail.
   Unknown is never shown as nothing: a calendar that was not read and food without a copy each say so.

   THE PAGE FITS THE WINDOW. It does not scroll on a computer. Rows that may give way carry data-h, a number: when a column
   is too high, hmFit() hides the visible row with the highest number first until it fits. Nothing disappears silently: the
   card then shows "+3 more", which opens the whole list. Rows without a name of their own (free time) carry data-q and are
   not counted.
     A CARD   hmCard(id, {title, act, sub, right, body, hint, cls}); act: {lf, …data} of a click on its heading
     A HINT   an insight of the engine in the card it is about: hmHint(place). All of them, also the snoozed ones, stand
              behind "Insights" in the head of the page */
const HM_COLS = [
  ["agenda", "tasks", "water"],
  ["ahead", "goals", "due"],
  ["food", "training", "money"],
];

/* ---------- layout ---------- */
const wsCardList = () => [...WS_CARDS].sort((a, b) => a.order - b.order);
const wsShown = () => {
  const hidden = wsSet().cards;
  return wsCardList().filter((c) => hidden[c.id] !== false && c.need());
};
function hmCard(id, { title, act = null, sub = "", right = "", body = "", hint = "", cls = "" }) {
  const name = `<b role="heading" aria-level="2">${esc(title)}</b>`,
    { lf, ...data } = act || {};
  const head = act ? `<button type="button" class="hmT" data-lf="${lf}"${lfData(data)}>${name}<span aria-hidden="true">›</span></button>` : `<span class="hmT">${name}</span>`;
  return `<section class="pn hm ${cls}" id="${id}"><div class="hmH">${head}${sub ? `<small>${sub}</small>` : ""}<span class="hmR"><button type="button" class="hmMore" data-lf="hmMore" data-id="${id}" hidden></button>${right}</span></div>${body}${hint}</section>`;
}
function wsTodayHtml() {
  const now = new Date(),
    cards = wsShown(),
    date = now.toLocaleDateString("en-GB", isPhone() ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "long", day: "numeric", month: "long" });
  const ask = `<form class="wsAskQ" id="wsQuick"><input id="wsQuickQ" autocomplete="off" placeholder="Ask Guide about your week, goals or food …" aria-label="Ask Guide"><button type="submit" class="tb">Ask</button></form>`;
  const n = lfNiGoals().length ? lfNiNow().list.length : 0,
    ins = lfNiGoals().length ? `<button type="button" class="tb" data-lf="insAll" title="Suggestions, what you snoozed, and notifications">Insights${n ? ` ${n}` : ""}</button>` : "";
  const cols = HM_COLS.map((ids) => cards.filter((c) => ids.includes(c.id)).map((c) => c.render(now)))
    .filter((c) => c.length)
    .map((c) => `<div class="hmCol">${c.join("")}</div>`);
  const brief = hmBrief(now);
  return `${wsHeadHtml({ title: date, note: `Week ${isoWeek(now)}`, mid: ask, acts: ins + WS_NEW, cls: "hmHead" })}${brief ? `<p class="hmBrief">${brief}</p>` : ""}
<div class="wsBody" data-fit><div class="hmG n${cols.length}">${
    cols.join("") || `<p class="lfQuiet">All cards are hidden. <button type="button" class="tb" data-lf="wsSettings">Choose cards</button></p>`
  }</div></div>`;
}
/* hides what has the least to say until every column fits */
function hmFit(el = $("ws")) {
  const cols = [...el.querySelectorAll(".hmCol")],
    fits = !isPhone() && matchMedia("(min-width:1001px)").matches;
  for (const col of cols) {
    const rows = [...col.querySelectorAll("[data-h]")];
    for (const x of rows) x.hidden = false;
    col.classList.remove("over");
    const order = rows.sort((a, b) => b.dataset.h - a.dataset.h);
    if (fits) for (const x of order) {
      if (col.scrollHeight <= col.clientHeight) break;
      x.hidden = true;
      hmCount(x.closest(".hm"));
    }
    /* a page that grows with its cards needs an end too */
    else for (const x of order) x.hidden = +x.dataset.h >= 504;
    /* what still fits after a big row went away comes back */
    if (fits) for (const x of order.filter((y) => y.hidden).reverse()) {
      x.hidden = false;
      hmCount(x.closest(".hm"));
      if (col.scrollHeight <= col.clientHeight) continue;
      x.hidden = true;
      break;
    }
    /* free height goes to the cards by the number of their rows, so that no card stands half empty */
    for (const card of col.querySelectorAll(".hm")) {
      hmCount(card);
      if (!card.matches(".hmWater,.hmMon")) card.style.flexGrow = card.querySelectorAll(".hmL > li:not([hidden]), .hmGr:not([hidden])").length || 2;
    }
    for (const l of col.querySelectorAll(".hm > .hmL")) l.style.maxHeight = l.nextElementSibling ? `${l.querySelectorAll("li:not([hidden])").length * 44}px` : "";
    /* a very low window: rather a scrollbar than something that cannot be reached */
    if (fits && col.scrollHeight > col.clientHeight + 1) col.classList.add("over");
  }
}
function hmCount(card) {
  const b = card?.querySelector(".hmMore");
  if (!b) return;
  const n = card.querySelectorAll("[data-h][hidden]:not([data-q])").length;
  b.hidden = !n;
  b.textContent = `+${n} more`;
}
/* the whole list of a card; it follows the page while it is open */
let hmOpen = "";
function hmMoreBody() {
  const card = $(hmOpen);
  if (!card) return "";
  return [...card.querySelectorAll(".hmL,.hmGoals")]
    .map((l) => {
      const all = l.cloneNode(true);
      for (const x of all.querySelectorAll("[hidden]")) x.hidden = false;
      return all.outerHTML;
    })
    .join("");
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
  render: (el) => lfHtml(el, wsTodayHtml()),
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

/* ---------- insights where they belong ---------- */
function hmPlace(i) {
  if (i.type === "freed") return "agenda";
  if (["capacity", "recovery"].includes(i.type)) return "ahead";
  if (i.area === "finance") return "money";
  if (i.area === "food" && !i.goalId) return "food";
  if (i.area === "fitness" && ["confirm", "opportunity"].includes(i.type)) return "training";
  /* a session of the past is asked for in the matrix, a due step stands under the deadlines */
  return ["confirm", "deadline"].includes(i.type) ? "" : "goals";
}
function hmHint(place, skip = () => false) {
  const i = lfNiGoals().length && lfNiNow().list.find((x) => hmPlace(x) === place && !skip(x));
  if (!i) return "";
  lfNiShown.add(i.key);
  return `<button type="button" class="hmHint${lfNiBad(i) ? " bad" : ""}" data-lf="hmHint" data-key="${esc(i.key)}"><span>${esc(lfMask(i.title))}</span><i aria-hidden="true">›</i></button>`;
}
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
const hmHours = (min) => `${lfNum(Math.round(min / 30) / 2)} h`;
const wsIn = (d, now) => {
  const m = Math.round((d - now) / 6e4);
  /* a number never stands apart from its unit */
  return m < 1 ? "now" : ("in " + effTxt(m)).replace(/ /g, "\u00a0");
};
const wsEvButton = (x) =>
  x.ev.id
    ? `<button type="button" class="nm" data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.ev.id)}" title="Show details">${esc(hmName(x))}</button>`
    : `<b>${esc(hmName(x))}</b>`;
LF_ACT.wsEvent = (b) => openEvDetails(b.dataset.cat, b.dataset.id);
LF_ACT.wsRetry = () => planRetry();

/* ---------- one sentence, only when it says something the cards do not ---------- */
function hmBrief(now) {
  if (!lfCalReady() || calErr) return "";
  const day = hmDay(today()),
    left = day.list.filter((x) => x.end > now);
  const clear = left.length || day.spans.length ? "" : "Today is clear. ";
  const days = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ d: addDays(today(), i), ...hmDay(addDays(today(), i)) }));
  const names = new Set(day.spans.map(hmName)),
    trip = days.find((x) => x.spans.some((y) => !names.has(hmName(y))));
  if (trip && !day.spans.length) {
    const span = trip.spans.find((y) => !names.has(hmName(y))),
      work = lfSum([{ d: today(), ...day }, ...days].filter((x) => x.d < trip.d).map((x) => hmMin(x.list.filter((y) => hmWork(y) && y.end > now), Math.max(x.d, now), addDays(x.d, 1)))),
      when = lfDiff(lfToday(), lfYmd(+trip.d)) === 1 ? "tomorrow" : "on " + trip.d.toLocaleDateString("en-GB", { weekday: "long" });
    if (work >= 60) return `${clear}You have <b>${hmHours(work)} of work</b> planned before ${esc(hmName(span))} ${when}.`;
    return clear ? `${clear}${esc(hmName(span))} starts ${when}.` : "";
  }
  const [top] = days.map((x) => ({ d: x.d, min: hmMin(x.list.filter(hmWork), x.d, addDays(x.d, 1)) })).sort((a, b) => b.min - a.min);
  return top.min >= 480 ? `${clear}${top.d.toLocaleDateString("en-GB", { weekday: "long" })} is the fullest day ahead, with <b>${hmHours(top.min)} of work</b>.` : "";
}

/* ---------- today's agenda ---------- */
const HM_GAP = 45 * 6e4;
function hmAgendaRow(x, i, { now, next, goals }) {
  const on = x.s <= now && x.end > now,
    past = x.end <= now,
    first = !!next && x.ev === next.ev;
  const clash = x.clash.length ? `<em title="At the same time: ${esc(x.clash.map(hmName).join(", "))}">overlaps</em>` : "",
    state = on ? "<small>now</small>" : first ? `<small>${wsIn(x.s, now)}</small>` : "";
  const end = ymd(x.end) === ymd(today()) || hm(x.end) === "00:00" ? hm(x.end) : hm(x.end) + "⁺¹",
    from = x.s < today() ? "…" : hm(x.s);
  return `<li class="${[on && "on", past && "past", first && "next", x.clash.length && "clash"].filter(Boolean).join(" ")}" data-h="${past ? 440 - i : on || first ? 10 : 200 + i}"><span class="tm">${from}–${end}</span><span class="dot d-${esc(x.cat)}${goals.has(x.ev.id) ? " goal" : ""}"${goals.has(x.ev.id) ? ' title="Session of a goal"' : ""}></span>${wsEvButton(x)}${clash}${state}</li>`;
}
function hmAgendaRows(list, now) {
  const busy = list.filter((x) => x.ev.transparency !== "transparent"),
    next = list.find((x) => x.s > now),
    goals = new Set(lfSessions().map((x) => x.id)),
    out = [];
  let to = Math.max(+now, +atH(today(), 8)),
    line = false;
  const free = (a, b) => b - a >= HM_GAP && out.push(`<li class="gap" data-q data-h="${300 + out.length}"><span class="tm">${lfTime(a)}</span><span>${effTxt((b - a) / 6e4)} free</span></li>`);
  const nowLine = () => {
    line = true;
    out.push(`<li class="nowL" aria-label="Now ${hm(now)}"><span class="tm">${hm(now)}</span><i></i></li>`);
  };
  list.forEach((x, i) => {
    if (!line && x.s > now) nowLine();
    if (x.s > now) free(to, +x.s);
    if (x.ev.transparency !== "transparent") to = Math.max(to, +x.end);
    out.push(hmAgendaRow({ ...x, clash: busy.includes(x) ? busy.filter((y) => y !== x && y.s < x.end && y.end > x.s) : [] }, i, { now, next, goals }));
  });
  if (!line) nowLine();
  const evening = +atH(today(), 22);
  if (to < evening) free(to, evening);
  return out.join("");
}
function hmSpans(spans) {
  return spans
    .map((x) => {
      const [, a, b] = HM_PART.exec(x.ev.summary || "") || [];
      return `<button type="button" class="hmSpan d-${esc(x.cat)}" data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.ev.id || "")}"><b>${esc(hmName(x))}</b><small>${a ? `day ${a} of ${b}` : "all day"}</small></button>`;
    })
    .join("");
}
/* what comes after a day without appointments */
function hmFirst() {
  const at = [1, 2, 3, 4, 5, 6, 7].map((i) => hmDay(addDays(today(), i)).list[0]).find(Boolean);
  return at ? `Next: <button type="button" class="hmGo" data-lf="wsEvent" data-cat="${esc(at.cat)}" data-id="${esc(at.ev.id || "")}">${esc(hmName(at))}</button>, ${at.s.toLocaleDateString("en-GB", { weekday: "long" })} at ${hm(at.s)}` : "The day is yours.";
}
wsAddCard({
  ...{ id: "agenda", label: "Today’s agenda", order: 10 },
  render(now) {
    const known = !!calIds && Object.keys(calIds).every((k) => evs[k]) && calReadAt > 0,
      act = { lf: "wsGo", to: "calendar" },
      base = { title: "Today’s agenda", act, cls: "hmAgenda" };
    const note = calErr
      ? `<p class="wsStale" role="status">${esc(calErr)}${known ? ` Shown as read at ${hmMs(calReadAt)}.` : ""} <button type="button" class="tb" data-lf="wsRetry">Try again</button></p>`
      : "";
    if (note && !known) return hmCard("wsAgenda", { ...base, body: note });
    if (!note && !lfCalReady()) return hmCard("wsAgenda", { ...base, body: `<p class="hmQuiet">Reading your calendar …</p>` });
    const { spans, list } = hmDay(today()),
      min = hmMin(list, today(), addDays(today(), 1)),
      left = list.filter((x) => x.end > now),
      busy = left.filter((x) => x.ev.transparency !== "transparent"),
      clash = busy.some((x) => busy.some((y) => y !== x && y.s < x.end && y.end > x.s));
    const sub = list.length ? `${left.length === list.length ? lfCount(list.length, "entries") : `${left.length} of ${list.length} left`}, ${effTxt(min)}` : "";
    return hmCard("wsAgenda", {
      ...{ ...base, sub, hint: hmHint("agenda") },
      right: clash ? `<button type="button" class="hmGo" data-lf="nwReplan" title="Some entries overlap: move planned blocks to other times">Replan</button>` : "",
      body: `${note}${hmSpans(spans)}${list.length ? `<ul class="hmL">${hmAgendaRows(list, now)}</ul>` : `<p class="hmCalm"><b>${spans.length ? "No appointments today" : "Nothing scheduled today"}</b><span>${hmFirst()}</span></p>`}`,
    });
  },
});

/* ---------- today's tasks ---------- */
/* a time in the calendar, one that "Continue later" has placed, or one of a part */
const hmPlaced = (it) => tlNextPlaced([it, ...kidDocs(it)]) || [it.plan, ...liveSubs(it).map((s) => s.plan)].map((p) => p?.start || "").sort().at(-1) || "";
/* what to work on: overdue, due today, soon and without a time, then suggestions. What has a time on another day stands
   there. [{it, why, h}]; h: see hmFit */
function hmTasks() {
  const t0 = ymd(today()),
    out = [];
  for (const it of items.values()) {
    if (it.done || isPart(it) || it.id === tlTimer?.taskId) continue;
    const n = it.due ? days(it.due) : null,
      at = hmPlaced(it).slice(0, 10);
    if (n !== null && n < 0) out.push({ it, why: "late", rank: 0 });
    else if (n === 0) out.push({ it, why: "today", rank: 1 });
    else if (at >= t0) continue;
    else if (n !== null && n <= 14) out.push({ it, why: "soon", rank: 2 });
    else out.push({ it, why: "idea", rank: 3 });
  }
  return out
    .sort((a, b) => a.rank - b.rank || (a.it.due || "9").localeCompare(b.it.due || "9") || lfN(a.it.created) - lfN(b.it.created))
    .map((x, i) => ({ ...x, h: i < 2 ? 20 + i : x.rank < 2 ? 220 + i : (x.rank === 2 ? 320 : 500) + i }));
}
/* nothing waits: what is planned for the next days and could be done today already */
const hmEarly = () =>
  [...items.values()]
    .map((it) => ({ it, at: hmPlaced(it) }))
    .filter(({ it, at }) => !it.done && !isPart(it) && it.cat !== "Privat" && at.slice(0, 10) > ymd(today()) && days(at.slice(0, 10)) <= 7)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 5)
    .map(({ it, at }, i) => ({ it, why: "idea", h: 500 + i, at }));
/* ["since yesterday", "at 14:00", "2 h"], as far as they apply; at = its block of today */
function wsTaskWhen(it) {
  const at = hmPlaced(it),
    n = it.due ? days(it.due) : null;
  const here = at.slice(0, 10) === ymd(today()) ? at.slice(11, 16) : "",
    due = n === null ? "" : n < 0 ? (n === -1 ? "since yesterday" : `${-n} days late`) : n > 0 ? `due ${lfDM(it.due)}` : here ? "" : `today${it.time ? " " + it.time : ""}`;
  return [due, here && `at ${here}`, it.effort ? effTxt(it.effort) : ""].filter(Boolean);
}
function wsTaskRow({ it, why, h, at }) {
  const id = esc(it.id),
    name = esc(it.title);
  return `<li class="t-${why}" data-h="${h}"><button type="button" class="hmCk" role="checkbox" aria-checked="false" data-ck="${id}" title="Hold briefly, or press Enter" aria-label="Hold or press Enter to finish: ${name}"></button><button type="button" class="nm" data-lf="wsTask" data-id="${id}" title="Open the task">${name}</button><small>${at ? `${esc(lfDayText(at.slice(0, 10)))}${it.effort ? " · " + effTxt(it.effort) : ""}` : esc(wsTaskWhen(it).join(" · ")) || "any time"}</small><button type="button" class="hmPlay" data-once data-lf="wsStart" data-id="${id}" title="Start the timer" aria-label="Start: ${name}">▶</button></li>`;
}
LF_ACT.wsStart = (b) => tlStart(b.dataset.id);
wsAddCard({
  ...{ id: "tasks", label: "Today’s tasks", order: 20 },
  render() {
    const own = hmTasks(),
      all = own.length ? own : hmEarly(),
      late = all.filter((x) => x.why === "late").length,
      due = all.filter((x) => x.why === "today").length;
    const sub = [late && `<span class="red">${late} overdue</span>`, due && `${due} due today`].filter(Boolean).join(", ") || (own.length ? "nothing due, a few ideas" : all.length ? "get ahead if you like" : "");
    return hmCard("wsTasksP", {
      ...{ title: "Today’s tasks", act: { lf: "wsGo", to: "aufgaben" }, sub, cls: "hmTasks" },
      body: all.length ? `<ul class="hmL">${all.slice(0, 24).map(wsTaskRow).join("")}</ul>` : `<p class="hmCalm"><b>Nothing waits for you</b><span>${[...items.values()].some((it) => !it.done) ? "Everything else has its time in the calendar." : "There are no open tasks."}</span></p>`,
    });
  },
});
wsAddCard({ id: "water", label: "Water", order: 30, render: hwCardHtml });
