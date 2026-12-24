$("tlChipS").addEventListener("click", () => tlStop(false, items.has(tlTimer?.taskId) ? "later" : undefined));
$("tlChipF").addEventListener("click", () => tlStop(false, "end"));
$("svUndo").addEventListener("click", async () => {
  const f = tlSaveUndo;
  tlSaveUndo = null;
  $("savedlg").close();
  if (f) await f();
});
$("svBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-svedit]");
  if (!b) return;
  const en = tlMap.get(b.dataset.svedit);
  $("savedlg").close();
  if (en) openLog(en.taskId, en.id);
});
$("tlChipP").addEventListener("click", () => (tlTimer?.pausedAt ? tlResume() : tlPause()));
$("tlChipT").addEventListener("click", () => {
  if (!isPhone()) setTab("time");
});
/* just start: timer without a task, pick the task or event any time while it runs */
async function tlGoNow() {
  if (tlTimer) return;
  if (await tlStart("", "", true))
    toast("Timer started · pick the task in the timer bar whenever you like", null, 5000);
}
$("tlGo").addEventListener("click", tlGoNow);
$("tlChipA").addEventListener("pointerdown", () => {
  if (!tlPicking) $("tlChipA").innerHTML = tlPickHtml();
});
/* today's open block of a task, or "" */
function tlOpenBlockKey(taskId) {
  try {
    return (tlPlanItems(today()).find((x) => x.kind === "task" && x.taskId === taskId && !x.done) || {}).key || "";
  } catch {
    /* Note: silent today. The timer then is not linked to today's block of the task */
    return "";
  }
}
/* the fields of the running timer for the chosen task, event or "" (general work); null when it is gone */
function tlPicked(v) {
  const none = { taskId: "", eventKey: "", blockKey: "", cat: "", course: "", title: "" };
  if (v.startsWith("e:")) {
    const ev = tlEvFind(v) || tlEvKnown.get(v);
    return ev ? { ...none, ...tlTimerFor({ ...ev, key: v }, "", {}) } : null;
  }
  if (v && !items.has(v)) return null;
  return { ...none, ...tlTimerFor(null, v, items.get(v) || {}, v && tlOpenBlockKey(v)) };
}
/* the pencil: show the list in place of the name, already open; leaving it changes nothing */
function tlPickOpen() {
  const sa = $("tlChipA");
  tlPicking = true;
  sa.innerHTML = tlPickHtml();
  tlPaintChip();
  sa.focus();
  try {
    sa.showPicker();
  } catch {
    /* the list then opens with a click */
  }
}
function tlPickClose() {
  if (!tlPicking) return;
  tlPicking = false;
  $("tlChipA").innerHTML = "";
  if (tlTimer) tlPaintChip();
}
$("tlChipR").addEventListener("click", tlPickOpen);
$("tlChipA").addEventListener("blur", tlPickClose);
$("tlChipA").addEventListener("change", async () => {
  const v = $("tlChipA").value,
    t = tlTimer;
  if (!t || !col || v === (t.eventKey || t.taskId || "")) return tlPickClose();
  const upd = tlPicked(v);
  if (!upd) return tlPickClose();
  try {
    await col.doc("_timer").update(upd);
    if (tlTimer) tlTimer = { ...tlTimer, ...upd };
    tlPicking = false;
    $("tlChipA").innerHTML = "";
    tlPaintChip();
    toast("Now tracking: " + (upd.title || "General work") + " · the time so far is kept", null, 4000);
  } catch (x) {
    tlPickClose();
    toast("Could not change: " + (x.message || x));
  }
});
$("tlChipSince").addEventListener("click", () => ($("tlPop").hidden ? tlPopOpen() : tlPopClose()));
$("tlChipM").addEventListener("click", () => ($("tlMenu").hidden ? tlMenuOpen() : tlMenuClose()));
$("tpIn").addEventListener("input", tlPopCalc);
$("tpIn").addEventListener("change", () => {
  const v = tlParseHM($("tpIn").value);
  if (v) $("tpIn").value = pad(v[0]) + ":" + pad(v[1]);
});
$("tpIn").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    tlPopSave();
  }
});
$("tpSave").addEventListener("click", tlPopSave);
$("tpCancel").addEventListener("click", () => {
  tlPopClose();
  $("tlChipSince").focus();
});
$("tpQs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tq]");
  if (!b) return;
  $("tpIn").value = hmMs(+b.dataset.tq);
  tlPopCalc();
  $("tpIn").focus();
});
$("tlMenu").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-tm]");
  if (!b) return;
  tlMenuClose();
  const a = b.dataset.tm;
  if (a === "next") return tlFinishNext();
});
/* ---- the red bin: hold it until the ring is full ---- */
const TL_DISCARD_HOLD = 900;
let tlBinHold = 0;
async function tlDiscard() {
  if (!tlTimer || !col) return;
  const old = { ...tlTimer };
  try {
    await col.doc("_timer").delete();
    toast(
      "Timer discarded",
      async () => {
        if (tlTimer) return toast("Another timer is running. The discarded one was not restored.");
        await col.doc("_timer").set(old);
      },
      8000,
    );
  } catch (x) {
    toast("Could not discard: " + (x.message || x));
  }
}
function tlBinStart() {
  if (tlBinHold) return;
  $("tlChipD").classList.add("holding");
  tlBinHold = setTimeout(() => {
    tlBinEnd(false);
    tlDiscard();
  }, TL_DISCARD_HOLD);
}
/* hint: released too early, so say how it works */
function tlBinEnd(hint) {
  if (!tlBinHold) return;
  clearTimeout(tlBinHold);
  tlBinHold = 0;
  $("tlChipD").classList.remove("holding");
  if (hint) toast("Hold the bin until the ring is full to discard the timer.");
}
const tlBinKey = (e) => e.key === " " || e.key === "Enter";
$("tlChipD").addEventListener("pointerdown", (e) => {
  if (e.button === 0) tlBinStart();
});
$("tlChipD").addEventListener("pointerup", () => tlBinEnd(true));
for (const type of ["pointerleave", "pointercancel", "blur"])
  $("tlChipD").addEventListener(type, () => tlBinEnd(false));
