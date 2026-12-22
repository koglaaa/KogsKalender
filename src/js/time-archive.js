/* ---- Time tab, archive view: folders on the left, the report of the chosen period on the right ---- */
/* Year > quarter > month > week numbers of the stored weeks and of the current week */
function tlArchTree(weeks) {
  const tree = new Map();
  const slot = (map, key, make) => map.get(key) || map.set(key, make()).get(key);
  for (const w of weeks) {
    const rg = tlChunkRange("w", w);
    for (let d = rg.from; d < rg.to; d += 864e5) {
      const x = new Date(d),
        m = x.getMonth();
      const quarters = slot(tree, x.getFullYear(), () => new Map()),
        months = slot(quarters, Math.floor(m / 3) + 1, () => new Map());
      slot(months, m, () => new Set()).add(w);
    }
  }
  return tree;
}
/* net minutes of the listed sessions in a period, filter applied */
function tlArchSum(all, sel) {
  const rg = tlSelRange(sel);
  return all
    .filter((e) => !e.removed && e.startMs >= rg.from && e.startMs < rg.to && tlArchMatch(e))
    .reduce((m, e) => m + (e.net || 0), 0);
}
/* the folders around the chosen period are open */
function tlArchAutoOpen() {
  const d = new Date(tlSelRange(tlArchSel).from),
    rank = { y: 0, q: 1, m: 2, w: 3 },
    chosen = rank[tlArchSel.split(":")[0]];
  const around = [
    "y:" + d.getFullYear(),
    "q:" + d.getFullYear() + "-Q" + (Math.floor(d.getMonth() / 3) + 1),
    "m:" + tlMonthKey(+d),
  ];
  for (const o of around) if (rank[o.split(":")[0]] <= chosen) tlArchOpen.add(o);
}
function tlFolderHtml(all, sel, label, depth, kids) {
  const open = tlArchOpen.has(sel),
    n = tlArchSum(all, sel);
  return `<div class="arN d${depth}"><button type="button" class="arI${sel === tlArchSel ? " on" : ""}" data-tlgo="asel" data-v="${esc(sel)}">${kids != null ? `<span class="arTw${open ? " open" : ""}" data-tlgo="atog" data-v="${esc(sel)}" aria-label="${open ? "Close" : "Open"} folder">▸</span>` : `<span class="arTw leaf">·</span>`}<span class="arL">${esc(label)}</span><small>${n ? tlFmt(n) : "–"}</small></button>${kids != null && open ? kids() : ""}</div>`;
}
const tlDayMonth = (d) => d.getDate() + "." + (d.getMonth() + 1) + ".";
function tlWeekFolderHtml(all, w) {
  const rg = tlChunkRange("w", w);
  const span = tlDayMonth(new Date(rg.from)) + "–" + tlDayMonth(addDays(new Date(rg.to), -1));
  return tlFolderHtml(all, "w:" + w, "Week " + +w.split("-W")[1] + " · " + span, 3, null);
}
const tlNewestFirst = (map) => [...map.keys()].sort((a, b) => b - a);
function tlMonthsHtml(all, y, months) {
  return tlNewestFirst(months)
    .map((m) =>
      tlFolderHtml(all, "m:" + y + "-" + String(m + 1).padStart(2, "0"), MONL[m], 2, () =>
        [...months.get(m)]
          .sort()
          .reverse()
          .map((w) => tlWeekFolderHtml(all, w))
          .join(""),
      ),
    )
    .join("");
}
function tlQuartersHtml(all, y, quarters) {
  return tlNewestFirst(quarters)
    .map((q) => tlFolderHtml(all, "q:" + y + "-Q" + q, QN[q - 1], 1, () => tlMonthsHtml(all, y, quarters.get(q))))
    .join("");
}
function tlFoldersHtml(all, tree) {
  return tlNewestFirst(tree)
    .map((y) => tlFolderHtml(all, "y:" + y, String(y), 0, () => tlQuartersHtml(all, y, tree.get(y))))
    .join("");
}
/* true when the saved month, quarter or year file no longer matches its weeks */
function tlArchBehind(copy, fromWeeks, kept) {
  if (!copy) return fromWeeks.length > 0;
  const live = fromWeeks.filter((e) => !e.removed);
  const net = live.reduce((m, e) => m + (e.net || 0), 0);
  const ids = (l) => JSON.stringify(l.map((e) => e.id).sort());
  return (copy.net || 0) !== net || ids(live) !== ids(kept);
}
/* the sessions of the chosen period: from its saved file, else from the weeks */
function tlArchReport(all) {
  const [kind, key] = tlArchSel.split(":"),
    range = tlSelRange(tlArchSel);
  const copy = kind !== "w" ? tlArch.get("_ar_" + kind + "_" + key) : null,
    fromWeeks = all.filter((e) => e.startMs >= range.from && e.startMs < range.to);
  const inSel = copy ? copy.entries || [] : fromWeeks,
    kept = inSel.filter((e) => !e.removed),
    ok = kept.filter(tlArchMatch);
  return {
    kind,
    key,
    copy,
    ok,
    gone: inSel.filter((e) => e.removed && tlArchMatch(e)),
    saved: kind === "w" ? tlArch.get("_ar_w_" + key) : copy,
    weeksNet: fromWeeks.filter((e) => !e.removed).reduce((m, e) => m + (e.net || 0), 0),
    behind: kind !== "w" && tlArchBehind(copy, fromWeeks, kept),
    net: ok.reduce((m, e) => m + (e.net || 0), 0),
    groups: tlTaskGroups(ok, (e) => ({ task: e.task, part: e.part })),
  };
}
/* the columns of a year or quarter table: its months */
function tlSubPeriods(kind, key) {
  if (kind === "y") return MON.map((name, m) => ["m:" + key + "-" + String(m + 1).padStart(2, "0"), name]);
  const [y, q] = key.split("-Q").map(Number);
  return [0, 1, 2].map((i) => {
    const m = (q - 1) * 3 + i;
    return ["m:" + y + "-" + String(m + 1).padStart(2, "0"), MONL[m]];
  });
}
const tlWithin = (sel) => {
  const r = tlSelRange(sel);
  return (e) => e.startMs >= r.from && e.startMs < r.to;
};
/* summary of a year or quarter: tasks by month */
function tlSummaryHtml(all, r) {
  const used = tlSubPeriods(r.kind, r.key).filter(([s]) => r.ok.some(tlWithin(s)));
  const cell = (g, s) => {
    const n = g.sessions.filter(tlWithin(s)).reduce((m, e) => m + (e.net || 0), 0);
    return n ? tlFmt(n) : "";
  };
  const heads = used
    .map(
      ([s, l]) =>
        `<th class="num"><button type="button" class="linkb" data-tlgo="asel" data-v="${s}">${l}</button></th>`,
    )
    .join("");
  const rows = r.groups
    .map(
      (g) =>
        `<tr><td><b>${esc(g.task)}</b></td><td class="num">${g.sessions.length}</td>${used.map(([s]) => `<td class="num">${cell(g, s)}</td>`).join("")}<td class="num"><b>${tlFmt(g.net)}</b></td><td class="num muted">${tlDecimal(g.net)}</td></tr>`,
    )
    .join("");
  const totals = used.map(([s]) => `<td class="num">${tlFmt(tlArchSum(all, s))}</td>`).join("");
  return `<table class="tlEnt arSum"><thead><tr><th>Task</th><th class="num">Sessions</th>${heads}<th class="num">Total</th><th class="num">Hours</th></tr></thead><tbody>${rows}
   <tr class="tlTot"><td>Total</td><td class="num">${r.ok.length}</td>${totals}<td class="num"><b>${tlFmt(r.net)}</b></td><td class="num">${tlDecimal(r.net)}</td></tr></tbody></table>`;
}
const tlArchSessionRow = (e, i) =>
  `<tr><td class="tnum">${i + 1}. ${esc(dshort(new Date(e.startMs)))}</td><td class="tnum">${tlSpan(e.startMs, e.endMs)}</td><td>${esc(e.part || "")}</td><td>${esc(e.activity || "")}</td><td class="muted">${esc(e.note || "")}</td><td class="num muted">${tlPauseMin(e) ? tlFmt(tlPauseMin(e)) : ""}</td><td class="num">${tlFmt(tlMinutes(e))}</td><td></td></tr>`;
