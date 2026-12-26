# Development debt

Open points that could matter for a release. A row is deleted once it is solved and checked.

| Feature | Open: missing check or known limit | Risk | Needed | Status |
|---|---|---|---|---|
| Whole app, 3.5.0-rc.1 | Not looked at in the installed desktop app or with a screen reader; a real calendar, sheet and phone were not used in the test | medium | Personal check of the release candidate | open |
| Shopping list from the meal plan | Tested with made-up data in the page, not with a real Google Sheet and a phone changing the same list | medium | One real plan with sync on, after a backup | open |
| Today, new layout | Below 1001 px only glanced at; the CSS of the old layout (`.wsLead`, `.wsMv`) is still in the files | low | Tidy up, look at tablet widths | open |
| Ledger on Today | A prototype: the budget is the largest monthly limit goal, spending is its typed-in entries | medium | Decide with the real Ledger where spending comes from | open |
| Water | Days before today can be read but not edited | low | Decide whether past days need editing | open |
| Shopping on Today | Opens a short list of what is missing today; Morrow Table has no view filtered to today | low | Add the filter in Morrow Table | open |
| Goals | With entries in most months of a year and a running timer, the right column scrolls in windows below about 900 px | low | Decide whether Consistency shows the last six months there | open |
| Timer | The bar at the bottom covers the lower edge of a page while a timer runs (the page keeps room for it). A place in the sidebar would cover nothing | low | Design it with the folded sidebar | open |
| Shopping list from the meal plan | What you put on the list yourself is recognised by its name only | low | Compare the food's id as well | open |
| Accessibility | Some small notes in the calendar and in the goal cells of Today are 10 to 11 px high, and past days in the calendar are pale on purpose (about 4.5:1) | low | Look at them with the next change of the design tokens | open |
| Goals | After *Delete all goal data* and Undo, an open Settings window keeps showing the old numbers until it is opened again | low | Draw the window again | open |
| Morrow Table, redesign | Not looked at in the installed desktop app; dark mode seen at one size only | medium | Personal look at 3.6.0-beta.1 | open |
| Receipt photo | Tested with a made-up answer of Claude, not with a real photo | medium | One real receipt | open |
| Example data | Nutrition values are estimates; the timer bar covers the lower edge of lists while it runs | low | None before a release | open |
| Live sync | Tested only against a stand-in for Firebase on one computer: no real network, no real project, and that the published rules refuse a second user was not tried | blocker | Set up the project (KogsScanner `sync/SETUP.md`), then measure with phone and computer | open |
| Photos in Drive | `Code.gs` version 2 tested only against a stand-in for Google Apps Script | blocker | New version of the script, then one photo each way | open |
| Live sync in the installed app | The way through `curl` was tested with a stand-in for the app, not in Windows | blocker | Turn it on in the installed app and allow it once | open |
| Phone pages | Seen only in Chrome at phone sizes, not on an iPhone (Safari, camera, home screen bar) | medium | Go through the five pages on the phone | open |
| Receipt photos on the phone | A photo that was not confirmed yet is lost when the page is reloaded; reading a photo works only inside Morrow, the phone reads PDF and text | low | Keep the unconfirmed photo on the device | open |
| Old version next to the new one | A device with the old Morrow Table treats a record as changed as a whole, so its change can replace a newer field | medium | Update all devices on the same day | open |
