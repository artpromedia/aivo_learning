/**
 * Wave 2 Grade 5 Writing skill lessons (`writing-g5`).
 *
 * Covers all 42 Grade 5 writing skills across handwriting & transcription,
 * sentence construction & conventions, opinion argument, informative writing,
 * narrative craft, revision & publishing, and multi-source research. Every
 * lesson follows the full 7-phase instructional arc with authentic Grade 5
 * student drafts or source excerpts (`stimulus`), self-paced access, honest
 * digital recognition checks (R12), and observable composition rubrics.
 */

export const lessons = {
  // =========================================================================
  // HANDWRITING & TRANSCRIPTION (3 skills)
  // =========================================================================

  "aivo.writing.5.fast-usable-notes": {
    materials: "two-column listening-note template, personal abbreviation key card (w/, b/c, ->, +, #), and a lined Grade 5 notebook",
    stimulus:
      "Spoken Mini-Talk Excerpt — Urban Rooftop Beehives\n\"Many cities now place honeybee hives on flat rooftops above libraries and schools. Rooftops keep bees away from crowded sidewalks while giving them access to balcony planters, street trees, and park clover. Beekeepers inspect each hive once a month to check honey stores and mite levels, and they place shallow trays of pebbles and water nearby so bees can drink safely without drowning.\"",
    teach:
      "Effective listening notes capture key ideas without trying to copy every spoken word. In Grade 5, strong note-takers strip out filler words, record nouns, verbs, and numbers, and rely on a consistent personal shortcut key such as 'w/' for 'with', 'b/c' for 'because', '->' for 'leads to', and 'mo.' for 'month'. Notice how the rooftop-beehive talk condenses into three scannable lines: 'Flat roofs -> bees away from sidewalks + near park clover; Beekeepers chk hives 1x/mo. (honey + mites); Shallow pebble water trays -> safe drinking.' You can always pause or replay a talk when you need extra processing time, and the real test of any shortcut is whether you can still decode it accurately hours later.",
    guided: {
      prompt: "Based on the spoken excerpt about urban rooftop beehives, which handwritten note captures the third key point cleanly while staying readable later the same day?",
      choices: [
        "Beekeepers chk hives 1x/mo. for honey & mites; pebble water trays -> bees drink safely",
        "Many cities now place honeybee hives on flat rooftops above libraries and schools every year",
        "b hvs rftps wtr pbl drnk sfly mnth chk hny mts",
      ],
      correct: 0,
      hint: "Look for the note that uses clear, familiar abbreviations and keeps both the monthly inspection and the pebble water trays understandable.",
    },
    practice: {
      prompt: "During a five-minute science talk on rooftop gardens, a student writes 'rt gdn -> cl bldg + hld rn' and later forgets what 'cl' and 'hld' stood for. Which revision improves the shortcut system for rereading later?",
      choices: [
        "Copy the speaker's entire paragraph word for word from start to finish",
        "Drop every vowel from every word in the notebook to shorten each line",
        "Keep a small legend of reused symbols and shorten only words you reliably recognize, like 'roof gdn -> cools bldg + holds rain'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each listening-note shortcut or habit to the purpose it serves while taking notes on a spoken talk.",
      pairs: [
        ["Writing '->' between cause and effect", "Shows a link without writing a full phrase"],
        ["Asking to pause or replay a dense explanation", "Protects accuracy when ideas come closely together"],
        ["Jotting a tiny key like 'bkpr = beekeeper' in the margin", "Keeps a custom abbreviation readable later"],
        ["Skipping filler phrases such as 'well, you see'", "Saves space for core facts and examples"],
      ],
    },
    check: {
      prompt: "A classmate takes notes on the rooftop-beehive talk by copying the entire first sentence verbatim and missing the last two sentences completely. Which advice addresses the real note-taking issue?",
      choices: [
        "Switch to a smaller pencil so every sentence fits on a single line",
        "Capture short key phrases and consistent symbols for each main point rather than copying full opening sentences",
        "Wait until the speaker finishes the whole talk before writing a single word down",
      ],
      correct: 1,
    },
    reteach:
      "Think of listening notes like trail markers rather than a painted portrait. A trail marker does not show every leaf on the mountain; it gives just enough signal to guide you back to the exact idea later in the day. Build a personal set of five to eight reliable symbols—such as '&', '->', 'w/', 'b/c', and '1x/mo.'—and test your notes by reading them aloud to a partner after lunch. If you stumble over an abbreviation you invented on the spot, spell out a few more letters next time so your future self never has to guess.",
    transfer: {
      setting: "Museum ranger talk",
      prompt: "A park ranger explains: 'Sea otters wrap themselves in giant kelp blades before sleeping so ocean currents do not drift them out to open water.' Which notebook entry best records that idea using rereadable shorthand?",
      choices: [
        "Sea otters wrap in kelp b/f sleep -> currents don't drift them away",
        "s otr wrp klp slp crnt drft opn wtr",
        "Giant kelp grows tall underwater in cold coastal forests near rocks",
      ],
      correct: 0,
    },
    show: {
      prompt: "A guest speaker says: 'Historic wooden covered bridges had roofs mainly to keep rain and snow off the load-bearing timber trusses, helping the bridge last seventy years instead of ten.' Which handwritten note best demonstrates usable Grade 5 shorthand?",
      choices: [
        "Covered bridges look charming in autumn photographs across New England towns",
        "Historic wooden covered bridges had roofs mainly to keep rain and snow off",
        "Bridge roofs protect timber trusses from rain/snow -> last ~70 yrs vs. 10",
      ],
      correct: 2,
      rubric: {
        what: "capturing key points from a spoken passage in handwritten notes with abbreviations that remain readable later",
        notYet: "Copies verbatim fragments while missing later key points, or uses unclear shortcuts that cannot be decoded afterward.",
        partly: "Captures most spoken key points in shorthand, with one or two unclear abbreviations or a missed supporting detail.",
        yes: "Records all key points from a spoken passage using consistent, readable abbreviations and rereads them accurately later the same day, using pauses or replays as needed.",
      },
    },
  },

  "aivo.writing.5.format-typed-piece": {
    materials: "word-processor formatting checklist card (Title, Enter for Paragraphs, Line Spacing, Alignment) and a before/after printed sample",
    stimulus:
      "Unformatted Typed Draft — Lock Chambers on the Erie Canal\nLock Chambers on the Erie Canal Boats traveling across New York in 1825 had to climb hundreds of feet uphill from the Hudson River to Lake Erie. Engineers solved this slope problem by building eighty-three stone lock chambers along the route.   Each lock worked like a water staircase.   First, a boat floated into a chamber and workers shut the heavy wooden gates behind it.   Next, sluice valves opened to let water pour in and lift the boat up to the higher canal level.",
    teach:
      "Formatting a typed document makes your ideas easy for readers to scan without altering a single word of the writer's message. In Grade 5, clean layout relies on four editor controls rather than pressing the spacebar repeatedly: put the title on its own top line (centered or bolded), press Enter once between logical paragraphs, set consistent single or 1.5 line spacing across the whole piece, and remove uneven double or triple spaces between sentences. Notice that in the Erie Canal draft, 'Lock Chambers on the Erie Canal' runs straight into the first sentence, two separate topics sit mashed into one block, and extra spaces create gaps before 'Each' and 'First'.",
    guided: {
      prompt: "Look at the unformatted Erie Canal draft. Which first formatting step separates the title from the body while leaving every word intact?",
      choices: [
        "Delete the title words and rewrite the opening sentence to mention 1825 first",
        "Place the cursor after 'Canal', press Enter to move 'Boats' onto a new line, and center or bold the title line",
        "Tap the spacebar twenty times after 'Canal' until 'Boats' wraps down to the next line",
      ],
      correct: 1,
      hint: "Use the Enter key and alignment controls—never a long string of spaces—to set a title on its own line without changing the wording.",
    },
    practice: {
      prompt: "Where does a paragraph break belong in the Erie Canal draft so the piece shifts cleanly from the historical problem to how a lock actually operates?",
      choices: [
        "Right before 'Each lock worked like a water staircase.'",
        "Right before 'Engineers solved this slope problem by building stone lock chambers.'",
        "Right after the word 'water' in the middle of the final sentence",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each formatting problem in a typed draft to the editor control that fixes it cleanly without changing the wording.",
      pairs: [
        ["Title sits glued to the first sentence", "Press Enter after the title and apply title alignment"],
        ["Lines are cramped in paragraph one and wide apart in paragraph two", "Select all text and apply uniform line spacing"],
        ["Three blank spaces sit before several sentences", "Replace extra spaces with a single standard space"],
        ["Two different topics are fused into one long wall of text", "Insert a paragraph break with Enter at the topic shift"],
      ],
    },
    check: {
      prompt: "After formatting the Erie Canal piece, a student checks their finished version and notices they accidentally replaced 'eighty-three stone lock chambers' with 'many locks'. Why does that violate the formatting task?",
      choices: [
        "Because titles should never contain numbers spelled out in words",
        "Because double spacing is required whenever a draft mentions a year",
        "Because formatting adjusts layout, breaks, and spacing while preserving the original wording unchanged",
      ],
      correct: 2,
    },
    reteach:
      "Picture formatting as hanging a finished painting in a clean frame: you straighten the edges and give it breathing room, but you do not repaint the canvas. Run a three-pass layout check in your word processor. Pass 1 puts the title on its own styled top line. Pass 2 inserts Enter breaks wherever a new main idea starts—and never uses the spacebar to push lines around. Pass 3 highlights the entire draft to set one even line-spacing value and confirms by comparing side by side that every single word still matches the original text.",
    transfer: {
      setting: "Class science newsletter",
      prompt: "You receive a classmate's typed article on composting where paragraph one is single-spaced in 11-point font and paragraph two is double-spaced in 14-point font, with the title centered correctly. Which editor action cleans up the layout without changing the classmate's writing?",
      choices: [
        "Shorten paragraph two by cutting three facts so both paragraphs have equal word counts",
        "Highlight both body paragraphs and apply one consistent font size and line-spacing setting",
        "Add blank lines between every individual sentence in paragraph one",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student submits a formatted version of a typed history report. Which inspection confirms the student met every Grade 5 formatting criterion?",
      choices: [
        "The title sits on its own top line, breaks mark topic shifts, spacing stays even, and every word matches the original",
        "Every sentence begins on a brand-new line with double spacing, and three long historical words were shortened for neat margins",
        "The title appears in bold inside paragraph one, and even spacebar taps line up the left edge of each typed paragraph",
      ],
      correct: 0,
      rubric: {
        what: "formatting a typed piece with a clean title line, paragraph breaks, and uniform spacing without altering its wording",
        notYet: "Leaves the title merged into the body, uses repeated spaces for layout, or alters words while adjusting appearance.",
        partly: "Applies a title line and paragraph breaks with editor controls, with one minor spacing inconsistency or small wording change.",
        yes: "Uses editor controls to format a distinct title line, logical paragraph breaks, and even spacing throughout while keeping every word unchanged.",
      },
    },
  },

  "aivo.writing.5.type-twenty-wpm": {
    materials: "printed copy-typing reference card, document holder beside the screen, and an accuracy-tracking log",
    stimulus:
      "Printed Field Card — Monarch Migration\nEach autumn, monarch butterflies travel from northern meadows to high mountain fir forests in central Mexico. Clustering tightly on evergreen branches helps the insects conserve warmth during frosty nights. Biologists tag delicate wings with tiny adhesive stickers to trace migration corridors and monitor overwintering populations.",
    teach:
      "Steady copy-typing from a printed page grows out of rhythm, posture, and visual tracking—never frantic mashing at the keys. In Grade 5, writers build toward a comfortable working rate of around twenty words per minute across ordinary writing sessions by keeping their eyes on the printed copy, using home-row or consistent accessible keystrokes, and letting familiar words flow smoothly without stopping to backspace every second letter. If you encounter an unfamiliar academic word such as 'adhesive' or 'corridors', slow down for that single word, read its syllables carefully on the card, and resume your steady pace.",
    guided: {
      prompt: "While transcribing the printed monarch field card at your own steady pace, which habit best supports accurate spelling of familiar words and smooth rhythm?",
      choices: [
        "Look down at the keyboard for every single letter and reread the entire paragraph after each word",
        "Type without checking the printed card at all and fix all mistakes the next morning",
        "Keep the printed card beside the monitor, type familiar words in steady chunks, and check syllable spellings on unfamiliar terms like 'adhesive'",
      ],
      correct: 2,
      hint: "Think about where your eyes stay most of the time and when it makes sense to pause briefly for a tricky word.",
    },
    practice: {
      prompt: "A fifth grader transcribes the monarch field card and produces: 'Each autum, monarch buterflies travel from northern meadows to high mountain fir forests in central Mexico.' What does this ordinary work sample tell the writer to focus on next?",
      choices: [
        "Practice reading familiar words in complete letter patterns before pressing Enter, while keeping a calm working rhythm",
        "Abandon keyboarding altogether because two spelling slips appeared in a thirty-word sample",
        "Press keys harder so double letters like 'tt' appear automatically",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each copy-typing situation on the monarch card to the most effective Grade 5 keyboarding strategy.",
      pairs: [
        ["Typing high-frequency words like 'from', 'high', and 'during'", "Keep a steady rhythm using familiar finger or switch patterns"],
        ["Reaching an unfamiliar academic word like 'corridors'", "Pause briefly to chunk the syllables from the printed source"],
        ["Losing your place between line 2 and line 3 on paper", "Slide a paper ruler or index card underneath the active line"],
        ["Finishing a typed paragraph from a printed source", "Proofread once against the page to catch slipped familiar words"],
      ],
    },
    check: {
      prompt: "When a teacher reviews ordinary Grade 5 copy-typing samples for steady accuracy, which error pattern still aligns with the target expectation?",
      choices: [
        "Skipping whole lines of the printed source to finish earlier",
        "Spelling everyday words like 'forests' and 'nights' accurately while needing a brief check on an unfamiliar technical term like 'overwintering'",
        "Misspelling common words like 'from', 'each', and 'with' throughout the paragraph",
      ],
      correct: 1,
    },
    reteach:
      "Think of copy-typing like playing a steady beat on a drum: accuracy comes first, and smooth flow grows naturally once your hands stop hesitating over familiar words. Set your printed page upright beside the screen and rest a bookmark under the line you are copying so your eyes do not jump rows. Move in short, calm word phrases—three or four familiar words at a time—and give unfamiliar science or history vocabulary a deliberate syllable-by-syllable look before moving on. Every ordinary writing sample builds comfortable stamina at your own pace.",
    transfer: {
      setting: "Library bibliography card",
      prompt: "You need to type a printed museum placard about ancient Egyptian papyrus into your research notes. The placard includes familiar words plus the unfamiliar term 'hieroglyphics'. Which copy-typing routine handles this source cleanly?",
      choices: [
        "Skip typing 'hieroglyphics' on the first pass and leave a wide blank gap in your notes to fill in next week",
        "Guess the spelling of every unfamiliar ancient term by ear without looking back up at the printed placard",
        "Type familiar words smoothly at your own pace, slow down to check 'hieroglyphics' carefully, and scan once at the end",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two students type the same 40-word printed passage during regular classwork. Student A types smoothly with zero errors on familiar words and one letter swap in the unfamiliar word 'bioluminescent'. Student B types with nine errors in common words like 'their' and 'about'. Which evaluation matches the Grade 5 transcription standard?",
      choices: [
        "Student B meets the accuracy standard better because every line ended with a period",
        "Student A shows the target accuracy pattern—clean spelling on familiar words with errors limited to an unfamiliar word",
        "Neither student can meet the standard unless they take a stressful one-minute drill",
      ],
      correct: 1,
      rubric: {
        what: "copy-typing from a printed source at a steady working pace with accurate spelling on familiar words",
        notYet: "Produces frequent letter swaps or omitted words across common, familiar vocabulary when copying from print.",
        partly: "Transcribes most familiar words accurately at a steady pace, with occasional slips on common words or skipped punctuation.",
        yes: "Transcribes from a printed page at a steady, self-paced working rhythm with spelling errors limited only to genuinely unfamiliar words.",
      },
    },
  },

  // =========================================================================
  // SENTENCE CONSTRUCTION & CONVENTIONS (15 skills)
  // =========================================================================

  "ccss.writing.5.l.1": {
    materials: "Grammar Craft Editing Card (Tense Timeline + Paired Connectors) and two colored editing pens",
    stimulus:
      "Student Draft — Testing Cedar Creek\n(1) Before our fifth-grade class arrived at Cedar Creek on Tuesday, our science teacher had packed test strips and clipboards into two waterproof crates. (2) Neither the cold breeze or the muddy bank stops our team from collecting samples. (3) By noon, we have tested three spots and record every water temperature in our lab logs. (4) Both Maya and Devon have compared the new numbers with last autumn's chart.",
    teach:
      "Standard English grammar holds a whole passage together when verb tenses and connectors agree across every sentence. In Grade 5, editing a full passage means checking two major systems at once: verb timelines (including perfect tenses like 'had packed' and 'have compared' with no sudden, unjustified jumps from past to present) and paired correlative conjunctions ('neither... nor', 'either... or', 'both... and'). Look closely at 'Testing Cedar Creek': Sentence 1 properly uses past perfect ('had packed') for an action finished before arrival, and Sentence 4 properly pairs 'Both... and' with present perfect ('have compared'), while Sentences 2 and 3 slip in both connector pairing and tense consistency.",
    guided: {
      prompt: "Read Sentence 2 of 'Testing Cedar Creek': 'Neither the cold breeze or the muddy bank stops our team from collecting samples.' Which revision fixes both the correlative conjunction and the passage's past-tense timeline?",
      choices: [
        "Neither the cold breeze nor the muddy bank stopped our team from collecting samples.",
        "Neither the cold breeze and the muddy bank stops our team from collecting samples.",
        "Either the cold breeze nor the muddy bank will stop our team from collecting samples.",
      ],
      correct: 0,
      hint: "Pair 'neither' with 'nor' and match the verb tense to Tuesday's completed field trip.",
    },
    practice: {
      prompt: "Look at Sentence 3 of 'Testing Cedar Creek': 'By noon, we have tested three spots and record every water temperature in our lab logs.' Which edit brings both verbs into the accurate past-time sequence of Tuesday's trip?",
      choices: [
        "By noon, we will test three spots and recording every water temperature in our lab logs.",
        "By noon, we are testing three spots and had record every water temperature in our lab logs.",
        "By noon, we had tested three spots and recorded every water temperature in our lab logs.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sentence from a Grade 5 science log to the grammar repair it needs—or identify it as already grammatically sound.",
      pairs: [
        ["'Neither the timer or the thermometer worked.'", "Fix correlative pair (neither / nor)"],
        ["'We hiked uphill and spot a red-tailed hawk.'", "Fix unjustified shift to present tense"],
        ["'Before rain began, we had covered the trays.'", "Correct past perfect sequence"],
        ["'Both the chart and the map shows clean water.'", "Fix subject-verb agreement with both / and"],
      ],
    },
    check: {
      prompt: "Why does Sentence 1 of 'Testing Cedar Creek' use 'had packed' instead of 'packed'?",
      choices: [
        "Because 'had packed' always replaces past tense whenever a sentence starts with 'Before'",
        "Because packing the crates happened and finished earlier than the class's arrival at the creek",
        "Because the class was still packing the crates after they reached the muddy bank",
      ],
      correct: 1,
    },
    reteach:
      "When you edit a whole Grade 5 passage, run a two-lens check instead of hoping mistakes jump off the page. Through Lens 1 (Timeline), underline every verb and ask: did this happen before the main past event ('had' + past participle), during the main past event (simple past), or right up to now ('have/has' + past participle)? Through Lens 2 (Connector Pairs), circle words like 'neither', 'either', 'both', and 'not only' and check that their true partner ('nor', 'or', 'and', 'but also') stands in the right spot. Passing both lenses makes your whole paragraph read smoothly.",
    transfer: {
      setting: "School garden report",
      prompt: "A classmate drafts this update for the school newsletter: 'Before winter frost hit, volunteers had mulched the garlic beds. Either rain nor sleet keeps them indoors, and they finish every row by sunset.' Which revised second sentence fixes both grammar flaws?",
      choices: [
        "Neither rain nor sleet kept them indoors, and they had finished every row by sunset.",
        "Either rain or sleet keeps them indoors, and they will have finish every row by sunset.",
        "Neither rain or sleet kept them indoors, and they finish every row by sunset.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review this short journal entry: 'Before the concert started, the percussionists had tuned every drum. Both the conductor and the drummer checks the tempo, while neither stage lights or whispers distract the players.' Which full revision resolves every tense and connector error?",
      choices: [
        "Before the concert started, the percussionists tuned every drum. Both the conductor nor the drummer checked the tempo, while either stage lights or whispers distract the players.",
        "Before the concert starts, the percussionists had tuned every drum. Both the conductor and the drummer checking the tempo, while neither stage lights nor whispers distracted the players.",
        "Before the concert started, the percussionists had tuned every drum. Both the conductor and the drummer checked the tempo, while neither stage lights nor whispers distracted the players.",
      ],
      correct: 2,
      rubric: {
        what: "maintaining standard English tense consistency, perfect tenses, and correlative conjunctions across a whole passage",
        notYet: "Leaves unmatched conjunction pairs or unplanned shifts between past and present tense uncorrected across sentences.",
        partly: "Corrects either the verb-tense timeline or the correlative conjunctions in a passage, but overlooks one system.",
        yes: "Uses and edits perfect tenses, consistent timelines, and properly paired correlative conjunctions together across an entire multi-sentence passage.",
      },
    },
  },

  "ccss.writing.5.l.1a": {
    materials: "Three-Job Function Chart (Conjunction = Joiner, Preposition = Position/Relation, Interjection = Emotion/Reaction) and color-coded sentence strips",
    stimulus:
      "Field Journal — Observatory Night\n\"Whoa! Look at Jupiter's four bright moons lined up beside the planet,\" whispered Tariq. We leaned over the eyepiece until clouds drifted across the valley, so Ms. Alvarez aimed the second telescope toward Orion's Belt instead. \"Aha, now the nebula glows clearly behind that faint cluster!\" she cheered.",
    teach:
      "Small function words carry big structural jobs in Grade 5 sentences. Conjunctions ('and', 'but', 'so', 'until', 'because') join words, phrases, or clauses and signal their logical relationship—for instance, 'so' shows result and 'until' marks a time boundary. Prepositions ('beside', 'over', 'across', 'toward', 'behind') link a noun or pronoun to the rest of the sentence to show location, direction, or time. Interjections ('Whoa!', 'Aha,') express sudden feeling or reaction and stand grammatically apart from the main clause with an exclamation point or comma. To explain any connector well, name both its general category and the exact job it does in its sentence.",
    guided: {
      prompt: "In the Observatory Night journal, what specific job does the preposition 'beside' perform in 'Jupiter's four bright moons lined up beside the planet'?",
      choices: [
        "It expresses Tariq's sudden surprise at seeing the night sky",
        "It links 'the planet' to 'lined up' to show where the moons appear in space",
        "It joins two complete independent clauses to show cause and effect",
      ],
      correct: 1,
      hint: "Ask what question 'beside the planet' answers—does it express emotion, join two clauses, or show location?",
    },
    practice: {
      prompt: "Read this sentence from the journal: 'We leaned over the eyepiece until clouds drifted across the valley, so Ms. Alvarez aimed the second telescope toward Orion's Belt instead.' What specific job does the conjunction 'so' do here?",
      choices: [
        "It connects the cloud cover to Ms. Alvarez's decision as cause and result",
        "It tells the exact physical direction where the telescope pointed",
        "It interrupts the sentence to show Ms. Alvarez's sudden excitement",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each highlighted word from 'Observatory Night' to its part of speech and specific job in the passage.",
      pairs: [
        ["'Whoa!' (opening Tariq's sentence)", "Interjection expressing sudden awe"],
        ["'until' (in 'until clouds drifted')", "Conjunction marking when an action stopped"],
        ["'across' (in 'drifted across the valley')", "Preposition showing path of movement"],
        ["'Aha,' (in 'Aha, now the nebula glows')", "Interjection signaling a discovery"],
      ],
    },
    check: {
      prompt: "Which statement accurately explains BOTH the general role of an interjection and what 'Aha,' does in Ms. Alvarez's final line?",
      choices: [
        "Interjections always connect nouns to locations, and 'Aha,' tells where the nebula is hiding",
        "Interjections link two unequal clauses, and 'Aha,' compares Jupiter with Orion's Belt",
        "Interjections voice brief emotion or reaction outside the main clause, and 'Aha,' signals Ms. Alvarez's sudden realization that the nebula is in view",
      ],
      correct: 2,
    },
    reteach:
      "Sort the three small sentence helpers by asking one quick test question. If the word pops out with a feeling or reaction and could be lifted right off the sentence without breaking its grammar ('Whoa!', 'Oops,', 'Hooray!'), it is an interjection. If it sits right in front of a noun phrase to map space, direction, or time ('over the eyepiece', 'behind that faint cluster', 'before sunrise'), it is a preposition. If it glues two words or two whole ideas together ('until clouds drifted', 'so Ms. Alvarez aimed'), it is a conjunction. Always finish your explanation by stating what exact relation or feeling it creates in that sentence.",
    transfer: {
      setting: "Science fair presentation",
      prompt: "A student writes: 'Yikes! Our volcano foamed over the tray because we doubled the vinegar.' Which explanation correctly identifies the job of 'over' and 'because' in that specific sentence?",
      choices: [
        "'Over' is an interjection showing panic, and 'because' is a preposition showing where the foam landed",
        "'Over' is a preposition showing the path of the foam past the tray, and 'because' is a conjunction linking the foaming to its cause",
        "Both 'over' and 'because' are conjunctions joining two equal nouns together",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine this sentence: 'Phew, we reached the shelter under the pavilion before lightning flashed across the field.' Which analysis accurately explains all three italicized-type function words ('Phew', 'under', and 'before')?",
      choices: [
        "'Phew' is an interjection voicing relief, 'under' is a preposition showing the shelter's location, and 'before' is a conjunction connecting two clauses in time order",
        "'Phew' is a conjunction joining relief to action, 'under' is an interjection showing surprise, and 'before' is a preposition naming a person",
        "'Phew', 'under', and 'before' all act as prepositions telling where the hikers stood during the storm",
      ],
      correct: 0,
      rubric: {
        what: "explaining the general functions of conjunctions, prepositions, and interjections and their specific roles in sentences",
        notYet: "Confuses parts of speech or names a label without explaining what the word accomplishes in the specific sentence.",
        partly: "Correctly classifies conjunctions, prepositions, and interjections generally, but gives a vague explanation of a word's job in context.",
        yes: "Accurately identifies conjunctions, prepositions, and interjections, states each category's general role, and explains the exact meaning each word adds in context.",
      },
    },
  },

  "ccss.writing.5.l.1b": {
    materials: "Perfect-Tense Timeline Strip (had + past participle | have/has + past participle | will have + past participle) and verb cards",
    stimulus:
      "Community Garden Timeline Notes\n- 7:30 a.m.: Crew finished turning the compost before the school bus arrived at 8:00 a.m.\n- All month up to today: Volunteers planted six raised beds of snap peas and still tend them.\n- By Friday at 4:00 p.m.: The class will finish building the cedar trellis before the weekend open house.",
    teach:
      "The perfect verb tenses use a helping form of 'have' plus a past participle to show an action completed relative to a specific point in time. Past perfect ('had' + past participle) shows an action that finished BEFORE another past moment: 'The crew had turned the compost before the bus arrived.' Present perfect ('have' or 'has' + past participle) links a completed or ongoing past action to the present: 'Volunteers have planted six raised beds this month.' Future perfect ('will have' + past participle) projects an action that will already be finished BEFORE a future deadline: 'By Friday at 4:00 p.m., the class will have built the cedar trellis.'",
    guided: {
      prompt: "Using the 7:30 a.m. garden note, which sentence forms and uses the past perfect tense to show which event finished first?",
      choices: [
        "The crew has turned the compost before the school bus arrived at 8:00 a.m.",
        "The crew will have turned the compost before the school bus arrived at 8:00 a.m.",
        "The crew had turned the compost before the school bus arrived at 8:00 a.m.",
      ],
      correct: 2,
      hint: "Look for 'had' paired with the past participle to show an action already finished before a past arrival.",
    },
    practice: {
      prompt: "Using the Friday 4:00 p.m. garden note, which sentence accurately uses the future perfect tense to show completion before the weekend open house?",
      choices: [
        "By Friday afternoon, the class will have built the cedar trellis.",
        "By Friday afternoon, the class had built the cedar trellis.",
        "By Friday afternoon, the class will have building the cedar trellis.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence about the school garden to the exact perfect tense it uses.",
      pairs: [
        ["'Elena had watered the seedlings before noon.'", "Past perfect (finished before a past time)"],
        ["'Our fifth graders have harvested two baskets so far.'", "Present perfect (connected to the present)"],
        ["'By June, the vines will have climbed the entire fence.'", "Future perfect (finished before a future time)"],
        ["'Mr. Okafor has repaired the broken gate latch.'", "Present perfect (connected to the present)"],
      ],
    },
    check: {
      prompt: "Which sentence correctly uses an irregular past participle in the present perfect tense?",
      choices: [
        "The class has wrote three thank-you letters to the nursery.",
        "The class has written three thank-you letters to the nursery.",
        "The class had wrote three thank-you letters right now.",
      ],
      correct: 1,
    },
    reteach:
      "Every perfect tense follows one reliable formula: helper ('had', 'have/has', or 'will have') + past participle ('walked', 'grown', 'written', 'built'). Match the helper to your anchor point on the clock. Anchor in the past ('before the bell rang')? Use 'had'. Anchor in right now ('so far this week')? Use 'have' or 'has'. Anchor in the future ('by next Tuesday')? Use 'will have'. Always double-check irregular past participles—we write 'had grown', 'have driven', and 'will have taken', never 'had grew' or 'have drove'.",
    transfer: {
      setting: "School swimming meet",
      prompt: "You are writing a recap for the school paper: 'Before the relay race began, Coach Lin ___ the lane assignments, and by the end of the season our team ___ twenty miles in practice.' Which pair of perfect tenses completes both blanks accurately?",
      choices: [
        "has posted / had swum",
        "will have posted / has swam",
        "had posted / will have swum",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer wants to show that Maria finished sketching the mural BEFORE rain forced everyone indoors, and that the art club still feels proud of the mural work accomplished up to today. Which pair of sentences uses the exact perfect tenses required?",
      choices: [
        "Maria has sketched the mural before rain began. So far this spring, the art club had painted three walls.",
        "Maria had sketched the mural before rain began. So far this spring, the art club has painted three walls.",
        "Maria will have sketched the mural before rain began. So far this spring, the art club will paint three walls.",
      ],
      correct: 1,
      rubric: {
        what: "forming and using past, present, and future perfect verb tenses to show completed actions in time",
        notYet: "Uses simple tense or incorrect verb forms ('had went', 'has wrote') instead of the helper plus past participle needed.",
        partly: "Forms one or two perfect tenses accurately but mixes up the helper for past, present, or future anchor times.",
        yes: "Accurately forms past, present, and future perfect tenses—including irregular participles—to express when one action finishes relative to another.",
      },
    },
  },

  "ccss.writing.5.l.1c": {
    materials: "Verb-Tense Selector Wheel (Time, Sequence, State, Condition) and a sample robotics project log",
    stimulus:
      "Robotics Showcase Log — Draft Notes\n1. State (ongoing truth): Our rover weighs 4.2 kilograms and runs on rechargeable batteries.\n2. Sequence (earlier past -> later past): First, we recalibrated the wheel sensor; then the rover crossed the ramp smoothly.\n3. Condition (if-then outcome): If the light sensor detects black tape, the motor slows down immediately.\n4. Planned future completion: By Saturday morning, our team will have tested every backup wire.",
    teach:
      "Fifth-grade writers do not lock an entire draft into just one tense when the ideas genuinely span different times, sequences, states, and conditions. Simple present states general facts or ongoing conditions ('Our rover weighs 4.2 kilograms'). Pairing past perfect with simple past clarifies sequence ('After we had recalibrated the sensor, the rover crossed the ramp'). Conditional sentences pair present or past/modal verbs to show what happens under a given rule ('If the sensor detects tape, the motor slows down' or 'If the battery ran low, the LED would blink'). Choosing each tense deliberately lets your reader see the exact timeline without confusion.",
    guided: {
      prompt: "Look at Draft Note 2 in the Robotics Showcase Log. Which sentence mixes two tenses accurately to make the sequence unmistakable?",
      choices: [
        "After we had recalibrated the wheel sensor, the rover crossed the ramp smoothly.",
        "After we will recalibrate the wheel sensor, the rover crossed the ramp smoothly.",
        "After we recalibrate the wheel sensor, the rover had crossed the ramp smoothly.",
      ],
      correct: 0,
      hint: "Use past perfect for the earlier step and simple past for the event that followed.",
    },
    practice: {
      prompt: "Which sentence selects verb tenses accurately to show BOTH a present ongoing state and a past milestone in the same passage?",
      choices: [
        "Our aluminum frame stayed lightweight today because we will drill holes in it last Monday.",
        "Our aluminum frame will stay lightweight right now after we drill holes in it last Monday.",
        "Our aluminum frame remains lightweight today because we drilled weight-saving holes last Monday.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each robotics sentence to the exact meaning its verb tense conveys.",
      pairs: [
        ["'Lithium batteries hold charge longer than alkaline cells.'", "General state or scientific fact"],
        ["'Had we tightened the axle earlier, the gear would not have slipped.'", "Past condition and hypothetical result"],
        ["'By judging time, our rover will have completed three trial runs.'", "Future action finished before a deadline"],
        ["'While Sam was coding the loop, Priya wired the bumper switch.'", "Two simultaneous past actions"],
      ],
    },
    check: {
      prompt: "A student wants to describe a reliable engineering condition: whenever the temperature rises above 35 degrees Celsius, a cooling fan turns on. Which verb choice conveys that condition accurately?",
      choices: [
        "Whenever the temperature rose above 35 degrees, the cooling fan will turn on.",
        "Whenever the temperature rises above 35 degrees, the cooling fan turns on automatically.",
        "Whenever the temperature had risen above 35 degrees, the cooling fan is turning on.",
      ],
      correct: 1,
    },
    reteach:
      "Before choosing a verb tense, ask what job that clause is doing on the timeline. Is it stating an always-true fact or rule? Simple present fits best ('Copper conducts electricity'). Is it setting up an 'if' condition that always happens? Present + present ('If the switch closes, the bell rings'). Is it showing an imagined condition? Past + 'would' ('If the axle bent, the wheel would wobble'). Is it ordering two past events? Past perfect + simple past ('Because we had tested the grip, the rover climbed'). Let the meaning pick the tense, not habit.",
    transfer: {
      setting: "Cooking class recipe note",
      prompt: "You are writing a baking tip for classmates: 'Last week our muffins sank because we ___ the oven door too early; remember that yeast dough ___ best when the kitchen stays warm.' Which verb pair fits both the past sequence and the general baking fact?",
      choices: [
        "had opened / rises",
        "will open / rose",
        "have opened / had risen",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this short update about a school weather balloon: 'Yesterday morning we launched the sensor pod after we had sealed the foam box. Today the tracker still sends live altitude data, and if the wind shifts eastward, the parachute will land near Pine Valley.' Why are the mixed verb tenses effective here?",
      choices: [
        "Because good Grade 5 paragraphs should always switch to a random new tense in every clause",
        "Because every verb in a science report is required to be in the future tense",
        "Because each tense matches a real shift in time, sequence, ongoing state, or future condition",
      ],
      correct: 2,
      rubric: {
        what: "selecting verb tenses intentionally to express different times, sequences, states, and conditions",
        notYet: "Uses a single tense mechanically even when events clearly belong to different times or conditions, distorting meaning.",
        partly: "Chooses accurate tenses for straightforward past and future events, but hesitates on conditionals or multi-step sequences.",
        yes: "Selects and combines verb tenses accurately to convey time relationships, sequences, ongoing states, and conditions clearly.",
      },
    },
  },

  "ccss.writing.5.l.1d": {
    materials: "Tense-Shift Highlighter Guide (Yellow = Past Anchor, Blue = Intentional Flashback/Now) and a printed kayak narrative draft",
    stimulus:
      "Student Draft — Morning on Heron Bay\n(1) At sunrise, we slid our tandem kayaks off the gravel beach and paddled into the fog. (2) Suddenly, a harbor seal pops its glossy head above the ripples and stares straight at my bow. (3) I remember how last summer our guide had warned us never to chase marine wildlife, so I held my paddle still. (4) Today, that quiet five-second meeting still reminds me why patience matters on the water.",
    teach:
      "An accidental tense shift jars readers because the story hops across time without any real reason. Look at Sentence 2 of 'Morning on Heron Bay': Sentence 1 anchors the trip in the past ('slid', 'paddled'), yet Sentence 2 abruptly jumps to present tense ('pops', 'stares') during the exact same morning event—those verbs belong in past tense ('popped', 'stared'). By contrast, NOT every tense shift is an error! In Sentence 3, 'had warned' legitimately steps further back into an earlier summer flashback, and in Sentence 4, 'Today... still reminds' intentionally returns to the narrator's present reflection.",
    guided: {
      prompt: "In 'Morning on Heron Bay', Sentence 2 jumps out of the morning's past-tense timeline. Which edit fixes the accidental tense shift cleanly?",
      choices: [
        "Suddenly, a harbor seal will pop its glossy head above the ripples and stare straight at my bow.",
        "Suddenly, a harbor seal popped its glossy head above the ripples and stared straight at my bow.",
        "Suddenly, a harbor seal has popped its glossy head above the ripples and is staring straight at my bow.",
      ],
      correct: 1,
      hint: "Match the two verbs in Sentence 2 to the simple past verbs 'slid' and 'paddled' in Sentence 1.",
    },
    practice: {
      prompt: "Why should a careful Grade 5 editor KEEP the present-tense verb 'reminds' in Sentence 4 of 'Morning on Heron Bay' instead of changing it to past tense?",
      choices: [
        "Because the time cue 'Today' signals an intentional shift from the past kayak trip to the narrator's present-day reflection",
        "Because the final sentence of every personal narrative must switch to present tense automatically",
        "Because the verb 'remind' has no regular past-tense form in standard English",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each sentence pair from student drafts as either an accidental tense shift to fix or an intentional, justified shift.",
      pairs: [
        ["'We unpacked our lunch and notice ants on the table.'", "Accidental tense shift to fix"],
        ["'Last June we built the shed; today it still holds our bikes.'", "Justified shift marked by time change"],
        ["'Elena kicked the soccer ball, and the goalie dives left.'", "Accidental tense shift to fix"],
        ["'She opened the old chest her grandfather had carved in 1962.'", "Justified flashback to an earlier past"],
      ],
    },
    check: {
      prompt: "Read this draft excerpt: 'Last Friday our choir stepped onto the risers, waited for the piano cue, and sings the opening verse.' Which revision corrects the tense shift without introducing a new error?",
      choices: [
        "Change 'stepped' and 'waited' to 'steps' and 'waits' while leaving the past time clue 'Last Friday' untouched",
        "Change 'waited' to 'had been waiting' while keeping 'sings' in present tense to create sudden dramatic energy",
        "Change 'sings' to 'sang' so all three completed actions from last Friday stay consistently in simple past tense",
      ],
      correct: 2,
    },
    reteach:
      "When you read your draft aloud to catch jarring tense shifts, circle every time word first ('at sunrise', 'last summer', 'today', 'yesterday'). Whenever two actions happen inside the SAME time block, their verbs belong in the same tense—do not let 'slid' suddenly turn into 'pops'. Only allow the tense to change when the calendar or clock genuinely moves—such as stepping backward into a flashback ('had warned') or stepping forward to how you feel right now ('Today, I still remember').",
    transfer: {
      setting: "Historical biography paragraph",
      prompt: "A classmate writes about inventor Garrett Morgan: 'In 1923, Garrett Morgan designed a three-position traffic signal. Drivers see the warning light before cross traffic enters the intersection, which prevented many collisions.' Which edit fixes the unjustified shift?",
      choices: [
        "Replace 'designed' with 'designs' and 'prevented' with 'prevents' throughout 1923",
        "Replace 'see' and 'enters' with 'saw' and 'entered' so the 1923 explanation stays consistently in past tense",
        "Delete the year 1923 so the reader cannot tell when the invention happened",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at this three-sentence draft: 'Yesterday our kite snagged on an oak branch while the wind gusted across the park. Dad grabs a long bamboo pole and gently frees the string. Now the kite hangs safely on my bedroom wall.' Which editing plan repairs only the inappropriate tense shift?",
      choices: [
        "Change 'grabs' and 'frees' to 'grabbed' and 'freed', and leave 'hangs' in present tense because 'Now' signals today",
        "Change 'snagged', 'gusted', and 'hangs' all to present tense so every verb matches 'grabs'",
        "Change 'hangs' to 'hung' and keep 'grabs' and 'frees' in present tense for excitement",
      ],
      correct: 0,
      rubric: {
        what: "recognizing and correcting inappropriate verb-tense shifts while preserving justified time changes",
        notYet: "Overlooks accidental shifts between past and present tense or mechanically alters justified flashbacks and present reflections.",
        partly: "Repairs obvious tense shifts within a single sentence, but needs guidance distinguishing an intentional flashback or present reflection.",
        yes: "Locates and repairs every accidental verb-tense shift in a passage while intentionally keeping justified shifts signaled by real time changes.",
      },
    },
  },

  "ccss.writing.5.l.1e": {
    materials: "Correlative Pair Domino Cards (either/or, neither/nor, both/and, not only/but also) and parallel-structure sentence frames",
    stimulus:
      "Makerspace Newsletter Draft\n(1) This Friday, fifth graders may design either a cardboard marble run or a wind-powered paper pinwheel. (2) Neither loose glitter or wet paint belongs near the coding tablets. (3) Our new workbench holds both sturdy clamps and extra safety goggles. (4) Volunteers will not only organize the wood scraps but also they are testing the glue guns.",
    teach:
      "Correlative conjunctions work in matched pairs to join two balanced parts of a sentence: 'either / or' offers a choice, 'neither / nor' rules out both options, 'both / and' includes two items together, and 'not only / but also' highlights a second surprising or added detail. Two rules govern every pair in Grade 5 writing. First, keep the exact partners matched—pair 'neither' with 'nor' (never 'or'), and 'either' with 'or' (never 'nor'). Second, make the two joined halves grammatically parallel: if a verb follows 'not only' ('organize the wood scraps'), place a matching verb right after 'but also' ('test the glue guns').",
    guided: {
      prompt: "Look at Sentence 2 of the Makerspace Newsletter Draft: 'Neither loose glitter or wet paint belongs near the coding tablets.' Which edit fixes the correlative conjunction pair?",
      choices: [
        "Change 'Neither' to 'Both' and keep 'or' in the middle",
        "Keep 'Neither' and replace 'or' with 'and'",
        "Keep 'Neither' and replace 'or' with 'nor'",
      ],
      correct: 2,
      hint: "Remember the matched negative twin that always partners with 'neither'.",
    },
    practice: {
      prompt: "In Sentence 4 of the draft ('Volunteers will not only organize the wood scraps but also they are testing the glue guns'), which revision makes both halves cleanly parallel?",
      choices: [
        "Volunteers will not only organize the wood scraps but also test the glue guns.",
        "Volunteers will not only organize the wood scraps or test the glue guns.",
        "Volunteers will neither organize the wood scraps but also test the glue guns.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each correlative conjunction pair to the exact relationship it communicates in a sentence.",
      pairs: [
        ["either / or", "Presents a choice between two possibilities"],
        ["neither / nor", "Excludes both possibilities at once"],
        ["both / and", "Combines two included items equally"],
        ["not only / but also", "Adds an extra detail for emphasis"],
      ],
    },
    check: {
      prompt: "Which sentence uses a correlative conjunction pair accurately AND keeps the two joined parts grammatically parallel?",
      choices: [
        "Either we can sketch the bridge blueprints or building a small clay model.",
        "Neither the brass compass nor the wooden ruler was missing from the supply bin.",
        "Both the clay tiles or the mosaic beads dried overnight on the rack.",
      ],
      correct: 1,
    },
    reteach:
      "Picture correlative conjunctions as matching handles on a heavy two-person crate: both handles must belong to the same set, and both lifters must hold at the same height. Check the set first: 'either' goes ONLY with 'or', 'neither' goes ONLY with 'nor', 'both' goes ONLY with 'and', and 'not only' goes ONLY with 'but also'. Then check the balance: noun paired with noun ('both clamps and goggles'), verb paired with verb ('either sketch or measure'), or phrase paired with phrase ('neither in the sink nor on the table').",
    transfer: {
      setting: "Field trip permission note",
      prompt: "You are revising a permission slip sentence: 'Students must bring neither glass bottles or sugary sodas, and families may submit forms either on paper nor through the school portal.' Which revision repairs both correlative pairs?",
      choices: [
        "Students must bring either glass bottles or sugary sodas, and families may submit forms neither on paper nor through the school portal.",
        "Students must bring both glass bottles and sugary sodas, and families may submit forms either on paper and through the school portal.",
        "Students must bring neither glass bottles nor sugary sodas, and families may submit forms either on paper or through the school portal.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer wants to revise this clunky sentence using a correlative pair with parallel structure: 'The science exhibit teaches visitors about desert owls, and it is also showing them how cactus roots collect dew.' Which polished sentence accomplishes that best?",
      choices: [
        "The science exhibit teaches visitors neither about desert owls nor how cactus roots collect dew.",
        "The science exhibit not only teaches visitors about desert owls but also shows them how cactus roots collect dew.",
        "The science exhibit both teaches visitors about desert owls or showing them how cactus roots collect dew.",
      ],
      correct: 1,
      rubric: {
        what: "using correlative conjunction pairs (either/or, neither/nor, both/and, not only/but also) accurately with parallel parts",
        notYet: "Mixes unmatched halves such as 'neither/or' or joins unbalanced grammatical structures around the pair.",
        partly: "Selects the correct correlative pair for the meaning, with one slight imbalance in parallel wording.",
        yes: "Pairs correlative conjunctions accurately and joins parallel words, phrases, or clauses smoothly in original and edited sentences.",
      },
    },
  },

  "ccss.writing.5.l.2": {
    materials: "Grade 5 Copy-Editor Checklist (Series Commas, Opener Commas, Aside/Address Commas, Title Marks, Spelling) and a proofreader's guide",
    stimulus:
      "School Paper Draft — The Rolling Bookmobile\n(1) Every Thursday afternoon the county bookmobile parks beside Oakridge Elementary. (2) Inside its bright aisles, students discover graphic novels mystery series science encyclopedias and audiobooks. (3) \"Yes Ms. Patel we already returned the atlas,\" called Jordan from the checkout counter. (4) Next week, the librarian will spotlight the novel Bridge to Terabithia and the short poem Stopping by Woods on a Snowy Evening in our reading corner, so bring your library card to the neighborhood celebration.",
    teach:
      "A Grade 5 copy-editor carries five conventions through an entire multi-paragraph piece in one coordinated pass: set off introductory elements with a comma ('Every Thursday afternoon,'), separate every item in a series ('graphic novels, mystery series, science encyclopedias, and audiobooks'), comma off 'yes/no', tag questions, and direct address ('Yes, Ms. Patel,'), format whole-work titles with italics/underlining and short-work titles with quotation marks (*Bridge to Terabithia*; \"Stopping by Woods on a Snowy Evening\"), and verify Grade 5 spelling words with a reference whenever unsure. Checking all five systems together turns a rough draft into publishable writing.",
    guided: {
      prompt: "Look at Sentence 3 of 'The Rolling Bookmobile': '\"Yes Ms. Patel we already returned the atlas,\" called Jordan from the checkout counter.' Which edited version places every required comma correctly?",
      choices: [
        "\"Yes, Ms. Patel, we already returned the atlas,\" called Jordan from the checkout counter.",
        "\"Yes Ms. Patel, we already returned, the atlas,\" called Jordan from the checkout counter.",
        "\"Yes, Ms. Patel we already returned the atlas,\" called Jordan, from the checkout counter.",
      ],
      correct: 0,
      hint: "You need commas to set off BOTH the introductory 'Yes' and the person spoken to directly ('Ms. Patel').",
    },
    practice: {
      prompt: "Look at Sentences 1 and 2 of 'The Rolling Bookmobile'. Which combined revision repairs the introductory-element comma and the series punctuation without altering the facts?",
      choices: [
        "Every Thursday, afternoon the county bookmobile parks beside Oakridge Elementary. Inside its bright aisles students discover graphic novels mystery series, science encyclopedias, and audiobooks.",
        "Every Thursday afternoon the county bookmobile parks, beside Oakridge Elementary. Inside its bright aisles, students discover graphic novels, mystery series science encyclopedias and audiobooks.",
        "Every Thursday afternoon, the county bookmobile parks beside Oakridge Elementary. Inside its bright aisles, students discover graphic novels, mystery series, science encyclopedias, and audiobooks.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each editing fix from 'The Rolling Bookmobile' to the Grade 5 convention it applies.",
      pairs: [
        ["Adding a comma after 'Every Thursday afternoon'", "Comma after an introductory element"],
        ["Placing commas between four library genres", "Commas separating items in a series"],
        ["Putting quotation marks around the poem title", "Formatting a short work's title"],
        ["Adding commas around 'Ms. Patel' in dialogue", "Commas setting off direct address"],
      ],
    },
    check: {
      prompt: "How should Sentence 4 of 'The Rolling Bookmobile' format the two titles so both follow Grade 5 print conventions?",
      choices: [
        "Put quotation marks around both titles because both are printed on paper",
        "Italicize (or underline by hand) the novel Bridge to Terabithia and place quotation marks around the poem \"Stopping by Woods on a Snowy Evening\"",
        "Underline the poem title and leave the novel title unmarked in plain letters",
      ],
      correct: 1,
    },
    reteach:
      "Editing a whole piece works best when you run a quick, repeatable five-stop tour instead of skimming once. Stop 1: check sentence openers for a comma after the warm-up phrase. Stop 2: scan for lists of three or more items and separate each cleanly. Stop 3: circle 'yes', 'no', tag questions, and spoken names so commas hug them cleanly. Stop 4: inspect every title—long standalone works get italics or underlining, short works get quotation marks. Stop 5: verify capitalization of proper nouns and double-check any uncertain spelling in a dictionary.",
    transfer: {
      setting: "Class book-club flyer",
      prompt: "A classmate drafts this flyer announcement: 'After lunch on Monday our club will discuss the book Tuck Everlasting the poem Dreams and the essay Wild Rivers. No Sam you do not need to finish chapter twelve yet.' Which fully edited version fixes every punctuation and title convention?",
      choices: [
        "After lunch on Monday, our club will discuss the book *Tuck Everlasting*, the poem \"Dreams,\" and the essay \"Wild Rivers.\" No, Sam, you do not need to finish chapter twelve yet.",
        "After lunch, on Monday our club will discuss the book \"Tuck Everlasting\", the poem *Dreams*, and the essay *Wild Rivers*. No Sam, you do not need to finish chapter twelve yet.",
        "After lunch on Monday our club will discuss the book *Tuck Everlasting*, the poem Dreams and the essay Wild Rivers. No, Sam you do not need to finish chapter twelve yet.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect this final proof of a student article: 'Before the parade began the marching band checked trumpets drums cymbals and flutes. \"You brought the sheet music didn't you Leo?\" asked our director while holding the song Stars and Stripes Forever.' Which edited version corrects all four convention errors accurately?",
      choices: [
        "Before the parade began the marching band checked trumpets, drums, cymbals, and flutes. \"You brought the sheet music, didn't you Leo?\" asked our director while holding the song *Stars and Stripes Forever*.",
        "Before the parade, began the marching band checked trumpets, drums cymbals, and flutes. \"You brought the sheet music didn't you, Leo?\" asked our director while holding the song \"Stars and Stripes Forever.\"",
        "Before the parade began, the marching band checked trumpets, drums, cymbals, and flutes. \"You brought the sheet music, didn't you, Leo?\" asked our director while holding the song \"Stars and Stripes Forever.\"",
      ],
      correct: 2,
      rubric: {
        what: "applying Grade 5 capitalization, comma, title-formatting, and spelling conventions together across a full piece",
        notYet: "Fixes one isolated error while leaving series commas, opener commas, direct address, or title formatting uncorrected.",
        partly: "Corrects most planted punctuation and spelling errors in an editing pass, missing one convention category.",
        yes: "Applies series commas, introductory commas, aside/address commas, title formatting, capitalization, and accurate spelling consistently across a multi-paragraph piece.",
      },
    },
  },

  "ccss.writing.5.l.2a": {
    materials: "Series Punctuation Strip (Words, Phrases, and Semicolon-Separated Complex Items) and trail-club sample cards",
    stimulus:
      "Trail Club Flyer Draft\n(1) Every hiker should pack a refillable canteen warm fleece gloves a trail map and a small whistle. (2) On Saturday morning, volunteers will clear fallen branches repaint faded trail blazes and inspect the wooden footbridge. (3) Our club has visited rocky canyons in Moab, Utah pine-shaded ridges in Bend, Oregon and misty bluffs in Camden, Maine.",
    teach:
      "Items in a series—whether single words, multi-word phrases, or clauses—need punctuation between every item so readers never blur two separate things into one. In simple word or phrase lists like Sentences 1 and 2 of the Trail Club Flyer, commas separate every item cleanly: 'a refillable canteen, warm fleece gloves, a trail map, and a small whistle.' When individual list items ALREADY contain internal commas—such as city-and-state pairs in Sentence 3—writers upgrade the dividers between list items to semicolons ('Moab, Utah; Bend, Oregon; and Camden, Maine') so the reader instantly sees where one place ends and the next begins.",
    guided: {
      prompt: "Read Sentence 1 of the Trail Club Flyer Draft: 'Every hiker should pack a refillable canteen warm fleece gloves a trail map and a small whistle.' Which punctuated version separates all four items cleanly?",
      choices: [
        "Every hiker should pack a refillable canteen, warm fleece gloves a trail map, and a small whistle.",
        "Every hiker should pack a refillable canteen, warm fleece gloves, a trail map, and a small whistle.",
        "Every hiker should pack, a refillable canteen, warm fleece gloves, a trail map and a small whistle.",
      ],
      correct: 1,
      hint: "Count the four items in the pack and place a comma after each of the first three—without putting a comma right after 'pack'.",
    },
    practice: {
      prompt: "Look at Sentence 3 of the Trail Club Flyer Draft, where each destination already contains a comma between city and state. Which punctuation prevents the cities and states from blurring together?",
      choices: [
        "Our club has visited rocky canyons in Moab, Utah; pine-shaded ridges in Bend, Oregon; and misty bluffs in Camden, Maine.",
        "Our club has visited rocky canyons in Moab, Utah, pine-shaded ridges in Bend, Oregon, and misty bluffs in Camden, Maine.",
        "Our club has visited rocky canyons in Moab Utah, pine-shaded ridges in Bend Oregon, and misty bluffs in Camden Maine.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each series sentence to the punctuation decision that makes its list clear and readable.",
      pairs: [
        ["'We packed apples, granola, cheese, and pretzels.'", "Commas separating single-word items"],
        ["'Hikers climbed the ledge, crossed the creek, and reached the overlook.'", "Commas separating verb-phrase items"],
        ["'Guests arrived from Austin, Texas; Boise, Idaho; and Fargo, North Dakota.'", "Semicolons separating items with internal commas"],
        ["'Please bring dry socks and sturdy boots.'", "No comma needed for a two-item pair"],
      ],
    },
    check: {
      prompt: "Why is the comma before 'and' especially helpful in this sentence: 'For lunch we served tomato soup, grilled cheese, and peanut butter and jelly'?",
      choices: [
        "Because every sentence with more than ten words must contain at least four commas",
        "Because 'grilled cheese' is always considered an introductory phrase",
        "Because it separates 'grilled cheese' from 'peanut butter and jelly' so those two sandwiches do not run into one confusing item",
      ],
      correct: 2,
    },
    reteach:
      "When you read a list aloud, tap one finger for each distinct item in the series. If there are only two items ('dry socks and sturdy boots'), you do not put a comma between them. If there are three or more items, drop a comma after every item before the last—and never trap a lonely comma between the verb and the very first item ('pack, a canteen' is a slip!). Finally, if the items themselves already hold commas (like 'Maya, the team captain' or 'Bend, Oregon'), switch the list dividers to semicolons so the big breaks stand out clearly.",
    transfer: {
      setting: "Science lab supply list",
      prompt: "A lab sheet reads: 'Station 2 requires baking soda red cabbage juice plastic droppers and three glass beakers.' Which edit separates the four supplies accurately?",
      choices: [
        "Station 2 requires, baking soda, red cabbage juice, plastic droppers, and three glass beakers.",
        "Station 2 requires baking soda, red cabbage juice, plastic droppers, and three glass beakers.",
        "Station 2 requires baking soda; red cabbage juice; plastic droppers and three glass beakers.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this draft announcement for a school cultural fair: 'Our fifth-grade booths feature origami folding from Kyoto, Japan weaving demonstrations from Oaxaca, Mexico and folk-drum lessons from Accra, Ghana.' Which punctuated revision separates this complex series clearly?",
      choices: [
        "Our fifth-grade booths feature origami folding from Kyoto, Japan; weaving demonstrations from Oaxaca, Mexico; and folk-drum lessons from Accra, Ghana.",
        "Our fifth-grade booths feature, origami folding from Kyoto, Japan, weaving demonstrations from Oaxaca, Mexico, and folk-drum lessons from Accra, Ghana.",
        "Our fifth-grade booths feature origami folding from Kyoto Japan; weaving demonstrations from Oaxaca Mexico; and folk-drum lessons from Accra Ghana.",
      ],
      correct: 0,
      rubric: {
        what: "punctuating series of words, phrases, and complex items cleanly with commas or semicolons",
        notYet: "Omits commas between list items, inserts a comma before the first item, or leaves complex internal-comma lists tangled.",
        partly: "Punctuates simple three-word lists accurately, but misses a phrase divider or semicolon in a complex series.",
        yes: "Separates series of words, phrases, and internal-comma items accurately so every list item reads cleanly without confusion.",
      },
    },
  },

  "ccss.writing.5.l.2b": {
    materials: "Opener-Boundary Sentence Strips (Warm-Up Zone | Comma | Main Clause) and a student weather-station report",
    stimulus:
      "Weather-Station Report Draft\n(1) Fortunately our rooftop wind vane survived Tuesday's gusty squall. (2) Before the rain clouds rolled across the valley fifth graders logged the barometric pressure. (3) Standing near the south fence Ms. Brooks pointed out a crisp rainbow arching above the bleachers. (4) By late afternoon the barometer climbed steadily again.",
    teach:
      "Many Grade 5 sentences start with a warm-up—an introductory word ('Fortunately', 'Meanwhile'), an introductory prepositional or participial phrase ('By late afternoon', 'Standing near the south fence'), or a dependent clause ('Before the rain clouds rolled across the valley'). Placing a comma right where that introductory element ends signals to the reader: 'Warm-up over—here comes the main subject and action!' Without that comma, sentences can briefly misread ('Before the rain clouds rolled across the valley fifth graders...' blurs 'valley' and 'fifth graders'). Always locate the subject of the main clause first, then set the comma immediately before it.",
    guided: {
      prompt: "Look at Sentence 2 of the Weather-Station Report Draft: 'Before the rain clouds rolled across the valley fifth graders logged the barometric pressure.' Where does the comma belong to separate the introductory clause from the main clause?",
      choices: [
        "Right after 'Before'",
        "Right after 'rolled'",
        "Right after 'valley'",
      ],
      correct: 2,
      hint: "Find who performed the main action ('fifth graders logged...') and place the comma immediately before that subject.",
    },
    practice: {
      prompt: "Which version of Sentence 3 from the Weather-Station Report Draft places the introductory comma in the exact right boundary?",
      choices: [
        "Standing near the south fence, Ms. Brooks pointed out a crisp rainbow arching above the bleachers.",
        "Standing near, the south fence Ms. Brooks pointed out a crisp rainbow arching above the bleachers.",
        "Standing near the south fence Ms. Brooks, pointed out a crisp rainbow arching above the bleachers.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence opening to the exact kind of introductory element being set off by its comma.",
      pairs: [
        ["'Fortunately, the anemometer stayed intact.'", "Introductory transition or single word"],
        ["'Under the covered porch, we checked the rain gauge.'", "Introductory prepositional phrase"],
        ["'Although the thermometer dipped to 40 degrees, the pond did not freeze.'", "Introductory dependent clause"],
        ["'Holding our clipboards tightly, we walked back inside.'", "Introductory participial phrase"],
      ],
    },
    check: {
      prompt: "Notice this tricky pair: (A) 'When the wind shifted north, the temperature dropped six degrees.' vs. (B) 'The temperature dropped six degrees when the wind shifted north.' Why does Sentence A take a comma while Sentence B does not?",
      choices: [
        "Because 'temperature' is a science term that cannot sit next to a comma",
        "Because the dependent clause opens Sentence A as an introductory element, whereas in Sentence B it follows the main clause",
        "Because Sentence B contains fewer words than Sentence A",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Cover the Warm-Up' test on any sentence opener. Place your thumb over the words at the beginning until what remains on the right is a complete standalone sentence with its own subject and verb ('fifth graders logged the barometric pressure'). The exact edge of your thumb is where the comma belongs! That single test prevents two common slips: cutting an introductory phrase in half ('Before the rain, clouds rolled...') or dropping the comma between the main subject and verb ('fifth graders, logged...').",
    transfer: {
      setting: "Social studies map caption",
      prompt: "You are editing a caption for a colonial-trade map: 'Because winter storms iced over the northern harbor merchants shipped grain through southern ports instead.' Where should the comma go?",
      choices: [
        "Right after 'Because'",
        "Right after 'merchants'",
        "Right after 'harbor'",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this two-sentence weather summary: 'Surprisingly the hailstorm lasted only four minutes. Once the gray clouds cleared over the ballfield students spotted steam rising off the warm asphalt.' Which revision sets off both introductory elements accurately?",
      choices: [
        "Surprisingly the hailstorm, lasted only four minutes. Once the gray clouds cleared, over the ballfield students spotted steam rising off the warm asphalt.",
        "Surprisingly, the hailstorm lasted only four minutes. Once the gray clouds cleared over the ballfield, students spotted steam rising off the warm asphalt.",
        "Surprisingly, the hailstorm lasted only four minutes. Once, the gray clouds cleared over the ballfield students spotted steam rising off the warm asphalt.",
      ],
      correct: 1,
      rubric: {
        what: "setting off introductory words, phrases, and clauses cleanly from the main clause with a comma",
        notYet: "Omits commas after sentence openers or places the comma inside the opener or between the main subject and verb.",
        partly: "Places commas accurately after single-word openers, with occasional hesitation on longer introductory phrases or clauses.",
        yes: "Consistently identifies where introductory words, phrases, and dependent clauses end and sets each off cleanly before the main clause.",
      },
    },
  },

  "ccss.writing.5.l.2c": {
    materials: "Dialogue Comma Cards (Yes/No, Tag Questions, Direct Address) and a rehearsal script excerpt",
    stimulus:
      "Play-Rehearsal Script Draft\n(1) \"Yes I painted the cardboard lighthouse stripes this morning,\" said Nisha.\n(2) \"You double-checked the spotlight cord didn't you?\" asked Mr. Reyes.\n(3) \"Wait up Marco before you carry that backdrop!\" called Elena.\n(4) \"No Mr. Reyes we haven't tested the foghorn cue yet, have we?\" replied Marco.",
    teach:
      "Commas keep dialogue clear by setting off three conversational features from the main clause: opening responses ('Yes,' / 'No,'), tag questions tacked onto the end ('..., didn't you?' / '..., isn't it?'), and direct address—naming the exact person you are speaking to ('Marco,' / ', Marco,' / ', Marco'). Notice how leaving out a direct-address comma can even twist meaning: 'Let's practice Marco' sounds like you are practicing ON Marco, whereas 'Let's practice, Marco' calls Marco by name! Whenever a name sits in the middle of a sentence, wrap BOTH sides in commas ('Wait up, Marco, before you carry that backdrop!').",
    guided: {
      prompt: "Look at Line 3 of the Play-Rehearsal Script Draft: '\"Wait up Marco before you carry that backdrop!\" called Elena.' Which edit punctuates the direct address correctly?",
      choices: [
        "\"Wait up, Marco, before you carry that backdrop!\" called Elena.",
        "\"Wait up, Marco before you carry that backdrop!\" called Elena.",
        "\"Wait up Marco, before you carry that backdrop!\" called Elena.",
      ],
      correct: 0,
      hint: "Because Marco's name appears in the middle of the sentence, it needs a pair of commas—one before and one after.",
    },
    practice: {
      prompt: "Look at Line 2 of the script: '\"You double-checked the spotlight cord didn't you?\" asked Mr. Reyes.' Which revision sets off the tag question properly?",
      choices: [
        "\"You double-checked, the spotlight cord didn't you?\" asked Mr. Reyes.",
        "\"You double-checked the spotlight cord didn't, you?\" asked Mr. Reyes.",
        "\"You double-checked the spotlight cord, didn't you?\" asked Mr. Reyes.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dialogue line to the specific comma rule it demonstrates.",
      pairs: [
        ["'No, the curtain pulley is not jammed anymore.'", "Setting off an opening 'yes' or 'no'"],
        ["'That lantern looks realistic from the back row, doesn't it?'", "Setting off a tag question"],
        ["'Could you cue the thunder sheet now, Devon?'", "Setting off direct address at the end"],
        ["'Nisha, please check the backstage prop list.'", "Setting off direct address at the start"],
      ],
    },
    check: {
      prompt: "Look closely at Line 4 of the script: '\"No Mr. Reyes we haven't tested the foghorn cue yet, have we?\" replied Marco.' Which version fixes EVERY missing comma in that line?",
      choices: [
        "\"No, Mr. Reyes we haven't tested the foghorn cue yet, have we?\" replied Marco.",
        "\"No, Mr. Reyes, we haven't tested the foghorn cue yet, have we?\" replied Marco.",
        "\"No Mr. Reyes, we haven't tested, the foghorn cue yet, have we?\" replied Marco.",
      ],
      correct: 1,
    },
    reteach:
      "Listen for the little spoken pauses when you read dialogue aloud—three polite signals always claim their own commas. First, whenever a line begins with 'Yes' or 'No' answering a question, put a comma right behind it ('Yes, we are ready'). Second, whenever a statement turns into a quick confirmation question at the end ('..., didn't you?', '..., can we?'), drop a comma right before the tag. Third, whenever a speaker calls someone by name, treat that name like an island: one comma if it sits at the start or end, and two commas if it sits in the middle. Note: talking ABOUT a person ('I thanked Marco') is not direct address and takes no comma.",
    transfer: {
      setting: "Classroom peer interview",
      prompt: "During a class podcast interview, you transcribe: '\"Yes Coach Rivera our robotics team built the wooden ramp ourselves didn't we?\"' Which punctuated line follows all three comma rules?",
      choices: [
        "\"Yes, Coach Rivera, our robotics team built the wooden ramp ourselves, didn't we?\"",
        "\"Yes Coach Rivera, our robotics team built the wooden ramp ourselves, didn't we?\"",
        "\"Yes, Coach Rivera, our robotics team built the wooden ramp, ourselves didn't we?\"",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which sentence correctly distinguishes between direct address (needing commas) and simply mentioning someone's name in a sentence (needing no commas)?",
      choices: [
        "\"I emailed, Sofia, the rehearsal schedule, didn't I?\"",
        "\"Sofia did you remember to invite, Leo, to the dress rehearsal?\"",
        "\"Sofia, did you remember to invite Leo to the dress rehearsal, or shall I text him?\"",
      ],
      correct: 2,
      rubric: {
        what: "setting off yes/no, tag questions, and direct address accurately with commas in written sentences and dialogue",
        notYet: "Omits commas around direct-address names, opening yes/no responses, or tag questions, or places commas around names not being addressed.",
        partly: "Punctuates direct address at the start or end of a line accurately, but misses a second comma around a mid-sentence name or tag question.",
        yes: "Accurately sets off yes/no, tag questions, and direct address in any sentence position without over-punctuating mentioned names.",
      },
    },
  },

  "ccss.writing.5.l.2d": {
    materials: "Title-Formatting T-Chart (Whole Works = Italics/Underlining | Short Works Inside a Whole = Quotation Marks) and sample media cards",
    stimulus:
      "Class Reading Column Draft\nThis month our fifth-grade reviewers explored big journeys across books, articles, and music. Mei loved the novel Hatchet and especially praised its tense Chapter 3, titled The Fire. Jonas recommended the magazine Kids Discover and its short article How Glaciers Carve Valleys. Meanwhile, our music teacher played the album Carnival of the Animals alongside the single song The Aquarium and the poem The Road Not Taken.",
    teach:
      "Title formatting follows a clear 'Big Container vs. Small Piece Inside' rule in Grade 5 writing. Whole standalone works—novels, full books, magazines, newspapers, movies, plays, and full music albums—are marked with *italics* when typing or __underlining__ when writing by hand (never both at once). Shorter works that live inside a larger collection—chapters, magazine or newspaper articles, short stories, poems, and individual songs—are enclosed in \"quotation marks\". In the Class Reading Column, the novel *Hatchet*, magazine *Kids Discover*, and album *Carnival of the Animals* take italics or underlining, while the chapter \"The Fire\", article \"How Glaciers Carve Valleys\", song \"The Aquarium\", and poem \"The Road Not Taken\" take quotation marks.",
    guided: {
      prompt: "In a typed version of the Class Reading Column, how should Jonas format the magazine title and the article inside it?",
      choices: [
        "Magazine in quotation marks (\"Kids Discover\") and article in italics (*How Glaciers Carve Valleys*)",
        "Magazine in italics (*Kids Discover*) and article in quotation marks (\"How Glaciers Carve Valleys\")",
        "Both titles in quotation marks because both appear in the same sentence",
      ],
      correct: 1,
      hint: "Think of the magazine as the big container and the article as one smaller piece tucked inside it.",
    },
    practice: {
      prompt: "When writing a book review BY HAND in a paper notebook, how should you mark the title of a full-length novel like *Bridge to Terabithia*?",
      choices: [
        "Underline the novel's title cleanly with a single line underneath",
        "Surround the novel's title with quotation marks and underline it too",
        "Write the novel's title in plain lowercase letters without special marks",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each work title from our Grade 5 media shelf into the correct formatting category when typing.",
      pairs: [
        ["The novel Esperanza Rising", "Italics (or underlining by hand)"],
        ["The poem 'Harlem'", "Quotation marks"],
        ["The science magazine National Geographic Kids", "Italics (or underlining by hand)"],
        ["The chapter 'The Midnight Ride'", "Quotation marks"],
      ],
    },
    check: {
      prompt: "A classmate types: 'My favorite song from the movie \"The Lion King\" is *Circle of Life*.' What is the exact title-formatting fix needed here?",
      choices: [
        "Remove all title marks from both titles so the sentence looks simpler",
        "Keep quotation marks on the movie title and add underlining to the song title",
        "Swap the marks so the full movie is italicized (*The Lion King*) and the single song is in quotation marks (\"Circle of Life\")",
      ],
      correct: 2,
    },
    reteach:
      "Picture a library shelf to remember every title rule without guessing. Could you pick up that whole work by itself off a shelf or stream it as a full album, movie, book, magazine, or play? Give it *italics* on a keyboard or __underlining__ with a pencil. Does it live INSIDE a bigger book, magazine, album, or anthology—like a single poem, chapter, short story, song, or article? Wrap it in \"quotation marks\". And remember: never double-mark a typed title with both italics and quotation marks at the same time.",
    transfer: {
      setting: "School library poster",
      prompt: "You are designing a typed display card for the school library: 'Read the short story ___ inside the anthology ___, then listen to the song ___.' Which formatted trio completes the card accurately?",
      choices: [
        "*Eleven* / \"Woman Hollering Creek\" / *America the Beautiful*",
        "\"Eleven\" / *Woman Hollering Creek* / \"America the Beautiful\"",
        "\"Eleven\" / \"Woman Hollering Creek\" / \"America the Beautiful\"",
      ],
      correct: 1,
    },
    show: {
      prompt: "Check this typed recommendation for a class anthology: 'Our science group cited the newspaper *The Seattle Times* and its article \"Salmon Return to Urban Creeks,\" then shared the poem \"The Brook\" during morning meeting.' Which judgment about its title formatting is accurate?",
      choices: [
        "Every title is formatted properly: the whole newspaper is italicized, while both the newspaper article and the poem are in quotation marks",
        "The poem should be italicized because poems are longer than newspaper headlines",
        "The newspaper should be in quotation marks because it is printed on thin paper rather than hardcover",
      ],
      correct: 0,
      rubric: {
        what: "marking titles of books, periodicals, movies, articles, poems, chapters, and songs accurately with italics, underlining, or quotation marks",
        notYet: "Leaves titles unmarked, mixes up whole-work and short-work marks, or applies quotation marks and italics to the same title.",
        partly: "Formats full book titles accurately, with occasional confusion on articles, chapters, songs, or handwritten underlining.",
        yes: "Consistently formats whole works with italics (typed) or underlining (handwritten) and short works with quotation marks across sentences.",
      },
    },
  },

  "ccss.writing.5.l.2e": {
    materials: "Grade 5 Spelling Strategy Card (Syllable Chunks, Prefix/Root/Suffix Morphemes, Dictionary Verification) and a museum-guide draft",
    stimulus:
      "Student Museum-Guide Draft — Ancient Pottery Wing\nOur local museum recently opened a remarkable exhibit on ancient earthenware bowls. Archaeologists carefully preserved each fragile vessel after discovering painted clay fragments beneath a dry riverbend. Visitors notice the noticeable symmetry of the geometric borders, and a digital display explains how potters fired their kiln at an extraordinary temperature without modern gauges. The volunteer curator says the collection is truly irreplaceable.",
    teach:
      "Fifth-grade spelling moves far beyond sounding words out one letter at a time—it pairs word-part patterns with smart reference verification. When a multisyllabic or affixed word resists, inspect its prefix, base, and suffix first: 'ir-' + 'replace' + '-able' explains the double 'r' in 'irreplaceable' (and keeps the silent 'e' so 'c' stays soft before '-able', just like 'notice' + '-able' = 'noticeable'). Knowing the Greek root 'sym-' (together) plus 'metry' unlocks 'symmetry'. When an irregular spelling or borrowed academic word such as 'archaeologist' or 'gauges' still feels uncertain, verify it in a print or digital dictionary and copy the confirmed spelling straight into your draft.",
    guided: {
      prompt: "A fifth grader drafts the sentence: 'The curator showed us an ireplaceble clay pitcher.' Which morpheme strategy unlocks the exact standard spelling?",
      choices: [
        "Drop the silent 'e' from 'replace' and use a single 'r' to make 'ireplacable'",
        "Spell it purely by ear as 'earaplaysable' so every syllable looks obvious",
        "Join prefix 'ir-' + base 'replace' + suffix '-able', keeping the 'e' for the soft 'c' to spell 'irreplaceable'",
      ],
      correct: 2,
      hint: "Look at the prefix 'ir-' meeting the 'r' of 'replace', and notice why 'ce' needs the 'e' before '-able'.",
    },
    practice: {
      prompt: "In a report on ancient buildings, a writer pauses on the spelling of 'architecture' after sounding out 'ark-i-tek-cher'. What is the strongest Grade 5 reference step to verify and apply the right spelling?",
      choices: [
        "Swap 'architecture' for the vague word 'stuff' so no dictionary check is needed",
        "Check a print or digital dictionary under 'arch-' (matching the root in 'archway' and 'archaeology'), confirm 'architecture', and edit the draft",
        "Leave 'arkitechure' unchanged because readers can probably guess what it means",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each tricky Grade 5 spelling word to the strategy that explains its exact letters.",
      pairs: [
        ["'unnecessary' (un- + necessary)", "Keep both letters where prefix meets base"],
        ["'noticeable' (notice + -able)", "Retain silent 'e' to keep the 'c' soft"],
        ["'definitely' (base word 'finite')", "Link to a related root word in the same family"],
        ["'gauge' (unusual vowel spelling)", "Verify in a print or digital dictionary"],
      ],
    },
    check: {
      prompt: "Read these three sentences from student museum drafts. Which sentence spells every Grade 5 multisyllabic and affixed word accurately?",
      choices: [
        "The pottery exhibit definitely deserves a separate brochure for visiting fifth graders.",
        "The pottery exhibit definately deserves a seperate brochure for visiting fifth graders.",
        "The pottery exhibit definitly deserves a seprate brochure for visiting fifth graders.",
      ],
      correct: 0,
    },
    reteach:
      "Strong spellers do not memorize every long word from scratch—they run a quick three-step check. First, break the word into meaningful parts: prefix + root + suffix ('dis-' + 'appear' = 'disappear'; 'mis-' + 'spell' = 'misspell'). Second, think of a word-family cousin you already know ('finite' guards the 'i' inside 'definitely'; 'science' guards the 'sc' inside 'conscience'). Third, whenever a spelling still looks doubtful—especially unfamiliar science or history words—open a print dictionary or digital spell-reference, check the meaning to make sure you did not pick a homophone, and lock the verified spelling into your draft.",
    transfer: {
      setting: "Science fair display board",
      prompt: "Before printing headings for a science fair board, you notice three doubtful spellings on your sticky note: 'enviroment', 'experament', and 'temprature'. After checking a dictionary, which corrected trio belongs on the board?",
      choices: [
        "enviornment / experement / tempurature",
        "enviroment / expiriment / temperchure",
        "environment / experiment / temperature",
      ],
      correct: 2,
    },
    show: {
      prompt: "A peer edits a social studies paragraph and flags four misspelled words: 'goverment', 'accomodate', 'noticable', and 'independant'. Which corrected list repairs all four words accurately?",
      choices: [
        "goverment / accommodate / noticable / independant",
        "government / accommodate / noticeable / independent",
        "government / acommodate / noticeable / independant",
      ],
      correct: 1,
      rubric: {
        what: "spelling Grade 5 multisyllabic and affixed words accurately and verifying uncertain spellings with references",
        notYet: "Leaves repeated spelling errors in grade-level affixed or multisyllabic words without checking word parts or a dictionary.",
        partly: "Applies common prefix/suffix spelling patterns accurately, but misses irregular vowels or forgets to verify unfamiliar words.",
        yes: "Spells grade-level multisyllabic and affixed words accurately in drafts and uses print or digital references reliably to confirm and fix hard words.",
      },
    },
  },

  "ccss.writing.5.l.3": {
    materials: "Language-Craft Lens Card (Sentence Variety + Audience Register) and paired sample drafts",
    stimulus:
      "Draft A — Email to the Parks Director\nDear Ms. Cho, Our fifth-grade class noticed that the oak trail floods after rain. The mud is super gross and totally wrecks our shoes. Kids slip. Kids fall. Please fix the trail soon. Thanks, Room 204.\n\nDraft B — Class Nature Blog\nAfter yesterday's cloudburst, the oak trail turned into a slippery mud trough! Although boots got coated in clay, our class spotted three tiny salamanders darting beneath wet ferns.",
    teach:
      "Knowledge of English grammar, sentence patterns, and language varieties is not just a checklist of rules—it is a writer's craft kit for shaping voice and impact across reading, writing, speaking, and listening. In Grade 5, strong writers revise BOTH sentence variety and register together to match their audience and purpose. Compare Draft A and Draft B: Draft B fits a friendly class blog with vivid phrasing and varied clause openings ('Although boots got coated...'), whereas Draft A addresses a city official yet drops into casual slang ('super gross', 'totally wrecks') and choppy two-word fragments ('Kids slip. Kids fall.'). Upgrading both its sentence rhythm and its respectful formal register makes the request persuasive.",
    guided: {
      prompt: "Look at Draft A (the email to the Parks Director). Which single-pass revision improves BOTH its formal register and its choppy sentence variety?",
      choices: [
        "Heavy rain turns the oak trail into deep mud, causing hikers to slip and damaging the footpath.",
        "The mud is super gross and totally wrecks shoes, plus kids slip and kids fall all the time.",
        "Mud sits on the trail. Shoes get muddy. Hikers slip down. Fix the mud right now.",
      ],
      correct: 0,
      hint: "Look for the version that replaces casual slang with respectful civic wording AND combines the choppy sentences into one smooth structure.",
    },
    practice: {
      prompt: "While listening to a documentary narrator explain storm drains, a fifth grader notices how the speaker begins one sentence with a short emphatic statement ('Standing water lingers.') followed by a longer explanatory sentence ('Because clogged grates trap leaves along the curb, runoff spills onto the sidewalk.'). How can the student apply that listening observation to their own persuasive letter?",
      choices: [
        "Write every single sentence in the letter with exactly three words so it sounds serious",
        "Copy the documentary narrator's exact sentences into the letter without crediting the film",
        "Pair a crisp, direct claim sentence with a longer cause-and-effect sentence to control rhythm and emphasis for readers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing craft revision to the language-knowledge tool it applies.",
      pairs: [
        ["Replacing 'super gross' with 'unsafe for pedestrians' in a council letter", "Adjusting register for a formal audience"],
        ["Combining 'Kids slip. Kids fall.' into a flowing complex sentence", "Varying sentence length and structure"],
        ["Adding lively exclamation and sensory imagery to a class blog post", "Matching warm, engaging tone to peers"],
        ["Borrowing a clear transition pattern heard in a science podcast", "Transferring listening craft into writing"],
      ],
    },
    check: {
      prompt: "Why is Draft B's lively voice ('turned into a slippery mud trough!') an effective craft choice for the class nature blog even though it would feel too casual in an official grant proposal?",
      choices: [
        "Because informal writing never requires complete sentences or punctuation",
        "Because effective writers match register, word choice, and sentence rhythm to the specific audience and purpose",
        "Because nature blogs are only allowed to describe animals instead of weather",
      ],
      correct: 1,
    },
    reteach:
      "Every time you read a story, listen to a speech, or draft a paragraph, notice TWO craft dials working together: the Structure Dial (how sentences stretch, combine, and vary rhythm) and the Register Dial (how formal or conversational the wording sounds for the listener or reader). A formal letter to a principal or city director calls for respectful academic vocabulary and smooth multi-clause sentences; a personal journal or classmate blog invites warmer, conversational phrasing. Tuning both dials in the same revision pass gives your writing genuine control.",
    transfer: {
      setting: "School board presentation",
      prompt: "Your science club must turn casual whiteboard notes ('Solar lights rock! Zero bills. Super bright at dusk.') into an opening sentence for a presentation to school board members. Which revision adjusts both register and sentence craft appropriately?",
      choices: [
        "Because solar walkway lamps recharge naturally each afternoon, they brighten our campus at dusk without adding to the school's electricity bill.",
        "Solar lights rock a lot! They cost zero bills and look super bright at dusk, guys.",
        "Solar lamps shine. Bills stay low. Campus gets bright. Dusk arrives every day.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two revisions of a student's choppy note ('The library chairs wobble. The bolts are loose. We really wanna fix them fast.') for a formal request to the school facilities manager. Which revision best demonstrates Grade 5 language craft across sentence structure and register?",
      choices: [
        "The library chairs wobble and the bolts are loose and we really wanna fix them right away.",
        "Chairs wobble in the library. Bolts are loose. Please bring a wrench soon.",
        "Because loose bolts have caused several library chairs to wobble, our fifth-grade class respectfully requests a brief safety inspection.",
      ],
      correct: 2,
      rubric: {
        what: "applying knowledge of sentence structure, variety, and audience-appropriate register across writing and revision",
        notYet: "Leaves choppy sentence chains or mismatched slang/formality unchanged across a draft regardless of audience.",
        partly: "Adjusts either sentence variety or formal/informal word choice, but leaves the other dimension uneven.",
        yes: "Revises sentence structure and language register together to suit the audience and purpose, connecting craft patterns noticed in reading or listening.",
      },
    },
  },

  "ccss.writing.5.l.3a": {
    materials: "Sentence-Sculpting Triad Cards (Expand, Combine, Trim) and a student wildlife draft",
    stimulus:
      "Student Draft — Rescuing the Osprey\n(1) We saw a bird. (2) It sat by the dock. (3) Its wing dragged on the wet planks. (4) A wildlife rescuer who was a person who worked at the local bird rescue center gently wrapped the very frightened osprey in a soft towel that was made out of thick cotton fabric. (5) The rescuer lifted the crate. (6) She carried it to her van. (7) She drove carefully down the gravel lane.",
    teach:
      "Writers sculpt sentences using three deliberate moves: EXPAND, COMBINE, and TRIM. When a sentence is too bare to picture ('We saw a bird.'), EXPAND it with concrete modifiers ('We spotted a young osprey perched motionless beside the dock.'). When short sentences chop up a smooth action ('The rescuer lifted the crate. She carried it to her van. She drove carefully...'), COMBINE them with a compound predicate or subordinating clause ('After lifting the crate into her van, the rescuer drove carefully down the gravel lane.'). When a sentence bloats with redundant filler ('who was a person who worked at... towel that was made out of thick cotton fabric'), TRIM the clutter without losing a single real fact.",
    guided: {
      prompt: "Look at Sentences 1–3 of 'Rescuing the Osprey' ('We saw a bird. It sat by the dock. Its wing dragged on the wet planks.'). Which combined and expanded revision sharpens the image and improves flow?",
      choices: [
        "We saw a bird and it sat by the dock and its wing dragged on the wet planks.",
        "Beside the dock, we spotted an injured osprey whose left wing dragged across the wet planks.",
        "We saw a big living wild feathered bird that was sitting by the wooden dock area.",
      ],
      correct: 1,
      hint: "Merge the three choppy sentences into one fluid sentence while replacing vague words like 'a bird' with a sharper detail.",
    },
    practice: {
      prompt: "Look at Sentence 4 of 'Rescuing the Osprey': 'A wildlife rescuer who was a person who worked at the local bird rescue center gently wrapped the very frightened osprey in a soft towel that was made out of thick cotton fabric.' Which trimmed revision keeps every meaningful fact while cutting wordy clutter?",
      choices: [
        "A rescuer from the local bird center gently wrapped the frightened osprey in a thick cotton towel.",
        "A person wrapped a bird in some fabric near the dock.",
        "A wildlife rescuer who worked at the bird rescue center wrapped the very frightened osprey in a soft thick cotton fabric towel.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each revision move on a Grade 5 draft to the sentence-sculpting technique it demonstrates.",
      pairs: [
        ["Changing 'The dog barked.' to 'The soaked retriever barked sharply at the thunder.'", "Expanding a bare sentence with vivid specifics"],
        ["Merging 'Maya opened the map. She traced the trail.' into 'Opening the map, Maya traced the trail.'", "Combining choppy sentences for flow"],
        ["Cutting 'in the season of winter when it is cold' down to 'in winter'", "Trimming redundant filler words"],
        ["Splitting a 45-word run-on into two crisp, balanced sentences", "Breaking up an overloaded sentence for clarity"],
      ],
    },
    check: {
      prompt: "Look at Sentences 5–7 of 'Rescuing the Osprey': 'The rescuer lifted the crate. She carried it to her van. She drove carefully down the gravel lane.' Why does combining them into 'Lifting the crate into her van, the rescuer drove carefully down the gravel lane' improve the draft's style?",
      choices: [
        "Because fifth-grade paragraphs should never contain more than two sentences total",
        "Because deleting the van makes the rescue seem much more mysterious",
        "Because merging three repetitive 'She + verb' beats eliminates choppiness while keeping the exact sequence of actions clear",
      ],
      correct: 2,
    },
    reteach:
      "Read your paragraph aloud and listen to its rhythm like a piece of music. If three short sentences in a row hammer the same subject ('She lifted... She carried... She drove...'), COMBINE them with a shared subject or an opening phrase. If a sentence feels fuzzy and flat ('We saw a bird.'), EXPAND it with one precise noun or sensory detail. If you run out of breath reading a single tangled sentence packed with empty padding ('who was a person who...', 'that was made out of...'), TRIM the repeated words until only the strong muscles remain.",
    transfer: {
      setting: "School nature magazine",
      prompt: "An editor asks you to tighten this bloated sentence for the school magazine: 'In my personal opinion, the reason why our creek clean-up was successful is because fifty volunteers who lived in our neighborhood picked up trash that was littering the banks.' Which trimmed version preserves the full meaning cleanly?",
      choices: [
        "Fifty volunteers walked by the creek banks.",
        "Our creek clean-up succeeded because fifty neighborhood volunteers cleared trash along the banks.",
        "In my personal opinion, fifty neighborhood volunteers picked up trash that was littering the creek banks successfully.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer revises three choppy sentences ('The storm ended. The streetlamps flickered on. Puddles reflected the gold light.') into: 'Once the storm passed, streetlamps flickered on and cast gold reflections across every puddle.' What does this single revision accomplish?",
      choices: [
        "It combines the choppy sequence into one smooth complex sentence and strengthens the verbs without losing any detail",
        "It removes the storm from the scene so readers focus only on daytime puddles",
        "It turns a complete narrative paragraph into a brief bulleted checklist",
      ],
      correct: 0,
      rubric: {
        what: "expanding, combining, and trimming sentences deliberately to sharpen meaning, interest, and style",
        notYet: "Leaves choppy sentence chains or padded filler untouched, or cuts essential facts when shortening a sentence.",
        partly: "Applies one sentence move—such as combining two short sentences—accurately, while leaving wordiness or bare phrasing nearby.",
        yes: "Expands bare ideas, combines choppy chains, and trims redundant filler purposefully to sharpen meaning and flow, explaining how the change helps.",
      },
    },
  },

  "ccss.writing.5.l.3b": {
    materials: "Dialect & Register Comparison Chart (Word Choice, Grammar/Cadence, What It Adds to Character or Setting) and paired drama/story excerpts",
    stimulus:
      "Excerpt 1 — From the Play *Lanterns on Cape Shoal* (Harbor Skipper Caleb)\n\"Hold tight to that painter line, lass! Tide's a-comin' in mighty quick round the breakwater, and we'll not leave a single lobster trap to drift out past the point.\"\n\nExcerpt 2 — From the Same Play (Town Council Clerk Ms. Harmon)\n\"Please record your vessel's registration number on the harbor ledger prior to sunset. All commercial mooring permits expire at the conclusion of October.\"",
    teach:
      "Authors of stories, dramas, and poems purposefully use different varieties of English—regional or cultural dialects alongside formal and informal registers—to bring characters, settings, and social moments alive. Compare Skipper Caleb and Clerk Ms. Harmon in *Lanterns on Cape Shoal*. Caleb speaks in a warm coastal dialect with regional vocabulary ('painter line', 'lass', 'breakwater') and clipped cadence ('Tide's a-comin' in mighty quick'), grounding the play immediately on a working fishing dock. Ms. Harmon speaks in a crisp formal institutional register ('prior to sunset', 'at the conclusion of October'), showing her official town-hall role. Neither variety is 'better' or 'inferior'—each adds specific characterization and mood to the drama.",
    guided: {
      prompt: "What concrete language difference separates Skipper Caleb's dialogue from Clerk Ms. Harmon's announcement in *Lanterns on Cape Shoal*?",
      choices: [
        "Caleb speaks entirely in future-tense questions, while Ms. Harmon speaks only in one-word exclamations",
        "Caleb's lines contain no nouns or verbs, while Ms. Harmon's lines contain only poetic rhymes",
        "Caleb uses maritime dialect terms ('painter line', 'a-comin' in mighty quick'), while Ms. Harmon uses formal civic vocabulary ('prior to sunset', 'at the conclusion of October')",
      ],
      correct: 2,
      hint: "Compare concrete words and phrasing in Excerpt 1 with the official wording in Excerpt 2.",
    },
    practice: {
      prompt: "Why did the playwright choose to give Skipper Caleb a coastal dialect instead of having him speak in the exact same formal phrasing as Clerk Ms. Harmon?",
      choices: [
        "To show that Caleb never understands how ocean tides or weather work",
        "To establish the harbor setting, convey Caleb's lifelong maritime experience, and create contrast between dockside urgency and town-hall formality",
        "To make Caleb's lines harder for fifth-grade readers to memorize during rehearsal",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each literary line to the variety of English it illustrates and what that choice contributes.",
      pairs: [
        ["'Y'all better latch the barn gate afore that squall hits the ridge.'", "Regional dialect grounding a rural setting"],
        ["'The court hereby summons every witness to state the facts plainly.'", "Formal legal register establishing authority"],
        ["'Wait up—no way you solved level nine without a single hint!'", "Casual peer register showing everyday friendship"],
        ["'O silver river, carry our lantern boats down to the silent bay.'", "Elevated poetic register creating lyrical mood"],
      ],
    },
    check: {
      prompt: "In a historical story set in 1890s Kansas, a narrator uses standard descriptive English while an elderly prairie fiddler uses regional expressions like 'fixin' to rain' and 'yonder creek'. What does that contrast add to the story?",
      choices: [
        "It gives the fiddler a distinct, authentic voice rooted in time and place while keeping the narrator's descriptions clear for readers",
        "It proves the author forgot how to keep the story's language consistent across chapters",
        "It signals that the fiddler is lying about the approaching thunderstorm",
      ],
      correct: 0,
    },
    reteach:
      "When comparing varieties of English in books, plays, or poems, act like a careful linguist—observe specifically and respectfully without labeling any dialect as 'broken'. Ask two questions about any character's voice: (1) What concrete features can I point to on the page—special local words, contractions, rhythmic syntax, or formal Latinate vocabulary? (2) What effect does that choice create—does it root the scene in a specific region, reveal a character's profession or closeness to another person, or heighten the drama between two worlds?",
    transfer: {
      setting: "Poetry & drama book club",
      prompt: "In a poem about a city subway, Stanza 1 quotes the loudspeaker ('Stand clear of the closing doors; express service terminates at Central Square'), while Stanza 2 quotes two friends chatting ('C'mon, squeeze right here—we made it!'). What does pairing these two registers achieve?",
      choices: [
        "It shows that subway riders never listen to transit announcements",
        "It confuses the poem's setting by placing the friends outside in a forest",
        "It contrasts the impersonal official transit voice with the warm, hurried energy of everyday riders",
      ],
      correct: 2,
    },
    show: {
      prompt: "A drama features a courtroom judge who says, 'Kindly present the signed charter to the bench,' and a young messenger who bursts in saying, 'Hold everything—folks down by the ferry dock just found the real map!' Which comparison accurately explains both language varieties and their dramatic purpose?",
      choices: [
        "Both characters speak in the exact same formal register, showing that everyone in the town works for the court",
        "The judge's formal register conveys courtroom order and protocol, while the messenger's urgent everyday speech disrupts that calm and signals breaking news",
        "The messenger's casual phrasing shows that the map is probably unimportant to the plot",
      ],
      correct: 1,
      rubric: {
        what: "comparing dialects and registers in stories, dramas, and poems by citing concrete features and explaining what each adds",
        notYet: "Calls a dialect 'bad grammar' or notes that two characters sound different without naming a concrete feature or literary effect.",
        partly: "Identifies a concrete difference in vocabulary or tone between two characters, with a brief or general note on its effect.",
        yes: "Compares specific dialect or register features respectfully across texts or characters and explains clearly what each choice adds to setting, character, or mood.",
      },
    },
  },

  // =========================================================================
  // OPINION ARGUMENT (1 of 3 here; 2 more follow after w.10 per manifest order)
  // =========================================================================

  "ccss.writing.5.w.1.whole-piece": {
    materials: "Opinion Architecture Map (Thesis Stand -> Grouped Reason 1 + Evidence -> Grouped Reason 2 + Evidence -> Aligned Conclusion) and draft strips",
    stimulus:
      "Student Opinion Draft — Rain Barrels for Oakview Elementary\n[Opening] Oakview Elementary should install four rainwater collection barrels beneath our cafeteria downspouts this spring.\n[Body 1] First, collecting roof runoff saves municipal drinking water and lowers the school's utility bill. Our custodian reported that a single half-inch rain fills a 55-gallon barrel, supplying enough free water to irrigate our courtyard beds for a whole week.\n[Body 2] Second, rainwater barrels turn our courtyard into a hands-on science lab. Fifth graders can measure rainfall totals, test water pH, and calculate weekly savings in math class.\n[Closing] By saving treated tap water and turning everyday storms into living science lessons, four rain barrels are a smart investment our school should approve this spring.",
    teach:
      "A complete Grade 5 opinion piece works like a sturdy arch: every stone—the opening thesis, each logically grouped body paragraph, and the closing statement—supports ONE consistent point of view. Look at 'Rain Barrels for Oakview Elementary': the opening takes a clear stand, Body 1 groups environmental and budget evidence together, Body 2 groups classroom learning benefits together, and the conclusion circles straight back to the opening stand. One common pitfall in whole-piece drafting is letting a body paragraph drift off-stance (for instance, arguing halfway through that rain barrels are too messy and should be skipped). Checking every paragraph against your thesis guarantees unity from start to finish.",
    guided: {
      prompt: "Trace the whole-piece structure of 'Rain Barrels for Oakview Elementary'. How do Body 1 and Body 2 work together to back up the opening point of view?",
      choices: [
        "Each body paragraph groups a distinct reason (water/cost savings and hands-on learning) backed by concrete facts that directly support installing the barrels",
        "Body 1 argues for installing rain barrels while Body 2 argues that the school should pave over the courtyard instead",
        "Both body paragraphs repeat the exact same rainfall number without introducing any second reason",
      ],
      correct: 0,
      hint: "Check whether both body paragraphs stay loyal to the opening stand and organize distinct, well-supported reasons.",
    },
    practice: {
      prompt: "Suppose a classmate's opinion opening states, 'Our school library should stay open thirty minutes after dismissal,' yet Body 2 spends five sentences complaining that staying after school makes students too tired and disrupts bus schedules—without offering any solution. What whole-piece repair does this draft need?",
      choices: [
        "Delete the opening opinion sentence and leave the piece without a clear stand",
        "Add two more paragraphs about cafeteria lunches to distract the reader from Body 2",
        "Replace or reframe Body 2 so it supports the stated stand—for example, showing how quiet late-bus study time helps students without missing rides",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each component of 'Rain Barrels for Oakview Elementary' to its role in building a unified Grade 5 opinion piece.",
      pairs: [
        ["'Oakview Elementary should install four rainwater collection barrels.'", "Opening stand (clear thesis)"],
        ["'A single half-inch rain fills a 55-gallon barrel for courtyard beds.'", "Concrete information backing Reason 1"],
        ["'Fifth graders can measure rainfall totals and test water pH.'", "Grouped classroom-benefit support for Reason 2"],
        ["'Four rain barrels are a smart investment our school should approve.'", "Conclusion sealing the original point of view"],
      ],
    },
    check: {
      prompt: "Which criterion best verifies that a Grade 5 opinion draft holds together end to end?",
      choices: [
        "Every body paragraph uses at least three exclamation marks to sound passionate",
        "A reader can trace a straight line from the opening stand through each logically grouped reason and its facts right into the closing statement",
        "The opening introduces one opinion, the middle switches to the opposite opinion, and the closing lets the reader guess",
      ],
      correct: 1,
    },
    reteach:
      "Before finalizing an opinion piece, run the 'Red-Thread Audit'. Write your one-sentence stand on a sticky note at the top of your desk. Then read each body paragraph and ask: 'Does this group of reasons and facts actually pull the reader toward the stand on my sticky note?' If a paragraph wanders onto an unrelated topic or accidentally argues against your own thesis, revise or cut it. Finally, read your opening and closing side by side—they should mirror the same point of view like matching bookends.",
    transfer: {
      setting: "Student council proposal",
      prompt: "Elena opens her proposal by stating, 'Our school should add bike-repair stands near the west racks.' Her first body paragraph explains how quick tire pumps prevent late arrivals. Which second body paragraph keeps the whole piece logically grouped and unified?",
      choices: [
        "A paragraph explaining how shared wrenches and air pumps encourage more families to bike safely to school, supported by a fifth-grade commuter survey",
        "A paragraph arguing that riding bicycles in the rain is unpleasant and walking is always preferable",
        "A paragraph listing the history of wooden scooters in the 1920s",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this short opinion outline: Opening—'Fifth grade should host a seed-swap afternoon for neighborhood families.' Body 1—'Families save money by trading leftover packet seeds instead of buying new ones.' Body 2—'Last year our school talent show had great singers and dancers.' Closing—'For these reasons, a seed swap builds community.' Which diagnosis identifies the exact whole-piece flaw and fix?",
      choices: [
        "The opening thesis is overly narrow about seeds and should shift into a general celebration of last year's lively talent show",
        "The closing sentence is unnecessary because fifth-grade opinion pieces should end immediately after the second body paragraph",
        "Body 2 breaks thesis alignment with talent-show details and needs a grouped reason—like trading gardening tips—supporting the seed swap",
      ],
      correct: 2,
      rubric: {
        what: "building a unified Grade 5 opinion piece whose opening stand, logically grouped reasons and facts, and closing all support one point of view",
        notYet: "States an unclear stand, mixes unrelated details into paragraphs, or lets a body paragraph contradict the opening opinion.",
        partly: "Maintains one opinion across most of the piece with grouped reasons, but includes one drifting detail or a weakly linked ending.",
        yes: "Carries one clear point of view from opening thesis through logically grouped, fact-supported reasons into an aligned conclusion, repairing any off-stance drift.",
      },
    },
  },

  // =========================================================================
  // REVISION (w.10 appears here in manifest order)
  // =========================================================================

  "ccss.writing.5.w.10": {
    materials: "Two-Track Writing Planner (Multi-Session Project Tracker + Single-Sitting Response Log) and sample assignment cards",
    stimulus:
      "Grade 5 Writing Schedule — Week of October 12\n- Extended Project (2 weeks): Research, draft, revise, and publish an illustrated 2-page article explaining how solar ovens cook food using reflected sunlight, adding source citations and a peer-reviewed diagram.\n- Single-Sitting Piece A (Tuesday science lab): Write a concise 1-paragraph explanation of why black paper absorbed more heat than white foil during today's thermometer test.\n- Single-Sitting Piece B (Thursday reading reflection): Write a brief journal letter recommending one chapter book to a fourth-grade buddy.",
    teach:
      "Real fifth-grade writers run two writing gears in parallel without letting either one stall: extended multi-session writing (with time for research, reflection, drafting, and revision) and shorter single-sitting pieces tailored to specific subjects, purposes, and audiences at the learner's own steady pace. Notice the October 12 schedule: the solar-oven article requires several sessions—gathering source notes on Day 1, drafting sections on Day 3, revising after feedback on Day 6, and polishing layout on Day 9. Meanwhile, Tuesday's science explanation and Thursday's reading letter are focused single-sitting pieces where you plan briefly, state your core point with evidence, and review for clarity in one session.",
    guided: {
      prompt: "Looking at the Week of October 12 schedule, which plan best keeps the extended solar-oven article moving across sessions without crowding out Tuesday's science paragraph?",
      choices: [
        "Wait until the final evening to research, draft, revise, and illustrate the entire solar-oven article all at once",
        "Break the solar-oven article into calm daily milestones (notes -> draft -> peer revision -> final edit) while completing Tuesday's focused science paragraph in its own single sitting",
        "Skip Tuesday's science lab explanation so you never have to switch between two writing tasks",
      ],
      correct: 1,
      hint: "Look for a balanced routine that honors multi-step revision for the long piece and focused completion for the short piece.",
    },
    practice: {
      prompt: "How should a fifth grader's writing process differ between Single-Sitting Piece A (the science lab explanation) and the two-week solar-oven article?",
      choices: [
        "Plan briefly and write focused data-backed sentences in one sitting for the lab, saving multi-source research and deep revision for the solar-oven article",
        "Skip checking data accuracy and sentence clarity on the single-sitting lab paragraph because short class pieces never receive careful review",
        "Gather ten print and digital library sources across two weeks before drafting a single-paragraph reflection on today's thermometer test",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 5 writing assignment to the time frame and process that fit its task, purpose, and audience.",
      pairs: [
        ["Two-page researched feature on wetland birds with bibliography", "Extended multi-session project with research and revision"],
        ["One-paragraph math journal explaining how you checked a fraction model", "Single-sitting discipline response"],
        ["Multi-chapter realistic story refined through two peer conferences", "Extended multi-session project with research and revision"],
        ["Brief thank-you email to a visiting museum curator after a talk", "Single-sitting audience-specific piece"],
      ],
    },
    check: {
      prompt: "On Wednesday, a student finishes Session 2 of their extended solar-oven article (drafting Section 1). What is the smartest closing habit before putting the folder away so Thursday's work picks up smoothly?",
      choices: [
        "Erase the outline so Thursday feels like starting a brand-new topic",
        "Publish the unfinished draft immediately before writing Section 2 or checking sources",
        "Jot a one-line next-step sticky note ('Next session: draft foil-angle section using Source B') so you restart cleanly without losing momentum",
      ],
      correct: 2,
    },
    reteach:
      "Think of Grade 5 writing like tending both a vegetable garden and a kitchen herb pot. The extended piece is your garden—it grows over days through research, reflection, drafting, peer feedback, and revision, one clear milestone per session. The single-sitting piece is your herb pot—a focused response for science, math, social studies, or reading that you plan briefly, write clearly for its exact audience, and check once at your own comfortable pace. Knowing which gear a task calls for prevents overwhelm and builds steady writing stamina.",
    transfer: {
      setting: "Social studies & ELA week",
      prompt: "This week you are midway through a three-week biography of Katherine Johnson, AND your teacher asks for a single-sitting summary of today's map lesson on state capitals. Which self-management choice keeps both pieces strong?",
      choices: [
        "Turn your state-capital summary into a second three-week biography so both tasks take equal time",
        "Complete the focused map summary in today's sitting using your lesson notes, then return tomorrow to your scheduled revision pass on Katherine Johnson's biography",
        "Mix facts about state capitals into the middle of Katherine Johnson's biography to finish one paper instead of two",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review these three writer reflections at the end of a month. Which student best demonstrates routine Grade 5 writing across both extended and single-sitting tasks?",
      choices: [
        "Devon moved his multi-source estuary report through notes, drafting, peer revision, and final editing over two weeks while also completing crisp single-sitting science reflections and book notes at his own pace.",
        "Sam wrote only short sticky-note lists all month and left his research draft untouched after Day 1.",
        "Priya spent every session recopying the title page of her report and turned in blank pages for her short reading responses.",
      ],
      correct: 0,
      rubric: {
        what: "managing routine Grade 5 writing across extended multi-session projects and focused single-sitting discipline tasks",
        notYet: "Leaves multi-session projects stalled at one step or treats single-sitting responses without clear focus on task and audience.",
        partly: "Completes either single-sitting tasks or extended-project milestones reliably, needing structure to balance both tracks.",
        yes: "Advances extended writing steadily through research, reflection, and revision across sessions while completing varied single-sitting pieces clearly at their own pace.",
      },
    },
  },

  // =========================================================================
  // OPINION ARGUMENT (remaining 2 skills: w.1c and w.1d)
  // =========================================================================

  "ccss.writing.5.w.1c": {
    materials: "Logical-Connector Matrix (Consequence: consequently/therefore | Example: specifically/for instance | Addition: furthermore | Contrast: however) and sentence strips",
    stimulus:
      "Opinion Draft — Start a School Bicycle-Repair Club\n(1) Many fifth graders stop biking to school as soon as a chain slips or a tire goes flat. (2) [Connector A], hosting a weekly bicycle-repair club would keep dozens of student bikes rolling safely all semester. (3) Club members would master practical everyday skills; [Connector B], students would learn how to patch an inner tube, adjust brake pads, and oil rusty chains. (4) [Connector C] our town recently painted two protected bike lanes along Elm Street, more families are eager for safe, reliable rides.",
    teach:
      "In Grade 5 opinion writing, connectors do far more than fill space between sentences—they name the exact logical bridge between your claim and your reasons. Words, phrases, and clauses each carry a distinct logical force: 'consequently' and 'therefore' announce a result or outcome; 'specifically' and 'for instance' zoom in on a concrete example; 'because' and 'since' introduce a cause; and 'in addition' or 'furthermore' stack a new reason onto the previous one. Look at the bicycle-repair draft: Connector A links flat tires to the resulting benefit ('Consequently'), Connector B zooms in on exact repair skills ('specifically'), and Connector C introduces a cause-clause ('Because' or 'Since'). Picking the mismatched connector twists your logic!",
    guided: {
      prompt: "Look at Sentence 3 of the Bicycle-Repair Club draft: 'Club members would master practical everyday skills; [Connector B], students would learn how to patch an inner tube, adjust brake pads, and oil rusty chains.' Which connector matches the logical relationship here?",
      choices: [
        "however",
        "consequently",
        "specifically",
      ],
      correct: 2,
      hint: "Notice that patching tubes, adjusting brakes, and oiling chains are concrete examples zooming in on 'practical everyday skills'.",
    },
    practice: {
      prompt: "Now look at Connector A between Sentence 1 ('Many fifth graders stop biking to school as soon as a chain slips or a tire goes flat.') and Sentence 2 ('[Connector A], hosting a weekly bicycle-repair club would keep dozens of student bikes rolling safely all semester.'). Which connector carries the exact cause-to-result force needed?",
      choices: [
        "For example",
        "Consequently",
        "In contrast",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 5 opinion connector to the exact logical relationship it signals between a claim and a reason.",
      pairs: [
        ["'Consequently,' / 'As a result,'", "Signals a logical outcome or effect"],
        ["'Specifically,' / 'For instance,'", "Zooms in on a concrete example or detail"],
        ["'In order that students stay safe,'", "Introduces a clause showing purpose"],
        ["'On the other hand,' / 'However,'", "Introduces a contrast or counterclaim"],
      ],
    },
    check: {
      prompt: "Read this opinion sentence: 'Our school garden needs a shaded bench; specifically, volunteers often overheat after weeding in July.' Why does 'specifically' create a logical mismatch here, and what fixes it?",
      choices: [
        "Clause 2 gives the cause of needing a bench rather than an example, so 'because' repairs the logical link",
        "'Specifically' is strictly reserved for sentence openings and cannot follow a semicolon in Grade 5 writing",
        "Replacing 'specifically' with 'finally' fixes the logic because July marks the final month of summer school",
      ],
      correct: 0,
    },
    reteach:
      "Before dropping a connector into an opinion paragraph, pause and label the two ideas on either side of the bridge. Is Idea 2 a RESULT of Idea 1? Reach for 'consequently' or 'therefore'. Is Idea 2 a ZOOMED-IN EXAMPLE of Idea 1? Reach for 'specifically' or 'for instance'. Does Idea 1 explain the PURPOSE behind Idea 2? Use a clause like 'in order that' or 'so that'. Testing whether the connector matches the true logic—rather than grabbing the fanciest word—makes your argument crystal clear.",
    transfer: {
      setting: "School cafeteria proposal",
      prompt: "You draft two sentences arguing for reusable lunch trays: 'Foam trays snap easily and fill four dumpster bags every afternoon. ___, switching to washable trays would cut our cafeteria's weekly landfill waste sharply.' Which connector accurately links the evidence to the resulting conclusion?",
      choices: [
        "For instance",
        "Specifically",
        "Consequently",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short opinion excerpt: 'Our town library should extend weekend hours. ___, working families could visit together on Sunday afternoons; ___, fifth graders who share one family computer at home would gain extra time for research projects.' Which pair of connectors fits both slots with exact logical precision?",
      choices: [
        "In contrast / however",
        "Specifically / furthermore",
        "Nevertheless / although",
      ],
      correct: 1,
      rubric: {
        what: "linking opinions and reasons accurately with words, phrases, and clauses whose logical force matches the relationship",
        notYet: "Connects claims and reasons with repetitive 'and/also' or inserts sophisticated connectors whose meaning clashes with the sentence logic.",
        partly: "Uses basic causal and example connectors accurately, with one mismatch between consequence and illustration.",
        yes: "Selects words, phrases, and clauses such as 'consequently', 'specifically', and 'in order that' whose logical force precisely matches each claim-to-reason link.",
      },
    },
  },

  "ccss.writing.5.w.1d": {
    materials: "Opinion Conclusion Builder Strip (Restate Stand Freshly + Echo Strongest Reasons + Final Call/Takeaway) and lunch-zone draft",
    stimulus:
      "Opinion Draft — Reserve Two Quiet Lunch Tables\n[Opening] Maplewood School should designate two quiet lunch tables along the sunny south windows for students who want a calmer midday break.\n[Body Summary] Reason 1: Lunchroom decibel tests showed noise levels regularly reach 82 decibels, giving sensory-sensitive students headaches before afternoon math. Reason 2: Quiet tables cost zero dollars—only two small tabletop signs—and let every student still choose lively conversation tables whenever they wish.\n[Weak Draft Ending] So that is my essay about lunch tables. Thank you for reading my opinion, and I hope you liked it.",
    teach:
      "A strong Grade 5 opinion conclusion does far more than announce 'The end' or thank the reader—it gathers the piece's strongest reasons right back into the stated opinion so the reader walks away convinced. Look at the weak draft ending for 'Reserve Two Quiet Lunch Tables': 'So that is my essay... Thank you for reading' ignores the 82-decibel evidence, ignores the zero-cost design, and fails to seal the case. A persuasive closing restates the stand in fresh words, echoes the core reasons already proved (calm recovery for afternoon learning plus zero cost and full student choice), and leaves a clear final takeaway—without smuggling in a brand-new, unsupported argument at the last second.",
    guided: {
      prompt: "Which revised concluding section best replaces the flat ending on 'Reserve Two Quiet Lunch Tables' by tying the piece's own reasons back to the opinion?",
      choices: [
        "Because two signs cost nothing, keep full seating choice, and give noise-sensitive students a calm midday break, Maplewood should launch quiet tables next week.",
        "In conclusion, I personally enjoy eating warm sandwiches beside sunny cafeteria windows, and our school should also buy ten brand-new basketball hoops for recess.",
        "That completes every single paragraph I planned to write about Maplewood's lunchroom seating, so thank you for reading my entire fifth-grade opinion piece today.",
      ],
      correct: 0,
      hint: "Look for the closing that echoes BOTH reasons from the body (calmer space for afternoon focus and zero-cost student choice) and ties straight back to the opening stand.",
    },
    practice: {
      prompt: "Why does introducing a brand-new, unproved claim—such as 'Besides, our cafeteria should also build an outdoor patio next fall'—weaken an opinion piece's conclusion?",
      choices: [
        "Because conclusions are only allowed to contain ten words or fewer",
        "Because words like 'patio' should never appear in school opinion essays",
        "Because a conclusion's job is to synthesize the reasons already developed in the piece rather than open an unsupported new debate",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each sample closing line for an opinion piece according to whether it seals the argument effectively or weakens the ending.",
      pairs: [
        ["'With cleaner creek water and safer bike paths at stake, our council should fund the trail culvert.'", "Effective: ties body reasons back to the thesis"],
        ["'Well, that is all I have to say about culverts—hope you enjoyed my paper!'", "Flat meta-sign-off that ignores the reasons"],
        ["'In closing, we should also lengthen summer vacation by three weeks.'", "Off-topic new claim introduced too late"],
        ["'Saving paper and shrinking lunch waste prove that washable trays belong in every school.'", "Effective: echoes key reasons to seal the stand"],
      ],
    },
    check: {
      prompt: "Look at this brief draft ending for an opinion piece arguing that fifth graders should run a school lost-and-found website: 'For these reasons, a website is good.' How can the writer strengthen this flat conclusion?",
      choices: [
        "Repeat the word 'good' three times and add an exclamation point",
        "Restate the stand specifically and echo the piece's strongest reasons—such as reuniting lost jackets faster and giving students real digital-organization practice",
        "Delete the concluding sentence completely so the essay ends right after a survey number",
      ],
      correct: 1,
    },
    reteach:
      "Picture a courtroom closing argument: a skilled lawyer never sits down saying, 'That is the end of my speech, thanks!' Instead, they remind the jury of the two strongest facts already presented and point straight back to the verdict they want. Build your opinion conclusion with a three-part recipe: (1) Echo your two strongest body reasons in crisp, fresh phrasing; (2) Reconnect them directly to your opening stand; (3) Close with a thoughtful final takeaway or action step—and leave brand-new topics out.",
    transfer: {
      setting: "Community library letter",
      prompt: "You wrote an opinion letter to the town library arguing for a Saturday board-game afternoon. Your two body paragraphs proved that strategy games sharpen math/logic skills and welcome multigenerational neighbors. Which concluding statement best seals your letter?",
      choices: [
        "By strengthening logic skills and welcoming neighbors of every age around one table, a Saturday board-game afternoon would make our library an even livelier community hub.",
        "Anyway, those were my two paragraphs about board games, and I also think the library needs brighter blue carpeting.",
        "Board games have wooden dice and cardboard pieces, which is why I wrote this letter today.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate argues that her school should plant native milkweed strips along the soccer field fence, supporting her view with two body points: milkweed feeds monarch caterpillars and needs far less watering than turf grass. Which concluding section demonstrates the Grade 5 standard for closing an opinion piece?",
      choices: [
        "In conclusion, monarch butterflies have bright orange wings, and that finishes every point I wanted to share in this fifth-grade opinion essay.",
        "Finally, our school grounds crew should also install a brand-new track around the soccer field because fourth graders love sprinting at recess.",
        "Native milkweed strips feed migrating monarch caterpillars while needing far less watering than turf grass—two strong reasons to plant them along our fence.",
      ],
      correct: 2,
      rubric: {
        what: "writing a concluding statement or section tied directly to the stated opinion and echoing its strongest reasons",
        notYet: "Ends abruptly, relies on a generic sign-off ('That is my essay'), or introduces a new unrelated topic at the close.",
        partly: "Restates the opening opinion in the conclusion, but does not draw back on the piece's strongest supporting reasons.",
        yes: "Crafts a concluding statement or section that freshly reconnects the piece's strongest reasons back to the stated opinion with clear closure.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.writing.5.w.2": {
    materials: "Whole-Explanation Blueprint (Observation + Focus -> Coherent Sections -> Bridging Transitions -> Domain Vocabulary -> Aligned Closing) and Iceland article draft",
    stimulus:
      "Informative Draft — Heat Beneath the Ice: Geothermal Power in Iceland\n[Intro] Although Iceland sits just below the Arctic Circle, nearly nine out of ten Icelandic homes stay warm through winter without burning coal or oil. Beneath the island's volcanic crust, superheated underground water—known as geothermal energy—powers both home heating and neighborhood greenhouses.\n[Section 1: Tapping Underground Reservoirs] Engineers drill insulated wells deep into porous volcanic rock to reach natural geothermal reservoirs heated by magma far below. Pumps send piping-hot water through insulated underground mains directly into town radiators.\n[Section 2: From Pipes to Year-Round Harvests] In addition to warming houses, the same mineral-rich hot water circulates through glass greenhouses. Consequently, Icelandic growers harvest crisp tomatoes and cucumbers even when snowdrifts pile outside in January.\n[Closing] By piping Earth's natural volcanic heat into radiators and greenhouses alike, Iceland shows how local geology can provide clean, reliable warmth across subarctic winters.",
    teach:
      "A fully built Grade 5 informative piece works as one unified explanation where every element pulls toward the same central focus. Look at 'Heat Beneath the Ice': the introduction moves from a striking general observation to a clear focus (how geothermal heat warms Icelandic homes and greenhouses); Section 1 and Section 2 group related facts cleanly under purposeful subheadings; precise domain vocabulary ('volcanic crust', 'geothermal reservoirs', 'insulated mains') stays consistent throughout; bridging transitions ('In addition to warming houses,') carry readers smoothly from one section to the next; and the closing directly reflects the exact two uses explained above.",
    guided: {
      prompt: "Look across all four parts of 'Heat Beneath the Ice'. What makes this piece a coherent whole-piece Grade 5 explanation rather than a scattered list of Iceland trivia?",
      choices: [
        "It tells an exciting fictional story about a polar bear visiting an Icelandic town",
        "Its focus, logically grouped sections, bridging transition, precise domain terms, and closing all stay anchored to how Iceland uses geothermal heat",
        "It switches topics in every paragraph to cover Viking ships, glaciers, soccer, and puffins",
      ],
      correct: 1,
      hint: "Notice how the intro, both body sections, the transition, and the closing all trace back to the same central focus.",
    },
    practice: {
      prompt: "Suppose a writer drafts an informative piece focused on how geothermal pipes heat Icelandic towns, and then adds a third body paragraph describing Icelandic pony riding tours for tourists. How does that paragraph affect the coherence of the whole explanation?",
      choices: [
        "It breaks the piece's explanatory focus and should be cut or moved to a separate travel article",
        "It strengthens the scientific explanation of volcanic magma and insulated pipes",
        "It proves that every informative essay must include at least one paragraph about animals",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each feature of 'Heat Beneath the Ice' to the informative-writing element it fulfills.",
      pairs: [
        ["Opening with Arctic winter contrast before narrowing to geothermal heating", "Clear observation-to-focus introduction"],
        ["'Tapping Underground Reservoirs' and 'From Pipes to Year-Round Harvests'", "Logical section grouping with headings"],
        ["'geothermal reservoirs', 'porous volcanic rock', 'insulated mains'", "Consistent subject-area vocabulary"],
        ["'In addition to warming houses, the hot water heats greenhouses.'", "Cross-section bridging transition"],
      ],
    },
    check: {
      prompt: "If the author of 'Heat Beneath the Ice' adds a simple labeled cross-section diagram showing magma heating rock, a drilled well, insulated pipes, and a home radiator, how does that visual serve the whole explanation?",
      choices: [
        "It replaces the need to write complete sentences or a concluding paragraph",
        "It decorates the margin without connecting to any section in the text",
        "It visually reinforces Section 1's process so readers can trace the path of underground heat at a glance",
      ],
      correct: 2,
    },
    reteach:
      "Inspect a finished informative piece the way an architect checks a blueprint: every room must belong to the same building. Run a four-point coherence check across your entire piece. First, underline your focus sentence in the intro. Second, read each section heading and verify that its facts explain that focus directly. Third, check that domain vocabulary stays steady from Section 1 through the closing instead of sliding into vague words like 'hot stuff'. Fourth, verify that your ending wraps up what you actually explained—nothing off-topic.",
    transfer: {
      setting: "Science museum brochure",
      prompt: "A fifth-grade team plans a complete informative brochure explaining how city composting programs turn cafeteria scraps into garden soil. Which four-part outline creates the most coherent whole explanation?",
      choices: [
        "Intro: History of forks -> Section 1: Best pizza toppings -> Section 2: How decomposers break down scraps -> Closing: Why recess matters",
        "Intro: Food waste observation & composting focus -> Section 1: Sorting & hauling scraps -> Section 2: Microbes & heat creating humus -> Closing: Returning nutrients to neighborhood gardens",
        "Intro: Why everyone should dislike soggy broccoli -> Section 1: My favorite park -> Section 2: Random worm facts -> Closing: Buy our class cookbook",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate reads over her draft explaining how tidal turbines generate electricity along coastal bays. Her intro sets the focus clearly, Section 1 explains underwater blades, Section 2 uses precise terms ('estuary', 'kinetic energy', 'generator'), a bridging line connects both sections, and her closing ties back to predictable ocean tides. Which evaluation matches the Grade 5 whole-piece informative standard?",
      choices: [
        "The draft holds focus, logical organization, domain support, transitions, and an aligned closing together as one clear explanation",
        "The draft lacks coherence because informative pieces should avoid domain vocabulary like 'kinetic energy'",
        "The draft needs to add an opinion debate about surfing so it feels longer",
      ],
      correct: 0,
      rubric: {
        what: "producing a complete, coherent Grade 5 informative explanation whose focus, grouped sections, domain support, transitions, and ending work as one",
        notYet: "Lists loosely connected facts about a broad topic with unclear focus, drifting paragraphs, or vague everyday wording.",
        partly: "Develops clear sections around a topic, with minor drift in vocabulary consistency, section transitions, or concluding alignment.",
        yes: "Delivers a unified informative explanation where observation-to-focus opening, logical sections, precise vocabulary, transitions, and closing cohere throughout.",
      },
    },
  },

  "ccss.writing.5.w.2a": {
    materials: "Funnel Intro Organizer (Wide General Observation -> Narrow Focus Statement -> Grouped Section Boxes + Heading/Visual Slots) and kelp forest notes",
    stimulus:
      "Research Notes — Pacific Kelp Forests\n- Fact 1: Giant kelp can grow up to two feet per day in cold, nutrient-rich Pacific waters.\n- Fact 2: Root-like holdfasts anchor kelp to rocky reefs, while gas-filled bladders lift leafy blades toward sunlight.\n- Fact 3: Sea otters eat spiny sea urchins that would otherwise chew through kelp holdfasts and destroy the forest.\n- Fact 4: Garibaldi fish, harbor seals, and young rockfish hide from predators inside dense kelp canopies.",
    teach:
      "An engaging Grade 5 informative opening works like a camera zooming in: begin with a wide general observation readers can picture immediately, then narrow smoothly to the specific focus your article will explain. For the Pacific Kelp Forest notes, you might open broadly ('Along the chilly coast of California, towering underwater forests sway beneath the ocean surface') and narrow straight to your focus ('Giant kelp relies on specialized body parts and a balanced food web to shelter hundreds of marine species'). Next, group related facts logically instead of scattering them—putting Fact 1 and Fact 2 under 'Built to Reach Sunlight' and Fact 3 and Fact 4 under 'Neighbors That Protect the Forest'—and add a labeled anatomy diagram where a visual makes structure clearer than words alone.",
    guided: {
      prompt: "Which introduction best moves from a general observation to a clear focus for an informative piece built from the Pacific Kelp Forest notes?",
      choices: [
        "Fact 1 says giant kelp grows two feet per day in cold water, and next I will list several random ocean creatures I read about in a magazine.",
        "I personally believe sea otters are the most charming marine mammals on Earth, so every fifth grader should visit California beaches this July.",
        "Beneath cold Pacific waves, towering kelp forests shelter marine life through specialized holdfasts, air bladders, and a balanced coastal food web.",
      ],
      correct: 2,
      hint: "Look for a wide opening observation that draws the reader in, followed by a focused statement previewing kelp structure and ecosystem balance.",
    },
    practice: {
      prompt: "Look at the four research facts in the stimulus. Which pair of section headings groups those four facts most logically?",
      choices: [
        "Heading 1: 'Words Starting With G' (Fact 1, Fact 4) | Heading 2: 'Cold Water Things' (Fact 2, Fact 3)",
        "Heading 1: 'How Giant Kelp Grows and Floats' (Fact 1, Fact 2) | Heading 2: 'Shelter and Balance in the Kelp Web' (Fact 3, Fact 4)",
        "Heading 1: 'Sea Urchins' (Fact 1, Fact 2, Fact 3) | Heading 2: 'Rocks' (Fact 4)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each organizational tool in a Grade 5 informative piece to the exact way it helps the reader.",
      pairs: [
        ["General opening observation", "Connects the reader to the broader world before zooming in"],
        ["Focused thesis statement", "Signals exactly which aspects of the topic the piece explains"],
        ["Descriptive section headings", "Let readers locate grouped ideas and follow topic shifts"],
        ["Labeled anatomy diagram (holdfast, stipe, gas bladder, blade)", "Clarifies physical structure faster than prose alone"],
      ],
    },
    check: {
      prompt: "Which multimedia or formatting addition genuinely aids reader understanding for Section 1 of the kelp article ('How Giant Kelp Grows and Floats')?",
      choices: [
        "A labeled cross-section illustration pointing out the rocky holdfast, gas-filled bladders, and sunlit canopy blades",
        "A decorative cartoon frame of palm trees and sunglasses around the page border",
        "A random audio recording of seagull cries with no caption or connection to kelp anatomy",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-step blueprint for launching an informative piece cleanly: Wide -> Narrow -> Grouped. Step 1 (Wide): open with one vivid general observation about the broader world ('Cities depend on hidden underground networks to deliver clean water'). Step 2 (Narrow): aim your focus lens directly at what your report explains ('Modern water towers use simple gravity to keep household pipes pressurized all day'). Step 3 (Grouped): sort your note cards into clear piles before writing, give each pile a concrete heading, and add a diagram or chart only where seeing the structure helps readers grasp the idea.",
    transfer: {
      setting: "Earth science class exhibit",
      prompt: "You are introducing an informative poster about how river deltas form rich farmland. Which opening follows the observation-to-focus pattern cleanly?",
      choices: [
        "Deltas hold wet silt and rivers flow downhill toward bays, so here are five separate sentences listing random river facts I copied from my notes.",
        "I have always preferred swimming in quiet inland lakes rather than wide rivers because lake coves stay calm and have sandy picnic shores nearby.",
        "Where major rivers meet the sea, slowing currents drop mountain sediment—gradually building fertile fan-shaped deltas that sustain farms and wildlife.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer collects six facts about snow leopards: two about thick fur and wide paws, two about steep mountain cliffs, and two about stalking mountain goats. Which organizational plan best applies Grade 5 informative introduction and grouping criteria?",
      choices: [
        "Open immediately with mountain-goat weights, pack all six snow-leopard facts into one long block, and border the page with decorative snowflakes",
        "Move from a Himalayan peak observation to snow-leopard survival focus, group facts under 'Body Adaptations' and 'Cliff Hunting', and add a labeled paw chart",
        "Open by arguing that snow leopards deserve to replace our current school mascot, then sort all six mountain facts strictly in alphabetical order",
      ],
      correct: 1,
      rubric: {
        what: "introducing an informative topic with a general observation and clear focus, grouping related facts logically, and adding helpful headings or multimedia",
        notYet: "Jumps abruptly into scattered facts without a clear focus statement or groups unrelated facts under vague headings.",
        partly: "States a topic focus and uses headings, with one misplaced fact or a decorative visual that adds little information.",
        yes: "Moves smoothly from a general observation to a sharp focus, groups related facts under purposeful headings, and selects visuals or formatting that clarify content.",
      },
    },
  },

  "ccss.writing.5.w.2b": {
    materials: "Support-Type Selector Deck (Fact, Definition, Concrete Detail, Quotation, Example) and a lighthouse report draft",
    stimulus:
      "Informative Draft — How Fresnel Lenses Saved Ships\nSection 1 — What Makes a Fresnel Lens Unique:\nBefore the 1820s, solid glass lighthouse lenses were too thick and heavy to beam light far across foggy seas. French physicist Augustin-Jean Fresnel solved this by carving glass into stepped concentric rings—circular bands arranged one inside another like an archery target—that bent stray lamp rays into one razor-straight beam.\nSection 2 — Real Impact Along Rocky Coasts:\nMaritime historian Dr. Carla Mendez explains, \"A single first-order Fresnel lens could project a beacon more than twenty miles offshore, turning deadly shoals into navigable highways.\" For example, after New Jersey's Cape May Lighthouse installed a Fresnel lens in 1859, winter shipwrecks near Delaware Bay dropped sharply.",
    teach:
      "Strong informative writers never dump every type of evidence blindly into every paragraph—they choose the exact mix of facts, definitions, concrete details, quotations, and examples that develops each section best. Look at 'How Fresnel Lenses Saved Ships'. Section 1 explains an unfamiliar engineering design, so it pairs a historical fact ('Before the 1820s...') with a clear in-text definition ('stepped concentric rings—circular bands arranged one inside another like an archery target') and concrete optical detail. Section 2 explains real-world impact, so it selects an expert quotation from Dr. Carla Mendez plus a concrete historical example from Cape May Lighthouse in 1859. Each piece of support earns its spot in its specific section.",
    guided: {
      prompt: "In Section 1 of 'How Fresnel Lenses Saved Ships', why did the author include an in-text definition of 'concentric rings' right beside the concrete optical detail?",
      choices: [
        "Because fifth-grade readers need to understand the physical geometry of the rings before the explanation of bending lamp rays makes sense",
        "Because every first section of a history essay must mention archery targets",
        "Because the author ran out of facts about ships and needed extra filler words",
      ],
      correct: 0,
      hint: "Think about what Section 1 is trying to teach—how the lens is shaped—and what a reader needs defined to picture it.",
    },
    practice: {
      prompt: "Suppose the author wants to add a third section titled 'Maintaining the Brass Clockwork' describing how lighthouse keepers wound heavy counterweights every four hours. Which piece of support fits THAT section best?",
      choices: [
        "A dictionary definition of the word 'ocean'",
        "A table listing the height of the world's ten tallest mountain peaks",
        "A concrete detail from an 1884 keeper's log describing how turning the brass crank hoisted a 150-pound weight up the central stair shaft",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each excerpt from 'How Fresnel Lenses Saved Ships' to the exact type of informative support it provides.",
      pairs: [
        ["'circular bands arranged one inside another like an archery target'", "In-text definition clarifying a technical term"],
        ["'Dr. Carla Mendez explains that a single lens projected light twenty miles offshore.'", "Expert quotation backing up real-world impact"],
        ["'after New Jersey's Cape May Lighthouse installed a Fresnel lens in 1859, winter shipwrecks dropped sharply'", "Specific historical example proving the point"],
        ["'Before the 1820s, solid glass lighthouse lenses were too thick and heavy'", "Background historical fact setting context"],
      ],
    },
    check: {
      prompt: "Why does the quotation from maritime historian Dr. Carla Mendez belong in Section 2 ('Real Impact Along Rocky Coasts') rather than Section 1 ('What Makes a Fresnel Lens Unique')?",
      choices: [
        "Because quotations are never allowed to appear in the first half of an informative report",
        "Because her quote spotlights the 20-mile beam distance and safer shipping routes—the exact coastal impact Section 2 explains",
        "Because Dr. Mendez is named Carla, which rhymes with Cape May",
      ],
      correct: 1,
    },
    reteach:
      "Treat your five informative support types—facts, definitions, concrete details, quotations, and examples—like specialized tools on a workbench. Introduce an unfamiliar technical term? Pick a crisp DEFINITION. Explain how a mechanism or process looks up close? Pick CONCRETE DETAILS. Prove that a pattern actually happened in the real world? Pick a verified FACT or SPECIFIC EXAMPLE. Add authority or vivid firsthand perspective? Pick a tight QUOTATION tied directly to that section's heading. Always ask: 'Why does THIS exact support belong in THIS section?'",
    transfer: {
      setting: "Social studies report on canals",
      prompt: "In a section titled 'How Lock Gates Handle Water Pressure', you have four note cards. Which card provides the strongest support specifically for THAT section?",
      choices: [
        "A concrete detail explaining that mitered wooden gates meet at a V-angle pointing upstream so rushing water presses the doors even tighter shut",
        "A quotation from a tourist saying the autumn leaves along the canal towpath look pretty",
        "A list of snacks sold at the canal visitor center gift shop",
      ],
      correct: 0,
    },
    show: {
      prompt: "A writer is developing a section titled 'How Bats Use Echolocation to Hunt Moths'. Which curated pair of supports develops this section most thoroughly and logically?",
      choices: [
        "A humorous vampire riddle about spooky caves paired with a bulleted list of three favorite nocturnal animals at our local city zoo",
        "Repeating 'Bats fly in dark skies and catch lots of flying bugs each night' twice using two slightly different opening transition words",
        "A crisp definition of echolocation (timing returning high-pitched clicks) paired with a concrete example of a little brown bat tracking a dodging moth",
      ],
      correct: 2,
      rubric: {
        what: "developing informative sections with well-matched facts, definitions, concrete details, quotations, and examples",
        notYet: "Relies on general assertions or drops facts and quotes into sections where they do not fit the heading.",
        partly: "Includes two or more accurate support types in a section, with one loosely connected detail or unexplained quote.",
        yes: "Selects a purposeful mix of facts, definitions, concrete details, quotations, and examples tailored to each section and explains why each belongs.",
      },
    },
  },

  "ccss.writing.5.w.2c": {
    materials: "Within-and-Across Connector Map (Within: especially, for example, as a result | Across Sections: in contrast, while, turning from X to Y) and plant-adaptation draft",
    stimulus:
      "Informative Draft — Surviving Extremes: Tundra and Desert Plants\n[Section 1: Clinging Close in the Arctic Tundra]\nArctic plants face freezing winds and permanently frozen subsoil called permafrost. Because roots cannot dig deep into ice, tundra shrubs grow shallow, tangled mats close to the ground; especially important is their dark-colored foliage, which absorbs extra warmth during brief summer daylight.\n[Section 2: Storing Moisture in the Sonoran Desert]\n[Bridge Slot] In contrast to tundra plants that huddle low against icy gales, desert species battle scorching heat and months without rain. For instance, the saguaro cactus expands its pleated stem like an accordion to store hundreds of gallons after a single monsoon downpour.",
    teach:
      "Grade 5 informative connectors work at TWO scales: INSIDE a section to link sentence to sentence, and ACROSS sections to carry the reader smoothly from one big category to the next. Inside Section 1 of 'Surviving Extremes', 'Because' shows cause and 'especially important' spotlights a standout adaptation. Then look at the opening of Section 2: 'In contrast to tundra plants that huddle low against icy gales, desert species battle scorching heat and months without rain.' That single bridging sentence looks backward to Section 1 and forward into Section 2, using a contrast phrase ('In contrast to...') so the whole explanation flows like one connected thought instead of two disconnected cards.",
    guided: {
      prompt: "Look at the opening sentence of Section 2 in 'Surviving Extremes'. Why is 'In contrast to tundra plants that huddle low against icy gales, desert species battle scorching heat and months without rain' such an effective cross-section bridge?",
      choices: [
        "Because it drops Section 1 completely and starts talking about penguins instead",
        "Because it explicitly links back to Section 1's cold-wind adaptations while introducing Section 2's contrasting heat-and-drought challenge",
        "Because it repeats every single fact from Section 1 word for word",
      ],
      correct: 1,
      hint: "Notice how the first half of the sentence echoes Section 1 while the phrase 'In contrast to' pivots straight into Section 2.",
    },
    practice: {
      prompt: "Inside Section 1 of 'Surviving Extremes', what specific linking job does the phrase 'especially important' perform between shallow roots and dark-colored foliage?",
      choices: [
        "It signals emphasis, spotlighting dark foliage as a standout survival feature within the tundra group",
        "It signals a contradiction proving that shallow roots do not actually help tundra shrubs",
        "It signals chronological sequence showing that leaves grow before soil exists",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each informative linking phrase or clause to the exact connection it builds within or across sections.",
      pairs: [
        ["'In contrast to shallow tundra roots, desert mesquite roots plunge fifty feet.'", "Bridges across two contrasting categories"],
        ["'Especially vital during drought is the cactus's waxy skin.'", "Highlights a key detail within a category"],
        ["'As a result of thick hair on its leaves, the Arctic poppy traps warm air.'", "Links cause to effect within a section"],
        ["'Similarly, both ecosystems contain plants that bloom rapidly after rare rain.'", "Connects a shared trait across sections"],
      ],
    },
    check: {
      prompt: "Suppose a writer ends Section 1 about how solar panels capture sunlight and begins Section 2 about how batteries store that electricity for nighttime use. Which bridging sentence carries readers smoothly across the section break?",
      choices: [
        "Next, please turn the page to read four interesting standalone facts about rechargeable lithium batteries.",
        "Batteries are remarkably useful everyday energy cells found inside flashlights, watches, and small toys too.",
        "While rooftop panels harvest daylight energy, battery banks store surplus power for reliable use after sunset.",
      ],
      correct: 2,
    },
    reteach:
      "When you revise an informative essay, inspect two seams: sentence-to-sentence seams INSIDE each paragraph, and paragraph-to-paragraph seams BETWEEN sections. Inside a section, check that words like 'especially', 'for instance', and 'as a result' clarify how each detail builds on the sentence before it. At the top of every new section, build a two-handed bridge: one hand touches the topic you just finished ('While tundra shrubs fight freezing wind...'), and the other hand welcomes the next category ('...desert cacti solve the opposite problem of extreme drought').",
    transfer: {
      setting: "History compare-and-contrast report",
      prompt: "You just finished Section 1 explaining how colonial New England relied on shipbuilding and timber. Section 2 explains how the Middle Colonies grew wheat and barley on broad river valleys. Which bridging opening connects Section 1 to Section 2 cleanly?",
      choices: [
        "New England colonists built wooden ships along rocky harbors, and now Section 2 will share facts about wheat in Pennsylvania.",
        "In contrast to New England's shipyards, the Middle Colonies' fertile river valleys made grain farming their economic core.",
        "Furthermore, Atlantic cargo vessels used tall pine masts, and eastern pine cones drop to the forest floor in October.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this short transition between two science sections: 'After explaining how honeybees collect nectar from blossoms, Section 2 examines the next stage: once bees return to the wax comb, enzymes and wing-fanning slowly transform watery nectar into thick honey—especially during warm, dry afternoons.' Which assessment accurately evaluates its linking craft?",
      choices: [
        "It bridges across sections ('once bees return') and links details inside the section with targeted emphasis ('especially during warm, dry afternoons')",
        "It misuses the transition 'especially' because emphasis phrases belong strictly inside persuasive essays rather than informative science writing",
        "It breaks continuity across the section heading by abandoning honeybees partway through to explain afternoon weather patterns instead",
      ],
      correct: 0,
      rubric: {
        what: "linking ideas smoothly within sections and across section boundaries using precise words, phrases, and clauses",
        notYet: "Moves abruptly between ideas or sections using only 'also/next' or mismatched connectors that blur how categories relate.",
        partly: "Uses accurate linking phrases inside paragraphs, but starts new sections abruptly without a bridging sentence.",
        yes: "Uses varied connectors ('in contrast', 'especially', 'while', 'as a result') accurately both within paragraphs and in bridging sentences across sections.",
      },
    },
  },

  "ccss.writing.5.w.2d": {
    materials: "Domain-Vocabulary Consistency Chart (Precise Term | Plain-Language Definition | Used Steadily Across Sections) and bee-pollination draft",
    stimulus:
      "Informative Draft — How Honeybees Share Directions\n[Section 1] When a scout honeybee locates a patch of clover, she returns to the dark hive and performs a 'waggle dance'—a figure-eight movement across the vertical honeycomb. The angle of her waggle run points out the direction of the nectar source relative to the sun.\n[Section 2] Watching bees feel the scout's buzzing vibrations with their antennae and sample the flower scent clinging to her thorax. After decoding that signal, these forager bees fly out to gather pollen—fine yellow powder that fertilizes blossoms—and carry it back in stiff leg baskets.\n[Slipped Draft Line in Section 3] Later, the bug does its little wiggle thing again whenever the yellow dust runs low near the bee house.",
    teach:
      "Precise informative language does two jobs across an entire Grade 5 piece: it names concepts accurately with subject-area vocabulary (defining specialized terms smoothly in context where readers need help), AND it holds that exact terminology steady from Section 1 right through the closing. Notice the sharp contrast in 'How Honeybees Share Directions': Sections 1 and 2 establish crisp domain terms—'scout honeybee', 'waggle dance', 'honeycomb', 'forager bees', 'pollen'—and define both 'waggle dance' and 'pollen' right inside the sentences. Then the slipped line in Section 3 collapses into loose, inconsistent substitutes ('the bug', 'little wiggle thing', 'yellow dust', 'bee house'), weakening clarity and authority.",
    guided: {
      prompt: "Look at the Slipped Draft Line in Section 3 of 'How Honeybees Share Directions': 'Later, the bug does its little wiggle thing again whenever the yellow dust runs low near the bee house.' Which revision restores consistent Grade 5 domain precision?",
      choices: [
        "Later, the flying critter repeats its cute shaking trick whenever the flower stuff runs low near the wooden box.",
        "Later, the honeybee thing keeps moving around whenever the fuzzy powder disappears near the colony house.",
        "Later, a scout honeybee performs a fresh waggle dance whenever pollen supplies dwindle near the hive.",
      ],
      correct: 2,
      hint: "Replace every vague substitute ('bug', 'wiggle thing', 'yellow dust', 'bee house') with the exact domain terms introduced in Sections 1 and 2.",
    },
    practice: {
      prompt: "Why did the writer tuck the phrase '—fine yellow powder that fertilizes blossoms—' directly after 'pollen' in Section 2?",
      choices: [
        "To stretch Section 2's word count so it looks just as wide on the printed page as Section 1",
        "To define an essential domain term smoothly in context so fifth-grade readers grasp its role immediately",
        "To replace the technical word 'pollen' so the author never has to spell it again later in the article",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each vague everyday phrase from a science draft to the precise domain term that belongs in a Grade 5 explanation.",
      pairs: [
        ["'the bee's middle body part'", "thorax"],
        ["'plant powder that helps flowers make seeds'", "pollen"],
        ["'worker bees that leave to collect food'", "forager bees"],
        ["'the figure-eight movement showing flower direction'", "waggle dance"],
      ],
    },
    check: {
      prompt: "A writer calls underground melted rock 'magma' in Section 1, 'hot orange goo' in Section 2, and 'fiery soup' in Section 3. What vocabulary-precision fix improves the explanation?",
      choices: [
        "Call molten rock 'magma' consistently underground (and 'lava' once it erupts onto the surface), defining each term once so the science stays exact throughout",
        "Keep 'hot orange goo' and 'fiery soup' so the piece uses a different nickname in every paragraph",
        "Delete every mention of rock temperature from all three sections",
      ],
      correct: 0,
    },
    reteach:
      "Before publishing an informative piece, run a 'Vocabulary Lock-In' scan. List the four to six key subject-area terms your topic depends on (for bees: 'scout', 'forager', 'waggle dance', 'pollen', 'hive', 'thorax'). Highlight every place those concepts appear across your whole draft. Wherever you slipped into fuzzy filler like 'thing', 'stuff', 'critter', or 'dust', lock the real domain term back in—and check that any unfamiliar technical word gets a brief, natural definition the first time readers meet it.",
    transfer: {
      setting: "Earth science water-cycle article",
      prompt: "In Section 1 of a water-cycle article, a student defines 'evaporation' and 'condensation' clearly. In Section 3, the student writes: 'When the sky mist gets heavy inside the fluffy white clump, drops fall back down.' Which revision holds domain precision steady?",
      choices: [
        "When the airy fog gets really crowded inside the floating puff, wet bits drop down.",
        "When the invisible steam turns heavy inside the cloud thing, water splashes everywhere.",
        "When condensed water droplets grow too heavy to stay suspended in the cloud, precipitation falls back to Earth.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two drafts of a concluding paragraph for an explanation of how glaciers shape valleys. Which version maintains Grade 5 precision and consistent subject-area vocabulary?",
      choices: [
        "All in all, huge ice chunks slide down rocky hills and push big dirt piles sideways to leave scoop-shaped dips behind.",
        "Over thousands of years, slow-moving glaciers carve deep U-shaped valleys and leave behind ridges of rocky sediment called moraines, proving how steadily ice reshapes mountain landscapes.",
        "To sum up, frozen stuff moves slowly over land and makes really cool wide trails wherever winter snow sticks around.",
      ],
      correct: 1,
      rubric: {
        what: "maintaining precise language and consistent subject-area vocabulary with clear definitions across an entire informative piece",
        notYet: "Relies on vague general nouns ('stuff', 'thing', 'critter') or switches terms inconsistently for the same scientific or historical concept.",
        partly: "Uses accurate domain terms in the introduction and first section, but slips back into imprecise wording later in the piece.",
        yes: "Uses precise wording and consistent domain vocabulary from start to finish, smoothly defining technical terms where readers need support.",
      },
    },
  },

  "ccss.writing.5.w.2e": {
    materials: "Informative Closing Anchor Card (Echo Focus Without Copying Intro -> Synthesize Key Takeaways -> Leave Wider Meaning) and bridge-engineering draft",
    stimulus:
      "Informative Draft — How Suspension Bridges Carry Heavy Loads\n[Focus in Intro] Suspension bridges span wide waterways by transferring the weight of vehicles from a hanging roadway upward through steel cables and downward into massive concrete towers and anchorages.\n[Body Sections Summary] Section 1 explains how tall steel towers bear compression (squeezing force). Section 2 explains how thick braided main cables and vertical suspender ropes carry tension (pulling force) all the way to buried anchor blocks on shore.\n[Weak Draft Ending] In conclusion, the Golden Gate Bridge is painted bright orange-red, and millions of tourists love snapping postcards of it every summer.",
    teach:
      "An informative conclusion must grow directly out of the explanation you just delivered—not drift off into unrelated trivia! Look at the weak ending on 'How Suspension Bridges Carry Heavy Loads': the focus and both body sections explained how compression in towers and tension in cables carry heavy traffic safely across wide water, yet the weak ending suddenly veers off into bridge paint color and summer postcards. A purposeful informative closing ties straight back to the piece's central focus, synthesizes the core mechanism or takeaways already explained, and leaves the reader with a clear big-picture understanding of why those facts matter.",
    guided: {
      prompt: "Which revised concluding section best replaces the drifting postcard ending on 'How Suspension Bridges Carry Heavy Loads'?",
      choices: [
        "By balancing downward compression inside massive towers with tight tension along anchored steel cables, suspension bridges safely support thousands of daily commuters across channels too wide for ordinary piers.",
        "Therefore, every visitor to San Francisco should remember to bring a windbreaker and a camera when walking across a bridge.",
        "Suspension bridges are made of metal and concrete, and I hope you enjoyed learning lots of bridge facts today.",
      ],
      correct: 0,
      hint: "Pick the conclusion that directly gathers the core engineering explanation (towers + compression, cables + tension) back to the opening focus.",
    },
    practice: {
      prompt: "A writer finishes explaining how coral polyps build limestone reefs and how algae living inside coral provide food through photosynthesis. Which closing flaw should the writer avoid?",
      choices: [
        "Summarizing how the polyp-and-algae partnership builds an entire ocean habitat",
        "Connecting the limestone reef structure back to the opening focus on marine ecosystems",
        "Ending with two sentences about how scuba divers choose flippers and snorkel masks at a rental shop",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sample concluding statement for the bridge explanation to the quality judgment that fits it.",
      pairs: [
        ["'Together, compressed towers and tensioned cables let suspension spans cross wide bays safely.'", "Strong closing anchored to the explanation's focus"],
        ["'Bridges also look dramatic during Fourth of July fireworks displays.'", "Off-focus trivia unrelated to the explained forces"],
        ["'That concludes my five-paragraph report about suspension bridges.'", "Flat sign-off that summarizes nothing learned"],
        ["'Understanding how steel cables share load with shore anchorages explains why these slender spans stand firm in high winds.'", "Strong synthesis tying forces to real-world significance"],
      ],
    },
    check: {
      prompt: "How can a fifth-grade writer check whether an informative conclusion actually follows from the piece's explanation?",
      choices: [
        "Count whether the conclusion has more adjectives than the introduction",
        "Place the introduction's focus sentence and the conclusion side by side to confirm the closing synthesizes the exact key mechanisms explained in the body",
        "Verify that the conclusion introduces at least two brand-new subtopics never mentioned earlier",
      ],
      correct: 1,
    },
    reteach:
      "Think of an informative conclusion as zooming the camera back out at the end of a documentary. In the introduction, you zoomed IN on your focus (how towers and cables carry weight). In the body, you examined each piece up close (compression in towers, tension in braided cables). Now, in the closing, step back one pace and show the whole machine working together—reminding readers what the parts accomplish as a system, without wandering onto an unrelated tangent like bridge paint colors or gift shops.",
    transfer: {
      setting: "Social studies museum panel",
      prompt: "Your museum panel explains how ancient Roman aqueducts used gentle gravity slopes and arched stone bridges to supply clean spring water to distant cities. Which closing statement stays anchored to that explanation?",
      choices: [
        "Through careful downhill grading and sturdy stone arches, Roman engineers turned distant mountain springs into reliable gravity-fed water supplies that allowed ancient cities to thrive.",
        "Roman citizens also enjoyed attending chariot races and theater performances on festival afternoons.",
        "In conclusion, ancient stone arches are very old, and thank you for reading my panel.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate writes an informative piece focused on how owls hunt silently using fringed wing feathers and asymmetrical ear openings. Her draft ends: 'To conclude, snowy owls live in the Arctic and have white feathers.' Which revised conclusion corrects the focus mismatch?",
      choices: [
        "To conclude, owls belong to the bird family, and that ends my explanation.",
        "To conclude, snowy owls are prettier than horned owls, so everyone should study them in winter.",
        "Working together, sound-muffling wing fringes and offset ears allow owls to pinpoint and swoop down on prey in near-total silence.",
      ],
      correct: 2,
      rubric: {
        what: "writing an informative concluding statement or section explicitly tied to the piece's focus and explanation",
        notYet: "Ends with unrelated trivia, a generic sign-off ('That ends my report'), or an abrupt stop right after a single fact.",
        partly: "Mentions the broad topic in the closing, but does not tie directly back to the central focus and body takeaways.",
        yes: "Crafts a concluding statement or section that follows logically from the explained information, synthesizes key takeaways, and reinforces the piece's focus.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.writing.5.w.3": {
    materials: "Whole-Narrative Story Arc Board (Orientation -> Rising Events & Transitions -> Expanded Turning Point -> Resolution) and lantern-storm draft",
    stimulus:
      "Student Narrative — The Night the Transformers Buzzed\n[Orientation] When sleet snapped the oak branch behind our porch, every lamp in the house blinked black—right in the middle of my little brother Milo's bedtime chapter.\n[Middle] While Dad tested the hallway flashlight, I dug Grandma's brass camp lantern out of the pantry. \"I can't see the map in the book!\" Milo whimpered, clutching his quilt. I struck the lantern's battery dial, and a warm amber ring flooded the rug. Pulling two quilts into a tent between the armchairs, I held the lantern steady and read the dragon chapter in my deepest booming voice while sleet ticked like gravel against the glass.\n[Resolution] By the time the refrigerator hummed back to life an hour later, Milo was already breathing softly beneath the blanket roof, and I realized the blackout had turned an ordinary Tuesday into our favorite reading fort.",
    teach:
      "A complete Grade 5 narrative weaves five craft choices into one seamless experience: a clear orientation (situation, narrator, and characters), deliberate pacing that slows down at the heart of the scene, smooth time transitions ('When sleet snapped...', 'While Dad tested...', 'By the time...'), concrete sensory details ('warm amber ring', 'sleet ticked like gravel'), and a resolution growing directly from the events. Notice how 'The Night the Transformers Buzzed' does not summarize the evening in three flat sentences or spend two pages describing dinner beforehand—it balances setup, dialogue, action, sensory atmosphere, and closing reflection so the whole story holds together.",
    guided: {
      prompt: "Read 'The Night the Transformers Buzzed'. Which craft combination best explains why this short narrative holds together cleanly from opening to ending?",
      choices: [
        "It opens with a detailed biography of the oak tree and ends before the blackout ever starts",
        "Its orientation launches the blackout problem immediately, transitions guide each moment smoothly, dialogue and sensory details build the blanket-fort scene, and the closing reflects on what changed",
        "It avoids all dialogue and sensory details so the narrator can list five encyclopedia facts about electricity",
      ],
      correct: 1,
      hint: "Trace how orientation, pacing, transitions, concrete details, and resolution all reinforce the same story arc.",
    },
    practice: {
      prompt: "Suppose a writer drafting a personal narrative about rescuing a lost kite spends two whole pages describing eating cereal and tying sneakers at home, then covers finding the kite in one hurried sentence ('We spotted it on a fence and went home'). Which whole-narrative revision balances the story best?",
      choices: [
        "Compress the routine morning breakfast into one brief transition line and expand the actual kite search with dialogue, sensory details, and a clear reaction",
        "Add a third page describing every cereal brand in the pantry so the morning feels even longer",
        "Remove the kite from the ending so the entire narrative stays inside the kitchen",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each line from 'The Night the Transformers Buzzed' to the narrative craft element it contributes.",
      pairs: [
        ["'When sleet snapped the oak branch, every lamp blinked black during Milo's chapter.'", "Orientation establishing situation and characters"],
        ["'\"I can't see the map in the book!\" Milo whimpered, clutching his quilt.'", "Dialogue and character response"],
        ["'sleet ticked like gravel against the glass'", "Precise sensory detail building mood"],
        ["'By the time the refrigerator hummed back to life an hour later'", "Clause-level time transition"],
      ],
    },
    check: {
      prompt: "Which checklist best evaluates whether a complete Grade 5 narrative succeeds as a whole piece?",
      choices: [
        "Does the story avoid all character feelings and use bulleted headings for every paragraph?",
        "Does the narrator switch into a brand-new setting in every paragraph without transitions?",
        "Do the orientation, paced scene development, clear sequence transitions, concrete details, and earned resolution work together as one coherent arc?",
      ],
      correct: 2,
    },
    reteach:
      "Think of composing a full narrative like directing a five-minute short film. First, set the opening shot so viewers know who is there and what just happened (orientation). Next, move briskly past boring hallways (transitions) so you can linger on the meaningful scene with spoken words, expressions, and sharp sights and sounds (pacing + sensory detail). Finally, land on an ending image that answers what started in frame one (resolution). When every scene earns its screen time, the whole story feels alive.",
    transfer: {
      setting: "Class anthology workshop",
      prompt: "A classmate plans a story about learning to steer a wooden rowboat with her grandfather. Which scene-by-scene plan best balances development and pacing across the whole narrative?",
      choices: [
        "Spend three long paragraphs detailing the drive to the boathouse, mention rowing in one short sentence, and close with an evening picnic",
        "Orient readers on the misty dock, trace two crooked turns with clear transitions, expand her grandfather's coaching dialogue, and close as she docks solo",
        "Build a factual reference table comparing cedar, pine, and fiberglass hull weights without introducing any characters, dialogue, or story events",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this peer draft note: 'My orientation introduces Elena and her missing orchestra folder five minutes before the concert. Next, I use time transitions to track her search backstage, expand the tense conversation with the stagehand using vivid sensory details, and resolve the scene when she discovers the folder tucked inside the tuba case and takes her bow.' What does this plan demonstrate?",
      choices: [
        "A coherent whole-narrative design where orientation, paced development, transitions, concrete details, and resolution reinforce one unified arc",
        "A persuasive essay outline that needs two graphs and a bibliography before drafting",
        "An unfocused draft that omits any central problem or resolution",
      ],
      correct: 0,
      rubric: {
        what: "composing a complete real or imagined Grade 5 narrative with coordinated orientation, pacing, transitions, sensory details, and resolution",
        notYet: "Recounts events as a flat chronological list ('Then we... Then we...') with undeveloped scenes or an abrupt ending.",
        partly: "Establishes characters and uses descriptive details in places, but shows uneven pacing or a rushed conclusion.",
        yes: "Composes a cohesive narrative whose orientation, paced scenes, sequence transitions, vivid details, and earned ending hold together smoothly.",
      },
    },
  },

  "ccss.writing.5.w.3a": {
    materials: "Opening-to-Arc Alignment Checklist (Situation Set Up? Narrator/Characters Introduced? Key Props/Stakes Planted?) and clockmaker draft",
    stimulus:
      "Story Outline & Draft Opening — The Missing Mainspring\n[Later Events Planned in Middle & End]\n- Middle: Apprentice Theo and master clockmaker Mr. Vance must repair the town hall clock before the noon bell chimes, or the autumn festival parade cannot begin.\n- Climax: Theo remembers his pocket magnet and fishes the tiny steel mainspring out from beneath the cracked oak floorboards.\n[Flawed Draft Opening]\nOne Tuesday morning, I walked down Main Street looking at bakery pies. Later I went inside a shop and saw an old man. Something tiny fell on the floor, and suddenly everybody got stressed about a parade.",
    teach:
      "A strong Grade 5 story orientation does not just announce a day of the week—it sets up the situation, narrator, key characters, and stakes so EVERY later event has a natural place to stand. Compare the Flawed Draft Opening of 'The Missing Mainspring' with its planned middle and climax: the flawed opening wastes words on bakery pies, never names Theo or Mr. Vance, never mentions the town hall clock or the noon parade deadline, and never plants the pocket magnet or the cracked oak floorboards! Auditing your opening against your later scenes guarantees that nothing important pops out of thin air halfway through the story.",
    guided: {
      prompt: "Check the Flawed Draft Opening of 'The Missing Mainspring' against the planned later events. Which revised opening sets the stage properly for the whole arc?",
      choices: [
        "On Tuesday morning I woke up early, brushed my teeth thoroughly, ate buttered toast, and strolled past three cheerful brick shops along Main Street.",
        "Mechanical tower clocks contain dozens of interlocking brass gears, and many historic town halls use heavy bronze bells to chime the hour at noon.",
        "Forty minutes before the noon parade, I unlocked Mr. Vance's clock shop, pocket magnet clicking against my palm over the cracked oak floorboards.",
      ],
      correct: 2,
      hint: "Look for the opening that introduces the narrator, Mr. Vance's clock shop, the noon parade deadline, and subtle setup for the floorboards and magnet.",
    },
    practice: {
      prompt: "In the later climax of 'The Missing Mainspring', Theo rescues the steel spring from beneath the cracked floorboards using his pocket magnet. Why is mentioning the magnet naturally in the opening (or early setup) far better than revealing it for the first time in the final paragraph?",
      choices: [
        "Because every fifth-grade fictional story is required to feature a magnet in paragraph one",
        "Because planting key character details and setting elements early makes the later solution feel earned and believable rather than accidental",
        "Because mentioning a magnet makes the narrator sound like a science textbook",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each later plot twist in a Grade 5 story to the setup detail the orientation should plant early so events unfold naturally.",
      pairs: [
        ["Climax: A character unlocks a jammed lighthouse door with a bent brass pin.", "Show the brass hair-pin or toolkit in the character's coat pocket early"],
        ["Middle: Two sisters argue about taking the steep cliff shortcut.", "Introduce both sisters and their contrasting cautious vs. bold habits up front"],
        ["Ending: The rainstorm ruins the outdoor science display.", "Mention the thickening dark clouds and uncovered poster boards in the opening"],
        ["Climax: The puppy answers only to a quiet two-note whistle.", "Establish the family's special whistle signal when introducing the puppy"],
      ],
    },
    check: {
      prompt: "A student drafts a story where the narrator's older cousin Leo suddenly arrives on page 2 to steer a sailboat out of a squall—even though the opening never mentioned Leo, a boat, or even being near water. What exact orientation repair fixes this story?",
      choices: [
        "Revise the opening to introduce the narrator, Cousin Leo, and their afternoon sailing outing on the bay before the squall builds",
        "Keep the opening untouched and add a footnote explaining who Leo is at the bottom of page 2",
        "Delete the sailboat storm from page 2 and end the story on page 1",
      ],
      correct: 0,
    },
    reteach:
      "After drafting a story, run a quick 'Reverse Check' from the ending back to paragraph one. Make a short list of every person, setting feature, deadline, or key prop that matters in your climax. Then reread your opening paragraph and check each item off: Did readers meet the narrator and main characters clearly? Do they know the starting situation and what is at stake? Did the setting plant what later events depend on? Fixing any missing setup in the opening makes the entire plot click into place.",
    transfer: {
      setting: "Creative writing peer conference",
      prompt: "Your partner's story climax happens when narrator Priya uses her fluent Spanish to guide a lost tourist back to the harbor ferry before the 5:00 p.m. boat departs. Right now, her opening only says, 'Saturday was warm and sunny at the pier.' Which orientation revision best sets up the whole arc?",
      choices: [
        "Saturday was warm and sunny at the pier, and seagulls circled overhead near the snack booth.",
        "Ferries carry passengers across harbors on regular schedules throughout the summer tourist season.",
        "As the 4:30 warning horn echoed across the pier, Priya practiced Spanish vocabulary flashcards with her grandmother while watching crowds stream toward the final harbor ferry.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer plans a mystery where fifth-grade sleuth Owen notices muddy red clay footprints leading from the greenhouse to the tool shed, proving who moved the prize pumpkin before Saturday's fair. Which draft opening best satisfies the Grade 5 narrative orientation standard?",
      choices: [
        "I have a fifth-grade friend named Owen who enjoys solving tricky mystery puzzles and often visits local orchards and pumpkin farms every October.",
        "On the misty morning before the fair, Owen stepped across the red-clay greenhouse floor to find an empty dirt ring where our prize pumpkin had sat.",
        "Giant competition pumpkins grow along sprawling green vines and depend on fertile soil, steady rainfall, and warm autumn sunshine to ripen fully.",
      ],
      correct: 1,
      rubric: {
        what: "orienting the reader by setting up a clear situation, narrator/characters, and natural foundation for the story's later events",
        notYet: "Opens with generic weather or routine actions that omit key characters, setting details, or stakes needed later in the story.",
        partly: "Introduces the narrator and setting cleanly, but leaves out one critical character or plot condition that appears abruptly later.",
        yes: "Establishes situation, narrator, characters, and essential setting details so every subsequent event unfolds naturally and believably.",
      },
    },
  },

  "ccss.writing.5.w.3b": {
    materials: "Pacing Remote Control Card (Fast-Forward Summary for Minor Transitions | Slow-Motion Dialogue & Action for Turning Points) and recital draft",
    stimulus:
      "Narrative Draft — Backstage at the Spring Recital\n[Draft Version — Even, Flat Pacing]\nAt 6:00 p.m. we parked the car, walked down the sidewalk, hung up our coats, sat in row four, and listened to six piano pieces. Then I walked backstage for my cello solo. My A-string snapped right before my name was called. My teacher lent me her spare cello and I went out and played fine.\n\n[Revised Turning-Point Moment — Slowed Down]\n*Ping!* My cello's A-string whipped loose with a sharp metallic lash just as Principal Shaw stepped toward the microphone. My palms went icy. \"Don't panic—take mine,\" whispered Ms. Gomez, sliding her warm spruce cello into my hands. \"Same tuning, slightly narrower neck. Breathe once, then walk out.\" Taking one slow breath, I gripped the borrowed bow as my name echoed through the hall.",
    teach:
      "Pacing is the art of controlling story speed on purpose: compress ordinary bridge events into a brisk sentence or two, and slow the camera way down at the turning point with dialogue, physical reactions, and concrete description. Compare the two versions of 'Backstage at the Spring Recital'. The flat draft spends an entire long sentence on parking the car and hanging up coats, then zooms past the snapped cello string in thirteen bland words! The revised turning point pauses right inside that high-stakes instant—capturing the sharp *Ping!*, icy palms, Ms. Gomez's urgent whispered coaching, and the narrator's steadying breath.",
    guided: {
      prompt: "Compare the two versions of 'Backstage at the Spring Recital'. How does the revised turning point use dialogue, description, and pacing to improve the scene?",
      choices: [
        "It slows down the decisive moment of the snapped string using sharp sound, physical reaction, and coaching dialogue so readers experience the tension firsthand",
        "It speeds up the recital even faster by deleting Ms. Gomez and the snapped string completely",
        "It adds five new paragraphs describing where the family parked the car outside the auditorium",
      ],
      correct: 0,
      hint: "Look at WHICH moment got stretched into rich dialogue and sensory action versus WHICH routine moment should stay brief.",
    },
    practice: {
      prompt: "In the same recital story, what is the best pacing choice for the routine events BEFORE going backstage (parking, hanging coats, and waiting through six piano songs)?",
      choices: [
        "Write one full page describing the exact coat-rack numbers and every note of all six piano songs",
        "Delete the concert hall setting completely so the reader never knows where the narrator is",
        "Compress the waiting period into a crisp summary sentence ('After an hour of brisk piano solos, my turn finally arrived') to save space for the backstage crisis",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each narrative moment into whether a Grade 5 writer should expand it in slow motion or compress it with a brief summary transition.",
      pairs: [
        ["The exact instant a homemade boat leaks halfway across the pond race", "Slow down with dialogue, sensory detail, and character response"],
        ["Riding the bus forty minutes to the pond with nothing unusual happening", "Compress into a brief one-line time summary"],
        ["Two teammates realizing they misread the treasure-hunt clue at sunset", "Slow down with dialogue, sensory detail, and character response"],
        ["Packing sandwiches and putting on sunscreen the night before", "Compress into a brief one-line time summary"],
      ],
    },
    check: {
      prompt: "Read this flat line from a student draft: 'When the thunderstorm hit our campsite, everyone got nervous and hurried to save the tent.' Which revision develops the moment through character response and dialogue rather than telling?",
      choices: [
        "Every camper felt remarkably anxious and hurried around the muddy campsite while the loud afternoon thunderstorm rattled overhead.",
        "\"Grab the west stake!\" Dad yelled over the thunder as I dove onto the flapping tarp and hammered the peg back into wet pine needles.",
        "Summer thunderstorms typically develop whenever warm humid surface air rises rapidly into cooler atmospheric layers high above the valley.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine holding a video remote with two buttons: FAST-FORWARD and SLOW-MOTION. Press FAST-FORWARD over ordinary travel, waiting, or routine chores ('Two rainy hours later, we reached the summit trailhead'). Press SLOW-MOTION the instant a problem strikes or a character makes a tough choice: stretch five real-life seconds into a rich paragraph using spoken dialogue, body language ('my palms went icy', 'clutching the bow'), and sensory specifics. Changing rhythm on purpose keeps readers leaning forward.",
    transfer: {
      setting: "Personal narrative revision",
      prompt: "You are revising a story about baking sourdough bread with your uncle. Your draft rushes past the moment the dough collapses on the counter: 'Then the dough fell flat and we fixed it.' Which slow-motion revision best develops that turning point?",
      choices: [
        "My breath caught as the domed loaf sighed and slumped across the floured board. \"Hey, don't look so defeated,\" Uncle Theo grinned, dusting my wrist with rye flour. \"Flatten it once more—we're turning a mistake into crisp rosemary focaccia.\"",
        "Then the dough fell flat on the wooden counter, which made both of us feel pretty disappointed for a minute before we fixed it nicely.",
        "First we drove to the grocery store, bought flour in aisle four, paid the cashier, and walked back to the parking lot.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A writer edits a rescue story in two moves: (1) shrinking three paragraphs about driving to the animal shelter into one sentence ('After a quiet twenty-minute drive, we stepped into the echoing kennel hallway'), and (2) expanding the shy dog's first step forward with soft whispered dialogue and gentle body cues. What narrative skill does this pair of edits demonstrate?",
      choices: [
        "Removing all setting clues so readers imagine their own location",
        "Switching the piece from a narrative story into a formal book report",
        "Purposeful pacing—compressing minor transitions while expanding the emotional turning point through dialogue and character response",
      ],
      correct: 2,
      rubric: {
        what: "developing narrative events purposefully with dialogue, description, character responses, and intentional pacing",
        notYet: "Gives equal flat summary space to routine travel and key turning points, relying on 'telling' statements rather than scene craft.",
        partly: "Adds dialogue or description to one moment, but still drags out minor setup or rushes the climax.",
        yes: "Controls story rhythm purposefully—compressing minor transitions and slowing key turning points down with dialogue, sensory description, and character responses.",
      },
    },
  },

  "ccss.writing.5.w.3c": {
    materials: "Time-Steering Transition Strip (Single Words | Prepositional Phrases | Whole Clauses for Jumps & Overlaps) and tide-pool draft",
    stimulus:
      "Adventure Draft — Racing the Incoming Tide\n(1) At low tide, Mateo and I hopped across barnacle-crusted boulders to inspect a bright purple sea star. (2) While I sketched its five spiny arms in my waterproof notebook, Mateo noticed foam creeping into the narrow channel behind our rock. (3) Within minutes, cold turquoise swells surged over the stepping-stones we had crossed earlier. (4) By the time we scrambled onto the higher granite ledge, the tide pool below had vanished completely beneath white surf.",
    teach:
      "Fifth-grade storytellers steer time far beyond repetitive words like 'First', 'Next', and 'Then'. By combining single transition words, prepositional time phrases ('At low tide', 'Within minutes'), and full transitional clauses ('While I sketched its five spiny arms...', 'By the time we scrambled onto the higher granite ledge...'), you can show simultaneous action, gradual buildup, or sudden jumps across hours or days effortlessly. Notice how 'Racing the Incoming Tide' uses 'While...' to overlap two simultaneous moments—sketching and spotting rising foam—and 'By the time...' to show how quickly the ocean swallowed the rock behind them.",
    guided: {
      prompt: "Look at Sentence 2 of 'Racing the Incoming Tide': 'While I sketched its five spiny arms in my waterproof notebook, Mateo noticed foam creeping into the narrow channel behind our rock.' What exact time relationship does the transitional clause 'While I sketched...' manage?",
      choices: [
        "It jumps three full days ahead into the following weekend",
        "It shows two events happening at the exact same time—the narrator sketching while Mateo spots the incoming tide",
        "It steps backward into a childhood memory from five years earlier",
      ],
      correct: 1,
      hint: "Think about whether sketching and spotting the foam happen one after another or overlapping at the same moment.",
    },
    practice: {
      prompt: "A writer wants to bridge a clean two-week time jump between planting pumpkin seeds in May and discovering sprouting leaves after a rainstorm—without writing 'Then two weeks later.' Which clause-level transition handles that jump smoothly?",
      choices: [
        "Long after the May planting had faded from our minds, a warm June downpour coaxed two broad green leaves through the crusted soil.",
        "Then we waited. Then days passed. Then leaves grew.",
        "Meanwhile, right at that exact same second, pumpkins turned bright orange.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative transition to the exact time shift or overlap it communicates.",
      pairs: [
        ["'While the rest of the cabin slept beneath wool blankets,'", "Overlapping simultaneous actions (clause)"],
        ["'Three winters after the bridge washed out,'", "Long forward jump across years (phrase)"],
        ["'Before the umpire could even raise his arm,'", "Split-second sequence showing immediate speed (clause)"],
        ["'At first light,'", "Pinpointing a specific starting time of day (phrase)"],
      ],
    },
    check: {
      prompt: "Read this choppy sequence: 'Then we packed the sled. Then we climbed Cedar Hill. Then the snow started falling harder.' Which revision uses varied phrase and clause transitions to steer the event order naturally?",
      choices: [
        "First we packed the sled. Second we climbed Cedar Hill. Third the snow started falling harder.",
        "And we packed the sled, and we climbed Cedar Hill, and the snow started falling harder.",
        "As soon as we strapped our mittens to the sled, we trudged up Cedar Hill; halfway to the crest, thick snow began swirling across the pines.",
      ],
      correct: 2,
    },
    reteach:
      "When you check your story's transitions, hunt down chains of 'Then... Then... Then...' and replace them with precision time-steering tools matched to the real gap on the clock. Two things happening at once? Start with a 'While...' or 'As...' clause. One thing finishing right as another begins? Try 'The moment...' or 'By the time...'. Skipping cleanly across hours, days, or seasons? Use a vivid phrase like 'Two frosty mornings later,' or 'Long after the crowd had cleared,'. Readers never lose their footing when you steer time with clauses and phrases.",
    transfer: {
      setting: "Historical fiction chapter",
      prompt: "In a historical story about a 1900 lighthouse family, you need to show that the young keeper polished the brass lamp AT THE SAME TIME her brother checked the rain-slicked steps outside. Which transitional clause conveys that overlap cleanly?",
      choices: [
        "Two summers later, she polished the brass lamp and her brother checked the steps.",
        "While she buffed streaks off the brass lamp glass inside the lantern room, her brother tested every slick iron step along the catwalk outside.",
        "Finally, after morning arrived, she polished the lamp and then later he walked downstairs.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this short narrative bridge: 'Minutes after the starting whistle echoed down the creek, our cardboard kayak listed sharply to port; meanwhile, Team Four's duct-tape raft was already spinning in lazy circles behind us.' What makes these two transitions effective?",
      choices: [
        "The opening time phrase ('Minutes after the whistle') marks immediate sequence, while 'meanwhile' signals a simultaneous event across the creek",
        "Both transitions clearly indicate to readers that the cardboard-kayak race had already finished three weeks earlier on a different river",
        "The two transitions intentionally avoid showing any time order among the starting whistle, the tilting kayak, and the spinning duct-tape raft",
      ],
      correct: 0,
      rubric: {
        what: "managing narrative event order, overlaps, and time jumps smoothly using varied transitional words, phrases, and clauses",
        notYet: "Relies on repetitive 'then/next' chains or jumps abruptly across time without signaling gaps or overlaps.",
        partly: "Uses accurate time phrases for straightforward sequence, with limited use of clauses for simultaneous events or longer jumps.",
        yes: "Manages narrative sequence, simultaneous actions, and time jumps smoothly with varied transitional words, phrases, and whole clauses.",
      },
    },
  },

  "ccss.writing.5.w.3d": {
    materials: "Precision & Mood Filter Card (Concrete Word Upgrade | Mood-Matched Sensory Detail | Cut Clutter Check) and market scene draft",
    stimulus:
      "Narrative Draft — Rain at the Saturday Farmers' Market\n[Scene Goal: Create a bustling, cozy, hurried mood as a sudden shower hits]\n(1) Fat warm raindrops spattered across canvas tent roofs, sending up the sweet smell of roasted corn and damp basil. (2) Vendors yanked clear plastic tarps over crates of speckled peaches while brass coins clinked rapidly inside tin cash boxes. (3) The market parking lot was originally paved by the county road department in 1998 using standard gray gravel mix. (4) Under our striped awning, Grandma pressed a paper cup of steaming spiced cider into my chilled fingers.",
    teach:
      "Concrete words and sensory details earn their place in a Grade 5 narrative ONLY when they sharpen the exact picture AND serve the mood of the moment. Look at 'Rain at the Saturday Farmers' Market': Sentences 1, 2, and 4 trade vague words ('nice smell', 'food', 'hot drink') for vivid concrete images—'roasted corn and damp basil', 'speckled peaches', 'brass coins clinked', 'steaming spiced cider into my chilled fingers'—all reinforcing a cozy, bustling rainy mood. By contrast, Sentence 3 ('The market parking lot was originally paved by the county road department in 1998...') is dry civic clutter that snaps readers straight out of the rain shower. Strong writers both choose sharp details AND cut distracting ones.",
    guided: {
      prompt: "Which sentence in 'Rain at the Saturday Farmers' Market' distracts from the cozy, bustling storm mood and should be cut during revision?",
      choices: [
        "Sentence 1, because mentioning basil and corn creates smell details",
        "Sentence 4, because steaming cider does not fit a rainy morning",
        "Sentence 3, because the 1998 county paving history breaks the sensory atmosphere and adds nothing to the moment",
      ],
      correct: 2,
      hint: "Look for the sentence that reads like a dry road-department report instead of immersing the reader in the rainy market.",
    },
    practice: {
      prompt: "A writer wants to revise this vague sentence in a spooky attic scene: 'I walked across the old floor and saw a weird thing near the wall.' Which concrete, mood-matched replacement conveys the suspenseful feeling best?",
      choices: [
        "I walked nicely across the neat brown floor and noticed a fun colorful toy near the shiny painted wall.",
        "Loose pine boards groaned beneath my sneakers as a tall shadow—a dusty dressmaker's frame draped in cobwebs—loomed beside the brick chimney.",
        "Attic floors are generally constructed above ceiling joists using wooden planks.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each descriptive detail to the exact narrative mood it strengthens—or flag it as distracting clutter to cut.",
      pairs: [
        ["'Crisp autumn leaves crunched beneath marching drums along Main Street.'", "Festive, energetic parade mood"],
        ["'A single faucet dripped slowly in the empty, echoing hallway.'", "Quiet, eerie suspense mood"],
        ["'Warm cinnamon rolls puffed steam across Grandma's sun-striped kitchen table.'", "Cozy, welcoming family mood"],
        ["'My cousin's backpack cost $24.99 plus sales tax at a discount mall.'", "Distracting clutter to cut from an emotional scene"],
      ],
    },
    check: {
      prompt: "Compare two descriptions of a runner crossing the finish line: (A) 'She moved really nicely past the pole and looked happy.' vs. (B) 'Chest heaving, Maya lunged through the white finish tape and flung both dusty arms toward the bleacher cheers.' Why does B convey the experience far more precisely?",
      choices: [
        "Because B uses vivid concrete actions and sensory cues ('chest heaving', 'lunged', 'bleacher cheers') instead of vague adjectives",
        "Because B intentionally leaves out the runner's first name and avoids telling readers whether the race happened indoors or outdoors",
        "Because B relies on short, familiar everyday modifiers like 'really nicely' and 'happy' so readers can guess their own setting details",
      ],
      correct: 0,
    },
    reteach:
      "Every detail in a scene pays rent—either it helps the reader see, hear, smell, feel, or sense the mood of THIS exact moment, or it needs to move out. Try the two-step 'Zoom & Trim' check on any narrative paragraph. Step 1 (Zoom): underline vague words like 'thing', 'stuff', 'walked', 'nice', or 'bad' and swap in concrete nouns and active verbs ('speckled peaches', 'yanked tarps', 'boards groaned'). Step 2 (Trim): cross out any random fact—even a true one, like when a parking lot was paved—that pulls attention away from the feeling you want readers to share.",
    transfer: {
      setting: "Nature camp journal",
      prompt: "You are polishing a peaceful dawn-canoeing scene. Which added sensory sentence earns its place and matches the quiet sunrise mood?",
      choices: [
        "Our aluminum canoe was manufactured in Minnesota and holds up to six hundred pounds of gear.",
        "Bright neon party horns blared loudly while clowns tossed confetti onto the dock.",
        "Pale silver mist curled off the glassy pond as my cedar paddle dipped without a splash, leaving slow ripples behind the stern.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A fifth grader cuts the sentence 'My blue jacket has three zippers and was on sale last October' from the climax of her story about spotting a red fox in winter woods, replacing it with 'Frost tickled my eyelashes as the fox froze, its russet tail hovering inches above the crusted snow.' Why is this edit a strong craft choice?",
      choices: [
        "Because clothing words should never appear anywhere in Grade 5 fiction",
        "Because it removes an off-mood shopping detail and replaces it with concrete visual and physical sensations tuned to quiet winter wonder",
        "Because cutting shopping details makes every story automatically switch to present tense",
      ],
      correct: 1,
      rubric: {
        what: "conveying narrative experiences precisely with concrete words and mood-matched sensory details while cutting distracting clutter",
        notYet: "Relies on vague generalities ('nice', 'bad', 'stuff') or crowds scenes with unrelated details that disrupt the mood.",
        partly: "Adds concrete sensory details in places, but retains one or two off-mood or distracting facts.",
        yes: "Selects precise concrete words and sensory details matched to the scene's mood and purposefully cuts distracting details with clear reasoning.",
      },
    },
  },

  "ccss.writing.5.w.3e": {
    materials: "Opening-to-Resolution Mirror Card (What Problem/Question Opened? -> What Changed? -> How Does the Closing Answer It?) and Little Free Library draft",
    stimulus:
      "Narrative Draft — The Crooked Cedar Door\n[Opening] After October's windstorm tore the latch off our corner Little Free Library and scattered soggy paperbacks down Maple Lane, Mrs. Osei sighed, \"Looks like our block's reading box has seen its last chapter.\" Determined to prove her wrong, I collected the damp books in a laundry basket and dragged my dad's hand plane out to the garage.\n[Middle Summary] Over two weekends, the narrator and two neighbors sand swollen pine shelves, screw on a brass storm latch, and dry or replace every ruined novel.\n[Weak Draft Ending] And then I went home, ate spaghetti with garlic bread, and watched a funny movie before bed. The end!",
    teach:
      "A satisfying narrative conclusion follows naturally from the exact events you narrated and resolves what the opening set in motion. Trace the line in 'The Crooked Cedar Door': the opening launched a concrete problem and emotional doubt—Mrs. Osei fearing the storm ended the block's Little Free Library—and the middle showed the narrator's hands-on repair effort. Ending with spaghetti and a movie snaps that thread! An earned resolution returns to the corner library, lets the reader see the repaired brass latch and dry shelves in action, and answers Mrs. Osei's opening doubt with a changed moment or reflection.",
    guided: {
      prompt: "Which revised ending best resolves what the opening of 'The Crooked Cedar Door' set in motion?",
      choices: [
        "On Sunday morning, Mrs. Osei tested the shiny brass latch, slipped a crisp mystery novel onto the fresh pine shelf, and smiled: \"Turns out our little library just started a brand-new chapter.\"",
        "Afterward, we walked past the grocery store and saw a big delivery truck unloading crates of apples.",
        "Then I woke up and realized the windstorm, the broken library box, and my neighbors had all been just a wild dream!",
      ],
      correct: 0,
      hint: "Look for the closing that directly answers Mrs. Osei's opening worry and shows the fruit of the characters' repair work.",
    },
    practice: {
      prompt: "Why does ending a realistic problem-solving story with 'Then I woke up and it was all just a dream!' fail the Grade 5 narrative-resolution standard?",
      choices: [
        "Because characters in fifth-grade stories are not allowed to sleep at night",
        "Because dream endings must always be written in future perfect tense",
        "Because erasing the events as a dream refuses to resolve the conflict and undoes the character's actual growth and choices",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each story opening problem to the concluding moment that genuinely resolves what the story set in motion.",
      pairs: [
        ["Opening: Nervous about speaking at the town science showcase", "Closing: Finishing the final Q&A with steady breath and answering a visitor's curious question"],
        ["Opening: Two siblings refuse to share the backyard telescope", "Closing: Taking turns sketching Saturn's rings together in one shared notebook"],
        ["Opening: A stray hound refuses to step inside the warm porch during sleet", "Closing: The hound cautiously curls onto the woven rug beside the narrator's boots"],
        ["Opening: Losing the grandfather's brass compass along the ridge trail", "Closing: Spotting its glint beside the mossy footbridge and tucking it safely inside the zipped pocket"],
      ],
    },
    check: {
      prompt: "How can a fifth-grade author verify that a drafted story ending truly fits the piece?",
      choices: [
        "Check that the ending finishes with the exact words 'The End' in bold capital letters",
        "Draw a direct line from the opening problem and key middle events to the closing scene, confirming that the ending answers the tension without feeling abrupt or disconnected",
        "Make sure the ending introduces a brand-new character who never appeared earlier",
      ],
      correct: 1,
    },
    reteach:
      "Check your story ending with the 'Echo Test'. Put your opening paragraph and your final paragraph side by side. What tension, wish, worry, or challenge did the opening put in motion? Notice how in 'The Crooked Cedar Door', Mrs. Osei worried the library had reached 'its last chapter'. A strong resolution echoes that exact thread after the characters' hard work—showing how the problem resolved or how the narrator changed—so readers close the page feeling that every scene led straight to this earned landing.",
    transfer: {
      setting: "Realistic fiction revision",
      prompt: "Your story opens with fifth grader Devon doubting he can keep pace on his first five-mile charity bike ride when his chain slips at Mile 1. After he pauses, fixes the chain calmly, and pedals steadily up the final hill, which ending resolves the arc best?",
      choices: [
        "Crossing the chalk finish line with grease still smudged across his thumb, Devon grinned at his handlebars—the setback at Mile 1 had proved he could handle the road himself.",
        "Later that evening, Devon played three rounds of checkers with his younger sister in the den.",
        "Bicycles were first invented in Europe in the nineteenth century and have two spoked wheels.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A story begins with Maya dreading her move to a quiet new apartment above a bakery because she misses her old noisy cul-de-sac. In the middle, she helps the downstairs baker label fresh sourdough loaves and meets Leo, a neighbor boy who trades graphic novels with her on the back stairs. Which ending completes the line from opening to closing?",
      choices: [
        "Later that Tuesday afternoon, the downstairs bakery locked its wooden doors early because the ovens ran out of toasted sesame seeds for rolls.",
        "Maya taped her moving cartons shut all over again and decided never to unpack her brass bedroom lamp or walk down to the street corner.",
        "Climbing the stairs with Leo's comic tucked under her arm and warm rye scent rising below, Maya realized her quiet apartment held new voices.",
      ],
      correct: 2,
      rubric: {
        what: "ending a narrative with a conclusion that follows from narrated experiences and resolves what the opening set in motion",
        notYet: "Stops abruptly after the climax, shifts to unrelated bedtime routines, or erases the plot with a 'just a dream' twist.",
        partly: "Wraps up the final action cleanly, but does not fully reflect back on the opening tension or character change.",
        yes: "Crafts an earned conclusion that grows logically out of the narrated events and clearly resolves the situation opened at the start.",
      },
    },
  },

  // =========================================================================
  // REVISION (remaining 3 skills: w.4, w.5, w.6)
  // =========================================================================

  "ccss.writing.5.w.4": {
    materials: "Audience-Purpose-Organization Alignment Grid (Task | Purpose | Audience | Consistent Tone & Structure Across Paragraphs) and park-board draft",
    stimulus:
      "Multi-Paragraph Proposal Draft — Add Pollinator Signs Along Willow Path\n[Audience: City Park Board | Purpose: Request funding for three weatherproof educational trail signs]\n[Paragraph 1] Members of the Park Board, Willow Path already welcomes hundreds of weekend walkers, yet few visitors recognize the native goldenrod and asters planted along its banks. Installing three clear educational signs would help residents protect these vital pollinator habitats.\n[Paragraph 2] First, brief illustrated plaques identify native plants so dog walkers and cyclists avoid trampling fragile beds. Second, QR codes on each plaque can link families to seasonal wildlife checklists maintained by our school's science club.\n[Paragraph 3 — Tone & Organization Slip] OMG you guys, bees are literally SO awesome and my cousin got stung once at camp which hurt super bad, anyway please buy the signs lol!!",
    teach:
      "Clear, coherent Grade 5 writing sustains its organization, development, and audience-fitted tone across EVERY paragraph—not just paragraph one. Look at the multi-paragraph proposal to the City Park Board: Paragraphs 1 and 2 establish a clear civic purpose, organize practical benefits cleanly, and speak in a respectful formal register suited to adult board members. Then Paragraph 3 collapses completely—dropping into text-message slang ('OMG', 'lol!!') and wandering onto a personal bee-sting anecdote that undermines the proposal. Coherent longer pieces check every paragraph against the exact same task, purpose, and audience.",
    guided: {
      prompt: "Look at Paragraph 3 of the City Park Board proposal. Which replacement paragraph sustains the organization, purpose, and respectful formal tone established in Paragraphs 1 and 2?",
      choices: [
        "Seriously though, backyard bugs are totally epic and our whole fifth-grade class would be mega excited if the board bought those cool signs soon!",
        "Our science club can partner with rangers to draft text and keep plaque costs near $180. Thank you for considering this modest upgrade to Willow Path.",
        "Last July my scout troop hiked all the way up Pine Mountain, roasted marshmallows beside a creek, and watched bright shooting stars after dark.",
      ],
      correct: 1,
      hint: "Look for a closing paragraph that keeps the civic purpose, adds practical follow-through, and matches the formal Park Board tone.",
    },
    practice: {
      prompt: "Suppose the SAME science club now writes a short hallway flyer inviting third- and fourth-grade peers to join Saturday's pollinator planting morning. How should the organization and tone change from the Park Board proposal to fit this new task and audience?",
      choices: [
        "Shift to an upbeat, welcoming peer tone with scannable details (Who, When, Where, What to Bring) while keeping every detail clear and well organized",
        "Keep the exact same dense municipal budget language and formal board salutation so younger kids feel confused",
        "Remove the date, time, and location from the flyer so it reads like a mystery poem",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 5 writing task to the organizational plan and tone that sustain clarity for its specific audience.",
      pairs: [
        ["Multi-paragraph safety memo to the school principal", "Logical problem-solution paragraphs in courteous formal register"],
        ["Illustrated step-by-step guide teaching third graders to fold paper cranes", "Numbered chronological steps in encouraging, crystal-clear language"],
        ["Three-paragraph book review for the fifth-grade reading wall", "Summary-without-spoilers, specific craft praise, and lively reader voice"],
        ["Science fair abstract summarizing a plant-light experiment", "Hypothesis, procedure, data, and conclusion in objective domain language"],
      ],
    },
    check: {
      prompt: "During a peer read-through, Jordan notices his three-paragraph report on solar cars starts with clear cause-and-effect organization in Paragraph 1, switches to a random diary entry about his Saturday soccer match in Paragraph 2, and returns to solar cells in Paragraph 3. What exact Grade 5 coherence issue happened here?",
      choices: [
        "Paragraph 1 overloaded readers with too many unfamiliar solar-engineering vocabulary terms right at the start of the report",
        "Paragraph 3 should also have switched into a lively soccer-match diary entry so the personal sports voice matched Paragraph 2",
        "The report broke topical and organizational coherence in the middle instead of sustaining one clear structure across all paragraphs",
      ],
      correct: 2,
    },
    reteach:
      "Before calling a multi-paragraph piece finished, run the 'TPA Sweep' on EVERY paragraph—Task, Purpose, Audience. Ask three quick questions for Paragraph 1, Paragraph 2, Paragraph 3, and the ending: (1) Does this paragraph clearly advance my exact TASK and PURPOSE? (2) Does its structure follow smoothly from the paragraph before it? (3) Does its voice stay faithful to my AUDIENCE from the first word to the last? Catching a single off-tone or off-topic paragraph transforms a bumpy draft into polished Grade 5 writing.",
    transfer: {
      setting: "Community newsletter article",
      prompt: "You are writing a three-paragraph neighborhood newsletter update explaining how the new curbside glass-recycling bins work. Paragraph 1 explains which bottles qualify; Paragraph 2 explains rinsing and pickup days. Which Paragraph 3 keeps development, organization, and community tone consistent?",
      choices: [
        "Whatever, just toss jars wherever you want because sorting trash is super boring anyway.",
        "For residents who need an extra blue bin or have questions about ceramic dishes, the town sanitation desk offers free exchanges every Wednesday morning at City Hall.",
        "Last summer our family visited a glassblowing studio in Vermont and bought a green pitcher.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer finishes a four-paragraph letter persuading the cafeteria director to offer a build-your-own bean-and-rice bowl once a week. Every paragraph uses courteous formal language, follows a clear sequence (opening request -> nutrition benefits -> cost & prep feasibility -> respectful closing), and connects logically with transitions. Which judgment reflects the Grade 5 clarity and coherence standard?",
      choices: [
        "The letter demonstrates sustained clarity, purposeful organization, and audience-appropriate tone from opening through closing",
        "The letter fails coherence because persuasive letters should switch to casual slang in the final paragraph",
        "The letter is disorganized because it focuses on only one proposal across all four paragraphs",
      ],
      correct: 0,
      rubric: {
        what: "sustaining clear development, coherent organization, and audience-appropriate tone across a multi-paragraph piece",
        notYet: "Shifts tone abruptly between paragraphs, drifts off purpose, or leaves paragraphs loosely ordered.",
        partly: "Maintains clear organization and tone in opening paragraphs, with minor drift in later development or voice.",
        yes: "Sustains clear development, logical paragraph-to-paragraph organization, and audience-matched tone consistently from start to finish.",
      },
    },
  },

  "ccss.writing.5.w.5": {
    materials: "Revision Decision Tree (Edit Surface Slip | Revise Paragraph | Rewrite Section | Try a Whole New Approach) and peer-conference notes",
    stimulus:
      "Writing-Conference Draft — Why City Street Trees Matter\n[Original Draft Excerpt — Confused Angle]\nYesterday I walked past an elm tree on 4th Street. Then I looked up tree height online. Some trees grow fifty feet tall, and actually this essay is supposed to convince the mayor to plant more shade trees near bus stops, though right now most of my page describes my walk to the corner store and what kind of maple syrup I like.\n[Peer & Teacher Conference Note]\n\"Your real argument—cooler, shaded bus stops for summer riders—is strong, but your personal-walk angle hides it. Tweaking two commas will not solve the focus; try restarting from a civic problem-solution angle!\"",
    teach:
      "Grade 5 writers understand the crucial difference between editing, revising, rewriting a section, and trying a whole new approach. Editing polishes spelling, commas, and capitalization after the ideas are solid. Revising strengthens wording, transitions, or evidence inside an existing structure. Rewriting rebuilds a weak paragraph from scratch while keeping the rest of the essay intact. Sometimes, though—like in 'Why City Street Trees Matter'—surface edits cannot rescue a draft built on the wrong angle! Listening thoughtfully to peer and teacher feedback and restarting from a sharper problem-solution approach is not failure; it is the exact move professional authors make.",
    guided: {
      prompt: "Read the peer-and-teacher conference note on 'Why City Street Trees Matter'. Why is trying a new approach smarter here than simply editing spelling and punctuation?",
      choices: [
        "Because fixing two commas automatically turns a maple-syrup story into a persuasive budget proposal",
        "Because writers should never listen to peer feedback after finishing a first draft",
        "Because the draft's current personal-walk angle hides its true civic argument, so rebuilding from a problem-solution angle fixes the root issue that surface edits cannot touch",
      ],
      correct: 2,
      hint: "Ask whether the core issue in this draft is surface punctuation or the fundamental angle of the entire piece.",
    },
    practice: {
      prompt: "Compare two conference notes on a classmate's report about river otters: Note 1 flags three missing commas and one misspelled word ('mamel'); Note 2 points out that Section 2 accidentally repeats Section 1 instead of explaining otter diet. Which pair of writing-process moves matches both notes accurately?",
      choices: [
        "Discard the entire report for Note 1, and only change the font color for Note 2",
        "Use quick surface editing for Note 1, and rewrite Section 2 using fresh diet research notes for Note 2",
        "Ignore Note 2 completely because Section 1 already looks neat and tidy",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each writing problem uncovered during a Grade 5 peer or teacher conference to the exact writing-process stage it calls for.",
      pairs: [
        ["Fixing 'recieve' to 'receive' and adding a missing comma after 'Finally'", "Editing surface conventions"],
        ["Swapping vague verbs for concrete details and adding a bridging transition", "Revising within a sound structure"],
        ["Drafting a clearer new middle paragraph after spotting a missing explanation", "Rewriting one weak section"],
        ["Shifting a flat list of museum facts into a vivid tour-guide angle after feedback", "Trying a whole new approach"],
      ],
    },
    check: {
      prompt: "After rewriting a confusing middle section of her opinion essay following peer feedback, what helps a fifth-grade writer explain why the rewrite succeeded?",
      choices: [
        "Showing the before-and-after change—how the original section drifted and how the rewrite backs her thesis with concrete facts",
        "Explaining that the second draft looks far stronger purely because she switched to a sharper, darker graphite pencil on fresh paper",
        "Throwing away the earlier conference draft immediately so readers assume the polished paragraph emerged on the very first try",
      ],
      correct: 0,
    },
    reteach:
      "Think of improving a draft like fixing a bicycle—match your repair tool to the real problem. Loose reflector or squeaky bell? That is EDITING (spelling, commas, capitals). Wobbly handlebar? That is REVISING (sharper verbs, stronger transitions, clearer evidence). Bent wheel? That is REWRITING one damaged section from a clean slate. Wrong type of bike for a rocky mountain trail? That is TRYING A NEW APPROACH—keeping your best facts and restarting from an angle that truly fits your purpose and readers.",
    transfer: {
      setting: "Story-drafting workshop",
      prompt: "Midway through writing a mystery told from a detective's distant third-person view, your teacher and writing partner notice the scenes feel stiff and flat, while your notes from the nervous witness's point of view crackle with tension. What is the strongest Grade 5 craft move?",
      choices: [
        "Add exclamation marks to every stiff third-person sentence without changing the narrator",
        "Keep the stiff opening and quit writing the mystery halfway through",
        "Try a new approach by restarting the draft from the witness's first-person perspective, carrying over your strongest clues and dialogue",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer carries an article on rainwater gardens through four drafts: planning a concept map, revising transitions after peer comments, rewriting an unclear soil-drainage paragraph from scratch, and completing a final copy-edit pass for commas and spelling. Which statement accurately describes this workflow?",
      choices: [
        "The writer wasted time because strong authors always get every section right on the first try",
        "The writer applied the full Grade 5 writing process—using planning, targeted revision, section rewriting, and final editing guided by feedback",
        "The writer skipped revision entirely because she only changed punctuation at the very end",
      ],
      correct: 1,
      rubric: {
        what: "improving writing through planning, revising, editing, rewriting weak sections, or trying a new approach with peer and adult guidance",
        notYet: "Treats revision solely as fixing one or two spelling slips even when feedback flags structural or angle problems.",
        partly: "Applies surface edits and minor word revisions reliably, needing encouragement to rewrite a weak section or shift approach.",
        yes: "Guides a piece purposefully through planning, revision, editing, section rewrites, or a fresh approach using feedback and clearly explains why the change improved the work.",
      },
    },
  },

  "ccss.writing.5.w.6": {
    materials: "Digital Publishing & Collaboration Checklist (Accessible Input, Cloud Version History, Comment/Suggest Tools, Safe Sharing) and shared-doc mockups",
    stimulus:
      "Shared Cloud Document Excerpt — *Grade 5 Watershed Anthology* (2-Page Feature)\n[Draft Text — Page 2, Paragraph 3]\nStorm drains along Cedar Avenue empty straight into Pine Creek without passing through a filtration plant. Last autumn, our fifth-grade monitoring team counted 142 plastic wrappers near the outfall grate.\n[Collaborator Comment — Priya (Peer Editor)]\n\"Great field data! Could we link our bar graph from the shared class folder right below this paragraph and clarify what 'outfall grate' means for third-grade readers?\"\n[Teacher Note — Mr. Chen]\n\"Nice collaboration! Remember to use Suggestion Mode or leave a brief reply before clicking Resolve so both co-authors can track what changed.\"",
    teach:
      "In Grade 5, technology and internet tools help writers draft longer multi-page pieces (two or more pages in a sitting using a keyboard or accessible input such as dictation or switch typing, with adult guidance) AND collaborate thoughtfully online. Notice how the *Watershed Anthology* workflow uses shared digital tools responsibly: co-authors draft smoothly into a shared document, leave specific constructive margin comments without overwriting a partner's work secretly, incorporate helpful suggestions (defining 'outfall grate' and inserting the shared bar graph), reply politely before resolving threads, and publish safely with adult approval.",
    guided: {
      prompt: "Look at Priya's collaborator comment in the shared *Watershed Anthology* document. What is the strongest digital collaboration response?",
      choices: [
        "Add a brief in-text definition of 'outfall grate', embed the labeled class bar graph below Paragraph 3, reply thanking Priya for the idea, and click Resolve",
        "Delete Priya's comment immediately without reading it so the page margin looks empty",
        "Erase Priya's entire Page 1 section without leaving a note or telling Mr. Chen",
      ],
      correct: 0,
      hint: "Look for the action that genuinely incorporates the collaborator's helpful input while keeping clear digital communication.",
    },
    practice: {
      prompt: "When using shared online tools to produce and publish a two-page Grade 5 class article with adult help, which privacy and safety practice is essential before clicking Publish on a public school showcase page?",
      choices: [
        "Post your full home street address, phone number, and personal login password at the bottom of Page 2",
        "Download uncredited photographs from random websites without checking usage rights or adult approval",
        "Review the final document with an adult to confirm only first names or approved bylines appear, links work properly, and images are school-created or openly licensed",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each digital writing or collaboration tool to the exact task it supports in a Grade 5 online publishing project.",
      pairs: [
        ["Comment & Suggestion Mode in a shared cloud doc", "Offering and tracking peer edits without silently erasing original text"],
        ["Keyboarding, speech-to-text, or accessible input tools", "Drafting multi-page pieces comfortably in a sitting"],
        ["Version History panel", "Comparing earlier drafts and recovering accidentally deleted paragraphs"],
        ["Shared folder link with view-only permission", "Sharing a finished piece safely with families or peer reviewers"],
      ],
    },
    check: {
      prompt: "Two co-authors disagree over whether to include a short photo caption on Page 2 of their shared two-page science feature. What is the most productive way to use online collaboration tools here?",
      choices: [
        "Take turns deleting each other's sentences silently until one person gives up",
        "Leave a brief, respectful comment explaining how the caption clarifies the photo for readers, ask the partner's view, and agree together before finalizing",
        "Create seven duplicate files with confusing names like 'finalfinal2' without telling the partner",
      ],
      correct: 1,
    },
    reteach:
      "Online writing tools turn a solo page into a shared newsroom—when you use four smart habits. First, pick the input method that supports your stamina (touch typing, dictation, or accessible switches) to draft steadily across two or more pages with adult support as needed. Second, keep one cleanly named shared file instead of scattered copies. Third, use Comments and Suggestion Mode so collaborators can see WHY you proposed a change and approve it together. Fourth, always pause for an adult safety and accuracy check before publishing anything online.",
    transfer: {
      setting: "Cross-classroom book blog",
      prompt: "Your fifth-grade class is co-authoring a two-page digital guide to local state parks with a partner class across town. A peer from the partner school leaves a comment noting that your trail-map image is blurry and hard to read. How should you respond using digital tools?",
      choices: [
        "Upload a crisp, higher-resolution class-drawn map with alt text, reply in the comment thread confirming the update, and ask if it reads clearly on their screen",
        "Leave the blurry map untouched and turn off comments so no one else can write notes",
        "Reply in all-capital letters telling the partner school to draw their own map",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect these three digital workflows for producing a two-page Grade 5 history feature online. Which student workflow meets both production and collaboration expectations?",
      choices: [
        "Student A typed three sentences, copied two pages from an encyclopedia website, and turned off sharing.",
        "Student B typed two pages in a single font without saving, never shared the draft, and ignored every peer suggestion.",
        "Student C drafted a two-page piece using accessible keyboard/dictation tools, shared the cloud document with a peer and teacher, incorporated two concrete margin suggestions with replies, and confirmed safe publishing settings with an adult.",
      ],
      correct: 2,
      rubric: {
        what: "using technology and internet tools to produce multi-page drafts, collaborate respectfully, and incorporate peer/adult feedback safely",
        notYet: "Produces minimal digital text, deletes collaborator comments without review, or shares drafts without checking privacy and formatting.",
        partly: "Drafts a multi-page piece digitally and shares a link, with limited use of comment threads or collaborator feedback.",
        yes: "Uses keyboard or accessible input to draft two or more pages, collaborates thoughtfully via shared internet tools, integrates partner feedback, and follows adult-guided publishing safety.",
      },
    },
  },

  // =========================================================================
  // RESEARCH WRITING (5 skills)
  // =========================================================================

  "ccss.writing.5.w.7": {
    materials: "Multi-Source Inquiry Matrix (Research Question | Source A Field Guide | Source B Hydrology Article | Source C Park Ranger Interview -> Synthesized Findings)",
    stimulus:
      "Three-Source Inquiry Packet — How Beavers Reshape Stream Ecosystems\n- Source A (*North American Mammals* Field Guide): Beavers fell willow and aspen saplings with self-sharpening orange incisors to weave sturdy dams of branches and mud across shallow creeks.\n- Source B (*Watershed Weekly* Science Article): Behind a beaver dam, fast-flowing streams slow into broad, deep ponds. Because water spreads across the valley floor, beaver ponds act like natural sponges that hold spring snowmelt and keep downstream creeks flowing during summer droughts.\n- Source C (Interview with Park Ranger Elena Ortiz): \"When beavers returned to Alder Creek five years ago, the new pond stayed cool and deep right through August's dry spell—bringing back painted turtles, chorus frogs, and migrating wood ducks.\"",
    teach:
      "A strong Grade 5 short research project never copies from one single webpage—it weaves SEVERAL sources together to investigate different angles of a topic and synthesizes where two sources reinforce the same point. Examine the Beaver Inquiry Packet: Source A explores beaver anatomy and dam building; Source B explains watershed hydrology and drought storage; Source C provides firsthand wildlife evidence from Alder Creek. Notice the golden overlap between Source B and Source C: Source B states generally that beaver ponds hold snowmelt through summer droughts, while Source C confirms that exact effect with real August observations at Alder Creek plus returning frogs, turtles, and wood ducks. Weaving both into one paragraph builds far deeper knowledge than quoting either source alone!",
    guided: {
      prompt: "Look closely at Source B and Source C in the Beaver Inquiry Packet. Where do these two sources address the SAME aspect of beaver ponds, and how should a writer combine what they say?",
      choices: [
        "Both sources describe the color of beaver teeth, so the writer should drop Source A completely",
        "Both sources address summer drought water storage—the writer can combine Source B's watershed explanation with Source C's firsthand Alder Creek August observation to show both the mechanism and real wildlife payoff",
        "Source B and Source C contradict each other about whether beavers live near creeks, so neither source can be used",
      ],
      correct: 1,
      hint: "Look for the shared idea about dry summer water levels appearing in BOTH the science article (Source B) and Ranger Ortiz's interview (Source C).",
    },
    practice: {
      prompt: "Suppose a fifth grader wants to investigate a FOURTH aspect of this research topic: how towns prevent beaver dams from flooding roadside culverts without harming the beavers. Which new source best expands the inquiry?",
      choices: [
        "A municipal wildlife-engineering guide explaining 'pond leveler' flow pipes installed safely through beaver dams",
        "A second general encyclopedia paragraph repeating that beavers have flat tails and orange teeth",
        "A fictional cartoon strip about a talking beaver opening a lumber store",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research sub-question about beavers to the source (or source combination) in the packet that investigates it.",
      pairs: [
        ["How do beavers physically cut and weave dam materials?", "Source A (Field Guide)"],
        ["How do dams change stream speed and store snowmelt?", "Source B (Watershed Article)"],
        ["Which pond animals returned to Alder Creek after dams formed?", "Source C (Ranger Interview)"],
        ["How do beaver ponds sustain streams during dry summer months?", "Combined synthesis of Source B + Source C"],
      ],
    },
    check: {
      prompt: "Why is weaving three distinct sources (field guide + hydrology article + ranger interview) stronger for a Grade 5 inquiry project than summarizing one short blog post?",
      choices: [
        "Because three sources automatically make the font size larger on the bibliography page",
        "Because single-source summaries are not allowed to mention any animals",
        "Because multiple sources illuminate different angles of the topic and let the researcher cross-check and synthesize overlapping evidence",
      ],
      correct: 2,
    },
    reteach:
      "Run a multi-source inquiry like putting together a jigsaw puzzle from three different boxes—each source brings pieces the others lack. Draw a simple grid before drafting: list your sub-questions down the left column (1. Dam Construction, 2. Water Storage, 3. Wildlife Impact) and your sources across the top (Source A, Source B, Source C). Wherever TWO boxes fill in the same row—like Source B's science explanation and Source C's real creek example—circle them! Those overlapping cells are where you weave two sources together in the same paragraph.",
    transfer: {
      setting: "Social studies inquiry project",
      prompt: "You are researching how the Pony Express delivered mail in 1860 using three sources: (1) a route map showing 190 relay stations across 1,900 miles, (2) a rider's diary describing switching horses in two minutes flat, and (3) a museum essay explaining how the transcontinental telegraph ended the service in 1861. Which paragraph opening best weaves Sources 1 and 2 together?",
      choices: [
        "Source 1 is an old trail map from 1860, Source 2 is a short diary entry, and Source 3 is a museum essay about telegraph wires.",
        "Spanning 1,900 miles across 190 relay stations let Pony Express riders mount fresh horses in two minutes, keeping mail moving steadily west.",
        "The Pony Express closed down in late 1861, and western relay horses generally ate dry timothy hay and rolled oats inside wooden stables.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student researching urban heat islands reads Source 1 (an NOAA satellite table showing shaded parks stay up to 9°F cooler than dark asphalt streets) and Source 2 (a city forester's report explaining how street-tree transpiration releases cooling water vapor). Which drafted synthesis combines both sources effectively?",
      choices: [
        "Shaded neighborhood parks can register up to 9°F cooler than sunlit asphalt streets, largely because urban tree canopies block heat absorption while releasing cooling moisture through transpiration.",
        "NOAA measures satellite temperatures from orbit, and foresters wear green uniforms when planting maple saplings.",
        "Source 1 says parks are cooler, while I did not have room to read Source 2 before turning this in.",
      ],
      correct: 0,
      rubric: {
        what: "conducting short research projects using multiple sources to explore different aspects of a topic and synthesizing overlapping evidence",
        notYet: "Relies on a single source or drops separate source summaries side by side without connecting overlapping ideas.",
        partly: "Draws accurate facts from two or more sources on distinct subtopics, but misses opportunities to combine overlapping points.",
        yes: "Investigates multiple angles of a topic across several relevant sources and weaves overlapping information cleanly into unified knowledge.",
      },
    },
  },

  "ccss.writing.5.w.8": {
    materials: "Read-Cover-Write Paraphrase Mat (Source Excerpt | Key Concepts Only | Own-Words Synthesis | Source Citation Strip) and aqueduct research cards",
    stimulus:
      "Original Source Excerpt — From *Waterways of the Ancient World* by Dr. H. Vance (2022), p. 44\n\"Inca engineers in the steep Andes Mountains carved stone-lined irrigation channels—called acequias—directly into cliffside terraces. By calculating gentle, steady downward slopes, they guided glacial meltwater miles across rocky valleys without eroding the fertile soil below.\"\n\nStudent Source Notes Draft:\n- Draft Note X: Inca engineers in the steep Andes Mountains carved stone-lined irrigation channels called acequias directly into cliffside terraces.\n- Draft Note Y: In the Andes, Inca builders cut stone-edged channels (acequias) into mountain terraces on a gentle downhill grade, delivering snowmelt across rugged terrain without washing away farmland soil. [Source: Vance, *Waterways of the Ancient World*, 2022, p. 44]",
    teach:
      "Gathering research responsibly in Grade 5 rests on two core habits: turning source ideas into your OWN summarized or paraphrased words (never copying sentences or swapping just two synonyms, known as 'patchwriting') AND keeping a clean list of every source you used. Compare Draft Note X and Draft Note Y: Draft Note X copies Dr. Vance's entire opening sentence word for word without quotation marks—that is plagiarism, not note-taking. Draft Note Y digests the core facts, restructures the sentence genuinely in the student's own voice (keeping only exact domain terms like 'Andes' and 'acequias'), and logs the author, title, year, and page right beside the note so the final source list is effortless.",
    guided: {
      prompt: "Compare Draft Note X and Draft Note Y from the Inca aqueduct research card. Why does Draft Note Y satisfy the Grade 5 paraphrasing and citation standard while Draft Note X does not?",
      choices: [
        "Draft Note X is too short to count as a complete sentence, while Draft Note Y uses fancier adjectives",
        "Draft Note Y changes the historical facts to be about Egypt instead of the Andes",
        "Draft Note Y restates the full meaning in fresh sentence structure and original wording while recording the source citation, whereas Draft Note X copies the source verbatim",
      ],
      correct: 2,
      hint: "Check both wording originality (fresh sentence structure vs. copied words) and source tracking.",
    },
    practice: {
      prompt: "Read this attempted paraphrase of Dr. Vance's second sentence: 'By figuring out gentle, steady downward slopes, they directed glacial meltwater miles across stony valleys without eroding the rich soil underneath.' Why is this 'patchwriting' still too close to the original source?",
      choices: [
        "Because it repeats the common farming word 'soil', which belongs strictly to Dr. Vance's copyrighted glossary of ancient canals",
        "Because it preserves the author's exact sentence frame and swaps only a few synonyms instead of stating the idea in original phrasing",
        "Because fifth-grade research paraphrases are never allowed to mention geographic features such as glaciers, slopes, or valleys",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each research note-taking step to the habit that keeps Grade 5 notes accurate, original, and properly credited.",
      pairs: [
        ["Closing or covering the source book before jotting the big idea", "Prevents accidental copying of the author's exact phrasing"],
        ["Keeping exact proper nouns or technical names like 'Andes' and 'acequias'", "Preserves factual precision inside an original paraphrase"],
        ["Recording author, title, website/publisher, and page on every note card", "Ensures an accurate final source list without backtracking"],
        ["Condensing a three-paragraph section into two crisp own-words sentences", "Summarizing main points cleanly"],
      ],
    },
    check: {
      prompt: "Which finished source-list entry gives readers clear, verifiable credit for a print book and a trusted digital encyclopedia article?",
      choices: [
        "Vance, H. *Waterways of the Ancient World*. Riverbend Press, 2022; \"Inca Engineering,\" *Britannica Kids*, accessed October 14, 2026.",
        "A green library book about water; Google.com.",
        "Some website I found on Tuesday afternoon; My friend's notebook.",
      ],
      correct: 0,
    },
    reteach:
      "Use the four-step 'Read, Close, Speak, Credit' loop every time you take notes from a print or digital source. (1) READ one short paragraph carefully until you truly understand it. (2) CLOSE the book or minimize the browser tab so you cannot peek at the author's sentence pattern. (3) SPEAK or jot the idea as if explaining it to a friend in your own fresh words—keeping only unavoidable names and numbers. (4) Reopen briefly to verify accuracy and CREDIT the author, title, and publication details right in your source list.",
    transfer: {
      setting: "Science research folder",
      prompt: "A digital article states: 'Mangrove roots arch above muddy tidal flats like wooden stilts, trapping drifting silt and buffering coastal villages against hurricane storm surges.' Which own-words paraphrase captures the full meaning accurately without patchwriting?",
      choices: [
        "Mangrove roots arch over muddy tidal shores like wooden stilts, catching drifting mud and shielding coastal towns against hurricane storm surges.",
        "Mangrove trees grow near warm ocean beaches and drop green leaves into salty puddles.",
        "Standing on elevated, stilt-like roots along coastal mudflats, mangroves catch sediment and absorb wave energy that would otherwise batter shoreline towns during major storms.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A fifth grader reads a print article about how honeyguide birds lead human honey-hunters in East Africa to wild beehives in exchange for leftover beeswax. Which research note AND source-list pair fulfills Grade 5 expectations?",
      choices: [
        "Note: 'Honeyguide birds lead human honey-hunters in East Africa to wild beehives in exchange for leftover beeswax.' Source: 'Bird website.'",
        "Note: 'In East Africa, wild honeyguide birds call and guide people toward hidden hives; once harvesters collect the honey, the birds feast on the remaining wax.' Source: Patel, R. \"Partners in the Trees.\" *Ranger Rick*, May 2024, pp. 18–21.",
        "Note: 'Birds like honey and bees live in hollow tree trunks across many countries.' Source: None listed.",
      ],
      correct: 1,
      rubric: {
        what: "gathering relevant facts from sources, paraphrasing or summarizing cleanly in one's own words, and listing sources accurately",
        notYet: "Copies sentences verbatim or swaps only a few words ('patchwriting'), or omits source credits for gathered facts.",
        partly: "Paraphrases most notes into original phrasing accurately, but keeps one close phrasing echo or incomplete source citation.",
        yes: "Summarizes and paraphrases print, digital, and experiential information cleanly in original wording and provides a clear, accurate list of sources.",
      },
    },
  },

  "ccss.writing.5.w.9": {
    materials: "Evidence-Integration Sandwich Card (Analytical Claim -> Signal Phrase + Woven Quote/Paraphrase -> Reasoning Link) and Maria Mitchell biography excerpt",
    stimulus:
      "Informational Text Excerpt — *Eyes on the Night Sky: Maria Mitchell* (1847)\n\"Even as a twelve-year-old on Nantucket Island, Maria Mitchell spent freezing winter evenings beside her father on the rooftop walk, timing eclipses and recording star positions in meticulous ink ledgers. On October 1, 1847, after sweeping the northern sky with a two-inch brass telescope, she spotted a faint blurry smudge above Polaris—a new comet never charted before. Though European medal judges at first questioned whether a young American woman had truly sighted it first, her dated observatory logs proved her priority beyond doubt.\"",
    teach:
      "When Grade 5 writers use textual evidence to back up analysis, reflection, or research, they NEVER just drop a floating quotation into a paragraph and walk away! Instead, they WEAVE cited details smoothly into their own sentences using three linked pieces: (1) an analytical claim in their own voice, (2) a signal phrase that blends the exact quoted phrase or accurate paraphrase seamlessly into grammar ('As the biography notes, her \"dated observatory logs proved her priority\"...'), and (3) a brief sentence explaining HOW that evidence proves the claim. Compare a dropped quote ('Maria was careful. \"recording star positions in meticulous ink ledgers.\"') with woven analysis ('Maria Mitchell's lifelong precision paid off in 1847, when the \"meticulous ink ledgers\" she kept from age twelve provided the dated proof that convinced skeptical judges.').",
    guided: {
      prompt: "Which analytical sentence best integrates evidence from *Eyes on the Night Sky: Maria Mitchell* into the writer's own sentence instead of dropping in an unexplained quote?",
      choices: [
        "Mitchell's careful note-taking habit proved decisive when European judges questioned her discovery, because her \"dated observatory logs proved her priority\" with undeniable timestamps.",
        "Maria Mitchell was a really smart astronomer. \"a faint blurry smudge above Polaris.\"",
        "She liked looking at the sky a lot because the text says lots of nice things about Nantucket Island.",
      ],
      correct: 0,
      hint: "Look for the sentence that states a clear analytical claim, blends a short quoted phrase smoothly into its grammar, and links the evidence back to the point.",
    },
    practice: {
      prompt: "Look at this weak student draft: 'Maria Mitchell started astronomy early. \"timing eclipses and recording star positions in meticulous ink ledgers.\" That proves she worked hard.' What specific craft flaw needs repairing here?",
      choices: [
        "The student should remove Maria Mitchell's name from the opening sentence and refer to her only as a scientist throughout",
        "The student should delete all historical facts from the biography and write solely about personal feelings toward constellations",
        "The quote sits dropped as a disconnected fragment instead of being blended smoothly into the writer's own analytical sentence",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each student writing sample into whether it integrates textual evidence effectively or drops/skips evidence.",
      pairs: [
        ["'Because Mitchell spent freezing nights \"recording star positions in meticulous ink ledgers,\" she trained the patience needed to spot a faint comet.'", "Smoothly woven quote linked to analysis"],
        ["'She was brave. \"sweeping the northern sky with a two-inch brass telescope.\"'", "Dropped floating quotation without integration"],
        ["'Paraphrasing the 1847 account, Mitchell overcame European skeptics specifically by presenting her dated rooftop observations.'", "Accurate paraphrase integrated into an analytical point"],
        ["'I think Maria Mitchell was super cool and probably had a great telescope.'", "General opinion with no textual evidence"],
      ],
    },
    check: {
      prompt: "When is paraphrasing textual evidence in your own words just as effective as quoting a short phrase in a Grade 5 analytical paragraph?",
      choices: [
        "Whenever a writer wants to invent dramatic rooftop conversations that the original biography never actually described",
        "Whenever you accurately restate a concrete textual detail—like Mitchell sweeping the sky with a brass telescope—and link it to your claim",
        "Never, because every Grade 5 literary or informational analysis paragraph must copy three complete sentences inside quotation marks",
      ],
      correct: 1,
    },
    reteach:
      "Guard your analytical paragraphs against 'Quote Bombs'—quotations dropped straight onto the page without an introduction or explanation. Use the 'Lead-In + Blend + Connect' pattern every time you pull evidence from a story or informational text. Lead-In: name the text or context ('In the 1847 account,' / 'When judges doubted her,'). Blend: tuck ONLY the sharpest 3–8 quoted words—or a precise paraphrase—inside your own grammatical sentence. Connect: finish by spelling out WHY that evidence proves your exact point.",
    transfer: {
      setting: "Literature response essay",
      prompt: "In a story about a young violinist named Tariq, the text reads: 'Tariq taped the torn sheet music together with trembling strips of masking tape and hummed the melody twice before opening the gym doors.' Which analytical sentence weaves that evidence seamlessly to prove Tariq's determination?",
      choices: [
        "Despite nerves shown by \"trembling strips of masking tape,\" Tariq proved determination by patching the music and steadying himself onstage.",
        "Tariq showed strong determination before the school concert started. \"hummed the melody twice before opening the gym doors.\"",
        "Tariq really enjoyed playing classical violin inside the gymnasium and probably earned a tall golden trophy after the assembly ended.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two student reflections on *Eyes on the Night Sky: Maria Mitchell*. Student 1 writes: 'Mitchell succeeded because she was dedicated. \"freezing winter evenings beside her father.\" That shows dedication.' Student 2 writes: 'Mitchell's discovery grew from years of disciplined habit: as early as age twelve, braving \"freezing winter evenings\" to log eclipses taught her both how to read the night sky and how to document evidence accurately.' Why is Student 2's analytical writing stronger?",
      choices: [
        "Because Student 2 avoided mentioning Maria Mitchell's age or father",
        "Because Student 2 copied an entire paragraph from the biography without quotation marks",
        "Because Student 2 integrates a concise quoted detail smoothly into her own sentence structure and explicitly explains how that textual evidence supports her claim",
      ],
      correct: 2,
      rubric: {
        what: "drawing specific literary or informational evidence from texts and integrating it smoothly into written analysis, reflection, and research",
        notYet: "Makes general unsupported impressions or drops floating quotations into paragraphs without context or explanation.",
        partly: "Cites relevant textual details accurately, but leaves a quotation loosely attached without explaining how it supports the claim.",
        yes: "Selects precise literary or informational textual evidence, weaves quotes or paraphrases seamlessly into original sentences, and connects each detail clearly to analysis.",
      },
    },
  },

  "ccss.writing.5.w.9a": {
    materials: "Literary Comparison T-Chart (Character/Setting/Event Point | Quoted or Paraphrased Detail A | Quoted or Paraphrased Detail B) and ferry-crossing scene",
    stimulus:
      "Story Excerpt — *Crossing Whitecap Sound*\nAs gray swells slapped the ferry hull and the deck tilted, twelve-year-old Nora braced her boots wide near the railing, pulling her hood tight while squinting ahead for the green harbor buoy. \"Count six seconds between swells, Owen—the pilot is angling straight into the trough,\" she called calmly over the wind. Inside the warm cabin doorway, younger brother Owen gripped the brass handrail until his knuckles turned pale, staring down at his sneakers and muttering, \"What if the engine stalls before we even see the dock?\" Yet when a gust blew an elderly passenger's knitted scarf across the wet bench, Owen let go with one hand, darted forward to catch it, and tucked it safely back into her lap.",
    teach:
      "Applying Grade 5 literature standards in writing means comparing characters, settings, or events using concrete details the text ACTUALLY puts on the page—never fuzzy impressions like 'Nora is cool and Owen is scared'. Look closely at *Crossing Whitecap Sound*: comparing Nora and Owen cleanly requires pairing specific textual details side by side. Nora steadies herself physically and analytically—bracing her boots wide, scanning for the \"green harbor buoy,\" and timing \"six seconds between swells.\" Owen begins overwhelmed—gripping the handrail until \"his knuckles turned pale\" and worrying the engine might stall—yet shows quiet courage when he releases his grip to rescue the passenger's flying scarf. Grounding every comparison point in quoted or paraphrased details makes literary analysis airtight.",
    guided: {
      prompt: "Which literary comparison sentence grounds a contrast between Nora and Owen in specific textual details from *Crossing Whitecap Sound* rather than general impressions?",
      choices: [
        "Nora seems naturally braver and far more capable than Owen because older siblings usually understand how ferry captains steer boats in rough storms.",
        "Nora steadies herself by watching the \"green harbor buoy\" and timing waves, whereas Owen grips the cabin rail with pale knuckles fearing a stall.",
        "Both Nora and Owen clearly dislike crossing winter bays by ferry and secretly wish their family had taken the inland commuter train home instead.",
      ],
      correct: 1,
      hint: "Choose the sentence that points directly to concrete actions and quoted or paraphrased details for BOTH siblings.",
    },
    practice: {
      prompt: "How does the final sentence of *Crossing Whitecap Sound* (Owen catching the elderly passenger's scarf) complicate a simple comparison that calls Owen 'purely fearful'?",
      choices: [
        "It shows Owen overcoming his fearful grip on the rail to help a stranger, revealing quiet courage alongside Nora's calm focus",
        "It proves that Owen never actually felt anxious about the engine stalling or the tilting deck during the winter squall at all",
        "It reveals that the ferry pilot had already tied the vessel safely to the harbor pier long before the gust blew across the bench",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each literary analysis point about *Crossing Whitecap Sound* to the exact textual detail that grounds it on the page.",
      pairs: [
        ["Nora uses observation to stay calm in rough weather", "'Count six seconds between swells' and 'angling straight into the trough'"],
        ["Owen's physical posture reveals intense anxiety at first", "'gripped the brass handrail until his knuckles turned pale'"],
        ["Setting contrast heightens the siblings' different choices", "Wind-swept outer railing vs. sheltered 'warm cabin doorway'"],
        ["Owen shows empathy despite his fear", "Letting go with one hand to rescue the elderly passenger's scarf"],
      ],
    },
    check: {
      prompt: "A writer compares the two settings in *Crossing Whitecap Sound*—the open deck railing and the sheltered cabin doorway. Which analytical sentence draws accurate setting evidence from the excerpt?",
      choices: [
        "The winter ferry features a gleaming red smokestack above the wheelhouse and serves bowls of hot clam chowder inside the lower passenger lounge.",
        "Both Nora and Owen wait side by side on the weathered wooden pier watching smaller fishing boats pull away from the fogbound breakwater.",
        "Contrasting the exposed deck where \"gray swells slapped the ferry hull\" with the \"warm cabin doorway\" mirrors Nora's focus and Owen's retreat.",
      ],
      correct: 2,
    },
    reteach:
      "When writing a literary comparison of two characters, settings, or events, keep the story open right beside your draft and use the 'Point + Proof A + Proof B' pattern. Never stop at an adjective ('Nora is calm; Owen is nervous'). Immediately ask: 'WHERE on the page can I point my finger to prove that?' Quote a crisp phrase ('knuckles turned pale') or paraphrase an exact action (timing six seconds between swells) for BOTH sides of the comparison—and watch for moments where a character surprises you, like Owen catching the scarf.",
    transfer: {
      setting: "Drama comparison journal",
      prompt: "In Scene 1 of a class play, Coach Rivera speaks quietly beside the dugout ('Check your stance and watch the pitcher's shoulder'). In Scene 2, Assistant Coach Bell paces the bleachers shouting ('Swing harder, team—hit it over the trees!'). Which comparative sentence grounds the contrast in exact text evidence?",
      choices: [
        "Coach Rivera comes across as an unusually kind, gentle baseball coach, whereas Assistant Coach Bell sounds much meaner and far louder during innings.",
        "Coach Rivera gives quiet technical cues beside the dugout ('check your stance'), while Coach Bell paces the bleachers shouting to \"swing harder.\"",
        "Both coaches clearly played competitive varsity baseball during fifth grade and still remember every strategy from their own childhood leagues.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read two Grade 5 comparison paragraphs on *Crossing Whitecap Sound*. Paragraph A says: 'Nora and Owen are really different in the storm. Nora acts like a great leader and Owen gets scared, though Owen is nice at the end.' Paragraph B says: 'Both siblings face the tilting deck differently: Nora anchors herself outside by the railing, coaching Owen to \"count six seconds between swells,\" whereas Owen steadies himself inside the cabin doorway with pale knuckles—yet proves his own quiet courage by releasing the rail to save a stranger's blowing scarf.' Why does Paragraph B meet the Grade 5 literary-analysis standard?",
      choices: [
        "Paragraph B grounds every comparison point—both contrast and character nuance—in specific quoted and paraphrased details directly from the scene",
        "Paragraph B avoids mentioning Owen's actions so the paragraph stays focused solely on Nora",
        "Paragraph B invents extra plot events after the ferry reaches the dock",
      ],
      correct: 0,
      rubric: {
        what: "writing literary comparisons of characters, settings, or events grounded in specific quoted or paraphrased textual details",
        notYet: "Describes characters or settings through broad personal impressions ('nice', 'scared', 'cool') without anchoring claims in concrete text details.",
        partly: "Cites a specific detail for one character or setting, but leaves the compared counterpart generalized.",
        yes: "Compares characters, settings, or events thoughtfully in writing, backing every comparison point with accurate quoted or paraphrased textual details.",
      },
    },
  },

  "ccss.writing.5.w.9b": {
    materials: "Claim-to-Evidence Audit Chart (Author's Point | Specific Reason/Evidence in Text | Strong Support or Evidence Gap?) and vertical-farming article",
    stimulus:
      "Informational Excerpt — *Towers of Lettuce: Inside Vertical Farms*\n[Point 1] Vertical indoor farms conserve far more water than open-field agriculture. Because closed misting systems capture and recirculate leftover vapor, a monitored Detroit vertical farm grew one pound of leafy greens using 92 percent less water than nearby outdoor plots.\n[Point 2] Growing produce inside converted city warehouses also shortens delivery routes. Local grocers within five miles of the warehouse received harvested spinach the very same morning, cutting refrigerated diesel trucking miles by over 80 percent.\n[Point 3] Finally, vertical farming will completely replace every outdoor wheat and corn farm across the United States within the next five years because indoor LED rooms look sleek and futuristic.",
    teach:
      "Writing about informational texts in Grade 5 asks you to act like a sharp evidence auditor: map WHICH specific reasons and evidence support WHICH of an author's points—AND spot when an author leaves a point under-supported! Audit *Towers of Lettuce*: Point 1 (water conservation) is solidly proved by both a mechanism (recirculated misting) and a concrete measurement (92 percent less water at a monitored Detroit farm). Point 2 (shorter delivery routes) is backed by five-mile same-morning grocer deliveries and an 80 percent cut in diesel trucking miles. Point 3, however, makes a sweeping claim—replacing every outdoor wheat and corn farm in five years—backed ONLY by an opinion about 'sleek and futuristic' LED rooms! Flagging that exact gap shows true analytical writing.",
    guided: {
      prompt: "Audit all three points in *Towers of Lettuce*. Which point does the author leave under-supported, and what exact gap appears in the text?",
      choices: [
        "Point 1 is under-supported because leafy greens are not considered true crops and the Detroit warehouse never tested rainwater levels outdoors",
        "Point 2 is under-supported because driving five miles across a busy city uses significantly more diesel fuel than hauling produce across states",
        "Point 3 is under-supported because claiming indoor farms will replace all U.S. grain farms in five years rests solely on sleek LEDs, with zero crop or cost data",
      ],
      correct: 2,
      hint: "Compare the hard data backing Points 1 and 2 against the weak assertion supporting Point 3.",
    },
    practice: {
      prompt: "In *Towers of Lettuce*, which specific evidence supports Point 2 (that warehouse farms shorten delivery routes) rather than Point 1 (water conservation)?",
      choices: [
        "Closed misting systems using 92 percent less water per pound of leafy greens",
        "Same-morning deliveries to grocers within five miles and an 80 percent reduction in refrigerated trucking miles",
        "The futuristic visual appearance of indoor LED shelves",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each piece of evidence or assertion from *Towers of Lettuce* to the author's point it supports—or identify it as an unsupported gap.",
      pairs: [
        ["'Recirculated misting used 92 percent less water per pound of greens'", "Strong evidence supporting Point 1 (water savings)"],
        ["'Grocers within five miles cut diesel trucking miles by over 80 percent'", "Strong evidence supporting Point 2 (shorter routes)"],
        ["'Indoor LED rooms look sleek and futuristic'", "Weak opinion leaving Point 3 (replacing grain farms) unsupported"],
        ["'Missing data on electricity cost and space needed to grow corn or wheat indoors'", "Exact evidence gap needed to test Point 3"],
      ],
    },
    check: {
      prompt: "Which analytical sentence accurately distinguishes strong evidence from an evidence gap when writing about *Towers of Lettuce*?",
      choices: [
        "While the author solidly backs water savings (92% less water) and shorter shipping (80% fewer trucking miles) with Detroit warehouse data, the final claim about replacing all U.S. grain farms in five years lacks any factual proof.",
        "Every single point in *Towers of Lettuce* is equally well proven because all three paragraphs use complete sentences.",
        "None of the points in *Towers of Lettuce* contain any numbers or reasons at all.",
      ],
      correct: 0,
    },
    reteach:
      "When writing an analysis of an informational author's argument, build a quick three-column evidence map before you draft. Column 1 lists each main POINT the author claims. Column 2 copies the EXACT reason, measurement, or example the text supplies for THAT point (making sure you never mix up evidence for Point 1 with Point 2!). Column 3 asks: 'Does this evidence actually prove how big the claim is?' Whenever a huge claim rests on a tiny opinion or missing data, name that exact gap clearly in your writing.",
    transfer: {
      setting: "Civic article evaluation",
      prompt: "A local editorial argues two points for adding a town dog park: (A) A fenced half-acre run reduces off-leash incidents on the soccer fields, backed by 28 park-ranger reports from last spring; (B) The dog park will double downtown restaurant profits overnight because people love cute puppies. Which written evaluation weighs both points accurately?",
      choices: [
        "Point B is clearly better supported than Point A because playful puppies attract far more downtown shoppers than crowded youth soccer fields ever do.",
        "Both Point A and Point B remain completely unsupported opinions because local newspaper editorials are never allowed to count ranger reports as data.",
        "Point A cites 28 ranger reports linking off-leash dogs to field incidents, while Point B predicts doubled restaurant profits with zero economic data.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read two student evaluations of *Towers of Lettuce*. Evaluation X says: 'The article gave good facts about vertical farms and I learned a lot about lettuce and corn.' Evaluation Y says: 'The author convincingly proves water efficiency (citing 92% water savings from misting recirculation) and reduced transit emissions (citing an 80% drop in trucking miles to local grocers), yet leaves the third claim—that indoor farms will replace all U.S. wheat and corn within five years—unsupported by relying solely on how futuristic LED rooms look.' Which evaluation meets Grade 5 informational-analysis expectations?",
      choices: [
        "Evaluation X, because keeping an evaluation brief avoids mentioning any weakness in the text",
        "Evaluation Y, because it maps specific evidence to each supported point and pinpoints the exact evidence gap behind the under-supported claim",
        "Neither evaluation, because informational writers are never allowed to critique an author's evidence",
      ],
      correct: 1,
      rubric: {
        what: "analyzing an informational text in writing by mapping reasons and evidence to each point and flagging under-supported claims with their exact gaps",
        notYet: "Summarizes the broad topic or calls the article 'good' without matching specific evidence to points or noting unsupported claims.",
        partly: "Matches accurate evidence to one or two supported points, but overlooks or vaguely describes an author's evidence gap.",
        yes: "Maps exact reasons and evidence to each corresponding author point and clearly flags any under-supported point by naming the specific evidence gap.",
      },
    },
  },
};
