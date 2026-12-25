/* ---- Workspace: Today, what is next and what needs a decision ----
   Small cards that lead to the app that owns the detail. Unknown is never shown as nothing: a calendar that was not read,
   goals without entries and food without a copy each say so. */

/* ---------- layout ---------- */
/* every card with its place: the stored order first, new cards behind it */
function wsCardList() {
  const order = wsSet().order,
    at = (c) => (order.includes(c.id) ? order.indexOf(c.id) : 100 + c.order);
  return [...WS_CARDS].sort((a, b) => at(a) - at(b));
}
/* cards from left to right into the shortest of n columns; the last one of a column takes the height that is left */
function wsColumns(cards, n) {
  const cols = Array.from({ length: n }, () => ({ rows: 0, html: [] }));
  for (const card of cards) {
    const { html, rows } = card.render(),
      col = cols.reduce((a, b) => (b.rows < a.rows ? b : a));
    col.rows += rows + 3;
    col.html.push(html);
  }
  return cols
    .filter((c) => c.html.length)
    .map((c) => `<div class="wsCol">${c.html.join("")}</div>`)
    .join("");
}
const wsShown = () => {
  const hidden = wsSet().cards;
  return wsCardList().filter((c) => hidden[c.id] !== false && c.need());
};
function wsTodayHtml() {
  const now = new Date(),
    cards = wsShown(),
    wide = isPhone() ? 1 : innerWidth > 1250 ? 3 : 2;
  const date = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const ask = `<form class="wsAskQ" id="wsQuick"><input id="wsQuickQ" autocomplete="off" placeholder="Ask Guide about your week, goals or food …" aria-label="Ask Guide"><button type="submit" class="tb">Ask</button></form>`;
  return `${wsHeadHtml({ title: date, note: `Week ${isoWeek(now)}`, mid: ask, acts: WS_NEW })}
<div class="wsBody" data-fit><div class="wsScroll" data-keep="wsToday">${wsLeadHtml(now)}<div class="wsCols n${wide}">${
    cards.length
      ? wsColumns(cards, wide)
      : `<p class="lfQuiet">All cards are hidden. <button type="button" class="tb" data-lf="wsSettings">Choose cards</button></p>`
  }</div></div></div>`;
}
LF_ACT.wsNew = () => openForm();
wsAddPage({ id: "today", label: "Today", render: (el) => lfHtml(el, wsTodayHtml()) });
document.addEventListener("submit", (e) => {
  if (e.target.id !== "wsQuick") return;
  e.preventDefault();
  const text = $("wsQuickQ").value.trim();
  if (!text) return $("wsQuickQ").focus();
  $("wsQuickQ").value = "";
  setTab("assistant");
  wsAsk(text);
});
/* "now" and "in 20 min" move on by themselves */
setInterval(() => {
  if (tab === "today" && !typingIn() && !document.hidden) wsDraw();
}, 60000);

/* ---------- the line on top: what is next, what to do, one suggestion ---------- */
/* {on, next}: the running event and the next one of today; null while the calendar is not known */
function wsNowNext(now) {
  if (!lfCalReady()) return null;
  const list = wsDayEvents(today()).filter((x) => !x.allDay && x.ev.transparency !== "transparent");
  return { on: list.find((x) => x.s <= now && x.end > now), next: list.find((x) => x.s > now) };
}
const wsIn = (d, now) => {
  const m = Math.round((d - now) / 6e4);
  /* a number never stands apart from its unit */
  return m < 1 ? "now" : ("in " + effTxt(m)).replace(/ /g, "\u00a0");
};
const wsEvButton = (x) =>
  x.ev.id
    ? `<button type="button" class="nm" data-lf="wsEvent" data-cat="${esc(x.cat)}" data-id="${esc(x.ev.id)}" title="Show details">${esc(x.ev.summary || "Event")}</button>`
    : `<b>${esc(x.ev.summary || "Event")}</b>`;
