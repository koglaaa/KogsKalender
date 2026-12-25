/* ---- one task row. Lines, Inbox and Cards draw the same HTML; the list's class decides what shows (CSS) ---- */
/* "today", "tomorrow", "yesterday" or "Mon 4.1.", with the year when it is not this one */
function relDayLabel(d) {
  const m = days(ymd(d));
  if (m === 0) return "today";
  if (m === 1) return "tomorrow";
  if (m === -1) return "yesterday";
  const year = d.getFullYear() !== today().getFullYear() ? String(d.getFullYear()).slice(2) : "";
  return WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + "." + year;
}
/* the deadline, long for cards and short for the one-line views */
function rowDueMeta(it) {
  if (!it.due) return [];
  const n = !it.done ? days(it.due) : 99,
    dc = n < 0 ? "late" : n <= 1 ? "soon" : "";
  const d = parse(it.due),
    rel = esc(relDayLabel(d));
  const long = it.done ? "Due " + rel : n < 0 ? "Overdue · " + rel : "Due " + rel;
  const short =
    n < 0
      ? -n + " d late"
      : n === 0
        ? "today"
        : n === 1
          ? "tomorrow"
          : WD[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".";
  return [
    `<span class="du ${dc}">${long}${it.time ? " " + esc(it.time) : ""}</span>`,
    `<span class="duc ${dc}"><span class="dpre">Due </span>${short}</span>`,
  ];
}
function rowBlockMeta(it) {
  if (!it.plan?.start) return [];
  const a = parseDT(it.plan.start),
    b = parseDT(it.plan.end);
  return [
    `<span class="planned">◷ ${it.due && ymd(a) === it.due ? "" : esc(relDayLabel(a)) + " "}${hm(a)}–${hm(b)}</span>`,
    `<span class="plc">Scheduled ${WD[a.getDay()]} ${a.getDate()}.${a.getMonth() + 1}. ${hm(a)}</span>`,
  ];
}
/* estimate, progress, time still to plan, repeat */
function rowEffortMeta(it) {
  const out = [];
  if (it.effort) out.push(`<span class="ef">${esc(effTxt(+it.effort))}</span>`);
  const prg = progHtml(it);
  if (prg) out.push(prg);
  if (tlUnplaced(it)) out.push(`<span class="tag warn">${tlFmt(tlUnplaced(it))} to plan</span>`);
  if (it.repeat && REP[it.repeat]) out.push(`<span class="tag">${REP[it.repeat]}</span>`);
  if (it.flexible) out.push(`<span class="tag">flexible</span>`);
  return out;
}
/* a block that ends after the deadline */
function rowLateBlockMeta(it) {
  if (it.done || !it.due || !it.plan?.end) return [];
  const dl = it.time ? parseDT(it.due + "T" + it.time) : addDays(parse(it.due), 1),
    over = Math.round((parseDT(it.plan.end) - dl) / 6e4);
  if (!(over > 0)) return [];
  return [
    `<button type="button" class="tag late tagb" data-plan="${esc(it.id)}" title="Move the block before the deadline">ends ${esc(over >= 1440 ? Math.round(over / 1440) + " d" : effTxt(over))} after deadline · Move</button>`,
  ];
}
/* open, without a block, due within three days and not a trifle */
function rowNeedsBlock(it) {
  if (it.done || it.plan || allSplit(it) || !it.due) return false;
  const n = days(it.due);
  return n >= 0 && n <= 3 && (!+it.effort || +it.effort >= 30);
}
function rowWarnMeta(it) {
  const out = rowLateBlockMeta(it);
  if (!it.done && !it.plan && it.planGone)
    out.push(
      `<span class="tag warn" title="The linked block was deleted in Google Calendar">block removed in Google</span>`,
    );
  if (rowNeedsBlock(it)) {
    const n = days(it.due);
    out.push(`<span class="tag warn">not scheduled · due ${n === 0 ? "today" : n === 1 ? "in 1 day" : `in ${n} days`}</span>`);
  }
  return out;
}
const FOLD_ICON = (size) =>
  `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const foldTitle = (it) => (isFolded(it) ? "Show parts" : "Hide parts");
/* what the subtasks are called in counts */
const subWord = (subs) => (subs.some((s) => s.child) ? "parts" : "done");
/* the count of parts, the task a part belongs to and, without an own block, the next part's block */
function rowPartMeta(it, subs) {
  const out = [];
  if (subs.length)
    out.push(
      `<button type="button" class="pcnt" data-fold="${esc(it.id)}" title="${foldTitle(it)}">${subs.filter(subDone).length}/${subs.length} ${subWord(subs)}${FOLD_ICON(12)}</button>`,
    );
  const par = partOf(it);
  if (par) out.push(`<span class="tag part" title="Part of ${esc(par.title)}">↳ ${esc(par.title)}</span>`);
  if (!it.done && !it.plan && subs.some((s) => s.child)) out.push(...rowNextPartMeta(it));
  return out;
}
function rowNextPartMeta(it) {
  const out = [],
    nx = openPartPlans(it)[0];
  if (nx) {
    const a = parseDT(nx.plan.start),
      b = parseDT(nx.plan.end);
    out.push(`<span class="planned">◷ Next: ${esc(partName(nx))} · ${esc(relDayLabel(a))} ${hm(a)}–${hm(b)}</span>`);
  }
  const left = kidDocs(it)
    .filter((k) => !k.done)
    .reduce((m, k) => m + (+k.effort || 0), 0);
  if (left && !+it.effort) out.push(`<span class="ef">${esc(effTxt(left))} left</span>`);
  return out;
}
/* the line of small facts under the title */
function metaHtml(it, subs = liveSubs(it)) {
  return [
    `<span class="cat"><span class="dot d-${esc(it.cat)}"></span>${esc(it.cat)}</span>`,
    ...rowDueMeta(it),
    ...rowBlockMeta(it),
    ...rowEffortMeta(it),
    ...rowWarnMeta(it),
    ...rowPartMeta(it, subs),
  ].join("");
}
/* when an open part with its own task is planned */
function partWhen(c) {
  if (c.plan?.start) {
    const a = parseDT(c.plan.start),
      b = parseDT(c.plan.end);
    return { when: relDayLabel(a) + " " + hm(a) + "–" + hm(b), late: !!(c.due && b > dlEnd(c)) };
  }
  return { when: (c.effort ? effTxt(+c.effort) + " · " : "") + "not scheduled", late: false };
}
const PART_TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="pr" cx="12" cy="12" r="10"/><path class="pm" d="M7 12.5l3.2 3.2L17 9"/></svg>`;
/* "Schedule" / "Reschedule" and progress of an open part that is a task of its own */
function partExtras(it, c) {
  const act = !it.done
    ? `<button type="button" class="pact" data-plan="${esc(c.id)}">${c.plan ? "Reschedule" : "Schedule"}</button>`
    : "";
  return { ...partWhen(c), act, pg: progHtml(c) };
}
/* one line of the parts list: s is the i-th subtask of it */
function partLi(it, s, i) {
  const c = s.child ? items.get(s.child) : null;
  if (s.child && !c) return "";
  const dn = c ? !!c.done : !!s.d,
    key = c ? c.id : "sub:" + it.id + ":" + i;
  const { when, late, act, pg } = c && !dn ? partExtras(it, c) : { when: "", late: false, act: "", pg: "" };
  const picked = !dn && partPick.get(it.id)?.has(key) ? " picked" : "",
    tip = dn ? "Tap to undo" : "Hold to tick off";
  return `<li class="part${dn ? " done" : ""}${c ? " own" : ""}${picked}"${c ? ` data-part="${esc(c.id)}"` : ""}${dn ? "" : ` data-pkey="${esc(key)}"`}><button class="pck" type="button" role="checkbox" aria-checked="${dn}" data-ck="${esc(key)}" title="${tip}" aria-label="${tip}: ${esc(s.t)}">${PART_TICK}</button><span class="pmain"><span class="pt">${esc(s.t)}</span>${when ? `<span class="pw${late ? " late" : ""}">${esc(when)}${late ? " · after deadline" : ""}</span>` : ""}${pg}</span>${act}</li>`;
}
/* progress bar, the parts (done ones first) and "Schedule parts" */
function partsHtml(it, subs = liveSubs(it)) {
  if (!subs.length) return "";
  const sd = subs.filter(subDone).length,
    title = foldTitle(it);
  const lines = (it.subs || [])
    .map((s, i) => [s, i])
    .filter(([s]) => subs.includes(s))
    .sort((a, b) => subDone(b[0]) - subDone(a[0]) || a[1] - b[1])
    .map(([s, i]) => partLi(it, s, i))
    .join("");
  const bar =
    !it.done && subs.some((s) => !subDone(s)) && !it.plan
      ? `<div class="pbar"><button type="button" class="pact" data-sparts="${esc(it.id)}">Schedule parts …</button><span class="phint">or drag parts onto the calendar · Ctrl-click picks several</span></div>`
      : "";
  return `<div class="prog"><button type="button" class="pfold" data-fold="${esc(it.id)}" aria-expanded="${!isFolded(it)}" title="${title}" aria-label="${title}">${FOLD_ICON(14)}</button><i><b style="width:${Math.round((sd / subs.length) * 100)}%"></b></i>${sd} of ${subs.length} ${subWord(subs)}</div><ol class="parts">${lines}</ol>${bar}`;
}
const rowNoteHtml = (it) =>
  it.note ? `<details class="nfold"><summary>Note</summary><div class="note">${esc(it.note)}</div></details>` : "";
function rowActsHtml(it) {
  const plan =
    it.done || (!it.plan && allSplit(it))
      ? ""
      : `<button class="plan" type="button" data-plan="${esc(it.id)}">${it.plan ? "Reschedule" : "Schedule"}</button>`;
  return `<div class="acts2"><button class="edit" type="button" data-open="${esc(it.id)}" aria-label="Edit: ${esc(it.title)}">Edit</button>${plan}</div>`;
}
/* open: its parts are shown, folded or not */
function rowHtml(it, open = false) {
  const subs = liveSubs(it);
  const cls = `item${it.done ? " done" : ""}${subs.length ? " hasparts" : ""}${subs.length && !open && isFolded(it) ? " folded" : ""}`;
  return `<li class="${cls}" data-id="${esc(it.id)}">
<button class="ck" type="button" role="checkbox" aria-checked="${!!it.done}" aria-label="${it.done ? "Tap to mark not done" : "Hold or press Enter to finish"}: ${esc(it.title)}" title="Hold briefly, or press Enter" data-ck="${esc(it.id)}"><span><b>${it.done ? "✓ Done" : "Done"}</b></span></button>
<div><div class="body" data-open="${esc(it.id)}"><div class="t">${esc(it.title)}</div><div class="meta">${metaHtml(it, subs)}</div>${rowNoteHtml(it)}</div>${partsHtml(it, subs)}</div>
${rowActsHtml(it)}</li>`;
}
