/**
 * Wave 2 Grade 3 Writing skill lessons (`writing-g3`).
 *
 * Covers all 45 Grade 3 writing skills across handwriting & transcription,
 * sentence construction (grammar, conventions, language choices), opinion writing,
 * informative writing, narrative writing, revision & publishing, and research.
 * Every lesson follows the full 7-phase instructional arc with authentic Grade 3
 * student drafts, concrete academic models, self-paced guidance, honest digital
 * recognition checks (R12), and observable composition rubrics.
 */

export const lessons = {
  // =========================================================================
  // HANDWRITING & TRANSCRIPTION (4 skills)
  // =========================================================================

  "aivo.writing.3.home-row-typing": {
    materials: "standard or adapted keyboard with tactile bump markers on F and J, color-coded home-row finger chart, and a paper word strip",
    stimulus:
      "Home-Row Anchor Map\nLeft hand: pinky on A, ring on S, middle on D, index on F (raised bump).\nRight hand: index on J (raised bump), middle on K, ring on L, pinky on semicolon (;).\nThumbs rest lightly on the space bar.\nPractice words built from home-row keys: ask, dad, fall, salad, flask.",
    teach:
      "Touch typing starts from a dependable home base called the home row: A, S, D, F for your left fingers and J, K, L, semicolon for your right fingers. Feel for the tiny raised bumps on F and J with your index fingers so your hands can find home without looking down at the keys. When you reach out for a letter like G or H, bring your index finger right back to its bump afterward. Keeping your eyes on the screen and moving at your own steady pace lets your fingers build lasting muscle memory.",
    guided: {
      prompt: "Before typing the word 'salad' while looking at the screen, how can you check that both hands are lined up on the home row?",
      choices: [
        "Feel the raised tactile bumps on F and J under your left and right index fingers",
        "Rest all eight fingers along the top number row and watch each key press",
        "Place both index fingers on the space bar and reach upward with your thumbs",
      ],
      correct: 0,
      hint: "Look at the Home-Row Anchor Map for the two keys that carry raised bumps.",
    },
    practice: {
      prompt: "A classmate wants to type 'ask' from the home row with eyes on the screen. Which finger sequence matches the Home-Row Anchor Map?",
      choices: [
        "Left index on A, right pinky on S, and left middle on K",
        "Right index on A, left index on S, and right ring on K",
        "Left pinky on A, left ring on S, and right middle on K",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each home-row key to the finger assigned to rest on it.",
      pairs: [
        ["Key A", "Left pinky finger"],
        ["Key F (with raised bump)", "Left index finger"],
        ["Key J (with raised bump)", "Right index finger"],
        ["Key L", "Right ring finger"],
      ],
    },
    check: {
      prompt: "After reaching sideways with your left index finger to press G in the word 'glad', what habit keeps the rest of your typing accurate without looking down?",
      choices: [
        "Leave your left hand shifted one key right until the sentence ends",
        "Return your left index finger back to the raised bump on F",
        "Lift both hands off the desk after every single letter",
      ],
      correct: 1,
    },
    reteach:
      "Think of the F and J bumps like tactile bookmarks for your fingertips. Place your hands softly over the keyboard, close your eyes for a moment, and wiggle your two index fingers until both bumps sit cleanly underneath them. Let your other fingers fall naturally onto A, S, D on the left and K, L, semicolon on the right, with thumbs resting on the space bar. Tap short home-row words like 'add', 'all', and 'fall' one letter at a time while reading the letters as they appear on your screen.",
    transfer: {
      setting: "Library catalog search station",
      prompt: "At the library computer, you want to type the home-row word 'fall' into the book search bar without staring down at the keys. Which posture and finger plan best matches home-row technique?",
      choices: [
        "Anchor index fingers on F and J, keep eyes on the search box, and press F, A, L, L using the assigned home-row fingers",
        "Use one pointer finger to hunt for each key while looking down at the keyboard",
        "Cross your right hand over to press F and A while your left hand taps the space bar",
      ],
      correct: 0,
    },
    show: {
      prompt: "You are reviewing two students' typing habits during a self-paced home-row practice session. Which description best demonstrates reliable home-row technique?",
      choices: [
        "A student watches the keyboard closely and presses every letter with two index fingers",
        "A student rests on the top letter row and glances down before every word",
        "A student finds the F and J bumps by touch, watches the screen, and returns fingers to home row after reaching",
      ],
      correct: 2,
      rubric: {
        what: "placing both hands on home row and typing home-row letters without looking down",
        notYet: "Hunts for keys visually with one or two fingers and does not anchor on F and J.",
        partly: "Starts on home row with a prompt, yet looks down or drifts off F and J after reaching for other letters.",
        yes: "Anchors both hands on home row using F and J, returns after reaches, and types dictated home-row letters and words while looking at the screen at a steady personal pace.",
      },
    },
  },

  "aivo.writing.3.join-cursive-letters": {
    materials: "wide-ruled cursive practice paper with baseline and midline guides, slant strip, pencil with grip option, and cursive join model cards",
    stimulus:
      "Cursive Join Guide\nBaseline join (low connection): after letters like a, c, d, e, h, i, m, n, t, u, glide along the baseline into the next letter (example: c-a-t, s-u-n).\nTop bridge join (high connection): after b, o, v, w, sweep across near the midline into the next letter without dropping to the floor (example: o-n, w-e).\nFinish step: keep your pencil moving through the whole word, then lift at the end to dot i and j or cross t.",
    teach:
      "Cursive writing links lowercase letters together in one smooth ribbon of strokes so your pencil glides across a whole word instead of stopping after every letter. Most letters use a baseline join that swings up from the bottom line into the start of the next letter, as in 'cat' or 'sun'. Four special letters—b, o, v, and w—end near the middle line and use a top bridge join so the next letter attaches smoothly up high, as in 'on' or 'we'. Save tiny finishing marks like dotting 'i' and crossing 't' until the whole word is connected.",
    guided: {
      prompt: "You are joining the letters in the short cursive word 'sit'. When should you lift your pencil to dot the 'i' and cross the 't'?",
      choices: [
        "Stop halfway through 'i' to dot it before writing 't'",
        "Keep the letters connected first, then lift at the end of 'sit' to dot 'i' and cross 't'",
        "Draw the dot and crossbar in the air before starting the letter 's'",
      ],
      correct: 1,
      hint: "Check the Finish step on the Cursive Join Guide to see when the pencil lifts.",
    },
    practice: {
      prompt: "Look at the word 'won' in the Cursive Join Guide. Which connection stroke belongs between the 'w' and the 'o'?",
      choices: [
        "A high bridge stroke sweeping across near the midline from the end of 'w' into 'o'",
        "A sharp drop all the way beneath the baseline before lifting to start 'o'",
        "A wide blank gap leaving 'w' disconnected from 'o' like print",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cursive word or letter feature to the join rule it uses.",
      pairs: [
        ["Connecting 'a' to 't' in 'at'", "Baseline join along the bottom line"],
        ["Connecting 'o' to 'n' in 'on'", "Top bridge join near the midline"],
        ["Connecting 'w' to 'e' in 'we'", "Top bridge join near the midline"],
        ["Dotting 'i' and crossing 't' in 'fit'", "Finishing step after connecting the word"],
      ],
    },
    check: {
      prompt: "A writer connects 'o' to 'r' in the word 'for' by pulling the line down to the bottom line first, making the 'o' look like an 'a'. Which fix makes the cursive join legible?",
      choices: [
        "Leave the 'o' completely open at the top with no tail",
        "Add an extra vertical stem after the 'o'",
        "Sweep out from the top of 'o' with a high bridge right into 'r'",
      ],
      correct: 2,
    },
    reteach:
      "Picture cursive connections as two kinds of roads between houses. A low road runs along the bottom baseline after letters like 'a', 'c', 'm', and 'u'. A high bridge crosses at the dotted midline after 'b', 'o', 'v', and 'w' so those four letters never lose their shape. Trace a short word like 'sun' or 'web' with your finger on the model card first, whispering 'connect, connect, lift and finish,' and then copy it steadily on lined paper.",
    transfer: {
      setting: "Classroom thank-you card",
      prompt: "You want to sign the short cursive word 'note' on a thank-you card for a guest speaker. Which stroke sequence produces clear, connected cursive?",
      choices: [
        "Print 'n' and 'o' separately, then draw a curved line under 't' and 'e'",
        "Join 'n' to 'o' along the baseline, bridge high from 'o' into 't' and 'e', then lift to cross 't'",
        "Lift your pencil after every letter and connect them afterward with straight dashes",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine three ways a student revised their cursive practice word 'boat'. Which revision shows accurate lowercase cursive joining?",
      choices: [
        "Bridged cleanly near the midline from 'b' to 'o' and from 'o' to 'a', flowed along the baseline into 't', and crossed 't' last",
        "Dropped both 'b' and 'o' down to the baseline and stopped to cross 't' before adding 'a'",
        "Wrote four print letters touching side by side without entry or exit strokes",
      ],
      correct: 0,
      rubric: {
        what: "forming recognizable lowercase cursive letters and joining them into short words",
        notYet: "Draws disconnected print strokes or unidentifiable shapes that an adult cannot name as lowercase cursive letters.",
        partly: "Forms most lowercase cursive letters recognizably yet breaks connections mid-word or confuses top bridge joins with baseline joins.",
        yes: "Forms readable lowercase cursive letters and connects them smoothly into two-to-five-letter words using baseline joins, top bridge joins, and end-of-word finishing strokes.",
      },
    },
  },

  "aivo.writing.3.legible-full-paragraph": {
    materials: "lined notebook paper with clear margin and baseline, word-spacer stick, self-check legibility card, and sharpened pencil or comfortable pen",
    stimulus:
      "Student Paragraph Check — Seed Packets\nDraft Sample A: Ourthirdgradeclassplantedmarigoldseeds alongthewindow.thesunwarmedthesoil.\nDraft Sample B: Our third-grade class planted marigold seeds along the sunny window. Every morning we checked the damp soil and measured each green sprout with a ruler. By Friday, ten tiny stems stood straight toward the glass.",
    teach:
      "Handwriting a full paragraph that a classmate can read aloud smoothly takes four steady habits from the very first word to the last period. First, sit every letter cleanly on the baseline so words do not float or sink. Second, keep letter sizes consistent: tall letters like 'd', 'h', and 't' reach high, short letters like 'a', 'e', and 'm' stay half as tall, and tail letters like 'g', 'p', and 'y' dip below the line. Third, pack letters snugly inside each word while leaving one even finger-width space between separate words. Fourth, check your pacing on the last two lines, because handwriting often gets cramped when a writer rushes the ending.",
    guided: {
      prompt: "Compare Draft Sample A and Draft Sample B in the Seed Packets example. What makes Draft Sample A hard for a partner to read aloud without stopping?",
      choices: [
        "It uses too many tall letters at the beginning of each sentence",
        "It places wide blank gaps between letters inside the same word",
        "It runs words together with no clear spaces between them and forgets capitals after periods",
      ],
      correct: 2,
      hint: "Look closely at 'Ourthirdgradeclassplantedmarigoldseeds' in Draft Sample A.",
    },
    practice: {
      prompt: "During a partner read-aloud of a handwritten paragraph, a classmate pauses on line four and asks whether 'dame' is supposed to say 'climb' or 'dime'. Which handwriting habit most likely needs fixing?",
      choices: [
        "Choosing a longer notebook page with fewer lines",
        "Forming distinct letter shapes and consistent tall-versus-short letter heights",
        "Adding a colorful border around the paragraph title",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each legibility problem spotted in a handwritten paragraph to the adjustment that fixes it.",
      pairs: [
        ["Words blur together into one long ribbon", "Leave one even space between each word"],
        ["'h' looks like 'n' and 'd' looks like 'a'", "Extend tall ascender stems clearly above the midline"],
        ["The final two sentences slant uphill and shrink tiny", "Maintain steady baseline alignment and size to the last period"],
        ["Letters inside 'garden' drift far apart like 'g ar d en'", "Keep letters snugly grouped inside the same word"],
      ],
    },
    check: {
      prompt: "Look at Draft Sample B about marigold seeds. Which evidence best confirms that a handwritten copy of this paragraph meets the Grade 3 legibility goal?",
      choices: [
        "A classmate reads the entire handwritten paragraph aloud smoothly without asking what any word says",
        "The writer finishes copying all three sentences before anyone else in the row",
        "Only the first sentence sits on the line while the last sentence squeezes into the margin",
      ],
      correct: 0,
    },
    reteach:
      "Use the four-point S-S-S-L check before handing your paragraph to a partner: Sit, Size, Space, Last line. Sit means every letter touches the bottom line cleanly. Size means tall letters stand clearly taller than small letters and tail letters dip below. Space means letters inside a word stay cozy while separate words have a clean finger-width lane between them. Last line means you pause, relax your grip, and give the final sentence the exact same care you gave sentence one.",
    transfer: {
      setting: "Science fair display note",
      prompt: "You are writing a four-sentence paragraph by hand for a science fair display card about magnets so visiting families can read it easily. Which plan keeps the whole card readable?",
      choices: [
        "Squeeze all four sentences onto the top two lines so the bottom stays empty",
        "Write in all capital letters without spaces between words",
        "Keep letter heights, baseline alignment, and word spacing even from the opening line through the final period",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate reviews two handwritten drafts of a paragraph about a rain gauge. Which feature shows consistent legibility across a full paragraph?",
      choices: [
        "Neat first line followed by crowded, shrinking words across the bottom half",
        "Uniform letter formation, steady baseline contact, and even word spacing maintained from start to finish",
        "Large decorated capital letters paired with slanted, overlapping lowercase words",
      ],
      correct: 1,
      rubric: {
        what: "handwriting a full original paragraph that a classmate can read aloud without asking about any word",
        notYet: "Produces uneven letter shapes or missing word spaces so a reader repeatedly stops to ask what words say.",
        partly: "Writes the opening sentences legibly yet loses consistent spacing, baseline alignment, or letter size near the end of the paragraph.",
        yes: "Handwrites a full original paragraph with steady letter size, clear formation, baseline alignment, and word spacing so a peer reads it aloud smoothly at the learner's own pace.",
      },
    },
  },

  "aivo.writing.3.use-word-prediction": {
    materials: "tablet, laptop, or AAC device with word-prediction bar enabled, dry-erase target word cards, and sentence drafting sheet",
    stimulus:
      "Word Prediction Bar Simulation\nSentence in progress: 'The museum displayed a giant _____ skeleton.'\nLetters typed so far: 'din'\nPrediction choices shown: [1: dinner]  [2: dining]  [3: dinosaur]\nNext sentence: 'We packed raincoats _____ the clouds looked gray.'\nLetters typed so far: 'be'\nPrediction choices shown: [1: before]  [2: behind]  [3: below]",
    teach:
      "Word prediction on a keyboard or AAC device helps you spell longer words accurately and stay focused on your ideas. Type the first two or three letters of the word you want, then pause and read every option in the prediction bar carefully instead of tapping the first match by reflex. When you type 'din' for a museum skeleton, scanning lets you select 'dinosaur' instead of 'dinner'. If your target word does not appear yet—like typing 'be' when you want 'because'—simply type the next letter ('c') so the prediction list narrows down to the exact word you meant.",
    guided: {
      prompt: "In the first simulation sentence about the museum skeleton, you typed 'din' and see 'dinner', 'dining', and 'dinosaur'. What is the smart next move?",
      choices: [
        "Scan the list and select 'dinosaur' because it matches the meaning of your sentence",
        "Tap 'dinner' right away because it sits in the first slot",
        "Erase the whole sentence and choose a shorter animal name",
      ],
      correct: 0,
      hint: "Read all three words on the prediction bar and match the one that fits a museum skeleton.",
    },
    practice: {
      prompt: "Look at the second simulation sentence about packing raincoats. You want the word 'because', typed 'be', and the bar shows 'before', 'behind', and 'below'. What should you do next?",
      choices: [
        "Tap 'before' anyway because it starts with the same two letters",
        "Type the next letter 'c' so the prediction list updates with closer matches",
        "Turn off word prediction and skip the connecting word",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each word-prediction situation to the action that gets the intended word into your draft.",
      pairs: [
        ["Typed 'ele' for 'elephant'; bar shows 'element', 'elephant', 'elevator'", "Select 'elephant' from the bar"],
        ["Typed 'wh' for 'whisper'; bar shows 'what', 'when', 'where'", "Type the next letter 'i' to narrow the list"],
        ["Tapped 'dessert' by mistake instead of 'desert' in a cactus report", "Back up and recheck spelling and meaning"],
        ["Typed 'fr' for 'friendly'; bar shows 'friend', 'friendly', 'friday'", "Pick the exact form 'friendly' with its ending"],
      ],
    },
    check: {
      prompt: "While drafting a report on an AAC device, Priya wants to write 'The caterpillar spun a chrysalis.' She types 'cat' and sees 'catch', 'caterpillar', and 'category'. Why should she check the ending of each prediction before selecting?",
      choices: [
        "Because prediction bars always list nouns last",
        "Because tapping the longest word is always right",
        "Because several words share the same opening letters while carrying very different meanings",
      ],
      correct: 2,
    },
    reteach:
      "Follow the three-step Type-Scan-Decide routine whenever you use word prediction. Step 1, Type: enter the first two or three sounds you hear in your word. Step 2, Scan: read or listen to all options in the suggestion bar from left to right. Step 3, Decide: if your exact word—with the right meaning and ending—is there, select it; if not, keep typing one more letter and scan again. Checking the word inside your sentence keeps look-alike words like 'quiet' and 'quite' from sneaking in.",
    transfer: {
      setting: "Class science blog comment",
      prompt: "You are typing a comment on the class science blog: 'Our solar oven melted the marshmallow completely.' After typing 'com', the prediction bar shows 'come', 'common', and 'computer'. How should you continue?",
      choices: [
        "Choose 'common' so you do not have to type another letter",
        "Keep typing 'p' and 'l' so 'completely' appears in the prediction bar before selecting",
        "Delete 'com' and press the space bar twice",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer wants the word 'adventure' in a story, types 'adv', sees 'advice', 'advise', and 'adventure', and needs to pick wisely. Which behavior best demonstrates effective word-prediction use?",
      choices: [
        "Reading all three predictions, confirming 'adventure' fits the sentence meaning, and selecting it cleanly",
        "Clicking the first suggestion 'advice' without checking the letters after 'adv'",
        "Ignoring the prediction list completely even when the exact target word appears",
      ],
      correct: 0,
      rubric: {
        what: "typing opening letters and accurately selecting or refining predictions on a keyboard or AAC device",
        notYet: "Selects the first prediction automatically without checking meaning or stops when the target word is not listed on the first two letters.",
        partly: "Scans and selects visible predictions accurately yet needs reminders to type another letter when the intended word is not yet offered.",
        yes: "Types opening letters, scans or listens to the prediction list, selects the intended word accurately, and keeps typing when the target word is not yet shown.",
      },
    },
  },

  // =========================================================================
  // SENTENCE CONSTRUCTION: GRAMMAR & USAGE — L.3.1 (10 skills)
  // =========================================================================

  "ccss.writing.3.l.1": {
    materials: "three-color grammar editing pencils (subject-verb, pronoun, tense), mixed-sentence checklist, and printed draft passage",
    stimulus:
      "Draft — The Neighborhood Creek Cleanup\n(1) Last Saturday, twenty volunteers gathered at Maple Creek with heavy gloves. (2) Maya and Leo carried blue buckets, and they fills them with plastic bottles. (3) Because the muddy bank was slippery, each helper watched their footing carefully. (4) By noon, the creek looked bright and clean.",
    teach:
      "Standard English grammar holds an entire passage together, whether a sentence is simple, compound, or complex. Even when you stretch a sentence with 'and' or 'because', every clause still needs three agreements working at once: each verb must match its subject in number, every pronoun must match the noun it refers to, and your verb tense must stay steady on the same timeline unless time truly shifts. Reading one sentence at a time and checking each clause separately keeps hidden mismatches out of longer sentences.",
    guided: {
      prompt: "Read sentence (2) of 'The Neighborhood Creek Cleanup': 'Maya and Leo carried blue buckets, and they fills them with plastic bottles.' Which edit fixes the grammar while keeping the past timeline?",
      choices: [
        "Change 'carried' to 'carries' so both verbs end in -s",
        "Change 'fills' to 'filled' so it agrees with 'they' and matches the past tense of 'carried'",
        "Change 'they' to 'it' so it matches 'fills'",
      ],
      correct: 1,
      hint: "Look at the second part of the compound sentence: 'they' is plural and the cleanup happened last Saturday.",
    },
    practice: {
      prompt: "Look at sentence (3) of 'The Neighborhood Creek Cleanup': 'Because the muddy bank was slippery, each helper watched their footing carefully.' How can you revise the clause so the plural noun and pronoun agree cleanly in Grade 3 standard English?",
      choices: [
        "Because the muddy bank were slippery, all helpers watched his footing carefully.",
        "Because the muddy bank is slippery, each helper watches their footing carefully.",
        "Because the muddy bank was slippery, the helpers watched their footing carefully.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each flawed sentence from a student draft to the exact grammar fix it needs.",
      pairs: [
        ["The ducks swims across the pond while the heron waits.", "Make plural verb match subject: 'swim'"],
        ["When Jonas opened the cage, the hamsters run out.", "Keep past tense consistent: 'ran'"],
        ["Before the rain started, Tessa packed our umbrella for herself.", "Match pronoun to Tessa: 'her umbrella'"],
        ["The bikes leaned against the fence, and it looked rusty.", "Match plural pronoun to bikes: 'they looked'"],
      ],
    },
    check: {
      prompt: "Which short passage keeps subject-verb agreement, pronoun agreement, and verb tense consistent across simple, compound, and complex sentences?",
      choices: [
        "The robots whirred to life. When the students pressed the green switches, the gears spun smoothly, and they rolled across the mat.",
        "The robots whirred to life. When the students presses the green switches, the gears spun smoothly, and it rolled across the mat.",
        "The robots whirs to life. When the students pressed the green switches, the gears spin smoothly, and they rolled across the mat.",
      ],
      correct: 0,
    },
    reteach:
      "When you edit a paragraph with mixed sentence kinds, break each long sentence at joining words like 'and', 'but', 'when', or 'because' and run a three-check scan on every piece. First, point to the subject and verb: do singular subjects have singular verbs and plural subjects have plural verbs? Second, draw an arrow from every pronoun back to its noun: do they match in number? Third, check the timeline: if the story starts 'Yesterday' or 'Last Saturday', make sure every action stays in the past tense.",
    transfer: {
      setting: "School newspaper garden update",
      prompt: "A reporter drafted this complex sentence for the school paper: 'Although the tomato plants grows slowly in April, it produces bright red fruit by July.' Which revision makes every grammar piece match?",
      choices: [
        "Although the tomato plants grew slowly in April, it produce bright red fruit by July.",
        "Although the tomato plant grow slowly in April, they produces bright red fruit by July.",
        "Although the tomato plants grow slowly in April, they produce bright red fruit by July.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Select the edited version of this draft that fixes every grammar error across all sentence kinds: 'Yesterday our kite caught a gust. It rose over the oaks, and the kids cheers loudly because they sees the bright tail.'",
      choices: [
        "Yesterday our kite caught a gust. They rose over the oaks, and the kids cheered loudly because they saw the bright tail.",
        "Yesterday our kite caught a gust. It rose over the oaks, and the kids cheered loudly because they saw the bright tail.",
        "Yesterday our kite catch a gust. It rose over the oaks, and the kids cheered loudly because it saw the bright tail.",
      ],
      correct: 1,
      rubric: {
        what: "applying consistent agreement, tenses, and word forms across simple, compound, and complex sentences",
        notYet: "Leaves multiple subject-verb, pronoun, or tense mismatches unedited inside compound or complex sentences.",
        partly: "Fixes grammar errors in simple sentences yet misses a verb tense shift or pronoun mismatch in a second clause.",
        yes: "Writes and edits passages of mixed sentence kinds with consistent subject-verb agreement, pronoun-antecedent agreement, and verb tenses throughout.",
      },
    },
  },

  "ccss.writing.3.l.1a": {
    materials: "five-color part-of-speech job cards (Noun, Pronoun, Verb, Adjective, Adverb) and sentence-strip highlighters",
    stimulus:
      "Sentence Lab — Pottery Studio\nSentence 1: The careful potter shaped wet clay smoothly on the spinning wheel.\nSentence 2: She lifted the bowl gently and placed it beside the tall kiln.",
    teach:
      "Every word in a sentence holds a specific job. Nouns name people, places, things, or ideas ('potter', 'clay', 'kiln'), and pronouns stand in for a noun already named so we do not repeat it ('she' stands for 'potter'; 'it' stands for 'bowl'). Verbs show the action or state of being ('shaped', 'lifted', 'placed'). Adjectives describe nouns by telling what kind or which one ('careful' describes 'potter'; 'wet' describes 'clay'), while adverbs describe verbs by telling how, when, or where ('smoothly' tells how she shaped; 'gently' tells how she lifted).",
    guided: {
      prompt: "In Sentence 1 of 'Pottery Studio' ('The careful potter shaped wet clay smoothly on the spinning wheel'), what part of speech is 'smoothly' and what exact job does it do?",
      choices: [
        "It is a noun naming the wooden pottery tool",
        "It is an adjective describing the noun 'wheel'",
        "It is an adverb telling how the potter performed the verb 'shaped'",
      ],
      correct: 2,
      hint: "Ask yourself which word 'smoothly' describes—does it describe a thing or an action?",
    },
    practice: {
      prompt: "Look at Sentence 2 of 'Pottery Studio': 'She lifted the bowl gently and placed it beside the tall kiln.' What is the exact job of the pronoun 'it' in this sentence?",
      choices: [
        "It replaces the noun 'bowl' so the writer does not have to repeat 'the bowl'",
        "It acts as the verb showing what the potter did with her hands",
        "It describes the height of the kiln like an adjective",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each highlighted word from the Pottery Studio sentences to its part of speech and specific job.",
      pairs: [
        ["'careful' (before 'potter')", "Adjective describing the noun 'potter'"],
        ["'shaped' (after 'potter')", "Verb showing the main action"],
        ["'She' (opening Sentence 2)", "Pronoun standing in for 'potter'"],
        ["'gently' (after 'bowl')", "Adverb telling how she lifted"],
      ],
    },
    check: {
      prompt: "Read this sentence: 'Bright lanterns glowed softly above the crowded plaza.' Which explanation accurately names a word's part of speech and job?",
      choices: [
        "'Bright' is an adverb because it tells how the lanterns glowed",
        "'Softly' is an adverb because it tells how the lanterns performed the action 'glowed'",
        "'Crowded' is a verb because it ends in the letters -ed",
      ],
      correct: 1,
    },
    reteach:
      "When a word's job feels slippery, run the job-question test instead of guessing from its spelling alone. Ask 'Who or what is this naming?' for a noun, and 'Which noun does this shortcut replace?' for a pronoun. Ask 'What action happens here?' for a verb. Then ask 'Does this describing word tell about a noun?' (adjective, like 'tall kiln') or 'Does it tell how, when, or where an action happens?' (adverb, like 'lifted gently').",
    transfer: {
      setting: "Field trip journal caption",
      prompt: "On a zoo photo caption, Marco wrote: 'The curious otter balanced a flat stone neatly on its chest.' Which choice correctly identifies the word 'flat' and its role?",
      choices: [
        "An adjective describing what kind of stone the otter held",
        "A pronoun taking the place of the word 'otter'",
        "An adverb telling when the otter balanced the stone",
      ],
      correct: 0,
    },
    show: {
      prompt: "In the sentence 'The young violinist practiced difficult scales daily before she bowed', which analysis explains two words' jobs accurately?",
      choices: [
        "'Difficult' is an adverb telling how she played, and 'she' is a noun naming the music stand",
        "'Practiced' is an adjective describing 'scales', and 'daily' is a pronoun replacing 'violinist'",
        "'Daily' is an adverb telling how often she practiced, and 'she' is a pronoun replacing 'violinist'",
      ],
      correct: 2,
      rubric: {
        what: "identifying nouns, pronouns, verbs, adjectives, and adverbs and explaining each word's job in a sentence",
        notYet: "Confuses parts of speech or names a label without connecting the word to its job in the sentence.",
        partly: "Labels nouns and verbs accurately yet mixes up adjectives with adverbs or does not specify which noun a pronoun replaces.",
        yes: "Accurately labels nouns, pronouns, verbs, adjectives, and adverbs and clearly explains the exact job a chosen word performs in the sentence.",
      },
    },
  },

  "ccss.writing.3.l.1b": {
    materials: "plural-rule sorting mat (Add -s, Add -es, Change y to -ies, Irregular Plurals) and dry-erase noun cards",
    stimulus:
      "Museum Inventory Notes\nRegular patterns: one fossil -> two fossils; one brush -> two brushes; one berry -> two berries.\nIrregular patterns: one child -> three children; one mouse -> four mice; one tooth -> twelve teeth; one goose -> six geese; one deer -> five deer; one leaf -> many leaves.",
    teach:
      "Most English nouns become plural by following dependable regular rules: add '-s' to most nouns ('fossils'), add '-es' after s, x, z, ch, or sh ('brushes', 'boxes'), and change a consonant-plus-y ending to '-ies' ('berries'). Other common nouns are irregular—they change inside the word ('mouse' to 'mice', 'tooth' to 'teeth'), change their ending ('child' to 'children', 'leaf' to 'leaves'), or stay the exact same in singular and plural ('deer', 'sheep'). Knowing both regular rules and irregular patterns stops made-up plurals like 'childs' or 'mouses' from slipping into your drafts.",
    guided: {
      prompt: "You are writing about a woodland scene with more than one 'fox' and more than one 'deer'. Which pair gives both correct plurals?",
      choices: [
        "foxes and deer",
        "foxs and deers",
        "foxies and deer",
      ],
      correct: 0,
      hint: "Words ending in 'x' take '-es', while 'deer' is an irregular plural that stays unchanged.",
    },
    practice: {
      prompt: "Which sentence uses both a regular plural noun and an irregular plural noun correctly?",
      choices: [
        "Three woman carried heavy boxs into the library.",
        "Three womens carried heavy boxies into the library.",
        "Three women carried heavy boxes into the library.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each singular noun to its standard plural form.",
      pairs: [
        ["bench", "benches"],
        ["puppy", "puppies"],
        ["child", "children"],
        ["goose", "geese"],
      ],
    },
    check: {
      prompt: "A draft states: 'Two tiny mouses nibbled dry leafs beneath the wooden benches.' Which revision fixes every incorrect plural noun?",
      choices: [
        "Two tiny mouse nibbled dry leafes beneath the wooden benchs.",
        "Two tiny mice nibbled dry leaves beneath the wooden benches.",
        "Two tiny mices nibbled dry leaves beneath the wooden benchies.",
      ],
      correct: 1,
    },
    reteach:
      "Sort tricky plurals into two buckets on your desk: Rule-Followers and Rule-Breakers. For Rule-Followers, check the last letter: hissing endings (s, x, z, ch, sh) take '-es' because an extra syllable makes them sayable ('dishes', 'watches'); consonant + 'y' trades 'y' for '-ies' ('cities'). For Rule-Breakers, listen to the word aloud in a sentence—'my two feet hurt' and 'the children laughed' sound right to your ear, while 'foots' and 'childs' immediately raise a red flag.",
    transfer: {
      setting: "Natural history exhibit sign",
      prompt: "You are writing a label for an exhibit displaying shark jaws and fossils from five valleys. Which phrase spells both plural nouns accurately?",
      choices: [
        "Sharp shark teeth from five rocky valleys",
        "Sharp shark tooths from five rocky vallies",
        "Sharp shark teeths from five rocky valleyes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Choose the sentence that correctly forms every regular and irregular plural noun from the base words 'loaf', 'shelf', 'knife', and 'child'.",
      choices: [
        "The childs placed warm loafs beside the knifes on the shelfs.",
        "The children placed warm loaves beside the knifes on the shelfes.",
        "The children placed warm loaves beside the knives on the shelves.",
      ],
      correct: 2,
      rubric: {
        what: "forming and using regular and irregular plural nouns accurately",
        notYet: "Adds plain '-s' to irregular or '-es'/'-ies' nouns, producing forms like 'childs', 'tooths', or 'boxs'.",
        partly: "Forms regular plurals accurately yet still misses irregular plural spellings such as 'mice', 'women', or 'leaves'.",
        yes: "Selects and writes standard regular and irregular plural nouns accurately inside original sentences.",
      },
    },
  },

  "ccss.writing.3.l.1c": {
    materials: "two-column T-chart (Concrete Nouns / Abstract Nouns), picture-and-idea word cards, and sentence frames",
    stimulus:
      "Idea Jar vs. Backpack List\nThings in a backpack (concrete nouns): compass, whistle, raincoat, notebook, apple.\nThings in an idea jar (abstract nouns): curiosity, patience, childhood, bravery, honesty, friendship.",
    teach:
      "You already know nouns name people, places, and things you can see or touch, like a 'compass' or a 'notebook'. Third-grade writers also use abstract nouns—nouns that name ideas, qualities, feelings, or stages of life that you cannot hold in your hand, such as 'childhood', 'courage', 'patience', and 'honesty'. Be careful not to mix up an abstract noun with an adjective: 'brave' describes a person (adjective), whereas 'bravery' or 'courage' names the quality itself (abstract noun).",
    guided: {
      prompt: "Look at the Idea Jar and Backpack List. Which word is an abstract noun naming something you cannot physically touch?",
      choices: [
        "whistle",
        "patience",
        "compass",
      ],
      correct: 1,
      hint: "Ask which word names an inner quality rather than an object you can put inside a backpack.",
    },
    practice: {
      prompt: "Which sentence uses an abstract noun correctly as the name of an idea or quality?",
      choices: [
        "Growing tomatoes from tiny seeds taught our class real patience.",
        "The patient gardener watered each wooden planter box.",
        "Our orange watering can rested near the sunny greenhouse door.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each noun into whether it is a concrete noun you can sense directly or an abstract noun naming an idea or feeling.",
      pairs: [
        ["lantern", "Concrete noun"],
        ["courage", "Abstract noun"],
        ["childhood", "Abstract noun"],
        ["pebble", "Concrete noun"],
      ],
    },
    check: {
      prompt: "Devon wants to replace the blank with an abstract noun: 'Sharing the last map showed true _____.' Which choice is an abstract noun rather than an adjective?",
      choices: [
        "generous",
        "helpful",
        "kindness",
      ],
      correct: 2,
    },
    reteach:
      "Try the Cardboard Box test to tell concrete and abstract nouns apart. Ask yourself, 'Could I place this item inside a cardboard box or point to it with my finger?' You can put a 'helmet' or a 'feather' inside a box, so those are concrete nouns. You cannot put 'freedom', 'curiosity', or 'trust' inside a box, yet you can still put 'the' or 'my' in front of them ('her curiosity', 'our trust'), which proves they are abstract nouns.",
    transfer: {
      setting: "Book review reflection",
      prompt: "You are writing a book review about a girl who speaks up for a new classmate. Which sentence uses an abstract noun to name the theme?",
      choices: [
        "The main character sat beside a blue locker near the stairs.",
        "The story celebrates the power of honesty and friendship.",
        "The main character was very honest and friendly at lunch.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer wants to revise 'The hikers felt proud when they reached the ridge' so it features an abstract noun. Which revision includes an abstract noun?",
      choices: [
        "A wave of pride filled the hikers when they reached the ridge.",
        "The proud hikers waved from the windy mountain ridge.",
        "The hikers climbed the steep ridge with heavy boots.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing abstract nouns from concrete nouns and adjectives, and using abstract nouns in sentences",
        notYet: "Picks concrete objects or adjectives like 'brave' instead of abstract nouns like 'bravery' or 'courage'.",
        partly: "Sorts familiar abstract nouns like 'love' or 'fun' yet needs help distinguishing abstract nouns from matching adjectives in sentences.",
        yes: "Reliably sorts concrete and abstract nouns and uses abstract nouns naturally and accurately in original writing.",
      },
    },
  },

  "ccss.writing.3.l.1d": {
    materials: "verb transformation flip cards (Base / Past Form), regular vs. irregular anchor poster, and sentence editing strips",
    stimulus:
      "Verb Workshop — Treehouse Project\nRegular verbs add -ed or -d for past: hammer -> hammered, measure -> measured, paint -> painted.\nIrregular verbs change spelling inside: build -> built, draw -> drew, bring -> brought, hold -> held, cut -> cut.",
    teach:
      "Most English verbs are regular, which means they show past action simply by adding '-ed' or '-d' to the base word, like 'hammered' and 'measured'. Many of the verbs we use most often, however, are irregular: they do not take '-ed' at all. Instead, an irregular verb shifts its vowel ('draw' to 'drew', 'swim' to 'swam'), changes its ending ('build' to 'built', 'bring' to 'brought'), or keeps the exact same spelling ('cut' to 'cut'). Learning irregular verb forms helps you avoid nonstandard forms like 'builded' or 'drawed' in your writing.",
    guided: {
      prompt: "Look at the Treehouse Project workshop list. Which sentence uses the past form of both 'measure' and 'build' accurately?",
      choices: [
        "Dad measured the cedar boards while we builded the railing.",
        "Dad measure the cedar boards while we built the railing.",
        "Dad measured the cedar boards while we built the railing.",
      ],
      correct: 2,
      hint: "'Measure' is regular, while 'build' is an irregular verb listed on the workshop card.",
    },
    practice: {
      prompt: "Which sentence fixes the irregular verb error in 'Nora bringed her compass and sketched the trail map'?",
      choices: [
        "Nora brang her compass and sketch the trail map.",
        "Nora brought her compass and sketched the trail map.",
        "Nora broughted her compass and sketched the trail map.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each base verb to its correct standard past-tense form.",
      pairs: [
        ["climb (regular)", "climbed"],
        ["catch (irregular)", "caught"],
        ["grow (irregular)", "grew"],
        ["bake (regular)", "baked"],
      ],
    },
    check: {
      prompt: "A classmate wrote: 'Last winter, Elena knitted a blue scarf and gived it to her neighbor.' Which revision fixes the irregular verb?",
      choices: [
        "Last winter, Elena knitted a blue scarf and gave it to her neighbor.",
        "Last winter, Elena knit a blue scarf and gaved it to her neighbor.",
        "Last winter, Elena knitted a blue scarf and give it to her neighbor.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you write about something that already happened, pause on each verb and ask, 'Does this verb follow the -ed pattern, or is it an irregular changer?' Regular verbs sound completely natural with '-ed': 'painted', 'folded', 'climbed'. Irregular verbs sound clunky with '-ed'—nobody says 'goed', 'swimmed', or 'writed' in standard English; we say 'went', 'swam', and 'wrote'. Keep a personal irregular-verb reference strip inside your writing folder to double-check tricky verbs during editing.",
    transfer: {
      setting: "Campfire story journal",
      prompt: "While editing a camping story, you spot the sentence: 'We pitched our green tent and then we eated marshmallows after the owls flyed past.' Which edit corrects both irregular verbs ('eat' and 'fly')?",
      choices: [
        "We pitched our green tent and then we eated marshmallows after the owls flied past.",
        "We pitched our green tent and then we eaten marshmallows after the owls flow past.",
        "We pitched our green tent and then we ate marshmallows after the owls flew past.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Choose the sentence in which every regular and irregular past-tense verb is formed accurately.",
      choices: [
        "The baker mixed the dough, rolled thin circles, and putted them on the tray.",
        "The baker mixed the dough, rolled thin circles, and slid them into the warm oven.",
        "The baker mixxed the dough, rolled thin circles, and slided them into the warm oven.",
      ],
      correct: 1,
      rubric: {
        what: "forming and correcting regular and irregular verbs accurately in sentences",
        notYet: "Adds '-ed' to common irregular verbs (such as 'goed', 'bringed', or 'drawed') without noticing the mismatch.",
        partly: "Uses regular '-ed' verbs accurately and fixes common irregulars like 'went', yet still regularizes less familiar irregular verbs.",
        yes: "Consistently supplies and corrects both regular and irregular verb forms across drafted and edited sentences.",
      },
    },
  },

  "ccss.writing.3.l.1e": {
    materials: "three-column timeline mat (Past / Present / Future), time-clue signal cards, and verb-strip tiles",
    stimulus:
      "School Weather Station Log\nYesterday (past): Our third-grade team measured two inches of rain.\nEvery morning (present): Our third-grade team measures the temperature at eight o'clock.\nTomorrow (future): Our third-grade team will measure the wind direction after lunch.",
    teach:
      "Simple verb tenses place an action cleanly on a timeline so readers know whether it already happened, happens now or regularly, or has not happened yet. Simple past tense usually adds '-ed' or uses an irregular past form ('measured', 'saw') to match clues like 'yesterday' or 'last week'. Simple present tense uses the base verb or adds '-s' for a singular subject ('measures', 'records') to match clues like 'today' or 'every morning'. Simple future tense puts the helping verb 'will' right before the base verb ('will measure', 'will record') to match clues like 'tomorrow' or 'next Friday'.",
    guided: {
      prompt: "Look at the School Weather Station Log. Which simple tense form of 'sketch' completes this sentence: 'Next Thursday, our science group _____ the cloud shapes from the courtyard'?",
      choices: [
        "will sketch",
        "sketched",
        "sketches",
      ],
      correct: 0,
      hint: "Notice the opening time clue 'Next Thursday'—it points to an event that has not happened yet.",
    },
    practice: {
      prompt: "Which set correctly displays the simple past, simple present (for 'he'), and simple future forms of the verb 'plant'?",
      choices: [
        "will plant, planted, plants",
        "planted, plants, will plant",
        "plant, planted, will planted",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each sentence to the simple verb tense its verb and time clue express.",
      pairs: [
        ["Last autumn, our class pressed bright maple leaves.", "Simple past tense"],
        ["Every Tuesday, Maya waters the window herbs.", "Simple present tense"],
        ["Next spring, we will harvest crunchy radishes.", "Simple future tense"],
        ["Yesterday afternoon, the thermometer dropped ten degrees.", "Simple past tense"],
      ],
    },
    check: {
      prompt: "Read this sentence carefully: 'Every afternoon at three o'clock, the crossing guard _____ traffic for students.' Which verb form fits the present-tense time clue?",
      choices: [
        "will guide",
        "guided",
        "guides",
      ],
      correct: 2,
    },
    reteach:
      "Draw a simple arrow across the top of your scratch paper labeled Past on the left, Present in the middle, and Future on the right. Circle the time-clue phrase in your sentence first—words like 'last night' point left (past), words like 'each morning' or 'now' point to the middle (present), and words like 'next month' or 'soon' point right (future). Then check your verb: past uses '-ed' or its irregular form, present uses the plain or '-s' form, and future always brings 'will' along in front of the plain base verb.",
    transfer: {
      setting: "Class field trip permission note",
      prompt: "You are helping draft a parent newsletter about a planetarium visit happening next Wednesday. Which sentence places the verb cleanly in simple future tense?",
      choices: [
        "Next Wednesday, our class walked into the dome and watched a star show.",
        "Next Wednesday, our class will visit the dome and will watch a star show.",
        "Next Wednesday, our class visits the dome and watched a star show.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer drafted three timeline entries about a school mural using the verb 'mix'. Which trio forms simple past, simple present, and simple future accurately?",
      choices: [
        "Yesterday we mixed blue paint. Today we mix green paint. Tomorrow we will mix yellow paint.",
        "Yesterday we mix blue paint. Today we mixed green paint. Tomorrow we will mixed yellow paint.",
        "Yesterday we will mix blue paint. Today we mixes green paint. Tomorrow we mixed yellow paint.",
      ],
      correct: 0,
      rubric: {
        what: "forming and selecting simple past, present, and future verb tenses to match sentence time clues",
        notYet: "Uses the same verb tense regardless of time clues or combines 'will' with an '-ed' ending such as 'will walked'.",
        partly: "Forms past and future tenses accurately in isolation yet leaves a tense mismatch when time clues shift across sentences.",
        yes: "Builds all three simple tenses accurately and selects the tense that matches time clues inside original writing.",
      },
    },
  },

  "ccss.writing.3.l.1f": {
    materials: "subject-verb and pronoun-arrow editing cards, two-color highlighter markers, and agreement anchor strip",
    stimulus:
      "Draft — Harbor Kayak Club\nSubject-Verb rule: One kayak glides smoothly. Two kayaks glide smoothly.\nPronoun-Antecedent rule: Hannah adjusted her paddle. The instructors checked their whistles. The wooden dock creaked under its ropes.",
    teach:
      "Every sentence works like a balanced team where matching parts agree in number. For subject-verb agreement in the present tense, a singular subject pairs with a verb ending in '-s' or '-es' ('The kayak glides'), while a plural subject pairs with the base verb without '-s' ('Two kayaks glide'). For pronoun-antecedent agreement, draw a mental arrow from every pronoun ('he', 'she', 'it', 'they', 'his', 'her', 'its', 'their') back to the noun it replaces—its antecedent. If the antecedent is singular, use a singular pronoun ('Hannah' -> 'her'); if plural, use a plural pronoun ('instructors' -> 'their').",
    guided: {
      prompt: "Read this sentence from a kayak draft: 'The sea gulls _____ over the wooden pier while Marcus secures _____ life vest.' Which pair creates both agreements accurately?",
      choices: [
        "circles / their",
        "circle / his",
        "circles / his",
      ],
      correct: 1,
      hint: "'Sea gulls' is plural (more than one), and 'Marcus' is one person.",
    },
    practice: {
      prompt: "A draft states: 'The compass needles points north, so hikers trust it on cloudy trails.' Which revision fixes both the verb and the pronoun?",
      choices: [
        "The compass needles points north, so hikers trust them on cloudy trails.",
        "The compass needle point north, so hikers trust it on cloudy trails.",
        "The compass needles point north, so hikers trust them on cloudy trails.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sentence beginning to the ending that keeps subject-verb and pronoun agreement accurate.",
      pairs: [
        ["The red squirrel hides", "acorns inside its hollow oak."],
        ["Both red squirrels hide", "acorns inside their hollow oak."],
        ["Clara repairs", "the loose chain on her bicycle."],
        ["Clara and Noah repair", "the loose chains on their bicycles."],
      ],
    },
    check: {
      prompt: "Which sentence maintains both accurate subject-verb agreement and accurate pronoun-antecedent agreement?",
      choices: [
        "Each librarian sorts returned books and places them on rolling carts.",
        "Each librarian sort returned books and places it on rolling carts.",
        "The librarians sorts returned books and place it on rolling carts.",
      ],
      correct: 0,
    },
    reteach:
      "Use the One-or-Many finger check whenever you edit a draft. Hold up one finger if the subject is singular—remember the trade-off rule: when the noun does NOT have an '-s' ('the lantern'), the present verb usually DOES take '-s' ('glows'), and its pronoun stays singular ('it'). Hold up several fingers if the subject is plural—when the noun ALREADY has an '-s' ('the lanterns'), the present verb drops '-s' ('glow'), and its pronoun becomes plural ('they' or 'them').",
    transfer: {
      setting: "Bird-feeder observation log",
      prompt: "You are revising a hallway chart about classroom bird feeders: 'A yellow finch perch on the brass ring and cracks seeds with their beak.' Which corrected line makes every part agree?",
      choices: [
        "A yellow finch perch on the brass ring and crack seeds with its beak.",
        "The yellow finches perches on the brass ring and cracks seeds with their beaks.",
        "A yellow finch perches on the brass ring and cracks seeds with its beak.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Choose the sentence that corrects every subject-verb and pronoun-antecedent error in 'The origami cranes hangs from cotton threads, and it twirls near the window.'",
      choices: [
        "The origami cranes hangs from cotton threads, and they twirl near the window.",
        "The origami cranes hang from cotton threads, and they twirl near the window.",
        "The origami cranes hang from cotton threads, and it twirls near the window.",
      ],
      correct: 1,
      rubric: {
        what: "maintaining subject-verb agreement and pronoun-antecedent agreement across sentences",
        notYet: "Pairs plural subjects with '-s' verbs or matches plural nouns with singular pronouns like 'it' without noticing.",
        partly: "Corrects subject-verb mismatches reliably yet overlooks a pronoun that does not match its antecedent in number.",
        yes: "Edits and writes original sentences in which every verb agrees with its subject and every pronoun matches its antecedent cleanly.",
      },
    },
  },

  "ccss.writing.3.l.1g": {
    materials: "comparison ladder chart (Two Things: -er / more; Three or More: -est / most) and adjective/adverb sorting strips",
    stimulus:
      "Comparing Guide — Science Bridge Test\nShort adjectives/adverbs (1 syllable, or 2 syllables ending in -y):\n  Two bridges -> stronger, heavier, earlier\n  Three or more bridges -> strongest, heaviest, earliest\nLonger adjectives and -ly adverbs:\n  Two bridges -> more flexible, more steadily\n  Three or more bridges -> most flexible, most steadily\nNever double up: write 'taller', never 'more taller'.",
    teach:
      "Comparative and superlative adjectives and adverbs let writers compare fairly and precisely. Count how many items or actions you are comparing first: use the comparative form ('-er' or 'more') when comparing exactly two things, and use the superlative form ('-est' or 'most') when comparing three or more. Then check the word itself: short one-syllable words and two-syllable words ending in '-y' take '-er' and '-est' ('brighter', 'heaviest'), whereas longer adjectives and adverbs ending in '-ly' take 'more' and 'most' ('more careful', 'most smoothly'). Never stack both forms together—avoid 'more stronger' or 'most heaviest'.",
    guided: {
      prompt: "You are comparing TWO paper bridges built in science class. Which sentence chooses the accurate comparative form of the adverb 'steadily'?",
      choices: [
        "Bridge B held pennies steadiliest than Bridge A.",
        "Bridge B held pennies most steadily than Bridge A.",
        "Bridge B held pennies more steadily than Bridge A.",
      ],
      correct: 2,
      hint: "Only two bridges are compared, and 'steadily' is an adverb ending in '-ly'.",
    },
    practice: {
      prompt: "Four pumpkins grew in the school garden. Which sentence uses the correct superlative form to pick the top one?",
      choices: [
        "The pumpkin near the south fence grew the heaviest of all four.",
        "The pumpkin near the south fence grew the heavier of all four.",
        "The pumpkin near the south fence grew the most heaviest of all four.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each comparison task to the accurately formed comparative or superlative phrase.",
      pairs: [
        ["Compare TWO oaks using 'tall'", "taller than the maple"],
        ["Compare FIVE oaks using 'tall'", "tallest tree in the grove"],
        ["Compare TWO skaters using 'smoothly'", "more smoothly than before"],
        ["Compare SIX drawings using 'colorful'", "most colorful poster on the wall"],
      ],
    },
    check: {
      prompt: "A writer drafted: 'Between the two clay bowls, Mina's bowl dried more smoother, and she painted it most carefully than Leo.' Which edit corrects both comparison forms?",
      choices: [
        "Between the two clay bowls, Mina's bowl dried smoothest, and she painted it carefuler than Leo.",
        "Between the two clay bowls, Mina's bowl dried smoother, and she painted it more carefully than Leo.",
        "Between the two clay bowls, Mina's bowl dried more smooth, and she painted it most carefully than Leo.",
      ],
      correct: 1,
    },
    reteach:
      "Run a two-question filter before picking a comparison word. Question 1: 'Am I comparing TWO or THREE-OR-MORE?' Two gets the 'r' family ('-er' or 'more'); three-or-more gets the 'st' family ('-est' or 'most'). Question 2: 'Is this a short word or a longer / -ly word?' Short words snap '-er' or '-est' directly onto their tails ('sooner', 'soonest'); longer words and '-ly' adverbs invite 'more' or 'most' in front ('more quietly', 'most quietly'). Pick ONE tool only—never both at once.",
    transfer: {
      setting: "Classroom mineral chart",
      prompt: "You tested three rocks—chalk, quartz, and granite—for scratch resistance. Which sentence reports the winner accurately?",
      choices: [
        "Out of all three mineral samples, quartz proved the hardest.",
        "Out of all three mineral samples, quartz proved the harder.",
        "Out of all three mineral samples, quartz proved the most hardest.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which sentence correctly uses both a comparative adjective for two items and a superlative adverb for a whole group?",
      choices: [
        "The cedar birdhouse is more sturdier than the pine one, and Jonah sanded it more neatly of all six builders.",
        "The cedar birdhouse is sturdier than the pine one, and Jonah sanded it neatest than all six builders.",
        "The cedar birdhouse is sturdier than the pine one, and Jonah sanded it most neatly of all six builders.",
      ],
      correct: 2,
      rubric: {
        what: "forming and using comparative and superlative adjectives and adverbs accurately",
        notYet: "Uses double comparisons like 'more taller' or confuses '-er'/'more' with '-est'/'most' regardless of group size.",
        partly: "Applies '-er' and '-est' to short adjectives accurately yet uses '-er'/'-est' on '-ly' adverbs or forgets the two-versus-three-or-more distinction.",
        yes: "Selects and forms '-er'/'-est' and 'more'/'most' accurately for both adjectives and adverbs according to word structure and number of items compared.",
      },
    },
  },

  "ccss.writing.3.l.1h": {
    materials: "two-deck conjunction bridge cards (Coordinating: and, but, or, so; Subordinating: because, although, when, until, if) and clause strips",
    stimulus:
      "Conjunction Bridge Models — Bakery Morning\nCoordinating (joins two equal ideas): The oven warmed up, and the baker dusted the counter with flour.\nSubordinating (makes one idea depend on another): Although the street was still dark, customers lined up for warm pretzels.\nMeaning guide: 'because' gives a reason; 'although' shows a surprise contrast; 'so' shows a result; 'until' marks a time stop.",
    teach:
      "Conjunctions are bridge words that show readers how two ideas fit together. Coordinating conjunctions—like 'and', 'but', 'or', and 'so'—link two equal sentences side by side, each able to stand on its own. Subordinating conjunctions—like 'because', 'although', 'since', 'while', 'when', and 'until'—attach a dependent clause that gives a reason, time, condition, or surprise contrast to the main idea. Choosing the right bridge word changes meaning sharply: 'because' explains why, whereas 'although' signals an unexpected twist.",
    guided: {
      prompt: "Look at the Bakery Morning models. Which subordinating conjunction accurately connects these two ideas to show a surprise contrast: '_____ the frosting looked bright green, it tasted like fresh lime'?",
      choices: [
        "Although",
        "Because",
        "Until",
      ],
      correct: 0,
      hint: "The color looked surprising compared to the delicious taste—check the Meaning guide for surprise contrast.",
    },
    practice: {
      prompt: "Which sentence uses a coordinating conjunction accurately to show that the second idea is the direct RESULT of the first?",
      choices: [
        "The rain barrel overflowed, or we watered the sunflowers.",
        "The rain barrel overflowed, because we watered the sunflowers.",
        "The rain barrel overflowed, so we filled three extra watering cans.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each conjunction to the kind of bridge it builds and the meaning it signals.",
      pairs: [
        ["'because' (subordinating)", "Explains the cause or reason"],
        ["'although' (subordinating)", "Introduces a surprising contrast"],
        ["'or' (coordinating)", "Offers two equal choices"],
        ["'so' (coordinating)", "Shows a result of the first idea"],
      ],
    },
    check: {
      prompt: "A writer wants to join 'The bike lane was closed for repairs' and 'We took the park path instead' using a subordinating conjunction that highlights the reason. Which sentence does that grammatically?",
      choices: [
        "Or the bike lane was closed for repairs, we took the park path instead.",
        "Because the bike lane was closed for repairs, we took the park path instead.",
        "Although the bike lane was closed for repairs, we took the park path instead.",
      ],
      correct: 1,
    },
    reteach:
      "Picture coordinating conjunctions as a flat balance beam between two equal partners: 'We packed coats, AND we brought mittens' (adding), 'We packed coats, BUT the sun came out' (equal contrast), 'We packed coats, SO we stayed warm' (result). Picture subordinating conjunctions as a trailer hitch that hooks a helper clause onto a main truck: 'BECAUSE the trail turned steep' cannot stand alone—it leans on 'we paused for water.' Always check whether the bridge word's meaning matches the real link between your two ideas.",
    transfer: {
      setting: "Robotics club troubleshooting note",
      prompt: "Your robotics team tested a rover: the battery was full, yet the wheels would not spin. Which sentence uses a conjunction that fits this unexpected contrast?",
      choices: [
        "Although the battery read full, the rover's wheels refused to spin.",
        "Because the battery read full, the rover's wheels refused to spin.",
        "Until the battery read full, the rover's wheels refused to spin.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read both pairs joined about a kite flight. Which option shows ONE accurately punctuated coordinating sentence and ONE accurate subordinating sentence?",
      choices: [
        "The string tangled, because we wound it carefully. And the gust lifted the kite, we cheered.",
        "The string tangled, although we untangled it. So the breeze calmed down, the kite stayed aloft.",
        "The string tangled, so we untangled it. Although the breeze calmed down, the kite stayed aloft.",
      ],
      correct: 2,
      rubric: {
        what: "selecting and using coordinating and subordinating conjunctions whose meanings match the relationship between ideas",
        notYet: "Uses 'and' for every link or picks a conjunction whose meaning clashes with the sentence logic (such as 'because' for a contrast).",
        partly: "Uses coordinating conjunctions like 'and' and 'but' accurately yet misuses or leaves fragments with subordinating conjunctions.",
        yes: "Joins ideas accurately with both coordinating and subordinating conjunctions, choosing joiners that match reason, contrast, choice, time, or result.",
      },
    },
  },

  "ccss.writing.3.l.1i": {
    materials: "sentence-blueprint color cards (Simple = 1 blue block; Compound = 2 blue blocks + FANBOYS; Complex = 1 blue block + 1 yellow dependent block)",
    stimulus:
      "Three Ways to Build — Monarch Migration\nSimple: Monarch butterflies fly south each autumn.\nCompound: Monarch butterflies fly south each autumn, and they rest in tall pine trees.\nComplex: When autumn nights grow cool, monarch butterflies fly south toward warmer forests.",
    teach:
      "Skilled third-grade writers mix three sentence blueprints so their paragraphs flow with rhythm instead of sounding choppy. A simple sentence holds one complete thought with a subject and predicate ('Monarch butterflies fly south each autumn.'). A compound sentence joins two complete, independent thoughts with a comma and a coordinating conjunction like 'and', 'but', 'or', or 'so'. A complex sentence pairs one complete independent thought with a dependent clause started by a subordinating word like 'when', 'because', 'while', or 'although'.",
    guided: {
      prompt: "Look at the Monarch Migration models. Which label accurately describes this sentence: 'Because milkweed leaves give caterpillars food, gardeners plant milkweed patches'?",
      choices: [
        "Simple sentence with no joining word",
        "Complex sentence with the subordinating conjunction 'because'",
        "Compound sentence joining two equal thoughts with 'and'",
      ],
      correct: 1,
      hint: "Notice whether 'Because milkweed leaves give caterpillars food' can stand on its own as a complete sentence.",
    },
    practice: {
      prompt: "Which option converts the simple sentence 'The beaver repaired its dam' into a grammatically accurate COMPOUND sentence?",
      choices: [
        "The beaver repaired its dam, and it packed wet mud between the willow branches.",
        "After the spring flood passed, the beaver repaired its dam.",
        "The beaver repaired its sturdy wooden dam beside the cold creek.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence about tide pools to its sentence structure type.",
      pairs: [
        ["Purple sea urchins cling to wet rocks.", "Simple sentence"],
        ["The tide dropped low, so we explored the rocky basin.", "Compound sentence"],
        ["While waves splashed the outer reef, tiny crabs hid under kelp.", "Complex sentence"],
        ["A green anemone opened slowly, but a startled shrimp darted away.", "Compound sentence"],
      ],
    },
    check: {
      prompt: "Read this sentence carefully: 'Mia sketched the lighthouse and labeled the lens.' Why is this a SIMPLE sentence rather than a compound sentence?",
      choices: [
        "Because it starts with a subordinating conjunction",
        "Because it has fewer than twelve words",
        "Because it shares one subject ('Mia') performing two actions instead of joining two full independent clauses",
      ],
      correct: 2,
    },
    reteach:
      "Test any sentence with the Cover-and-Check trick. Find the joining word and cover it with your finger. If BOTH sides left uncovered make complete sentences with their own subject and verb—joined by 'and', 'but', 'or', or 'so'—you built a compound sentence. If ONE side starts with a word like 'because', 'when', 'after', or 'although' and feels unfinished by itself while the other side stands complete, you built a complex sentence. If there is just one complete thought from start to period, you have a simple sentence.",
    transfer: {
      setting: "Neighborhood mural newsletter",
      prompt: "Your teacher asks you to rewrite two choppy simple sentences ('Rain fell at noon. The mural painters covered the brick wall with plastic tarps.') as a single COMPLEX sentence. Which revision succeeds?",
      choices: [
        "Rain fell at noon, and the mural painters covered the brick wall with plastic tarps.",
        "When rain fell at noon, the mural painters covered the brick wall with plastic tarps.",
        "Rain fell at noon on the brick wall with plastic tarps.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which set contains ONE simple sentence, ONE compound sentence, and ONE complex sentence—in that exact order—about sled dogs?",
      choices: [
        "Sled dogs wear padded booties. The trail turns icy, so the musher slows the team. Before dawn breaks, the dogs eat a warm meal.",
        "Sled dogs wear padded booties and pull heavy gear. Because ice forms, the musher slows. The trail winds north.",
        "When snow falls, sled dogs wear booties. The musher checks the harness. The team trots steadily, yet the wind blows.",
      ],
      correct: 0,
      rubric: {
        what: "identifying and producing simple, compound, and complex sentences accurately",
        notYet: "Writes only choppy simple sentences or joins independent clauses without punctuation or an appropriate conjunction.",
        partly: "Produces simple and compound sentences accurately yet confuses compound predicates with compound sentences or writes dependent clauses as fragments.",
        yes: "Accurately classifies and writes simple, compound, and complex sentences about the same topic with correct joining words and punctuation.",
      },
    },
  },

  "ccss.writing.3.l.2": {
    materials: "four-pass Grade 3 proofreading bookmark (Title Capitals, Dialogue Marks, Possessives, Suffix Spelling) and colored editing pens",
    stimulus:
      "Student Draft — Proofreading Pass\nTitle: adventures at the cedar creek\n(1) Maya grabbed her sisters compass from the kitchen table.\n(2) \"We are hikeing to the old bridge\" called Maya.\n(3) Her brother smiled and packed two warm muffins in a tin box.",
    teach:
      "Proofreading works best when you look for one convention family at a time instead of hunting for everything in one blur. On pass one, check titles so the first, last, and important words start with capital letters. On pass two, check dialogue for opening and closing quotation marks plus the comma separating exact words from the speaker tag. On pass three, inspect possessives so every owner gets an apostrophe in the right spot ('sister's compass'). On pass four, check studied words and suffixes—like dropping silent 'e' before '-ing' ('hiking', not 'hikeing').",
    guided: {
      prompt: "Look at all three planted errors in the 'Proofreading Pass' draft above. Which checklist lists every exact fix needed?",
      choices: [
        "Lowercase 'Maya', remove the period in line 3, and spell 'smiled' as 'smilled'",
        "Add a comma after 'table', change 'box' to 'boxs', and remove quotation marks",
        "Capitalize the title to 'Adventures at the Cedar Creek', change 'sisters' to 'sister's', add a comma inside quotes, and spell 'hiking' without 'e'",
      ],
      correct: 2,
      hint: "Check the title, 'sisters compass' in line 1, and both punctuation and 'hikeing' in line 2.",
    },
    practice: {
      prompt: "A draft includes this line: 'The teachers desk held a book called \"the secret of the tide pool\" and Sam said \"I am droping off my report.\"' Which fully proofread version fixes title capitals, possessive, dialogue, and suffix spelling?",
      choices: [
        "The teacher's desk held a book called \"The Secret of the Tide Pool\" and Sam said, \"I am droping off my report.\"",
        "The teacher's desk held a book called \"The Secret of the Tide Pool,\" and Sam said, \"I am dropping off my report.\"",
        "The teachers' desk held a book called \"The Secret Of The Tide Pool,\" and Sam said \"I am dropping off my report.\"",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each proofreading error found in a Grade 3 draft to the convention rule that fixes it.",
      pairs: [
        ["book title written as 'a day in the desert'", "Capitalize first, last, and important title words"],
        ["'Let us plant the bulbs' whispered Elena.", "Add a comma inside closing quotation marks"],
        ["'the puppies bowls' (belonging to three puppies)", "Place apostrophe after plural -s: 'puppies''"],
        ["'She carryed the lantern'", "Change y to i before -ed: 'carried'"],
      ],
    },
    check: {
      prompt: "Which proofread mini-draft follows ALL four Grade 3 conventions (title capitals, dialogue punctuation, possessives, and suffix spelling)?",
      choices: [
        "Title: Notes from the Apple Orchard\nNoah held his uncle's basket. \"I am hoping we find crisp apples,\" Noah said.",
        "Title: Notes From The Apple Orchard\nNoah held his uncles basket. \"I am hopeing we find crisp apples\" Noah said.",
        "Title: notes from the apple orchard\nNoah held his uncles' basket. \"I am hoping we find crisp apples\" Noah said.",
      ],
      correct: 0,
    },
    reteach:
      "Turn proofreading into four short detective passes using colored highlighters so your eyes never skip over mistakes. Pass 1 (Yellow): underline any titles and check capitals on first, last, and big words. Pass 2 (Blue): box every spoken quote and verify quotation marks plus the comma before or inside the tag. Pass 3 (Green): circle ownership words and check whether one owner needs 's or plural owners need s'. Pass 4 (Pink): spotlight words with endings like '-ed', '-ing', or '-es' to confirm drop-e, doubling, or y-to-i spelling rules.",
    transfer: {
      setting: "Class anthology magazine proof",
      prompt: "Before printing the class magazine, you proofread this contributor blurb: 'Title: stories from maple lane — Nora read her grandfathers journal. \"He tryed tapping maple trees\" she explained.' Which edited version is publication-ready?",
      choices: [
        "Title: Stories From Maple Lane — Nora read her grandfathers' journal. \"He tryed tapping maple trees,\" she explained.",
        "Title: Stories from Maple Lane — Nora read her grandfather's journal. \"He tried tapping maple trees\" she explained.",
        "Title: Stories from Maple Lane — Nora read her grandfather's journal. \"He tried tapping maple trees,\" she explained.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Choose the revision that corrects all four convention errors in: 'Title: mysteries of the kelp forest — Leo checked the divers tank. \"We are planing a dive\" he whispered.'",
      choices: [
        "Title: Mysteries of the Kelp Forest — Leo checked the divers tank. \"We are planning a dive,\" he whispered.",
        "Title: Mysteries of the Kelp Forest — Leo checked the diver's tank. \"We are planning a dive,\" he whispered.",
        "Title: Mysteries Of The Kelp Forest — Leo checked the diver's tank. \"We are planing a dive,\" he whispered.",
      ],
      correct: 1,
      rubric: {
        what: "completing a full Grade 3 proofreading pass across title capitalization, dialogue punctuation, possessives, and suffix spelling",
        notYet: "Fixes only end periods or obvious typos while leaving title capitals, dialogue marks, possessives, and suffix errors untouched.",
        partly: "Catches two or three Grade 3 convention errors in a draft yet misses a subtler apostrophe, comma inside quotes, or suffix change.",
        yes: "Systematically applies and edits title capitalization, dialogue punctuation, singular/plural possessives, and suffix spelling rules across a complete piece.",
      },
    },
  },

  "ccss.writing.3.l.2a": {
    materials: "title-capitalization anchor card (Always Capitalize vs. Small Words Inside), book-cover title strips, and dry-erase markers",
    stimulus:
      "Title Capitalization Rules\n1. Always capitalize the FIRST word and the LAST word of a title.\n2. Capitalize all major words: nouns, pronouns, verbs, adjectives, adverbs, and longer prepositions (4+ letters like 'over', 'into', 'under').\n3. Keep short articles (a, an, the), short conjunctions (and, but, or), and short prepositions (in, of, on, to, at, by) lowercase when they sit inside the title.\nModel: The Secret of the Maple Tree",
    teach:
      "Titles stand out cleanly when you capitalize the right words and leave short connector words lowercase in the middle. Always capitalize the very first word and the very last word of a book, article, or story title—even if the first word is 'The' or 'A'. In between, capitalize every major word (nouns, verbs, pronouns, adjectives, adverbs, and prepositions of four or more letters like 'Under' or 'Across'). Keep tiny inside words—articles ('a', 'an', 'the'), short conjunctions ('and', 'but', 'or'), and short prepositions ('in', 'of', 'on', 'to', 'at', 'by')—lowercase.",
    guided: {
      prompt: "Apply the Title Capitalization Rules to this draft book title: 'a journey to the coral reef'. Which version capitalizes every word accurately?",
      choices: [
        "A Journey to the Coral Reef (capitals on A, Journey, Coral, and Reef)",
        "a Journey To The Coral Reef (capitals on every word except the opening 'a')",
        "A journey to the coral reef (capital on only the very first word 'A')",
      ],
      correct: 0,
      hint: "Capitalize the first word 'A' and the major words, while keeping 'to' and 'the' lowercase inside.",
    },
    practice: {
      prompt: "Which story title follows standard Grade 3 capitalization rules with no extra or missing capital letters?",
      choices: [
        "The Lantern In The Cedar Woods (capitals on all six words, including 'In' and 'The')",
        "The Lantern in the Cedar Woods (capitals on The, Lantern, Cedar, and Woods)",
        "The lantern in the cedar woods (capital on only the opening word 'The')",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each word appearing in the middle of the title 'Songs of Birds and Rain in Spring' into whether it should be capitalized or kept lowercase.",
      pairs: [
        ["'of' (short preposition inside title)", "Keep lowercase"],
        ["'Birds' (major noun)", "Capitalize"],
        ["'and' (short conjunction inside title)", "Keep lowercase"],
        ["'Spring' (final major word)", "Capitalize"],
      ],
    },
    check: {
      prompt: "Why is the short word 'The' capitalized in 'The Mystery of the Lost Compass', whereas the second 'the' stays lowercase?",
      choices: [
        "Because only one 'the' is ever allowed to start with a capital letter on a page",
        "Because 'Mystery' starts with a capital letter right after it",
        "Because the first word of a title is always capitalized, while an article inside the title stays lowercase",
      ],
      correct: 2,
    },
    reteach:
      "Think of a title like a bridge with two tall pillars on the ends. Pillar 1 (the very first word) and Pillar 2 (the very last word) ALWAYS wear capitals, no matter how tiny they are. Between those two pillars, give capitals to the heavy-lifting words that carry the title's picture—nouns, action verbs, describing words, and four-letter prepositions like 'From' or 'Over'. Leave tiny three-letter-or-less glue words ('a', 'an', 'the', 'of', 'in', 'on', 'to', 'at', 'and', 'or') lowercase so the big ideas shine.",
    transfer: {
      setting: "Classroom library book-recommendation slip",
      prompt: "You are writing a book recommendation slip for the library wall about a nonfiction book titled 'how beavers build a lodge by the river'. How should you write the title?",
      choices: [
        "How Beavers Build A Lodge By The River (capitals on every word in the title)",
        "How Beavers Build a Lodge by the River (capitals on How, Beavers, Build, Lodge, and River)",
        "How beavers build a lodge by the river (capital on only the opening word 'How')",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student wrote three report titles for a science showcase. Which title capitalizes the first, last, and major words accurately while keeping tiny inside words lowercase?",
      choices: [
        "Life on a Quiet Pond in Autumn (capitals on Life, Quiet, Pond, and Autumn)",
        "Life On A Quiet Pond In Autumn (capitals on all seven words, including 'On', 'A', and 'In')",
        "Life on a quiet pond in Autumn (capitals on only the first and last words)",
      ],
      correct: 0,
      rubric: {
        what: "capitalizing first, last, and major words in titles while keeping short inside articles, conjunctions, and prepositions lowercase",
        notYet: "Capitalizes only the first word or capitalizes every single word including 'of', 'the', and 'in' in the middle.",
        partly: "Capitalizes major nouns and verbs accurately yet capitalizes short inside words like 'the' or 'in' or forgets a small opening word.",
        yes: "Consistently capitalizes first, last, and important words in titles and accurately explains which short inside words remain lowercase.",
      },
    },
  },

  "ccss.writing.3.l.2b": {
    materials: "practice mailing envelopes, sentence-address strips, and red comma stickers",
    stimulus:
      "Address Comma Guide\nOn an envelope:\n  Ms. Elena Morales\n  418 Oak Lane\n  Austin, Texas 78704   (comma between city and state; NO comma before the ZIP code)\nInside a sentence:\n  Send the seed packets to 418 Oak Lane, Austin, Texas, before Monday.\n  (commas separate street from city, city from state, and state from the rest of the sentence)",
    teach:
      "Commas in addresses keep place parts from running into one another so letters and sentences are easy to read. When you write an address on separate lines of an envelope, place one comma right between the city and the state ('Austin, Texas 78704'), and do not place a comma between the state and the ZIP code. When you write an address inside a regular sentence, place commas between the street and city, between the city and state, and right after the state if the sentence keeps going.",
    guided: {
      prompt: "Look at the Address Comma Guide. Which envelope line punctuates the city, state, and ZIP code accurately?",
      choices: [
        "Denver Colorado, 80205",
        "Denver, Colorado 80205",
        "Denver, Colorado, 80205",
      ],
      correct: 1,
      hint: "Put one comma between city and state, and leave no comma between the state and ZIP code.",
    },
    practice: {
      prompt: "Which sentence places every address comma accurately when a city and state sit in the middle of a sentence?",
      choices: [
        "Our class exchanged postcards with pen pals in Savannah Georgia last spring.",
        "Our class exchanged postcards with pen pals in Savannah, Georgia last spring.",
        "Our class exchanged postcards with pen pals in Savannah, Georgia, last spring.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each address format to the comma rule it demonstrates.",
      pairs: [
        ["Portland, Oregon 97205", "Envelope line: comma between city and state only"],
        ["210 Elm Street, Madison, Wisconsin", "Full address at the end of a sentence"],
        ["in Santa Fe, New Mexico, every October", "City and state mid-sentence: comma after both"],
        ["75 Harbor Road / Duluth, Minnesota 55802", "Two-line envelope: street on top, city-comma-state below"],
      ],
    },
    check: {
      prompt: "Where are commas missing in this sentence: 'Please deliver the puppet stage to 82 Maple Drive Burlington Vermont before Friday'?",
      choices: [
        "After 'Drive', after 'Burlington', and after 'Vermont'",
        "After '82', after 'Maple', and after 'Vermont'",
        "Only after 'Burlington'",
      ],
      correct: 0,
    },
    reteach:
      "Think of an address comma as a polite boundary fence between neighborhood levels—street, then city, then state. On a multi-line envelope, the line break already separates street from city, so you only need ONE fence: between city and state (never between state and ZIP code). Inside a single sentence line, there are no line breaks, so put a comma fence after the street, after the city, and after the state when more words follow.",
    transfer: {
      setting: "Thank-you letter to a museum",
      prompt: "You are writing a sentence in a class thank-you note naming the museum's full address: 'We enjoyed visiting 300 Science Way Columbus Ohio with our chaperones.' Which revision places every comma accurately?",
      choices: [
        "We enjoyed visiting 300, Science Way, Columbus, Ohio with our chaperones.",
        "We enjoyed visiting 300 Science Way, Columbus, Ohio with our chaperones.",
        "We enjoyed visiting 300 Science Way, Columbus, Ohio, with our chaperones.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Choose the option where BOTH the envelope city-state line and the in-sentence address use commas accurately.",
      choices: [
        "Envelope: Boise, Idaho, 83702 | Sentence: My cousin moved to 14 Birch Lane Boise, Idaho, in June.",
        "Envelope: Boise, Idaho 83702 | Sentence: My cousin moved to 14 Birch Lane, Boise, Idaho, in June.",
        "Envelope: Boise Idaho 83702 | Sentence: My cousin moved to 14 Birch Lane, Boise, Idaho in June.",
      ],
      correct: 1,
      rubric: {
        what: "placing commas accurately in envelope addresses and addresses embedded inside sentences",
        notYet: "Omits the comma between city and state or scatters commas between house numbers and street names.",
        partly: "Places the city-state comma on an envelope accurately yet forgets the closing comma after the state inside a continuing sentence.",
        yes: "Consistently punctuates addresses on envelopes and inside sentences with commas between street, city, state, and continuing clauses.",
      },
    },
  },

  "ccss.writing.3.l.2c": {
    materials: "dialogue punctuation frame cards (Tag First / Tag Last), quotation-mark clothespins, and comic-bubble-to-sentence strips",
    stimulus:
      "Dialogue Punctuation Models — Lost Kite\nTag First: Leo called, \"I spotted the red tail above the pine trees!\"\nTag Last (statement): \"Hold the spool steady while I reel it in,\" whispered Priya.\nTag Last (question): \"Did the string snag on a branch?\" asked Leo.\nKey Rule: Put quotation marks around ONLY the speaker's exact words, and keep the comma or end mark INSIDE the closing quotation marks.",
    teach:
      "Quotation marks and commas tell readers the exact words a character speaks aloud and who said them. Wrap opening and closing quotation marks tightly around only the spoken words—never around the speaker tag like 'Leo called' or 'whispered Priya'. When the speaker tag comes first, place a comma right after the tag, start the spoken words with a capital letter, and tuck the period, question mark, or exclamation point inside the closing quotation marks. When the spoken statement comes first, tuck a comma inside the closing quotation marks right before the speaker tag ('\"Hold the spool steady,\" whispered Priya.').",
    guided: {
      prompt: "Look at the Lost Kite models. Which sentence punctuates a dialogue line with the speaker tag FIRST accurately?",
      choices: [
        "Priya said \"The breeze is picking up now.\"",
        "Priya said, \"The breeze is picking up now\".",
        "Priya said, \"The breeze is picking up now.\"",
      ],
      correct: 2,
      hint: "Check for the comma right after 'said' and make sure the period stays tucked inside the closing quotation marks.",
    },
    practice: {
      prompt: "Which revision punctuates this tag-last statement accurately: We found three shiny quartz pebbles cheered Jonas?",
      choices: [
        "\"We found three shiny quartz pebbles,\" cheered Jonas.",
        "\"We found three shiny quartz pebbles\", cheered Jonas.",
        "\"We found three shiny quartz pebbles.\" cheered Jonas.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each dialogue example to the exact punctuation fix it needs.",
      pairs: [
        ["Omar asked \"Where is the watering can?\"", "Add a comma after the speaker tag 'asked'"],
        ["\"Pass the green paint\", said Tessa.", "Move the comma inside the closing quotation marks"],
        ["\"The bell rang.\" whispered Devon.", "Replace the period with a comma before 'whispered'"],
        ["Elena shouted, \"watch out for the puddle!\"", "Capitalize 'Watch' at the start of the spoken sentence"],
      ],
    },
    check: {
      prompt: "When a character asks a question BEFORE the speaker tag, which punctuation pattern follows Grade 3 standard English?",
      choices: [
        "\"Can we build a paper lantern,\" asked Mei?",
        "\"Can we build a paper lantern?\" asked Mei.",
        "\"Can we build a paper lantern?,\" asked Mei.",
      ],
      correct: 1,
    },
    reteach:
      "Picture quotation marks like a comic speech bubble turned into tiny curved marks on paper: ONLY the exact words coming out of the character's mouth go inside the marks, never 'he said' or 'she asked'. Think of the comma or end punctuation as a cozy guest that ALWAYS steps INSIDE the closing door (`\"`) before it shuts. If the tag sits first, put a comma right after the tag; if a spoken statement sits first, swap its period for a comma inside the closing quote so the tag can finish the sentence cleanly.",
    transfer: {
      setting: "Puppet theater script revision",
      prompt: "You are turning a comic speech bubble from Frog ('Let us hop across the lily pads!') into story dialogue with the speaker tag at the end. Which line is punctuated accurately?",
      choices: [
        "\"Let us hop across the lily pads!\" croaked Frog.",
        "\"Let us hop across the lily pads\", croaked Frog!",
        "\"Let us hop across the lily pads!\", croaked Frog.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Choose the short two-line conversation in which every quotation mark, comma, capital letter, and end mark is placed accurately.",
      choices: [
        "Hannah whispered, \"Did you hear that owl?\" \"Yes, it perched in the oak\" replied Malik.",
        "Hannah whispered \"Did you hear that owl?\" \"Yes, it perched in the oak,\" replied Malik.",
        "Hannah whispered, \"Did you hear that owl?\" \"Yes, it perched in the oak,\" replied Malik.",
      ],
      correct: 2,
      rubric: {
        what: "punctuating character dialogue with opening and closing quotation marks, speaker-tag commas, and inside end marks",
        notYet: "Omits quotation marks or wraps the speaker tag inside the quotation marks alongside spoken words.",
        partly: "Wraps spoken words in quotation marks yet forgets the speaker-tag comma or places commas and periods outside closing marks.",
        yes: "Consistently punctuates tag-first and tag-last dialogue with opening and closing quotation marks, accurate commas, and inside end punctuation.",
      },
    },
  },

  "ccss.writing.3.l.2d": {
    materials: "apostrophe placement sliders (One Owner = 's / Many Owners Ending in s = s' / Plain Plural = no apostrophe) and ownership picture cards",
    stimulus:
      "Possessive Ownership Chart — Bike Repair Shop\nPlain plural (no ownership): Four helmets hung on the wooden rack.\nOne owner (singular possessive): The cyclist's helmet had a silver stripe.\nMany owners ending in -s (plural possessive): Both cyclists' helmets had silver stripes.\nIrregular plural owners (no -s): The children's helmets sat on the lower shelf.",
    teach:
      "An apostrophe in a noun shows ownership—who something belongs to—and its exact position tells the reader whether there is one owner or many owners. First ask whether the noun owns something at all; plain plurals like 'four helmets' never take an apostrophe. When ONE owner owns something, add apostrophe-s ('the cyclist's helmet'). When MANY owners already end in '-s', place the apostrophe right AFTER the '-s' ('both cyclists' helmets'). When a plural owner does not end in '-s', such as 'children' or 'mice', add apostrophe-s ('the children's helmets').",
    guided: {
      prompt: "Look at the Bike Repair Shop chart. Three squirrels share one leafy nest high in an oak. Which phrase shows ownership by ALL THREE squirrels accurately?",
      choices: [
        "the three squirrels' nest",
        "the three squirrel's nest",
        "the three squirrels nest",
      ],
      correct: 0,
      hint: "There are multiple owners ('squirrels') and the plural noun already ends in '-s'.",
    },
    practice: {
      prompt: "Choose the sentence that uses a plain plural AND a singular possessive accurately without adding an extra apostrophe.",
      choices: [
        "Two dog's chased the neighbor's rolling soccer ball.",
        "Two dogs' chased the neighbors rolling soccer ball.",
        "Two dogs chased the neighbor's rolling soccer ball.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each phrase to the exact ownership or plural meaning shown by its spelling.",
      pairs: [
        ["the painter's brushes", "Brushes owned by one painter"],
        ["the painters' brushes", "Brushes owned by two or more painters"],
        ["the painters arrived early", "Plain plural noun with no ownership"],
        ["the women's art studio", "Studio owned by an irregular plural group"],
      ],
    },
    check: {
      prompt: "A writer describes aprons belonging to ONE baker and loaves belonging to TWO customers: 'The bakers apron sat beside the two customer's loaves.' Which revision places both apostrophes accurately?",
      choices: [
        "The bakers' apron sat beside the two customers' loaves.",
        "The baker's apron sat beside the two customers' loaves.",
        "The baker's apron sat beside the two customers loaves.",
      ],
      correct: 1,
    },
    reteach:
      "Use the Cover-Left check to verify any possessive apostrophe. Put your finger over the apostrophe and everything to its RIGHT, then read ONLY the word left uncovered on the left. In 'girl's coat', covering from the apostrophe right leaves 'girl'—one owner! In 'girls' coats', covering from the apostrophe right leaves 'girls'—more than one owner! And if the noun does NOT own the next word ('Three bikes rolled past'), keep apostrophes completely away.",
    transfer: {
      setting: "Lost-and-found hallway sign",
      prompt: "You are labeling a bin that holds mittens belonging to several third-grade students AND a single green scarf belonging to one bus driver. Which label punctuates both possessives accurately?",
      choices: [
        "Students' mittens and the bus driver's green scarf",
        "Student's mittens and the bus drivers' green scarf",
        "Students mittens and the bus drivers green scarf",
      ],
      correct: 0,
    },
    show: {
      prompt: "Select the sentence that accurately distinguishes a plain plural, a plural possessive ending in '-s', and an irregular plural possessive.",
      choices: [
        "Five backpack's rested near the players' bench beside the childrens' water jugs.",
        "Five backpacks rested near the player's bench beside the childrens' water jugs.",
        "Five backpacks rested near the players' bench beside the children's water jugs.",
      ],
      correct: 2,
      rubric: {
        what: "forming singular, regular plural, and irregular plural possessives while keeping plain plurals free of apostrophes",
        notYet: "Inserts apostrophes into plain plurals or omits apostrophes on possessive nouns altogether.",
        partly: "Forms singular possessives ('s) accurately yet places the apostrophe before '-s' for plural owners ending in '-s'.",
        yes: "Reliably chooses between plain plurals and singular, plural, and irregular plural possessives with accurate apostrophe placement.",
      },
    },
  },

  "ccss.writing.3.l.2e": {
    materials: "three-pocket suffix rule board (Double Consonant / Drop Silent e / Change y to i) and high-frequency word cards",
    stimulus:
      "Suffix Spelling Lab\nRule 1 — Double the final consonant (1-syllable CVC + vowel suffix): sit + ing -> sitting; hop + ed -> hopped; plan + er -> planner.\nRule 2 — Drop silent 'e' before a vowel suffix: smile + ed -> smiled; bake + ing -> baking; skate + er -> skater. (Keep 'e' before consonant suffix: hopeful.)\nRule 3 — Change consonant + 'y' to 'i' (except before -ing): cry + es -> cries; happy + ness -> happiness; carry + ed -> carried.",
    teach:
      "Spelling studied words cleanly means knowing three dependable suffix rules whenever you attach an ending to a base word. First, double the final consonant of a short one-syllable word with one short vowel and one ending consonant before adding '-ed', '-ing', or '-er' ('sitting', 'hopped'). Second, drop a silent final 'e' before a suffix starting with a vowel ('smiled', 'baking'), while keeping that 'e' before a consonant suffix like '-ful' ('hopeful'). Third, when a base ends in a consonant plus 'y', trade 'y' for 'i' before endings like '-es', '-ed', or '-ness' ('cries', 'happiness'), except before '-ing' ('crying') so you never write double 'i'.",
    guided: {
      prompt: "Use the Suffix Spelling Lab rules to add '-ing' to 'drop' and '-ed' to 'wave'. Which pair spells both words accurately?",
      choices: [
        "droping and waveed",
        "dropping and waved",
        "dropping and wavved",
      ],
      correct: 1,
      hint: "'Drop' has one short vowel and one final consonant (double rule), while 'wave' ends in silent 'e' (drop-e rule).",
    },
    practice: {
      prompt: "Which sentence spells every studied suffix word—formed from 'carry', 'happy', and 'smile'—accurately?",
      choices: [
        "Liam carried the picnic basket with pure happiness while his grandmother smiled.",
        "Liam carryed the picnic basket with pure happyness while his grandmother smileed.",
        "Liam caried the picnic basket with pure happiness while his grandmother smilled.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each base word + suffix combination to the suffix spelling rule that produces the correct spelling.",
      pairs: [
        ["swim + er -> swimmer", "Double the final consonant before a vowel suffix"],
        ["make + ing -> making", "Drop silent e before a vowel suffix"],
        ["penny + less -> penniless", "Change consonant + y to i before the suffix"],
        ["safe + ly -> safely", "Keep silent e before a consonant suffix"],
      ],
    },
    check: {
      prompt: "Why does 'cry + ing' stay 'crying' instead of changing 'y' to 'i', whereas 'cry + ed' becomes 'cried'?",
      choices: [
        "Because '-ing' is a prefix that attaches to the front of words",
        "Because 'cry' ends in a silent 'e' before '-ing'",
        "Because changing 'y' to 'i' before '-ing' would put two 'i' letters together ('criing')",
      ],
      correct: 2,
    },
    reteach:
      "Inspect the seam where the base word meets the suffix like a carpenter checking a wood joint. Ask three quick checks at the seam: (1) Does the base have a short vowel + ONE consonant + vowel suffix? Double that consonant ('planned', 'running'). (2) Does the base end in silent 'e' + vowel suffix? Drop the 'e' ('chased', 'riding'). (3) Does the base end in consonant + 'y' and the suffix does NOT start with 'i'? Flip 'y' to 'i' ('tries', 'laziness'). Checking the seam prevents almost every ending slip.",
    transfer: {
      setting: "Science lab observation journal",
      prompt: "While editing lab notes about plant growth, you check three words built from 'spot + ed', 'shine + ing', and 'try + es'. Which edited line spells all three accurately?",
      choices: [
        "Our bean plant tryes to reach the shineing lamp, and we spoted a new leaf.",
        "Our bean plant tries to reach the shining lamp, and we spotted a new leaf.",
        "Our bean plant tries to reach the shineing lamp, and we spotted a new leaf.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Choose the sentence in which every word built with a suffix ('hop', 'hope', 'study', 'care') follows Grade 3 spelling rules accurately.",
      choices: [
        "The rabbit hopped away while the hopeful hikers studied the trail map carefully.",
        "The rabbit hoped away while the hopful hikers studyed the trail map carfully.",
        "The rabbit hopped away while the hopful hikers studied the trail map carefully.",
      ],
      correct: 0,
      rubric: {
        what: "spelling high-frequency words and applying doubling, drop-e, and y-to-i suffix rules accurately",
        notYet: "Attaches suffixes straight onto base words without doubling, dropping silent 'e', or changing 'y' to 'i' (e.g., 'siting', 'smileing', 'carryed').",
        partly: "Applies one or two suffix rules accurately yet confuses 'hopped' versus 'hoped' or changes 'y' before '-ing'.",
        yes: "Consistently spells studied high-frequency words and applies doubling, drop-e, and y-to-i suffix rules accurately in drafts and edits.",
      },
    },
  },

  "ccss.writing.3.l.2f": {
    materials: "pattern-family cards (Word Families, Position Rules, Syllable Divisions, Meaningful Word Parts) and magnetic syllable tiles",
    stimulus:
      "Spelling Pattern Toolbox\nWord families: bright -> flight, slight, midnight.\nPosition rules: use 'ai' inside a syllable (trail, paint) and 'ay' at the end (tray, spray); use 'ck' right after a single short vowel (flock, track) and 'k' after a consonant or vowel team (bark, beak).\nSyllable patterns: VC/CV splits between consonants (mag/net, vel/vet); C+le stays together at the end (ma/ple, peb/ble).\nMeaningful word parts: sign -> signal (keeps silent g); heal -> health (keeps ea).",
    teach:
      "English spelling is far more logical than memorizing random letter strings—words share families, position rules, syllable patterns, and meaningful root parts. When you hear long 'a' at the end of a base word, position rules guide you to 'ay' ('spray'), whereas inside a syllable it is usually 'ai' ('trail'). Hearing /k/ right after one short vowel points to 'ck' ('track'), while after a consonant or vowel pair it is plain 'k' ('bark', 'beak'). Meaningful relatives unlock tricky silent or unstressed vowels too: knowing 'sign' explains the 'g' in 'signal', and knowing 'heal' explains the 'ea' in 'health'.",
    guided: {
      prompt: "Use the Position rules in the Spelling Pattern Toolbox to spell the word meaning 'a wooden path through the woods' (/trāl/) and 'a small bird's mouth' (/bēk/). Which pair follows position rules?",
      choices: [
        "trayl and beack",
        "tral and beck",
        "trail and beak",
      ],
      correct: 2,
      hint: "Long 'a' sits in the MIDDLE of 'trail', and /k/ comes right after a vowel team ('ea') in 'beak'.",
    },
    practice: {
      prompt: "You need to spell the unfamiliar word meaning 'a flat wooden dish for carrying cups' (/trā/) and 'a small stone' (/peb-əl/). Which pair applies the position rule and the consonant-le syllable pattern?",
      choices: [
        "trai and pebbel",
        "tray and pebble",
        "tray and peble",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each spelling decision to the pattern or word-part clue that explains it.",
      pairs: [
        ["Spelling 'flight' from known word 'bright'", "Word-family rime pattern (-ight)"],
        ["Writing 'flock' with -ck instead of -k", "Position rule: -ck follows a single short vowel"],
        ["Dividing 'nap/kin' to spell both closed syllables", "VC/CV syllable pattern"],
        ["Keeping 'ea' in 'health' because of 'heal'", "Meaningful related word part"],
      ],
    },
    check: {
      prompt: "A classmate is unsure whether the middle vowel in 'pleasant' is spelled with 'e' or 'ea'. Which related known word proves the 'ea' spelling through meaningful word parts?",
      choices: [
        "'please' — because 'pleasant' grows from the same base word 'please'",
        "'plant' — because both words start with 'pl'",
        "'ant' — because 'ant' sits at the end of 'pleasant'",
      ],
      correct: 0,
    },
    reteach:
      "When you meet a word you have never memorized, pull four pattern detectives out of your toolbox instead of guessing randomly. Detective 1 checks Families: does it rhyme with a word I already know, like 'ground' and 'sound'? Detective 2 checks Position: is the sound at the end ('oy' in 'decoy', 'ay' in 'delay') or inside ('oi' in 'coin', 'ai' in 'grain')? Detective 3 claps Syllables and spells one chunk at a time ('bas-ket', 'cra-dle'). Detective 4 looks for Meaning cousins ('magic' unlocks 'magician'; 'nation' unlocks 'national').",
    transfer: {
      setting: "Field guide to backyard insects",
      prompt: "While drafting a field guide, you want to spell /mīd-nīt/ (the middle of the night) and /dē-koi/ (a wooden lure). Using word families and position-based 'oi'/'oy' rules, which pair is accurate?",
      choices: [
        "midnite and decoi",
        "midnight and decoi",
        "midnight and decoy",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student applied spelling patterns to draft four words: 'signal', 'velvet', 'spray', and 'snack'. Which explanation accurately identifies the pattern behind TWO of those spellings?",
      choices: [
        "'Signal' uses the '-ay' position rule, and 'velvet' uses the '-ight' word family",
        "'Signal' keeps the 'g' from its meaningful relative 'sign', and 'snack' uses '-ck' right after a single short vowel",
        "'Spray' drops a silent 'e', and 'snack' splits into two VC/CV syllables",
      ],
      correct: 1,
      rubric: {
        what: "applying word families, position-based rules, syllable patterns, and meaningful word parts to spell unfamiliar words",
        notYet: "Spells unfamiliar words purely by random letter guesses without using word families, position rules, or syllable chunks.",
        partly: "Uses simple rhyming word families accurately yet misses position-based rules ('ai'/'ay', 'ck'/'k') or morphological relatives.",
        yes: "Consistently uses word families, position-based spellings, syllable patterns, and related meaningful word parts to spell unfamiliar words accurately.",
      },
    },
  },

  "ccss.writing.3.l.2g": {
    materials: "beginning print dictionary with bold guide words, alphabetical-order strip, digital spell-check chart, and editing draft",
    stimulus:
      "Dictionary Guide-Word Excerpt\nPage 142 guide words: compass — coral\nPage 143 guide words: cord — craft\nPage 144 guide words: crane — cricket\nDraft Sentence to Check: 'At dawn we packed our compas, a bright lantern, and our nature jurnal.'",
    teach:
      "Even experienced authors pause on tricky spellings—what makes them strong spellers is flagging doubtful words during editing and settling each doubt with a reliable reference. First, reread your draft and circle or underline any word that looks slightly off, like 'compas' or 'jurnal'. Next, open a beginning dictionary and use alphabetical order down to the second, third, and fourth letters against the two guide words at the top of each page. If you use a digital spelling checker, always read the definition or sentence context too, because spell-check will not catch a real look-alike word such as 'quiet' typed instead of 'quite'.",
    guided: {
      prompt: "Look at the Dictionary Guide-Word Excerpt above. You flagged 'compas' in your draft and want to confirm its spelling. Which dictionary page should you open?",
      choices: [
        "Page 142 (compass — coral)",
        "Page 143 (cord — craft)",
        "Page 144 (crane — cricket)",
      ],
      correct: 0,
      hint: "Compare the letters 'c-o-m-p' alphabetically against the two guide words on each page.",
    },
    practice: {
      prompt: "You want to verify the spelling of 'cradle' using the Dictionary Guide-Word Excerpt. Between which pair of guide words does 'cradle' belong alphabetically?",
      choices: [
        "Page 142 (compass — coral), because 'cr' comes before 'co'",
        "Page 143 (cord — craft), because 'c-r-a-d' comes alphabetically between 'c-o-r-d' and 'c-r-a-f-t'",
        "Page 144 (crane — cricket), because 'd' comes after 'n'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each spelling-reference situation to the smart strategy that resolves it.",
      pairs: [
        ["Spotting 'freind' in your own story draft", "Flag the doubtful word before opening a reference"],
        ["Looking up 'crayon' between 'crane' and 'cricket'", "Compare letters left to right: c-r-a-y fits after c-r-a-n"],
        ["Spell-check offers 'desert' and 'dessert' for a cactus sentence", "Check meanings so you pick dry-land 'desert'"],
        ["Uncertain of 'jurnal' because the first vowel sounds like /er/", "Test 'jo-' ('journal') after checking 'ju-' in the dictionary"],
      ],
    },
    check: {
      prompt: "Elena ran a digital spell-checker on her sentence: 'The library was very quite during reading time.' No red squiggly line appeared under 'quite'. Why must Elena still check a dictionary or reread carefully?",
      choices: [
        "Because digital spell-checkers skip every word that starts with the letter 'q'",
        "Because 'quite' is too short for a dictionary entry",
        "Because 'quite' is a correctly spelled English word, even though 'quiet' is the word her sentence means",
      ],
      correct: 2,
    },
    reteach:
      "Treat spelling verification as a three-step Flag-Find-Fix routine. Step 1, Flag: skim your finished draft slowly and underline any word whose letters look unfamiliar—trust that tiny hunch! Step 2, Find: line up the word's first three letters against dictionary guide words (think of guide words as the first and last houses on a street), or try a second plausible vowel if your first try is not listed ('jurnal' -> 'journal'). Step 3, Fix: copy the verified spelling carefully and check the definition if two similar words appear.",
    transfer: {
      setting: "Social studies poster caption",
      prompt: "Before gluing captions onto a community map poster, you flag the draft spelling 'neiborhood'. Your beginning dictionary shows Page 289 (navy — needle) and Page 290 (neighbor — nest). Where should you check, and how do you fix the word?",
      choices: [
        "Open Page 289 and spell it 'needyhood'",
        "Open Page 290 (neighbor — nest) and revise the spelling to 'neighborhood'",
        "Skip the dictionary because 'neiborhood' sounds right aloud",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer flagged 'calender' and 'skedule' in a draft agenda and checked reference tools. Which step-by-step action best demonstrates strong reference-tool use?",
      choices: [
        "Using alphabetical guide words to locate 'calendar' under 'ca-l', testing 'sc-' to find 'schedule', and correcting both in the draft",
        "Leaving 'skedule' unchanged after not finding it under 's-k' and guessing 'calander' without opening a page",
        "Replacing both flagged words with shorter words so no reference check is needed",
      ],
      correct: 0,
      rubric: {
        what: "flagging uncertain spellings in a draft and verifying or fixing them with guide words, alphabetical order, or a spelling tool",
        notYet: "Leaves flagged or noticeably misspelled words unchecked or picks unrelated spell-check suggestions without verifying meaning.",
        partly: "Uses a dictionary or spell-check when an adult points out an error yet needs prompting to flag uncertain words independently or check guide words accurately.",
        yes: "Flags doubtful spellings independently and uses alphabetical order, guide words, or digital tools—checking meaning too—to confirm and fix each word.",
      },
    },
  },

  // =========================================================================
  // SENTENCE CONSTRUCTION: KNOWLEDGE OF LANGUAGE — L.3.3 (3 skills)
  // =========================================================================

  "ccss.writing.3.l.3": {
    materials: "audience-and-purpose revision cards (Vivid Effect + Written Register), student draft strips, and highlighters",
    stimulus:
      "Draft Letter to the School Principal\nOriginal draft: 'Dear Principal Morales, Our third-grade garden is kinda awesome, and we are gonna need more mulch because rain moved the dirt away from our beans.'\nGoal: Keep the writer's enthusiastic message while choosing vivid words and clear written standard English suited for a school principal.",
    teach:
      "Steering your language choices on purpose means matching both your words and your style to who is reading and what you want them to notice. First, upgrade flat, general words ('moved the dirt') into exact, vivid choices ('washed the soil') so readers picture the scene clearly. Second, adjust spoken-style shortcuts ('kinda', 'gonna') into clear written standard English ('thriving', 'going to') whenever your audience is a principal, newspaper reader, or report audience. Great writers make those edits deliberately so their message lands with respect and impact.",
    guided: {
      prompt: "Look at the Draft Letter to the School Principal. Which revision improves BOTH a spoken-style phrase AND a plain verb so the letter fits its audience?",
      choices: [
        "Our third-grade garden is kinda awesome, and we are gonna get mulch because rain went on the dirt.",
        "Our third-grade garden is thriving, and we will need extra mulch because heavy rain washed the soil away from our bean sprouts.",
        "Hey Principal Morales, our garden is super cool and stuff, so rain messed up the dirt.",
      ],
      correct: 1,
      hint: "Look for a choice that swaps 'kinda'/'gonna' for written standard English AND upgrades 'moved the dirt' to a vivid picture.",
    },
    practice: {
      prompt: "Why does replacing 'the rain moved the dirt' with 'heavy rain washed the soil away' make the letter to the principal more effective?",
      choices: [
        "It adds five slang words that make the letter sound casual",
        "It hides what happened to the bean plants",
        "It gives a precise, concrete picture of the problem so the principal sees why mulch is needed",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each revision move to the language goal it accomplishes for the writer's audience.",
      pairs: [
        ["Changing 'gonna ask' to 'plan to ask' in a formal letter", "Adapts spoken phrasing to written standard English"],
        ["Changing 'walked down the dark hall' to 'crept down the shadowy hall'", "Strengthens word choice for a suspenseful effect"],
        ["Changing 'stuff in the creek' to 'plastic bottles and tangled fishing line'", "Replaces a vague talk word with concrete detail"],
        ["Keeping playful dialogue 'Wanna trade cards?' inside character quotes", "Matches realistic spoken voice inside story dialogue"],
      ],
    },
    check: {
      prompt: "A student is turning a casual lunch-table remark ('That volcano model totally blew up and got foam everywhere!') into a science-fair display card for visiting families. Which version best steers language for that purpose?",
      choices: [
        "When vinegar met baking soda, pink foam erupted over the crater rim and spilled down the clay slopes.",
        "The volcano totally blew up and made a giant pile of stuff everywhere on the desk.",
        "The volcano happened to do a thing with baking soda and vinegar.",
      ],
      correct: 0,
    },
    reteach:
      "Before sending a draft out to readers, turn two language dials on your writing desk: the Picture Dial and the Audience Dial. Turn up the Picture Dial by spotting one dull word like 'big', 'nice', or 'went' and swapping it for a sharper word that shows exact action or feeling. Check the Audience Dial by asking, 'Am I chatting with a friend on the playground, or writing a report, letter, or published article?' When you write for school or community readers, smooth out spoken shortcuts like 'kinda', 'wanna', and 'stuff' into crisp written sentences.",
    transfer: {
      setting: "Community library book-club flyer",
      prompt: "You drafted a flyer inviting families to a neighborhood book swap: 'Come check out lots of cool stuff, we're gonna have mysteries that are really good.' Which revision best adapts word choice and written register for families?",
      choices: [
        "Come grab some stuff, we're gonna trade books that are pretty neat.",
        "Books exist at the library and people can look at things on Saturday.",
        "Join our Saturday book swap to discover thrilling mysteries, colorful graphic novels, and favorite adventures.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this draft update for a parent newsletter: 'The rain came down hard, and we kinda had to run inside.' Which revision best explains and demonstrates purposeful language control?",
      choices: [
        "'Rain fell and we went inside' — because shorter words always make a newsletter better",
        "'A sudden downpour splashed the courtyard, so our class hurried indoors for shelter' — because it replaces casual 'kinda' with written English and paints a clear scene",
        "'It was gonna rain super hard, ya know, so we ran' — because it keeps every spoken habit from conversation",
      ],
      correct: 1,
      rubric: {
        what: "revising word choices for vivid effect and adjusting spoken phrasing to fit written audience and purpose",
        notYet: "Leaves vague words and casual spoken shortcuts unchanged even when writing for a formal or public audience.",
        partly: "Upgrades either a plain word for effect OR a spoken-style phrase, yet needs a prompt to explain why the edit suits the reader.",
        yes: "Revises drafts intentionally for both vivid word effect and written register, clearly explaining how the choices serve the audience and purpose.",
      },
    },
  },

  "ccss.writing.3.l.3a": {
    materials: "word-shade paint chips (plain word at bottom, vivid words climbing up), mood-target cards, and sentence revision strips",
    stimulus:
      "Shades of Meaning — Word-Effect Paint Chip\nPlain verb: 'walked'\n  Gentle / sneaky effect: tiptoed\n  Proud / energetic effect: marched\n  Tired / heavy effect: trudged\nPlain sentence: 'The boy walked across the wooden porch.'",
    teach:
      "Writers do not pick synonyms at random—every word carries a feeling, speed, or picture of its own. Saying a character 'walked' across a porch only gives the bare fact, whereas 'tiptoed' makes the scene quiet and secretive, 'marched' makes the character look proud or determined, and 'trudged' shows exhaustion after a long afternoon. Choosing exact verbs, adjectives, and sensory phrases lets you steer how the reader feels—spooky, cozy, suspenseful, or joyful—without ever having to announce the mood directly.",
    guided: {
      prompt: "Look at the Word-Effect Paint Chip. You want readers to feel that the boy is worn out after hiking five miles up a muddy trail. Which verb should replace 'walked' in 'The boy walked across the wooden porch'?",
      choices: [
        "tiptoed",
        "marched",
        "trudged",
      ],
      correct: 2,
      hint: "Check which verb on the paint chip creates a tired, heavy effect.",
    },
    practice: {
      prompt: "A writer wants to make an autumn evening sound SPOOKY and mysterious. Which phrase best replaces 'The wind moved the tree branches'?",
      choices: [
        "Cold gusts rattled the bare branches like bony fingers against the shutters.",
        "A soft breeze tickled the sunny green leaves above the picnic blanket.",
        "Air went through the trees outside the wooden house.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each vivid replacement verb or phrase to the exact mood or effect it creates.",
      pairs: [
        ["'whispered across the quiet meadow'", "Gentle and peaceful effect"],
        ["'clattered down the echoing stairwell'", "Loud and startling effect"],
        ["'sparkled like scattered coins on the pond'", "Bright and magical effect"],
        ["'crept past the creaking cellar door'", "Tense and suspenseful effect"],
      ],
    },
    check: {
      prompt: "Compare two versions of a campfire sentence: (A) 'Nora ate the warm peach pie.' (B) 'Nora savored every sweet, flaky bite of the warm peach pie.' How did the word choice change the effect?",
      choices: [
        "Version B makes Nora seem upset about eating dessert",
        "Version B slows the moment down so the reader senses how deeply Nora enjoyed the flavor and texture",
        "Version B removes the pie from the scene completely",
      ],
      correct: 1,
    },
    reteach:
      "Think of plain words like 'went', 'said', 'nice', and 'big' as gray starter clay—they get your first idea onto the page, and then revision sculpts them into color. Ask yourself, 'What exact feeling do I want my reader to picture right here—gentle, spooky, proud, or messy?' Then test three specific candidates aloud inside the sentence. Listen to how 'a gentle rain tapped the glass' feels completely different from 'a fierce storm hammered the roof.' Pick the word whose sound and image match your target mood.",
    transfer: {
      setting: "Nature poetry display wall",
      prompt: "You are revising a poem line about a sleepy baby fawn curled beside a fern so it gives a GENTLE, calm feeling. Which revision creates that effect best?",
      choices: [
        "The spotted fawn nestled softly among feathery ferns.",
        "The spotted fawn stomped loudly into the tangled weeds.",
        "The spotted fawn was located near some outdoor plants.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A writer drafted: 'The puppy looked at the open pantry door and went toward the treat jar.' Which revision replaces plain verbs to create an EAGER, playful effect?",
      choices: [
        "The puppy stared gloomily at the pantry door and dragged its paws away from the jar.",
        "The puppy glanced briefly at the door and rested quietly beside the rug.",
        "The puppy locked bright eyes on the pantry door and bounded toward the treat jar.",
      ],
      correct: 2,
      rubric: {
        what: "selecting vivid words and phrases to create a specific mood or effect and explaining how the effect changes",
        notYet: "Keeps flat, general words like 'good', 'big', or 'went' or picks vivid words that clash with the requested mood.",
        partly: "Swaps in a stronger adjective or verb yet gives a vague explanation like 'it sounds better' without naming the mood or picture created.",
        yes: "Selects precise words and phrases that match a target effect (such as spooky, gentle, or eager) and explains how the choice shapes the reader's impression.",
      },
    },
  },

  "ccss.writing.3.l.3b": {
    materials: "two-column Talk-vs.-Writing sort mat ('Everyday Talk' / 'Written Standard English') and sentence-translation strips",
    stimulus:
      "Comparing Talk and Writing\nEveryday Talk (natural out loud with friends): 'Wait—are we gonna paint the cardboard castle now, or what? That'd be kinda awesome!'\nWritten Standard English (clear on the page for school or letters): 'Are we going to paint the cardboard castle now? That would be exciting.'",
    teach:
      "Spoken English and written English both do important jobs, yet they follow different conventions. When we chat out loud, we blend words together ('gonna', 'wanna', 'gotta', 'kinda'), use pause fillers ('um', 'like', 'you know'), and lean on hand gestures or voice tone to fill in meaning. When we write standard English for reports, letters, or essays, readers cannot see our faces or hear our tone, so we spell out words cleanly ('going to', 'want to', 'have to', 'somewhat'), trim spoken fillers, and write complete sentences. Noticing the difference helps you keep natural voice in character dialogue while writing clearly everywhere else.",
    guided: {
      prompt: "Look at the 'Comparing Talk and Writing' model. Which written standard English phrase accurately converts the casual spoken phrase 'We're gonna wanna bring flashlights'?",
      choices: [
        "We are going to want to bring flashlights.",
        "We gonna want bring flashlights.",
        "Like, we're gonna totally want flashlights.",
      ],
      correct: 0,
      hint: "Spell out both blended spoken words ('gonna' and 'wanna') into their full standard written forms.",
    },
    practice: {
      prompt: "Which sentence reads like polished written standard English for a school science report rather than casual hallway talk?",
      choices: [
        "So yeah, the caterpillar basically kinda wraps itself up and stuff.",
        "Um, you know how caterpillars gotta make a shell thing before turning into butterflies?",
        "Before transforming into a butterfly, the caterpillar forms a protective chrysalis.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each sentence into whether it sounds like casual everyday talk or reads like written standard English.",
      pairs: [
        ["'I dunno, maybe we oughta try the blue wire.'", "Sounds like everyday talk"],
        ["'Perhaps we should test the blue wire next.'", "Reads like written standard English"],
        ["'Wait, that volcano thing was, like, super loud!'", "Sounds like everyday talk"],
        ["'The baking-soda reaction produced a loud fizz.'", "Reads like written standard English"],
      ],
    },
    check: {
      prompt: "A writer recorded an oral brainstorm: 'We gotta check the rain gauge every morning, ya know, cuz the water dries up.' Which conversion turns it into clean written standard English while keeping the exact same idea?",
      choices: [
        "We gotta check the rain gauge every morning cuz water dries up.",
        "We have to check the rain gauge each morning because the water evaporates.",
        "Rain gauges exist in the morning, ya know.",
      ],
      correct: 1,
    },
    reteach:
      "Think of Everyday Talk and Written English like two outfits in your closet—neither one is bad; each fits a different occasion! Playground talk loves shortcuts like 'gonna', 'wanna', 'cuz', and fillers like 'um' and 'ya know' because your listener stands right beside you. School writing needs full, crisp words ('going to', 'want to', 'because') and zero fillers so any reader—even one far away—understands you on the very first read. When you revise, read your draft aloud and circle any word you would only mumble in conversation.",
    transfer: {
      setting: "Letter to a neighborhood park ranger",
      prompt: "You want to ask a park ranger about owl boxes in a written letter. You first thought aloud: 'Hey, I wanna know how ya hang those owl boxes up.' Which written line fits your letter best?",
      choices: [
        "I would like to learn how rangers mount owl nesting boxes safely in tall trees.",
        "Hey ranger, I wanna know how ya put those owl things up there.",
        "So like, how do you gotta hang owl boxes up, ya know?",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare 'That bridge is kinda wobbly, so we're gonna add more tape' with 'That bridge is somewhat unsteady, so we are going to add extra tape.' What key difference separates the two versions?",
      choices: [
        "The second version removes the writer's plan to add tape",
        "The first version uses formal academic vocabulary suited for an encyclopedia",
        "The second version converts blended spoken forms ('kinda', 'gonna') into full written standard English while keeping the exact meaning",
      ],
      correct: 2,
      rubric: {
        what: "recognizing differences between casual spoken phrasing and written standard English and converting spoken forms cleanly",
        notYet: "Keeps blended talk spellings ('gonna', 'wanna', 'cuz') and spoken fillers inside formal reports or cannot distinguish talk style from written style.",
        partly: "Replaces obvious contractions like 'gonna' yet misses conversational fillers ('like', 'ya know', 'stuff') or explains the difference vaguely.",
        yes: "Accurately distinguishes everyday talk from written standard English, converts casual phrasing cleanly, and names specific differences between them.",
      },
    },
  },

  // =========================================================================
  // OPINION & ARGUMENT WRITING — W.3.1 (5 skills)
  // =========================================================================

  "ccss.writing.3.w.1": {
    materials: "four-box opinion organizer (Opinion Opening / Reason 1 / Reason 2 / Concluding Wrap-Up), linking-word bank, and mentor essay",
    stimulus:
      "Mentor Opinion Piece — Extend Library Checkout Limits\nOakridge Elementary should let third graders check out three library books instead of two. Reading is more enjoyable when we have choices for class reports and free time. First, keeping one research book and two story books helps students finish homework without giving up bedtime reading. Because chapter books take several evenings to finish, having a backup book prevents running out over a rainy weekend. Furthermore, students who pick extra books practice choosing titles at their own interest level. For all of these reasons, raising the checkout limit to three books will help every third grader grow as an independent reader.",
    teach:
      "A complete Grade 3 opinion piece works like a sturdy table with four parts all supporting one clear point of view. First, the introduction names the topic and states your opinion plainly so the reader knows where you stand right away. Second, your body gives strong, distinct reasons—backed by concrete details—that prove why your view makes sense. Third, linking words such as 'because', 'furthermore', and 'for example' connect your opinion to each reason smoothly. Fourth, a conclusion wraps up the whole argument without wandering onto a new topic.",
    guided: {
      prompt: "Read 'Extend Library Checkout Limits'. Which sentence would BREAK the unity of this opinion piece if inserted into the middle?",
      choices: [
        "For example, a student studying honeybees could borrow a bee guide plus two mystery novels.",
        "Actually, our cafeteria should also serve warm pretzels every Tuesday afternoon.",
        "Since third graders read more pages each month, two books disappear before library day returns.",
      ],
      correct: 1,
      hint: "Every paragraph and sentence in an opinion piece must keep working for the same point of view about library books.",
    },
    practice: {
      prompt: "How do the four parts of 'Extend Library Checkout Limits' work together as one whole opinion piece?",
      choices: [
        "It states one clear claim about checking out three books, backs it with two connected reasons using signal words like 'because' and 'furthermore', and ends by restating the benefit.",
        "It lists random library rules without stating any opinion or ending sentence.",
        "It argues for three books at the start and switches to arguing for only one book at the end.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence from 'Extend Library Checkout Limits' to its structural job in the whole opinion piece.",
      pairs: [
        ["'Oakridge Elementary should let third graders check out three library books instead of two.'", "Opinion opening stating the point of view"],
        ["'First, keeping one research book and two story books helps students finish homework without giving up bedtime reading.'", "Supporting reason backing the claim"],
        ["'Because chapter books take several evenings to finish, having a backup book prevents running out over a rainy weekend.'", "Linked explanation using a signal word"],
        ["'For all of these reasons, raising the checkout limit to three books will help every third grader grow as an independent reader.'", "Concluding wrap-up restating the argument"],
      ],
    },
    check: {
      prompt: "Maya drafted an opinion essay arguing that her class should adopt a compost bin, and she included an opening claim, two detailed reasons, and a wrap-up ending—yet her sentences feel choppy and disconnected. Which element is still missing to make it a complete Grade 3 opinion piece?",
      choices: [
        "A fictional talking raccoon character in the middle paragraph",
        "A second unrelated opinion arguing about recess kickball",
        "Linking words and phrases such as 'because', 'for example', and 'therefore' connecting her opinion to her reasons",
      ],
      correct: 2,
    },
    reteach:
      "Check any whole opinion piece against the O-R-L-E checklist: Opinion, Reasons, Links, Ending. O: Does the opening name the topic and state ONE steady point of view? R: Do at least two distinct reasons truly prove that view, with every sentence staying loyal to the same side? L: Do linking words ('because', 'since', 'for example', 'therefore') glue opinion and reasons together? E: Does the ending land the argument smoothly instead of stopping abruptly or changing topics?",
    transfer: {
      setting: "Student council suggestion box",
      prompt: "You want to submit a complete one-paragraph opinion piece to student council arguing for a quiet reading bench near the blacktop. Which plan includes every part needed for a cohesive opinion piece?",
      choices: [
        "Describe what wood benches look like in three nearby city parks without stating what you want",
        "Open by proposing a quiet reading bench, give two reasons linked with 'because' and 'for example', and close by explaining how the bench helps students recharge",
        "Write one sentence saying 'I like benches' followed by a list of your favorite chapter books",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review three short drafts arguing that third graders should help care for a school rain barrel. Which draft succeeds as ONE complete, unified opinion piece?",
      choices: [
        "Third graders should help maintain a school rain barrel. First, collecting rainwater saves tap water because we can water our garden beds for free. For example, one spring storm can fill a whole barrel for dry weeks. Also, measuring rainfall builds our science skills. Therefore, caring for a rain barrel is a smart, useful job for our class.",
        "Rain barrels are blue plastic tubs. Sometimes rain falls on Tuesdays. I like jumping in puddles wearing yellow boots. Maybe we should get a rain barrel or maybe a basketball hoop.",
        "Third graders should maintain a rain barrel. I really think we should do it. It would be awesome to have a rain barrel because I want one.",
      ],
      correct: 0,
      rubric: {
        what: "writing a complete, unified opinion piece with an opening claim, supported reasons, linking words, and a conclusion",
        notYet: "States a topic or personal preference without supporting reasons, linking words, or a clear ending, or switches opinions mid-piece.",
        partly: "Includes a clear opinion and reasons yet omits linking words, wanders off point in one sentence, or stops without a concluding wrap-up.",
        yes: "Produces a complete, cohesive opinion piece with an introduction, distinct supported reasons, logical linking words, and a conclusion all serving one point of view.",
      },
    },
  },

  "ccss.writing.3.w.1a": {
    materials: "opinion-opening blueprint strip (1. Name Topic/Text + 2. State Opinion + 3. Preview Reason Plan) and mentor openings",
    stimulus:
      "Comparing Opinion Openings — Class Book Review of 'Charlotte's Web'\nDraft 1: I read Charlotte's Web. It is a good book.\nDraft 2: In E. B. White's novel 'Charlotte's Web', Charlotte is the wisest character in the entire barn. Two clear moments show her wisdom: first, she designs clever messages in her web to save Wilbur, and second, she stays calm when everyone else panics.",
    teach:
      "A strong opinion opening does three jobs in just two or three sentences so readers immediately know where your piece is heading. Job 1: Introduce the exact topic or text ('In E. B. White's novel Charlotte's Web'). Job 2: State a crisp, unmistakable opinion rather than a vague fact ('Charlotte is the wisest character in the entire barn'). Job 3: Set up an organizational plan that previews the order your reasons will follow—like signaling 'first' and 'second'—so your reader has a roadmap before paragraph two even begins.",
    guided: {
      prompt: "Compare Draft 1 and Draft 2 in the 'Charlotte's Web' example. What does Draft 2 add that Draft 1 leaves out?",
      choices: [
        "Draft 2 hides the book's title until the end of the essay",
        "Draft 2 repeats 'good book' three times instead of giving details",
        "Draft 2 states a specific opinion about Charlotte and lays out a two-part plan showing the order of upcoming reasons",
      ],
      correct: 2,
      hint: "Look at the second sentence of Draft 2 and notice how it previews 'first' and 'second'.",
    },
    practice: {
      prompt: "Which opening paragraph introduces the topic of school composting, states a clear opinion, AND sets up an organizational plan for the piece?",
      choices: [
        "Compost bins hold vegetable scraps and dry leaves. Our janitor empties big rolling bins after third-grade lunch.",
        "Every elementary cafeteria throws away leftover apple cores and peels each lunch period. Our school should start a lunchroom compost program for two main reasons: it cuts down cafeteria trash and creates rich soil for our science garden.",
        "I think composting is neat. You should definitely try composting soon because it is cool.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each opening sentence from a student draft to what is strong or missing in its opinion setup.",
      pairs: [
        ["'Bicycles have two rubber tires and a metal chain.'", "Names a topic but states no opinion or plan"],
        ["'Bike lanes near our school are essential.'", "States a clear opinion but has not previewed its reasons yet"],
        ["'Our neighborhood needs painted bike lanes because they protect riders and encourage families to pedal to school.'", "Names topic, states opinion, and previews a two-reason plan"],
        ["'I think it is really important for everyone.'", "Missing both the specific topic and an organizational plan"],
      ],
    },
    check: {
      prompt: "Omar's opening says: 'Our town park should add a shade pavilion for three reasons: first, families need shelter from hot summer sun; second, rain will not cancel picnics; and third, classes can hold outdoor reading circles underneath.' If Omar follows his own organizational plan, what should his VERY FIRST body section explain?",
      choices: [
        "How a shade pavilion protects families from hot summer sun",
        "How classes can hold outdoor reading circles underneath",
        "How much new wooden benches cost at a hardware store",
      ],
      correct: 0,
    },
    reteach:
      "Picture your opinion opening like the trailhead sign at the start of a hike: it tells hikers what trail they are on (Topic/Text), where the summit view is (Your Opinion), and the exact stops along the way (Your Reason Roadmap). Use a simple three-slot frame to test your opening: '[Topic/Text] should/is [Clear Opinion] for two reasons: first, [Reason 1], and second, [Reason 2].' Once your roadmap sits in the opening, drafting the rest of the piece in that exact order becomes smooth and organized.",
    transfer: {
      setting: "Editorial for the school newsletter",
      prompt: "You are opening an opinion piece urging your school to host a Friday board-game club. Which opening fulfills all three W.3.1a jobs cleanly?",
      choices: [
        "Board games have plastic pieces, dice, and cardboard paths that players move along.",
        "Friday afternoons are my favorite time of the whole week at our school.",
        "Our school should launch a Friday board-game club because games sharpen strategy skills and help students from different classes make new friends.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate drafted this weak opening about a class trip: 'The aquarium is a place with fish. I want to go there.' Which revision introduces the topic, states an opinion, and sets up a clear reason plan?",
      choices: [
        "Fish, sharks, and sea turtles swim inside giant glass tanks at the city aquarium.",
        "Our third grade should choose the city aquarium for our spring field trip for two strong reasons: we can observe ocean habitats we studied in science, and we can question real marine biologists.",
        "I really want to visit the city aquarium soon because aquariums are the very best places anywhere.",
      ],
      correct: 1,
      rubric: {
        what: "opening an opinion piece by naming the topic or text, stating a clear opinion, and laying out an organizational plan",
        notYet: "Names a fact or broad preference without stating a clear opinion or organizing how reasons will unfold.",
        partly: "Introduces the topic and states a clear opinion yet does not set up an organizational plan previewing the order of reasons.",
        yes: "Writes an engaging opening that introduces the topic or text, states a clear point of view, and previews the planned order of supporting reasons.",
      },
    },
  },

  "ccss.writing.3.w.1b": {
    materials: "two-column reason-sorting mat (Truly Supports My Opinion / Repeats Claim or Off-Topic) and reason-card strips",
    stimulus:
      "Reason Planning Board — Class Chess Club\nStated Opinion: Our school should offer an after-school chess club for third graders.\nCandidate A: Chess helps players plan two or three moves ahead, which builds patience and problem-solving skills.\nCandidate B: Chess is really fun and everyone should definitely play it.\nCandidate C: The school gym got freshly painted blue lines last August.\nCandidate D: Students from different homerooms can pair up across a board and build new friendships.",
    teach:
      "An opinion only persuades a reader when it is backed by real, distinct reasons rather than just repeating the same opinion in louder words. Saying 'we should have a chess club because chess is fun and great' circles right back to the claim without explaining WHY. Strong reasons bring new evidence—such as how chess sharpens planning skills (Candidate A) and builds friendships across classrooms (Candidate D)—while staying strictly focused on the stated claim instead of wandering to unrelated school facts.",
    guided: {
      prompt: "Look at the Reason Planning Board for 'Class Chess Club'. Which TWO candidates provide distinct, genuine reasons that actually back up the stated opinion?",
      choices: [
        "Candidate A and Candidate D",
        "Candidate B and Candidate C",
        "Candidate A and Candidate B",
      ],
      correct: 0,
      hint: "Rule out the card that just repeats the opinion ('fun') and the card about unrelated gym paint.",
    },
    practice: {
      prompt: "A student argues: 'Third graders should care for a classroom bearded dragon.' Which sentence offers a TRUE supporting reason rather than merely restating the opinion?",
      choices: [
        "A bearded dragon would be the most exciting lizard any classroom could ever want.",
        "Measuring the lizard's daily greens and tracking tank temperature gives students real hands-on science responsibility.",
        "My older cousin owns two goldfish and a spotted turtle at home.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each candidate note for the opinion 'Our playground needs a second drinking fountain near the track' into whether it truly supports the opinion or does not.",
      pairs: [
        ["Runners and soccer players wait in a long line at the single fountain by the door.", "Supports the opinion"],
        ["Staying hydrated during warm afternoons helps students return to class focused.", "Supports the opinion"],
        ["We really need another water fountain because having two is much better.", "Merely repeats the opinion"],
        ["The playground swings were installed five years ago.", "Off-topic detail"],
      ],
    },
    check: {
      prompt: "Why do these two sentences NOT count as two DISTINCT reasons for planting shade trees along the sidewalk: 'First, shade trees keep walkers cool in July. Second, leafy trees block the hot summer sun for people walking past'?",
      choices: [
        "Because neither sentence mentions what kind of tree to plant",
        "Because shade trees cannot grow beside sidewalks",
        "Because both sentences state the exact same sun-shade reason in slightly different words instead of adding a second distinct benefit",
      ],
      correct: 2,
    },
    reteach:
      "Test every reason card with the 'Why Does That Matter?' test before putting it into your outline. First, check that your reason does not simply echo 'because I like it' or 'because it is awesome.' Second, compare Reason 1 and Reason 2 side by side: if they say the same thing with synonyms, combine them and brainstorm a brand-new angle—such as safety, learning, teamwork, or saving resources. Third, check that every reason points directly at your stated claim.",
    transfer: {
      setting: "Family meal-planning note",
      prompt: "You want to persuade your family to start a Friday soup-and-salad night. Which pair gives TWO distinct, convincing reasons that genuinely support your suggestion?",
      choices: [
        "Friday soup night would be great, and everyone will think Friday soup night is awesome.",
        "Cooking one big pot saves evening cleanup work, and a salad bar lets each person choose favorite fresh vegetables.",
        "We ate pancakes last Sunday morning, and my favorite bowl has blue stripes.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer states: 'Our city library should extend Saturday afternoon craft hours.' Which pair of supporting statements offers two distinct, relevant reasons?",
      choices: [
        "Extended hours let families who work weekday mornings attend together, and hands-on crafts inspire young visitors to check out matching how-to books.",
        "Craft hours are super fun for kids, and the library roof was repaired last winter.",
        "The library should stay open longer on Saturday crafts because longer craft time is what kids want most.",
      ],
      correct: 0,
      rubric: {
        what: "generating and selecting distinct, relevant reasons that genuinely support a stated opinion",
        notYet: "Repeats the opinion in slightly different words ('because it is cool') or supplies off-topic facts that do not back the claim.",
        partly: "Supplies one genuine reason alongside a circular restatement or two reasons that repeat the same point.",
        yes: "Sorts candidate notes accurately and supplies at least two distinct, concrete reasons that genuinely back the stated opinion.",
      },
    },
  },

  "ccss.writing.3.w.1c": {
    materials: "opinion signal-word cards (because, since, for example, therefore, in addition) and opinion-reason sentence bridges",
    stimulus:
      "Signal-Word Bridge Guide — Pollinator Garden Opinion\n'because' / 'since' -> introduces the reason right behind a claim.\n'for example' -> introduces a concrete illustration proving a reason.\n'therefore' -> introduces a logical result or conclusion that follows from the reasons.\nDraft pair: 'Our school should plant lavender and coneflowers along the fence. _____ these native blooms feed bees and butterflies all summer.'",
    teach:
      "Linking words and phrases act like road signs inside an opinion piece, showing readers the exact logical turn between your claim and your reasons. Use 'because' or 'since' to hook a reason directly onto an opinion ('since native blooms feed bees'). Use 'for example' when you zoom into one specific instance that proves your reason ('For example, purple coneflowers attract monarch butterflies'). Use 'therefore' when you pull your reasons together to state what logically follows ('Therefore, planting a pollinator border benefits our whole yard').",
    guided: {
      prompt: "Look at the Pollinator Garden draft pair: 'Our school should plant lavender and coneflowers along the fence, _____ these native blooms feed bees and butterflies all summer.' Which linking word fits the logic?",
      choices: [
        "for example",
        "because",
        "therefore",
      ],
      correct: 1,
      hint: "The second part gives the exact REASON why the school should plant those flowers.",
    },
    practice: {
      prompt: "Read this opinion excerpt: 'A morning walking club wakes up students' brains before math class. _____, third graders who walked two courtyard laps solved their warm-up puzzles with steady focus.' Which phrase fits the blank best?",
      choices: [
        "Since",
        "Therefore",
        "For example",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each linking word or phrase to the logical connection it signals inside an opinion piece.",
      pairs: [
        ["'because'", "Connects an opinion directly to its reason"],
        ["'since'", "Opens a sentence with a reason before the claim"],
        ["'for example'", "Introduces a concrete case that proves a reason"],
        ["'therefore'", "Signals a logical conclusion drawn from earlier reasons"],
      ],
    },
    check: {
      prompt: "Which opinion sentence uses the linking word 'therefore' in the exact logical direction it requires?",
      choices: [
        "Reusable steel water bottles cut down daily plastic waste; therefore, every classroom should encourage them.",
        "Every classroom should encourage reusable steel water bottles; therefore, plastic bottles create trash.",
        "Reusable steel water bottles come in blue and green; therefore, my brother owns a bike.",
      ],
      correct: 0,
    },
    reteach:
      "Check linking words with the Arrow Test: draw an arrow from the REASON to the RESULT or CLAIM. When the claim comes first and the reason comes second, plug in 'because' or 'since' (Claim <- Reason). When you move from a broad reason down to one zoomed-in detail, plug in 'for example' (General -> Specific). When your reasons come first and lead forward to your final action or conclusion, plug in 'therefore' (Reasons -> Conclusion). Picking the arrow's direction makes signal words effortless.",
    transfer: {
      setting: "Letter advocating for bike racks",
      prompt: "You wrote: '_____ twenty students now ride bicycles to school each morning, the single rack by the front gate overflows onto the grass.' Which opening signal word shows that the first clause is the reason for the overflow?",
      choices: [
        "For instance",
        "As a result",
        "Since",
      ],
      correct: 2,
    },
    show: {
      prompt: "Select the paragraph that connects opinion, reason, example, and conclusion with accurate linking words throughout.",
      choices: [
        "Our class should keep a quiet puzzle table therefore indoor recess feels calmer. For example, students stay peaceful since puzzle tables exist.",
        "Our class should keep a quiet puzzle table because indoor recess can feel noisy. For example, two students working on a state-map puzzle can chat softly and rest. Therefore, adding a puzzle corner helps everyone return to afternoon lessons refreshed.",
        "Our class should keep a quiet puzzle table for example indoor recess gets loud. Because two students work on maps, since everyone returns refreshed.",
      ],
      correct: 1,
      rubric: {
        what: "connecting opinions, reasons, examples, and conclusions using logically matched linking words such as because, since, for example, and therefore",
        notYet: "Stacks opinion and reason sentences with no linking words or inserts signal words that reverse the logic (such as swapping 'because' and 'therefore').",
        partly: "Uses 'because' accurately yet repeats it for every connection instead of varying with 'since', 'for example', or 'therefore'.",
        yes: "Selects and uses 'because', 'since', 'for example', and 'therefore' accurately to signal exact logical links between opinion, reasons, examples, and conclusions.",
      },
    },
  },

  "ccss.writing.3.w.1d": {
    materials: "opinion-ending comparison cards (Strong Wrap-Up vs. Abrupt Stop vs. New Topic) and conclusion sentence starters",
    stimulus:
      "Opinion Draft — Build a Little Free Library Box\nOpening & Reasons: Our neighborhood park should install a Little Free Library wooden book box near the picnic shelter. First, families can swap finished chapter books at no cost, so kids always have fresh stories to read. Second, sharing favorite titles sparks friendly conversations between neighbors of every age.\nEnding Option A: That is all I have to say about wooden boxes.\nEnding Option B: Also, the park needs two new swings on the east hill.\nEnding Option C: By placing a Little Free Library beside the shelter, our park can put free stories into neighbors' hands and bring the whole block closer together.",
    teach:
      "An opinion piece needs a strong landing at the end so your reader remembers what you argued and why it matters. A concluding statement or section does NOT stop abruptly ('That is all'), and it does NOT introduce a brand-new argument at the last second ('Also, we need new swings'). Instead, a strong opinion ending echoes your main point of view in fresh words, ties back briefly to the reasons you gave, and leaves the reader with a clear takeaway or call to action.",
    guided: {
      prompt: "Read the three ending options for 'Build a Little Free Library Box'. Which option wraps up the argument effectively, and why?",
      choices: [
        "Ending Option A, because it politely tells the reader the paragraph is finished",
        "Ending Option B, because adding a brand-new request about swings gives the reader more to think about",
        "Ending Option C, because it restates the book-box opinion in fresh words and pulls together both sharing and community reasons",
      ],
      correct: 2,
      hint: "Look for the ending that echoes the Little Free Library claim AND wraps up both reasons already argued.",
    },
    practice: {
      prompt: "Sam argued that third graders should host an autumn seed swap because it saves money on garden supplies and teaches students how different plants reproduce. Which concluding statement lands Sam's argument best?",
      choices: [
        "Hosting an autumn seed swap is a low-cost way for our grade to launch spring gardens while discovering plant life cycles firsthand.",
        "Bye, thank you for reading my essay about seeds.",
        "Sunflowers grow very tall in August and produce striped seeds.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each draft opinion ending to the critique that accurately evaluates how well it closes the piece.",
      pairs: [
        ["'Therefore, adding covered bike racks protects bicycles from rain and encourages safe riding every day.'", "Strong conclusion: echoes opinion and ties back to reasons"],
        ["'Well, that is the end of my paper about bike racks.'", "Weak stop: announces the end without wrapping up the argument"],
        ["'By the way, our school cafeteria should serve warm cider too.'", "Off-track ending: introduces a brand-new unrelated claim"],
        ["'For these reasons, let us vote yes on covered bike racks at Friday's council meeting.'", "Strong conclusion with a clear call to action"],
      ],
    },
    check: {
      prompt: "A writer argued that reading aloud for ten minutes after lunch helps students transition calmly into afternoon lessons and discover exciting genres. Which ending weakens the piece by drifting away from the argument?",
      choices: [
        "Giving our class ten peaceful minutes of read-aloud time each afternoon opens doors to new books while helping every mind settle.",
        "I also really enjoy playing four-square on the sunny court before lunch ends.",
        "For both calmer afternoons and wider book choices, a daily post-lunch read-aloud belongs on our schedule.",
      ],
      correct: 1,
    },
    reteach:
      "Think of an opinion conclusion like the bow tied on top of a gift box—it holds everything you already packed inside without cramming in a surprise extra gift. Follow a two-beat recipe: Beat 1, restate your opinion in fresh wording (not copied word for word from sentence one). Beat 2, glance back at the big payoff of your reasons so the reader nods and thinks, 'Yes, that really does follow from what I just read.' Never close with 'The End' or 'That's all!'",
    transfer: {
      setting: "Neighborhood park suggestion card",
      prompt: "You argued on a park feedback card that the walking trail needs distance markers every quarter mile because markers help walkers pace themselves and help emergency helpers locate spots clearly. Which closing line wraps up your card strongest?",
      choices: [
        "Clear quarter-mile trail markers would make every walk both easier to track and safer for our entire neighborhood.",
        "Those are my two reasons, so I am done writing now.",
        "Sometimes squirrels chase each other across the gravel path near the bridge.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two endings for an opinion essay arguing that classrooms should hold a weekly show-and-tell of handmade crafts (reasons: celebrates creativity and builds confident speaking). Which explanation identifies the stronger conclusion accurately?",
      choices: [
        "'I hope you liked my reasons about crafts' is stronger because it sounds friendly without repeating any ideas",
        "'Next week let us also plan a bake sale' is stronger because it adds a second exciting idea at the close",
        "'A weekly handmade showcase turns Friday afternoons into a celebration of student creativity and confident voices' is stronger because it echoes the opinion and pulls both reasons together",
      ],
      correct: 2,
      rubric: {
        what: "writing and evaluating concluding statements that wrap up an opinion and its supporting reasons",
        notYet: "Ends abruptly with phrases like 'That's all', stops right after the last detail, or introduces an unrelated new topic.",
        partly: "Restates the opening sentence word for word without reflecting the reasons given or leaving a clear takeaway.",
        yes: "Crafts and selects concluding statements that echo the opinion in fresh language, tie back to the supporting reasons, and give a satisfying wrap-up.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE & EXPLANATORY WRITING — W.3.2 (5 skills)
  // =========================================================================

  "ccss.writing.3.w.2": {
    materials: "informative four-part blueprint (Topic Intro / Grouped Sections with Facts & Definitions / Connectors / Conclusion) and mentor article",
    stimulus:
      "Mentor Informative Piece — How Honeybees Make Honey\nHoneybees turn flower nectar into sweet honey through teamwork inside their hive. First, worker bees fly from blossom to blossom sipping nectar—a sugary liquid made by flowers—and store it in a special honey stomach. When a worker returns, she passes the nectar to hive bees, and they chew it to mix in natural enzymes. Next, hive bees spread thin drops into wax honeycomb cells, but the nectar is still too watery to store safely. Therefore, bees fan their wings steadily to evaporate extra water until the honey turns thick. Also, once a cell is full, bees seal it with a clean wax cap. Through collecting, fanning, and sealing together, a honeybee colony builds a lasting food supply for winter.",
    teach:
      "An informative piece teaches a reader clearly about a real topic from start to finish without trying to win an argument or tell a made-up story. Look at how 'How Honeybees Make Honey' brings every informative craft move together: it opens by naming the topic clearly, groups related steps in logical order, develops the topic with accurate facts and a plain definition ('nectar—a sugary liquid made by flowers'), connects ideas smoothly with words like 'and', 'but', and 'also', and closes with a wrap-up pulling the whole process together.",
    guided: {
      prompt: "Read 'How Honeybees Make Honey'. Which sentence best shows how the author maintains an accurate, on-topic informative focus?",
      choices: [
        "Every sentence teaches verified facts about nectar collection, fanning, and sealing wax cells without drifting into personal opinions about favorite desserts.",
        "The author argues that bees are much better pets than hamsters.",
        "The author invents a talking queen bee named Bella who wins a baking contest.",
      ],
      correct: 0,
      hint: "Notice the author's purpose: teaching clear, accurate information about one topic from beginning to end.",
    },
    practice: {
      prompt: "Which revision would weaken the accuracy and focus of 'How Honeybees Make Honey' if inserted into the middle?",
      choices: [
        "Bees beat their tiny wings hundreds of times per second to move warm air across the open wax cells.",
        "Sealed honeycomb cells keep honey fresh without spoiling for months.",
        "Once, my uncle bought a big jar of clover honey at a roadside farm stand that also sold red apples.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each feature inside 'How Honeybees Make Honey' to the informative writing element it demonstrates.",
      pairs: [
        ["'Honeybees turn flower nectar into sweet honey through teamwork inside their hive.'", "Topic introduction"],
        ["'nectar—a sugary liquid made by flowers'", "Key-term definition developing the topic"],
        ["'but the nectar is still too watery' and 'Also, once a cell is full'", "Connectors linking related ideas"],
        ["'Through collecting, fanning, and sealing together, a honeybee colony builds a lasting food supply for winter.'", "Concluding wrap-up of what was taught"],
      ],
    },
    check: {
      prompt: "A classmate is planning a complete informative report about how sea otters stay warm in cold Pacific waters. Which outline contains ALL essential parts of a Grade 3 informative piece?",
      choices: [
        "Title -> Three random ocean jokes -> A drawing of a pirate ship",
        "Topic intro -> Grouped sections on thick fur (with a definition of 'underfur') and high-energy food linked with connectors -> Summary conclusion",
        "Opinion claim arguing sea otters are cute -> Two reasons why zoos should buy more otters -> Call to vote",
      ],
      correct: 1,
    },
    reteach:
      "Think of a complete informative piece as a mini museum exhibit you build for a curious visitor. At the entrance sits your Introduction naming what the exhibit teaches. Inside stand neat Display Cases—grouped sections packed with true facts, clear definitions of unfamiliar words, and smooth connector words ('also', 'another', 'but') guiding visitors from case to case. At the exit sits your Conclusion summarizing the main takeaway so visitors leave smarter than when they walked in.",
    transfer: {
      setting: "Nature center trifold brochure",
      prompt: "You are editing a nature center brochure that teaches visitors how maple trees make sap in spring. Which version reads as a complete, accurate, well-structured informative piece?",
      choices: [
        "Sugar maple trees produce sweet sap each early spring through daily temperature swings. During freezing nights, pressure inside the trunk draws water up from the roots; also, warm sunny days push the sugary sap outward. Sap—the watery liquid that carries nutrients through a tree—flows through small spouts into buckets. Finally, boiling off extra water leaves golden syrup. Together, winter cold and spring warmth turn clear tree sap into a classic forest harvest.",
        "Maple trees are very tall and pretty in October when their leaves turn orange. I love putting syrup on pancakes every Sunday morning!",
        "Trees have roots and bark. Some birds build nests on high branches. Squirrels like acorns too.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate two short student drafts explaining how compost turns food scraps into garden soil. Which draft demonstrates complete Grade 3 informative craft?",
      choices: [
        "Compost is cool stuff in a wooden box. You put banana peels in it. My dog barked at the bin once. Dirt is brown.",
        "Everyone should definitely love composting because gardens look super pretty and buying soil bags costs way too much money.",
        "Composting recycles kitchen scraps and yard clippings into rich garden soil. First, gardeners layer 'greens' like fruit peels with 'browns' like dry leaves. Next, tiny decomposers—living helpers such as worms and bacteria—break down the scraps, and turning the pile adds fresh oxygen. Warmth speeds the work, but a dry pile slows down, so watering lightly keeps it active. After several weeks, leftover scraps become dark humus that feeds growing plants.",
      ],
      correct: 2,
      rubric: {
        what: "writing a complete informative piece with an introduction, grouped factual sections, definitions, connectors, and a conclusion",
        notYet: "Lists disconnected facts or slips into personal opinion or story narration without organizing information into clear parts.",
        partly: "Introduces the topic and supplies accurate facts yet leaves facts ungrouped, skips connectors or definitions, or stops without a conclusion.",
        yes: "Produces a complete, accurate, on-topic informative piece with an introduction, grouped and developed sections, smooth connectors, and a wrap-up conclusion.",
      },
    },
  },

  "ccss.writing.3.w.2a": {
    materials: "topic-grouping folder pockets, unsorted research fact cards, and diagram-label templates",
    stimulus:
      "Unsorted Fact Cards — Desert Tortoises\nCard 1: Desert tortoises dig underground burrows up to ten feet long to escape scorching midday heat.\nCard 2: A tortoise's high, domed shell protects its soft body from coyotes and ravens.\nCard 3: These reptiles eat desert wildflowers, prickly pear cactus pads, and dry grasses.\nCard 4: Thick, elephant-like front legs have sturdy claws built for scooping sandy soil.\nCard 5: Most desert tortoises live across the Mojave and Sonoran Deserts of the American Southwest.",
    teach:
      "Good informative writers do not dump every fact onto the page in the order they found it. First, introduce your topic clearly so readers know what they are about to learn. Second, sort your gathered facts into related groups—for example, placing facts about where a desert tortoise lives in a Habitat section, shell and leg facts in a Body Features section, and food facts in a Diet section. Third, add a helpful illustration or labeled diagram right where a picture clarifies something words alone take longer to show, such as a cross-section of a ten-foot underground burrow.",
    guided: {
      prompt: "Look at the five Unsorted Fact Cards about Desert Tortoises. Which TWO cards belong grouped together inside a 'Body Features' section?",
      choices: [
        "Card 1 (burrows) and Card 5 (Mojave and Sonoran Deserts)",
        "Card 2 (high domed shell) and Card 4 (sturdy front claws)",
        "Card 3 (cactus pads) and Card 5 (American Southwest)",
      ],
      correct: 1,
      hint: "Look for the two cards that both describe physical parts of the tortoise's body.",
    },
    practice: {
      prompt: "You are adding ONE illustration to the Habitat section (Card 1 and Card 5) of your desert tortoise report. Which visual helps the reader understand that section best?",
      choices: [
        "A labeled cross-section diagram showing the tortoise resting inside its cool ten-foot underground burrow beneath hot desert sand",
        "A cartoon tortoise wearing sunglasses and riding a skateboard",
        "A photograph of a shiny green rain forest frog sitting on a wet leaf",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each fact card about coral reefs into the informative section heading where it belongs.",
      pairs: [
        ["Warm, shallow ocean waters near the equator support most coral reefs.", "Where Coral Reefs Grow"],
        ["Tiny animals called polyps build hard limestone skeletons together.", "How Reefs Are Formed"],
        ["Parrotfish scrape algae off coral while sea turtles nibble sea sponges.", "Animals That Feed on the Reef"],
        ["Reefs cover less than one percent of the ocean floor yet shelter a quarter of sea species.", "Where Coral Reefs Grow"],
      ],
    },
    check: {
      prompt: "Read this messy draft paragraph: 'Snowy owls live on the treeless Arctic tundra. They have bright yellow eyes and feathered toes that act like snowshoes. Lemmings make up most of a snowy owl's winter diet. During summer, Arctic daylight lasts nearly all day.' How should the writer reorganize these sentences?",
      choices: [
        "Delete every sentence that mentions the Arctic",
        "Put the sentences in alphabetical order by their first word",
        "Group the two Arctic tundra sentences together in a Habitat section, place feathered toes in Body Adaptations, and place lemmings in Diet",
      ],
      correct: 2,
    },
    reteach:
      "Before drafting a single paragraph of a report, spread your research notes out like puzzle pieces and sort them into labeled piles—such as Where It Lives, What It Looks Like, and How It Survives. Every note in the same pile becomes one clean paragraph or headed section! Then pause and ask, 'Which tricky fact would click instantly if my reader could SEE it?' Adding a clear, labeled sketch, map, or diagram turns confusing measurements or body parts into instant understanding.",
    transfer: {
      setting: "Classroom volcano museum poster",
      prompt: "You gathered notes for a poster introducing shield volcanoes. Which organization plan groups related facts logically AND pairs them with a purposeful diagram?",
      choices: [
        "Mix lava temperature, Hawaiian islands, and rock shapes randomly into one long paragraph with a smiley-face sticker",
        "Introduce shield volcanoes at the top, group location facts under 'Where They Form' and gentle-slope lava facts under 'Shape & Eruptions', and add a labeled side-view diagram comparing a wide shield slope to a steep cone",
        "Write only a giant diagram of a volcano with no introduction or grouped facts anywhere",
      ],
      correct: 1,
    },
    show: {
      prompt: "A writer sorted four notes about beaver lodges and chose an illustration. Which grouping and visual choice best applies W.3.2a?",
      choices: [
        "Introduce beaver lodges -> Group stick-and-mud wall facts under 'Building Materials' and underwater-doorway facts under 'Staying Safe' -> Add a labeled cutaway diagram showing the underwater entrance leading to the dry living chamber",
        "Start immediately with 'Sticks are brown' -> Put diet, dam height, and fur color all in one unsorted block -> Draw a decorative border of autumn leaves",
        "Introduce beaver lodges -> List one fact per page with no groupings -> Paste a random picture of a pine forest",
      ],
      correct: 0,
      rubric: {
        what: "introducing an informative topic, grouping related facts into coherent sections, and adding helpful illustrations or diagrams",
        notYet: "Lists unrelated facts in random order without introducing the topic or adds decorative drawings unrelated to the text.",
        partly: "Introduces the topic and groups most facts together yet leaves one misplaced fact in the wrong section or adds an unlabeled picture.",
        yes: "Introduces the topic clearly, sorts related facts into logical sections, and includes a labeled illustration or diagram that directly deepens reader understanding.",
      },
    },
  },

  "ccss.writing.3.w.2b": {
    materials: "fact-definition-detail magnifying card, glossary sticky notes, and topic-staying checklist",
    stimulus:
      "Informative Draft — Prairie Dog Towns\nPrairie dogs are social rodents that dig huge underground neighborhoods called 'burrows'—tunnels with separate rooms for sleeping, raising pups, and hiding from storms. Above ground, packed dirt mounds surround each doorway to keep rainwater from flooding the tunnels. One lookout, known as a 'sentinel', stands upright on a mound and barks distinct warning calls whenever a hawk or coyote approaches. Scientists have found that prairie dog calls actually describe a predator's size and color.",
    teach:
      "A bare topic sentence like 'Prairie dogs live underground' barely scratches the surface. Third-grade informative writers grow each section with three rich building blocks: verified facts ('packed dirt mounds surround each doorway'), plain definitions of important domain words ('burrows—tunnels with separate rooms'; 'sentinel—a lookout'), and concrete supporting details ('warning calls actually describe a predator's size and color'). Just as important, keep a sharp eye out for sneaky details that wander off the topic—even if a fun fact is true, leave it out if it does not build your section.",
    guided: {
      prompt: "Look closely at 'Prairie Dog Towns'. How does the writer develop the topic using a definition of a key word?",
      choices: [
        "By leaving 'burrows' unexplained so readers have to guess its meaning",
        "By telling a joke about dogs chasing tennis balls on a lawn",
        "By defining 'burrows' right inside the sentence as tunnels with separate rooms for sleeping, raising pups, and hiding from storms",
      ],
      correct: 2,
      hint: "Find the word in quotation marks in the very first sentence and look right after the dash.",
    },
    practice: {
      prompt: "You are adding ONE more sentence to the 'Prairie Dog Towns' paragraph. Which sentence develops the topic with a strong fact and detail instead of wandering off topic?",
      choices: [
        "My aunt owns a fluffy brown poodle that loves riding in the front seat of her truck.",
        "When the sentinel sounds the all-clear jump-yip call, neighboring prairie dogs pop back out to graze on prairie grass.",
        "Prairie dogs are cute little creatures that look funny when they sit up.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each sentence from a student's solar-oven draft to the exact role it plays—or identify if it wanders off topic.",
      pairs: [
        ["'Solar energy means light and heat power that comes straight from the sun.'", "Definition of a key term"],
        ["'Shiny foil flaps reflect extra sunlight down through the clear plastic lid.'", "Supporting fact and detail"],
        ["'Black construction paper inside the box absorbs heat and warms the marshmallow.'", "Supporting fact and detail"],
        ["'Last Saturday my family watched a parade downtown before eating pizza.'", "Off-topic detail to remove"],
      ],
    },
    check: {
      prompt: "A writer drafted this thin sentence for a report on tide pools: 'Barnacles live on ocean rocks.' Which expansion grows it with a fact, a key-word definition, AND a concrete detail?",
      choices: [
        "Barnacles are small shellfish called 'crustaceans'—hard-shelled animals related to crabs—that glue themselves to wet rocks and sweep tiny food bits from waves with feathery legs.",
        "Barnacles live on ocean rocks and also starfish and crabs live near beaches and sandcastles are fun to build.",
        "Barnacles live on ocean rocks because rocks are hard and gray and sit beside the salty water.",
      ],
      correct: 0,
    },
    reteach:
      "Treat every informative paragraph like planting a seed and giving it F-D-D nourishment: Facts, Definitions, and Details. First, underline any expert word a classmate might not know (like 'evaporation', 'echolocation', or 'chrysalis') and slip a quick kid-friendly definition right beside it using commas or dashes. Second, ask 'How?' or 'What does that look like?' after a basic fact to add concrete details. Third, run the Spotlight Check: if a detail does not shine light on your paragraph's main topic, trim it cleanly.",
    transfer: {
      setting: "School botanical garden plaque",
      prompt: "You are writing a garden sign explaining 'pollination' to visitors. Which draft uses a clear definition, accurate facts, and on-topic details?",
      choices: [
        "Flowers look bright in spring, and last Tuesday our bus took a detour past a yellow flower shop.",
        "Bees buzz around tulips and daisies because yellow and purple petals are pretty to see.",
        "Pollination—moving powdery pollen from one blossom to another—helps flowers form new seeds and fruit. As a bumblebee sips nectar, fuzzy hairs on its back trap yellow grains and brush them onto the next bloom.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate wants to improve this thin paragraph about glaciers: 'Glaciers are big ice. They move slowly.' Which revision best grows the topic with facts, a definition, and staying-on-topic details?",
      choices: [
        "Glaciers are very cold ice, and winter is my favorite season because I build snow forts with my cousins.",
        "A glacier is a slow-moving river of dense ice formed when layers of snow pack tightly over hundreds of years. As heavy ice creeps downhill, it scrapes boulders along its base and carves deep U-shaped valleys.",
        "Glaciers are big ice sheets that are huge and very chilly to stand near in cold places.",
      ],
      correct: 1,
      rubric: {
        what: "developing an informative section with verified facts, clear key-term definitions, and on-topic supporting details",
        notYet: "Writes only bare generalities or mixes in off-topic personal stories that do not develop the informative subject.",
        partly: "Supplies true facts about the topic yet skips defining unfamiliar domain terms or lets one off-topic sentence slip in.",
        yes: "Develops informative sections richly with accurate facts, clear embedded definitions of key terms, and concrete on-topic details.",
      },
    },
  },

  "ccss.writing.3.w.2c": {
    materials: "connector domino cards (also, another, and, more, but) and informative sentence strips",
    stimulus:
      "Informative Connector Lab — Barn Owls\n(1) Barn owls hunt silently over open fields at night, _____ their fringed wing feathers muffle the sound of rushing air.\n(2) Sharp night vision helps an owl spot a mouse in dim moonlight; _____, its uneven ear openings pinpoint tiny rustles beneath tall grass.\n(3) _____ helpful tool is the owl's curved talons, which grip prey securely.\n(4) Owls swallow small prey whole, _____ they cannot digest bones or fur, so they cough up neat gray pellets later.",
    teach:
      "Inside an informative section, related facts can sound like a stiff robot list unless you weave them together with connecting words and phrases. Use 'and', 'also', 'another', and 'more' when you add another matching fact or build on the same category ('Also, its uneven ear openings pinpoint tiny rustles'; 'Another helpful tool is the owl's curved talons'). Switch to 'but' when you signal a contrast or important exception ('Owls swallow small prey whole, but they cannot digest bones or fur'). Picking the connector that matches the real relationship helps readers follow your explanation effortlessly.",
    guided: {
      prompt: "Look at sentence (4) of the 'Barn Owls' lab: 'Owls swallow small prey whole, _____ they cannot digest bones or fur.' Which connector fits this contrast accurately?",
      choices: [
        "but",
        "also",
        "another",
      ],
      correct: 0,
      hint: "Swallowing whole prey contrasts with NOT being able to digest the bones or fur.",
    },
    practice: {
      prompt: "Look at sentence (3) of the 'Barn Owls' lab: '_____ helpful tool is the owl's curved talons, which grip prey securely.' Which word introduces one more item in the list of hunting tools?",
      choices: [
        "But",
        "Another",
        "And",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of informative facts to the connector that accurately shows how the two facts relate.",
      pairs: [
        ["Sea stars have five arms. They can regrow a lost arm.", "also (adds a second amazing fact)"],
        ["Penguins are birds with wings. They cannot fly through the air.", "but (shows an unexpected contrast)"],
        ["Solar panels power calculators. Streetlights use them too.", "and (joins two matching examples)"],
        ["One desert adaptation is waxy skin. _____ adaptation is shallow wide roots.", "another (introduces a next category item)"],
      ],
    },
    check: {
      prompt: "Read this draft sentence from a report on maple syrup: 'Workers collect gallons of clear sap, also it takes forty gallons of sap to boil down into just one gallon of syrup.' Why does replacing 'also' with 'but' sharpen the meaning?",
      choices: [
        "Because 'but' is a shorter word than 'also'",
        "Because 'also' can never appear inside an informative science report",
        "Because 'but' highlights the surprising contrast between collecting huge amounts of sap and getting a small yield of syrup",
      ],
      correct: 2,
    },
    reteach:
      "Sort Grade 3 informative connectors into just two color buckets: Green Plus-Signs ('and', 'also', 'another', 'more') and Orange U-Turn ('but'). Whenever your next fact marches in the SAME direction—adding a new feature, a second step, or an extra example—grab a Green Plus-Sign so ideas build smoothly. Whenever your next fact surprises the reader or adds a limit or exception ('Cacti store water well, BUT too much watering rots their roots'), flash the Orange U-Turn 'but'!",
    transfer: {
      setting: "Aquarium sea-turtle fact card",
      prompt: "You are linking two facts on an aquarium placard: 'Green sea turtles spend almost their whole lives underwater. They must rise to the surface to breathe air.' Which linked version uses the connector that shows this exact relationship?",
      choices: [
        "Green sea turtles spend almost their whole lives underwater, another they must rise to the surface to breathe air.",
        "Green sea turtles spend almost their whole lives underwater, but they must rise to the surface to breathe air.",
        "Green sea turtles spend almost their whole lives underwater, more they must rise to the surface to breathe air.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Choose the short informative paragraph about bicycles that uses 'and', 'also', 'another', and 'but' smoothly to show accurate relationships inside one section.",
      choices: [
        "Bicycle gears help riders adjust pedal effort, and hand brakes slow both wheels smoothly. Also, wide rubber tires grip gravel trails well. Another safety feature is a bright front headlight for cloudy evenings, but riders must still watch carefully at every crosswalk.",
        "Bicycle gears help riders adjust pedal effort, but hand brakes slow wheels. Another, wide tires grip gravel. Also riders must watch at crosswalks.",
        "Bicycle gears help riders adjust effort. Hand brakes slow wheels. Wide tires grip gravel. A headlight helps. Riders watch crosswalks.",
      ],
      correct: 0,
      rubric: {
        what: "connecting ideas within informative sections using linking words such as also, another, and, more, and but accurately",
        notYet: "Writes choppy unconnected sentences or inserts 'but' where ideas agree and 'also' where ideas contrast.",
        partly: "Connects facts repeatedly with 'and' yet rarely varies with 'also', 'another', or 'but' to distinguish additions from contrasts.",
        yes: "Weaves ideas within informative sections smoothly using 'and', 'also', 'another', 'more', and 'but' matched to addition or contrast.",
      },
    },
  },

  "ccss.writing.3.w.2d": {
    materials: "informative-closing comparison cards (Pulls Info Together / Stops Short / Drops Random Fact) and wrap-up frames",
    stimulus:
      "Informative Draft — How Origami Paper Cranes Take Shape\nOrigami transforms a single flat square of paper into a three-dimensional crane using careful folds and zero glue. First, folders crease diagonal and square guidelines so the paper bends cleanly into a diamond base. Next, lifting the lower petals forms slender wings, a graceful neck, and a pointed tail. Finally, pulling gently on the wings opens the center body.\nWeak Closing: That is how you fold paper.",
    teach:
      "An informative piece deserves a thoughtful closing statement or section that pulls together what the reader just learned instead of dropping off a cliff. Weak endings stop abruptly ('That is how you fold paper') or toss in a random new detail that was never explained ('Also, paper was invented long ago in China'). A strong informative conclusion steps back for a wide-angle view, sums up the main stages or big idea you taught, and reminds the reader why the topic is fascinating or useful.",
    guided: {
      prompt: "Look at the Weak Closing on 'How Origami Paper Cranes Take Shape'. Which revised closing pulls the piece's information together effectively?",
      choices: [
        "I hope you fold ten cranes tonight because cranes are cool.",
        "With just a series of crisp guidelines and careful petal folds, an ordinary paper square rises into a balanced origami crane.",
        "Some people also use scissors to cut paper snowflakes during December.",
      ],
      correct: 1,
      hint: "Choose the ending that gathers up the folding stages already taught without adding unrelated facts or casual sign-offs.",
    },
    practice: {
      prompt: "Elena wrote a two-paragraph report explaining how rain gauges measure rainfall using a clear funnel, a narrow marked tube, and daily readings. Which concluding statement best closes out what she taught?",
      choices: [
        "My raincoat is yellow with silver snaps down the front.",
        "That is the end of my report about rain gauges.",
        "By catching drops through a funnel and tracking levels on a numbered scale each day, a simple rain gauge turns passing showers into reliable weather data.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each sample closing line for a report about how beavers build dams into whether it closes the information effectively or misses the mark.",
      pairs: [
        ["'Working night after night with branches, stones, and mud, beavers reshape swift streams into calm ponds that protect their lodges.'", "Strong informative conclusion summarizing key ideas"],
        ["'And then they pack mud between sticks. The end.'", "Stops short without pulling the whole topic together"],
        ["'Beavers also have orange front teeth that never stop growing.'", "Drops a brand-new unexplained fact at the very end"],
        ["'From gnawing trunks to sealing leaks, every step of dam building shows how beavers engineer their own wetland homes.'", "Strong informative conclusion summarizing key ideas"],
      ],
    },
    check: {
      prompt: "Why does ending a volcano report with 'Did you know Mars has the tallest volcano in the solar system?' fail to act as a strong concluding section for a piece that only explained Hawaiian lava flows?",
      choices: [
        "Because it introduces a brand-new topic (Mars) right at the finish instead of wrapping up what the piece actually explained",
        "Because informative reports are never allowed to mention planets",
        "Because concluding statements must always be three words long",
      ],
      correct: 0,
    },
    reteach:
      "Use the Zoom-Out Camera move to write your informative conclusion. All through the middle paragraphs, your camera stayed zoomed in close on steps, definitions, and specific facts. At the very end, zoom the camera back out so your reader sees the whole picture at once: 'Putting [Part 1] and [Part 2] together shows how [Main Topic] works.' Check that zero brand-new facts sneak into your closing sentence and that it feels clearly finished.",
    transfer: {
      setting: "Science museum fossil wall placard",
      prompt: "A museum placard explains how ancient shells become stone fossils through burial in mud, mineral seepage, and millions of years of pressure. Which concluding sentence pulls all three stages together cleanly?",
      choices: [
        "Next room over, visitors can explore live honeybees behind glass.",
        "That is pretty much everything about how fossils happen.",
        "Through deep burial, slow mineral replacement, and steady rock pressure, delicate ancient shells leave lasting stone records for scientists to study today.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate ended a report about how fireflies flash signals (covering chemical light inside the lantern organ, species flash patterns, and mating/warning signals) with 'Fireflies blink a lot.' Which revision demonstrates strong W.3.2d closing craft?",
      choices: [
        "Thank you for reading my firefly report, I hope you catch one this July.",
        "Using built-in chemical lanterns and coded flash patterns, fireflies turn dark summer meadows into glowing conversations.",
        "Also, crickets rub their wings together to chirp at night.",
      ],
      correct: 1,
      rubric: {
        what: "writing and revising concluding statements that gather up and close out the information taught in an informative piece",
        notYet: "Stops abruptly right after the final detail, writes 'The end', or adds an unrelated new fact at the finish.",
        partly: "Adds a closing sentence that echoes the topic name yet overlooks the major sections explained in the body.",
        yes: "Crafts and selects concluding statements that synthesize the key ideas taught in the piece and leave a clear, finished closing impression.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING — W.3.3 (5 skills)
  // =========================================================================

  "ccss.writing.3.w.3": {
    materials: "story-arc storyboard (Setup / Developing Events with Dialogue & Description / Time Signals / Real Close) and mentor narrative",
    stimulus:
      "Mentor Narrative — The Rainstorm at Cedar Camp\nAt dusk, dark thunderheads rolled over Cedar Lake while my sister Tessa and I pitched our green canvas tent. 'Grab the wooden stakes before the first drop hits!' Tessa called as wind tugged the flapping rainfly. My fingers felt stiff with cold, yet I hammered each corner peg deep into the pine needles while rain drummed louder on the roof. Ten minutes later, we zipped the flap shut just as lightning flickered across the water. Inside the dry tent, we switched on our amber lantern and shared warm peanut-butter crackers while the storm roared harmlessly outside. Listening to steady raindrops overhead, I realized we had handled our first backyard campout like seasoned explorers.",
    teach:
      "A complete Grade 3 narrative—whether a real memory or an imagined adventure—weaves four storytelling gears into one seamless story. First, the setup establishes a clear situation and introduces the narrator and characters ('my sister Tessa and I pitched our green canvas tent'). Second, lively dialogue plus concrete details of actions, thoughts, and feelings pull readers inside the moment ('My fingers felt stiff with cold'). Third, time-order signals ('At dusk', 'Ten minutes later') keep events unfolding smoothly without jumping backward or confusing who is telling the story. Fourth, a real ending closes the tension and reflects how the experience wrapped up.",
    guided: {
      prompt: "Read 'The Rainstorm at Cedar Camp'. Which sentence would BREAK narrative consistency if placed right after 'Ten minutes later, we zipped the flap shut'?",
      choices: [
        "Drops pattered like tiny marbles across the taut green fabric above our heads.",
        "Tessa grinned and handed me a dry woolen blanket from her backpack.",
        "Earlier that morning, a boy named Marcus walked his dog down Main Street in third person.",
      ],
      correct: 2,
      hint: "A whole story keeps the same narrator, characters, and forward timeline consistent from start to finish.",
    },
    practice: {
      prompt: "How does 'The Rainstorm at Cedar Camp' bring together all the key parts of a complete Grade 3 narrative?",
      choices: [
        "It establishes a stormy campout situation with first-person narrator and Tessa, develops events with dialogue and sensory action details, marks time clearly, and closes with a calm reflection.",
        "It lists five rules for how to fold a canvas tent without any characters or story events.",
        "It shifts from first-person 'I' to a talking squirrel without ending the storm scene.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each story detail from 'The Rainstorm at Cedar Camp' to the narrative craft element it contributes.",
      pairs: [
        ["'At dusk, dark thunderheads rolled over Cedar Lake while my sister Tessa and I pitched our tent.'", "Situation setup and character introduction"],
        ["'Grab the wooden stakes before the first drop hits!' Tessa called", "Dialogue showing character response"],
        ["'Ten minutes later, we zipped the flap shut'", "Time-order signal moving the timeline"],
        ["'I realized we had handled our first backyard campout like seasoned explorers.'", "Story close reflecting closure"],
      ],
    },
    check: {
      prompt: "A writer drafted a story about rescuing a stray puppy from a school hedge: it opens clearly with narrator Leo and his friend Ana, jumps straight to 'Then we went home,' and never shows what they said, felt, or did to coax the puppy out. Which narrative ingredient needs the biggest revision?",
      choices: [
        "Changing Leo's name to three different names across the paragraphs",
        "Developing the middle events with dialogue, character actions, thoughts, and clear time transitions before the close",
        "Deleting the opening setting so the reader guesses where the puppy was found",
      ],
      correct: 1,
    },
    reteach:
      "Check any whole story against the Story Filmstrip test: four connected frames with the same camera crew all the way through. Frame 1 (Setup): Who is telling the story, who is there, and what situation begins? Frame 2 (Action & Voices): Can the reader hear a character speak and picture actions, thoughts, and feelings? Frame 3 (Clock): Do time phrases ('Just before sunset', 'After a quiet minute') guide the order cleanly without jarring timeline jumps? Frame 4 (Curtain): Does the ending resolve the moment instead of cutting off mid-scene?",
    transfer: {
      setting: "Class literary magazine submission",
      prompt: "You are reviewing two short personal narratives for the class magazine about learning to bake sourdough bread with a grandparent. Which version reads as a complete, consistent Grade 3 story?",
      choices: [
        "On Sunday morning, Grandpa dusted flour across the counter while I measured warm water. 'Fold the dough gently so it traps tiny air pockets,' he coached. My arms ached from kneading, and sticky dough clung to my knuckles, yet I kept pressing until the ball turned smooth. Two hours later, golden steam drifted from the oven as Grandpa sliced the crusty loaf. Tasting that warm first bite, I knew Sunday mornings in his kitchen would become our new tradition.",
        "Grandpa bakes bread. Flour is white and comes in paper sacks. First you buy yeast. Then yesterday she drove to the store. The end.",
        "I went to Grandpa's house. We baked bread. It smelled really good. We ate it.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which evaluation accurately explains why a draft story about a lost library badge is ready for publishing as a complete narrative?",
      choices: [
        "It uses only four short sentences so the reader finishes right away",
        "It switches halfway through from explaining library fees to describing an outer-space robot",
        "It keeps a steady narrator and timeline from discovering the missing badge through searching with dialogue, sensory reactions, time phrases, and a satisfying closing moment",
      ],
      correct: 2,
      rubric: {
        what: "crafting a complete real or imagined narrative with consistent narrator, clear event order, dialogue, descriptive details, and closure",
        notYet: "Lists bare events ('I went there, then I saw that, the end') or shifts narrator, characters, and timeline inconsistently.",
        partly: "Establishes a clear setup and ending yet rushes through the middle without dialogue, internal feelings, or smooth time markers.",
        yes: "Produces a complete, cohesive narrative with a consistent narrator and timeline, vivid action/thought/feeling details, character dialogue, time signals, and a real ending.",
      },
    },
  },

  "ccss.writing.3.w.3a": {
    materials: "story-launch checklist (Situation / Narrator or Characters / Natural Event Order) and scrambled event-sequence cards",
    stimulus:
      "Story Event Cards — The Runaway Skateboard Wheel\nCard A: While tightening his skateboard truck on the sloped driveway, Jonah dropped a tiny silver washer.\nCard B: Jonah and his friend Mei crouched by the curb and spotted the shiny washer resting on a dry maple leaf just short of the storm grate.\nCard C: Before Jonah could grab it, the silver ring tipped upright and rolled steadily down the concrete toward the street drain.\nCard D: Mei stretched a long magnetic pickup wand from the garage through the shadows and lifted the washer safely back into Jonah's palm.",
    teach:
      "Launching a story smoothly invites readers straight into the action without confusing them about who is there or what is happening. Your opening sentences should establish the situation (place, time, or problem brewing) and introduce the narrator or main characters right away. From that opening launch, arrange the following events in a cause-and-effect order that unfolds naturally—each moment setting up the next so the reader never wonders how characters suddenly teleported from one spot to another.",
    guided: {
      prompt: "Look at the four scrambled Story Event Cards for 'The Runaway Skateboard Wheel'. Which sequence arranges them into a natural cause-and-effect order from opening launch to resolution?",
      choices: [
        "Card A -> Card C -> Card B -> Card D",
        "Card D -> Card A -> Card B -> Card C",
        "Card C -> Card D -> Card A -> Card B",
      ],
      correct: 0,
      hint: "Start with Jonah dropping the washer (Card A), then ask what happens immediately because it dropped on a sloped driveway.",
    },
    practice: {
      prompt: "Which story opening best establishes a clear situation AND introduces a narrator or character right at the launch?",
      choices: [
        "Once upon a time there was a day and something happened outside.",
        "Telescopes have glass lenses that magnify distant stars and planets.",
        "Just as the sun dipped behind Oak Hill, I gripped my uncle's heavy brass telescope and scanned the darkening sky for Saturn's rings.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each story opening draft to the W.3.3a launch strength or gap it shows.",
      pairs: [
        ["'On Saturday morning, Maya opened the barn gate and froze when she saw the empty goat pen.'", "Establishes situation and character cleanly"],
        ["'He ran down the road looking for it.'", "Drops into action without introducing who or what the situation is"],
        ["'Next, we ate cider donuts. First, our wagon hit a mud puddle at the orchard.'", "Event order sits backward instead of unfolding naturally"],
        ["'When our wagon hit a mud puddle, Aunt Clara laughed, steered onto dry grass, and drove us straight to the cider stand.'", "Events unfold in natural cause-and-effect order"],
      ],
    },
    check: {
      prompt: "A writer drafted three events for a lost-mitten story: (1) Priya retraced her snowy footprints along the park fence. (2) Priya slipped her chilly left hand into her pocket and found it empty. (3) Hanging from a wooden fence post, her red striped mitten waved in the breeze. Which order makes the events unfold naturally?",
      choices: [
        "(3) -> (1) -> (2)",
        "(2) -> (1) -> (3)",
        "(1) -> (3) -> (2)",
      ],
      correct: 1,
    },
    reteach:
      "Imagine your story opening as turning on the stage lights at a theater: before any big plot twist happens, the audience needs to see WHERE we are, WHO is on stage (narrator or characters), and WHAT situation starts the scene. Then lay your middle events on index cards like stepping stones across a creek—ask 'Does Stone 1 cause Stone 2?' If a card jumps ahead before its cause has happened, slide the cards around until every step flows forward naturally.",
    transfer: {
      setting: "Storybook contest entry for younger buddies",
      prompt: "You are opening an original story for a first-grade reading buddy about a stray origami boat floating down a rain gutter. Which opening establishes the situation and characters cleanly?",
      choices: [
        "After a sudden afternoon shower turned Elm Street's curb into a sparkling stream, Mateo and his little brother Sam knelt beside the sidewalk to launch a folded yellow paper boat.",
        "Paper boats float on water when you fold printer paper carefully into triangles.",
        "It floated past the mailbox before anyone saw it or even made it yet.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate wants to turn three rough notes ('a squirrel stole our trail mix bag', 'we set our packs on a picnic bench', 'we laughed and shared apple slices instead') into a natural story launch and sequence. Which draft sequences the opening and events effectively?",
      choices: [
        "We laughed and shared apple slices. A squirrel stole our trail mix. Before that we put packs on a bench at Pine Park.",
        "Trail mix has raisins and peanuts. Squirrels have bushy gray tails and sharp teeth.",
        "At noon along Pine Creek Trail, my cousin Eli and I set our backpacks on a sunny picnic bench to tie our boots. Seconds later, a bold gray squirrel zipped over the wood and trotted off clutching our trail mix pouch. Shaking our heads in disbelief, we unpacked crisp apple slices instead and guarded them closely.",
      ],
      correct: 2,
      rubric: {
        what: "launching a narrative by establishing a situation, introducing a narrator or characters, and organizing events in natural sequence",
        notYet: "Begins with vague pronouns or unexplained action and places events out of logical or chronological order.",
        partly: "Introduces a character and setting yet jumps over an important connecting step in the event sequence.",
        yes: "Opens with a vivid situation and clear narrator or characters and arranges subsequent events in a natural, logical sequence.",
      },
    },
  },

  "ccss.writing.3.w.3b": {
    materials: "show-not-tell character cards (Dialogue / Action / Inner Thought / Feeling Clue) and mentor scene strips",
    stimulus:
      "Scene Comparison — Music Recital Night\nPlain telling sentence: 'I was scared before playing my violin, so my teacher helped me.'\nBrought-to-life version: 'Standing behind the velvet curtain, I squeezed my violin bow until my knuckles turned white. What if I forget the third measure? I wondered, my stomach fluttering like trapped moths. Mrs. Chen bent down and whispered, \"Take one steady breath and listen for the first warm note.\" Nodding slowly, I rolled my shoulders back and stepped into the spotlight.'",
    teach:
      "Telling a reader 'I was scared' or 'She felt happy' gives only a quick label, whereas bringing a story moment alive lets the reader experience the scene right beside your character. Third-grade narrative writers stretch key moments using four tools: authentic dialogue showing what characters say aloud, concrete physical actions ('squeezed my violin bow until my knuckles turned white'), inner thoughts ('What if I forget the third measure?'), and feeling clues that show how a character responds to a challenge.",
    guided: {
      prompt: "Compare the two versions of 'Music Recital Night'. How does the brought-to-life version show the narrator's response to feeling nervous without simply writing 'I was scared'?",
      choices: [
        "By listing the price of the violin and the color of the auditorium seats",
        "By combining tight-knuckle actions, a worried inner thought, fluttering-stomach feelings, and Mrs. Chen's reassuring dialogue",
        "By removing Mrs. Chen and ending the story before the narrator walks onstage",
      ],
      correct: 1,
      hint: "Look closely at what the narrator does with their hands, thinks silently, feels inside, and hears Mrs. Chen say.",
    },
    practice: {
      prompt: "Which revision best brings alive the bare sentence 'Omar was excited when his tomato seed sprouted' using action, dialogue, and feeling details?",
      choices: [
        "Omar knelt beside the sunny windowsill, eyes wide as he spotted two tiny green leaves breaking through the soil. \"Look, Mom—it finally woke up!\" he shouted, bouncing on his heels.",
        "Omar felt very, very excited and super happy because his plant grew.",
        "A tomato seed needs soil, warm sunlight, and regular watering to germinate.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative sentence to the craft technique it uses to develop a story moment.",
      pairs: [
        ["'\"Hold the flashlight steady while I untie the knot,\" muttered Devon.'", "Dialogue revealing how a character handles a problem"],
        ["'Clara bit her lip and wondered whether the bridge planks would hold.'", "Action paired with inner thought"],
        ["'Warm relief flooded Malik's chest as the lost tabby trotted toward his voice.'", "Feeling detail showing character response"],
        ["'Hannah threw both arms wide and spun across the chalk-drawn hopscotch grid.'", "Physical action showing joy without naming it"],
      ],
    },
    check: {
      prompt: "A writer wants to show how a shy new classmate named Kenji responds when invited to join a mural painting group. Which draft develops Kenji's response through actions, thoughts, and dialogue?",
      choices: [
        "Kenji was shy at first and then he was not shy anymore and painted a tree.",
        "Mural paint comes in blue, green, yellow, and red buckets beside the brick wall.",
        "Kenji hesitated beside the paint tray, twisting the hem of his sleeve. Maybe I will drip blue paint on someone's clouds, he thought. Then Ana held out a clean brush, and Kenji smiled slightly. \"Could I paint the river stones near the bottom?\" he asked.",
      ],
      correct: 2,
    },
    reteach:
      "When a story moment flies by in one flat sentence, press the Slow-Motion button and ask four camera questions: (1) What does the character's BODY do? (clenched fists, wide grin, slow footsteps). (2) What EXACT words leave their mouth? (add one crisp line of dialogue). (3) What silent THOUGHT flashes through their mind? (4) What physical FEELING clues show their emotion? Adding even two or three of those zoomed-in details makes the scene jump off the page.",
    transfer: {
      setting: "Personal memory anthology",
      prompt: "You are revising a memory about the moment a sudden gust blew your sister's sketchbook pages across the park lawn. Which revision best shows both sisters responding to the situation?",
      choices: [
        "The wind blew the pages everywhere and we were upset until we picked them up.",
        "\"Catch the bluebird drawing!\" my sister gasped as loose sheets cartwheeled across the clover. My heart jumped; without hesitating, I lunged beside the oak bench, pinned two pages gently under my palm, and grinned up at her.",
        "Sketchbooks hold white drawing paper held together by a spiral metal wire.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Select the revision that turns 'Leo felt proud after fixing the crooked birdhouse roof' into a vivid moment using dialogue, action, thoughts, and feelings.",
      choices: [
        "Leo stepped back, wiped sawdust from his palms, and sighted along the level cedar shingles. I really solved that gap all by myself, he thought, warmth swelling in his chest. \"Now the wrens will stay dry in any storm!\" he announced to his grandfather.",
        "Leo felt very proud of himself because he fixed the roof and it was straight and nice.",
        "Birdhouses need small round entrance holes and cedar roofs so rain slides off easily.",
      ],
      correct: 0,
      rubric: {
        what: "developing narrative events with character dialogue and vivid descriptions of actions, thoughts, feelings, and responses",
        notYet: "Summarizes feelings with flat labels ('I was mad', 'she was happy') and leaves out dialogue or concrete physical actions.",
        partly: "Adds either one line of dialogue OR one descriptive action yet rushes past how the character thinks and responds internally.",
        yes: "Brings key story moments alive using natural dialogue alongside specific details of actions, thoughts, feelings, and character responses.",
      },
    },
  },

  "ccss.writing.3.w.3c": {
    materials: "time-transition ladder cards (Beyond First/Next/Then: Before dawn, After lunch, Minutes later, The following morning) and story-order strips",
    stimulus:
      "Temporal Phrase Upgrade — Train Museum Trip\nChoppy draft: 'First we arrived at the depot. Next we climbed into the red caboose. Then we ate sandwiches under a maple tree. Then we watched the turntable spin a steam engine.'\nUpgraded time phrases: 'Early Saturday morning', 'Half an hour later', 'Around noon', 'Just before closing time'.",
    teach:
      "Every story moves forward on a clock, and temporal words and phrases tell the reader exactly how much time passed between moments. Relying only on 'first, next, then, then' makes a third-grade narrative sound mechanical and hides whether two events happened five seconds apart or two days apart. Specific time phrases—like 'Before breakfast', 'Minutes later', 'Right after lunch', 'By late afternoon', and 'The next morning'—anchor each event cleanly on the story's timeline.",
    guided: {
      prompt: "Look at the 'Train Museum Trip' upgrade cards. If the group climbs into the red caboose right after buying tickets at 9:30 and later eats sandwiches at 12:00, which pair of phrases marks those two time jumps accurately?",
      choices: [
        "'Two winters later' and 'Before sunrise'",
        "'Last year' and 'In the middle of the night'",
        "'Half an hour later' and 'Around noon'",
      ],
      correct: 2,
      hint: "Match the actual gap in time—thirty minutes after arriving, followed by lunchtime.",
    },
    practice: {
      prompt: "Read this scrambled story about glazing a clay mug: (A) '_____ we opened the cooled kiln and admired the glossy blue mugs.' (B) '_____ we painted three coats of cobalt glaze onto our dry cups.' Which pair of time phrases puts B before A realistically (since clay must bake overnight)?",
      choices: [
        "In (B): 'Immediately after dinner' / In (A): 'Two seconds earlier'",
        "In (B): 'During Thursday's art studio' / In (A): 'The following afternoon'",
        "In (B): 'At the very end of the month' / In (A): 'Before we mixed the clay'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each story transition need to the exact temporal word or phrase that signals that amount of time.",
      pairs: [
        ["Showing an event happens immediately after a loud crash", "Seconds later,"],
        ["Moving from evening campout to sunrise the next day", "The following morning,"],
        ["Showing two actions happen at the exact same moment", "Meanwhile,"],
        ["Placing an event right after finishing a midday meal", "Just after lunch,"],
      ],
    },
    check: {
      prompt: "Which revision replaces repetitive 'then, then, then' in 'We mixed pancake batter, then we heated the griddle, then we flipped golden cakes' with precise temporal phrases that clarify order?",
      choices: [
        "First thing at sunrise, we whisked the pancake batter; once the griddle sizzled gently, we poured neat circles, and moments later we flipped golden cakes onto warm plates.",
        "We mixed pancake batter, and then, then we heated the griddle, and then flipped golden cakes.",
        "The next week we whisked batter, yesterday we heated the griddle, and a year before we flipped golden cakes.",
      ],
      correct: 0,
    },
    reteach:
      "Think of temporal phrases as the clock hanging in the corner of each story scene. Instead of stamping 'Then' at the start of every sentence, ask two quick questions: 'Did just a heartbeat pass, a few hours, or an entire night?' For quick beats, choose 'Seconds later', 'Suddenly', or 'As soon as'. For same-day jumps, choose 'After recess', 'By late afternoon', or 'Just before dusk'. For overnight or multi-day jumps, choose 'The next morning' or 'Three days later'.",
    transfer: {
      setting: "Field-day scrapbook story",
      prompt: "You are linking two scenes in a story about growing butterfly caterpillars: watching a caterpillar hang in a J-shape on Monday morning, and discovering an emerald chrysalis on Tuesday morning. Which temporal phrase bridges those scenes accurately?",
      choices: [
        "Half a second earlier,",
        "Last summer before school started,",
        "By the next morning,",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short narrative with three time blanks: '_____ my brother and I taped our paper kite ribs carefully. _____ we carried it to the hilltop meadow, where a brisk breeze tugged the tail upward. _____ we wound the spool down as orange sunset light faded.' Which trio of temporal phrases makes the timeline clear and vivid?",
      choices: [
        "'After sunset' / 'Before breakfast' / 'At noon'",
        "'Right after breakfast' / 'An hour later' / 'Just before dusk'",
        "'Then' / 'Then' / 'Then'",
      ],
      correct: 1,
      rubric: {
        what: "signaling narrative event order with varied, accurate temporal words and phrases beyond first-next-then",
        notYet: "Omits time transitions or repeats 'then' and 'and then' for every event, making the timeline confusing.",
        partly: "Uses basic sequence words like 'first', 'next', and 'finally' yet rarely specifies how much time passes between scenes.",
        yes: "Places varied, accurate temporal words and phrases (such as 'after lunch', 'minutes later', and 'the next morning') to clarify exact event order.",
      },
    },
  },

  "ccss.writing.3.w.3d": {
    materials: "story-ending sorting board (Real Closure / Abrupt Cutoff / Unresolved Cliffhanger) and reflective closing frames",
    stimulus:
      "Story Ending Workshop — The Missing Brass Compass\nStory summary: While hiking Willow Ridge with her grandfather, Nadia dropped his heirloom brass compass in thick autumn leaves. After searching carefully along the creek bend together, Nadia spotted a faint glint under a fern root and brushed the mud away.\nEnding 1: I found it. The end.\nEnding 2: Then we saw a blue jay in a pine tree.\nEnding 3: Nadia clicked the brass lid shut and tucked the compass safely into her zippered pocket. \"Looks like our trail team never gives up,\" Grandpa chuckled as they turned homeward, the needle pointing steadily north.",
    teach:
      "Giving a story a real ending means providing a genuine sense of closure—not slamming on the brakes with 'The end' or wandering onto an unrelated detail. A satisfying Grade 3 narrative closing resolves the central problem or question, shows how the character feels or what changed after the experience, and leaves a clear final image that lets the reader exhale knowing the story feels complete.",
    guided: {
      prompt: "Compare the three endings in 'The Missing Brass Compass'. Why does Ending 3 give the story real closure while Ending 1 and Ending 2 fall flat?",
      choices: [
        "Ending 3 resolves how Nadia protects the compass, shows Grandpa's warm reaction, and leaves a complete closing image of heading home",
        "Ending 3 is longer solely because it introduces a brand-new compass mystery",
        "Ending 1 is actually stronger because writing 'The end' guarantees readers know the story stopped",
      ],
      correct: 0,
      hint: "Notice which ending wraps up the heirloom compass tension AND shows the characters' closing feeling.",
    },
    practice: {
      prompt: "Devon wrote a narrative about nervously stepping onto the ice rink for the first time, wobbling beside the wall, and finally gliding halfway across without holding his sister's hand. Which ending provides true closure?",
      choices: [
        "Then we took off our skates and drove past a gas station.",
        "Grinning through rosy cheeks, Devon glided gently to the rink gate, already counting the days until Saturday's return to the ice.",
        "I finished skating and that is my whole story.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each candidate closing line for a story about repairing a torn kite before the neighborhood festival into whether it gives real closure or leaves the ending weak.",
      pairs: [
        ["'Watching our patched diamond kite soar steadily above the park bandstand, Eli and I bumped fists, proud we had not thrown it away.'", "Real closure resolving tension with character reflection"],
        ["'We taped the kite. Bye!'", "Abrupt cutoff without showing what happened next"],
        ["'Just as we walked into the park, the wind stopped and we did not know what to do.'", "Leaves the main story problem unresolved"],
        ["'When the festival ended at dusk, we coiled the string carefully, ready to fly our sturdy patchwork kite again next spring.'", "Real closure wrapping up the day warmly"],
      ],
    },
    check: {
      prompt: "In a story about rescuing a fledgling robin that hopped onto a busy driveway and guiding it safely back beneath a shaded lilac bush while its parents watched, which closing sentence feels unfinished instead of resolved?",
      choices: [
        "Stepping quietly back onto the porch, we smiled as the mother robin fluttered straight down to the lilac shade with a beak full of worms.",
        "Once the speckled chick settled safely beneath the leafy branches, Mia let out a long breath and whispered, 'Welcome home, little traveler.'",
        "We put the robin near the bush and then I remembered I forgot my math workbook inside.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a story ending like landing a paper airplane gently on the floor instead of smacking it into a wall. Ask three landing questions before you put down your pencil: (1) Did the main problem or adventure actually wrap up? (2) What small action, spoken line, or thought shows how the character feels NOW compared to the beginning? (3) Does the final sentence sound finished all by itself—without needing the training wheels of 'The End'?",
    transfer: {
      setting: "Family heritage story booklet",
      prompt: "You wrote a story about baking your grandmother's spice cookies when the first batch burned, adjusting the oven rack, and pulling out a golden second batch. Which ending delivers genuine closure?",
      choices: [
        "We threw the burned cookies in the compost bin and stopped baking.",
        "As cinnamon warmth filled the kitchen, Grandmother clinked her teacup against mine; tasting that crisp second batch proved that patient fixes taste sweetest of all.",
        "My kitchen has white tiles and a silver clock above the fridge.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two closings for a narrative about two neighbors solving a mystery of disappearing garden strawberries (discovered to be a family of box turtles). Which choice identifies the stronger closing AND accurately explains why?",
      choices: [
        "'Setting a tiny wooden ramp beside the extra berry patch, we laughed knowing our shelled neighbors would always have a safe lunch spot of their own' is stronger because it resolves the mystery warmly and shows how the characters responded.",
        "'We found out it was turtles. The end.' is stronger because it states the answer in the fewest possible words.",
        "'Then the next morning it started raining hard on our roof.' is stronger because weather details end every story cleanly.",
      ],
      correct: 0,
      rubric: {
        what: "bringing a narrative to a satisfying close that resolves events and provides genuine closure",
        notYet: "Cuts off abruptly mid-action, relies on 'The End', or trails off onto an unrelated detail.",
        partly: "States that the main problem ended yet stops briskly without showing character reflection or a finished closing image.",
        yes: "Writes and identifies narrative endings that resolve story events naturally and provide a clear, reflective sense of closure.",
      },
    },
  },

  // =========================================================================
  // PRODUCTION, REVISION & RESEARCH — W.3.4–W.3.7, W.3.10 (5 skills)
  // =========================================================================

  "ccss.writing.3.w.4": {
    materials: "TAP planning triangle (Task / Audience / Purpose) and sample text-comparison cards across three audiences",
    stimulus:
      "Same Topic, Three Different Tasks & Audiences — Class Guinea Pig Care\nAudience 1 (First-grade buddy helping feed Clover): Short numbered steps with simple words and clear safety reminders.\nAudience 2 (Parent volunteer hosting Clover over winter break): Organized checklist with exact hay measurements, water-bottle care, and emergency vet phone number.\nAudience 3 (Principal reviewing a request for a larger habitat): Polite opinion letter stating the request, two supported reasons, and a respectful closing.",
    teach:
      "Coherent writing is never one-size-fits-all—how you organize your piece and how much detail you include depends directly on your task, your purpose, and your reader. Before drafting, pause to name all three: What is my TASK (a care guide, a letter, a story, or a report)? What is my PURPOSE (to teach, persuade, or entertain)? Who is my AUDIENCE (a younger student, a classmate, a parent, or a community leader)? When the reader changes, smart third-grade writers adjust their structure, vocabulary, and level of detail so the message fits cleanly.",
    guided: {
      prompt: "Look at the 'Class Guinea Pig Care' stimulus. If your task shifts from writing a quick feeding reminder for a first-grade buddy to writing a winter-break care guide for a parent volunteer, how should your writing change?",
      choices: [
        "Turn the care guide into a made-up fairytale about a talking guinea pig pirate",
        "Expand the organization into a detailed checklist with exact daily food amounts, cage-cleaning steps, and vet contact info",
        "Remove every specific measurement so the parent volunteer can guess what Clover eats",
      ],
      correct: 1,
      hint: "Think about what detailed information an adult taking Clover home for two weeks actually needs.",
    },
    practice: {
      prompt: "You want to inform new third graders about how the cafeteria tray-return line works on their first day. Which organization and development fit that task and audience best?",
      choices: [
        "A persuasive speech arguing that cafeteria pizza tastes better than pasta",
        "A rhyming poem about a lonely fork sitting on a kitchen table",
        "A short, step-by-step numbered guide explaining where to stack trays, sort compost scraps, and place reusable cups in clear order",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing task and intended audience to the organizational structure and detail style that fits best.",
      pairs: [
        ["Persuading the city council to paint a crosswalk near school", "Formal opinion letter with safety reasons and respectful tone"],
        ["Teaching kindergarteners how to wash paintbrushes", "Brief numbered steps with simple clear words and visuals"],
        ["Sharing a funny memory of a rainy camping trip in the class magazine", "Chronological narrative with dialogue and vivid sensory details"],
        ["Reporting findings from a class bean-plant light experiment", "Grouped informative sections with data facts and a conclusion"],
      ],
    },
    check: {
      prompt: "Maya drafted a great narrative about finding a spotted salamander behind her garage, full of dialogue and suspense. Now her teacher asks her to write a science-fair informative card about salamander habitats for visiting families. What adjustment does Maya need to make?",
      choices: [
        "Reorganize her draft into clear factual sections about moist woodland habitats, diet, and camouflage instead of keeping a fictional suspense plot",
        "Keep the exact same story unchanged and just add the word 'Science' at the top",
        "Replace every period with an exclamation mark so visitors read faster",
      ],
      correct: 0,
    },
    reteach:
      "Before putting pencil to paper—or whenever a teacher changes the audience—run the quick T-A-P check: Task, Audience, Purpose. Ask: 'What form fits this Task (steps, letter, grouped report, or story)?' 'What does this Audience already know, and what details do they need?' 'Is my Purpose to explain clearly, convince fairly, or share an experience?' Letting T-A-P steer your plan keeps every sentence focused on the exact job your writing needs to do.",
    transfer: {
      setting: "Neighborhood flyer vs. thank-you note",
      prompt: "Your scout troop built wooden birdhouses for a local park. You are asked to write TWO pieces: a poster inviting neighbors to a Saturday installation morning, and a thank-you note to the lumber store that donated cedar boards. How should the two pieces differ?",
      choices: [
        "Use the exact same flyer text for both so you do not have to write twice",
        "Include time, location, and what to bring in the thank-you note, and leave dates off the invitation poster",
        "Organize the poster with eye-catching event details (date, park gate, what to bring) and organize the thank-you note as a warm letter naming the donated cedar boards and how they helped",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer prepared a detailed technical manual full of complicated tool terms to explain origami folding to seven-year-old campers, and the campers got lost immediately. Which revision best matches the task, purpose, and audience?",
      choices: [
        "Add even more technical geometry terms so campers memorize them",
        "Reorganize the directions into short, clear numbered steps with friendly everyday folding words ('fold corner to corner like a triangle') and matching sketches",
        "Switch the directions into an opinion paragraph about why origami is the oldest paper art",
      ],
      correct: 1,
      rubric: {
        what: "producing and adapting writing so organization, detail level, and tone match the task, purpose, and intended audience",
        notYet: "Uses the same structure and detail level regardless of whether the task asks to inform, persuade, or narrate for a specific reader.",
        partly: "Matches the general genre (letter, story, or guide) yet includes too little detail or an unmatched tone for the intended audience.",
        yes: "Plans and adjusts organization, detail level, and tone deliberately so the writing coherently fits the assigned task, purpose, and reader.",
      },
    },
  },

  "ccss.writing.3.w.5": {
    materials: "three-stage writing-process wheel (1. Plan / 2. Revise Ideas / 3. Edit Conventions), peer-feedback sticky notes, and two-color pens",
    stimulus:
      "Writing Process Workshop — Draft About the Apple Orchard\nStage 1 — Plan: Web organizer with 3 bubbles (Wagon Ride, Picking Honeycrisps, Cider Mill).\nStage 2 — Revise (ideas & clarity after peer feedback): Partner asked, 'What did the cider mill smell and sound like?' Writer adds two sensory sentences and moves a misplaced wagon sentence back into paragraph one.\nStage 3 — Edit (conventions pass): Writer checks capital letters on 'October', fixes 'pickked' -> 'picked', and adds quotation marks around Mom's remark.",
    teach:
      "Strong third-grade authors never expect a first draft to be final—they run a deliberate three-stage cycle: Plan, Revise, and Edit. First, PLAN before drafting using a list, web, or graphic organizer so your ideas have shape from the start. Second, after drafting, REVISE big-picture meaning with peer or adult feedback: add missing details, move misplaced sentences, swap dull words for vivid ones, and cut off-topic lines. Third, in a SEPARATE pass after your ideas are settled, EDIT surface conventions—spelling, capitals, grammar, and punctuation—so your polished piece shines.",
    guided: {
      prompt: "Look at the 'Apple Orchard' workshop stages. A partner reads your rough draft and says, 'I was confused about how you found the lost puppy before you even left your yard.' Which stage of the cycle addresses this feedback?",
      choices: [
        "Stage 1 (Plan) — erase the draft and draw only a picture",
        "Stage 3 (Edit) — change a lowercase letter to a capital letter",
        "Stage 2 (Revise) — reorder sentences and add clear details so the sequence makes sense to the reader",
      ],
      correct: 2,
      hint: "Fixing confusing event order and adding missing story information changes the IDEAS and structure.",
    },
    practice: {
      prompt: "Why do experienced writers keep REVISING (ideas, organization, word choice) and EDITING (spelling, punctuation, capitalization) as TWO SEPARATE passes?",
      choices: [
        "Because if you spend twenty minutes perfecting spelling on sentences you later cut or rewrite during revision, you waste effort and miss bigger meaning gaps",
        "Because editing is only for book titles and revising is only for ending periods",
        "Because students are never allowed to fix a spelling mistake after a peer conference",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each writer action into whether it belongs to Planning, Revising, or Editing.",
      pairs: [
        ["Grouping brainstorm notes into a three-box outline before writing sentences", "Planning"],
        ["Adding a concrete example after a classmate asks for clearer proof", "Revising"],
        ["Moving an out-of-order paragraph so reasons match the opening roadmap", "Revising"],
        ["Fixing missing dialogue commas, possessives, and misspelled suffixes", "Editing"],
      ],
    },
    check: {
      prompt: "During a peer conference, Leo tells Priya, 'Your report on honeybees has great facts, and adding a plain definition of \"nectar\" would help readers who do not know that word.' Which move shows Priya using peer feedback effectively during REVISION?",
      choices: [
        "Priya ignores the suggestion and only checks whether her margins look straight",
        "Priya inserts a short, clear definition of 'nectar' into paragraph one and rereads to make sure the sentence flows smoothly",
        "Priya deletes her whole honeybee report and switches to writing about basketball",
      ],
      correct: 1,
    },
    reteach:
      "Remember the house-building metaphor for Plan-Revise-Edit! Planning is drawing the BLUEPRINT before hammering any wood. Revising is REMODELING THE ROOMS—moving a doorway, adding a bright window (extra detail), or knocking out a cluttered wall (cutting off-topic lines) after a friend walks through and gives honest feedback. Editing is the FINAL PAINT AND POLISH—wiping smudges off commas, checking capitals, and tightening spelling screws only AFTER the rooms are in the right place.",
    transfer: {
      setting: "Class book-review publishing cycle",
      prompt: "You finished rough-drafting a book review from your four-box organizer. Which two-step order finishes your piece through the full W.3.5 process?",
      choices: [
        "First revise ideas with partner feedback (strengthening one weak reason and cutting an off-topic line), then run a separate editing pass for title capitals, spelling, and punctuation",
        "First check commas on line one, skip partner feedback completely, and turn in the rough draft immediately",
        "Skip planning and revision completely and only change the font color",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review how three students responded after getting feedback on a rough draft about a community garden. Which student ran a genuine Plan-Revise-Edit cycle?",
      choices: [
        "Student A wrote straight onto final paper without notes, fixed two periods, and declined to add missing details a partner requested",
        "Student B made a web organizer, drafted, fixed spelling in paragraph one, and stopped without revising confusing paragraphs",
        "Student C planned sections on an organizer, revised by adding sensory details and reordering a paragraph after teacher feedback, and then completed a separate conventions editing pass",
      ],
      correct: 2,
      rubric: {
        what: "planning with an organizer, revising ideas and structure using peer or adult feedback, and editing conventions in a separate pass",
        notYet: "Drafts without planning and treats small spelling corrections as the only revision step without improving clarity or detail.",
        partly: "Plans with an organizer and edits basic conventions yet makes minimal idea-level revisions when given peer or adult feedback.",
        yes: "Plans before drafting, revises content, organization, and word choice thoughtfully using feedback, and completes a separate conventions editing pass.",
      },
    },
  },

  "ccss.writing.3.w.6": {
    materials: "classroom computer, tablet, or accessible input device (keyboard, word prediction, or voice-to-text), shared class document guide, and digital publishing checklist",
    stimulus:
      "Digital Publishing & Collaboration Board — Third-Grade Nature Zine\nStep 1 (Draft): Type or use an accessible input tool (such as word prediction or voice dictation) to enter your title and paragraphs clearly.\nStep 2 (Format to Publish): Add a clean bold title, clear paragraph breaks, and one credited photo or labeled sketch that matches your text.\nStep 3 (Collaborate Safely): On a shared class document, leave constructive comments in the comment margin ('Could you add where box turtles sleep in winter?') instead of erasing a classmate's sentences.",
    teach:
      "Digital tools let third-grade writers compose cleanly, publish their finished pieces for real audiences, and collaborate respectfully with classmates. Start by drafting with keyboarding—or an accessible input method such as word prediction or speech-to-text—taking care to leave single spaces between words and clear line breaks between paragraphs. When publishing on a class platform or slide deck, keep formatting clean and readable rather than cluttering the page with hard-to-read fonts. Best of all, shared documents let you work with partners by adding helpful comments or agreed edits while respecting everyone's original work.",
    guided: {
      prompt: "Look at Step 3 of the 'Third-Grade Nature Zine' board. You are reviewing a partner's paragraph in a shared class document and think one detail about turtle winter sleep would strengthen it. What is the most respectful collaborative move?",
      choices: [
        "Highlight the paragraph and leave a helpful comment in the margin suggesting a winter-sleep detail",
        "Delete your partner's entire paragraph and type your own sentences without asking",
        "Change all of your partner's words to giant neon yellow letters",
      ],
      correct: 0,
      hint: "Check Step 3 on the collaboration board for how to give feedback on a shared document without erasing a partner's work.",
    },
    practice: {
      prompt: "You finished typing a two-paragraph report on solar ovens in a class publishing tool. Which formatting choice makes your published page clearest and most welcoming for readers?",
      choices: [
        "Use five different rainbow fonts in tiny size with no space between paragraphs",
        "Type the entire report in ALL CAPITAL LETTERS inside one crowded wall of text",
        "Use one clean readable font, a bold centered title, clear paragraph breaks, and one labeled diagram showing the foil flaps",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each digital writing task to the keyboarding, publishing, or collaboration habit that handles it well.",
      pairs: [
        ["Starting a new paragraph while drafting online", "Press Enter cleanly to separate ideas visually"],
        ["Using voice-to-text or word prediction to draft", "Reread the screen to verify exact words and punctuation"],
        ["Commenting on a classmate's shared science draft", "Name one strength and one specific, kind suggestion"],
        ["Publishing a piece for families on the class website", "Check title formatting, image relevance, and final proofread"],
      ],
    },
    check: {
      prompt: "Noah uses speech-to-text and a keyboard together to draft his narrative on a tablet. After dictating 'The little otter splashed into the chilly stream', the screen displays 'The little otter splashed into the chili stream.' What essential digital-drafting step should Noah take before publishing?",
      choices: [
        "Publish right away because digital dictation tools never mix up sound-alike words",
        "Reread the drafted text carefully on screen and edit 'chili' to 'chilly' so the spelling matches his meaning",
        "Erase the whole draft and refuse to use accessible input tools again",
      ],
      correct: 1,
    },
    reteach:
      "Follow the three digital C's—Compose, Clean Up, Collaborate—whenever you write and publish online. Compose: enter your ideas steadily using keyboarding or an accessible input tool, checking spaces and capitals as you go. Clean Up: give your published page clear breathing room—one readable font, neat paragraph breaks, and a helpful picture or heading. Collaborate: treat a shared class document like a shared art table—offer polite, specific comments in the margin and discuss changes before altering a partner's words.",
    transfer: {
      setting: "Shared class field-trip newsletter",
      prompt: "Four third graders are assembling a shared online newsletter about their aquarium trip, each owning one section (Sharks, Kelp Forest, Penguins, Tide Pools). Which workflow keeps collaboration smooth and publication-ready?",
      choices: [
        "Type each student's section under its own clear heading, use the comment box to share friendly revision ideas, and agree on one consistent font before publishing",
        "All four students type over each other's paragraphs at the same time in the same box",
        "Skip headings completely and paste ten unrelated clipart cartoons over the text",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which summary describes a third-grade writer applying keyboarding, publishing tools, and online collaboration responsibly?",
      choices: [
        "Typed a piece with no spaces after periods, deleted a teammate's heading, and published without rereading",
        "Used three flashing animations instead of writing paragraphs and typed 'bad' in a partner's comment margin",
        "Drafted with steady keyboarding or accessible input, formatted clear paragraphs with a matching labeled visual for the class showcase, and left specific constructive comments on a peer's shared doc",
      ],
      correct: 2,
      rubric: {
        what: "composing with keyboarding or accessible input, formatting a clean digital publication, and collaborating respectfully on shared tools",
        notYet: "Leaves unformatted walls of text without proofreading digital input or alters/deletes a classmate's shared work without permission.",
        partly: "Drafts and formats a readable piece with adult guidance yet needs prompting to leave specific, constructive comments or verify accessible-input text.",
        yes: "Drafts cleanly using keyboarding or accessible input, formats and publishes clearly with class tools, and collaborates constructively on shared documents.",
      },
    },
  },

  "ccss.writing.3.w.7": {
    materials: "research-project roadmap (1. Research Question -> 2. Gather Notes from Sources -> 3. Draft in Own Words -> 4. Name What You Learned) and note cards",
    stimulus:
      "Mini Research Folder — How Do Sled Dogs Stay Safe on Icy Trails?\nResearch Question: What protects sled dogs' paws and bodies during freezing winter runs?\nSource 1 (Children's Wildlife Encyclopedia): Sled dogs have a double coat—a dense woolly undercoat traps warm air close to the skin while longer outer guard hairs shed wet snow.\nSource 2 (Interview with an Alaskan Musher): Mushers slip soft fleece or cordura booties onto dogs' paws to prevent sharp ice crystals and packed snowballs from cutting toe pads, and teams stop frequently for warm meat broth and rest.",
    teach:
      "A short research project is an investigation that builds brand-new knowledge about a topic you want to understand deeply. Follow four clear steps: first, write one focused research question so you know exactly what to hunt for ('What protects sled dogs on icy trails?'). Second, gather short notes in your own words from at least two reliable sources—never copying whole sentences word for word. Third, weave your sorted notes into a clear written product like a report, brochure, or poster. Fourth, reflect on at least one concrete new fact you know now that you did not know before starting.",
    guided: {
      prompt: "Look at the 'Mini Research Folder' on sled dogs. Which student note paraphrases Source 1 accurately in their OWN words instead of copying verbatim or going off topic?",
      choices: [
        "Sled dogs have a double coat—a dense woolly undercoat traps warm air close to the skin while longer outer guard hairs shed wet snow.",
        "Two layers of fur protect sled dogs: thick fuzzy underfur holds body heat in, and long outer hairs keep snow from soaking through.",
        "My neighbor walks a friendly golden retriever down Maple Street every afternoon.",
      ],
      correct: 1,
      hint: "Look for a note that keeps the exact double-coat meaning from Source 1 while putting it into fresh third-grade wording.",
    },
    practice: {
      prompt: "You want to launch a short Grade 3 research project about desert cacti. Which research question is focused enough to investigate in a short project and still rich enough to build real knowledge?",
      choices: [
        "How do desert cacti collect and store water during long dry months?",
        "Are cacti green?",
        "Tell me everything about every plant on planet Earth.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research-project task to the exact stage of the four-step research roadmap it belongs to.",
      pairs: [
        ["Writing 'How do octopuses escape larger ocean predators?'", "Step 1: Asking a focused research question"],
        ["Jotting ink-cloud and camouflage facts from a library book and science site", "Step 2: Gathering notes from reliable sources"],
        ["Turning grouped note cards into a two-paragraph illustrated poster", "Step 3: Creating a written product"],
        ["Explaining 'Before my project, I did not know octopuses change skin texture as well as color'", "Step 4: Reflecting on new knowledge built"],
      ],
    },
    check: {
      prompt: "After reading Source 1 and Source 2 in the 'Mini Research Folder', Maya writes: 'Before this project, I thought sled dogs stayed warm just by running. Now I know their double coat traps warm air while fleece booties protect their paw pads from sharp ice.' Why is Maya's reflection strong evidence of a successful research project?",
      choices: [
        "Because she only read a single sentence and stopped",
        "Because she guessed how dogs stay warm without opening any sources",
        "Because she combines information learned across both sources to name specific new knowledge she gained from her investigation",
      ],
      correct: 2,
    },
    reteach:
      "Think of a short research project as becoming a junior field scientist in four steps: Ask, Gather, Share, and Reflect. Ask ONE clear 'How' or 'Why' question (not a tiny yes/no question and not a giant book-sized question). Gather short bullet notes from two trustworthy kid-friendly books or articles—closing the book for five seconds before jotting each note helps you write in your own words! Share your grouped findings in a neat paragraph or poster, and Reflect by finishing this sentence: 'Before researching, I wondered _____; now I know _____.'",
    transfer: {
      setting: "Local history display table",
      prompt: "Your class is running a short research project on how lighthouses guided ships before modern GPS. Which plan moves smoothly from question to gathered notes to a written product?",
      choices: [
        "Pick the topic 'Ocean', copy a whole encyclopedia page word for word, and turn it in without reading it",
        "Start with 'How did lighthouse keepers keep warning beams shining in fog?', take own-word notes from a maritime museum brochure and nonfiction book on Fresnel lenses and foghorns, write a two-section guide, and share one new fact learned",
        "Write an opinion essay guessing what color lighthouses ought to be painted next summer",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read two student research summaries on how monarch caterpillars avoid predators. Which summary demonstrates genuine knowledge building from a short research project?",
      choices: [
        "Question: How do monarch caterpillars stay safe from birds? Notes from two insect guides showed that eating milkweed stores bitter toxins in their bodies and bright yellow-black-white stripes warn birds to stay away. Written product: A two-paragraph fact sheet explaining toxic milkweed and warning stripes. New learning: I used to think bright stripes were just pretty, but now I know they act like a caution sign!",
        "Question: Do butterflies fly? Notes: Monarchs are orange and black. Written product: I drew five orange butterflies on green paper. New learning: Butterflies are bugs.",
        "Question: Everything about insects. Notes: Copied two paragraphs about ants from an online article. Written product: One sentence about ladybugs.",
      ],
      correct: 0,
      rubric: {
        what: "conducting a short research project from focused question through gathered notes to a written product and naming new knowledge gained",
        notYet: "Picks a yes/no or overly broad topic, copies sentences verbatim, or stops after collecting loose facts without building a written product.",
        partly: "Asks a good question and writes a short product from one source yet needs support paraphrasing notes or articulating what new knowledge was gained.",
        yes: "Carries out a complete short research project from focused question to paraphrased notes to a clear written product, naming specific new knowledge built.",
      },
    },
  },

  "ccss.writing.3.w.10": {
    materials: "two-lane writing routine chart (Long-Haul Multi-Session Projects vs. Focused Single-Sitting Pieces) and self-paced project tracker",
    stimulus:
      "Writing Routine Planner — Two Kinds of Writing Work\nLong-Haul Multi-Session Writing (spread across several days): Research report on prairie dogs, multi-scene realistic story, or neighborhood safety proposal—uses separate sessions to plan/research, draft, gather feedback, revise deeply, and publish.\nFocused Single-Sitting Writing (completed calmly in one sitting at your own pace): Reading-response paragraph, thank-you card to a guest artist, science-walk observation entry, or opinion quick-write for morning meeting.",
    teach:
      "Real writers build writing muscles by writing regularly in TWO different rhythms—long-haul projects spread over several sessions and crisp single-sitting pieces completed in one focused stretch at your own pace. A long-haul project like an illustrated animal report or multi-scene narrative thrives when you return to it across days to research fresh facts, rethink confusing spots, and revise deeply. A single-sitting piece like a field-trip thank-you note or reading journal response succeeds when you choose a narrow scope, stick clearly to your purpose and reader, and complete a tight beginning, middle, and ending in one calm session.",
    guided: {
      prompt: "Look at the 'Writing Routine Planner'. Your class is writing a thank-you card to a local potter who visited art class today, AND your class is researching an illustrated guide to backyard birds over two weeks. Which routine fits each task?",
      choices: [
        "Spend two weeks researching the thank-you card and try to cram the entire illustrated bird guide into ten minutes",
        "Skip planning for both pieces and hand in unfinished half-sentences",
        "Complete the potter's thank-you card cleanly in a single sitting, and pace the illustrated backyard-bird guide across multiple sessions for research, drafting, and revision",
      ],
      correct: 2,
      hint: "Match the brief single-purpose card to one focused sitting and the multi-source illustrated guide to multiple sessions.",
    },
    practice: {
      prompt: "When you sit down for a single-sitting writing task—like writing a one-paragraph book recommendation for the hallway board at your own pace—what planning move helps you finish a complete, satisfying piece?",
      choices: [
        "Plan five separate chapters about every book the author ever wrote",
        "Jot a three-bullet plan (book title + clear recommendation + one concrete favorite moment) so your paragraph has a clean opening, middle, and close",
        "Wait until the final two minutes to choose which book you are writing about",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each writing assignment to whether it best fits a multi-session long-haul routine or a focused single-sitting routine.",
      pairs: [
        ["Three-section researched booklet on how coral reefs grow", "Multi-session project with research and revision"],
        ["One-paragraph journal reflection after a science magnet lab", "Single-sitting focused piece"],
        ["Multi-scene fictional story revised after a peer conference", "Multi-session project with research and revision"],
        ["Polite note inviting grandparents to Friday's poetry café", "Single-sitting focused piece"],
      ],
    },
    check: {
      prompt: "On Wednesday, Malik finished a rough draft of his multi-day report on sea otters. When writing time starts on Thursday, what habit shows he is sustaining a long-haul project effectively?",
      choices: [
        "Rereading Wednesday's draft, checking his teacher's margin question, adding a clear definition from his research notes, and revising paragraph two for stronger flow",
        "Throwing away Wednesday's draft and starting a brand-new topic about trucks every afternoon",
        "Writing 'Done' across the top of the unrevised rough draft without rereading a single line",
      ],
      correct: 0,
    },
    reteach:
      "Compare your two writing routines to cooking a big stew versus packing a crisp snack plate—both are delicious, and each takes its own rhythm! For a Long-Haul Stew (multi-session project), leave yourself a sticky-note bookmark at the end of each day ('Tomorrow: add diagram and revise ending') so you jump right back in smoothly without losing your thread. For a Single-Sitting Snack (one-sitting piece), narrow your focus right away, work steadily at your own comfortable pace, and save two quiet minutes at the end to reread and polish.",
    transfer: {
      setting: "Weekly student writing portfolio",
      prompt: "At the end of the month, your teacher asks you to place TWO items in your portfolio showing routine writing across varied purposes and time spans. Which pair best proves you can handle both rhythms?",
      choices: [
        "Two unfinished opening sentences from abandoned stories",
        "Two identical copies of the same spelling list",
        "One polished three-session researched brochure on desert tortoises (with organizer and revised draft attached) AND one complete single-sitting response letter to a favorite author",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate asks why strong writers practice BOTH multi-session projects and single-sitting pieces throughout third grade. Which answer explains the value of both routines accurately?",
      choices: [
        "Single-sitting pieces are meant only for copying dictionary pages while long projects are only for drawing covers",
        "Long-haul projects build deep research, reflection, and revision habits over time, while single-sitting pieces build clear focus for completing purposeful writing in one calm session at your own pace",
        "Writers only need one routine because every task, audience, and purpose takes the exact same number of days",
      ],
      correct: 1,
      rubric: {
        what: "sustaining multi-session writing projects with research and revision and completing focused single-sitting pieces for varied tasks, purposes, and audiences",
        notYet: "Abandons multi-session drafts between days or leaves single-sitting pieces unfocused and incomplete without matching purpose or reader.",
        partly: "Completes either short single-sitting responses OR long projects with reminders yet struggles to sustain revision across days or focus a single-sitting piece independently.",
        yes: "Consistently sustains multi-session projects through research, reflection, and revision AND completes clear single-sitting pieces tailored to varied tasks, purposes, and audiences at the learner's own pace.",
      },
    },
  },
};
