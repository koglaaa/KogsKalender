/* ---- Time tab: what every button does. A button names its action in data-tlgo, its arguments in data-k, -t, -v ---- */
/* log a block's planned time as worked, with Undo */
async function tlLogPlanned(data) {
  const bad = tlValidate(data, Date.now());
  if (bad) return toast(bad);
  const nid = col.doc().id;
  await col.doc("_tl_" + nid).set(data);
  toast(
    "Logged planned " + tlWhen(data),
    async () => {
      await col.doc("_tl_" + nid).delete();
    },
    8000,
  );
}
/* the entry "Log as planned" stores, for a block of the day and for one to review */
const tlPlannedEntry = (startMs, endMs, taskId, title, activity, blockKey) => ({
  startMs,
  endMs,
  taskId,
  title,
  course: "",
  activity,
  note: "",
  source: "plan",
  blockKey,
  created: Date.now(),
  edited: Date.now(),
});
function tlLogBlock(key) {
  const day = new Date(tlDayD || today());
  day.setHours(0, 0, 0, 0);
  const b = tlPlanItems(day).find((x) => x.key === key);
  if (!b) return;
  const activity = b.kind === "event" ? tlActFor(b.title) : TL_ACTS[0];
  const data = tlPlannedEntry(b.s, b.e, b.taskId || "", b.title, activity, b.key);
  if (b.kind === "event") {
    data.eventKey = b.key;
    data.cat = b.cat || "";
  }
  return tlLogPlanned(data);
}
function tlLogReview(key) {
  const c = tlRevCache.find((x) => x.key === key);
  if (!c) return;
  return tlLogPlanned(tlPlannedEntry(c.startMs, c.endMs, c.id, c.title, TL_ACTS[0], "t:" + c.key));
}
async function tlSkipReview(key) {
  await tlReviewSet(key, true);
  toast(
    "Marked not worked",
    async () => {
      await tlReviewSet(key, false);
    },
    6000,
  );
}
/* bring a deleted entry back from the archive */
async function tlRestoreEntry(id) {
  const r = tlArchAll().find((x) => x.id === id && x.removed);
  if (!r) return;
  const it = items.get(r.taskId);
  if (tlMap.has(r.id)) return toast("This entry still exists");
  const link = {
    ...(r.eventKey ? { eventKey: r.eventKey, cat: r.cat } : {}),
    ...(r.blockKey ? { blockKey: r.blockKey } : {}),
  };
  await col.doc("_tl_" + r.id).set({
    startMs: r.startMs,
    endMs: r.endMs,
    pauses: r.pauses || [],
    taskId: r.taskId,
    title: it?.title || r.task,
    course: r.part || "",
    activity: r.activity,
    note: r.note,
    source: r.source,
    ...link,
    created: r.created || Date.now(),
    edited: Date.now(),
  });
  toast("Entry restored");
}
async function tlDownloadCsv() {
  const data = tlArchCsv(tlSelRange(tlArchSel)),
    dl = await (window.claude?.use?.("downloads") ?? null);
  if (!dl) return toast("Export is not available in this view");
  const name = "work-log-" + tlArchSel.replace(":", "-") + (tlArchNeedle() ? "-filtered" : "") + ".csv";
  try {
    await dl.save({ filename: name, data });
    toast("CSV saved");
  } catch (x) {
    toast(x && x.code === "declined" ? "Export cancelled" : "Export is not available in this view");
  }
}
function tlPrintArch() {
  document.body.classList.add("printArch");
  try {
    window.print();
  } catch {
    toast("Printing is not available here");
  }
  setTimeout(() => document.body.classList.remove("printArch"), 500);
}
function tlOpenFolder() {
  return tlDisk.dk?.shell
    ?.openPath(tlDisk.root)
    .catch((x) => toast("Couldn't open the folder: " + (x.message || x)));
}
function tlToggleFull() {
  tlFull = !tlFull;
  try {
    localStorage.setItem("todo-tlfull", tlFull ? "1" : "0");
  } catch {
    /* no storage: the choice lasts until the reload */
  }
  renderTime();
}
function tlShowReport() {
  tlView = "archive";
  tlArchSel = "w:" + tlWeekKey(tlDayD ? +tlDayD : Date.now());
  tlArchSync().finally(renderTime);
}
function tlShowView(view) {
  tlView = view;
  if (tlView === "archive") tlArchSync().finally(renderTime);
  else renderTime();
}
async function tlSaveFromButton(btn) {
  btn.disabled = true;
  btn.textContent = "Saving …";
  await tlSaveLogs();
  renderTime();
}
/* open or close a folder of the archive */
function tlToggleFolder(v) {
  if (tlArchOpen.has(v)) tlArchOpen.delete(v);
  else tlArchOpen.add(v);
  renderTime();
}
function tlSelectFolder(v) {
  tlArchSel = v;
  tlArchOpen.add(v);
  renderTime();
}
/* each gets the button's data attributes, the button and the click */
const timeActions = {
  start: (d) => tlStart(d.t, d.k),
  since: () => tlPopOpen(),
  pause: () => tlPause(),
  resume: () => tlResume(),
  mvrest: (d) => tlMoveBlock(d.k),
  log: () => openLog(null, null, {}),
  logfor: (d) => openLog(d.t, null, {}),
  logplan: (d) => tlLogBlock(d.k),
  rlog: (d) => tlLogReview(d.k),
  rno: (d) => tlSkipReview(d.k),
  full: () => tlToggleFull(),
  report: () => tlShowReport(),
  view: (d) => tlShowView(d.v),
  save: (d, btn) => tlSaveFromButton(btn),
  atog: (d, btn, e) => {
    e.stopPropagation();
    tlToggleFolder(d.v);
  },
  asel: (d) => tlSelectFolder(d.v),
  arestore: (d) => tlRestoreEntry(d.k),
  acsv: () => tlDownloadCsv(),
  aprint: () => tlPrintArch(),
  disk: () => tlDiskAsk(),
  diskroot: () => tlDiskRootOpen(),
  diskopen: () => tlOpenFolder(),
};
async function tlRunAction(btn, e) {
  try {
    await timeActions[btn.dataset.tlgo]?.(btn.dataset, btn, e);
  } catch (x) {
    toast("Could not save: " + (x.message || x));
  }
}
/* a click on a bar or card of the timeline opens its details, a second one closes them */
function tlSelectBlock(key) {
  tlSel = tlSel === key ? null : key;
  renderTime();
}
function tlEditSession(id) {
  const en = id !== "_run" && tlMap.get(id);
  if (en) openLog(en.taskId, en.id);
}
/* the first of these attributes around the click decides */
const timeTargets = [
  ["[data-tlday]", (el) => tlGoDay(+el.dataset.tlday)],
  ["[data-tlgo]", tlRunAction],
  ["[data-tlsel]", (el) => tlSelectBlock(el.dataset.tlsel)],
  ["[data-tledit]", (el) => tlEditSession(el.dataset.tledit)],
];
$("time").addEventListener("click", (e) => {
  for (const [selector, run] of timeTargets) {
    const el = e.target.closest(selector);
    if (el) return run(el, e);
  }
});
