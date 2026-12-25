function itemClick(e) {
  if (e.target.closest("[data-ck]")) return;
  const sb = e.target.closest("[data-sub]");
  if (sb) return toggleSub(sb.dataset.sub, +sb.dataset.i);
  const spb = e.target.closest("[data-sparts]");
  if (spb) return openParts(spb.dataset.sparts);
  const pl = e.target.closest("[data-plan]");
  if (pl) return openPlan(pl.dataset.plan);
  const o = e.target.closest("[data-open]");
  if (o) openForm(o.dataset.open);
}
$("addTop").addEventListener("click", () => openForm());
$("addFab").addEventListener("click", () => openForm());
$("addHdr").addEventListener("click", () => openForm());
/* ---- shortcuts: one function per key ---- */
const unselect = () => {
  selId = null;
  render();
};
/* the keys that always do the same */
const KEYS = {
  n: () => openForm(),
  "/": () => (tab === "today" ? $("wsQuickQ") : $("aiq"))?.focus(),
  f: () => {
    if (!isPhone() && (wsIsPage() || tab === "life")) wsOpen("#tasks");
    $("q").focus();
  },
  1: () => setTab("plan"),
  2: () => wsOpen("#tasks"),
  3: () => {
    calMode = "month";
    setTab("kalender");
  },
  4: () => wsGo("goals"),
  0: () => wsOn() && setTab("today"),
  a: () => wsOn() && setTab("assistant"),
  "?": () =>
    toast(
      "Shortcuts: / AI field · w start work · n new task · f search · 1 2 3 tabs · 4 Goals · 0 Today · a Guide · t today · ← → week · Esc clear",
    ),
};
/* the keys that move the calendar; Tasks and the views of Goals have none */
const CAL_KEYS = {
  t: () => {
    anchor = today();
    watchRange();
    render();
  },
  ArrowLeft: () => step(-1),
  ArrowRight: () => step(1),
};
const DAY_KEYS = { ArrowLeft: -1, ArrowRight: 1, t: 0 };
/* what the key does here and now; null leaves it to the browser */
function keyAction(k) {
  if (tab === "time" && Object.hasOwn(DAY_KEYS, k)) return () => tlGoDay(DAY_KEYS[k]);
  if (k === "w") return !tlTimer && !isPhone() ? tlGoNow : null;
  if (k === "Escape") return selId ? unselect : null;
  if (Object.hasOwn(CAL_KEYS, k)) return !["aufgaben", "life"].includes(tab) && !wsIsPage() ? CAL_KEYS[k] : null;
  return Object.hasOwn(KEYS, k) ? KEYS[k] : null;
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    if (e.key === "Escape") document.activeElement.blur();
    return;
  }
  const act = keyAction(e.key);
  if (!act) return;
  e.preventDefault();
  act();
});

