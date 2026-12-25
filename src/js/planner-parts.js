// ---------- Schedule several parts at once (dialog, drag and drop) ----------
let spCtx = null;
function partRows(it) {
  return (Array.isArray(it?.subs) ? it.subs : [])
    .map((s, i) => {
      const c = s.child ? items.get(s.child) : null;
      if (s.child && !c) return null;
      if (c ? c.done : s.d) return null;
      return { i, t: s.t, c, key: c ? c.id : "sub:" + it.id + ":" + i };
    })
    .filter(Boolean);
}
function partDur(it, r, n) {
  return Math.max(15, +r.c?.effort || (+it.effort ? Math.round(+it.effort / n / 15) * 15 : 0) || 60);
}
/* ---------- part planner: day bars with free/busy time, parts as blocks you drag into place ---------- */
const PPC = 6;
/* the busy times of one day; with a feed (the "Schedule parts" window) from its day index */
const ppOn = (ctx, d) =>
  ctx.feed ? feedDay(ctx.feed, ymd(d)) : ctx.busy.filter(([a, b]) => a < addDays(d, 1) && b > d);
/* "Schedule parts" shows the steps of the slot planner, and always the placed parts */
const ppShownTo = (ctx) => addMonths(today(), PL_STEPS[ctx.step]);
function ppRange(ctx) {
  const st = new Date(Math.max(+(ctx.from || new Date()), +today()));
  st.setHours(0, 0, 0, 0);
  let en = ctx.feed ? addDays(ppShownTo(ctx), -1) : ctx.until ? new Date(+ctx.until - 1) : addDays(st, 13);
  en.setHours(0, 0, 0, 0);
  for (const p of ctx.parts)
    if (p.start) {
      const d = parse(p.start.slice(0, 10));
      if (d > en) en = d;
      if (d < st) st.setTime(+d);
    }
  if (en < addDays(st, 6)) en = addDays(st, 6);
  const end = ctx.feed ? new Date(Math.min(+addDays(en, 1), +ctx.feed.to)) : addDays(en, 1),
    days = [];
  for (let d = new Date(st); d < end && (ctx.feed || days.length < 42); d = addDays(d, 1)) days.push(new Date(d));
  return days;
}
/* appointments of one day in the bar: fixed ones solid, flexible ones dashed, as in the slot planner */
function ppBusyHtml(ctx, d, pc) {
  const now = new Date();
  return ppOn(ctx, d)
    .map((x) => {
      const [a, b, ev] = x,
        flex = !!ev && plFlexible(x, now),
        name = ev?.summary || "Busy";
      return (
        `<i class="bz${flex ? " fx" : ""}" style="left:${pc(a)}%;width:${pc(b) - pc(a)}%" ` +
        `title="${esc(name + " " + hm(a) + "–" + hm(b) + (flex ? " · flexible" : " · fixed"))}">${esc(name)}</i>`
      );
    })
    .join("");
}
/* below the days: loading rows while they are on their way, and "More" */
function ppFoot(ctx) {
  if (!ctx.feed) return "";
  return (ppShownTo(ctx) > ctx.feed.to ? PL_LOADING : "") + plMoreHtml(ctx.step, ppShownTo(ctx));
}
function ppMore(el, ctx, step) {
  ctx.step = step;
  ctx._st = el.querySelector(".ppdays").scrollTop;
  ppRender(el, ctx);
  ctx.feed
    .load(ppShownTo(ctx))
    .then(() => {
      if (el.isConnected) ppRender(el, el._pp);
    })
    .catch((e) => {
      console.error(e);
      el.querySelector(".plLoad")?.remove();
      toast(e?.code ? errText(e) : "Those days could not be loaded.");
    });
}
function ppAway(ctx, d) {
  const k = ymd(d),
    list = ppOn(ctx, d);
  if (list.some((x) => x[2] && /\(tag \d/i.test(x[2].summary || "") && ymd(x[0]) <= k && ymd(new Date(+x[1] - 1)) >= k))
    return true;
  const w = dayWindow(d),
    ws = w.a,
    we = w.b;
  let m = 0;
  for (const x of list) {
    const a = Math.max(+x[0], +ws),
      b = Math.min(+x[1], +we);
    if (b > a) m += (b - a) / 6e4;
  }
  return m >= Math.min(420, (w.to - w.from) * 60 * 0.6);
}
/* a placed part takes its time and counts to its day's load */
function ppTake(plan, slot, min) {
  plan.taken.push(slot);
  const day = ymd(slot[0]);
  plan.load.set(day, (plan.load.get(day) || 0) + min);
}
/* pass 0 keeps clear of away days and the day before one, pass 1 of away days; pass 2 only of nothing and allows
   twice the day's load */
function ppDayOk(plan, d, min, pass) {
  const { ctx, load } = plan,
    cap = Math.max(WH.daycap, min);
  if ((load.get(ymd(d)) || 0) + min > (pass < 2 ? cap : cap * 2)) return false;
  if (pass === 0 && (ppAway(ctx, d) || ppAway(ctx, addDays(d, 1)))) return false;
  return pass >= 2 || !ppAway(ctx, d);
}
/* the first free slot of min minutes: well before the deadline, else before it, else up to two weeks after */
function ppFind(plan, min) {
  const { ctx, from, dl, soft, taken, cursor } = plan;
  const busy = () => [...ctx.busy.map((x) => [x[0], x[1]]), ...taken].sort((x, y) => x[0] - y[0]);
  const seen = (t) => (ctx.feed && ctx.feed.to < t ? ctx.feed.to : t);
  for (const lim of [soft, dl, addDays(dl, 14)].map(seen))
    for (const pass of [0, 1, 2])
      for (let d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()); d < lim; d = addDays(d, 1)) {
        if (!ppDayOk(plan, d, min, pass)) continue;
        const f = new Date(Math.max(+d, +cursor, +from)),
          sl = findSlot(busy(), f, new Date(Math.min(+addDays(d, 1), +lim)), min, { day: ymd(d) });
        if (sl && sl[1] <= lim) return sl;
      }
  return null;
}
/* places the parts one after the other; all: also the ones that have a time already */
function ppSuggest(ctx, all) {
  const now = new Date(),
    from = new Date(Math.max(+(ctx.from || now), +now));
  const dl = ctx.until || addDays(today(), 21);
  const soft = +addDays(dl, -2) > +addDays(from, 2) ? addDays(dl, -2) : dl;
  const plan = { ctx, from, dl, soft, taken: [], load: new Map(), cursor: from };
  for (const p of ctx.parts)
    if (p.start && !all) {
      const a = parseDT(p.start);
      ppTake(plan, [a, new Date(+a + (p.min || 60) * 6e4)], p.min || 60);
    }
  for (const p of ctx.parts) {
    if (p.start && !all) continue;
    p.start = "";
    const m = p.min || 60,
      res = ppFind(plan, m);
    if (!res) continue;
    p.start = ymd(res[0]) + "T" + hm(res[0]);
    ppTake(plan, res, m);
    plan.cursor = res[1];
  }
  ctx._st = null;
}
function ppRender(el, ctx) {
  {
    const o = el.querySelector(".ppdays");
    if (o && ctx._st != null && o.scrollHeight > o.clientHeight) ctx._st = o.scrollTop;
  }
  el._pp = ctx;
  const now = new Date(),
    days = ppRange(ctx);
  const tot = ctx.parts.reduce((m, p) => m + (p.min || 60), 0),
    placed = ctx.parts.filter((p) => p.start).length;
  const ticks = [8, 10, 12, 14, 16, 18, 20]
    .map((h) => `<span style="left:${((h - PH0) / (PH1 - PH0)) * 100}%">${h}</span>`)
    .join("");
  const rows = days
    .map((d) => {
      const k = ymd(d),
        ws = new Date(d),
        we = new Date(d);
      ws.setHours(PH0, 0, 0, 0);
      we.setHours(PH1, 0, 0, 0);
      const pc = (t) => Math.max(0, Math.min(100, ((t - ws) / (we - ws)) * 100));
      const { a: win, b: wn, work } = dayWindow(d);
      const bz = ppBusyHtml(ctx, d, pc);
      const past = k === ymd(now) && now > ws ? `<i class="ps" style="left:0;width:${pc(now)}%"></i>` : "";
      const pts = ctx.parts
        .map((p, j) => {
          if (!p.start || p.start.slice(0, 10) !== k) return "";
          const a = parseDT(p.start),
            b = new Date(+a + (p.min || 60) * 6e4);
          const late = ctx.until && b > ctx.until,
            hit = ppOn(ctx, d).some((x) => x[0] < b && x[1] > a);
          return `<i class="pb c${j % PPC}${ctx.sel === j ? " on" : ""}${late || hit ? " bad" : ""}" data-pbi="${j}" style="left:${pc(a)}%;width:${Math.max(2, pc(b) - pc(a))}%" title="${esc(p.t + " · " + hm(a) + "–" + hm(b) + (hit ? " · overlaps an event" : "") + (late ? " · after the deadline" : ""))}">${esc(p.t)}</i>`;
        })
        .join("");
      const ld = ctx.parts.filter((p) => p.start && p.start.slice(0, 10) === k).reduce((m, p) => m + (p.min || 60), 0);
      const aw = ppAway(ctx, d);
      const week = ctx.feed && (d.getDay() === 1 || +d === +days[0]) ? plWeekHead(d) : "";
      return (
        week +
        `<div class="drow${aw ? " away" : ""}${work ? "" : " we"}"><span class="dn">${esc(WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".")}${ctx.due === k ? `<em class="dl">due</em>` : ""}${ld ? `<b class="ld">${esc(effTxt(ld))}</b>` : ""}</span><div class="dbar" data-ppday="${k}"><i class="wn" style="left:${pc(win)}%;width:${pc(wn) - pc(win)}%"></i>${bz}${past}${pts}</div></div>`
      );
    })
    .join("");
  const tray = ctx.parts
    .map((p, j) =>
      p.start
        ? ""
        : `<button type="button" class="ptc c${j % PPC}${ctx.sel === j ? " on" : ""}" data-pbi="${j}" style="width:${Math.max(70, Math.min(260, (p.min || 60) * 1.1))}px">${esc(p.t)} <small>${esc(effTxt(p.min || 60))}</small></button>`,
    )
    .join("");
  el.innerHTML =
    `<div class="pphd"><span><b>${esc(effTxt(tot))}</b> in ${ctx.parts.length} parts · ${placed} of ${ctx.parts.length} placed${ctx.until ? " · deadline " + esc(dshort(new Date(+ctx.until - 1))) : ""}</span><span class="pphint">Drag a block to move it. Or click a part, then a spot on a day.</span></div>` +
    `<div class="pptray${tray ? "" : " empty"}" title="Drop a block here to take it out of the calendar">${tray || "All parts are placed. Drop a block here to unplace it."}</div>` +
    `<div class="days ppdays"><div class="ticks">${ticks}</div>${rows}${ppFoot(ctx)}</div><div class="legend"><span><i class="wn"></i>working hours</span><span><i class="bz"></i>fixed</span><span><i class="bz fx"></i>flexible, can move</span><span><i class="pb c0"></i>part</span><span><i class="away"></i>away / full day</span></div>`;
  {
    const sc = el.querySelector(".ppdays");
    if (sc) {
      if (ctx._st != null) sc.scrollTop = ctx._st;
      else {
        const first = ctx.parts
            .filter((p) => p.start)
            .map((p) => p.start.slice(0, 10))
            .sort()[0],
          row = first && sc.querySelector(`.dbar[data-ppday="${first}"]`);
        const go = () => {
          if (!row || !sc.isConnected || ctx._st != null) return true;
          if (sc.scrollHeight <= sc.clientHeight) return false;
          const r = row.closest(".drow");
          sc.scrollTop = Math.max(
            0,
            r.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 56,
          );
          ctx._st = sc.scrollTop;
          return true;
        };
        if (!go()) {
          let n = 0;
          const t = () => {
            if (!go() && ++n < 20) requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }
      }
      sc.addEventListener(
        "scroll",
        () => {
          ctx._st = sc.scrollTop;
        },
        { passive: true },
      );
    }
  }
}
let ppDrag = null;
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest?.(".pplan [data-pbi]");
  if (!b || e.button !== 0) return;
  const el = b.closest(".pplan"),
    ctx = el?._pp;
  if (!ctx) return;
  e.preventDefault();
  const r = b.getBoundingClientRect();
  ppDrag = {
    el,
    ctx,
    k: +b.dataset.pbi,
    src: b,
    x0: e.clientX,
    y0: e.clientY,
    off: b.classList.contains("pb") ? e.clientX - r.left : null,
    moved: false,
    gh: null,
    at: null,
  };
});
document.addEventListener("pointermove", (e) => {
  const d = ppDrag;
  if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  if (!d.moved) {
    d.moved = true;
    d.src.classList.add("dragging");
    document.body.classList.add("ppdrag");
  }
  d.gh?.remove();
  d.gh = null;
  d.at = null;
  const t = document.elementFromPoint(e.clientX, e.clientY);
  const bar = t?.closest?.(".dbar[data-ppday]");
  const tray = t?.closest?.(".pptray");
  if (bar && d.el.contains(bar)) {
    const r = bar.getBoundingClientRect(),
      m = d.ctx.parts[d.k].min || 60,
      span = (PH1 - PH0) * 60,
      ppm = r.width / span;
    const off = d.off != null ? d.off : Math.min((m * ppm) / 2, 40);
    let mins = PH0 * 60 + (e.clientX - off - r.left) / ppm;
    mins = Math.round(mins / 15) * 15;
    mins = Math.max(PH0 * 60, Math.min(PH1 * 60 - Math.min(m, span), mins));
    const g = document.createElement("i");
    g.className = "pg c" + (d.k % PPC);
    g.style.left = ((mins - PH0 * 60) / span) * 100 + "%";
    g.style.width = (Math.min(m, span) / span) * 100 + "%";
    const st = new Date(2000, 0, 1, 0, mins);
    g.textContent = hm(st) + "–" + hmMs(+st + m * 6e4);
    bar.appendChild(g);
    d.gh = g;
    d.at = bar.dataset.ppday + "T" + hm(st);
  } else if (tray && d.el.contains(tray)) {
    d.at = "none";
    tray.classList.add("hot");
  }
  if (d.at !== "none") d.el.querySelector(".pptray.hot")?.classList.remove("hot");
});
const ppEnd = () => {
  const d = ppDrag;
  if (!d) return;
  ppDrag = null;
  d.gh?.remove();
  d.src.classList.remove("dragging");
  document.body.classList.remove("ppdrag");
  if (!d.moved) {
    d.ctx.sel = d.ctx.sel === d.k ? null : d.k;
    ppRender(d.el, d.ctx);
    return;
  }
  if (d.at === "none") {
    d.ctx.parts[d.k].start = "";
    d.ctx.sel = null;
    d.ctx.onChange?.();
  } else if (d.at) {
    d.ctx.parts[d.k].start = d.at;
    d.ctx.sel = null;
    d.ctx.onChange?.();
  } else ppRender(d.el, d.ctx);
};
document.addEventListener("pointerup", ppEnd);
document.addEventListener("pointercancel", () => {
  if (ppDrag) {
    ppDrag.moved = false;
    ppDrag.at = null;
    ppEnd();
  }
});
document.addEventListener("click", (e) => {
  const more = e.target.closest?.(".pplan [data-plmore]");
  if (more) {
    const el = more.closest(".pplan");
    ppMore(el, el._pp, +more.dataset.plmore);
    return;
  }
  const bar = e.target.closest?.(".pplan .dbar[data-ppday]");
  if (!bar || e.target.closest("[data-pbi]")) return;
  const el = bar.closest(".pplan"),
    ctx = el?._pp;
  if (!ctx || ctx.sel == null) return;
  const p = ctx.parts[ctx.sel],
    r = bar.getBoundingClientRect(),
    span = (PH1 - PH0) * 60,
    m = p.min || 60;
  let mins = PH0 * 60 + ((e.clientX - r.left) / r.width) * span - m / 2;
  mins = Math.max(PH0 * 60, Math.min(PH1 * 60 - Math.min(m, span), Math.round(mins / 15) * 15));
  p.start = bar.dataset.ppday + "T" + hm(new Date(2000, 0, 1, 0, mins));
  ctx.sel = null;
  ctx.onChange?.();
});

