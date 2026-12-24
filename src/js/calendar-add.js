function closeQA() {
  if (!qa) return;
  qa.el.remove();
  qa.mark?.remove?.();
  qa = null;
}
async function saveQA() {
  if (!qa) return;
  const t = qa.el.querySelector(".qat").value.trim();
  if (!t) {
    qa.el.querySelector(".qat").focus();
    return;
  }
  const { day, startMin, dur, cat, kind } = qa;
  const bs = parse(day);
  bs.setHours(0, startMin, 0, 0);
  const be = new Date(+bs + dur * 6e4);
  closeQA();
  try {
    const ids = await getCalIds(),
      cal = calFor(ids, cat);
    toast("Adding …");
    const r = await mcp.callTool(GC, "create_event", {
      summary: t,
      calendarId: cal,
      startTime: iso(bs),
      endTime: iso(be),
      ...(kind === "task" ? { description: APPMARK } : {}),
    });
    if (kind === "task" && col) {
      const eid = evIdOf(r),
        id = col.doc().id,
        plan = eid ? { eventId: eid, calId: cal, start: pKey(bs), end: pKey(be) } : null;
      if (
        !(await put(id, {
          title: t,
          cat,
          due: day,
          time: "",
          effort: dur,
          flexible: true,
          note: "",
          done: false,
          created: Date.now(),
          repeat: "",
          subs: [],
          ...(plan ? { plan } : {}),
        }))
      )
        return toast(
          plan
            ? await dropBlock(plan, null)
            : "Saving failed. The event is in Google Calendar, but no task was created.",
          null,
          10000,
        );
      if (!plan)
        return toast(
          "Task saved without its block: the event is in Google Calendar but could not be linked.",
          null,
          10000,
        );
    }
    await refreshCalendar();
    const ov = overlapTxt(bs, be, evIdOf(r));
    toast(
      (kind === "task" ? "Task added with its block in " : "Added to ") +
        cat +
        ": " +
        dshort(bs) +
        " " +
        hm(bs) +
        "–" +
        hm(be) +
        (ov ? " · " + ov : ""),
      null,
      ov ? 9000 : 6000,
    );
    afterPlace(bs, be, t, [evIdOf(r)]);
  } catch (err) {
    toast(
      err && err.code ? errText(err) : (err && err.message) || "Couldn't add the event. Nothing was changed.",
      null,
      9000,
    );
  }
}
document.addEventListener(
  "click",
  (e) => {
    if (!qa) return;
    const qk = e.target.closest?.("[data-qakind]");
    if (qk) {
      qa.kind = qk.dataset.qakind;
      qa.el.querySelectorAll("[data-qakind]").forEach((b) => {
        const on = b === qk;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on);
      });
      qa.el.querySelector(".qat").placeholder = qa.kind === "task" ? "Task title" : "Add title";
      qa.el.querySelector(".qat").focus();
      return;
    }
    const c = e.target.closest?.("[data-qacat]");
    if (c) {
      qa.cat = c.dataset.qacat;
      qa.el.querySelectorAll("[data-qacat]").forEach((b) => {
        const on = b === c;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on);
      });
      return;
    }
    if (e.target.closest?.("[data-qasave]")) {
      saveQA();
      return;
    }
    if (e.target.closest?.("[data-qamore]")) {
      const { day, startMin, dur, cat } = qa,
        t = qa.el.querySelector(".qat").value;
      closeQA();
      fullEventAt(day, startMin, dur);
      $("fTitle").value = t;
      if (typeof setCat === "function")
        try {
          setCat(cat);
        } catch {
          /* the category stays as the form had it, and the form shows it */
        }
      return;
    }
    if (!e.target.closest?.(".qa") && Date.now() - qa.t > 350) closeQA();
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (!qa) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeQA();
  } else if (e.key === "Enter" && e.target.closest?.(".qa") && !e.target.closest("button")) {
    e.preventDefault();
    saveQA();
  }
});
function fullEventAt(day, startMin, dur) {
  openForm();
  setKind("event");
  const st = parse(day);
  st.setHours(0, startMin, 0, 0);
  fbFields.set({ date: day, s: st.getHours() * 60 + st.getMinutes(), d: dur });
  syncBlock();
}
$("zIn").addEventListener("click", () => setZoom(zoomF * 1.25));
$("zOut").addEventListener("click", () => setZoom(zoomF / 1.25));
document.addEventListener(
  "wheel",
  (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (!e.target.closest?.("#plan .pgrid, #cal .pgrid")) return;
    e.preventDefault();
    setZoom(zoomF * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004));
  },
  { passive: false },
);
let pinch = null;
document.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length === 2 && e.target.closest?.(".pgrid")) {
      const d = Math.abs(e.touches[0].clientY - e.touches[1].clientY);
      pinch = { d: Math.max(30, d), z: zoomF };
    }
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const d = Math.max(30, Math.abs(e.touches[0].clientY - e.touches[1].clientY));
    setZoom((pinch.z * d) / pinch.d);
  },
  { passive: false },
);
document.addEventListener(
  "touchend",
  (e) => {
    if (e.touches.length < 2) pinch = null;
  },
  { passive: true },
);
function endResize() {
  if (!rz) return;
  rz.a.classList.remove("resizing");
  rz.a.querySelectorAll(".rh").forEach((x) => x.remove());
  rz = null;
}
function startResize(a) {
  endResize();
  const ev = findEv(a.dataset.evcat, a.dataset.evid);
  if (!ev) return;
  rz = { a, ev, cat: a.dataset.evcat, s: evStart(ev), en: evEnd(ev) };
  a.classList.add("resizing");
  a.insertAdjacentHTML(
    "beforeend",
    `<i class="rh top" data-rh="s" aria-hidden="true"></i><i class="rh bot" data-rh="e" aria-hidden="true"></i>`,
  );
  toast("Drag the top or bottom edge to change the time. Esc or tap elsewhere to finish.");
}
document.addEventListener(
  "pointerdown",
  (e) => {
    const h = e.target.closest?.(".rh,.eg");
    if (!h) {
      if (rz && !e.target.closest?.(".pev.resizing")) endResize();
      return;
    }
    if (e.button !== 0) return;
    if (h.classList.contains("eg")) {
      if (e.pointerType === "touch") return;
      const a = h.closest(".pev"),
        ev = a && findEv(a.dataset.evcat, a.dataset.evid);
      if (!ev) return;
      endResize();
      rz = { a, ev, cat: a.dataset.evcat, s: evStart(ev), en: evEnd(ev), live: true };
      a.classList.add("resizing");
    }
    if (!rz) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      h.setPointerCapture(e.pointerId);
    } catch {
      /* without pointer capture, resizing still works while the pointer stays on the block */
    }
    rzDrag = { edge: h.dataset.rh || h.dataset.eg, col: rz.a.closest("[data-pday]"), ns: rz.s, ne: rz.en };
  },
  true,
);
document.addEventListener(
  "pointermove",
  (e) => {
    if (!rzDrag || !rz) return;
    e.preventDefault();
    const col = rzDrag.col,
      cr = col.getBoundingClientRect(),
      f = Math.min(1, Math.max(0, (e.clientY - cr.top) / cr.height));
    const m = Math.round((PH0 * 60 + f * (PH1 - PH0) * 60) / 15) * 15,
      day = parse(col.dataset.pday),
      t = new Date(day);
    t.setHours(0, m, 0, 0);
    if (rzDrag.edge === "s") {
      rzDrag.ns = new Date(Math.min(+t, +rzDrag.ne - 15 * 6e4));
    } else {
      rzDrag.ne = new Date(Math.max(+t, +rzDrag.ns + 15 * 6e4));
    }
    const H = col.offsetHeight,
      toY = (d) => ((d.getHours() + d.getMinutes() / 60 - PH0) / (PH1 - PH0)) * H;
    const y1 = Math.max(0, toY(rzDrag.ns)),
      y2 = ymd(rzDrag.ne) !== ymd(day) ? H : toY(rzDrag.ne);
    rz.a.style.top = y1 + "px";
    rz.a.style.height = Math.max(14, y2 - y1 - 2) + "px";
    const b = rz.a.querySelector("b");
    if (b) b.textContent = hm(rzDrag.ns) + "–" + hm(rzDrag.ne);
  },
  true,
);
document.addEventListener(
  "pointerup",
  () => {
    if (!rzDrag || !rz) return;
    const d = rzDrag;
    rzDrag = null;
    noClick = Date.now();
    const { cat, ev, s, en, live } = rz;
    if (+d.ns !== +s || +d.ne !== +en) {
      endResize();
      moveEv(cat, ev, d.ns, d.ne);
    } else if (live) {
      endResize();
      if (needRender) render();
    } else if (needRender) render();
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && rz) {
    endResize();
    render();
  }
});
