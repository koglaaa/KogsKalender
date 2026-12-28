# Changelog

Versions follow the pattern major.minor.patch. The new features are explained in [FEATURES.md](FEATURES.md).

## 3.8.0-beta.4 (2026-12-28, experimental)

### Added
- **Remove plan:** a red button under the three ways of Plan my meals takes all planned meals of the shown week out, with their calendar entries. Eaten meals, pantry and shopping list stay.

## 3.8.0-beta.3 (2026-12-28, experimental)

### Added
- **Courses:** a meal can have more than one dish, each with its own portions. All of them count for Shopping.
- **Recipes inside recipes:** a recipe can use other recipes as components, also optional ones.
- **Receipts:** a history of receipts; single lines can be corrected, a line can be left out of spending, a whole receipt can be reversed.
- **Clear the shopping list** in one step, with Undo. Receipts, pantry and spending stay.

### Changed
- A dish counts as cooked on the day it was marked cooked. Portions that were at home already do not count as cooked.
- A recipe whose hands-on time is not known is no longer suggested when there is a limit for it.

## 3.8.0-beta.2 (2026-12-26, experimental)

**Meal planning 2.0, on the iPhone.** Morrow Table on the phone has "Plan my meals" on its week page: choose the meals, then Plan for me, Plan with me or I'll plan myself, change single meals, undo, review, save. The plan and its leftovers arrive in Meal planning on the computer.

### Changed
- "Food provided" keeps its name when it is told to or comes from Morrow Table.

## 3.8.0-beta.1 (2026-12-26, experimental)

**Meal planning 2.0, on the computer.** First decide what to eat, then organise it.

### Added
- **Choose the meals first:** Mon–Thu, Mon–Fri, the whole week, or any pattern. Click or draw over the week, or use a day or a column. Nothing is planned while you choose.
- **Plan with me** asks one question at a time (unusual days, where you eat, when you are home, how and how often to cook, preparation, variety, breakfast, wishes) and plans only with "Generate meal plan".
- **I'll plan myself:** recipes under Breakfast, Cooked meals and Snacks, with search, favourites, what is at home and cooking time. Drag them into the week, drag with Ctrl to repeat a meal.
- **Snacks** have their own column. Ten simple foods, such as an apple or skyr, can be planned without a recipe.
- **Ready at home:** cooked portions that are known to keep are offered in all three ways, reserved while they are in the draft, and given back when removed.
- **One bar below the plan** with undo, redo, progress of the chosen meals and "Finish & review".
- **Review in three steps:** cooking and eating times, meal preparation with one or more sessions, then what Morrow should do. The shopping list and each kind of calendar entry have their own box.

### Changed
- Recipes are only chosen when a button says so. Answers, times and moving a meal leave the rest of the plan alone.
- Calendar entries are off until you tick them once.

### Fixed
- Removed prepared dishes came back; "Add session" changed the existing session; meals of the future were called "cooked ahead"; "14 of 21" counted meals nobody wanted; the number of ingredients differed between comparison, list and check; filters stayed on for the next meal; "Eat out" could disappear.

## 3.7.0-beta.4 (2026-12-26, experimental)

### Added
- Morrow Table > Recipes: a bin beside the recipe's menu, and Backspace or Delete on the keyboard, ask "Delete recipe?". Undo brings it back.

## 3.7.0-beta.3 (2026-12-26, experimental)

### Added
- Morrow Table > More > Settings > **Sample recipes**: the 30 recipes of the example, with their photos where this copy has them, become your own. They can be removed again in one step.

### Fixed
- Inside Morrow, adding a photo in Morrow Table waited for ever and nothing was kept.

## 3.7.0-beta.2 (2026-12-26, experimental)

### Fixed
- Live sync, sign-in: Morrow says what is really in the way (not the installed app, not allowed, or the error of the connection) instead of "Firebase could not be reached" every time.
- On Windows, the connection no longer fails only because the check for withdrawn certificates gets no answer.

## 3.7.0-beta.1 (2026-12-26, experimental)

**Morrow Table on the phone and in Morrow is one product.** Live sync and photos need a one-time setup: `sync/SETUP.md` in the repository KogsScanner. Without it everything works as before.

### Added
- **Live sync** through a free Firebase database of your own: shopping, pantry, meals, water, meal plan and recipes appear on the other devices by themselves. Changes made without a connection are kept and sent later. The Google Sheet stays as backup.
- **Meal plan and water go both ways** between Morrow and the phone.
- **Photos** of recipes, products, meals and receipts, kept privately in your Google Drive in the folder Morrow.
- **Phone pages** for Today, Pantry, Scan, Cook, Shopping and the week.
- Example data for trying things out. It exists in memory only.
- Morrow asks once before it starts the program that reaches your database.

### Changed
- Two devices that change different parts of the same thing both keep their change. Undo takes back only what the undone step changed.
- Buying part of an amount leaves the rest on the list, on every device.
- Opening Morrow Table writes nothing by itself.

## 3.6.0-beta.3 (2026-12-26, experimental)

### Changed
- Shopping: a ticked item stays where it is, struck through, so that it can be taken back. After two and a half seconds without another tick, the ticked items glide to the bottom of their department.
- Kitchen towels, napkins, baking paper and other household items with English names are recognised as household.
- **Everything that is bought moves to Pantry**, kitchen towels and soap too, and the button counts all of it. Household items have no best-before date there and are not offered as food. Bags, deposits and fees on a receipt are still only paid for.

## 3.6.0-beta.2 (2026-12-26, experimental)

**Two ways to finish shopping.**

### Added
- **Photo of the receipt**, in Shopping: what is ticked and on the receipt goes to the pantry without a question. Only differences are asked, in one window: ticked but not on the receipt, on the receipt but not ticked, and food that was never on the list.
- The names on the shopping list go to Claude together with the photo, so that a German receipt finds an English list. The printed name is remembered.
- Under *Change* an item of a receipt can be matched with the list by hand.

### Fixed
- **Photos of receipts could not be read inside Morrow at all**: Morrow Table was never told that Claude is there.
- Recipes and Shopping: the scrollbar cut off the right edge of the cards.
- A ticked item no longer leaves a rest on the list when the pack on the receipt was smaller.

## 3.6.0-beta.1 (2026-12-26, experimental)

**Morrow Table, redesigned.** Five pages that fit the window; only long lists and reading panes scroll. Nothing stored has changed, and 3.5.0-rc.1 stays the candidate for `main`.

