/**
 * World languages, PreK — Fall 2026 (K12-5, Lingua).
 *
 * The Hello Song: a daily arrival routine in the program's target language.
 * Spanish is the worked example throughout because it is the only target
 * language with authored content in the registry today; every prompt says
 * "target language" so a program that offers another language substitutes
 * its own words. Three pre-novice EXPOSURE skills from
 * `k12w5-prek-world-languages`:
 *   1. aivo.world-languages.prek.orient-to-target-song — turn toward,
 *      settle or move along when the target-language song starts;
 *   2. aivo.world-languages.prek.respond-target-greeting — answer the
 *      target-language greeting with a wave, look, sign, sound or button;
 *   3. aivo.world-languages.prek.hand-over-named-object — hand over or reach
 *      for a toy when its target-language word is said with the toy shown.
 *
 * No proficiency level is claimed; pronunciation is never judged; a
 * learner's home language is never assumed from nationality or name, and
 * where the target language IS the home language these exposure objectives
 * are not used as evidence of learning it.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack } from "./prek-shared.js";

const orientSong = "aivo.world-languages.prek.orient-to-target-song";
const greeting = "aivo.world-languages.prek.respond-target-greeting";
const handOver = "aivo.world-languages.prek.hand-over-named-object";
const CTX = "hello-song";

const assets: Asset[] = [
  labeledCards("song-card", [{ label: "Hello song", fill: "#fff3b0" }, { label: "(Spanish example: Hola, hola)", fill: "#eef4f1" }], "The Hello Song card with a music note; the Spanish example line 'Hola, hola' beneath it."),
  labeledCards("greeting-ways", [{ label: "Wave", fill: "#eef4f1" }, { label: "Look", fill: "#eef4f1" }, { label: "Hola button", fill: "#d4edda" }], "Three ways to answer the greeting: a wave, a look toward the greeter, and a button recorded with the target-language hello."),
  labeledCards("toys", [{ label: "Ball · pelota", fill: "#e05252" }, { label: "Cup · taza", fill: "#cfe3f5" }, { label: "Bear · oso", fill: "#e9d2b4" }], "Three familiar toys with their target-language word shown as the Spanish example: ball (pelota), cup (taza), bear (oso)."),
  labeledCards("two-languages", [{ label: "ball", fill: "#eef4f1" }, { label: "pelota", fill: "#d4edda" }], "One object, two words: 'ball' in the classroom language and 'pelota' in the Spanish example."),
];

const activities: Activity[] = [
  play({
    id: "wl-prek-orient", title: "The hello song",
    skillId: orientSong, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["song-card"],
    prompt: "Adult: at arrival, start the Hello Song in the target language (Spanish example: 'Hola, hola, ¿cómo estás?'). 'Every morning we sing hello in another language.' Today you only watch: does the child turn toward or move with the song, answer the target-language hello in any way, and hand over a toy when its target-language word is said with it shown? Record independent, prompted, partner-assisted or not observed. This is exposure; no language level is claimed.",
  }, [
    "Adult: start the Hello Song. Today we only watch.",
    "Adult: 'Hola!' Song on.",
    "Adult: song on where the child can see the source; nothing to answer yet.",
    "Start the song on a speaker within view and wave. Record engagement only.",
  ], CTX),

  // ── orient to the target-language song ──
  play({
    id: "wl-prek-song-instruction", title: "Here comes our song",
    skillId: orientSong, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["song-card"],
    prompt: "Adult: hold up the song card, then start the song. Turn your whole body toward the speaker, sway and do the two gestures (wave on 'hola', hands open on '¿cómo estás?'). 'When our song starts, we turn to it and move with it.' Stop the song; start it again; turn again.",
  }, [
    "Adult: card, song, turn to the speaker, sway, gestures. Stop, start, turn again.",
    "Adult: 'Our song!' Turn. Sway.",
    "Adult: turn and sway in an exaggerated way; the speaker's light shows when the song plays.",
    "Start the song on a lit speaker and turn toward it with the gestures. Let the learner watch, move or pass.",
  ], CTX),
  play({
    id: "wl-prek-song-guided", title: "Turn to the song",
    skillId: orientSong, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["song-card"],
    prompt: "Adult: start the song and wait. If the child does not orient, begin the gestures yourself and record prompted. Then ask 'What do we do when the song starts?'",
    choices: choices(["Turn and move", "Hide", "Go to the sink"], 0),
  }, [
    "Adult: song on. Wait. Gestures only if needed.",
    "Adult: song. Wait.",
    "Adult: lit speaker; a gaze shift, settle or sway counts.",
    "Start the song and wait for a turn, settle or sway. Record the level before gesturing.",
  ], CTX),
  play({
    id: "wl-prek-song-independent", title: "Three mornings of song",
    skillId: orientSong, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["song-card"],
    prompt: "Adult: on three mornings, start the song with no gestures and wait. Record independent when an orienting response (turn, settle, sway, vocalize) comes on two of three starts with the music alone. Hearing access noted.",
    choices: choices(["Oriented on two or three mornings", "Only after my gestures", "No response yet"], 0),
  }, [
    "Adult: song on, no gestures. Wait. Three mornings.",
    "Adult: song. Wait.",
    "Adult: lit speaker each morning; any orienting response counts.",
    "Three mornings; song on the lit speaker; record each level.",
  ], CTX),
  play({
    id: "wl-prek-song-independent-choice", title: "Is that our song?",
    skillId: orientSong, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["song-card"],
    prompt: "Adult: play a few seconds of the Hello Song, then a few seconds of a different familiar tune. 'Which one is our hello song?' Play each again and wait for a point or look toward the card or the speaker.",
    choices: choices(["The hello song", "The other tune"], 0),
  }, [
    "Adult: hello song, then another tune. 'Which is ours?' Play again. Wait.",
    "Adult: 'Our song? Which?'",
    "Adult: two cards in fixed places; a look during the hello song counts.",
    "Play each clip while holding its card; wait for a gaze toward a card. Record the level.",
  ], CTX),
  play({
    id: "wl-prek-song-formative", title: "Turned to the song alone?",
    skillId: orientSong, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["song-card"],
    prompt: "Adult: song on, no gestures. An orienting response alone means the greeting comes next. Needing your gestures means more daily song exposure. Record the observation level; this records exposure engagement, not comprehension.",
    choices: choices(["Oriented with the music alone", "After my gestures", "Not today"], 0),
    rubric: observationRubric(
      ["orients to the target-language song", "Turns toward, settles or moves with the song on two of three starts, music alone", "After the adult begins the gestures."],
      ["starts", "Song starts met with an orienting response.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: song on. Wait.",
    "Adult: song.",
    "Adult: lit speaker; wait.",
    "Song on the lit speaker; wait; record the level.",
  ], CTX),
  play({
    id: "wl-prek-song-reteach", title: "Song with a shaker",
    skillId: orientSong, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["song-card"],
    prompt: "Adult: if the song alone does not pull attention, give the child something that moves with it. A shaker in the hand, and the adult shakes their own on every 'hola'. The shaker gives the song a feel. Then the shaker goes away and the song stays.",
  }, [
    "Adult: shaker in hand; shake yours on every 'hola'. Later, no shaker.",
    "Adult: 'Hola!' Shake.",
    "Adult: shaker in the child's hand or on the tray; your shaking shows the beat.",
    "Place a shaker in reach and shake yours on the greeting line. Record engagement.",
  ], CTX),
  play({
    id: "wl-prek-song-transfer", title: "The song in the car",
    skillId: orientSong, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-car-song"],
    assetRefs: ["song-card"],
    prompt: "Adult, at home: play the Hello Song in the car or kitchen and watch for a turn, settle or sway.",
    choices: choices(["Oriented to the song", "No response"], 0),
  }, [
    "Adult: song on. Watch.",
    "Adult: song.",
    "Adult: any orienting response counts.",
    "Song on; watch; record the level.",
  ], CTX),
  play({
    id: "wl-prek-song-summative", title: "A week of hello songs",
    skillId: orientSong, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["song-card"],
    prompt: "Adult: five mornings, song on with no gestures. An orienting response on four of five is the skill demonstrated (exposure engagement only). Record the observation level for the set.",
    choices: choices(["Four or five mornings alone", "Two or three", "Only after gestures"], 0),
    rubric: observationRubric(
      ["orients to the song across a week", "Orienting response on four or five of five mornings, music alone", "After the adult gestures."],
      ["mornings", "Mornings with an orienting response.", "Fewer than two.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: five mornings. Song. Watch.",
    "Adult: song. Five mornings.",
    "Adult: lit speaker each morning.",
    "Five mornings; record each level.",
  ], CTX),

  // ── respond to the target-language greeting ──
  play({
    id: "wl-prek-greet-instruction", title: "Hola means hello",
    skillId: greeting, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: wave to another adult: '¡Hola, Sam!' Sam waves back. Then '¡Hola!' to the button; press it: it says 'hola'. 'Hola is hello in our song's language. When someone says hola to you, you can wave, look, sign, make a sound or press. Any way is a good way.'",
  }, [
    "Adult: '¡Hola, Sam!' Sam waves back. Press the hola button. 'Any way is a good way.'",
    "Adult: '¡Hola!' Wave. Button.",
    "Adult: show wave, look and button slowly.",
    "Greet a partner with 'hola' and a wave; press the button. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "wl-prek-greet-guided", title: "Hola to you",
    skillId: greeting, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: '¡Hola, [name]!' with a wave. Wait. Model a wave with your other hand only if needed and record prompted. Then ask 'How did you say hello?'",
    choices: choices(["Wave", "Look", "Hola button"], 0),
  }, [
    "Adult: '¡Hola, [name]!' Wave. Wait.",
    "Adult: 'Hola!' Wait.",
    "Adult: button in reach; a look toward you or a press counts.",
    "Greet at eye level with the button in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "wl-prek-greet-independent", title: "Hola at the door, three mornings",
    skillId: greeting, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: greet with the same 'hola' at arrival on three mornings and wait. Record independent when a response (wave, look, sign, sound or button) comes on two of three after the greeting alone. The language of the response does not matter.",
    choices: choices(["Responded on two or three mornings", "Only after my model", "No response"], 0),
  }, [
    "Adult: 'Hola!' at the door. Wait. Three mornings.",
    "Adult: 'Hola!' Wait.",
    "Adult: button in reach each morning.",
    "Greet at eye level each morning; wait; record each level.",
  ], CTX),
  play({
    id: "wl-prek-greet-independent-match", title: "Which word is the hello?",
    skillId: greeting, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["greeting-ways", "two-languages"],
    prompt: "Adult: hold up the hola button and the pelota card. Say 'hola' and wait for the child to touch the hello one; say 'pelota' and wait for the ball card.",
    choices: [
      { id: "g-hola", label: "hola (the hello)", value: "Hola button", correct: true },
      { id: "g-pelota", label: "pelota (the ball)", value: "pelota", correct: true },
    ],
  }, [
    "Adult: 'Hola.' Which? 'Pelota.' Which?",
    "Adult: 'Hola?'",
    "Adult: both in fixed places; a look or touch is the answer.",
    "Hold both steady; say each word; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "wl-prek-greet-formative", title: "Answered hola alone?",
    skillId: greeting, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: 'hola' with a wave and wait. A response alone means the hand-over game comes next. Needing a model means more daily holas. Record the observation level.",
    choices: choices(["Responded alone", "After my model", "Not today"], 0),
    rubric: observationRubric(
      ["answers the target-language greeting", "Wave, look, sign, sound or button after the greeting alone on two of three mornings", "After the adult models a wave or taps the button."],
      ["directed", "Responses directed to the greeter.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: 'Hola!' Wait.",
    "Adult: 'Hola!'",
    "Adult: button in reach; wait.",
    "Greet at eye level; wait; record the level.",
  ], CTX),
  play({
    id: "wl-prek-greet-reteach", title: "Hola with the puppet",
    skillId: greeting, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: if a grown-up's hola is a lot, let a puppet say it. The puppet pops up: '¡Hola!' and waves a tiny hand. The puppet is smaller and funnier and easier to answer. Any response to the puppet counts; later, the grown-up says hola too.",
  }, [
    "Adult: puppet pops up. '¡Hola!' Tiny wave. Later, you say it too.",
    "Adult: puppet. 'Hola!'",
    "Adult: puppet at eye level, slow wave.",
    "Puppet pops up at eye level and waves; wait. Record engagement.",
  ], CTX),
  play({
    id: "wl-prek-greet-transfer", title: "Hola from a neighbour",
    skillId: greeting, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-neighbour-hola"],
    assetRefs: ["greeting-ways"],
    prompt: "Adult, at home: when a familiar person who speaks the target language greets the child, wait and watch for a response.",
    choices: choices(["Responded", "No response"], 0),
  }, [
    "Adult: a familiar 'hola'. Wait.",
    "Adult: 'Hola!'",
    "Adult: button in reach; wait.",
    "Wait after the greeting; record the level.",
  ], CTX),
  play({
    id: "wl-prek-greet-summative", title: "Holas across the week",
    skillId: greeting, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: the arrival 'hola' on five mornings. A directed response alone on four of five is the skill demonstrated (exposure only). Record the observation level for the set.",
    choices: choices(["Four or five mornings alone", "Two or three", "Only after models"], 0),
    rubric: observationRubric(
      ["answers the greeting across the week", "Directed response on four or five of five mornings after the greeting alone", "After the adult models."],
      ["mornings", "Mornings with a directed response.", "Fewer than two.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: five mornings. 'Hola!' Wait.",
    "Adult: 'Hola!' Five mornings.",
    "Adult: button in reach each morning.",
    "Five mornings; record each level.",
  ], CTX),

  // ── hand over the named object ──
  play({
    id: "wl-prek-hand-instruction", title: "Pelota means ball",
    skillId: handOver, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["toys"],
    prompt: "Adult: hold the ball. 'Pelota.' Roll it to another adult. 'Pelota, por favor.' Look at the ball and hold out your hand; they hand it over. 'When I say pelota and look at the ball, the ball comes to me.' Do the same with taza (cup) and oso (bear). The word is always said with the toy in view.",
  }, [
    "Adult: 'Pelota' with the ball. A grown-up hands it over on 'pelota, por favor'. Then taza, oso.",
    "Adult: 'Pelota.' Ball. 'Taza.' Cup.",
    "Adult: say each word while looking at and gesturing to the toy; the partner hands it over.",
    "Say each target-language word while touching the toy; the partner hands it over. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "wl-prek-hand-guided", title: "Pelota, por favor",
    skillId: handOver, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["toys"],
    prompt: "Adult: ball in view in front of the child. 'Pelota, por favor.' Look at the ball and hold out your hand. Wait. Say the classroom-language word too only if needed and record prompted. Then ask 'What did I ask for?'",
    choices: choices(["Ball", "Cup", "Bear"], 0),
  }, [
    "Adult: 'Pelota, por favor.' Look at the ball, hand out. Wait.",
    "Adult: 'Pelota.' Hand out.",
    "Adult: toy in reach; a reach toward it or a hand-over counts.",
    "Ball in reach; say the word, look at it, hold out your hand; wait. Record the level.",
  ], CTX),
  play({
    id: "wl-prek-hand-independent", title: "Three toys, three words",
    skillId: handOver, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["toys"],
    prompt: "Adult: with the three toys in view, ask for each in turn with the target-language word, a look and an open hand. Record independent when three of four requests get the named toy handed over or reached for, with no classroom-language word added.",
    choices: choices(["Three or four handed over alone", "After I added the other word", "Reached for a different toy"], 0),
  }, [
    "Adult: one word at a time with a look and an open hand. Wait.",
    "Adult: 'Taza.' Hand out. Wait.",
    "Adult: toys fixed; a reach toward the named toy counts.",
    "Three toys in reach; say each word with a look; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "wl-prek-hand-independent-match", title: "Match the word to the toy",
    skillId: handOver, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["toys"],
    prompt: "Adult: say each target-language word while looking at the toys and let the child place or point to the toy it names.",
    choices: [
      { id: "t-ball", label: "pelota", value: "Ball · pelota", correct: true },
      { id: "t-cup", label: "taza", value: "Cup · taza", correct: true },
      { id: "t-bear", label: "oso", value: "Bear · oso", correct: true },
    ],
  }, [
    "Adult: 'Pelota.' Which toy? Then taza, oso.",
    "Adult: 'Pelota?'",
    "Adult: the child drags or points word-then-toy.",
    "Say each word; wait for a reach toward a toy. Record each level.",
  ], CTX),
  play({
    id: "wl-prek-hand-formative", title: "Named toy handed over alone?",
    skillId: handOver, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["toys"],
    prompt: "Adult: 'Oso, por favor' with a look and an open hand. The bear handed over or reached for alone means two-word pointing comes next. Needing 'bear' added means more hand-over play. Record the observation level.",
    choices: choices(["Bear alone", "After I said 'bear' too", "A different toy"], 0),
    rubric: observationRubric(
      ["hands over or reaches for the toy named in the target language", "Named toy handed over or reached for on three of four requests with the word, look and open hand alone", "After the adult adds the classroom-language word."],
      ["requests", "Requests answered with the named toy.", "None or one of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: 'Oso, por favor.' Look. Hand out. Wait.",
    "Adult: 'Oso.' Hand out.",
    "Adult: toys fixed; wait.",
    "Say 'oso' with a look; wait for a reach; record the level.",
  ], CTX),
  play({
    id: "wl-prek-hand-reteach", title: "One toy at a time",
    skillId: handOver, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["toys"],
    prompt: "Adult: if three toys are too many, use one. Only the ball on the table. 'Pelota.' Touch it. 'Pelota.' Roll it a little. 'Pelota, por favor.' Hand out. One toy and one word for a whole snack time, then add the cup.",
  }, [
    "Adult: ball only. 'Pelota' many times, touching and rolling it. Then add the cup.",
    "Adult: 'Pelota. Pelota.'",
    "Adult: one toy, one word, repeated with touch.",
    "One toy in reach; say the word while touching it several times; hold out a hand. Record engagement.",
  ], CTX),
  play({
    id: "wl-prek-hand-transfer", title: "Taza at the kitchen table",
    skillId: handOver, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-kitchen-taza"],
    assetRefs: ["toys"],
    prompt: "Adult, at home: with the cup in view, 'Taza, por favor' and an open hand. Watch for a reach or hand-over.",
    choices: choices(["Cup handed over or reached", "A different thing"], 0),
  }, [
    "Adult: 'Taza, por favor.' Hand out. Wait.",
    "Adult: 'Taza.'",
    "Adult: cup in reach; wait.",
    "Cup in reach; say the word with a look; wait; record the level.",
  ], CTX),
  play({
    id: "wl-prek-hand-summative", title: "Six requests, three toys",
    skillId: handOver, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["toys"],
    prompt: "Adult: six requests across the session, two per toy, each with the target-language word, a look and an open hand. Five of six answered with the named toy, with no classroom-language word, is the skill demonstrated (exposure recognition only). Record the observation level for the set.",
    choices: choices(["Five or six alone", "Three or four", "Only after the other word"], 0),
    rubric: observationRubric(
      ["hands over named toys across a session", "Five or six of six requests answered with the named toy, word and look alone", "After the adult adds the classroom-language word."],
      ["answered", "Requests answered with the named toy.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six requests. Wait each time.",
    "Adult: one word. Hand out. Six times.",
    "Adult: toys fixed each time.",
    "Six requests with the toys in reach; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-prek-fall-2026",
  title: "World Languages · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-world-languages"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Hello Song routine", "a lit speaker, a hola button, a puppet, a shaker and three familiar toys"),
  assets,
  activities,
};

export const worldLanguagesPreKFall2026: ContentPack = sealPreKPack(draft, [orientSong, greeting, handOver],
  "K12-5: first PRE_K-labelled Lingua pack (pre-novice exposure; Spanish as the worked example, substitutable). The Hello Song: orient to the song, answer the greeting, hand over the named toy; no proficiency claimed, pronunciation never judged, home language never assumed.");
