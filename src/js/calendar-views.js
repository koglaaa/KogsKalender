/* ---- Calendar tab: the month, the phone's time grid and its agenda ---- */
let mDay = null;
const openTasks = () => [...items.values()].filter((it) => !it.done && inCat(it));
function monthEntryHtml(x) {
  if (x.allDay) return `<div class="e bar c-${esc(x.cat)}"><span>${esc(x.ev.summary || "Event")}</span></div>`;
  return `<div class="e"><span class="dot d-${esc(x.cat)}"></span><b>${hm(x.s)}</b><span>${esc(x.ev.summary || "Event")}</span></div>`;
}
const monthDueHtml = (it) =>
  `<div class="e due"><span class="dot" style="background:var(--red)"></span><span>Due: ${esc(it.title)}</span></div>`;
function monthLoadHtml(load) {
  if (!load) return "";
  return `<div class="ld${load > 360 ? " hi" : ""}" title="${esc(hTxt(load))} booked"><i style="width:${Math.min(100, Math.round((load / 480) * 100))}%"></i><span>${esc(hTxt(load))}</span></div>`;
}
function monthCellClass(d) {
  const wd = d.getDay();
  return `mc${d.getMonth() !== anchor.getMonth() ? " out" : ""}${wd === 0 || wd === 6 ? " we" : ""}${ymd(d) === ymd(today()) ? " today" : ""}`;
}
/* one day of the month: at most four lines, the last one says how many more there are */
function monthCellHtml(d, all) {
  const k = ymd(d),
    load = dayLoad(all, d);
  const lines = [
    ...dayEvents(all, d).map(monthEntryHtml),
    ...openTasks()
      .filter((it) => it.due === k)
      .map(monthDueHtml),
  ];
  const N = 4,
    shown = lines.length > N ? lines.slice(0, N - 1) : lines,
    more = lines.length - shown.length;
  return `<button type="button" class="${monthCellClass(d)}" data-day="${k}" aria-label="${esc(dshort(d))}: ${lines.length} entries"><span class="n">${d.getDate()}</span>${d.getDay() === 1 ? `<span class="cwm">Week ${isoWeek(d)}</span>` : ""}${shown.join("")}${more > 0 ? `<div class="e more">+${more} more</div>` : ""}${monthLoadHtml(load)}</button>`;
}
/* the chosen day, listed under the month */
function monthDayListHtml(all) {
  const d = parse(mDay),
    de = dayEvents(all, d),
    tk = openTasks()
      .filter((it) => it.due === mDay)
      .sort(cmp);
  const body =
    de.length || tk.length
      ? `<ul>${de.map(evHtml).join("")}${tk.map(rowHtml).join("")}</ul>`
      : `<p class="calnote">Nothing on this day.</p>`;
  return `<section class="mdlist"><h2><span>${esc(dshort(d))}${mDay === ymd(today()) ? " · today" : ""}</span><button type="button" class="linkb" data-openweek="${mDay}">Open week</button></h2>${body}</section>`;
}
function renderMonth(s, all) {
  $("wLbl").textContent = anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const cells = Array.from({ length: 42 }, (_, i) => addDays(s, i));
  const heads = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => `<div class="wd">${w}</div>`).join("");
  $("cal").innerHTML =
    calTop() + `<div class="month">${heads}${cells.map((d) => monthCellHtml(d, all)).join("")}</div>`;
  if (!mDay || !cells.some((d) => ymd(d) === mDay)) return;
  $("cal").insertAdjacentHTML("beforeend", monthDayListHtml(all));
  const c = $("cal").querySelector(`.mc[data-day="${mDay}"]`);
  c && c.classList.add("picked");
}
/* hours of the other calendar events in the shown days, per category */
function catSumHtml(label, from, to) {
  const sum = {};
  const counts = (x) => !x.allDay && !x.dld && x.ev.transparency !== "transparent" && !isBlk(x.ev);
  for (const x of allEvents(false))
    if (counts(x) && x.s >= from && x.s < to) sum[x.cat] = (sum[x.cat] || 0) + (x.end - x.s) / 6e4;
  return `<div class="catsum"><span>${label} in the calendar:</span>${CATS.map((c) => `<span><span class="dot d-${c}"></span> ${c} <b>${hTxt(sum[c] || 0)}</b></span>`).join("")}</div>`;
}
/* "Not scheduled yet": a task to drag onto the calendar; pick: it can also be chosen by a tap */
function poolChipHtml(it, pick, sel) {
  const cls = pick && sel && sel.id === it.id ? " on" : "",
    attrs = pick ? ` data-pick="${esc(it.id)}"` : "";
  return `<div class="chipt${cls}" draggable="true" data-drag="${esc(it.id)}"${attrs}>${esc(it.title)}<small>${esc([it.cat, it.due ? "due " + dshort(parse(it.due)) : "", effTxt(+it.effort)].filter(Boolean).join(" · "))}</small></div>`;
}
function poolHtml(hint, pick, sel) {
  const pool = openTasks()
    .filter((it) => !it.plan)
    .sort(cmp)
    .slice(0, 30);
  const chips = pool.map((it) => poolChipHtml(it, pick, sel)).join("");
  return `<aside class="pool"><h2><span>Not scheduled yet</span></h2><p class="calnote" style="padding:0 0 8px">${hint}</p>${chips || `<p class="calnote">Everything is scheduled.</p>`}</aside>`;
}
function renderPhoneGrid(s, e, all) {
  const sel = selId && items.get(selId) && !items.get(selId).done ? items.get(selId) : null;
  const catsum = catSumHtml(isPhone() ? "These days" : "This week", s, e);
  $("cal").innerHTML =
    calTop() +
    catsum +
    `<div class="calwrap dnd gw"><div>${gridHtml(gridDays(s), sel, openTasks(), all)}</div>${poolHtml("Drag onto the grid to find a free slot.", true, sel)}</div>`;
  scrollToToday($("cal"));
}
function agendaDayHtml(d, all) {
  const k = ymd(d),
    t0 = ymd(today()),
    load = dayLoad(all, d);
  const tasks = openTasks()
    .filter((it) => it.due === k)
    .sort(cmp);
  return `<section class="day${k === t0 ? " today" : ""}" data-dropday="${k}"><h2><span>${dshort(d)}${k === t0 ? " · today" : ""}</span><span class="load${load > 360 ? " hi" : ""}">${load ? hTxt(load) + " booked" : ""}</span></h2><ul>${dayEvents(all, d).map(evHtml).join("")}${tasks.map(rowHtml).join("")}</ul></section>`;
}
function renderAgenda(s, all) {
  const html = Array.from({ length: 7 }, (_, i) => agendaDayHtml(addDays(s, i), all)).join("");
  const catsum = catSumHtml("This week", s, addDays(s, 7));
  $("cal").innerHTML =
    calTop() +
    catsum +
    `<div class="calwrap dnd"><div>${html}<p class="calnote">Events come straight from your Google calendars Privat, Uni and Tutoring. Hours count events plus the effort of tasks due. Over 6 h is highlighted.</p></div>${poolHtml("Drag onto a day to find a free slot.", false, null)}</div>`;
}
function renderCal() {
  const [s, e] = rangeNow(),
    all = allEvents();
  if (calMode === "month") return renderMonth(s, all);
  wkLabel(s);
  if (calMode === "week") return renderPhoneGrid(s, e, all);
  renderAgenda(s, all);
}
