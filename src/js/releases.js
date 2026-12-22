/* ---- What the feature tour shows: content only. Newest first; add one entry per release, never change old ids. ----
   A step: tab (plan, aufgaben, time or none), targets (first visible selector gets highlighted), title, text,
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
};
const RELEASES = [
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
        targets: ['#time [data-tlgo="view"][data-v="archive"]'],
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
