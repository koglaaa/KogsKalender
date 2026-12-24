# Setup guide

This guide takes you from zero to your own working copy of the planner in about 10 minutes. You don't need to install anything or write code.

The repository is called **KogsKalender**, but your copy can have any name. It is called **ToDo** unless you choose another name in step 4.

---

## Before you start

You need:

- **A claude.ai account.** A paid plan is recommended, because "Add with AI" uses Claude.
- **A Google account with Google Calendar.**

## Step 1: Connect Google Calendar to Claude

1. Open [claude.ai](https://claude.ai) and go to **Settings → Connectors**.
2. Find **Google Calendar** and click **Connect**.
3. Sign in with your Google account and allow access.

Your calendar is now available to Claude. The app uses it to show your week and to put task blocks into it.

## Step 2: Prepare your calendars (optional, can also be done later)

The app sorts tasks into three categories. Each one uses the Google calendar with the same name:

| Category | Google calendar it uses |
|---|---|
| Uni | a calendar named "Uni" |
| Tutoring | a calendar named "Tutoring" |
| Privat | a calendar named "Privat", otherwise your main calendar |

You can either create calendars with these names in Google Calendar (**Other calendars → + → Create new calendar**), or rename the categories to calendars you already have. Claude asks you about this during setup (step 5), so you don't have to decide now.

## Step 3: Download the files

On the GitHub page of this repository:

1. Click the green **Code** button, then **Download ZIP**.
2. Unzip it. You only need two files from it: **`index.html`** and **`icon-512.png`**. (The other files are the source code and the tests; see "How the source is organised" in the README.)

## Step 4: Choose your app name

Open [`SETUP-PROMPT.md`](SETUP-PROMPT.md). Its first line under the divider reads:

```
My app name: ToDo
```

Leave it as **ToDo**, or replace it with any name you like, for example `Planner` or `Semester`. That name appears in the browser tab, in the app's header and as the artifact's title.

## Step 5: Let Claude set it up

1. Start a **new chat** on claude.ai.
2. Attach **`index.html`** and **`icon-512.png`** (paperclip icon).
3. Copy everything below the divider line from `SETUP-PROMPT.md`, including your app name, paste it into the chat and send it.
4. Claude publishes the app and lists your Google calendars. It asks whether you want to keep the category names (Uni, Tutoring, Privat) or rename them to your own calendars. Answer, and Claude finishes the setup.

## Step 6: Open the app

1. Open the link Claude gives you.
2. The page asks for access to your **database**, **Google Calendar** and **Claude**. Allow all three. The first CSV export also asks to save a download.
3. Done. Add your first task with **New task**, or try **Add with AI** and type something like "Essay due next Friday, about 6 hours".

Tip: from the artifact page you can install the app on your computer, so it opens like a normal app.

## Optional: hours archive as folders on your computer

The installed desktop app can also write the hours archive as CSV files into folders per year, quarter and month. This is the only feature that needs **full file access** (the app asks for it under Time → Archive, button **Create archive folders**). Nothing else depends on it, so you can simply not allow it.

- The files go to `Documents/KogsKalender/Hours archive`. **Change folder** in the Archive view picks another one; files written before stay where they are.
- The app only creates and updates its own CSV files. It never deletes or moves files.
- If you don't want the app to ask at all, ask Claude in the setup chat to remove the line with `claude-artifacts-manifest` from `index.html`.

## Updating an existing copy

Your tasks, templates and settings are stored separately from the page, so they stay when the page is replaced in the **same** artifact.

1. Download the current `index.html` and `icon-512.png` (step 3).
2. Open the chat in which you set up the app, or start a new one and add the link to your artifact.
3. Attach both files and send:

```
Please update my existing planner artifact with the attached index.html. Publish it as a new version of the same artifact, not as a new one, so that its database stays.
- First read the current version. Keep my app name (APP_NAME and <title>) and my category names, if I renamed them, everywhere in the new file. Change nothing else.
- Keep the capabilities db, mcp (Google Calendar), sample and desktop as they are. Only if I use KogsNutrition with a Google Sheet: add the connector Google Sheets with the tool `get_values` to mcp. Also add downloads (for the CSV export). If desktop is declared, the page may also ask for notifications.
```

4. Reload the app and allow the new access if it asks. A short tour shows what changed.

---

## Troubleshooting

| Problem | What to do |
|---|---|
| "Access to your Google Calendar has not been allowed yet" | Open the app again and allow the access, or check claude.ai → Settings → Connectors. |
| Tasks don't show in the right calendar | The calendar names must match the categories exactly. Ask Claude in the setup chat to rename the categories. |
| "Export is not available in this view" | The artifact needs the **downloads** capability. Ask Claude in the setup chat to declare it. |
| "Add with AI" does nothing | It needs Claude access on the page, and a paid plan works best. |
| I want to change the app name later | In the setup chat, ask Claude: "Rename my app to … (change `APP_NAME` and `<title>` in index.html) and republish." |
| Opening `index.html` directly shows an empty app | That's expected. It only works as a Claude artifact. |

## Good to know

- Time zone is Europe/Vienna. Working hours default to Monday–Friday 08–20 and weekend planning to 10–18 (change them under ⚙ → Working hours).
- The interface is English. "Add with AI" understands German and English.
- Your tasks live only in your own artifact. Nobody else, including the author of this repository, can see them.
