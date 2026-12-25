/* ---- F7: one-time feature tour. Shows RELEASES not yet seen; the only document it writes is _tour. ---- */
const TOUR_DOC = "_tour",
  TOUR_SEEN = "todo-tour-seen",
  TOUR_POS = "todo-tour",
  TOUR_CAL_WAIT = 3000;
const TOUR_GROUPS = [
  ["new", "New"],
  ["fixed", "Fixed"],
  ["inside", "Under the hood"],
];
/* the running tour, or null */
let tour = null;
let tourWait = { since: 0, busy: false, timer: 0 };

function tourLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function tourStore(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(e);
  }
}
const tourExisting = () => items.size > 0 || tlMap.size > 0;
const tourKeepLocal = (ids) => tourStore(TOUR_SEEN, [...new Set([...tourLocal(TOUR_SEEN, []), ...ids])]);
async function tourSeenIds() {
  const snap = await col.doc(TOUR_DOC).get(),
    stored = snap.exists && Array.isArray(snap.data().seen) ? snap.data().seen : [];
  return new Set([...stored, ...tourLocal(TOUR_SEEN, [])]);
}
async function tourMarkSeen(ids) {
  try {
    const ref = col.doc(TOUR_DOC),
      snap = await ref.get(),
      old = snap.exists ? snap.data() : {};
    await ref.set({ ...old, seen: [...new Set([...(old.seen || []), ...ids])] });
  } catch (e) {
    console.error(e);
    tourKeepLocal(ids);
  }
}

/* ----- when it starts by itself ----- */
const tourMenuOpen = () =>
  $("setM").open || $("fMenu").open || ["tlMenu", "tlPop", "pgPop"].some((id) => !$(id).hidden);
/* true while the tour has to stay out of the way */
const tourBlocked = () =>
  document.hidden ||
  isPhone() ||
  pointerDown ||
  !!hold ||
  !!document.querySelector("dialog[open]") ||
  !!document.activeElement?.matches?.(TYPING) ||
  tourMenuOpen();
/* data from the server is there, and the calendar has answered or had its time */
function tourDataReady() {
  if (!col || !loaded || !archReady) return false;
  if (!tourWait.since) tourWait.since = Date.now();
  return (calStarted && !calBusy) || Date.now() - tourWait.since >= TOUR_CAL_WAIT;
}
const tourStopWaiting = () => clearInterval(tourWait.timer);
async function tourAuto() {
  if (tourWait.busy || tour || !tourDataReady() || tourBlocked()) return;
  tourWait.busy = true;
  try {
    const seen = await tourSeenIds(),
      releases = RELEASES.filter((r) => !seen.has(r.id));
    if (!releases.length) return tourStopWaiting();
    if (!tourExisting()) {
      /* a new user: nothing to announce, only the entry under the gear */
      tourKeepLocal(releases.map((r) => r.id));
      return tourStopWaiting();
    }
    if (tour || tourBlocked()) return;
    tourStopWaiting();
    tourOpen(releases, false);
  } catch (e) {
    console.error(e); /* not known whether it was seen: try again at the next opening */
    tourStopWaiting();
  } finally {
    tourWait.busy = false;
  }
}

/* ----- opening and closing ----- */
function tourOpen(releases, replay) {
  const ids = releases.map((r) => r.id),
    saved = tourLocal(TOUR_POS, null),
    steps = releases.flatMap((r) => r.steps);
  const resume = !replay && saved && String(saved.ids) === String(ids) && saved.i >= 0;
  tour = {
    ids,
    releases,
    replay,
    steps,
    i: -1,
    back: tourPlace(),
    focus: document.activeElement,
  };
  $("tourDlg").showModal();
  tour.timer = setInterval(tourTick, 200);
  tourShow(resume ? Math.min(saved.i, steps.length) : -1);
}
/* where the user is, to come back to */
const tourPlace = () => ({
  tab,
  view: tlView,
  life: lfViewId,
  y: scrollY,
  grid: document.querySelector("#plan .pwrap.ov>.pgrid")?.scrollTop,
  line: document.querySelector("#time .tlScroll")?.scrollLeft,
});
function tourGo(t, view, life = "dash") {
  /* a page of its own inside "life" */
  const place = ["week", "meals"].includes(t) ? t : t === "life" ? life : "";
  if (place) t = "life";
  const viewChanged = (t === "time" && tlView !== view) || (place && lfViewId !== place);
  if (t === tab && !viewChanged) return;
  if (t === "time") tlView = view;
  if (place) lfViewId = place;
  tab = t;
  wsShell();
  renderTabs();
  if (t !== "aufgaben") startCal();
  render();
  tlPaintChip();
}
function tourReturn(back) {
  tlView = back.view;
  tourGo(back.tab, back.view, back.life);
  lfViewId = back.life;
  if (tab === "time") renderTime();
  const settle = () => {
    scrollTo(0, back.y);
    const grid = document.querySelector("#plan .pwrap.ov>.pgrid"),
      line = document.querySelector("#time .tlScroll");
    if (grid && back.grid != null) grid.scrollTop = back.grid;
    if (line && back.line != null) line.scrollLeft = back.line;
  };
  settle();
  setTimeout(settle, 80);
}
function tourClose() {
  const t = tour;
  tour = null;
  clearInterval(t.timer);
  if ($("tourDlg").open) $("tourDlg").close();
  tourReturn(t.back);
  if (t.focus?.isConnected) t.focus.focus({ preventScroll: true });
}
/* skipped or finished: seen. Nothing is stored for a new user or when there was nothing unseen. */
async function tourDone() {
  const { ids } = tour;
  tourStore(TOUR_POS, null);
  tourStopWaiting();
  tourClose();
  if (!col || !tourExisting()) return;
  try {
    const seen = await tourSeenIds();
    if (ids.some((id) => !seen.has(id))) await tourMarkSeen(ids);
  } catch (e) {
    console.error(e);
    tourKeepLocal(ids);
  }
}
/* "Not now": the start card comes again at the next opening */
function tourLater() {
  tourStore(TOUR_POS, null);
  tourClose();
}

