/* ---------- a timer that was forgotten ----------
   Running for hours without a pause usually means that nobody pressed Stop. Its owner is told once, as soon as they are back,
   and whoever ends it is asked when the work really ended. Nothing is changed or logged without an answer. */
/* the work since the last pause goes on from here */
const tlLastGo = (t) => Math.max(t.startMs, ...(t.pauses || []).map((p) => p.to));
const tlForgot = (t, now) => !!t && !t.pausedAt && now - tlLastGo(t) >= TL_FORGOT_MIN * 6e4;
/* the time of a day other than today says which day */
const tlAtText = (ms) => (ymd(new Date(ms)) === ymd(new Date()) ? "" : dshort(new Date(ms)) + " ") + hmMs(ms);
/* in the timer bar, where there is little room */
const tlSinceText = (ms) => (ymd(new Date(ms)) === ymd(new Date()) ? "" : WD[new Date(ms).getDay()] + " ") + hmMs(ms);
const tlForgotText = (t, now) =>
  "“" +
  (t.title || "General work") +
  "” has been running since " +
  tlAtText(tlLastGo(t)) +
  ", " +
  tlFmt(Math.round((now - tlLastGo(t)) / 6e4)) +
  " without a pause.";
/* ends worth offering: [{end, why}] between the last start and now, the likeliest first */
function tlForgotEnds(t, now) {
  const from = tlLastGo(t),
    blk = items.has(t.taskId) ? tlBlockOf(t, now) : tlEvFind(t.eventKey),
    done = tlSum(tlFor(t.taskId)),
    left = (+items.get(t.taskId)?.effort || 0) - done - Math.round(tlNetMs({ ...t, pausedAt: from }, from) / 6e4);
  const out = [];
  if (blk) out.push({ end: blk.e, why: blk.kind === "event" ? "End of the event" : "End of the planned block" });
  if (left > 0) out.push({ end: from + left * 6e4, why: "When the task's estimate was used up" });
  return out
    .filter((x) => x.end - from >= TL_MIN_MS && now - x.end >= TL_MIN_MS)
    .filter((x, i, all) => !i || Math.abs(x.end - all[0].end) >= 3e5);
}
let tlForgotDone = null;
/* asks when the work ended: ms, or null to let the timer run */
function tlForgotAsk(t) {
  const now = Date.now(),
    d = $("fgdlg");
  const row = (end, why) => {
    const net = tlFmt(Math.round(tlNetMs({ ...t, pausedAt: end }, end) / 6e4));
    return `<button type="button" data-fg="${end}">At ${esc(tlAtText(end))} · logs ${net}<small>${esc(why)}</small></button>`;
  };
  $("fgSub").textContent = tlForgotText(t, now);
  $("fgList").innerHTML =
    tlForgotEnds(t, now)
      .map((x) => row(x.end, x.why))
      .join("") + row(now, "Just now: I worked all the time");
  $("fgIn").value = "";
  fgSay(t);
  d.showModal();
  return new Promise((done) => {
    tlForgotDone = { t, done, end: null };
  });
}
/* the first time of that name after the timer went on; null when it is not before now */
function fgRead(t) {
  const hm_ = tlParseHM($("fgIn").value);
  if (!hm_) return null;
  const from = tlLastGo(t),
    d = new Date(from);
  d.setHours(hm_[0], hm_[1], 0, 0);
  if (+d - from < TL_MIN_MS) d.setDate(d.getDate() + 1);
  return +d <= Date.now() ? +d : null;
}
function fgSay(t) {
  const typed = $("fgIn").value.trim(),
    end = fgRead(t);
  $("fgOk").disabled = end == null;
  $("fgErr").classList.toggle("err", !!typed && end == null);
  $("fgErr").textContent =
    end != null
      ? "Ends " + tlAtText(end) + " · logs " + tlFmt(Math.round(tlNetMs({ ...t, pausedAt: end }, end) / 6e4))
      : typed
        ? "Type a time between " + tlAtText(tlLastGo(t)) + " and now, like 21:30"
        : "Or type the time, like 21:30";
}
$("fgIn").addEventListener("input", () => tlForgotDone && fgSay(tlForgotDone.t));
const fgTake = (end) => {
  tlForgotDone.end = end;
  $("fgdlg").close();
};
$("fgdlg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-fg]");
  if (b && tlForgotDone) fgTake(+b.dataset.fg || null);
});
$("fgForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const end = tlForgotDone && fgRead(tlForgotDone.t);
  if (end) fgTake(end);
});
$("fgdlg").addEventListener("close", () => {
  const f = tlForgotDone;
  tlForgotDone = null;
  f?.done(f.end);
});
/* told once per timer, while its owner is there: a message in the night would be gone in the morning */
let tlSeenAt = Date.now(),
  tlForgotTold = 0;
for (const ev of ["pointerdown", "keydown"])
  addEventListener(
    ev,
    () => {
      tlSeenAt = Date.now();
    },
    true,
  );
function tlForgotTell() {
  const t = tlTimer,
    now = Date.now();
  if (!loaded || document.hidden || now - tlSeenAt > 5000 || !tlForgot(t, now) || tlForgotTold === t.startMs) return;
  if (document.querySelector("dialog[open]")) return;
  tlForgotTold = t.startMs;
  toast(tlForgotText(t, now) + " Forgotten?", null, 20000, { label: "Set the end …", fn: () => tlStop() });
}
setInterval(tlForgotTell, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tlSeenAt = Date.now();
});
