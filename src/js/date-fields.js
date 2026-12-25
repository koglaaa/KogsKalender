/* European date (dd.mm.yyyy) and 24 h time fields */
(function () {
  const D = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const toTxt = (v) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(8, 10) + "." + v.slice(5, 7) + "." + v.slice(0, 4) : "";
  const fromTxt = (t) => {
    t = t.trim();
    if (!t) return "";
    const m = t.match(/^(\d{1,2})[.\/\- ](\d{1,2})(?:[.\/\- ](\d{2,4}))?\.?$/);
    if (!m) return null;
    const T0 = new Date();
    T0.setHours(0, 0, 0, 0);
    let y = m[3] ? +m[3] : T0.getFullYear();
    if (y < 100) y += 2000;
    const d = new Date(y, +m[2] - 1, +m[1]);
    if (d.getMonth() !== +m[2] - 1) return null;
    if (!m[3] && d < T0) d.setFullYear(y + 1);
    return (
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
    );
  };
  const normT = (t) => {
    t = t.trim().replace(/[.,h ]/g, ":");
    if (!t) return "";
    let m = t.match(/^(\d{1,2})(?::?(\d{2}))?$/);
    if (!m) return null;
    const h = +m[1],
      mi = +(m[2] || 0);
    return h < 24 && mi < 60 ? String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0") : null;
  };
  function date(o) {
    o.dataset.eu = 1;
    const t = document.createElement("input");
    t.type = "text";
    t.className = "eud";
    t.placeholder = "dd.mm.yyyy";
    t.inputMode = "numeric";
    t.autocomplete = "off";
    /* a label around the field names it by itself, a label on the field has to move */
    if (o.hasAttribute("aria-label")) t.setAttribute("aria-label", o.getAttribute("aria-label"));
    const b = document.createElement("button");
    b.type = "button";
    b.className = "eupk";
    b.setAttribute("aria-label", "Pick a date");
    b.textContent = "📅";
    const w = document.createElement("span");
    w.className = "euw";
    o.before(w);
    w.append(t, b, o);
    o.tabIndex = -1;
    o.setAttribute("aria-hidden", "true");
    if (o.className.includes("miss")) t.classList.add("miss");
    Object.defineProperty(o, "value", {
      get() {
        return D.get.call(o);
      },
      set(v) {
        D.set.call(o, v);
        t.value = toTxt(v);
        t.classList.remove("bad");
      },
      configurable: true,
    });
    t.value = toTxt(D.get.call(o));
    const push = () => {
      const v = fromTxt(t.value);
      if (v === null) {
        t.classList.add("bad");
        return;
      }
      t.classList.remove("bad");
      if (v !== D.get.call(o)) {
        D.set.call(o, v);
        o.dispatchEvent(new Event("input", { bubbles: true }));
        o.dispatchEvent(new Event("change", { bubbles: true }));
      }
      t.value = toTxt(v);
    };
    t.addEventListener("change", (e) => {
      e.stopPropagation();
      push();
    });
    t.addEventListener("input", (e) => e.stopPropagation());
    t.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        push();
      }
    });
    o.addEventListener("input", () => {
      t.value = toTxt(D.get.call(o));
      t.classList.remove("bad");
    });
    b.addEventListener("click", () => {
      try {
        o.showPicker();
      } catch {
        t.focus();
      }
    });
  }
  function time(o) {
    o.dataset.eu = 1;
    const v = o.value;
    o.type = "text";
    o.value = v;
    o.placeholder = "hh:mm";
    o.inputMode = "numeric";
    o.autocomplete = "off";
    o.maxLength = 5;
    o.classList.add("eut");
  }
  document.addEventListener(
    "change",
    (e) => {
      const o = e.target;
      if (o.classList?.contains("eut")) {
        const v = normT(o.value);
        if (v === null) {
          o.classList.add("bad");
          e.stopImmediatePropagation();
          return;
        }
        o.classList.remove("bad");
        o.value = v;
      }
    },
    true,
  );
  /* a day or time that does not exist is never saved as something else: the save button and Enter stop at the field */
  const isBad = (f) => (f.classList.contains("eud") ? fromTxt(f.value) : normT(f.value)) === null;
  function stopAtBad(e, from) {
    const box = from.closest("#lfPop, dialog, form");
    const f = box && [...box.querySelectorAll(".eud, .eut")].find((x) => x.offsetWidth && !x.disabled && isBad(x));
    if (!f) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    f.classList.add("bad");
    f.setCustomValidity(f.classList.contains("eud") ? "Enter a day that exists, like 7.1." : "Enter a time like 9:30.");
    f.addEventListener("input", () => f.setCustomValidity(""), { once: true });
    f.focus();
    f.reportValidity();
  }
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest?.("button");
      if (b && b.matches(".pri, .add, [type=submit]")) stopAtBad(e, b);
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" && e.target.matches?.("input:not([type=checkbox])")) stopAtBad(e, e.target);
    },
    true,
  );
  const scan = (r) => {
    r.querySelectorAll?.("input[type=date]:not([data-eu])").forEach(date);
    r.querySelectorAll?.("input[type=time]:not([data-eu])").forEach(time);
  };
  scan(document);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n.parentNode || n);
  }).observe(document.body, { childList: true, subtree: true });
})();
