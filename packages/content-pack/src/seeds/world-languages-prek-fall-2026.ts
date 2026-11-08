/**
 * World languages, PreK — Fall 2026 (K12-5 B09, Lingua).
 *
 * First PRE_K-labelled Lingua pack, on the draft `k12w5-prek-world-languages`
 * repair graph (early-childhood AND world-languages specialist review
 * pending). PRE-NOVICE EXPOSURE ONLY: this pack is language-agnostic. "The
 * target language" means whichever language the program offers for the
 * setting (see `SUPPORTED_WORLD_LANGUAGES` for what is actually authored);
 * no activity here teaches a specific word, claims any ACTFL level, judges
 * pronunciation, or assumes a learner's home language. Where a learner's
 * home language IS the target language, that is recorded as context and
 * these exposure objectives are not used as evidence of learning it.
 *
 * One play routine, the Hello Song Basket: a familiar target-language song,
 * the same target-language hello every day, and a basket of three toys the
 * adult names in the target language while looking at or gesturing to them.
 *
 *   1. aivo.world-languages.prek.orient-to-target-song — turn toward or
 *      move along when a song in another language starts;
 *   2. aivo.world-languages.prek.respond-target-greeting — wave, look, sign
 *      or press a button when greeted in another language;
 *   3. aivo.world-languages.prek.hand-over-named-object — hand over or
 *      reach for a toy when its target-language word is said with the toy
 *      in view.
 *
 * Evidence is exposure engagement, never comprehension or vocabulary.
 * Checks are observations on the PreK ladder (see prek-shared.ts). Hearing
 * access is noted. Nothing is timed.
 */
import type { Asset, ContentPack } from "../types.js";
import {
  PREK_DEFAULT_ADAPTATIONS,
  PREK_K12W5_DATE,
  PREK_ORIENTATION_TAG,
  preKAccuracyCriterion,
  preKChoices,
  preKLevelAdaptations,
  preKObservationCriterion,
  preKPlayFactory,
  sealPreKPack,
} from "./prek-shared.js";

const orientSong = "aivo.world-languages.prek.orient-to-target-song";
const greeting = "aivo.world-languages.prek.respond-target-greeting";
const namedObject = "aivo.world-languages.prek.hand-over-named-object";

