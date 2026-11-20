/**
 * K12-9 Wave 4 authored skill-lesson source: Coding Grade 9 / CSTA Level 3A
 * (`coding-g9`, 29 Grade 9 skills across Algorithms & Programming, Computing
 * Systems, Data & Analysis, Impacts of Computing, and Networks & the Internet).
 *
 * Tutor: Pixel · Graph: `k12w2-coding-9-12` · Pack: `coding-g9-lessons-fall-2026`
 * High-school computer science lessons featuring concrete pseudocode traces,
 * list refactoring, Big-O and control-structure tradeoffs, event-driven state
 * machines, modular procedure interfaces, multi-persona UX iteration, open-source
 * license compliance, WCAG accessibility audits, Git collaborative workflows,
 * architecture decision records, embedded abstraction stacks, OS/driver/hardware
 * tracing, systematic troubleshooting decision trees, binary/hex/ASCII/RGB bit
 * encodings, storage/schema tradeoffs, interactive visualizations, empirical
 * computational models with residuals, stakeholder impact evaluations, subgroup
 * bias audits, cross-disciplinary algorithmic reuse, global collaboration norms,
 * IP innovation analysis, background telemetry tracing, public privacy safeguards,
 * network scalability/subnetting, CIA-triad attack tracing, proportionate security
 * controls, security-vs-usability comparisons, and staged security rollouts.
 */

