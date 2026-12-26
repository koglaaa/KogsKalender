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
    nwLookNow = ["hours", "changes"].find((x) => x === localStorage.getItem(NW_LOOK_KEY)) || "days";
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
    ["days", "Days", "Your week, day by day"],
    ["hours", "Hours", "Your week, hour by hour"],
    ["changes", "Changes", "What would be added or moved, as a list"],
  ]
    .map(one)
    .join("")}</span>`;
}

const NW_DAY_KEYS = " Left and right arrows change the time, up and down the day.";
/* one piece of the ribbon, "" outside of it */
function nwPiece(d, x, cls, style = "", data = "") {
  const [from, to] = NW_RIBBON.map((h) => h * 60),
    a = Math.max(from, nwMinOn(d, x.s)),
    b = Math.min(to, nwMinOn(d, x.e));
  if (b <= a) return "";
  const pct = (n) => lfRound((n / (to - from)) * 100, 2);
  return `<i class="${cls}" style="left:${pct(a - from)}%;width:${pct(b - a)}%;${style}"${data}></i>`;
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
    kept = ctx.keepfree.filter((k) => k.d === d),
    own = nwOwnEvents(ctx),
    trips = nwTripBands(ctx, d);
  const load = ctx.load.days.find((x) => x.d === d),
    past = d < lfToday();
  const color = (x) => `--c:var(${tlCatVar(x.cat)})`,
    when = (x) => `${nwClock(x.s)}–${nwClock(x.e)}`;
  const ribbon = [
    ...trips.map((t) => nwPiece(d, t, t.word === "Away?" ? "tr open" : "tr")),
    ...fixed.map((x) => nwPiece(d, x, x.free ? "free" : "ev", color(x), own.has(x.id) ? ` data-ev="${esc(x.id)}"` : "")),
    ...next.map((x) => nwPiece(d, x, "gh", "", ` data-gh="${preview.indexOf(x)}"`)),
    ...ops.map((o) => nwPiece(d, o, nwOpen(o) ? (o.kind === "rest" ? "rs" : "op") : "ev in", "", nwOpen(o) ? ` data-op="${esc(o.id)}"` : "")),
  ].join("");
  const chips = [
    ...nw.trips.filter((t) => t.is !== "usual" && lrOnDay(t, d)).map((t) => ({ s: -1, html: `<li class="tp"><button type="button" data-lf="nwStep" data-q="${esc(nwTripId(t))}:what" title="${esc(t.name)}: choose what it means for your plan"><span>${esc(`${t.name} · ${t.is === "home" ? "Part-time" : trips[0]?.word || "Special"}`)}</span></button></li>` })),
    ...whole.filter((x) => !nw.trips.some((t) => t.is !== "usual" && t.name === x.name && lrOnDay(t, d))).map((x) => ({ s: 0, html: `<li class="al" style="${color(x)}"><span>${esc(x.name)}</span></li>` })),
    ...kept.map((k) => ({ s: lwSpan(k)[0], html: `<li class="rs"><span>Kept free</span></li>` })),
    ...fixed.map((x) => ({
      s: x.s,
      html: own.has(x.id)
        ? `<li class="mine" style="${color(x)}"><button type="button" data-lf="nwOpenEv" data-ev="${esc(x.id)}" aria-label="${esc(`In your calendar, added by the app: ${x.name}, ${lfDayText(d)} ${when(x)}.${NW_DAY_KEYS}`)}" title="${esc(`${x.name}, ${when(x)}. Added by the app: drag it to another time, or click`)}"><time>${nwClock(x.s)}</time><span>${esc(x.name)}</span></button></li>`
        : `<li style="${color(x)}" title="${esc(`${x.name}, ${when(x)}`)}"><time>${nwClock(x.s)}</time><span>${esc(x.name)}</span></li>`,
    })),
    ...next.map((x) => ({ s: x.s, html: `<li class="gh" data-gh="${preview.indexOf(x)}" title="${esc(`Suggested: ${x.name}, ${when(x)}. Drag it to another time`)}"><time>${nwClock(x.s)}</time><span>${esc(x.name)}</span></li>` })),
    ...ops.map((o) => {
      const st = nwOpState(ctx, o),
        facts = `${NW_KIND[o.kind] || "Block"} ${nwOpen(o) ? "planned" : "in your calendar"}: ${o.name}, ${lfDayText(d)} ${when(o)}${st.text ? ", " + st.text : ""}`;
      return {
        s: o.s,
        html: `<li class="op${nwOpen(o) ? "" : " in"}${nwIsOff(o) ? " out" : ""}${st.cls}"><button type="button" data-lf="nwOpen" data-op="${esc(o.id)}" aria-label="${esc(facts + (nwOpen(o) ? "." + NW_DAY_KEYS : ""))}" title="${esc(facts + (nwOpen(o) ? ". Drag it to another time, or click" : ""))}"><time>${nwClock(o.s)}</time><span>${esc(o.name)}</span>${st.mark ? `<b aria-hidden="true">${st.mark}</b>` : o.locked && nwOpen(o) ? NW_LOCK : ""}</button></li>`,
      };
    }),
  ]
    .sort(byTime)
    .map((x) => x.html)
    .join("");
  const holiday = lwHolidays(d.slice(0, 4)).get(d),
    cap = ctx.cap.days.find((x) => x.d === d),
    free = past ? "over" : ctx.cal.ok ? `${hTxt(cap.open)} free` : "";
  const empty = `<li class="no">${past ? "Nothing was planned" : ctx.cal.ok ? "Nothing planned yet" : ""}</li>`;
  return `<li class="nwDy${d === lfToday() ? " td" : ""}${past ? " past" : ""}" data-d="${d}"><div class="nwDh"><b>${lfDayText(d)}</b><small>${esc(free)}</small>${holiday ? `<em title="${esc(holiday)}">${esc(holiday)}</em>` : ""}</div><div class="nwDb"><div class="nwDr${load.busyMin + load.opMin > 600 ? " full" : ""}" aria-hidden="true">${ribbon}</div><ul class="nwDc">${chips || empty}</ul></div></li>`;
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
/* the same figures as everywhere else: every hour counts once */
function nwTotals(ctx) {
  if (!ctx.cal.ok) return "";
  const c = ctx.cap;
  const parts = [[c.fixed, "appointments"], [c.planned, "planned"], [c.kept, "kept free"], [c.away, nw.trips.every((t) => ["away", "usual"].includes(t.is)) ? "away" : nw.trips.some((t) => !t.is || t.is === "later") ? "possibly away" : "on special days"], [c.open, "free"]];
  return parts.filter((x, i) => x[0] > 0 || i < 2).map(([n, word]) => `${hTxt(n)} ${word}`).join(" · ");
}
/* what is new against the calendar, and what stays without an appointment */
function nwChangesHtml(ctx) {
  const open = nw.ops.filter((o) => nwOpen(o)),
    line = (o) => {
      const st = nwOpState(ctx, o);
      return `<li class="${nwIsOff(o) ? "out" : ""}"><button type="button" data-lf="nwOpen" data-op="${esc(o.id)}"><time>${nwClock(o.s)}–${nwClock(o.e)}</time><b>${esc(o.name)}</b><small${st.cls ? ' class="red"' : ""}>${esc(st.text || nwOf(ctx, o))}</small></button></li>`;
    };
  const group = (label, list) => (list.length ? `<h4>${label}</h4><ul class="nwCg">${list.join("")}</ul>` : "");
  const plain = (text, small) => `<li><span><b>${esc(text)}</b><small>${esc(small)}</small></span></li>`;
  const days = nwDays().map((d) => group(lfDayText(d), open.filter((o) => lfYmd(o.s) === d && o.kind !== "rest").map(line)));
  const kept = [...open.filter((o) => o.kind === "rest").map((o) => plain(o.name, nwSpanOf(o))), ...ctx.keepfree.map((k) => plain("Kept free", `${lfDayText(k.d)}${k.from ? " from " + k.from : ""}${k.to ? " until " + k.to : ""}`))];
  const flex = nwFlexible(ctx).map((x) => plain(x.name + (x.n > 1 ? " ×" + x.n : ""), "only if you like, no time is set")),
    next = nwTaskList().filter((t) => t.pick === "next").map((t) => plain(t.name, t.due ? "due " + lfDayText(t.due) : "")),
    un = Object.values(nw.answers.un).flat().map((u) => plain(u.name + (u.n > 1 ? " ×" + u.n : ""), u.why));
  const html = days.join("") + group("Kept free, not in your calendar", kept) + group("Optional", flex) + group("Next week", next) + group("Doesn't fit", un);
  return `<div class="nwCv">${html || '<p class="lfAskT">No changes yet. What is in your calendar stands under Days and Hours.</p>'}</div>`;
}