const SONG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130"><rect width="240" height="130" fill="#fff"/><rect x="20" y="40" width="70" height="50" rx="8" fill="#546e7a" stroke="#263238" stroke-width="3"/><circle cx="40" cy="65" r="12" fill="#90a4ae"/><circle cx="70" cy="65" r="12" fill="#90a4ae"/><path d="M110 50 q10 -20 20 0 M120 30 q10 -20 20 0 M135 60 q10 -20 20 0" stroke="#7b1fa2" stroke-width="3" fill="none"/><circle cx="118" cy="55" r="5" fill="#7b1fa2"/><circle cx="128" cy="35" r="5" fill="#7b1fa2"/><circle cx="143" cy="65" r="5" fill="#7b1fa2"/><circle cx="195" cy="45" r="18" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="178" y="65" width="34" height="40" rx="8" fill="#e05252"/><path d="M178 75 l-14 -14 M212 75 l14 -14" stroke="#fcd7a1" stroke-width="6" stroke-linecap="round"/></svg>`;
const HELLO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130"><rect width="240" height="130" fill="#fff"/><circle cx="60" cy="45" r="22" fill="#e8c39e" stroke="#b18a63" stroke-width="2"/><rect x="38" y="70" width="44" height="50" rx="8" fill="#2e8b57"/><path d="M82 80 l20 -25" stroke="#e8c39e" stroke-width="7" stroke-linecap="round"/><ellipse cx="150" cy="40" rx="40" ry="22" fill="#fff" stroke="#333" stroke-width="2"/><path d="M125 58 l-8 14 l20 -10" fill="#fff" stroke="#333" stroke-width="2"/><path d="M130 40 q10 -8 20 0 t20 0" stroke="#7b1fa2" stroke-width="3" fill="none"/><rect x="175" y="80" width="50" height="40" rx="8" fill="#fff" stroke="#2e8b57" stroke-width="3"/><path d="M190 100 l8 8 l14 -16" stroke="#2e8b57" stroke-width="3" fill="none"/></svg>`;
const TOY_BASKET_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 130"><rect width="300" height="130" fill="#fff"/><path d="M30 70 h240 l-20 50 h-200z" fill="#d7a86e" stroke="#8d6e63" stroke-width="3"/><path d="M60 70 q90 -50 180 0" stroke="#8d6e63" stroke-width="4" fill="none"/><circle cx="90" cy="55" r="22" fill="#e05252"/><path d="M72 48 q18 12 36 0" stroke="#8a2a2a" stroke-width="3" fill="none"/><path d="M135 35 h40 l-5 38 h-30z" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><circle cx="225" cy="45" r="18" fill="#a1887f"/><circle cx="212" cy="32" r="7" fill="#8d6e63"/><circle cx="238" cy="32" r="7" fill="#8d6e63"/><circle cx="219" cy="43" r="2.5" fill="#333"/><circle cx="231" cy="43" r="2.5" fill="#333"/></svg>`;
const TWO_BUBBLES_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><circle cx="120" cy="80" r="24" fill="#e05252"/><path d="M100 72 q20 14 40 0" stroke="#8a2a2a" stroke-width="3" fill="none"/><ellipse cx="55" cy="35" rx="40" ry="22" fill="#fff" stroke="#333" stroke-width="2"/><path d="M80 52 l10 14 l-22 -8" fill="#fff" stroke="#333" stroke-width="2"/><path d="M35 35 h40" stroke="#1f4e85" stroke-width="4"/><ellipse cx="185" cy="35" rx="40" ry="22" fill="#fff" stroke="#333" stroke-width="2"/><path d="M160 52 l-10 14 l22 -8" fill="#fff" stroke="#333" stroke-width="2"/><path d="M165 35 q10 -8 20 0 t20 0" stroke="#7b1fa2" stroke-width="3" fill="none"/></svg>`;
const OPEN_HAND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><rect width="160" height="120" fill="#fff"/><path d="M40 100 v-40 q0 -10 10 -10 q10 0 10 10 v-20 q0 -10 10 -10 q10 0 10 10 v-10 q0 -10 10 -10 q10 0 10 10 v16 q0 -10 10 -10 q10 0 10 10 v44 q0 20 -20 20 h-30 q-20 0 -20 -20z" fill="#e8c39e" stroke="#b18a63" stroke-width="3"/></svg>`;

const assets: Asset[] = [
  { id: "song-player", kind: "inline_svg", src: SONG_SVG, alt: "A speaker playing music with purple notes, and a child with arms up swaying to it." },
  { id: "hello-routine", kind: "inline_svg", src: HELLO_SVG, alt: "An adult waving with a speech bubble containing a wavy line for a hello in another language, beside a button with a tick." },
  { id: "toy-basket", kind: "inline_svg", src: TOY_BASKET_SVG, alt: "A woven basket holding a red ball, a blue cup and a brown teddy." },
  { id: "two-bubbles", kind: "inline_svg", src: TWO_BUBBLES_SVG, alt: "A red ball between two speech bubbles: one with a straight line and one with a wavy line, showing two ways to say its name." },
  { id: "open-hand", kind: "inline_svg", src: OPEN_HAND_SVG, alt: "An adult's open hand held out, palm up." },
];

