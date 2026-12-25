# Development debt

Open points that could matter for a release. A row is deleted once it is solved and checked.

| Feature | Open: missing check or known limit | Risk | Needed | Status |
|---|---|---|---|---|
| Whole app, 3.5.0-beta.14 | Not looked at with 125 and 150 % scaling, in the installed desktop app or with a screen reader | medium | Publishing review | open |
| Shopping list from the meal plan | Tested with made-up data in the page, not with a real Google Sheet and a phone changing the same list | medium | One real plan with sync on, after a backup | open |
| Shopping list from the meal plan | Amounts such as "1 cup" or "1 clove" go on the list without a number | low | Decide whether these units belong into Morrow Table | open |
| Train, Ledger, Utility | Nine pages are announced only ("Coming soon") | low | Build or remove them before a stable release | open |
| Morrow Table | A receipt that is being read (not yet shown) is dropped when Table is left and opened again | low | Keep reading while the overview is shown | open |
| Today, new layout | Below 1001 px only glanced at; the CSS of the old layout (`.wsLead`, `.wsMv`) is still in the files | low | Tidy up, look at tablet widths | open |
| Preview data | On by default for testing (`pvOn` in src/js/preview.js); a new user would see made-up data | blocker | Make it off by default before any release | open |
| Ledger on Today | A prototype: the budget is the largest monthly limit goal, spending is its typed-in entries | medium | Decide with the real Ledger where spending comes from | open |
| Water | Two devices that log in the same second are not tested; days before today can be read but not edited | low | Decide whether past days need editing | open |
| Morrow Table, Overview and Shopping | In low windows the whole page inside the frame scrolls, not only its lists. The code lives in the repository of Morrow Table | medium | Apply LAYOUT.md there, then take it over with `table.js` | open |
| Shopping on Today | Opens a short list of what is missing today; Morrow Table has no view filtered to today | low | Add the filter in Morrow Table | open |
| Goals | With entries in most months of a year and a running timer, the right column scrolls in windows below about 900 px | low | Decide whether Consistency shows the last six months there | open |