### Added
- **Overview:** the next meal with its picture leads the page. Below it the meals of the day, the week at a glance, nutrition, water, what to buy and what to use soon. The arrows show another day.
- **Meal planning:** a panel beside the week with four tabs: *Week*, *Plan*, *Recipes* and *Preparation*. A click on a meal opens it there, with portions, ingredients at home and suggestions that need the least shopping first. A planned dish can be dragged to another empty meal.
- **Recipes:** picture cards beside the open recipe, filters for favourites, what can be cooked now, quick and high protein, and **Add photos**, which matches several pictures to recipes by their file names.
- **Pantry:** four figures that filter the list, amounts that change in the row, and recipes that use up what expires.
- **Shopping:** two columns by department, filters for today and this week's meals, and a basket that moves food to the pantry in one step.
- **Example day:** 30 recipes, 55 items in the pantry, 30 on the shopping list and two planned weeks. They live in memory only and are gone when the example is switched off.

### Changed
- The meal week stands on its side: one row per day, one column per meal, so that names have room.
- Meals in the calendar count as *to confirm*, not as open.
- Hiding the panel brings back the small window beside a meal.

## 3.5.0-rc.1 (2026-12-26, experimental)

**The release candidate of 3.5: every page was gone through once more as one app.** Nothing stored has changed; the previous version still reads all data.

### Added
- **Your place is kept.** The sidebar opens a product where you left it, with its list, filter and scroll position. A second click leads to its overview.
- **Goals:** *Your data* moved from Reviews to **Settings > Data**, which also holds the switch for the example day.
- **Projects:** **+ New project** starts one, also when there is none yet.
- **Morrow Table:** pictures by main ingredient for foods without one; department list in Shopping with everything in view.

### Changed
- **The example day is off by default.** Settings > Data switches it on.
- **Calendar:** Month shows only the weeks it needs and fits the window. Short appointments lie on top of the long block they overlap. One toolbar row, and a side panel that folds.
- **Tasks:** no sideways scrolling, a slim row of figures, and details that say each thing once.
- **Time:** three leading figures, the rest smaller. 07:00 to 22:00 fits without scrolling, and the legend names only what is on the page.
- **Goals:** a weekly routine is judged by this week, with the same words on Today, in Goals and in Train. *To decide* is a slim strip, *Archive* and *Delete* stand under **More**.
- **What if** shows all goals at once, with the rate in readable numbers.
- **Your next week** starts with one set of choices, fits seven days in the window and shows *Undo* only when there is something to undo.
- **Ledger** opens with the monthly budget and its chart. **Train** lists the workouts of this week, then later ones.
- **Settings** has five groups beside each other instead of one long page.
- **Meals** say "planned", "cooked", "eaten" and "logged" for four different things, everywhere.

### Fixed
- Month forgot the chosen day when it was opened a second time.
- A goal was "on track" on Today and "behind" in Goals in the same week.
- On a small window, Today hid what is missing for dinner and showed what was eaten.
- Text of the program code appeared in one dialog of Meal planning.
- Units such as "1 cup" or "2 cloves" keep their amount on the shopping list.
- A receipt is read to the end when you leave Morrow Table meanwhile.
- A double click on *Log as eaten* no longer logs a food twice, and a planned recipe counts as that meal whichever way it is logged.
- The meal plan no longer asks for what you have put on the shopping list yourself, if that is enough.

### Removed
- Nine pages that only said "Coming soon". Old links lead to the overview of the product.

## 3.5.0-beta.14 (2026-12-25, experimental)

### Added
- The example day is back for testing, on by default on a computer: a busy Friday with made-up data. **Exit** on Today or in the sidebar brings back your own data, a switch in Settings brings back the example. It lives in memory only.

## 3.5.0-beta.13 (2026-12-25, experimental)

**Overviews fit the window, and Today says only what matters.**

### Added
- Goals share the height of their panel: up to about 12 fit a laptop window, more scroll below the fixed head.
- [LAYOUT.md](LAYOUT.md): how pages use the window, density, development phases. 

### Changed
- **Today:** the middle and the right column are equally wide, and Next 7 days ends on one line with Table.
- **Next 7 days:** one line a day with the main activity, the hours of work and their load. A click opens the calendar on that day.
- **Table on Today:** the next meal with its time, what was eaten, and one line each for shopping and the pantry.
- The line below the date, and **Needs attention**, name the problem in a few words. Each leads to where it is solved.
- **Today** counts planned, tracked and free time; the free times in the list add up to the last figure.
- **Goals** says a common start once in the head and no longer repeats "standard" in every row.
- In low windows Goals, Your next week and Ledger use closer spacing.

### Fixed
- **Water** reacts at once, also to quick clicks. The bar no longer jumps back, and no message covers the page.
- The timer bar no longer covers the last rows, and it no longer makes pages scroll.

## 3.5.0-beta.12 (2026-12-25, experimental)

### Removed
- The preview data of beta.11. The app shows your own data only.

## 3.5.0-beta.11 (2026-12-25, experimental)

**Today is one calm page: the day on the left, the outlook in the middle, your products on the right.**

### Added
- **Preview data:** the app starts with a full made-up day (Friday 25 December 2026, 14:35), kept in memory only. *Exit*, at the top of Today and in the sidebar, brings your own data back; Settings has the switch.
- **Now:** what is on at the moment, with planned and tracked time, Start, Pause, Complete and Later. A free moment proposes a task that fits.
- **Next 7 days** compares the load of the days on one scale and marks full days, overlaps and deadlines.
- **Needs attention** in place of the deadlines: overlaps, full days, deadlines without enough planned time, insights.
- **Ledger** draws the month against its budget. Hidden amounts hide the line too.

### Changed
- One timeline holds appointments, planned tasks and sessions. What is over folds into one line when there is little room.
- **Goals** says for each goal whether it is reached, on track or at risk, and goes back week by week.
- **Table** shows the next meal first. Water is its last line, with a small and a large glass; the target (now 2 litres) and other amounts are set in Morrow Table.
- **Train** shows the workouts by name; walks stay with the goals.
- No click, tick, week or reveal moves anything on the page.

### Fixed
- A weekly goal with enough sessions planned is no longer reported as at risk.

## 3.5.0-beta.10 (2026-12-25, experimental)

**Today fits the window, and Morrow Table stands still while you scroll.**

### Added
- **Today** in three columns without scrolling: agenda, tasks and water; the next seven days, goals and deadlines; food, training and money. What does not fit is one click away ("+3 more").
- **Water:** a target per day, quick amounts, your own amount, corrections. The same on Today and in Morrow Table, at once.
- What to buy for today's meals stands apart from the general shopping list.
- The dishes of the week have their own tab, *Cooking*, in Meal planning.

### Changed
- Insights stand in the card they are about. All of them, with the snoozed ones and the patterns, open with *Insights* at the top of Today.
- Meal planning shows seven days and every meal without scrolling.
- Recipes: list and recipe scroll on their own, and the list keeps its place. Pantry: only the list scrolls.
- Settings hide cards of Today; their order is fixed now.

