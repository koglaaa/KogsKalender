/* ---- Overview: the week grid with today's box and the task lists beside it (stacked on a phone) ---- */
/* the open tasks of the lists, split into due, scheduled today, next 7 days and later */
function overviewSplit(openF) {
  const t0 = ymd(today());
  const due = openF.filter((it) => it.due && days(it.due) <= 0).sort(cmp);
  const planToday = (x) => !x.done && x.plan && ymd(parseDT(x.plan.start)) === t0;
  const scheduled = openF.filter((it) => !due.includes(it) && [it, ...kidDocs(it)].some(planToday));
  const taken = new Set([...due, ...scheduled]);
  const soon = openF.filter((it) => !taken.has(it) && it.due && days(it.due) <= 7).sort(cmp);
  for (const it of soon) taken.add(it);
  const later = openF.filter((it) => !taken.has(it)).sort(cmpWork);
  return { due, scheduled, soon, later };
}
function overviewData() {
  const [s] = rangeNow(),
    all = allEvents(),
    now = new Date(),
    tt = today();
  const open = [...items.values()].filter((it) => !it.done && (st.cat === "all" || it.cat === st.cat)),
    openF = open.filter(fOK).filter((it) => !isPart(it));
  const sel = selId && items.get(selId) && !items.get(selId).done ? items.get(selId) : null,
    tde = dayEvents(all, tt).filter((x) => !x.dld);
  return {
    s,
    all,
    now,
    tt,
    open,
    openF,
    sel,
    tde,
    load: dayLoad(all, tt),
    nx: tde.find((x) => !x.allDay && x.end > now),
    ...overviewSplit(openF),
  };
}
/* phone: one line that sums up the day */
function briefHtml({ due, load, nx, now }) {
  const tasks = due.length ? due.length + (due.length === 1 ? " task" : " tasks") + " due" : "No tasks due";
  const next = nx
    ? `, ${nx.s <= now ? "now" : "next " + hm(nx.s)}: ${esc(nx.ev.summary || "Event")}`
    : ", no more events today";
  return `<p class="brief"><b>${tasks}</b>, ${load ? hTxt(load) + " booked today" : "nothing booked today"}${next}.</p>`;
}
/* due within three days without a block that ends in time */
function dueWithoutBlock(it) {
  if (allSplit(it) || !it.due || !(days(it.due) >= 0 && days(it.due) <= 3)) return false;
  const none = !it.plan && (!+it.effort || +it.effort >= 30);
  return none || !!(it.plan?.end && parseDT(it.plan.end) > dlEnd(it));
}
function alertHtml(open) {
  const list = open.filter(dueWithoutBlock);
  if (!list.length) return "";
  return `<div class="alert" tabindex="0" title="${esc(list.map((it) => it.title).join(", "))}"><span class="alTx"><b>${list.length} due within 3 days without a block in time:</b> ${list.map((it) => esc(it.title)).join(", ")}</span></div>`;
}
/* "Later" opens and closes its list */
const listHead = (t, l) =>
  `<h2><span${t === "Later" ? ` role="button" tabindex="0" data-later aria-expanded="${laterOpen}"` : ""}>${t} (${l.length})</span><span title="Sum of task estimates">${esc(estLbl(l))}</span></h2>`;
function listHtml(t, l, empty) {
  if (l.length) return `${listHead(t, l)}<ul>${rowsHtml(l)}</ul>`;
  return empty ? `<h2><span>${t}</span></h2><p class="calnote" style="padding:4px 0 8px">${empty}</p>` : "";
}
function dueDayLabel(k) {
  if (!k) return "No deadline";
  const d = parse(k),
    n = days(k);
  const b = WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".";
  return n === 1 ? "Tomorrow · " + b : n === 0 ? "Today · " + b : b;
}
/* a list that the Inbox view groups by deadline day */
function viewListHtml(t, l, view) {
  if (vw(view) !== "inbox") return listHtml(t, l);
  if (!l.length) return "";
  const byDay = new Map();
  for (const it of l) {
    const k = it.due || "";
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(it);
  }
  const keys = [...byDay.keys()].sort((a, b) => (!a ? 1 : !b ? -1 : a < b ? -1 : 1));
  return (
    listHead(t, l) +
    keys
      .map(
        (k) =>
          `<h3 class="dayh${k && days(k) <= 1 ? " soon" : ""}">${esc(dueDayLabel(k))}</h3><ul>${rowsHtml(byDay.get(k))}</ul>`,
      )
      .join("")
  );
}
const nextEventRow = (cls, x, lead) =>
  `<div class="nextup${cls}"><span class="dot d-${esc(x.cat)}"></span><span>${lead}: <b>${esc(x.ev.summary || "Event")}</b></span><span class="tm">${hm(x.s)}–${hm(x.end)}</span></div>`;
