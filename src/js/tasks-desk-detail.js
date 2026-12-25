function renderArchive() {
  const L = $("list");
  L.classList.remove("compact", "cmp");
  L.classList.add("desk");
  const q = st.q.trim(),
    all = [...items.values()].filter((it) => it.done && !isPart(it) && (st.cat === "all" || it.cat === st.cat)),
    done = tqSearch(all);
  const wkOf = (it) => {
    const d = new Date(it.doneAt || it.created || Date.now());
    return ymd(mondayOf(d));
  };
  const W = new Map();
  for (const it of done) {
    const k = wkOf(it);
    if (!W.has(k)) W.set(k, []);
    W.get(k).push(it);
  }
  const keys = [...W.keys()].sort().reverse();
  const workDone = (it) => {
    const kids = kidDocs(it);
    if (kids.length) return kids.reduce((m, k) => m + (+k.effort || pDur(k)), 0);
    return +it.effort || pDur(it) || pDur({ plan: it.lastPlan });
  };
  const title = (it) => {
    const snippet = tqSnippet(it, tqAs);
    return `${sxMarkHtml(tqAs, it.title)}${snippet ? `<small>${snippet}</small>` : ""}`;
  };
  const none = q
    ? `<div class="empty"><b>No finished tasks match “${esc(q)}”${st.cat !== "all" ? " in " + esc(st.cat) : ""}.</b><span class="dkz"><button type="button" class="ghost sm" data-dkclear="q">Clear search</button></span></div>`
    : `<p class="empty">Nothing finished yet${st.cat !== "all" ? " in " + esc(st.cat) : ""}.</p>`;
  L.innerHTML = `<div class="dkarch">${q && done.length ? `<p class="dkcnt" role="status">${done.length} of ${lfCount(all.length, "finished tasks")}${esc(tqNearText() && ". " + tqNearText())}</p>` : ""}${
    keys.length
      ? keys
          .map((k) => {
            const a = parse(k),
              list = W.get(k).sort((x, y) => (y.doneAt || 0) - (x.doneAt || 0)),
              tot = list.reduce((m, it) => m + workDone(it), 0),
              bc = {};
            for (const it of list) bc[it.cat] = (bc[it.cat] || 0) + workDone(it);
            return `<section class="dkaw"><h2><span>Week ${isoWeek(a)} <small>${esc(a.getDate() + "." + (a.getMonth() + 1) + ".–" + addDays(a, 6).getDate() + "." + (addDays(a, 6).getMonth() + 1) + ".")}</small></span><span class="dkas">${list.length} done${tot ? " · " + esc(hTxt(tot)) : ""}${CATS.filter(
              (c) => bc[c],
            )
              .map((c) => `<span><span class="dot d-${c}"></span>${c} ${esc(hTxt(bc[c]))}</span>`)
              .join("")}</span></h2>
   <table><tbody>${list.map((it) => `<tr><td class="dkt"><span class="dkti"><span class="dot d-${esc(it.cat)}"></span><span class="dktt">${title(it)}</span></span></td><td>${it.doneAt ? esc(dshort(new Date(it.doneAt))) : ""}</td><td class="num">${workDone(it) ? esc(effTxt(workDone(it))) : ""}</td><td class="num"><button type="button" class="linkb" data-reopen="${esc(it.id)}">Reopen</button></td></tr>`).join("")}</tbody></table></section>`;
          })
          .join("")
      : none
  }</div>`;
}
/* ---- Tasks tab: the clicks on the desk, one function per control; each gets the control ---- */
function dkTogglePick(box) {
  box.checked ? dkPick.add(box.dataset.dkpick) : dkPick.delete(box.dataset.dkpick);
  const bar = $("list").querySelector(".dkbulk");
  const nb = dkBulkBar();
  if (bar) {
    if (nb) bar.outerHTML = nb;
    else bar.remove();
  } else if (nb) $("list").querySelector(".dkbar").insertAdjacentHTML("afterend", nb);
}
function dkPickAll(box) {
  const ids = [...$("list").querySelectorAll("[data-dkpick]")].map((x) => x.dataset.dkpick);
  if (box.checked) ids.forEach((i) => dkPick.add(i));
  else ids.forEach((i) => dkPick.delete(i));
  renderDesk();
}
function dkToggleTemplate(button) {
  const i = +button.dataset.tpl;
  dkTplOpen = dkTplOpen === i ? null : i;
  dkTplVals = null;
  renderDesk();
  const f = $("list").querySelector("[data-tplform] input[name=t]");
  if (!f) return;
  f.focus();
  const k = tplList()[i]?.title.indexOf("#");
  if (k >= 0) f.setSelectionRange(k, k);
}
function dkDeleteTemplate(button) {
  const L = tplList().slice();
  L.splice(+button.dataset.tpldel, 1);
  dkTplOpen = null;
  dkTplVals = null;
  tplSave(L);
}
/* a new template from a task: its parts with their lengths, and "#" for the first number of the title */
function dkSaveAsTemplate(button) {
  const it = items.get(button.dataset.tplsave);
  if (!it) return;
  const subs = liveSubs(it).map((x) => {
    const c = x.child && items.get(x.child);
    return [x.t, c ? +c.effort || pDur(c) || 60 : Math.round((+it.effort || 60) / Math.max(1, liveSubs(it).length))];
  });
  const name = (it.title || "")
    .replace(/\s*\d+\s*/, " ")
    .replace(/\s+/g, " ")
    .trim();
  const L = tplList().slice();
  L.push({
    name,
    title: (it.title || "").replace(/\d+/, "#"),
    cat: it.cat,
    days: it.due && it.created ? Math.max(1, Math.round((parse(it.due) - new Date(it.created)) / 864e5)) : 7,
    subs,
    effort: +it.effort || 0,
  });
  tplSave(L).then((ok) => {
    if (ok) toast("Saved as template: " + name);
  });
}
/* the first control that holds the click wins */
const DESK_CLICKS = [
  ["[data-reopen]", (el) => toggle(el.dataset.reopen)],
  ["[data-dkpick]", dkTogglePick],
  ["[data-dkall]", dkPickAll],
  ["[data-dkshut]", dkToggleShut],
  ["[data-dknewproj]", dkNewProject],
  ["[data-dkclear]", (el) => dkClear(el.dataset.dkclear)],
  [
    "[data-dktpls]",
    () => {
      dkTplShow = !dkTplShow;
      renderDesk();
    },
  ],
  ["[data-dkb]", (el) => dkBulk(el.dataset.dkb)],
  ["[data-tpl]", dkToggleTemplate],
  ["[data-tpldel]", dkDeleteTemplate],
  ["[data-tplsave]", dkSaveAsTemplate],
];
document.addEventListener(
  "click",
  (e) => {
    if (tab !== "aufgaben" || !e.target.closest?.("#list.desk")) return;
    for (const [selector, act] of DESK_CLICKS) {
      const el = e.target.closest(selector);
      if (!el) continue;
      e.stopImmediatePropagation();
      act(el);
      return;
    }
  },
  true,
);
document.addEventListener(
  "submit",
  (e) => {
    const f = e.target.closest?.("[data-tplform]");
    if (!f) return;
    e.preventDefault();
    tplCreate(+f.dataset.tplform, f.elements.t.value, f.elements.d.value);
  },
  true,
);