/* every session of a week or month, by task */
function tlSessionsHtml(r) {
  const rows = r.groups
    .map(
      (g) =>
        `<tr class="tlGrp"><td colspan="5"><b>${esc(g.task)}</b> <small>${g.sessions.length} session${g.sessions.length === 1 ? "" : "s"}</small></td><td class="num muted">${g.pause ? tlFmt(g.pause) : ""}</td><td class="num"><b>${tlFmt(g.net)}</b></td><td class="num muted">${tlDecimal(g.net)}</td></tr>` +
        g.sessions.map(tlArchSessionRow).join(""),
    )
    .join("");
  return `<table class="tlEnt"><thead><tr><th>Session</th><th>Time</th><th>Part / course</th><th>Activity</th><th>Note</th><th class="num">Pause</th><th class="num">Net</th><th class="num">Hours</th></tr></thead><tbody>${rows}<tr class="tlTot"><td colspan="6">Total</td><td class="num"><b>${tlFmt(r.net)}</b></td><td class="num">${tlDecimal(r.net)}</td></tr></tbody></table>`;
}
function tlArchBodyHtml(all, r, filtered) {
  if (!r.ok.length)
    return `<div class="tlEmpty">${filtered ? "Nothing matches the filter in this period." : "Nothing logged in this period."}</div>`;
  return r.kind === "y" || r.kind === "q" ? tlSummaryHtml(all, r) : tlSessionsHtml(r);
}
function tlArchKpisHtml(r, filtered) {
  const weekend = tlWeekendMin(r.ok),
    outside = tlOutside(r.ok),
    days = new Set(r.ok.map((e) => tlDay(e.startMs))).size,
    limit = r.kind === "w" && !filtered;
  const kpi = (l, v, sub, cls) => tlKpi(l, v, sub, cls);
  return `${kpi("Total", tlFmt(r.net), tlDecimal(r.net) + " h")}${kpi("Sessions", String(r.ok.length), days ? days + " day" + (days === 1 ? "" : "s") : "")}${kpi("Tasks", String(r.groups.length))}${kpi("Weekend", tlFmt(weekend), limit ? "max 3:00" : "", limit && weekend > TL_WEEKEND_LIMIT ? "bad" : "")}${kpi("Outside hours", tlFmt(outside), "", outside ? "bad" : "")}`;
}
function tlBehindHtml(r) {
  if (!r.behind) return "";
  const why = r.copy
    ? "This saved file is behind the weekly files (weeks: " +
      tlFmt(r.weeksNet) +
      ", file: " +
      tlFmt(r.copy.net || 0) +
      ")."
    : "Not saved as a file yet. Shown from the weekly files.";
  return `<div class="arBehind">${why} <button type="button" class="tb pri" data-tlgo="save">Save logs</button></div>`;
}
const tlGoneRow = (e) =>
  `<tr><td>${esc(dshort(new Date(e.startMs)))} ${tlSpan(e.startMs, e.endMs)}</td><td>${esc(e.task)}${e.part ? " › " + esc(e.part) : ""}</td><td class="num">${tlFmt(e.net || 0)}</td><td class="muted">deleted ${esc(dshort(new Date(e.removed)))}</td><td class="num noprint"><button type="button" class="tb" data-tlgo="arestore" data-k="${esc(e.id)}">Restore</button></td></tr>`;
