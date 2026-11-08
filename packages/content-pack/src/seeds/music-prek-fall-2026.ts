/**
 * Music, PreK — Fall 2026 (K12-5 B09, Cadence).
 *
 * First PRE_K-labelled Cadence pack, on the draft `k12w5-prek-music` repair
 * graph (early-childhood specialist review pending). One play routine, the
 * Drum Circle: a hand drum, a shaker, a bell, a scarf, and a player that
 * starts and stops a familiar song.
 *
 *   1. aivo.music.prek.copy-one-move — copy one clap or one stomp right
 *      after someone shows it;
 *   2. aivo.music.prek.find-the-sound — turn toward or point to where a
 *      sound comes from;
 *   3. aivo.music.prek.move-and-freeze — move when the music plays and
 *      freeze when it stops.
 *
 * Hearing access is recorded; every listening task has a vibration or
 * visual alternative, and a learner with limited hearing is recorded "not
 * observed" on the auditory form, never "not yet". Stillness in the freeze
 * game is a game move, never a behavioural demand. Checks are observations
 * on the PreK ladder (see prek-shared.ts). Nothing is timed.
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

const copyMove = "aivo.music.prek.copy-one-move";
const findSound = "aivo.music.prek.find-the-sound";
const moveFreeze = "aivo.music.prek.move-and-freeze";

const CLAP_STOMP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 120"><rect width="260" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="115" height="100" rx="8" fill="#fff"/><rect x="135" y="10" width="115" height="100" rx="8" fill="#fff"/></g><path d="M40 70 q10 -30 25 -10 q5 -20 10 0" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><path d="M95 70 q-10 -30 -25 -10 q-5 -20 -10 0" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><path d="M60 40 l-6 -10 M75 40 l6 -10 M67 35 v-12" stroke="#333" stroke-width="2"/><path d="M165 85 h50 l-5 -22 h-30 l-15 10z" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><path d="M170 95 h45 M165 60 l-8 -12 M225 60 l8 -12" stroke="#333" stroke-width="2"/></svg>`;
const INSTRUMENTS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><ellipse cx="60" cy="45" rx="45" ry="14" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/><path d="M15 45 v40 a45 14 0 0 0 90 0 v-40" fill="#e0a800" stroke="#9a7b10" stroke-width="3"/><rect x="150" y="30" width="30" height="60" rx="12" fill="#e05252" stroke="#8a2a2a" stroke-width="3"/><rect x="160" y="88" width="10" height="20" fill="#5d4037"/><path d="M260 30 q-25 10 -25 50 h60 q0 -40 -25 -50z" fill="#4a90d9" stroke="#1f4e85" stroke-width="3"/><circle cx="270" cy="86" r="7" fill="#1f4e85"/></svg>`;
const SOUND_BEHIND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130"><rect width="240" height="130" fill="#fff"/><circle cx="90" cy="50" r="24" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="70" y="76" width="40" height="45" rx="8" fill="#4a90d9"/><circle cx="104" cy="46" r="3" fill="#333"/><path d="M110 40 q20 -20 40 0" stroke="#333" stroke-width="3" fill="none"/><path d="M160 60 q-15 8 -15 30 h36 q0 -22 -15 -30z" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><path d="M200 70 q8 10 0 20 M212 62 q14 18 0 36" stroke="#333" stroke-width="2" fill="none"/></svg>`;
const PLAY_FREEZE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 120"><rect width="230" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#e8f5e9"/><rect x="120" y="10" width="100" height="100" rx="8" fill="#ffebee"/></g><path d="M45 35 l35 25 l-35 25z" fill="#2e8b57"/><path d="M30 75 q10 -8 20 0 t20 0 t20 0" stroke="#2e8b57" stroke-width="2" fill="none"/><rect x="150" y="35" width="14" height="50" rx="3" fill="#d9534f"/><rect x="176" y="35" width="14" height="50" rx="3" fill="#d9534f"/></svg>`;
const SCARF_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#fff"/><path d="M20 70 q40 -60 80 -20 q40 40 80 -10 l-10 30 q-40 40 -80 0 q-40 -30 -70 0z" fill="#ce93d8" stroke="#7b1fa2" stroke-width="2" opacity="0.9"/></svg>`;

const assets: Asset[] = [
  { id: "clap-stomp-cards", kind: "inline_svg", src: CLAP_STOMP_SVG, alt: "Two picture cards: two hands coming together for a clap, and a foot stamping down." },
  { id: "drum-shaker-bell", kind: "inline_svg", src: INSTRUMENTS_SVG, alt: "A yellow hand drum, a red shaker and a blue bell in a row." },
  { id: "sound-behind", kind: "inline_svg", src: SOUND_BEHIND_SVG, alt: "A child turning their head toward a bell ringing behind them, with sound lines coming from the bell." },
  { id: "play-freeze-cards", kind: "inline_svg", src: PLAY_FREEZE_SVG, alt: "Two cards: a green play triangle with a wavy music line, and a red pause sign for freeze." },
  { id: "scarf", kind: "inline_svg", src: SCARF_SVG, alt: "A floaty purple scarf in a wave shape." },
];

const play = preKPlayFactory({
  contextTag: "context:drum-circle",
  realObjects: "A real hand drum, a large shaker, a wrist bell, a floaty scarf and a vibrating or lighted sound source for learners with limited hearing are on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "music-prek-fall-2026",
  title: "Music · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-music"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult leads the drum circle with real instruments while the screen mirrors the cards; the child answers by clapping, turning, moving, freezing, pointing or saying a word. Evidence is recorded on the observation ladder as what the adult saw in play; hearing access is noted on every listening item.",
      supports: ["adult-led circle with real instruments beside the screen", "any body part the child can move counts as the move"],
    },
    SUPPORTED: {
      description: "One action, one sound or one start-stop at a time, with the adult modeling once before each new kind of task and then waiting; models and sounds can be repeated on request.",
      supports: ["model-then-wait on every new task type", "one sound or action at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Doing the move, turning toward a sound, pointing or saying one word ('clap', 'bell', 'stop') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word, movement or pointing answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by doing the move, turning the head or eyes, pointing, a switch press or AAC; nothing requires speech, and a vibrating or lighted sound source replaces the auditory form when hearing access is limited.",
      supports: ["head turns, eye gaze and reaching recorded as answers", "vibrating or lighted sound source as the alternative form; AAC buttons for clap, stomp, move and freeze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator leads the circle with a large drum, a wrist bell, a scarf and a vibrating sound source; the screen only mirrors the mat. Any movement of any body part, a head turn or a gaze is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["large instruments, scarf and vibrating source laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "music-prek-orient", title: "Welcome to the drum circle",
      skillId: copyMove, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:drum-circle"],
      assetRefs: ["drum-shaker-bell", "scarf"],
      prompt: "Drums, a shaker, a bell and a scarf for our circle. Adult: this first lesson only watches what the child already does with music. Set out the instruments and start a familiar song. Watch for three things: does the child copy one clap or stomp right after you, turn toward a sound you make out of view, and move with the music and stop when it stops? Note hearing access. Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the drum, shaker, bell and scarf and start a song. Today we only watch what the child already does with music.",
      "Adult: 'Drum. Shaker. Bell. Music!' Set out and watch.",
      "Adult: place the instruments and the scarf within reach, start a song and let the child look, reach, shake or move. Nothing to answer yet.",
      "Set the large instruments and the scarf on the mat, start a familiar song and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · copy one clap ──
    play({
      id: "music-prek-copy-instruction", title: "One clap, your clap",
      skillId: copyMove, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["clap-stomp-cards"],
      prompt: "Adult: sit facing the child. Hold your hands apart, then clap once, big and slow: 'Clap!' Freeze your hands together. Say: 'One clap. Now I copy myself: clap!' Do it again. Then one stomp: 'Stomp!' Say: 'When a friend does one move, we do one move back, right away. A tap on the tray or a press on the switch is a move too.'",
    }, [
      "Adult: one big slow clap, 'clap!'. Again. One stomp, 'stomp!'. 'One move, one move back. A tap or a press counts.'",
      "Adult: clap. 'Clap!' Stomp. 'Stomp!'",
      "Adult: clap once slowly and freeze, then stomp once, pointing to each card after. No words needed from the child.",
      "Clap once slowly in the learner's view, then tap once on the tray so it can be felt, then stomp once. Offer your hands for the learner's to rest on during a second round. The learner watches, feels or passes.",
    ]),
    play({
      id: "music-prek-copy-guided", title: "Clap or stomp: what did I do?",
      skillId: copyMove, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["clap-stomp-cards"],
      prompt: "Adult: clap once and hold your hands together. Ask: 'What did I do? Do it back, or show me the card.' The child claps once, taps the tray once or points to the clap card.",
      choices: preKChoices(["One clap", "One stomp"], 0),
    }, [
      "Adult: one clap, hands held together. 'What did I do? Do it back, or show the card.'",
      "Adult: clap. 'Do it back.' Cards.",
      "Adult: clap once and hold the two cards in fixed places; a clap, a tray tap, a switch press, a reach or gaze toward the clap card all count.",
      "Clap once in the learner's view, then offer your hands in clap position within reach. Record any matching action, reach or gaze before guiding.",
    ]),
    play({
      id: "music-prek-copy-independent", title: "Right after me",
      skillId: copyMove, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["clap-stomp-cards"],
      prompt: "Adult: stomp once and then wait, saying nothing. Record independent if the child makes one matching move (stomp, tap, press) or indicates the stomp card right after, with no further cue; prompted if you had to take their hands or feet into position; partner-assisted if the move was made hand-under-hand.",
      choices: preKChoices(["Stomp", "Clap"], 0),
    }, [
      "Adult: one stomp. Wait. Say 'your turn' only if needed and record prompted.",
      "Adult: stomp. Wait.",
      "Adult: stomp once; a stomp, a tray tap, a switch press or a reach toward the stomp card all count.",
      "Stomp once in the learner's view and wait. Record any matching movement of any body part before helping; hand-under-hand is partner-assisted.",
    ]),
    play({
      id: "music-prek-copy-formative", title: "One move back",
      skillId: copyMove, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["clap-stomp-cards"],
      prompt: "Adult: four single models across the song (clap, stomp, clap, tap the drum), each followed by a wait. If one matching move comes back after three of four, the next step is patting a steady beat. If the move comes only after you position their hands, more one-move play with a favorite action comes next. Record the observation level.",
      choices: preKChoices(["One matching move right after the model", "Two or three moves after the model", "Did not copy today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("copies one clap or stomp right after a model", "Produces one matching action (clap, stomp, tray tap or switch press) right after the model on three of four tries with no further cue", "Produces the action after the adult takes the learner's hands into position."),
          preKAccuracyCriterion("single-move", "One action, matching the model, right after it.", "No action, or an action unrelated to the model.", "A matching action, but several of them or after a delay.", "One matching action right after the model."),
        ],
      },
    }, [
      "Adult: four models across the song, one at a time. Wait after each. Position their hands only if needed.",
      "Adult: clap. Wait. Stomp. Wait. Four times.",
      "Adult: each model once; a tap, press, reach or gaze toward the card counts each time.",
      "Four single models with a tray tap the learner can feel. Record any matching movement each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "music-prek-copy-reteach", title: "Clap on my hands",
      skillId: copyMove, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["clap-stomp-cards"],
      prompt: "Adult: if the copy does not come, make it a game of touch. Hold your palms up: 'Clap my hands!' When the child's hands land on yours, cheer: 'Clap!' Then clap once yourself and hold your palms up again. A clap that lands on someone is a clap that gets noticed. Fade your hands back a little each time until the child claps their own.",
    }, [
      "Adult: palms up, 'clap my hands!'. Cheer when they land. Clap once yourself, palms up again. Fade your hands back over time.",
      "Adult: palms up. 'Clap!' Cheer. Again.",
      "Adult: hold your palms up within reach, cheer at any touch, clap once, palms up again. The child watches or reaches.",
      "Hold your palms up within the learner's reach and cheer at any touch, then tap the tray once so it can be felt. Record touching or watching; nothing is scored.",
    ]),
    play({
      id: "music-prek-copy-transfer", title: "Tap the pot like me",
      skillId: copyMove, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:kitchen-pots"],
      assetRefs: ["drum-shaker-bell"],
      prompt: "Adult, in the kitchen with a pot and a wooden spoon: tap the pot once and wait. The child taps once back, or shows the one-tap card.",
      choices: preKChoices(["One tap", "Two taps"], 0),
    }, [
      "Adult: one tap on the pot. Wait. 'Your turn' only if needed.",
      "Adult: tap. Wait.",
      "Adult: tap the pot once; a tap, a press or a reach toward the one-tap card counts.",
      "Tap a pot once in the learner's view and hold the spoon within reach. Record any matching movement before helping.",
    ]),
    play({
      id: "music-prek-copy-summative", title: "Copy a friend",
      skillId: copyMove, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["clap-stomp-cards", "drum-shaker-bell"],
      prompt: "Adult: a peer or the adult gives four single models in the circle (clap, drum tap, stomp, shaker shake), each followed by a wait. Record the observation level for the set; one matching move right after three of four models, with no further cue, is the skill demonstrated.",
      choices: preKChoices(["Clap", "Stomp"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("copies single moves from a friend", "Produces one matching action right after three of four single models with no further cue", "Produces the action after the adult takes the learner's hands into position."),
          preKAccuracyCriterion("four-models", "Each model gets one matching action right after it.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four single models from a friend, one at a time. Wait after each; position hands only if needed and record prompted.",
      "Adult: model. Wait. Four times.",
      "Adult: each model once; taps, presses, reaches or gazes toward the card count.",
      "Four single models from a peer or the facilitator, each with a felt tray tap. Record any matching movement each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · find where the sound is ──
    play({
      id: "music-prek-sound-instruction", title: "Where is the bell?",
      skillId: findSound, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["sound-behind", "drum-shaker-bell"],
      prompt: "Adult: have a helper ring the bell behind you. Freeze, then turn your head slowly toward it: 'I hear the bell... there it is!' Point. Have the shaker shake to your left; turn and point: 'Shaker, over there.' Say: 'When I hear a sound, I turn to find it. If hearing is hard, a buzzing or flashing toy is my sound to find.'",
    }, [
      "Adult: bell rings behind you. Freeze, turn slowly, point: 'there it is!'. Shaker on the left, turn, point. 'I hear it, I turn, I find it.'",
      "Adult: bell. Turn. Point. Shaker. Turn. Point.",
      "Adult: freeze at each sound, turn slowly and point, with the vibrating or lighted source as the alternative. No words needed from the child.",
      "Have a helper ring the bell or switch on the vibrating source out of the learner's view; turn and point with a big gesture. Repeat on the other side. The learner watches or turns.",
    ]),
    play({
      id: "music-prek-sound-guided", title: "Is the bell behind you?",
      skillId: findSound, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["sound-behind"],
      prompt: "Adult: a helper rings the bell behind the child. Ask: 'Where is the bell? Behind you or in front?' Turn your own head a little as you ask. The child turns toward it, points or taps the card.",
      choices: preKChoices(["Behind me", "In front of me"], 0),
    }, [
      "Adult: bell rings behind. 'Where is the bell? Behind or in front?' Turn your head a little.",
      "Adult: bell. 'Where?' Turn a little.",
      "Adult: bell (or vibrating source) behind; a head turn, eye turn, point or AAC 'behind' all count.",
      "Ring the bell or switch on the vibrating source behind the learner and wait. Record the head turn, eye turn or reach before guiding.",
    ]),
    play({
      id: "music-prek-sound-independent", title: "Find the shaker",
      skillId: findSound, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["drum-shaker-bell"],
      prompt: "Adult: a helper shakes the shaker from behind the child, out of view, then stops. Say nothing. Record independent if the child turns head, eyes or body toward it or points with no cue; prompted if the shaker had to be played again louder. Hearing access noted; use the vibrating or lighted source as the alternative form.",
      choices: preKChoices(["Behind", "Left side", "Right side"], 0),
    }, [
      "Adult: shaker behind, out of view, then stop. Wait. Play it again louder only if needed and record prompted.",
      "Adult: shaker. Wait.",
      "Adult: shaker or vibrating source behind; a head turn, eye turn, point or button press counts.",
      "Shake the shaker or switch on the vibrating source behind the learner and wait. Record the turn or reach first; repeat only afterward if asked.",
    ]),
    play({
      id: "music-prek-sound-independent-match", title: "Which side made the sound?",
      skillId: findSound, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["drum-shaker-bell"],
      prompt: "Adult: two helpers, one each side out of view. The bell rings on the right, then the drum taps on the left, with a pause between. Say only: 'Where was each one?' The child turns or points to each side, or matches each instrument to its side on the screen.",
      choices: [
        { id: "bell-right", label: "Bell", value: "Right side", correct: true },
        { id: "drum-left", label: "Drum", value: "Left side", correct: true },
      ],
    }, [
      "Adult: bell on the right, pause, drum on the left. 'Where was each one?' Wait; play one again only if needed.",
      "Adult: bell right. Drum left. 'Where?'",
      "Adult: sounds from each side out of view; turns, points or matching on the screen count.",
      "Ring the bell on one side and tap the drum on the other, out of view, with the vibrating source as the alternative. Record turns or reaches before helping.",
    ]),
    play({
      id: "music-prek-sound-formative", title: "Turned toward the sound?",
      skillId: findSound, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["sound-behind"],
      prompt: "Adult: four sounds from different spots out of view across the circle. If the child turns toward or points to three of four with no cue, the next step is 'which instrument made the sound'. If the sound had to be repeated louder each time, more find-the-sound play with a favorite sound comes next. Note hearing access. Record the observation level.",
      choices: preKChoices(["Turned toward the sound with no cue", "Turned after the sound was played louder", "Did not turn today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("locates a sound played out of view", "Turns head, eyes or body toward, or points to, the source on three of four sounds with no cue", "Locates the source after the adult repeats the sound louder."),
          preKAccuracyCriterion("toward-the-source", "The turn or point is toward where the sound came from.", "No turn, or a turn unrelated to the sound.", "A turn toward the sound on one or two of four.", "A turn toward the sound on three or four of four."),
        ],
      },
    }, [
      "Adult: four sounds from different spots. Wait after each. Repeat louder only if needed.",
      "Adult: sound. Wait. Four times.",
      "Adult: four sounds or vibrations out of view; head turns, eye turns, points or button presses count.",
      "Four sounds or vibrations from different spots out of view. Record the turn or reach each time before any help. Not observed is a valid record for the auditory form if hearing access is limited.",
    ]),
    play({
      id: "music-prek-sound-reteach", title: "The sound comes closer",
      skillId: findSound, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["drum-shaker-bell"],
      prompt: "Adult: if turning does not come, bring the sound to the edge of view and let it travel. Ring the bell where the child can just see it, then slowly move it around behind while it keeps ringing. The eyes follow the bell out of sight; the ears take over. Stop ringing, wait, ring again. Then start the bell out of view once more.",
    }, [
      "Adult: ring the bell at the edge of view, move it slowly behind while ringing. Stop, wait, ring. Then start out of view.",
      "Adult: bell in view. Move behind. Ring. Wait. Ring.",
      "Adult: let the bell travel slowly from view to behind while ringing or buzzing. The child watches, turns or reaches.",
      "Move the ringing bell or the buzzing source slowly from the learner's view to behind them, pause, and buzz again. Record watching or turning; nothing is scored.",
    ]),
    play({
      id: "music-prek-sound-transfer", title: "Where is the bird?",
      skillId: findSound, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:outdoor-walk"],
      assetRefs: ["sound-behind"],
      prompt: "Adult, outdoors: when a bird sings or a dog barks out of view, say nothing and wait. The child turns toward it or points.",
      choices: preKChoices(["Up in the tree", "Down on the ground"], 0),
    }, [
      "Adult: bird sings out of view. Wait. 'Where is the bird?' only if needed.",
      "Adult: bird. Wait.",
      "Adult: a sound outdoors; a head turn, eye turn or point counts.",
      "Outdoors, wait for a sound out of the learner's view. Record any turn or reach toward it before helping.",
    ]),
    play({
      id: "music-prek-sound-summative", title: "Four hidden sounds",
      skillId: findSound, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["sound-behind", "drum-shaker-bell"],
      prompt: "Adult: four sounds from four spots out of view (bell right, drum behind, shaker left, bell in front behind a screen), with silence between. Record the observation level for the set; three of four located with no cue is the skill demonstrated. Note hearing access and the alternative form used.",
      choices: preKChoices(["Right side", "Left side", "In front"], 1),
      rubric: {
        criteria: [
          preKObservationCriterion("locates four hidden sounds", "Turns toward or points to the source on at least three of four sounds with no cue", "Locates sources after the adult repeats the sound louder."),
          preKAccuracyCriterion("four-sounds", "Each turn or point is toward where the sound came from.", "Fewer than two of four toward the source.", "Two of four toward the source.", "Three or four of four toward the source."),
        ],
      },
    }, [
      "Adult: four sounds from four spots, silence between. Wait after each; repeat louder only if needed and record prompted.",
      "Adult: sound. Wait. Four spots.",
      "Adult: four sounds or vibrations out of view; turns, points or button presses count.",
      "Four sounds or vibrations from four spots out of view. Record each turn or reach before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · move and freeze ──
    play({
      id: "music-prek-freeze-instruction", title: "Music on, we move; music off, we freeze",
      skillId: moveFreeze, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["play-freeze-cards", "scarf"],
      prompt: "Adult: hold up the green play card and start the song. Wave the scarf, sway, bounce: 'Music on, we move!' Stop the song and hold up the red card. Freeze like a statue: 'Music off... freeze!' Hold still, then giggle. Start again. Say: 'Any move counts: arms, head, a scarf, a wheel. Freezing is part of the game, a silly statue, nothing more.'",
    }, [
      "Adult: green card, music on, wave the scarf: 'we move!'. Red card, music off: 'freeze!'. Statue, then giggle. Again. 'Any move counts.'",
      "Adult: music. Move! Stop. Freeze! Again.",
      "Adult: start the music and move the scarf; stop it and freeze with a big gesture, showing the red card. No words needed from the child.",
      "Start the song with the floaty scarf moving near the learner; stop and freeze with a big gesture, showing the large red card. A flashing light marks on and off for limited hearing. The learner watches, moves or passes.",
    ]),
    play({
      id: "music-prek-freeze-guided", title: "The music stopped: what do we do?",
      skillId: moveFreeze, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["play-freeze-cards"],
      prompt: "Adult: play the song, move together, then stop it and say: 'The music stopped. What do we do?' Hold up both cards. The child freezes, points to the red card or taps it.",
      choices: preKChoices(["Freeze", "Keep moving"], 0),
    }, [
      "Adult: music, move together, stop. 'The music stopped. What do we do?' Hold up both cards.",
      "Adult: music. Move. Stop. 'Now what?' Cards.",
      "Adult: stop the music and hold the two cards in fixed places; freezing, a reach, gaze or AAC 'freeze' all count.",
      "Play, move the scarf near the learner, stop the song and the flashing light, and hold the big cards within reach. Record the freeze, reach or gaze before guiding.",
    ]),
    play({
      id: "music-prek-freeze-independent", title: "Freeze game",
      skillId: moveFreeze, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["play-freeze-cards", "scarf"],
      prompt: "Adult: play the freeze game with four clear stops, saying nothing at the stops. Record independent if the child starts moving when the music starts and stops within a few seconds of silence on three of four stops; prompted if you said 'freeze' or showed the red card. On the screen the child matches 'music on' to move and 'music off' to freeze.",
      choices: [
        { id: "on-move", label: "Music on", value: "move", correct: true },
        { id: "off-freeze", label: "Music off", value: "freeze", correct: true },
      ],
    }, [
      "Adult: freeze game, four stops, say nothing at the stops. Show the red card only if needed and record prompted.",
      "Adult: music. Stop. Four times. Silent stops.",
      "Adult: four stops with the flashing light marking on and off; any movement that starts and stops, or card placement, counts.",
      "Run four starts and stops with the scarf and the flashing light. Record any body-part movement that starts with the music and settles at the stop; nothing is required to be still.",
    ]),
    play({
      id: "music-prek-freeze-formative", title: "Moved and froze?",
      skillId: moveFreeze, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["play-freeze-cards"],
      prompt: "Adult: watch one freeze game of four stops. If the child moves with the music and stops on three of four stops with the music alone, the next step is starting and stopping a shaker with the music. If stopping comes only with 'freeze' or the card, more move-and-stop play with big obvious stops comes next. Record the observation level.",
      choices: preKChoices(["Moved with the music and froze on three of four stops", "Froze only when told freeze or shown the card", "Kept moving through the stops"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("moves with the music and stops when it stops", "Begins moving when the music starts and stops within a few seconds of silence on three of four stops with the music alone", "Stops after the adult says 'freeze' or shows the stop card."),
          preKAccuracyCriterion("start-and-stop", "Movement starts with the music and settles at the stops.", "No movement with the music, or no settling at any stop.", "Settles at one or two of four stops.", "Settles at three or four of four stops."),
        ],
      },
    }, [
      "Adult: one game, four stops. Move with the music? Stop on three of four?",
      "Adult: game. Watch. Move? Stop?",
      "Adult: four stops with the flashing light; any movement that starts and settles counts.",
      "Run one game of four stops with the scarf and the flashing light. Record starts and settles before any help. Not observed is a valid record.",
    ]),
    play({
      id: "music-prek-freeze-reteach", title: "Scarf up, scarf down",
      skillId: moveFreeze, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["scarf"],
      prompt: "Adult: if the stop gets lost, make the music a scarf. While the song plays, float the scarf high and wiggle it. When the song stops, drop the scarf to the floor: plop! Silence looks like a scarf on the floor. Play, float, stop, plop, several times. Then hand the child the scarf and let it do the stopping for them.",
    }, [
      "Adult: music on, scarf high and wiggling. Music off, drop the scarf: plop! Several times. Then the child holds the scarf.",
      "Adult: music. Scarf up. Stop. Plop! Again.",
      "Adult: float the scarf with the music, drop it at the stop with a big gesture. The child watches, reaches or holds it.",
      "Float the scarf near the learner with the music and the flashing light, drop it at each stop. Offer the scarf to the learner's hand. Record watching, reaching or holding; nothing is scored.",
    ]),
    play({
      id: "music-prek-freeze-transfer", title: "Kitchen radio freeze",
      skillId: moveFreeze, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:kitchen-radio"],
      assetRefs: ["play-freeze-cards"],
      prompt: "Adult, at home with the radio: dance together, then switch it off without a word. The child stops; switch it on and the child moves again. On the screen the child matches radio on to dance and radio off to freeze.",
      choices: [
        { id: "radio-on", label: "Radio on", value: "Dance", correct: true },
        { id: "radio-off", label: "Radio off", value: "Freeze", correct: true },
      ],
    }, [
      "Adult: radio on, dance. Radio off, silent. Watch for the stop. On again.",
      "Adult: radio. Dance. Off. Watch.",
      "Adult: radio on and off with a lamp flashing for on; any move that starts and settles counts.",
      "Switch a radio and a lamp on and off at home with the learner in reach of the scarf. Record starts and settles before helping.",
    ]),
    play({
      id: "music-prek-freeze-summative", title: "Freeze game with a friend",
      skillId: moveFreeze, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["play-freeze-cards", "scarf"],
      prompt: "Adult: a freeze game with a peer, four stops, no words at the stops. Record the observation level for the set; moving with the music and settling on three of four stops with the music alone is the skill demonstrated. Note hearing access and the flashing-light alternative if used.",
      choices: [
        { id: "sum-on", label: "Music on", value: "move", correct: true },
        { id: "sum-off", label: "Music off", value: "freeze", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("plays the freeze game with a friend", "Moves with the music and settles within a few seconds of silence on three of four stops with the music alone", "Settles after the adult says 'freeze' or shows the stop card."),
          preKAccuracyCriterion("four-stops", "Movement starts with each start and settles at each stop.", "Settles at no stop.", "Settles at one or two of four stops.", "Settles at three or four of four stops."),
        ],
      },
    }, [
      "Adult: freeze game with a friend, four silent stops. Show the red card only if needed and record prompted.",
      "Adult: music. Stop. Four times. With a friend.",
      "Adult: four stops with the flashing light; any movement that starts and settles, or card placement, counts.",
      "Run four starts and stops beside a peer with the scarf and the flashing light. Record starts and settles each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const musicPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [copyMove, findSound, moveFreeze],
  "K12-5 B09: first PRE_K-labelled Cadence pack. Teaches copying one clap or stomp, finding where a sound comes from and moving-and-freezing with the music through the Drum Circle play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; hearing access is noted and a vibrating or lighted alternative form is named for every listening item. Anchored on the draft k12w5-prek-music graph; early-childhood specialist review pending.",
);
