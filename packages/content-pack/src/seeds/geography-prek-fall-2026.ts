/**
 * Geography, PreK — Fall 2026 (K12-5 B09, Atlas).
 *
 * First PRE_K-labelled Atlas pack, on the draft `k12w5-prek-geography`
 * repair graph (early-childhood specialist review pending). PreK geography
 * is the learner's own room and the places animals live: one play routine,
 * Room Explorers — the real classroom (door, window, sink, light), photos
 * of three classroom spots, and a play mat with water, a tree and grass for
 * three animal figures.
 *
 *   1. aivo.geography.prek.touch-room-features — point to or touch the door,
 *      the window and other parts of the room when they are named;
 *   2. aivo.geography.prek.go-to-shown-spot — go to the rug or the door
 *      when shown its photo (or point toward it);
 *   3. aivo.geography.prek.place-animal-habitat — put the fish on the
 *      water, the bird in the tree and the cow on the grass.
 *
 * Every "go to" task has a point-to alternative that counts fully for
 * learners who do not move independently. Checks are observations on the
 * PreK ladder (see prek-shared.ts). Nothing is timed.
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

const roomFeatures = "aivo.geography.prek.touch-room-features";
const goToSpot = "aivo.geography.prek.go-to-shown-spot";
const habitat = "aivo.geography.prek.place-animal-habitat";

const ROOM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160"><rect width="320" height="160" fill="#fff8e1"/><rect x="0" y="120" width="320" height="40" fill="#d7ccc8"/><rect x="20" y="40" width="50" height="80" fill="#8d6e63" stroke="#4e342e" stroke-width="3"/><circle cx="60" cy="82" r="4" fill="#f4d35e"/><rect x="110" y="30" width="80" height="60" fill="#bde0fe" stroke="#336699" stroke-width="3"/><path d="M150 30 v60 M110 60 h80" stroke="#336699" stroke-width="3"/><rect x="230" y="80" width="70" height="40" rx="6" fill="#eceff1" stroke="#546e7a" stroke-width="3"/><path d="M265 80 v-15 h10" stroke="#546e7a" stroke-width="3" fill="none"/><path d="M160 0 v12" stroke="#333" stroke-width="2"/><ellipse cx="160" cy="18" rx="22" ry="8" fill="#fff59d" stroke="#f9a825" stroke-width="2"/><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="45" y="140">Door</text><text x="150" y="110">Window</text><text x="265" y="140">Sink</text><text x="200" y="22">Light</text></g></svg>`;
const SPOT_PHOTOS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#fff"/></g><ellipse cx="60" cy="65" rx="40" ry="22" fill="#e05252" stroke="#8a2a2a" stroke-width="2"/><ellipse cx="60" cy="65" rx="25" ry="12" fill="#f4a3a3"/><rect x="145" y="25" width="40" height="70" fill="#8d6e63" stroke="#4e342e" stroke-width="2"/><circle cx="178" cy="62" r="3" fill="#f4d35e"/><rect x="240" y="55" width="60" height="30" rx="5" fill="#eceff1" stroke="#546e7a" stroke-width="2"/><path d="M270 55 v-12 h8" stroke="#546e7a" stroke-width="3" fill="none"/><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="60" y="102">Rug</text><text x="165" y="102">Door</text><text x="270" y="102">Sink</text></g></svg>`;
const HABITAT_MAT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 140"><rect width="330" height="140" fill="#fff"/><rect x="10" y="20" width="100" height="100" rx="10" fill="#bde0fe" stroke="#336699" stroke-width="3"/><path d="M20 70 q15 -10 30 0 t30 0 t30 0" stroke="#336699" stroke-width="3" fill="none"/><rect x="115" y="20" width="100" height="100" rx="10" fill="#e8f5e9" stroke="#2e7d32" stroke-width="3"/><rect x="158" y="70" width="14" height="45" fill="#6d4c41"/><circle cx="165" cy="58" r="30" fill="#66bb6a"/><rect x="220" y="20" width="100" height="100" rx="10" fill="#c5e1a5" stroke="#558b2f" stroke-width="3"/><path d="M230 100 l6 -14 l6 14 M250 100 l6 -14 l6 14 M270 100 l6 -14 l6 14 M290 100 l6 -14 l6 14" stroke="#33691e" stroke-width="2" fill="none"/></svg>`;
const ANIMALS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 100"><rect width="330" height="100" fill="#fff"/><path d="M30 50 q30 -30 60 0 q-30 30 -60 0z" fill="#ff8a65" stroke="#bf360c" stroke-width="2"/><path d="M90 50 l18 -14 v28z" fill="#ff8a65" stroke="#bf360c" stroke-width="2"/><circle cx="48" cy="46" r="3" fill="#222"/><ellipse cx="165" cy="55" rx="26" ry="18" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><circle cx="188" cy="42" r="11" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><path d="M198 42 l10 3 l-10 3z" fill="#f08c00"/><circle cx="191" cy="40" r="2" fill="#222"/><ellipse cx="270" cy="58" rx="38" ry="24" fill="#eee" stroke="#333" stroke-width="2"/><circle cx="270" cy="26" r="15" fill="#eee" stroke="#333" stroke-width="2"/><ellipse cx="260" cy="60" rx="9" ry="7" fill="#333"/><circle cx="265" cy="23" r="2.5" fill="#222"/><circle cx="275" cy="23" r="2.5" fill="#222"/></svg>`;
const PATH_ARROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80"><rect width="200" height="80" fill="#fff"/><path d="M20 40 h120" stroke="#2e8b57" stroke-width="8" stroke-dasharray="14 10"/><path d="M135 20 l40 20 l-40 20z" fill="#2e8b57"/></svg>`;

const assets: Asset[] = [
  { id: "room-scene", kind: "inline_svg", src: ROOM_SVG, alt: "A classroom wall with a brown door, a window with four panes, a sink and a ceiling light, each labelled." },
  { id: "spot-photos", kind: "inline_svg", src: SPOT_PHOTOS_SVG, alt: "Three photo cards of classroom spots: the red rug, the door and the sink." },
  { id: "habitat-mat", kind: "inline_svg", src: HABITAT_MAT_SVG, alt: "A play mat in three parts: blue water with waves, a green tree, and a patch of grass." },
  { id: "animal-figures", kind: "inline_svg", src: ANIMALS_SVG, alt: "Three animal figures in a row: an orange fish, a blue bird and a white cow." },
  { id: "path-arrow", kind: "inline_svg", src: PATH_ARROW_SVG, alt: "A green dashed path ending in an arrow, showing the way to go." },
];

const play = preKPlayFactory({
  contextTag: "context:room-explorers",
  realObjects: "The real classroom features, large laminated spot photos, a cloth habitat mat and chunky animal figures too large to swallow are in place before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "geography-prek-fall-2026",
  title: "Geography · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-geography"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads every prompt aloud in the real room with the spot photos and the habitat mat in reach, while the screen mirrors them; the child answers by pointing, moving to a spot, placing an animal or saying a word. Evidence is recorded on the observation ladder; indicating the direction counts fully for a child who does not move independently.",
      supports: ["adult-read prompts in the real room with photos beside the screen", "pointing toward a spot accepted in place of going there"],
    },
    SUPPORTED: {
      description: "One feature, photo or animal at a time, with the adult modeling once before each new kind of task and then waiting; photos never exceed three and a model can be repeated on request.",
      supports: ["model-then-wait on every new task type", "one photo or animal at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Pointing, moving toward a spot, placing an animal or saying one word ('door', 'rug', 'fish') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word, pointing or moving answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by pointing, eye gaze, reaching, turning toward a spot, placing an animal or pressing a picture on AAC; nothing requires speech, and the photos, mat and animals stay in fixed places.",
      supports: ["eye gaze, reaching and turning recorded as pointing", "AAC buttons for door, window, sink, light, rug, fish, bird and cow"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routine in the real room with large photos, a cloth mat and chunky animals; the screen only mirrors the room. The learner's gaze, reach, turn, placement or direction of a partner is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["large photos, cloth mat and chunky animals laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "geography-prek-orient", title: "Welcome, Room Explorers",
      skillId: roomFeatures, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:room-explorers"],
      assetRefs: ["room-scene", "habitat-mat"],
      prompt: "We are going to explore our room and the places animals live. Adult: this first lesson only watches what the child already does. Have the spot photos and the habitat mat with its animals ready. Watch for three things: does the child point to a part of the room you name, go to or point toward a spot in a photo, and put an animal where it lives on the mat? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: lay out the spot photos and the habitat mat with the animals. Say 'room explorers'. Today we only watch what the child already does.",
      "Adult: 'Explore the room. Explore the mat.' Set things out and watch.",
      "Adult: place the photos, mat and animals within reach and let the child look, reach or touch. Nothing to answer yet.",
      "Set the large photos, the cloth mat and the chunky animals on the floor and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · touch the door and the window ──
    play({
      id: "geography-prek-room-instruction", title: "Door, window, sink, light",
      skillId: roomFeatures, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["room-scene"],
      prompt: "Adult: stand or sit where the child can see you. Walk or point to the door and touch it: 'Door.' To the window: 'Window.' To the sink: 'Sink.' Point up: 'Light.' Say: 'When I hear a part of our room, I find it with my finger or my feet.' Name each one once more, this time only pointing from where you are.",
    }, [
      "Adult: touch the door, 'door'. Window, 'window'. Sink, 'sink'. Point up, 'light'. 'I hear it, I find it.' Again, pointing only.",
      "Adult: 'Door.' Touch. 'Window.' Touch. 'Sink.' Touch. 'Light.' Point.",
      "Adult: touch or point to each feature slowly, leaving your hand there a moment. No words needed from the child.",
      "Move with the learner to touch the real door, window and sink in turn, then point up to the light. Offer your hand for the learner's to rest on during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "geography-prek-room-guided", title: "Where is the window?",
      skillId: roomFeatures, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["room-scene"],
      prompt: "Adult: ask: 'Where is the window? Show me.' Turn your body a little toward the right wall as you ask. The child points to, looks at or touches the window, or taps it on the screen.",
      choices: preKChoices(["Window", "Door", "Sink"], 0),
    }, [
      "Adult: 'Where is the window? Show me.' Turn a little toward that wall.",
      "Adult: 'Window? Show me.' Turn toward it.",
      "Adult: say 'window' and wait for a point, gaze, turn or AAC 'window'; turn the chair a little toward the wall if needed.",
      "Say 'window' once and wait, turning the learner's chair a little toward that wall only if needed. Record the gaze, reach or turn before pointing.",
    ]),
    play({
      id: "geography-prek-room-independent", title: "Find the light",
      skillId: roomFeatures, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["room-scene"],
      prompt: "Adult: say only: 'Find the light.' Then wait. Record independent if the child points to, looks at or indicates the light with no gesture from you; prompted if you had to turn their body toward it.",
      choices: preKChoices(["Door", "Light", "Window"], 1),
    }, [
      "Adult: 'Find the light.' Wait. Turn their body toward it only if needed and record prompted.",
      "Adult: 'Light.' Wait.",
      "Adult: say 'light' and wait for a point, gaze, head tilt or button press.",
      "Say 'light' once and wait. Record the gaze, reach or head turn first; turn the chair only afterward if asked.",
    ]),
    play({
      id: "geography-prek-room-formative", title: "Find the sink",
      skillId: roomFeatures, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["room-scene"],
      prompt: "Adult: say 'find the sink' and wait. If the child indicates the sink with no gesture from you, the next step is going to a spot shown in a photo. If the child needs their body turned toward the wall, more find-the-feature play during real routines (hand washing, lights off) comes next. Record the observation level.",
      choices: preKChoices(["Sink", "Window", "Light"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds a named feature of the room", "Points to, looks at or touches the named feature after the word alone", "Finds it after the adult turns the learner's chair or body toward the right wall."),
          preKAccuracyCriterion("named-feature", "The feature indicated is the one named.", "No feature indicated.", "The named feature indicated after the word is said again.", "The named feature indicated after one saying of the word."),
        ],
      },
    }, [
      "Adult: 'Find the sink.' Wait. Turn toward the wall only if needed.",
      "Adult: 'Sink.' Wait.",
      "Adult: say 'sink' and wait for a point, gaze, turn or button press.",
      "Say 'sink' once and wait. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "geography-prek-room-reteach", title: "Find it during the routine",
      skillId: roomFeatures, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["room-scene"],
      prompt: "Adult: if the names float free, tie each one to its real moment. At hand washing: 'Sink!' and touch it together. When someone knocks: 'Door!' and look. When the lights go off for rest: 'Light!' and point up. A feature named at the moment it matters sticks faster than a feature named in a quiz. Then try 'find the ...' again later in the day.",
    }, [
      "Adult: at hand washing, 'sink!' and touch it. At a knock, 'door!'. At lights off, 'light!'. Then try 'find the...' later.",
      "Adult: washing, 'sink'. Knock, 'door'. Lights off, 'light'. Later: 'find the...'.",
      "Adult: at each real moment, name the feature and touch or point to it with the child. The child watches, reaches or looks.",
      "At each real moment of the day, say the feature's name once and guide the learner's hand to touch it if they reach. Record watching or touching; nothing is scored.",
    ]),
    play({
      id: "geography-prek-room-transfer", title: "Find the fridge at home",
      skillId: roomFeatures, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-kitchen"],
      assetRefs: ["room-scene"],
      prompt: "Adult, in the home kitchen: 'Find the fridge.' The child points to, looks at or touches the fridge.",
      choices: preKChoices(["Fridge", "Table"], 0),
    }, [
      "Adult: kitchen. 'Find the fridge.' Wait. Turn toward it only if needed.",
      "Adult: 'Fridge.' Wait.",
      "Adult: say 'fridge' and wait for a point, gaze or turn.",
      "In the kitchen, say 'fridge' once and wait. Record the gaze, reach or turn before helping.",
    ]),
    play({
      id: "geography-prek-room-summative", title: "Five parts of our room",
      skillId: roomFeatures, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["room-scene"],
      prompt: "Adult: name five features one at a time (door, light, window, sink, door again from a new seat) and wait after each. Record the observation level for the set; four of five located with no gesture from you is the skill demonstrated.",
      choices: preKChoices(["Door", "Sink"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("locates five named features of the room", "Points to, looks at or touches at least four of five named features after the word alone", "Locates features after the adult turns the learner's body toward the right wall."),
          preKAccuracyCriterion("five-features", "The feature indicated matches the word each time.", "Fewer than three of five matched.", "Three of five matched.", "Four or five of five matched."),
        ],
      },
    }, [
      "Adult: five names, one at a time, from two different seats. Say the name once and wait. Turn their body only if needed and record prompted.",
      "Adult: name. Wait. Five times.",
      "Adult: each name said once; wait for a point, gaze, turn or button press each time.",
      "Five features named once each from two spots in the room. Wait and record the level for each before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · go to the spot in the picture ──
    play({
      id: "geography-prek-spot-instruction", title: "This picture is the rug",
      skillId: goToSpot, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["spot-photos", "path-arrow"],
      prompt: "Adult: hold up the rug photo. 'This is our rug.' Look from the photo to the real rug and back. 'Picture... rug. I go there.' Walk or wheel to the rug and sit. Hold up the door photo: 'Picture... door. I go there.' Go. Say: 'A picture of a spot tells me where to go. If I cannot go, I can point the way.' Point from the sink photo to the real sink.",
    }, [
      "Adult: rug photo. Look at the photo, look at the rug. 'I go there.' Go. Door photo, the same. 'The picture tells me where. Or I point the way.'",
      "Adult: photo. Look. Rug. Go. Photo. Door. Go.",
      "Adult: hold each photo, look from it to the real spot, point, then go. No words needed from the child.",
      "Hold a large spot photo beside the learner, look from it to the real spot, point and move there together. Return. Repeat with a second photo. The learner watches, looks or passes.",
    ]),
    play({
      id: "geography-prek-spot-guided", title: "Which spot is in the picture?",
      skillId: goToSpot, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["spot-photos"],
      prompt: "Adult: hold up the door photo and ask: 'Which spot is this? Point the way.' Sweep your hand slowly across the room as you ask. The child points toward the door, moves toward it or taps it on the screen.",
      choices: preKChoices(["Door", "Rug"], 0),
    }, [
      "Adult: door photo up. 'Which spot is this? Point the way.' Sweep your hand across the room.",
      "Adult: photo. 'Which spot?' Sweep.",
      "Adult: hold the photo steady and wait for a point, gaze, turn or move toward the door.",
      "Hold the large door photo in front of the learner and wait. Record the gaze, reach or turn toward the door before pointing.",
    ]),
    play({
      id: "geography-prek-spot-independent", title: "Go to the spot in the picture",
      skillId: goToSpot, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["spot-photos"],
      prompt: "Adult: hand the child the rug photo and say only: 'Go there.' Then wait. Record independent if the child moves to the rug or points toward it from the photo alone; prompted if you had to point toward the spot; partner-assisted if you accompanied with a hand.",
      choices: preKChoices(["Rug", "Sink", "Light"], 0),
    }, [
      "Adult: hand over the rug photo. 'Go there.' Wait. Point toward the rug only if needed and record prompted.",
      "Adult: photo. 'Go there.' Wait.",
      "Adult: photo in the child's hands or view; moving toward the rug, pointing or a gaze toward it all count.",
      "Place the large rug photo in the learner's hands or view and wait. Record the move, reach, gaze or direction before helping; walking alongside with a hand is partner-assisted.",
    ]),
    play({
      id: "geography-prek-spot-independent-match", title: "Each photo to its spot",
      skillId: goToSpot, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["spot-photos", "room-scene"],
      prompt: "Adult: three photos, three real spots. Say only: 'Each photo goes to its spot.' The child carries each photo to its place, points from photo to spot, or matches them on the screen. Record independent when all three are matched with no cue.",
      choices: [
        { id: "match-rug", label: "Rug photo", value: "The rug", correct: true },
        { id: "match-door", label: "Door photo", value: "The door", correct: true },
        { id: "match-sink", label: "Sink photo", value: "The sink", correct: true },
      ],
    }, [
      "Adult: three photos. 'Each photo goes to its spot.' Wait. Name one thing seen in both a photo and its spot only if needed and record prompted.",
      "Adult: 'Photo to spot.' Wait.",
      "Adult: photos in fixed places; carrying, pointing photo-then-spot, or matching on the screen all count.",
      "Set the three large photos within reach and wait. The learner carries, points or directs you to carry; record the level before guiding.",
    ]),
    play({
      id: "geography-prek-spot-formative", title: "Did the picture lead the way?",
      skillId: goToSpot, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["spot-photos"],
      prompt: "Adult: hand over the sink photo with 'go there' and wait. If the child goes to or points toward the sink from the photo alone, the next step is a three-photo path to a hidden toy. If the child goes only after you point, more one-photo play with favorite spots comes next. Record the observation level.",
      choices: preKChoices(["Went to or pointed at the sink from the photo", "Went after the adult pointed", "Stayed put today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("reaches or indicates the spot shown in a photo", "Moves to the pictured spot in their own way, or points toward it, from the photo and 'go there' alone", "Reaches the spot after the adult points toward it."),
          preKAccuracyCriterion("right-spot", "The spot reached or indicated is the one in the photo.", "No spot reached or indicated.", "A different spot first, then the right one.", "The pictured spot reached or indicated."),
        ],
      },
    }, [
      "Adult: sink photo. 'Go there.' Wait. Point only if needed.",
      "Adult: photo. 'Go.' Wait.",
      "Adult: photo in view; wait for a move, point, turn or gaze toward the sink.",
      "Place the large sink photo in the learner's view and wait. Record the move, reach or gaze before any help. Not observed is a valid record.",
    ]),
    play({
      id: "geography-prek-spot-reteach", title: "Stand on the photo's twin",
      skillId: goToSpot, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["spot-photos", "path-arrow"],
      prompt: "Adult: if the photo does not yet point anywhere, put a twin of it at the real spot. Tape a copy of the rug photo on the rug. Hold up the matching photo: 'Same! Find the same picture.' Walk to it together, match them up. Finding a same picture is easier than reading a place from a picture; after a few days, take the twin away and try again.",
    }, [
      "Adult: tape a copy of the rug photo on the rug. Hold up the match: 'find the same picture'. Go together, match them. Later, take the twin away.",
      "Adult: twin photo on the rug. 'Same! Find it.' Go. Match.",
      "Adult: hold up the photo, point to its twin across the room, go together and match them. The child watches, looks or moves.",
      "Tape a large twin photo at the real spot, hold its match in the learner's view and move there together. Record looking or moving; nothing is scored.",
    ]),
    play({
      id: "geography-prek-spot-transfer", title: "Slide or swing?",
      skillId: goToSpot, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:playground"],
      assetRefs: ["path-arrow"],
      prompt: "Adult, at the playground: hold up a photo of the slide and say 'go there'. The child moves toward the slide or points the way.",
      choices: preKChoices(["Slide", "Swing"], 0),
    }, [
      "Adult: slide photo. 'Go there.' Wait. Point only if needed.",
      "Adult: photo. 'Go.' Wait.",
      "Adult: photo in view; a move, point or gaze toward the slide counts.",
      "Hold a large slide photo in the learner's view at the playground and wait. Record the move, reach or gaze before helping.",
    ]),
    play({
      id: "geography-prek-spot-summative", title: "Four photos, four spots",
      skillId: goToSpot, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["spot-photos"],
      prompt: "Adult: four spot photos one at a time (door, rug, sink, door from a new place), each with only 'go there'. Record the observation level for the set; three of four spots reached or indicated from the photo alone is the skill demonstrated.",
      choices: preKChoices(["Door", "Rug"], 1),
      rubric: {
        criteria: [
          preKObservationCriterion("reaches or indicates four pictured spots", "Moves to or points toward at least three of four pictured spots from the photo and 'go there' alone", "Reaches spots after the adult points toward them."),
          preKAccuracyCriterion("four-spots", "The spot reached or indicated matches the photo each time.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four photos, one at a time. 'Go there.' Wait; point only if needed and record prompted.",
      "Adult: photo. 'Go.' Four times.",
      "Adult: each photo in view in turn; a move, point, turn or gaze counts each time.",
      "Four large photos shown one at a time. Wait, record the move, reach or gaze for each before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · put animals where they live ──
    play({
      id: "geography-prek-habitat-instruction", title: "Fish in the water, bird in the tree, cow on the grass",
      skillId: habitat, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["habitat-mat", "animal-figures"],
      prompt: "Adult: lay out the mat. Hold the fish: 'The fish swims.' Put it on the water. 'Fish lives in the water.' Hold the bird: 'The bird flies up.' Put it in the tree. Hold the cow: 'The cow eats grass.' Put it on the grass. Say: 'Every animal has a place it lives. We put each one in its place.' Take them off and say: 'Your turn soon.'",
    }, [
      "Adult: fish, 'swims', on the water. Bird, 'flies', in the tree. Cow, 'eats grass', on the grass. 'Every animal has its place.'",
      "Adult: fish, water. Bird, tree. Cow, grass.",
      "Adult: place each animal on its part of the mat slowly, pointing from animal to place. No words needed from the child.",
      "Lay the cloth mat on the floor. Place each chunky animal on its part, touching the part first. Offer an animal to the learner's hands during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "geography-prek-habitat-guided", title: "Where does the fish live?",
      skillId: habitat, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["habitat-mat", "animal-figures"],
      prompt: "Adult: hand the child the fish and ask: 'Where does the fish live?' Make a little swimming motion with your hand as you ask. The child puts the fish on the water, points to the water or taps it on the screen.",
      choices: preKChoices(["Water", "Tree"], 0),
    }, [
      "Adult: give the fish. 'Where does the fish live?' Make a swimming motion.",
      "Adult: fish. 'Lives where?' Swim motion.",
      "Adult: fish in the child's hand or on the mat edge; wait for a placement, reach, gaze or AAC 'water'.",
      "Offer the chunky fish to the learner's hand with the mat in reach and wait. Record the placement, reach or gaze before guiding.",
    ]),
    play({
      id: "geography-prek-habitat-independent", title: "Put each animal where it lives",
      skillId: habitat, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["habitat-mat", "animal-figures"],
      prompt: "Adult: hand over all three animals and say only: 'Put each one where it lives.' Then wait. Record independent if all three land on their place with no cue; prompted if you had to say what an animal does ('the fish swims').",
      choices: [
        { id: "fish-water", label: "Fish", value: "water", correct: true },
        { id: "bird-tree", label: "Bird", value: "tree", correct: true },
        { id: "cow-grass", label: "Cow", value: "grass", correct: true },
      ],
    }, [
      "Adult: three animals. 'Put each one where it lives.' Wait. Say 'the fish swims' only if needed and record prompted.",
      "Adult: animals. 'Where they live.' Wait.",
      "Adult: animals within reach of the mat; the child places, or points animal-then-place for you to move.",
      "Set the three chunky animals beside the cloth mat and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "geography-prek-habitat-formative", title: "Is everyone home?",
      skillId: habitat, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["habitat-mat"],
      prompt: "Adult: after the child places the animals, look at the mat together: 'Is everyone home?' If all three are on their place, the next step is sorting weather pictures. If animals are piled or swapped, more one-animal play with the swimming, flying and eating motions comes next. Record the observation level.",
      choices: preKChoices(["All three on their own place", "Two of three on their place", "Animals in a pile on one part"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("places three animals where they live", "Places or directs the fish on the water, the bird in the tree and the cow on the grass after 'put each one where it lives' alone", "Places animals after the adult says what each animal does."),
          preKAccuracyCriterion("three-homes", "Each animal is on the part of the mat where it lives.", "No animal on its place, or animals piled.", "Two of three on their place.", "All three on their place."),
        ],
      },
    }, [
      "Adult: look at the mat together. 'Is everyone home?' Point along the three parts.",
      "Adult: mat. 'Everyone home?' Point along.",
      "Adult: point to each part slowly and wait for a nod, a gaze at a wrong spot, or a tap on the yes or no cards.",
      "Touch each part of the cloth mat in turn and wait. Record the learner's reach or gaze toward any out-of-place animal; nothing is required.",
    ]),
    play({
      id: "geography-prek-habitat-reteach", title: "Swim, fly, munch",
      skillId: habitat, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["animal-figures"],
      prompt: "Adult: if homes get mixed, act out each animal first. Make the fish wiggle through the air to the water: 'Swim, swim, splash!' Make the bird flap up to the tree: 'Fly, fly, land!' Walk the cow to the grass: 'Munch, munch.' Moving the animal the way it moves leads the hand to its home. Then hand the child one animal and wait.",
    }, [
      "Adult: wiggle the fish to the water, 'swim, splash!'. Flap the bird to the tree. Walk the cow to the grass, 'munch'. Then one animal to the child.",
      "Adult: fish swims. Bird flies. Cow munches. Then one animal.",
      "Adult: move each animal the way it moves to its place, slowly. The child watches, reaches or copies.",
      "Move each chunky animal the way it moves to its place on the mat, then offer one to the learner's hand and guide hand-under-hand if they reach. Record watching or joining.",
    ]),
    play({
      id: "geography-prek-habitat-transfer", title: "Bath toys go home",
      skillId: habitat, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:bath-time"],
      assetRefs: ["animal-figures"],
      prompt: "Adult, at bath time: a toy duck, a toy frog and a toy cat. Say only: 'Who lives in the water?' The child puts the duck and frog in the water and the cat on the dry mat, or matches them on the screen.",
      choices: [
        { id: "bath-duck", label: "Duck", value: "Water", correct: true },
        { id: "bath-frog", label: "Frog", value: "Water", correct: true },
        { id: "bath-cat", label: "Cat", value: "Dry mat", correct: true },
      ],
    }, [
      "Adult: duck, frog, cat. 'Who lives in the water?' Wait; say 'the duck swims' only if needed.",
      "Adult: three toys. 'Water? Dry?' Wait.",
      "Adult: toys within reach; placing in the water, on the mat, or pointing toy-then-place counts.",
      "Offer the three bath toys within reach of the water and the dry mat and wait. Record the placement or reach before helping.",
    ]),
    play({
      id: "geography-prek-habitat-summative", title: "New animals find their homes",
      skillId: habitat, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["habitat-mat", "animal-figures"],
      prompt: "Adult: three new animals (frog, owl, sheep) and the same mat. Say only: 'Put each one where it lives.' Wait and record the observation level; all three on their place with no cue is the skill demonstrated.",
      choices: [
        { id: "frog-water", label: "Frog", value: "water", correct: true },
        { id: "owl-tree", label: "Owl", value: "tree", correct: true },
        { id: "sheep-grass", label: "Sheep", value: "grass", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("places three new animals where they live", "Places or directs the frog on the water, the owl in the tree and the sheep on the grass with no cue", "Places animals after the adult says what each animal does."),
          preKAccuracyCriterion("new-homes", "Each new animal is on the part of the mat where it lives.", "No animal on its place.", "Two of three on their place.", "All three on their place."),
        ],
      },
    }, [
      "Adult: frog, owl, sheep. 'Put each one where it lives.' Wait; say what one does only if needed and record prompted.",
      "Adult: new animals. 'Where they live.' Wait.",
      "Adult: animals within reach of the mat; placing or pointing animal-then-place counts.",
      "Three new chunky animals beside the cloth mat. Set out, wait, record the level before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const geographyPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [roomFeatures, goToSpot, habitat],
  "K12-5 B09: first PRE_K-labelled Atlas pack. Teaches finding named parts of the room, going to or pointing toward a pictured spot, and placing animals where they live through the Room Explorers play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; pointing the way counts fully for learners who do not move independently. Anchored on the draft k12w5-prek-geography graph; early-childhood specialist review pending.",
);
