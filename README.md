# Morrow Plan – task and calendar planner

**New here? Follow the step-by-step [setup guide (SETUP.md)](SETUP.md).**

Morrow Plan is the planner of the Morrow workspace (until version 3.1 it was called KogsKalender, and this repository keeps that name).

A planning app for tasks with deadlines, estimates, parts and time blocks, next to your Google Calendar week. It also tracks the time you work and compares it with your plan.

**Current version: 3.5.0-beta.14** (branch `experimental`; the stable version on `main` is 2.0.0). [All new features explained](FEATURES.md) · [Changelog](CHANGELOG.md) · [Update an existing copy](SETUP.md#updating-an-existing-copy)

It is built for Claude: it runs as a **Claude artifact** on claude.ai and uses three things that only exist there:

- the artifact's own **database** (your tasks, templates and settings; private to you),
- **Claude** for "Add with AI" (type or dictate a task in plain words),
- the **Google Calendar connector** (reads your events, creates and moves task blocks).

Opening `index.html` directly in a browser shows the interface only; nothing is saved and nothing connects.

## What it does

- **Plan:** tasks with deadlines, estimates and parts; finds free times and puts blocks into your Google Calendar.
- **Track:** a timer on every tab, or add time afterwards.
- **Compare:** the Time tab shows each day's plan next to what you worked.
- **Report:** hours by week, month, quarter and year, as CSV or printed timesheet.
- **Live:** goals for the year, a planner for the next week, meals, insights and reviews.
- **Add with AI:** type or dictate tasks, events and worked time in plain words.

## What you need

- A claude.ai account (a paid plan is recommended for the AI features).
- The Google Calendar connector switched on: claude.ai → Settings → Connectors → Google Calendar.

## Setup (about 10 minutes)

Short version (details in [SETUP.md](SETUP.md)):

1. Start a new chat on claude.ai.
2. Attach `index.html` and `icon-512.png`.
3. Paste the prompt from `SETUP-PROMPT.md` and send it.
4. Open the link Claude gives you. Allow the Google Calendar and AI access the page asks for.

## Categories and calendars

The app has three categories, each tied to a Google calendar **by name**:

| Category | Google calendar it uses |
|---|---|
| Uni | a calendar named "Uni" |
| Tutoring | a calendar named "Tutoring" |
| Privat | a calendar named "Privat", otherwise your main calendar |

Easiest: create calendars with these names in Google Calendar. If you want other names or categories, ask Claude in the setup chat to rename them throughout `index.html` (the prompt already offers this).

## Good to know

- Time zone is Europe/Vienna, working hours default to Monday–Friday 08–20 and weekend planning to 10–18 (change under ⚙ → Working hours).
- The interface is English; "Add with AI" understands German and English.
- Your data lives only in your own artifact. This file contains no tasks, events or calendar IDs.

## How the source is organised

To use the app you only need `index.html` (and `icon-512.png`); you can skip this section.

`index.html` is built from the files in `src/`, so do not edit it by hand: change `src/`, then run `node build.js` and commit both. No packages are needed for the build. If you only renamed your own copy by editing `index.html`, that is fine; the rule is for changes to this repository.

| Path | Holds |
|---|---|
| `src/index.template.html` | page structure and dialogs, with a mark where the styles and the script go |
| `src/styles/*.css` | styles |
| `src/js/core-time.js` | pure time calculations, without page or database access |
| `src/js/form-checks.js` | checks of what the forms hold, without page access |
| `src/js/store.js`, `google*.js` | saving, undo and settings; Google Calendar |
| `src/js/tasks-*.js`, `calendar*.js`, `planner*.js` | task lists and form; week and month view; slot finder and parts |
| `src/js/timer*.js`, `time-*.js`, `archive*.js` | timer and log; Time tab and time fields; reports, CSV and files on the computer |
| `src/js/ai*.js` | "Add with AI" |
| `src/js/life-core.js`, `life-week-core.js`, `life-meal-core.js` | calculations of goals, week and meals, without page or database access |
| `src/js/life-*.js` | goals, next week, meals and insights: storage (`life-store.js`), frame (`life-tab.js`) and one group of files per view |
| `src/js/ws-*.js` | sidebar, Today, the page of Morrow Table and Guide; how to add a page, card or product is at the top of `ws-core.js` |
| `src/js/releases.js`, `tour.js` | "What's new": the texts of each release (add one entry per release) and the tour that shows them |
| `src/js/brand.js`, `src/styles/brand.css` | names, colours and logos of the Morrow products, in one place |
| `src/js/private.js` | private settings, all empty here |

How pages use the window, and what to check: [LAYOUT.md](LAYOUT.md).

The files are joined in the order listed in `build.js`, as if they were one script: a new file has to be added to that list.

- `node build.js --check` fails when `index.html` does not match `src/`. GitHub runs it, the tests and a syntax check on every push and pull request.
- `npm test` runs all tests (needs Node 22 and Playwright with Chromium).
- A private copy keeps its own `private.js` outside this repository and builds with `node build.js --private <file.js> --out <file.html>`. The folder `private/` and files named `*.private.js` are ignored by git.
