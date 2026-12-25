/* the effort menu, with one extra entry for a value it does not offer */
function fEffortOptions(effort) {
  const sel = $("fEff");
  sel.querySelectorAll("option[data-cu]").forEach((o) => o.remove());
  if (effort && ![...sel.options].some((o) => +o.value === effort)) {
    const o = document.createElement("option");
    o.value = String(effort);
    o.textContent = effTxt(effort);
    o.dataset.cu = "1";
    sel.insertBefore(o, sel.querySelector('option[value="__c"]'));
  }
  sel.value = String(effort);
  if (sel.selectedIndex < 0) sel.value = "0";
}
function fFill(it) {
  $("fh").textContent = it ? "Edit task" : "New task";
  $("fTitle").value = it?.title || "";
  $("fDue").value = it?.due || "";
  $("fTime").value = it?.time || "";
  fEffortOptions(+(it?.effort || 0));
  $("fRep").value = it?.repeat && REP[it.repeat] ? it.repeat : "";
  $("fFlex").checked = !!it?.flexible;
  $("fNote").value = it?.note || "";
  $("fSubs").value = liveSubs(it)
    .map((s) => s.t)
    .join("\n");
  setCat(it?.cat || (st.cat !== "all" ? st.cat : "Uni"));
}
const fShow = (id, on) => ($(id).style.display = on ? "" : "none");
/* which of the buttons below the form an existing, open or new task gets */
function fButtons(id, it) {
  const open = !!it && !it.done;
  fShow("fDel", it);
  fShow("fLog", it);
  fShow("fStart", open);
  if (it) {
    const n = tlSum(tlFor(id));
    $("fLog").textContent = "Log time" + (n ? " · " + tlFmt(n) : "");
  }
  fShow("fSplit", open && (it.subs || []).filter((s) => !s.d && !s.child).length >= 1 && !it.parent);
  fShow("fDup", it);
  fShow("fPlan", open);
}
/* the block fields and the Task / Event boxes */
function fBlockState(it) {
  const pl = it?.plan?.start && it.plan.end ? it.plan : null,
    pd = pl ? Math.max(15, Math.round((parseDT(pl.end) - parseDT(pl.start)) / 6e4)) : 0;
  $("fBlock").checked = !!pl;
  $("fBlock").dataset.had = pl ? "1" : "";
  fBlockFields().set(pl ? { date: pl.start.slice(0, 10), s: tfTime(pl.start.slice(11, 16)), d: pd } : {});
  const T = $("fKind").querySelector('[data-tk="task"]'),
    E = $("fKind").querySelector('[data-tk="event"]');
  T.disabled = !!it;
  T.closest(".tk").title = it ? "An existing task stays a task" : "";
  E.nextElementSibling.textContent = it ? "Time block" : "Event";
  setKind(pl ? "both" : "task");
}
function openForm(id) {
  editId = id || null;
  const it = id ? items.get(id) : null;
  fFill(it);
  fButtons(id, it);
  fBlockState(it);
  fStart = readTaskForm();
  teOpen(it);
  dlgErr("dlg", "");
  $("dlg").showModal();
  setTimeout(() => $("fTitle").focus(), 30);
}
const fErr = (msg) => {
  toast(msg);
  dlgErr("dlg", msg);
};
/* the fields as they were when the form was opened; what was not touched keeps what is stored now */
let fStart = null;
const F_FIELDS = ["title", "cat", "due", "time", "effort", "repeat", "flexible", "note"];
const fBlockSig = (form) => [form.wantBlock, form.block.startMs, form.block.endMs].join("|");
function fUntouched(form, old) {
  for (const k of F_FIELDS) if (form[k] === fStart[k]) form[k] = old[k] ?? form[k];
  form.sameSubs = form.subs === fStart.subs;
  if (fBlockSig(form) !== fBlockSig(fStart)) return;
  const plan = old.plan?.start && old.plan.end ? old.plan : null;
  form.wantBlock = !!plan;
  if (plan) form.block = { ...form.block, startMs: +parseDT(plan.start), endMs: +parseDT(plan.end) };
}
let fBusy = false;
const fLock = (on) => {
  fBusy = on;
  $("fSave").disabled = on;
};
/* what the form holds, as plain data */
function readTaskForm() {
  return {
    title: $("fTitle").value.trim(),
    eventOnly: fKind === "event" && !editId,
    cat: fCat,
    due: $("fDue").value || "",
    time: $("fTime").value || "",
    effort: +$("fEff").value || 0,
    repeat: $("fRep").value || "",
    flexible: $("fFlex").checked,
    note: $("fNote").value.trim(),
    subs: $("fSubs").value,
    wantBlock: $("fBlock").checked,
    block: fbFields.read(),
  };
}
/* "Event" only: {ok, eventId} once Google has the event, else {ok: false, error} */
async function saveNewEvent({ title, cat, note }, bs, be) {
  try {
    const ids = await getCalIds();
    const r = await createEvent({
      summary: title,
      calendarId: calFor(ids, cat),
      startTime: iso(bs),
      endTime: iso(be),
      ...(note ? { description: note } : {}),
    });
    return { ok: true, eventId: evIdOf(r) };
  } catch (err) {
    const why = err && err.code ? errText(err) : (err && err.message) || "please try again.";
    return { ok: false, error: "Adding the event failed: " + why };
  }
}
/* the form closes once Google has the event */
async function fSaveEvent(form) {
  const bs = new Date(form.block.startMs),
    be = new Date(form.block.endMs),
    { title, cat } = form;
  fLock(true);
  try {
    const r = await saveNewEvent(form, bs, be);
    if (!r.ok) return fErr(r.error);
    $("dlg").close();
    afterPlace(bs, be, title, [r.eventId]);
    await refreshCalendar();
    toast("Added to " + cat + " calendar: " + dshort(bs) + " " + hm(bs) + "–" + hm(be));
  } finally {
    fLock(false);
  }
}
/* the lines of the form as subs. Old subs are matched by exact text first, each once; the remaining lines take the
   remaining linked parts in order. A linked part without a line stays, and its name goes into warn. */