/* ----- the cards ----- */
const tourBtn = (act, text, cls = "ghost") =>
  `<button type="button" class="${cls}" data-tour="${act}">${text}</button>`;
function tourStartHtml() {
  const { releases, replay } = tour;
  const what = releases.length > 1 ? "A few updates have arrived" : "The app has been updated";
  return {
    title: releases[0].title,
    text: what + ". A short tour shows you what changed. It changes nothing in your data.",
    acts:
      tourBtn("next", "Start tour", "aib") +
      (replay
        ? tourBtn("close", "Close")
        : tourBtn("later", "Not now, show me later") + tourBtn("skip", "Skip", "trLink")),
  };
}
function tourListHtml() {
  const many = tour.releases.length > 1;
  return TOUR_GROUPS.map(([key, name]) => {
    const rows = tour.releases.flatMap((r) =>
      (r.changes[key] || []).map((x) => `<li>${esc(x)}${many ? ` <small>${esc(r.id)}</small>` : ""}</li>`),
    );
    return rows.length ? `<h4>${name}</h4><ul>${rows.join("")}</ul>` : "";
  }).join("");
}
function tourContent() {
  const { i, steps } = tour;
  if (i < 0) return tourStartHtml();
  const nav = tourBtn("back", "Back") + tourBtn("next", i === steps.length ? "Done" : "Next", "aib");
  const last = i === steps.length,
    skip = last ? "" : tourBtn(tour.replay ? "close" : "skip", "Skip tour", "trLink");
  return {
    title: last ? "All changes" : steps[i].title,
    text: last ? "" : steps[i].text,
    list: last ? tourListHtml() : "",
    count: i + 1 + " of " + (steps.length + 1),
    acts: skip + nav,
  };
}
function tourShow(i) {
  tour.i = i;
  const step = tour.steps[i];
  tour.scrolled = false;
  if (step?.tab) tourGo(step.tab, "day");
  if (!tour.replay && i >= 0) tourStore(TOUR_POS, { ids: tour.ids, i });
  const c = tourContent();
  $("tourH").textContent = c.title;
  $("tourT").textContent = c.text;
  $("tourT").hidden = !c.text;
  $("tourN").textContent = c.count || "";
  $("tourList").innerHTML = c.list || "";
  $("tourList").hidden = !c.list;
  $("tourList").scrollTop = 0;
  $("tourActs").innerHTML = c.acts;
  $("tourLive").textContent = [c.count && "Step " + c.count, c.title, c.text].filter(Boolean).join(". ");
  $("tourCard").classList.toggle("start", i < 0);
  $("tourCard").classList.toggle("wide", !!c.list);
  tourArt(step);
  $("tourActs").querySelector('[data-tour="next"]').focus({ preventScroll: true });
  tourPosition();
}
function tourArt(step) {
  const skip = !step?.art || (step.artUnless && tourVisible(document.querySelector(step.artUnless)));
  $("tourArt").hidden = skip;
  $("tourArt").innerHTML = skip ? "" : TOUR_ART[step.art]();
}