function dkDetail(it, close = "") {
  const w = workOf(it),
    l = dkLeft(it),
    kids = kidDocs(it);
  const fact = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "");
  const hist = [
    it.created > 1e12 ? "Created " + dshort(new Date(it.created)) : "",
    kids
      .filter((k) => k.done && k.doneAt)
      .sort((a, b) => a.doneAt - b.doneAt)
      .map((k) => partName(k) + " done " + dshort(new Date(k.doneAt)))
      .join(" · "),
    it.lastPlan && !it.plan
      ? "Earlier block: " + dshort(parseDT(it.lastPlan.start)) + " " + hm(parseDT(it.lastPlan.start))
      : "",
  ].filter(Boolean);
  const est = estOf(it);
  return `<div class="dkdh"><span class="dot d-${esc(it.cat)}"></span><span>${esc(it.cat)}</span><button type="button" class="ghost sm" data-open="${esc(it.id)}">Edit task</button>${close}</div>
 <h3 aria-level="2">${esc(it.title)}</h3>
 <dl class="dkfacts">${fact("Deadline", it.due ? esc(dshort(parse(it.due)) + (it.time ? " " + it.time : "")) + (l != null ? ` <small class="${l < 0 ? "red" : l <= 3 ? "warn" : ""}">${esc(relDue(l))}</small>` : "") : "none")}${fact("Estimate", est ? esc(effTxt(est)) + (kids.length ? " left" : "") : `<span class="mute">not set</span>`)}${fact("Planned", w.pl ? esc(effTxt(w.pl)) + (est && w.pl !== est && !w.un ? ` <small class="mute">(blocks)</small>` : "") : `<span class="mute">nothing yet</span>`)}${w.un && !(w.un === est && !w.pl) ? fact("To plan", `<span class="warn">${esc(effTxt(w.un))}</span>`) : ""}</dl>
 <h4 aria-level="3">${kids.length || liveSubs(it).length ? "Parts and scheduled work" : "Scheduled work"}</h4>
 <ul class="dkcard">${rowHtml(it, true)}</ul>
 ${it.note ? `<h4 aria-level="3">Note</h4><p class="dknote">${esc(it.note)}</p>` : ""}
 ${hist.length ? `<h4 aria-level="3">History</h4><ul class="dkhist">${hist.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
 <button type="button" class="linkb dktpl" data-tplsave="${esc(it.id)}" title="Save as a template for recurring work">Save as template for recurring work</button>`;
}
document.addEventListener(
  "click",
  (e) => {
    if (tab !== "aufgaben" || !e.target.closest?.("#list.desk")) return;
    const g = e.target.closest("[data-dkgroup]");
    if (g) {
      dkGroup = g.dataset.dkgroup;
      dkSave();
      renderDesk();
      return;
    }
    const so = e.target.closest("[data-dksort]");
    if (so) {
      const k = so.dataset.dksort;
      dkSort = dkSort.k === k ? { k, d: -dkSort.d } : { k, d: 1 };
      dkSave();
      renderDesk();
      return;
    }
    const wb = e.target.closest("[data-dkweek]");
    if (wb) {
      dkWeek = wb.dataset.dkweek && dkWeek !== wb.dataset.dkweek ? wb.dataset.dkweek : null;
      renderDesk();
      return;
    }
    if (e.target.closest("button,a,input,select,[data-ck],.dkdet,summary")) return;
    const r = e.target.closest("[data-dsel]");
    if (r) {
      e.stopImmediatePropagation();
      const row = r.matches("tr") && !dkShut;
      dkSel = r.dataset.dsel;
      if (!row) return dkSelect(dkSel);
      const L = $("list");
      for (const x of L.querySelectorAll("tr[data-dsel]")) {
        x.classList.toggle("on", x === r);
        x.setAttribute("aria-selected", x === r);
      }
      const d = L.querySelector(".dkdet");
      d.innerHTML = dkInspectorHtml(dkSel);
      d.scrollTop = 0;
    }
  },
  true,
);
/* a line under "need attention" */
document.addEventListener("keydown", (e) => {
  if (!e.target.matches?.("#list.desk [data-dksel]") || !["Enter", " "].includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) e.target.click();
});
document.addEventListener("keydown", (e) => {
  if (tab !== "aufgaben" || !e.target.matches?.("#list.desk tr[data-dsel]")) return;
  if (e.key === "Enter") {
    e.preventDefault();
    e.target.click();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const rs = [...document.querySelectorAll("#list.desk tr[data-dsel]")],
      i = rs.indexOf(e.target),
      n = rs[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (n) {
      n.focus();
      n.click();
    }
  }
});
document.addEventListener("keydown", (e) => {
  if (tab !== "aufgaben" || isPhone()) return;
  if (e.key === "Escape" && !dkShut && e.target.closest?.("#list.desk") && !document.querySelector("dialog[open]") && !$("fMenu").open)
    dkToggleShut();
  if (e.target.matches?.(".dkgrip") && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    dkSetWidth(dkWidth + (e.key === "ArrowLeft" ? 20 : -20));
  }
});
$("list").addEventListener("pointerdown", (e) => {
  const grip = e.target.closest(".dkgrip");
  if (!grip) return;
  e.preventDefault();
  grip.setPointerCapture(e.pointerId);
  const right = grip.parentElement.getBoundingClientRect().right,
    move = (x) => dkSetWidth(right - x.clientX);
  grip.addEventListener("pointermove", move);
  grip.addEventListener("lostpointercapture", () => grip.removeEventListener("pointermove", move), { once: true });
});
$("list").addEventListener(
  "toggle",
  (e) => {
    if (e.target.matches("[data-dkatt]")) dkAttOpen = e.target.open;
    fitPanes($("list"));
  },
  true,
);
