# Development debt

Open points that could matter for a release. A row is deleted once it is solved and checked.

| Feature | Open: missing check or known limit | Risk | Needed | Status |
|---|---|---|---|---|
| Whole app, 3.5.0-rc.1 | Not looked at in the installed desktop app or with a screen reader; a real calendar, sheet and phone were not used in the test | medium | Personal check of the release candidate | open |
| Shopping list from the meal plan | Tested with made-up data in the page, not with a real Google Sheet and a phone changing the same list | medium | One real plan with sync on, after a backup | open |
| Today, new layout | Below 1001 px only glanced at; the CSS of the old layout (`.wsLead`, `.wsMv`) is still in the files | low | Tidy up, look at tablet widths | open |
| Ledger on Today | A prototype: the budget is the largest monthly limit goal, spending is its typed-in entries | medium | Decide with the real Ledger where spending comes from | open |
| Water | Two devices that log in the same second are not tested; days before today can be read but not edited | low | Decide whether past days need editing | open |
| Shopping on Today | Opens a short list of what is missing today; Morrow Table has no view filtered to today | low | Add the filter in Morrow Table | open |
| Goals | With entries in most months of a year and a running timer, the right column scrolls in windows below about 900 px | low | Decide whether Consistency shows the last six months there | open |
| Timer | The bar at the bottom covers the lower edge of a page while a timer runs (the page keeps room for it). A place in the sidebar would cover nothing | low | Design it with the folded sidebar | open |
| Shopping list from the meal plan | What you put on the list yourself is recognised by its name only | low | Compare the food's id as well | open |
| Accessibility | Some small notes in the calendar and in the goal cells of Today are 10 to 11 px high, and past days in the calendar are pale on purpose (about 4.5:1) | low | Look at them with the next change of the design tokens | open |
| Goals | After *Delete all goal data* and Undo, an open Settings window keeps showing the old numbers until it is opened again | low | Draw the window again | open |
| Morrow Table, redesign | Not looked at in the installed desktop app; dark mode seen at one size only; the phone pages keep the old design | medium | Personal look at 3.6.0-beta.1 | open |
| Recipe photos | Kept on one device; the sync does not carry pictures | low | Decide whether pictures should travel with the recipes | open |
| Receipt photo | Tested with a made-up answer of Claude, not with a real photo | medium | One real receipt | open |
| Example data | Nutrition values are estimates; the timer bar covers the lower edge of lists while it runs | low | None before a release | open |
