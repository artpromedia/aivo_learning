/**
 * K12-9 Wave 2 skill lessons: Executive Function (Grades 3–5, Compass).
 *
 * Covers all 39 Grade 3, Grade 4, and Grade 5 executive-function skills with
 * age-respectful, neurodiversity-affirming instruction on live self-monitoring,
 * duration calibration, binder and digital organization, working-memory tools,
 * dependency planning, task initiation, flexible shifting, and self-advocacy
 * (never punitive, never speed-scored, honoring AAC, sign, voice, and text).
 */

export const lessons = {
  // ===========================================================================
  // GRADE 3 (13 skills)
  // Key balance: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.3.catch-errors-live": {
    materials:
      "multi-step pattern strips, colored check-dots, pencil with eraser, and a checkpoint card",
    teach:
      "When a task has several connected steps, waiting until the very end to check can mean one early slip gets carried into every step that follows. Instead, pause briefly after finishing a part, compare what you just made against the rule or direction, and fix any mismatch right away. Marking each catch with a small dot or star shows where your check improved the next step—at your own steady pace.",
    guided: {
      prompt:
        "Devon is building a plus-4 number pattern on a strip: 4, 8, 12, 15. He pauses at step four before writing the fifth number. What should he fix and mark before continuing?",
      choices: [
        "Change 15 to 16, mark the catch, and write 20 next",
        "Keep 15 on the strip and write 19 next so all five spaces stay filled cleanly",
        "Erase the whole strip back to 4 and switch the worksheet rule to adding 3",
      ],
      correct: 0,
      hint: "Add 4 to 12 to check step four before deciding what belongs in step five.",
    },
    practice: {
      prompt:
        "Maya is writing a three-step water-cycle explanation. After finishing Step 2, she pauses and notices she wrote that liquid rain turns into clouds during cooling, mixing up evaporation and condensation before drafting Step 3. What keeps her explanation accurate?",
      choices: [
        "Finish drafting Step 3 first and keep the swapped science terms inside Step 2 until tomorrow",
        "Fix Step 2 to describe vapor cooling into droplets, star the catch, and write Step 3",
        "Cross out Step 2 entirely and turn in only Steps 1 and 3 with a neat heading",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mid-task checkpoint observation to the helpful live-correction action.",
      pairs: [
        [
          "Step 2 of a number rule added 3 instead of 4",
          "Fix step 2 now so step 3 builds on the true value",
        ],
        [
          "A bar for 7 books was shaded up to line 5",
          "Extend the bar to 7 before comparing days",
        ],
        [
          "You caught and repaired a swapped label halfway through",
          "Place a check-dot to mark where the fix guided the next part",
        ],
        [
          "Every checked part matches the direction so far",
          "Move calmly on to the next step on the board",
        ],
      ],
    },
    check: {
      prompt:
        "Liam is shading a classroom book-count bar graph. Monday shows 6 books and Tuesday should show 8 books, yet after coloring Tuesday he pauses and sees the bar stops at 6. Why should he repair Tuesday's bar before answering the comparison questions below the graph?",
      choices: [
        "Because every bar on a classroom graph must be a different height from Monday's bar",
        "Because bar graphs only allow even totals after you finish shading Wednesday's column",
        "Because fixing Tuesday to 8 now prevents building comparison answers on an error",
      ],
      correct: 2,
    },
    reteach:
      "Catching a slip in the middle of a job is a smart builder's habit, not a setback! Try putting a small paper clip or sticky arrow after Step 2 on your page. When your work reaches that clip, take one calm look back at the rule, repair anything that drifted, tap a check-dot or AAC 'fixed it' button, and then continue knowing your foundation is solid.",
    transfer: {
      setting: "School garden planting row",
      prompt:
        "In the school garden, a row follows the repeating planting guide: bean, bean, radish. After placing six seeds in the soil trench, Priya pauses to check and spots radish, bean, bean, bean, radish, bean—seed one was out of order before she covers the trench. What is her strongest next move?",
      choices: [
        "Fix the misplaced seeds to match bean, bean, radish before covering",
        "Cover all six seeds with soil right away and adjust the planting chart next week",
        "Pull out all wooden row stakes and plant only radish seeds for the whole bed",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Noah is making a four-part fraction strip by folding paper into fourths, labeling each section 1/4, and shading three sections. Right after folding, he pauses and counts only three equal panels instead of four. Which action demonstrates live error checking?",
      choices: [
        "Label all three panels 1/4 anyway and shade two sections so the paper looks tidy",
        "Refold into four equal sections, mark the catch, then label each 1/4",
        "Trim one third off the edge of the paper strip so only two folded panels remain",
      ],
      correct: 1,
      rubric: {
        what: "Catch and repair a mid-task error before building on it",
        notYet:
          "Continues through later steps without pausing at checkpoints or leaves a spotted mid-task mismatch uncorrected.",
        partly:
          "Locates a mid-task mismatch when prompted to pause and repairs it with guidance on how the fix affects the next step.",
        yes: "Independently pauses after a completed part, fixes an actual error before building on it, and marks how the catch shaped the next action.",
      },
    },
  },

  "aivo.executive-function.3.estimate-then-time": {
    materials:
      "visual count-up timer, duration estimate-and-observation log card, and familiar classroom task",
    teach:
      "Our sense of how long a job takes gets sharper when we treat every estimate like a friendly science prediction. Before starting a familiar task, record your best guess in minutes, then run a quiet count-up timer while working at your normal steady pace. Afterward, compare the guess with the actual duration and note what made the job shorter or longer so your next estimate becomes even more useful.",
    guided: {
      prompt:
        "Elena guessed it would take 10 minutes to write eight spelling words and sketch a small picture beside each one. Working calmly, her count-up timer showed 16 minutes. What should she record as a realistic estimate for next week's eight-word illustrated list?",
      choices: [
        "Keep 10 minutes on the log and skip the word sketches to match her first guess",
        "Adjust the next estimate to about 16 minutes because sketching took extra time",
        "Lower the next estimate to 5 minutes so the weekly spelling sheet looks shorter",
      ],
      correct: 1,
      hint: "Use the observed 16 minutes—and why it took longer—to adjust next week's prediction.",
    },
    practice: {
      prompt:
        "Sam predicted 20 minutes to read a four-page wildlife article, and his count-up timer showed 12 minutes when he finished comfortably. What does comparing 20 minutes with 12 minutes tell him for planning tomorrow's similar four-page reading?",
      choices: [
        "He should raise tomorrow's estimate to 30 minutes to add an extra safety margin",
        "The classroom timer miscounted because estimates are meant to match observed times",
        "Four pages took 8 minutes less, so planning about 12 to 15 minutes fits better",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each estimate-versus-observation result to the planning adjustment that makes sense.",
      pairs: [
        [
          "Guessed 8 minutes; observed 15 minutes with steady work",
          "Plan about 15 minutes next time",
        ],
        [
          "Guessed 25 minutes; observed 14 minutes with steady work",
          "Trim next estimate closer to 15 minutes",
        ],
        [
          "Guessed 12 minutes; observed 13 minutes",
          "Keep a similar 12-to-15-minute estimate",
        ],
        [
          "Guessed 10 minutes; observed 18 minutes due to sharpening broken pencils",
          "Note the supply delay and prep pencils first",
        ],
      ],
    },
    check: {
      prompt:
        "Tariq estimated 6 minutes to clean up watercolor trays and wipe his desk. His count-up timer recorded 12 minutes because rinsing brushes at the shared sink took extra turns. What is the most helpful takeaway from that 6-minute difference?",
      choices: [
        "Include sink-wait time and plan about 12 minutes tomorrow",
        "Stop rinsing watercolor brushes at the sink so cleanup stays inside 6 minutes",
        "Skip writing duration estimates whenever art cleanup requires using a shared sink",
      ],
      correct: 0,
    },
    reteach:
      "A count-up timer is a measuring ruler for time, never a contest! Think of it like measuring a desk with a tape measure: first you guess how wide it looks, then you measure to learn the real size. When your observed time differs from your guess, write one brief reason—like 'lots of cutting' or 'fewer pages than I thought'—and let that clue guide your next estimate.",
    transfer: {
      setting: "Evening chapter reading",
      prompt:
        "At home, Mia guessed reading one library chapter and jotting two sticky notes would take 15 minutes. Looking up two unfamiliar words brought the observed duration to 22 minutes. How should she plan her reading block tomorrow evening?",
      choices: [
        "Keep 15 minutes on her schedule and skip checking unfamiliar vocabulary words",
        "Plan roughly 22 minutes to cover both reading and checking new words",
        "Block off 45 full minutes tomorrow even though tonight's chapter took 22 minutes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Omar guessed 10 minutes to build six division models with base-ten blocks. Working carefully at his own pace, the count-up timer showed 17 minutes because trading tens rods for ones cubes took extra steps. Which statement uses the comparison well?",
      choices: [
        "Omar missed his 10-minute target and should build only three models next session",
        "Omar should stop recording estimates because 10 and 17 did not match each other",
        "Trading blocks added 7 minutes, so about 17 minutes is a stronger next estimate",
      ],
      correct: 2,
      rubric: {
        what: "Compare a duration estimate with an observed task duration and revise the next estimate",
        notYet:
          "Leaves the original estimate unchanged after observing a large gap or treats a longer observed time as a mistake.",
        partly:
          "Calculates the difference between guessed and observed time but needs a prompt to name a concrete reason for revising the next estimate.",
        yes: "Records a calm estimate and observed duration, compares both values, and explains a specific reason for adjusting the next estimate.",
      },
    },
  },

  "aivo.executive-function.3.find-any-paper-fast": {
    materials:
      "subject binder with labeled color dividers, front return pocket, and three mock school sheets",
    teach:
      "A reliable filing system saves energy because every paper has one predictable home instead of hiding in a loose stack. Clear labels on binder tabs or folders—like Math, Reading, Science, and Return to School—tell your eyes exactly where to look when a sheet is requested. Putting each page right back behind its matching tab after you use it keeps the whole system dependable day after day.",
    guided: {
      prompt:
        "Zoe uses a binder with four labeled tabs: Math, Reading, Science, and Return to School. Her partner asks to check last Tuesday's volcano cross-section diagram. Where should Zoe look first, and where should the diagram go once they finish checking it?",
      choices: [
        "Search the bottom of the backpack and fold the diagram inside her weekly planner",
        "Open the Reading tab first and slide the diagram into Return to School afterward",
        "Open the Science tab and clip the diagram back behind Science afterward",
      ],
      correct: 2,
      hint: "Match the paper's subject—a volcano diagram—to its labeled divider for both lookup and return.",
    },
    practice: {
      prompt:
        "Every afternoon, Caleb has trouble locating his math practice sheet because old school flyers and blank drawing paper are stuffed into his Math folder pocket. What barrier is slowing his retrieval, and what fixes it?",
      choices: [
        "Clutter hides active work; clear old flyers out and file only math sheets there",
        "The Math folder color blends in; swap it for an unlabeled clear plastic sleeve",
        "Math practice sheets slide too easily; carry them folded inside a lunch bag instead",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each classroom paper to the labeled binder section where it stays easy to locate.",
      pairs: [
        ["Signed museum permission slip", "Return to School pocket"],
        ["Fractions area-model worksheet", "Math tab"],
        ["Character traits chart for book club", "Reading tab"],
        ["Daily rainfall measurement log", "Science tab"],
      ],
    },
    check: {
      prompt:
        "After pulling her biography outline from the Reading section to verify two dates during writing workshop, what filing habit keeps Hannah's binder dependable tomorrow?",
      choices: [
        "Tuck the loose outline inside the front binder cover so the edges stay visible",
        "Return the outline directly behind the Reading tab before packing up",
        "Place the outline behind the Science tab since that binder section is already open",
      ],
      correct: 1,
    },
    reteach:
      "When a paper is tough to find, treat it like a clue about the system rather than blaming yourself! Check three simple questions: Does this type of paper have its own clear label? Is the label easy to read from the edge? Did the paper return to its matching spot after last use? Fixing even one of those three barriers makes finding any sheet calm and dependable.",
    transfer: {
      setting: "Home desk file boxes",
      prompt:
        "At home, Jordan keeps three labeled upright bins: Library Books, Weekly Homework, and Finished Keepsakes. On Wednesday evening, Jordan needs a spelling menu due Thursday. Which lookup and return routine keeps the home setup reliable?",
      choices: [
        "Check Finished Keepsakes first and leave the spelling menu flat on the kitchen counter",
        "Empty all three upright bins onto the floor so every loose sheet is visible at once",
        "Pull the menu from Weekly Homework and place it right back inside afterward",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a binder check, Sofia looks in two sections before finding her state-regions map tucked inside her Math folder because her Social Studies divider lost its label. Which two steps repair her retrieval system?",
      choices: [
        "Move the map to Social Studies and replace the missing divider label",
        "Keep every future Social Studies map inside the Math folder for the rest of the year",
        "Remove all four binder dividers so every school paper stays inside one single stack",
      ],
      correct: 0,
      rubric: {
        what: "Retrieve and return papers reliably using a labeled binder or folder system",
        notYet:
          "Searches randomly through loose piles or leaves retrieved papers unfiled outside their matching section.",
        partly:
          "Locates requested papers with one reminder to check labels, or files two of three mock papers back into their proper spots.",
        yes: "Uses clear labels to retrieve requested papers calmly, returns each to its matching section, and spots a filing barrier to improve.",
      },
    },
  },

  "aivo.executive-function.3.hold-interim-result": {
    materials:
      "number strip to 20, two-color counters, AAC number grid, and dry-erase check board",
    teach:
      "Two-step mental math asks your brain to hold one small answer safely while completing a second step. For example, to find 6 + 5 and then subtract 3, first find 6 + 5 = 11, park that 11 with a chosen anchor—like picturing it on a number strip, touching 11 on an AAC grid, or tapping fingers—and then compute 11 - 3 = 8. Checking your mental path against written steps afterward confirms that your anchor worked.",
    guided: {
      prompt:
        "First add 7 + 6 and hold that intermediate sum using your chosen mental or finger anchor. Next, subtract 4 from the number you are holding. What is the final result?",
      choices: [
        "9 after holding 13 and taking away 4",
        "13 after stopping right at the first sum",
        "17 after holding 13 and adding 4 more",
      ],
      correct: 0,
      hint: "7 + 6 makes 13; hold 13 safely, then take away 4.",
    },
    practice: {
      prompt:
        "Compute 15 - 7 first, park that result using a number-strip image or AAC tile, and then add 6 to the number you held. Which final answer checks out?",
      choices: ["12 total", "14 total", "16 total"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-step calculation to the intermediate result you hold after Step 1.",
      pairs: [
        ["Step 1 of 8 + 4, then subtract 5", "Hold 12"],
        ["Step 1 of 16 - 9, then add 6", "Hold 7"],
        ["Step 1 of 9 + 6, then subtract 8", "Hold 15"],
        ["Step 1 of 14 - 6, then add 9", "Hold 8"],
      ],
    },
    check: {
      prompt:
        "Priya solves 9 + 5 first, holds that intermediate number quietly, and then subtracts 6 before checking on paper. Which path shows both the held value and the final answer accurately?",
      choices: [
        "Hold 16 after Step 1, then reach 10",
        "Hold 14 after Step 1, then reach 20",
        "Hold 14 after Step 1, then reach 8",
      ],
      correct: 2,
    },
    reteach:
      "If the first number slips away while you look at the second step, give your working memory a steady anchor! Right after Step 1, whisper the number once, press that tile on your AAC board, or point to it on a desktop number strip to 20. Holding that one anchor while counting the second step keeps both numbers from colliding, and a quick written check confirms your work.",
    transfer: {
      setting: "Art bin marker count",
      prompt:
        "A classroom caddy holds 12 washable markers. One table returns 5 markers to the caddy, and then another group borrows 8 markers for a poster. Holding the first total before subtracting, how many markers remain in the caddy?",
      choices: ["9 markers", "15 markers", "17 markers"],
      correct: 0,
    },
    show: {
      prompt:
        "Start with 18 - 9, keep that intermediate result ready with your chosen mental or gestural support, and then add 7 before checking against written work. Which outcome matches both steps?",
      choices: [
        "Hold 11 from Step 1, then reach 18",
        "Hold 9 from Step 1, then reach 16",
        "Hold 9 from Step 1, then reach 15",
      ],
      correct: 1,
      rubric: {
        what: "Hold an intermediate calculation within 20 and apply it accurately in a second step",
        notYet:
          "Stops after the first operation or combines numbers from both steps without retaining the intermediate value.",
        partly:
          "Obtains the correct intermediate value but needs a cue to carry it cleanly into the second operation and check against written work.",
        yes: "Uses a chosen mental, gestural, or AAC anchor to hold the Step 1 result within 20, completes Step 2 accurately, and verifies against written work.",
      },
    },
  },

  "aivo.executive-function.3.mark-steps-done": {
    materials:
      "numbered step checklist card, erasable marker or check chips, and a sample project board",
    teach:
      "A written or symbol plan only helps you see what is left when your checkmarks tell the exact truth. Marking each step right after you finish it turns your checklist into a map—so even if a fire drill, lunch bell, or question interrupts your work, one glance shows the first blank box waiting next. And if you accidentally check a box early, simply uncheck it so the plan stays honest and helpful.",
    guided: {
      prompt:
        "Leo's four-step desert-plant poster checklist shows: [x] Pick a desert plant, [x] Write 3 facts, [ ] Sketch roots and leaves, [ ] Label each part. Returning from an assembly, which step should Leo begin next?",
      choices: [
        "Start over from Step 1 and pick a brand-new desert plant for the poster",
        "Sketch roots and leaves because it is the first blank step",
        "Check off Step 3 right now and turn the poster in with only facts written",
      ],
      correct: 1,
      hint: "Find the first empty box on the list right after the checked items.",
    },
    practice: {
      prompt:
        "While building a bridge model, Maya checked off Step 3 ('Tape support triangles to deck') as soon as she grabbed the tape dispenser, before taping a single triangle. How should she keep her plan truthful?",
      choices: [
        "Leave Step 3 checked off and rely on memory to tape the triangles before class ends",
        "Move straight to Step 4 so all the checkmarks appear in smooth top-to-bottom order",
        "Unmark Step 3 until the support triangles are actually taped onto the deck",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each checklist situation to the action that keeps remaining work visible.",
      pairs: [
        [
          "Steps 1 and 2 are finished; Step 3 has an empty box",
          "Start Step 3 right after an interruption",
        ],
        [
          "Step 4 was checked before the sentences were written",
          "Unmark Step 4 so it still shows as needed",
        ],
        [
          "You just glued the final caption onto your chart",
          "Mark the caption box done right away",
        ],
        [
          "Every box on the plan is accurately checked",
          "Review the finished work before submitting",
        ],
      ],
    },
    check: {
      prompt:
        "After coming back from music class, Devon glances at his five-step book-review card. Steps 1, 2, and 3 carry clean checkmarks, while Step 4 ('Describe favorite scene') and Step 5 ('Check spelling') are blank. What does his plan communicate?",
      choices: [
        "Start Step 4 now and keep Step 5 visible for afterward",
        "Redo Step 3 completely to verify that it matches Step 1 and Step 2",
        "Tuck the checklist away because more than half of the boxes are marked",
      ],
      correct: 0,
    },
    reteach:
      "Think of your checklist like stepping stones across a stream: each checkmark means your foot already landed safely on that stone. If you use a paper card, AAC checklist, or movable check chips, wait until the action is truly finished before moving the chip across. If a box gets marked too soon, sliding the chip back left immediately shows your real next stone!",
    transfer: {
      setting: "After-school snack prep",
      prompt:
        "Helping make trail mix at home, Priya pauses to answer the phone and returns to her symbol recipe card: [x] Wash hands, [x] Measure oats, [ ] Stir in raisins and seeds, [ ] Scoop into bowls. What keeps the recipe moving smoothly?",
      choices: [
        "Measure out a second scoop of dry oats from Step 2 before reading further",
        "Follow the first blank box and stir in the raisins and seeds",
        "Scoop the plain oats straight into bowls and leave out the raisins and seeds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Checking his diorama plan before packing up, Sam sees checkmarks on all four boxes, yet the animal habitat labels on his desk are still blank. Which action fixes the plan accurately?",
      choices: [
        "Turn the diorama in right away since every checkbox on his card is marked",
        "Recycle the blank label strips so the desk matches the fully checked card",
        "Unmark the label box, write and attach the labels, then re-check it done",
      ],
      correct: 2,
      rubric: {
        what: "Mark finished steps accurately and identify remaining work after interruptions",
        notYet:
          "Marks steps before completing them without correcting the list or restarts already-finished steps after a pause.",
        partly:
          "Identifies the next blank step after an interruption when guided to inspect the checklist, though needs support spotting an early check.",
        yes: "Accurately marks completed steps, locates the next unfinished action after a break, and corrects a prematurely checked box via text, sign, or AAC.",
      },
    },
  },

  "aivo.executive-function.3.one-place-for-assignments": {
    materials:
      "weekly assignment planner sheet or tablet task list, colored highlight strip, and three mock notices",
    teach:
      "When assignment instructions end up scattered on loose slips, jacket pockets, and stray corners of notebooks, it is easy to miss a due date or forget a task entirely. Keeping every new assignment in one agreed home—whether a paper planner, desk sheet, or accessible tablet list—at the moment it is given protects your memory. Each entry works best when it holds two key facts: what the task is and when it is needed.",
    guided: {
      prompt:
        "Right before dismissal, the teacher posts: 'Complete Math Workbook page 42 by Wednesday.' Which entry in Jordan's agreed weekly planner preserves every essential detail?",
      choices: [
        "Writing 'Math workbook' on a scrap sticky note stuck to a water bottle",
        "Writing 'Workbook page 42' in the planner while leaving out the subject and day",
        "Writing 'Math p. 42 — due Wed' inside the agreed weekly planner box",
      ],
      correct: 2,
      hint: "Keep the note in the single agreed planner and include both the exact task and the due day.",
    },
    practice: {
      prompt:
        "Checking his agreed assignment sheet at home, Owen sees an entry that reads only 'Science questions.' What omitted detail makes it hard to know what to do tonight?",
      choices: [
        "The specific page or question numbers and the due date",
        "The exact marker color the teacher used on the board",
        "How many classmates sit around Owen's science table",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each piece of an assignment notice to its job inside your agreed planner.",
      pairs: [
        ["'Reading ch. 4 summary'", "Identifies the exact task to complete"],
        ["'Due Friday'", "Shows when the work is needed"],
        ["'Bring green science notebook'", "Lists a required material"],
        ["Single weekly planner page", "Provides one reliable lookup spot"],
      ],
    },
    check: {
      prompt:
        "Why does recording all three daily assignments in one agreed planner or tablet list beat writing one on a folder, one on a bookmark, and remembering the third?",
      choices: [
        "Because teachers only accept homework tracked inside spiral paper notebooks",
        "Because one agreed spot keeps every task and due date easy to find",
        "Because splitting notes across three places adds extra tasks to your evening",
      ],
      correct: 1,
    },
    reteach:
      "Pick one trusted home for assignments—a spiral planner, a clipped desk sheet, a voice-note folder, or an AAC task page—and make a habit of opening it the moment an assignment is announced. Use a quick two-part check before closing it: 'Did I capture WHAT to do? Did I capture WHEN it is needed?' If one piece is missing, ask or check the board right then.",
    transfer: {
      setting: "After-school robotics club",
      prompt:
        "At robotics club, the mentor announces two prep tasks for next Tuesday: sketch a wheel bumper and bring two cardboard tubes. Where should Maya record those instructions?",
      choices: [
        "On the back of a hallway concert flyer that might get recycled at home",
        "Purely inside memory until she walks into robotics club next Tuesday",
        "In her single agreed planner or device list with 'due next Tue' noted",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena retrieves three notices from her weekly planner: (1) 'Spelling sort — due Thu', (2) 'Fractions p. 19 — due Wed', and (3) 'Book poster'. Which entry has an omitted detail, and what repairs it?",
      choices: [
        "Entry 3 lacks a due date and specifics; verify and add them in the planner",
        "Entry 1 looks too brief; recopy it onto the outside cover of her math binder",
        "Entry 2 sits out of order; erase it because Wednesday arrives before Thursday",
      ],
      correct: 0,
      rubric: {
        what: "Record and retrieve assignments with task and due date in one agreed location",
        notYet:
          "Records assignments in scattered places or omits both the specific task and needed date.",
        partly:
          "Places assignment notices in the agreed planner but leaves out a needed date or page detail on one entry.",
        yes: "Captures assignment notices in one agreed planner or device with task and due date intact, retrieves them reliably, and spots omitted details.",
      },
    },
  },

  "aivo.executive-function.3.pick-start-strategy": {
    materials:
      "posted Start-Strategy Menu card, masking strip to isolate one item, and sample task cards",
    stimulus:
      "Posted Start-Strategy Menu: (1) Ask a specific clarifying question, (2) Circle only Step 1 and cover the rest, (3) Gather missing tools or open the reference page, (4) Put on headphones or shift to a quieter work spot.",
    teach:
      "Getting stuck before Step 1 is never a sign of low effort—it is usually a signal that a real barrier is in the way, such as unclear directions, too many steps crowding one page, a missing tool, or loud noise around you. When you name the exact barrier first, you can pick a matching starting support from your posted menu and take one small first action to get underway.",
    guided: {
      prompt:
        "Marcus stares at a 12-problem math sheet and feels frozen because all twelve boxes crowd the page at once. Naming the barrier as too many visible steps, which menu strategy matches best?",
      choices: [
        "Circle Problem 1, cover Problems 2–12 with a paper strip, and begin",
        "Put on noise-reducing headphones even though the classroom is already quiet",
        "Wait silently at his table until work time finishes without touching the sheet",
      ],
      correct: 0,
      hint: "Look at option 2 on the Start-Strategy Menu for shrinking a crowded page down to one step.",
    },
    practice: {
      prompt:
        "The science sheet says, 'Compare two animals from the chart,' yet Priya cannot tell which chart in the room the prompt means. What barrier is stalling her, and which menu move fits?",
      choices: [
        "Too many steps on one page; fold the worksheet to hide the bottom questions",
        "Unclear directions; ask the teacher or check the board for the exact chart",
        "Classroom sound distraction; put on headphones and move to the back table",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each concrete getting-started barrier to the menu strategy that unlocks it.",
      pairs: [
        [
          "Crowded worksheet with ten boxes on one page",
          "Circle Step 1 and cover the remaining boxes",
        ],
        [
          "Prompt mentions a rule you did not catch",
          "Ask one specific clarifying question",
        ],
        [
          "Desk is missing the ruler needed for item 1",
          "Gather the missing tool before starting",
        ],
        [
          "Hallway footsteps keep pulling your ears away",
          "Use headphones or move to a quieter spot",
        ],
      ],
    },
    check: {
      prompt:
        "During reading block, hallway cart wheels keep interrupting Devon before he can finish line one of his article. Which menu strategy addresses the actual obstacle?",
      choices: [
        "Ask the teacher what page number to open even though he is on the right page",
        "Sharpen three fresh pencils while staying seated beside the noisy open door",
        "Put on headphones or shift to a quieter reading table away from the door",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a task feels glued in place, ask yourself one detective question: 'What exact thing is blocking Step 1 right now?' Point to the barrier on your menu—crowded page, fuzzy directions, missing supplies, or noise—and run just the first tiny action of its matching strategy. Matching the fix to the real snag turns a big freeze into one doable step.",
    transfer: {
      setting: "Art room paper-bridge build",
      prompt:
        "At the art table, Liam sits down to build a folded paper bridge, yet there is no tape or ruler in front of him. Which menu action removes the real starting barrier first?",
      choices: [
        "Collect tape and a ruler from the supply tray before making fold one",
        "Cover the design prompt with a blank strip and estimate lengths by eye",
        "Move to a quieter stool across the room while still missing tape and ruler",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Looking at a four-section book-report form, Ava notices she has not written a word because all four big boxes feel overwhelming together. How does she identify the obstacle and demonstrate a matching first step?",
      choices: [
        "Blame herself for stalling and try writing inside all four boxes at once",
        "Name the crowded layout, fold to show Box 1 only, and write the title",
        "Leave the entire form blank and ask a classmate to pick a shorter book",
      ],
      correct: 1,
      rubric: {
        what: "Identify a concrete starting barrier and execute a matching strategy from a menu",
        notYet:
          "Remains stalled without naming what blocks Step 1 or picks a menu strategy unrelated to the actual barrier.",
        partly:
          "Names a concrete obstacle with a gentle prompt and selects a matching strategy, needing support to begin the first action.",
        yes: "Names the specific starting barrier neutrally, selects a matching strategy from the menu, and demonstrates its concrete first action.",
      },
    },
  },

  "aivo.executive-function.3.rubric-before-submit": {
    materials:
      "three-criterion checklist rubric, sample draft or model, and colored revision sticky flags",
    teach:
      "A rubric is a clear guide showing exactly what expectations matter on an assignment. Before turning in a draft or build, compare your work to each criterion one by one and point to visible evidence on your page. When a criterion reveals a real gap, fix that specific gap—instead of changing colors or neat parts just to guess what an adult might prefer.",
    guided: {
      prompt:
        "A three-criterion habitat poster rubric asks for: (1) Clear title, (2) At least two labeled sketches, (3) Name on the back. Sam's poster has a clear title, one labeled sketch of a fox, and his name on the back. What revision closes the rubric gap?",
      choices: [
        "Trace over the heading in purple marker instead of blue marker for contrast",
        "Add a second labeled habitat sketch to satisfy criterion 2",
        "Write his full name across the front corner in addition to the back side",
      ],
      correct: 1,
      hint: "Compare Sam's visible work against each of the three listed criteria to spot what is short.",
    },
    practice: {
      prompt:
        "A paragraph rubric lists three expectations: (1) Clear topic sentence, (2) Two supporting facts, (3) End punctuation on every sentence. Maya checks her draft and finds a topic sentence and two facts, while sentences three and four have no periods. Which improvement matches the evidence?",
      choices: [
        "Erase the topic sentence and rewrite it in taller block letters across the top",
        "Research and insert a third supporting fact even though two already appear",
        "Add periods at the end of sentences three and four for criterion 3",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rubric-check observation to the best pre-submission decision.",
      pairs: [
        [
          "Rubric asks for 2 examples; draft shows only 1",
          "Add a second supporting example",
        ],
        [
          "Rubric asks for labeled units; graph shows bare numbers",
          "Write the measurement unit beside the axis",
        ],
        [
          "Visible evidence satisfies all three criteria",
          "Work is ready to submit as is",
        ],
        [
          "Border is green instead of red, and color is not on the rubric",
          "Leave as is—style preference is not a gap",
        ],
      ],
    },
    check: {
      prompt:
        "A science-model rubric expects: (1) Sturdy base, (2) Three labeled parts, (3) One sentence explaining how the model works. Noah's windmill stands firmly and carries three labels, yet has no explanation sentence. What single repair brings it up to the rubric?",
      choices: [
        "Write one clear sentence explaining how the windmill turns",
        "Paint the sturdy cardboard base bright yellow to make it stand out more",
        "Attach a fourth part label while leaving the explanation index card blank",
      ],
      correct: 0,
    },
    reteach:
      "Think of a rubric check like inspecting a bicycle before a ride: check tire air, check brakes, check chain—each check relies on what you can actually see! Touch Criterion 1 on the rubric, then touch the matching spot on your draft. If you can point to it, check it off; if a spot is missing or incomplete, place one revision flag there and fix that exact piece.",
    transfer: {
      setting: "Science fair display board",
      prompt:
        "Before setting up his magnet board, Eli inspects a three-part display rubric: Testable Question, Data Table, and Conclusion. His question and data table are mounted cleanly, while the Conclusion strip is still blank on the table. What should he fix before display time?",
      choices: [
        "Replace his straight title letters with colorful wavy letters along the top",
        "Write and attach the blank Conclusion strip for criterion 3",
        "Peel off the mounted Data Table so the left and right panels stay balanced",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A three-criterion weather-log rubric asks for: (1) Date, (2) Temperature with unit, (3) Sky observation. Priya's draft reads: 'Oct 14 | 68 | Partly cloudy.' Which evidence-linked change repairs the actual gap?",
      choices: [
        "Expand 'Partly cloudy' into two paragraphs even though sky notes are clear",
        "Decorate the 'Oct 14' date column with weather stickers along both edges",
        "Add the unit (°F) beside 68 so the temperature meets criterion 2",
      ],
      correct: 2,
      rubric: {
        what: "Compare work against a three-criterion rubric using visible evidence and repair one gap",
        notYet:
          "Submits without inspecting the rubric or alters unrelated decorative details while leaving a stated criterion unmet.",
        partly:
          "Matches work to rubric items with teacher cueing and identifies a gap, needing support to complete the repair.",
        yes: "Links each rubric criterion to visible evidence in the draft and repairs a concrete gap before submitting.",
      },
    },
  },

  "aivo.executive-function.3.self-start-routine": {
    materials:
      "laminated Self-Start Card, task directions sheet, supplies tray, and access-tools checklist",
    stimulus:
      "My Self-Start Card: (1) Read or listen to directions. (2) Gather listed materials. (3) Confirm access tools (audio, AAC, headphones, slant board, or word bank). (4) Begin Step 1—or ask for clarification if directions are incomplete.",
    teach:
      "A personal self-start card lets you launch independent work smoothly without waiting for an adult to cue every single move. Follow the four steps in order: inspect the directions, gather the materials listed, confirm any access supports you want ready, and begin Step 1. If a direction is torn, blurry, or missing key information, asking for clarification is also a smart part of starting yourself.",
    guided: {
      prompt:
        "Hannah just finished Steps 1 and 2 on her Self-Start Card: she listened to the fraction directions and gathered her fraction tiles and pencil. What belongs next before she starts Problem 1?",
      choices: [
        "Place the fraction tiles back on the shelf and wait for a teacher cue",
        "Jump straight to the final bonus question at the bottom of the sheet",
        "Confirm needed access tools like grid paper or audio, then begin Step 1",
      ],
      correct: 2,
      hint: "Check Step 3 and Step 4 on the Self-Start Card right after gathering materials.",
    },
    practice: {
      prompt:
        "Caleb checks Step 1 on his start card and opens his science worksheet, only to discover the top direction box was cut off by the copier. What self-start action handles an incomplete direction best?",
      choices: [
        "Request a complete copy of the directions before guessing",
        "Fill in sample numbers down the chart so the page looks started",
        "Sit silently until the period ends because the top box is cut off",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each independent launch action to its place on the Self-Start Card.",
      pairs: [
        ["Read or play audio of the worksheet instructions", "Step 1: Inspect directions"],
        ["Pick up ruler, notebook, and highlighter", "Step 2: Gather materials"],
        ["Open AAC word bank and adjust headphones", "Step 3: Confirm access tools"],
        ["Complete the first item on the page", "Step 4: Begin Step 1"],
      ],
    },
    check: {
      prompt:
        "How does keeping a Self-Start Card taped to the top corner of a binder support independence at the start of math workshop?",
      choices: [
        "It prints the worked math answers right beside each numbered step on the card",
        "It cues directions, tools, supports, and Step 1 without waiting for an adult",
        "It lets you skip reading directions on every new math worksheet all semester",
      ],
      correct: 1,
    },
    reteach:
      "Starting independently is much easier when your desk holds the sequence for you! Slide a small token or tap each box on your Self-Start Card as you go: Directions checked? Materials here? Access supports ready? Step 1 underway! And remember—if the card or worksheet leaves something unclear, raising your hand or using your AAC 'need info' button is a strong self-advocacy move.",
    transfer: {
      setting: "Library research computer",
      prompt:
        "Arriving at a library computer station to research rainforest frogs, Zoe looks at the posted station start card. Which sequence gets her research started smoothly?",
      choices: [
        "Begin typing general frog facts right away before reading the station prompt",
        "Ask the librarian to look up and type every fact without reading the start card",
        "Read the prompt, set out tools and audio support, and type search term one",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During writing workshop, Maya checks her desk: she already has her notebook and pencil out, yet she has not listened to today's prompt card or opened her spelling word-bank tool. What should she do first?",
      choices: [
        "Read or listen to the prompt and open her word-bank tool first",
        "Draft a story on any favorite topic and inspect the prompt card afterward",
        "Walk to the supply shelf for extra markers before opening the prompt card",
      ],
      correct: 0,
      rubric: {
        what: "Follow a self-start card sequence to prepare and begin Step 1 independently",
        notYet:
          "Waits for step-by-step adult prompting before reading directions or gathering listed tools.",
        partly:
          "Follows two or three start-card steps independently but needs a reminder to confirm access supports or begin Step 1.",
        yes: "Uses the start card independently to check directions, gather materials, set up access tools, and start Step 1—or requests clarification when directions are unclear.",
      },
    },
  },

  "aivo.executive-function.3.self-timed-chunks": {
    materials:
      "silent visual sand or digital timer, sticky return-arrow marker, and a multi-part task sheet",
    teach:
      "Big assignments feel much more manageable when you split them into learner-agreed work chunks paired with brief, planned breaks. You choose a chunk size that fits your energy, run your own visual or vibrating timer, place a return marker on the exact next item before your break, and adjust the next chunk if you need a shorter stretch. Timers here support comfort and pacing—never speed or marathon endurance.",
    guided: {
      prompt:
        "A 12-question review sheet feels tiring as one uninterrupted block. How can Jordan split the sheet into manageable chunks with a return plan?",
      choices: [
        "Do 1–6, mark #7 with an arrow, take a 2-minute break, then do 7–12",
        "Push nonstop through all 12 questions even if focus wears out around question 5",
        "Take a 15-minute break at the start without checking how many problems remain",
      ],
      correct: 0,
      hint: "Pair a reasonable first portion with a brief break and a visible spot-keeper for returning.",
    },
    practice: {
      prompt:
        "Sam planned a 10-minute reading chunk, yet after 6 minutes of dense science vocabulary his eyes feel tired. What is the smartest chunk adjustment?",
      choices: [
        "Keep reading for 4 more minutes so the original 10-minute timer plan never shifts",
        "Mark his line, take a brief break, and set a shorter 6-minute chunk next",
        "Put the timer away permanently because 10 minutes felt longer than expected",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each chunk-and-break tool to how it supports steady pacing.",
      pairs: [
        ["Silent visual timer", "Signals work and break transitions calmly"],
        ["Sticky return arrow", "Marks the exact item waiting after a break"],
        ["Short 2-minute stretch break", "Refreshes energy between work portions"],
        ["Shortening Chunk 2 from 10 to 6 minutes", "Adjusts the plan to fit real energy"],
      ],
    },
    check: {
      prompt:
        "Before stepping away for a planned 3-minute break between writing chunks, what quick action makes returning smooth and effortless?",
      choices: [
        "Close the notebook without bookmarking the page so the desk stays tidy",
        "Leave the break timer off and estimate roughly when 3 minutes have passed",
        "Place a sticky arrow on the next sentence line and set the 3-minute timer",
      ],
      correct: 2,
    },
    reteach:
      "Your timer works FOR you, not against you! Think of work chunks like climbing stairs with landings: you climb a comfortable flight, pause on the landing to catch your breath, and then climb the next flight. Before every break, drop your return arrow onto the very next problem so your brain jumps right back into place when the break chime ends.",
    transfer: {
      setting: "Weekend bookshelf tidy",
      prompt:
        "Organizing three crowded shelves of books, puzzles, and art kits feels too big as one solid chore. How does self-timed chunking help at home?",
      choices: [
        "Tidy shelf one in a short chunk, take a brief break, then start shelf two",
        "Empty all three shelves into one giant floor heap and work straight through",
        "Set a 1-minute countdown and shove items back onto shelves without sorting",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya completed Chunk 1 of her map labels when her silent visual timer flashed green. She marked the next blank city with an arrow, took a 2-minute movement break, and now sees the break timer finish. What completes her routine?",
      choices: [
        "Restart from City 1 at the top of the map to double-check every old label",
        "Spot her return arrow, set a comfortable Chunk 2 timer, and continue calmly",
        "Wait around the classroom until an adult reminds her to return to the map",
      ],
      correct: 1,
      rubric: {
        what: "Divide work into manageable chunks with breaks, return markers, and pacing adjustments",
        notYet:
          "Attempts an entire heavy task without breaks until exhausted or steps away without setting a return cue or marker.",
        partly:
          "Runs a work chunk and brief break with one reminder to place a return marker or adjust chunk length when fatigued.",
        yes: "Sets manageable work-and-break portions independently, uses a timer and return marker cleanly, and adjusts chunk size to match energy.",
      },
    },
  },

  "aivo.executive-function.3.shift-from-menu": {
    materials:
      "posted When-Stuck Strategy Menu, manipulatives tray, scratch paper, and worked-example card",
    stimulus:
      "When-Stuck Strategy Menu: (A) Draw a quick model or diagram, (B) Break the task into smaller parts, (C) Use concrete counters or manipulatives, (D) Check a worked example or ask a targeted question.",
    teach:
      "When an approach stops working, repeating the exact same try over and over usually gives the exact same snag. Flexible problem solvers pause, name what is not working, and choose a materially different option from a strategy menu. Testing the new route lets you see whether the change actually clears the obstacle.",
    guided: {
      prompt:
        "Eli tried adding 38 + 27 in his head three times and kept losing track of the regrouped ten. Which menu switch genuinely changes his approach?",
      choices: [
        "Attempt adding 38 + 27 mentally a fourth time while squeezing his eyes shut",
        "Sketch tens rods and ones dots—or use blocks—so regrouping stays visible",
        "Skip the calculation completely and move straight to coloring the worksheet",
      ],
      correct: 1,
      hint: "Look for a menu option that moves the regrouping out of memory onto paper or blocks.",
    },
    practice: {
      prompt:
        "Reading the same tricky science sentence four times in a row has not clarified what 'permeable' means. Which menu option changes the attempt meaningfully?",
      choices: [
        "Read the exact same sentence a fifth time in a slightly louder whisper",
        "Close the science text and write down the first guess that comes to mind",
        "Break apart nearby sentence clues or inspect the glossary example",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stalled attempt to a strategy switch that actually changes the route.",
      pairs: [
        [
          "Lost count multiplying groups mentally",
          "Switch to counters or an array sketch",
        ],
        [
          "Long word problem feels tangled together",
          "Break the problem into sentence-by-sentence parts",
        ],
        [
          "Unsure how a new fraction format looks",
          "Inspect a worked example on the anchor board",
        ],
        [
          "Two-cup tower base keeps tipping over",
          "Widen the base layout before testing again",
        ],
      ],
    },
    check: {
      prompt:
        "During an engineering build, Maya stacked thin paper cups on a narrow two-cup base and watched the tower collapse twice in a row. Which next move demonstrates shifting strategy?",
      choices: [
        "Widen the base to four evenly spaced cups and test its stability",
        "Stack the exact same narrow two-cup base a third time without any changes",
        "Set the paper cups aside and announce that cup towers cannot stand up",
      ],
      correct: 0,
    },
    reteach:
      "Notice the 'repeat loop' signal: if you tried the exact same move twice and hit the exact same wall, press pause! Name the snag in five words—like 'numbers slipping in my head' or 'base keeps tipping'—and point to a different letter on the Strategy Menu. Trying a truly new angle turns a dead end into a useful experiment.",
    transfer: {
      setting: "Tangram geometry puzzle",
      prompt:
        "Fitting tangram pieces into a bird outline, Owen slides the large triangle into the upper corner four times and still leaves an odd gap. What strategy shift helps unlock the puzzle?",
      choices: [
        "Press the large triangle into that upper corner a fifth time more firmly",
        "Rotate the triangle into another spot or trace the empty gap shape",
        "Overlap two tangram pieces on top of each other to hide the open gap",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a two-step word problem, Noah kept guessing multiplication answers without understanding what the story described. He pauses, recognizes guessing is not working, and turns to the Strategy Menu. Which choice changes his attempt effectively?",
      choices: [
        "Try one more multiplication guess somewhere close to 50 on the answer line",
        "Recopy the problem's numbers onto a fresh sheet using the exact same guessing",
        "Sketch a quick model of the story groups to see which operation fits",
      ],
      correct: 2,
      rubric: {
        what: "Identify what is not working and switch to a materially different strategy from a menu",
        notYet:
          "Repeats the same unsuccessful approach multiple times without noticing or changing the method.",
        partly:
          "Stops repeating an ineffective try when cued and picks another menu option, needing support to explain how it differs.",
        yes: "Names what is not working, selects a materially different strategy from the menu, and tests whether the shift resolves the obstacle.",
      },
    },
  },

  "aivo.executive-function.3.size-the-problem": {
    materials:
      "Problem Consequences Sorting Mat (Independent Fix / Partner Check-In / Immediate Adult Safety Support) and scenario cards",
    stimulus:
      "Consequence & Support Guide: Feelings are always valid. To pick a helpful action, check what is affected: (1) Small snag -> handle calmly on your own, (2) Medium snag -> use a partner tool or check in with an adult, (3) Urgent safety risk -> step back and alert an adult immediately.",
    teach:
      "Whenever something goes sideways, whatever you feel—annoyed, startled, or disappointed—is completely understandable and never graded. Sizing a problem simply means looking at its concrete consequences: Is anyone unsafe? Is something broken or blocking the whole group? Or is it a small supply snag? Checking the real impact helps you choose a practical action or level of support that matches the situation.",
    guided: {
      prompt:
        "During quiet writing time, Devon's pencil lead snaps in half. Feeling briefly annoyed makes sense; looking at the concrete consequences, which practical response fits best?",
      choices: [
        "Call loudly across the room requesting an immediate emergency adult stop",
        "Close the writing notebook and put away all supplies for the whole morning",
        "Swap quietly for a sharp spare pencil or use the sharpener calmly",
      ],
      correct: 2,
      hint: "Ask whether anyone's safety is affected or whether a quick independent supply swap solves the snag.",
    },
    practice: {
      prompt:
        "A glass specimen jar slips off the science counter and shatters near two students' shoes. Why does this problem belong in the immediate adult-support level?",
      choices: [
        "Sharp broken glass creates a safety hazard, so alert the teacher immediately",
        "Glass jars cost money, so students should gather the shards by hand first",
        "Any spill during science lab requires leaving the entire school building",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each classroom situation to the practical support level that fits its concrete consequences.",
      pairs: [
        [
          "A green marker runs dry while coloring a map",
          "Handle independently with a spare marker",
        ],
        [
          "Two partners disagree over who reads paragraph one",
          "Use a turn-taking coin or quick teacher check-in",
        ],
        [
          "Water spills right beside a plugged-in power strip",
          "Step back and alert an adult immediately",
        ],
        [
          "A classmate twists an ankle on the playground steps",
          "Alert an adult immediately for safety support",
        ],
      ],
    },
    check: {
      prompt:
        "During art studio, a drop of blue paint lands on the margin of Mia's practice sketch (not her final display painting). Even if she feels frustrated, which practical move matches the real consequence?",
      choices: [
        "Tear out every page of the sketchbook because one practice edge got smudged",
        "Blot the spot with a towel or make it part of the background and continue",
        "Pause the entire art studio lesson so everyone can inspect the paint drip",
      ],
      correct: 1,
    },
    reteach:
      "Remember two truths together: first, your feelings are always allowed; second, checking concrete consequences guides your next step. Ask three quick reality questions: 'Is anyone hurt or unsafe?' 'Can I fix this with a tool right here?' 'Do I need a partner or adult check-in?' Matching your action to the real consequence keeps small bumps small and gets help right away for genuine emergencies.",
    transfer: {
      setting: "Cafeteria lunch table",
      prompt:
        "In the cafeteria, an unopened milk carton rolls onto the floor next to Eli's shoe at the same moment another student across the aisle starts coughing hard and clutching their throat. Which situation carries urgent consequences requiring immediate adult action?",
      choices: [
        "Both carry equal urgency: wipe down the cafeteria floor before looking across the room",
        "The dropped milk carton is urgent because unopened cartons should stay off lunch floors",
        "Alerting a lunch monitor right away for the coughing student, then grabbing the carton",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Right as dismissal line forms, Elena's backpack zipper catches on the lining fabric. Feeling stressed about the line is completely understandable; which practical response matches the problem's real impact?",
      choices: [
        "Step slightly aside for the line and ask a teacher or peer for zipper help",
        "Drop the jammed backpack across the middle of the exit doorway and stop moving",
        "Pull the hallway emergency alarm because the backpack zipper will not open",
      ],
      correct: 0,
      rubric: {
        what: "Sort problems by concrete consequences and match a proportionate practical action or support request",
        notYet:
          "Chooses an emergency response for a minor supply snag or handles an urgent safety risk without alerting an adult.",
        partly:
          "Identifies whether a situation is minor or urgent with a visual guide, needing support to explain the concrete consequence behind the match.",
        yes: "Evaluates concrete urgency and consequences clearly, selects a matching practical response or support request, and validates feelings without grading them.",
      },
    },
  },

  "aivo.executive-function.3.write-it-down": {
    materials:
      "sticky notepad, symbol checklist strip, voice-note recorder or AAC sequence pad, and sample multi-step prompts",
    teach:
      "Holding three or four new directions purely inside working memory while walking across a busy room is tough for almost everyone. Turning spoken or signed directions into a brief external record right away—using short words, sketched symbols, a voice note, or an AAC strip—frees your brain to focus on doing each step cleanly. Checking your quick record before starting confirms no required action slipped off the list.",
    guided: {
      prompt:
        "The teacher says: 'Place your reading log in the blue tray, borrow one globe from Shelf B, and open your atlas to page 14.' Which compact external record keeps every required step intact?",
      choices: [
        "1. Log -> blue tray  2. Globe (Shelf B)  3. Atlas p. 14",
        "1. Put folder in blue tray  2. Walk over to Shelf B",
        "1. Read page 14 in your atlas while sitting near a globe",
      ],
      correct: 0,
      hint: "Check that all three actions—tray, globe from Shelf B, and atlas page 14—appear in your note.",
    },
    practice: {
      prompt:
        "After hearing four lab cleanup directions—rinse the beaker, wipe the table, return goggles to bin 2, and initial the checkout sheet—Devon jots down 'Rinse beaker, wipe table' and starts walking. What check fixes his record?",
      choices: [
        "Keep his two-line note untouched since two reminders usually trigger the rest",
        "Compare against the directions and add goggles to bin 2 plus checkout initials",
        "Erase his sticky note completely and repeat all four cleanup jobs silently instead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each external capture tool to how a learner can use it to hold multi-step directions.",
      pairs: [
        [
          "Numbered sticky-note list",
          "Short written phrases crossed off one by one",
        ],
        [
          "Three quick sketched icons",
          "Visual symbols for each required action",
        ],
        [
          "Short tablet voice memo",
          "Playable audio record you can replay at your desk",
        ],
        [
          "AAC symbol sequence strip",
          "Tappable step icons displayed in exact order",
        ],
      ],
    },
    check: {
      prompt:
        "Why is capturing a three-step art direction onto a sticky pad or voice note immediately more dependable than repeating it silently in your head while crossing the classroom?",
      choices: [
        "Because silent rehearsal is never allowed while moving across the art studio",
        "Because writing directions down automatically removes the final cleanup step",
        "Because room distractions can bump a step from memory while a note keeps all three",
      ],
      correct: 2,
    },
    reteach:
      "Your brain is great at thinking and creating—let paper, symbols, audio, or AAC handle the storage! The moment you hear more than two steps, catch them outside your head in tiny chunks: one verb plus one key detail per line (like '1. Log -> tray'). Glance back once to verify the step count matches before taking your first move.",
    transfer: {
      setting: "Library helper errand",
      prompt:
        "The librarian asks Caleb to drop a yellow slip at the front office, pick up two rolls of book tape, and bring back the new science magazines. Which move ensures all three parts happen reliably?",
      choices: [
        "Jot '1. Yellow slip -> office  2. 2 tapes  3. Science mags' before leaving",
        "Head straight toward the office right away and try recalling items two and three later",
        "Write only 'Front office helper trip' on a scrap card and fold it inside his pocket",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Station directions state: '(1) Measure bean-stem height in centimeters, (2) Count new leaves, (3) Sketch one leaf, (4) Add two spoonfuls of water.' Which brief external record preserves all four required actions without dropping any?",
      choices: [
        "1. Measure bean stem height  2. Sketch the plant  3. Add water to cup",
        "1. Stem (cm)  2. Count leaves  3. Sketch 1 leaf  4. 2 spoons water",
        "1. Count centimeters on ruler  2. Water two new leaves on the plant",
      ],
      correct: 1,
      rubric: {
        what: "Capture multi-step directions in an external record and verify every required step is kept",
        notYet:
          "Relies solely on memory for multi-step directions and omits steps once work begins.",
        partly:
          "Creates a brief note, symbol strip, or recording when reminded, though drops one required detail until checking back.",
        yes: "Proactively converts multi-step directions into an accessible written, symbol, voice, or AAC record, confirms zero omitted steps, and uses it to finish accurately.",
      },
    },
  },

  // ===========================================================================
  // GRADE 4 (13 skills)
  // Key balance: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.4.adjust-group-change": {
    materials:
      "group role-replan table, dry-erase job cards, and sample project shift scenarios",
    teach:
      "Group projects rarely stay identical from Day 1 to presentation day—a partner may be absent, or a topic may shift to avoid duplicates. You never have to pretend you love an unexpected change! Practical flexibility means noticing how the shift affects the current plan, agreeing with your group on a revised role or step, and moving forward with one concrete next action.",
    guided: {
      prompt:
        "Your partner who planned to sketch the desert food-web arrows is absent today, and the poster is due this afternoon. Feeling frustrated is understandable; what practical replanning move keeps the team moving?",
      choices: [
        "Identify open jobs, take on or split the food-web arrows, and sketch chain one",
        "Leave the center of the poster completely blank until your absent partner comes back next week",
        "Erase every research card your absent partner completed and choose a brand-new desert habitat",
      ],
      correct: 0,
      hint: "Focus on identifying the uncovered piece of the plan and taking a concrete revised role.",
    },
    practice: {
      prompt:
        "Mid-week, the teacher asks your group to switch its biography poster from Space Explorers to Ocean Explorers so two teams do not present the same person. What is the strongest first replanning step?",
      choices: [
        "Throw out your layout plan and spend thirty minutes debating the classroom switch",
        "Keep reusable layout parts, pick an ocean explorer, and split fresh fact gathering",
        "Present the original Space Explorers poster anyway without informing your teacher",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each unexpected group change to the revised contribution that keeps the project moving.",
      pairs: [
        [
          "Skit narrator stays home sick on rehearsal day",
          "Split narrator lines between the two present teammates",
        ],
        [
          "Group topic narrows from all mammals to Arctic foxes",
          "Keep shared layout tools and update fact cards to Arctic foxes",
        ],
        [
          "Materials manager leaves early for an appointment",
          "Reassign the supply checklist so testing still runs cleanly",
        ],
        [
          "You feel annoyed about redoing a job you already planned",
          "Acknowledge the frustration neutrally and agree on the next step",
        ],
      ],
    },
    check: {
      prompt:
        "In a three-person history skit, the narrator is absent. One teammate looks annoyed about shifting lines. Which response demonstrates strong group replanning without demanding forced cheerfulness?",
      choices: [
        "Insist that the teammate smile cheerfully before the group starts any rehearsal",
        "Cancel the entire skit right away and ask the teacher to sit out presentation day",
        "Acknowledge the frustration, split the narrator cues between you, and run scene one",
      ],
      correct: 2,
    },
    reteach:
      "When a group plan shifts unexpectedly, try a three-line Role Reset board: Line 1—What changed? Line 2—What parts of our work STILL count? Line 3—What is my updated next step? You are allowed to feel grumpy about a detour while still choosing a steady, useful contribution through speech, text, sign, or AAC.",
    transfer: {
      setting: "Community garden crew",
      prompt:
        "On a Saturday community garden team, your watering partner had to leave early before soaking the herb beds. How do you adjust your role practically?",
      choices: [
        "Check dry herb beds, take over watering them, and note it on the clipboard",
        "Leave all herb beds unwatered because soaking herbs was originally your partner's slot",
        "Pour extra buckets onto the already-wet tomato beds instead of checking the dry herbs",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Right before testing wooden ramps in science lab, the teammate assigned to track ramp heights and marbles goes to the nurse. Which sequence demonstrates effective group replanning?",
      choices: [
        "Wait with folded hands at the lab counter until your teammate comes back from the nurse",
        "Name the open supply role, agree who covers it today, and set height one",
        "Skip measuring ramp heights altogether and roll marbles down without logging any numbers",
      ],
      correct: 1,
      rubric: {
        what: "Identify how a group change affects the plan and carry out a revised contribution",
        notYet:
          "Stops contributing when a partner is absent or topic shifts, or refuses to adjust any part of the original plan.",
        partly:
          "Accepts a revised role when an adult proposes the reassignment, needing guidance to name how the change affects the group plan.",
        yes: "Names the impact of the group shift neutrally, negotiates a practical revised contribution, and carries out its next step without forced cheerfulness.",
      },
    },
  },

  "aivo.executive-function.4.alarm-starts-homework": {
    materials:
      "accessible alarm or vibrating reminder tool, afternoon planner strip, and adjustment log line",
    teach:
      "Setting your own reminder for homework or practice puts you in charge of starting—no nagging required! Pick a realistic start time that leaves room for snack and decompression first, choose an accessible cue (chime, vibration, or screen alert), and connect the cue to one immediate launch action like opening your folder. If a real-life snag delays you, note the reason and shift the cue deliberately instead of treating the session as ruined.",
    guided: {
      prompt:
        "School lets out at 3:15 PM, snack and a quick break wrap up around 4:00 PM, and family dinner starts at 5:30 PM. Which self-set reminder time is most realistic for a 25-minute homework session?",
      choices: [
        "3:20 PM while still stepping inside the front door hungry from the bus",
        "4:05 PM after snack with comfortable space before dinner",
        "5:25 PM just as dinner bowls and utensils are being placed on the table",
      ],
      correct: 1,
      hint: "Choose a start time after decompression finishes and with comfortable room before 5:30 PM dinner.",
    },
    practice: {
      prompt:
        "Maya's 4:30 PM reading alarm vibrates right as her little brother asks for help locating a missing library book for ten minutes. What is a reasoned, flexible adjustment?",
      choices: [
        "Cancel reading completely for the whole evening since 4:30 PM has already passed",
        "Ignore her brother's request and feel tense through every page of her chapter",
        "Move the cue to 4:40 PM, note the 10-minute delay, and open her bookmarked page",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each self-reminder design choice to how it supports reliable starting.",
      pairs: [
        [
          "Scheduling the cue after snack and rest",
          "Avoids trying to launch work while drained",
        ],
        [
          "Using vibration or visual flash alongside sound",
          "Keeps the cue noticeable in noisy or quiet spaces",
        ],
        [
          "Labeling the alarm 'Open math folder to p. 18'",
          "Links the cue straight to Step 1",
        ],
        [
          "Logging a bus delay and shifting the cue 15 minutes",
          "Adapts realistically when a barrier arises",
        ],
      ],
    },
    check: {
      prompt:
        "At 4:15 PM, Leo's desk timer flashes blue for his planned spelling practice. Which immediate follow-through turns the reminder into real progress?",
      choices: [
        "Pull out his spelling sheet, grab a pencil, and start word one",
        "Tap off the flashing desk timer and leave his backpack zipped in the hallway",
        "Push the reminder back three hours without checking the rest of his evening",
      ],
      correct: 0,
    },
    reteach:
      "An alarm works best when it acts like a helpful teammate, not a strict stopwatch! Give your reminder a clear two-part setup: (1) a realistic time after arrival and snack, and (2) an action label telling your eyes the exact first move ('Open binder -> Science sheet'). If something real interrupts, write a quick note—like 'late bus -> moved to 4:20'—and reset once.",
    transfer: {
      setting: "Evening recorder practice",
      prompt:
        "On Tuesdays, soccer practice finishes at 4:45 PM and the walk home takes 15 minutes, putting Priya home at 5:00 PM. Which reminder time realistically launches a 15-minute recorder practice?",
      choices: [
        "4:45 PM while still gathering cleats and shin guards on the field",
        "5:15 PM after putting away gear and drinking water at home",
        "5:00 PM sharp before even unlocking the front porch door",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Elena set her study cue for 3:45 PM, yet heavy rain delayed her bus so she reached home at 4:00 PM. Which action demonstrates strong self-cued work initiation?",
      choices: [
        "Skip homework for the entire night since the original 3:45 PM alarm rang on the bus",
        "Sit down in a soaked raincoat immediately without getting water or checking her planner",
        "Reset the cue for 4:15 PM after changing, log 'bus delay,' and open math at 4:15",
      ],
      correct: 2,
      rubric: {
        what: "Set a feasible self-reminder, launch the first step, and document a reasoned adjustment when barriers arise",
        notYet:
          "Sets an unrealistic cue time or abandons the planned session altogether after a minor schedule snag.",
        partly:
          "Sets an accessible cue and locates materials with one reminder, needing support to adjust thoughtfully after an unexpected delay.",
        yes: "Selects a feasible start time, sets an accessible reminder linked to Step 1, begins calmly, and documents a reasoned shift if a barrier occurs.",
      },
    },
  },

  "aivo.executive-function.4.brainstorm-alternatives": {
    materials:
      "three-column Idea Board, safety check icon, and task-criterion comparison strip",
    teach:
      "When you face a classroom or engineering snag, the very first idea that pops up is rarely the only good route. Taking unhurried, untimed space to generate at least three genuinely different alternatives—and keeping unusual-but-safe ideas on the list instead of crossing them out too early—gives you real options. Once your list is built, compare every safe idea against the task's actual criteria before choosing one to test.",
    guided: {
      prompt:
        "Problem: Classroom headphone cords keep tangling inside the storage bin. Your team lists: (1) individual zip bags, (2) hooks mounted on a pegboard, and (3) wrapping each cord around a clean cardboard paper-towel tube. Why keep idea 3 on the brainstorm list?",
      choices: [
        "Because cardboard tubes are guaranteed to win before any classroom comparison happens",
        "Just to add a playful joke to the chart even though the team will never evaluate it",
        "Because it is safe, distinct, and worth comparing against the tangle-free goal",
      ],
      correct: 2,
      hint: "Unusual ideas that stay safe deserve a fair spot on the list until you evaluate every option against the criteria.",
    },
    practice: {
      prompt:
        "A class needs a way to keep twenty loose research index cards organized for a state project. Which brainstorm set offers three genuinely distinct approaches rather than slight tweaks of one idea?",
      choices: [
        "Corner hole with metal ring; labeled clasp envelope; taped accordion strip",
        "Store inside a red clasp envelope; store inside a blue envelope; store in a green envelope",
        "Stack on the left desk corner; stack on the right desk corner; stack right in the center",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each brainstorming move to its role in generating and comparing options.",
      pairs: [
        [
          "Writing down a creative, safe idea without judging it early",
          "Keep unusual options open during generation",
        ],
        [
          "Removing an option that blocks a fire exit",
          "Filter out unsafe suggestions",
        ],
        [
          "Listing three routes that work in totally different ways",
          "Build genuine alternatives",
        ],
        [
          "Checking which safe option uses classroom supplies on hand",
          "Compare ideas against a concrete task criterion",
        ],
      ],
    },
    check: {
      prompt:
        "A team brainstorms quiet help signals that must meet one criterion: 'uses materials already at the desk.' Their safe list has: (A) flip a folded colored tent card, (B) install a battery doorbell, (C) turn a pencil cup upside down. Which comparison applies the criterion cleanly?",
      choices: [
        "Select the battery doorbell right away because electronics sound more impressive",
        "Compare desk-ready options A and C and test which stays clear without spills",
        "Cross out the entire brainstorm sheet because option B requires extra batteries",
      ],
      correct: 1,
    },
    reteach:
      "Great brainstorming has two separate gears—and zero countdown clocks! Gear 1 is 'Collect': aim for at least three truly different ways to solve the problem, welcoming quirky safe ideas right alongside familiar ones. Gear 2 is 'Compare': line those options up next to the task rules (like budget, noise level, or available supplies) and pick the strongest match for a trial.",
    transfer: {
      setting: "Rainy-day indoor recess station",
      prompt:
        "Designing an indoor recess movement station right next to a quiet reading corner. Your untimed list holds: (1) hallway hopscotch with painter's tape, (2) seated or standing stretch-pose cards, (3) bouncy-ball relay. Applying the criterion 'stays quiet beside readers,' which option fits best?",
      choices: [
        "Bouncy-ball relay because bouncing balls across the floor keeps energy very high",
        "Erase stretch cards from the list because they look less familiar than ball games",
        "Stretch-pose cards because they offer safe movement while keeping noise low",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For an index-card bridge challenge that must hold ten metal washers using only index cards and masking tape, Owen writes one idea ('lay two flat cards side by side') and starts taping immediately. What strengthens his planning first?",
      choices: [
        "Add two distinct designs—accordion folds or rolled tubes—and compare strength",
        "Add 'lay three flat cards side by side' twice so three rows look filled on his sheet",
        "Switch to metal rulers and wooden blocks even though only cards and tape are allowed",
      ],
      correct: 0,
      rubric: {
        what: "Generate multiple distinct safe alternatives and compare them against a task criterion",
        notYet:
          "Stops after a single idea or lists minor color/size repeats without comparing options to task criteria.",
        partly:
          "Produces three ideas when prompted to add an unusual safe option, needing support to compare choices against a stated criterion.",
        yes: "Generates at least three distinct safe solutions without time pressure, preserves unusual viable ideas, and evaluates them against a clear criterion.",
      },
    },
  },

  "aivo.executive-function.4.budget-the-afternoon": {
    materials:
      "afternoon time-block strip (in 15-minute slots), duration estimate cards, and transition/break tokens",
    teach:
      "Budgeting an afternoon works just like packing a suitcase: before zipping it shut, add up how much space every task, transition, and recovery break actually needs and compare that sum to your available window. When the total runs larger than your window, speeding up is not a dependable fix—instead, reschedule a non-urgent task, trim an optional block, or ask an adult for help prioritizing.",
    guided: {
      prompt:
        "Maya has 60 minutes free from 4:00 PM to 5:00 PM. She writes down: math sheet (25 min), spelling cards (20 min), piano practice (30 min), and transitions/water break (10 min)—totaling 85 minutes. What does checking her budget tell her to do?",
      choices: [
        "Reschedule one non-urgent block since 85 minutes runs 25 minutes over",
        "Keep all four blocks inside the hour and skip pauses to squeeze them together",
        "Erase the 10-minute transition and water break because 75 minutes feels close to 60",
      ],
      correct: 0,
      hint: "Compare the 85-minute sum against the 60-minute block—only removing or rescheduling at least 25 minutes makes it genuinely fit.",
    },
    practice: {
      prompt:
        "Between 3:45 PM and 5:15 PM (a 90-minute block), Devon plans: snack and rest (15 min), reading log (20 min), writing draft (30 min), and transitions (10 min). What does adding those estimates reveal?",
      choices: [
        "The planned blocks run 15 minutes past 5:15 PM and require dropping reading",
        "All blocks total 75 minutes, leaving 15 minutes of cushion inside the 90 minutes",
        "The planned blocks consume all 90 minutes with zero buffer space remaining",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each afternoon budget check to the realistic planning decision.",
      pairs: [
        [
          "Tasks plus breaks total 110 min for a 75-min afternoon slot",
          "Reschedule a later-due assignment to tomorrow",
        ],
        [
          "Four tasks sit back-to-back with zero snack or pack-up time",
          "Insert brief transition and recovery buffers",
        ],
        [
          "Tasks plus buffers add up to 50 min inside a 60-min window",
          "Keep the plan with its built-in breathing room",
        ],
        [
          "Two heavy assignments both feel due tomorrow morning",
          "Ask a caregiver or teacher to help prioritize",
        ],
      ],
    },
    check: {
      prompt:
        "Before soccer at 4:30 PM, Marcus has 60 minutes (3:30–4:30 PM). His first list adds up to 85 minutes: snack (15 min), social studies map due Thursday (35 min), math due tomorrow (25 min), and packing soccer gear (10 min). Which revision makes the pre-soccer hour realistic?",
      choices: [
        "Drop soccer gear packing and snack so both assignments fit into the 60-minute slot",
        "Keep all 85 minutes and assume speeding through math will trim 25 full minutes",
        "Move Thursday's map to after dinner, leaving 50 minutes for snack, math, and gear",
      ],
      correct: 2,
    },
    reteach:
      "Never forget the 'hidden minutes' in an afternoon! Grabbing a snack, switching binders, getting water, and putting gear away all take real minutes. Add every task PLUS breaks and transitions first. If the total is bigger than the clock window, slide one later-due item onto tomorrow's row instead of squeezing yourself into an impossible crunch.",
    transfer: {
      setting: "Saturday morning plan",
      prompt:
        "Starting at 10:00 AM before a 12:00 PM family lunch (120 minutes available), Zoe budgets: desk tidy (25 min), reading (30 min), comic drawing (45 min), stretch break (15 min), and library bag pack (15 min)—totaling 130 minutes. Which change brings her morning cleanly inside 120 minutes?",
      choices: [
        "Trim comic drawing to 30 minutes so her morning totals 115 minutes",
        "Skip packing the library bag even though the library closes right after lunch",
        "Leave all 130 minutes untouched and walk into family lunch 10 minutes late",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "From 4:00 PM to 5:30 PM (90 minutes), Tariq budgets: break (10 min), science sheet (25 min), book-report outline (35 min), flashcard review for Friday's quiz (30 min), and transitions (10 min)—totaling 110 minutes. Which adjustment fits his 90-minute block while protecting his break?",
      choices: [
        "Delete the 10-minute break and 10-minute transitions so the three tasks total 90 minutes",
        "Move Friday's 30-minute flashcards to tomorrow, bringing today to 80 minutes",
        "Move tomorrow morning's required science sheet to Friday so flashcards stay today",
      ],
      correct: 1,
      rubric: {
        what: "Budget afternoon durations including transitions and breaks, spot an overfull plan, and revise realistically",
        notYet:
          "Underestimates total time by omitting breaks/transitions or insists an overfull plan will fit simply by working harder.",
        partly:
          "Sums task estimates accurately to spot an overflow but needs a cue to reschedule a lower-urgency item instead of cutting recovery breaks.",
        yes: "Includes tasks, transitions, and breaks in a duration budget, spots when the total exceeds available time, and revises by rescheduling or seeking priority support.",
      },
    },
  },

  "aivo.executive-function.4.catch-own-drift": {
    materials:
      "gentle vibrating or visual check-in cue, sticky place-marker arrow, and break/support request card",
    teach:
      "Everyone's attention drifts sometimes—especially during long reading or multi-step writing. Noticing drift is a strength, never something to feel ashamed of or count as 'bad marks.' Pairing a quiet, learner-chosen check-in cue with a place marker lets you spot when your mind wandered, check what you need right now, and either resume calmly from your marker or request a brief break or clarifying help.",
    guided: {
      prompt:
        "While reading a history article, Priya realizes her eyes reached the bottom of the page while her thoughts floated to her dog's tricks. Her quiet check-in cue lights up. What is her most supportive next action?",
      choices: [
        "Flip straight to the next page so nobody around her notices she lost track",
        "Resume at her sticky arrow—or request a brief water break if fatigued",
        "Draw penalty tally marks along the margin for letting her thoughts wander",
      ],
      correct: 1,
      hint: "Use the noticing moment to reconnect gently at your last clear spot or choose a brief reset.",
    },
    practice: {
      prompt:
        "Why can drawing a small check-in star halfway down a worksheet or using a silent desk pulse work so well during independent study?",
      choices: [
        "It scores how many straight minutes you stared steadily at your worksheet",
        "It prevents you from taking any breaks until the final question is finished",
        "It cues a calm check on your place, break needs, or clarifying questions",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each noticed attention drift to the constructive reconnect strategy that fits it.",
      pairs: [
        [
          "Realized you daydreamed through two paragraphs",
          "Return to the sticky arrow at the last understood line",
        ],
        [
          "Body feels restless and eyes feel strained",
          "Request a brief movement or water break",
        ],
        [
          "Started doodling because problem 5 stopped making sense",
          "Flag problem 5 and open an example or ask for help",
        ],
        [
          "Check-in star caught drift gently without stress",
          "Record that cue as a helpful personal tool",
        ],
      ],
    },
    check: {
      prompt:
        "During math workshop, Owen catches himself tapping his pencil rhythmically twice right when he hits Problem 5, which uses a new fraction bar model. What note helps him most instead of a compliance tally?",
      choices: [
        "Note 'Drifted at #5 — needed model example' and open his reference card",
        "Record two minus marks beside Problem 5 and keep staring silently at the page",
        "Slide his math worksheet underneath his notebook until workshop time ends",
      ],
      correct: 0,
    },
    reteach:
      "Think of a noticing cue like a gentle compass check on a trail hike: glancing down to see if you stepped slightly off the path is simply good navigation! When you notice drift, run a quick three-option check: (1) Back up to my marker, (2) Take a brief sensory or stretch break, or (3) Ask for clarity if confusion caused the drift. No stopwatch, no scolding!",
    transfer: {
      setting: "Quiet tablet research",
      prompt:
        "Typing a report on coral reefs on a classroom tablet, Sam catches himself browsing fifteen font colors instead of drafting Fact 3. What reconnects him with his goal calmly?",
      choices: [
        "Keep testing decorative borders for ten more minutes since the page looks bright",
        "Check his outline card for Fact 3 and resume typing—or take a short break",
        "Close the tablet lid and erase his first two drafted facts out of frustration",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During an independent reading block, Mia reaches the check-in dot she drew at the middle of page 12. She notices she missed the last two paragraphs and her shoulders feel tense and wiggly. Which response demonstrates self-monitoring well?",
      choices: [
        "Force herself straight onto page 13 while skipping over the two missed paragraphs",
        "Write 'lost focus' three times across her bookmark and stay locked in her seat",
        "Mark the last clear paragraph, ask for a brief stretch break, then resume there",
      ],
      correct: 2,
      rubric: {
        what: "Notice attention drift using a chosen cue and reconnect from a marker or request a break/support",
        notYet:
          "Continues reading or working past confusion without noticing lost place or avoids requesting support when fatigued.",
        partly:
          "Recognizes drift at a check-in cue when prompted and locates a marker, needing support to decide between resuming, taking a break, or asking for help.",
        yes: "Uses a self-chosen check-in cue to recognize drift neutrally, resumes from a marker or requests an appropriate break/support, and records helpful strategies.",
      },
    },
  },

  "aivo.executive-function.4.chart-own-progress": {
    materials:
      "personal progress bar or line chart, colored plotting dots, and trend-question prompt card",
    teach:
      "Tracking your own progress on a chart turns day-to-day effort into visible evidence. Across several sessions, plotted points show real patterns—an increase, a steady plateau, or natural up-and-down variation. Reading a chart is never about judging yourself by big numbers alone; instead, it helps you ask smart curiosity questions like 'What helped Tuesday go so smoothly?' or 'Which tricky piece caused this plateau?'",
    guided: {
      prompt:
        "Elena charted pages read comfortably across four independent reading sessions: Mon 8, Tue 11, Wed 14, Thu 17. What trend does her plotted evidence show?",
      choices: [
        "A flat plateau showing identical page totals across all four reading sessions",
        "Random up-and-down variation with no clear direction between Monday and Thursday",
        "A steady increase of 3 more pages each session",
      ],
      correct: 2,
      hint: "Look at how each day's number compares with the day right before it: 8 to 11, 11 to 14, 14 to 17.",
    },
    practice: {
      prompt:
        "Noah plotted accurately solved multiplication checks across five short practice sessions: 10, 10, 11, 10, 10. What pattern appears on his chart, and what next question makes the best sense?",
      choices: [
        "Plateau near 10; ask which specific fact family keeps repeating in misses",
        "Steep downward slide; ask whether he should stop plotting sessions completely",
        "Steady upward climb; ask how to double the worksheet problem count tomorrow",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each plotted progress record to the accurate trend description or reflection step.",
      pairs: [
        ["Sessions: 4, 7, 10, 13 review cards", "Steady increase"],
        ["Sessions: 12, 12, 12, 12 journal lines", "Plateau"],
        ["Sessions: 15, 6, 14, 5 reading pages", "Up-and-down variation"],
        [
          "Asking what seating or support helped on higher-clarity days",
          "Curiosity-based next question",
        ],
      ],
    },
    check: {
      prompt:
        "Caleb's writing chart shows sentences drafted across four days: Mon 9, Tue 4, Wed 10, Thu 5. Rather than labeling Tuesday and Thursday as 'poor days,' what evidence-based question does this variation suggest?",
      choices: [
        "Why do even-numbered weekdays always make my writing notebooks look messy?",
        "What supports or topic clarity on Mon and Wed made drafting flow more easily?",
        "How can I remove Tuesday's and Thursday's dots so the graph looks straight?",
      ],
      correct: 1,
    },
    reteach:
      "A progress chart is a science notebook for your own learning habits! Plot each session honestly, then trace the shape with your finger: Is it climbing (increase), staying level (plateau), or zigzagging (variation)? Every shape holds useful clues—even a plateau can show solid steady habits, and a zigzag invites you to look at what supports made easier sessions work.",
    transfer: {
      setting: "Classroom seedling care log",
      prompt:
        "A class garden team plotted how many daily plant-care checks they remembered each week: Week 1 had 3, Week 2 had 4, Week 3 had 5, and Week 4 had 5. Which reading accurately describes their four-week chart?",
      choices: [
        "Up-and-down weekly variation showing that no steady care routine took hold",
        "A steady decline across all four weeks from Monday through Friday checks",
        "An increase from 3 to 5 checks followed by a steady plateau at 5",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Ava plots how many vocabulary cards she wrote original example sentences for across four sessions: Mon 3, Tue 5, Wed 5, Thu 5. Which statement combines accurate chart reading with a thoughtful next question?",
      choices: [
        "Rose from 3 to a steady plateau at 5; ask whether 5 feels sustainable or worth pairing with sketches",
        "Staying at 5 for three days shows zero growth; ask whether erasing Monday's dot improves the line",
        "Data shows sharp up-and-down variation; ask why Monday ended up with the highest bar on the chart",
      ],
      correct: 0,
      rubric: {
        what: "Plot progress across sessions, describe increase/plateau/variation from evidence, and pose a next question",
        notYet:
          "Plots numbers without describing the visual trend or judges lower counts harshly instead of examining conditions.",
        partly:
          "Identifies an increase, plateau, or variation accurately from the chart, needing a prompt to form a constructive next question.",
        yes: "Plots observable session data cleanly, names increases, plateaus, or variations using plotted evidence, and poses a supportive next question.",
      },
    },
  },

  "aivo.executive-function.4.leave-preferred-activity": {
    materials:
      "stopping-marker card, gentle pre-transition visual cue, and sticky place-holder note",
    teach:
      "Stopping something absorbing—like coding, drawing, or building—to start a scheduled task can feel jarring when it happens out of the blue. Setting yourself up BEFORE you begin makes the switch far smoother: agree on a natural stopping marker (such as finishing one row or level) and set an accessible heads-up cue. At the cue, save your exact spot with a bookmark or short note, move to your planned next step, or ask clearly for a small adjustment if you are mid-save.",
    guided: {
      prompt:
        "Before opening his favorite building-brick bin during choice time, what two things should Caleb set up so moving to science lab afterward feels manageable?",
      choices: [
        "Agree on a clear stopping marker and set a gentle 3-minute visual cue",
        "Plan to drop the bricks right mid-snap with zero warning cue beforehand",
        "Turn the classroom wall clock away so choice time feels uninterrupted longer",
      ],
      correct: 0,
      hint: "Think about what makes pausing a fun project feel safe BEFORE you even begin.",
    },
    practice: {
      prompt:
        "The transition chime rings while Hana is halfway through sketching a dragon wing before math group. Which action preserves her progress so stepping away feels easier?",
      choices: [
        "Crumple the unfinished sketch immediately since she cannot complete it before math",
        "Stick a 'Finish left wing next' note on her sketchbook, file it safely, and move",
        "Keep shading the entire dragon while math group opens without notifying the teacher",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each transition support to the moment in the routine where it helps most.",
      pairs: [
        [
          "Choosing 'pause right after Level 2'",
          "Before starting the engaging activity",
        ],
        [
          "Gentle 3-minute glowing light cue",
          "Heads-up warning right before stopping",
        ],
        [
          "Saving the file and jotting a spot-keeper note",
          "Preserving your place at the cue",
        ],
        [
          "Asking calmly for one extra moment to rinse wet paint",
          "Requesting a reasoned transition adjustment",
        ],
      ],
    },
    check: {
      prompt:
        "Why does agreeing on a stopping marker BEFORE launching a favorite coding puzzle work better than waiting for a sudden stop command?",
      choices: [
        "Because coding websites automatically lock all projects after ten minutes pass",
        "Because stopping markers guarantee you will beat every puzzle on the first try",
        "Because knowing where to pause and save lowers shock and protects your progress",
      ],
      correct: 2,
    },
    reteach:
      "Your brain loves closure! Leaving a favorite project feels tough when you worry you will forget your great idea. Before starting, name a natural 'parking spot'—like the end of a level, chapter, or sketch outline—and set a gentle warning cue. At the cue, park your idea with a 4-word sticky note so it waits safely for you next time.",
    transfer: {
      setting: "Evening craft table",
      prompt:
        "At home, Amir is painting a cardboard airplane when his planned visual alert glows for reading time, and his brush still holds wet blue paint. What transition move protects both his art and his schedule?",
      choices: [
        "Rinse the brush, park the plane with a next-step note, and move—or ask for rinse time",
        "Lay the wet paintbrush right onto his reading chapter book to switch immediately",
        "Keep painting the rest of the plane wings and turn off the visual alert completely",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before free-choice chess, Sofia agrees to pause after the current turn when the green desk light blinks, sketch the piece positions on a save card, and join writing circle. The light blinks right as she lifts a knight. What follows her transition plan?",
      choices: [
        "Reset all pieces for a brand-new chess match since round one is not finished",
        "Place that knight, sketch positions on her save card, and join writing circle",
        "Sweep every chess piece straight back into the storage box without saving positions",
      ],
      correct: 1,
      rubric: {
        what: "Use a pre-agreed stopping marker and transition cue to preserve progress and move to the next task",
        notYet:
          "Continues the preferred activity past multiple cues without preserving place or preparing to shift.",
        partly:
          "Pauses after a cue with adult assistance to mark the current spot and transition to the planned activity.",
        yes: "Agrees on a stopping marker and accessible cue beforehand, preserves place cleanly at the cue, and shifts or requests a reasoned adjustment.",
      },
    },
  },

  "aivo.executive-function.4.name-files-on-save": {
    materials:
      "mock digital folder tree (Math, Reading, Science, SocialStudies), file-naming guide card, and accessible keyboard/switch controls",
    teach:
      "Saving digital work as 'Untitled Document' inside Downloads is like tossing an unlabeled sheet onto a huge hallway pile—you have to open five files just to recognize your own work! At the exact moment you save, type a clear descriptive name with topic, task, and version (like SeaOtters_Report_Draft1) and choose the matching subject folder so every file stays instantly recognizable.",
    guided: {
      prompt:
        "Jordan just finished the first draft of a science report on sea otters. Which filename and folder keep the document easy to recognize and retrieve next week?",
      choices: [
        "Document4 saved directly inside the general Downloads folder",
        "SeaOtters_Report_Draft1 saved inside the Science folder",
        "MyReportDraft saved inside the Math folder by default",
      ],
      correct: 1,
      hint: "Include the topic, task type, and version tag, and save inside the matching subject folder.",
    },
    practice: {
      prompt:
        "Looking inside his Documents folder, Leo sees four files: NewDoc, Document1, Untitled, and Stuff. Why does this create a retrieval barrier, and what habit prevents it?",
      choices: [
        "The filenames have too many letters; rename each document with one single letter",
        "Four files overwhelm the laptop memory; erase all older files every Friday afternoon",
        "Generic names hide contents; add topic, task, and version into the matching folder on save",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each digital school file to the clear folder path and descriptive filename that fits it.",
      pairs: [
        [
          "Slide deck explaining equivalent fractions",
          "Math / Fractions_Slides_v1",
        ],
        [
          "Book response on Charlotte's Web",
          "Reading / CharlottesWeb_Response",
        ],
        [
          "Labeled water-cycle picture diagram",
          "Science / WaterCycle_Diagram",
        ],
        [
          "Research notes for a state map project",
          "SocialStudies / StateMap_Notes",
        ],
      ],
    },
    check: {
      prompt:
        "Inside Maya's Writing folder sit two similarly named files: VolcanoEssay_Draft1 and VolcanoEssay_Final. Her teacher asks her to upload her revised final essay. Which naming detail distinguishes the right file cleanly?",
      choices: [
        "The _Final tag marks VolcanoEssay_Final as the revised submission copy",
        "Both files contain identical edits because both start with VolcanoEssay",
        "VolcanoEssay_Draft1 is always the latest edit because 1 comes before F",
      ],
      correct: 0,
    },
    reteach:
      "Use a simple three-part digital nametag every time you hit Save: Topic + Task + Version (for example, Planets_Slides_Draft2), then check the folder bar to be sure it lands inside the right subject folder instead of Downloads. Taking five calm seconds at save time saves five minutes of hunting later!",
    transfer: {
      setting: "Shared tablet photo album",
      prompt:
        "Taking weekly reference photos of a sprouting bean cup for a three-week science journal on a tablet, which naming-and-folder routine prevents mixing up Week 1 and Week 3 images?",
      choices: [
        "Leave every photo named IMG_001, IMG_002, and IMG_003 inside the main camera roll",
        "File into PlantJournal as BeanSprout_Week1, BeanSprout_Week2, and BeanSprout_Week3",
        "Save all three images with the identical name BeanSprout so older weeks overwrite",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before closing a school laptop after writing a biography draft about Marie Curie for Social Studies, Malik notices the top bar still says 'Untitled Document' inside Downloads. Which two steps repair it right away?",
      choices: [
        "Shut the laptop lid right away so auto-save holds it inside Downloads",
        "Change the filename to Essay1 while leaving it parked inside Downloads",
        "Rename it MarieCurie_Bio_Draft1 and move it to SocialStudies",
      ],
      correct: 2,
      rubric: {
        what: "Save digital schoolwork with descriptive names in the matching folder and distinguish similar files",
        notYet:
          "Leaves saved files with default generic names inside Downloads or cannot tell draft and final versions apart.",
        partly:
          "Creates a descriptive filename when reminded, though needs a cue to verify the target folder or include a version tag.",
        yes: "Consistently assigns clear topic-task-version names into the correct subject folder at save time and distinguishes similar files reliably.",
      },
    },
  },

  "aivo.executive-function.4.note-spoken-steps": {
    materials:
      "numbered quick-notes strip, symbol bank card, audio replay/pause button, and sample spoken directions",
    teach:
      "When directions arrive by speech, sign, or video, trying to copy every single word verbatim can cause you to fall behind—while taking zero notes can let a step vanish. The sweet spot is short, usable action notes (brief words or symbols) that capture every required verb and key detail. Pausing, replaying, or asking for a repeat is always allowed, and comparing your notes with the original catches any skipped step before you begin.",
    guided: {
      prompt:
        "The teacher explains: 'First open your atlas to page 18, trace the river in blue pencil, label two cities along the bank, and write one question at the bottom.' Which brief note captures every required action?",
      choices: [
        "1. Open atlas to page 18  2. Trace river line using a blue colored pencil",
        "Open your classroom atlas book and work on a river and cities assignment",
        "1. Atlas p. 18  2. Trace river (blue)  3. Label 2 cities  4. Write 1 question",
      ],
      correct: 2,
      hint: "Count all four required actions in the directions and verify every single one appears concisely.",
    },
    practice: {
      prompt:
        "While listening to recorded science-lab instructions on headphones, Rosa realizes she missed Step 3 while jotting Step 2. What strategy keeps her notes complete and reliable?",
      choices: [
        "Pause and replay the clip, add Step 3, and verify her list before starting",
        "Guess what Step 3 probably asked based on Step 2 and start pouring materials",
        "Copy every single filler word from the speaker without ever pressing pause",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each full spoken or signed direction to the compact usable note that preserves its exact action.",
      pairs: [
        ["Underline three unfamiliar science terms", "Underline 3 vocab"],
        ["Draw an arrow showing heat direction", "Arrow -> heat dir"],
        ["Compare your bar chart with a partner", "Compare chart w/ partner"],
        ["Place the finished sheet into the green tray", "Sheet -> green tray"],
      ],
    },
    check: {
      prompt:
        "Posted lab directions read: '(1) Weigh dry sponge, (2) Soak sponge in water, (3) Weigh wet sponge, (4) Subtract dry weight from wet weight.' Devon's notes read: '1. Weigh dry  2. Soak  3. Subtract.' Comparing his notes to the original, what omission must he repair?",
      choices: [
        "Cross out Step 2 so the lab sponge stays dry on the scale the entire time",
        "Insert the omitted step—weigh wet sponge—between soaking and subtracting",
        "Rewrite all four steps in full multi-sentence paragraphs before using the scale",
      ],
      correct: 1,
    },
    reteach:
      "Think of instruction notes like a pilot's mini-checklist: short verbs plus key numbers or tools! Write '1.', '2.', '3.' down the side as each step arrives, using short words or quick sketches. Never hesitate to pause an audio clip or ask for a repeat—and run a quick 5-second count at the end to verify your note holds every single step.",
    transfer: {
      setting: "Art clay storage station",
      prompt:
        "At the art sink, the teacher signs three rules for storing unfinished clay sculptures: wrap clay in a damp paper towel, seal it tightly in a zip bag, and stick masking tape with your initials on the outside. Which compact note preserves all three rules?",
      choices: [
        "1. Wrap with damp paper towel  2. Place sculpture onto drying shelf",
        "Keep unfinished art clay safely wrapped with masking tape until Friday",
        "1. Damp towel  2. Seal zip bag  3. Initials on tape",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After pausing a direction video to jot '1. Read p. 52  2. Highlight 2 causes  3. Fill cause box,' Jamal replays the final ten seconds and hears '4. Circle one new vocabulary word.' What completes his note routine cleanly?",
      choices: [
        "Add '4. Circle 1 new word,' verify all four actions, and start Step 1",
        "Skip adding Step 4 because his sticky note already holds three neat lines",
        "Erase Steps 1 through 3 and launch a different assignment video instead",
      ],
      correct: 0,
      rubric: {
        what: "Capture multi-step spoken, signed, or recorded instructions as concise complete notes and check for omissions",
        notYet:
          "Attempts to transcribe word-for-word and misses later steps, or leaves unverified notes with omitted actions.",
        partly:
          "Produces concise notes for most steps when pausing is offered, needing a prompt to compare against the original for missed details.",
        yes: "Uses brief words or symbols during accessible instructions (pausing/replaying as needed), verifies zero omissions against the original, and launches from the notes.",
      },
    },
  },

  "aivo.executive-function.4.paraphrase-to-confirm": {
    materials:
      "two-sentence instruction cards, paraphrase check frame ('So I will… Did I catch every part?'), and AAC/sketch board",
    teach:
      "Repeating directions word-for-word like a parrot does not always show whether the details actually clicked! Paraphrasing means putting a two-sentence instruction into your own words, signs, AAC phrase, or quick sketch—and then asking for confirmation before you start. Catching a single mismatched detail during that 10-second check prevents spending twenty minutes doing the wrong step.",
    guided: {
      prompt:
        "The teacher says: 'Read pages 24 and 25 with your partner, alternating each paragraph. Then list two ways frogs and toads are alike in your science notebook.' Which paraphrase keeps every required detail and invites confirmation?",
      choices: [
        "'We trade paragraphs on pages 24–25, then list two ways frogs and toads are alike—did I catch both?'",
        "'Okay, I will read page 24 silently by myself first and then draw a labeled frog inside my notebook.'",
        "'Got it—we read pages 24 and 25 together and write down all the differences between frogs and toads.'",
      ],
      correct: 0,
      hint: "Verify that your restatement preserves partner turn-taking, exact pages, and similarities—and asks to confirm.",
    },
    practice: {
      prompt:
        "Directions state: 'Measure the wooden ramp in centimeters, not inches. Record three rolling trials before raising the ramp height.' Noah paraphrases: 'I measure in inches and roll once before raising the ramp, right?' What two mismatches does confirming catch before he starts?",
      choices: [
        "The ramp material needs to be plastic and it must sit on the floor instead",
        "The unit (centimeters, not inches) and trial count (three trials, not one)",
        "Only that Noah needs to raise the wooden ramp height before measuring length",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of the paraphrase-to-confirm routine to why it strengthens accuracy.",
      pairs: [
        [
          "Restate steps in your own words, signs, AAC, or mini-sketch",
          "Tests real meaning instead of rote echoing",
        ],
        [
          "End with 'Did I get every detail right?'",
          "Invites quick confirmation before starting",
        ],
        [
          "Update a spotted unit or step mismatch right away",
          "Prevents building work on a misunderstanding",
        ],
        [
          "Begin Step 1 once confirmed",
          "Starts with clear, verified expectations",
        ],
      ],
    },
    check: {
      prompt:
        "Two-sentence art direction: 'Select three state symbols from the reference sheet and sketch each one lightly in pencil. Wait to add color until after I check your labels.' Which AAC or written paraphrase accurately holds both sentences?",
      choices: [
        "'Color three state symbols straight from memory first, then add light pencil labels later—right?'",
        "'Pick one favorite state symbol from the sheet, outline it in dark marker, and turn it in—correct?'",
        "'Pick three symbols, pencil-sketch and label them, check labels with you, then color—right?'",
      ],
      correct: 2,
    },
    reteach:
      "Try the 'My Form + Check-In' bridge before launching any multi-part task: First, translate the two sentences into your own short words, AAC tiles, signs, or a quick 2-box diagram. Second, add a friendly check question like 'Did I miss a part?' If your listener flags a tiny twist—like centimeters instead of inches—you fix it effortlessly before lifting a pencil!",
    transfer: {
      setting: "Library book-cart helper",
      prompt:
        "The librarian tells Priya: 'Shelve picture books upright on the bottom shelf with spines facing outward. Place any books with torn pages on my desk for tape repair.' Which confirmation check accurately verifies both instructions?",
      choices: [
        "'Picture books go upright, spines out, on the bottom shelf, and torn ones go on your desk—right?'",
        "'All picture books stack flat on the top shelf, and I should tape torn pages myself—right?'",
        "'All picture books go onto your desk for sorting and torn books go on the bottom shelf—correct?'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Science directions say: 'Sort all eight rock samples by texture first and record each group on your tray card. Wait for your partner before running streak tests.' Sam restates: 'Sort eight rocks by color and run streak tests now.' After the teacher flags both mismatches, what revised restatement confirms accurate understanding?",
      choices: [
        "'Okay, I will sort four of the rocks by color and skip filling in the tray card completely.'",
        "'Got it—sort all eight rocks by texture on the tray card first, and wait for my partner to streak-test.'",
        "'Understood—complete every streak test on my own first and sort rock textures with my partner afterward.'",
      ],
      correct: 1,
      rubric: {
        what: "Restate a two-sentence instruction in own form, confirm understanding, and revise mismatches before beginning",
        notYet:
          "Starts immediately without checking understanding or repeats a mismatched detail even after clarification.",
        partly:
          "Paraphrases one sentence accurately but omits a constraint from the second sentence until prompted to check.",
        yes: "Restates all required actions via text, sign, AAC, or diagram, asks for confirmation, and repairs any mismatched detail before launching.",
      },
    },
  },

  "aivo.executive-function.4.self-cued-wrapup": {
    materials:
      "accessible wrap-up timer, 'Next-Step' sticky note pad, and cleanup checklist strip",
    teach:
      "When an engaging block ends abruptly, papers get stuffed loose into bags and you forget where you stopped by tomorrow. Setting your own wrap-up reminder—such as five minutes before the session ends—gives you calm space to save digital files or file sheets, jot a brief next-step note, and put tools away. Think of that five-minute alert as a planning ally, and speak up respectfully if a messy setup genuinely needs a couple extra minutes to clean safely.",
    guided: {
      prompt:
        "Science lab concludes at 11:00 AM, and storing slides, wiping the bench, and jotting a next-step note takes about 5 minutes. When should Maya set her self-cued wrap-up reminder?",
      choices: [
        "11:00 AM right when the hallway dismissal bell sounds to switch rooms",
        "10:55 AM to give a calm 5-minute buffer to save, note next steps, and pack",
        "10:35 AM twenty-five minutes early while most lab trials are still unfinished",
      ],
      correct: 1,
      hint: "Subtract the 5-minute wrap-up interval from the 11:00 AM ending time.",
    },
    practice: {
      prompt:
        "Hannah's 5-minute wrap-up light blinks before art class ends while her collage still has three cut sky pieces left to glue tomorrow. Which wrap-up routine protects her work best?",
      choices: [
        "Sweep all three loose sky pieces into the recycling bin so her table clears right away",
        "Leave glue sticks uncapped and scissors open on the desk to save extra moments",
        "Place loose pieces in a labeled envelope, add a 'Glue 3 sky pieces' note, and stow tools",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each piece of an orderly wrap-up routine to what it protects.",
      pairs: [
        [
          "Self-set 5-minute alert before ending time",
          "Creates calm transition space without abrupt pressure",
        ],
        [
          "Saving digital files or clipping sheets into a binder",
          "Keeps completed work safe until next session",
        ],
        [
          "Writing a 5-word 'Next Step' sticky note",
          "Shows exactly where to restart tomorrow",
        ],
        [
          "Asking calmly for two extra minutes to rinse paint trays",
          "Communicates real cleanup needs respectfully",
        ],
      ],
    },
    check: {
      prompt:
        "Writing workshop runs from 1:10 PM to 1:45 PM. When should Devon set his 5-minute wrap-up cue, and what should he do if his binder rings jam during pack-up?",
      choices: [
        "Set the cue for 1:40 PM, and calmly ask for a moment if binder rings jam",
        "Set the cue for 1:45 PM and leave loose draft pages stacked across the desk",
        "Set the cue for 1:15 PM and close his writing binder five minutes into class",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-Part Wrap-Up Trio whenever your self-set 5-minute reminder chimes: (1) SAVE your work (click save or file the paper), (2) NOTE your next action in five words ('Start paragraph 3 next'), and (3) STOW tools in their agreed homes. And if a lab or art cleanup honestly needs extra time, telling an adult early beats leaving a mess behind!",
    transfer: {
      setting: "After-school building club",
      prompt:
        "Lego club dismissal happens at 4:30 PM, and snapping a progress photo plus sorting loose bricks takes about 5 minutes. What self-cued plan works cleanly?",
      choices: [
        "Wait until family cars line up at 4:30 PM before sorting any loose bricks",
        "Set a vibrating cue for 4:25 PM, photograph the build, jot next layer, and bin bricks",
        "Take the entire build apart at 4:00 PM even though thirty minutes remain",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At 2:25 PM—five minutes before 2:30 PM dismissal—Eli's self-set visual timer glows amber while he edits a slide presentation on a tablet. Which complete wrap-up sequence leaves him ready for tomorrow?",
      choices: [
        "Edit straight through 2:30 PM, close the lid without saving, and tuck the tablet in his bag",
        "Sign out immediately without recording which slide is next or connecting the charging cable",
        "Save the file clearly, note 'Add caption on slide 4,' plug in the tablet, and tidy his desk",
      ],
      correct: 2,
      rubric: {
        what: "Use a self-set wrap-up reminder to save work, record the next step, and organize materials",
        notYet:
          "Continues working until abrupt dismissal, leaving work unsaved or materials scattered across the desk.",
        partly:
          "Begins packing up at a self-set reminder with one prompt to leave a next-step note or secure loose materials.",
        yes: "Sets an appropriate wrap-up cue independently, saves work, leaves a clear next-step note, stows tools neatly, and communicates calmly if extra cleanup time is needed.",
      },
    },
  },

  "aivo.executive-function.4.sort-first-vs-anytime": {
    materials:
      "two-column Dependency Mat (Must Do First / Can Do Anytime), movable step cards, and dependency arrows",
    teach:
      "Not every step in a multi-part project can happen in just any order! Some steps are genuine prerequisites—Step B physically or logically cannot work until Step A finishes (like researching facts before writing fact sentences). Other steps are flexible anytime choices (like coloring a border or adding your name on the back). Sorting prerequisites from flexible steps first lets you assemble a sequence that actually works.",
    guided: {
      prompt:
        "Building a cardboard volcano model includes four steps: (A) Tape the cardboard cone firmly to the base, (B) Paint the outside brown, (C) Choose a font for the title card, (D) Glue cotton smoke onto the rim. Which action MUST happen before painting or gluing smoke, and why?",
      choices: [
        "Choosing the title font first, because brown paint cannot dry without a printed title",
        "Gluing cotton smoke first, because paint spreads evenly across loose cotton balls",
        "Taping the cone to the base first, because painting and gluing need a built surface",
      ],
      correct: 2,
      hint: "Ask which physical piece has to exist before you can paint its surface or glue items onto its rim.",
    },
    practice: {
      prompt:
        "Creating a penguin fact booklet involves: (1) Research four penguin facts, (2) Draft sentences using those facts, (3) Choose cover-paper color, (4) Sketch decorative borders. Which statement correctly separates a true prerequisite from a flexible choice?",
      choices: [
        "Researching facts must precede drafting fact sentences; cover color can happen anytime",
        "Sketching decorative borders must precede researching facts so the booklet stays centered",
        "All four booklet steps are completely flexible and can be completed in any random order",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each step of a five-day classroom temperature poster into prerequisite steps versus flexible choices.",
      pairs: [
        [
          "Collect five daily temperature readings",
          "Must do before graphing",
        ],
        [
          "Choose the vertical number scale for the data range",
          "Must do before graphing",
        ],
        ["Color a decorative border around the poster", "Can do in flexible order"],
        ["Write your name and date on the back", "Can do in flexible order"],
      ],
    },
    check: {
      prompt:
        "In a science investigation comparing radish seeds and bean seeds in identical soil cups, why is labeling Cup A and Cup B a true prerequisite before burying the seeds?",
      choices: [
        "Because permanent marker ink will not write on plastic cups once water touches the soil",
        "Because buried seeds look invisible, making unlabeled cups impossible to tell apart",
        "Because radish and bean seeds only sprout when letter labels face toward sunlight",
      ],
      correct: 1,
    },
    reteach:
      "Test any pair of project steps with the 'Could I still do B if A has not happened yet?' rule! Could you color a border before researching? Yes—that makes border coloring flexible! Could you graph five days of rainfall before collecting the measurements? No—so collecting measurements is a genuine prerequisite. Draw an arrow from every prerequisite to the step that depends on it.",
    transfer: {
      setting: "Class cookbook page",
      prompt:
        "Putting together a class cookbook page requires confirming exact ingredients and steps, writing the recipe clearly, illustrating a border, and writing a two-line author note. Which sequence honors the genuine dependency?",
      choices: [
        "Write estimated recipe amounts first, draw the border, and verify exact amounts after printing",
        "Write the author note and draw the border first because both are required before checking amounts",
        "Verify exact ingredients and steps before writing the recipe; add borders and author note anytime",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Steps for a book-trailer slide show: (1) Choose the book and list three key scenes, (2) Write the script text for each slide, (3) Pick slide background colors, (4) Record narration reading the slide scripts. Which dependency explanation is accurate?",
      choices: [
        "Drafting slide scripts must precede recording narration; background colors are flexible",
        "Recording narration must precede choosing the book so voice length matches every slide",
        "Choosing slide background colors must precede listing three key scenes from the story",
      ],
      correct: 0,
      rubric: {
        what: "Separate project prerequisites from flexible steps, justify a dependency, and build a valid order",
        notYet:
          "Places dependent steps ahead of their prerequisites or treats every step as strictly fixed without recognizing flexible choices.",
        partly:
          "Sorts most steps into first versus anytime groups correctly but needs support explaining the concrete reason behind a dependency.",
        yes: "Distinguishes true prerequisites from flexible choices accurately, defends a dependency with concrete reasoning, and assembles a workable sequence.",
      },
    },
  },

  "aivo.executive-function.4.weekly-bag-cleanout": {
    materials:
      "three labeled sorting trays (Keep Active / File Archive / Recycle), mock weekly backpack papers, and reset checklist",
    teach:
      "Carrying every paper from September through May turns a backpack into a heavy maze where current homework vanishes underneath old scraps. A calm weekly bag-and-binder cleanout sorts every loose page using clear rules into three piles: Keep Active (work due soon or in progress), File Archive (graded guides or notes needed for future tests), and Recycle (outdated notices or scrap doodles). Checking every page before recycling preserves needed work and resets your bag cleanly.",
    guided: {
      prompt:
        "During Friday's bag cleanout, Maya pulls out three items: (1) an unfinished math packet due Monday, (2) a graded science study sheet needed for next week's unit quiz, and (3) a two-week-old cafeteria menu. Where does the unfinished math packet belong?",
      choices: [
        "Keep Active inside her front homework folder for Monday",
        "File Archive inside the home storage binder on her shelf",
        "Recycle pile because Friday marks the end of the school week",
      ],
      correct: 0,
      hint: "Unfinished work due soon needs to stay right in the active current-use folder.",
    },
    practice: {
      prompt:
        "Looking at the same Friday pile, which item belongs in File Archive rather than Recycle, and why?",
      choices: [
        "The two-week-old cafeteria menu so Maya can look back at last month's lunches",
        "The graded science study sheet so she can review for next week's unit quiz",
        "Blank torn notebook corners left behind from an earlier art warm-up sketch",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each item found during a weekly backpack review to the cleanout category that fits its criteria.",
      pairs: [
        [
          "Unsigned field-trip form due Tuesday",
          "Keep Active in front folder",
        ],
        [
          "Graded multiplication guide for the upcoming test",
          "File in unit archive",
        ],
        [
          "Crumpled scratch paper from last week's warm-up",
          "Recycle / safe disposal",
        ],
        [
          "Library novel still being read for book club",
          "Keep Active in backpack pocket",
        ],
      ],
    },
    check: {
      prompt:
        "Why is inspecting both sides of every loose sheet before dropping it into the Recycle pile a crucial weekly cleanout habit?",
      choices: [
        "Because school recycling bins reject any paper with pencil marks on both sides",
        "Because sorting each sheet carefully fills up the entire Friday afternoon block",
        "Because active work or unsigned forms can hide behind scraps and get tossed",
      ],
      correct: 2,
    },
    reteach:
      "Make Friday cleanout a calm 3-pile sort on a flat desk: Pile 1 = KEEP ACTIVE ('Need this week?'), Pile 2 = FILE ARCHIVE ('Need for a future test or keepsake?'), Pile 3 = RECYCLE ('Done and outdated?'). Once every paper lands in its pile, tuck Pile 1 into your active folder, file Pile 2 behind its unit tab, recycle Pile 3, and confirm your pencil pouch and planner sit in their agreed spots!",
    transfer: {
      setting: "Sunday home desk reset",
      prompt:
        "Resetting a home study desk on Sunday afternoon turns up: a half-finished biography draft due Wednesday, last month's corrected spelling lists kept for review, and torn errand sticky notes already completed. Which three-way sort fits best?",
      choices: [
        "Keep the draft active, file the spelling lists for review, and recycle completed scraps",
        "Recycle all three stacks right away so the entire wooden desk stays completely clear",
        "Clip the completed errand notes and old spelling sheets on top of the biography draft",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After sorting all backpack sheets cleanly into Keep Active, File Archive, and Recycle piles during a weekly review, what final reset step keeps Monday morning smooth?",
      choices: [
        "Slide all three sorted piles back together inside the bottom pocket of the backpack",
        "Place active work in front, archive notes behind tabs, recycle scraps, and reset tools",
        "Leave the Keep Active stack loose on the kitchen table until Wednesday morning arrives",
      ],
      correct: 1,
      rubric: {
        what: "Sort weekly bag and binder materials into active, archive, and recycle groups and reset agreed organization",
        notYet:
          "Keeps every outdated scrap unsorted or discards active/study papers without checking criteria.",
        partly:
          "Sorts mock papers into three piles accurately with one reminder to check for hidden active sheets or reset tools afterward.",
        yes: "Applies clear keep/file/recycle criteria accurately, preserves future-use materials, and completes the bag and binder reset cleanly.",
      },
    },
  },

  // ===========================================================================
  // GRADE 5 (13 skills)
  // Key balance: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.5.alarms-for-transitions": {
    materials:
      "daily schedule chart, accessible alarm/vibration watch or tablet timer, and transition buffer sheet",
    teach:
      "Setting a reminder for the exact minute a class, bus, or practice starts leaves zero room to pack up and travel! Smart transition alarms work backward from the start time: add up realistic pack-up minutes, travel minutes (including elevator, locker, or buddy access time), and a small calm cushion. After rehearsing a transition, if an alarm left you cramped, adjust it a few minutes earlier next time.",
    guided: {
      prompt:
        "The afternoon bus departs at 3:20 PM. Tucking a laptop into its sleeve and zipping a backpack takes 5 minutes, and walking to the bus loop takes 7 minutes (12 minutes total). Which self-set alarm gives calm, realistic notice?",
      choices: [
        "3:05 PM giving 15 minutes for pack-up, travel, and any hallway pause",
        "3:18 PM giving 2 brief minutes right before the bus doors close at the curb",
        "3:20 PM matching the exact departure time printed on the afternoon bus board",
      ],
      correct: 0,
      hint: "Add pack-up (5 min) plus travel (7 min), then count backward from 3:20 PM with a small cushion.",
    },
    practice: {
      prompt:
        "Library computer lab begins at 10:30 AM. Yesterday, Jordan set a cue for 10:27 AM and missed the opening directions because putting away science tools and riding the elevator required 8 minutes. How should Jordan adjust the reminder?",
      choices: [
        "Keep 10:27 AM and leave science equipment unpacked on the lab counter",
        "Move the reminder to 10:20 AM so all 8 minutes of pack-up and elevator fit",
        "Turn off all transition alarms because 10:27 AM left too little lead time",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each scheduled transition detail to the reminder planning action that fits it.",
      pairs: [
        [
          "Next class starts at 11:00 AM; pack-up + walk = 7 min",
          "Set reminder around 10:51 AM",
        ],
        [
          "Music lesson starts at 4:00 PM; gather book + walk = 10 min",
          "Set reminder around 3:48 PM",
        ],
        [
          "Yesterday's 1:58 PM cue left zero time for a 2:00 PM bus",
          "Rehearse and move the cue earlier",
        ],
        [
          "Using an elevator or mobility route between floors",
          "Include full access travel time in the lead buffer",
        ],
      ],
    },
    check: {
      prompt:
        "Robotics club meets across the courtyard at 3:45 PM. Packing takes 4 minutes and crossing the courtyard takes 6 minutes (10 minutes total). Why does a 3:33 PM alarm serve better than a 3:43 PM alarm?",
      choices: [
        "Because 3:33 PM lets you skip packing up any of your classroom desk gear",
        "Because 3:43 PM arrives twenty minutes too early before dismissal even happens",
        "Because 3:33 PM gives 12 minutes to pack and walk, while 3:43 PM leaves only 2",
      ],
      correct: 2,
    },
    reteach:
      "Use the backward-counting formula for every scheduled move: Start Time minus Pack-Up minus Travel minus 2-Minute Cushion = Alarm Time! Build in whatever access support helps you travel safely—like elevator waits, locker stops, or walking with a partner. Whenever a transition feels pinched, treat it as helpful test data and slide the alarm 3 to 5 minutes earlier tomorrow.",
    transfer: {
      setting: "Community swim practice",
      prompt:
        "Swim warm-ups start at 5:30 PM. Changing gear and walking from the locker area takes 12 minutes, and the car ride from home takes 10 minutes (22 minutes total). Which home departure alarm properly covers travel and prep?",
      choices: [
        "5:05 PM allowing 25 minutes before warm-ups begin",
        "5:20 PM leaving only 10 minutes for driving and locker prep",
        "5:30 PM matching the exact warm-up whistle time on the schedule",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspecting an afternoon schedule: Art begins at 1:15 PM down the same hall (5 minutes total prep and walk), and Band begins at 2:00 PM downstairs plus instrument pickup (11 minutes total prep and walk). Which pair of self-set alarms matches both transitions?",
      choices: [
        "1:14 PM for Art (1-minute gap) and 1:58 PM for Band (2-minute gap)",
        "1:08 PM for Art (7-minute buffer) and 1:47 PM for Band (13-minute buffer)",
        "12:45 PM for Art (30-minute wait) and 1:55 PM for Band (5-minute gap)",
      ],
      correct: 1,
      rubric: {
        what: "Set and refine accessible transition reminders that account for realistic pack-up and travel time",
        notYet:
          "Sets transition cues at the exact event start time without accounting for pack-up, travel, or access needs.",
        partly:
          "Accounts for travel time on one transition with guidance, needing support to adjust a reminder that proved too tight.",
        yes: "Calculates realistic pack-up and travel buffers (honoring access needs), sets accessible transition cues, and adjusts any insufficient reminder after testing.",
      },
    },
  },

  "aivo.executive-function.5.beat-the-blank-page": {
    materials:
      "Blank-Page Starter Card (sketch / working phrase / question / AAC key words) and open-ended prompt slips",
    teach:
      "Staring at a completely empty page or document can freeze even experienced writers and builders because trying to invent a polished opening sentence all at once is heavy work. Creating a workable first attempt means choosing one low-pressure entry tool—a quick sketch, a rough phrase, a curious question, or three AAC key words—putting one real piece down at your own pace, and naming the very next development step.",
    guided: {
      prompt:
        "Prompt: 'Write an opinion essay on whether recess should include quiet game zones.' Sitting in front of a blank screen, Maya feels frozen. Which starting device creates a usable first element right away?",
      choices: [
        "Wait silently until the full five-paragraph essay is planned word-for-word",
        "Type a rough phrase ('Quiet zones help recharge') plus two bullet reasons",
        "Test twenty different title fonts before typing a single topic word on screen",
      ],
      correct: 1,
      hint: "Choose a low-pressure move that puts real topic ideas onto the page so you have material to develop.",
    },
    practice: {
      prompt:
        "Given an open-ended science-fiction story prompt, Noah decides to sketch a rough three-panel storyboard of an underground city before typing sentences. Why is this an effective way to enter the assignment?",
      choices: [
        "Drawing three panels replaces drafting sentences for the entire project",
        "Storyboards only count when a teacher assigns an illustrated graphic novel",
        "Sketching parks concrete details on paper so Panel 1 turns into line one easily",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each blank-page starting device to the natural next development step it unlocks.",
      pairs: [
        [
          "Write one curious question about the prompt",
          "Look up or draft one fact answering that question",
        ],
        [
          "Sketch a quick labeled scene or diagram",
          "Turn two sketched details into draft sentences",
        ],
        [
          "Tap or speak three AAC topic words",
          "Link the three words into a working draft line",
        ],
        [
          "Write a rough 'placeholder opening line'",
          "Keep drafting body ideas and polish the opening later",
        ],
      ],
    },
    check: {
      prompt:
        "Why does putting down an imperfect working phrase or question unlock open-ended work far better than waiting for a flawless opening sentence?",
      choices: [
        "Because rough words give you concrete material to expand and revise later",
        "Because early working lines stay locked permanently once they are typed",
        "Because open-ended rubrics evaluate only the first five words of an essay",
      ],
      correct: 0,
    },
    reteach:
      "Remember the builder's secret: you cannot sculpt empty air, but you CAN reshape a rough lump of clay! Give yourself permission to make an unpolished 'clay first mark'—one question, one mini-sketch, one voice-typed phrase, or three AAC symbols—at your own pace with zero countdown stress. Once one real piece sits on the page, ask: 'What single detail connects to this next?'",
    transfer: {
      setting: "Engineering design sketchbook",
      prompt:
        "Asked to invent a helpful desktop tool from recycled cardboard with an empty blueprint page, Mei feels unsure where to begin. How does she produce a workable first element and next step?",
      choices: [
        "Keep the blueprint spotless until a museum-ready invention comes to mind",
        "Jot 'markers roll off,' sketch a tube tray, and note which part to test first",
        "Trace a picture of a mountain bike from a magazine unrelated to classroom desks",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For the open-ended prompt 'Explain how communities prepare for winter storms,' Devon uses his AAC device and notes to capture three starter phrases: 'salt trucks,' 'extra water,' and 'power outages.' Which next development builds momentum cleanly?",
      choices: [
        "Delete all three starter phrases because they are not full paragraphs yet",
        "Add fifty random winter words to the list without connecting any sentences",
        "Choose 'salt trucks' and draft one working sentence on how it helps roads",
      ],
      correct: 2,
      rubric: {
        what: "Select a starting device to produce a workable first element on an open-ended task and name its next step",
        notYet:
          "Remains stalled at a blank page waiting for a fully polished opening instead of using a starting device.",
        partly:
          "Creates a rough starter phrase, sketch, or AAC list when prompted, needing support to identify the next development step.",
        yes: "Independently chooses an accessible starting device, generates a usable first element without deadline pressure, and specifies its next development.",
      },
    },
  },

  "aivo.executive-function.5.calibrate-estimates": {
    materials:
      "weekly Estimated-vs-Observed duration table, calculator or difference column, and next-week planner",
    teach:
      "One single task timing gives a clue, while a full week's record of estimated versus observed durations reveals your true personal pattern! Maybe you consistently underestimate writing by 8 to 10 minutes, or consistently overestimate flashcard review by 10 minutes. Computing the size and direction of those recurring differences lets you calibrate next week's estimates so your calendar matches real life.",
    guided: {
      prompt:
        "Caleb's weekly untimed math-homework log shows: Mon guessed 20 min / observed 30 min (+10); Tue guessed 20 min / observed 32 min (+12); Thu guessed 20 min / observed 29 min (+9). What pattern and revised estimate fit next week?",
      choices: [
        "Random variation with no clear direction; lower next week's estimate to 15 minutes",
        "Steady overestimate across all three days; keep budgeting 20 minutes every day",
        "Steady underestimate of 9–12 minutes; revise next week's estimate to ~30 minutes",
      ],
      correct: 2,
      hint: "Look at the +10, +12, and +9 differences—every observed session ran roughly 10 minutes longer than guessed.",
    },
    practice: {
      prompt:
        "Priya logged three untimed vocabulary-card sessions: Mon estimated 25 min / actual 15 min (-10); Wed estimated 25 min / actual 14 min (-11); Fri estimated 25 min / actual 16 min (-9). How should she calibrate next week's plan?",
      choices: [
        "Note the steady 9–11 minute overestimate and revise next week down to ~15 min",
        "Keep blocking 25 minutes daily and fill leftover time with unrelated worksheets",
        "Raise next week's estimate to 35 minutes by adding 10 minutes onto her 25-minute guess",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each weekly estimate-versus-observed pattern to the sound calibration move.",
      pairs: [
        [
          "Estimated 10 min; observed 18, 17, and 19 min",
          "Revise future estimate up to about 18 minutes",
        ],
        [
          "Estimated 30 min; observed 18, 20, and 19 min",
          "Revise future estimate down to about 20 minutes",
        ],
        [
          "Estimated 15 min; observed 14, 16, and 15 min",
          "Keep future estimate right around 15 minutes",
        ],
        [
          "Estimated 20 min; observed 20, 21, and 38 min (visitor interrupted)",
          "Flag the one interruption and keep ~20 min for quiet days",
        ],
      ],
    },
    check: {
      prompt:
        "Elena's science lab write-up log reads: Week 1 est 15 min / actual 27 min (+12); Week 2 est 20 min / actual 31 min (+11); Week 3 est 20 min / actual 30 min (+10). Using the size of those differences, what is her smartest estimate for Week 4?",
      choices: [
        "15 minutes to keep trying to match her Week 1 guess from the start of the unit",
        "About 30–32 minutes because observed write-ups ran 10–12 minutes over",
        "60 minutes by doubling the longest observed lab write-up from Week 2",
      ],
      correct: 1,
    },
    reteach:
      "Calibrating estimates is just like tuning a guitar string: check the log at week's end and notice whether your guesses lean low (+) or lean high (-) again and again. Find the typical difference—say, about 8 minutes—and slide next week's estimate by that exact amount. Soon your daily plan will fit comfortably without squeezing or crunching!",
    transfer: {
      setting: "Saturday room-reset log",
      prompt:
        "Across three Saturdays, Liam estimated 20 minutes to sort laundry and tidy his desk, yet his untimed actual times were 35 minutes, 33 minutes, and 36 minutes. What calibrated Saturday time block uses his record well?",
      choices: [
        "Keep budgeting 20 minutes and leave laundry half-sorted when 20 minutes pass",
        "Cut the estimate down to 10 minutes and discard all three Saturday timing logs",
        "Budget 35 minutes on Saturdays so later weekend plans stay uncrowded",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Four writing-outline sessions show: Est 12 / Obs 19 (+7), Est 12 / Obs 21 (+9), Est 15 / Obs 22 (+7), and Est 15 / Obs 23 (+8). Which diagnosis and revised next-week estimate match the data?",
      choices: [
        "Recurring 7–9 minute underestimate; update next week's estimate to 22–24 min",
        "Recurring 8-minute overestimate; lower next week's outline estimate to 7 min",
        "No consistent trend appears across the table; guess 12 minutes again Monday",
      ],
      correct: 0,
      rubric: {
        what: "Analyze a multi-session record of estimated vs. observed durations and calibrate future estimates",
        notYet:
          "Repeats the same uncalibrated guesses week after week without comparing observed differences.",
        partly:
          "Spots whether estimates were too low or too high across a week, needing guidance to use the difference size when setting the next estimate.",
        yes: "Logs estimated and observed durations accurately, identifies recurring over- or underestimates, and recalibrates future estimates using the pattern of differences.",
      },
    },
  },

  "aivo.executive-function.5.check-own-patterns": {
    materials:
      "two prior work samples, personal proofreading card (2–3 custom checks), and correction log pencil",
    teach:
      "A giant 20-item generic proofreading poster can blur together so you skim right past your own actual habits. Examining two of your past papers or quizzes shows your real recurring error patterns—like leaving off measurement units, skipping Part 2 of two-part questions, or mixing up 'their' and 'there.' Turning those exact recurring patterns into a short personal check card focuses your eyes where corrections truly count.",
    guided: {
      prompt:
        "Looking over two past math quizzes, Kai notices he missed points on four word problems simply by writing bare numbers (like '24' instead of '24 square cm'). Which personal checklist line targets his real pattern?",
      choices: [
        "'Box the question's unit and write that unit beside my final answer.'",
        "'Recopy every printed math word problem in neat cursive before solving.'",
        "'Verify my name and date appear in dark blue ink at the upper corner.'",
      ],
      correct: 0,
      hint: "Design a specific inspection step aimed directly at catching missing measurement units.",
    },
    practice: {
      prompt:
        "Two graded social-studies paragraphs show spotless end punctuation, yet both carry recurring notes to check subject-verb agreement and capitalize proper place nouns like 'Mississippi.' Why does a focused 2-item personal check beat a long generic list here?",
      choices: [
        "Because generic proofreading posters omit rules about proper river nouns",
        "Because targeting your two recurring slips catches real errors more reliably",
        "Because personal 2-item cards let you submit drafts without rereading them",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each recurring past error pattern to the tailored personal checklist item built to catch it.",
      pairs: [
        [
          "Forgetting to add the regrouped ten in multiplication",
          "Circle carried digits above each tens column",
        ],
        [
          "Answering only Part A of two-part reading prompts",
          "Number Part 1 and Part 2 in the prompt before checking done",
        ],
        [
          "Dropping closing quotation marks around dialogue",
          "Scan spoken lines for both opening and closing quote marks",
        ],
        [
          "Copying '+' when the original problem printed '-'",
          "Verify every copied operation sign against the source line",
        ],
      ],
    },
    check: {
      prompt:
        "Maya's personal checklist includes: 'Inspect every sentence opening with Because to confirm a complete main clause follows.' Checking her new draft, she reads: 'Because the clay dried overnight. We could not reshape the rim.' Which recorded correction applies her personal check?",
      choices: [
        "Erase the word 'overnight' and leave both short lines separated by a period",
        "Capitalize every letter in 'Because' while keeping the two pieces split apart",
        "Join them with a comma after 'overnight' and log the catch on her check card",
      ],
      correct: 2,
    },
    reteach:
      "Think of a personal checklist like a custom mechanic's tool belt—it carries the exact three wrenches YOUR work uses most! Place two earlier papers side by side and ask: 'Which slip showed up more than once?' Write one clear check step for that slip on an index card or AAC note, scan your brand-new draft specifically for that item, and record every catch you fix!",
    transfer: {
      setting: "Block-coding game debug",
      prompt:
        "Across three Scratch coding games, Leo repeatedly forgot to reset his score variable to 0 when the green flag clicked. How does he apply a personal error-pattern check to Game 4?",
      choices: [
        "Add 'Check green-flag sets score = 0' to his card, inspect Game 4, and add it",
        "Switch all sprite costumes to bright green instead of inspecting start blocks",
        "Delete the score variable from Game 4 so score tracking never happens again",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two earlier essays reveal two recurring patterns for Hannah: using 'their' in place of 'there' three times, and omitting paragraph indentation twice. Reviewing a fresh unindented draft that begins 'Over their beside the marsh, cranes nested,' which checklist actions catch and log both patterns?",
      choices: [
        "Replace 'cranes' with 'birds' while leaving the first line flush at the margin",
        "Indent line one, fix 'their' to 'there,' and mark both catches on her card",
        "Swap the final period for an exclamation point while leaving 'their' intact",
      ],
      correct: 1,
      rubric: {
        what: "Identify a recurring error pattern from past work, build a personal check item, and apply it with a recorded fix",
        notYet:
          "Relies only on a broad generic checklist or overlooks a recurring error present in both past samples and the new draft.",
        partly:
          "Spots a recurring error pattern across prior samples with guidance, needing a cue to turn it into a concrete check and apply it to the new draft.",
        yes: "Extracts a genuine recurring error pattern from prior samples, authors a targeted accessible check, and records an accurate correction on a new draft.",
      },
    },
  },

  "aivo.executive-function.5.estimate-step-needs": {
    materials:
      "project resource planner table (Step / Estimated Time / Materials / Uncertainty Flag '?') and mini-trial timer",
    teach:
      "Multi-step projects stall halfway through when a plan leaves out either realistic minutes or concrete supplies. For each planned step, estimate both time and needed materials—and drop a '?' flag beside any step you have never tried before. Running a quick mini-trial (like doing 2 cards out of 12) or checking a prior project record lets you fix any resource mismatch before lab or project day arrives.",
    guided: {
      prompt:
        "Planning a three-step solar-system mobile: Step 1 Cut foam spheres (15 min, foam spheres + adult craft tool), Step 2 Paint 8 planets (? min, acrylic paints + brushes), Step 3 Tie strings to hanger (20 min, yarn + hanger). Why place a '?' flag beside Step 2?",
      choices: [
        "To mark Step 2 as optional so it can be skipped whenever paint runs low",
        "To flag an unfamiliar step so you test one sphere and update the estimate",
        "To show Step 2 needs zero materials listed inside the project planner",
      ],
      correct: 1,
      hint: "An uncertainty mark signals an unfamiliar step where a quick small trial will sharpen your estimate.",
    },
    practice: {
      prompt:
        "Sam initially guessed 10 minutes and 1 glue stick to mount 12 captioned photo cards onto a display board. In a quick trial, mounting 2 cards took 4 minutes and used one-quarter of a glue stick. What revised budget fits all 12 cards?",
      choices: [
        "12 minutes and 1 glue stick because 12 cards equals 12 total minutes",
        "16 minutes and 1 glue stick because gluing gets lighter after card two",
        "24 minutes (6 × 4 min) and 2 glue sticks (since 6 quarters = 1.5 sticks)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each project resource-budgeting move to the snag it prevents.",
      pairs: [
        [
          "Writing specific tools right beside each step",
          "Prevents discovering a missing supply mid-step",
        ],
        [
          "Marking an unfamiliar step with a '?' symbol",
          "Flags where a quick trial will refine the guess",
        ],
        [
          "Timing 2 items to scale up accurately for 10 items",
          "Replaces a blind guess with real trial evidence",
        ],
        [
          "Adding a second glue stick or extra minutes after checking",
          "Resolves a resource mismatch before project day",
        ],
      ],
    },
    check: {
      prompt:
        "On Zoe's watershed-model plan, Step 2 reads: 'Mold clay hills — 15 min, 1 small clay bar.' Checking last semester's class record reveals a similar tray actually needed 3 clay bars and 25 minutes. How should she update her planner?",
      choices: [
        "Update Step 2 to 25 minutes and 3 clay bars before project day",
        "Keep 15 minutes and 1 clay bar since both were already written down",
        "Cross Step 2 off the watershed plan so clay is not needed at all",
      ],
      correct: 0,
    },
    reteach:
      "Before launching a project, walk through your planner with two questions per step: 'What tools must sit on my table?' and 'How many minutes will this really take?' Whenever you feel unsure, draw a bold '?' instead of pretending to know! Test one small piece—one comic panel, one mounted card, or one stack of ten books—multiply cleanly, and update your planner before diving in.",
    transfer: {
      setting: "School book-swap booth",
      prompt:
        "Sorting 40 donated books by genre for a school swap, Devon writes '10 min?, 2 bins?' After timing a quick trial—sorting 10 books took 5 minutes and filled half a bin—what updated resource totals realistically cover all 40 books?",
      choices: [
        "10 minutes and 1 bin to sort all 40 donated genre books together",
        "20 minutes (4 × 5 min) and 2 full bins, plus a spare bin for overflow",
        "40 minutes and 8 full bins because each 10-book stack took 10 minutes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Maya plans a four-panel biography comic: Step 1 Outline (15 min, notebook), Step 2 Pencil panels (? min, ruler + pencil), Step 3 Ink and color (25 min, markers). A trial shows penciling 1 panel takes 8 minutes. How should she revise Step 2 in her planner?",
      choices: [
        "Leave the '?' flag unchanged so Step 2 stays open-ended on project day",
        "Change Step 2 from '?' to 8 minutes total for penciling all four panels",
        "Change Step 2 from '?' to 32 minutes (4 × 8 min) with ruler, pencil, eraser",
      ],
      correct: 2,
      rubric: {
        what: "Estimate time and materials per project step, flag uncertain estimates, and revise mismatches using trials or records",
        notYet:
          "Leaves project steps without time/material budgets or ignores trial evidence that reveals a shortage.",
        partly:
          "Lists materials and times for familiar steps, needing a prompt to flag unfamiliar items or scale up from a mini-trial.",
        yes: "Budgets realistic durations and materials per step, marks uncertain estimates clearly, and updates resource mismatches using trial or prior data.",
      },
    },
  },

  "aivo.executive-function.5.hard-part-first": {
    materials:
      "task-difficulty highlighter, Starting-Order Comparison Card (Hard-Substep-First vs. Warm-Up-First), and support menu",
    teach:
      "When a multi-part assignment mixes easy jobs (like coloring a border) with one demanding section (like analyzing data), starting with the easiest part every time can leave the hardest work waiting when your brain feels tired. Making a deliberate start on a demanding part does NOT mean forcing a painful marathon—it means picking one feasible small substep of the tough section, pairing it with a helpful support tool, trying an agreed short work period with breaks, and comparing how that order works for you.",
    guided: {
      prompt:
        "A history project includes coloring the map edge (light), lettering the banner (light), and explaining three causes of a historical migration (demanding). How can Jordan make a deliberate, manageable start on the demanding part?",
      choices: [
        "Color the entire map edge for thirty minutes and save all three causes for last",
        "Write all three cause paragraphs nonstop with zero supports or planned breaks",
        "Open the graphic organizer, start just Cause 1 in an agreed short block, then break",
      ],
      correct: 2,
      hint: "Shrink the demanding section to one doable first substep paired with a support tool and planned break.",
    },
    practice: {
      prompt:
        "Why can beginning with one small, supported piece of a demanding section while your energy is fresh help many learners compare strategies effectively?",
      choices: [
        "One clear substep early uses fresh energy, leaving lighter tasks for wind-down",
        "Classroom rules forbid starting any multi-part project with warm-up steps",
        "Starting on the toughest section cuts the total required facts in half",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each deliberate hard-part-first planning move to how it keeps the start supportive.",
      pairs: [
        [
          "Narrowing a heavy essay down to just Fact 1",
          "Turns a daunting block into one concrete entry step",
        ],
        [
          "Setting out a worked example or sentence-starter card",
          "Provides immediate scaffolding on the tough piece",
        ],
        [
          "Choosing an agreed work span paired with a stretch break",
          "Protects comfort instead of demanding endurance",
        ],
        [
          "Comparing how hard-first felt versus warm-up-first",
          "Helps you learn which starting order fits your brain",
        ],
      ],
    },
    check: {
      prompt:
        "On Tuesday, Sam trialed starting with his hardest math word problem first using a diagram card and a brief break plan. On Wednesday, he saved the hardest problem for last when he felt drained. What makes comparing both days so valuable?",
      choices: [
        "It proves every single student must lock into Tuesday's order permanently",
        "Comparing energy and clarity across both days guides which order fits best",
        "It shows Wednesday's work does not count because he used a different order",
      ],
      correct: 1,
    },
    reteach:
      "Think of a demanding section like opening a tight jar lid: you do not have to empty the whole jar in one breath—you just loosen the lid while your hands are fresh! Choose one tiny 'lid-loosening' substep (like jotting two bullet facts or mapping one equation), set out one support tool, pick a comfortable work-and-break rhythm, and reflect afterward on how it compared to saving the tough part for last.",
    transfer: {
      setting: "Science fair board write-up",
      prompt:
        "Preparing a four-section science fair display where 'Data Analysis' feels hardest and 'Mounting headings' feels easiest. Which plan demonstrates a feasible hard-part-first trial?",
      choices: [
        "Glue every decorative title banner and border strip first until bedtime",
        "Push through all of Data Analysis and Conclusion without notes or a break",
        "Use a sentence frame to compare Trial 1 and Trial 3 first, then take a break",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Facing a three-part reading packet—vocabulary match (easy), two short recall lines (medium), and a compare-and-contrast paragraph (demanding)—Elena wants to trial a deliberate start on the demanding part. Which plan demonstrates the strategy well?",
      choices: [
        "Use a Venn diagram to draft two comparison bullets with a break, then compare orders",
        "Complete vocabulary and recall first so she can postpone looking at the paragraph",
        "Skip the Venn diagram and stay seated nonstop until the entire reading packet ends",
      ],
      correct: 0,
      rubric: {
        what: "Choose a feasible substep and support for a demanding task portion and compare starting orders",
        notYet:
          "Avoids the demanding portion repeatedly or attempts the entire tough block unassisted without breaks until stalled.",
        partly:
          "Identifies the demanding section and begins a small substep when an adult provides the support tool, needing help comparing orders afterward.",
        yes: "Selects a manageable first substep and support for a demanding part, trials it within a learner-agreed work-and-break plan, and compares it against another starting order.",
      },
    },
  },

  "aivo.executive-function.5.predict-then-compare": {
    materials:
      "accessible practice rubric, Predict-vs-Feedback comparison chart, and highlighter for evidence links",
    teach:
      "Before reading teacher or peer rubric feedback on a practice task, predicting your own score against each rubric criterion trains sharp self-monitoring! When feedback arrives, compare your prediction with the actual criterion notes side by side. Both accurate matches and mismatches are pure information—never judgments about character or 'overconfidence'—showing which rubric expectations you already read accurately and which detail needs closer inspection.",
    guided: {
      prompt:
        "A paragraph rubric gives 1 point each for: Clear Claim, Two Direct Text Quotes, and Concluding Sentence (3 points total). Priya predicted 3/3; criterion feedback returned 2/3 because she paraphrased facts instead of quoting exact lines. How does evidence explain the comparison?",
      choices: [
        "Claim and conclusion matched; criterion 2 needed direct quotes, not paraphrases",
        "Her 3/3 guess proves overconfidence, so she should always predict 0/3 next time",
        "The criterion feedback miscalculated her total because her paraphrases were neat",
      ],
      correct: 0,
      hint: "Name both what her prediction read accurately AND the exact rubric wording that caused the 1-point gap.",
    },
    practice: {
      prompt:
        "On a four-problem fractions check, Marcus predicted 2/4 because Problem 4 looked unfamiliar, yet criterion feedback scored 3/4 (Problems 1, 2, and 3 were solid; only simplifying Problem 4 remained). What does comparing 2/4 and 3/4 show him?",
      choices: [
        "He should quit predicting scores because guessing low offers zero useful insight",
        "He accurately spotted Problem 4's gap and saw evidence Problem 3 is already solid",
        "He missed two of the four fraction items even though feedback recorded 3/4",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each prediction-versus-feedback comparison to the evidence-based takeaway.",
      pairs: [
        [
          "Predicted 'Met' on diagram labels; feedback confirmed all 4 labels",
          "Accurate match backed by visible evidence",
        ],
        [
          "Predicted 'Met' on units; feedback noted missing 'cm' on two rows",
          "Mismatch pointing to a specific detail to inspect next time",
        ],
        [
          "Predicted 'Not Yet' on claim; feedback scored 'Met' with strong reason",
          "Underestimate revealing a skill stronger than guessed",
        ],
        [
          "Labeling a score gap as a personal flaw instead of checking rubric words",
          "Unhelpful label; look back at the criterion evidence instead",
        ],
      ],
    },
    check: {
      prompt:
        "A coding animation rubric has three 1-point checks: (1) Sprite moves on click, (2) Sound plays at edge, (3) Resets to start. Devon predicted 2/3 (doubting sound). Feedback returned 2/3—click-move and sound worked, while reset stayed stuck at the edge. Which comparison reads both details accurately?",
      choices: [
        "Because 2/3 matches 2/3, his prediction lined up with every single criterion",
        "Because reset did not move, none of his prediction evidence holds any value",
        "His 2/3 total matched, yet sound actually worked while reset needs repair",
      ],
      correct: 2,
    },
    reteach:
      "Treat predicting and comparing like checking a weather forecast against the real sky! Look at each rubric line—not just the grand total—and ask two calm questions: 'Where did my eyes match the feedback?' and 'Where did a criterion surprise me?' Keeping the focus on visible rubric details (never calling yourself 'too cocky' or 'too unsure') makes your self-checks sharper every single week.",
    transfer: {
      setting: "Presentation slide rehearsal",
      prompt:
        "Rehearsing a book talk against a 3-point rubric (Readable slide labels, Steady slide pacing, Answered 1 question), Hana predicted 2/3 because slide 3's map text looked tiny. Peer rubric feedback also gave 2/3, praising pacing and Q&A while flagging tiny labels on slide 3. What does this aligned evidence guide her to do?",
      choices: [
        "Enlarge slide 3's map labels while keeping her solid pacing and Q&A plan",
        "Rework her slide pacing from scratch even though both agreed it met criteria",
        "Remove slide 3 completely so the audience never sees any map text at all",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a three-criterion persuasive letter (Audience greeting, Two distinct reasons, Polite closing), Leo predicted 3/3. Criterion feedback scored 2/3: greeting and closing met expectations, while Reason 2 restated Reason 1 in different words. Which explanation links the gap neutrally to rubric evidence?",
      choices: [
        "Leo guessed too boldly and needs to lower his confidence on writing assignments",
        "Greeting and closing matched; the gap shows he needs a second distinct reason",
        "The rubric only graded greetings and closings, so reasons did not affect 2/3",
      ],
      correct: 1,
      rubric: {
        what: "Predict results against rubric criteria, compare with feedback, and explain matches and gaps with evidence",
        notYet:
          "Guesses a total score without consulting rubric criteria or treats a mismatch as a personal trait instead of checking evidence.",
        partly:
          "Compares predicted and actual totals accurately, needing a prompt to identify both an accurate criterion match and the specific evidence behind a mismatch.",
        yes: "Uses rubric criteria to predict results, neutrally compares predictions against feedback, and cites concrete evidence for both aligned judgments and mismatches.",
      },
    },
  },

  "aivo.executive-function.5.restate-other-view": {
    materials:
      "Disagreement Discussion Frame ('So your point is… because… Did I get that right? My view is…') and AAC/text response cards",
    teach:
      "During a classroom disagreement, jumping straight into your own argument makes both sides feel unheard—and you might even argue against a point the other person never made! Fairly restating another person's main point AND their reason first, asking whether you got it right, and only then sharing your own view builds clear, respectful communication. Restating fairly never requires you to agree or change your mind—it simply shows you understood accurately via speech, text, sign, or AAC.",
    guided: {
      prompt:
        "Your lab partner says: 'I think we should present our wetland project as a poster instead of a skit because classmates can read our food-web labels up close.' You still prefer a skit. Which response fairly restates their view and invites a check before replying?",
      choices: [
        "'No way, posters are way too quiet—classmates always enjoy watching skits much more than reading.'",
        "'You want a poster so labels stay readable up close—right? I like a skit, maybe with large label cards.'",
        "'Okay, I completely agree with your poster idea and will drop my skit idea right now without discussing it.'",
      ],
      correct: 1,
      hint: "Capture both their choice (poster) and their reason (close-up readable labels), ask to confirm, and then calmly share your view.",
    },
    practice: {
      prompt:
        "In a class discussion about scheduling longer library time versus longer outdoor recess, Alex argues: 'Extra library time helps students who need quiet space to finish research.' Which response follows the restate-confirm-reply routine without forcing agreement?",
      choices: [
        "'You just dislike going outdoors for recess, which feels unfair to everybody who likes active play.'",
        "'Quiet research time sounds really smart, so I guess we should trade away outdoor recess every day.'",
        "'You think extra library time gives researchers quiet space—right? For me, outdoor breaks help focus.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stage of the restate-before-reply routine to its exact purpose.",
      pairs: [
        [
          "Restate the other person's main point plus their reason",
          "Shows you accurately heard both what and why",
        ],
        [
          "Ask 'Did I capture your view accurately?'",
          "Invites quick correction before replying",
        ],
        [
          "Update your summary if they clarify a detail",
          "Prevents replying to a misunderstood claim",
        ],
        [
          "Offer your own viewpoint or compromise calmly",
          "Shares your position without needing to agree",
        ],
      ],
    },
    check: {
      prompt:
        "A teammate says: 'Let's test our cardboard bridge with nickels instead of steel washers because nickels are already sitting at our table.' Which reply uses speech, sign, text, or AAC to restate fairly, check accuracy, and then share a different view?",
      choices: [
        "'You want nickels since they are right here—right? Could we check washers too for steadier stacks?'",
        "'We definitely cannot use coins because they slide off bridges—let's walk over and get washers now.'",
        "'Sure, nickels are the perfect choice for our bridge and I have no other questions or ideas to share.'",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-Beat Bridge in any disagreement—whether speaking, signing, typing, or tapping AAC tiles: Beat 1 = 'Your point + your reason' ('You want X because Y'). Beat 2 = 'Accuracy check' ('Did I get that right?'). Beat 3 = 'My view' ('My perspective is…'). Remember: accurately representing someone else's view shows strong flexible thinking even when you still disagree!",
    transfer: {
      setting: "Student council book-fair vote",
      prompt:
        "Two fifth-grade committees disagree on using book-fair funds: Committee A wants graphic novels because they draw in hesitant readers; Committee B wants science reference guides for class research. How should Committee B open its written reply fairly?",
      choices: [
        "'Graphic novels are only light cartoons—our library clearly needs serious science guides instead of comics.'",
        "'You favor graphic novels to welcome more readers—correct us if needed. We value science guides for research.'",
        "'We forgot which book category your group picked earlier, so here is our committee's list of science guides.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Building a cardboard robot arm, Maya favors wide tape for hinge strength while Tariq says: 'Thin tape strips are better because wide tape adds extra weight and makes the arm sag.' Maya still wants wide tape at the hinge. Which response completes every step of the routine?",
      choices: [
        "'Wide tape barely weighs anything at all, Tariq—let's just wrap the whole cardboard arm in wide tape now.'",
        "'Fine, you are completely right that thin tape works everywhere, so I will drop my wide-tape hinge idea.'",
        "'You want thin tape so extra weight won't sag the arm—right? What if we try wide tape only at the hinge?'",
      ],
      correct: 2,
      rubric: {
        what: "Restate another viewpoint with its reason accurately, invite correction, and then share a reply",
        notYet:
          "Interrupts or replies directly without representing the other person's point or mischaracterizes their reason.",
        partly:
          "Restates the other person's conclusion fairly, needing a cue to include their reason or invite confirmation before replying.",
        yes: "Accurately restates the other viewpoint with its reason via accessible mode, invites correction first, and then offers a respectful reply without forced agreement.",
      },
    },
  },

  "aivo.executive-function.5.revise-mid-task": {
    materials:
      "Mid-Task Update Card (New Evidence -> Affected Step -> Revised Plan) and in-progress sample tasks",
    teach:
      "When fresh, verified information arrives halfway through a project and contradicts an earlier assumption, pushing ahead with the old plan just locks an error into your finished work. Flexible thinkers pause, inspect the new evidence, pinpoint exactly which step is affected, and revise their approach before continuing—keeping a clear link between the evidence and the change.",
    guided: {
      prompt:
        "Halfway through shading a classroom can-drive bar graph using a scale of 2 (topping out at 16), the teacher posts an updated tally showing Friday's class brought in 28 cans instead of 12. Which step is affected, and what mid-task revision fits?",
      choices: [
        "Shade Friday's column right up to 16 anyway and write 'extra cans' along the margin",
        "Keep the 0-to-16 axis untouched and leave Friday's column blank so it stays tidy",
        "Change the vertical scale to count by 4s up to 32 before finishing the graph",
      ],
      correct: 2,
      hint: "Identify which piece of the graph breaks when 28 replaces 12, and update that element before drawing further.",
    },
    practice: {
      prompt:
        "Designing a paper-airplane distance test assuming indoor calm air, rain clears and the class moves outside where a steady wind blows west to east across the field. How does this new evidence revise the test mid-task?",
      choices: [
        "Note the wind and launch every plane in the same direction for a fair test",
        "Ignore the wind outdoors and launch half into the wind and half with the wind",
        "Keep the printed 'Indoor Calm Air' title on the sheet so nothing needs editing",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each piece of contradicting mid-task evidence to the revision it directly requires.",
      pairs: [
        [
          "Recipe expects 2 cups of oats, yet only 1 cup remains",
          "Halve every remaining ingredient measurement",
        ],
        [
          "Updated rule: display must stand upright, not lie flat",
          "Switch from thin paper to rigid cardboard backing",
        ],
        [
          "Corrected map key reads 1 inch = 50 miles instead of 10",
          "Recalculate all route distances using 50 miles per inch",
        ],
        [
          "Verified field guide proves the animal hunts at night",
          "Update the daytime-hunting paragraph before illustrating",
        ],
      ],
    },
    check: {
      prompt:
        "Halfway through drafting an animal report assuming all desert lizards eat plants, Owen reads a verified science encyclopedia entry proving horned lizards eat ants almost exclusively. Why revise the diet section right now instead of finishing as originally planned?",
      choices: [
        "Because switching the entire report to rainforest frogs is simpler than editing one section",
        "Because fixing the diet now stops later food-web parts from building on an error",
        "Because verified encyclopedia facts only get checked after a final booklet is bound",
      ],
      correct: 1,
    },
    reteach:
      "Changing course mid-task is not wasting work—it is rescuing your project with smarter evidence! Run a quick three-question Pivot Check whenever new facts arrive: (1) What new evidence did I just learn? (2) Which specific step or assumption does it break? (3) What exact update fixes it before I build further? Saving the parts that still fit while fixing the affected step keeps your project accurate.",
    transfer: {
      setting: "Class craft-kit order",
      prompt:
        "Planning to buy 24 craft kits at $2 each ($48) inside a strict $50 class budget, Priya is halfway through the order form when the updated catalog lists the price at $3 per kit (24 kits would now cost $72). What mid-task revision connects directly to the $3 price?",
      choices: [
        "Send in the 24-kit order form anyway and hope the $50 class budget covers $72",
        "Cross off the $50 budget limit line on the order sheet so the total looks clean",
        "Recalculate to 16 kits ($48) or revisit the supply choice before submitting",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Halfway through folding a three-column brochure on national parks, Sam reads a newly posted rubric update: 'Project must display a four-panel historical timeline.' Which action clearly links the new evidence to a mid-task revision?",
      choices: [
        "Pause gluing, switch to a four-panel fold for the rubric timeline, and move notes over",
        "Glue every paragraph onto the three-column sheet since its creases are already folded",
        "Squeeze two extra timeline boxes onto the back flap without checking the rubric rules",
      ],
      correct: 0,
      rubric: {
        what: "Inspect contradicting mid-task evidence, identify the affected step, and revise the approach before continuing",
        notYet:
          "Continues executing an invalidated plan despite contradicting evidence or abandons the entire task without isolating the affected step.",
        partly:
          "Recognizes the new evidence contradicts an assumption when pointed out, needing support to adjust the affected step before proceeding.",
        yes: "Evaluates new mid-task evidence independently, isolates the affected step, revises the plan before building further, and states the evidence-to-change link.",
      },
    },
  },

  "aivo.executive-function.5.set-up-unit-system": {
    materials:
      "new-unit binder divider pack or digital unit folder template, section label strips, and unit handouts across sessions",
    teach:
      "When a multi-week unit begins, setting up dedicated, clearly labeled sections on Day 1—either paper binder tabs or digital subfolders—gives every note, chart, and study sheet an instant home from the start. Maintaining that unit structure across sessions lets you pull any past handout right when needed, and checking whether a new handout fits your existing tabs tells you when to add a fresh label.",
    guided: {
      prompt:
        "Starting a four-week Science unit on Ecosystems that will involve vocabulary lists, weekly lab data tables, and quiz reviews, which Day 1 setup keeps every sheet organized through the whole unit?",
      choices: [
        "Set up an Ecosystems section with Vocabulary, Lab Data, and Quiz Review tabs",
        "Tuck every Ecosystems handout loose inside the front backpack pocket until test day",
        "File Ecosystems worksheets between old Math warm-ups and finished Art drawings",
      ],
      correct: 0,
      hint: "Give the new unit one parent home plus clear sub-sections matching the kinds of work the unit produces.",
    },
    practice: {
      prompt:
        "Two weeks into a Fractions and Decimals unit with folders named Homework and Quizzes, the teacher hands out a laminated Word-Problem Strategy Guide that does not fit neatly in either folder. How do you keep the unit system working cleanly?",
      choices: [
        "Leave the laminated strategy card loose on the bottom of your desk all month",
        "Add a labeled Reference Guides subfolder or sleeve inside the Fractions unit",
        "Delete the Homework folder and combine every math sheet into one unlabeled stack",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each handout from a new Space unit to the labeled unit sub-section where it stays retrievable.",
      pairs: [
        ["Orbit and rotation glossary page", "Unit: Space / Vocabulary"],
        [
          "Planet-distance measurement table",
          "Unit: Space / Lab Data",
        ],
        [
          "Returned moon-phases practice check",
          "Unit: Space / Quizzes & Feedback",
        ],
        [
          "Planet-model rubric and step timeline",
          "Unit: Space / Project Plans",
        ],
      ],
    },
    check: {
      prompt:
        "In Week 3 of a Colonial History unit, your group needs the Day 4 trade-routes map to finish a comparison chart. Why does maintaining labeled unit sub-sections across every session pay off at this moment?",
      choices: [
        "Because Day 4 maps automatically reappear on the classroom board during Week 3",
        "Because dividing a binder into tabs guarantees fewer worksheets get handed out",
        "Because filing each sheet into its unit tab lets you pull the Day 4 map directly",
      ],
      correct: 2,
    },
    reteach:
      "Think of a new unit like moving into a clean desk with labeled drawers! On Day 1, build the main unit label (such as 'Unit 4: Weather') and 3 to 4 simple sub-sections (like Notes, Data, Review). After every class, drop new pages straight into their matching drawer—and if an unexpected handout has no obvious drawer, take ten seconds to label one so nothing becomes a stray orphan sheet.",
    transfer: {
      setting: "Digital game-design unit",
      prompt:
        "Launching a five-week Coding unit on Game Design that creates sprite images, playtest feedback notes, and saved code backups, which digital folder structure sets up the unit cleanly?",
      choices: [
        "Unit_GameDesign with subfolders Sprites, PlaytestNotes, and CodeVersions",
        "Drop every sprite image, note file, and backup straight onto the main Desktop",
        "Store all game-design project assets inside last month's SocialStudies folder",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the launch of a Weather and Climate unit, Nora labels tabs for Notes, Charts, and Assessments. In Session 3, she receives a barometer measurement table and a cloud-identification photo guide. How should she file both and verify her system?",
      choices: [
        "Clip both sheets behind Assessments simply because Session 3 is the third week",
        "File the barometer table under Charts, the cloud guide under Notes (or Guides), and check future fits",
        "Leave both sheets slid loosely inside the textbook cover until the final unit test arrives",
      ],
      correct: 1,
      rubric: {
        what: "Create and maintain labeled paper or digital sections for a new unit and file/retrieve items accurately",
        notYet:
          "Keeps new-unit handouts unfiled or mixed across unrelated subjects without dedicated labeled sections.",
        partly:
          "Sets up labeled unit sections at launch with guidance, needing a reminder to file items across sessions or add a home for a new material type.",
        yes: "Establishes clear paper or digital unit sub-sections at launch, files materials consistently across sessions, retrieves requested items cleanly, and adapts sections when new item types arrive.",
      },
    },
  },

  "aivo.executive-function.5.speed-note-system": {
    materials:
      "personal Symbol & Abbreviation Key card, numbered note pad, audio pause/replay control, and reconstruction check box",
    stimulus:
      "Sample Symbol Key:  # = number/count  |  -> = put/move into  |  * = check/verify  |  ? = ask/question  |  w/ = with  |  p. = page  |  diag = diagram",
    teach:
      "Using a short, personal key of abbreviations and symbols lets you capture multi-step instructions compactly without writing out long sentences—and note-taking here is never scored for speed (pausing or replaying is always welcome). The true test of any compact note system is clarity: can you reconstruct every single required action accurately afterward, and revise any symbol that turns out to be ambiguous?",
    guided: {
      prompt:
        "Using the sample symbol key, the directions say: 'Open page 64, draw a diagram with a partner, check three labels, and place the sheet into the blue tray.' Which compact note preserves all four required actions clearly?",
      choices: [
        "1. Open p. 64 in textbook  2. Put paper into blue tray on table",
        "1. p. 64  2. diag w/ partner  3. * 3 labels  4. sheet -> blue tray",
        "1. * p. 64 diagram  2. ? partner about labels  3. # blue trays",
      ],
      correct: 1,
      hint: "Verify each symbol against the key: p. for page, diag w/ for diagram with, * for check, and -> for move into.",
    },
    practice: {
      prompt:
        "Reconstructing his compact note ('1. p. 19  2. c 4 words  3. -> bin'), Omar realizes 'c' is ambiguous—it could mean 'circle,' 'copy,' or 'count.' How should he improve his personal key?",
      choices: [
        "Keep 'c' in his key and guess whichever verb feels likeliest during work time",
        "Drop abbreviations altogether and write complete paragraph sentences for every step",
        "Replace 'c' with distinct codes—'circ,' 'cpy,' and '#'—and update Step 2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each compact symbol note to the full required action it reconstructs.",
      pairs: [
        ["p. 82  * 2 facts", "Open page 82 and verify two facts"],
        [
          "draft -> folder w/ rubric",
          "Place the draft into the folder with the rubric",
        ],
        ["diag + # 5 parts", "Draw a diagram and count five parts"],
        ["? partner before ink", "Ask your partner before tracing in ink"],
      ],
    },
    check: {
      prompt:
        "Why is testing your compact notes by reading back every required action afterward—and pausing to revise fuzzy marks—the most important rule of building a symbol system?",
      choices: [
        "Because compact notes only help if every symbol decodes back to the exact step",
        "Because abbreviation keys work best when only invented freshly during each task",
        "Because every fifth grader must memorize the exact same teacher-assigned code list",
      ],
      correct: 0,
    },
    reteach:
      "Build your personal note key like road signs: a tiny pool of 6 to 8 unmistakable marks that ALWAYS mean the same thing! Keep your key card taped to your binder margin while practicing, pause instructions whenever you want, and always read your finished shorthand back once. If two words share the same single letter (like 'read' and 'rewrite'), give each its own unmistakable code ('rd' vs. 'rw').",
    transfer: {
      setting: "Science museum field trip",
      prompt:
        "Before exploring a fossil hall, Mia uses her personal key (sk = sketch, obs = observation, w/ = with, # = count) to capture the guide's steps: '1. sk fossil  2. # 3 teeth  3. 2 obs w/ buddy.' Reconstructing her compact record, what are her three required actions?",
      choices: [
        "Skip the fossil display, read three wall placards, and locate two class buddies",
        "Sketch a fossil, count three teeth, and record two observations with her buddy",
        "Sketch three class buddies standing beside two large dinosaur fossils",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Noah jots '1. r p. 40  2. r 2 sentences  3. -> tray' using 'r' to stand for 'read' in Step 1 and 'rewrite' in Step 2, leaving him unsure which action belongs where. Which key revision repairs the ambiguity cleanly?",
      choices: [
        "Cross out Step 2 completely so the letter 'r' appears only once on the notepad",
        "Keep 'r' for both verbs in his key and draw two lines underneath Step 2",
        "Set 'rd = read' and 'rw = rewrite,' updating to '1. rd p. 40  2. rw 2 sent  3. -> tray'",
      ],
      correct: 2,
      rubric: {
        what: "Create and use an unambiguous abbreviation/symbol key to record and accurately reconstruct instructions",
        notYet:
          "Uses inconsistent or invented-on-the-fly abbreviations that cannot be reconstructed into the required actions.",
        partly:
          "Captures most steps using a personal key and reconstructs them with one cue to clarify an ambiguous mark.",
        yes: "Maintains a clear symbol/abbreviation key, records every required action accurately (with pausing permitted), reconstructs all steps, and revises ambiguous marks.",
      },
    },
  },

  "aivo.executive-function.5.track-borrowed-items": {
    materials:
      "Borrowed-Items Log Card (Item / Location / Return Condition & Due Date / Pack Reminder / Status) and mock equipment tags",
    teach:
      "Library books, classroom calculators, chargers, and team gear easily vanish under a bed or stay in the wrong bag when tracked purely by memory. A simple Borrowed-Items List stores four practical facts—what you borrowed, where it sits right now, its return condition and due date, and a pack-up reminder—without storing private account numbers. Updating each row to 'Returned' right after handing an item back keeps overdue or missing gear immediately visible.",
    guided: {
      prompt:
        "Maya borrows classroom calculator #12 to finish math graphs at home; it must return Friday inside its protective slide cover. Which tracker row captures all four helpful details?",
      choices: [
        "Classroom calculator — remember to bring back sometime later next week",
        "Calculator #12 | Sitting on my home bedroom desk beside math notebook",
        "Calculator #12 | Home desk | Fri in cover | Pack Thu night | Open",
      ],
      correct: 2,
      hint: "Check that the row records item, current spot, return condition plus due date, and a pack-up cue.",
    },
    practice: {
      prompt:
        "Checking his mock borrow log on Thursday morning, Devon sees three rows: (1) Library novel — Due Fri, in backpack, Open; (2) Loaner charger — Due Wed, bedroom outlet, Open; (3) Plastic protractor — Due Tue, Returned Tue. Which item is overdue and what action resolves it?",
      choices: [
        "Loaner charger (due Wed) is overdue; pack, return to cart, and mark Returned",
        "Plastic protractor needs to be found in his bedroom and turned in again today",
        "Library novel is already overdue today because Thursday comes right after Friday",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each column of a Borrowed-Items Tracker to the problem it prevents.",
      pairs: [
        [
          "Current location note",
          "Prevents forgetting which room or bag holds the item",
        ],
        [
          "Return condition (such as 'in sleeve' or 'with cap')",
          "Reminds you to bring back every accessory piece",
        ],
        [
          "Night-before pack-up reminder",
          "Gets the item into your bag before morning departure",
        ],
        [
          "Updating status to 'Returned' with date",
          "Confirms the item is back so you stop searching for it",
        ],
      ],
    },
    check: {
      prompt:
        "Right after sliding a borrowed library atlas into the library return slot on Wednesday, why should Elena update her tracker row to 'Returned Wed' immediately instead of leaving it blank?",
      choices: [
        "Because the library scanner cannot check in atlases without seeing her personal log",
        "So her list stays accurate and she won't hunt home shelves for a returned book",
        "Because writing 'Returned Wed' erases the library due date from school records",
      ],
      correct: 1,
    },
    reteach:
      "Keep one dedicated 'On Loan' card clipped inside your planner or tablet! Every time an item belongs to someone else—school, library, teacher, or friend—add one quick row before walking away: Item, Spot, Condition + Due Date, and Night-Before Cue. Glance at the Open rows twice a week to spot anything overdue, and cross each row off with 'Returned + Date' the moment you hand it back!",
    transfer: {
      setting: "Youth soccer gear loan",
      prompt:
        "Borrowing a team cone set and goalie gloves for weekend drills—due back at Monday's 4:00 PM practice dry and zipped in their mesh bag—which tracker entry and follow-through cover every detail?",
      choices: [
        "Write 'Soccer practice gear' on a scrap flyer and leave damp gloves in the car trunk",
        "Log the goalie gloves on Monday morning and skip tracking the cone set completely",
        "Log 'Cones + gloves | Garage hook | Dry in mesh bag, Mon 4 PM | Sun cue,' then mark Returned",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspecting a classroom borrow log on Monday morning: Row 1 Hand lens (due last Fri — Returned Fri), Row 2 Fraction-tile kit (due last Thu, shelf at home — Open), Row 3 Headphones #4 (due this Wed, desk cubby — Open). Which item needs immediate follow-up, and how do you close the loop?",
      choices: [
        "Fraction-tile kit (due Thu) is overdue; check all tiles, return it, mark Returned",
        "Headphones #4 are overdue right now and must be placed into the lost-and-found bin",
        "The hand lens is missing from class because it sits in Row 1 at the top of the card",
      ],
      correct: 0,
      rubric: {
        what: "Maintain a borrowed-items log with location, condition/date, reminder, status updates, and overdue checks",
        notYet:
          "Tracks borrowed items only in memory or omits due dates, return conditions, and status updates.",
        partly:
          "Records borrowed items with due dates and spots an overdue row when cued, needing a reminder to include location/condition or mark returns.",
        yes: "Logs mock borrowed items with location, condition/due date, and pack reminder, updates returned items promptly, and identifies overdue or missing gear accurately.",
      },
    },
  },

  "aivo.executive-function.5.track-two-streams": {
    materials:
      "Two-Stream Game Board (left column: sliding Turn-Order Clip; right column: Score Tally Table) and accessible game tokens",
    teach:
      "Many upper-elementary games and team tasks ask you to follow two distinct streams of information at the same time—such as whose turn is next AND each player's current score. Trying to juggle both streams purely inside working memory invites mix-ups! Separating them onto two visible trackers (for instance, a sliding clip along a player-order strip on the left and a score tally on the right) lets you update the right record cleanly after every turn and catch any mismatch immediately.",
    guided: {
      prompt:
        "In a three-player quiz game (Turn order: Ada -> Ben -> Cho), the left strip holds the Turn Clip on Ben, and the right table reads: Ada 4, Ben 3, Cho 5. Ben answers a 2-point question correctly and finishes his turn. How should both streams update?",
      choices: [
        "Set Ben's score to 5 (3 + 2) on the right AND slide the Turn Clip to Cho",
        "Set Ben's score to 5 on the right table while keeping the Turn Clip parked on Ben",
        "Slide the Turn Clip backward to Ada and add 2 bonus points onto Cho's score row",
      ],
      correct: 0,
      hint: "Update Ben's points in the score stream first, then advance the turn-order stream to the player right after Ben.",
    },
    practice: {
      prompt:
        "During a four-player trivia board game, Leo tries holding both everyone's point totals and the turn rotation purely in his head, and repeatedly forgets whose turn comes next after tallying points. What setup solves this cleanly?",
      choices: [
        "Stop tracking game points completely so players only follow turn order aloud",
        "Use two visible tools—a turn-order clip strip plus a separate score tally table",
        "Ask players to shout out their best memory guesses whenever order gets mixed up",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-stream game event to the exact tracker action it calls for.",
      pairs: [
        [
          "Player 2 earns 3 bonus points mid-turn",
          "Update Player 2's row in the Score table only",
        ],
        [
          "Player 2 finishes rolling and ends their turn",
          "Slide the Turn-Order clip to Player 3",
        ],
        [
          "Score sheet says 8, yet 2 + 3 + 2 tokens sit on the mat",
          "Pause and resolve the score mismatch (7 vs. 8)",
        ],
        [
          "Turn clip jumped straight from Player 1 to Player 3",
          "Pause and slide the clip back to Player 2",
        ],
      ],
    },
    check: {
      prompt:
        "Turn order is Mia -> Sam -> Kai. Sam just completed a turn and earned 3 points (prior scores: Mia 5, Sam 6, Kai 4), so the Turn Clip moved to Kai—yet someone accidentally added Sam's 3 points onto Kai's row (showing Kai 7, Sam 6). Which fix resolves the mismatch cleanly?",
      choices: [
        "Keep Kai at 7 points and slide the Turn Clip back to Mia to even out the board",
        "Add 3 bonus points to Mia and Sam as well so every player's tally moves up together",
        "Restore Kai to 4, update Sam to 9 (6 + 3), and keep the Turn Clip on Kai",
      ],
      correct: 2,
    },
    reteach:
      "Give each stream its own separate lane on your desk! Put Stream 1 (Turn Order) on the left with a movable clip, token, or highlighted name, and put Stream 2 (Score or Count) on the right with tally marks or chips. After every event, follow the same two-step rhythm: 'Update points on the right, slide turn clip on the left.' If either side looks out of sync, pause calmly and check the two lanes one at a time!",
    transfer: {
      setting: "Science lab partner rotation",
      prompt:
        "Running a six-trial ramp investigation, a three-student lab team tracks two distinct streams: Recorder Order (Elena -> Noah -> Priya) and Completed Trials (target: 6). Elena just recorded Trial 3 cleanly. How should both trackers update?",
      choices: [
        "Set Completed Trials to 3 (next: Trial 4) AND slide the recorder magnet to Noah",
        "Slide the recorder magnet straight to Priya while leaving Completed Trials at 2",
        "Jump Completed Trials straight to 6 and leave the recorder magnet parked on Elena",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Trivia rotation is Team Red -> Team Blue -> Team Gold. Previous scores: Red 6, Blue 8, Gold 7. After Team Blue answers a 2-point question, the scorekeeper accurately updates Blue to 10 (8 + 2) but forgets to move the turn token off Team Blue. What mismatch occurred, and how do you resolve it?",
      choices: [
        "Both streams drifted off track; reset Blue back to 8 and skip over Team Gold",
        "Score updated accurately (Blue 10), while turn stalled; move token to Team Gold",
        "Add 2 points to Team Gold and allow Team Blue to take a second turn back-to-back",
      ],
      correct: 1,
      rubric: {
        what: "Maintain two distinct task streams with chosen trackers, update accurately, and resolve mismatches",
        notYet:
          "Attempts unsupported mental juggling or confuses score updates with turn-order advances.",
        partly:
          "Maintains one stream accurately on a tracker while needing a reminder to update the second stream or check a deliberate mismatch.",
        yes: "Uses separate accessible trackers for both streams (such as score and turn order), updates the right record after each event, and calmly resolves a mismatch.",
      },
    },
  },
};
