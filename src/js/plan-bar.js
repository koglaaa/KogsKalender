/* ---- The toolbar of Morrow Plan: a choice, a button and the search, in the same place on every page ----
                 choice (.segc)                 button            search
     Calendar    #cats   calendars              #fMenu Filter     events of a year around today
     Tasks, Projects
                 #views  open, this week, …     #fMenu Filter     the list below, while you type
     Time        #tvw    day or archive         #repB             logged sessions
   Widths are set once in head.css (--barSeg, --barBtn, --barQ), so that nothing moves when the page changes. A page that
   has no use for a field gets another one of the same size, never a gap.
   On Calendar and Time the hits open below the field and the page behind stays as it is. */
const PB_SHOWN = 8;
const PB_TEXT = {
  plan: ["Search calendar …", "Search the calendar"],
  time: ["Search logged time …", "Search logged time"],
  aufgaben: ["Search tasks …", "Search tasks"],
};
const pbPage = () => (isPhone() || tab === "aufgaben" ? "aufgaben" : tab === "time" ? "time" : "plan");
let pbHits = [],
  pbSel = 0,
  pbFor = "",
  /* what Google found for the text: {q, list | null while it is asked, bad: true when it could not be read} */
  pbFar = { q: "", list: [] },
  pbWait = 0;
/* called whenever the tabs are drawn */
function pbDraw() {
  const page = pbPage(),
    time = page === "time";
  $("tvw").hidden = $("repB").hidden = !time;
  $("fMenu").hidden = !isPhone() && time;
  $("cats").hidden = !isPhone() && page !== "plan";
  if (time) pbTime();
  const [hint, label] = PB_TEXT[page];
  $("q").placeholder = hint;
  $("q").setAttribute("aria-label", label);
  if (page === pbFor) return;
  /* the text of the task list is kept, a search with hits below the field is over when the page changes */
  pbFor = page;
  $("q").value = page === "aufgaben" ? st.q : "";
  pbClose();
}
function pbTime() {
  const chip = (id, text) =>
    `<button type="button" class="chip" data-v="${id}" aria-pressed="${tlView === id}">${text}</button>`;
  segDraw($("tvw"), chip("day", "Day") + chip("archive", "Archive"));
}
$("tvw").addEventListener("click", (e) => {
  const v = e.target.closest("[data-v]")?.dataset.v;
  if (!v || v === tlView) return;
  tlShowView(v);
  pbTime();
});
$("repB").addEventListener("click", () => {
  tlShowReport();
  pbTime();
});

/* ---------- what is found ---------- */
/* an entry: {t, texts, at: ms, meta, dot, run} */
const pbEvent = (cat, x, now) => ({
  ...{ t: x.ev.summary, texts: [x.ev.location || ""], at: +x.s, late: +x.end < now, dot: "d-" + cat },
  ...{ meta: `${dshort(x.s)}${x.s.getFullYear() === new Date(now).getFullYear() ? "" : " " + x.s.getFullYear()}${x.allDay ? "" : " " + hm(x.s)}` },
  run: () => pbShowEvent(cat, x),
});
function pbEvents(q) {
  const now = Date.now(),
    near = allEvents(false).filter((x) => !x.dld && x.ev.id && x.ev.summary),
    known = new Set(near.map((x) => x.cat + x.ev.id)),
    far = pbFar.q === q ? (pbFar.list || []).filter((x) => !known.has(x.cat + x.ev.id)) : [];
  return [...near, ...far].map((x) => pbEvent(x.cat, x, now));
}
/* the day of the event, then its details as soon as that week is read */
function pbShowEvent(cat, x) {
  anchor = new Date(x.s);
  st.cat = st.cat === cat ? cat : "all";
  save();
  if (tab === "plan") {
    watchRange();
    render();
  } else setTab("plan");
  let left = 40;
  (function details() {
    if (tab !== "plan" || document.querySelector("dialog[open]")) return;
    if (findEv(cat, x.ev.id)) openEvDetails(cat, x.ev.id);
    else if (left--) setTimeout(details, 150);
  })();
}
/* from three months back to a year ahead; asked once the typing pauses */
function pbAsk(q) {
  clearTimeout(pbWait);
  if (pbFar.q === q) return;
  pbFar = { q, list: null };
  pbWait = setTimeout(async () => {
    const from = addDays(today(), -90),
      to = addDays(today(), 365),
      mine = pbFar;
    try {
      if (!mcp || !calIds) throw new Error("not connected");
      const lists = await Promise.all(
        Object.keys(calIds).map(async (cat) =>
          (await readEvents({ ...rangeArgs(cat, from, to), fullText: q })).map((ev) => ({ cat, ev })),
        ),
      );
      mine.list = lists.flat().flatMap(pbDated);
    } catch (e) {
      console.warn("calendar search", e);
      mine.list = [];
      mine.bad = true;
    }
    if (mine === pbFar && pbPage() === "plan" && $("q").value.trim() === q) pbShow(true);
  }, 300);
}
/* an event as allEvents() gives it */
function pbDated({ cat, ev }) {
  if (!ev?.id || !ev.summary || ev.status === "cancelled") return [];
  const allDay = !ev.start?.dateTime,
    of = (d) => (d?.dateTime ? new Date(d.dateTime) : d?.date ? parse(d.date) : null),
    s = of(ev.start),
    end = of(ev.end);
  return s && end ? [{ cat, ev, s, end, allDay }] : [];
}
function pbSessions() {
  const byId = new Map([...tlArchAll().filter((e) => !e.removed), ...tlMap.values()].map((e) => [e.id, e]));
  return [...byId.values()].map((e) => {
    const { task, cat } = pbTask(e);
    return {
      ...{ t: task, texts: [e.part || "", e.activity || "", e.note || ""], at: e.startMs, dot: cat && "d-" + cat },
      ...{ meta: `${dshort(new Date(e.startMs))}, ${tlFmt(tlMinutes(e))}` },
      run: () => pbShowSession(e),
    };
  });
}
const pbTask = (e) => {
  const it = items.get(e.taskId);
  return { task: e.title || e.task || it?.title || "Work", cat: it?.cat || items.get(it?.parent)?.cat || "" };
};
/* its day; an older one that only the archive still holds is shown in its week there */
function pbShowSession(e) {
  tlDayD = new Date(e.startMs);
  tlDayD.setHours(0, 0, 0, 0);
  if (!tlMap.has(e.id)) {
    tlShowReport();
    return pbTime();
  }
  tlView = "day";
  rangeKey = "";
  watchRange();
  render();
  pbTime();
  const row = $("time").querySelector(`tr[data-tledit="${CSS.escape(e.id)}"]`);
  row?.scrollIntoView({ block: "center" });
  row?.focus({ preventScroll: true });
}