/* ---------- "Schedule parts" dialog for existing tasks ---------- */
async function openParts(pid, keys, obj) {
  const it = items.get(pid) || obj;
  if (!it) return;
  const rows = partRows(it);
  if (!rows.length) {
    toast("All parts are done.");
    return;
  }
  const n = rows.length;
  spCtx = {
    pid,
    obj: it,
    rows: rows.map((r) => {
      const x = { ...r, on: keys ? keys.includes(r.key) : true, min: partDur(it, r, n), start: "" };
      if (r.c?.plan?.start) {
        x.start = r.c.plan.start;
        x.min = Math.max(1, Math.round((parseDT(r.c.plan.end) - parseDT(r.c.plan.start)) / 6e4));
        x.had = x.start;
      }
      return x;
    }),
  };
  $("spTitle").textContent = "Schedule parts: " + it.title;
  $("spSub").innerHTML =
    `<span class="dot d-${esc(it.cat)}"></span> ${esc(it.cat)}${it.due ? " · due " + esc(dueTxt(it)) : ""}`;
  const feed = busyFeed(rows.filter((r) => r.c?.plan?.eventId).map((r) => r.c.plan.eventId)),
    me = spCtx;
  spCtx.pp = {
    parts: [],
    busy: feed.list,
    feed,
    step: 0,
    from: new Date(),
    until: it.due ? dlEnd(it) : addDays(today(), 21),
    due: it.due || "",
    sel: null,
    onChange: () => spRender(),
  };
  spRender("Looking at your calendar …");
  if (!$("spdlg").open) $("spdlg").showModal();
  const need = new Date(Math.max(+addMonths(today(), 1), +addDays(spCtx.pp.until, 15)));
  try {
    await feed.load(need);
  } catch (e) {
    console.error(e);
    me.err = true;
  }
  if (spCtx !== me) return;
  feed.load(addMonths(today(), 2)).catch((e) => console.error(e));
  spCtx.pp.parts = spCtx.rows.filter((r) => r.on);
  ppSuggest(spCtx.pp, false);
  spRender(spCtx.err ? "Couldn't read the calendar, so busy times aren't shown." : "");
}
function spRender(msg) {
  const _d = $("spdlg"),
    _sc = [..._d.querySelectorAll("*")].filter((x) => x.scrollTop > 0).map((x) => [x.id || x.className, x.scrollTop]),
    _ds = _d.scrollTop;
  requestAnimationFrame(() => {
    _d.scrollTop = _ds;
    for (const [k, v] of _sc) {
      const x =
        _d.querySelector("#" + CSS.escape(k)) ||
        _d.querySelector(
          "." +
            String(k)
              .split(" ")
              .filter(Boolean)
              .map((c) => CSS.escape(c))
              .join("."),
        );
      if (x) x.scrollTop = v;
    }
  });
  if (!spCtx) return;
  spCtx.pp.parts = spCtx.rows.filter((r) => r.on);
  const n = spCtx.rows.filter((r) => r.on && r.start && r.start !== r.had).length;
  $("spBody").innerHTML =
    (msg ? `<p class="sphead">${esc(msg)}</p>` : "") +
    `<div class="pplist">${spCtx.rows
      .map((r, k) => {
        const a = r.start ? parseDT(r.start) : null,
          b = a ? new Date(+a + r.min * 6e4) : null;
        return `<div class="pli${r.on ? "" : " off"}" data-spi="${k}"><label class="plon"><input type="checkbox" data-sp="on" aria-label="Schedule ${esc(r.t)}"${r.on ? " checked" : ""}></label><span class="plsw c${spCtx.pp.parts.indexOf(r) % PPC}"></span><span class="pln">${esc(r.t)}</span><select data-sp="m" aria-label="Length of ${esc(r.t)}">${bdOpts(r.min)}</select><span class="plw">${a ? esc(WD[a.getDay()] + " " + a.getDate() + "." + (a.getMonth() + 1) + ". " + hm(a) + "–" + hm(b)) : "not placed"}${r.had && r.start === r.had ? " · unchanged" : ""}</span></div>`;
      })
      .join("")}</div><div class="pplan" id="spPlan"></div>`;
  ppRender($("spPlan"), spCtx.pp);
  $("spOk").textContent = n ? "Book " + n + (n === 1 ? " part" : " parts") : "Book";
  $("spOk").disabled = !n;
}
$("spBody").addEventListener("change", (e) => {
  const f = e.target.closest("[data-sp]"),
    row = e.target.closest("[data-spi]");
  if (!f || !row || !spCtx) return;
  const r = spCtx.rows[+row.dataset.spi],
    k = f.dataset.sp;
  if (k === "on") {
    r.on = f.checked;
    if (r.on && !r.start) {
      spCtx.pp.parts = spCtx.rows.filter((x) => x.on);
      ppSuggest(spCtx.pp, false);
    }
  } else if (k === "m") {
    r.min = +f.value || r.min;
  }
  spRender();
});
$("spSug").addEventListener("click", () => {
  if (!spCtx) return;
  spCtx.pp.parts = spCtx.rows.filter((r) => r.on);
  ppSuggest(spCtx.pp, true);
  spRender();
});
$("spCancel").addEventListener("click", () => $("spdlg").close());
$("spf").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!spCtx) return;
  const list = spCtx.rows
    .filter((r) => r.on && r.start && r.start !== r.had)
    .map((r) => ({ key: r.key, a: parseDT(r.start), b: new Date(+parseDT(r.start) + r.min * 6e4) }));
  if (!list.length) return;
  $("spOk").disabled = true;
  $("spOk").textContent = "Booking …";
  const pid = spCtx.pid,
    obj = spCtx.obj;
  await bookParts(pid, list, obj);
  $("spdlg").close();
  spCtx = null;
});
/* one part: save it (if it is still a line in the parent), block its time, link both. Throws with a message.
   m remembers the saved part (id), its event (plan) and success (done) across tries. */
