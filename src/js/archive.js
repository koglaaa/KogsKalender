/* ---- S2 + S4: hours report, review queue, CSV, print (Stundenliste) ---- */
function tlCandidates() {
  const now = Date.now(),
    out = [];
  for (const it of items.values()) {
    if (!it.plan?.start || !it.plan?.end) continue;
    const s = parseDT(it.plan.start).getTime(),
      e = parseDT(it.plan.end).getTime();
    if (!(e > s) || e > now || now - e > 14 * 864e5) continue;
    out.push({ id: it.id, title: it.title || "", startMs: s, endMs: e, key: it.id + "|" + it.plan.start });
  }
  return out.sort((a, b) => b.startMs - a.startMs);
}
async function tlReviewSet(key, on) {
  const next = on ? [...tlDismissed, key] : [...tlDismissed].filter((k) => k !== key);
  await col.doc("_review").set({ dismissed: next });
}
function tlActFor(t) {
  t = String(t || "").toLowerCase();
  return /korrekt|korrig|correct|grading|noten/.test(t)
    ? "Correction"
    : /session|einheit|tutorium|unterricht/.test(t)
      ? "Session"
      : /admin|mail|organis/.test(t)
        ? "Admin"
        : /lesen|reading|study|lernen/.test(t)
          ? "Study"
          : TL_ACTS[0];
}
function tlInfo(e) {
  const it = items.get(e.taskId),
    par = it && it.parent ? items.get(it.parent) : null;
  if (par) {
    const pt = par.title || "",
      ct = it.title || "";
    let part = ct.startsWith(pt) ? ct.slice(pt.length).replace(/^[\s–\-:›|]+/, "") : ct;
    return { task: pt, part: part || ct };
  }
  if (it) return { task: it.title || "", part: e.course || "" };
  const tt = (e.title || "").split(" › ");
  return tt.length > 1
    ? { task: tt[0], part: tt.slice(1).join(" › ") }
    : { task: e.title || "General work", part: e.course || "" };
}
/* archive: entries are stored once, in one doc per ISO week (_ar_w_YYYY-Www, readable on its own).
   Month, quarter and year are built from the weeks, shown as folders Year › Quarter › Month › Week. */
let tlArch = new Map(),
  tlArchT = 0,
  tlView = "day",
  tlArchSel = null,
  tlArchOpen = new Set(),
  tlArchFilter = "";
