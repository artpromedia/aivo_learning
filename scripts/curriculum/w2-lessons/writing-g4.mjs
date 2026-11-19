/**
 * Wave 2 Grade 4 Writing skill lessons (`writing-g4`).
 *
 * Covers all 44 Grade 4 writing skills across handwriting & transcription,
 * sentence construction & mechanics, opinion/argument writing, informative
 * writing, narrative writing, revision & publishing, and research & text
 * evidence. Every lesson follows the full 7-phase instructional arc with
 * authentic Grade 4 student drafts (`stimulus`), concrete classroom tools,
 * self-paced access, honest digital recognition checks, and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // HANDWRITING & TRANSCRIPTION (3 skills)
  // =========================================================================

  "aivo.writing.4.choose-writing-tool": {
    materials:
      "writing-tool decision cards (Handwriting, Keyboard, AAC or Voice Input), sample classroom writing job slips, and a comfort-and-purpose checklist",
    stimulus:
      "Room 4B Science Showcase Jobs:\n1. Write plant names on 12 small wooden garden stakes outdoors.\n2. Draft and revise a two-page report about bean-sprout growth with a partner.\n3. Share a clear welcome message with visitors using a communication device or printed display card.\n4. Jot a one-line reminder on a sticky note for tomorrow's water check.",
    teach:
      "Strong fourth-grade writers do not force one tool to do every job; they match the tool to the writing task, comfort needs, and audience. Handwriting works well for quick, short notes, sketches, or labeling physical items like wooden garden stakes where a laptop would be awkward. A keyboard or speech-to-text fits longer multi-paragraph drafts and shared class documents because you can move sentences, revise cleanly, and share work with partners. An AAC device is a full, respected writing and communication tool whenever it gives the clearest, steadiest way to compose messages or participate with a group.",
    guided: {
      prompt:
        "Look at Job 2 in the Room 4B Science Showcase list: drafting and revising a two-page partner report about bean-sprout growth. Which writing tool matches that job best and why?",
      choices: [
        "A keyboard or shared digital document, because partners can revise long sections cleanly and exchange comments",
        "A thick marker on tiny wooden stakes, because stakes hold two full pages of paragraphs easily",
        "Writing only by hand on loose sticky notes, because sticky notes automatically organize long partner edits",
      ],
      correct: 0,
      hint: "Think about which tool makes adding paragraphs, fixing sentences, and sharing with a partner easiest.",
    },
    practice: {
      prompt:
        "In Job 1 of the showcase list, a student needs to label twelve wooden stakes right next to damp potting soil outdoors. Which tool choice fits this setting best?",
      choices: [
        "Typing the twelve names into a slideshow and leaving the computer in the dirt",
        "Using a long voice recording without writing any visible label on the stakes",
        "Writing clearly by hand with a waterproof marker directly on each wooden stake",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fourth-grade writing job to the writing tool that fits its purpose and setting best.",
      pairs: [
        ["Labeling four cardboard supply bins in the hallway", "Handwriting with a bold marker"],
        ["Co-authoring a three-paragraph class newsletter article", "Keyboard in a shared document"],
        ["Sharing an announcement when speech feels tiring", "AAC device or text-to-speech display"],
        ["Editing and moving paragraphs in a book report", "Keyboard with word-processing tools"],
      ],
    },
    check: {
      prompt:
        "A student whose hand cramps during long copying tasks needs to write a one-page science reflection. Which reason best justifies choosing a keyboard or AAC input for this job?",
      choices: [
        "Handwriting is never allowed in fourth grade once students learn to type",
        "Matching the tool to physical comfort helps the writer focus energy on strong ideas and clear wording",
        "A keyboard automatically invents all the science facts so the writer does not need to think",
      ],
      correct: 1,
    },
    reteach:
      "Ask three quick tool-match questions before you start any fourth-grade task: How long is it? Where will it live? What feels steadiest for my body today? Short physical labels, diagrams, and quick sticky notes usually favor handwriting. Longer drafts, revisions, and partner projects favor a keyboard, dictation, or AAC text output. Any tool that keeps your ideas clear, comfortable, and readable for your audience is a smart writer's choice.",
    transfer: {
      setting: "Community library book drive",
      prompt:
        "At a weekend library book drive, Maya needs to sort boxes quickly with cardboard signs and later email a thank-you summary to twelve volunteers. Which combined tool plan makes the most sense?",
      choices: [
        "Handwrite bold signs for the cardboard boxes, then type the thank-you summary to share with volunteers",
        "Type every cardboard box sign on a phone screen and tape the phone to the box",
        "Handwrite twelve identical two-page letters on sticky notes and mail them inside the book boxes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Liam uses an AAC device during class discussions and also types well on a tablet keyboard. His teacher asks the class to write a clear three-sentence caption for a shared digital photo wall. Which choice shows a thoughtful tool decision and reason?",
      choices: [
        "Skipping the photo wall because only pencil-and-paper writers are allowed to add captions",
        "Writing the caption in pencil on a napkin so nobody online can read or edit it",
        "Composing the caption with his tablet keyboard or AAC text export so it posts cleanly onto the shared wall",
      ],
      correct: 2,
      rubric: {
        what: "selecting handwriting, keyboard, or AAC to match a writing task and explaining why it fits",
        notYet:
          "Picks a writing tool without connecting it to length, physical comfort, setting, or sharing needs.",
        partly:
          "Selects a workable tool for a familiar writing job and gives a brief reason with one cue.",
        yes:
          "Matches handwriting, keyboard, or AAC thoughtfully to varied tasks and explains how comfort, clarity, or sharing shaped the choice.",
      },
    },
  },

  "aivo.writing.4.joined-cursive-sentences": {
    materials:
      "lined cursive practice strips with midline guides, cursive capital reference strip, smooth-glide pens or pencils, and board-note copy cards",
    stimulus:
      "Social Studies Board Notes — Erie Canal Locks:\n• Builders dug the canal across New York to link Lake Erie and the Hudson River.\n• Heavy stone locks lifted wooden barges uphill through steep valleys.\n• Mules walked along the towpath beside the water to pull loaded boats.",
    teach:
      "Writing full sentences in joined cursive means linking lowercase letters smoothly inside each word while keeping clean white space between separate words. Watch three checkpoints as you copy notes from the board at your own steady pace: sit every base stroke on the bottom line, check whether each cursive capital joins into the next letter (like A, C, and M) or lifts cleanly before the next letter (like B, F, and T), and keep tall loops and short hills even in height. Smooth, steady rhythm matters far more than rushing—legible notes are notes you can actually study later.",
    guided: {
      prompt:
        "Look at the first bullet of the Erie Canal board notes: 'Builders dug the canal across New York...' Which cursive habit keeps the word 'Builders' clean and readable?",
      choices: [
        "Force a loop straight from capital B through the middle of u so the letters pile together",
        "Write capital B neatly, lift the pencil slightly, and then connect u-i-l-d-e-r-s smoothly along the baseline",
        "Leave a wide finger space between every single lowercase letter in the word",
      ],
      correct: 1,
      hint: "Remember that some cursive capitals like B lift cleanly before the connected lowercase letters begin.",
    },
    practice: {
      prompt:
        "While copying the second bullet about heavy stone locks in joined cursive, a student notices that 'lifted' and 'wooden' look jammed together into one long word. Which adjustment fixes that legibility issue?",
      choices: [
        "Lift the pencil cleanly at the end of 'lifted' and leave a consistent word space before starting 'wooden'",
        "Erase all the capital letters in the sentence so every line stays lowercase",
        "Draw extra loops on top of every d and l until the words touch the line above",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each cursive sentence habit into whether it improves legibility or makes board notes harder to read.",
      pairs: [
        ["Resting lowercase letter bottoms steadily on the baseline", "Improves cursive legibility"],
        ["Connecting the last letter of one word into the next word", "Makes notes harder to read"],
        ["Keeping tall letters like l and h taller than short letters like e and u", "Improves cursive legibility"],
        ["Skipping cursive capitals at the start of proper nouns like New York", "Makes notes harder to read"],
      ],
    },
    check: {
      prompt:
        "When copying three sentences from the board in joined cursive, which strategy helps a fourth grader finish completely and legibly at a steady personal pace?",
      choices: [
        "Copy one single letter at a time, looking up at the board fifty times per sentence",
        "Squeeze all three sentences onto one narrow line without punctuation marks",
        "Read one meaningful phrase at a time, write the connected words smoothly on the line, then check capitals and periods",
      ],
      correct: 2,
    },
    reteach:
      "Picture a cursive sentence like a train made of linked cars with clear gaps between separate trains. Inside one word, lowercase letters hook together cleanly at the baseline or midline. Between words, you lift your pencil to leave a clean gap before the next train starts. Before moving to the next board bullet, run a quick three-point eye scan: capitals started right, lowercase letters joined inside words, and clear gaps between words.",
    transfer: {
      setting: "Field trip museum notebook",
      prompt:
        "During a visit to a historic canal museum, you want to copy a short plaque quote into your paper notebook in cursive: 'Boats carried flour, timber, and salt eastward.' Which feature shows the best cursive execution?",
      choices: [
        "Every comma is turned into a tall loop so it connects directly into the following word",
        "Capital B opens the line clearly, commas sit neatly on the baseline, and each word's lowercase letters stay smoothly connected",
        "All words are printed in block capitals except the last two letters of 'eastward'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three ways a fourth grader copied the third Erie Canal note ('Mules walked along the towpath beside the water to pull loaded boats.'). Which description reflects strong joined-cursive sentence work?",
      choices: [
        "Capital M connects smoothly into ules, every word sits evenly on the baseline with clear word spacing, and the sentence ends with a period",
        "Half the words trail below the bottom line, capital M is missing, and 'alongthe' runs together without a break",
        "Only the first four words are written in cursive and the rest of the sentence is left unfinished",
      ],
      correct: 0,
      rubric: {
        what: "writing legible, joined cursive sentences including capitals while copying notes steadily",
        notYet:
          "Disconnects most letters inside words, omits capitals or word spaces, or leaves copied sentences illegible.",
        partly:
          "Writes joined cursive across parts of a sentence but loses baseline alignment, spacing, or capital accuracy mid-line.",
        yes:
          "Writes complete, legible sentences in joined cursive with accurate capitals, consistent spacing, and steady self-paced copying.",
      },
    },
  },

  "aivo.writing.4.sustained-typing": {
    materials:
      "keyboard with tactile F and J home-row bumps, upright source-text stand, ergonomic posture card, and a self-paced break cue strip",
    stimulus:
      "Draft Book Review Source Notes — 'Icebound: Diary of a Northern Drift':\nParagraph 1: Introduce Captain Ingrid Lind and her wooden research ship, the Aurora.\nParagraph 2: Explain how the crew measured sea-ice thickness and tracked arctic foxes.\nParagraph 3: Share why fourth-grade readers who enjoy true survival stories will appreciate the maps and weather logs.",
    teach:
      "Sustained fourth-grade typing is about steady comfort and keeping your eyes on the screen or your source notes—not staring down at the keys. Start by resting your index fingers on the tiny raised bumps on F and J so your hands know where every neighboring letter lives without looking. Place your source notes beside the screen so your eyes glance smoothly between the notes and your growing draft. Work steadily through a longer stretch—taking a brief hand shake or eye rest whenever your body needs one—so your focus stays on composing clear ideas.",
    guided: {
      prompt:
        "You are typing Paragraph 1 of the 'Icebound' book review from the source notes beside your laptop. Which physical setup helps you keep your eyes on the text instead of your fingers?",
      choices: [
        "Hide the source notes on your lap and look straight down at each key before pressing it",
        "Tilt the screen all the way flat and type using only one thumb while standing",
        "Prop the source notes next to the screen and anchor your index fingers on the tactile bumps on F and J",
      ],
      correct: 2,
      hint: "Check which keys have raised ridges built in so your fingers can find home row by touch.",
    },
    practice: {
      prompt:
        "After typing steadily for six minutes on the 'Icebound' review, your shoulders start hunching and you begin hitting extra letters near the edge of the keyboard. What is the smartest sustained-typing habit to use next?",
      choices: [
        "Keep clenching your wrists and stare closely at every single key for the rest of the review",
        "Pause for a brief stretch, reset your posture and fingers on home row, and resume watching the screen",
        "Delete the whole document and switch to copying random letters from the top row",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each typing habit into whether it supports eyes-on-text sustained typing or breaks typing flow.",
      pairs: [
        ["Feeling the raised bumps on F and J to re-center fingers", "Supports sustained eyes-on-text typing"],
        ["Looking down at the keyboard before every single letter", "Breaks typing flow"],
        ["Watching words appear on screen to catch typos right away", "Supports sustained eyes-on-text typing"],
        ["Leaning wrists hard against a sharp desk edge without breaks", "Breaks typing flow"],
      ],
    },
    check: {
      prompt:
        "Why does watching the screen while you type actually save revision effort on a multi-paragraph fourth-grade draft?",
      choices: [
        "You spot missing spaces, slipped keys, and finished phrases immediately instead of discovering whole lines of jumbled letters later",
        "Looking at the screen makes the keyboard spell every rare proper noun without your fingers pressing letters",
        "Screens lock the cursor unless your nose stays two inches from the glass",
      ],
      correct: 0,
    },
    reteach:
      "Think of home row like a pilot's compass: F and J have tiny tactile ridges so your fingers can navigate by touch while your eyes stay on the road ahead—your source text and screen. If your hands drift off course, do not stare at the keyboard for long; tap the ridges on F and J, reset your wrists comfortably, and keep typing in smooth, steady phrases. Taking an access break when hands tire keeps a ten-minute typing stretch sustainable and accurate.",
    transfer: {
      setting: "Class weather-journal entry",
      prompt:
        "During science lab, you need to type a three-paragraph summary from a printed barometric-pressure chart into a class log. Which routine best demonstrates eyes-on-text sustained typing?",
      choices: [
        "Look down at the letters for each word, then look up only after ten minutes have passed",
        "Place the printed chart flat under your elbow so you have to move your arms after every sentence",
        "Keep the chart propped beside the monitor, rely on home-row touch to type, and check the screen as each sentence forms",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Maya is typing her complete three-paragraph review of 'Icebound' over a ten-minute writing block. Which observation shows she has mastered sustained eyes-on-text typing?",
      choices: [
        "She types only two words per minute while hunting with one finger and staring solely at the keys",
        "She maintains steady rhythm across all three paragraphs with her gaze mostly on the screen and source notes, taking a brief hand-reset break when needed",
        "She turns off the monitor completely so she never sees what letters appear in her draft",
      ],
      correct: 1,
      rubric: {
        what: "sustaining steady typing over an extended stretch while keeping eyes mostly on the screen or source text",
        notYet:
          "Watches keys for nearly every letter and stops after a few words without using home-row anchors or a steady rhythm.",
        partly:
          "Keeps eyes on the screen or source text during short bursts, glancing down frequently on unfamiliar words or punctuation.",
        yes:
          "Sustains steady, comfortable typing across an extended stretch (with breaks as needed) while keeping eyes mostly on the screen or source text.",
      },
    },
  },

  // =========================================================================
  // SENTENCE CONSTRUCTION — GRAMMAR, MECHANICS, & LANGUAGE CRAFT (17 skills)
  // =========================================================================

  "ccss.writing.4.l.1": {
    materials:
      "four-rule Grade 4 grammar checklist (Complete Sentences, Progressive Tenses, Modals, Relative Clauses) and color-coded sentence editing strips",
    stimulus:
      "Student Draft — Rooftop Pollinator Garden:\n(1) Our fourth-grade class is building a rooftop garden it sits above the cafeteria. (2) Students who enjoy botany painted wooden planter boxes last Tuesday. (3) Yesterday afternoon, volunteers was carrying bags of rich compost up the stairs. (4) Because native bees need nectar in autumn. (5) Visitors should stay on the gravel path so delicate seedlings stay safe.",
    teach:
      "Grade-four grammar works like gears in a bicycle: progressive tenses, helper modals, relative clauses, and complete sentence boundaries all turn together to keep your writing smooth and clear. When you edit a whole paragraph, check four gears in order. First, make sure every sentence is complete—no fragments like Sentence 4 and no run-ons like Sentence 1. Second, check progressive verbs so the helper matches the subject and time (`volunteers were carrying`, not `was carrying`). Third, confirm relative clauses (`who enjoy botany`) point clearly to the right noun, and fourth, check that modal helpers (`should`, `must`, `may`) match the exact level of necessity or advice.",
    guided: {
      prompt:
        "Look at Sentence 1 and Sentence 3 in the 'Rooftop Pollinator Garden' draft. Which pair of grammar fixes corrects BOTH sentences accurately?",
      choices: [
        "Leave Sentence 1 as one run-on and change 'was carrying' to 'is carrying' for yesterday",
        "Split or join Sentence 1 properly ('...a rooftop garden that sits above the cafeteria.') and change 'was carrying' to 'were carrying' in Sentence 3",
        "Remove 'who enjoy botany' from Sentence 2 and delete the verb in Sentence 3",
      ],
      correct: 1,
      hint: "Sentence 1 fuses two complete thoughts together, and Sentence 3 pairs a plural subject ('volunteers') with a singular helper ('was').",
    },
    practice: {
      prompt:
        "Look closely at Sentence 4 in the rooftop garden draft: 'Because native bees need nectar in autumn.' Which revision turns that fragment into a complete Grade 4 sentence using a modal helper accurately?",
      choices: [
        "Because native bees need nectar in autumn, and goldenrod blooms late.",
        "Native bees needing nectar in autumn near the wooden boxes.",
        "Because native bees need nectar in autumn, we must plant late-blooming goldenrod.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each line from the rooftop garden editing table to the exact Grade 4 grammar issue or feature it demonstrates.",
      pairs: [
        ["Our class is building a garden it sits above the gym.", "Run-on sentence needing separation or a relative clause"],
        ["Volunteers was carrying bags of compost.", "Progressive tense helper mismatch"],
        ["Because native bees need nectar in autumn.", "Sentence fragment missing a main clause"],
        ["Students who enjoy botany painted the boxes.", "Correct relative clause adding noun detail"],
      ],
    },
    check: {
      prompt:
        "Which edited version of Sentences 1–3 fixes every grammar error while keeping progressive tense, relative clauses, and complete sentences working together?",
      choices: [
        "Our fourth-grade class is building a rooftop garden that sits above the cafeteria. Students who enjoy botany painted wooden planter boxes last Tuesday. Yesterday afternoon, volunteers were carrying bags of rich compost up the stairs.",
        "Our fourth-grade class is building a rooftop garden sits above the cafeteria. Students which enjoy botany painted wooden planter boxes. Yesterday afternoon, volunteers was carrying bags of rich compost.",
        "Our fourth-grade class building a rooftop garden above the cafeteria, students who enjoy botany painted wooden planter boxes, volunteers carrying compost up the stairs.",
      ],
      correct: 0,
    },
    reteach:
      "When you edit a full Grade 4 paragraph, run a four-pass scanner instead of hunting randomly. Pass 1: Read aloud for sentence stops—fix any fragment that leaves you hanging or run-on that crashes two thoughts together. Pass 2: Underline every `-ing` verb and check that its helper (`am/is/are/was/were/will be`) agrees with the subject and time. Pass 3: Check `who/which/that/where` clauses so they point back to the right noun. Pass 4: Test every modal (`can/may/must/should`) to verify it matches the rule or possibility you meant.",
    transfer: {
      setting: "School aquarium field report",
      prompt:
        "Read this student field-report draft: 'The marine biologist which led our tour was explaining kelp forests we were taking notes. Next week our class can visit the tide pools if the tide stays low.' Which revision repairs all grammar errors cleanly?",
      choices: [
        "Change 'was explaining' to 'were explaining' and remove the period after 'notes'",
        "Keep 'which led our tour' and turn the second sentence into 'If the tide stays low.'",
        "Change 'which' to 'who' for the biologist and separate the run-on ('...explaining kelp forests while we were taking notes.')",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete paragraph uses progressive tense, a modal auxiliary, a relative clause, and accurate sentence boundaries all working together?",
      choices: [
        "The fourth-grade crew that manages our rain barrel is measuring weekly rainfall. Every Friday we must check the filter screen so fallen leaves do not clog the spout.",
        "The fourth-grade crew which manages our rain barrel are measuring weekly rainfall every Friday we must check the screen. So fallen leaves do not clog the spout.",
        "Because the fourth-grade crew managing our rain barrel. Every Friday we might checking the filter screen that leaves clog.",
      ],
      correct: 0,
      rubric: {
        what: "integrating Grade 4 grammar conventions (progressive tenses, modals, relative clauses, complete sentences) across a paragraph",
        notYet:
          "Leaves multiple fragments, run-ons, verb-helper mismatches, or mismatched relative words unedited in a short draft.",
        partly:
          "Corrects one or two grammar features cleanly but overlooks another convention when editing a whole paragraph.",
        yes:
          "Produces or edits a full paragraph free of fragments and run-ons while using progressive tenses, modals, and relative clauses accurately together.",
      },
    },
  },

  "ccss.writing.4.l.1a": {
    materials:
      "relative-connector reference chart (who/whose/whom/which/that vs. where/when/why) and sentence-combining strips",
    stimulus:
      "Draft Notes — Harbor Lighthouse Keeper:\n• Clara Vance is the retired lighthouse keeper. She maintained the brass lens for thirty years.\n• The rocky point is a windy cliff. Thick fog rolls in from the bay at that place.\n• The foghorn is a loud warning horn. Its deep blast guides fishing boats home.\n• Autumn is the stormy season. High waves crash against the seawall at that time.",
    teach:
      "Relative pronouns (`who`, `whose`, `whom`, `which`, `that`) and relative adverbs (`where`, `when`, `why`) let fourth-grade writers combine choppy sentences into smooth, informative ones. Each connector points back to a specific kind of noun: use `who` or `whom` for people, `whose` to show ownership, and `which` or `that` for objects, animals, or ideas. Use relative adverbs when the clause adds a place (`where`), a time (`when`), or a reason (`why`)—for example, 'The rocky point is the windy cliff where thick fog rolls in from the bay.'",
    guided: {
      prompt:
        "Look at the first pair of notes about Clara Vance. Which combined sentence uses the right relative pronoun to connect both ideas smoothly?",
      choices: [
        "Clara Vance is the retired lighthouse keeper where she maintained the brass lens for thirty years.",
        "Clara Vance is the retired lighthouse keeper which maintained the brass lens for thirty years.",
        "Clara Vance is the retired lighthouse keeper who maintained the brass lens for thirty years.",
      ],
      correct: 2,
      hint: "Clara Vance is a person—choose the relative pronoun that points back to a person acting as the subject.",
    },
    practice: {
      prompt:
        "Combine the third note pair about the foghorn so the clause clearly shows that the deep blast belongs to the foghorn. Which sentence is grammatically accurate?",
      choices: [
        "The foghorn is a loud warning horn whose deep blast guides fishing boats home.",
        "The foghorn is a loud warning horn whom deep blast guides fishing boats home.",
        "The foghorn is a loud warning horn when deep blast guides fishing boats home.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each relative connector to the exact job it does when pointing back to a noun.",
      pairs: [
        ["who (e.g., the keeper who polished the lamp)", "Points back to a person"],
        ["whose (e.g., the horn whose blast echoed)", "Shows ownership or belonging"],
        ["where (e.g., the harbor where boats shelter)", "Points back to a place"],
        ["when (e.g., the autumn when storms arrive)", "Points back to a time"],
      ],
    },
    check: {
      prompt:
        "Which sentence chooses correctly between 'which' and 'where' to describe the rocky cliff in the Harbor Lighthouse notes?",
      choices: [
        "That rocky cliff is the lookout which fog rolls in every dawn.",
        "That rocky cliff is the lookout where thick fog rolls in from the bay.",
        "That rocky cliff is the lookout where holds the brick lighthouse tower.",
      ],
      correct: 1,
    },
    reteach:
      "Test any relative word by asking what noun sits right in front of it and what job the word plays inside the add-on clause. If you can replace the blank with 'in that place', choose `where` ('the cove where seals rest'). If the blank replaces the subject 'it' or 'that thing', choose `which` or `that` ('the cove that shelters wooden kayaks'). Use `who` for a person doing the action, `whose` whenever something belongs to someone or something, `when` for times, and `why` for reasons.",
    transfer: {
      setting: "State history museum caption",
      prompt:
        "You are editing a museum wall caption: '1903 was the year ____ the town built the iron bridge, and this engineer is the designer ____ blueprints still hang in the hall.' Which pair completes the caption accurately?",
      choices: [
        "when / whose",
        "where / which",
        "why / whom",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which sentence combines the final lighthouse note pair cleanly using the best relative adverb for time?",
      choices: [
        "Autumn is the stormy season which high waves crash against the seawall.",
        "Autumn is the stormy season when high waves crash against the seawall.",
        "Autumn is the stormy season who brings high waves against the seawall.",
      ],
      correct: 1,
      rubric: {
        what: "using relative pronouns (who, whose, whom, which, that) and relative adverbs (where, when, why) accurately",
        notYet:
          "Uses mismatched connectors such as 'which' for people or 'where' for time, or keeps ideas separated without a relative clause.",
        partly:
          "Combines sentences accurately with common connectors like 'who' or 'that' but hesitates between 'which' and 'where' or 'whose'.",
        yes:
          "Combines sentences smoothly with accurate relative pronouns and relative adverbs matched to people, ownership, things, places, times, and reasons.",
      },
    },
  },

  "ccss.writing.4.l.1b": {
    materials:
      "three-column progressive-tense timeline chart (Past, Present, Future) and verb-building cards (`was/were`, `am/is/are`, `will be` + `-ing`)",
    stimulus:
      "Robotics Club Test-Day Log:\n• 9:00 a.m. (earlier): Maya's team tested the claw arm when the gym bell rang.\n• Right now: The rover rolls across the taped maze while judges watch.\n• Tomorrow morning: Our fourth-grade team will present the coding notebook at the regional showcase.",
    teach:
      "Progressive verb tenses show an action that is actively in progress—happening across a stretch of time—rather than just happening in one snap. Build every progressive tense with a form of `be` plus the `-ing` verb: past progressive (`was testing` / `were testing`) for action underway in the past, present progressive (`am rolling` / `is rolling` / `are rolling`) for action happening right now, and future progressive (`will be presenting`) for ongoing action ahead. Progressive tense shines when one ongoing action is interrupted by a shorter action: 'Maya's team was testing the claw arm when the gym bell rang.'",
    guided: {
      prompt:
        "Look at the 9:00 a.m. entry in the Robotics Club log. Which revision uses past progressive tense to show the team's testing was already underway when the bell rang?",
      choices: [
        "Maya's team was testing the claw arm when the gym bell rang.",
        "Maya's team is testing the claw arm when the gym bell rang.",
        "Maya's team will be testing the claw arm when the gym bell rang.",
      ],
      correct: 0,
      hint: "The bell rang earlier at 9:00 a.m., so pick the past-tense 'be' helper paired with 'testing'.",
    },
    practice: {
      prompt:
        "Rewrite the 'Tomorrow morning' entry from the Robotics Club log using the future progressive tense to show an ongoing presentation at the showcase.",
      choices: [
        "Tomorrow morning, our fourth-grade team was presenting the coding notebook at the regional showcase.",
        "Tomorrow morning, our fourth-grade team will be presenting the coding notebook at the regional showcase.",
        "Tomorrow morning, our fourth-grade team are presenting the coding notebook at the regional showcase.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each robotics-club sentence to its exact progressive tense.",
      pairs: [
        ["The sensors were blinking while we checked the wire.", "Past progressive"],
        ["Priya is adjusting the wheel speed right now.", "Present progressive"],
        ["Our crew will be demonstrating the rover all afternoon.", "Future progressive"],
        ["Two students were sketching the maze on graph paper.", "Past progressive"],
      ],
    },
    check: {
      prompt:
        "Which sentence correctly pairs a progressive verb with a simple verb to show one ongoing action interrupted by a sudden event?",
      choices: [
        "Devon fixed the loose gear while the battery was dying suddenly.",
        "Devon will be fixing the loose gear when the screwdriver slipped yesterday.",
        "Devon was tightening the loose gear when the tiny brass bolt rolled off the table.",
      ],
      correct: 2,
    },
    reteach:
      "Use the movie-camera test to choose between simple tense and progressive tense. A simple verb (`rang`, `slipped`) is like a single camera snapshot—click, done. A progressive verb (`was testing`, `is rolling`, `will be presenting`) is like a video clip still running. Remember the two-part recipe every single time: helper (`was/were`, `am/is/are`, `will be`) + `-ing` verb. Never drop the helper (`Team testing` is incomplete) and always match singular vs. plural (`the rover is`, `the rovers are`).",
    transfer: {
      setting: "School garden weather update",
      prompt:
        "You are updating the class garden blog right now while rain falls outside. Which sentence uses the present progressive tense accurately with a plural subject?",
      choices: [
        "Right now, heavy spring raindrops is soaking the newly planted radish rows.",
        "Right now, heavy spring raindrops are soaking the newly planted radish rows.",
        "Right now, heavy spring raindrops were soaking the newly planted radish rows.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read the sentence pair: 'At 3:15 yesterday, I ____ my violin piece when the power went out. By 4:00 tomorrow, our quartet ____ on the auditorium stage.' Which pair of progressive verb forms completes both sentences accurately?",
      choices: [
        "will be practicing / is performing",
        "am practicing / were performing",
        "was practicing / will be performing",
      ],
      correct: 2,
      rubric: {
        what: "forming and selecting past, present, and future progressive verb tenses accurately",
        notYet:
          "Drops the 'be' helper, mismatches past/present/future time markers, or uses simple tense where ongoing action is required.",
        partly:
          "Forms one progressive tense cleanly but mixes singular/plural helpers or time frames across past, present, and future.",
        yes:
          "Accurately forms past, present, and future progressive tenses and chooses progressive vs. simple verbs to match ongoing action.",
      },
    },
  },

  "ccss.writing.4.l.1c": {
    materials:
      "modal-strength ladder cards (Possibility: might/may → Ability: can → Advice: should → Necessity: must) and scenario sentence strips",
    stimulus:
      "Pine Ridge Nature Center — Trail Notice Draft:\n• Hikers ____ stay on the marked cedar boardwalk to protect rare bog orchids.\n• Visitors ____ borrow binoculars from the front desk after signing the clipboard.\n• Dark clouds are gathering over the ridge, so rain ____ start before noon.\n• Fourth graders ____ identify three conifer trees using the pocket leaf key.",
    teach:
      "Modal auxiliaries (`can`, `may`, `might`, `should`, `must`) are small helper verbs that sit in front of a main verb and completely shift a sentence's condition or strength. Use `must` for a strict rule or necessity, `should` for smart advice, `may` for formal permission (or mild possibility), `might` for uncertain possibility, and `can` for ability. Notice how swapping just one modal changes the message: 'You must bring a flashlight' makes it mandatory, whereas 'You may bring a flashlight' leaves the choice up to you.",
    guided: {
      prompt:
        "Look at the first bullet of the Pine Ridge Trail Notice: 'Hikers ____ stay on the marked cedar boardwalk to protect rare bog orchids.' Because stepping off damages protected plants, which modal best signals a strict rule?",
      choices: [
        "must",
        "might",
        "can",
      ],
      correct: 0,
      hint: "Choose the modal auxiliary that signals a firm requirement rather than a guess or option.",
    },
    practice: {
      prompt:
        "Look at the second bullet of the Trail Notice: 'Visitors ____ borrow binoculars from the front desk after signing the clipboard.' Which modal best expresses formal permission here?",
      choices: [
        "must",
        "might",
        "may",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each modal sentence from the nature center handbook to the exact condition it signals.",
      pairs: [
        ["Every canoe rider must wear a buckled life vest.", "Necessity or strict rule"],
        ["Students may sketch inside the quiet bird blind.", "Permission"],
        ["Fog might cover the meadow after dusk.", "Uncertain possibility"],
        ["This trail map can guide hikers to the waterfall.", "Ability"],
      ],
    },
    check: {
      prompt:
        "A student rewrites 'Fourth graders must pack extra water on steep summer hikes' as 'Fourth graders might pack extra water on steep summer hikes.' How did changing the modal alter the meaning?",
      choices: [
        "It changed the sentence into a stronger safety law than before",
        "It weakened a strict requirement into an uncertain guess about what students will do",
        "It kept the exact same rule meaning while changing the sentence to past tense",
      ],
      correct: 1,
    },
    reteach:
      "Picture modals on a four-rung ladder of strength. At the top rung sits `must` (required—no skipping!). One rung down sits `should` (strong recommendation). Next sits `may` (allowed with permission) and `can` (able to do it). At the bottom sits `might` (maybe yes, maybe no). Whenever you write rules, directions, or predictions, check which rung of the ladder matches what you really mean before choosing your helper verb.",
    transfer: {
      setting: "Classroom science-lab poster",
      prompt:
        "You are writing a poster for a vinegar-and-baking-soda lab. Goggles are mandatory, and testing warm water afterward is optional for curious groups. Which pair of sentences uses modals accurately?",
      choices: [
        "Every lab partner must wear safety goggles. Groups may also test warm water after recording the first trial.",
        "Every lab partner might wear safety goggles. Groups must also test warm water even if time runs short.",
        "Every lab partner can wear safety goggles if curious. Groups might never record any trial data.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In the Pine Ridge Trail Notice, which sentence correctly pairs a modal helper with its main verb to show uncertain weather possibility?",
      choices: [
        "Dark clouds are gathering over the ridge, so rain musts starting before noon.",
        "Dark clouds are gathering over the ridge, so rain can to start before noon.",
        "Dark clouds are gathering over the ridge, so rain might start before noon.",
      ],
      correct: 2,
      rubric: {
        what: "choosing modal auxiliaries (can, may, might, should, must) to convey ability, permission, possibility, advice, or necessity",
        notYet:
          "Chooses modals that contradict the intended rule or permission, or adds '-s' or 'to' after a modal helper.",
        partly:
          "Uses familiar modals like 'can' and 'must' accurately but blurs permission ('may') and uncertain possibility ('might').",
        yes:
          "Selects accurate modal auxiliaries to match specific conditions and clearly explains how swapping a modal shifts meaning.",
      },
    },
  },

  "ccss.writing.4.l.1d": {
    materials:
      "adjective-order organizer mat (Number → Opinion → Size → Age → Shape → Color → Origin → Material) and noun-phrase word tiles",
    stimulus:
      "Town History Trunk — Object Labels Draft:\n1. (wooden / antique / small) compass box\n2. (striped / wool / cozy) winter blanket\n3. (silver / round / shiny) pocket mirror\n4. (two / heavy / brass) ship lanterns",
    teach:
      "When English writers stack two or three adjectives before a single noun, readers expect a natural conventional order—that is why 'a small antique wooden box' sounds smooth while 'a wooden antique small box' sounds scrambled. Keep this handy order in mind: number, then opinion (cozy, shiny), then size (small, heavy), age (antique, new), shape (round, square), color or pattern (red, striped), origin, and finally material (wooden, wool, brass) sitting right next to the noun. Notice that material words stay closest to the noun because they tell what the object is actually made of.",
    guided: {
      prompt:
        "Look at Object Label 1 in the Town History Trunk list: (wooden / antique / small) compass box. Which arrangement places the adjectives in conventional English order?",
      choices: [
        "a wooden small antique compass box",
        "a small antique wooden compass box",
        "an antique wooden small compass box",
      ],
      correct: 1,
      hint: "Put size first, then age, and keep the material ('wooden') right beside the noun.",
    },
    practice: {
      prompt:
        "Arrange the adjectives for Object Label 3 — (silver / round / shiny) pocket mirror — into their natural English order inside a sentence.",
      choices: [
        "The curator lifted a shiny round silver pocket mirror from the velvet tray.",
        "The curator lifted a silver shiny round pocket mirror from the velvet tray.",
        "The curator lifted a round silver shiny pocket mirror from the velvet tray.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each stacked adjective phrase to whether it follows conventional English order or needs reordering.",
      pairs: [
        ["three sturdy rectangular pine crates", "Conventional adjective order"],
        ["a cotton blue large backpack", "Needs reordering"],
        ["a cozy striped wool blanket", "Conventional adjective order"],
        ["two ceramic fragile tiny teacups", "Needs reordering"],
      ],
    },
    check: {
      prompt:
        "Which phrase puts opinion, size, color, and material in the conventional English order before the noun 'pitcher'?",
      choices: [
        "a clay tall blue lovely pitcher",
        "a blue lovely clay tall pitcher",
        "a lovely tall blue clay pitcher",
      ],
      correct: 2,
    },
    reteach:
      "If stacking adjectives feels tricky, use the 'Glue the Material to the Noun' trick. First, snap the material word (`wooden`, `wool`, `brass`, `clay`) straight onto the noun—they stay stuck together (`brass lanterns`). Next, place color or shape just ahead of material (`round silver mirror`). Finally, put your opinion or size up front (`a shiny round silver mirror`). Reading the finished phrase aloud lets your ear confirm the smooth rhythm.",
    transfer: {
      setting: "School lost-and-found bulletin",
      prompt:
        "You are posting a clear lost-and-found notice for a water bottle found near the soccer bench. Which description uses conventional adjective order?",
      choices: [
        "Found: a metal dented bright-green tall water bottle near the bleachers.",
        "Found: a tall dented bright-green metal water bottle near the bleachers.",
        "Found: a bright-green tall metal dented water bottle near the bleachers.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at Object Label 4 — (two / heavy / brass) ship lanterns — and Object Label 2 — (striped / wool / cozy) winter blanket. Which sentence orders BOTH noun phrases conventionally?",
      choices: [
        "Inside the trunk sat two heavy brass ship lanterns beside a cozy striped wool winter blanket.",
        "Inside the trunk sat heavy brass two ship lanterns beside a wool cozy striped winter blanket.",
        "Inside the trunk sat brass two heavy ship lanterns beside a striped wool cozy winter blanket.",
      ],
      correct: 0,
      rubric: {
        what: "arranging multiple adjectives in conventional English order before a noun",
        notYet:
          "Places material or color ahead of size, opinion, or number, creating awkward or scrambled noun phrases.",
        partly:
          "Orders two familiar adjectives naturally but scrambles three-adjective strings involving age, shape, or material.",
        yes:
          "Consistently places two or three adjectives in conventional English order and applies them smoothly in complete sentences.",
      },
    },
  },

  "ccss.writing.4.l.1e": {
    materials:
      "preposition word-bank bookmarks (`under`, `beneath`, `during`, `across`, `with`, `beside`), bare-sentence cards, and expansion highlighters",
    stimulus:
      "Field-Trip Journal — Echo Limestone Cavern:\nBare Draft:\n(1) Cool water dripped.\n(2) Our guide paused.\n(3) Pale stalactites glittered.\n(4) We walked carefully.\n\nExpanded Note Bank:\n• from the vaulted ceiling\n• near the underground stream\n• during the flashlight demonstration\n• along the damp stone stairs",
    teach:
      "A prepositional phrase begins with a preposition (`under`, `from`, `during`, `along`, `with`, `beside`) and ends with a noun or pronoun called its object (`from the vaulted ceiling`, `during the demonstration`). Adding prepositional phrases turns bare, flat Grade 4 sentences into vivid scenes that tell your reader exactly where, when, or how something happened. Watch out for one key grammar check: a prepositional phrase adds rich detail, but it can never stand alone as a full sentence without a subject and main verb.",
    guided: {
      prompt:
        "Look at Bare Draft Sentence 1 ('Cool water dripped.') in the Echo Limestone Cavern notes. Which prepositional phrase best tells WHERE the water dripped from?",
      choices: [
        "during the flashlight demonstration",
        "quickly and loudly every minute",
        "from the vaulted ceiling",
      ],
      correct: 2,
      hint: "Look for a phrase starting with a location preposition and ending with a noun naming a place above.",
    },
    practice: {
      prompt:
        "Read this expanded cavern sentence: 'During the quiet lantern test, pale stalactites glittered above the narrow bridge.' How many prepositional phrases appear in that sentence, and what do they tell the reader?",
      choices: [
        "One phrase ('pale stalactites glittered'), telling who spoke",
        "Two phrases: 'During the quiet lantern test' (when) and 'above the narrow bridge' (where)",
        "Three phrases, including 'pale stalactites' and 'glittered above'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each prepositional phrase from the cavern trip to the question it answers for the reader.",
      pairs: [
        ["beneath the carved stone arch", "Tells where"],
        ["before the afternoon bus departure", "Tells when"],
        ["with steady helmet headlamps", "Tells how"],
        ["beside the glowing calcite pool", "Tells where"],
      ],
    },
    check: {
      prompt:
        "Which option correctly expands Bare Draft Sentence 4 ('We walked carefully.') by adding two prepositional phrases that tell where and how?",
      choices: [
        "We walked carefully along the damp stone stairs with steady flashlight beams.",
        "We walked carefully and slowly because the stairs looked slippery.",
        "Along the damp stone stairs with steady flashlight beams.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a prepositional phrase as a two-part bridge: the preposition opens the gate (`under`, `during`, `with`, `across`) and the noun phrase closes the gate (`the old bridge`, `the morning assembly`, `fresh chalk`). Test any phrase by asking, 'Does it start with a relation word and end with a person, place, or thing?' Then slide it into a bare sentence—at the start or the end—to anchor your scene in time, space, or method.",
    transfer: {
      setting: "Community park bird-watching log",
      prompt:
        "You want to expand the bare log note 'A red-tailed hawk glided.' so readers know both WHERE and WHEN it happened. Which revision uses two accurate prepositional phrases?",
      choices: [
        "A giant brown red-tailed hawk glided very silently.",
        "A red-tailed hawk glided because it spotted a field mouse.",
        "Before sunrise, a red-tailed hawk glided across the golden meadow.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Identify the prepositional phrase and its exact job in this sentence: 'Our guide paused near the underground stream to point out blind cave fish.'",
      choices: [
        "'Our guide paused' — tells who led the group through the tunnel",
        "'near the underground stream' — tells where the guide paused",
        "'blind cave fish' — tells the direction the water moved",
      ],
      correct: 1,
      rubric: {
        what: "forming prepositional phrases and identifying what each phrase tells the reader",
        notYet:
          "Confuses prepositional phrases with verb phrases or leaves bare sentences unexpanded without preposition-plus-noun details.",
        partly:
          "Adds one simple location phrase accurately but struggles to spot time or manner prepositional phrases in complex sentences.",
        yes:
          "Expands bare sentences cleanly with prepositional phrases telling where, when, or how and accurately identifies each phrase's role.",
      },
    },
  },

  "ccss.writing.4.l.1f": {
    materials:
      "three-bin sorting mats (Complete Sentence, Fragment, Run-On), red/green editing strips, and FANBOYS conjunction cards",
    stimulus:
      "Student Essay Draft — Neighborhood Skate-Park Design:\n(A) Rolled smoothly down the concrete ramp at noon.\n(B) Beginners need a low practice rail, experienced riders prefer a curved bowl.\n(C) After the parks committee reviewed forty student sketches.\n(D) Volunteer carpenters built two shaded wooden benches beside the entrance.\n(E) Helmet rules keep skaters safe everyone checks knee pads before entering.",
    teach:
      "Every complete sentence needs three essentials: a subject (who or what), a predicate (the main action or state), and a complete thought that stands cleanly on its own. A fragment is missing at least one piece—like Line A (no subject) or Line C (starts with 'After' and leaves you waiting for what happened next). A run-on smashes two complete sentences together with no punctuation (Line E) or only a lonely comma (Line B). Repair fragments by adding the missing subject, verb, or main clause, and repair run-ons by splitting with a period or joining with a comma plus a conjunction like `and`, `but`, or `so`.",
    guided: {
      prompt:
        "Look closely at Line C in the Skate-Park Design draft: 'After the parks committee reviewed forty student sketches.' Why is Line C a fragment, and how should a writer repair it?",
      choices: [
        "It is missing a capital letter, so capitalizing 'Forty' turns it into a complete sentence",
        "It begins with 'After' without a main clause telling what happened next, so adding ', they approved the new layout.' completes it",
        "It has too many nouns, so deleting 'forty student sketches' repairs the sentence completely",
      ],
      correct: 1,
      hint: "Read Line C aloud and notice whether it leaves you wondering 'What happened after they reviewed the sketches?'",
    },
    practice: {
      prompt:
        "Examine Line E in the draft: 'Helmet rules keep skaters safe everyone checks knee pads before entering.' Which revision fixes this run-on accurately?",
      choices: [
        "Helmet rules keep skaters safe, everyone checks knee pads before entering.",
        "Helmet rules keeping skaters safe and checking knee pads before entering.",
        "Helmet rules keep skaters safe, and everyone checks knee pads before entering.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each draft line from the skate-park essay into Complete Sentence, Fragment, or Run-On.",
      pairs: [
        ["Volunteer carpenters built two shaded wooden benches beside the entrance.", "Complete sentence"],
        ["Rolled smoothly down the concrete ramp at noon.", "Fragment"],
        ["Beginners need a low practice rail, experienced riders prefer a curved bowl.", "Run-on"],
        ["After the parks committee reviewed forty student sketches.", "Fragment"],
      ],
    },
    check: {
      prompt:
        "Line B ('Beginners need a low practice rail, experienced riders prefer a curved bowl.') uses only a comma between two full thoughts. Which edit repairs this comma-splice run-on correctly?",
      choices: [
        "Beginners need a low practice rail, whereas experienced riders prefer a curved bowl.",
        "Beginners need a low practice rail experienced riders prefer a curved bowl.",
        "Beginners needing a low practice rail, and experienced riders preferring a curved bowl.",
      ],
      correct: 0,
    },
    reteach:
      "Run the Two-Door Sentence Check on every line you draft. Door 1 checks for fragments: ask 'Who did what, and does it feel finished if I walk out of the room?' If someone has to ask 'Wait—what happened next?', attach a main clause. Door 2 checks for run-ons: count how many full subject-verb ideas live inside one period. If two full sentences share one line, never glue them with nothing or with just a comma—either insert a period and capital letter, or join them with a comma plus a connector like `and`, `but`, or `so`.",
    transfer: {
      setting: "School book-swap flyer",
      prompt:
        "A classmate drafted a flyer line: 'Bring three clean chapter books to the gym on Friday our class will hand out swap tickets at the door.' Which correction fixes the run-on cleanly?",
      choices: [
        "Bring three clean chapter books to the gym on Friday, our class will hand out swap tickets at the door.",
        "Bringing three clean chapter books to the gym on Friday and handing out swap tickets.",
        "Bring three clean chapter books to the gym on Friday. Our class will hand out swap tickets at the door.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which pair of edits repairs BOTH Line A (missing subject) and Line C (hanging 'After' clause) into complete, well-formed Grade 4 sentences?",
      choices: [
        "Two fourth graders rolled smoothly down the concrete ramp at noon. After the parks committee reviewed forty student sketches, the builder began pouring the concrete.",
        "Rolled smoothly down the concrete ramp at noon, and skated fast. After the parks committee reviewed forty student sketches and blueprints.",
        "Two fourth graders rolling smoothly down the concrete ramp. After the parks committee reviewed forty student sketches, building the curved bowl.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing complete sentences from fragments and run-ons and repairing each accurately",
        notYet:
          "Leaves fragments incomplete or replaces a fused run-on with a comma splice rather than a proper sentence boundary.",
        partly:
          "Identifies obvious missing-subject fragments or fused run-ons but misses dependent-clause fragments or comma splices.",
        yes:
          "Sorts complete sentences, fragments, and run-ons accurately and repairs both error types using valid sentence boundaries.",
      },
    },
  },

  "ccss.writing.4.l.1g": {
    materials:
      "homophone meaning-anchor cards (`to/too/two`, `there/their/they're`, `its/it's`, `your/you're`) and proofreading magnifying strips",
    stimulus:
      "School Newspaper Draft — Clay Kiln Showcase:\n(1) Fourth graders sculpted ____ ceramic bowls for the spring art table.\n(2) Students placed ____ glazed mugs on the cooling rack near the window.\n(3) Please carry that heavy tray carefully because ____ still warm from the kiln.\n(4) Families walked ____ the art studio, and the hallway was ____ crowded for everyone to enter at once.",
    teach:
      "Commonly confused homophones sound identical aloud, so your ear alone cannot spell them—you must test each word's meaning inside the sentence. For `to/too/two`, remember `two` is the number 2, `too` means 'also' or 'more than enough' (think of the extra `o`!), and `to` shows direction or precedes a verb. For `there/their/they're`, test an expansion: if 'they are' fits, write `they're`; if it shows ownership ('belonging to them'), write `their`; if it names a place ('here' hides inside `there`!), write `there`. The same apostrophe rule separates `it's` ('it is') from possessive `its`.",
    guided: {
      prompt:
        "Look at Sentence 2 of the Clay Kiln Showcase draft: 'Students placed ____ glazed mugs on the cooling rack near the window.' Which word fits because the mugs belong to the students?",
      choices: [
        "there",
        "they're",
        "their",
      ],
      correct: 2,
      hint: "Test whether 'they are glazed mugs' makes sense—if not, choose the spelling that shows ownership.",
    },
    practice: {
      prompt:
        "Complete Sentence 4 of the Clay Kiln Showcase draft: 'Families walked ____ the art studio, and the hallway was ____ crowded for everyone to enter at once.' Which pair fills both blanks accurately?",
      choices: [
        "to / too",
        "too / two",
        "two / to",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each commonly confused word to the quick meaning test that confirms it.",
      pairs: [
        ["they're", "Expand to 'they are' and check if the sentence still makes sense"],
        ["their", "Shows ownership belonging to a group of people"],
        ["too", "Means 'also' or 'more than enough'"],
        ["its", "Shows ownership belonging to an object or animal (no apostrophe)"],
      ],
    },
    check: {
      prompt:
        "In Sentence 3 ('Please carry that heavy tray carefully because ____ still warm from the kiln.'), which spelling belongs in the blank and why?",
      choices: [
        "its — because the tray owns the word 'still'",
        "it's — because the sentence means 'it is still warm from the kiln'",
        "its' — because every singular noun needs an apostrophe after the s",
      ],
      correct: 1,
    },
    reteach:
      "Spell-check software will not red-underline a real word used in the wrong spot, so build a habit of doing a 'Look-Alike Swap Test' during proofreading. Every time you spot `they're`, `it's`, or `you're`, say the two full words aloud ('they are', 'it is', 'you are'); if that sounds silly, drop the apostrophe! Look inside `there` and `where` to see the word `here` pointing to a place, and notice the extra `o` in `too` whenever something means 'also' or 'extra'.",
    transfer: {
      setting: "Classroom supply-closet sign",
      prompt:
        "A student wrote a sign for the art closet: 'Put you're scissors back over their so we know where to find them.' Which revision fixes EVERY look-alike error in that sign?",
      choices: [
        "Put your scissors back over there so we know where to find them.",
        "Put your scissors back over they're so we know wear to find them.",
        "Put you're scissors back over there so we know where too find them.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Proofread this sentence from a student's pottery reflection: 'We sculpted too pinch pots, and now there drying over on the shelf beside the kiln.' Which choice repairs BOTH misused homophones accurately?",
      choices: [
        "We sculpted to pinch pots, and now their drying over on the shelf beside the kiln.",
        "We sculpted two pinch pots, and now they're drying over on the shelf beside the kiln.",
        "We sculpted two pinch pots, and now there drying over on the shelf beside the kiln.",
      ],
      correct: 1,
      rubric: {
        what: "selecting and proofreading commonly confused homophones (to/too/two, there/their/they're, its/it's, your/you're) by meaning",
        notYet:
          "Chooses homophones by sound alone without testing contraction expansion, ownership, quantity, or place meaning.",
        partly:
          "Selects accurate homophones in isolated blanks but misses one or more look-alike errors when proofreading a full draft.",
        yes:
          "Consistently selects and corrects commonly confused homophones in context and explains the meaning rule for each choice.",
      },
    },
  },

  "ccss.writing.4.l.2": {
    materials:
      "four-pass Grade 4 mechanics checklist (Capitals, Quotes, Compound Commas, Spelling), colored editing pens, and a classroom dictionary",
    stimulus:
      "Unedited Student Article — Civic Chess Tournament:\nlast saturday, twelve students from oakridge elementary played in the regional tournament. coach rivera announced \"Every player will play four calm rounds today.\" Maya studied the wooden knights carefully but her opponent moved a rook across the board first. After the final match, the judges handed out ribbons for sportsmanship and creative stratagy.",
    teach:
      "Editing Grade 4 mechanics end to end works best when you check all four convention lanes systematically across the same passage. Lane 1 checks capitalization: sentence openers, days of the week (`Saturday`), proper names (`Oakridge Elementary`, `Coach Rivera`). Lane 2 checks direct quotations: add a comma after the speaker tag (`Coach Rivera announced, \"Every...\"`) and keep end punctuation inside the closing quotation mark. Lane 3 checks compound sentences: insert a comma before `but` when it joins two full clauses (`...carefully, but her opponent...`). Lane 4 checks tricky Grade 4 spellings (`strategy`, not `stratagy`) using a dictionary whenever a word looks off.",
    guided: {
      prompt:
        "Look at the second sentence of the Civic Chess Tournament draft: 'coach rivera announced \"Every player will play four calm rounds today.\"' Which editing plan corrects EVERY capitalization and quotation error in that line?",
      choices: [
        "Capitalize 'Coach Rivera', add a comma after 'announced', and keep the period inside the closing quotation mark",
        "Capitalize only 'Coach', omit the comma after 'announced', and move the period outside the closing quotation mark",
        "Leave 'coach' lowercase, lowercase 'every', and delete the quotation marks around the spoken words",
      ],
      correct: 0,
      hint: "Capitalize both the title and surname at the start of the sentence, and add the comma right before the opening quotation mark.",
    },
    practice: {
      prompt:
        "Examine the third and fourth sentences of the Civic Chess Tournament draft. Which editing decision fixes BOTH remaining mechanics errors?",
      choices: [
        "Capitalize 'wooden knights' and replace 'final' with 'finel'",
        "Add a comma before 'but' in the compound sentence and correct the spelling of 'stratagy' to 'strategy'",
        "Remove the comma after 'match' and place quotation marks around 'sportsmanship'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each editing fix in the Civic Chess Tournament draft to the exact mechanics convention it applies.",
      pairs: [
        ["last saturday → Last Saturday", "Capitalization of sentence starts and days"],
        ["announced \"Every → announced, \"Every", "Quotation comma placement"],
        ["carefully but her opponent → carefully, but her opponent", "Comma before coordinating conjunction in a compound sentence"],
        ["stratagy → strategy", "Grade 4 spelling verification"],
      ],
    },
    check: {
      prompt:
        "Which capitalization plan fixes EVERY mistake in 'last saturday, twelve students from oakridge elementary played in the regional tournament.' without over-capitalizing common nouns?",
      choices: [
        "Capitalize 'Last', 'Twelve Students', 'Oakridge Elementary', and 'Regional Tournament' while leaving 'saturday' lowercase",
        "Capitalize 'Last Saturday', 'Oakridge', and 'Tournament' while leaving 'elementary' lowercase",
        "Capitalize 'Last Saturday' and 'Oakridge Elementary' while keeping 'students' and 'regional tournament' lowercase",
      ],
      correct: 2,
    },
    reteach:
      "Trying to catch every typo in one quick skim is how errors slip past fourth-grade editors. Instead, run the 'C-Q-C-S Sweep' over your finished draft: C for Capitals (sentence starts, specific names, days, titles), Q for Quotes (commas + matching quotation marks around exact speech or text), C for Compound Commas (comma before `and/but/or/so` joining two complete clauses), and S for Spelling (circle any word that looks uncertain and verify it in a dictionary).",
    transfer: {
      setting: "School orchestra concert review",
      prompt:
        "Edit this draft review line in one careful pass: 'on tuesday night, mr. cho smiled and said \"Our violins sounded bright\" so the crowd applauded loudly.' Which version fixes all mechanics issues cleanly?",
      choices: [
        "On Tuesday night, Mr. Cho smiled and said \"Our violins sounded bright,\" so the crowd applauded loudly.",
        "On Tuesday night, Mr. Cho smiled and said, \"Our violins sounded bright,\" so the crowd applauded loudly.",
        "On tuesday night, Mr. Cho smiled, and said, \"Our Violins sounded bright\", so the crowd applauded loudly.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this student paragraph from a science club newsletter: 'in april, our robotics team visited lakeview library. ms. patel explained \"Solar panels turn sunlight into electricity.\" The panel stayed cool during testing but the motor still spun the tiny fan blade smoothly. Everyone recorded the measurment in a notebook.' Which list identifies EVERY planted mechanics error accurately?",
      choices: [
        "Only capitalize 'In' and add quotation marks around 'Solar panels'",
        "Capitalize 'robotics team' and 'motor', and change 'spun' to 'spinned'",
        "Capitalize 'In April', 'Lakeview Library', and 'Ms. Patel'; add a comma after 'explained'; insert a comma before 'but'; and spell 'measurement' correctly",
      ],
      correct: 2,
      rubric: {
        what: "applying capitalization, quotation, compound-comma, and spelling conventions together across a full edit",
        notYet:
          "Catches only one obvious error such as an opening capital while leaving quotation commas, compound commas, or misspellings untouched.",
        partly:
          "Repairs two or three mechanics categories reliably but misses subtle compound commas or misspellings during a full-passage pass.",
        yes:
          "Systematically edits multi-sentence drafts for capitalization, quotations, compound commas, and spelling in an organized editing pass.",
      },
    },
  },

  "ccss.writing.4.l.2a": {
    materials:
      "capitalization rule cards (Sentence Openers, Proper Nouns, Geography, Holidays/Months, Titles) and green highlighting tape",
    stimulus:
      "Travel Brochure Draft — Southwest Adventure:\n(1) every october, families travel to albuquerque, new mexico, for the international balloon fiesta.\n(2) visitors can also hike near the rio grande or explore carlsbad caverns national park.\n(3) on columbus day weekend, guidebooks like desert skies of the southwest sell out at local bookstores.\n(4) our class read an article titled \"how hot-air balloons catch the morning breeze\" before spring break.",
    teach:
      "Grade 4 capitalization pulls together every rule you have learned so proper names stand out while everyday common nouns stay lowercase. Always capitalize sentence openings, the pronoun `I`, specific people and nationalities/languages (`Spanish`), days/months/holidays (`October`, `Thanksgiving`), exact geographic places (`Albuquerque`, `New Mexico`, `Rio Grande`, `Carlsbad Caverns National Park`), and major words in book or article titles (`Desert Skies of the Southwest`). Leave general categories (`families`, `local bookstores`, `spring`, `caverns` used alone) lowercase so capitals signal real specificity.",
    guided: {
      prompt:
        "Look at Sentence 1 in the Southwest Adventure draft: 'every october, families travel to albuquerque, new mexico, for the international balloon fiesta.' Which capitalization plan follows every Grade 4 rule without capitalizing common nouns?",
      choices: [
        "Capitalize 'Every October', 'Albuquerque, New Mexico', and 'International Balloon Fiesta', keeping 'families' lowercase",
        "Capitalize 'Every October', 'Families', 'Albuquerque, New Mexico', and 'International Balloon Fiesta'",
        "Capitalize only 'Every' at the sentence start and leave the month, city, state, and event name lowercase",
      ],
      correct: 0,
      hint: "Capitalize the sentence opener, the month, the city, the state, and the official event name—keep 'families' lowercase.",
    },
    practice: {
      prompt:
        "Look at Sentence 4 in the brochure draft: 'our class read an article titled \"how hot-air balloons catch the morning breeze\" before spring break.' Which capitalization plan edits the sentence and article title accurately?",
      choices: [
        "Capitalize every single word in the title including 'The', plus 'Class', 'Article', and 'Spring Break'",
        "Capitalize only 'Our' and 'How' while leaving all remaining words in the article title lowercase",
        "Capitalize 'Our' and major title words ('How', 'Hot-Air', 'Balloons', 'Catch', 'Morning', 'Breeze'), keeping 'the', 'class', 'article', and 'spring break' lowercase",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each phrase from the travel brochure to the capitalization rule that governs it.",
      pairs: [
        ["Carlsbad Caverns National Park", "Specific geographic landmark (capitalize)"],
        ["local bookstores and hiking trails", "General common nouns (keep lowercase)"],
        ["October and Thanksgiving", "Months and official holidays (capitalize)"],
        ["spring and autumn", "Seasons of the year (keep lowercase)"],
      ],
    },
    check: {
      prompt:
        "In Sentence 2 ('visitors can also hike near the rio grande or explore carlsbad caverns national park.'), why does 'park' get a capital letter while 'bookstores' in Sentence 3 stays lowercase?",
      choices: [
        "Because 'park' is always capitalized in every sentence no matter how it is used",
        "Because 'Park' is part of the official proper name 'Carlsbad Caverns National Park', whereas 'local bookstores' is a general common noun",
        "Because words at the end of a sentence always start with a capital letter",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Name-Tag Test' whenever you wonder whether a noun needs a capital letter. Does the word act like an official name tag belonging to one specific person, place, event, holiday, language, or title? If yes—like `Rio Grande`, `Spanish`, or `Desert Skies of the Southwest`—capitalize it! If it names any ordinary member of a group—like `a winding river`, `a national park`, `winter`, or `my favorite bookstore`—leave it lowercase. In titles, capitalize the first word, last word, and all important words, keeping short articles and prepositions like `of`, `the`, and `in` lowercase inside the middle.",
    transfer: {
      setting: "Family heritage cookbook page",
      prompt:
        "You are editing a recipe introduction for a class cookbook: 'in november, grandma elena teaches us how to bake sweet rolls from her book flavors of oaxaca.' Which capitalization plan applies every rule accurately?",
      choices: [
        "Capitalize 'In November', 'Grandma Elena', and 'Flavors of Oaxaca' while keeping 'of', 'sweet rolls', and 'book' lowercase",
        "Capitalize 'In November', 'Sweet Rolls', 'Book', and 'Flavors Of Oaxaca' while leaving 'grandma elena' lowercase",
        "Capitalize only 'Grandma Elena' and 'Oaxaca' while leaving 'in november' and 'flavors' lowercase",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three editing plans for this sentence: 'on memorial day, visitors from canada and japan hiked along the appalachian trail in virginia.' Which plan applies EVERY Grade 4 capitalization rule accurately?",
      choices: [
        "Capitalize 'On Memorial Day', 'Visitors', 'Canada', 'Japan', 'Appalachian', and 'Virginia' while keeping 'trail' lowercase",
        "Capitalize 'On', 'Canada', 'Japan', and 'Appalachian Trail' while leaving 'memorial day' and 'virginia' lowercase",
        "Capitalize 'On Memorial Day', 'Canada', 'Japan', 'Appalachian Trail', and 'Virginia' while keeping 'visitors' lowercase",
      ],
      correct: 2,
      rubric: {
        what: "applying Grade 4 capitalization rules consistently across sentence openers, proper nouns, geography, holidays, and titles",
        notYet:
          "Misses multiple proper nouns, months, or titles, or capitalizes ordinary common nouns randomly across a passage.",
        partly:
          "Capitalizes sentence starts and personal names accurately but overlooks multi-word landmarks, holidays, or title-case rules.",
        yes:
          "Applies every capitalization rule accurately across a passage and explains why each proper noun or title word is capitalized.",
      },
    },
  },

  "ccss.writing.4.l.2b": {
    materials:
      "quotation-mark and comma placement cards (Dialogue Tag First, Dialogue Tag Last, Text Quotation, vs. Paraphrase) and colored punctuation tiles",
    stimulus:
      "Interview & Source Notes — Lookout Tower Ranger:\n• Exact spoken quote from Ranger Lopez: Lightning strikes dry pine ridges fastest in late July.\n• Exact sentence from 'Forest Ecology Today' (p. 14): Controlled winter burns clear dead brush before summer storms arrive.\n• Student paraphrase (in own words): Ranger Lopez told our class that dry July ridges catch fire quickly during lightning storms.",
    teach:
      "Fourth graders use commas and quotation marks for two important jobs: marking direct speech (exact words someone spoke) and marking direct quotations copied word for word from a text source. Put quotation marks right around the exact borrowed or spoken words, use a comma to separate the tag (`Ranger Lopez explained,` or `According to page 14,`) from the quote, and tuck periods and commas inside the closing quotation mark. When you retell the same idea in your own words (a paraphrase, like 'Ranger Lopez told our class that...'), leave quotation marks OFF so readers know those words are yours.",
    guided: {
      prompt:
        "Look at Ranger Lopez's exact spoken words in the notes. Which sentence punctuates this direct speech correctly with both a comma and quotation marks?",
      choices: [
        "Ranger Lopez warned \"Lightning strikes dry pine ridges fastest in late July\".",
        "Ranger Lopez warned, \"Lightning strikes dry pine ridges fastest in late July.\"",
        "\"Ranger Lopez warned,\" Lightning strikes dry pine ridges fastest in late July.",
      ],
      correct: 1,
      hint: "Place a comma right after 'warned', open the quote before 'Lightning', and keep the period inside the closing quotation mark.",
    },
    practice: {
      prompt:
        "Now look at the exact sentence from 'Forest Ecology Today' (p. 14). Which sentence correctly integrates and punctuates that text quotation in a Grade 4 report?",
      choices: [
        "According to Forest Ecology Today, \"Controlled winter burns clear dead brush before summer storms arrive.\"",
        "According to Forest Ecology Today \"Controlled winter burns clear dead brush before summer storms arrive\".",
        "According to Forest Ecology Today, controlled winter burns clear dead brush before summer storms arrive.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each student sentence into whether it needs quotation marks (exact speech or text quote) or should have NO quotation marks (paraphrase).",
      pairs: [
        ["The article states that cool winter fires remove dry twigs safely.", "Paraphrase — no quotation marks"],
        ["Ranger Lopez asked if we could spot smoke on the northern ridge.", "Paraphrase — no quotation marks"],
        ["Ranger Lopez asked, Can you spot the faint gray plume by the north ridge?", "Direct speech — needs quotation marks"],
        ["On page 14, the author writes, Controlled winter burns clear dead brush.", "Direct text quotation — needs quotation marks"],
      ],
    },
    check: {
      prompt:
        "When the speaker tag comes AFTER the spoken sentence, where does the comma go?",
      choices: [
        "Outside the closing quotation mark, right before the speaker's name",
        "After the verb 'said' at the very end of the sentence",
        "Inside the closing quotation mark, replacing the period at the end of the spoken statement",
      ],
      correct: 2,
    },
    reteach:
      "Imagine quotation marks as two tiny speech bubbles hugging ONLY the exact words spoken aloud or copied verbatim from a book. Check three quick spots: (1) If you see the signal word `that` (`The author explains that...`), you are usually paraphrasing—keep the bubbles off! (2) If the words are exact, separate the introduction tag with a comma (`The author writes, \"...\"`). (3) Never let a period or comma sit stranded outside the closing quotation mark—tuck it safely inside!",
    transfer: {
      setting: "Book-club literary response",
      prompt:
        "You are quoting a line from a novel where a character says a complete sentence before the dialogue tag. Which punctuation matches standard Grade 4 convention?",
      choices: [
        "\"Keep the lantern steady while we cross the wooden footbridge\", whispered Jonah.",
        "\"Keep the lantern steady while we cross the wooden footbridge,\" whispered Jonah.",
        "\"Keep the lantern steady while we cross the wooden footbridge.\" whispered Jonah.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read these three lines from a student's wildfire report. Which option correctly distinguishes a properly punctuated text quotation from an unquoted paraphrase?",
      choices: [
        "Page 14 states, \"Controlled winter burns clear dead brush before summer storms arrive.\" In other words, planned burns lower wildfire fuel before hot weather begins.",
        "Page 14 states \"Controlled winter burns clear dead brush before summer storms arrive\". In other words, \"planned burns lower wildfire fuel before hot weather begins.\"",
        "Page 14 states, controlled winter burns clear dead brush before summer storms arrive. In other words, \"planned burns lower wildfire fuel.\"",
      ],
      correct: 0,
      rubric: {
        what: "punctuating direct speech and text quotations with commas and quotation marks while leaving paraphrases unquoted",
        notYet:
          "Omits quotation marks or commas on exact speech/source lines, or puts quotation marks around reworded paraphrases.",
        partly:
          "Punctuates basic tag-first dialogue accurately but misplaces commas in tag-last lines or forgets quotation marks on text evidence.",
        yes:
          "Accurately punctuates both direct speech and copied text quotations with commas and quotation marks, and leaves paraphrases unquoted.",
      },
    },
  },

  "ccss.writing.4.l.2c": {
    materials:
      "FANBOYS conjunction cards (`for`, `and`, `nor`, `but`, `or`, `yet`, `so`), two-clause bridge mats, and comma chips",
    stimulus:
      "Science Lab Log — Solar-Oven Marshmallow Test:\n(1) We lined the pizza box with shiny foil and propped the lid toward the sun.\n(2) Clouds drifted over the playground yet the thermometer inside the box kept rising.\n(3) Our first marshmallow softened quickly so our group sketched the melting edges.\n(4) Maya tilted the aluminum flap and checked the temperature every ten minutes.",
    teach:
      "When a coordinating conjunction (`for`, `and`, `nor`, `but`, `or`, `yet`, `so`) connects TWO complete sentences—each with its own subject and verb—put a comma right BEFORE the conjunction. That comma tells your reader a second complete thought is about to start: 'Clouds drifted over the playground, yet the thermometer inside the box kept rising.' Do NOT place a comma when the conjunction simply joins two actions sharing ONE subject (a compound predicate), as in Sentence 1: 'We lined the pizza box with shiny foil and propped the lid toward the sun.'",
    guided: {
      prompt:
        "Look at Sentence 3 of the Solar-Oven Lab Log: 'Our first marshmallow softened quickly so our group sketched the melting edges.' Does it need a comma before 'so', and why?",
      choices: [
        "No comma, because 'so' never takes a comma in fourth-grade science reports",
        "Yes, put a comma after 'so' to separate 'group' from 'sketched'",
        "Yes, put a comma before 'so' because both sides ('Our first marshmallow softened quickly' and 'our group sketched the melting edges') are complete sentences",
      ],
      correct: 2,
      hint: "Cover the word 'so' with your finger and test whether BOTH the left half and the right half could stand alone with a period.",
    },
    practice: {
      prompt:
        "Compare Sentence 1 and Sentence 2 in the Solar-Oven Lab Log. Which option punctuates BOTH sentences accurately?",
      choices: [
        "We lined the pizza box with shiny foil, and propped the lid toward the sun. Clouds drifted over the playground yet, the thermometer inside the box kept rising.",
        "We lined the pizza box with shiny foil and propped the lid toward the sun. Clouds drifted over the playground, yet the thermometer inside the box kept rising.",
        "We lined the pizza box with shiny foil, and propped the lid toward the sun. Clouds drifted over the playground yet the thermometer inside the box kept rising.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each lab-log sentence into whether it needs a comma before the conjunction (compound sentence) or needs NO comma (one subject with a compound verb).",
      pairs: [
        ["The foil reflected bright light, and the black paper trapped steady heat.", "Compound sentence — needs comma"],
        ["Maya tilted the aluminum flap and checked the temperature.", "Simple sentence with compound verb — no comma"],
        ["The breeze cooled the table, but the plastic wrap held warm air inside.", "Compound sentence — needs comma"],
        ["Our team measured the shade temperature and recorded it in a chart.", "Simple sentence with compound verb — no comma"],
      ],
    },
    check: {
      prompt:
        "Why should Sentence 4 ('Maya tilted the aluminum flap and checked the temperature every ten minutes.') stay free of a comma before 'and'?",
      choices: [
        "Because 'checked the temperature every ten minutes' has no separate subject of its own—Maya does both verbs",
        "Because 'and' is not one of the coordinating conjunctions in English",
        "Because sentences that mention time never use commas anywhere",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Two-Subject Finger Test' every time you spot `and`, `but`, `or`, `so`, or `yet`. Cover the joining word with one finger and check the right side. Does the right side have its OWN subject and verb so it could walk away as a full sentence? If YES ('the thermometer inside the box kept rising'), drop a comma directly BEFORE the joiner. If NO ('checked the temperature'), keep the comma in your pocket—one subject carrying two verbs does not get split by a comma.",
    transfer: {
      setting: "School garden harvest update",
      prompt:
        "You are editing two lines for the school garden newsletter. Which choice correctly adds a compound-sentence comma while avoiding an unnecessary comma in a compound verb?",
      choices: [
        "Third graders pulled ripe carrots, and washed them in cool water. Fourth graders weighed the baskets and they packed crates for the pantry.",
        "Third graders pulled ripe carrots and washed them in cool water. Fourth graders weighed the baskets and, they packed crates for the pantry.",
        "Third graders pulled ripe carrots and washed them in cool water. Fourth graders weighed the baskets, and they packed crates for the pantry.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which sentence uses a comma before a coordinating conjunction correctly to join two independent clauses?",
      choices: [
        "Our solar oven reached 140 degrees, and melted the chocolate squares inside the graham crackers.",
        "Our solar oven reached 140 degrees, so the chocolate squares softened inside the graham crackers.",
        "Our solar oven reached 140 degrees so, the chocolate squares softened inside the graham crackers.",
      ],
      correct: 1,
      rubric: {
        what: "placing a comma before the coordinating conjunction in compound sentences and omitting it before compound predicates",
        notYet:
          "Leaves out commas in compound sentences or inserts a comma automatically before every 'and' or 'but' regardless of structure.",
        partly:
          "Adds commas accurately before obvious compound joiners like 'but' or 'so' but inserts extra commas before compound verbs.",
        yes:
          "Consistently places a comma before coordinating conjunctions joining two complete clauses and omits it in simple sentences with compound verbs.",
      },
    },
  },

  "ccss.writing.4.l.2d": {
    materials:
      "Grade 4 spelling-pattern reference cards (Drop-e, Double-Consonant, y-to-i, Word Roots), print dictionary with guide words, and a personal spelling log",
    stimulus:
      "Draft Science Reflection — Monarch Migration:\n(1) Every autumn, butterflies make an amazng journey across North America.\n(2) Volunteers record their sightings in a community libary binder.\n(3) Scientists say milkweed plants are necesary for caterpillars to survive.\n(4) Our fourth-grade team planed to plant three seperate garden beds tomorrow.",
    teach:
      "Strong fourth-grade spellers combine reliable word patterns with quick reference checks whenever a word looks unfamiliar. Patterns solve hundreds of words: drop silent `e` before `-ing` (`amaze → amazing`), double a final single consonant after a short vowel (`plan → planned`), and lean on related roots (`part` hides inside `separate`, just as `library` keeps its first `r`). Still, English has plenty of tricky spellings—so whenever a word feels uncertain or spell-check misses a real-word mix-up like `planed` instead of `planned`, verify it in a print dictionary (using guide words) or digital reference.",
    guided: {
      prompt:
        "Look at Sentence 4 of the Monarch Migration draft: 'Our fourth-grade team planed to plant three seperate garden beds tomorrow.' Why did computer spell-check flag 'seperate' but ignore 'planed'?",
      choices: [
        "Because 'planed' is spelled with two n's in a dictionary while 'seperate' is always right",
        "Because 'planed' is a real English word (smoothing wood with a plane), even though the sentence needs 'planned' with a doubled n",
        "Because spell-check only examines words that appear at the very end of a paragraph",
      ],
      correct: 1,
      hint: "Think about the difference between shaving wood smooth ('planed') and making a plan ('planned')—both appear in a dictionary!",
    },
    practice: {
      prompt:
        "Look at Sentences 1–3 of the Monarch Migration draft. Which set shows the accurate Grade 4 spellings for ALL THREE circled words ('amazng', 'libary', 'necesary')?",
      choices: [
        "amazeing / liberry / neccessary",
        "amazing / libary / neccesary",
        "amazing / library / necessary",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Grade 4 spelling edit to the spelling rule or check strategy that solves it.",
      pairs: [
        ["plan + -ed → planned", "Double final consonant after a single short vowel"],
        ["amaze + -ing → amazing", "Drop silent e before a vowel suffix"],
        ["study + -ed → studied", "Change consonant + y to i before -ed"],
        ["Checking 'necessary' between 'neat' and 'neck'", "Use dictionary guide words to verify"],
      ],
    },
    check: {
      prompt:
        "You want to verify the spelling of 'environment' in a print dictionary. Between which pair of alphabetical guide words will 'environment' appear?",
      choices: [
        "enter — equal",
        "edge — elephant",
        "exact — explain",
      ],
      correct: 0,
    },
    reteach:
      "Never guess and shrug when a word looks slightly crooked on the page—circle it and run the 'Pattern First, Reference Fast' routine. First, check your suffix rules: did you double after a short vowel (`hopping`, `planned`), drop silent `e` (`hoping`, `amazing`), or change `y` to `i` (`carried`, `studied`)? Second, check the dictionary whenever silent letters or tricky vowels appear (`separate`, `necessary`, `environment`, `library`). Remember that digital spell-check catches nonsense spellings, but only YOUR careful reading catches real-word typos like `planed` for `planned` or `form` for `from`.",
    transfer: {
      setting: "Field-trip thank-you letter",
      prompt:
        "While proofreading a thank-you letter to a park ranger, you spot this line: 'Thank you for explainning how beavers protect the wetlnd enviroment.' Which revised line corrects every spelling accurately?",
      choices: [
        "Thank you for explaning how beavers protect the wetland enviroment.",
        "Thank you for explaining how beavers protect the wetland envoirment.",
        "Thank you for explaining how beavers protect the wetland environment.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this unedited student sentence: 'Tomorrow we will seperately label every spesimen we studyed in the school libary.' Which option corrects all four spelling mistakes accurately?",
      choices: [
        "Tomorrow we will separately label every specimen we studied in the school library.",
        "Tomorrow we will seperateley label every specimen we studyed in the school libary.",
        "Tomorrow we will separately label every specimin we studied in the school liberry.",
      ],
      correct: 0,
      rubric: {
        what: "spelling Grade 4 words accurately and using dictionaries or spelling references independently when unsure",
        notYet:
          "Leaves frequent Grade 4 pattern and root misspellings unchecked without consulting a dictionary or spelling tool.",
        partly:
          "Applies familiar suffix rules accurately in drafts but relies solely on automatic spell-check without checking guide words or real-word typos.",
        yes:
          "Spells Grade 4 vocabulary accurately across independent writing and verifies uncertain words using print or digital references.",
      },
    },
  },

  "ccss.writing.4.l.3": {
    materials:
      "three-dial writer's board (Word Precision, Punctuation Effect, Register/Audience) and paired revision drafts",
    stimulus:
      "Draft Announcement — School Repair Café Proposal:\nVersion A (Casual group chat): Hey guys!! Our club wants to fix broken stuff like bikes and backpacks on Saturday—super cool right?! Bring junk so we don't trash it.\nAudience Goal: A formal written proposal asking Principal Okafor for permission to hold a Saturday Student Repair Café in the cafeteria.",
    teach:
      "Skilled fourth-grade writers tune three language dials together to match their task, purpose, and audience: precise words, purposeful punctuation, and fitting register. In Version A, casual greetings ('Hey guys!!'), vague nouns ('broken stuff', 'junk'), and double punctuation ('?!') fit a quick group chat with friends, not a formal proposal to a principal. When writing to Principal Okafor, dial all three settings at once: replace vague words with exact ones ('torn backpacks, loose bicycle chains'), trade frantic marks for calm periods, and shift into respectful formal English.",
    guided: {
      prompt:
        "Look at Version A and the Audience Goal (a formal proposal to Principal Okafor). Which opening sentence adjusts word choice, punctuation, AND formality together to fit the goal?",
      choices: [
        "Hey Principal Okafor!! Can our club fix broken stuff in the lunchroom on Saturday?!",
        "Dear Principal Okafor, our club wants to do cool things with old junk—please let us!",
        "Dear Principal Okafor, our fourth-grade sustainability club requests permission to host a supervised Student Repair Café in the cafeteria on Saturday morning.",
      ],
      correct: 2,
      hint: "Look for respectful formal language, specific nouns instead of 'stuff', and calm, standard punctuation.",
    },
    practice: {
      prompt:
        "A student revised a proposal line to read: 'Volunteers will mend torn backpack straps, tighten loose bicycle brakes, and glue wooden puzzle boxes.' Which specific improvement did this revision make compared to 'fix broken stuff'?",
      choices: [
        "It replaced vague wording with precise verbs and concrete nouns so the principal can picture the exact repairs",
        "It added informal slang and exclamation marks to sound louder in the cafeteria",
        "It shortened the sentence by removing all mention of what volunteers will actually do",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each revision decision in the Repair Café proposal to the language dial it tunes.",
      pairs: [
        ["Changing 'broken stuff' to 'loose bicycle brakes and torn straps'", "Word precision"],
        ["Replacing 'right?!' with a calm period at the end of a request", "Punctuation for effect"],
        ["Replacing 'Hey guys' with 'Dear Principal Okafor'", "Formal register for audience"],
        ["Adding an em-dash for dramatic pause in an assembly skit", "Punctuation for effect"],
      ],
    },
    check: {
      prompt:
        "Suppose the Repair Café is approved and you now need a lively hallway poster inviting fourth graders to attend. How should your three language dials shift from the principal's letter?",
      choices: [
        "Keep stiff legal phrases and hide the event time in tiny footnotes",
        "Use energetic yet clear wording, an inviting exclamation point for excitement, and friendly student-centered phrasing",
        "Switch back to vague words like 'stuff' and 'junk' so students have to guess what the event is",
      ],
      correct: 1,
    },
    reteach:
      "Before sending or publishing any piece, check your Writer's Mixing Board—three sliders working together. Slider 1 (Words): Did I choose exact words so nobody wonders what 'thing' or 'stuff' means? Slider 2 (Punctuation): Does every period, dash, question mark, or exclamation point create the exact feeling my piece needs? Slider 3 (Register): Does my voice sound right for who is reading it—formal for an administrator or public report, friendly and conversational for classmates? Moving all three sliders in harmony makes your writing unmistakable.",
    transfer: {
      setting: "Neighborhood park newsletter",
      prompt:
        "You are turning casual scout-meeting notes ('Yo, the creek bridge has a super wobbly plank!! Somebody's gonna trip!') into an informative safety notice for the town park director. Which revision tunes words, punctuation, and register together?",
      choices: [
        "Dear Park Director, one cedar plank on the west creek footbridge has loosened and shifts underfoot; we recommend inspecting it before weekend hikers arrive.",
        "Hey Park Director! That super wobbly thing on the bridge is bad news—fix it soon!!",
        "Dear Park Director, there is some stuff on a bridge somewhere that might be kind of weird.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three student revisions of 'Our club did a really good job making old stuff work again!!' intended for a formal newsletter read by parents and local sponsors. Which revision aligns precise vocabulary, punctuation effect, and formal register?",
      choices: [
        "Our club did a super nice job fixing tons of junk on Saturday!!",
        "Student volunteers restored fourteen bicycles, sewn tote bags, and classroom board games during Saturday's Repair Café.",
        "We totally crushed it—broken stuff got fixed so fast, right?!",
      ],
      correct: 1,
      rubric: {
        what: "coordinating word precision, punctuation effect, and formal or informal register to fit purpose and audience",
        notYet:
          "Keeps vague wording, mismatched punctuation, or informal slang inside formal writing tasks without adapting for audience.",
        partly:
          "Adjusts one element such as greeting formality while leaving vague nouns or overly casual punctuation unchanged.",
        yes:
          "Revises drafts thoughtfully so word precision, punctuation choices, and register all support the stated purpose and audience.",
      },
    },
  },

  "ccss.writing.4.l.3a": {
    materials:
      "shades-of-meaning verb gradient cards (e.g., `stroll / stride / march / sprint`), vague-word alert flags (`thing`, `stuff`, `nice`, `went`), and draft highlighters",
    stimulus:
      "Unrevised Draft — County Fair Kite Festival:\n(1) People went across the grassy hill carrying big kites and lots of stuff.\n(2) When a nice wind came, Elena's kite moved high into the sky.\n(3) Her brother held the string thing tight so it would not get away.\n(4) A small dragon kite went quickly back and forth near the oak trees.",
    teach:
      "Precise words let your reader picture the exact scene in your mind instead of a blurry outline. Watch out for tired, empty words like `thing`, `stuff`, `nice`, `big`, and `went`—they tell almost nothing. Swap vague nouns for exact ones (`string thing` → `wooden spool`, `lots of stuff` → `extra tail ribbons and spare spars`), and choose exact verbs along a shade-of-meaning scale: did the crowd `stroll` lazily, `stride` purposefully, or `sprint` across the hill? One sharp verb does the job of three fuzzy words.",
    guided: {
      prompt:
        "Look at Sentence 3 of the Kite Festival draft: 'Her brother held the string thing tight so it would not get away.' Which revision replaces the vague words with the most precise Grade 4 language?",
      choices: [
        "Her brother gripped the wooden kite spool tightly so the gust would not yank it free.",
        "Her brother kept hold of the long stuff really well so the thing stayed around.",
        "Her brother had the nice string piece so nothing bad happened to it.",
      ],
      correct: 0,
      hint: "Look for an exact verb instead of 'held', a specific noun instead of 'string thing', and a vivid action instead of 'get away'.",
    },
    practice: {
      prompt:
        "In Sentence 4 ('A small dragon kite went quickly back and forth near the oak trees.'), which verb swap expresses sharp, sudden side-to-side motion most precisely?",
      choices: [
        "drifted lazily",
        "darted and dipped",
        "walked slowly",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each near-synonym verb to the exact shade of movement it conveys to a reader.",
      pairs: [
        ["strolled", "Walked slowly and casually without any rush"],
        ["marched", "Walked with firm, steady, rhythmic steps"],
        ["scampered", "Moved in light, quick little steps"],
        ["trudged", "Walked heavily with tired effort"],
      ],
    },
    check: {
      prompt:
        "Look at Sentence 2 ('When a nice wind came, Elena's kite moved high into the sky.'). Which revision conveys the exact strength of the wind and upward motion most vividly?",
      choices: [
        "When some good air showed up, Elena's kite went up into the blue area.",
        "When a really nice breeze happened, Elena's kite got pretty tall in the air.",
        "When a brisk afternoon gust swept across the ridge, Elena's diamond kite soared above the bleachers.",
      ],
      correct: 2,
    },
    reteach:
      "Play the 'Camera-Lens Test' on your rough draft. Read one sentence and ask: if a movie camera filmed ONLY the words I wrote, would the director know what to show? If you wrote 'People went across the hill with stuff,' the camera sees a fog! Zoom the lens in: replace `people` with `kite flyers`, `went` with `strode` or `jogged`, and `stuff` with `nylon sails and spare poles`. Testing near-synonyms like `whispered` vs. `muttered` vs. `announced` helps you pick the exact word that matches your meaning.",
    transfer: {
      setting: "School science-museum brochure",
      prompt:
        "A draft museum caption reads: 'The big dinosaur skeleton has sharp things in its mouth for eating food.' Which revision uses precise words to convey the exact scientific idea?",
      choices: [
        "The really nice giant dinosaur model has lots of pointy stuff inside its mouth.",
        "The towering tyrannosaur skeleton displays serrated six-inch teeth built for tearing tough prey.",
        "The big bone exhibit has hard parts in its head so it could eat different things.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this draft sentence from a sports report: 'After the rainstorm, the muddy soccer players went across the field toward the benches.' If the players are exhausted and dragging heavy cleats through thick mud, which near-synonym verb conveys that exact idea best?",
      choices: [
        "pranced",
        "glided",
        "trudged",
      ],
      correct: 2,
      rubric: {
        what: "replacing vague words with precise nouns, verbs, and exact shades of meaning",
        notYet:
          "Keeps generic words like 'thing', 'stuff', 'nice', or 'went' without selecting more specific alternatives.",
        partly:
          "Replaces obvious vague nouns like 'stuff' cleanly but struggles to distinguish subtle verb shades like 'strolled' versus 'marched'.",
        yes:
          "Upgrades vague wording with precise nouns and well-chosen near-synonyms that match the exact picture and nuance intended.",
      },
    },
  },

  "ccss.writing.4.l.3b": {
    materials:
      "punctuation-effect tone cards (Period = Steady Fact, Exclamation Point = Urgency/Excitement, Question Mark = Curiosity/Doubt, Em-Dash = Dramatic Pause or Sudden Twist) and auditorium script strips",
    stimulus:
      "Mystery Scene Draft — Backstage at Maple Auditorium:\nBase Line 1: The curtain rope moved on its own\nBase Line 2: Behind the painted cardboard castle stood only one object the missing brass trophy\nBase Line 3: Wait a minute, who unlocked the prop closet",
    teach:
      "Punctuation marks do much more than obey grammar rules—they act like musical directions that control how a line sounds and lands in the reader's ear. Ending Base Line 1 with a period (`The curtain rope moved on its own.`) feels eerie and matter-of-fact, whereas an exclamation point (`The curtain rope moved on its own!`) creates sudden alarm, and a question mark (`The curtain rope moved on its own?`) signals disbelief. An em-dash (`—`) creates a sharp dramatic pause right before a big reveal (`...stood only one object—the missing brass trophy!`), while overusing exclamation points on every line wears out their punch.",
    guided: {
      prompt:
        "Look at Base Line 2 in the Backstage Mystery scene: 'Behind the painted cardboard castle stood only one object the missing brass trophy'. Which punctuation choice creates a dramatic pause right before the surprise reveal?",
      choices: [
        "Behind the painted cardboard castle stood only one object—the missing brass trophy!",
        "Behind the painted cardboard castle stood only one object. The missing brass trophy.",
        "Behind the painted cardboard castle stood only one object? The missing brass trophy?",
      ],
      correct: 0,
      hint: "Choose the punctuation mark that snaps open a sudden pause right before naming what was hidden behind the castle.",
    },
    practice: {
      prompt:
        "Compare these two versions of Base Line 1: (A) 'The curtain rope moved on its own.' vs. (B) 'The curtain rope moved on its own!' How does switching from a period to an exclamation point change the effect on the reader?",
      choices: [
        "It turns the line into an uncertain question asking whether the rope is still backstage",
        "It slows the pacing into a sleepy, quiet description with no tension",
        "It raises urgency and surprise, signaling that the narrator is startled by what just happened",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each punctuated backstage line to the exact tone or effect its punctuation creates.",
      pairs: [
        ["The prop closet door stood slightly open.", "Calm, steady observation"],
        ["Someone moved the spotlight—just seconds ago!", "Sudden pause followed by shock"],
        ["You mean the stage cat pulled the velvet rope?", "Disbelief and amused surprise"],
        ["Watch out for the loose cable!", "Immediate alarm or warning"],
      ],
    },
    check: {
      prompt:
        "A fourth grader puts an exclamation point at the end of all nine sentences in a two-paragraph mystery scene. Why does revising most of them to periods strengthen the story's punctuation effect?",
      choices: [
        "Because fourth-grade mystery stories are forbidden from using any exclamation points",
        "Because saving the exclamation point for one peak moment makes that climax stand out sharply instead of blending into constant shouting",
        "Because periods make every sentence sound angry and loud",
      ],
      correct: 1,
    },
    reteach:
      "Read your sentence aloud like a voice actor and listen to how your voice moves at the punctuation mark. A period drops your voice firmly for calm facts. An exclamation point lifts volume and energy for urgent moments—save it for the real spikes so it keeps its power! A question mark lifts the end of the line for curiosity or disbelief. An em-dash (`—`) freezes the camera for half a beat so the words after it hit with extra spotlight.",
    transfer: {
      setting: "School newspaper science column",
      prompt:
        "You are finishing a column about a fourth-grade egg-drop contest and want a dramatic pause before announcing that the lightest parachute survived a three-story drop. Which line creates that effect best?",
      choices: [
        "When we opened the foam cup, we stared in silence—the shell did not have a single crack!",
        "When we opened the foam cup, we stared in silence. The shell did not have a single crack.",
        "When we opened the foam cup? We stared in silence, the shell did not have a single crack?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at Base Line 3 ('Wait a minute, who unlocked the prop closet'). Which version uses punctuation purposefully to show a sharp pause of sudden realization followed by an urgent question?",
      choices: [
        "Wait a minute. Who unlocked the prop closet.",
        "Wait a minute who unlocked the prop closet!",
        "Wait a minute—who unlocked the prop closet?",
      ],
      correct: 2,
      rubric: {
        what: "selecting punctuation marks (periods, exclamation points, question marks, dashes) intentionally for tone and pacing effect",
        notYet:
          "Uses identical end punctuation across every line or overuses exclamation points without matching punctuation to the intended mood.",
        partly:
          "Chooses an exclamation point or question mark for obvious emotions but needs help explaining how a dash or calm period shifts tone.",
        yes:
          "Selects punctuation purposefully to create contrast, pause, excitement, or calm clarity and explains how changing marks alters the effect.",
      },
    },
  },

  "ccss.writing.4.l.3c": {
    materials:
      "register sorting mats (Formal English vs. Informal Everyday Talk) and paired audience scenario cards",
    stimulus:
      "Two Fourth-Grade Communication Moments:\nMoment 1: Presenting your team's solar-car design to visiting city engineers during the school STEM showcase.\nMoment 2: Brainstorming snack ideas with three classmates at your small-group table before recess.\n\nDraft Request:\n• Casual version: 'Hey, could you guys hand over that extra glue stick real quick?'\n• Formal version: 'Excuse me, may our group borrow an additional glue stick for our display board?'",
    teach:
      "Neither formal English nor informal everyday talk is 'better' in every moment—strong fourth-grade communicators know which register fits the situation. Formal English uses complete sentences, precise vocabulary, and polite phrasing (`Excuse me, may we...`, `Our data indicates...`) and belongs in class presentations, letters to principals or civic leaders, and published reports. Informal talk allows contractions, casual greetings, and relaxed phrasing (`Hey, what if we try...?`) and fits small-group brainstorming, lunch-table conversation, or notes to close friends.",
    guided: {
      prompt:
        "Compare Moment 1 and Moment 2 in the stimulus. Which statement correctly matches each moment to its expected English register?",
      choices: [
        "Moment 1 uses casual slang because engineers prefer jokes, while Moment 2 requires formal speeches",
        "Moment 1 calls for formal English because you are presenting to visiting engineers, while Moment 2 fits informal talk with small-group classmates",
        "Both moments forbid any informal talk even during casual recess planning",
      ],
      correct: 1,
      hint: "Ask who the audience is in each situation: visiting community experts at a presentation versus three teammates chatting before recess.",
    },
    practice: {
      prompt:
        "A student is about to present a state-history diorama to parents and the school librarian. Which opening line uses formal English suited to that presentation?",
      choices: [
        "Good afternoon, everyone. Today I will explain how early river ferries connected towns across our valley.",
        "Yo everybody, check out this cool boat thing I threw together last night!",
        "So yeah, my project's kinda about boats and stuff that went across rivers.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Grade 4 communication situation into whether Formal English is expected or Informal Talk fits well.",
      pairs: [
        ["Presenting a science-fair conclusion to visiting judges", "Formal English expected"],
        ["Chatting with two partners while deciding poster colors", "Informal talk fits well"],
        ["Writing a thank-you note to the town mayor after a tour", "Formal English expected"],
        ["Trading quick jokes with a friend while waiting for the bus", "Informal talk fits well"],
      ],
    },
    check: {
      prompt:
        "Look at the Draft Request in the stimulus. Which rewrite turns 'Wanna come see our butterfly poster after lunch?' into a polite formal invitation for the school principal?",
      choices: [
        "Hey Principal, you gotta swing by after lunch to check out our butterflies!",
        "Come look at our butterfly poster right after lunch, okay?",
        "Dear Principal Morales, our fourth-grade class warmly invites you to view our monarch butterfly exhibit after lunch.",
      ],
      correct: 2,
    },
    reteach:
      "Think of language register like choosing clothes for the occasion: sweatpants fit a backyard game, while neat concert clothes fit an auditorium performance. Ask two quick questions before you speak or write: (1) Am I addressing a wider audience, an adult leader, or a formal publication? If yes, switch to Formal English—complete sentences, exact words, respectful greetings, no slang. (2) Am I brainstorming aloud with close teammates in a small group? Then relaxed, friendly informal English keeps ideas flowing comfortably.",
    transfer: {
      setting: "Local museum curator email",
      prompt:
        "Your class wants to ask a museum curator whether visitors may photograph fossil displays during next week's trip. Which email question fits the formal register expected here?",
      choices: [
        "Hey, are we allowed to snap a bunch of pics of the dino bones next Tuesday?",
        "Hello Dr. Chen, could you please let us know whether students are permitted to take non-flash photographs of the fossil exhibits during our Tuesday visit?",
        "Pics okay by the fossils Tuesday? Thx!",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Match a formal and an informal version of the SAME request—asking for five extra minutes to finish a math puzzle—to their exact situations. Which pairing is completely accurate?",
      choices: [
        "Formal (to a guest workshop leader): 'Excuse me, may our team have five additional minutes to complete our final proof?' | Informal (to a desk partner): 'Hey, let's take five more minutes to crack this last puzzle!'",
        "Formal (to a guest workshop leader): 'Hold up, give us five more minutes, okay?' | Informal (to a desk partner): 'I formally petition you for an extension of five minutes.'",
        "Formal (to a guest workshop leader): 'Wait a sec, we aren't done yet!' | Informal (to a desk partner): 'Wait a sec, we aren't done yet!'",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing contexts that call for formal English from informal ones and adjusting phrasing to fit each setting",
        notYet:
          "Uses casual slang or fragmented phrasing in formal presentations and letters without adapting for audience expectations.",
        partly:
          "Identifies formal versus informal settings accurately but leaves slang or contractions in a formal rewrite.",
        yes:
          "Accurately sorts formal and informal contexts and produces clear formal and informal versions matched to each audience.",
      },
    },
  },

  // =========================================================================
  // OPINION & ARGUMENT WRITING (5 skills)
  // =========================================================================

  "ccss.writing.4.w.1": {
    materials:
      "opinion-essay architecture map (Introduction + Stance, Grouped Reason Paragraphs + Facts, Linking Phrases, Aligned Conclusion) and student essay drafts",
    stimulus:
      "Student Opinion Essay — Washable Steel Lunch Trays:\nParagraph 1: Every school day, Maplewood Elementary throws away more than 420 foam lunch trays. Our school should switch to washable stainless-steel trays because they cut landfill waste and save money over time.\nParagraph 2: First, washable trays dramatically reduce school trash. Last year's cafeteria audit showed that foam trays filled twelve large garbage bags every week. In addition, foam never breaks down cleanly in local landfills.\nParagraph 3: Furthermore, steel trays save budget dollars after the first year. Although buying steel trays costs more upfront, the district would no longer pay $3,800 each year for disposable cases. For instance, nearby Cedar School recovered its startup cost within fourteen months.\nParagraph 4: Switching to washable stainless-steel trays is a practical investment that protects both our town's environment and our school's budget.",
    teach:
      "A complete Grade 4 opinion piece holds one clear point of view from the first paragraph to the last while backing it up with organized reasons and factual information. Notice how the 'Washable Steel Lunch Trays' essay fits every part together: Paragraph 1 introduces the topic and states the stance; Paragraphs 2 and 3 each group one distinct reason (landfill waste, then long-term cost) anchored in real numbers (`420 trays`, `twelve bags`, `$3,800`, `fourteen months`) and linked with rich transitions (`In addition`, `Furthermore`, `For instance`); Paragraph 4 closes by reinforcing the exact stance argued throughout.",
    guided: {
      prompt:
        "Read the full 'Washable Steel Lunch Trays' opinion essay in the stimulus. What makes Paragraphs 2 and 3 an effective Grade 4 opinion structure?",
      choices: [
        "They repeat the exact same complaint about foam color in both paragraphs without giving numbers",
        "They switch sides halfway through and argue that foam trays should stay forever",
        "Each body paragraph focuses on one grouped reason (waste reduction, then budget savings) and anchors it with concrete facts and transitions",
      ],
      correct: 2,
      hint: "Look at the topic sentence of Paragraph 2 and Paragraph 3, and notice what kind of proof appears inside each one.",
    },
    practice: {
      prompt:
        "Suppose a student wants to add a brand-new sentence inside Paragraph 3 of the essay: 'Also, I like pepperoni pizza on Fridays better than bean burritos.' Why should an editor cut that sentence?",
      choices: [
        "Because students are never allowed to mention cafeteria food in opinion essays",
        "Because it breaks Paragraph 3's budget focus and does not support the essay's point of view on steel trays",
        "Because it is a factual statistic that belongs in the introduction instead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each excerpt from the 'Washable Steel Lunch Trays' essay to its exact structural role in an opinion piece.",
      pairs: [
        ["Our school should switch to washable stainless-steel trays because they cut waste and save money.", "Clear opinion statement"],
        ["Foam trays filled twelve large garbage bags every week.", "Factual evidence backing a reason"],
        ["Furthermore, steel trays save budget dollars after the first year.", "Transition introducing a new grouped reason"],
        ["Switching to steel trays is a practical investment that protects our environment and budget.", "Aligned concluding statement"],
      ],
    },
    check: {
      prompt:
        "Which student draft demonstrates a consistent point of view supported by grouped reasons and factual information from introduction through conclusion?",
      choices: [
        "Our town should add a fenced dog park at Riverview Field. First, a fenced area keeps pets and cyclists safe—park rangers logged nine leash tangles on the bike path last spring. In addition, an enclosed lawn gives apartment dogs daily exercise space. Building a fenced dog park will make Riverview Field safer and more welcoming for everyone.",
        "Dogs are cute and sometimes bark loudly. I saw a golden retriever on Tuesday. Some people hate parks, so maybe we should build a skating rink instead of a dog park.",
        "Our town should build a dog park because dogs are great and everyone agrees with me. Also, I think dogs are super nice and really deserve a park because they are awesome.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Grade 4 opinion essay like a sturdy four-legged table. The tabletop is your clear opinion stated in the introduction. The legs are your grouped body paragraphs—one distinct reason per paragraph—each bolted down with real facts, measurements, or specific examples rather than empty feelings. Rich linking phrases (`In addition`, `For instance`, `Consequently`) act as cross-braces holding the pieces smoothly together, and the conclusion locks the table in place by reminding readers why your stance matters without changing sides.",
    transfer: {
      setting: "Student council proposal",
      prompt:
        "You are checking a classmate's opinion essay arguing that the school library should lend out chess sets during indoor recess. The essay has a strong stance, two facts about chess improving focus, and a clear conclusion—but both reasons are jumbled inside one messy sentence and one paragraph suddenly argues for longer summer vacation. Which revision plan fixes the essay most effectively?",
      choices: [
        "Keep the summer-vacation paragraph and delete all facts about chess so the draft feels shorter",
        "Change the opening stance to argue against indoor recess games altogether",
        "Cut the off-topic summer-vacation paragraph and separate the chess reasons into two focused, fact-backed paragraphs with clear transitions",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate this candidate body paragraph meant to support the opinion 'Fourth graders should care for a small class herb garden': 'First, tending classroom herbs strengthens science learning. For instance, students measure daily sprout height in millimeters and track how sunlight changes leaf color. In addition, recording watering schedules builds shared responsibility across table groups.' Why does this paragraph meet Grade 4 opinion standards?",
      choices: [
        "It replaces the author's opinion with an entertaining fictional dialogue about gardening",
        "It stays aligned with the thesis, groups related learning benefits clearly, uses connectors, and backs the reason with concrete details",
        "It avoids using any transitions or specific classroom examples so readers can guess the evidence",
      ],
      correct: 1,
      rubric: {
        what: "writing a complete opinion piece with a consistent stance, grouped reasons backed by facts, connectors, and an aligned conclusion",
        notYet:
          "States an opinion without factual reasons, drifts off-topic mid-piece, or ends with an unrelated or contradictory statement.",
        partly:
          "Maintains one stance and includes reasons, but groups unrelated ideas together or includes bare assertions without factual support.",
        yes:
          "Presents a clear, consistent point of view supported by logically grouped paragraphs, concrete facts, varied connectors, and an aligned ending.",
      },
    },
  },

  "ccss.writing.4.w.1a": {
    materials:
      "opinion-planner graphic organizer (Hook/Topic → Clear Stance → Idea Group 1 / Idea Group 2) and color-coded note sorting cards",
    stimulus:
      "Brainstorming Cards — Weekly Silent-Reading Courtyard Hour:\nCard 1: Sunlight and fresh air help students feel calmer while reading.\nCard 2: Wooden benches and shade umbrellas are already installed in the courtyard.\nCard 3: Twenty-five uninterrupted minutes lets fourth graders finish full chapters.\nCard 4: Quiet outdoor focus reduces hallway distractions during reading workshop.\nCard 5: Teachers can roll one portable book cart straight through the double doors.",
    teach:
      "A strong Grade 4 opinion introduction does two jobs right away: it introduces the topic clearly so any reader understands what is being debated, and it states an unmistakable opinion (your stance). Right alongside the opening, strong writers plan an organizational structure that groups related ideas together—never dumping random reasons in any order. Looking at the Courtyard Reading brainstorm cards, Cards 1, 3, and 4 all belong in a 'Focus & Calm Learning' group, while Cards 2 and 5 belong in an 'Easy Setup With Existing Space' group.",
    guided: {
      prompt:
        "Which opening introduces the courtyard-reading topic clearly AND states a clear fourth-grade opinion?",
      choices: [
        "Courtyards have benches and some kids like reading chapters in books.",
        "Fourth graders spend most of their reading block indoors, even though our school has a shaded courtyard just outside the hall. Our class should hold one silent-reading hour in the courtyard each week because it improves focus and uses space we already have.",
        "Here are five random cards about umbrellas, book carts, and sunlight.",
      ],
      correct: 1,
      hint: "Look for an opening that sets up the situation first and then takes a clear side with a preview of grouped ideas.",
    },
    practice: {
      prompt:
        "Look at Brainstorming Cards 1 through 5 in the stimulus. Which organizational plan groups related ideas most logically for two body paragraphs?",
      choices: [
        "Paragraph A: Cards 1 and 5 (Sunlight + book carts); Paragraph B: Cards 2 and 3 (Benches + finishing chapters)",
        "Paragraph A: All five cards in numerical order without grouping; Paragraph B: Repeat Card 1 again",
        "Paragraph A (Reading Focus): Cards 1, 3, and 4; Paragraph B (Ready-to-Use Setup): Cards 2 and 5",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each courtyard-reading brainstorm note into the paragraph group where it belongs.",
      pairs: [
        ["Twenty-five quiet minutes helps readers finish whole chapters.", "Group 1: Student focus and reading depth"],
        ["Shade umbrellas and wooden benches are already built outdoors.", "Group 2: Practical space and easy setup"],
        ["Fresh air lowers classroom noise and boosts calm concentration.", "Group 1: Student focus and reading depth"],
        ["One rolling book cart fits easily through the courtyard doors.", "Group 2: Practical space and easy setup"],
      ],
    },
    check: {
      prompt:
        "Why is 'Schools should consider outdoor reading, or maybe indoor reading is fine too, depending on whatever people like' a weak opinion statement for Grade 4?",
      choices: [
        "Because it never takes a clear, defendable stance for the reader to follow",
        "Because it is too short to contain a complete subject and verb",
        "Because opinion statements are supposed to hide the topic until the final paragraph",
      ],
      correct: 0,
    },
    reteach:
      "Before you write paragraph one, sort your brainstorm notes into labeled folders—just like organizing desk supplies! Every note about WHY the idea helps students goes in Folder 1; every note about HOW EASY OR PRACTICAL it is goes in Folder 2. Then build your introduction with a simple 1-2-3 formula: (1) Name the topic clearly in context, (2) State your exact position (`Our school should...`), and (3) Preview the organized groups you will unpack next.",
    transfer: {
      setting: "Neighborhood park suggestion box",
      prompt:
        "You are planning an opinion letter arguing that your neighborhood park should add a Little Free Library box. You have four notes: (a) encourages summer reading, (b) lets families trade outgrown books for free, (c) Scout volunteers offered to build the wooden box, (d) the park entrance already has a sturdy post. Which opening + grouped structure best fits your purpose?",
      choices: [
        "Open by saying books are fun, then mix Scout builders and summer reading randomly in one huge paragraph",
        "Open without mentioning the library box so the ending feels like a surprise twist",
        "Introduce the park's busy entrance, state that installing a Little Free Library box will serve families well, then group (a)+(b) under 'Community Reading Benefits' and (c)+(d) under 'Low-Cost Installation'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three opening paragraphs for an opinion piece on whether fourth graders should learn basic bike repair in PE or enrichment club. Which opening introduces the topic clearly, states a clear stance, and sets up a grouped plan?",
      choices: [
        "Many fourth graders ride bicycles to school, yet a flat tire or slipped chain can strand a rider blocks from home. Elementary schools should offer a basic bike-repair workshop because it builds hands-on safety skills and encourages greener commuting.",
        "I have a blue bicycle with silver handlebars and I popped my tire last August near the grocery store.",
        "Bike repair is an interesting topic that some people love and some people never think about at all.",
      ],
      correct: 0,
      rubric: {
        what: "introducing a topic clearly, stating an unmistakable opinion, and grouping related ideas into a purposeful plan",
        notYet:
          "Opens without introducing the topic or taking a clear side, or lists unrelated points without grouping them.",
        partly:
          "States a clear opinion in the opening but groups mixed ideas together without a clear structural plan.",
        yes:
          "Introduces the topic cleanly, states a clear opinion, and organizes related ideas into purposeful groups that serve the argument.",
      },
    },
  },

  "ccss.writing.4.w.1b": {
    materials:
      "Fact-vs-Bare-Claim sorting strips, evidence highlighter markers (Yellow = Reason, Blue = Fact/Detail), and Maplewood bike-rack audit notes",
    stimulus:
      "Opinion Draft — Shaded Bike Racks at Maplewood Elementary:\nStance: Maplewood Elementary should build a covered roof over the student bicycle racks.\nReason 1: Covered racks protect student bikes from weather damage.\n• Candidate A: Rain and sun are totally terrible and nobody likes riding a gross bike.\n• Candidate B: During last month's survey, 28 of 34 bike riders reported rusted chains or soaked seats after afternoon showers.\nReason 2: Dry, shaded racks encourage more students to bike to school.\n• Candidate C: After nearby Birchwood School added a metal canopy, daily bike ridership rose from 19 students to 41 within one semester.",
    teach:
      "In Grade 4 opinion writing, a reason alone is only half the bridge—you must anchor every reason in facts, measurements, or concrete details rather than another bare claim. Compare Candidate A and Candidate B under Reason 1: Candidate A ('Rain and sun are totally terrible') is just an emotional assertion with zero proof, whereas Candidate B cites a verifiable school survey (`28 of 34 bike riders reported rusted chains or soaked seats`). Concrete facts make skeptical readers take your opinion seriously.",
    guided: {
      prompt:
        "Look at Reason 1 in the Shaded Bike Racks draft. Why does Candidate B back up Reason 1 far better than Candidate A?",
      choices: [
        "Because Candidate B uses stronger exclamation words like 'gross' and 'terrible'",
        "Because Candidate B is shorter and avoids mentioning weather or bicycles",
        "Because Candidate B supplies a concrete survey count (28 of 34 riders) and specific weather damage (rusted chains, soaked seats) instead of a bare assertion",
      ],
      correct: 2,
      hint: "Look for verifiable numbers and specific physical details that actually prove weather damages the parked bikes.",
    },
    practice: {
      prompt:
        "Look at Candidate C under Reason 2 ('After nearby Birchwood School added a metal canopy, daily bike ridership rose from 19 students to 41 within one semester.'). What kind of support does Candidate C provide?",
      choices: [
        "A concrete, measurable comparison from a neighboring school that backs up the claim about ridership",
        "A bare personal preference without any factual information",
        "An unrelated story about how metal canopies are painted green",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each candidate support sentence into whether it is a Fact/Concrete Detail backing a reason or a Bare Assertion needing real proof.",
      pairs: [
        ["The east bike rack sits in direct sun for six hours and reaches 118°F on metal seats.", "Fact or concrete detail"],
        ["Shaded bike racks are obviously the smartest thing any school could ever build.", "Bare assertion without proof"],
        ["Three students walked bikes home last week because wet brake pads squeaked and slipped.", "Fact or concrete detail"],
        ["Everyone in fourth grade knows uncovered bike racks are just the worst.", "Bare assertion without proof"],
      ],
    },
    check: {
      prompt:
        "A classmate wrote: 'Reason: Adding a bike-rack roof lowers car traffic at dismissal. Support: Less traffic is really awesome because cars are annoying.' Which revision anchors that reason in factual detail?",
      choices: [
        "Less traffic is super important because nobody wants to sit around waiting forever.",
        "During our Tuesday traffic count, 22 more families drove to pickup on rainy days than on sunny days, stretching the car line two blocks past the crosswalk.",
        "I think driving cars near schools is boring and bikes are much cooler to look at.",
      ],
      correct: 1,
    },
    reteach:
      "Run the 'Prove It!' Test after every reason sentence in your opinion draft. Pretend a friendly skeptic taps your shoulder and asks, 'How do you know? Show me a fact, number, observation, or real example!' If your next sentence just repeats your opinion louder ('Because it's awesome and everybody knows it!'), you wrote a bare assertion. Replace it with something measurable or observable—a survey count, a specific example, a cost figure, or a documented observation.",
    transfer: {
      setting: "City library budget hearing",
      prompt:
        "You are writing to support adding large-print graphic novels to the children's room. Your reason is: 'Large-print books help more fourth graders read comfortably.' Which detail anchors that reason in factual information?",
      choices: [
        "Last quarter, the library's ten large-print mysteries were checked out 64 times and currently have an eleven-reader waiting list.",
        "Large-print books are definitely the very best books anyone could ever pick up.",
        "Reading books is fun, and libraries should always buy whatever kids ask for.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this opinion reason: 'Our school garden should install a rain barrel beside the tool shed to save tap water.' Which sentence best anchors this reason in concrete factual information?",
      choices: [
        "Rain barrels are really helpful and everyone agrees saving water is nice.",
        "A single half-inch rainstorm falling on our 400-square-foot shed roof can collect over 120 gallons of water—enough to water all six raised beds for a week.",
        "Our tool shed has a green door and sits next to the playground swings.",
      ],
      correct: 1,
      rubric: {
        what: "backing each opinion reason with verifiable facts, measurements, or concrete details rather than bare assertions",
        notYet:
          "Follows reasons only with repeated opinions, vague praise, or emotional assertions lacking concrete evidence.",
        partly:
          "Includes a factual detail for one reason but slips back into bare assertions or off-topic details on another reason.",
        yes:
          "Anchors every stated reason in specific facts, data, or concrete details and reliably distinguishes evidence from bare assertions.",
      },
    },
  },

  "ccss.writing.4.w.1c": {
    materials:
      "connector function cards (Example: `for instance`, Addition: `in addition`, Purpose: `in order to`, Cause/Result: `consequently`, `because`) and draft revision highlighters",
    stimulus:
      "Repetitive Draft — Classroom Composting Bin:\nOur fourth-grade wing should keep a sealed composting bin for fruit peels. Because food scraps make up almost half of cafeteria waste, composting cuts trash immediately. Because banana peels and apple cores turn into rich soil, our school garden gets free fertilizer. Because students sort scraps right after lunch, we learn real decomposition science. Because our janitor already moves bins to the garden gate, setup takes five minutes.",
    teach:
      "In third grade, simple links like `because` and `also` get ideas connected—but repeating `because` four times in one paragraph makes a Grade 4 argument sound choppy and robotic. Fourth graders choose phrase-level connectors matched to the exact logical job between ideas: use `for instance` or `for example` to introduce a concrete example, `in addition` or `furthermore` to stack another supporting point, `in order to` to explain a goal or purpose, and `as a result` or `consequently` to show an outcome.",
    guided: {
      prompt:
        "Look at the repetitive 'Classroom Composting Bin' draft. Which connector best opens the third sentence ('____, students can turn banana peels and apple cores into rich fertilizer for our garden.') when giving a concrete example of food-scrap reuse?",
      choices: [
        "For instance",
        "In contrast",
        "Nevertheless",
      ],
      correct: 0,
      hint: "The sentence gives specific items—banana peels and apple cores—that illustrate how scraps become garden soil.",
    },
    practice: {
      prompt:
        "Choose the phrase-level connector that accurately shows PURPOSE in this sentence: '____ keep fruit flies out of the hallway, our class will use a bin with a charcoal filter lid.'",
      choices: [
        "For instance,",
        "In order to",
        "In addition to",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Grade 4 opinion connector to the exact logical relationship it signals.",
      pairs: [
        ["For instance,", "Introduces a specific example backing a reason"],
        ["In addition,", "Adds another supporting point on the same side"],
        ["In order to", "Explains the goal or purpose behind an action"],
        ["As a result,", "Shows the effect or outcome of the previous fact"],
      ],
    },
    check: {
      prompt:
        "Which revised excerpt upgrades the repetitive 'because' links in the Classroom Composting draft while keeping the logic accurate?",
      choices: [
        "Composting cuts trash immediately. However, banana peels turn into rich soil. Meanwhile, setup takes five minutes.",
        "Composting cuts trash immediately. Instead, banana peels turn into rich soil. Although students sort scraps after lunch, setup takes five minutes.",
        "Composting cuts trash immediately; for instance, fruit peels and apple cores stay out of landfill bags. In addition, those scraps turn into rich soil in order to nourish our school garden.",
      ],
      correct: 2,
    },
    reteach:
      "Do not pick fancy transition words at random—each connector is a road sign telling your reader which way the logic turns! Pause between two sentences and ask what job Sentence 2 does for Sentence 1. Giving a real case? Post `For instance,`. Piling on another reason? Post `In addition,` or `Furthermore,`. Explaining why we take a step? Post `In order to`. Showing what happens next? Post `As a result,`. Vary your signs so you never repeat `because` or `also` back to back.",
    transfer: {
      setting: "School newsletter editorial",
      prompt:
        "Read two sentences from an editorial favoring a quiet puzzle corner in the cafeteria: 'A puzzle table helps noisy lunches feel calmer. ____, students who feel overwhelmed by loud chatter have a welcoming spot to recharge.' Which connector shows an outcome accurately?",
      choices: [
        "In contrast",
        "As a result",
        "In order to",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student wrote: 'Our library should add audiobooks. Also, listeners hear fluent phrasing. Also, readers can follow along in print copies. Also, students can enjoy longer novels.' Which revision upgrades the repetitive links accurately?",
      choices: [
        "Our library should add audiobooks. However, listeners hear fluent phrasing. Otherwise, readers can follow along in print copies.",
        "Our library should add audiobooks. Because listeners hear fluent phrasing. Because readers follow along in print copies.",
        "Our library should add audiobooks in order to support every kind of reader. For instance, listeners hear fluent phrasing while following print pages; in addition, they can explore longer novels with confidence.",
      ],
      correct: 2,
      rubric: {
        what: "linking opinions, reasons, and evidence with varied phrase-level connectors matched to logical relationships",
        notYet:
          "Repeats 'because' or 'also' mechanically across every sentence or drops in connectors that contradict the logic.",
        partly:
          "Uses one phrase-level connector like 'for instance' accurately but leaves repetitive links elsewhere in the draft.",
        yes:
          "Connects opinions, reasons, and facts with varied phrase-level transitions ('for instance', 'in order to', 'in addition', 'as a result') matched to exact logic.",
      },
    },
  },

  "ccss.writing.4.w.1d": {
    materials:
      "opinion-alignment check strips (Opening Stance vs. Closing Statement) and conclusion revision cards",
    stimulus:
      "Opinion Essay Summary — Sunday Library Hours:\nOpening Stance: Our neighborhood public library should open from 1:00 to 5:00 p.m. on Sundays so working families and fourth-grade researchers can access books and computers before the school week starts.\nBody Reasons: (1) Many parents work Saturdays, leaving Sunday as their only shared reading day. (2) Students working on Monday science projects need reliable internet and reference books.\n\nCandidate Conclusions:\n• Ending X: That is why Sunday afternoon hours would give families and students fair, dependable access to reading and research tools right when they need them most.\n• Ending Y: Also, the park across the street needs smoother basketball courts and taller maple trees.\n• Ending Z: On second thought, Sunday is a nice day to stay home, so maybe keeping the library locked is actually fine.",
    teach:
      "Your conclusion is the final handshake of your opinion piece: it must stay squarely in step with the opinion you argued from the start. A strong Grade 4 conclusion restates your stance in fresh words, pulls together the big takeaway from your reasons, and leaves the reader with a clear closing thought or call to action—just like Ending X. Avoid two classic conclusion traps: drifting onto a brand-new off-topic complaint (Ending Y) or contradicting your own stance at the finish line (Ending Z).",
    guided: {
      prompt:
        "Look at Candidate Endings X, Y, and Z in the Sunday Library Hours stimulus. Which ending stays aligned with the essay's opinion and reasons?",
      choices: [
        "Ending X, because it reinforces Sunday afternoon hours and ties back to family reading and student research",
        "Ending Y, because adding a brand-new complaint about basketball courts surprises the reader",
        "Ending Z, because questioning your own stance at the end shows you changed your mind mid-essay",
      ],
      correct: 0,
      hint: "Compare each candidate ending directly against the Opening Stance about Sunday afternoon library hours.",
    },
    practice: {
      prompt:
        "Why does Ending Y ('Also, the park across the street needs smoother basketball courts and taller maple trees.') weaken the Sunday Library Hours opinion essay?",
      choices: [
        "Because basketball courts are never mentioned in fourth-grade essays",
        "Because it repeats the exact wording of the opening thesis word for word",
        "Because it drifts onto an unrelated topic instead of closing the argument about Sunday library hours",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each candidate conclusion for the Sunday Library Hours essay to the exact evaluation it deserves.",
      pairs: [
        ["Opening the library on Sunday afternoons supports working families and prepares students for Monday's projects.", "Aligned conclusion tying back to stance and reasons"],
        ["In conclusion, libraries should paint their front doors bright blue and sell popcorn.", "Drifts into a brand-new unrelated claim"],
        ["Actually, nobody really needs Sunday library access anyway.", "Contradicts the author's stated opinion"],
        ["Giving our neighborhood four Sunday library hours is a smart way to keep learning open to every family.", "Aligned conclusion with fresh wording"],
      ],
    },
    check: {
      prompt:
        "A student ended an opinion essay arguing for later recess with the flat sentence: 'That is my essay, bye.' How should the student revise that ending for Grade 4?",
      choices: [
        "Change it to 'The end, thanks for reading my paper!' without mentioning recess",
        "Replace it with a concluding statement that echoes the stance on later recess and summarizes why students return sharper for afternoon lessons",
        "Add three unrelated facts about school bus schedules right after 'bye'",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Bookend Check' whenever you draft an opinion conclusion. Place your introduction's stance next to your final paragraph like two matching bookends on a shelf. Ask three quick questions: (1) Do both bookends support the exact SAME side? (2) Did I avoid dropping a brand-new unrelated wish in the final lines? (3) Did I echo my big takeaway in fresh words rather than copying sentence one word-for-word or writing 'The end'?",
    transfer: {
      setting: "School principal suggestion letter",
      prompt:
        "You wrote an opinion letter arguing that fourth graders should rotate classroom library helper jobs each month so every student builds responsibility and learns shelf organization. Which closing sentence aligns best with your letter?",
      choices: [
        "Rotating library helper roles monthly will let every fourth grader practice organization and take real pride in caring for our shared books.",
        "By the way, I also hope the cafeteria serves blueberry muffins next Thursday morning.",
        "So maybe only one student should keep the job all year since rotating takes effort.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this drifting conclusion from an opinion essay arguing that the town should add crosswalk beacons near Oak Street School: 'In summary, bright flashing beacons will protect young walkers—plus our town pool really needs a taller diving board this summer.' Which revision brings the conclusion cleanly back in step with the opinion?",
      choices: [
        "In summary, our town pool really needs a taller diving board so summer swimmers stay happy.",
        "In summary, Oak Street has many trees, houses, and sidewalks along the road.",
        "In summary, installing flashing crosswalk beacons on Oak Street is an urgent, affordable step that keeps student walkers visible every school morning.",
      ],
      correct: 2,
      rubric: {
        what: "writing a concluding statement or section explicitly aligned with the opinion and reasons presented",
        notYet:
          "Ends abruptly ('The end'), contradicts the opening opinion, or introduces an unrelated topic in the final lines.",
        partly:
          "Restates the opinion mechanically word for word without connecting back to the main reasons or offering a clear wrap-up.",
        yes:
          "Writes a purposeful conclusion in fresh language that stays aligned with the stated opinion and pulls together the argument's key reasons.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE & EXPLANATORY WRITING (4 skills)
  // =========================================================================

  "ccss.writing.4.w.2a": {
    materials:
      "informative-outline strips (Introduction, Section Headings, Grouped Facts, Visual/Caption Box) and bee-hive fact sorting cards",
    stimulus:
      "Informative Report Plan — How Honeybees Protect and Cool Their Hive:\nUnorganized Facts:\n• Worker bees fan their wings rapidly near the entrance to pull warm air outward.\n• Guard bees inspect incoming bees by scent to keep wasps and robber bees out.\n• On scorching afternoons, bees carry water droplets inside and spread them across wax cells to evaporate heat.\n• A healthy hive holds roughly 40,000 bees working in specialized jobs.\n• Bees seal narrow wall cracks with sticky tree resin called propolis to block cold drafts and germs.",
    teach:
      "Strong Grade 4 informative writing does not dump facts into one giant wall of text—it introduces the topic clearly, sorts related facts into logical paragraphs and sections, and uses headings, diagrams, or captions whenever visuals help readers grasp how something works. In the Honeybee Hive notes, grouping the fanning-wings and water-evaporation facts under a heading like 'Built-In Air Conditioning' and the guard-bee and propolis facts under 'Defending the Colony' makes the whole report immediately clear, especially beside a labeled hive-airflow diagram.",
    guided: {
      prompt:
        "Look at the five unorganized Honeybee Hive facts. Which pair of section headings groups the related facts most logically?",
      choices: [
        "'Interesting Insect Colors' and 'Random Hive Numbers'",
        "'Cooling the Hive on Hot Days' and 'Guarding and Sealing the Colony'",
        "'Why Honey Tastes Good' and 'How Bears Climb Trees'",
      ],
      correct: 1,
      hint: "Notice that two facts describe lowering hive temperature while two other facts describe keeping intruders and drafts out.",
    },
    practice: {
      prompt:
        "Which visual addition would BEST aid reader comprehension inside the section 'Cooling the Hive on Hot Days'?",
      choices: [
        "A labeled cross-section diagram with blue and red arrows showing cool air drawn in and warm air fanned out of the hive entrance",
        "A decorative border of cartoon smiley faces drawn around the title",
        "A random photograph of an empty wooden table with a jar of store-bought jam",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each informative fact or text feature to the exact section of the Honeybee Hive report where it belongs.",
      pairs: [
        ["A healthy hive holds roughly 40,000 bees in specialized roles.", "Topic introduction"],
        ["Bees spread water droplets across wax cells to evaporate heat.", "Section: Cooling the Hive"],
        ["Guard bees check incoming visitors by scent at the doorway.", "Section: Defending the Colony"],
        ["Labeled arrow diagram showing wing-fanning airflow.", "Visual feature aiding 'Cooling the Hive'"],
      ],
    },
    check: {
      prompt:
        "Which topic introduction opens the Honeybee Hive report most clearly for fourth-grade readers?",
      choices: [
        "Bees buzz and can sting you if you wave your hands near flowers.",
        "I once saw a beehive in my uncle's barn and thought it looked neat.",
        "Inside a busy honeybee colony of 40,000 workers, survival depends on teamwork—especially keeping the hive at a steady temperature and defending it from outside threats.",
      ],
      correct: 2,
    },
    reteach:
      "Picture an informative report like a well-designed museum exhibit. At the doorway sits the Introduction telling visitors what the whole exhibit explains. Each room is a Section with a clear Heading sign overhead so readers know what topic lives inside that room. Finally, ask: 'Would a labeled diagram, chart, or captioned photo help a reader picture this faster than words alone?' Only add visuals that teach real information directly linked to that section.",
    transfer: {
      setting: "Science-fair informational tri-fold",
      prompt:
        "You are organizing an informative board about how suspension bridges stay standing. You have facts about steel cables, concrete towers, and wind stability. Which structure and visual plan helps visitors understand the science best?",
      choices: [
        "Paste all ten facts in one unlabeled column and add clip art of random yellow school buses",
        "Open with an overview of suspension bridges, separate facts into 'Towers and Anchorages', 'Suspension Cables', and 'Handling Strong Wind', and include a labeled force-arrow bridge diagram",
        "Use mysterious one-word headings like 'Stuff', 'More', and 'Extra' so visitors have to hunt for each fact",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student is drafting an informative report about monarch butterfly migration with two sections: 'The Autumn Journey South' and 'Winter Shelters in Mountain Forests'. Which added visual and placement follows Grade 4 informative standards best?",
      choices: [
        "Place a migration route map with directional arrows and mileage labels directly inside 'The Autumn Journey South'",
        "Place a fictional comic strip about a talking frog inside 'Winter Shelters in Mountain Forests'",
        "Skip all headings and merge every fact about flight routes, milkweed diet, and winter trees into one single 20-sentence paragraph",
      ],
      correct: 0,
      rubric: {
        what: "introducing an informative topic clearly, grouping related facts into headed sections, and adding helpful visuals",
        notYet:
          "Mixes unrelated facts in one unheaded block or adds decorative pictures that do not explain the topic.",
        partly:
          "Groups related facts into paragraphs with basic headings but adds a vague introduction or a visual that lacks helpful labels.",
        yes:
          "Introduces the topic clearly, organizes related information into logical paragraphs with descriptive headings, and pairs sections with visuals that aid comprehension.",
      },
    },
  },

  "ccss.writing.4.w.2b": {
    materials:
      "five-type evidence deck (Fact, Definition, Concrete Detail, Quotation, Example) and sea-otter research note strips",
    stimulus:
      "Informative Draft — Sea Otters and Kelp Forests:\nTopic Sentence: Sea otters play a vital role in keeping Pacific kelp forests healthy.\nAvailable Research Notes:\n1. Definition: A keystone species is an animal whose daily habits keep an entire habitat balanced.\n2. Fact: Sea otters eat roughly 25 percent of their body weight each day, mostly spiny sea urchins.\n3. Concrete Detail: An otter floats on its back, balances a flat stone on its chest, and cracks clam shells against the rock.\n4. Quotation: Marine biologist Dr. Lena Cho notes, \"Without otters trimming urchin populations, dense kelp groves can vanish into bare rock.\"\n5. Example: Along Monterey Bay, returning otter rafts helped underwater kelp canopies regrow within a decade.",
    teach:
      "Strong fourth-grade informative paragraphs grow a topic from multiple angles instead of repeating one kind of sentence over and over. Look at the five support tools in the Sea Otter notes: facts give verifiable numbers (`25 percent of body weight`), definitions unlock key terms (`keystone species`), concrete details help readers visualize real behavior (`balances a flat stone on its chest`), quotations bring in an expert's exact voice (`Dr. Lena Cho notes...`), and examples point to a real place or event (`Monterey Bay`). Matching each type of support to the right paragraph makes your explanation rich and authoritative.",
    guided: {
      prompt:
        "Look at the five Sea Otter research notes. A student is writing a paragraph explaining WHY scientists call sea otters a 'keystone species'. Which combination of three distinct support types develops that paragraph strongest?",
      choices: [
        "Repeating 'Sea otters are really furry and cute' three different ways",
        "Listing only three random measurements of ocean water depth without mentioning otters or kelp",
        "Combining Note 1 (definition of keystone species), Note 2 (fact about eating sea urchins), and Note 4 (Dr. Cho's quotation about kelp disappearing without otters)",
      ],
      correct: 2,
      hint: "Look for a blend that defines the key term, backs it with a quantitative fact, and includes an expert quotation directly linked to kelp balance.",
    },
    practice: {
      prompt:
        "Which research note from the stimulus belongs in a separate section titled 'Clever Underwater Tool Use' rather than a section titled 'Protecting Kelp Forest Balance'?",
      choices: [
        "Note 1: Definition of a keystone species",
        "Note 3: Concrete detail about floating on its back and cracking clam shells against a chest stone",
        "Note 5: Example of Monterey Bay kelp canopies regrowing after otters returned",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sea-otter research note to the exact kind of informative development tool it represents.",
      pairs: [
        ["A keystone species is an animal whose habits keep an entire habitat balanced.", "Definition"],
        ["Marine biologist Dr. Lena Cho notes, \"Without otters... kelp groves can vanish.\"", "Quotation"],
        ["Along Monterey Bay, returning otter rafts helped kelp canopies regrow.", "Real-world example"],
        ["Sea otters eat roughly 25 percent of their body weight each day.", "Verifiable fact"],
      ],
    },
    check: {
      prompt:
        "Read this thin draft paragraph: 'Sea otters stay warm in cold Pacific water. The ocean is chilly. Their fur helps them stay warm.' Which revision develops the topic using at least two new types of concrete support (fact + concrete detail)?",
      choices: [
        "Sea otters stay warm in chilly Pacific water because they have the thickest fur of any mammal—up to one million hairs per square inch—and they blow tiny air bubbles into their undercoat to trap body heat like a dry blanket.",
        "Sea otters stay warm in cold Pacific water because cold water feels icy and otters prefer feeling cozy all afternoon.",
        "Sea otters stay warm in cold Pacific water, and also whales, dolphins, and sharks live in the Pacific Ocean too.",
      ],
      correct: 0,
    },
    reteach:
      "Think of building an informative paragraph like packing a balanced lunchbox—you do not pack five identical crackers! Aim to mix at least three kinds of informative support across your piece: (1) a clear Fact or number, (2) a Definition for any unfamiliar subject word, (3) a Concrete Detail showing what it looks or feels like, (4) a short Expert Quotation, or (5) a Real Example. Then double-check that every piece of support actually belongs under that paragraph's heading.",
    transfer: {
      setting: "Class geology field guide",
      prompt:
        "You are expanding a field-guide paragraph on igneous rocks that currently says only: 'Igneous rocks form from cooled melted rock.' Which added bundle develops the paragraph using a definition, a concrete detail, and a real example?",
      choices: [
        "Igneous rocks are heavy. Many people collect them on hikes. Some igneous rocks sit in museum cases.",
        "Rocks can also be sedimentary or metamorphic, and gemstones look sparkly in jewelry stores.",
        "Geologists call melted rock beneath Earth's crust magma; when magma cools slowly underground, it forms speckled crystals visible to the naked eye—for example, the gray granite cliffs of Yosemite Valley.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate this paragraph from a fourth grader's informative essay on prairie dogs: 'Prairie dogs build branching underground burrows called towns. A burrow system is a network of tunnels with separate chambers for sleeping, nursing pups, and listening for predators. According to park naturalist Samuel Reyes, \"One alert bark from a sentry prairie dog sends an entire colony underground within moments.\" For example, visitors at Badlands National Park often watch sentries pop up from dirt mounds to scan the grass for hawks.' Which types of informative support appear together in this paragraph?",
      choices: [
        "Only personal opinions with no factual details",
        "A definition, a concrete structural detail, an expert quotation, and a specific real-world example all matched to the topic",
        "Only a chronological fairy tale about a talking prairie dog",
      ],
      correct: 1,
      rubric: {
        what: "developing an informative topic with a mix of facts, definitions, concrete details, quotations, and examples matched to each section",
        notYet:
          "Repeats general statements with only one thin detail or places facts into paragraphs where they do not belong.",
        partly:
          "Adds two accurate facts or examples to a section but relies on one type of support without defining terms or adding concrete details.",
        yes:
          "Develops informative sections richly using at least three distinct types of support (facts, definitions, concrete details, quotations, examples) aligned to each paragraph.",
      },
    },
  },

  "ccss.writing.4.w.2c": {
    materials:
      "informative-linking bridge strips (Addition: `another`, `also`; Example: `for example`; Cause: `because`, `therefore`; Contrast: `in contrast`) and glacier fact cards",
    stimulus:
      "Choppy Draft — How Glaciers Carve Valleys:\nGlaciers are thick rivers of compressed snow and ice. They creep downhill under their own immense weight. Moving ice scrapes granite boulders along the valley floor. It carves wide U-shaped valleys over thousands of years. Narrow mountain rivers usually slice V-shaped canyons. Glaciers leave behind piles of mixed gravel and boulders called moraines. Yosemite Valley in California displays smooth curved cliffs carved by ancient ice.",
    teach:
      "Even when every fact in an informative paragraph is accurate, jumping from sentence to sentence with zero linking words makes readers work too hard to see the thread. Linking words and phrases (`another`, `also`, `for example`, `because`, `in contrast`) act like handoffs between facts inside the same category. Notice how inserting `Because` connects the weight of ice to downhill movement, `In contrast` highlights how rivers carve V-shapes differently from U-shaped glaciers, and `For example` signals that Yosemite Valley illustrates the previous claim.",
    guided: {
      prompt:
        "Look at these two consecutive facts in the Glacier draft: 'It carves wide U-shaped valleys over thousands of years. ____, narrow mountain rivers usually slice V-shaped canyons.' Which linking phrase signals the difference between glaciers and rivers?",
      choices: [
        "For example",
        "In contrast",
        "Also",
      ],
      correct: 1,
      hint: "Notice that one landform is U-shaped and the other is V-shaped—choose the link that highlights a contrast.",
    },
    practice: {
      prompt:
        "Now link the final two ideas in the Glacier draft: 'Moving glaciers polish steep granite walls as they slide downhill. ____, Yosemite Valley in California displays smooth curved cliffs carved by ancient ice.' Which connector fits best?",
      choices: [
        "Because",
        "However",
        "For example",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each informative linking word or phrase to the exact relationship it signals between facts.",
      pairs: [
        ["Another clue geologists study is a pile of glacier boulders called a moraine.", "Adds one more fact within the same category"],
        ["For example, Yosemite Valley shows curved cliffs carved by ancient ice.", "Introduces a specific illustration of a general fact"],
        ["Because compressed ice weighs millions of tons, glaciers creep downhill.", "Signals a cause explaining why something happens"],
        ["In contrast, fast mountain rivers slice narrow V-shaped canyons.", "Highlights a difference between two related things"],
      ],
    },
    check: {
      prompt:
        "Which revised pair of sentences links a cause and effect accurately using the glacier notes?",
      choices: [
        "Because moving ice drags heavy granite boulders across the valley floor, glaciers scrape out wide U-shaped valleys over thousands of years.",
        "For example, moving ice drags heavy granite boulders across the valley floor, although glaciers scrape out wide U-shaped valleys.",
        "Another moving ice drags heavy granite boulders across the valley floor, in contrast glaciers scrape out valleys.",
      ],
      correct: 0,
    },
    reteach:
      "Read two neighboring facts aloud and ask, 'How is Fact 2 related to Fact 1?' Think of four quick bridges: (1) Stacking a similar detail? Use `also` or `another`. (2) Giving a real case of what you just said? Use `for example`. (3) Explaining WHY Fact 1 happens? Use `because` or `as a result`. (4) Showing how two things differ? Use `in contrast` or `however`. Picking the bridge that fits the real relationship keeps your explanation crystal clear.",
    transfer: {
      setting: "Class weather-patterns booklet",
      prompt:
        "You are editing an informational paragraph about cloud types: 'Cumulus clouds look puffy like cotton balls and usually signal fair weather. ____, flat gray stratus clouds stretch across the sky like a blanket and often bring light drizzle. ____ clue of approaching storms is a towering dark cumulonimbus cloud.' Which pair of connectors completes both blanks accurately?",
      choices: [
        "Because / For example",
        "Also / Because",
        "In contrast / Another",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this unlinked paragraph about desert cacti: 'Saguaro cacti store rainwater inside pleated green stems. The ribs expand like an accordion after a rainstorm. Shallow roots spread wide just under the soil to soak up light showers. Waxy outer skin slows water evaporation.' Which revised version weaves the facts together with accurate, varied informative connectors?",
      choices: [
        "Saguaro cacti survive drought because they store rainwater inside pleated green stems that expand like an accordion after a rainstorm. In addition, shallow roots spread wide just under the soil to soak up light showers. Another helpful feature is waxy outer skin, which also slows water evaporation.",
        "Saguaro cacti survive drought. However, they store rainwater. For example, shallow roots spread wide. Because waxy outer skin.",
        "Saguaro cacti survive drought in contrast to pleated green stems. Otherwise, shallow roots spread wide. Meanwhile, waxy skin disagrees with rain.",
      ],
      correct: 0,
      rubric: {
        what: "linking ideas within informational categories using varied transitions matched to addition, example, cause, and contrast",
        notYet:
          "Lists informational facts as disconnected statements or drops in transitions that clash with the relationship between ideas.",
        partly:
          "Connects facts with one familiar link such as 'also' or 'because' but repeats it or misses cause and contrast links.",
        yes:
          "Links facts smoothly within categories using accurate transitions ('another', 'for example', 'also', 'because', 'in contrast') aligned to each relation.",
      },
    },
  },

  "ccss.writing.4.w.2d": {
    materials:
      "domain-vocabulary swap cards (Everyday Phrase → Subject-Area Term) and a hydroelectric-dam labeled glossary strip",
    stimulus:
      "Loose Student Draft — How a Hydroelectric Dam Makes Power:\n(1) Workers build a giant wall across a river so a big pool of water collects behind it.\n(2) Falling water rushes down a wide pipe and pushes a giant spinning wheel.\n(3) That wheel turns a special machine that makes electricity.\n(4) Metal wires that let electricity pass easily carry the power to homes, while rubber covers block shocks.",
    teach:
      "Informative authors teach readers with the subject's own exact vocabulary—not fuzzy everyday stand-ins. Look at the loose draft about hydroelectric dams: instead of 'a big pool of water', engineers call that stored water a `reservoir`; instead of 'a giant spinning wheel', say `turbine`; instead of 'a special machine that makes electricity', say `generator`; and instead of 'wires that let electricity pass easily' and 'rubber covers', use `conductors` and `insulators`. Pair a brand-new domain word with a quick built-in clue so every fourth grader learns the real term effortlessly.",
    guided: {
      prompt:
        "Look at Sentence 1 and Sentence 2 in the Hydroelectric Dam draft. Which pair of domain-specific terms accurately replaces 'a big pool of water' and 'a giant spinning wheel'?",
      choices: [
        "canyon / steering wheel",
        "puddle / windmill",
        "reservoir / turbine",
      ],
      correct: 2,
      hint: "Choose the engineering nouns used specifically for water stored behind a dam and the bladed wheel spun by falling water.",
    },
    practice: {
      prompt:
        "In Sentence 4 ('Metal wires that let electricity pass easily carry the power to homes, while rubber covers block shocks.'), which revision replaces the loose descriptions with accurate fourth-grade science vocabulary?",
      choices: [
        "Copper conductors carry electric current along transmission lines to homes, while thick rubber insulators wrap the cables safely.",
        "Shiny metal strings move power stuff to houses, while bouncy rubber jackets keep zaps away.",
        "Metal evaporators push electric magnets to homes, while thick rubber sediments wrap the cables.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each loose everyday phrase to the precise Grade 4 domain-specific term that replaces it accurately.",
      pairs: [
        ["The giant lake stored behind a dam", "reservoir"],
        ["Slow wearing away of riverbanks by moving water", "erosion"],
        ["Tiny bits of sand and silt carried downstream", "sediment"],
        ["A material that blocks electricity from flowing through", "insulator"],
      ],
    },
    check: {
      prompt:
        "Which revised version of Sentence 3 ('That wheel turns a special machine that makes electricity.') uses accurate subject vocabulary AND explains how the process works cleanly?",
      choices: [
        "That big spinning thing turns a neat box that does cool electrical stuff.",
        "The spinning turbine drives a generator, which converts the energy of moving water into electrical energy.",
        "The spinning habitat drives a watershed, which converts rain into electrical clouds.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you finish a first informative draft, do a 'Scientist/Historian Word Upgrade'. Circle any everyday filler like `big pool`, `spinning thing`, `dirt washing away`, or `special machine`. Open your class glossary or source notes and ask: 'What exact word do real scientists, engineers, or historians call this?' Swap in that precise domain term—like `reservoir`, `turbine`, `erosion`, or `conductor`—and make sure the sentence uses the term accurately rather than dropping in a fancy word that means something else.",
    transfer: {
      setting: "Watershed diorama placard",
      prompt:
        "You are revising a diorama label that currently says: 'Rain falls on the hills and washes tiny dirt pieces into the creek, which makes the mud pile up at the mouth of the river.' Which revision upgrades the explanation with precise Earth-science vocabulary?",
      choices: [
        "Rain falls across the watershed, causing erosion that carries loose sediment downstream until it is deposited as a river delta.",
        "Rain falls on the big hills and pushes messy wet stuff into the creek until it stops at the bottom.",
        "Rain falls across the generator, causing conductors to carry insulated turbines into the creek.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three student explanations of the water cycle's cloud-forming step. Which explanation uses precise Grade 4 subject-area vocabulary accurately?",
      choices: [
        "Warm wet air floats way up into the cold sky and turns back into tiny water blobs that bunch together.",
        "As warm water vapor rises and cools high in the atmosphere, condensation turns the invisible gas back into millions of liquid water droplets that form clouds.",
        "As warm erosion rises into the habitat, electricity turns the solid sediment into floating gas rivers.",
      ],
      correct: 1,
      rubric: {
        what: "replacing everyday loose wording with accurate Grade 4 domain-specific vocabulary to explain a topic clearly",
        notYet:
          "Relies on vague everyday substitutes ('big wall', 'spinning thing', 'dirt pieces') or misuses technical terms incorrectly.",
        partly:
          "Includes one or two accurate subject terms but leaves surrounding explanations vague or repetitive.",
        yes:
          "Consistently selects accurate domain-specific vocabulary and weaves each term naturally into clear, precise explanations.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.writing.4.w.3": {
    materials:
      "five-part narrative craft checklist (Orientation, Dialogue & Reaction, Varied Transitions, Sensory Details, Logical Ending) and story-revision strips",
    stimulus:
      "Student Narrative — The Lantern on Cedar Pier:\n(1) Dusk settled over Lake Huron as my cousin Jonah and I hurried down the creaking planks of Cedar Pier to tie our grandfather's rowboat before the wind shifted. (2) Thick gray waves slapped against the cedar pilings, spraying icy mist across our knuckles. (3) \"Hold the bow rope steady while I loop the iron cleat!\" Jonah shouted over the gusts, squinting as rain stung his cheeks. (4) Moments later, a fierce wave pitched the stern sideways, and my sneakers skidded on wet algae—yet I braced both heels against a wooden post and pulled until the knot held tight. (5) By the time we stepped onto Grandfather's warm porch, our sleeves dripped onto the floorboards, and I grinned knowing we had earned his quiet trust all on our own.",
    teach:
      "A developed Grade 4 narrative brings five craft techniques together into one seamless story. Read 'The Lantern on Cedar Pier' to see all five working as a team: Sentence 1 orients the reader to setting, characters, and mission; Sentence 2 adds sharp sensory details (`creaking planks`, `icy mist`); Sentence 3 uses dialogue and physical reaction (`squinting as rain stung his cheeks`); Sentence 4 guides time with a smooth transition (`Moments later`) and concrete action; and Sentence 5 lands an ending that grows naturally from what the narrator actually accomplished.",
    guided: {
      prompt:
        "Look across all five sentences of 'The Lantern on Cedar Pier'. Which statement accurately explains how the narrative techniques work together?",
      choices: [
        "The opening establishes who, where, and why, the middle develops tension with dialogue, sensory details, and time transitions, and the closing reflects directly on the characters' effort",
        "The author hides the setting until Sentence 5 and uses only facts and statistics with no dialogue or sensory imagery",
        "Every sentence begins with the word 'Then' and ends abruptly when the storm magically vanishes",
      ],
      correct: 0,
      hint: "Trace the story from Sentence 1 (who/where/situation) through the storm action (Sentences 2–4) to the reflection on the porch (Sentence 5).",
    },
    practice: {
      prompt:
        "Suppose a student replaces Sentences 2–4 of 'The Lantern on Cedar Pier' with: 'It was windy. Then we tied the boat. It was hard.' Which narrative elements would the story lose immediately?",
      choices: [
        "Only the boat's color and the date on the calendar",
        "Sensory details, character dialogue and response, concrete action, and varied time transitions",
        "The title of the story and the author's name",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each line from 'The Lantern on Cedar Pier' to the exact narrative craft element it demonstrates.",
      pairs: [
        ["Dusk settled over Lake Huron as Jonah and I hurried down Cedar Pier to tie the rowboat.", "Orienting the reader to characters, setting, and situation"],
        ["Thick gray waves slapped the pilings, spraying icy mist across our knuckles.", "Sensory detail"],
        ["\"Hold the bow rope steady!\" Jonah shouted, squinting against the rain.", "Dialogue and character response"],
        ["By the time we stepped onto Grandfather's porch, I grinned knowing we had earned his trust.", "Conclusion following from the events"],
      ],
    },
    check: {
      prompt:
        "Which short narrative excerpt keeps orientation, dialogue, sensory detail, transition variety, and a fitting conclusion working coherently together?",
      choices: [
        "We went to a trail. Then we walked. Then we saw a deer. Then we left. The end.",
        "I like hiking in forests because trees produce oxygen and provide shade during hot July afternoons.",
        "Early Saturday morning, Dad and I paused on the pine-needle switchback above Hawk Ridge. \"Listen,\" Dad whispered, pointing toward a rustle in the dry ferns. Seconds later, a speckled fawn stepped into a shaft of amber sunlight, twitched its velvet ears, and vanished up the slope; neither of us spoke for the next half mile, still smiling at the quiet encounter.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a Grade 4 story as a complete movie scene rather than a shopping list of events. Before the camera rolls, orient viewers so they know WHO is there, WHERE they are, and WHAT matters right now. During the main scene, slow down at the key turning point—let characters speak, react with body language, and notice sights, sounds, and textures while guiding time smoothly with varied transitions. Finally, roll the credits with an ending earned by what just happened, showing what changed or what the character realized.",
    transfer: {
      setting: "Class literary magazine submission",
      prompt:
        "You are peer-reviewing a classmate's story about rescuing a lost terrier during a neighborhood parade. The story has a clear opening and exciting sensory details of marching drums, but it skips straight from spotting the dog to 'Everyone cheered, the end' without showing how the narrator caught the dog or reacted. What is the strongest revision advice?",
      choices: [
        "Delete the opening setting and replace the sensory details with a list of parade dates",
        "Expand the middle rescue moment with character dialogue, concrete actions, and a smooth time transition leading into an earned conclusion",
        "Change the ending so a spaceship lands and rescues the terrier instead",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three student openings-to-endings sketches for a narrative about baking a surprise birthday pie that almost burns. Which sketch demonstrates cohesive Grade 4 narrative technique?",
      choices: [
        "Pies can be apple, cherry, or peach. First preheat the oven to 375 degrees. Always use oven mitts.",
        "My brother's birthday was Friday. Then I made a pie. Then smoke came out. Then we ate ice cream. I woke up and it was a dream.",
        "An hour before Mom returned from her night shift, I rolled sticky peach dough across the flour-dusted counter while my little brother measured cinnamon. Suddenly, sharp caramelized smoke curled from the oven vents! \"Grab the potholders!\" I yelped, sliding the sizzling tin onto the cool stove just before the crust blackened. When Mom sliced into the golden-brown wedge later that evening, my shaky grin finally relaxed.",
      ],
      correct: 2,
      rubric: {
        what: "writing a complete, coherent narrative integrating orientation, dialogue, sensory details, varied transitions, and a natural ending",
        notYet:
          "Lists bare plot events chronologically ('Then... Then...') without orientation, character reaction, sensory imagery, or a grounded conclusion.",
        partly:
          "Includes an orienting start and some descriptive detail, but rushes the key scene or uses repetitive transitions and an abrupt ending.",
        yes:
          "Crafts a unified narrative where orientation, dialogue/character reaction, concrete sensory language, varied transitions, and conclusion work seamlessly together.",
      },
    },
  },

  "ccss.writing.4.w.3a": {
    materials:
      "story-opening storyboard cards (Narrator/Characters, Setting, Situation/Goal, Natural Event Sequence) and sequence-order tiles",
    stimulus:
      "Story Planning Cards — The Missing Brass Pocket Watch:\n• Characters: Maya (narrator) and her grandfather, Abuelo Tomás.\n• Setting: Oak Street Train Station, fifteen minutes before the 4:30 express departs.\n• Situation: Abuelo reaches into his wool coat pocket and realizes his heirloom brass pocket watch is missing.\n• Planned Events: (1) Retrace steps to the wooden waiting bench. (2) Ask the ticket clerk at the brass window. (3) Spot the watch chain glinting beside the luggage cart just before boarding.",
    teach:
      "A strong narrative opening orients the reader BEFORE the action races ahead—it smoothly introduces the narrator or main characters, grounds the setting, and establishes the situation so the next events unfold naturally. Never drop readers into confusion ('He couldn't find it so we ran over there') where nobody knows who 'he' is or what 'it' is! In Maya's story, naming the busy train station, Abuelo Tomás, and the missing pocket watch right away lets every clue hunt afterward click into natural sequence.",
    guided: {
      prompt:
        "Using the 'Missing Brass Pocket Watch' planning cards, which opening paragraph orients the reader most clearly before the search begins?",
      choices: [
        "Fifteen minutes before the 4:30 express pulled into Oak Street Station, my grandfather, Abuelo Tomás, patted his empty wool coat pocket with a gasp—his heirloom brass pocket watch had vanished.",
        "He patted it and got super upset right away, so I ran back over there to look around everywhere.",
        "Trains run on metal tracks and pocket watches tell time with tiny gears inside brass lids.",
      ],
      correct: 0,
      hint: "Check which opening clearly introduces the narrator, Abuelo Tomás, the train station, the time pressure, and the missing watch.",
    },
    practice: {
      prompt:
        "Look at these four drafted events for Maya's story—they are currently scrambled out of natural order: (W) Maya spots the brass chain glinting beside the luggage cart. (X) Abuelo discovers his watch is missing at the platform gate. (Y) Maya and Abuelo walk back to check the wooden waiting bench first. (Z) With the bench empty, they ask the ticket clerk whether anyone turned in a watch. Which sequence unfolds naturally from the opening?",
      choices: [
        "W → Y → Z → X",
        "Y → W → X → Z",
        "X → Y → Z → W",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each detail from Maya's opening paragraph to the exact orienting job it performs for the reader.",
      pairs: [
        ["my grandfather, Abuelo Tomás, and I", "Introduces narrator and key character"],
        ["at Oak Street Train Station, fifteen minutes before the 4:30 express", "Establishes place and time pressure"],
        ["patted his empty pocket—his heirloom brass watch had vanished", "Sets up the central situation"],
        ["First checking the bench, then asking the ticket clerk, then searching near the cart", "Arranges events in natural logical order"],
      ],
    },
    check: {
      prompt:
        "Why does the opening 'We looked under the seats and then asked the lady, and I forgot to say we were at a train station looking for a watch' confuse a fourth-grade reader?",
      choices: [
        "Because the narrator used first-person 'we' instead of third-person names",
        "Because it jumps straight into search actions before orienting the reader to who is searching, where they are, and what is missing",
        "Because train stations are too noisy to serve as a story setting",
      ],
      correct: 1,
    },
    reteach:
      "Before your characters take a single big step in paragraph two, check your 'Three-Point Launchpad' in paragraph one: (1) WHO is telling the story or standing in the scene? (2) WHERE and WHEN are they? (3) WHAT situation sets the story in motion? Once that launchpad is steady, line up your events like stepping stones—each step should make clear sense because of the step right before it.",
    transfer: {
      setting: "Campfire story workshop",
      prompt:
        "You are starting a story about two cousins who realize they packed two left hiking boots right before an early-morning canyon trail walk. Which opening best orients the reader cleanly?",
      choices: [
        "At dawn beside the red-rock trailhead of Echo Canyon, my cousin Eli froze while lacing his boots—somehow he had packed two left hiking boots for a four-mile climb.",
        "He froze when he looked down at his feet and yelled that we couldn't go up there anymore.",
        "Canyons are carved over millions of years, and hikers should always bring wool socks and trail maps.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student wrote a confusing draft start: 'She dropped the jars and everything rolled down the hall before anyone could grab them.' Which revised opening orients the reader to character, setting, and situation so the hallway spill unfolds naturally?",
      choices: [
        "Everything rolled everywhere and made a loud banging noise across the whole building.",
        "Glass jars are fragile and should always be carried inside padded cardboard boxes with handles.",
        "Ten minutes before the fourth-grade science fair doors opened, Priya balanced three glass terrarium jars along the crowded gymnasium corridor—until a stray soccer ball bumped her ankle.",
      ],
      correct: 2,
      rubric: {
        what: "orienting the reader with narrator/characters, setting, and situation, and sequencing events naturally from that opening",
        notYet:
          "Drops into vague pronouns or disconnected actions without clarifying who is involved, where they are, or why events happen in order.",
        partly:
          "Names a character and setting in the opening but omits the central situation or jumps out of logical sequence in the middle.",
        yes:
          "Opens cleanly with narrator/characters, setting, and situation, and sequences subsequent events so each unfolds naturally from the last.",
      },
    },
  },

  "ccss.writing.4.w.3b": {
    materials:
      "Show-Don't-Just-Tell revision strips (Bare Report → Dialogue + Action + Inner Reaction) and regatta story cards",
    stimulus:
      "Bare Story Report — The Pond Regatta:\nOur cardboard boat started leaking halfway across Mirror Pond. My teammate Sam was scared and I got frustrated. We decided to bail water and keep paddling to the yellow finish buoy.",
    teach:
      "A bare report tells readers WHAT happened in two dry lines—'Sam was scared and I got frustrated'—which rushes right past the best part of the story. Fourth-grade narrators deepen key moments using dialogue (what characters say aloud), physical description (what their faces and hands do), and inner reaction (what flashes through their thoughts). Showing Sam's knuckles whitening around the plastic scoop while he calls out, '\"Keep paddling—I'll bail faster!\"' lets readers actually experience the teammates' grit right beside them.",
    guided: {
      prompt:
        "Look at the Bare Story Report about Mirror Pond. Which revision deepens the leak moment using BOTH dialogue and character response instead of just summarizing 'Sam was scared'?",
      choices: [
        "The cardboard boat had a big hole and Sam felt extremely scared and upset about the pond water.",
        "Cold pond water hissed through a split seam near Sam's knees. His eyes widened as he grabbed the orange pitcher. \"Don't stop paddling!\" he yelled, scooping furiously. My heart hammered, but I gripped my wooden oar tighter and dug into the chop.",
        "Cardboard boats must be coated with duct tape carefully before any pond regatta begins.",
      ],
      correct: 1,
      hint: "Look for spoken words in quotation marks paired with physical actions and inner feelings showing how both teammates respond.",
    },
    practice: {
      prompt:
        "Read this expanded line from the regatta: 'When the soggy cardboard wall bowed inward, I bit my lip and wondered if we would sink ten feet from the buoys—then Sam grinned through the spray and shouted, \"Two more strokes, Captain!\"' What two narrative techniques work together in that sentence?",
      choices: [
        "Inner reaction ('bit my lip and wondered...') paired with spoken dialogue and visible expression ('grinned... shouted')",
        "A dictionary definition paired with a bibliography citation",
        "An alphabetical index paired with an informative subheading",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each narrative sentence about the cardboard-boat regatta to the exact technique it uses to develop the event.",
      pairs: [
        ["\"Angle the bow left—there's a clear lane!\" Sam called over the cheers.", "Dialogue advancing action"],
        ["My stomach dropped as muddy pond water pooled around our sneakers.", "Inner and physical character response"],
        ["Strips of silver duct tape peeled back like wet ribbons along the hull.", "Concrete descriptive detail"],
        ["We felt nervous and then we finished the race.", "Bare report needing development"],
      ],
    },
    check: {
      prompt:
        "A student wrote a bare summary for a different scene: 'When our cardboard boat finally tapped the finish buoy, we were super happy.' Which revision shows the teammates' response through words and actions?",
      choices: [
        "We touched the buoy and felt really, truly happy and glad that the race was finished.",
        "The yellow buoy floated ten yards away from the wooden dock at the park.",
        "As our crumpled cardboard prow bumped the yellow buoy, Sam tossed his dripping bailing scoop into the air. \"We didn't sink!\" we both laughed, slapping soggy high-fives while the shoreline crowd roared.",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you catch a bare 'feeling label' in your draft—like `was scared`, `got mad`, or `felt proud`—circle it and run the 'Talk, Body, Thought' stretch! Ask three questions: (1) What exact words would this character blurt out or whisper right now? (2) What would a camera see their hands, shoulders, or face doing? (3) What thought flashes inside their head? Weaving just two of those details turns a flat report into a vivid scene.",
    transfer: {
      setting: "Realistic-fiction workshop",
      prompt:
        "A partner's story currently reads: 'Nadia forgot her lines during the school play and felt embarrassed.' Which revision best deepens that moment using dialogue, action, and inner reaction?",
      choices: [
        "Nadia stood under the hot stage lights and felt very embarrassed when she forgot her lines in front of the audience.",
        "Heat rushed into Nadia's cheeks as the auditorium went silent; her mind had gone completely blank. Beside her, Leo nudged her elbow and whispered softly, \"Ask me about the map.\" Nadia exhaled, lifted her chin, and stepped smoothly back into character.",
        "The school auditorium seats three hundred parents and has dark red velvet curtains across the front.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this bare line: 'When the stray kitten crept out from under the porch, Maya was relieved.' Which developed version shows Maya's response through both dialogue and concrete description?",
      choices: [
        "Maya dropped to her knees on the damp gravel, letting out the breath she had been holding. \"There you are, little one,\" she murmured, nudging the saucer of warm milk closer as the shivering tabby sniffed her fingertips.",
        "Maya felt very relieved and happy because the stray kitten finally came out from underneath the wooden porch.",
        "The kitten had gray stripes, green eyes, and four white paws when it walked across the yard.",
      ],
      correct: 0,
      rubric: {
        what: "developing story events with dialogue, concrete description, and character responses rather than bare plot summaries",
        notYet:
          "Summarizes events and emotions briefly ('was scared', 'felt happy') without adding dialogue, gestures, or inner reactions.",
        partly:
          "Adds either one line of dialogue or one descriptive detail but still summarizes key character reactions thinly.",
        yes:
          "Deepens pivotal events with natural dialogue, vivid action/description, and authentic character responses.",
      },
    },
  },

  "ccss.writing.4.w.3c": {
    materials:
      "time-transition deck (Opening Time, Quick Shifts, Simultaneous Action, Longer Passage of Time) and pretzel-baking draft strips",
    stimulus:
      "Repetitive Draft — Reunion Sourdough Pretzels:\nThen we mixed warm water, yeast, and flour in Grandma's big yellow bowl. Then we kneaded the sticky dough on the marble counter until it felt bouncy. Then we covered the bowl with a striped towel to rise for an hour. Then we twisted ropes of dough into plump knots and brushed them with baking-soda water. Then the kitchen smelled like toasted butter and coarse salt, and our cousins crowded around the cooling rack.",
    teach:
      "When every sentence in a story starts with `Then`, the timeline flattens into a mechanical list—the reader cannot tell whether two actions happened seconds apart, at the exact same time, or an hour later! Fourth-grade narrators manage pacing with varied transitional words and phrases: open clearly (`Before breakfast`), show waiting spans (`An hour later`, `Once the dough doubled in size`), show overlapping actions (`While the oven preheated`), and mark crisp turns (`Moments later`, `At last`).",
    guided: {
      prompt:
        "Look at Sentence 3 and Sentence 4 in the Reunion Sourdough Pretzels draft: the dough has to rise for an hour before you can twist it into knots. Which transitional phrase replaces 'Then' at the start of Sentence 4 to signal that passage of time accurately?",
      choices: [
        "At that very second,",
        "Before we bought the flour,",
        "Once the dough had puffed up an hour later,",
      ],
      correct: 2,
      hint: "Choose a phrase that clearly tells the reader the rising hour is complete before the twisting starts.",
    },
    practice: {
      prompt:
        "Suppose you want to show two actions happening at the SAME time—the oven heating up while you twist the dough ropes. Which transition manages that simultaneous moment best?",
      choices: [
        "Three days after dinner,",
        "While the oven preheated to 425 degrees,",
        "First thing last Tuesday,",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each narrative transition phrase to the exact time shift it signals for the reader.",
      pairs: [
        ["Before sunrise,", "Sets the opening starting time"],
        ["While Grandma brushed on coarse salt,", "Shows two events happening simultaneously"],
        ["An hour later,", "Signals a longer stretch of waiting time"],
        ["Just moments after the timer chimed,", "Signals an immediate next action"],
      ],
    },
    check: {
      prompt:
        "Which revised excerpt repairs the repetitive 'Then... Then...' chain in the pretzel draft while keeping the baking sequence clear and natural?",
      choices: [
        "Early Saturday morning, we mixed warm water, yeast, and flour in Grandma's yellow bowl. After kneading the dough smooth, we tucked it under a striped towel. An hour later, we twisted plump knots while the oven preheated. At last, golden pretzels cooled on the wire rack as our cousins gathered around.",
        "Then early Saturday we mixed flour. Then after kneading we covered it. Then an hour later we twisted knots. Then at last our cousins gathered.",
        "First we ate the pretzels with our cousins. Meanwhile, we mixed flour and water. Before sunrise, the dough cooled on the rack.",
      ],
      correct: 0,
    },
    reteach:
      "Scan the first three words of every sentence in your narrative draft and highlight every `Then`, `Next`, and `And then`. If you see more than two in one paragraph, swap them using the 'Clock-Check Trick': ask how much time just passed! One second? Try `Instantly,` or `Moments later,`. Happening together? Try `Meanwhile,` or `As the timer buzzed,`. A big jump? Try `By late afternoon,` or `After two patient hours,`. Each fresh transition works like a smooth film edit.",
    transfer: {
      setting: "Personal narrative camping journal",
      prompt:
        "Edit this repetitive camping draft: 'Then we pitched our blue tent before dusk. Then dark thunderclouds rolled across the ridge. Then we zipped our sleeping bags inside while rain pattered on the nylon roof.' Which revision replaces the repeated 'Then' openers cleanly?",
      choices: [
        "Then we pitched our tent. Next clouds rolled in. Then next we zipped our bags.",
        "After dinner tomorrow, we pitched our tent. Yesterday, thunderclouds rolled across the ridge. Finally before we arrived, rain pattered.",
        "Just before dusk, we pitched our blue tent near the pines. Minutes later, dark thunderclouds swept across the ridge. As heavy rain began pattering on the nylon roof, we zipped safely inside our sleeping bags.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this short scene about training a puppy: 'At first, Clover only chased the red tennis ball across the clover patch. ____, she learned to drop it beside my sneakers for a kibble treat. ____, she trotted straight back whenever I whistled.' Which pair of transitions manages the multi-week progression naturally?",
      choices: [
        "Instantly / Two seconds earlier",
        "After a week of patient practice / By the end of the month",
        "Then / And then again",
      ],
      correct: 1,
      rubric: {
        what: "managing narrative event order with varied transitional words and phrases matched to pacing and time shifts",
        notYet:
          "Relies repeatedly on 'Then' or 'And then' across consecutive sentences or inserts transitions that scramble chronological order.",
        partly:
          "Uses simple sequence words ('First', 'Next', 'Finally') accurately but leaves repeated transitions or misses simultaneous/time-gap shifts.",
        yes:
          "Steers story pacing cleanly with varied transitional words and phrases that accurately signal sequence, overlap, and elapsed time.",
      },
    },
  },

  "ccss.writing.4.w.3d": {
    materials:
      "five-senses detail wheel (Sight, Sound, Touch, Smell, Taste), vague-to-vivid upgrade strips, and twilight ice-rink photo cards",
    stimulus:
      "Vague Narrative Draft — Twilight at Willow Pond Rink:\n(1) It was really cold outside when I stepped onto the ice rink.\n(2) There were nice lights and people skating around making noises.\n(3) After skating, I drank some good hot cocoa by the wooden bench.\n(4) My toes felt bad when I took off my skates.",
    teach:
      "Sensory details and concrete words invite readers right inside your scene—letting them see, hear, touch, smell, and taste what your narrator experiences instead of just reading vague labels like `really cold`, `nice lights`, or `good hot cocoa`. Replace blurry adjectives with exact, physical impressions: instead of 'making noises', let readers hear `steel blades scraping crisp arcs across the frozen surface`; instead of 'good hot cocoa', let them smell `toasted marshmallows and rich cocoa steam warming chilled palms`.",
    guided: {
      prompt:
        "Look at Sentence 2 of the Willow Pond Rink draft: 'There were nice lights and people skating around making noises.' Which revision replaces the vague words with concrete sight and sound details?",
      choices: [
        "There were super pretty lights up high and lots of skaters doing loud things all over the ice.",
        "Strings of amber bulbs reflected in the glossy ice while steel blades scraped rhythmic swishes across every turn.",
        "The rink opens every evening at five o'clock and rents skates in sizes one through twelve.",
      ],
      correct: 1,
      hint: "Look for specific words that help a reader SEE the lights on the ice and HEAR the exact sound of skates.",
    },
    practice: {
      prompt:
        "Upgrade Sentence 3 ('After skating, I drank some good hot cocoa by the wooden bench.') so it appeals vividly to touch, smell, and taste.",
      choices: [
        "After skating, I had a really nice warm cup of sweet drink while sitting on the big bench.",
        "After skating, I held a mug and thought the beverage was delicious and great.",
        "Cupping the steaming paper mug against my numb fingers, I breathed in dark chocolate steam and sipped velvety cocoa topped with melting marshmallow foam.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each concrete narrative detail from the ice rink to the primary sense it activates for the reader.",
      pairs: [
        ["Amber string lights shimmering across the frosted rink", "Sight"],
        ["Steel blades hissing and crunching through shaved ice", "Sound"],
        ["Biting January wind nipping at bare cheekbones", "Touch"],
        ["Woodsmoke from the warming-hut stove drifting across the bleachers", "Smell"],
      ],
    },
    check: {
      prompt:
        "Look at Sentence 1 ('It was really cold outside when I stepped onto the ice rink.'). Which sentence conveys the freezing evening through concrete, observable detail without even needing the vague phrase 'really cold'?",
      choices: [
        "My breath puffed into pale silver clouds as crisp night air pinched my ears and froze stray droplets along my scarf.",
        "It was freezing, icy, chilly, and super cold outside at the neighborhood ice rink.",
        "The weather forecast said winter temperatures drop below freezing every January.",
      ],
      correct: 0,
    },
    reteach:
      "Run the 'Five-Sense Snapshot' on your favorite scene in a narrative draft. Close your eyes and picture standing right inside that moment: What ONE exact color or shape catches your eye? What ONE sharp sound hums in the background? What texture touches your hands or shoes? Does a scent or taste hang in the air? Trade vague words (`bad`, `good`, `nice`, `noises`) for those exact nouns and sensory verbs—even two fresh sensory details bring a whole paragraph alive.",
    transfer: {
      setting: "Farmers-market personal narrative",
      prompt:
        "A student wrote a vague opening about visiting a Saturday farmers market: 'The market was busy and the fruit smelled nice and looked good.' Which revision paints the scene with concrete multi-sensory details?",
      choices: [
        "The market had lots of busy shoppers and super delicious-looking fruit everywhere you turned.",
        "Saturday markets sell seasonal produce grown by local farms within fifty miles.",
        "Canvas awnings snapped in the breeze as vendors weighed pyramids of sun-warmed peaches, their honey-sweet scent drifting above the chatter of clinking baskets.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at Sentence 4 of the Willow Pond draft: 'My toes felt bad when I took off my skates.' Which upgrade conveys that exact sensation using concrete words and sensory detail?",
      choices: [
        "As I unlaced the stiff leather boots, my stiff, tingly toes slowly thawed inside thick wool socks while the warming-hut heater hummed against my shins.",
        "My toes felt really bad and uncomfortable when I took off my skates on the bench.",
        "Skates should always fit snugly around the heel so ankles stay straight on the ice.",
      ],
      correct: 0,
      rubric: {
        what: "conveying narrative experiences precisely with concrete words and multi-sensory details (sight, sound, touch, smell, taste)",
        notYet:
          "Uses generic adjectives ('nice', 'bad', 'good', 'cool') without concrete nouns, vivid verbs, or sensory imagery.",
        partly:
          "Adds one basic sight detail like color or size but leaves sounds, textures, smells, or vague verbs unrevised.",
        yes:
          "Upgrades vague statements with concrete phrasing and multi-sensory details that place the reader vividly inside the scene.",
      },
    },
  },

  "ccss.writing.4.w.3e": {
    materials:
      "story-arc bridge cards (Problem/Effort → Turning Point → Earned Ending) and recital-story ending strips",
    stimulus:
      "Story Summary — The Dropped Sheet Music:\nRight before her first solo violin recital, Clara tripped on the backstage stairs and scattered all four numbered pages of her sheet music across the hallway. Her hands trembled as stagehands scrambled to gather the loose sheets—only page 3 was still missing beneath a rolling piano bench. Instead of fleeing the stage, Clara remembered the hours she had practiced the bridge melody by ear with her teacher, took one deep breath, stepped into the spotlight, and played the entire third section smoothly from memory.",
    teach:
      "A satisfying Grade 4 narrative ending does not drop out of thin air—it grows straight out of the events, choices, and lessons the narrator already lived through. In Clara's recital story, an earned conclusion shows the direct payoff of her brave choice to trust her practice and play from memory—like bowing to warm applause and realizing her hours of steady rehearsal live inside her, not just on paper. Avoid abrupt cutoffs ('Then we went home, the end'), silly cop-outs ('Then I woke up'), or random brand-new twists that ignore everything that came before.",
    guided: {
      prompt:
        "Read 'The Dropped Sheet Music' summary carefully. Which ending follows naturally from Clara's events and effort?",
      choices: [
        "Suddenly a circus clown burst through the auditorium doors juggling oranges and everyone forgot about the recital.",
        "Then Clara woke up in her bedroom and realized she had never even owned a violin.",
        "As the final clear note faded into warm applause, Clara bowed with steady hands, smiling because she now knew the music belonged in her memory even when the pages went missing.",
      ],
      correct: 2,
      hint: "Choose the ending that directly reflects what Clara learned and felt because she played the missing section from memory.",
    },
    practice: {
      prompt:
        "Why does the ending 'Then Clara finished playing, packed her case, and ate macaroni for dinner, the end' feel weaker than an earned Grade 4 narrative conclusion?",
      choices: [
        "It lists ordinary afterward chores without connecting back to Clara's courage, problem-solving, or realization after the dropped pages",
        "It mentions dinner, and food can never appear anywhere in realistic fiction",
        "It uses complete sentences instead of sentence fragments",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each short story summary to the candidate conclusion that logically completes its events.",
      pairs: [
        ["Two neighbors argue over a tangled fence vine until they work together to prune it and harvest ripe blackberries.", "Setting two shared bowls of berries on the porch rail, neither of us remembered why we had argued in the first place."],
        ["A fourth grader struggles for weeks to learn a clean chest pass before finally assisting the game-tying basket.", "Jogging off the court with my teammates cheering, I knew every solitary afternoon against the brick wall had been worth it."],
        ["A boy nervously cares for a neighbor's shy rescue dog until the pup finally curls calmly beside his sneakers.", "When Mrs. Cho returned on Sunday, I promised to visit every Tuesday—because earning a quiet friend's trust felt better than any allowance."],
        ["A girl gets lost during an orienteering hike and calmly uses her compass and creek landmarks to find base camp.", "Tucking the brass compass back into my pack at the trailhead, I felt taller knowing I could keep a cool head when paths vanished."],
      ],
    },
    check: {
      prompt:
        "A student ended a story about repairing a squeaky bicycle with a grandparent by writing: 'And then my cousin adopted a green parrot that could sing.' What makes that ending miss Grade 4 narrative standard W.4.3e?",
      choices: [
        "Because parrots are nonfiction animals rather than story characters",
        "Because it introduces a completely unrelated event that does not follow from repairing the bicycle with the grandparent",
        "Because it is only one sentence long",
      ],
      correct: 1,
    },
    reteach:
      "Think of your story's ending as the landing pad built directly from the bridge of your events. Before you write the final paragraph, glance back at two things: (1) What problem did my character wrestle with? (2) What choice or action resolved it? Let your conclusion show the natural result—a changed feeling, a quiet realization, a warmer relationship, or a next step tied directly to those exact events. Never pull the plug with 'Then I woke up' or wander off into an unrelated dinner routine.",
    transfer: {
      setting: "Story-ending critique partner check",
      prompt:
        "Your partner wrote a realistic story about a shy fourth grader, Devon, who nervously volunteers to announce the morning weather over the school intercom—stumbles over the word 'precipitation', laughs softly at himself, and finishes the forecast clearly. Which ending follows naturally from Devon's experience?",
      choices: [
        "Walking back to Room 4C, Devon felt his shoulders drop; stumbling over one big word had not ruined the morning, and he was already looking forward to Friday's broadcast.",
        "Suddenly the intercom turned into a time machine and whisked Room 4C back to ancient Egypt.",
        "After school, Devon rode his green scooter down Oak Avenue and watched clouds pass.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short plot summary: 'During a neighborhood blackout, sisters Hana and Zoe stop arguing over a shared tablet, light two flashlights, and invent shadow puppets on the living-room ceiling until the lamps blink back on.' Which conclusion grows most naturally from those narrated events?",
      choices: [
        "Then the electricity came back on and the blackout was officially over. The end.",
        "When the living-room lamps flickered bright again, Zoe reached over and clicked them right back off with a grin—neither of us was ready to trade our shadow dragons for a screen just yet.",
        "The next morning, the electric company explained how underground power transformers operate during summer storms.",
      ],
      correct: 1,
      rubric: {
        what: "writing a narrative conclusion that grows naturally from the narrated characters, conflicts, and events",
        notYet:
          "Ends abruptly ('The end'), introduces a random unrelated twist, or uses a dream cop-out disconnected from earlier events.",
        partly:
          "Wraps up the final plot action logically but stops without showing how the experience shaped the character's feeling or insight.",
        yes:
          "Crafts a resonant conclusion that follows directly from the narrated events and reveals a fitting outcome, shift, or reflection.",
      },
    },
  },

  // =========================================================================
  // WRITING PROCESS, REVISION, PUBLISHING & ROUTINE (4 skills)
  // =========================================================================

  "ccss.writing.4.w.4": {
    materials:
      "TAP planning triangle cards (Task, Audience, Purpose) and three butterfly-garden sample texts",
    stimulus:
      "Core Facts — Oakridge Monarch Butterfly Garden:\n• Fourth graders planted 36 native milkweed and coneflower seedlings along the south fence.\n• Milkweed leaves are the only food monarch caterpillars eat.\n• Visitors should stay on the mulch walkway and look without picking flowers.\n• Purchasing two extra wooden signposts and weatherproof plaques will cost $85.",
    teach:
      "Clear, coherent fourth-grade writing never uses one-size-fits-all organization—you shape your format, detail level, and tone to match your TAP: Task (what form you are writing), Audience (who will read it), and Purpose (why you are writing). Using the exact same Oakridge Butterfly Garden facts, a grant letter to the principal focuses on the `$85` signpost budget and formal request; a family newsletter informs parents about the `36 native seedlings` and volunteer pride; and a garden path sign for kindergarteners uses short, welcoming action rules ('Walk on the wood chips! Look with gentle eyes!').",
    guided: {
      prompt:
        "Look at the Core Facts for the Oakridge Monarch Butterfly Garden. If your Task is a pathway sign for kindergarten visitors and your Purpose is keeping caterpillars safe, which wording and organization fits best?",
      choices: [
        "Welcome, Garden Explorers! • Walk on the wood-chip path. • Look with gentle eyes—do not pick milkweed leaves, because hungry monarch caterpillars need them for lunch!",
        "Pursuant to municipal botanical stewardship guidelines, please refrain from disturbing Asclepias foliage along the southern perimeter.",
        "Dear Principal Lee, our class respectfully requests $85 from the PTA enrichment fund to purchase two cedar signposts.",
      ],
      correct: 0,
      hint: "Match your sentence length, vocabulary, and selected facts directly to young five-year-old visitors walking beside the flowers.",
    },
    practice: {
      prompt:
        "Now shift your Audience to Principal Lee and your Purpose to requesting `$85` for weatherproof plaques. Which organizational choice fits THAT task, purpose, and audience?",
      choices: [
        "Write a rhyming lullaby about sleepy butterflies with no mention of cost or signs",
        "Open with a respectful greeting, summarize the student-built garden's educational value, specify the exact $85 item cost for signposts and plaques, and close with a polite request",
        "List only the caterpillar safety rules in giant bubble letters with cartoon arrows",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each butterfly-garden writing piece to the exact Task, Audience, and Purpose it serves.",
      pairs: [
        ["Formal funding request explaining why $85 buys durable cedar plaques", "Persuade the principal to approve a small budget request"],
        ["Two-paragraph school newsletter feature celebrating the 36 seedlings", "Inform families about the fourth-grade science project"],
        ["Short bulleted path sign with friendly picture cues", "Guide kindergarten visitors safely along the mulch trail"],
        ["Step-by-step watering chart posted inside the tool shed", "Remind student garden helpers of weekly care tasks"],
      ],
    },
    check: {
      prompt:
        "A fourth grader turned in the exact same text—a budget breakdown of cedar post prices—for BOTH the principal grant letter AND the kindergarten garden sign. Why does that fail the TAP check for the garden sign?",
      choices: [
        "Because cedar prices are too inexpensive to write about anywhere",
        "Because kindergarten visitors cannot read signs that mention milkweed plants",
        "Because budget figures serve an adult funding decision, whereas five-year-old visitors need short, clear behavioral rules showing how to protect the plants",
      ],
      correct: 2,
    },
    reteach:
      "Before drafting sentence one, tap the three corners of the TAP Triangle: Task (letter, report, sign, story?), Audience (principal, families, classmates, kindergartners?), Purpose (inform, persuade, entertain, direct?). Every detail you include and every heading or bullet you pick must answer to those three corners. When the audience changes, rework the same facts—trimming details they do not need and spotlighting the exact details they care about.",
    transfer: {
      setting: "School fire-drill update",
      prompt:
        "You have safety facts about a new east-wing fire-drill route to the soccer bleachers. You are asked to rework those facts into a quick visual poster for first-grade hallways. Which adaptation best fits that audience and purpose?",
      choices: [
        "Write a dense three-page history of municipal fire codes from 1920 to today",
        "Use three numbered, plain-language steps ('1. Line up quietly. 2. Follow the green exit arrows. 3. Stand together by the bleachers.') paired with a clear hallway arrow map",
        "Write a suspenseful fictional mystery story where the exit route is hidden as a riddle",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three versions of a piece explaining the same science-club robotics showcase to visiting parents in a school email newsletter. Which piece shows development and organization well matched to its task, purpose, and audience?",
      choices: [
        "Dear Mayor, please approve $500 for robotics motors immediately so we can buy extra wheels.",
        "Robot gears go spin, spin, spin! Touch the button! Yay robots!",
        "Join Us at Thursday's Grade 4 Robotics Showcase! This Thursday from 5:30 to 6:30 p.m. in the gym, fourth graders will demonstrate line-following rovers built during science workshop. Families can visit three stations—Chassis Design, Block Coding, and Maze Testing—to see how students solved real engineering challenges.",
      ],
      correct: 2,
      rubric: {
        what: "shaping writing development, detail level, tone, and organization to fit a stated task, purpose, and audience",
        notYet:
          "Uses the same wording and details regardless of audience, omitting key context or choosing a format mismatched to the purpose.",
        partly:
          "Matches basic tone to the audience but keeps irrelevant details or disorganized structure when reworking content for a new reader.",
        yes:
          "Produces clear, coherent writing tailored to task, purpose, and audience, and smoothly reworks the same information for different readers.",
      },
    },
  },

  "ccss.writing.4.w.5": {
    materials:
      "three-stage writing-process cards (Plan, Revise, Edit), peer-feedback sticky notes, and a turtle-rescue student draft",
    stimulus:
      "First Draft — Rescuing the Painted Turtle:\nYesterday our bus stopped because a painted turtle was sitting right in the warm asphalt loop. Mr. Alvarez got out carefully. The turtle reached the muddy pond safely. He lifted the shell gently from behind and carried it past the curb. I forgot to mention why turtles cross warm pavement in june!\n\nPeer & Teacher Feedback:\n• Partner Maya: 'Your sentences jump out of order—the turtle reaches the pond BEFORE Mr. Alvarez lifts it! Also, explain why turtles cross roads in spring.'\n• Teacher Mr. Lin: 'After you fix the order and add that explanation, do a separate editing pass for capitalization and punctuation.'",
    teach:
      "Great fourth-grade writers never treat their first draft as finished—they move purposefully through three distinct stages: planning before drafting, revising ideas and structure, and editing surface mechanics in a separate pass. Planning maps your sequence or categories on a graphic organizer first. Revising changes BIG meaning choices based on peer and adult feedback—like reordering Maya's mixed-up turtle events and adding why turtles cross warm pavement. Editing comes AFTER revising to polish capitals (`June`), commas, and spelling so you do not waste time polishing sentences you might still move or rewrite.",
    guided: {
      prompt:
        "Look at Partner Maya's feedback on the 'Rescuing the Painted Turtle' draft. Which action represents genuine REVISION rather than surface editing?",
      choices: [
        "Moving 'He lifted the shell gently...' ahead of 'The turtle reached the muddy pond safely' and adding a sentence explaining that turtles seek sandy nesting banks in June",
        "Changing the font color of the title from black to dark forest green",
        "Capitalizing the letter J in 'june' while leaving the mixed-up event order untouched",
      ],
      correct: 0,
      hint: "Revision improves ideas, order, and clarity for the reader—look for the choice that acts on Maya's feedback about sequence and missing explanation.",
    },
    practice: {
      prompt:
        "Why did Mr. Lin advise the student to revise the turtle story's order and details BEFORE starting an editing pass for capitalization and spelling?",
      choices: [
        "Because capitalization and spelling never matter in published fourth-grade writing",
        "Because students are only allowed to fix one mistake per week",
        "Because revising may move, add, or cut whole sentences, so editing mechanics afterward ensures the final wording gets polished cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each writer action on the turtle draft to the exact stage of the writing process (Planning, Revising, or Editing).",
      pairs: [
        ["Sketching a beginning-middle-end storyboard before drafting sentence one", "Planning"],
        ["Reordering two jumbled events after a partner notes confusion", "Revising"],
        ["Adding a concrete fact explaining why turtles cross warm spring roads", "Revising"],
        ["Fixing lowercase 'june' to 'June' and checking end punctuation", "Editing"],
      ],
    },
    check: {
      prompt:
        "A classmate gives you helpful peer feedback: 'I loved your description of the turtle's yellow stripes, but I got lost when you skipped straight to the pond.' Which response shows constructive Grade 4 use of peer feedback?",
      choices: [
        "Ignore the comment completely because changing a draft takes extra work",
        "Keep the vivid stripe description and revise the middle transition so the rescue steps unfold clearly toward the pond",
        "Erase the yellow-stripe detail too and turn in a two-sentence summary instead",
      ],
      correct: 1,
    },
    reteach:
      "Remember the clean split between ARMS (Revising) and CUPS (Editing) once your graphic-organizer Plan is built. Revising works like renovating rooms in a house: Add missing explanations, Remove off-topic clutter, Move out-of-order sentences, and Substitute sharper words—especially where peers or teachers say they got confused. Editing works like painting and cleaning the windows afterward: Capitals, Usage, Punctuation, and Spelling. Separating those two passes makes both jobs easier and stronger.",
    transfer: {
      setting: "Science-report peer conference",
      prompt:
        "During a partner conference on an informative draft about volcanoes, your partner writes: 'Your magma diagram is awesome, yet Paragraph 2 mixes up lava cooling with earthquake safety tips, and \"volcanos\" looks misspelled.' Which two-step plan handles both pieces of feedback in the right order?",
      choices: [
        "First revise Paragraph 2 by removing the off-topic earthquake tips and adding clearer lava-cooling details; next edit spelling ('volcanoes') and punctuation in a clean final pass",
        "First fix the spelling of 'volcanoes', then ignore the off-topic earthquake sentences so the paragraph stays long",
        "Skip planning and revising completely and just copy the exact draft onto cleaner paper",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three student revisions of the turtle draft after receiving Maya's and Mr. Lin's feedback. Which draft demonstrates BOTH successful revision (sequence + explanation) AND clean editing (mechanics)?",
      choices: [
        "Yesterday our bus stopped because a painted turtle sat on the loop. The turtle reached the muddy pond safely. Mr. Alvarez lifted it gently in june.",
        "Yesterday our bus stopped because a painted turtle sat on the loop. Painted turtles cross roads in june to lay eggs near ponds. Then Mr. Alvarez lifted it after it reached the pond.",
        "Yesterday our bus stopped because a painted turtle rested on the warm asphalt loop; every June, female turtles cross roads looking for sunny sandy banks to nest. Mr. Alvarez stepped down carefully, lifted the shell gently from behind, and carried the turtle past the curb until it paddled safely into the muddy pond.",
      ],
      correct: 2,
      rubric: {
        what: "planning before drafting, revising content and organization using feedback, and editing mechanics in a distinct pass",
        notYet:
          "Turns in first drafts unchanged or treats surface spelling fixes as complete revision without addressing organization or clarity feedback.",
        partly:
          "Acts on one feedback note (either fixing a typo or adding one detail) but blurs revision and editing passes together.",
        yes:
          "Plans thoughtfully before drafting, revises structure and details purposefully from peer/adult feedback, and completes a separate mechanics edit.",
      },
    },
  },

  "ccss.writing.4.w.6": {
    materials:
      "shared-document collaboration checklist (Drafting Tools, Accessible Input Options, Constructive Comments, Safe Publishing) and bird-guide layout cards",
    stimulus:
      "Class Shared Document — 'Field Guide to Oakridge Neighborhood Birds':\n• Student Draft (Maya, ~1 page typed using keyboard and voice-to-text check): Covers American Robins, Black-Capped Chickadees, and Red-Tailed Hawks with section headings and a public-domain photo.\n• Collaborator Comment (Devon on Paragraph 2): 'Great fact about chickadees hiding pine seeds! Could you add one sentence explaining how they remember their hiding spots in winter?'\n• Tool Bar Options: Heading styles, Insert Comment, Resolve Comment, Spelling Check, Share with Class Group.",
    teach:
      "Fourth graders use writing technology not just to type neat copies, but to draft a full page steadily, collaborate respectfully online, and publish polished work with adult guidance. Whether you compose with a standard keyboard, dictation, word prediction, or AAC input, digital tools let you structure headings, save progress cleanly, and respond to a classmate's margin comment without scribbling over your whole page. Safe digital publishing also means sharing only inside approved class platforms, crediting photos properly, and never posting private home addresses or full personal details online.",
    guided: {
      prompt:
        "Look at Devon's margin comment on Paragraph 2 of Maya's shared bird-guide document. Which response shows productive digital collaboration?",
      choices: [
        "Delete Devon's comment immediately without reading it and lock the file so nobody can look at it",
        "Add a researched sentence explaining how chickadees use strong spatial memory to find stored seeds, reply to thank Devon in the comment thread, and click Resolve",
        "Leave a rude reply saying comments are annoying and replace Paragraph 2 with unrelated emojis",
      ],
      correct: 1,
      hint: "Think about how collaborators use digital comment threads to improve the actual text and acknowledge helpful suggestions.",
    },
    practice: {
      prompt:
        "A fourth grader with sore wrists uses speech-to-text dictation paired with keyboard editing to compose a full one-page bird guide in a single writing block. Does this meet Grade 4 technology publishing expectations?",
      choices: [
        "Yes—using accessible input tools alongside editing to draft, organize, and share a full page honors authentic Grade 4 digital publishing",
        "No—voice dictation and AAC tools are banned from all digital writing assignments",
        "No—a page only counts if every single word is typed without using editing or formatting features",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each digital publishing tool or action to the exact writing job it supports.",
      pairs: [
        ["Applying Heading 2 formatting to each bird species section", "Organizing a published digital page clearly for readers"],
        ["Adding a specific, kind question inside the Insert Comment box", "Giving constructive collaborator feedback"],
        ["Using speech-to-text or word prediction during a long sitting", "Supporting steady, accessible digital drafting"],
        ["Posting only first names and class-approved photos on the school portal", "Practicing safe online publishing with adult guidance"],
      ],
    },
    check: {
      prompt:
        "Before clicking 'Publish' on the class's shared Oakridge Bird Guide page, Maya notices she typed her home street address inside her author bio and pasted a hawk photo from an uncredited website. Which pre-publishing step is essential?",
      choices: [
        "Publish right away because nobody reads author bios or image captions",
        "Keep the street address in bold letters and add her phone number too",
        "Remove the private home address with teacher guidance and replace the hawk photo with a properly credited, school-approved image",
      ],
      correct: 2,
    },
    reteach:
      "Think of a shared digital document as a clean classroom studio table where partners can leave sticky-note suggestions in the margin without erasing each other's hard work. Use whichever keyboard or accessible input tool lets you build about a full page smoothly in a sitting. Before publishing with adult help, run a three-point Digital Check: (1) Headings and spacing look tidy, (2) Collaborator comments are answered thoughtfully in the draft, and (3) Personal privacy and photo credits are completely safe.",
    transfer: {
      setting: "Grade 4 class podcast script doc",
      prompt:
        "You and a partner share an online document drafting a one-page script about local pollinators. Your partner highlights your opening paragraph and leaves a comment: 'Could we shorten this welcome line so both hosts get a turn speaking in the first 30 seconds?' Which digital collaboration action fits best?",
      choices: [
        "Erase your partner's entire section of the script so you speak alone",
        "Revise the welcome line into two balanced host turns, tag your partner in the comment thread to check the new rhythm, and save the updated version",
        "Turn off internet sharing and print an unedited rough copy without telling your partner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which student workflow best reflects Grade 4 skill in using technology to produce, collaborate on, and publish a full page of writing?",
      choices: [
        "Composes a one-page guide on a keyboard or accessible input tool with organized headings, responds constructively to a peer's margin comment by revising the text, and checks privacy and image credits with an adult before posting to the class site",
        "Copies and pastes three paragraphs straight from an encyclopedia website without editing or crediting the source",
        "Types two brief sentences, ignores all partner feedback, and posts full home contact information publicly",
      ],
      correct: 0,
      rubric: {
        what: "using digital tools and accessible input to produce about a page of writing, collaborate via comments, and publish safely with adult guidance",
        notYet:
          "Produces only a few unformatted lines digitally, ignores collaborator comments, or overlooks basic online safety and source credit.",
        partly:
          "Drafts a near-page digital piece cleanly using keyboard or accessible input but needs reminders to respond to peer comments or check formatting before publishing.",
        yes:
          "Produces about a full page steadily with keyboard or accessible input, revises constructively from collaborator comments, and publishes safely with neat formatting.",
      },
    },
  },

  "ccss.writing.4.w.10": {
    materials:
      "two-track writing-schedule planner (Extended Multi-Day Project vs. Single-Sitting Writing) and reflection log cards",
    stimulus:
      "Fourth-Grade Weekly Writing Calendar:\n• Extended Project (2 Weeks): Biography report on Brooklyn Bridge engineer Emily Warren Roebling — Day 1–3 research notes, Day 4–5 outline & draft, Day 6–7 peer reflection & revision, Day 8–9 edit & publish.\n• Short Sitting A (Science, 15 minutes): Record three concrete observations after testing which soil drains water clearest.\n• Short Sitting B (Reading Workshop, 20 minutes): Write one evidence-backed response paragraph explaining why the main character trusted her brother.",
    teach:
      "Real fourth-grade writers build stamina by practicing BOTH long-stretch projects and focused single-sitting pieces across subjects—always working steadily at their own sustainable pace. An extended project (like the Emily Roebling biography) earns its depth across multiple days: you pause between drafting and revising so fresh eyes catch gaps in research or organization. A single-sitting piece (like a science drainage log or reader response) teaches you to focus immediately on the exact prompt, pick two or three sharp details, and finish a clear, complete response cleanly in one session.",
    guided: {
      prompt:
        "Look at the Fourth-Grade Weekly Writing Calendar. Why does the Emily Warren Roebling biography span multiple days while Short Sitting A (science drainage observations) happens in a single sitting?",
      choices: [
        "Because science observations are never important enough to revise later",
        "Because students can only write neatly on Tuesdays and Thursdays",
        "Because a researched biography requires time to gather multi-source notes, organize sections, reflect, and revise, whereas a focused lab observation captures clear immediate data in one sitting",
      ],
      correct: 2,
      hint: "Compare the scope and research/revision demands of a full multi-source biography versus recording three immediate lab observations.",
    },
    practice: {
      prompt:
        "You have one focused twenty-minute sitting for Short Sitting B (a single-paragraph reading response about character trust). Which routine uses that single sitting most effectively at a steady pace?",
      choices: [
        "Spend nineteen minutes drawing an elaborate cover page and write only three words of the response",
        "Take two minutes to pick one clear claim and two text details, spend most of the sitting writing the focused paragraph, and leave two minutes to re-read for clarity",
        "Start a ten-chapter biography of the book's author instead of answering the reading prompt",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Grade 4 writing task into whether it calls for an Extended Multi-Day Routine (research, reflection, revision) or a Focused Single-Sitting Routine.",
      pairs: [
        ["Multi-source state-history biography with bibliography and peer conference", "Extended multi-day writing routine"],
        ["One-paragraph math journal explaining how you solved a fraction model", "Focused single-sitting writing routine"],
        ["Three-section informative report with labeled diagrams and revision drafts", "Extended multi-day writing routine"],
        ["End-of-lab science reflection summarizing today's magnet trial results", "Focused single-sitting writing routine"],
      ],
    },
    check: {
      prompt:
        "Midway through Day 5 of the two-week Emily Roebling biography, a student finishes a rough draft and feels tempted to turn it in immediately without using Days 6–8. What big advantage of extended writing time would the student miss?",
      choices: [
        "Stepping back to reflect, verify missing facts, strengthen organization through revision, and polish mechanics carefully",
        "Making the margins wider so the draft looks three pages longer without adding information",
        "Changing the biography's subject to an entirely different century on the final morning",
      ],
      correct: 0,
    },
    reteach:
      "Think of writing routines like two kinds of hikes: a multi-day trail trek and a crisp afternoon loop. On a multi-day trek (research reports, polished narratives, formal opinion essays), you set daily checkpoints—Research, Plan, Draft, Pause & Reflect, Revise, Edit—so you never have to carry everything at once. On an afternoon loop (science summaries, math explanations, reading reflections), you pack light: focus straight on the prompt, organize a tight claim plus details, write steadily at your own comfortable pace, and run a quick readability check before turning it in.",
    transfer: {
      setting: "Social-studies exhibition prep",
      prompt:
        "Next month your class is preparing a four-paragraph local-history exhibit brochure (due in two weeks) AND also writing a ten-minute exit ticket summarizing today's map lesson. Which writing-practice plan handles both tasks sensibly?",
      choices: [
        "Try to finish the entire four-paragraph brochure in ten minutes tonight and ignore today's map exit ticket",
        "Spend two weeks writing one sentence on the exit ticket and leave the brochure blank until the morning of the exhibit",
        "Complete the map summary cleanly during today's short sitting, while mapping the brochure across scheduled days for research, drafting, feedback, and final editing",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which fourth-grade portfolio description best demonstrates steady routine writing across varied time frames, tasks, purposes, and audiences?",
      choices: [
        "Contains only one unfinished opening paragraph started in September and never revisited",
        "Includes a multi-week researched biography showing distinct planning, revision, and final drafts alongside completed single-sitting pieces from science, math, and reading written for clear audiences",
        "Contains ten identical copies of the same recess story copied word for word every Friday",
      ],
      correct: 1,
      rubric: {
        what: "maintaining extended multi-stage writing projects alongside focused single-sitting pieces across subjects, purposes, and audiences",
        notYet:
          "Stops after brief first drafts on extended projects or leaves short single-sitting writing tasks unfinished without matching routine to task.",
        partly:
          "Completes short single-sitting responses steadily but rushes through extended projects without using reflection and revision days.",
        yes:
          "Sustains extended multi-day pieces through research, reflection, and revision while also producing clear single-sitting writing across disciplines at a steady personal pace.",
      },
    },
  },

  // =========================================================================
  // RESEARCH & EVIDENCE-BASED WRITING (5 skills)
  // =========================================================================

  "ccss.writing.4.w.7": {
    materials:
      "research-angle wheel organizer (Central Topic → 3 Focused Sub-Questions → Synthesis Summary) and Pony Express inquiry cards",
    stimulus:
      "Short Research Project Plan — The Pony Express (1860–1861):\nBroad Topic: The Pony Express\nFocused Investigation Angles:\n• Angle 1 (Route & Geography): How did riders cross 1,900 miles of prairies, desert heat, and Sierra Nevada mountain snow between Missouri and California?\n• Angle 2 (Riders & Relay Logistics): How did teenage riders, mochila saddlebags, and relay stations every 10–15 miles keep mail moving day and night?\n• Angle 3 (Historical Turning Point): Why did the Pony Express operate for only eighteen months before closing in October 1861?",
    teach:
      "A strong Grade 4 research project does not just collect five random trivia facts about a huge topic—it investigates different angles of ONE topic so each sub-question deepens your picture of the whole. Look at the Pony Express plan: studying ONLY horse breeds would miss why the service existed, while studying Route & Geography, Relay Logistics, and the Telegraph Turning Point shows how daring riders solved a real communication gap until faster wire technology replaced them. Synthesizing your angles explains how the parts fit into one complete story.",
    guided: {
      prompt:
        "Look at the three Focused Investigation Angles for the Pony Express project. Why does splitting one broad topic into three distinct angles build stronger knowledge than asking a single vague question like 'What was the Pony Express?'",
      choices: [
        "Because three angles make you write about three completely unrelated historical eras",
        "Because each angle focuses your search on a distinct part of the topic—geography, operations, and why it ended—so the findings connect into a full understanding",
        "Because researchers are required to memorize every horse's name before reading about history",
      ],
      correct: 1,
      hint: "Notice how Angle 1, Angle 2, and Angle 3 each explore a different facet of the exact same 1860–1861 mail service.",
    },
    practice: {
      prompt:
        "You have gathered findings from all three Pony Express angles: brutal 1,900-mile terrain (Angle 1), rapid 10-mile horse swaps carrying locked mail pouches (Angle 2), and completion of the transcontinental telegraph line in October 1861 (Angle 3). Which synthesis statement shows how those angles fit together?",
      choices: [
        "Pony Express riders rode horses across dirt trails, and telegraphs also existed somewhere in the 1800s.",
        "Missouri and California are two states separated by mountains and prairies.",
        "Although clever relay stations let Pony Express riders cross 1,900 rugged miles in just ten days, the transcontinental telegraph delivered messages instantly across that same distance—ending the need for horse-carried mail after eighteen months.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each discovered Pony Express research note to the specific investigation angle it answers.",
      pairs: [
        ["Riders swapped tired horses for fresh mounts at relay cabins spaced roughly ten miles apart.", "Angle 2: Riders & relay logistics"],
        ["Deep winter snowdrifts in the Sierra Nevada mountains slowed riders crossing into California.", "Angle 1: Route & geography"],
        ["Once telegraph wires connected Omaha to Sacramento in October 1861, messages traveled in minutes.", "Angle 3: Why the service ended"],
        ["Mail stayed dry inside a leather saddle cover called a mochila that lifted off one horse onto the next.", "Angle 2: Riders & relay logistics"],
      ],
    },
    check: {
      prompt:
        "A student chooses the broad research topic 'Coral Reefs' and proposes these three sub-questions: (1) What colors are coral reefs? (2) Are coral reefs pretty? (3) Do coral reefs look cool in photos? How should the student revise those questions to investigate different genuine angles?",
      choices: [
        "Replace the repetitive opinion questions with distinct factual angles such as: How do tiny coral polyps build reef rock? Which ocean creatures depend on reefs for shelter? What environmental changes threaten reef health?",
        "Add a fourth question asking 'What is your favorite coral color?'",
        "Keep all three questions and add a fourth question about desert cacti",
      ],
      correct: 0,
    },
    reteach:
      "Picture a research topic like a museum statue sitting in the middle of a room—if you stand in only one corner, you miss the back and sides! Walk around your topic by writing two or three distinct 'How' or 'Why' sub-questions covering different angles (for example: How does it work? Where does it happen? What challenges or changes affected it?). After gathering notes for each angle, step back and write a synthesis connecting how Angle 1, Angle 2, and Angle 3 explain the big picture together.",
    transfer: {
      setting: "State-science fair inquiry board",
      prompt:
        "You are launching a short Grade 4 research project on 'Wildfire Detection'. Which set of sub-questions explores three complementary angles of that single topic?",
      choices: [
        "(1) What does fire look like? (2) What is the tallest skyscraper in Chicago? (3) How do submarines dive?",
        "(1) Are wildfires scary? (2) Are wildfires bright orange? (3) Do wildfires make loud crackling noises?",
        "(1) How did historic fire-lookout towers spot early smoke? (2) How do modern satellites and thermal cameras detect hot spots today? (3) How does faster detection help crews protect towns and habitats?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A fourth grader researches 'Ancient Roman Aqueducts' from two angles: Angle A (how gently sloped stone channels used gravity to move mountain spring water) and Angle B (how steady fresh water supported public fountains, baths, and farms). Which closing synthesis explains how BOTH angles fit together?",
      choices: [
        "By engineering gently sloped stone channels powered purely by gravity, Roman builders delivered dependable mountain water across miles of valleys—transforming daily hygiene, farming, and city growth.",
        "Roman aqueducts were built out of stone arches, and Rome is a famous European city.",
        "Gravity pulls apples down from trees, and ancient Romans also wrote Latin poetry.",
      ],
      correct: 0,
      rubric: {
        what: "conducting a short research project across distinct angles of one topic and synthesizing how findings connect",
        notYet:
          "Gathers scattered trivia on one narrow detail or wanders onto unrelated topics without focused sub-questions.",
        partly:
          "Investigates two clear aspects of a topic accurately but lists findings separately without showing how they fit together.",
        yes:
          "Formulates distinct, focused research angles on one topic, gathers relevant facts for each, and synthesizes them into unified knowledge.",
      },
    },
  },

  "ccss.writing.4.w.8": {
    materials:
      "three-column categorized note sheet (Habitat, Defense, Diet), relevance filter cards, and a clean source-list bookmark (Title, Author/Organization, Type)",
    stimulus:
      "Research Question: How does the Giant Pacific Octopus survive in cold northern oceans?\nSources Consulted:\n• Print Book: 'Deep-Water Cleverness' by Dr. Naomi Sato (2023)\n• Website: Pacific Marine Aquarium — 'Giant Pacific Octopus Fact Sheet'\n• Personal Experience: Saw a live octopus squeeze under a glass rock arch during our spring aquarium visit.\n\nCollected Raw Notes:\n1. Lives in chilly rocky dens along the northern Pacific coast from California to Japan. (Pacific Marine Aquarium)\n2. Changes skin color and bumpy texture in less than a second to match nearby kelp or rock. (Sato, p. 18)\n3. Uses a sharp beak hidden under its arms to crack crab and clam shells. (Sato, p. 22)\n4. My cousin bought a purple stuffed octopus keychain at the gift shop for twelve dollars. (Personal visit)",
    teach:
      "Responsible Grade 4 researchers do four jobs in order: gather relevant facts from print sources, digital sources, and firsthand experience; filter out off-topic trivia that does not answer the research question; sort paraphrased notes into clean categories; and keep an accurate list of every source consulted. Look at Raw Note 4 about the twelve-dollar gift-shop keychain—even though it really happened on your aquarium trip, it does not explain how octopuses survive in cold oceans, so filter it out while keeping your genuine habitat, defense, and diet notes properly credited.",
    guided: {
      prompt:
        "Look at the four Collected Raw Notes under the Giant Pacific Octopus research question. Which note should be filtered OUT because it is not relevant to how the octopus survives?",
      choices: [
        "Note 1 about chilly rocky dens along the northern Pacific coast",
        "Note 2 about changing skin color and bumpy texture to match kelp or rock",
        "Note 4 about buying a purple stuffed octopus keychain at the gift shop for twelve dollars",
      ],
      correct: 2,
      hint: "Compare every note directly against the research question: 'How does the Giant Pacific Octopus survive in cold northern oceans?'",
    },
    practice: {
      prompt:
        "Which note entry shows a clean, paraphrased research note sorted into the right category with proper source credit—rather than copying a whole webpage blindly with no source?",
      choices: [
        "Category: Defense | Note: Matches surrounding kelp or stone texture and color in under a second to hide from predators. | Source: 'Deep-Water Cleverness' by Dr. Naomi Sato, p. 18",
        "Category: Diet | Note: Lives in rocky dens from California to Japan. | Source: Somewhere on the internet",
        "Category: Habitat | Note: Stuffed octopus keychains cost twelve dollars in the museum shop. | Source: None needed",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each verified Giant Pacific Octopus research fact into the exact note category where it belongs.",
      pairs: [
        ["Dwells in cold rocky crevices along the northern Pacific coast", "Category: Habitat"],
        ["Squirts a cloud of dark ink and jets backward away from sharks", "Category: Defense"],
        ["Cracks crabs, clams, and shrimp with a hard parrot-like beak", "Category: Diet"],
        ["Shifts pigment cells rapidly to blend into pebble seabeds", "Category: Defense"],
      ],
    },
    check: {
      prompt:
        "Which source list entry gives clear, reliable fourth-grade credit for the two published sources in the stimulus?",
      choices: [
        "Sources: A blue library book and Google.",
        "Sources: (1) Sato, Naomi. 'Deep-Water Cleverness' (2023). (2) Pacific Marine Aquarium, 'Giant Pacific Octopus Fact Sheet' (website).",
        "Sources: My own brain plus one photo I liked.",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Filter, Folder, Credit' rule whenever you take research notes. First, FILTER every fact against your research question—if a neat detail about gift-shop prices or cartoon movies does not help answer your question, leave it out! Second, drop each kept fact into a labeled FOLDER (`Habitat`, `Defense`, `Diet`) written in brief bullet phrases in your own words. Third, tag EVERY note immediately with its SOURCE (`Author / Title / Organization`) so compiling your final source list takes seconds and honors the people who did the science.",
    transfer: {
      setting: "Social-studies regional report",
      prompt:
        "You are researching 'How early lighthouse lenses warned ships away from rocky reefs' using a history book, a maritime museum webpage, and notes from a lighthouse tour. Which raw note should you filter OUT while sorting the rest?",
      choices: [
        "The lighthouse gift shop sold blueberry saltwater taffy beside the parking lot.",
        "Stepped glass rings in a Fresnel lens bent scattered lamplight into one bright horizontal beam visible miles offshore.",
        "Keepers climbed 138 iron steps nightly to trim oil wicks and wind the clockwork rotation weights.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate these three research note setups for the question 'How do beavers transform wetland habitats?'. Which setup demonstrates relevant gathering, clean categorization, and clear source crediting?",
      choices: [
        "All facts pasted in one unorganized block from an unnamed website, including three jokes about beaver tails and zero source titles",
        "Relevant facts paraphrased under two categories ('Building Dams & Lodges' and 'Effects on Wildlife') from a library book ('Wetland Engineers' by R. Patel), a National Park Service article, and pond-walk observations, paired with a complete source list",
        "Two sentences copied word for word from a friend's poster with 'Internet' written at the bottom",
      ],
      correct: 1,
      rubric: {
        what: "gathering relevant facts from print, digital, and experiential sources, sorting paraphrased notes into categories, and listing sources",
        notYet:
          "Copies unorganized or off-topic details directly without categorizing notes or recording which sources provided the facts.",
        partly:
          "Sorts relevant facts into clear categories accurately but writes vague source credits such as 'a book' or 'a website'.",
        yes:
          "Filters for relevance across print, digital, and firsthand sources, organizes paraphrased notes cleanly into categories, and provides an accurate source list.",
      },
    },
  },

  "ccss.writing.4.w.9": {
    materials:
      "Claim-to-Text-Evidence linking strips (Literary Evidence vs. Informational Evidence) and paired lighthouse text excerpts",
    stimulus:
      "Paired Texts — Storms Along the Coast:\nText A (Literary Excerpt — 'Signal on Gull Rock'):\nRain hammered the lantern-room glass as twelve-year-old Owen climbed the spiral iron stairs with a tin of spare wicks tucked under his slicker. \"Grandpa's ankle is sprained, so the lamp stays lit on my watch,\" he whispered to himself, steadying the brass matchbox even though his fingers shook.\n\nText B (Informational Excerpt — 'How Fresnel Lenses Bend Light'):\nInvented by Augustin Fresnel in 1822, stepped glass prisms capture stray rays from a single oil flame and focus them into one concentrated beam. Because less light escapes upward or downward, ships eighteen miles offshore can spot a rocky headland even through heavy coastal rain.",
    teach:
      "Whether you are analyzing fiction (Text A) or nonfiction (Text B), Grade 4 analytical writing must stay anchored in what the text actually says—never vague guesses or unsupported personal opinions. Every analytical sentence pairs a clear claim with a tight, relevant text detail that proves THAT exact claim. Notice the match: to prove Owen is determined despite fear in Text A, cite his exact words (`\"the lamp stays lit on my watch\"`) and action (`steadying the brass matchbox even though his fingers shook`); to prove Fresnel lenses improved ship safety in Text B, cite how stepped prisms focus one flame so ships `eighteen miles offshore` can see through rain.",
    guided: {
      prompt:
        "Look at Text A ('Signal on Gull Rock'). A student makes this literary claim: 'Owen acts responsibly even when he feels nervous.' Which detail from Text A proves that exact claim?",
      choices: [
        "He whispers that the lamp will stay lit on his watch and steadies the brass matchbox even though his fingers shake",
        "Augustin Fresnel invented stepped glass prisms in 1822 to bend light into a single beam",
        "Lighthouses are usually painted red and white stripes so tourists take photographs of them",
      ],
      correct: 0,
      hint: "Look inside Text A for both Owen's sense of duty AND the specific physical clue that he feels nervous.",
    },
    practice: {
      prompt:
        "Now look at Text B ('How Fresnel Lenses Bend Light'). Which text detail directly backs up the informational claim: 'Fresnel lenses prevent lamp light from going to waste'?",
      choices: [
        "Twelve-year-old Owen climbed the spiral iron stairs carrying spare wicks under his slicker",
        "Stepped glass prisms capture stray rays from a single oil flame so less light escapes upward or downward",
        "Lighthouses often stand near sandy beaches where seagulls nest in summer",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each text detail from the paired excerpts to the analytical claim it directly supports.",
      pairs: [
        ["\"Grandpa's ankle is sprained, so the lamp stays lit on my watch.\"", "Claim (Text A): Owen steps up to take responsibility for his family"],
        ["Steadying the brass matchbox even though his fingers shook", "Claim (Text A): Owen keeps working despite feeling nervous"],
        ["Stepped glass prisms capture stray rays into one concentrated beam", "Claim (Text B): Fresnel design focuses light efficiently"],
        ["Ships eighteen miles offshore can spot a rocky headland in heavy rain", "Claim (Text B): Focused beams increase maritime safety"],
      ],
    },
    check: {
      prompt:
        "A student writes this analytical line about Text B: 'Fresnel lenses helped sailors stay safe during storms. For example, Owen wore a yellow rain slicker on Gull Rock.' Why is the cited detail misaligned with the claim?",
      choices: [
        "Because students are never allowed to mention rain gear in analytical paragraphs",
        "Because the sentence forgot to mention what color Owen's sneakers were",
        "Because Owen's slicker comes from the fictional story and says nothing about how Fresnel lenses guide ships; the claim needs Text B's evidence about concentrated beams reaching eighteen miles through rain",
      ],
      correct: 2,
    },
    reteach:
      "Treat every analytical claim like a locked suitcase and your text evidence like the exact matching key. After you write a claim about a story or nonfiction passage, point physically to the exact sentence in the text that made you think it! Ask yourself: 'Does this exact quote or paraphrased detail actually prove MY claim, or does it merely sit in the same text?' Keeping every cited detail locked tightly to its claim makes literary analysis and informational research rock solid.",
    transfer: {
      setting: "Paired-text reading response",
      prompt:
        "You read a nonfiction article explaining how mangrove roots slow ocean storm surges AND a poem celebrating silver herons nesting in mangrove branches. Your essay prompt asks: 'Analyze how the nonfiction author proves mangroves protect coastal towns.' Which evidence choice stays tightly grounded in the right text and claim?",
      choices: [
        "Quote the poem's description of silver heron feathers shining at sunrise",
        "Cite the nonfiction article's data showing that dense tangled mangrove roots absorb wave energy and reduce shoreline flooding during hurricanes",
        "Write from memory that beaches are fun places to collect smooth shells in July",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three student analytical sentences connecting BOTH paired texts ('Signal on Gull Rock' and 'How Fresnel Lenses Bend Light') to the claim: 'Keeping coastal ships safe depends on both reliable technology and dependable human care.' Which response grounds BOTH parts of the claim directly in the texts?",
      choices: [
        "Both texts are about water and storms, which proves lighthouses are really interesting places to visit on vacation.",
        "Text A shows Owen likes climbing stairs quickly, while Text B says glass prisms were made in 1822.",
        "Text B explains how Fresnel's stepped glass prisms focus one oil flame into a beam visible eighteen miles offshore in rain, while Text A shows that technology still relies on steady human care as Owen climbs the stairs with spare wicks to keep the lamp lit despite shaking hands.",
      ],
      correct: 2,
      rubric: {
        what: "drawing accurate, relevant evidence from literary and informational texts and tying each cited detail clearly to its analytical claim",
        notYet:
          "Makes unsupported claims or pulls unrelated details from a mismatched text without connecting evidence to the point being argued.",
        partly:
          "Cites an accurate detail from one text cleanly but leaves the connection between detail and claim unclear or mismatches a second source.",
        yes:
          "Selects precise evidence from literary and informational texts and clearly explains how each cited detail proves the exact claim.",
      },
    },
  },

  "ccss.writing.4.w.9a": {
    materials:
      "literary-evidence T-chart (Claim about Character/Setting/Theme | Specific Text Proof: Thoughts, Words, Actions) and colored text markers",
    stimulus:
      "Literary Excerpt — 'Tessa's Bridge':\nWhen the glue on the main arch snapped during third-period testing, Tessa's partner, Malik, slumped into his chair and muttered, \"Forget it—we'll never hold ten washers now.\" Tessa stared at the splintered toothpicks for five quiet seconds, her throat tight with disappointment. Then she slid the spare wooden ruler across the desk. \"We still have twelve minutes,\" she said calmly, tapping the broken joint. \"If we double-brace the triangles underneath, the weight spreads out instead of snapping the center.\" Slowly, Malik sat forward and picked up the glue bottle. When their repaired span finally held fourteen steel washers without creaking, Tessa handed the trophy ribbon to Malik first so both their names went on the class chart together.",
    teach:
      "When fourth graders write about stories, dramas, or poems, strong literary analysis goes far beyond saying 'Tessa is nice' or retelling the whole plot—it names a clear trait, theme, or turning point and backs it up with specific evidence from a character's words, thoughts, or actions. Look inside 'Tessa's Bridge': we know Tessa is a calm, generous problem-solver NOT because the narrator calls her 'calm and generous', but because she pauses for five quiet seconds through disappointment, explains how double-bracing triangles spreads weight, and hands Malik the ribbon first so both partners share credit.",
    guided: {
      prompt:
        "Read 'Tessa's Bridge' in the stimulus. Which specific detail from the text best supports the literary claim: 'Tessa stays focused on solving the problem even though she feels discouraged at first'?",
      choices: [
        "Her throat feels tight with disappointment for five quiet seconds, yet she calmly proposes double-bracing the triangles underneath to spread out the weight",
        "The class used steel washers and wooden toothpicks during third-period science testing",
        "Tessa probably gets straight A's in math and builds wooden birdhouses every weekend",
      ],
      correct: 0,
      hint: "Look for a single evidence strand that shows BOTH her honest moment of disappointment AND her constructive action right afterward.",
    },
    practice: {
      prompt:
        "Which text detail from 'Tessa's Bridge' best proves the claim that Tessa's steady attitude helped shift Malik's mindset?",
      choices: [
        "Malik slumped into his chair at the very beginning of third period",
        "The wooden ruler sat near the edge of the classroom science desk",
        "After Tessa spoke calmly and proposed a fix, Malik sat forward slowly and picked up the glue bottle to rejoin the repair",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each specific quote or action from 'Tessa's Bridge' to the literary claim it best supports.",
      pairs: [
        ["Her throat tight with disappointment for five quiet seconds", "Shows Tessa's honest inner reaction when the arch snaps"],
        ["\"If we double-brace the triangles underneath, the weight spreads out.\"", "Shows Tessa uses clear reasoning instead of blaming her partner"],
        ["Slowly, Malik sat forward and picked up the glue bottle.", "Shows Malik changes from giving up to re-engaging"],
        ["Tessa handed the trophy ribbon to Malik first so both names went on the chart.", "Shows Tessa values teamwork and shared credit"],
      ],
    },
    check: {
      prompt:
        "A student writes about 'Tessa's Bridge': 'Tessa is a great teammate because she is super friendly and probably helps everyone at recess too.' Why does this response need revision under Grade 4 standard W.4.9a?",
      choices: [
        "Because students are never allowed to describe a character as a good teammate",
        "Because it guesses about recess instead of citing actual story evidence—such as Tessa encouraging Malik without blame and sharing credit on the chart",
        "Because the sentence uses the word 'because' in the middle",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you write about a story, play, or poem, play 'Detective in the Text'—never invent outside habits the author never wrote! Make your claim about a character, setting, or theme, then point to ONE of three kinds of direct literary clues: (1) What the character THINKS or feels inside (`her throat tight with disappointment`), (2) What the character SAYS aloud (`\"We still have twelve minutes\"`), or (3) What the character DOES (`handed the ribbon to Malik first`). Follow your detail with one clear sentence explaining how it proves your point.",
    transfer: {
      setting: "Drama scene written response",
      prompt:
        "You read a short class play where Stage Direction reads: '[LEO glances twice at the stormy window, quietly drapes his dry wool coat over his younger sister's shoulders, and turns up the lantern wick.]' Your written response argues that Leo is protective of his sister. Which sentence cites the drama text accurately?",
      choices: [
        "The stage directions prove Leo is protective because he checks the stormy window, quietly places his own dry wool coat over his sister's shoulders, and brightens the lantern for her.",
        "Leo is protective because big brothers in plays are always brave and never get cold themselves.",
        "The play takes place indoors near a window that has a brass lantern sitting on a shelf.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three written responses analyzing the theme of 'Tessa's Bridge'. Which response states a clear literary theme AND supports it with accurate, specific details from the story?",
      choices: [
        "The theme of 'Tessa's Bridge' is building wooden bridges. First the bridge broke, then they glued it, and then it held fourteen washers.",
        "A key theme in 'Tessa's Bridge' is that calm problem-solving and shared encouragement can turn a setback into team success: when the snapped arch makes Malik mutter \"Forget it,\" Tessa channels her disappointment into double-bracing the triangles, bringing Malik back into the build until their bridge holds fourteen washers.",
        "The theme is that glue dries fast in third period if you have twelve extra minutes left before the bell.",
      ],
      correct: 1,
      rubric: {
        what: "writing about stories, dramas, or poems using specific character thoughts, words, and actions as text evidence",
        notYet:
          "Offers unsupported character guesses or bare plot retelling without citing specific details from the literary text.",
        partly:
          "Names a valid claim about a character or theme and mentions one general event, but omits exact words, thoughts, or actions that prove it.",
        yes:
          "Supports literary claims about characters, settings, or themes with well-chosen quotes or specific details of thoughts, dialogue, and actions.",
      },
    },
  },

  "ccss.writing.4.w.9b": {
    materials:
      "author's-evidence analysis organizer (Author's Point | Supporting Reason/Evidence in Text | Quote or Paraphrase) and mangrove text cards",
    stimulus:
      "Informational Excerpt — 'How Mangrove Roots Guard the Coast':\nAlong tropical shorelines, mangrove trees act as living breakwaters that protect coastal towns far better than bare sandy beaches. Their tangled prop roots arch downward into shallow saltwater like woven wooden baskets, slowing incoming hurricane waves before they slam into seawalls. In a 2021 coastal study, wide bands of mangrove forest cut wave height by up to 66 percent during severe storms. Those same submerged roots also trap floating mud and sand particles, gradually building up firmer ground that prevents shoreline erosion. Meanwhile, tiny juvenile snapper and shrimp shelter among the submerged root mazes, turning one coastal forest into both a storm shield and a marine nursery.",
    teach:
      "When fourth graders write about informational texts, you are not just repeating random facts—you explain HOW the author uses reasons and concrete evidence to back up each point, quoting or paraphrasing exact passages that prove your claims about the text. Look at 'How Mangrove Roots Guard the Coast': the author supports the main point that mangroves shield towns from storms by combining a clear mechanism (tangled prop roots slow incoming waves) with a concrete quantitative study (`cut wave height by up to 66 percent during severe storms`). Quoting or accurately paraphrasing that evidence proves your written explanation.",
    guided: {
      prompt:
        "Read 'How Mangrove Roots Guard the Coast'. How does the author back up the point that mangrove forests protect shorelines better than bare beaches during severe storms?",
      choices: [
        "By sharing a fictional poem about sailors sailing past tropical islands",
        "By stating only that mangrove leaves look prettier than plain sand",
        "By explaining how arching prop roots slow incoming waves AND citing a 2021 coastal study showing mangroves cut wave height by up to 66 percent",
      ],
      correct: 2,
      hint: "Look in sentences 2 and 3 for BOTH the physical reason (how roots act on waves) AND the measured study statistic.",
    },
    practice: {
      prompt:
        "A student makes this claim about the mangrove article: 'The author proves that mangroves actually help create stronger coastal land over time.' Which paraphrase from the text supports that exact claim accurately?",
      choices: [
        "The passage states that mangrove forests live along warm tropical shorelines near coastal towns.",
        "According to the article, submerged mangrove roots catch drifting mud and sand, steadily building firmer shoreline ground that slows erosion.",
        "The author notes that young snapper and shrimp swim safely inside tangled underwater roots.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each point in 'How Mangrove Roots Guard the Coast' to the exact piece of text evidence the author uses to back it up.",
      pairs: [
        ["Point: Mangroves weaken destructive storm waves.", "A 2021 study found wide mangrove bands cut wave height by up to 66 percent."],
        ["Point: Mangroves reduce shoreline erosion.", "Submerged roots trap floating mud and sand to build firmer ground."],
        ["Point: Mangroves function as a marine nursery.", "Juvenile snapper and shrimp shelter among the underwater root mazes."],
        ["Point: Root shape helps slow rushing water physically.", "Tangled prop roots arch into shallow saltwater like woven wooden baskets."],
      ],
    },
    check: {
      prompt:
        "Which written response correctly quotes AND explains evidence from 'How Mangrove Roots Guard the Coast' to support the claim that mangroves serve more than one ecological role?",
      choices: [
        "The author shows mangroves protect coasts and sustain ocean life at the same time, explaining that tangled roots both reduce storm wave height by up to 66 percent and shelter young snapper and shrimp, \"turning one coastal forest into both a storm shield and a marine nursery.\"",
        "Mangroves are green trees that grow in saltwater and everybody thinks tropical forests are neat to visit.",
        "The author says \"woven wooden baskets\" are sold near tropical beaches so coastal towns earn extra money during storms.",
      ],
      correct: 0,
    },
    reteach:
      "Writing about nonfiction works like inspecting a bridge's support beams. First, identify the author's main POINT (`Mangroves shield towns from storms` or `Mangroves prevent erosion`). Second, hunt inside that exact paragraph for the author's PROOF—look for studies, percentages, cause-and-effect explanations, or concrete examples. Third, weave that proof into your own writing either as a sharp, accurate paraphrase in your own words or a short, properly punctuated quotation tied directly to the claim you are explaining.",
    transfer: {
      setting: "Science article written analysis",
      prompt:
        "You read a short article titled 'Why City Trees Cool Hot Sidewalks' containing this evidence: 'Thermometer readings along Maple Avenue showed shaded sidewalks stayed 18 degrees cooler than treeless pavement two blocks away, while tree leaves released cool water vapor through transpiration.' Which analytical sentence accurately explains how the author supports the claim that street trees lower summer heat?",
      choices: [
        "The author supports the claim by arguing that oak trees have prettier autumn leaves than maples.",
        "The author proves street trees cool cities by describing how squirrels store acorns in bark crevices.",
        "The author backs up the cooling claim with both a direct comparison measurement—shaded Maple Avenue sidewalks measured 18 degrees cooler than bare pavement—and the biological explanation of leaf transpiration.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three fourth-grade analytical paragraphs responding to 'How Mangrove Roots Guard the Coast'. Which response best explains how the author uses reasons and evidence to support key points?",
      choices: [
        "I liked reading about mangroves because shrimp are tiny and hurricanes sound loud. Scientists should plant lots of trees everywhere.",
        "In 'How Mangrove Roots Guard the Coast,' the author supports the claim that mangroves outperform bare beaches by combining clear cause-and-effect explanations with measured data. First, the text explains that arching prop roots act 'like woven wooden baskets' to slow waves and cites a 2021 study showing up to a 66 percent drop in wave height. Next, it adds that roots trap sand and mud to curb erosion while sheltering young fish and shrimp.",
        "Mangrove trees grow near water. Hurricanes have big waves. Snapper and shrimp are ocean animals that swim in shallow water.",
      ],
      correct: 1,
      rubric: {
        what: "writing about informational texts by explaining how the author uses reasons and evidence, backed by accurate quotes or paraphrases",
        notYet:
          "Lists loosely related facts or personal reactions without identifying the author's points or citing supporting evidence from the text.",
        partly:
          "Identifies one author point and includes a fact from the text, but paraphrases inaccurately or leaves out how the evidence supports the point.",
        yes:
          "Clearly explains how an informational author uses reasons and evidence to back up points, citing accurate quotes or paraphrases tied tightly to each claim.",
      },
    },
  },
};
