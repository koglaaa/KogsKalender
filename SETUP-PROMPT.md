# Setup prompt

Attach `index.html` and `icon-512.png` to a new claude.ai chat, then paste everything below the line.

---

Please set up the attached ToDo app as my own private Claude artifact.

1. Publish `index.html` as a new artifact titled "ToDo", with `icon-512.png` as a second file served at `icon-512.png`. Don't change the app's code unless I ask in step 4.
2. Declare these capabilities for the artifact:
   - **db**: a database, read and write for the owner only (admin). The app uses one collection, `todos`.
   - **mcp**: the Google Calendar connector with the tools `list_calendars`, `list_events`, `get_event`, `create_event`, `update_event`, `delete_event`.
   - **sample**: so the page can ask Claude (used by "Add with AI").
   - **desktop**: optional, lets the installed desktop app set its own icon.
3. Check that my Google Calendar connector is connected. If it isn't, tell me how to connect it.
4. The app's categories are "Uni", "Tutoring" and "Privat", matched to Google calendars with those exact names ("Privat" falls back to my main calendar). List my Google calendars and ask me whether I want to:
   a) keep these names (I'll create matching calendars), or
   b) rename the categories to my own calendars. If I choose b, rename them consistently everywhere in `index.html` (the `CATS` list, the CSS colour classes, the texts and the AI prompt in `aiRules`), keep exactly three categories, and republish.
5. Finally give me the link to the artifact and tell me to open it and allow the access it asks for.
