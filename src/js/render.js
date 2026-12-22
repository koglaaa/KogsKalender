/* ---------- Redraws that come on their own never wipe what is being typed ---------- */
const TYPING = "input:not([type=checkbox]):not([type=radio]):not([type=button]),textarea,select,.euw *";
const typingIn = () => {
  const a = document.activeElement;
  return !!a?.matches?.(TYPING) && !!a.closest("#list,#plan,#time");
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
  placeChrome();
  if (tab !== "plan" || isPhone()) return;
  fitOv();
  const drawn = document.querySelector("#plan .pwrap.ov>.pgrid");
  if (drawn && grid && drawn !== grid) drawn.scrollTop = top;
}
function drawPage() {
  heldRender = false;
  if (
    (typeof evDrag !== "undefined" && evDrag && evDrag.on) ||
    (typeof rzDrag !== "undefined" && rzDrag) ||
    (typeof crt !== "undefined" && crt && crt.on)
  ) {
    needRender = true;
    return;
  }
  needRender = false;
  renderTop();
  if (tab === "aufgaben" && isPhone()) {
    tab = "plan";
    renderTabs();
  }
  if (isPhone()) {
    $("time").hidden = true;
    const srch = tab === "plan" && !!st.q.trim();
    $("list").hidden = !srch;
    $("plan").hidden = tab !== "plan" || srch;
    $("views").hidden = true;
  } else {
    $("list").hidden = tab !== "aufgaben";
    $("plan").hidden = tab !== "plan";
    $("views").hidden = tab !== "aufgaben";
    $("time").hidden = tab !== "time";
  }
  if (tab === "kalender") renderCal();
  if (tab === "plan") renderPlan();
  if (tab === "time" && !isPhone()) {
    renderTime();
    return;
  }
  const fid = document.activeElement?.dataset?.ck;
  if (!loaded) {
    $("list").innerHTML = `<p class="empty">Loading …</p>`;
    return;
  }
  if (!isPhone() && tab === "aufgaben") {
    if (st.view === "done") {
      renderArchive();
      return;
    }
    renderDesk();
    return;
  }
  $("list").classList.remove("desk");
  const v = visible()
    .filter((it) => !isPart(it))
    .sort(cmpWork);
  if (!v.length) {
    const why = [
      st.q.trim() ? `matching “${esc(st.q.trim())}”` : "",
      st.cat !== "all" ? `in ${esc(st.cat)}` : "",
      ["sched", "due", "kind"].some((k) => fv(k) !== "any") ? "with the current filters" : "",
      st.view !== "all" ? `under “${esc((VIEWS.find((x) => x[0] === st.view) || [, ""])[1])}”` : "",
    ]
      .filter(Boolean)
      .join(" ");
    $("list").innerHTML = items.size
      ? `<div class="empty"><b>No tasks ${why || "here"}.</b>${why ? `<span>Try a different filter, or show everything.</span><button type="button" class="aib sec" data-clearf="1">Clear filters</button>` : ""}</div>`
      : `<div class="empty"><b>No tasks yet.</b><span>Create the first one with “New task” or type it into the AI field.</span></div>`;
    return;
  }
  $("list").classList.toggle("compact", listCompact());
  $("list").classList.toggle("cmp", listCompact());
  $("list").innerHTML =
    BK.map(([k, l]) => {
      const g = v.filter((i) => bucket(i) === k);
      if (!g.length) return "";
      const m = g.reduce((s, i) => s + (+i.effort || 0), 0);
      return `<section class="grp"><h2 class="${k === "over" ? "over" : ""}"><span>${l} (${g.length})</span><span>${k !== "done" && m ? esc(effTxt(m)) : ""}</span></h2><ul>${rowsHtml(g)}</ul></section>`;
    }).join("") + `<p class="hint">On your phone: swipe right to tick off, swipe left to reschedule.</p>`;
  if (fid) {
    const b = document.querySelector(`#list [data-ck="${CSS.escape(fid)}"]`);
    b && b.focus();
  }
}
