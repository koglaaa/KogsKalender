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
