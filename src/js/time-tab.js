/* ---- Time tab: day timeline plan vs actual (web only) ---- */
/* what a screen reader says for a bar of the day timeline */
function tlBarLabel(kind, title, from, to, notes) {
  return [kind, title, hm(new Date(from)) + " to " + hm(new Date(to)), ...(notes || []).filter(Boolean)].join(", ");
}
function tlPlanNotes(x, z, prog) {
  const late = z && z.own >= TL_LATE_MIN ? z.own + " minutes late" : "",
    early = z && z.delay <= -1 ? -z.delay + " minutes early" : "";
  const carried = z?.inh ? z.inh + " minutes carried over" : "";
  return [
    late,
    early,
    carried,
    z?.missed && "not logged",
    x.done && "done",
    x.moved && "moved in planner",
    x.muted && "muted",
    prog,
  ];
}
/* sessions at the same time share the row: for each id its place and the number of places in that group */
function tlStack(list) {
  const out = new Map();
  let group = [],
    ends = [],
    until = -Infinity;
  const close = () => {
    for (const g of group) out.set(g.id, { row: g.row, n: ends.length });
    group = [];
    ends = [];
  };
  for (const e of [...list].sort((a, b) => a.startMs - b.startMs)) {
    if (e.startMs >= until) close();
    let row = 0;
    while (ends[row] > e.startMs) row++;
    ends[row] = e.endMs;
    until = Math.max(until, e.endMs);
    group.push({ id: e.id, row });
  }
  close();
  return out;
}
/* top and height of a session in the Worked row; nothing to set when it is alone */
function tlStackCss(at) {
  if (!at || at.n < 2) return "";
  const h = 38 / at.n;
  return `;top:${(4 + at.row * h).toFixed(2)}px;height:${(h - 1).toFixed(2)}px`;
}
function renderTime() {
  const el = $("time");
  if (!el) return;
  if (!loaded) {
    el.innerHTML = '<p class="empty">Loading …</p>';
    return;
  }
  if (!tlDayD) tlDayD = today();
  const day = new Date(tlDayD);
  day.setHours(0, 0, 0, 0);
  const d0 = day.getTime(),
    d1 = addDays(day, 1).getTime(),
    now = Date.now(),
    isToday = ymd(day) === ymd(new Date());
  const keep = el.querySelector(".tlScroll")?.scrollLeft,
    keepSide = el.querySelector(".tlSide")?.scrollTop;
  const held = document.activeElement,
    heldKey = held?.matches?.("#time .tlIn [tabindex],#time tr[data-tledit]") ? focusKey(held) : "";
  const plan = tlPlanItems(day),
    tasks = plan.filter((x) => x.kind === "task");
  const ents = [...tlMap.values()]
    .filter((e) => e.startMs < d1 && e.endMs > d0 && tlKeep(e))
    .sort((a, b) => a.startMs - b.startMs);
  const run =
    tlTimer && tlTimer.startMs < d1 && (tlTimer.pausedAt || now) > d0
      ? {
          id: "_run",
          taskId: tlTimer.taskId,
          title: tlTimer.title,
          startMs: tlTimer.startMs,
          endMs: tlTimer.pausedAt || now,
          pauses: tlTimer.pauses || [],
          eventKey: tlTimer.eventKey || "",
          cat: tlTimer.cat || "",
          blockKey: tlTimer.blockKey || "",
          running: true,
        }
      : null;
  const acts = run ? [...ents, run] : ents;
  /* a day with a clock change has 23 or 25 hours */
  const len = d1 - d0;
  const pct = (ms) => (((Math.min(Math.max(ms, d0), d1) - d0) / len) * 100).toFixed(3) + "%";
  const wid = (a, b) => (((Math.min(b, d1) - Math.max(a, d0)) / len) * 100).toFixed(3) + "%";
  for (const x of plan) if (x.kind === "event" && acts.some((e) => e.eventKey === x.key)) tasks.push(x);
  tasks.sort((a, b) => a.s - b.s);
  const byBlk = tlAssign(tasks, acts);
  const st_ = new Map(
    tasks.map((b) => {
      const es = byBlk.get(b.key) || [];
      const first = es.length ? Math.min(...es.map((e) => e.startMs)) : null,
        last = es.length ? Math.max(...es.map((e) => e.endMs)) : null;
      return [
        b.key,
        {
          es,
          first,
          last,
          delay: first == null ? null : Math.round((first - b.s) / 6e4),
          act: tlSum(es),
          missed: first == null && b.e < now && !b.done,
        },
      ];
    }),
  );
  const lanes = (list) => {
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
  };
  const evL = lanes(plan.filter((x) => x.kind !== "multi")),
    multi = plan.filter((x) => x.kind === "multi");
  const dsp = tlDelaySplit(
    tasks.map((b) => ({ key: b.key, s: b.s, first: st_.get(b.key).first, last: st_.get(b.key).last })),
  );
  for (const b of tasks) {
    const z = st_.get(b.key),
      d = dsp.get(b.key);
    z.inh = d ? d.inh : 0;
    z.own = d ? d.own : null;
    z.from = d ? d.from : null;
  }
  const late = tasks.filter((b) => {
    const z = st_.get(b.key);
    return z.own != null && z.own >= TL_LATE_MIN;
  });
  const earlyN = tasks.filter((b) => {
    const z = st_.get(b.key);
    return z.delay != null && z.delay <= -1;
  }).length;
  const inhTot = tasks.reduce((m, b) => m + (st_.get(b.key).inh || 0), 0);
  const bMin = (b) => Math.round((b.e - b.s) / 6e4);
  const planned = tasks.reduce((m, b) => m + bMin(b), 0),
    actual = tlSum(acts);
  const cut = isToday ? now : d1 <= now ? d1 : d0;
  const soFarBlocks = tasks.filter((b) => b.s < cut).map((b) => ({ s: b.s, e: Math.min(b.e, cut) }));
  const plannedSoFar = soFarBlocks.reduce((m, b) => m + Math.round((b.e - b.s) / 6e4), 0);
  const onPlan = tlOverlapMin(soFarBlocks, acts),
    pz = acts.reduce((m, e) => m + tlPauseMin(e), 0),
    outside = tlOutside(acts);
  const missed = tasks.filter((b) => st_.get(b.key).missed);
  const gaps = tlGaps(acts, 10, 180);
  const tip = (x) =>
    esc(x.title) +
    " · " +
    hm(new Date(x.s)) +
    "–" +
    hm(new Date(x.e)) +
    (x.moved ? " (moved in planner, calendar unchanged)" : "");
  const H = 44,
    TOP = 4;
  const hours = Math.round(len / 36e5);
  const axis = [...Array(hours + 1).keys()]
    .map(
      (h) =>
        `<span class="tlH" style="left:${pct(d0 + h * 36e5)}">${h === hours ? "24:00" : hm(new Date(d0 + h * 36e5))}</span>`,
    )
    .join("");
  /* progress on an ended block with logged time, and on later blocks of the same task */
  const prog = (x) => {
    const z = st_.get(x.key),
      it = x.kind === "task" && items.get(x.taskId);
    return it && (z?.first != null || x.e > now) ? tlProgText(tlProgOf(it)) : "";
  };
  /* a running block that takes longer grows until now (or until it was paused) */
  const grown = (x) =>
    x.kind === "task" && run && x.key === tlTimer.blockKey && run.startMs < x.e && run.endMs > x.e ? run.endMs : x.e;
  const bar = (x0, cls, extra) => {
    const x = { ...x0, e: grown(x0) },
      pg = prog(x0);
    if (x.e > x0.e) cls += " grown";
    const kind = x.kind === "task" ? "Planned block" : "Calendar event",
      notes = tlPlanNotes(x0, st_.get(x0.key), pg.replace(/ · /g, ", "));
    const lab = tlBarLabel(kind, x.title, x0.s, x0.e, notes);
    return `<div class="tlB ${cls}" role="button" tabindex="0" aria-label="${esc(lab)}" aria-pressed="${tlSel === x.key}" data-tlsel="${esc(x.key)}" style="left:${pct(x.s)};width:${wid(x.s, x.e)};top:${x.row * H + TOP}px;--c:var(${tlCatVar(x.cat)})" title="${tip(x)}${pg ? " · " + pg : ""}">${extra || ""}<span>${esc(x.title)}</span>${pg ? `<small class="tlPg">${pg.replace(/( · )?(session.*)$/, (m, dot, s) => (dot ? `<span class="pgS"> · ${s}</span>` : s))}</small>` : ""}<small>${hm(new Date(x.s))}–${hm(new Date(x.e))}</small></div>`;
  };
  const evHtml =
    evL.items
      .map((x) => {
        if (x.kind === "task") {
          const z = st_.get(x.key);
          return bar(
            x,
            `tlP task${x.done ? " done" : ""}${x.moved ? " moved" : ""}${z?.missed ? " missed" : ""}${tlSel === x.key ? " sel" : ""}`,
            x.done ? "<b>✓</b>" : "",
          );
        }
        return bar(x, `tlP event${x.muted ? " muted" : ""}${tlSel === x.key ? " sel" : ""}`);
      })
      .join("") +
    multi
      .map(
        (x) =>
          `<div class="tlMulti" style="left:${pct(x.s)};width:${wid(x.s, x.e)};top:${evL.n * H + TOP + 2}px;--c:var(${tlCatVar(x.cat)})" title="${tip(x)}"></div>`,
      )
      .join("");
  const stack = tlStack(acts);
  const actHtml =
    acts
      .map((e) => {
        const css = tlStackCss(stack.get(e.id)),
          c = tlCatVar(items.get(e.taskId)?.cat || e.cat || (e.taskId ? "" : "x"));
        const segs = tlSegments(e);
        const pzs = (e.pauses || [])
          .filter((p) => Math.min(p.to, e.endMs) > Math.max(p.from, e.startMs))
          .map(
            (p) =>
              `<div class="tlPz" style="left:${pct(Math.max(p.from, e.startMs))};width:${wid(Math.max(p.from, e.startMs), Math.min(p.to, e.endMs))}${css}" title="Pause ${tlFmt(Math.round((Math.min(p.to, e.endMs) - Math.max(p.from, e.startMs)) / 6e4))}"></div>`,
          )
          .join("");
        const act = e.running ? `role="img"` : `role="button" tabindex="0"`,
          what = e.running ? "Running timer" : "Worked";
        return (
          segs
            .map(
              (sg) =>
                `<div class="tlB tlA${e.running ? " run" : ""}" ${act} aria-label="${esc(tlBarLabel(what, e.title || "General work", sg.s, sg.e))}" data-tledit="${esc(e.id)}" data-from="${sg.s}" style="left:${pct(sg.s)};width:${wid(sg.s, sg.e)};--c:var(${c})${css}" title="${esc(e.title || "")} · ${hm(new Date(sg.s))}–${hm(new Date(sg.e))}${e.running ? " (running)" : " · click to edit"}"><span>${esc(e.title || "")}</span><small>${hm(new Date(sg.s))}–${hm(new Date(sg.e))}</small></div>`,
            )
            .join("") + pzs
        );
      })
      .join("") +
    gaps
      .map(
        (g) =>
          `<div class="tlG" style="left:${pct(g.from)};width:${wid(g.from, g.to)}" title="No time logged ${hm(new Date(g.from))}–${hm(new Date(g.to))} · click or drag here to add time">${g.min >= 20 ? tlFmt(g.min) : ""}</div>`,
      )
      .join("");
  const mk = tasks
    .map((b) => {
      const z = st_.get(b.key);
      let h = "";
      if (z.delay != null && z.delay >= 1) {
        const pv = z.from ? tasks.find((x) => x.key === z.from) : null,
          mid = b.s + z.inh * 6e4;
        if (z.inh)
          h += `<span class="tlM inh" style="left:${pct(b.s)};width:${wid(b.s, mid)}" title="Started ${z.delay} min after plan: ${z.inh} min carried over because ${esc(pv?.title || "the previous block")} ran late${z.own > 0 ? ", " + z.own + " min own delay" : ", no own delay"}">+${z.inh}′ carried</span>`;
        if (z.own >= 1)
          h += `<span class="tlM ${z.own >= TL_LATE_MIN ? "late" : "minor"}" style="left:${pct(mid)};width:${wid(mid, z.first)}" title="Own delay ${z.own} min${z.own < TL_LATE_MIN ? " (under " + TL_LATE_MIN + " min, counts as on time)" : ""}">+${z.own}′ ${z.inh ? "own" : "late"}</span>`;
      } else if (z.delay != null && z.delay <= -1)
        h += `<span class="tlM early" style="left:${pct(z.first)};width:${wid(z.first, b.s)}" title="Started ${-z.delay} min before the planned start"><b>−${-z.delay}′ early</b></span>`;
      else if (z.missed)
        h += `<span class="tlM miss" style="left:${pct(b.s)};width:${wid(b.s, b.e)}">not logged</span>`;
      if (z.last != null) {
        const extra = z.act - bMin(b);
        if (extra >= TL_LATE_MIN) {
          const st0 = Math.max(z.first, z.last - extra * 6e4);
          h += `<span class="tlM over" style="left:${pct(st0)};width:${wid(st0, z.last)}" title="Worked ${extra} min longer than planned">+${extra}′ longer</span>`;
        }
      }
      return h;
    })
    .join("");
  const nowL = isToday ? `<div class="tlNow" style="left:${pct(now)}"><span>${hm(new Date(now))}</span></div>` : "";
  const hEv = evL.n * H + TOP * 2 + (multi.length ? 8 : 0),
    hMk = 62,
    hAc = H + TOP * 2;
  const fmtD = (v) => (v < 0 ? "−" : "+") + tlFmt(Math.abs(v));
  const kpi = (l, v, sub, cls, ttl) =>
    `<div class="kpi${cls ? " " + cls : ""}"${ttl ? ` title="${esc(ttl)}"` : ""}><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const lateAvg = late.length ? Math.round(late.reduce((m, b) => m + st_.get(b.key).own, 0) / late.length) : 0;
  const kpis = `<div class="kpis">${kpi(isToday ? "Planned so far" : "Planned", tlFmt(isToday ? plannedSoFar : planned), isToday ? "of " + tlFmt(planned) + " today" : "")}
  ${kpi("Worked", tlFmt(actual), (isToday || d1 <= now) && plannedSoFar ? fmtD(actual - plannedSoFar) + " vs plan" : "", (isToday || d1 <= now) && plannedSoFar && actual < plannedSoFar - 15 ? "warn" : "")}
  ${kpi("On plan", plannedSoFar ? Math.round((onPlan / plannedSoFar) * 100) + " %" : "–", "worked inside planned blocks", "", "Share of the planned time so far that you actually worked during the block")}
  ${kpi("Late starts", String(late.length), (late.length ? "⌀ +" + lateAvg + " min own" : "own delay from 5 min") + (inhTot ? " · " + inhTot + " min carried" : "") + (earlyN ? " · " + earlyN + " early" : ""), late.length ? "bad" : "", "Only your own delay counts. Delay carried over from a block that ran late is shown separately.")}
  ${kpi("Pauses", tlFmt(pz))}
  ${kpi("Not logged", String(missed.length), missed.length ? "past blocks" : "", missed.length ? "warn" : "")}
  ${kpi("Outside hours", tlFmt(outside), "", outside ? "bad" : "")}</div>`;
  // side: now / selected / review / deadlines / week
  let nowCard;
  if (tlTimer) {
    const tm = tlMinutes({ startMs: tlTimer.startMs, endMs: tlTimer.pausedAt || now, pauses: tlTimer.pauses || [] });
    nowCard = `<section class="pn"><div class="pnh">${tlTimer.pausedAt ? "Paused" : "Working on"}<span class="pnr"><span class="tlLive${tlTimer.pausedAt ? " off" : ""}"></span></span></div><div class="pnb"><div class="tlNowT">${esc(tlTimer.title || "General work")}</div><div class="tlBig">${tlFmt(tm)}</div>
  <div class="muted">since <button type="button" class="tlLink" data-tlgo="since" title="Change start time">${hm(new Date(tlTimer.startMs))} ✎</button> · pause or end it in the timer bar</div></div></section>`;
  } else {
    const nx = tasks.filter((b) => !b.done && b.e > now).sort((a, b) => a.s - b.s)[0];
    nowCard = `<section class="pn"><div class="pnh">Next up</div><div class="pnb">${nx ? `<div class="tlNowT">${esc(nx.title)}</div><div class="muted">${hm(new Date(nx.s))}–${hm(new Date(nx.e))}${nx.moved ? " · moved" : ""}</div><div class="tlBtns"><button type="button" class="pri" data-tlgo="start" data-k="${esc(nx.key)}" data-t="${esc(nx.taskId)}">▶ Start</button></div>` : `<div class="muted">No more planned blocks ${isToday ? "today" : "this day"}.</div>`}</div></section>`;
  }
  const sel = plan.find((x) => x.key === tlSel);
  let selCard = "";
  if (sel) {
    const z = st_.get(sel.key),
      row = (l, v, c) => `<span>${l}</span><b${c ? ` class="${c}"` : ""}>${v}</b>`;
    const mvBtn = tlCanMove(sel, !!z?.es.length)
      ? `<button type="button" data-tlgo="mvrest" data-k="${esc(sel.key)}">${sel.e > now ? "Change …" : "Move …"}</button>`
      : "";
    selCard =
      `<section class="pn tlSelP"><div class="pnh"><span class="dot" style="background:var(${tlCatVar(sel.cat)})"></span>${sel.kind === "task" ? "Planned block" : "Calendar event"}<span class="pnr"><button type="button" class="x" data-tlsel="${esc(sel.key)}" aria-label="Close">×</button></span></div><div class="pnb"><div class="tlNowT">${esc(sel.title)}</div><div class="tlNums">${row("Planned", hm(new Date(sel.s)) + "–" + hm(new Date(sel.e)) + (sel.moved ? " · moved" : ""))}${sel.extra ? row("In calendar", "not in Google, planner only") : sel.moved ? row("In calendar", hm(new Date(sel.os)) + "–" + hm(new Date(sel.oe))) : ""}${z ? row("Worked", z.first != null ? hm(new Date(z.first)) + "–" + hm(new Date(z.last)) + " · " + tlFmt(z.act) : "–") : ""}${z && z.delay != null ? row("Start", (z.delay > 0 ? "+" : z.delay < 0 ? "−" : "") + Math.abs(z.delay) + " min" + (z.inh ? " = " + z.inh + " carried + " + z.own + " own" : ""), z.own >= TL_LATE_MIN ? "over" : "") : ""}${z && z.inh ? row("Carried from", esc(tasks.find((x) => x.key === z.from)?.title || "previous block")) : ""}${z && z.first != null ? row("vs planned", fmtD(z.act - bMin(sel)), z.act > bMin(sel) + 5 ? "over" : "") : ""}${sel.kind === "task" && progHtml(items.get(sel.taskId) || {}) ? row("Progress", progHtml(items.get(sel.taskId))) : ""}</div>` +
      (sel.kind === "task"
        ? `<div class="tlBtns">${!sel.done && (!tlTimer || tlTimer.taskId !== sel.taskId) ? `<button type="button" class="pri" data-tlgo="start" data-k="${esc(sel.key)}" data-t="${esc(sel.taskId)}">▶ Start</button>` : ""}${!z?.es.length && sel.e <= now ? `<button type="button" data-tlgo="logplan" data-k="${esc(sel.key)}">Log as planned</button>` : ""}<button type="button" data-tlgo="logfor" data-t="${esc(sel.taskId)}">Log other time …</button>${mvBtn}</div>`
        : sel.kind === "event"
          ? `<div class="tlBtns">${!tlTimer || tlTimer.eventKey !== sel.key ? `<button type="button" class="pri" data-tlgo="start" data-k="${esc(sel.key)}" data-t="">▶ Start</button>` : ""}${!z?.es.length && sel.e <= now ? `<button type="button" data-tlgo="logplan" data-k="${esc(sel.key)}">Log as planned</button>` : ""}<button type="button" data-tlgo="logfor" data-t="${esc(sel.key)}">Log other time …</button></div>`
          : "") +
      `</div></section>`;
  }
  tlRevCache = tlUnlogged(
    tlCandidates().filter((c) => c.startMs >= d0 && c.startMs < d1),
    [...tlMap.values()],
    tlDismissed,
  );
  const revCard = tlRevCache.length
    ? `<section class="pn"><div class="pnh">To review<small>${tlRevCache.length} block${tlRevCache.length === 1 ? "" : "s"} without time</small></div><div class="pnb">${tlRevCache.map((c) => `<div class="tlRow"><span><b class="tnum">${hm(new Date(c.startMs))}</b> ${esc(c.title)}</span><span class="tlBtns" style="margin:0"><button type="button" data-tlgo="rlog" data-k="${esc(c.key)}" title="Log the planned time">Log</button><button type="button" data-tlgo="rno" data-k="${esc(c.key)}" title="I did not work on it">Skip</button></span></div>`).join("")}</div></section>`
    : "";
  const t0 = today(),
    t7 = addDays(t0, 8);
  const dls = [...items.values()]
    .filter((it) => !it.done && !isPart(it) && it.due && parse(it.due) >= t0 && parse(it.due) < t7)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 8);
  const dlCard = `<section class="pn"><div class="pnh">Deadlines<small>next 7 days</small></div><div class="pnb">${
    dls.length
      ? dls
          .map((it) => {
            const est = estOf(it) || 0,
              pl = tlPlannedFor(it),
              dn = tlSum(tlFor(it.id).concat(...kidDocs(it).map((k) => tlFor(k.id))));
            return `<div class="tlDl"><span class="dot" style="background:var(${tlCatVar(it.cat)})"></span><span class="tlDlT">${esc(it.title)}</span><span class="tlDlD">${esc(dshort(parse(it.due)))}</span><span class="tlDlB" title="Worked ${tlFmt(dn)} · planned ${tlFmt(pl)}${est ? " · estimate " + tlFmt(est) : ""}"><i class="pl" style="width:${est ? Math.min(100, (pl / est) * 100).toFixed(0) : pl ? 100 : 0}%"></i><i class="wk" style="width:${est ? Math.min(100, (dn / est) * 100).toFixed(0) : 0}%"></i></span><small class="${est && pl < est ? "over" : ""}">${est ? tlFmt(pl) + " / " + tlFmt(est) : tlFmt(pl)}</small></div>`;
          })
          .join("")
      : '<div class="muted">No deadlines in the next 7 days.</div>'
  }</div></section>`;
  const wr = tlRange("week", d0),
    wk = tlInRange([...tlMap.values()], wr),
    byC = {};
  for (const e of wk) {
    const k = e.course || items.get(e.taskId)?.cat || "Other";
    byC[k] = (byC[k] || 0) + tlMinutes(e);
  }
  const wTot = tlSum(wk) || 1,
    wkEnd = tlWeekendMin(wk),
    wLate = tlOutside(wk);
  const cCard = `<section class="pn"><div class="pnh">This week<small>${tlFmt(tlSum(wk))} worked</small><span class="pnr"><button type="button" class="tb" data-tlgo="report">Report</button></span></div><div class="pnb">${
    Object.keys(byC).length
      ? Object.entries(byC)
          .sort((a, b) => b[1] - a[1])
          .map(
            ([k, v]) =>
              `<div class="tlRow"><span>${esc(k)}</span><b class="tnum">${tlFmt(v)}</b></div><div class="tlBar"><i style="width:${((v / wTot) * 100).toFixed(1)}%;--c:var(${tlCatVar(k)})"></i></div>`,
          )
          .join("")
      : '<div class="muted">Nothing logged this week.</div>'
  }
  <div class="tlNums tlLim"><span>Weekend (max 3:00)</span><b class="${wkEnd > TL_WEEKEND_LIMIT ? "over" : ""}">${tlFmt(wkEnd)}</b><span>Outside hours</span><b class="${wLate ? "over" : ""}">${tlFmt(wLate)}</b></div></div></section>`;
  const srcTxt = (x) => (x === "timer" ? "Timer" : x === "plan" ? "As planned" : "Added");
  const entRows = tlTaskGroups(ents, tlInfo)
    .map((g) => {
      const cat = items.get(g.sessions[0].taskId)?.cat || items.get(items.get(g.sessions[0].taskId)?.parent)?.cat;
      return (
        `<tr class="tlGrp"><td colspan="5"><span class="dot" style="background:var(${tlCatVar(cat)})"></span><b>${esc(g.task)}</b> <small>${g.sessions.length} session${g.sessions.length === 1 ? "" : "s"}</small></td><td class="num muted">${g.pause ? tlFmt(g.pause) : ""}</td><td class="num"><b>${tlFmt(g.net)}</b></td></tr>` +
        g.sessions
          .map(
            (e, i) =>
              `<tr data-tledit="${esc(e.id)}" tabindex="0"><td class="tnum">${i + 1}. ${hm(new Date(e.startMs))}–${hm(new Date(e.endMs))}</td><td>${esc(e.part || "")}</td><td>${esc(e.activity || "")}</td><td class="muted">${srcTxt(e.source)}</td><td class="muted">${esc(e.note || "")}</td><td class="num muted">${tlPauseMin(e) ? tlFmt(tlPauseMin(e)) : ""}</td><td class="num">${tlFmt(tlMinutes(e))}</td></tr>`,
          )
          .join("")
      );
    })
    .join("");
  const leg = `<span class="tlLeg"><i class="lg ev"></i>Calendar event <i class="lg tk"></i>Task block <i class="lg mv"></i>Moved <i class="lg ac"></i>Worked <i class="lg lt"></i>Late (own) <i class="lg ih"></i>Carried over <i class="lg ea"></i>Early</span>`;
  if (tlView === "archive") {
    renderArchiveView(el);
    return;
  }
  el.innerHTML = `<div class="tlTop">${tlViewSeg()}<div class="segc"><button type="button" class="chip" data-tlday="-1" aria-label="Previous day">‹</button><button type="button" class="chip" data-tlday="0">Today</button><button type="button" class="chip" data-tlday="1" aria-label="Next day">›</button></div><h2>${esc(dshort(day))} ${day.getFullYear()}${isToday ? " <small>today</small>" : ""}</h2>
  <span class="pnr"><button type="button" class="tb" data-tlgo="report">Week report</button><button type="button" class="tb" data-tlgo="save" title="Check, clean up and save the weekly, monthly, quarterly and yearly files">Save logs</button><button type="button" class="tb pri" data-tlgo="log">+ Add time</button></span></div>${tlDisk.state === "ready" ? "" : tlDiskBar()}
 ${kpis}
 <div class="tlGrid" data-fit><div class="tlMain">
  <section class="pn"><div class="pnh">Day timeline${leg}<span class="pnr"><button type="button" class="tb${tlFull ? " on" : ""}" data-tlgo="full" aria-pressed="${tlFull}">${tlFull ? "Whole day" : "07–22"}</button></span></div>
  <div class="tlWrap"><div class="tlLbls"><div style="height:29px"></div><div style="height:${hEv}px">Plan</div><div class="tlMkL" style="height:${hMk}px"><span title="Start: how far the first session started from the planned start (late, carried over, early)">Start</span><span title="End: how much longer than planned the block ran">End</span></div><div style="height:${hAc}px">Worked</div></div>
  <div class="tlScroll"><div class="tlIn${tlFull ? " full" : ""}" style="--hours:${hours}"><div class="tlAxis">${axis}</div>
   <div class="tlLane ev" style="height:${hEv}px">${evHtml}</div>
   <div class="tlMk" style="height:${hMk}px">${mk}</div>
   <div class="tlLane ac" style="height:${hAc}px" data-tladd="1">${actHtml}<div class="tlDrag" hidden></div></div>${nowL}</div></div></div>
  <div class="tlHint">Click a block for details · click an orange bar to edit it · <b>click or drag in the Worked row to add time you forgot</b></div></section>
  <section class="pn tlEntP"><div class="pnh">Work log<small>by task · ${ents.length} session${ents.length === 1 ? "" : "s"} · ${tlFmt(tlSum(ents))}</small><span class="pnr"><button type="button" class="tb" data-tlgo="log">+ Add time</button></span></div><div class="pnb flush">${ents.length ? `<table class="tlEnt"><thead><tr><th>Session</th><th>Part / course</th><th>Activity</th><th>Source</th><th>Note</th><th class="num">Pause</th><th class="num">Net</th></tr></thead><tbody>${entRows}</tbody></table>` : `<div class="tlEmpty">Nothing logged on this day.<br><button type="button" class="tb pri" data-tlgo="log">+ Add time</button> or drag in the Worked row above.</div>`}</div></section></div>
  <aside class="tlSide">${selCard}${nowCard}${revCard}${dlCard}${cCard}</aside></div>`;
  fitPanes(el);
  const sd = el.querySelector(".tlSide");
  if (sd && keepSide) sd.scrollTop = keepSide;
  const sc = el.querySelector(".tlScroll");
  if (sc)
    sc.scrollLeft = tlFull
      ? 0
      : keep != null
        ? keep
        : (sc.scrollWidth * parseFloat(pct(new Date(day).setHours(7)))) / 100;
  if (heldKey) el.querySelector(heldKey)?.focus({ preventScroll: true });
}
/* fitted panes end 14 px above the window edge; the floating timer bar sits over them and their lists get room to scroll past it */
function fitBottom() {
  return innerHeight - 14;
}
function fitPanes(root) {
  requestAnimationFrame(() => {
    for (const e of root.querySelectorAll("[data-fit]")) {
      if (!e.offsetParent) continue;
      if (!matchMedia("(min-width:1001px)").matches) {
        e.style.removeProperty("height");
        e.style.removeProperty("max-height");
        continue;
      }
      const r = e.getBoundingClientRect(),
        k = e.offsetHeight && r.height ? e.offsetHeight / r.height : 1,
        bot = fitBottom(),
        h = Math.max(260, (bot - r.top) * k) + "px";
      if (e.dataset.fit === "max") e.style.maxHeight = h;
      else e.style.height = h;
    }
  });
}
addEventListener("resize", () => {
  const t = document.querySelector("#time:not([hidden]),#list.desk");
  if (t) fitPanes(t.closest("#time") || t);
});
let tlFull = false;
try {
  tlFull = localStorage.getItem("todo-tlfull") === "1";
} catch (e) {}
function tlViewSeg() {
  return `<div class="dkgrp tlVs"><button type="button" class="chip" data-tlgo="view" data-v="day" aria-pressed="${tlView === "day"}">Day</button><button type="button" class="chip" data-tlgo="view" data-v="archive" aria-pressed="${tlView === "archive"}">Archive</button></div>`;
}
/* "Course or part" filter of the Archive view: list, totals, CSV button and print. Files on the PC stay complete. */
const tlArchNeedle = () => tlArchFilter.trim().toLowerCase();
const tlArchMatch = (e) => {
  const f = tlArchNeedle();
  return !f || ((e.part || "") + "\n" + (tlMap.get(e.id)?.course || "")).toLowerCase().includes(f);
};
/* what the CSV button saves. Filtered: only the matching sessions and the planned blocks that belong to them */
function tlArchCsv(rg) {
  const list = tlArchAll().filter((x) => !x.removed && x.startMs >= rg.from && x.startMs < rg.to && tlArchMatch(x));
  const blocks = tlBlocksIn(rg.from, rg.to);
  const ids = new Set(list.map((e) => e.id)),
    ofList = (b) => (b.sessions?.length ? b.sessions.some((i) => ids.has(i)) : tlArchMatch({ part: b.part }));
  return tlCsvTasks(list, (x) => ({ task: x.task, part: x.part }), tlArchNeedle() ? blocks.filter(ofList) : blocks);
}
function renderArchiveView(el) {
  const all = tlArchAll(),
    now = Date.now();
  if (!tlArchSel) tlArchSel = "w:" + tlWeekKey(now);
  // folder tree from the stored weeks (+ the current week)
  const wk = new Set([...tlArch.keys()].filter((k) => k.startsWith("_ar_w_")).map((k) => k.slice(6)));
  wk.add(tlWeekKey(now));
  const tree = new Map();
  for (const w of wk) {
    const rg = tlChunkRange("w", w);
    for (let d = rg.from; d < rg.to; d += 864e5) {
      const x = new Date(d),
        y = x.getFullYear(),
        m = x.getMonth(),
        q = Math.floor(m / 3) + 1;
      if (!tree.has(y)) tree.set(y, new Map());
      const Q = tree.get(y);
      if (!Q.has(q)) Q.set(q, new Map());
      const M = Q.get(q);
      if (!M.has(m)) M.set(m, new Set());
      M.get(m).add(w);
    }
  }
  const filtered = !!tlArchNeedle(),
    sumIn = (sel) => {
      const rg = tlSelRange(sel);
      return all
        .filter((e) => !e.removed && e.startMs >= rg.from && e.startMs < rg.to && tlArchMatch(e))
        .reduce((m, e) => m + (e.net || 0), 0);
    };
  const sk = tlSelRange(tlArchSel),
    [k0, v0] = tlArchSel.split(":"),
    d0 = new Date(sk.from);
  const autoOpen = [
    "y:" + d0.getFullYear(),
    "q:" + d0.getFullYear() + "-Q" + (Math.floor(d0.getMonth() / 3) + 1),
    "m:" + tlMonthKey(sk.from),
  ];
  const RK = { y: 0, q: 1, m: 2, w: 3 };
  for (const o of autoOpen) if (RK[o.split(":")[0]] <= RK[k0]) tlArchOpen.add(o);
  const node = (sel, label, depth, kids) => {
    const open = tlArchOpen.has(sel),
      n = sumIn(sel);
    return `<div class="arN d${depth}"><button type="button" class="arI${sel === tlArchSel ? " on" : ""}" data-tlgo="asel" data-v="${esc(sel)}">${kids != null ? `<span class="arTw${open ? " open" : ""}" data-tlgo="atog" data-v="${esc(sel)}" aria-label="${open ? "Close" : "Open"} folder">▸</span>` : `<span class="arTw leaf">·</span>`}<span class="arL">${esc(label)}</span><small>${n ? tlFmt(n) : "–"}</small></button>${kids != null && open ? kids() : ""}</div>`;
  };
  const treeHtml = [...tree.keys()]
    .sort((a, b) => b - a)
    .map((y) =>
      node("y:" + y, String(y), 0, () =>
        [...tree.get(y).keys()]
          .sort((a, b) => b - a)
          .map((q) =>
            node("q:" + y + "-Q" + q, QN[q - 1], 1, () =>
              [...tree.get(y).get(q).keys()]
                .sort((a, b) => b - a)
                .map((m) =>
                  node("m:" + y + "-" + String(m + 1).padStart(2, "0"), MONL[m], 2, () =>
                    [...tree.get(y).get(q).get(m)]
                      .sort()
                      .reverse()
                      .map((w) => {
                        const rg = tlChunkRange("w", w),
                          a = new Date(rg.from),
                          b = addDays(new Date(rg.to), -1);
                        return node(
                          "w:" + w,
                          "Week " +
                            +w.split("-W")[1] +
                            " · " +
                            a.getDate() +
                            "." +
                            (a.getMonth() + 1) +
                            ".–" +
                            b.getDate() +
                            "." +
                            (b.getMonth() + 1) +
                            ".",
                          3,
                          null,
                        );
                      })
                      .join(""),
                  ),
                )
                .join(""),
            ),
          )
          .join(""),
      ),
    )
    .join("");
  // report for the selected folder
  const copy = k0 !== "w" ? tlArch.get("_ar_" + k0 + "_" + v0) : null,
    fromWeeks = all.filter((e) => e.startMs >= sk.from && e.startMs < sk.to);
  const inSel = copy ? copy.entries || [] : fromWeeks,
    kept = inSel.filter((e) => !e.removed),
    ok = kept.filter(tlArchMatch),
    gone = inSel.filter((e) => e.removed && tlArchMatch(e));
  const wkNet = fromWeeks.filter((e) => !e.removed).reduce((m, e) => m + (e.net || 0), 0),
    cpNet = copy ? copy.net || 0 : 0;
  const behind =
    k0 !== "w" &&
    (!copy
      ? fromWeeks.length > 0
      : cpNet !== wkNet ||
        JSON.stringify(
          fromWeeks
            .filter((e) => !e.removed)
            .map((e) => e.id)
            .sort(),
        ) !== JSON.stringify(kept.map((e) => e.id).sort()));
  const net = ok.reduce((m, e) => m + (e.net || 0), 0),
    groups = tlTaskGroups(ok, (e) => ({ task: e.task, part: e.part }));
  const wkEnd = tlWeekendMin(ok),
    late = tlOutside(ok),
    days = new Set(ok.map((e) => tlDay(e.startMs))).size;
  const kpi = (l, v, sub, cls) =>
    `<div class="kpi${cls ? " " + cls : ""}"><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const big = k0 === "y" || k0 === "q";
  let body;
  if (!ok.length)
    body = `<div class="tlEmpty">${filtered ? "Nothing matches the filter in this period." : "Nothing logged in this period."}</div>`;
  else if (big) {
    // summary: tasks × sub-periods
    const subs = [];
    if (k0 === "y") for (let m = 0; m < 12; m++) subs.push(["m:" + v0 + "-" + String(m + 1).padStart(2, "0"), MON[m]]);
    else {
      const [y, q] = v0.split("-Q").map(Number);
      for (let m = (q - 1) * 3; m < q * 3; m++) subs.push(["m:" + y + "-" + String(m + 1).padStart(2, "0"), MONL[m]]);
    }
    const used = subs.filter(([s]) => {
      const r = tlSelRange(s);
      return ok.some((e) => e.startMs >= r.from && e.startMs < r.to);
    });
    const cell = (g, s) => {
      const r = tlSelRange(s);
      const n = g.sessions.filter((e) => e.startMs >= r.from && e.startMs < r.to).reduce((m, e) => m + (e.net || 0), 0);
      return n ? tlFmt(n) : "";
    };
    body = `<table class="tlEnt arSum"><thead><tr><th>Task</th><th class="num">Sessions</th>${used.map(([s, l]) => `<th class="num"><button type="button" class="linkb" data-tlgo="asel" data-v="${s}">${l}</button></th>`).join("")}<th class="num">Total</th><th class="num">Hours</th></tr></thead><tbody>${groups.map((g) => `<tr><td><b>${esc(g.task)}</b></td><td class="num">${g.sessions.length}</td>${used.map(([s]) => `<td class="num">${cell(g, s)}</td>`).join("")}<td class="num"><b>${tlFmt(g.net)}</b></td><td class="num muted">${tlDecimal(g.net)}</td></tr>`).join("")}
   <tr class="tlTot"><td>Total</td><td class="num">${ok.length}</td>${used.map(([s]) => `<td class="num">${tlFmt(sumIn(s))}</td>`).join("")}<td class="num"><b>${tlFmt(net)}</b></td><td class="num">${tlDecimal(net)}</td></tr></tbody></table>`;
  } else {
    const rows = groups
      .map(
        (g) =>
          `<tr class="tlGrp"><td colspan="5"><b>${esc(g.task)}</b> <small>${g.sessions.length} session${g.sessions.length === 1 ? "" : "s"}</small></td><td class="num muted">${g.pause ? tlFmt(g.pause) : ""}</td><td class="num"><b>${tlFmt(g.net)}</b></td><td class="num muted">${tlDecimal(g.net)}</td></tr>` +
          g.sessions
            .map(
              (e, i) =>
                `<tr><td class="tnum">${i + 1}. ${esc(dshort(new Date(e.startMs)))}</td><td class="tnum">${hm(new Date(e.startMs))}–${hm(new Date(e.endMs))}</td><td>${esc(e.part || "")}</td><td>${esc(e.activity || "")}</td><td class="muted">${esc(e.note || "")}</td><td class="num muted">${tlPauseMin(e) ? tlFmt(tlPauseMin(e)) : ""}</td><td class="num">${tlFmt(tlMinutes(e))}</td><td></td></tr>`,
            )
            .join(""),
      )
      .join("");
    body = `<table class="tlEnt"><thead><tr><th>Session</th><th>Time</th><th>Part / course</th><th>Activity</th><th>Note</th><th class="num">Pause</th><th class="num">Net</th><th class="num">Hours</th></tr></thead><tbody>${rows}<tr class="tlTot"><td colspan="6">Total</td><td class="num"><b>${tlFmt(net)}</b></td><td class="num">${tlDecimal(net)}</td></tr></tbody></table>`;
  }
  const wDoc = k0 === "w" ? tlArch.get("_ar_w_" + v0) : copy;
  el.innerHTML = `<div class="tlTop">${tlViewSeg()}<h2>Archive</h2><span class="muted">Weekly files save automatically. Save logs cleans up and copies the sessions into the monthly, quarterly and yearly files.</span><span class="pnr"><button type="button" class="tb pri" data-tlgo="save">Save logs</button></span></div>${tlDiskBar()}
 <div class="arGrid"><section class="pn" data-fit><div class="pnh">Folders<small>net hours${filtered ? " · filtered" : ""}</small></div><div class="pnb arList">${treeHtml}</div></section>
 <section class="pn arRep" data-fit><div class="pnh">${esc(tlSelLabel(tlArchSel))}${wDoc?.updated ? `<small>saved ${esc(dshort(new Date(wDoc.updated)))} ${hm(new Date(wDoc.updated))}</small>` : ""}<span class="pnr noprint"><input type="search" id="arF" class="arF" value="${esc(tlArchFilter)}" placeholder="Course or part" aria-label="Course or part contains" autocomplete="off"><button type="button" class="tb" data-tlgo="aprint">Print</button><button type="button" class="tb pri" data-tlgo="acsv">CSV</button></span></div>
  <div class="pnb"><div class="kpis arK">${kpi("Total", tlFmt(net), tlDecimal(net) + " h")}${kpi("Sessions", String(ok.length), days ? days + " day" + (days === 1 ? "" : "s") : "")}${kpi("Tasks", String(groups.length))}${kpi("Weekend", tlFmt(wkEnd), k0 === "w" && !filtered ? "max 3:00" : "", k0 === "w" && !filtered && wkEnd > TL_WEEKEND_LIMIT ? "bad" : "")}${kpi("Outside hours", tlFmt(late), "", late ? "bad" : "")}</div>
  ${filtered ? `<p class="print-only">Only course or part containing “${esc(tlArchFilter.trim())}”.</p>` : ""}
  ${behind ? `<div class="arBehind">${copy ? "This saved file is behind the weekly files (weeks: " + tlFmt(wkNet) + ", file: " + tlFmt(cpNet) + ")." : "Not saved as a file yet. Shown from the weekly files."} <button type="button" class="tb pri" data-tlgo="save">Save logs</button></div>` : ""}
  ${body}
  ${gone.length ? `<h4 class="arGone">Deleted entries · kept in the archive</h4><table class="tlEnt arGoneT"><tbody>${gone.map((e) => `<tr><td>${esc(dshort(new Date(e.startMs)))} ${hm(new Date(e.startMs))}–${hm(new Date(e.endMs))}</td><td>${esc(e.task)}${e.part ? " › " + esc(e.part) : ""}</td><td class="num">${tlFmt(e.net || 0)}</td><td class="muted">deleted ${esc(dshort(new Date(e.removed)))}</td><td class="num noprint"><button type="button" class="tb" data-tlgo="arestore" data-k="${esc(e.id)}">Restore</button></td></tr>`).join("")}</tbody></table>` : ""}
  <p class="sig print-only">Signature: ______________________ &nbsp; Date: ____________</p></div></section></div>`;
  fitPanes(el);
}
function tlPlannedFor(it) {
  let m = 0;
  const add = (x) => {
    if (x.plan?.start && x.plan?.end) m += Math.max(0, (parseDT(x.plan.end) - parseDT(x.plan.start)) / 6e4);
  };
  add(it);
  for (const k of typeof kidDocs === "function" ? kidDocs(it) : []) add(k);
  return Math.round(m);
}
let tlDragSt = null;
$("time").addEventListener("pointerdown", (e) => {
  const lane = e.target.closest(".tlLane.ac");
  if (!lane || e.button !== 0 || e.target.closest(".tlA")) return;
  const r = lane.getBoundingClientRect(),
    day = new Date(tlDayD || today());
  day.setHours(0, 0, 0, 0);
  const len = addDays(day, 1) - day;
  const at = (x) => {
    const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
    return day.getTime() + Math.round((f * len) / 3e5) * 3e5;
  };
  tlDragSt = { lane, r, at, len, a: at(e.clientX), b: at(e.clientX), moved: false, day };
  lane.setPointerCapture(e.pointerId);
  e.preventDefault();
});
$("time").addEventListener("pointermove", (e) => {
  const d = tlDragSt;
  if (!d) return;
  d.b = d.at(e.clientX);
  if (Math.abs(d.b - d.a) >= 5 * 6e4) d.moved = true;
  if (!d.moved) return;
  const g = d.lane.querySelector(".tlDrag"),
    s0 = Math.min(d.a, d.b),
    e0 = Math.max(d.a, d.b),
    t0 = d.day.getTime();
  g.hidden = false;
  g.style.left = ((s0 - t0) / d.len) * 100 + "%";
  g.style.width = ((e0 - s0) / d.len) * 100 + "%";
  g.textContent = hm(new Date(s0)) + "–" + hm(new Date(e0)) + " · " + tlFmt(Math.round((e0 - s0) / 6e4));
});
$("time").addEventListener("pointerup", (e) => {
  const d = tlDragSt;
  if (!d) return;
  tlDragSt = null;
  let s0 = Math.min(d.a, d.b),
    e0 = Math.max(d.a, d.b);
  if (!d.moved) {
    s0 = Math.floor(d.a / 9e5) * 9e5;
    e0 = s0 + 36e5;
  }
  if (e0 - s0 < 5 * 6e4) return;
  const blk = tlPlanItems(d.day)
    .filter((x) => x.kind === "task" && x.s < e0 && x.e > s0)
    .sort((x, y) => Math.min(y.e, e0) - Math.max(y.s, s0) - (Math.min(x.e, e0) - Math.max(x.s, s0)))[0];
  const sd = new Date(s0);
  openLog(blk?.taskId || "", null, { start: ymd(sd) + "T" + hm(sd), minutes: Math.round((e0 - s0) / 6e4) });
  const g = d.lane.querySelector(".tlDrag");
  if (g) g.hidden = true;
});
$("time").addEventListener("input", (e) => {
  if (e.target.id !== "arF") return;
  const at = e.target.selectionStart;
  tlArchFilter = e.target.value;
  renderTime();
  $("arF").focus();
  $("arF").setSelectionRange(at, at);
});
/* Enter or Space on a bar, Enter on a work log row: the same as a click */
$("time").addEventListener("keydown", (e) => {
  const t = e.target,
    bar = t.matches('.tlIn [role="button"]'),
    row = t.matches("tr[data-tledit]");
  if (!(bar && (e.key === "Enter" || e.key === " ")) && !(row && e.key === "Enter")) return;
  e.preventDefault();
  if (!e.repeat) t.click();
});
/* the Time tab's day: n days further, or today for 0 */
function tlGoDay(n) {
  tlDayD = n ? addDays(tlDayD || today(), n) : today();
  tlSel = null;
  rangeKey = "";
  watchRange();
  renderTime();
}
$("time").addEventListener("click", async (e) => {
  const dy = e.target.closest("[data-tlday]");
  if (dy) return tlGoDay(+dy.dataset.tlday);
  const go = e.target.closest("[data-tlgo]");
  if (go) {
    const a = go.dataset.tlgo,
      k = go.dataset.k,
      t = go.dataset.t;
    try {
      if (a === "start") return tlStart(t, k);
      if (a === "since") return tlPopOpen();
      if (a === "disk") return tlDiskAsk();
      if (a === "diskroot") return tlDiskRootOpen();
      if (a === "diskopen")
        return tlDisk.dk?.shell
          ?.openPath(tlDisk.root)
          .catch((x) => toast("Couldn't open the folder: " + (x.message || x)));
      if (a === "full") {
        tlFull = !tlFull;
        try {
          localStorage.setItem("todo-tlfull", tlFull ? "1" : "0");
        } catch (x) {}
        renderTime();
        return;
      }
      if (a === "pause") return tlPause();
      if (a === "resume") return tlResume();
      if (a === "mvrest") return tlMoveBlock(k);
      if (a === "report") {
        tlView = "archive";
        tlArchSel = "w:" + tlWeekKey(tlDayD ? +tlDayD : Date.now());
        tlArchSync().finally(renderTime);
        return;
      }
      if (a === "save") {
        go.disabled = true;
        go.textContent = "Saving …";
        await tlSaveLogs();
        renderTime();
        return;
      }
      if (a === "view") {
        tlView = go.dataset.v;
        if (tlView === "archive") tlArchSync().finally(renderTime);
        else renderTime();
        return;
      }
      if (a === "atog") {
        e.stopPropagation();
        const v = go.dataset.v;
        if (tlArchOpen.has(v)) tlArchOpen.delete(v);
        else tlArchOpen.add(v);
        renderTime();
        return;
      }
      if (a === "asel") {
        tlArchSel = go.dataset.v;
        tlArchOpen.add(go.dataset.v);
        renderTime();
        return;
      }
      if (a === "acsv") {
        const data = tlArchCsv(tlSelRange(tlArchSel)),
          dl = await (window.claude?.use?.("downloads") ?? null);
        if (!dl) return toast("Export is not available in this view");
        const name = "work-log-" + tlArchSel.replace(":", "-") + (tlArchNeedle() ? "-filtered" : "") + ".csv";
        try {
          await dl.save({ filename: name, data });
          toast("CSV saved");
        } catch (x) {
          toast(x && x.code === "declined" ? "Export cancelled" : "Export is not available in this view");
        }
        return;
      }
      if (a === "aprint") {
        document.body.classList.add("printArch");
        try {
          window.print();
        } catch (x) {
          toast("Printing is not available here");
        }
        setTimeout(() => document.body.classList.remove("printArch"), 500);
        return;
      }
      if (a === "arestore") {
        const r = tlArchAll().find((x) => x.id === k && x.removed);
        if (!r) return;
        const it = items.get(r.taskId);
        if (tlMap.has(r.id)) return toast("This entry still exists");
        const link = {
          ...(r.eventKey ? { eventKey: r.eventKey, cat: r.cat } : {}),
          ...(r.blockKey ? { blockKey: r.blockKey } : {}),
        };
        await col
          .doc("_tl_" + r.id)
          .set({
            startMs: r.startMs,
            endMs: r.endMs,
            pauses: r.pauses || [],
            taskId: r.taskId,
            title: it?.title || r.task,
            course: r.part || "",
            activity: r.activity,
            note: r.note,
            source: r.source,
            ...link,
            created: r.created || Date.now(),
            edited: Date.now(),
          });
        toast("Entry restored");
        return;
      }
      if (a === "log") return openLog(null, null, {});
      if (a === "logfor") return openLog(t, null, {});
      if (a === "logplan") {
        const day = new Date(tlDayD || today());
        day.setHours(0, 0, 0, 0);
        const b = tlPlanItems(day).find((x) => x.key === k);
        if (!b) return;
        const data = {
          startMs: b.s,
          endMs: b.e,
          taskId: b.taskId || "",
          title: b.title,
          course: "",
          activity: b.kind === "event" ? tlActFor(b.title) : TL_ACTS[0],
          note: "",
          source: "plan",
          blockKey: b.key,
          created: Date.now(),
          edited: Date.now(),
        };
        if (b.kind === "event") {
          data.eventKey = b.key;
          data.cat = b.cat || "";
        }
        const bad = tlValidate(data, Date.now());
        if (bad) return toast(bad);
        const nid = col.doc().id;
        await col.doc("_tl_" + nid).set(data);
        toast(
          "Logged planned " + tlWhen(data),
          async () => {
            await col.doc("_tl_" + nid).delete();
          },
          8000,
        );
        return;
      }
      if (a === "rlog") {
        const c = tlRevCache.find((x) => x.key === k);
        if (!c) return;
        const data = {
          startMs: c.startMs,
          endMs: c.endMs,
          taskId: c.id,
          title: c.title,
          course: "",
          activity: TL_ACTS[0],
          note: "",
          source: "plan",
          blockKey: "t:" + c.key,
          created: Date.now(),
          edited: Date.now(),
        };
        const bad = tlValidate(data, Date.now());
        if (bad) return toast(bad);
        const nid = col.doc().id;
        await col.doc("_tl_" + nid).set(data);
        toast(
          "Logged planned " + tlWhen(data),
          async () => {
            await col.doc("_tl_" + nid).delete();
          },
          8000,
        );
        return;
      }
      if (a === "rno") {
        await tlReviewSet(k, true);
        toast(
          "Marked not worked",
          async () => {
            await tlReviewSet(k, false);
          },
          6000,
        );
        return;
      }
    } catch (x) {
      toast("Could not save: " + (x.message || x));
    }
    return;
  }
  const sb = e.target.closest("[data-tlsel]");
  if (sb) {
    tlSel = tlSel === sb.dataset.tlsel ? null : sb.dataset.tlsel;
    renderTime();
    return;
  }
  const ed = e.target.closest("[data-tledit]");
  if (ed && ed.dataset.tledit !== "_run") {
    const en = tlMap.get(ed.dataset.tledit);
    if (en) openLog(en.taskId, en.id);
  }
});

