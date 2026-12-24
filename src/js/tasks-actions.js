function nextDue(it) {
  const base = it.due && parse(it.due) > today() ? parse(it.due) : it.due ? parse(it.due) : today();
  let d = new Date(base);
  const dom = +it.repeatDom || base.getDate();
  const step = () => {
    if (it.repeat === "daily") d = addDays(d, 1);
    else if (it.repeat === "weekly") d = addDays(d, 7);
    else if (it.repeat === "biweekly") d = addDays(d, 14);
    else {
      const y = d.getFullYear(),
        m = d.getMonth() + 1;
      d = new Date(y, m, Math.min(dom, new Date(y, m + 1, 0).getDate()));
    }
  };
  step();
  while (d < today()) step();
  return ymd(d);
}
/* the same id on every device for the copy that follows task id on that date (two FNV-1a hashes) */
function copyId(id, due) {
  const hash = (seed) => {
    let h = seed;
    for (const c of id + "|" + due) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };
  return "r-" + hash(2166136261) + hash(84696351) + "-" + due.replace(/-/g, "");
}
/* true when another device has already made that copy */
const copyExists = async (nid) => items.has(nid) || (await col.doc(nid).get()).exists;
const SAVEPART = "Saving failed for part of this.";
/* a fresh, open copy of a task: nothing of its block, its done state or its part tasks */
function cloneTask(it) {
  const c = { ...bare(it), done: false, created: Date.now(), subs: liveSubs(it).map((s) => ({ t: s.t, d: false })) };
  for (const k of ["doneAt", "plan", "lastPlan", "planGone", "nextMade", "parent", "progress", "rest"]) delete c[k];
  return c;
}
/* true when reopened and, where a block had been removed, that block is back */
async function reopenDoc(id, rel) {
  const x = items.get(id);
  if (!x) return false;
  const b = bare(x);
  b.done = false;
  delete b.doneAt;
  delete b.nextMade;
  let np = null;
  if (rel) {
    np = await rel.restore().catch(() => null);
    if (np) {
      b.plan = np;
      delete b.lastPlan;
      delete b.planGone;
    }
  }
  if (await put(id, b)) {
    if (np)
      for (const o of items.values())
        if (o.id !== id && o.plan?.eventId === rel.plan.eventId) await patch(o.id, { plan: { ...np } });
    return !rel || !!np;
  }
  if (np) toast(await dropBlock(np, null), null, 10000);
  return false;
}
/* mark done and remove its future block: the removed block (or null), false when it could not be saved */
async function closeDoc(id) {
  const x = items.get(id);
  if (!x || x.done) return null;
  const b = bare(x);
  b.done = true;
  b.doneAt = Date.now();
  let rel = null;
  if (x.plan) {
    rel = await releaseBlock(x);
    if (rel) {
      b.lastPlan = rel.plan;
      delete b.plan;
    }
  }
  return (await put(id, b)) ? rel : false;
}
/* true when the task was ticked or reopened, false when nothing was done */
const toggledAt = new Map(),
  TOGGLE_GAP_MS = 700;
