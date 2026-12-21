# Changelog

## Unreleased: experimental/work-hours

### Added (step S1: time log, confirm and manual capture)
- Time log entries, stored as `todos` docs with id `_tl_<id>` (never shown as tasks).
- **Done toast** offers "Log 1:30 planned" when the task had a block. Logging is explicit; finishing a task never logs time by itself.
- **Log time** button in the task form, showing the running total. The dialog lists the task's entries; click one to edit or delete.
- Manual entry: date, start, duration (same free format as elsewhere: `1h40`, `90 min`, `1:40`), course or part, activity (Preparation, Session, Correction, Admin, Study), note.
- Overlaps with any other entry are warned about; a second Save keeps both.
- Validation: end after start, at most 24 h, no start in the future (use a plan for future work).
- Undo for logging, editing and deleting.
- Pure helpers (`tlMinutes`, `tlSum`, `tlConflicts`, `tlBuild`, `tlValidate`, `tlFmt`) with tests in `tests/timelog.test.js`.

### Not yet (later steps)
- S2: Reports tab (Hours, Timesheet, CSV). The Done archive still shows planned hours and is not yet relabelled.
- S3: live timer, daily review queue, plan comparison.
- S4: limits, printable Stundenliste, QA against the acceptance list.

### Testing
- Pure time math: `node tests/timelog.test.js` (all pass).
- Script syntax: checked with `node --check`.
- Not yet tested in the running artifact (the browser cannot open claude.ai). Needs a manual check on PC and phone before merging.