LF_ACT.wsEvent = (b) => openEvDetails(b.dataset.cat, b.dataset.id);
LF_ACT.wsRetry = () => planRetry();
function wsLeadNow(now) {
  if (tlTimer) {
    const title = items.get(tlTimer.taskId)?.title || tlTimer.title || "Work";
    return `<h3 aria-level="2">${tlTimer.pausedAt ? "Timer paused" : "Timer running"}</h3><p class="wsLt">${esc(title)}</p><p class="wsLs">since ${hmMs(tlTimer.startMs)}</p><button type="button" class="tb" data-lf="wsGo" data-to="time">Open the timer</button>`;
  }
  const at = wsNowNext(now);
  if (!at) {
    if (!calErr) return `<h3 aria-level="2">Next</h3><p class="wsLs">Reading your calendar …</p>`;
    return `<h3 aria-level="2">Next</h3><p class="wsLs">${esc(calErr)}</p><button type="button" class="tb" data-lf="wsRetry">Try again</button>`;
  }
  const { on, next } = at,
    then = next ? `${on ? "Then " : ""}${hm(next.s)} ${esc(next.ev.summary || "Event")}, ${wsIn(next.s, now)}` : "";
  if (on)
    return `<h3 aria-level="2">Now</h3><p class="wsLt">${wsEvButton(on)}</p><p class="wsLs">until ${ymd(on.end) === ymd(now) ? hm(on.end) : "tomorrow"}${then ? ". " + then : ", nothing after it today"}</p>`;
  if (next) return `<h3 aria-level="2">Next</h3><p class="wsLt">${wsEvButton(next)}</p><p class="wsLs">${hm(next.s)}–${hm(next.end)}, ${wsIn(next.s, now)}</p>`;
  return `<h3 aria-level="2">Next</h3><p class="wsLt">No more appointments today</p>`;
}
function wsLeadTask() {
  /* the running task stands beside it already */
  const list = wsTasks(),
    it = list.find((x) => x.id !== tlTimer?.taskId),
    open = [...items.values()].filter((x) => !x.done && !isPart(x)).length,
    wait = open - list.length;
  const can = wait > 0 ? `${lfCount(wait, "more tasks")} can wait` : "";
  if (!it) return `<h3 aria-level="2">Do first</h3><p class="wsLt">Nothing is due in the next three days</p><p class="wsLs">${can}</p>`;
  const id = esc(it.id),
    plan = it.plan || tlNextPlaced([it]) || liveSubs(it).length ? "" : `<button type="button" class="tb" data-lf="wsPlan" data-id="${id}">Schedule</button>`;
  return `<h3 aria-level="2">Do first</h3><p class="wsLt"><button type="button" class="nm" data-lf="wsTask" data-id="${id}" title="Open the task">${esc(it.title)}</button></p><p class="wsLs">${esc(wsTaskWhen(it).join(" · "))}${can ? ". " + can : ""}</p><button type="button" class="tb${tlTimer ? "" : " pri"}" data-once data-lf="wsStart" data-id="${id}">▶ Start</button>${plan}`;
}
LF_ACT.wsStart = (b) => tlStart(b.dataset.id);
LF_ACT.wsPlan = (b) => openPlan(b.dataset.id);
/* the most pressing decision, in the same words as under Insights; the card below shows the ones after it */
const wsFirstDecision = () => (wsSet().cards.decide === false || !lfNiGoals().length ? null : wsDecisions()[0] || null);
function wsLeadHtml(now) {
  const first = wsFirstDecision();
  return `<section class="wsLead${first ? "" : " two"}" aria-label="Now">${[wsLeadNow(now), wsLeadTask(), first && `<h3 aria-level="2">To decide</h3>${lfMask(lfNiCard(first))}`]
    .filter(Boolean)
    .map((html) => `<div>${html}</div>`)
    .join("")}</section>`;
}

/* ---------- agenda ---------- */
const WS_AGENDA_DAYS = 3;
function wsEventRow(x, now) {
  const on = !x.allDay && x.s <= now && x.end > now,
    past = !x.allDay && x.end <= now;
  return `<li class="${on ? "on" : past ? "past" : ""}"><span class="tm">${x.allDay ? "all day" : `${hm(x.s)}–${hm(x.end)}`}</span><span class="dot d-${esc(x.cat)}"></span>${wsEvButton(x)}${on ? "<small>now</small>" : ""}</li>`;
}
const wsDayEvents = (d) => dayEvents(allEvents(false), d).filter((x) => !x.dld);
function wsAgendaBody(now) {
  const known = !!calIds && Object.keys(calIds).every((k) => evs[k]) && calReadAt > 0;
  const note = calErr
    ? `<p class="wsStale" role="status">${esc(calErr)}${known ? ` Shown as read at ${hmMs(calReadAt)}.` : ""} <button type="button" class="tb" data-lf="wsRetry">Try again</button></p>`
    : "";
  if (note && !known) return note;
  if (!note && !lfCalReady()) return `<p class="lfQuiet">Reading your calendar …</p>`;
  const day = (d) => (ymd(d) === ymd(today()) ? "Today" : ymd(d) === ymd(addDays(today(), 1)) ? "Tomorrow" : esc(dshort(d)));
  const part = ({ from, to, list }) =>
    list.length
      ? `<h5 aria-level="3">${day(from)}${ymd(from) === ymd(addDays(today(), 1)) ? ", " + esc(dshort(from)) : ""}</h5><ul class="wsEv">${list.map((x) => wsEventRow(x, now)).join("")}</ul>`
      : `<p class="wsFree"><b>${day(from)}${ymd(from) === ymd(to) ? "" : " to " + (day(to) === "Tomorrow" ? "tomorrow" : day(to))}</b> nothing planned</p>`;
  return note + wsAgendaParts().map(part).join("");
}
/* today and the next days with something in them; free days in a row are one part. Days after the two weeks that are read
   are not known and not named */
