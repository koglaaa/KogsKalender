/* drag calendar blocks to reschedule (mouse / pen) */
let evDrag = null,
  noClick = 0;
function findEv(cat, id) {
  return (evs[cat] || []).find((e) => e && e.id === id);
}
function colAt(x, y) {
  const el = document.elementFromPoint(x, y);
  return el && el.closest("#plan [data-pday], #cal [data-pday]");
}
let lp = null;
function evDown(e) {
  if (e.target.closest(".pedit,.rh,.eg") || rzDrag) return;
  const a = e.target.closest("#plan a.pev[data-evid], #cal a.pev[data-evid]");
  if (a && a.classList.contains("resizing") && e.pointerType !== "touch") return;
  if (!a || e.button !== 0) return;
  if (e.pointerType === "touch") {
    clearTimeout(lp?.t);
    const pe = {
      target: e.target,
      button: 0,
      clientX: e.clientX,
      clientY: e.clientY,
      pointerType: "mouse",
      preventDefault() {},
    };
    lp = {
      x: e.clientX,
      y: e.clientY,
      t: setTimeout(() => {
        lp = null;
        evDown(pe);
        if (evDrag) {
          evDrag.on = false;
          evDrag.touch = true;
          try {
            navigator.vibrate && navigator.vibrate(12);
          } catch {
            /* the device cannot vibrate */
          }
          a.classList.add("lpready");
        }
      }, 420),
    };
    return;
  }
  const ev = findEv(a.dataset.evcat, a.dataset.evid);
  if (!ev) return;
  e.preventDefault();
  const s = evStart(ev),
    en = evEnd(ev),
    r = a.getBoundingClientRect(),
    col = a.closest("[data-pday]"),
    cr = col.getBoundingClientRect();
  const minPerPx = ((PH1 - PH0) * 60) / cr.height,
    off = Math.round((e.clientY - r.top) * minPerPx);
  evDrag = {
    a,
    ev,
    cat: a.dataset.evcat,
    s,
    en,
    dur: (en - s) / 6e4,
    off,
    x: e.clientX,
    y: e.clientY,
    on: false,
    ghost: null,
    to: null,
  };
}
document.addEventListener("pointerdown", evDown);
document.addEventListener(
  "pointermove",
  (e) => {
    if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) {
      clearTimeout(lp.t);
      lp = null;
    }
  },
  true,
);
document.addEventListener(
  "pointerup",
  () => {
    if (lp) {
      clearTimeout(lp.t);
      lp = null;
    }
  },
  true,
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (evDrag && evDrag.touch) {
      e.preventDefault();
      const t = e.touches[0];
      if (t) evMove({ clientX: t.clientX, clientY: t.clientY });
    }
  },
  { passive: false },
);
document.addEventListener("touchend", (e) => {
  if (evDrag && evDrag.touch) {
    const t = e.changedTouches[0];
    evUp({ target: t ? document.elementFromPoint(t.clientX, t.clientY) : null });
  }
});
document.addEventListener("pointercancel", () => {
  if (evDrag && evDrag.touch) return;
  if (lp) {
    clearTimeout(lp.t);
    lp = null;
  }
});
document.addEventListener("pointermove", (e) => {
  if (evDrag && evDrag.touch && e.pointerType === "touch") return;
  evMove(e);
});
function evMove(e) {
  const d = evDrag;
  if (!d) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true;
    d.a.classList.add("dragsrc");
    document.body.classList.add("evdragging");
    d.ghost = d.a.cloneNode(true);
    d.ghost.classList.add("pghost");
    d.ghost.removeAttribute("href");
    d.ghost.classList.remove("mine");
  }
  const col = colAt(e.clientX, e.clientY);
  if (!col) return;
  const cr = col.getBoundingClientRect(),
    f = (e.clientY - cr.top) / cr.height;
  let m = Math.round((PH0 * 60 + f * (PH1 - PH0) * 60 - d.off) / 15) * 15;
  m = Math.max(0, Math.min(24 * 60 - d.dur, m));
  const st = parse(col.dataset.pday);
  st.setHours(0, m, 0, 0);
  const en = new Date(+st + d.dur * 6e4);
  d.to = st;
  if (d.ghost.parentNode !== col) col.appendChild(d.ghost);

  d.ghost.style.top = ((m / 60 - PH0) * col.offsetHeight) / (PH1 - PH0) + "px";
  const b = d.ghost.querySelector("b");
  if (b) b.textContent = hm(st) + "–" + hm(en);
}
async function moveEv(cat, ev, st, en, silent) {
  const old = [evStart(ev), evEnd(ev)];
  ev.start = { ...(ev.start || {}), dateTime: st.toISOString() };
  ev.end = { ...(ev.end || {}), dateTime: en.toISOString() };
  render();
  try {
    if (!calIds?.[cat] || !mcp) throw { code: "not_granted" };
    await mcp.callTool(GC, "update_event", {
      eventId: ev.id,
      calendarId: calIds[cat],
      startTime: iso(st),
      endTime: iso(en),
    });
    linkTimes(ev.id, st, en);
    if (!silent) {
      const ov = overlapTxt(st, en, ev.id);
      toast(
        "Updated “" +
          (ev.summary || "Event") +
          "”: " +
          dshort(st) +
          " " +
          hm(st) +
          "–" +
          hm(en) +
          (ov ? " · " + ov : ""),
        () => moveEv(cat, ev, old[0], old[1], true),
        ov ? 10000 : 8000,
      );
      askDeadlines(ev, old[1], en);
      afterPlace(st, en, ev.summary || "Event", [ev.id]);
    }
    await refreshCalendar();
  } catch (err) {
    ev.start = { ...ev.start, dateTime: old[0].toISOString() };
    ev.end = { ...ev.end, dateTime: old[1].toISOString() };
    render();
    toast(err && err.code ? errText(err) : "Moving failed. Nothing was changed.");
  }
}
document.addEventListener("pointerup", (e) => {
  if (evDrag && evDrag.touch && e.pointerType === "touch" && evDrag.on) return;
  evUp(e);
});
function evUp() {
  setTimeout(() => {
    if (needRender && !evDrag) render();
  }, 0);
  const d = evDrag;
  if (d && d.touch && !d.on) {
    d.a.classList.remove("lpready");
    evDrag = null;
    noClick = Date.now();
    return;
  }
  evDrag = null;
  if (!d) return;
  d.a.classList.remove("lpready");
  if (!d.on) return;
  noClick = Date.now();
  d.ghost?.remove();
  d.a.classList.remove("dragsrc");
  document.body.classList.remove("evdragging");
  if (d.to && +d.to !== +d.s) moveEv(d.cat, d.ev, d.to, new Date(+d.to + d.dur * 6e4));
}
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && evDrag?.on) {
      const d = evDrag;
      evDrag = null;
      d.ghost?.remove();
      d.a.classList.remove("dragsrc");
      document.body.classList.remove("evdragging");
    }
  },
  true,
);
let clk = null,
  rz = null,
  rzDrag = null;
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".pev,.evb[data-e1]")) {
    e.preventDefault();
    e.target.click();
  }
});
document.addEventListener(
  "click",
  (e) => {
    const a = e.target.closest?.("#plan a.pev, #cal a.pev, .evb[data-e1], .pmd[data-e1]");
    if (!a) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (Date.now() - noClick < 300 || e.target.closest(".rh")) return;
    if (a.classList.contains("resizing")) return;
    const id = a.dataset.e1,
      cat = a.dataset.c1;
    if (!id) return;
    if (clk && clk.id === id && Date.now() - clk.t < 320) {
      clearTimeout(clk.tm);
      clk = null;
      if (a.dataset.evid) startResize(a);
      return;
    }
    clearTimeout(clk?.tm);
    clk = {
      id,
      t: Date.now(),
      tm: setTimeout(
        () => {
          clk = null;
          openEvDetails(cat, id);
        },
        a.dataset.evid ? 260 : 0,
      ),
    };
  },
  true,
);
let crt = null,
  lastPT = "mouse";