### Fixed
- The selectors above the pantry no longer jump when the list gets shorter.

## 3.5.0-beta.9 (2026-12-25, experimental)

**Every product opens with its overview, and plan and shopping list agree.** The answer to an independent review.

### Added
- **Morrow Table, Overview:** the next meal, planned meals inside the day, this week's plan, cooking session and shopping.
- **Log as eaten:** a planned meal is logged with one click and shown as eaten in the plan, for as long as the entry is there.
- **Good for:** a recipe says for which meals it may be planned.
- **From your draft:** Shopping shows what an unsaved meal plan needs.
- Pages for Train (Workouts, Routines, Progress), Ledger (Transactions, Budgets, Savings) and Utility (Tools, Presets, History). They say "Coming soon".

### Changed
- The shopping list follows the meal plan: amounts at home and bought are subtracted, own items and amounts stay. Morrow says it is done only when Morrow Table has confirmed it, and offers to try again.
- What an earlier week needs is not counted as at home for a later one.
- *Compare plans* counts late dinners and open breakfasts, and says why cooking ahead is missing.
- The tab *Calendar* of Morrow Plan is called *Overview*. *Plan sessions* opens the week it stands beside.
- Clearer words on Today, Tasks, Time, in the week report and for backups.

### Fixed
- *Only warming up* no longer leads to fresh cooking, and a trip is no longer called "home".
- Search and planned meals open the right recipe.
- A portion older than the days its recipe keeps is refused.
- Circles in the list of goals no longer lie over the text.

## 3.5.0-beta.8 (2026-12-25, experimental)

**A temporary layer for demo data.** No feature or design changes.

### Added
- Demo data is kept in one document of its own (`_demo`) and is only joined to the real data on screen. It is never sent to Google Calendar, Google Sheets or the Drive backup.
- **Remove demo data** at the foot of the sidebar (on the phone in Settings) deletes all of it after one question. The button is only there while demo data exists.

## 3.5.0-beta.7 (2026-12-25, experimental)

**Morrow Table plans your meals around your calendar.** *Plan my meals* replaces *Suggest a week*.

### Added
- **Three ways, one draft:** *Plan for me*, *Plan with me* (up to nine short questions) and *I'll plan myself*. The draft saves itself, with undo and redo. Calendar, week and shopping list change only when you press *Save the plan*.
- **Your evenings:** from the calendar, the way home, shopping, training and trips the app works out when you are home and which recipes fit. Every guess can be opened and corrected; places are remembered.
- **Cook fresh, cook extra or cook ahead:** a cooking session is suggested only when several evenings are too short. It can be on the Sunday before, also across the turn of the year. Its time can be changed or dragged. *Don't cook ahead* holds for the whole week. *Compare plans* shows the differences.
- **How long dishes keep** is asked, never guessed. Without an answer a dish is planned for the next day at most.
- **Breakfast** is a routine with one usual recipe, whose ingredients should always be at home. Lunch and weekend are left out until you choose them.
- **Prep:** the session step by step, the missing ingredients, and portions that were not eaten: eat them another day, freeze them, or mark them as gone.
- **Shopping:** shops are closed on Sundays and Austrian holidays. The usual shopping day is learned from receipts.
- **Learning:** the plans you save move suggestions forward or back. It is shown in the preferences and can be switched off or forgotten.
- **Protein and kcal per portion** where every ingredient has values, and an optional reminder on Thursday before a busy week.
- A dish cooked in Morrow Table is marked as cooked in the week, with the portions that were made.

### Changed
- Recipes, guide and preparation share the right side of Meal planning.
- Your next week counts a cooking session once, in the week it is cooked in, and leaves breakfast out.

### Fixed
- Recipes and shopping list in Meal planning were almost invisible on the phone and in narrow windows.

---

## 3.5.0-beta.6 (2026-12-25, experimental)

### Added
- **Drag blocks in Your next week, also in the view by day.** Up and down changes the day, left and right the time. It works in all three ways of planning, for planned blocks, for suggestions of the open question and for blocks the app has put into the calendar earlier. A block that was moved stays there when the week is planned again. By keyboard the arrow keys do the same.
- **Start of the day** under Preferences: nothing is planned before it. It is 8:00 until you change it. Proposals that were already made for an earlier time are moved.

### Changed
- **Plainer words** on every button and label of Your next week, for example *Check the plan*, *Find another time*, *Keep both*, *Optional*, *Skip* and *Kept free*. The view *Changes* is called *List*.

---

## 3.5.0-beta.5 (2026-12-25, experimental)

**Your next week is new.** It starts with what is fixed, then plans tasks, then goals.

### Added
- **Three ways to plan, one draft:** *Plan for me* makes the whole plan, *Plan with me* asks five to eight questions, *I'll plan myself* has your list on the left and the week on the right. You can change between them at any time, nothing is lost.
- **Days that are different.** Several days with the same entry, such as a trip, are asked about once: away, partly busy, completely free, or as usual. Then you say for each activity whether it is planned there, only possible, open or paused. Leaving, coming back, travel and packing count too. Answers can be kept as a profile.
- **Tasks:** length and "plan, next week, leave" in one list. Long tasks are split into sessions before the deadline and become parts of the task.
- **How full the week gets:** relaxed, balanced, productive or your own share of the open time, and for single days rest, light, normal or intensive. Every hour counts once.
- **Goals** in one table with number and part of the day. Fewer days mean fewer sessions; yearly targets never change.
- **To prepare:** gifts, packing, groceries and more before Christmas, New Year and trips, without what is already planned.
- **Something came up:** *Replan* on Today, on the calendar and here moves blocks of the app out of a time that does not work any more. Appointments stay.
- **Compare plans** shows up to three plans that really differ. **Changes** lists what would be added and what has no room, with the reason.
- **Preferences:** what is planned automatically, asked, placed by hand, flexible or ignored; profiles; habits, which are only suggested after several weeks and never applied without your yes.
- More sentences: "Make it less intensive", "No tutoring after Wednesday", "Finish all corrections before Wednesday", "I can't go to the gym while I'm away".

### Changed
- What you place or move yourself stays where it is when the week is planned again.
- The seven days fill the whole height of the page in every window.
- In the review whole days and groups can be left out, and you can finish without adding anything.
- An entry over several days counts as "not decided" until you say what it means. Until then nothing is proposed there.

---

## 3.5.0-beta.4 (2026-12-25, experimental)

### Changed
- The sidebar shows each product with its logo and short name: Plan, Goals, Table, Train, Ledger, Utility.
- **One toolbar in Morrow Plan:** Calendar, Tasks, Time and Projects have the same three fields in the same place and size, and the search is always one of them. On Calendar it finds events from three months back to a year ahead, on Time logged sessions. Day, Archive and Week report of Time moved up into it.
- **One flat line under the tabs** of Plan, Goals and Table, which glides to the next tab.
- **Insights is a panel of Today** and left the sidebar. Old links to it open Today. Patterns are a card of Today as soon as one is found.
- **Ctrl+F** opens the search for everything.

