/* ---- Life charts: plain HTML and SVG that fill their box; one tooltip for pointer and arrow keys ----
     lfLines(key, {from, to, today, plan, value, ahead, fmt, label, whole}) lines over time. plan, value, ahead: [{d, v}] sorted by day
       pace, name: optional; a second dashed line "at your pace", and another word for "forecast"
     lfColumns(key, {cols: [{label, tip, v, cap, now, next, hit, over}], fmt, label, whole})   one column per period with its target
   key: unique per chart on the page. fmt(number) → text for the axis, whole: no half numbers on it. */
const lfCharts = new Map();

/* round steps for an axis from lo to at least hi */
function lfTicks(lo, hi, whole) {
  const raw = Math.max(hi - lo, 1e-9) / 4,
    mag = 10 ** Math.floor(Math.log10(raw)),
    step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw - 1e-9 && (!whole || Number.isInteger(x)));
  const out = [],
    by = step || 1;
  for (let v = lo; ; v += by) {
    out.push(lfRound(v, 4));
    if (v >= hi - 1e-9) return out;
  }
}
/* the value on day d of a line given by its corner points */
function lfOnLine(points, d) {
  const i = points.findIndex((p) => p.d >= d);
  if (i < 0 || !points.length) return null;
  if (points[i].d === d || !i) return points[i].d === d ? points[i].v : null;
  const a = points[i - 1],
    b = points[i];
  return a.v + ((b.v - a.v) * lfDiff(a.d, d)) / lfDiff(a.d, b.d);
}
/* the last value on or before day d */
const lfLastOn = (points, d) => points.filter((p) => p.d <= d).pop()?.v ?? null;

function lfAxis(ticks, y, fmt) {
  return ticks.map((t) => `<span class="gl" style="bottom:${y(t)}%"><em>${esc(fmt(t))}</em></span>`).join("");
}
/* first days of the months in from..to, as the time axis */
function lfMonthMarks(from, to, x) {
  const all = lfMonthEnds(from, to).map((d) => d.slice(0, 8) + "01"),
    skip = all.length > 14 ? 3 : isPhone() && all.length > 7 ? 2 : 1;
  return all
    .filter((d, i) => i % skip === 0 && (d >= from || !i))
    .map((d) => (d < from ? from : d))
    .map((d) => `<span style="left:${x(d)}%">${MON[lfParse(d).getMonth()]}</span>`)
    .join("");
}
/* names at the line ends, kept apart */
function lfEndLabels(ends) {
  const list = ends.filter((e) => e.y != null).sort((a, b) => b.y - a.y);
  for (let i = 1; i < list.length; i++) list[i].y = Math.min(list[i].y, list[i - 1].y - (isPhone() ? 28 : 14));
  const low = list.length ? Math.min(0, list[list.length - 1].y) : 0;
  return list
    .map((e) => `<span class="en ${e.cls}" style="bottom:${e.y - low}%"><b>${esc(e.value)}</b>${esc(e.name)}</span>`)
    .join("");
}
function lfLines(key, { from, to, today, plan, value, ahead = [], pace = [], name = "forecast", fmt, label, whole }) {
  const all = [...plan, ...value, ...ahead, ...pace].map((p) => p.v),
    /* a balance can fall below where it started */
    ticks = lfTicks(Math.min(plan[0]?.v || 0, ...all), Math.max(...all, 1), whole),
    lo = ticks[0],
    hi = ticks[ticks.length - 1],
    span = Math.max(1, lfDiff(from, to));
  const x = (d) => lfRound((lfDiff(from, d) / span) * 100, 3),
    y = (v) => lfRound(((v - lo) / (hi - lo)) * 100, 3);
  const path = (list) => list.map((p, i) => `${i ? "L" : "M"}${x(p.d)} ${lfRound(100 - y(p.v), 3)}`).join("");
  const line = (cls, list) =>
    list.length > 1 ? `<path class="${cls}" d="${path(list)}" vector-effect="non-scaling-stroke"/>` : "";
  const last = (list) => list[list.length - 1],
    now = last(value),
    end = last(ahead),
    own = last(pace);
  const area = value.length > 1 ? `<path class="ar" d="${path(value)}L${x(now.d)} 100L${x(value[0].d)} 100Z"/>` : "";
  const labels = lfEndLabels([
    { cls: "p", name: "plan", value: fmt(last(plan)?.v ?? 0), y: plan.length ? y(last(plan).v) : null },
    { cls: "f", name, value: end ? fmt(end.v) : "", y: end ? y(end.v) : null },
    { cls: "f", name: "at your pace", value: own ? fmt(own.v) : "", y: own ? y(own.v) : null },
  ]);
  lfCharts.set(key, (share) => {
    const d = lfAdd(from, Math.round(share * span)),
      p = lfOnLine(plan, d),
      v = d <= today ? lfLastOn(value, d) : lfOnLine(ahead, d),
      o = d <= today ? null : lfOnLine(pace, d);
    const rows = [
      lfDayText(d),
      v == null ? "" : `${d <= today ? "Actual" : name[0].toUpperCase() + name.slice(1)}: ${fmt(v)}`,
      o == null ? "" : `At your pace: ${fmt(o)}`,
      p == null ? "" : `Plan: ${fmt(p)}`,
    ];
    return {
      x: x(d),
      text: rows.filter(Boolean).join("\n"),
      dots: [p == null ? null : ["p", y(p)], v == null ? null : ["v", y(v)]],
    };
  });
  const inside = today >= from && today <= to;
  return `<div class="lfCh ln" data-chart="${esc(key)}" tabindex="0" role="img" aria-label="${esc(label)}"><div class="bx">${lfAxis(ticks, y, fmt)}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${area}${line("pl", plan)}${line("ow", pace)}${line("fc", ahead)}${line("vl", value)}</svg>${
    inside ? `<span class="nw" style="left:${x(today)}%"><em>today</em></span>` : ""
  }${now ? `<span class="dt v" style="left:${x(now.d)}%;bottom:${y(now.v)}%"></span>` : ""}${labels}<span class="cx" hidden></span></div><div class="tx">${lfMonthMarks(from, to, x)}</div></div>`;
}