const tlGoneHtml = (gone) =>
  gone.length
    ? `<h4 class="arGone">Deleted entries · kept in the archive</h4><table class="tlEnt arGoneT"><tbody>${gone.map(tlGoneRow).join("")}</tbody></table>`
    : "";
function tlReportHtml(all, filtered) {
  const r = tlArchReport(all);
  const saved = r.saved?.updated
    ? `<small>saved ${esc(dshort(new Date(r.saved.updated)))} ${hm(new Date(r.saved.updated))}</small>`
    : "";
  return `<section class="pn arRep" data-fit><div class="pnh">${esc(tlSelLabel(tlArchSel))}${saved}<span class="pnr noprint"><input type="search" id="arF" class="arF" value="${esc(tlArchFilter)}" placeholder="Course or part" aria-label="Course or part contains" autocomplete="off"><button type="button" class="tb" data-tlgo="aprint">Print</button><button type="button" class="tb pri" data-tlgo="acsv">CSV</button></span></div>
  <div class="pnb"><div class="kpis arK">${tlArchKpisHtml(r, filtered)}</div>
  ${filtered ? `<p class="print-only">Only course or part containing “${esc(tlArchFilter.trim())}”.</p>` : ""}
  ${tlBehindHtml(r)}
  ${tlArchBodyHtml(all, r, filtered)}
  ${tlGoneHtml(r.gone)}
  <p class="sig print-only">Signature: ______________________ &nbsp; Date: ____________</p></div></section>`;
}
function renderArchiveView(el) {
  const all = tlArchAll(),
    now = Date.now();
  if (!tlArchSel) tlArchSel = "w:" + tlWeekKey(now);
  const weeks = new Set([...tlArch.keys()].filter((k) => k.startsWith("_ar_w_")).map((k) => k.slice(6)));
  weeks.add(tlWeekKey(now));
  const filtered = !!tlArchNeedle();
  tlArchAutoOpen();
  const folders = tlFoldersHtml(all, tlArchTree(weeks));
  el.innerHTML = `<div class="tlTop">${tlViewSeg()}<h2>Archive</h2><span class="muted">Weekly files save automatically. Save logs cleans up and copies the sessions into the monthly, quarterly and yearly files.</span><span class="pnr"><button type="button" class="tb pri" data-tlgo="save">Save logs</button></span></div>${tlDiskBar()}
 <div class="arGrid"><section class="pn" data-fit><div class="pnh">Folders<small>net hours${filtered ? " · filtered" : ""}</small></div><div class="pnb arList">${folders}</div></section>
 ${tlReportHtml(all, filtered)}</div>`;
  fitPanes(el);
}