async function bookPart(it, subs, x, order, made, warn, m) {
  let c;
  if (x.key.startsWith("sub:")) {
    const s = subs[+x.key.split(":")[2]];
    if (!s || (s.child && s.child !== m.id)) return null;
    const id = m.id || col.doc().id;
    c = items.get(id) || {
      id,
      title: it.title + " – " + s.t,
      cat: it.cat,
      due: it.due || "",
      time: it.time || "",
      effort: Math.round((x.b - x.a) / 6e4),
      flexible: !!it.flexible,
      note: "",
      done: false,
      created: Date.now() + order,
      repeat: "",
      subs: [],
      parent: it.id,
    };
    if (!m.id) {
      if (!(await put(id, bare(c)))) throw new Error("part not saved");
      m.id = id;
    }
    s.child = id;
    made.push(id);
  } else c = items.get(x.key);
  if (!c || m.done) return null;
  const prev = c.plan ? { ...c.plan } : null,
    sig = [+x.a, +x.b].join("|");
  if (!m.plan || m.sig !== sig) m.plan = await placeBlock(m.plan ? { ...c, plan: m.plan } : c, x.a, x.b, c.title, warn);
  m.sig = sig;
  const d = { ...bare(c), plan: m.plan, effort: Math.round((x.b - x.a) / 6e4) };
  delete d.planGone;
  delete d.lastPlan;
  if (!(await put(c.id, d))) {
    if (!m.keep) warn.push(await dropBlock(m.plan, c.plan));
    throw new Error("block not linked");
  }
  m.done = true;
  return { id: c.id, prev, plan: m.plan, isNew: made.includes(c.id) };
}
/* take a booking back: moved blocks return, new blocks and new parts go */
async function unbook(pid, before, placed, made, conv) {
  for (const p of placed) {
    try {
      if (p.prev) {
        const c = items.get(p.id);
        if (c) {
          const np = await placeBlock({ ...c, plan: p.plan }, parseDT(p.prev.start), parseDT(p.prev.end));
          await put(p.id, { ...bare(items.get(p.id) || c), plan: np });
        }
      } else {
        await mcp.callTool(GC, "delete_event", {
          eventId: p.plan.eventId,
          calendarId: p.plan.calId,
          notificationLevel: "NONE",
        });
        if (!p.isNew) {
          const c = items.get(p.id);
          if (c) {
            const d = bare(c);
            delete d.plan;
            await put(p.id, d);
          }
        }
      }
    } catch (x) {
      console.error(x);
    }
  }
  if (conv && !(await putBack(pid, conv, before))) return;
  await delDocs(made);
  await refreshCalendar();
}
async function bookParts(pid, list, obj, memo) {
  const it = items.get(pid) || obj;
  if (!it || !col) return;
  const before = bare(it),
    subs = (it.subs || []).map((s) => ({ ...s })),
    made = [],
    placed = [],
    warn = [];
  let fails = 0;
  toast("Booking " + list.length + (list.length === 1 ? " part" : " parts") + " …");
  for (const x of list) {
    const m = memo ? (memo[x.key] = memo[x.key] || { keep: true }) : {};
    try {
      const r = await bookPart(it, subs, x, made.length, made, warn, m);
      if (r) placed.push(r);
    } catch (err) {
      console.error(err);
      fails++;
      if (/not found in Google/.test(err?.message)) warn.push(err.message);
    }
  }
  const conv = made.length > 0 && { ...before, subs, effort: 0 };
  const linked = !conv || (await put(pid, conv));
  if (memo) memo.linked = linked;
  if (!linked && !memo) {
    await unbook(pid, before, placed, made, false);
    partPick.delete(pid);
    render();
    setTimeout(
      () => toast("Booking failed: the task could not be updated, so the new parts were removed again.", null, 10000),
      0,
    );
    return [];
  }
  await refreshCalendar();
  const undo = () => unbook(pid, before, placed, made, conv);
  partPick.delete(pid);
  render();
  const msg = bookedMsg(list, placed, made, fails, linked) + warnTxt([...new Set(warn)]);
  setTimeout(() => toast(msg, placed.length ? undo : null, 10000), 0);
  return placed;
}
function bookedMsg(list, placed, made, fails, linked) {
  if (!placed.length) {
    const n = made.filter((id) => !placed.some((p) => p.id === id)).length;
    return (
      "Booking failed. " +
      (n ? n + (n === 1 ? " part was" : " parts were") + " created without a block." : "Nothing was changed.")
    );
  }
  const first = list.map((x) => x.a).sort((a, b) => a - b)[0];
  return (
    "Booked " +
    placed.length +
    (placed.length === 1 ? " part" : " parts") +
    (first ? " from " + dshort(first) + " " + hm(first) : "") +
    (fails ? " · " + fails + " failed" : "") +
    (linked ? "" : " · the task could not be updated")
  );
}
function dropParts(data, at) {
  if (typeof data !== "string") return false;
  let pid = null,
    keys = null;
  if (data.startsWith("parts:")) {
    const [a, b] = data.slice(6).split("|");
    pid = a;
    keys = (b || "").split(",").filter(Boolean);
  } else {
    const it = items.get(data);
    if (it && !it.plan && allSplit(it) && partRows(it).length) {
      pid = data;
      keys = null;
    }
  }
  if (!pid) return false;
  const it = items.get(pid);
  if (!it) return true;
  const rows = partRows(it).filter((r) => !keys || keys.includes(r.key));
  if (!rows.length) return true;
  let a = new Date(at);
  const list = rows.map((r) => {
    const dur = r.c?.plan
      ? Math.max(15, Math.round((parseDT(r.c.plan.end) - parseDT(r.c.plan.start)) / 6e4))
      : partDur(it, r, partRows(it).length);
    const x = { key: r.key, a: new Date(a), b: new Date(+a + dur * 6e4) };
    a = x.b;
    return x;
  });
  bookParts(pid, list).then((pl) => {
    const l = list[list.length - 1];
    if (pl && pl.length)
      afterPlace(
        list[0].a,
        l.b,
        it.title,
        pl.map((x) => x.plan.eventId),
      );
  });
  return true;
}
