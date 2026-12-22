/* ---- "Add with AI": the cards, one per entry, and what survives a redraw ---- */
function aiTimerLabel(action) {
  const stop = items.has(tlTimer?.taskId) ? "Continue later · task stays open" : "Stop timer";
  return { start: "Start timer", stop, pause: "Pause timer", resume: "Resume timer", finish: "Finish · task done" }[
    action
  ];
}
/* saved or being saved: a card with an error stays editable */
const aiLocked = (p) => p.state === "ok" || p.state === "busy";
const aiErrLine = (p) => `<div class="err">${esc(p.err)}</div>`;
/* what a task or event is called on a time card */
function aiWorkName(p, r) {
  if (!r) return p.title || "No task (general work)";
  if (r.startsWith("e:")) {
    const x = tlEvFind(r);
    return x ? x.title + " (event)" : "Calendar event";
  }
  const it = items.get(r),
    par = it?.parent ? items.get(it.parent) : null;
  return it ? (par ? par.title + " › " : "") + it.title : p.title;
}
function aiTimeState(p) {
  if (p.state === "ok") return `<div class="ok">${esc(p.okMsg || "Done")}</div>`;
  if (p.state === "err") return aiErrLine(p);
  if (p.state === "busy") return `<div class="k">Saving …</div>`;
  return p.err ? `<div class="${p.warn ? "w" : "err"}">${esc(p.err)}</div>` : "";
}
const aiTimeRemove = (p, i) =>
  aiLocked(p)
    ? ""
    : `<button class="x" type="button" data-rm="${i}" aria-label="Discard this entry">×</button>`;
/* what happens to the running timer */
function aiTimerNote(p) {
  if (aiLocked(p)) return "";
  const t = tlTimer;
  if (p.action === "start") return t ? "Stops the running timer (" + (t.title || "no task") + ") first." : "";
  if (!t) return "No timer is running.";
  return (t.title || "No task") + " · running since " + hm(new Date(t.startMs)) + (t.pausedAt ? " · paused" : "");
}
function aiTimerCardHtml(p, i) {
  const a = `data-i="${i}"`,
    start = p.action === "start",
    d = aiTimerNote(p);
  const body =
    !aiLocked(p) && start
      ? `<div class="ed"><label class="wide">Task or event<select ${a} data-e="lRef">${tlTaskOpts(p.ref)}</select></label><label>Since<input type="text" ${a} data-e="since" value="${esc(p.since)}" placeholder="now" inputmode="numeric" maxlength="5" autocomplete="off"></label></div>`
      : "";
  return `<div class="pv aiT"><div><div class="k">Timer</div><div class="t">${esc(aiTimerLabel(p.action))}${start ? ": " + esc(aiWorkName(p, p.ref)) : ""}</div>${d ? `<div class="d">${esc(d)}</div>` : ""}</div>${aiTimeRemove(p, i)}${body}${aiTimeState(p)}</div>`;
}
function aiLogCardHtml(p, i) {
  const a = `data-i="${i}"`;
  const body = aiLocked(p)
    ? ""
    : `<div class="ed"><label class="wide">Task or event<select ${a} data-e="lRef">${tlTaskOpts(p.ref, p.date ? parse(p.date) : null)}</select></label><label>Activity<select ${a} data-e="lAct"><option value="">automatic</option>${TL_ACTS.map((x) => `<option${x === p.activity ? " selected" : ""}>${x}</option>`).join("")}</select></label></div>
<div class="aiTf" data-tf="log" ${a}></div>
<div class="ed"><label class="wide">Note<input type="text" ${a} data-e="lNote" value="${esc(p.note || "")}"></label></div>`;
  return `<div class="pv aiT"><div><div class="k">Time log · worked time</div><div class="t">${esc(aiWorkName(p, p.ref))}</div><div class="d">${esc(aiLogWhen(p))}</div></div>${aiTimeRemove(p, i)}${body}${aiTimeState(p)}</div>`;
}
const pvTime = (p, i) => (p.kind === "timer" ? aiTimerCardHtml(p, i) : aiLogCardHtml(p, i));
/* the log card's times live in the row's state (p.tf) */
function aiLogCand(p) {
  const st = p.tf;
  if (!st?.date || st.v.s == null || !(st.v.d > 0)) return null;
  return tlBuild(st.date, tfHM(st.v.s), st.v.d);
}
const aiLogMismatch = (p) => !!p.tf && tfClash(p.tf);
function aiLogWhen(p) {
  const c = aiLogCand(p);
  return c
    ? dshort(new Date(c.startMs)) +
        " " +
        hm(new Date(c.startMs)) +
        "–" +
        hm(new Date(c.endMs)) +
        " · " +
        tlFmt(Math.round((c.endMs - c.startMs) / 6e4))
    : "Needs a start and a duration or end";
}
const aiEvWhen = (p) => fmtDT(p.start) + " – " + hm(parseDT(p.end)) + (p.location ? " · " + p.location : "");
const AI_TF = {
  log: { date: "lDate", s: "lS", d: "lD", e: "lE" },
  block: { date: "bDate", s: "bTime", d: "bDur", e: "bEnd" },
  event: { date: "evDate", s: "evTime", d: "evDur", e: "evEnd" },
};
const AI_LABEL = { block: { date: "Block date", s: "Block start", d: "Block length", e: "Block end" } };
/* what the card held when the row was last in step with it */
const aiTfSig = (p, kind) =>
  JSON.stringify(kind === "log" ? [p.date, p.ls] : kind === "block" ? p.block : [p.start, p.end]);
