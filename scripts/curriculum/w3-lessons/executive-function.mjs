/**
 * K12-9 Wave 3 skill lessons: Executive Function (Grades 6–8, Compass).
 *
 * Covers all 38 Grade 6, Grade 7, and Grade 8 executive-function skills with
 * teen-respectful, neurodiversity-affirming instruction on multi-class planner
 * systems, backwards project scheduling, estimate calibration, digital and
 * physical organization, working-memory capture, comprehension monitoring,
 * flexible thinking, task initiation, energy pacing, and self-advocacy
 * (never punitive, never speed-scored, honoring AAC, sign, voice, text, and
 * assistive tools equally).
 */

export const lessons = {
  // ===========================================================================
  // GRADE 6 (12 skills)
  // Key balance: { 0: 20, 1: 20, 2: 20 }
  // ===========================================================================

  "aivo.executive-function.6.allocate-homework-time": {
    materials:
      "written after-school time-block grid, color highlighters, assignment list with estimates, and visual break icons",
    teach:
      "Middle school brings homework from several teachers at once, so fitting everything into one afternoon takes a written plan rather than guesswork. Start by marking fixed events such as travel, snacks, chores, or practices to see your true open window. Next, place each class task into the open blocks along with short recovery breaks so your brain can reset between subjects. If the total minutes exceed your free time, prioritize work due tomorrow and move longer-term tasks to another day on your calendar.",
    guided: {
      prompt:
        "Jada has an open window from 4:15 to 6:00 (105 minutes) before family dinner. Her assignments are a 30-minute science reflection, a 25-minute math set, and a 20-minute English reading log, leaving 30 minutes for breaks and setup. Which written plan uses her window effectively?",
      choices: [
        "Schedule all three subjects in order with two short breaks and a brief pack-up buffer",
        "Schedule only the 30-minute science task and leave the other 75 minutes unplanned",
        "Stack all 75 minutes of work back to back without breaks and add an extra history project",
      ],
      correct: 0,
      hint: "Add 30 + 25 + 20 minutes to see how much room remains for short breaks inside 105 minutes.",
    },
    practice: {
      prompt:
        "Mateo has 90 open minutes from 4:00 to 5:30 after bus travel. He has a 30-minute math practice sheet, a 25-minute geography map, and a 15-minute Spanish vocabulary review—70 minutes of work total. Which afternoon schedule balances his classes and energy?",
      choices: [
        "Plan 50 minutes for math, 40 minutes for geography, and drop Spanish until tomorrow morning",
        "Place math, a 10-minute water break, geography, Spanish review, and 10 minutes to pack up",
        "Leave every subject unscheduled and work on whichever folder sits on top of his backpack",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each after-school scheduling challenge to the planning choice that solves it.",
      pairs: [
        [
          "Total homework estimates exceed tonight's open window",
          "Complete work due tomorrow first and schedule later deadlines for another day",
        ],
        [
          "Switching straight from math to writing feels draining",
          "Build a planned 10-minute snack or movement break between subjects",
        ],
        [
          "Soccer practice from 3:30 to 4:45 cuts into the afternoon",
          "Block practice and travel on the grid first before placing homework",
        ],
        [
          "Supplies and backpack always feel scattered at bedtime",
          "Reserve the last 10 minutes of the plan for packing folders and charging devices",
        ],
      ],
    },
    check: {
      prompt:
        "On Tuesday after band rehearsal, Devon has 60 minutes free before dinner. He has an algebra sheet due Wednesday (25 min), a health paragraph due Wednesday (15 min), and a history poster due Friday (45 min). How should he allocate Tuesday's 60 minutes?",
      choices: [
        "Spend the full 60 minutes on Friday's history poster and finish Wednesday's math on the morning bus",
        "Split the hour into three 20-minute blocks even if both Wednesday assignments remain partly unfinished",
        "Finish algebra and health with a short break, then spend 10 minutes outlining Friday's poster",
      ],
      correct: 2,
    },
    reteach:
      "Think of your after-school schedule like packing a sturdy backpack with separate pockets. First, cross out times that are already spoken for, such as bus rides, therapy, clubs, or dinner. Second, list each class task beside a realistic minute estimate, using voice-to-text, color blocks, or sticky notes if that feels clearer than handwriting. Third, drop the highest-priority tasks into open slots and tuck a brief break between subjects so you finish feeling steady rather than worn out.",
    transfer: {
      setting: "Saturday community mural prep",
      prompt:
        "Priya has two hours (120 minutes) Saturday morning to prepare for a neighborhood mural club. She needs 35 minutes to trace the grid, 25 minutes to label paint jars, and 20 minutes to pack drop cloths and brushes (80 minutes of work). Which schedule leaves room for personal needs?",
      choices: [
        "Block each prep task with a 15-minute snack break and a 25-minute cleanup and travel buffer",
        "Assign 60 minutes to grid tracing and 60 minutes to painting, skipping jar labels and breaks",
        "Start without a written schedule and stop prepping whenever the two hours happen to end",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nadia has an 80-minute open block from 3:40 to 5:00. Tonight she must finish a 30-minute geometry review, a 25-minute English annotation task, and a 15-minute earth science check. Which schedule demonstrates balanced multi-subject allocation?",
      choices: [
        "Block 40 minutes for geometry and 40 minutes for English, saving earth science for the bus ride",
        "Schedule geometry (30 min), a 10-minute break, English (25 min), and earth science (15 min)",
        "Combine all three subjects into one unlabeled 80-minute study block without breaks or order",
      ],
      correct: 1,
      rubric: {
        what: "Allocate multi-course homework into a written schedule with breaks and realistic limits",
        notYet:
          "Schedules tasks beyond available minutes, omits due-next-day courses, or skips breaks and fixed commitments.",
        partly:
          "Places multiple subjects into an available window when given totals, but leaves out transition breaks or due-date priorities.",
        yes: "Independently blocks fixed commitments first, distributes multi-class tasks inside open time by due date, and includes planned breaks.",
      },
    },
  },

  "aivo.executive-function.6.checkpoint-verify": {
    materials:
      "assignment rubric sheet, sticky checkpoint tabs, highlighter, and current project draft",
    teach:
      "During a long project, it is easy to get absorbed in one detail and drift away from what the instructions actually ask. Planning two or three clear checkpoints before you begin turns checking into a calm routine rather than a last-minute scramble. At each checkpoint—such as after your outline, halfway through drafting, and before turning in—pause and compare your work line by line against the rubric or prompt. Catching a missing label or an off-topic paragraph early saves effort and keeps your finished piece aligned.",
    guided: {
      prompt:
        "Marcus is making a five-slide biography deck that requires one primary-source quote and one citation on each slide. He plans a checkpoint after finishing Slide 2 and notices both slides have photos and facts but no quotes. What is his best checkpoint move?",
      choices: [
        "Finish Slides 3 through 5 the same way and hope the photos count instead of quotes",
        "Delete Slides 1 and 2 and start a completely different biography topic from scratch",
        "Add the required quotes and citations to Slides 1 and 2 before building Slide 3",
      ],
      correct: 2,
      hint: "Use the checkpoint after Slide 2 to repair missing rubric items before repeating the gap on later slides.",
    },
    practice: {
      prompt:
        "Tessa is building a three-part ecosystem poster that must include a food web, three abiotic factors, and a two-sentence human-impact summary. At her midpoint pause, she sees she drew ten animals cleanly but omitted abiotic factors entirely. What keeps her poster on track?",
      choices: [
        "Reserve clear space now to add and label three abiotic factors before coloring extra animals",
        "Color all ten animals in extra detail first and skip the abiotic factors to keep the layout neat",
        "Turn the poster in early since ten drawn animals already show strong effort on the food web",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each planned checkpoint moment in a multi-step assignment to what you should verify there.",
      pairs: [
        [
          "Right after sketching an essay outline",
          "Confirm every prompt question has a matching planned paragraph",
        ],
        [
          "Halfway through a ten-problem math packet",
          "Check that answers include required units and shown steps",
        ],
        [
          "After building the first two slides of a deck",
          "Verify layout, captions, and sources match the rubric criteria",
        ],
        [
          "Just before uploading a final lab report",
          "Confirm data table, graph title, and conclusion are all attached",
        ],
      ],
    },
    check: {
      prompt:
        "Why is placing a sticky checkpoint tab halfway through a long science report more effective than checking the rubric only after writing the final sentence?",
      choices: [
        "Because teachers only check rubric criteria on the opening half of a long science report",
        "Because spotting drift halfway lets you fix gaps before building later sections on them",
        "Because planned midpoint pauses automatically reduce the written length required by the rubric",
      ],
      correct: 1,
    },
    reteach:
      "Picture checkpoints like mile markers on a hiking trail that confirm you are still headed toward the overlook. Before you start a long assignment, pick two natural stopping places and mark them with a sticky tab, a bold line in your doc, or a reminder on your AAC or visual board. When you reach a marker, set your draft beside the directions and check off each requirement one by one—fixing anything that drifted before taking the next step.",
    transfer: {
      setting: "Robotics club build log",
      prompt:
        "During an after-school robotics build, Eli's team must document sensor placement, wiring photos, and two test trials in their shared notebook. Pausing after Trial 1, Eli sees the team logged test scores but forgot to take a wiring photo before changing gears. What should he do at this checkpoint?",
      choices: [
        "Skip the Trial 1 photo altogether and add extra stickers to the notebook cover instead",
        "Erase the Trial 1 score table so the notebook has fewer sections to verify later",
        "Photograph the current wiring right away and note the gear setup before running Trial 2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A civics letter must address a local official, state one clear claim, cite two community facts, and propose a practical solution. After drafting two paragraphs, Simone pauses at her planned checkpoint and sees she wrote strong opinions but included zero community facts. Which choice reflects strong checkpoint verification?",
      choices: [
        "Insert two verified community facts now and check that her next paragraph proposes a solution",
        "Add a third opinion paragraph first and check the rubric requirements next week if time remains",
        "Submit the two paragraphs as written because the greeting and main claim are already clear",
      ],
      correct: 0,
      rubric: {
        what: "Pause at planned checkpoints during extended work to verify alignment with instructions",
        notYet:
          "Completes the entire task without stopping to check directions or continues past a noticed rubric mismatch unchanged.",
        partly:
          "Compares work against the rubric when cued by an adult, but sets few planned checkpoints independently.",
        yes: "Sets explicit checkpoints before starting, pauses to compare work against instructions, and adjusts course before moving forward.",
      },
    },
  },

  "aivo.executive-function.6.digital-class-folders": {
    materials:
      "school laptop or tablet file manager, course folder template, naming-convention reference strip, and Friday weekly reset checklist",
    teach:
      "When every class uses digital slides, PDFs, and shared docs, leaving files scattered across Downloads and Desktop makes finding tonight's assignment exhausting. A clean digital workspace needs two simple habits: one clearly named folder per class, plus a short weekly sweep every Friday to clear Desktop and Downloads. Naming each file with the course and topic—like `Science_CellModel_Oct14` instead of `Untitled document (7)`—lets you retrieve or turn in any assignment in seconds without guessing.",
    guided: {
      prompt:
        "Omar opens his Chromebook on Monday and sees 19 files on his Desktop named `Screenshot 1` through `Document (9)`, and he cannot find his Grade 6 History map due today. Which setup will prevent this pileup every week?",
      choices: [
        "Move all 19 files into one giant folder called `School Stuff` without renaming any of them",
        "Create one folder per class, rename files with course and topic, and clear Downloads every Friday",
        "Delete everything in Downloads each afternoon before checking whether an assignment was submitted",
      ],
      correct: 1,
      hint: "Pair one folder per course with clear filenames and a regular weekly clearing habit.",
    },
    practice: {
      prompt:
        "During Friday's five-minute digital cleanup, Mei finds three files in her Downloads folder: `lab_worksheet.pdf` (needed for Tuesday's science quiz), `essay_final_v2.docx` (already graded in ELA), and `bell_schedule_copy(2).pdf` (a duplicate of a file already saved). How should she sort them?",
      choices: [
        "Leave all three files in Downloads so they stay easy to spot near the top of her recent-files menu",
        "Move all three files inside her Math folder because it currently holds fewer documents than Science",
        "File the lab PDF in Science, archive the essay in ELA, and delete the duplicate schedule",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each messy digital file to the cleaner course folder and filename.",
      pairs: [
        [
          "Untitled document (6) containing a poem draft for English",
          "6-ELA / PoemDraft_Oct18",
        ],
        [
          "IMG_4021.jpg photo of a whiteboard ratio chart from math class",
          "6-Math / RatioChart_Notes",
        ],
        [
          "download (3).pdf rubric for an upcoming volcano model",
          "6-Science / VolcanoModel_Rubric",
        ],
        [
          "Copy of Copy of Map.png duplicate image no longer needed",
          "Trash after confirming the original sits in 6-History",
        ],
      ],
    },
    check: {
      prompt:
        "Why does clearing Downloads and Desktop on a fixed weekly day work better than waiting until your screen is completely full?",
      choices: [
        "Sorting a small weekly batch takes minutes while you still recall each file's class",
        "School laptops automatically delete every downloaded file from the drive each Tuesday night",
        "Keeping zero folders on your drive causes the search bar to skip class documents altogether",
      ],
      correct: 0,
    },
    reteach:
      "Think of your digital drive like a six-drawer filing cabinet—one drawer for each class—and your Downloads folder like a temporary mail tray by the door. Nothing is supposed to live in the mail tray forever. Give each course its own clearly labeled folder (you can even add an emoji or color tag for quick visual scanning), name new documents as soon as you open them, and spend five quiet minutes every Friday moving items from the tray into their class drawers.",
    transfer: {
      setting: "School journalism club shared drive",
      prompt:
        "Noah helps manage articles and photos for the middle school newspaper club. Right now, drafts from October, November, and December sit loose in the main club folder with names like `article_new` and `photo1`. Which structure keeps club files easy for every member to find?",
      choices: [
        "Ask members to email every draft to Noah personally instead of saving files inside the shared drive",
        "Create folders by issue month with clear `Section_Topic_Author` filenames and tidy uploads weekly",
        "Keep every photo and draft loose in one folder and scroll until someone recognizes the thumbnail",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At the start of a new quarter, Carla has five classes and wants to stay organized digitally. Which complete workspace plan demonstrates reliable course-based file organization?",
      choices: [
        "Keep one `Quarter 2` folder for every subject and rename individual files only when a teacher asks",
        "Store all current assignments right on the Desktop so every single class icon stays visible at once",
        "Make one folder per class, name files by subject and topic, and clear Downloads weekly",
      ],
      correct: 2,
      rubric: {
        what: "Maintain course-sorted digital folders, clear filenames, and a weekly Downloads/Desktop reset",
        notYet:
          "Leaves class files untitled in Downloads or Desktop with no per-course folders or recurring cleanup routine.",
        partly:
          "Creates class folders when prompted, but still leaves new downloads unsorted or uses vague filenames like `Document 1`.",
        yes: "Maintains a folder for each course, names files clearly by topic, and runs a weekly routine to clear Desktop and Downloads.",
      },
    },
  },

  "aivo.executive-function.6.failure-as-data": {
    materials:
      "attempt-and-adjustment log sheet, completed practice work or prototype, and sticky notes for naming one variable change",
    teach:
      "When an attempt does not reach the result you wanted, it is easy to hear an inner voice say, 'I am just bad at this.' Executive-function thinkers flip that script and treat an unsuccessful attempt as useful data—just like a scientist reading an experiment. First, describe specifically what happened without harsh labels. Second, name what that outcome reveals about the method or setup. Third, change one clear part on your next attempt so you can test whether the adjustment solves the real snag.",
    guided: {
      prompt:
        "Kieran studied for his geography quiz by silently re-reading his notes three times, yet he missed six of ten map-location questions. Treating that quiz as data, what does the outcome show and what should he change next time?",
      choices: [
        "Passive re-reading did not build map recall; next time test himself using a blank map and flashcards",
        "Geography is impossible for him; next time read the exact same notes five times without pausing",
        "The quiz questions were unfair; next time skip studying maps and copy vocabulary definitions twice",
      ],
      correct: 0,
      hint: "Connect the specific error pattern (map locations) to a concrete change in study method.",
    },
    practice: {
      prompt:
        "In STEM class, Elena's paper-straw bridge held 12 pennies before bending sharply right at the center tape joint where two straws met end to end. How should she use this trial to design Attempt 2?",
      choices: [
        "Keep the exact same center tape joint and drop pennies onto the straw bridge more gently next trial",
        "Discard all planning sketches and build a totally different tower without tracking what changed",
        "Log that the center seam bent first, then reinforce that joint with a triangular brace",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each unsuccessful attempt to the data-based adjustment that makes the next try more informative.",
      pairs: [
        [
          "Math quiz errors all occurred when subtracting negative integers",
          "Practice integer subtraction on a number line before the retake",
        ],
        [
          "Drafted an essay without an outline and repeated the same point twice",
          "Map three distinct topic sentences before writing the next draft",
        ],
        [
          "Volcano baking-soda test overflowed weakly because the spout was too wide",
          "Narrow the bottle opening on Trial 2 while keeping ingredient amounts steady",
        ],
        [
          "Forgot gym clothes twice when packing only in the morning",
          "Pack the gym bag the night before and test that routine for one week",
        ],
      ],
    },
    check: {
      prompt:
        "After getting feedback that his oral presentation went over the three-minute guideline and felt rushed at the end, Lucas wants to improve for next month. Which response treats the feedback as actionable data?",
      choices: [
        "Conclude he is simply weak at speaking and keep all twelve dense slides unchanged next month",
        "Trim twelve slides down to six focused slides and rehearse once aloud before next month",
        "Set the rubric feedback aside and spend his prep time picking brighter slide background colors",
      ],
      correct: 1,
    },
    reteach:
      "Every skilled engineer, musician, or writer expects Trial 1 to teach them something. Use a simple three-line frame in writing, typing, voice memo, or AAC: 'What happened:' (facts only), 'What it shows:' (the exact snag), and 'Next test:' (one targeted change). Changing just one concrete thing—instead of giving up or repeating the exact same routine—turns a frustrating result into genuine progress.",
    transfer: {
      setting: "After-school cooking club flatbread",
      prompt:
        "During cooking club, Sam's flatbread came out crisp on the outer rim but doughy in the thick center after five minutes on the griddle. Using that result as data, what is the smartest adjustment for Batch 2?",
      choices: [
        "Roll the dough to an even thinner thickness so the center cooks through at the same pace as the rim",
        "Cook another thick batch for the exact same five minutes hoping the griddle behaves differently",
        "Throw away the flatbread recipe and switch to making fruit smoothies with zero notes recorded",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Aria checked her graded science test and noticed she answered every vocabulary question accurately but missed four questions that required reading data from line graphs. Which next step shows she is using the attempt as data?",
      choices: [
        "Spend her entire next review making extra vocabulary flashcards because definitions feel familiar",
        "File the graded science test out of sight so she avoids thinking about any missed graph items",
        "Note that line-graph items caused the misses and practice reading axes before the next test",
      ],
      correct: 2,
      rubric: {
        what: "Interpret an unsuccessful attempt objectively as data and make one targeted change for the next try",
        notYet:
          "Labels the outcome globally as personal inability or repeats the identical approach without naming what went off track.",
        partly:
          "Identifies what happened in an unsuccessful attempt when asked, but needs support selecting a matching adjustment.",
        yes: "States factually what the attempt revealed and specifies one logical change to test on the next attempt.",
      },
    },
  },

  "aivo.executive-function.6.log-what-gets-delayed": {
    materials:
      "one-week delay-tracking chart (task, when postponed, what felt tricky), colored dots, and pattern-reflection card",
    teach:
      "When a task keeps getting pushed to tomorrow, it is tempting to assume you just need to 'try harder.' Keeping a brief, judgment-free one-week log of which tasks get delayed reveals something much more useful: patterns. Maybe you postpone assignments with unclear starting instructions, tasks that require long typing after a tiring day, or work in a noisy room. Once your log shows the real trigger behind the delay, you can match it with a practical fix instead of self-criticism.",
    guided: {
      prompt:
        "Ben kept a five-day delay log: Monday he postponed a history essay prompt; Tuesday he postponed an open-ended artist statement; Thursday he postponed a science conclusion paragraph. Each day he started math problem sets right away. What pattern does his log show?",
      choices: [
        "He avoids structured math problem sets far more consistently than written assignments",
        "He delays open-ended writing prompts while starting structured tasks smoothly",
        "He postpones school homework strictly on Friday afternoons right before the weekend",
      ],
      correct: 1,
      hint: "Compare what the three postponed tasks have in common versus the task he started smoothly.",
    },
    practice: {
      prompt:
        "Looking at her one-week log, Sofia notices she postponed three different subjects—math, reading, and Spanish—always between 3:30 and 4:00 right when her younger siblings were playing loud games at the kitchen table. What is the clearest pattern-based next step?",
      choices: [
        "Test moving her 3:30 work block to a quieter room or using noise-reducing headphones",
        "Assume she dislikes all three subjects and promise herself to focus harder at the noisy table",
        "Stop keeping the log because three different subjects show no useful pattern at all",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pattern spotted in a one-week delay log to the practical support that addresses it.",
      pairs: [
        [
          "Tasks get delayed whenever the prompt feels vague or open-ended",
          "Draft a quick 3-bullet outline or ask one clarifying question before starting",
        ],
        [
          "Tasks get delayed right after returning from long sports practice",
          "Add a 20-minute snack and recharge break before beginning homework",
        ],
        [
          "Tasks get delayed whenever supplies or login links are missing",
          "Bookmark class portals and keep core supplies in one grab-ready caddy",
        ],
        [
          "Long reading assignments get pushed to late evening",
          "Split reading into two shorter chunks or pair text with read-aloud audio",
        ],
      ],
    },
    check: {
      prompt:
        "Why is writing down the specific friction—such as 'was not sure how to start Question 1'—better than writing 'felt lazy' in a one-week delay log?",
      choices: [
        "Teachers evaluate delay logs mainly on how polite and formal each sentence sounds on paper",
        "Writing 'felt lazy' uses more notebook space than naming the classroom assignment title",
        "Self-blame hides the real cause, whereas naming specific friction points straight to a fix",
      ],
      correct: 2,
    },
    reteach:
      "A delay log works like a weather journal—you are simply collecting clues, never scoring yourself as good or bad. For one week, jot three tiny facts (by writing, typing, voice note, or tapping icons) whenever you put off a task: what the task was, what time it was, and what felt heavy right before you paused. At the end of the week, circle whatever repeats twice or more; that circle tells you which barrier to remove first.",
    transfer: {
      setting: "Weekly family chore board",
      prompt:
        "At home, Jayden logs which chores he puts off during the week. He notices he completes feeding the dog and wiping counters on time, yet postpones folding laundry three days in a row because sorting everyone's mixed socks feels tedious. How can he use that pattern?",
      choices: [
        "Leave the log unchecked and wait until Sunday evening when the laundry basket overflows",
        "Pair sock-sorting with a favorite podcast or use mesh laundry bags to cut friction",
        "Ask to drop every household chore for the month because folding laundry sat on the board",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After tracking delays for a week, Priya sees four entries: 'Monday: delayed lab write-up—too tired at 8:30 PM,' 'Wednesday: delayed book summary—too tired at 8:45 PM,' 'Thursday: delayed geography questions—too tired at 9:00 PM.' Which conclusion demonstrates strong pattern analysis?",
      choices: [
        "Late-evening fatigue is the recurring trigger, so starting demanding work earlier helps",
        "Science, reading, and geography are all too tough, so she should ask to drop written homework",
        "These entries show zero pattern because each delay occurred on a different weekday and subject",
      ],
      correct: 0,
      rubric: {
        what: "Analyze a one-week delay log to identify recurring barriers and select a matching adjustment",
        notYet:
          "Attributes postponed tasks to vague lack of effort or lists single events without spotting any shared trigger.",
        partly:
          "Records delayed tasks across a week, yet needs prompting to see the shared feature linking those delays.",
        yes: "Tracks postponed tasks neutrally for a week, names the recurring barrier clearly, and links it to a realistic fix.",
      },
    },
  },

  "aivo.executive-function.6.notice-the-time-slip": {
    materials:
      "visual midpoint clock or progress bar, assignment priority checklist, and help-request sentence starters",
    teach:
      "Even careful estimates sometimes miss the mark once you get inside an assignment. A midpoint progress check protects you from surprises: when half your planned work window has passed, glance at how much of the task is actually finished. If less than half is complete, pause calmly instead of panicking or giving up. You can choose a safer plan—such as focusing on required parts before optional decorations, trimming perfectionism, splitting the rest into a second session, or asking your teacher for guidance or adjusted pacing.",
    guided: {
      prompt:
        "During a 40-minute class period, Liam must complete a four-panel history storyboard with simple sketches and one caption per panel. At the 20-minute mark, he has spent all 20 minutes shading decorative borders on Panel 1. What is the smartest midpoint adjustment?",
      choices: [
        "Keep shading elaborate decorative borders on Panel 1 while leaving Panels 2 through 4 blank",
        "Crumple the storyboard sheet because the shaded border did not leave enough class minutes",
        "Sketch simple clear drawings and captions for Panels 2–4 first, adding extras only if time permits",
      ],
      correct: 2,
      hint: "Prioritize the required core elements for all four panels once half the period is gone.",
    },
    practice: {
      prompt:
        "Rosa planned a 30-minute homework block to complete six math problems. Fifteen minutes in, she has finished Problem 1 and been stuck on Problem 2 for twelve minutes. Which midpoint response keeps her plan moving productively?",
      choices: [
        "Stay on Problem 2 for the remaining fifteen minutes so she works strictly in numerical order",
        "Star Problem 2 to ask in advisory, finish Problems 3–6, and revisit it if room stays",
        "Close the notebook for tonight since one tricky problem broke her original 30-minute estimate",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each midpoint time-slip situation to the safest plan adjustment.",
      pairs: [
        [
          "Halfway through class and spending too long choosing slide fonts",
          "Use one plain readable layout so all required content gets written first",
        ],
        [
          "Half the homework block gone while stuck on one confusing direction",
          "Move to the clear sections now and send a specific question to the teacher",
        ],
        [
          "Project research is taking twice as long as estimated two days before due date",
          "Split remaining steps across two shorter blocks and ask if scope can be narrowed",
        ],
        [
          "Half the window is gone and half the work is comfortably done",
          "Stay with the current plan at your steady pace",
        ],
      ],
    },
    check: {
      prompt:
        "During a 50-minute writing lab, Andre notices at minute 25 that he has written only two sentences because he keeps erasing and rewriting his opening hook. Which action shows strong response to a time slip?",
      choices: [
        "Use a plain placeholder opener, draft the core body paragraphs, and polish the hook last",
        "Spend the remaining 25 minutes continuing to rewrite sentence one until the hook sounds flawless",
        "Leave the draft unfinished and tell the teacher he prefers writing without any classroom clock visible",
      ],
      correct: 0,
    },
    reteach:
      "Noticing that time is slipping halfway through is actually a win—it means you caught the gap while you still have options! Set one gentle visual cue at the halfway mark (a sticky note on the clock face, a halfway alarm without loud buzzers, or checking after item 3 of 6). When less than half is done, pick one calm adjustment: simplify extras, skip a snag to ask for help, or shift the remaining pieces into an updated schedule.",
    transfer: {
      setting: "School book-fair display table",
      prompt:
        "Hana and her partner have 40 minutes before doors open to set up three book-fair shelves and hang one banner. After 20 minutes, they have alphabetized just half of Shelf 1. What adjustment gets the booth ready sensibly?",
      choices: [
        "Alphabetize Shelf 1 down to author middle initials while leaving Shelves 2 and 3 packed inside boxes",
        "Skip hanging the banner and leave the book-fair table unattended while hunting for another volunteer",
        "Shelve all three boxes by broad genre and hang the banner, saving fine sorting for later",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a 40-minute science lab block, Keisha must measure four liquid samples, record totals in a table, and write a two-sentence claim. At minute 20, her group has measured only one sample because they debated how to label the columns. Which choice demonstrates responsive midpoint pacing?",
      choices: [
        "Spend another 15 minutes designing color-coded column headers before measuring Sample 2",
        "Pick plain labels now, split measuring and logging, or ask if three samples fit the block",
        "Fill estimated guesses into the table for Samples 2 through 4 without measuring the liquids",
      ],
      correct: 1,
      rubric: {
        what: "Recognize a midpoint time slip and select a practical scope, pacing, or help-seeking adjustment",
        notYet:
          "Continues stuck on one non-essential detail past the midpoint without adjusting scope, strategy, or asking for support.",
        partly:
          "Notices time is running short when prompted, yet chooses either giving up or skipping required core steps.",
        yes: "Checks progress near the midpoint, protects essential requirements, and calmly adjusts scope, sequence, or help-seeking.",
      },
    },
  },

  "aivo.executive-function.6.offload-or-hold": {
    materials:
      "Offload-or-Hold decision card, pocket planner, tablet camera or voice-memo tool, and sample classroom announcements",
    stimulus:
      "Offload-or-Hold Quick Guide: Hold briefly in mind when there are 1–2 familiar details needed immediately with no interruptions. Offload (write, type, photograph, voice-record, or log on AAC) when there are 3+ details, a delay past the next transition, or competing tasks ahead.",
    teach:
      "Working memory is built for active thinking, not for storing a long list of locker numbers, due dates, and supply lists across six class periods. Smart learners decide intentionally when to hold a tiny detail in mind and when to offload it to a reliable external tool—like a planner, whiteboard photo, voice note, or AAC message. Using the Offload-or-Hold rule frees your mind to focus on the lesson while keeping multi-part details safe across passing periods and busy afternoons.",
    guided: {
      prompt:
        "At the end of science, the teacher announces: 'Bring safety goggles, graph paper, and page 84 on Thursday, and submit your hypothesis on the portal by 8:00 PM.' Passing period starts in one minute. Should Eli hold this in mind or offload it, and why?",
      choices: [
        "Hold it in mind because repeating four items once during passing period guarantees recall on Thursday",
        "Offload it into his planner or a quick board photo because there are multiple details and a multi-day delay",
        "Ignore the supplies and remember only 8:00 PM because digital portals always send reminder texts",
      ],
      correct: 1,
      hint: "Check the Quick Guide: count the number of details and how many transitions occur before Thursday.",
    },
    practice: {
      prompt:
        "In math class, your teacher says, 'Open to page 42 right now,' while your textbook is already sitting open on your desk. Which decision matches the Offload-or-Hold Quick Guide?",
      choices: [
        "Hold 'page 42' in mind for a few seconds and turn straight to it since it is one immediate detail",
        "Open a new digital document, create a folder, and type a three-sentence reminder about page 42",
        "Ask a classmate to text your parent at home so you do not forget page 42 during the next ten seconds",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each classroom detail into whether it is safer to hold briefly in mind or offload to an external record.",
      pairs: [
        [
          "Four items needed for Friday's art collage announced on Tuesday",
          "Offload to planner, photo, or reminder app",
        ],
        [
          "Turning immediately to Question 5 on the sheet in front of you",
          "Hold briefly in mind",
        ],
        [
          "A new six-character library login code needed next week",
          "Offload to planner, photo, or reminder app",
        ],
        [
          "Grabbing a ruler from the table two steps away right now",
          "Hold briefly in mind",
        ],
      ],
    },
    check: {
      prompt:
        "In the hallway between Period 3 and Period 4, Maya's coach mentions that Thursday's bus leaves at 3:10 from the north gate instead of 3:30 from the main doors. Why should Maya offload that change right away even though it is only two details?",
      choices: [
        "Because students are never allowed to rely on memory for any bus change during passing period",
        "Because jotting a quick note takes far longer than walking across the middle school hallway",
        "Because several classes and two days stand between now and Thursday, making recall fragile",
      ],
      correct: 2,
    },
    reteach:
      "Using a notebook, photo, voice memo, or AAC note is never a crutch—it is how pilots, chefs, and doctors protect important details! Ask two fast questions: 'Do I need this right this second?' and 'Is it just one or two simple bits?' If either answer is no—especially when a bell is about to ring or you have three things to remember—offload it immediately so your working memory stays open for actual learning.",
    transfer: {
      setting: "Middle school library volunteer shift",
      prompt:
        "While shelving books during her library shift, Zoe gets three tasks from the librarian: return the blue cart to Room 204, check in the magazine bin after lunch, and reserve two copies of a graphic novel for Ms. Park. What is Zoe's best working-memory choice?",
      choices: [
        "Log all three tasks on a card or note because interruptions and lunch come next",
        "Repeat the three tasks silently while shelving books to prove she can remember every step",
        "Finish whichever task she recalls after lunch and let the librarian remind her about the rest",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During advisory, your counselor shares three dates for next month's elective fair, a permission-slip link, and the room number where forms go. Which choice and reason demonstrate sound offload-or-hold judgment?",
      choices: [
        "Hold the room number and three dates in mind because advisory is quiet and you feel sharp now",
        "Offload dates, link, and room into one note because multiple details span several weeks",
        "Offload only the counselor's name and trust mental recall for the three dates and drop-off room",
      ],
      correct: 1,
      rubric: {
        what: "Decide accurately when to offload information externally versus hold it briefly in mind, with clear reasoning",
        notYet:
          "Relies on mental recall alone for multi-detail or delayed obligations, or cannot explain why an external record helps.",
        partly:
          "Uses external reminders when instructed, but misjudges multi-step or delayed hallway instructions as safe to hold.",
        yes: "Consistently distinguishes brief immediate details from multi-part or delayed information and chooses an appropriate offload tool with clear reasoning.",
      },
    },
  },

  "aivo.executive-function.6.one-planner-all-classes": {
    materials:
      "single unified planner (paper agenda, digital calendar, or visual checklist app), colored pens or course tags, and daily bell routine strip",
    teach:
      "In sixth grade, assignments arrive from five or six different teachers—on whiteboards, paper handouts, and digital portals. Keeping math notes on one scrap, science on your hand, and English in your head almost guarantees something will slip through. Using one single planner for every class, and logging each due date the exact day the work is assigned, puts your entire week in one clear view. Even marking 'None' for a class with no homework confirms you checked rather than forgot.",
    guided: {
      prompt:
        "At the end of Period 2, Mr. Ortiz assigns a fraction review due Thursday. In Period 5, Ms. Lin assigns a reading response due Friday. Where and when should Theo record both assignments so nothing gets missed?",
      choices: [
        "Write math inside his math notebook margin and remember English until he checks the portal at home",
        "Wait until Friday morning homeroom to copy the entire week's assignments from classmates' planners",
        "Log both tasks with course tags and due dates in his single planner before leaving each class",
      ],
      correct: 2,
      hint: "Log every class's work and due date into the same planner on the day it is assigned.",
    },
    practice: {
      prompt:
        "Chloe opens her planner at 4:00 PM and sees `Math: p. 62 (due Wed)`, `Science: None`, `ELA: Ch. 4 questions (due Thu)`, and a blank space beside History. Why is writing `None` when a teacher assigns zero homework so useful?",
      choices: [
        "Because teachers award weekly extra-credit points when every box in a paper planner has ink",
        "Because `None` confirms she checked that class, while a blank warns she may have skipped logging",
        "Because writing `None` automatically clears earlier overdue assignments from her class checklist",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each planner habit to the result it creates across multiple middle school classes.",
      pairs: [
        [
          "Recording the due date on the day an assignment is given",
          "Prevents multi-day projects from turning into last-minute surprises",
        ],
        [
          "Putting every class into one paper or digital planner",
          "Gives a single reliable view of all obligations each afternoon",
        ],
        [
          "Writing 'None' on days a class has no homework",
          "Shows you checked that course instead of forgetting to write it down",
        ],
        [
          "Taking a quick board photo during a tight transition and copying it during homeroom",
          "Protects accuracy when passing bells leave little time to write",
        ],
      ],
    },
    check: {
      prompt:
        "On Monday, Jordan's social studies teacher assigns a timeline due next Monday. If Jordan writes the assignment only under today's Monday box without marking the due date, what problem is most likely?",
      choices: [
        "He may lose sight of the timeline once Tuesday arrives or confuse it with work due tomorrow",
        "His teacher will refuse to accept the timeline unless it is written in two separate notebooks",
        "Writing a task under Monday automatically extends the due date by one extra school day",
      ],
      correct: 0,
    },
    reteach:
      "Think of your unified planner as mission control for all your classes—whether it is a paper agenda, a tablet calendar, a typed table, or a visual/AAC checklist app. Build one tiny habit at the end of every period: open mission control, write the course, the task, and the due date (or 'None'). If handwriting feels tight before the bell rings, snap a photo or dictate a voice entry and transfer it into your one planner before leaving school.",
    transfer: {
      setting: "Middle school theater tech week",
      prompt:
        "During school play week, Avery receives prop tasks from the stage manager, costume dates from the art teacher, and regular homework from four academic teachers. How should Avery track everything cleanly?",
      choices: [
        "Keep academic homework in a folder, theater tasks in text messages, and costume notes on a sticky note",
        "Log academic assignments and theater deadlines together in one planner with clear labels and due dates",
        "Track only theater tasks during show week and catch up on academic planner entries after closing night",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On Wednesday, Darius gets a science quiz notice for Friday, a math worksheet due Thursday, no homework in ELA, and a music practice log due next Tuesday. Which planner entry shows mastery of a unified multi-class system?",
      choices: [
        "Write only Thursday's math worksheet today and add Friday's and Tuesday's items when those days feel closer",
        "Record math in his math binder, science on a locker sticky note, and music in his instrument case",
        "Enter Math (due Thu), Science quiz (Fri), ELA (None), and Music log (due Tue) in one planner on Wednesday",
      ],
      correct: 2,
      rubric: {
        what: "Capture assignments and due dates from every class in one unified planner on the day assigned",
        notYet:
          "Scatters assignments across separate notebooks or scraps, omits due dates, or relies on memory for several classes.",
        partly:
          "Logs some courses in a single planner, yet misses long-term due dates or leaves unrecorded blanks for other classes.",
        yes: "Consistently records every course's assignments (or 'None') with clear due dates in one unified planner on the day assigned.",
      },
    },
  },

  "aivo.executive-function.6.own-multiclass-system": {
    materials:
      "color-coded folders or accordion organizer, locker shelf map, labeled 'To Turn In' pocket, and course supply checklist",
    teach:
      "Moving between five or six classrooms every day means your materials need a clear home base you actually like using. There is no single 'right' system for everyone: some sixth graders thrive with color-coded folders per class, others prefer one accordion file with labeled tabs, and many pair that with a morning-versus-afternoon locker split. The key is choosing one system that fits how you move through school, putting a dedicated 'To Turn In' pocket at the front, and testing it for a week to refine any snag.",
    guided: {
      prompt:
        "Sasha rotates through four morning classes before lunch and three afternoon classes after lunch, and her heavy backpack slows her down while loose worksheets vanish between periods. Which self-chosen system directly addresses both issues?",
      choices: [
        "Use a Morning/Afternoon locker split with color-coded folders and a front Turn-In pocket",
        "Carry every textbook and notebook for all seven classes all day inside one large unlabeled tote bag",
        "Tuck loose worksheets inside whichever textbook she happens to close right before each passing bell",
      ],
      correct: 0,
      hint: "Look for a system that lightens what she carries at once while keeping each class's papers separated.",
    },
    practice: {
      prompt:
        "Leo always finishes his homework at home, yet twice this week he could not find his completed math sheet in class because it got buried inside his science notebook. Which upgrade fixes this exact breakdown?",
      choices: [
        "Buy five extra pencils and rearrange the magnetic mirror inside his locker before Monday morning",
        "Drop every completed worksheet loosely into the very bottom of his backpack main compartment",
        "Add one labeled 'To Turn In' front pocket so every finished paper lands in the same spot",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student's school-day need to a well-matched personal materials system.",
      pairs: [
        [
          "Prefers carrying one compact organizer instead of separate binders",
          "Accordion file with one labeled tab per course plus a Turn-In front slot",
        ],
        [
          "Uses quick visual cues to grab the right class set at the locker",
          "Color-coded folder and matching notebook spine tape for each subject",
        ],
        [
          "Gets tired carrying seven classes' supplies all day",
          "Morning-top / afternoon-bottom locker swap during lunch break",
        ],
        [
          "Uses a wheelchair tray or compact bag with limited reach space",
          "Slim lightweight zip binder with accessible outer pen and charger pouch",
        ],
      ],
    },
    check: {
      prompt:
        "Why is choosing a materials system that fits your own habits better than copying a classmate's complex multi-binder setup blindly?",
      choices: [
        "Because schools prohibit two students in the same homeroom from choosing identical folder colors",
        "Because a system that feels easy to reach and carry is one you will actually maintain",
        "Because multi-binder setups always hold fewer loose worksheets than a single thin pocket folder",
      ],
      correct: 1,
    },
    reteach:
      "Your multi-class system exists to serve you—not to look like a magazine photo. Notice where materials currently go missing: during locker swaps, at your desk, or inside your bag. Pick one straightforward layout—color folders, an accordion organizer, or a slim morning/afternoon split—add a clear front 'To Turn In' pocket, and label tabs in words, colors, or symbols that you recognize at a glance.",
    transfer: {
      setting: "After-school sports and music days",
      prompt:
        "On Mondays and Wednesdays, Malik goes straight from school to trumpet lessons and then to track practice. He keeps leaving his valve oil or running shoes at home. How can he apply a multi-space materials system here?",
      choices: [
        "Toss sheet music, running shoes, and school folders loose together inside one oversized duffel bag",
        "Pack school folders Monday morning and trust his memory for music and track gear after dismissal",
        "Use labeled Music and Track bags on a home hook with a quick gear checklist on each strap",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena notices three recurring problems: she grabs her English folder instead of History during passing period, misplaces finished sheets, and forgets her calculator on Tuesday lab days. Which complete personal system addresses all three?",
      choices: [
        "Color-code folders with bold labels, add a front Turn-In slot, and clip a Tuesday gear tag",
        "Stack every folder face down inside her locker and borrow supplies from classmates when needed",
        "Slide all handouts for English, History, and Science together into one unmarked pocket folder",
      ],
      correct: 0,
      rubric: {
        what: "Select and maintain a personal multi-class materials system across classrooms and storage spaces",
        notYet:
          "Carries unsorted loose papers across classes with no consistent way to separate courses or locate completed work.",
        partly:
          "Uses folders or a locker split with reminders, but still mixes completed assignments or forgets rotating class gear.",
        yes: "Runs a self-chosen, accessible system (color coding, accordion tabs, locker plan, Turn-In pocket) so the right materials reach each class.",
      },
    },
  },

  "aivo.executive-function.6.reset-between-task-types": {
    materials:
      "3-Step Task Reset card, water bottle or sensory tool, desk-clearing tray, and next-task direction sheet",
    stimulus:
      "3-Step Task Reset Routine: (1) Close and clear the finished subject's materials or browser tabs. (2) Take a brief sensory or movement reset (water, stretch, calm breaths, or quiet moment). (3) Open only the next subject's tools and read or listen to the first direction.",
    teach:
      "Switching directly from solving fraction equations to writing a persuasive essay—or from loud band rehearsal to quiet science reading—asks your brain to change gears completely. Without a brief reset, clutter and thoughts from the first task spill into the second, making starting feel bumpy. A short, self-chosen reset routine clears your physical and digital desk, gives your nervous system a two-minute breather, and cues your brain cleanly for the new kind of thinking ahead.",
    guided: {
      prompt:
        "Toby just finished 25 minutes of algebra practice on his laptop with six calculator and worksheet tabs open, and next he needs to draft a reflective journal response for ELA. Which routine applies the 3-Step Task Reset?",
      choices: [
        "Leave all six math tabs open beside the new essay doc and jump straight into sentence one",
        "Scroll social videos for thirty minutes until he loses track of what his ELA prompt asks",
        "Close the math tabs, take a brief stretch and water break, then open only the ELA prompt",
      ],
      correct: 2,
      hint: "Follow all three parts of the Task Reset Routine: clear the old task, take a brief reset, and cue the new task.",
    },
    practice: {
      prompt:
        "After a noisy art class where paint supplies covered her table, Amara enters study hall needing to annotate a dense history article. Which brief reset helps her shift into focused reading?",
      choices: [
        "Wash hands, take three slow breaths, clear her desk, and preview the history title",
        "Keep paint sketches spread across the desk while skimming the article right away near loud chatter",
        "Spend twenty minutes chatting with friends until the study-hall teacher cues her to open history",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of a task-switching reset to what it accomplishes for your focus.",
      pairs: [
        [
          "Putting away the math workbook and closing calculator tabs",
          "Removes visual clutter and lingering cues from the previous subject",
        ],
        [
          "Drinking water, stretching shoulders, or taking three slow breaths",
          "Helps your body and attention shift out of the last task's pace",
        ],
        [
          "Opening only the next folder and reading Direction 1 aloud or with audio",
          "Orients your mind to the exact demands of the new subject",
        ],
        [
          "Checking off the finished subject before starting the reset",
          "Gives a clear closure signal so you do not keep replaying unfinished worries",
        ],
      ],
    },
    check: {
      prompt:
        "Why is a two-minute water-and-stretch reset usually more helpful between math and writing than a 20-minute video-game break?",
      choices: [
        "Because video games are strictly prohibited on school nights for every sixth-grade learner",
        "Because a brief low-pull reset refreshes focus without making returning to the essay tough",
        "Because stretching shoulders automatically fixes grammar and spelling slips in rough drafts",
      ],
      correct: 1,
    },
    reteach:
      "Think of a stage crew changing scenery between Act 1 and Act 2 of a play: if the castle props stay onstage during a spaceship scene, everyone gets confused. Your desk and screen work the same way. Pick a personal two-minute scene change—clear old tools, choose a sensory reset that works for you (sip of water, shoulder roll, fidget squeeze, or quiet headphones), and put only the next task in front of you before beginning.",
    transfer: {
      setting: "Coding club role switch",
      prompt:
        "In coding club, Dev spends 30 minutes hunting down syntax bugs in a game script, and next his team needs him to write friendly step-by-step instructions for new players. Which transition supports that mental shift?",
      choices: [
        "Close the error console, stretch briefly, then open the clean player-guide template",
        "Keep the red error console open beside his doc while typing player steps as raw code comments",
        "Tell the club he can only debug today because switching to plain writing takes too much effort",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nia finishes a hands-on science model covered in glue sticks and index cards, and next she needs to complete a quiet reading comprehension passage. Which sequence demonstrates a complete, self-chosen reset routine?",
      choices: [
        "Place the reading packet right on top of the glue sticks and answer Question 1 immediately",
        "Leave science supplies scattered out and browse unrelated websites until feeling ready later",
        "Pack science tools away, take a calm water-and-headphones reset, then preview the passage",
      ],
      correct: 2,
      rubric: {
        what: "Use a brief self-chosen reset routine to shift cleanly between contrasting task types",
        notYet:
          "Jumps straight into a contrasting task amid prior clutter or drifts into an open-ended diversion without returning.",
        partly:
          "Clears old materials or takes a short break when reminded, yet needs cues to connect the reset to opening the next task.",
        yes: "Independently closes the finished task, runs a brief self-chosen sensory or physical reset, and cues the next task cleanly.",
      },
    },
  },

  "aivo.executive-function.6.start-from-own-list": {
    materials:
      "self-made work checklist (paper, digital checkbox app, or visual/AAC task strip), pencil or check-off marker, and next-action cues",
    teach:
      "During study hall or independent afternoon work, waiting for an adult to tell you what to do next after every task interrupts your momentum. A self-made work list puts you in the driver's seat. Make each line a concrete action you can actually begin—like 'Complete math problems 1–8' instead of vague 'Math'—and add a tiny check box beside it. When you check off Item 1, let that checkmark serve as your built-in cue to read Item 2 and launch right into its first step.",
    guided: {
      prompt:
        "In 35-minute study hall, Caleb writes three concrete items on his own list: `[ ] 1. Finish vocab cards 1–6`, `[ ] 2. Read pages 20–23 in History`, `[ ] 3. Pack tomorrow's lab folder`. He just finished and checked off Item 1. What should he do next?",
      choices: [
        "Read Item 2, open his History book to page 20, and begin without waiting for a cue",
        "Sit quietly until the study-hall teacher notices his finished cards and prompts him next",
        "Cross off Items 2 and 3 because completing Item 1 independently already fills study hall",
      ],
      correct: 0,
      hint: "Let the checkmark on Item 1 trigger moving directly to Item 2 on your own list.",
    },
    practice: {
      prompt:
        "Which self-made list is easiest to start from independently without stalling between tasks?",
      choices: [
        "1. Do school stuff for classes, 2. Study better tonight, 3. Get fully organized",
        "1. Solve math #1–5, 2. Draft 3-line hypothesis, 3. Send club flyer to advisor",
        "1. Finish everything due this month, 2. Clean entire room, 3. Read whole novel",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each vague list entry to the concrete, start-ready version that helps you launch independently.",
      pairs: [
        [
          "English",
          "Annotate paragraphs 1–4 of the short story using two highlight colors",
        ],
        [
          "Science project",
          "Sketch the water-filter diagram and label all four material layers",
        ],
        [
          "Study for Spanish",
          "Quiz myself on 10 food flashcards and star any missed words",
        ],
        [
          "Clean locker",
          "Recycle old notices and file loose sheets into class folders",
        ],
      ],
    },
    check: {
      prompt:
        "Mina finished Item 1 on her self-made afternoon list and took her planned three-minute water break, yet now she feels unsure whether to start Item 2 or reorganize her desk first. How does her own list help her decide?",
      choices: [
        "It signals her to add five extra desk chores before beginning Item 2 on her checklist",
        "It requires asking an adult to rewrite the afternoon list into a brand-new order first",
        "It already holds her chosen order, removing decision fatigue and cueing Item 2 next",
      ],
      correct: 2,
    },
    reteach:
      "When your list uses fuzzy words like 'History,' your brain has to pause and figure out what that even means—and that pause is where getting stuck often happens. Instead, write each step as a small doorway you can walk right through (using text, voice-to-text, or visual/AAC icons). Put the easiest starter first if momentum helps you, check off each finished box, and treat every checkmark as the green light to open the very next line on your own.",
    transfer: {
      setting: "Saturday family garden helper list",
      prompt:
        "On Saturday morning, Owen makes a three-item list for helping in the yard: `[ ] 1. Water the tomato beds`, `[ ] 2. Sweep the porch steps`, `[ ] 3. Coil the hose on its hook`. After checking off Item 1, how does he show self-directed follow-through?",
      choices: [
        "Go inside and wait for an adult to announce that it is time to sweep the porch steps",
        "Check his list, grab the broom beside the door, and start Item 2 on his own",
        "Start trimming hedges that were not on his plan while leaving the porch steps unswept",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During independent workshop time, Simone has 40 minutes to proofread her paragraph, upload it to the class portal, and preview tomorrow's math notes. Which behavior shows she is starting and moving through tasks from her own list?",
      choices: [
        "Writes three concrete check boxes and moves from each finished item straight to the next",
        "Writes 'Workshop work' on a sticky note and waits for her teacher to announce each transition",
        "Checks off all three boxes before starting so the page looks tidy, then picks randomly later",
      ],
      correct: 0,
      rubric: {
        what: "Create concrete sequential items on a personal work list and launch each next task independently",
        notYet:
          "Waits for adult cues between every task or writes vague labels that do not clarify how to start.",
        partly:
          "Follows a self-made checklist through Item 1, yet stalls between items until prompted to look at the next line.",
        yes: "Writes concrete, actionable items on a personal list and moves independently from one checked-off item to the next.",
      },
    },
  },

  "aivo.executive-function.6.weekly-works-log": {
    materials:
      "Friday Weekly Works Log card (What Worked / What Snagged / One Change to Try), planner pages from the past week, and pen or digital reflection form",
    teach:
      "Good study habits are not magic—they are tuned week by week from real experience. Taking five quiet minutes every Friday to jot down what helped your work go smoothly and what snagged turns each week into a helpful mini-experiment. The secret is keeping what already worked and changing just ONE clear strategy for next week. If you overhaul five things at once, you will never know which change actually made the difference.",
    guided: {
      prompt:
        "On Friday, Gabe reviews his study week: using text-to-speech for history readings helped him finish comfortably, while doing math at the noisy kitchen table took twice as long as expected. What should he write on his Weekly Works Log for next week?",
      choices: [
        "Drop text-to-speech too and change his workspace, snack time, planner app, and music all at once",
        "Keep text-to-speech for history and make one change: test doing math at his quiet desk",
        "Keep doing math at the noisy kitchen table because changing routines mid-month is confusing",
      ],
      correct: 1,
      hint: "Protect the strategy that worked well and change just one specific variable where the snag happened.",
    },
    practice: {
      prompt:
        "Maya's Friday log notes: 'Worked: color-coded class folders and starting homework at 4:00. Did not work: studying science vocabulary only on Thursday night before Friday's quiz.' Which single adjustment fits best for next week?",
      choices: [
        "Throw out her color-coded folders because science vocabulary still felt stressful Thursday",
        "Stop recording what worked and write only a list of every snag from the entire school week",
        "Keep her folders and 4:00 start, and add one change: review five vocab cards daily Tue–Thu",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Friday weekly-log observation to a focused, one-variable adjustment for next week.",
      pairs: [
        [
          "Checklist worked well, yet phone pings broke focus three afternoons",
          "Keep the checklist and test putting the phone in another room during work blocks",
        ],
        [
          "Quiet desk helped reading, yet unclear directions stalled two assignments",
          "Keep the quiet desk and read directions before leaving class to ask one question early",
        ],
        [
          "Audio read-aloud helped ELA, yet writing long drafts felt cramped on paper",
          "Keep audio read-aloud and try drafting outlines with speech-to-text or typing",
        ],
        [
          "Short breaks kept energy steady, yet forgetting to pack gym shoes caused morning stress",
          "Keep short breaks and add a two-minute night-before bag check",
        ],
      ],
    },
    check: {
      prompt:
        "Why is changing just ONE study habit next week better than rewriting your entire routine every Friday?",
      choices: [
        "Testing one clear tweak is easy to stick with and shows whether it truly helped",
        "School planners only leave enough blank lines on Fridays for a single short sentence",
        "Middle schoolers are only allowed to keep one helpful study routine active per semester",
      ],
      correct: 0,
    },
    reteach:
      "Treat your Friday review like tuning a guitar string—adjust one peg at a time and listen to the result. Use three simple prompts in a notebook, doc, voice note, or AAC reflection board: (1) One thing that helped this week, (2) One spot that felt bumpy, and (3) One small tweak to test Monday through Friday next week. Celebrating what worked keeps your strengths visible while making each week a little smoother.",
    transfer: {
      setting: "Weekly orchestra practice log",
      prompt:
        "During violin week, Naomi notices that warming up with slow scales helped her intonation, while practicing right before bedtime left her fingers stiff and tired. How can she apply a weekly works log to next week's practice?",
      choices: [
        "Skip slow scales next week and buy a new music stand while still practicing right before bed",
        "Stop writing weekly practice logs so she does not have to notice tired evenings anymore",
        "Keep slow scale warm-ups and test one change: practice at 4:30 PM after a snack",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At the end of Week 3, Andre's reflection shows: 'Worked: 10-minute breaks between subjects and checking my unified planner at 3:45. Snagged: waiting until Sunday night to start long weekend reading.' Which plan for Week 4 demonstrates strong weekly self-monitoring?",
      choices: [
        "Replace his unified planner, drop transition breaks, and switch study rooms all at once Monday",
        "Keep his planner check and breaks, and test one tweak: read half the pages Saturday morning",
        "Write 'try harder next Sunday' without recording which Week 3 habits actually helped him",
      ],
      correct: 1,
      rubric: {
        what: "Review weekly evidence of what worked and what snagged, then test one targeted strategy change",
        notYet:
          "Writes vague resolutions without naming what worked or tries to overhaul every routine simultaneously.",
        partly:
          "Records weekly successes and snags accurately, yet needs guidance to choose one specific testable change.",
        yes: "Logs both effective habits and snags each week, preserves what worked, and chooses one clear adjustment to test next week.",
      },
    },
  },

  // ===========================================================================
  // GRADE 7 (13 skills)
  // Key balance: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.7.backward-count-days": {
    materials:
      "two-week blank calendar grid, fixed-commitments sticker or pen, project work-day estimate card, and colored start-date marker",
    teach:
      "Setting a realistic start date for a multi-day assignment requires more than subtracting calendar days from the due date. Real weeks include rehearsals, sports tournaments, medical appointments, family events, and rest days when you genuinely cannot do deep project work. First, cross out every unavailable day on your calendar before the deadline. Next, count backward from the due date using ONLY your open work days until you match the number of sessions needed—the day you land on is your true start date.",
    guided: {
      prompt:
        "Devon's science lab report is due Friday, October 16 at morning homeroom and needs 3 open work days. Thursday, October 15 is blocked by an all-evening band concert, while Monday through Wednesday are free. Counting back only open work days, when must Devon start?",
      choices: [
        "Monday, October 12, giving him Monday, Tuesday, and Wednesday as his three free work days",
        "Tuesday, October 13, counting Thursday's concert evening as his third work session anyway",
        "Wednesday, October 14, leaving two evenings and Friday morning's bus ride to finish the report",
      ],
      correct: 0,
      hint: "Cross out Thursday October 15 first, then count three free days backward from Friday morning.",
    },
    practice: {
      prompt:
        "Nadia has a history essay due Wednesday, November 18 at morning bell, and it requires 4 open work days. Sunday, November 15 is a full-day family trip and Monday, November 16 has a late clinic visit plus rehearsal; all other days are free. Which start date gives her 4 real work days?",
      choices: [
        "Saturday, November 14, counting four calendar days back without checking her evening commitments",
        "Thursday, November 12, giving her Thursday, Friday, Saturday, and Tuesday as four open days",
        "Friday, November 13, assuming she can complete a full essay session during Monday's late clinic visit",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each backward-planning step to why it protects your project start date.",
      pairs: [
        [
          "Marking tournaments, travel, and appointments on the calendar first",
          "Prevents counting busy days as available study time",
        ],
        [
          "Counting backward from the morning due date rather than forward from today",
          "Anchors your start date directly to the real deadline",
        ],
        [
          "Excluding the due-date morning as a main work session",
          "Keeps final printing or uploading calm instead of rushed",
        ],
        [
          "Writing the chosen start date into your unified planner right away",
          "Turns a distant deadline into a visible action on your calendar",
        ],
      ],
    },
    check: {
      prompt:
        "Liam needs 3 work evenings for a slide presentation due Friday morning. He counts back three calendar days and picks Tuesday, forgetting that Wednesday evening is an away soccer match. What happens because he counted unavailable days?",
      choices: [
        "He accidentally gains one extra work evening between Wednesday and Thursday on his calendar",
        "His teacher automatically extends the slide presentation deadline to next Monday morning",
        "He is left with just two open work evenings (Tuesday and Thursday) instead of three",
      ],
      correct: 2,
    },
    reteach:
      "Think of your calendar like stepping stones across a stream: busy days are underwater, so you can only step on dry stones! Grab a two-week calendar (paper, digital, or visual grid), put a bold X on every day with late practices, travel, appointments, or planned family rest, and circle the due date. Starting the day before the deadline, hop backward landing ONLY on dry open days until you count every session you need—that final dry stone is your start date.",
    transfer: {
      setting: "Community robotics showcase prep",
      prompt:
        "A robotics team's showcase is Saturday, May 9 morning, and they need 4 build sessions beforehand. The lab room is closed Tuesday, May 5, and the school spring concert blocks Thursday, May 7. All other days from May 2 through May 8 are open. On which date must the team start?",
      choices: [
        "Sunday, May 3, giving them Sunday, Monday, Wednesday, and Friday as four open build sessions",
        "Tuesday, May 5, counting four calendar days straight back from Saturday without skipping blocked days",
        "Monday, May 4, assuming they can fit two full build sessions inside Friday evening alone",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya's book-club presentation is due Monday, March 16 at morning bell and requires 3 open work days. Thursday, March 12 is blocked by an evening awards ceremony and Saturday, March 14 is an all-day swim meet; Wednesday, Friday, and Sunday are free. Which start date demonstrates accurate backward counting?",
      choices: [
        "Friday, March 13, counting Friday, Saturday, and Sunday without removing the all-day swim meet",
        "Wednesday, March 11, securing Wednesday, Friday, and Sunday as three genuine open work days",
        "Thursday, March 12, planning to work around the awards ceremony and the Saturday swim meet",
      ],
      correct: 1,
      rubric: {
        what: "Count backward from a deadline across genuinely free days only to set a realistic start date",
        notYet:
          "Subtracts raw calendar days without crossing out unavailable days or leaves work until the night before.",
        partly:
          "Identifies blocked days on a calendar when reminded, but miscounts one unavailable day or includes the due morning.",
        yes: "Marks unavailable days first, counts backward across truly open days only, and sets an accurate start date.",
      },
    },
  },

  "aivo.executive-function.7.buffer-own-estimates": {
    materials:
      "estimate-versus-actual history log, calculator or percentage chart, and upcoming weekly task planner",
    teach:
      "Almost everyone underestimates how long complex schoolwork takes—psychologists even have a name for it: the planning fallacy. Instead of hoping your next guess will magically be exact, compare your past estimates against your actual recorded times. If your essays or lab write-ups regularly take 25% to 50% longer than you first expect, add that personal buffer directly into your schedule on purpose. A data-backed buffer gives you breathing room for small snags without throwing off the rest of your evening.",
    guided: {
      prompt:
        "Elena checked her past three English response paragraphs: she estimated 20 minutes each time, and actual work took 28, 30, and 32 minutes—about 10 minutes longer than guessed. Tonight she has a similar paragraph she initially guesses will take 20 minutes. How much time should she schedule with her personal buffer?",
      choices: [
        "Schedule 15 minutes so she challenges herself to trim off the extra time from past sessions",
        "Schedule 20 minutes again because her first instinct should eventually match the clock",
        "Schedule 30 minutes, adding a 10-minute buffer directly supported by her past three logs",
      ],
      correct: 2,
      hint: "Look at the steady 8-to-12-minute gap between Elena's 20-minute estimates and her actual times.",
    },
    practice: {
      prompt:
        "Over four weeks, Jamal's tracking log shows his math review sets consistently take about 25% longer than his first guess—for example, a 40-minute guess actually took 50 minutes. For a new unit review he estimates at 40 minutes, which buffered plan fits his log?",
      choices: [
        "Plan 50 minutes by adding his 25% buffer (+10 minutes) onto the 40-minute base estimate",
        "Plan 40 minutes and skip checking any answers so the set stops right on the original estimate",
        "Plan 120 minutes for every math worksheet regardless of how long past assignments actually took",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each student's estimate-versus-actual pattern to the best-calibrated personal buffer.",
      pairs: [
        [
          "30-minute reading estimates regularly take 38–42 minutes",
          "Add a +10-minute buffer (plan 40 minutes)",
        ],
        [
          "20-minute flashcard guesses regularly finish in 18–21 minutes",
          "Keep a tiny 2-to-5-minute transition buffer (plan 22–25 minutes)",
        ],
        [
          "40-minute slide-deck guesses regularly take 55–60 minutes",
          "Add a +15-to-20-minute buffer (plan 55–60 minutes)",
        ],
        [
          "15-minute lab-table setups regularly take 20 minutes due to logging in",
          "Add a +5-minute setup buffer (plan 20 minutes)",
        ],
      ],
    },
    check: {
      prompt:
        "Why is sizing your buffer from your own estimate-versus-actual log smarter than blindly tripling every single homework estimate?",
      choices: [
        "Because blindly tripling estimates ensures you finish homework cleanly without a written plan",
        "Because log-based buffers cover true shortfalls without crowding out breaks and other work",
        "Because seventh-grade guidelines forbid scheduling more than 30 minutes for any single task",
      ],
      correct: 1,
    },
    reteach:
      "Adding a personal buffer is like packing an extra sweater when weather reports often dip ten degrees cooler than expected—it is realistic preparation, not pessimism! Look back at three similar assignments you timed calmly (no rushing). Find the average difference between your guess and the real duration, then make that difference your personal buffer rule for that task type—whether that is +10 minutes on writing or +25% on lab graphs.",
    transfer: {
      setting: "Weekend model-train scenery build",
      prompt:
        "Twice before, Theo estimated 60 minutes to paint plaster hills for his model-train club, and both times cleanup and touch-ups brought the actual total to 75 minutes (+15 minutes). This Saturday he estimates 60 minutes to paint a bridge canyon. What duration should he block?",
      choices: [
        "Block 45 minutes on Saturday and leave the paint brushes unwashed in the workshop sink",
        "Block 60 minutes flat because painting a bridge feels different from painting plaster hills",
        "Block 75 minutes by adding his observed 15-minute painting and cleanup buffer",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Mia logged three science slide decks: her estimates were 30, 40, and 40 minutes, while her actual durations were 40, 50, and 52 minutes. For tomorrow's new slide deck, her first guess is 35 minutes. Which scheduled block demonstrates evidence-based buffering?",
      choices: [
        "Schedule 45–50 minutes, adding a 10–15 minute buffer backed by her recorded gap",
        "Schedule 35 minutes flat and drop two required slides if time runs out before finishing",
        "Schedule 25 minutes so the tighter slot forces fewer layout revisions on her slide deck",
      ],
      correct: 0,
      rubric: {
        what: "Compare past duration estimates with actual times and add a calibrated personal buffer",
        notYet:
          "Repeats past underestimates unchanged or adds an arbitrary buffer unrelated to actual recorded durations.",
        partly:
          "Recognizes that past tasks ran long, yet adds an inconsistent buffer without checking the size of the past gap.",
        yes: "Uses past estimate-versus-actual data to choose a proportional buffer and explains why that margin fits.",
      },
    },
  },

  "aivo.executive-function.7.build-a-compromise": {
    materials:
      "Give-and-Get Compromise chart, group project rubric, and communication sentence frames (spoken, written, typed, or AAC)",
    teach:
      "Group projects often stall when teammates treat a disagreement as win-or-lose: either my idea wins completely or yours does. Building a workable compromise takes cognitive flexibility—listening for what each person truly cares about, then crafting a shared proposal that names explicitly what EACH side gives up and what EACH side gets. When every teammate sees both a fair gain and a shared give, the group moves forward with genuine buy-in.",
    guided: {
      prompt:
        "For a civics project, Sofia wants a full live skit and Mateo wants a quiet narrated slideshow because memorizing long spoken lines stresses him out. Which proposal builds a fair compromise naming what each side gives and gets?",
      choices: [
        "Take a quick majority vote so the louder format wins and the other teammate simply complies",
        "Pair a short live intro Sofia leads with Mateo's captioned slides—each trims part of their plan",
        "Split into two unrelated solo projects and ask the teacher to grade each person separately",
      ],
      correct: 1,
      hint: "Look for a shared plan that explicitly balances what Sofia gets and gives with what Mateo gets and gives.",
    },
    practice: {
      prompt:
        "In science lab, Darius wants to test solar-panel tilt angles while Claire wants to test shade materials, and the group only has time for one experiment. Which response best names what each side gives and gets?",
      choices: [
        "Test only solar-panel tilt angles today and offer Claire full control over the poster border colors",
        "Debate until the period ends and let the teacher assign a third topic neither partner chose",
        "Test two angles under two shade fabrics—each drops extra trials so both variables appear",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each group disagreement to a balanced compromise that gives both sides a fair stake.",
      pairs: [
        [
          "One wants Tuesday after-school meeting; the other has band until 4:30",
          "Meet 15 minutes at Tuesday lunch to assign solo pieces, then sync Thursday after school",
        ],
        [
          "One prefers hand-drawn maps; the other prefers clean digital charts",
          "Combine a hand-drawn overview map with digital data graphs on the same board",
        ],
        [
          "One wants lively background music on a video; the other needs clear speech audio",
          "Use soft music only during the intro and outro while keeping speech sections music-free and captioned",
        ],
        [
          "Two partners both want to design Slide 1 and neither wants to build the bibliography",
          "Co-design Slide 1 together for 10 minutes and split the citations evenly between both partners",
        ],
      ],
    },
    check: {
      prompt:
        "Why is naming what EACH side gives up just as important as naming what each side gets when negotiating a group compromise?",
      choices: [
        "Naming mutual trade-offs shows fairness and confirms neither teammate carries every sacrifice",
        "Teachers automatically deduct group points whenever two students agree without arguing first",
        "Listing trade-offs stretches out the planning chat so fewer actual project steps stay required",
      ],
      correct: 0,
    },
    reteach:
      "Try sketching a quick four-box table—on paper, a whiteboard, a doc, or an AAC/text chat: Side A Gets / Side A Gives, and Side B Gets / Side B Gives. First ask, 'What is the ONE thing you care most about keeping?' Often teammates want different parts (one cares about visual style, the other cares about clear captions or timing). Put both core priorities in the Gets boxes, trim a secondary preference into each Gives box, and check whether both people can nod yes.",
    transfer: {
      setting: "Middle school mural committee",
      prompt:
        "Two student committee members disagree on the hallway mural palette: Sam wants bright warm colors to feel energetic, while Keisha wants cool ocean tones so the hallway stays calm for sensory-sensitive students. Which compromise respects both goals?",
      choices: [
        "Paint the entire main hallway wall neon orange and hang one tiny blue sign beside the door",
        "Paint calm ocean walls with warm focal accents—Sam gives up neon walls, Keisha allows highlights",
        "Pause the mural project until every student in the grade casts a unanimous vote on one color",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Noah and Priya are recording a five-minute history podcast. Noah wants a serious interview tone with primary quotes; Priya wants upbeat trivia transitions to keep listeners engaged. Which negotiated agreement clearly shows what each side gives and gets?",
      choices: [
        "Use only serious primary quotes end to end so the audio tone never varies for even ten seconds",
        "Record two completely separate five-minute podcasts and play whichever file loads first in class",
        "Keep Noah's primary interviews as core segments with two short Priya trivia bridges—each trims scope",
      ],
      correct: 2,
      rubric: {
        what: "Propose a workable group compromise that explicitly states what each side receives and gives up",
        notYet:
          "Insists on a single side's full preference or yields completely without naming mutual needs and trade-offs.",
        partly:
          "Offers a blended idea when prompted, yet leaves unclear what each side contributes or trades off.",
        yes: "Formulates an equitable compromise that honors both sides' core needs and clearly names what each side gives and gets.",
      },
    },
  },

  "aivo.executive-function.7.effort-versus-results": {
    materials:
      "Effort-versus-Outcome comparison grid (strategy, time invested, real result), past graded checks, and high-yield study menu",
    teach:
      "Working hard for two hours does not automatically equal strong learning if most of that energy goes into low-yield habits—like copying textbook paragraphs word for word, highlighting every sentence, or perfecting decorative borders before writing core answers. Comparing the effort you spend against the real results you earn lets you spot where energy is leaking. Shifting those same minutes into active retrieval, worked-example checks, or asking one targeted question often yields better outcomes with less exhaustion.",
    guided: {
      prompt:
        "Before two science quizzes of equal difficulty, Liam spent 60 minutes recopying his class notes neatly word for word and scored 65%. For the next quiz, he spent 25 minutes quizzing himself aloud with covered definitions and sketching one diagram from memory, scoring 92%. What does comparing effort to results reveal?",
      choices: [
        "Passive note copying burned effort for weak recall, while brief self-testing gave strong results",
        "Studying for under thirty minutes always guarantees top scores no matter which method you choose",
        "He should spend ninety full minutes copying notes next time so every heading looks even neater",
      ],
      correct: 0,
      hint: "Compare both the time spent AND the quiz result to see which study method gave real return on effort.",
    },
    practice: {
      prompt:
        "Looking back at a week's study log, Maya notices three big effort drains: she spent 50 minutes highlighting nearly every line of a social studies chapter yet could not answer three comprehension questions afterward. Which change replaces wasted effort with a higher-yield strategy?",
      choices: [
        "Buy four brighter highlighter colors and mark every single paragraph twice before reading the questions",
        "Stop reading social studies chapters completely and guess on comprehension checks instead",
        "Pause after each section to write a one-sentence summary from memory and answer one check question",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each high-effort, low-result habit to the more effective replacement strategy.",
      pairs: [
        [
          "Spending 45 minutes staring at one stuck algebra problem without help",
          "Try for 8 minutes, check a worked example, and flag a specific question for class",
        ],
        [
          "Spending 40 minutes choosing slide fonts while leaving bullet points empty",
          "Draft all required slide content in plain text first, then spend 5 minutes styling",
        ],
        [
          "Re-reading the same vocabulary list six times silently",
          "Cover definitions and actively test recall on missed words across two short sessions",
        ],
        [
          "Highlighting 90% of a science article in neon yellow",
          "Underline only key claims and jot three brief margin questions",
        ],
      ],
    },
    check: {
      prompt:
        "Owen spent 70 minutes organizing his binder tabs by rainbow gradient and zero minutes reviewing for tomorrow's Spanish verb check. Which statement accurately diagnoses where his effort went?",
      choices: [
        "Rainbow binder tabs automatically build Spanish verb conjugation recall overnight while sleeping",
        "Heavy effort went to a low-priority visual task while tomorrow's urgent quiz got zero work",
        "Organizing school folders and supplies never helps seventh graders manage class workloads",
      ],
      correct: 1,
    },
    reteach:
      "Effort is valuable—you deserve to get real progress back for the energy you invest! Once a week, pick two tasks you worked hard on and compare two columns: 'Minutes & Method Used' versus 'What I Could Actually Do Afterward.' If a strategy took a long time yet left you unsure on the quiz or unfinished on core rubric items, do not assume you need more hours of the same grind—swap in a higher-yield tool like self-quizzing, voice outlining, or a quick teacher check-in.",
    transfer: {
      setting: "Middle school basketball free-throw practice",
      prompt:
        "For two weeks, Malik spent 40 minutes after school shooting rapid half-court trick shots while missing 7 out of 10 game free throws. When he switched to 15 minutes of slow, deliberate free-throw form practice with a coach cue, his accuracy climbed to 7 out of 10. How does this mirror academic effort-versus-results?",
      choices: [
        "Focused practice matched to the real skill beats longer unfocused effort every time",
        "Half-court trick shots should simply run sixty minutes daily before free throws improve",
        "Cutting practice minutes automatically raises accuracy even without clear technique feedback",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Tessa reviews her monthly results: Math (30 min checking missed problems + redoing two similar ones -> steady A/B), History (75 min recopying textbook sentences -> struggled on cause-and-effect test), Science (20 min drawing diagrams from memory -> strong lab quiz). Where is effort going to waste, and what should change?",
      choices: [
        "Math and science take far too little time, so she should copy math definitions for an hour nightly",
        "All three subjects show equal return on effort, so keeping every current habit unchanged works well",
        "Verbatim history copying yields weak recall; switch to cause-and-effect maps and self-quizzing",
      ],
      correct: 2,
      rubric: {
        what: "Evaluate effort spent against actual outcomes and replace low-yield habits with effective supports",
        notYet:
          "Equates longer hours with better work without noticing when a method produces minimal progress.",
        partly:
          "Spots a low-yield session when shown comparison data, yet recommends adding more hours of the same method.",
        yes: "Compares effort invested to tangible results across tasks, names specifically where effort leaks, and selects a higher-yield strategy.",
      },
    },
  },

  "aivo.executive-function.7.fix-the-broken-system": {
    materials:
      "System Failure-Point Diagnosis worksheet (Where does it break? / Why? / One structural fix), binder or digital folder tree, and repair supplies",
    teach:
      "When an organizing system starts losing worksheets, forgetting uploads, or overflowing with papers, most people either give up on organizing altogether or buy brand-new supplies without fixing the real snag. Instead, act like a systems engineer: trace the workflow step by step until you locate the exact breakdown point. Maybe completed papers get crumpled because the binder rings are packed full of last quarter's handouts, or digital homework goes unsubmitted because you close the tab right after saving. Reorganize that exact weak link and keep everything else that already works.",
    guided: {
      prompt:
        "Jordan's binder worked cleanly in September, yet by November the metal rings will barely snap shut, so he stuffs new math sheets loosely into his backpack where they tear. Where is the system breaking, and what fixes that exact point?",
      choices: [
        "Throw away the binder altogether and carry loose seventh-grade worksheets inside his jacket pockets",
        "Archive finished September/October units at home so current sheets clip cleanly inside the rings",
        "Buy heavier metal paper clips for his backpack while leaving all old handouts jammed in the binder",
      ],
      correct: 1,
      hint: "Find the exact physical bottleneck stopping Jordan from clipping new sheets into his binder.",
    },
    practice: {
      prompt:
        "Twice this month, Zoe finished her digital English essay on time in her Drive folder, yet her teacher marked it missing because Zoe closed her laptop before clicking 'Turn In' on the class portal. Which targeted repair fixes this failure point?",
      choices: [
        "Add 'Check Submitted badge on portal' as the final step before closing finished work",
        "Rename all her older math and art Drive folders with fresh color icons every Monday morning",
        "Switch exclusively to hand-writing every future English assignment on loose-leaf notebook paper",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific system breakdown point to the targeted repair that fixes it.",
      pairs: [
        [
          "Finished homework gets lost inside a thick multi-subject notebook",
          "Designate one front 'Ready to Submit' sleeve for completed work only",
        ],
        [
          "Digital files vanish because every class saves straight to Downloads",
          "Set up course folders and pin a five-minute Friday triage reminder",
        ],
        [
          "Planner stays blank in Period 6 because the final bell always feels hectic",
          "Snap a quick board photo at the bell and log it right after boarding the bus",
        ],
        [
          "Charged headphones and stylus keep getting left in the wrong pocket",
          "Keep one zippered tech pouch that moves as a single unit every evening",
        ],
      ],
    },
    check: {
      prompt:
        "Why is diagnosing and repairing one broken link in your organization system usually better than throwing away the whole system every month?",
      choices: [
        "Because school supply stores stop carrying notebooks and binders halfway through each semester",
        "Because ignoring an overflowing binder eventually causes loose papers to organize themselves",
        "Because keeping working habits saves energy while your targeted fix repairs the weak link",
      ],
      correct: 2,
    },
    reteach:
      "If a bicycle chain slips off the back gear, you do not throw the entire bike in the trash—you inspect the exact gear where the chain jumps! Look at the last three times a paper, file, or supply went missing and ask, 'Where was it right before it vanished?' That spot is your breakdown point. Fix just that one junction (empty old units, add a turn-in slot, pin a submit check, or move a hook closer to the door) and test it for a week.",
    transfer: {
      setting: "Middle school art-room drying rack",
      prompt:
        "In art club, students' ceramic sketches keep getting smeared because finished drawings get stacked horizontally on top of damp clay tools right beside the sink. Which structural fix repairs the breakdown point?",
      choices: [
        "Tell club members to stop sketching pottery designs before sculpting their clay pieces",
        "Place a labeled dry sketch tray across the room away from the damp sink table",
        "Ask every student to carry damp clay carving tools home inside their backpacks daily",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tariq tracks assignments well in his planner and keeps neat course folders in his locker, yet every Thursday he misses his lab notebook because science moves to the lab wing right after lunch when he forgets to visit his locker. Which diagnosis and fix solves the exact failure point?",
      choices: [
        "Fix the post-lunch handoff by packing the lab notebook early or clipping a Thursday tag",
        "Abandon his planner and locker folders completely because the whole organization system failed",
        "Request a different hallway locker without changing his Thursday post-lunch carry routine",
      ],
      correct: 0,
      rubric: {
        what: "Pinpoint the exact breakdown location in an organizational workflow and redesign that point",
        notYet:
          "Abandons the entire system or blames personal memory without identifying where items actually get lost.",
        partly:
          "Names a lost-item symptom accurately, yet proposes a broad makeover instead of repairing the exact weak link.",
        yes: "Locates the precise step where the system loses materials or information and implements a targeted structural fix.",
      },
    },
  },

  "aivo.executive-function.7.monitor-comprehension": {
    materials:
      "Comprehension Fix-Up Toolkit bookmark, informational text or chapter excerpt, sticky flags, and glossary or read-aloud audio tool",
    stimulus:
      "Comprehension Fix-Up Toolkit: (1) Pause at the exact line where meaning faded. (2) Slow down and reread the sentence before and after (or replay read-aloud audio). (3) Jot a margin note, sketch the process, or check one unfamiliar key term. (4) Write a specific clarifying question to ask a teacher or partner.",
    teach:
      "Even strong seventh-grade readers sometimes reach the bottom of a dense science or history page and realize their eyes moved across every word while their mind drifted completely. Good comprehension monitoring means catching that breakdown right when it happens instead of plowing blindly through three more pages. The moment a sentence feels foggy—whether from an unfamiliar term, a tangled clause, or a distraction—pause, pinpoint where understanding stopped, and apply a concrete fix-up such as rereading, sketching a quick note, using audio playback, or writing a specific question.",
    guided: {
      prompt:
        "While reading a biology paragraph on cellular respiration, Carlos reaches sentence four and realizes he has no idea what 'mitochondria release stored chemical energy' connects back to. Using the Fix-Up Toolkit, what should he do right away?",
      choices: [
        "Keep moving steadily through the next three pages hoping the chapter summary explains it later",
        "Close the biology book right away and copy bold vocabulary words ten times without reading text",
        "Pause at sentence four, reread lines 2–4 (or replay audio), and sketch the energy flow",
      ],
      correct: 2,
      hint: "Stop right where meaning blurred and pair rereading with a brief note or sketch.",
    },
    practice: {
      prompt:
        "In social studies, Amina reads: 'The delegates proposed a bicameral legislature so population and state equality could both be represented.' The word 'bicameral' blocks the entire sentence for her. Which fix-up strategy best restores comprehension?",
      choices: [
        "Skip the unfamiliar word and guess that the delegates were debating an ancient farming tool",
        "Check the glossary or 'bi-' (two) root, then restate the sentence in her own words",
        "Highlight the entire page pink and move to the next section without checking what the term means",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sign of a comprehension breakdown to the most helpful fix-up move.",
      pairs: [
        [
          "Realized your eyes scanned two paragraphs while thinking about lunch",
          "Stop, go back to the last clear paragraph, and read or listen actively with a sticky note",
        ],
        [
          "One technical science term makes the whole explanation blurry",
          "Check the glossary or word roots, then reread the sentence substituting plain words",
        ],
        [
          "A multi-step lab direction still feels contradictory even after rereading twice",
          "Flag the exact step and write one specific question for the teacher",
        ],
        [
          "Three historical causes and effects are blending together in your head",
          "Pause and sketch a quick arrow map in the margin before turning the page",
        ],
      ],
    },
    check: {
      prompt:
        "After rereading a tricky math word problem twice, Sam still cannot tell whether 'per remaining crate' applies to the original total or the reduced total. Which fix-up move shows strong self-monitoring?",
      choices: [
        "Circle 'per remaining crate' and ask his teacher or partner one focused question",
        "Say 'I do not understand anything on this whole worksheet' without naming the tricky phrase",
        "Pick whichever multiplication feels easier and turn the paper in without flagging his question",
      ],
      correct: 0,
    },
    reteach:
      "Reading without checking understanding is like driving past a detour sign without noticing the road ended. Put a tiny mental—or visual—traffic light on your bookmark: Green means 'I could explain this in my own words,' Yellow means 'Wait, that sentence felt fuzzy.' Whenever the light flashes Yellow, never push through on autopilot—stop right there, reread or replay audio, unpack one tricky word, sketch a quick margin diagram, or tag a crisp question to ask.",
    transfer: {
      setting: "After-school strategy game club",
      prompt:
        "At board-game club, Lena is reading the setup manual aloud for a new cooperative game. Halfway through the 'Resource Trade' paragraph, both she and her partner look puzzled about when players draw event cards. How should Lena apply comprehension monitoring here?",
      choices: [
        "Keep reading the next four pages of advanced game rules without sorting out Resource Trade turns",
        "Put the setup manual back inside the box and invent unrelated rules that ignore event cards",
        "Pause at 'Resource Trade,' reread turn bullets aloud together, and check the diagram",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "While reading a geography section on rain shadows, Eli notices he can repeat the phrase 'leeward slope' aloud, yet he cannot explain why one side of the mountain is dry while the other is lush. Which sequence demonstrates effective comprehension monitoring and repair?",
      choices: [
        "Jump straight to the chapter quiz because recognizing vocabulary on sight shows understanding",
        "Pause, reread how moist air cools and drops rain, sketch arrows, and explain it aloud",
        "Erase his margin notes and practice spelling 'leeward' five times in neat cursive lines",
      ],
      correct: 1,
      rubric: {
        what: "Detect when reading comprehension breaks down and apply a matching fix-up strategy",
        notYet:
          "Continues reading past unclear passages without noticing loss of meaning or leaves confusing parts unresolved.",
        partly:
          "Notices confusion when asked to explain a passage, yet needs prompting to select a targeted reread, note, or question fix-up.",
        yes: "Independently pinpoints where understanding stopped and applies rereading, annotation, glossary/audio, or a specific question to recover meaning.",
      },
    },
  },

  "aivo.executive-function.7.one-source-of-truth": {
    materials:
      "master assignment tracker (single planner or digital task board), daily reconciliation checklist (Portal / Paper / Messages / Whiteboard), and highlighter",
    teach:
      "In seventh grade, assignment details rarely arrive in one neat place: a worksheet goes in your folder, a rubric posts on the online portal, a due-date change comes via class message, and a quiz notice gets written on the whiteboard. Trying to check four separate spots every evening creates confusion and missed updates. Maintaining ONE source of truth means picking a single master record—paper agenda, digital table, or accessible task app—and taking five minutes every day to reconcile every channel into that one list.",
    guided: {
      prompt:
        "On Wednesday, Maya's paper math syllabus lists a quiz for Thursday, her online portal still shows Thursday, yet her teacher sent a class message moving the quiz to Friday and adding Page 92 review. How does she maintain one source of truth?",
      choices: [
        "Leave all three channels untouched and guess which announcement arrived most recently Thursday",
        "Update her single master planner to 'Math Quiz: Fri + p. 92' during her daily sweep",
        "Track math strictly on paper, science on the portal, and English in messages without merging",
      ],
      correct: 1,
      hint: "Merge the newest confirmed change into your single master list during a daily reconciliation routine.",
    },
    practice: {
      prompt:
        "Noah checks his school portal every evening, yet twice this month he missed assignments that his art and history teachers handed out only on printed paper or mentioned during class wrap-up. What is missing from his reconciliation routine?",
      choices: [
        "A daily sweep folding paper handouts and board notes into his single master list",
        "A second separate online portal account configured to email duplicate alerts for art class",
        "Deleting his school portal app so he relies exclusively on hallway chats with classmates",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each incoming assignment channel to how it gets folded into your single source of truth daily.",
      pairs: [
        [
          "Printed project rubric handed out in science class",
          "Enter the title and due date in the master tracker and file the sheet in Science",
        ],
        [
          "Teacher portal message shifting a due date from Tuesday to Thursday",
          "Edit the existing master-tracker entry so only the confirmed Thursday date stays active",
        ],
        [
          "Whiteboard reminder photographed at the end of Period 5",
          "Transcribe the task into the master list during after-school check-in and delete the photo",
        ],
        [
          "Auto-posted portal item that was already turned in on paper in class",
          "Mark it complete on the master tracker so it stops cluttering active work",
        ],
      ],
    },
    check: {
      prompt:
        "Why does reconciling paper, portal, and messages once a day at a fixed time (like right after school) prevent errors better than checking each source randomly?",
      choices: [
        "Because school portals lock student accounts out unless they sign in right at 3:30 PM daily",
        "Because checking sources randomly deletes paper handouts and pauses teacher portal messages",
        "Because one predictable sweep catches conflicts and additions before you start working",
      ],
      correct: 2,
    },
    reteach:
      "Imagine a restaurant kitchen where orders arrive by phone, tablet, and counter slips—if the chef never puts them onto ONE order rail, dishes get forgotten or cooked twice! Pick your single order rail (paper planner, digital checklist, or visual board). Spend five calm minutes right after school scanning four sources in order: (1) folder papers, (2) portal dashboard, (3) teacher messages, (4) board photos. Put every real task and updated deadline onto your one rail, then work strictly from there.",
    transfer: {
      setting: "Youth community volunteer shifts",
      prompt:
        "Keisha volunteers at an animal shelter where shift openings arrive in group emails, urgent time swaps appear in a volunteer chat, and her initial schedule sits on a printed fridge sheet. How can she keep one source of truth?",
      choices: [
        "Merge email shifts, chat swaps, and fridge dates into one calendar each evening",
        "Follow only the printed fridge sheet because printed calendars feel simpler than group chats",
        "Keep every channel separate and scan both email and chat five minutes before leaving home",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At 3:45 PM, Devon opens his master planner and reconciles three channels: his backpack holds a printed lab sheet due Friday, the portal lists ELA reading due Thursday, and a teacher message clarifies that Friday's lab sheet only requires Part A this week. Which master-list update demonstrates full reconciliation?",
      choices: [
        "Copy the ELA portal item into his planner while leaving the lab handout and message separate",
        "Log 'ELA reading (Thu)' and 'Lab Part A only (Fri)' in his master list, then file the sheet",
        "Cross off both assignments completely because the teacher message revised the printed lab sheet",
      ],
      correct: 1,
      rubric: {
        what: "Reconcile paper handouts, digital portals, and teacher messages daily into one consistent master record",
        notYet:
          "Tracks assignments across disconnected channels with conflicting dates or skips reconciling non-portal items.",
        partly:
          "Copies portal items into a planner, yet overlooks printed handouts or fails to update dates when teacher messages revise them.",
        yes: "Consistently sweeps paper, portal, and message channels daily and merges confirmed tasks and edits into one authoritative record.",
      },
    },
  },

  "aivo.executive-function.7.prep-the-night-before": {
    materials:
      "Night-Before Launch Pad checklist, workspace desk or study caddy, charging station, and sticky First-Cue card",
    teach:
      "Often the hardest part of starting work is not the assignment itself—it is the ten little chores sitting in front of Step 1: hunting for a charger, locating the textbook page, clearing clutter off the desk, and figuring out where you left off. Lowering start-up friction the night before removes those invisible speed bumps while your mind is calm. Laying out your materials, plugging in your device, and leaving one clear 'First Cue' sticky note lets you sit down the next day and step straight into action.",
    guided: {
      prompt:
        "Tomorrow after school, Leo plans to write the second body paragraph of his history essay, yet lately he stalls for 25 minutes hunting for his notes, untangling his charger, and rereading the whole rubric. Which night-before setup removes that predictable starting barrier?",
      choices: [
        "Set an extra loud phone alarm tomorrow afternoon and hope he feels ready to hunt for notes then",
        "Store his laptop inside his closet and leave his history folder buried beneath sports uniforms",
        "Charge his laptop, lay out his outline, and clip a sticky cue: 'Draft Para 2 with Source B'",
      ],
      correct: 2,
      hint: "Stage both the needed materials AND the exact tiny first action the night before.",
    },
    practice: {
      prompt:
        "Every Tuesday morning, Carla leaves home stressed because she cannot find her choir folder, signed permission slip, and charged tablet before the bus arrives. Which five-minute Monday-night routine eliminates that morning friction?",
      choices: [
        "Set her alarm five minutes later so she has fewer morning minutes to worry about missing items",
        "Plug in her tablet by the door and pack her choir folder and signed slip Monday night",
        "Ask her family to search every room Tuesday morning while the school bus pulls down the block",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each predictable starting barrier to the night-before prep move that removes it.",
      pairs: [
        [
          "Wasting 15 minutes tomorrow trying to remember where you stopped in a draft",
          "Leave a one-line sticky cue or comment naming the exact next sentence or step",
        ],
        [
          "Sitting down to study and seeing a 4% battery warning on your laptop or AAC tablet",
          "Dock devices at a fixed charging spot every evening at bedtime",
        ],
        [
          "Stalling because your desk is piled with yesterday's craft scraps and wrappers",
          "Do a two-minute surface sweep at night and set out only tomorrow's first folder",
        ],
        [
          "Skipping morning lab review because graph paper and calculator sit in another room",
          "Place graph paper, calculator, and pencil together in one grab-ready pouch overnight",
        ],
      ],
    },
    check: {
      prompt:
        "Why does setting out a 'First Cue' card—such as 'Open Math p. 114, do #1–3 first'—the night before make starting feel noticeably easier than just leaving a closed backpack on the floor?",
      choices: [
        "It clears both physical searching and the mental hurdle of figuring out where to begin",
        "Teachers inspect students' study desks nightly to verify sticky cues are laid out neatly",
        "Writing a one-line sticky cue automatically cuts the assigned math problem count in half",
      ],
      correct: 0,
    },
    reteach:
      "Think of a chef doing 'mise en place'—chopping veggies and setting bowls out before the stove ever turns on! Five quiet minutes the evening before is your personal launch pad. Plug in devices (laptop, headphones, AAC, or phone charger), set the exact folder or book on a cleared workspace, and leave a tiny First-Cue note (written, typed, or pinned at the top of your screen). Tomorrow-you will thank tonight-you the moment you sit down.",
    transfer: {
      setting: "Saturday morning debate tournament",
      prompt:
        "Ben has a 7:15 AM school-bus departure Saturday for a middle school debate meet. He needs his evidence binder, spare pens, reusable water bottle, and comfortable blazer. Which Friday-evening prep removes morning start-up friction?",
      choices: [
        "Wait until 6:55 AM Saturday to print his evidence sheets and search the laundry room for his blazer",
        "Pack his binder and pens, chill his water bottle, and hang his blazer by his bag Friday",
        "Lay out only his spare pens Friday night and plan to sort his evidence binder on the noisy bus",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tomorrow at 4:00 PM, Priya wants to dive straight into studying for her Friday science test without stalling. Which Wednesday-night prep routine demonstrates strong barrier removal?",
      choices: [
        "Tell herself 'Be more motivated tomorrow at 4:00' without clearing her desk or charging her tablet",
        "Stack every textbook from all six classes onto her desk so she has plenty of options to sort at 4:00",
        "Clear her desk, dock her tablet, open her guide to Section 1, and clip a first-step cue",
      ],
      correct: 2,
      rubric: {
        what: "Lower next-session start-up friction by staging materials, charged tools, and a concrete first cue the evening before",
        notYet:
          "Leaves materials, chargers, and next steps unsorted until the start of the work session, creating recurring launch delays.",
        partly:
          "Stages some supplies the night before when prompted, yet leaves out charging devices or clarifying the exact first step.",
        yes: "Independently prepares workspace, materials, access devices, and a clear first-action cue the evening before a work session.",
      },
    },
  },

  "aivo.executive-function.7.restate-the-discussion": {
    materials:
      "two-column Discussion Anchor card (Speaker + Core Point), sticky notes or tablet/AAC note pad, and seminar discussion prompts",
    teach:
      "In a lively seventh-grade seminar or lab group, it is easy to get so focused on rehearsing what you want to say next that you stop truly holding what the last two speakers contributed. Retaining recent points takes active working-memory tracking—listening for each contributor's main claim and anchoring it with two or three brief keywords mentally or on a small notepad/AAC scratch pad. Being able to restate the last two contributors accurately shows respect and lets you build directly on the group's real conversation.",
    guided: {
      prompt:
        "In a civics discussion on school lunch waste, Speaker 1 (Maya) says, 'Smaller initial portions with free seconds would keep untouched food out of the trash.' Speaker 2 (Eli) adds, 'Adding a share table for sealed apples and milk helps students who are still hungry.' Asked to restate the last two points before adding yours, which summary is accurate?",
      choices: [
        "Maya proposed smaller first portions with free seconds, and Eli proposed a sealed share table",
        "Maya wants to shorten lunch periods by ten minutes, and Eli wants to ban apples and milk at school",
        "Both Maya and Eli agreed that cafeteria portions need zero updates or waste tracking this year",
      ],
      correct: 0,
      hint: "Capture the distinct main idea from Maya AND the distinct main idea from Eli without distorting either.",
    },
    practice: {
      prompt:
        "During an ELA book circle, Speaker 1 (Devon) argues the narrator hid the letter out of loyalty to her brother, while Speaker 2 (Tessa) argues she hid it mainly out of fear of the town council. What helps you hold both points accurately until it is your turn to respond?",
      choices: [
        "Tune out Tessa's comment and silently rehearse your own lines three times so your phrasing stays exact",
        "Interrupt Devon mid-sentence to share your opinion right away before another classmate gets to speak",
        "Anchor two tiny cues—'Devon: brother loyalty' and 'Tessa: council fear'—mentally or on paper",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each group-discussion listening challenge to the working-memory support that helps you retain the last two points.",
      pairs: [
        [
          "Fast speakers jump quickly from one idea to the next",
          "Jot 'Initial + 3-word claim' on a small index card or tablet pad",
        ],
        [
          "Rehearsing your own exact wording crowds out what the current speaker says",
          "Park your idea as a two-word cue on paper, then listen fully to the speaker",
        ],
        [
          "Two speakers share overlapping ideas with one key difference",
          "Link them by contrast: 'Both agree on X, while Speaker 2 adds Y'",
        ],
        [
          "Using AAC or typing takes an extra moment before joining in",
          "Prepare a brief restate frame ('Building on A and B...') while anchoring their keywords",
        ],
      ],
    },
    check: {
      prompt:
        "In science lab, Liam says, 'Our ramp is too steep, so the marble bounces off the track.' Rosa replies, 'Even if we lower the ramp, the curved joint still has a tape bump slowing it down.' Which restatement accurately reflects BOTH speakers?",
      choices: [
        "Liam and Rosa both believe the steel marble is too heavy to roll down any cardboard ramp track",
        "Liam said the steep ramp causes bouncing, and Rosa added that the tape bump slows the curve",
        "Liam wants to layer extra tape onto the curve, and Rosa wants to raise the cardboard ramp higher",
      ],
      correct: 1,
    },
    reteach:
      "Holding two speakers' ideas while waiting to talk is like juggling two bright balls—much easier when you park your own thought on a tiny scratch pad first! Write two words for your own point so you will not lose it, then devote your working memory to the last two contributors using a simple pair frame: '[Name 1] focused on ___, and [Name 2] added/contrasted ___.' Checking your summary with a quick nod from them builds strong, collaborative discussions.",
    transfer: {
      setting: "Student council spirit-week meeting",
      prompt:
        "At student council, Owen proposes a Pajama Day because everyone already owns cozy clothes at home, and Nadia adds that sensory-friendly dress options should be highlighted so nobody feels pressured into scratchy costumes. Before sharing her idea, Priya restates the last two contributions. Which statement hits the mark?",
      choices: [
        "Owen wants to cancel spirit week completely, and Nadia wants every student to buy matching uniforms",
        "Owen likes elaborate costumes best, and Nadia thinks Pajama Day is too complicated for middle school",
        "Owen suggested no-cost Pajama Day, and Nadia stressed comfortable, low-pressure dress options",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a geography seminar on bike lanes, Speaker 1 (Hana) notes that painted lanes near school drop-off zones feel unsafe when cars park in them, and Speaker 2 (Marcus) adds that concrete curbs cost more up front but protect cyclists year-round. Which restatement accurately preserves both speakers' points?",
      choices: [
        "Hana said parked cars make painted lanes unsafe, and Marcus noted curbs cost more yet protect better",
        "Hana asked to close school drop-off zones permanently, and Marcus said concrete curbs cost nothing",
        "Both Hana and Marcus agreed painted bike lines work safely whenever cyclists ride on the sidewalks",
      ],
      correct: 0,
      rubric: {
        what: "Track a group discussion closely enough to accurately restate the last two contributors' main points",
        notYet:
          "Repeats only their own pre-planned opinion or omits/distorts one of the two most recent speakers' points.",
        partly:
          "Accurately recalls the most recent speaker's point, yet drops or merges the preceding speaker's distinct idea.",
        yes: "Accurately and neutrally restates both recent speakers' core points—with or without brief keyword jots or AAC—before adding a connected response.",
      },
    },
  },

  "aivo.executive-function.7.shift-later-steps": {
    materials:
      "written project timeline with movable sticky-note milestones (or digital table), dependency arrows, and due-date anchor",
    teach:
      "A written project plan is a living navigation route, not stone carved once and forgotten. When an early step—like finding credible sources or running a science trial—takes longer than expected, every later step that depends on it gets bumped downstream. Instead of staring at outdated dates in frustration, update the written timeline immediately: slide dependent steps forward, check whether any independent step can happen earlier, and adjust buffer or scope early if the deadline gets tight.",
    guided: {
      prompt:
        "Avery's five-day essay plan was: Monday = research, Tuesday = outline, Wednesday = draft, Thursday = revise, Friday = submit. Research took both Monday and Tuesday (+1 day). Because outlining, drafting, and revising depend on research, how should Avery update the written timeline?",
      choices: [
        "Keep every original date untouched and start revising Thursday even though no draft exists yet",
        "Erase the written timeline completely and work on random essay parts whenever energy strikes",
        "Move outline to Wed, combine drafting and focused edits Thu (or ask early), and check Fri",
      ],
      correct: 2,
      hint: "Move every downstream step that depends on research forward on the written plan so the sequence stays logical.",
    },
    practice: {
      prompt:
        "For a science fair display, Caleb planned: Days 1–5 grow bean seedlings, Day 6 measure final heights, Day 7 plot line graph, Day 8 print labels and mount board. Because the classroom was cool, seedlings needed 7 days instead of 5 (+2 days). Which steps must shift forward by 2 days?",
      choices: [
        "Measuring, graphing, and mounting data labels shift 2 days; board titles can still prep early",
        "Only Day 6 measuring shifts forward; he should plot the final line graph before measuring plants",
        "Zero dates move because Day 8 can absorb measuring, graphing, printing, and mounting at once",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each early-step project delay to the logical timeline adjustment.",
      pairs: [
        [
          "Interviewing a community mentor moved from Monday to Wednesday",
          "Shift quote selection and script editing after Wednesday; draft intro background Monday",
        ],
        [
          "3D-printer queue delayed prototyping by one day",
          "Slide testing and redesign forward one day and trim optional paint finish",
        ],
        [
          "Outline took an extra evening on a two-week research paper",
          "Slide drafting by one evening into the planned weekend buffer day",
        ],
        [
          "Two delays pushed dependent steps past the Friday class deadline",
          "Update the plan visibly and email the teacher Wednesday to discuss scope or pacing",
        ],
      ],
    },
    check: {
      prompt:
        "Why is physically editing or moving sticky notes on your project timeline after a delay better than leaving the old dates written down?",
      choices: [
        "Because teachers give automatic bonus points for every sticky note slid across a calendar",
        "Because revised dates show true dependencies and signal early when to adjust scope or ask",
        "Because leaving outdated dates on paper causes digital calendars to lock out future reminders",
      ],
      correct: 1,
    },
    reteach:
      "Think of dependent project steps like dominoes standing in a line—when Domino 1 moves two inches right, Dominoes 2, 3, and 4 have to slide right too! Using movable sticky notes or an editable table makes revising painless. Ask two quick questions whenever a step runs long: (1) Which later steps literally cannot start until this one finishes? Slide those forward. (2) Which small pieces do NOT depend on it (like cover title, bibliography formatting, or materials list)? Knock those out while you wait!",
    transfer: {
      setting: "School yearbook layout deadline",
      prompt:
        "On the middle school yearbook team, photo color-correction ran two days behind schedule. Page layout, caption proofing, and printer upload all wait on finished photos, while the final upload deadline stays Friday. How should the editors shift the plan?",
      choices: [
        "Slide layout and proofing two days, pre-draft captions now, and simplify borders for Friday",
        "Upload empty photo boxes on Wednesday so the original printed timeline dates stay unchanged",
        "Ignore the two-day photo delay until Thursday evening and skip caption proofreading completely",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Simone's original seven-day plan for a biography video due Monday was: Mon research, Tue script, Wed record voice/AAC audio, Thu gather images, Fri edit video, Sat caption check, Sun buffer. Scripting ran through Wednesday (+1 day). Which updated timeline handles the delay cleanly?",
      choices: [
        "Keep recording on Wednesday despite the unfinished script and leave captions out of the final video",
        "Abandon the video schedule and submit raw research notes Monday without updating the teacher",
        "Shift recording to Thu, gather images Fri morning, edit Fri–Sat, and use Sun buffer for captions",
      ],
      correct: 2,
      rubric: {
        what: "Adjust a written project timeline after an early delay by shifting dependent downstream steps accurately",
        notYet:
          "Leaves outdated dates unchanged after a delay or schedules dependent steps before their prerequisites finish.",
        partly:
          "Shifts one immediately following step when prompted, yet leaves later dependent milestones or deadlines out of sync.",
        yes: "Identifies which later steps depend on the delayed task, shifts them cleanly on the written timeline, and uses buffer or parallel prep wisely.",
      },
    },
  },

  "aivo.executive-function.7.summarize-from-memory": {
    materials:
      "short informational paragraphs on index cards, cover sheet, voice-memo or typing/AAC summary pad, and quick-verify rubric",
    teach:
      "When you read a dense paragraph with the text right in front of your eyes, everything feels familiar—which can trick you into thinking you understand it better than you do. Setting the passage face down and summarizing its central message from memory (in speech, writing, typing, or AAC keywords) puts working memory and comprehension to a real, gentle test. Focus on reconstructing the two or three main points in your own words rather than memorizing minor numbers, then flip the text back over to verify what you caught and what slipped.",
    guided: {
      prompt:
        "Read this short passage, then imagine covering it: 'Coastal mangrove forests protect shoreline towns in two major ways. Their dense tangled roots absorb wave energy during tropical storms, reducing erosion. At the same time, the calm shallow water among the roots shelters young fish and crabs from larger ocean predators.' Which from-memory summary captures its central points?",
      choices: [
        "Mangroves weaken storm waves with dense roots and shelter young marine life in calm water",
        "Tropical storms strike only near shallow coastal towns where large ocean predators hunt crabs",
        "Mangroves grow into Earth's tallest trees and thrive mainly along cold northern mountain ridges",
      ],
      correct: 0,
      hint: "Include BOTH major roles of mangrove roots described in the paragraph without inventing extra claims.",
    },
    practice: {
      prompt:
        "After reading and covering a paragraph explaining that honeybee waggle dances communicate both the direction of flowers relative to the sun and how far away the nectar source is, Tariq writes a summary from memory. Which version is the strongest main-point recall?",
      choices: [
        "Honeybees prefer bright yellow petals and often fly in wide circles around wooden hives in July",
        "Honeybees use waggle dances to share both the direction and distance to nectar sources",
        "The short science paragraph held forty-two words and used the term 'waggle' twice near the end",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each from-memory summary habit to whether it strengthens recall or misses the central message.",
      pairs: [
        [
          "Cover the paragraph and restate the two big ideas in your own words",
          "Builds true recall and checks real understanding",
        ],
        [
          "Check back against the text afterward to catch one omitted key point",
          "Builds true recall and checks real understanding",
        ],
        [
          "Copy the exact first and last sentence while staring at the page",
          "Bypasses memory check and relies on copying",
        ],
        [
          "List one minor date while leaving out the paragraph's main claim",
          "Focuses on trivia instead of the central message",
        ],
      ],
    },
    check: {
      prompt:
        "Read and imagine setting aside: 'Ancient Roman aqueducts relied mostly on gravity rather than pumps. Engineers built gentle downward slopes across valleys and tunnels so fresh mountain water flowed steadily for miles into public fountains and baths.' Which recalled summary is faithful without looking back?",
      choices: [
        "Roman engineers invented electric water pumps to push ocean water uphill into private gardens",
        "Public baths across Rome stayed shut down every spring whenever mountain snow melted rapidly",
        "Roman aqueducts used gentle engineered slopes and gravity to carry mountain water to cities",
      ],
      correct: 2,
    },
    reteach:
      "Summarizing from memory works best with a quick 'Read -> Flip -> Tell -> Check' cycle. Read one short paragraph carefully, flip the card or minimize the window, and tell the main message in one or two plain sentences (aloud, typed, sketched, or built with AAC core words) answering: 'What is this about, and what are its main points?' Finally, peek back to verify accuracy—noticing one detail you missed is how your brain locks it in!",
    transfer: {
      setting: "Science museum field-trip briefing",
      prompt:
        "Before entering the planetarium, the guide explains: 'Keep phones dark so night vision adjusts, stay seated once the dome lights dim because aisles are steep, and meet back at the bronze sundial at 1:15.' After walking inside without a handout, Mia summarizes the briefing for her partner. Which recall covers all main points?",
      choices: [
        "The museum sundial is cast in bronze and the planetarium ceiling looks really dramatic in the dark",
        "Keep screens dark for night vision, stay seated on steep aisles, and meet at the sundial at 1:15",
        "Switch phone flashlights on along the steep aisles and meet by the gift shop whenever shows end",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read and imagine covering this paragraph: 'Planting shade trees along city streets lowers summer sidewalk temperatures by blocking direct sunlight and releasing moisture through leaves. Cooler streets reduce air-conditioning demand in nearby buildings and make walking safer during heat waves.' Which from-memory summary accurately reconstructs the core message?",
      choices: [
        "Street trees cool blocks via shade and moisture, cutting cooling demand and aiding safe walks",
        "City sidewalks should be painted dark gray so street trees absorb more sunlight in winter months",
        "Indoor air-conditioning units push cool water vapor through street leaves to shade city blocks",
      ],
      correct: 0,
      rubric: {
        what: "Reconstruct the central ideas of a short just-read paragraph from memory accurately in own words",
        notYet:
          "Copies lines while looking directly at the text, recalls only isolated trivia, or adds points contradicting the paragraph.",
        partly:
          "Recalls one main point from memory after covering the text, yet omits the second core point or needs cues to verify.",
        yes: "Sets the text aside, reconstructs all central points accurately in own words, and verifies completeness against the passage.",
      },
    },
  },

  "aivo.executive-function.7.test-a-start-strategy": {
    materials:
      "Start-Strategy Trial Menu, 5-day Strategy Trial Log (Date / Strategy Used / Got Underway? / Notes), and calm timer or co-working schedule",
    stimulus:
      "Start-Strategy Trial Menu: (A) Five-Minute Rule — agree to work for just 5 low-pressure minutes with permission to pause afterward. (B) Body Doubling — work quietly alongside a classmate, family member, or study group. (C) Tiny First Microstep — open the file and complete just the title and first bullet. Run one chosen strategy for a full week and log the results before deciding.",
    teach:
      "When getting started on homework feels like pushing a heavy door, picking a specific start strategy—such as the five-minute rule, quiet body doubling, or a tiny first microstep—can break the freeze. Just like testing a science hypothesis, though, you cannot judge a strategy from a single random Tuesday. Choose ONE starting support, test it honestly across a full school week while logging whether it helped you get underway, and use your real five-day record to decide whether to keep, refine, or swap it.",
    guided: {
      prompt:
        "Jada picks the Five-Minute Rule to test all week on after-school math and English. Her five-day log shows: Monday (started & kept going 25 min), Tuesday (started & kept going 20 min), Wednesday (paused at 5 min because tired, restarted after snack), Thursday (started & kept going 30 min), Friday (started & finished). What does her weekly log support?",
      choices: [
        "Drop the Five-Minute Rule completely because Wednesday included a short snack pause after five minutes",
        "Keep the Five-Minute Rule because it got her started daily and built momentum four of five days",
        "Rotate to a brand-new starting strategy every single afternoon next week without logging results",
      ],
      correct: 1,
      hint: "Look across all five recorded days to see the overall pattern rather than expecting perfection on every single day.",
    },
    practice: {
      prompt:
        "Omar tries quiet body doubling at the library on Monday, yet a loud group sits nearby and distracts him. He immediately says, 'Body doubling never works for me!' What is the fairer way to evaluate a starting strategy?",
      choices: [
        "Conclude that zero starting strategies can help him and stop logging task initiation altogether",
        "Blame himself for noticing loud chatter and avoid the library or quiet study partners permanently",
        "Complete a full five-day trial in a quieter co-working spot and log results before deciding",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each five-day strategy trial outcome to the most reasonable next decision.",
      pairs: [
        [
          "Five-Minute Rule launched work smoothly 4 out of 5 days",
          "Keep the strategy as a regular starting routine",
        ],
        [
          "Body doubling with close friends led to chatting 5 out of 5 days",
          "Adjust the condition (try silent co-working with an adult or swap strategies)",
        ],
        [
          "Tiny Microstep worked on essays (3/3) but felt unneeded on short math sets",
          "Keep Tiny Microstep specifically for writing and long-project starts",
        ],
        [
          "Tried a strategy only once on a half-day with no log notes",
          "Run a complete five-day trial with daily notes before judging it",
        ],
      ],
    },
    check: {
      prompt:
        "Why does logging a quick note each day—such as 'Started within 2 min; felt less heavy'—matter during a one-week strategy trial?",
      choices: [
        "End-of-week recall magnifies one hard day, whereas daily logs show true overall value",
        "Task-initiation strategies only become effective when written in blue ink inside a spiral pad",
        "Daily check notes automatically double your homework output in half the usual study minutes",
      ],
      correct: 0,
    },
    reteach:
      "Treat starting strategies like trying on running shoes—you need a few real walks to know if they actually fit! Pick ONE strategy from the menu that sounds genuinely doable for you (voice/AAC check-ins, visual timers, and quiet co-working all count equally). Test it across five school days, jot a quick thumbs-up/middle/down plus one short reason each day, and on Friday look at the whole row to decide: Keep, Tweak, or Try Next.",
    transfer: {
      setting: "Weekly guitar practice trial",
      prompt:
        "Amara wants to practice guitar after school without putting it off until bedtime. She chooses a Tiny First Microstep—'Place guitar on stand and play one 60-second warm-up chord'—and logs her results for seven days: she practiced 15+ minutes on six of seven days. What should her log tell her?",
      choices: [
        "Drop the warm-up microstep completely because day four lasted just two short practice minutes",
        "Discard her seven-day practice log and purchase a fancier digital metronome instead of logging",
        "Keep the 60-second warm-up cue because her weekly record shows it reliably lowered friction",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Marcus tests body doubling with his best friend on video chat for one week. His log reads: Mon (chatted 20 min, started late), Tue (chatted 15 min, switched off), Wed (worked 5 min then joked), Thu (chatted 25 min), Fri (forgot assignment while talking). Which evidence-based decision shows strong evaluation?",
      choices: [
        "Keep video-chatting with his best friend next week and hope willpower blocks out all the joking",
        "Use the log to drop social video chat and test silent co-working or the Five-Minute Rule next",
        "Decide starting supports never work for anyone and go back to delaying assignments until late night",
      ],
      correct: 1,
      rubric: {
        what: "Give a chosen task-initiation strategy a full-week trial, log results daily, and make an evidence-based keep/tweak/swap decision",
        notYet:
          "Rejects a strategy after a single snag or repeats an unhelpful approach without tracking daily evidence.",
        partly:
          "Tries a strategy for several days, yet makes a keep-or-drop judgment from mood rather than reviewing the full week's log.",
        yes: "Tests one chosen start strategy consistently across a week, records objective daily notes, and decides to keep, tweak, or swap based on the data.",
      },
    },
  },

  "aivo.executive-function.7.weigh-two-ideas": {
    materials:
      "Two-Explanation Evidence T-Chart (Explanation A / Explanation B / Decisive Evidence to Check), sticky notes, and inquiry scenario cards",
    teach:
      "When something unexpected happens—a science trial goes sideways, club attendance drops, or two historical sources disagree—our brains love grabbing the very first explanation that pops up and stopping there. Flexible thinkers intentionally hold TWO plausible explanations open at the same time and ask: 'What specific evidence would tell Explanation A apart from Explanation B?' Looking for discriminating evidence keeps you curious, prevents snap judgments, and leads to far sharper problem-solving.",
    guided: {
      prompt:
        "Over a long weekend, the classroom basil plant wilted badly. Explanation A: heat from the sunny radiator dried the soil completely. Explanation B: extra watering Friday left the roots waterlogged and rotting. What evidence would actually decide between A and B?",
      choices: [
        "Check soil moisture two inches down and inspect whether roots are dry or soggy",
        "Count how many fresh green basil leaves grew on the potted plant back in September",
        "Ask classmates to vote on which explanation sounds more likely without checking the pot",
      ],
      correct: 0,
      hint: "Pick a direct check whose result would look completely different under Explanation A versus Explanation B.",
    },
    practice: {
      prompt:
        "In November, print-book checkouts at the school library fell 30%. Explanation A: students are reading less overall because sports started. Explanation B: students shifted to checking out e-books on the new library app. Which evidence separates Explanation A from Explanation B?",
      choices: [
        "Ask the school librarian which bookmark colors students picked up most often during October",
        "Compare November e-book checkouts with October's to see if digital reading replaced print",
        "Recount only November's print-book shelf totals even though that figure already fell 30%",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of competing explanations to the decisive evidence that distinguishes between them.",
      pairs: [
        [
          "Laptop won't charge: broken wall outlet vs damaged charger cable",
          "Plug a known working lamp into the outlet and test the charger in another outlet",
        ],
        [
          "Cookies burned on bottom: oven runs too hot vs dark metal baking sheet",
          "Check oven temperature with a thermometer and bake one test batch on a light sheet",
        ],
        [
          "History town moved uphill in 1890: river flooding vs new railroad route",
          "Check 1888–1891 town flood records alongside railroad construction maps",
        ],
        [
          "Students missed math quiz items: unfamiliar vocabulary vs calculation slips",
          "Compare accuracy on plain-number items versus word-problem items on the same quiz",
        ],
      ],
    },
    check: {
      prompt:
        "A science group notices their paper helicopter spins slower than yesterday's model. Idea 1: heavier cardstock paper slowed the spin. Idea 2: shorter rotor blades changed the spin. Why is checking 'Did we build it in Room 204?' unhelpful evidence?",
      choices: [
        "Room 204 is identical under both ideas, so it cannot separate weight from blade length",
        "Middle school science groups are never permitted to test more than one hypothesis at once",
        "Cardstock weight and shorter blades always produce the exact same helicopter descent speed",
      ],
      correct: 0,
    },
    reteach:
      "Holding two ideas open at once is like keeping two doors unlocked while you look for the right key. Draw a quick Y-chart: write Explanation A on the left branch, Explanation B on the right branch, and write 'Decisive Test' at the bottom stem. Ask: 'If A is true, what would I expect to see? If B is true, what different clue would appear?' Any check that predicts different outcomes for A and B is gold!",
    transfer: {
      setting: "School garden solar fountain",
      prompt:
        "The school garden's small solar fountain stopped pumping at noon. Idea A: algae clogged the pump intake filter. Idea B: a loose wire broke power from the solar panel. Which check best distinguishes Idea A from Idea B?",
      choices: [
        "Order a brand-new solar fountain right away without inspecting the pump or testing the wires",
        "Check if the motor hums in sunlight and inspect the intake screen for algae buildup",
        "Measure how many centimeters the tomato vines beside the garden fountain grew since Monday",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Attendance at seventh-grade art club dropped from 18 students to 9 students this month. Idea A: the new Thursday time conflicts with spring track practice. Idea B: students missed the room-change announcement posted only on one hallway bulletin board. Which response holds both ideas open and identifies decisive evidence?",
      choices: [
        "Move art club straight back to Tuesday right away without asking any absent member why",
        "Conclude that seventh graders lost interest in art and cancel all remaining spring meetings",
        "Check how many absent members joined track and ask whether they saw the new room notice",
      ],
      correct: 2,
      rubric: {
        what: "Hold two competing explanations open simultaneously and name concrete evidence that distinguishes between them",
        notYet:
          "Commits immediately to a single assumption or proposes checks that give the same result under both explanations.",
        partly:
          "Lists two possible explanations when prompted, yet suggests general observations that do not cleanly separate them.",
        yes: "Maintains two plausible competing explanations without premature closure and identifies specific discriminating evidence.",
      },
    },
  },

  // ===========================================================================
  // GRADE 8 (13 skills)
  // Key balance: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.8.adapt-known-method": {
    materials:
      "Keep-and-Change Method Adapter sheet, familiar study tool (such as two-column notes or C-E-R organizer), and new-course task brief",
    teach:
      "When you hit an unfamiliar eighth-grade assignment, you rarely need to invent a brand-new workflow from zero. Flexible thinkers borrow a method that already works well for them in one subject and adapt it purposefully to the new task. The key skill is stating clearly what stays the same—the core structure that helps your brain—and what changes so the tool truly fits the new discipline's demands.",
    guided: {
      prompt:
        "Elena uses two-column notes well in History (dates and key terms on the left; event details on the right; two-sentence summary below). Now she wants to adapt this method for eighth-grade Algebra worked examples. What should she keep and what should she change?",
      choices: [
        "Keep the two-column layout and copy history dates onto her algebra page so both notebooks match",
        "Keep cue/work/summary sections; change left column to 'Why this step works' and summary to tips",
        "Discard two-column notes completely and scatter algebra scratch work across blank pages unlabeled",
      ],
      correct: 1,
      hint: "Keep the helpful three-part structure while changing the column labels to match algebraic reasoning.",
    },
    practice: {
      prompt:
        "Marcus relies on Claim-Evidence-Reasoning (C-E-R) outlines for English essays using literary quotes as evidence. Now he has a physics lab conclusion about ramp friction. Which adaptation clearly names what stays and what changes?",
      choices: [
        "Keep C-E-R unchanged and insert quotes from a short story about hills as his lab evidence",
        "Drop the Reasoning paragraph because science lab reports list raw measurements with no commentary",
        "Keep Claim-Evidence-Reasoning, swapping literary quotes for measured trial data and limits",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each familiar study method to a smart adaptation for a brand-new subject demand.",
      pairs: [
        [
          "Vocab flashcards (word on front, definition on back) -> adapting for Geometry theorems",
          "Keep two-sided retrieval; change front to a labeled diagram and back to theorem name + example",
        ],
        [
          "Essay peer-review checklist -> adapting for a group coding project",
          "Keep clear rubric checkboxes; change grammar items to input tests, edge cases, and code comments",
        ],
        [
          "Spaced 10-minute reading schedule -> adapting for Spanish speaking/typing dialogues",
          "Keep short spaced blocks; change reading pages to practicing two conversational prompts per block",
        ],
        [
          "Color-coded timeline for History -> adapting for a multi-step Biology experiment",
          "Keep visual left-to-right milestones; change centuries to lab days, inputs, and observation checks",
        ],
      ],
    },
    check: {
      prompt:
        "Why is explicitly stating 'what I kept' and 'what I changed' helpful when adapting a familiar method to a new type of problem?",
      choices: [
        "Naming both preserves what helps while preventing leftover old habits from clashing",
        "Eighth-grade rubrics require every student to reuse the identical note sheet across classes",
        "Adapted study tools work properly only after erasing every element of the original method",
      ],
      correct: 0,
    },
    reteach:
      "Adapting a study method is like taking your favorite backpack from a school day to a weekend hike: you keep the sturdy straps and main compartment, yet swap textbooks for a water bottle and trail map! Draw two short columns before beginning a new task type: 'Keep' (what already helps my focus or memory) and 'Change' (what this new problem actually asks for). That quick two-minute bridge transfers your strengths across every subject.",
    transfer: {
      setting: "Family weekend camping packing list",
      prompt:
        "Avery already uses a dependable five-category checklist for school field trips (Documents, Clothes, Gear, Snacks, Tech). Now Avery is helping pack for a two-night family camping trip. How should Avery adapt that known method?",
      choices: [
        "Use the school field-trip checklist unchanged and pack a graphing calculator and class binder",
        "Keep the five categories, swap Documents for Permits, and update Gear for tent and rain layers",
        "Skip packing lists completely because outdoor weekend trips cannot be sorted into categories",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Nadia normally prepares for Friday vocabulary quizzes by splitting 20 words into four 5-word spaced-retrieval sets across Monday through Thursday. Now she faces an open-ended civic presentation due in two weeks. Which adaptation demonstrates thoughtful method transfer?",
      choices: [
        "Memorize twenty random civic dictionary definitions Monday through Thursday instead of drafting slides",
        "Drop spaced scheduling altogether and assemble the whole civic presentation late the night before",
        "Keep four-part spaced chunking, swapping word drills for research, outline, visuals, and practice",
      ],
      correct: 2,
      rubric: {
        what: "Adapt a familiar organizational or study method to a new problem domain while articulating what stayed and what changed",
        notYet:
          "Applies an old method rigidly without fitting new task demands, or discards useful strategies completely when a task looks unfamiliar.",
        partly:
          "Modifies a familiar strategy for a new task with hints, yet struggles to articulate why specific elements were kept or changed.",
        yes: "Transfers a familiar method cleanly to a new problem type and clearly states which effective parts were kept and which parts changed.",
      },
    },
  },

  "aivo.executive-function.8.add-buffer-time": {
    materials:
      "multi-step project map, Risk-Flag stickers (External Dependency / New Tool / Shared Equipment), and milestone calendar",
    teach:
      "Adding buffer time to a multi-step eighth-grade project works best when you place that contingency space strategically rather than sprinkling minutes at random. Look across your planned steps and mark the specific points where delays are genuinely likely—waiting on a shared 3D printer, scheduling an adult interview, learning new video-editing software, or merging teammates' files. Placing extra time right after those high-uncertainty steps absorbs real-world snags without pushing your final deadline off track.",
    guided: {
      prompt:
        "For an eight-day video documentary, Samir lists four phases: (1) choose fonts for the title card, (2) interview a local librarian, (3) edit and export audio/captions in a brand-new app, and (4) save the exported file to his class folder. Which two steps most need marked buffer time?",
      choices: [
        "Steps 2 and 3, because scheduling an interview and using new export software risk delays",
        "Steps 1 and 4, because picking one font and saving a file always take several unpredictable days",
        "None of the phases need buffer time because eight days always unfold without technical snags",
      ],
      correct: 0,
      hint: "Spot which phases rely on outside schedules or unfamiliar tools where unexpected snags commonly happen.",
    },
    practice: {
      prompt:
        "In STEM engineering, Maya's group has ten days to design, 3D-print, test, and refine a bridge clip. Only one 3D printer serves three eighth-grade classes, so print queues frequently back up by a day or two. Where should Maya schedule contingency buffer?",
      choices: [
        "Place two extra buffer days after turning the finished bridge clip in to her STEM teacher",
        "Flag 3D printing as high-risk and place a two-day buffer right after submitting the file",
        "Drop the testing phase entirely so the group never has to schedule around printer queues",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each multi-step project phase by whether it carries high delay uncertainty (needs targeted buffer) or low routine uncertainty.",
      pairs: [
        [
          "Waiting for a community mentor to reply and confirm an interview slot",
          "High delay risk — place contingency buffer here",
        ],
        [
          "Combining four group members' separate slide files and syncing captions",
          "High delay risk — place contingency buffer here",
        ],
        [
          "Typing your name, date, and class period on a cover header",
          "Low routine risk — standard minutes suffice",
        ],
        [
          "Placing completed lab handouts into your color-coded binder pocket",
          "Low routine risk — standard minutes suffice",
        ],
      ],
    },
    check: {
      prompt:
        "Why is marking specific uncertain steps and placing buffer right behind them more reliable than hoping to 'make up any lost time on Sunday night'?",
      choices: [
        "Because middle schools forbid students from working on group projects over any weekend day",
        "Because Sunday night automatically provides double the alert study hours of weekday afternoons",
        "Because mid-project buffers catch snags early while teachers and shared gear stay reachable",
      ],
      correct: 2,
    },
    reteach:
      "Think of project buffer like shock absorbers placed right over a car's wheels where bumps actually hit! Before finalizing any multi-step schedule, run a 60-second 'Bump Scan' and place a yellow flag beside any step that involves (a) another person, (b) shared tech/printers, (c) a tool you have never used before, or (d) an experiment that might need a second trial. Tuck an extra day or extra work block right behind each flagged step so bumps stay smooth.",
    transfer: {
      setting: "School literary magazine print deadline",
      prompt:
        "The student literary magazine team must collect artwork submissions from twenty classmates, format the pages, proofread captions, and send files to the school print shop by Friday. Where should the editors mark their biggest contingency buffer?",
      choices: [
        "Behind artwork collection and print formatting, where late files and margin fixes often stall",
        "Only after final printing finishes Friday afternoon, since earlier tasks never face late files",
        "Only behind choosing cover colors, leaving zero gap between collecting files and printing",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Liam is scheduling a two-week history museum exhibit: Day 1–2 choose artifact, Day 3–5 request and review an archival source from the public library, Day 6–8 write exhibit panels, Day 9–10 build display + merge audio QR code, Day 11–14 remaining before due date. Which plan places buffer time most effectively?",
      choices: [
        "Compress all steps into Days 11–14 so Days 1–10 serve as empty open space before launching",
        "Flag the library request (Day 5) and QR audio merge (Day 10), adding a buffer day behind each",
        "Put all extra buffer days on Day 1 for naming the exhibit and zero margin for library or tech waits",
      ],
      correct: 1,
      rubric: {
        what: "Identify high-uncertainty steps in a multi-step schedule and place targeted contingency buffer accordingly",
        notYet:
          "Schedules dependent steps back-to-back with zero contingency space or places buffer only on trivial low-risk tasks.",
        partly:
          "Adds general extra time at the very end of a project when prompted, yet does not mark which intermediate steps carry delay risk.",
        yes: "Flags specific high-uncertainty steps (external dependencies, new tools, shared resources) and inserts proportional buffer right where delays are likely.",
      },
    },
  },

  "aivo.executive-function.8.best-work-conditions": {
    materials:
      "two-week Work Conditions Log (Date / Place / Time / Body & Sensory State / Focus Outcome), colored highlighters, and Personal Conditions Profile card",
    teach:
      "Every learner's brain produces its steadier, clearer work under specific real-world conditions—not a one-size-fits-all textbook rule. One eighth grader thinks clearly at a quiet library carrel at 4:00 PM after a snack, while another writes smoothly at home with soft brown noise and speech-to-text at 7:30 AM. Tracking place, time of day, and physical or sensory state across two full weeks gives you objective personal evidence so you can intentionally recreate the conditions where your work actually clicks.",
    guided: {
      prompt:
        "Tessa reviews her two-week log of 12 homework sessions: all 6 sessions logged as 'steady and clear' occurred at the dining table or school library between 3:45 and 5:15 PM after eating a snack with instrumental audio. Five of 6 sessions logged as 'stalled' occurred after 8:45 PM sitting on her bed with TV chatter nearby. What conditions should she recreate next week?",
      choices: [
        "Study on her bed at 9:00 PM with louder TV noise so she trains herself to ignore chatter",
        "Replace her bedroom chair color without changing study timing, snacks, or TV background noise",
        "Use a table or library around 4:00 PM after a snack with instrumental audio when possible",
      ],
      correct: 2,
      hint: "Look at the three shared factors—place, time, and physical/sensory state—across her six steady sessions.",
    },
    practice: {
      prompt:
        "Devon's two-week log reveals that math sessions during quiet morning advisory went smoothly 4 out of 4 times, whereas math started right after loud PE or on an empty stomach stalled 4 out of 5 times. Which takeaway fits his data?",
      choices: [
        "Place demanding math in quiet rested periods or after a snack and brief reset break",
        "Ask to drop PE class permanently because gym movement causes math slips all week long",
        "Assume one smooth late-evening session outweighs two full weeks of repeated log entries",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pattern found in a two-week work-conditions log to the intentional condition choice it supports.",
      pairs: [
        [
          "Strongest reading focus happens with headphones + read-aloud audio at a bright desk",
          "Set up desk lighting, headphones, and audio before starting long chapters",
        ],
        [
          "Frequent stalls happen whenever homework starts before eating an after-school snack",
          "Build a 15-minute snack and hydration anchor right before opening the planner",
        ],
        [
          "Writing flows smoothly in 25-minute bursts with a stretch break, but drops sharply past 45 minutes straight",
          "Plan 25-minute writing blocks separated by brief movement resets",
        ],
        [
          "Independent study stalls in noisy common rooms yet clicks in a quiet corner with one calm partner",
          "Reserve a quiet corner seat or calm co-working spot for demanding tasks",
        ],
      ],
    },
    check: {
      prompt:
        "Why does analyzing a TWO-WEEK log give a much more trustworthy picture of your best work conditions than remembering just yesterday afternoon?",
      choices: [
        "Because keeping a two-week record automatically lowers nightly homework expectations across courses",
        "Because one day can reflect a fluke or illness, whereas two weeks reveals repeatable patterns",
        "Because teachers only let eighth graders choose a preferred seat after fourteen signed essays",
      ],
      correct: 1,
    },
    reteach:
      "Think of your two-week log as your personal owner's manual! You only need four tiny tags per session (written, typed, tapped on a form, or recorded on AAC): Place, Time, State (hungry/fed, rested/tired, quiet/noisy), and Rating (Smooth / Bumpy). After two weeks, highlight every 'Smooth' row in one color. Notice the winning trio of Place + Time + State—and build your weekly routine around giving yourself those exact conditions on purpose.",
    transfer: {
      setting: "Two-week art portfolio sketching log",
      prompt:
        "Preparing a portfolio for high-school art electives, Priya logs two weeks of sketching sessions. Her log shows crisp line work and enjoyment during Saturday morning natural light with a tidy desk (5/5 smooth), versus cramped frustration late Sunday nights under a dim lamp (0/4 smooth). How should she plan next month's sketches?",
      choices: [
        "Force herself to finish all portfolio sketches late Sunday nights under the dim desk lamp",
        "Ignore lighting and time patterns and buy three fresh sketchbooks waiting for sudden energy",
        "Save bright weekend mornings at a tidy desk for sketching, using dim evenings for organizing",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Here is Jordan's two-week summary: Library 4:00 PM / fed / headphones -> 5 smooth, 0 stalled. Bedroom desk 4:30 PM / fed / quiet -> 3 smooth, 1 stalled. Couch 8:30 PM / tired / phone beside him -> 0 smooth, 5 stalled. Which profile accurately captures Jordan's evidence-based best work conditions?",
      choices: [
        "4:00–4:30 PM at a desk or library seat, fed, with headphones or quiet—not tired couch sessions",
        "Late evening on the living-room couch beside his phone because that row had five logged entries",
        "Any room or hour works equally well for Jordan as long as he rotates chairs every ten minutes",
      ],
      correct: 0,
      rubric: {
        what: "Analyze a two-week work log across place, time, and state to identify and recreate effective personal work conditions",
        notYet:
          "Guesses ideal study conditions from stereotypes or one isolated day without referencing logged evidence.",
        partly:
          "Identifies one helpful condition (such as quiet space) from a log, yet overlooks recurring time-of-day or body-state patterns.",
        yes: "Synthesizes place, time, and physical/sensory state from a two-week record to define and deliberately recreate strong personal work conditions.",
      },
    },
  },

  "aivo.executive-function.8.build-capture-system": {
    materials:
      "Quick-Capture inbox tool (pocket pad, voice/text note, or AAC quick note), master planner, course notebooks, and 5-minute daily transfer routine",
    stimulus:
      "3-Part Personal Capture System: (1) Quick Capture — one low-friction inbox for fleeting reminders, homework details, and hallway notes. (2) Master Planner — dated assignments and action steps across all classes. (3) Daily Transfer Link — a 5-minute end-of-day sweep moving captured notes into the planner or matching class folder so zero commitments depend on memory alone.",
    teach:
      "As eighth-grade commitments multiply—six classes, high-school prep deadlines, clubs, and multi-week labs—relying on raw memory alone is a setup for invisible stress. A dependable personal capture system links two complementary tools: a fast Quick-Capture inbox you can use in five seconds anywhere, connected by a daily sweep to your master planner and course notes. Once you know every commitment lands safely in a trusted system and gets processed daily, your mind stays clear to think deeply instead of frantically rehearsing reminders.",
    guided: {
      prompt:
        "During lunch, Noah's science teacher mentions bringing a plastic bottle Thursday; in Period 5, he thinks of a strong question for his history paper; after school, his coach hands out a tournament form due Friday. How does a connected personal capture system keep all three from slipping?",
      choices: [
        "Hold the bottle and history question mentally while tucking the printed form loosely in his coat",
        "Drop all three into one quick-capture inbox, then sweep them into his planner and notes at 3:45",
        "Jot each item on separate sticky notes placed inside three different folders without syncing them",
      ],
      correct: 1,
      hint: "Follow both halves of the Capture System: capture immediately into one inbox AND connect it daily to planner and notes.",
    },
    practice: {
      prompt:
        "Maya captures great reminders in her phone's Notes app all week—homework tweaks, club sign-ups, and study questions—yet she still misses deadlines because she rarely reopens the Notes app afterward. Which missing link completes her capture system?",
      choices: [
        "A daily 5-minute sweep transferring captured notes into her master planner and course files",
        "Installing three extra note apps so she can distribute reminders across four separate inboxes",
        "Deleting her phone Notes app entirely and going back to memorizing assignments silently in class",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of a personal capture system to the exact job it performs.",
      pairs: [
        [
          "Pocket pad, voice-to-text memo, or AAC quick-capture page",
          "Catches fleeting details in seconds during transitions without breaking flow",
        ],
        [
          "Master planner (paper agenda or digital calendar)",
          "Holds confirmed deadlines, appointments, and scheduled work blocks in one view",
        ],
        [
          "Course notes folder or project doc",
          "Stores subject ideas, source leads, and questions right where you will use them",
        ],
        [
          "Daily 5-minute inbox-to-planner sweep",
          "Connects quick captures to action dates so notes never pile up forgotten",
        ],
      ],
    },
    check: {
      prompt:
        "While taking notes during an English lecture, Eli hears the teacher say, 'Bring two printed copies of your draft Wednesday for peer review.' What is the cleanest way to link his class notes and planner?",
      choices: [
        "Leave the reminder buried halfway down page four of his English notes hoping he rereads it Tuesday",
        "Stop taking English lecture notes completely because planners and notes cannot work side by side",
        "Tag `[ACTION]` in his note margin now, then copy 'Print 2 ELA copies (Wed)' into his planner",
      ],
      correct: 2,
    },
    reteach:
      "Think of a capture system like a mail slot connected to a sorting desk: the mail slot (Quick Capture) makes dropping in a reminder effortless in two seconds, and the sorting desk (your daily 5-minute sweep) moves every piece into either your Master Planner (if it has a date/action) or your Course Notes (if it is reference info). When both halves stay linked, you never have to trust tired end-of-day memory with important commitments.",
    transfer: {
      setting: "School play stage-crew production",
      prompt:
        "As assistant stage manager, Chloe hears prop changes from the director during rehearsal, receives lighting notes by email, and writes cue timings in her script margin. Which setup keeps every production commitment reliable?",
      choices: [
        "Rely on recalling verbal prop changes until Thursday dress rehearsal because writing feels extra",
        "Log verbal cues on one rehearsal pad and transfer all updates into the master checklist nightly",
        "Jot changes on stray tape strips stuck to backstage flats without ever merging them into one list",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Darius wants to make sure zero eighth-grade assignments, club tasks, or teacher follow-ups depend on memory alone. Which system design demonstrates a complete, connected capture system?",
      choices: [
        "Keep one fast inbox (pad, voice, or AAC), tag class-note actions, and sweep daily into one planner",
        "Buy four separate notebooks for ideas and leave them unopened on his desk while trusting raw memory",
        "Log assignments only when urgent and skip verbal hallway reminders until a teacher emails home",
      ],
      correct: 0,
      rubric: {
        what: "Build and maintain a connected capture system linking quick notes to a master planner so no commitment relies on memory alone",
        notYet:
          "Relies on unaided recall for verbal reminders or captures loose notes that never connect back to a dated planner.",
        partly:
          "Uses a planner or quick notes separately, yet skips the daily transfer link so captured details stay stranded in margins.",
        yes: "Maintains a low-friction capture inbox linked via a daily sweep to a unified planner and course notes so every commitment lands reliably.",
      },
    },
  },

  "aivo.executive-function.8.build-weekly-schedule": {
    materials:
      "7-day Monday–Sunday weekly schedule grid, color blocks (Fixed Commitments / Focused Work / Rest & Recovery), and week-end review box",
    teach:
      "By eighth grade, juggling classes, long projects, sports or arts, family responsibilities, and genuine rest takes zooming out from a single evening to the entire seven-day week. A sustainable weekly schedule starts by anchoring non-negotiables—school hours, sleep, meals, practices, and protected recovery blocks—before placing homework and project sessions into realistic open pockets. Building rest directly into the plan is not slacking; it is what makes the schedule genuinely followable from Monday all the way through Sunday.",
    guided: {
      prompt:
        "On Sunday evening, Mateo maps his upcoming week: basketball runs Tuesday and Thursday (3:30–5:30 PM), tutoring is Wednesday (4:00–5:00 PM), family game night is Friday evening, and a big civics paper is due next Monday. Which seven-day plan balances obligations and recovery cleanly?",
      choices: [
        "Leave Monday through Saturday completely open and schedule a nine-hour civics marathon Sunday night",
        "Cut meals and sleep on Tuesday and Thursday so every single evening holds three straight study hours",
        "Anchor practices, sleep, and Friday rest first, spread civics onto Mon/Wed/Sat, and protect Sunday",
      ],
      correct: 2,
      hint: "Anchor fixed commitments and real recovery time first, then spread heavy project work onto lighter days.",
    },
    practice: {
      prompt:
        "While reviewing her draft weekly schedule on Sunday, Simone notices Thursday has orchestra until 5:15 PM, a Friday math test, AND a Friday Spanish quiz—leaving almost no evening space Thursday. How should she rebalance the full week?",
      choices: [
        "Quit orchestra rehearsals permanently whenever any school quiz or unit test falls on a Friday",
        "Front-load math and Spanish review on Mon–Wed so Thursday needs only a brief refresher",
        "Keep Thursday overloaded anyway and stay awake past midnight reviewing both subjects after rehearsal",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each weekly-scheduling principle to how it keeps a full Monday–Sunday plan sustainable.",
      pairs: [
        [
          "Blocking sleep, meals, travel, and activities first",
          "Reveals true open work hours instead of imaginary free time",
        ],
        [
          "Reserving at least one genuine guilt-free recovery block on the weekend",
          "Prevents burnout and makes following the weekday plan realistic",
        ],
        [
          "Spreading Friday test prep across lighter Monday–Wednesday slots",
          "Protects busy rehearsal or practice evenings from last-minute overload",
        ],
        [
          "Doing a 3-minute midweek check-in on Wednesday evening",
          "Lets you adjust Thursday–Sunday calmly if an unexpected assignment pops up",
        ],
      ],
    },
    check: {
      prompt:
        "Why do weekly schedules that pack every single free hour from 3:30 PM to 9:30 PM with solid work usually collapse by Wednesday?",
      choices: [
        "They leave zero room for rest, snacks, new assignments, or natural evening energy dips",
        "Middle school policies prohibit students from scheduling any homework sessions on Tuesdays",
        "Marking recovery breaks on a weekly grid removes hours required for core academic subjects",
      ],
      correct: 0,
    },
    reteach:
      "Picture your seven-day week like a well-balanced battery budget: output (classes, practices, chores, homework) has to pair with recharge (sleep, meals, hobbies, quiet downtime). Every Sunday, spend ten minutes blocking four layers in order: (1) Fixed events & sleep, (2) Recharge & family/fun anchors, (3) Daily homework pockets, (4) Larger project milestones on your lighter days. Check in briefly midweek so small tweaks keep the whole week humming.",
    transfer: {
      setting: "Summer youth camp junior-helper week",
      prompt:
        "During summer break, Owen works mornings as a camp junior helper Monday through Friday (8:30–12:30), has swim lessons Tuesday/Thursday afternoons, wants to read two summer-reading books, and needs real rest before the weekend. Which weekly layout fits best?",
      choices: [
        "Schedule reading for five straight hours after every swim lesson and leave zero downtime all week",
        "Leave both summer-reading books unscheduled until the night before school opens in late August",
        "Anchor camp and swim first, place 40-min reads Mon/Wed/Fri afternoons, and protect evenings/Sat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three Monday–Sunday plans for an eighth grader with band (Mon/Wed), soccer (Tue/Thu), a Friday lab report, and a Monday novel discussion. Which weekly schedule demonstrates balanced obligations and recovery?",
      choices: [
        "Plan A: Labels every weekday 4:00–9:00 PM 'Study nonstop' with zero meals, breaks, or weekend notes",
        "Plan B: Anchors band, soccer, and sleep; spreads lab/reading on light slots; protects Fri/Sun rest",
        "Plan C: Maps band and soccer cleanly, then pushes all lab and novel tasks to Sunday 6:00–11:00 PM",
      ],
      correct: 1,
      rubric: {
        what: "Construct and follow a realistic seven-day schedule integrating academics, activities, and protected recovery time",
        notYet:
          "Overpacks every open hour with no rest, omits fixed commitments, or defers all weekly tasks onto one night.",
        partly:
          "Plots fixed activities and homework across several days, yet omits recovery blocks or ignores midweek bottlenecks.",
        yes: "Builds a realistic full-week schedule anchoring fixed events and genuine recovery first, distributing work across lighter days, and checking in midweek.",
      },
    },
  },

  "aivo.executive-function.8.clear-one-distraction": {
    materials:
      "Pre-Session Friction Checklist, phone parking spot or Do-Not-Disturb toggle, browser tab-cleaner / focus mode, and workspace reset tray",
    teach:
      "Trying to ignore a buzzing phone sitting two inches from your hand—or ten glowing video and chat tabs at the top of your screen—drains mental energy before you even write sentence one. Skilled self-regulators do not rely on willpower alone; they modify their environment BEFORE starting focused work. Naming one specific distraction that regularly interrupts you and clearing it up front (parking the phone in another room, closing extra tabs, or putting on quiet headphones) makes staying engaged dramatically easier.",
    guided: {
      prompt:
        "Whenever Caleb opens his Chromebook to draft a history essay, group-chat notifications pop up in the corner every three minutes and pull him away for fifteen minutes at a time. What pre-start change targets this exact barrier directly?",
      choices: [
        "Close chat tabs and enable Do-Not-Disturb mode (or full-screen focus view) before typing sentence one",
        "Keep the group chat open on half the screen and promise himself he will resist clicking any message",
        "Reorganize his bookshelf across the bedroom while leaving browser notifications turned on full volume",
      ],
      correct: 0,
      hint: "Modify the specific digital trigger causing the interruptions before beginning the essay.",
    },
    practice: {
      prompt:
        "During math homework at home, Aria checks her phone every time it lights up on her desk—even on silent—turning a 25-minute worksheet into an hour. Which single environmental change removes that pull most reliably?",
      choices: [
        "Flip the phone face up beside her calculator so she can see notifications without picking it up",
        "Tell herself she should have stronger discipline while keeping the phone in her sweatshirt pocket",
        "Charge her phone in another room or a hallway basket for the duration of the 25-minute math block",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each named workspace distraction to the targeted pre-start modification that clears it.",
      pairs: [
        [
          "Frequent text pings and lock-screen previews on your phone",
          "Enable Focus/DND and park the phone out of reach in another room",
        ],
        [
          "Twelve open video, game, and shopping tabs beside your class document",
          "Close unrelated tabs or open a clean single-tab study window before starting",
        ],
        [
          "Kitchen conversations and blender noise while reading dense science text",
          "Put on noise-reducing headphones or move to a quieter corner desk",
        ],
        [
          "Stacks of comic books, art scraps, and unopened mail covering the work surface",
          "Clear everything off the desk except the exact assignment and tools needed right now",
        ],
      ],
    },
    check: {
      prompt:
        "Why is physically moving a phone out of reach or closing extra tabs BEFORE starting work more effective than keeping them visible and relying purely on willpower?",
      choices: [
        "Because schools remotely disable home Wi-Fi whenever a phone sits beside an open math binder",
        "Because changing your setup removes pull cues instead of draining focus fighting alerts",
        "Because willpower strategies apply strictly to math sheets and never to reading or writing",
      ],
      correct: 1,
    },
    reteach:
      "Think of clearing one distraction like closing the classroom door when a loud hallway band marches past—you do not sit there scolding yourself for hearing trumpets, you simply shut the door! Before your next focused work block, name ONE concrete barrier ('phone screen,' 'open game tabs,' 'crowded desk,' or 'room chatter') and make a 30-second physical or digital adjustment to move it out of your field of focus before you begin.",
    transfer: {
      setting: "Solo music practice recording",
      prompt:
        "Before recording a three-minute cello audition video at home, Sam keeps losing concentration whenever his laptop calendar alerts chime and his hallway mirror reflects family members walking past. Which single pre-start workspace modification best clears his top distraction?",
      choices: [
        "Enable Do-Not-Disturb on his laptop and angle his chair away from the hallway door",
        "Leave laptop alerts active and replay the audition piece twelve times hoping traffic pauses",
        "Skip tuning his cello strings so the recording session wraps up before alerts start chiming",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nadia tracks that her biggest focus leak during 30-minute study blocks is clicking suggested videos whenever she opens her browser to check the school portal. Which pre-start habit demonstrates purposeful distraction modification?",
      choices: [
        "Open the video site in Tab 1 as a reward to watch halfway through checking portal directions",
        "Keep her homepage set to video recommendations and scold herself whenever she clicks one",
        "Bookmark the portal directly, close video tabs, or open a clean study browser profile first",
      ],
      correct: 2,
      rubric: {
        what: "Name one specific environmental or digital distraction and proactively modify the workspace before starting focused work",
        notYet:
          "Leaves recurring distractions active within reach during work and relies solely on trying harder to ignore them.",
        partly:
          "Removes a distraction after getting derailed mid-session when prompted, rather than modifying the workspace beforehand.",
        yes: "Identifies one specific recurring distraction independently and clears or modifies it proactively before beginning focused work.",
      },
    },
  },

  "aivo.executive-function.8.draft-own-plan": {
    materials:
      "blank Project Plan Builder sheet (Goal / Ordered Steps / Checkpoints / Buffer), sticky milestone cards, and open-ended project prompt",
    stimulus:
      "Open-Ended Plan Builder (No Template Needed): (1) Define the final deliverable and deadline clearly. (2) Break the work into concrete phases ordered by dependencies. (3) Insert at least two checkpoints to verify rubric alignment. (4) Leave contingency space before submission.",
    teach:
      "In earlier grades, teachers often hand out pre-made project packets with every date and sub-step already printed. By eighth grade—and in high school ahead—more assignments arrive open-ended: 'Design an original climate-action showcase due in three weeks.' Drafting your own plan without a supplied template means naming the finished product, inventing logical dependency-ordered phases, placing explicit checkpoints to verify quality along the way, and leaving breathing room before the deadline.",
    guided: {
      prompt:
        "Your science teacher assigns an open-ended prompt with zero template: 'Create an original 5-minute presentation or exhibit explaining one local watershed issue, due in 18 days.' Which self-drafted plan contains concrete steps, logical order, and checkpoints?",
      choices: [
        "Day 1: Animate final slides -> Day 16: Research local water facts -> Day 17: Choose the main topic",
        "Days 1–17: Work on whatever watershed task sounds interesting -> Day 18: Submit whatever is ready",
        "Days 1–4: Sources -> Check 1 -> Days 5–10: Draft -> Check 2 -> Days 11–15: Revise -> Days 16–18: Buffer",
      ],
      correct: 2,
      hint: "Look for dependency-ordered phases, explicit checkpoints, and buffer space before Day 18.",
    },
    practice: {
      prompt:
        "Eli drafts a template-free plan for an open-ended civic podcast due in two weeks: '1. Choose topic, 2. Research sources, 3. Write script, 4. Record audio, 5. Edit & caption, 6. Turn in.' His order makes strong sense—what key element is still missing to make the plan truly resilient?",
      choices: [
        "Reordering the steps so audio recording happens before picking a topic or drafting a script",
        "Adding target dates, two rubric checkpoints (script & edit), and a short tech buffer",
        "Adding ten decorative formatting lines so the written outline fills two complete notebook pages",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each part of a self-drafted open-ended project plan to the planning question it answers.",
      pairs: [
        [
          "Deliverable & criteria summary at the top of the page",
          "What does a complete, high-quality finished product actually look like?",
        ],
        [
          "Ordered phases (Research -> Outline -> Build -> Polish)",
          "Which actions must finish before the next phase can logically begin?",
        ],
        [
          "Two marked mid-project checkpoints",
          "When will I pause to verify my work still answers the prompt and rubric?",
        ],
        [
          "Protected 2-day buffer before the deadline",
          "Where will unexpected technical snags or schedule shifts land safely?",
        ],
      ],
    },
    check: {
      prompt:
        "Why is drafting steps in logical dependency order—such as verifying sources BEFORE building slides or recording narration—essential on an open-ended project?",
      choices: [
        "Building visuals or audio before verifying facts causes heavy rework if claims change",
        "Teachers evaluate open-ended plans strictly on whether they contain four bullet points",
        "Listing steps out of order causes digital calendar apps to delete your final due date",
      ],
      correct: 0,
    },
    reteach:
      "Facing a totally blank open-ended prompt can feel wide open at first—so give yourself a simple four-question starter you can write on any blank page or doc: (1) What am I making and when is it due? (2) What are the 4–5 big chapters of work from first idea to finished hand-in? (3) Where are my two 'Pause & Check Rubric' flags? (4) Where is my 2-day safety cushion? Answering those four questions turns any wide-open prompt into a crisp personal roadmap.",
    transfer: {
      setting: "Eighth-grade club fundraiser booth",
      prompt:
        "Without any advisor checklist, Maya volunteers to organize her robotics club's craft-and-sticker booth for the school spring fair three weeks away. Which self-drafted plan covers steps, logical order, and checkpoints?",
      choices: [
        "Week 1: Print 200 color posters before confirming school approval, booth location, or item pricing",
        "Wk 1: Approval & budget (Check 1) -> Wk 2: Items, signs, shifts (Check 2) -> Wk 3: Pack + buffer",
        "Wait until two nights before the spring fair to message club members asking who can bring crafts",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your humanities class assigns an open-ended local-history story project (choice of mini-documentary, illustrated zine, or audio tour) due in three weeks with no step-by-step packet. Which self-drafted plan demonstrates complete independent planning?",
      choices: [
        "Write 'Finish local history zine by May 22' in her planner and choose each day's task on the spot",
        "Bind the zine in Week 1, interview a local resident in Week 2, and pick the topic in Week 3",
        "Set zine format & due date; sequence Sources -> Storyboard -> Check 1 -> Draft -> Check 2 -> Buffer",
      ],
      correct: 2,
      rubric: {
        what: "Independently draft an ordered, checkpointed action plan with buffer space for an open-ended project without a template",
        notYet:
          "Lists only the final deadline or writes unordered tasks missing prerequisites, checkpoints, and timing.",
        partly:
          "Breaks an open-ended project into several logical phases, yet omits verification checkpoints or buffer room.",
        yes: "Creates a complete template-free plan specifying deliverable, dependency-ordered steps, realistic pacing, checkpoints, and buffer space.",
      },
    },
  },

  "aivo.executive-function.8.evening-prep-routine": {
    materials:
      "next-day schedule & exceptions checker (calendar + school announcements), evening backpack/tray staging zone, and customizable prep checklist",
    teach:
      "Packing the exact same standard kit every night works fine on ordinary days—until a Wednesday lab, Thursday field trip, rainy forecast, assembly bell schedule, or after-school showcase catches you off guard at 7:20 AM. An eighth-grade evening prep routine takes three calm minutes to look specifically at TOMORROW'S ACTUAL SCHEDULE and weather or club exceptions. Adjusting your packed bag, charged tech, and signed forms for tomorrow's real day keeps mornings smooth even during unusual weeks.",
    guided: {
      prompt:
        "During his 8:30 PM prep check on Tuesday, Leo glances at Wednesday's calendar and school notices: Wednesday has a shortened assembly schedule, Biology is running a wet-pond lab requiring closed-toe shoes and goggles, and afternoon track is canceled for rain. How should Leo adjust his packing Tuesday night?",
      choices: [
        "Pack closed-toe shoes and goggles, check the assembly schedule, and leave track spikes home",
        "Pack his exact standard Tuesday kit with track spikes and sandals so his routine stays identical",
        "Wait until Wednesday morning homeroom to check the assembly bells and borrow lab shoes there",
      ],
      correct: 0,
      hint: "Use Wednesday's real schedule exceptions—lab gear, assembly adjustments, and canceled practice—to pack accurately.",
    },
    practice: {
      prompt:
        "Thursday is a wet-weather wetland field trip during Periods 2–5, followed by Period 6 Algebra back at school. During Wednesday evening's prep check, what exception-based packing protects both parts of Priya's day?",
      choices: [
        "Pack all six heavy textbooks so she carries every regular binder through the muddy wetland trails",
        "Leave her Algebra folder and calculator home since a morning trip cancels afternoon classes too",
        "Pack rain boots, a waterproof pouch, packed lunch, plus her slim Period 6 Algebra kit",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each next-day schedule exception spotted during evening prep to the smart adjustment.",
      pairs: [
        [
          "Tomorrow is a standardized-testing morning with no laptops allowed during Period 1–2",
          "Pack two sharpened pencils, quiet book for after testing, and charged laptop for afternoon classes",
        ],
        [
          "Tomorrow has a 2:15 PM early dismissal for a dental appointment",
          "Pack the signed dismissal note in the front pocket and note which Period 6 homework to grab early",
        ],
        [
          "Tomorrow includes after-school robotics scrimmage until 6:00 PM",
          "Pack extra snack, water bottle, battery charger, and team shirt beside regular school bag",
        ],
        [
          "Tomorrow swaps PE day for library research workshop",
          "Swap gym clothes out and confirm library card/login and research notes are packed",
        ],
      ],
    },
    check: {
      prompt:
        "Why should checking tomorrow's calendar and announcements happen BEFORE you zip up your backpack in the evening?",
      choices: [
        "Because school backpack zippers lock overnight unless students review announcements first",
        "Because catching exceptions early prevents missing lab gear or forms at morning bus time",
        "Because scanning tomorrow's schedule replaces charging laptops, tablets, or AAC devices",
      ],
      correct: 1,
    },
    reteach:
      "Give your evening prep routine one simple question right at the top: 'What is DIFFERENT about tomorrow?' Spend 60 seconds glancing at your calendar, weather, and teacher notices for exceptions—field trips, labs, assemblies, appointments, spirit days, or shifted club times. Adjust just the items linked to tomorrow's real schedule, dock your devices to charge, and place everything in one launch spot so morning runs on autopilot.",
    transfer: {
      setting: "Weekend robotics regional travel day",
      prompt:
        "On Friday evening before Saturday's out-of-town robotics regional, the coach emails that robot inspection moved 45 minutes earlier, the venue gym runs cold, and boxed lunches are no longer provided. How should Ben update his Friday-night prep?",
      choices: [
        "Ignore the Friday coach update and follow last month's regional packing sheet unchanged",
        "Wait until arriving at the cold venue gym Saturday morning to hunt for a hoodie and lunch",
        "Move his alarm 45 min earlier, pack a warm hoodie and lunch, and stage the checklist Friday",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Checking her planner Wednesday night, Amara sees three Thursday exceptions: (1) guest poet in ELA—bring printed poem draft, (2) Geometry quiz—bring compass and ruler, (3) clarinet lesson moved from Thursday to Friday. Which Wednesday-night prep demonstrates complete exception-aware readiness?",
      choices: [
        "Pack the printed poem, compass, and ruler, dock her laptop, and leave her clarinet home",
        "Pack her clarinet as usual on Thursday and plan to print her poem during five-minute passing",
        "Pack only her Geometry compass Wednesday night and check ELA and music notices Thursday morning",
      ],
      correct: 0,
      rubric: {
        what: "Run a consistent evening prep routine that inspects tomorrow's actual schedule and adapts materials for weekly exceptions",
        notYet:
          "Packs only in the morning rush or packs an unchanged default bag while overlooking announced schedule exceptions.",
        partly:
          "Packs standard supplies at night, yet misses rotating exceptions like special lab gear, early dismissals, or shifted rehearsals.",
        yes: "Checks tomorrow's real calendar, weather, and notices each evening and adapts materials, forms, and charged tools accordingly.",
      },
    },
  },

  "aivo.executive-function.8.hold-multistep-results": {
    materials:
      "multi-step problem cards, two-column Mental-Hold & Written-Verify scratch pad, and self-check highlighter",
    teach:
      "Multi-step math, science, and budgeting problems stretch working memory because you have to hold an intermediate answer cleanly while running the next operation—and one small mental slip early on quietly distorts every step after it. Practicing holding intermediate results briefly in mind AND then verifying every intermediate milestone against written or digital work builds both mental agility and rock-solid accuracy.",
    guided: {
      prompt:
        "A science department orders 4 packs of 15 lab folders, sets aside 12 folders for teachers, and divides the rest equally among 6 lab tables. Mentally, Omar computed `4 × 15 = 60` and then jumped straight to `60 ÷ 6 = 10` folders per table. When he verifies every step in writing (`60 -> 48 -> 8`), what error does checking intermediate results catch?",
      choices: [
        "His written check reveals `4 × 15` actually equals `56` lab folders rather than `60`",
        "He skipped subtracting 12 (`60 - 12 = 48`), making the true answer 8 folders per table",
        "He divided 60 by 6 when he should have multiplied 60 by 6 to get 360 folders per table",
      ],
      correct: 1,
      hint: "Trace all three steps in sequence: multiply 4 × 15, subtract 12, then divide the remaining 48 by 6.",
    },
    practice: {
      prompt:
        "The school garden club has a $90 budget. They spend $14 each on 3 bags of compost and $18 on seed packets. How much budget remains, and which written verification chain confirms every intermediate value?",
      choices: [
        "$30 remains: 3 × $14 = $42 compost, $42 + $18 = $60 spent, $90 - $60 = $30",
        "$48 remains: 3 × $14 = $42 compost, then $90 - $42 = $48 left for club tools",
        "$40 remains: 3 × $14 = $32 compost, $32 + $18 = $50 spent, $90 - $50 = $40",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-step working-memory slip to the written-verification habit that catches it.",
      pairs: [
        [
          "Remembered Step 1's total (`42`) yet forgot to add Step 2 (`+ 18`) before subtracting from `90`",
          "Number each sub-step (1, 2, 3) on paper and check off every prompt condition",
        ],
        [
          "Held `1.5 + 2.5` mentally as `3.5` and multiplied cleanly from there",
          "Re-verify Step 1's written arithmetic separately before trusting Step 2",
        ],
        [
          "Lost track of whether a stored number represented minutes or dollars",
          "Attach a short unit tag (`48 folders`, `$60 spent`) beside every intermediate number",
        ],
        [
          "Got two different answers mentally and on paper",
          "Compare each intermediate milestone line by line to pinpoint the exact step that diverged",
        ],
      ],
    },
    check: {
      prompt:
        "After working a three-step problem in his head, Marcus decides to double-check ONLY the final subtraction (`90 - 50 = 40`) without verifying how he got `50` in Steps 1 and 2. Why is that check incomplete?",
      choices: [
        "Because final subtraction steps never contain arithmetic slips on eighth-grade problems",
        "Because writing down Step 1 is optional whenever the final answer lands on an even integer",
        "Because an early slip (`50` not `60`) passes a last-step check while keeping an error",
      ],
      correct: 2,
    },
    reteach:
      "Think of intermediate results like baton handoffs in a relay—if Runner 1 drops the baton, Runner 3 cannot win the race alone! Try the 'Hold, Jot, Verify' routine: hold the chain step by step to keep your mind active, jot each labeled milestone (`Step 1: 60 folders`, `Step 2: 48 left`, `Step 3: 8/table`) on paper or a digital scratch pad, and verify every link against the original prompt before locking in your answer.",
    transfer: {
      setting: "STEM club bath-bomb batch scaling",
      prompt:
        "In STEM club, each bath-bomb batch requires 25 g of baking soda. The team weighs out 4 batches, accidentally spills 15 g onto the tray, and adds a 35 g backup scoop to recover. Which mental-hold and written verification confirms the final mass?",
      choices: [
        "120 g total, verified step by step: 4 × 25 g = 100 g, 100 g - 15 g = 85 g, 85 g + 35 g = 120 g",
        "135 g total, verified step by step: 4 × 25 g = 100 g, 100 g + 35 g = 135 g (skipping the 15 g spill)",
        "110 g total, verified step by step: 4 × 25 g = 90 g, 90 g - 15 g = 75 g, 75 g + 35 g = 110 g",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Chloe sets a 15-mile weekly walking goal. For 3 days she walks 1.5 miles in the morning and 2.5 miles in the afternoon. Mentally she held `1.5 + 2.5 = 3.5`, multiplied `3.5 × 3 = 10.5`, and concluded `4.5 miles` remain. Which written verification accurately corrects her intermediate chain?",
      choices: [
        "Mental math holds up: 1.5 + 2.5 = 3.5 mi/day, 3.5 × 3 = 10.5 mi walked, leaving 4.5 mi",
        "Step 1 slip fixed: 1.5 + 2.5 = 4.0 mi/day, 4.0 × 3 = 12.0 mi walked, leaving 3.0 mi",
        "Written check shows 1.5 × 3 = 4.5 mi walked total, leaving 10.5 mi for the rest of the week",
      ],
      correct: 1,
      rubric: {
        what: "Preserve intermediate results across multi-step work and verify every intermediate value accurately against written steps",
        notYet:
          "Drops middle steps during multi-step work or skips verifying earlier intermediate values against written calculations.",
        partly:
          "Holds and records some intermediate values, yet forgets units or checks only the final step without verifying Step 1.",
        yes: "Tracks intermediate values cleanly across all steps, tags units clearly, and verifies every intermediate result against written work.",
      },
    },
  },

  "aivo.executive-function.8.organize-project-materials": {
    materials:
      "project folder tree template (`01_Sources`, `02_Notes`, `03_Media`, `04_Drafts`), source-ID citation key (`[S1]`, `[S2]`), and version-naming guide",
    teach:
      "Long eighth-grade projects—research papers, science fairs, and documentaries—generate dozens of links, quotes, data tables, images, and multiple draft revisions over several weeks. If everything sits in one unnamed pile, you end up wasting an hour trying to remember which website a statistic came from or which draft has your latest teacher feedback. Organizing project materials into clear stage folders, tagging every note with a matching source ID (`[S1]`), and numbering drafts cleanly (`v1`, `v2`, `v3`) makes every piece of evidence traceable from day one to presentation day.",
    guided: {
      prompt:
        "Three weeks into a civics research project, Devon wants to verify the source of a water-quality statistic in Paragraph 3 of his draft, yet he pasted 15 unlabeled quotes into one long doc with zero links or version numbers. Which project-archive setup prevents orphan evidence?",
      choices: [
        "Use `Sources`, `Notes`, and `Drafts` folders, tag every note `[S1]`, and version drafts `v1–v3`",
        "Delete older drafts right after saving so only one single unlabeled `project` file remains saved",
        "Bookmark twenty websites in random order in his browser bar without linking them to notes",
      ],
      correct: 0,
      hint: "Connect sources, notes, and versioned drafts with consistent labels so any fact traces straight back to its origin.",
    },
    practice: {
      prompt:
        "During peer review, Nadia saves her revised essay over `FinalEssay_FINAL_new2_reallyfinal.docx`, and the next day she cannot tell whether she opened the pre-feedback draft or the post-feedback revision. Which version-naming convention solves this cleanly?",
      choices: [
        "Add extra capital tags like `FINAL_FINAL_REAL` every single time she edits a paragraph or comma",
        "Use ordered tags like `Water_v1_Outline`, `Water_v2_PeerEdit`, `Water_v3_Final` in `04_Drafts`",
        "Email each revised draft to herself with blank subject lines instead of saving versions in Drive",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each multi-week project artifact to the organized home where it stays traceable at every stage.",
      pairs: [
        [
          "PDF article and full citation details for a local river study",
          "01_Sources — logged as [S1] in the Master Source Key",
        ],
        [
          "Paraphrased bullet notes taken from that river study",
          "02_Notes — tagged [S1] with page number beside each fact",
        ],
        [
          "High-resolution watershed map with photographer credit",
          "03_Media — named Map_Watershed_Credit.png",
        ],
        [
          "Teacher-annotated second draft showing revision comments",
          "04_Drafts — archived as Report_v2_TeacherFeedback",
        ],
      ],
    },
    check: {
      prompt:
        "Why is tagging paraphrased notes with a short source code like `[S3, p. 14]` right when you take the note so much smarter than waiting until the night before due date to build your bibliography?",
      choices: [
        "Because eighth-grade bibliographies do not require matching factual quotes to real sources",
        "Because typing `[S3]` in a notes doc automatically drafts your entire essay body paragraphs",
        "Because hunting untagged stats across ten sites weeks later wastes time and risks plagiarism",
      ],
      correct: 2,
    },
    reteach:
      "Think of a long project like a museum exhibit with a clean catalog number behind every display item! Whether you work digitally (nested folders + Source Key doc) or on paper (labeled tab divider + numbered index cards), follow three simple rules: (1) Give every source a number (`S1`, `S2`, `S3`) the moment you save it, (2) Carry that number onto every note or image from that source, and (3) Number your drafts in clean chronological order (`v1`, `v2`, `v3`) so your thinking trail stays crystal clear.",
    transfer: {
      setting: "Eighth-grade science fair archive",
      prompt:
        "Over four weeks, Mateo runs three soil-erosion trials, photographs each tray, saves two university extension articles, and writes three versions of his abstract. Which archive setup lets a science-fair judge—and Mateo—retrieve any piece in seconds?",
      choices: [
        "Tape loose trial photos inside a random notebook while leaving three `Abstract` files in Downloads",
        "Divide `SoilFair` into `01_Sources`, dated `02_Trial_Data_Photos`, and `03_Abstract_v1_v2_v3`",
        "Discard Trial 1 logs and early abstract drafts once Trial 3 looks neat so only one file remains",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Four weeks into a history documentary, Keisha needs to verify a quote on Slide 6, swap in a clearer photo credit, and double-check a suggestion her teacher wrote on Draft 2. Which project organization structure makes all three retrievable immediately?",
      choices: [
        "Stage folders (`Sources [S1–S6]`, `[S#]`-tagged `Notes`, credited `Media`, `Drafts v1/v2/v3`)",
        "One shared folder holding 42 mixed screenshots, untitled docs, and uncredited web links by size",
        "Keeping links in browser history, notes on scraps, and overwriting one file without saving Draft 2",
      ],
      correct: 0,
      rubric: {
        what: "Organize a long project's sources, notes, media, and versioned drafts so every piece of evidence remains traceable across stages",
        notYet:
          "Stores notes, untagged quotes, and overwritten drafts in one unsorted pile where evidence cannot be traced back to sources.",
        partly:
          "Creates project subfolders for drafts and notes, yet leaves sources untagged or uses unclear filenames like `Final_new2`.",
        yes: "Maintains structured stage folders, consistent source-ID tags linking notes to citations, and chronological draft versions so any artifact is immediately retrievable.",
      },
    },
  },

  "aivo.executive-function.8.reframe-stuck-thought": {
    materials:
      "Stuck-Thought Reframe card (Stuck Thought / Objective Facts / Realistic Alternative + Next Step) and reflection notebook or AAC/text form",
    stimulus:
      "Stuck-Thought Reframe Frame: (1) Write the Stuck Thought honestly (spot all-or-nothing words like 'always,' 'never,' or 'hopeless'). (2) Check the Real Facts (what actually happened versus what stays true). (3) Write One Realistic Alternative — grounded, honest, and opening a workable next step (never fake cheerleading).",
    teach:
      "After a tough quiz score, critical feedback, or a prototype breakdown, our minds can jump straight to a sweeping global verdict: 'I bombed this, so I am terrible at math and will never get it.' Notice that global judgments freeze action—if you truly believe you are hopeless, why even try a next step? Reframing is NOT pretending a setback feels awesome or chanting fake praise; it is writing down the stuck thought, separating real facts from all-or-nothing exaggeration, and crafting one grounded, realistic alternative that reopens a doable next move.",
    guided: {
      prompt:
        "After scoring 62% on an algebra slope quiz, Jamal's stuck thought is: 'I am completely hopeless at math and I will fail eighth grade.' Which written alternative is realistic, honest, and opens a workable next step?",
      choices: [
        "Actually I am already the top mathematician in school and 62% is basically the same as 100%",
        "I missed slope items while equations held strong; reviewing those three types gives a clear fix",
        "Algebra tests are permanently impossible for my brain, so I should stop turning in math homework",
      ],
      correct: 1,
      hint: "Choose the response that accepts the real quiz facts without sweeping self-judgment OR fake cheerleading.",
    },
    practice: {
      prompt:
        "Maya gets her persuasive essay draft back covered in margin comments from peer review, and her stuck thought reads: 'My writing is garbage—nothing I write is ever good.' Which reframed interpretation fits the Reframe Frame best?",
      choices: [
        "My peer reviewer completely misread my paper and this draft requires zero edits before grading",
        "Every other eighth grader writes flawless first drafts, so I will never become a strong writer",
        "Those comments sting, yet my claim worked and the notes flag two evidence gaps I can strengthen",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each global stuck thought to a realistic, grounded alternative (not fake positivity) that opens a next step.",
      pairs: [
        [
          "I missed one deadline, so my whole planner system is worthless",
          "One assignment slipped past my check; adding a daily portal sweep repairs that gap without tossing what works",
        ],
        [
          "My code crashed twice, so I am just not a coding person",
          "Two syntax bugs blocked this script; isolating one line at a time helps locate what caused the crash",
        ],
        [
          "I froze during one class question, so I can never participate in discussions",
          "Being put on the spot felt tense today; prepping one brief note or AAC/written starter helps me join calmly next time",
        ],
        [
          "Our science trial gave messy data, so the whole experiment is ruined",
          "Messy trial data shows an uncontrolled variable we can identify and explain honestly in our analysis",
        ],
      ],
    },
    check: {
      prompt:
        "Why does a grounded realistic alternative work better than fake cheerleading (like saying 'Everything is totally perfect!' after missing half a lab)?",
      choices: [
        "Your brain spots fake cheerleading as false, while an honest thought opens a real next step",
        "Middle-school reflection rubrics prohibit using any encouraging phrases inside journal notes",
        "Writing a realistic alternative automatically removes missed lab points from the class gradebook",
      ],
      correct: 0,
    },
    reteach:
      "Watch out for 'all-or-nothing alarm words' after a setback—words like ALWAYS, NEVER, EVERYTHING, or RUINED. When you spot one, draw two short lines (on paper, laptop, or AAC): Line 1 = 'Stuck Thought:' write the exact dramatic thought without editing it. Line 2 = 'Realistic Alternative:' shrink it back down to the actual size of the event ('this quiz,' 'this draft,' 'today's trial') and attach one small action you can genuinely test next.",
    transfer: {
      setting: "Spring musical audition results",
      prompt:
        "Noah auditioned for a lead role in the middle-school musical and was cast in the chorus instead. His stuck thought is: 'I embarrassed myself and have zero talent onstage.' Which reframed alternative stays honest and workable?",
      choices: [
        "The music director definitely made a clerical error because my audition was flawless end to end",
        "I should quit school theater permanently so I never feel disappointed after another casting list",
        "Missing the lead stings, yet chorus builds stage timing and lets me ask what vocal skill to grow",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During robotics lab, Elena's autonomous sensor routine spun in circles on test day. Her stuck thought is: 'I always mess up under pressure and let my whole team down.' Which paired entry shows mastery of reframing a stuck thought?",
      choices: [
        "Stuck: 'I let my team down.' Alternative: 'Our robot actually ran flawlessly and nobody noticed it spinning.'",
        "Stuck: 'I always mess up.' Alternative: 'Bright gym light threw off one sensor; recalibrating fixes Round 2.'",
        "Stuck: 'I always mess up.' Alternative: 'I am hopeless at robotics and should only hold clipboards from now on.'",
      ],
      correct: 1,
      rubric: {
        what: "Identify a global stuck thought after a setback and write a realistic, grounded alternative that opens a workable next step",
        notYet:
          "Holds onto all-or-nothing self-judgments after a setback or substitutes unrealistic fake positivity disconnected from the facts.",
        partly:
          "Spots the stuck thought accurately when prompted, yet writes a vague alternative without linking it to facts or a concrete next move.",
        yes: "Names the specific stuck thought objectively, counters exaggeration with real facts, and writes a believable alternative leading to a workable step.",
      },
    },
  },

  "aivo.executive-function.8.schedule-energy-blocks": {
    materials:
      "Personal Energy Curve chart (Morning / Midday / Afternoon / Evening ratings), task-demand tags (High Focus vs Routine), and daily block planner",
    teach:
      "Not every hour of your day carries the same mental fuel. Trying to tackle a brand-new geometry proof or draft a persuasive argument when your energy is running on fumes takes twice as long and feels miserable—whereas handling routine chores like sorting folders or charging gear during low-energy windows feels effortless. By noticing your personal high-energy periods from your own records, you can place demanding deep work where your focus is naturally strongest and save lighter administrative steps for lower-energy times.",
    guided: {
      prompt:
        "Avery's energy tracker shows peak mental clarity from 4:00 to 5:30 PM after a snack, and a sharp dip from 8:00 to 9:00 PM. Tonight Avery has four tasks: drafting an analytical history paragraph (high demand), solving new linear-equations problems (high demand), organizing class folders (routine), and packing tomorrow's backpack (routine). How should Avery match tasks to energy blocks?",
      choices: [
        "Save linear equations and history drafting for 8:15 PM and tidy folders during the 4:00 PM peak",
        "Work through all four tasks randomly between 8:00 and 9:30 PM without sorting task demands",
        "Put equations and history drafting at 4:00–5:30 PM, and save folders and bag prep for 8:15",
      ],
      correct: 2,
      hint: "Pair high-demand thinking tasks with Avery's documented peak focus window and routine tasks with the lower-energy window.",
    },
    practice: {
      prompt:
        "Unlike Avery, Mateo's own records show he feels sharpest in the morning (7:15–8:00 AM and morning advisory) and noticeably foggy right after afternoon track practice (5:00–6:00 PM). Which plan respects Mateo's personal energy pattern?",
      choices: [
        "Place tough review and outlines in morning blocks, using post-track time for snack and light prep",
        "Copy Avery's 4:30 PM deep-study routine strictly because afternoon study works well for Avery",
        "Force himself to tackle brand-new algebra concepts immediately after track practice while exhausted",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each eighth-grade task into whether it belongs best in a Personal High-Energy Block or a Lower-Energy Routine Block.",
      pairs: [
        [
          "Drafting a thesis and evidence paragraphs for an analytical essay",
          "Personal High-Energy Block (deep focus demand)",
        ],
        [
          "Working through unfamiliar multi-step science or algebra problems",
          "Personal High-Energy Block (deep focus demand)",
        ],
        [
          "Clearing Downloads, renaming files, and archiving finished unit sheets",
          "Lower-Energy Routine Block (light administrative demand)",
        ],
        [
          "Plugging in devices, checking tomorrow's schedule, and packing folders",
          "Lower-Energy Routine Block (light administrative demand)",
        ],
      ],
    },
    check: {
      prompt:
        "Why is using YOUR OWN recorded energy pattern smarter than following a generic rule like 'Everyone should study hardest right after dinner'?",
      choices: [
        "Because eating evening dinner always shuts down working memory for every eighth grader worldwide",
        "Because alertness, practices, and fatigue differ by teen, so personal logs predict capacity best",
        "Because routine administrative chores like packing a bag require peak morning mental energy",
      ],
      correct: 1,
    },
    reteach:
      "Think of your day's energy like solar panels: run heavy appliances when sunlight is high, and save small tasks for dusk! Track a simple 1–3 energy score (3 = sharp, 2 = steady, 1 = low) at four points a day for a week. Circle your consistent '3' blocks and protect them fiercely for your hardest thinking work—writing, new math, or tough reading—while tucking low-lift jobs (printing, sorting, packing, flashcards) neatly into '1' and '2' slots.",
    transfer: {
      setting: "Weekend coding and home-errand split",
      prompt:
        "On Saturdays, Sam's energy peaks between 9:30 and 11:30 AM and dips between 2:00 and 3:30 PM. This Saturday he wants to debug a tricky game-physics function for coding club (high focus) AND sort old cables plus fold laundry (routine). Which schedule fits his pattern?",
      choices: [
        "Debug game physics from 9:30 to 11:00 AM while sharp, then fold laundry and sort cables at 2:30",
        "Use his sharp 9:30–11:30 AM peak to sort cables and save tricky physics debugging for his 2:30 slump",
        "Try folding laundry and debugging physics code side by side at 10:00 PM right before bedtime",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mia's two-week log shows high energy 3:45–5:15 PM (after a quick snack), medium energy 7:00–7:45 PM, and low energy 8:30–9:00 PM. Tonight she needs to: (A) outline a complex civics debate argument, (B) review 12 familiar Spanish flashcards, and (C) clear her desktop downloads and pack her bag. Which assignment-to-block match shows strong energy scheduling?",
      choices: [
        "Place (C) desktop cleanup at 4:00 PM, (B) flashcards at 7:00 PM, and (A) debate outline at 8:30 PM",
        "Stack (A), (B), and (C) back to back starting at 8:30 PM so her entire afternoon stays unplanned",
        "Place (A) debate outline at 4:00 PM, (B) flashcards at 7:00 PM, and (C) cleanup/bag at 8:30 PM",
      ],
      correct: 2,
      rubric: {
        what: "Match high-demand cognitive tasks to personal high-energy blocks and lower-demand routines to lower-energy blocks using own patterns",
        notYet:
          "Places demanding tasks in exhausted windows by default or schedules without considering task demand and personal energy records.",
        partly:
          "Identifies own high-energy times accurately, yet fills those peak windows with low-demand chores before starting hard work.",
        yes: "Uses personal energy-pattern records purposefully to reserve peak windows for demanding work and assign routine tasks to lower-energy periods.",
      },
    },
  },

  "aivo.executive-function.8.schedule-the-first-step": {
    materials:
      "calendar or master planner, 48-Hour First-Step rule card, and long-term project rubric",
    teach:
      "When a teacher hands out a project due three weeks from today, an inner voice often whispers, 'Plenty of time—I will worry about it next week.' Wait ten days, though, and suddenly three other classes have tests at the exact same time, the rubric feels confusing, and starting feels towering. Scheduling one small, concrete FIRST STEP within two days (48 hours) of receiving any long-term assignment breaks the ice early—turning an intimidating mystery into an open project while help, library books, and calm pacing are all easy to reach.",
    guided: {
      prompt:
        "On Monday, your English teacher assigns a book-analysis project due in three weeks. Which action puts the 48-hour first-step strategy to work?",
      choices: [
        "Record only the final due date three weeks away and wait ten full days before reading the rubric",
        "Book 15 minutes Tue/Wed: 'Read rubric, make ELA folder, and pick top 2 theme ideas'",
        "Try to draft the entire three-week book-analysis project Monday evening in one marathon sitting",
      ],
      correct: 1,
      hint: "Pick a manageable, concrete entry step scheduled within two days of getting the assignment.",
    },
    practice: {
      prompt:
        "Why does completing even a 15-minute first step—like reading the rubric and checking portal links—within two days of getting a long-term project pay off so heavily later?",
      choices: [
        "It reveals unclear prompts or missing supplies early while help and calm time are open",
        "It prompts teachers to waive half the rubric requirements on three-week assignments automatically",
        "It removes any need to schedule later drafting, checkpoint, or final revision blocks on your calendar",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each newly assigned long-term project to a realistic 15-to-20-minute first step to schedule within two days.",
      pairs: [
        [
          "3-week history research paper assigned Tuesday",
          "Schedule by Thursday: read rubric, set up folder, and narrow to 2 topic questions",
        ],
        [
          "2-week science lab showcase assigned Monday",
          "Schedule by Wednesday: check supply list and confirm which partner brings each item",
        ],
        [
          "3-week group video documentary assigned Wednesday",
          "Schedule by Friday: create shared doc and divide phase roles in a 15-minute huddle",
        ],
        [
          "18-day independent novel project assigned Thursday",
          "Schedule by Saturday: divide total pages by available reading days and read Chapter 1",
        ],
      ],
    },
    check: {
      prompt:
        "On Tuesday, Tariq receives a two-week geography exhibit prompt. He puts 'Work on Geography' on next Wednesday's calendar (eight days later). What two flaws weaken his entry plan?",
      choices: [
        "He received the geography prompt on a Tuesday and wrote his calendar entry in pencil instead of ink",
        "It waits eight days instead of two, and 'Work on Geography' is too vague to start cleanly",
        "He scheduled the start far too early and wrote a first action that is way too specific to follow",
      ],
      correct: 1,
    },
    reteach:
      "Think of a long project like a heavy train—getting the wheels turning the very first inch takes the biggest push, and once it is rolling, every mile after feels lighter! Make a simple 48-Hour Rule: whenever any assignment due more than five days out lands in your planner, immediately book a tiny 15-minute 'Launch Step' within the next two days (like opening the folder, reading the rubric aloud or via audio, and listing 3 questions). Low pressure, high momentum.",
    transfer: {
      setting: "High-school elective & summer camp application",
      prompt:
        "On Wednesday, eighth-grade counselors share a summer STEM camp application due in three weeks requiring one short essay and a teacher recommendation. Applying the two-day first-step habit, what should Carla schedule by Friday?",
      choices: [
        "Wait until three evenings before the deadline to email a teacher asking for a recommendation letter",
        "Leave the printed brochure folded inside her backpack until her family checks in two weeks later",
        "Book 15 minutes Thursday to check essay limits and politely request her recommendation early",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On Wednesday afternoon, your science teacher assigns an engineering design challenge due in 18 days. Which calendar entry demonstrates giving new long-term work an effective early entry point?",
      choices: [
        "Thursday 4:15–4:30 PM: 'Read rubric, set up `8-Science_Bridge` folder, sketch 2 rough ideas'",
        "Two Fridays from now: 'Start, build, and finish the whole engineering challenge over the weekend'",
        "Wednesday 9:00 PM: 'Think vaguely about engineering ideas whenever free across the next weeks'",
      ],
      correct: 0,
      rubric: {
        what: "Calendar a concrete, manageable first action within two days of receiving any long-term assignment",
        notYet:
          "Records only the distant final due date and postpones opening the prompt until urgency builds near the deadline.",
        partly:
          "Schedules an early start date within two days when prompted, yet writes a vague label instead of a small concrete first action.",
        yes: "Consistently calendars a clear, right-sized first step within two days of receiving a long-term assignment so momentum starts early.",
      },
    },
  },
};
