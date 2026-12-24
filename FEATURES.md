# What's new in version 2.0, explained

Version 1.0 planned your tasks. Version 2.0 also tracks what you really worked, compares it with the plan and moves the plan along when something changes. This page explains each new feature and how to use it. The short list is in the [changelog](CHANGELOG.md), and updating an existing copy is described in [SETUP.md](SETUP.md#updating-an-existing-copy).

The new features are made for the computer. The phone view keeps working as before, without the Time tab.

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
