// ---------- Diktieren ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
if (SR) {
  $("mic").hidden = false;
  $("mic").addEventListener("click", () => {
    if (rec) {
      rec.stop();
      return;
    }
    try {
      rec = new SR();
      rec.lang = navigator.language || "en-GB";
      rec.interimResults = true;
      const base = $("aiq").value ? $("aiq").value.trim() + " " : "";
      rec.onresult = (e) => {
        $("aiq").value = base + [...e.results].map((r) => r[0].transcript).join("");
      };
      rec.onerror = (e) => {
        renderPending(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? "The microphone isn't allowed here. Use your phone keyboard's microphone."
            : "Dictation didn't work.",
        );
      };
      rec.onend = () => {
        rec = null;
        $("mic").classList.remove("on");
        $("mic").setAttribute("aria-label", "Dictate");
      };
      rec.start();
      $("mic").classList.add("on");
      $("mic").setAttribute("aria-label", "Stop dictation");
    } catch {
      rec = null;
      renderPending("Dictation is not available here.");
    }
  });
}

/* ---- the documents of the collection, sorted into what the app keeps ---- */
/* A document can come from an older version or another tool and hold a field of the wrong kind. Reading leaves such a
   field out, so that one bad document never stops the whole app; what is stored stays as it is. */
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const listOf = (x) => (Array.isArray(x) ? x.filter(isObj) : []);
const isDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d/.test(x) && !isNaN(parse(x));
const isSpan = (p) => isObj(p) && isDay(p.start) && isDay(p.end) && !isNaN(parseDT(p.start)) && !isNaN(parseDT(p.end));
/* the named fields that are there and fail the check get the value of to(x), or are left out */
function tidy(doc, names, good, to) {
  for (const k of names)
    if (doc[k] != null && !good(doc[k])) {
      if (to) doc[k] = to(doc[k]);
      else delete doc[k];
    }
}
const isText = (x) => typeof x === "string",
  isList = (x) => Array.isArray(x) && x.every(isObj),
  asText = (x) => (typeof x === "object" ? "" : String(x));
/* [ids that begin with, what to put in order] */
const TIDY = [
  [/^_tl_|^_timer$/, (x) => (tidy(x, ["title", "course", "note", "cat"], isText, asText), tidy(x, ["pauses"], isList, listOf))],
  [/^_ar_/, (x) => tidy(x, ["entries", "blocks", "events"], isList, listOf)],
  [
    /^_dp_/,
    (x) => {
      const known = (e) => isObj(e) && isText(e.key) && typeof e.s === "number" && typeof e.e === "number";
      tidy(x, ["extras"], (l) => Array.isArray(l) && l.every(known), (l) => listOf(l).filter(known));
      tidy(x, ["moves"], isObj);
      if (x.moves) tidy(x.moves, Object.keys(x.moves), isObj);
    },
  ],
  [/^_life_/, (x) => tidy(x, ["modes"], isList, listOf)],
  [/^_lg_/, (x) => (tidy(x, ["name"], isText, asText), tidy(x, ["steps", "hist"], isList, listOf))],
  [
    /^_lc_/,
    (x) => {
      const keys = Object.keys(x);
      tidy(x, keys.filter((k) => k.startsWith("c_")), (c) => isObj(c) && isDay(c.d));
      tidy(x, keys.filter((k) => k.startsWith("b_")), isObj);
    },
  ],
  [/^_lh_/, (x) => tidy(x, Object.keys(x).filter((k) => k.startsWith("w_")), (w) => isObj(w) && isDay(w.d))],
  [
    /^_ws$/,
    (x) => {
      tidy(x, ["order"], Array.isArray);
      tidy(x, ["cards", "scopes"], isObj);
      for (const k of ["order", "cards", "scopes"]) if (x[k] === null) delete x[k];
    },
  ],
  [/^_wn$/, (x) => Object.assign(x, { stock: listOf(x.stock), shop: listOf(x.shop) })],
  [/^_wa$/, (x) => tidy(x, ["msgs"], isList, listOf)],
  [
    /^[^_]/,
    (x) => {
      tidy(x, ["note", "repeat"], isText, asText);
      tidy(x, ["due"], (d) => d === "" || isDay(d));
      tidy(x, ["time"], (t) => t === "" || (isText(t) && /^\d\d:\d\d/.test(t)));
      tidy(x, ["plan", "lastPlan"], isSpan);
      tidy(x, ["subs"], isList, (subs) => listOf(Array.isArray(subs) ? subs.map((s) => (isText(s) ? { t: s, d: false } : s)) : []));
    },
  ],
];
function tidyDoc(id, data) {
  if (!isObj(data)) return data;
  const x = { ...data };
  for (const [ids, put] of TIDY) if (ids.test(id)) put(x);
  return x;
}
const hasStart = (x) => !!x && typeof x.startMs === "number";
/* settings and templates take effect at once, a task is every other document with a title */
function readOtherDoc(out, id, x) {
  /* first of all: Life documents are never tasks */
  if (lfRead(out.lf, id, x) || wsRead(id, x)) return;
  if (id === "_review") out.dismissed = Array.isArray(x?.dismissed) ? x.dismissed : [];
  else if (id === "_settings") {
    if (x?.hours) setWH(x.hours);
  } else if (id === "_templates") {
    if (Array.isArray(x?.list)) dkTpl = x.list;
  } else if (x && typeof x.title === "string") out.items.set(id, { ...x, id });
}
/* "_tl_" a time entry, "_ar_" a week of the archive, "_dp_" the plan of a day */
function readDoc(out, id, x) {
  if (id.startsWith("_tl_")) {
    if (hasStart(x)) out.entries.set(id.slice(4), { ...x, id: id.slice(4) });
  } else if (id === "_timer") out.timer = hasStart(x) ? { ...x } : null;
  else if (id.startsWith("_ar_")) out.archive.set(id, x || {});
  else if (id.startsWith("_dp_")) out.dayPlans[id.slice(4)] = x || {};
  else readOtherDoc(out, id, x);
}
function readDocs(docs) {
  wsDocs.clear();
  const out = {
    items: new Map(),
    entries: new Map(),
    timer: null,
    archive: new Map(),
    dismissed: [],
    dayPlans: {},
    lf: lfEmpty(),
  };
  for (const d of docs) readDoc(out, d.id, tidyDoc(d.id, d.data()));
  return out;
}