/* what runs now or comes next; while something runs, also what follows it */
function nextUpHtml({ nx, now, tde }) {
  if (!nx) return `<p class="calnote" style="padding:4px 0 0">No more events today.</p>`;
  const mn = Math.round((nx.s - now) / 6e4);
  const first = nextEventRow("", nx, nx.s <= now ? "Now" : mn < 60 ? "In " + mn + " min" : "At " + hm(nx.s));
  if (nx.s > now) return first;
  const n2 = tde.find((x) => !x.allDay && x !== nx && x.s >= nx.s && x.s > now && !(x.ev && isBlk && isBlk(x.ev)));
  return first + (n2 ? nextEventRow(" n2", n2, "Next") : "");
}
const doneOnDay = (it, k) => it.done && it.doneAt && ymd(new Date(it.doneAt)) === k;
const inCat = (it) => st.cat === "all" || it.cat === st.cat;
/* ring "n of m done today" */
function todayRingHtml(openCount) {
  const t0 = ymd(today());
  const dn = [...items.values()].filter((it) => doneOnDay(it, t0) && inCat(it)).length,
    tot = dn + openCount;
  if (!tot) return "";
  const f = dn / tot,
    C = 2 * Math.PI * 9;
  return `<span class="tring" role="img" aria-label="${dn} of ${tot} done today"><svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="9" class="tr0"/>${dn ? `<circle cx="12" cy="12" r="9" class="tr1" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}"/>` : ""}</svg><em>${dn} of ${tot} done</em></span>`;
}
/* finished today; the phone shows everything that is finished */
function doneListHtml() {
  const all = isPhone(),
    t0 = ymd(today());
  const list = [...items.values()]
    .filter((it) => it.done && !isPart(it) && (all || doneOnDay(it, t0)) && inCat(it))
    .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
    .slice(0, 60);
  if (!list.length) return "";
  return `<details class="donet"><summary>${all ? "Completed" : "Done today"} (${list.length})</summary><ul>${list.map(rowHtml).join("")}</ul></details>`;
}
/* the side panel can be put away, remembered on this device */
let sideOff = false;
try {
  sideOff = localStorage.getItem("todo-side") === "0";
} catch {
  /* no stored state of the panel (storage blocked or not readable): it stays open */
}
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-side]")) return;
  sideOff = !sideOff;
  try {
    localStorage.setItem("todo-side", sideOff ? "0" : "1");
  } catch {
    /* not remembered on this device: nothing else is lost */
  }
  render();
  document.querySelector("#plan [data-side]")?.focus();
});
const sideBtn = (label, mark) =>
  `<button type="button" class="sidex" data-side aria-expanded="${!sideOff}" aria-label="${label}" title="${label}">${mark}</button>`;
/* what is left of the panel when it is put away: the way back, and that something waits there */
function sideRailHtml(m) {
  const waiting = m.open.filter(dueWithoutBlock).length + m.due.length;
  return `<section class="oside rail">${sideBtn("Show the today panel", "‹")}${waiting ? `<span class="sidew" title="${waiting} due or without a block">${waiting}</span>` : ""}</section>`;
}
/* "1h 30m", as on the Today page */
const hmLbl = (min) =>
  [Math.floor(min / 60) ? Math.floor(min / 60) + "h" : "", min % 60 ? (min % 60) + "m" : ""].filter(Boolean).join(" ");
function todayBoxHtml(m) {
  const count = m.due.length + m.scheduled.length;
  const tasks = count
    ? `<div class="${vwCls("today")}">` +
      listHtml("Due and overdue", m.due) +
      listHtml("Scheduled", m.scheduled) +
      `</div>`
    : `<p class="calnote" style="padding:6px 0 2px">No tasks due or scheduled today.</p>`;
  return `<div class="todaybox"><div class="tbh"><b>Today</b>${todayRingHtml(count)}<span>${esc(dshort(m.tt))}${m.load ? " · " + hmLbl(Math.round(m.load)) + " planned" : ""}</span>${isPhone() ? "" : sideBtn("Hide the today panel", "›")}</div>${nextUpHtml(m)}${tasks}${doneListHtml()}</div>`;
}
/* "View ▾": how each list is drawn */
function viewMenuHtml() {
  const rows = [
    ["today", "Today"],
    ["soon", "Next 7 days"],
    ["later", "Later"],
  ]
    .map(
      ([k, l]) =>
        `<div class="vwr"><span>${l}</span><div class="segc mini" role="group" aria-label="${l} view">${VWS.map(([v, n]) => `<button class="chip" type="button" data-vwk="${k}" data-vwv="${v}" aria-pressed="${vw(k) === v}">${n}</button>`).join("")}</div></div>`,
    )
    .join("");
  return `<div class="ovtg"><span>Tasks</span><details class="vwm"><summary class="chip">View ▾</summary><div class="vwp">${rows}<p class="vwh">Lines: one row per task · Inbox: title + dates, grouped by day · Cards: everything</p></div></details></div>`;
}
const noMatchHtml = () =>
  `<div class="fempty"><b>No tasks match these filters.</b><button type="button" class="linkb" data-fclear>Clear filters</button></div>`;
