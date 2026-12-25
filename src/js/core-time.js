/*TL-CORE-START*/
const TL_ACTS = ["Preparation", "Session", "Correction", "Admin", "Study"];
/* work chunks: a pause counts only from 60 s, a session only from 60 s of net work */
const TL_MIN_MS = 6e4;
/* overlapping or touching intervals {s,e} joined to one, sorted */
function tlUnion(iv) {
  const o = [];
  for (const x of iv.filter((x) => x.e > x.s).sort((a, b) => a.s - b.s)) {
    const l = o[o.length - 1];
    if (l && x.s <= l.e) l.e = Math.max(l.e, x.e);
    else o.push({ s: x.s, e: x.e });
  }
  return o;
}
const tlPz = (e) =>
  tlUnion(
    ((e && e.pauses) || []).filter((p) => p && p.to - p.from >= TL_MIN_MS).map((p) => ({ s: p.from, e: p.to })),
  ).map((x) => ({ from: x.s, to: x.e }));
function tlPauseMs(e) {
  let t = 0;
  for (const p of tlPz(e)) {
    const a = Math.max(p.from, e.startMs),
      b = Math.min(p.to, e.endMs);
    if (b > a) t += b - a;
  }
  return t;
}
const tlNet = (e) => (e && e.endMs > e.startMs ? Math.max(0, e.endMs - e.startMs - tlPauseMs(e)) : 0);
const tlKeep = (e) => tlNet(e) >= TL_MIN_MS;
const tlMinutes = (e) => Math.round(tlNet(e) / 6e4);
const tlOverlap = (a, b) => a.startMs < b.endMs && b.startMs < a.endMs;
const tlConflicts = (list, cand, exceptId) => list.filter((e) => e.id !== exceptId && tlOverlap(e, cand));
const tlSum = (list) => list.reduce((m, e) => m + tlMinutes(e), 0);
const tlFmt = (min) => Math.floor(min / 60) + ":" + String(Math.round(min % 60)).padStart(2, "0");
/* the local date for these parts, or null when one of them would change (31.02., 25:70, skipped hour) */
function tlRealTime(y, mo, d, h, mi) {
  const x = new Date(y, mo - 1, d, h, mi);
  return x.getFullYear() === y &&
    x.getMonth() === mo - 1 &&
    x.getDate() === d &&
    x.getHours() === h &&
    x.getMinutes() === mi
    ? x
    : null;
}
function tlBuild(date, start, minutes) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ""),
    t = /^(\d{1,2}):(\d{2})$/.exec(start || "");
  if (!d || !t || !(minutes > 0)) return null;
  const x = tlRealTime(+d[1], +d[2], +d[3], +t[1], +t[2]);
  if (!x) return null;
  const startMs = x.getTime();
  return { startMs, endMs: startMs + minutes * 6e4 };
}
function tlValidate(cand, now) {
  if (!cand) return "Enter a valid date, start time and duration";
  if (!(cand.endMs > cand.startMs)) return "The end must be after the start";
  if (cand.endMs - cand.startMs < TL_MIN_MS) return "Sessions under 1 minute are not logged";
  if (cand.endMs - cand.startMs > 24 * 36e5) return "Longer than 24 hours is not allowed";
  if (cand.startMs > now + 3e5) return "The start is in the future; plan it instead";
  if (cand.endMs > now + 3e5) return "The end is in the future; log it when it is done";
  return null;
}
const tlCell = (v) => {
  let t = String(v == null ? "" : v);
  if (/^(\s*[=+\-@]|[\t\r])/.test(t)) t = "'" + t;
  return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
const tlDecimal = (min) => (min / 60).toFixed(2).replace(".", ",");
const tlDmy = (k) => {
  const p = k.split("-");
  return p[2] + "." + p[1] + "." + p[0];
};
const tlDay = (ms) => {
  const d = new Date(ms);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
function tlRange(kind, now) {
  const d = new Date(now),
    y = d.getFullYear(),
    m = d.getMonth(),
    day = d.getDate();
  if (kind === "month") return { from: new Date(y, m, 1).getTime(), to: new Date(y, m + 1, 1).getTime() };
  const dow = (d.getDay() + 6) % 7,
    back = kind === "lastweek" ? 7 : 0;
  return { from: new Date(y, m, day - dow - back).getTime(), to: new Date(y, m, day - dow - back + 7).getTime() };
}
const tlInRange = (list, r) => list.filter((e) => e.startMs >= r.from && e.startMs < r.to);
function tlWeekKey(ms) {
  const d = new Date(ms),
    t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
  const y = t.getFullYear(),
    w1 = new Date(y, 0, 4);
  return y + "-W" + String(1 + Math.round(((t - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7)).padStart(2, "0");
}
function tlMonthKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
/* merge the archived copy with the live entries: live wins, entries that vanished stay with a removed date
   (nothing is lost). alive = ids of all existing entries: one that only moved to another period is dropped. */
function tlArchMerge(prev, live, now, purge, alive) {
  const L = new Set(live.map((e) => e.id)),
    out = live.map((e) => ({ ...e }));
  for (const p of prev || [])
    if (!L.has(p.id) && !(purge && purge.has(p.id)) && !(alive && alive.has(p.id)))
      out.push(p.removed ? p : { ...p, removed: now });
  return out.sort((a, b) => a.startMs - b.startMs || String(a.id).localeCompare(String(b.id)));
}
/* "Save logs" clean-up rules: pauses under 60 s become work, sessions under 60 s of net work go,
   stop + start of the same task and part within 60 s become one session. Checks only warn. */
function tlClean(list) {
  const run = { upd: new Map(), del: new Set(), merged: [], short: [], pz: 0 };
  const L = [...list].map((e) => ({ ...e, pauses: [...(e.pauses || [])] })).sort((a, b) => a.startMs - b.startMs);
  tlCleanShort(L, run);
  const keep = tlCleanMerge(L, run);
  return { keep, ...run, warn: tlCleanWarnings(keep) };
}
const tlDropEntry = (run, e) => {
  run.del.add(e.id);
  run.upd.delete(e.id);
};
function tlCleanShort(L, run) {
  for (const e of L) {
    const k = e.pauses.filter((p) => p && p.to - p.from >= TL_MIN_MS);
    if (k.length !== e.pauses.length) {
      run.pz += e.pauses.length - k.length;
      e.pauses = k;
      run.upd.set(e.id, e);
    }
  }
  for (const e of L)
    if (!(e.endMs > e.startMs) || !tlKeep(e)) {
      tlDropEntry(run, e);
      run.short.push(e);
    }
}
/* b continues a: the same work, started within 60 s of the stop */
const tlContinues = (a, b) =>
  ["taskId", "course", "title", "activity", "eventKey"].every((k) => (a[k] || "") === (b[k] || "")) &&
  b.startMs >= a.endMs &&
  b.startMs - a.endMs < TL_MIN_MS;
function tlJoinEntry(p, e) {
  p.mergedFrom = [...(p.mergedFrom || []), e.id, ...(e.mergedFrom || [])];
  p.endMs = Math.max(p.endMs, e.endMs);
  p.pauses = [...p.pauses, ...e.pauses];
  if (e.note && !(p.note || "").split(" · ").includes(e.note)) p.note = [p.note, e.note].filter(Boolean).join(" · ");
  if (p.source !== e.source) p.source = "timer";
}
function tlCleanMerge(L, run) {
  const out = [];
  for (const e of L) {
    if (run.del.has(e.id)) continue;
    const p = out[out.length - 1];
    /* already part of a merged session (an earlier run stopped before deleting it): do not count it again */
    const done = out.find((x) => (x.mergedFrom || []).includes(e.id));
    const into = done || (p && tlContinues(p, e) ? p : null);
    if (!into) {
      out.push(e);
      continue;
    }
    if (!done) {
      tlJoinEntry(p, e);
      run.upd.set(p.id, p);
    }
    tlDropEntry(run, e);
    run.merged.push([into.id, e.id]);
  }
  return out;
}
function tlCleanWarnings(out) {
  const warn = [];
  for (const e of out) {
    if (e.endMs - e.startMs > 12 * 36e5) warn.push({ id: e.id, why: "longer than 12 hours" });
    if (!e.taskId && !e.eventKey) warn.push({ id: e.id, why: "no task" });
  }
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length && out[j].startMs < out[i].endMs; j++)
      if ((out[j].taskId || "") !== (out[i].taskId || "")) warn.push({ id: out[j].id, why: "overlaps another task" });
  return warn;
}
/* start delay split: inherited = how late the previous block's work ended past this block's planned start
   (a planned buffer absorbs it); own = the rest. blocks: [{key,s,first,last}] with first/last = actual start/end or null */
function tlDelaySplit(blocks) {
  const out = new Map(),
    B = [...blocks].sort((a, b) => a.s - b.s);
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (b.first == null) {
      out.set(b.key, null);
      continue;
    }
    const delay = Math.round((b.first - b.s) / 6e4);
    let prev = null;
    for (let j = 0; j < i; j++) {
      const x = B[j];
      if (x.last != null && x.last <= b.first + 3e4 && (!prev || x.last > prev.last)) prev = x;
    }
    const inh = delay > 0 && prev ? Math.max(0, Math.min(delay, Math.round((prev.last - b.s) / 6e4))) : 0;
    out.set(b.key, { delay, inh, own: delay - inh, from: inh ? prev.key : null });
  }
  return out;
}
function tlQKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + "-Q" + (Math.floor(d.getMonth() / 3) + 1);
}
function tlLvlKey(lv, ms) {
  return lv === "w"
    ? tlWeekKey(ms)
    : lv === "m"
      ? tlMonthKey(ms)
      : lv === "q"
        ? tlQKey(ms)
        : String(new Date(ms).getFullYear());
}
function tlTaskGroups(list, info) {
  const g = new Map();
  for (const e of [...list].filter(tlKeep).sort((a, b) => a.startMs - b.startMs)) {
    const k = info(e),
      key = k.task || "General work";
    if (!g.has(key)) g.set(key, { task: key, sessions: [] });
    g.get(key).sessions.push({ ...e, part: k.part || "" });
  }
  return [...g.values()].map((x) => ({
    ...x,
    net: x.sessions.reduce((m, e) => m + tlMinutes(e), 0),
    pause: x.sessions.reduce((m, e) => m + tlPauseMin(e), 0),
  }));
}
const TL_CSV_HEAD = [
  "Task",
  "Part / course",
  "Session",
  "Date",
  "Start",
  "End",
  "Pause (min)",
  "Net (h:mm)",
  "Net (hours)",
  "Activity",
  "Note",
  "Source",
  "Calendar start",
  "Calendar end",
  "Planned start",
  "Planned end",
  "Moved in planner",
  "Planned (min)",
  "Block actual start",
  "Block actual end",
  "Block worked (min)",
  "Start delay (min)",
  "Carried over (min)",
  "Carried from",
  "Own delay (min)",
  "Late (own ≥ 5 min)",
  "Early start",
  "Block worked − planned (min)",
  "Block status",
];
function tlCsvTime(ms) {
  if (ms == null) return "";
  const d = new Date(ms),
    p2 = (n) => String(n).padStart(2, "0");
  return p2(d.getHours()) + ":" + p2(d.getMinutes());
}
/* the plan columns of a block; empty without one */
function tlCsvBlock(b) {
  if (!b) return Array(17).fill("");
  const t = tlCsvTime,
    n = (v) => (v == null ? "" : String(v)),
    yes = (v) => (v ? "yes" : "");
  return [
    t(b.calStart),
    t(b.calEnd),
    t(b.planStart),
    t(b.planEnd),
    yes(b.moved),
    n(b.plannedMin),
    t(b.firstStart),
    t(b.lastEnd),
    n(b.workedMin),
    n(b.delayMin),
    n(b.carriedMin),
    b.carriedFromTitle || "",
    n(b.ownMin),
    yes(b.lateOwn),
    yes(b.early),
    n(b.durDeltaMin),
    b.status || "",
  ];
}
const tlCsvSession = (task, e, i, block) => [
  task,
  e.part,
  String(i + 1),
  tlDmy(tlDay(e.startMs)),
  tlCsvTime(e.startMs),
  tlCsvTime(e.endMs),
  String(tlPauseMin(e)),
  tlFmt(tlMinutes(e)),
  tlDecimal(tlMinutes(e)),
  e.activity || "",
  e.note || "",
  e.source || "",
  ...tlCsvBlock(block),
];
const tlCsvCount = (n) => "Total (" + n + (n === 1 ? " session)" : " sessions)");
const tlCsvTaskName = (b) => b.task || b.title || "General work";
/* the rows of one task: its sessions, its planned blocks without one, its total */
function tlCsvGroup(g, lone, bySes) {
  const noSession = lone
    .filter((b) => tlCsvTaskName(b) === g.task)
    .map((b) => [g.task, b.part || "", "no session", tlDmy(b.day), "", "", "", "", "", "", "", "", ...tlCsvBlock(b)]);
  const total = [g.task, tlCsvCount(g.sessions.length), "", "", "", "", String(g.pause), tlFmt(g.net)];
  return [
    ...g.sessions.map((e, i) => tlCsvSession(g.task, e, i, bySes.get(e.id))),
    ...noSession,
    [...total, tlDecimal(g.net), "", "", ""],
    [],
  ];
}
const tlCsvLine = (r) => r.map((c) => (/^-?\d+$/.test(c) ? c : tlCell(c))).join(";");
/* one CSV per period: task first, one row per work session (task total = sum of its sessions),
   plus the plan columns of the block each session belongs to; planned blocks without any session get their own row */
function tlCsvTasks(list, info, blocks) {
  const B = blocks || [],
    bySes = new Map();
  for (const b of B) for (const id of b.sessions || []) bySes.set(id, b);
  const groups = tlTaskGroups(list, info),
    seen = new Set(list.map((e) => e.id));
  const lone = B.filter((b) => !(b.sessions || []).some((id) => seen.has(id))).sort(
    (a, b) => a.planStart - b.planStart,
  );
  for (const b of lone) {
    const k = tlCsvTaskName(b);
    if (!groups.some((g) => g.task === k)) groups.push({ task: k, sessions: [], net: 0, pause: 0 });
  }
  const all = groups.reduce((m, g) => m + g.net, 0),
    n = groups.reduce((m, g) => m + g.sessions.length, 0);
  const out = [
    TL_CSV_HEAD,
    ...groups.flatMap((g) => tlCsvGroup(g, lone, bySes)),
    ["All tasks", tlCsvCount(n), "", "", "", "", "", tlFmt(all), tlDecimal(all), "", "", ""],
  ];
  return "\uFEFF" + out.map(tlCsvLine).join("\r\n") + "\r\n";
}
/* minutes of real work (pauses excluded) inside the windows win(day) returns, for every local day touched */
function tlWindowMin(list, win) {
  let t = 0;
  for (const e of list)
    for (const sg of tlSegments(e)) {
      const d = new Date(sg.s);
      d.setHours(0, 0, 0, 0);
      for (; +d < sg.e; d.setDate(d.getDate() + 1))
        for (const [a, b] of win(d)) {
          const x = Math.max(sg.s, a),
            y = Math.min(sg.e, b);
          if (y > x) t += y - x;
        }
    }
  return Math.round(t / 6e4);
}
/* true when this device's clock and the clock of the zone differ at any half day from `from` to `to` */
function tlZoneDiffers(from, to, zone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  for (let t = Math.floor(from / 6e4) * 6e4; t <= to; t += 432e5) {
    const p = {};
    for (const x of fmt.formatToParts(t)) p[x.type] = +x.value;
    if (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t !== -new Date(t).getTimezoneOffset() * 6e4)
      return true;
  }
  return false;
}
/* wall-clock hour h (decimal, 24 = next midnight) of the day d */
const tlAtH = (d, h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, Math.round(h * 60)).getTime();
const tlWeekendMin = (list) => tlWindowMin(list, (d) => (d.getDay() % 6 === 0 ? [[tlAtH(d, 0), tlAtH(d, 24)]] : []));
/* working hours: versions [{from:"yyyy-mm-dd",days}], oldest first. days: 7 entries {on,from,to}, 0 = Sunday,
   hours decimal. The version valid on a date is the last one started by then; the first also covers the past. */
const tlDaysFrom = (from, to) => [0, 1, 2, 3, 4, 5, 6].map((i) => ({ on: i > 0 && i < 6, from, to }));
function tlHoursOn(versions, date) {
  const k = tlDay(+date);
  let v = versions[0];
  for (const x of versions) if (x.from <= k) v = x;
  return v.days[new Date(+date).getDay()];
}
function tlOutsideMin(list, versions) {
  return tlWindowMin(list, (d) => {
    const h = tlHoursOn(versions, d),
      a = tlAtH(d, 0),
      z = tlAtH(d, 24);
    return h.on
      ? [
          [a, tlAtH(d, h.from)],
          [tlAtH(d, h.to), z],
        ]
      : [[a, z]];
  });
}
/* the versions after the hours were set to days today; earlier days keep theirs */
function tlNewHours(versions, days, today) {
  const same = (a, b) => a.every((d, i) => d.on === b[i].on && (!d.on || (d.from === b[i].from && d.to === b[i].to)));
  if (same(versions[versions.length - 1].days, days)) return versions;
  const out = versions.filter((v) => v.from < today);
  if (!out.length || !same(out[out.length - 1].days, days)) out.push({ from: today, days });
  return out;
}
const tlUnlogged = (cands, list, dismissed) =>
  cands.filter((c) => !dismissed.has(c.key) && !list.some((e) => e.taskId === c.id && tlOverlap(e, c)));
/* progress of a partly finished task. task: {id,done,effort,progress,partIds}; effort in minutes.
   openBlocks = planned, not yet finished blocks of the task, today and later: [{key}].
   progress = {pct, atMin} is set by hand: pct done when atMin minutes were logged. Returns {pct,done,total,min}. */
function tlProgress(task, entries, openBlocks) {
  const ids = new Set([task.id, ...(task.partIds || [])]),
    own = entries.filter((e) => ids.has(e.taskId) && !e.removed);
  const min = tlSum(own),
    n = new Set(own.map((e) => e.blockKey || e.id)).size;
  const logged = new Set(own.map((e) => e.blockKey).filter(Boolean)),
    open = openBlocks.filter((b) => !logged.has(b.key)).length;
  const m = task.progress,
    est = +task.effort || 0;
  let pct = null;
  if (task.done) pct = 100;
  else if (m) pct = Math.min(99, m.pct + (est ? (Math.max(0, min - m.atMin) / est) * 100 : 0));
  else if (est) pct = Math.min(99, (min / est) * 100);
  return { pct: pct === null ? null : Math.round(pct), done: n, total: n + open, min };
}
/* "40% · session 1/2"; without a further planned block the total is unknown: "session 1" */
function tlProgText(p) {
  if (!p) return "";
  const ses = p.done ? "session " + p.done + (p.total > p.done ? "/" + p.total : "") : "";
  return [p.pct === null ? "" : p.pct + "%", ses].filter(Boolean).join(" · ");
}
const TL_WEEKEND_LIMIT = 180,
  TL_LONG_RUN = 180,
  TL_FORGOT_MIN = 360;
function tlPauseMin(e) {
  return Math.round(tlPauseMs(e) / 6e4);
}
function tlSegments(e) {
  const out = [];
  let cur = e.startMs;
  for (const p of [...tlPz(e)].sort((a, b) => a.from - b.from)) {
    const a = Math.max(p.from, e.startMs),
      b = Math.min(p.to, e.endMs);
    if (b <= a) continue;
    if (a > cur) out.push({ s: cur, e: a });
    cur = Math.max(cur, b);
  }
  if (e.endMs > cur) out.push({ s: cur, e: e.endMs });
  return out;
}
/* minutes still to do after "Continue later": the planned block minus all time logged for it; when that is used
   up, the estimate minus the time logged for the task. Under 5 minutes counts as nothing; 0 = not planned */
function tlRestMin({ planned, blockLogged, estimate, taskLogged }) {
  const block = planned - blockLogged;
  if (planned > 0 && block >= 5) return block;
  const rest = estimate - taskLogged;
  return rest >= 5 ? rest : 0;
}
/* the first free slot of len minutes, from a quarter hour, inside the windows [{from,to}] (ms) in their order,
   15 minutes away from anything busy [{s,e}]; null when there is none */
function tlFreeSlot(busy, windows, len) {
  const B = 15 * 6e4,
    Q = 15 * 6e4,
    need = len * 6e4,
    list = tlUnion(busy),
    up = (t) => Math.ceil(t / Q) * Q;
  for (const w of windows) {
    let t = up(w.from);
    for (const x of list) {
      if (x.e + B <= t) continue;
      if (x.s - B - t >= need) break;
      t = Math.max(t, up(x.e + B));
    }
    if (t + need <= w.to) return { s: t, e: t + need };
  }
  return null;
}
/* the running block took until from: later blocks [{key,s,e}] that it overlaps move back, one after the other and
   around fixed [{s,e}]. Returns the changed ones; stuck = no room before dayEnd, so it stays where it is */
function tlPushBack(blocks, fixed, from, dayEnd) {
  const fx = [...fixed].sort((a, b) => a.s - b.s),
    out = [],
    five = 3e5;
  let cur = from;
  for (const b of [...blocks].sort((a, b) => a.s - b.s)) {
    if (b.s >= cur) continue;
    const len = b.e - b.s;
    let t = Math.ceil(cur / five) * five;
    for (const f of fx) if (f.s < t + len && t < f.e) t = f.e;
    if (t + len > dayEnd) {
      out.push({ ...b, stuck: true });
      continue;
    }
    out.push({ ...b, s: t, e: t + len });
    cur = t + len;
  }
  return out;
}
function tlGaps(list, minMin, maxMin) {
  const a = tlUnion(list.map((e) => ({ s: e.startMs, e: e.endMs }))),
    out = [];
  for (let i = 1; i < a.length; i++) {
    const g = (a[i].s - a[i - 1].e) / 6e4;
    if (g >= (minMin || 5) && g <= (maxMin || 180)) out.push({ from: a[i - 1].e, to: a[i].s, min: Math.round(g) });
  }
  return out;
}
function tlOverlapMin(ivs, list) {
  let t = 0;
  const worked = tlUnion(list.flatMap(tlSegments));
  for (const iv of tlUnion(ivs))
    for (const sg of worked) {
      const a = Math.max(iv.s, sg.s),
        b = Math.min(iv.e, sg.e);
      if (b > a) t += b - a;
    }
  return Math.round(t / 6e4);
}
/* each entry goes to the block it names, if that block is one of its task or event; else to the nearest one */
function tlAssign(blocks, list) {
  const m = new Map(blocks.map((b) => [b.key, []]));
  for (const e of list) {
    const c = blocks.filter((b) => (b.taskId && b.taskId === e.taskId) || (e.eventKey && b.key === e.eventKey));
    if (!c.length) continue;
    const d = (b) => (e.startMs < b.s ? b.s - e.startMs : e.startMs > b.e ? e.startMs - b.e : 0);
    m.get((c.find((b) => b.key === e.blockKey) || c.sort((x, y) => d(x) - d(y))[0]).key).push(e);
  }
  return m;
}
const TL_LATE_MIN = 5;
/* editing a logged entry. Same length: the entry moves as a whole, with its seconds and pauses.
   New length: the typed times count and the pauses are clipped to them. */
function tlEditTimes(prev, cand) {
  const min = (ms) => Math.floor(ms / 6e4),
    len = (e) => Math.round((e.endMs - e.startMs) / 6e4);
  if (len(prev) === len(cand)) {
    const by = (min(cand.startMs) - min(prev.startMs)) * 6e4;
    return {
      startMs: prev.startMs + by,
      endMs: prev.endMs + by,
      pauses: (prev.pauses || []).map((p) => ({ from: p.from + by, to: p.to + by })),
    };
  }
  const startMs = cand.startMs,
    endMs = cand.endMs;
  const clip = (p) => ({ from: Math.max(p.from, startMs), to: Math.min(p.to, endMs) });
  return { startMs, endMs, pauses: (prev.pauses || []).map(clip).filter((p) => p.to > p.from) };
}
/* plan vs actual per planned block (raw record for the archive). blocks: plan items of ONE day
   {key,taskId,title,cat,s,e,os,oe,moved,extra,done}; list: that day's work sessions. */
function tlBlockRecs(blocks, list, now) {
  const B = [...blocks].sort((a, b) => a.s - b.s),
    kept = list.filter(tlKeep),
    by = tlAssign(B, kept),
    pad2 = (n) => String(n).padStart(2, "0");
  const st = new Map(
    B.map((b) => {
      const es = by.get(b.key) || [];
      return [
        b.key,
        {
          es,
          first: es.length ? Math.min(...es.map((e) => e.startMs)) : null,
          last: es.length ? Math.max(...es.map((e) => e.endMs)) : null,
        },
      ];
    }),
  );
  const sp = tlDelaySplit(B.map((b) => ({ key: b.key, s: b.s, first: st.get(b.key).first, last: st.get(b.key).last })));
  return B.map((b) => {
    const z = st.get(b.key),
      d = sp.get(b.key),
      pm = Math.round((b.e - b.s) / 6e4),
      w = z.es.reduce((m, e) => m + tlMinutes(e), 0),
      dt = new Date(b.s);
    return {
      key: b.key,
      day: dt.getFullYear() + "-" + pad2(dt.getMonth() + 1) + "-" + pad2(dt.getDate()),
      taskId: b.taskId || "",
      title: b.title || "",
      cat: b.cat || "",
      calStart: b.os ?? b.s,
      calEnd: b.oe ?? b.e,
      planStart: b.s,
      planEnd: b.e,
      moved: !!b.moved,
      extra: !!b.extra,
      done: !!b.done,
      plannedMin: pm,
      sessions: z.es.map((e) => e.id).filter(Boolean),
      firstStart: z.first,
      lastEnd: z.last,
      workedMin: w,
      pauseMin: z.es.reduce((m, e) => m + tlPauseMin(e), 0),
      delayMin: d ? d.delay : null,
      carriedMin: d ? d.inh : null,
      carriedFrom: d ? d.from : null,
      ownMin: d ? d.own : null,
      lateOwn: !!(d && d.own >= TL_LATE_MIN),
      early: !!(d && d.delay <= -1),
      durDeltaMin: z.first == null ? null : w - pm,
      status:
        z.first != null
          ? "worked"
          : b.done
            ? "done without log"
            : b.e < now
              ? "missed"
              : b.s > now
                ? "upcoming"
                : "open",
    };
  });
}
/* the blocks to calculate for one day. A past day: the saved plan wins, blocks that vanished since stay in,
   new ones are added */
function tlFrozen(prev, live, day, todayStr) {
  if (day >= todayStr) return live;
  const L = new Map(live.map((b) => [b.key, b])),
    P = (prev || []).filter((p) => p.day === day),
    K = new Set(P.map((p) => p.key));
  const back = (p) => ({
    key: p.key,
    taskId: p.taskId,
    title: p.title,
    cat: p.cat,
    s: p.planStart,
    e: p.planEnd,
    os: p.calStart,
    oe: p.calEnd,
    moved: p.moved,
    extra: p.extra,
    done: L.has(p.key) ? L.get(p.key).done : !!p.done || p.status === "done without log",
  });
  return [...P.map(back), ...live.filter((b) => !K.has(b.key))];
}
/* archive merge for block records: plan fields of a past day are frozen once saved, actuals are recomputed */
function tlBlockMerge(prev, live, todayStr) {
  const L = new Map(live.map((r) => [r.key, r])),
    out = [];
  for (const p of prev || []) {
    const l = L.get(p.key);
    /* gone from today or later: it was moved or removed. Events may simply not be loaded yet */
    if (!l) {
      if (p.day < todayStr || String(p.key).startsWith("e:")) out.push(p);
      continue;
    }
    L.delete(p.key);
    out.push(
      p.day < todayStr
        ? {
            ...l,
            calStart: p.calStart,
            calEnd: p.calEnd,
            planStart: p.planStart,
            planEnd: p.planEnd,
            moved: p.moved,
            extra: p.extra,
            plannedMin: p.plannedMin,
            title: p.title || l.title,
            task: p.task || l.task,
            part: p.part || l.part,
          }
        : l,
    );
  }
  for (const l of L.values()) out.push(l);
  return out.sort((a, b) => a.planStart - b.planStart || String(a.key).localeCompare(String(b.key)));
}
/* ---- time fields (F6): typed text to values, and the rules of Start · Duration · End.
   Times are minutes of the day; an end may be 1440 (24:00). Dates are "yyyy-mm-dd". ---- */
/* 9, 930, 9.30, 9:30, 9h30; "24:00" only as an end. null when it is not a time */
function tfTime(text, isEnd) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s*(uhr|h)$/, "");
  const m = /^(\d{1,2})(?:\s*[:.,h]\s*(\d{2}))?$/.exec(t) || /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m) return null;
  const h = +m[1],
    mi = +(m[2] || 0);
  if (mi > 59 || h > 24) return null;
  if (h === 24) return isEnd && !mi ? 1440 : null;
  return h * 60 + mi;
}
/* 90, 1,5, 1h30, 1:40, 2h, 45 min, 2 Std; minutes, 0 when not understood. Up to 10 alone means hours */
function parseDur(t) {
  t = String(t || "")
    .toLowerCase()
    .replace(/,/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  let m = /^(\d{1,2}):(\d{1,2})$/.exec(t) || /^(\d+)h(\d{1,2})$/.exec(t);
  if (m) return +m[1] * 60 + +m[2];
  if ((m = /^(\d+(?:\.\d+)?)$/.exec(t))) {
    const v = +m[1];
    return Math.round(v <= 10 ? v * 60 : v);
  }
  const h = t.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|std|stunde|stunden)\b/);
  const mm = t.match(/(\d+)\s*(m|min|mins|minute|minutes|minuten)\b/);
  let tot = (h ? +h[1] * 60 : 0) + (mm ? +mm[1] : 0);
  if (h && !mm) {
    const tail = t.slice(h.index + h[0].length).match(/^\s*(\d{1,2})\b/);
    if (tail) tot += +tail[1];
  }
  return h || mm ? Math.round(tot) : 0;
}
/* 7.1. or 07.01.2027. Without a year: the next such day from today, with past the last one up to today */
function tfDate(text, today, past) {
  const t = String(text || "").trim(),
    iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const make = (y, m, d) => {
    const x = new Date(y, m - 1, d);
    return x.getMonth() === m - 1 && x.getDate() === d ? tlDay(+x) : null;
  };
  if (iso) return make(+iso[1], +iso[2], +iso[3]);
  const g = /^(\d{1,2})\s*[.\/\- ]\s*(\d{1,2})(?:\s*[.\/\- ]\s*(\d{4}|\d{2})?)?$/.exec(t);
  if (!g) return null;
  if (g[3]) return make(g[3].length < 3 ? 2000 + +g[3] : +g[3], +g[2], +g[1]);
  const now = +today.slice(0, 4),
    step = past ? -1 : 1;
  for (let y = now; Math.abs(y - now) <= 8; y += step) {
    const k = make(y, +g[2], +g[1]);
    if (k && (past ? k <= today : k >= today)) return k;
  }
  return null;
}
const tfMod = (m) => ((m % 1440) + 1440) % 1440;
const tfHM = (m) =>
  m === 1440
    ? "24:00"
    : String(Math.floor(tfMod(m) / 60)).padStart(2, "0") + ":" + String(tfMod(m) % 60).padStart(2, "0");
