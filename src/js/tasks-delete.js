/* the step that removes a deleted part's line from its parent */
function unlinkSteps(it) {
  const par = partOf(it);
  if (!par) return [];
  const prev = bare(par);
  return [{ id: par.id, prev, next: { ...prev, subs: par.subs.filter((s) => s.child !== it.id) } }];
}
async function deleteTask(it) {
  const id = it.id,
    log = [],
    steps = [...unlinkSteps(it), { id, prev: bare(it), next: null }];
  if (!(await runSteps(steps, log))) {
    const left = await revertSteps(log);
    return toast(
      "Deleting failed. " + (left ? "Some changes could not be restored." : "Nothing was changed."),
      null,
      10000,
    );
  }
  const shared =
    it.plan && [...items.values()].some((o) => o.id !== id && !o.done && o.plan?.eventId === it.plan.eventId);
  let done;
  const finished = new Promise((r) => {
    done = r;
  });
  let rel = null;
  const undo = async () => {
    await finished;
    const np = rel ? await rel.restore().catch(() => null) : null;
    const left = await revertSteps(log, np ? new Map([[rel.plan.eventId, np]]) : undefined);
    if (left) toast("Undo failed for part of this." + (np ? " " + (await dropBlock(np, null)) : ""), null, 10000);
    else if (rel && !np) toast("Undo: " + blocksLost(1), null, 10000);
  };
  toast("Deleted: " + it.title, undo, 8000);
  if (it.plan && !it.done) rel = await releaseBlock(it);
  done();
  const kept = shared ? " · its block stays, another task uses it" : " · its calendar block stays in Google";
  toast(
    "Deleted: " +
      it.title +
      (rel ? " · its block " + planTxt(rel.plan) + " was removed from the calendar" : it.plan && !it.done ? kept : ""),
    undo,
    8000,
  );
}
$("fDel").addEventListener("click", () => {
  const it = items.get(editId);
  $("dlg").close();
  if (!it || !col) return;
  if (liveSubs(it).some((s) => s.child)) openDelete(it);
  else deleteTask(it);
});

/* ---------- Deleting a task that has parts ---------- */
let delId = null;
const subKey = (s, i) => s.child || "line:" + i;
const delRows = (it) =>
  (it.subs || [])
    .map((s, i) => ({ s, key: subKey(s, i), c: s.child ? items.get(s.child) : null }))
    .filter((r) => !r.s.child || r.c);