function wsAgendaParts() {
  const parts = [],
    left = 14 - ((today().getDay() + 6) % 7);
  let busy = 0;
  for (let i = 0; i < left && busy < WS_AGENDA_DAYS; i++) {
    const d = addDays(today(), i),
      list = wsDayEvents(d),
      last = parts.at(-1);
    if (list.length) busy++;
    if (!list.length && last && !last.list.length) last.to = d;
    else parts.push({ from: d, to: d, list });
  }
  /* free days at the end say nothing new, unless there is nothing else */
  if (parts.length > 2 && !parts.at(-1).list.length) parts.pop();
  return parts;
}
wsAddCard({
  ...{ id: "agenda", label: "Agenda", order: 10 },
  render() {
    let rows = 2;
    if (lfCalReady() && !calErr) for (const p of wsAgendaParts()) rows += 1 + p.list.length;
    return {
      rows,
      html: lfPanel("wsAgenda", {
        ...{ title: "Agenda", body: wsAgendaBody(new Date()) },
        actions: `<button type="button" class="tb" data-lf="wsGo" data-to="calendar">Calendar</button>`,
      }),
    };
  },
});

/* ---------- tasks ---------- */
/* overdue, due in the next three days, or with a block today */
function wsTasks() {
  const t0 = ymd(today());
  return [...items.values()]
    .filter((it) => !it.done && !isPart(it))
    .filter((it) => (it.due && days(it.due) <= 3) || (tlNextPlaced([it]) || it.plan?.start || "").slice(0, 10) === t0)
    .sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
}
/* ["Due …", "today 14:00", "no time planned"], as far as they apply. A rest that "Continue later" has placed counts too:
   it stands in the planner only, not in the calendar */
function wsTaskWhen(it) {
  const next = tlNextPlaced([it, ...kidDocs(it)]) || it.plan?.start || "",
    block = next.slice(0, 10) === ymd(today()) ? `today ${next.slice(11, 16)}` : "",
    open = it.due && !next && !liveSubs(it).length;
  return [it.due ? "Due " + dueTxt(it) : "", block, open ? "no time planned" : ""].filter(Boolean);
}
function wsTaskRow(it) {
  const late = it.due && days(it.due) < 0,
    line = wsTaskWhen(it).join(" · ");
  return `<li><span class="dot d-${esc(it.cat)}"></span><button type="button" class="nm" data-lf="wsTask" data-id="${esc(it.id)}" title="${esc(it.title)}">${esc(it.title)}</button><small class="${late ? "red" : ""}">${esc(line)}</small></li>`;
}
wsAddCard({
  ...{ id: "tasks", label: "Tasks", order: 20 },
  /* the first one stands on top under "Do first" */
  need: () => wsTasks().length > 1,
  render() {
    const all = wsTasks(),
      first = all.find((x) => x.id !== tlTimer?.taskId),
      list = all.filter((x) => x !== first && x.id !== tlTimer?.taskId),
      top = list.slice(0, 7);
    const more = list.length > top.length ? `<p class="wsNext">${list.length - top.length} more under Tasks</p>` : "";
    return {
      rows: Math.max(1, top.length) * 1.4 + 1,
      html: lfPanel("wsTasksP", {
        ...{ title: "Next tasks", sub: "due soon or planned today" },
        body: `<ul class="wsTk">${top.map(wsTaskRow).join("")}</ul>${more}`,
        actions: `<button type="button" class="tb" data-lf="wsGo" data-to="aufgaben">All</button>`,
      }),
    };
  },
});

