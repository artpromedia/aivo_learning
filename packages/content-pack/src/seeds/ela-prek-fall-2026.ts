/**
 * Reading (ELA), PreK — Fall 2026 (K12-5, Sage).
 *
 * Story Corner: one familiar board book, "Bear's Busy Day" (an original,
 * fictional eight-page read-aloud about a bear who wakes, eats, splashes
 * and sleeps), read every day for a week. Three skills from
 * `k12w5-prek-reading`:
 *   1. aivo.reading.prek.find-named-pictures — point to the named object,
 *      animal or action on a page;
 *   2. aivo.reading.prek.join-repeated-line — join the repeated line
 *      "Busy, busy Bear!" by gesture, prop, sign, sound or AAC button;
 *   3. aivo.reading.prek.clap-word-beats — clap, tap or press once per
 *      syllable of familiar names and words.
 *
 * Everything here is listening and print-awareness evidence; nothing is
 * read independently and nothing is timed. Evidence is recorded on the
 * PreK observation ladder (see prek-shared.ts).
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const findPictures = "aivo.reading.prek.find-named-pictures";
const repeatedLine = "aivo.reading.prek.join-repeated-line";
const wordBeats = "aivo.reading.prek.clap-word-beats";
const CTX = "story-corner-bears-busy-day";

const assets: Asset[] = [
  labeledCards("page-breakfast", [{ label: "Bear", fill: "#e9d2b4" }, { label: "Bowl", fill: "#cfe3f5" }, { label: "Spoon", fill: "#f5e6c8" }], "Breakfast page of Bear's Busy Day: Bear sits at a table with a bowl and a spoon."),
  labeledCards("page-pond", [{ label: "Bear", fill: "#e9d2b4" }, { label: "Duck", fill: "#f7e07a" }, { label: "Splash", fill: "#bde0fe" }], "Pond page: Bear splashes in the pond beside a yellow duck."),
  labeledCards("repeated-line", [{ label: "Busy,", fill: "#eef4f1" }, { label: "busy", fill: "#eef4f1" }, { label: "Bear!", fill: "#e9d2b4" }], "The repeated line of the book, 'Busy, busy Bear!', shown as three word cards with a paw-print button beside them."),
  sequenceStrip("beat-cards", ["Bear (1)", "Ta-ra (2)", "Ba-na-na (3)"], "Three beat cards: Bear with one dot, Tara with two dots, banana with three dots."),
  labeledCards("name-cards", [{ label: "Ta-ra", fill: "#fde7d9" }, { label: "Ma-teo", fill: "#e6eef9" }, { label: "Li", fill: "#eef4f1" }], "Three classmate name cards split into syllables: Ta-ra, Ma-teo, Li."),
];

const activities: Activity[] = [
  play({
    id: "ela-prek-orient", title: "Story Corner with Bear",
    skillId: findPictures, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["page-breakfast"],
    prompt: "Adult: hold up Bear's Busy Day and say, 'This is Bear. Every day this week we will read about Bear's busy day.' Today you are only watching what the child already does: does the child look at or point to a picture you name, join the line that repeats, and tap along with the beats in a name? Record what you see as independent, prompted, partner-assisted or not observed. Not observed describes today, not the child.",
  }, [
    "Adult: show the book and say 'This is Bear.' Turn two pages slowly. Today we only watch.",
    "Adult: 'Bear. Our book.' Show two pages.",
    "Adult: place the open book in front of the child and let them look, touch or turn a page. Nothing to answer yet.",
    "Set the board book on the mat with a soft toy bear beside it. Say Bear's name slowly and let the learner explore the book and the toy. Record engagement as observed or not observed only.",
  ], CTX),

  // ── find the named picture ──
  play({
    id: "ela-prek-find-instruction", title: "Find what I say",
    skillId: findPictures, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["page-breakfast"],
    prompt: "Adult: open to the breakfast page. 'I see Bear. I put my finger on Bear.' Touch Bear. 'I see the bowl. Finger on the bowl.' Touch the bowl. 'When I say a word, you can find it with your finger, your eyes or your pointer. Your turn is coming.'",
  }, [
    "Adult: say 'Bear' and touch Bear; say 'bowl' and touch the bowl. 'You can find pictures with your finger or your eyes.'",
    "Adult: 'Bear.' Touch. 'Bowl.' Touch.",
    "Adult: name and touch Bear, then the bowl, slowly, then rest the child's pointer card by the book.",
    "Open the book flat and touch Bear while saying 'Bear', then the bowl while saying 'bowl'. Let the learner watch, reach or pass; record only engagement.",
  ], CTX),
  play({
    id: "ela-prek-find-guided", title: "Where is the duck?",
    skillId: findPictures, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["page-pond"],
    prompt: "Adult: open to the pond page and say 'Where is the duck?' Wait. If needed, narrow the page with your hand to Bear and the duck and record prompted.",
    choices: choices(["Bear", "Duck", "Splash"], 1),
  }, [
    "Adult: 'Where is the duck?' Wait. Cover the splash with your hand only if needed.",
    "Adult: 'Duck. Where?' Wait.",
    "Adult: ask once and wait for a look, a point or a tap on the duck; choices stay in place.",
    "Lay the pond page and a toy duck beside it. Say 'duck' once and wait for a reach or gaze toward the duck on the page or the toy. Record the level before helping.",
  ], CTX),
  play({
    id: "ela-prek-find-independent", title: "Find three things on the page",
    skillId: findPictures, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["page-breakfast"],
    prompt: "Adult: on the breakfast page, name one thing at a time: 'spoon', then 'Bear', then 'bowl'. Say each word once and wait. Record independent when the child finds at least two of three with no gesture from you.",
    choices: choices(["Spoon", "Bear", "Bowl"], 0),
  }, [
    "Adult: name 'spoon', wait; 'Bear', wait; 'bowl', wait. Narrow with your hand only if needed and record prompted.",
    "Adult: 'Spoon.' Wait. 'Bear.' Wait. 'Bowl.' Wait.",
    "Adult: name each item once and wait for a look, point or tap; nothing moves.",
    "Set the breakfast page flat with a real spoon and bowl beside it. Name one at a time and wait for a reach or gaze. Record each response level.",
  ], CTX),
  play({
    id: "ela-prek-find-independent-match", title: "Match the toy to its picture",
    skillId: findPictures, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["page-pond"],
    prompt: "Adult: put a toy bear, a toy duck and a cup of water on the table. Say 'Find Bear in the book' and let the child point in the book, then hand them the toy bear to place on the picture. Repeat for duck and splash.",
    choices: [
      { id: "m-bear", label: "Toy bear", value: "Bear", correct: true },
      { id: "m-duck", label: "Toy duck", value: "Duck", correct: true },
      { id: "m-water", label: "Cup of water", value: "Splash", correct: true },
    ],
  }, [
    "Adult: 'Find Bear in the book.' Wait, then let the child set the toy bear on the picture. Same for the duck and the water.",
    "Adult: 'Bear. Find.' Toy on the picture.",
    "Adult: the child points or looks at the picture, then you or the child place the toy; placement is the answer.",
    "Lay the pond page and the three objects. Name one at a time and wait for a reach toward the picture or the object. Record the level before guiding.",
  ], CTX),
  play({
    id: "ela-prek-find-formative", title: "Did the finger land on the word I said?",
    skillId: findPictures, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["page-pond"],
    prompt: "Adult: ask 'Where is the splash?' and wait. If the child finds it with no help, next time we join the repeated line. If the child needs your hand to narrow the page, more find-the-picture play comes first. Record the observation level.",
    choices: choices(["Found the splash alone", "Found it after I narrowed the page", "Did not look today"], 0),
    rubric: observationRubric(
      ["finds the named picture on a familiar page", "Points to, looks at or touches the named picture after the word alone", "Finds it after the adult narrows the page to two pictures or repeats the word."],
      ["named-picture", "The picture found matches the word said.", "Fewer than two of four named pictures found.", "Two or three of four found.", "Four of four found."],
    ),
  }, [
    "Adult: 'Where is the splash?' Wait. Narrow only if needed.",
    "Adult: 'Splash. Where?'",
    "Adult: ask once; wait for a look or point.",
    "Say 'splash' once with the page flat and wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-find-reteach", title: "Two pictures, then the page",
    skillId: findPictures, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["page-pond"],
    prompt: "Adult: if a full page is too busy, start with two. Cover the page with a card that has two holes so only Bear and the duck show. 'Where is the duck?' When the child finds it, slide the card to show three pictures, then take the card away. Fewer pictures first, then the whole page.",
  }, [
    "Adult: use the two-hole card so only two pictures show. Ask. Then show three, then the whole page.",
    "Adult: two pictures. 'Duck?' Then three.",
    "Adult: two pictures showing, ask once, wait; add pictures slowly.",
    "Use the two-hole card over the page and a toy duck beside it. Say 'duck' and wait; uncover more only after a response or a pass. Record engagement.",
  ], CTX),
  play({
    id: "ela-prek-find-transfer", title: "Find it in the kitchen book",
    skillId: findPictures, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-kitchen-book"],
    assetRefs: ["page-breakfast"],
    prompt: "Adult, at home: open any picture book or a grocery flyer and say one word for something on the page: 'cup', 'apple', 'dog'. Wait for the child to find it with a finger or a look.",
    choices: choices(["Apple", "Cup", "Dog"], 1),
  }, [
    "Adult: one word for something on the page. Wait. Narrow with your hand only if needed.",
    "Adult: 'Cup. Where?'",
    "Adult: say the word once and wait for a look or point.",
    "Open a flyer flat beside a real cup. Say 'cup' once and wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-find-summative", title: "Find five across the book",
    skillId: findPictures, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["page-breakfast", "page-pond"],
    prompt: "Adult: across the whole book, name five pictures on five different pages, one at a time, and wait after each. Four of five found with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Spoon", "Duck", "Splash"], 1),
    rubric: observationRubric(
      ["finds named pictures across the book", "Finds at least four of five named pictures after the word alone", "Finds them after the adult narrows the page or repeats the word."],
      ["across-pages", "Named pictures found across different pages.", "Fewer than three of five found.", "Three of five found.", "Four or five of five found."],
    ),
  }, [
    "Adult: five pages, one word each, wait each time.",
    "Adult: one word per page. Wait.",
    "Adult: name once per page; wait for a look or point.",
    "Turn to five pages in turn with a matching toy beside each; say the word once and wait. Record each level; stop when the learner signals done.",
  ], CTX),

  // ── join the repeated line ──
  play({
    id: "ela-prek-line-instruction", title: "Busy, busy Bear!",
    skillId: repeatedLine, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["repeated-line"],
    prompt: "Adult: read two pages. At the end of each, say the repeated line with a big paw-pat on your knees: 'Busy, busy Bear!' Then say, 'That part comes again and again. You can join in with a pat, a sign, a sound, or your Bear button.' Press the pre-recorded button once so the child hears it.",
  }, [
    "Adult: read a page, say 'Busy, busy Bear!' with knee pats. 'You can join with a pat or your button.' Press the button once.",
    "Adult: 'Busy, busy Bear!' Pat, pat. Press the button.",
    "Adult: say the line with knee pats and press the recorded button so the child sees and hears both ways to join.",
    "Set the single-message button recorded with the line by the book. Read a page, pat your knees on the line and press the button. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "ela-prek-line-guided", title: "Your turn for the line",
    skillId: repeatedLine, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["repeated-line"],
    prompt: "Adult: read the next page and stop right before the line. Look at the child and wait. If the child pats, signs, makes a sound or presses the button, join in with them. If not, start 'Busy...' and record prompted.",
    choices: choices(["Joined the line", "Turned the page", "Pointed to Bear"], 0),
  }, [
    "Adult: stop before the line, look, wait. Start 'Busy...' only if needed.",
    "Adult: stop. Wait. 'Busy...'",
    "Adult: stop before the line and hold the button in reach; a press, a pat or a look at the button counts.",
    "Stop before the line with the button within reach. Wait. Record a press, pat, vocalization or pass before modeling.",
  ], CTX),
  play({
    id: "ela-prek-line-independent", title: "Join at every pause",
    skillId: repeatedLine, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["repeated-line"],
    prompt: "Adult: read three pages, pausing before the line each time with only an expectant look. Record independent when the child joins at two of three pauses with no cue beyond the pause.",
    choices: choices(["Joined at two or three pauses", "Joined once after I started it", "Did not join today"], 0),
  }, [
    "Adult: pause before the line three times. Just look and wait.",
    "Adult: pause. Wait. Three times.",
    "Adult: pause with the button in reach; a press, pat, sign or sound counts each time.",
    "Three pauses with the button in reach each time. Record each response level before any model.",
  ], CTX),
  play({
    id: "ela-prek-line-independent-choice", title: "Which part comes again?",
    skillId: repeatedLine, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["repeated-line"],
    prompt: "Adult: after reading, hold up two cards, the Bear-button card and a picture of the bowl, and ask 'Which one is the part we say again and again?' The child points, looks or taps.",
    choices: choices(["Busy, busy Bear!", "The bowl"], 0),
  }, [
    "Adult: two cards. 'Which one do we say again and again?' Wait.",
    "Adult: 'Again and again. Which?'",
    "Adult: hold both cards steady; a look or reach toward one is the answer.",
    "Lay the line card and the bowl card. Ask once and wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-line-formative", title: "Ready for the next book?",
    skillId: repeatedLine, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["repeated-line"],
    prompt: "Adult: on the last page, pause before the line and wait. If the child joins alone, we try a new repeated-line book next. If the child joins only after you start the line, we keep reading Bear this week. Record the observation level.",
    choices: choices(["Joined before I started", "Joined after 'Busy...'", "Needed my hands on the button"], 0),
    rubric: observationRubric(
      ["joins the repeated line at the pause", "Produces the line by speech, sign, prop, pat or button after the pause alone", "Joins after the adult starts the line or touches the button."],
      ["anticipation", "The join comes at the pause, not after the adult says the line.", "Joins only after the whole line is said.", "Joins mid-line.", "Joins at the pause."],
    ),
  }, [
    "Adult: pause on the last page. Wait.",
    "Adult: pause. Wait.",
    "Adult: pause with the button in reach.",
    "Pause with the button in reach; record the level before modeling.",
  ], CTX),
  play({
    id: "ela-prek-line-reteach", title: "Pat the line, then say it",
    skillId: repeatedLine, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["repeated-line"],
    prompt: "Adult: if the words are hard to catch, build the line from the pats first. Pat-pat-PAT on the knees with no words, three times. Then add the words to the pats: 'Bu-sy, bu-sy, BEAR!' The body learns the rhythm before the mouth learns the words. A button press on the big PAT counts too.",
  }, [
    "Adult: pat-pat-PAT with no words three times, then add the words.",
    "Adult: pat, pat, PAT. Then words.",
    "Adult: pat the rhythm on the table, then press the button on the big PAT.",
    "Pat the rhythm on the mat three times, then press the button on the last pat. Let the learner watch, pat or pass.",
  ], CTX),
  play({
    id: "ela-prek-line-transfer", title: "Join the song at home",
    skillId: repeatedLine, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bedtime-song"],
    assetRefs: ["repeated-line"],
    prompt: "Adult, at home: sing a song the child knows and stop before its repeating part. Wait. A clap, a sound, a sign or a button press counts as joining.",
    choices: choices(["Joined the repeating part", "Waited for me to sing it"], 0),
  }, [
    "Adult: stop before the repeating part of a known song. Wait.",
    "Adult: stop. Wait.",
    "Adult: stop with the button in reach.",
    "Sing, stop before the repeat, keep the button in reach. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-line-summative", title: "Bear's line, four times",
    skillId: repeatedLine, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["repeated-line"],
    prompt: "Adult: read the book through, pausing at all four repeated lines with only a look. Three of four joins with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Joined three or four times", "Joined once or twice", "Needed the line started each time"], 0),
    rubric: observationRubric(
      ["joins the repeated line across a whole reading", "Joins at three or four of the four pauses after the pause alone", "Joins after the adult starts the line."],
      ["joins", "Joins counted across the reading.", "No joins or one.", "Two joins.", "Three or four joins."],
    ),
  }, [
    "Adult: four pauses, four waits.",
    "Adult: pause. Wait. Four times.",
    "Adult: four pauses with the button in reach.",
    "Four pauses with the button in reach; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── clap the beats in words ──
  play({
    id: "ela-prek-beats-instruction", title: "Clap the beats in a name",
    skillId: wordBeats, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["beat-cards"],
    prompt: "Adult: 'Names have beats. Listen: Bear.' Clap once. 'One beat.' Hold up the Bear card with one dot. 'Ta-ra.' Clap twice, slowly. 'Two beats.' Show the two-dot card. 'Ba-na-na.' Three claps. 'Three beats.' 'You can clap, tap the drum or press the switch for each beat.'",
  }, [
    "Adult: 'Bear', one clap. 'Ta-ra', two claps. 'Ba-na-na', three claps. Show the dot cards.",
    "Adult: 'Bear.' Clap. 'Ta-ra.' Clap, clap.",
    "Adult: say each word and tap the drum once per beat, pointing to the dots on the card.",
    "Set a drum and the three beat cards on the mat. Say each word slowly and tap the drum per beat, touching a dot each time. Let the learner watch, tap or pass.",
  ], CTX),
  play({
    id: "ela-prek-beats-guided", title: "Clap your name with me",
    skillId: wordBeats, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["name-cards"],
    prompt: "Adult: say the child's name slowly in beats and clap with them, hands together if they like. Then ask 'How many beats?' and let the child tap the card with the right number of dots.",
    choices: choices(["One dot", "Two dots", "Three dots"], 1),
  }, [
    "Adult: clap the child's name together, then 'how many beats?' Point to the dot cards.",
    "Adult: clap together. 'How many?'",
    "Adult: tap the drum together, then wait for a look or tap on a dot card.",
    "Clap the name hand-over-hand once, then offer the three dot cards and wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-beats-independent", title: "Clap a friend's name",
    skillId: wordBeats, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["name-cards"],
    prompt: "Adult: say a classmate's two-beat name slowly, 'Ta-ra', and wait. Record independent when the child claps, taps or presses twice, roughly in time, after the spoken name alone.",
    choices: choices(["Two beats", "One beat", "Four beats"], 0),
  }, [
    "Adult: say 'Ta-ra' slowly. Wait. Clap along only if needed and record prompted.",
    "Adult: 'Ta-ra.' Wait.",
    "Adult: say the name once; drum taps or switch presses count.",
    "Say 'Ta-ra' slowly with the drum in reach and wait. Record the level before clapping along.",
  ], CTX),
  play({
    id: "ela-prek-beats-independent-match", title: "Match the word to its beats",
    skillId: wordBeats, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["beat-cards"],
    prompt: "Adult: say each word slowly and let the child place or drag it onto the dot card with the same number of beats.",
    choices: [
      { id: "b-bear", label: "Bear", value: "1 dot", correct: true },
      { id: "b-tara", label: "Ta-ra", value: "2 dots", correct: true },
      { id: "b-banana", label: "Ba-na-na", value: "3 dots", correct: true },
    ],
  }, [
    "Adult: say the word, clap it once together if needed, then let the child place it on a dot card.",
    "Adult: 'Bear.' Which card?",
    "Adult: say the word; the child drags or points word-then-card for you to move.",
    "Say each word slowly with the three dot cards laid out; wait for a reach toward a card. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-beats-formative", title: "How many beats in banana?",
    skillId: wordBeats, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["beat-cards"],
    prompt: "Adult: say 'ba-na-na' slowly and wait for claps. Three claps alone means rhyme games come next. Claps that run on or stop early mean more one- and two-beat names first. Record the observation level.",
    choices: choices(["Three claps alone", "Three claps with me", "Kept clapping past three"], 0),
    rubric: observationRubric(
      ["claps once per syllable of a familiar word", "One clap, tap or press per syllable after the spoken word alone", "Matches the beats when the adult claps alongside."],
      ["beat-count", "The number of claps matches the syllables.", "Claps do not relate to the syllables.", "Off by one.", "Exact match on three of four words."],
    ),
  }, [
    "Adult: 'ba-na-na.' Wait.",
    "Adult: 'ba-na-na.' Wait.",
    "Adult: say it once with the drum in reach.",
    "Say 'ba-na-na' slowly and wait with the drum in reach. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-beats-reteach", title: "Jump the beats",
    skillId: wordBeats, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["beat-cards"],
    prompt: "Adult: if clapping is hard to time, use the whole body. Put two spot markers on the floor. 'Ta-ra': step on one spot, then the other. Three spots for 'ba-na-na'. Big slow steps make the beats easy to feel. A learner who does not step can slap the table or press a switch for each spot.",
  }, [
    "Adult: step on one spot per beat. Two spots for Ta-ra, three for banana.",
    "Adult: step, step. 'Ta-ra.'",
    "Adult: step the beats yourself, then tap the table once per step for the child to copy.",
    "Place two large spot markers and step them slowly while saying 'Ta-ra'. Offer a switch for each step. Record engagement.",
  ], CTX),
  play({
    id: "ela-prek-beats-transfer", title: "Clap the snack",
    skillId: wordBeats, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-snack-words"],
    assetRefs: ["beat-cards"],
    prompt: "Adult, at snack: say the snack's name slowly, 'ap-ple', and wait for claps or taps.",
    choices: choices(["Two claps", "One clap", "Three claps"], 0),
  }, [
    "Adult: 'ap-ple.' Wait.",
    "Adult: 'ap-ple.'",
    "Adult: say it once; table taps count.",
    "Say 'ap-ple' slowly with a real apple on the table and wait. Record the level.",
  ], CTX),
  play({
    id: "ela-prek-beats-summative", title: "Four names, four beats counts",
    skillId: wordBeats, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["name-cards", "beat-cards"],
    prompt: "Adult: say four familiar names or words slowly (one, two, three and two beats) and wait after each. Three of four clapped alone with the right count is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Three or four matched alone", "One or two matched", "Matched only with my hands"], 0),
    rubric: observationRubric(
      ["claps the beats of familiar words", "Matches the syllable count on three or four of four words after the word alone", "Matches when the adult claps alongside."],
      ["matches", "Words whose beat count was matched.", "None or one.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: four words, slowly, wait after each.",
    "Adult: one word. Wait. Four times.",
    "Adult: four words with the drum in reach.",
    "Four words with the drum in reach; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "ela-prek-fall-2026",
  title: "Reading · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-reading"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Story Corner", "board book, toy bear and duck, dot cards, drum and single-message button"),
  assets,
  activities,
};

export const elaPreKFall2026: ContentPack = sealPreKPack(draft, [findPictures, repeatedLine, wordBeats],
  "K12-5: first PRE_K-labelled Sage reading pack. Story Corner with the original read-aloud Bear's Busy Day: find the named picture, join the repeated line, clap the beats in names; observation-ladder rubrics, listening evidence only.");
