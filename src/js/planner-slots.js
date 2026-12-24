/* an all-day appointment that keeps its days busy: [start,end] or null. multi: also those over several days */
function wholeDays(ev, multi) {
  const s = parse(ev.start.date),
    e = evEnd(ev) || addDays(s, 1);
  return /\(Tag \d/.test(ev.summary || "") || (multi && (isBlk(ev) || e - s > 1.5 * 864e5)) ? [s, e] : null;
}
// ---------- Slot finder ----------
// Working days within their hours (Settings). Days off only within "Weekend planning" (default 10:00–18:00, at most 3 h),
// used only when no working day fits before the deadline.
// Private and all other appointments always win: every busy event in Privat, Uni and Tutoring is avoided (Arbeit is ignored), with 15 min buffer.
async function busyBetween(a, b, ignore = [], multi = false) {
  const ids = await getCalIds(),
    out = [];
  const read = async ([cat, id]) => [
    cat,
    await readEvents({ calendarId: id, startTime: iso(a), endTime: iso(b), orderBy: "startTime", pageSize: 250 }),
  ];
  for (const [cat, list] of await Promise.all(Object.entries(ids).map(read))) {
    for (const ev of list) {
      if (!ev || ev.status === "cancelled" || ev.transparency === "transparent" || ignore.includes(ev.id)) continue;
      if (evStart(ev) && dlDone(ev, evStart(ev))) continue;
      if (ev.start?.dateTime && ev.end?.dateTime)
        out.push([new Date(ev.start.dateTime), new Date(ev.end.dateTime), ev, cat]);
      else if (ev.start?.date) {
        const d = wholeDays(ev, multi);
        if (d) out.push([...d, ev, cat]);
      }
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}
function findSlot(busy, from, until, min, opts = {}) {
  const B = 15 * 6e4;
  for (const pass of [0, 1, 2]) {
    for (let d = new Date(from.getFullYear(), from.getMonth(), from.getDate()); d < until; d = addDays(d, 1)) {
      if (opts.day && ymd(d) !== opts.day) continue;
      const w = dayWindow(d),
        off = !w.work;
      /* a day the user chose is searched in its own hours, whatever kind of day it is */
      if (!opts.day && (pass === 0 ? off : !off)) continue;
      if (!opts.day && (pass === 2 || (pass === 1 && min > WH.wmax))) continue;
      const ws = w.a,
        we = w.b;
      let cur = new Date(Math.max(ws, from, opts.after || 0));
      cur = new Date(Math.ceil(cur / 9e5) * 9e5);
      const end = new Date(Math.min(we, until));
      for (const [a, b] of busy) {
        if (+b + B <= cur || a >= end) continue;
        if (a - B - cur >= min * 6e4) break;
        cur = new Date(Math.max(cur, +b + B));
        cur.setMinutes(Math.ceil(cur.getMinutes() / 15) * 15, 0, 0);
      }
      if (end - cur >= min * 6e4) return [cur, new Date(+cur + min * 6e4)];
    }
    if (opts.day) break;
  }
  return null;
}
