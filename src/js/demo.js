/* ---- Demo data: a made-up week on top of the real one ----
   Everything made up is in ONE document, `_demo`, and never in another one. Whoever reads the other documents (the backup in
   Drive, a widget, an older version) does not see it, and taking it away is deleting this document.
     _demo   {name, own: {id: document}, part: {id: what is added to a document that is shared with real data},
              events: [event as Google gives it, with cat], table: a state of Morrow Table}
   Every id of a made-up record contains DM_MARK. With it each write is divided: made-up records go to `_demo`, the rest to its
   own document. Google never gets any of it: events with such an id, and blocks for made-up tasks, are kept in `_demo` too, and
   Morrow Table keeps its share out of the browser's storage and out of the Google Sheet.
   Without the document every function here passes on what it gets.
     dmTake(docs)      what the app reads: the real documents and the demo together
     dmCol(raw)        the collection the app writes to
     dmMcp(use)        the connectors, with the made-up events answered here
     dmEvents(args, list)   a list_events answer with the made-up events of its calendar and time
     dmTableIn(text), dmTableOut(text)   the data of Morrow Table with and without the demo */
const DM_MARK = "demo-data-";
const DM_DOC = "_demo";
/* what was changed in the demo's share of Morrow Table, on this device */
const DM_TABLE_KEY = "morrow-demo-table";
let dm = null,
  dmRaw = null,
  dmReal = new Map(),
  dmQueue = Promise.resolve();
const dmCopy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const dmHas = (text) => typeof text === "string" && text.includes(DM_MARK);

/* ---------- dividing and joining ---------- */
const dmIs = (x) => dmHas(x) || (isObj(x) && Object.values(x).some(dmHas));
function dmStrip(x) {
  if (Array.isArray(x)) return x.filter((v) => !dmIs(v)).map(dmStrip);
  if (!isObj(x)) return x;
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => !dmHas(k) && !dmIs(v)).map(([k, v]) => [k, dmStrip(v)]));
}
/* the made-up records only; undefined when there are none */
function dmPick(x) {
  if (Array.isArray(x)) {
    const list = x.filter(dmIs);
    return list.length ? list : undefined;
  }
  if (!isObj(x)) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    const part = dmHas(k) || dmIs(v) ? v : dmPick(v);
    if (part !== undefined) out[k] = part;
  }
  return Object.keys(out).length ? out : undefined;
}
function dmJoin(real, part) {
  if (part === undefined) return real;
  if (Array.isArray(part)) return [...(Array.isArray(real) ? real : []), ...part];
  if (!isObj(part) || !isObj(real)) return part;
  const out = { ...real };
  for (const [k, v] of Object.entries(part)) out[k] = dmJoin(real[k], v);
  return out;
}

/* ---------- reading ---------- */
/* docs: [[id, data]] */
function dmTake(docs) {
  const before = JSON.stringify(dm?.events || []),
    hit = docs.find(([id]) => id === DM_DOC)?.[1],
    real = docs.filter(([id]) => id !== DM_DOC);
  dmReal = new Map(real);
  dm = hit ? { name: "", ...dmCopy(hit), own: { ...hit.own }, part: { ...hit.part }, events: listOf(hit.events) } : null;
  if (JSON.stringify(dm?.events || []) !== before) dmPlace();
  if (!dm) return real;
  const all = new Map(real);
  for (const [id, part] of Object.entries(dm.part)) all.set(id, dmJoin(all.get(id) || {}, part));
  for (const [id, data] of Object.entries(dm.own)) all.set(id, data);
  if (dm.table) {
    const { stock, shop } = wfSummary(dmTableState(), Date.now(), lfToday()),
      wn = all.get("_wn") || { at: Date.now() };
    all.set("_wn", { ...wn, stock: [...listOf(wn.stock), ...stock], shop: [...listOf(wn.shop), ...shop] });
  }
  return [...all];
}
const dmTasksOnly = (entries) => (dm ? entries.filter((x) => !dmHas(x.taskId) && !dmHas(x.key)) : entries);