function formSubs(text, old, warn) {
  const lines = text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30),
    rest = liveSubs(old);
  const take = (i) => (i < 0 ? null : rest.splice(i, 1)[0]);
  const found = lines.map((t) => take(rest.findIndex((p) => p.t === t)));
  const subs = lines.map((t, i) => {
    const p = found[i] || take(rest.findIndex((p) => p.child));
    return p?.child ? { t, d: false, child: p.child } : { t, d: !!(found[i] && p.d) };
  });
  const lost = rest.filter((p) => p.child);
  if (lost.length)
    warn.push(
      lost.map((p) => '"' + p.t + '"').join(", ") +
        (lost.length > 1
          ? " were kept: they have their own tasks. Delete a task to remove its part."
          : " was kept: it has its own task. Delete that task to remove the part."),
    );
  return [...subs, ...lost];
}
/* the task document for what the form holds; old is the task being edited. A ticked block is added later. */
function taskDoc(form, old, warn) {
  const subs = form.sameSubs ? liveSubs(old) : formSubs(form.subs, old, warn);
  const doc = {
    ...(old ? bare(old) : {}),
    title: form.title,
    cat: form.cat,
    due: form.due,
    time: form.due ? form.time : "",
    effort: form.effort || (form.wantBlock ? form.block.dur : 0),
    repeat: form.repeat,
    flexible: form.flexible,
    note: form.note,
    subs,
    done: old ? !!old.done : false,
    created: old?.created || Date.now(),
  };
  if (!form.wantBlock && old?.plan) delete doc.plan;
  return doc;
}
/* {ok} once the task is in the database, else {ok: false, error} */
async function saveTask(id, data) {
  if (await put(id, data)) return { ok: true };
  return { ok: false, error: "Saving failed. Nothing was changed; please try again." };
}
/* create or move the block of a task that is already saved. ok with no plan: nothing had to change */
async function saveTaskBlock(id, data, old, bs, be, warn) {
  const had = !!old?.plan,
    title = data.title;
  if (had && old.plan.start === pKey(bs) && old.plan.end === pKey(be) && old.title === title && old.cat === data.cat)
    return { ok: true };
  try {
    const before = had ? old.plan : null;
    const plan = await placeBlock(
      { ...data, id, plan: before },
      bs,
      be,
      !had || old.title !== title ? title : "",
      warn,
    );
    const doc = { ...data, plan };
    delete doc.planGone;
    delete doc.lastPlan;
    if (!(await put(id, doc))) return { ok: false, error: await dropBlock(plan, before) };
    return { ok: true, plan };
  } catch (err) {
    const why = err && err.code ? errText(err) : (err && err.message) || "please try Schedule.";
    return { ok: false, error: "Task saved, but the calendar block failed: " + why };
  }
}
/* save the block and say how it went */
async function fSaveBlock(id, data, old, block, warn) {
  const bs = new Date(block.startMs),
    be = new Date(block.endMs);
  const r = await saveTaskBlock(id, data, old, bs, be, warn);
  if (!r.ok) return toast(r.error, null, 10000);
  if (!r.plan) return warn.length ? toast(warn.join(" "), null, 10000) : undefined;
  toast(
    (old?.plan ? "Block moved: " : "Blocked in calendar: ") + dshort(bs) + " " + hm(bs) + "–" + hm(be) + warnTxt(warn),
    null,
    warn.length ? 10000 : 6000,
  );
  afterPlace(bs, be, data.title, [r.plan.eventId]);
}
function fShowProblem({ field, message }) {
  if (field !== "title") return fErr(message);
  $("fTitle").focus();
  $("fTitle").setCustomValidity(message);
  $("fTitle").reportValidity();
}
async function fSubmit() {
  const form = readTaskForm(),
    [problem] = taskProblems(form);
  if (problem) return fShowProblem(problem);
  if (form.eventOnly) return fSaveEvent(form);
  const old = editId ? items.get(editId) : null;
  if (old) fUntouched(form, old);
  const warn = [],
    data = taskDoc(form, old, warn),
    id = editId || col?.doc().id;
  if (!id) return fErr("No connection to storage.");
  fLock(true);
  const r = await saveTask(id, data);
  fLock(false);
  if (!r.ok) return dlgErr("dlg", r.error);
  $("dlg").close();
  if (!old && !form.wantBlock && !data.done && data.subs.length >= 2)
    setTimeout(() => openParts(id, null, { ...data, id }), 250);
  if (form.wantBlock) await fSaveBlock(id, data, old, form.block, warn);
  else if (warn.length) toast(warn.join(" "), null, 10000);
}
$("f").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!fBusy) fSubmit();
});
$("fTitle").addEventListener("input", () => $("fTitle").setCustomValidity(""));
$("fCancel").addEventListener("click", () => $("dlg").close());
$("fPlan").addEventListener("click", () => {
  const id = editId;
  $("dlg").close();
  if (id) openPlan(id);
});
$("fQuick").addEventListener("click", (e) => {
  const b = e.target.closest("[data-qd]");
  if (!b) return;
  const v = b.dataset.qd;
  let d = null;
  if (v === "mon") {
    d = addDays(today(), (8 - today().getDay()) % 7 || 7);
  } else if (v !== "") d = addDays(today(), +v);
  $("fDue").value = d ? ymd(d) : "";
  if (!d) $("fTime").value = "";
});
$("fBlock").addEventListener("change", syncBlock);
$("fKind").addEventListener("change", (e) => {
  const t = $("fKind").querySelector('[data-tk="task"]').checked,
    v = $("fKind").querySelector('[data-tk="event"]').checked;
  if (!t && !v) {
    e.target.checked = true;
    toast("Tick Task, Event or both.");
    return;
  }
  setKind(t && v ? "both" : v ? "event" : "task");
});