function lfColumns(key, { cols, fmt, label, whole }) {
  /* a little air above the highest column */
  const ticks = lfTicks(0, Math.max(...cols.flatMap((c) => [c.v || 0, c.cap || 0]), 1) * 1.05, whole),
    hi = ticks[ticks.length - 1],
    y = (v) => lfRound((v / hi) * 100, 3),
    w = 100 / cols.length;
  lfCharts.set(key, (share) => {
    const i = Math.min(cols.length - 1, Math.floor(share * cols.length));
    return { x: (i + 0.5) * w, text: cols[i].tip, dots: [] };
  });
  const col = (c, i) =>
    `<span class="co${c.now ? " now" : ""}${c.over ? " over" : c.hit ? " hit" : ""}" style="left:${lfRound(i * w, 3)}%;width:${lfRound(w, 3)}%">${
      c.next ? `<s style="height:${y(c.cap)}%"></s>` : ""
    }${c.v ? `<i style="height:${y(c.v)}%"></i>` : ""}${c.cap ? `<u style="bottom:${y(c.cap)}%"></u>` : ""}</span>`;
  const marks = cols
    .map((c, i) => (c.label ? `<span style="left:${lfRound((i + 0.5) * w, 3)}%">${esc(c.label)}</span>` : ""))
    .join("");
  return `<div class="lfCh cl" data-chart="${esc(key)}" tabindex="0" role="img" aria-label="${esc(label)}"><div class="bx">${lfAxis(ticks, y, fmt)}${cols.map(col).join("")}<span class="cx" hidden></span></div><div class="tx mid">${marks}</div></div>`;
}

/* ---------- pointer and arrow keys ---------- */
function lfChartAt(el, share, at) {
  const read = lfCharts.get(el.dataset.chart),
    box = el.querySelector(".bx"),
    cx = el.querySelector(".cx");
  if (!read) return;
  const { x, text, dots } = read(lfClamp(0, 1, share)),
    r = box.getBoundingClientRect();
  cx.hidden = false;
  cx.style.left = x + "%";
  cx.innerHTML = dots.map((d) => (d ? `<i class="dt ${d[0]}" style="bottom:${d[1]}%"></i>` : "")).join("");
  lfTipAt(text, at ? at.x : r.left + (x / 100) * r.width, at ? at.y : r.top + r.height / 3);
  el.lfShare = share;
}
function lfChartOff() {
  for (const cx of document.querySelectorAll(".lfCh .cx:not([hidden])")) cx.hidden = true;
}
document.addEventListener("pointermove", (e) => {
  const el = e.target.closest?.(".lfCh");
  if (!el) return lfChartOff();
  const r = el.querySelector(".bx").getBoundingClientRect();
  lfChartAt(el, (e.clientX - r.left) / r.width, { x: e.clientX, y: e.clientY });
});
document.addEventListener("keydown", (e) => {
  const el = e.target.closest?.(".lfCh");
  if (!el || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  lfChartAt(el, lfClamp(0, 1, (el.lfShare ?? 0.5) + (e.key === "ArrowRight" ? 0.02 : -0.02)));
});
document.addEventListener("focusout", (e) => {
  if (!e.target.closest?.(".lfCh")) return;
  lfChartOff();
  lfTipHide();
});