/* which documents of a snapshot differ from the one before: "" none, "archive" only weeks of the archive, else "all".
   Each write of the app comes back as a snapshot, the archive writes one per week, and other devices send the same again */
let docTexts = new Map(),
  docsFrom = null;
function docsChanged(docs, fromCache) {
  const next = new Map(docs.map((d) => [d.id, JSON.stringify(d.data())])),
    was = docTexts;
  docTexts = next;
  if (docsFrom !== fromCache) {
    docsFrom = fromCache;
    return "all";
  }
  const ids = [...next.keys(), ...was.keys()].filter((id) => next.get(id) !== was.get(id));
  return !ids.length ? "" : ids.every((id) => id.startsWith("_ar_")) ? "archive" : "all";
}

renderTabs();
render();
if (tab !== "aufgaben") startCal();
const timer = setTimeout(() => {
  $("status").textContent = loaded
    ? "Slow connection, data may be out of date."
    : "Storage not reachable yet. Please open while signed in to Claude.";
}, 10000);
(async () => {
  try {
    db = await window.claude?.use?.("db");
  } catch {
    db = null;
  }
  if (!db) {
    clearTimeout(timer);
    $("status").textContent = "Storage not available. Please open while signed in to Claude.";
    return;
  }
  col = dmCol(db.collection("todos"));
  col.onSnapshot(
    (snap) => {
      const docs = dmTake(snap.docs.map((d) => [d.id, d.data()])).map(([id, x]) => ({ id, data: () => x })),
        change = docsChanged(docs, !!snap.metadata.fromCache);
      if (change !== "all") {
        /* the archive is shown under Time and in the reviews of Goals */
        if (change) tlArch = readDocs(docs).archive;
        if (change && (tab === "time" || tab === "life")) refresh();
        return void lfImport();
      }
      const read = readDocs(docs);
      items = read.items;
      tlMap = read.entries;
      tlTimer = read.timer;
      tlDismissed = new Set(read.dismissed);
      tlDayPlans = read.dayPlans;
      tlArch = read.archive;
      lf = read.lf;
      tlPaintChip();
      loaded = true;
      if (!snap.metadata.fromCache) {
        archReady = true;
        tlArchSoon();
        lfImport();
      }
      if (calIds) setTimeout(reconcile, 50);
      if (!snap.metadata.fromCache) {
        clearTimeout(timer);
        $("status").textContent = "Saved in your Claude account, the same on all devices.";
        $("status").classList.add("ok");
      }
      refresh();
    },
    () => {
      clearTimeout(timer);
      loaded = true;
      $("status").textContent = "Lost connection to storage. Reload the page.";
      render();
    },
  );
})();
/* the installed app notes once per version that it runs and which name it was opened under, in _ws.app */
async function noteApp(icon) {
  while (!loaded) await new Promise((r) => setTimeout(r, 1000));
  const old = wsSet().app;
  if (old?.v === APP_VERSION && old.icon === icon) return;
  await wsSave({ app: { v: APP_VERSION, at: Date.now(), icon, size: innerWidth + "x" + innerHeight } });
}
// ---- desktop app: own icon on the taskbar, install button
(async () => {
  try {
    const dk = await window.claude?.use?.("desktop");
    if (!dk) return;
    tlDiskInit(dk).catch((e) => console.error(e));
    lfNotifyInit(dk).catch((e) => console.error(e));
    wuInit(dk);
    if (dk.app?.dock)
      dk.app.dock.setIcon(document.querySelector('link[rel="icon"][type="image/png"]').href).then(
        (r) => noteApp(r?.written ? "set" : "kept for the next install"),
        (e) => {
          console.warn("the taskbar icon could not be set", e);
          return noteApp("failed: " + e.message);
        },
      ).catch((e) => console.error(e));
    else if (dk.install) {
      const b = $("instApp"),
        st0 = await dk.install.state();
      if (st0 === "available" || (st0 === "installed" && dk.install.open)) {
        b.hidden = false;
        b.textContent = st0 === "installed" ? "Open app" : "Install app";
        b.onclick = async () => {
          const r = await (st0 === "installed" ? dk.install.open() : dk.install.request()).catch(() => null);
          if (r === "installed" || r === "opened") b.hidden = true;
        };
      }
    }
  } catch {
    /* no desktop functions here: the install button stays hidden */
  }
})();
// ---- desktop chrome placement: tabs in header row, week controls on the calendar
// render() and renderTabs() call these; on a phone everything stays in the bar
function parkCalCtl() {
  const home = $("barRow"),
    c = $("calCtl");
  if (c.parentElement !== home) home.appendChild(c);
}
/* the name of the product; a phone has room for its mark and the name of the page */
function setH1(desk) {
  const mark = brandLogo(desk ? "plan" : wsProduct(), { mark: !desk });
  lfHtml(document.querySelector(".htop h1"), desk ? mark : `${mark}<span>${esc(wsPhoneTitle())}</span>`);
}
function placeChrome() {
  const home = $("barRow"),
    fl = document.querySelector(".filters"),
    desk = !isPhone();
  document.body.classList.toggle("deskchrome", desk);
  const ht = document.querySelector(".htop"),
    h1 = ht.querySelector("h1");
  setH1(desk);
  if (!desk) {
    if ($("tabs").parentElement !== home) home.prepend($("tabs"));
    if ($("ai").parentElement === ht) ht.after($("ai"));
    if ($("sum").parentElement !== ht) h1.after($("sum"));
    parkCalCtl();
    return;
  }
  if ($("tabs").parentElement !== fl) fl.prepend($("tabs"));
  if ($("ai").parentElement !== ht) h1.after($("ai"));
  if ($("sum").parentElement !== fl) $("tabs").after($("sum"));
  const host = tab === "plan" ? $("plan") : tab === "kalender" ? $("cal") : null;
  if (!host) {
    parkCalCtl();
    return;
  }
  let sl = host.querySelector(":scope>.calslot");
  if (!sl && tab === "plan") sl = host.querySelector(".pwrap.ov>.calslot");
  if (!sl) {
    sl = document.createElement("div");
    sl.className = "calslot";
    const ov = host.querySelector(":scope>.pwrap.ov");
    if (ov) ov.prepend(sl);
    else {
      const pw = host.querySelector(":scope>.pwrap,:scope>.calwrap,:scope>.month");
      host.insertBefore(sl, pw || host.firstChild);
    }
  }
  if ($("calCtl").parentElement !== sl) {
    sl.appendChild($("calCtl"));
    requestAnimationFrame(() => {
      if (!$("calMode").hidden) slideInd($("calMode"));
    });
  }
}
addEventListener("resize", () => {
  parkCalCtl();
  placeChrome();
});
placeChrome();
render();
/* until here the page was not shown: it would first stand without its sidebar and then jump */
document.body.classList.remove("boot");
