/* ---- Preview: the whole app with made-up data and a clock that stands at a busy Friday ----
   For judging a design with a full day in it. While it is on, nothing real is read or written: appUse() hands out a store
   and a calendar that live in memory only, localStorage is a copy in memory, there is no assistant, no download and no
   access to the computer, and Date starts at PV_AT. A reload begins again; switching it off (sidebar, header of Today or
   Settings) reloads the app with the real data, which was never touched.
   This part comes first: the constants below take the place of the browser's own Date and localStorage in the whole app.
     pvOn            is it on? On a computer yes, until it was switched off there (PV_KEY). Never on a phone
     appUse(name)    what window.claude.use() gives, or its stand-in
   PRIVATE.previewWords {word: word} puts other names into the made-up data. */
const PV_KEY = "morrow-example";
const PV_AT = "2026-12-25T14:35:00";
const pvStore = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
const pvOn = (() => {
  try {
    return pvStore.getItem(PV_KEY) !== "off" && matchMedia("(min-width:701px)").matches;
  } catch {
    return false;
  }
})();
/* the methods stand on the prototype, so that Object.keys() gives the stored keys as it does for the real one */
class PvStorage {
  getItem(k) {
    return Object.hasOwn(this, k) ? this[k] : null;
  }
  setItem(k, v) {
    this[k] = String(v);
  }
  removeItem(k) {
    delete this[k];
  }
}
const pvMemory = () => {
  const s = new PvStorage();
  /* how the app looks on this computer; none of the data */
  for (const k of ["todo-ui", "todo-size", "todo-density", "todo-ws-fold"]) {
    const v = pvStore?.getItem(k);
    if (v != null) s[k] = v;
  }
  return s;
};
const localStorage = pvOn ? pvMemory() : (pvStore ?? new PvStorage());
const PvClock = globalThis.Date,
  pvShift = pvOn ? +new PvClock(PV_AT) - PvClock.now() : 0;
const Date = pvOn
  ? class extends PvClock {
      constructor(...a) {
        if (a.length) super(...a);
        else super(PvClock.now() + pvShift);
      }
      static now() {
        return PvClock.now() + pvShift;
      }
    }
  : PvClock;
function pvSet(on) {
  try {
    pvStore.setItem(PV_KEY, on ? "on" : "off");
  } catch (e) {
    console.warn("preview", e);
  }
  location.reload();
}
const appUse = async (name) => {
  if (!pvOn) return (await window.claude?.use?.(name)) ?? null;
  /* the first call comes while the parts below are still being read */
  await null;
  return { db: pvDb, mcp: pvMcp }[name]?.() ?? null;
};

/* ---------- a store and a calendar in memory ---------- */
let pvData = null;
const pvAll = () => (pvData ||= pvFixture());
const pvCopy = (x) => (x === undefined ? undefined : structuredClone(x));
function pvDb() {
  const { docs } = pvAll(),
    heard = [];
  let n = 0;
  const snap = () => ({ metadata: { fromCache: false }, docs: [...docs].map(([id, x]) => ({ id, exists: true, data: () => pvCopy(x) })) }),
    tell = () => setTimeout(() => heard.forEach((f) => f(snap())), 0);
  const doc = (id = "pv-new-" + ++n) => ({
    id,
    get: async () => ({ exists: docs.has(id), data: () => pvCopy(docs.get(id)) }),
    set: async (x) => void (docs.set(id, pvCopy(x)), tell()),
    update: async (x) => {
      if (!docs.has(id)) throw new Error("not found");
      docs.set(id, { ...docs.get(id), ...pvCopy(x) });
      tell();
    },
    delete: async () => void (docs.delete(id), tell()),
  });
  return { collection: () => ({ doc, get: async () => snap(), onSnapshot: (f) => (heard.push(f), tell()) }) };
}
function pvMcp() {
  const { events } = pvAll(),
    heard = new Set();
  let n = 0;
  const at = (x) => +new Date(x.dateTime || x.date),
    find = (id) => events.find((e) => e.id === id);
  const list = (a) => ({ payload: { events: pvCopy(events.filter((e) => e.cal === a.calendarId && at(e.end) > +new Date(a.startTime) && at(e.start) < +new Date(a.endTime))) } });
  const tell = () => setTimeout(() => heard.forEach((w) => w.f({ type: "data", result: list(w.a) })), 0);
  const tools = {
    list_calendars: () => ({ payload: { calendars: [["u", "Uni"], ["t", "Tutoring"], ["p", "Privat"]].map(([id, summary]) => ({ id, summary })) } }),
    list_events: list,
    get_event: (a) => ({ payload: { event: pvCopy(find(a.eventId)) } }),
    create_event: (a) => {
      const id = "pv-made-" + ++n;
      events.push({ id, cal: a.calendarId, summary: a.summary || "", description: a.description || "", status: "confirmed", start: { dateTime: a.startTime }, end: { dateTime: a.endTime } });
      tell();
      return { payload: { id } };
    },
    update_event: (a) => {
      const e = find(a.eventId);
      if (!e) throw Object.assign(new Error("not found"), { code: "not_found" });
      for (const k of ["summary", "description", "location"]) if (a[k] !== undefined) e[k] = a[k];
      if (a.startTime) e.start = { dateTime: a.startTime };
      if (a.endTime) e.end = { dateTime: a.endTime };
      tell();
      return { payload: {} };
    },
    delete_event: (a) => {
      const i = events.findIndex((e) => e.id === a.eventId);
      if (i >= 0) events.splice(i, 1);
      tell();
      return { payload: {} };
    },
  };
  return {
    invalidate: async () => tell(),
    watchTool(server, tool, a, f) {
      if (!tools[tool]) return () => {};
      const w = { a, f };
      heard.add(w);
      setTimeout(() => f({ type: "data", result: list(a) }), 0);
      return () => heard.delete(w);
    },
    async callTool(server, tool, a) {
      if (!tools[tool]) throw Object.assign(new Error("not in the preview"), { code: "not_granted" });
      return tools[tool](a);
    },
  };
}
