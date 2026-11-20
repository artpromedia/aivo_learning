/**
 * Wave 2 lesson sources — Grade 3 & Grade 4 Speech and Communication
 * (`speech-g3-4`, k12w2-speech-k-8, Echo).
 *
 * SLP-grounded, neurodiversity-affirming Grades 3–4 lessons:
 *   - Never grades or judges how a learner's spoken voice sounds; live speech
 *     production is optional and evaluated separately by a credentialed SLP.
 *   - Honors voice, AAC devices, paper boards, sign, typing, pointing,
 *     eye gaze, switch scan, and passing equally across all tasks.
 *   - Respects natural communication variation (stuttering, home dialects,
 *     self-paced delivery, and voice-rest choices).
 *   - Includes `targetPhonemes` on all articulation-phonology sound skills
 *     and clean interactive bin-sorting pairs (`[item, binLabel]`) on `sort`.
 */
export const lessons = {
  // =========================================================================
  // GRADE 3 (20 skills)
  // =========================================================================

  "aivo.speech.3.add-word-endings": {
    materials:
      "an AAC device or communication board with a Word Forms / Grammar Endings toolbar (-s, -es, -ing, -ed), base-word cards, and science/classroom photo cards",
    stimulus:
      "AAC Word Forms Guide\n• Plural ending (-s / -es): shows more than one object (marker -> markers, dish -> dishes).\n• Ongoing action ending (-ing): shows an action happening right now (sketch -> sketching, mix -> mixing).\n• Check step: read or listen to the message bar before sharing to confirm the ending matches the picture or event.",
    teach:
      "A single grammar ending on your AAC device can sharpen the exact meaning of your message. When you select a base word like 'fossil' and open the Word Forms tool to add '-s', your message changes from one fossil to 'fossils', telling your science partner there are several on the tray. When you select an action word like 'measure' and choose '-ing', 'measuring' shows the lab group what is happening right now instead of later. Always glance at or listen to your message bar before speaking it aloud or sharing it so you can confirm the ending matches what you mean.",
    guided: {
      prompt:
        "During a science lab, your partner holds up a tray holding four clear glass beakers. You already tapped 'beaker' on your AAC device. Which Word Forms change matches the tray?",
      choices: [
        "Add the plural -s ending so the message bar reads 'beakers'",
        "Add the ongoing -ing ending so the message bar reads 'beakering'",
        "Clear the message bar and switch to the Weather folder",
      ],
      correct: 0,
      hint: "Count how many objects are on the tray, then check the AAC Word Forms Guide for the ending that shows more than one.",
    },
    practice: {
      prompt:
        "Across the art room, Nadia is actively folding blue origami paper into a crane right now. You want your AAC comment to match what is underway. Which inflected verb fits?",
      choices: [
        "folds",
        "folding",
        "folder",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each inflected AAC word into the bin showing what its grammar ending tells a communication partner.",
      pairs: [
        ["microscopes", "More than one thing (-s / -es) bin"],
        ["sketching", "Action happening now (-ing) bin"],
        ["brushes", "More than one thing (-s / -es) bin"],
        ["planting", "Action happening now (-ing) bin"],
      ],
    },
    check: {
      prompt:
        "You built the AAC sentence 'The turtles are climb on the log' to describe the classroom terrarium right now. Which edit updates the action word so your partner knows it is ongoing?",
      choices: [
        "Change 'turtles' to 'turtle' and keep 'climb'",
        "Change 'log' to 'logs' and leave 'climb' unchanged",
        "Use Word Forms to change 'climb' to 'climbing'",
      ],
      correct: 2,
    },
    reteach:
      "Picture your AAC Word Forms bar as two tiny helper tags you clip onto a base word. Tag One is the Group Tag (-s or -es): clip it onto naming words when your eyes spot two, three, or a whole basket of items, such as 'notebooks' or 'boxes'. Tag Two is the Action-Now Tag (-ing): clip it onto doing words when someone is in the middle of an action, such as 'building' or 'pouring'. Tap the base word first, open Word Forms, pick one tag, and check the message bar calmly before sharing.",
    transfer: {
      setting: "School garden bed",
      prompt:
        "At the school garden bed, you want to tell the volunteer that there are five ripe tomatoes ready to pick. You tapped 'five' and 'tomato'. Which Word Forms update completes the plural noun?",
      choices: [
        "Select the -es ending to build 'tomatoes'",
        "Select the -ing ending to build 'tomatoing'",
        "Delete 'five' and send only 'garden'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A partner shows two photo cards: Card A displays six colored pencils, and Card B shows a student painting a poster right now. Which pair of AAC inflected forms matches both cards accurately?",
      choices: [
        "Card A: 'penciling' and Card B: 'paints'",
        "Card A: 'pencils' and Card B: 'painting'",
        "Card A: 'pencil' and Card B: 'painter'",
      ],
      correct: 1,
      rubric: {
        what: "selects plural and ongoing-action AAC word endings accurately and checks that each ending matches intended meaning",
        notYet:
          "Selects base words without grammar endings or attaches endings that do not match plural quantity or ongoing actions.",
        partly:
          "Builds either the plural form or the ongoing -ing form accurately and revises the other after checking the Word Forms Guide.",
        yes: "Independently selects accurate plural and ongoing-action inflected forms on preferred AAC and verifies that the message bar matches the intended meaning.",
      },
    },
  },

  "aivo.speech.3.ask-questions-device": {
    materials:
      "an AAC device or communication board displaying a Question Words strip (who, what, where, when, why), classroom schedule cards, and mystery-clue cards",
    stimulus:
      "Question Word Match Chart\n• WHO -> asks for a person or character (example: 'Who leads our reading circle?')\n• WHAT -> asks for an object, action, or event (example: 'What is inside the lab crate?')\n• WHERE -> asks for a place or location (example: 'Where are the compasses stored?')\n• WHEN -> asks for a time, day, or schedule slot (example: 'When does robotics club meet?')",
    teach:
      "Different information gaps call for different question words on your AAC device. Suppose your class has a guest speaker coming, and you know the topic is solar energy, yet nobody has told you the person's name—picking 'Who' gets you a person, while 'Where' would send you a room number instead. Matching the question word to the exact missing detail saves back-and-forth guessing and helps your partner give you the exact answer you need. Take your time navigating to the Questions strip via touch, eye gaze, or switch scan.",
    guided: {
      prompt:
        "Your teacher announces that the third-grade science fair tables have been moved to a different part of the school building, and you need to know the new location. Which question word starts your AAC question?",
      choices: [
        "Who, to ask which student built a volcano",
        "When, to ask which month the fair begins",
        "Where, to ask which room or hallway holds the tables",
      ],
      correct: 2,
      hint: "Look at the Question Word Match Chart for the word that asks about a place or location.",
    },
    practice: {
      prompt:
        "A sealed brown supply box arrives on the art counter with no label on the outside. You want to find out which items are packed inside. Which AAC question matches that information gap?",
      choices: [
        "What is in the box?",
        "Where is the art teacher?",
        "Who brought the lunch trays?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each missing classroom detail into the question-word bin that asks for it.",
      pairs: [
        ["The name of today's line leader", "WHO question bin"],
        ["The shelf holding the fraction tiles", "WHERE question bin"],
        ["The item hidden inside the mystery bag", "WHAT question bin"],
        ["The room hosting choir rehearsal", "WHERE question bin"],
      ],
    },
    check: {
      prompt:
        "You send the AAC message 'Who is my reading partner?' before partner fluency work begins. Which reply actually answers the question word you chose?",
      choices: [
        "In the back reading corner by the window",
        "Devon is paired with you at table three",
        "Right after lunch recess ends",
      ],
      correct: 1,
    },
    reteach:
      "Let's link each AAC question button to a quick mental picture of the answer you want back. If the missing puzzle piece is a PERSON, choose WHO—like asking 'Who drew the habitat map?' If the missing piece is a PLACE you could point to on a school map, choose WHERE—like asking 'Where is the atlas?' If the missing piece is a THING or ACTION, choose WHAT—like asking 'What tool measures rain?' Match the missing puzzle piece first, then tap the matching question button.",
    transfer: {
      setting: "School library desk",
      prompt:
        "At the library desk, you want to find the aisle that holds graphic novels about space. You can see the librarian waiting to help. Which AAC question gets the exact detail you need?",
      choices: [
        "Who wrote this dictionary?",
        "What time does the school bus leave?",
        "Where are the space graphic novels?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two posters on the hallway board have missing pieces: Poster 1 shows a book club flier with the host's name covered up, and Poster 2 shows a lost-and-found note without the pickup room listed. Which pair of AAC question words gathers both missing facts?",
      choices: [
        "Use 'Who' for Poster 1 and 'Where' for Poster 2",
        "Use 'Where' for Poster 1 and 'What' for Poster 2",
        "Use 'What' for Poster 1 and 'Who' for Poster 2",
      ],
      correct: 0,
      rubric: {
        what: "selects fitting AAC question words for specific information gaps and identifies the answer type each question elicits",
        notYet:
          "Selects question words that do not match the missing person, object, or place detail even with chart cues.",
        partly:
          "Matches one question word accurately to an information gap and adjusts the second after reviewing the Question Word Match Chart.",
        yes: "Independently selects distinct AAC question words that fit each information gap and identifies the corresponding answer detail.",
      },
    },
  },

  "aivo.speech.3.breath-groups-reading": {
    materials:
      "short Grade 3 reading passages printed with slash-mark cards, a green pause-dot strip, AAC phrase-segment buttons, and a Stop/Switch-Mode card",
    stimulus:
      "Thought-Group Reading Guide\n• A thought group (breath group) is a meaningful chunk of words that belongs together.\n• Natural places for a slash (/): at commas, periods, and between complete ideas.\n• Awkward places to break: right between a describing word and its noun (like 'the / tall / oak') or mid-name.\n• Comfort rule: pausing for an easy breath or switching to AAC segments or cards is always welcome if reading aloud feels tiring.",
    teach:
      "Reading aloud or sharing a paragraph feels much more comfortable when you split long sentences into meaningful thought groups instead of pushing through on one long breath. Look at this line: 'After the morning rain stopped / three frogs hopped across the mossy stones / near the school pond.' Each slash sits between complete ideas, giving you a calm spot to breathe, check your place, or send the next AAC segment. Breaking right in the middle of a phrase—like 'three / frogs hopped'—cuts an idea in half and makes both reading and listening harder. If your throat ever feels tight or tired, you can slow down, pause longer, or switch to AAC or text cards.",
    guided: {
      prompt:
        "Look at the sentence: 'Before science class began Maya placed two clear jars on the sunny windowsill.' Where does a slash create two natural, meaningful thought groups?",
      choices: [
        "Before science / class began Maya placed / two clear jars on the sunny windowsill.",
        "Before science class began / Maya placed two clear jars on the sunny windowsill.",
        "Before science class began Maya placed two / clear jars on the / sunny windowsill.",
      ],
      correct: 1,
      hint: "Find the boundary right after the opening time phrase ('Before science class began') so no describing word is split from its noun.",
    },
    practice: {
      prompt:
        "You are planning comfortable reading chunks for this social studies line: 'During winter storms, postal workers wore heavy wool coats to deliver letters across the valley.' Which marked version keeps every idea intact?",
      choices: [
        "During / winter storms, postal / workers wore heavy / wool coats to deliver letters across the valley.",
        "During winter storms, postal workers wore / heavy / wool coats to / deliver letters across the valley.",
        "During winter storms, / postal workers wore heavy wool coats / to deliver letters across the valley.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each marked sentence into either the Natural Thought-Group Break bin or the Awkward Mid-Phrase Break bin.",
      pairs: [
        ["When the bell rang, / students packed their folders.", "Natural Thought-Group Break bin"],
        ["The bright / yellow bus stopped at / Maple Street.", "Awkward Mid-Phrase Break bin"],
        ["At the museum, / we studied fossils / from an ancient sea.", "Natural Thought-Group Break bin"],
        ["Our class planted / seven small / cedar trees today.", "Awkward Mid-Phrase Break bin"],
      ],
    },
    check: {
      prompt:
        "Halfway through reading a three-sentence weather report aloud to a small group, Leo notices he is running low on breath and his neck feels tight. Which choice follows healthy thought-group habits?",
      choices: [
        "Pause at the next phrase boundary for a calm breath, or switch to sharing the remaining lines with his AAC or printed cards",
        "Hold his breath and squeeze louder so all three sentences come out in a single uninterrupted stretch",
        "Stop using commas and periods so there are fewer breaks in the passage",
      ],
      correct: 0,
    },
    reteach:
      "Imagine your passage is a train made of linked boxcars, where each boxcar holds one complete mini-idea. In 'Every Friday afternoon / our reading buddy brings / a new graphic novel,' wait—look at boxcar two: 'our reading buddy brings' leaves us hanging for what is brought! Moving the slash gives two sturdy boxcars: 'Every Friday afternoon / our reading buddy brings a new graphic novel.' Whether you read aloud, send AAC chunks, or slide cards to a partner, pausing between complete boxcars keeps your voice relaxed and your listener right with you.",
    transfer: {
      setting: "Morning announcements rehearsal",
      prompt:
        "While preparing a short announcement—'Today after lunch the art club will meet in room twelve to finish the hallway mural'—where should you mark pauses for an easy, steady delivery?",
      choices: [
        "Today after / lunch the art / club will meet in / room twelve to finish the hallway mural.",
        "Today after lunch / the art club will meet in room twelve / to finish the hallway mural.",
        "Today after lunch the art club will meet in room twelve to finish the hallway / mural.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review this nature note: 'In early spring, migrating geese rest by the marsh before continuing north toward summer lakes.' Which version marks two helpful thought-group breaks without splitting a phrase?",
      choices: [
        "In early / spring, migrating geese rest by the / marsh before continuing north toward summer lakes.",
        "In early spring, migrating / geese rest by the marsh before / continuing north toward summer lakes.",
        "In early spring, / migrating geese rest by the marsh / before continuing north toward summer lakes.",
      ],
      correct: 2,
      rubric: {
        what: "identifies natural thought-group boundaries in short passages and chooses comfortable pacing or an alternate mode if vocal effort rises",
        notYet:
          "Places breaks between adjectives and nouns or skips natural boundaries without recognizing how chunks support comfortable sharing.",
        partly:
          "Marks one natural boundary accurately and adjusts a mid-phrase break after reviewing the Thought-Group Reading Guide.",
        yes: "Accurately marks meaningful thought-group boundaries and selects comfortable pacing, breath pauses, or alternate AAC/card delivery when needed.",
      },
    },
  },

  "aivo.speech.3.multisyllable-words": {
    materials:
      "color-coded syllable tile strips (3- and 4-box mats), picture cards for multisyllable Grade 3 words (umbrella, alligator, caterpillar, thermometer), tapping counters, and an AAC board",
    targetPhonemes: ["/r/", "/l/", "/t/", "/k/"],
    stimulus:
      "Syllable-Order Strategy Mat\n1. Listen to the whole word and count its beats (syllables).\n2. Place one tile per beat from left to right: um | brel | la (3 beats), al | li | ga | tor (4 beats).\n3. Check that no middle beat was dropped and no two beats traded places.\nNote: Digital tasks check syllable ordering and listening awareness; live spoken practice is optional and observed separately with your SLP.",
    teach:
      "Long three- and four-syllable words can feel crowded when all the sounds arrive together, so breaking them into ordered beats helps your brain keep every part in place. Take the four-beat word 'alligator': al - li - ga - tor. If we drop a middle tile we get 'al-ga-tor', and if two tiles trade seats we get 'al-ga-li-tor'. Laying out one tile per syllable from left to right lets you see and track every beat in order by pointing, tapping, dragging, or using AAC. If speech practice is part of your plan, you can also try one word at your own pace with your SLP—or pass whenever you prefer.",
    guided: {
      prompt:
        "Echo models the three-syllable word 'umbrella' (um-brel-la) while showing three mixed syllable tiles: 'la', 'um', 'brel'. Which left-to-right tile order keeps every syllable in place?",
      choices: [
        "um -> brel -> la",
        "um -> la -> brel",
        "brel -> um -> la",
      ],
      correct: 0,
      hint: "Listen to the first beat ('um') and the last beat ('la') to lock the ends of the mat first, then check the middle tile.",
    },
    practice: {
      prompt:
        "During a science unit on insects, you need the four-syllable word 'caterpillar' laid out on your tile strip. Which sequence includes all four beats in the right order?",
      choices: [
        "cat -> pil -> er -> lar",
        "cat -> er -> lar",
        "cat -> er -> pil -> lar",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Count the beats in each long word and sort it into either the 3-Syllable Word bin or the 4-Syllable Word bin.",
      pairs: [
        ["vol-ca-no", "3-Syllable Word bin"],
        ["ther-mom-e-ter", "4-Syllable Word bin"],
        ["cal-en-dar", "3-Syllable Word bin"],
        ["hel-i-cop-ter", "4-Syllable Word bin"],
      ],
    },
    check: {
      prompt:
        "Echo plays a fictional recording where someone meant to model 'watermelon' (wa-ter-mel-on), yet the recording says 'wa-mel-on'. What happened to the syllable sequence?",
      choices: [
        "An extra fifth syllable was added to the end of the word",
        "The second syllable 'ter' was left out of the middle",
        "The first and last syllables swapped places",
      ],
      correct: 1,
    },
    reteach:
      "Think of a long word as a row of numbered stepping stones across a creek—you need to step on stones 1, 2, 3, and 4 in order without skipping stone 2! For 'calculator', touch four colored blocks from left to right as Echo models each beat: Block 1 'cal', Block 2 'cu', Block 3 'la', Block 4 'tor'. Saying or hearing the beats slowly while tapping each block makes middle syllables easy to notice. Pointing to the ordered blocks or choosing them on your AAC board shows strong word-structure awareness.",
    transfer: {
      setting: "Math measurement station",
      prompt:
        "At the math station, you see a tool card for a four-syllable measuring unit: 'cen-ti-me-ter'. Which tile arrangement matches all four beats in order?",
      choices: [
        "cen -> ti -> me -> ter",
        "cen -> me -> ti -> ter",
        "cen -> ti -> ter",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Echo models the four-syllable science word 'a-vo-ca-do' beside three tile strips. Which strip displays all four syllables in the exact left-to-right sequence?",
      choices: [
        "a -> ca -> vo -> do",
        "a -> vo -> do",
        "a -> vo -> ca -> do",
      ],
      correct: 2,
      rubric: {
        what: "orders three- and four-syllable word chunks sequentially via pointing, text, or AAC (with optional live speech evaluated separately by an SLP)",
        notYet:
          "Drops middle syllables or reverses tile order across three- and four-syllable words even when beat boxes are displayed.",
        partly:
          "Orders three-syllable words accurately and completes four-syllable words after one beat-by-beat tap model.",
        yes: "Independently sequences all syllables of three- and four-syllable words from left to right using preferred access without skipping or swapping beats.",
      },
    },
  },

  "aivo.speech.3.name-disfluency-types": {
    materials:
      "accessible fictional speech transcripts and audio clips, three labeled speech-pattern cards (Repetition, Prolongation, Block), and an AAC board",
    stimulus:
      "Speech Pattern Reference Cards\n• Repetition: a sound, syllable, or whole word repeats before moving on (example: 'b-b-baseball' or 'we-we-went').\n• Prolongation: one sound stretches out smoothly for longer than usual (example: 'sssss-science' or 'mmmm-music').\n• Block: airflow or voice pauses silently for a moment as if stuck before the word releases (example: '[silent pause]—paper').\nReminder: All ways of talking are respected here; naming patterns simply helps speakers and SLPs talk clearly about what they notice.",
    teach:
      "Everyone's speech has natural bumps, and people who stutter experience specific speech patterns that have clear, respectful names. In a Repetition, a sound or syllable bounces more than once, like 'p-p-planet'. In a Prolongation, a continuous sound stretches out like a rubber band, such as 'sssss-saturn'. In a Block, the airflow stops silently for a beat before the sound releases, shown in a transcript as '[silent stop]—telescope'. Learning these neutral names helps you and your speech teacher describe speech patterns accurately—never to label speech as good or bad.",
    guided: {
      prompt:
        "Read or listen to this fictional classroom transcript: 'I packed my mmmmm-marker in the art bin.' Which speech pattern name matches the stretched sound at the start of 'marker'?",
      choices: [
        "Block",
        "Prolongation",
        "Repetition",
      ],
      correct: 1,
      hint: "Notice how the /m/ sound stretches smoothly in one long line rather than bouncing or stopping silently.",
    },
    practice: {
      prompt:
        "In a fictional book-club clip, a student says, 'Can we read ch-ch-chapter four next?' Which term describes the bouncing start on 'chapter'?",
      choices: [
        "Repetition",
        "Prolongation",
        "Block",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each fictional transcript example into the speech-pattern bin that matches its definition.",
      pairs: [
        ["t-t-turtle", "Repetition bin"],
        ["ffffff-feather", "Prolongation bin"],
        ["[silent stop]—compass", "Block bin"],
        ["pa-pa-paragraph", "Repetition bin"],
      ],
    },
    check: {
      prompt:
        "Echo reads a fictional transcript: 'Before recess, I want to check the [silent stop]—weather chart.' Why is this moment identified as a block?",
      choices: [
        "Because the whole word 'weather' bounced three times in a row",
        "Because the speaker stretched the 'w' sound out smoothly for several beats",
        "Because airflow paused silently for a moment before the word released",
      ],
      correct: 2,
    },
    reteach:
      "Let's link each speech pattern name to a calm hand motion or picture icon so the definitions stay easy to tell apart. Tap a desk gently three times for Repetition—bounce, bounce, bounce, like 'd-d-desk'. Slide your finger smoothly along a ribbon for Prolongation—one long stretch, like 'lllll-library'. Hold two palms gently together and then open them for a Block—a brief silent pause before the sound lets go, like '[silent pause]—guitar'. Remember, noticing patterns is detective work with zero judgment.",
    transfer: {
      setting: "SLP strategy reflection table",
      prompt:
        "During a reflection activity with fictional audio clips, you hear a character say 'sssss-soccer starts after school.' Which card on the table names that pattern?",
      choices: [
        "Repetition card",
        "Prolongation card",
        "Block card",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two fictional transcript lines: Line A reads 'k-k-kitchen timer' and Line B reads '[silent pause]—backpack'. Which pairing matches both lines to the accurate terms?",
      choices: [
        "Line A is a Repetition and Line B is a Block",
        "Line A is a Prolongation and Line B is a Repetition",
        "Line A is a Block and Line B is a Prolongation",
      ],
      correct: 0,
      rubric: {
        what: "identifies repetition, prolongation, and block in approved fictional speech samples or accessible transcripts using neutral terminology",
        notYet:
          "Matches disfluency terms inconsistently without distinguishing repeated, stretched, and silently paused examples.",
        partly:
          "Identifies one speech pattern accurately and distinguishes the second after reviewing the Speech Pattern Reference Cards.",
        yes: "Accurately identifies repetition, prolongation, and block in accessible fictional models using neutral, non-judgmental terms via preferred access.",
      },
    },
  },

  "aivo.speech.3.phrase-pausing": {
    materials:
      "short story-retell strips, movable orange pause-slash tokens, an AAC phrase-builder page, and picture sequence cards",
    stimulus:
      "Story Retell Pausing Guide\n• Phrase pausing places short, calm breaks between meaningful story parts—not after every single word.\n• Helpful pause spots: after setting the scene ('Last Saturday /'), after a main action ('our dog dug under the fence /'), and before the outcome ('so we followed paw prints to the park.').\n• Purpose: gives you thinking room, keeps pacing comfortable, and helps your listener follow the plot.",
    teach:
      "When you retell a story you loved, rushing every event into one nonstop stream can make your thoughts feel tangled and leave your listener trying to catch up. Phrase pausing means placing short, natural pauses between story chunks—whether you speak, sign, or send AAC segments one phrase at a time. Look at this example: 'At the start of the hike / we spotted dark clouds / so our troop ducked inside the ranger cabin.' Pausing at those two natural boundaries gives you space to picture the next event while keeping the retell easy to follow.",
    guided: {
      prompt:
        "Maya plans to retell a short story: 'First the lost kitten climbed an oak tree then a neighbor brought a ladder and carried it safely down.' Where should she place two pause slashes?",
      choices: [
        "First / the lost kitten climbed an oak tree then a / neighbor brought a ladder and carried it safely down.",
        "First the lost kitten climbed an oak / tree then a neighbor brought a / ladder and carried it safely down.",
        "First the lost kitten climbed an oak tree / then a neighbor brought a ladder / and carried it safely down.",
      ],
      correct: 2,
      hint: "Look for breaks right before connecting words like 'then' and 'and' so each mini-event stays together.",
    },
    practice: {
      prompt:
        "You are sending a three-part story retell on your AAC device or reading cards. Which phrasing chunks the retell at natural story boundaries?",
      choices: [
        "Chunk 1: 'In the morning the' | Chunk 2: 'baker burned the first' | Chunk 3: 'pie so she invented crispy apple chips'",
        "Chunk 1: 'In the morning' | Chunk 2: 'the baker burned the first pie' | Chunk 3: 'so she invented crispy apple chips'",
        "Chunk 1: 'In' | Chunk 2: 'the morning the baker' | Chunk 3: 'burned the first pie so she invented crispy apple chips'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each story-retell plan into either the Helpful Phrase Pause bin or the Awkward Break bin.",
      pairs: [
        ["After the wind blew our kite away / we chased it across the meadow.", "Helpful Phrase Pause bin"],
        ["The shiny blue / kite tangled in the / tallest pine branch.", "Awkward Break bin"],
        ["When the library opened / Carlos checked out two mystery books.", "Helpful Phrase Pause bin"],
        ["Carlos opened his / new mystery book right / at the front desk.", "Awkward Break bin"],
      ],
    },
    check: {
      prompt:
        "Compare two retells of the same fable: Version A pauses right between the setting, problem, and ending, while Version B pauses right after every second word. Why does Version A help both the storyteller and the listener?",
      choices: [
        "Version A groups complete events together so the storyteller has thinking space and the listener follows the plot",
        "Version A removes all connecting words from the story so it becomes shorter",
        "Version A forces the storyteller to skip the ending of the fable",
      ],
      correct: 0,
    },
    reteach:
      "Try imagining your story retell as a three-panel comic strip! Panel 1 holds the beginning, Panel 2 holds the middle twist, and Panel 3 holds what happened at the end. Your pause belongs on the white border LINE between the comic panels—never slicing right through a character's name or an action! Try marking slashes with colored sticks or sending one comic-panel message at a time on your AAC board. A calm pause on each panel line keeps your pace steady and your story clear.",
    transfer: {
      setting: "Book club partner share",
      prompt:
        "In book club, you want to retell how the main character solved a puzzle: 'While everyone searched the attic Noah noticed a loose floorboard and discovered the brass key.' Which pause plan separates the three story parts cleanly?",
      choices: [
        "While everyone / searched the attic Noah / noticed a loose floorboard and discovered the brass key.",
        "While everyone searched the attic Noah noticed / a loose / floorboard and discovered the brass key.",
        "While everyone searched the attic / Noah noticed a loose floorboard / and discovered the brass key.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Select the retell script that places two meaningful phrase pauses so the speaker, signer, or AAC user can pace the story comfortably.",
      choices: [
        "Early Tuesday morning our / school bus got a flat tire / so another driver came to pick us up.",
        "Early Tuesday morning / our school bus got a flat tire / so another driver came to pick us up.",
        "Early Tuesday morning our school / bus got a flat / tire so another driver came to pick us up.",
      ],
      correct: 1,
      rubric: {
        what: "marks meaningful phrase boundaries in a short story retell using slashes, AAC segments, signs, or optional speech and explains why the pause helps",
        notYet:
          "Places pauses inside noun phrases or delivers the retell without identifying natural story boundaries.",
        partly:
          "Marks one natural phrase boundary accurately and adjusts the second with one comic-panel cue.",
        yes: "Independently marks two meaningful phrase boundaries in a story retell and identifies how natural pausing supports comfortable pacing and listener understanding.",
      },
    },
  },

  "aivo.speech.3.sounds-in-reading": {
    materials:
      "short Grade 3 reading strips, clear color highlight counters, target-sound reference cards (/r/, /s/, /l/, /ʃ/), audio models, and an AAC board",
    targetPhonemes: ["/r/", "/s/", "/l/", "/ʃ/"],
    stimulus:
      "Passage Sound-Spotting Guide\n• Pick one target sound at a time (such as /r/, /s/, /l/, or /ʃ/ 'sh').\n• Scan each word for the SOUND, not just one letter—remember 'ocean' has /ʃ/ and 'circle' has /s/ and /r/!\n• Mark the word with a counter, tap, or AAC button.\nNote: This screen checks auditory and word-spotting awareness; any read-aloud speech practice is optional and assessed separately by your SLP.",
    teach:
      "When you read a whole paragraph, your target sounds appear in all kinds of places—at the start, middle, and end of words. Becoming a sharp Sound Spotter means listening to the model and scanning each line for the exact sound you chose, such as /r/ in 'river' and 'storm', or /ʃ/ ('sh') in 'shell' and 'brush'. Marking where your practiced sounds appear before you read helps you notice them calmly at your own pace. Remember: this screen checks your sound-spotting skill only—never how your voice sounds—and live read-aloud practice is always optional with your SLP.",
    guided: {
      prompt:
        "Echo models this reading line: 'The bright lantern glowed beside the oak cabin.' Your target sound is /l/. Which word in the line contains the /l/ sound at the beginning?",
      choices: [
        "lantern",
        "bright",
        "cabin",
      ],
      correct: 0,
      hint: "Scan word by word for a word whose very first sound is /l/.",
    },
    practice: {
      prompt:
        "Listen to Echo read this weather sentence: 'Cold wind pushed thick clouds past the silver barn.' If you are spotting the quiet /ʃ/ ('sh') sound, which word should you highlight?",
      choices: [
        "silver",
        "pushed",
        "clouds",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each word pulled from a Grade 3 nature passage into the target-sound bin you hear inside it.",
      pairs: [
        ["shoreline", "Contains /ʃ/ (sh) bin"],
        ["harbor", "Contains /r/ bin"],
        ["sunset", "Contains /s/ bin"],
        ["flash", "Contains /ʃ/ (sh) bin"],
      ],
    },
    check: {
      prompt:
        "Read and listen to Echo's line: 'A small crab hid beneath a flat rock.' Which word in this sentence contains the /r/ sound right at the very beginning?",
      choices: [
        "flat",
        "small",
        "rock",
      ],
      correct: 2,
    },
    reteach:
      "When a whole sentence feels packed with words, place a bookmark window over just one word at a time so your ears can focus calmly. Suppose your chosen sound is /s/ in the line 'Ten green frogs jumped onto a smooth stone.' Slide the window across: 'Ten' (no /s/), 'green' (no /s/), 'frogs' (ends with /z/, not /s/), 'jumped' (no), 'onto' (no), 'a' (no), 'smooth' (yes, /s/ at the start!), 'stone' (yes, /s/ at the start!). Marking the exact sound words via tap, counter, or AAC builds strong reading awareness without any pressure to speak aloud.",
    transfer: {
      setting: "Classroom science article",
      prompt:
        "In a science paragraph you read: 'Desert lizards hide under shady ledges during noon heat.' You are marking words with the /ʃ/ ('sh') sound before reading. Which word belongs on your highlight list?",
      choices: [
        "ledges",
        "shady",
        "desert",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Echo reads this two-sentence passage: 'Our scout troop packed extra flashlights before dusk. Later we heard an owl near the pine trail.' Which pair accurately marks one /ʃ/ word and one /r/ word from the passage?",
      choices: [
        "flashlights (/ʃ/) and trail (/r/)",
        "dusk (/ʃ/) and owl (/r/)",
        "packed (/ʃ/) and pine (/r/)",
      ],
      correct: 0,
      rubric: {
        what: "locates and marks examples of selected target sounds inside short reading passages using accessible sound models (live speech practice evaluated separately by an SLP)",
        notYet:
          "Highlights words that do not contain the chosen target sound across modeled passage lines.",
        partly:
          "Marks one target sound accurately in a passage line and locates the second when scanning word by word.",
        yes: "Independently locates and marks chosen target sounds inside Grade 3 reading passages via preferred access, with optional self-paced SLP read-aloud handled separately.",
      },
    },
  },

  "aivo.speech.3.stay-on-topic-turns": {
    materials:
      "an AAC device or communication board with topic folders and follow-up starters (Really?, What kind?, Tell me more, I like that too), plus a 3-turn conversation strip",
    stimulus:
      "Three-Turn AAC Chat Model\n• Turn 1 (You): 'I watched a robotics video.'\n• Partner: 'Cool! The robot in mine stacked red cups.'\n• Turn 2 (Follow-up on same topic): 'Was it fast or slow?' (responds to the partner's detail instead of repeating Turn 1!)\n• Partner: 'It moved slowly so the cups would not tip.'\n• Turn 3 (Connected closing comment): 'Smart design. I want to build one.'",
    teach:
      "A real chat feels like tossing a ball back and forth on the same field—each turn connects to what your partner just threw to you! When you use your AAC device for two or three turns on one topic, listen closely to your partner's newest detail before building your next message. Repeating your exact opening sentence ('I have a dog') or jumping suddenly to an unrelated topic ('Pizza for lunch') drops the thread. Instead, build a reply that hooks onto your partner's comment—like asking a follow-up question or adding a matching fact about the same subject.",
    guided: {
      prompt:
        "You started an AAC chat with 'I went to the aquarium.' Your partner replies, 'Awesome! Did you see the giant sea turtles?' Which Turn 2 AAC message stays on topic and answers your partner's actual comment?",
      choices: [
        "I went to the aquarium.",
        "Yes, two sea turtles swam right past the glass!",
        "My blue backpack has a broken zipper.",
      ],
      correct: 1,
      hint: "Check what your partner specifically asked about—sea turtles—and choose the reply that connects directly to that detail.",
    },
    practice: {
      prompt:
        "In a recess chat about soccer, your partner says, 'I practiced blocking penalty kicks as goalie yesterday.' Which AAC follow-up keeps the same topic going for another turn?",
      choices: [
        "Soccer is a sport.",
        "I forgot my library book at home.",
        "Nice! Was goalie hard or fun?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Your partner just said, 'My grandpa taught me how to bake banana bread.' Sort each AAC turn into either the Stays on Topic & Connects bin or the Repeats or Drops Topic bin.",
      pairs: [
        ["Did you add chocolate chips or nuts?", "Stays on Topic & Connects bin"],
        ["My shoes are green.", "Repeats or Drops Topic bin"],
        ["Yum, banana bread smells great!", "Stays on Topic & Connects bin"],
        ["We have gym on Tuesday.", "Repeats or Drops Topic bin"],
      ],
    },
    check: {
      prompt:
        "Look at this 3-turn AAC exchange:\nTurn 1 (You): 'I finished a dinosaur puzzle.'\nPartner: 'Whoa, how many pieces did it have?'\nTurn 2 (You): 'Two hundred pieces, and the T-Rex was tricky.'\nPartner: 'That sounds huge! Where are you keeping it?'\nWhich Turn 3 message completes the on-topic chat?",
      choices: [
        "We glued it and hung it on my wall.",
        "I finished a dinosaur puzzle.",
        "Can we play kickball tomorrow?",
      ],
      correct: 0,
    },
    reteach:
      "Think of a three-turn AAC chat as linking three paper-chain loops of the same color. Loop 1 introduces your topic, such as 'New comic book.' Your partner grabs Loop 1 and adds a detail: 'Oh, is it about superheroes or animals?' To hook Loop 2 onto your partner's hand, pick a key word from what they just said—'animals'—and reply, 'Funny animals in space!' Repeating Loop 1 ('New comic book') or grabbing a random color ('Rainy weather') breaks the chain. Listen for one partner key word, then hook your next AAC turn right onto it.",
    transfer: {
      setting: "Lunch table conversation",
      prompt:
        "At lunch, you told Sam via AAC, 'I planted sunflower seeds.' Sam answers, 'Cool! How tall do sunflowers grow?' Which follow-up AAC turn responds directly to Sam's question?",
      choices: [
        "I planted sunflower seeds.",
        "My sister plays violin in band.",
        "Taller than our classroom door!",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this partial AAC exchange:\nTurn 1 (You): 'I joined the chess club.'\nPartner: 'Great! Which chess piece is your favorite to move?'\nWhich Turn 2 response keeps the chat connected by responding to the partner's exact question?",
      choices: [
        "I joined the chess club.",
        "I like the knight because it jumps in an L shape.",
        "Our school cafeteria serves tacos on Fridays.",
      ],
      correct: 1,
      rubric: {
        what: "maintains two to three connected AAC conversation turns on one topic, including a follow-up that responds to the partner's actual comment",
        notYet:
          "Repeats the opening message verbatim or switches to an unrelated topic on Turn 2 instead of responding to the partner's detail.",
        partly:
          "Stays within the broad topic for two turns with one partner cue pointing to the key word to answer.",
        yes: "Independently sustains two to three connected AAC turns on one topic with follow-up replies that respond directly to the partner's comments.",
      },
    },
  },

  "aivo.speech.3.tally-own-accuracy": {
    materials:
      "a private two-column self-check tally card (Match / Check Again), sound-cue anchor cards (/r/, /s/, /l/, /tʃ/), recorded fictional word models, and an AAC board",
    targetPhonemes: ["/r/", "/s/", "/l/", "/tʃ/"],
    stimulus:
      "Private Sound-Cue Tally Chart\n• Step 1: Pick your single target sound cue (for example, /r/ at the start of 'rain').\n• Step 2: Listen to a modeled word carefully.\n• Step 3: Place one quiet tally in 'Match' if the target sound matched the cue, or in 'Check Again' if it sounded different (like 'wain' instead of 'rain').\nReminder: Your tally chart is a private learning tool—never a score of your worth—and own-speech tallies happen only with your SLP if chosen.",
    teach:
      "Strong self-monitoring starts with your ears! Before anyone ever tries to adjust a tricky sound on their own, they practice comparing a modeled word against a clear sound cue and marking a private tally chart honestly. Suppose your sound cue is crisp /r/ as in 'rocket'. If Echo's fictional recording plays 'rocket', you place a calm tally under 'Match'. If the fictional recording plays 'wocket', you place a calm tally under 'Check Again'—with zero frustration, because noticing a difference is actually a win! In individualized SLP sessions, you and your speech teacher can use this same private chart if you choose to practice aloud.",
    guided: {
      prompt:
        "Your sound cue card shows /s/ ('sun'). Echo plays a fictional practice recording of the word 'soap', and you hear 'thoap' instead of crisp /s/. Which column of your private tally chart fits what you heard?",
      choices: [
        "Mark 'Match' because both words end with the /p/ sound",
        "Leave both columns blank and erase the target sound cue",
        "Mark 'Check Again' because the starting sound did not match the /s/ cue",
      ],
      correct: 2,
      hint: "Compare just the starting sound you heard ('th') with your target cue (/s/)—do they match or differ?",
    },
    practice: {
      prompt:
        "Today's target cue is /l/ at the start of words. Echo plays a fictional model of 'lemon', and the starting /l/ sound is clear and matches the cue card. Where does your private tally go?",
      choices: [
        "In the 'Match' column",
        "In the 'Check Again' column",
        "On the back of the card under 'Different Word'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Your target sound cue is /tʃ/ ('ch') at the start of words. Listen to each fictional practice model and sort it into the Match bin or the Check Again bin.",
      pairs: [
        ["Model says 'chair' for chair", "Match bin"],
        ["Model says 'shair' for chair", "Check Again bin"],
        ["Model says 'chalk' for chalk", "Match bin"],
        ["Model says 'talk' for chalk", "Check Again bin"],
      ],
    },
    check: {
      prompt:
        "On a private tally chart for the /r/ cue, Maya listens to three fictional models: 'ring' (heard 'ring'), 'road' (heard 'woad'), and 'river' (heard 'river'). Which tally summary accurately matches all three models?",
      choices: [
        "3 tallies in Match, 0 tallies in Check Again",
        "2 tallies in Match, 1 tally in Check Again",
        "0 tallies in Match, 3 tallies in Check Again",
      ],
      correct: 1,
    },
    reteach:
      "Think of yourself as a calm Sound Referee holding two neutral flags—a Green Match Flag and a Yellow Check-Again Flag. Notice there is no Red 'Bad' Flag! When you hear a fictional model word, zoom in on ONE target sound only, ignoring everything else in the word. If the cue is /l/ and the model says 'wadder' for 'ladder', raise the Yellow Check-Again Flag because /w/ is different from /l/. If the model says 'ladder', raise the Green Match Flag. Honesty on a private tally card helps you and your SLP plan smart next steps.",
    transfer: {
      setting: "Quiet headphone listening station",
      prompt:
        "At the listening station, your cue card is starting /r/. The fictional clip for 'robot' plays 'wobot'. How do you record that item on your private chart?",
      choices: [
        "Place one tally under 'Check Again'",
        "Place one tally under 'Match'",
        "Cross out 'robot' and write 'Match' twice",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your sound cue is starting /s/. Echo plays three fictional practice clips: Clip 1 says 'sand' (clear /s/), Clip 2 says 'thock' (for 'sock'), and Clip 3 says 'thoup' (for 'soup'). Which private tally record reflects all three clips accurately?",
      choices: [
        "Match: 3 | Check Again: 0",
        "Match: 2 | Check Again: 1",
        "Match: 1 | Check Again: 2",
      ],
      correct: 2,
      rubric: {
        what: "compares modeled practice words against a target sound cue and records accurate private Match or Check Again tallies (optional own-speech tallies handled separately with an SLP)",
        notYet:
          "Marks Match for every clip or places tallies without comparing the target sound against the cue card.",
        partly:
          "Marks two of three modeled clips accurately and revises the third after re-listening to the sound cue.",
        yes: "Accurately compares three modeled practice words to the target cue and records honest private Match / Check Again tallies via preferred access.",
      },
    },
  },

  "aivo.speech.3.tools-in-answers": {
    materials:
      "a personal Communication Support Menu card (Take a Pause, Easy Start, Prepare Note Card, AAC Message, Pass for Now), small-group question cards, and a fit-check chart",
    stimulus:
      "Small-Group Answer Support Menu\n• Take a Pause: breathe and pause before starting your answer.\n• Easy Start (Easy Onset): begin the first word gently with relaxed breath instead of forcing it.\n• Prepare Note Card: jot or pick two key words first so your idea stays ready.\n• AAC / Typing / Sign: share your answer through your device, board, or sign.\n• Choose & Check: pick one support that feels helpful to YOU, try it, and decide whether it fit.",
    teach:
      "Answering a question in a small group can feel very different from chatting one-on-one, and you get to choose which support fits you best! Some students like taking a calm pause before starting; others use a gentle Easy Start on the first word, jot a key phrase on a Prepare Card, or send their answer through AAC or sign. No single tool is required for everyone, and trying a support is about comfort and sharing your idea—never about forcing smooth speech. Afterward, checking 'Did that support fit this group moment?' helps you build your own personalized toolkit.",
    guided: {
      prompt:
        "During a small-group book discussion, the teacher asks why the main character built a raft. Jordan feels rushed when everyone looks over at once and wants a calm moment to gather his thought before sharing. Which support from the menu matches what he wants?",
      choices: [
        "Use Take a Pause or a Prepare Note Card before giving his on-topic answer",
        "Skip the book topic and tell a joke about recess instead",
        "Push harder with tight throat muscles to get the words out immediately",
      ],
      correct: 0,
      hint: "Look at the Support Menu for the options that give thinking space before you start sharing.",
    },
    practice: {
      prompt:
        "In science group, Priya wants to explain that magnets attract iron nails. She prefers to start spoken answers softly without tension on the first sound. Which support from the menu matches her preference?",
      choices: [
        "Talking louder over her groupmates",
        "Changing her answer to a single unrelated word",
        "Using Easy Start on the opening word of her explanation",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each student's small-group preference into the communication support bin that fits it best.",
      pairs: [
        ["Wants a written anchor so they remember two habitat facts", "Prepare Note Card bin"],
        ["Wants to ease gently into the first word without squeezing", "Easy Start bin"],
        ["Prefers pressing prepared buttons to share the science answer", "AAC Message bin"],
        ["Jots down 'evaporation -> clouds' before taking a turn", "Prepare Note Card bin"],
      ],
    },
    check: {
      prompt:
        "Devon tried using a Prepare Note Card during math group, yet noticed he spent so long looking down that he preferred using his AAC quick-phrase button next time. What does Devon's reflection show?",
      choices: [
        "That he should stop participating in math group completely",
        "That checking whether a support fits helps him pick a better tool for the next turn",
        "That note cards are useless for every student in the class",
      ],
      correct: 1,
    },
    reteach:
      "Think of your Support Menu like a backpack of helpful gear for a trail walk—you do not wear snow boots on a sunny path, and you do not have to use the same gear as your friend! Before answering a small-group question, ask two calm questions: 'What is my on-topic answer?' and 'Which one support would make sharing it feel comfortable right now?' Maybe today it is a short pause; tomorrow it is an Easy Start or an AAC message. Checking afterward whether the support felt helpful puts you in charge of your own communication.",
    transfer: {
      setting: "Social studies map table",
      prompt:
        "At the map table, your group asks which river forms the border on your state map. You know the answer is the Colorado River and want to share comfortably using your device without feeling pressured to speak aloud. Which choice fits?",
      choices: [
        "Hide the map under the table so nobody asks you",
        "Whisper an unrelated river name while looking away",
        "Send 'The Colorado River forms the border' using your AAC message bar",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A small group asks, 'How do desert cacti store water?' Compare three ways a student handles the turn. Which response combines an optional support with an accurate on-topic answer?",
      choices: [
        "Takes a brief pause, glances at a Prepare Card reading 'thick stems', and shares that cacti store water inside their thick stems",
        "Forces out 'Deserts are sunny!' as loudly as possible without pausing",
        "Switches the conversation to a movie they saw last weekend",
      ],
      correct: 0,
      rubric: {
        what: "selects an optional communication or fluency support to answer an on-topic small-group question and evaluates whether the support fit",
        notYet:
          "Chooses forced-effort or off-topic responses instead of matching an optional support to a small-group question.",
        partly:
          "Selects an appropriate support for a small-group answer with one reminder to evaluate whether it felt helpful.",
        yes: "Independently matches an optional support (pause, Easy Start, Prepare Card, AAC, or sign) to an on-topic small-group answer and evaluates fit.",
      },
    },
  },

  "aivo.speech.3.vocal-care-checklist": {
    materials:
      "a one-week personal Voice-Care Checklist card (Water Sips, Quiet Rest Time, Indoor Talking Distance, Visual/AAC Signal in Loud Spaces), sticker markers, and scenario cards",
    stimulus:
      "Weekly Voice-Care Checklist\n[ ] Water Sips: keep vocal folds hydrated across morning and afternoon.\n[ ] Quiet Rest Break: take calm quiet minutes after loud gym, choir, or recess.\n[ ] Move Closer / Use Signals: walk closer, wave, or use a card/AAC instead of shouting across a noisy room.\n[ ] Easy Throat Check: notice if your voice feels dry or tired and pick a gentle habit.",
    teach:
      "Your voice is made by two tiny, hardworking vocal folds in your throat, and just like runners stretch and drink water, voices stay comfortable with simple daily care! A personal Voice-Care Checklist helps you track two or three realistic habits across a school week—such as sipping water after recess, taking five quiet minutes after noisy gym class, or walking closer to a friend instead of yelling across the playground. Tracking these habits in a private checklist lets you notice which moments during the week help your voice feel best.",
    guided: {
      prompt:
        "Look at fictional student Elena's checklist on Wednesday: she cheered loudly during an indoor gym relay, and now her class is walking back to the hallway. Which checklist habit fits right now?",
      choices: [
        "Shout across the hallway to tell a friend about the relay",
        "Take a water sip and use a quiet voice-rest break while walking back",
        "Clear her throat hard ten times in a row",
      ],
      correct: 1,
      hint: "Check the Weekly Voice-Care Checklist for habits that soothe and hydrate your throat right after loud activity.",
    },
    practice: {
      prompt:
        "During a noisy cafeteria lunch, Marcus wants to ask his friend three tables away if they want to play chess after eating. Which voice-care strategy avoids straining his throat?",
      choices: [
        "Walk closer to his friend's table or wave and show a chess signal",
        "Yell his friend's name across the crowded lunchroom over the noise",
        "Whisper tightly with squeezed throat muscles from across the room",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each school-day habit into either the Supports Voice Comfort bin or the Adds Extra Vocal Strain bin.",
      pairs: [
        ["Drinking water from a reusable bottle after recess", "Supports Voice Comfort bin"],
        ["Screaming across the loud gymnasium to get a ball", "Adds Extra Vocal Strain bin"],
        ["Taking quiet reading time after choir rehearsal", "Supports Voice Comfort bin"],
        ["Harsh coughing and throat-clearing over and over", "Adds Extra Vocal Strain bin"],
      ],
    },
    check: {
      prompt:
        "Review Theo's private 5-day voice-care log:\n• Mon: Water sips ✓ | Walked closer at recess ✓\n• Tue: Water sips ✓ | Quiet break after gym ✓\n• Wed: Water sips — | Shouted over loud bus noise\n• Thu: Water sips ✓ | Used wave + AAC card in cafeteria ✓\nWhich day shows a situation where Theo's checklist tools helped in a noisy room?",
      choices: [
        "Wednesday on the noisy school bus",
        "Tuesday during silent math independent work",
        "Thursday in the noisy cafeteria using a wave and AAC card",
      ],
      correct: 2,
    },
    reteach:
      "Think of your Voice-Care Checklist as a friendly pit-stop card for your throat, with just two easy habits to watch each week: Hydrate (sip water) and Save Your Shout (walk closer, rest quietly, or use a wave, text, or AAC signal in loud spaces). Even whispering very tightly can actually make vocal folds work hard—so relaxed quiet rest, water, and moving closer are much gentler helpers! Checking off one or two small boxes each day turns vocal care into a simple routine.",
    transfer: {
      setting: "After-school robotics club",
      prompt:
        "Robotics club meets in a loud multipurpose room with buzzing motors. You want to share a gear idea with your teammate across the long table while keeping your voice comfortable. What is your best checklist move?",
      choices: [
        "Step around to your teammate's side or point to the gear diagram on your clipboard",
        "Raise your voice louder than the motors from the far end of the table",
        "Skip drinking water until the end of the evening so you save time",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mia uses a weekly voice-care checklist tracking Water Breaks and Quiet Rest Time. On Friday, her throat feels dry after outdoor field day cheering. Which plan uses her checklist effectively?",
      choices: [
        "Keep cheering louder during the bus ride home so her voice stays warmed up",
        "Check off a Water Break, take quiet rest time with a book, and note field day as a time those supports helped",
        "Stop talking for an entire month without telling a trusted adult",
      ],
      correct: 1,
      rubric: {
        what: "uses a short vocal-care checklist to track practical voice-comfort habits and identifies a real situation where a support is useful",
        notYet:
          "Chooses yelling, harsh throat-clearing, or tight whispering instead of matching practical checklist supports to noisy or tiring moments.",
        partly:
          "Identifies one helpful voice-care habit on the checklist and connects it to a school setting with one cue.",
        yes: "Accurately tracks voice-care checklist supports and identifies specific noisy or high-use situations where hydration, quiet rest, or moving closer helps.",
      },
    },
  },

  "ccss.ela.3.sl.1": {
    materials:
      "a Grade 3 article about honeybees, a Prepared Idea sticky-note card, a 3-Format Talk Chart (Partner / Small Group / Whole Class), and an AAC or writing board",
    stimulus:
      "Short Class Text — Busy Pollinators\nHoneybees visit hundreds of flowers each day to sip sweet nectar. As a bee crawls inside a blossom, powdery yellow pollen sticks to the fuzzy hairs on its legs. When the bee flies to the next flower, that pollen rubs off and helps plants grow apples, pumpkins, and blueberries.\n\nDiscussion Formats\n• Partner talk (1-on-1) • Small group (3–4 peers) • Teacher-led class circle",
    teach:
      "Great third-grade discussions happen in three settings: one-on-one with a partner, inside a small group, and in a teacher-led circle. Across all three formats, two habits make your contribution shine: bringing a prepared idea linked to the class text, and building onto what another classmate just shared! For instance, if your partner says honeybees drink nectar, you can connect your text detail through speech, sign, text, or AAC: 'Yes, and while they drink nectar, fuzzy leg hairs carry pollen that helps apples grow.' Linking your idea shows you listened carefully and moves the whole group's thinking forward.",
    guided: {
      prompt:
        "During a small-group talk about 'Busy Pollinators', Carla says, 'I think bees mostly help themselves by drinking nectar.' Which reply builds on Carla's point using a prepared detail from the text?",
      choices: [
        "I saw a striped bee near my porch last July.",
        "Honey is my favorite topping for warm toast.",
        "I agree they drink nectar, and the text also explains that pollen sticks to their fuzzy legs to help fruit plants grow.",
      ],
      correct: 2,
      hint: "Look for a response that acknowledges Carla's idea about nectar and adds a concrete detail straight from the Busy Pollinators text.",
    },
    practice: {
      prompt:
        "In a teacher-led class discussion, the teacher asks how losing honeybees would affect local farms. Another classmate mentions pumpkin patches might shrink. Which prepared response builds directly on that peer's idea?",
      choices: [
        "Pumpkins are orange and heavy to carry from a farm stand.",
        "Right, and apple orchards and blueberry bushes could also produce less fruit without bees moving pollen between blossoms.",
        "My aunt baked two pies last autumn for our family dinner.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each classroom comment into either the Builds on a Peer with Text Detail bin or the Unconnected Comment bin.",
      pairs: [
        ["Adding to Sam's point, the text says pollen rubs off when the bee visits the next flower.", "Builds on a Peer with Text Detail bin"],
        ["My cousin owns a yellow raincoat with stripes.", "Unconnected Comment bin"],
        ["Like Jayden noted about nectar, fuzzy hairs on bee legs do the pollination work.", "Builds on a Peer with Text Detail bin"],
        ["I wonder what flavor ice cream the cafeteria has today.", "Unconnected Comment bin"],
      ],
    },
    check: {
      prompt:
        "In a one-on-one partner chat about 'Busy Pollinators', your partner shares, 'Pollen must be sticky if it stays on bees.' Which text-linked reply via speech, sign, text, or AAC adds an accurate example?",
      choices: [
        "The passage says powdery pollen clings to fuzzy hairs on a bee's legs and helps plants make apples and blueberries.",
        "Bees live in hives and make buzzing sounds all summer.",
        "Let's stop talking about bees and trade baseball cards instead.",
      ],
      correct: 0,
    },
    reteach:
      "Use a simple two-part bridge whenever you step into a partner chat, small group, or teacher-led talk: Bridge Part 1 = Echo your classmate's key word ('Like you said about pollen...'). Bridge Part 2 = Add one prepared fact or example from the text ('...the article shows that pollen helps blueberries grow'). You can share your bridge aloud, by typing, in sign, or through AAC. That short two-part bridge keeps every discussion connected, respectful, and rooted in what the class read.",
    transfer: {
      setting: "Teacher-led science circle",
      prompt:
        "In a whole-class circle on weather instruments, Hana says, 'A rain gauge shows how much water fell.' Which response builds on Hana's idea with a relevant text-linked example?",
      choices: [
        "I forgot my umbrella during Tuesday's rainstorm.",
        "Building on Hana's point, our weather chart adds that tracking rain inches helps farmers know if crops need extra water.",
        "Rain falls from gray clouds whenever a storm passes overhead.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a small-group talk on 'Busy Pollinators', Omar says, 'One bee cannot possibly pollinate a whole orchard.' Which prepared contribution connects to Omar's thought using evidence from the text?",
      choices: [
        "Orchards have tall green trees with lots of shade.",
        "I once got stung on my elbow while playing tag outside.",
        "That makes sense, though the article notes that a single bee visits hundreds of flowers each day, carrying pollen to many blossoms.",
      ],
      correct: 2,
      rubric: {
        what: "contributes a prepared text-linked idea and builds on a peer's comment across partner, group, and teacher-led discussions via preferred mode",
        notYet:
          "Shares personal remarks unrelated to the assigned text or peer's comment across discussion formats.",
        partly:
          "Shares a text-linked fact in one format and connects it to a peer's idea after a bridge-starter cue.",
        yes: "Consistently shares prepared text-linked ideas and builds directly on peers' contributions across partner, small-group, and teacher-led talks using preferred access.",
      },
    },
  },

  "ccss.ela.3.sl.1a": {
    materials:
      "an assigned Grade 3 passage with a highlight strip, a Two-Column Prep Card (Text Detail / What I Already Know), and an AAC or typing board",
    stimulus:
      "Assigned Reading Excerpt — Desert Tortoises\nDesert tortoises dig deep underground burrows to escape daytime heat above 100°F. They spend nearly 95 percent of their lives resting inside cool burrows and store water inside their bodies so they can survive dry months between rainstorms.",
    teach:
      "Coming prepared to a discussion means doing two smart moves BEFORE the group even gathers: first, mark one concrete detail from the assigned reading, audio, or accessible material; second, connect that marked detail to a relevant piece of background knowledge or real-world example you already know. For instance, if you mark 'desert tortoises dig deep burrows to escape daytime heat,' you can connect it to knowing how basements or shaded caves stay noticeably cooler than sunny sidewalks in summer. Pairing source evidence with fitting background knowledge helps your whole group explore the topic deeply.",
    guided: {
      prompt:
        "You marked this detail from 'Desert Tortoises': 'Tortoises dig deep underground burrows to escape daytime heat.' Which piece of prior knowledge connects logically to explain that detail during group talk?",
      choices: [
        "Underground dirt stays shaded from direct sunlight, just like a basement feels cooler than a sunny yard in July",
        "Sea turtles swim across deep oceans using wide flippers",
        "My neighbor's pet hamster enjoys running inside a plastic wheel at night",
      ],
      correct: 0,
      hint: "Look for a real-world example about why underground spaces stay cooler when the sun is hot.",
    },
    practice: {
      prompt:
        "Before discussing 'Desert Tortoises', Malik marked the fact that tortoises store water inside their bodies between rainstorms. Which prior-knowledge example links meaningfully to that detail?",
      choices: [
        "Rainstorms often bring loud thunder and bright lightning bolts",
        "Desert cacti also store water inside thick stems so they can last through long dry spells",
        "Drinking cold lemonade tastes refreshing after playing kickball",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each student's discussion prep note into either the Assigned Text Detail bin or the Connected Prior Knowledge bin.",
      pairs: [
        ["The article states tortoises spend about 95% of their lives in burrows.", "Assigned Text Detail bin"],
        ["Just like our school garden soil feels cool when you dig down, burrow walls block sun heat.", "Connected Prior Knowledge bin"],
        ["The passage reports tortoises store water inside their bodies for dry months.", "Assigned Text Detail bin"],
        ["Camels and desert plants also have special ways to save water in dry places.", "Connected Prior Knowledge bin"],
      ],
    },
    check: {
      prompt:
        "Tessa comes to the discussion circle saying, 'I didn't mark anything in the passage yet, so let me tell a story about a frog I saw at camp.' What is missing from Tessa's discussion preparation?",
      choices: [
        "She forgot to memorize every single word in the article by heart",
        "She brought too many details about desert heat and rainstorms",
        "She did not mark a detail from the assigned tortoise text or link her example back to it",
      ],
      correct: 2,
    },
    reteach:
      "Think of a prep card like a two-pocket folder you bring to the discussion table. Pocket A holds ONE short line you marked right from the assigned text, audio, or picture board—such as 'burrows block 100°F heat.' Pocket B holds ONE fitting real-world connection—such as 'Like how pets lie on cool tile floors or shady porches on hot days.' When it is your turn via speech, sign, text, or AAC, pull out Pocket A first, then open Pocket B to show how the two ideas fit together.",
    transfer: {
      setting: "Social studies community-helpers group",
      prompt:
        "Your assigned reading notes that public libraries lend out e-books, audiobooks, and board games in addition to paper books. Which prepared contribution connects that assigned detail to relevant prior knowledge?",
      choices: [
        "The article mentions lending audiobooks, which reminds me of borrowing a Braille and audio kit at our town library so everyone in my family could enjoy the same story.",
        "Libraries have quiet carpets and tall wooden bookshelves.",
        "I went to the grocery store after soccer practice yesterday.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student prep card best prepares for a Grade 3 discussion of 'Desert Tortoises' by pairing an assigned text detail with relevant background knowledge?",
      choices: [
        "Marked: 'Tortoises are reptiles.' Connection: 'I like green apples more than red apples.'",
        "Marked: 'I skipped the reading today.' Connection: 'My cousin saw a turtle at the zoo once.'",
        "Marked: 'Tortoises stay underground to avoid 100°F sun.' Connection: 'Digging into cool soil works like sitting in a shaded cellar during a heat wave.'",
      ],
      correct: 2,
      rubric: {
        what: "marks a concrete detail from assigned material before discussion and connects it to relevant prior knowledge or an example via preferred mode",
        notYet:
          "Arrives without a marked source detail or shares an example unrelated to the assigned material.",
        partly:
          "Marks an accurate detail from the assigned material and adds a relevant prior-knowledge link after one two-pocket prompt.",
        yes: "Independently marks a specific detail from assigned accessible material and clearly connects it to fitting prior knowledge or an example during discussion.",
      },
    },
  },

  "ccss.ela.3.sl.1b": {
    materials:
      "a Group Discussion Agreements poster (Turn Cue, Listen Carefully, Stay on Topic, Pass the Floor), turn-signal cards (raised hand, quiet tap card, AAC 'My turn' / 'Your turn' buttons)",
    stimulus:
      "Room 14 Discussion Agreements\n1. Request a turn using an agreed cue (raised hand, placing your name token in the center, sign, or AAC 'I have an idea').\n2. One contributor shares at a time while others listen with care.\n3. Keep your comment linked to the group's topic.\n4. Pass the floor cleanly ('Who would like to add next?' or sliding the pass-turn card).",
    teach:
      "Every respectful group talk runs smoothly when everyone follows the same agreed rules for sharing the floor. Instead of talking over a classmate or holding the floor forever, you use the group's agreed cue to ask for a turn—whether that is raising a hand, placing a token in the center, signing, or activating an AAC 'My turn' message. While sharing, keep your comment connected to the topic, and when you finish, leave an open door for the next person by passing the floor with the group cue. That way quiet thinkers, signers, and AAC users all get fair, unhurried space to be heard.",
    guided: {
      prompt:
        "Your science table agreed to place a wooden token in the center tray to ask for a turn. While Ben is halfway through explaining his volcano model, you think of a great question. What follows your group's agreement?",
      choices: [
        "Interrupt Ben right away so you do not forget your question",
        "Place your wooden token calmly in the center tray and wait until Ben finishes and passes the floor",
        "Stand up and talk across the table to a different group",
      ],
      correct: 1,
      hint: "Check Agreement 1 and Agreement 2 on the Room 14 poster—how do you signal without cutting off the current speaker?",
    },
    practice: {
      prompt:
        "After sharing her two-sentence idea about recycling bins via AAC, Sofia wants to hand the floor cleanly to a teammate who has not spoken yet. Which closing action follows the agreed routine?",
      choices: [
        "Start talking immediately about a second topic before anyone responds",
        "Pack up her AAC device and turn her chair around",
        "Activate her 'Who wants to go next?' button and look toward the teammates with tokens ready",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each discussion behavior into either the Follows Agreed Floor Rules bin or the Breaks Agreed Floor Rules bin.",
      pairs: [
        ["Waiting calmly while a classmate builds an AAC message", "Follows Agreed Floor Rules bin"],
        ["Calling out loudly while someone else is mid-sentence", "Breaks Agreed Floor Rules bin"],
        ["Using the agreed hand card to request the next turn", "Follows Agreed Floor Rules bin"],
        ["Passing the turn card to a peer after sharing one on-topic point", "Follows Agreed Floor Rules bin"],
      ],
    },
    check: {
      prompt:
        "During a book circle, two students hold up their turn cards at the exact same moment, and one begins speaking first. What should the second student do to follow group discussion agreements?",
      choices: [
        "Keep the turn card visible, listen to the first classmate's idea, and wait for the floor to pass",
        "Speak louder at the same time so both ideas finish sooner",
        "Put the turn card away forever and refuse to participate",
      ],
      correct: 0,
    },
    reteach:
      "Picture a group discussion like a friendly relay where only one runner holds the baton at a time—and everyone chooses how they hold or pass it! Step 1: Signal with the agreed cue (hand, token, sign, or AAC button) so the group sees you are ready. Step 2: Wait with calm attention while the current teammate finishes—especially giving AAC users and careful thinkers unhurried time. Step 3: Share your on-topic point, then clearly hand off the baton with a wave, pass card, or 'Your turn' button.",
    transfer: {
      setting: "Class council planning circle",
      prompt:
        "In class council, students are voting on a theme for Spirit Day using the raised-card rule. You want to suggest 'Book Character Day' after Maya finishes speaking. Which sequence follows the council's rules?",
      choices: [
        "Speak over Maya's last sentence, share your theme, and walk to the board",
        "Raise your turn card while listening to Maya, share 'Book Character Day' when called on, and pass the floor to the next raised card",
        "Whisper your idea only to your desk neighbor while the council votes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which student action best shows all three parts of sharing the floor during a Grade 3 small-group talk?",
      choices: [
        "Uses the agreed turn token, shares an on-topic fact via speech, sign, or AAC, and invites the next classmate using the pass cue",
        "Jumps in without a cue, changes the subject to video games, and keeps talking without stopping",
        "Holds the turn token without sharing anything and interrupts the next speaker",
      ],
      correct: 0,
      rubric: {
        what: "uses the group's agreed turn cue in a preferred mode, contributes on topic, and passes the floor cleanly to the next peer",
        notYet:
          "Interrupts peers mid-turn or leaves the group without using the agreed turn or floor-passing cues.",
        partly:
          "Uses the agreed turn cue to enter the discussion on topic and passes the floor after one visual reminder.",
        yes: "Independently uses the agreed turn cue in a preferred mode, keeps contributions on topic, listens patiently, and passes the floor respectfully.",
      },
    },
  },

  "ccss.ela.3.sl.1c": {
    materials:
      "discussion transcript strips, two color-coded sentence-frame cards (Check Understanding Question / Linked Follow-Up Comment), and an AAC or text board",
    stimulus:
      "Link-to-the-Last-Point Frames\n• Checking Question: 'When you said [peer's point], did you mean ___?' or 'Can you explain why ___?'\n• Linked Comment: 'That connects to ___ because ___' or 'Adding onto [Name]'s point about ___, I noticed ___.'",
    teach:
      "One of the strongest signs of active listening in Grade 3 is linking your question or comment straight back to the exact point the last person made. First, listen for the core claim your peer just shared—for example, 'I think beaver dams help ponds stay full.' Next, if part of their idea is unclear, ask a checking question tied directly to it: 'Do you mean the dam slows the creek water down?' Then, add a connected detail or example that keeps the group exploring that same idea rather than veering off onto a brand-new topic. You can share checking questions and linked comments through voice, sign, text, or AAC.",
    guided: {
      prompt:
        "In a science group on wetlands, Noah says, 'Beaver lodges have underwater doors so predators stay out.' You want to check your understanding of Noah's exact point. Which question fits?",
      choices: [
        "What color is a beaver's fur in winter?",
        "How many trees grow near our playground?",
        "When you said underwater doors, do you mean the beavers swim underneath to enter their dry room?",
      ],
      correct: 2,
      hint: "Pick the question that zooms right in on Noah's specific detail about 'underwater doors.'",
    },
    practice: {
      prompt:
        "During a literature circle, Amira says, 'I think the main character hid the map because she didn't trust the captain yet.' Which comment links directly to Amira's point and adds a related detail?",
      choices: [
        "Adding onto Amira's idea about trust, earlier in chapter two the captain refused to answer her questions honestly.",
        "Maps usually have a compass rose printed in the bottom corner.",
        "I read a different adventure book about pirates last summer.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Your peer just said, 'Solar panels on our school roof could lower electric bills.' Sort each response into the Checking Question bin, Linked Comment bin, or Off-Topic Remark bin.",
      pairs: [
        ["Do solar panels still make power on cloudy mornings?", "Checking Question bin"],
        ["Connecting to your cost point, saving bill money could help fund new art supplies.", "Linked Comment bin"],
        ["I rode my scooter past the library yesterday.", "Off-Topic Remark bin"],
        ["Are you saying sunlight turns directly into electricity for our lights?", "Checking Question bin"],
      ],
    },
    check: {
      prompt:
        "After Mia explains that recycling aluminum cans uses much less energy than mining new metal, which response shows BOTH a clear link to Mia's point and a useful related detail?",
      choices: [
        "Aluminum is a shiny silver metal found in kitchens.",
        "Yes—linking to Mia's energy point, putting a clearly labeled can bin in our cafeteria would help students recycle more every day.",
        "Did anyone watch the soccer match on television last night?",
      ],
      correct: 1,
    },
    reteach:
      "Picture a paper-clip chain: before you hang a new idea, you have to clip it onto the bottom ring of the last speaker's point! Step 1: Spot ONE key phrase from what your peer just shared—like 'wind turbines spin blades.' Step 2: Decide whether you need a Checking Question ('Wait—does a gentle breeze spin them too?') or a Linked Comment ('Adding to your spinning-blades point, windy hilltops probably make the most electricity'). Naming your peer's key phrase aloud, in writing, or via AAC makes the connection crystal clear.",
    transfer: {
      setting: "Museum exhibit buddy talk",
      prompt:
        "At a space museum display, your buddy says, 'Astronauts strap into sleeping bags so they don't float into switches.' Which checking question explores your buddy's point further?",
      choices: [
        "Do they eat freeze-dried strawberries in the cafeteria?",
        "How tall was the rocket standing near the museum entrance?",
        "You mentioned floating into switches—does that mean their sleeping bags clip right to the cabin wall?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this peer statement from a social studies group: 'Early settlers built towns near rivers so boats could carry grain to market.' Which two-part response asks an on-topic checking question and adds a connected example?",
      choices: [
        "Question: 'What color were the boats?' Comment: 'My grandpa owns a red fishing boat.'",
        "Question: 'Did they choose rivers because dirt roads were hard for heavy wagons?' Comment: 'Adding to your point, river water also supplied farms and waterwheels.'",
        "Question: 'How long is our recess today?' Comment: 'Rivers flow downhill toward oceans.'",
      ],
      correct: 1,
      rubric: {
        what: "identifies a peer's point, forms a checking question tied to it, and adds a linked comment or example via preferred mode",
        notYet:
          "Asks general or unrelated questions and shares remarks that do not reference the previous peer's point.",
        partly:
          "Forms either a linked checking question or a linked comment and completes the other with one sentence-frame prompt.",
        yes: "Independently pinpoints a peer's idea, asks a focused checking question, and contributes a directly linked follow-up comment using preferred communication access.",
      },
    },
  },

  "ccss.ela.3.sl.2": {
    materials:
      "short read-aloud transcripts, a data bar chart card (School Garden Harvest), a Main-Idea Umbrella graphic organizer, and an AAC or writing board",
    stimulus:
      "Read-Aloud & Visual Chart — School Garden Harvest\nTranscript: 'Third graders turned a grassy corner behind the gym into a thriving vegetable garden. Students watered beds each morning, added compost from cafeteria fruit peels, and tracked pounds harvested every month.'\nMonthly Harvest Table:\n• May: 8 lbs radishes and lettuce\n• June: 14 lbs snap peas and spinach\n• July: 22 lbs tomatoes and cucumbers",
    teach:
      "Information does not arrive only in printed books—we also gather it from read-alouds, charts, photos, and numeric tables! To find the main idea, ask: 'What big point do the spoken words AND the visual numbers work together to prove?' In 'School Garden Harvest', the read-aloud explains how students tended the garden, and the table shows yields climbing from 8 pounds in May to 22 pounds in July. Together, they point to one main idea: consistent student care helped the school garden grow a productive harvest. Supporting details are the exact facts or numbers that back up that main idea.",
    guided: {
      prompt:
        "Look at both the read-aloud transcript and the Monthly Harvest Table in 'School Garden Harvest'. What is the main idea that both pieces of information support together?",
      choices: [
        "Third graders cared for their school garden and produced a growing harvest of vegetables across three months",
        "Radishes taste spicier than snap peas in classroom salads",
        "The school gymnasium needs a larger grassy field behind its doors",
      ],
      correct: 0,
      hint: "Combine the big action from the transcript with the rising numbers from May to July on the table.",
    },
    practice: {
      prompt:
        "Which pair of supporting details from 'School Garden Harvest' directly backs up the main idea that student care led to a strong vegetable harvest?",
      choices: [
        "The garden sits behind the gym, and July comes right after June",
        "Cucumbers are green vegetables, and students eat fruit in the cafeteria",
        "Students watered and added compost regularly, and monthly harvest weights rose from 8 lbs in May to 22 lbs in July",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Read a short presentation about Monarch Butterfly Migration: 'Monarchs travel 2,500 miles south each autumn. A map shows arrows curving from Canada to warm pine forests in Mexico, where millions cluster on branches to stay warm.' Sort each card into the Main Idea bin or the Supporting Detail bin.",
      pairs: [
        ["Monarch butterflies complete a huge autumn migration to survive winter.", "Main Idea bin"],
        ["The migration map traces a 2,500-mile flight from Canada to Mexico.", "Supporting Detail bin"],
        ["Millions of monarchs cluster together on warm pine branches.", "Supporting Detail bin"],
        ["Monarchs travel south each fall to reach sheltered winter habitats.", "Main Idea bin"],
      ],
    },
    check: {
      prompt:
        "A science video shows a labeled diagram of a kangaroo rat with huge back feet and long tail, while the narrator explains: 'Kangaroo rats survive desert predators by leaping nine feet in a single bound and zigzagging midair.' Which detail explains HOW the animal escapes predators?",
      choices: [
        "Kangaroo rats live in sandy desert habitats",
        "They use strong back feet to leap nine feet and zigzag in midair",
        "The video uses colorful labels beside the drawing",
      ],
      correct: 1,
    },
    reteach:
      "Picture a sturdy table: the flat Tabletop is the Main Idea (one big statement covering the whole talk or chart), and the Table Legs are the Supporting Details (the exact facts, visual clues, or numbers that hold the tabletop up). If a card gives just ONE tiny number—like '14 lbs in June'—that is a Table Leg, not the whole Tabletop! Check every leg against the tabletop: does this fact or number help prove the main point? Matching legs to the tabletop works whether you read, listen, view a graph, or answer via AAC.",
    transfer: {
      setting: "Library poster presentation",
      prompt:
        "A library display reads: 'Reading 20 minutes daily builds vocabulary and comprehension.' Beside it, a bar graph shows students who read 20 minutes daily encounter 1.8 million words a year compared to 282,000 words for 5-minute readers. What main point do the text and graph establish together?",
      choices: [
        "Spending 20 minutes reading each day dramatically increases the number of words a student encounters",
        "Bar graphs are easier to color than circle charts",
        "Five-minute readers only read nonfiction animal books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to this weather station briefing and chart note: 'Our class installed three rainwater barrels beside the greenhouse roof. In April we collected 45 gallons, in May 60 gallons, and we used every drop to water seedlings without turning on the hose.' Which choice correctly pairs the main idea with two supporting details?",
      choices: [
        "Main idea: Rain falls mostly in spring. Details: Greenhouses have glass roofs, and hoses are green.",
        "Main idea: The class's rainwater barrels collected enough water to care for greenhouse seedlings without hose water. Details: Barrels gathered 45 gallons in April and 60 gallons in May, watering all seedlings.",
        "Main idea: Seedlings need sunlight to sprout. Details: April has thirty days, and barrels sit outdoors.",
      ],
      correct: 1,
      rubric: {
        what: "determines the main idea of information shared aloud, visually, or numerically and links two accurate supporting details via preferred mode",
        notYet:
          "Confuses a single isolated detail with the main idea or selects facts not connected to the shared presentation.",
        partly:
          "Identifies the main idea accurately and links one supporting detail, adding a second after reviewing the chart or transcript.",
        yes: "Accurately identifies the main idea from multimedia or read-aloud input and connects two exact supporting details via speech, sign, text, or AAC.",
      },
    },
  },

  "ccss.ela.3.sl.3": {
    materials:
      "short speaker-talk cards (Park Ranger Talk, Beekeeper Talk, Violin Maker Talk), a Question + Elaboration Builder chart, and an AAC or text board",
    stimulus:
      "Speaker-Talk Q&A Guide\n• On-Topic Question: asks about a specific detail the speaker mentioned so you can learn more.\n• Fuller Answer (Elaboration): goes beyond 'yes' or a one-word reply by adding a fact, reason, or concrete example from the talk.\n  Thin reply: 'Yes, owls are quiet.'\n  Fuller answer: 'Yes, the ranger explained that fringed feathers muffle air so owls can glide silently at night.'",
    teach:
      "After someone gives a short talk, two skills turn Q&A time into a real learning exchange: asking a sharp, on-topic question and giving a fuller answer when someone asks YOU about the talk! A helpful question zooms in on something the speaker actually presented—like asking a park ranger how fringed owl feathers work. And when you answer a question about the speaker's talk, add elaboration: pair your main answer with a reason, fact, or example you heard. Whether you ask and answer by voice, sign, text, or AAC, that extra detail makes your answer genuinely useful.",
    guided: {
      prompt:
        "A visiting violin maker just explained that spruce wood on the front of a violin vibrates easily to project sound, while harder maple wood forms the back and neck. Which question asks directly about the speaker's information?",
      choices: [
        "Do you enjoy playing basketball on weekends?",
        "Why does spruce vibrate better than maple for the front of the violin?",
        "How many classrooms are on the second floor of our school?",
      ],
      correct: 1,
      hint: "Choose the question that picks up a specific fact the violin maker actually talked about.",
    },
    practice: {
      prompt:
        "After the violin maker's talk, a classmate asks you, 'Why are violins made from two different kinds of wood instead of just one?' Which answer gives fitting elaboration using facts from the speaker?",
      choices: [
        "Each wood has a different job: lighter spruce on the front vibrates to carry sound, while stronger maple supports the back and neck.",
        "Because wood comes from trees in the forest.",
        "Violins have four strings and a wooden bow.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "After a park ranger explains that black bears build dens under fallen logs and eat berries and nuts in fall to gain fat for winter rest, sort each reply to 'How do bears prepare for winter?' into either the Fuller Answer with Elaboration bin or the Too Brief / Off-Topic bin.",
      pairs: [
        ["They eat extra berries and nuts in autumn to store body fat and shelter in dens under fallen logs.", "Fuller Answer with Elaboration bin"],
        ["They sleep.", "Too Brief / Off-Topic bin"],
        ["Bears build insulated dens beneath fallen logs so they stay protected while resting through cold months.", "Fuller Answer with Elaboration bin"],
        ["My favorite zoo animal is a giraffe.", "Too Brief / Off-Topic bin"],
      ],
    },
    check: {
      prompt:
        "A guest firefighter tells your class that checking smoke alarm batteries twice a year—when clocks change in spring and fall—helps keep homes safe. Which question checks a helpful detail tied right to her presentation?",
      choices: [
        "What color uniform do firefighters wear in parades?",
        "Are fire trucks parked in downtown garages?",
        "What sound does a smoke alarm make when its battery runs low between spring and fall?",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Answer + Because/Example' formula whenever someone asks you about a speaker's talk! Think of a bare one-word answer like a wrapped box nobody can see inside. Opening the box means adding ONE concrete fact or reason from the talk: 'The firefighter recommends changing batteries twice a year + BECAUSE pairing it with clock changes makes it easy to remember.' And when it is your turn to ask the speaker a question, point mentally to one interesting fact they shared and ask 'How...?' or 'Why...?' about that exact detail.",
    transfer: {
      setting: "Aquarium touch-tank Q&A",
      prompt:
        "An aquarium guide explains that sea stars move slowly using hundreds of tiny water-filled tube feet under their arms. Your teacher asks you, 'How does a sea star grip slippery rocks?' Which response gives a fuller answer?",
      choices: [
        "With its feet.",
        "It uses hundreds of tiny water-filled tube feet underneath its arms to hold onto wet rocks as it glides along.",
        "Sea stars live in tide pools and have five bright orange arms.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school chef explains that local apples stay crisp longer because they travel just twenty miles from the orchard instead of crossing the country in trucks. Which pair shows BOTH an on-topic question for the chef and a fuller answer to 'Why does the chef buy local apples?'",
      choices: [
        "Question: 'Do you like chocolate cake?' Answer: 'Apples are red.'",
        "Question: 'What color is the delivery truck?' Answer: 'Because they come from a nearby farm.'",
        "Question: 'Which other local fruits arrive from nearby farms in autumn?' Answer: 'Local apples travel only twenty miles from the orchard, so they reach our cafeteria fresher and crisper than fruit shipped cross-country.'",
      ],
      correct: 2,
      rubric: {
        what: "asks an on-topic question about a speaker's talk and answers a question using fitting elaboration and detail via preferred mode",
        notYet:
          "Asks off-topic questions or gives one-word answers without adding a fact, reason, or example from the speaker's presentation.",
        partly:
          "Asks an on-topic question or gives an elaborated answer accurately, completing the second part after an Answer + Because cue.",
        yes: "Independently asks a focused on-topic question and answers another question with clear, relevant elaboration from the speaker's talk using preferred access.",
      },
    },
  },

  "ccss.ela.3.sl.4": {
    materials:
      "a 3-Card Brief Talk Planner (Opening Topic / Key Fact / Descriptive Detail), own-pace pause markers, and an AAC, sign, or speaking note strip",
    stimulus:
      "Brief Talk Blueprint (3 Parts)\n1. Clear Opening: name your topic, story, or experience right away.\n2. Relevant Fact or Event: share the main fact or action your audience needs.\n3. Fitting Descriptive Detail: add one vivid, specific detail (size, sound, texture, or reason) that helps listeners picture it.\nDelivery note: Share at your own comfortable pace via speech, sign, or AAC, pausing between cards whenever helpful.",
    teach:
      "Planning a brief classroom talk or experience retell is much easier when you organize it around three sturdy cards instead of trying to memorize a long speech. Card 1 opens clearly so your audience knows your topic right away ('Last weekend I visited the cedar boardwalk at Meadow Marsh'). Card 2 delivers an important fact or main event ('We spotted a great blue heron hunting quietly in the shallow water'). Card 3 adds a fitting descriptive detail ('Its long gray wings stretched wider than my outstretched arms when it lifted off'). Delivering one card at a time—at your own comfortable pace by voice, sign, or AAC—keeps your audience engaged and following every part.",
    guided: {
      prompt:
        "Devon is planning a brief report on emperor penguins. He has his Opening ('Emperor penguins survive freezing Antarctic winters') and a Key Fact ('Fathers balance a single egg on top of their feet for two months'). Which Card 3 descriptive detail best completes his talk?",
      choices: [
        "Penguins are black and white birds.",
        "I saw a funny cartoon penguin on a lunchbox once.",
        "A warm, feathery flap of skin drapes over the egg like a thick winter blanket to shield it from icy winds.",
      ],
      correct: 2,
      hint: "Look for a vivid, topic-specific detail that helps listeners picture how the father keeps the egg safe and warm.",
    },
    practice: {
      prompt:
        "You want to retell your class field trip to a historic gristmill. Which three-card plan puts the opening, key fact, and descriptive detail in a clear order an audience can follow?",
      choices: [
        "Card 1: 'The millstones smelled like cornmeal.' -> Card 2: 'I ate a ham sandwich on the bus.' -> Card 3: 'We went somewhere yesterday.'",
        "Card 1: 'Yesterday our class toured Cedar Mill.' -> Card 2: 'We watched rushing river water turn a huge wooden wheel to grind corn.' -> Card 3: 'The giant millstones rumbled softly and smelled like warm, fresh cornmeal.'",
        "Card 1: 'Corn is yellow.' -> Card 2: 'Water is wet.' -> Card 3: 'Our bus driver wore a blue cap.'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each note card for a brief talk about making maple syrup into the Opening bin, Relevant Fact bin, or Descriptive Detail bin.",
      pairs: [
        ["Today I am reporting on how tree sap becomes maple syrup.", "Opening bin"],
        ["Workers tap maple trunks in early spring and boil the watery sap for hours.", "Relevant Fact bin"],
        ["Steamy clouds smelling like toasted sugar drift out of the warm sugarhouse roof.", "Descriptive Detail bin"],
        ["It takes about forty gallons of clear sap to make just one gallon of syrup.", "Relevant Fact bin"],
      ],
    },
    check: {
      prompt:
        "While sharing a three-card report on volcanoes using AAC segments, Kai pauses for two calm beats between Card 1 and Card 2 so his classmates can see his photo and follow along. Why is Kai's pacing effective?",
      choices: [
        "Brief pauses between planned cards give listeners time to process each fact and keep delivery clear at Kai's own pace",
        "Pausing erases the opening topic so listeners forget what the report is about",
        "Only fast nonstop talking counts as a well-organized classroom report",
      ],
      correct: 0,
    },
    reteach:
      "Think of a brief talk like a postcard you send to your classmates! On the top line, write your Opening—what place, topic, or story this postcard is about. In the middle, share one solid Fact or Event that makes the topic interesting. At the bottom, paint one Descriptive Detail using a sight, sound, size, or comparison so listeners can really see it in their minds. Whether you speak, sign, or press three AAC buttons one card at a time, sticking to Opening -> Fact -> Detail keeps your talk crisp and easy to follow.",
    transfer: {
      setting: "Show-and-tell science share",
      prompt:
        "At science share, you are reporting on a quartz crystal you examined. Which brief talk includes a clear opening, a relevant fact, and a fitting descriptive detail?",
      choices: [
        "I found a rock. It is nice. Rocks are heavy to put in a pocket.",
        "Quartz is cool, and my brother collects stamps from different countries.",
        "I studied a quartz crystal in science lab. Quartz forms naturally inside rocks as six-sided prisms. Up close, its smooth, clear sides sparkle like tiny glass windows under a flashlight.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three brief experience retells about learning to ride a two-wheel bike (or adapted hand-cycle). Which draft is organized with a clear opening, a relevant main event, and a vivid descriptive detail?",
      choices: [
        "Last Saturday I rode my bright red adapted hand-cycle all the way around Oak Park Pond for the first time. Pushing evenly up the gentle bridge hill took steady arm power, and the cool breeze against my face as I coasted down felt thrilling.",
        "Parks have ducks and grass. My helmet is silver. Then we went home for pasta.",
        "First I coasted down a hill and it was fun and also I saw a dog and my helmet had stickers on it.",
      ],
      correct: 0,
      rubric: {
        what: "organizes a brief topic report or experience retell with an opening, a relevant fact, and a fitting descriptive detail delivered at a comfortable personal pace",
        notYet:
          "Lists unconnected facts or skips a clear opening and relevant descriptive detail.",
        partly:
          "Includes an opening and main fact and adds a fitting descriptive detail after reviewing the 3-Card Blueprint.",
        yes: "Organizes a brief report or retell with a clear opening, relevant fact, and vivid descriptive detail suitable for calm, own-pace delivery via speech, sign, or AAC.",
      },
    },
  },

  "ccss.ela.3.sl.5": {
    materials:
      "a short poem or story recording script with phrase-break marks, a simple audio/AAC recorder, and visual highlight cards (labeled diagram, close-up drawing, fact callout)",
    stimulus:
      "Audio Recording + Visual Pairing Guide\n• Smooth, Clear Recording: read or assemble speech/AAC clips in meaningful phrases at your own steady pace (no rushing!).\n• Purposeful Visual: choose or draw ONE visual that spotlights a specific fact, setting, or detail from the recording—not a random decoration.\n• Check: ask 'Which exact line in my recording does this visual help the listener see more clearly?'",
    teach:
      "Adding a visual to a story or poem recording turns good audio into a memorable multimedia piece—when the two parts actually work together! First, prepare an own-pace recording (using your voice, AAC output, or accessible audio clips) phrased along natural sentence chunks so listeners can enjoy every line. Next, pick a visual that spotlights ONE specific detail from your piece. For example, if your poem describes a lighthouse beam sweeping over rocky cliffs, a labeled drawing showing the glowing lantern room and jagged rocks makes that exact image pop for your audience!",
    guided: {
      prompt:
        "You are recording a short story about how an octopus changes skin color and texture to blend into bumpy coral reefs. Which visual best highlights a specific fact from your recording?",
      choices: [
        "A side-by-side drawing showing the same octopus smooth and orange in open water, then bumpy and speckled beside coral",
        "A generic blue sticker of a sailboat floating on calm water",
        "A plain list of your five favorite snacks written in big letters",
      ],
      correct: 0,
      hint: "Look for the visual that makes the story's exact camouflage detail easy for a listener to spot.",
    },
    practice: {
      prompt:
        "Liam assembled an AAC audio recording of a four-line autumn poem:\n'Crisp maple leaves twirl down the lane,\nBright red and gold in breezy rain.\nA squirrel packs acorns underground,\nWhile chilly geese fly southward bound.'\nWhich phrasing plan makes the audio easiest for listeners to follow?",
      choices: [
        "Pause after every single word so there are twenty-five tiny disconnected clips",
        "Pause gently at the end of each rhythmic line so each complete picture lands clearly at a comfortable pace",
        "Play all four lines stacked on top of one another at the same time",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each visual choice into either the Highlights a Specific Story/Poem Detail bin or the Unmatched Decoration bin.",
      pairs: [
        ["Labeled map of the bridge mentioned in a travel story recording", "Highlights a Specific Story/Poem Detail bin"],
        ["Random rainbow border on a poem about a snowy cabin", "Unmatched Decoration bin"],
        ["Close-up sketch of a monarch chrysalis for a caterpillar story recording", "Highlights a Specific Story/Poem Detail bin"],
        ["Cartoon smiley face on a story about a storm at sea", "Unmatched Decoration bin"],
      ],
    },
    check: {
      prompt:
        "Priya recorded a clear own-pace poem about an old brass compass guiding hikers through fog. She wants to display a visual right when the listener hears 'the silver needle locks on north.' Which visual matches that exact line?",
      choices: [
        "A photo of hiking boots standing beside a backpack",
        "A recipe card for trail mix with pretzels and raisins",
        "A close-up diagram of a compass face with an arrow pointing to the N and the magnetic needle",
      ],
      correct: 2,
    },
    reteach:
      "Imagine your recording and your visual are dance partners—they belong to the same song! Step 1: Break your short story or poem into natural phrases so your voice or AAC audio sounds calm, steady, and easy to follow. Step 2: Circle ONE favorite fact or vivid picture inside your lines—like 'the beaver slaps its flat tail on the pond.' Step 3: Pick or create ONE visual zooming straight into that circled line. If a friend looks at your picture and can immediately point to the exact line in your recording it matches, you nailed the pairing!",
    transfer: {
      setting: "Classroom audio library corner",
      prompt:
        "You are creating an audiobook card for younger readers about a fictional train climbing a steep mountain spiral track. Which audio-and-visual plan works best?",
      choices: [
        "Record the story with extra background sirens so it sounds dramatic and add a photo of an airplane",
        "Record one word per minute without punctuation and leave the visual card blank",
        "Record the story in clear, natural phrases at an unhurried pace and pair it with a simple diagram showing the looping spiral track climbing the mountain",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You recorded a clear, well-phrased poem about how a woodpecker's sturdy beak chisels holes in dead pine trees to find beetles. Which visual and explanation best strengthens your recording?",
      choices: [
        "A photo of a crowded city park, because parks have some benches and sidewalks",
        "A labeled close-up illustration of a woodpecker's chisel-shaped beak tapping pine bark, paired to the line explaining how it finds beetles",
        "A clip-art picture of a parrot, because parrots are colorful birds too",
      ],
      correct: 1,
      rubric: {
        what: "plans an own-pace, clearly phrased story or poem recording (speech, AAC, or accessible audio) paired with a visual that highlights a specific fact or detail",
        notYet:
          "Pairs a recording with an unrelated decoration or chooses choppy, unphrased audio delivery.",
        partly:
          "Plans either natural phrasing or a matching visual accurately and connects both after reviewing the Pairing Guide.",
        yes: "Plans natural, own-pace audio phrasing and purposefully pairs a visual to spotlight a specific fact or image from the story or poem.",
      },
    },
  },

  "ccss.ela.3.sl.6": {
    materials:
      "a Two-Format Communication Chart (Short Quick Reply vs. Complete Explanatory Sentence), classroom task scenario cards, and an AAC, sign, or writing board",
    stimulus:
      "When Does a Task Need a Complete Sentence?\n• Brief Reply fits: quick roll-call check-ins, naming one label on a supply shelf, or casual quick exchanges ('Here!', 'Blue marker').\n• Complete Sentence fits: explaining an answer in science/math, clarifying a step for a partner, or answering a teacher's 'Why?' or 'How?' question.\n  Example: 'The ice cube melted faster on the metal tray because metal carries heat better than wood.'",
    teach:
      "Good communicators match the size of their message to the job at hand! Sometimes a short reply fits perfectly—like tapping 'Yes' when asked if you want milk at lunch, or saying 'Page twelve' when a buddy asks which page we are on. Other school tasks ask for an explanation or specific detail, and that is when a complete sentence shines: it names who or what you are talking about AND states the full action or reason so your listener does not have to guess. You can build complete sentences through speech, sign, typing, or AAC word combinations.",
    guided: {
      prompt:
        "During a Grade 3 science share, your teacher asks, 'Why did our bean plant in the sunny window grow taller than the plant in the dark closet?' Which response gives a complete sentence with the needed explanation?",
      choices: [
        "Sunny window.",
        "The bean plant by the window grew taller because plants need sunlight to make food.",
        "Taller green leaves.",
      ],
      correct: 1,
      hint: "Look for a full sentence that names the plant and explains the reason using 'because.'",
    },
    practice: {
      prompt:
        "Compare two school moments:\nMoment 1: The librarian asks, 'Did you return your library book?' (Quick check-in)\nMoment 2: Your teacher asks, 'How did you solve 24 divided by 6?' (Classroom explanation)\nWhich pairing matches the right message format to each moment?",
      choices: [
        "Moment 1: long paragraph about library history | Moment 2: 'Four'",
        "Moment 1: 'Library' | Moment 2: 'Divided'",
        "Moment 1: brief reply ('Yes, I put it in the return bin') | Moment 2: complete sentence ('I split 24 counters into 6 equal groups and found 4 in each group')",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each school situation into either the Needs a Complete Sentence with Detail bin or the Brief Reply Fits Fine bin.",
      pairs: [
        ["Explaining to the class why the main character changed her mind", "Needs a Complete Sentence with Detail bin"],
        ["Answering roll call when the teacher reads your name", "Brief Reply Fits Fine bin"],
        ["Telling a partner the exact step to fix a jammed printer tray", "Needs a Complete Sentence with Detail bin"],
        ["Choosing 'Apple' or 'Pear' in the cafeteria line", "Brief Reply Fits Fine bin"],
      ],
    },
    check: {
      prompt:
        "A classmate who missed yesterday's math lesson asks, 'What does the perimeter of a rectangle mean?' Which reply uses a complete sentence that gives the clear explanation asked for?",
      choices: [
        "The perimeter is the total distance you get when you add all four side lengths around the outside of the rectangle.",
        "Adding four sides.",
        "Around the outside edge.",
      ],
      correct: 0,
    },
    reteach:
      "Ask yourself one quick question before answering: 'Could my listener still be confused if I send just two words?' If someone asks 'Which cubby is yours?', 'Number nine' answers completely! If someone asks 'Why should our class add a compost bin?', saying 'Food scraps' leaves your audience guessing what you mean—while a complete sentence ('A compost bin turns lunch fruit scraps into rich soil for our school garden') delivers the whole idea clearly via speech, sign, text, or AAC.",
    transfer: {
      setting: "School office front desk",
      prompt:
        "Your teacher asks you to bring a message to the school office explaining why Room 12 needs extra dry-erase markers. Which complete sentence gives the office clerk every detail needed?",
      choices: [
        "Ms. Ortiz in Room 12 asked for a new pack of dry-erase markers because our old markers ran dry during math groups.",
        "Dry-erase markers, please.",
        "Room 12 math groups.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your social studies teacher asks, 'Why did the town build its new bridge at the narrowest bend of the river?' Select the complete sentence that supplies the requested explanation.",
      choices: [
        "Narrowest bend of the river.",
        "The town built the bridge at the narrowest bend because a shorter span required fewer heavy beams and cost less to construct.",
        "Shorter bridge and fewer beams.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishes when a task calls for a brief reply vs. a complete explanatory sentence and selects or builds a complete sentence with pertinent detail via preferred mode",
        notYet:
          "Gives short fragments when a classroom explanation is requested or does not distinguish brief check-ins from explanatory tasks.",
        partly:
          "Matches one setting to the right format and expands a fragment into a complete sentence with one subject-and-reason cue.",
        yes: "Accurately matches brief replies and complete sentences to classroom situations and produces complete explanatory sentences with relevant detail via preferred access.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 (18 skills)
  // =========================================================================

  "aivo.speech.4.easy-redo-after-stutter": {
    materials:
      "fictional dialogue cards, a two-path Choice Map (Keep Going / Pause and Gentle Redo), an Easy-Start breath strip, and an AAC board",
    stimulus:
      "Choice Map After a Stuttered Word\n• Path A — Keep Going: finish the rest of your sentence right away (stuttering is a natural speech difference, and keeping going is always valid!).\n• Path B — Pause & Gentle Redo (Cancellation): finish the stuttered word, pause for one calm beat to release tension, then try the word once more with a soft, relaxed start if YOU want to.\n• Your choice: you decide when a gentle redo feels useful—never forced and never rushed.",
    teach:
      "After a stuttered word happens in conversation, speakers who stutter have two completely respectable choices: keep going with the rest of the message, or use an optional tool called a gentle redo (sometimes called cancellation). In a gentle redo, you let the stuttered word finish, take one calm beat to relax any tightness in your lips, jaw, or throat, and say that word again with an easy, loose start before continuing. Choosing to keep going is always okay too—a redo is simply an extra option you might choose if you want to practice a relaxed start or help a listener catch an important word in a noisy spot.",
    guided: {
      prompt:
        "Read this fictional library exchange: Maya is telling a classmate about her favorite planet and hits a tight block on '[silent stop]—Saturn'. She wants to practice a gentle redo before continuing. Which step matches a gentle redo?",
      choices: [
        "Finish the word, pause for one calm beat to release tension, then say 'Saturn' softly with a relaxed start",
        "Hold her breath tightly and shout 'Saturn' loudly without pausing",
        "Stop talking completely and walk away from the table",
      ],
      correct: 0,
      hint: "Check Path B on the Choice Map for the three calm steps: finish, pause, and restart gently.",
    },
    practice: {
      prompt:
        "During an optional SLP practice exchange, Devon notices a hard bounce on 'b-b-bridge' in his science explanation. His partner already understood him clearly, and Devon feels comfortable moving right on to his next sentence. Which decision respects his choice?",
      choices: [
        "He must repeat the whole paragraph from the beginning three times",
        "He can keep going with his explanation because continuing without a redo is completely valid",
        "He must whisper the rest of his report so nobody hears another bounce",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each fictional speaker's response after a stuttered word into the Gentle Redo bin, the Valid Keep-Going Choice bin, or the Tense Push bin.",
      pairs: [
        ["Pauses one calm beat after 't-t-telescope', loosens jaw, and glides gently into 'telescope'", "Gentle Redo bin"],
        ["Continues straight into the next sentence because the partner understood the message", "Valid Keep-Going Choice bin"],
        ["Squeezes throat tight and forces the word out louder with extra strain", "Tense Push bin"],
        ["Finishes 'sssss-solar', breathes softly for a second, and retries 'solar' easily", "Gentle Redo bin"],
      ],
    },
    check: {
      prompt:
        "In a noisy hallway, Amir says 'Meet me by the [silent stop]—cafeteria' and his friend tilts his head asking 'By the where?' Why might Amir choose a gentle redo in this specific moment?",
      choices: [
        "Because stuttering in a hallway breaks a school rule",
        "Because every stuttered word must always be erased immediately",
        "Because his friend missed the key place word, so pausing and saying 'cafeteria' with a relaxed start (or showing his AAC/card) helps share his meaning comfortably",
      ],
      correct: 2,
    },
    reteach:
      "Think of a gentle redo like tapping a calm Reset Button on a game controller ONLY when you feel like using it. Picture fictional student Nora saying 'My dog loves p-p-peanut butter.' First, she finishes the word. Second, she pauses one easy beat—dropping her shoulders and letting tight mouth muscles soften. Third, she glides gently into 'peanut' with soft air and finishes her story. Notice she did NOT jump backward angrily or race through the retry—and on the very next sentence, if she wants to keep going straight ahead, that is equally strong communication.",
    transfer: {
      setting: "School club signup table",
      prompt:
        "At the after-school club table, fictional student Lucas tells the coach he wants to join 'ch-ch-chess club' and notices his jaw feels tight afterward. He decides he would like to try a gentle redo at his own pace. What does he do?",
      choices: [
        "Takes one calm breath to relax his jaw, gently retries 'chess', and then listens to the coach's schedule",
        "Repeats 'chess' five times rapidly without taking a breath",
        "Signs up for a different club whose name is shorter instead",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two fictional moments in an SLP conversation activity:\nMoment 1: A speaker has a tense block on an unfamiliar science term ('volcano') and wants a relaxed feel on the word.\nMoment 2: A speaker has a quick light bounce on 'my' and wants to stay focused on telling their joke.\nWhich plan honors both communication autonomy and gentle redo technique?",
      choices: [
        "Use a loud, forced retry on both Moment 1 and Moment 2",
        "Use a calm pause and gentle redo on Moment 1 if desired, and comfortably keep going on Moment 2",
        "Never use a gentle redo and avoid saying any science words aloud",
      ],
      correct: 1,
      rubric: {
        what: "identifies moments when an optional gentle redo (cancellation) may be useful vs. when continuing fits, and recognizes relaxed retry steps without judging stuttering",
        notYet:
          "Treats stuttering as an error requiring forced repetition or skips the relaxed pause step of a gentle redo.",
        partly:
          "Identifies the steps of a gentle redo accurately and recognizes continuing as valid after one Choice Map reminder.",
        yes: "Distinguishes moments when a gentle redo may help from moments to keep going, accurately describing relaxed pause-and-retry steps while honoring speaker autonomy.",
      },
    },
  },

  "aivo.speech.4.fix-own-errors": {
    materials:
      "modeled sentence cards with sound/word mismatches, a 4-Option Repair Toolkit card (Calm Retry, Rephrase, Spell/Show Text, AAC Confirmation), target-sound cues (/r/, /s/, /l/, /θ/), and an AAC board",
    targetPhonemes: ["/r/", "/s/", "/l/", "/θ/"],
    stimulus:
      "Independent Communication Repair Toolkit\nWhen you notice a sound or word mismatch changed your meaning in a sentence—without waiting for an adult to point it out:\n1. Calm Retry: say the target word again clearly at your own pace.\n2. Rephrase: swap in a clear synonym or clue ('the furry animal with long ears').\n3. Show / Spell: write, type, or point to the word card.\n4. AAC Confirm: tap the matching symbol or spelled word on your device.\nNote: Digital checks assess mismatch detection and repair selection; live own-speech practice is optional with your SLP.",
    teach:
      "Catching your own communication mismatch inside a sentence is an awesome Grade 4 independence skill—you do not have to wait for a teacher or parent to tap your shoulder! Listen to this fictional classroom model: 'Please hand me the red wing' when the student meant 'red ring' (/r/). Because 'wing' and 'ring' mean completely different things, noticing that mismatch lets you pick a smart repair right away: calmly retry 'ring', show the word on your card or AAC, or rephrase ('the shiny metal circle'). Repairing for meaning puts YOU in charge of being understood.",
    guided: {
      prompt:
        "In a fictional science lab clip, a student points toward a tray of rocks and models: 'We sorted each wock by color.' Nobody has corrected them yet, and the student catches the /r/ mismatch on their own. Which choice shows an independent repair?",
      choices: [
        "Wait silently until the teacher points out the sound mismatch",
        "Skip the rest of the lab report so nobody notices",
        "Pause briefly and repair independently by retrying 'rock', pointing to the written label, or tapping 'rock' on AAC",
      ],
      correct: 2,
      hint: "Look at the Independent Repair Toolkit—you can fix a caught mismatch right away without waiting for an adult cue.",
    },
    practice: {
      prompt:
        "Echo plays a fictional reading-group clip: 'The hiker followed the sunny path to the wake.' The story is actually about a mountain 'lake' (/l/). Which word created the meaning mismatch that needs a repair?",
      choices: [
        "'wake' instead of 'lake' (/l/)",
        "'hiker' instead of 'walker'",
        "'mountain' instead of 'hill'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each fictional sentence mismatch into the Repair Strategy bin that the speaker used to clarify meaning independently.",
      pairs: [
        ["Said 'thun' for 'sun', noticed it, and calmly retried 'sun' with /s/", "Calm Retry bin"],
        ["Said 'free' for 'three', then held up three fingers and showed the number card 3", "Show / Visual Confirm bin"],
        ["Said 'wight' for 'light', noticed confusion, and rephrased as 'the bright classroom lamp'", "Rephrase bin"],
        ["Said 'wace' for 'race', caught it independently, and tapped 'race' on AAC", "Show / Visual Confirm bin"],
      ],
    },
    check: {
      prompt:
        "During partner work, Echo models a fictional sentence: 'Put the cold thoup in the green bowl' (intended word: 'soup' with /s/). The speaker catches the mismatch before the partner even responds. What makes this repair especially strong?",
      choices: [
        "Because the speaker waited for three adult reminders before fixing it",
        "Because the speaker monitored meaning independently and repaired the /s/ target word right away",
        "Because the speaker changed the sentence to talk about salad instead of helping the partner",
      ],
      correct: 1,
    },
    reteach:
      "Think of self-monitoring like checking a text message before hitting Send—except here you check your ears right after a sentence lands! Ask two fast mental questions: 'Did that key word sound like a different word (like wing/ring or free/three)?' and 'Which repair tool fits right now?' You always have four calm tools: Calm Retry, Rephrase, Show/Spell, or AAC Confirm. Spotting a mismatch yourself is never a mistake to hide—it is proof your ears and brain are working together like a pro.",
    transfer: {
      setting: "Art supply counter",
      prompt:
        "In a fictional art-class clip, a student asks a peer: 'Could you pass the thick yed yarn?' (meant 'red' with /r/) and notices the peer looking puzzled at yellow yarn. Which independent repair clears up the confusion right away?",
      choices: [
        "Take the yellow yarn anyway even though the project needs red",
        "Repeat 'yed' louder without changing the sound or giving a clue",
        "Catch the mismatch independently and clarify—saying 'red yarn', pointing to the crimson skein, or tapping 'red' on AAC",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Listen to Echo's fictional sentence model: 'We counted fourteen silver fings on the pirate map' (intended word: 'things' with /θ/). Which option accurately identifies the sound mismatch AND picks an independent repair?",
      choices: [
        "Spot 'fings' for 'things' (/θ/) and independently repair by retrying 'things', writing/pointing to the word, or rephrasing as 'objects on the map'",
        "Keep reading past 'fings' and hope the adult stops the group to fix it",
        "Change 'fourteen' to 'forty' because the number sounded loud",
      ],
      correct: 0,
      rubric: {
        what: "independently identifies a sound or word mismatch in a modeled sentence and selects a fitting repair strategy without waiting for an adult cue (optional own-speech practice evaluated separately by an SLP)",
        notYet:
          "Overlooks meaning-changing mismatches in modeled sentences or waits for an adult cue instead of selecting a repair.",
        partly:
          "Spots the mismatched word independently and selects a fitting repair after glancing at the 4-Option Repair Toolkit.",
        yes: "Independently spots target-sound mismatches in modeled sentences and selects an effective self-repair (calm retry, rephrase, display/spell, or AAC) without adult prompting.",
      },
    },
  },

  "aivo.speech.4.longer-conversations": {
    materials:
      "an AAC device or robust communication board with core + topic + comment + follow-up pages, a 4-Turn Conversation Ladder mat, and partner-cue strips",
    stimulus:
      "Four-Turn Connected AAC Chat Ladder\n• Turn 1 (You): 'Our class hatched painted-lady butterflies.'\n• Partner: 'Whoa! Did you watch them come out of the chrysalis?'\n• Turn 2 (Pick up Detail #1 — chrysalis): 'Yes, two broke out right before math!' \n• Partner: 'Amazing! What did you feed them inside the mesh net?'\n• Turn 3 (Pick up Detail #2 — food/net): 'Orange slices and sugar water on sponges.'\n• Partner: 'When will you release them outside?'\n• Turn 4 (Connected wrap-up): 'Tomorrow afternoon by the milkweed garden.'",
    teach:
      "Holding a four-turn conversation on an AAC device feels rewarding when every single turn builds on the partner's latest message! Notice how the Ladder Model works: in Turn 1 you launch the topic; then in Turn 2 and Turn 3, you do NOT just fire off unrelated facts from your own head—instead, you spot the newest detail your partner asked or shared (first 'chrysalis', then 'feed them') and weave your AAC reply directly around it. Picking up at least two new partner details across four turns shows true back-and-forth listening and keeps friends eager to keep chatting.",
    guided: {
      prompt:
        "Review this 3-turn AAC chat so far:\nTurn 1 (You): 'I started learning skateboard balance tricks.'\nPartner: 'Cool! Are you practicing at the park or in your driveway?'\nTurn 2 (You): 'In my flat driveway with knee pads.'\nPartner: 'Smart gear! Which trick are you trying first?'\nWhich Turn 3 AAC reply picks up the partner's newest detail?",
      choices: [
        "I wear blue knee pads and a helmet.",
        "I am practicing a smooth kick-turn first.",
        "My driveway is made of gray concrete.",
      ],
      correct: 1,
      hint: "Look closely at the partner's newest question right before Turn 3: they asked WHICH TRICK you are trying first.",
    },
    practice: {
      prompt:
        "You are on Turn 4 of an AAC conversation about building a birdhouse:\nTurn 1 (You): 'My uncle and I built a cedar birdhouse.'\nPartner: 'Awesome! Did you use nails or wood glue?'\nTurn 2 (You): 'Brass screws so it stays sturdy in wind.'\nPartner: 'Great idea! What kind of birds visit your yard?'\nTurn 3 (You): 'Mostly bluebirds and tiny chickadees.'\nPartner: 'Fun! Where will you hang it so cats cannot reach?'\nWhich Turn 4 AAC message connects cleanly to that partner detail?",
      choices: [
        "Cedar wood smells really good.",
        "Bluebirds have bright blue feathers on their backs.",
        "High up on a smooth metal pole away from tree branches.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Your partner just replied, 'I read graphic novels too—especially space mysteries with funny robots!' Sort each next AAC turn into the Picks Up Partner's New Detail bin or the Ignores Partner's New Detail bin.",
      pairs: [
        ["Which funny robot series is your favorite?", "Picks Up Partner's New Detail bin"],
        ["I read graphic novels every day.", "Ignores Partner's New Detail bin"],
        ["Have you read the Moon Base Robot mystery yet?", "Picks Up Partner's New Detail bin"],
        ["My lunchbox has a peanut-free sticker.", "Ignores Partner's New Detail bin"],
      ],
    },
    check: {
      prompt:
        "Look at Jamal's four AAC turns with a classmate about school band:\nTurn 1: 'I picked percussion in band.' -> Peer: 'Sweet! Snare drum or xylophone?'\nTurn 2: 'Xylophone, because I like playing melodies.' -> Peer: 'Nice! What song are you learning first?'\nTurn 3: 'A folk song called Simple Gifts.' -> Peer: 'Is the rhythm fast or slow?'\nTurn 4: 'Medium steady beat, and our concert is in May.'\nWhat makes Jamal's 4-turn conversation successful?",
      choices: [
        "Every reply picks up the peer's exact new detail across all four turns without repeating the opener or drifting off topic",
        "Jamal kept repeating 'I picked percussion' four times so his partner remembered the topic",
        "Jamal switched topics to basketball on Turn 3 to make the chat longer",
      ],
      correct: 0,
    },
    reteach:
      "Think of a four-turn AAC conversation as climbing four steps of a staircase together with a friend. On Step 1, you name the topic. Before building Step 2, Step 3, or Step 4, pause and highlight ONE fresh clue word in your partner's last sentence—like 'what song?' or 'how heavy?' Navigate to the folder that answers THAT clue word, and add a tiny reaction like 'Good question!' or 'Same here!' Picking up two or more fresh partner clues turns a solo announcement into a real four-turn conversation.",
    transfer: {
      setting: "After-school art studio",
      prompt:
        "At art studio, you are on Turn 2 of an AAC chat about clay pottery. You shared 'I sculpted a dragon mug' and your partner replied, 'Whoa! What color glaze are you painting on the scales?' Which Turn 2 AAC message hooks directly onto your partner's detail?",
      choices: [
        "I sculpted a clay dragon mug.",
        "Shiny emerald green glaze with gold tips on the wings.",
        "Art studio ends at four o'clock today.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine these two partner prompts during a 4-turn AAC chat about a weekend hike:\nPartner Turn A: 'Did you spot any wildlife along the creek trail?'\nPartner Turn B: 'Neat! Were the trail signs easy to follow back to the parking lot?'\nWhich pair of AAC replies accurately picks up BOTH new partner details?",
      choices: [
        "Reply A: 'We hiked on Sunday.' | Reply B: 'My hiking boots got muddy.'",
        "Reply A: 'Trail signs are yellow.' | Reply B: 'Creeks have cold water.'",
        "Reply A: 'Yes, two painted turtles sunning on a mossy log!' | Reply B: 'Mostly yes, because blue paint blazes marked every fork back to the lot.'",
      ],
      correct: 2,
      rubric: {
        what: "sustains at least four connected AAC conversation turns, including at least two replies that pick up a new detail from the partner's previous message",
        notYet:
          "Ends the exchange after one or two turns or sends replies that repeat the opening instead of answering the partner's newest details.",
        partly:
          "Completes four on-topic AAC turns, picking up one partner detail independently and a second after a clue-word cue.",
        yes: "Independently sustains four or more connected AAC turns with at least two replies directly picking up fresh details from the partner's preceding messages.",
      },
    },
  },

  "aivo.speech.4.project-with-breath": {
    materials:
      "a classroom seating-distance map (front row / middle / back row), belly-breath anchor card, portable microphone icon card, AAC volume-control guide, and listener-check cards",
    stimulus:
      "Reaching the Back Row Comfortably\n• Breath-Supported Voice: sit or stand tall, let your belly expand with an easy inhale, and float steady air forward toward the back wall—NO throat squeezing or neck strain.\n• Smart Setup Options (equally effective!):\n  1. Step closer to the group or invite listeners into a tighter circle.\n  2. Use a classroom microphone or soundfield system.\n  3. Turn up AAC speaker output or display a large visual card.\n• Verify Step: ask or look for a thumbs-up from the back-row listener.",
    teach:
      "Helping your message reach listeners in the back of a classroom or auditorium does NOT mean yelling from your throat! Shouting squeezes delicate vocal folds and leaves your neck aching. Instead, speakers who use voice project with steady belly-breath support—taking an easy low breath, keeping the throat open and relaxed, and aiming clear syllables toward the back row. Equally smart, anyone can change the setup: step closer, clip on the classroom microphone, raise AAC speaker volume, or hold up a visual card—and then check whether the back-row listener actually caught the message!",
    guided: {
      prompt:
        "During a Grade 4 science poster share, your classmate sitting in the back row waves gently to signal they could not hear your opening sentence clearly. Which step helps your message reach the back comfortably without throat strain?",
      choices: [
        "Use steady belly-breath support with relaxed shoulders, use the classroom microphone, or raise AAC volume—then check for a back-row thumbs-up",
        "Tighten your neck muscles and yell the whole poster loudly from your throat",
        "Turn your back toward the room and read directly into the chalkboard",
      ],
      correct: 0,
      hint: "Look at the stimulus guide for comfortable projection and setup strategies that protect your throat and confirm listener access.",
    },
    practice: {
      prompt:
        "Why does taking a relaxed low belly breath help a speaker project to the back of the room better than squeezing the throat?",
      choices: [
        "Because belly breathing makes a person speak in a tight whisper",
        "Because throat squeezing adds extra airflow from the ceiling",
        "Because steady airflow from the lungs powers a clearer, fuller voice while keeping delicate throat muscles relaxed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each classroom sharing choice into either the Comfortable Reach Strategy bin or the Straining or Unreachable Habit bin.",
      pairs: [
        ["Using the teacher's handheld soundfield microphone for a class presentation", "Comfortable Reach Strategy bin"],
        ["Yelling harshly with a tight neck across a noisy auditorium", "Straining or Unreachable Habit bin"],
        ["Raising AAC output volume and checking if the back table heard clearly", "Comfortable Reach Strategy bin"],
        ["Mumbling downward into a binder while standing at the far corner", "Straining or Unreachable Habit bin"],
      ],
    },
    check: {
      prompt:
        "Before presenting her volcano model to 24 fourth graders, Hannah notices the air-conditioning fan humming loudly in the back of the room. She adjusts her setup by moving two steps closer, turning on the classroom microphone, and asking 'Back row, can you hear me clearly?' Why is Hannah's last step important?",
      choices: [
        "It delays her presentation so she skips two facts",
        "It directly verifies that the back-row listeners actually received the message before she continues",
        "It proves that microphones only work when fans are turned off",
      ],
      correct: 1,
    },
    reteach:
      "Picture tossing a soft beach ball to a friend in the back row: you do not clench your fists tightly and throw it at the floor—you open your hands and give it a smooth, steady push! Your steady belly breath works just like that smooth push for your voice. And remember: changing the room setup is NEVER 'cheating'—walking closer, picking up a microphone, adjusting AAC volume, or showing a big visual card are smart engineering solutions used by adult presenters every single day. Always finish with a quick back-row check!",
    transfer: {
      setting: "Outdoor nature-walk circle",
      prompt:
        "On a breezy outdoor nature walk, you want to explain an eagle nest you spotted to classmates spread across the trail. Which approach reaches everyone comfortably?",
      choices: [
        "Gather the group a few steps closer out of the wind, project with easy breath support or a loud AAC speaker, and check that the farthest listener caught it",
        "Stand thirty feet upwind and shout as loudly as your throat can manage",
        "Keep facing away toward the trees while speaking very softly",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three fourth graders preparing to share a book summary in a large multipurpose room. Which student uses an approved comfortable reach strategy AND checks listener access?",
      choices: [
        "Student A yells every word with tight shoulders and never looks past the front row",
        "Student B whispers quickly behind their book so the back row guesses the title",
        "Student C uses steady breath support with the room microphone (or boosted AAC speaker), faces the room, and asks the back row for a clear-sound thumbs-up",
      ],
      correct: 2,
      rubric: {
        what: "selects an approved comfortable projection or room-setup strategy (breath support, moving closer, microphone, or AAC output) and verifies back-row listener reception",
        notYet:
          "Chooses throat-straining shouting or overlooks checking whether distant listeners actually received the message.",
        partly:
          "Selects a comfortable projection or setup adjustment accurately and adds a listener verification check after one prompt.",
        yes: "Independently chooses comfortable breath support or smart setup tools (distance, microphone, AAC output) and verifies that back-row listeners received the message.",
      },
    },
  },

  "aivo.speech.4.pullouts-in-conversation": {
    materials:
      "a fictional conversation transcript card, a Pull-Out Glide Strip (Notice Tension -> Slow & Soften -> Glide Out), an optional Communication Choice Card, and an AAC board",
    stimulus:
      "Understanding Pull-Outs (Optional Fluency Tool)\n• What is a pull-out? Right DURING a stuck moment (block or tense stretch), the speaker pauses the push, gently loosens tight muscles, and glides smoothly into the rest of the word.\n  Example model: '[tight start on p—] -> soften lips -> p-p-glide -> paper.'\n• How it differs from a gentle redo: a pull-out happens DURING the word instead of waiting until after the word finishes.\n• Learner Choice: exploring a pull-out with an SLP is always by assent—you may try it, choose another tool (pause, AAC, write), or keep talking naturally.",
    teach:
      "Some fourth graders who stutter like to explore an optional tool called a pull-out with their SLP. Imagine you are right in the middle of a stuck moment on the word 'planet' and feel your lips pressing tightly together. Instead of pushing harder against the tightness—which usually makes a block feel even stickier—a pull-out means noticing the tension mid-word, easing off the push, loosening your lips gently, and gliding smoothly out into the rest of the word ('p—lanet'). Trying a pull-out is ALWAYS your choice by assent; you can study how it works in models, try it in a low-pressure SLP turn, or pick any other support that feels better for you.",
    guided: {
      prompt:
        "In a fictional SLP conversation model, Maya feels a tight block starting right on the /k/ of 'camping'. She decides she wants to use a pull-out during the word. What happens inside a pull-out?",
      choices: [
        "She pushes harder with tighter jaw muscles until the word bursts out loudly",
        "She notices the tightness mid-word, softens the pressure gently, and glides smoothly into the rest of 'camping'",
        "She skips the word 'camping' completely and changes the subject to winter snow",
      ],
      correct: 1,
      hint: "Look at the Pull-Out Glide Strip: notice tension -> slow and soften -> glide out through the rest of the word.",
    },
    practice: {
      prompt:
        "How is a pull-out different from a gentle redo (cancellation)?",
      choices: [
        "A pull-out eases out of tension right DURING the stuttered word, while a gentle redo pauses and retries AFTER the word finishes",
        "A pull-out can only be used while reading silent books, while a gentle redo is used in math class",
        "A pull-out requires stopping the entire conversation, while a gentle redo requires speaking louder",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each fictional moment into the Pull-Out Technique bin, the Push-Through Tension bin, or the Other Valid Support bin.",
      pairs: [
        ["Notices tight lips during 'b—ridge', loosens the press, and glides smoothly into 'bridge'", "Pull-Out Technique bin"],
        ["Squeezes harder and stomps foot trying to force a stuck sound out", "Push-Through Tension bin"],
        ["Prefers not to use a pull-out today and shares the answer via AAC message", "Other Valid Support bin"],
        ["Catches a tense stretch on 'ssss—science', slows gently, and slides easily into '-cience'", "Pull-Out Technique bin"],
      ],
    },
    check: {
      prompt:
        "During a low-pressure SLP session, Jordan tries a pull-out once and says, 'That felt tricky right now—I'd rather just take a calm phrase pause today.' How should a supportive SLP partner respond?",
      choices: [
        "Require Jordan to practice twenty pull-outs before leaving the table",
        "Mark Jordan's conversation turn as unacceptable because he skipped the pull-out",
        "Honor Jordan's choice right away and support his preferred tool, since fluency tools are always optional and by assent",
      ],
      correct: 2,
    },
    reteach:
      "Picture pulling on a tangled shoelace: if you yank harder and harder, the knot only cinches tighter! If you stop yanking, loosen your grip just a little, and ease the loop open slowly, the lace glides free. A pull-out works the exact same way during a stuck moment in speech: Notice the knot -> Let go of the yank -> Glide smoothly into the rest of the word. Exploring this idea with models gives you another tool on your shelf—and YOU always get the final say on whether to use it, try another support, or just talk your natural way.",
    transfer: {
      setting: "Partner game explanation",
      prompt:
        "In a fictional board-game chat, Sam feels a tight block starting on 'm—ove two spaces' and wants to ease through it mid-word. Which description matches a pull-out?",
      choices: [
        "Keep pressing lips shut harder until his cheeks puff up",
        "Let his lips relax right inside the /m/ and glide gently into '-ove two spaces'",
        "Say 'move' ten times afterward to erase the first try",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which statement accurately explains both HOW a pull-out works and HOW learner choice works in Grade 4 fluency support?",
      choices: [
        "A pull-out means noticing tension during a stuck word, easing off the push, and gliding through the rest of the word—and learners always have assent to use it or choose another support",
        "A pull-out means forcing yourself never to stutter again in any classroom conversation",
        "A pull-out means starting the entire story over from sentence one whenever a block occurs",
      ],
      correct: 0,
      rubric: {
        what: "identifies how a pull-out eases tension mid-word in modeled examples and recognizes learner autonomy to try it with SLP assent or choose another support",
        notYet:
          "Confuses a pull-out with pushing harder through tension or treats fluency tools as mandatory rules rather than optional supports.",
        partly:
          "Identifies the soften-and-glide steps of a pull-out accurately and affirms learner choice after one reminder.",
        yes: "Accurately distinguishes a pull-out from pushing or post-word redo using models and clearly affirms learner autonomy to choose preferred supports.",
      },
    },
  },

  "aivo.speech.4.retell-with-device": {
    materials:
      "an AAC device or communication board with a Time & Connectors bar (First, Next, Then, Suddenly, Finally), 3-panel story sequence cards, and a Story Retell Strip",
    stimulus:
      "Three-Step AAC Story Retell Frame\n1. Beginning ('First, ...'): introduce the character, setting, or starting plan.\n2. Change / Turning Point ('Next, ...' or 'Then, ...'): tell the main problem or twist.\n3. Outcome ('Finally, ...'): tell how the story resolved or ended.\nTip: Send one clear AAC message per step so your partner hears the story unfold in exact chronological order.",
    teach:
      "Retelling a chapter or short story on your AAC device becomes super clear when you organize the main events into three ordered messages: Beginning, Change, and Outcome! Adding simple connector buttons like 'First', 'Next', and 'Finally' acts like road signs guiding your listener from one event to the next. If you send the ending before the problem, your partner will wonder how the characters got there! Planning your three main story beats in sequence and delivering each message cleanly in order turns your AAC device into a powerful storytelling tool.",
    guided: {
      prompt:
        "You read a short story where: (A) The storm blew down the neighborhood lemonade stand; (B) Maya and Leo set up a lemonade stand on Saturday morning; (C) Neighbors helped rebuild a sturdier awning and bought every cup. Which AAC order retells Beginning -> Change -> Outcome?",
      choices: [
        "First (C), Next (B), Finally (A)",
        "First (A), Next (C), Finally (B)",
        "First (B), Next (A), Finally (C)",
      ],
      correct: 2,
      hint: "Find what happened at the very start of Saturday morning, then the storm twist, then how the neighborhood solved it.",
    },
    practice: {
      prompt:
        "You already sent Message 1 on AAC: 'First, our class puppy slipped out of the classroom playpen.' You want Message 2 to introduce the main middle turning point cleanly. Which AAC sentence with a connector fits best?",
      choices: [
        "Finally, the puppy fell asleep in the reading corner after class.",
        "Next, the puppy trotted down the hall and hid behind a stack of art folders.",
        "Puppies have floppy brown ears and soft paws.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each AAC story sentence about a missing science-fair trophy into the Beginning bin, Change / Turning Point bin, or Outcome bin.",
      pairs: [
        ["First, the fourth-grade robotics team placed their gleaming trophy on the display shelf.", "Beginning bin"],
        ["Suddenly, after lunch the trophy vanished and only dusty footprints remained.", "Change / Turning Point bin"],
        ["Finally, the team followed the chalk prints to the photo booth where the principal was photographing it.", "Outcome bin"],
        ["Next, two teammates spotted white chalk tracks leading toward the stage.", "Change / Turning Point bin"],
      ],
    },
    check: {
      prompt:
        "Look at Eli's three AAC retell messages about a folktale:\n1. 'First, Crow found a pitcher with water sitting way at the bottom.'\n2. 'Then, Crow dropped pebbles one by one into the pitcher until the water rose.'\n3. 'Finally, Crow drank easily and flew back to the tall pine.'\nWhy is Eli's AAC retell easy for a partner to follow?",
      choices: [
        "It places Beginning, Change, and Outcome in chronological order and links them with clear time connectors",
        "It tells the ending first so the partner guesses the beginning",
        "It uses only single nouns without any actions or connectors",
      ],
      correct: 0,
    },
    reteach:
      "Lay three colored sticky notes in a row beside your AAC device: Green = Beginning ('First'), Yellow = Middle Change ('Next' / 'Then'), Blue = Ending Outcome ('Finally'). Before pressing Speak, touch Green, Yellow, and Blue from left to right and check: 'Does Yellow happen AFTER Green? Does Blue solve Yellow?' Sending one short AAC sentence for each sticky note—with its matching time connector—keeps every story retell organized and clear.",
    transfer: {
      setting: "Book buddy exchange",
      prompt:
        "You are retelling a short mystery to your reading buddy using AAC. You have three messages ready:\n• 'Finally, Nora found her library card tucked inside her winter mitten.'\n• 'First, Nora searched her backpack at the checkout counter.'\n• 'Then, she retraced her steps back to the hallway coat hooks.'\nIn which sequence should you send them?",
      choices: [
        "Finally -> Then -> First",
        "Then -> First -> Finally",
        "First -> Then -> Finally",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A story tells how Omar forgot his kite string at home, borrowed baker's twine from his aunt's picnic basket, and launched the kite high over the hill. Which three-message AAC sequence accurately retells the story in order with fitting connectors?",
      choices: [
        "1: 'Finally, the kite flew high.' | 2: 'First, Omar forgot his string.' | 3: 'Next, his aunt packed sandwiches.'",
        "1: 'First, Omar arrived at the windy hill and realized he forgot his kite string.' | 2: 'Next, he borrowed sturdy twine from his aunt's picnic basket.' | 3: 'Finally, he launched his kite high above the hill.'",
        "1: 'Kite string.' | 2: 'Picnic basket.' | 3: 'Windy hill.'",
      ],
      correct: 1,
      rubric: {
        what: "orders main story events into Beginning, Change, and Outcome and builds sequential AAC sentences with fitting time words or connectors",
        notYet:
          "Sends story events out of sequence or lists isolated words without chronological connectors.",
        partly:
          "Sequences two of three story events accurately on AAC and adds a missing connector after one three-note cue.",
        yes: "Independently sequences Beginning, Change, and Outcome on preferred AAC using fitting time connectors to retell a story clearly.",
      },
    },
  },

  "aivo.speech.4.spell-missing-words": {
    materials:
      "an AAC device or communication board with an on-screen QWERTY/ABC keyboard or paper alphabet flip-board, word-prediction strip, and science/hobby vocabulary cards",
    stimulus:
      "Missing-Symbol Spelling Routine\n1. Check your topic folder first—if no picture symbol exists for the exact word you need (like 'origami', 'narwhal', or 'Mr. Patel'), open your Keyboard or Alphabet Board.\n2. Spell the word letter by letter (using word prediction if helpful, or sounding out the key letters).\n3. Share the message and CHECK whether your partner recognized the word—clarifying or adding a category clue if needed.",
    teach:
      "Even the biggest AAC vocabulary board cannot hold a picture symbol for every single book title, friend's name, Pokémon, or Grade 4 science word! That is why your keyboard or paper alphabet board is a superpower: whenever a specific word is missing—like 'axolotl' or 'chlorophyll'—you switch to letters, spell it cleanly letter by letter, and send it right alongside your symbols. Even better, after sharing a spelled word, always check your partner's face or reply to verify they recognized it; if a letter got mistyped, you can fix it or add a quick symbol clue like 'animal + spell'.",
    guided: {
      prompt:
        "During a Grade 4 animal report, you want to talk about a 'narwhal', yet your Animals folder only has 'whale' and 'dolphin'. What is the smartest next move on your AAC device?",
      choices: [
        "Open the AAC keyboard or alphabet board, spell 'n-a-r-w-h-a-l' letter by letter, and check that your partner recognizes it",
        "Tap 'dolphin' over and over and hope your partner magically guesses 'narwhal'",
        "Give up on your animal report and choose a different topic you do not like",
      ],
      correct: 0,
      hint: "Check Step 1 and Step 2 of the Missing-Symbol Spelling Routine when a needed topic word has no picture button.",
    },
    practice: {
      prompt:
        "You typed 'o-r-g-m-i' on your alphabet board to tell a classmate about your paper-folding club, and your classmate looks puzzled asking, 'Wait, what word is that?' Which check-and-repair step helps them recognize it?",
      choices: [
        "Clear the screen completely and stay silent",
        "Add the missing vowels to spell 'o-r-i-g-a-m-i' (or pair it with 'paper + fold') and confirm they got it",
        "Tap random numbers on the keypad until they stop asking",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each communication need into either the Use Existing Core/Topic Symbol bin or the Open Keyboard / Alphabet Board to Spell bin.",
      pairs: [
        ["Sharing your new coach's exact last name ('Coach Kowalski')", "Open Keyboard / Alphabet Board to Spell bin"],
        ["Saying 'I want more water please'", "Use Existing Core/Topic Symbol bin"],
        ["Naming a rare mineral ('obsidian') missing from the Science folder", "Open Keyboard / Alphabet Board to Spell bin"],
        ["Saying 'Let's go outside now'", "Use Existing Core/Topic Symbol bin"],
      ],
    },
    check: {
      prompt:
        "Maya wants to tell her book group that she loves the character 'Humphrey', who is not stored as a picture button on her AAC tablet. She taps 'I + like +', opens her keyboard, spells 'H-u-m-p-h-r-e-y', taps Speak, and watches her partner nod and say 'Oh, the classroom hamster!' What did Maya's final look accomplish?",
      choices: [
        "It proved that picture symbols are never useful anymore",
        "It forced her partner to spell the character's name backward",
        "It verified that her partner accurately recognized the newly spelled word",
      ],
      correct: 2,
    },
    reteach:
      "Think of your AAC picture buttons as your 'Ready-Made Toolkit' and your Keyboard/Alphabet Board as your '3D Printer' that can build ANY word in the English language! Step 1: Build the main sentence with fast core symbols ('My + favorite + rock + is +'). Step 2: Open Letters and spell the missing star word slowly, one letter at a time ('p-u-m-i-c-e'). Step 3: Send it and check your partner's reaction—if they say 'Pumice, cool!', you know it landed; if they look unsure, double-check your spelling or tap a clue symbol like 'rock'.",
    transfer: {
      setting: "School talent-show signup",
      prompt:
        "At talent-show signup, you want to tell the music teacher you play the 'ukulele', which is not on your Instruments page. Which AAC sequence communicates your exact instrument clearly?",
      choices: [
        "Tap 'piano' because both instruments make musical notes",
        "Tap 'I + play +', open the keyboard to spell 'u-k-u-l-e-l-e', and verify that the teacher writes 'ukulele' on the roster",
        "Point at the ceiling until the teacher guesses twenty instruments",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a geography project, you need the state name 'Wyoming', which has no button in your Places folder. Which sequence demonstrates every step of spelling a missing word on AAC?",
      choices: [
        "Notice 'Wyoming' has no symbol, open the accessible keyboard or alphabet board, spell 'W-y-o-m-i-n-g', share the message, and check that your partner recognizes the state",
        "Tap 'map' three times and stop without opening the keyboard",
        "Open the keyboard, type only the single letter 'W', and close the device without checking if your partner understood",
      ],
      correct: 0,
      rubric: {
        what: "recognizes when a word lacks an AAC symbol, spells it letter by letter via accessible keyboard or alphabet board, and checks partner recognition",
        notYet:
          "Substitutes an unrelated symbol or abandons the intended word instead of opening the keyboard or alphabet board.",
        partly:
          "Spells the missing word on the keyboard accurately and adds a partner-recognition check after one reminder.",
        yes: "Independently identifies a missing symbol, enters the intended word letter by letter via accessible keyboard or alphabet board, and verifies partner recognition.",
      },
    },
  },

  "aivo.speech.4.spot-vocal-fatigue": {
    materials:
      "fictional voice-scenario cards, an Early Vocal-Tiredness Cue Chart (Scratchy, Breathy/Fading, Extra Push/Effort), an Approved Rest & Alternate-Mode menu, and an AAC/writing board",
    stimulus:
      "Early Cues of Vocal Tiredness (Notice Without Diagnosing)\n• Scratchy, raspy, or dry feeling in the throat.\n• Voice cutting out, sounding breathy, or fading softer than usual.\n• Needing extra throat push or effort just to finish a normal sentence.\nApproved Smart Next Steps:\n• Sip water • Take a quiet vocal rest break • Switch to writing, typing, sign, or AAC • Tell a trusted adult if tiredness keeps returning (never try to self-diagnose medical causes!).",
    teach:
      "Listening to early signs that your voice is getting tired helps you protect it BEFORE it feels sore! In fictional scenarios, watch for three clear everyday cues: a voice feeling scratchy or dry, sounding breathy or cutting out, or needing extra throat push just to talk at normal volume. Spotting an early cue does NOT mean trying to play doctor or guess a medical cause—it simply tells you to pick a smart, approved rest step right away, like sipping water, taking quiet voice rest, or switching smoothly to typing, writing, sign, or AAC while your throat rests.",
    guided: {
      prompt:
        "Read this fictional scenario: After cheering at a morning assembly and reading aloud for twenty minutes, Devon notices his throat feels dry and scratchy and his voice cuts out mid-word. What is Devon noticing, and what is a smart next step?",
      choices: [
        "He is noticing his voice is fully warmed up, so he should sing louder at recess",
        "He is noticing early vocal-tiredness cues, so he should sip water, take a quiet voice break, or switch to writing/AAC for a bit",
        "He should diagnose a medical illness himself and shout through the scratchiness",
      ],
      correct: 1,
      hint: "Check the Early Cues chart for scratchiness and voice cutting out, plus the approved rest and mode-switching options.",
    },
    practice: {
      prompt:
        "In a fictional rehearsal scenario, Sofia says, 'My voice feels fine, except I have to push really hard with my neck muscles just to make any sound come out.' Which approved choice responds safely to that cue?",
      choices: [
        "Clear her throat forcefully five times and keep pushing through the script",
        "Whisper tightly across the room for the rest of the afternoon",
        "Pause spoken lines, drink water, rest her voice quietly, and share her next ideas using written notes or AAC",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each fictional voice scenario card into either the Early Vocal-Tiredness Cue bin or the Comfortable Voice Signal bin.",
      pairs: [
        ["Voice sounds unusually breathy and fades out halfway through a sentence", "Early Vocal-Tiredness Cue bin"],
        ["Clear, relaxed talking voice with zero throat tightness after sipping water", "Comfortable Voice Signal bin"],
        ["Scratchy feeling in throat paired with needing extra push to speak", "Early Vocal-Tiredness Cue bin"],
        ["Steady comfortable volume during a calm partner chat", "Comfortable Voice Signal bin"],
      ],
    },
    check: {
      prompt:
        "Why does the Voice-Care Guide remind students to notice tiredness cues and choose a rest step WITHOUT diagnosing a medical cause?",
      choices: [
        "Because students can safely notice how their voice feels and pick rest or alternate communication modes, while health questions belong with a trusted adult or healthcare professional",
        "Because tired voices never benefit from water or quiet breaks",
        "Because only actors in plays ever experience scratchy or tired voices",
      ],
      correct: 0,
    },
    reteach:
      "Think of early vocal-tiredness cues like the yellow battery-low icon on a tablet—it is NOT an emergency alarm, just a helpful heads-up to plug in and rest! Yellow cues include a scratchy throat, a fading or breathy voice, or feeling like talking takes heavy neck effort. When you spot a yellow cue in a story or real life, plug into an approved helper right away: Water Sip, Quiet Rest Break, or Mode Switch (typing, writing, pointing, sign, or AAC). Switching communication modes keeps you fully included in class while your voice recharges!",
    transfer: {
      setting: "School play dress rehearsal",
      prompt:
        "During dress rehearsal, fictional student Mateo realizes his voice has gone raspy and weak after practicing outdoor cheers earlier. His group still needs his stage-direction ideas. Which choice protects his voice while keeping him participating?",
      choices: [
        "Keep shouting stage directions louder over the raspy feeling",
        "Whisper tensely right into everyone's ears for an hour",
        "Take a water sip, rest his voice quietly, and share his stage-direction ideas by typing on a tablet, writing cards, or using AAC",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two fictional voice logs:\nLog A: 'After recess cheering, my throat felt scratchy and my voice kept fading out.'\nLog B: 'During library silent reading, my throat felt calm and relaxed.'\nWhich response accurately identifies the tiredness cue and selects an approved action without diagnosing?",
      choices: [
        "Log B shows vocal fatigue, so the student should avoid reading books silently",
        "Log A shows early vocal tiredness (scratchiness and fading voice), so the student should sip water, rest quietly, or switch to AAC/writing—and let an adult know if it keeps happening",
        "Log A proves the student caught a specific medical throat infection and must shout to clear it",
      ],
      correct: 1,
      rubric: {
        what: "identifies observable or reported early vocal-tiredness cues in scenarios and chooses an approved rest step or alternate communication mode without diagnosing a cause",
        notYet:
          "Overlooks clear scratchy/fading/effort cues, recommends shouting or tight whispering, or attempts to diagnose a medical cause.",
        partly:
          "Identifies the tiredness cue in a scenario and selects an approved rest or alternate mode after reviewing the cue chart.",
        yes: "Accurately spots early vocal-tiredness cues in scenarios and selects practical rest steps or alternate modes (water, quiet break, AAC, typing, sign) without medical diagnosing.",
      },
    },
  },

  "aivo.speech.4.targets-in-retell": {
    materials:
      "a 3-event Grade 4 story retell storyboard, target-sound tracking tokens (/r/, /s/, /l/, /ʃ/), color highlighter strips, audio models, and an AAC board",
    targetPhonemes: ["/r/", "/s/", "/l/", "/ʃ/"],
    stimulus:
      "Multi-Sentence Retell Sound-Tracking Guide\n• Step 1: Choose ONE target sound to track across all three retell events (Beginning, Middle, Ending).\n• Step 2: Listen to or read each connected sentence and mark words holding that sound—checking Start, Middle, and End positions (e.g. /r/: 'river', 'forest', 'star').\n• Step 3: Keep tracking across event transitions so your focus stays steady through the whole retell.\nNote: Digital items verify context sound-tracking; live spoken production in connected retells is optional and observed separately with your SLP.",
    teach:
      "Tracking a chosen target sound across a single isolated word is one thing—spotting it across three connected sentences of a full story retell takes true Grade 4 ear focus! Suppose your target sound is /r/ across a three-event hiking retell: Event 1 has 'trail' and 'creek', Event 2 has 'storm' and 'shelter', and Event 3 has 'rainbow' and 'clear'. Tracking your chosen sound across beginning, middle, and ending positions keeps your listening sharp while you hold the whole plot together. You can mark sound words with tokens, text, sign, or AAC, and any spoken retell practice happens at your own pace with your SLP.",
    guided: {
      prompt:
        "Read this 3-event retell while tracking the /ʃ/ ('sh') sound:\nEvent 1: 'First, Mia packed a flashlight inside her blue pack.'\nEvent 2: 'Next, wind shook the pine branches beside the cabin.'\nEvent 3: 'Finally, morning sunshine warmed the quiet porch.'\nWhich set lists ONE /ʃ/ word from each of the three events?",
      choices: [
        "packed, branches, quiet",
        "blue, wind, morning",
        "flashlight, shook, sunshine",
      ],
      correct: 2,
      hint: "Scan Event 1, Event 2, and Event 3 in order for words containing the smooth 'sh' (/ʃ/) sound—even in the middle of a compound word!",
    },
    practice: {
      prompt:
        "Echo models a 3-event retell about a school bake sale while you track the /s/ sound:\nEvent 1: 'First, our class set up a long table near the sidewalk.'\nEvent 2: 'Next, a sudden gust blew napkins across the grass.'\nEvent 3: 'Finally, everyone laughed and sold all sixty muffins.'\nWhich word from Event 2 holds the /s/ sound in the middle or end?",
      choices: [
        "grass",
        "blew",
        "napkins",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Your target sound for a camping story retell is /l/. Sort each retell word into the Starting /l/ bin, Middle /l/ bin, or Ending /l/ bin.",
      pairs: [
        ["lantern", "Starting /l/ bin"],
        ["blanket", "Middle /l/ bin"],
        ["trail", "Ending /l/ bin"],
        ["lake", "Starting /l/ bin"],
      ],
    },
    check: {
      prompt:
        "Track the /r/ sound across this connected retell:\nEvent 1: 'First, Leo built a cardboard bridge for toy cars.'\nEvent 2: 'Next, a heavy truck bent the center fold.'\nEvent 3: 'Finally, Leo taped two sturdy straws underneath to hold the load.'\nWhich choice accurately captures one /r/ word from EACH event in order?",
      choices: [
        "Leo -> heavy -> load",
        "bridge -> truck -> straws",
        "built -> fold -> taped",
      ],
      correct: 1,
    },
    reteach:
      "When a three-sentence retell feels like a lot to track all at once, divide your storyboard into three numbered boxes—Box 1 (First), Box 2 (Next), Box 3 (Finally)—and hunt for JUST ONE target-sound gem inside each box! Say your gem is /s/. Read or listen to Box 1 slowly until your ear hears /s/ and drop a token right on that word; then move to Box 2 and drop a second token; then Box 3 for the third token. Breaking a multi-sentence retell into three clean boxes lets you keep track of both story order AND target sounds without feeling overwhelmed.",
    transfer: {
      setting: "Library story-retell partner check",
      prompt:
        "You are tracking the /l/ sound across a 3-sentence retell of a mystery story:\n1. 'First, Elena found a silver locket on the library bench.'\n2. 'Next, she spotted tiny initials engraved inside the clasp.'\n3. 'Finally, the cheerful librarian returned it to its owner.'\nWhich list captures one /l/ word from each sentence in order?",
      choices: [
        "locket -> clasp -> librarian",
        "found -> tiny -> owner",
        "bench -> inside -> returned",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to Echo's three-event retell while tracking the /ʃ/ ('sh') sound:\n1. 'First, the museum guide showed us an ancient wooden ship.'\n2. 'Next, we sketched tiny ocean shells carved along its bow.'\n3. 'Finally, we shared our drawings back in our classroom.'\nWhich selection accurately identifies one /ʃ/ target word in Event 1, Event 2, and Event 3?",
      choices: [
        "guide -> carved -> classroom",
        "wooden -> tiny -> drawings",
        "ship -> shells -> shared",
      ],
      correct: 2,
      rubric: {
        what: "tracks and identifies chosen target-sound words across three connected sentences of a story retell via text, sign, AAC, or audio model (optional live production evaluated separately by an SLP)",
        notYet:
          "Marks target words in only one sentence or chooses words lacking the selected target phoneme across the retell.",
        partly:
          "Tracks the chosen sound across two of the three retell events accurately and spots the third after boxing each event separately.",
        yes: "Accurately tracks and identifies chosen target sounds across all three connected retell sentences via preferred access, with optional live speech handled separately by an SLP.",
      },
    },
  },

  "ccss.ela.4.sl.1": {
    materials:
      "a Grade 4 nonfiction passage about urban trees, a Claim + Cited Detail + Peer Reasoning response frame, and an AAC, sign, or writing board",
    stimulus:
      "Grade 4 Discussion Text — Cooling City Streets\nTrees planted along city sidewalks lower summer street temperatures by up to 9°F through shade and moisture released from their leaves. Their roots also soak up heavy storm runoff so fewer neighborhood drains flood during summer downpours. However, young city trees need regular watering during their first two dry summers to survive.",
    teach:
      "In Grade 4 partner, small-group, and teacher-led discussions, moving beyond 'I agree' makes your voice essential to the group's thinking! Strong fourth-grade contributions do two things together: connect your own claim to a cited detail straight from the class material, AND respond directly to a classmate's reasoning—whether you agree, add on, or respectfully offer another angle. For example, if a classmate claims city trees are effortless to maintain, you can reply via speech, sign, text, or AAC: 'I hear why you think trees grow on their own, yet the article points out that young trees need regular watering for two summers to survive.'",
    guided: {
      prompt:
        "During a small-group discussion of 'Cooling City Streets', Noah claims, 'City trees only help on sunny days.' Which reply responds to Noah's reasoning AND cites a detail directly from the text?",
      choices: [
        "I see why shade stands out on sunny days, yet the text also shows tree roots soak up storm runoff to reduce flooding during heavy downpours.",
        "Trees have green leaves in summer and drop them in autumn.",
        "I climbed a maple tree at my aunt's house last October.",
      ],
      correct: 0,
      hint: "Look for a reply that addresses Noah's 'only sunny days' reasoning and brings in a concrete rain-related fact from the article.",
    },
    practice: {
      prompt:
        "In a teacher-led circle, Maya says, 'Planting trees along our school's blacktop could make afternoon recess much cooler.' Which contribution supports Maya's claim with cited text evidence?",
      choices: [
        "Recess lasts twenty-five minutes right after fourth-grade lunch.",
        "Blacktop playgrounds are painted with four-square courts and basketball lines.",
        "Building on Maya's reasoning, the article reports that sidewalk trees can lower summer temperatures by up to 9°F through shade and leaf moisture.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Grade 4 discussion turn into either the Cites Text & Engages Peer Reasoning bin or the Opinion Without Text Link bin.",
      pairs: [
        ["You make a good point about shade, and the passage adds that roots prevent drain flooding too.", "Cites Text & Engages Peer Reasoning bin"],
        ["I just like trees because parks look pretty.", "Opinion Without Text Link bin"],
        ["I respectfully disagree that trees need zero care—the text states young trees need watering for two summers.", "Cites Text & Engages Peer Reasoning bin"],
        ["Summer is my favorite season because school is out.", "Opinion Without Text Link bin"],
      ],
    },
    check: {
      prompt:
        "In a one-on-one partner exchange, your partner argues, 'Our neighborhood should plant fifty tiny saplings right away without spending money on a watering plan.' Which response uses cited evidence from 'Cooling City Streets' to test your partner's reasoning?",
      choices: [
        "Fifty is a big round number that is easy to count.",
        "Planting saplings is a great goal, though the text notes young trees need regular watering during their first two dry summers, so a watering plan protects our work.",
        "My backyard already has an oak tree near the fence.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Grade 4 discussion response like a sturdy three-block tower you can build via voice, sign, text, or AAC. Block 1 (Respond to Peer): show you tracked your classmate's reasoning ('I hear your point about...'). Block 2 (Your Claim): state whether you build on or question it ('...and I think we also need to consider...'). Block 3 (Cited Text Detail): drop in an exact fact from the text ('...because the passage states...'). Stacking all three blocks keeps partner, small-group, and whole-class talks sharp and evidence-driven.",
    transfer: {
      setting: "Social studies debate table",
      prompt:
        "In social studies, your group reads that a town's new bike lane reduced morning car traffic outside elementary schools by 18 percent. A peer argues bike lanes help only adult commuters. Which response engages your peer's reasoning with cited text evidence?",
      choices: [
        "Bicycles have two wheels and metal handlebars.",
        "I rode my bicycle down Oak Avenue on Saturday afternoon.",
        "Adult commuters definitely use them, yet our reading cites an 18 percent drop in school morning car traffic, showing families and students benefit too.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a small-group exchange on 'Cooling City Streets', Liam states, 'Trees are mainly decoration and don't solve real city problems.' Which response best meets Grade 4 discussion expectations via preferred mode?",
      choices: [
        "I understand trees look nice, yet the article proves they solve two practical problems: cooling streets up to 9°F and soaking up storm runoff so drains flood less.",
        "No, you are wrong about trees because I like forests.",
        "Decoration makes city streets look cheerful during holiday parades.",
      ],
      correct: 0,
      rubric: {
        what: "contributes a relevant claim linked to cited text details and responds directly to a peer's reasoning across partner, group, and teacher-led discussions via preferred mode",
        notYet:
          "States personal preferences without citing text details or engaging with a peer's stated reasoning.",
        partly:
          "Cites a text detail accurately and connects it explicitly to a peer's reasoning after one three-block cue.",
        yes: "Independently cites exact text evidence to support a claim while thoughtfully engaging with a peer's reasoning across discussion formats via preferred access.",
      },
    },
  },

  "ccss.ela.4.sl.1a": {
    materials:
      "an assigned Grade 4 reading excerpt on solar ovens, a Two-Source Evidence Check Mat (Assigned Source Detail + Relevant Prior Knowledge), and an AAC or writing board",
    stimulus:
      "Assigned Science Material — How Solar Ovens Cook\nA box solar oven lines its walls with shiny foil to bounce sunlight toward a black metal pot sitting inside. A clear plastic lid traps warmed air inside the box like a miniature greenhouse. Because dark surfaces absorb light energy as heat, food inside can reach 200°F on a bright afternoon without burning wood or electricity.",
    teach:
      "Fourth graders come prepared to discussions not just to repeat facts, but to CHECK whether a group idea really holds up! To evaluate a peer's claim thoroughly, combine TWO kinds of information: (1) a source-linked detail you marked in the assigned material, AND (2) a relevant piece of prior knowledge or real-world experience you already understand. For example, if someone proposes lining the inside of a solar oven pot with white paper instead of black metal, you can check that idea using the text ('dark surfaces absorb light energy as heat') PLUS real-world knowledge ('just like wearing a black T-shirt in July feels warmer than wearing a white shirt').",
    guided: {
      prompt:
        "In group discussion, Carlos suggests, 'Let's skip the clear plastic lid on our solar oven so even more sunlight hits the pot!' Which prepared response uses BOTH the assigned text AND prior knowledge to check Carlos's idea?",
      choices: [
        "Skipping lids saves plastic wrap for kitchen lunches.",
        "That sounds tempting, yet our reading explains the clear lid traps warm air inside like a greenhouse—just like closing car windows on a sunny day keeps heat inside instead of letting breezes carry it away.",
        "My family owns a silver toaster oven on our kitchen counter.",
      ],
      correct: 1,
      hint: "Find the answer that pulls a specific fact from 'How Solar Ovens Cook' AND pairs it with a matching real-world heat example.",
    },
    practice: {
      prompt:
        "Before science discussion, Zoe wonders if a solar oven works equally well during a cloudy, rainy afternoon. Which combination of assigned text evidence and prior knowledge checks her question accurately?",
      choices: [
        "The text states solar ovens bounce direct sunlight off foil to heat the pot on bright afternoons, and from everyday experience we know shady clouds block direct sun rays so outdoor surfaces stay cooler.",
        "Rainy afternoons are good for board games indoors, and foil is sold in rolls.",
        "Solar ovens reach 200°F, and plastic lids are transparent.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Your group is checking the idea: 'Shiny foil flaps make the oven hotter than plain brown cardboard walls.' Sort each supporting note into either the Assigned Material Detail bin or the Relevant Prior Knowledge bin.",
      pairs: [
        ["The assigned passage explains that shiny foil bounces extra sunlight toward the black pot.", "Assigned Material Detail bin"],
        ["Mirrors and shiny reflectors on bicycles bounce flashlight beams much brighter than dull paper does.", "Relevant Prior Knowledge bin"],
        ["The reading notes the pot absorbs light energy as heat without wood or electricity.", "Assigned Material Detail bin"],
        ["Sunlight bouncing off bright aluminum bleachers feels much warmer than sitting beside dark wood.", "Relevant Prior Knowledge bin"],
      ],
    },
    check: {
      prompt:
        "During discussion, a peer claims, 'Painting the cooking pot bright white will make the food cook hotter.' You check the idea using only the reply, 'White is a clean color, so maybe!' What essential Grade 4 preparation step was left out?",
      choices: [
        "Bringing colored markers to decorate the box lid",
        "Reading the paragraph three times loudly",
        "Checking the peer's idea against both the assigned text detail about dark surfaces absorbing heat and relevant prior knowledge",
      ],
      correct: 2,
    },
    reteach:
      "Picture checking a group idea like testing a bridge with two sturdy inspection tools in your hands! Left Hand = Source Check ('What exact line in our assigned reading agrees or disagrees with this idea?'). Right Hand = Real-World Check ('What everyday science or life example do I already know that backs this up?'). Using BOTH hands together—via speech, sign, text, or AAC—lets you explain clearly whether a group's idea fits or needs revising.",
    transfer: {
      setting: "History inquiry circle",
      prompt:
        "Your assigned history text notes that Pony Express riders switched to fresh horses every 10 to 15 miles so mail could cross nearly 2,000 miles in ten days. A peer guesses one horse could easily gallop the whole route alone. Which check combines source evidence and prior knowledge?",
      choices: [
        "Our text shows riders swapped horses every 10 to 15 miles across 2,000 miles, and we know from sports and animals that muscles tire quickly at full speed without rest—so one horse could not run that far nonstop.",
        "Horses eat hay and oats inside wooden barns.",
        "Ten days is shorter than one whole calendar month.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A teammate proposes using a dull black cloth instead of shiny foil on the angled outer reflector flaps of a solar oven. Which response uses BOTH a detail from 'How Solar Ovens Cook' AND relevant prior knowledge to evaluate whether that idea fits?",
      choices: [
        "Black cloth looks neat, so it will probably work great on the outer flaps.",
        "That idea does not fit: the passage shows outer walls use shiny foil to bounce sunlight toward the pot while the inner pot is dark to absorb heat—and from everyday life we know dull cloth absorbs light instead of reflecting it like a mirror.",
        "Our reading says solar ovens do not burn wood or electricity.",
      ],
      correct: 1,
      rubric: {
        what: "combines a source-linked detail from assigned material with relevant prior knowledge to check whether a group idea fits via preferred mode",
        notYet:
          "Agrees or disagrees with a group idea using guesses alone without citing the assigned material or relevant background knowledge.",
        partly:
          "Checks a group idea using either the assigned material OR prior knowledge and adds the second type after one two-tool cue.",
        yes: "Independently pairs an accurate source detail from assigned material with fitting prior knowledge to evaluate whether a group's discussion idea holds up.",
      },
    },
  },

  "ccss.ela.4.sl.1b": {
    materials:
      "4 Accessible Discussion Role Cards (Turn-Inviter, Idea-Tracker, Evidence-Checker, Summarizer), a Group Rules Agreement strip, and AAC/sign/text handoff prompts",
    stimulus:
      "Grade 4 Group Discussion Roles\n• Turn-Inviter: watches turn signals, invites quieter voices or AAC users with patient wait time, and passes the floor fairly.\n• Idea-Tracker: records key points on a shared list, board, or symbol sheet so the group does not lose ideas.\n• Evidence-Checker: asks 'Which line or fact from our source backs that up?'\n• Summarizer: recaps the group's main points clearly before a clean handoff to the next step.",
    teach:
      "In Grade 4, great group discussions go beyond waiting your turn—every teammate carries out an assigned role so the whole group works like a well-tuned crew! Whether your role is Turn-Inviter, Idea-Tracker, Evidence-Checker, or Summarizer, every job can be performed through speech, sign, typing, or AAC. Carrying out your role well means staying within our agreed turn rules, doing your specific job at the right moments, and ending with a clear handoff ('I tracked three ideas on our chart—ready for our Summarizer next!') so nobody is left wondering who goes next.",
    guided: {
      prompt:
        "You are assigned the Turn-Inviter role during a Grade 4 science group. Two teammates have already spoken twice while Maya (who uses an AAC tablet) has her turn card raised. Which action fulfills your Turn-Inviter role respectfully?",
      choices: [
        "Skip Maya's raised card so the group finishes earlier",
        "Answer for Maya by guessing what you think she wants to say",
        "Follow turn rules, invite Maya warmly ('Maya, your card is up—take all the time you need on your device'), and hold calm quiet space while she shares",
      ],
      correct: 2,
      hint: "Check the Turn-Inviter description on the Role Cards—how does a Turn-Inviter make space for every communicator?",
    },
    practice: {
      prompt:
        "As the group's Evidence-Checker during a book discussion, you hear Omar claim, 'The explorer didn't care about his crew's safety.' Which prompt carries out your specific role cleanly?",
      choices: [
        "Tell Omar to write down everyone's names on the poster header",
        "Ask calmly via voice, sign, or AAC, 'Which detail or page from chapter five supports that claim about safety?'",
        "Interrupt Omar to summarize all four chapters right away",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each group-discussion action into the assigned role bin it carries out.",
      pairs: [
        ["Jotting down '1. Add shade trees  2. Install water fountain' on the shared whiteboard", "Idea-Tracker bin"],
        ["Saying 'We agreed on two main causes of erosion—now I'll hand off to our Turn-Inviter for final questions'", "Summarizer bin"],
        ["Asking 'Where in our weather table did we see that rainfall number?'", "Evidence-Checker bin"],
        ["Spotting a classmate's quiet hand signal and passing the floor to them next", "Turn-Inviter bin"],
      ],
    },
    check: {
      prompt:
        "Devon is the Idea-Tracker for a group planning a community garden. He types three peer ideas into the shared tablet notes, checks that he captured each person's words accurately, and says, 'All three ideas are saved on our list—handing off to our Evidence-Checker to review our budget sheet.' What makes Devon's role execution strong?",
      choices: [
        "He completed his assigned tracking job accurately, respected group rules, and gave a clear handoff to the next role",
        "He took over all four roles by himself so nobody else had to contribute",
        "He wrote down only his own idea and closed the tablet without telling anyone",
      ],
      correct: 0,
    },
    reteach:
      "Think of discussion roles like players on a soccer or robotics team—each role has ONE clear job and a clean pass! Keep your Role Card face-up right beside your hand, notebook, or AAC device. Glance at it when the group pauses: Turn-Inviter checks who has not had a turn yet; Idea-Tracker records the main points; Evidence-Checker asks where the proof sits in the text; Summarizer ties the thread together. Finish your turn with a brief handoff line ('Over to our Summarizer!') so the group glides smoothly from step to step.",
    transfer: {
      setting: "Library research team huddle",
      prompt:
        "In a library research huddle on renewable energy, you are the Summarizer. Your team has just finished sharing notes on wind power and hydropower. Which move fulfills your role and includes a brief handoff?",
      choices: [
        "Start arguing about a third energy source nobody read about yet",
        "Recap clearly via voice, text, or AAC: 'Our team found that both wind turbines and river dams spin generators without burning coal—handing off to our Idea-Tracker to check our poster draft'",
        "Sit silently and wait for the teacher to summarize the group's notes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a Grade 4 group talk on protecting sea turtles, which teammate demonstrates BOTH agreed discussion rules AND an assigned role with a clean handoff?",
      choices: [
        "A Turn-Inviter who talks nonstop for five minutes and never calls on teammates",
        "An Idea-Tracker who doodles cartoons instead of noting peer points",
        "An Evidence-Checker who waits for the turn cue, asks 'Which line in our article explains how porch lights affect hatchlings?', listens carefully, and hands off to the Idea-Tracker to log the fact",
      ],
      correct: 2,
      rubric: {
        what: "follows agreed participation rules and fulfills an assigned accessible discussion role (Turn-Inviter, Idea-Tracker, Evidence-Checker, or Summarizer) with a clear handoff",
        notYet:
          "Drifts away from the assigned role, talks over peers, or ends turns without handing off to the group.",
        partly:
          "Performs the main task of the assigned role accurately and adds a brief handoff after one visual cue.",
        yes: "Consistently follows agreed discussion routines, fulfills the assigned accessible role in a preferred mode, and makes a clear handoff to teammates.",
      },
    },
  },

  "ccss.ela.4.sl.1c": {
    materials:
      "discussion transcript strips with vague spots highlighted, a Focused Follow-Up & Connected Add-On card, and an AAC, sign, or writing board",
    stimulus:
      "Focused Clarifying Question + Connected Idea Frame\n• Spot the Gap: find the exact unclear word or step in a peer's statement (e.g., 'They built it higher' -> Who? How high? Why?).\n• Focused Follow-Up Question: ask about that exact gap—not a vague 'Huh?'\n• Connected Add-On (after they answer): link directly to their answer and contribute one new, useful piece of information.",
    teach:
      "When a classmate shares an interesting point that still feels fuzzy in one spot, saying only 'What?' leaves them guessing what you missed! In Grade 4, active communicators pinpoint the exact unclear piece and ask a focused follow-up question—like 'When you said the rover stopped working in winter, was it because of cold batteries or dusty solar panels?' Once your classmate answers, you complete the exchange by adding a connected idea that moves the group forward with useful new information. Both focused questions and linked add-ons work seamlessly through voice, sign, text, or AAC.",
    guided: {
      prompt:
        "During a science talk on bird migration, Eli says, 'Some birds find their way south using special clues.' That phrase 'special clues' is vague. Which focused follow-up question pinpoints what needs explaining?",
      choices: [
        "Which exact clues do they use—like sunlight, stars, or landmarks along coastlines?",
        "Huh? Can you start the whole unit over?",
        "What is your favorite kind of bird feather?",
      ],
      correct: 0,
      hint: "Zoom right in on the vague phrase 'special clues' so Eli knows exactly what detail to clarify.",
    },
    practice: {
      prompt:
        "Eli answers your question: 'They follow coastlines and sense Earth's magnetic field like a built-in compass.' Which comment links to Eli's answer AND adds useful connected information?",
      choices: [
        "My brother got lost in a corn maze last October.",
        "That magnetic-compass ability connects to what we read about sea turtles—they also sense Earth's magnetic field to find their nesting beaches!",
        "Coastlines have sandy beaches and crashing ocean waves.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A peer says, 'Our design failed the bridge test because the middle part broke.' Sort each follow-up response into the Focused Clarifying Question bin, the Connected Useful Add-On bin, or the Vague / Unrelated Remark bin.",
      pairs: [
        ["Did the paper deck bend first, or did the tape seam pull loose in the center?", "Focused Clarifying Question bin"],
        ["What? Say it again.", "Vague / Unrelated Remark bin"],
        ["Since the tape seam pulled loose under weight, folding a double beam underneath the deck could share the load.", "Connected Useful Add-On bin"],
        ["How many pennies did the bridge hold right before the center folded?", "Focused Clarifying Question bin"],
      ],
    },
    check: {
      prompt:
        "During a history circle, Priya says, 'The town moved uphill in 1895 because of trouble by the creek.' Another classmate asks, 'Was the trouble seasonal spring flooding, or was the creek drying up?' Priya clarifies: 'Repeated spring floods damaged the flour mill twice.' Which final add-on builds most usefully on Priya's answer?",
      choices: [
        "Flour is used to bake loaves of warm sourdough bread.",
        "1895 was more than one hundred years ago.",
        "Building the new mill uphill explains why the old stone foundation still sits down in the low flood zone on our town map.",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Zoom-In & Step-Forward' rule whenever a classmate's point feels slightly blurry. First, Zoom In like a camera lens on the ONE fuzzy word ('Wait—when you said *it changed*, did you mean the water temperature or the color?'). Second, after your classmate clarifies, Step Forward by linking one fresh, helpful detail right onto their clarified answer ('Got it—since the temperature dropped five degrees, that explains why frost formed on the outside of the cup!'). Clear zooming and stepping forward keep fourth-grade talks moving upward.",
    transfer: {
      setting: "Robotics prototype review",
      prompt:
        "At robotics review, your teammate reports, 'The claw dropped the foam block during turn two.' You want to ask a focused clarifying question so the team can fix the real problem. Which question zooms in accurately?",
      choices: [
        "Did the claw open too early on the timer, or did the rubber grips slip off the foam block?",
        "Why do robots use plastic wheels?",
        "Can you just say something different?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A classmate shares in literature circle: 'I think the main character made a risky choice near the ending.' Which two-step exchange demonstrates BOTH a focused clarifying question AND a connected idea after the peer answers 'She gave away her extra compass to help the lost hiker'?",
      choices: [
        "Question: 'What?' | Connected idea: 'Compasses are round.'",
        "Question: 'How many pages long is this novel?' | Connected idea: 'I like hiking on mountain trails.'",
        "Question: 'Which exact moment near the ending seemed risky to you?' | Connected idea: 'Giving up her spare compass shows how much she changed since chapter one, when she refused to share any supplies.'",
      ],
      correct: 2,
      rubric: {
        what: "pinpoints an unclear part of a peer's statement with a focused clarifying question and contributes a connected add-on idea after receiving the answer via preferred mode",
        notYet:
          "Asks vague or off-topic questions and shares comments that do not connect to the peer's clarification.",
        partly:
          "Asks a focused clarifying question accurately and adds a connected follow-up idea after one Zoom-In & Step-Forward cue.",
        yes: "Independently asks focused clarifying questions about specific gaps in a peer's point and adds useful connected ideas via speech, sign, text, or AAC.",
      },
    },
  },

  "ccss.ela.4.sl.1d": {
    materials:
      "a Two-Box Reflection Mat (Key Ideas Our Group Shared / My Own Thinking Now), sticky-note summary strips, and an AAC, sign, or writing board",
    stimulus:
      "Discussion Wrap-Up Frame\n• Box 1 — Key Shared Ideas (at least 2): 'Our group shared two main points: first, [Peer/Group Idea 1], and second, [Peer/Group Idea 2].'\n• Box 2 — My Own Thinking: clearly separate your own view, update, or open question—e.g., 'After hearing both points, my thinking shifted because ___' OR 'I agree with Idea 1, and I still wonder ___.'",
    teach:
      "At the end of a lively Grade 4 discussion, ideas from three or four classmates can blur together unless you pause to sort them cleanly! Reviewing a discussion takes two distinct steps: first, summarize at least two key ideas the group shared in your own words; second, clearly separate YOUR OWN thinking—explaining where you agree, how your view changed because of what you heard, or what thoughtful question you still have. Separating 'what the group shared' from 'what I think now' proves you listened deeply and can reflect independently through speech, sign, text, or AAC.",
    guided: {
      prompt:
        "Your group just discussed whether the school should start a compost program. Key points raised were: (1) Composting keeps fruit peels out of landfills, and (2) Student helpers would need a daily schedule to turn the bins. Which wrap-up reviews BOTH shared ideas AND separates your own thinking?",
      choices: [
        "Composting uses worms and brown leaves in big bins.",
        "Our group noted that composting cuts landfill waste and also requires a reliable student helper schedule. Hearing that second point shifted my view—I still support composting, and now I think we should assign rotating weekly class teams first.",
        "Everyone agreed composting is fun and there are no questions left.",
      ],
      correct: 1,
      hint: "Look for a wrap-up that captures BOTH group ideas first, then clearly uses 'my view' or 'I think' to explain a personal takeaway.",
    },
    practice: {
      prompt:
        "After a book-club talk on a historical novel, Sofia says: 'Two big ideas came up today: Leo pointed out that the family left home to find work, and Maya noticed the letters kept them connected across miles. For me, Maya's point made me wonder whether people today stay connected differently with instant messages.' Which part expresses Sofia's OWN thinking?",
      choices: [
        "Leo pointed out that the family left home to find work",
        "Maya noticed the letters kept them connected across miles",
        "Wondering whether people today stay connected differently with instant messages",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "After a science discussion on backyard bird feeders, sort each wrap-up sentence into either the Summary of Group's Shared Ideas bin or the Speaker's Own Thinking / Question bin.",
      pairs: [
        ["First, our table highlighted that clean feeders help prevent bird illnesses.", "Summary of Group's Shared Ideas bin"],
        ["After hearing that, I changed my plan—I will wash our feeder every Sunday instead of monthly.", "Speaker's Own Thinking / Question bin"],
        ["Second, Omar reminded us that squirrels climb wooden posts unless there is a smooth baffle.", "Summary of Group's Shared Ideas bin"],
        ["I still have one question: which seed mix attracts goldfinches without drawing starlings?", "Speaker's Own Thinking / Question bin"],
      ],
    },
    check: {
      prompt:
        "In a math talk on solving 18 × 5, two strategies were shared: splitting 18 into 10 + 8, and halving 18 while doubling 5 (9 × 10). Malik wraps up by saying, 'I always split 18 into 10 and 8.' What part of the Grade 4 wrap-up skill is missing from Malik's statement?",
      choices: [
        "Reviewing at least two key ideas shared by the group before explaining his own preference or updated understanding",
        "Counting backward from ninety by fives",
        "Erasing every classmate's strategy from the whiteboard",
      ],
      correct: 0,
    },
    reteach:
      "Draw a simple vertical line down a scratch card or think of two separate speech bubbles! Bubble 1 is labeled 'WE SHARED'—drop at least two main ideas you heard around the table into Bubble 1 ('We talked about A and B'). Bubble 2 is labeled 'MY THINKING NOW'—drop your own reaction, changed opinion, or remaining question into Bubble 2 ('Because of B, I now think...' or 'I still wonder...'). Keeping Bubble 1 and Bubble 2 clearly labeled makes your reflection thoughtful and honest in any communication mode.",
    transfer: {
      setting: "Student council debrief circle",
      prompt:
        "Student council discussed two recess ideas: painting a hopscotch mural and adding a quiet chess bench. Which debrief statement accurately summarizes both shared ideas and clearly explains your own thinking?",
      choices: [
        "Chess uses black and white squares, and chalk washes off in rain.",
        "Council members shared two strong ideas—a colorful hopscotch mural for active play and a shaded chess bench for quiet games. Personally, hearing both made me realize adding BOTH gives every kind of learner a welcoming recess choice.",
        "We should just vote right now without reviewing anyone's ideas.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your science group shared two key ideas about windmills: (1) Wind is renewable and does not create smoke, and (2) Wind speeds drop on calm days so communities need battery storage or backup power. Which wrap-up best separates the shared ideas from the speaker's own understanding?",
      choices: [
        "Our group reviewed that windmills make clean renewable power and also need storage for calm days. Based on our discussion, my own understanding grew: clean energy works best as a system with batteries, and I want to research how big those batteries get.",
        "Windmills are tall white towers that spin on windy hills when breezes blow.",
        "I thought windmills were neat before class and I still think they are neat.",
      ],
      correct: 0,
      rubric: {
        what: "summarizes at least two key ideas shared in a discussion and clearly separates and explains personal understanding, updated thinking, or a remaining question via preferred mode",
        notYet:
          "Repeats only a single personal preference without summarizing key ideas shared by peers.",
        partly:
          "Summarizes two shared ideas accurately and separates a personal takeaway or question after one Two-Box Mat prompt.",
        yes: "Accurately summarizes at least two key discussion ideas in own words and clearly distinguishes personal understanding, shift in thinking, or a connected question via preferred access.",
      },
    },
  },

  "ccss.ela.4.sl.2": {
    materials:
      "short read-aloud transcripts, a numeric chart card (Sea Otter Kelp Forest Facts), a Paraphrase vs. Quotation comparison strip, and an AAC, sign, or writing board",
    stimulus:
      "Paraphrase vs. Direct Quote Guide\n• Direct Quote: copies the speaker's or chart's exact wording inside quotation marks.\n• Paraphrase: restates the same idea and keeps the EXACT relationship among key details—using your OWN fresh words, signs, or AAC symbols!\n  Original: 'Sea otters eat hungry sea urchins; without otters, urchins chew through kelp stems and shrink the underwater forest.'\n  Strong Paraphrase: 'Because sea otters keep urchin numbers down, they protect underwater kelp forests from being eaten away.'",
    teach:
      "Paraphrasing a part of a talk, video, or data chart means translating what you took in into your OWN words, signs, or AAC symbols—without losing the true meaning or flipping how the facts connect! Look closely at the difference between a direct quote and a paraphrase: a quote repeats the exact original wording word-for-word, whereas a paraphrase rebuilds the sentence fresh while keeping cause-and-effect, numbers, and relationships 100% accurate. Be careful not to twist the relationship (like claiming kelp eats otters!) or drop the main connection.",
    guided: {
      prompt:
        "Listen to this short science clip: 'When honeybees cool an overheated hive, worker bees fan their wings rapidly near the entrance while others spread tiny droplets of water across the wax cells.' Which statement is an accurate PARAPHRASE (not a word-for-word quote)?",
      choices: [
        "'When honeybees cool an overheated hive, worker bees fan their wings rapidly near the entrance.'",
        "Honeybees leave their wax hive whenever the summer weather gets hot outside.",
        "To bring down high hive temperatures, bees work as a team—some place water drops on the wax while others beat their wings to move cool air through.",
      ],
      correct: 2,
      hint: "Find the option that uses fresh wording AND preserves BOTH cooling steps working together (water drops + wing fanning).",
    },
    practice: {
      prompt:
        "A visual bar graph and audio caption show: 'In Oak Valley, bicycle commuters grew from 120 riders in 2022 to 300 riders in 2025 after the town finished the riverside bike path.' Which paraphrase preserves the accurate relationship among the numbers and cause?",
      choices: [
        "After Oak Valley completed its riverside path, the number of people biking to work more than doubled between 2022 and 2025, rising from 120 to 300.",
        "Three hundred people built a new wooden path beside Oak Valley River in 2022.",
        "Oak Valley lost 120 bike riders after closing its riverside path in 2025.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Original audio line: 'Arctic foxes grow thick white winter coats that insulate their bodies and camouflage them against snow.' Sort each student card into the Accurate Paraphrase bin, Direct Quotation bin, or Changed Meaning bin.",
      pairs: [
        ["In winter, heavy white fur helps arctic foxes stay warm and blend smoothly into snowy surroundings.", "Accurate Paraphrase bin"],
        ["'Arctic foxes grow thick white winter coats that insulate their bodies and camouflage them against snow.'", "Direct Quotation bin"],
        ["Arctic foxes shed all their fur in winter so they can run faster in the snow.", "Changed Meaning bin"],
        ["Thick pale winter fur serves two jobs for arctic foxes: trapping body heat and hiding them on snow.", "Accurate Paraphrase bin"],
      ],
    },
    check: {
      prompt:
        "During a museum talk, the guide says: 'Although giant sequoias tower over 250 feet tall, their roots spread wide and shallow—just 6 to 12 feet deep—and intertwine with neighboring trees for stability.' Why is 'Giant sequoias stay steady despite huge height because their wide, shallow roots lock together with nearby trees' a strong paraphrase?",
      choices: [
        "Because it repeats every word in the exact same order as the museum guide",
        "Because it uses fresh wording while keeping the exact relationship between tall trunks, shallow spreading roots, and interlocking support",
        "Because it changes the root depth to 250 feet deep underground",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Look Away & Teach a Friend' trick to build an honest paraphrase! Step 1: Listen to or view the short segment (text, graph, or audio) and spot two anchor relationships—like Cause -> Effect or Before -> After. Step 2: Cover the exact sentence for a moment and explain that same link to a friend in your own everyday words, signs, or AAC phrase. Step 3: Peek back to verify two things: (a) you did NOT copy the original sentence verbatim like a quote, and (b) every fact and number still matches!",
    transfer: {
      setting: "Weather report media table",
      prompt:
        "A local weather map caption explains: 'Warm air rising off sunlit lake water collides with cold autumn winds, creating narrow bands of heavy lake-effect snow along the eastern shore.' Which option paraphrases that segment accurately in fresh words?",
      choices: [
        "'Warm air rising off sunlit lake water collides with cold autumn winds, creating narrow bands of heavy lake-effect snow.'",
        "Cold lakes freeze completely in autumn and stop wind from reaching eastern beaches.",
        "When chilly fall breezes meet warmer air lifting off the lake, focused strips of thick snow fall along the eastern coastline.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this short presentation table & audio caption: 'Reusable water refill stations installed in our school saved 4,200 single-use plastic bottles in the fall semester—nearly double the 2,150 bottles saved last spring.' Which choice accurately paraphrases the data in fresh wording rather than quoting verbatim or changing the facts?",
      choices: [
        "'Reusable water refill stations installed in our school saved 4,200 single-use plastic bottles in the fall semester.'",
        "Our school's refill stations cut plastic waste sharply—almost twice as many disposable bottles were avoided in fall (4,200) compared to the previous spring (2,150).",
        "Students threw away 4,200 reusable water bottles during the spring semester.",
      ],
      correct: 1,
      rubric: {
        what: "paraphrases a segment of read-aloud, visual, or numeric information in own words, signs, or AAC while preserving key relationships and distinguishing paraphrase from direct quotation",
        notYet:
          "Copies the original wording verbatim as a quote or alters the factual relationship among details.",
        partly:
          "Rewords part of the presentation accurately and adjusts one shifted detail or copied phrase after reviewing the Paraphrase Guide.",
        yes: "Accurately paraphrases a multimedia, visual, or spoken segment in fresh language via preferred mode, preserving key relationships and clearly distinguishing paraphrase from quotation.",
      },
    },
  },

  "ccss.ela.4.sl.4": {
    materials:
      "a Two-Bucket Report Outline (Main Idea 1 + Supporting Facts / Main Idea 2 + Supporting Facts), color-coded detail strips, and an AAC, sign, or speaking outline board",
    stimulus:
      "Organized Grade 4 Report Outline\n• Main Idea 1 (Topic Sentence): broad point about your subject.\n  - Supporting Fact A (belongs directly under Main Idea 1)\n  - Supporting Detail B (backs up Main Idea 1)\n• Main Idea 2 (Next Logical Point): clear transition to your second point.\n  - Supporting Fact C & Detail D (belong directly under Main Idea 2)\n• Audience Check: verify every detail sits under the main idea it actually supports, and share at a comfortable pace.",
    teach:
      "When fourth graders report on a topic or retell an experience with several parts, dumping ten facts in random order forces the audience to untangle your talk themselves! Organizing a Grade 4 report means sorting your strongest facts and details directly underneath the exact Main Idea each one backs up—just like filing lab notes into clearly labeled folders. For example, in a report on honeybees, facts about hexagon wax cells belong under 'How Bees Build Hives', while facts about waggle dances belong under 'How Bees Share Directions'. Checking your outline before sharing at your own steady pace ensures every listener tracks your talk effortlessly.",
    guided: {
      prompt:
        "You are organizing a report on sea otters with two main ideas:\nMain Idea 1: 'Sea otters have built-in features for cold ocean water.'\nMain Idea 2: 'Sea otters use clever tools to eat.'\nUnder which main idea does the fact 'Otters balance flat rocks on their bellies to crack open hard clam shells' belong?",
      choices: [
        "Under Main Idea 2 (clever tools for eating), because cracking clams with rocks explains how otters eat",
        "Under Main Idea 1 (cold ocean features), because clams live in cold water",
        "Outside both main ideas at the very end as an unrelated joke",
      ],
      correct: 0,
      hint: "Ask which main idea this rock-cracking detail directly proves—staying warm, or using tools to eat?",
    },
    practice: {
      prompt:
        "Maya drafted an outline for her report on the Oregon Trail, yet one detail landed in the wrong section:\nSection 1 — Packing Supplies: flour barrels, spare wagon axles, sewing kits, and crossing steep Rocky Mountain passes.\nSection 2 — Trail Challenges: muddy river crossings and summer thunderstorms.\nWhich edit organizes Maya's outline cleanly?",
      choices: [
        "Delete Section 2 so every fact sits in one giant paragraph",
        "Move 'flour barrels' into Section 2 beside thunderstorms",
        "Move 'crossing steep Rocky Mountain passes' out of Packing Supplies and place it under Section 2 (Trail Challenges)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "You are planning a report on Volcanoes with two sections: 'How Volcanoes Form' and 'How Communities Stay Safe'. Sort each detail strip into the Main Idea bin it supports.",
      pairs: [
        ["Hot melted magma rises through cracks between moving plates of Earth's crust.", "How Volcanoes Form bin"],
        ["Scientists place ground sensors on slopes to spot early tremors and warn towns.", "How Communities Stay Safe bin"],
        ["Built-up gas pressure pushes lava and ash out through a central vent.", "How Volcanoes Form bin"],
        ["Nearby towns post clear evacuation route signs and practice safety drills.", "How Communities Stay Safe bin"],
      ],
    },
    check: {
      prompt:
        "Before presenting her AAC report on Monarch Butterflies, Priya asks a partner to listen to her two-section outline for an audience check. Her partner notes, 'You mentioned milkweed leaves inside your Migration Map section—would that fit better inside your Caterpillar Food section?' What does Priya's audience check achieve?",
      choices: [
        "It adds five unrelated topics to make her talk longer",
        "It catches a misplaced detail before presenting so every fact backs the main idea right above it",
        "It replaces all her factual details with personal guesses",
      ],
      correct: 1,
    },
    reteach:
      "Picture packing two labeled suitcases for a trip: Suitcase 1 says 'Rainy Gear' and Suitcase 2 says 'Campfire Cooking.' If you accidentally toss a frying pan into 'Rainy Gear', anyone opening Suitcase 1 will look confused! Your Grade 4 report outline works identically: hold up each fact card one by one and ask, 'Which Main Idea suitcase does this card truly back up?' Once every card sits in its matching suitcase—and you check the order from start to finish—you can present at your own calm pace via voice, sign, or AAC.",
    transfer: {
      setting: "School science-fair showcase",
      prompt:
        "At the science fair, you are sharing your wind-turbine project under two headings: 'Our Blade Design' and 'Test Results'. Which placement puts your strongest details under the right headings?",
      choices: [
        "Under 'Our Blade Design': angled three stiff balsa blades at 25 degrees | Under 'Test Results': lifted 14 metal washers in steady fan breeze—six more than our flat blades",
        "Under 'Our Blade Design': lifted 14 metal washers | Under 'Test Results': balsa wood comes from tall trees",
        "Mix blade angles, washer counts, and lunch plans together without headings",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three outlines for a Grade 4 report on 'Why Public Parks Matter'. Which outline groups strong, relevant supporting details directly underneath clear main ideas?",
      choices: [
        "Main Idea 1: Parks help people stay active (detail: squirrels eat acorns). Main Idea 2: Parks support wildlife (detail: soccer fields have painted white lines).",
        "Main Idea 1: Parks support community health and play (details: paved walking loops, accessible swings, and shaded picnic areas). Main Idea 2: Parks protect local nature (details: native flower beds for pollinators and rain gardens that filter storm water).",
        "One list with no main ideas: swings, grass, rain, acorns, picnic benches, clouds.",
      ],
      correct: 1,
      rubric: {
        what: "organizes a report or retell into logical main ideas with strongest relevant facts placed directly underneath each point, verified via outline or audience check",
        notYet:
          "Lists facts in scrambled order or places details under main ideas they do not support.",
        partly:
          "Groups most details under matching main ideas and moves one misplaced detail after an outline or partner check.",
        yes: "Organizes main ideas logically with strong supporting facts grouped cleanly under each point and verifies sequence for clear own-pace sharing via preferred mode.",
      },
    },
  },

  "ccss.ela.4.sl.5": {
    materials:
      "a Presentation Media Planner (Main Idea / Selected Audio or Visual / Exact Placement Point / Why It Strengthens), modeled audio clip cards (whale song, thunderstorm, colonial fife), and diagram/map cards",
    stimulus:
      "Purposeful Media Check (Audio & Visuals)\nAdd an audio clip or visual display ONLY when it genuinely strengthens your main idea or theme!\n1. Match the Purpose: choose media that proves, shows, or lets the audience hear something words alone cannot convey as vividly.\n2. Place It Right: insert it at the EXACT moment in your talk where you explain that point.\n3. Explain the Link: tell your audience what to notice in the sound or visual.",
    teach:
      "Adding audio recordings or visual displays to a Grade 4 presentation can turn a good talk into an unforgettable one—as long as every piece earns its spot! Imagine presenting on humpback whales: playing a ten-second accessible recording (with visual caption or waveform!) of real humpback songs right when you explain how whales communicate across ocean miles lets your audience experience your main idea directly. Dropping in flashy animations or unrelated sound effects just for giggles distracts listeners away from your theme. Always pick media with a clear purpose, place it at the matching slide or cue point, and explain how it reinforces your main idea.",
    guided: {
      prompt:
        "You are presenting on how sound waves travel differently through water than air, focusing on humpback whale communication. Which multimedia element strengthens your main idea AND lands at the right moment?",
      choices: [
        "Playing loud circus trumpet music during your title slide to wake everyone up",
        "Playing a brief captioned audio clip of humpback whale calls right when explaining how low tones travel miles underwater, paired with a range diagram",
        "Showing a slideshow of twenty random ocean fish while reading your conclusion",
      ],
      correct: 1,
      hint: "Look for the audio or visual option that directly demonstrates your exact main idea at the matching point in your presentation.",
    },
    practice: {
      prompt:
        "During a Grade 4 presentation on the theme 'Small everyday habits add up to big conservation impact', Leo wants to add ONE visual display to his second slide about cafeteria food waste. Which visual best strengthens his theme?",
      choices: [
        "A clean before-and-after bar graph showing weekly lunch waste dropping from 48 pounds to 19 pounds after the school added share tables and compost bins",
        "A giant animated clip-art pizza spinning across the screen behind tiny text",
        "A blank photograph of an empty hallway taken after school hours",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each media addition into either the Strengthens the Main Idea bin or the Distracts from the Presentation bin.",
      pairs: [
        ["Labeled cross-section diagram of a beaver dam shown while explaining underwater lodge entrances", "Strengthens the Main Idea bin"],
        ["Bouncing rainbow cartoons added to every corner of a serious history timeline", "Distracts from the Presentation bin"],
        ["Captioned 8-second recording of a wooden loom clacking, played while explaining colonial cloth making", "Strengthens the Main Idea bin"],
        ["Loud siren sound effect played between every single bullet point on a poetry talk", "Distracts from the Presentation bin"],
      ],
    },
    check: {
      prompt:
        "Amira adds an accessible captioned audio clip of a red-tailed hawk's cry to her bird-of-prey report. Instead of placing it at the very end after her conclusion, she inserts it right beside her slide on 'How Hawks Defend Territory' and tells listeners what shrill call to listen for. Why is Amira's placement effective?",
      choices: [
        "Because playing audio only at the end makes files disappear",
        "Because slides cannot show both words and audio icons on the same screen",
        "Because placing the clip right beside the matching point—and guiding listeners on what to notice—directly reinforces that main idea",
      ],
      correct: 2,
    },
    reteach:
      "Ask every photo, chart, or sound clip to pass the 'Job Interview Test' before hiring it for your presentation! Question 1: 'What specific main idea or theme in my talk do you make clearer?' Question 2: 'Which exact moment in my talk is your cue to appear?' Question 3: 'Can everyone in my audience access you (like adding captions/visual cues to audio, or alt labels to visuals)?' If a clip passes all three interview questions, hire it—if it is just noisy decoration, leave it out!",
    transfer: {
      setting: "Heritage night family showcase",
      prompt:
        "For Heritage Night, you are sharing a presentation on traditional origami crane folding symbolizing hope and peace. Which media addition best strengthens your main idea at the right moment?",
      choices: [
        "Play unrelated pop songs loudly while talking over them",
        "Display a step-by-step labeled folding photo sequence right when explaining how a single flat square transforms into a crane, plus a calm photo of a community crane garland",
        "Paste clip art of airplanes on every slide because both cranes and planes fly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You are giving a Grade 4 presentation on how earthquakes reshape landforms. Which plan shows purposeful media selection, accurate placement, AND a clear explanation of how it reinforces the main idea?",
      choices: [
        "Add dramatic monster roar sound effects on slide one because earthquakes sound scary",
        "Put a random world map on the final slide without mentioning which continent it shows",
        "Insert a labeled before-and-after fault-line photo right on the 'Shifting Ground' slide and explain how the offset fence line proves two earth plates slid sideways",
      ],
      correct: 2,
      rubric: {
        what: "selects or creates an accessible audio or visual element, places it at the matching point in a presentation, and explains how it reinforces a main idea or theme",
        notYet:
          "Adds decorative or unrelated visuals/audio or places media without linking it to a presentation point.",
        partly:
          "Chooses a relevant visual or audio element and identifies its exact placement and link after one Job Interview prompt.",
        yes: "Purposefully selects accessible audio or visual elements, inserts them at exact matching moments, and clearly explains how each reinforces the main idea or theme.",
      },
    },
  },

  "ccss.ela.4.sl.6": {
    materials:
      "a Register & Audience Matching Chart (Informal Everyday Talk vs. Formal School/Presentation Register), audience scenario cards, and an AAC, sign, or writing board",
    stimulus:
      "Matching Your Language Register to the Audience\n• Informal / Everyday Talk & Home Dialects: warm, lively, and completely valid for chatting with friends at recess, family at home, or casual team games ('Whoa, that rover totally aced the ramp!').\n• Formal Academic / Presentation English: clear, complete, and structured for principal meetings, science-fair judges, guest Q&A, or written/spoken reports ('Our rover climbed the 20-degree ramp smoothly on its first trial.').\nImportant truth: Home dialects and informal styles are NEVER 'wrong'—skilled communicators simply shift registers like picking outfits for different occasions!",
    teach:
      "Skilled fourth-grade communicators can express the EXACT same smart idea in more than one register depending on who is listening and what the task calls for! Talking casually with friends at lunch or using your family's home dialect is warm, expressive, and completely valid—never an error. At the same time, certain school or community tasks—such as presenting to science-fair judges, interviewing a museum curator, or pitching a library request to the principal—call for formal English with complete sentences and precise terms. Knowing how to switch smoothly between informal talk and formal register (via speech, sign, text, or AAC) gives you total flexibility in every room you enter.",
    guided: {
      prompt:
        "You just tested your class's solar oven and told your best friend casually, 'Dude, that foil box totally cooked the nachos super quick!' Now a visiting school board member asks about your experiment. Which formal version shares the exact same idea for this audience?",
      choices: [
        "Hey dude, the shiny foil box totally cooked nachos super quick!",
        "Nachos! Foil box! Super quick!",
        "Our foil-lined solar oven reflected enough sunlight to melt the cheese on our nachos efficiently during the afternoon test.",
      ],
      correct: 2,
      hint: "Keep the same proud science idea, and shift from casual friend slang to complete, precise presentation wording.",
    },
    practice: {
      prompt:
        "Compare two moments in your school day:\nMoment A: Chatting with your close friend at recess about a comic book twist.\nMoment B: Introducing a visiting author to the entire fourth grade at an assembly.\nWhich register pairing matches each setting appropriately?",
      choices: [
        "Moment A requires stiff formal speech, and Moment B calls for casual recess slang",
        "Moment A fits warm informal everyday talk, and Moment B calls for clear formal presentation English",
        "Both Moment A and Moment B forbid using friendly informal language anywhere at school",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each communication situation into either the Formal School/Presentation Register Fits Best bin or the Informal Everyday Talk Fits Fine bin.",
      pairs: [
        ["Presenting a community-garden proposal to the school principal", "Formal School/Presentation Register Fits Best bin"],
        ["Cheering with teammates while trading snacks after a weekend game", "Informal Everyday Talk Fits Fine bin"],
        ["Asking a visiting museum curator a prepared Q&A question during an assembly", "Formal School/Presentation Register Fits Best bin"],
        ["Laughing with a sibling while building a blanket fort at home", "Informal Everyday Talk Fits Fine bin"],
      ],
    },
    check: {
      prompt:
        "During a language lesson, Maya says, 'When I talk at home with my grandma, we use our family's dialect, and when I give my social studies report, I switch to formal school English.' Which statement accurately describes Maya's communication skill?",
      choices: [
        "Maya is demonstrating flexible register-shifting—honoring her valid home dialect while smoothly using formal English when a school task calls for it",
        "Maya's home dialect is a speech mistake that she must stop using with her grandma",
        "Maya should only ever speak in formal report language even when joking with friends",
      ],
      correct: 0,
    },
    reteach:
      "Think of language registers like choosing clothes from your closet: cozy sneakers and a hoodie are AWESOME for playing at the park, while rain boots fit a muddy trail and a neat shirt fits picture day—none of those outfits is 'bad'! Informal talk and home dialects belong proudly with friends, family, and casual play. When a school task calls for formal register—like speaking to a guest speaker or giving a graded report—put on your 'Presentation Jacket': use complete sentences, clear topic words, and polite greetings via voice, sign, text, or AAC.",
    transfer: {
      setting: "Principal's office student proposal",
      prompt:
        "With classmates, you brainstormed informally: 'We gotta get more comic books in the library cuz everybody grabs 'em right away.' Now you are presenting that exact request to the principal via speech or AAC. Which formal version conveys your idea cleanly?",
      choices: [
        "Hey, we gotta grab way more comic books cuz kids take 'em super fast!",
        "Comic books! Library! More please!",
        "We would like to request additional graphic novels for our school library because our current shelves empty quickly and many students enjoy reading them.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your friend texted informally about your class's stream cleanup: 'Whoa, we pulled a ton of junk outta Willow Creek today!' Now you are reporting that same achievement at the town park board meeting. Which formal version expresses the same idea clearly for that setting?",
      choices: [
        "During today's fourth-grade service project, our class collected and removed several bags of litter from Willow Creek to help protect local wildlife.",
        "We pulled a ton of junk outta Willow Creek today, and informal talk should never be used anywhere.",
        "Willow Creek had lots of stuff in it, yeah, tons of junk we grabbed.",
      ],
      correct: 0,
      rubric: {
        what: "matches formal and informal registers to fitting settings and adapts an idea into formal English when the task asks for it via preferred mode, without treating dialect or informal speech as an error",
        notYet:
          "Uses casual slang in formal presentation tasks or labels home dialects and informal language as incorrect.",
        partly:
          "Matches settings to formal vs. informal register accurately and revises an informal sentence into formal English after one Presentation Jacket cue.",
        yes: "Accurately distinguishes formal and informal settings, adapts ideas smoothly into formal English via preferred mode when called for, and respects home dialects as valid.",
      },
    },
  },
};