// ---------- Hold to complete ----------
const HOLD = 480;
let hintShown = false;
let hold = null;
function swoosh(b, id) {
  if (b.classList.contains("pck")) return partTick(b, id);
  const it = items.get(id),
    row = b.closest("li.item");
  if (!row || !it || it.done || matchMedia("(prefers-reduced-motion: reduce)").matches || !row.animate) {
    setTimeout(() => toggle(id), it && !it.done ? 200 : 0);
    return;
  }
  setTimeout(() => {
    row.style.pointerEvents = "none";
    row.style.zIndex = 2;
    row.classList.add("flying");
    const out = row.animate(
      [
        { transform: "translateX(0) scale(1)", opacity: 1, boxShadow: "0 0 0 rgba(0,0,0,0)" },
        {
          transform: "translateX(-10px) scale(1.02)",
          opacity: 1,
          offset: 0.2,
          boxShadow: "0 10px 28px rgba(0,0,0,.16)",
          easing: "cubic-bezier(.55,0,.8,.2)",
        },
        {
          transform: "translateX(min(70vw,560px)) skewX(-10deg) scaleY(.8)",
          opacity: 0,
          boxShadow: "0 10px 28px rgba(0,0,0,0)",
        },
      ],
      { duration: 460, fill: "forwards" },
    );
    out.onfinish = () => {
      const h = row.offsetHeight,
        cs = getComputedStyle(row);
      const col = row.animate(
        [
          {
            height: h + "px",
            paddingTop: cs.paddingTop,
            paddingBottom: cs.paddingBottom,
            borderBottomWidth: cs.borderBottomWidth,
          },
          { height: "0px", paddingTop: "0px", paddingBottom: "0px", borderBottomWidth: "0px" },
        ],
        { duration: 220, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
      );
      row.style.overflow = "hidden";
      col.onfinish = () => toggle(id);
    };
  }, 180);
}
function holdStart(b) {
  if (hold) return;
  b.classList.add("holding");
  hold = {
    b,
    t: Date.now(),
    tm: setTimeout(() => {
      const id = b.dataset.ck;
      b.classList.remove("holding");
      b.classList.add("held");
      hold = null;
      try {
        navigator.vibrate && navigator.vibrate(15);
      } catch {
        /* the device cannot vibrate */
      }
      b.classList.add("pulse");
      const lb = b.querySelector("b");
      if (lb && !b.closest("li.item")?.classList.contains("done")) lb.textContent = "✓ Done";
      swoosh(b, id);
    }, HOLD),
  };
}
function holdEnd(show) {
  if (!hold) return;
  const { b, t, tm } = hold;
  clearTimeout(tm);
  b.classList.remove("holding");
  hold = null;
  if (show && Date.now() - t < HOLD && !hintShown) {
    hintShown = true;
    toast(
      b.classList.contains("pck")
        ? "Hold the circle briefly to tick off a part."
        : "Hold Done briefly to finish, or press Enter on it.",
    );
  }
}
function partTick(b, key) {
  const li = b.closest("li.part");
  if (li) li.classList.add(li.classList.contains("done") ? "unticking" : "ticking");
  setTimeout(
    () => {
      if (key.startsWith("sub:")) {
        const [, pid, i] = key.split(":");
        toggleSub(pid, +i, true);
      } else toggle(key);
    },
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260,
  );
}
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest("[data-ck]");
  if (b && e.button === 0) {
    e.preventDefault();
    if (b.getAttribute("aria-checked") === "true") {
      if (!b.dataset.busy) {
        b.dataset.busy = "1";
        setTimeout(() => delete b.dataset.busy, 800);
        swoosh(b, b.dataset.ck);
      }
      return;
    }
    holdStart(b);
  }
});
document.addEventListener("pointerup", () => holdEnd(true));
document.addEventListener("pointercancel", () => holdEnd(false));
document.addEventListener("pointerout", (e) => {
  if (hold && e.target.closest("[data-ck]") === hold.b && !hold.b.contains(e.relatedTarget)) holdEnd(false);
});
document.addEventListener("keydown", (e) => {
  const b = e.target.closest?.("[data-ck]");
  if (!b) return;
  if (e.key === "Enter") {
    e.preventDefault();
    if (!e.repeat && !hold) {
      b.classList.add("held", "pulse");
      swoosh(b, b.dataset.ck);
    }
  } else if (e.key === " ") {
    e.preventDefault();
    if (!e.repeat) holdStart(b);
  }
});
document.addEventListener("keyup", (e) => {
  if (e.target.closest?.("[data-ck]") && e.key === " ") holdEnd(true);
});
document.addEventListener("scroll", () => holdEnd(false), true);
document.addEventListener("visibilitychange", () => holdEnd(false));
document.addEventListener("contextmenu", (e) => {
  if (e.target.closest("[data-ck]")) e.preventDefault();
});

