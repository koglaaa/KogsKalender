/* ---------- Redraws that come on their own never wipe what is being typed ---------- */
const TYPING = "input:not([type=checkbox]):not([type=radio]):not([type=button]),textarea,select,.euw *";
const typingIn = () => {
  const a = document.activeElement;
  /* the assistant's page keeps its field through a redraw */
  if (a?.id === "waQ") return false;
  return !!a?.matches?.(TYPING) && !!a.closest("#list,#plan,#time,#life,#ws");
};
let heldRender = false,
  pointerDown = false;
const afterPointer = [];
/* for data that arrives on its own; what the user does calls render() directly */
function refresh() {
  if (typingIn()) {
    heldRender = true;
    renderTop();
    return;
  }
  render();
}
/* run fn now, or once the click that is under way has reached its target */
function afterClick(fn) {
  if (pointerDown) afterPointer.push(fn);
  else fn();
}
function pointerEnd() {
  pointerDown = false;
  for (const fn of afterPointer.splice(0)) setTimeout(fn, 0);
}
addEventListener(
  "pointerdown",
  () => {
    pointerDown = true;
  },
  true,
);
/* a native select list or menu can swallow the pointerup */
for (const ev of ["change", "contextmenu"])
  addEventListener(
    ev,
    (e) => {
      if (pointerDown && (ev !== "change" || e.target.tagName === "SELECT")) pointerEnd();
    },
    true,
  );
for (const ev of ["pointerup", "pointercancel", "dragend", "keydown", "blur"])
  addEventListener(
    ev,
    (e) => {
      if (pointerDown && (ev !== "blur" || e.target === window)) pointerEnd();
    },
    true,
  );
/* a selector that finds the focused control again after a redraw */
function focusKey(el) {
  if (!el || el === document.body) return "";
  if (el.id) return "#" + CSS.escape(el.id);
  const data = [...el.attributes]
    .filter((a) => a.name.startsWith("data-") && a.name !== "data-src")
    .map((a) => `[${a.name}="${CSS.escape(a.value)}"]`)
    .join("");
  return data ? el.tagName.toLowerCase() + data : "";
}
function flushRender() {
  if (!heldRender || typingIn()) return;
  const key = focusKey(document.activeElement);
  render();
  if (key && document.activeElement === document.body) document.querySelector(key)?.focus();
}
document.addEventListener("focusout", () => {
  if (heldRender) afterClick(() => setTimeout(flushRender, 0));
});
/* Draws the page for the current tab. The week controls sit inside what gets redrawn, so they are taken out
   first and put back afterwards; the Overview's day grid keeps its scroll position. */
function render() {
  const grid = document.querySelector("#plan .pwrap.ov>.pgrid"),
    top = grid ? grid.scrollTop : 0;
  parkCalCtl();
  drawPage();
  wsShell();
  placeChrome();
  if (tab === "kalender") fitMonth();
  if (tab !== "plan" || isPhone()) return;
  fitOv();
  const drawn = document.querySelector("#plan .pwrap.ov>.pgrid");
  if (drawn && grid && drawn !== grid) drawn.scrollTop = top;
}
/* an event is being moved, resized or drawn on the grid: no redraw under the pointer */
const gridDragging = () =>
  (typeof evDrag !== "undefined" && evDrag && evDrag.on) ||
  (typeof rzDrag !== "undefined" && rzDrag) ||
  (typeof crt !== "undefined" && crt && crt.on);
/* which of the areas the current tab shows; on a phone the tasks are the Overview's feed, without the table */
function showAreas() {
  if (wsIsPage()) {
    for (const id of ["list", "plan", "time", "life", "views"]) $(id).hidden = true;
    return;
  }
  if (isPhone()) {
    $("time").hidden = tab !== "time";
    $("life").hidden = tab !== "life";
    const search = tab === "plan" && !!st.q.trim();
    $("list").hidden = !search;
    $("plan").hidden = tab !== "plan" || search;
    $("views").hidden = true;
  } else {
    $("list").hidden = tab !== "aufgaben";
    $("plan").hidden = tab !== "plan";
    $("views").hidden = tab !== "aufgaben";
    $("time").hidden = tab !== "time";
    $("life").hidden = tab !== "life";
  }
}
/* why the list is empty: the search, category and filters that are on */
function filterReason() {
  const view = (VIEWS.find((x) => x[0] === st.view) || [, ""])[1];
  return [
    st.q.trim() ? `matching “${esc(st.q.trim())}”` : "",
    st.cat !== "all" ? `in ${esc(st.cat)}` : "",
    ["sched", "due", "kind"].some((k) => fv(k) !== "any") ? "with the current filters" : "",
    st.view !== "all" ? `under “${esc(view)}”` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
function emptyListHtml() {
  if (!items.size)
    return `<div class="empty"><b>No tasks yet.</b><span>Create the first one with “New task” or type it into the AI field.</span></div>`;
  const why = filterReason();
  return `<div class="empty"><b>No tasks ${why || "here"}.</b>${why ? `<span>Try a different filter, or show everything.</span><button type="button" class="aib sec" data-clearf="1">Clear filters</button>` : ""}</div>`;
}
function bucketHtml(list, [k, l]) {
  const g = list.filter((i) => bucket(i) === k);
  if (!g.length) return "";
  const m = g.reduce((s, i) => s + (+i.effort || 0), 0);
  return `<section class="grp"><h2 class="${k === "over" ? "over" : ""}"><span>${l} (${g.length})</span><span>${k !== "done" && m ? esc(effTxt(m)) : ""}</span></h2><ul>${rowsHtml(g)}</ul></section>`;
}
/* the list below the Overview on a phone (search results) */
function drawList() {
  const focused = document.activeElement?.dataset?.ck;
  $("list").classList.remove("desk");
  const v = visible()
    .filter((it) => !isPart(it))
    .sort(cmpWork);
  if (!v.length) {
    $("list").innerHTML = emptyListHtml();
    return;
  }
  $("list").classList.toggle("compact", listCompact());
  $("list").classList.toggle("cmp", listCompact());
  $("list").innerHTML =
    BK.map((b) => bucketHtml(v, b)).join("") +
    `<p class="hint">On your phone: swipe right to tick off, swipe left to reschedule.</p>`;
  if (focused) {
    const b = document.querySelector(`#list [data-ck="${CSS.escape(focused)}"]`);
    b && b.focus();
  }
}
function drawTasks() {
  if (!loaded) {
    $("list").innerHTML = `<p class="empty">Loading …</p>`;
    return;
  }
  if (isPhone()) return drawList();
  /* the list is only seen under Tasks: drawn behind the calendar it would be work for nothing */
  if (tab !== "aufgaben") {
    $("list").classList.remove("desk");
    return $("list").replaceChildren();
  }
  if (st.view === "done") renderArchive();
  else renderDesk();
}
function drawPage() {
  heldRender = false;
  needRender = !!gridDragging();
  if (needRender) return;
  renderTop();
  lfPaintBadge();
  if ((tab === "aufgaben" && isPhone()) || (wsIsPage() && !wsOn())) {
    tab = "plan";
    renderTabs();
  }
  showAreas();
  if (tab === "kalender") renderCal();
  if (tab === "plan") renderPlan();
  if (tab === "time") return renderTime();
  if (tab === "life") return renderLife();
  if (wsIsPage()) return renderWs();
  drawTasks();
}
