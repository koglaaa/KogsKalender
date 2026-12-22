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
