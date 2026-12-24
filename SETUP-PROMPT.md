# Setup prompt

Copy everything below the line into a new claude.ai chat, together with the attached `index.html` and `icon-512.png`.
Change `ToDo` in the first line if you want your app to be called something else. See [SETUP.md](SETUP.md) for the full walkthrough.

---

My app name: ToDo

Please set up the attached planner app as my own private Claude artifact.

1. App name: use the name from the first line of this message (if it is empty, use "ToDo"). In `index.html`, set `const APP_NAME="..."` and the `<title>` element to that name. Change nothing else in the code unless I ask in step 5.
2. Publish `index.html` as a new artifact titled with that app name, with `icon-512.png` as a second file served at `icon-512.png`.
3. Declare these capabilities for the artifact:
   - **db**: a database, read and write for the owner only (admin). The app uses one collection, `todos`.
   - **mcp**: the Google Calendar connector with the tools `list_calendars`, `list_events`, `get_event`, `create_event`, `update_event`, `delete_event`.
   - **sample**: so the page can ask Claude (used by "Add with AI").
   - **downloads**: so the CSV button in the Time tab's Archive can save a file.
   - **desktop**: optional. It lets the installed desktop app set its own icon and keep the hours archive as CSV folders on my computer. It can also show notifications while it is open, if I allow them. Only the folders need full file access (`full-access`, already named in the `claude-artifacts-manifest` line near the top of `index.html`).
4. Check that my Google Calendar connector is connected. If it isn't, tell me how to connect it.
5. The app's categories are "Uni", "Tutoring" and "Privat", matched to Google calendars with those exact names ("Privat" falls back to my main calendar). List my Google calendars and ask me whether I want to:
   a) keep these names (I'll create matching calendars), or
   b) rename the categories to my own calendars. If I choose b, rename them consistently everywhere in `index.html` (the `CATS` list, the CSS colour classes, the texts and the AI prompt in `aiRules`), keep exactly three categories, and republish.
6. Finally give me the link to the artifact and tell me to open it and allow the access it asks for.
