# The features, explained

Sections 1 to 11 came with version 2.0. Sections 12 to 20 describe the **Life** tab of version 3.0 and sections 21 to 23 the workspace of versions 3.1 and 3.2. Both are betas on the `experimental` branch.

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
12. [Life: overview](#12-life-overview)
13. [Goals](#13-goals)
14. [Questionnaire](#14-questionnaire)
15. [Dashboard](#15-dashboard)
16. [Next week and life modes](#16-next-week-and-life-modes)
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
- The figures at the top show planned and worked time, the share of the plan you kept to ("On plan"), late starts, pauses, blocks without logged time, and outside hours.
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

## 12. Life: overview

The **Life** tab connects what you want from a year with what you do each week. It uses what the app already knows: logged time, finished tasks, and sessions from your calendar.

A normal week looks like this: on Thursday or later, open **Next week** and accept or change the proposals. During the week, answer "Did it happen?" under Insights. On Sunday, spend two minutes on the review.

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

**Life → Start the questions** asks one thing per screen, mostly by click, and takes about three minutes. The number keys choose an answer, and every question can be skipped. At the end you see whether the goals fit into a week next to sleep, daily life and appointments, and a table in which every goal can be adjusted. Nothing is saved until you press **Start**. An unfinished questionnaire is kept on the device.

## 15. Dashboard

- **To decide:** the most important insights, with buttons.
- **Goals:** progress, where you should be today, and the state in words.
- **This week:** planned and done sessions by day, and the next steps of your projects.
- **Time this week** and **Consistency**, a calendar of the days with an entry.

## 16. Next week and life modes

**Next week** shows the calendar of the coming week on the left and one question at a time on the right: what kind of week it is, which tasks, meals, routines and rest. Each question has a proposal in your free times.

For a **travel week** the first question is which days you are away. Only these days pause and stay without proposals; the other days run at the minimum of each routine. The evening before can be kept free for packing.

- Proposals are drafts with a dashed frame. Drag them, or change their length at the lower edge.
- Type special wishes, for example "Keep Friday free" or "Gym on Tuesday at 18". Common sentences are understood directly; for others the app asks Claude and shows the change before it applies.
- **Review** lists everything. Overlaps are shown in red and have to be solved or allowed.
- **Add to Google Calendar** is the only step that writes. The calendar is read again right before it, one Undo removes the new blocks, and if some fail, only those are tried again.
- **Life modes** (exams, holidays, recovery) change the weekly targets of some days. Yearly targets stay.

## 17. What if

Choose a goal, move the amount, target or end date, and the chart shows where you end up. The column **Weekly capacity** shows the hours left when routines run on another level. Nothing changes until you press **Apply**.

## 18. Meals

Switch meals on in the questionnaire. Then plan breakfast, lunch and dinner, cook once and use the portions for several meals.

- **Suggest a week** proposes up to three dishes that fit your time, preferences and what is at home.
- **Shopping list** adds up the ingredients by aisle. Stock you confirmed in the last 14 days is taken off, older stock is marked "please check".
- The words to avoid only filter recipe texts. They are **not an allergy check**, and the app makes no statements about nutrition or how long food is safe.

## 19. Insights and notifications

**Insights** lists what needs you: sessions to confirm, goals at risk, free times, reviews. **Why?** explains each one, **Later** hides it for a while, and what you keep dismissing moves down. **Patterns** appear only with at least eight weeks of data and say what happens together, not why.

System notifications work in the **installed desktop app while it is open**. In the browser and when the app is closed, there are none; Insights keeps everything until you look. You choose how many a day (three at most by default), quiet hours and topics.

## 20. Reviews and your data

- **Week, month, quarter:** what happened, one or two questions, and which goals to keep, lower or raise from the next Monday.
- **The year:** one page with figures, hours and the outcome of every goal, to print or save as PDF.
- **Your data:** export goals and entries as CSV or everything as JSON. **Delete all Life data** removes it from the app; sessions already in Google Calendar stay there.
- Other apps can hand over workouts and recipes: see [INTEGRATIONS.md](INTEGRATIONS.md).

## 21. Workspace: sidebar and Today

The **sidebar** leads to Today, Your next week, Guide and Insights, and to the products: Morrow Plan (all tabs as before, formerly KogsKalender), Morrow Table (formerly KogsNutrition), Morrow Train (sessions and training goals; there is no app for workouts yet), Morrow Ledger (savings goals and spending limits with what remains, the plan and the latest entries) and Morrow Utility (its one tool so far, the Markdown converter, formerly KogsKonverter, opens from there in the installed app on Windows). The arrow folds it. **Connections** shows what is linked and how old it is, can save a daily backup to your Google Drive, and can switch the sidebar off on this computer; **⚙ > Sidebar** brings it back.

**Settings** holds the text size, the appearance, the cards of Today, money and working hours.

**Today** (key `0`) starts with one line: what is next, what to do first and what needs a decision. Below it shows three days of appointments, tasks that are late or due soon, open decisions, the goals of the week, the next training, food and money goals. **Settings** hides or reorders the cards. Money goals (Morrow Ledger) show what remains and how far they are ahead or behind. Amounts of money are masked until you press **Show**, here and in Morrow Ledger.

## 22. Guide

Ask in your own words (key `a`, or the field on Today). Guide reads only the areas that are switched on under the field, and says below each answer what it used. The calendar is read from Google for every answer.

It cannot change anything. When you ask it to plan something, **proposals** appear on the right: events, tasks, times for tasks, sessions of a goal or shopping lines. Untick or change what does not fit, then press **Add**. The calendar is checked again first, and a proposal that no longer fits stops with the reason. **Take back** removes what was added, unless you have changed it since.

The conversation is kept in your own database (the last 40 messages). **New conversation** deletes it. Guide needs the page to be open in Claude and uses your Claude allowance.

## 23. Morrow Table page

Morrow Table keeps its data on the phone. Save a backup there (**More > Backup > Save**), bring the file to the computer and drop it on the page. You then see what to use soon, cooked portions, the shopping list by aisle and the pantry, with the date of the copy.

With a private Google Sheet the page **updates by itself**: Morrow Table saves its data there, and this page reads it about every minute while it is open. Enter the link of the sheet under **Update by itself**. The page only reads; stock and shopping are changed in Morrow Table. Without a sheet, the copy stays as it was until you read a new file.

Recipes in the backup can be taken over into [Meals](#18-meals); one Undo removes them again. Of the diary only the number of logged days is kept, never what was eaten.

## 24. Morrow on the phone

Open the same page on a phone (up to 700 px wide). It shows the same data; nothing has to be moved or set up.

- **Bar at the bottom:** Today, Calendar (three days at a time), Tasks, Goals. A second tap on the open place goes to its top.
- **More:** Guide, Your next week, Insights, Time, Meals, Morrow Table, Morrow Ledger, Morrow Train, Connections and Settings. The number shows what waits for a decision.
- **Goals and reviews:** first the list, then one of them. "All goals" leads back.
- **Direct addresses:** `#today`, `#calendar`, `#plan`, `#life`, `#time`, `#guide` and `#table` open a page.
- **Not on the phone:** Morrow Utility runs only on Windows; the feature tour is made for the computer.
