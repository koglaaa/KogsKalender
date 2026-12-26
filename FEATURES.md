# The features, explained

Sections 1 to 11 came with version 2.0. Sections 12 to 24 describe Morrow as it is since version 3.5, a beta on the `experimental` branch.

Version 1.0 planned your tasks. Version 2.0 also tracks what you really worked, compares it with the plan and moves the plan along when something changes. This page explains each new feature and how to use it. The short list is in the [changelog](CHANGELOG.md), and updating an existing copy is described in [SETUP.md](SETUP.md#updating-an-existing-copy).

Everything works on the computer and, since 3.3, on the phone: see [Morrow on the phone](#24-morrow-on-the-phone).

1. [Timer](#1-timer)
2. [Time tab: plan against reality](#2-time-tab-plan-against-reality)
3. [Adding time afterwards](#3-adding-time-afterwards)
4. [When the day doesn't go to plan](#4-when-the-day-doesnt-go-to-plan)
5. [Hours archive, reports and CSV](#5-hours-archive-reports-and-csv)
6. [Slot planner](#6-slot-planner)
7. [Time fields](#7-time-fields)
8. [Working hours and outside hours](#8-working-hours-and-outside-hours)
9. [Tasks with parts](#9-tasks-with-parts)
10. [Add with AI](#10-add-with-ai)
11. [Reliability](#11-reliability)
12. [Goals and the week: overview](#12-goals-and-the-week-overview)
13. [Goals](#13-goals)
14. [Questionnaire](#14-questionnaire)
15. [Overview of Morrow Goals](#15-overview-of-morrow-goals)
16. [Your next week and week modes](#16-your-next-week-and-week-modes)
17. [What if](#17-what-if)
18. [Meals](#18-meals)
19. [Insights and notifications](#19-insights-and-notifications)
20. [Reviews and your data](#20-reviews-and-your-data)
21. [Workspace: sidebar and Today](#21-workspace-sidebar-and-today)
22. [Guide](#22-guide)
23. [Morrow Table page](#23-morrow-table-page)
24. [Morrow on the phone](#24-morrow-on-the-phone)

## 1. Timer

The timer bar sits at the bottom left of every tab.

- **Start:** click **▶ Start work** or press `w`. You don't have to choose a task first. You can also start from a task's form, or from a block or event in the Time tab.
- **Choose or change the task:** use the pencil next to the name. You can pick a task, a part, a calendar event or "General work". The time so far is kept.
- **Forgot to press Start?** Click "since 13:08 ✎" and type the real start time, or pick one of the suggestions.
- **Pause:** interrupts the work without ending it. Pauses under one minute count as work.
- **Continue later:** logs the time, keeps the task open and plans the rest for the next free time.
- **Finish:** logs the time and marks the task as done. If another block is planned, the ▾ menu also offers **Finish and start next**.
- **Discard:** hold the red bin at the far right until the ring is full. Undo brings the timer back.

Only one timer runs at a time. Sessions under one minute are not logged.

## 2. Time tab: plan against reality

The **Time** tab shows one day from left to right, 07:00 to 22:00, or the whole day if you switch it.

- The **Plan** row holds your task blocks and all calendar events. The **Worked** row holds what you logged.
- Markers show where the two differ:
  - **late** or **early**: you started at least 5 minutes late, or before the planned time.
  - **carried**: the delay came from the block before, so it isn't counted as your own late start.
  - **longer**: you worked longer than planned.
- Three figures lead: planned time, worked time and the difference. The share of the plan you kept to ("On plan"), late starts, pauses, blocks without logged time and outside hours stand smaller beside them.
- **To review** lists past blocks without logged time. Choose **Log** if you worked as planned, or **Skip** if you didn't.
- Click a block or event for its details. The left and right arrow keys change the day, and `t` returns to today.

## 3. Adding time afterwards

- Click **+ Add time**, or drag across the **Worked** row.
- For a past block or event, **Log as planned** takes over the planned time, and **Log other time …** lets you enter your own.
- **Save + add next** keeps the form open, and the next session starts where the last one ended. This is handy for a long afternoon of small pieces.
- Click a logged entry to change or delete it. The app warns you when times overlap and refuses work in the future.

## 4. When the day doesn't go to plan

- **Continue later** puts the rest of a block into the next free time, never past 22:00. The message has **Change** (tomorrow, pick a time, decide later) and **Undo**.
- **Working longer:** the block grows, and later task blocks it covers move back.
- **A block you missed** has **Move …** in its details.
- **Progress:** a partly finished task shows, for example, `40% · session 1/2`. Click the percentage to set it by hand.

These shifts stay in the app's planner. **They never change your Google Calendar.** Only planning you confirm yourself, such as Schedule or Reschedule, writes to it.

## 5. Hours archive, reports and CSV

Open **Time → Archive**. The folders are Year › Quarter › Month › Week, each with its net hours.

- Weekly files save by themselves. **Save logs** checks the entries, tidies them up (removes sessions under one minute, merges a stop and restart within one minute) and updates the month, quarter and year. One Undo takes the clean-up back.
- **Course or part** narrows the list, the totals, the CSV and the printout.
- **CSV** opens directly in Excel with European settings (semicolons, decimal commas). It lists each task with its sessions and total, plus columns that compare plan and reality.
- **Print** gives a timesheet with a line for signature and date.
- Deleted entries stay in the archive, marked as deleted, and can be restored.
- **Folders on your computer (optional):** the installed desktop app can write the same CSV files into folders per year, quarter and month. It needs full file access; see [SETUP.md](SETUP.md#optional-hours-archive-as-folders-on-your-computer).

## 6. Slot planner

**Schedule** and **Reschedule** show the next four free times and a list of days.

- **More** looks further ahead, step by step up to 12 months. You can also type a date and time.
- **Fixed** appointments are grey and never move. **Flexible** blocks are dashed: if your new block lands on one, it moves to another time before its own deadline. You can also drag flexible blocks.
- Nothing is saved until you confirm, and one Undo puts everything back.
- **Schedule parts** works the same way for tasks with several parts.

## 7. Time fields

Every form with times now has **Start**, **Duration** and **End**.

- Fill in any two, and the third is suggested in *italics*. What you typed is never overwritten.
- Type quickly: `930`, `1h30` or `7.1.` all work, and the arrow keys change a value.
- If the three don't match, the app says so and one click fixes it.

## 8. Working hours and outside hours

Under **⚙ → Working hours** you set each day of the week separately. **Copy Monday to all working days** saves typing. A change applies from today; earlier days keep their figures.

**Outside hours** counts all work outside these times: early mornings, evenings, nights and days off.

## 9. Tasks with parts

- Deleting a task with parts asks first: delete everything, or keep some parts as separate tasks or as one group. Logged time is never deleted.
- **Mark done** for several tasks has one Undo, which also brings back their calendar blocks.
- The Tasks tab uses the whole window: a wider task column, a fixed table header and a details panel.

## 10. Add with AI

The AI field now also understands time tracking, in English and German:

- "worked 9–11 on essay" or "gestern 1,5 h Tutorium"
- "start timer for reading since 14:05", "pause", "weiter", "stop"

You get a card to check before anything is logged. Only times you mentioned are filled in. If saving fails, your input stays and **Try again** repeats only what is missing.

## 11. Reliability

- Failed saves are reported, and your text stays in the form.
- The planner no longer suggests times that are already taken, and an unclear answer from Google no longer removes a block.
- Changes made on another device are not overwritten after a failed save.
- The clock change, the day change after midnight and monthly repeats are handled correctly.
- After an update, a short tour shows what changed. **⚙ → What's new** opens it again.

## 12. Goals and the week: overview

The Life tab of version 3.0 is gone. Its parts are places of their own now, with all goals, entries and addresses kept: **Morrow Goals** for the goals, **Your next week** for planning, **Insights** on Today for what needs a decision, and **Meal planning** in Morrow Table. Together they connect what you want from a year with what you do each week. It uses what the app already knows: logged time, finished tasks, and sessions from your calendar.

A normal week looks like this: on Thursday or later, open **Your next week** and accept or change the proposals. During the week, answer "Done?" under Training or in the goals on Today. On Sunday, spend two minutes on the review.

## 13. Goals

| Kind | Example | What counts |
|---|---|---|
| Routine | Gym 3 times a week | sessions, days, hours or meals per week |
| Total | 24 books by 31.12. | everything added since the start |
| Balance | €4,000 saved | the latest balance you typed |
| Limit | at most €150 a month | the sum of the month |
| Steps | Hand in the paper | ticked steps with dates |

- Routines have three levels: **minimum**, **standard** and **stretch**. A hard week can run on the minimum without giving up the goal.
- A goal can count by itself from **logged time** (a category or course), **finished tasks** or **meals**. Everything else is counted with **+1** or a check-in for any day.
- When you change a target, past weeks keep the target they had.
- A forecast appears after 14 days and three entries. Before that, the app says "No entries yet" instead of 0%.
- The page of a goal shows its course, all entries and an "if this, then that" plan. Amounts of money can be hidden.

## 14. Questionnaire

**Morrow Goals → Overview → Start the questions** asks one thing per screen, mostly by click, and takes about three minutes. The number keys choose an answer, and every question can be skipped. At the end you see whether the goals fit into a week next to sleep, daily life and appointments, and a table in which every goal can be adjusted. Nothing is saved until you press **Start**. An unfinished questionnaire is kept on the device.

## 15. Overview of Morrow Goals

- **To decide:** what needs you most, on one line with its button.
- **Goals:** progress, where you should be today, and the state in words. A weekly routine is judged by this week, on every page in the same way.
- **This week:** planned and done sessions by day, and the next steps of your projects.
- **Time this week** and **Consistency**, a calendar of the days with an entry.

## 16. Your next week and week modes

**Your next week** is the second entry of the sidebar. The left side holds the questions or your list, the right side the week as **Days**, **Hours** or **List** (what would be added). In Days and Hours a block is dragged to another day or time, or moved with the arrow keys; it stays there when the week is planned again. A started plan is kept: come back later and go on where you were.

There are three ways, all on the same draft. Change between them whenever you like.

| Way | What happens |
|---|---|
| **Plan for me** | The whole week is planned at once. You are only asked about days away, and see what could not be decided or placed. *See other plans* shows up to three, *Change answers* leads to a single question. |
| **Plan with me** | Five to eight questions, each with a proposal that is already drawn into the week. |
| **I'll plan myself** | Drag an item into the week, or click it and then a time, or click a time and then an item. Free times are marked green, the best ones are named. *Find times for the rest* fills in what is left. |

- **Special days.** An entry over several days is asked about once: *I am away*, *home, but busy for part of the time*, *completely free*, *plan as usual* or *decide later*. Then each activity gets *Plan*, *Optional* (only if you like, without an appointment), *Ask* or *Skip*. This counts for this time only. Without an answer nothing is planned there. The entry itself is never changed.
- **Tasks.** This week, next week or not now, with the length beside it. A long task gets several sessions before its deadline; when they are written, they become parts of the task.
- **How busy.** Relaxed, balanced and busy use 40, 65 and 80 % of the free time, or choose your own share. Single days can be rest, light, normal or intensive. Deadlines and the minimum of a goal may go beyond the limit, and the page says so.
- **Goals.** How often and at which part of the day. On fewer days the number shrinks instead of being squeezed together. Yearly targets stay.
- **Sentences.** Type a wish at the bottom, for example "Keep Friday free", "Gym on Tuesday at 18", "Make it less intensive" or "No tutoring after Wednesday". Common sentences are understood directly; for others the app asks Claude and checks the answer before anything changes. Everything also works without AI.
- **Your own blocks stay.** What you placed or moved has a lock and is left alone when the week is planned again.
- **Check the plan** lists everything by day. Leave out single blocks, days or groups. Overlaps are named and have to be moved or kept with *Keep both*.
- **Add to Google Calendar** is the only step that writes. The calendar is read again right before it, one Undo removes the new blocks, and if some fail, only those are tried again.
- **Something came up?** *Replan* on Today and on the calendar takes blocks out of the rest of today, tomorrow or the week and finds new times for them. Only blocks of the app move, never your appointments.
- **Preferences** hold the start of the day (8:00 at first, nothing is planned before), what is planned for you, the usual limit, saved answers for trips and your usual times.
- **Week modes** (exams, holidays, recovery) change the weekly targets of some days. Yearly targets stay.

## 17. What if

Choose a goal, move the amount, target or end date, and the chart shows where you end up. The column **Weekly capacity** shows the hours left when routines run on another level. Nothing changes until you press **Apply**.

## 18. Meals

Open **Morrow Table → Meal planning**. Plan breakfast, lunch and dinner, cook once and use the portions for several meals.

- **Plan my meals:** choose the meals (click or draw over the week), then *Plan for me* fills them, *Plan with me* asks a few questions first, and *I'll plan myself* shows the recipes to drag into the week. All three work on the same draft, saved as you go.
- **Click a planned meal** to change the recipe, lock it, move or repeat it, set the number of people or remove it. Dragging works too, with Ctrl the meal is repeated.
- **Ready at home:** cooked portions that still keep are offered for a meal that would take long to cook.
- **Finish & review** goes through cooking and eating times, meal preparation, and what Morrow should do: save the plan, add the ingredients to the shopping list, put sessions, cooking, meals, shopping or reminders into the calendar. Until *Apply weekly plan* nothing outside the draft changes. *Take the plan back* undoes it.
- **Plan my meals** makes a plan for the week that fits your calendar. *Plan for me* makes all of it, *Plan with me* asks a few questions, *I'll plan myself* shows the recipes that fit when you click a meal. All three work on the same draft.
- The time under each day says when you are home: the last appointment plus your way home. Click it to see why, or to correct it.
- When several evenings are too short, a **cooking session** before them is suggested. Drag it or press *Change the time*; *Don't cook ahead* turns it off for this week.
- **Click a planned meal** to lock it, move it, choose another recipe or remove it. Dragging works too.
- **Check the plan** shows what will be saved: the meals, the session in your calendar, the shopping list. Until *Save the plan* nothing outside the draft changes. *Take the plan back* removes all of it again.
- **Prep** lists the session step by step and portions that were not eaten.
- **Preferences** hold your dinner time, ways, training, usual breakfast and what was learned from earlier plans.
- **Shopping list** adds up the ingredients by aisle. Stock you confirmed in the last 14 days is taken off, older stock is marked "please check".
- The words to avoid only filter recipe texts. They are **not an allergy check**, and the app makes no statements about nutrition or how long food is safe.

## 19. Insights and notifications

**Insights** opens from the top of Today, and the most important ones stand in the card they are about. It lists what needs you: sessions to confirm, goals at risk, free times, reviews. **Why?** explains each one, **Later** hides it for a while, and what you keep dismissing moves down. **Patterns** appear below, only with at least eight weeks of data and say what happens together, not why.

System notifications work in the **installed desktop app while it is open**. In the browser and when the app is closed, there are none; Insights keeps everything until you look. You choose how many a day (three at most by default), quiet hours and topics.

## 20. Reviews and your data

- **Week, month, quarter:** what happened, one or two questions, and which goals to keep, lower or raise from the next Monday.
- **The year:** one page with figures, hours and the outcome of every goal, to print or save as PDF.
- **Your data** (Settings > Data): export goals and entries as CSV or everything as JSON. **Delete all goal data** removes it from the app; sessions already in Google Calendar stay there.
- Other apps can hand over workouts and recipes: see [INTEGRATIONS.md](INTEGRATIONS.md).

## 21. Workspace: sidebar and Today

The **sidebar** leads to Today, Your next week and Guide, and to the products: Morrow Plan (all tabs as before, formerly KogsKalender), Morrow Table (formerly KogsNutrition), Morrow Train (sessions and training goals; there is no app for workouts yet), Morrow Ledger (savings goals and spending limits with what remains, the plan and the latest entries) and Morrow Utility (its one tool so far, the Markdown converter, formerly KogsKonverter, opens from there in the installed app on Windows). The arrow folds it. A product opens where you left it; a second click on it leads to its overview. **Connections** shows what is linked and how old it is, can save a daily backup to your Google Drive, and can switch the sidebar off on this computer; **⚙ > Sidebar** brings it back.

**Search** (`Ctrl+F`) finds pages, commands, tasks (finished ones too), goals, appointments, settings and ingredients. The words can be typed in any order, a typing mistake is forgiven, and each result says why it was found.

**Settings** has five groups: *Appearance* (theme, text size, spacing, sidebar), *Today* (its cards, amounts of money), *Planning* (working hours, notifications), *Data* (goal data, example day) and *About*.

**Today** (key `0`) shows the day, the week ahead and your products without scrolling. Left: what is on now, with planned and tracked time, then the rest of the day, the tasks without a time and ideas for a quiet moment. Middle: the next seven days, one line each with the hours of work (a click opens the calendar on that day), the goals of one calendar week, and what needs a decision. Right: the next meal, whether shopping and the pantry are in order, water, the workouts of this week, and the month's spending against its budget. What does not fit stands behind "+3". **Settings** hides cards. Amounts of money, and the line drawn from them, stay hidden until you press the eye.

**Example data** (Settings > Data) fills the whole app with a made-up day, to try things out. It is off at first. Nothing real is read or changed, and *Exit* at the top of Today or in the sidebar ends it.

## 22. Guide

Ask in your own words (key `a`, or the field on Today). Guide reads only the areas that are switched on under **What Guide may read**, and says below each answer what it used. The calendar is read from Google for every answer.

It cannot change anything. When you ask it to plan something, **proposals** appear on the right: events, tasks, times for tasks, sessions of a goal or shopping lines. Untick or change what does not fit, then press **Add**. The calendar is checked again first, and a proposal that no longer fits stops with the reason. **Take back** removes what was added, unless you have changed it since.

The conversation is kept in your own database (the last 40 messages). **New conversation** deletes it. Guide needs the page to be open in Claude and uses your Claude allowance.

## 23. Morrow Table page

The whole of Morrow Table runs inside this page, with the tabs **Overview** (what is planned and was eaten today, what to use soon), **Meal planning** ([section 18](#18-meals)), **Recipes**, **Pantry** and **Shopping**. **Scan a product** and **Add a receipt** stand at the top.

Beside the name it says where the data is kept. **Kept on this device only** means that the phone does not know it yet. Connect both under **More > Sync** with the address and key of your own Google Sheet; from then on each sends its changes and looks for new ones about every minute while it is open. A backup file (**More > Backup**) works without a sheet.

Today, Guide and Meal planning use the recipes, the stock and the shopping list of Morrow Table. Of the diary they only get the number of logged days, never what was eaten.

**On the phone** Morrow Table has its own pages for Today, Pantry, Scan, Cook and Shopping. With live sync, a change appears on the other devices by itself, also of the meal plan and of water; photos are kept in your own Google Drive. Both are off until you set them up once (`sync/SETUP.md` in the repository KogsScanner).

## 24. Morrow on the phone

Open the same page on a phone (up to 700 px wide). It shows the same data; nothing has to be moved or set up.

- **Bar at the bottom:** Today, Calendar (three days at a time), Tasks, Goals. A second tap on the open place goes to its top.
- **More:** Guide, Your next week, Time, Meals, Morrow Table, Morrow Ledger, Morrow Train, Connections and Settings. The number shows what waits for a decision.
- **Goals and reviews:** first the list, then one of them. "All goals" leads back.
- **Direct addresses:** `#today`, `#next-week`, `#guide`, `#insights`, `#calendar`, `#tasks`, `#time`, `#goals`, `#table`, `#table/meals`, `#train` and `#ledger` open a page. Addresses from before 3.5, such as `#life`, still work.
- **Not on the phone:** Morrow Utility runs only on Windows; the feature tour is made for the computer.