$("fDup").addEventListener("click", async () => {
  const it = items.get(editId);
  $("dlg").close();
  if (!it || !col) return;
  const d = { ...cloneTask(it), title: it.title + " (copy)" };
  if (await put(col.doc().id, d)) toast("Duplicated: " + it.title);
});
$("fSplit").addEventListener("click", async () => {
  const it = items.get(editId);
  if (!it || !col) return;
  const subs = (it.subs || []).map((s) => ({ ...s })),
    open = subs.filter((s) => !s.d && !s.child);
  if (!open.length) return;
  $("dlg").close();
  const per = +it.effort ? Math.max(15, Math.round(+it.effort / open.length / 15) * 15) : 0,
    made = [];
  const giveUp = async () =>
    toast(
      (await delDocs(made))
        ? "Splitting failed. Some new parts could not be removed again."
        : "Splitting failed. Nothing was changed.",
      null,
      10000,
    );
  for (const s of open) {
    const id = col.doc().id;
    const d = {
      title: it.title + " – " + s.t,
      cat: it.cat,
      due: it.due || "",
      time: it.time || "",
      effort: per,
      flexible: !!it.flexible,
      note: "",
      done: false,
      created: Date.now() + made.length,
      repeat: "",
      subs: [],
      parent: it.id,
    };
    if (!made.length && it.plan) d.plan = { ...it.plan };
    if (!(await put(id, d))) return giveUp();
    s.child = id;
    made.push(id);
  }
  const pd = bare(it);
  pd.subs = subs;
  pd.effort = 0;
  delete pd.plan;
  if (!(await put(it.id, pd))) return giveUp();
  toast(
    "Split into " +
      made.length +
      " parts" +
      (it.plan ? " (the existing block now belongs to the first part)" : "") +
      ". Schedule each one on its own; they still count toward " +
      it.title +
      ".",
    async () => {
      if (await putBack(it.id, pd, bare(it))) await delDocs(made);
    },
    10000,
  );
});