### Removed
- Ctrl+K, and the briefing on the Insights page: Today shows the same appointments, tasks and goals.

---

## 3.5.0-beta.3 (2026-12-25, experimental)

### Fixed
- Texts that were cut in a window of about 1081 px: the note under the week grid, when a task is scheduled (beside the calendar), and task names in the day's head, which now end in "…".

## 3.5.0-beta.2 (2026-12-25, experimental)

An independent review of the whole workspace: three rounds, each tested.

### Added
- **Search (Ctrl+K)** also finds finished tasks, appointments, settings and ingredients, forgives a typing mistake, says why something was found, and offers "New task" and "Ask Guide" when nothing fits.
- **What Guide may read** stands beside the conversation, each area with what it holds.
- **Planned meals** of Meal planning appear under Overview in Morrow Table.
- Did you train? is answered with Yes or No on the page of Morrow Train.

### Changed
- One shape for buttons, fields and panels; one right edge and one first line on every page.
- In the calendar the name of an event comes first, its time below.
- Long names take a second line. They no longer push Schedule, Archive or Delete out of view.
- Yes stands before No everywhere. "Effort" in the task form is called "Estimate", as in the list.
- The large text size, windows from 720 px and pages at 200 % show every button and name.
- The calendar, goals and the start of the page are faster.

### Fixed
- A description of a Google event can no longer run code in the details window.
- Changes from two devices or two windows no longer overwrite each other when a form is saved.
- A day or time that does not exist is not saved as something else; the form stays open and says why.
- Escape asks once before typed text is lost.
- "Continue later" counts as planned time on Today.
- Your next week counts only the ticked blocks and no longer says "nothing is written yet" after writing.
- A session over midnight is counted once; a timer forgotten overnight asks for its end.
- Amounts keep their cents in entries and messages.
- After a click by keyboard the focus stays in the list.
- Morrow Table: the same receipt from two devices counts once, a deleted food no longer blocks cooking, and a backup keeps values typed on another device.

---

## 3.5.0-beta.1 (2026-12-25, experimental)

### Changed
- **Life is no longer a page.** What it held now stands where it belongs: goals, What if and reviews in **Morrow Goals**, meal planning in **Morrow Table**, **Your next week** and **Insights** beside Today. Entries, exports and old addresses (`#life`, `#meals` and so on) keep working; the stored names are unchanged.
- **Morrow Plan is Calendar, Tasks, Time and Projects.** Tasks are a table with the details of the chosen task beside it.
- **Your next week** is a guided review: questions on the left, the draft by day on the right, then a list from which only the chosen blocks are added. It resumes where it was left. The grid by hour is one click away.
- The standard text size is larger. "Compact" gives the former size.
- Amounts of money are hidden in every summary (goals list, insights, reviews, notifications) until "Show amounts" is on. The goal you open shows its own.
- Cards no longer grow on hover, because that moved their text.

### Added
- **Morrow Table inside Morrow**: overview, meal planning, recipes, pantry and shopping as tabs of the page.
- **Search and commands** (Ctrl+K or Search in the sidebar): tasks, goals, pages and actions, with the matched letters in bold.
- **Spacing** (compact, standard, comfortable) under Settings, and cards on Today that can be moved both ways.
- **Training this week** in one table: target, scheduled, done.
- Connections state in words what is linked, off or in need of attention.
- `node tests/showcase.js <file>` writes a page with every shared component in all its states, for development only.

### Fixed
- All seven days of the calendar fit into a small window; tables hide side columns before they cut dates.
- At 200 % zoom or in half a window all buttons of a page head stay in the window, and the meal plan stays readable.
- "Delete all goal data" lists what is deleted and what stays.

---

## 3.4.0-beta.1 (2026-12-24, experimental)

### Added
- **Morrow Ledger is a page of its own** in the sidebar and under More on the phone: every savings goal and spending limit with the amount so far, what remains, how far it is ahead of or behind the plan, the target date and the latest entries. Contributions and spending are added there. Amounts stay hidden until "Show amounts".
- **Morrow Utility is a page of its own**. Its one tool so far, the Markdown converter, opens from there in the installed app on Windows. No product in the sidebar leads out of Morrow any more.
- Settings show the version.

### Changed
- The sidebar has Morrow's dark ink with the white logo, and each product its own mark in its colour.
- The installed app takes the icon of Morrow.

---

## 3.3.0-beta.2 (2026-12-24, experimental)

### Added
- **Morrow Train has a page**: planned sessions, sessions to confirm, the week and the training goals. It opens from the sidebar, from More on the phone, and directly with `#train` at the end of the address, for the Home Screen widget. There is still no app for exercises and weights.

---

## 3.3.0-beta.1 (2026-12-24, experimental)

### Added
- **Morrow on the phone**: every page that so far was only on the computer now works on a phone, with the same data. A bar at the bottom leads to Today, Calendar, Tasks and Goals; **More** has Guide, Your next week, Insights, Time, Meals, Morrow Table, Morrow Ledger, Morrow Train, Connections and Settings.
- On the phone, goals and reviews show the list first and then one goal at a time. Dialogs come up from the lower edge, and a running timer stays above the bar.
- A phone starts with Today until another page was opened.

### Not on the phone
- Morrow Utility (a Windows program), the feature tour and the text size setting (the phone has its own).

The computer version looks and works as before.

---

## 3.2.0-beta.3 (2026-12-24, experimental)

### Changed
- Until the logos are entered, every product shows an **M in bold Palatino in its own colour** instead of a grey name plate; the app icon shows the same M.

---

## 3.2.0-beta.2 (2026-12-24, experimental)

### Added
- **Daily backup in Google Drive**: switch it on under Connections. Once a day, while the page is open, all data goes into a new file in your Drive; with a Google Sheet of Morrow Table a second file holds that app's data. Files are only added, never changed or deleted. Needs the Google Drive connector with `create_file`.

---

## 3.2.0-beta.1 (2026-12-24, experimental)

The workspace is now called **Morrow**: KogsKalender is Morrow Plan, KogsNutrition is Morrow Table, KogsKonverter is Morrow Utility and the assistant is Guide. Money goals carry the name Morrow Ledger, training Morrow Train. Stored data, keys, folders and addresses keep their old names, so nothing has to be moved.

