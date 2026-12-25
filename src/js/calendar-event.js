/* edit an event */
let edit = null;
/* the text of a description. It can come with an invitation from outside, so it is read in a document of its own,
   where nothing is loaded or run */
const strip = (h) => {
  const html = String(h || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n");
  return (new DOMParser().parseFromString(html, "text/html").body.textContent || "").trim();
};
let det = null;
function openEvDetails(cat, id) {
  const ev = findEv(cat, id);
  if (!ev) return;
  det = { cat, id, ev };
  const IC = {
    clock:
      '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 6v4.2l2.8 1.8"/></svg>',
    pin: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 17.5s5.5-5.1 5.5-9.2A5.5 5.5 0 0 0 4.5 8.3c0 4.1 5.5 9.2 5.5 9.2z"/><circle cx="10" cy="8.3" r="2"/></svg>',
    note: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 5h12M4 9h12M4 13h8"/></svg>',
    check:
      '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="14" height="14" rx="4"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6"/></svg>',
  };
  const s = evStart(ev),
    en = evEnd(ev),
    allDay = !ev.start?.dateTime;
  $("dBar").className = "ddbar d-" + cat;
  $("dTitle").textContent = ev.summary || "(no title)";
  const when = allDay
    ? ymd(s) === ymd(new Date(+en - 1))
      ? dshort(s) + " · all day"
      : dshort(s) + " – " + dshort(new Date(+en - 1)) + " · all day"
    : dshort(s) + " · " + hm(s) + "–" + hm(en) + " (" + effTxt(Math.round((en - s) / 6e4)) + ")";
  const tasks = [...items.values()].filter((it) => it.plan?.eventId === ev.id);
  const note = strip(ev.description).replace(APPMARK, "").trim();
  $("dBody").innerHTML =
    `<div class="ddr"><span class="ddi">${IC.clock}</span><div>${esc(when)}</div></div><div class="ddr"><span class="dot d-${esc(cat)}"></span><div>${esc(cat)} calendar</div></div>${(() => {
      const m = movInfo(ev, cat);
      return `<div class="ddr"><span class="ddi">${m.movable ? "⇄" : "▣"}</span><div>${m.movable ? (m.kind === "task" ? "Movable task block" : "Movable tutoring block") + ": moves aside when something fixed needs this time" : "Fixed: task blocks move around it"}</div></div>`;
    })()}${ev.location ? `<div class="ddr"><span class="ddi">${IC.pin}</span><div>${esc(ev.location)}</div></div>` : ""}${note ? `<div class="ddr"><span class="ddi">${IC.note}</span><div class="ddn">${esc(note)}</div></div>` : ""}${
      tasks.length
        ? `<div class="ddtasks">${tasks
            .map(
              (it) =>
                `<div class="ddtk${it.done ? " done" : ""}"><div><b>${esc(it.title)}</b><small>${
                  isPart(it)
                    ? (() => {
                        const p = partOf(it);
                        return (
                          "Part of " +
                          esc(p.title) +
                          " · " +
                          p.subs.filter(subDone).length +
                          " of " +
                          p.subs.length +
                          " done · "
                        );
                      })()
                    : ""
                }${it.done ? "Done" : it.due ? "Due " + esc(dueTxt(it)) : "No deadline"}${tasks.length > 1 ? " · shares this block" : ""}</small></div><div class="ddtka">${it.done ? "" : `<button type="button" class="add ddfin" data-dfin="${esc(it.id)}">✓ ${isPart(it) ? "Finish part" : "Finish task"}</button>`}<button type="button" class="ghost" data-dedit="${esc(it.id)}">Task details</button></div></div>`,
            )
            .join("")}</div>`
        : ""
    }`;
  const link = typeof ev.htmlLink === "string" && ev.htmlLink.startsWith("https://") ? ev.htmlLink : "";
  $("dOpen").hidden = !link;
  if (link) $("dOpen").href = link;
  $("dDel").textContent = "Delete";
  delete $("dDel").dataset.sure;
  $("dDel").disabled = false;
  $("dTask").hidden = tasks.some((it) => !it.done) || !ev.id;
  $("dTask").disabled = false;
  dlgErr("ddlg", "");
  $("dBlk").hidden = allDay || !ev.id;
  $("dBlk").disabled = false;
  $("dBlk").textContent = isBlk(ev) ? "Show as normal event" : "Show as multi-day";
  $("ddlg").showModal();
}
$("dClose").addEventListener("click", () => $("ddlg").close());
$("ddlg").addEventListener("click", (e) => {
  if (e.target === $("ddlg")) $("ddlg").close();
  const fz = e.target.closest("[data-dfin]");
  if (fz) {
    $("ddlg").close();
    toggle(fz.dataset.dfin);
    return;
  }
  const ed = e.target.closest("[data-dedit]");
  if (ed) {
    $("ddlg").close();
    openForm(ed.dataset.dedit);
    return;
  }
  const t = e.target.closest("[data-dtask]");
  if (t) {
    $("ddlg").close();
    selId = t.dataset.dtask;
    if (tab !== "plan") setTab("plan");
    render();
    const r = document.querySelector(".selrow");
    r && r.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
});
const dlKey = (it) => (it.due ? it.due + "T" + (it.time || "23:59") : "");
const endKey = (d) => ymd(d) + "T" + hm(d);
$("dTask").addEventListener("click", async () => {
  if (!det || !col) return;
  const { cat, ev } = det,
    s0 = evStart(ev),
    e0 = evEnd(ev),
    allDay = !ev.start?.dateTime;
  const last = allDay ? new Date(+e0 - 1) : e0;
  const d = {
    title: ev.summary || "Event",
    cat: CATS.includes(cat) ? cat : "Privat",
    due: ymd(last),
    time: allDay ? "" : hm(e0),
    effort: allDay ? 0 : Math.round((e0 - s0) / 6e4),
    flexible: false,
    note: "",
    done: false,
    created: Date.now(),
    repeat: "",
    subs: [],
  };
  if (!allDay) d.plan = { eventId: ev.id, calId: calIds?.[cat] || "", start: endKey(s0), end: endKey(e0) };
  $("dTask").disabled = true;
  dlgErr("ddlg", "");
  const id = col.doc().id;
  if (!(await put(id, d))) {
    $("dTask").disabled = false;
    return dlgErr("ddlg", "Saving failed. The task was not added.");
  }
  $("ddlg").close();
  toast("Task added · due " + dshort(last) + (d.time ? " " + d.time : ""), async () => {
    try {
      await col.doc(id).delete();
    } catch {
      /* Note: silent today. When Undo fails, the added task stays in the list */
    }
  });
});
$("dBlk").addEventListener("click", async () => {
  if (!det) return;
  const { cat, ev } = det,
    on = !isBlk(ev),
    auto = !!ev.start?.dateTime && /\(Tag \d+\s*\/\s*\d+\)/i.test(ev.summary || "");
  let d = String(ev.description || "")
    .replace(/\n?ToDo: (no )?(blocker|multi-day)/gi, "")
    .trim();
  if (on !== auto) d = (d ? d + "\n" : "") + (on ? "ToDo: multi-day" : "ToDo: no multi-day");
  const old = ev.description;
  $("dBlk").disabled = true;
  ev.description = d;
  render();
  $("ddlg").close();
  try {
    await mcp.callTool(GC, "update_event", { eventId: ev.id, calendarId: calIds[cat], description: d });
    toast(on ? "Shown as multi-day" : "Shown as a normal event");
  } catch {
    ev.description = old;
    render();
    toast("That didn't work");
  }
});
let dlQ = [];
function askDeadlines(ev, oldEnd, newEnd) {
  const ok = endKey(oldEnd),
    nk = endKey(newEnd);
  if (ok === nk) return;
  for (const it of items.values()) {
    if (it.done || it.plan?.eventId !== ev.id || !it.due) continue;
    const same = it.time ? dlKey(it) === ok : it.due === ymd(oldEnd);
    if (!same) continue;
    if (it.time ? dlKey(it) === nk : it.due === ymd(newEnd)) continue;
    dlQ.push({ id: it.id, newEnd, dateOnly: !it.time });
  }
  dlNext();
}
function dlNext() {
  if ($("dldlg").open) return;
  const q = dlQ.shift();
  if (!q) return;
  const it = items.get(q.id);
  if (!it) return dlNext();
  const old = parse(it.due),
    late = q.dateOnly ? it.due < ymd(q.newEnd) : dlKey(it) < endKey(q.newEnd),
    nl = dshort(q.newEnd) + (q.dateOnly ? "" : " " + hm(q.newEnd));
  $("dlT").textContent = "Move the deadline too?";
  $("dlP").innerHTML =
    `<b>${esc(it.title)}</b> is now planned until <b>${esc(dshort(q.newEnd) + " " + hm(q.newEnd))}</b>. Its deadline was the end of the event.${late ? " Keeping it makes the task overdue." : ""}`;
  $("dlNew").textContent = "New deadline: " + nl;
  $("dlOld").textContent = "Keep " + dshort(old) + (it.time ? " " + it.time : "") + (late ? " (overdue)" : "");
  $("dldlg").dataset.id = q.id;
  $("dldlg").dataset.ne = +q.newEnd;
  $("dldlg").dataset.donly = q.dateOnly ? "1" : "";
  $("dldlg").showModal();
  $("dlNew").focus();
}
$("dlNew").addEventListener("click", () => {
  const it = items.get($("dldlg").dataset.id),
    ne = new Date(+$("dldlg").dataset.ne);
  $("dldlg").close();
  if (it) {
    const d = bare(it),
      don = !!$("dldlg").dataset.donly;
    d.due = ymd(ne);
    d.time = don ? "" : hm(ne);
    put(it.id, d).then((ok) => {
      if (ok) toast("Deadline moved to " + dshort(ne) + (don ? "" : " " + hm(ne)));
    });
  }
  setTimeout(dlNext, 150);
});
$("dlOld").addEventListener("click", () => {
  $("dldlg").close();
  setTimeout(dlNext, 150);
});
$("dldlg").addEventListener("cancel", () => setTimeout(dlNext, 150));
$("dEdit").addEventListener("click", () => {
  if (!det) return;
  $("ddlg").close();
  openEvEdit(det.cat, det.id);
});
$("dDel").addEventListener("click", async () => {
  if (!det) return;
  const b = $("dDel");
  if (!b.dataset.sure) {
    b.dataset.sure = "1";
    b.textContent = "Delete for good?";
    return;
  }
  b.disabled = true;
  b.textContent = "Deleting …";
  const { cat, ev } = det;
  let unsaved = 0;
  try {
    if (!calIds?.[cat] || !mcp) throw { code: "not_granted" };
    await mcp.callTool(GC, "delete_event", { eventId: ev.id, calendarId: calIds[cat], notificationLevel: "NONE" });
    evs[cat] = (evs[cat] || []).filter((x) => x !== ev);
    if (tevs[cat]) tevs[cat] = tevs[cat].filter((x) => x.id !== ev.id);
    const linked = [...items.values()]
      .filter((it) => it.plan?.eventId === ev.id)
      .map((it) => ({ id: it.id, plan: it.plan }));
    for (const l of linked) {
      const d = bare(items.get(l.id));
      delete d.plan;
      if (!(await put(l.id, d))) unsaved++;
    }
    $("ddlg").close();
    render();
    toast(
      "Deleted: " +
        (ev.summary || "Event") +
        (linked.length
          ? " · " + linked.length + (linked.length > 1 ? " tasks keep their deadlines" : " task keeps its deadline")
          : "") +
        (unsaved ? " · " + unsaved + " could not be updated" : ""),
      async () => {
        try {
          const allDay = !ev.start?.dateTime,
            inp = { summary: ev.summary || "Event", calendarId: calIds[cat] };
          if (allDay) {
            inp.allDay = true;
            inp.startTime = ev.start.date + "T00:00:00";
            inp.endTime = (ev.end?.date || ymd(addDays(parse(ev.start.date), 1))) + "T00:00:00";
          } else {
            inp.startTime = iso(evStart(ev));
            inp.endTime = iso(evEnd(ev));
          }
          if (ev.location) inp.location = ev.location;
          if (ev.description) inp.description = ev.description;
          const r = await createEvent(inp),
            nid = evIdOf(r);
          let lost = 0;
          for (const l of linked) {
            const it = items.get(l.id);
            if (it && nid) {
              const d = bare(it);
              d.plan = { ...l.plan, eventId: nid };
              if (!(await put(l.id, d))) lost++;
            }
          }
          await refreshCalendar();
          toast("Restored: " + (ev.summary || "Event") + (lost ? " · it could not be linked to its task again" : ""));
        } catch (x) {
          toast(x && x.code ? errText(x) : "Restoring failed. Please re-create it in Google Calendar.");
        }
      },
      10000,
    );
    await refreshCalendar();
  } catch (err) {
    b.disabled = false;
    b.textContent = "Delete";
    delete b.dataset.sure;
    toast(err && err.code ? errText(err) : "Deleting failed. Nothing was changed.");
  }
});
/* the event form's time row. Times are only sent when they were touched */
let evTimes = null,
  evTouched = false;
function evFields(ev, allDay) {
  const s = evStart(ev),
    en = evEnd(ev),
    min = (d) => d.getHours() * 60 + d.getMinutes();
  const task = [...items.values()].find((x) => x.plan?.eventId === ev.id && !x.done);
  evTouched = false;
  evTimes = timeFields($("eTimes"), {
    ids: { date: "eDate", s: "eStart", d: "eDur", e: "eEnd" },
    guess: false,
    estimate: () => +task?.effort || 0,
    deadline: () => (task?.due && !allDay ? { date: task.due, time: task.time } : null),
    busy: allDay ? null : tfBusy(() => [ev.id]),
    onChange: () => {
      evTouched = true;
    },
  });
  evTimes.set(allDay ? { date: ymd(s) } : { date: ymd(s), s: min(s), e: min(en) });
  evTimes.disable(allDay);
}
function openEvEdit(cat, id) {
  const ev = findEv(cat, id);
  if (!ev) return;
  const allDay = !ev.start?.dateTime;
  edit = { cat, ev, allDay, note0: strip(ev.description) };
  $("eSub").textContent = cat + (allDay ? " · all day" : "") + " · changes go straight to Google Calendar";
  $("eTitle").value = ev.summary || "";
  evFields(ev, allDay);
  $("eLoc").value = ev.location || "";
  $("eNote").value = edit.note0;
  const link = typeof ev.htmlLink === "string" && ev.htmlLink.startsWith("https://") ? ev.htmlLink : "";
  $("eOpen").hidden = !link;
  if (link) $("eOpen").href = link;
  $("eErr").hidden = true;
  $("eSave").disabled = false;
  $("eSave").textContent = "Save";
  $("edlg").showModal();
  setTimeout(() => $("eTitle").focus(), 30);
}
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest(".pedit");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    openEvEdit(b.dataset.editcat, b.dataset.editev);
  },
  true,
);
$("eCancel").addEventListener("click", () => $("edlg").close());
$("edlg").addEventListener("click", (e) => {
  if (e.target === $("edlg")) $("edlg").close();
});
const evErr = (m) => {
  $("eErr").textContent = m;
  $("eErr").hidden = false;
};
/* an all-day event moved to another day keeps its length */
function evDayArgs(args, ev, day) {
  const s0 = evStart(ev),
    e0 = evEnd(ev);
  if (day === ymd(s0)) return;
  const n = Math.round((e0 - s0) / 864e5) || 1;
  args.allDay = true;
  args.startTime = day + "T00:00:00";
  args.endTime = ymd(addDays(parse(day), n)) + "T00:00:00";
}
/* new times of a timed event; st/en stay null when they were not changed */
function evTimeArgs(args, ev, t) {
  const st = new Date(t.startMs),
    en = new Date(t.endMs);
  if (+st === +evStart(ev) && +en === +evEnd(ev)) return { st: null, en: null };
  args.startTime = iso(st);
  args.endTime = iso(en);
  return { st, en };
}
function evTextArgs(args, ev, form) {
  if (form.title !== (ev.summary || "")) args.summary = form.title;
  if (form.loc !== (ev.location || "")) args.location = form.loc;
  if (form.note !== edit.note0) args.description = form.note;
}
/* what the event form holds, as plain data */
function readEventForm() {
  return {
    title: $("eTitle").value.trim(),
    loc: $("eLoc").value.trim(),
    note: $("eNote").value.trim(),
    allDay: edit.allDay,
    touched: evTouched,
    times: evTimes.read(),
  };
}
/* what a checked form changes: { args, st, en } */
function evChanges(form) {
  const { cat, ev } = edit;
  const args = { eventId: ev.id, calendarId: calIds?.[cat] };
  evTextArgs(args, ev, form);
  if (form.allDay) evDayArgs(args, ev, form.times.date);
  else if (form.touched) return { args, ...evTimeArgs(args, ev, form.times) };
  return { args, st: null, en: null };
}
/* {ok} once Google has the change, else {ok: false, error} */
async function saveEvent(args) {
  try {
    await mcp.callTool(GC, "update_event", args);
    return { ok: true };
  } catch (x) {
    return { ok: false, error: x && x.code ? errText(x) : "Saving failed. Nothing was changed." };
  }
}
/* the "Save" button: waiting, or ready for a click */
const evWait = (on) => {
  $("eSave").disabled = on;
  $("eSave").textContent = on ? "Saving …" : "Save";
};
/* show the change at once; the calendar answers later */
function evApply(ev, args, st, en) {
  if (args.summary) ev.summary = args.summary;
  if ("location" in args) ev.location = args.location;
  if ("description" in args) ev.description = args.description;
  if (!st) return;
  const oldEnd = evEnd(ev);
  ev.start = { ...ev.start, dateTime: st.toISOString() };
  ev.end = { ...ev.end, dateTime: en.toISOString() };
  setTimeout(() => askDeadlines(ev, oldEnd, en), 300);
  linkTimes(ev.id, st, en);
}
$("ef").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!edit) return;
  const { ev } = edit,
    form = readEventForm(),
    [problem] = eventProblems(form);
  if (problem) return evErr(problem.message);
  const { args, st, en } = evChanges(form);
  if (Object.keys(args).length <= 2) {
    $("edlg").close();
    return;
  }
  if (!args.calendarId || !mcp) return evErr("Google Calendar is not connected here.");
  evWait(true);
  const r = await saveEvent(args);
  if (!r.ok) {
    evWait(false);
    return evErr(r.error);
  }
  evApply(ev, args, st, en);
  $("edlg").close();
  render();
  toast("Saved: " + form.title);
  if (st) afterPlace(st, en, form.title, [ev.id]);
  await refreshCalendar();
});
function planAt(e) {
  const b = e.target.closest("[data-pday]");
  if (!b) return null;
  const r = b.getBoundingClientRect(),
    f = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  const d = parse(b.dataset.pday);
  d.setHours(0, Math.floor((PH0 + f * (PH1 - PH0)) * 4) * 15, 0, 0);
  return { day: b.dataset.pday, at: d };
}
/* clicks on the Overview: blocks, parts and task rows select each other */
function planRetry() {
  calStarted = false;
  calIds = null;
  rangeKey = "";
  startCal();
}
/* a block of a task selects the task, and its row comes into view */
function planToggleBlock(e, block) {
  e.preventDefault();
  selId = selId === block.dataset.evtask ? null : block.dataset.evtask;
  render();
  const r = $("plan").querySelector(".selrow");
  r && r.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
/* Ctrl or Shift click: pick parts of one task, to place them together */
function planPickPart(part) {
  const pid = part.closest("li.item")?.dataset.id;
  if (!pid) return;
  for (const k of [...partPick.keys()]) if (k !== pid) partPick.delete(k);
  const set = partPick.get(pid) || new Set();
  set.has(part.dataset.pkey) ? set.delete(part.dataset.pkey) : set.add(part.dataset.pkey);
  set.size ? partPick.set(pid, set) : partPick.delete(pid);
  render();
  if (set.size === 2 && !pickHint) {
    pickHint = true;
    toast("Drag one of the picked parts onto the calendar to place them back to back.");
  }
}
/* show the week of a selected task when it is not on screen and not in the past */
function planShowWeek(tgt) {
  if (tgt && !inView(tgt) && tgt >= mondayOf(today())) {
    anchor = tgt;
    watchRange();
  }
}
function planSelect(id, target) {
  selId = selId === id ? null : id;
  const it = items.get(id);
  if (selId && it) planShowWeek(target(it));
  render();
  const ev = $("plan").querySelector(".pev.mine");
  ev && ev.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
}
const planRowDay = (it) => (it.plan?.start ? parseDT(it.plan.start) : it.due ? parse(it.due) : null);
const planPartDay = (it) => (it.plan?.start ? parseDT(it.plan.start) : null);
/* a click on a part or a task row beside the grid; false when the click is something else */
function planRowClick(e) {
  const button = e.target.closest("button");
  const pick = e.target.closest(".oside li.part[data-pkey]");
  if (pick && (e.ctrlKey || e.metaKey || e.shiftKey) && !button) {
    planPickPart(pick);
    return true;
  }
  const part = e.target.closest(".oside li.part[data-part]");
  if (part && !button) {
    if (!isPhone()) planSelect(part.dataset.part, planPartDay);
    return true;
  }
  if (e.target.closest("li.part")) return true;
  const row = e.target.closest(".oside li.item");
  if (!row || button) return false;
  if (isPhone()) openForm(row.dataset.id);
  else planSelect(row.dataset.id, planRowDay);
  return true;
}
$("plan").addEventListener("click", (e) => {
  if (e.target.closest("[data-retry]")) return planRetry();
  if (e.target.closest("[data-unsel]")) {
    selId = null;
    render();
    return;
  }
  const block = e.target.closest("a.pev[data-evtask]");
  if (block && !e.ctrlKey && !e.metaKey) return planToggleBlock(e, block);
  if (e.target.closest("a.pev") || planRowClick(e)) return;
  itemClick(e);
});
$("plan").addEventListener("dragstart", (e) => {
  const pp = e.target.closest("li.part[data-pkey]");
  if (pp) {
    const pid = pp.closest("li.item")?.dataset.id,
      set = partPick.get(pid),
      keys = set && set.has(pp.dataset.pkey) ? [...set] : [pp.dataset.pkey];
    e.dataTransfer.setData("text/plain", "parts:" + pid + "|" + keys.join(","));
    e.dataTransfer.effectAllowed = "move";
    e.stopPropagation();
    return;
  }
  const c = e.target.closest("[data-drag]");
  if (c) {
    e.dataTransfer.setData("text/plain", c.dataset.drag);
    e.dataTransfer.effectAllowed = "move";
  }
});
$("plan").addEventListener("dragover", (e) => {
  if (e.target.closest("[data-pday]")) e.preventDefault();
});
$("plan").addEventListener("drop", (e) => {
  const p = planAt(e);
  if (!p) return;
  e.preventDefault();
  const id = e.dataTransfer.getData("text/plain");
  if (dropParts(id, p.at)) return;
  if (items.has(id)) openPlan(id, p.day, p.at);
});
