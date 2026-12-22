# KogsKalender – task and calendar planner

**New here? Follow the step-by-step [setup guide (SETUP.md)](SETUP.md).**

A planning app for tasks with deadlines, estimates, parts and time blocks, next to your Google Calendar week.

It is built for Claude: it runs as a **Claude artifact** on claude.ai and uses three things that only exist there:

- the artifact's own **database** (your tasks, templates and settings; private to you),
- **Claude** for "Add with AI" (type or dictate a task in plain words),
- the **Google Calendar connector** (reads your events, creates and moves task blocks).

Opening `index.html` directly in a browser shows the interface only; nothing is saved and nothing connects.

## What you need

- A claude.ai account (a paid plan is recommended for the AI features).
- The Google Calendar connector switched on: claude.ai → Settings → Connectors → Google Calendar.

## Setup (about 10 minutes)

Short version (details in [SETUP.md](SETUP.md)):

1. Start a new chat on claude.ai.
2. Attach `index.html` and `icon-512.png`.
3. Paste the prompt from `SETUP-PROMPT.md`. Its first line sets your app's name ("ToDo" by default, change it to anything you like), then send it.
4. Open the link Claude gives you. Allow the Google Calendar and AI access the page asks for.

The repository is called KogsKalender; your own copy is called whatever you chose in step 3.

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
