// ---------- Dynamic calendar ----------
// Uni and Privat events are fixed. Task blocks (any event linked to an open task) and unlinked Tutoring work blocks can move,
// but only to a slot before the task's deadline (working hours from Settings → Hours, 15 min buffer, Arbeit ignored).
// When something new lands on a movable block, the app offers the next free slot after its old time (else the earliest one) before the deadline; flexible tasks and later deadlines move first.
const FIXEDRX = /aufsicht|klausur|exam|deadline|session|einheit|vorlesung|lecture|sprechstunde|meeting|\(tag \d/i;
const dlEnd = (it) => (it.due ? (it.time ? parseDT(it.due + "T" + it.time) : addDays(parse(it.due), 1)) : null);
function movInfo(ev, cat) {
  const tk = [...items.values()].filter((it) => !it.done && it.plan?.eventId && it.plan.eventId === ev.id);
  if (tk.length) {
    const dls = tk
      .map(dlEnd)
      .filter(Boolean)
      .sort((a, b) => a - b);
    return { movable: true, kind: "task", tasks: tk, deadline: dls[0] || null, flex: tk.every((t) => t.flexible) };
  }
  if (cat === "Tutoring" && !FIXEDRX.test(ev.summary || ""))
    return { movable: true, kind: "tutoring", tasks: [], deadline: null, flex: false };
  return { movable: false, kind: "fixed", tasks: [], deadline: null, flex: false };
}
const cxStore = new Map();
let cxN = 0,
  cxCur = null;
async function findClashes(a, b, skip = []) {
  const busy = await busyBetween(a, b, skip.filter(Boolean)),
    seen = new Set();
  return busy
    .filter(([s, e, ev]) => s < b && e > a && ev && !seen.has(ev.id) && seen.add(ev.id))
    .map(([s, e, ev, cat]) => {
      const c = { key: "cx" + ++cxN, s, e, ev, cat, ...movInfo(ev, cat) };
      cxStore.set(c.key, c);
      return c;
    });
}
async function suggestMoves(list, a, b) {
  const mov = list.filter((c) => c.movable);
  if (!mov.length) return;
  const far = mov.reduce((m, c) => Math.max(m, +(c.deadline || addDays(today(), 21))), +addDays(today(), 3));
  planMoves(mov, await busyBetween(new Date(), new Date(far + 864e5)), [[a, b]]);
}
/* a next free slot (c.slot) for each movable appointment c that is in the way of the times in `taken`;
   loaded: the busy times are complete only before this date */
function planMoves(mov, busy, taken, loaded) {
  const now = new Date(),
    used = [...taken];
  mov.sort((x, y) => y.flex - x.flex || (y.deadline ? +y.deadline : Infinity) - (x.deadline ? +x.deadline : Infinity));
  for (const c of mov) {
    const min = Math.max(15, Math.round((c.e - c.s) / 6e4)),
      end = c.deadline || addDays(today(), 21);
    const until = loaded && loaded < end ? loaded : end;
    const bz = busy
      .filter((x) => x[2]?.id !== c.ev.id)
      .concat(used)
      .sort((x, y) => x[0] - y[0]);
    c.slot =
      until > now ? findSlot(bz, new Date(Math.max(+now, +c.s)), until, min) || findSlot(bz, now, until, min) : null;
    const ds = c.tasks.filter((t) => t.due).map((t) => days(t.due));
    c.dleft = ds.length ? Math.min(...ds) : null;
    if (c.slot) used.push(c.slot);
  }
}
const slotTxt = (s) => {
  const n = Math.round((new Date(s[0]).setHours(0, 0, 0, 0) - today()) / 864e5);
  return (n === 0 ? "today" : n === 1 ? "tomorrow" : dshort(s[0])) + " " + hm(s[0]) + "–" + hm(s[1]);
};
/* move it, pick another time or keep both; nothing while it is moving or once it is done */
function cxActions(c) {
  if (c.done || c.busy) return "";
  return `<div class="cxa">${c.slot ? `<button type="button" class="add" data-cxgo="${c.key}">Move to ${esc(slotTxt(c.slot))}</button>` : `<span class="cxw">No free slot ${c.deadline ? "before the deadline" : "in the next 3 weeks"}</span>`}${c.tasks.length ? `<button type="button" class="ghost" data-cxpick="${c.key}">Other time</button>` : ""}<button type="button" class="ghost" data-cxkeep="${c.key}">Keep both</button></div>`;
}
function cxRow(c) {
  const tm = dshort(c.s) + " " + hm(c.s) + "–" + hm(c.e),
    dot = `<span class="dot d-${esc(c.cat)}"></span>`;
  if (!c.movable)
    return `<li class="cxr fixed"><div><b>${esc(c.ev.summary || "Event")}</b><small>${dot}${esc(c.cat)} · ${esc(tm)} <span class="lbl">fixed</span></small></div></li>`;
  const t0 = c.tasks.find((t) => t.due) || c.tasks[0],
    dtxt = t0?.due ? "due " + dueTxt(t0) : c.kind === "task" ? "no deadline" : "no linked task";
  const tight = c.dleft != null && c.dleft <= 3,
    warn = tight
      ? `<span class="cxw">${c.dleft < 0 ? "Already overdue" : c.dleft === 0 ? "Due today" : "Due in " + c.dleft + (c.dleft === 1 ? " day" : " days")}: little room to move it</span>`
      : "";
  const st = c.done ? `<span class="cxok">${esc(c.done)}</span>` : c.busy ? `<span class="cxm">Moving …</span>` : "";
  return `<li class="cxr${tight ? " tight" : ""}"><div><b>${esc(c.tasks.map((t) => t.title).join(" + ") || c.ev.summary || "Block")}</b><small>${dot}${esc(tm)} · ${esc(dtxt)}${c.flex ? " · flexible" : ""} <span class="lbl mv">${c.kind === "task" ? "task block" : "tutoring block"}</span></small>${warn}</div>${st}${cxActions(c)}</li>`;
}
function cxRender() {
  if (cxCur && $("cxdlg").open) {
    const n = cxCur.list.filter((c) => c.movable && !c.done).length;
    $("cxT").textContent = n ? "Make room?" : "Overlaps sorted";
    $("cxP").textContent =
      cxCur.label + " · " + dshort(cxCur.a) + " " + hm(cxCur.a) + "–" + hm(cxCur.b) + " overlaps with:";
    $("cxL").innerHTML = cxCur.list.map(cxRow).join("");
  }
  if (pending.some((p) => (p.clash || []).length)) renderPending();
}
/* after something was added or moved: offer to move the task blocks it now covers */
async function afterPlace(a, b, label, skip = []) {
  try {
    if (!mcp) return;
    const list = await findClashes(a, b, skip);
    if (!list.some((c) => c.movable)) return;
    await suggestMoves(list, a, b);
    let n = 0;
    while (document.querySelector("dialog[open]") && n++ < 120) await new Promise((r) => setTimeout(r, 500));
    if (document.querySelector("dialog[open]")) return;
    cxCur = { list, label: label || "New entry", a, b };
    $("cxdlg").showModal();
    cxRender();
  } catch {
    /* Note: silent today. The entry is saved, only the offer to move covered blocks is missing */
  }
}
async function cxMove(c) {
  if (!c.slot || c.busy) return;
  c.busy = true;
  cxRender();
  const [s, e] = c.slot,
    os = c.s,
    oe = c.e,
    cal = calIds?.[c.cat];
  try {
    if (!cal || !mcp) throw { code: "not_granted" };
    await mcp.callTool(GC, "update_event", { eventId: c.ev.id, calendarId: cal, startTime: iso(s), endTime: iso(e) });
    const linked = await linkTimes(c.ev.id, s, e);
    c.busy = false;
    c.done = "Moved to " + slotTxt(c.slot) + (linked ? "" : " · task not updated");
    await refreshCalendar();
    toast(
      "Moved “" +
        (c.tasks[0]?.title || c.ev.summary || "Block") +
        "” to " +
        slotTxt(c.slot) +
        (linked ? "" : " · the task could not be updated"),
      async () => {
        try {
          await mcp.callTool(GC, "update_event", {
            eventId: c.ev.id,
            calendarId: cal,
            startTime: iso(os),
            endTime: iso(oe),
          });
          const ok = await linkTimes(c.ev.id, os, oe);
          c.done = "Moved back" + (ok ? "" : " · task not updated");
          cxRender();
          await refreshCalendar();
        } catch {
          toast("Moving back failed.");
        }
      },
      8000,
    );
  } catch (err) {
    c.busy = false;
    c.done = "";
    toast(err && err.code ? errText(err) : "Moving failed. Nothing was changed.");
  }
  cxRender();
}
document.addEventListener("click", (e) => {
  const g = e.target.closest?.("[data-cxgo]");
  if (g) {
    const c = cxStore.get(g.dataset.cxgo);
    if (c) cxMove(c);
    return;
  }
  const k = e.target.closest?.("[data-cxkeep]");
  if (k) {
    const c = cxStore.get(k.dataset.cxkeep);
    if (c) {
      c.done = "Kept: both stay at this time";
      cxRender();
    }
    return;
  }
  const pk = e.target.closest?.("[data-cxpick]");
  if (pk) {
    const c = cxStore.get(pk.dataset.cxpick);
    if (c && c.tasks[0]) {
      if ($("cxdlg").open) $("cxdlg").close();
      openPlan(c.tasks[0].id);
    }
    return;
  }
});
$("cxClose").addEventListener("click", () => $("cxdlg").close());
$("cxDone").addEventListener("click", () => $("cxdlg").close());
$("cxdlg").addEventListener("click", (e) => {
  if (e.target === $("cxdlg")) $("cxdlg").close();
});
async function checkClash(p) {
  const a0 = p.kind === "event" ? (p.allDay ? null : p.start) : p.block?.start,
    b0 = p.kind === "event" ? p.end : p.block?.end;
  if (!a0 || !b0) {
    if (p.clash?.length) {
      p.clash = [];
      renderPending();
    }
    return;
  }
  const tag = a0 + "|" + b0;
  p.cxTag = tag;
  try {
    await getCalIds();
    const a = parseDT(a0),
      b = parseDT(b0),
      list = await findClashes(a, b);
    if (p.cxTag !== tag) return;
    await suggestMoves(list, a, b);
    if (p.cxTag !== tag) return;
    p.clash = list;
    renderPending();
  } catch {
    /* Note: silent today. The card only lacks its overlap hint */
  }
}
$("aiSlot").appendChild($("aiOut"));