/* ---------- writing ---------- */
/* one after the other, each from what the one before has left */
function dmLock(fn) {
  const run = dmQueue.then(fn);
  dmQueue = run.catch(() => {});
  return run;
}
async function dmSave(change) {
  const next = { own: { ...dm.own }, part: { ...dm.part }, events: [...dm.events] };
  change(next);
  await dmRaw.doc(DM_DOC).update(dmCopy(next));
  if (dm) Object.assign(dm, next);
}
/* a new task under a made-up one, or time logged for one, belongs to the demo as a whole */
const dmOwns = (id, data) => dmHas(id) || (!/^_(?!tl_|timer$)/.test(id) && dmIs(data || {}));
function dmDivide(id, fields) {
  const real = {},
    part = {};
  for (const [k, v] of Object.entries(fields)) {
    /* what is ticked on the list of a made-up week has no id that tells whose it is */
    const mine = dmHas(k) || dmIs(v) || (id.startsWith("_mw_") && dm.part[id] && ["have", "bought"].includes(k));
    part[k] = mine ? v : dmPick(v);
    if (!mine) real[k] = dmStrip(v);
  }
  return { real, part };
}
const dmEmpty = (v) => v === null || v === undefined || (typeof v === "object" && !Object.keys(v).length);
async function dmWrite(id, fields, whole) {
  const ref = dmRaw.doc(id),
    own = dm.own[id];
  if (dmOwns(id, fields) || (own && !whole)) {
    if (!whole && !own) throw new Error("not found");
    return dmSave((d) => (d.own[id] = whole ? fields : { ...own, ...fields }));
  }
  if (own) await dmSave((d) => delete d.own[id]);
  const { real, part } = dmDivide(id, fields),
    old = dmReal.get(id),
    had = dm.part[id];
  const nextPart = whole ? part : { ...had, ...part };
  for (const k of Object.keys(nextPart)) if (nextPart[k] === undefined || nextPart[k] === null) delete nextPart[k];
  if (JSON.stringify(nextPart) !== JSON.stringify(had || {}))
    await dmSave((d) => {
      if (Object.keys(nextPart).length) d.part[id] = nextPart;
      else delete d.part[id];
    });
  /* a document that would hold only the demo is not made */
  if (!old) {
    const some = Object.fromEntries(Object.entries(real).filter(([, v]) => !dmEmpty(v)));
    if (Object.keys(some).length || !(had || Object.keys(nextPart).length)) {
      await ref.set(whole ? real : some);
      dmReal.set(id, some);
    }
    return undefined;
  }
  if (whole) await ref.set(real);
  else {
    const diff = Object.fromEntries(Object.entries(real).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(old[k])));
    if (Object.keys(diff).length) await ref.update(diff);
  }
  dmReal.set(id, whole ? real : { ...old, ...real });
  return undefined;
}
async function dmDelete(id) {
  if (dm.own[id] || dm.part[id])
    await dmSave((d) => {
      delete d.own[id];
      delete d.part[id];
    });
  if (!dmHas(id)) await dmRaw.doc(id).delete();
  dmReal.delete(id);
}
async function dmGet(id) {
  if (dm?.own[id]) return { exists: true, data: () => dmCopy(dm.own[id]) };
  const snap = await dmRaw.doc(id).get(),
    part = dm?.part[id];
  if (!part) return snap;
  return { exists: true, data: () => dmJoin(snap.exists ? snap.data() : {}, dmCopy(part)) };
}
function dmCol(raw) {
  dmRaw = raw;
  const doc = (...name) => {
    const ref = raw.doc(...name),
      { id } = ref,
      or = (plain, mine) => (dm ? dmLock(() => (dm ? mine() : plain())) : plain());
    return {
      id,
      get: () => dmGet(id),
      set: (v) => or(() => ref.set(v), () => dmWrite(id, v, true)),
      update: (v) => or(() => ref.update(v), () => dmWrite(id, v, false)),
      delete: () => or(() => ref.delete(), () => dmDelete(id)),
    };
  };
  return {
    doc,
    onSnapshot: (...a) => raw.onSnapshot(...a),
    /* for the backup: the real documents only */
    get: async () => {
      const snap = await raw.get();
      return { metadata: snap.metadata, docs: snap.docs.filter((d) => d.id !== DM_DOC) };
    },
  };
}

/* ---------- the calendar ---------- */
function dmEvents(args, list) {
  const real = list.filter((ev) => !dmHas(ev?.id));
  if (!dm?.events.length) return real;
  const from = args.startTime ? parseDT(args.startTime) : new Date(0),
    to = args.endTime ? parseDT(args.endTime) : new Date(8e15),
    find = String(args.fullText || "").toLowerCase();
  const fits = (ev) =>
    calIds?.[ev.cat] === args.calendarId && evStart(ev) < to && evEnd(ev) > from && (!find || ev.summary.toLowerCase().includes(find));
  return [...real, ...dmCopy(dm.events.filter(fits))];
}
/* into the calendars that are loaded already, without asking Google again */
function dmPlace() {
  if (!calIds) return;
  const [s, e] = rangeNow(),
    t = today();
  for (const cat of Object.keys(evs)) evs[cat] = dmEvents(rangeArgs(cat, s, e), evs[cat] || []);
  for (const cat of Object.keys(tevs)) tevs[cat] = dmEvents(rangeArgs(cat, t, addDays(t, 1)), tevs[cat] || []);
}
/* is a new event for something made up? It is known by the name in its title */
function dmForDemo(summary) {
  const names = [...Object.values(dm.own), ...Object.values(dm.part).flatMap((p) => Object.values(p.batches || {})), ...dm.events];
  return names.some((x) => {
    const name = x?.title || x?.name || x?.summary;
    return name?.length > 3 && String(summary || "").includes(name);
  });
}
function dmCalendar(tool, a) {
  const at = (t) => ({ dateTime: t }),
    ev = dm.events.find((x) => x.id === a.eventId);
  if (tool === "create_event") {
    const cat = Object.keys(calIds || {}).find((k) => calIds[k] === a.calendarId) || "Privat",
      id = DM_MARK + dmRaw.doc().id,
      made = { id, cat, summary: a.summary || "", description: a.description || "", location: a.location || "", status: "confirmed", start: at(a.startTime), end: at(a.endTime) };
    return dmSave((d) => d.events.push(made)).then(() => ({ payload: { id } }));
  }
  if (!ev) return Promise.reject({ code: "not_found", message: "not found" });
  if (tool === "get_event") return Promise.resolve({ payload: { event: dmCopy(ev) } });
  if (tool === "delete_event") return dmSave((d) => (d.events = d.events.filter((x) => x.id !== ev.id))).then(() => ({ payload: {} }));
  const next = { ...ev };
  for (const k of ["summary", "description", "location"]) if (a[k] !== undefined) next[k] = a[k];
  if (a.startTime) next.start = at(a.startTime);
  if (a.endTime) next.end = at(a.endTime);
  return dmSave((d) => (d.events = d.events.map((x) => (x.id === ev.id ? next : x)))).then(() => ({ payload: {} }));
}
const dmMcp = async (use) => {
  const m = await use;
  return m && {
    watchTool: (...a) => m.watchTool(...a),
    invalidate: (...a) => m.invalidate?.(...a),
    callTool(server, tool, args, ...more) {
      if (server === GC && (dmHas(args?.eventId) || (dm && tool === "create_event" && dmForDemo(args?.summary)))) {
        if (!dm) return Promise.reject({ code: "not_found", message: "not found" });
        return dmLock(async () => {
          const r = await dmCalendar(tool, args);
          if (tool !== "get_event") dmPlace();
          return r;
        });
      }
      return m.callTool(server, tool, args, ...more);
    },
  };
};

