/* ---- Your next week: the week as seven days ----
   The page helps to decide, so it shows what each day already holds and what would be added: a ribbon from 7:00 to
   22:00 and the blocks by name. The hours (life-week-grid.js) are one click away, for moving drafts by hand.
   nwLook()  "days" or "hours", remembered on this device */
const NW_LOOK_KEY = "todo-week-look";
const NW_RIBBON = [7, 22];
let nwLookNow = null;
function nwLook() {
  if (nwLookNow) return nwLookNow;
  try {
    nwLookNow = localStorage.getItem(NW_LOOK_KEY) === "hours" ? "hours" : "days";
  } catch {
    nwLookNow = "days";
  }
  return nwLookNow;
}
LF_ACT.nwLook = (b) => {
  nwLookNow = b.dataset.v;
  try {
    localStorage.setItem(NW_LOOK_KEY, nwLookNow);
  } catch {}
  lfDraw();
};
function nwLookHtml() {
  const one = ([v, label, tip]) =>
    `<button type="button" class="tb${nwLook() === v ? " on" : ""}" data-lf="nwLook" data-v="${v}" aria-pressed="${nwLook() === v}" title="${tip}">${label}</button>`;
  return `<span class="nwNav">${[
    ["days", "Days", "What each day holds"],
    ["hours", "Hours", "Move drafts by hand"],
  ]
    .map(one)
    .join("")}</span>`;
}

/* one piece of the ribbon, "" outside of it */
function nwPiece(d, x, cls, style = "") {
  const [from, to] = NW_RIBBON.map((h) => h * 60),
    a = Math.max(from, nwMinOn(d, x.s)),
    b = Math.min(to, nwMinOn(d, x.e));
  if (b <= a) return "";
  const pct = (n) => lfRound((n / (to - from)) * 100, 2);
  return `<i class="${cls}" style="left:${pct(a - from)}%;width:${pct(b - a)}%;${style}"></i>`;
}
function nwDayHtml(ctx, d, preview) {
  const lo = lwAt(d, 0),
    hi = lwAt(d, 1440),
    on = (x) => x.s < hi && x.e > lo,
    byTime = (a, b) => a.s - b.s;
  const inCal = new Set(ctx.busy.map((x) => x.id));
  const fixed = ctx.busy.filter((x) => on(x) && x.kind === "event").sort(byTime),
    whole = ctx.busy.filter((x) => on(x) && x.kind !== "event"),
    ops = nw.ops.filter((o) => on(o) && !(o.eventId && inCal.has(o.eventId))),
    next = preview.filter(on),
    kept = nwKeptShown(ctx).filter((k) => k.d === d);
  const load = ctx.load.days.find((x) => x.d === d),
    past = d < lfToday();
  const color = (x) => `--c:var(${tlCatVar(x.cat)})`,
    when = (x) => `${nwClock(x.s)}–${nwClock(x.e)}`;
  const ribbon = [
    ...fixed.map((x) => nwPiece(d, x, x.free ? "free" : "ev", color(x))),
    ...next.map((x) => nwPiece(d, x, "gh")),
    ...ops.map((o) => nwPiece(d, o, nwOpen(o) ? (o.kind === "rest" ? "rs" : "op") : "ev in")),
  ].join("");
  const chips = [
    ...whole.map((x) => ({ s: 0, html: `<li class="al" style="${color(x)}"><span>${esc(x.name)}</span></li>` })),
    ...kept.map((k) => ({ s: lwSpan(k)[0], html: `<li class="rs"><span>Kept free</span></li>` })),
    ...fixed.map((x) => ({
      s: x.s,
      html: `<li style="${color(x)}" title="${esc(`${x.name}, ${when(x)}`)}"><time>${nwClock(x.s)}</time><span>${esc(x.name)}</span></li>`,
    })),
    ...next.map((x) => ({ s: x.s, html: `<li class="gh"><time>${nwClock(x.s)}</time><span>${esc(x.name)}</span></li>` })),
    ...ops.map((o) => {
      const st = nwOpState(ctx, o),
        facts = `${NW_KIND[o.kind] || "Block"} ${nwOpen(o) ? "draft" : "in your calendar"}: ${o.name}, ${lfDayText(d)} ${when(o)}${st.text ? ", " + st.text : ""}`;
      return {
        s: o.s,
        html: `<li class="op${nwOpen(o) ? "" : " in"}${nwIsOff(o) ? " out" : ""}${st.cls}"><button type="button" data-lf="nwOpen" data-op="${esc(o.id)}" aria-label="${esc(facts)}" title="${esc(facts)}"><time>${nwClock(o.s)}</time><span>${esc(o.name)}</span>${st.mark ? `<b aria-hidden="true">${st.mark}</b>` : ""}</button></li>`,
      };
    }),
  ]
    .sort(byTime)
    .map((x) => x.html)
    .join("");
  const holiday = lwHolidays(d.slice(0, 4)).get(d),
    free = past ? "over" : ctx.cal.ok ? `${hTxt(load.freeMin) || "0 h"} free` : "";
  const empty = `<li class="no">${past ? "Nothing was planned" : ctx.cal.ok ? "Nothing planned yet" : ""}</li>`;
  return `<li class="nwDy${d === lfToday() ? " td" : ""}${past ? " past" : ""}"><div class="nwDh"><b>${lfDayText(d)}</b><small>${esc(free)}</small>${holiday ? `<em title="${esc(holiday)}">${esc(holiday)}</em>` : ""}</div><div class="nwDb"><div class="nwDr" aria-hidden="true">${ribbon}</div><ul class="nwDc">${chips || empty}</ul></div></li>`;
}
function nwDaysHtml(ctx, preview) {
  const [from, to] = NW_RIBBON,
    marks = [];
  for (let h = from; h < to; h += 3) marks.push(h);
  marks.push(to);
  const at = (h) => lfRound(((h - from) / (to - from)) * 100, 2);
  const scale = marks.map((h) => `<i style="left:${at(h)}%">${h}:00</i>`).join("");
  return `<div class="nwDx" aria-hidden="true"><span></span><div>${scale}</div></div><ol class="nwDs">${nwDays()
    .map((d) => nwDayHtml(ctx, d, preview))
    .join("")}</ol>`;
}
/* "4.–10.1.: 12:30 fixed, 3 h new, 40 h free until 22:00" */
function nwTotals(ctx) {
  if (!ctx.cal.ok) return "";
  const t = (min) => hTxt(min) || "0 h";
  return `${nwSpanText(nw.week)}: ${t(ctx.load.busyMin)} fixed, ${t(ctx.load.opMin)} new, ${t(ctx.load.freeMin)} free until 22:00`;
}
