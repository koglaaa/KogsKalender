/* ---- A copy of the app with made-up data and a clock that stands at a busy Friday, for judging a design ----
   Never part of the app: make.js puts this file before the app's code and preview-data.js behind it. Nothing real is read
   or written: appUse() hands out a store and a calendar that live in memory only, localStorage is a copy in memory, there
   is no assistant, no download and no access to the computer, and Date starts at PV_AT. A reload begins again.
   PRIVATE.previewWords {word: word} puts other names into the made-up data. */
const PV_AT = "2026-12-25T14:35:00";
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
  return s;
};
const localStorage = pvMemory();
const PvClock = globalThis.Date,
  pvShift = +new PvClock(PV_AT) - PvClock.now();
const Date = class extends PvClock {
  constructor(...a) {
    if (a.length) super(...a);
    else super(PvClock.now() + pvShift);
  }
  static now() {
    return PvClock.now() + pvShift;
  }
};
const appUse = async (name) => {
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