### Added
- **Today** starts with one line: what is next, what to do first, what to decide. Appointments can be opened there.
- **Travel week** in Your next week: choose the days you are away. Only these days pause, nothing is proposed on them, and the evening before can be kept free for packing.
- **Money goals** show what remains and how far they are ahead of or behind the plan.
- **Settings** in the sidebar: text size (Compact, Standard, Large), appearance, cards, money and working hours.
- `logos` in `private.js` for the product logos of a private copy; without them neutral name plates are shown.

### Changed
- One colour per product, page titles in Georgia and everything else in the system font. No fonts are loaded from Google any more.
- The page scales with the width of the window.
- Export of Life data says when the files contain money goals.

### Fixed
- **An event is never created twice**: when the answer of Google Calendar is lost, the app looks the event up before trying again.
- When one calendar cannot be read, the others are shown, the page says which one is missing, and its time does not count as free.
- Masked amounts are not in the page any more, not even for a screen reader.
- Setting the start of a running timer to the evening before is exact when the clocks change.

### Removed
- `brand` in `private.js`, replaced by `logos`.

---

## 3.1.0-beta.3 (2026-12-24, experimental)

### Changed
- Cards have one soft shadow everywhere, a little stronger under the pointer. On Today and the KogsNutrition page a card also grows slightly. The dark theme has its own shadow; "reduce motion" switches the movement off.
- **Start work** has its place at the foot of the sidebar, so it no longer covers a page. A running timer stays where it was.
- While KogsNutrition is synced, its page no longer offers a backup file or removing the copy.

### Fixed
- **Shopping and recipes from KogsNutrition** are sorted into the right aisle instead of "other". A copy that is already stored is sorted again by itself.
- Past events, small times in the day timeline and red words in the dark theme are easier to read. Small buttons in Life and Meals are larger.
- A question that is asked again right after "Cancel" no longer takes the old answer.
- In the week of meals, "Mark as out" is reachable with a screen reader.

---

## 3.1.0-beta.2 (2026-12-24, experimental)

### Added
- **KogsNutrition updates by itself** when it saves to a private Google Sheet: enter the link of the sheet on the KogsNutrition page under "Update by itself". The page only reads the tab `nutrition`. The backup file still works. Needs the Google Sheets connector with `get_values`.

### Fixed
- After a session was added from Insights, the calendar is read again at once.

---

## 3.1.0-beta.1 (2026-12-24, experimental)