const tfLen = (m) => Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
/* state of one row: v values, src "" (empty) | "user" (typed) | "calc" | "est" (suggested), raw: unreadable text */
const tfNew = () => ({ date: "", v: { s: null, d: null, e: null }, src: { date: "", s: "", d: "", e: "" }, raw: {} });
/* typed values are never changed; empty and suggested ones are worked out again. est: estimate in minutes */
function tfCalc(st, est) {
  const v = st.v,
    src = st.src;
  for (const k of ["s", "d", "e"])
    if (src[k] !== "user") {
      v[k] = null;
      src[k] = "";
    }
  const typed = ["s", "d", "e"].filter((k) => src[k] === "user" && v[k] != null).length;
  if (est > 0 && !src.d && typed < 2) {
    v.d = Math.min(est, 1440);
    src.d = "est";
  }
  const has = (k) => v[k] != null,
    put = (k, m) => {
      v[k] = m;
      src[k] = "calc";
    };
  if (has("s") && has("d") && !src.e) put("e", v.s + v.d === 1440 ? 1440 : tfMod(v.s + v.d));
  else if (has("e") && has("d") && !src.s) put("s", tfMod(v.e - v.d));
  else if (has("s") && has("e") && !src.d) put("d", tfMod(v.e - v.s) || 1440);
  return st;
}
const tfClash = (st) =>
  ["s", "d", "e"].every((k) => st.src[k] === "user" && st.v[k] != null) && tfMod(st.v.e - st.v.s) !== st.v.d % 1440;