async function toggle(id, fromUndo, quiet) {
  if (!items.get(id) || !col || toggling.has(id)) return false;
  /* a second click right after the first one would act on a screen that is not redrawn yet; an Undo may */
  if (!fromUndo && Date.now() - toggledAt.get(id) < TOGGLE_GAP_MS) return false;
  toggling.add(id);
  toggledAt.set(id, Date.now());
  try {
    const it = items.get(id);
    return await (it.done ? reopenTask(id, it) : finishTask(id, it, quiet));
  } finally {
    toggling.delete(id);
  }
}
/* reopening brings a removed future block back */
async function restoreBlock(id, it, data) {
  if (!it.lastPlan?.end || it.plan || !(parseDT(it.lastPlan.end) > new Date())) return "";
  try {
    const p = it.lastPlan,
      r2 = await mcp.callTool(GC, "create_event", {
        summary: it.title,
        calendarId: p.calId,
        startTime: iso(parseDT(p.start)),
        endTime: iso(parseDT(p.end)),
        description: APPMARK,
      }),
      nid = evIdOf(r2);
    if (!nid) return "";
    const d3 = { ...data, plan: { ...p, eventId: nid } };
    delete d3.lastPlan;
    delete d3.planGone;
    if (!(await put(id, d3))) return " · " + (await dropBlock(d3.plan, null));
    await refreshCalendar();
    return " · block " + planTxt(d3.plan) + " is back";
  } catch (x) {
    console.error(x);
    return " · its block could not be restored";
  }
}
async function reopenTask(id, it) {
  const par = partOf(it),
    data = bare(it);
  data.done = false;
  delete data.doneAt;
  if (!(await put(id, data))) return false;
  let back = await restoreBlock(id, it, data);
  if (par && par.done) {
    const pd = bare(par);
    pd.done = false;
    delete pd.doneAt;
    if (!(await put(par.id, pd))) back += " · " + SAVEPART;
  }
  toast(
    (par ? "Reopened part: " + partName(it) : "Reopened: " + it.title) + back,
    async () => {
      await closeDoc(id);
      if (par && par.done) await put(par.id, { ...bare(items.get(par.id)), done: true, doneAt: Date.now() });
    },
    6000,
  );
  return true;
}
/* the next copy of a repeating task; data is the finished task and gets nextMade */
async function repeatTask(id, it, data, bad) {
  if (!(it.repeat && REP[it.repeat] && !it.nextMade)) return null;
  const nx = { ...cloneTask(it), due: nextDue(it) };
  /* a monthly task keeps its day: 31.1. is followed by 28.2. and then 31.3. */
  if (it.repeat === "monthly") nx.repeatDom = +it.repeatDom || (it.due ? parse(it.due) : today()).getDate();
  const nid = copyId(id, nx.due),
    fail = () => {
      bad.push("The next one could not be created.");
      return null;
    };
  let there;
  try {
    there = await copyExists(nid);
  } catch (e) {
    console.error(e);
    return fail();
  }
  if (!there && !(await put(nid, nx))) return fail();
  data.nextMade = true;
  if (await put(id, data)) return there ? null : nid;
  delete data.nextMade;
  if (!there) await delDocs([nid]);
  return fail();
}
async function releaseDone(id, it, data, bad) {
  if (!it.plan) return null;
  const rel = await releaseBlock(it);
  if (!rel) return null;
  const d2 = { ...data, lastPlan: rel.plan };
  delete d2.plan;
  if (!(await put(id, d2))) bad.push("The block was removed, but the task could not be updated.");
  return rel;
}
async function finishParent(id, par, bad) {
  if (!par || par.done || liveSubs(par).some((s) => s.child !== id && !subDone(s))) return false;
  const pd = bare(par);
  pd.done = true;
  pd.doneAt = Date.now();
  if (await put(par.id, pd)) return true;
  bad.push(SAVEPART);
  return false;
}
function doneMsg(id, it, par, parDone, kids, next) {
  if (par) {
    const l = liveSubs(par),
      n = l.length,
      k = l.filter((s) => s.child === id || subDone(s)).length;
    return parDone
      ? "All parts done: " + par.title + " is finished"
      : "Part done: " + partName(it) + " · " + k + " of " + n;
  }
  return "Done: " + it.title + (kids ? " · with " + kids + (kids === 1 ? " open part" : " open parts") : "") + next;
}
/* quiet: no message; returns {undo, warn} for the caller's own message */
async function finishTask(id, it, quiet) {
  const par = partOf(it),
    data = bare(it),
    bad = [];
  data.done = true;
  data.doneAt = Date.now();
  if (!(await put(id, data))) return false;
  const nextId = await repeatTask(id, it, data, bad),
    rel = await releaseDone(id, it, data, bad);
  const kidsClosed = [];
  for (const k of kidDocs(it))
    if (!k.done) {
      const r = await closeDoc(k.id);
      if (r === false) bad.push(SAVEPART);
      else kidsClosed.push({ id: k.id, rel: r });
    }
  const parDone = await finishParent(id, par, bad);
  /* true when everything is as before */
  const undo = async () => {
    let ok = await reopenDoc(id, rel);
    if (nextId && (await delDocs([nextId]))) ok = false;
    for (const k of kidsClosed) if (!(await reopenDoc(k.id, k.rel))) ok = false;
    if (parDone && !(await reopenDoc(par.id, null))) ok = false;
    return ok;
  };
  if (quiet) return { undo, warn: bad };
  const next = nextId ? " · next on " + dshort(parse(items.get(nextId)?.due || nextDue(it))) : "";
  const blk = rel
    ? " · block " + planTxt(rel.plan) + " removed"
    : kidsClosed.some((k) => k.rel)
      ? " · open blocks removed"
      : "";
  const msg =
    doneMsg(id, it, par, parDone, kidsClosed.length, next) + (par && !parDone ? "" : blk) + warnTxt([...new Set(bad)]);
  const planMin = pDur(it);
  toast(
    msg,
    undo,
    8000,
    planMin > 0 && !tlNoOffer && !(par && !parDone)
      ? {
          label: "Log " + tlFmt(planMin) + " planned",
          fn: () => openLog(id, null, { minutes: planMin, start: it.plan.start }),
        }
      : null,
  );
  return true;
}
async function toggleSub(id, i, tst) {
  const it = items.get(id);
  if (!it || !Array.isArray(it.subs) || !it.subs[i]) return;
  const data = bare(it),
    now = !it.subs[i].d;
  data.subs = it.subs.map((s, k) => (k === i ? { ...s, d: now } : { ...s, d: !!s.d }));
  const allDone = now && !it.done && liveSubs(data).every(subDone);
  const wasDone = !now && it.done;
  if (allDone) {
    data.done = true;
    data.doneAt = Date.now();
  }
  if (wasDone) {
    data.done = false;
    delete data.doneAt;
  }
  if (!(await put(id, data))) return;
  let rel = null,
    bad = "";
  if (allDone && it.plan) {
    rel = await releaseBlock(items.get(id));
    if (rel) {
      const d2 = bare(items.get(id));
      d2.lastPlan = rel.plan;
      delete d2.plan;
      if (!(await put(id, d2))) bad = " · " + SAVEPART;
    }
  }
  if (!tst) return;
  const l = liveSubs(data),
    n = l.length,
    k = l.filter(subDone).length,
    t = it.subs[i].t;
  const undo = async () => {
    const x = items.get(id);
    if (!x) return;
    const b = bare(x);
    b.subs = x.subs.map((s, q) => (q === i ? { ...s, d: !now } : s));
    if (allDone) {
      b.done = false;
      delete b.doneAt;
      if (rel) {
        const np = await rel.restore().catch(() => null);
        if (np) {
          b.plan = np;
          delete b.lastPlan;
        }
      }
    }
    if (wasDone) {
      b.done = true;
      b.doneAt = Date.now();
    }
    if (!(await put(id, b))) {
      if (rel && b.plan) toast(await dropBlock(b.plan, null), null, 10000);
    } else if (rel && !b.plan) toast("Undo: " + blocksLost(1), null, 10000);
  };
  toast(
    (allDone
      ? "All parts done: " + it.title + " is finished"
      : now
        ? "Part done: " + t + " · " + k + " of " + n
        : "Reopened part: " + t) + bad,
    undo,
    6000,
  );
}

function setCat(c) {
  fCat = c;
  $("fCat").innerHTML = CATS.map(
    (k) =>
      `<button type="button" class="chip" data-fcat="${k}" aria-pressed="${k === c}"><span class="dot d-${k}"></span>${k}</button>`,
  ).join("");
  if ($("fBlockNote")) syncBlock();
}
function bdOpts(v) {
  const D = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480],
    l = D.includes(v) || !v ? D : [...D, v].sort((a, b) => a - b);
  return (
    (v ? "" : `<option value="" selected>–</option>`) +
    l.map((m) => `<option value="${m}"${m === v ? " selected" : ""}>${effTxt(m)}</option>`).join("") +
    `<option value="__c">Other …</option>`
  );
}
