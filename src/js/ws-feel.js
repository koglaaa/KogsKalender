/* ---- How Morrow answers: pages fade in where they stand, and a place opens as the mouse goes down ----
   Nothing slides or grows, so text never moves under the eye. Whoever asked the system for less motion gets none. */
let wsSeen = "";
/* called after a page was drawn: only a change of the page is shown, never a redraw of the same one. The head stays */
function wsEnter() {
  const now = tab === "life" ? "life/" + lfCurrentView().id : tab;
  if (now === wsSeen) return;
  const first = !wsSeen;
  wsSeen = now;
  if (first || !loaded || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const parts = document.querySelectorAll(
    "#ws:not([hidden]) > :not(.wsHead, .wsTabs), #life:not([hidden]) > .lfBody, main > .wrap:not([hidden], #ws, #life)",
  );
  for (const el of parts) el.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
}

/* ---------- the line under the tabs ----------
   One flat line for the tabs of every product (.tabLn in head.css). The tabs are drawn anew with their page, so the line
   remembers where it came from: a redraw in the middle of its way does not stop it. Only the graphics card moves it, so
   it stays smooth while a large page is being drawn. */
const WS_LINE_MS = 320;
let wsLine = { group: "", to: "", from: null, at: null, since: 0 };
const wsLineCss = ({ l, w }) => `translateX(${l}px) scaleX(${w / 100})`;
/* where it is now, on its way with the same easing as below */
function wsLineNow() {
  const { from, at, since } = wsLine,
    p = Math.min((performance.now() - since) / WS_LINE_MS, 1),
    e = 1 - (1 - p) ** 3;
  return from ? { l: from.l + (at.l - from.l) * e, w: from.w + (at.w - from.w) * e } : at;
}
/* row: the element that holds the tabs; group: "plan", "goals" or "table" */
function wsTabLine(row, group) {
  const on = row?.querySelector('[aria-pressed="true"]');
  if (!on || !on.offsetWidth) return;
  let line = row.querySelector(":scope>.tabLn");
  if (!line) {
    line = document.createElement("i");
    line.className = "tabLn";
    row.append(line);
    wsLineSize.disconnect();
    wsLineSize.observe(row);
  }
  const at = { l: on.offsetLeft, w: on.offsetWidth },
    to = on.dataset.tab || on.dataset.view || on.dataset.page,
    now = performance.now();
  if (group === wsLine.group && to !== wsLine.to) wsLine = { group, to, from: wsLineNow(), at, since: now };
  else if (group !== wsLine.group) wsLine = { group, to, from: null, at, since: 0 };
  else wsLine.at = at;
  line.style.transform = wsLineCss(at);
  if (!wsLine.from || now - wsLine.since >= WS_LINE_MS || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const a of line.getAnimations()) a.cancel();
  line.animate([{ transform: wsLineCss(wsLine.from) }, { transform: wsLineCss(at) }], {
    duration: WS_LINE_MS,
    easing: "cubic-bezier(.33,1,.68,1)",
  }).currentTime = now - wsLine.since;
}
/* another text size or a font that came later: the line fits again, at once */
const wsLineSize = new ResizeObserver(([{ target }]) => {
  if (target.isConnected) wsTabLine(target, wsLine.group);
});

/* The sidebar and the tabs open on the press, not on the release. A finger still scrolls, so touch waits for the tap;
   the click that follows the press is the same one and is not counted again. */
const WS_FAST = "#wsNav .wsNi[data-to], #tabs [data-tab], .wsTabs [data-view]";
let wsPressed = false;
document.addEventListener(
  "pointerdown",
  (e) => {
    wsPressed = false;
    if (e.pointerType !== "mouse" || e.button || e.ctrlKey || e.shiftKey) return;
    const b = e.target.closest?.(WS_FAST);
    if (!b) return;
    wsPressed = true;
    b.click();
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    if (!wsPressed || !e.isTrusted) return;
    wsPressed = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);

/* Morrow Table is large: it is made ready while nothing happens, so that it is there on the first click */
setTimeout(function ready() {
  if (!loaded || isPhone() || !wsOn()) return void setTimeout(ready, 4000);
  (window.requestIdleCallback || setTimeout)(() => wtShow());
}, 4000);