/* one click on a way out of a clash: that field follows from the other two */
function tfFix(st, k, est) {
  st.src[k] = "";
  return tfCalc(st, est);
}
/* a length button: with start and end typed the end gives way */
function tfPickLen(st, m, est) {
  st.v.d = m;
  st.src.d = "user";
  delete st.raw.d;
  if (st.src.s === "user" && st.src.e === "user") st.src.e = "";
  return tfCalc(st, est);
}
/* "End at deadline": the end is set, the start follows; a worked-out length is kept */
function tfDue(st, date, end, est) {
  st.date = date;
  st.src.date = "user";
  delete st.raw.date;
  delete st.raw.e;
  st.v.e = end;
  st.src.e = "user";
  st.src.s = "";
  delete st.raw.s;
  if (st.src.d === "calc") st.src.d = "user";
  return tfCalc(st, est);
}
/* arrow keys: a time by 15 minutes (5 with Shift), a length too but never under 5 */
function tfStep(st, k, up, fine, est) {
  const n = (fine ? 5 : 15) * (up ? 1 : -1),
    at = st.v[k] ?? (k === "d" ? 60 : 540),
    m = st.v[k] == null ? at : at + n;
  st.v[k] = k === "d" ? Math.min(1440, Math.max(5, m)) : k === "e" && tfMod(m) === 0 ? 1440 : tfMod(m);
  st.src[k] = "user";
  delete st.raw[k];
  const o = k === "s" ? "e" : "s";
  if (k !== "d" && st.src[o] === "user" && st.src.d === "user") st.src[o] = "";
  return tfCalc(st, est);
}
/* the day for a typed time without a date: today, or tomorrow (logged time: yesterday) if it does not fit now */
function tfDayGuess(st, now, past) {
  if (st.src.date === "user" || st.raw.date) return st;
  const t = ["s", "e"].some((k) => st.src[k] === "user" && st.v[k] != null),
    at = st.v.s ?? st.v.e;
  if (!t) {
    st.date = "";
    st.src.date = "";
    return st;
  }
  const d = new Date(now),
    min = d.getHours() * 60 + d.getMinutes(),
    off = past ? (at > min ? -1 : 0) : at < min ? 1 : 0;
  d.setDate(d.getDate() + off);
  st.date = tlDay(+d);
  st.src.date = "calc";
  return st;
}
/* ---- model of one day on the Time tab: everything it shows, worked out from data alone ---- */
/* the running timer as an entry that ends now (or when it was paused); null when it is not on that day */
function tlRunEntry(t, now, from, to) {
  if (!t || t.startMs >= to || (t.pausedAt || now) <= from) return null;
  return {
    id: "_run",
    taskId: t.taskId,
    title: t.title,
    startMs: t.startMs,
    endMs: t.pausedAt || now,
    pauses: t.pauses || [],
    eventKey: t.eventKey || "",
    cat: t.cat || "",
    blockKey: t.blockKey || "",
    running: true,
  };
}
/* rows for things that overlap: each gets the first row that is free at its start */
function tlLanes(list) {
  const rows = [];
  return {
    items: list.map((x) => {
      let r = 0;
      while (rows[r] != null && rows[r] > x.s) r++;
      rows[r] = x.e;
      return { ...x, row: r };
    }),
    n: Math.max(1, rows.length),
  };
}
/* for every block: its sessions, when work started and ended, and the start delay split */
function tlBlockStats(blocks, acts, now) {
  const byBlk = tlAssign(blocks, acts);
  const out = new Map(
    blocks.map((b) => {
      const es = byBlk.get(b.key) || [];
      const first = es.length ? Math.min(...es.map((e) => e.startMs)) : null,
        last = es.length ? Math.max(...es.map((e) => e.endMs)) : null;
      const delay = first == null ? null : Math.round((first - b.s) / 6e4);
      return [b.key, { es, first, last, delay, act: tlSum(es), missed: first == null && b.e < now && !b.done }];
    }),
  );
  const split = tlDelaySplit(blocks.map((b) => ({ ...out.get(b.key), key: b.key, s: b.s })));
  for (const b of blocks) {
    const d = split.get(b.key);
    Object.assign(out.get(b.key), { inh: d ? d.inh : 0, own: d ? d.own : null, from: d ? d.from : null });
  }
  return out;
}
/* the sessions of a day. A session belongs to the day it started on, as in the weeks, reports and goals, so that one over
   midnight counts once; or to the block of this day it was started for, a little before midnight */