export const lessons = {
  // =========================================================================
  // ALGORITHMS & PROGRAMMING (10 skills)
  // =========================================================================

  "csta.3a-ap-13": {
    materials:
      "algorithm prototype index cards, dry-erase state-trace tables, and printed test-fixture strips",
    stimulus:
      "Bike-Share Dock Recommender — Prototype v1 (Pseudocode)\nTEST FIXTURE docks = [\n  { id: \"North\",   bikes: 1, distKm: 0.2 },\n  { id: \"Library\", bikes: 4, distKm: 0.5 },\n  { id: \"Gym\",     bikes: 6, distKm: 0.9 },\n  { id: \"Art\",     bikes: 3, distKm: 0.4 }\n]\nFUNCTION recommendDock(docks, minBikes):\n  best = NULL\n  FOR each dock IN docks:\n    IF dock.bikes >= minBikes THEN\n      IF best == NULL OR dock.distKm < best.distKm THEN\n        best = dock\n  RETURN best",
    teach:
      "Building a computational prototype starts by stripping a personal project idea down to its core algorithmic job and verifying that logic on a small, realistic fixture before investing in graphics or accounts. In Prototype v1 of the Bike-Share Dock Recommender, a four-record array lets you confirm filtering by available bikes and selecting the nearest match right away. Notice how initializing best to NULL and checking best == NULL first protects the algorithm when no dock qualifies instead of crashing on missing fields. Once this compact slice handles normal entries, ties, and empty matches reliably, you can safely layer live map feeds or visual styling around a proven core.",
    guided: {
      prompt:
        "Trace recommendDock(docks, 3) on the four-dock fixture shown in the prototype listing. Which dock object does the function return when the loop completes?",
      choices: [
        "The Art dock with 3 bikes and distKm 0.4",
        "The North dock with 1 bike and distKm 0.2",
        "The Library dock with 4 bikes and distKm 0.5",
      ],
      correct: 0,
      hint: "Skip any dock where bikes is below 3, then compare distKm across Library, Gym, and Art.",
    },
    practice: {
      prompt:
        "A ninth grader building a study-group matcher wants to validate Prototype v1 before adding profile avatars, push alerts, and custom color themes. Which engineering check belongs in Prototype v1?",
      choices: [
        "Designing animated dark-mode transition curves and custom shadows for the login screen",
        "Checking the topic-and-schedule matching rule on ten test student profiles",
        "Registering a commercial domain name and purchasing global server replicas early",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each prototyping artifact on the left to the engineering purpose it serves when testing an initial program concept.",
      pairs: [
        ["Hard-coded four-dock fixture array", "Supplies repeatable input data without live API setup"],
        ["Core filtering and minimum-distance loop", "Validates the primary computational decision early"],
        ["Boundary test calling recommendDock(docks, 10)", "Confirms safe NULL handling when zero items qualify"],
        ["Deferred map icons and user account signup", "Postpones polish until the central algorithm works"],
      ],
    },
    check: {
      prompt:
        "A music-club room scheduler prototype scans slots = [{start: 15, free: 30}, {start: 16, free: 60}, {start: 17, free: 45}] and returns the first slot with free >= neededMinutes. What start hour does it return for neededMinutes = 45?",
      choices: [
        "Hour 15 because it appears earliest in the array of slots",
        "Hour 17 because its free duration equals 45 minutes exactly",
        "Hour 16 because it is first to meet the 45-minute need",
      ],
      correct: 2,
    },
    reteach:
      "Think of a software prototype like a cardboard-and-motor test rig for a robotics arm: you prove the gripping mechanism lifts a weight before painting the chassis. Walk down the recommendDock fixture row by row with a single scratch column labeled best. Row 1 (North) has only 1 bike, so skip it; Row 2 (Library) qualifies and sets best to Library at 0.5 km; Row 3 (Gym) qualifies at 0.9 km, which is not closer; Row 4 (Art) qualifies at 0.4 km and replaces best. Tracing four rows by hand proves the core logic works before a single map tile is drawn.",
    transfer: {
      setting: "School greenhouse club",
      prompt:
        "Members of a school greenhouse club plan an automated irrigation controller tied to soil moisture sensors. What should their first working prototype test before fabricating waterproof enclosures?",
      choices: [
        "A threshold rule fed mock dry, moist, and soaked values to check valve actions",
        "Custom laser-engraved club logos mounted onto the front greenhouse display panel",
        "A multi-year historical rainfall archive imported from regional airport stations",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A food-pantry restock prototype flags every item where qty <= minStock across [{item: \"rice\", qty: 12, minStock: 15}, {item: \"oats\", qty: 20, minStock: 10}, {item: \"beans\", qty: 8, minStock: 8}, {item: \"pasta\", qty: 9, minStock: 5}]. Which items appear in the alert list?",
      choices: [
        "Only rice because beans equals its minimum stock rather than falling below",
        "Both rice and beans because each satisfies the less-than-or-equal condition",
        "All items except oats because three items hold fewer than fifteen units",
      ],
      correct: 1,
      rubric: {
        what: "scoping a core algorithmic prototype and tracing threshold selection accurately across test fixtures",
        notYet:
          "Prioritizes visual polish ahead of core logic or misses inclusive boundary comparisons when tracing fixture rows.",
        partly:
          "Isolates the main algorithmic step yet overlooks edge cases such as equal boundary thresholds or empty results.",
        yes: "Scopes a minimal working algorithmic slice, traces normal and boundary fixture inputs accurately, and explains why deferred features wait.",
      },
    },
  },

  "csta.3a-ap-14": {
    materials:
      "indexed array strips numbered from 0, dry-erase accumulator cards, and scalar-to-list refactoring templates",
    stimulus:
      "Weather Station Refactor — Scalar Variables vs. Indexed List\n// Rigid scalar version (4 days only):\n// avg = (temp1 + temp2 + temp3 + temp4) / 4\n\n// Generalized list procedure (any number of days):\nFUNCTION countAbove(readings, limit):\n  hits = 0\n  FOR i = 0 TO length(readings) - 1:\n    IF readings[i] > limit THEN\n      hits = hits + 1\n  RETURN hits",
    teach:
      "Declaring separate variables such as temp1, temp2, temp3, and temp4 locks a program to one fixed count and forces you to duplicate nearly identical lines every time the dataset grows. Replacing repeated scalars with a single indexed list lets one concise loop inspect five readings or five thousand readings with zero structural rewrites. Pairing bracket indexing readings[i] with length(readings) generalizes the algorithm automatically because the loop upper bound adapts to whatever collection the caller supplies. Keep zero-based indexing sharp: a list of length 5 occupies indices 0 through 4, so looping up to length - 1 visits every element without stepping out of bounds.",
    guided: {
      prompt:
        "Trace countAbove([18, 24, 21, 29, 24], 23) using the generalized list procedure above. What value does the function return?",
      choices: [
        "2 because duplicate readings of 24 are counted only once",
        "3 because elements at indices 1, 3, and 4 exceed 23",
        "4 because index 0 starts at 18 and four values remain",
      ],
      correct: 1,
      hint: "Check each entry from index 0 through index 4 against > 23, including repeated values.",
    },
    practice: {
      prompt:
        "A lab monitor expands a temperature logger from 4 daily readings to a full 30-day month. How does storing values in a single readings list change maintenance compared to keeping 30 separate variables?",
      choices: [
        "Every loop must be rewritten using thirty nested conditional branches instead",
        "The computer reserves zero extra RAM bytes once values enter an indexed list",
        "The same length-bounded loop runs unchanged as the input list expands",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each list expression on the left to the generalizing role it performs inside a collection-processing procedure.",
      pairs: [
        ["length(scores)", "Supplies the current element count so loops adapt to any size"],
        ["scores[i]", "Accesses one element dynamically using the loop index variable"],
        ["append(scores, newVal)", "Extends the collection at runtime without declaring new variable names"],
        ["total / length(scores)", "Computes an average without hard-coding a fixed divisor"],
      ],
    },
    check: {
      prompt:
        "Start with levels = [40, 55, 70, 85]. A loop runs FOR i = 0 TO length(levels) - 1 and adds 10 to levels[i] whenever levels[i] < 60. After the loop ends, what is levels[1] + levels[2]?",
      choices: [
        "135 because levels updates to [50, 65, 70, 85] and 65 + 70 = 135",
        "125 because 1-based positions 1 and 2 hold 50 and 75 after the pass",
        "145 because every element in levels increases by 10 during the loop",
      ],
      correct: 0,
    },
    reteach:
      "Picture an apartment mailbox wall labeled 0, 1, 2, 3, 4 instead of five separate houses scattered down a street. With one street address (readings) and a box number (i), a single mail carrier loop can check every box in order and stop cleanly at box length - 1. Write the array across the top of a sticky note, place index numbers 0 through 4 directly underneath each value, and slide a pointer across one slot per iteration. Whenever a new day of measurements arrives, you simply append another box to the wall without rewriting the carrier's instructions.",
    transfer: {
      setting: "Robotics sensor array",
      prompt:
        "A robotics team currently compares sensorA, sensorB, sensorC, and sensorD using six pairwise IF checks to find the closest obstacle, and plans to mount 12 ultrasonic sensors next month. Which refactor best prepares the code?",
      choices: [
        "Adding sixty-six new pairwise IF checks covering every extra sensor combination",
        "Keeping only four sensors active so the original variable names stay unchanged",
        "Putting all distances in one sensors list and scanning for the minimum",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A generalized grading procedure dropLowestMean(scores) sums all values in scores, subtracts the smallest element, and divides by length(scores) - 1. What result does it return for scores = [80, 94, 68, 90]?",
      choices: [
        "88 because removing 68 leaves 264 divided by 3 remaining scores",
        "83 because summing all four values gives 332 divided by length 4",
        "66 because subtracting 68 from 332 and dividing by length 4 yields 66",
      ],
      correct: 0,
      rubric: {
        what: "replacing repeated scalar variables with indexed lists and accurately tracing generalized list loops",
        notYet:
          "Keeps hard-coded divisors or mixes 1-based positions with 0-based indices while tracing list algorithms.",
        partly:
          "Uses a list to store values yet miscalculates loop bounds or omits updating length-dependent formulas.",
        yes: "Refactors repeated scalars into a list driven by length bounds and traces indexed updates and aggregates accurately.",
      },
    },
  },

  "csta.3a-ap-15.control-choice": {
    materials:
      "control-structure comparison charts, operation-count trace tables, and Big-O growth cards",
    stimulus:
      "Roster Lookup Tradeoff — Sorted List of 1,024 Student IDs\n// Approach A: Linear Scan — O(n), works on any order\nFOR i = 0 TO length(ids) - 1:\n  IF ids[i] == target THEN RETURN i\nRETURN -1\n\n// Approach B: Binary Search — O(log n), requires sorted order\nlow = 0; high = length(ids) - 1\nWHILE low <= high:\n  mid = floor((low + high) / 2)\n  IF ids[mid] == target THEN RETURN mid\n  ELSE IF ids[mid] < target THEN low = mid + 1\n  ELSE high = mid - 1\nRETURN -1",
    teach:
      "Selecting a control structure is an engineering tradeoff across runtime step count, readability, and implementation constraints rather than a matter of habit. Comparing Approach A and Approach B on a sorted 1,024-entry roster shows the stakes clearly: a linear FOR loop checks up to 1,024 entries when a target is absent, whereas a binary-search WHILE loop halves the search window on every pass and finishes in at most 11 comparisons. Yet binary search carries a strict precondition—the data must stay sorted—and adds pointer bookkeeping that can hide off-by-one bugs. Sound justification always weighs problem size, data invariants, and human clarity together.",
    guided: {
      prompt:
        "Suppose a target ID is larger than every entry in the sorted 1,024-student roster. How do the worst-case comparison counts of Approach A and Approach B compare?",
      choices: [
        "Approach A makes 512 comparisons while Approach B makes 32 comparisons",
        "Approach A makes 1,024 comparisons while Approach B makes 512 comparisons",
        "Approach A makes 1,024 comparisons while Approach B makes 11 comparisons",
      ],
      correct: 2,
      hint: "Linear scan checks every element once; binary search halves 1,024 ten times down to 1 element, then checks that final element.",
    },
    practice: {
      prompt:
        "A console program reads user commands until the user types \"QUIT\", and nobody knows beforehand whether the user will enter 3 commands or 300. Which loop choice is strongest and why?",
      choices: [
        "A sentinel WHILE loop because it states the exit rule directly without an arbitrary cap",
        "A fixed FOR loop from 1 to 100 because FOR headers execute fewer machine instructions than WHILE",
        "A nested double FOR loop because pairing two loop counters prevents early termination bugs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each control structure on the left to the strongest engineering rationale for selecting it on the right.",
      pairs: [
        ["Bounded FOR loop over index 0..n-1", "Iteration count is known up front and index updates stay in one header"],
        ["Condition-controlled WHILE loop", "Repetition stops only when an external state or convergence test changes"],
        ["Dictionary lookup table replacing 15 ELSE-IF branches", "Maps keys directly to handlers with cleaner readability and constant lookup"],
        ["Early-return guard clauses at function top", "Handles invalid inputs upfront so core logic avoids deep nesting"],
      ],
    },
    check: {
      prompt:
        "To detect duplicate badge IDs among 200 conference attendees, Design 1 uses nested loops comparing every unordered pair (i < j), while Design 2 inserts each ID into a hash set in one pass. How many pair comparisons does Design 1 perform in the worst case?",
      choices: [
        "400 comparisons because two loops each iterate 200 times independently",
        "19,900 comparisons because checking all unique pairs takes 200 * 199 / 2 steps",
        "40,000 comparisons because every attendee is compared against themselves twice",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any control structure with three quick questions: How many steps does it scale to? What assumption does it require? Will another programmer read it cleanly? For binary search on 1,024 sorted items, write the remaining window size after each check: 1024 -> 512 -> 256 -> 128 -> 64 -> 32 -> 16 -> 8 -> 4 -> 2 -> 1 -> empty, totaling 11 checks versus 1,024 for a linear scan. Conversely, if the list holds 10 unsorted items that change every minute, the simpler linear FOR loop wins because maintaining sort order costs more effort and complexity than scanning 10 entries.",
    transfer: {
      setting: "Audio playlist queue",
      prompt:
        "A student audio player holds a 12-track queue that listeners frequently drag into custom unsorted orders. Why is keeping a linear FOR loop to locate a song by title preferable to maintaining binary search here?",
      choices: [
        "Binary search cannot compare alphabetical text strings reliably inside modern audio apps",
        "Re-sorting on every drag adds overhead and breaks custom order for a 12-item scan",
        "Linear scans automatically index and sort playlist titles in the background during playback",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A checkout validation procedure currently nests four IF blocks inside one another (user signed in -> cart non-empty -> address valid -> payment authorized), burying the success action four tabs deep. Which refactor improves readability while preserving identical behavior?",
      choices: [
        "Combining all four checks into a single WHILE loop that retries endlessly until valid",
        "Dropping the address and cart checks so only two nested IF blocks stay inside the code",
        "Inverting each check into a flat early-return guard before the checkout action",
      ],
      correct: 2,
      rubric: {
        what: "justifying control-structure selections using concrete performance, precondition, and readability tradeoffs",
        notYet:
          "Chooses a control structure purely by familiarity without weighing input size, preconditions, or readability.",
        partly:
          "Notes either runtime cost or readability accurately yet leaves out data preconditions or alternative drawbacks.",
        yes: "Compares competing control structures quantitatively and structurally, justifying the chosen design by scaling behavior, invariants, and clarity.",
      },
    },
  },

  "csta.3a-ap-16": {
    materials:
      "event-to-state transition cards, UI wireframe boards, and state-variable trace mats",
    stimulus:
      "Campus Study-Room Booking Kiosk — Event-Driven Spec\nSTATE: selectedRoom = \"None\", confirmOpen = false, booked = [\"B204\"]\n\nON roomClick(roomId):\n  selectedRoom = roomId\n  confirmOpen = false\n\nON reserveClick():\n  IF selectedRoom != \"None\" AND selectedRoom NOT IN booked THEN\n    confirmOpen = true\n  ELSE\n    showBanner(\"Select an available room first\")\n\nON confirmClick():\n  append(booked, selectedRoom)\n  confirmOpen = false",
    teach:
      "Unlike top-to-bottom batch scripts that run once and exit, event-driven programs stay idle until an external trigger—a button click, keypress, sensor pulse, or timer tick—fires a registered handler. What a handler does depends on both the incoming event and the program's current state variables. In the Study-Room Booking Kiosk, clicking Reserve does not automatically open the dialog; it checks selectedRoom and the booked list first so an unavailable room cannot be double-booked. Mapping every event alongside the state variables it reads and updates prevents dead-end screens and inconsistent interfaces.",
    guided: {
      prompt:
        "Starting from the initial kiosk state, a student triggers four events in order: roomClick(\"B204\"), reserveClick(), roomClick(\"C108\"), reserveClick(). What state values exist right after the fourth event?",
      choices: [
        "selectedRoom = \"C108\", confirmOpen = true, booked = [\"B204\"]",
        "selectedRoom = \"C108\", confirmOpen = false, booked = [\"B204\", \"C108\"]",
        "selectedRoom = \"B204\", confirmOpen = true, booked = [\"B204\"]",
      ],
      correct: 0,
      hint: "Room B204 is already in booked so the first reserveClick keeps confirmOpen false, and confirmClick has not fired yet.",
    },
    practice: {
      prompt:
        "Why do graphical applications register event listeners with the runtime environment instead of running an infinite WHILE loop that constantly checks whether a mouse button is pressed?",
      choices: [
        "Event listeners guarantee that every screen click runs in strict alphabetical order",
        "Listeners run only when inputs arrive, keeping the UI responsive and CPU idle",
        "Infinite WHILE loops cannot inspect boolean state variables inside graphical apps",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each event-driven architecture term on the left to its concrete counterpart in the study-room kiosk design.",
      pairs: [
        ["Event source", "The clickable room card or Reserve button on the kiosk screen"],
        ["Event handler callback", "The ON reserveClick() procedure invoked when the button fires"],
        ["Persistent application state", "Variables selectedRoom, confirmOpen, and booked retained between clicks"],
        ["State-guarded transition", "Checking that selectedRoom is not in booked before opening confirmation"],
      ],
    },
    check: {
      prompt:
        "In a campus accessibility map, a student notices that clicking the \"Step-Free Entrances\" filter checkbox accidentally clears their typed building search query. Which handler bug explains this behavior?",
      choices: [
        "The filter handler forgets to load the building coordinates file on startup",
        "The map cannot hold both a text string and a boolean flag in memory together",
        "The filter handler resets searchQuery instead of changing only stepFreeOnly",
      ],
      correct: 2,
    },
    reteach:
      "Treat an event-driven app like a board game where each player action moves tokens on a shared state table. Draw three columns—selectedRoom, confirmOpen, and booked—and write one new row each time an event fires. When roomClick(\"B204\") runs, selectedRoom becomes \"B204\" and confirmOpen stays false. When reserveClick() runs next, \"B204\" is already in booked, so only the banner triggers and confirmOpen remains false. Then roomClick(\"C108\") updates selectedRoom, and the second reserveClick() flips confirmOpen to true because \"C108\" is open.",
    transfer: {
      setting: "Civic budget simulator",
      prompt:
        "A high-school civics class builds an interactive city-budget simulator with department spending sliders. How should the ON sliderChange handler keep proposals valid when total allocations exceed tax revenue?",
      choices: [
        "Silently reset every department slider back to zero whenever a resident drags a bar",
        "Recompute remainingFunds on each drag, flag deficits, and disable Submit below zero",
        "Wait until the user clicks Submit and then reload the entire browser page from scratch",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A video player tracks state status = \"stopped\" and captionsOn = false. ON captionToggle() flips captionsOn; ON playPause() switches \"stopped\" or \"paused\" to \"playing\" and \"playing\" to \"paused\"; ON stopClick() sets status = \"stopped\". After captionToggle(), playPause(), playPause(), stopClick(), what is the final state?",
      choices: [
        "status = \"stopped\" and captionsOn = true because stopClick resets playback without altering captions",
        "status = \"paused\" and captionsOn = true because stopClick only works while status equals playing",
        "status = \"stopped\" and captionsOn = false because stopClick resets every state flag to its startup default",
      ],
      correct: 0,
      rubric: {
        what: "designing and tracing event handlers that transition persistent application state cleanly",
        notYet:
          "Treats event handlers as isolated scripts without tracking how prior events modified persistent state variables.",
        partly:
          "Traces individual handler updates accurately yet overlooks guard conditions or unintended resets across consecutive events.",
        yes: "Traces multi-event sequences across persistent state variables accurately and designs guarded handlers that preserve independent user settings.",
      },
    },
  },

  "csta.3a-ap-18": {
    materials:
      "procedure interface cards (inputs/returns), data-record schema strips, and call-stack trace sheets",
    stimulus:
      "Robotics Delivery Planner — Interacting Procedures\nFUNCTION calcEnergy(distanceM, payloadKg):\n  RETURN distanceM * (2 + 0.5 * payloadKg)\n\nFUNCTION canCompleteTrip(batteryWh, requiredWh):\n  RETURN requiredWh <= batteryWh * 0.85   // 15% safety reserve\n\nFUNCTION planDelivery(trip, batteryWh):\n  needed = calcEnergy(trip.distanceM, trip.payloadKg)\n  IF canCompleteTrip(batteryWh, needed) THEN RETURN \"GO\"\n  ELSE RETURN \"RECHARGE\"",
    teach:
      "Complex programs stay manageable when you separate data definitions from focused, single-purpose procedures that communicate through explicit parameters and return values. In the Robotics Delivery Planner, calcEnergy handles only physics estimation, canCompleteTrip enforces the 15% battery reserve policy, and planDelivery coordinates both on a structured trip record. Passing inputs explicitly and returning outputs—rather than mutating hidden global variables—means you can test calcEnergy independently, reuse it in a route optimizer, and trace every value moving across module boundaries without surprises.",
    guided: {
      prompt:
        "Trace planDelivery({ distanceM: 40, payloadKg: 4 }, 200) through all three procedures. What intermediate numbers and final decision are produced?",
      choices: [
        "needed = 160 Wh, reserve threshold = 150 Wh, returning \"RECHARGE\"",
        "needed = 160 Wh, safe limit = 170 Wh, returning \"GO\"",
        "needed = 240 Wh, safe limit = 170 Wh, returning \"RECHARGE\"",
      ],
      correct: 1,
      hint: "Compute 40 * (2 + 0.5 * 4) first, then compare that value against 200 * 0.85.",
    },
    practice: {
      prompt:
        "Why is having canCompleteTrip return a boolean value superior to having it print \"GO\" directly to the screen and edit a global status variable?",
      choices: [
        "Boolean return values occupy fewer storage bytes on disk than printed string output",
        "Procedures that print directly to a console cannot invoke arithmetic expressions",
        "Returning a boolean separates logic from display so callers and tests can reuse it",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each modular programming component on the left to its interface responsibility in a multi-procedure program.",
      pairs: [
        ["Explicit function parameters", "Deliver caller-specific data into a procedure without reading globals"],
        ["Structured return value", "Hands computed output back to whatever orchestrator invoked the call"],
        ["Shared record schema {distanceM, payloadKg}", "Defines consistent field names exchanged across collaborating procedures"],
        ["Orchestrator procedure planDelivery", "Composes smaller specialized helpers into a complete workflow decision"],
      ],
    },
    check: {
      prompt:
        "Two helper procedures work together: normalizeScore(raw, maxPts) returns round((raw / maxPts) * 100), and assignBand(pct) returns \"High\" if pct >= 85, \"Mid\" if pct >= 70, else \"Low\". What does assignBand(normalizeScore(34, 40)) return?",
      choices: [
        "\"High\" because 34 / 40 equals 0.85, normalizing to 85 and matching >= 85",
        "\"Mid\" because 34 / 40 rounds downward to 84, falling right under 85",
        "\"Low\" because raw score 34 is tested directly against 70 before scaling",
      ],
      correct: 0,
    },
    reteach:
      "Imagine procedures as specialized kitchen stations passing labeled trays through a service window. Station 1 (calcEnergy) receives distance 40 and payload 4, computes 2 + 0.5 * 4 = 4, multiplies 40 * 4 = 160, and slides 160 back through the window. Station 2 (canCompleteTrip) receives battery 200 and needed 160, calculates 85% of 200 as 170, verifies 160 <= 170, and returns true. Station 3 (planDelivery) simply reads true and outputs \"GO\". Because each station touches only its tray, replacing the energy formula later requires editing just one function.",
    transfer: {
      setting: "School theater box office",
      prompt:
        "A drama club separates its ticketing project into PricingService (computes totals from seat tier and student discounts) and SeatInventory (reserves specific seat IDs). What interface design connects the two modules most reliably?",
      choices: [
        "Pass an explicit order object with seatIds, tier, and total via parameters and returns",
        "Have both modules read and overwrite the same unnamed global array in arbitrary order",
        "Duplicate PricingService arithmetic lines inside every SeatInventory click handler",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A procedure applyDiscount(prices, rate) multiplies every element of the passed prices list in place by (1 - rate) and returns the new sum. A caller runs orig = sum(cart); disc = applyDiscount(cart, 0.10); afterSum = sum(cart) on cart = [20, 30, 50]. Why does afterSum equal 90 instead of 100, and how should the bug be fixed?",
      choices: [
        "Floating-point rounding dropped 10 dollars; fix it by converting rate into an integer value",
        "The sum helper cached its prior output; fix it by renaming the cart parameter across files",
        "In-place mutation altered cart directly; fix it by computing discounts on a fresh list copy",
      ],
      correct: 2,
      rubric: {
        what: "composing parameterized procedures over shared data structures and preventing unintended side effects",
        notYet:
          "Loses track of data passing across nested procedure calls or treats in-place list mutation as isolated to the helper.",
        partly:
          "Traces return values across two procedures accurately yet misses how mutating shared collections affects later callers.",
        yes: "Composes clean parameterized procedure interfaces, traces composed return values accurately, and diagnoses side-effect mutations on shared data.",
      },
    },
  },

  "csta.3a-ap-19": {
    materials:
      "user-persona cards, structured usability observation logs, and iterative revision matrices",
    stimulus:
      "Course-Scheduling Portal — Multi-Persona Usability Feedback\nPersona 1 (9th-Grade Student, small phone):\n  Observed: Scrolled past Save button hidden below 14 elective rows.\nPersona 2 (School Counselor, 24-inch desktop monitor):\n  Observed: Needs compact side-by-side view of 6 semesters to verify credits.\nPersona 3 (Guardian using 200% zoom + bilingual glossary):\n  Observed: Course codes like \"ENG-204H\" lacked plain-language titles and clipped at 200% zoom.",
    teach:
      "Software designed around the developer's own device and habits almost always breaks down for broader audiences with different screens, workflows, and language needs. Systematic user-centered development starts by observing distinct personas attempting realistic tasks, recording concrete friction points rather than guessing preferences. Notice how the Course-Scheduling Portal's three personas have genuinely competing layout needs: students on phones need single-column cards with a sticky Save bar, while counselors auditing 300 schedules need a dense multi-semester desktop grid. Iterative engineering synthesizes feedback into adaptive designs and re-tests revisions with each audience before shipping.",
    guided: {
      prompt:
        "How should the development team reconcile the conflicting layout needs of Persona 1 (mobile student) and Persona 2 (desktop counselor) in the Course-Scheduling Portal?",
      choices: [
        "Force every user onto the 12-column desktop table so the team maintains one fixed screen",
        "Hide the desktop credit grid and make counselors approve schedules one phone card at a time",
        "Build responsive role views: stacked mobile cards with sticky Save and a desktop grid",
      ],
      correct: 2,
      hint: "Look for an architecture that meets both workflows natively rather than sacrificing one group for the other.",
    },
    practice: {
      prompt:
        "During usability testing of a school club-fair app, which piece of collected feedback gives developers the clearest, most actionable signal for an iterative revision?",
      choices: [
        "Four of six first-time visitors tapped the club logo to RSVP and missed the corner icon",
        "One classmate remarked that navy blue buttons look slightly older than bright green ones",
        "The project lead assumed users would enjoy an embedded chat room on every club profile",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each user-centered design step on the left to its specific role in building software for broad audiences.",
      pairs: [
        ["Diverse persona mapping", "Captures distinct user goals, devices, and contexts before coding begins"],
        ["Task-based usability observation", "Records exact steps where real users hesitate, misclick, or stall"],
        ["Targeted prototype iteration", "Modifies layout, labels, or flows directly tied to observed friction"],
        ["Post-revision verification round", "Confirms the update resolved the bottleneck without breaking other users"],
      ],
    },
    check: {
      prompt:
        "A student team tests their community volunteer sign-up app exclusively with five friends from their coding class and sees 100% task completion. Why is that result insufficient to declare the app ready for a town-wide launch?",
      choices: [
        "Five tests are legally invalid unless certified by an outside commercial auditor",
        "Classmates share developer jargon, masking friction for newcomers and zoom users",
        "Coding classmates memorize source files and bypass normal web browser rendering",
      ],
      correct: 1,
    },
    reteach:
      "Whenever two user groups ask for opposite things, avoid taking an average that frustrates both. Write a two-column chart listing each persona's core job and device constraint: the mobile student needs clear elective descriptions and a persistent Save action without pinching to zoom; the counselor needs high information density across six semesters on a wide screen; the guardian needs plain-language course names that reflow cleanly at 200% zoom. Responsive layouts plus clear human-readable labels satisfy all three personas systematically, and a follow-up test confirms no group lost ground.",
    transfer: {
      setting: "Public library bookmobile app",
      prompt:
        "A public library bookmobile app serves both first-time neighborhood visitors browsing stop schedules and weekly regulars renewing holds. Which interface structure handles both user journeys effectively?",
      choices: [
        "Display a mandatory seven-step visitor walkthrough popup every time the app opens",
        "Remove neighborhood stop maps from the home screen so only card numbers appear",
        "Offer two clear home paths: Browse Nearby Stops and Quick Renew for cardholders",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A community emergency-shelter map receives feedback from two groups: residents want clear transit directions and wheelchair-access status, while shelter volunteers want a form to update bed and water counts. Which revision incorporates both user experiences cleanly?",
      choices: [
        "Display raw bed and water inventory edit inputs directly inside public resident map cards",
        "Keep the public map for directions and access badges, with a signed-in volunteer edit tab",
        "Publish two disconnected apps forcing staff to retype supply totals across both systems",
      ],
      correct: 1,
      rubric: {
        what: "incorporating multi-persona user feedback into coherent iterative software revisions",
        notYet:
          "Relies on developer guesses or optimizes solely for one familiar user group while disregarding conflicting audience needs.",
        partly:
          "Collects concrete feedback from multiple users yet blends incompatible tasks onto one cluttered screen.",
        yes: "Synthesizes task-based observations from diverse personas into adaptive, role-appropriate revisions and verifies improvements across each group.",
      },
    },
  },

  "csta.3a-ap-20": {
    materials:
      "open-source license matrix cards, dependency-manifest checklists, and project distribution scenarios",
    stimulus:
      "Software & Asset License Comparison Matrix\nLicense        | Commercial Use | Attribution | Copyleft (Share Source)? | Patent Grant\nMIT            | Allowed        | Required    | No (permissive)          | Not explicit\nApache-2.0     | Allowed        | Required    | No (permissive)          | Explicit\nGPL-3.0        | Allowed        | Required    | Yes (strong copyleft)    | Explicit\nCC BY-NC 4.0   | Prohibited     | Required    | No                       | None\nNo LICENSE file| Restricted     | N/A         | Default full copyright   | None",
    teach:
      "Reusing existing libraries, fonts, and icon packs lets programmers build richer software, yet every external resource carries legal permissions and obligations defined by its license. Permissive licenses such as MIT and Apache-2.0 allow reuse in both open-source and closed-source commercial projects as long as copyright notices and license texts are preserved. Strong copyleft licenses like GPL-3.0 permit commercial distribution too, yet require releasing the derived program's combined source code under GPL-3.0 whenever you distribute it. Equally crucial, public code posted online with no LICENSE file defaults to all-rights-reserved copyright—not free permission to reuse.",
    guided: {
      prompt:
        "A high-school studio plans to release a closed-source commercial mobile puzzle game and wants to integrate an external 2D physics library. Based on the matrix, which license fits their distribution plan while requiring only copyright and license notice retention?",
      choices: [
        "MIT because it allows proprietary commercial apps with only notice retention",
        "GPL-3.0 because strong copyleft rules never apply to compiled mobile games",
        "CC BY-NC 4.0 because student-built apps are exempt from commercial restrictions",
      ],
      correct: 0,
      hint: "Check both the Commercial Use column and the Copyleft column for a closed-source paid release.",
    },
    practice: {
      prompt:
        "A school robotics club builds an event-guide app sold for $2 per download to raise funds for competition travel and wants to bundle an icon set licensed under CC BY-NC 4.0. Why must they select a different icon pack?",
      choices: [
        "Creative Commons licenses govern only printed schoolbooks and never digital software icons",
        "The NonCommercial clause bars bundling the icons in a paid app even for a club fundraiser",
        "CC BY-NC 4.0 obligates the robotics club to release its entire source code under GPL-3.0",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each license condition on the left to the concrete project obligation it creates on the right.",
      pairs: [
        ["MIT license text preservation", "Include the original copyright header and license notice in distributed builds"],
        ["GPL-3.0 strong copyleft clause", "Provide complete corresponding source code under GPL-3.0 when distributing binaries"],
        ["Apache-2.0 NOTICE and change log", "Retain the upstream NOTICE file and document modifications made to library files"],
        ["Public repo with no LICENSE file", "Obtain explicit written permission from the author before copying any code"],
      ],
    },
    check: {
      prompt:
        "A coding team modifies a GPL-3.0 path-planning library, compiles it into a desktop tool, and shares the installer publicly with five neighboring schools. What does GPL-3.0 obligate the team to do?",
      choices: [
        "Pay per-install licensing royalties to the original library author for each school",
        "Keep their modifications private so neighboring schools cannot alter the path tool",
        "Share modified combined source under GPL-3.0 with license and change notices",
      ],
      correct: 2,
    },
    reteach:
      "Treat a library license check like matching electrical plug types before wiring hardware: check what your project plans to do (open or closed source, free or paid, modified or unmodified) against the license table row by row. MIT and Apache-2.0 say 'credit us and keep our notice, then distribute freely.' GPL-3.0 says 'you may modify and even sell this, provided anyone who receives your program gets the same source freedoms under GPL-3.0.' CC BY-NC forbids commercial exchange, and a missing LICENSE file means stop and ask permission.",
    transfer: {
      setting: "Indie web studio",
      prompt:
        "An independent developer comparing two charting repositories finds Repo A carries an MIT LICENSE file while Repo B is publicly visible on a code host with no LICENSE file at all. Which repository is legally reusable without contacting the author?",
      choices: [
        "Repo A because MIT grants reuse explicitly while Repo B stays under full copyright",
        "Repo B because omitting a license file automatically moves public code to public domain",
        "Neither repository because permissive licenses expire after twelve months without renewal",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student team plans to publish a free, open-source accessibility study app under GPL-3.0 using three dependencies: chart-core (MIT), icon-set (CC BY 4.0), and speech-helper (GPL-3.0). How should the team evaluate this dependency manifest?",
      choices: [
        "Incompatible because MIT libraries cannot be linked inside any GPL-3.0 codebase",
        "Compatible with zero notices required because all three packages cost nothing",
        "Compatible if MIT and CC BY 4.0 credits stay intact and combined source uses GPL-3.0",
      ],
      correct: 2,
      rubric: {
        what: "evaluating software and media licenses against concrete project distribution and modification plans",
        notYet:
          "Assumes any publicly visible or zero-cost code can be reused freely without checking attribution, commercial, or copyleft terms.",
        partly:
          "Identifies attribution requirements accurately yet confuses permissive terms with copyleft or non-commercial restrictions.",
        yes: "Evaluates each dependency license against commercial, closed-source, and copyleft obligations accurately and identifies exact compliance steps.",
      },
    },
  },

  "csta.3a-ap-21": {
    materials:
      "WCAG contrast-checker cards, keyboard-only navigation checklists, and semantic HTML audit strips",
    stimulus:
      "Lab Equipment Checkout Web App — Accessibility Audit Log\nIssue 1: Availability shown solely by 8px red or green circles with no text.\nIssue 2: \"Reserve\" control built as a clickable <div> (no keyboard focus or Enter key).\nIssue 3: Instruction text uses #9A9A9A on #FFFFFF (contrast ratio 2.8:1; WCAG AA requires >= 4.5:1).\nIssue 4: Input field relies only on placeholder=\"Student ID\" with no <label> element.",
    teach:
      "Making a computational artifact accessible means systematically finding real barriers people encounter—visual, motor, auditory, or cognitive—and testing concrete technical fixes against recognized standards such as WCAG AA. In the Lab Equipment Checkout audit, four common defects lock out real users: color-only status dots exclude people with red-green color vision deficiency and screen-reader users; clickable <div> tags skip keyboard Tab focus; 2.8:1 gray text washes out in glare or low vision; and placeholder-only inputs vanish the moment typing begins. Refining semantic structure, contrast, and keyboard flow improves usability for everyone.",
    guided: {
      prompt:
        "Which code refinement removes Issue 1 from the Lab Equipment Checkout app for both red-green color-vision-deficient users and screen-reader users?",
      choices: [
        "Enlarge each status circle from 8px to 16px while keeping red and green hues only",
        "Pair color with a distinct icon and text label like \"Available\" or \"Checked Out\"",
        "Swap red and green circles for orange and yellow dots without visible text labels",
      ],
      correct: 1,
      hint: "Accessible status indicators never rely on hue alone; both visual shape/text and assistive-tech text should convey state.",
    },
    practice: {
      prompt:
        "Why does replacing a clickable <div onClick=...> with a native HTML <button> element eliminate multiple accessibility barriers simultaneously?",
      choices: [
        "Native <button> elements automatically translate interface labels into every spoken language",
        "Native <button> elements bypass browser CSS rules so text contrast always hits 21:1",
        "Native <button> elements provide Tab focus, Enter/Space activation, and screen-reader role",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each accessibility refinement on the left to the specific user barrier it removes on the right.",
      pairs: [
        ["Darkening body text from 2.8:1 to 7.1:1 contrast", "Makes instructions legible for low-vision readers and bright-room glare"],
        ["Binding an explicit <label for=\"sid\"> to the input", "Keeps field identity visible while typing and readable by screen readers"],
        ["Maintaining visible focus rings and logical Tab order", "Allows keyboard and switch users to track and trigger every control"],
        ["Adding synchronized captions and text transcripts", "Ensures deaf and hard-of-hearing learners access audio tutorial content"],
      ],
    },
    check: {
      prompt:
        "After adding keyboard support to a confirmation modal dialog, a developer runs a keyboard-only test. What focus behavior verifies the dialog is accessible rather than creating a new barrier?",
      choices: [
        "Focus enters the dialog, stays inside while open, and returns to the opener on Escape",
        "Focus remains behind the dimmed modal backdrop so page links stay reachable by Tab",
        "Focus rings are hidden via outline: none so the dialog matches the visual design mockup",
      ],
      correct: 0,
    },
    reteach:
      "Run a quick three-minute audit on any web project using two simple checks: unplug the mouse and switch the screen to grayscale. Without a mouse, any clickable <div> immediately stalls your Tab key—swapping it for a real <button> fixes focus and activation right away. In grayscale, red and green dots look identical—adding clear words like Available and Checked Out plus crisp icon shapes makes status unmistakable. Finally, verify text contrast reaches at least 4.5:1 and pair every input with a permanent <label>.",
    transfer: {
      setting: "Municipal park trail map",
      prompt:
        "An interactive city park map currently marks trail difficulty solely with thin green, blue, and black lines and reveals elevation details only on mouse hover. Which combined refinement removes those barriers?",
      choices: [
        "Thickening the colored trail lines slightly while keeping mouse-hover elevation tooltips",
        "Adding dash styles, text labels, keyboard trail buttons, and a structured summary table",
        "Exporting the entire park map as one static PNG graphic without alternative text descriptions",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A team reviews four proposed edits for an accessible classroom quiz app. Which edit removes a genuine user barrier without introducing a new accessibility regression?",
      choices: [
        "Adding text badges, 6.2:1 contrast, visible focus rings, and a user-controlled Next button",
        "Removing keyboard focus outlines and shrinking touch buttons to fit more items on screen",
        "Replacing text labels with unlabeled icons while keeping muted 3.1:1 contrast throughout",
      ],
      correct: 0,
      rubric: {
        what: "auditing computational artifacts for concrete usability and WCAG accessibility barriers and verifying targeted fixes",
        notYet:
          "Focuses strictly on cosmetic styling or removes visual cues such as focus outlines that assistive and keyboard users depend on.",
        partly:
          "Identifies one surface issue such as color contrast yet overlooks keyboard navigation, semantic labels, or focus management.",
        yes: "Diagnoses multi-modal accessibility barriers accurately and selects semantic, contrast, and keyboard refinements validated by real task testing.",
      },
    },
  },

  "csta.3a-ap-22": {
    materials:
      "Git branch-flow cards, pull-request review checklists, and team-role task board strips",
    stimulus:
      "Grade 9 Transit Tracker — Repository & Team Snapshot\nProtected branch: main (requires 1 peer review + passing test suite)\n- Branch feat/route-filter (Frontend Lead): edited ui.js lines 40–55\n- Branch fix/stop-format (Data Lead): edited ui.js lines 44–52 -> MERGED into main\n- Issue #14 (QA Lead): Add keyboard shortcuts [blocked by Issue #11]\n- Conflict marker snippet in ui.js:\n  <<<<<<< HEAD\n  const label = formatStop(stop, { short: true });\n  =======\n  const label = formatStop(stop) + routeTag(route);\n  >>>>>>> feat/route-filter",
    teach:
      "Coordinating a multi-person software build requires shared tools and clear team roles so teammates can work in parallel without overwriting one another's progress. Using feature branches keeps unfinished work isolated from the stable main branch, while pull requests pair automated test runs with peer review before integration. When two teammates edit overlapping lines—as happened in ui.js lines 44–52—Git flags a merge conflict instead of silently guessing which line wins. Resolving conflicts responsibly means reading both branches' intent, combining both fixes carefully, and re-running the test suite before merging.",
    guided: {
      prompt:
        "When the Frontend Lead opens a pull request for feat/route-filter and Git flags the conflict shown in ui.js, what is the strongest collaborative resolution?",
      choices: [
        "Force-push feat/route-filter directly over main to erase the earlier stop-format merge",
        "Delete the feat/route-filter branch and ask the Data Lead never to edit ui.js again",
        "Merge main into feat/route-filter, combine both edits with the Data Lead, and test",
      ],
      correct: 2,
      hint: "Preserve both teammates' work—short stop formatting from HEAD and the routeTag suffix from the feature branch.",
    },
    practice: {
      prompt:
        "Why do engineering teams protect the main branch with pull-request reviews and automated test checks rather than letting every team member push edits directly to main?",
      choices: [
        "Protection isolates work on branches so broken code never blocks teammates or releases",
        "Direct pushes to main are disabled automatically whenever a repo holds over two files",
        "Pull requests eliminate the need to run unit tests or document module interfaces cleanly",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each collaborative development practice on the left to the specific team-coordination problem it prevents on the right.",
      pairs: [
        ["Dedicated feature branches", "Prevents unfinished experimental code from destabilizing teammates' builds"],
        ["Pull-request peer review", "Catches logic flaws and shares module knowledge across team roles"],
        ["Issue board with explicit dependencies", "Surfaces blocked tasks like Issue #14 before work starts out of sequence"],
        ["Descriptive atomic commit messages", "Lets anyone trace why a line changed and roll back one bug cleanly"],
      ],
    },
    check: {
      prompt:
        "During a code review on a shared calculator library, a reviewer spots a conflict marker block left inside pricing.js: <<<<<<< HEAD (fixes tax rounding) and >>>>>>> feat/exemptions (adds tax-exempt flag). What happens if a teammate blindly selects \"Accept Current (HEAD)\"?",
      choices: [
        "Git automatically preserves both the rounding fix and the tax-exempt flag anyway",
        "The tax-exempt flag from feat/exemptions is discarded, breaking checkout tests",
        "Both conflicting blocks run twice in sequence, creating an endless runtime loop",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Git repository like a shared laboratory notebook where each teammate works on a clean draft sheet (feature branch) before pasting verified results into the master binder (main). When two teammates edit the same paragraph, Git places both versions side by side between <<<<<<< and >>>>>>> markers so nothing is silently lost. Read HEAD's contribution (the short stop format option) and the incoming branch's contribution (adding routeTag), write one unified line that keeps both behaviors, remove the markers, and run every test to confirm both features pass together.",
    transfer: {
      setting: "Cross-school hackathon build",
      prompt:
        "Four students from two schools have one weekend to build a neighborhood pantry finder—two on the web interface and two on the inventory API. Which collaborative setup lets both pairs work simultaneously without blocking each other?",
      choices: [
        "Wait for the API pair to complete every backend endpoint before the web pair begins coding",
        "Email a shared ZIP archive every evening so only one programmer modifies files at a time",
        "Agree on a JSON API contract early, build UI against mock fixtures, and merge small PRs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two nights before a capstone demo, a team discovers two members independently wrote conflicting date-parsing utilities because neither tracked tasks on the shared board or merged for two weeks. Which workflow change best prevents this integration failure?",
      choices: [
        "Assigning one student to author every module alone while teammates observe quietly",
        "Assigning module owners on the issue board, sharing signatures, and merging PRs early",
        "Disabling automated tests during demo week so conflicting branches merge without flags",
      ],
      correct: 1,
      rubric: {
        what: "coordinating multi-role software builds using version control, pull requests, issue tracking, and careful conflict resolution",
        notYet:
          "Overwrites teammates' commits blindly or skips shared task tracking and testing during integration.",
        partly:
          "Uses branches and issue boards accurately yet struggles to combine overlapping edits cleanly during merge conflicts.",
        yes: "Coordinates team roles via branches, explicit interfaces, and frequent reviewed PRs while resolving merge conflicts without losing either feature.",
      },
    },
  },

  "csta.3a-ap-23": {
    materials:
      "Architecture Decision Record (ADR) templates, data-flow diagram cards, and API docstring rubrics",
    stimulus:
      "ADR-004: Local JSON Export + Optional Sync for Field Biology Logger\nContext: Students collect stream pH and temperature at rural parks with no cellular reception.\nDecision: Store measurements locally in structured JSON with one-tap CSV/JSON export and optional upload on campus Wi-Fi.\nAlternatives Considered:\n  1. Always-online SQL database (rejected: crashes or loses entries offline).\n  2. Unstructured free-text notes (rejected: prevents automated graphing).\nConsequences: Requires local conflict checks if two devices upload the same site ID.",
    teach:
      "Code tells another developer what a program currently executes, whereas design documentation explains why the architecture looks that way, which alternatives were weighed, and what consequences follow. Formats such as Architecture Decision Records (ADRs), sequence diagrams, and clear API contracts turn private mental context into a durable team asset. Notice how ADR-004 captures the offline rural-park constraint alongside two rejected alternatives and an honest downstream consequence. Six months later, a new maintainer reading ADR-004 will not accidentally reintroduce an always-online database that breaks in the field.",
    guided: {
      prompt:
        "Next semester, a new team member suggests replacing the Field Biology Logger's local JSON storage with a live always-online database. Which parts of ADR-004 immediately explain why that change would break field use?",
      choices: [
        "Context and Alternatives Considered, explaining offline parks and why live SQL was rejected",
        "The Consequences section alone because it prints every JavaScript line in the sync module",
        "The ADR title alone because JSON data files are never compatible with SQL databases",
      ],
      correct: 0,
      hint: "Look for where ADR-004 records the environmental constraint and the already-evaluated option.",
    },
    practice: {
      prompt:
        "Compare two inline comments in a library-printing module: Comment A reads \"count = count + 1 // add 1 to count\" and Comment B reads \"page = idx + 1 // district PDF header API uses 1-based page numbers\". Why is Comment B stronger design documentation?",
      choices: [
        "Comment B is shorter and hides variable identifiers from future maintainers",
        "Comment B explains the external constraint rather than restating obvious syntax",
        "Comment B automatically converts zero-based lists into one-based indices at runtime",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each documentation artifact on the left to the key engineering question it answers for another person.",
      pairs: [
        ["Architecture Decision Record (ADR)", "What major design option was chosen, what else was weighed, and why?"],
        ["Data-flow or sequence diagram", "How do requests and payloads move across modules step by step?"],
        ["Function contract / API docstring", "What parameter types, preconditions, and return values does this procedure expect?"],
        ["Repository README and runbook", "How does a newcomer install dependencies, run tests, and launch the project?"],
      ],
    },
    check: {
      prompt:
        "A student writes the following design note for a capstone project: \"We decided to store scores in SQLite because our team liked it.\" Which critical elements of a useful design record are missing?",
      choices: [
        "The developers' preferred code editors, keyboard shortcuts, and screen themes",
        "A verbatim copy of every SQL query executed throughout the entire application",
        "System constraints, evaluated storage alternatives, tradeoffs, and consequences",
      ],
      correct: 2,
    },
    reteach:
      "Write every design decision record for a capable teammate arriving six months after you graduate. Walk through four short prompts in order: (1) Context—what real constraint forced a choice? (2) Alternatives—which two or three realistic designs did we compare? (3) Decision & Rationale—which option won and why did it fit the constraints best? (4) Consequences—what new work or limitation does this choice create? Pairing that one-page record with a clean data-flow diagram lets another builder follow and safely extend your work without guessing.",
    transfer: {
      setting: "Robotics season handoff",
      prompt:
        "Outgoing robotics programmers must hand off their autonomous drivetrain code to incoming ninth graders next fall. Which documentation package makes calibration easiest for the new team to follow?",
      choices: [
        "A data-flow diagram, an ADR comparing PID vs. timed drives, and a calibration README",
        "A raw folder of twenty unnamed source files with a note saying \"read the code closely\"",
        "A celebratory slideshow of competition photos with no diagrams, ranges, or setup steps",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A team chooses WebSockets over 5-second HTTP polling for a live robotics scoreboard. Which candidate ADR entry best documents that design decision for future maintainers?",
      choices: [
        "\"We picked WebSockets over polling because polling felt old and WebSockets looked more modern during our demo test.\"",
        "\"Context: 200 gym users need live updates on tight Wi-Fi. Chose WebSockets over polling; requires roam-reconnect logic.\"",
        "\"WebSockets were installed using npm install ws on Tuesday afternoon right before our fourth-period programming class.\"",
      ],
      correct: 1,
      rubric: {
        what: "documenting software design decisions with clear context, alternatives, rationale, and downstream consequences",
        notYet:
          "Records only personal preference or literal line-by-line syntax summaries without stating constraints or alternatives.",
        partly:
          "States what design was selected and gives one reason yet omits evaluated alternatives or resulting consequences.",
        yes: "Produces structured design records and diagrams linking real constraints, compared alternatives, explicit rationale, and operational consequences.",
      },
    },
  },

  // =========================================================================
  // COMPUTING SYSTEMS (3 skills)
  // =========================================================================

  "csta.3a-cs-01": {
    materials:
      "embedded-system teardown cards, abstraction-layer stack strips, and everyday device diagrams",
    stimulus:
      "Contactless Transit Fare Gate — Abstraction Stack\n[Visible User Surface]\n  Action: Tap transit card -> Green arrow lights up, turnstile unlocks.\n[Hidden Embedded Implementation]\n  1. 13.56 MHz RFID reader field powers the passive chip inside the card.\n  2. Cryptographic challenge-response verifies the card token is authentic.\n  3. Embedded controller validates pass expiration / fare balance against local cache.\n  4. Relay energizes electromechanical solenoid to release turnstile latch.\n  5. Encrypted tap log queues in flash memory for nightly reconciliation.",
    teach:
      "Everyday objects—transit gates, smart thermostats, anti-lock car brakes, and digital microwaves—contain embedded computing systems wrapped behind intentionally simple controls. Abstraction separates what a device lets a person do (tap a card, set 20°C, press Start) from the intricate hardware and firmware steps executing beneath the surface. Hiding RF power transfer, cryptographic verification, and solenoid relays reduces user cognitive load, protects safety-critical firmware from tampering, and allows engineers to upgrade internal chips without retraining riders. Understanding hidden layers also helps you diagnose failures when physical constraints leak through the simple interface.",
    guided: {
      prompt:
        "Why does the Contactless Transit Fare Gate expose only a card pad and green/red indicator while encapsulating RF modulation, token cryptography, and solenoid relays underneath?",
      choices: [
        "Because transit turnstiles lack sufficient wall power to illuminate multi-line status screens",
        "Because abstraction simplifies rider action and lets engineers upgrade hardware cleanly",
        "Because RFID chips automatically mask their voltage readings from every repair technician",
      ],
      correct: 1,
      hint: "Consider both the rider's daily interaction and the engineers' ability to maintain or upgrade internals safely.",
    },
    practice: {
      prompt:
        "A commuter taps a wallet holding both a transit card and a school ID badge, and the fare gate displays \"Card Collision — Tap One Card.\" What concept does this everyday error illustrate?",
      choices: [
        "Complete absence of any embedded software running inside the fare gate enclosure",
        "Intentional erasure of the commuter's transit balance during simultaneous taps",
        "A leaky abstraction where RF signal collision surfaces through the simple tap UI",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each simple everyday control on the left to the hidden embedded computing sequence operating behind it on the right.",
      pairs: [
        ["Setting a smart thermostat dial to 20°C", "Reads thermistor voltage, converts via ADC, and toggles furnace relay with hysteresis"],
        ["Tapping a contactless bus pass", "Powers passive RFID chip, authenticates token, checks fare rules, and logs trip"],
        ["Pressing pedestrian crosswalk button", "Registers debounced switch input into traffic controller timing state machine"],
        ["Pressing \"Auto-Defrost\" on a microwave", "Cycles magnetron power duty ratios over timed stages based on entered weight"],
      ],
    },
    check: {
      prompt:
        "A school greenhouse displays a single wall toggle labeled \"Auto-Vent: ON.\" Which hidden sequence accurately traces how the embedded system opens the roof vent when midday temperature climbs?",
      choices: [
        "Sensor voltage -> ADC reading -> controller threshold check -> motor driver opens vent",
        "Wall toggle directly pushes the roof hatch open through a mechanical steel lever arm",
        "Controller emails a weather site and waits for a manual reply before checking room air",
      ],
      correct: 0,
    },
    reteach:
      "Draw a horizontal line across a sheet of paper: write \"What the User Sees\" above the line and \"Hidden Steps Underneath\" below it. Above the line for a transit gate sits a single verb: Tap card. Below the line sit five distinct engineering jobs: powering the chip via radio field, checking cryptographic identity, verifying fare balance, firing a mechanical latch relay, and saving an audit log. Abstraction draws that dividing line cleanly so riders never need RF engineering knowledge—and when a card collision happens, you know exactly which layer below the line needs attention.",
    transfer: {
      setting: "Hospital infusion pump",
      prompt:
        "A hospital smart infusion pump gives nurses a streamlined dosage-rate interface while hiding stepper-motor pulse timing, air-bubble ultrasonic detectors, and hard dosage safety bounds in certified firmware. Why is this abstraction vital?",
      choices: [
        "It prevents bedside clinicians from checking which medication flow rate is running",
        "It eliminates the need to calibrate or inspect hospital pumps after factory testing",
        "It keeps controls clear while certified firmware enforces delivery and safety bounds",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "When a driver taps \"+1 mph\" on a car's steering-wheel cruise control, which statement accurately separates the user-facing abstraction from the hidden embedded implementation?",
      choices: [
        "The button exposes a simple target-speed step while hiding wheel pulses, PID control, and throttle messages",
        "The steering button connects straight to the fuel injector by cable while the dashboard runs a separate timer",
        "Both the button press and the engine throttle loop are user abstractions because drivers see the speedometer",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing user-facing interfaces from hidden embedded sensing, computation, and actuation layers",
        notYet:
          "Describes everyday controls as direct mechanical actions without identifying underlying sensing, processing, or actuation layers.",
        partly:
          "Names one hidden component such as a sensor or chip yet omits how firmware logic connects inputs to physical outputs.",
        yes: "Cleanly separates user-facing abstractions from hidden embedded sensing, control logic, and actuation layers, and explains why encapsulation matters.",
      },
    },
  },

  "csta.3a-cs-02": {
    materials:
      "four-layer stack cards (Application, OS Kernel, Driver, Hardware) and request-trace arrows",
    stimulus:
      "Layered Request Trace — Saving notes.txt to an NVMe SSD\nLayer 4 (Application): Text Editor calls OS file API: writeFile(\"notes.txt\", bytes)\nLayer 3 (System Software / OS Kernel): Verifies user write permissions, maps filename to logical storage blocks, buffers bytes in RAM\nLayer 2 (Device Driver): Translates generic OS block-write commands into NVMe controller register queues\nLayer 1 (Hardware): SSD controller programs electrical charges into NAND flash cells and raises a completion interrupt",
    teach:
      "Modern computing systems organize complexity into stacked layers—application software at the top, operating system (system software) in the middle, device drivers below it, and physical hardware at the base. Each layer speaks only to its immediate neighbors through well-defined interfaces. When a text editor saves notes.txt, it never manipulates flash-memory voltages directly; instead, it issues a high-level system call to the OS kernel. The kernel enforces security permissions and schedules shared resources across all running programs, while device drivers translate generic OS requests into hardware-specific commands so one application runs unchanged across thousands of hardware models.",
    guided: {
      prompt:
        "Why does the Text Editor call an Operating System file API (writeFile) rather than sending electrical signals directly to the SSD's flash memory cells?",
      choices: [
        "Because text editors cannot format binary byte arrays exceeding one single kilobyte",
        "Because SSD controllers reject file writes requested by any user-installed text app",
        "Because the OS enforces permissions, isolates apps, and abstracts drives via drivers",
      ],
      correct: 2,
      hint: "Think about security isolation between running apps and hardware portability across different drives.",
    },
    practice: {
      prompt:
        "A school upgrades a workstation from a spinning SATA hard drive to an NVMe solid-state drive. Which layers must adapt to the new storage protocol while allowing the existing Text Editor application to keep working without recompilation?",
      choices: [
        "The storage driver and controller change while the OS file API keeps apps unchanged",
        "Every installed application must be rewritten line by line while the SATA driver stays",
        "Only the Text Editor font menu updates because the kernel writes NAND flash directly",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each system layer on the left to the distinct responsibility it handles during a program's execution.",
      pairs: [
        ["Application software", "Presents user workflows and invokes high-level OS APIs for files, graphics, or audio"],
        ["Operating system kernel", "Enforces permissions, schedules CPU time, and manages virtual memory across processes"],
        ["Device driver", "Translates generic OS I/O commands into model-specific hardware controller instructions"],
        ["Physical hardware", "Executes machine instructions, stores charges or magnetic bits, and signals interrupts"],
      ],
    },
    check: {
      prompt:
        "A student opens three heavy simulations simultaneously that together request more memory than the laptop's physical RAM chips hold. Which layer mediates memory isolation and paging so one app cannot overwrite another app's variables?",
      choices: [
        "The web browser HTML parser assigns physical silicon RAM slots to open tabs directly",
        "The OS virtual-memory manager isolates address spaces and swaps inactive pages safely",
        "The monitor firmware splits motherboard RAM evenly across visible desktop app windows",
      ],
      correct: 1,
    },
    reteach:
      "Picture ordering a book through a library desk instead of climbing into the automated warehouse racks yourself. You (Application) hand a simple title slip to the librarian (OS Kernel). The librarian checks your library card (permissions), looks up the shelf zone (file system), and passes an aisle code to the robotic cart operator (Device Driver), who knows the exact motor commands for the physical shelving unit (Hardware). If the library upgrades to a new model of shelving robot tomorrow, only the driver changes—your title slip works identically.",
    transfer: {
      setting: "Video call microphone check",
      prompt:
        "During a remote robotics meeting, a student unmutes their USB microphone inside a video-conferencing app. Which downward path accurately traces how the recording request reaches the hardware?",
      choices: [
        "USB microphone hardware -> Text Editor API -> BIOS settings -> Video conferencing app",
        "Video App -> OS audio service and permission check -> USB driver -> Microphone ADC",
        "Video App -> Direct USB copper voltage pins -> OS wallpaper daemon -> Microphone chip",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student runs a Python script under a standard non-admin account that tries to overwrite /etc/system_config, and the request is rejected with \"Permission Denied.\" At which layer was that request blocked, and why?",
      choices: [
        "At the physical SSD layer because flash memory cells parse incoming Python statements",
        "At the device driver layer because storage drivers verify user login cookies directly",
        "At the OS kernel during the write system call, before the driver touches disk blocks",
      ],
      correct: 2,
      rubric: {
        what: "tracing requests across application, operating system, driver, and hardware layers and comparing each layer's role",
        notYet:
          "Blurs application code with hardware execution or reverses the order of operating system and driver interactions.",
        partly:
          "Lists the four system layers in order yet misassigns permission enforcement or hardware-protocol translation to the wrong layer.",
        yes: "Traces requests accurately across application, OS kernel, driver, and hardware layers and explains how clean boundaries support security and portability.",
      },
    },
  },

  "csta.3a-cs-03": {
    materials:
      "troubleshooting decision-tree cards, signal-chain half-split strips, and safe-runbook checklists",
    stimulus:
      "Classroom Projector \"No Signal\" — Systematic Troubleshooting Guide\n1. Observe & Verify: Confirm projector power LED is solid green and input is set to HDMI-1.\n2. Check Software State: Verify laptop display mode is Mirror or Extend (not Internal Only).\n3. Single-Variable Swap: Replace ONLY the HDMI cable with a known-good spare (same laptop, same port).\n4. Isolate Endpoint: If still dark, attach a known-good test laptop using the known-good cable.\nSafety Note: Never pull the projector AC cord while the lamp cooling fan is still spinning.",
    teach:
      "A strong troubleshooting guide turns guesswork into a repeatable decision tree that any colleague can execute safely without worsening the problem. Effective runbooks follow disciplined principles: observe and reproduce the exact symptom first, verify non-destructive configuration settings before opening hardware, isolate the fault by changing only one variable at a time, and use half-split (divide-and-conquer) checks along multi-stage pipelines. Including explicit safety and data-preservation warnings prevents well-meaning helpers from pulling power on hot projector lamps or wiping user files before diagnosing a loose cable.",
    guided: {
      prompt:
        "In Step 3 of the Classroom Projector guide, why must the helper replace ONLY the HDMI cable while keeping the same laptop and same projector HDMI-1 port?",
      choices: [
        "Changing one variable isolates the cable; swapping three parts hides what broke",
        "Projector HDMI ports lock permanently if two laptops connect in one class period",
        "HDMI cables can only pass video signals after resetting the laptop OS completely",
      ],
      correct: 0,
      hint: "Think about controlled experiments: if you change three parts at once and video returns, which part actually fixed it?",
    },
    practice: {
      prompt:
        "An auditorium audio chain runs through 8 components in series: mic -> mic cable -> stage box -> snake -> mixer -> equalizer -> amplifier -> speakers, and no sound comes out. Why is checking the mixer's input meter first (the midpoint) smarter than testing from mic outward one piece at a time?",
      choices: [
        "Audio mixers are always the single stage in a sound system capable of malfunctioning",
        "A midpoint meter check splits the 8-stage chain in half, isolating the faulty half",
        "Checking the mixer meter automatically tightens loose stage plugs across both ends",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each troubleshooting strategy on the left to the concrete runbook step demonstrating it on the right.",
      pairs: [
        ["Reproduce and check simplest state", "Confirm power LED status and active HDMI input source before touching cables"],
        ["Single-variable substitution", "Swap only the suspected cable with a known-good spare while holding all else steady"],
        ["Divide-and-conquer half-split", "Inspect signal meter halfway along an 8-stage chain to eliminate four stages in one test"],
        ["Safe non-destructive warning", "Wait for projector cooling fan shutdown before disconnecting mains power"],
      ],
    },
    check: {
      prompt:
        "One lab desktop displays \"Site can't be reached\" in its browser while neighboring lab PCs browse normally. Which ordered diagnostic sequence narrows the fault most safely and informatively?",
      choices: [
        "Format the desktop hard drive and reinstall the full operating system before testing",
        "Swap out the school's core fiber router while every neighboring lab PC stays online",
        "Check link light -> ping loopback -> ping gateway -> test IP vs. DNS step by step",
      ],
      correct: 2,
    },
    reteach:
      "Good troubleshooting mirrors binary search on a physical system. Never start with drastic irreversible actions like wiping a drive or unplugging a whole rack, and never alter three things simultaneously. Write each step in your guide as an IF/THEN branch: 'Swap in known-good cable. IF picture appears -> label original cable faulty and stop. ELSE -> keep known-good cable and swap laptop to test the port.' Every check should split the remaining possibilities cleanly so even a brand-new student technician reaches the root cause safely.",
    transfer: {
      setting: "Robotics competition pit crew",
      prompt:
        "A robotics team writes a pit-crew guide for when their autonomous line-follower stops detecting black tape on the field. Which sequence gives another teammate the clearest, safest fault-isolation path?",
      choices: [
        "Rewrite the PID steering loop immediately while changing the battery and swapping all four motors",
        "Verify battery -> read raw sensor telemetry -> check wiring over tape -> swap spare calibrated sensor",
        "Skip reading sensor console values and reboot the driver-station laptop repeatedly before kickoff",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A draft help-desk guide for \"Wi-Fi won't connect on classroom tablet\" says: \"Step 1: Factory-reset the tablet, change the router channel, and turn off Wi-Fi security all at once.\" Which revised troubleshooting path corrects these flaws?",
      choices: [
        "Confirm if other devices connect -> check Airplane Mode and credentials -> forget and rejoin safely",
        "Disable campus Wi-Fi encryption permanently -> factory-reset every tablet in the cart simultaneously",
        "Unplug the classroom ceiling switch -> replace the tablet glass screen before checking radio settings",
      ],
      correct: 0,
      rubric: {
        what: "authoring safe, single-variable, divide-and-conquer troubleshooting guides others can follow reliably",
        notYet:
          "Suggests destructive resets first or changes multiple components simultaneously so the true fault remains hidden.",
        partly:
          "Orders a few plausible checks yet omits clear branching outcomes, single-variable control, or safety precautions.",
        yes: "Designs clear, non-destructive troubleshooting trees using scope checks, half-split isolation, and single-variable tests with explicit safety notes.",
      },
    },
  },

  // =========================================================================
  // DATA & ANALYSIS (4 skills)
  // =========================================================================

  "csta.3a-da-09": {
    materials:
      "8-bit binary place-value strips (128..1), hex-nibble lookup tables, ASCII charts, and RGB grid cards",
    stimulus:
      "Bit Representation Reference Card\n- 8-bit Unsigned Place Values: 128  64  32  16  8  4  2  1\n- Hex Nibbles (4 bits each): 0–9, A=10, B=11, C=12, D=13, E=14, F=15\n- ASCII Anchor: 'A' = 65 (01000001), 'B' = 66, ..., 'a' = 97 (01100001)\n- 24-bit RGB Color: #RRGGBB (1 byte per channel, 0x00 = 0 to 0xFF = 255)\n- Worked Byte 01000101 -> Unsigned int: 64 + 4 + 1 = 69 | Hex: 0x45 | ASCII: 'E'",
    teach:
      "Inside memory and storage, every number, character, color, and sound exists purely as sequences of bits (0s and 1s); meaning comes entirely from the encoding scheme a program applies when reading those bits. The single byte 01000101 represents the unsigned integer 69, the compact two-digit hexadecimal code 0x45 (splitting into nibbles 0100 = 4 and 0101 = 5), or the uppercase ASCII letter 'E' (four steps past 'A' = 65). Likewise, digital images pack pixel intensities into fixed bit widths—such as 4 bits per grayscale pixel or 24 bits per RGB pixel—plus header metadata describing width and height.",
    guided: {
      prompt:
        "Using the Bit Representation Reference Card, decode the 8-bit pattern 01001010 both as an unsigned decimal integer and as an uppercase ASCII character.",
      choices: [
        "Unsigned integer 72 and ASCII character 'H'",
        "Unsigned integer 74 and ASCII character 'J'",
        "Unsigned integer 82 and ASCII character 'R'",
      ],
      correct: 1,
      hint: "Add the active place values (64 + 8 + 2), then count forward from 'A' = 65.",
    },
    practice: {
      prompt:
        "Convert the unsigned decimal integer 173 into its exact 8-bit binary string and two-digit hexadecimal code.",
      choices: [
        "Binary 10101011 and hexadecimal 0xAB",
        "Binary 11001101 and hexadecimal 0xCD",
        "Binary 10101101 and hexadecimal 0xAD",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each bit or hex specification on the left to its exact decoded meaning under the stated encoding on the right.",
      pairs: [
        ["01000011 read as ASCII text", "Uppercase letter 'C' (decimal code 67)"],
        ["0xFF0080 read as 24-bit RGB", "Red 255, Green 0, Blue 128"],
        ["11010100 read as 8-bit unsigned", "Decimal integer 212 (128 + 64 + 16 + 4)"],
        ["4x4 grid at 1 bit per pixel", "16 monochrome pixel bits occupying 2 bytes"],
      ],
    },
    check: {
      prompt:
        "An uncompressed grayscale icon measures 16 by 16 pixels, uses 4 bits per pixel (16 gray levels), and includes a 12-byte metadata header. What is the exact total file size in bytes?",
      choices: [
        "140 bytes because 256 * 4 = 1,024 bits (128 bytes) plus 12 header bytes",
        "268 bytes because 256 pixels take 1 full byte each plus 12 header bytes",
        "1,036 bytes because 1,024 pixel bits are added straight to 12 header bytes",
      ],
      correct: 0,
    },
    reteach:
      "Always write the eight column weights 128, 64, 32, 16, 8, 4, 2, 1 directly above any byte before converting. To encode 173 into binary, subtract the largest weight that fits at each step: 173 - 128 = 45 (1), skip 64 (0), 45 - 32 = 13 (1), skip 16 (0), 13 - 8 = 5 (1), 5 - 4 = 1 (1), skip 2 (0), 1 - 1 = 0 (1), yielding 10101101. Split that byte right down the middle into two 4-bit nibbles—1010 (10 = A) and 1101 (13 = D)—to get 0xAD immediately without redoing division.",
    transfer: {
      setting: "Web graphics stylesheet",
      prompt:
        "A web designer specifies a banner background color as 24-bit RGB hex #20B0FF. What exact decimal Red, Green, and Blue channel values (0–255) does the display driver decode?",
      choices: [
        "Red = 32, Green = 176, Blue = 255",
        "Red = 20, Green = 110, Blue = 255",
        "Red = 32, Green = 192, Blue = 240",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A hex inspector displays the two-byte sequence 0x48 0x69. Why does a text editor render those bytes as \"Hi\" while a 16-bit big-endian unsigned integer viewer displays 18,537?",
      choices: [
        "The text editor compresses both bytes by dropping the upper 4-bit nibble of each letter",
        "The two viewers inspect separate hidden parity flags stored outside the 16-bit sequence",
        "Encoding defines meaning: ASCII maps 0x48/0x69 to 'H'/'i', while uint16 gives 72*256+105",
      ],
      correct: 2,
      rubric: {
        what: "translating accurately between binary, hexadecimal, decimal, ASCII, and bitmap/RGB image encodings",
        notYet:
          "Confuses decimal digits with hexadecimal nibbles or adds bits and bytes without converting by 8 bits per byte.",
        partly:
          "Converts single-byte integers accurately yet slips on nibble hex conversion, ASCII offsets, or multi-byte image/integer calculations.",
        yes: "Translates fluently across binary, hex, decimal, ASCII, and pixel encodings and explains how stated encoding rules assign meaning to identical bits.",
      },
    },
  },

  "csta.3a-da-10": {
    materials:
      "schema normalization cards, local-vs-cloud tradeoff matrices, and data-exposure checklists",
    stimulus:
      "School Athletics Equipment & Medical Clearance — Layout & Storage Options\nData Layouts:\n  Layout A (Flat CSV): Each jersey checkout row repeats student name, allergy notes, and coach phone.\n  Layout B (Normalized Tables): Separate Students, Coaches, Equipment, and Checkouts linked by IDs.\nStorage Places:\n  Place 1: Publicly link-shared cloud spreadsheet (no login required).\n  Place 2: Role-restricted encrypted school database with automated daily backups.\n  Place 3: Unbacked-up USB drive kept inside one coach's desk drawer.",
    teach:
      "Choosing how to organize data elements and where to store them involves balancing query convenience, consistency, offline availability, financial cost, and privacy exposure. Flat spreadsheets work cleanly for quick static exports, yet repeating a coach's phone number or student medical note across dozens of rows invites update anomalies when one copy changes and others stay stale. Normalizing related entities into linked tables eliminates redundant edits while letting queries join records cleanly. Storage location carries equally steep stakes: convenient public cloud links expose sensitive records, whereas isolated USB drives risk total loss and block multi-staff access.",
    guided: {
      prompt:
        "Coach Rivera updates her phone number mid-season across 45 active jersey checkouts. Why does Layout B (Normalized Tables) outperform Layout A (Flat CSV) during this update?",
      choices: [
        "Layout B deletes historical checkout rows whenever a coach edits contact details",
        "Layout B encodes phone numbers in binary so contact digits never need updating",
        "Layout B stores her phone once in Coaches, so one edit updates all 45 checkouts",
      ],
      correct: 2,
      hint: "Compare editing one authoritative row in Coaches against hunting through 45 duplicated CSV rows.",
    },
    practice: {
      prompt:
        "Even though Place 1 (publicly link-shared cloud spreadsheet) makes opening medical clearance lists effortless from any phone, why must the athletics department reject it in favor of Place 2?",
      choices: [
        "Medical notes are sensitive and require login, role permissions, and encryption",
        "Cloud spreadsheets hit a strict storage limit after twenty student checkout rows",
        "Encrypted school databases block authorized coaches from reading allergy alerts",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each project requirement on the left to the best-fit data layout and storage choice on the right.",
      pairs: [
        ["Trail-camera biology logger in areas with zero signal", "Local on-device structured JSON/SQLite file with later campus sync"],
        ["Multi-branch library catalog with concurrent checkouts", "Normalized relational database on a backed-up server enforcing transactions"],
        ["User accessibility preferences with optional custom fields", "Nested key-value JSON document stored per user profile"],
        ["Read-only municipal bus timetable for public download", "Compact versioned flat CSV or GTFS archive hosted on a public CDN"],
      ],
    },
    check: {
      prompt:
        "In a normalized school-store database, OrderLines links to Products by productId, yet engineers deliberately copy unitPriceAtPurchase into each OrderLines row. Why is this controlled duplication justified?",
      choices: [
        "Because relational query engines cannot multiply values fetched across joined tables",
        "Because past receipts must preserve exact paid prices if Products.currentPrice changes",
        "Because duplicating every price column across tables eliminates database backup needs",
      ],
      correct: 1,
    },
    reteach:
      "Score every storage and layout decision along four axes: redundancy (will an edit have to be repeated in many places?), concurrency (do several people update records at once?), availability (must it work offline?), and exposure (who could be harmed if the file leaks?). Repeating coach phones in a flat CSV fails redundancy; an unbacked USB drive fails durability and multi-coach access; a public link fails exposure on medical data. A normalized, encrypted, backed-up database with role permissions satisfies all four axes simultaneously.",
    transfer: {
      setting: "Peer tutoring center",
      prompt:
        "A high-school peer tutoring center runs drop-in desks in three different buildings simultaneously, and tutors need live visibility into student session notes without leaking records publicly. Which storage architecture fits best?",
      choices: [
        "Three disconnected local spreadsheets combined manually via USB drive each Friday",
        "A publicly editable web spreadsheet linked on the school homepage for quick entry",
        "A centralized encrypted database with school login and role-scoped tutor access",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two designs are proposed for a student fitness-tracker app collecting minute-by-minute heart rate: Design 1 keeps raw granular logs encrypted locally on the student's device and syncs only opt-in weekly step totals to the club leaderboard; Design 2 uploads unencrypted raw heart-rate streams to an ad-funded cloud server. Which evaluation weighs organization and storage tradeoffs soundly?",
      choices: [
        "Design 2 wins because streaming raw heart rates externally extends phone battery life by 90%",
        "Design 1 limits biometric exposure while still powering leaderboards, trading raw sync for privacy",
        "Both designs expose identical risk because weekly step counts reveal minute-by-minute heart rates",
      ],
      correct: 1,
      rubric: {
        what: "evaluating data organization schemas and storage locations across consistency, access, cost, and privacy exposure",
        notYet:
          "Chooses storage purely for convenience without recognizing update anomalies, concurrent access needs, or data-exposure risks.",
        partly:
          "Explains either normalization or storage security accurately yet overlooks offline access, historical snapshots, or backup tradeoffs.",
        yes: "Evaluates flat, nested, and normalized layouts alongside local and cloud storage options using concrete consistency, availability, and exposure tradeoffs.",
      },
    },
  },

  "csta.3a-da-11": {
    materials:
      "interactive chart wireframe cards, scale-integrity checklists, and visual-encoding swatches",
    stimulus:
      "City Commute Mode & Air Quality Explorer (2015–2025) — Dashboard Spec\nControls:\n  - Year Range Slider: 2015 to 2025\n  - Neighborhood Filter: Multi-select dropdown\n  - Metric Toggle: [Total Daily Trips] vs. [Share of Trips (%)]\nVisual Encodings:\n  - X-axis: Year | Y-axis: Selected metric (anchored at 0 for bar views)\n  - Series: Distinct color + unique dash pattern per mode (Bus, Rail, Bike, Car)\n  - Context Marker: Vertical line at 2021 (\"Protected bike lane network opened\")",
    teach:
      "Interactive data visualizations invite readers to test their own hypotheses by filtering subsets, toggling normalizations, and inspecting exact values on demand—provided the interface preserves honest scales and transparent labels throughout every interaction. In the Commute Mode Explorer, switching between raw trip counts and percentage shares prevents large neighborhoods from visually drowning out adoption trends in smaller districts. Anchoring bar charts at zero, pairing line colors with distinct dash patterns, and annotating structural events like the 2021 protected bike lane opening ensure exploration clarifies real-world phenomena rather than fabricating visual illusions.",
    guided: {
      prompt:
        "A city planner wants to compare bicycle adoption between a small lakeside district (8,000 commuters) and downtown (90,000 commuters). Which dashboard control keeps population size from obscuring the adoption rate?",
      choices: [
        "Switching the Metric Toggle from Total Daily Trips to Share of Trips (%)",
        "Narrowing the Year Range Slider to show only 2024 and 2025 totals",
        "Hiding the Rail and Bus lines so only raw Car and Bike counts remain",
      ],
      correct: 0,
      hint: "Raw totals reflect neighborhood size as much as travel behavior; normalize each district to its own commuter base.",
    },
    practice: {
      prompt:
        "Why should an interactive bar chart keep its Y-axis anchored at zero—or display an unmistakable scale break warning—as a reader clicks through different neighborhood filters?",
      choices: [
        "Because modern browsers fail to draw decimals unless zero sits at the bottom edge",
        "Because dynamic Y-axis zooming exaggerates tiny shifts into misleading spikes",
        "Because anchoring the axis at zero guarantees equal bar heights across districts",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each interactive dashboard feature on the left to the analytical need it satisfies on the right.",
      pairs: [
        ["Interactive year range slider", "Focuses inspection on a specific pre- or post-policy time window"],
        ["Raw-count vs. per-capita toggle", "Enables fair rate comparisons across groups with unequal populations"],
        ["Linked brushing across map and plot", "Highlights the same geographic records simultaneously across two views"],
        ["Keyboard-focusable points plus table view", "Gives non-mouse and screen-reader visitors exact underlying measurements"],
      ],
    },
    check: {
      prompt:
        "While exploring a regional transit dashboard, a student switches the region dropdown from \"Metro\" to \"Suburban\" and the chart silently changes from daily trips to monthly trips without updating the Y-axis label. What design flaw occurred?",
      choices: [
        "Excessive luminance contrast between adjacent regional bar colors",
        "Omission of a rotating three-dimensional pie chart viewing toggle",
        "Broken unit integrity misleading readers across incompatible scales",
      ],
      correct: 2,
    },
    reteach:
      "Test every interactive control on a chart by asking: If a reader clicks this filter, could the visual picture lie to them? Changing neighborhoods should never secretly swap units or chop off the bottom of a bar axis without warning. Comparing an 8,000-commuter district to a 90,000-commuter district in raw totals simply draws a population chart; flipping to percentage share reveals true biking adoption. Keep clear titles, units, event markers, and non-color cues visible in every state.",
    transfer: {
      setting: "School energy dashboard",
      prompt:
        "Students design an interactive campus electricity dashboard comparing the large gymnasium against the smaller art wing across seasons. Which metric toggle best supports fair efficiency exploration?",
      choices: [
        "Toggling between Total kWh and kWh per Square Foot with consistent zero-based scales and clear unit headers",
        "Displaying gymnasium energy in megawatt-hours and art-wing energy in kilowatt-hours on the same unlabeled axis",
        "Removing numeric axis ticks entirely so viewers judge building efficiency purely from bar colors",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Three interactive designs are proposed for a state drought-and-reservoir dataset covering 2010–2025. Which design best lets residents explore water trends accurately without losing context?",
      choices: [
        "A 3D exploded pie chart that randomizes slice colors each time a visitor picks a different county",
        "A line plot with a county picker that auto-truncates the Y-axis to 2% and hides drought markers",
        "A filterable time series with a fixed 0–100% axis, dash styles, drought markers, and focus callouts",
      ],
      correct: 2,
      rubric: {
        what: "designing interactive data visualizations that support reader exploration while preserving honest scales, units, and context",
        notYet:
          "Adds interactive filters that silently shift units, truncate baselines deceptively, or strip axis context from the view.",
        partly:
          "Includes helpful filters or normalization toggles yet omits consistent axis bounds, event context, or non-color visual cues.",
        yes: "Builds interactive views with meaningful filters, fair normalizations, honest anchored scales, explicit units, and accessible value inspection.",
      },
    },
  },

  "csta.3a-da-12": {
    materials:
      "observed-vs-predicted residual tables, model-domain boundary strips, and graphing calculators",
    stimulus:
      "Solar Panel Output Model — Observed Data & Pseudocode Rule\nObserved Lab Measurements (sunlightIndex s -> measured output W):\n  s = 1 -> 19 W | s = 2 -> 41 W | s = 3 -> 58 W | s = 4 -> 80 W | s = 5 -> 101 W\nCandidate Computational Model:\n  FUNCTION predictWatts(s):\n    RETURN min(20 * s, 110)   // linear fit for 0 <= s <= 5; inverter caps at 110 W\nResidual definition: residual = observed - predicted",
    teach:
      "A computational model encodes an observed relationship from real-world measurements into an executable rule so you can test hypotheses and forecast new cases. Building a trustworthy model never stops at writing a formula: you compare predicted values against measured observations using residuals (observed minus predicted) and summary error metrics such as mean absolute error (MAE). Equally important is checking domain boundaries and physical constraints. In the Solar Panel Output Model, 20 * s tracks measurements within 1 to 2 watts across s = 1..5, yet capping output with min(20 * s, 110) reflects the real inverter ceiling rather than extrapolating impossible outputs.",
    guided: {
      prompt:
        "Using predictWatts(s) = 20 * s on the five lab measurements (s = 1..5), what is the residual (observed - predicted) at s = 3, and what is the mean absolute error across all five readings?",
      choices: [
        "Residual at s = 3 is +2 W and mean absolute error is 2.0 W",
        "Residual at s = 3 is -2 W and mean absolute error is 1.0 W",
        "Residual at s = 3 is -1 W and mean absolute error is 0.5 W",
      ],
      correct: 1,
      hint: "At s = 3, predicted is 60 W while observed is 58 W; average the five absolute residuals |−1|, |+1|, |−2|, |0|, |+1|.",
    },
    practice: {
      prompt:
        "On a clear high-altitude afternoon with sunlightIndex s = 8, an uncapped formula 20 * s outputs 160 W while the real solar rig maxes out at its 110 W inverter limit. What modeling lesson does this gap highlight?",
      choices: [
        "The original lab measurements between s = 1 and s = 5 must all be discarded immediately",
        "Linear equations automatically grow more accurate the further outside lab data they go",
        "Models hold within tested bounds and need physical saturation caps beyond observed data",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each computational modeling phase on the left to its concrete verification task on the right.",
      pairs: [
        ["Relationship identification", "Inspecting paired measurements to see whether output grows linearly, decays, or saturates"],
        ["Executable rule encoding", "Translating the observed pattern into a reusable function such as predictWatts(s)"],
        ["Residual accuracy check", "Computing observed minus predicted on held-out measurements to quantify error"],
        ["Domain constraint refinement", "Adding min/max clamps or extra variables where physical limits bend the curve"],
      ],
    },
    check: {
      prompt:
        "A greenhouse fan model predicts temperature T(m) = 32 - 0.8 * m after m minutes. At m = 5, 10, 15 minutes, predictions are 28.0°C, 24.0°C, and 20.0°C, while observed readings are 28.0°C, 24.5°C, and 21.8°C as air approaches 20°C outdoor temperature. What does the growing positive residual pattern indicate?",
      choices: [
        "Cooling slows near ambient air, so a decaying curve fits better than a constant line",
        "The sensor failed after minute 5 because real cooling always drops linearly below air",
        "Raising the linear slope from 0.8 to 1.2 makes the room cool evenly down below 10°C",
      ],
      correct: 0,
    },
    reteach:
      "Always place a three-column table beside your model function: Observed, Predicted, and Residual (Observed minus Predicted). For the solar panel at s = 1..5, predictions are 20, 40, 60, 80, 100 and residuals are -1, +1, -2, 0, +1. Notice two healthy signs: residuals stay tiny (mean absolute error = (1+1+2+0+1)/5 = 1.0 W) and alternate signs randomly around zero instead of drifting steadily in one direction. When residuals drift systematically or hit a hardware ceiling like 110 W, refine the model rule rather than trusting raw extrapolation.",
    transfer: {
      setting: "City bike-share forecasting",
      prompt:
        "A transit analyst fits a weekday bike-ridership model using two sunny April weeks and tests it during a freezing rainstorm, where predictions overshoot actual rides by 65%. What refinement best improves the model?",
      choices: [
        "Deleting rainy-day logs from transit archives so reported fit accuracy stays near 100%",
        "Adding rain and temperature inputs trained on varied weather, then testing storm residuals",
        "Multiplying every sunny-day ridership estimate by 0.35 permanently across summer months",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A tablet battery-drain model charge(h) = max(0, 100 - 12 * h) is tested against lab observations (h = 2 -> 76%, h = 4 -> 51%, h = 6 -> 27%, h = 8 -> 3%). Which evaluation accurately describes the model's residuals and boundary guard?",
      choices: [
        "Predictions are 76%, 52%, 28%, 4% (residuals 0, -1, -1, -1), and max(0, ...) blocks negatives",
        "Predictions are 76%, 52%, 28%, 4% (residuals 0, +1, +1, +1), and max(0, ...) caps past 100%",
        "Predictions are 88%, 76%, 64%, 52% because the formula subtracts 12 once per two-hour block",
      ],
      correct: 0,
      rubric: {
        what: "building executable computational models from observed data, calculating residuals, and refining domain limits",
        notYet:
          "Extrapolates a simple formula blindly past physical bounds without checking residuals against observed measurements.",
        partly:
          "Computes predicted values accurately yet reverses residual signs or omits domain constraints when observed trends curve or saturate.",
        yes: "Encodes empirical relationships into executable functions, evaluates residuals and MAE accurately, and refines models using physical bounds and systematic error clues.",
      },
    },
  },

  // =========================================================================
  // IMPACTS OF COMPUTING (7 skills)
  // =========================================================================

  "csta.3a-ic-24": {
    materials:
      "multi-stakeholder impact matrices, civic computing case briefs, and tradeoff weighing cards",
    stimulus:
      "Stakeholder Impact Matrix — Automated Self-Checkout & Camera Kiosks in a Regional Grocer\n- Store Owner: Lower ongoing lane labor cost, real-time inventory updates; high upfront kiosk maintenance fees.\n- Frontline Cashiers: Reduced entry-level cashier hours; new kiosk-support roles needing paid retraining.\n- Older Adults & Cash-Only Shoppers: Touch-screen navigation hurdles and excluded cash payment if staffed lanes vanish.\n- Technology Vendor: Recurring software licensing revenue; disputes over liability for false theft alerts.",
    teach:
      "Every widely deployed computing system reshapes personal habits, economic flows, cultural norms, and ethical responsibilities simultaneously—and rarely distributes benefits and burdens evenly. Analyzing a regional grocer's shift to automated checkout kiosks from only the owner's spreadsheet misses cashier job displacement, access hurdles for cash-only or older shoppers, and customer frustration over false camera alerts. Weighing a computing change rigorously means naming each affected stakeholder, tracing concrete gains and costs across social, economic, ethical, and cultural dimensions, and evaluating hybrid policies that share benefits more fairly.",
    guided: {
      prompt:
        "Which deployment evaluation best weighs economic efficiency alongside social and accessibility impacts in the Regional Grocer stakeholder matrix?",
      choices: [
        "Remove every staffed checkout lane right away because labor savings outweigh access barriers",
        "Ban electronic barcode scanners altogether so lane checkout returns to manual key entry",
        "Keep staffed cash lanes alongside kiosks, fund retraining, and add human alert review",
      ],
      correct: 2,
      hint: "Seek an evaluation that respects store sustainability while protecting worker transitions and equitable shopper access.",
    },
    practice: {
      prompt:
        "Why is judging a new municipal computing deployment strictly by its quarterly operating-cost reduction an incomplete evaluation?",
      choices: [
        "Cost totals hide worker displacement, access exclusion, and error-recovery burdens",
        "Municipal agencies are barred from recording hardware expenses when buying software",
        "Budget reductions automatically raise community trust across every neighborhood",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each impact dimension on the left to the concrete real-world consequence of a computing change on the right.",
      pairs: [
        ["Economic practice", "Shifting grocery payroll toward recurring vendor software licensing and kiosk upkeep"],
        ["Cultural and community norm", "Replacing neighborly checkout conversation with automated screen prompts"],
        ["Ethical accountability", "Determining who investigates and remedies false automated theft flags"],
        ["Personal autonomy", "Preserving payment choice for unbanked shoppers who rely on physical cash"],
      ],
    },
    check: {
      prompt:
        "A school district considers adopting automated essay-scoring software across all high-school English courses. Which analysis weighs multiple stakeholder positions responsibly?",
      choices: [
        "Relying exclusively on vendor accuracy brochures without interviewing teachers or students",
        "Weighing grading relief against dialect bias risks while keeping teachers leading feedback",
        "Assuming algorithms erase all subjectivity and remove the need for teachers to read drafts",
      ],
      correct: 1,
    },
    reteach:
      "Before deciding whether a computing rollout is 'good' or 'bad,' draw a four-quadrant stakeholder map: (1) Operators/Funders, (2) Workers whose jobs change, (3) Everyday users including edge cases like cash-only or low-bandwidth residents, and (4) Non-users living with side effects. List one concrete gain and one concrete cost inside each quadrant. Seeing all four quadrants together reveals immediately why pure efficiency arguments miss hidden social costs—and points toward practical safeguards like retraining, opt-outs, and human oversight.",
    transfer: {
      setting: "Rural clinic telehealth rollout",
      prompt:
        "A rural health network replaces half of its weekly in-person follow-up slots with a video telehealth portal. Which assessment captures both the benefits and the unintended burdens across community positions?",
      choices: [
        "Telehealth ends all rural access gaps instantly because every household owns fiber internet",
        "Telehealth delivers zero clinical value because doctors cannot discuss results over video",
        "Telehealth eases long drives yet risks excluding low-broadband homes without phone options",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A city proposes camera-equipped parking-enforcement vans that automatically mail citations by reading license plates. Which policy summary evaluates this computing change thoroughly from multiple positions?",
      choices: [
        "\"Automated vans save fuel and cite every parked car identically, removing any need for human appeals or retention limits.\"",
        "\"Vans aid curb turnover and officer safety, yet need misread audits, short log retention, and fair delivery-stop appeals.\"",
        "\"Automated plate cameras should be evaluated solely by comparing van hardware prices against paper ticket books each year.\"",
      ],
      correct: 1,
      rubric: {
        what: "evaluating computing deployments across personal, ethical, social, economic, and cultural stakeholder perspectives",
        notYet:
          "Evaluates a technology change from only a single viewpoint such as financial cost or convenience while omitting affected groups.",
        partly:
          "Identifies both one benefit and one drawback yet overlooks economic, cultural, or accountability mechanisms affecting specific stakeholders.",
        yes: "Examines computing changes across multiple stakeholder positions—weighing economic, social, cultural, and ethical tradeoffs—and proposes balanced mitigations.",
      },
    },
  },

  "csta.3a-ic-25": {
    materials:
      "subgroup error-rate audit tables, bias-source taxonomy cards, and before-after evaluation sheets",
    stimulus:
      "Campus Voice-Command Lab Assistant — Disaggregated Error Audit (400 Utterances)\nOverall Word Error Rate (WER): 6.5%\nSubgroup Breakdown:\n  - Standard local accent, quiet room (280 utterances): 3.0% WER\n  - Regional & multilingual accents (80 utterances): 14.5% WER\n  - Speech-generating AAC synthesizer voices (40 utterances): 15.0% WER\nCheck weighted average: (280*3.0 + 80*14.5 + 40*15.0) / 400 = 2600 / 400 = 6.5%",
    teach:
      "Aggregate accuracy metrics routinely conceal severe equity deficits when one demographic or interaction group dominates the test set. In the Campus Voice-Command Lab Assistant audit, a seemingly strong 6.5% overall Word Error Rate masks nearly fivefold higher error rates for multilingual speakers (14.5%) and AAC users (15.0%) because the majority accent group accounted for 70% of test samples. Testing for algorithmic bias means evaluating contrasting user cases separately, diagnosing whether errors stem from skewed training data, proxy variables, or single-mode interfaces, and confirming that targeted refinements close the gap on fresh test cases.",
    guided: {
      prompt:
        "Why did the 6.5% aggregate Word Error Rate hide a substantial equity deficit in the Campus Voice-Command Lab Assistant?",
      choices: [
        "Because 70% of samples were standard-accent at 3.0%, masking 14.5%–15.0% subgroup errors",
        "Because weighted averages automatically drop any subgroup holding under 100 utterances",
        "Because Word Error Rate tracks microphone volume rather than speech transcription errors",
      ],
      correct: 0,
      hint: "Look at how many utterances belong to the first subgroup (280 of 400) compared to the other two groups.",
    },
    practice: {
      prompt:
        "Which targeted refinement directly addresses the equity deficit documented in the Campus Voice-Command Lab Assistant audit?",
      choices: [
        "Removing multilingual and AAC test clips so the reported overall average drops to 3.0%",
        "Adding diverse accent/AAC training data, full keyboard parity, and subgroup re-audits",
        "Instructing every lab student to speak louder without updating the recognition model",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each source of algorithmic bias on the left to the concrete failure pattern it produces on the right.",
      pairs: [
        ["Skewed training dataset", "Model recognizes majority accents well yet misinterprets underrepresented voices"],
        ["Proxy variable encoding inequity", "Using home portal logins as a stand-in for motivation penalizes students lacking home Wi-Fi"],
        ["Aggregate-only evaluation benchmark", "High overall average conceals failing error rates inside smaller user cohorts"],
        ["Single-modality input assumption", "Voice-only controls exclude nonspeaking or noisy-environment users lacking text fallback"],
      ],
    },
    check: {
      prompt:
        "A school tutoring-outreach script flags students as \"unengaged\" whenever missedOnlineQuizzes > 3 AND eveningPortalLogins < 2. Why can this rule create an equity deficit, and what targeted fix corrects it?",
      choices: [
        "Evening logins run higher for ninth graders, so raising the rule cutoff to < 10 fixes it",
        "Online quiz totals cannot be combined with integer thresholds inside spreadsheet scripts",
        "Portal logins act as a home-broadband proxy; add connectivity checks and offline work",
      ],
      correct: 2,
    },
    reteach:
      "Never trust a single headline score until you slice it by contrasting user cases. Compute each subgroup's rate independently: 3.0% versus 14.5% versus 15.0% tells a totally different story than 6.5% combined! Once you pinpoint who the artifact serves poorly, fix the root cause—better training representation, removing biased proxy inputs, or adding equivalent alternative controls—and re-run the same disaggregated test on new held-out examples to prove the gap actually shrank.",
    transfer: {
      setting: "City streetlight repair app",
      prompt:
        "A city prioritizes streetlight repairs purely by the volume of smartphone app photo reports per block, and audits show neighborhoods with fewer smartphones wait twice as long for repairs. Which refinement reduces this reporting bias?",
      choices: [
        "Adding toll-free phone/SMS reporting plus proactive utility inspection sweeps across areas",
        "Deleting smartphone photo uploads completely so no neighborhood can file digital tickets",
        "Showing a popup prompting smartphone users to upload duplicate photos of each dark pole",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An automated student-ID photo cropper initially passed 98% of well-lit fair-skin photos (Group A) and 74% of darker-skin photos under indoor shadows (Group B). After retraining exposure balancing on balanced lighting sets, held-out testing yields Group A 98% and Group B 96%. What does this before-and-after evidence establish?",
      choices: [
        "The model lost accuracy overall because Group A remained at 98% instead of reaching 100%",
        "The targeted fix closed nearly the full 24-point gap on unseen tests with zero Group A drop",
        "Subgroup auditing is no longer necessary on future releases once one held-out test passes",
      ],
      correct: 1,
      rubric: {
        what: "auditing computational artifacts across contrasting user cases to detect equity deficits and verify targeted refinements",
        notYet:
          "Relies solely on overall average scores or removes challenging test subgroups instead of fixing underlying bias.",
        partly:
          "Identifies a subgroup disparity accurately yet proposes a broad tweak without verifying parity on held-out contrasting cases.",
        yes: "Disaggregates outcomes across contrasting user groups, diagnoses root bias mechanisms, and validates targeted refinements without causing regressions.",
      },
    },
  },

  "csta.3a-ic-26": {
    materials:
      "cross-disciplinary algorithm mapping cards, graph-node tiles, and interval-timeline strips",
    stimulus:
      "Abstract Algorithm Reuse — Shortest-Path Graph Search & Interval Scheduling\nTemplate 1 (Weighted Shortest Path):\n  Inputs: Vertices (nodes), non-negative weighted edges, start node, target node.\n  Mappings:\n    - Urban Transit: intersections -> nodes | travel minutes -> edge weights\n    - Internet Routing: routers -> nodes | link latency -> edge weights\n    - Biochemistry: metabolites -> nodes | reaction energy cost -> edge weights\nTemplate 2 (Earliest-Finish Greedy Interval Selection):\n  Rule: Sort candidate intervals by end time; pick each next interval whose start >= lastEnd.",
    teach:
      "Algorithms operate on abstract mathematical structures—graphs, sorted arrays, intervals, key-value frequency tables—rather than on any single school subject. Once you recognize the same underlying input-and-rule pattern across two domains, you can adapt a proven algorithm cleanly across disciplines. Weighted shortest-path search optimizes commuter driving routes, internet packet hops, and biochemical reaction pathways with identical core logic simply by redefining what nodes and edge weights represent. Still, responsible reuse always verifies domain assumptions: Dijkstra's shortest-path algorithm requires non-negative edge weights, and greedy interval selection requires fixed start and end boundaries.",
    guided: {
      prompt:
        "To reuse Template 1 (Weighted Shortest Path) from urban road navigation to plan the lowest-cost underground power cable path between neighborhood substations, how must the physical problem map onto the algorithm?",
      choices: [
        "Substations become edge weights, cable costs become start nodes, and voltage is the target",
        "Substations become nodes, trench segments become edges, and dollar cost is edge weight",
        "Every substation links to every home using negative weights to offset installation costs",
      ],
      correct: 1,
      hint: "Match locations to vertices, physical links between locations to edges, and the quantity being minimized to positive edge weights.",
    },
    practice: {
      prompt:
        "Why does Template 2 (Earliest-Finish Greedy Interval Selection) solve both booking maximum non-overlapping presentations in one school auditorium AND scheduling maximum single-telescope observation windows in astronomy?",
      choices: [
        "Because astronomy observatories and high-school auditoriums share one calendar vendor",
        "Because greedy sorting rules solve every optimization task across science automatically",
        "Because both maximize non-overlapping fixed intervals competing for one shared resource",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each abstract algorithm on the left to a valid cross-disciplinary pair sharing its exact input-and-rule pattern on the right.",
      pairs: [
        ["Binary search on ordered values", "Locating a bug-introducing Git commit (git bisect) and narrowing a target pH titration point"],
        ["Dictionary frequency-count pass", "Tallying recurring words in literary corpora and counting species sightings in ecology transects"],
        ["Breadth-first graph traversal", "Tracing contact-network degrees in epidemiology and finding minimum-hop transit transfers"],
        ["Minimum spanning tree", "Connecting campus buildings with least fiber cable and linking rural water towers with least pipe"],
      ],
    },
    check: {
      prompt:
        "Apply Template 2 (sort by earliest end time, then pick each non-overlapping request) to four biology-lab microscope requests: A(1–6), B(2–3), C(3–5), and D(5–7). Which requests are scheduled?",
      choices: [
        "B(2–3), C(3–5), and D(5–7), scheduling 3 labs vs. 1 if A(1–6) ran first",
        "A(1–6) and D(5–7), scheduling 2 labs because A begins earliest at hour 1",
        "A(1–6), B(2–3), C(3–5), and D(5–7), scheduling all 4 within a 6-hour span",
      ],
      correct: 0,
    },
    reteach:
      "Strip away the story nouns to expose the skeleton of any problem. Ask three questions: What are the items (nodes, intervals, keys)? What constraint links or limits them (edge cost, non-overlap, sorted order)? What quantity are we optimizing or counting? In the microscope trace, sorting by end time gives B(2–3), C(3–5), A(1–6), D(5–7). Pick B (lastEnd = 3); C starts at 3 >= 3 so pick C (lastEnd = 5); A starts at 1 < 5 so skip A; D starts at 5 >= 5 so pick D. That exact skeleton works identically for radio broadcast slots, studio rooms, or satellite downlink windows.",
    transfer: {
      setting: "Historical archive analysis",
      prompt:
        "Bioinformatics engineers use sequence-alignment (edit-distance) algorithms to compare DNA strands for insertions, deletions, and substitutions. How can historians reuse that exact algorithm on digitized medieval manuscripts?",
      choices: [
        "To measure the chemical carbon-14 age of ancient parchment without laboratory tools",
        "To check whether medieval scribes typed manuscripts using binary hexadecimal codes",
        "To align parallel text transcriptions, spotting scribe edits, gaps, and word drifts",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A journalism student wrote a dictionary frequency-counting algorithm tallying top hashtags in news feeds. Which adaptation validly reuses that algorithm in field ecology while checking a key domain assumption?",
      choices: [
        "Use species codes as keys and normalize names first so \"RedFox\" and \"red_fox\" stay unified",
        "Store raw wildlife photos as dictionary keys without extracting or cleaning species labels",
        "Switch to a weighted shortest-path graph because ecology counts cannot use dictionary keys",
      ],
      correct: 0,
      rubric: {
        what: "recognizing shared abstract computational structure across disciplines and adapting algorithms while checking domain assumptions",
        notYet:
          "Treats algorithms as locked to one original topic or maps physical quantities to mismatched abstract inputs.",
        partly:
          "Identifies a valid cross-field analogy accurately yet overlooks a critical domain constraint such as non-negative weights or key normalization.",
        yes: "Maps inputs, constraints, and objectives accurately across distinct disciplines, traces adapted rules cleanly, and verifies key domain preconditions.",
      },
    },
  },

  "csta.3a-ic-27": {
    materials:
      "global time-zone overlap strips, async workflow checklists, and cross-disciplinary glossary cards",
    stimulus:
      "Three-City Watershed Monitoring Collaboration — Team Contexts\n- Team A (Austin, USA — UTC-6): CS students writing Python ETL scripts; fiber broadband.\n- Team B (Nairobi, Kenya — UTC+3, +9 hrs): Environmental science students logging field water samples over metered mobile data.\n- Team C (Kyoto, Japan — UTC+9, +15 hrs): Graphic design students crafting bilingual watershed infographics.\nShared Repository Standard: ISO-8601 dates (YYYY-MM-DD), SI metric units (°C, mg/L), UTC timestamps.",
    teach:
      "Modern computing connects contributors across cultures, languages, bandwidth tiers, and career fields—yet tools alone do not create effective collaboration unless teams deliberately design inclusive workflows. Across a 15-hour span linking Austin, Nairobi, and Kyoto, insisting on daily live HD video meetings excludes teammates via midnight schedules and heavy mobile-data costs. Combining asynchronous written threads in UTC, lightweight text/CSV syncs, plain-language data glossaries, and unambiguous standards like ISO-8601 dates lets programmers, field scientists, and visual designers contribute on equal footing.",
    guided: {
      prompt:
        "Given the 15-hour span and varied connectivity across Austin, Nairobi, and Kyoto, why does an asynchronous workflow (UTC-stamped issue threads, written decision logs, compact CSV diffs) outperform mandatory daily HD video calls?",
      choices: [
        "Because video conferencing apps cannot connect more than two national time zones at once",
        "Because asynchronous logs remove any need for teammates to review each other's commits",
        "Because async threads respect sleep zones, save mobile data, and aid multilingual replies",
      ],
      correct: 2,
      hint: "Consider time-zone fairness, Nairobi's metered mobile bandwidth, and cross-language clarity together.",
    },
    practice: {
      prompt:
        "When the Austin CS team adds two computed columns to the shared water-quality CSV schema, how should they communicate the change so Nairobi scientists and Kyoto designers can review it smoothly?",
      choices: [
        "Publish a plain-language data dictionary with sample rows and SI units on the pull request",
        "Push raw Python parser files with zero notes and ask graphic designers to trace regex code",
        "Send a 600 MB uncompressed screen-recording video across Nairobi's metered cellular link",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cross-context collaboration barrier on the left to the practical tool or norm that resolves it on the right.",
      pairs: [
        ["15-hour time-zone separation", "Asynchronous handoff summaries paired with UTC timestamps and rotating live check-ins"],
        ["Metered or intermittent mobile data", "Lightweight text, Markdown, and compressed CSV syncs instead of huge raw media files"],
        ["Different career-field vocabularies", "Shared plain-language glossary defining both coding and watershed science terms"],
        ["Regional date ambiguity like 04/07/2026", "Enforcing ISO-8601 YYYY-MM-DD formatting across all files and spreadsheets"],
      ],
    },
    check: {
      prompt:
        "Before merging water-quality tables collected in Austin, Nairobi, and Kyoto, why must the collaboration mandate ISO-8601 dates (2026-03-08) and explicit metric units (°C, mg/L) in column headers?",
      choices: [
        "Because modern spreadsheet apps cannot open comma-separated files containing slash marks",
        "Because 03/08/2026 parses as March 8 or August 3 across regions, and °F mixes into °C",
        "Because ISO-8601 automatically translates text notes across English, Swahili, and Japanese",
      ],
      correct: 1,
    },
    reteach:
      "Think of a cross-context collaboration like an international relay race passing a waterproof baton across languages and time zones. If Austin hands off cryptic code jargon with US-only date slashes inside a giant video attachment, Nairobi and Kyoto trip before running a step. Instead, standardize four basics upfront: UTC time references, ISO-8601 dates with SI units, lightweight text-first updates that load cleanly on mobile data, and a shared plain-language glossary so scientists, designers, and coders understand every decision.",
    transfer: {
      setting: "Hospital IT and nursing team",
      prompt:
        "Software engineers and hospital shift nurses are co-designing a bedside medication handoff dashboard, yet nurses work rotating 12-hour shifts and do not read backend API code. Which collaboration method connects both professions effectively?",
      choices: [
        "Requiring nurses to open Git pull requests in TypeScript whenever a label looks unclear",
        "Pairing clickable mockups with a shared glossary and async shift-friendly feedback boards",
        "Finishing the entire application first and unveiling it to nurses during morning rounds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three charters are drafted for an international open-source assistive-reading project uniting developers, teachers, and braille specialists across four continents. Which charter best sustains inclusive cross-context collaboration?",
      choices: [
        "\"All design decisions happen live at 14:00 EST on video calls; only contributors fluent in Python idioms may comment on open issues.\"",
        "\"Each country maintains a separate private copy of the codebase and mails merged spreadsheet summaries to organizers once per year.\"",
        "\"Use plain-language issue templates, rotating UTC syncs with async notes, lightweight assets, and equal credit for all domain reviews.\"",
      ],
      correct: 2,
      rubric: {
        what: "arranging collaborative tools, norms, and shared standards so contributors across cultures, time zones, and fields participate effectively",
        notYet:
          "Defaults to one home time zone, high-bandwidth tools, or insider technical jargon that sidelines global or non-coding partners.",
        partly:
          "Addresses time zones or bandwidth thoughtfully yet omits unambiguous data formats or cross-disciplinary communication norms.",
        yes: "Designs inclusive async workflows, low-bandwidth handoffs, shared plain-language glossaries, and unambiguous international data conventions.",
      },
    },
  },

  "csta.3a-ic-28": {
    materials:
      "IP mechanism comparison cards (copyright, patent, trademark, open license) and innovation case briefs",
    stimulus:
      "Intellectual Property Case Brief — Novel Low-Bandwidth Audio Codec\nPath 1 (20-Year Utility Patent + Proprietary Licensing):\n  + Inventor recovers $2M research cost via device royalties, funding next-generation R&D.\n  - Small nonprofits, student apps, and open browsers cannot ship decoders without paying license fees until expiration.\nPath 2 (Royalty-Free Open Standard + Permissive Reference Code):\n  + Rapid global adoption across browsers, assistive apps, and low-cost phones sparks follow-on tools.\n  - Originator cannot earn per-copy royalties and must fund maintenance via grants, hardware, or support contracts.",
    teach:
      "Intellectual property (IP) laws—including copyright, utility patents, and trademarks—exist to balance two competing public goals: rewarding creators so they can invest time and money into new inventions, while eventually letting society build upon shared knowledge. In software, copyright protects specific source-code expression and media assets, whereas patents protect novel functional processes. Strict exclusivity can fund costly original research yet simultaneously slow cumulative innovation by locking out interoperable tools, student projects, or assistive clients. Open-source licenses and fair-use exceptions navigate this tension directly within IP law rather than outside it.",
    guided: {
      prompt:
        "Using the Audio Codec case brief, how can a 20-year utility patent simultaneously encourage AND restrict technological innovation?",
      choices: [
        "Royalties fund upfront research, yet licensing fees can block smaller interoperable tools",
        "It forces inventors to publish free source code while banning manufacturers from shipping",
        "It erases upfront research costs for nonprofits while removing copyright from app graphics",
      ],
      correct: 0,
      hint: "Weigh both Path 1's funding incentive for the inventor and its licensing barrier for downstream builders.",
    },
    practice: {
      prompt:
        "How do copyright and a utility patent differ when applied to a newly built computational project?",
      choices: [
        "Copyright expires after two years whereas approved software patents last forever automatically",
        "Copyright protects written code and media expression; a patent covers a novel functional process",
        "Copyright protects abstract math globally while patents cover only logo colors and brand names",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each intellectual property mechanism on the left to its primary effect on creators and follow-on innovators on the right.",
      pairs: [
        ["Software copyright", "Protects original source-code expression against verbatim copying while permitting independent clean-room implementations"],
        ["Utility patent", "Grants time-limited exclusivity over a functional invention in exchange for public technical disclosure"],
        ["Open-source license (MIT / GPL)", "Uses copyright law to grant broad legal reuse while setting attribution or share-alike conditions"],
        ["Fair use / educational critique", "Permits limited quotation or transformative commentary without needing advance owner permission"],
      ],
    },
    check: {
      prompt:
        "Why do major open-source software communities attach formal licenses such as MIT, Apache-2.0, or GPL-3.0 rather than assuming copyright law has no role in open collaboration?",
      choices: [
        "Because compilers emit syntax errors unless a legal header sits atop source file one",
        "Because open-source licenses replace patents with permanent closed corporate secrets",
        "Because open licenses use copyright law to grant reuse and enforce credit or copyleft",
      ],
      correct: 2,
    },
    reteach:
      "Think of intellectual property rules like a toll bridge across a river. Charging a temporary toll (patent or commercial copyright) pays for building an expensive new bridge that might never have been financed otherwise. Yet if the toll is too high or lasts too long, neighborhood schools, small shops, and emergency services cannot cross to build new things on the far bank. Evaluating any IP policy requires examining both sides of the ledger: who gets funded to create the original breakthrough, and who gets enabled or blocked from building next?",
    transfer: {
      setting: "Digital music remix platform",
      prompt:
        "An online video platform deploys strict automated copyright filters that instantly mute any upload matching a 3-second audio clip. What beneficial AND harmful effects does this enforcement produce?",
      choices: [
        "It stops musicians from collecting royalties while encouraging full-album piracy uploads",
        "It curbs unauthorized reuploads yet rigid matching can mute lawful lessons or commentary",
        "It guarantees every automated mute follows human legal review of fair-use context first",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Policymakers debate whether proprietary smart-home platforms should be allowed to use IP claims to block independent developers from building interoperable third-party accessibility apps. Which analysis presents a balanced evaluation of IP's effects on innovation?",
      choices: [
        "Protecting core firmware funds R&D, yet blocking interoperability locks out competing assistive apps",
        "Eliminating every intellectual property rule globally guarantees companies double assistive R&D spend",
        "Granting perpetual exclusive rights over interface layouts maximizes independent accessibility rivalry",
      ],
      correct: 0,
      rubric: {
        what: "explaining both beneficial incentives and restrictive innovation barriers created by intellectual property laws",
        notYet:
          "Presents intellectual property as purely beneficial or purely harmful without recognizing creator incentives alongside downstream innovation barriers.",
        partly:
          "Distinguishes copyright from patents or open licenses accurately yet examines only one side of how ownership rules affect follow-on makers.",
        yes: "Explains accurately how copyright, patents, open licenses, and fair use simultaneously reward original creation and constrain or enable cumulative innovation.",
      },
    },
  },

  "csta.3a-ic-29": {
    materials:
      "app telemetry-trace sheets, explicit-vs-inferred data sorting cards, and network-request logs",
    stimulus:
      "Background Telemetry Audit — \"StudyRain\" Free Ambient Audio App\n1. Explicitly Entered by User: First name (\"Maya\"), playlist choice (\"Lo-Fi Rain\").\n2. Passively Collected Metadata: Precise GPS ping every 5 min, device Advertising ID, nearby Wi-Fi router BSSIDs, battery percentage, exact open/close timestamps.\n3. Algorithmically Inferred Profile: Home address (repeated 22:00–06:30 GPS cluster), high school attended (weekday 08:00–15:00 cluster), estimated sleep window.",
    teach:
      "Most people think of digital privacy as whatever text they deliberately type into a form, yet modern software continuously logs background telemetry and generates new inferred facts users never knowingly entered. In the StudyRain app audit, Maya entered only a first name and a rain playlist—yet periodic GPS pings, nearby Wi-Fi router identifiers, and timestamps allow an analytics broker to triangulate her home address, school building, and nightly sleep habits automatically. Understanding the boundary between explicit inputs, passive metadata, third-party trackers, and algorithmic inference exposes hidden data flows before they surprise users.",
    guided: {
      prompt:
        "Even though Maya never typed her street address or high-school name into the StudyRain app, how can an automated analytics pipeline deduce both with high precision?",
      choices: [
        "By guessing randomly from the rain sound playlist title Maya clicked during study",
        "By clustering repeated nighttime and weekday GPS pings or Wi-Fi BSSIDs over time",
        "By reading Maya's printed school transcript straight out of the headphone socket",
      ],
      correct: 1,
      hint: "Look at rows 2 and 3 of the telemetry audit: repeated location pings over daily routines reveal home and school automatically.",
    },
    practice: {
      prompt:
        "Even when the body text of a messaging app is end-to-end encrypted, why does automatically generated metadata (sender, recipient, exact timestamps, call duration, IP location) still raise major privacy concerns?",
      choices: [
        "Because message metadata automatically decrypts body text inside regional cell towers",
        "Because metadata files consume more flash storage than HD video clips on smartphones",
        "Because contact graphs, times, and locations expose habits and relationships directly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each observed data item from a mobile or web session on the left to its accurate collection category on the right.",
      pairs: [
        ["Playlist title typed into a search bar", "Explicitly entered user input"],
        ["Nearby Wi-Fi BSSID list and battery level", "Passively logged device telemetry"],
        ["Embedded social-media SDK pixel firing across sites", "Third-party cross-app behavioral tracker"],
        ["Estimated sleep schedule derived from session gaps", "Algorithmically inferred attribute"],
      ],
    },
    check: {
      prompt:
        "A student clears all browser cookies to stop tracking, yet an advertising script still recognizes their laptop on three different news websites. How does browser fingerprinting accomplish this without cookies?",
      choices: [
        "It combines screen size, fonts, GPU info, and timezone into a near-unique signature",
        "It silently recovers deleted cookie files straight from the OS recycling bin folder",
        "It queries the home Wi-Fi router for the user's driver's license on every page load",
      ],
      correct: 0,
    },
    reteach:
      "Sort every piece of system data into three clear buckets: (1) What you typed on purpose (\"Maya\", \"Lo-Fi Rain\"), (2) What the device whispered in the background (GPS coordinates, Wi-Fi router IDs, timestamps, screen specs), and (3) What an algorithm guessed by connecting the dots (home address, school, sleep hours). Users usually picture only Bucket 1, while commercial data brokers profit most from Buckets 2 and 3. Checking network logs and permissions makes invisible collection visible.",
    transfer: {
      setting: "Connected smart television",
      prompt:
        "A family connects a smart TV to home Wi-Fi to watch broadcast antenna channels and never signs into any streaming app. Which background automated collection can still occur if default Automatic Content Recognition (ACR) stays enabled?",
      choices: [
        "Periodic screen or audio fingerprints plus viewing timestamps sent to ad-analytics servers",
        "Zero outbound network packets because antenna broadcasts disconnect the TV's Wi-Fi antenna",
        "Only manual remote-control volume taps kept strictly offline inside local display memory",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student-club RSVP page asks only for a student's name and meal choice, yet the developer drops in a free third-party social \"Share\" widget script. What hidden background data flow occurs the instant a student opens that RSVP page—even if they never click Share or submit the form?",
      choices: [
        "Zero bytes leave the browser until the student clicks both the RSVP Submit and Share buttons",
        "The third-party script transmits only the club's meeting room back to the school web server",
        "Loading the script sends IP address, referrer URL, and third-party cookies to the ad network",
      ],
      correct: 2,
      rubric: {
        what: "mapping passively collected telemetry, metadata, and algorithmic inferences that occur without explicit user entry",
        notYet:
          "Assumes software only collects information a user actively types into visible form fields or clicks to submit.",
        partly:
          "Identifies passive technical logs like GPS or IP addresses yet overlooks how combining metadata enables automated behavioral inference.",
        yes: "Distinguishes explicit inputs, background telemetry, third-party trackers, and algorithmic inferences clearly and explains why hidden flows surprise users.",
      },
    },
  },

  "csta.3a-ic-30": {
    materials:
      "public-policy privacy tradeoff briefs, safeguard cards, and re-identification risk tables",
    stimulus:
      "Public Policy Comparison — Unified City Youth Library & Transit Pass\nGoal: Free bus rides + library borrowing on one NFC card; help planners schedule busy bus routes.\nDraft Policy A:\n  Store 5 years of student-linked bus taps and checked-out book titles in one unified database shared across city departments.\nDraft Policy B:\n  Separate library and transit databases, delete student-to-trip identifiers after 24 hours, and publish only hourly route counts aggregated across >= 25 riders.",
    teach:
      "Public decisions involving data—transit smart cards, emergency alerts, municipal Wi-Fi, or school safety sensors—require weighing real civic benefits against social, economic, legal, and ethical privacy costs. Privacy choices are rarely all-or-nothing: well-engineered safeguards dramatically reshape the balance. In the Unified Youth Pass proposal, Draft A creates a five-year surveillance archive combining reading habits and daily movements, whereas Draft B delivers the exact route-volume data bus planners need by enforcing database separation, 24-hour de-linking, and minimum-threshold aggregation.",
    guided: {
      prompt:
        "How does Draft Policy B preserve the transit agency's route-planning goal while substantially lowering student privacy risk compared to Draft Policy A?",
      choices: [
        "It stops counting bus riders completely so city planners guess where extra buses belong",
        "It charges students an extra monthly fee to mask book titles inside the shared database",
        "It separates tables, deletes trip links in 24 hours, and aggregates counts of >= 25 riders",
      ],
      correct: 2,
      hint: "Compare what transit planners actually need (hourly rider volume per route) against what Draft A needlessly stores (5-year individual links).",
    },
    practice: {
      prompt:
        "A health agency removes patient names before releasing a public dataset containing exact birth date, 5-digit ZIP code, and sex. Why does privacy research warn that this dataset still carries severe re-identification risk?",
      choices: [
        "Joining those quasi-identifiers with public voter lists often re-identifies individuals",
        "Five-digit ZIP codes function as cryptographic keys exposing private bank statements",
        "Spreadsheet viewers automatically restore deleted patient names from file headers",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each technical or policy privacy safeguard on the left to how it reshapes a public system's risk profile on the right.",
      pairs: [
        ["Data minimization", "Collects only the minimal fields required for the stated service so excess sensitive records never exist to leak"],
        ["Purpose limitation", "Legally and technically bars reusing transit or safety records for unrelated profiling or marketing"],
        ["Short retention with auto-purge", "Deletes individual links once operational need ends, shrinking breach damage over time"],
        ["k-Anonymity aggregation (>= 25 group floor)", "Publishes group totals rather than sparse cells that single out rare individuals"],
      ],
    },
    check: {
      prompt:
        "A city weighs two ways to offer free public park Wi-Fi: Option 1 is funded by a vendor that sells residents' web-browsing profiles to ad brokers; Option 2 is funded through the municipal library budget with zero behavioral logging. Who disproportionately bears the hidden privacy cost under Option 1?",
      choices: [
        "Only brief park visitors because local residents never rely on free municipal Wi-Fi",
        "Lower-income residents relying on public Wi-Fi pay indirectly with browsing privacy",
        "Neither group bears cost because free Wi-Fi eliminates financial and privacy burdens",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any public privacy decision with three structured questions: (1) Who gets the tangible public benefit? (2) Who bears the risk if data is abused, subpoenaed, or breached—especially vulnerable or low-income groups? (3) Which technical safeguards deliver 95% of the benefit at 5% of the privacy cost? Asking Question 3 turns bitter stalemates into engineering solutions: separate databases, purge individual IDs quickly, aggregate totals above a safe group threshold, and forbid secondary resale.",
    transfer: {
      setting: "Regional flood-warning alerts",
      prompt:
        "A county emergency office builds an opt-in SMS flood-alert portal. Which enrollment design balances rapid public safety with strong resident privacy and legal ethics?",
      choices: [
        "Require full Social Security numbers, property deeds, and 24/7 background phone GPS",
        "Sell subscriber mobile lists to insurance marketers to cover SMS gateway expenses",
        "Collect only zone and phone number, bar commercial reuse, and purge on STOP opt-out",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A school board wants to measure hallway crowding between class periods to improve bell schedules and safety exits. Compare Proposal 1 (permanent facial-recognition cameras storing biometric templates for 4 years) against Proposal 2 (anonymous optical doorway counters logging total passes per minute without capturing faces). Which evaluation weighs safety, law, and ethics soundly?",
      choices: [
        "Proposal 1 wins because four years of facial templates improve hallway tallies via voice prints",
        "Proposal 2 measures crowding accurately while avoiding biometric breach and surveillance harms",
        "Both proposals pose identical risks because anonymous footstep tallies reveal student identities",
      ],
      correct: 1,
      rubric: {
        what: "weighing public-interest privacy tradeoffs across safety, law, economics, and concrete technical safeguards",
        notYet:
          "Frames privacy as an absolute barrier to civic tools or accepts invasive retention without weighing proportionality or safeguards.",
        partly:
          "Names who benefits and who faces privacy risk yet omits concrete safeguards such as data minimization, separation, or aggregation.",
        yes: "Evaluates social, economic, and legal privacy tradeoffs rigorously and selects proportional technical and policy safeguards that preserve core civic utility.",
      },
    },
  },

  // =========================================================================
  // NETWORKS & THE INTERNET (5 skills)
  // =========================================================================

  "csta.3a-ni-04.network-design": {
    materials:
      "network topology tiles (routers, switches, servers, links), subnet capacity strips, and packet-path arrows",
    stimulus:
      "Campus Network Topology Spec — East High STEM Wing\n- Three Classroom LANs (Lab A, Lab B, Lab C): 24 workstations each on Gigabit Switches SW-A, SW-B, SW-C.\n- Core Layer: Single Core Router R1 linking SW-A, SW-B, SW-C to File Server SRV-1 and District Fiber Uplink ISP-1 (1 Gbps).\n- IPv4 Subnet Allocation: 192.168.10.0/24 -> 2^(32-24) - 2 = 254 usable host addresses (.0 network, .255 broadcast reserved).\n  (For comparison: /25 = 126 usable hosts; /26 = 62 usable hosts.)",
    teach:
      "Designing a reliable, scalable network requires understanding how switches, routers, servers, topology links, and IP addressing interact under both normal growth and sudden hardware failures. Switches forward Ethernet frames inside a local LAN using MAC addresses, while routers forward IP packets across separate subnets and external uplinks. In the East High STEM Wing diagram, every switch funnels through one Core Router R1 and one ISP fiber line—creating single points of failure. Planning for growth also demands sufficient IP host capacity (such as a /24 subnet holding 254 usable hosts rather than a cramped /26 holding only 62) and horizontal server scaling when user traffic surges.",
    guided: {
      prompt:
        "In the East High STEM Wing topology, what happens if Core Router R1 loses power during third period, and which structural upgrade eliminates that single point of failure?",
      choices: [
        "All three labs lose inter-LAN and ISP access; adding backup router R2 with failover uplinks fixes it",
        "Only Lab A goes dark because switches SW-B and SW-C route external internet traffic straight to ISP-1",
        "Workstations stay online because subnet 192.168.10.0/24 stores redundant copper links inside each PC",
      ],
      correct: 0,
      hint: "Trace every path from SW-A, SW-B, and SW-C toward SRV-1 and ISP-1—notice all paths pass through R1.",
    },
    practice: {
      prompt:
        "A workstation in Lab A sends an HTTP request to a District Web Server located on a different subnet. How do Switch SW-A and Core Router R1 divide the work of moving that traffic?",
      choices: [
        "SW-A encrypts webpage HTML frames while R1 assigns a static MAC address to the remote server",
        "SW-A forwards Lab A frames via MAC addresses; R1 routes IP packets across separate subnets",
        "R1 broadcasts Ethernet frames to every desk port while SW-A picks between regional ISP trunks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each network architecture upgrade on the left to the specific scalability or reliability outcome it delivers on the right.",
      pairs: [
        ["Dual ISP fiber uplinks with failover", "Maintains external internet service when one regional fiber line is cut"],
        ["Load balancer across three web servers", "Distributes concurrent user sessions horizontally so one server CPU does not saturate"],
        ["Redundant core switches/routers in partial mesh", "Provides alternate internal paths automatically if a link or core device goes offline"],
        ["Hierarchical IPv6 or /24 subnet expansion", "Supplies ample host addresses for growing classrooms and wireless devices"],
      ],
    },
    check: {
      prompt:
        "A robotics annex grows from 50 networked devices to 95 devices on a single IPv4 /26 subnet (62 usable host addresses). What occurs as devices 63 through 95 try to join, and which addressing adjustment resolves it?",
      choices: [
        "Devices 63–95 share duplicate IPv4 addresses automatically without packet routing faults",
        "The lab switch converts the /26 subnet automatically into a 10 Gbps optical fiber trunk",
        "IP exhaustion blocks new devices; moving to /25 (126 hosts) or /24 (254) restores room",
      ],
      correct: 2,
    },
    reteach:
      "Audit any network diagram using two quick stress tests: the Scissors Test and the Double-Traffic Test. For the Scissors Test, imagine cutting any single cable or unplugging any single box—if a whole wing goes dark (like unplugging R1), you just found a single point of failure that needs a backup path. For the Double-Traffic Test, check both address space (can the subnet count fit 2x devices? Remember /26 = 62, /25 = 126, /24 = 254) and bottlenecks (does one server or one uplink choke when 1,000 students log in together?).",
    transfer: {
      setting: "Emergency dispatch network",
      prompt:
        "A county emergency-dispatch center compares a pure single-hub star topology against a redundant star-mesh core linking two separate fiber carriers. Why does the hybrid design outperform a pure star during a severe storm?",
      choices: [
        "Alternate core links and dual carriers reroute dispatch traffic if one fiber cut hits",
        "A star-mesh hybrid removes the need for IP addresses or routers on dispatch consoles",
        "A single-hub star self-heals broken fiber trunks with lower latency than a mesh core",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On course-registration morning, 1,200 students load the school portal simultaneously. Classroom switches show only 12% port utilization, yet web pages time out because single server SRV-1 hits 100% CPU and 100% RAM. Which upgrade fixes the real bottleneck and improves resilience?",
      choices: [
        "Replace every classroom Gigabit switch with a 24-port hub while leaving SRV-1 unchanged",
        "Shrink the campus IPv4 subnet from /24 to /26 so fewer IP routes sit inside Core Router R1",
        "Run multiple web servers behind a redundant load balancer to spread load and survive outages",
      ],
      correct: 2,
      rubric: {
        what: "evaluating network scalability, addressing capacity, packet forwarding roles, and redundancy against growth and outages",
        notYet:
          "Confuses switch, router, and server bottlenecks or overlooks single points of failure and subnet host limits.",
        partly:
          "Identifies a single point of failure or subnet limit accurately yet chooses an upgrade targeting an unrelated layer.",
        yes: "Traces traffic across switches, routers, and servers accurately, computes subnet capacity, and specifies targeted redundancy and scaling designs.",
      },
    },
  },

  "csta.3a-ni-05": {
    materials:
      "CIA-triad impact cards (Confidentiality, Integrity, Availability) and fictional incident timeline strips",
    stimulus:
      "Fictional Incident Case Log — Oakridge Athletics Portal\n- Incident 1 (Credential Phishing): Coach clicks a look-alike reset email (oakridge-auth-reset.example) and enters credentials; attacker exports full roster with home addresses.\n- Incident 2 (Macro Ransomware): Staff enables macros inside an unsolicited invoice attachment; malware encrypts the shared schedule database and demands payment.\n- Incident 3 (SQL Injection): Attacker submits crafted query syntax into an unsanitized score-lookup input, altering stored tournament points from 14 to 99.",
    teach:
      "Understanding how attacks harm sensitive data starts with mapping concrete threat chains onto the CIA triad: Confidentiality (preventing unauthorized reading or disclosure), Integrity (preventing unauthorized modification or forgery), and Availability (keeping systems and records reachable for authorized users). In the Oakridge Athletics Portal log, each fictional incident strikes a distinct pillar: credential phishing leaks private home addresses (Confidentiality), ransomware locks staff out of operational schedules (Availability), and SQL injection silently falsifies tournament scores (Integrity). Tracing every step from entry point to data impact equips defenders to pick precise countermeasures.",
    guided: {
      prompt:
        "Map Incidents 1, 2, and 3 in the Oakridge Athletics Portal incident log to the primary CIA triad property each attack compromises.",
      choices: [
        "Incident 1 harms Availability, Incident 2 harms Integrity, and Incident 3 harms Confidentiality",
        "Incident 1 harms Confidentiality, Incident 2 harms Availability, and Incident 3 harms Integrity",
        "Incident 1 harms Integrity, Incident 2 harms Confidentiality, and Incident 3 harms Availability",
      ],
      correct: 1,
      hint: "Exporting private addresses exposes secrets; encrypting schedules blocks access; altering scores corrupts accuracy.",
    },
    practice: {
      prompt:
        "Why does an unencrypted Man-in-the-Middle (MitM) interception on an open café Wi-Fi hotspot threaten BOTH Confidentiality and Integrity simultaneously?",
      choices: [
        "Because the café router erases every locally stored document on the laptop's SSD drive",
        "Because MitM interception only drains laptop battery power without inspecting traffic",
        "Because an interceptor can read plaintext credentials AND modify packets in transit",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fictional attack vector on the left to the concrete harm it inflicts on sensitive data on the right.",
      pairs: [
        ["Phishing look-alike login page", "Confidentiality breach: harvests credentials to export private personal records"],
        ["SQL injection on unsanitized form", "Integrity breach: alters or injects unauthorized values directly inside database tables"],
        ["Ransomware disk encryption", "Availability breach: scrambles operational files so authorized staff cannot access them"],
        ["Distributed Denial of Service (DDoS)", "Availability breach: floods network and server queues so legitimate requests time out"],
      ],
    },
    check: {
      prompt:
        "A student downloads an unofficial \"free frame-rate booster\" executable from a forum, which silently installs a background keylogger. Which chain accurately traces how this malware compromises sensitive data?",
      choices: [
        "Captures keystrokes -> exfiltrates passwords remotely -> attacker opens private accounts",
        "Overheats keyboard switches -> powers off the display -> deletes local router firmware",
        "Encrypts campus internet lines -> blocks web domains -> restores passwords automatically",
      ],
      correct: 0,
    },
    reteach:
      "When reading any fictional cybersecurity incident, trace three quick links: Entry -> Action -> Impact on C, I, or A. Ask: Did an outsider READ data they shouldn't see? That's Confidentiality. Did an outsider CHANGE data so it can no longer be trusted? That's Integrity. Did an outsider BLOCK authorized people from reaching the data or service? That's Availability. Many real attacks hit more than one pillar—ransomware can exfiltrate files first (Confidentiality) and then encrypt them (Availability)—so tracing the full step-by-step path keeps your analysis sharp.",
    transfer: {
      setting: "Community clinic update audit",
      prompt:
        "In a tabletop drill for a community clinic, a compromised vendor software update silently installs malicious code inside the appointment server. How could that supply-chain attack harm sensitive patient data?",
      choices: [
        "Supply-chain malware changes only desktop screen colors and never reaches backend tables",
        "Trusted update privileges let it exfiltrate records (Confidentiality) or alter doses (Integrity)",
        "Clinics running signed vendor installers are mathematically immune to data tampering risks",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a fictional school-newspaper CMS incident, an outsider guesses a reused weak admin password with no MFA and quietly edits published student-election poll numbers from 52% to 38% without locking out editors. Which analysis accurately traces the incident?",
      choices: [
        "Integrity breach via weak password; backups alone miss silent edits without MFA and audit logs",
        "Availability breach because newspaper editors were permanently locked out of their CMS logins",
        "No security harm because public newspaper webpages contain zero data requiring integrity care",
      ],
      correct: 0,
      rubric: {
        what: "tracing how malware and network or web attacks expose, alter, or disrupt sensitive data across the CIA triad",
        notYet:
          "Treats every cyberattack as simply crashing a computer without distinguishing disclosure, tampering, and access disruption.",
        partly:
          "Names the attack type accurately yet confuses confidentiality, integrity, and availability impacts or skips intermediate steps.",
        yes: "Traces fictional attack chains from entry mechanism to concrete Confidentiality, Integrity, and Availability impacts accurately.",
      },
    },
  },

  "csta.3a-ni-06": {
    materials:
      "defense-in-depth control cards, budget-feasibility matrices, and ethical-impact checklists",
    stimulus:
      "Security Control Options — Volunteer Neighborhood Food Bank\nContext: $300/year IT budget, 12 volunteers using a shared check-in tablet and cloud dietary-needs list.\nCandidate Controls:\n  Control 1: Unique volunteer logins with least-privilege roles + authenticator-app MFA ($0–$120/yr).\n  Control 2: Enforced HTTPS (TLS) + automated encrypted daily cloud backups ($60/yr).\n  Control 3: 24/7 staffed enterprise Security Operations Center ($95,000/yr).\n  Control 4: Mandatory third-party iris/facial biometric tracking for all food-bank visitors (high cost + dignity/privacy harm).",
    teach:
      "Effective cybersecurity is never about buying the most expensive or invasive tool on the market; it is about recommending proportionate, feasible, defense-in-depth protections matched to real threats, budgets, and ethical obligations. For a $300/year volunteer food bank, unique least-privilege accounts, multi-factor authentication, HTTPS encryption, and encrypted daily backups block the highest-probability threats—phishing, eavesdropping, and ransomware—for under $180/year. By contrast, a $95,000 operations center is financially impossible, and biometric tracking of food-bank visitors inflicts severe dignity and privacy harm unrelated to the actual risk.",
    guided: {
      prompt:
        "Based on risk reduction, budget feasibility, and ethical impact, which combination of controls from the Food Bank table is the strongest recommendation?",
      choices: [
        "Controls 3 and 4 because enterprise monitoring and visitor biometrics provide top defense",
        "Control 4 alone because scanning visitor faces removes any need for passwords or backups",
        "Controls 1 and 2 because least-privilege MFA, HTTPS, and backups fit budget and dignity",
      ],
      correct: 2,
      hint: "Check each option against the $300/year budget, practical volunteer workflow, and visitor dignity.",
    },
    practice: {
      prompt:
        "Why is enforcing the principle of least privilege—giving check-in volunteers read access to today's pickup list instead of full database export or delete permissions—one of the highest-efficiency controls available?",
      choices: [
        "It limits breach damage if one login is phished, at near-zero cost without slowing check-in",
        "It automatically patches operating-system kernel flaws without scheduling regular updates",
        "It blocks authorized check-in volunteers from reading dietary allergy notes while packing",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real-world threat scenario on the left to the most efficient, targeted technical safeguard on the right.",
      pairs: [
        ["Stolen or reused user passwords", "Multi-factor authentication (MFA) plus unique per-user accounts"],
        ["Packet eavesdropping on public Wi-Fi", "Enforced TLS / HTTPS encryption in transit"],
        ["SQL injection through web search boxes", "Parameterized database queries separating code from user input"],
        ["Ransomware encrypting live operational files", "Tested offline or immutable encrypted backups"],
      ],
    },
    check: {
      prompt:
        "A high-school robotics club considers requiring always-on webcam surveillance software on members' personal home laptops just to keep CAD robot drawings confidential. Why should the team reject that control?",
      choices: [
        "Because 3D CAD assemblies fail to render on student laptops built with integrated webcams",
        "Because home webcam spying harms family privacy when repo permissions and MFA suffice",
        "Because proctoring agents cost nothing and automatically accelerate campus Wi-Fi speeds",
      ],
      correct: 1,
    },
    reteach:
      "Filter every proposed security measure through a three-gate test: (1) Threat Fit—does it actually stop a likely attack vector here? (2) Feasibility—can this organization afford and maintain it realistically? (3) Ethical Proportionality—does the control respect people's dignity, privacy, and accessibility? Controls 1 and 2 pass all three gates for the food bank; Control 3 fails feasibility by 300x the budget; Control 4 fails both threat fit and ethical proportionality.",
    transfer: {
      setting: "Neighborhood bakery web shop",
      prompt:
        "A two-person neighborhood bakery launches online cake pre-orders on a tight budget. Which payment-security architecture is both feasible and responsible?",
      choices: [
        "Building a custom in-house database table storing customers' raw credit-card numbers and CVVs",
        "Hiring five full-time cryptographers to invent a brand-new proprietary cipher for cake orders",
        "Pairing HTTPS with a PCI-compliant hosted processor so card numbers never touch the server",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student-council election website must allow 900 students to cast one confidential ballot each with a $100 hosting budget. Which security plan best balances efficiency, feasibility, and ethical impact?",
      choices: [
        "One shared admin password for all judges, unencrypted HTTP forms, and public individual ballots",
        "SSO single-use voter tokens, separate anonymous ballots, HTTPS, rate limits, and audit logs",
        "Dedicated fingerprint-scanner hardware booths installed across all classrooms at $40,000 cost",
      ],
      correct: 1,
      rubric: {
        what: "recommending feasible, threat-matched, ethically proportionate security protections for concrete organizational scenarios",
        notYet:
          "Recommends unaffordable enterprise tools, invasive surveillance, or weak single controls mismatched to the actual threats.",
        partly:
          "Picks valid technical protections yet overlooks budget feasibility, operational maintenance, or ethical effects on users.",
        yes: "Selects proportionate defense-in-depth controls matched to real threats, constraints, and ethical impacts while explaining resulting tradeoffs clearly.",
      },
    },
  },

  "csta.3a-ni-07": {
    materials:
      "dual-trace workflow cards (attacker path vs. authorized user path) and authentication comparison strips",
    stimulus:
      "Authentication Comparison — High-School Library Checkout Terminal\nDesign X:\n  Mandatory random 16-character password change every 14 days, 2-minute idle screen lock, password managers blocked.\nDesign Y:\n  Long memorable passphrase (14+ characters) checked against breached-password lists, quick NFC staff badge tap (FIDO key), 15-minute idle lock at staffed desk.",
    teach:
      "Security measures only protect a system when real humans can actually follow them under daily workload. Comparing two protective designs rigorously means tracing TWO journeys side by side: an unauthorized actor attempting misuse, and an authorized user trying to complete their normal job. Excessive, poorly designed friction—like Design X's 14-day forced random resets and 2-minute lockouts—frequently degrades real security by driving exhausted staff toward sticky-note passwords or predictable increments like Fall2026!1 -> Fall2026!2. Modern human-centered controls such as passkeys, password managers, and step-up MFA raise attacker cost while keeping authorized workflows smooth.",
    guided: {
      prompt:
        "Trace both an unauthorized visitor and a busy librarian through Design X and Design Y. Why can Design X end up WEAKER in real-world security despite appearing stricter on paper?",
      choices: [
        "Strict resets and 2-minute locks trigger sticky-note passwords, whereas Design Y stays smooth",
        "Because 16-character passwords require fewer guesses for attackers than 14-character phrases",
        "Because NFC security keys disable encryption on circulation databases during checkout rushes",
      ],
      correct: 0,
      hint: "Look at the predictable human workarounds triggered when legitimate staff get locked out every two minutes.",
    },
    practice: {
      prompt:
        "How does step-up authentication—allowing a signed-in student to view class assignments immediately while prompting for an extra MFA confirmation only before changing account email or recovery settings—balance usability and security?",
      choices: [
        "It disables authentication completely across student accounts so assignment pages load smoothly",
        "It reserves extra MFA prompts for sensitive settings while keeping routine reading seamless",
        "It forces students to retype their full password before opening each individual homework page",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each authentication or access-control pattern on the left to its accurate security-vs-usability tradeoff on the right.",
      pairs: [
        ["Hardware FIDO security key / passkey", "Strong phishing resistance and one-tap sign-in, with modest hardware cost and backup-key planning"],
        ["Mandatory 14-day complex password rotation", "High user frustration that often triggers sticky notes and predictable password patterns"],
        ["SMS one-time login codes", "Familiar on most phones without extra apps, yet vulnerable to SIM-swap interception and poor cell signal"],
        ["Context-aware session timeout", "Balances shared-kiosk walk-away risk against constant mid-task interruption at staffed workstations"],
      ],
    },
    check: {
      prompt:
        "A community health portal installs a warped visual-text CAPTCHA with no audio or accessible alternative to block automated account signups. Tracing both authorized patients and automated bots, what is the realistic outcome?",
      choices: [
        "Every automated bot is blocked permanently while blind and low-vision patients log in smoothly",
        "Both patients and automated bots experience identical zero-friction appointment registration",
        "Blind and screen-reader patients get blocked while vision bots solve warped text anyway",
      ],
      correct: 2,
    },
    reteach:
      "Never judge a security feature solely by how annoying it feels—annoyance is not security! Draw two swim lanes on paper: Lane 1 traces an attacker (guessing passwords, phishing a link, walking up to an unattended desk); Lane 2 traces an authorized worker during peak rush. If Lane 2 triggers constant workarounds like shared sticky notes or propping doors open, the design is failing both lanes. Favor controls like passkeys, password managers, and risk-based step-up prompts that make Lane 1 dramatically harder while making Lane 2 easier.",
    transfer: {
      setting: "Hospital emergency tablet",
      prompt:
        "Emergency-room nurses wearing sterile medical gloves must check patient allergy alerts on bedside tablets. Comparing a 20-character typed password on every screen wake against an encrypted proximity badge tap plus 4-digit PIN, which assessment is soundest?",
      choices: [
        "Badge tap plus 4-digit PIN gives two-factor security without gloved typing delays or sticky notes",
        "Typing 20 random characters through medical gloves is safer because nurses never tape passwords",
        "Removing authentication from hospital tablets entirely is the sole way to support gloved work",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A high-school newspaper compares two draft-sharing policies: Option 1 sets every article folder to \"Anyone with the link can edit\" with zero login; Option 2 uses existing school single sign-on (SSO) with one-click role groups (Editors edit, Reporters suggest, Advisors publish). Compare both across an unauthorized outsider and a student reporter.",
      choices: [
        "Option 1 offers stronger integrity because random web links cannot be forwarded outside campus",
        "Option 2 blocks anonymous edits while keeping reporting smooth via school SSO and preset roles",
        "Option 2 stops student reporters from drafting stories because role permissions block comments",
      ],
      correct: 1,
      rubric: {
        what: "comparing security designs by tracing both unauthorized threat paths and authorized user workflows",
        notYet:
          "Equates maximum user inconvenience with maximum security or ignores unauthorized threats purely to maximize convenience.",
        partly:
          "Traces either the attacker impact or the authorized user experience accurately yet leaves the other half unexamined.",
        yes: "Traces both unauthorized attempts and legitimate workflows side by side, diagnosing counterproductive friction and favoring high-usability, high-security controls.",
      },
    },
  },

  "csta.3a-ni-08": {
    materials:
      "security rollout timeline cards, compatibility-audit checklists, and rollback/recovery worksheets",
    stimulus:
      "Security Change Rollout Comparison — Mandatory App-Based MFA for 1,400 Students\nPlan A (Unplanned \"Big Bang\"):\n  Turn on strict smartphone-app MFA Sunday at 23:59 with zero advance notice, no non-phone option, and no help-desk recovery workflow.\nPlan B (Staged Rollout):\n  Week 1–2: Pilot with 100 volunteers & fix edge cases.\n  Week 3–4: Issue FIDO hardware keys or printed backup codes for students without phones; open opt-in enrollment + help desk.\n  Week 5: Enforce MFA alongside tested identity-verified account recovery and rollback criteria.",
    teach:
      "Selecting a strong cybersecurity control is only half the engineering job; safely introducing, maintaining, and recovering from that change determines whether the rollout succeeds or causes a major outage. Flipping a security switch overnight—as in Plan A—locks out legitimate users who lack smartphones, breaks legacy classroom tools silently, and floods support teams with unverified unlock requests that attackers can socially engineer. Disciplined security engineering uses audit/log-only dry runs, small pilot cohorts, equitable hardware or backup-code fallbacks, documented recovery procedures, and ongoing patching ownership before hard enforcement.",
    guided: {
      prompt:
        "What Monday-morning operational breakdown occurs under Plan A (Unplanned \"Big Bang\"), and how does Plan B (Staged Rollout) prevent it?",
      choices: [
        "Plan A drains student laptop batteries overnight, while Plan B replaces classroom wall outlets",
        "Plan A locks out non-phone and unenrolled users at once; Plan B pilots and issues backup keys",
        "Plan A encrypts campus Wi-Fi permanently, while Plan B drops all login checks after Week 5",
      ],
      correct: 1,
      hint: "Trace what happens to students who do not carry personal smartphones or have not set up an authenticator app before Monday morning.",
    },
    practice: {
      prompt:
        "Before enabling full-disk encryption across 80 shared classroom laptops, which recovery consequence must the IT team solve upfront?",
      choices: [
        "Disabling operating-system security patches permanently so disk headers stay frozen",
        "Posting each laptop's decryption password on the classroom whiteboard for shared use",
        "Escrowing recovery keys in a secured vault so forgotten logins do not wipe coursework",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each security-change lifecycle phase on the left to the concrete operational step that supports it on the right.",
      pairs: [
        ["Audit mode and small pilot", "Logs what a new rule would block on 100 test accounts before affecting the whole campus"],
        ["Equitable access and training", "Issues hardware keys or backup codes and runs enrollment workshops ahead of enforcement"],
        ["Ongoing operational maintenance", "Assigns clear owners to renew TLS certificates, rotate keys, and review alerts monthly"],
        ["Tested rollback and recovery", "Maintains verified backups and break-glass unlock steps if enforcement breaks critical tools"],
      ],
    },
    check: {
      prompt:
        "A district firewall administrator immediately blocks all non-standard outbound network ports to stop malware beacons, inadvertently breaking the robotics team's simulator server and the science rooftop weather-station upload. Which rollout practice would have surfaced those legitimate dependencies safely?",
      choices: [
        "Running the firewall policy in log-only audit mode first to allowlist valid school ports",
        "Leaving every inbound and outbound campus firewall port permanently open to all traffic",
        "Blocking outbound ports silently and waiting for science classes to file emergency tickets",
      ],
      correct: 0,
    },
    reteach:
      "Treat every cybersecurity upgrade like replacing a bridge deck on an active highway—you never demolish all lanes on Sunday night without building detour lanes first. Walk through four operational questions before enforcing any change: (1) Who or what legacy tool could break? Test in log-only/pilot mode first. (2) Who needs an equitable alternative (like a hardware key instead of a smartphone)? (3) Who owns ongoing upkeep like certificate renewal next year? (4) How do we recover locked accounts or roll back cleanly if an unexpected glitch strikes?",
    transfer: {
      setting: "Local credit union TLS upgrade",
      prompt:
        "A local credit union plans to retire an outdated, insecure TLS 1.0 encryption protocol on its online banking server. Which migration sequence handles security and member impact responsibly?",
      choices: [
        "Keep broken TLS 1.0 enabled permanently so no member ever has to update an aging browser",
        "Shut off TLS 1.0 unannounced on payday so old browsers discover the cutoff via errors",
        "Audit TLS 1.0 logs, mail update guides early, offer support, and cut over on a set date",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student-club web portal must migrate from plaintext HTTP and weak MD5 password hashes to HTTPS with salted Argon2 password hashing. Which implementation plan manages transition, maintenance, and recovery consequences best?",
      choices: [
        "Back up data, test auto-renewed HTTPS before HSTS, upgrade hashes to Argon2 on login, and keep rollback ready",
        "Wipe the accounts table without backups, force 1-year HSTS before installing TLS, and email plaintext passwords",
        "Relabel the page \"Encrypted\" while leaving MD5 hashes alone because Argon2 requires members to buy new phones",
      ],
      correct: 0,
      rubric: {
        what: "planning deployment, compatibility, maintenance, and recovery tradeoffs when implementing cybersecurity changes",
        notYet:
          "Proposes abrupt enforcement without pilot checks, equitable fallbacks, ongoing maintenance ownership, or rollback recovery plans.",
        partly:
          "Plans initial communication or piloting accurately yet omits long-term maintenance tasks or account/system recovery contingencies.",
        yes: "Designs staged security rollouts incorporating audit/pilot testing, equitable alternatives, ongoing maintenance ownership, and verified recovery or rollback plans.",
      },
    },
  },
};