/* ---------- the list below the field ---------- */
/* best match first; equal ones by their distance from today */
function pbFind(q) {
  const now = Date.now(),
    all = pbPage() === "time" ? pbSessions() : pbEvents(q);
  return all
    .map((x) => ({ x, r: Math.max(sxRank(q, x.t) && sxRank(q, x.t) + 1, sxRank(q, [x.t, ...x.texts].join(" ")) ? 1 : 0) }))
    .filter((h) => h.r)
    .sort((a, b) => b.r - a.r || !!a.x.late - !!b.x.late || Math.abs(a.x.at - now) - Math.abs(b.x.at - now))
    .map((h) => h.x);
}
function pbNote(q, n) {
  if (pbPage() === "time") return n ? "" : `No logged session matches “${q}”.`;
  if (pbFar.q === q && !pbFar.list) return "Looking through your calendars …";
  if (pbFar.bad) return `The calendar could not be read.${n ? " Shown: what is on screen." : ""}`;
  return n ? "" : `No event matches “${q}”, from three months back to a year ahead.`;
}
/* keep: the marked line stays, because only more hits came in */
function pbShow(keep) {
  const q = $("q").value.trim(),
    box = $("qHits");
  if (!q || pbPage() === "aufgaben") return pbClose();
  const all = pbFind(q),
    note = pbNote(q, all.length);
  pbHits = all.slice(0, PB_SHOWN);
  pbSel = keep ? Math.min(pbSel, Math.max(pbHits.length - 1, 0)) : 0;
  const row = (x, i) => {
    const more = sxRank(q, x.t) ? "" : sxSnippet(x.t, x.texts, q);
    return `<li role="option" id="qh${i}" class="cko" data-qhi="${i}" aria-selected="${i === pbSel}"><span class="cki">${x.dot ? `<span class="dot ${esc(x.dot)}"></span>` : wsIcon(WS_ICONS.clock)}</span><span class="ckt">${sxMarkHtml(q, x.t)}${more ? `<small>${more}</small>` : ""}</span><span class="ckk">${esc(x.meta)}</span></li>`;
  };
  $("qhL").innerHTML = pbHits.map(row).join("");
  $("qhN").textContent = note || (all.length > pbHits.length ? `${pbHits.length} of ${all.length}. Type more to narrow it down.` : "");
  $("qhN").hidden = !$("qhN").textContent;
  $("qhS").textContent = note || lfCount(all.length, "results");
  box.hidden = false;
  $("q").setAttribute("aria-expanded", "true");
  pbMark();
}
function pbMark() {
  for (const li of $("qhL").children) li.setAttribute("aria-selected", String(+li.dataset.qhi === pbSel));
  if (pbHits.length) $("q").setAttribute("aria-activedescendant", "qh" + pbSel);
  else $("q").removeAttribute("aria-activedescendant");
}
function pbClose() {
  $("qHits").hidden = true;
  $("q").setAttribute("aria-expanded", "false");
  $("q").removeAttribute("aria-activedescendant");
}
function pbRun(i) {
  const hit = pbHits[i];
  if (!hit) return;
  pbClose();
  $("q").blur();
  hit.run();
}
/* from the field itself, see tasks-delete.js */
function pbType() {
  const q = $("q").value.trim();
  if (q.length > 1 && pbPage() === "plan") pbAsk(q);
  pbShow();
}
$("q").addEventListener("focus", () => {
  if ($("qHits").hidden) pbShow();
});
$("q").addEventListener("blur", pbClose);
$("q").addEventListener("keydown", (e) => {
  if (e.isComposing || $("qHits").hidden) return;
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (by && pbHits.length) {
    e.preventDefault();
    pbSel = (pbSel + by + pbHits.length) % pbHits.length;
    pbMark();
  } else if (e.key === "Enter") {
    e.preventDefault();
    pbRun(pbSel);
  } else if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    pbClose();
  }
});
/* the focus stays in the field */
$("qHits").addEventListener("mousedown", (e) => e.preventDefault());
$("qHits").addEventListener("click", (e) => {
  const li = e.target.closest("[data-qhi]");
  if (li) pbRun(+li.dataset.qhi);
});