document.addEventListener(
  "pointerdown",
  (e) => {
    lastPT = e.pointerType;
  },
  true,
);
function slotAt(col, y) {
  const cr = col.getBoundingClientRect(),
    f = Math.min(1, Math.max(0, (y - cr.top) / cr.height));
  return Math.round((PH0 * 60 + f * (PH1 - PH0) * 60) / 15) * 15;
}
function emptyBody(t) {
  if (!t.closest) return null;
  if (t.closest(".pev,.pedit,.eg,.rh,.phead,.pghost")) return null;
  return t.closest("#plan [data-pday], #cal [data-pday]");
}
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.pointerType === "touch" || rz) return;
  const col = emptyBody(e.target);
  if (!col) return;
  e.preventDefault();
  const m = slotAt(col, e.clientY);
  crt = { col, m0: Math.floor(m / 30) * 30, m1: Math.floor(m / 30) * 30 + 60, y0: e.clientY, on: false, box: null };
});
document.addEventListener("pointermove", (e) => {
  if (!crt) return;
  if (!crt.on && Math.abs(e.clientY - crt.y0) < 6) return;
  crt.on = true;
  const a = slotAt(crt.col, crt.y0),
    b = slotAt(crt.col, e.clientY);
  crt.m0 = Math.min(a, b);
  crt.m1 = Math.max(Math.max(a, b), crt.m0 + 15);
  if (!crt.box) {
    crt.box = document.createElement("div");
    crt.box.className = "pnew";
    crt.col.appendChild(crt.box);
  }
  const H = crt.col.offsetHeight,
    toY = (m) => ((m / 60 - PH0) / (PH1 - PH0)) * H;
  crt.box.style.top = toY(crt.m0) + "px";
  crt.box.style.height = Math.max(10, toY(crt.m1) - toY(crt.m0) - 2) + "px";
  const d0 = new Date(0, 0, 1, 0, crt.m0),
    d1 = new Date(0, 0, 1, 0, crt.m1);
  crt.box.textContent = hm(d0) + "–" + hm(d1);
});
document.addEventListener("pointerup", () => {
  if (!crt) return;
  const c = crt;
  crt = null;
  noClick = Date.now();
  if (!c.box) {
    c.box = document.createElement("div");
    c.box.className = "pnew";
    c.col.appendChild(c.box);
    const H = c.col.offsetHeight,
      toY = (m) => ((m / 60 - PH0) / (PH1 - PH0)) * H;
    c.box.style.top = toY(c.m0) + "px";
    c.box.style.height = Math.max(10, toY(c.m1) - toY(c.m0) - 2) + "px";
    c.box.textContent = hm(new Date(0, 0, 1, 0, c.m0)) + "–" + hm(new Date(0, 0, 1, 0, c.m1));
  }
  newEventAt(c.col.dataset.pday, c.m0, c.m1 - c.m0, c.box);
  if (needRender) render();
});
document.addEventListener("click", (e) => {
  if (lastPT !== "touch" || Date.now() - noClick < 300) return;
  const col = emptyBody(e.target);
  if (!col) return;
  const m = slotAt(col, e.clientY),
    m0 = Math.floor(m / 30) * 30;
  const bx = document.createElement("div");
  bx.className = "pnew";
  col.appendChild(bx);
  const H = col.offsetHeight,
    toY = (v) => ((v / 60 - PH0) / (PH1 - PH0)) * H;
  bx.style.top = toY(m0) + "px";
  bx.style.height = Math.max(10, toY(m0 + 60) - toY(m0) - 2) + "px";
  bx.textContent = hm(new Date(0, 0, 1, 0, m0)) + "–" + hm(new Date(0, 0, 1, 0, m0 + 60));
  newEventAt(col.dataset.pday, m0, 60, bx);
});
let qa = null;
function newEventAt(day, startMin, dur, anchor) {
  if (!anchor || !mcp) return fullEventAt(day, startMin, dur);
  closeQA();
  const st0 = parse(day);
  st0.setHours(0, startMin, 0, 0);
  const en0 = new Date(+st0 + dur * 6e4);
  const el = document.createElement("div");
  el.className = "qa";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Quick add event");
  const cat0 = st.cat !== "all" ? st.cat : "Privat";
  el.innerHTML = `<input class="qat" placeholder="Add title" aria-label="Event title" maxlength="200"><div class="qak" role="group" aria-label="Type"><button type="button" class="on" data-qakind="event" aria-pressed="true">Event</button><button type="button" data-qakind="task" aria-pressed="false">Task with this block</button></div><div class="qaw">${esc(dshort(st0))} · ${hm(st0)}–${hm(en0)}</div><div class="qac" role="group" aria-label="Calendar">${CATS.map((c) => `<button type="button" class="fo${c === cat0 ? " on" : ""}" data-qacat="${c}" aria-pressed="${c === cat0}"><span class="dot d-${c}"></span>${c}</button>`).join("")}</div><div class="qab"><button type="button" class="linkb" data-qamore>More options</button><button type="button" class="add" data-qasave>Save</button></div>`;
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect(),
    W = Math.min(320, innerWidth - 24);
  el.style.width = W + "px";
  let x = r.right + 10;
  if (x + W > innerWidth - 12) x = Math.max(12, r.left - W - 10);
  let y = Math.min(Math.max(12, r.top), innerHeight - el.offsetHeight - 12);
  if (isPhone()) {
    x = 12;
    y = innerHeight - el.offsetHeight - 90;
    el.style.width = innerWidth - 24 + "px";
  }
  el.style.left = x + "px";
  el.style.top = y + "px";
  qa = { el, day, startMin, dur, cat: cat0, kind: "event", mark: anchor, t: Date.now() };
  el.querySelector(".qat").focus();
}
let ckSel = 0,
  ckItems = [];
