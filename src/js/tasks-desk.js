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
} catch {
  /* no stored sorting (storage blocked or not readable): the default stays */
}
const dkSave = () => {
  try {
    localStorage.setItem("todo-desk", JSON.stringify({ sort: dkSort, group: dkGroup }));
  } catch {
    /* not remembered on this device: nothing else is lost */
  }
};
const pDur = (x) =>
  x?.plan?.start && x.plan.end ? Math.max(0, (parseDT(x.plan.end) - parseDT(x.plan.start)) / 6e4) : 0;
/* start of the next block of these tasks, from the calendar or the planner, as in a plan: "yyyy-mm-ddThh:mm" */
function tlNextPlaced(list) {
  const b = tlOpenBlocks(list.map((x) => x.id))[0];
  return b ? pKey(new Date(b.s)) : "";
}
function workOf(it) {
  const kids = kidDocs(it);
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
/* ----- the parts of the desk ----- */
const dkDayMonth = (d) => d.getDate() + "." + (d.getMonth() + 1) + ".";
/* workload of one of the next four weeks; mx: the bar of full length */
function dkWeekHtml(w, i, mx) {
  const bad = w.un > 0 && i < 2,
    lab = i === 0 ? "This week" : i === 1 ? "Next week" : "Week " + isoWeek(w.a);
  return `<button type="button" class="dkw${bad ? " bad" : ""}${dkWeek === w.ka ? " on" : ""}" data-dkweek="${w.ka}" title="Show tasks due ${esc(dshort(w.a))}–${esc(dshort(addDays(w.b, -1)))}"><span class="dkwl"><b>${esc(lab)}</b><small>${esc(dkDayMonth(w.a) + "–" + dkDayMonth(addDays(w.b, -1)))}</small></span>
   <span class="dkbars"><i class="pl" style="width:${((w.pl / mx) * 100).toFixed(1)}%"></i><i class="du" style="width:${((w.due / mx) * 100).toFixed(1)}%"></i></span>
   <span class="dkwn"><span>${esc(hTxt(w.pl))} planned</span><span>${esc(hTxt(w.due))} due</span>${w.un ? `<em>${esc(hTxt(w.un))} not scheduled</em>` : ""}</span></button>`;
}
function dkLoadHtml(open) {
  const W = dkWeeks(open),
    mx = Math.max(60, ...W.map((w) => Math.max(w.pl, w.due)));
  return `<section class="dkload"><h2><span>Workload</span><small><i class="pl"></i>planned <i class="du"></i>due</small></h2><div class="dkws">${W.map((w, i) => dkWeekHtml(w, i, mx)).join("")}</div>${dkWeek ? `<button type="button" class="linkb" data-dkweek="">Show all weeks</button>` : ""}</section>`;
}
const dkAttRow = ([it, why, c]) =>
  `<li class="${c}" data-dsel="${esc(it.id)}"><span class="dot d-${esc(it.cat)}"></span><b>${esc(it.title)}</b><span>${esc(why)}</span></li>`;
function dkAttnHtml(open) {
  const att = dkAttention(open);
  const more = att.length > 8 ? `<li class="mute more">+${att.length - 8} more</li>` : "";
  const body = att.length
    ? `<ul class="dkatt">${att.slice(0, 8).map(dkAttRow).join("")}${more}</ul>`
    : `<p class="dkok">Nothing needs attention. Every task due soon has its blocks.</p>`;
  return `<section class="dkattn"><h2><span>Needs attention</span><small>${att.length || ""}</small></h2>${body}</section>`;
}
/* the open tasks of the table, filtered to the chosen week and sorted */
function dkRows() {
  let rows = visible()
    .filter((it) => !isPart(it) && !it.done)
    .map((it) => ({ it, w: workOf(it) }));
  if (dkWeek) {
    const kb = ymd(addDays(parse(dkWeek), 7));
    rows = rows.filter((r) => r.it.due && r.it.due >= dkWeek && r.it.due < kb);
  }
  return rows.sort((x, y) => {
    const a = dkVal(x.it, x.w, dkSort.k),
      b = dkVal(y.it, y.w, dkSort.k);
    return (a < b ? -1 : a > b ? 1 : cmpWork(x.it, y.it)) * dkSort.d;
  });
}
/* forget picked tasks that are gone and select one */
function dkKeepSelection(rows) {
  for (const id of [...dkPick]) if (!items.get(id) || items.get(id).done) dkPick.delete(id);
  if (!dkSel || !items.get(dkSel) || items.get(dkSel).done) dkSel = rows[0]?.it.id || null;
}
const DK_DASH = "<span class=mute>–</span>";
function dkDueCell(it) {
  if (!it.due) return DK_DASH;
  const l = dkLeft(it);
  return (
    esc(dshort(parse(it.due)) + (it.time ? " " + it.time : "")) +
    `<small class="dkrel ${l < 0 ? "red" : l <= 3 ? "warn" : ""}"> · ${esc(relDue(l))}</small>`
  );
}
function dkEffortCell(it) {
  const e = estOf(it);
  return e ? esc(effTxt(e)) : `<span class="mute" title="No estimate yet">?</span>`;
}
function dkUnplannedCell(w) {
  if (w.un) return esc(effTxt(w.un));
  return w.pl ? `<span class="dkok" title="Planned time covers the estimate">✓ planned</span>` : DK_DASH;
}
const dkPartsCell = ({ parts }) =>
  parts
    ? `<span class="dkp"><i><b style="width:${Math.round((parts[0] / parts[1]) * 100)}%"></b></i>${parts[0]}/${parts[1]}</span>`
    : "";
function dkNextCell(it, w) {
  if (w.next) {
    const d = parseDT(w.next);
    return esc(WD[d.getDay()] + " " + dkDayMonth(d) + " " + hm(d));
  }
  if (!w.un) return "";
  const what = kidDocs(it).length || liveSubs(it).length > 1 ? "sparts" : "plan";
  return `<button type="button" class="pact" data-${what}="${esc(it.id)}">Schedule</button>`;
}
function dkRowHtml({ it, w }) {
  return `<tr class="${dkSel === it.id ? "on" : ""}" data-dsel="${esc(it.id)}" tabindex="0">
  <td class="dkpk"><input type="checkbox" data-dkpick="${esc(it.id)}" aria-label="Select ${esc(it.title)}" ${dkPick.has(it.id) ? "checked" : ""}></td>
  <td class="dkt"><span class="dkti"><span class="dot d-${esc(it.cat)}"></span><span class="dktt">${esc(it.title)}</span>${progHtml(it)}</span></td>
  <td>${dkDueCell(it)}</td>
  <td class="num">${dkEffortCell(it)}</td><td class="num">${w.pl ? esc(effTxt(w.pl)) : DK_DASH}</td>
  <td class="num ${w.un ? "warn" : ""}">${dkUnplannedCell(w)}</td>
  <td>${dkPartsCell(w)}</td>
  <td class="${w.late ? "red" : ""}">${dkNextCell(it, w)}</td></tr>`;
}
function dkGroupHtml(rows, g) {
  const list = rows.filter((r) => dkGroupOf(r.it, r.w) === g);
  if (!list.length) return "";
  const sum = list.reduce((m, r) => m + r.w.un, 0);
  return `<tbody><tr class="dkg"><th colspan="8"><span>${esc(g)} <small>${list.length}</small></span>${sum ? `<small>${esc(effTxt(sum))} not scheduled</small>` : ""}</th></tr>${list.map(dkRowHtml).join("")}</tbody>`;
}
function dkHeadCell([k, l], rows) {
  if (k === "pick")
    return `<th class="dkpk"><input type="checkbox" data-dkall aria-label="Select all" ${rows.length && rows.every((r) => dkPick.has(r.it.id)) ? "checked" : ""}></th>`;
  const on = dkSort.k === k,
    up = dkSort.d > 0;
  const cls = `${["eff", "pl", "un"].includes(k) ? "num" : ""}${on ? " on" : ""}`,
    order = on ? (up ? "ascending" : "descending") : "none";
  return `<th data-dksort="${k}" class="${cls}" aria-sort="${order}">${l}${on ? (up ? " ↑" : " ↓") : ""}</th>`;
}
const dkTableHtml = (rows) =>
  `<div class="dktbl"><table><thead><tr>${DKC.map((c) => dkHeadCell(c, rows)).join("")}</tr></thead>${DKG[dkGroup].map((g) => dkGroupHtml(rows, g)).join("")}</table></div>`;
const dkGroupChips = () =>
  [
    ["due", "Deadline"],
    ["cat", "Category"],
    ["sched", "Scheduling"],
  ]
    .map(
      ([k, l]) =>
        `<button type="button" class="chip" data-dkgroup="${k}" aria-pressed="${dkGroup === k}">${l}</button>`,
    )
    .join("");
function renderDesk() {
  const L = $("list");
  L.classList.remove("compact", "cmp");
  L.classList.add("desk");
  const open = [...items.values()].filter((it) => !it.done && !isPart(it) && inCat(it));
  const load = dkLoadHtml(open),
    attention = dkAttnHtml(open),
    rows = dkRows();
  dkKeepSelection(rows);
  const sel = dkSel && items.get(dkSel),
    det = sel ? dkDetail(sel) : `<p class="calnote">Pick a task to see its details.</p>`;
  const keepScroll = L.querySelector(".dktbl")?.scrollTop || 0,
    keepDet = L.querySelector(".dkdet")?.scrollTop || 0;
  L.innerHTML = `<div class="dktop">${load}
  ${attention}${dkTplHtml()}</div>
  <div class="dkmain"><section class="dkl" data-fit><div class="dkbar"><span>Group by</span><div class="segc dkgrp">${dkGroupChips()}</div><span class="dkcnt">${rows.length} open task${rows.length === 1 ? "" : "s"}</span></div>${dkBulkBar()}
  ${rows.length ? dkTableHtml(rows) : `<p class="empty">No open tasks here.</p>`}</section>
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
async function dkBulkDue(list) {
  const v = $("dkBDue").value;
  if (!v) return $("dkBDue").focus();
  let ok = 0,
    bad = 0;
  for (const it of list) {
    if (await put(it.id, { ...bare(it), due: v })) ok++;
    else bad++;
  }
  toast(bulkTxt(ok, bad, "Deadline set to " + dshort(parse(v)) + " for " + ok + " task" + (ok === 1 ? "" : "s")));
}
/* what gets a block: open parts without one, or the task itself */
function dkBlockTargets(list) {
  return list.flatMap((it) => {
    const kids = kidDocs(it);
    if (kids.length) return kids.filter((k) => !k.done && !k.plan);
    return it.plan ? [] : [it];
  });
}
/* a part without a deadline takes its parent's */
const dkDueOf = (t) => t.due || items.get(t.parent)?.due || "";
/* free slots are searched up to this day */
const dkUntil = (t) => (dkDueOf(t) ? addDays(parse(dkDueOf(t)), 1) : addDays(today(), 21));
/* book one task into a free slot and store it. false: it could not be booked, run.warn says why */
async function dkBookOne(t, slot, run) {
  let plan;
  try {
    const title = partOf(t) ? partOf(t).title + " – " + partName(t) : t.title;
    plan = await placeBlock(t, slot[0], slot[1], title, run.warn);
  } catch (e) {
    if (e?.code) throw e;
    run.warn.push((e && e.message) || "A block could not be booked.");
    return false;
  }
  const doc = { ...bare(t), plan };
  delete doc.planGone;
  delete doc.lastPlan;
  if (await put(t.id, doc)) return true;
  run.warn.push(await dropBlock(plan, t.plan));
  return false;
}
/* earliest deadline first, each in the first free slot before its deadline */
async function dkBookAll(targets) {
  const far = targets.reduce((m, t) => (dkUntil(t) > m ? dkUntil(t) : m), addDays(today(), 1));
  const busy = (await busyBetween(new Date(), addDays(far, 1))).map((x) => [x[0], x[1]]);
  const run = { taken: [], warn: [], n: 0, bad: 0, miss: [] };
  targets.sort((a, b) => (dkDueOf(a) || "9").localeCompare(dkDueOf(b) || "9"));
  for (const t of targets) {
    const sl = findSlot(
      [...busy, ...run.taken].sort((x, y) => x[0] - y[0]),
      new Date(),
      dkUntil(t),
      Math.max(15, +t.effort || 60),
    );
    if (!sl) run.miss.push(t.title);
    else if (await dkBookOne(t, sl, run)) {
      run.taken.push(sl);
      run.n++;
    } else run.bad++;
  }
  return run;
}
function dkBookedToast({ n, bad, miss, warn }) {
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
}
async function dkBulkSched(list) {
  const targets = dkBlockTargets(list);
  if (!targets.length) return toast("All selected tasks already have blocks.");
  toast("Finding free slots …");
  try {
    const run = await dkBookAll(targets);
    await refreshCalendar();
    dkBookedToast(run);
    dkPick.clear();
    render();
  } catch (e) {
    toast(e && e.code ? errText(e) : "Scheduling failed. Nothing more was booked.");
  }
}
function dkBulkClear() {
  dkPick.clear();
  renderDesk();
}
/* what the buttons of the bulk bar do with the selected open tasks */
const dkBulkActions = {
  clear: () => dkBulkClear(),
  done: (list) => dkBulkDone(list),
  due: (list) => dkBulkDue(list),
  cat: (list) => dkBulkCat(list, $("dkBCat").value),
  sched: (list) => dkBulkSched(list),
};
async function dkBulk(act) {
  const list = [...dkPick].map((id) => items.get(id)).filter((it) => it && !it.done);
  if (list.length) await dkBulkActions[act]?.(list);
}
