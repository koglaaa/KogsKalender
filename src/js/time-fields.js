/* ---- timeFields: the shared Date · Start · Duration · End row (F6). Rules and parsing: tf… in the core block.

 const api=timeFields(host,opts)   builds the fields, the length buttons and the message line into host.
 opts (all optional):
  ids      {date,s,d,e} element ids of the inputs          attrs(k)  extra HTML attributes of input k
  labels   {date,s,d,e} texts of the labels                miss      keys of inputs to mark as "please check"
  state    object from tfNew(); the component works in it, so a redraw can hand it back
  estimate()  minutes suggested as the length, 0 = none (past: only offered as a length button)   deadline() {date,time}|null; time "" = end of work
  past     logged time: a missing date is looked for backwards, no past-start or deadline warning
  guess    false: never suggest a date                     extra     [{label,fn(api)}] more buttons
  warnPast flag a past start even before the user changes anything
  message(val)  {text,warn}|null, shown when the fields are complete
  busy(date)    Promise of [[start,end,title]] (Date objects) for the line "free" / "overlaps"
  onChange(val) after every change made by the user
 api: read() -> val, set({date,s,d,e},{calc:key}), put(key,value), reset(), refresh(), disable(on), focus(k)
  set: fills the whole row (no onChange); given values count as typed, the key named in calc as worked out.
  put: one field as if the user typed it (calls onChange). Values: date "yyyy-mm-dd", times and length in minutes.
 val: {date,start,dur,end (minutes),startMs,endMs,src,ready,clash,error}; error says why it is not ready.
 Typed values are never overwritten; suggestions are italic (class calc). Nothing outside the row moves. */
