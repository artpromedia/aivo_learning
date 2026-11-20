/**
 * Wave 4 Grades 11–12 Executive Function lessons (`executive-function-g11-12`, Compass).
 *
 * Covers all 26 Grades 11–12 executive-function skills (13 Grade 11 + 13 Grade 12)
 * across organization, flexible thinking, working memory, planning, time awareness,
 * self-monitoring, and task initiation for college, apprenticeship, and workplace
 * transition. Every lesson delivers a full 7-phase instructional loop anchored by a
 * concrete young-adult reference artifact (`stimulus`), using neurodiversity-affirming,
 * strengths-based language that honors AAC, screen readers, speech-to-text, switch
 * access, written confirmations, and sustainable pacing without timed or speed-scored
 * pressure.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 11 EXECUTIVE FUNCTION (13 skills)
  // Key balance target: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.11.build-reference-system": {
    materials:
      "tagged digital or tabbed binder reference deck, cross-course formula and citation cards, screen-reader headings template, and AAC or keyboard search labels",
    stimulus:
      "Cross-Course Reference System — Standard Card Schema\n" +
      "• Card ID & Topic Tag: [Domain / Concept] (e.g., STATS-04: Standard Deviation; CIT-02: MLA vs. APA In-Text)\n" +
      "• Compact Rule or Formula: Core steps, symbol definitions, and unit checks in 4 lines or fewer\n" +
      "• One Worked Micro-Example: Real numbers or an authentic sentence showing the rule applied\n" +
      "• Reuse Links: Courses or settings where it applies (e.g., Chemistry, Physics, Dual-Enrollment Economics)\n" +
      "• Retrieval Rule: Consistent plain-text headings let keyboard search, screen readers, and binder tabs locate any card quickly.",
    teach:
      "Many tools return across eleventh-grade classes. Unit conversions, citation rules, and data formulas show up in several courses. Daily lecture notebooks bury those tools inside dated pages you rarely open again. A reusable reference system pulls key rules onto clean cards or digital pages tagged by topic. Each card holds four items: a topic title, short steps with units, one worked example, and course links. Plain-text headings also help screen readers and keyboard search jump straight to the rule you need.",
    guided: {
      prompt:
        "Amara uses dimensional analysis in both AP Chemistry and Honors Physics. Right now, her steps sit scattered across 40 pages of dated class notes. Using the Card Schema, how should she build a reusable entry?",
      choices: [
        "Build one topic-tagged card listing the conversion steps, unit checks, a worked example, and both course tags",
        "Photocopy all 40 pages of dated chemistry and physics lecture notes into one thick binder sorted purely by class date",
        "Memorize every conversion factor separately for each subject so she never needs to keep an external reference guide at all",
      ],
      correct: 0,
      hint: "Look at how the Card Schema tags entries by concept and links multiple courses instead of filing by class date.",
    },
    practice: {
      prompt:
        "Devon takes dual-enrollment psychology (APA citations) and eleventh-grade English (MLA citations) during the same term. He often mixes up where publication years belong. Which reference card will serve him best in both classes?",
      choices: [
        "A chronological reading journal summarizing every article and textbook chapter he opens throughout the full fall term",
        "A side-by-side citation card tagged by style with concise rules and one worked citation for each format",
        "Separate unlabeled sticky notes taped inside each textbook cover showing random fragments copied from old papers",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each card design choice to the way it affects retrieval across courses.",
      pairs: [
        ["Tagging entries by concept such as 'Percent Error' instead of 'Oct 14 Notes'", "Locates the rule in any course later"],
        ["Adding plain-text headings and clear symbol keys on every digital card", "Supports keyboard search and screen readers"],
        ["Saving raw five-page lecture transcripts without summaries or examples", "Buries the core rule inside extra text"],
        ["Including one worked micro-example beside every abstract formula", "Shows how variables plug into real problems"],
      ],
    },
    check: {
      prompt:
        "Why does the Card Schema keep each rule to four short lines paired with one worked example?",
      choices: [
        "High schools prohibit personal reference guides from holding more than one sheet per grading quarter",
        "Removing every variable definition and unit check makes a formula card visually neater during class",
        "Short rules paired with a real example stay easy to scan during complex multi-step work",
      ],
      correct: 2,
    },
    reteach:
      "Treat your reference deck like a clean shop manual instead of a stack of daily journals. Daily notes record what happened in class today. Reference cards hold tools you will reuse next month or in another subject. Pull out the core method, add a clear topic heading you can find by tab, voice, keyboard, or switch, and attach one worked sample so the rule stays clear later.",
    transfer: {
      setting: "Automotive tech apprenticeship",
      prompt:
        "In a vocational automotive placement, Malik uses torque specs, Ohm's law checks, and safety lists that overlap with high-school physics. Which personal setup keeps those rules ready in both settings?",
      choices: [
        "A tabbed pocket or tablet deck grouped by concept with units, one worked sample, and cross-setting tags",
        "Two separate notebooks titled Monday Shop and Tuesday Physics with dated pages and no topic index anywhere",
        "Unlabeled phone photos of full textbook chapters mixed into his camera roll under default image numbers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nadia uses a screen reader and wants her algebra, stats, and economics graphing rules in one system before senior year. Today she only has unformatted photos of class whiteboards. What is her best redesign?",
      choices: [
        "Rename all whiteboard photos using the class date and store them together inside one large zipped folder",
        "Turn core rules into plain-text cards with clear topic headings, defined symbols, and one worked example",
        "Delete the old whiteboard images and ask nearby classmates to read formulas aloud right before every test",
      ],
      correct: 1,
      rubric: {
        what: "designing concise, concept-indexed reference materials for reuse across courses",
        notYet:
          "Keeps rules buried in chronological class notes or unlabeled screenshots without concept tags or reusable structure.",
        partly:
          "Extracts summaries onto separate cards, needing a cue to add consistent concept headings, worked examples, or cross-course tags.",
        yes: "Builds concise, accessible concept-tagged reference entries with defined terms and worked examples usable across multiple courses.",
      },
    },
  },

  "aivo.executive-function.11.commit-then-revise": {
    materials:
      "working-hypothesis log sheet, evidence-update columns, speech-to-text or keyboard outline doc, and revision stamp cards",
    stimulus:
      "Working-Interpretation Log — Open-Ended Research & Problem Solving\n" +
      "• Initial Working Claim (v1): State a testable, provisional interpretation so inquiry has direction.\n" +
      "• Evidence Needed to Test v1: List 2 concrete data sources or counterexamples that could confirm or weaken v1.\n" +
      "• Incoming Evidence Audit: Record new findings neutrally—note whether each item supports, narrows, or contradicts v1.\n" +
      "• Revised Claim (v2): Update the interpretation explicitly when credible evidence shifts the picture; keep v1 archived to show reasoning growth.",
    teach:
      "Open-ended tasks like history essays and lab reports rarely hand you a final answer on day one. Waiting for total certainty before starting freezes your work. On the other hand, clinging to your first hunch ignores new facts. The commit-then-revise method balances action with honesty. Pick a clear working claim based on early sources, label it Version 1, and use it to guide your next check. When stronger data arrive, update your claim cleanly to Version 2.",
    guided: {
      prompt:
        "In a history seminar on 1930s city transit, Tessa reads two editorials and writes Claim v1: 'Officials expanded streetcars mainly to lower fares.' Later she finds council minutes showing land developers funded the lines to sell new lots. What should Tessa do next?",
      choices: [
        "Set aside the council minutes so her first essay outline stays neat and matches her original thesis statement",
        "Archive v1, log the council minutes, and write a revised v2 claim reflecting land-development motives",
        "Stop drafting completely until she reads every archived city record published between 1900 and 1950",
      ],
      correct: 1,
      hint: "Check the Incoming Evidence Audit and Revised Claim steps for handling credible contradictory records.",
    },
    practice: {
      prompt:
        "In science class, Carlos tests why algae grew fast in a local pond. After measuring warm water, he forms a working claim blaming summer heat. Later test strips show high fertilizer runoff while shaded water stayed cool. What reflects disciplined revision?",
      choices: [
        "Keep summer heat as his only thesis and hide the nitrogen strip data inside an unreferenced appendix page",
        "Drop the pond project and pick an easier science topic because his very first working guess missed a factor",
        "Revise his claim to focus on nutrient runoff and note how the new test data reshaped his thinking",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each study step as a working claim, a stalled start, or sticking to a first guess.",
      pairs: [
        ["Drafting a testable Version 1 claim from early sources plus disconfirming checks", "Working claim"],
        ["Refusing to start an outline until every database article has been read", "Stalled start"],
        ["Ignoring survey replies that disagree with a first hunch to keep the draft tidy", "Sticking to a first guess"],
        ["Updating a thesis after lab data narrow where a pattern actually holds", "Working claim"],
      ],
    },
    check: {
      prompt:
        "Why does saving Version 1 beside Version 2 help inside an open project log?",
      choices: [
        "It shows which specific evidence shifted your view and backs up your final reasoning",
        "It pads the word count of the research log so the reference packet looks thicker to graders",
        "It locks in your first guess as the main claim even when new lab readings disagree with it",
      ],
      correct: 0,
    },
    reteach:
      "Picture a working claim like a penciled path on a trail map, not wet cement. Without a first route, you stand still at the trailhead unsure which files to read or which variables to test. Once you begin, fresh facts act like trail signs showing where the evidence really leads. Logging each shift by text, voice note, or AAC turns revising your view into a strength.",
    transfer: {
      setting: "Student journalism editorial desk",
      prompt:
        "Covering a drop in school-lunch sales for the campus paper, Priya starts with a working angle blaming menu variety. Interviews with 30 students and transit logs instead show late morning buses cut into first-lunch lines. How should Priya respond before filing?",
      choices: [
        "Publish the original menu-variety story anyway because she already wrote the headline and subhead Tuesday",
        "Shift her lead to the bus-timing bottleneck and note how interviews and logs changed the story angle",
        "Hold off choosing any story angle at all until the district completes a full three-year cafeteria audit",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For a civic proposal on crosswalk safety, Omar first suggests brighter paint after one afternoon walk. Three years of city traffic data then show evening glare and short walk signals cause most close calls. What is Omar's strongest next move?",
      choices: [
        "Leave the city traffic tables out of his slide deck so his original paint pitch looks consistent to panelists",
        "Delay turning in any proposal until he can stand at every intersection in the county across all four seasons",
        "Update his proposal to target signal timing and glare, citing how the three-year data shifted his plan",
      ],
      correct: 2,
      rubric: {
        what: "adopting a provisional interpretation and revising it openly as stronger evidence arrives",
        notYet:
          "Stays frozen waiting for total certainty before drafting, or ignores credible contradictory data to preserve a first guess.",
        partly:
          "Commits to a working interpretation to begin work, needing prompting to revise the claim transparently when counterevidence appears.",
        yes: "Uses a provisional claim to direct inquiry and updates the interpretation clearly whenever stronger evidence reshapes the conclusion.",
      },
    },
  },

  "aivo.executive-function.11.externalize-interim-work": {
    materials:
      "scratch-work column template, digital whiteboard or voice-memo outline, labeled variable table, and AAC or switch-accessible draft doc",
    stimulus:
      "Externalization Protocol — Keeping Multi-Step Work Outside Working Memory\n" +
      "• Step 1 — Capture Constraints First: Write down given quantities, essay requirements, or rubric limits before manipulating anything.\n" +
      "• Step 2 — Record Intermediate States: Log sub-results, partial equations, or outline bullet links on screen or paper—never juggle 4+ changing pieces mentally.\n" +
      "• Step 3 — Label Each Output: Tag every intermediate figure or draft paragraph (e.g., 'Net Monthly Income = $640', 'Claim B Evidence') so you can resume after interruptions.\n" +
      "• Access Modes: Handwritten columns, typed scratchpad, spreadsheet cells, audio memos, or diagram blocks all count as valid external memory.",
    teach:
      "Complex junior-year tasks overload working memory fast. Multi-step chemistry math, synthesis essays, and aid budgets ask you to juggle too many moving parts in your head. Putting interim steps on paper, a screen, or voice notes frees your brain to reason cleanly. When someone interrupts you, labeled mid-steps let you pick up at Step 2 instead of starting over. Any accessible format works well, from spreadsheets and outlines to typed scratchpads and diagrams.",
    guided: {
      prompt:
        "In a chemistry problem converting grams of gas to liters, Leo tries holding molar mass, mole ratios, and volume steps in his head. Whenever the hall bell rings, he loses his place. Using the Protocol, what should Leo change?",
      choices: [
        "Keep redoing the whole three-step math chain silently in his head until every figure stays memorized",
        "Skip checking unit labels completely and estimate a rough liter answer straight from the starting grams",
        "Write and label each middle step on paper or a typed scratchpad before moving to the next calculation",
      ],
      correct: 2,
      hint: "Look at Step 2 and Step 3 of the protocol—how do labeled intermediate states protect against interruptions?",
    },
    practice: {
      prompt:
        "Comparing four historical speeches for a take-home essay, Simone reads all four texts and tries holding every disagreement in memory before typing. Twenty minutes in, she mixes up which author cited the 1848 petition. Which move fixes this snag?",
      choices: [
        "Build a four-row chart pairing each speaker with key claims and page numbers before drafting",
        "Reread all four speeches silently from start to end until every quote stays sharp without notes",
        "Open a blank essay file and type nonstop from memory while leaving source names for the very end",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each complex high-school task to the external interim product that lowers memory load.",
      pairs: [
        ["Comparing aid offers across four colleges with different grants and fees", "Labeled side-by-side spreadsheet table"],
        ["Planning a six-paragraph synthesis essay using five scholarly sources", "Claim-to-source outline grid"],
        ["Solving a five-step physics kinematics problem with unit conversions", "Numbered equation lines with labeled sub-answers"],
        ["Preparing talking points for an IEP transition meeting via speech or AAC", "Bulleted priority cards sorted by topic"],
      ],
    },
    check: {
      prompt:
        "Why is writing 'Biweekly Net Pay = $312' better than jotting a bare '312' during multi-step work?",
      choices: [
        "Standard calculators and spreadsheet apps refuse to accept bare numbers without full word labels",
        "Labeled sub-results prevent unit mix-ups and let you resume smoothly after any break",
        "Teachers grant extra credit mainly for neat hand lettering and color bars on scratch pages",
      ],
      correct: 1,
    },
    reteach:
      "Working memory is a small desk, not a giant storage room. Pile five facts, four numbers, and three rules on that small desk at once, and pieces slide off. Externalizing gives you a clear pegboard beside the desk. Sketch a rough outline, label each solved sub-step, or dictate key ideas into a doc so your mind only checks one link at a time.",
    transfer: {
      setting: "Community theater lighting booth",
      prompt:
        "Programming 18 lighting cues for a school play, Hannah hears quick verbal changes from the director while tracking channels and scene cues. How should she keep those mid-rehearsal changes clear?",
      choices: [
        "Wait two hours until dress rehearsal ends and rebuild every dimmer adjustment from memory later",
        "Change dimmer sliders right away on the lighting board without writing down which cue numbers moved",
        "Log each cue number, channel change, and trigger line onto a cue sheet or tablet grid right away",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Drafting an economics memo comparing three transit plans across cost, riders, and upkeep, Tariq feels worn out trying to weigh nine trade-offs in his head first. What is his best externalizing move?",
      choices: [
        "Make a 3-by-3 grid holding each plan's numbers and notes before writing the memo",
        "Hold all nine figures in memory so his final prose reads smoothly without looking scripted",
        "Write his concluding recommendation first and look up matching transit figures afterward",
      ],
      correct: 0,
      rubric: {
        what: "externalizing labeled intermediate steps, outlines, or matrices during complex multi-step tasks",
        notYet:
          "Attempts to juggle multiple changing steps or sources purely in memory and restarts repeatedly when details slip.",
        partly:
          "Jots down rough scratch work or partial bullets, needing a cue to label sub-results clearly so they stay usable.",
        yes: "Consistently externalizes constraints, outlines, and labeled intermediate products in an accessible format to protect reasoning accuracy.",
      },
    },
  },

  "aivo.executive-function.11.map-semester-load": {
    materials:
      "16-week term wall or digital syllabus grid, color-coded workload markers, shift schedule, and adjustable milestone sticky flags",
    stimulus:
      "Spring Term Workload Map — Weeks 4–7 (Fixed Work Shifts: 8 hrs/wk)\n" +
      "• Week 4: Chemistry Lab Report (3 hrs) + U.S. History Essay Outline (2 hrs) → Academic load: 5 hrs | Total w/ work: 13 hrs\n" +
      "• Week 5: Precalculus Quiz (2 hrs) → Academic load: 2 hrs | Total w/ work: 10 hrs [LOW-LOAD WINDOW]\n" +
      "• Week 6: Chemistry Unit Exam (5 hrs) + History Research Paper DUE (6 hrs) + English Seminar Presentation (4 hrs) + Scholarship Essay DUE (3 hrs) → Academic/App load: 18 hrs | Total w/ work: 26 hrs [OVERLOAD SPIKE]\n" +
      "• Week 7: Precalculus Unit Test (3 hrs) → Academic load: 3 hrs | Total w/ work: 11 hrs\n" +
      "• Planning Rule: Exams have fixed dates, whereas multi-step papers and applications have flexible start dates that can shift into earlier low-load windows.",
    teach:
      "Checking only this week's task list hides heavy pileups until they hit. Mapping a full term's syllabi, job shifts, and application due dates onto one grid exposes crunch weeks early. Look at Week 6 in the map: an exam, a paper, a talk, and a scholarship essay all land together. Separate fixed events like class exams from flexible projects like drafts and forms. Shifting flexible starts back into light periods like Weeks 4 and 5 smooths the load and protects your sleep.",
    guided: {
      prompt:
        "Look at the Spring Term Workload Map. Week 6 hits 26 hours with work shifts, while Week 5 sits at 10 hours. Which shift uses the full-term view wisely?",
      choices: [
        "Move the 6-hour history draft and 3-hour essay into Weeks 4–5 so Week 6 drops to 17 hours",
        "Keep every Week 6 task right where it sits and cut back on sleep Monday through Thursday of Week 6",
        "Ask the chemistry teacher to move the class-wide Week 6 exam to Week 5 instead of starting drafts early",
      ],
      correct: 0,
      hint: "Look at which Week 6 tasks have flexible start dates that fit neatly into Week 5's low-load window.",
    },
    practice: {
      prompt:
        "Elena maps her fall term and spots a Week 11 crunch: a 7-hour English paper, 4-hour physics lab, 4-hour college essay, and fixed 5-hour calculus exam. Week 9 has only 4 hours of light tasks. What is her best move?",
      choices: [
        "Hold off on all four Week 11 tasks until Monday of Week 11 so every class topic feels completely fresh",
        "Skip her regular Week 9 homework so she can save energy before tackling all 20 academic hours in Week 11",
        "Draft the English paper and finish the college essay in Week 9 so Week 11 holds the exam and final edits",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each semester task as either fixed on the calendar or flexible enough to start early.",
      pairs: [
        ["In-class AP Chemistry unit exam scheduled for Friday of Week 6", "Fixed date; keep study review close"],
        ["Research paper bibliography and rough draft due at the end of Week 6", "Flexible start; shift into Weeks 4–5"],
        ["Scholarship personal statement with a firm Week 6 portal cutoff", "Flexible start; draft and polish early"],
        ["Mandatory dual-enrollment lab practical held during Week 10 class", "Fixed date; schedule prep right before"],
      ],
    },
    check: {
      prompt:
        "Why does putting every syllabus on one term grid in Week 1 beat checking class portals week by week?",
      choices: [
        "Online class portals delete posted assignment dates automatically once a week ends",
        "A whole-term grid reveals heavy pileups weeks ahead while light windows are still open",
        "Teachers automatically grant extensions to any student who posts a semester wall chart",
      ],
      correct: 1,
    },
    reteach:
      "Think of a term like loading boxes onto twelve train cars. Leaving Cars 4 and 5 nearly empty while stacking four heavy crates on Car 6 stalls the whole train. Put every syllabus date and job shift on one calendar—digital, color-coded, or screen-reader table. Spot the crowded car weeks ahead, then slide flexible drafts and forms into the open cars earlier.",
    transfer: {
      setting: "Hospital volunteer term schedule",
      prompt:
        "Marco pairs classes with a 6-hour weekly hospital shift and a Week 12 certification test. His term map shows Week 12 also holds a Spanish talk and biology poster, while Week 10 is light. How should Marco rebalance?",
      choices: [
        "Draft the biology poster and rehearse Spanish scripts in Week 10 so Week 12 protects shifts and test prep",
        "Quit the hospital volunteer shift in Week 1 right away without checking whether earlier weeks have open time",
        "Leave Weeks 10 and 11 light and try finishing the poster, talk prep, and exam review during Week 12 nights",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Kayla's term grid shows Week 8 packs a 5-hour history essay, 4-hour music recital, 3-hour scholarship upload, and 4-hour math test plus 8 work hours (24 hours total). Week 7 has only 5 school hours. Which plan balances her effort?",
      choices: [
        "Keep all 16 school hours inside Week 8 and decide which tasks to drop late if tiredness builds up",
        "Shift the math test onto Week 7 on her own calendar even though her whole class takes it in Week 8",
        "Draft the history essay and scholarship files in Week 7, leaving Week 8 for math and recital",
      ],
      correct: 2,
      rubric: {
        what: "mapping full-term workload spikes and shifting flexible deliverables into earlier light windows",
        notYet:
          "Tracks assignments only a few days ahead and reacts to multi-class deadline spikes after light weeks have already passed.",
        partly:
          "Plots major due dates across the term, needing support to separate fixed events from flexible work that can start earlier.",
        yes: "Builds a whole-term workload map, spots heavy collision weeks early, and shifts flexible project milestones into lighter weeks.",
      },
    },
  },

  "aivo.executive-function.11.monthly-time-budget": {
    materials:
      "monthly hour-allocation ledger, fixed-commitment worksheet, energy-buffer checklist, and calculator or spreadsheet",
    stimulus:
      "October Monthly Capacity Budget (4 Weeks · 112 Waking Hours/Week)\n" +
      "• Fixed Weekly Commitments: School + commute (40 hrs) + Paid job + commute (14 hrs) + Meals, care & chores (21 hrs) + Mandatory rest & sensory recovery (17 hrs) = 92 hrs/wk\n" +
      "• Usable Flexible Capacity: 112 − 92 = 20 hrs/wk → 80 hrs/month\n" +
      "• October Flexible Allocations:\n" +
      "  1. Core coursework & test prep: 44 hrs (11 hrs/wk)\n" +
      "  2. College / apprenticeship & FAFSA forms: 16 hrs\n" +
      "  3. Placement / ACT practice: 12 hrs\n" +
      "  4. Unplanned contingency reserve (10%): 8 hrs\n" +
      "  Total Allocated: 44 + 16 + 12 + 8 = 80 hrs (0 hrs overcommitted)",
    teach:
      "A monthly time budget works like a bank account. You cannot spend hours that already belong to classes, paid shifts, travel, meals, or real rest. Many juniors glance at blank calendar squares and assume every waking hour is usable work time. Subtracting fixed duties and recovery reveals your true flexible pool—here, 80 hours across October. Fitting study, applications, and a small reserve inside that cap prevents burnout.",
    guided: {
      prompt:
        "Look at the October Budget (80 flexible hours, fully booked). Suppose the café manager offers 6 extra shift hours per week (24 hours for the month). If the student says yes without changing anything else, what happens?",
      choices: [
        "Usable flexible time stays at 80 hours because paid shifts use different energy than academic study blocks",
        "Flexible capacity drops to 56 hours, leaving a 24-hour gap unless other goals or shift hours change",
        "The 8-hour reserve absorbs all 24 added shift hours while keeping coursework and forms fully untouched",
      ],
      correct: 1,
      hint: "Subtract the 24 added monthly shift hours from the 80 usable flexible hours, and compare with the 8-hour reserve.",
    },
    practice: {
      prompt:
        "In November, Jordan has 64 usable flexible hours after school, job, travel, and rest. He budgets 36 hours for classes, 14 for his trade portfolio, and 8 for reserve (58 hours total). A friend invites him to a 12-hour club build. What is the honest call?",
      choices: [
        "Note that 6 free hours remain—join for 6 scoped hours, trim another block, or wait until December",
        "Take all 12 hours right away by cutting out his planned sleep and sensory-recovery blocks for the month",
        "Count his flexible hours twice on paper so both the 58 booked hours and 12 club hours appear to fit",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each monthly item as a protected baseline block or a flexible capacity choice.",
      pairs: [
        ["Bus commute, meals, family duties, and daily decompression", "Fixed / protected baseline"],
        ["16 hours for FAFSA paperwork and scholarship essays", "Flexible capacity choice"],
        ["10% reserve for illness, transit delays, or surprise labs", "Flexible capacity choice"],
        ["Regular school hours and scheduled part-time job shifts", "Fixed / protected baseline"],
      ],
    },
    check: {
      prompt:
        "Why does the October Budget keep both daily rest in the baseline and an 8-hour monthly reserve?",
      choices: [
        "Juniors should avoid joining any clubs, sports, or paid shifts during fall semester",
        "Leaving blank hours helps a budget sheet print neatly onto one standard sheet of paper",
        "Rest prevents burnout while the reserve absorbs real surprises without wrecking classes",
      ],
      correct: 2,
    },
    reteach:
      "Think of each week like a 20-liter water tank. Classes, shifts, bus rides, meals, and genuine rest fill 16 liters before you open a planner. Treating all 20 liters as empty causes spills the day a headache or extra lab lands. Find your true flexible pool first using a calculator, table, or block chart. Then give each goal an honest slice inside that cap.",
    transfer: {
      setting: "Trade apprenticeship prep month",
      prompt:
        "Prepping for a spring electrical-trade test while working 16 hours weekly, Renee has 60 usable hours in March. Classes take 34 hours, test math takes 14, and reserve takes 6 (54 total). Her boss offers a 10-hour weekend shift. How should Renee decide?",
      choices: [
        "Accept all 10 hours right away and assume 4 spare hours will magically turn up during exam week",
        "Check the 10-hour offer against her 6 open hours, then ask for 6 hours or adjust 4 hours openly",
        "Drop her 6-hour reserve and cut 4 hours of sleep so she never turns down an extra weekend shift",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Isaiah's February budget shows 72 usable flexible hours after fixed duties and rest. His wish list totals 90 hours: 42 coursework, 20 college search, 16 extra track trips, and 12 driving practice. What reflects a realistic monthly budget?",
      choices: [
        "Trim 18 hours openly—like deferring part of college search or optional extras—and keep a small reserve inside 72",
        "Leave all 90 hours on the February sheet and hope every single task finishes twenty percent faster than planned",
        "Delete his daily meal and decompression lines from the baseline until the free hours on paper add up to 90",
      ],
      correct: 0,
      rubric: {
        what: "budgeting competing monthly commitments inside real usable capacity while protecting rest and contingencies",
        notYet:
          "Treats every unfilled hour on a calendar as usable work time or adds new commitments without checking total hour limits.",
        partly:
          "Lists fixed obligations and flexible goals accurately, needing a prompt to include recovery time or trim overcommitted hours.",
        yes: "Calculates true monthly flexible capacity, protects rest and contingency buffers, and resolves overcommitment through explicit trade-offs.",
      },
    },
  },

  "aivo.executive-function.11.organize-applications": {
    materials:
      "multi-month application master tracker, folder-naming guide, version-control cheat sheet, and accessible reminder alerts",
    stimulus:
      "Multi-Month Application & Portfolio Tracker (Master Table Excerpt)\n" +
      "• Naming Standard: YYYY-MM-DD_TargetOrg_Document_v# (e.g., 2026-10-18_StateTech_PersonalStatement_v2.pdf)\n" +
      "• Row 1 | StateTech Apprenticeship | Due: Nov 15 | Docs: Transcript (Requested Oct 10), Essay v2 (In Review), Ref Letter (Ms. Park — Confirmed) | Next Action: Follow up w/ counselor on Oct 24\n" +
      "• Row 2 | Metro Community Scholarship | Due: Dec 01 | Docs: FAFSA SAR (Saved), Essay v1 (Needs tailoring to 500-word prompt) | Next Action: Draft tailored v2 on Oct 28\n" +
      "• Row 3 | Regional Arts Portfolio | Due: Jan 10 | Docs: 8/10 pieces photographed, Artist Statement (Not started) | Next Action: Photograph final 2 pieces Nov 02",
    teach:
      "College forms, trade programs, FAFSA steps, and scholarships stretch over months. Each target asks for slightly different drafts, records, and reference letters. Dumping files into Downloads as 'essay_final_FINAL.docx' makes it easy to upload the wrong copy. Pair two clear habits instead. Keep one master tracker listing due dates, document statuses, and the next action. Store files in separate org folders using dated version names so every draft stays unmistakable.",
    guided: {
      prompt:
        "Look at the Master Table Excerpt. On October 22, the student edits the StateTech essay into a third draft. Which filename and tracker update keep every version clear?",
      choices: [
        "Overwrite the file as 'Essay_Newest_Final.pdf' and leave Row 1 saying 'Essay v2' until mid-November",
        "Save the draft inside the Metro Scholarship folder so both portals pull from one shared unlabeled copy",
        "Save '2026-10-22_StateTech_PersonalStatement_v3.pdf' in StateTech's folder and update Row 1's status",
      ],
      correct: 2,
      hint: "Follow the Naming Standard (date, organization, document, version) and keep the master table synchronized.",
    },
    practice: {
      prompt:
        "Maya applies to three nursing internships that each need a resume, vaccine record, and custom 400-word note. Last month she sent Clinic A a letter naming Clinic B. Which change prevents that mix-up?",
      choices: [
        "Keep one generic cover letter on her desktop and swap clinic names right before hitting send each time",
        "Use one folder per clinic with org-tagged filenames plus a quick pre-upload check on her tracker",
        "Leave all nine files inside browser Downloads and sort them by file size before uploading to portals",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each application risk to the tracking habit that prevents it.",
      pairs: [
        ["Uploading an old draft tailored to a different scholarship prompt", "Org-tagged version filenames in separate folders"],
        ["Forgetting that a recommender has not yet uploaded their letter", "Dedicated status column with follow-up date"],
        ["Staring at a giant row labeled 'Finish StateTech' without a clear start", "Single concrete Next Action column"],
        ["Losing confirmation receipts after submitting FAFSA or portal forms", "Subfolder for dated PDF submission receipts"],
      ],
    },
    check: {
      prompt:
        "Why does the master tracker include a 'Next Action' column beside each document instead of only the final due date?",
      choices: [
        "Tasks like transcripts and reference letters need action weeks before the final portal closes",
        "Online portals lock out students who check their application tracker more than once a month",
        "Listing next actions removes the need to keep backup copies of essays or portal receipts",
      ],
      correct: 0,
    },
    reteach:
      "Treat a multi-month application season like running a clean mail desk. Every package needs the right target label, the right contents, and a clear status tag. Give each program its own folder, stamp drafts with date + org + version, and track pending steps in one accessible table—spreadsheet, screen-reader list, or tabbed binder.",
    transfer: {
      setting: "Youth civic fellowship application",
      prompt:
        "Over four months, Andre applies to a youth fellowship, county internship, and two trade grants. Two programs require official school transcripts and mentor signatures. How should Andre organize from month one?",
      choices: [
        "Wait until one week before each portal closes so every requested signature carries a fresh date",
        "Keep every draft inside an email drafts box without logging which forms need outside sign-off",
        "Build one tracker flagging signature lead times and file org-tagged versions in separate folders",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two weeks before three December scholarships close, Sofia finds six files named 'Statement_Edit.docx' and 'Final2.pdf'. She also cannot recall whether transcripts went out to two committees. What is her best fix?",
      choices: [
        "Upload the most recently edited file to all three portals today and check on transcripts next month",
        "Sort files into org-tagged versioned folders, update a master tracker, and email to verify transcripts",
        "Delete all six drafts and write three brand-new essays from scratch without checking what she already saved",
      ],
      correct: 1,
      rubric: {
        what: "tracking multi-month application deadlines, document versions, and dependencies accurately",
        notYet:
          "Mixes drafts across targets with ambiguous filenames or tracks only final due dates without monitoring required documents.",
        partly:
          "Maintains a deadline list or folders, needing support to enforce clear version naming or log concrete upstream next actions.",
        yes: "Maintains a unified application tracker with org-tagged file versions, dependency statuses, and timely next actions.",
      },
    },
  },

  "aivo.executive-function.11.pace-long-sessions": {
    materials:
      "visual pacing timer or gentle chime app, 3-hour session block sheet, quality-checkpoint checklist, and sensory-break menu",
    stimulus:
      "3-Hour (180-Min) Deep-Work Pacing Plan — Saturday Capstone & Lab Session\n" +
      "• Block 1 (50 min): High-demand drafting or quantitative analysis (fresh focus)\n" +
      "• Break 1 (10 min): Away from screens—water, stretch, or quiet sensory reset\n" +
      "• Block 2 (45 min): Evidence tables & revision + 5-min mid-session quality check\n" +
      "• Break 2 (15 min): Protein snack + brief walk or eyes-closed rest\n" +
      "• Block 3 (45 min): Lower-friction editing, citation checks, or formatting\n" +
      "• Wrap-Up (15 min): Save versioned files, write next-session restart cue, rate energy (1–5)\n" +
      "• Total: 50 + 10 + 45 + 15 + 45 + 15 = 180 min | Quality Rule: If two errors repeat in a row during Block 3, pause early instead of grinding through fatigue.",
    teach:
      "Pushing straight through a three-hour paper or lab session looks productive, yet late-session quality drops sharply without breaks. After about 50 minutes of heavy thinking, focus wears thin and small errors multiply. Good pacing puts the hardest work first while energy is fresh. It then adds real screen-off breaks before exhaustion hits and uses a mid-session check to guide Block 3. Stopping early when errors repeat protects both your work and your health.",
    guided: {
      prompt:
        "During Saturday's 180-minute session, Malik finishes Block 1 feeling sharp and considers skipping Break 1 to keep rolling nonstop. Based on the Pacing Plan, what is his strongest choice?",
      choices: [
        "Take the planned 10-minute off-screen break now so focus and accuracy hold steady in Blocks 2 and 3",
        "Skip both scheduled breaks and work 180 minutes straight through so he shuts his laptop 25 minutes earlier",
        "Stay seated at the same bright screen during Break 1 scrolling tense group-chat threads on his phone",
      ],
      correct: 0,
      hint: "Think about what happens to late-session accuracy when breaks are skipped or filled with high-stimulation screen scrolling.",
    },
    practice: {
      prompt:
        "Keiko plans a 150-minute (2.5-hour) Sunday block to write a history analysis, check quotes, and format her reference list. Which plan best protects her late-session work?",
      choices: [
        "Spend 140 straight minutes adjusting margins first, then write the hardest analysis in the last 10 minutes",
        "Run 45 min analysis, 10 min break, 45 min analysis check, 10 min break, 30 min citations, 10 min wrap-up",
        "Work nonstop until her eyes blur, drift on videos for 45 minutes, and skip writing any wrap-up note",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each task or fatigue cue in a 3-hour session to the pacing move that protects quality.",
      pairs: [
        ["Complex data analysis requiring heavy working memory", "Schedule in Block 1 while cognitive energy is freshest"],
        ["Bibliography formatting and filename verification", "Place in Block 3 when demanding focus naturally dips"],
        ["Making three identical math slips in a row late in Block 3", "Pause early and log a clear restart note"],
        ["Feeling tight shoulders and screen glare after 50 focused minutes", "Take a planned screen-off water or sensory break"],
      ],
    },
    check: {
      prompt:
        "Why does the 3-Hour Plan save the final 15 minutes for saving files and writing a restart line?",
      choices: [
        "Most school laptops shut off automatically after two hours and forty-five minutes of use",
        "Cutting writing time short makes essays briefer and easier for teachers to grade quickly",
        "A calm wrap-up prevents lost files and makes starting the next session much smoother",
      ],
      correct: 2,
    },
    reteach:
      "Treat a three-hour study block like a steady hike, not an all-out dash. Hikers pause for water at planned markers before their legs shake. Put demanding thinking in Block 1, step away from screens during breaks—using rest, hydration, movement, or sensory resets that fit your body—and let a mid-session quality check tell you whether to edit lightly or wrap up.",
    transfer: {
      setting: "Graphic design portfolio studio",
      prompt:
        "In a 2.5-hour studio block polishing portfolio layouts, Owen notices at minute 110 that he keeps misaligning margins and missing typos in captions. What pacing choice shows strong self-management?",
      choices: [
        "Push through another 40 straight minutes without pausing so he proves he can outlast eye strain",
        "Take a real break or wrap up cleanly now, leaving a restart note for fresh eyes tomorrow",
        "Export and submit the misaligned captions immediately just so the studio block feels finished",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Zoe sets a 3-hour Saturday block for calculus proofs (high demand) and binder tabs (low demand). She often hyperfocuses until a headache triggers sign slips. Which session layout fits her needs best?",
      choices: [
        "Put calculus in Blocks 1–2 with screen-off breaks and an error check, tabs in Block 3, then wrap up",
        "Spend 60 minutes on binder tabs first, skip breaks, and tackle the hardest proofs in the last 90 minutes",
        "Work nonstop on calculus with zero break alerts and stop only once a headache forces her to quit",
      ],
      correct: 0,
      rubric: {
        what: "pacing work sessions longer than two hours with planned recovery breaks and quality checks",
        notYet:
          "Works nonstop without breaks until fatigue triggers errors, or places highest-demand work at the very end of a long block.",
        partly:
          "Includes one or two breaks in a long session, needing support to match task demand to energy or act on late-session quality checks.",
        yes: "Structures multi-hour sessions with front-loaded high-demand work, restorative off-screen breaks, quality checks, and a clear wrap-up.",
      },
    },
  },

  "aivo.executive-function.11.patch-memory-slips": {
    materials:
      "capture-gap diagnostic log, single-inbox capture tool (phone, notebook, or AAC notes), and system-patch checklist",
    stimulus:
      "Capture-Gap Diagnostic Log — Fixing the Leak, Not Blaming Yourself\n" +
      "• Incident 1: Forgot to bring signed lab-safety sheet on Wednesday.\n" +
      "  - Where it leaked: Put form in backpack pocket Monday without adding a Tuesday-night packing alert.\n" +
      "  - System Patch: Drop permission forms into a bright 'Sign & Return' front sleeve + set recurring 8:00 PM bag-check cue.\n" +
      "• Incident 2: Missed supervisor's verbal update about changing Friday's opening shift from 4:00 to 3:30.\n" +
      "  - Where it leaked: Agreed verbally in a noisy breakroom without writing or texting a confirmation.\n" +
      "  - System Patch: Log every verbal schedule change immediately in calendar + send a brief confirmation message.",
    teach:
      "Missing a step or losing a spoken direction happens to everyone. Telling yourself to 'just try harder to remember' rarely fixes anything. Working memory has natural limits, especially in loud hallways or busy shifts. Treat each slip as a clue about your capture setup instead. Trace back to the exact spot where the detail leaked—never written down, jotted on a stray scrap, or never checked on time—and add one concrete patch.",
    guided: {
      prompt:
        "During robotics cleanup, the mentor says aloud that safety forms are due Thursday. Sam nods while holding tools, writes nothing down, and arrives Thursday empty-handed. Using the Diagnostic Log, what is the best root-cause patch?",
      choices: [
        "Promise himself to listen much harder whenever mentors announce due dates during noisy cleanups",
        "Spot the uncaptured spoken note and build a habit of logging dates right away via voice, AAC, or card",
        "Leave robotics cleanup early every afternoon so no mentor can give him spoken reminders in the lab",
      ],
      correct: 1,
      hint: "Trace which handoff leaked (verbal instruction with no capture) and pick a structural fix rather than willpower alone.",
    },
    practice: {
      prompt:
        "Aaliyah writes homework cleanly in her planner at 2:45 PM, yet still forgets Monday tasks because the planner stays zipped inside her bag until bedtime. Where is the gap, and what patch fixes it?",
      choices: [
        "Buy three brand-new paper planners so every subject sits inside its own brightly colored notebook",
        "Stop writing class tasks down completely because her planner clearly does not help her recall work",
        "The leak is at check time, not capture—add a 4:00 PM cue that sets the open planner on her desk",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each repeated memory slip to the exact system leak it points to.",
      pairs: [
        ["Verbally agreeing to cover a coworker's shift and forgetting the start time", "No immediate capture or written confirmation"],
        ["Writing notes on three loose receipts that vanish before Friday", "Scattered capture instead of one trusted inbox"],
        ["Completing a worksheet accurately but leaving it on the kitchen counter", "Missing pack-up and launch-pad checkpoint"],
        ["Logging a due date correctly on a calendar you never open", "Broken review trigger at decision time"],
      ],
    },
    check: {
      prompt:
        "Why does tracing a capture gap work better than blaming a missed task on 'being forgetful'?",
      choices: [
        "Self-blame leaves the broken handoff untouched, so the exact same slip repeats next week",
        "Adults with solid executive skills never use calendars, checklists, or external reminders",
        "Teachers and managers waive missed deadlines once a student admits to a working-memory slip",
      ],
      correct: 0,
    },
    reteach:
      "Picture your reminder routine like water pipes running to a sink. If water never arrives, blaming the faucet fixes nothing—you check the pipe for the loose joint. Did a spoken request vanish before capture, hide on a scrap of paper, or sit inside an unopened app? Patch that one joint with a trusted inbox, whiteboard photo, text recap, or evening bag check.",
    transfer: {
      setting: "Part-time pharmacy counter clerk",
      prompt:
        "At a pharmacy-clerk job, Darius hears two spoken restock requests from the lead tech while ringing up customers. After lunch, he forgets the second request. Which workplace patch fixes that leak?",
      choices: [
        "Avoid standing near the lead technician whenever customers line up along the pharmacy counter",
        "Repeat both item names silently in his head over and over until his lunch break finishes",
        "Use a pocket pad or approved handheld note to log spoken tasks right away and confirm them briefly",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In three weeks, Priya twice forgot to attach PDF rubrics when emailing lab partners, even though the files sat ready in her folder. Which move uses the Capture-Gap Diagnostic approach?",
      choices: [
        "Tell her lab group she is scatterbrained with email and ask them to remind her after every note",
        "Trace the slip to a missing pre-send check and make attaching files step one before typing an address",
        "Stop emailing lab files completely and print paper packets even when her partners work from home",
      ],
      correct: 1,
      rubric: {
        what: "tracing a memory slip to the exact capture or retrieval leak and installing a concrete system patch",
        notYet:
          "Attributes missed steps to personal flaws or vows to try harder mentally without identifying or fixing the system leak.",
        partly:
          "Identifies where information dropped out, needing a cue to design a specific, repeatable patch at that handoff point.",
        yes: "Pinpoints the exact capture, storage, or retrieval gap behind a slip and installs a practical safeguard to prevent repeats.",
      },
    },
  },

  "aivo.executive-function.11.postmortem-the-outcome": {
    materials:
      "outcome postmortem two-column chart, controllable vs. external factor tags, evidence log, and AAC or typed reflection sheet",
    stimulus:
      "Honest Outcome Postmortem — Separating What You Controlled from What You Didn't\n" +
      "• Event: Scored 68% on AP U.S. History Unit Exam (Goal: 82%+)\n" +
      "• Controllable Process Factors (Evidence-Backed):\n" +
      "  - Reviewed vocabulary flashcards only; completed 0 practice document-analysis essays\n" +
      "  - Started studying 2 nights before exam despite knowing the date 3 weeks earlier\n" +
      "• Uncontrollable / External Factors (Honest Context):\n" +
      "  - Fire-drill evacuation interrupted exam room for 18 minutes\n" +
      "  - Unexpected essay prompt focused on a minor sub-topic mentioned once in lecture\n" +
      "• Next-Cycle Rule: Change 1–2 controllable inputs next time; do not rewrite history or claim 100% certainty about outcomes.",
    teach:
      "After a rough test grade or a rejected internship, two extremes pull at you. One claims every detail was your fault. The other blames outside luck so nothing changes next time. An honest postmortem splits controllable habits from outside events using real evidence. A fire drill or tough applicant pool genuinely affects results. Starting two nights early or skipping practice drafts also lowers your odds. Naming both columns calmly lets you improve without faking certainty.",
    guided: {
      prompt:
        "Review the U.S. History Postmortem above. Which takeaway separates controllable prep from external events honestly without stretching either side?",
      choices: [
        "Blame the 18-minute fire drill for the entire 68% score and keep using flashcards two nights prior",
        "Claim she controlled the whole exam room and never expect fair test conditions in future classes",
        "Note the fire-drill impact honestly while shifting prep to include practice essays a week ahead",
      ],
      correct: 2,
      hint: "Look for the option that respects external disruption while still targeting the two controllable study habits.",
    },
    practice: {
      prompt:
        "Noah applies to a coding internship with 120 applicants for 6 spots and is not picked. Reviewing his work, he uploaded two hours before the cutoff with two broken GitHub links. Which postmortem note is most honest?",
      choices: [
        "Steep odds (120 for 6 spots) sat outside his control, while link checks and early submission are upgrades he owns",
        "Fixing those two broken GitHub links would have guaranteed selection over all 119 rivals with 100 percent certainty",
        "The tiny 5 percent acceptance rate proves his portfolio polish and broken links had zero effect on reviewers",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each debate tournament factor as a controllable process input or an outside event.",
      pairs: [
        ["Number of practice rebuttal rounds completed during the week prior", "Controllable process input"],
        ["Weather delay that shortened morning warm-up room access", "Uncontrollable external factor"],
        ["Whether evidence cards were clearly tagged and backed up offline", "Controllable process input"],
        ["Individual judge's stylistic preference between two closely matched teams", "Uncontrollable external factor"],
      ],
    },
    check: {
      prompt:
        "Why does an honest review avoid claiming 'Fixing X would have guaranteed a win'?",
      choices: [
        "Controllable prep habits almost never affect long-term high-school or early career results",
        "Outcomes mix your habits with outside factors, so stronger prep improves odds without certainty",
        "Looking back at past outcomes adds little value once an instructor posts a final rubric score",
      ],
      correct: 1,
    },
    reteach:
      "Think of reviewing game film after a close match. Draw a line down the center of a page. On the left, list dials your hands control: start dates, practice style, link checks, and asking for accommodations early. On the right, list the weather: other applicants, room disruptions, and grading noise. Seeing both sides keeps you grounded and focused on useful tweaks.",
    transfer: {
      setting: "Part-time cafe shift review",
      prompt:
        "On a busy Friday cafe shift, Elena's counter fell behind when a surprise tour bus of 35 guests arrived right as the receipt printer jammed. She had also skipped restocking cups before the rush. What should she tell her shift lead?",
      choices: [
        "The tour bus and printer jam were outside my reach, and I will tighten my pre-rush cup check before Fridays",
        "The rush went badly solely because I am unsuited for food service, regardless of the tour bus or printer",
        "None of the delay touched my station because the sudden tour bus alone explains every missing cup stack",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mateo is not chosen after a scholarship interview. His notes show strong clarity with his prepared AAC/text card, yet he skipped checking the fund's local service mission. The panel also later noted budget cuts halved awards this year. Which summary fits best?",
      choices: [
        "Skip reading about organizations in future rounds because sudden committee budget cuts make prep pointless",
        "Assume his communication tool cost him the award even though panelists praised his clear outline",
        "Treat the funding cut as external while adding a 20-minute mission check to his interview prep list",
      ],
      correct: 2,
      rubric: {
        what: "reviewing an outcome honestly by separating controllable process factors from external conditions",
        notYet:
          "Blames external circumstances entirely or claims total personal fault without distinguishing controllable inputs from outside variables.",
        partly:
          "Lists both controllable and external factors, needing a cue to translate one controllable insight into a concrete next-cycle tweak.",
        yes: "Distinguishes evidence-backed controllable inputs from uncontrollable context and selects realistic adjustments without false certainty.",
      },
    },
  },

  "aivo.executive-function.11.shrink-the-stuck-step": {
    materials:
      "stall-diagnosis card, 5-minute micro-step builder, assistive-tech dictation or starter template, and visual progress check",
    stimulus:
      "Stall-Restart Protocol — Unfreezing Long-Term Work\n" +
      "• Original Stalled Task: 'Write Junior Research Paper (8 pages)' — untouched for 9 days\n" +
      "• Name the Exact Stuck Point: Not laziness—unclear how to organize 14 collected PDFs into sections.\n" +
      "• Shrink Ladder:\n" +
      "  - Still too big: 'Outline the whole paper'\n" +
      "  - Still too fuzzy: 'Sort all 14 articles'\n" +
      "  - Workable Restart Step: 'Open blank doc, type 3 tentative section headings, and drop 2 PDF titles under Heading 1.'\n" +
      "• Rule: Keep shrinking until the next action is concrete, visible, and small enough to begin calmly right now.",
    teach:
      "Big projects rarely freeze because you do not care. They stall when the next line on your list is huge or fuzzy—like 'Do FAFSA' or 'Write 8-page paper.' Staring at a giant label fuels avoidance while days slip away. Restarting takes two calm moves. First, name the exact snag blocking you, such as a missing login or blank-page worry. Then shrink the very next physical step until it feels small enough to start right now.",
    guided: {
      prompt:
        "Jordan's summer-internship form has sat untouched for six days because the portal asks for a 600-word essay and blank pages make him freeze. Using the Stall-Restart Protocol, which step shrinks the stuck point well?",
      choices: [
        "Open the doc and type three rough bullet lines on one project, skipping polish for now",
        "Vow to write, edit, and proofread all 600 polished words in a single sitting before standing up",
        "Rewrite 'Finish whole internship form' in bold red ink across the top of tomorrow's task page",
      ],
      correct: 0,
      hint: "Look at the Workable Restart Step on the Shrink Ladder—pick the small, concrete physical action that breaks the blank-page freeze.",
    },
    practice: {
      prompt:
        "Chloe has put off fixing her biology lab report for five days. Checking her stuck point, she sees she does not grasp how to compute percent yield from her mass table. Which shrunken step targets the real snag?",
      choices: [
        "Spend an hour tuning title-page fonts and border colors without ever opening her raw mass table",
        "Tell herself she must finish the entire lab report tonight or accept a zero when class meets",
        "Highlight the percent-yield rule and email her teacher one clear question about Row 2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stalled project snag to the shrunken restart step that unfreezes it.",
      pairs: [
        ["Stalled FAFSA submission (missing parent tax line)", "Text parent one specific question requesting the 2025 AGI figure"],
        ["Stalled 10-slide capstone deck (overwhelmed by design)", "Type plain-text titles onto Slides 1–3 with zero styling yet"],
        ["Stalled scholarship essay (blank-page perfectionism)", "Dictate or type four messy bullet notes answering only Prompt Part 1"],
        ["Stalled garage robotics repair (unclear wiring fault)", "Photograph current wire pins and test only Connection A"],
      ],
    },
    check: {
      prompt:
        "Why does naming the exact snag BEFORE shrinking the step work better than picking any random easy chore?",
      choices: [
        "Unrelated easy chores like cleaning drawers always resolve complex academic writing blocks",
        "Pinpointing the real snag ensures your tiny next step actually clears what kept work frozen",
        "Shrinking a step automatically reduces the full page count required by the class rubric",
      ],
      correct: 1,
    },
    reteach:
      "When a heavy crate will not slide, shoving harder at the same stuck corner only drains your strength. Pause and shine a light on the snag—missing info, messy files, or blank-page nerves. Cut your very next move down to one clear step via typing, voice, switch scan, or pen. Taking one small step breaks the freeze fast.",
    transfer: {
      setting: "Regional art showcase prep",
      prompt:
        "Prepping six clay pieces and an artist note for a regional show, Dev has avoided writing for a week because talking about his art feels awkward. Which shrunken restart gets him moving?",
      choices: [
        "Wait until the final weekend before jury cutoff so intense panic forces a full draft onto paper",
        "Promise to draft the finished artist statement and photograph all six clay sculptures tonight",
        "Pick one piece and record a two-sentence voice or text note naming one texture he likes in it",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For ten days, Hannah avoided her history film because 25 raw interview clips feel overwhelming to cut into a 6-minute story. What shows mastery of shrinking the stuck step?",
      choices: [
        "Name 'unsorted clip overload' as the snag and start by tagging just the first 3 clips Keep or Skip",
        "Watch all 25 clips end to end without notes until a finished film outline clicks inside her head",
        "Copy 'Edit 6-minute film' onto each new daily planner page and hope tomorrow feels less stressful",
      ],
      correct: 0,
      rubric: {
        what: "diagnosing why long-term work stalled and shrinking the next action until it becomes workable",
        notYet:
          "Repeats the same oversized task label daily or waits for sudden motivation while the project remains frozen.",
        partly:
          "Breaks a stalled project into smaller chunks, needing prompting to name the real snag or shrink the first step further.",
        yes: "Names the concrete stuck point accurately and shrinks the immediate next step into a low-friction action that restarts progress.",
      },
    },
  },

  "aivo.executive-function.11.start-undeadlined-work": {
    materials:
      "implementation-intention cue card, recurring calendar trigger, low-friction starter kit, and weekly habit check-in log",
    stimulus:
      "Self-Directed Start-Trigger Blueprint (For Work With No External Due Date)\n" +
      "• High-Value Undeadlined Goals: SAT/ACT or placement prep, trade-exam math review, college-list research, portfolio skill-building.\n" +
      "• Why They Drift: No teacher checks tomorrow, so urgent chores always crowd them out.\n" +
      "• Reliable Start Trigger Formula: [Existing Anchor Event] + [Exact Location/Tool Ready] + [Defined 25-Min First Action]\n" +
      "  - Weak: 'Study for ACT sometime this weekend.'\n" +
      "  - Strong: 'Every Tuesday and Thursday right after my 4:15 snack at the kitchen table, open Bookmarked Practice Set tab and complete 8 math items.'",
    teach:
      "Through tenth grade, almost every school task carries a teacher due date that nudges you to start. In eleventh grade, many valuable goals have no immediate deadline—like test prep, trade math, college lists, or portfolio work. Waiting to feel 'in the mood' lets months slip by untouched. Build your own start trigger instead. Tie a short 20-to-25-minute starter block to an existing routine, and pre-stage the exact book or tab so starting takes little effort.",
    guided: {
      prompt:
        "Marcus wants steady math practice for an electrical-union exam four months away, yet weeks pass with zero work done. Using the Start-Trigger Blueprint, which self-set trigger is most reliable?",
      choices: [
        "Plan to practice trade math on whichever random evening feels calm and leaves high spare energy",
        "Tie 10 math problems to Monday and Wednesday right after bus arrival with his workbook set on the desk",
        "Wait until three days before the union exam so deadline stress replaces the need for weekly practice",
      ],
      correct: 1,
      hint: "Check the Strong formula in the blueprint: an existing routine anchor + ready tool + clear small action.",
    },
    practice: {
      prompt:
        "Layla wants to compare affordable nursing programs this spring even though applications open in fall. Her wish 'Research colleges on weekends' keeps failing. What should replace it?",
      choices: [
        "Set a fixed cue: 'Sunday at 11:00 AM after breakfast, log costs and prerequisites for 2 schools'",
        "Draw five bright exclamation marks beside 'Research colleges' on a sticky note taped to her wall",
        "Decide college research cannot happen until a counselor assigns graded weekly research worksheets",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each statement as a concrete start trigger or a vague wish likely to drift.",
      pairs: [
        ["'After Thursday dinner cleanup, open the portfolio folder and edit 1 photo for 20 minutes'", "Concrete start trigger"],
        ["'Practice placement-test reading whenever I feel bored this month'", "Vague wish likely to drift"],
        ["'At 7:40 AM in the library before homeroom, complete 6 vocab cards via screen reader'", "Concrete start trigger"],
        ["'Start drafting scholarship essays soon once classes calm down'", "Vague wish likely to drift"],
      ],
    },
    check: {
      prompt:
        "Why does pre-staging your tool—like bookmarking a practice tab or leaving a workbook open—help a start trigger work?",
      choices: [
        "Pre-staged workbooks automatically complete the first several practice problems for you",
        "Setting out study tools guarantees no urgent schoolwork or shift swaps appear that week",
        "Removing setup friction lets you move straight from your anchor into work before drifting",
      ],
      correct: 2,
    },
    reteach:
      "When no bell rings to begin, you build the starting cue yourself. Pick an anchor that already runs like clockwork—an afternoon snack, stepping off the bus, or finishing breakfast. Put your tool within reach (a pinned tab, AAC cue button, or open binder) and pair it with one crisp 20-minute goal so starting takes no debate.",
    transfer: {
      setting: "Independent coding portfolio project",
      prompt:
        "To prep for a summer tech apprenticeship, Javier wants to build a small accessible web app with no class grade attached. After two empty weeks, which cue gets steady progress rolling?",
      choices: [
        "Tie a 25-minute coding block to Tuesday and Saturday after breakfast with one pinned starter ticket",
        "Plan to code for six nonstop hours on whichever random Sunday afternoon happens to feel inspiring",
        "Announce online that he will finish the whole app this month without setting any specific start cues",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Brianna wants to practice business emails and study the driver's manual over two months before turning eighteen, with no school due date. Which plan shows strong start-trigger design?",
      choices: [
        "Leave the manual on a closet shelf and plan to read big chapters whenever homework ends early",
        "Link two 20-minute blocks to fixed anchors—Wednesday snack and Saturday lunch—with ready links",
        "Hold off until one week before her DMV appointment and job hunt so last-minute urgency sparks action",
      ],
      correct: 1,
      rubric: {
        what: "initiating important undeadlined work by attaching concrete start triggers to existing routines",
        notYet:
          "Relies on vague wishes like 'sometime this weekend' or waits for external urgency before starting long-range goals.",
        partly:
          "Picks a recurring day for self-directed work, needing a cue to tie it to a concrete routine anchor and pre-staged starter action.",
        yes: "Engineers reliable start triggers combining an existing anchor, pre-staged tools, and a crisp starter scope for undeadlined work.",
      },
    },
  },

  "aivo.executive-function.11.track-term-trends": {
    materials:
      "6-week grade-and-feedback log, error-pattern tally chart, strategy-adjustment memo, and accessible spreadsheet",
    stimulus:
      "Mid-Term Feedback & Timing Trend Log — AP Environmental Science (Weeks 1–5)\n" +
      "• Wk 1 | Lab Report #1 | Started: 1 day prior | Score: 74% | Feedback: 'Data table strong; error analysis missing.'\n" +
      "• Wk 2 | Content Quiz 1 | Prep: Flashcards | Score: 88% | Feedback: 'Accurate recall of terms.'\n" +
      "• Wk 3 | Lab Report #2 | Started: 1 day prior | Score: 71% | Feedback: 'Math correct; conclusion rushed, no error analysis.'\n" +
      "• Wk 4 | Content Quiz 2 | Prep: Flashcards + practice Qs | Score: 91% | Feedback: 'Strong conceptual reasoning.'\n" +
      "• Wk 5 | Lab Report #3 | Started: Night before | Score: 73% | Feedback: 'Graphs clear; missing error analysis section again.'\n" +
      "• Remaining Term: 3 Lab Reports + 2 Unit Exams still ahead (Weeks 6–12).",
    teach:
      "Waiting for final report cards leaves no time to change how a class turns out. Logging scores, start times, and teacher notes together across Weeks 1 to 5 exposes clear trends early. In the log above, quizzes average near 90 percent while labs sit in the low 70s. The repeated note shows why: starting one night ahead crowds out error analysis every single time. Spotting that trend mid-term lets you make one sharp fix while half the term remains.",
    guided: {
      prompt:
        "Check the Weeks 1–5 Science Trend Log. Which mid-term strategy shift directly repairs the pattern in the records?",
      choices: [
        "Double weekly time spent drilling vocabulary flashcards even though quiz scores already sit at 88% to 91%",
        "Drop the course right away because three lab scores in the low 70s prove the science ideas are out of reach",
        "Start lab reports three days ahead and add a pre-submit check confirming the error analysis is complete",
      ],
      correct: 2,
      hint: "Compare the quiz scores against the repeated comment on all three lab reports and when each lab draft began.",
    },
    practice: {
      prompt:
        "Halfway through fall term, Caleb logs Precalculus trends: daily homework averages 95%, while three tests average 72% with notes reading 'Solid setups, sign slips near end of period.' Five weeks remain. What is Caleb's best shift?",
      choices: [
        "Stop turning in daily math sets completely since his homework average already sits well above 90 percent",
        "Check eligible test supports like extended time and drill a brief two-line sign check on practice tests",
        "Wait until December finals week to see whether his unit-test scores climb upward naturally on their own",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mid-term pattern across grades, timing, and feedback to the targeted shift it calls for.",
      pairs: [
        ["Strong quizzes (90%), repeated late penalties on Friday essays", "Shift essay drafting two days earlier with Thursday check-in"],
        ["High lab scores, low multiple-choice exam scores on applied graphs", "Swap passive rereading for untimed graph-interpretation practice"],
        ["Steady B+ work dropping sharply on weeks with 16+ job hours", "Cap weekly work shifts before heavy exam weeks"],
        ["Repeated rubric notes asking for text citations in history paragraphs", "Add a quote-verification pass before submitting every response"],
      ],
    },
    check: {
      prompt:
        "Why does logging start times and teacher notes beside grades help more than tracking scores alone?",
      choices: [
        "Scores show a dip, while timing and comments show the exact modifiable habit causing it",
        "Grade portal percentages are rarely accurate until after a semester closes completely",
        "Logging start dates removes the need to read instructor notes on returned rubric sheets",
      ],
      correct: 0,
    },
    reteach:
      "Treat a mid-term check like reading a fuel gauge halfway through a road trip instead of waiting until the tank runs dry. Keep four columns in a simple sheet or notebook: Task, Start Date, Score, and Repeated Note. Scan down the rows in Week 5. Where scores dip repeatedly, the repeated note points straight to the fix—starting earlier, using assistive proof tools, or tweaking study methods.",
    transfer: {
      setting: "Dual-enrollment writing workshop",
      prompt:
        "After three college-writing drafts, Nadia logs a steady note: 'Sharp thesis and quotes, yet transitions jump—drafts uploaded right before midnight.' Half the term remains. Which adjustment fits her data?",
      choices: [
        "Spend extra hours rewriting thesis stems every week while keeping her midnight upload habit unchanged",
        "Set a rough-draft cutoff 24 hours early and run a text-to-speech listen pass checking transitions",
        "Accept the current score band and wait until next spring's writing class to practice transitions",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Midway through spring, Andre's log shows four Economics sets scored 76%–79% with one repeated note ('Graphs clear; explanations omit unit labels'). He always does them Sunday night after a 6-hour shift. Which fix targets the trend?",
      choices: [
        "Keep doing sets Sunday night after work and spend extra time sketching additional supply graphs",
        "Wait until May final exams to check whether missing unit labels still deduct points on rubrics",
        "Move Economics sets to Saturday morning before work and add a final unit-label scan before upload",
      ],
      correct: 2,
      rubric: {
        what: "tracking grades, work timing, and feedback trends mid-term to make a timely strategy adjustment",
        notYet:
          "Looks only at final scores at term's end or changes study habits randomly without checking recurring feedback patterns.",
        partly:
          "Logs grades and comments across weeks, needing prompting to connect timing patterns to a concrete mid-term adjustment.",
        yes: "Tracks scores, timing, and feedback across the term, diagnoses recurring patterns early, and adjusts strategy while grades can still shift.",
      },
    },
  },

  "aivo.executive-function.11.transfer-the-strategy": {
    materials:
      "cross-domain strategy-fit matrix, transfer test log, adaptation notes card, and screen-reader or print rubric",
    stimulus:
      "Cross-Domain Strategy-Transfer Test Card\n" +
      "• Source Strategy (Debate Prep): Build two-column claim/counterclaim cards with concise source tags before speaking.\n" +
      "• Candidate New Domain (AP History Synthesis Essay): Needs clear thesis, multiple primary sources, and counterargument rebuttal.\n" +
      "• Fit Audit:\n" +
      "  - What transfers cleanly: Two-column claim/counterclaim organization and source tagging.\n" +
      "  - What needs adaptation: Spoken shorthand bullets must expand into full analytical paragraphs with historical context.\n" +
      "  - When NOT to transfer: Purely narrative creative writing where formal counterclaims feel forced.",
    teach:
      "You already use smart tools outside class—like game-film review, music rehearsal loops, debate prep, or code debugging. Yet many students treat schoolwork like a totally separate world. Transferring a strategy means borrowing the core move that helps in one area and testing how it fits a new task. Good transfer is never blind copy-paste. Check what carries over cleanly, tweak the format for the new subject, and drop the tool if a trial shows poor fit.",
    guided: {
      prompt:
        "Sofia thrives at music 'slow-looping'—isolating the exact four tricky bars of a violin piece and rehearsing those bars before playing the full song. She tests this tool on Precalculus sets. What is the best adapted fit?",
      choices: [
        "Isolate the exact tricky step like factoring, practice three targeted cases, then solve a full problem",
        "Play loud violin pieces while reading the whole math textbook chapter straight through cover to cover",
        "Copy every solved math example from the start of the chapter in order without pausing on tricky lines",
      ],
      correct: 0,
      hint: "Look for the underlying mechanism of slow-looping (isolating the specific snag before running the full piece).",
    },
    practice: {
      prompt:
        "In chess club, Marcus reviews every match by flagging the one turning-point move where his plan weakened rather than replaying routine openings. He tries that move on returned Chemistry exams. What shows smart transfer?",
      choices: [
        "Recopy every test question he already got right so his chemistry study binder looks neat and full",
        "Pinpoint the exact reasoning step where each missed item went off track and log the corrected rule",
        "Drop the chess idea right away because chemistry tests do not involve a sixty-four-square game board",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cross-domain strategy transfer to the judgment of how well it fits.",
      pairs: [
        ["Debate claim/counterclaim cards adapted for a persuasive policy essay", "Strong fit with paragraph expansion"],
        ["Sports game-film error tagging adapted to reviewing returned math exams", "Strong fit for targeting recurring slips"],
        ["Kitchen mise-en-place staging adapted to setting up a chemistry lab bench", "Strong fit for reducing mid-task scramble"],
        ["Formal courtroom cross-examination template forced onto a lyric poem", "Poor fit; choose a different approach"],
      ],
    },
    check: {
      prompt:
        "After borrowing a work or club habit for a new class, how should you judge whether to keep, adapt, or drop it?",
      choices: [
        "Keep it forever no matter what happens because a tool that worked once must fit every subject",
        "Quit using it after five minutes if the new class asks for even one small change in format",
        "Review trial evidence—did clarity or quality improve, and which piece needs tailoring to fit?",
      ],
      correct: 2,
    },
    reteach:
      "Think of your strategies like tools you carry between workshops. A tape measure works just as well for sewing as for carpentry, whereas a wood chisel ruins cloth. When a habit helps in sports, cooking, gaming, or work shifts, name its core move—such as staging supplies or isolating errors. Try it in a new class, adjust the format, and let real results guide your call.",
    transfer: {
      setting: "Culinary prep to biology lab",
      prompt:
        "On restaurant prep shifts, Carmen uses 'mise en place'—measuring and arranging every item in order before cooking. She wants to bring that habit into multi-step biology labs where she feels scattered. Which transfer works best?",
      choices: [
        "Stage and label all glassware, pipettes, solutions, and data columns in order before starting reactions",
        "Bring stainless kitchen measuring spoons into biology class instead of using lab graduated cylinders",
        "Skip reading the lab protocol ahead and improvise each chemical step like inventing a casual dinner",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Devon debugs Python code by testing one small function at a time before merging files. He tests that habit on a 1,500-word scholarship essay, yet editing isolated lines makes his story feel choppy. What shows strong fit judgment?",
      choices: [
        "Keep editing every sentence purely in isolation even though the finished essay reads disconnected",
        "Keep isolated checks for facts and grammar, while adding a full read-aloud pass to protect story flow",
        "Decide coding habits share nothing with writing and abandon all structured essay revision completely",
      ],
      correct: 1,
      rubric: {
        what: "transferring a working strategy across domains, adapting its format, and evaluating fit from evidence",
        notYet:
          "Treats skills from hobbies, work, or other courses as unrelated, or copies a tool rigidly without checking domain fit.",
        partly:
          "Borrows a familiar strategy for a new setting, needing prompting to adapt parts that clash or judge results after a trial.",
        yes: "Extracts the core mechanism of a proven strategy, adapts it to a new domain's demands, and evaluates fit using real trial evidence.",
      },
    },
  },

  // ===========================================================================
  // GRADE 12 EXECUTIVE FUNCTION (13 skills)
  // Key balance target: { 0: 21, 1: 22, 2: 22 }
  // ===========================================================================

  "aivo.executive-function.12.describe-own-profile": {
    materials:
      "work-profile evidence sheet, interview talking-points card, strengths-and-supports template, and AAC, text, or voice rehearsal tool",
    stimulus:
      "Evidence-Based Work Profile — Job & College Transition Summary\n" +
      "• Proven Strengths (With Evidence): Accurate pattern analysis, calm troubleshooting, strong visual-system documentation (built lab inventory sheet used by 12 peers).\n" +
      "• Known Friction Pattern: Multi-part verbal instructions delivered rapidly without written follow-up can drop Step 3 or 4.\n" +
      "• Reliable Offsetting Supports: Written task checklists, brief email/message confirmations, and 5-minute end-of-shift recap notes.\n" +
      "• Interview Framing Rule: Lead with capability, name one realistic friction pattern matter-of-factly, and close with the exact support system you already run.",
    teach:
      "Job panels, apprenticeship leads, and college advisors often ask how you work best and where snags occur. Claiming you have zero weaknesses sounds fake. Harsh self-criticism like 'I am awful at focus' hides your strengths and makes listeners unsure how you succeed. Use a calm, evidence-based profile instead. Share a real strength backed by results, name one recurring friction pattern neutrally, and explain the working support—like checklists, captions, or AAC notes—you already use.",
    guided: {
      prompt:
        "In an interview for a paid IT help-desk apprenticeship, the manager asks how you stay accurate across busy tickets. Using the Work Profile above, which answer lands best?",
      choices: [
        "I never make mistakes under any job pressure, so I skip keeping ticket checklists or recap notes",
        "I troubleshoot calmly; since fast verbal lists blur, I log ticket steps and confirm in writing",
        "I am pretty scatterbrained with spoken tasks, so I mostly hope teammates remind me what comes next",
      ],
      correct: 1,
      hint: "Look at the Interview Framing Rule: pair a real strength with an honest friction pattern and the working support you use.",
    },
    practice: {
      prompt:
        "Before freshman registration, Elena reviews her high-school record. She excels in hands-on labs and seminars, yet underestimates reading load when taking three reading-heavy classes at once. How should she brief her advisor?",
      choices: [
        "Hide her reading-load trend and enroll in four dense seminar courses to prove she can push through",
        "Tell her advisor she cannot handle college reading at all and ask to waive every writing requirement",
        "Share her lab strengths plus reading-load data and build a balanced term mixing labs and seminars",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each work-profile line as honest and clear, overly harsh, or claiming perfection.",
      pairs: [
        ["'I excel at inventory audits; to prevent missed verbal updates, I confirm shift changes in writing'", "Honest and clear"],
        ["'I am hopeless at staying organized and always mess up complex schedules'", "Overly harsh"],
        ["'I have zero weak areas and can memorize every policy manual after one glance'", "Claiming perfection"],
        ["'My visual drafting is strong, and I prevent late-stage typos by running a screen-reader proof pass'", "Honest and clear"],
      ],
    },
    check: {
      prompt:
        "Why does pairing an honest error pattern with your working support routine build trust with an employer?",
      choices: [
        "It shows real self-awareness and proves you already own reliable systems for accurate work",
        "It shifts full duty for catching every detail onto your shift manager or college advisor",
        "It signals you will never need written onboarding guides, captions, or standard job tools",
      ],
      correct: 0,
    },
    reteach:
      "Sharing your work profile is not a confession—it is a short user guide for getting your best work. Build three calm lines you can speak, type, share on a card, or play via AAC. First, name a strength backed by real work. Second, note one narrow condition where slips happen. Third, name the tool or routine you run to keep results strong.",
    transfer: {
      setting: "Hospital dietary-aid onboarding",
      prompt:
        "Starting a hospital dietary-aid job, Carlos stays sharp with printed tray tickets and allergy icons, while loud kitchen talk makes spoken swaps easy to miss. Which line tells his shift lead cleanly?",
      choices: [
        "I am terrible at listening inside kitchens, so please keep me off every tray with diet notes",
        "I stay exact with tray tickets; writing allergy swaps on the ticket or board keeps trays right",
        "I prefer memorizing every diet swap by ear so I never need to glance at printed kitchen tickets",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Prepping for a scholarship panel with her speech-generating device, Maya reviews her profile: strong data modeling, occasional hyperfocus past breaks, and steady accuracy with vibration pacing cues. Which line works best?",
      choices: [
        "Tell the panel she struggles with time awareness and skip mentioning her data work or pacing alerts",
        "Claim she never loses track of time so the committee sees zero flaws in how she manages projects",
        "Share her data results, note focus can run long, and explain how pacing cues keep her sharp",
      ],
      correct: 2,
      rubric: {
        what: "describing personal strengths, recurring friction patterns, and effective supports accurately in adult settings",
        notYet:
          "Uses harsh deficit labels without naming strengths or supports, or denies having any recurring error patterns.",
        partly:
          "Names genuine strengths and one challenge, needing prompting to connect concrete evidence or state the working support routine.",
        yes: "Presents a balanced, evidence-backed profile pairing strengths, realistic friction patterns, and practical supports respectfully.",
      },
    },
  },

  "aivo.executive-function.12.design-for-new-context": {
    materials:
      "context-audit worksheet, known-needs inventory, digital LMS/workplace portal guide, and modular folder/calendar template",
    stimulus:
      "New-Context Organization Blueprint — Translating Known Needs to a New Setting\n" +
      "• Step 1 — Audit the New Environment: How do tasks arrive? (College LMS + email + syllabus PDF vs. Workplace shift app + shared SOP drive + team chat)\n" +
      "• Step 2 — Match Your Known Needs:\n" +
      "  - Known need: 'I lose track of tasks split across 4 separate apps.' → Rule: Pull every due date into ONE master calendar every Sunday.\n" +
      "  - Known need: 'Verbal onboarding instructions fade fast.' → Rule: Create a searchable 'First-30-Days SOP' note with screen-reader headings.\n" +
      "• Step 3 — Keep Tools Lightweight: Adopt only routines you can realistically sustain during busy weeks.",
    teach:
      "High school builds in daily bells and teacher reminders that vanish once you start college, trade school, or a full-time job. Hoping an old binder fits a college portal or dispatch app leads to early overload. Start by putting two lists side by side. First, check how tasks and files enter the new space. Second, list the exact supports that kept you steady before. Linking those two lists lets you set up a clean, lightweight system during Week 1.",
    guided: {
      prompt:
        "Starting community college, Priya sees teachers post due dates across Canvas LMS, PDF syllabi, and emails. She knows split tools cause missed tasks unless dates live in one place. Using the Blueprint, what should she build in Week 1?",
      choices: [
        "Open Canvas only on Fridays and assume email updates copy themselves onto printed syllabi automatically",
        "Set up three separate paper binders for emails, Canvas alerts, and syllabi without combining due dates",
        "Keep one master calendar and run a Sunday sync pulling Canvas, syllabus, and email dates into one view",
      ],
      correct: 2,
      hint: "Look at Step 2 in the Blueprint—how does she solve information arriving across separate channels?",
    },
    practice: {
      prompt:
        "Devon starts an HVAC apprenticeship where orders arrive in a dispatch app, safety rules in team chat, and tool tips aloud. Knowing visual checklists and labeled photos help him thrive, what Week-1 setup fits best?",
      choices: [
        "Pin one job-checklist note on his phone holding daily orders, safety notes, and labeled wiring photos",
        "Hold dispatch orders, chat updates, and spoken tool tips strictly in memory so he looks seasoned",
        "Ask the entire shop to drop its dispatch software and switch over to his high-school paper agenda",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each new post-high-school demand to the personal organizing setup that fits it.",
      pairs: [
        ["College professors rarely announce readings aloud after posting the syllabus", "Extract all semester syllabus dates into one master tracker in Week 1"],
        ["Workplace onboarding covers 15 software steps in one afternoon", "Build a searchable First-30-Days SOP doc with step headings"],
        ["Paystubs, tax W-2s, and lease notices arrive across paper mail and web portals", "Keep one labeled 'Admin & Finance' folder plus a digital scan inbox"],
        ["Multiple campus clubs and job shifts communicate in separate chat channels", "Mute non-urgent threads and schedule two daily message-capture checks"],
      ],
    },
    check: {
      prompt:
        "Why does Step 3 warn against building a complex five-app system during Week 1 in a new setting?",
      choices: [
        "Colleges and employers forbid young adults from keeping digital calendars or tagged folders",
        "Heavy systems break down during busy weeks, whereas one simple hub stays easy to maintain",
        "Single-hub notes cannot hold more than ten assignments or work shifts during a semester",
      ],
      correct: 1,
    },
    reteach:
      "Entering a new campus or workplace is like moving into an empty room: inspect the layout first, then place the tools you truly use. Ask two simple questions in Week 1. Where do deadlines and files arrive here? Which exact support—one calendar, visual checklist, voice note, or binder—worked well for me before? Pair those two answers cleanly and skip fancy extras.",
    transfer: {
      setting: "Technical institute dorm transition",
      prompt:
        "Living away from home at a technical institute, Owen must juggle class portals, groceries, laundry, and aid emails. He knows visual boards and quiet weekly resets keep him steady. Which setup fits best?",
      choices: [
        "Track classes on his laptop while hoping laundry, groceries, and aid emails sort themselves out",
        "Install seven separate productivity apps for meals, chores, aid, notes, grades, sleep, and timers",
        "Pair one visual weekly board for home routines with one master academic and admin calendar",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Starting a medical-records clerk job, Hannah handles portal forms, intranet guides, and brief verbal desk requests. She uses a screen reader and relies on written capture. Which custom setup fits her role?",
      choices: [
        "Use a heading-tagged daily task doc for desk requests, bookmark intranet guides, and run two portal sweeps",
        "Rely purely on the clinic intranet without setting up any personal capture spot for quick verbal requests",
        "Stick unindexed paper notes around her screen rim where her screen reader cannot scan or search them",
      ],
      correct: 0,
      rubric: {
        what: "designing a sustainable organization system for an unfamiliar college or workplace setting based on known personal needs",
        notYet:
          "Assumes old high-school scaffolding will continue automatically or builds an overly complex system disconnected from real workflow demands.",
        partly:
          "Identifies new-setting demands accurately, needing support to connect them directly to personal access needs and lightweight routines.",
        yes: "Audits how tasks arrive in a new setting and builds a lightweight, accessible workflow aligned with proven personal supports.",
      },
    },
  },

  "aivo.executive-function.12.design-start-protocol": {
    materials:
      "portable 4-step start-up protocol card, 14-day trial tracking log, sensory/AT readiness checklist, and revision notes",
    stimulus:
      "Portable Post-Graduation Start-Up Protocol — 2-Week Trial Log\n" +
      "• Target Setting: Morning independent college study block OR opening 10 minutes of a remote/office work shift\n" +
      "• 4-Step Portable Sequence (5 minutes total):\n" +
      "  1. Clear & Stage: Silence non-urgent alerts, open only the current task window + headphones/AT tools.\n" +
      "  2. Consult Single Queue: Read the 1 pre-chosen priority item from the master list (no morning inbox rabbit hole).\n" +
      "  3. Define First Micro-Output: Write or speak a 1-line starter target (e.g., 'Draft 2 section bullets' or 'Process first 3 invoices').\n" +
      "  4. Launch Cue: Start gentle visual pacing indicator and begin Step 1.\n" +
      "• 14-Day Trial Metric: Track days launched smoothly (target >= 10/14) and note which step snagged so you refine it before graduation.",
    teach:
      "After high school, nobody taps your shoulder each morning to tell you which file to open first. Whether you sit in a college library, shop bay, or home office, the first ten minutes shape the whole session. A personal start-up protocol gives you a crisp four-step launch that travels anywhere. Clear noise, pick one queued priority, name a tiny first output, and begin. Trialing that protocol for two weeks right now lets you fix real snags before graduation.",
    guided: {
      prompt:
        "In Week 1 of his 14-day trial, Marcus runs Steps 1–4 except he checks email before Step 2 and gets pulled into club replies for 35 minutes. What tweak repairs this snag for Week 2?",
      choices: [
        "Move email checks to a later block so Step 2 opens straight from his pre-picked priority queue",
        "Quit using a start-up protocol completely because one week of inbox drift proves routines fail him",
        "Stretch the routine from 4 short steps to 14 steps checking every chat app before starting work",
      ],
      correct: 0,
      hint: "Check Step 2 in the stimulus—what rule protects the launch window from inbox detours?",
    },
    practice: {
      prompt:
        "Tessa wants a portable launch routine she can run in senior study hall now and in a college library next fall. Which design actually travels cleanly across settings?",
      choices: [
        "A routine relying on her bedroom lamp, home printer, and her younger brother reminding her at 4:00 PM",
        "A four-step pocket or digital cue: headphones on, open tracker, name one 20-minute output, and begin",
        "Waiting until college orientation finishes before testing any starting habits since campuses differ",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of a portable start-up protocol to the startup snag it clears.",
      pairs: [
        ["Silencing phone alerts and staging headphones or assistive tech first", "Removes sensory and notification pull"],
        ["Reading one pre-selected priority from a master queue instead of browsing email", "Prevents decision fatigue and inbox detours"],
        ["Naming a crisp 1-line starter output before beginning", "Eliminates staring at a vague, oversized goal"],
        ["Logging friction notes across a 14-day trial run", "Reveals which step needs trimming before transition"],
      ],
    },
    check: {
      prompt:
        "Why does this skill ask you to test your start-up protocol for two weeks instead of just writing it down?",
      choices: [
        "Colleges require graduating seniors to upload signed 14-day study charts with final transcripts",
        "Fourteen days proves a start routine will never need maintenance again during adult life",
        "Testing across varied energy days exposes real snags you never notice on paper alone",
      ],
      correct: 2,
    },
    reteach:
      "Treat your start-up protocol like a pilot's brief launch card: short, steady, and identical on any runway. Keep it to three or four concrete actions backed by a pocket card, shortcut, AAC button, or headset cue. Test it across fourteen real days—tired days and busy days alike—and trim any clunky step until launching feels smooth.",
    transfer: {
      setting: "Remote customer-support internship",
      prompt:
        "In a remote summer support internship, Amir stalls for 25 minutes after logging in because 40 open tickets crowd his screen beside a messy desk. How should he run his portable protocol?",
      choices: [
        "Clear his desk, mute personal tabs, filter to the single oldest priority ticket, and draft reply one",
        "Skim all 40 open tickets top to bottom first so he holds every issue in mind before writing anything",
        "Keep personal social feeds pinned beside the work portal so morning login feels relaxed and casual",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After a 14-day trial of her post-graduation start routine, Brianna reviews her log: she launched smoothly 6 of 14 days. On the 8 missed days, hunting for portal logins drained 15 minutes before Step 3. What is her best fix?",
      choices: [
        "Decide she lacks willpower and erase the protocol without changing how her browser stores logins",
        "Add a pinned bookmarks bar for daily logins to Step 1 and run another focused two-week trial",
        "Ignore the 8 missed days and keep the exact routine unchanged hoping college life fixes login friction",
      ],
      correct: 1,
      rubric: {
        what: "designing, trialing for two weeks, and refining a portable start-up protocol for post-graduation settings",
        notYet:
          "Writes a vague or home-bound routine without trialing it, or abandons the protocol at the first friction snag.",
        partly:
          "Builds a multi-step start-up sequence and tracks trial days, needing a cue to adjust the specific step that caused stalls.",
        yes: "Designs a concise, portable start-up protocol, tracks a two-week trial honestly, and refines friction points using real data.",
      },
    },
  },

  "aivo.executive-function.12.explain-memory-profile": {
    materials:
      "strengths-based memory profile card, workplace/campus ADA request scripts, assistive-tech list, and AAC or text handout",
    stimulus:
      "Strengths-Based Working-Memory Profile — Workplace & Campus Advocacy Guide\n" +
      "• Retention Strengths: Strong long-term conceptual understanding, solid recall of visual workflows, accurate when reference checklists are available.\n" +
      "• Working-Memory Constraints: Holding 4+ rapid spoken instructions or numbers mentally while switching tasks creates overload.\n" +
      "• Functional Offsetting Supports (No Diagnosis Disclosure Required at Work Unless Seeking Formal ADA Documentation):\n" +
      "  - Brief written follow-up (email, ticket, or checklist) after verbal multi-step assignments\n" +
      "  - Captions, recorded lecture audio, or note-taking/dictation apps in college courses\n" +
      "  - Permission to verify critical figures in writing before executing",
    teach:
      "Every adult brain holds information in its own way. Knowing your working-memory profile is a practical skill, not a flaw. Skip deficit labels like 'broken' or 'bad memory' and describe how you work in functional terms. Name where your retention shines, note which narrow conditions cause overload, and name the tools that keep your work accurate. At work, simple habits like written recaps rarely require medical disclosure, while college Disability Services can authorize formal ADA supports.",
    guided: {
      prompt:
        "During parks-office onboarding, a supervisor lists five opening steps aloud while walking down a hall. Using the Profile Guide, how should Jordan ask for support?",
      choices: [
        "Say 'Sorry, my brain is awful at remembering' and ask the supervisor to handle opening shifts instead",
        "Say calmly: 'I follow visual steps accurately—may I log these five items or get a brief written recap?'",
        "Stay silent, guess at Steps 3 through 5 later on, and hope nobody notices if a side gate stays locked",
      ],
      correct: 1,
      hint: "Pair your strength (accurate with checklists) with a concrete functional request, skipping deficit labels.",
    },
    practice: {
      prompt:
        "At a college Disability Services intake, Nadia wants to explain why recorded lectures with captions help her thrive in STEM classes. Which explanation stays functional and strengths-based?",
      choices: [
        "I grasp biology concepts deeply once visual; audio and captions remove live note overload so I stay sharp",
        "I have a terrible memory for classwork, so I need your office to excuse me from all exams and lab sheets",
        "I prefer not to explain how I learn and expect your staff to guess which classroom tools fit my needs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each line as strengths-based support language or a harsh deficit label.",
      pairs: [
        ["'I retain concepts well from written guides, so I log multi-step verbal specs in a checklist'", "Strengths-based support language"],
        ["'I am just super forgetful and can't keep anything straight in my head'", "Harsh deficit label"],
        ["'Using screen-reader text and a formula key keeps my stats accuracy high during exams'", "Strengths-based support language"],
        ["'My working memory is defective, so complex projects are probably beyond me'", "Harsh deficit label"],
      ],
    },
    check: {
      prompt:
        "Why does knowing everyday job supports apart from formal ADA rules help young adults?",
      choices: [
        "Informal written task lists are banned in professional workplaces unless a doctor signs a letter",
        "College Disability Services offices never authorize note-taking apps, captions, or audio recordings",
        "Knowing when formal forms are needed lets you ask smoothly while keeping health details private",
      ],
      correct: 2,
    },
    reteach:
      "Explaining your memory profile is like showing a teammate the cleanest pass so you can score. Harsh deficit labels help nobody. Share two clear facts instead—by voice, typing, printed card, or AAC. Name where your retention excels, then name the exact support (written ticket, captions, audio notes, or reference sheet) that removes short-term clutter.",
    transfer: {
      setting: "Electrical-supply warehouse internship",
      prompt:
        "In a warehouse internship, Sam spots stock errors sharply on handheld scanners, yet four bin codes shouted across an aisle transpose in memory. What is Sam's clearest advocacy line?",
      choices: [
        "Memorize only the first bin code shouted and skip checking the other three without telling the lead",
        "Say: 'I am exact on scanners—sending multi-bin pulls to the handheld or pad keeps counts exact'",
        "Apologize repeatedly for having a weak memory and ask to move off inventory work permanently",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Kayla meets a college lab teacher with an ADA letter backing written multi-step lab lists. Which short statement shares her memory profile well?",
      choices: [
        "Hand over the ADA letter silently and leave right away without confirming how lab steps get shared",
        "Tell the instructor she struggles with science overall because her memory feels too weak for college",
        "Note she works sharply from written lists and confirm spoken changes will also post on the LMS",
      ],
      correct: 2,
      rubric: {
        what: "explaining working-memory strengths, limits, and offsetting supports clearly without deficit labels",
        notYet:
          "Uses harsh deficit labels without identifying supports, or avoids communicating memory needs until preventable mistakes occur.",
        partly:
          "Names a useful support like written instructions, needing a cue to frame personal strengths positively or match the formality of the setting.",
        yes: "Explains working-memory strengths, overload conditions, and practical offsetting supports calmly and respectfully for work or college.",
      },
    },
  },

  "aivo.executive-function.12.monthly-system-review": {
    materials:
      "monthly reset checklist, recurring 1st-of-month calendar reminder, digital archive folder, and workflow repair log",
    stimulus:
      "Autonomous Monthly System Reset (45 Minutes · First Sunday of Every Month)\n" +
      "• 1. Clear Capture Inboxes: Process loose papers, Downloads folder, voice memos, and unread flags into real folders or trash.\n" +
      "• 2. Audit Active Projects & Deadlines: Archive completed items; verify upcoming 30-day bills, exams, shift swaps, and paperwork.\n" +
      "• 3. Spot System Drift: Ask 'Which folder, app, or reminder stopped working this month?' (e.g., cluttered desktop, ignored alarms).\n" +
      "• 4. Install One Repair: Simplify or tweak the broken piece rather than starting over with a brand-new app every month.",
    teach:
      "Every tidy calendar or folder tree gets messy after thirty days of real life. Downloads stack up, finished tasks clog active lists, and old alerts get swiped away unread. Waiting for total chaos turns upkeep into a dreaded weekend slog. Run your own monthly system reset instead, like a routine oil change. On one fixed date each month, empty loose inboxes, archive finished files, check what drifted, and install one small repair.",
    guided: {
      prompt:
        "On the first Sunday of November, Leo opens his Monthly Reset checklist. He spots 47 loose PDFs in Downloads, three finished essays on his active list, and a 7:00 AM alert he keeps dismissing unread. Which move fits Steps 3 and 4?",
      choices: [
        "Delete his calendar app completely and spend four hours hunting for a brand-new productivity platform",
        "Leave all 47 loose downloads and old essays where they sit so he never risks misplacing an old file",
        "File Downloads and finished drafts, then shift that ignored 7:00 AM alert to an evening time he reads",
      ],
      correct: 2,
      hint: "Check Steps 1–4 in the stimulus: clear clutter, spot why the alarm drifted, and repair it cleanly instead of switching apps.",
    },
    practice: {
      prompt:
        "Unprompted during her March reset, Maya sees paper clinic bills and pay stubs piling up inside her backpack because her filing tray sits across the room from her door. What targeted fix prevents April clutter?",
      choices: [
        "Wait until next spring's tax week to open the entire year's stack of clinic and pay envelopes at once",
        "Put one labeled 'Mail & Pay' tray right beside her door drop-zone with a weekly two-minute scan step",
        "Recycle every paper pay stub automatically without checking whether digital copies stay on the portal",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sign of monthly system drift to the reset action that repairs it.",
      pairs: [
        ["Downloads folder holds 60 unfiled syllabi, resumes, and receipts", "Sort into labeled folders and archive completed items"],
        ["Completed February assignments still sit at the top of the active task list", "Clear finished work so active priorities stay scannable"],
        ["Daily reminder notification gets dismissed automatically without reading", "Change cue timing or format so it lands at an actionable moment"],
        ["Two separate calendars hold conflicting work shifts and doctor visits", "Consolidate into one primary calendar and retire the duplicate"],
      ],
    },
    check: {
      prompt:
        "Why does the Monthly Reset advise fixing one drifting habit instead of downloading a brand-new app each time clutter grows?",
      choices: [
        "Switching apps leaves the missing upkeep habit untouched, so the new app soon clutters up too",
        "Modern calendar apps cannot track college assignment due dates beside part-time shift hours",
        "High-school graduates are required to keep using the exact paper planner format from twelfth grade",
      ],
      correct: 0,
    },
    reteach:
      "Every organizing system collects dust over a month—that is normal life, not a personal flaw. Book 45 quiet minutes on your own calendar on the first Sunday of each month, using read-aloud lists, screen-reader headings, or labeled trays. Clear catch-all piles, archive finished work, look 30 days ahead, and tune the one routine that started slipping.",
    transfer: {
      setting: "First apartment independent living",
      prompt:
        "Three months into apartment life while attending trade school, Carlos almost misses a utility auto-pay notice buried under promo emails and loose mail flyers. How should he run his own monthly reset?",
      choices: [
        "Ask his roommate to scan Carlos's personal email every Friday so Carlos can skip running resets",
        "Ignore email alerts completely and pay apartment bills only after a late notice arrives in the mail",
        "Run a 1st-of-month reset: filter bills to one folder, sort mail, verify due dates, and tune alerts",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On her own in April, Zoe runs her system reset: her class folders look clean, yet her work-shift app stopped syncing to her personal calendar two weeks ago, nearly colliding with a dentist visit. What completes a thorough reset?",
      choices: [
        "Repair the calendar sync now, confirm May's work and clinic dates match, and add 'sync check' to her reset list",
        "Close the checklist early since class folders look tidy and hope May's dentist visit stays conflict-free",
        "Quit using digital calendars completely and rely on checking hallway boards and work text threads each morning",
      ],
      correct: 0,
      rubric: {
        what: "running an unprompted monthly review to clear clutter, spot drift, and repair organization routines",
        notYet:
          "Waits for external reminders or missed deadlines before addressing accumulated clutter and broken organizational routines.",
        partly:
          "Tidies files on a recurring schedule, needing a cue to diagnose which workflow piece drifted and install a targeted repair.",
        yes: "Initiates a regular monthly reset independently, clears inboxes, audits upcoming obligations, and repairs drifting routines cleanly.",
      },
    },
  },

  "aivo.executive-function.12.own-the-calendar": {
    materials:
      "end-to-end digital or visual term calendar, transit-buffer estimator, prep-block templates, and dual-alert notification settings",
    stimulus:
      "End-to-End Calendar Entry Standard (Commitments + Travel + Prep)\n" +
      "• Bare Entry (Incomplete): '3:00 PM — Dental Appointment'\n" +
      "• Complete System Entry:\n" +
      "  - 2:15–2:50 PM: Bus Route 14 + 10-min check-in buffer (Transit)\n" +
      "  - 3:00–4:00 PM: Dental Cleaning @ Oak St Clinic — Bring insurance card + ID (Event)\n" +
      "  - 4:00–4:35 PM: Return transit + decompression (Transit)\n" +
      "  - Prior Evening (7:30 PM Alert): Pack insurance card & confirm bus schedule (Prep)\n" +
      "• Weekly Audit Rule: Every Sunday, verify all 7 upcoming days include travel, prep blocks, and zero overlapping hard commitments.",
    teach:
      "Putting only an event start time on a calendar—like '3:00 PM Clinic'—hides the two slices that cause late arrivals: transit and prep. Owning your calendar end to end means treating it as one full operating system. Every major commitment gets explicit travel buffers before and after, key addresses or items inside the event note, and backward-scheduled prep blocks. Running your own Sunday seven-day audit catches overlaps before they collide.",
    guided: {
      prompt:
        "Using the Entry Standard, Malik has a college class ending at 2:30 PM and a pharmacy shift starting at 3:00 PM across town (35-minute bus ride plus 10 minutes to clock in). What does a complete calendar audit reveal?",
      choices: [
        "Transit plus setup creates a 15-minute overlap, so he must adjust shift or class times before agreeing",
        "The schedule fits cleanly because 2:30 PM and 3:00 PM fall inside two separate clock hours on paper",
        "He can keep both blocks as listed and hope the afternoon city bus runs twenty minutes ahead of schedule",
      ],
      correct: 0,
      hint: "Add 35 minutes transit + 10 minutes setup to 2:30 PM (3:15 PM arrival) and compare against the 3:00 PM shift start.",
    },
    practice: {
      prompt:
        "Elena runs her full senior calendar alone. Thursday holds a 4:00 PM thesis defense with a 25-minute commute from her internship ending at 3:15 PM, plus she must print handouts the night before. Which entry setup is complete?",
      choices: [
        "Enter only '4:00 PM Thesis Defense' on Thursday and trust herself to recall transit and printed pages",
        "Book the 4:00 PM talk and put handout printing at 3:55 PM inside the hallway right before stepping in",
        "Block 3:15–3:45 PM transit, attach room and backup link to 4:00 PM, and set a Wednesday print prep block",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each missing calendar piece to the real-world snag it stops.",
      pairs: [
        ["Explicit transit and arrival buffer before an off-site interview", "Prevents booking back-to-back events across town"],
        ["Backward-scheduled prep block 24–48 hours prior", "Prevents realizing at midnight that a required form is unprinted"],
        ["Location address, transit route, and required items in the event note", "Eliminates last-minute searching across old emails"],
        ["Self-run Sunday seven-day calendar sweep", "Catches conflicts early enough to reschedule politely"],
      ],
    },
    check: {
      prompt:
        "Why does an end-to-end calendar include return travel and a brief reset buffer after an intense clinic visit or interview?",
      choices: [
        "Medical clinics charge extra fees whenever patients book afternoon classes on the same day",
        "Getting home and resetting take real time; omitting them wrecks the very next evening block",
        "Digital calendars reject back-to-back events unless thirty blank minutes separate every item",
      ],
      correct: 1,
    },
    reteach:
      "Picture every calendar event with a front bumper and a back bumper. The front bumper holds prep and travel there; the back bumper holds the ride home and a brief reset. When you log only the middle block—in a phone app, screen-reader list, or visual board—days look falsely open until bumpers crash. Log prep, travel, and the event together, then scan seven days ahead every Sunday.",
    transfer: {
      setting: "Trade-school downtown orientation",
      prompt:
        "Going to a 9:00 AM Tuesday tool orientation downtown, Tariq uses paratransit with a 30-minute pickup window and needs his state ID and safety boots. How does he own this event end to end?",
      choices: [
        "Set a Monday 7:00 PM pack/confirm prep block, block 8:00–9:00 AM transit, and add door notes to 9:00 AM",
        "Put only '9:00 AM Orientation' on Tuesday and check the paratransit pickup window right after breakfast",
        "Wait for a relative to phone him Monday evening to remind him when the van arrives and what to pack",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During her Sunday sweep, Priya sees Wednesday lists a 3:30 PM aid call, a 4:00 PM dentist visit (20-minute drive away), and a 6:00 PM shift—with zero travel blocks entered. What is her strongest move?",
      choices: [
        "Leave all three entries untouched and plan to take the financial-aid call while parking at the dentist",
        "Add travel buffers now, catch the 3:30/4:00 clash early, and email the aid advisor Monday to move the call",
        "Cancel her paid work shift at 5:45 PM Wednesday if the afternoon appointments happen to run behind time",
      ],
      correct: 1,
      rubric: {
        what: "managing a complete term calendar independently with commitments, travel buffers, and backward-scheduled prep",
        notYet:
          "Records only bare event start times or relies on others to catch travel overlaps and missing preparation windows.",
        partly:
          "Enters major events and due dates consistently, needing prompting to include transit buffers, prep blocks, or weekly conflict audits.",
        yes: "Maintains an end-to-end calendar linking events, prep blocks, travel/recovery buffers, and self-initiated weekly conflict checks.",
      },
    },
  },

  "aivo.executive-function.12.persist-or-pivot": {
    materials:
      "pre-commitment decision criteria sheet, progress-evidence log, objective threshold card, and advisor discussion notes",
    stimulus:
      "Pre-Committed Persist-or-Pivot Decision Criteria (Set Before Month 1)\n" +
      "• Long-Term Goal: Qualify for Fall Competitive Automotive Diagnostics Track (Requires >= 80% on Placement Math & Completing 30 Shop Shadow Hours by April 15)\n" +
      "• Check-In Date: March 1 (6 weeks before cutoff)\n" +
      "• Persist Criteria: Practice math score >= 72% with upward trend AND >= 18 shadow hours logged → Continue current plan with targeted tutoring.\n" +
      "• Pivot Criteria: Practice math stays < 65% after 2 tutoring cycles OR shop placement cannot supply remaining hours → Pivot cleanly to Fall General Mechanics Cert + Spring Diagnostics bridge.\n" +
      "• Decision Principle: Pre-set objective criteria protect you from both impulsive quitting on a bad day and stubborn sunk-cost grinding.",
    teach:
      "Big senior goals—like competitive programs, trade tracks, or scholarship plans—always hit rough stretches. Deciding in the middle of a bad day tempts you to quit too soon. Refusing to ever check real data traps you in sunk-cost grinding on a blocked path. Choose clear persist-or-pivot criteria BEFORE you start, while your head is cool. On your set review date, compare actual numbers against your rules: persist when evidence supports it, or pivot cleanly when thresholds signal a better route.",
    guided: {
      prompt:
        "Check the March 1 Criteria above. On March 1, Devon's practice math rose from 61% to 75% and he logged 20 shadow hours, yet one tricky fractions quiz yesterday left him discouraged. What do his pre-set rules indicate?",
      choices: [
        "Quit the Diagnostics track today because yesterday's rough fractions quiz left him feeling discouraged",
        "Persist with targeted fractions tutoring since 75% upward math and 20 hours both meet his persist bar",
        "Drop the March 1 review completely and stop checking practice scores until the final April 15 cutoff",
      ],
      correct: 1,
      hint: "Compare Devon's actual March 1 numbers (75% upward trend, 20 hours) against the Persist Criteria (>= 72% upward, >= 18 hours).",
    },
    practice: {
      prompt:
        "Amina sets an advance March 20 rule for her out-of-state college goal: net yearly cost after grants must reach $12,000 or less, or she pivots to her debt-free in-state honors program. After aid appeals on March 20, out-of-state net cost stays $26,500. What shows strong execution?",
      choices: [
        "Bump her personal yearly cap up to $28,000 on the spot so she never has to adjust her original dream",
        "Refuse to pick either option and let both May 1 deposit deadlines lapse hoping for surprise grants",
        "Honor her pre-set financial threshold and pivot cleanly to her affordable in-state honors program",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each decision habit as pre-set objective judgment, impulsive quitting, or sunk-cost grinding.",
      pairs: [
        ["Continuing a plan because March data meet the upward thresholds set in January", "Pre-set objective judgment"],
        ["Abandoning a semester-long certification after one tiring afternoon before checking metrics", "Impulsive quitting"],
        ["Pouring three extra months into a closed waitlist solely because you already invested fall prep", "Sunk-cost grinding"],
        ["Switching to a bridge program once two pre-defined financial or score thresholds are missed", "Pre-set objective judgment"],
      ],
    },
    check: {
      prompt:
        "Why is writing down persist-or-pivot rules BEFORE starting stronger than deciding purely by gut feel halfway through?",
      choices: [
        "Pre-set rules anchor choices in evidence when stress, fatigue, or sunk-cost pride cloud judgment",
        "Written rules legally require colleges and shops to save your backup seat past posted deadlines",
        "Picking rules in advance guarantees your first path will succeed without needing any revisions",
      ],
      correct: 0,
    },
    reteach:
      "Climbers pick a turnaround time at base camp—never up on the ridge when clouds roll in and pride says 'push anyway.' Advance persist-or-pivot rules work the exact same way. Write two clear checkpoints—like score trend, hours logged, or real cost—and one calendar date. When that date arrives, read the evidence calmly and either keep climbing or take the smart side trail.",
    transfer: {
      setting: "Senior capstone software build",
      prompt:
        "Building an accessibility browser extension for his capstone, Javier sets a Week-4 gate: if core keyboard scripts pass on two sites, persist; if browser security blocks injection after two mentor consults, pivot to a standalone web app. At Week 4, injection stays blocked after both consults. What should Javier do?",
      choices: [
        "Spend Weeks 5 to 8 repeating the same blocked injection code because he already wrote 200 lines",
        "Cancel his capstone talk completely because his very first software layout ran into security limits",
        "Trigger his pre-set pivot to the standalone web app and document those security findings in his report",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Hunting for a summer design role, Maya sets a May 1 rule: apply to 12 tailored studios; if she earns at least 2 callbacks, persist with studio interviews; if 0 arrive, pivot to a paid print-shop apprenticeship. On May 1, she has 3 studio callbacks booked. What follows her criteria?",
      choices: [
        "Walk away from studio interviews anyway because waiting through April replies felt stressful",
        "Persist with her 3 studio interviews—beating her pre-set bar—while keeping print-shop ties polite",
        "Ignore her rule and blast out 30 untailored applications instead of preparing for her 3 interviews",
      ],
      correct: 1,
      rubric: {
        what: "using advance objective criteria to decide calmly whether to persist or pivot on a long-term goal",
        notYet:
          "Quits abruptly during temporary setbacks or clings to unworkable routes out of sunk-cost pressure without checking evidence.",
        partly:
          "Sets a check-in date to evaluate progress, needing prompting to define concrete persist and pivot thresholds in advance.",
        yes: "Establishes clear, observable persist-or-pivot thresholds in advance and acts on real checkpoint evidence without shame.",
      },
    },
  },

  "aivo.executive-function.12.plan-around-time-traps": {
    materials:
      "personal time-trap playbook, time-estimate calibration log, gentle off-ramp alerts, and visual transition cues",
    stimulus:
      "Personal Time-Trap Playbook — Anticipating Unreliable Time Sense\n" +
      "• Trap 1 — Optimism Bias (Underestimating): Consistently predicting 45 min for tasks that actually take 75 min.\n" +
      "  - Countermeasure: Multiply raw estimates by 1.5x and check past logged durations before promising a deadline.\n" +
      "• Trap 2 — Hyperfocus Tunnel: Absorbed so deeply in coding, editing, or art that dinner, sleep, or next shifts vanish.\n" +
      "  - Countermeasure: Set a two-stage gentle off-ramp (10-min wrap-up chime + screen-dim/stand-up cue at hard stop).\n" +
      "• Trap 3 — Open-Evening Drift: Arriving home with '3 free hours' and losing 90 min scrolling before starting.\n" +
      "  - Countermeasure: Pre-commit the first 15-min bridge block right after decompression, with phone parked outside arm's reach.",
    teach:
      "Time blindness and skewed time sense are normal executive traits, especially for neurodivergent learners. Lectures about willpower never fix an internal clock. The adult skill is naming your specific recurring traps and pairing each with an external safeguard before it hits. Maybe you underestimate writing time by half, fall into late-night hyperfocus, or drift during wide-open evenings. A 1.5x buffer rule, two-stage off-ramp chime, or parked-phone bridge keeps your schedule solid.",
    guided: {
      prompt:
        "Omar checks four past essay logs: he guessed 60 minutes each time, yet actual drafts took 90 minutes (1.5x). Now he must schedule a new 500-word draft that feels like a 60-minute job. Using Trap 1, what should he book?",
      choices: [
        "Block 60 minutes again and vow to type harder so reality matches his optimistic first hunch",
        "Drop the essay completely because his gut guesses never land on the exact final minute",
        "Apply his 1.5x calibration rule and reserve 90 minutes plus a brief break on his calendar",
      ],
      correct: 2,
      hint: "Look at Trap 1's countermeasure: multiply the raw 60-minute estimate by 1.5 using his actual logged history.",
    },
    practice: {
      prompt:
        "Editing photos for her portfolio at night, Layla often hits deep hyperfocus and looks up at 1:30 AM exhausted before her 7:30 AM shift. Which countermeasure handles hyperfocus respectfully?",
      choices: [
        "Set a two-stage off-ramp: a 9:50 PM wrap-up chime plus a 10:00 PM room-lamp dim or screen sleep cue",
        "Ban evening photo editing completely because getting absorbed in creative work is a harmful flaw",
        "Rely strictly on noticing sleepiness naturally without setting any visual, sound, or vibration cues",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each recurring time trap to the external countermeasure that neutralizes it.",
      pairs: [
        ["Underestimating essay revisions by 40% every month", "Calibrate calendar blocks using a 1.5x historical multiplier"],
        ["Losing track of bedtime while deeply absorbed in coding or music mixing", "Two-stage gentle off-ramp alert + wrap-up bookmark"],
        ["Drifting 90 minutes on short videos right after walking home from school", "Planned 20-min decompression timer + parked phone + ready starter task"],
        ["Forgetting that walking, parking, and security check-in take 20 minutes", "Hard-code departure time rather than arrival time as the main alert"],
      ],
    },
    check: {
      prompt:
        "Why does a two-stage off-ramp (10-minute warning plus hard stop) handle hyperfocus better than one abrupt alarm?",
      choices: [
        "Single abrupt alarms rarely trigger sound or vibration reliably on modern phones or tablets",
        "A 10-minute runway lets you finish one thought and jot a restart note instead of reflex-snoozing",
        "Two-stage alerts remove the need to ever pause creative projects before finishing every detail",
      ],
      correct: 1,
    },
    reteach:
      "Treat an unreliable inner clock the same way a driver treats glasses: do not squint harder—wear the lens that fits. Scan your last two weeks and name your top two traps without guilt: underestimating time, hyperfocus tunnels, or open-evening drift. Pair each trap with one clear outside cue—historical multipliers, gentle two-stage chimes, or departure alarms.",
    transfer: {
      setting: "Evening community-college study schedule",
      prompt:
        "Home at 5:30 PM from a retail shift, Hannah thinks she has all night to review anatomy, then drifts on the couch until 9:00 PM too tired to start. Which safeguard fixes open-evening drift?",
      choices: [
        "Take a planned 5:30–6:00 PM snack reset, park her phone across the room, and launch 25 minutes at 6:00 PM",
        "Force herself into anatomy flashcards at 5:31 PM without eating dinner or resting after a 5-hour shift",
        "Wait until 9:30 PM each night and try memorizing terms while fighting heavy post-shift fatigue",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Prepping for college life, Noah spots two personal traps: he guesses 40 minutes for labs that take 60 minutes, and he loses track of leave time while gaming before shifts. Which paired plan prepares him best?",
      choices: [
        "Promise to grow a sharper inner clock before August without adding any buffers or phone cues",
        "Quit gaming permanently and accept that college lab write-ups will always run past midnight",
        "Use a 1.5x lab rule (60 min for perceived 40-min tasks) plus a two-stage leave alert",
      ],
      correct: 2,
      rubric: {
        what: "naming personal time traps neutrally and preparing concrete external countermeasures for each",
        notYet:
          "Repeats the same timing errors while relying on willpower alone or treats time-perception differences as fixed flaws.",
        partly:
          "Identifies a recurring time trap like underestimating or hyperfocus, needing a cue to match it with a specific external countermeasure.",
        yes: "Names personal time traps accurately without self-blame and installs targeted external countermeasures that protect commitments.",
      },
    },
  },

  "aivo.executive-function.12.produce-plan-b": {
    materials:
      "72-hour Plan B rapid builder, core-goal filter card, options inventory sheet, and advisor/mentor contact list",
    stimulus:
      "72-Hour Plan B Protocol — Rebuilding After a Major Setback\n" +
      "• Setback Event: April 2 — Denied admission to first-choice Direct-Entry Nursing Program (backup option needed before May 1)\n" +
      "• Day 1 (Pause & Extract Core Goal): Separate the core goal ('Become a licensed RN with manageable debt') from the single lost vehicle ('State U Direct-Entry').\n" +
      "• Day 2 (Scan Feasible Routes): List 3 realistic, currently open options with real deadlines & costs:\n" +
      "  - Option A: Accredited Community College ADN Program (Applications open until May 15; tuition $4,200/yr; transfer bridge to BSN).\n" +
      "  - Option B: Certified Nursing Assistant (CNA) paid hospital role + Fall prerequisites for Spring transfer.\n" +
      "  - Option C: In-State Regional University Health-Science admission (already accepted; reapply to upper-division nursing Sophomore year).\n" +
      "• Day 3 (Select & Execute First Action): Verify prerequisites, submit required form, and book advisor check-in.",
    teach:
      "Senior spring brings real plot twists—a college denial, waitlist, lost apprenticeship slot, or aid shortfall. Feeling stung for a day is totally human. The executive skill is keeping a setback from freezing you for weeks while other open doors close. Build a credible Plan B within days using three clear steps. Separate your core goal from the one lost option, scan two or three open routes with real costs and dates, and take one verified first action within 72 hours.",
    guided: {
      prompt:
        "Review the 72-Hour Plan B Protocol. After the April 2 denial, the core goal is becoming a licensed RN with low debt. Which move applies Days 1 through 3 cleanly?",
      choices: [
        "Weigh costs, dates, and prereqs across Options A, B, and C, pick the best fit, and act on Day 3",
        "Drop healthcare completely on April 2 because losing the direct-entry seat ends the whole career",
        "Ignore all open backups until June in case the first-choice university suddenly reverses its decision",
      ],
      correct: 0,
      hint: "Follow Days 1–3: keep the core RN goal intact, weigh real open options, and take a verified action within days.",
    },
    practice: {
      prompt:
        "Two weeks before graduation, Darius learns the electrical shop backing his summer apprenticeship lost a contract and cut all trainee slots. Which move produces a real Plan B within days?",
      choices: [
        "Wait two months hoping the canceled contract returns without emailing any other shops or schools",
        "Keep his trade goal, email his CTE teacher and local pre-apprenticeship leads in 48 hours, and apply",
        "Apply blindly to random retail postings without checking whether they pay living costs or build hours",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each major senior-year disruption to the Plan B move that keeps the core goal alive.",
      pairs: [
        ["Financial-aid gap makes first-choice private college unaffordable", "Compare open community-college transfer pathway and accepted in-state award"],
        ["Promised summer job closes due to store remodeling", "Activate 3 local backup leads and city youth-employment listings in 72 hours"],
        ["Required dual-enrollment calculus section cancels for low enrollment", "Request asynchronous online section or accredited summer bridge enrollment"],
        ["Capstone community partner withdraws ten days before data collection", "Pivot to public municipal dataset answering the same core research question"],
      ],
    },
    check: {
      prompt:
        "Why does Day 1 stress separating your 'core goal' from the 'single lost vehicle'?",
      choices: [
        "Switching career fields every few weeks builds stronger resumes for hiring panels",
        "Colleges waive application fees automatically whenever a student picks a new major",
        "Seeing multiple real roads to the same goal prevents despair and clarifies open fits",
      ],
      correct: 2,
    },
    reteach:
      "When a bridge closes on your drive, you breathe, check open side roads leading to the same town, and turn before traffic traps you. A strong Plan B is never random settling—it is a real, open route with verified dates and costs that still serves your true goal. Take a short pause for disappointment, then spend two or three days listing open choices and sending the first form or message.",
    transfer: {
      setting: "Regional culinary scholarship loss",
      prompt:
        "Sophia counted on a regional scholarship for a private culinary school, then learns April 10 she was not selected, leaving a $14,000 gap. She still wants kitchen training without heavy debt. What is her best 72-hour move?",
      choices: [
        "Sign $14,000 in high-interest private loans right away without checking lower-cost culinary options",
        "Check the county culinary cert (open to May 30) and paid hotel prep tracks, emailing by April 13",
        "Cancel all fall plans for the year without asking her culinary instructor about open local programs",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On April 18, Ethan is waitlisted at his top college with no news until mid-June, while his accepted state school needs an enrollment deposit by May 1. Which move secures a credible Plan B?",
      choices: [
        "Pay the May 1 state deposit, stay politely on the waitlist, and pick courses that transfer cleanly",
        "Skip the May 1 deposit completely and risk his whole fall term betting that the June waitlist clears",
        "Drop off the waitlist in anger and put off signing up for orientation at his accepted college until August",
      ],
      correct: 0,
      rubric: {
        what: "building and initiating a credible, feasible Plan B within days after a major setback",
        notYet:
          "Stays paralyzed waiting for a closed option to reopen or abandons the core goal entirely after one setback.",
        partly:
          "Brainstorms alternate options after a setback, needing prompting to verify real deadlines, costs, or take a concrete first step within days.",
        yes: "Separates core goal from the lost vehicle, evaluates open feasible routes rapidly, and initiates a verified Plan B within days.",
      },
    },
  },

  "aivo.executive-function.12.revise-after-review": {
    materials:
      "milestone change-log sheet, versioned timeline chart, downstream-impact checklist, and accessible project tracker",
    stimulus:
      "Capstone Milestone Review & Plan Change Log (Plan v1 → Plan v2)\n" +
      "• Milestone 2 Review Date: March 10 | Planned: Complete 20 community survey interviews | Actual: 11 completed (partner youth center closed 4 days for heating repair).\n" +
      "• Traceable Plan Changes (v2):\n" +
      "  1. What Changed: Added online accessible survey option + shifted data-analysis start from March 12 to March 16 (+4 days).\n" +
      "  2. Why It Changed: Facility closure blocked in-person access; waiting for reopening alone would jeopardize the March 28 final presentation.\n" +
      "  3. Downstream Adjustment: Compressed slide-design buffer from 5 days to 3 days and pre-built chart templates on March 11 while waiting for responses.",
    teach:
      "Long plans rarely run untouched from Week 1 to Week 8. Supplies arrive late, partners reschedule, or one step takes extra days. Leaving an old calendar unchanged after slipping turns your plan into fiction you stop checking. After a milestone review, publish a clear Plan v2. Record what changed, state the factual reason why, and update downstream dates so the final cutoff still holds.",
    guided: {
      prompt:
        "Check the Milestone Change Log above. Why did the student pre-build chart templates on March 11 while moving data analysis back to March 16?",
      choices: [
        "To fill empty calendar blocks with extra design chores unrelated to the final capstone presentation",
        "To absorb the 4-day survey slip early so the March 28 talk stays on track without a rush",
        "To hide the youth-center closure so her advisor would assume Milestone 2 finished right on schedule",
      ],
      correct: 1,
      hint: "Look at Downstream Adjustment: how does pulling flexible setup work forward protect the March 28 final cutoff?",
    },
    practice: {
      prompt:
        "In Week 3 of a six-week welding project, Carmen learns her steel order will arrive five days late. Which Plan v2 change-log entry is clear, traceable, and actionable?",
      choices: [
        "Jot 'Steel late—push harder next week' without shifting any welding or safety-check dates on the board",
        "Erase her entire Week-1 timeline so nobody sees how the shop schedule shifted across the month",
        "Log 'Steel Apr 6 (supplier delay); jig prep Apr 2–5, welding Apr 7–11, Apr 15 check intact'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of a post-review plan revision to the job it performs.",
      pairs: [
        ["Stating exact date or scope shifts ('Analysis moved Mar 12 → Mar 16')", "Makes the updated timeline unambiguous"],
        ["Recording objective cause ('Partner center closed for heating repair')", "Separates factual cause from self-blame and aids future estimates"],
        ["Checking downstream impacts on editing, printing, or review dates", "Prevents hidden collisions right before the final deadline"],
        ["Labeling the updated document Plan v2 with revision date", "Prevents team members or yourself from following stale dates"],
      ],
    },
    check: {
      prompt:
        "Why is writing down 'what changed and why' useful even on a solo project where nobody grades your log?",
      choices: [
        "It keeps your dates trustworthy and builds real data showing which buffers work on future plans",
        "It extends fixed scholarship or graduation dates automatically by the number of logged delay days",
        "It guarantees future college or job projects will run cleanly without ever needing date shifts",
      ],
      correct: 0,
    },
    reteach:
      "When road work closes an exit, you do not stare at the old arrival time—you reroute the map and check the new ETA. A milestone review works the same way. Record three brief lines by text, voice, or table: what shifted, why it shifted, and how later dates adjust so you still arrive steady.",
    transfer: {
      setting: "Accessible career-fair committee",
      prompt:
        "Running a senior accessible career fair, Omar's Week-4 review shows two employers canceled twelve days before the event, leaving two empty panel slots. Which Plan v2 update handles the change cleanly?",
      choices: [
        "Keep the Week-1 flyers and room signs unchanged and announce the two missing panels live at the mic",
        "Log both drops, move printing back two days while booking two local trade mentors, and share Plan v2",
        "Cancel the entire career fair today without asking local alumni or trade teachers to fill the slots",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At Milestone 3 of her 8-week college and FAFSA plan, Priya learns FAFSA verification needs a mailed tax transcript taking 10 business days, pushing aid comparison back two weeks. What shows traceable revision?",
      choices: [
        "Leave 'Compare aid packages Feb 10' sitting overdue on her calendar until the transcript envelope arrives",
        "Delete the aid-comparison milestone from her tracker so every remaining task row turns green right away",
        "Log Plan v2, move aid review to Feb 24, verify April deposits, and pull housing tasks early",
      ],
      correct: 2,
      rubric: {
        what: "turning a milestone review into a traceable plan revision recording what changed, why, and downstream impacts",
        notYet:
          "Leaves an outdated plan untouched after a delay or makes ad-hoc date swaps without updating downstream steps.",
        partly:
          "Adjusts a delayed milestone date after review, needing a cue to record the objective reason or rebalance downstream work.",
        yes: "Produces a clear, versioned plan revision documenting what changed, why it shifted, and how downstream tasks realign.",
      },
    },
  },

  "aivo.executive-function.12.run-capstone-plan": {
    materials:
      "6-week self-built capstone tracker, milestone check-in rubric, dependency map, and accessible progress dashboard",
    stimulus:
      "Self-Built 6-Week Senior Capstone Plan — Community Transit Accessibility Audit\n" +
      "• Wk 1 (Research & Scope): Select 6 bus stops, finalize ADA checklist, confirm mentor sign-off → Check-In 1: Fri Wk 1\n" +
      "• Wk 2–3 (Field Data): Photograph signage, curb ramps, and real-time audio displays; log into spreadsheet → Check-In 2: Fri Wk 3\n" +
      "• Wk 4 (Analysis & Draft): Tally compliance gaps, draft 4-page policy brief & visual maps → Check-In 3: Fri Wk 4\n" +
      "• Wk 5 (Feedback & Revision): Share draft with advisor + transit advocate; revise visuals & captions → Check-In 4: Fri Wk 5\n" +
      "• Wk 6 (Rehearsal & Delivery): Run accessible slide/AAC rehearsal, pack backup PDF, present Thu Wk 6\n" +
      "• Red/Yellow/Green Rule: Every Friday check-in rates status honestly; any Yellow/Red item gets a visible repair within 48 hours.",
    teach:
      "A senior capstone or multi-school application drive runs six to ten weeks with little daily policing. Staying on track means acting as both worker and project lead. Map weekly milestones backward from delivery day, set fixed check-ins, and rate status openly as Green, Yellow, or Red. When a Friday check flashes Yellow—say two field stops remain—you book a repair right away before Week 6 turns chaotic.",
    guided: {
      prompt:
        "Look at the 6-Week Capstone Plan. At Friday Check-In 2 (Week 3), rain left 2 of 6 bus stops unphotographed. How does a strong project lead handle Check-In 2?",
      choices: [
        "Rate Week 3 Green anyway to keep the board tidy and drop the last two bus stops without noting it",
        "Wait until Week 5 to mention the two missed stops in case his advisor skips reading the data sheet",
        "Rate Week 3 Yellow, book Saturday for the last 2 stops, log the first 4, and update the board",
      ],
      correct: 2,
      hint: "Follow the Red/Yellow/Green Rule: rate status honestly and put a concrete repair on the calendar within 48 hours.",
    },
    practice: {
      prompt:
        "Running her own 7-week nursing-portfolio plan, Tessa sees at Check-In 3 that two clinical forms still need a supervisor's signature, and her mentor takes Week 5 off. What shows strong multi-week control?",
      choices: [
        "Flag the signature dependency in Week 3 and book the Week-4 sign-off ahead of the vacation",
        "Hold the forms until Week 6 so every single portfolio sheet gets signed during the final week",
        "Drop weekly check-ins from her plan because waiting on outside signatures adds extra stress",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-week capstone habit to the project risk it keeps under control.",
      pairs: [
        ["Sequencing scope, data, draft, feedback, and rehearsal backward from delivery", "Prevents squeezing drafting and edits into the final 48 hours"],
        ["Running a fixed Friday Red/Yellow/Green self-check-in", "Surfaces small schedule slips while recovery time still exists"],
        ["Scheduling advisor review in Week 5 rather than the night before delivery", "Leaves real room to apply substantive feedback"],
        ["Exporting a backup PDF and testing assistive slide access in Week 6", "Prevents day-of tech or access breakdowns"],
      ],
    },
    check: {
      prompt:
        "Why do fixed weekly check-ins beat writing one undated list of 25 capstone tasks?",
      choices: [
        "School portals erase undated task lists automatically once a month finishes",
        "Check-ins create real decision points to spot slips early and adjust while time remains",
        "Adding check-ins lowers the total pages or research sources required for graduation",
      ],
      correct: 1,
    },
    reteach:
      "Directing a six-week capstone is like producing a short film: you cannot shoot, edit captions, and host opening night all on one afternoon. Set five weekly gates backward from showcase day, pick one fixed check-in day, and rate each gate Green, Yellow, or Red. Making progress visible in a table, board, or screen-reader list keeps you firmly in charge.",
    transfer: {
      setting: "Automotive-shop senior build",
      prompt:
        "Directing an 8-week small-engine rebuild for his CTE capstone, Andre discovers a cracked gasket at Check-In 3 needing a 10-day parts order. What reflects strong self-directed planning?",
      choices: [
        "Pause all shop work for ten days without logging the delay or checking downstream milestones",
        "Skip replacing the cracked gasket so his original Week-4 reassembly target stays untouched",
        "Rate Week 3 Yellow, order the gasket, shift manual work to Week 4, and rebuild in Week 5",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before Week 1 of her 6-week senior film and showcase, Elena designs her own tracker. Which plan gives her real control from start to showcase?",
      choices: [
        "Six backward milestones (script, captions, showcase), Friday R/Y/G checks, and a change log",
        "One single calendar entry reading 'Film Due May 22' paired with a rough goal to edit on most weekends",
        "Twenty unsorted task cards with no weekly review dates, no feedback buffer, and no captioning checkpoint",
      ],
      correct: 0,
      rubric: {
        what: "directing a multi-week capstone or application process from a self-built milestone plan with regular check-ins",
        notYet:
          "Tracks only the final deadline without intermediate milestones, or hides schedule slips until the last week.",
        partly:
          "Creates weekly milestones in advance, needing prompting to hold regular status check-ins or act promptly on Yellow/Red slips.",
        yes: "Builds a sequenced multi-week milestone plan, runs honest recurring check-ins, and surfaces timely adjustments visibly.",
      },
    },
  },

  "aivo.executive-function.12.run-own-review-cycle": {
    materials:
      "weekly Plan-Do-Review-Adjust dashboard, cross-commitment tracker (school, work, personal), and accessible reflection prompts",
    stimulus:
      "Autonomous Plan–Do–Review–Adjust Cycle (Cross-Commitment Weekly Loop)\n" +
      "• PLAN (Sunday · 20 min): Align classes, paid shifts, applications/bills, medical/transit buffers, and top 3 weekly priorities.\n" +
      "• DO (Mon–Sat): Execute using daily start-up cues, externalized checklists, and planned pacing breaks.\n" +
      "• REVIEW (Sunday · 10 min): Compare planned vs. actual across ALL domains—note 1 win, 1 bottleneck, and energy rating (1–5).\n" +
      "• ADJUST (Sunday · 10 min): Feed 1 concrete tweak directly into next week's Plan (e.g., trim shifts, move prep earlier, repair capture leak).\n" +
      "• Key Principle: Without the Review→Adjust bridge, weekly planning repeats the exact same collisions every month.",
    teach:
      "Many young adults master half of self-management—either writing neat plans they never revisit, or pushing hard all week without stepping back. Running a full Plan–Do–Review–Adjust loop on your own closes that gap across school, shifts, bills, health, and rest. Spend thirty unprompted minutes each Sunday comparing what you planned with what happened. Feeding one clear tweak into Monday turns school habits into lasting adult independence.",
    guided: {
      prompt:
        "Jordan writes clean Sunday plans for three weeks, yet every Thursday night ends exhausted with unfinished math because he works a 4-hour shift after his hardest lab day. Using the Cycle above, which step fixes this repeat clash?",
      choices: [
        "Run the Review–Adjust step Sunday, spot the Thursday lab-plus-shift clash, and move math to Wednesday",
        "Color-code his Sunday checklist neater while leaving Thursday's exact lab, shift, and math load untouched",
        "Drop Sunday planning completely because weekly calendars cannot prevent Thursday evening fatigue",
      ],
      correct: 0,
      hint: "Look at the Key Principle at the bottom of the stimulus: which bridge stops the same collision from repeating?",
    },
    practice: {
      prompt:
        "In a post-high-school bridge program, Maya tracks classes in a planner but keeps shifts, laundry, and refills purely in memory. She keeps running out of clean uniforms on busy shift days. What completes her cycle?",
      choices: [
        "Keep academic schedules strictly apart from work and health chores so school pages stay spotless",
        "Pull all duties—classes, shifts, bills, health, and rest—into one weekly Plan–Do–Review–Adjust loop",
        "Wait for her program advisor to book a monthly meeting to check whether her weekly habits still fit",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each weekly habit to its phase in the Plan–Do–Review–Adjust cycle.",
      pairs: [
        ["Blocking shifts, transit, classes, and top 3 priorities for the upcoming week", "Plan"],
        ["Executing daily start-up cues and taking scheduled recovery breaks", "Do"],
        ["Comparing completed items, energy ratings, and bottlenecks against Sunday's map", "Review"],
        ["Shifting essay drafting to Tuesday morning after seeing Thursday evening stalls", "Adjust"],
      ],
    },
    check: {
      prompt:
        "Why does Review log your energy rating and one concrete win beside snags instead of only listing misses?",
      choices: [
        "Writing weekly wins earns extra academic credit on college transcripts automatically",
        "Listing wins removes the need to track upcoming deadlines, bills, or work shifts",
        "Tracking what flowed and energy levels keeps the loop steady and protects strengths",
      ],
      correct: 2,
    },
    reteach:
      "Treat Plan–Do–Review–Adjust as a four-part compass you check every Sunday without waiting for anyone to ask. Plan maps school, work, and personal needs. Do walks the week. Review checks honestly what flowed and what snagged. Adjust nudges next week's plan by one smart shift so small fixes build calm momentum.",
    transfer: {
      setting: "Bakery apprenticeship plus night class",
      prompt:
        "Balancing a 32-hour bakery apprenticeship with night business-math, Sam notices in his Sunday review that morning shifts went great (energy 4/5), yet 5:00 AM starts left him too wiped for 7:00 PM Wednesday reading. Which Adjust move closes the loop?",
      choices: [
        "Shift readings to two 30-minute windows after Tuesday and Saturday shifts, keeping Wednesday light",
        "Keep pushing through 8:00 PM Wednesday reading anyway while writing zero tweaks into next week's calendar",
        "Skip running Sunday reviews altogether because spotting missed evening readings feels mildly discouraging",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In late senior year, Priya runs Plan and Do reliably for four weeks, yet skips Review twice and hits the exact same Sunday-night laundry-and-essay crunch both times. What shows full cycle mastery?",
      choices: [
        "Stick with Plan and Do alone since running two out of four steps already covers most of the week",
        "Protect a Sunday Review–Adjust block, check school/work/home together, and move laundry to Saturday",
        "Ask a college roommate to audit her planner every Friday and hand out chores whenever tasks slip",
      ],
      correct: 1,
      rubric: {
        what: "running an autonomous Plan–Do–Review–Adjust cycle across academic, work, and personal commitments",
        notYet:
          "Plans or acts in isolation without reviewing real outcomes, or waits for outside adults to initiate reflection and adjustment.",
        partly:
          "Runs weekly planning and notices recurring snags, needing a cue to cover all life domains or carry a specific adjustment into next week.",
        yes: "Independently sustains a full Plan–Do–Review–Adjust loop across commitments, translating honest review insights into weekly tweaks.",
      },
    },
  },

  "aivo.executive-function.12.sustain-start-routines": {
    materials:
      "30-day routine-continuity log, disruption-repair playbook, minimum-viable version card, and accessible cue reminders",
    stimulus:
      "30-Day Routine Continuity & Repair Log — Keeping Routines Alive After Disruption\n" +
      "• Target Routine: 4:30 PM Post-Work/School Launch (10-min snack reset → open tracker → 25-min priority block)\n" +
      "• Week 1–2: Ran 9/10 weekdays smoothly.\n" +
      "• Week 3 Disruption: Caught a 3-day flu + manager shifted Thursday schedule to closing.\n" +
      "• All-or-Nothing Trap: 'I broke my streak—guess the whole routine failed; quit completely.'\n" +
      "• Repair Protocol:\n" +
      "  1. Never Miss Twice (Once Healthy): Re-enter with a scaled 10-minute Minimum-Viable Version on Day 1 back.\n" +
      "  2. Relocate the Anchor if Schedule Changed: Move Thursday's launch to 8:15 AM before school instead of 4:30 PM.\n" +
      "  3. Treat breaks as normal life interruptions, not moral failures.",
    teach:
      "Starting a work habit for four excited days is easy. Sustaining it for a full month across colds, shift changes, and low-energy weeks takes real repair skill. All-or-nothing thinking is the main trap: missing three days tricks you into calling the habit dead and quitting. Plan for disruptions ahead of time instead. Once healthy, restart with a light ten-minute version, and relocate the anchor whenever work or class hours shift permanently.",
    guided: {
      prompt:
        "Check the 30-Day Repair Log. After recovering from a 3-day flu and learning his Thursday work shift moved to closing permanently, which repair keeps his routine alive in Week 4?",
      choices: [
        "Toss out the routine log because breaking a two-week streak proves he cannot sustain monthly habits",
        "Restart Monday with a light 10-minute launch and move Thursday's cue to an open morning slot",
        "Make up all three sick days at once by forcing a triple-length three-hour session Monday evening",
      ],
      correct: 1,
      hint: "Check Repair Protocol Steps 1 and 2: re-enter gently after illness and relocate the anchor when a shift changes.",
    },
    practice: {
      prompt:
        "Elena runs her 7:15 AM college-prep launch smoothly for two weeks. In Week 3, family travel shifts her schedule for five days and the routine pauses. Back home on Monday of Week 4, what keeps it alive?",
      choices: [
        "Wait until the first day of next month so she can start a spotless streak on a brand-new sheet",
        "Double Monday's launch from 25 to 50 minutes to make up for taking five travel days away from home",
        "Resume her 7:15 AM cue Monday with a 10-minute light start and note a travel version for next time",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each 30-day routine disruption to the repair move that restores it calmly.",
      pairs: [
        ["Three days out with a fever or migraine", "Re-enter with a gentle 10-minute minimum-viable launch once recovered"],
        ["Employer switches your part-time shift across your usual study window", "Re-anchor the routine to a different reliable daily slot"],
        ["Feeling bored or stiff because the original cue stopped registering", "Refresh the physical cue (move desk card or switch audio/visual alert)"],
        ["Missing one busy Friday evening due to a family event", "Resume normally Saturday or Monday without guilt or make-up overload"],
      ],
    },
    check: {
      prompt:
        "Why does trying to 'make up' three missed routine days with one giant triple-length block usually backfire?",
      choices: [
        "Giant catch-up blocks trigger dread and fatigue, making you avoid the routine again tomorrow",
        "Digital calendars and study timers refuse to track blocks longer than twenty-five minutes",
        "Starting back with a gentle ten-minute version takes more energy than a three-hour marathon",
      ],
      correct: 0,
    },
    reteach:
      "Think of a monthly routine like biking across town with stoplights. Pausing at a red light—an illness, shift swap, or trip—does not mean you leave the bike on the curb and walk home. Put your foot back on the pedal in a low gear (a 10-minute starter version) once the light turns green, or pick a new side street if your work hours changed.",
    transfer: {
      setting: "First month in a full-time office role",
      prompt:
        "In month one as a billing assistant, Marcus builds a useful 8:30 AM ticket-triage routine. In Week 3, two morning trainings disrupt his schedule and he misses Thursday too. What shows resilient routine repair?",
      choices: [
        "Decide morning triage never fits full-time jobs and return to answering random emails all day",
        "Restart Friday at 8:30 AM with a 10-minute triage pass and note a 1:00 PM slot for training days",
        "Stay two unpaid hours Thursday evening catching up before restarting anything on Friday morning",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a 30-day portfolio routine, Sofia runs 16 of 20 days until car repairs and family caregiving disrupt four afternoons in a row. What sustains her routine through Day 30 and beyond?",
      choices: [
        "End the 30-day routine early at Day 20 because four missed afternoons spoiled her consistency count",
        "Push through a four-hour late-night marathon right after caregiving to erase all four missed days",
        "Log the pause calmly, restart with a 10-minute step, and move her cue if caregiving hours continue",
      ],
      correct: 2,
      rubric: {
        what: "sustaining a self-started routine over a month and repairing it calmly after real-life disruptions",
        notYet:
          "Abandons a helpful routine entirely after missed days or attempts punishing catch-up marathons that trigger avoidance.",
        partly:
          "Restarts a disrupted routine eventually, needing prompting to use a low-friction minimum-viable re-entry or relocate changed anchors.",
        yes: "Treats interruptions neutrally, restores disrupted routines rapidly with a scaled re-entry, and adapts anchors when schedules shift.",
      },
    },
  },
};