One **workspace** around the calendar: a sidebar, a Today page, an assistant and a page for KogsNutrition. The tabs of 3.0.0 are unchanged. [FEATURES.md](FEATURES.md#21-workspace-sidebar-and-today) explains each part.

### Added
- **Sidebar** with the pages and the connected products. It can be folded or switched off.
- **Today**: agenda, tasks, decisions, goals of the week, training, food and money goals as cards that can be hidden and reordered. Amounts are masked until shown.
- **Assistant**: answers questions about calendar, tasks, goals, hours and food, and names what it used. It only proposes; events, tasks, sessions and shopping lines are added with a click and can be taken back. Each area can be switched off, money is off by default.
- **KogsNutrition page**: reads a backup file of that app and shows stock, dates, portions and shopping as a dated copy. Recipes can be taken over into Meals.
- **Connections**: what is linked, and how old each copy is.
- `brand` in `private.js` for a name and logo in the sidebar of a private copy.

### Not included
- No automatic sync with KogsNutrition, and no KogsGym yet.
- The phone view is unchanged.

---

## 3.0.0-beta.1 (2026-12-24, experimental)

A new **Life** tab for goals, weeks and meals. Everything from 2.0.0 works as before, and nothing appears in Life until you add something. [FEATURES.md](FEATURES.md#12-life-overview) explains each part.

### Added
- **Life tab** with goals in eight areas: routines, totals, balances, limits and projects with steps. Each has a minimum, standard and stretch level where it makes sense.
- **Questionnaire** that turns answers into a plan and checks it against the hours of a week.
- **Dashboard** with progress, forecast, this week, time per category and a calendar of active days.
- **Next week**: proposes times for tasks, routines, cooking and rest around the appointments; drafts can be dragged, and nothing is written to Google Calendar without a click. One Undo removes what was added.
- **Life modes** for exams, holidays and recovery.
- **What if**: forecasts and weekly capacity before a goal is changed.
- **Meals**: recipes, portions, leftovers and a shopping list. Hidden until switched on.
- **Insights**: what needs a decision, a daily and weekly briefing, patterns, and system notifications in the installed app while it runs.
- **Reviews** for week, month and quarter, and a page for the year to print.
- Export of all Life data as CSV or JSON, and "Delete all Life data".
- A format for handing over workouts and recipes, described in [INTEGRATIONS.md](INTEGRATIONS.md).

### Changed
- The desktop capability also asks for notifications; they are optional.
- The build stops when two source files use the same name.

---

## 2.0.0 (2026-12-24)

The first release since the shareable version 1.0.0. It adds time tracking next to planning. Tasks, templates and settings from 1.0.0 are kept; see "Updating an existing copy" in [SETUP.md](SETUP.md).

### Added
- Timer bar on every tab with Pause, Continue later and Finish.
- Time tab: the day's plan next to the time worked, with late starts, overruns and blocks without logged time.
- Hours archive by year, quarter, month and week, with CSV, print and optional CSV folders on the computer.
- Slot planner that looks up to 12 months ahead and moves flexible blocks out of the way.
- Start, Duration and End fields in every form with times; the third is suggested.
- Working hours for each day of the week, and "Outside hours".
- "Add with AI" logs time and controls the timer.
- A choice of what to keep when a task with parts is deleted, and one Undo for "Mark done" on several tasks.
- A short tour after each update, and "What's new" under the gear.

### Changed
- The Tasks tab fills the window and has a details panel.
- The source is split into files in `src/`; `index.html` is built from them and checked by tests on every push.
- CSV export needs the **downloads** capability.

### Fixed
- More than 30 fixes for saving, Undo, calendar blocks, repeating tasks and clock changes, listed below.

### Removed
- `ToDo-app.zip`; use GitHub's **Code → Download ZIP**.

---

# Development history of 2.0.0

The steps that led to 2.0.0, newest first. Some early entries describe features that were changed again later.

## Experimental (final steps, Save logs, delay split)

### Changed
- **Change the task of a running timer**: the pencil next to the name in the timer bar opens the list. The time so far is kept, and "General work, no task" can be chosen too.
- Messages appear above the timer bar instead of partly behind it.
- **Discard timer** is now a red bin at the far right of the timer bar. Hold it until the red ring is full; Undo brings the timer back. The ▾ menu only appears when a next planned block can be started.

### Fixed
- The calendar's horizontal lines are exactly at the full hours at every zoom level, on weekends too, and the hour labels are centred on them.
- Undo now says so when a removed calendar block could not be created again, also after deleting a single task or ticking the last part.
- A `.gitignore` that cannot be read is no longer overwritten when the hours archive is set up; the app asks you to add the line yourself.
- Stopping the timer no longer loses the session when a save fails: the timer keeps running until the time is stored, and stopping twice logs it only once.
- Editing a logged entry with pauses keeps its start, end, pauses and source; the dialog shows the pause and net time under the times. Moving an entry to another time or day takes its pauses along.
- Undo after editing an entry restores that entry even if another one was opened since; Undo for timer changes no longer touches a timer started later.
- A logged entry moved to another week no longer shows as deleted in the old week, and Restore keeps the link to its calendar event.
- "Save logs" saves merged sessions before deleting the originals, so a failed save loses no time, and pressing it again gives the correct total.
- A failed update no longer overwrites a task with the copy this device has in memory, so changes made elsewhere survive.
- A failed save is no longer reported as success: task and event forms stay open with your text, no calendar block is created for an unsaved task (or it is removed again), and bulk actions say how many failed.
- Changing a category retries deleting the old event and says if it is still there; in the bulk action the category stays unchanged when the block cannot move.
- A calendar block is never created without its task, and trying again in "Add with AI" never creates a second Google event.
- The slot planner loads appointments as far as it searches, so it no longer suggests times that are already taken.
- If the Uni or Tutoring calendar is missing in Google, the app says so and creates no block instead of using the main calendar; calendars with more than 250 events in a range are read completely.
- An unclear or failed answer from Google no longer removes a task's block; it is checked again at the next refresh, for all blocks.
- A failed entry in "Add with AI" keeps its fields and offers "Try again"; only the missing steps are repeated.
- Overlapping pauses or sessions are counted once: no invented gaps and no "On plan" above 100 % from two sessions at the same time.
- Logged and running work stays linked to the block it belongs to, also for "Log as planned" and calendar events; "Save logs" no longer warns "no task" for work on an event.
- A block rescheduled today is counted once in the archive, not at both times.
- The archive's work figures for past blocks follow your logged entries when you delete, edit or restore one; the planned times stay as saved.
- "Save logs" no longer merges sessions with a different activity or calendar event, and keeps both notes when it merges.
- Future work can no longer be logged: "Log as planned" appears once a block has ended, an end more than 5 minutes ahead is refused, and impossible dates or times are not accepted.
- A new CSV format now reaches the files already on your PC, also when file access is ready before your data has loaded.
- A CSV that cannot be written because it is open is now tried again at the next save, the other files are still written, and the app says so.
- **Working hours per day**: Settings has one row for each day (working day, from, to) and "Copy Monday to all working days". Days off are only planned within "Weekend planning" when no working day fits. A change applies from today; earlier days keep their figures.
- "After 20:00" is now **"Outside hours"**: all work outside your working hours counts, including early mornings, after midnight and days off, without pauses. "Weekend" counts only the time that falls on Saturday or Sunday.
- Deleting a part also removes its line from the parent task (Undo restores both), renaming a part's line keeps its link, and a part that no longer exists is not counted any more.
- Deleting a task that has parts now asks first: delete everything, or keep the ticked parts as separate tasks or as one group. One Undo brings everything back, and logged time is never deleted.
- Text you are typing is no longer wiped when data or the calendar refresh in the background (template form, bulk deadline and category, "Add with AI").
- A block that is moved back and forth in Google Calendar is followed every time, not only the first.
- "Mark done" for several tasks now has one Undo, which also brings back their calendar blocks and removes the next copies of repeating tasks.
- On the Time tab, the left and right arrow keys and "t" now move the visible day instead of the hidden calendar week.
- After midnight, also when the computer was asleep, the app now moves to the new day: today's events, the Time tab and the Overview week.
- Monthly tasks keep their day (31.1., 28.2., 31.3.) instead of drifting earlier, and finishing the same repeating task on two devices creates only one next copy.
- A repeated or duplicated task no longer inherits the old block or "block removed in Google".
- The slot finder now finds a free time on a weekend day you choose, and suggests quarter-hour times only.
- A device that is not on Vienna time now gets a short notice above the calendar, and on the two days of the clock change the day timeline uses 23 or 25 hours for positions, hour labels and dragging.
- CSV cells that start with spaces and then a formula sign are neutralised too, and "Add with AI" is told to treat calendar and task titles as data, not as instructions.

### Changed

- In the task details, the Reschedule button no longer covers the block's time.
- The **Archive** view has a "Course or part" filter for the list, the totals, the CSV button and the print, and a printed report ends with a signature and date line; the files on your PC stay complete. The old, unreachable hours window is gone.
- The monthly, quarterly and yearly archives are much smaller now, so a busy year no longer reaches the storage limit, and a period with planned blocks but no logged time gets its own file. The CSV files look as before.
- The folder of the hours archive on your PC can be changed in the Archive view ("Change folder"); new installations use Documents/KogsKalender/Hours archive. The app no longer moves any file on your PC to the Recycle Bin, and a personal path and name are gone from the public code.
- The setup guide now asks for the download permission that CSV export needs, and explains that full file access is only for the optional archive folders.
- The blocks and bars of the day timeline can be reached with Tab and opened with Enter or Space, screen readers get a description of each, work log rows open on Enter, and two sessions at the same time are shown above each other instead of covering one another.

### Removed
- The outdated `ToDo-app.zip` is gone from the repository; use GitHub's **Code → Download ZIP** as described in `SETUP.md`.

### Added
- After an update, a short guided tour shows what changed, once per account; "What's new" under the gear opens it again.
- The timer of a task has three buttons, Pause, Continue later and Finish; "Continue later" logs the time, keeps the task open and puts the rest into the next free time in the planner (never into Google Calendar, never past 22:00).
- The message after it has "Change" (tomorrow, pick a time, decide later) and one "Undo" for everything; the same choices are on the new block's card, and a past block without logged time has "Move".
- Work that runs longer than its block shows the block growing, and later task blocks it covers move back in the planner; "Finish" names the later blocks it removes.
- A partly finished task shows its progress (for example `40% · session 1/2`) on its blocks in the Time tab and in the task row; click the percentage to set it by hand.
- **Slot planner that reaches further**: "Schedule" and "Reschedule" now show the four next free times, a list of days with a date, start, length and end above it, and "More" to go on to 2, 5 and 12 months; a typed date is shown directly.
- The planner shows fixed appointments in grey and flexible blocks dashed. A new block that lands on a flexible one moves it before its own deadline (only on screen until you save), you can drag flexible blocks yourself, and one Undo puts everything back.
- "Schedule parts" has the same "More" steps, so parts can be placed further out, and marks fixed and flexible appointments.
- **New time fields** in every form with Start, Duration and End: the estimate suggests the length (when logging time it is only a one-click button, so no duration is assumed), times can be typed fast (930, 1h30, 7.1.) and changed with the arrow keys, there are length buttons and "End at deadline", and a mismatch is solved with one click.
- **Just start working**: when no timer runs, a "▶ Start work" button sits bottom-left on every tab (shortcut `w`). It starts the timer right away without a task. While it runs, the timer bar shows "General work · pick a task …": pick the task, part or calendar event whenever you like and the whole session counts for it. If you never pick one, it is logged as "General work".
- **Time tracking for calendar events**: any event (not only task blocks) can be tracked. Click it in the Time tab for ▶ Start, "Log as planned" or "Log other time …"; the Log dialog has a "Calendar events" group (today and yesterday). Entries keep the event (eventKey, category) and show in the plan vs actual analysis like task blocks.
- **Add with AI logs time**: "worked 9–11 on ICA 2", "gestern 1,5 h Tutorium", "start timer for Sprechstunde since 14:05", "stop", "pause", "weiter", "fertig mit dem Block". The AI gets your tasks, parts and the events from yesterday to tomorrow and matches the entry to one of them. Each time log shows as a card with task/event picker, activity, date and Start / Duration / End: only times you said are filled in, the third is suggested in italic, a mismatch blocks saving, overlaps with logged time ask once. Timer cards start, stop, pause, resume or end the block.
- **Plan vs actual in the one CSV per period**: the archive stores each planned block of each day (calendar time, planned time after planner moves, actual first start / last end, worked minutes, linked sessions, start delay split into carried over + own delay and where it came from, early start, worked − planned, status; past days' plans frozen once saved). The week/month/quarter/year CSV keeps one file per period and gets these as extra columns on every session row; planned blocks without any session get a "no session" row. Task totals are unchanged.
- **Hours archive on this PC** (installed desktop app): on first start the app creates (CSV files only, no README) `Hours archive\<Year>\<Year-Qn>\<Year-MM Month>\` with one CSV per ISO week (kept up to date automatically) and the month, quarter and year CSVs (copied by Save logs). All quarter and month folders of the running year are created at the start and checked again on every Save logs. Needs the app's file access once ("Create archive folders"); afterwards it runs silently. "Open folder" in the Archive view. The app folder is a Git repo, so `Hours archive/` is in `.gitignore` (the app adds it there too if missing); other systems fall back to `Documents\KogsKalender\Hours archive`. In the browser the archive stays in the app's storage.

### Changed
- **Day timeline: the two marker rows are labelled** "Start" (late / carried over / early start) and "End" (ran longer than planned), with a tooltip on each.
- Activity guess recognises "korrigieren" as Correction.
- **Archive start-up check (rule for all archives)**: on start and on the first load after an app update, every archive on the PC checks that its required folders and files exist and creates only what is missing. Existing files are only rewritten when their data changes or the archive's file format version changes. New archives register once with `diskArchive({id, fmt, dirs(), files()})`. The hours archive is the first one (format 3).
- **Tasks: Workload as 2 × 2** cards instead of 1 × 4.
- **No more "archive isn't on this PC" banner after updates**: the desktop app asks for file access again after every new version. If the archive was set up before, the banner stays hidden and the first click anywhere in the app renews access and syncs the folder; the Archive view shows a small "Allow and sync" line until then.
- **Day timeline rows ~10 % taller** (axis 29 px, lanes 44 px, bars 38 px) and taller delay markers (25 px, marker row 62 px).
- **Time and Tasks fill the window** (desktop): the Day view's work log grows to the bottom edge and scrolls inside (sticky header), the side column stretches its last panel and scrolls on its own; Archive, Tasks table and task details already fit and now all end 14 px above the window edge with no page scroll. While the timer runs, lists get extra room at the end so the last rows can scroll clear of the timer bar.
- **Delay and early-start markers easier to see** (Time tab): taller, bolder markers with labels always shown: "+45′ late", "+75′ carried" (grey hatched), "+30′ own", small delays under 5 min in amber, and new green "−11′ early" markers when a block started before its planned time. The Late starts KPI also counts early starts.
- **Start · Duration · End reworked** (all forms): all three start empty (new entries); nothing you typed or that comes from saved data is ever overwritten. As soon as two are filled, the third is suggested in italic; clear one and the suggestion disappears. If all three are yours and don't add up, the row turns red and saving is blocked until you clear the wrong one. Duration lists start with "–".

### Added
- **Save logs** button (Time tab, Day and Archive): 1) **check** – flags sessions over 12 h, overlaps between different tasks and entries without a task (click to fix); 2) **clean-up** – removes sessions under 1 minute, turns pauses under 60 s into work, merges stop + start of the same task and part within 60 s into one session; 3) saves the **weekly** files; 4) **copies** the sessions into the **monthly, quarterly and yearly** files (each complete on its own, with totals per task). Result window lists everything; one **Undo** restores what the clean-up changed. The running timer is never touched.
- Weekly files still save automatically as a safety net. Month, quarter and year show the saved copy and say when it is behind the weekly files.
- **Delay split:** every start delay = **carried over** (the previous block's work ended after this block's planned start; a planned buffer absorbs it) + **own** delay. Late starts count only own delay (from 5 min). Timeline marker: hatched grey part = carried, red part = own. Block details show "+75 min = 75 carried + 0 own" and where it came from.
- Overrun marker now shows **"+n′ longer"** (worked longer than planned), not "ended after the planned end".

## Earlier: experimental (work chunks and archive)

### Added
- **Archive** (Time tab → Archive): folders Year › Quarter › Month › Week with net hours. Every session is stored once, in one document per ISO week (`_ar_w_YYYY-Www`, readable on its own); months, quarters and years add up the weeks, so totals always match. Week and month show the task-first session list; quarter and year show tasks × months. CSV and Print for every folder.
- **Nothing is lost:** an entry deleted from the log stays in its week's archive, marked deleted, with **Restore**.
- **Task-first CSV:** task → its sessions (numbered, part/course, date, start, end, pause, net h:mm, net hours) → task total → total of all tasks. Semicolons, decimal comma, opens directly in Excel.
- Default activity follows the task (Korrektur/correction → Correction, session/Einheit → Session, …).

### Changed
- **Timer bar keeps its width:** pausing, resuming or a long run no longer change its size (state shows by colour and tooltip; every part has a fixed width).
- **Work chunks:** sessions under 1 minute of net work are not logged (timer and manual). Pauses count only from 60 seconds; shorter pauses are treated as work.
- **Work log** on the Day view is grouped by task, with sessions numbered under each task and a task total.
- **Plan row:** calendar events and task blocks share one Plan row in the timeline.
- "Week report" opens the Archive at the current week.

## Earlier: experimental (Time and Tasks revamp)

### Changed
- **One panel system for Time and Tasks:** same panel headers (sentence case, divider line), same buttons, same spacing. Both tabs fill the window; long lists scroll inside their panel.
- **Time tab layout:** date bar with Week report and + Add time; a KPI strip (planned so far, worked vs plan, on plan, late starts, pauses, not logged, after 20:00); the timeline as the main panel; logged entries below; side column with Working on / Next up, selected block, To review (only when needed), deadlines, this week.
- **Timeline:** separate rows for Calendar events, Plan and Worked; hour gridlines; bars show name and time; legend; red now line with the time; late and overrun markers; gaps hatched; 07–22 or whole day toggle.
- **Numbers fixed:** "On plan" and the difference now compare with the plan up to now, not the whole day.
- **Tasks tab:** wider task column, compact numeric columns, sticky table header, detail panel with a facts box.

### Added
- **Add past times** (e.g. corrections): + Add time on the Time tab, or click/drag in the Worked row. The dialog has a task picker with parts (open tasks and those finished in the last 3 weeks, or "No task"), Today/Yesterday, course suggestions from the task's parts and earlier entries, and **Save + add next** (next session starts where the last ended).
- **Start · Duration · End everywhere** (Log time, task time block, event edit, Add with AI): type any two, the third is calculated and shown in italic.
- **Finish · next** in the timer bar: logs the time, marks the task done and starts the next planned block of today. Undo in the toast.

### Fixed
- Finishing and starting in quick succession could log the same timer twice.

## Earlier: experimental (timer bar)

### Changed
- **Timer bar on every tab** (Overview, Tasks, Time): task name, live time (h:mm:ss), start time, Pause/Resume, Stop. The ▾ next to Stop opens: End block · task done, Something came up, Discard timer. Click the task name to open the Time tab. Escape closes menus; arrow keys move in the menu.
- The Time tab's "Working on" card no longer repeats the buttons; it points to the timer bar.

### Added
- **Change the start time** of a running timer (for when Start was pressed late): click "since 13:08 ✎" in the timer bar or the Working on card. Type a time (13:05, 13.05, 1305) or pick Planned start, −5′, −15′, −30′ or "After last entry". Shows the new running time, warns on overlap with a logged entry, refuses times in the future or before a pause. Undo in the toast.
- Starting a block 5+ minutes after its planned start offers **"Started at <planned start>"** in the toast.

## Earlier: experimental (Time tab)

### Added
- **Time tab** (web only, next to Overview and Tasks). Replaces the "Time log and hours" entry in the ⚙ menu; the week report (CSV, print) opens from the tab.
- **Day timeline**, left to right: 07–22 visible, scroll for 0–24. Plan lane shows every task block and every calendar event; actual lane shows logged and timed work, with pauses as dotted gaps. Red line = now.
- **Markers:** start delay (late from 5 minutes, in red), overrun past the planned end, "not logged" for past blocks without time, and gaps between entries.
- **Now card:** Pause / Resume, **End block · done** (logs the time and finishes the task like the Done button), **Something came up** (logs what you did; the rest of the block moves to the next free time today and later blocks are pushed back), Stop.
- **Planner-only shifts:** moved blocks are stored per day (`_dp_<date>` docs) and shown dashed. Google Calendar is never changed by them. Undo restores the day.
- **Side panels:** today's numbers (planned, actual, on plan %, late starts, not logged, pauses, after 20:00), review list, deadlines in the next 7 days (planned vs estimate), this week per course, weekend/evening limits.
- Click a plan block for details (planned, actual, start delay, duration difference, Start, Log as planned). Click an actual bar or an entry to edit it.
- Timer entries store pauses; net time = gross minus pauses.

### Tests
- `node tests/timelog.test.js`: 34 checks (pauses, segments, ripple shift, gaps, on-plan overlap, block matching).
- Rendered in headless Chrome with sample data: start, pause, resume, "something came up" and "end block" work; no script errors.


## Earlier: experimental/work-hours

### Added (step S1: time log, confirm and manual capture)
- Time log entries, stored as `todos` docs with id `_tl_<id>` (never shown as tasks).
- **Done toast** offers "Log 1:30 planned" when the task had a block. Logging is explicit; finishing a task never logs time by itself.
- **Log time** button in the task form, showing the running total. The dialog lists the task's entries; click one to edit or delete.
- Manual entry: date, start, duration (same free format as elsewhere: `1h40`, `90 min`, `1:40`), course or part, activity (Preparation, Session, Correction, Admin, Study), note.
- Overlaps with any other entry are warned about; a second Save keeps both.
- Validation: end after start, at most 24 h, no start in the future (use a plan for future work).
- Undo for logging, editing and deleting.
- Pure helpers (`tlMinutes`, `tlSum`, `tlConflicts`, `tlBuild`, `tlValidate`, `tlFmt`) with tests in `tests/timelog.test.js`.

## Earlier: experimental (steps 2 to 4)

### Added (step S2: hours report and CSV)
- "Time log and hours" in the ⚙ menu: a report for this week, last week or this month, filterable by course text.
- Summary: total, weekend hours (warns above 3:00), hours after 20:00, and totals per course.
- Timesheet table with date, start, end, net, course, activity and task.
- CSV export: Austrian Excel format (semicolons, decimal comma, UTF-8 BOM, dd.mm.yyyy, formula-safe cells).
- Print uses the browser print dialog, with a signature line. Hides the rest of the page.

### Added (step S3: running timer and review)
- Start timer from the task form. One timer at a time: starting another stops the first and logs it.
- Floating chip (bottom-left) shows the running task and elapsed time, with ■ Stop. Turns red after 3 hours.
- Stop logs the interval (under one minute is discarded) and offers Undo.
- Review list in the report: past planned blocks with no logged time, each with "Log planned" or "Not worked".

### Added (step S4: limits and Stundenliste)
- Weekend limit of 3:00 flagged in the report; after-20:00 hours shown as a separate total.
- Stundenliste: print the report for the chosen period and course.

### Known gaps
- The report is a panel in the ⚙ menu, not a Reports tab yet.
- The timer is a floating chip, not in the header.
- Done archive not yet relabelled as "planned" (no archive view exists in this version).
- Not yet tested in the running artifact. CSV download and print depend on the artifact sandbox allowing them.

### Previously (step S1)
- S2: Reports tab (Hours, Timesheet, CSV). The Done archive still shows planned hours and is not yet relabelled.
- S3: live timer, daily review queue, plan comparison.
- S4: limits, printable Stundenliste, QA against the acceptance list.

### Testing
- Pure time math: `node tests/timelog.test.js` (all pass).
- Script syntax: checked with `node --check`.
- Not yet tested in the running artifact (the browser cannot open claude.ai). Needs a manual check on PC and phone before merging.
