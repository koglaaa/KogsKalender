/* ---- What the feature tour shows: content only. Newest first; add one entry per release, never change old ids. ----
   A step: tab (plan, aufgaben, time, life or none), targets (first visible selector gets highlighted), title, text,
   art (name in TOUR_ART, a still picture of something that is not on screen), artUnless (no picture when visible). */
const artRow = (day, bar, free) =>
  `<div class="trDay"><b>${day}</b><div class="plBar">${bar}</div><span class="plF">${free}</span></div>`;
const artBlock = (cls, left, width, text) => `<i class="${cls}" style="left:${left}%;width:${width}%">${text}</i>`;
const artField = (label, value, calc) =>
  `<span class="trField"><small>${label}</small><span class="trInput${calc ? " calc" : ""}">${value}</span></span>`;
const TOUR_ART = {
  planner: () =>
    '<div class="trLine"><span class="trMute">Next free</span><span class="trChip on">Tue 14:30</span>' +
    '<span class="trChip">Wed 08:00</span></div>' +
    artRow("Tue 22.12.", artBlock("plB", 8, 12, "") + artBlock("plSel", 48, 24, "14:30"), "14:30") +
    artRow("Wed 23.12.", artBlock("plB", 34, 34, "Lesson"), "08:00") +
    '<div class="trMore">Show 1 more month</div>',
  flex: () =>
    artRow("Thu 24.12.", artBlock("plB", 3, 34, "Seminar") + artBlock("plSel", 44, 28, "10:00"), "14:00") +
    artRow("", artBlock("plB fx mv", 60, 36, "Reading"), "") +
    '<div class="trLine trKeys"><span><i class="plKey plB"></i>fixed</span><span><i class="plKey plB fx"></i>flexible</span>' +
    '<span><i class="plKey plB fx mv"></i>moves</span><span><i class="plKey plSel"></i>new block</span></div>',
  time: () =>
    '<div class="trFields">' +
    artField("Start", "09:30") +
    artField("Duration", "1:30") +
    artField("End", "11:00", true) +
    "</div>" +
    '<div class="trLine"><span class="trChip">30 min</span><span class="trChip">45 min</span>' +
    '<span class="trChip on">1 h 30</span><span class="trChip">End at deadline</span></div>',
  timerButtons: () =>
    '<div class="trBar"><span class="trDot"></span><b>Grade practice quiz</b><strong>0:42:10</strong>' +
    '<span class="trBtn">❚❚ Pause</span><span class="trBtn">→ Continue later</span>' +
    '<span class="trBtn">✓ Finish</span></div>',
  restToast: () =>
    '<div class="trToast"><span>Logged 1:10 · rest 0:50 tomorrow 09:00</span><u>Change</u><u>Undo</u></div>',
  progress: () =>
    '<div class="trLine"><span class="trTask"><b>Read chapter three</b><span class="trPct">40%</span>' +
    "<span>· session 1/2</span></span></div>",
  hours: () =>
    '<div class="trMenu"><span class="on">Working hours …</span><span>Theme: Auto</span></div>' +
    '<div class="trHours"><b>Monday</b><span class="trInput">08:00</span><em>to</em><span class="trInput">20:00</span>' +
    '<b>Saturday</b><span class="trInput off">–</span><em>to</em><span class="trInput off">–</span></div>',
  deleteParts: () =>
    '<div class="trBox"><b>Delete “Prepare course”?</b><span><i class="trRadio"></i>Delete everything</span>' +
    '<span><i class="trRadio on"></i>Keep some parts</span><span class="trSub"><i class="trCheck"></i>Slides · done</span>' +
    '<div class="trEnd"><span class="trBtn">Cancel</span><span class="trBtn red">Delete</span></div></div>',
  bulk: () =>
    '<div class="trLine trBulk"><b>3 selected</b><span class="trBtn">Schedule</span>' +
    '<span class="trBtn on">Mark done</span></div>' +
    '<div class="trToast"><span>3 tasks done</span><u>Undo</u></div>',
  filter: () =>
    '<div class="trLine"><span class="trInput trWide">Course or part</span><span class="trBtn">Print</span>' +
    '<span class="trBtn on">CSV</span></div><div class="trSig">Signature: ______________ &nbsp; Date: ________</div>',
  lifeGoals: () =>
    '<div class="trBox"><span><b>Go to the gym</b> 2 of 3 this week</span><span><b>Finish 24 books</b> 8 of 24, 2 ahead</span>' +
    "<span><b>Save €4,000</b> €550, forecast €2,018</span></div>",
  lifeAsk: () =>
    '<div class="trBox"><b>How often do you want to go to the gym?</b><div class="trLine"><span class="trChip">2</span>' +
    '<span class="trChip on">3 a week</span><span class="trChip">4</span><span class="trChip">Custom</span></div></div>',
  lifeWeek: () =>
    artRow("Mon 4.1.", artBlock("plB", 8, 30, "Seminar") + artBlock("plSel", 66, 14, "Gym"), "17:00") +
    artRow("Tue 5.1.", artBlock("plB", 40, 26, "Lesson") + artBlock("plSel", 72, 16, "Reading"), "19:00") +
    '<div class="trLine"><span class="trBtn on">Add 2 to Google Calendar</span></div>',
  lifeMeals: () =>
    '<div class="trBox"><b>Lentil soup, 4 portions</b><span>Mon dinner · Tue lunch · 2 left</span>' +
    '<span class="trSub"><i class="trCheck"></i>250 g red lentils</span><span class="trSub"><i class="trCheck"></i>2 carrots</span></div>',
  lifeIf: () =>
    '<div class="trBox"><b>Save for a reserve</b><div class="trLine"><span>€ a month</span><span class="trChip">160</span>' +
    '<span class="trChip on">200</span></div><span>Projected €2,350 by 31.12.</span></div>',
  ledger: () =>
    '<div class="trBox"><span><b>Save €2,000</b> €1,200 of €2,000</span>' +
    "<span>€800 remaining, €200 ahead</span></div>",
  lifeInsight: () =>
    '<div class="trBox"><b>Did Run outside happen?</b><span>Planned Tue 18:00 to 18:45</span>' +
    '<div class="trEnd"><span class="trBtn">No</span><span class="trBtn on">Yes</span></div></div>',
};
const lfHeadBtn = (view) => (view === "week" ? wsNavBtn(view) : [`#life .lfTop [data-view="${view}"]`]);
const wsNavBtn = (to) => [`#wsNav [data-to="${to}"]`];
const RELEASES = [
  {
    id: "2027-01-l",
    title: "What's new: Morrow Table, redesigned",
    steps: [
      {
        tab: "food",
        targets: ["#wsNav"],
        title: "Five calmer pages",
        text: "Table now opens with your next meal. Recipes, Pantry and Shopping show the list and the details side by side.",
      },
      {
        tab: "meals",
        targets: ["#lmvGridP"],
        title: "A row for each day",
        text: "Click a meal to see it on the right. Drag a planned dish to another empty meal to move it.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="week"]', "#lmvGridP"],
        title: "The week at a glance",
        text: "What is planned, what is missing and what can be prepared ahead stand beside the week.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="recipes"]', "#lmvGridP"],
        title: "Recipes with pictures",
        text: "Open a recipe beside the week and add it to a meal. Add photos, in Table under Recipes, matches pictures by file name.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="prep"]', "#lmvGridP"],
        title: "Preparation",
        text: "Dishes to cook, free portions and leftovers from last week. Drag one onto a meal to use a portion.",
      },
    ],
    changes: {
      new: [
        "Overview leads with the next meal and its picture",
        "Pantry figures filter the list",
        "Shopping basket moves food to the pantry in one step",
        "Several recipe photos can be added at once",
      ],
      improved: [
        "The meal week has one row per day, so names have room",
        "Meals in the calendar count as to confirm, not as open",
        "The example day has 30 recipes, a full pantry and two planned weeks",
      ],
    },
  },
  {
    id: "2027-01-k",
    title: "What's new: One app, once more from the start",
    steps: [
      {
        tab: "today",
        targets: ["#wsNav"],
        title: "Your place is kept",
        text: "A product opens where you left it, with its list and filter. A second click leads to its overview.",
      },
      {
        tab: "plan",
        targets: ["#tvw", ".filters"],
        title: "A calmer calendar",
        text: "Month shows only the weeks it needs. A short appointment now lies on top of the long block it overlaps.",
      },
      {
        tab: "time",
        targets: ["#time"],
        title: "Three figures first",
        text: "Planned, worked and the difference lead the page. The whole day from 07 to 22 fits without scrolling.",
      },
      {
        tab: "life",
        targets: ["#life .wsTabs"],
        title: "Judged by this week",
        text: "A weekly routine says the same everywhere: on Today, in Goals and in Train.",
      },
      {
        tab: "week",
        targets: ["#nwCalP", "#wPlan"],
        title: "Seven days at one glance",
        text: "The whole week fits the window. Days you may be away are marked until you decide.",
      },
      {
        tab: "food",
        targets: ['.wsTabs [data-page="shopping"]', "#wtFrame"],
        title: "Shopping by department",
        text: "The list stands in columns by department. Units such as cups and cloves keep their amount.",
      },
      {
        tab: "today",
        targets: ['#wsNav [data-lf="wsSettings"]', "#wsNav"],
        title: "Settings in five groups",
        text: "Data holds your goal data and the example day, which is now off until you switch it on.",
      },
    ],
    changes: {
      improved: [
        "Your next week fits seven days in the window",
        "Ledger opens with the month and its chart",
        "What if shows all goals at once",
        "Shopping keeps its departments in view",
        "Pages that only said “Coming soon” are gone",
      ],
      fixed: [
        "Month keeps the day you chose",
        "Units such as cups and cloves keep their amount",
        "A receipt is read to the end when you leave the page",
        "A double click no longer logs a meal twice",
      ],
    },
  },
  {
    id: "2027-01-j",
    title: "What's new: Overview everywhere",
    steps: [
      {
        tab: "food",
        targets: ['.wsTabs [data-page="today"]', "#wtFrame"],
        title: "What is next",
        text: "Morrow Table opens with your next meal. Planned meals stand in their place for the day. “Log as eaten” marks them in your plan too.",
      },
      {
        tab: "meals",
        targets: ["#lmvGridP"],
        title: "A shopping list that fits the plan",
        text: "When you save a plan, the list gets exactly what is missing at home. Saving again adds nothing twice, and your own items stay.",
      },
      {
        tab: "food",
        targets: ['.wsTabs [data-page="cook"]', "#wtFrame"],
        title: "Good for breakfast",
        text: "Each recipe can say which meals it is good for. Meal planning then offers it there.",
      },
      {
        tab: "food",
        targets: ['.wsTabs [data-page="shopping"]', "#wtFrame"],
        title: "Your draft in Shopping",
        text: "Shopping shows what an unsaved meal plan needs, apart from your list.",
      },
      {
        tab: "plan",
        targets: ['#tabs [data-tab="plan"]'],
        title: "Overview in Plan",
        text: "The calendar page of Plan is now called Overview. Nothing else about it has changed.",
      },
      {
        tab: "time",
        targets: [".tlSide", "#time"],
        title: "Time by category",
        text: "This week shows your courses under their category, so the numbers add up.",
      },
    ],
    changes: {
      new: [
        "Morrow Table opens with your next meal",
        "Log a planned meal with one click",
        "The shopping list follows your meal plan and adds nothing twice",
        "What an unsaved plan needs stands under Shopping",
        "Recipes say for which meals they are good",
        "Overview first in every product",
      ],
      fixed: [
        "Only warming up never means fresh cooking",
        "Search opens the right recipe",
        "Plan sessions opens the week it stands beside",
        "The list of goals has no circles over the text",
      ],
    },
  },
  {
    id: "2027-01-h",
    title: "What's new: Plan my meals",
    steps: [
      {
        tab: "meals",
        targets: ['[data-lf="mgOpen"]', "#lmvGridP"],
        title: "Plan my meals",
        text: "Your calendar says when you are home. Dinners are chosen to fit: fresh on free evenings, cooked ahead when several evenings are short.",
      },
      {
        tab: "meals",
        targets: ["#lmvGridP"],
        title: "When you are home",
        text: "Under each day stands when you are home. Click it to see why, or to correct it. Days without a plan stay flexible.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="guide"]'],
        title: "Three ways, one draft",
        text: "Plan for me, Plan with me, or I'll plan myself. You can switch at any time. Nothing is saved before you check it.",
      },
      {
        tab: "meals",
        targets: ["#lmvGridP"],
        title: "Move anything",
        text: "Drag a dinner to another day, or a cooking session to another time. Click a meal to lock it, or to have another one suggested.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="recipes"]', "#lmvGridP"],
        title: "Recipes that fit",
        text: "Pick an empty meal while you plan: the recipes that fit your time that evening come first, the others say why they don't.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="mgTab"][data-tab="prep"]', "#lmvGridP"],
        title: "Cooking ahead, step by step",
        text: "Prep shows what to cook when, and what is still missing. A portion you did not eat can move to another evening or into the freezer.",
      },
      {
        tab: "meals",
        targets: ['[data-lf="lmvPrefs"]', "#lmvGridP"],
        title: "Made for you",
        text: "Dinner time, way home, training and your usual breakfast. What was learned from your plans stands there too, and can be switched off or forgotten.",
      },
    ],
    changes: {
      new: [
        "Meal plans that follow your calendar, with way home, shopping and training",
        "Cooking sessions for several days, in your calendar after your yes",
        "Up to three plans to compare",
        "The usual breakfast, always at home",
        "Closed shops on Sundays and holidays, and your usual shopping day",
        "Portions that were not eaten can be used later",
        "Protein per portion, where all values are known",
        "A reminder on Thursday before a busy week, if you want it",
      ],
      fixed: ["On the phone the recipes of Meal planning are visible again"],
    },
  },
  {
    id: "2027-01-g",
    title: "What's new: Your next week",
    steps: [
      {
        tab: "week",
        targets: ["#nwAskP", "#wPlan"],
        title: "Three ways to plan",
        text: "Plan for me, Plan with me, or I'll plan myself. You can switch at any time without losing anything.",
      },
      {
        tab: "week",
        targets: ["#nwAskP", "#wPlan"],
        title: "Only what can't be known",
        text: "Your calendar, tasks and goals are read first. Each question comes with a suggestion that already shows in the week.",
      },
      {
        tab: "week",
        targets: [".nwPill", "#wPlan"],
        title: "Days that are different",
        text: "A trip is asked about once. You say for each activity what happens there. Until then nothing is planned on these days.",
      },
      {
        tab: "week",
        targets: ["#nwCalP .pnh", "#nwCalP", "#wPlan"],
        title: "Drag a block to another time",
        text: "Works in Days and in Hours, also for suggestions. A block you moved stays there when the week is planned again. List shows everything new.",
      },
      {
        tab: "week",
        targets: ["#nwSay", "#wPlan"],
        title: "Say it in a sentence",
        text: "For example “No tutoring after Wednesday” or “Make it less intensive”. You see what was understood, and can undo it.",
      },
      {
        tab: "week",
        targets: ['[data-lf="nwPrefs"]', "#wPlan"],
        title: "Your preferences",
        text: "When your day starts, what is planned for you and what you choose yourself. Usual times are only suggested.",
      },
      {
        tab: "plan",
        targets: ["#wReplan"],
        title: "Something came up",
        text: "Replan finds new times for blocks of the app. Your appointments stay, and you check everything before it changes.",
      },
    ],
    changes: {
      new: [
        "Three ways to plan on one draft, with undo and saving at every step",
        "Trips and other special days, decided for each activity",
        "Long tasks split into sessions before their deadline",
        "How full the week gets, for the week and for single days",
        "Up to three plans to compare",
        "Replan on Today and Calendar",
        "Preferences, profiles and confirmed habits",
      ],
      fixed: [
        "What you moved by hand stays when the week is planned again",
        "A trip of several days no longer fills with proposals before you decided",
      ],
    },
  },
  {
    id: "2027-01-f",
    title: "What's new: one toolbar, one search",
    steps: [
      {
        targets: ["#wsNav"],
        title: "Short names",
        text: "Each product stands here with its logo and one word: Plan, Goals, Table, Train, Ledger, Utility.",
      },
      {
        tab: "today",
        targets: wsNavBtn("today"),
        art: "lifeInsight",
        title: "Insights are part of Today",
        text: "The whole list stands there: decide, ask why, or put it off. The number shows how many are urgent.",
      },
      {
        tab: "plan",
        targets: [".filters"],
        title: "The same toolbar on every page of Plan",
        text: "A choice, a button and the search. They keep their place and size when you change the page.",
      },
      {
        tab: "plan",
        targets: ["#q"],
        title: "Search the calendar",
        text: "Finds events from three months back to a year ahead. Enter opens the week and the event.",
      },
      {
        tab: "time",
        targets: ["#tvw", "#repB"],
        title: "Day, Archive and Week report",
        text: "They moved up into the toolbar. The search beside them finds logged sessions, old ones too.",
      },
      {
        tab: "life",
        targets: ["#life .wsTabs"],
        title: "One line for all tabs",
        text: "Flat in every product, and it glides to the tab you open.",
      },
      {
        targets: ['#wsNav [data-lf="ckOpen"]'],
        title: "Ctrl+F searches everything",
        text: "Tasks, events, goals, pages and settings. It replaces the old shortcut.",
      },
    ],
    changes: {
      new: [
        "Search for events on Calendar and for logged time on Time",
        "Insights as a panel of Today, with Why, Later and the snoozed ones",
        "One flat line under the tabs of every product, which glides to the next tab",
        "Short names in the sidebar",
        "Ctrl+F for the search",
      ],
      fixed: ["The tabs of Goals and Table began a little further right than those of Plan"],
    },
  },
  {
    id: "2027-01-e",
    title: "What's new: Morrow 3.5, reviewed",
    steps: [
      {
        tab: "today",
        targets: ["#wsAgenda"],
        title: "Now and first",
        text:
          "Long names are written out. The running task is not offered a second time, and a rest from “Continue later” " +
          "counts as planned.",
      },
      {
        tab: "plan",
        targets: [".pgrid"],
        title: "Names first",
        text: "In the calendar the name of an event stands on top, its time below. A time is never cut in half.",
      },
      {
        tab: "aufgaben",
        targets: ["#list .dkmain", "#tabs"],
        title: "Schedule is always in reach",
        text: "Long task names take a second line and no longer push the hours and Schedule out of the table.",
      },
      {
        targets: ['#wsNav [data-lf="ckOpen"]'],
        title: "Search finds more",
        text:
          "Ctrl+F also finds finished tasks, appointments, settings and ingredients, forgives a typing mistake and says " +
          "why something was found.",
      },
      {
        tab: "assistant",
        targets: ["#waRead", "#waSc"],
        title: "What Guide may read",
        text: "Each area with what it holds, switched on or off with one click.",
      },
      {
        tab: "food",
        targets: wsNavBtn("food"),
        title: "Planned meals in Morrow Table",
        text: "What Meal planning has for today now stands under Overview in Morrow Table.",
      },
      {
        targets: ["#wsNav"],
        title: "Safer entries",
        text:
          "A day that does not exist is no longer saved as another one. Escape asks once before typed text is lost. " +
          "Changes from two devices no longer overwrite each other.",
      },
    ],
    changes: {
      new: [
        "Finished tasks, appointments, settings and ingredients in the search",
        "What Guide may read, beside the conversation",
        "Planned meals under Overview in Morrow Table",
        "Yes or No for a session on the page of Morrow Train",
        "One shape for buttons, fields and panels",
        "Small windows, large text and pages at 200 % show every button",
        "A faster start, calendar and goals page",
        "Amounts keep their cents in entries",
      ],
      fixed: [
        "Changes from two devices overwrote each other",
        "A session over midnight counted twice",
        "The same receipt from two devices counted twice in Morrow Table",
        "“nothing is written yet” after the week was written",
      ],
    },
  },
  {
    id: "2027-01-d",
    title: "What's new: Morrow 3.5",
    steps: [
      {
        tab: "today",
        targets: ["#wsNav"],
        title: "A new order",
        text:
          "Today, Your next week and Guide stand on top, your products below. " +
          "Life is gone as a page; everything in it has a place here, with all entries.",
      },
      {
        tab: "life",
        targets: wsNavBtn("goals"),
        title: "Morrow Goals",
        text:
          "Goals, What if and Reviews are a product of their own, in mulberry. " +
          "Morrow made this logo from the shape of the others.",
      },
      {
        tab: "today",
        targets: wsNavBtn("week"),
        art: "lifeWeek",
        title: "Your next week",
        text: "A guided review instead of a second calendar: answer, read the draft day by day, then add only what you chose.",
      },
      {
        tab: "food",
        targets: wsNavBtn("food"),
        art: "lifeMeals",
        title: "Meal planning is in Morrow Table",
        text: "The week, recipes, pantry and shopping list are tabs of one product now.",
      },
      {
        tab: "aufgaben",
        targets: ["#list .dkmain", "#tabs"],
        title: "A quieter Plan",
        text:
          "Calendar, Tasks, Time and Projects, nothing else. " + "Choose a task to see its details beside the table.",
      },
      {
        tab: "today",
        targets: ['#wsNav [data-lf="ckOpen"]'],
        title: "Search everything",
        text: "Ctrl+F finds tasks, goals and pages, and starts a task or a check-in. The best match stands on top.",
      },
      {
        tab: "today",
        targets: ['#wsNav [data-lf="wsSettings"]'],
        title: "Text size and spacing",
        text:
          "The text is larger than before. If you prefer the old size, choose Compact here. " +
          "Spacing changes only how close the rows stand.",
      },
    ],
    changes: {
      new: [
        "Morrow Goals with its own logo, colour and address.",
        "Your next week shows each day as a line with free hours; the full grid is one click away under Hours.",
        "Search and commands with Ctrl+F for tasks, goals, pages and actions.",
        "Spacing in three steps, and cards on Today that move up and down.",
        "Training this week in one table: target, scheduled, done.",
        "Connections say in words what is linked, what is off and what needs you.",
      ],
      fixed: [
        "The calendar shows all seven days in a small window.",
        "Texts in tables, insights and reviews are readable in full instead of being cut.",
        "Amounts of money stay hidden in every summary, not only on Today, until you show them.",
        "Text no longer moves on hover, and every page keeps its head in the same place.",
        "An interrupted week review goes on where you left it.",
      ],
      inside: [
        "Old addresses such as #life still open the right page.",
        "Your entries and their stored names have not changed.",
      ],
    },
  },
  {
    id: "2027-01-c",
    title: "What's new: Morrow",
    steps: [
      {
        tab: "today",
        targets: ["#wsNav"],
        title: "Your apps are now Morrow",
        text:
          "KogsKalender is Morrow Plan, KogsNutrition is Morrow Table and the assistant is Guide. " +
          "Your data has not moved.",
      },
      {
        tab: "today",
        targets: ["#wsAgenda"],
        title: "One line for now",
        text: "What comes next, what to do first and what needs a decision. " + "Start or schedule the task from here.",
      },
      {
        tab: "today",
        targets: ["#wsAgenda .hmTl", "#wsAgenda"],
        title: "Appointments open here",
        text:
          "Click an appointment to see or change it. " +
          "If Google cannot be read, Today says so instead of showing a free day.",
      },
      {
        tab: "today",
        targets: wsNavBtn("today"),
        art: "ledger",
        title: "Morrow Ledger",
        text:
          "Money goals show what remains and how far you are ahead of or behind the plan. " +
          "Amounts stay hidden until you press Show.",
      },
      {
        tab: "plan",
        targets: ["#wPlan", ...wsNavBtn("week")],
        title: "A travel week",
        text:
          "“Plan next week” asks which days you are away. " + "Only these days pause, the others run at their minimum.",
      },
      {
        tab: "life",
        targets: lfHeadBtn("goals"),
        title: "Goals in their product's colour",
        text: "Gold marks Ledger, red Train and green Table. State is always written out, never only a colour.",
      },
      {
        tab: "assistant",
        targets: wsNavBtn("assistant"),
        title: "Guide",
        text:
          "The assistant under its new name. " +
          "It names its sources and only proposes; nothing is added without your click.",
      },
      {
        tab: "food",
        targets: wsNavBtn("food"),
        title: "Morrow Table",
        text: "A dated copy of your stock and shopping list. " + "Changes are made in the app itself.",
      },
      {
        tab: "today",
        targets: ['#wsNav [data-lf="wsSettings"]'],
        title: "Settings",
        text: "Text size, light or dark, cards and working hours are in one place now. Try Large if the text is small.",
      },
      {
        tab: "plan",
        targets: ['#wsNav [data-lf="wsLinks"]'],
        title: "Connections",
        text:
          "See what is linked and when it was read, and switch on a daily backup to your Google Drive. " +
          "This tour is also under Settings.",
      },
    ],
    changes: {
      new: [
        "Morrow names, colours and type in every part; the logos follow, until then you see plain name plates.",
        "Today opens with what is next, what to do first and what to decide.",
        "Travel week: choose the days you are away, and keep the evening before free for packing.",
        "Money goals show what remains and how far you are ahead or behind.",
        "Daily backup of all data to your Google Drive, off until you switch it on under Connections.",
        "Settings with three text sizes; the page also fits itself to the width of the window.",
      ],
      fixed: [
        "An appointment is never added twice when Google's answer gets lost.",
        "When one calendar cannot be read, the page says so and does not count the time as free.",
        "Hidden amounts are no longer in the page at all, not even for a screen reader.",
        "The calendar in Your next week no longer jumps while you choose.",
      ],
      inside: ["No fonts are loaded from Google any more.", "Changing a start time across a clock change is exact."],
    },
  },
  {
    id: "2027-01-b",
    title: "What's new: one workspace",
    steps: [
      {
        tab: "today",
        targets: ["#wsNav"],
        title: "Everything in one place",
        text:
          "The sidebar leads to your apps and to three new pages. " + "The calendar, tasks and time work as before.",
      },
      {
        tab: "today",
        targets: wsNavBtn("today"),
        title: "Today",
        text:
          "Your next appointments, tasks, goals and open decisions on one page. " +
          "Each card leads to the place where you can change it.",
      },
      {
        tab: "today",
        targets: ['#wsNav [data-lf="wsSettings"]'],
        title: "Your cards",
        text: "Choose which cards you see and in which order. Amounts of money are hidden until you show them.",
      },
      {
        tab: "assistant",
        targets: wsNavBtn("assistant"),
        title: "The assistant",
        text: "Ask about your week, your tasks, goals or food. " + "Every answer says which of your data it used.",
      },
      {
        tab: "assistant",
        targets: ["#waRead", "#waSc"],
        title: "You decide what it reads",
        text: "Switch each area on or off here. Money is off until you switch it on.",
      },
      {
        tab: "assistant",
        targets: ["#waSide"],
        title: "Proposals",
        text:
          "When you ask it to plan something, the proposals appear here. " +
          "Nothing is added until you click, and you can take it back.",
      },
      {
        tab: "food",
        targets: wsNavBtn("food"),
        title: "KogsNutrition",
        text:
          "Read a backup file of KogsNutrition to see stock, dates and shopping here. " +
          "Connected to your Google Sheet, it updates by itself.",
      },
      {
        tab: "plan",
        targets: ["#wsNav"],
        title: "More room",
        text:
          "Fold the sidebar with the arrow. " +
          "Under Connections you can switch it off, and the ⚙ menu brings it back.",
      },
    ],
    changes: {
      new: [
        "A sidebar joins KogsKalender, KogsNutrition and KogsKonverter; KogsGym follows later.",
        "Today shows agenda, tasks, decisions, goals, training, food and money goals.",
        "The assistant answers questions about your data and proposes events, tasks, sessions and shopping.",
        "KogsNutrition backups can be read, and their recipes taken over into Meals.",
        "KogsNutrition can also update by itself, over a private Google Sheet.",
        "Connections shows what is linked and how old it is.",
        "New keys: 0 opens Today, a opens the assistant.",
      ],
      fixed: [],
      inside: ["Private copies can show their own name and logo in the sidebar."],
    },
  },
  {
    id: "2027-01-a",
    title: "What's new: goals",
    steps: [
      {
        tab: "life",
        targets: wsNavBtn("goals"),
        art: "lifeGoals",
        title: "A new tab for the year",
        text:
          "This part holds your goals for 2027 and shows what is due this week. " +
          "It uses the time and tasks you already log.",
      },
      {
        tab: "life",
        targets: ["#life .lfBody"],
        art: "lifeAsk",
        title: "Start with a few questions",
        text:
          "The questionnaire turns answers into goals and checks whether they fit into your week. " +
          "Nothing is saved until you press Start.",
      },
      {
        tab: "life",
        targets: lfHeadBtn("dash"),
        title: "Dashboard",
        text:
          "Every goal shows where it stands and where it should be. " +
          "“+1” logs something, and logged time or finished tasks count by themselves.",
      },
      {
        tab: "plan",
        targets: ["#wPlan", ...wsNavBtn("week")],
        art: "lifeWeek",
        title: "Plan next week",
        text:
          "The app proposes free times for tasks, sport, meals and rest, and you adjust them. " +
          "Google Calendar changes only when you press Add.",
      },
      {
        tab: "life",
        art: "lifeMeals",
        title: "Meals and shopping",
        text:
          "Switch on Meals in the questionnaire to plan dishes, portions and leftovers. " +
          "The shopping list follows from the recipes.",
      },
      {
        tab: "life",
        art: "lifeIf",
        title: "What if",
        text:
          "Move a slider and see where a goal ends up and whether the week still has room. " +
          "It appears once you have a goal.",
      },
      {
        tab: "today",
        targets: wsNavBtn("today"),
        art: "lifeInsight",
        title: "Insights",
        text:
          "Short questions and hints, each with a button and a reason. " +
          "The installed app can also show them as notifications while it is open.",
      },
      {
        tab: "life",
        targets: lfHeadBtn("review"),
        title: "Review",
        text:
          "Look back at a week, month or quarter in about two minutes and adjust your goals. " +
          "The year page collects everything and can be printed.",
      },
    ],
    changes: {
      new: [
        "There are goals for eight areas: routines, totals, balances, limits and projects with steps.",
        "A questionnaire of about three minutes builds the plan for a year.",
        "The dashboard shows progress, forecast, this week and a calendar of active days.",
        "Next week plans tasks and routines around your appointments and asks before it writes.",
        "Special periods for exams, holidays and recovery change the weekly targets of those days.",
        "“What if” shows forecasts and the weekly capacity before you change a goal.",
        "Meals has recipes, portions, leftovers and a shopping list.",
        "Insights shows what needs a decision, and patterns with enough data.",
        "Reviews for week, month and quarter, and a page for the whole year.",
        "Goal data can be exported as CSV or JSON, and deleted.",
        "Other apps can hand over workouts through a documented format.",
      ],
      fixed: [],
      inside: ["A check stops the build when two parts of the code use the same name."],
    },
  },
  {
    id: "2026-12-a",
    title: "What's new",
    steps: [
      {
        tab: "plan",
        targets: ["#plan [data-plan]"],
        art: "planner",
        title: "A slot planner that reaches further",
        text:
          "Schedule and Reschedule now show the four next free times and a list of days. " +
          "Use More to look up to 12 months ahead, or type a date.",
      },
      {
        tab: "plan",
        art: "flex",
        title: "Fixed and flexible blocks",
        text:
          "In the planner, a new block moves a flexible (dashed) appointment out of its way; grey ones stay put. " +
          "You can also drag flexible blocks, and one Undo puts everything back.",
      },
      {
        tab: "plan",
        targets: ["#addTop", "#addHdr"],
        art: "time",
        title: "Faster time fields",
        text:
          "Forms with a start, duration and end accept 930 or 1h30, and arrow keys change them. " +
          "The third value is suggested in italics, and one click fixes a mismatch.",
      },
      {
        tab: "time",
        targets: ["#tlChip", "#tlGo"],
        art: "timerButtons",
        artUnless: "#tlChipF:not([hidden])",
        title: "Three ways to stop",
        text:
          "A task timer has Pause, Continue later and Finish. " +
          "Continue later logs the time, keeps the task open and plans the rest.",
      },
      {
        tab: "time",
        art: "restToast",
        title: "The rest is planned for you",
        text:
          "After Continue later, a message shows where the rest went, with Change and Undo. " +
          "This planned rest is never written to Google Calendar.",
      },
      {
        tab: "time",
        targets: ["#time .tlWrap"],
        title: "Running over moves later blocks",
        text:
          "When you work past the end of a block, it grows in the Plan row. " +
          "Later task blocks it covers move back, and the message tells you.",
      },
      {
        tab: "time",
        targets: ["#time .tlPg", "#time .tlWrap"],
        art: "progress",
        title: "See how far you are",
        text:
          "Partly finished tasks show their progress on blocks and in the task list. " +
          "Click the percentage to set it yourself.",
      },
      {
        tab: "time",
        targets: ["#time .kpis:not(.arK) .kpi:last-child"],
        title: "Outside hours",
        text:
          "This figure replaces “After 20:00”. " +
          "It counts all work outside your working hours, including early mornings, nights and days off.",
      },
      {
        targets: ["#setM > summary"],
        art: "hours",
        title: "Working hours for each day",
        text:
          "Open the gear and choose Working hours to set every day. " +
          "A change applies from today; earlier days keep their figures.",
      },
      {
        tab: "aufgaben",
        art: "deleteParts",
        title: "Deleting a task with parts",
        text:
          "The app now asks first: delete everything, or keep ticked parts as tasks or as one group. " +
          "One Undo brings everything back.",
      },
      {
        tab: "aufgaben",
        targets: ["#list [data-dkall]"],
        art: "bulk",
        title: "Undo “Mark done” for several tasks",
        text:
          "Tick tasks in the list and choose Mark done. " +
          "One Undo now brings them all back, with their calendar blocks.",
      },
      {
        tab: "time",
        targets: ['#tvw [data-v="archive"]'],
        art: "filter",
        title: "Filter the Archive by course",
        text:
          "In the Archive, type under Course or part to narrow the list, totals, CSV and print. " +
          "Printouts end with a signature and date line.",
      },
    ],
    changes: {
      new: [
        "The slot planner offers the next free times, a list of days and up to 12 months ahead.",
        "The planner shows fixed and flexible appointments, and flexible ones make room for a new block.",
        "“Schedule parts” has the same More steps and marks.",
        "Every form with a start, duration and end has the new time fields.",
        "Task timers have Pause, Continue later and Finish.",
        "“Change” moves the planned rest, and a past block without logged time has “Move”.",
        "Work that runs over its block moves later task blocks back.",
        "Partly finished tasks show their progress, which you can also set by hand.",
        "Working hours can be set for each day of the week.",
        "“Outside hours” replaces “After 20:00” and counts all work outside your working hours.",
        "Deleting a task with parts asks what to keep.",
        "“Mark done” for several tasks has one Undo.",
        "The Archive has a “Course or part” filter and a signature line on printouts.",
        "The day timeline works with the keyboard and screen readers, and simultaneous sessions no longer overlap.",
        "The hours archive folder on your PC can be changed with “Change folder” in the Archive.",
      ],
      fixed: [
        "Stopping the timer no longer loses time when saving fails, and stopping twice logs it once.",
        "Editing a logged entry keeps its pauses, start, end and source.",
        "Undo after editing restores the right entry and leaves a later timer alone.",
        "An entry moved to another week no longer shows as deleted in the old one.",
        "“Save logs” no longer loses or double-counts time, and only merges the same kind of work.",
        "A failed update no longer overwrites changes made on another device.",
        "Failed saves are reported, and your typed text stays in the form.",
        "Changing a category no longer leaves the old calendar event behind unnoticed.",
        "No calendar block or event is created without its task or twice on a retry.",
        "The slot planner no longer suggests times that are already taken.",
        "A missing Uni or Tutoring calendar is reported, and large calendars are read completely.",
        "An unclear answer from Google no longer removes a task's block.",
        "“Add with AI” keeps a failed entry and lets you try again.",
        "Overlapping pauses or sessions are counted only once.",
        "Logged and running work stays linked to its block or calendar event.",
        "A block rescheduled today is counted once in the archive.",
        "Archive work figures follow the entries you change, delete or restore.",
        "Future work and impossible dates can no longer be logged.",
        "CSV files on your PC get format changes, and a file open elsewhere is written again later.",
        "Deleting or renaming parts keeps the parent task correct.",
        "Background refreshes no longer wipe what you are typing.",
        "Blocks moved again and again in Google are followed every time.",
        "On the Time tab, arrow keys and “t” move the visible day.",
        "The app moves on to the new day after midnight, also after sleep.",
        "Monthly tasks keep their day, and repeating tasks create only one next copy.",
        "Copies of a task no longer inherit its old calendar block.",
        "A free time can be found on a chosen weekend day.",
        "Times are correct on clock-change days, and you are told when the device is not on Vienna time.",
        "CSV cells cannot run as spreadsheet formulas.",
      ],
      inside: [
        "Monthly, quarterly and yearly archives are much smaller.",
        "The app no longer moves any file on your PC to the Recycle Bin.",
        "“Add with AI” treats calendar and task titles only as data.",
        "Personal details and the old hours window were removed from the code.",
        "The code is split into parts and checked automatically on every change.",
        "The setup guide was corrected and the outdated ZIP file removed.",
      ],
    },
  },
];