function aiTfValues(p, kind) {
  if (kind === "log") {
    const v = p.ls || {};
    return { date: p.date, s: tfTime(v.s), d: parseDur(v.d), e: tfTime(v.e, true) };
  }
  const a = parseDT(kind === "block" ? p.block.start : p.start),
    b = parseDT(kind === "block" ? p.block.end : p.end);
  return { date: ymd(a), s: a.getHours() * 60 + a.getMinutes(), d: Math.round((b - a) / 6e4) };
}
function aiTfOpts(p, kind, i, host) {
  const o = {
    labels: AI_LABEL[kind],
    attrs: (k) => `data-i="${i}" data-e="${AI_TF[kind][k]}"`,
    state: p.tf,
    onChange: (v) => aiTfChange(p, kind, v, host),
  };
  if (kind === "log") return { ...o, past: true, guess: !p.noGuess, estimate: () => +items.get(p.ref)?.effort || 0 };
  if (kind === "block")
    return {
      ...o,
      warnPast: true,
      miss: p.blockGuess ? ["date", "s"] : [],
      estimate: () => +p.effort || 0,
      deadline: () => (p.due ? { date: p.due, time: p.time } : null),
    };
  return { ...o, warnPast: true };
}
function aiTimes(host) {
  const i = +host.dataset.i,
    p = pending[i],
    kind = host.dataset.tf;
  if (!p) return;
  const fresh = !p.tf || p.tfSig !== aiTfSig(p, kind);
  if (fresh) {
    p.tf = tfNew();
    if (kind === "log") p.noGuess = !p.date;
  }
  const api = timeFields(host, aiTfOpts(p, kind, i, host));
  if (fresh) {
    api.set(aiTfValues(p, kind));
    p.tfSig = aiTfSig(p, kind);
  }
  p.tfErr = api.read().error;
  aiTfSummary(p, kind, host);
}
function aiTfSummary(p, kind, host) {
  const line = host.closest(".pv")?.querySelector(":scope > div .d");
  if (line && kind !== "block") line.textContent = kind === "log" ? aiLogWhen(p) : aiEvWhen(p);
}
/* the card follows the row without a redraw, so nothing moves while typing */
function aiTfChange(p, kind, v, host) {
  p.tfErr = v.error;
  if (kind === "log") {
    const typed = (k) => (p.tf.src[k] === "user" ? tfText(p.tf, k) : "");
    p.err = "";
    p.warn = false;
    p.warned = false;
    p.date = v.date;
    p.ls = { s: typed("s"), d: typed("d"), e: typed("e") };
  } else if (!v.error) {
    const start = pKey(new Date(v.startMs)),
      end = pKey(new Date(v.endMs));
    const was = kind === "block" ? p.block : { start: p.start, end: p.end };
    if (start !== was.start || end !== was.end) {
      if (start !== was.start) delete p.blockGuess;
      if (kind === "block") p.block = { start, end };
      else {
        p.start = start;
        p.end = end;
      }
      p.clash = [];
      clearTimeout(p.cxT);
      p.cxT = setTimeout(() => checkClash(p), 300);
    }
  }
  p.tfSig = aiTfSig(p, kind);
  aiTfSummary(p, kind, host);
}
/* ----- the card of a task or an event ----- */
function aiEventHead(p) {
  let d = p.allDay
    ? p.date === p.lastDate
      ? dshort(parse(p.date)) + " all day"
      : dshort(parse(p.date)) + " to " + dshort(parse(p.lastDate)) + " all day"
    : fmtDT(p.start) + " – " + hm(parseDT(p.end));
  if (p.location) d += " · " + p.location;
  return { k: "Event · Google Calendar " + p.cat, d };
}
function aiTodoKind(p) {
  if (pvMode(p) !== "both") return "Task · ";
  return (p.subs || []).length && !p.block ? "Task with a block per part · " : "Task with time block · ";
}
function aiTodoHead(p) {
  const d = [
    p.due ? "due " + dueTxt({ due: p.due, time: p.time }) : "no deadline",
    p.effort ? effTxt(p.effort) : "",
    p.repeat ? REP[p.repeat] : "",
    p.subs.length ? p.subs.length + " parts" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return { k: aiTodoKind(p) + p.cat, d };
}
function aiStateLine(p) {
  if (!p.state && p.err) return aiErrLine(p);
  if (p.state === "ok")
    return `<div class="ok">${esc(p.okMsg || "Added" + (p.kind === "event" ? " to Google Calendar" : ""))}</div>`;
  if (p.state === "err") return aiErrLine(p);
  return p.state === "busy" ? `<div class="k">Adding …</div>` : "";
}
function aiClashHtml(p) {
  const list = p.clash || [];
  if (!list.length || aiLocked(p)) return "";
  return `<div class="cxin"><div class="w">Overlaps with ${list.length === 1 ? "1 entry" : list.length + " entries"}${list.some((c) => c.movable && !c.done) ? ". Task blocks can make room:" : ""}</div><ul class="cxl">${list.map(cxRow).join("")}</ul></div>`;
}
/* one part of a task: name, length and where it is planned */
function aiPartHtml(s, i, k, fix) {
  const a = `data-i="${i}" data-k="${k}"`,
    st = s.start ? parseDT(s.start) : null,
    en = st ? new Date(+st + (s.min || 60) * 6e4) : null;
  const when = st ? esc(WD[st.getDay()] + " " + st.getDate() + "." + (st.getMonth() + 1) + ". " + hm(st) + "–" + hm(en)) : "not placed";
  return `<div class="pli pla"><span class="plsw c${k % PPC}"></span><input class="pln" type="text" ${a} data-ps="t" value="${esc(s.t)}" aria-label="Part name"${fix}><select ${a}${fix} data-ps="m" aria-label="Length">${bdOpts(s.min || 60)}</select><span class="plw">${when}</span><button type="button" class="x" data-prm="${i}:${k}"${fix} aria-label="Remove part ${esc(s.t)}">×</button></div>`;
}
function aiPartsHtml(p, i) {
  const subs = p.subs || [];
  if (!subs.length) return "";
  const booked = Object.keys(p.booked || {}).some((x) => p.booked[x].id),
    total = effTxt(subs.reduce((m, s) => m + (s.min || 60), 0)),
    from = p.notBefore ? " · from " + esc(dshort(parse(p.notBefore))) : "";
  return (
    `<div class="pts"><div class="ptsh"><b>Parts</b><span>${subs.length} · ${esc(total)}${from}</span><button type="button" class="linkb" data-psug="${i}">${p.psBusy ? "Looking …" : "Suggest again"}</button></div><div class="pplist">` +
    subs.map((s, k) => aiPartHtml(s, i, k, booked ? " disabled" : "")).join("") +
    `</div><div class="pplan" data-ai="${i}"></div></div>`
  );
}
/* the slot planner of a card's parts */
function aiPP(p) {
  p._pp = p._pp || { sel: null };
  Object.assign(p._pp, {
    parts: p.subs || [],
    busy: p._busy || [],
    from: p.notBefore ? parse(p.notBefore) : new Date(),
    until: p.due ? dlEnd(p) : addDays(today(), 21),
    due: p.due || "",
    onChange: () => renderPending(),
  });
  return p._pp;
}
async function suggestParts(i, all) {
  const p = pending[i];
  if (!p || !(p.subs || []).length) return;
  p.psBusy = true;
  renderPending();
  try {
    await loadPartBusy(p);
    ppSuggest(aiPP(p), all);
  } catch (e) {
    console.error(e);
  }
  p.psBusy = false;
  renderPending();
}
/* also reachable from outside the app's block (tests) */
window.suggestParts = suggestParts;
window.aiPP = aiPP;
function aiMoreHtml(p, i) {
  const a = `data-i="${i}"`;
  const repeats = [["", "never"], ...Object.entries(REP)]
    .map(([k, l]) => `<option value="${k}"${(p.repeat || "") === k ? " selected" : ""}>${esc(l)}</option>`)
    .join("");
  return `<div class="ed"><label>Repeat<select ${a} data-e="repeat">${repeats}</select></label><label class="wide">Note<textarea ${a} data-e="note" rows="1">${esc(p.note || "")}</textarea></label></div>`;
}
function aiDurOpts(v) {
  const l = AI_DUR.includes(v) || !v ? AI_DUR : [...AI_DUR, v].sort((a, b) => a - b);
  return (
    `<option value="0"${!v ? " selected" : ""}>please choose</option>` +
    l.map((m) => `<option value="${m}"${m === v ? " selected" : ""}>${effTxt(m)}</option>`).join("") +
    `<option value="__c">Other …</option>`
  );
}
function aiTodoFields(p, i) {
  const a = `data-i="${i}"`;
  return (
    `<div class="ed"><label>Deadline<input type="date" ${a} data-e="due" value="${esc(p.due)}" class="${p.due ? "" : "miss"}"></label><label>Time<input type="time" ${a} data-e="time" value="${esc(p.time)}"></label><label>Duration<select ${a} data-e="effort" class="${p.effort ? "" : "miss"}">${aiDurOpts(p.effort)}</select></label></div>` +
    (p.block ? `<div class="aiTf" data-tf="block" ${a}></div>` : "") +
    aiPartsHtml(p, i) +
    aiMoreHtml(p, i)
  );
}
function aiEventFields(p, i) {
  const a = `data-i="${i}"`;
  if (p.allDay)
    return `<div class="ed"><label>From<input type="date" ${a} data-e="date" value="${esc(p.date)}"></label><label>To<input type="date" ${a} data-e="lastDate" value="${esc(p.lastDate)}"></label></div>`;
  return `<div class="ed"><label class="wide">Place<input type="text" ${a} data-e="loc" value="${esc(p.location || "")}"></label></div><div class="aiTf" data-tf="event" ${a}></div>`;
}
/* the editable fields of a card */
function aiEditHtml(p, i) {
  const a = `data-i="${i}"`;
  const top = `<div class="ed"><label class="wide">Title<input type="text" ${a} data-e="title" value="${esc(p.title)}"></label><label>Category<select ${a} data-e="cat">${CATS.map((c) => `<option${c === p.cat ? " selected" : ""}>${c}</option>`).join("")}</select></label></div>`;
  return top + (p.kind === "todo" ? aiTodoFields(p, i) : aiEventFields(p, i));
}
function aiKindHint(p, m) {
  if (m === "event") return "Only an event in Google Calendar, no task.";
  if (m !== "both") return "";
  return (p.subs || []).length && !p.block
    ? "Each part gets its own block in the calendar."
    : "The event becomes the task's time block.";
}
/* the Task / Event boxes */
function aiKindHtml(p, i) {
  const m = pvMode(p);
  return `<div class="tks" data-pki="${i}" role="group" aria-label="What to create"><label class="tk"><input type="checkbox" data-pkt="task"${m !== "event" ? " checked" : ""}><span>Task</span></label><label class="tk"><input type="checkbox" data-pkt="event"${m !== "task" ? " checked" : ""}><span>Event</span></label><span class="tkh">${aiKindHint(p, m)}</span></div>`;
}
/* how the time was read, or that it was guessed */
function aiTimeReadHtml(p) {
  const event = p.kind === "event";
  const bs = event ? (p.allDay ? null : p.start) : p.block?.start,
    be = event ? p.end : p.block?.end;
  if (p.blockGuess)
    return `<div class="w">${p.when ? `Couldn't work out a time for “${esc(p.when)}”.` : "No time given for the block."} Placed it at ${esc(fmtDT(bs))} for now: please set the start below.</div>`;
  return p.when && bs
    ? `<div class="wn">Read “${esc(p.when)}” as ${esc(fmtDT(bs))}–${esc(hm(parseDT(be)))}</div>`
    : "";
}
/* "Tell the AI what to change" */
function aiClarifyHtml(p, i) {
  const off = p.rfBusy ? " disabled" : "";
  const part =
    p.kind === "todo" && !p.savedId
      ? `<button type="button" class="aib sec" data-padd="${i}">+ Part</button>`
      : "";
  return `<div class="rf"><input type="text" data-rf="${i}" value="${esc(p.rf || "")}" placeholder="Tell the AI what to change, e.g. “3 parts of 2 h each”, “due Friday”" aria-label="Clarify this entry with AI"${off}><button type="button" class="aib sec" data-rfgo="${i}"${off}>${p.rfBusy ? "Updating …" : "Update"}</button>${part}</div>${p.rfErr ? `<div class="err">${esc(p.rfErr)}</div>` : ""}`;
}
function pvHtml(p, i) {
  if (p.kind === "log" || p.kind === "timer") return pvTime(p, i);
  const { k, d } = p.kind === "event" ? aiEventHead(p) : aiTodoHead(p);
  const open = !aiLocked(p);
  const remove = open
    ? `<button class="x" type="button" data-rm="${i}" aria-label="Discard: ${esc(p.title)}">×</button>`
    : "";
  const note = p.note ? `<div class="d">${esc(p.note)}</div>` : "";
  const kinds = open && !p.savedId ? aiKindHtml(p, i) : "";
  const body = open ? aiEditHtml(p, i) + aiTimeReadHtml(p) + aiClarifyHtml(p, i) : "";
  return `<div class="pv"><div><div class="k">${esc(k)}</div><div class="t">${esc(p.title)}</div><div class="d">${esc(d)}</div>${note}</div>${remove}${kinds}${body}${aiClashHtml(p)}${aiStateLine(p)}</div>`;
}
/* appointments for the parts of an "Add with AI" card, loaded again when its deadline moved further out */
async function loadPartBusy(p) {
  const ctx = aiPP(p),
    to = addDays(ctx.until, 15);
  if (p._busy && p._busyTo >= +to) return;
  p._busy = await busyBetween(addDays(today(), -1), to);
  p._busyTo = +to;
  ctx.busy = p._busy;
}
/* the card field being typed in: what it takes to put value, cursor and focus back after a redraw */
function aiFocus() {
  const a = document.activeElement;
  if (!a || !$("aiOut").contains(a)) return null;
  const eud = a.classList.contains("eud"),
    field = eud ? a.parentElement.querySelector("[data-eu]") : a;
  const key = focusKey(field);
  if (!key) return null;
  return {
    key,
    eud,
    value: a.value,
    typed: a.value !== a.defaultValue && a.matches("input,textarea"),
    src: a.dataset.src,
    from: a.selectionStart,
    to: a.selectionEnd,
  };
}
function aiRefocus(f) {
  let el = $("aiOut").querySelector(f.key);
  if (f.eud) el = el?.parentElement.querySelector(".eud");
  if (!el || el.disabled) return;
  if (f.typed && el.value !== f.value) {
    el.value = f.value;
    if (f.src) el.dataset.src = f.src;
    /* a value set by script fires no change event of its own */
    el.addEventListener("blur", () => el.dispatchEvent(new Event("change", { bubbles: true })), { once: true });
  }
  el.focus({ preventScroll: true });
  if (f.from != null)
    try {
      el.setSelectionRange(f.from, f.to);
    } catch (e) {
      console.error(e);
    }
}
function renderPending(msg) {
  if (pointerDown) return afterClick(() => renderPending(msg));
  const focus = aiFocus();
  drawPending(msg);
  /* date fields are wrapped just after drawing */
  if (focus) queueMicrotask(() => aiRefocus(focus));
}
function drawPending(msg) {
  const dlg = $("aidlg"),
    dst = dlg ? dlg.scrollTop : 0;
  $("aiOut")
    .querySelectorAll(".pplan[data-ai]")
    .forEach((el) => {
      const p = pending[+el.dataset.ai],
        sc = el.querySelector(".ppdays");
      if (p?._pp && p._pp._st != null && sc && sc.scrollHeight > sc.clientHeight) p._pp._st = sc.scrollTop;
    });
  renderPending0(msg);
  $("aiOut").querySelectorAll("[data-tf]").forEach(aiTimes);
  if (dlg) dlg.scrollTop = dst;
  $("aiOut")
    .querySelectorAll(".pplan[data-ai]")
    .forEach((el) => {
      const p = pending[+el.dataset.ai];
      if (p && !aiLocked(p)) {
        ppRender(el, aiPP(p));
        if (!p._busy && !p._busyL) {
          p._busyL = true;
          loadPartBusy(p)
            .then(() => renderPending())
            .catch((e) => console.error(e));
        }
      }
    });
}
function renderPending0(msg) {
  if (!pending.length && !msg) {
    $("aiOut").innerHTML = "";
    if ($("aidlg").open) $("aidlg").close();
    return;
  }
  const todo = pending.filter((p) => !aiLocked(p)),
    open = todo.length > 0;
  $("aiOut").innerHTML =
    pending.map(pvHtml).join("") +
    (pending.length || msg
      ? `<div class="aiacts">${open ? `<button class="aib" type="button" id="aiSave">${todo.every((p) => p.state === "err") ? "Try again" : todo.length > 1 ? "Add all" : "Add"}</button>` : ""}${pending.length ? `<button class="aib sec" type="button" id="aiClear">${open ? "Discard" : "Done"}</button>` : ""}${msg ? `<span class="aimsg">${esc(msg)}</span>` : ""}</div>`
      : "");
}
