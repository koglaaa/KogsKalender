let fKind = "task";
function setKind(k) {
  fKind = k;
  $("fBlock").checked = k !== "task";
  {
    const T = $("fKind").querySelector('[data-tk="task"]'),
      E = $("fKind").querySelector('[data-tk="event"]');
    T.checked = k !== "event";
    E.checked = k !== "task";
    $("fKindH").textContent =
      k === "both"
        ? editId
          ? "The task keeps a linked time block in Google Calendar."
          : "The event becomes the task's time block in Google Calendar."
        : k === "event"
          ? "Only an event in Google Calendar, no task."
          : "";
  }
  $("dlg")
    .querySelectorAll(".tonly")
    .forEach((el) => (el.hidden = k === "event"));
  $("fTitleL").textContent = k === "event" ? "Event" : "Task";
  $("fh").textContent = editId ? "Edit task" : k === "event" ? "New event" : "New task";
  $("fSave").textContent = k === "event" ? "Add to calendar" : "Save";
  syncBlock();
}
/* the block's time row; a new one is empty apart from the task's estimate as a suggested length */
let fbFields = null;
function fBlockFields() {
  return (fbFields = timeFields($("fBlockRow"), {
    ids: { date: "fbDate", s: "fbTime", d: "fbDur", e: "fbEnd" },
    estimate: () => (fKind === "event" ? 0 : +$("fEff").value || 0),
    deadline: () => (fKind !== "event" && $("fDue").value ? { date: $("fDue").value, time: $("fTime").value } : null),
    busy: tfBusy(() => [items.get(editId)?.plan?.eventId]),
  }));
}
for (const id of ["fDue", "fTime", "fEff"]) $(id).addEventListener("change", () => fbFields?.refresh());
$("dlg").addEventListener("click", (e) => {
  if (e.target.closest("[data-qd]")) fbFields?.refresh();
});
function syncBlock() {
  const on = $("fBlock").checked;
  $("fBlockRow").hidden = !on;
  if (on) fbFields?.refresh();
  const n = $("fBlockNote");
  if (!on && $("fBlock").dataset.had) {
    n.hidden = false;
    n.textContent = "The task will be unlinked. The block itself stays in Google Calendar.";
  } else if (on) {
    n.hidden = false;
    n.textContent =
      fKind === "event"
        ? "Goes into your " + fCat + " calendar in Google. No task is created."
        : "Goes into your " +
          fCat +
          " calendar in Google, linked to the task. Use Schedule on the task to see free slots instead.";
  } else n.hidden = true;
}
