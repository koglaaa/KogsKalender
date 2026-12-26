function calTop() {
  return tzNote() + calState();
}
function calState() {
  if (calBusy && gridView()) return "";
  if (calErr)
    return `<p class="calnote">${esc(calErr)} <button class="ghost" type="button" data-retry="1">Try again</button></p>`;
  if (calBusy) return `<p class="calnote">Loading events from Google Calendar …</p>`;
  return "";
}
$("cal").addEventListener("click", (e) => {
  if (e.target.closest("[data-retry]")) {
    calStarted = false;
    calIds = null;
    rangeKey = "";
    startCal();
    return;
  }
  const lev = e.target.closest("a.pev[data-evtask]");
  if (lev && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    selId = selId === lev.dataset.evtask ? null : lev.dataset.evtask;
    render();
    return;
  }
  if (e.target.closest("a.pev")) return;
  const pk = e.target.closest("[data-pick]");
  if (pk) {
    selId = selId === pk.dataset.pick ? null : pk.dataset.pick;
    render();
    return;
  }
  const wkb = e.target.closest("[data-openweek]");
  if (wkb) {
    anchor = parse(wkb.dataset.openweek);
    mDay = null;
    if (!isPhone()) {
      setTab("plan");
      watchRange();
      return;
    }
    calMode = "week";
    save();
    renderTabs();
    watchRange();
    render();
    return;
  }
  const md = e.target.closest("[data-day]");
  if (md) {
    const byKey = md.contains(document.activeElement),
      day = md.dataset.day;
    mDay = mDay === day ? null : day;
    render();
    if (byKey) {
      const cell = $("cal").querySelector(`[data-day="${day}"]`);
      (cell?.matches("button, [tabindex]") ? cell : cell?.querySelector("button, [tabindex]"))?.focus({ preventScroll: true });
    }
    const l = $("cal").querySelector(".mdlist");
    l && mDay && l.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return;
  }
  itemClick(e);
});
$("cal").addEventListener("dragstart", (e) => {
  const c = e.target.closest("[data-drag]");
  if (c) {
    e.dataTransfer.setData("text/plain", c.dataset.drag);
    e.dataTransfer.effectAllowed = "move";
  }
});
$("cal").addEventListener("dragover", (e) => {
  const d = e.target.closest("[data-dropday]");
  if (d) {
    e.preventDefault();
    document.querySelectorAll(".day.drop").forEach((x) => x !== d && x.classList.remove("drop"));
    d.classList.add("drop");
  }
});
$("cal").addEventListener("dragleave", (e) => {
  const d = e.target.closest("[data-dropday]");
  if (d && !d.contains(e.relatedTarget)) d.classList.remove("drop");
});
$("cal").addEventListener("dragover", (e) => {
  if (e.target.closest("[data-pday]")) e.preventDefault();
});
$("cal").addEventListener("drop", (e) => {
  const p = planAt(e);
  if (p) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (dropParts(id, p.at)) return;
    if (items.has(id)) openPlan(id, p.day, p.at);
    return;
  }
});
$("cal").addEventListener("drop", (e) => {
  const d = e.target.closest("[data-dropday]");
  if (!d) return;
  e.preventDefault();
  d.classList.remove("drop");
  const id = e.dataTransfer.getData("text/plain");
  if (items.has(id)) openPlan(id, d.dataset.dropday);
});
const step = (n) => {
  anchor =
    calMode === "month" && tab !== "plan"
      ? addMonths(anchor, n)
      : addDays(anchor, (isPhone() && gridView() ? 3 : 7) * n);
  watchRange();
  render();
};
{
  let ph = isPhone();
  addEventListener("resize", () => {
    if (isPhone() !== ph) {
      ph = isPhone();
      if (ph && gridView()) anchor = today();
      rangeKey = "";
      watchRange();
      render();
    }
  });
}
$("wPrev").addEventListener("click", () => step(-1));
$("wNext").addEventListener("click", () => step(1));
$("wNow").addEventListener("click", () => {
  anchor = today();
  watchRange();
  render();
});

// ---------- Plan (tasks + week time grid) ----------
let PH0 = 8,
  PH1 = 20;
let selId = null;
let zoomF = 1;
try {
  zoomF = +JSON.parse(localStorage.getItem("todo-zoom") || "1") || 1;
} catch {
  /* no stored zoom (storage blocked or not readable): the default stays */
}
const PXH = () => Math.round((matchMedia("(max-width:700px)").matches ? 40 : 52) * zoomF);
let zRaf = 0;
function setZoom(z) {
  zoomF = Math.min(2.6, Math.max(0.55, z));
  try {
    localStorage.setItem("todo-zoom", JSON.stringify(zoomF));
  } catch {
    /* not remembered on this device: nothing else is lost */
  }
  if (!zRaf)
    zRaf = requestAnimationFrame(() => {
      zRaf = 0;
      render();
    });
}
