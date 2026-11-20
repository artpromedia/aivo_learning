/**
 * Wave 4 Grades 9–10 Executive Function lessons (`executive-function-g9-10`, Compass).
 *
 * Covers all 26 Grades 9–10 executive-function skills (13 Grade 9 + 13 Grade 10)
 * across flexible thinking, time awareness, self-monitoring, working memory,
 * task initiation, planning, and organization. Every lesson uses a strengths-based,
 * neurodiversity-affirming high-school voice anchored in a concrete shared artifact
 * (`stimulus`), honoring spoken, written, typed, audio, AAC, paper, digital, and
 * switch-accessible workflows without speed pressure or shame.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 9 EXECUTIVE FUNCTION (13 skills)
  // Key balance target: { 0: 22, 1: 22, 2: 21 }
  // ===========================================================================

  "aivo.executive-function.9.argue-other-side": {
    materials:
      "two-column perspective graphic organizer, evidence note cards, debate topic brief, and voice, text, or AAC response cards",
    stimulus:
      "Student Council Proposal Brief: Phone-Free Study Halls\n• Current Rule: Students may keep phones on desks during 45-minute study halls.\n• Proposed Change: Store phones in silent pouches during study hall, with IEP/504 medical, timer, and AAC device exemptions preserved.\n• Side A (Keep Phones on Desks): Quick access to online portals, family messages, and personal focus playlists.\n• Side B (Silent Pouch Policy): Fewer notification interruptions, stronger peer focus, and lower pressure to answer texts right away.",
    teach:
      "Flexible thinking grows when you can step outside your preferred opinion and explain the opposing viewpoint at its strongest. Instead of inventing a weak caricature that is easy to dismiss, steel-manning asks you to locate the real values, evidence, and practical benefits behind the other side. Using a two-column organizer—whether handwritten, typed, dictated, or assembled with AAC icons—list two or three solid reasons a thoughtful classmate would support that view. Practicing a credible opposing case sharpens your own reasoning and prepares you for respectful seminars, essays, and real-world negotiation.",
    guided: {
      prompt:
        "Kenji strongly prefers keeping phones on desks during study hall so he can use his music app. To practice representing the competing side credibly using the Student Council Proposal Brief, which opening case should Kenji present?",
      choices: [
        "Highlight fewer notification interruptions and calmer peer focus while keeping medical and AAC access",
        "Claim supporters of silent pouches dislike student technology and want to block portal access completely",
        "Mention pouches briefly for one sentence, then spend the rest of the pitch defending open desk phones",
      ],
      correct: 0,
      hint: "Choose the response that states the other side's strongest real reasons accurately without mocking it or drifting back to your own view.",
    },
    practice: {
      prompt:
        "In a 9th-grade civics discussion on starting high school 45 minutes later, Amara favors a later bell for adolescent sleep health. Her teacher invites her to argue the early-start position credibly in speech, writing, or AAC. Which statement presents its genuine strongest points?",
      choices: [
        "Early schedules only exist because adults ignore sleep science and put teens on early buses",
        "Early bells protect after-school jobs, athletic daylight, and older siblings handling elementary pickups",
        "Early bells feel tough at first, though most high-school students would still do better starting after nine",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each response during a perspective-switching exercise as a credible opposing case, a straw-man distortion, or a hidden return to one's own side.",
      pairs: [
        [
          "Citing lower bus-fleet costs and family pickup schedules when arguing against a later bell",
          "Credible opposing case",
        ],
        [
          "Describing people who favor uniforms as wanting to erase every student's personality",
          "Straw-man distortion",
        ],
        [
          "Mentioning one small benefit of year-round school before listing four flaws in it",
          "Hidden return to own side",
        ],
        [
          "Highlighting shared materials and calmer hallway routines when defending a dress code",
          "Credible opposing case",
        ],
      ],
    },
    check: {
      prompt:
        "Why does executive-function coaching emphasize arguing the strongest real points of an opposing view rather than pointing out its weakest flaws?",
      choices: [
        "Because arguing another viewpoint automatically proves your original position lacked credible supporting evidence",
        "Because memorizing and repeating an opposing group's exact slogans stops you from keeping any personal view",
        "Because testing your thinking against strong counterevidence reveals blind spots and builds flexibility",
      ],
      correct: 2,
    },
    reteach:
      "When you feel locked into one viewpoint, picture yourself as an informed spokesperson hired to explain the other side fairly for a full paragraph or short talk. Start by asking two neutral questions: what real problem is that side trying to solve, and what concrete evidence supports their plan? Write, record, or select two strong reasons plus one realistic example before you ever evaluate them. Notice how separating understanding from agreement lets you keep your own values while genuinely grasping how another person sees the issue.",
    transfer: {
      setting: "Yearbook budget meeting",
      prompt:
        "During a yearbook club meeting, Sam wants to spend the surplus on heavier color paper, while another subgroup wants to lower the student purchase price by $10. Before voting, the adviser asks Sam to present the price-reduction proposal fairly. Which pitch fulfills that goal?",
      choices: [
        "Lowering the price helps more families afford a copy and boosts participation across the grade",
        "Cutting the book price makes pages look dull even if a few extra students buy one",
        "Reducing the price sounds kind in theory, yet gloss paper makes photos look brighter",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Devon opposes mandatory community-service hours for graduation because students with after-school caregiving or part-time jobs already have tight schedules. For a seminar check, Devon must represent the pro-requirement position credibly. Which response meets the standard?",
      choices: [
        "Supporters assume high-school teens ignore local needs unless schools force volunteer hours every single term",
        "Structured service links civics to local needs, builds references, and offers flexible school-day options",
        "Service hours can teach useful habits, although requiring them still creates unfair strain for working teens",
      ],
      correct: 1,
      rubric: {
        what: "representing a competing viewpoint using its strongest real reasons without caricature or reverting to one's own stance",
        notYet:
          "Dismisses the competing side with a caricature or shifts back to defending one's own original opinion.",
        partly:
          "Names one genuine point for the other side, yet includes hesitant hedging or drifts into counterarguments.",
        yes: "Presents two or more concrete, fair-minded reasons and supporting evidence that accurately represent the competing case.",
      },
    },
  },

  "aivo.executive-function.9.audit-a-real-week": {
    materials:
      "seven-day time-audit grid, digital screen-time summary or tally sheet, priority index cards, and calculator",
    stimulus:
      "Weekday Out-of-School Time Audit (Mon–Fri, 35.0 Total Tracked Hours)\n• Commute & Family Chores: 7.5 hrs\n• Meals, Rest, & Sensory Decompression: 7.5 hrs\n• Social Media & Short Videos: 10.5 hrs\n• Homework & Exam Prep: 4.5 hrs (Stated Priority: 8.0 hrs)\n• Robotics Club & Guitar Practice: 5.0 hrs\n• Gap Check: Stated study priority is 3.5 hrs higher than actual logged study hours.",
    teach:
      "Our memory of where a week went is almost always fuzzier than real data, especially when small unplanned pauses add up across five school days. A real-week time audit simply records how your out-of-school hours were spent—using a paper grid, phone summary, voice log, or check-box app—without judging yourself. Once the week ends, total each category and place your actual hours next to your stated priorities. Comparing concrete numbers shows whether you need to reclaim time from low-value drift or trim an unrealistic goal, while protecting essential sleep, meals, and sensory rest.",
    guided: {
      prompt:
        "Review the Weekday Out-of-School Time Audit showing 35.0 tracked hours against a stated goal of 8.0 homework hours. Which adjustment closes the 3.5-hour study gap while keeping essential rest and commitments intact?",
      choices: [
        "Cut meals and sensory rest down to 4.0 hours so social media stays at 10.5 hours",
        "Drop robotics club and guitar lessons completely even though social media uses more than twice that time",
        "Move 3.5 hours from social media into scheduled study blocks, leaving 7.0 hours for casual media",
      ],
      correct: 2,
      hint: "Look for the discretionary category with the largest surplus so you avoid cutting meals, rest, or meaningful clubs.",
    },
    practice: {
      prompt:
        "Tessa audits 16.0 open weekend hours: 4.0 hours went to family errands, 4.0 hours to rest and sketching, 5.5 hours to unplanned scrolling, and 2.5 hours to essay drafting. Her stated weekend writing goal was 5.0 hours. What does the audit show?",
      choices: [
        "Shifting 2.5 scrolling hours meets her 5.0-hour goal while keeping rest, sketching, and 3.0 media hours",
        "Family errands are the main reason her essay fell behind, so she must stop helping at home every weekend",
        "Her weekend schedule has zero open room remaining, so she must drop her writing target to 2.5 hours total",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observation from a high-school student's weekly time audit to the most accurate interpretation.",
      pairs: [
        [
          "Logged 6.5 hours of evening video scrolling while missing a 3-hour biology goal",
          "Reclaim time from discretionary drift before dropping core activities",
        ],
        [
          "Fixed classes, job shifts, commute, and sleep already leave only 3 open hours total",
          "Recalibrate overly packed commitments rather than cutting basic rest",
        ],
        [
          "Estimated 45 minutes for math sets, yet actual logs show 75 minutes every night",
          "Update future time estimates to match recorded reality",
        ],
        [
          "Scheduled decompression after school stopped late-night burnout spirals",
          "Keep protected recovery time intact in next week's plan",
        ],
      ],
    },
    check: {
      prompt:
        "Why is tracking one real week neutrally before redesigning a schedule more effective than writing an ideal timetable from scratch?",
      choices: [
        "Because an audit guarantees that every afternoon will follow the exact same routine all semester",
        "Because actual logs expose hidden time leaks and true task lengths so changes target real bottlenecks",
        "Because writing down past hours automatically eliminates distractions without altering any daily habits",
      ],
      correct: 1,
    },
    reteach:
      "Treat a time audit like a scientist checking measurements before adjusting an experiment—there is no grade and no blame attached to the log. For five to seven days, jot rough half-hour blocks into four or five broad buckets such as fixed obligations, rest, schoolwork, hobbies, and unstructured screen time. Add up each bucket at the end of the week and place the totals beside the two priorities you said mattered most. When a gap appears, move hours out of the least meaningful discretionary bucket first, or scale back an overbooked week so your plan stays humane.",
    transfer: {
      setting: "Part-time job and rehearsal balance",
      prompt:
        "During tech week for school theater, Malik tracks 18.0 non-school weekday hours: 9.0 hours at rehearsal, 4.5 hours on meals and rest, 3.0 hours chatting online after dinner, and 1.5 hours on algebra review. He needs 3.5 hours for algebra before Friday's quiz. Which revision fits his audit?",
      choices: [
        "Trim 2.0 hours from meals and sensory rest so he can keep all 3.0 evening online chat hours intact",
        "Skip Friday's algebra quiz altogether because school theater tech week leaves zero hours for math prep",
        "Move 2.0 hours from evening online chat into algebra review while keeping rehearsal and rest intact",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Nadia logs 20.0 afternoon and evening hours across Monday through Thursday: 6.0 hours on athletics and bus commute, 5.0 hours on dinner and sensory rest, 6.0 hours watching gaming streams, and 3.0 hours on Biology and Algebra. Her stated schoolwork priority is 5.5 hours. Which data-backed plan closes the gap cleanly?",
      choices: [
        "Shift 2.5 gaming-stream hours to Biology and Algebra, keeping 3.5 stream hours plus athletics and rest",
        "Cut 2.5 hours from dinner and rest so athletics, streams, and homework stay unchanged",
        "Keep her current 3.0 study hours and expect Biology and Algebra to run shorter next week",
      ],
      correct: 0,
      rubric: {
        what: "auditing actual weekly hours against stated priorities and reallocating discretionary time without sacrificing core needs",
        notYet:
          "Guesses where time went without comparing recorded totals, or proposes cutting meals, sleep, or essential recovery.",
        partly:
          "Identifies the exact hour gap between actual work and priorities, needing a cue to pick a realistic discretionary source.",
        yes: "Calculates the exact gap from logged categories and reallocates discretionary hours to match stated priorities sustainably.",
      },
    },
  },

  "aivo.executive-function.9.classify-error-types": {
    materials:
      "returned-quiz error analysis chart, three-color highlighters or digital tags, sample Algebra quiz, and next-attempt action card",
    stimulus:
      "Returned Algebra Unit 2 Quiz — Error Log (6 Missed Questions)\n• Q2: Solved for x instead of 2x + 1 (Direction Read Slip)\n• Q5: Dropped a negative sign distributing -3(x - 4) (Sign / Process Slip)\n• Q7: Read 'slope' when prompt asked for 'y-intercept' (Direction Read Slip)\n• Q9: Could not recall point-slope formula (Concept / Recall Gap)\n• Q11: Graphed only 1 line when prompt asked for the intersection of 2 lines (Direction Read Slip)\n• Q14: Added exponents on a sum instead of multiplying (Concept / Recall Gap)\n• Cluster Count: Direction Read Slips = 3 | Concept / Recall Gaps = 2 | Sign / Process Slip = 1",
    teach:
      "When a graded quiz or essay comes back with red marks, treating every missed point as the same vague problem ('I am bad at this') hides the fastest way to improve. Error classification turns a returned paper into actionable data by sorting mistakes into clear buckets: misreading directions, calculation or sign slips, concept gaps, or running short on review steps. Once you tally the buckets, focus first on the cluster that cost the most points or repeats across units. Pairing your top error type with one concrete pre-submission habit makes your next study session shorter and far more effective.",
    guided: {
      prompt:
        "Inspect the Returned Algebra Unit 2 Quiz Error Log showing 3 Direction Read Slips, 2 Concept Gaps, and 1 Sign Slip. Which single targeted fix addresses the largest error cluster first?",
      choices: [
        "Recopy every chapter vocabulary definition three times without changing how you check test prompts",
        "Underline the exact final value requested in each prompt and verify it before moving on",
        "Dedicate the entire upcoming study week exclusively to practicing negative-sign distribution items",
      ],
      correct: 1,
      hint: "Check the cluster count at the bottom of the log and choose the habit that directly prevents that top error type.",
    },
    practice: {
      prompt:
        "On a returned Biology unit test, Andre missed 5 questions: 4 involved confusing mitosis with meiosis stages (concept mix-up), and 1 was a blank question skipped by accident. Which study adjustment matches his error tally?",
      choices: [
        "Practice circling printed question numbers, since leaving one blank was his main pattern",
        "Re-read the complete 40-page Biology textbook chapter cover to cover without testing recall between pages",
        "Build a side-by-side mitosis-versus-meiosis comparison chart and self-quiz on their differences",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each recurring mistake on returned high-school work with the targeted fix built specifically for that error type.",
      pairs: [
        [
          "Answering only part one of multi-part essay prompts",
          "Number each requirement in the prompt and check them off before submitting",
        ],
        [
          "Mixing up two similar Spanish verb tenses on quizzes",
          "Create contrast flashcards testing both tenses side by side in context",
        ],
        [
          "Losing minus signs across multi-step equation lines",
          "Highlight every negative term in color and verify signs line by line",
        ],
        [
          "Forgetting units like mL or seconds on chemistry lab answers",
          "Add a final 2-minute unit-and-label scan at the end of every worksheet",
        ],
      ],
    },
    check: {
      prompt:
        "Why is sorting mistakes into named categories more productive than writing 'study harder next time' at the top of a returned exam?",
      choices: [
        "Named buckets reveal whether you need concept review, prompt checks, or step accuracy",
        "Categorizing errors automatically raises your prior exam score before the next unit quiz begins",
        "Sorting returned mistakes into columns removes any need to revisit concepts that were still unfamiliar",
      ],
      correct: 0,
    },
    reteach:
      "Think of a returned test like game film after a match: coaches do not just yell 'play better'—they tag exact plays so practice stays focused. Grab three highlighters, sticky tabs, or digital tags and label every missed item with one short code: D for Direction slip, P for Process/care slip, or C for Concept gap. Count which code appears most often, then pick ONE tiny check or study method designed specifically for that code. You can review accommodations like a quiet room, scratch paper, or text-to-speech prompt reading too if direction slips cluster around dense text.",
    transfer: {
      setting: "World History document-based essay",
      prompt:
        "Elena reviews feedback on two history essays and notices that in both drafts she cited accurate facts (strong content) yet lost points three times for omitting how each quote supported her thesis (analysis link gap). Which targeted fix belongs on her pre-submission checklist?",
      choices: [
        "Hunt for five extra primary quotes so her next essay reaches a longer page count",
        "Add a required 'This evidence shows...' check right after every quote before submitting",
        "Shrink her bibliography font size so works cited takes less room on the final page",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Marcus inspects his returned Geometry quiz and logs 5 missed items: 3 involved plugging diameter into a radius formula (Formula Input Slip), 1 was an arithmetic addition slip, and 1 was an unfamiliar theorem (Concept Gap). Which next-attempt plan applies error classification accurately?",
      choices: [
        "Treat the three diameter slips as random bad luck and spend the entire week copying every glossary theorem",
        "Complete twenty extra mental-addition drills nightly to eliminate the single arithmetic slip first",
        "Write 'Given: d or r?' atop every circle item so diameter converts to radius before solving",
      ],
      correct: 2,
      rubric: {
        what: "sorting errors on returned work into distinct categories and selecting one concrete fix matched to the primary pattern",
        notYet:
          "Treats all missed items as one vague ability label or picks a generic study habit unrelated to the error log.",
        partly:
          "Categorizes the missed items accurately, needing a prompt to connect the largest cluster to a specific next-attempt routine.",
        yes: "Groups returned errors by type, identifies the dominant pattern, and sets a targeted habit directly addressing that root cause.",
      },
    },
  },

  "aivo.executive-function.9.drop-familiar-strategy": {
    materials:
      "study-method evidence log, two-quiz score comparison sheet, active-recall strategy menu, and reflection card",
    stimulus:
      "Study Strategy Evidence Log — Grade 9 Biology (Cell Transport & Enzymes)\n• Quiz 1 Method: Re-read textbook chapters twice + highlighted 60% of pages (2.5 hrs studied) → Score: 64% (blanked on open-response diagrams).\n• Quiz 2 Method: Re-read notes three times + recopied definitions neatly (3.0 hrs studied) → Score: 66% (recognized terms, still missed 'explain why' items).\n• Evidence Pattern: High familiarity comfort, low retrieval transfer on application questions.\n• Alternative Menu: Closed-book diagram redraw | Self-made practice quiz | Teaching a concept aloud or via voice memo.",
    teach:
      "Familiar study habits feel reassuring because re-reading highlighted pages makes the text look recognizable, creating an illusion that you can produce the answer on a test. Cognitive flexibility means trusting your evidence log over comfort when a routine keeps delivering weak results. If two quizzes in a row show that passive re-reading or neat recopying did not help you answer application questions, retire that method instead of just doubling the hours. Swap in an active strategy—like closed-book self-quizzing, diagram reconstruction, or explaining processes aloud, in writing, or via AAC—and track the next quiz to see if performance improves.",
    guided: {
      prompt:
        "Look at the Grade 9 Biology Study Strategy Evidence Log. After two quizzes around 65% using highlighting and re-reading, what should the student change before Quiz 3?",
      choices: [
        "Drop passive re-reading and switch to closed-book diagram redraws plus 'explain why' practice",
        "Keep highlighting the same two chapters and add two extra hours of re-reading nightly",
        "Stop studying Biology for Quiz 3 altogether because three hours of prior effort barely moved the score",
      ],
      correct: 0,
      hint: "Notice what kind of quiz item stayed tricky on both quizzes, then pick an active method from the alternative menu.",
    },
    practice: {
      prompt:
        "For two consecutive Spanish vocabulary checks, Sofia spent 45 minutes reading her printed word list silently from top to bottom and scored below 70% both times when asked to write words in sentences. Which shift demonstrates flexible strategy replacement?",
      choices: [
        "Read the exact same printed list four more times in quieter lighting so it looks even more familiar",
        "Keep the silent reading routine and buy a brighter set of gel pens to recopy the list again",
        "Replace passive list-reading with covered-column recall and writing short original sentences for missed words",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each student's reaction to stagnant quiz results into either evidence-based strategy change or sticking with a comfortable non-working habit.",
      pairs: [
        [
          "Switching from re-reading history notes to building blank timeline recall cards after two weak tests",
          "Evidence-based strategy change",
        ],
        [
          "Highlighting the same math examples in a second color because re-reading feels calm and tidy",
          "Sticking with non-working habit",
        ],
        [
          "Replacing lone silent study with a practice-problem check after noticing steps break down solo",
          "Evidence-based strategy change",
        ],
        [
          "Copying textbook glossaries word for word a third time even though quiz definitions were still missed",
          "Sticking with non-working habit",
        ],
      ],
    },
    check: {
      prompt:
        "Why do familiar routines like re-reading highlighted paragraphs often trick students into keeping them even after low test scores?",
      choices: [
        "Because high-school classes award extra test credit for neatly highlighted and color-coded pages",
        "Because recognizing familiar text feels like mastery, hiding recall gaps when the book closes",
        "Because active study methods always demand twice as many evening hours as silent note reading",
      ],
      correct: 1,
    },
    reteach:
      "Changing a habit you have used since middle school can feel awkward at first, because active recall reveals gaps immediately instead of hiding them. Run a low-stakes experiment: after two assignments where your usual routine leaves you stuck on test day, park the old routine for one unit. Pick one replacement matched to the test format—like solving unmarked practice problems for math or explaining cause-and-effect chains aloud for history—and compare your next result. Letting real learning evidence guide your toolkit is a sign of mature strategy, not starting over from zero.",
    transfer: {
      setting: "Driver's permit practice exam",
      prompt:
        "Jordan wants to pass a state learner's permit knowledge test. After reading the 80-page handbook cover to cover twice, Jordan still misses 8 of 25 sign-and-right-of-way questions on practice checks. Which adjustment retires the unhelpful routine?",
      choices: [
        "Switch to spaced right-of-way scenario quizzes and review explanations for each missed item",
        "Read the entire 80-page handbook a third straight time from page 1 to page 80 without practice checks",
        "Highlight every road sign in bright yellow while listening to the complete handbook audio cover to cover",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Across two Geometry proof quizzes, Maya studied by reading solved textbook proofs while nodding along, yet stalled whenever given a blank two-column proof. She wants a real change for Unit 4. Which plan retires the ineffective habit?",
      choices: [
        "Spend an extra hour reading twice as many solved textbook proofs so theorems feel familiar",
        "Copy completed textbook proofs onto fresh cards to read silently on the morning bus",
        "Cover solved steps, attempt each proof cold, and peek only at the single line where she stalls",
      ],
      correct: 2,
      rubric: {
        what: "using performance evidence to retire a familiar ineffective study habit and adopt an active alternative matched to test demands",
        notYet:
          "Keeps the same passive routine despite repeated low results, or only increases study hours without changing the method.",
        partly:
          "Recognizes that the familiar habit is not helping, needing guidance to select an active replacement matched to the task.",
        yes: "Uses quiz evidence to retire the non-working habit and chooses a concrete active strategy aligned to how knowledge is assessed.",
      },
    },
  },

  "aivo.executive-function.9.layered-lecture-notes": {
    materials:
      "two-column or indented outline note sheet, color-coded heading pens, digital outline app or audio-sync note tool",
    stimulus:
      "Live World History Lecture Layout — Causes of Urban Growth (1800s)\n[MAIN IDEA 1] Mechanized Farming Pushed Workers Toward Cities\n   • Detail: Seed drills and reapers lowered farm labor needs\n   • Detail: Tenant families moved to mill towns for steady wages\n[MAIN IDEA 2] Rail & Steam Networks Concentrated Factories\n   • Detail: Coal-powered mills no longer needed river waterfalls\n   • Detail: Freight lines linked raw cotton and iron to urban hubs\n[CUE COLUMN / SIGNAL PHRASES]: 'The first big driver...', 'A second shift...', 'For example...'",
    teach:
      "Trying to transcribe every word a high-school teacher says overloads working memory and buries key ideas inside a wall of flat text. Layered lecture notes separate big structural headings from supporting details in real time while the lesson is still unfolding. Listen for structural signposts—such as 'three main causes,' 'the key principle,' or slide titles—and place those at the left margin or in a bold header, then indent examples, dates, and stats underneath. Whether you use indented paper outlines, Cornell columns, typed bullets, or teacher-provided partial outlines with audio recording, visible layers let you see the lesson skeleton at a glance.",
    guided: {
      prompt:
        "During the World History lecture shown in the Live Lecture Layout, the teacher says: 'A third major factor was public sanitation reform. For instance, London built underground sewers in the 1860s, and clean water pipes cut cholera outbreaks.' How should you record this in layered notes?",
      choices: [
        "Write one continuous block paragraph copying every spoken phrase without headings, indents, or line breaks",
        "Put 'Public Sanitation Reform' as Main Idea 3 at the margin, indenting sewers and water pipes",
        "Write only the year '1860s' and 'cholera' at the left margin while leaving out the umbrella topic heading",
      ],
      correct: 1,
      hint: "Separate the umbrella category from the specific historical examples by placing the heading on the left and indenting the details.",
    },
    practice: {
      prompt:
        "In 9th-grade Biology, the teacher announces, 'Cell membranes control transport in two main ways: passive transport uses no cell energy, such as diffusion and osmosis, while active transport uses ATP pumps.' Which live note structure keeps structure distinct from details?",
      choices: [
        "Put Passive and Active Transport at the left margin with energy use and examples indented under each",
        "List diffusion, osmosis, ATP pumps, and cell membranes together in one flat comma-separated sentence",
        "Skip both main transport categories completely and write only the single word 'osmosis' in bold print",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each live lecture cue into whether it signals a top-level main idea heading or an indented supporting detail.",
      pairs: [
        [
          "'There are three distinct branches of this policy...'",
          "Main idea heading",
        ],
        [
          "'For instance, in 1919 one factory recorded...'",
          "Supporting detail",
        ],
        [
          "A bold new slide banner introducing the next core process",
          "Main idea heading",
        ],
        [
          "A quick numeric anecdote illustrating the concept just named",
          "Supporting detail",
        ],
      ],
    },
    check: {
      prompt:
        "How do layered notes protect working memory both during a live high-school lecture and later when reviewing for an exam?",
      choices: [
        "They let you memorize every exact word the speaker said without grasping the larger topic",
        "They replace the need to ask clarifying questions or review teacher slide decks afterward",
        "They cut real-time overload by grouping details under headers you can scan and quiz later",
      ],
      correct: 2,
    },
    reteach:
      "Think of layered notes like folders inside a filing cabinet: the main ideas are the labeled folder tabs, and the details are the papers tucked inside. Before class starts, draw a vertical margin line or open a bullet-indent app so you only need one Tab key or two finger spaces to step inward. Whenever the teacher introduces a new big category, jump back to the far left; whenever they give an example, date, or formula application, step inward with a bullet. If live writing moves too quickly, pair a skeleton outline accommodation or timestamped audio note with your main headings so you never lose the big picture.",
    transfer: {
      setting: "Guest speaker career assembly",
      prompt:
        "A civil engineer visits career day and explains two pathways into structural design—apprenticeship drafting and university degrees—giving sample starting tasks and certification steps for each. How should Riley capture layered notes on a tablet or notepad?",
      choices: [
        "Type one continuous block of sentences recording every opening joke and side story word for word",
        "Make each pathway a top heading and indent its tasks and certifications directly underneath",
        "Jot down only the engineer's college mascot and favorite bridge without either pathway",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During an English mini-lesson on Shakespeare's meter, the teacher states: 'Two tools shape rhythm here: iambic pentameter, which pairs five unstressed-stressed beats, and caesura, a mid-line pause shown by punctuation like periods or dashes.' Which live note entry separates structure from detail cleanly?",
      choices: [
        "Headings: Iambic Pentameter (5 beat pairs) and Caesura (mid-line pause via punctuation) indented",
        "Flat ungrouped line: Shakespeare meter rhythm iambic five unstressed stressed beats pause periods dashes",
        "Heading: Periods and Dashes at the left margin (indented: Shakespeare wrote plays using rhythmic tools)",
      ],
      correct: 0,
      rubric: {
        what: "taking live notes that visually separate overarching main ideas from indented supporting details",
        notYet:
          "Copies flat ungrouped text or mixes minor examples at the same level as overarching concepts.",
        partly:
          "Captures main ideas and details accurately, needing a prompt to visually separate or indent them consistently.",
        yes: "Separates structural headings from indented supporting details in real time using clear visual hierarchy.",
      },
    },
  },

  "aivo.executive-function.9.match-strategy-to-task": {
    materials:
      "task-initiation menu card, sample lab procedure, essay prompt, algebra set, and gentle visual focus timer",
    stimulus:
      "Task-Initiation Strategy Menu (Match the Start to the Cognitive Demand)\n1. Low-Pressure 10-Minute Focus Block (Write messy bullet ideas without editing) → Best for: Open-ended essays & blank-page writing.\n2. Sequential Pre-Flight Checklist (Gather gear, read step 1 only, check off each line) → Best for: Multi-step science labs & procedural builds.\n3. Worked-Example Mirror (Trace 1 solved model problem, then copy its exact step skeleton on #1) → Best for: Unfamiliar math problem sets.\n4. Micro-Setup Entry (Open file, type title/date, read first prompt) → Best for: High-friction tasks when mental energy is low.",
    teach:
      "Stalling at the start of an assignment rarely means you lack ability—often the starting method simply does not fit the job in front of you. A blank English essay creates open-ended overwhelm, so a gentle, low-pressure 10-minute draft block (writing rough ideas without judging grammar) breaks the freeze. By contrast, a multi-step Chemistry lab or Algebra set needs structure before momentum, so a step-by-step checklist or mirroring one worked example lowers friction immediately. Choosing your launch tool deliberately—and naming why it fits the task—turns task initiation into a repeatable executive-function skill.",
    guided: {
      prompt:
        "Using the Task-Initiation Strategy Menu, Priya stares at a blank document for a persuasive English essay and keeps deleting her opening sentence. Which starting strategy fits this task type and why?",
      choices: [
        "Follow a lab equipment checklist so desk supplies sit neatly aligned before writing",
        "Trace a solved Algebra equation line by line first to warm up procedural accuracy",
        "Start a calm 10-minute rough draft block to put messy ideas down with editing turned off",
      ],
      correct: 2,
      hint: "Identify what makes an open-ended essay hard to start (perfectionism and a blank page) and match it to the menu.",
    },
    practice: {
      prompt:
        "Devon needs to begin a 9-step Biology microscope lab that requires slide prep, staining, lens focusing, and sketch measurements. Why is a sequential pre-flight checklist a stronger starting method here than a free-write focus block?",
      choices: [
        "Because a free-write brainstorm block always takes twice as long as reading science directions aloud",
        "Because labs rely on exact sequence and setup, which a checklist anchors without memory overload",
        "Because high-school science labs strictly forbid writing rough notes before setting up microscopes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Grade 9 assignment to the task-initiation strategy best suited to its cognitive demand.",
      pairs: [
        [
          "Blank screen on a 500-word personal narrative draft",
          "Low-pressure rough brainstorm block with editing turned off",
        ],
        [
          "Ten new quadratic factoring problems using an unfamiliar method",
          "Trace one worked model and mirror its exact first step on problem #1",
        ],
        [
          "Six-stage chemistry titration setup and data table",
          "Sequential pre-flight checklist tackling step 1 before looking ahead",
        ],
        [
          "Dreaded reading assignment after an exhausting sports day",
          "Micro-setup entry: open book, bookmark page, and read just the heading",
        ],
      ],
    },
    check: {
      prompt:
        "Why does naming *why* you chose a specific starting method strengthen task initiation over time?",
      choices: [
        "Linking a tool to the exact friction point helps you choose the right start independently later",
        "Explaining your launch rationale out loud guarantees you will enjoy every required class equally",
        "Naming your strategy proves that one identical opening routine works for essays, labs, and math sets",
      ],
      correct: 0,
    },
    reteach:
      "Different assignments put up different doors at the starting line, so you need more than one key on your ring. Ask yourself one quick question before beginning: 'Is this hard to start because it is too open-ended, too procedural, or too unfamiliar?' Open-ended drafts respond to low-stakes rough-idea blocks (using typing, voice-to-text, or AAC brainstorming); procedural labs respond to numbered checklists; unfamiliar math sets respond to mirroring one worked sample. Once you match the key to the lock, getting past the first two minutes gets noticeably calmer.",
    transfer: {
      setting: "Robotics build log and design pitch",
      prompt:
        "For robotics club, Mateo must both assemble a sensor bracket from a 12-part schematic and write a short pitch explaining the team's design choice. Which paired launch plan matches each job?",
      choices: [
        "Use a rough brainstorm block for the 12-part schematic and a strict parts checklist for the design pitch",
        "Avoid starting either task until another club member demonstrates the entire assembly and speech",
        "Use a sequential parts checklist for assembling the sensor bracket and a low-pressure rough outline block for the pitch",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Hannah has two tasks tonight: starting a brand-new set of Geometry similarity proofs she barely remembers from class, and drafting an open-ended World History reflection journal. Which choice matches both starting strategies and explains why?",
      choices: [
        "Use a rough brainstorm block for similarity proofs, and mirror a solved math step for the journal",
        "Mirror one solved proof to anchor steps, and use a calm rough-draft block to break blank-page freeze",
        "Launch both assignments with the exact same fifteen minutes of silent reading before writing a single word",
      ],
      correct: 1,
      rubric: {
        what: "matching a task-initiation strategy to an assignment's specific structure and explaining the rationale",
        notYet:
          "Applies the same generic launch step to every task type or selects a strategy mismatched to the task's demand.",
        partly:
          "Picks an appropriate starting strategy for one task, needing a cue to articulate why it matches the task structure.",
        yes: "Selects task-appropriate starting methods for distinct assignment types and explains clearly why each lowers start friction.",
      },
    },
  },

  "aivo.executive-function.9.midpoint-progress-check": {
    materials:
      "project milestone tracker, midpoint status rubric, calendar grid, and teacher check-in message template",
    stimulus:
      "12-Day World History Exhibit Plan — Day 6 Midpoint Check\n• Planned Day 6 Status (50%): 4 annotated sources complete + full exhibit outline approved.\n• Actual Day 6 Status (~35%): 3 sources annotated, 1 source still unfound, outline not started.\n• Remaining Time: 6 days (Days 7–12), including 1 choir concert evening on Day 9.\n• Re-Scope Options: Narrow sub-topic scope to fit rubric | Reassign Day 7–8 blocks | Ask teacher or librarian for 1 targeted source lead.",
    teach:
      "Waiting until the night before a long project is due leaves zero room to adapt if an early step ran longer than expected. A scheduled midpoint progress check—placed halfway between assignment day and due date—gives you a calm checkpoint to compare planned milestones against real work completed. If you are behind schedule, resist the urge to panic or quietly keep an impossible original plan. Instead, re-scope realistically: trim non-essential extras while protecting rubric requirements, adjust your remaining work blocks around real commitments, or ask an instructor early for targeted support or approved IEP/504 pacing.",
    guided: {
      prompt:
        "Check the Day 6 Midpoint Check on the 12-Day World History Exhibit Plan. The student is at ~35% instead of 50%, with a choir concert on Day 9. Which midpoint adjustment brings the project back on track cleanly?",
      choices: [
        "Get one librarian source lead Day 7, finish the outline Day 7, and route drafting around Day 9",
        "Keep every original Day 7–12 milestone untouched and plan an overnight work session on Day 11 to catch up",
        "Discard all three already-annotated sources on Day 6 and start fresh with a brand-new historical topic",
      ],
      correct: 0,
      hint: "Look for the response that fixes the exact current bottleneck (source #4 + outline) and accounts for the Day 9 commitment.",
    },
    practice: {
      prompt:
        "On Day 5 of a 10-day Biology plant-growth report, Carlos checks his tracker: he completed 2 of 5 data trials (planned: 3) and has not begun his graph template, though rubric requirements allow 4 solid trials if explained clearly. What is the smartest midpoint move?",
      choices: [
        "Ignore the missing trial and wait until Day 9 to check the rubric or data tables",
        "Confirm 4 trials satisfy the rubric, run trials 3–4 on Days 6–7, and build the graph on Day 8",
        "Fill in five unmeasured guesses on Day 5 evening simply so the milestone box looks checked off early",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each midpoint finding on a multi-week project into the action it calls for.",
      pairs: [
        [
          "On schedule with rubric checkpoints and 2 buffer days remaining",
          "Maintain current pace and keep buffer days protected",
        ],
        [
          "Stuck for three days trying to find one specialized reference",
          "Request one targeted source lead from teacher or librarian",
        ],
        [
          "Optional bonus animation is stealing time from required text",
          "Re-scope by trimming optional extras to protect core rubric items",
        ],
        [
          "Unexpected family event wipes out two planned evening blocks",
          "Redistribute remaining steps into open days and check accommodation options",
        ],
      ],
    },
    check: {
      prompt:
        "Why is Day 6 of a 12-day assignment a far stronger moment to re-scope than Day 11?",
      choices: [
        "Because teachers automatically cancel half the graded rubric sections whenever a student checks in on Day 6",
        "Because by Day 6 you have usually completed enough drafting that no schedule revisions are ever necessary",
        "Because halfway through you still have days left to re-scope, shift blocks, and ask for help calmly",
      ],
      correct: 2,
    },
    reteach:
      "Think of a midpoint check like checking your GPS halfway through a long road trip: if traffic slowed the first half, you reroute right away rather than pretending you will arrive at the old time. Mark the exact halfway date on your calendar on the day a project is assigned. On that date, ask three quick questions: what is actually done, what is strictly required by the rubric, and what open hours truly remain? If the math is tight, trim extras first, move steps into open slots, and send a brief check-in note to your teacher while solutions are still easy.",
    transfer: {
      setting: "Community documentary podcast",
      prompt:
        "At Day 7 of a 14-day neighborhood history podcast project, Mia planned to have 3 interviews recorded and edited, yet only 1 interview is recorded because two neighbors rescheduled. She needs 2 solid interviews to meet the club's showcase criteria. Which midpoint re-scope works best?",
      choices: [
        "Keep insisting on three long interviews and leave editing until Day 14 morning",
        "Book one reliable second interview for Day 9, re-scope to two rich talks, and edit on Days 11–13",
        "Withdraw her showcase entry on Day 7 even though seven days remain for two strong talks",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At Day 5 of a 10-day English literary anthology, Jaylen's plan expected 3 analyzed poems drafted, yet only 1 poem is drafted and a family outing fills all of Day 7. The rubric requires 3 poems with concise 1-paragraph analyses (extra illustrations are optional). Which midpoint revision solves the shortfall?",
      choices: [
        "Skip optional drawings, draft Poem 2 on Day 6 and Poem 3 on Day 8, and edit cleanly on Days 9–10",
        "Spend all of Day 6 drawing elaborate cover artwork first and plan to draft Poems 2 and 3 late on Day 9",
        "Keep every optional illustration on the original calendar and hope the Day 7 family outing gets canceled",
      ],
      correct: 0,
      rubric: {
        what: "conducting a realistic midpoint status check and re-scoping remaining milestones around real constraints",
        notYet:
          "Ignores the midpoint shortfall, keeps an unrealistic schedule unchanged, or drops mandatory rubric elements.",
        partly:
          "Notes accurately how far behind the original plan is, needing a cue to trim optional extras or reschedule open days.",
        yes: "Compares actual progress to the midpoint plan, preserves core rubric standards, trims non-essentials, and maps realistic remaining days.",
      },
    },
  },

  "aivo.executive-function.9.month-calendar-plan": {
    materials:
      "one-month wall or digital calendar grid, syllabus commitment list, color sticky dots, and milestone cards",
    stimulus:
      "October Monthly Calendar — 3-Week Biology Research Paper (Assigned Oct 2, Due Oct 23)\n• Fixed Commitments Blocked First:\n  - Mon & Wed (3:30–5:30 PM): Swim Practice / Physical Therapy\n  - Oct 7–8 (Sat–Sun): Family Wedding Travel (0 homework hours)\n  - Oct 11–12 (Wed–Thu): Heavy Algebra Unit Exam Prep (Exam Oct 13)\n• Open Project Windows: Oct 3, 5, 10, 14, 15, 17, 19, 21 (Oct 22 = Safety Buffer)\n• Four Paper Milestones: M1 Research & Sources | M2 Detailed Outline | M3 Full Draft | M4 Revise & Citations",
    teach:
      "A multi-week assignment looks deceptively spacious until you place it onto a real monthly calendar filled with practices, family travel, medical appointments, and exams in other classes. Always block non-negotiable commitments on the month view FIRST so you see your honest open windows rather than empty fantasy squares. Next, work backward from the due date—leaving at least one safety buffer day before submission—and assign each project milestone to a real open slot. Seeing the entire month at once keeps major exams and travel weekends from colliding with your final draft.",
    guided: {
      prompt:
        "Inspect the October Monthly Calendar for the Biology Research Paper due Oct 23. Which placement of Milestones M1–M4 respects every blocked commitment and leaves a safety buffer?",
      choices: [
        "Schedule M1 Oct 7, M2 Oct 11, M3 Oct 12, and M4 Oct 23 morning just before class",
        "Stack Milestones M1 through M3 together on Oct 21–22 so the first two full weeks remain totally clear",
        "Place M1 by Oct 5, M2 on Oct 14–15, M3 on Oct 17 & 19, and M4 on Oct 21 (Oct 22 buffer)",
      ],
      correct: 2,
      hint: "Avoid Oct 7–8 (wedding travel) and Oct 11–12 (Algebra exam prep), and finish revisions before Oct 22.",
    },
    practice: {
      prompt:
        "Elena has a 3-week Spanish cultural portfolio due Nov 21. She has debate tournaments on Nov 8–9 and a Chemistry test on Nov 14. Where should she place her heavy drafting milestone on her November calendar?",
      choices: [
        "Across open afternoons Nov 15–17 after the test, leaving Nov 18–20 for edits and buffer",
        "On Nov 8–9 during the debate tournament so she gets all heavy drafting completed early in the month",
        "On Nov 13–14 alongside her Chemistry exam cramming so both major subjects finish on the exact same night",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Arrange these steps of monthly project planning by matching each action to its purpose on the calendar.",
      pairs: [
        [
          "Marking practices, therapy visits, travel, and other tests before anything else",
          "Exposes true open work windows instead of imaginary free time",
        ],
        [
          "Leaving the day before the due date empty of new drafting",
          "Creates a safety buffer for printing, illness, or tech glitches",
        ],
        [
          "Placing the outline milestone one week before drafting starts",
          "Separates planning from writing so each stage fits real evenings",
        ],
        [
          "Checking next month's view when a 4-week project crosses month ends",
          "Prevents due dates in the first week of the next month from sneaking up",
        ],
      ],
    },
    check: {
      prompt:
        "Why does placing fixed commitments on a monthly calendar BEFORE scheduling project milestones prevent last-minute crunches?",
      choices: [
        "Because blocking commitments first shrinks the total number of pages required by the assignment rubric",
        "Because you see real zero-homework days like travel or big exams upfront and route milestones around them",
        "Because teachers excuse students from projects whenever a monthly calendar already contains sports or clubs",
      ],
      correct: 1,
    },
    reteach:
      "Picture a monthly calendar like packing a suitcase around bulky items first: put the heavy fixed items—sports, appointments, family trips, and exams in other courses—into the grid before trying to tuck project work in. Once those busy squares are shaded out (with highlighter, digital color blocks, or tactile icons), count how many honest open days remain before the due date. Count backward from one day early so you always keep a cushion, and drop one concrete project milestone onto each open window so you never collide with a packed weekend.",
    transfer: {
      setting: "Month-long community theater set build",
      prompt:
        "Marcus leads a 4-week set-painting project due March 28. His calendar shows school spring break travel March 14–18 and a mandatory safety inspection March 26. Which monthly milestone plan respects those fixed dates?",
      choices: [
        "Sketch & buy supplies by Mar 12, base-coat Mar 19–22, detail Mar 23–25, inspect Mar 26, touch up Mar 27",
        "Schedule base-coating during Mar 14–18 travel and plan to purchase paint supplies after Mar 26 inspection",
        "Wait until Mar 26 evening to start sketching and painting so the set looks freshly painted on Mar 28",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 3-week World History documentary script is assigned April 3 and due April 24. Fixed commitments: family trip April 11–13, Geometry test April 17 (prep April 15–16), and clinic appointment April 21. Which monthly layout fits all four stages (Research, Script Outline, Draft, Final Polish) realistically?",
      choices: [
        "Place Research Apr 11–13, Outline Apr 16, Draft Apr 21, and Polish Apr 24 morning",
        "Leave Apr 3–18 untouched and pack Research, Outline, Draft, and Polish into Apr 22–23",
        "Research Apr 4–9, Outline Apr 14, Draft Apr 18–20, Final Polish Apr 22, keeping Apr 23 as buffer",
      ],
      correct: 2,
      rubric: {
        what: "mapping a multi-week project onto a monthly calendar around real fixed commitments with a pre-deadline buffer",
        notYet:
          "Places milestones onto blocked travel or exam days, or crowds the entire assignment into the final two days.",
        partly:
          "Avoids major conflicts on the calendar, needing a cue to sequence milestones logically or include a buffer day.",
        yes: "Blocks fixed commitments first, places every project stage into realistic open windows, and protects a final buffer.",
      },
    },
  },

  "aivo.executive-function.9.name-the-strategy-used": {
    materials:
      "memory-strategy reference deck (chunking, mnemonics, spaced review, visual mapping), course flashcards, and strategy tag sheet",
    stimulus:
      "Deliberate Memory Strategy Toolkit (Grade 9 Courses)\n• Chunking: Grouping long strings or lists into 3–4 meaningful clusters (e.g., sorting 12 Biology organelles into Energy, Packaging, and Boundary teams).\n• Mnemonic Cue: Creating a vivid phrase, acronym, or visual image linking ordered items (e.g., taxonomy order phrase or trig-ratio cue).\n• Spaced Review: Revisiting flashcards across increasing gaps (Day 1 → Day 3 → Day 6) instead of one long cram block.\n• Reflection Prompt: 'Which strategy did I apply here, and why did it match this content?'",
    teach:
      "High-school courses ask you to hold far more vocabulary, formulas, and historical sequences than working memory can juggle all at once. Applying a memory strategy helps you retain content, and *naming* the strategy you used makes it portable to your next class. When you group twelve cell organelles by shared function, recognize that you used chunking; when you invent a vivid phrase for an ordered list, name it as a mnemonic; when you review Spanish verbs briefly on Monday, Wednesday, and Saturday, label it spaced review. Knowing your tools by name lets you pull the right one deliberately whenever a new unit starts.",
    guided: {
      prompt:
        "To remember nine causes of World War I for a quiz, Theo groups them into three labeled clusters—Alliances, Arms Buildup, and Regional Crises—with three facts inside each cluster. Using the toolkit, which strategy did Theo apply?",
      choices: [
        "Spaced review distributed evenly across multiple days",
        "Chunking by grouping facts into meaningful clusters",
        "Rote word-for-word repetition inside a single evening",
      ],
      correct: 1,
      hint: "Look at the toolkit definition for shrinking a large list into three or four organized groups.",
    },
    practice: {
      prompt:
        "Nadia wants to retain 20 Chemistry element symbols for a Friday quiz. She reviews them for 10 minutes Monday, 10 minutes Wednesday, and 10 minutes Thursday—focusing extra turns on the symbols she missed earlier. Which strategy should she log on her study reflection?",
      choices: [
        "Visual chunking of symbols sorted by alphabetical length",
        "Acronym mnemonic linking every single element symbol into one long sentence",
        "Spaced review distributed across three short study sessions",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student's concrete study action to the exact named memory strategy it uses.",
      pairs: [
        [
          "Sorting 15 literary devices into Sound, Comparison, and Structure groups",
          "Chunking",
        ],
        [
          "Using 'King Henry Died By Drinking Chocolate Milk' for metric prefixes",
          "Mnemonic cue",
        ],
        [
          "Quizzing Spanish irregular verbs on Day 1, Day 3, and Day 6",
          "Spaced review",
        ],
        [
          "Linking the word 'mitochondria' to a sketch of a tiny city power plant",
          "Mnemonic cue",
        ],
      ],
    },
    check: {
      prompt:
        "Why does naming the memory strategy you used—instead of just studying on autopilot—help across different high-school courses?",
      choices: [
        "Knowing which method fit a content type lets you reuse it deliberately in new classes",
        "Teachers routinely award full exam credit simply for listing a strategy name atop an answer sheet",
        "Naming one memory technique means you will never need another study strategy across high school",
      ],
      correct: 0,
    },
    reteach:
      "Think of memory strategies like specialized wrench sizes in a bike kit: grabbing one by accident might work once, yet knowing its name lets you reach straight for it next time. After any ten-minute study session, pause for five seconds and finish one sentence—aloud, in writing, or via AAC: 'I used [strategy name] because this material is [a long list / an ordered sequence / vocabulary I need next week].' Pairing chunking with messy lists, mnemonics with strict sequences, and spaced review with long-term vocabulary builds a deliberate toolkit you can trust.",
    transfer: {
      setting: "First-aid certification prep",
      prompt:
        "While training as a summer camp counselor-in-training, Leo learns a 5-step scene-safety sequence using a five-word acronym phrase and also tests himself on the steps twice a week for three weeks. Which two strategies did Leo deliberately combine?",
      choices: [
        "Color highlighting handbook lines and single-night cramming",
        "Chunking the safety rules alphabetically and copying word for word",
        "A mnemonic cue for the sequence order plus spaced review for retention",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For an Algebra and Biology exam week, Cora organizes 12 quadratic vocabulary terms into three categories (Graph Features, Equation Forms, Solution Types) and creates an acronym to remember the ordered stages of mitosis (PMAT). Which reflection accurately names both strategies and their fit?",
      choices: [
        "She used spaced review for the Algebra terms and silent rereading for mitosis because both required essays",
        "She used chunking to group Algebra terms by meaning and a mnemonic cue to hold mitosis in order",
        "She used a mnemonic cue for Algebra groups and chunking for mitosis because both rely on copying notes verbatim",
      ],
      correct: 1,
      rubric: {
        what: "applying memory strategies to course content and accurately naming which strategy matched each learning demand",
        notYet:
          "Uses passive rereading or mislabels the memory technique used on the course material.",
        partly:
          "Applies a helpful memory technique to course content, needing a cue to name the strategy or explain why it fit.",
        yes: "Applies appropriate memory strategies (chunking, mnemonics, spaced review) and accurately names each strategy and its role.",
      },
    },
  },

  "aivo.executive-function.9.port-to-new-term": {
    materials:
      "end-of-term system audit card, new-semester class schedule, binder tabs or cloud folder template, and Week 1 setup checklist",
    stimulus:
      "Semester 2 Schedule Transition Packet (Week 1 Rebuild Checklist)\n• Term 1 System That Worked: 1 color-coded folder per class + Sunday 10-minute backpack reset + Cloud 'Turn-In' folder.\n• Term 2 Changes: Art & Health ended → Biology Lab (heavy paper handouts) & Coding (all digital Git/code files) added.\n• Week 1 Porting Rule:\n  1. Archive finished Term 1 files/papers (never mix old and new).\n  2. Carry over routines that worked last term.\n  3. Adapt containers for brand-new course formats by Friday of Week 1.",
    teach:
      "Even a well-built organization system breaks down silently during the first week of a new semester if you cram new handouts into last term's folders or wait until midterms to set up digital directories. Porting your system means doing a crisp Week 1 rebuild: archive finished courses so old papers stop cluttering daily searches, carry over the exact habits that already ran smoothly, and customize new containers for courses with different formats—like a lab-sheet binder section for Biology and a clean cloud directory for Coding. Rebuilding during Week 1 while workloads are light protects your energy all semester.",
    guided: {
      prompt:
        "Using the Semester 2 Schedule Transition Packet, Art and Health just ended while Biology Lab (paper-heavy) and Coding (all digital) began. Which Week 1 rebuild follows the porting rule cleanly?",
      choices: [
        "Archive Art/Health, keep color folders & Sunday reset, add a Biology tab and Coding cloud folder",
        "Leave Art and Health papers in the backpack and tuck Biology lab sheets behind them",
        "Discard the entire working Term 1 color-folder system and invent six brand-new untried routines during Week 1",
      ],
      correct: 0,
      hint: "Keep what worked in Term 1, archive finished classes, and match new containers to each new course's actual format.",
    },
    practice: {
      prompt:
        "At the start of Spring Term, Devon switches from an alternating A/B block schedule to six daily periods, and his World History teacher posts everything on an online portal instead of handing out packets. What should Devon do during Week 1?",
      choices: [
        "Print every single online webpage blindly so his paper binder stays just as thick as last semester",
        "Wait until after the first major unit exam to decide whether online class folders are worth organizing",
        "Archive Fall files, keep his planner habit, and create a digital World History folder with unit tabs",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each Week 1 term-transition step as Archiving Old Work, Carrying Over What Works, or Adapting to New Demands.",
      pairs: [
        [
          "Moving Fall Algebra notes into a labeled 'Term 1 Archive' box at home",
          "Archiving old work",
        ],
        [
          "Keeping the color-coded class labels that prevented missed hand-ins last term",
          "Carrying over what works",
        ],
        [
          "Adding a zippered supply pouch for a brand-new Geometry compass and protractor",
          "Adapting to new demands",
        ],
        [
          "Updating weekly calendar blocks when lunch and study hall move periods",
          "Adapting to new demands",
        ],
      ],
    },
    check: {
      prompt:
        "Why is rebuilding your organizing setup during Week 1 of a new term much easier than fixing it in Week 6?",
      choices: [
        "Because high-school teachers never hand out syllabi, reading lists, or portal links during Week 1",
        "Because Week 1 has fewer loose papers and files, letting you set clean homes before clutter builds",
        "Because well-built middle-school binders never require any changes once you begin ninth grade",
      ],
      correct: 1,
    },
    reteach:
      "Think of starting a new semester like resetting a workshop bench between projects: you clear finished parts into storage first, keep your favorite reliable tools within reach, and add only the holders your new build needs. Set aside thirty calm minutes during Week 1—at home, in study hall, or with a support coach—to move last term's papers into an archive box or cloud 'Archive' folder. Then check each new syllabus for how work is delivered (paper, digital, lab gear, or AAC/assistive templates) and build a dedicated home for every class before Week 2 starts.",
    transfer: {
      setting: "Switching to a summer internship schedule",
      prompt:
        "After school ends in June, Sofia starts a community library internship with Tuesday/Thursday shifts, digital shift logs, and a physical staff badge. Her school system used a Sunday night planner check and a door-hook lanyard spot. How should she port her system in Week 1?",
      choices: [
        "Leave her spring school textbooks inside her daily tote bag and rely purely on memory for shift times",
        "Abandon her Sunday evening planner check completely because summer internships never assign homework",
        "Archive school binders, put her badge on the door hook, and add shift logs to her Sunday check",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Midyear, Omar's IEP study period moves from Period 2 to Period 6, Ceramics ends, and Chemistry (weekly lab packets + safety goggles) begins. His Term 1 folder-per-class and daily checklist worked well. Which Week 1 rebuild applies term-porting effectively?",
      choices: [
        "Archive Ceramics, keep folders and checklist, add Chemistry lab/goggle spots, and move check to Period 6",
        "Keep Ceramics sketches inside his backpack and tuck Chemistry labs inside his math notebook",
        "Drop his daily checklist and wait until Quarter 3 midterm grades post to sort Chemistry gear",
      ],
      correct: 0,
      rubric: {
        what: "rebuilding a functional physical and digital organization system within Week 1 of a new term or schedule change",
        notYet:
          "Leaves finished-term clutter mixed into daily spaces or delays setting up containers for new classes.",
        partly:
          "Sets up containers for new classes, needing a cue to archive finished material or carry over effective routines.",
        yes: "Archives prior-term items, preserves effective routines, and adapts containers and check times to the new schedule in Week 1.",
      },
    },
  },

  "aivo.executive-function.9.self-started-study": {
    materials:
      "weekly study schedule card, phone/calendar reminder setup, starting-cue checklist, and sensory workspace prep card",
    stimulus:
      "Weekly Self-Initiated Study Plan — Mon–Thu Routine\n• Anchor Cue: 4:15 PM (Right after 20-min snack & decompression break)\n• Reminder Setup: 4:10 PM silent vibration chime + planner sticky note on desk\n• Pre-Decided First Action: Written the night before (e.g., 'Open Bio Ch. 4 flashcards — 15 cards', never vague 'Study')\n• Backup Trigger: If bus runs late, shift anchor automatically to '15 minutes after walking in the door'.",
    teach:
      "Waiting to 'feel motivated' or waiting for a parent or teacher to nudge you puts your afternoon on hold and creates unnecessary tension. Self-started study relies on external launch cues you design yourself—a predictable daily anchor like finishing a snack, a gentle phone or watch chime, and a tiny first step already written down so you never have to decide where to start in the moment. When your calendar tells you both *when* to begin and the *exact first action*, initiating study becomes an automatic transition rather than a willpower battle.",
    guided: {
      prompt:
        "Review the Weekly Self-Initiated Study Plan. Why does writing 'Open Bio Ch. 4 flashcards — 15 cards' the night before help a student start without outside reminders better than writing 'Study Biology'?",
      choices: [
        "Because index flashcards are the only memory method permitted in ninth-grade Biology classes",
        "Because naming a concrete starter action cuts decision fatigue the moment the 4:15 cue rings",
        "Because typing specific labels automatically guarantees all homework finishes within fifteen minutes",
      ],
      correct: 1,
      hint: "Think about what happens to working memory at 4:15 PM when a schedule lists a vague label versus an exact physical first action.",
    },
    practice: {
      prompt:
        "Luis wants to initiate his 5:00 PM Algebra study block independently without his older sister reminding him every afternoon. Right now his schedule just sits closed inside his backpack. Which system upgrade turns his plan into a real self-start cue?",
      choices: [
        "Set a 4:55 PM alarm with the exact first step and leave his Algebra folder open on his desk",
        "Ask his sister to knock on his bedroom door three times instead of once at 5:00 PM",
        "Keep his weekly schedule zipped inside his backpack and try harder to remember 5:00 PM mentally",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each habit into whether it supports independent self-started study or leaves initiation dependent on outside nudges or mood.",
      pairs: [
        [
          "Pairing a 4:30 PM vibration alert with an already-written 5-minute starter task",
          "Supports independent self-start",
        ],
        [
          "Waiting until a parent asks if homework is finished before opening the laptop",
          "Dependent on outside nudges",
        ],
        [
          "Pre-setting a backup trigger ('15 min after late bus') when the afternoon shifts",
          "Supports independent self-start",
        ],
        [
          "Telling yourself you will start studying whenever inspiration suddenly strikes",
          "Dependent on mood",
        ],
      ],
    },
    check: {
      prompt:
        "On Tuesday, a late band bus brings Carmen home at 4:35 PM—twenty minutes past her 4:15 PM study alarm. Using the backup-trigger design from the plan, what should Carmen do?",
      choices: [
        "Cancel studying for the whole evening because the original 4:15 PM start window already passed",
        "Skip her snack and decompression completely so she forces work to begin at 4:36 PM while exhausted",
        "Take a brief 15-minute snack reset and start her pre-written first step at 4:50 PM using her backup trigger",
      ],
      correct: 2,
    },
    reteach:
      "Think of self-starting like setting an alarm for a flight instead of hoping you wake up on time—good external cues are a strength, not a crutch. Build a three-part launch sequence on your weekly schedule: (1) an anchor event you already do every day (like finishing a snack or closing a club chat), (2) a gentle visual or vibrating prompt (phone chime, smart-watch tap, or desk card), and (3) a tiny two-minute opening move written ahead of time. If one afternoon runs late, your backup cue catches you calmly so one delay never wipes out the week.",
    transfer: {
      setting: "Independent music rehearsal routine",
      prompt:
        "Amir wants to practice acoustic guitar four evenings a week for a spring talent showcase without waiting for his instructor to text reminders. Which weekly launch setup makes starting reliable?",
      choices: [
        "Keep the guitar on a stand, set a 6:00 PM chime, and pin one warm-up chord sequence on his phone",
        "Store the guitar latched inside a closet case and wait to practice whenever an evening opens up freely",
        "Ask his private guitar instructor to phone him every Monday, Tuesday, Thursday, and Saturday right after dinner",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Maya notices she starts her Monday–Thursday study sessions smoothly whenever someone says 'time to begin,' yet drifts past 6:00 PM whenever she is home alone. She wants a self-reliant routine built on her weekly planner. Which setup best fixes the gap?",
      choices: [
        "Write 'Finish all schoolwork' across Monday's planner box and wait for evening motivation to show up",
        "Anchor study after her snack, set a silent chime, and pre-write one first step plus a late-bus rule",
        "Block one continuous 3-hour study stretch starting at 8:00 PM with no cues so bedtime forces her to start",
      ],
      correct: 1,
      rubric: {
        what: "building self-directed environmental cues, reminders, and concrete opening actions to initiate scheduled study independently",
        notYet:
          "Relies on willpower alone, vague labels like 'study,' or outside prompts from adults to get started.",
        partly:
          "Sets a weekly study time or reminder, needing a cue to add a concrete first step or late-day backup trigger.",
        yes: "Combines a weekly anchor, accessible reminder cue, pre-written starter action, and backup rule to initiate study independently.",
      },
    },
  },

  "aivo.executive-function.9.sequence-week-deadlines": {
    materials:
      "Monday–Friday capacity planner, assignment duration estimates, due-date matrix, and color-coded task strips",
    stimulus:
      "Week of Nov 9 — Same-Week Deadlines & Daily Open Capacity\n• Daily Homework Windows: Mon 90 min | Tue 45 min (Band) | Wed 90 min | Thu 75 min | Fri 0 min before 1 PM due time\n• Assigned Tasks (230 min total):\n  - Task A: Algebra Problem Set (40 min) — Due Tue 8:00 AM\n  - Task B: English Close-Reading Response (60 min) — Due Wed 3:00 PM\n  - Task C: Biology Lab Write-Up (80 min) — Due Thu 3:00 PM\n  - Task D: Spanish Cultural Slide Deck (50 min) — Due Fri 1:00 PM",
    teach:
      "When four assignments land in the same school week, tackling them in random order—or saving an 80-minute lab report for a night with only 45 open minutes—guarantees an unnecessary crunch. Sequencing same-week deadlines starts with two facts: exact due times and each day's true open capacity around rehearsals, therapy, or shifts. Place earliest deadlines first, split multi-step tasks across two nights whenever one evening is tight, and verify that every day's planned minutes stay slightly below capacity so you keep breathing room for breaks.",
    guided: {
      prompt:
        "Inspect the Week of Nov 9 Deadlines & Daily Capacity chart (Mon 90, Tue 45, Wed 90, Thu 75). Which Monday–Tuesday pairing respects both deadlines and Tuesday's 45-minute band-night limit?",
      choices: [
        "Mon: Task D (50 min) + Task C part 1 (40 min); Tue: Task A after 8:00 AM passed",
        "Mon: Task A (40 min) alone with 50 min unused; Tue: all 60 minutes of Task B inside a 45-min cap",
        "Mon: Task A (40 min) + 40 min of Task B; Tue: final 20 min of Task B + 20 min of Task C",
      ],
      correct: 2,
      hint: "Task A must finish Monday night, and starting Task B on Monday prevents overflowing Tuesday's 45-minute cap.",
    },
    practice: {
      prompt:
        "Continuing the Week of Nov 9 chart, after finishing Task A and Task B plus 20 minutes of Task C by Tuesday night, 60 minutes remain on Task C (due Thu 3 PM) and 50 minutes on Task D (due Fri 1 PM). Wednesday has 90 min and Thursday has 75 min. Which Wed–Thu sequence fits cleanly?",
      choices: [
        "Wed: all 50 min of Task D + 30 min of Task C; Thu afternoon: final 30 min of Task C after 3:00 PM",
        "Wed: final 60 min of Task C + 20 min of Task D; Thu: final 30 min of Task D + 15 min check",
        "Wed: take the evening totally off to rest; Thu: squeeze 60 min of Task C and 50 min of Task D into 75 min",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each same-week scheduling conflict to the sequencing move that resolves it.",
      pairs: [
        [
          "An 80-minute lab is due Thursday, yet Wednesday only has 45 open minutes",
          "Split the lab across Tuesday and Wednesday so neither night overflows",
        ],
        [
          "Two tasks are both due Friday, one at 8:00 AM and one at 3:00 PM",
          "Finish the 8:00 AM submission by Thursday evening with no morning gamble",
        ],
        [
          "Monday has 90 free minutes while Tuesday has a late clinic visit",
          "Front-load heavier drafting onto Monday and reserve Tuesday for short edits",
        ],
        [
          "All four assignments total 230 minutes across 300 open weekly minutes",
          "Leave 10–15 minutes of buffer per night for setup, breaks, and tech glitches",
        ],
      ],
    },
    check: {
      prompt:
        "Why must you check *daily open capacity* alongside *due dates* when sequencing multiple deadlines in one week?",
      choices: [
        "Because a night with clubs or family obligations may be too short to finish a large task even if it is due the next day",
        "Because checking daily capacity allows you to ignore early-week due dates whenever Friday looks busy",
        "Because sequencing tasks by alphabetical course name always distributes homework evenly across nights",
      ],
      correct: 0,
    },
    reteach:
      "Think of a busy school week like pouring water into five cups of different sizes—Monday might be a tall 90-minute cup, while Tuesday is a small 45-minute cup. First write down every assignment's due day, exact due hour, and realistic minute estimate. Next, place work for tomorrow's deadline first, and whenever a task is taller than the cup right before its due date, pour its first half into an earlier taller cup. Checking that each day's total minutes sit comfortably beneath its limit keeps every deadline met without late-night scrambling.",
    transfer: {
      setting: "Student newspaper publication week",
      prompt:
        "During publication week, Tess has 60 open minutes Monday, 30 Tuesday, and 60 Wednesday. She owes a 45-min interview edit (due Tue 4 PM), a 35-min photo caption set (due Wed 4 PM), and a 40-min layout proof (due Thu 9 AM). Which sequence meets every deadline within capacity?",
      choices: [
        "Mon: layout proof (40 min) first; Tue: interview edit (45 min) inside 30 min; Wed: caption set (35 min)",
        "Mon: interview edit (45 min) + 10 min captions; Tue: 25 min captions; Wed: 40 min proof + buffer",
        "Mon: caption set (35 min); Tue: layout proof (30 min); Wed: interview edit (45 min) a full day past due",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student has Mon 60 min, Tue 90 min, and Wed 45 min available. Deadlines: History summary (30 min, due Tue 8 AM), Geometry set (50 min, due Wed 8 AM), and English paragraph (60 min, due Thu 8 AM). Which day-by-day plan meets all three deadlines inside every daily limit?",
      choices: [
        "Mon: full English paragraph (60 min); Tue: History (30 min) past deadline + Geometry (50 min); Wed: open",
        "Mon: History (30 min) alone; Tue: Geometry (50 min) alone; Wed: all 60 min of English packed inside 45 min",
        "Mon: History (30) + 25 Geometry; Tue: 25 Geometry + 45 English; Wed: 15 English + 15 review",
      ],
      correct: 2,
      rubric: {
        what: "sequencing multiple same-week assignments day by day using exact due dates, task durations, and daily capacity limits",
        notYet:
          "Schedules tasks past their due times or packs more minutes onto a night than the available window holds.",
        partly:
          "Respects due dates across the week, needing a prompt to split a large task across days to stay inside daily capacity.",
        yes: "Sequences every task before its exact due time, splits longer work across open days, and keeps each day within capacity.",
      },
    },
  },

  "aivo.executive-function.9.set-up-planning-tool": {
    materials:
      "paper weekly planner, digital calendar/task app, sample Biology syllabus, and reminder/accessibility settings checklist",
    stimulus:
      "Grade 9 Honors Biology — Course Workload Profile\n• Recurring Weekly Routine: Reading notes due every Tuesday; Lab pre-read due every Thursday.\n• Irregular Major Events: 3 Unit Exams (dates listed on syllabus) + 1 Semester Research Poster.\n• Access Preferences to Match: Needs visual due-date view + audio/vibration reminder 2 days before exams + switch- or keyboard-friendly entry.\n• Tool Fit Options: Paper Weekly Spread | Digital Calendar + Task List | Hybrid (Wall Month Grid + Phone Alerts).",
    teach:
      "A planning tool only works when it is configured around the real rhythm of your course and the way your brain processes information—not because someone else likes that brand of notebook or app. Start by reading one course syllabus to list its recurring weekly tasks, major irregular exam dates, and submission portals. Next, pick a format you will actually open daily (paper spread, accessible digital calendar, or a hybrid) and set up repeating entries, pre-exam reminders, and clear labels. Testing your setup on one course first keeps configuration manageable before you expand it across your whole schedule.",
    guided: {
      prompt:
        "Using the Grade 9 Honors Biology Course Workload Profile, which setup configures a digital calendar and task app accurately for this course's real workload?",
      choices: [
        "Set repeating Tue/Thu prep tasks, enter all 3 syllabus exams upfront, and turn on 2-day alerts",
        "Wait until the evening before each quiz to type entries so the digital calendar stays mostly blank",
        "Paste the entire 4-page syllabus text into one Monday memo note with zero due dates or reminders",
      ],
      correct: 0,
      hint: "Configure both the recurring weekly rhythm and the major syllabus dates, plus the reminder style listed in the profile.",
    },
    practice: {
      prompt:
        "Owen prefers a paper weekly planner because phone notifications distract him, yet his English teacher posts multi-week essay milestones online. How should Owen configure his paper planner for English?",
      choices: [
        "Switch entirely to a distracting phone app he dislikes solely because essays are posted online",
        "Reserve one daily English row, log milestones on the month tab, and add a Sunday portal check",
        "Jot upcoming essay steps on loose sticky notes taped inside his locker door instead of his planner",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each course workload demand to the specific planning-tool configuration feature that handles it cleanly.",
      pairs: [
        [
          "Lab pre-reads assigned every Thursday all semester",
          "Set a recurring weekly task or standing Thursday slot",
        ],
        [
          "Unit exams announced on Day 1 for Oct 14, Nov 18, and Dec 12",
          "Enter all exam dates upfront with 3-day prep reminders",
        ],
        [
          "Tendency to overlook screen alerts when headphones are off",
          "Enable vibration cues paired with a visible home-screen widget",
        ],
        [
          "Need to distinguish Algebra from Biology at a quick glance",
          "Assign one consistent color or short subject tag per course",
        ],
      ],
    },
    check: {
      prompt:
        "Why is configuring a planning tool around one course's actual syllabus smarter than downloading a complicated template with twenty empty trackers?",
      choices: [
        "Because most high-school courses only assign work during the opening three weeks of any semester",
        "Because complex planner templates are restricted by school districts under student privacy rules",
        "Because matching fields to real due patterns keeps setup clear and easy to maintain",
      ],
      correct: 2,
    },
    reteach:
      "A great planner feels like a custom dashboard for your actual classes rather than a chore sheet full of unused boxes. Pick one course—say Algebra or Biology—and pull up its syllabus. Spend ten minutes entering three things into your chosen tool (paper book, phone calendar, screen-reader-friendly task app, or color wall chart): recurring weekly habits, fixed big test dates, and one reminder lead-time that gives you calm warning before due dates. Once that single-course setup runs smoothly for two weeks, clone the exact same pattern to your remaining classes.",
    transfer: {
      setting: "After-school community youth orchestra",
      prompt:
        "Jada joins a city youth orchestra with recurring Wednesday sectionals, Friday bowing-mark checks, and three seasonal concert dates published in September. She uses an accessible digital task app with voice entry. How should she configure her app for orchestra?",
      choices: [
        "Add an 'Orchestra' tag with repeating Wed/Fri cues, all 3 concert dates, and 1-week prep alerts",
        "Enter only the December winter concert and rely on late group texts before each Wednesday sectional",
        "Open a brand-new untagged blank note each rehearsal without recording any dates or recurring alerts",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For 9th-grade Algebra, homework sets are due every Monday and Thursday online, quick quizzes occur every other Friday, and two cumulative midterms sit on the syllabus. You need clear visual separation and gentle lead-time reminders without sensory clutter. Which setup fits the course best?",
      choices: [
        "Switch on hourly pop-up notifications all week long without naming which Algebra task is upcoming",
        "Set an 'Algebra' tag with Mon/Thu homework slots, biweekly quiz cues, and 3-day midterm alerts",
        "Carry one unlabeled spiral notebook and jot Algebra homework only when you recall it at the bell",
      ],
      correct: 1,
      rubric: {
        what: "selecting an accessible planning tool and configuring recurring tasks, fixed milestones, and matched reminders for one course",
        notYet:
          "Leaves the tool unconfigured, omits recurring or major syllabus dates, or picks settings that clash with personal access needs.",
        partly:
          "Enters some upcoming due dates into a chosen tool, needing a prompt to add recurring patterns or lead-time reminders.",
        yes: "Selects a personal-fit tool and configures course tags, recurring deadlines, syllabus exam dates, and accessible reminders.",
      },
    },
  },

  // ===========================================================================
  // GRADE 10 EXECUTIVE FUNCTION (13 skills)
  // Key balance target: { 0: 22, 1: 21, 2: 22 }
  // ===========================================================================

  "aivo.executive-function.10.add-middle-options": {
    materials:
      "spectrum-of-options graphic sheet, decision reframing cards, sample assignment rubric, and voice, text, or AAC brainstorming pad",
    stimulus:
      "Either-Or Trap Reframe Sheet — 10th-Grade World History Slide Deck\n• Extreme A (All-Out Overload): Stay awake past 2:00 AM animating custom maps and bonus graphics on every slide.\n• Extreme B (Total Shutdown): Turn in nothing tomorrow morning and absorb a zero.\n• Middle Option 1: Deliver all 6 required content slides with clean plain layouts tonight and skip optional animations.\n• Middle Option 2: Submit the completed 6-slide outline tomorrow and request a 1-day extended-time check-in under an approved IEP/504 plan or teacher grace policy.\n• Middle Option 3: Record brief voice/AAC narration for the finished slides and ask if minor formatting can be finalized during advisory.",
    teach:
      "Under stress, executive networks narrow choices down to harsh extremes: either finish something flawlessly at midnight or abandon it completely. Spotting either-or thinking in your own head—marked by rigid words like 'always,' 'never,' or 'all or nothing'—creates a pause where cognitive flexibility can step in. Before choosing between two extremes, draw a quick spectrum line and generate at least two realistic middle options that protect both your core obligation and your well-being. Finding workable middle ground turns high-stakes deadlocks into manageable next steps.",
    guided: {
      prompt:
        "Review the Either-Or Trap Reframe Sheet. At 9:30 PM, Nadia feels forced to either stay up until 2:00 AM animating bonus maps or turn in nothing at all. Which pair adds two workable middle options between those extremes?",
      choices: [
        "Decide to stay awake until 3:00 AM, or ask a classmate to rebuild the deck",
        "Submit the 6 required slides without animations, or email tonight for an approved 1-day extension",
        "Delete every finished slide so the deck stays spotless, or stop participating in World History class",
      ],
      correct: 1,
      hint: "Look for two practical paths that sit between burnout perfectionism and giving up completely.",
    },
    practice: {
      prompt:
        "Darius missed two days of Chemistry with a migraine and thinks: 'Either I master the entire missed chapter tonight or I should skip tomorrow's lab completely.' Which choice names two concrete middle options?",
      choices: [
        "Stay awake reading the entire missed chapter until dawn, or skip Chemistry class all week long",
        "Guess blindly on every lab measurement tomorrow, or copy a partner's complete lab notebook afterward",
        "Read the lab safety summary tonight and pair on data logging while booking a brief catch-up Thursday",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each decision statement into either rigid either-or thinking or a constructive middle option.",
      pairs: [
        [
          "'If I cannot practice violin for a full hour, practicing at all is pointless.'",
          "Rigid either-or thinking",
        ],
        [
          "'I can run one focused 15-minute scale warm-up tonight and do the full run-through Thursday.'",
          "Constructive middle option",
        ],
        [
          "'Either our club rents a professional lighting rig or we cancel the poetry night.'",
          "Rigid either-or thinking",
        ],
        [
          "'We can borrow school stage lamps or host an acoustic afternoon reading in the library courtyard.'",
          "Constructive middle option",
        ],
      ],
    },
    check: {
      prompt:
        "Why is generating at least TWO middle options—rather than stopping at one—valuable when breaking out of either-or thinking?",
      choices: [
        "Having two distinct paths lets you weigh trade-offs and keeps a backup ready if one falls through",
        "High-school teachers require every minor schedule decision to include four written essays",
        "Listing middle options means you never need to satisfy core project rules or deadlines",
      ],
      correct: 0,
    },
    reteach:
      "When your mind serves up a harsh 'either X or Y' choice, treat those two words as a gentle signal flare to widen the lens. Write or speak Extreme A on the left edge of a page and Extreme B on the right edge, leaving a wide blank space in the center. Ask yourself: 'What is a scaled-back version that hits the essentials?' and 'Who could I consult—a teacher, coach, or peer—for a partial-step or flexible-format path?' Filling that center space with two realistic possibilities lowers stress immediately and puts you back in charge of the choice.",
    transfer: {
      setting: "Part-time weekend café shift",
      prompt:
        "During exam week, Mei feels trapped between two extremes: 'Either I work every scheduled weekend hour and miss Biology review, or I quit my café job today.' Which pair gives Mei two sensible middle options?",
      choices: [
        "Skip her scheduled weekend café shifts without calling the manager, or miss her Biology final exam entirely",
        "Swap Sunday's shift with a coworker while working Saturday, or request lighter exam-week hours ahead of time",
        "Volunteer for double shifts both Saturday and Sunday, or resign via a terse text five minutes before opening",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Toby's robotics team lost their 3D printer access three days before a showcase. Toby tells the group: 'Either we pay $180 out of pocket for overnight commercial printing or we withdraw from the competition.' Which response spots the either-or trap and supplies two workable middle options?",
      choices: [
        "Agree that paying $180 out of pocket is the only loyal move because withdrawing hurts the entire season",
        "Vote to withdraw immediately so nobody feels pressured about fabricating any hardware parts this week",
        "Name the extreme frame and propose workshop aluminum fabrication or a CAD model with a cardboard prototype",
      ],
      correct: 2,
      rubric: {
        what: "recognizing personal either-or thinking in a high-stakes choice and generating at least two viable middle options",
        notYet:
          "Stays locked inside the two original extremes or offers unrealistic options that break core commitments.",
        partly:
          "Names the either-or pattern and suggests one middle path, needing a cue to generate a second distinct alternative.",
        yes: "Spots either-or framing explicitly and creates at least two practical, balanced middle options between the extremes.",
      },
    },
  },

  "aivo.executive-function.10.ask-targeted-feedback": {
    materials:
      "draft assignment with rubric checklist, targeted feedback stem cards, comment sticky notes, and email/AAC message template",
    stimulus:
      "10th-Grade Chemistry Lab Draft — Self-Review & Rubric Check\n• Rubric Criterion 1 (Procedure): Step-by-step replicable — Self-check: Solid (all volumes/temps listed).\n• Rubric Criterion 2 (Graphing): Labeled axes with correct SI units — Self-check: Unsure whether concentration belongs on x-axis or y-axis.\n• Rubric Criterion 3 (Error Analysis): Connect 1 experimental error directly to data direction — Self-check: Weak (currently just says 'human error').\n• Vague Ask: 'Is my lab report good?' → Too broad for actionable advice.\n• Targeted Ask: Names exact section + specific criterion uncertainty.",
    teach:
      "Asking a teacher or peer 'Is my draft good?' usually brings back polite generalities like 'Looks fine, check your spelling' that miss the exact spots holding your grade back. Targeted feedback starts with your own quick rubric scan to pinpoint one or two known weak points or uncertainties. Then frame a concrete question—spoken, emailed, written in a margin comment, or sent via AAC—that directs your reviewer's eyes straight to that paragraph, graph, or argument. Specific questions respect everyone's time and turn brief office hours into high-impact revisions.",
    guided: {
      prompt:
        "Using the 10th-Grade Chemistry Lab Self-Review, which question directs the teacher's feedback directly to the student's real uncertainties?",
      choices: [
        "Does my error analysis explain how spilled solution lowered rate, and are my graph axes correct?",
        "Could you read my whole five-page lab report from the cover page to the end and tell me if it looks like an A?",
        "Did I select a sharp enough cover font and title border on the first page of my Chemistry lab report?",
      ],
      correct: 0,
      hint: "Target Criteria 2 and 3 from the self-review—the graph axes and the vague 'human error' explanation.",
    },
    practice: {
      prompt:
        "Before turning in a 10th-grade English literary analysis essay, Sam feels confident about his thesis yet suspects his third body paragraph summarizes plot instead of analyzing symbolism. Which peer-review request gets the most useful critique?",
      choices: [
        "Tell me whether you enjoyed reading this short story earlier in the semester in class",
        "In paragraph three, do I explain how storm imagery supports my claim, or do I slide into summary?",
        "Read the entire draft quietly and jot one encouraging phrase at the bottom if it seems ready to submit",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each student feedback request into either a targeted question tied to a known weak point or a vague ask that leaves reviewers guessing.",
      pairs: [
        [
          "'Does my second counterargument cite evidence strongly enough, or does it sound one-sided?'",
          "Targeted feedback request",
        ],
        [
          "'Can you glance at this project and let me know if it is okay?'",
          "Vague feedback request",
        ],
        [
          "'In Step 4 of my Geometry proof, is SAS justified directly from the given parallel lines?'",
          "Targeted feedback request",
        ],
        [
          "'Please fix anything in my slide deck that looks off to you.'",
          "Vague feedback request",
        ],
      ],
    },
    check: {
      prompt:
        "Why does pairing your feedback request with a quick rubric self-check improve the quality of advice you receive?",
      choices: [
        "Because reviewers generally decline to read student drafts unless zero spelling errors remain",
        "Because attaching a rubric checklist guarantees your teacher will rewrite weak paragraphs for you",
        "Because naming your exact uncertainty guides the reviewer straight to the highest-impact fix",
      ],
      correct: 2,
    },
    reteach:
      "Think of asking for feedback like bringing a bicycle into a repair shop: saying 'check the whole bike' takes forever, while saying 'the rear gear clicks when shifting into third' gets an immediate fix. Before messaging a teacher or swapping drafts with a classmate, spend three minutes comparing your work against the rubric and circle one spot where you feel uncertain. Use this three-part sentence frame (spoken, typed, or on AAC): 'I already checked [strong part]. In [exact section], I am trying to meet [rubric item]—does [specific detail] work clearly?'",
    transfer: {
      setting: "Summer youth-internship résumé check",
      prompt:
        "Maya is applying for a neighborhood museum summer internship. Her résumé lists her school robotics club and weekend tutoring, yet she is unsure whether her bullet verbs sound concrete enough for museum visitors. What should she ask her career counselor?",
      choices: [
        "Do my tutoring and robotics verbs show guest communication clearly, or should two be sharper?",
        "Does this résumé look strong enough overall to land a summer job somewhere in town?",
        "Should I adjust my résumé margins from one inch to three-quarters before printing?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a 10th-grade World History research brief, Jordan knows his bibliography follows Chicago format accurately, yet he doubts whether his conclusion connects his 1920s labor evidence back to his thesis without introducing brand-new facts. Which teacher email gets precise feedback?",
      choices: [
        "Hi Ms. Park, attached is my full history brief—could you tell me whether it looks decent before Friday?",
        "Hi Ms. Park, my citations are set; does my conclusion tie 1920s labor evidence back to my thesis?",
        "Hi Ms. Park, could you proofread every comma across my bibliography and rewrite my conclusion paragraph?",
      ],
      correct: 1,
      rubric: {
        what: "formulating specific feedback requests anchored to known rubric weak points rather than general approval",
        notYet:
          "Asks broad yes-or-no questions ('Is it good?') or focuses solely on minor formatting instead of known rubric gaps.",
        partly:
          "Points to a general section of the draft, needing a prompt to state the exact criterion or uncertainty to evaluate.",
        yes: "Names the exact draft location and rubric uncertainty clearly, enabling immediate, targeted reviewer feedback.",
      },
    },
  },

  "aivo.executive-function.10.calibrate-confidence": {
    materials:
      "confidence-rating quiz sheet (H/M/L boxes), graded answer key, 3x2 calibration tally grid, and study-priority card",
    stimulus:
      "10th-Grade World History Practice Quiz — Confidence vs. Result Calibration Grid\n• High Confidence (5 items marked H): 3 Correct | 2 Missed → Both misses were on 1919 Treaty Clauses (Overconfident Blind Spot!)\n• Medium Confidence (3 items marked M): 3 Correct | 0 Missed → All 3 were Map & Chronology items (Stronger than felt!)\n• Low Confidence (2 items marked L): 0 Correct | 2 Missed → Both were on Economic Causes (Accurately Flagged Gap!)\n• Total Score: 6 / 10 | Calibration Insight: Overconfident misses need immediate re-checking first because they feel 'already known.'",
    teach:
      "Knowing an answer is one skill; knowing *whether* you truly know it is metacognitive calibration. When you mark each practice-test answer as High, Medium, or Low confidence before checking the key, you gather objective evidence about how reliable your gut feeling actually is. Comparing those marks against results reveals three vital zones: accurately flagged low-confidence gaps, hidden strengths where medium confidence scored 100%, and dangerous overconfident misses where you felt sure yet picked a trap. Fixing overconfident blind spots first stops you from skipping topics you mistakenly assumed were mastered.",
    guided: {
      prompt:
        "Inspect the World History Confidence vs. Result Calibration Grid (High: 3 right/2 wrong; Medium: 3 right/0 wrong; Low: 0 right/2 wrong). Which insight guides the highest-priority review step?",
      choices: [
        "Skip reviewing Treaty Clauses because marking them High Confidence proves they are set",
        "Spend the entire next review block redoing Map & Chronology since those items were marked Medium",
        "Review the 2 overconfident Treaty misses first alongside the 2 flagged Economic Causes gaps",
      ],
      correct: 2,
      hint: "Look closely at where confidence and evidence clashed—high confidence paired with missed answers exposes a blind spot.",
    },
    practice: {
      prompt:
        "On a 12-question Algebra II practice test, Priya marked 6 answers High Confidence (all 6 correct), 4 Medium Confidence (4 correct), and 2 Low Confidence (both missed, on synthetic division). What does her calibration table tell her?",
      choices: [
        "Her sureness matches accuracy well, so she can trust strong units and target synthetic division",
        "She is heavily overconfident across the entire unit and must re-read every chapter from page one",
        "She should downgrade every High Confidence rating to Low next time even when checks verify cleanly",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each confidence-versus-outcome quadrant on a calibrated quiz log to what it reveals about a student's judgment.",
      pairs: [
        [
          "Marked High Confidence, answer turned out incorrect",
          "Overconfident blind spot — inspect why a trap felt right",
        ],
        [
          "Marked Low Confidence, answer turned out incorrect",
          "Well-calibrated gap — knew material still needed study",
        ],
        [
          "Marked Low Confidence, answer turned out correct across several items",
          "Underconfidence — trust evidence and check lucky guesses vs real skill",
        ],
        [
          "Marked High Confidence, answer turned out correct consistently",
          "Well-calibrated mastery — keep in light spaced review only",
        ],
      ],
    },
    check: {
      prompt:
        "Why are High-Confidence misses often riskier before a real exam than Low-Confidence misses?",
      choices: [
        "Because High-Confidence misses automatically carry triple point penalties on standardized tests",
        "Because false certainty tricks you into skipping review unless calibration exposes the blind spot",
        "Because Low-Confidence misses are impossible to fix once a practice check has been scored",
      ],
      correct: 1,
    },
    reteach:
      "Calibration turns gut feelings into testable predictions—just like a weather forecaster checking whether '90% chance of rain' actually brought storms. As you finish each practice question, drop a tiny H, M, or L beside the number (using pencil, keyboard tag, or switch checkbox) BEFORE looking at the answer key. After grading, sort your results into a simple 2-column tally: Where did my certainty match the proof, and where did it surprise me? Investigating the surprises—especially High-Confidence misses—sharpens both your content knowledge and your judgment under exam conditions.",
    transfer: {
      setting: "Chemistry lab practical self-check",
      prompt:
        "Before a Chemistry lab practical, Andre rates his confidence on 8 safety and equipment-reading steps. After his partner checks him against the official protocol, both items he missed (meniscus eye-level reading and fume-hood sash height) had been rated High Confidence. What should Andre adjust before tomorrow's practical?",
      choices: [
        "Practice only the 6 steps he already performed accurately so he builds extra speed",
        "Stop marking confidence ratings altogether because noticing overconfidence felt uncomfortable",
        "Run deliberate step-by-step checks on meniscus reading and sash height since his gut sense missed both rules",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a 10-item Spanish grammar pre-test, Maya marks 4 items High Confidence (2 correct, 2 missed on ser vs. estar), 4 Medium Confidence (4 correct on preterite endings), and 2 Low Confidence (1 correct, 1 missed on indirect pronouns). Which study decision reflects calibrated judgment?",
      choices: [
        "Fix the ser vs. estar blind spot first, review indirect pronouns, and do light preterite upkeep",
        "Spend 90% of study time drilling preterite endings since Medium felt shaky, skipping ser/estar",
        "Assume her 7/10 score proves every grammar rule is set and sit the exam with zero review",
      ],
      correct: 0,
      rubric: {
        what: "tracking pre-grading confidence ratings against actual results to identify overconfident blind spots and calibrated study priorities",
        notYet:
          "Ignores the mismatch between high confidence and missed answers, or bases study choices on feelings rather than the table.",
        partly:
          "Tallies high, medium, and low outcomes accurately, needing a prompt to prioritize overconfident misses ahead of strong areas.",
        yes: "Compares confidence marks against actual accuracy, flags overconfident blind spots and true gaps, and directs study accordingly.",
      },
    },
  },

  "aivo.executive-function.10.exam-ready-materials": {
    materials:
      "dated binder/cloud index template, unit divider tabs, file-naming strip, and 5-minute weekly filing checklist",
    stimulus:
      "Grade 10 Chemistry — Exam-Ready Unit 3 Folder Standard\n• Naming & Dating Rule: `YYYY-MM-DD_Unit#_Topic` (e.g., `2026-10-06_U3_BalancingEquations.pdf` or header date on paper).\n• Four Required Unit Sub-Sections (Paper Tabs or Cloud Subfolders):\n  1. Dated Class Notes (in chronological order)\n  2. Handouts & Lab Sheets (filed the day received)\n  3. Graded Quizzes & Error Notes (kept together for review)\n  4. Unit Study Guide & Formula Sheet (pinned at front)\n• Readiness Test: Can you pull any specific lab or note in under one calm minute without hunting through backpacks or 'Downloads'?",
    teach:
      "When exam week arrives, spending forty frustrating minutes hunting through crumpled backpack pockets or a cluttered 'Downloads' folder drains mental energy before real studying even starts. Keeping course materials exam-ready means building tiny daily maintenance habits—dating every note page or digital file consistently, filing handouts into their unit section the same day, and keeping graded quizzes beside your study guide. Whether your system uses tabbed binders, tactile braille labels, or clean cloud directories with keyboard search, organized records let every study session begin immediately with learning.",
    guided: {
      prompt:
        "Using the Exam-Ready Unit 3 Folder Standard, which habit keeps digital and paper Chemistry materials immediately retrievable for next month's cumulative exam?",
      choices: [
        "Save downloads as 'Untitled_Doc_final2' and tuck paper lab packets into the front backpack pocket until exams",
        "Label notes `YYYY-MM-DD_U3_Topic`, file handouts same day, and keep quizzes behind the study guide",
        "Discard graded Unit 3 quizzes right after checking the grade so the binder stays thin and lightweight",
      ],
      correct: 1,
      hint: "Check all four sub-sections and the consistent date-plus-unit naming rule in the folder standard.",
    },
    practice: {
      prompt:
        "Two weeks before World History midterms, Leo discovers 19 loose worksheets at the bottom of his locker and 24 files named 'Document(1)' through 'Document(24)' on his Chromebook. Which short routine prevents this hunt from repeating in Unit 4?",
      choices: [
        "Spend 3 minutes after class dating/renaming files by unit and filing handouts into the Unit 4 tab",
        "Reserve one giant four-hour paper-sorting marathon on the final evening right before every midterm",
        "Print out all 24 unnamed digital documents and clip them together into one thick unlabeled stack",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each material-handling habit as Exam-Ready Retrieval or Pre-Study Friction.",
      pairs: [
        [
          "Naming notes `2026-11-03_U4_CellCycle` inside a Biology/Unit4 folder",
          "Exam-ready retrieval",
        ],
        [
          "Leaving returned quizzes folded inside three different textbook chapters",
          "Pre-study friction",
        ],
        [
          "Pinning the teacher's unit review sheet and formula card at the front of the divider",
          "Exam-ready retrieval",
        ],
        [
          "Keeping all four classes mixed chronologically inside one single unlabeled spiral notebook",
          "Pre-study friction",
        ],
      ],
    },
    check: {
      prompt:
        "Why does filing returned quizzes with your unit notes—instead of discarding or hiding them—make course records genuinely exam-ready?",
      choices: [
        "Because high-school teachers weigh physical binders on a scale to award final exam bonus points",
        "Because material tested on early unit quizzes almost never reappears on cumulative final exams",
        "Because graded checks reveal real question styles and corrected misses to review first",
      ],
      correct: 2,
    },
    reteach:
      "Think of exam-ready materials like a chef setting up labeled containers before dinner service—nobody wants to dig through unlabeled bags while cooking. Anchor a tiny two-minute 'home-before-zip' habit at the end of class or right after school: put a date and unit number on every new note, snap a quick photo or rename any download with `Date_Unit_Topic`, and slide handouts straight into their course tab. Keep returned quizzes right behind your notes so when review week opens, your entire study kit sits ready in one clean spot.",
    transfer: {
      setting: "Dual-enrollment music theory portfolio",
      prompt:
        "Sora takes a community-college music theory evening seminar that mixes printed staff worksheets, digital audio ear-training files, and graded harmony checks. How should Sora keep resources ready for the cumulative jury exam?",
      choices: [
        "Carry staff worksheets loose inside a tote bag and leave audio tracks scattered across old emails",
        "File dated sheets and harmony checks by chapter, mirroring matching chapter audio folders on tablet",
        "Label audio downloads only by weekday ('Tuesday_audio') without chapter numbers or theory topics",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 10th-grade Geometry student wants to start Unit 5 midterm prep without wasting an hour searching for proof handouts, theorem lists, and returned checks across paper and cloud drive. Which weekly maintenance setup meets the exam-ready standard?",
      choices: [
        "Use `Date_U5_Topic` names, file handouts and quizzes in Unit 5 same day, plus a 5-min Friday check",
        "Tuck Geometry handouts into whichever class folder sits open on the desk and sort them Sunday before exams",
        "Delete older digital notes right after each quiz so the cloud folder holds only today's single sheet",
      ],
      correct: 0,
      rubric: {
        what: "maintaining consistently dated, unit-indexed physical and digital course materials ready for immediate exam retrieval",
        notYet:
          "Leaves notes undated, mixes courses together, discards graded checks, or postpones organizing until exam night.",
        partly:
          "Files most papers into class folders, needing a prompt to add consistent dating, digital naming, or returned-quiz retention.",
        yes: "Dates and labels physical and digital notes consistently, files handouts and graded checks by unit, and keeps study guides upfront.",
      },
    },
  },

  "aivo.executive-function.10.merge-into-one-checklist": {
    materials:
      "three-source reconciliation sheet, highlighters, printed rubric, class announcement log, email update snippet, and unified checklist app/card",
    stimulus:
      "10th-Grade English Comparative Essay — 3 Scattered Instruction Sources\n• Source A (Printed Rubric): 3–4 pages | 2 textual quotes per body paragraph | MLA Works Cited page.\n• Source B (Spoken Class Notes, Mon): Audio-narrated or typed formats both accepted | Add a 3-sentence theme reflection at the end.\n• Source C (Teacher Email Update, Tue 4:10 PM): 'Deadline extended from Fri Oct 16 to Mon Oct 19 at 8:00 AM. Please upload as a PDF (no .pages files). Optional brainstorming chart is NOT required for credit.'",
    teach:
      "In high school, assignment directions rarely live on a single neat sheet: the rubric holds grading criteria, spoken class reminders add format nuances, and a late-afternoon teacher email might move a deadline or switch the file type. Relying on working memory to juggle all three channels invites missed points over silly logistics like uploading the wrong file format. Merging directions into one single master checklist—applying the newest dated update whenever two sources conflict, capturing unique details from every source, and marking optional items clearly—gives you one trustworthy action list to work from.",
    guided: {
      prompt:
        "Reconcile all three sources in the English Comparative Essay packet. Which single working checklist captures every required item accurately without contradictions?",
      choices: [
        "3–4 pp (typed/audio), 2 quotes/body, 3-sentence reflection, Works Cited, PDF by Mon Oct 19 8 AM",
        "3–4 pages typed strictly, brainstorming chart required, upload .pages by Fri Oct 16 3 PM",
        "2 quotes per paragraph and MLA Works Cited only, omitting the spoken reflection and Tuesday PDF rule",
      ],
      correct: 0,
      hint: "Combine the rubric basics, the spoken theme reflection and format choice, and Tuesday's newer email deadline and PDF rule.",
    },
    practice: {
      prompt:
        "For a Biology lab, the printed handout says 'Include 5 data trials; due Wednesday.' In class, the teacher verbally adds: 'Attach your safety sign-off sheet.' On Tuesday morning, a portal post says: 'Because of the fire drill, 3 trials are sufficient and the due date is Thursday.' What belongs on your merged checklist?",
      choices: [
        "Run all 5 data trials by Wednesday and skip the safety sheet since Tuesday's portal post omitted it",
        "Follow Tuesday's post only (3 trials by Thursday) and drop the handout's graphing steps and safety sheet",
        "Run 3 trials (latest rule), finish handout sections, attach the safety sheet, and submit Thursday",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each reconciliation situation across multiple instruction sources to the rule that resolves it cleanly.",
      pairs: [
        [
          "Monday's printed rubric says due Friday; Wednesday's teacher email says due Monday",
          "Apply the newest timestamped update and cross off the superseded date",
        ],
        [
          "Only spoken class notes mention adding a 3-sentence reflection at the end",
          "Include unique requirements from every channel in the master list",
        ],
        [
          "Email clarifies that the graphic organizer is optional and earns zero extra points",
          "Tag as 'Optional' below the required checklist so core work stays first",
        ],
        [
          "Portal post changes upload format from Google Doc link to exported PDF",
          "Put the exact submission format as the final checkbox before turn-in",
        ],
      ],
    },
    check: {
      prompt:
        "Why is merging rubric, spoken notes, and email updates into ONE checklist better than leaving three browser tabs and two papers open while working?",
      choices: [
        "Because school email servers erase teacher updates within an hour of sending them",
        "Because one merged list frees working memory and catches date or format conflicts early",
        "Because combining notes lets you skip any detail the teacher only announced in class",
      ],
      correct: 1,
    },
    reteach:
      "Think of scattered directions like pieces of a recipe sent across a printed card, a phone call, and a text message—you would never cook safely while flipping between all three! Set aside five calm minutes before starting any multi-part project to pull every channel together: rubric, spoken/audio class notes, and portal or email messages. Copy every requirement into one master checklist (paper, digital checkboxes, or switch-accessible list), let the newest dated update override any older conflict, and place the file format and due time at the very bottom as your launch gate.",
    transfer: {
      setting: "Community youth-grant application",
      prompt:
        "A student gardening club applies for a city youth grant. The PDF guide requires a $300 supply table and two adult references. At an info webinar, staff say youth videos are accepted in place of a written cover letter. A follow-up email changes the upload link and extends the cutoff by 48 hours. How should the club treasurer reconcile these sources?",
      choices: [
        "Create one list with the $300 table, 2 references, text/video option, new link, and extended date",
        "Stick strictly to the original printed PDF guide so nobody needs to track webinar or email updates",
        "Let each club officer save a different partial copy of the directions across separate text threads",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For a 10th-grade Civics presentation: Rubric asks for 5 slides + 3 cited data charts; Teacher announces in class 'Include captions or alt-text for accessibility and a 1-minute Q&A prep card'; Portal alert on Wednesday adds 'Upload slides as PDF to Folder B by Friday 10 AM (4 slides minimum is now fine).' Which merged checklist is complete and accurate?",
      choices: [
        "Require 5 slides strictly plus 3 charts, upload PowerPoint to Folder A by Fri 3 PM, skip alt-text",
        "Upload 4 slides minimum as PDF to Folder B by Fri 10 AM only, dropping the 3 charts and Q&A card",
        "4+ slides, 3 cited charts, alt-text/captions, Q&A card, uploaded as PDF to Folder B by Fri 10 AM",
      ],
      correct: 2,
      rubric: {
        what: "reconciling requirements across rubrics, spoken notes, and electronic updates into one accurate, conflict-free working checklist",
        notYet:
          "Drops requirements from one of the sources or keeps an outdated deadline or file format after an update.",
        partly:
          "Combines most items into one list, needing a prompt to resolve a date/format conflict or distinguish optional steps.",
        yes: "Merges all unique requirements from every source, applies the latest updates to resolve conflicts, and produces one usable checklist.",
      },
    },
  },

  "aivo.executive-function.10.midweek-replan": {
    materials:
      "Wed–Sun flexible replanning sheet, deadline priority cards, open-window calculator, and contingency pocket-task list",
    stimulus:
      "Wednesday 3:00 PM Midweek Disruption Snapshot\n• Disruption: Family car breakdown + clinic pickup erases Wednesday evening desk time (0 desk min; 20 min quiet waiting-room phone/flashcards only).\n• Committed Deadlines Still Intact:\n  1. Spanish Vocab Quiz (30 min study needed) — Thu 10:00 AM\n  2. Chemistry Lab Report (90 min remaining) — Fri 8:00 AM\n  3. World History Outline (60 min) — Mon 8:00 AM\n• Remaining Open Windows: Wed waiting room 20 min | Thu homeroom 10 min + Thu study hall 30 min + Thu evening 90 min (120 min Thu desk) | Fri afternoon 60 min | Sat 90 min.",
    teach:
      "Even the cleanest Sunday plan gets hit by real life on Wednesday—a family errand, a sudden migraine, a bus breakdown, or an extra shift. Midweek replanning is the skill of pausing calmly, re-counting your actual remaining hours, and reshuffling tasks so every committed deadline stays intact without panic. Start by protecting immutable deadlines due in the next 24–48 hours, see if any low-tech micro-window (like audio review in a waiting room) can absorb a small task, and move lower-urgency work due next week cleanly into Friday or Saturday.",
    guided: {
      prompt:
        "Inspect the Wednesday 3:00 PM Midweek Disruption Snapshot. Desk time Wednesday evening vanished, yet all three deadlines remain. Which revised Wed–Fri plan meets every single deadline cleanly?",
      choices: [
        "Spend Thursday evening drafting Monday's History Outline and start the 90-min Chemistry Lab Friday 7:30 AM",
        "Skip reviewing for Thursday's Spanish quiz altogether and set the weekly planner aside until next Monday",
        "Wed waiting room + Thu homeroom (30m Spanish), Thu 120m (90m Chem Lab), move History Outline to Fri",
      ],
      correct: 2,
      hint: "Match Spanish (30 min, due Thu 10 AM) to the waiting room + homeroom, Chemistry (90 min, due Fri 8 AM) to Thursday's 120 min, and shift Monday's outline.",
    },
    practice: {
      prompt:
        "On Thursday morning, a surprise dentist visit cancels Maya's 60-minute afternoon study block. Her remaining commitments: an Algebra worksheet (35 min, due Fri 8 AM), an English reading log (45 min, due Mon 8 AM), and an optional club poster (30 min, due next Wed). She still has 45 minutes Thursday night and 60 minutes Saturday. What is the best midweek replan?",
      choices: [
        "Work on the optional poster Thursday night for 30 minutes and leave Algebra for morning",
        "Finish the 35-min Algebra sheet inside Thursday's 45-min slot, shifting English and poster to Sat",
        "Pack all 110 minutes of remaining assignments into Thursday night's 45-minute window by cutting sleep",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each midweek disruption move to its role in protecting committed deadlines.",
      pairs: [
        [
          "Re-listing all remaining tasks in strict due-time order from tomorrow onward",
          "Re-establishes immediate priority sequence",
        ],
        [
          "Moving Monday's History outline from Thursday evening to Saturday morning",
          "Clears space for an urgent Friday 8 AM deadline",
        ],
        [
          "Using 15 waiting-room minutes for audio/flashcard vocabulary review",
          "Turns unexpected downtime into low-friction progress",
        ],
        [
          "Messaging a teacher Wednesday afternoon if an illness erases every remaining window",
          "Activates proactive extension or accommodation support early",
        ],
      ],
    },
    check: {
      prompt:
        "Why is doing a 5-minute written replan immediately after a midweek schedule disruption better than just trying to push harder through the original list?",
      choices: [
        "Matching remaining hours to due times protects urgent work and avoids spending Thursday on low-priority items",
        "Replanning midweek automatically cancels original syllabus due dates across every scheduled class",
        "Sticking strictly to Wednesday's outdated list somehow restores every lost evening hour by Friday morning",
      ],
      correct: 0,
    },
    reteach:
      "When Wednesday blows up your plan, think like an air-traffic controller rerouting flights around a storm: planes running low on fuel land first, and longer flights hold smoothly until a runway opens. Grab a fresh scrap of paper or open your calendar and run three steps: (1) cross out the lost window honestly, (2) place anything due in the next 48 hours into your earliest real open slots, and (3) bump later-week or optional items into the weekend—or send a calm, early email if an emergency truly exceeds your human capacity.",
    transfer: {
      setting: "Family caregiving shift during tech week",
      prompt:
        "On Tuesday afternoon, Carlos must cover 2 hours of sibling pickup Wednesday evening, wiping out his planned time to edit a 40-min coding lab (due Thu 9 AM) and rehearse lines for Friday's drama showcase (30 min). He has 50 free minutes Tuesday night and 45 minutes Thursday afternoon. Which replan keeps both commitments intact?",
      choices: [
        "Rehearse Friday's drama lines Tuesday night and leave Thursday morning's 40-min coding lab for Thu afternoon",
        "Decline the family sibling pickup entirely so he never has to alter Tuesday's original checklist",
        "Pull the 40-min coding lab into Tuesday night (50m slot) and move line rehearsal to Thu afternoon",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A Thursday afternoon power outage cancels 2 hours of home internet needed to finish an online Geometry assessment (45 min, due Fri 8 AM) and research a Biology slide deck (60 min, due Tue). Power returns at 8:00 PM leaving 60 minutes before bedtime, and Saturday has 2 open hours. Which replan protects every committed deadline?",
      choices: [
        "Spend 8:00–9:00 PM researching Tuesday's Biology slides and hope Geometry stays unlocked past Friday 8 AM",
        "Finish the 45-min Geometry check from 8:00–8:45 PM with buffer, and move Biology research to Saturday",
        "Stay awake past midnight completing both Geometry and Biology online so Thursday's old list stays checked",
      ],
      correct: 1,
      rubric: {
        what: "re-evaluating remaining capacity after a midweek disruption and reassigning tasks to protect urgent deadlines realistically",
        notYet:
          "Keeps an impossible outdated plan, works on lower-urgency tasks ahead of tomorrow's deadline, or sacrifices sleep unnecessarily.",
        partly:
          "Protects the most urgent deadline, needing a prompt to re-home displaced later tasks onto concrete upcoming windows.",
        yes: "Recalculates true open time, places urgent deadlines into immediate valid slots, and relocates flexible items cleanly.",
      },
    },
  },

  "aivo.executive-function.10.phase-the-project": {
    materials:
      "four-phase project blueprint table, milestone date cards, risk-and-mitigation worksheet, and course research rubric",
    stimulus:
      "10th-Grade Civic Policy Research Brief — Phased Plan with Visible Risks (Assigned May 1, Due May 22)\n• Phase 1 (May 1–6) | Output: 5-Source Annotated Log | Risk: Local data tables paywalled → Backup: Use school library database login by May 3.\n• Phase 2 (May 7–11) | Output: Claim/Counterclaim Outline | Risk: Evidence skews one-sided → Backup: Search 1 opposing municipal report explicitly.\n• Phase 3 (May 12–17) | Output: 1,500-Word Rough Draft | Risk: Geometry exam week trims evenings → Backup: Draft 300 words/day across 5 open windows.\n• Phase 4 (May 18–21) | Output: Proofread PDF + Citations | Risk: Citation export glitches → Backup: Run final PDF & bibliography check 48 hrs early (May 20).",
    teach:
      "A single final due date three weeks away invites drift early on and panic at the end. Phasing a research project breaks it into distinct stages—each with a concrete deliverable you can see, a self-set interim deadline, and one realistic risk named in advance alongside its backup move. Naming one foreseeable obstacle per phase (such as paywalled sources, an overlapping test week, or export formatting errors) is not pessimism; it is smart engineering that keeps predictable snags from derailing your whole timeline.",
    guided: {
      prompt:
        "Examine the Civic Policy Research Brief Phased Plan. Why does Phase 1 pair its May 6 interim deadline with a visible risk and a May 3 backup action?",
      choices: [
        "So the student stops gathering local research sources whenever any website prompts for a login",
        "So hitting a paywall triggers an immediate switch to the library database before losing a week",
        "So the student delays all five source annotations until Phase 4 right beside citation checks on May 20",
      ],
      correct: 1,
      hint: "Look at how naming a specific Phase 1 snag early prevents the entire project schedule from slipping.",
    },
    practice: {
      prompt:
        "Sora is phasing a 3-week Biology water-quality research report. For Phase 2 (Data Collection & Lab Analysis, due Oct 15), which entry specifies a clear output, interim date, and one concrete risk with mitigation?",
      choices: [
        "Phase 2 (Sometime mid-October): Do stream science work; Risk: Might feel bored; Plan: Try harder later",
        "Phase 2 (Due final project day): Write the entire report at once; Risk: Zero obstacles if weather stays calm",
        "Phase 2 (Oct 15): 3 pH/turbidity graphs; Risk: Stream flood; Plan: Sample Oct 11 with indoor backup",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each project phase to the foreseeable obstacle (risk) most realistically paired with that stage.",
      pairs: [
        [
          "Phase 1: Topic scoping & source gathering",
          "Key primary data sits behind a paywall or topic is too broad to verify",
        ],
        [
          "Phase 2: Outlining & evidence synthesis",
          "Collected sources repeat one opinion and leave counterclaims unsupported",
        ],
        [
          "Phase 3: Full rough drafting (typed or dictated)",
          "Heavy exam week in another class cuts planned evening writing windows",
        ],
        [
          "Phase 4: Revision, citations & submission",
          "Cloud export breaks graph layout or bibliography formatting at the last minute",
        ],
      ],
    },
    check: {
      prompt:
        "What makes a phase's 'output' genuinely useful for self-monitoring compared to a vague label like 'Work on research'?",
      choices: [
        "A concrete artifact like '5 annotated sources' lets you verify clearly whether the phase is done",
        "A vague label saves space on your planner and lets you check off phases whenever you brainstorm",
        "A concrete output guarantees that your draft will require zero revisions during Phase 4 editing",
      ],
      correct: 0,
    },
    reteach:
      "Think of phasing a big research paper like building a house: foundation, framing, walls, and roof inspection each happen in order, and builders plan ahead for rain delays at each stage. Divide your calendar into four labeled blocks—Research, Outline, Draft, Polish—and write three tiny pieces inside every block: (1) What finished artifact proves this phase is done? (2) What is my self-set due date? (3) What is the single most likely snag here, and what is my quick Plan B? Putting Plan B on paper before the snag hits makes problem-solving effortless.",
    transfer: {
      setting: "Community oral-history video archive",
      prompt:
        "For a neighborhood heritage showcase due in 4 weeks, Tessa splits her short documentary into four phases: Interview Booking, Filming, Editing & Captions, and Export & Sound Check. Which risk-and-mitigation pair fits Phase 3 (Editing & Captions, due Week 3)?",
      choices: [
        "Risk: Having too much extra open time in Week 3; Plan: Postpone all video editing until Week 4 night",
        "Risk: Deciding to pick a brand-new topic in Week 3; Plan: Re-interview every neighbor showcase morning",
        "Risk: Auto-captions misspell street names; Plan: Schedule a 30-min caption review two days early",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Devon has 20 days to build a 10th-grade World History comparative policy paper (Due Nov 20). Which Phase 3 entry (Drafting) contains all three required elements: a concrete output, a self-set interim deadline leaving revision room, and one realistic risk paired with a backup?",
      choices: [
        "Phase 3 (Due Nov 20 8 AM): Output = Work on paper; Risk = Unknown; Plan = Hope Wi-Fi holds",
        "Phase 3 (Nov 16): 4-section draft; Risk: Nov 14 tournament; Plan: Draft Sec 1–2 Nov 12–13, 3–4 Nov 15",
        "Phase 3 (Due Nov 19 evening): Output = Skim articles; Risk = Formatting lags; Plan = Skip edits",
      ],
      correct: 1,
      rubric: {
        what: "decomposing a multi-week research project into distinct phases with verifiable outputs, interim dates, and per-phase risks with mitigations",
        notYet:
          "Lists vague steps without interim dates, omits deliverables, or ignores foreseeable obstacles until the final due date.",
        partly:
          "Breaks the project into dated stages with outputs, needing a prompt to attach a realistic risk and backup plan to each phase.",
        yes: "Builds distinct project phases with concrete outputs, well-spaced interim deadlines, and realistic risk-mitigation pairs.",
      },
    },
  },

  "aivo.executive-function.10.plan-group-roles": {
    materials:
      "shared digital task-matrix template, group dependency chart, communication norms card, and screen-reader/keyboard-accessible doc",
    stimulus:
      "Shared Group Task Plan — Chemistry Renewable Fuels Deck (Due Fri May 15)\n• Step 1 | Collect & verify 4-fuel efficiency table | Owner: Priya | Interim Date: Mon May 11 | Input For: Step 2\n• Step 2 | Create comparison charts + alt-text | Owner: Devon | Interim Date: Tue May 12 | Depends On: Step 1\n• Step 3 | Write 4-slide script + spoken/AAC presenter cues | Owner: Elena | Interim Date: Wed May 13 | Depends On: Step 2\n• Step 4 | Merge slides, readability check & full run-through | Owner: Marcus (Integrator) + All | Interim Date: Thu May 14\n• Visibility Rule: Lives in 1 shared doc everyone can edit and check without private side texts.",
    teach:
      "Group projects stall when everyone assumes 'someone else is making the charts' or when four teammates work in disconnected files until the night before class. Making group responsibilities explicit means creating one shared task matrix on Day 1 that names every concrete step, assigns ONE clear owner per step, sets staggered interim dates reflecting dependencies, and builds a team check-in at least 24 hours before submission. When every member can see who owns what and which steps feed into the next person's work, collaboration stays fair, transparent, and accessible to every communication style.",
    guided: {
      prompt:
        "Review the Shared Group Task Plan for the Renewable Fuels Deck. Why is Priya's Step 1 interim deadline set for Monday May 11 while Devon's Step 2 is Tuesday May 12?",
      choices: [
        "Devon's charts depend on Priya's data table, so staggering dates prevents a late bottleneck",
        "Priya has far less reading than Devon and simply requested an easier opening day of the week",
        "Shared school cloud documents only permit one student per day to upload edits over school Wi-Fi",
      ],
      correct: 0,
      hint: "Look at the 'Depends On' column in the matrix to see why Step 1 must wrap up before Step 2 begins.",
    },
    practice: {
      prompt:
        "Four 10th graders start a World History podcast due in 10 days. Right now their planning note simply says: 'All of us — research, write script, record audio, edit.' What is the key weakness, and how should they fix it?",
      choices: [
        "Four students are too many, so one member should quietly finish every task alone",
        "'All of us' leaves work unowned; assign one owner and date per step with a Day 8 merge check",
        "They should keep 'all of us' on every step so nobody ever feels pressured to own one specific job",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each common group-project breakdown to the shared-plan design feature that prevents it.",
      pairs: [
        [
          "Two students accidentally build the same slide while nobody writes the bibliography",
          "One explicit named owner per discrete deliverable in a shared matrix",
        ],
        [
          "The editor receives raw files at 10 PM the night before presentation morning",
          "Staggered interim dates tied to handoff dependencies plus a 24-hour buffer",
        ],
        [
          "One teammate uses AAC or prefers written updates and misses rapid hallway chats",
          "Centralize all status updates and decisions inside one accessible shared doc",
        ],
        [
          "A teammate falls sick midweek and nobody knows where their half-finished work lives",
          "Store active drafts inside one shared team folder rather than private desktops",
        ],
      ],
    },
    check: {
      prompt:
        "Why is naming ONE primary owner per step—even when two partners collaborate—more effective than leaving an owner cell blank or writing 'Team'?",
      choices: [
        "Because one owner means teammates are forbidden from offering edits or helping each other",
        "Because writing 'Team' automatically assigns extra grading weight to the first name on the roster",
        "Because a single named owner guarantees someone tracks completion, flags snags early, and hands the step off on date",
      ],
      correct: 2,
    },
    reteach:
      "Think of a shared group plan like a stage crew call sheet: lighting, sound, props, and cues each have one named lead and an exact time so the show runs smoothly without shouting backstage. Open one shared document (such as a simple 4-column table: Step | Owner | Interim Date | Status) during your very first group meeting. Put dependent steps earlier than the steps that rely on them, keep all working files inside the same shared folder, and schedule a short team check-in at least one full day before the teacher's deadline so edits happen calmly.",
    transfer: {
      setting: "School cultural festival booth team",
      prompt:
        "Five students are organizing a booth for Saturday's school cultural festival: menu sign, ingredient shopping, allergy label cards, table setup, and cleanup log. Which shared document plan prevents Friday-night chaos?",
      choices: [
        "Send scattered voice memos across three chat threads Friday asking who bought food",
        "Build a shared matrix with one owner per task, staggered Wed–Fri dates, and a Friday 3 PM check",
        "Wait until Saturday morning at the festival gate to divide jobs among whoever arrives",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three 10th-grade students must submit a joint Biology ecosystem poster by Friday May 22: (A) gather species population data, (B) design food-web diagram using the data, (C) write species impact captions & proofread full layout. Which shared plan assigns steps, owners, and dependency-aware dates cleanly?",
      choices: [
        "Shared doc: Maya Data (Mon 5/18); Luis Diagram (Wed 5/20); Priya Captions + proofread (Thu 5/21)",
        "Shared doc: All three teammates co-own Data, Diagram, and Captions together, all due Fri May 22 8 AM",
        "Private notes: Luis sketches the diagram Mon 5/18 before Maya gathers data Thu 5/21, with Fri review",
      ],
      correct: 0,
      rubric: {
        what: "building a shared, explicit group task plan with distinct steps, single owners, and dependency-aligned interim dates",
        notYet:
          "Leaves tasks vaguely assigned to 'everyone,' ignores step order dependencies, or sets every date on the final deadline.",
        partly:
          "Assigns named owners to steps in a shared doc, needing a cue to stagger dependent handoff dates or include a pre-deadline check.",
        yes: "Creates a clear shared task matrix assigning discrete steps, named owners, staggered dependency dates, and a team review buffer.",
      },
    },
  },

  "aivo.executive-function.10.restructure-from-memory": {
    materials:
      "blank concept-map or comparison-table template, two contrasting pen/text colors, closed course notebook, and gap-repair checklist",
    stimulus:
      "Closed-Book Restructuring Audit — Grade 10 Biology (Linear Notes → Comparison Table)\n• Source Material: 4 pages of linear prose notes on Photosynthesis vs. Cellular Respiration.\n• Step 1 (Notebook CLOSED — Blue Pen): Rebuild from memory into 4 columns: Inputs | Outputs | Organelle | Energy Flow.\n  - Photosynthesis row: Inputs = CO₂ + H₂O + light (✓) | Organelle = chloroplast (✓) | Outputs = [LEFT BLANK!]\n  - Respiration row: Organelle = mitochondria (✓) | Outputs = CO₂ + H₂O + ATP (✓) | Inputs = 'sunlight' (✗ MIX-UP!)\n• Step 2 (Notebook OPEN — Green Pen): Repair ONLY the blank output (glucose + O₂) and the mixed-up input (glucose + O₂).",
    teach:
      "Re-reading notes in the exact linear layout where you first copied them makes every sentence feel familiar, hiding silent holes in understanding. Restructuring studied material *from memory* into a brand-new form—turning prose notes into a comparison table, a cause-and-effect flowchart, or a labeled concept map with the book shut—forces working memory to rebuild relationships actively. Wherever a cell stays blank or two ideas collide, you have uncovered an exact gap before exam day. Opening your notes afterward in a second color turns that honest breakdown into laser-focused repair.",
    guided: {
      prompt:
        "Inspect the Closed-Book Restructuring Audit for Biology. Why is leaving the Photosynthesis 'Outputs' box blank and catching the Respiration 'sunlight' mix-up in blue pen a success rather than a setback?",
      choices: [
        "Because finding any blank cell proves you should stop taking written Biology notes during class",
        "Because making errors during closed-book practice immediately reduces your real lab course grade",
        "Because exposing exact gaps closed-book shows precisely which two facts to repair before exam day",
      ],
      correct: 2,
      hint: "Focus on the diagnostic purpose of rebuilding in a new form before opening the textbook.",
    },
    practice: {
      prompt:
        "Elena studied three pages of paragraph notes on the U.S. Legislative, Executive, and Judicial branches. To test what her memory truly holds before Friday's civics exam, which move applies closed-book restructuring?",
      choices: [
        "Close her notebook, build a 3-row Powers/Checks/Selection grid from memory, and repair misses",
        "Keep her notebook propped open beside her and recopy the same three paragraphs onto clean lined sheets",
        "Read her three paragraph pages aloud twice while highlighting major nouns with a pastel blue marker",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each type of linear class notes to a new visual or structural form that tests genuine recall when rebuilt from memory.",
      pairs: [
        [
          "Pages of prose explaining 3 contrasting economic systems",
          "Blank multi-column comparison table (Ownership, Incentives, Trade-offs)",
        ],
        [
          "Lecture notes describing sequential events leading to a revolution",
          "Closed-book cause-and-effect flowchart linking triggers to outcomes",
        ],
        [
          "Linear list of 10 interrelated Geometry quadrilateral theorems",
          "Hierarchy concept map showing which shapes inherit properties from others",
        ],
        [
          "Paragraph summaries of 4 chemical bond types and properties",
          "Feature-matrix grid mapping electron behavior against melting point",
        ],
      ],
    },
    check: {
      prompt:
        "Why does changing the *format* (for instance, prose notes into a table or concept map) expose gaps better than trying to recite paragraphs in their original order?",
      choices: [
        "Because tables and maps always hold fewer real facts than classroom lecture prose",
        "Because rebuilding in a new layout removes page cues and tests how concepts truly connect",
        "Because high-school social studies teachers only grade tests formatted inside graphic tables",
      ],
      correct: 1,
    },
    reteach:
      "Think of restructuring from memory like drawing a map of your neighborhood with your phone GPS turned off: you immediately notice which cross-streets you know cold and which corners go blurry. Put your notes face down, pick a fresh shape—a comparison grid, a branching web, or a step-by-step arrow diagram (drawn, typed, or built with AAC/digital cards)—and fill in everything you can recall in Color 1. Do not peek while building! Then open your notes, switch to Color 2, and repair only the blank boxes or mix-ups so your eyes zoom straight to what still needs practice.",
    transfer: {
      setting: "Preparing for a driver's education rules check",
      prompt:
        "After reading four textbook pages of paragraphs on right-of-way rules at four-way stops, roundabouts, and emergency vehicles, Mateo wants to verify what actually stuck. Which study move restructures from memory?",
      choices: [
        "Close the manual, sketch three blank intersections with yield arrows, then check misses in red",
        "Keep the handbook open on the counter while tracing each printed diagram directly onto notebook paper",
        "Re-read all four pages quietly from start to finish before putting the handbook away for the night",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For 10th-grade World History, Priya has 5 pages of chronological notes on the French, Haitian, and Latin American revolutions. She wants to expose what her recall has and has not retained before Monday's comparative essay. Which sequence demonstrates restructuring from memory accurately?",
      choices: [
        "Open all five pages, copy key dates into a neat timeline, and read the list three times",
        "Close her notes, summarize only the French Revolution she knows best, and skip the other two",
        "Close notes, map Triggers/Leaders/Outcomes across all three in a grid, then patch misses in color 2",
      ],
      correct: 2,
      rubric: {
        what: "reconstructing studied content from closed-book memory into a new structural form and diagnosing exact recall gaps",
        notYet:
          "Copies directly from open notes or re-reads in the original linear layout without testing recall.",
        partly:
          "Rebuilds content into a new table or map from memory, needing a prompt to check against notes and isolate specific gaps.",
        yes: "Reconstructs material closed-book into a distinct structure (table/map/diagram) and uses blanks or errors to target exact repairs.",
      },
    },
  },

  "aivo.executive-function.10.reward-tied-to-finish": {
    materials:
      "basic-needs vs optional-incentive sort card, finite task-chunk planner, gentle cue timer, and personal incentive menu",
    stimulus:
      "Task-Chunk & Incentive Contract — Low-Interest Required Work\n• Always-Protected Basic Needs (NEVER Used as Rewards or Withheld): Water, meals/snacks, restroom, medication, sensory regulation, stretch/mobility breaks.\n• Low-Interest Required Chunk: Format 8 MLA Works Cited entries for History paper (clear, finite finish line — ~20 min).\n• Self-Chosen Optional Incentive (Unlocked When Chunk Finishes): 15 minutes sketching a comic panel OR playing one chapter of a favorite rhythm game.\n• Guardrail Check: Is the chunk realistic right now, and is the incentive something extra rather than a basic human need?",
    teach:
      "Every high-school student faces required tasks that feel dry or repetitive—like formatting citations, entering lab tables, or reviewing grammar rules. Pairing a finite, clearly bounded chunk of a low-interest task with a self-chosen optional incentive gives your brain a clear finish line without shame or pressure. Just as important is protecting your boundaries: basic needs like food, water, restroom breaks, sensory pauses, and rest are ALWAYS yours unconditionally and should never be withheld as a reward. Keep the chunk modest and concrete so finishing feels doable and the reward stays genuinely motivating.",
    guided: {
      prompt:
        "Review the Task-Chunk & Incentive Contract. Why does the guardrail insist that water, snacks, and sensory breaks stay completely separate from the optional incentive menu?",
      choices: [
        "Because high-school students should avoid drinking water or taking pauses during study sessions",
        "Because withholding basic body or sensory care drains focus, whereas optional extras support starting",
        "Because personal incentives only help build motivation when they cost money at a neighborhood store",
      ],
      correct: 1,
      hint: "Look at the title of this skill—choosing an incentive without overriding your real needs.",
    },
    practice: {
      prompt:
        "Devon dreads copying 15 Spanish irregular verb conjugations into his review sheet. Which chunk-and-incentive pairing sets up a realistic, needs-respecting start?",
      choices: [
        "Complete the first 8 verbs with water and fidget ready, then enjoy 12 minutes of a favorite album",
        "Refuse to eat dinner or leave his desk chair until every Spanish task this month ends",
        "Play video games for two full hours upfront and promise himself to finish all 15 verbs right at bedtime",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each item into either an Unconditional Basic Need (never withheld) or a Self-Chosen Optional Incentive (great to pair with finishing a task chunk).",
      pairs: [
        [
          "Drinking water, eating dinner, or taking a needed restroom break",
          "Unconditional basic need",
        ],
        [
          "Watching one 10-minute skateboard highlight clip after finishing 6 math checks",
          "Self-chosen optional incentive",
        ],
        [
          "Putting on noise-canceling headphones or stretching stiff muscles",
          "Unconditional basic need",
        ],
        [
          "Sketching a new character panel after formatting 8 bibliography lines",
          "Self-chosen optional incentive",
        ],
      ],
    },
    check: {
      prompt:
        "Why is tying your incentive to a *finite set chunk* (such as 'complete 6 practice equations') more reliable than tying it to 'finish the entire 4-hour project'?",
      choices: [
        "Because high-school teachers forbid short breaks during any assignment lasting over one hour",
        "Because splitting out one small chunk makes the remaining steps of the project vanish automatically",
        "Because a clear, reachable finish line lowers dread and delivers momentum early",
      ],
      correct: 2,
    },
    reteach:
      "When a required task feels dull, your brain is not broken—it simply craves a visible finish line and something enjoyable on the other side. First, check your body needs (water, snack, comfortable lighting, sensory tools) and meet them upfront with zero strings attached. Second, carve off one concrete, bite-sized chunk with an unmistakable endpoint—like organizing 10 notes or proofreading two paragraphs. Third, pick one modest optional treat you genuinely enjoy and unlock it as soon as that exact chunk is done.",
    transfer: {
      setting: "Weekend room & paperwork reset",
      prompt:
        "On Saturday morning, Maya must sort a boring stack of 20 summer-camp medical and permission forms before noon. She also wants to try a new watercolor brush set. Which plan uses a self-chosen incentive wisely?",
      choices: [
        "Eat breakfast first, file the first 10 forms cleanly, then unlock 20 minutes with her new brushes",
        "Skip breakfast and drinking water until every form in the house is filed and mailed",
        "Open the watercolor set for three hours now and expect the forms to sort themselves",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Kenji has a low-interest required task: checking punctuation and MLA citations across his 4-page History essay. He is slightly hungry after track practice and enjoys designing pixel-art icons. Which launch plan ties an incentive to a finite chunk without overriding his needs?",
      choices: [
        "Skip his post-practice snack for willpower and forbid pixel art until every weekend assignment ends",
        "Eat his snack first, proofread Pages 1–2, then unlock 15 minutes of pixel art before Pages 3–4",
        "Tell himself he may only stand up to stretch or use the restroom once all four pages are spotless",
      ],
      correct: 1,
      rubric: {
        what: "launching a low-interest required task by pairing a concrete finite chunk with a self-chosen optional incentive while protecting basic needs",
        notYet:
          "Withholds food, water, rest, or sensory supports as rewards, or sets an oversized vague chunk that blocks starting.",
        partly:
          "Chooses an optional reward for a required task, needing a cue to size the chunk realistically or separate basic needs.",
        yes: "Protects all physical and sensory needs unconditionally, defines a finite verifiable task chunk, and pairs it with a balanced self-chosen incentive.",
      },
    },
  },

  "aivo.executive-function.10.streamline-the-system": {
    materials:
      "two-week routine adherence tracker, Keep/Simplify/Drop sorting cards, sample planner/folder setup, and friction log",
    stimulus:
      "Two-Week Organization System Friction Audit (10 School Days)\n• Step A: Drop class papers into 1 color-coded accordion pocket per subject → Used 10/10 days (Low friction, High payoff → KEEP).\n• Step B: Copy homework into 3 places (paper planner + phone app + wall whiteboard) → Used 2/10 days (Duplicate work → DROP extras; keep 1 master tool).\n• Step C: Color-code every task line with 7 custom pastel markers → Used 1/10 days (Over-engineered → SIMPLIFY to 1 bold star for urgent items).\n• Step D: 5-minute Friday backpack & Downloads clear-out → Used 2/2 Fridays (High payoff → KEEP).",
    teach:
      "A common myth about organization is that a complex, picture-perfect system works better than a simple one—when in reality, any step you drop after Day 2 creates guilt without helping you. Streamlining treats maintenance data neutrally: after trying a routine for two weeks, keep the parts that actually run smoothly, simplify over-engineered steps down to one quick move, and drop redundant steps outright. A lean three-step system you actually follow every week outperforms a ten-step showcase system sitting empty on your desk.",
    guided: {
      prompt:
        "Inspect the Two-Week Organization System Friction Audit. Which revision keeps what truly works while cutting maintenance overload?",
      choices: [
        "Keep accordion pockets and Friday clear-out, cut to 1 master planner, and use 1 urgent star",
        "Throw away the entire setup—including pockets and Friday clear-out—and use zero folders",
        "Mount a fourth reminder whiteboard in the hallway so copying homework feels even more thorough nightly",
      ],
      correct: 0,
      hint: "Use the adherence numbers (10/10 and 2/2 vs 2/10 and 1/10) to decide what to keep, drop, or simplify.",
    },
    practice: {
      prompt:
        "For three weeks, Owen tried tagging every digital class note with five metadata labels (Subject, Sub-topic, Difficulty, Energy Level, Mood) and fell behind by Day 4, whereas simply dropping files into one folder per class worked every single day. How should Owen streamline?",
      choices: [
        "Force himself to add a sixth tag ('Weather') so his tracking spreadsheet appears even more detailed",
        "Delete his working class folders completely and leave every school file scattered on the desktop",
        "Keep the class-folder layout, add a simple `Date_Topic` name, and drop the five unused tags",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each organization routine step from a 2-week trial as Keep As-Is, Simplify, or Drop.",
      pairs: [
        [
          "Putting finished worksheets into a single front 'Turn-In' pocket (kept 10/10 days)",
          "Keep as-is",
        ],
        [
          "Rewriting the exact same homework list into two apps and a paper notebook (kept 1/10 days)",
          "Drop redundant copies",
        ],
        [
          "Drawing ornate hand-lettered banner headers on daily task pages (skipped whenever busy)",
          "Simplify to a quick plain date line",
        ],
        [
          "Checking next week's syllabus every Sunday evening for 10 minutes (kept 2/2 weeks)",
          "Keep as-is",
        ],
      ],
    },
    check: {
      prompt:
        "Why is dropping an unmaintained organization step a sign of strong executive function rather than giving up?",
      choices: [
        "Because students who discard all planners and folders never miss high-school deadlines",
        "Because trimming a system to fit real energy protects the habits that actually get work done",
        "Because high-school teachers only approve planning notebooks under two total pages long",
      ],
      correct: 1,
    },
    reteach:
      "Think of your organization system like hiking gear: carrying three heavy extra tools you never pull out of your pack only slows you down on the trail. Look honestly at the last ten school days without judging yourself. Circle the one or two habits that actually ran on automatic and saved you headaches—protect those! Next, look at every step you skipped more than half the time: either trim it down to a five-second shortcut (like one star instead of seven colors) or cut it cleanly so your working system stays light and sustainable.",
    transfer: {
      setting: "Student club budget and inventory log",
      prompt:
        "As photography club treasurer, Priya inherits a 6-tab spreadsheet with weekly depreciation charts that nobody has updated in two months, while the simple 1-page receipt log gets updated after every purchase. How should Priya streamline the club system?",
      choices: [
        "Spend three Sunday afternoons building two more automated analytics tabs that no club member opens",
        "Stop recording club purchase receipts altogether because the full six-tab spreadsheet fell behind",
        "Keep the 1-page receipt log, add a simple running balance column, and archive unused complex tabs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After two weeks, Marcus reviews his study setup: (1) Single homework app inbox — used 10/10 days; (2) Nightly 3-minute backpack check — used 9/10 days; (3) Hand-copying every teacher slide into color-coded Cornell binders after school — used 1/10 days; (4) Sorting desk pencils by brand daily — used 2/10 days. Which streamlining edit applies the evidence accurately?",
      choices: [
        "Keep the app inbox and backpack check, simplify slides to quick PDF notes, and drop pencil sorting",
        "Drop his homework inbox and backpack check to open up two hours for hand-copying slides in color",
        "Leave all four steps identical and tell himself to try harder nightly until adherence reaches 100%",
      ],
      correct: 0,
      rubric: {
        what: "evaluating real usage of an organization system and keeping working steps while simplifying or dropping high-friction steps",
        notYet:
          "Keeps unmaintained high-friction steps unchanged out of perfectionism, or discards working habits alongside broken ones.",
        partly:
          "Spots steps that were not maintained, needing a cue to distinguish which parts to simplify versus keep intact.",
        yes: "Uses actual adherence evidence to retain effective habits, simplify over-engineered steps, and remove redundant friction.",
      },
    },
  },

  "aivo.executive-function.10.track-start-slips": {
    materials:
      "7-day planned-vs-actual start log, slip-pattern tally strip, schedule adjustment card, and transition cue options",
    stimulus:
      "5-Day Planned vs. Actual Start Time Log — 10th-Grade Evening Study\n• Mon: Planned 3:45 PM (5 min off bus) | Actual 4:25 PM | Slip: +40 min (Hungry, noisy hallway overload)\n• Tue: Planned 3:45 PM (5 min off bus) | Actual 4:20 PM | Slip: +35 min (Needed snack + quiet headphones)\n• Wed: Planned 3:45 PM (5 min off bus) | Actual 4:30 PM | Slip: +45 min (Drifted on phone decompressing)\n• Thu: Planned 5:00 PM (After club + snack) | Actual 5:05 PM | Slip: +5 min (Started smoothly!)\n• Fri: Planned 5:00 PM (After walk + snack) | Actual 5:00 PM | Slip: 0 min (Started right on target!)\n• Pattern Cluster: Every big delay (+35 to +45 min) clustered at 3:45 PM with zero post-bus recovery buffer.",
    teach:
      "When you keep starting homework forty minutes later than planned, blaming yourself ('I just procrastinate') changes nothing because it ignores *when* and *why* the delay happens. Logging planned versus actual start times for one neutral week turns delayed starts into clear diagnostic data. Look for where slips cluster—maybe right after a loud bus ride when your brain needs sensory decompression, or right before dinner when hunger spikes. Moving the planned start time to match your true rhythm—or adding a brief recovery buffer before the cue—fixes the plan at the exact breakpoint.",
    guided: {
      prompt:
        "Inspect the 5-Day Planned vs. Actual Start Time Log. Slips cluster tightly (+35 to +45 min) at 3:45 PM Mon–Wed, while 5:00 PM starts Thu–Fri happen cleanly. Which plan change fixes the exact cluster point?",
      choices: [
        "Push the planned start even earlier to 3:35 PM on the bus so afternoon delays shrink automatically",
        "Remove all planned start times across Monday through Friday simply because three afternoons slipped",
        "Add a protected 3:45–4:20 snack and sensory buffer Mon–Wed and move the study cue to 4:25 PM",
      ],
      correct: 2,
      hint: "Notice what happened Mon–Wed between 3:45 and 4:25 PM, and revise the schedule to honor that real transition need.",
    },
    practice: {
      prompt:
        "Over a full week, Amara tracks start times for her writing block: Mon–Thu (scheduled 4:30 PM right after quiet tea) averaged a +3 minute slip, whereas Saturday and Sunday (scheduled 9:00 AM with no alarm and late Friday bedtimes) averaged a +110 minute slip. Where should she redesign her plan?",
      choices: [
        "Rebuild her entire Monday–Thursday afternoon routine because a 3-minute average is still a delay",
        "Move weekend starts to 11:00 AM after breakfast with a 10:55 cue matching her real sleep rhythm",
        "Set six loud ringtone alarms starting at 7:00 AM Saturday and keep the 9:00 AM slot unchanged",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each recurring start-slip cluster in a student's weekly log to the plan redesign that resolves it.",
      pairs: [
        [
          "30–45 minute slips every day planned 5 minutes after arriving home from school",
          "Insert a planned 30-minute snack and decompression window before study starts",
        ],
        [
          "Consistent 50-minute slips on days labeled vaguely 'Start essay' with no open doc",
          "Pre-open the file and write a 2-minute micro-step the night before",
        ],
        [
          "On-time starts in the library, yet 40-minute slips whenever starting on the bedroom bed",
          "Relocate planned start sessions to a dedicated table or quiet library desk",
        ],
        [
          "Repeated slips only on Tuesdays right after an exhausting double-length lab and track practice",
          "Shift heavy study off Tuesday and reserve Tuesday for one light 15-minute review",
        ],
      ],
    },
    check: {
      prompt:
        "Why is tracking planned-versus-actual start times with a brief note on what happened far more helpful than simply noting 'Started late again'?",
      choices: [
        "Because spotting the time window and trigger shows which schedule or room piece to redesign",
        "Because logging start times proves evening homework should never follow any written schedule",
        "Because noting start times forces students to open books right at the front door daily",
      ],
      correct: 0,
    },
    reteach:
      "Treat start-slip tracking like testing a transit route: if the 3:45 bus gets stuck in identical traffic every Monday, Tuesday, and Wednesday, you adjust the timetable rather than scolding the bus! For five days, write down three tiny details—Planned Start, Actual Start, and What Was Happening right before. At week's end, circle the days with the largest gaps and look for the common ingredient (hunger, sensory noise, missing setup, or overly tired evenings). Redesign just that one breakpoint—moving the start time, shifting location, or adding a recovery buffer—and test it the following week.",
    transfer: {
      setting: "Physical therapy home exercise log",
      prompt:
        "Carlos has a 15-minute physical therapy stretching routine prescribed daily. His one-week log shows 0-minute slips on days he scheduled stretches right after brushing his teeth at 8:00 AM, yet 90-minute slips (or skips) on days he scheduled them at 9:30 PM when fatigued. How should Carlos revise his plan?",
      choices: [
        "Keep scheduling stretches at 9:30 PM and write 'No excuses!' in red ink beside the time",
        "Anchor his daily stretching block to his reliable 8:00 AM morning routine across all seven days",
        "Stop logging his stretch times so he does not notice evening delays anymore",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sofia's 5-day start log shows: Mon 7:00 PM Geometry → Actual 7:05 PM (+5 min, kitchen table); Tue 7:00 PM Geometry → Actual 7:00 PM (0 min, kitchen table); Wed 4:00 PM English → Actual 4:50 PM (+50 min, bedroom couch scrolling); Thu 4:00 PM English → Actual 4:45 PM (+45 min, bedroom couch scrolling); Fri 4:00 PM English → Actual 4:55 PM (+55 min, bedroom couch). Which data-driven change targets the slip cluster?",
      choices: [
        "Move Monday and Tuesday Geometry away from the kitchen table because five minutes on Monday slipped",
        "Keep English at 4:00 PM on the bedroom couch and bury her phone underneath a stack of pillows",
        "Keep 7:00 PM table math, add a 30-min rest, and shift English to the table at 4:30 with a prompt",
      ],
      correct: 2,
      rubric: {
        what: "analyzing a planned-versus-actual start log to diagnose where delays cluster and modifying the schedule or environment at that point",
        notYet:
          "Attributes start slips to personal flaws, leaves the consistently delayed slot unchanged, or alters slots that already worked.",
        partly:
          "Identifies the cluster of delayed starts accurately, needing a prompt to link the friction cause to a concrete schedule change.",
        yes: "Pinpoints the exact slip cluster and context from logged data, protects working slots, and redesigns the bottleneck realistically.",
      },
    },
  },

  "aivo.executive-function.10.weekly-deadline-review": {
    materials:
      "three-week rolling horizon calendar, Sunday 10-minute review checklist, multi-class syllabus folder, and color/icon priority markers",
    stimulus:
      "Sunday 6:30 PM — 10-Minute Weekly Deadline Horizon Check\n• View Scope: Look 3 weeks ahead across ALL courses + personal/IEP dates.\n• Week 1 (May 4–8 — Immediate): Chemistry Quiz Wed May 6 | Spanish Dialogue Fri May 8.\n• Week 2 (May 11–15 — Approaching): Geometry Unit Exam Thu May 14 | IEP Transition Survey Fri May 15.\n• Week 3 (May 18–22 — Horizon): English Literary Essay Draft Tue May 19 | Civic Research Brief Fri May 22.\n• Promotion Rule: Pull at least 1 small starter action from Weeks 2–3 onto THIS week's daily plan so distant work never turns into a midnight crunch.",
    teach:
      "Daily to-do lists are great for surviving Tuesday, yet they create tunnel vision where a big exam or paper two weeks out stays invisible until it suddenly crashes into tomorrow. A fixed weekly deadline review—ten calm minutes every Sunday evening or Friday study hall—zooms your camera out across a rolling three-week horizon. Scan every class calendar and personal commitment for Weeks 1, 2, and 3, add any newly announced dates immediately, and promote at least one manageable starter step from Weeks 2–3 onto this week's schedule. Keeping distant obligations in regular view prevents shock deadlines all semester.",
    guided: {
      prompt:
        "Inspect the Sunday 6:30 PM Horizon Check showing Weeks 1–3. Applying the Promotion Rule, which addition belongs on THIS week's (May 4–8) daily planner alongside Chemistry and Spanish?",
      choices: [
        "Add two 20-min Geometry checks and pick the Civic Brief thesis + 2 sources during open May 4–8 slots",
        "Ignore Weeks 2 and 3 completely until Sunday May 10 so this week's planner stays visually short",
        "Write the entire May 22 Civic Research Brief on Monday May 4 before studying for Chemistry Quiz",
      ],
      correct: 0,
      hint: "Look for small, sensible Week 1 actions promoted from the Geometry exam (Week 2) and Civic Brief (Week 3).",
    },
    practice: {
      prompt:
        "During Friday advisory, Malik opens his calendar app to run his standing weekly review. He notices his Biology teacher just posted a lab portfolio due in 18 days and his orchestra concert falls 2 days before it. What should Malik do right now during his review?",
      choices: [
        "Close the app without logging the portfolio because eighteen calendar days feels very far away",
        "Skip his orchestra concert automatically without checking whether earlier lab prep works cleanly",
        "Log the due date, note the concert conflict, and put Milestone 1 (data check) onto next Tuesday",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each step of a 10-minute Sunday horizon review into its exact stage of the routine.",
      pairs: [
        [
          "Opening every course portal and syllabus to add newly announced exams or projects",
          "Stage 1: Capture missing long-range dates",
        ],
        [
          "Scanning Weeks 1, 2, and 3 side by side to spot double-exam clusters or travel days",
          "Stage 2: Scan the 3-week horizon",
        ],
        [
          "Pulling 1–2 bite-sized starter tasks from Weeks 2–3 onto this week's open afternoons",
          "Stage 3: Promote early actions into this week",
        ],
        [
          "Setting a repeating Sunday calendar alert so the check happens at the same anchor time",
          "Stage 4: Protect the weekly habit loop",
        ],
      ],
    },
    check: {
      prompt:
        "Why does running the horizon review on a *fixed weekly schedule* (like every Sunday at 6:30 PM) work better than checking long-range calendars only 'whenever you remember'?",
      choices: [
        "Because calendar apps erase deadlines older than seven days unless opened Sunday",
        "Because a standing weekly check makes horizon scanning automatic before crunch time arrives",
        "Because high-school teachers only publish long-range project syllabi on Sunday evenings at 6:00 PM",
      ],
      correct: 1,
    },
    reteach:
      "Think of a weekly deadline review like checking the 14-day forecast every Sunday before packing for the week—you catch an upcoming storm while you still have calm sunshine to prepare. Pick one predictable weekly anchor (Friday study hall, Sunday after dinner, or Monday homeroom) and keep a tiny 3-line checklist on your phone, desk card, or AAC board: (1) Add any new dates from class portals, (2) Look three weeks ahead for big tests, essays, or IEP meetings, and (3) Copy one small warm-up step from next week into an open block this week.",
    transfer: {
      setting: "Dual-activity spring scholarship & audition season",
      prompt:
        "In April, Jada juggles daily homework plus a community art scholarship portfolio due May 15 (requiring 2 teacher recommendation requests at least 2 weeks ahead) and a summer job application due May 8. How does her Sunday horizon review prevent missed prerequisites?",
      choices: [
        "Spotting May 15 three weeks out prompts late-April teacher requests and early May 8 job drafting",
        "Looking strictly at Monday–Friday homework keeps her calendar clean and calm until May 14 evening",
        "Waiting until May 13 evening to message two teachers for recommendation letters ensures quick replies",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During his Sunday 7:00 PM weekly review on October 11, Theo views a 3-week horizon: Oct 14 Algebra Quiz (this week), Oct 22 Chemistry Lab Report (next week, needs 3 evenings), and Oct 29 English Comparative Essay (two weeks out, needs book finished first), plus a family trip Oct 24–25. Which weekly review decision applies long-range visibility best?",
      choices: [
        "Focus solely on Oct 14 Algebra this week and hold off on Chemistry or English until after Oct 25",
        "Draft the entire Oct 29 English Essay on Monday Oct 12 before finishing the novel or Algebra",
        "Do Algebra Mon–Tue, start Chem Lab Thu–Fri, and pace novel pages so English drafts finish before Oct 24",
      ],
      correct: 2,
      rubric: {
        what: "maintaining visible long-range deadlines in a calendar or app and conducting a recurring weekly check that promotes early action",
        notYet:
          "Tracks only immediate 24-hour tasks or ignores multi-week exams, projects, and travel conflicts during review.",
        partly:
          "Logs long-range deadlines in a calendar, needing a prompt to review them weekly or pull starter steps into the current week.",
        yes: "Keeps multi-week deadlines visible, runs a consistent weekly horizon check, spots conflicts early, and promotes manageable starter steps.",
      },
    },
  },
};

