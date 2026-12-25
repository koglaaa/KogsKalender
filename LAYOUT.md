# Layout guidelines

For every page of Morrow, old and new.

## Principles

1. **Home communicates the situation. The applications provide the details.** Today answers: what is happening, what needs attention, where do I deal with it? It shows summaries, counts and one next step, never long lists, ingredients or repeated notes. Each summary leads to the place that has the details.
2. **It should feel like a desktop program.** Scrolling is for long content, not for spacing that was too generous.
3. **Say a thing once.** What is true for all rows ("all start on 1.1.") belongs in the head of the list.
4. **Ordinary clicks move nothing.** Ticking, logging, switching a week or a filter keeps sizes, scroll positions and controls where they are. A result shows at once, in place; no message repeats what the page already shows.

## Three kinds of views

| Kind | Examples | Rule |
|---|---|---|
| Overview | Today, Goals, the week of meals, Your next week, Train, Ledger, settings | Fits one desktop window (from 1366 × 768) |
| Collection | tasks, recipes, pantry, transactions, history, search results | Only the list scrolls. Head, filters and actions stay |
| Reading | a recipe, a goal, a note | Its own pane scrolls, independent of the list next to it |

## When something does not fit

In this order, and stop as soon as it fits:

1. take out empty space nobody planned
2. fixed and lowest heights
3. inner distance of panels
4. gaps between panels
5. height of rows
6. large controls and heads
7. join information that is said twice
8. use the width
9. put secondary details one click away
10. let one part scroll, below its fixed head

Never: hide overflow blindly, scale the page, text below 12 px, targets below 28 px, or remove a control. When the window is very small or enlarged, a scrollbar is better than something that cannot be reached. Below 1001 px width the page scrolls as one.

## Density

- Tokens in `src/styles/density.css`: `--d-row`, `--d-btn`, `--d-pad`, `--d-gap`. The setting (compact, standard, comfortable) belongs to the user; a window up to 900 px high gets closer panels at compact and standard.
- Rows of a list that should fit: `--n` on the list says how many rows there are. They share the height of the panel between 36 px and the comfortable height, and the list scrolls only when the lowest rows do not fit. This is CSS alone (container units): no measuring, and no click changes the level.
- Heights that end at the window: `data-fit` and `fitBottom()` in `time-tab.js`. They end above the timer bar while it is there.

## Development phases

| Phase | Question | Mode |
|---|---|---|
| 1 Overall composition | Is this the right page? Structure, navigation, hierarchy, identity, with realistic made-up data | Experimental |
| 2 Components | Is each part right? One at a time: content, density, wording, empty and full states. The approved composition stays | Experimental |
| 3 Integration | Does it work with real data and the other products? | Standard |
| 4 Production | Can it ship? | Publishing |

Approved parts are not redesigned again without a request. Now: **Today is in phase 2.** Its columns are 38 / 31 / 31 (the middle and the right one are always equal), and "Next 7 days" and Table end on one line.

## Check before finishing

At 1366 × 768, 1536 × 864 and 1920 × 1080: `node tests/ui/density.test.js`, then look at the page. `node tests/preview/make.js` builds a copy with a full made-up day; the app itself has no sample data.