/* ---------- Morrow Table ---------- */
const DM_TABLES = ["foods", "diary", "lots", "recipes", "shop", "buys", "hints", "marks"];
/* the demo's share as it is on this device */
function dmTableState() {
  try {
    const own = JSON.parse(localStorage.getItem(DM_TABLE_KEY) || "null");
    if (own?.made === dm.made) return own.state;
  } catch (e) {
    console.warn("demo", e);
  }
  return dm.table;
}
/* {real, demo}: what hangs on a made-up record goes with it, such as the moves of its stock or an item bought for its recipe */
function dmTableDivide(state) {
  const real = { ...state },
    demo = {},
    dishes = new Set(Object.values(dm.table.recipes || {}).map((r) => r.name)),
    lots = new Set();
  const mine = (id, r) => dmHas(id) || JSON.stringify(r).includes(DM_MARK) || lots.has(r?.lotId) || (r?.need || []).some((n) => dishes.has(n));
  for (const name of ["lots", "moves", "tomb", ...DM_TABLES.filter((t) => t !== "lots")]) {
    if (!isObj(state[name])) continue;
    real[name] = {};
    demo[name] = {};
    for (const [id, r] of Object.entries(state[name])) {
      const it = mine(id, r);
      if (it && name === "lots") lots.add(id);
      (it ? demo : real)[name][id] = r;
    }
  }
  return { real, demo };
}
/* a text is the state itself or a file {app, state} */
function dmTableEdit(text, change) {
  if (!dm?.table || typeof text !== "string") return text;
  try {
    const x = JSON.parse(text),
      file = isObj(x?.state);
    return JSON.stringify(file ? { ...x, state: change(x.state) } : change(x));
  } catch (e) {
    console.error(e);
    return text;
  }
}
const dmTableOut = (text) => dmTableEdit(text, (state) => dmTableDivide(state).real);
const dmTableIn = (text) =>
  dmTableEdit(text || '{"v":1,"rev":0}', (state) => {
    const out = { ...state };
    for (const [name, table] of Object.entries(dmTableState())) out[name] = { ...out[name], ...table };
    return out;
  });
/* called with everything that Morrow Table stores */
function dmTableKeep(text) {
  if (!dm?.table) return;
  try {
    localStorage.setItem(DM_TABLE_KEY, JSON.stringify({ made: dm.made, state: dmTableDivide(JSON.parse(text)).demo }));
  } catch (e) {
    console.warn("demo", e);
  }
}

/* ---------- away with it ---------- */
LF_ACT.dmRemove = async () => {
  if (!dm) return;
  const text = "Everything made up disappears at once from the calendar, tasks, goals, meals, shopping and ledger. Your own data stays as it is.";
  if (!(await lfAsk({ title: "Remove demo data?", text, yes: "Remove demo data", danger: true }))) return;
  try {
    await dmLock(() => dmRaw.doc(DM_DOC).delete());
  } catch (e) {
    fail(e);
    return;
  }
  dm = null;
  dmPlace();
  try {
    localStorage.removeItem(DM_TABLE_KEY);
  } catch (e) {
    console.warn("demo", e);
  }
  /* Morrow Table starts again from its own data */
  if (wtApp.frame) wtMake(wtApp.sheet);
  if ($("wsSetDlg")?.open) $("wsSetDlg").close();
  toast("Demo data removed");
};
