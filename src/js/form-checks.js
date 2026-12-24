/* ---- What the forms hold is checked here: plain data in, a list of problems out, no page access ----
   A problem is {field, message}; an empty list means it can be saved. */
/* form: {title, eventOnly, wantBlock, block}; block is what the block's time row reads */
function taskProblems(form) {
  if (!form.title) return [{ field: "title", message: "Please enter a title" }];
  if (!(form.eventOnly || form.wantBlock) || !form.block.error) return [];
  const what = form.eventOnly ? "" : " for the calendar block",
    error = form.block.error;
  return [{ field: "block", message: error + (/^Please (pick|enter)/.test(error) ? what : "") + "." }];
}
/* form: {title, allDay, touched, times}; times is what the event form's time row reads. An all-day event and
   untouched times are not sent, so their fields are not checked. */
function eventProblems({ title, allDay, touched, times }) {
  if (!title) return [{ field: "title", message: "Please enter a title." }];
  if (!times.date) return [{ field: "date", message: "Please enter a valid date (dd.mm.yyyy)." }];
  if (!allDay && touched && times.error) return [{ field: "times", message: times.error + "." }];
  return [];
}
/* ---- "Add with AI": a card is its own plain data ---- */
/* saved or being saved: a card with an error stays editable */
const aiLocked = (p) => p.state === "ok" || p.state === "busy";
/* what to ask once before "Add" saves; field names the answer that is remembered on the button */
function aiAddQuestions(cards) {
  const open = cards.filter((p) => !aiLocked(p)),
    guess = open.filter((p) => p.blockGuess),
    miss = open.filter((p) => p.kind === "todo" && (!p.due || !p.effort)),
    out = [];
  if (guess.length) {
    const names = guess.map((p) => p.title).join(", ");
    out.push({
      field: "sureg",
      label: "Add with this time",
      message: "Please check the block time first (" + names + ").",
    });
  }
  if (miss.length) {
    const who = miss.length + (miss.length > 1 ? " tasks are" : " task is");
    out.push({ field: "sure", label: "Add anyway", message: who + " missing a deadline or duration." });
  }
  return out;
}
/* task and event cards: the time fields count only when the card has a time to save */
function aiCardProblems(p) {
  const timed = p.kind === "todo" ? p.block : !p.allDay;
  return p.tfErr && timed ? [{ field: "times", message: p.tfErr + "." }] : [];
}
/* the log card's times live in the row's state (p.tf) */
function aiLogCand(p) {
  const st = p.tf;
  if (!st?.date || st.v.s == null || !(st.v.d > 0)) return null;
  return tlBuild(st.date, tfHM(st.v.s), st.v.d);
}
const aiLogMismatch = (p) => !!p.tf && tfClash(p.tf);
function aiLogProblems(p, now) {
  if (aiLogMismatch(p) || /^Please type/.test(p.tfErr || "")) return [{ field: "times", message: p.tfErr + "." }];
  const cand = aiLogCand(p),
    message = cand ? tlValidate(cand, now) : "Enter two of start, duration and end.";
  return message ? [{ field: "times", message }] : [];
}
/* "Since" of a start card as a time on the day of now: {since} (null when empty), or {error} */
function aiSince(text, now) {
  if (!text) return { since: null };
  const m = tfTime(text, false);
  if (m == null) return { error: "Since: enter a time like 09:10." };
  const d = new Date(now);
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return +d > now + 6e4 ? { error: "Since is in the future." } : { since: +d };
}
