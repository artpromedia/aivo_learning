/**
 * K12-9 Wave 3 authored skill-lesson source: Coding Grade 6 / CSTA Level 2
 * (`coding`, 23 Grade 6 skills across Algorithms & Programming, Computing
 * Systems, Data & Analysis, Impacts of Computing, and Networks & the Internet).
 *
 * Tutor: Pixel · Graphs: `k12w2-coding-k-8`, `csta-coding-3-12`
 * Middle-school computer science lessons featuring concrete pseudocode traces,
 * variable state tables, nested loops with compound conditionals, modular
 * decomposition, parameterized procedures, user-centered iteration, licensed
 * reuse and attribution, systematic boundary/regression testing, sprint
 * dependency tracking, maintainable documentation, HCI redesign, sensor-to-
 * actuator pipelines, single-variable hardware fault logs, dual data encoding
 * schemes, dataset cleaning logs, simulation calibration, societal computing
 * trade-offs, bias/accessibility audits, crowdsourcing representation checks,
 * privacy-vs-public visibility decisions, packet protocols, layered security,
 * and classroom encryption models contrasted with real security.
 */

export const lessons = {
  // =========================================================================
  // ALGORITHMS & PROGRAMMING (10 skills)
  // =========================================================================

  "csta.2-ap-10": {
    materials:
      "dry-erase flowchart diamond and rectangle tiles, pseudocode trace strips, and a three-column counter table",
    stimulus:
      "Library Return-Cart Sorting Algorithm (Pseudocode)\nSET repairCount = 0, holdCount = 0, shelfCount = 0\nWHILE cart is not empty:\n  book = takeNextBook(cart)\n  IF book.isDamaged == true THEN\n    sendToRepair(book)\n    repairCount = repairCount + 1\n  ELSE IF book.hasHold == true THEN\n    sendToHoldShelf(book)\n    holdCount = holdCount + 1\n  ELSE\n    sendToStacks(book)\n    shelfCount = shelfCount + 1\nEND WHILE\nPRINT repairCount, holdCount, shelfCount",
    teach:
      "Flowcharts and pseudocode let programmers plan an algorithm in plain structured steps before writing code in any specific language. In the Library Return-Cart algorithm, the WHILE loop repeats the same inspection cycle until the cart is empty, and an IF / ELSE IF / ELSE decision chain routes each book down exactly one branch. Order inside a chained conditional matters: because book.isDamaged is checked before book.hasHold, a torn book that also has a hold goes to repair first rather than straight to a waiting reader. Tracing each item through every diamond and counter update ensures another person can verify every route through the plan.",
    guided: {
      prompt:
        "Trace the Library Return-Cart Sorting Algorithm on a cart containing four books: (1) intact with hold, (2) damaged with hold, (3) intact with no hold, and (4) intact with hold. What final counts does the algorithm print?",
      choices: [
        "repairCount = 1, holdCount = 2, shelfCount = 1",
        "repairCount = 1, holdCount = 3, shelfCount = 0",
        "repairCount = 0, holdCount = 3, shelfCount = 1",
      ],
      correct: 0,
      hint: "Follow book (2) carefully: once the IF book.isDamaged branch runs, the ELSE IF branch is skipped for that book.",
    },
    practice: {
      prompt:
        "Suppose a student replaces ELSE IF book.hasHold with a second separate IF book.hasHold statement underneath the damage check. What happens when a book is both damaged and on hold?",
      choices: [
        "The loop stops early after that book and leaves the rest of the cart unsorted",
        "That book triggers both branches, raising repairCount and holdCount for one item",
        "The book bypasses every branch and falls directly into the general stacks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each flowchart or pseudocode structure to the control role it performs inside an algorithm.",
      pairs: [
        ["WHILE cart is not empty", "Repeats a block until a stopping condition is reached"],
        ["IF / ELSE IF / ELSE chain", "Routes one item into a single mutually exclusive path"],
        ["SET repairCount = 0 before the loop", "Initializes a counter so tallies start cleanly"],
        ["Decision diamond arrow looping back up", "Returns control to check the next item in line"],
      ],
    },
    check: {
      prompt:
        "A concert-booth flowchart repeats WHILE queueLength > 0 AND ticketsLeft > 0, handing out one ticket per cycle and reducing both variables by 1. If queueLength starts at 5 and ticketsLeft starts at 2, when does the loop finish?",
      choices: [
        "After 5 cycles, leaving ticketsLeft at -3 and queueLength at 0",
        "After 3 cycles, leaving ticketsLeft at 0 and queueLength at 2",
        "After 2 cycles, leaving ticketsLeft at 0 and queueLength at 3",
      ],
      correct: 2,
    },
    reteach:
      "Think of a flowchart as a train yard where every switch sends a car onto just one track at a time. Draw three columns on paper—repairCount, holdCount, and shelfCount—and move a token down the pseudocode line by line for one book at a time. When an IF condition evaluates to true, follow only its indented lines and jump straight past every attached ELSE IF and ELSE to the end of the loop. Only after you reach END WHILE do you loop back up to check whether another book remains in the cart.",
    transfer: {
      setting: "Museum audio-guide kiosk",
      prompt:
        "A museum audio-guide flowchart reads exhibit numbers from a visitor's playlist until it reaches the word EXIT or plays 5 stops. If the list reads [1, 4, EXIT, 7], which exhibits play?",
      choices: [
        "Only exhibits 1 and 4 play because EXIT stops the loop before reaching 7",
        "Exhibits 1, 4, and 7 all play because the playlist holds fewer than 5 numbers",
        "Only exhibit 1 plays because EXIT cancels every entry except the opening item",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A recycling-line algorithm routes each item with: IF material == 'glass' -> glassBin; ELSE IF isClean == false -> trashBin; ELSE -> mixedBin. Trace four items: (plastic, clean), (glass, unwashed), (paper, unwashed), (aluminum, clean). What are the final bin counts?",
      choices: [
        "glassBin = 0, trashBin = 2, mixedBin = 2",
        "glassBin = 1, trashBin = 1, mixedBin = 2",
        "glassBin = 1, trashBin = 2, mixedBin = 1",
      ],
      correct: 1,
      rubric: {
        what: "Tracing a multi-branch conditional inside a loop accurately across every item",
        notYet:
          "Counts items across multiple mutually exclusive branches or skips the branch ordering when conditions overlap.",
        partly:
          "Tracks simple items through the loop accurately, needing one cue to resolve an item matching two conditions by branch order.",
        yes:
          "Traces every input through the loop and ordered conditional chain to produce exact final counts and explains why each route was chosen.",
      },
    },
  },

  "csta.2-ap-11": {
    materials:
      "variable state-box cards labeled with name, data type, and current value, plus dry-erase pens",
    stimulus:
      "Robotics Rover Telemetry Script\nSET batteryPercent = 78        // Number (integer)\nSET roverCode = \"04B\"          // String (text)\nSET isDocked = false           // Boolean (true/false)\n\nbatteryPercent = batteryPercent - 15\nroverCode = roverCode + \"-NORTH\"\nisDocked = (batteryPercent <= 20)",
    teach:
      "Variables act like labeled storage containers whose names tell another programmer exactly what each value represents. Good names such as batteryPercent, roverCode, and isDocked beat cryptic letters like x or b because anyone reading the script can see each variable's job immediately. Choosing the right data type is equally critical: numbers support arithmetic like subtraction, strings preserve exact text characters including leading zeros and hyphens, and booleans hold strictly true or false states produced by comparisons. Tracking each assignment line from top to bottom reveals how operations transform stored values over time.",
    guided: {
      prompt:
        "Trace the Robotics Rover Telemetry Script line by line from its initial values through the three update statements. What values are stored when the script finishes?",
      choices: [
        "batteryPercent = 63, roverCode = \"4B-NORTH\", isDocked = true",
        "batteryPercent = 63, roverCode = \"04B-NORTH\", isDocked = false",
        "batteryPercent = 93, roverCode = \"04B-NORTH\", isDocked = false",
      ],
      correct: 1,
      hint: "Compute 78 minus 15 first, keep every character inside the quotes for roverCode, and test whether 63 is less than or equal to 20.",
    },
    practice: {
      prompt:
        "A school robotics log must store a locker code written as \"07\" so the printed badge always shows two digits. Why should the programmer store that value as a String instead of a Number?",
      choices: [
        "Strings take up zero memory inside a program while numeric values slow loops down",
        "Numbers can never hold two digits unless converted into a boolean flag first",
        "Numeric types drop leading zeros like the 0 in 07, whereas strings keep exact characters",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each program value and operation to the data type that fits it cleanly.",
      pairs: [
        ["stepCount = stepCount + 12", "Number"],
        ["badgeLabel = \"09\" + \"-LAB\"", "String"],
        ["alarmActive = (tempCelsius > 30)", "Boolean"],
        ["zipCode = \"02138\"", "String"],
      ],
    },
    check: {
      prompt:
        "A game script starts with points = 12, multiplier = 3, and hasShield = true. It then runs points = points + (4 * multiplier) followed by hasShield = NOT hasShield. What are the updated values?",
      choices: [
        "points = 24 and hasShield = false",
        "points = 48 and hasShield = false",
        "points = 24 and hasShield = true",
      ],
      correct: 0,
    },
    reteach:
      "Sketch three separate boxes on scrap paper and write the variable name and type at the top of each box. When an assignment statement such as batteryPercent = batteryPercent - 15 runs, evaluate the right-hand side using the old value inside the box (78 - 15 = 63), then cross out 78 and write 63. Never treat quoted text like \"04\" as a quantity you can divide, and remember that a comparison like (63 <= 20) produces a boolean answer—true or false—rather than a number.",
    transfer: {
      setting: "Library self-checkout database",
      prompt:
        "You are designing variables for a library book checkout screen: a shelf code \"008\", the count of renewals left (2), and whether the item is overdue (true). Which variable setup uses descriptive names and fitting data types?",
      choices: [
        "a = 8 (Number), b = \"2\" (String), c = \"yes\" (String)",
        "shelfCode = \"008\" (String), renewalsLeft = 2 (Number), isOverdue = true (Boolean)",
        "shelfCode = 008 (Number), renewalsLeft = true (Boolean), isOverdue = 2 (Number)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A study-room script initializes seatsOpen = 10, roomTag = \"A\", and isFull = false. First 6 students sign in (seatsOpen = seatsOpen - 6), then 4 more sign in (seatsOpen = seatsOpen - 4), then roomTag = roomTag + \"12\", and finally isFull = (seatsOpen == 0). What are the final values?",
      choices: [
        "seatsOpen = 4, roomTag = \"A12\", isFull = false",
        "seatsOpen = 0, roomTag = \"12A\", isFull = false",
        "seatsOpen = 0, roomTag = \"A12\", isFull = true",
      ],
      correct: 2,
      rubric: {
        what: "Selecting descriptive variable names, appropriate data types, and tracing sequential updates accurately",
        notYet:
          "Confuses strings with numbers, leaves out a sequential reassignment, or treats a boolean comparison as a numeric result.",
        partly:
          "Tracks numeric and string updates accurately, needing one cue to update the boolean state from the latest variable value.",
        yes:
          "Assigns clear names and fitting data types and traces arithmetic, string joining, and boolean comparison updates with complete accuracy.",
      },
    },
  },

  "csta.2-ap-12": {
    materials:
      "a laminated 2x3 greenhouse tray grid, condition tokens (AND, OR, NOT), and a dry-erase trace table",
    stimulus:
      "Greenhouse Watering Grid (2 Benches x 3 Trays = 6 Trays)\nSET watered = 0\nFOR bench = 1 TO 2:\n  FOR tray = 1 TO 3:\n    IF (moisture < 30 AND NOT sensorError) OR isSeedling THEN\n      waterTray(bench, tray)\n      watered = watered + 1\nEND FOR\n\nTray Data (moisture, sensorError, isSeedling):\nBench 1: Tray 1 (22, false, false), Tray 2 (18, true, false), Tray 3 (55, false, true)\nBench 2: Tray 1 (40, false, false), Tray 2 (25, false, false), Tray 3 (60, true, true)",
    teach:
      "Complex programs often place one loop inside another to visit two-dimensional grids—like rows and columns—while using compound conditionals to combine multiple rules. In the Greenhouse Watering Grid, each step of the outer bench loop runs the entire inner tray loop from 1 to 3, producing 2 × 3 = 6 total inspections. Inside the loop, the compound rule (moisture < 30 AND NOT sensorError) OR isSeedling evaluates parentheses first: AND requires both left and right sides to be true, NOT flips true to false, and OR succeeds if either side is true. Because isSeedling sits outside the parentheses after OR, a seedling tray gets watered even when its moisture reading is high.",
    guided: {
      prompt:
        "Trace the Greenhouse Watering Grid across all six trays in the stimulus table. What is the final value of watered after both loops finish?",
      choices: [
        "watered = 2, because only dry trays without sensor errors qualify",
        "watered = 3, because Bench 2 Tray 3 is blocked by sensorError",
        "watered = 4, because Bench 1 Trays 1 & 3 and Bench 2 Trays 2 & 3 satisfy the rule",
      ],
      correct: 2,
      hint: "Test each tray separately: evaluate (moisture < 30 AND NOT sensorError) first, then combine that result with OR isSeedling.",
    },
    practice: {
      prompt:
        "If the school greenhouse expands to 4 benches with 5 trays per bench, how many times will the inner IF statement execute during one full run of the nested loops?",
      choices: [
        "20 times, because the inner loop of 5 trays runs once for each of the 4 benches",
        "9 times, because nested loops add the outer count and the inner count together",
        "5 times, because the inner loop runs only during the final iteration of the outer loop",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each compound boolean expression to the exact situation in which it evaluates to true.",
      pairs: [
        ["moisture < 30 AND NOT sensorError", "Dry reading from a working sensor"],
        ["moisture < 30 OR isSeedling", "Either dry soil or a young seedling tray"],
        ["NOT (moisture < 30)", "Soil moisture is 30 or higher"],
        ["sensorError AND isSeedling", "Faulty sensor mounted on a seedling tray"],
      ],
    },
    check: {
      prompt:
        "Suppose a coder moves the parentheses in the stimulus rule to: moisture < 30 AND (NOT sensorError OR isSeedling). How does that change the result for Bench 1, Tray 3 (55, false, true)?",
      choices: [
        "Bench 1, Tray 3 is still watered because isSeedling remains true inside the parentheses",
        "Bench 1, Tray 3 is no longer watered because moisture < 30 is false on the left of AND",
        "Bench 1, Tray 3 gets watered twice because both sides of OR evaluate to true",
      ],
      correct: 1,
    },
    reteach:
      "Read a nested loop like a clock: the outer loop is the hour hand, and the inner loop is the minute hand that completes a full trip for every single click of the hour hand. For compound conditions, draw a mini truth table with three columns: Left Clause, Right Clause, and Combined Result. Remember that AND is strict (both parts must be true), whereas OR is generous (only one part needs to be true), and parentheses decide which pair joins first.",
    transfer: {
      setting: "Auditorium accessible-seat finder",
      prompt:
        "A booking script loops through 3 auditorium rows with 4 seats per row and highlights seats where isOpen AND (isAisle OR hasRampAccess). A seat has isOpen = true, isAisle = false, hasRampAccess = true. What does the script do for that seat and how many total seats does it inspect?",
      choices: [
        "It skips the seat because isAisle is false, and inspects 7 seats in total",
        "It highlights the seat because hasRampAccess is true, and inspects 7 seats in total",
        "It highlights the seat because isOpen and at least one access option are true, and inspects 12 seats in total",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A school building script checks 3 floors with 4 classrooms per floor using: IF NOT isOccupied AND (lightsOn OR projectorOn) THEN powerOff(). How many room checks occur, and which classroom triggers powerOff()?",
      choices: [
        "12 room checks; a room with isOccupied = false, lightsOn = false, projectorOn = true triggers powerOff()",
        "7 room checks; a room with isOccupied = true, lightsOn = true, projectorOn = true triggers powerOff()",
        "12 room checks; a room with isOccupied = false, lightsOn = false, projectorOn = false triggers powerOff()",
      ],
      correct: 0,
      rubric: {
        what: "Computing nested loop iteration counts and evaluating compound boolean conditionals accurately",
        notYet:
          "Adds loop bounds instead of multiplying them or ignores NOT/parentheses when evaluating AND and OR clauses.",
        partly:
          "Determines either the nested iteration count or the compound condition outcome, needing one cue to combine both.",
        yes:
          "Multiplies outer and inner loop counts accurately and evaluates nested AND, OR, and NOT expressions with correct grouping.",
      },
    },
  },

  "csta.2-ap-13.decomposition": {
    materials:
      "index cards labeled Input, Responsibility, and Output, plus a modular architecture diagram mat",
    stimulus:
      "Cafeteria Pre-Order App — Modular Plan\nModule 1: loadMenu(dayName)                -> returns list of available meals and prices\nModule 2: checkAllergens(items, allergies) -> returns list of flagged food warnings\nModule 3: calcTotal(items, discountRate)   -> returns final price as a Number\nModule 4: buildReceipt(student, items, total) -> returns printable receipt String",
    teach:
      "Decomposition means breaking a large software problem into smaller, focused subproblems where each part owns one clear responsibility. In the Cafeteria Pre-Order App, loading the daily menu, checking student allergens, computing the total price, and formatting the receipt are separated into four modules with explicit inputs and outputs. Separating responsibilities makes programs easier to build, test, and update: if the district changes its lunch discount rule, a programmer only edits calcTotal without risking accidental bugs in checkAllergens or loadMenu. Clear input-output boundaries also let teammates work on different modules at the same time.",
    guided: {
      prompt:
        "Look at the Cafeteria Pre-Order App Modular Plan. If the school adds a new nut-free label rule to flag risky ingredients, which module should the programmer update and why?",
      choices: [
        "Only checkAllergens, because allergen inspection is isolated in that module with its own clear output",
        "All four modules equally, because every module must re-scan student allergies before running",
        "Only buildReceipt, because the final printed text decides which ingredients belong on the menu",
      ],
      correct: 0,
      hint: "Find the single module whose stated job is matching selected meal items against a student's allergy list.",
    },
    practice: {
      prompt:
        "A student writes one 250-line script that reads the menu, checks allergies, calculates totals, and draws buttons all inside a single loop. What practical risk does that monolithic design create during code review?",
      choices: [
        "Computers refuse to execute scripts longer than 100 lines unless split into separate files",
        "A bug in price math is tangled with menu and display code, making isolated testing much harder",
        "Putting every job in one loop prevents the program from using variables or conditionals",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each feature request for the Cafeteria Pre-Order App to the module that owns that responsibility.",
      pairs: [
        ["Hide Tuesday tacos on Friday mornings", "loadMenu"],
        ["Warn a student when sesame appears in a sauce", "checkAllergens"],
        ["Apply a 10% reduced-price meal discount", "calcTotal"],
        ["Add the pickup window time to the printed summary", "buildReceipt"],
      ],
    },
    check: {
      prompt:
        "Which input-output contract best defines a clean subproblem for checking whether a library book can be renewed?",
      choices: [
        "Input: whole library catalog | Output: repaint the entire screen and email every teacher",
        "Input: student favorite color | Output: sort all books alphabetically and play a chime",
        "Input: currentRenewals and hasHold | Output: boolean canRenew plus a short reason text",
      ],
      correct: 2,
    },
    reteach:
      "Imagine running a school stage production where one person tried to sew costumes, operate spotlights, sell tickets, and conduct the band simultaneously—one mistake would stall the whole show. Software decomposition assigns each backstage crew one clear job and tells them exactly what they receive and what they hand off next. Before writing code, write one index card per subproblem with three lines: Name, Inputs Needed, and Output Returned. If a card needs the word 'and' three times to describe its job, split it into two smaller cards.",
    transfer: {
      setting: "School podcast directory app",
      prompt:
        "Your club is planning a middle-school podcast app where students search episodes by topic, view transcripts, and track played minutes. Which breakdown divides the app cleanly by responsibility?",
      choices: [
        "filterEpisodes(topic), loadTranscript(episodeId), and updateListeningLog(studentId, minutes)",
        "runEverythingPart1(), runEverythingPart2(), and runEverythingPart3() split every 40 lines",
        "buttonColorModule(), screenFontModule(), and combineAllAudioAndSearch()",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A team must build an interactive bus-delay alert tool that reads live route times, compares each bus against its scheduled arrival, and sends a banner only for buses delayed more than 5 minutes. Which decomposition defines clear non-overlapping subproblems with explicit data handoffs?",
      choices: [
        "One giant checkAndSendEverything() block plus two empty helper stubs reserved for colors",
        "fetchRouteTimes() -> raw times; computeDelays(raw, schedule) -> delayed list; formatAlertBanner(delayed) -> display text",
        "formatAlertBanner() -> raw GPS; fetchRouteTimes() -> banner fonts; computeDelays() -> bus driver names",
      ],
      correct: 1,
      rubric: {
        what: "Decomposing a programming problem into cohesive modules with clear input and output contracts",
        notYet:
          "Keeps unrelated responsibilities bundled together or splits tasks arbitrarily by line count without clear input/output handoffs.",
        partly:
          "Identifies sensible subproblems for the project, needing one cue to specify exact inputs and outputs passed between modules.",
        yes:
          "Divides the problem into focused, non-overlapping modules with clear input-output contracts that simplify coding, testing, and review.",
      },
    },
  },

  "csta.2-ap-14": {
    materials:
      "parameterized procedure template strips, argument slot cards, and a geometry protractor overlay",
    stimulus:
      "Parameterized Geometry & Club-Budget Procedures\n\nPROCEDURE drawRegularShape(sides, edgeLength):\n  turnAngle = 360 / sides\n  REPEAT sides TIMES:\n    moveForward(edgeLength)\n    turnRight(turnAngle)\n\nPROCEDURE calcTripCost(students, ticketPrice, busFlatFee):\n  RETURN (students * ticketPrice) + busFlatFee",
    teach:
      "A procedure packages a reusable sequence of commands under one clear name, and parameters act as named placeholders that accept different input values—called arguments—each time the procedure runs. Instead of writing separate drawSquare, drawPentagon, and drawHexagon routines with nearly identical loops, drawRegularShape(sides, edgeLength) computes turnAngle = 360 / sides automatically for any polygon. Likewise, calcTripCost(students, ticketPrice, busFlatFee) works for every grade-level field trip just by passing fresh numbers into its parameter slots. Organizing code with parameterized procedures removes copy-paste clutter and keeps updates in one single place.",
    guided: {
      prompt:
        "Trace the call drawRegularShape(6, 40) using the stimulus procedure. What figure does it draw, and what angle does it turn at each corner?",
      choices: [
        "A 6-sided hexagon with edges of 6 steps and turns of 40 degrees",
        "A 6-sided hexagon with edges of 40 steps and turns of 60 degrees",
        "A 40-sided polygon with edges of 6 steps and turns of 9 degrees",
      ],
      correct: 1,
      hint: "Match the first argument (6) to sides and the second (40) to edgeLength, then divide 360 by sides.",
    },
    practice: {
      prompt:
        "Using calcTripCost(students, ticketPrice, busFlatFee) from the stimulus, what value is returned by calcTripCost(24, 8, 120)?",
      choices: [
        "152, because the procedure adds all three arguments together directly",
        "2880, because the procedure multiplies busFlatFee by the student count",
        "312, because 24 times 8 equals 192 and adding 120 yields 312",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each procedure call to the exact output or shape behavior it produces.",
      pairs: [
        ["drawRegularShape(4, 50)", "Draws a square with 90-degree turns"],
        ["drawRegularShape(5, 30)", "Draws a pentagon with 72-degree turns"],
        ["calcTripCost(15, 10, 95)", "Returns 245"],
        ["calcTripCost(10, 6, 80)", "Returns 140"],
      ],
    },
    check: {
      prompt:
        "A coder currently has four separate procedures: drawSmallSquare(), drawBigSquare(), drawSmallTriangle(), and drawBigTriangle(). What is the main engineering advantage of replacing all four with drawRegularShape(sides, edgeLength)?",
      choices: [
        "One parameterized procedure handles any polygon and size, and any fix is made in just one place",
        "Parameterized procedures eliminate the need to ever pass input numbers when calling code",
        "Combining procedures into one forces every shape to share the exact same edge length",
      ],
      correct: 0,
    },
    reteach:
      "Think of a parameterized procedure like a customizable recipe card with blank fill-in lines: 'Bake [count] muffins at [temp] degrees.' The parameter names inside the procedure header (sides, edgeLength) are the labeled blanks, while the arguments in the call drawRegularShape(6, 40) are the specific numbers you pencil in for that run. Always match arguments in the exact order of the parameters—first goes to first, second goes to second—so the right values land in the right calculations.",
    transfer: {
      setting: "Print-shop poster label generator",
      prompt:
        "A print-shop helper is defined as PROCEDURE printLabel(title, copies, fontSize). A student accidentally calls printLabel(30, \"Science Fair\", 18). Why does that call misbehave?",
      choices: [
        "Procedures can only accept two parameters at a time in middle-school code",
        "The arguments are out of order, passing 30 into title and text into copies",
        "Quotation marks are forbidden inside procedure calls that also pass numbers",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A club treasurer defines PROCEDURE calcWeeklyPay(hours, hourlyRate, supplyBonus) returning (hours * hourlyRate) + supplyBonus. What does calcWeeklyPay(5, 12, 15) return, and how would you reuse it for a student working 8 hours at $10/hour with a $0 bonus?",
      choices: [
        "Returns 32; call calcWeeklyPay(10, 8, 0) to get 80",
        "Returns 135; write a brand-new procedure calcWeeklyPayNoBonus(hours, hourlyRate)",
        "Returns 75; call calcWeeklyPay(8, 10, 0) to get 80 without duplicating the procedure",
      ],
      correct: 2,
      rubric: {
        what: "Tracing arguments into named parameters and reusing one procedure across different inputs",
        notYet:
          "Swaps parameter order, duplicates the procedure instead of passing new arguments, or miscalculates the returned expression.",
        partly:
          "Evaluates one procedure call accurately, needing one cue to pass fresh arguments cleanly for a second case.",
        yes:
          "Maps arguments to parameters in exact order, evaluates the return value accurately, and reuses the same procedure with new inputs.",
      },
    },
  },

  "csta.2-ap-15": {
    materials:
      "user-testing observation sheets, sticky-note priority matrix (High Need vs. Nice-to-Have), and revision checklists",
    stimulus:
      "Middle-School Bus-Route Finder — Usability Trial Log\nUser Goal: Help 6th-grade riders check their afternoon bus bay and departure window on hallway tablets.\nFeedback A (Rider 1): \"I tapped Bus 14, and nothing showed my tap worked until the next page loaded.\"\nFeedback B (Rider 2, keyboard user): \"Pressing Tab skips the Route Search box completely.\"\nFeedback C (Teammate): \"Let's add spinning 3D confetti behind the schedule table because it looks cool.\"\nFeedback D (Rider 3): \"The bay letter sits in tiny pale-gray text—I had to lean close to read Bay C.\"",
    teach:
      "Strong software grows through iteration with real users and teammates—not guesswork. Gathering feedback is only half the cycle: a developer must filter suggestions against the stated user goal, choose targeted code changes, and then run a follow-up check to confirm the edit actually solved the problem. In the Bus-Route Finder trial log, Feedback A, B, and D point directly to concrete usability barriers (missing tap confirmation, broken keyboard focus, and low-contrast bay text), whereas Feedback C adds visual clutter that works against clear hallway reading. After implementing an improvement, re-testing with the same scenario proves the refinement works.",
    guided: {
      prompt:
        "Review the Usability Trial Log. Which suggestion should the team decline or defer because it conflicts with the stated hallway-reading goal?",
      choices: [
        "Feedback B about keyboard Tab focus skipping the Route Search box",
        "Feedback D about raising the size and contrast of the bus bay letter",
        "Feedback C about adding spinning 3D confetti behind the schedule table",
      ],
      correct: 2,
      hint: "Compare each piece of feedback against the User Goal: quick, clear afternoon bus-bay reading on hallway tablets.",
    },
    practice: {
      prompt:
        "After the team enlarges the bay text and switches it to dark navy on white to address Feedback D, what is the best way to verify that the change solved Rider 3's need?",
      choices: [
        "Have Rider 3 and another student read Bay C from normal hallway distance on the tablet",
        "Ask the coder who edited the CSS whether the font size looks bigger on their laptop",
        "Delete the old trial log immediately so earlier usability notes are no longer visible",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each piece of Bus-Route Finder user feedback to the specific program revision that addresses it.",
      pairs: [
        ["Nothing confirms a tap on Bus 14", "Add a highlighted pressed state and loading banner"],
        ["Tab key skips the Route Search box", "Fix tab-order index on the search input element"],
        ["Bay letter is too small and pale gray", "Increase font size and switch to high-contrast colors"],
        ["Teammate requests background 3D confetti", "Decline to keep schedule text calm and readable"],
      ],
    },
    check: {
      prompt:
        "During a second trial of a homework planner app, two users say they cannot tell whether 'Save' stored their entry, while one teammate asks to rename the app icon. Which change should come first and what check confirms it?",
      choices: [
        "Rename the icon first and check that the filename ends in .png",
        "Add a visible 'Saved' confirmation message and verify users can tell an entry stored cleanly",
        "Remove the Save button completely and ask users to memorize their entries instead",
      ],
      correct: 1,
    },
    reteach:
      "Follow a simple three-column feedback loop: Hear -> Change -> Check. In column 1, write the user's exact difficulty tied to the app's real purpose; in column 2, write one focused code or design edit that removes that barrier; in column 3, write an observable test you can run with a classmate to confirm the fix helped. Treating flashy ideas differently from real user barriers keeps your revisions disciplined and genuinely helpful.",
    transfer: {
      setting: "School lunch-poll web form",
      prompt:
        "Sixth graders testing a lunch-poll form report that choosing 'Gluten-Free' erases their earlier drink choice because both sections accidentally share one radio-button group name. What completes a solid feedback cycle?",
      choices: [
        "Tell voters to pick their drink second and skip editing the form code",
        "Add bright blinking borders around the radio buttons without changing their group names",
        "Give the meal and drink sections separate group names, then re-test selecting both together",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A teammate using a switch controller tests your trivia game and notes that answer cards move positions every round, making selection unpredictable. Which response turns that feedback into a verified refinement?",
      choices: [
        "Keep answer card slots in fixed screen positions and re-test several rounds with the teammate",
        "Shrink the cards so all four fit into the top-left corner without re-testing with the user",
        "Note the comment in a closed folder and keep rotating card positions for extra challenge",
      ],
      correct: 0,
      rubric: {
        what: "Selecting a user-need-aligned refinement from feedback and verifying its impact with a concrete check",
        notYet:
          "Chooses decorative edits over user barriers or makes an edit without checking whether it met the user's stated need.",
        partly:
          "Selects a relevant change from user feedback, needing one cue to define an observable follow-up check.",
        yes:
          "Prioritizes feedback tied to the stated user need, specifies a concrete program change, and checks the updated artifact with users.",
      },
    },
  },

  "csta.2-ap-16.reuse": {
    materials:
      "sample open-source license cards (MIT, CC-BY-4.0, All Rights Reserved) and a CREDITS.md template",
    stimulus:
      "Weather-Station Dashboard — External Assets & License Table\n1. SparkChart.js v2.1 | License: MIT (permits reuse with copyright + license notice) | Used for temperature graph\n2. rain-chime.ogg     | Author: L. Ortiz | License: CC-BY-4.0 (credit author + license + note edits)\n3. ProIcons Pack      | License: All Rights Reserved (paid commercial license required; no free sharing)\n4. convertTemp(c)     | Author: Classmate Maya R. | Shared in class repo for remixing with credit",
    teach:
      "Real-world software rarely starts from a completely blank screen: developers regularly combine original code with trusted libraries, classmate helpers, and openly licensed media. Before dropping any external part into a project, inspect its license terms to confirm you have permission—MIT and CC-BY-4.0 invite reuse when you include credit, whereas All Rights Reserved media cannot be copied without explicit permission or purchase. Once you wire a permitted library or sound into your own logic, leave clear attribution in both a code header comment and a CREDITS file naming the creator, resource title, license, and any edits you made.",
    guided: {
      prompt:
        "Check the External Assets & License Table. Which asset must the student leave out of their free school Weather-Station Dashboard unless the school purchases a license?",
      choices: [
        "ProIcons Pack, because its All Rights Reserved license does not permit free reuse",
        "SparkChart.js v2.1, because MIT code cannot be combined with student-written scripts",
        "rain-chime.ogg, because CC-BY-4.0 forbids using audio files inside classroom dashboards",
      ],
      correct: 0,
      hint: "Look closely at the license column to see which item requires a paid commercial license rather than attribution alone.",
    },
    practice: {
      prompt:
        "A student trims rain-chime.ogg from 4 seconds down to 1.5 seconds and triggers it inside their dashboard whenever rainfall exceeds 2 mm. What attribution satisfies the CC-BY-4.0 license?",
      choices: [
        "Writing 'Found online on a sound site' inside a private notebook that is never shared",
        "Crediting L. Ortiz, naming rain-chime.ogg, citing CC-BY-4.0, and noting the clip was trimmed",
        "Deleting the creator's name because trimming the audio clip turns it into an all-new work",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each external resource in the Weather-Station Dashboard to the proper integration and credit practice.",
      pairs: [
        ["SparkChart.js v2.1 (MIT)", "Keep copyright notice and call its chart API from your code"],
        ["rain-chime.ogg (CC-BY-4.0)", "Credit L. Ortiz, link CC-BY-4.0, and note any trimming"],
        ["ProIcons Pack (All Rights Reserved)", "Replace with original drawings or openly licensed icons"],
        ["convertTemp(c) by Maya R.", "Import helper cleanly and credit Maya R. in code comments"],
      ],
    },
    check: {
      prompt:
        "When wiring Maya R.'s convertTemp(c) helper into your weather script, what makes the project an authentic original remix rather than an uncredited copy?",
      choices: [
        "Renaming every variable inside Maya's function so nobody recognizes where it came from",
        "Pasting Maya's file alone as your entire submission without adding any dashboard features",
        "Calling convertTemp(c) inside your own alert logic while crediting Maya R. in header comments",
      ],
      correct: 2,
    },
    reteach:
      "Treat borrowed code and media like quotes in a middle-school research report: check permission first, weave the piece cleanly into your own work, and cite who made it. Use a three-part credit line right in your CREDITS file and top-of-file comment: Who created it, What file or library it is, and Under what license (plus whether you modified it). If a website shows no clear reuse license or states All Rights Reserved, either ask permission or pick an openly licensed alternative.",
    transfer: {
      setting: "School robotics competition website",
      prompt:
        "Your robotics team builds an original robot-telemetry page using an Apache-2.0 gauge library and a CC-BY-4.0 photo of a circuit board taken by S. Patel. Where should the credits live so judges and teammates can verify them?",
      choices: [
        "In the site's visible credits footer/README and in header comments beside the imported library",
        "Nowhere in the project, because open-source libraries automatically waive all credit lines",
        "Only in an email sent after the competition ends if a judge happens to ask about the photo",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student integrates an MIT-licensed calendar picker into an original homework tracker, modifies its color theme, and borrows a CC-BY-4.0 chime from D. Kim. Which attribution note is complete and accurate?",
      choices: [
        "\"Built 100% from scratch by our homework-tracker team using helpful public web tools and audio clips.\"",
        "\"Calendar: DateGrid (MIT License, copyright kept; theme edited). Audio: chime.wav by D. Kim (CC-BY-4.0).\"",
        "\"Thanks to D. Kim for building the DateGrid calendar picker and to MIT for recording the chime.wav clip.\"",
      ],
      correct: 1,
      rubric: {
        what: "Checking license permissions, integrating reused parts into original code, and writing complete attribution",
        notYet:
          "Includes restricted assets without permission or omits creator, license, and modification details from credits.",
        partly:
          "Identifies reusable assets and names a source, needing one cue to include license terms or note modifications.",
        yes:
          "Verifies reuse permissions, connects borrowed code or media cleanly into original logic, and provides complete creator, license, and edit credits.",
      },
    },
  },

  "csta.2-ap-17.repair": {
    materials:
      "printed test-suite tables (normal, boundary, and invalid cases) and color-coded pass/mismatch markers",
    stimulus:
      "Quiz Award Classifier (Buggy Version) & Test Suite\nPROCEDURE awardLevel(score):\n  IF score < 0 OR score > 100 THEN RETURN \"Invalid\"\n  IF score >= 70 THEN RETURN \"Pass\"\n  IF score >= 90 THEN RETURN \"Honors\"\n  RETURN \"Retry\"\n\nTest Suite:\nT1: awardLevel(55)  -> Expected: \"Retry\"   | Actual: \"Retry\"   (PASS)\nT2: awardLevel(70)  -> Expected: \"Pass\"    | Actual: \"Pass\"    (PASS)\nT3: awardLevel(95)  -> Expected: \"Honors\"  | Actual: \"Pass\"    (MISMATCH)\nT4: awardLevel(90)  -> Expected: \"Honors\"  | Actual: \"Pass\"    (MISMATCH)\nT5: awardLevel(-4)  -> Expected: \"Invalid\" | Actual: \"Invalid\" (PASS)",
    teach:
      "Systematic testing uses a planned suite of normal inputs, exact boundary values (like 0, 70, 90, and 100), and out-of-range values (like -4 or 101) to expose hidden logic bugs. In the Quiz Award Classifier, T3 and T4 catch a classic ordering bug: because IF score >= 70 appears before IF score >= 90, scores of 90 and 95 satisfy >= 70 first and return \"Pass\" immediately, making the \"Honors\" line unreachable. Repairing the bug means checking score >= 90 before score >= 70—and then re-running EVERY earlier test (T1 through T5 plus boundary values) to verify no previously passing behavior regressed.",
    guided: {
      prompt:
        "Inspect the Quiz Award Classifier and its Test Suite. Which single change fixes T3 (95) and T4 (90) while keeping T1, T2, and T5 passing?",
      choices: [
        "Remove the first line checking score < 0 OR score > 100 so scores reach the lower lines",
        "Move IF score >= 90 THEN RETURN \"Honors\" directly above IF score >= 70 THEN RETURN \"Pass\"",
        "Change IF score >= 70 to IF score == 70 so higher numbers skip straight to Honors",
      ],
      correct: 1,
      hint: "Trace why 95 returns Pass right now: once a RETURN statement executes, the procedure exits before reading later lines.",
    },
    practice: {
      prompt:
        "Suppose a coder tries to fix T3 by changing IF score >= 70 to IF score == 70. Which new test case immediately exposes the regression caused by that edit?",
      choices: [
        "awardLevel(90), because 90 would now return \"Invalid\" instead of \"Honors\"",
        "awardLevel(-4), because negative scores would now return \"Pass\"",
        "awardLevel(82), because 82 should return \"Pass\" yet now falls through to \"Retry\"",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each test input for awardLevel(score) to the testing category it represents.",
      pairs: [
        ["score = 90 and score = 70", "Boundary-value test cases"],
        ["score = 55 and score = 82", "Typical mid-range test cases"],
        ["score = -4 and score = 105", "Out-of-range invalid inputs"],
        ["Re-running T1, T2, and T5 after editing code", "Regression verification"],
      ],
    },
    check: {
      prompt:
        "After moving IF score >= 90 above IF score >= 70, a student writes IF score > 90 by mistake instead of >= 90. Which test in the suite still reveals a bug?",
      choices: [
        "T4: awardLevel(90), because 90 is not greater than 90 and returns \"Pass\" instead of \"Honors\"",
        "T3: awardLevel(95), because 95 is greater than 90 and returns \"Retry\"",
        "T2: awardLevel(70), because 70 is lower than 90 and returns \"Invalid\"",
      ],
      correct: 0,
    },
    reteach:
      "Think of a test suite as a safety checklist you keep beside the code, never throwing old rows away when you fix a new bug. First, pinpoint the exact line where actual output splits from expected output on the mismatched input. Second, make the smallest clean repair that fixes the root cause rather than hard-coding one number. Third, run every test in the suite—normal, boundary, and invalid—so you have proof the fix repaired the target bug without breaking anything that already worked.",
    transfer: {
      setting: "Shipping-fee calculator repair",
      prompt:
        "A store script offers free shipping for orders of $50 or more, otherwise charges $6. Currently it uses IF orderTotal > 50 THEN RETURN 0, so a $50.00 order gets charged $6. After updating > 50 to >= 50, which set of test cases confirms both the repair and old behavior?",
      choices: [
        "Test only orderTotal = 50 and skip smaller and larger amounts",
        "Test orderTotal = 49.99 ($6), 50.00 ($0), and 75.00 ($0) to verify boundary and typical cases",
        "Test orderTotal = 60, 80, and 100 so every tested order returns $0",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A temperature alert script should print \"Freeze\" at 0°C or below, \"Warm\" at 30°C or above, and \"Normal\" in between. Its code reads: IF temp < 0 THEN \"Freeze\"; ELSE IF temp >= 30 THEN \"Warm\"; ELSE \"Normal\". Which input exposes the defect, what edit repairs it, and how should you verify no regression occurred?",
      choices: [
        "Input 15°C exposes it; delete ELSE \"Normal\" and re-test only 15°C",
        "Input 30°C exposes it; change >= 30 to > 30 and skip testing negative numbers",
        "Input 0°C exposes it; change temp < 0 to temp <= 0 and re-test -5°C, 0°C, 15°C, and 30°C",
      ],
      correct: 2,
      rubric: {
        what: "Diagnosing a defect from a test suite, applying a targeted repair, and running regression checks",
        notYet:
          "Patches a single input with a narrow workaround or skips re-checking previously passing cases after editing.",
        partly:
          "Identifies the boundary defect and repairs the line, needing one cue to re-run earlier normal and boundary tests.",
        yes:
          "Pinpoints the exact defective condition, applies a clean general repair, and re-verifies boundary, normal, and invalid test cases.",
      },
    },
  },

  "csta.2-ap-18": {
    materials:
      "a magnetic sprint Kanban board (To Do, In Progress, Blocked, Done), owner tags, and dependency arrows",
    stimulus:
      "Interactive Campus-Map Project Board (6-Day Sprint)\nTask T1 | Owner: Devon | Collect & verify building JSON data      | Depends on: None       | Due: Day 2\nTask T2 | Owner: Priya | Code map-pin loader using JSON data      | Depends on: T1         | Due: Day 4\nTask T3 | Owner: Mateo | Draw accessible SVG building icons       | Depends on: None       | Due: Day 3\nTask T4 | Owner: Lin   | Record room-description audio clips      | Depends on: None       | Due: Day 4\nTask T5 | Owner: All   | Integrate pins, icons & audio + test all | Depends on: T2, T3, T4 | Due: Day 6",
    teach:
      "Collaborative computing projects stay on track when every task has a single clear owner, explicit dependencies, and a visible timeline that the team updates as real work changes. On the Campus-Map Project Board, T2 (coding the map-pin loader) depends on T1 (building JSON data), whereas T3 (icons) and T4 (audio clips) have zero dependency on T1 and can move forward in parallel right away. When a task slips—for example, if Devon needs an extra day to verify building coordinates—teams keep momentum by making the delay visible immediately, sharing a small sample JSON stub so Priya can start testing T2, and checking whether Day 6 integration needs adjustment.",
    guided: {
      prompt:
        "Review the Campus-Map Project Board. On Day 2, Devon reports that T1 (building JSON data) needs until Day 3 to finish verifying gym coordinates. Which tasks can still proceed on Day 2 without waiting for Devon?",
      choices: [
        "Only T5 can proceed because integration tests should always run before data is collected",
        "No tasks can proceed because every member must pause until T1 is marked Done",
        "T3 (Mateo's SVG icons) and T4 (Lin's audio clips), because neither depends on T1",
      ],
      correct: 2,
      hint: "Check the 'Depends on' column for each task to see which ones list None.",
    },
    practice: {
      prompt:
        "How can Devon and Priya keep T2 (map-pin loader) moving on Day 2 even while Devon finishes verifying the rest of the campus buildings in T1?",
      choices: [
        "Devon shares two verified sample buildings using the agreed JSON field names so Priya can test T2",
        "Priya invents totally different field names without telling Devon and merges them on Day 6",
        "Priya deletes T2 from the project board so T5 has fewer dependencies listed",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each project-board practice to the collaboration problem it prevents.",
      pairs: [
        ["Assigning one named owner per task", "Prevents work from stalling because everyone assumes someone else did it"],
        ["Listing explicit task dependencies", "Shows which jobs can run in parallel versus in sequence"],
        ["Updating due dates when a task slips", "Keeps teammates aware of schedule impacts early"],
        ["Marking a task Blocked with a clear note", "Signals exactly which teammate can help clear the obstacle"],
      ],
    },
    check: {
      prompt:
        "On Day 4, Mateo finishes T3 early while Lin's audio recordings (T4) are behind schedule because the quiet room was booked. What is the strongest team timeline adjustment?",
      choices: [
        "Have Mateo wait idly until Day 6 because his name is not written on T4",
        "Update the board so Mateo helps edit or test Lin's finished clips while keeping T5's target visible",
        "Cancel T4 silently without telling Priya or Devon so the board still looks green",
      ],
      correct: 1,
    },
    reteach:
      "Picture building a class magazine: writers, illustrators, and page designers do not have to work in a single-file line—illustrators can draw art while writers draft articles, as long as everyone agrees on box sizes and due dates. A living project board answers three questions at a glance: Who owns each piece? What must finish before another piece can connect? And what changed today? Keeping those three answers visible turns unexpected delays into smooth adjustments rather than Day-6 surprises.",
    transfer: {
      setting: "Robotics club showcase build",
      prompt:
        "A 4-student robotics team tracks: R1 chassis build (due Tue), R2 wire sensors onto chassis (depends on R1, due Thu), R3 write display graphics (no dependency, due Wed), and R4 full demo check (depends on R2 & R3, due Fri). If R1 moves from Tue to Wed, what should the board show?",
      choices: [
        "Pause R3 until Thursday so all tasks stay lined up on the exact same start day",
        "Keep R1 marked Due Tue even though it is unfinished so the chart appears unchanged",
        "Update R1 to Wed, flag R2 as tight for Thu, and keep R3 running in parallel on schedule",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Midway through a 5-day game-jam project, the dialogue writer falls ill and will miss Day 3. The sprite artist has finished early, and the programmer needs dialogue file keys before building the cutscene loader. Which plan keeps teamwork visible and productive?",
      choices: [
        "Update the board, agree on placeholder dialogue keys so loader coding proceeds, and have the artist help test",
        "Leave the sprint board frozen until Day 5 so the absent writer sees the original dates when returning",
        "Reassign every open task to 'Everyone' without target dates so teammates pick whichever file looks easiest",
      ],
      correct: 0,
      rubric: {
        what: "Managing task ownership, dependencies, and transparent timeline adjustments during team software work",
        notYet:
          "Hides delays, pauses independent parallel tasks unnecessarily, or leaves task ownership unassigned.",
        partly:
          "Identifies blocked versus parallel tasks accurately, needing one cue to propose a concrete board update or handoff.",
        yes:
          "Tracks clear ownership and dependencies, keeps independent work moving, and updates the shared timeline transparently when plans change.",
      },
    },
  },

  "csta.2-ap-19": {
    materials:
      "annotated code printouts, a README checklist card (Purpose, Inputs, Run Steps, Sample Test), and highlighters",
    stimulus:
      "Library Late-Fee Estimator — Code Header & README Snippet\n# Purpose: Computes capped late fees for student books (max $5.00 per item).\n# Inputs: daysLate (integer >= 0), isReferenceBook (boolean)\n# Rule: Regular books get 2 grace days ($0.00); reference books skip grace period.\nPROCEDURE calcLateFee(daysLate, isReferenceBook):\n  IF isReferenceBook THEN chargeable = daysLate\n  ELSE chargeable = MAX(0, daysLate - 2)\n  RETURN MIN(5.00, chargeable * 0.25)",
    teach:
      "Documentation leaves a clear trail so a teammate—or your future self a month later—can run, test, and debug a program without guessing how it works. Strong code comments explain WHY a rule exists and state input assumptions (such as daysLate being a non-negative integer and regular books receiving two grace days), rather than merely repeating syntax like '# subtract 2 from daysLate'. Outside the code, a concise README documents the program's purpose, setup and run instructions, and a concrete sample input with expected output so anyone can verify the code behaves properly.",
    guided: {
      prompt:
        "Read the Library Late-Fee Estimator code header. Why is the comment '# Rule: Regular books get 2 grace days; reference books skip grace period' much more helpful than '# subtract 2 from daysLate'?",
      choices: [
        "It explains the library policy behind the math so future editors know why the number 2 is there",
        "It makes the program execute arithmetic with fewer lines of code at runtime",
        "It automatically rejects negative numbers without needing an input validation check",
      ],
      correct: 0,
      hint: "Anyone can read 'daysLate - 2' directly from the code; think about what information is invisible unless the author writes it down.",
    },
    practice: {
      prompt:
        "A classmate wants to verify that calcLateFee works right after downloading your file. Which README addition gives them an exact self-check?",
      choices: [
        "A note saying 'Run the file and make sure the fee number looks reasonable to you'",
        "A sample run table showing calcLateFee(5, false) -> $0.75 and calcLateFee(30, true) -> $5.00",
        "A long paragraph describing the colors you picked for your text editor theme",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each documentation element to the job it performs for the next programmer.",
      pairs: [
        ["Purpose & policy comment above a procedure", "Explains why special rules and caps exist"],
        ["Parameter type and range note", "Clarifies valid inputs like integer >= 0"],
        ["README run instructions", "Shows exact steps to launch the program cleanly"],
        ["Worked input-output example", "Lets another person confirm the code passes a basic check"],
      ],
    },
    check: {
      prompt:
        "Which inline comment inside a temperature-conversion script adds genuine debugging value instead of clutter?",
      choices: [
        "# Set c equal to 0 right here because this line assigns zero to the variable c",
        "# End of procedure block — this final line marks where the procedure finishes",
        "# Clamp below -273.15°C because readings below absolute zero signal an unplugged probe",
      ],
      correct: 2,
    },
    reteach:
      "Imagine handing your script to a classmate in another period who cannot walk over to ask you questions. Could they launch it, tell what inputs it expects, understand any tricky constants like 2 or 5.00, and check one known test case? If any of those four answers is missing, add a brief, plain-English note in the README or procedure header. Keep comments updated whenever you change the code—an outdated comment is worse than no comment because it misleads the next debugger.",
    transfer: {
      setting: "Open-source club toolkit handoff",
      prompt:
        "Before graduating to 7th grade, your team hands a scoreboard script to next year's robotics members. You change the penalty constant from 5 points to 3 points to match new league rules. What documentation habit keeps the handoff trustworthy?",
      choices: [
        "Update both the code constant and its matching header comment and README example together",
        "Update only the code constant so next year's team can figure out the new rule by trial",
        "Delete every comment in the file so nothing can ever fall out of sync",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer's README for a bus-fare script says only: 'My cool bus app. Works great!' Which revision transforms it into clear, testable documentation?",
      choices: [
        "Adding enthusiasm, rating the script five stars, and listing the author's favorite city bus routes",
        "Stating the purpose, expected inputs (riderAge, transfers), run command, and two verified sample checks",
        "Copying every raw line of source code directly into the README file with zero run instructions",
      ],
      correct: 1,
      rubric: {
        what: "Writing clear code comments and README documentation that enable another person to run, verify, and maintain a program",
        notYet:
          "Writes vague remarks or comments that merely restate syntax without stating purpose, inputs, run steps, or sample checks.",
        partly:
          "Includes a clear purpose or input description, needing one cue to add run steps or a verifiable input-output example.",
        yes:
          "Documents why rules exist, specifies input expectations, gives clear run instructions, and provides verified sample input/output cases.",
      },
    },
  },

  // =========================================================================
  // COMPUTING SYSTEMS (3 skills)
  // =========================================================================

  "csta.2-cs-01": {
    materials:
      "device usability observation logs, sticky-dot touch-target mockups, and ergonomic reach-zone reference cards",
    stimulus:
      "Media-Center Self-Checkout Kiosk — User Observation Notes (20 Sessions)\nObservation 1: 11 of 20 students scanned books twice because the barcode reader gave no beep or light when a scan succeeded.\nObservation 2: 6 of 20 students accidentally tapped \"Cancel All\" sitting 4 mm beside \"Finish & Print.\"\nObservation 3: Screen top sits 155 cm high, out of comfortable reach for seated users and shorter 6th graders.\nObservation 4: Network hiccup displayed \"ERR_42\" with no plain-language next step.",
    teach:
      "Computing device design is not just about internal circuits—it is about how real humans see, reach, touch, and understand the machine. By observing where users hesitate, repeat actions, or hit unintended buttons, engineers uncover concrete flaws in both hardware ergonomics and interface feedback. In the Media-Center Kiosk log, silent barcode reads trigger double scans, cramped button layouts cause accidental cancellations, a high fixed screen excludes seated users, and cryptic error codes leave students stuck. Every redesign recommendation should trace directly back to observed user evidence.",
    guided: {
      prompt:
        "Using Observation 1 from the Media-Center Kiosk notes, which hardware and feedback redesign directly stops students from scanning the same book twice?",
      choices: [
        "Remove the barcode scanner completely and ask students to type 13-digit ISBN codes by hand",
        "Add a visible green scan flash, a gentle confirmation chime, and an instant on-screen book title row",
        "Raise the kiosk screen 20 cm higher so the scanner beam sits farther from the counter",
      ],
      correct: 1,
      hint: "Look at why 11 of 20 students scanned twice: they received zero confirmation that the first scan worked.",
    },
    practice: {
      prompt:
        "Based on Observation 2, what interface change best prevents accidental taps on \"Cancel All\" without slowing down regular checkouts?",
      choices: [
        "Paint both buttons the exact same light blue so the screen looks cleaner",
        "Shrink both buttons to half their current width so neither button takes up much room",
        "Separate \"Cancel All\" to the opposite corner, style it distinctly, and ask a one-tap confirmation",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each observed kiosk difficulty to the human-centered hardware or software improvement that resolves it.",
      pairs: [
        ["Silent scanner causes double scans", "Add visual light pulse and optional chime on read"],
        ["Crowded Cancel and Finish buttons", "Increase button spacing and require cancel confirmation"],
        ["155 cm fixed mount blocks seated reach", "Lower an angled screen with tactile keypad controls"],
        ["Cryptic ERR_42 stalls checkout", "Show plain-language retry steps and librarian help button"],
      ],
    },
    check: {
      prompt:
        "Why does pairing both a visual indicator (green check icon) and an optional audio tone outperform an audio-only confirmation beep at a busy school kiosk?",
      choices: [
        "Students who are deaf, hard of hearing, or standing in a noisy hallway still see clear confirmation",
        "Adding a green check icon cuts the barcode scanner's electricity usage in half",
        "Audio beeps cannot work on touchscreen kiosks that also have printed receipt slots",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating a device interaction, never blame the user first—watch what their hands and eyes do and ask what signal or physical affordance was missing. Map each observation using a two-step bridge: 'Users struggled when [observed behavior] -> Redesign [control or feedback] so [clearer outcome].' Checking reach height, button spacing, multi-sensory feedback, and plain-language recovery turns a frustrating kiosk into an inviting tool for every student.",
    transfer: {
      setting: "Gymnasium digital scoreboard remote",
      prompt:
        "Student scorekeepers report that the handheld scoreboard remote has identical smooth round buttons for '+1 Home' and 'Reset Game' right next to each other, causing accidental score wipes during dim-lit games. What hardware redesign fits the observation?",
      choices: [
        "Remove every label from the remote so scorekeepers memorize button positions",
        "Recess the 'Reset Game' button under a hinged guard and give '+1' distinct raised tactile shapes",
        "Make the remote twice as slippery so thumbs glide across every button evenly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classroom tablet charging dock requires lining up a tiny recessed plug behind a dark lip, and 9 of 15 students bend pins while guessing whether the tablet is charging. Which pair of improvements directly addresses the observed user actions?",
      choices: [
        "Post a 10-page printed manual beside the cart and dim the classroom lights",
        "Hide the power cord inside the wall so students can no longer check the connection",
        "Use a self-aligning magnetic cradle and a front-facing charging LED plus screen battery icon",
      ],
      correct: 2,
      rubric: {
        what: "Recommending targeted hardware and feedback redesigns grounded in observed user interaction evidence",
        notYet:
          "Blames users for mistakes or suggests unrelated cosmetic edits that do not address the recorded interaction barrier.",
        partly:
          "Proposes either a physical control change or a clearer feedback signal, needing one cue to tie it directly to observed user evidence.",
        yes:
          "Analyzes recorded user difficulties and recommends specific ergonomic, control, and multi-sensory feedback improvements that solve them.",
      },
    },
  },

  "csta.2-cs-02": {
    materials:
      "microcontroller system-pipeline cards (Sensor -> Code -> Link -> Actuator/Display) and sample serial packet strips",
    stimulus:
      "Classroom Plant-Terrarium Monitor — System Pipeline\n[1. Soil-Moisture Sensor (Hardware Input)]\n   -- raw analog reading (0 to 1023) -->\n[2. Microcontroller Script (Software Processing)]\n   moisturePct = ROUND((rawValue / 1023) * 100)\n   IF moisturePct < 30 THEN status = \"DRY\" ELSE status = \"OK\"\n   -- USB Serial / Bluetooth packet: \"TRAY2,24,DRY\" -->\n[3. Dashboard Display + Alert LED (Hardware/Software Output)]\n   graphs moisturePct over time and lights amber LED when status == \"DRY\"",
    teach:
      "Interactive computing systems work by linking physical hardware components with software that collects, converts, and exchanges data. In the Plant-Terrarium Monitor, the soil probe (hardware input) reports a raw electrical reading from 0 to 1023, the microcontroller script (software) converts that raw value into a readable percentage and evaluates a threshold rule, a communication link transmits a structured packet like \"TRAY2,24,DRY\", and the dashboard display plus amber LED (outputs) show the result to the class. Every stage must agree on units and data format so information moves cleanly from environment to action.",
    guided: {
      prompt:
        "Trace the Plant-Terrarium Monitor pipeline when the soil sensor outputs a raw reading of 245 (which converts to 24%). Which packet crosses the communication link, and how does Stage 3 respond?",
      choices: [
        "Packet \"TRAY2,245,OK\" crosses the link, and the amber LED stays off",
        "Packet \"TRAY2,24,OK\" crosses the link, and the dashboard turns off the sensor",
        "Packet \"TRAY2,24,DRY\" crosses the link, updating the graph to 24% and lighting the amber LED",
      ],
      correct: 2,
      hint: "Compare 24% against the threshold (< 30) in Stage 2, then follow the status field into Stage 3.",
    },
    practice: {
      prompt:
        "Suppose a student edits Stage 2 to send raw readings (0–1023) instead of percentages in the packet, without updating Stage 3's graph scale (0–100%). What happens on the dashboard?",
      choices: [
        "A damp reading like 512 shoots off the 0–100% chart scale because sender and receiver disagree on units",
        "The soil sensor automatically rewires itself into a temperature probe to match the dashboard",
        "USB Serial cables convert raw integers into percentages automatically inside the copper wire",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of a hardware-software sensing project to its role in the data-exchange pipeline.",
      pairs: [
        ["Soil-moisture probe", "Hardware input capturing physical readings"],
        ["Calibration formula and IF threshold", "Software processing turning raw data into decisions"],
        ["Bluetooth or USB serial packet", "Communication link exchanging structured values"],
        ["Amber LED and tablet line graph", "Outputs presenting status to humans"],
      ],
    },
    check: {
      prompt:
        "A team wants their terrarium monitor to also open a small motorized vent when temperature exceeds 28°C. Which added components complete that hardware-software loop cleanly?",
      choices: [
        "A second amber LED only, because LEDs can measure air temperature and push vents open",
        "A temperature sensor input, a software threshold check (> 28°C), and a servo motor output command",
        "A longer USB cable only, because longer wires cool the terrarium automatically",
      ],
      correct: 1,
    },
    reteach:
      "Trace every physical-computing project across four stepping stones: Sense -> Process -> Send -> Act. First, a hardware sensor measures something physical (light, moisture, sound, motion). Second, software cleans and interprets the number so it has real meaning. Third, a wired or wireless channel carries a consistently formatted message to another component. Fourth, an output—like a display, buzzer, or motor—turns that message into something people can see, hear, or use.",
    transfer: {
      setting: "Hallway sound-level awareness sign",
      prompt:
        "Middle-school students build a library quiet-zone sign using a microphone module, a microcontroller, Bluetooth radio, and an LED panel. Which data flow correctly connects the hardware and software parts?",
      choices: [
        "LED panel measures hallway decibels -> sends voltage backward into microphone -> turns Bluetooth off",
        "Microphone sends audio straight to the wall outlet -> LED panel guesses sound level without code",
        "Microphone captures sound -> code computes 5-second average dB -> sends 'QUIET' or 'LOUD' over Bluetooth -> LED panel updates color",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Design a small weather-station exchange that logs outdoor light levels from a rooftop microcontroller to a classroom tablet every minute. Which architecture combines hardware and software components cleanly?",
      choices: [
        "Light sensor -> microcontroller converts raw value to lux and formats 'TIME,LUX' -> wireless radio sends packet -> tablet app appends row and plots curve",
        "Tablet screen shines on the rooftop -> light sensor saves a spreadsheet inside the wire -> no code needed",
        "Microcontroller sends random unformatted bytes -> tablet guesses whether it is sunny or cloudy without parsing",
      ],
      correct: 0,
      rubric: {
        what: "Designing a hardware-and-software pipeline that senses, processes, transmits, and displays or acts on data",
        notYet:
          "Omits either the software processing step, the communication format, or a clear link between sensor input and output component.",
        partly:
          "Connects a sensor to an output through code, needing one cue to specify unit conversion or the structured data format exchanged.",
        yes:
          "Combines hardware inputs, software calibration/decision logic, a consistent data-exchange format, and output components into a working end-to-end pipeline.",
      },
    },
  },

  "csta.2-cs-03": {
    materials:
      "structured fault-isolation log sheets (Hypothesis, Single Test, Observed Result, Ruled Out) and sample cable/port cards",
    stimulus:
      "Science-Lab Projector \"No Signal\" Fault Log\nTest 1: Press projector Menu button -> Menu appears clearly on screen. (Ruled out: power cord & projector lamp)\nTest 2: Swap HDMI cable with a known-working spare -> Still shows \"No Signal.\" (Ruled out: broken HDMI cable)\nTest 3: Plug Teacher Tablet into that same HDMI cable -> Slide deck displays clearly. (Ruled out: projector HDMI input port)\nTest 4: Reconnect Lab Laptop and open Display Settings -> Laptop was set to \"Internal Screen Only.\" Changed to \"Duplicate\" -> Displays cleanly.",
    teach:
      "Systematic troubleshooting finds device faults reliably by testing one possible cause at a time and recording what each check rules out. If a technician swaps the cable, changes laptops, and reboots the projector all at once, they might stumble on a picture without ever knowing which component was actually broken. In the Science-Lab Fault Log, each test isolates one boundary in the signal chain—power/lamp first, then cable, then projector port, and finally laptop display output—narrowing the fault logically to a single software setting.",
    guided: {
      prompt:
        "Inspect Tests 1 through 3 in the Science-Lab Fault Log. Right after Test 3 succeeds with the Teacher Tablet, what has the student proven?",
      choices: [
        "The projector, HDMI port, and spare cable all work, so the fault lies in the Lab Laptop or its display setting",
        "The projector lamp must be replaced immediately before reconnecting any laptop",
        "The spare HDMI cable is broken and must be discarded from the lab kit",
      ],
      correct: 0,
      hint: "Notice which components stayed in the working setup during Test 3 and which single item was swapped out.",
    },
    practice: {
      prompt:
        "Why is swapping both the HDMI cable and the laptop simultaneously on Test 1 a weak troubleshooting habit?",
      choices: [
        "Projectors permanently lock their ports if two parts are changed on the same afternoon",
        "Changing two parts at once makes it impossible to tell which part caused the original No Signal fault",
        "Testing one variable at a time prevents a student from checking software settings later",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each single-variable test on a silent USB classroom microphone to what a positive result rules out.",
      pairs: [
        ["Plug microphone into a different laptop and record clearly", "Rules out a broken microphone hardware capsule"],
        ["Check OS Input Volume slider and unmute channel", "Identifies a software mute or gain setting"],
        ["Swap USB cable while keeping same laptop and mic", "Isolates whether the wire or connector failed"],
        ["Test a known-working headset in the same USB port", "Rules out a damaged laptop USB port"],
      ],
    },
    check: {
      prompt:
        "A lab robot refuses to roll when students press Go. Test 1 confirms the battery pack reads full 6.0 V on a meter. Test 2 connects a known-working spare motor to the left driver port and it spins normally. What is the strongest next single test?",
      choices: [
        "Buy a brand-new battery charger and throw away the entire robot controller",
        "Rewrite every line of movement code before checking any wires on the original motor",
        "Inspect the original left motor's wire plug and test that motor directly to confirm if it or its lead is open",
      ],
      correct: 2,
    },
    reteach:
      "Divide a broken system in half and check one link at a time, writing each step in a four-column log: What I Tested, What Happened, What That Rules Out, and Next Step. Start with quick, safe, non-destructive checks—power, cables, switches, and settings—before replacing expensive parts. Keeping the log lets you prove why your fix worked and prevents repeating tests you already ran.",
    transfer: {
      setting: "Classroom 3D-printer Wi-Fi drop",
      prompt:
        "A classroom printer stops receiving print jobs over Wi-Fi. First, you confirm other tablets on the same Wi-Fi load web pages (ruling out a school-wide outage). Second, you print a test cube directly from an SD card on the printer and it prints cleanly. What did those two tests isolate?",
      choices: [
        "Both the printer hardware and school Wi-Fi work, isolating the fault to the printer's network link or queue",
        "The printer's heating nozzle is clogged internally and must be disassembled before testing any other setting",
        "The school's main internet router is unplugged from wall power and must be replaced across the building",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student's wireless mouse cursor freezes on a lab desktop. Which fault-log sequence isolates the cause one variable at a time?",
      choices: [
        "Replace the desktop monitor, reinstall the operating system, and buy a new desk simultaneously",
        "1) Check mouse power switch & fresh battery; 2) move USB receiver to a different port; 3) test mouse on a neighbor's computer; log what each step rules out",
        "Tap every key on the keyboard repeatedly and log 'computer broken' without testing the mouse elsewhere",
      ],
      correct: 1,
      rubric: {
        what: "Executing single-variable hardware/software fault isolation and maintaining a clear diagnostic log",
        notYet:
          "Changes multiple components simultaneously, guesses without testing, or omits recording what each check ruled out.",
        partly:
          "Runs logical individual tests on the device, needing one cue to document what each check rules out before choosing the next step.",
        yes:
          "Isolates one variable per test, records observed outcomes and ruled-out causes clearly, and verifies the resolved component.",
      },
    },
  },

  // =========================================================================
  // DATA & ANALYSIS (3 skills)
  // =========================================================================

  "csta.2-da-07": {
    materials:
      "5-bit binary place-value strips (16-8-4-2-1), dual weather-code reference cards, and 8x8 pixel-grid boards",
    stimulus:
      "Dual Encoding Reference Tables\nTable A — 5-Bit Letter Index (A=1 to Z=26):\n  A=00001 (1)   C=00011 (3)   D=00100 (4)   E=00101 (5)\n  I=01001 (9)   L=01100 (12)  N=01110 (14)  O=01111 (15)  T=10100 (20)\nTable B — Weather Forecast Codes (2-Bit Binary vs. Two-Letter Code):\n  Clear: 00 or CL | Cloudy: 01 or CD | Rain: 10 or RN | Snow: 11 or SN\nTable C — 8-Pixel Monochrome Row (Raw Bit String vs. Run-Length Code):\n  Raw bits (0=White, 1=Black): 00011000  <-->  Run-Length: 3W2B3W",
    teach:
      "The exact same piece of information can be represented under multiple encoding schemes—as long as both sender and receiver agree on the rule table so the original message can be recovered without loss. In Table A, five binary bits with place values 16, 8, 4, 2, and 1 represent letters A through Z (for example, O is 8 + 4 + 2 + 1 = 15 = 01111). Table B encodes four weather states as compact 2-bit strings for computers or two-letter labels for human weather boards, while Table C compares raw pixel bits against Run-Length Encoding (RLE), which shrinks long repeats like 00011000 into 3W2B3W. Choosing an encoding depends on whether you optimize for human readability, fixed bit width, or smaller file size.",
    guided: {
      prompt:
        "Use Table A (5-Bit Letter Index) to decode the four-letter message 00011 01111 00100 00101.",
      choices: [
        "DATA, because the bit groups convert to 4, 1, 20, and 1",
        "CODE, because the bit groups convert to 3 (C), 15 (O), 4 (D), and 5 (E)",
        "LINE, because the bit groups convert to 12, 9, 14, and 5",
      ],
      correct: 1,
      hint: "Add the binary place values (16, 8, 4, 2, 1) where each 1 sits: for 00011, 2 + 1 = 3 = C.",
    },
    practice: {
      prompt:
        "How is the three-day forecast \"Rain, Clear, Snow\" represented under BOTH rule sets in Table B so either receiver can recover the exact same forecast?",
      choices: [
        "10 01 11 in binary and RN CD SN in two-letter codes",
        "00 10 11 in binary and CL RN SN in two-letter codes",
        "10 00 11 in binary and RN CL SN in two-letter codes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each encoded representation to its exact recovered meaning using Tables A, B, and C.",
      pairs: [
        ["2W4B2W (Table C RLE)", "00111100"],
        ["01 10 00 (Table B binary)", "Cloudy, Rain, Clear"],
        ["01100 01001 01110 00101 (Table A)", "LINE"],
        ["00001111 (Table C raw bits)", "4W4B"],
      ],
    },
    check: {
      prompt:
        "A student encodes a checkerboard row 01010101 using Run-Length Encoding (1W1B1W1B1W1B1W1B). Why did RLE make the checkerboard representation LONGER than the 8 raw bits, whereas it shortened 00000011 (6W2B)?",
      choices: [
        "RLE saves space on long repeated runs, while alternating pixels create eight 1-pixel runs needing two symbols each",
        "RLE cannot decode rows that contain the exact same count of white and black pixels",
        "Checkerboard rows can only be represented using 5-bit letter indices instead of bits",
      ],
      correct: 0,
    },
    reteach:
      "Think of encoding like writing the same musical note on a piano diagram versus sheet music: the symbols look completely different, yet both represent the exact same sound when decoded with the matching key. For binary numbers, write 16-8-4-2-1 above the five bits and add only the columns holding a 1. For Run-Length Encoding, count consecutive identical pixels in order and verify that the run counts add up to the full row length (for example, 3 + 2 + 3 = 8 pixels).",
    transfer: {
      setting: "Warehouse bin-status scanner",
      prompt:
        "A warehouse inventory system needs fixed-width binary codes for 8 distinct shelf statuses (Empty, Full, Damaged, Hold, Audit, Return, Pack, Ship). What is the smallest number of bits per status that gives every status its own unique code?",
      choices: [
        "2 bits, because 2 bits supply 8 unique combinations from 00 to 11",
        "3 bits, because 2^3 = 8 unique bit patterns from 000 through 111",
        "8 bits, because binary codes always need one full bit per status name",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Decode 00100 00001 10100 00001 using Table A. Then explain what happens if the sender encodes with Table A (A=00001) while the receiver decodes with a table starting at A=00000.",
      choices: [
        "Decodes to CODE; the receiver gets the exact same word because binary ignores zero offsets",
        "Decodes to DATA; the receiver drops all vowels automatically when tables differ",
        "Decodes to DATA; with an A=00000 receiver table every letter shifts forward by one (EBUB) because both sides must share the exact code table",
      ],
      correct: 2,
      rubric: {
        what: "Representing and recovering identical data across multiple agreed encoding schemes",
        notYet:
          "Misreads binary place values, loses information during conversion, or assumes any code table decodes any symbol string.",
        partly:
          "Encodes or decodes one scheme accurately, needing one cue to translate cleanly into the second agreed rule set.",
        yes:
          "Converts messages accurately across multiple encoding schemes, verifies lossless recovery, and explains why shared tables and encoding trade-offs matter.",
      },
    },
  },

  "csta.2-da-08": {
    materials:
      "raw CSV data printouts, a Data Cleaning Log sheet (Row, Issue, Action, Reason), and a spreadsheet calculator",
    stimulus:
      "School Bike-Rack Daily Count — Raw Table (Rack Capacity: 40 Bikes)\nRow 1: 2026-10-05 | Morning | 22\nRow 2: Oct 6      | Morning | 24 bikes\nRow 3: 2026-10-06 | Morning | 24\nRow 4: 2026-10-07 | Morning | 999\nRow 5: 2026-10-08 | Morning | (blank)\nRow 6: 2026-10-09 | Morning | 19",
    teach:
      "Raw data collected from forms, sensors, or student tallies almost always arrives messy—with inconsistent date formats, text units typed into number columns, duplicate entries, impossible typos, and blank cells. Before graphing or averaging a dataset, analysts save an untouched copy of the raw file, standardize each column to a consistent format, handle anomalies thoughtfully, and record every fix in a cleaning log. In the Bike-Rack table, \"24 bikes\" stops spreadsheet math until stripped to a pure numeric value, 999 exceeds the 40-bike rack capacity, and a blank cell means missing data rather than zero riders.",
    guided: {
      prompt:
        "Inspect the Bike-Rack Raw Table. What happens to the calculated weekly average if a student carelessly replaces Row 5's (blank) with 0 instead of keeping it marked missing (NA)?",
      choices: [
        "The average stays identical because spreadsheets ignore zeros when computing a mean",
        "The average rises sharply because 0 cancels out the 999 entry in Row 4",
        "The average is pulled artificially downward because a missing count gets treated as zero bikes",
      ],
      correct: 2,
      hint: "Think about the difference between 'nobody counted the rack on Oct 8' and 'we checked the rack and saw 0 bikes.'",
    },
    practice: {
      prompt:
        "Look at Rows 2 and 3 in the Bike-Rack Raw Table. Which cleaning steps make the Date and Count columns reliable for automated sorting and averaging?",
      choices: [
        "Standardize dates to YYYY-MM-DD, remove the text word 'bikes', merge/remove the duplicate Oct 6 row, and log the edits",
        "Delete every row from October so only single-digit dates remain in the spreadsheet",
        "Keep both Oct 6 rows so Tuesday counts double in the weekly ridership graph",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each data problem in the Bike-Rack Raw Table to the responsible transformation recorded in a cleaning log.",
      pairs: [
        ["Row 2 date written as 'Oct 6'", "Standardize to ISO format 2026-10-06"],
        ["Row 2 count written as '24 bikes'", "Move unit to column header and keep pure number 24"],
        ["Row 4 value of 999 on a 40-bike rack", "Flag as impossible outlier and verify or exclude with note"],
        ["Row 5 blank cell from missed count", "Mark as NA (missing) rather than filling with 0"],
      ],
    },
    check: {
      prompt:
        "Why should a data team ALWAYS keep a read-only backup of the raw CSV file alongside their cleaned dataset and cleaning log?",
      choices: [
        "Spreadsheets refuse to draw bar charts unless two identical files exist in the folder",
        "Another person can audit every fix, reverse a mistaken edit, and trust how the final summary was built",
        "Keeping a backup automatically fixes typos inside future student survey responses",
      ],
      correct: 1,
    },
    reteach:
      "Treat data cleaning like preparing lab samples: label everything, never silently alter evidence, and keep a written trail. Scan one column at a time with four quick checks: (1) Do all entries share one format? (2) Are number columns free of stray text units? (3) Are any duplicate rows or physically impossible values hiding in the column? (4) Are blanks truly zero or simply unrecorded? Writing each decision into a cleaning log makes your table dependable and transparent.",
    transfer: {
      setting: "School cafeteria composting log",
      prompt:
        "Students weighing daily cafeteria compost buckets record: Mon `14.5 kg`, Tue `16`, Wed `15.2`, Thu `152` (scale decimal missed), Fri `15.0`. Which cleaning action produces the most trustworthy weekly total?",
      choices: [
        "Average all five raw numbers as typed so the 152 entry triples the school's reported compost",
        "Silently overwrite Thu's 152 with 10 without telling anyone or saving the raw file",
        "Keep a raw copy, strip 'kg' into the column header, flag 152 against scale notes, and document the verified correction",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After removing the duplicate Oct 6 row, fixing '24 bikes' to 24, excluding the unverified 999 typo, and leaving Oct 8 as NA, the cleaned Bike-Rack counts are 22, 24, and 19 (3 valid days). What is the reliable daily mean, and what must accompany the cleaned table?",
      choices: [
        "Daily mean = 21.7 bikes across 3 valid days, paired with the raw backup and cleaning log explaining each edit",
        "Daily mean = 16.25 bikes after turning NA into 0, with the original raw file deleted",
        "Daily mean = 266.0 bikes including 999, with no notes needed because formulas ran cleanly",
      ],
      correct: 0,
      rubric: {
        what: "Transforming raw collected tables into reliable, standardized columns with a transparent cleaning log",
        notYet:
          "Averages impossible typos or text-mixed values, fills blanks blindly with zero, or edits raw data without logging changes.",
        partly:
          "Cleans formatting and duplicate rows accurately, needing one cue to preserve the raw copy or distinguish missing values from zero.",
        yes:
          "Standardizes formats, separates units from numbers, handles duplicates/outliers/blanks responsibly, preserves raw data, and records every rule in a cleaning log.",
      },
    },
  },

  "csta.2-da-09": {
    materials:
      "side-by-side Simulation Output vs. Observed Data charts and model-parameter slider cards",
    stimulus:
      "Cafeteria Checkout-Line Simulation vs. Hallway Observation\nModel v1 Rules:\n  - Arrivals: 12 students/min evenly spaced from 11:30 to 11:40 (120 total)\n  - Cashier service rate: 15 students/min\n  - Model v1 Output: Max queue = 0 students, Max wait = 0.0 min\nObserved Hallway Data (3-Day Average):\n  - Arrivals: 60 students burst in from 11:30 to 11:32 (30/min), then 6/min until 11:40 (108 total)\n  - Observed Cashier service rate: 15 students/min\n  - Observed Output: Max queue = 30 students at 11:32, Max wait = 2.0 min",
    teach:
      "Computational models are simplified simulations built on assumptions—and checking a model's generated data against real-world measurements tells us where those assumptions need refinement. In Model v1 of the Cafeteria Line, spreading arrivals smoothly at 12 students per minute (below the 15/min cashier speed) predicts a queue of zero, contradicting the 30-student line observed right after the 11:30 bell. Even though fewer total students arrived in real life (108 vs. 120), the two-minute post-bell surge overwhelmed the cashier. Refining Model v2 to simulate burst arrivals rather than flat arrivals turns a misleading simulation into a reliable planning tool.",
    guided: {
      prompt:
        "Compare Model v1's rules and output with the Observed Hallway Data. Which flawed assumption in Model v1 caused it to predict a 0-student queue?",
      choices: [
        "Assuming students arrive evenly at 12/min instead of modeling the 30/min burst right after the bell",
        "Assuming the cashier serves 15 students/min when the observed cashier also serves 15 students/min",
        "Modeling 120 total students instead of 108, because higher total counts always shrink queues",
      ],
      correct: 0,
      hint: "Look closely at the arrival pattern between 11:30 and 11:32 versus the flat rate assumed in Model v1.",
    },
    practice: {
      prompt:
        "In the Observed Hallway Data, 60 students enter between 11:30 and 11:32 while the cashier serves 15 students per minute (30 served in 2 minutes). If Model v2 adds a second cashier so combined service reaches 25 students/min during the same 2-minute burst, what peak queue does Model v2 predict at 11:32?",
      choices: [
        "0 students, because 25 students/min is faster than 30 students/min",
        "10 students, because 60 arrive while 50 are served during those two minutes",
        "35 students, because adding a cashier increases arrival rate by 5 students/min",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step in refining a computational model to the concrete evidence or action it uses.",
      pairs: [
        ["Compare Model v1 output to hallway measurements", "Exposes mismatch (0 predicted vs. 30 observed)"],
        ["Inspect simplifying assumptions", "Identifies flat arrival rate as unrealistic"],
        ["Adjust arrival rule to post-bell burst", "Produces Model v2 matching observed 30-student peak"],
        ["Run what-if test with a second cashier", "Uses calibrated model to evaluate a real fix"],
      ],
    },
    check: {
      prompt:
        "A student's weather-pond evaporation simulation predicts the pond drops 1 cm every day all year, yet real schoolyard measurements show 2.5 cm/day drop in July and 0.2 cm/day in December. Which model refinement best addresses the generated data mismatch?",
      choices: [
        "Delete December's measurements so the real pond looks closer to July",
        "Force the simulation to display '1.0 cm' as a fixed text string on every month",
        "Replace the fixed daily loss constant with a variable rate driven by air temperature and sunlight",
      ],
      correct: 2,
    },
    reteach:
      "Every simulation starts with simplifying rules, and mismatches between simulated data and reality are clues—not reasons to discard modeling. Put two columns side by side: Model Output vs. Observed Output. Wherever the numbers diverge, look back at the model's rules and ask, 'What real-world factor did we hold constant or leave out?' Change one assumption at a time, re-run the simulation, and check whether the new output tracks reality more closely before trusting the model to predict new scenarios.",
    transfer: {
      setting: "School-bus battery range simulator",
      prompt:
        "An electric school-bus range model assumes flat roads and predicts 160 km per charge, yet winter test logs on hilly routes average 115 km per charge. How should engineers refine the simulation?",
      choices: [
        "Add elevation-grade and cold-weather heater load parameters, then verify output against route logs",
        "Keep the 160 km assumption unchanged and tell drivers to ignore the dashboard gauge",
        "Multiply every route distance by 0.5 until the map matches the old 160 km number",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rabbit-population simulation assumes unlimited food and predicts 4,000 rabbits in a small park by Year 5, whereas field counts level off near 250 rabbits by Year 3. What model refinement fixes the runaway output, and how should the revised model be checked?",
      choices: [
        "Stop the simulation at Year 1 so the graph never reaches 4,000",
        "Add a carrying-capacity food limit that slows growth near 250, then compare new yearly outputs against Years 1–5 field counts",
        "Divide the final Year-5 output by 16 manually without changing the growth rule inside the code",
      ],
      correct: 1,
      rubric: {
        what: "Diagnosing an unrealistic simulation assumption from output mismatches and calibrating the model against observed data",
        notYet:
          "Adjusts observed data to fit the model, hard-codes an output number, or leaves the unrealistic assumption unchanged.",
        partly:
          "Spots the mismatch between simulated and real results, needing one cue to revise the underlying rule and re-check against data.",
        yes:
          "Compares generated output to observations, pinpoints the missing or oversimplified rule, refines the model logic, and validates the updated output.",
      },
    },
  },

  // =========================================================================
  // IMPACTS OF COMPUTING (4 skills)
  // =========================================================================

  "csta.2-ic-20": {
    materials:
      "two-column Trade-Off Balance Cards (Benefits & New Opportunities vs. Risks & Barriers) and community impact briefs",
    stimulus:
      "Community Computing Trade-Off Brief\nCase 1 — Telehealth Video Clinics: Cuts rural travel time for checkups and creates health-IT support careers, yet excludes households lacking steady broadband or private devices.\nCase 2 — Automated Warehouse Sorting Robots: Lowers heavy-lifting back injuries and grows robotics-technician roles, yet reduces entry-level manual packing shifts.\nCase 3 — Online Homework Portals: Gives instant assignment access and automated reminders, yet creates homework barriers for families without reliable home internet.",
    teach:
      "Computing technologies rarely bring purely positive or purely negative effects—instead, they create real trade-offs across everyday routines and career pathways. Telehealth video visits save hours of rural driving and open health-technology jobs, yet widen gaps for families without reliable home broadband. Automated warehouse robots prevent repetitive lifting injuries and expand technician careers, while displacing routine packing shifts and increasing demand for retraining. Evaluating computing thoughtfully means examining both who benefits and who faces new costs or barriers.",
    guided: {
      prompt:
        "Review Case 2 in the Community Computing Trade-Off Brief. Which comparison accurately captures both sides of automated warehouse sorting robots?",
      choices: [
        "Robots eliminate every human job inside a company and offer zero safety advantages",
        "Robots reduce heavy-lifting injuries and create technician careers, while cutting routine packing shifts",
        "Robots increase manual packing shifts while making back injuries more common for staff",
      ],
      correct: 1,
      hint: "Look for the choice that names both a safety/career benefit and a job-displacement trade-off from Case 2.",
    },
    practice: {
      prompt:
        "A school district moves all daily math practice onto an online-only homework portal (Case 3). Which policy best balances the portal's benefits against its equity trade-off?",
      choices: [
        "Ban all computers in school so no student can use automated reminders or digital feedback",
        "Require families to purchase high-speed fiber internet on their own before grading resumes",
        "Keep the online portal while offering offline print packets, loaner hotspots, and school-library access",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real-world computing technology to a key everyday or career trade-off it introduces.",
      pairs: [
        ["Telehealth video appointments", "Cuts travel time yet depends on reliable home broadband"],
        ["Warehouse sorting robots", "Lowers lifting injuries yet reduces manual packing shifts"],
        ["Grocery self-checkout kiosks", "Speeds small orders yet trims entry-level cashier hours"],
        ["Digital GPS transit apps", "Simplifies route planning yet tracks rider location patterns"],
      ],
    },
    check: {
      prompt:
        "Why is comparing computing technologies across multiple stakeholder groups (such as customers, workers, and rural vs. urban families) more accurate than asking simply 'Is this technology good or bad?'",
      choices: [
        "The same tool can bring major convenience to one group while introducing cost, job, or access barriers for another",
        "Stakeholder comparisons prove that older analog tools are always superior to digital systems",
        "Asking different groups ensures every new technology gets rated 100% harmful",
      ],
      correct: 0,
    },
    reteach:
      "Use a four-box stakeholder lens whenever you inspect a computing technology: Everyday Convenience, Everyday Barriers, New Career Paths, and Displaced or Shifted Work. Fill in concrete examples from real life—like a rural family saving a two-hour clinic drive alongside a neighbor without home Wi-Fi. Spotting both sides equips future citizens and engineers to keep the gains while designing safeguards for the downsides.",
    transfer: {
      setting: "City automated parking-meter app",
      prompt:
        "A town replaces coin parking meters with a smartphone-only payment app. Shoppers with smartphones love extending parking remotely without hunting for quarters, while residents without smartphones or credit cards cannot park downtown. What trade-off analysis fits best?",
      choices: [
        "The app has zero downsides because every resident owns a smartphone with mobile data",
        "The app boosts convenience for smartphone users yet excludes cash-only and non-smartphone drivers unless a kiosk option remains",
        "The app harms smartphone users while making parking easier for cash-only drivers",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A regional hospital adopts AI-assisted X-ray screening software that flags possible fractures for radiologists to review. Which statement presents a balanced middle-school analysis of its societal and career trade-offs?",
      choices: [
        "The software replaces all radiologists overnight and removes every possibility of medical misdiagnosis",
        "The software creates zero changes in clinic workflows, diagnostic careers, or patient review routines",
        "The software helps spot urgent scans and adds health-data roles, while requiring human review to catch bias",
      ],
      correct: 2,
      rubric: {
        what: "Comparing concrete everyday and career benefits against risks and access trade-offs of computing technologies",
        notYet:
          "Treats a technology as strictly good or strictly harmful without identifying concrete impacts on different groups.",
        partly:
          "Describes either a clear benefit or a clear drawback, needing one cue to weigh both sides across everyday life and careers.",
        yes:
          "Weighs specific everyday and career gains against realistic access, labor, or oversight trade-offs and suggests practical mitigations.",
      },
    },
  },

  "csta.2-ic-21": {
    materials:
      "Accessibility & Bias Audit Checklists (Input Modes, Visual Contrast, Training-Data Coverage) and scenario cards",
    stimulus:
      "School Technology Equity & Accessibility Audit\nTool A — Voice Check-In Kiosk: Trained primarily on adult native-English recordings; mishears 6th-grade voices, regional accents, and stuttered speech.\nTool B — Color-Only Lab Status Board: Displays only red and green dots for \"Unsafe\" vs. \"Ready\" with no text labels or distinct icons.\nTool C — Gesture-Only Corridor Map: Requires two-finger pinch-and-drag on glass with no zoom buttons or keyboard controls.",
    teach:
      "Bias and accessibility barriers enter technology whenever designers build only for an imagined 'average' user or train software on narrow datasets. In Tool A, a voice recognizer trained mostly on adult native-English speakers treats middle-school pitches, diverse accents, and stuttered speech as errors—an algorithmic training-data bias. In Tool B and Tool C, relying solely on red/green color or two-finger touchscreen gestures leaves out students with color-vision deficiency or motor disabilities. Inspecting who gets excluded—and investigating both the dataset and the interface—turns audits into concrete improvements.",
    guided: {
      prompt:
        "Examine Tool A in the Equity & Accessibility Audit. What root cause explains why the voice check-in kiosk works smoothly for teachers yet frequently misrecognizes 6th graders and students with diverse accents?",
      choices: [
        "Sixth graders speak too quietly for any microphone hardware to detect sound waves",
        "Voice-recognition software can only ever store ten words at a time in memory",
        "Its training data came primarily from adult native-English speakers rather than diverse student voices",
      ],
      correct: 2,
      hint: "Look at the exact group used to train Tool A's speech model in the stimulus.",
    },
    practice: {
      prompt:
        "How should engineers redesign Tool B (the red/green lab status board) so a student with red-green color-vision deficiency can read safety states reliably at a glance?",
      choices: [
        "Pair color with distinct shapes and text labels—such as a red triangle 'UNSAFE' and green circle 'READY'",
        "Swap red and green for dark orange and olive green dots with no labels",
        "Remove the status board entirely so students guess whether lab benches are safe",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each technology design flaw to the best next investigation or accessibility fix.",
      pairs: [
        ["Voice kiosk trained only on adult voices", "Expand training/testing across youth voices and add tap/AAC check-in"],
        ["Red/green dots with no labels", "Add distinct icons and high-contrast text labels"],
        ["Pinch-only touchscreen corridor map", "Add large +/- zoom buttons, keyboard, and switch navigation"],
        ["Auto-soap dispenser failing on darker skin tones", "Test infrared sensor calibration across full range of skin tones"],
      ],
    },
    check: {
      prompt:
        "A middle-school quiz app plays spoken chemistry clues with no captions or transcript. Which learners are left out by that design choice, and what should the design team inspect next?",
      choices: [
        "Only students who already finished the chemistry unit; inspect the font color of the title bar",
        "Deaf, hard-of-hearing, and noisy-room learners; inspect how synchronized captions and transcripts can be added",
        "Nobody is left out because every classroom tablet plays loud speaker audio at all times",
      ],
      correct: 1,
    },
    reteach:
      "Run a quick 'Who Is Left Out?' check on any app or device by testing three questions: (1) Can someone use it without hearing audio or seeing one color? (2) Can someone operate every control with a keyboard, switch, or single tap instead of complex gestures? (3) Was any smart feature—like voice or camera recognition—tested across all ages, accents, and skin tones in our community? Whenever a check answers 'no,' you have spotted a design gap worth investigating and fixing.",
    transfer: {
      setting: "Public-library reading-challenge website",
      prompt:
        "A library reading website uses pale yellow text on a white background and requires dragging book icons with a mouse to log pages. Which two upgrades remove the main accessibility barriers?",
      choices: [
        "Animate the pale yellow text so it bounces and shrink the book icons",
        "Require readers to log in only from desktop mice with scroll wheels",
        "Switch to high-contrast text colors and add keyboard-accessible 'Log Book' buttons alongside drag-and-drop",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A school attendance camera works accurately on well-lit front-row students yet misidentifies students with darker skin tones or wheelchairs sitting lower than the fixed camera angle. Which audit response addresses BOTH the bias and the physical accessibility gap?",
      choices: [
        "Audit accuracy across all skin tones, widen lower camera framing, and add a badge-tap option",
        "Ask affected students to arrive 15 minutes early every morning and stand under a hallway lamp",
        "Turn off digital attendance logging on cloudy days while leaving the camera height unchanged",
      ],
      correct: 0,
      rubric: {
        what: "Identifying bias and accessibility exclusions in technology design and proposing targeted next checks or fixes",
        notYet:
          "Overlooks who is excluded or puts the burden on excluded users to adapt instead of revising the technology.",
        partly:
          "Spots either a data-bias issue or an interface-accessibility barrier, needing one cue to propose concrete investigative next steps.",
        yes:
          "Pinpoints specific bias and accessibility exclusions, traces them to design or data choices, and recommends inclusive redesigns and broader testing.",
      },
    },
  },

  "csta.2-ic-22": {
    materials:
      "crowdsourcing contribution cards, representation-audit checklists, and a neighborhood map grid",
    stimulus:
      "Neighborhood Park-Shade & Bench Map — Crowdsourcing Summary\nCollection Method: English-only QR code posted at the skatepark entrance (Mon–Fri, 3–6 PM).\nSubmissions Received: 96 entries (78 from teen skatepark visitors, 14 from dog walkers, 4 from playground parents).\nMissing / Underrepresented Groups: Morning senior walkers, non-English-speaking households, residents without smartphones, wheelchair users along the east trail.",
    teach:
      "Crowdsourcing and surveys let a computing project gather far richer local data than one small team could collect alone—from park-shade pins to neighborhood wildlife sightings. Combining many contributions cleanly requires a structured submission form (consistent fields for location, category, and date) plus a way to merge duplicate reports. Just as important, responsible teams audit WHO participated and WHOSE voices are missing: if an English-only QR poster sits exclusively at an afternoon skatepark, treating those 96 entries as 'the whole neighborhood' will overlook seniors, multilingual families, and mobility-aid users.",
    guided: {
      prompt:
        "Inspect the Park-Shade & Bench Map Crowdsourcing Summary. Why would placing 100% of new park benches beside the skatepark based on these 96 entries be a flawed conclusion?",
      choices: [
        "The collection method sampled mostly afternoon skatepark teens and missed seniors, non-English speakers, and east-trail users",
        "96 entries is too many responses for a digital map to display without crashing",
        "Dog walkers and playground parents should never be allowed to submit park-map pins",
      ],
      correct: 0,
      hint: "Look at where and how the survey was collected—and compare that against the 'Missing / Underrepresented Groups' line.",
    },
    practice: {
      prompt:
        "Which outreach change best fills the representation gaps identified in the Park-Shade & Bench Map summary?",
      choices: [
        "Post five more identical English-only QR stickers on the exact same skatepark rail",
        "Add multilingual paper drop-boxes at morning walking entrances and community centers alongside the QR form",
        "Delete 60 skatepark entries randomly so the total response count looks smaller",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each crowdsourcing project step to the quality goal it protects.",
      pairs: [
        ["Using fixed dropdown fields for zone and issue type", "Keeps diverse submissions easy to combine into one map"],
        ["Merging seven identical pins on the same broken bench", "Prevents duplicate reports from skewing priorities"],
        ["Tracking neighborhood zones with zero responses", "Surfaces missing voices before finalizing decisions"],
        ["Offering paper, phone, and multilingual forms", "Broadens participation beyond smartphone-only users"],
      ],
    },
    check: {
      prompt:
        "Fourteen students submit free-text notes about school hallway bottlenecks—some write 'by gym', others write 'east door', and two submit joke entries like 'Mars'. What input design helps combine wide contributions reliably next time?",
      choices: [
        "Ban all student feedback and let one person guess where hallways get crowded",
        "Allow completely blank submissions so everyone finishes with zero effort",
        "Provide a labeled hallway map picker with clear categories plus a brief moderation check for off-topic entries",
      ],
      correct: 2,
    },
    reteach:
      "A crowd is only wise when you ask two questions together: 'How do we gather clean, comparable input?' and 'Who was NOT in the room when we asked?' Structured templates keep hundreds of contributions organized so software can map or chart them cleanly. Alongside your summary chart, always publish a short Representation Note listing who responded and which perspectives still need outreach before big decisions get made.",
    transfer: {
      setting: "Middle-school club-fair interest survey",
      prompt:
        "Student council emails an online club-interest survey on Friday evening and closes it Sunday night; 70% of responses come from 8th graders and only 8% from 6th graders who had not activated school email yet. What should student council do before locking the club list?",
      choices: [
        "Keep the survey open during homeroom with paper and tablet options so 6th-grade voices are represented",
        "Cancel all 6th-grade clubs because low weekend email turnout proves zero interest",
        "Multiply every 8th-grade response by two to raise the total sample size",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your class builds a crowdsourced map of safe bike routes to school. You receive 110 pins from the north neighborhood via a parent Facebook group and only 3 pins from the south apartment complex. Which action combines contributions responsibly?",
      choices: [
        "Publish the map immediately as 'Complete City Bike Safety' without noting the missing south neighborhood data",
        "Merge the 113 current pins, note the south-side gap visibly, and host multilingual sessions at the south complex",
        "Discard 107 north-side submissions randomly so both neighborhoods display the same small count of three pins",
      ],
      correct: 1,
      rubric: {
        what: "Combining crowdsourced contributions cleanly while identifying and addressing missing perspectives",
        notYet:
          "Treats skewed crowdsourced data as complete community truth and merges duplicate or unstructured entries without noting missing groups.",
        partly:
          "Spots an underrepresented group in the survey data, needing one cue to propose inclusive collection or structured merging.",
        yes:
          "Structures and deduplicates multi-contributor input cleanly, documents missing voices transparently, and plans targeted inclusive outreach.",
      },
    },
  },

  "csta.2-ic-23": {
    materials:
      "Public vs. Restricted vs. Private visibility sorting mats and sample dataset privacy cards",
    stimulus:
      "Community Air-Quality & Bike-Share Portal — Data Visibility Options\nDataset 1: Neighborhood hourly air-quality average by ZIP code (helps families with asthma plan outdoor play).\nDataset 2: Student full names paired with live home-to-school GPS routes (powers a friend-finder map).\nDataset 3: Aggregate bike-rack counts per school entrance (helps city planners add racks).\nDataset 4: Student medical allergy lists posted on an open public spreadsheet (intended for field-trip helpers).",
    teach:
      "Every time software publishes or stores data, designers face a trade-off between public usefulness and personal privacy. Openly sharing aggregate community information—such as ZIP-code air quality or total bike counts per school gate—delivers wide public benefit while exposing no individual identity. By contrast, publishing personal details like live home-to-school GPS tracks or medical allergy rosters creates severe safety and privacy risks far outweighing convenience. Sound data stewardship follows data minimization: collect only what is necessary, anonymize or aggregate public summaries, and lock sensitive records behind role-restricted access.",
    guided: {
      prompt:
        "Examine the four datasets in the Data Visibility Options table. Which pair can be shared publicly with strong community benefit and minimal personal exposure?",
      choices: [
        "Datasets 2 and 4, because live GPS tracks and allergy lists help neighbors stay informed",
        "Datasets 1 and 3, because ZIP-code air-quality averages and aggregate bike counts contain no personal identities",
        "Datasets 1 and 2, because pairing air quality with student home addresses improves map detail",
      ],
      correct: 1,
      hint: "Identify which two datasets summarize group totals or neighborhood averages without naming individual students.",
    },
    practice: {
      prompt:
        "Field-trip chaperones genuinely need to know about severe food allergies for students in their assigned group, yet Dataset 4 puts all student allergy lists on a public link. What design resolves that trade-off safely?",
      choices: [
        "Stop tracking student allergies altogether so no spreadsheet needs to exist",
        "Keep the public link open but shrink the spreadsheet font so strangers squint to read it",
        "Move allergy lists to a password-protected, role-restricted roster visible only to verified staff for their assigned group",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each piece of information to the visibility tier that balances usefulness against privacy risk.",
      pairs: [
        ["Hourly neighborhood AQI average", "Public open dashboard"],
        ["School-wide lunch menu and bell schedule", "Public open dashboard"],
        ["Student medical allergy list for field trips", "Role-restricted authorized staff only"],
        ["Student home address and live walk-home GPS", "Private — do not publish or collect unnecessarily"],
      ],
    },
    check: {
      prompt:
        "A student builds a lost-pet notice board and wants to let finders contact owners safely without exposing home street addresses or personal cell numbers publicly. Which approach best balances public reach and privacy?",
      choices: [
        "Publish the pet's photo and general neighborhood with a moderated relay form or shelter contact instead of home addresses",
        "Post the owner's full street address, garage code, and daily work schedule on the public homepage",
        "Hide the pet's photo and neighborhood so nobody can recognize the lost animal",
      ],
      correct: 0,
    },
    reteach:
      "Before clicking Publish on any table or app feature, run a two-question privacy scale: 'Who genuinely benefits from seeing this exact field?' and 'Could someone misuse this field to locate, impersonate, or embarrass a specific person?' Often you can keep 100% of the community benefit while removing nearly all exposure simply by aggregating counts, dropping names, or restricting sensitive fields to verified roles.",
    transfer: {
      setting: "School science-fair project showcase",
      prompt:
        "Your school wants to share winning 6th-grade science-fair projects on the district website to celebrate student work. Which publishing rule protects student privacy while still honoring their achievements?",
      choices: [
        "Post each student's full name, home address, birth date, and personal phone number under their poster",
        "Post project titles, photos of display boards, and first-name-plus-initial credits with family consent",
        "Publish raw login passwords for each student's school account alongside their lab notebook",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A middle-school transit club wants to prove to the city that more crosswalks are needed near school. Option A publishes a public map of every student's individual home pin and walk time; Option B publishes aggregate walker counts per major intersection block with zero names or house numbers. Which option should the club choose and why?",
      choices: [
        "Option A, because exposing exact house addresses is the only way city engineers count crosswalk demand",
        "Neither option, because aggregate intersection counts violate student privacy just as much as house pins",
        "Option B, because intersection totals give city planners the exact evidence they need without exposing where individual students live or walk alone",
      ],
      correct: 2,
      rubric: {
        what: "Weighing public benefit against privacy exposure and choosing appropriate aggregation or access limits",
        notYet:
          "Publishes personally identifiable or location-tracking data openly without recognizing exposure risks or safer alternatives.",
        partly:
          "Recognizes a privacy risk in public data, needing one cue to propose an aggregated or role-restricted alternative that keeps utility.",
        yes:
          "Balances public utility against personal exposure clearly and selects privacy-preserving aggregation, minimization, or restricted access.",
      },
    },
  },

  // =========================================================================
  // NETWORKS & THE INTERNET (3 skills)
  // =========================================================================

  "csta.2-ni-04": {
    materials:
      "numbered paper packet envelopes ([SRC | DST | SEQ/TOTAL | PAYLOAD | CHK]), ACK/NACK signal cards, and yarn network links",
    stimulus:
      "Classroom Packet Protocol Spec (`MSG-v1`)\nFormat: [SRC | DST | SEQ/TOTAL | PAYLOAD | CHK]\nRules:\n  1. Split messages into numbered packets 1/N through N/N.\n  2. Receiver replies ACK <SEQ> when CHK matches; replies NACK <SEQ> when CHK fails.\n  3. Receiver reassembles packets in SEQ order (1, 2, 3...) even when they arrive out of order.\n\nSample Arrival Log (Node A -> Node B):\n  Arrived 1st: [A | B | 2/3 | \"TWORK\" | OK]\n  Arrived 2nd: [A | B | 3/3 | \"S!\"    | OK]\n  Arrived 3rd: [A | B | 1/3 | \"NE\"    | OK]",
    teach:
      "A network protocol is a shared set of formatting and response rules that lets two separate devices exchange data reliably across many hops. On the Internet, long messages are sliced into small packets that may travel different routes and arrive out of order or get damaged along the way. In our MSG-v1 protocol, header fields tell routers where each packet came from (SRC) and where it is headed (DST), sequence labels (SEQ/TOTAL) let the receiver reassemble the message in exact order, and checksum plus ACK/NACK replies let the sender resend only damaged or missing pieces.",
    guided: {
      prompt:
        "Follow Rule 3 of MSG-v1 on the Sample Arrival Log. Once all three packets reach Node B, what message does Node B reconstruct?",
      choices: [
        "\"TWORKS!NE\", because packets must always be read in the exact order they reached the receiver",
        "\"NE\", because packet 1/3 overwrites the earlier packets stored in the buffer",
        "\"NETWORKS!\", because Node B orders packets by SEQ: 1/3 (\"NE\") + 2/3 (\"TWORK\") + 3/3 (\"S!\")",
      ],
      correct: 2,
      hint: "Sort the three arrived packets by their SEQ number (1/3, then 2/3, then 3/3) before joining their PAYLOAD text.",
    },
    practice: {
      prompt:
        "Suppose packet 2/3 arrives at Node B with a damaged checksum (CHK = BAD), while packets 1/3 and 3/3 arrive with CHK = OK. According to MSG-v1 Rule 2, what should Node B send back?",
      choices: [
        "NACK 2, prompting Node A to resend only packet 2/3 while Node B keeps intact packets 1/3 and 3/3",
        "ACK 2, telling Node A that the whole message arrived cleanly with zero errors",
        "No reply at all, silently displaying the corrupted characters to the user",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each header field or response rule in MSG-v1 to the transmission problem it solves.",
      pairs: [
        ["DST (Destination address)", "Tells intermediate routers which device should receive the packet"],
        ["SEQ/TOTAL (e.g., 2/3)", "Allows correct reassembly when packets arrive out of order"],
        ["CHK (Checksum check)", "Detects whether data bits were corrupted in transit"],
        ["ACK / NACK response rule", "Confirms receipt or requests targeted retransmission"],
      ],
    },
    check: {
      prompt:
        "Node C sends a packet using a custom format [PAYLOAD | SRC] with no destination or sequence fields, while Node D expects MSG-v1. Why does communication break down?",
      choices: [
        "Network wires physically melt whenever packets contain fewer than five fields",
        "Both devices did not agree on the same protocol format, so Node D cannot parse where fields begin or end",
        "Messages can never travel between Node C and Node D unless they are exactly one letter long",
      ],
      correct: 1,
    },
    reteach:
      "Imagine mailing a three-page letter across three separate postcards. Every postcard needs a To address, a From address, and a page label ('Page 2 of 3') so your friend can put them back in order even if Page 2 arrives before Page 1. Adding a quick text message back ('Got Page 1 and 3, please resend torn Page 2') mirrors how Internet protocols like TCP/IP coordinate reliable delivery across messy real-world networks.",
    transfer: {
      setting: "School weather-buoy radio link",
      prompt:
        "A lake weather buoy splits daily sensor logs into 4 radio packets. Packet 3/4 gets lost during a storm while packets 1/4, 2/4, and 4/4 receive ACK replies. After the waiting window closes with no ACK for packet 3/4, what does a reliable protocol tell the buoy to do?",
      choices: [
        "Shut down permanently because one dropped radio packet can never be recovered",
        "Skip packet 3/4 forever and renumber packet 4/4 as packet 3/3",
        "Retransmit packet 3/4 until the shore station sends ACK 3, then assemble all four packets in order",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Node X receives four MSG-v1 packets from Node Y in arrival order: 3/4='CO', 1/4='PR', 4/4='L', 2/4='OTO' (with 2/4 initially CHK=BAD, then re-sent after NACK 2 with CHK=OK). What final word does Node X assemble, and which protocol rules made recovery possible?",
      choices: [
        "\"PROTOCOL\", using SEQ/TOTAL for ordering plus CHK and NACK 2 to retransmit only the corrupted packet",
        "\"COPRLOTO\", using raw arrival order and ignoring the CHK mismatch on packet 2/4",
        "\"PRCOL\", dropping packet 2/4 permanently after its first checksum mismatch",
      ],
      correct: 0,
      rubric: {
        what: "Modeling packet headers, sequence reassembly, checksum verification, and acknowledgment rules in a shared network protocol",
        notYet:
          "Reads payloads in raw arrival order, ignores checksum/NACK recovery, or omits why sender and receiver need a shared format.",
        partly:
          "Reassembles out-of-order packets accurately, needing one cue to explain how checksum and ACK/NACK handle a damaged packet.",
        yes:
          "Reassembles numbered packets accurately, models targeted NACK retransmission on checksum failure, and explains why shared protocol rules enable device communication.",
      },
    },
  },

  "csta.2-ni-05": {
    materials:
      "Layered Security Defense Cards (Physical Safeguards vs. Digital Safeguards) and threat-scenario strips",
    stimulus:
      "School Robotics Lab — Layered Security Inventory\nPhysical Measures:\n  - Badge-locked server closet door\n  - Locked steel charging cart for lab tablets\n  - Privacy screen filter on front-desk attendance monitor\nDigital Measures:\n  - Multi-factor authentication (password + 6-digit code) on gradebook portal\n  - Automatic 5-minute screen lock with PIN\n  - Role-based permissions (students edit project files only; admin roster is read-blocked)\n  - Full-disk encryption on teacher laptops",
    teach:
      "Protecting electronic information requires both physical security measures (controlling hands-on access to rooms, screens, and hardware) and digital security measures (controlling logins, file permissions, and stored data). Neither layer is sufficient by itself: a badge-locked server closet stops someone from unplugging a drive in person, yet cannot stop a remote attacker guessing a weak password; conversely, strong passwords cannot stop a passerby reading an unlocked screen or stealing an unencrypted laptop. Matching each safeguard to the exact access path it blocks builds layered security—often called defense in depth.",
    guided: {
      prompt:
        "Review the Layered Security Inventory. A teacher's laptop is accidentally left in an unlocked car and stolen, yet the thief cannot read the saved student rosters on its hard drive. Which digital safeguard blocked that data exposure?",
      choices: [
        "Full-disk encryption on the laptop, which scrambles stored files without the unlock key",
        "The badge-locked server closet door back at the school building",
        "The privacy screen filter taped to the front-desk attendance monitor",
      ],
      correct: 0,
      hint: "Look for the digital measure that protects files even after someone physically possesses the laptop drive.",
    },
    practice: {
      prompt:
        "Why does the robotics lab pair a locked steel charging cart (physical) with automatic 5-minute screen locks and role-based permissions (digital)?",
      choices: [
        "Using physical and digital measures together disables Wi-Fi so tablets never update",
        "Each layer blocks a different access risk—hardware theft after hours versus unauthorized tampering while devices are out",
        "Digital permissions only function while a tablet is physically locked inside a metal cart",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each physical or digital safeguard to the specific unauthorized access it blocks.",
      pairs: [
        ["Privacy screen filter on front-desk monitor", "Blocks hallway passersby from shoulder-surfing attendance names"],
        ["Multi-factor authentication (MFA)", "Blocks remote login even if a password alone is leaked"],
        ["Badge-locked server closet door", "Blocks unauthorized walk-in tampering with network hardware"],
        ["Role-based file permissions", "Blocks student accounts from viewing or editing admin rosters"],
      ],
    },
    check: {
      prompt:
        "A remote attacker obtains a staff password from a phishing email and tries logging into the school gradebook from another city. Which safeguard from the inventory directly blocks that remote login attempt?",
      choices: [
        "Locking the classroom tablet charging cart at the end of 6th period",
        "Attaching a cable lock between the hallway monitor and the desk leg",
        "Multi-factor authentication requiring a second verification code the attacker does not possess",
      ],
      correct: 2,
    },
    reteach:
      "Sort every security measure by asking one quick question: 'Does this stop a hand/eye in the physical room, or does it stop a login/file read in software?' Locks, badges, camera-covers, and privacy filters guard the physical world; MFA, PIN timeouts, permissions, encryption, and security updates guard the digital world. Good security plans always match the right safeguard to the threat—and layer both kinds together so one slip does not expose everything.",
    transfer: {
      setting: "School-newspaper photo archive",
      prompt:
        "The school newspaper stores student photos on a shared lab workstation beside a busy hallway. Staff worry about both students walking up to an unattended desk and guests browsing restricted raw folders online. Which paired plan covers both risks?",
      choices: [
        "Enable a short automatic screen lock plus role-based folder permissions, and angle the monitor with a privacy filter",
        "Tape the shared password onto the monitor frame and unplug the room door lock",
        "Keep every photo folder public online while locking only the keyboard in a drawer overnight",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A middle school notices two separate risks: (1) visitors waiting in the lobby can see student medical alerts on the reception screen, and (2) all student laptops share one administrator login that lets any user change firewall rules. Which pair of safeguards directly matches each risk?",
      choices: [
        "1) Encrypt the printer paper tray; 2) bolt the Wi-Fi router to the ceiling",
        "1) Install a physical privacy screen filter and angled monitor placement; 2) switch laptops to individual least-privilege student accounts",
        "1) Enable multi-factor authentication on the lobby clock; 2) paint the laptops bright yellow",
      ],
      correct: 1,
      rubric: {
        what: "Matching physical and digital security measures to the specific unauthorized access paths they block",
        notYet:
          "Pairs a physical threat with an unrelated digital tool (or vice versa) or relies on a single weak safeguard for unrelated threats.",
        partly:
          "Matches one safeguard cleanly to its threat, needing one cue to pair complementary physical and digital layers.",
        yes:
          "Connects both physical and digital safeguards accurately to the exact access paths each blocks and explains how layered defenses work together.",
      },
    },
  },

  "csta.2-ni-06": {
    materials:
      "alphabet shift wheels (A=0 to Z=25), 2-row rail-fence grid strips, and cipher-comparison tables",
    stimulus:
      "Two Reversible Classroom Cipher Models (Letters A=0 to Z=25)\nModel 1 — Caesar Shift (+3): Replace each letter with the letter 3 places later (X->A, Y->B, Z->C).\n  Example: CODE -> C(2)+3=F(5), O(14)+3=R(17), D(3)+3=G(6), E(4)+3=H(7) => FRGH\nModel 2 — 2-Row Rail-Fence Transposition: Write letters alternating Top (positions 0,2,4...) and Bottom (positions 1,3,5...), then read Top row followed by Bottom row.\n  Example: PACKET -> Top: P,C,E | Bottom: A,K,T => PCEAKT",
    teach:
      "Encryption scrambles readable plaintext into ciphertext using an agreed rule and key so only someone who knows the reverse rule can recover the message. Two classic classroom models show two different ideas: a Caesar Shift uses substitution (replacing each letter with another shifted letter), while a 2-Row Rail-Fence uses transposition (keeping the exact original letters but scrambling their order across zigzag rows). Practicing both models builds intuition for reversible keys—yet it is equally important to recognize why classroom ciphers are NOT real security: Caesar has only 25 possible shifts and Rail-Fence has very few row counts, so even a short script breaks both instantly, whereas real Internet security uses modern algorithms like AES and TLS with vast key spaces.",
    guided: {
      prompt:
        "Use Model 1 (Caesar Shift +3) from the stimulus to encrypt the plaintext word DATA.",
      choices: [
        "AXQX, by shifting every letter 3 steps backward through the alphabet",
        "GDWD, because D->G, A->D, T->W, and A->D",
        "DTAA, by reading alternating letters on Top and Bottom rows",
      ],
      correct: 1,
      hint: "Move each letter 3 spots forward: D -> E, F, G; A -> B, C, D; T -> U, V, W.",
    },
    practice: {
      prompt:
        "Use Model 2 (2-Row Rail-Fence Transposition) to encrypt the 6-letter word SIGNAL.",
      choices: [
        "VLJQDO, shifting every letter of SIGNAL forward by three alphabet positions",
        "LANGIS, reversing the six letters of SIGNAL from back to front in one row",
        "SGAINL, reading Top row (S, G, A) followed by Bottom row (I, N, L)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classroom cipher operation or limitation to the correct model description.",
      pairs: [
        ["Replaces each letter with another shifted letter", "Substitution model (Caesar Shift)"],
        ["Keeps original letters but reorders them across rows", "Transposition model (Rail-Fence)"],
        ["Only 25 non-zero shift keys exist to test", "Why Caesar is broken trivially by brute force"],
        ["Modern AES / TLS encryption with huge key spaces", "Real-world standard used for web security"],
      ],
    },
    check: {
      prompt:
        "You receive the Caesar Shift (+3) ciphertext WHVW from a partner. Apply the reverse rule (-3) to recover the original plaintext word.",
      choices: [
        "TEST, because W->T, H->E, V->S, and W->T",
        "ZKYZ, because shifting forward by 3 again decodes a Caesar cipher",
        "WHVW, because Caesar shifts cannot be reversed without changing every letter to a number",
      ],
      correct: 0,
    },
    reteach:
      "Compare our two classroom models side by side on paper: Caesar changes WHAT letters appear (each A becomes D), while Rail-Fence changes WHERE the same letters sit (alternating top and bottom rows). To undo Caesar +3, slide 3 steps left; to undo 2-Row Rail-Fence, split the ciphertext into its Top half (rounding up for odd lengths) and Bottom half, then zip one letter from Top and one from Bottom back together. Remember: these models teach how keys and reversibility work—never use them to guard real passwords or private data.",
    transfer: {
      setting: "School club login security review",
      prompt:
        "A student proposes protecting real member passwords on the robotics club website by encrypting them with a Caesar Shift (+7) or a 3-Row Rail-Fence cipher. Why must the club reject both classroom models for real passwords?",
      choices: [
        "Classroom ciphers are irreversible one-way scrambles, so the club website could never verify a login",
        "Both models have tiny key spaces that scripts crack easily; real logins need modern cryptographic standards",
        "Caesar shifts only process four-letter words and reject every password containing digits or extra letters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Decrypt the 7-letter Model 2 (2-Row Rail-Fence) ciphertext NTOKEWR (Top row has 4 letters NTOK, Bottom row has 3 letters EWR), and explain why neither classroom model provides real-world security.",
      choices: [
        "Plaintext is KROWTEN; classroom ciphers are unsafe only because they take too many pages to write by hand",
        "Plaintext is NETWORK; classroom ciphers are real security as long as you keep the shift number written in a notebook",
        "Plaintext is NETWORK; both classroom models have tiny key spaces easily broken by pattern analysis or brute-force scripts, unlike modern standards such as AES/TLS",
      ],
      correct: 2,
      rubric: {
        what: "Applying reversible substitution and transposition classroom cipher models accurately and explaining why they are not real security",
        notYet:
          "Misapplies the forward or reverse cipher rule or claims that classroom shift or rail-fence ciphers provide real-world security.",
        partly:
          "Encrypts or decrypts one classroom model accurately, needing one cue to compare substitution vs. transposition or explain why real security requires modern encryption.",
        yes:
          "Encrypts and decrypts cleanly with both reversible classroom models, distinguishes substitution from transposition, and clearly explains why tiny key spaces make them models rather than real security.",
      },
    },
  },
};
