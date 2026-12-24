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
  for (const d of docs) readDoc(out, d.id, d.data());
  return out;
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
  col = db.collection("todos");
  col.onSnapshot(
    (snap) => {
      const read = readDocs(snap.docs);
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
// ---- desktop app: own icon on the taskbar, install button
(async () => {
  try {
    const dk = await window.claude?.use?.("desktop");
    if (!dk) return;
    tlDiskInit(dk).catch((e) => console.error(e));
    lfNotifyInit(dk).catch((e) => console.error(e));
    if (dk.app?.dock)
      quiet(
        dk.app.dock.setIcon(
          "data:image/png;base64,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",
        ),
        "the taskbar icon could not be set",
      );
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
  const mark = brandLogo("plan", { mark: !desk });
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