const TF_LENS = [30, 45, 60, 90, 120, 180];
const TF_LABEL = { date: "Date", s: "Start", d: "Duration", e: "End" };
const TF_HINT = { date: "7.1.", s: "930", d: "1h30", e: "1100" };
const TF_BAD = {
  date: "a date like 7.1. or 07.01.2027",
  s: "a start like 9, 930 or 9:30",
  d: "a length like 90, 1,5 or 1h30",
  e: "an end like 11, 1100 or 24:00",
};
/* what may be read while still typing */
const TF_DONE = {
  date: /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\.\d{1,2}\.\d{4}$/,
  s: /^\d{1,2}[:.,]?\d{2}$/,
  e: /^\d{1,2}[:.,]?\d{2}$/,
};
const tfDmy = (k) => (k ? k.slice(8, 10) + "." + k.slice(5, 7) + "." + k.slice(0, 4) : "");
function tfHtml(o) {
  const field = (k) => {
    const id = o.ids?.[k] ? ` id="${o.ids[k]}"` : "",
      miss = o.miss?.includes(k) ? ' class="miss"' : "";
    const input =
      `<input${id} type="text" data-tri="${k}" ${o.attrs?.(k) || ""}${miss} autocomplete="off"` +
      ` inputmode="${k === "d" ? "text" : "numeric"}" placeholder="${TF_HINT[k]}">`;
    const btn =
      k === "date"
        ? '<button type="button" class="tfPick" tabindex="-1" aria-label="Pick a date">📅</button>' +
          '<input type="date" class="tfNative" data-eu="1" tabindex="-1" aria-hidden="true">'
        : `<button type="button" class="tfX" tabindex="-1" data-tfx="${k}" aria-label="Clear ` +
          `${TF_LABEL[k].toLowerCase()}">×</button>`;
    return `<div class="tfC"><label>${esc(o.labels?.[k] || TF_LABEL[k])}${input}</label>${btn}</div>`;
  };
  return (
    `<div class="tfRow">${["date", "s", "d", "e"].map(field).join("")}</div>` +
    '<div class="tfBtns" role="group" aria-label="Length"></div><div class="tfMsg" role="status"></div>'
  );
}
/* text of a field as the state has it */
function tfText(st, k) {
  if (st.raw[k] != null) return st.raw[k];
  if (k === "date") return tfDmy(st.date);
  return st.v[k] == null ? "" : k === "d" ? tfLen(st.v.d) : tfHM(st.v[k]);
}
/* put a typed text into the state */
function tfTake(c, k, text) {
  const st = c.st,
    t = text.trim();
  delete st.raw[k];
  if (k === "date") return tfTakeDate(c, t);
  const m = !t ? null : k === "d" ? parseDur(t) : tfTime(t, k === "e");
  const bad = !!t && (m == null || (k === "d" && (m < 1 || m > 1440)));
  st.v[k] = bad ? null : m;
  st.src[k] = t ? "user" : "";
  if (bad) st.raw[k] = text;
}
function tfTakeDate(c, t) {
  const st = c.st,
    d = t ? tfDate(t, tlDay(Date.now()), c.o.past) : null;
  st.date = d || "";
  st.src.date = t ? "user" : "";
  if (t && !d) st.raw.date = t;
}
/* the estimate as a suggested length. Never for logged time: a log records what really happened */
const tfEst = (c) => (c.o.past ? 0 : +c.o.estimate?.() || 0);
function tfRecalc(c) {
  tfCalc(c.st, tfEst(c));
  if (c.o.guess !== false) tfDayGuess(c.st, Date.now(), c.o.past);
}
function tfVal(c) {
  const st = c.st,
    v = st.v,
    clash = tfClash(st),
    bad = ["date", "s", "d", "e"].filter((k) => st.raw[k] != null);
  const error = bad.length
    ? "Please type " + TF_BAD[bad[0]]
    : clash
      ? "Start + duration doesn't match the end. Pick one of the fixes under the fields"
      : !st.date || v.s == null
        ? "Please pick a date and start time"
        : !v.d
          ? "Please enter a duration or an end time"
          : "";
  let startMs = null,
    endMs = null;
  if (st.date && v.s != null) {
    const [y, m, d] = st.date.split("-").map(Number),
      a = new Date(y, m - 1, d, 0, v.s);
    startMs = +a;
    endMs = v.d ? startMs + v.d * 6e4 : null;
  }
  return {
    date: st.date,
    start: v.s,
    dur: v.d,
    end: v.e,
    startMs,
    endMs,
    src: { ...st.src },
    clash,
    error,
    ready: !error,
  };
}
function tfPaintFields(c, typing) {
  const st = c.st,
    clash = tfClash(st);
  for (const k of ["date", "s", "d", "e"]) {
    const i = c.in[k],
      sugg = st.src[k] === "calc" || st.src[k] === "est",
      t = tfText(st, k);
    if (i !== typing && i.value !== t) i.value = t;
    if (i !== typing) i.dataset.shown = t;
    i.dataset.src = st.src[k] === "est" ? "calc" : st.src[k];
    i.classList.toggle("calc", sugg);
    i.classList.toggle("bad", st.raw[k] != null || (clash && k !== "date"));
    i.title =
      st.src[k] === "est" ? "Suggested from the task's estimate" : sugg ? "Suggested. Type here to change it." : "";
    const x = c.host.querySelector(`[data-tfx="${k}"]`);
    if (x) x.style.visibility = st.src[k] === "user" && !c.off ? "" : "hidden";
  }
}
/* the buttons are only rebuilt when the set changes, so that a click on one is never lost */
function tfPaintButtons(c) {
  const est = +c.o.estimate?.() || 0,
    due = c.o.deadline?.(),
    box = c.host.querySelector(".tfBtns");
  const lens = [...new Set([...TF_LENS, ...(est > 0 && est <= 1440 ? [est] : [])])].sort((a, b) => a - b);
  const html =
    lens
      .map((m) => `<button type="button" data-tfl="${m}" aria-label="Length ${tfLen(m)}">${tfLen(m)}</button>`)
      .join("") +
    (due ? '<button type="button" data-tfdue="1">End at deadline</button>' : "") +
    (c.o.extra || []).map((x, i) => `<button type="button" data-tfextra="${i}">${esc(x.label)}</button>`).join("");
  if (box._h !== html) {
    box._h = html;
    box.innerHTML = html;
  }
  for (const b of box.querySelectorAll("[data-tfl]")) {
    const on = +b.dataset.tfl === c.st.v.d;
    b.classList.toggle("on", on);
    b.classList.toggle("est", +b.dataset.tfl === est);
    b.setAttribute("aria-pressed", on);
  }
  for (const b of box.querySelectorAll("button")) b.disabled = c.off;
}
function tfDueOf(c) {
  const due = c.o.deadline?.();
  if (!due?.date) return null;
  if (due.time) {
    const h = tlParseHM(due.time);
    if (h) return { date: due.date, end: h[0] * 60 + h[1] };
  }
  return { date: due.date, end: Math.round(dayWindow(parse(due.date)).to * 60) };
}
function tfClashMsg(st) {
  const v = st.v,
    a = tfMod(v.e - v.s) || 1440;
  return {
    warn: true,
    text:
      `<span>${tfHM(v.s)} + ${tfLen(v.d)} is ${tfHM(v.s + v.d)}, not ${tfHM(v.e)}.</span>` +
      `<button type="button" data-tffix="d">Make it ${tfLen(a)} long</button>` +
      `<button type="button" data-tffix="s">Start ${tfHM(v.e - v.d)}</button>` +
      `<button type="button" data-tffix="e">End ${tfHM(v.s + v.d)}</button>`,
  };
}
/* past start, after the deadline, overlap or free: for complete fields */
function tfWhen(c, val) {
  const say = (text, warn) => ({ text: esc(text), warn: !!warn });
  const own = c.o.message?.(val);
  if (own) return say(own.text, own.warn);
  /* saved times that were only opened are not flagged */
  if (!c.o.past && (c.dirty || c.o.warnPast) && val.startMs < Date.now()) return say("This start is in the past.", 1);
  const due = c.o.past ? null : tfDueOf(c);
  if (due) {
    const at = parse(due.date);
    at.setHours(0, due.end, 0, 0);
    if (val.endMs > at) return say(`Ends after the deadline, ${dshort(at)} ${tfHM(due.end)}.`, 1);
  }
  return tfBusyMsg(c, val);
}
function tfBusyMsg(c, val) {
  if (!c.o.busy) return { text: "" };
  const list = c.busy[val.date];
  if (list === undefined) {
    c.busy[val.date] = null;
    c.o
      .busy(val.date)
      .then((l) => {
        c.busy[val.date] = l;
        tfPaintMsg(c);
      })
      .catch((e) => console.error(e));
  }
  if (!list) return { text: "" };
  const hit = list.find((x) => +x[0] < val.endMs && +x[1] > val.startMs);
  return hit
    ? { warn: true, text: esc(`Overlaps with “${hit[2] || "an appointment"}”.`) }
    : { text: "This time is free." };
}
function tfMsg(c) {
  const st = c.st,
    val = tfVal(c);
  if (c.off) return { text: "All-day event: it has no times." };
  const bad = ["date", "s", "d", "e"].find((k) => st.raw[k] != null);
  if (bad) return { warn: true, text: esc("Please type " + TF_BAD[bad] + ".") };
  if (val.clash) return tfClashMsg(st);
  const long =
    val.dur && val.start != null && val.start + val.dur > 1440 ? `Ends the next day (${tfLen(val.dur)} long).` : "";
  if (val.ready) {
    const m = tfWhen(c, val);
    return long ? { warn: true, text: esc(long) + (m.warn ? " " + m.text : "") } : m;
  }
  if (long) return { warn: true, text: esc(long) };
  if (st.src.d === "est" && val.start == null && val.end == null)
    return { text: "Estimate used as the length. Type a start or an end." };
  return { text: val.start == null && val.end == null ? "Type a start and a length or an end." : "" };
}
function tfPaintMsg(c) {
  const box = c.host.querySelector(".tfMsg");
  if (!box) return;
  const m = tfMsg(c);
  box.classList.toggle("tfWarn", !!m.warn);
  if (box._h !== m.text) {
    box._h = m.text;
    box.innerHTML = m.text;
  }
}
function tfPaint(c, typing) {
  tfPaintFields(c, typing);
  tfPaintButtons(c);
  tfPaintMsg(c);
}
function tfDone(c, typing) {
  c.dirty = true;
  tfPaint(c, typing);
  c.o.onChange?.(tfVal(c));
}
/* typing (live, only complete values) or leaving a field (everything) */
function tfRead(c, input, live) {
  const k = input.dataset.tri,
    text = input.value;
  if (live) {
    const t = text.trim();
    if (t && !(k === "d" ? parseDur(t) > 0 : TF_DONE[k].test(t))) return;
  }
  /* a suggestion that was only looked at stays a suggestion */
  if (c.st.src[k] !== "user" && text === input.dataset.shown) return live ? undefined : tfPaint(c, null);
  const was = JSON.stringify(c.st);
  tfTake(c, k, text);
  tfRecalc(c);
  input.dataset.shown = text;
  if (was === JSON.stringify(c.st)) return tfPaint(c, live ? input : null);
  tfDone(c, live ? input : null);
}
function tfKey(c, e) {
  const i = e.target,
    k = i.dataset.tri;
  if (!k) return;
  if (e.key === "Enter") {
    tfRead(c, i, false);
    return;
  }
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  e.preventDefault();
  const up = e.key === "ArrowUp",
    est = tfEst(c),
    st = c.st;
  if (st.raw[k] == null && i.value !== i.dataset.shown) tfTake(c, k, i.value);
  if (k === "date") {
    const d = st.date ? addDays(parse(st.date), up ? 1 : -1) : today();
    st.date = ymd(d);
    st.src.date = "user";
    delete st.raw.date;
  } else tfStep(st, k, up, e.shiftKey, est);
  tfRecalc(c);
  tfDone(c, null);
  i.select();
}
function tfClick(c, e) {
  const b = e.target.closest("button");
  if (!b || !c.host.contains(b)) return;
  const q = b.dataset,
    st = c.st,
    est = tfEst(c);
  let to = "";
  if (b.classList.contains("tfPick")) return tfPick(c);
  if (q.tfextra != null) return c.o.extra[+q.tfextra].fn(c.api);
  if (q.tfx) {
    delete st.raw[q.tfx];
    st.v[q.tfx] = null;
    st.src[q.tfx] = "";
    to = q.tfx;
  } else if (q.tffix) {
    tfFix(st, q.tffix, est);
    to = q.tffix;
  } else if (q.tfl) tfPickLen(st, +q.tfl, est);
  else if (q.tfdue) {
    const due = tfDueOf(c);
    if (!due) return;
    tfDue(st, due.date, due.end, est);
  } else return;
  tfRecalc(c);
  tfDone(c, null);
  /* the button that was pressed may be gone */
  if (to) {
    c.in[to].focus();
    c.in[to].select();
  }
}
function tfPick(c) {
  const n = c.host.querySelector(".tfNative");
  n.value = c.st.date;
  try {
    n.showPicker();
  } catch (e) {
    console.error(e);
    c.in.date.focus();
  }
}
function timeFields(host, o = {}) {
  host.classList.add("tf");
  host.setAttribute("data-tribox", "");
  host.innerHTML = tfHtml(o);
  const c = { host, o, st: o.state || tfNew(), busy: {}, off: false, in: {} };
  for (const k of ["date", "s", "d", "e"]) c.in[k] = host.querySelector(`[data-tri="${k}"]`);
  /* one set of listeners per host; a rebuilt row takes them over */
  host.tfRow = c;
  if (!host.tfBound) tfBind(host);
  c.api = {
    read: () => tfVal(c),
    set: (values, { calc } = {}) => {
      Object.assign(c.st, tfNew());
      c.busy = {};
      c.dirty = false;
      for (const [k, x] of Object.entries(values)) {
        if (x == null || x === "" || (k === "d" && !(x > 0))) continue;
        const src = k === calc ? "" : "user";
        if (k === "date") {
          c.st.date = x;
          c.st.src.date = src;
        } else {
          c.st.v[k] = x;
          c.st.src[k] = src;
        }
      }
      tfRecalc(c);
      tfPaint(c, null);
    },
    put: (k, x) => {
      delete c.st.raw[k];
      if (k === "date") c.st.date = x;
      else c.st.v[k] = x;
      c.st.src[k] = "user";
      tfRecalc(c);
      tfDone(c, null);
    },
    reset: () => c.api.set({}),
    refresh: () => {
      c.busy = {};
      tfRecalc(c);
      tfPaint(c, null);
    },
    disable: (on) => {
      c.off = on;
      for (const k of ["s", "d", "e"]) c.in[k].disabled = on;
      tfPaint(c, null);
    },
    focus: (k) => {
      c.in[k].focus();
      c.in[k].select();
    },
  };
  tfRecalc(c);
  tfPaint(c, null);
  return c.api;
}
function tfBind(host) {
  host.tfBound = true;
  const field = (e) => (e.target.dataset?.tri ? e.target : null);
  host.addEventListener("input", (e) => {
    const i = field(e);
    if (i) tfRead(host.tfRow, i, true);
  });
  host.addEventListener("change", (e) => {
    const c = host.tfRow,
      i = field(e);
    if (i) return tfRead(c, i, false);
    if (e.target.classList.contains("tfNative") && e.target.value) {
      c.in.date.value = e.target.value;
      tfRead(c, c.in.date, false);
    }
  });
  host.addEventListener("focusin", (e) => {
    const i = field(e);
    if (i) i.select();
  });
  host.addEventListener("keydown", (e) => tfKey(host.tfRow, e));
  host.addEventListener("click", (e) => tfClick(host.tfRow, e));
}
/* the same arrow keys and typed formats for single time fields (timer "Started at", "Since") */
document.addEventListener("keydown", (e) => {
  const i = e.target;
  if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || !i.matches?.("#tpIn,[data-e=since],input.eut")) return;
  const m = tfTime(i.value);
  if (m == null) return;
  e.preventDefault();
  i.value = tfHM(tfMod(m + (e.shiftKey ? 5 : 15) * (e.key === "ArrowUp" ? 1 : -1)));
  i.dispatchEvent(new Event("input", { bubbles: true }));
  i.dispatchEvent(new Event("change", { bubbles: true }));
});
/* events of the day, from Google Calendar; ignore: ids of the events being edited */
const tfBusy = (ignore) => async (date) => {
  if (!mcp) return null;
  const d = parse(date),
    list = await busyBetween(d, addDays(d, 2), (ignore?.() || []).filter(Boolean));
  return list.map((x) => [x[0], x[1], x[2]?.summary]);
};
/* every duration list ends with "Other …", which turns into a field that takes the same typed formats */
function durCustom(sel) {
  const prev = sel.dataset.prev || "60";
  sel.value = prev;
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "durx";
  inp.placeholder = "90, 1,5 or 1h30";
  inp.setAttribute("aria-label", "Duration");
  inp.autocomplete = "off";
  const cur = +prev;
  if (cur) inp.value = effTxt(cur);
  sel.style.display = "none";
  sel.after(inp);
  inp.focus();
  inp.select();
  let done = false;
  const fin = (ok) => {
    if (done) return;
    const m = parseDur(inp.value);
    if (ok && !(m > 0 && m <= 1440)) {
      inp.classList.add("bad");
      inp.title = "Try 1h40, 100 or 1,5h";
      inp.focus();
      return;
    }
    done = true;
    if (ok) {
      let o = [...sel.options].find((x) => +x.value === m);
      if (!o) {
        o = document.createElement("option");
        o.value = String(m);
        o.textContent = effTxt(m);
        const nx =
          [...sel.options].find((x) => x.value !== "__c" && +x.value > m) || sel.querySelector('option[value="__c"]');
        sel.insertBefore(o, nx);
      }
      sel.value = String(m);
      sel.dataset.prev = String(m);
    }
    inp.remove();
    sel.style.display = "";
    if (ok) sel.dispatchEvent(new Event("change", { bubbles: true }));
    sel.focus();
  };
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      fin(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fin(false);
    }
  });
  inp.addEventListener("input", () => inp.classList.remove("bad"));
  inp.addEventListener("blur", () =>
    setTimeout(() => {
      if (!done) {
        if (parseDur(inp.value)) fin(true);
        else fin(false);
      }
    }, 120),
  );
}
document.addEventListener(
  "focusin",
  (e) => {
    const t = e.target;
    if (t.tagName === "SELECT" && t.querySelector('option[value="__c"]') && t.value !== "__c") t.dataset.prev = t.value;
  },
  true,
);
document.addEventListener(
  "pointerdown",
  (e) => {
    const t = e.target.closest?.("select");
    if (t && t.querySelector('option[value="__c"]') && t.value !== "__c") t.dataset.prev = t.value;
  },
  true,
);
document.addEventListener(
  "change",
  (e) => {
    const t = e.target;
    if (t.tagName === "SELECT" && t.value === "__c") {
      e.stopImmediatePropagation();
      durCustom(t);
    }
  },
  true,
);
