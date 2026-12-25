# Development debt

Open points that could matter for a release. A row is deleted once it is solved and checked.

| Feature | Open: missing check or known limit | Risk | Needed | Status |
|---|---|---|---|---|
| Review branch | Full test suite not run after the last change; checked at 1440, 1081, 760 and 390 px in the light theme only | medium | Publishing review: whole suite, all sizes, dark, 125 and 150 % | open |
| Shopping list from the meal plan | Tested with made-up data in the page, not with a real Google Sheet and a phone changing the same list | medium | One real plan with sync on, after a backup | open |
| Shopping list from the meal plan | Amounts such as "1 cup" or "1 clove" go on the list without a number | low | Decide whether these units belong into Morrow Table | open |
| Train, Ledger, Utility | Nine pages are announced only ("Coming soon") | low | Build or remove them before a stable release | open |
| Morrow Table | A receipt that is being read (not yet shown) is dropped when Table is left and opened again | low | Keep reading while the overview is shown | open |
| Release | No version number, changelog entry and feature tour for this branch yet | blocker | Write them when the branch is merged with the live version | open |
