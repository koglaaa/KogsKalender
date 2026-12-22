const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hm = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
const hmMs = (x) => hm(new Date(x));
/* for a step whose failure may be ignored: it only goes to the console */
const quiet = (promise, why) => promise.catch((e) => console.warn(why, e));
const parse = (s) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const parseDT = (s) => {
  const d = parse(s);
  if (s.length >= 16) d.setHours(+s.slice(11, 13), +s.slice(14, 16));
  return d;
};
const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const days = (s) => Math.round((parse(s) - today()) / 864e5);
const effTxt = (m) => {
  m = Math.round(m);
  return !m ? "" : m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
};
const hTxt = (min) => (Math.round(min / 6) / 10).toLocaleString("en-GB") + " h";
const dshort = (d) =>
  WD[d.getDay()] +
  " " +
  d.getDate() +
  "." +
  (d.getMonth() + 1) +
  "." +
  (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() : "");
function dueTxt(it) {
  if (!it.due) return "";
  const d = parse(it.due),
    n = days(it.due);
  let s = dshort(d);
  if (it.time) s += " " + it.time;
  if (it.done) return s;
  const r =
    n < 0
      ? n === -1
        ? "since yesterday"
        : -n + " days late"
      : n === 0
        ? "today"
        : n === 1
          ? "tomorrow"
          : n <= 7
            ? "in " + n + " days"
            : "";
  return r ? s + " · " + r : s;
}
const planTxt = (p) => {
  const d = parseDT(p.start),
    e = parseDT(p.end);
  return dshort(d) + " " + hm(d) + "–" + hm(e);
};
function save() {
  try {
    localStorage.setItem(
      "todo-ui",
      JSON.stringify({
        cat: st.cat,
        view: st.view,
        compact: st.compact ?? null,
        ovc: st.ovc ?? null,
        vw: st.vw || null,
        f: st.f || null,
        tab,
        calMode,
        theme,
      }),
    );
  } catch {
    /* view and filters are not remembered on this device: nothing else is lost */
  }
}

function bucket(it) {
  if (it.done) return "done";
  if (!it.due) return "none";
  const n = days(it.due);
  return n < 0 ? "over" : n === 0 ? "today" : n <= 7 ? "week" : "later";
}