function tlDayActs(list, plan, d0, d1) {
  const keys = new Set(plan.filter((x) => x.s >= d0).map((x) => x.key));
  const begins = (e) => e.startMs >= d0 || (e.endMs > d0 && !!e.blockKey && keys.has(e.blockKey));
  return list.filter((e) => e.startMs < d1 && begins(e));
}
const tlBlockMin = (b) => Math.round((b.e - b.s) / 6e4);
/* the figures above the timeline. own: the sessions of the day, acts: all that touch it,
   cut: up to when the plan counts as "so far" */
function tlDayKpis(blocks, stats, own, acts, cut) {
  const soFar = blocks.filter((b) => b.s < cut).map((b) => ({ s: b.s, e: Math.min(b.e, cut) }));
  const z = blocks.map((b) => stats.get(b.key)),
    late = z.filter((x) => x.own != null && x.own >= TL_LATE_MIN);
  return {
    planned: blocks.reduce((m, b) => m + tlBlockMin(b), 0),
    plannedSoFar: soFar.reduce((m, b) => m + tlBlockMin(b), 0),
    actual: tlSum(own),
    onPlan: tlOverlapMin(soFar, acts),
    pauses: own.reduce((m, e) => m + tlPauseMin(e), 0),
    late: late.length,
    lateAvg: late.length ? Math.round(late.reduce((m, x) => m + x.own, 0) / late.length) : 0,
    early: z.filter((x) => x.delay != null && x.delay <= -1).length,
    carried: z.reduce((m, x) => m + (x.inh || 0), 0),
    missed: z.filter((x) => x.missed).length,
  };
}
/* day: a Date on the day. plan: the day's blocks and events (tlPlanItems), entries: all logged sessions,
   timer: the running timer or null, hours: the stored working hours */
