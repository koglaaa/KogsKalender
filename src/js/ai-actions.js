/* ---- "Add with AI": what changing and clicking things on the cards does ---- */
/* the card an element belongs to, unless it is saved already */
function aiCard(i) {
  const p = pending[+i];
  return p && !aiLocked(p) ? p : null;
}
function aiRecheck(p) {
  p.clash = [];
  renderPending();
  checkClash(p);
}
/* a part's name or length */
function aiPartChange(el) {
  const p = pending[+el.dataset.i],
    s = p?.subs?.[+el.dataset.k];
  if (!s || aiLocked(p)) return;
  const f = el.dataset.ps;
  if (f === "t") {
    if (el.value.trim()) s.t = el.value.trim().slice(0, 200);
    return;
  }
  if (f === "m") {
    s.min = +el.value || 60;
    p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0);
  }
  renderPending();
}
/* a task with parts: ticking Event gives each part a block, unticking takes the blocks away */
function aiPartBlocks(p, i, on) {
  p.partBlocks = on;
  if (on) return suggestParts(i, false);
  p.subs.forEach((x) => (x.start = ""));
  renderPending();
}
/* the Task / Event boxes: at least one stays ticked */
function aiKindChange(tk) {
  const box = tk.closest("[data-pki]"),
    p = aiCard(box.dataset.pki);
  if (!p) return;
  const task = box.querySelector('[data-pkt="task"]').checked,
    event = box.querySelector('[data-pkt="event"]').checked;
  if (!task && !event) {
    tk.checked = true;
    return;
  }
  if (p.kind === "todo" && (p.subs || []).length && task) return aiPartBlocks(p, +box.dataset.pki, event);
  setPvMode(p, task && event ? "both" : event ? "event" : "task");
  aiRecheck(p);
}
/* fields of a log or timer card */
const aiTimeEdits = {
  lRef: (p, v) => {
    p.ref = v;
    renderPending();
  },
  lAct: (p, v) => (p.activity = v),
  lNote: (p, v) => (p.note = v.trim()),
  since: (p, v) => (p.since = v.trim()),
};
/* fields that change without a redraw, or redraw in their own way */
const aiCardEdits = {
  title: (p, v) => {
    if (v.trim()) p.title = v.trim().slice(0, 200);
  },
  note: (p, v) => (p.note = v.trim()),
  loc: (p, v) => (p.location = v.trim()),
  repeat: (p, v) => (p.repeat = REP[v] ? v : ""),
  pp: (p, v, el) => (p.planParts = el.checked),
  subs: (p, v) => {
    p.subs = v
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 30)
      .map((t) => ({ t, d: false, min: 0, start: "" }));
    renderPending();
  },
  cat: (p, v) => {
    if (!CATS.includes(v)) return;
    p.cat = v;
    aiRecheck(p);
  },
};
/* fields after which the card is drawn again */
const aiDrawnEdits = {
  due: (p, v) => {
    p.due = okDate(v) ? v : "";
    if (!p.due) p.time = "";
  },
  time: (p, v) => (p.time = /^\d{2}:\d{2}$/.test(v) && p.due ? v : ""),
  effort: (p, v) => (p.effort = +v || 0),
  date: (p, v) => {
    if (!okDate(v)) return;
    p.date = v;
    if (p.lastDate < v) p.lastDate = v;
  },
  lastDate: (p, v) => {
    if (okDate(v)) p.lastDate = v < p.date ? p.date : v;
  },
};
function aiFieldChange(el) {
  const p = aiCard(el.dataset.i);
  if (!p) return;
  const v = el.value,
    k = el.dataset.e;
  if (p.kind === "log" || p.kind === "timer") {
    p.err = "";
    p.warn = false;
    p.warned = false;
    aiTimeEdits[k]?.(p, v);
    return;
  }
  if (aiCardEdits[k]) return aiCardEdits[k](p, v, el);
  aiDrawnEdits[k]?.(p, v);
  renderPending();
}
const aiChanges = [
  ["[data-ps]", aiPartChange],
  ["[data-pkt]", aiKindChange],
  ["[data-e]", aiFieldChange],
];
$("aiOut").addEventListener("change", (e) => {
  if (e.target.closest("[data-tf]")) return; /* the time rows report for themselves */
  for (const [selector, run] of aiChanges) {
    const el = e.target.closest(selector);
    if (el) return run(el);
  }
});
$("aiOut").addEventListener("input", (e) => {
  const f = e.target.closest("[data-rf]");
  if (f) {
    const p = pending[+f.dataset.rf];
    if (p) p.rf = f.value;
  }
});
/* title, note, place and part names are stored while typing, not only when the field is left */
const aiTyped = {
  title: (p, v) => {
    if (v.trim()) p.title = v.trim().slice(0, 200);
  },
  note: (p, v) => (p.note = v.trim()),
  lNote: (p, v) => (p.note = v.trim()),
  loc: (p, v) => (p.location = v.trim()),
  since: (p, v) => (p.since = v.trim()),
};
$("aiOut").addEventListener("input", (e) => {
  const f = e.target.closest("[data-e],[data-ps]");
  if (!f || f.closest("[data-tf]")) return;
  const p = aiCard(f.dataset.i);
  if (!p) return;
  if (f.dataset.ps !== "t") return void aiTyped[f.dataset.e]?.(p, f.value);
  const s = p.subs?.[+f.dataset.k];
  if (s && f.value.trim()) s.t = f.value.trim().slice(0, 200);
});
$("aiOut").addEventListener("keydown", (e) => {
  const f = e.target.closest("[data-rf]");
  if (f && e.key === "Enter") {
    e.preventDefault();
    refine(+f.dataset.rf);
  }
});
function aiAddPart(el) {
  const p = aiCard(el.dataset.padd);
  if (!p) return;
  p.subs = p.subs || [];
  p.subs.push({ t: "Part " + (p.subs.length + 1), d: false, min: 60, start: "" });
  p.block = null;
  delete p.blockGuess;
  p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0);
  renderPending();
  setTimeout(() => {
    const ins = document.querySelectorAll(`#aiOut [data-i="${el.dataset.padd}"][data-ps="t"]`);
    const l = ins[ins.length - 1];
    l && (l.focus(), l.select());
  }, 30);
}
function aiRemovePart(el) {
  const [i, k] = el.dataset.prm.split(":").map(Number),
    p = aiCard(i);
  if (!p) return;
  p.subs.splice(k, 1);
  p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0) || p.effort;
  renderPending();
}
function aiDiscard(el) {
  pending.splice(+el.dataset.rm, 1);
  renderPending();
}
function aiDiscardAll() {
  pending = [];
  renderPending();
  if ($("aidlg").open) $("aidlg").close();
}
/* buttons on a card, found by their data attribute; then the two below the cards, by id */
const aiCardButtons = [
  ["[data-padd]", aiAddPart],
  ["[data-prm]", aiRemovePart],
  ["[data-psug]", (el) => suggestParts(+el.dataset.psug, true)],
  ["[data-rfgo]", (el) => refine(+el.dataset.rfgo)],
  ["[data-rm]", aiDiscard],
];
const aiListButtons = { aiClear: () => aiDiscardAll(), aiSave: (btn) => aiSaveAll(btn) };
$("aiOut").addEventListener("click", (e) => {
  for (const [selector, run] of aiCardButtons) {
    const el = e.target.closest(selector);
    if (el) return void run(el);
  }
  aiListButtons[e.target.id]?.(e.target);
});
