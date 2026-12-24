function ckBuild() {
  const q = $("ckq").value.trim().toLowerCase();
  const cmds = [
    ["New task", "n", () => openForm()],
    [
      "New event",
      null,
      () => {
        openForm();
        setKind("event");
      },
    ],
    ["Go to Overview", "1", () => setTab("plan")],
    ["Go to Tasks", "2", () => setTab("aufgaben")],
    ["Go to Life", "4", () => setTab("life")],
    ...(wsOn()
      ? [
          ["Go to Today", "0", () => setTab("today")],
          ["Go to Guide", "a", () => setTab("assistant")],
          ["Go to Morrow Table", null, () => setTab("food")],
          ["Go to Morrow Train", null, () => setTab("train")],
          ["Go to Morrow Ledger", null, () => setTab("ledger")],
          ["Go to Morrow Utility", null, () => setTab("utility")],
          ["Go to Your next week", null, () => wsGo("week")],
        ]
      : []),
    [
      "Month view",
      "3",
      () => {
        calMode = "month";
        setTab("kalender");
      },
    ],
    [
      "Jump to today",
      "t",
      () => {
        anchor = today();
        save();
        if (calIds) watchRange();
        render();
      },
    ],
    [
      "Open filters",
      null,
      () => {
        $("fMenu").open = true;
        $("fBtn").focus();
      },
    ],
    ["Switch theme", null, () => $("theme").click()],
    ["Zoom in calendar", "+", () => setZoom(zoomF * 1.25)],
    ["Zoom out calendar", "−", () => setZoom(zoomF / 1.25)],
  ];
  const tk = [...items.values()].filter((it) => !it.done).sort(cmp);
  ckItems = [
    ...cmds
      .filter((c) => !q || c[0].toLowerCase().includes(q))
      .map((c) => ({ t: c[0], k: c[1], kind: "Command", run: c[2] })),
    ...tk
      .filter((it) => !q || (it.title || "").toLowerCase().includes(q))
      .slice(0, q ? 20 : 6)
      .map((it) => ({
        t: it.title,
        k: it.due ? dshort(parse(it.due)) : "",
        kind: it.cat,
        cat: it.cat,
        run: () => {
          if (isPhone() || tab === "kalender") setTab("plan");
          selId = it.id;
          render();
          setTimeout(() => {
            const r = document.querySelector(".selrow");
            r && r.scrollIntoView({ block: "center", behavior: "smooth" });
          }, 50);
        },
      })),
  ];
  ckSel = Math.min(ckSel, Math.max(0, ckItems.length - 1));
  $("ckl").innerHTML = ckItems.length
    ? ckItems
        .map(
          (c, i) =>
            `<li role="option" id="ck${i}" aria-selected="${i === ckSel}" data-cki="${i}">${c.cat ? `<span class="dot d-${esc(c.cat)}"></span>` : `<span class="cki">›</span>`}<b>${esc(c.t)}</b><span class="ckk">${esc(c.k || "")}</span></li>`,
        )
        .join("")
    : `<li class="cke">Nothing found for “${esc(q)}”.</li>`;
  $("ckq").setAttribute("aria-activedescendant", "ck" + ckSel);
}
function ckOpen() {
  if ($("cmdk").open) return $("cmdk").close();
  $("ckq").value = "";
  ckSel = 0;
  ckBuild();
  $("cmdk").showModal();
  $("ckq").focus();
}
function ckRun(i) {
  const c = ckItems[i];
  if (!c) return;
  $("cmdk").close();
  c.run();
}
$("ckq").addEventListener("input", () => {
  ckSel = 0;
  ckBuild();
});
$("ckq").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    ckSel = (ckSel + (e.key === "ArrowDown" ? 1 : -1) + ckItems.length) % Math.max(1, ckItems.length);
    ckBuild();
    document.getElementById("ck" + ckSel)?.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    ckRun(ckSel);
  }
});
$("ckl").addEventListener("click", (e) => {
  const li = e.target.closest("[data-cki]");
  if (li) ckRun(+li.dataset.cki);
});
$("cmdk").addEventListener("click", (e) => {
  if (e.target === $("cmdk")) $("cmdk").close();
});
document.addEventListener(
  "keydown",
  (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      ckOpen();
    }
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  const b = e.target.closest?.(".segc .chip,.fopts .fo,.qac .fo");
  if (!b) return;
  const g = b.parentElement,
    bs = [...g.querySelectorAll(":scope>button")];
  const i = bs.indexOf(b);
  if (i < 0) return;
  e.preventDefault();
  const n = bs[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length];
  n.focus();
});
let ptr = null;
document.addEventListener(
  "touchstart",
  (e) => {
    if (
      !isPhone() ||
      scrollY > 0 ||
      e.touches.length !== 1 ||
      document.querySelector("dialog[open]") ||
      e.target.closest?.(".pev,li.item,input,textarea")
    )
      return;
    ptr = { y: e.touches[0].clientY, d: 0, el: null };
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!ptr) return;
    ptr.d = e.touches[0].clientY - ptr.y;
    if (ptr.d <= 0) {
      ptr.el && (ptr.el.style.opacity = 0);
      return;
    }
    if (!ptr.el) {
      ptr.el = document.createElement("div");
      ptr.el.className = "ptr";
      ptr.el.innerHTML = "<i></i><span>Pull to refresh</span>";
      document.body.appendChild(ptr.el);
    }
    const k = Math.min(1, ptr.d / 90);
    ptr.el.style.opacity = k;
    ptr.el.style.transform = `translate(-50%,${Math.min(70, ptr.d * 0.5)}px)`;
    ptr.el.querySelector("i").style.transform = `rotate(${k * 270}deg)`;
    ptr.el.classList.toggle("go", k >= 1);
    ptr.el.querySelector("span").textContent = k >= 1 ? "Release to refresh" : "Pull to refresh";
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  async () => {
    if (!ptr) return;
    const p = ptr;
    ptr = null;
    if (!p.el) return;
    if (p.d >= 90 && mcp) {
      p.el.classList.add("spin");
      p.el.querySelector("span").textContent = "Refreshing …";
      await refreshCalendar();
      rangeKey = "";
      watchRange();
      setTimeout(() => {
        p.el.remove();
        toast("Calendar refreshed");
      }, 700);
    } else p.el.remove();
  },
  { passive: true },
);
let shd = null;
document.addEventListener(
  "touchstart",
  (e) => {
    if (!isPhone()) return;
    const d = e.target.closest?.("dialog[open]");
    if (!d || d.id === "cmdk") return;
    const r = d.getBoundingClientRect();
    if (d.scrollTop > 0 && e.touches[0].clientY - r.top > 44) return;
    shd = { d, y: e.touches[0].clientY, dy: 0 };
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!shd) return;
    shd.dy = Math.max(0, e.touches[0].clientY - shd.y);
    if (shd.d.scrollTop > 0 && shd.dy < 4) return;
    shd.d.style.transform = `translateY(${shd.dy}px)`;
    shd.d.style.transition = "none";
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  () => {
    if (!shd) return;
    const { d, dy } = shd;
    shd = null;
    d.style.transition = "transform .2s cubic-bezier(.22,1,.36,1)";
    if (dy > 110) {
      d.style.transform = "translateY(100%)";
      setTimeout(() => {
        d.close();
        d.style.transform = "";
        d.style.transition = "";
      }, 180);
    } else {
      d.style.transform = "";
      setTimeout(() => (d.style.transition = ""), 220);
    }
  },
  { passive: true },
);
document.addEventListener("click", (e) => {
  const a = e.target.closest?.(".oside>.alert");
  if (a) a.classList.toggle("open");
});