function timeModel(day, { now, plan, entries, timer, hours }) {
  const from = new Date(day);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  const d0 = from.getTime(),
    d1 = to.getTime();
  const ents = entries.filter((e) => e.startMs < d1 && e.endMs > d0 && tlKeep(e)).sort((a, b) => a.startMs - b.startMs);
  const run = tlRunEntry(timer, now, d0, d1),
    acts = run ? [...ents, run] : ents,
    own = tlDayActs(acts, plan, d0, d1);
  const worked = (x) => x.kind === "event" && own.some((e) => e.eventKey === x.key);
  /* blocks: planned task blocks, and events that have logged time */
  const blocks = [...plan.filter((x) => x.kind === "task"), ...plan.filter(worked)].sort((a, b) => a.s - b.s);
  const stats = tlBlockStats(blocks, own, now),
    isToday = tlDay(d0) === tlDay(now);
  const cut = isToday ? now : d1 <= now ? d1 : d0;
  return {
    day: from,
    d0,
    d1,
    now,
    isToday,
    plan,
    blocks,
    stats,
    ents,
    /* the work log: the logged sessions that began on this day */
    log: own.filter((e) => !e.running),
    run,
    acts,
    runBlockKey: run ? timer.blockKey : "",
    lanes: tlLanes(plan.filter((x) => x.kind !== "multi")),
    multi: plan.filter((x) => x.kind === "multi"),
    gaps: tlGaps(acts, 10, 180),
    kpis: { ...tlDayKpis(blocks, stats, own, acts, cut), outside: tlOutsideMin(own, hours) },
  };
}
/*TL-CORE-END*/