/* tlSaving > 0 while Save logs or its Undo runs: the automatic weekly save waits */
let tlSaving = 0;
function tlArchSoon() {
  clearTimeout(tlArchT);
  tlArchT = setTimeout(() => {
    if (tlSaving) return tlArchSoon();
    tlArchSync().catch((e) => console.error(e));
  }, 3000);
}
function tlArchRec(e) {
  const k = tlInfo(e);
  return {
    id: e.id,
    startMs: e.startMs,
    endMs: e.endMs,
    pauses: tlPz(e).map((p) => ({ from: p.from, to: p.to })),
    taskId: e.taskId || "",
    task: k.task || "General work",
    part: k.part || "",
    cat: items.get(e.taskId)?.cat || e.cat || "",
    eventKey: e.eventKey || "",
    activity: e.activity || "",
    note: e.note || "",
    source: e.source || "",
    blockKey: e.blockKey || "",
    net: tlMinutes(e),
    pauseMin: tlPauseMin(e),
    created: e.created || null,
    edited: e.edited || null,
  };
}
/* plan vs actual for one ISO week, day by day up to today: task blocks (with delay split) + calendar events */
function tlWeekPlan(key, now, prev) {
  const rg = tlChunkRange("w", key),
    blocks = [],
    events = [],
    all = [...tlMap.values()];
  for (let d = new Date(rg.from); +d < rg.to && +d <= now; d = addDays(d, 1)) {
    const d0 = +d,
      d1 = +addDays(d, 1),
      plan = tlPlanItems(d),
      dayE = all.filter((e) => e.startMs < d1 && e.endMs > d0),
      tasks = plan.filter((x) => x.kind === "task" || (x.kind === "event" && dayE.some((e) => e.eventKey === x.key)));
    const recs = tlBlockRecs(tlFrozen(prev, tasks, tlDay(d0), tlDay(now)), dayE, now);
    for (const r of recs) {
      r.kind = r.key.startsWith("e:") ? "event" : "task";
      const k = r.taskId ? tlInfo({ taskId: r.taskId, title: r.title, course: "" }) : { task: r.title, part: "" };
      r.task = k.task || r.title;
      r.part = k.part || "";
      r.carriedFromTitle = r.carriedFrom ? recs.find((x) => x.key === r.carriedFrom)?.title || "" : "";
      blocks.push(r);
    }
    for (const x of plan)
      if (x.kind !== "task")
        events.push({
          key: x.key,
          day: tlDay(d0),
          kind: x.kind,
          title: x.title || "",
          cat: x.cat || "",
          start: x.s,
          end: x.e,
          muted: !!x.muted,
        });
  }
  return { blocks, events };
}
function tlChunkRange(kind, key) {
  if (kind === "m") {
    const [y, m] = key.split("-").map(Number);
    return { from: new Date(y, m - 1, 1).getTime(), to: new Date(y, m, 1).getTime() };
  }
  const [y, w] = key.split("-W").map(Number),
    j4 = new Date(y, 0, 4),
    mon = new Date(y, 0, 4 - ((j4.getDay() + 6) % 7) + (w - 1) * 7);
  return { from: mon.getTime(), to: addDays(mon, 7).getTime() };
}
const TL_LV = { w: "week", m: "month", q: "quarter", y: "year" };
/* Calendar events are kept in the week documents only, the blocks in weeks and months (size limit).
   Quarter and year take their blocks from the weeks. */
/* planned blocks of all stored weeks that start in [from,to); fresh: weeks just recomputed, not stored yet */
function tlBlocksIn(from, to, fresh) {
  const ids = [...new Set([...tlArch.keys(), ...(fresh ? fresh.keys() : [])])]
    .filter((id) => id.startsWith("_ar_w_"))
    .sort();
  const all = ids.flatMap((id) => (fresh?.get(id) || tlArch.get(id)).blocks || []);
  return all.filter((b) => b.planStart >= from && b.planStart < to).sort((a, b) => a.planStart - b.planStart);
}
/* short fingerprint of the blocks, for documents that do not store them */
function tlSig(v) {
  const s = JSON.stringify(v);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return s.length + ":" + (h >>> 0).toString(36);
}
/* did anything change that the CSV of this document is made of? */
function tlArchSame(old, lv, merged, pl) {
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b || []);
  if (!eq(merged, old.entries)) return false;
  if (lv === "w") return eq(pl.blocks, old.blocks) && eq(pl.events, old.events);
  return old.planSig && !old.blocks ? old.planSig === tlSig(pl.blocks) : eq(pl.blocks, old.blocks);
}
/* stored by an older version with more than is needed now */
const tlArchFat = (old, lv) => lv !== "w" && ("events" in old || (lv !== "m" && "blocks" in old));
/* what a document keeps of the plan */
const tlArchPlan = (lv, pl) =>
  lv === "w"
    ? { blocks: pl.blocks, events: pl.events }
    : lv === "m"
      ? { blocks: pl.blocks }
      : { planSig: tlSig(pl.blocks) };