$("tlChipD").addEventListener("contextmenu", (e) => e.preventDefault());
$("tlChipD").addEventListener("keydown", (e) => {
  if (!tlBinKey(e)) return;
  e.preventDefault();
  if (!e.repeat) tlBinStart();
});
$("tlChipD").addEventListener("keyup", (e) => {
  if (!tlBinKey(e)) return;
  e.preventDefault();
  tlBinEnd(true);
});
/* a click without a pointer comes from a screen reader, which cannot hold; Undo is offered */
$("tlChipD").addEventListener("click", (e) => {
  if (e.detail === 0) tlDiscard();
});
document.addEventListener("visibilitychange", () => tlBinEnd(false));
$("tlMenu").addEventListener("keydown", (e) => {
  const bs = [...$("tlMenu").querySelectorAll("button:not([hidden])")],
    i = bs.indexOf(document.activeElement);
  if (e.key === "ArrowDown") {
    e.preventDefault();
    bs[(i + 1) % bs.length].focus();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    bs[(i - 1 + bs.length) % bs.length].focus();
  }
});
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape") return;
    if (!$("tlPop").hidden) {
      e.stopPropagation();
      tlPopClose();
      $("tlChipSince").focus();
    } else if (!$("tlMenu").hidden) {
      e.stopPropagation();
      tlMenuClose();
      $("tlChipM").focus();
    }
  },
  true,
);
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#tlChip")) {
    tlPopClose();
    tlMenuClose();
  }
});
$("fStart").addEventListener("click", () => {
  const id = editId;
  $("dlg").close();
  tlStart(id);
});

/* ---- progress set by hand ---- */
let pgId = null;
function openProgress(anchor, id) {
  const it = items.get(id);
  if (!it) return;
  pgId = id;
  const p = tlProgOf(it),
    r = anchor.getBoundingClientRect(),
    pop = $("pgPop");
  $("pgIn").value = p && p.pct !== null ? p.pct : "";
  pgSay("Empty: count from the logged time", false);
  pop.hidden = false;
  pgPlace(pop, r);
  $("pgIn").focus();
  $("pgIn").select();
}
/* under the percentage, or above it near the lower edge. k: the page may be shown scaled */
function pgPlace(pop, r) {
  const own = pop.getBoundingClientRect(),
    k = own.width ? pop.offsetWidth / own.width : 1;
  const top = r.bottom + own.height + 8 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - own.height - 4);
  pop.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - own.width - 8)) * k + "px";
  pop.style.top = top * k + "px";
}
function pgSay(text, warn) {
  $("pgInfo").textContent = text;
  $("pgInfo").classList.toggle("warn", warn);
}
function pgClose() {
  pgId = null;
  $("pgPop").hidden = true;
}
async function pgSave() {
  const id = pgId,
    it = items.get(id),
    raw = $("pgIn").value.trim().replace(/\s*%$/, "");
  if (!it || !col) return;
  if (raw && !/^\d{1,2}$/.test(raw)) return pgSay("Type 0 to 99. Tick the task off for 100 %.", true);
  const old = it.progress || null,
    next = raw ? { pct: +raw, atMin: tlProgOf(it)?.min || 0 } : null;
  if (!old && !next) return pgClose();
  try {
    await col.doc(id).update({ progress: next });
  } catch (e) {
    console.error(e);
    return pgSay("Not saved. Please try again.", true);
  }
  pgClose();
  toast(next ? "Progress set to " + next.pct + "%" : "Progress counts from the logged time again", async () => {
    if (!(await patch(id, { progress: old }))) toast("Undo failed: the progress was not changed back.");
  });
}
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest?.("[data-prog]");
    if (!b) return;
    e.stopPropagation();
    e.preventDefault();
    openProgress(b, b.dataset.prog);
  },
  true,
);
document.addEventListener("pointerdown", (e) => {
  if (pgId && !e.target.closest("#pgPop,[data-prog]")) pgClose();
});
document.addEventListener(
  "keydown",
  (e) => {
    if (pgId && e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      pgClose();
    }
  },
  true,
);
$("pgSave").addEventListener("click", pgSave);
$("pgIn").addEventListener("keydown", (e) => {
  e.stopPropagation();
  if (e.key === "Enter") {
    e.preventDefault();
    pgSave();
  }
});
