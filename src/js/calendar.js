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
let mDay = null;
function renderCal() {
  const [s, e] = rangeNow(),
    all = allEvents(),
    t0 = ymd(today());
  if (calMode === "month") {
    $("wLbl").textContent = anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const cells = Array.from({ length: 42 }, (_, i) => addDays(s, i));
    $("cal").innerHTML =
      calTop() +
      `<div class="month">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => `<div class="wd">${w}</div>`).join("")}${cells
        .map((d) => {
          const de = dayEvents(all, d),
            load = dayLoad(all, d),
            tasks = [...items.values()].filter(
              (it) => !it.done && it.due === ymd(d) && (st.cat === "all" || it.cat === st.cat),
            );
          const N = 4,
            ents = [
              ...de.map((x) =>
                x.allDay
                  ? `<div class="e bar c-${esc(x.cat)}"><span>${esc(x.ev.summary || "Event")}</span></div>`
                  : `<div class="e"><span class="dot d-${esc(x.cat)}"></span><b>${hm(x.s)}</b><span>${esc(x.ev.summary || "Event")}</span></div>`,
              ),
              ...tasks.map(
                (it) =>
                  `<div class="e due"><span class="dot" style="background:var(--red)"></span><span>Due: ${esc(it.title)}</span></div>`,
              ),
            ];
          const shown = ents.length > N ? ents.slice(0, N - 1) : ents,
            more = ents.length - shown.length,
            wd = d.getDay();
          return `<button type="button" class="mc${d.getMonth() !== anchor.getMonth() ? " out" : ""}${wd === 0 || wd === 6 ? " we" : ""}${ymd(d) === t0 ? " today" : ""}" data-day="${ymd(d)}" aria-label="${esc(dshort(d))}: ${ents.length} entries"><span class="n">${d.getDate()}</span>${wd === 1 ? `<span class="cwm">Week ${isoWeek(d)}</span>` : ""}${shown.join("")}${more > 0 ? `<div class="e more">+${more} more</div>` : ""}${load ? `<div class="ld${load > 360 ? " hi" : ""}" title="${esc(hTxt(load))} booked"><i style="width:${Math.min(100, Math.round((load / 480) * 100))}%"></i><span>${esc(hTxt(load))}</span></div>` : ""}</button>`;
        })
        .join("")}</div>`;
    if (mDay && cells.some((d) => ymd(d) === mDay)) {
      const d = parse(mDay),
        de = dayEvents(all, d),
        tk = [...items.values()]
          .filter((it) => !it.done && it.due === mDay && (st.cat === "all" || it.cat === st.cat))
          .sort(cmp);
      $("cal").insertAdjacentHTML(
        "beforeend",
        `<section class="mdlist"><h2><span>${esc(dshort(d))}${mDay === t0 ? " · today" : ""}</span><button type="button" class="linkb" data-openweek="${mDay}">Open week</button></h2>${de.length || tk.length ? `<ul>${de.map(evHtml).join("")}${tk.map(rowHtml).join("")}</ul>` : `<p class="calnote">Nothing on this day.</p>`}</section>`,
      );
      const c = $("cal").querySelector(`.mc[data-day="${mDay}"]`);
      c && c.classList.add("picked");
    }
    return;
  }
  wkLabel(s);
  if (calMode === "week") {
    const sel = selId && items.get(selId) && !items.get(selId).done ? items.get(selId) : null,
      open = [...items.values()].filter((it) => !it.done && (st.cat === "all" || it.cat === st.cat));
    const pool = open
      .filter((it) => !it.plan)
      .sort(cmp)
      .slice(0, 30);
    const cs = {};
    for (const x of allEvents(false))
      if (!x.allDay && !x.dld && x.ev.transparency !== "transparent" && !isBlk(x.ev) && x.s >= s && x.s < e)
        cs[x.cat] = (cs[x.cat] || 0) + (x.end - x.s) / 6e4;
    const catsum = `<div class="catsum"><span>${isPhone() ? "These days" : "This week"} in the calendar:</span>${CATS.map((c) => `<span><span class="dot d-${c}"></span> ${c} <b>${hTxt(cs[c] || 0)}</b></span>`).join("")}</div>`;
    $("cal").innerHTML =
      calTop() +
      catsum +
      `<div class="calwrap dnd gw"><div>${gridHtml(gridDays(s), sel, open, all)}</div><aside class="pool"><h2><span>Not scheduled yet</span></h2><p class="calnote" style="padding:0 0 8px">Drag onto the grid to find a free slot.</p>${pool.map((it) => `<div class="chipt${sel && sel.id === it.id ? " on" : ""}" draggable="true" data-drag="${esc(it.id)}" data-pick="${esc(it.id)}">${esc(it.title)}<small>${esc([it.cat, it.due ? "due " + dshort(parse(it.due)) : "", effTxt(+it.effort)].filter(Boolean).join(" · "))}</small></div>`).join("") || `<p class="calnote">Everything is scheduled.</p>`}</aside></div>`;
    const g = $("cal").querySelector(".pgrid"),
      tc = g && g.querySelector(".pcol.today");
    if (g && tc && g.scrollWidth > g.clientWidth) g.scrollLeft = tc.offsetLeft - 52;
    return;
  }
  const ds = Array.from({ length: 7 }, (_, i) => addDays(s, i));
  const html = ds
    .map((d) => {
      const k = ymd(d),
        de = dayEvents(all, d),
        load = dayLoad(all, d);
      const dayTasks = [...items.values()]
        .filter((it) => !it.done && it.due === k && (st.cat === "all" || it.cat === st.cat))
        .sort(cmp);
      return `<section class="day${k === t0 ? " today" : ""}" data-dropday="${k}"><h2><span>${dshort(d)}${k === t0 ? " · today" : ""}</span><span class="load${load > 360 ? " hi" : ""}">${load ? hTxt(load) + " booked" : ""}</span></h2><ul>${de.map(evHtml).join("")}${dayTasks.map(rowHtml).join("")}</ul></section>`;
    })
    .join("");
  const pool = [...items.values()]
    .filter((it) => !it.done && !it.plan && (st.cat === "all" || it.cat === st.cat))
    .sort(cmp)
    .slice(0, 30);
  const cs = {};
  for (const x of allEvents(false))
    if (!x.allDay && !x.dld && x.ev.transparency !== "transparent" && !isBlk(x.ev) && x.s >= s && x.s < addDays(s, 7))
      cs[x.cat] = (cs[x.cat] || 0) + (x.end - x.s) / 6e4;
  const catsum = `<div class="catsum"><span>This week in the calendar:</span>${CATS.map((c) => `<span><span class="dot d-${c}"></span> ${c} <b>${hTxt(cs[c] || 0)}</b></span>`).join("")}</div>`;
  $("cal").innerHTML =
    calTop() +
    catsum +
    `<div class="calwrap dnd"><div>${html}<p class="calnote">Events come straight from your Google calendars Privat, Uni and Tutoring. Hours count events plus the effort of tasks due. Over 6 h is highlighted.</p></div><aside class="pool"><h2><span>Not scheduled yet</span></h2><p class="calnote" style="padding:0 0 8px">Drag onto a day to find a free slot.</p>${pool.map((it) => `<div class="chipt" draggable="true" data-drag="${esc(it.id)}">${esc(it.title)}<small>${esc([it.cat, it.due ? "due " + dshort(parse(it.due)) : "", effTxt(+it.effort)].filter(Boolean).join(" · "))}</small></div>`).join("") || `<p class="calnote">Everything is scheduled.</p>`}</aside></div>`;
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
    mDay = mDay === md.dataset.day ? null : md.dataset.day;
    render();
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
      ? new Date(anchor.getFullYear(), anchor.getMonth() + n, 1)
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
} catch (e) {}
const PXH = () => Math.round((matchMedia("(max-width:700px)").matches ? 40 : 52) * zoomF);
let zRaf = 0;
function setZoom(z) {
  zoomF = Math.min(2.6, Math.max(0.55, z));
  try {
    localStorage.setItem("todo-zoom", JSON.stringify(zoomF));
  } catch (e) {}
  if (!zRaf)
    zRaf = requestAnimationFrame(() => {
      zRaf = 0;
      render();
    });
}
function gridHtml(ds, sel, open, all) {
  const px = PXH(),
    t0 = ymd(today()),
    now = new Date();
  {
    let lo = 8,
      hi = 20;
    const k0 = ymd(ds[0]),
      k1 = ymd(ds[ds.length - 1]);
    for (const x of all)
      if (!x.allDay && ymd(x.s) >= k0 && ymd(x.s) <= k1) {
        const a = x.s.getHours(),
          b = ymd(x.end) > ymd(x.s) ? 24 : x.end.getHours() + (x.end.getMinutes() ? 1 : 0);
        if (a < lo) lo = a;
        if (b > hi) hi = b;
      }
    if (ds.some((d) => ymd(d) === t0)) {
      const h = now.getHours();
      if (h < lo && h >= 6) lo = h;
      if (h + 1 > hi) hi = Math.min(24, h + 1);
    }
    PH0 = Math.max(0, lo);
    PH1 = Math.min(24, Math.max(hi, PH0 + 6));
  }
  const hours = Array.from(
    { length: PH1 - PH0 },
    (_, i) => `<div class="hl" style="top:${i * px}px"><span>${pad(PH0 + i)}:00</span></div>`,
  ).join("");
  const cols = ds
    .map((d) => {
      const k = ymd(d),
        wk = d.getDay() === 0 || d.getDay() === 6,
        de = dayEvents(all, d),
        y = (t) => (t.getHours() + t.getMinutes() / 60 - PH0) * px;
      const { a: ws, b: we } = dayWindow(d);
      const blk = de.filter((x) => !x.allDay && isBlk(x.ev)),
        timed = de.filter((x) => !x.allDay && !isBlk(x.ev));
      const lane = new Map();
      {
        const srt = [...timed].sort((p, q) => p.s - q.s || q.end - p.end);
        let grp = [],
          gEnd = 0;
        const flush = () => {
          const ends = [];
          for (const x of grp) {
            let i = ends.findIndex((t) => t <= x.s);
            if (i < 0) {
              i = ends.length;
              ends.push(0);
            }
            ends[i] = +x.end;
            lane.set(x, { i, n: 0 });
          }
          for (const x of grp) lane.get(x).n = ends.length;
          grp = [];
        };
        for (const x of srt) {
          if (grp.length && +x.s >= gEnd) flush();
          grp.push(x);
          gEnd = Math.max(gEnd, +x.end);
        }
        if (grp.length) flush();
        for (const x of timed) {
          const L = lane.get(x);
          if (L.n > 1)
            L.ov = timed.some(
              (o) =>
                o !== x &&
                o.s < x.end &&
                o.end > x.s &&
                o.ev.transparency !== "transparent" &&
                x.ev.transparency !== "transparent",
            );
        }
      }
      const lpos = (x) => {
        const L = lane.get(x);
        if (!L || L.n < 2) return "";
        return `left:calc(var(--bo,0px) + ${((L.i / L.n) * 100).toFixed(3)}% + 2px);right:calc(${(((L.n - L.i - 1) / L.n) * 100).toFixed(3)}% + 2px);`;
      };
      const sk =
        calBusy && !calErr && !timed.length && !wk
          ? [
              [9, 1.5],
              [13, 1],
              [15.5, 2],
            ]
              .filter((_, j) => (d.getDate() + j) % 3 !== 0)
              .map(([h, l]) => `<div class="pskel" style="top:${(h - PH0) * px}px;height:${l * px - 4}px"></div>`)
              .join("")
          : "";
      const evh =
        sk +
        timed
          .map((x) => {
            const a = new Date(Math.max(x.s, new Date(d).setHours(PH0, 0, 0, 0))),
              b = new Date(Math.min(x.end, new Date(d).setHours(PH1, 0, 0, 0)));
            if (b <= a) return "";
            const mine =
              !!sel &&
              (sel.plan?.eventId === x.ev.id || kidDocs(sel).some((k) => !k.done && k.plan?.eventId === x.ev.id));
            const lt = [...items.values()].find((it) => !it.done && it.plan?.eventId && it.plan.eventId === x.ev.id),
              hh = y(b) - y(a);
            return `<a data-e1="${esc(x.ev.id || "")}" data-c1="${esc(x.cat)}" class="pev c-${esc(x.cat)}${x.dld ? " dld" : ""}${x.ev.transparency === "transparent" ? " tr" : ""}${lane.get(x)?.ov ? " ovl" : ""}${lane.get(x)?.n > 1 ? " lane" : ""}${hh < 34 ? " sm" : ""}${mine ? " mine" : ""}${lt ? " linked" : ""}" ${lt ? `data-evtask="${esc(lt.id)}"` : ""} ${x.ev.id && ymd(x.s) === ymd(new Date(+x.end - 1)) ? `data-evid="${esc(x.ev.id)}" data-evcat="${esc(x.cat)}" draggable="false"` : ""} role="button" tabindex="0" title="${esc((x.ev.summary || "Event") + " · " + hm(x.s) + "–" + hm(x.end) + (x.ev.location ? " · " + x.ev.location : "") + (lane.get(x)?.ov ? " · overlaps another entry" : ""))}" style="top:${y(a)}px;height:${Math.max(18, hh - 2)}px;${lpos(x)}"><b>${hm(x.s)}${hh > 40 ? "–" + hm(x.end) : ""}</b> ${x.dld ? `<span class="dlck" aria-label="done">✓</span> ` + esc(String(x.ev.summary || "").replace(/^\s*(?:deadline|frist|abgabe)\s*[:\-–]\s*/i, "")) : esc(x.ev.summary || "Event")}${hh > 60 && x.ev.location ? `<small>${esc(x.ev.location)}</small>` : ""}${lt ? `<i class="tk">task</i>` : ""}${x.ev.id && ymd(x.s) === ymd(new Date(+x.end - 1)) && hh > 26 ? `<i class="eg t" data-eg="s"></i><i class="eg b" data-eg="e"></i>` : ""}</a>${x.ev.id ? `<button type="button" class="pedit pe2" style="top:${y(a) + 2}px;${lane.get(x)?.n > 1 ? `right:calc(${(((lane.get(x).n - lane.get(x).i - 1) / lane.get(x).n) * 100).toFixed(3)}% + 4px)` : ""}" data-editev="${esc(x.ev.id)}" data-editcat="${esc(x.cat)}" aria-label="Edit ${esc(x.ev.summary || "event")}" title="Edit">✎</button>` : ""}`;
          })
          .join("");
      const bkh = blk
        .map((x, j) => {
          const a = new Date(Math.max(x.s, new Date(d).setHours(PH0, 0, 0, 0))),
            b = new Date(Math.min(x.end, new Date(d).setHours(PH1, 0, 0, 0)));
          if (b <= a) return "";
          const nm = x.ev.summary || "Event",
            m = nm.match(/\s*\(Tag (\d+)\s*\/\s*(\d+)\)/i),
            base = m ? nm.replace(m[0], "").trim() : nm;
          return `<a data-e1="${esc(x.ev.id || "")}" data-c1="${esc(x.cat)}" class="pev blk c-${esc(x.cat)}" role="button" tabindex="0" title="${esc(nm + " · " + hm(x.s) + "–" + hm(x.end) + (x.ev.location ? " · " + x.ev.location : "") + " · multi-day: the day stays free to plan")}" style="top:${y(a)}px;height:${Math.max(18, y(b) - y(a) - 2)}px;left:${2 + j * 10}px"><span class="mdh"><b>${hm(x.s)}–${hm(x.end)}</b> ${esc(base)}${m ? ` · ${m[1]}/${m[2]}` : ""}${x.ev.location && x.ev.location !== base ? `<small>${esc(x.ev.location)}</small>` : ""}</span><i class="mds"></i></a>`;
        })
        .join("");
      const dl = open
          .filter((it) => it.due === k && !(it.plan?.start && it.plan.start.slice(0, 10) === k))
          .sort((x, y) => (sel && y.id === sel.id) - (sel && x.id === sel.id)),
        nAll = de.filter((x) => x.allDay).length,
        cap = Math.max(1, 2 - nAll),
        shownD = dl.length > cap ? dl.slice(0, cap - 1) : dl,
        restD = dl.length - shownD.length;
      const dnD = [...items.values()]
        .filter((it) => it.done && !isPart(it) && it.due === k && (st.cat === "all" || it.cat === st.cat))
        .slice(0, Math.max(0, cap - shownD.length));
      const due =
        dnD
          .map(
            (it) =>
              `<div class="pdue dn" role="button" tabindex="0" data-open="${esc(it.id)}" title="Done: ${esc(it.title)}">✓ ${esc(it.title)}</div>`,
          )
          .join("") +
        shownD
          .map(
            (it) =>
              `<div class="pdue${sel && sel.id === it.id ? " on" : ""}${k < t0 ? " late" : ""}" role="button" tabindex="0" data-open="${esc(it.id)}" title="${k < t0 ? "Overdue" : "Deadline"}: ${esc(it.title)} · click to open">⚑ ${esc(it.title)}</div>`,
          )
          .join("") +
        (restD > 0
          ? `<div class="pdue more${k < t0 ? " late" : ""}" title="${esc(
              dl
                .slice(shownD.length)
                .map((it) => it.title)
                .join("\n"),
            )}">${shownD.length ? "+" + restD + " more due" : "⚑ " + restD + " due"}</div>`
          : "");
      const allday = de
        .filter((x) => x.allDay)
        .map((x) => `<div class="pall c-${esc(x.cat)}">${esc(x.ev.summary || "Event")}</div>`)
        .join("");
      const nowLine =
        k === t0 && now.getHours() >= PH0 && now.getHours() < PH1
          ? `<div class="pnow" style="top:${y(now)}px"></div>`
          : "";
      const winTop = y(ws),
        winH = y(we) - y(ws);
      return `<div class="pcol${wk ? " we" : ""}${k === t0 ? " today" : ""}${k < t0 ? " past" : ""}${sel && sel.due === k ? " duecol" : ""}"><div class="phead"><b>${WD[d.getDay()]} ${d.getDate()}</b>${allday}${due}</div><div class="pbody${blk.length ? " hasblk" : ""}" data-pday="${k}" style="height:${(PH1 - PH0) * px}px;${blk.length ? `--bo:${blk.length * 10 + 2}px` : ""}"><div class="pwin" style="top:${winTop}px;height:${winH}px"></div>${bkh}${evh}${nowLine}</div></div>`;
    })
    .join("");
  return `<div class="pgrid${ds.length < 7 ? " g" + ds.length : ""}"><div class="ptimes"><div class="phead"></div><div class="pbody" style="height:${(PH1 - PH0) * px}px">${hours}</div></div>${cols}</div>`;
}
function renderPlan() {
  const [s] = rangeNow(),
    all = allEvents(),
    t0 = ymd(today()),
    now = new Date();
  wkLabel(s);
  const open = [...items.values()].filter((it) => !it.done && (st.cat === "all" || it.cat === st.cat)),
    openF = open.filter(fOK).filter((it) => !isPart(it));
  const sel = selId && items.get(selId) && !items.get(selId).done ? items.get(selId) : null,
    tt = today(),
    tde = dayEvents(all, tt).filter((x) => !x.dld);
  const due = openF.filter((it) => it.due && days(it.due) <= 0).sort(cmp);
  const today2 = openF.filter(
    (it) =>
      !due.includes(it) && [it, ...kidDocs(it)].some((x) => !x.done && x.plan && ymd(parseDT(x.plan.start)) === t0),
  );
  const soonL = openF
    .filter((it) => !due.includes(it) && !today2.includes(it) && it.due && days(it.due) <= 7)
    .sort(cmp);
  const rest = openF.filter((it) => !due.includes(it) && !today2.includes(it) && !soonL.includes(it)).sort(cmpWork);
  const load = dayLoad(all, tt),
    nx = tde.find((x) => !x.allDay && x.end > now);
  const brief = `<p class="brief"><b>${due.length ? due.length + (due.length === 1 ? " task" : " tasks") + " due" : "No tasks due"}</b>, ${load ? hTxt(load) + " booked today" : "nothing booked today"}${nx ? `, ${nx.s <= now ? "now" : "next " + hm(nx.s)}: ${esc(nx.ev.summary || "Event")}` : ", no more events today"}.</p>`;
  const warnL = open.filter(
    (it) =>
      !allSplit(it) &&
      it.due &&
      days(it.due) >= 0 &&
      days(it.due) <= 3 &&
      ((!it.plan && (!+it.effort || +it.effort >= 30)) || (it.plan?.end && parseDT(it.plan.end) > dlEnd(it))),
  );
  const alert = warnL.length
    ? `<div class="alert" tabindex="0" title="${esc(warnL.map((it) => it.title).join(", "))}"><b>${warnL.length} due within 3 days without a block in time:</b> ${warnL.map((it) => esc(it.title)).join(", ")}</div>`
    : "";
  const sec = (t, l, empty) =>
    l.length
      ? `<h2><span>${t} (${l.length})</span><span title="Sum of task estimates">${esc(estLbl(l))}</span></h2><ul>${rowsHtml(l)}</ul>`
      : empty
        ? `<h2><span>${t}</span></h2><p class="calnote" style="padding:4px 0 8px">${empty}</p>`
        : "";
  const dayLbl = (k) => {
    if (!k) return "No deadline";
    const d = parse(k),
      n = days(k);
    const b = WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".";
    return n === 1 ? "Tomorrow · " + b : n === 0 ? "Today · " + b : b;
  };
  const secG = (t, l, k) => {
    if (vw(k) !== "inbox") return sec(t, l);
    if (!l.length) return "";
    const g = new Map();
    for (const it of l) {
      const k = it.due || "";
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(it);
    }
    const keys = [...g.keys()].sort((a, b) => (!a ? 1 : !b ? -1 : a < b ? -1 : 1));
    return (
      `<h2><span>${t} (${l.length})</span><span title="Sum of task estimates">${esc(estLbl(l))}</span></h2>` +
      keys
        .map(
          (k) =>
            `<h3 class="dayh${k && days(k) <= 1 ? " soon" : ""}">${esc(dayLbl(k))}</h3><ul>${rowsHtml(g.get(k))}</ul>`,
        )
        .join("")
    );
  };
  const tcount = due.length + today2.length;
  const mn = nx ? Math.round((nx.s - now) / 6e4) : 0,
    nxt = nx
      ? `<div class="nextup"><span class="dot d-${esc(nx.cat)}"></span><span>${nx.s <= now ? "Now" : mn < 60 ? "In " + mn + " min" : "At " + hm(nx.s)}: <b>${esc(nx.ev.summary || "Event")}</b></span><span class="tm">${hm(nx.s)}–${hm(nx.end)}</span></div>${(() => {
          if (nx.s > now) return "";
          const n2 = tde.find(
            (x) => !x.allDay && x !== nx && x.s >= nx.s && x.s > now && !(x.ev && isBlk && isBlk(x.ev)),
          );
          return n2
            ? `<div class="nextup n2"><span class="dot d-${esc(n2.cat)}"></span><span>Next: <b>${esc(n2.ev.summary || "Event")}</b></span><span class="tm">${hm(n2.s)}–${hm(n2.end)}</span></div>`
            : "";
        })()}`
      : `<p class="calnote" style="padding:4px 0 0">No more events today.</p>`;
  const doneAll = isPhone(),
    doneT = [...items.values()]
      .filter(
        (it) =>
          it.done &&
          !isPart(it) &&
          (doneAll || (it.doneAt && ymd(new Date(it.doneAt)) === t0)) &&
          (st.cat === "all" || it.cat === st.cat),
      )
      .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
      .slice(0, 60);
  const doneH = doneT.length
    ? `<details class="donet"><summary>${doneAll ? "Completed" : "Done today"} (${doneT.length})</summary><ul>${doneT.map(rowHtml).join("")}</ul></details>`
    : "";
  const side = `<section class="oside"><div class="todaybox"><div class="tbh"><b>Today</b>${(() => {
    const dn = [...items.values()].filter(
        (it) => it.done && it.doneAt && ymd(new Date(it.doneAt)) === t0 && (st.cat === "all" || it.cat === st.cat),
      ).length,
      tot = dn + tcount;
    if (!tot) return "";
    const f = dn / tot,
      C = 2 * Math.PI * 9;
    return `<span class="tring" role="img" aria-label="${dn} of ${tot} done today"><svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="9" class="tr0"/>${dn ? `<circle cx="12" cy="12" r="9" class="tr1" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}"/>` : ""}</svg><em>${dn} of ${tot} done</em></span>`;
  })()}<span>${esc(dshort(tt))}${load ? " · " + esc(hTxt(load)) + " booked" : ""}</span></div>${nxt}${tcount ? `<div class="${vwCls("today")}">` + sec("Due and overdue", due) + sec("Scheduled", today2) + `</div>` : `<p class="calnote" style="padding:6px 0 2px">No tasks due or scheduled today.</p>`}${doneH}</div><div class="ovtg"><span>Tasks</span><details class="vwm"><summary class="chip">View ▾</summary><div class="vwp">${[
    ["today", "Today"],
    ["soon", "Next 7 days"],
    ["later", "Later"],
  ]
    .map(
      ([k, l]) =>
        `<div class="vwr"><span>${l}</span><div class="segc mini" role="group" aria-label="${l} view">${VWS.map(([v, n]) => `<button class="chip" type="button" data-vwk="${k}" data-vwv="${v}" aria-pressed="${vw(k) === v}">${n}</button>`).join("")}</div></div>`,
    )
    .join(
      "",
    )}<p class="vwh">Lines: one row per task · Inbox: title + dates, grouped by day · Cards: everything</p></div></details></div><div class="${vwCls("soon")}">${secG("Next 7 days", soonL, "soon")}</div><div class="${vwCls("later")} laterw${laterOpen ? "" : " shut"}">${secG("Later", rest, "later")}</div>${rest.length ? `<button type="button" class="linkb alltk" data-alltasks>All tasks in the Tasks tab →</button>` : ""}${fActive() && !openF.length ? `<div class="fempty"><b>No tasks match these filters.</b><button type="button" class="linkb" data-fclear>Clear filters</button></div>` : ""}<p class="hint">Drag a task onto the calendar or press Schedule to see free slots.</p></section>`;
  const oldG = document.querySelector("#plan .pwrap.ov>.pgrid"),
    oldS = document.querySelector("#plan .pwrap.ov>.oside"),
    gT = oldG?.scrollTop || 0,
    gL = oldG?.scrollLeft || 0,
    sT = oldS?.scrollTop || 0;
  $("plan").innerHTML =
    calTop() +
    (isPhone() ? brief + alert : "") +
    `<div class="pwrap ov">${gridHtml(gridDays(s), sel, open, all)}${side.replace('<section class="oside">', '<section class="oside">' + (isPhone() ? "" : alert))}</div>`;
  {
    const m = document.querySelector("#plan .vwm");
    if (m && vwOpen) {
      m.open = true;
      m.querySelectorAll(".segc").forEach((c) => slideInd(c));
    }
    if (m)
      m.addEventListener("toggle", () => {
        if (m.open) m.querySelectorAll(".segc").forEach((c) => slideInd(c));
      });
  }
  {
    const g = document.querySelector("#plan .pwrap.ov>.pgrid"),
      o = document.querySelector("#plan .pwrap.ov>.oside");
    if (g && oldG) g.style.maxHeight = oldG.style.maxHeight;
    if (o && oldS) o.style.maxHeight = oldS.style.maxHeight;
    if (g) {
      if (!oldG && !window.__nowScrolled) {
        window.__nowScrolled = 1;
        const nl = g.querySelector(".pnow");
        if (nl && g.scrollHeight > g.clientHeight + 20) g.scrollTop = Math.max(0, nl.offsetTop - g.clientHeight * 0.3);
      } else {
        g.scrollTop = gT;
        g.scrollLeft = gL;
      }
    }
    if (o) o.scrollTop = sT;
  }
  if (sel) {
    const r =
      $("plan").querySelector(`li.item[data-id="${CSS.escape(sel.id)}"]`) ||
      $("plan").querySelector(`li.part[data-part="${CSS.escape(sel.id)}"]`);
    r && r.classList.add("selrow");
  }
  $("plan")
    .querySelectorAll(".oside li.item")
    .forEach((li) => {
      if (!isPhone() && !li.classList.contains("done")) {
        li.draggable = true;
        li.dataset.drag = li.dataset.id;
      }
    });
  if (!isPhone())
    $("plan")
      .querySelectorAll(".oside li.part[data-pkey]")
      .forEach((li) => (li.draggable = true));
  const g = $("plan").querySelector(".pgrid"),
    tc = g && g.querySelector(".pcol.today");
  if (g && tc && g.scrollWidth > g.clientWidth) {
    g.scrollLeft = tc.offsetLeft - 52;
  }
}
