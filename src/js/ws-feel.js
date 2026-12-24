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