async function tlArchWrite(entries, levels, purge) {
  const now = Date.now(),
    live = new Map(),
    out = [];
  for (const e of entries) {
    if (!tlKeep(e)) continue;
    const r = tlArchRec(e);
    for (const lv of levels) {
      const id = "_ar_" + lv + "_" + tlLvlKey(lv, e.startMs);
      if (!live.has(id)) live.set(id, []);
      live.get(id).push(r);
    }
  }
  /* ids that are still somewhere: existing entries and sessions merged into them */
  const alive = new Set(entries.filter(tlKeep).flatMap((e) => [e.id, ...(e.mergedFrom || [])]));
  const ids = new Set([...live.keys(), ...[...tlArch.keys()].filter((k) => levels.includes(k.slice(4, 5)))]);
  if (levels.includes("w")) ids.add("_ar_w_" + tlWeekKey(now));
  /* plan vs actual: computed per week first (frozen plan for past days), then copied into month/quarter/year */
  const todayStr = tlDay(now),
    wkPlan = new Map();
  for (const id of ids) {
    if (!id.startsWith("_ar_w_")) continue;
    const key = id.slice(6),
      old = tlArch.get(id) || {},
      lp = tlWeekPlan(key, now, old.blocks);
    const em = new Map((old.events || []).filter((x) => x.day < todayStr).map((x) => [x.key + "|" + x.day, x]));
    for (const x of lp.events) if (!(x.day < todayStr && em.has(x.key + "|" + x.day))) em.set(x.key + "|" + x.day, x);
    wkPlan.set(id, {
      blocks: tlBlockMerge(old.blocks, lp.blocks, todayStr),
      events: [...em.values()].sort((a, b) => a.start - b.start),
    });
  }
  /* a month, quarter or year with planned blocks but no logged time gets its archive too */
  const planned = tlBlocksIn(-Infinity, Infinity, wkPlan);
  for (const lv of levels)
    if (lv !== "w") for (const x of planned) ids.add("_ar_" + lv + "_" + tlLvlKey(lv, x.planStart));
  for (const id of [...ids].sort()) {
    const old = tlArch.get(id) || {},
      lv = id.slice(4, 5),
      key = id.slice(6),
      merged = tlArchMerge(old.entries || [], live.get(id) || [], now, purge, alive);
    const ok = merged.filter((e) => !e.removed),
      net = ok.reduce((m, e) => m + (e.net || 0), 0);
    const rg0 = tlSelRange(lv + ":" + key),
      pl = lv === "w" ? wkPlan.get(id) : { blocks: tlBlocksIn(rg0.from, rg0.to, wkPlan) };
    const same = tlArchSame(old, lv, merged, pl);
    if (!same || !old.updated || tlArchFat(old, lv)) {
      const by = new Map();
      for (const e of ok) {
        const t = e.task || "General work";
        const x = by.get(t) || { task: t, net: 0, sessions: 0 };
        x.net += e.net || 0;
        x.sessions++;
        by.set(t, x);
      }
      const rg = tlSelRange(lv + ":" + key),
        pb = pl.blocks,
        doc = {
          kind: TL_LV[lv],
          key,
          from: rg.from,
          to: rg.to,
          updated: now,
          net,
          sessions: ok.length,
          plan: {
            blocks: pb.length,
            plannedMin: pb.reduce((m, b) => m + (b.plannedMin || 0), 0),
            workedInBlocksMin: pb.reduce((m, b) => m + (b.workedMin || 0), 0),
            lateOwn: pb.filter((b) => b.lateOwn).length,
            early: pb.filter((b) => b.early).length,
            missed: pb.filter((b) => b.status === "missed").length,
            carriedMin: pb.reduce((m, b) => m + (b.carriedMin || 0), 0),
            ownDelayMin: pb.reduce((m, b) => m + Math.max(0, b.ownMin || 0), 0),
          },
          byTask: [...by.values()].sort((a, b) => b.net - a.net),
          entries: merged,
          ...tlArchPlan(lv, pl),
        };
      if (JSON.stringify(doc).length > 900000) {
        out.push({ id, lv, key, net, sessions: ok.length, skipped: true });
        continue;
      }
      await col.doc(id).set(doc);
      tlArch.set(id, doc);
    }
    if (live.has(id) || !same) out.push({ id, lv, key, net, sessions: ok.length, changed: !same });
  }
  return out;
}
async function tlArchSync() {
  if (!col || !loaded) return;
  const f = await tlArchWrite([...tlMap.values()], ["w"]);
  await tlDiskWrite(f).catch((e) => console.error(e));
  if (tlDisk.state === "ready" && archReady && !tlDisk.ensured) {
    tlDisk.ensured = true;
    diskEnsureAll().catch((e) => console.error(e));
  }
}
