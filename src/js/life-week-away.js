/* ---- Life, next week: a travel week. Which days are you away? ----
   Only the chosen days pause: routines are not asked for there and nothing is proposed. On the other days every
   routine is at its minimum. The evening before can be kept free for packing.
     answers.away      [d]; the days are also in answers.keepfree, marked with away: true, so that all proposals and
                       conflicts treat them like any other time kept free */
const NW_PACK = { from: "18:00" };
const nwAwayDays = () => (nw.mode === "travel" && nw.answers.away) || [];
/* the days of the week as short life modes; the other modes of the app cover the whole week */
function nwAwayModes() {
  const away = nwAwayDays();
  return nwDays().map((d) => ({ kind: away.includes(d) ? "holiday" : "recovery", from: d, to: d }));
}
function nwAwayKept(days, pack) {
  const kept = (nw.answers.keepfree || []).filter((k) => !k.away),
    first = days[0] && lfAdd(days[0], -1);
  const before = pack && first >= nw.week ? [{ d: first, ...NW_PACK, away: true }] : [];
  return [...kept, ...before, ...days.map((d) => ({ d, away: true }))];
}
function nwAwaySet(days, pack) {
  nw.answers.keepfree = nwAwayKept(days, pack);
  nw.answers.away = days;
}
const nwAwayPicked = () => nw.pick.list.filter((x) => x.on).map((x) => x.d);
/* what the calendar shows as kept free; while the days are being chosen, the chosen ones */
const nwKeptShown = (ctx) => (nw.pick?.id === "away" ? nwAwayKept(nwAwayPicked(), nw.pick.pack) : ctx.keepfree);
/* days on which something longer than a day is in the calendar */
function nwAwayGuess(ctx) {
  const on = (d) => ctx.busy.some((x) => x.kind === "multi" && lwCut(lwAt(d, 0), lwAt(d, 1440), x.s, x.e));
  return nwDays().filter(on);
}
function nwAwayCard(ctx) {
  if (nw.pick?.id !== "away" || (ctx.cal.ok && !nw.pick.cal)) {
    const on = nwAnswered("away") ? nwAwayDays() : nwAwayGuess(ctx);
    nw.pick = {
      ...{ id: "away", cal: ctx.cal.ok, pack: (nw.answers.keepfree || []).some((k) => k.away && k.from) },
      list: nwDays().map((d) => ({ d, label: lfDayText(d), on: on.includes(d) })),
    };
  }
  const n = nw.pick.list.filter((x) => x.on).length,
    pack = `<label class="nwCk"><input type="checkbox" data-lfc="nwPack"${nw.pick.pack ? " checked" : ""}>Keep the evening before free for packing</label>`;
  const go = n
    ? nwBtn("nwAwayTake", `Away on ${lfCount(n, "days")}`, "routines pause on these days only", {}, "pri")
    : nwBtn("nwAwayTake", "Not away for a whole day", "", {}, "pri");
  const text = "Nothing is proposed on the days you choose. The calendar itself does not change.";
  return nwCard("Which days are you away?", text, `${nwChips()}${n ? pack : ""}<div class="nwAs">${go}</div>`);
}
LF_ACT.nwPack = (f) => {
  nw.pick.pack = f.checked;
  lfDraw();
};
LF_ACT.nwAwayTake = () => {
  const days = nwAwayPicked(),
    { pack } = nw.pick;
  nwDo(() => {
    nwAwaySet(days, pack);
    nwAnswer("away", days.length ? nwList(days.map(lfDayText)) : "none");
  });
};