const play = preKPlayFactory({
  contextTag: "context:hello-song-basket",
  realObjects: "A speaker with the program's target-language song, a real basket with a large ball, a cup and a teddy too large to swallow, and an AAC hello button are on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-prek-fall-2026",
  title: "World Languages · PreK (pre-novice exposure) · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-world-languages"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult who speaks the program's target language runs the song, the hello and the toy basket with real objects while the screen mirrors them; the child answers by turning, moving, waving, handing over a toy, pointing or making any sound. Evidence is recorded on the observation ladder as exposure engagement; no word knowledge, pronunciation or proficiency level is inferred, in any language.",
      supports: ["adult-voiced target language with real objects beside the screen", "any directed response accepted; language of the response never judged"],
    },
    SUPPORTED: {
      description: "One song start, one hello or one named toy at a time, the same words every day, with the adult modeling once before each new kind of task and then waiting; the song and the hello repeat on request.",
      supports: ["same words and gestures every day; model-then-wait on every new task type", "one toy at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "A turn, a wave, a reach, pointing or one sound or word in any language is a complete answer; the adult pairs every word with the visible object and never asks for a word back.",
      supports: ["single sound, gesture or pointing answers in any language", "every word paired with the visible object or gesture"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by turning, eye gaze, reaching, handing over a toy, a wave or pressing the hello button on AAC; nothing requires speech or eye contact, and the toys stay in fixed places. Hearing access is noted and gestures carry the song and the hello when hearing is limited.",
      supports: ["eye gaze, reaching and waving recorded as answers", "AAC hello button; gestures carry every word when hearing access is limited"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator who speaks the target language runs the routine with large real objects and the screen only mirrors the mat. Settling, turning, swaying, reaching or handing over is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. This is exposure; no proficiency is inferred.",
      supports: ["large ball, cup and teddy and the song speaker laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "world-languages-prek-orient", title: "Welcome to the hello song basket",
      skillId: orientSong, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:hello-song-basket"],
      assetRefs: ["song-player", "toy-basket"],
      prompt: "A song, a hello and a basket of toys in another language. Adult: this first lesson only watches how the child already meets the target language in play, and it claims nothing about understanding. Start the familiar song, say the daily hello, and name a toy in the target language while looking at it. Watch for three things: does the child turn or move when the song starts, answer the hello in any way, and hand over or reach for the toy you named? Note hearing access and whether the target language is also a home language. Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: start the song, say the daily hello, name a toy in the target language while looking at it. Today we only watch what the child already does.",
      "Adult: song. Hello. Toy name. Watch.",
      "Adult: start the song, wave the hello, hold up a toy while naming it; let the child look, turn or reach. Nothing to answer yet.",
      "Start the song near the learner, give the hello with a wave, hold up the large ball and name it. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · notice the song in another language ──
    play({
      id: "world-languages-prek-song-instruction", title: "Our song is starting",
      skillId: orientSong, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["song-player"],
      prompt: "Adult: hold the speaker where the child can see it. Press play on the program's target-language song. Turn your whole body toward the sound: 'Our song!' Sway and do the song's gestures. When it ends, stop and smile. Say: 'When our song starts, we turn to it, we listen, we move along. Any way of joining is right.' Play it once more and let the child watch or join.",
    }, [
      "Adult: press play. Turn toward the speaker: 'our song!'. Sway, do the gestures. 'When it starts, we turn, we listen, we move.' Play again.",
      "Adult: play. Turn. 'Our song!' Sway. Again.",
      "Adult: press play, turn toward the speaker with a big movement, sway and gesture. No words needed from the child.",
      "Press play with the speaker in the learner's view, turn toward it with a big movement and sway, placing the learner's hand on the speaker to feel it if hearing is limited. The learner watches, settles, moves or passes.",
    ]),
    play({
      id: "world-languages-prek-song-guided", title: "The song starts: what can you do?",
      skillId: orientSong, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["song-player"],
      prompt: "Adult: start the song and begin the gestures. Ask: 'Our song! What can you do?' Any orienting is right: turning to the sound, settling to listen, swaying, moving or making a sound. The child does one, or taps a picture of one.",
      choices: [
        { id: "song-turn", label: "Turn to the music", correct: true },
        { id: "song-move", label: "Sway or move along", correct: true },
        { id: "song-sound", label: "Make a sound", correct: true },
      ],
    }, [
      "Adult: start the song, begin the gestures. 'Our song! What can you do?' Any turning, moving or sound counts.",
      "Adult: song. Gestures. 'Our song!'",
      "Adult: start the song and the gestures; a head turn, a gaze, a sway, a reach toward the speaker or a sound all count.",
      "Start the song and the gestures near the learner. Record any turn, settle, sway or sound before guiding.",
    ]),
    play({
      id: "world-languages-prek-song-independent", title: "The song starts on its own",
      skillId: orientSong, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["song-player"],
      prompt: "Adult: during free play, start the song without saying anything and keep your hands still. Record independent if the child turns toward the sound, settles to listen, or moves, sways or vocalizes along within their own time; prompted if you had to begin the gestures. This is exposure engagement, never comprehension.",
      choices: [
        { id: "alone-turn", label: "Turn and listen", correct: true },
        { id: "alone-move", label: "Move along", correct: true },
        { id: "alone-voice", label: "Vocalize", correct: true },
      ],
    }, [
      "Adult: start the song in free play, say nothing, hands still. Wait. Begin the gestures only if needed and record prompted.",
      "Adult: song. Still. Wait.",
      "Adult: start the song and stay still; a turn, gaze, sway or sound counts. A vibrating speaker is the alternative when hearing is limited.",
      "Start the song in free play with the speaker where it can be seen or felt and stay still. Record any orienting response before any gesture.",
    ]),
    play({
      id: "world-languages-prek-song-formative", title: "Turned to our song?",
      skillId: orientSong, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["song-player"],
      prompt: "Adult: three silent song starts across the morning. If the child orients on two of three with the music alone, the next step is joining a gesture at the repeated line. If orienting comes only once you begin the gestures, more song play with a favorite song in the target language comes next. Note hearing access. Record the observation level.",
      choices: preKChoices(["Turned, settled or moved along with the music alone", "Joined after the adult began the gestures", "Did not orient today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("orients to a target-language song", "Turns toward, settles to listen to, or moves, sways or vocalizes along with the song on two of three starts with the music alone", "Orients after the adult begins the gestures."),
          preKAccuracyCriterion("exposure-engagement", "An orienting response happens at the song start.", "No orienting response at any start.", "An orienting response at one of three starts.", "An orienting response at two or three of three starts."),
        ],
      },
    }, [
      "Adult: three silent song starts across the morning. Orient on two of three with the music alone?",
      "Adult: song, three times. Watch.",
      "Adult: three starts; turns, gazes, sways, reaches or sounds count. Note hearing access.",
      "Three song starts with the speaker in view or in reach to feel. Record any orienting response each time before gesturing. Not observed is a valid record.",
    ]),
    play({
      id: "world-languages-prek-song-reteach", title: "Feel the song first",
      skillId: orientSong, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["song-player"],
      prompt: "Adult: if the song goes unnoticed, bring it to the body. Hold the speaker gently against the child's back or lap so the beat can be felt, then move it slowly away to the side as the song plays. Add the song's gestures with the child's hands resting on yours. A song that is felt and seen becomes a song that is heard for. Then start it from across the room again.",
    }, [
      "Adult: speaker against the back or lap to feel the beat, then slowly away to the side. Gestures with hands resting on yours. Then start it from across the room.",
      "Adult: speaker on the lap. Feel. Move away. Gestures together.",
      "Adult: let the song be felt through the speaker, then moved slowly to the side; do the gestures with the child's hands on yours. The child watches, feels or moves.",
      "Rest the vibrating speaker against the learner's lap, then move it slowly to one side as the song plays, with the gestures done hand-over-hand if they allow. Record feeling, turning or moving; nothing is scored.",
    ]),
    play({
      id: "world-languages-prek-song-transfer", title: "The song in the car",
      skillId: orientSong, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:car-radio"],
      assetRefs: ["song-player"],
      prompt: "Adult, in the car or at home: play the same target-language song from a different speaker without a word. The child turns toward it, settles or sways.",
      choices: [
        { id: "car-turn", label: "Turn toward it", correct: true },
        { id: "car-sway", label: "Sway or move", correct: true },
      ],
    }, [
      "Adult: the same song in the car, no words. Wait for a turn or a sway.",
      "Adult: song in the car. Wait.",
      "Adult: play the song; a turn, gaze or sway counts.",
      "Play the same song from the car speaker and wait. Record any orienting response before helping.",
    ]),
    play({
      id: "world-languages-prek-song-summative", title: "Three song starts, three days",
      skillId: orientSong, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["song-player"],
      prompt: "Adult: one silent song start on each of three days. Record the observation level for the set; an orienting response on two of three with the music alone is the skill demonstrated. Note hearing access; this is exposure engagement and nothing more is inferred.",
      choices: [
        { id: "sum-turn", label: "Turn or settle", correct: true },
        { id: "sum-move", label: "Move or sway", correct: true },
        { id: "sum-voice", label: "Make a sound", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("orients to the song across three days", "Turns toward, settles to, or moves or vocalizes along with the song on at least two of three starts with the music alone", "Orients after the adult begins the gestures."),
          preKAccuracyCriterion("three-days", "Each start gets an orienting response in the learner's own time.", "No start gets an orienting response.", "One of three starts.", "Two or three of three starts."),
        ],
      },
    }, [
      "Adult: one silent song start a day for three days. Begin the gestures only if needed and record prompted.",
      "Adult: song. Watch. Three days.",
      "Adult: three starts across three days; turns, gazes, sways or sounds count.",
      "One song start a day with the speaker in view or in reach to feel. Record any orienting response before gesturing. Stop if the learner signals done.",
    ]),

    // ── Skill 2 · answer a hello in another language ──
    play({
      id: "world-languages-prek-hello-instruction", title: "The same hello every morning",
      skillId: greeting, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["hello-routine"],
      prompt: "Adult: at arrival, say the program's target-language hello with a wave, the same word and the same wave every day. Have a helper answer: wave back. Say the hello again; the helper nods. Again; the helper presses the AAC hello button. Say: 'When someone says hello in another language, we can wave, look, nod, make a sound or press the button. Our answer can be in any language, or no words at all.'",
    }, [
      "Adult: the daily target-language hello with a wave; a helper waves back, nods, presses the hello button. 'Any wave, look, sound or button is a hello back.'",
      "Adult: hello and wave. Helper waves. Nods. Presses.",
      "Adult: say the hello with a wave, then show each answer with a helper: wave, nod, button. No words needed from the child.",
      "Give the daily hello with a big wave to a helper, who waves back, nods, and presses the big hello button in turn. Then turn to the learner and wait. The learner watches, reaches or passes.",
    ]),
    play({
      id: "world-languages-prek-hello-guided", title: "How can you answer the hello?",
      skillId: greeting, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["hello-routine"],
      prompt: "Adult: say the target-language hello with a wave, then model a wave back. Ask: 'How can you answer?' Any way is right; the child waves, looks, makes a sound, signs or presses the button, or taps a picture of one.",
      choices: [
        { id: "hello-wave", label: "Wave", correct: true },
        { id: "hello-look", label: "Look or make a sound", correct: true },
        { id: "hello-button", label: "Press the hello button", correct: true },
      ],
    }, [
      "Adult: the hello with a wave, then model a wave back. 'How can you answer?' Any way counts.",
      "Adult: hello. Wave. 'Your hello?'",
      "Adult: say the hello with a wave, model a wave back, hold the button steady; any directed wave, look, sound or press counts.",
      "Give the hello with a wave, model a wave back, and hold the big hello button in reach. Record any directed response. Eye contact is not required.",
    ]),
    play({
      id: "world-languages-prek-hello-independent", title: "Hello at the door, in another language",
      skillId: greeting, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["hello-routine"],
      prompt: "Adult: at arrival, say the same target-language hello with the same wave and then wait in the child's own time. Record independent if the child waves, looks toward you, signs, makes a sound or presses the hello button with no model; prompted if you modelled a wave or tapped the button first. The response, not its language, is the evidence.",
      choices: [
        { id: "door-wave", label: "Wave or look", correct: true },
        { id: "door-sound", label: "Sound or sign", correct: true },
        { id: "door-button", label: "Hello button", correct: true },
      ],
    }, [
      "Adult: the daily hello with the wave. Wait. Model a wave only if needed and record prompted.",
      "Adult: hello. Wave. Wait.",
      "Adult: say the hello with the wave and wait with the button in reach; any directed wave, look, sound or press counts.",
      "Give the daily hello with the wave and wait, with the big hello button in reach. Record any directed response before modeling. Not observed is a valid record.",
    ]),
    play({
      id: "world-languages-prek-hello-independent-match", title: "Hello back, goodbye back",
      skillId: greeting, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["hello-routine"],
      prompt: "Adult: the target-language hello at arrival and the target-language goodbye at home time, each with its gesture. Say only the greeting and wait each time. The child answers each with any directed response, or matches each greeting to an answer on the screen. Record independent when both are answered with no model.",
      choices: [
        { id: "match-hello", label: "Hello (target language)", value: "Hello back: wave, look, sound or button", correct: true },
        { id: "match-bye", label: "Goodbye (target language)", value: "Bye back: wave, look, sound or button", correct: true },
      ],
    }, [
      "Adult: the hello at arrival, the goodbye at home time. Wait each time; model only if needed and record prompted.",
      "Adult: hello. Wait. Goodbye. Wait.",
      "Adult: each greeting with its gesture and the button in reach; any directed response counts.",
      "Give the hello and later the goodbye with their gestures and the big button in reach. Record any directed response each time before modeling.",
    ]),
    play({
      id: "world-languages-prek-hello-formative", title: "Did a hello come back?",
      skillId: greeting, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["hello-routine"],
      prompt: "Adult: three mornings of the same target-language hello. If a directed response comes on two of three with no model, the next step is handing over a toy named in the target language. If responses come only after a modelled wave, more hello play with a puppet comes next. Record the observation level; the language of the response is never judged.",
      choices: preKChoices(["Waved, looked, signed, sounded or pressed hello with no model", "Responded after a modelled wave", "Did not respond today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("responds to a target-language greeting", "Responds to the daily target-language hello with a wave, look, sign, sound or AAC greeting button on two of three days with no model", "Responds after the adult models a wave or taps the button."),
          preKAccuracyCriterion("directed-response", "The response is directed toward the greeter, in any form and any language.", "No response, or a response not directed at the greeter.", "A directed response after the hello is repeated.", "A directed response after one hello."),
        ],
      },
    }, [
      "Adult: three mornings, the same hello. A directed response on two of three with no model?",
      "Adult: hello. Wait. Three mornings.",
      "Adult: three hellos with the button in reach; any directed wave, look, sound or press counts.",
      "Three daily hellos with the big button in reach. Record any directed response each time before modeling. Not observed is a valid record.",
    ]),
    play({
      id: "world-languages-prek-hello-reteach", title: "Hello with the puppet",
      skillId: greeting, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["hello-routine", "toy-basket"],
      prompt: "Adult: if the hello goes unanswered, let the teddy say it. Hold the teddy up, bounce it and say the target-language hello in a playful voice, then bounce it onto the child's hands. A hello that arrives with a soft toy is easier to answer than a hello from a face. Keep the word and the wave the same; let the teddy fade out over several days.",
    }, [
      "Adult: the teddy says the hello in a playful voice and bounces onto the child's hands. Same word, same wave. Fade the teddy over days.",
      "Adult: teddy. Hello! Bounce. Again.",
      "Adult: the teddy says the hello and bounces gently toward the child. The child watches, reaches or presses the button.",
      "Hold the large teddy, give the hello with a wave and bounce it gently onto the learner's hands, with the big hello button in reach. Record watching, reaching or pressing; nothing is scored.",
    ]),
    play({
      id: "world-languages-prek-hello-transfer", title: "A family member's hello",
      skillId: greeting, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-doorway"],
      assetRefs: ["hello-routine"],
      prompt: "Adult, at home: a family member who speaks the target language gives the same hello with the same wave at the door and waits. The child waves, looks, makes a sound or presses the button. If the target language is the family's home language, record this as context, not as evidence of learning it.",
      choices: [
        { id: "family-wave", label: "Wave or look", correct: true },
        { id: "family-button", label: "Hello button", correct: true },
      ],
    }, [
      "Adult: family member gives the same hello and wave at the door. Wait. Model only if needed.",
      "Adult: hello at the door. Wait.",
      "Adult: the hello at the door with the button in reach; any directed response counts.",
      "A family member gives the hello with the wave at the door and waits, with the big button in reach. Record any directed response before helping.",
    ]),
    play({
      id: "world-languages-prek-hello-summative", title: "Hello from three people",
      skillId: greeting, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["hello-routine"],
      prompt: "Adult: the same target-language hello from three different familiar people across the day, each with the same wave and a wait. Record the observation level for the set; a directed response to two of three with no model is the skill demonstrated. The response, not its language, is the evidence.",
      choices: [
        { id: "sum-wave", label: "Wave or nod", correct: true },
        { id: "sum-look", label: "Look or sound", correct: true },
        { id: "sum-button", label: "Hello button", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("responds to the target-language hello from three people", "Responds with a directed wave, look, sign, sound or AAC greeting to at least two of three hellos with no model", "Responds after the adult models a wave or taps the button."),
          preKAccuracyCriterion("three-people", "Each hello gets a directed response in the learner's own time.", "No hello answered.", "One of three answered.", "Two or three of three answered."),
        ],
      },
    }, [
      "Adult: the same hello from three people today. Wait each time; model only if needed and record prompted.",
      "Adult: hello. Wait. Three people.",
      "Adult: three hellos with the button in reach; any directed response counts.",
      "Three hellos from familiar people with the big button in reach. Record any directed response each time before modeling. Stop if the learner signals done.",
    ]),

    // ── Skill 3 · give the toy I hear named ──
    play({
      id: "world-languages-prek-toy-instruction", title: "The ball has a name in our song's language",
      skillId: namedObject, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["toy-basket", "open-hand"],
      prompt: "Adult: take the ball from the basket. Look at it and say its target-language word while tapping it. Hold out your other hand: say the word again and have a helper put the ball in your hand. 'Thank you!' Do the same with the cup. Say: 'When I say a toy's name in our song's language and look at it, you can hand it to me or reach for it. The word always comes with the toy, so you can see what I mean.'",
    }, [
      "Adult: ball out, say its target-language word while tapping it. Hand out, say it again; a helper gives it. Then the cup. 'The word comes with the toy.'",
      "Adult: ball. Word. Tap. Hand out. Word. Given.",
      "Adult: say the word while looking at and tapping the toy, hold out your hand, have the helper give it. No words needed from the child.",
      "Hold up the large ball, say its word while tapping it, hold your hand out and have a helper place it there. Repeat with the cup. Offer the ball to the learner's hands. The learner watches, reaches or passes.",
    ]),
    play({
      id: "world-languages-prek-toy-guided", title: "Which toy did I name?",
      skillId: namedObject, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["toy-basket"],
      prompt: "Adult: the ball and the cup on the mat. Say the ball's target-language word while looking at the ball and gesturing toward it. Ask with your open hand: 'Which one?' The child hands over, reaches for or points to the ball.",
      choices: preKChoices(["Ball", "Cup"], 0),
    }, [
      "Adult: ball and cup out. Say the ball's word, look at it, gesture. Hand out. 'Which one?'",
      "Adult: word. Look. Gesture. Hand out.",
      "Adult: say the word with a look and gesture, hold your hand out; a hand-over, reach, gaze or AAC 'ball' all count.",
      "Set the large ball and cup in reach, say the ball's word while looking at it, and hold your hand out. Record the reach, gaze or hand-over before guiding.",
    ]),
    play({
      id: "world-languages-prek-toy-independent", title: "Give me the toy I name",
      skillId: namedObject, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["toy-basket", "open-hand"],
      prompt: "Adult: three toys on the mat. Say one toy's target-language word while looking at it, with your open hand out, and nothing else. Record independent if the child hands it over or reaches for it with the word plus look alone; prompted if you added the home or classroom language word. The drag on the screen is the adult's record.",
      choices: [
        { id: "give-ball", label: "Ball", value: "adult's hand", correct: true },
        { id: "give-cup", label: "Cup", value: "adult's hand", correct: true },
        { id: "give-teddy", label: "Teddy", value: "adult's hand", correct: true },
      ],
    }, [
      "Adult: three toys. Say one word with a look, hand out. Wait. Add the home-language word only if needed and record prompted.",
      "Adult: word. Look. Hand out. Wait.",
      "Adult: say the word with a look and your hand out; a hand-over, reach, gaze or pointing toy-then-hand all count.",
      "Set the three large toys in reach, say one word while looking at that toy, and hold your hand out. Record the reach, gaze or hand-over before helping; hand-under-hand is partner-assisted.",
    ]),
    play({
      id: "world-languages-prek-toy-formative", title: "Handed over the named toy?",
      skillId: namedObject, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["toy-basket"],
      prompt: "Adult: four requests across play, each a target-language word with a look at the toy and your hand out. If the child hands over or reaches for the named toy on three of four, the next step is pointing to one of two toys from the word alone. If the home-language word had to be added, more one-toy play with the same word comes next. Record the observation level; this is exposure, not a vocabulary test.",
      choices: preKChoices(["Handed over or reached for the named toy with the word and a look", "Handed over after the home-language word was added", "Did not reach today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("hands over or reaches for a toy named in the target language", "Hands over or reaches for the named toy on three of four requests made with the target-language word plus a look or gesture, with no touch", "Hands over after the adult also says the home or classroom language word."),
          preKAccuracyCriterion("named-toy", "The toy handed over or reached for is the one named.", "No hand-over or reach.", "A hand-over or reach for a different toy, or the named toy after a second saying.", "The named toy after one saying with a look."),
        ],
      },
    }, [
      "Adult: four requests, word plus look plus hand out. Named toy on three of four?",
      "Adult: word. Look. Hand. Four times.",
      "Adult: four requests; hand-overs, reaches, gazes or pointing count.",
      "Four requests with the large toys in reach. Record the reach or hand-over each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "world-languages-prek-toy-reteach", title: "One toy, one word, many times",
      skillId: namedObject, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["toy-basket", "two-bubbles"],
      prompt: "Adult: if the word does not yet lead to the toy, keep only the ball out. Roll it to the child while saying its target-language word; when it comes back, say the word again. Every roll, the same word, the toy in motion. After many rolls, hold your hand out and say the word. One toy and one word, repeated in play, lets the word settle on the toy before a second toy appears.",
    }, [
      "Adult: only the ball. Roll it and say its word every time. After many rolls, hand out and say the word.",
      "Adult: ball. Word. Roll. Word. Hand out.",
      "Adult: roll the ball back and forth saying its word each time, then hold your hand out. The child watches, rolls or reaches.",
      "Roll the large ball to the learner saying its word each time, then hold your hand out and say it once more. Record rolling, watching or reaching; nothing is scored.",
    ]),
    play({
      id: "world-languages-prek-toy-transfer", title: "Snack named in our song's language",
      skillId: namedObject, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:snack-table"],
      assetRefs: ["open-hand"],
      prompt: "Adult, at snack: two snacks on the table. Say one snack's target-language word while looking at it, hand out. The child hands it over or reaches for it; on the screen the child matches the named snack to the hand.",
      choices: [
        { id: "snack-named", label: "The snack I named", value: "Adult's hand", correct: true },
        { id: "snack-other", label: "The other snack", value: "Stays on the table", correct: true },
      ],
    }, [
      "Adult: two snacks. Say one word with a look, hand out. Wait; add the home-language word only if needed.",
      "Adult: word. Look. Hand. Wait.",
      "Adult: two snacks in fixed places; a hand-over, reach or gaze toward the named one counts.",
      "Set two snacks in reach, say one word while looking at it, hand out. Record the reach or hand-over before helping.",
    ]),
    play({
      id: "world-languages-prek-toy-summative", title: "Four toys, four words",
      skillId: namedObject, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["toy-basket", "open-hand"],
      prompt: "Adult: four requests in play, each a familiar toy's target-language word with a look and your hand out, no other words. Record the observation level for the set; three of four named toys handed over or reached for is the skill demonstrated. No claim about word knowledge beyond these practised toys is made.",
      choices: [
        { id: "sum-ball", label: "Ball", value: "adult's hand", correct: true },
        { id: "sum-cup", label: "Cup", value: "adult's hand", correct: true },
        { id: "sum-teddy", label: "Teddy", value: "adult's hand", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("answers four target-language requests for familiar toys", "Hands over or reaches for the named toy on at least three of four requests made with the word plus a look or gesture", "Hands over after the adult also says the home or classroom language word."),
          preKAccuracyCriterion("four-requests", "Each request ends with the named toy handed over or reached for.", "Fewer than two of four.", "Two of four.", "Three or four of four."),
        ],
      },
    }, [
      "Adult: four requests, word plus look plus hand out. Wait; add the home-language word only if needed and record prompted.",
      "Adult: word. Look. Hand. Four times.",
      "Adult: four requests with the toys in fixed places; hand-overs, reaches, gazes or pointing count.",
      "Four requests with the large toys in reach. Record the reach or hand-over each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const worldLanguagesPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [orientSong, greeting, namedObject],
  "K12-5 B09: first PRE_K-labelled Lingua pack, pre-novice EXPOSURE only and language-agnostic: orienting to a target-language song, answering a target-language hello and handing over a toy named in the target language, through the Hello Song Basket routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring. Claims no ACTFL level, judges no pronunciation and assumes no home language; the supported-language inventory lives in SUPPORTED_WORLD_LANGUAGES. Anchored on the draft k12w5-prek-world-languages graph; early-childhood and world-languages specialist review pending.",
);
