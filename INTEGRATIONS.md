# Connecting other apps to Morrow Goals

All data of goals, weeks and meals sits in the app's own database, collection `todos`, in documents whose id starts with `_`. An app or script that may write there (for example Claude, on your request, or a companion page that shares the database) can hand over data in the formats below. Nothing connects by itself: there is no server, and no training app is connected yet (Morrow Train is a name without an app so far; its sessions would come through the inbox below).

General rules

- Never use a field called `title` in these documents: older versions would show them as tasks.
- Days are `"yyyy-mm-dd"`, times are ISO strings with an offset or milliseconds, durations are minutes.
- Change only the documents named here. Goals and check-ins have their own rules and are written by the app.

## Workouts and other sessions: the inbox

Write one document per session, id `_lx_<source>_<id>`:

```json
{
  "source": "gymapp",
  "id": "w-1042",
  "type": "session",
  "area": "fitness",
  "start": "2027-01-12T17:30:00+01:00",
  "end": "2027-01-12T18:35:00+01:00",
  "name": "Upper body",
  "rev": 1
}
```

| Field | Meaning |
|---|---|
| `source`, `id` | Required. Together they identify the session; sending it again never counts twice. |
| `type` | `"session"`. Other types are ignored for now. |
| `start` | Required. |
| `end` or `minutes` | One of them, for the duration. |
| `goal` | Id of a goal, if known. |
| `area` | Used without `goal`: `fitness`, `reading`, `food`, `study`, `career`, `finance`, `travel` or `private`. Works when exactly one active routine of that area exists on that day; otherwise Insights asks which goal is meant. |
| `value` | How much it counts. Without it 1 session, or the hours if the goal counts hours. |
| `name` | Shown as the note. |
| `rev` | Raise it with every change, so the app reads the session again. |
| `deleted` | `true` with a higher `rev` takes the session back. |

The app reads the inbox while it is open and marks what it has read in the field `seen`. If the same session was already confirmed or typed by hand, the two are joined instead of counted twice.

## Meals

Four kinds of documents. The functions that read them are described at the top of `src/js/life-meal-core.js` and `src/js/life-meals.js`.

**Recipe**, `_mr_<id>`

```json
{
  "name": "Lentil soup", "serves": 4, "active": 15, "total": 40, "keeps": 3,
  "tags": ["vegetarian", "batch"],
  "ing": [{ "n": "red lentils", "q": 250, "u": "g", "aisle": "dry goods" }, { "n": "salt", "q": null, "u": "", "aisle": "dry goods" }],
  "steps": "Fry the vegetables, add lentils and stock, simmer.",
  "fav": false, "note": ""
}
```

- `active`, `total` in minutes and `keeps` in days are numbers or `null`. `steps` is one text.
- `q: null` means "some". Units are `g`, `ml`, `pcs` (or empty); kg, l, dag, tbsp and similar are understood, unknown words are kept as they are.
- `aisle` is one of `produce`, `dairy`, `meat & fish`, `bakery`, `dry goods`, `frozen`, `drinks`, `household`, `other`.
- The tag `breakfast` keeps a recipe out of suggestions for lunch and dinner.
- Further fields are allowed, but editing the recipe in this app drops them.

**Week**, `_mw_<yyyy>-W<ww>` (ISO week)

```json
{
  "slots": { "2027-01-11.dinner": { "kind": "cook", "batch": "b1", "ok": true, "bal": true }, "2027-01-12.lunch": { "kind": "left", "batch": "b1" } },
  "batches": { "b1": { "recipe": "<recipe id>", "name": "Lentil soup", "portions": 4, "d": "2027-01-11", "done": true, "eventId": "<Google event>" } },
  "extra": [{ "n": "dish soap", "q": null, "u": "" }],
  "have": { "salt": true },
  "bought": { "red lentil": [{ "q": 250, "u": "g" }] }
}
```

- A slot is `day.breakfast`, `day.lunch` or `day.dinner`. `kind` is `cook`, `left`, `quick`, `out`, `takeaway` or `none`; `ok` means eaten, `bal` balanced.
- `eventId` is the cooking block in Google Calendar, written by the week planner.
- The keys of `have` and `bought` come from `lmKey(name)`, for example "Tomatoes" becomes `tomato`.

- Optional: `sessions` `{id: {s, e, dishes: [batch ids], slots: [slot keys], eventId, calId}}` for dishes cooked together (`s` and `e` in ms). Their batches carry `ses`, the id of the session.

**Drafts and planning preferences**: `_mp_<yyyy>-W<ww>` is the draft of "Plan my meals" for a week, `_mp_prefs` holds its preferences and the log of saved plans. Other apps only read them.

**Pantry**, `_mp`

```json
{ "items": { "pasta": { "n": "pasta", "q": 500, "u": "g", "at": "2027-01-10", "exp": "2028-03-01" } } }
```

Stock confirmed within 14 days and not expired is taken off the shopping list. Older stock is shown as "please check". Cooking does not reduce the pantry.

**Preferences**: field `mealPrefs` `{avoid: [words], tags: [words], maxMin}` in the plan of the year, `_life_<yyyy>`.

| Function | Result |
|---|---|
| `lfWeekMeals(weekKey)` | dishes still to cook, the shopping trip and open meals of a week |
| `lfMealCooked(weekKey, batchId, on)` | marks a dish as cooked |
| `lmShopping(week, recipes, pantry, today)` | shopping list by aisle, with what is there, what is missing and what is uncertain |
| `lmPortions(weeks)`, `lmLeft(weeks, today, recipes)` | portions made, planned, eaten and left |
| `lmSuggest(recipes, options)` | recipes in order of fit, with reasons |
| `lmParseIng(line)`, `lmKey(name)`, `lmUnit(q, u)`, `lmAisle(name)` | reading ingredients |
| `lmCounts(weeks)` | what counts for meal goals |

## Morrow Table (technical name KogsNutrition)

**Live:** with live sync on (More > Sync inside Morrow Table), Table inside Morrow and on the phone share one Firebase database of the user. `ws-net.js` passes only requests to that database, its sign-in and the user's own Apps Script; `ws-table-plan.js` and `ws-water.js` carry meal plan and water both ways. Setup: `sync/SETUP.md` in KogsScanner.

**By file or sheet:** Morrow Table stores its data on the device. The page "Morrow Table" reads its backup file
(`{app:"KogsNutrition", v:1, at, state}`), shows it read-only and keeps a summary in `_wn`: open stock, open shopping
items and on how many of the last 7 days something was logged, never diary contents or nutrients. Recipes can be taken
over as `_mr_kn-<id>` documents. The functions are described at the top of `src/js/ws-food-core.js`.

The same file can come from a private Google Sheet, tab `nutrition`, column A: the first cell is `{rev, at, len, parts}`, the next
`parts` cells hold the file as text in pieces, each with `~` in front. `len` is the length of the text. The page stores a
copy whenever `rev` changes. The id of the sheet is kept in `_ws.foodSheet`. See `src/js/ws-food-sync.js`.