/* the column beside the grid; top: what stands above the today box */
function overviewSideHtml(m, top) {
  const all = m.later.length
    ? `<button type="button" class="linkb alltk" data-alltasks>All tasks in the Tasks tab →</button>`
    : "";
  return `<section class="oside">${top}${todayBoxHtml(m)}${viewMenuHtml()}<div class="${vwCls("soon")}">${viewListHtml("Next 7 days", m.soon, "soon")}</div><div class="${vwCls("later")} laterw${laterOpen ? "" : " shut"}">${viewListHtml("Later", m.later, "later")}</div>${all}${fActive() && !m.openF.length ? noMatchHtml() : ""}<p class="hint">Drag a task onto the calendar or press Schedule to see free slots.</p></section>`;
}
const overviewWrap = (m, side, cls = "") => `<div class="pwrap ov${cls}">${gridHtml(gridDays(m.s), m.sel, m.open, m.all)}${side}</div>`;
/* desktop: the warning belongs to the side column */
const overviewDesktopHtml = (m) =>
  calTop() +
  (sideOff
    ? overviewWrap(m, sideRailHtml(m), " sideoff")
    : overviewWrap(m, overviewSideHtml(m, alertHtml(m.open))));
const overviewPhoneHtml = (m) => calTop() + briefHtml(m) + alertHtml(m.open) + overviewWrap(m, overviewSideHtml(m, ""));

/* ----- around the drawing: what has to survive it ----- */
function viewMenuRestore() {
  const menu = document.querySelector("#plan .vwm");
  if (!menu) return;
  const slide = () => menu.querySelectorAll(".segc").forEach((c) => slideInd(c));
  if (vwOpen) {
    menu.open = true;
    slide();
  }
  menu.addEventListener("toggle", () => {
    if (menu.open) slide();
  });
}
const overviewPanes = () => ({
  g: document.querySelector("#plan .pwrap.ov>.pgrid"),
  o: document.querySelector("#plan .pwrap.ov>.oside"),
});
/* the first grid of a visit is scrolled to the current time */
function scrollToNow(g) {
  window.__nowScrolled = 1;
  const line = g.querySelector(".pnow");
  if (line && g.scrollHeight > g.clientHeight + 20) g.scrollTop = Math.max(0, line.offsetTop - g.clientHeight * 0.3);
}
/* heights and scroll positions of the grid and the side column, as they were before */
function restorePanes(old, was) {
  const { g, o } = overviewPanes();
  if (g && old.g) g.style.maxHeight = old.g.style.maxHeight;
  if (o && old.o) o.style.maxHeight = old.o.style.maxHeight;
  if (g) {
    if (!old.g && !window.__nowScrolled) scrollToNow(g);
    else {
      g.scrollTop = was.top;
      g.scrollLeft = was.left;
    }
  }
  if (o) o.scrollTop = was.side;
}
function markSelected(sel) {
  if (!sel) return;
  const id = CSS.escape(sel.id),
    row = $("plan").querySelector(`li.item[data-id="${id}"]`) || $("plan").querySelector(`li.part[data-part="${id}"]`);
  row && row.classList.add("selrow");
}
/* desktop: rows and parts can be dragged onto the grid */
function makeRowsDraggable() {
  if (isPhone()) return;
  $("plan")
    .querySelectorAll(".oside li.item")
    .forEach((li) => {
      if (!li.classList.contains("done")) {
        li.draggable = true;
        li.dataset.drag = li.dataset.id;
      }
    });
  $("plan")
    .querySelectorAll(".oside li.part[data-pkey]")
    .forEach((li) => (li.draggable = true));
}
/* a narrow grid starts at today's column */
function scrollToToday(root) {
  const g = root.querySelector(".pgrid"),
    today = g && g.querySelector(".pcol.today");
  if (g && today && g.scrollWidth > g.clientWidth) g.scrollLeft = today.offsetLeft - 52;
}
function renderPlan() {
  const m = overviewData();
  wkLabel(m.s);
  const html = isPhone() ? overviewPhoneHtml(m) : overviewDesktopHtml(m);
  const old = overviewPanes(),
    was = { top: old.g?.scrollTop || 0, left: old.g?.scrollLeft || 0, side: old.o?.scrollTop || 0 };
  $("plan").innerHTML = html;
  viewMenuRestore();
  restorePanes(old, was);
  markSelected(m.sel);
  makeRowsDraggable();
  scrollToToday($("plan"));
}
