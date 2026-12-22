/* ---------- Tasks tab: planning desk (PC) ---------- */
let dkSel = null,
  dkSort = { k: "work", d: 1 },
  dkGroup = "due",
  dkWeek = null,
  dkPick = new Set(),
  dkTpl = null,
  dkTplOpen = null;
try {
  const x = JSON.parse(localStorage.getItem("todo-desk") || "{}");
  if (x.sort) dkSort = x.sort;
  if (x.group) dkGroup = x.group;
} catch (e) {}
const dkSave = () => {
  try {
    localStorage.setItem("todo-desk", JSON.stringify({ sort: dkSort, group: dkGroup }));
  } catch (e) {}
};
const pDur = (x) =>
  x?.plan?.start && x.plan.end ? Math.max(0, (parseDT(x.plan.end) - parseDT(x.plan.start)) / 6e4) : 0;
/* start of the next block of these tasks, from the calendar or the planner, as in a plan: "yyyy-mm-ddThh:mm" */
function tlNextPlaced(list) {
  const b = tlOpenBlocks(list.map((x) => x.id))[0];
  return b ? pKey(new Date(b.s)) : "";
}
function workOf(it) {
  const kids = kidDocs(it),
    now = new Date();
  if (kids.length) {
    const open = kids.filter((k) => !k.done);
    const eff = open.reduce((m, k) => m + (+k.effort || pDur(k)), 0);
    const pl = open.reduce((m, k) => m + pDur(k), 0) + pDur(it);
    const nx = tlNextPlaced([it, ...open]);
    const late = it.due ? [it, ...open].some((k) => k.plan?.end && k.plan.end.slice(0, 10) > it.due) : false;
    const ss = liveSubs(it),
      un = Math.max(
        0,
        eff - pl,
        [it, ...open].reduce((m, k) => m + tlUnplaced(k), 0),
      );
    return { eff, pl, un, parts: [ss.filter(subDone).length, ss.length], next: nx, late };
  }
  const subs = liveSubs(it);
  const eff = +it.effort || pDur(it),
    pl = pDur(it);
  return {
    eff,
    pl,
    un: Math.max(0, eff - pl, tlUnplaced(it)),
    parts: subs.length ? [subs.filter(subDone).length, subs.length] : null,
    next: tlNextPlaced([it]),
    late: !!(it.due && it.plan?.end && it.plan.end.slice(0, 10) > it.due),
  };
}
function dkLeft(it) {
  if (!it.due) return null;
  return days(it.due);
}
function dkWeeks(open) {
  const m0 = mondayOf(today()),
    W = [];
  for (let i = 0; i < 4; i++) {
    const a = addDays(m0, 7 * i),
      b = addDays(a, 7),
      ka = ymd(a),
      kb = ymd(b);
    let pl = 0,
      due = 0,
      un = 0;
    for (const it of open) {
      for (const x of [it, ...kidDocs(it)])
        if (!x.done && x.plan?.start && x.plan.start.slice(0, 10) >= ka && x.plan.start.slice(0, 10) < kb)
          pl += pDur(x);
      if (it.due && it.due >= ka && it.due < kb) {
        const w = workOf(it);
        due += w.eff;
        un += w.un;
      }
    }
    if (i === 0)
      for (const it of open)
        if (it.due && it.due < ka) {
          const w = workOf(it);
          un += w.un;
        }
    W.push({ a, b, ka, kb, pl, due, un });
  }
  return W;
}
function dkAttention(open) {
  const out = [];
  for (const it of open) {
    const w = workOf(it),
      l = dkLeft(it);
    if (l != null && l < 0) out.push([it, "Overdue since " + dshort(parse(it.due)), "red"]);
    else if (l != null && l <= 7 && w.un > 0)
      out.push([
        it,
        (w.pl ? effTxt(w.un) + " not scheduled yet" : "No block yet") +
          " · due " +
          (l === 0 ? "today" : l === 1 ? "tomorrow" : "in " + l + " days"),
        "warn",
      ]);
    if (w.late) out.push([it, "A block is after the deadline", "red"]);
    if (!w.eff && !liveSubs(it).length && it.due) out.push([it, "No duration set", "mute"]);
  }
  const rank = { red: 0, warn: 1, mute: 2 };
  return out.sort((x, y) => rank[x[2]] - rank[y[2]] || (x[0].due || "9").localeCompare(y[0].due || "9"));
}
function dkGroupOf(it, w) {
  if (dkGroup === "cat") return it.cat;
  if (dkGroup === "sched") return w.un > 0 || (!w.eff && !w.next) ? "Not scheduled yet" : "Scheduled";
  const l = dkLeft(it);
  if (l == null) return "No deadline";
  if (l < 0) return "Overdue";
  const m0 = mondayOf(today());
  if (it.due < ymd(addDays(m0, 7))) return "This week";
  if (it.due < ymd(addDays(m0, 14))) return "Next week";
  return "Later";
}
const DKG = {
  due: ["Overdue", "This week", "Next week", "Later", "No deadline"],
  cat: ["Uni", "Tutoring", "Privat"],
  sched: ["Not scheduled yet", "Scheduled"],
};
const DKC = [
  ["pick", ""],
  ["title", "Task"],
  ["due", "Deadline"],
  ["eff", "Estimate"],
  ["pl", "Planned"],
  ["un", "To plan"],
  ["parts", "Parts"],
  ["work", "Next block"],
];
function relDue(l) {
  return l == null
    ? ""
    : l < 0
      ? -l === 1
        ? "1 day late"
        : -l + " days late"
      : l === 0
        ? "today"
        : l === 1
          ? "tomorrow"
          : "in " + l + " days";
}
function dkVal(it, w, k) {
  switch (k) {
    case "title":
      return (it.title || "").toLowerCase();
    case "due":
      return it.due || "9999";
    case "left": {
      const l = dkLeft(it);
      return l == null ? 1e9 : l;
    }
    case "eff":
      return estOf(it) || -1;
    case "pl":
      return w.pl;
    case "un":
      return w.un;
    case "parts":
      return w.parts ? w.parts[0] / w.parts[1] : -1;
    default:
      return workKey(it);
  }
}
function renderDesk() {
  const L = $("list");
  L.classList.remove("compact", "cmp");
  L.classList.add("desk");
  const all = visible().filter((it) => !isPart(it) && !it.done);
  const open = [...items.values()].filter((it) => !it.done && !isPart(it) && (st.cat === "all" || it.cat === st.cat));
  const W = dkWeeks(open),
    mx = Math.max(60, ...W.map((w) => Math.max(w.pl, w.due)));
  const wk = W.map((w, i) => {
    const bad = w.un > 0 && i < 2,
      lab = i === 0 ? "This week" : i === 1 ? "Next week" : "Week " + isoWeek(w.a);
    return `<button type="button" class="dkw${bad ? " bad" : ""}${dkWeek === w.ka ? " on" : ""}" data-dkweek="${w.ka}" title="Show tasks due ${esc(dshort(w.a))}–${esc(dshort(addDays(w.b, -1)))}"><span class="dkwl"><b>${esc(lab)}</b><small>${esc(w.a.getDate() + "." + (w.a.getMonth() + 1) + ".–" + addDays(w.b, -1).getDate() + "." + (addDays(w.b, -1).getMonth() + 1) + ".")}</small></span>
   <span class="dkbars"><i class="pl" style="width:${((w.pl / mx) * 100).toFixed(1)}%"></i><i class="du" style="width:${((w.due / mx) * 100).toFixed(1)}%"></i></span>
   <span class="dkwn"><span>${esc(hTxt(w.pl))} planned</span><span>${esc(hTxt(w.due))} due</span>${w.un ? `<em>${esc(hTxt(w.un))} not scheduled</em>` : ""}</span></button>`;
  }).join("");
  const att = dkAttention(open),
    attH = att.length
      ? `<ul class="dkatt">${att
          .slice(0, 8)
          .map(
            ([it, why, c]) =>
              `<li class="${c}" data-dsel="${esc(it.id)}"><span class="dot d-${esc(it.cat)}"></span><b>${esc(it.title)}</b><span>${esc(why)}</span></li>`,
          )
          .join("")}${att.length > 8 ? `<li class="mute more">+${att.length - 8} more</li>` : ""}</ul>`
      : `<p class="dkok">Nothing needs attention. Every task due soon has its blocks.</p>`;
  let rows = all.map((it) => ({ it, w: workOf(it) }));
  if (dkWeek) {
    const kb = ymd(addDays(parse(dkWeek), 7));
    rows = rows.filter((r) => r.it.due && r.it.due >= dkWeek && r.it.due < kb);
  }
  rows.sort((x, y) => {
    const a = dkVal(x.it, x.w, dkSort.k),
      b = dkVal(y.it, y.w, dkSort.k);
    return (a < b ? -1 : a > b ? 1 : cmpWork(x.it, y.it)) * dkSort.d;
  });
  for (const id of [...dkPick]) if (!items.get(id) || items.get(id).done) dkPick.delete(id);
  if (!dkSel || !items.get(dkSel) || items.get(dkSel).done) dkSel = rows[0]?.it.id || null;
  const nb = (x) => {
    if (!x) return "";
    const d = parseDT(x);
    return WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ". " + hm(d);
  };
  const row = ({ it, w }) => {
    const l = dkLeft(it);
    return `<tr class="${dkSel === it.id ? "on" : ""}" data-dsel="${esc(it.id)}" tabindex="0">
  <td class="dkpk"><input type="checkbox" data-dkpick="${esc(it.id)}" aria-label="Select ${esc(it.title)}" ${dkPick.has(it.id) ? "checked" : ""}></td>
  <td class="dkt"><span class="dkti"><span class="dot d-${esc(it.cat)}"></span><span class="dktt">${esc(it.title)}</span>${progHtml(it)}</span></td>
  <td>${it.due ? esc(dshort(parse(it.due)) + (it.time ? " " + it.time : "")) + `<small class="dkrel ${l < 0 ? "red" : l <= 3 ? "warn" : ""}"> · ${esc(relDue(l))}</small>` : "<span class=mute>–</span>"}</td>
  <td class="num">${(() => {
    const e = estOf(it);
    return e ? esc(effTxt(e)) : `<span class="mute" title="No estimate yet">?</span>`;
  })()}</td><td class="num">${w.pl ? esc(effTxt(w.pl)) : "<span class=mute>–</span>"}</td>
  <td class="num ${w.un ? "warn" : ""}">${w.un ? esc(effTxt(w.un)) : w.pl ? `<span class="dkok" title="Planned time covers the estimate">✓ planned</span>` : "<span class=mute>–</span>"}</td>
  <td>${w.parts ? `<span class="dkp"><i><b style="width:${Math.round((w.parts[0] / w.parts[1]) * 100)}%"></b></i>${w.parts[0]}/${w.parts[1]}</span>` : ""}</td>
  <td class="${w.late ? "red" : ""}">${w.next ? esc(nb(w.next)) : w.un ? `<button type="button" class="pact" data-${kidDocs(it).length || liveSubs(it).length > 1 ? "sparts" : "plan"}="${esc(it.id)}">Schedule</button>` : ""}</td></tr>`;
  };
  const groups = DKG[dkGroup]
    .map((g) => {
      const gr = rows.filter((r) => dkGroupOf(r.it, r.w) === g);
      if (!gr.length) return "";
      const sum = gr.reduce((m, r) => m + r.w.un, 0);
      return `<tbody><tr class="dkg"><th colspan="8"><span>${esc(g)} <small>${gr.length}</small></span>${sum ? `<small>${esc(effTxt(sum))} not scheduled</small>` : ""}</th></tr>${gr.map(row).join("")}</tbody>`;
    })
    .join("");
  const head = `<thead><tr>${DKC.map(([k, l]) => (k === "pick" ? `<th class="dkpk"><input type="checkbox" data-dkall aria-label="Select all" ${rows.length && rows.every((r) => dkPick.has(r.it.id)) ? "checked" : ""}></th>` : `<th data-dksort="${k}" class="${["eff", "pl", "un"].includes(k) ? "num" : ""}${dkSort.k === k ? " on" : ""}" aria-sort="${dkSort.k === k ? (dkSort.d > 0 ? "ascending" : "descending") : "none"}">${l}${dkSort.k === k ? (dkSort.d > 0 ? " ↑" : " ↓") : ""}</th>`)).join("")}</tr></thead>`;
  const sel = dkSel && items.get(dkSel),
    det = sel ? dkDetail(sel) : `<p class="calnote">Pick a task to see its details.</p>`;
  const keepScroll = L.querySelector(".dktbl")?.scrollTop || 0,
    keepDet = L.querySelector(".dkdet")?.scrollTop || 0;
  L.innerHTML = `<div class="dktop"><section class="dkload"><h2><span>Workload</span><small><i class="pl"></i>planned <i class="du"></i>due</small></h2><div class="dkws">${wk}</div>${dkWeek ? `<button type="button" class="linkb" data-dkweek="">Show all weeks</button>` : ""}</section>
  <section class="dkattn"><h2><span>Needs attention</span><small>${att.length || ""}</small></h2>${attH}</section>${dkTplHtml()}</div>
  <div class="dkmain"><section class="dkl" data-fit><div class="dkbar"><span>Group by</span><div class="segc dkgrp">${[
    ["due", "Deadline"],
    ["cat", "Category"],
    ["sched", "Scheduling"],
  ]
    .map(
      ([k, l]) =>
        `<button type="button" class="chip" data-dkgroup="${k}" aria-pressed="${dkGroup === k}">${l}</button>`,
    )
    .join(
      "",
    )}</div><span class="dkcnt">${rows.length} open task${rows.length === 1 ? "" : "s"}</span></div>${dkBulkBar()}
  ${rows.length ? `<div class="dktbl"><table>${head}${groups}</table></div>` : `<p class="empty">No open tasks here.</p>`}</section>
  <aside class="dkdet" data-fit>${det}</aside></div>`;
  fitPanes(L);
  const t = L.querySelector(".dktbl");
  if (t) t.scrollTop = keepScroll;
  const dd = L.querySelector(".dkdet");
  if (dd) dd.scrollTop = keepDet;
}
/* what is chosen in the bulk bar and in an open template form, filled in again when they are drawn */
let dkBDueV = "",
  dkBCatV = "",
  dkTplVals = null;