// ---------- Swipe (phone) ----------
let sw = null;
const swHost = (e) => e.target.closest?.("#list li.item, #plan .oside li.item");
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" || e.target.closest?.("[data-ck],button,a,summary")) return;
  const li = swHost(e);
  if (!li || li.classList.contains("done")) return;
  sw = { li, id: li.dataset.id, x: e.clientX, y: e.clientY, dx: 0, on: false };
});
document.addEventListener("pointermove", (e) => {
  if (!sw) return;
  const dx = e.clientX - sw.x,
    dy = e.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 12) {
      sw = null;
      return;
    }
    if (Math.abs(dx) > 12) {
      sw.on = true;
      sw.li.classList.add("swiping");
    } else return;
  }
  sw.dx = dx;
  const c = Math.max(-130, Math.min(130, dx));
  sw.li.style.transform = `translateX(${c}px)`;
  sw.li.style.setProperty("--swx", c + "px");
  sw.li.dataset.sw = dx > 0 ? "Done" : "Reschedule";
  sw.li.classList.toggle("swr", dx > 70);
  sw.li.classList.toggle("swl", dx < -70);
});
const swClear = (li) => {
  li.style.transform = "";
  li.classList.remove("swr", "swl", "swiping");
  delete li.dataset.sw;
};
const swEnd = () => {
  if (!sw) return;
  const { li, id, dx, on } = sw;
  sw = null;
  swClear(li);
  if (!on) return;
  li.dataset.swiped = "1";
  setTimeout(() => delete li.dataset.swiped, 400);
  const it = items.get(id);
  if (!it || it.done) return;
  if (dx > 70) {
    const b = li.querySelector("[data-ck]");
    b ? swoosh(b, id) : toggle(id);
  } else if (dx < -70) openPlan(id);
};
document.addEventListener("pointerup", swEnd);
document.addEventListener("pointercancel", () => {
  if (sw) {
    swClear(sw.li);
    sw = null;
  }
});
document.addEventListener(
  "click",
  (e) => {
    if (e.target.closest?.("li.item")?.dataset.swiped) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);
$("list").addEventListener("click", (e) => {
  if (e.target.closest("li.item")?.dataset.swiped) return;
  itemClick(e);
});

// ---------- Tabs ----------
const TABMAP = {
  heute: "plan",
  overview: "plan",
  plan: "plan",
  aufgaben: "aufgaben",
  tasks: "aufgaben",
  kalender: "kalender",
  calendar: "kalender",
  time: "time",
  zeit: "time",
  life: "life",
  today: "today",
  assistant: "assistant",
  guide: "assistant",
  table: "food",
  food: "food",
  train: "train",
  gym: "train",
  ledger: "ledger",
  utility: "utility",
};
let tab = wsReadHash(location.hash)?.tab || "plan";
/* Projects: the task table with only the tasks that have parts */
let dkProjects = !!wsReadHash(location.hash)?.projects;
const isPhone = () => matchMedia("(max-width:700px)").matches;
const gridView = () => tab === "plan" || (tab === "kalender" && calMode === "week");
const gridDays = (s) => Array.from({ length: isPhone() && gridView() ? 3 : 7 }, (_, i) => addDays(s, i));
function isoWeek(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
  const w1 = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round(((t - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
}
function wkLabel(s) {
  const n = isPhone() && gridView() ? 3 : 7,
    end = addDays(s, n - 1),
    yx = s.getFullYear() !== end.getFullYear();
  $("wLbl").textContent =
    s.getDate() +
    "." +
    (s.getMonth() !== end.getMonth() || yx ? s.getMonth() + 1 + "." : "") +
    (yx ? s.getFullYear() : "") +
    "–" +
    end.getDate() +
    "." +
    (end.getMonth() + 1) +
    "." +
    end.getFullYear();
  const cw = document.createElement("span");
  cw.className = "cwk";
  cw.textContent = "Week " + isoWeek(s) + (isoWeek(end) !== isoWeek(s) ? "–" + isoWeek(end) : "");
  $("wLbl").append(" ", cw);
  if (n === 7 && s.getDay() !== 1) {
    const r = document.createElement("span");
    r.className = "cwr";
    r.textContent = "next 7 days";
    r.title = "On weekends the view starts today and shows the next 7 days";
    $("wLbl").append(" ", r);
  }
}
let calMode = "week";
try {
  const s = JSON.parse(localStorage.getItem("todo-ui") || "null");
  if (["month", "agenda"].includes(s?.calMode)) calMode = s.calMode;
  if (!location.hash && TABMAP[s?.tab]) tab = TABMAP[s.tab];
  else if (!location.hash && isPhone()) tab = "today"; // the first place in the bar
} catch {
  /* no stored tab (storage blocked or not readable): the default stays */
}
function renderTabs() {
  document.body.dataset.tab = tab;
  $("tabs").innerHTML = (
    isPhone()
      ? [
          ["plan", "Overview"],
          ["kalender", "Calendar"],
        ]
      : [
          ["plan", "Overview"],
          ["aufgaben", "Tasks"],
          ["time", "Time"],
          ["projects", "Projects"],
          ...(wsOn() ? [] : [["life", "Goals"]]),
        ]
  )
    .map(
      ([k, l]) =>
        `<button class="chip tab" type="button" data-tab="${k}" aria-pressed="${k === "projects" ? tab === "aufgaben" && dkProjects : k === "aufgaben" ? tab === k && !dkProjects : tab === k || (!isPhone() && k === "plan" && tab === "kalender")}">${l}${k === "life" ? lfBadgeHtml(lfBadge()) : ""}</button>`,
    )
    .join("");
  if (isPhone()) slideInd($("tabs"));
  $("views").hidden = tab !== "aufgaben";
  $("list").hidden = tab !== "aufgaben";
  $("addFab").hidden = tab === "kalender";
  $("calCtl").hidden = tab !== "kalender" && tab !== "plan";
  $("cal").hidden = tab !== "kalender";
  $("plan").hidden = tab !== "plan";
  $("calMode").hidden = isPhone() ? tab === "plan" : tab === "aufgaben";
  $("zoomC").hidden = !gridView();
  if (tab === "plan" && !isPhone()) $("addFab").hidden = true;
  $("calMode").innerHTML = (
    isPhone()
      ? [
          ["week", "Week"],
          ["agenda", "Agenda"],
          ["month", "Month"],
        ]
      : [
          ["week", "Week"],
          ["month", "Month"],
        ]
  )
    .map(
      ([k, l]) =>
        `<button class="chip" type="button" data-mode="${k}" aria-pressed="${isPhone() ? calMode === k : tab === "plan" ? k === "week" : k === "month"}">${l}</button>`,
    )
    .join("");
  if (!$("calMode").hidden) slideInd($("calMode"));
  placeChrome();
  pbDraw();
  if (!isPhone()) wsTabLine($("tabs"), "plan");
}
function setTab(t) {
  tab = TABMAP[t] || t;
  /* a list over Today that led to another page has done its work */
  for (const id of ["ivDlg", "hmDlg"]) if (tab !== "today" && $(id)?.open) $(id).close();
  if ((tab === "aufgaben" && isPhone()) || (wsIsPage() && !wsOn())) tab = "plan";
  if (tab === "kalender" && !isPhone() && calMode !== "month") tab = "plan";
  t = tab;
  save();
  /* first the frame: the marker of the chosen tab is measured in the visible header */
  wsShell();
  renderTabs();
  if (t !== "aufgaben") startCal();
  render();
  if (typeof tlPaintChip === "function") tlPaintChip();
  wsAddress();
  wsEnter();
}
$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  dkProjects = b.dataset.tab === "projects";
  setTab(dkProjects ? "aufgaben" : b.dataset.tab);
});
$("sum").addEventListener("click", (e) => {
  if (e.target.closest("[data-sumgo]") && !isPhone()) {
    if (st.view === "done") st.view = "open";
    setTab("aufgaben");
  }
});
$("calMode").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b) return;
  if (!isPhone()) {
    if (b.dataset.mode === "week") {
      if (tab !== "plan") setTab("plan");
      watchRange();
      return;
    }
    /* the chosen day stays: Week, Month, Week comes back to the same week */
    calMode = "month";
    save();
    setTab("kalender");
    watchRange();
    return;
  }
  calMode = b.dataset.mode;
  save();
  renderTabs();
  if (calIds) watchRange();
  render();
});