/* ----- highlight and card position ----- */
const tourVisible = (el) => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0;
function tourTarget() {
  const step = tour.steps[tour.i];
  for (const sel of step?.targets || []) {
    const el = document.querySelector(sel);
    if (tourVisible(el)) return el;
  }
  return null;
}
/* Measured in the units of getBoundingClientRect: `unit` of them make one CSS pixel (page zoom). */
function tourView() {
  const a = $("tourProbe").getBoundingClientRect(),
    b = $("tourEnd").getBoundingClientRect();
  return { unit: a.width / 100 || 1, w: b.right, h: b.bottom };
}
/* beside the target where it fits, else where it covers the least of it */
function tourSpotFor(r, cw, ch, v) {
  const gap = 14 * v.unit,
    edge = 12 * v.unit,
    clampX = (x) => Math.max(edge, Math.min(v.w - cw - edge, x)),
    clampY = (y) => Math.max(edge, Math.min(v.h - ch - edge, y));
  if (!r) return { x: clampX((v.w - cw) / 2), y: clampY((v.h - ch) / 2) };
  const tries = [
    { x: clampX(r.left), y: r.bottom + gap },
    { x: r.right + gap, y: clampY(r.top) },
    { x: r.left - gap - cw, y: clampY(r.top) },
    { x: clampX(r.left), y: r.top - gap - ch },
    { x: clampX(v.w), y: clampY(v.h) },
    { x: clampX(0), y: clampY(v.h) },
    { x: clampX(v.w), y: clampY(0) },
  ].map((p) => ({ x: clampX(p.x), y: clampY(p.y) }));
  const covered = (p) =>
    Math.max(0, Math.min(p.x + cw, r.right) - Math.max(p.x, r.left)) *
    Math.max(0, Math.min(p.y + ch, r.bottom) - Math.max(p.y, r.top));
  return tries.reduce((best, p) => (covered(p) < covered(best) ? p : best));
}
function tourPosition() {
  if (!tour || !$("tourDlg").open) return;
  const el = tourTarget(),
    v = tourView();
  if (el && !tour.scrolled) {
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    tour.scrolled = true;
  }
  const r = el?.getBoundingClientRect(),
    spot = $("tourSpot"),
    card = $("tourCard");
  spot.classList.toggle("none", !r);
  Object.assign(spot.style, {
    left: (r ? r.left : 0) / v.unit + "px",
    top: (r ? r.top : 0) / v.unit + "px",
    width: (r ? r.width : 0) / v.unit + "px",
    height: (r ? r.height : 0) / v.unit + "px",
  });
  card.style.maxHeight = v.h / v.unit - 24 + "px";
  const c = card.getBoundingClientRect(),
    p = tourSpotFor(tour.i < 0 ? null : r, c.width, c.height, v);
  card.style.left = p.x / v.unit + "px";
  card.style.top = p.y / v.unit + "px";
}
/* keeps the highlight on its target after redraws; steps aside for the app's own dialogs and narrow windows */
function tourTick() {
  if (!tour) return;
  const dlg = $("tourDlg"),
    away = isPhone() || [...document.querySelectorAll("dialog[open]")].some((d) => d !== dlg);
  if (away) {
    if (dlg.open) dlg.close();
    return;
  }
  if (!dlg.open) {
    dlg.showModal();
    tourShow(tour.i);
    return;
  }
  tourPosition();
}

/* ----- buttons and keys ----- */
function tourAct(act) {
  if (!tour) return;
  if (act === "next") {
    if (tour.i >= tour.steps.length) return tourDone();
    return tourShow(tour.i + 1);
  }
  if (act === "back") {
    if (tour.i >= 0) tourShow(tour.i - 1);
    return;
  }
  if (act === "skip") return tourDone();
  if (act === "later") return tourLater();
  if (act === "close") tourClose();
}
/* Esc */
const tourEsc = () => tourAct(tour.replay ? "close" : "skip");
function tourTab(e) {
  const list = [...$("tourCard").querySelectorAll("button, #tourList:not([hidden])")],
    i = list.indexOf(document.activeElement),
    n = list.length;
  e.preventDefault();
  list[(i + (e.shiftKey ? -1 : 1) + n) % n].focus();
}
const TOUR_KEYS = { ArrowRight: "next", ArrowLeft: "back" };
/* runs before every other key handler: the app's shortcuts do nothing during the tour */
addEventListener(
  "keydown",
  (e) => {
    if (!tour || !$("tourDlg").open) return;
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (e.key.toLowerCase() === "k") e.preventDefault();
      return;
    }
    if (e.key === "Tab") return tourTab(e);
    const act = TOUR_KEYS[e.key] || (e.key === "Enter" && !e.target.closest?.("button") ? "next" : "");
    if (e.key !== "Escape" && !act) return;
    e.preventDefault();
    if (e.repeat) return;
    if (act) tourAct(act);
    else tourEsc();
  },
  true,
);
$("tourDlg").addEventListener("cancel", (e) => {
  e.preventDefault();
  if (tour) tourEsc();
});
$("tourDlg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tour]");
  if (b) tourAct(b.dataset.tour);
});
addEventListener("resize", () => tourTick());
$("setM").addEventListener("click", (e) => {
  if (!e.target.closest('[data-set="tour"]') || tour) return;
  $("setM").open = false;
  $("setM").querySelector("summary").focus();
  tourStopWaiting();
  tourOpen(RELEASES, true);
});
tourWait.timer = setInterval(tourAuto, 250);