function dkKeep(e) {
  const t = e.target,
    f = t.closest?.("[data-tplform]");
  if (t.id === "dkBDue") dkBDueV = t.value;
  else if (t.id === "dkBCat") dkBCatV = t.value;
  else if (f) dkTplVals = { i: +f.dataset.tplform, t: f.elements.t.value, d: f.elements.d.value };
}
$("list").addEventListener("input", dkKeep);
$("list").addEventListener("change", dkKeep);
function dkBulkBar() {
  const n = dkPick.size;
  if (!n) return "";
  return `<div class="dkbulk" role="toolbar" aria-label="Selected tasks"><b>${n} selected</b>
  <button type="button" class="ghost sm" data-dkb="sched">Schedule</button>
  <label>Deadline <input type="date" id="dkBDue" value="${esc(dkBDueV)}"></label><button type="button" class="ghost sm" data-dkb="due">Set</button>
  <label>Category <select id="dkBCat">${CATS.map((c) => `<option${c === dkBCatV ? " selected" : ""}>${c}</option>`).join("")}</select></label><button type="button" class="ghost sm" data-dkb="cat">Set</button>
  <button type="button" class="ghost sm" data-dkb="done">Mark done</button><button type="button" class="linkb" data-dkb="clear">Clear</button></div>`;
}
const bulkTxt = (ok, bad, good) => (bad ? ok + " updated · " + bad + " failed" : good);
async function dkBulkCat(list, c) {
  let ok = 0,
    bad = 0,
    moved = 0;
  const warn = [];
  for (const it of list) {
    if (it.cat === c) continue;
    let plan = it.plan || null;
    if (plan?.start && parseDT(plan.end) > new Date()) {
      try {
        plan = await placeBlock({ ...it, cat: c }, parseDT(plan.start), parseDT(plan.end), undefined, warn);
        moved++;
      } catch (e) {
        console.error(e);
        bad++;
        warn.push(e && e.code ? errText(e) : (e && e.message) || "A block could not be moved.");
        continue;
      }
    }
    if (await put(it.id, { ...bare(it), cat: c, ...(plan ? { plan } : {}) })) ok++;
    else {
      bad++;
      if (plan && plan !== it.plan) warn.push(await dropBlock(plan, it.plan));
    }
  }
  toast(
    bulkTxt(
      ok,
      bad,
      "Category set to " + c + (moved ? " · " + moved + " block" + (moved > 1 ? "s" : "") + " moved" : ""),
    ) + warnTxt([...new Set(warn)]),
    null,
    bad || warn.length ? 10000 : 6000,
  );
}
/* several tasks done, with one Undo that takes them back newest first */
async function dkBulkDone(list) {
  let ok = 0,
    bad = 0;
  const undos = [],
    warn = new Set();
  /* finishing a parent also closes its parts: never toggle one of those back open */
  for (const it of list) {
    if (items.get(it.id)?.done) {
      ok++;
      continue;
    }
    const r = await toggle(it.id, false, true);
    if (!r) {
      bad++;
      continue;
    }
    ok++;
    undos.push(r.undo);
    r.warn.forEach((w) => warn.add(w));
  }
  const undo = async () => {
    let left = 0;
    for (const u of undos.reverse()) if (!(await u())) left++;
    if (left) toast("Undo: " + left + " task" + (left === 1 ? "" : "s") + " could not be fully restored.", null, 10000);
  };
  dkPick.clear();
  toast(
    bulkTxt(ok, bad, ok + " task" + (ok === 1 ? "" : "s") + " done") + warnTxt([...warn]),
    undos.length ? undo : null,
    10000,
  );
  render();
}
async function dkBulk(act) {
  const list = [...dkPick].map((id) => items.get(id)).filter((it) => it && !it.done);
  if (!list.length) return;
  if (act === "clear") {
    dkPick.clear();
    renderDesk();
    return;
  }
  if (act === "done") return dkBulkDone(list);
  if (act === "due") {
    const v = $("dkBDue").value;
    if (!v) {
      $("dkBDue").focus();
      return;
    }
    let ok = 0,
      bad = 0;
    for (const it of list) {
      if (await put(it.id, { ...bare(it), due: v })) ok++;
      else bad++;
    }
    toast(bulkTxt(ok, bad, "Deadline set to " + dshort(parse(v)) + " for " + ok + " task" + (ok === 1 ? "" : "s")));
    return;
  }
  if (act === "cat") return dkBulkCat(list, $("dkBCat").value);
  if (act === "sched") {
    const targets = [];
    for (const it of list) {
      const kids = kidDocs(it);
      if (kids.length) {
        for (const k of kids) if (!k.done && !k.plan) targets.push(k);
      } else if (!it.plan) targets.push(it);
    }
    if (!targets.length) {
      toast("All selected tasks already have blocks.");
      return;
    }
    toast("Finding free slots …");
    try {
      const far = targets.reduce(
        (m, t) => {
          const d = t.due || items.get(t.parent)?.due || "";
          const u = d ? addDays(parse(d), 1) : addDays(today(), 21);
          return u > m ? u : m;
        },
        addDays(today(), 1),
      );
      const busy = (await busyBetween(new Date(), addDays(far, 1))).map((x) => [x[0], x[1]]);
      const taken = [],
        warn = [];
      let n = 0,
        bad = 0,
        miss = [];
      targets.sort((a, b) =>
        (a.due || items.get(a.parent)?.due || "9").localeCompare(b.due || items.get(b.parent)?.due || "9"),
      );
      for (const t of targets) {
        const d = t.due || items.get(t.parent)?.due || "",
          until = d ? addDays(parse(d), 1) : addDays(today(), 21),
          min = Math.max(15, +t.effort || 60);
        const sl = findSlot(
          [...busy, ...taken].sort((x, y) => x[0] - y[0]),
          new Date(),
          until,
          min,
        );
        if (!sl) {
          miss.push(t.title);
          continue;
        }
        let plan;
        try {
          plan = await placeBlock(t, sl[0], sl[1], partOf(t) ? partOf(t).title + " – " + partName(t) : t.title, warn);
        } catch (e) {
          if (e?.code) throw e;
          bad++;
          warn.push((e && e.message) || "A block could not be booked.");
          continue;
        }
        const dd = { ...bare(t), plan };
        delete dd.planGone;
        delete dd.lastPlan;
        if (!(await put(t.id, dd))) {
          bad++;
          warn.push(await dropBlock(plan, t.plan));
          continue;
        }
        taken.push(sl);
        n++;
      }
      try {
        await mcp.invalidate(GC, "list_events");
      } catch (x) {}
      toast(
        n +
          " block" +
          (n === 1 ? "" : "s") +
          " booked" +
          (bad ? " · " + bad + " failed" : "") +
          (miss.length ? " · no free slot before the deadline for " + miss.join(", ") : "") +
          warnTxt([...new Set(warn)]),
        null,
        miss.length || bad ? 10000 : 6000,
      );
      dkPick.clear();
      render();
    } catch (e) {
      toast(e && e.code ? errText(e) : "Scheduling failed. Nothing more was booked.");
    }
  }
}