const nWord = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const blocksLost = (n) => "Restored, but " + nWord(n, "calendar block") + " could not be created again.";
function delStatus({ s, c }) {
  if (subDone(s)) return "done";
  if (!c?.plan?.start) return "";
  const d = parseDT(c.plan.start);
  return WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ". " + hm(d);
}
function openDelete(it) {
  delId = it.id;
  const f = $("delForm"),
    rows = delRows(it);
  f.reset();
  $("delH").textContent = 'Delete "' + it.title + '" and its ' + nWord(rows.length, "part") + "?";
  $("delList").innerHTML = rows
    .map((r) => {
      const st = delStatus(r);
      return `<li><label class="delr"><input type="checkbox" value="${esc(r.key)}"><span>${esc(r.s.t)}${
        st ? ` <small>· ${esc(st)}</small>` : ""
      }</span></label></li>`;
    })
    .join("");
  f.elements.gname.value = it.title;
  dlgErr("delDlg", "");
  delSync();
  $("delDlg").showModal();
  f.querySelector('input[name="mode"]:checked').focus();
}
/* what the dialog says: {keep: keys of the ticked parts, group: keep them under the parent, name} */
function delChoice() {
  const f = $("delForm"),
    keeping = f.elements.mode.value === "keep";
  const keep = new Set(keeping ? [...$("delList").querySelectorAll("input:checked")].map((x) => x.value) : []);
  return { keeping, keep, group: keeping && f.elements.as.value === "group", name: f.elements.gname.value.trim() };
}
function delSync() {
  const it = items.get(delId);
  if (!it) return;
  const ch = delChoice(),
    parts = delRows(it).filter((r) => !ch.keep.has(r.key)).length,
    tasks = ch.group ? 0 : 1;
  $("delKeep").hidden = !ch.keeping;
  $("delForm").elements.gname.disabled = !ch.group;
  const what = [tasks ? "1 task" : "", parts ? nWord(parts, "part") : ""].filter(Boolean).join(" and ");
  $("delYes").textContent = what ? "Delete " + what : "Nothing to delete";
  $("delYes").disabled = !what;
}
/* a ticked part that becomes a task of its own: the steps that do it */
function freeSteps(it, r) {
  const own = (c) => ({ cat: c.cat || it.cat, due: c.due || it.due || "", time: c.due ? c.time || "" : it.time || "" });
  const title = it.title + " – " + r.s.t;
  if (r.c) {
    const prev = bare(r.c),
      next = { ...prev, ...own(prev), title: prev.title.includes(r.s.t) ? prev.title : title };
    delete next.parent;
    return [{ id: r.c.id, prev, next }];
  }
  const next = {
    title,
    ...own({}),
    cat: it.cat,
    effort: 0,
    flexible: !!it.flexible,
    note: "",
    done: !!r.s.d,
    repeat: "",
    subs: [],
    created: Date.now(),
  };
  if (next.done) next.doneAt = it.doneAt || Date.now();
  return [{ id: col.doc().id, prev: null, next }];
}
/* all writes for the choice, parts first and the parent last; gone holds the tasks that are deleted */
function delPlan(it, ch) {
  const rows = delRows(it),
    kept = rows.filter((r) => ch.keep.has(r.key)),
    out = rows.filter((r) => !ch.keep.has(r.key));
  const gone = new Set(out.filter((r) => r.c).map((r) => r.c.id)),
    prev = bare(it);
  const steps = ch.group ? [] : kept.flatMap((r) => freeSteps(it, r));
  let group = null;
  if (ch.group) {
    group = { ...prev, title: ch.name || it.title, subs: kept.map((r) => r.s) };
    steps.push({ id: it.id, prev, next: group });
  }
  for (const r of out) if (r.c) steps.push({ id: r.c.id, prev: bare(r.c), next: null });
  if (!ch.group) {
    steps.push(...unlinkSteps(it), { id: it.id, prev, next: null });
    gone.add(it.id);
  }
  return { steps, gone, group, kept: kept.length, parts: out.length };
}
/* remove the future blocks of the deleted tasks (and of a parent that stays as a group), each event once */
async function releaseAll(list, gone) {
  const out = [],
    seen = new Set();
  for (const x of list) {
    if (x.done || !x.plan?.eventId || seen.has(x.plan.eventId)) continue;
    seen.add(x.plan.eventId);
    const r = await releaseBlock(x, gone);
    if (r) out.push(r);
  }
  return out;
}
/* bring removed blocks back, then take the writes back; returns a text when something could not be restored */
async function undoDelete(log, rels) {
  const plans = new Map();
  let bad = 0;
  for (const r of rels) {
    const np = await r.restore().catch(() => null);
    if (np) plans.set(r.plan.eventId, np);
    else bad++;
  }
  const left = await revertSteps(log, plans);
  let unlinked = "";
  if (left) {
    const stuck = new Set(log.map((s) => s.prev?.plan?.eventId));
    for (const [old, np] of plans) if (stuck.has(old)) unlinked += " " + (await dropBlock(np, null));
  }
  return left ? "Some changes could not be restored." + unlinked : bad ? blocksLost(bad) : "";
}
function delMsg(it, p, rels, left) {
  const head = p.group
    ? "Deleted " + nWord(p.parts, "part") + " of " + p.group.title
    : "Deleted: " +
      it.title +
      (p.parts ? " and " + nWord(p.parts, "part") : "") +
      (p.kept ? " · " + nWord(p.kept, "part") + " kept as " + (p.kept === 1 ? "a task" : "tasks") : "");
  return (
    head +
    (rels.length ? " · " + nWord(rels.length, "calendar block") + " removed" : "") +
    (left ? " · " + nWord(left, "block") + " stay" + (left === 1 ? "s" : "") + " in Google" : "")
  );
}
async function deleteWithParts(it, ch) {
  const p = delPlan(it, ch),
    log = [];
  const releasing = [...p.gone]
    .map((id) => items.get(id))
    .concat(p.group ? [it] : [])
    .filter((x) => x?.plan?.eventId && !x.done);
  /* a live refresh must not report a block that is being removed here as "removed in Google" */
  const mute = releasing.map((x) => x.id + x.plan.eventId + "gone");
  mute.forEach((n) => recDone.add(n));
  let rels = [],
    ok = await runSteps(p.steps, log);
  if (ok) {
    rels = await releaseAll(releasing, p.gone);
    if (p.group && it.plan && rels.some((r) => r.plan.eventId === it.plan.eventId)) {
      const next = { ...p.group };
      delete next.plan;
      ok = await runSteps([{ id: it.id, prev: p.group, next }], log);
    }
  }
  const unmute = () => mute.forEach((n) => recDone.delete(n));
  if (!ok) {
    const bad = await undoDelete(log, rels);
    unmute();
    return toast("Deleting failed. " + (bad || "Nothing was changed."), null, 10000);
  }
  const events = new Set(releasing.filter((x) => parseDT(x.plan.start) > new Date()).map((x) => x.plan.eventId));
  toast(
    delMsg(it, p, rels, events.size - rels.length),
    async () => {
      const bad = await undoDelete(log, rels);
      unmute();
      if (bad) toast("Undo: " + bad, null, 10000);
    },
    10000,
  );
}
$("delForm").addEventListener("input", delSync);
$("delForm").addEventListener("change", delSync);
$("delForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const it = items.get(delId),
    ch = delChoice();
  $("delDlg").close();
  if (it && col) deleteWithParts(it, ch);
  else toast("This task no longer exists.");
});
$("delX").addEventListener("click", () => $("delDlg").close());
$("delNo").addEventListener("click", () => $("delDlg").close());
$("fCat").addEventListener("click", (e) => {
  const b = e.target.closest("[data-fcat]");
  if (b) setCat(b.dataset.fcat);
});
$("tUndo").addEventListener("click", () => {
  const f = undoFn;
  undoFn = null;
  $("toast").classList.remove("on");
  undoRun(f);
});
$("list").addEventListener("click", (e) => {
  if (e.target.closest("[data-clearf]")) {
    st.q = "";
    $("q").value = "";
    st.cat = "all";
    st.view = "all";
    st.f = { ...FDEF };
    save();
    render();
  }
});
$("cats").addEventListener("click", (e) => {
  const b = e.target.closest("[data-cat]");
  if (b) {
    st.cat = b.dataset.cat;
    save();
    render();
  }
});
$("views").addEventListener("click", (e) => {
  if (e.target.closest("[data-compact]")) {
    st.compact = !listCompact();
    save();
    render();
    return;
  }
  const b = e.target.closest("[data-view]");
  if (b) {
    st.view = b.dataset.view;
    save();
    render();
  }
});
$("q").addEventListener("input", (e) => {
  st.q = e.target.value;
  if (isPhone()) {
    if (st.q && tab === "kalender") setTab("plan");
    else render();
  } else if (st.q && tab !== "aufgaben") setTab("aufgaben");
  else render();
});
addEventListener("resize", () => {
  if (isPhone() && tab === "aufgaben") setTab("plan");
  else renderTabs();
});