/* ---------- decisions, goals, training, money: read from Life ---------- */
/* while amounts are hidden, the insights about money stay under Insights: their text names amounts */
const wsDecisions = () => lfNiNow().list.filter((i) => wsSet().money || i.area !== "finance");
wsAddCard({
  ...{ id: "decide", label: "To decide", order: 30 },
  need: () => lfNiGoals().length > 0 && wsDecisions().length > 1,
  render() {
    const list = wsDecisions().slice(1, 4);
    return {
      rows: list.length * 4,
      html: lfPanel("wsDecide", {
        title: "Then to decide",
        body: `<div class="wsIns">${list.map(lfNiCard).join("")}</div>`,
        actions: `<button type="button" class="tb" data-lf="wsGo" data-to="insights">All ${lfNiNow().list.length}</button>`,
      }),
    };
  },
});
wsAddCard({
  ...{ id: "goals", label: "Goals this week", order: 40 },
  render() {
    const goals = lfGoals();
    if (goals.length) return { rows: goals.filter(lfRhythm).length + 4, html: lfWeekPanel(goals) };
    return {
      rows: 4,
      html: lfPanel("wsGoals", {
        title: "Goals",
        body: `<p class="lfQuiet">No goals for ${lfYear()} yet. A few questions turn what you want from the year into weekly steps.</p><button type="button" class="tb pri" data-lf="wizard">Start the questions</button>`,
      }),
    };
  },
});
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
wsAddCard({
  ...{ id: "training", label: "Training", order: 50 },
  need: () => lfGoals().some((g) => g.area === "fitness"),
  render() {
    const { goals, ahead, ask } = wsTraining(),
      next = ahead[0];
    const line = next
      ? `<p class="wsBig"><b>${esc(goals.get(next.g).name)}</b><span>${lfDayText(lfYmd(next.s))} ${hmMs(next.s)}–${hmMs(next.e)}, planned</span></p>`
      : `<p class="lfQuiet">No session planned in the calendar.</p>`;
    const open = ask.length ? `<p class="wsNext">${lfCount(ask.length, "sessions")} not confirmed yet, see This week</p>` : "";
    return {
      rows: 3,
      html: lfPanel("wsTrain", {
        ...{ title: "Training", body: line + open, cls: "pTrain" },
        actions: `<button type="button" class="tb" data-lf="wsGo" data-to="week">Plan sessions</button>`,
      }),
    };
  },
});
wsAddCard({
  ...{ id: "money", label: PRODUCTS.ledger.name, order: 70 },
  need: () => lfGoals().some((g) => g.area === "finance"),
  render() {
    const shown = wsSet().money,
      goals = lfGoals().filter((g) => g.area === "finance");
    const row = (g) => {
      const s = lfStatsOf(g.id);
      return `<li><button type="button" class="nm" data-lf="openGoal" data-id="${esc(g.id)}">${esc(g.name)}</button>${shown ? wsMoneyLine(g, s) : `<span aria-label="hidden">••••</span>`}</li>`;
    };
    return {
      rows: goals.length * 1.4 + 1,
      html: lfPanel("wsMon", {
        ...{ title: PRODUCTS.ledger.name, sub: "money goals", cls: "pLedger", body: `<ul class="wsMny${shown ? "" : " mask"}">${goals.map(row).join("")}</ul>` },
        actions: `<button type="button" class="tb" data-lf="wsPeek" aria-pressed="${shown}">${shown ? "Hide" : "Show"}</button><button type="button" class="tb" data-lf="wsGo" data-to="ledger">Open</button>`,
      }),
    };
  },
});
/* remaining and ahead are two figures: what is left to the target, and the distance to where it should be by now */
function wsMoneyLine(g, s) {
  const total = g.kind === "total" && !["waiting", "nodata"].includes(s.state),
    gap = total ? lfRound(s.value - s.expected) : 0;
  const more = total
    ? `${lfQty(g, Math.max(0, s.target - s.value))} remaining, ${gap ? `${lfQty(g, Math.abs(gap))} ${gap > 0 ? "ahead" : "behind"}` : "on plan"}`
    : lfStateOf(g, s)[1];
  return `<span>${esc(lfFigures(g, s)[0])}<small>${esc(more)}</small></span>`;
}
LF_ACT.wsPeek = () => wsChange({ money: !wsSet().money });
