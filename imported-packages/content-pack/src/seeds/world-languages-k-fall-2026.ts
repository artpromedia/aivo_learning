/**
 * World Languages (Spanish), Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the
 * `actfl-world-languages-k-5` graph, novice-low Spanish: recognizing and
 * using greetings (actfl.world-languages.K.communication), exchanging
 * names with "¿Cómo te llamas?" / "Me llamo..."
 * (actfl.world-languages.1.communication), and identifying familiar words
 * — colors and animals (actfl.world-languages.2.communication). The arc
 * runs direct instruction → guided practice → independent practice with
 * formative checks → reteaching with new representations (gesture pairing,
 * real-object color hunts) → transfer to home and neighborhood → summative
 * evidence with rubrics.
 *
 * Novice learners at every access level participate: greetings pair with
 * waves and gestures, vocabulary pairs with pictures and real objects, and
 * PRE_SYMBOLIC variants build the hello/goodbye exchange itself — the
 * heart of the standard — through facilitated wave routines.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const HOLA_WAVE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><circle cx='70' cy='50' r='16' fill='#fc9' stroke='#963' stroke-width='2'/><path d='M62 46 a3 3 0 1 0 4 0 M74 46 a3 3 0 1 0 4 0' fill='#963'/><path d='M62 58 a10 8 0 0 0 16 0' fill='none' stroke='#963' stroke-width='2'/><line x1='70' y1='66' x2='70' y2='100' stroke='#963' stroke-width='4'/><line x1='70' y1='76' x2='48' y2='58' stroke='#963' stroke-width='4'/><circle cx='150' cy='50' r='16' fill='#eb9' stroke='#852' stroke-width='2'/><path d='M142 46 a3 3 0 1 0 4 0 M154 46 a3 3 0 1 0 4 0' fill='#852'/><path d='M142 58 a10 8 0 0 0 16 0' fill='none' stroke='#852' stroke-width='2'/><line x1='150' y1='66' x2='150' y2='100' stroke='#852' stroke-width='4'/><line x1='150' y1='76' x2='172' y2='58' stroke='#852' stroke-width='4'/><rect x='84' y='6' width='58' height='24' rx='12' fill='#fff' stroke='#369' stroke-width='2'/><text x='113' y='23' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#369'>¡Hola!</text><text x='110' y='114' font-size='9' text-anchor='middle' font-family='sans-serif'>Two friends wave hello</text></svg>`;
const ADIOS_BUS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><rect x='90' y='34' width='130' height='52' rx='10' fill='#fc3' stroke='#a70' stroke-width='3'/><rect x='102' y='44' width='24' height='18' fill='#cef' stroke='#a70'/><rect x='136' y='44' width='24' height='18' fill='#cef' stroke='#a70'/><rect x='170' y='44' width='24' height='18' fill='#cef' stroke='#a70'/><circle cx='120' cy='92' r='11' fill='#333'/><circle cx='186' cy='92' r='11' fill='#333'/><circle cx='40' cy='48' r='13' fill='#fc9' stroke='#963' stroke-width='2'/><line x1='40' y1='61' x2='40' y2='92' stroke='#963' stroke-width='4'/><line x1='40' y1='70' x2='22' y2='52' stroke='#963' stroke-width='4'/><rect x='6' y='6' width='72' height='24' rx='12' fill='#fff' stroke='#922' stroke-width='2'/><text x='42' y='23' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#922'>¡Adiós!</text><text x='120' y='114' font-size='9' text-anchor='middle' font-family='sans-serif'>Waving goodbye to the school bus</text></svg>`;
const COLORS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 100'><circle cx='50' cy='42' r='26' fill='#d33'/><text x='50' y='88' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>rojo</text><circle cx='130' cy='42' r='26' fill='#36c'/><text x='130' y='88' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>azul</text><circle cx='210' cy='42' r='26' fill='#fc3'/><text x='210' y='88' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>amarillo</text></svg>`;
const ANIMALS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><ellipse cx='60' cy='58' rx='30' ry='20' fill='#999' stroke='#555' stroke-width='2'/><circle cx='88' cy='42' r='14' fill='#999' stroke='#555' stroke-width='2'/><polygon points='80,32 84,20 90,30' fill='#999' stroke='#555'/><polygon points='88,30 94,18 98,30' fill='#999' stroke='#555'/><path d='M30 58 q-12 -6 -8 -18' fill='none' stroke='#555' stroke-width='3'/><circle cx='84' cy='40' r='2' fill='#333'/><circle cx='93' cy='40' r='2' fill='#333'/><text x='62' y='100' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>gato</text><ellipse cx='190' cy='58' rx='34' ry='22' fill='#b86' stroke='#642' stroke-width='2'/><circle cx='222' cy='40' r='15' fill='#b86' stroke='#642' stroke-width='2'/><ellipse cx='214' cy='28' rx='5' ry='9' fill='#975' stroke='#642'/><ellipse cx='230' cy='28' rx='5' ry='9' fill='#975' stroke='#642'/><circle cx='218' cy='38' r='2' fill='#333'/><circle cx='227' cy='38' r='2' fill='#333'/><ellipse cx='223' cy='46' rx='3' ry='2' fill='#333'/><path d='M156 58 q-10 -10 -2 -18' fill='none' stroke='#642' stroke-width='3'/><text x='196' y='100' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>perro</text></svg>`;
const NAME_TAGS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><rect x='10' y='20' width='110' height='70' rx='8' fill='#fff' stroke='#369' stroke-width='3'/><rect x='10' y='20' width='110' height='22' rx='8' fill='#369'/><text x='65' y='36' font-size='10' text-anchor='middle' font-family='sans-serif' fill='#fff'>ME LLAMO</text><text x='65' y='72' font-size='16' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#369'>Ana</text><rect x='140' y='20' width='110' height='70' rx='8' fill='#fff' stroke='#922' stroke-width='3'/><rect x='140' y='20' width='110' height='22' rx='8' fill='#922'/><text x='195' y='36' font-size='10' text-anchor='middle' font-family='sans-serif' fill='#fff'>ME LLAMO</text><text x='195' y='72' font-size='16' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#922'>Leo</text><text x='130' y='106' font-size='9' text-anchor='middle' font-family='sans-serif'>Name tags: 'Me llamo' means 'my name is'</text></svg>`;
const CLASS_DOOR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><rect x='20' y='14' width='70' height='100' rx='4' fill='#a75' stroke='#642' stroke-width='3'/><circle cx='80' cy='66' r='4' fill='#fc3'/><rect x='34' y='28' width='42' height='30' rx='3' fill='#cef' stroke='#642'/><circle cx='150' cy='44' r='14' fill='#fc9' stroke='#963' stroke-width='2'/><path d='M143 40 a3 3 0 1 0 4 0 M153 40 a3 3 0 1 0 4 0' fill='#963'/><path d='M143 50 a9 7 0 0 0 14 0' fill='none' stroke='#963' stroke-width='2'/><line x1='150' y1='58' x2='150' y2='94' stroke='#963' stroke-width='4'/><line x1='150' y1='68' x2='130' y2='52' stroke='#963' stroke-width='4'/><circle cx='196' cy='58' r='11' fill='#eb9' stroke='#852' stroke-width='2'/><line x1='196' y1='69' x2='196' y2='98' stroke='#852' stroke-width='3'/><line x1='196' y1='78' x2='182' y2='68' stroke='#852' stroke-width='3'/><text x='120' y='116' font-size='9' text-anchor='middle' font-family='sans-serif'>Morning greeting at the classroom door</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-k-fall-2026",
  title: "World Languages (Spanish) · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "K",
  skillGraphRefs: ["actfl-world-languages-k-5"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Spanish words arrive with pictures, gestures, and native-speaker audio; learners respond by speaking the word, tapping the matching picture, or dragging words onto scenes. Every prompt models the word before asking for it.",
      supports: ["native-speaker audio for every Spanish word", "picture paired with every vocabulary item"],
      responseModes: ["verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One Spanish word is taught at a time with the English meaning spoken and shown; the learner hears the word twice and echoes it before any question, choice sets stay at two or three, and gestures accompany every word.",
      supports: [
        "hear-echo-then-answer routine before each item",
        "gesture paired with every word (wave for hola)",
        "reduced choice sets",
      ],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Speaking tasks accept a single Spanish word or an approximation ('ola', 'dios' for adiós); every vocabulary item can also be answered by pointing at the matching picture while the app voices the word.",
      supports: ["single-word and approximation scoring", "point-and-app-voices-it option on every item"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: greetings by waving or tapping the wave picture, vocabulary by tapping or dragging pictures, and name exchange by tapping a name card while the device speaks 'me llamo'. Comprehension, not pronunciation, is the evidence.",
      supports: ["wave/gesture recognized as a greeting response", "device speaks the Spanish word the learner taps"],
      responseModes: ["pointing", "selection", "gesture", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "The greeting exchange itself is the goal: a facilitator builds hello and goodbye routines with hand-over-hand waves at real arrivals and departures, pairs color and animal words with real objects placed in the learner's hands, and honors any wave, reach, or gaze as participation in the exchange.",
      supports: [
        "facilitated wave routine at real hellos and goodbyes",
        "real-object word pairing kit (red block, toy cat, cup)",
        "any wave, reach, or gaze honored as the exchange",
      ],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-hola-wave",
      kind: "inline_svg",
      src: HOLA_WAVE_SVG,
      alt: "Two smiling friends waving at each other with a speech bubble that says ¡Hola!",
    },
    {
      id: "img-adios-bus",
      kind: "inline_svg",
      src: ADIOS_BUS_SVG,
      alt: "A child waving goodbye to a yellow school bus with a speech bubble that says ¡Adiós!",
    },
    {
      id: "img-colors",
      kind: "inline_svg",
      src: COLORS_SVG,
      alt: "Three color circles with their Spanish names: a red circle labeled rojo, a blue circle labeled azul, and a yellow circle labeled amarillo.",
    },
    {
      id: "img-animals",
      kind: "inline_svg",
      src: ANIMALS_SVG,
      alt: "A gray cat labeled gato and a brown dog labeled perro.",
    },
    {
      id: "img-name-tags",
      kind: "inline_svg",
      src: NAME_TAGS_SVG,
      alt: "Two name tags reading ME LLAMO with the names Ana and Leo, and a caption explaining that 'me llamo' means 'my name is'.",
    },
    {
      id: "img-class-door",
      kind: "inline_svg",
      src: CLASS_DOOR_SVG,
      alt: "A teacher waving to a child at the classroom door for the morning greeting.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "wl-k-inst-01",
      title: "¡Hola! and ¡Adiós!",
      skillId: "actfl.world-languages.K.communication",
      type: "narration",
      phase: "instruction",
      prompt:
        "In Spanish, when friends meet, they wave and say ¡Hola! — that means hello. Say it with me: OH-lah. ¡Hola! And when it's time to go, they wave the other way and say ¡Adiós! — that means goodbye. Ah-dee-OHS. Watch: the friends meet — ¡Hola! The bus leaves — ¡Adiós! Hello is hola, goodbye is adiós. Wave hello right now — ¡Hola!",
      difficulty: "intro",
      assetRefs: ["img-hola-wave", "img-adios-bus"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hola = hello. Adiós = goodbye. Say 'hola' — or wave while the app says it.",
            responseMode: "single_word",
            supports: ["one word per screen with echo audio", "approximations like 'ola' accepted"],
          },
          NON_VERBAL: {
            prompt: "When you hear ¡Hola!, tap the waving friends. When you hear ¡Adiós!, tap the bus picture.",
            responseMode: "pointing",
            supports: ["pictures as tap targets for each word", "wave gesture also accepted as hello"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at every real arrival today, wave the learner's hand gently while saying ¡Hola!, and at every departure wave while saying ¡Adiós! Keep the same warm tone each time; honor any wave, arm lift, or look toward the person as the greeting.",
            responseMode: "gesture",
            supports: ["hand-over-hand wave at real hellos and goodbyes", "any wave, reach, or gaze honored as the exchange"],
          },
        },
      },
    },
    {
      id: "wl-k-inst-02",
      title: "Me llamo: telling your name",
      skillId: "actfl.world-languages.1.communication",
      type: "narration",
      phase: "instruction",
      prompt:
        "When a new friend asks ¿Cómo te llamas? they are asking 'what is your name?' You answer with Me llamo — 'my name is' — and then your name! Listen to Ana: 'Me llamo Ana.' Listen to Leo: 'Me llamo Leo.' Now touch your own name tag and say it with your name: Me llamo... you!",
      difficulty: "intro",
      assetRefs: ["img-name-tags"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "'Me llamo' means 'my name is.' Say just your name after the app says 'me llamo...'",
            responseMode: "single_word",
            supports: ["app speaks the frame, learner adds one word", "name accepted alone"],
          },
          NON_VERBAL: {
            prompt: "When you hear ¿Cómo te llamas?, tap YOUR name tag and the device will say 'me llamo' with your name.",
            responseMode: "selection",
            supports: ["personalized name tag as the answer button", "device voices the full phrase"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's photo name card. Ask ¿Cómo te llamas?, then guide the learner's hand to touch their own photo while you say 'me llamo' and their name warmly. Over repetitions, wait to see if the learner reaches for or looks at their photo when asked.",
            responseMode: "manipulation",
            supports: ["photo name card as a self-symbol", "ask-wait-honor routine with fading guidance"],
          },
        },
      },
    },
    {
      id: "wl-k-inst-03",
      title: "Color and animal words",
      skillId: "actfl.world-languages.2.communication",
      type: "narration",
      phase: "instruction",
      prompt:
        "Today's Spanish words are two colors and two animals. Rojo is red — touch the red circle. Azul is blue — touch the blue circle. And the animals: gato is cat — meow! Perro is dog — woof! Rojo, azul, gato, perro. Each word has a picture friend, and the picture never changes — that's how you'll remember.",
      difficulty: "intro",
      assetRefs: ["img-colors", "img-animals"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four words, one at a time: rojo (red), azul (blue), gato (cat), perro (dog). Point to each picture and echo the word if you can.",
            responseMode: "pointing",
            supports: ["point-first, echo-optional routine", "one word per screen"],
          },
          NON_VERBAL: {
            prompt: "Tap each picture as its Spanish word plays: rojo... azul... gato... perro.",
            responseMode: "pointing",
            supports: ["tap-along picture highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a red block in the learner's hands and say 'rojo' while they explore it; then a blue block for 'azul', a toy cat for 'gato', a toy dog for 'perro'. One object, one word, lots of time — the word rides on the object.",
            responseMode: "manipulation",
            supports: ["real-object word pairing kit", "one-object-one-word pacing with repetition"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "wl-k-guided-01",
      title: "What does hola mean?",
      skillId: "actfl.world-languages.K.communication",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The friends in the picture are waving and saying ¡Hola! Let's remember together — what does hola mean?",
      difficulty: "intro",
      assetRefs: ["img-hola-wave"],
      choices: [
        { id: "hello", label: "Hello", correct: true },
        { id: "goodbye", label: "Goodbye — that's adiós", correct: false },
        { id: "thanks", label: "Thank you — that's gracias", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "¡Hola! plays out loud. Tap the picture that shows what it means: waving hello.",
            responseMode: "selection",
            supports: ["picture answer choices", "audio replays on request"],
          },
        },
      },
    },
    {
      id: "wl-k-guided-02",
      title: "Say hola like you mean it",
      skillId: "actfl.world-languages.K.communication",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "A new friend just walked in — greet them in Spanish! Listen first: ¡Hola! Now wave and say it yourself.",
      expectedAnswer: "hola|ola",
      difficulty: "intro",
      assetRefs: ["img-hola-wave"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: ¡Hola! Your turn — one word.",
            responseMode: "single_word",
            supports: ["echo after the model", "'ola' approximation accepted"],
          },
          NON_VERBAL: {
            prompt: "A new friend walks in. Wave hello at the camera, or tap the hola bubble and the device will say it.",
            responseMode: "gesture",
            supports: ["wave recognized as the greeting", "tappable hola bubble speaks for the learner"],
          },
        },
      },
    },
    {
      id: "wl-k-guided-03",
      title: "Find rojo",
      skillId: "actfl.world-languages.2.communication",
      type: "tap",
      phase: "guided_practice",
      prompt: "Listen: ROJO. Ro-jo means red. Now tap the circle that is rojo!",
      difficulty: "intro",
      assetRefs: ["img-colors"],
      choices: [
        { id: "red", label: "The red circle", correct: true },
        { id: "blue", label: "The blue circle", correct: false },
        { id: "yellow", label: "The yellow circle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rojo. Tap it.",
            responseMode: "pointing",
            supports: ["single-word prompt audio", "circles enlarge as tap targets"],
          },
          NON_VERBAL: {
            prompt: "The word ROJO plays. Tap the matching color circle.",
            responseMode: "pointing",
            supports: ["large color targets", "word replays on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the red block and the blue block, one in each hand. Say 'rojo' warmly and wait. Honor a reach, grasp, or sustained look toward the red block; then celebrate with the word again — '¡rojo!'",
            responseMode: "gesture",
            supports: ["two-object choice with the target word", "reach-or-gaze honored as the answer"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "wl-k-form-01",
      title: "Check: the goodbye word",
      skillId: "actfl.world-languages.K.communication",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The school bus is leaving and your friend waves from the window. Which Spanish word do you call out?",
      difficulty: "core",
      assetRefs: ["img-adios-bus"],
      choices: [
        { id: "adios", label: "¡Adiós!", correct: true },
        { id: "hola", label: "¡Hola! — that word says hello", correct: false },
        { id: "gato", label: "Gato — that word means cat", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The bus is leaving. Tap the word bubble to wave goodbye — the device says it for you.",
            responseMode: "selection",
            supports: ["word bubbles speak on touch", "goodbye wave also accepted"],
          },
        },
      },
    },
    {
      id: "wl-k-form-02",
      title: "Check: find the gato",
      skillId: "actfl.world-languages.2.communication",
      type: "tap",
      phase: "formative_check",
      prompt: "Listen: GATO. Tap the animal the word names.",
      difficulty: "core",
      assetRefs: ["img-animals"],
      choices: [
        { id: "cat", label: "The cat", correct: true },
        { id: "dog", label: "The dog", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Gato. Tap it.",
            responseMode: "pointing",
            supports: ["single-word prompt audio", "animal sounds play on tap"],
          },
          NON_VERBAL: {
            prompt: "GATO plays out loud. Tap the matching animal.",
            responseMode: "pointing",
            supports: ["large animal targets", "word replays on request"],
          },
        },
      },
    },
    {
      id: "wl-k-form-03",
      title: "Check: answer the name question",
      skillId: "actfl.world-languages.1.communication",
      type: "voice",
      phase: "formative_check",
      prompt: "Here comes the question — answer it in Spanish! ¿Cómo te llamas?",
      expectedAnswer: "me llamo|me yamo|mellamo",
      difficulty: "core",
      assetRefs: ["img-name-tags"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "¿Cómo te llamas? Say 'me llamo' — or just your name.",
            responseMode: "single_word",
            supports: ["name alone accepted", "frame spoken by the app first"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "wl-k-reteach-01",
      title: "Reteach: the coming and going waves",
      skillId: "actfl.world-languages.K.communication",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn hello and goodbye a body way — with two different waves! The HOLA wave pulls your hand IN toward you, like inviting a friend closer: hola, come here! The ADIÓS wave pushes your hand away and side to side, like following the bus down the road: adiós, see you later! Your hands remember words your mouth forgets. Do the hola wave... now the adiós wave!",
      difficulty: "intro",
      assetRefs: ["img-adios-bus"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hola wave: hand comes in. Adiós wave: hand goes away. Do each wave when you hear its word.",
            responseMode: "gesture",
            supports: ["wave modeled on screen in a loop", "word plays with each wave"],
          },
          NON_VERBAL: {
            prompt: "Copy the two waves: in for hola, away for adiós. Wave at the camera when each word plays.",
            responseMode: "gesture",
            supports: ["camera wave recognition", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice only the two waves, hand-over-hand — pull gently in for hola, sweep gently away for adiós — while saying each word. Pair the in-wave with someone actually arriving and the away-wave with someone actually leaving, so the motion carries the meaning.",
            responseMode: "gesture",
            supports: ["hand-over-hand contrast waves", "waves paired with real arrivals and departures"],
          },
        },
      },
    },
    {
      id: "wl-k-reteach-02",
      title: "Reteach: color hunt around you",
      skillId: "actfl.world-languages.2.communication",
      type: "narration",
      phase: "reteach",
      prompt:
        "New way to remember colors — hunt for them in the real world! Look around the room you're in right now. Can you spot something rojo, like an apple or a crayon? Touch it and say ro-jo. Now something azul, like the sky in the window or a book? Touch it — a-zul. When the word sticks to YOUR things, it stays.",
      difficulty: "intro",
      assetRefs: ["img-colors"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find rojo in your room. Touch it. Say 'rojo' — or just touch and the app says it.",
            responseMode: "pointing",
            supports: ["touch-first, word-optional routine", "one color hunted at a time"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: gather two or three red things the learner loves (cup, ball, blanket). Offer each one, saying 'rojo' as the learner holds it. Keep the same words for the same objects all week so the sound and the familiar thing weave together.",
            responseMode: "manipulation",
            supports: ["favorite-object color set", "same word, same object, all week"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "wl-k-ind-01",
      title: "The word for dog",
      skillId: "actfl.world-languages.2.communication",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "All by yourself now: which Spanish word means DOG?",
      difficulty: "core",
      assetRefs: ["img-animals"],
      choices: [
        { id: "perro", label: "Perro", correct: true },
        { id: "gato", label: "Gato — that means cat", correct: false },
        { id: "rojo", label: "Rojo — that's a color word", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The dog barks on screen. Tap the word that names it — the device reads each word aloud.",
            responseMode: "selection",
            supports: ["words spoken on touch before choosing", "dog picture stays visible"],
          },
        },
      },
    },
    {
      id: "wl-k-ind-02",
      title: "Find azul on your own",
      skillId: "actfl.world-languages.2.communication",
      type: "tap",
      phase: "independent_practice",
      prompt: "Listen carefully: AZUL. No hints this time — tap the circle the word names.",
      difficulty: "core",
      assetRefs: ["img-colors"],
      choices: [
        { id: "blue", label: "The blue circle", correct: true },
        { id: "red", label: "The red circle", correct: false },
        { id: "yellow2", label: "The yellow circle at the end", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Azul. Tap it.",
            responseMode: "pointing",
            supports: ["single-word prompt audio", "circles enlarge as tap targets"],
          },
          NON_VERBAL: {
            prompt: "AZUL plays. Tap the color it names.",
            responseMode: "pointing",
            supports: ["large color targets", "word replays on request"],
          },
        },
      },
    },
    {
      id: "wl-k-ind-03",
      title: "Match every word to its picture",
      skillId: "actfl.world-languages.2.communication",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Four words, four pictures. Drag each Spanish word onto its picture: hola to the waving friends, gato to the cat, perro to the dog, rojo to the red circle.",
      difficulty: "core",
      assetRefs: ["img-hola-wave", "img-animals", "img-colors"],
      choices: [
        { id: "hola", label: "hola", value: "zone-wave" },
        { id: "gato", label: "gato", value: "zone-cat" },
        { id: "perro", label: "perro", value: "zone-dog" },
        { id: "rojo", label: "rojo", value: "zone-red" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each word to its picture. Words say themselves when you touch them.",
            responseMode: "manipulation",
            supports: ["words speak on touch", "one word offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the four word cards onto their pictures.",
            responseMode: "manipulation",
            supports: ["snap-to-picture assistance", "audio plays on each correct match"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out the toy cat and the red block. Say one word — 'gato' — and wait for the learner to reach, look, or hand you an object. Honor the choice, name it again, and swap in the next pair.",
            responseMode: "manipulation",
            supports: ["two-real-object word check", "reach-or-gaze honored, then word repeated"],
          },
        },
      },
    },
    {
      id: "wl-k-ind-04",
      title: "The school bus color",
      skillId: "actfl.world-languages.2.communication",
      type: "voice",
      phase: "independent_practice",
      prompt: "Think of the school bus. What color is it? Say that color's Spanish word!",
      expectedAnswer: "amarillo|amariyo|amarilo",
      difficulty: "stretch",
      assetRefs: ["img-adios-bus", "img-colors"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The bus is yellow. Yellow in Spanish — say it: a-ma-ri-llo.",
            responseMode: "single_word",
            supports: ["syllable-by-syllable model first", "approximations accepted"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "wl-k-trans-01",
      title: "The new neighbor's question",
      skillId: "actfl.world-languages.1.communication",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "A new kid moves in next door. They smile and ask you: ¿Cómo te llamas? What do they want to know?",
      difficulty: "stretch",
      choices: [
        { id: "name", label: "Your name", correct: true },
        { id: "age", label: "How old you are", correct: false },
        { id: "play", label: "Whether you want to play", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "¿Cómo te llamas? plays. Tap what the question asks for: the picture of a name tag.",
            responseMode: "selection",
            supports: ["picture answer choices (name tag, birthday cake, ball)", "question replays on request"],
          },
        },
      },
    },
    {
      id: "wl-k-trans-02",
      title: "Goodbye at grandma's door",
      skillId: "actfl.world-languages.K.communication",
      type: "voice",
      phase: "transfer",
      prompt:
        "You're leaving grandma's house and she waves from the door. Wave back and say the Spanish goodbye word!",
      expectedAnswer: "adios|adiós|a dios",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Leaving grandma's. Wave and say it: adiós — or just 'dios' works too.",
            responseMode: "single_word",
            supports: ["approximation accepted", "wave plus word modeled first"],
          },
          NON_VERBAL: {
            prompt: "Grandma waves from the door. Do your away-wave at the camera, or tap the adiós bubble to say it.",
            responseMode: "gesture",
            supports: ["away-wave recognized as the response", "tappable adiós bubble speaks for the learner"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "wl-k-summ-01",
      title: "The morning door greeting",
      skillId: "actfl.world-languages.K.communication",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "It's morning. You walk up to the classroom door and your teacher smiles and waves at you. Which Spanish word fits this moment?",
      difficulty: "core",
      assetRefs: ["img-class-door"],
      choices: [
        { id: "hola", label: "¡Hola!", correct: true },
        { id: "adios", label: "¡Adiós! — that's the leaving word", correct: false },
        { id: "perro", label: "Perro — that's the word for dog", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "greeting-selection",
            description: "Selects the greeting that matches an arrival moment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a non-greeting word, or picks adiós for an arrival.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses hola after hearing both greeting words replayed with their scenes.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses hola for the arrival on the first try.",
              },
            ],
          },
          {
            id: "usage",
            description: "Uses the greeting in the exchange (follow-up: says it or waves it to the teacher)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not produce a word or wave for the moment." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Waves or says an approximation of hola with a model.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously says hola (or waves the hola wave) to complete the greeting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Morning at the classroom door — the teacher waves. Tap the word bubble that fits, and it speaks for you.",
            responseMode: "selection",
            supports: ["word bubbles speak on touch", "hola wave also accepted as the answer"],
          },
        },
      },
    },
    {
      id: "wl-k-summ-02",
      title: "Show all your Spanish words",
      skillId: "actfl.world-languages.2.communication",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Time to show everything! Drag all five words home: rojo, azul, and amarillo to their color circles, and gato and perro to their animals.",
      difficulty: "stretch",
      assetRefs: ["img-colors", "img-animals"],
      choices: [
        { id: "rojo", label: "rojo", value: "zone-red-circle" },
        { id: "azul", label: "azul", value: "zone-blue-circle" },
        { id: "amarillo", label: "amarillo", value: "zone-yellow-circle" },
        { id: "gato", label: "gato", value: "zone-cat-picture" },
        { id: "perro", label: "perro", value: "zone-dog-picture" },
      ],
      rubric: {
        criteria: [
          {
            id: "vocabulary-accuracy",
            description: "Matches Spanish words to the correct pictures",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Two or fewer of the five words placed correctly.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Three or four correct, or all five correct with one self-correction.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All five words placed correctly on the first attempt.",
              },
            ],
          },
          {
            id: "independence-level",
            description: "Prompting needed to complete the matching (independence scale)",
            levels: [
              {
                score: 1,
                label: "Full prompt",
                descriptor: "Adult guides the learner's hand or points to each target zone.",
              },
              {
                score: 2,
                label: "Partial prompt",
                descriptor: "Learner matches after word-audio replays or a gesture toward one zone.",
              },
              {
                score: 3,
                label: "Independent",
                descriptor: "Learner matches all words with no replays or gestures needed.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag all five word cards to their pictures — colors and animals.",
            responseMode: "manipulation",
            supports: ["snap-to-picture assistance", "each word speaks on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run the object check with all four familiar objects — red block, blue block, toy cat, toy dog — one target word at a time, two objects offered per trial. Record which words draw a reliable reach or gaze across trials for the portfolio.",
            responseMode: "manipulation",
            supports: ["two-object trials across the word set", "reach-or-gaze recording sheet for the portfolio"],
          },
        },
      },
    },
    {
      id: "wl-k-summ-03",
      title: "The whole hello: greet and give your name",
      skillId: "actfl.world-languages.1.communication",
      type: "voice",
      phase: "summative",
      prompt:
        "Big finish! A new friend comes over and asks: ¿Cómo te llamas? Do the whole exchange in Spanish: say hola, then tell them your name with me llamo.",
      expectedAnswer: "hola me llamo|hola me yamo|ola me llamo|ola me yamo",
      difficulty: "stretch",
      assetRefs: ["img-name-tags"],
      rubric: {
        criteria: [
          {
            id: "exchange-completeness",
            description: "Produces both parts of the exchange: greeting and name phrase",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Produces neither part, or only an English response.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Produces one part (hola alone, or me llamo plus name alone).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Produces both: a greeting and 'me llamo' with their name, in order.",
              },
            ],
          },
          {
            id: "intelligibility",
            description: "Spanish words are recognizable to a listener",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Words are not recognizable as the target Spanish.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Close approximations ('ola', 'me yamo') a friendly listener would understand.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both phrases clearly recognizable as hola and me llamo.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two turns: say 'hola'... now say your name after the app says 'me llamo'. That's the whole exchange!",
            responseMode: "single_word",
            evidenceClaim: { demand: "cued_formulation", note: "Two cued turns ('hola', then the learner's name after the app supplies 'me llamo'): evidences the exchange with the frame supplied, not independent production of 'me llamo'." },
            supports: ["exchange split into two recorded turns", "app carries the frame, learner adds the words"],
          },
        },
      },
    },
  ],
};

export const worldLanguagesKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "actfl.world-languages.K.communication",
    "actfl.world-languages.1.communication",
    "actfl.world-languages.2.communication",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete 20-activity novice Spanish sequence — greetings (hola/adiós) with paired gestures, the name exchange (¿Cómo te llamas? / me llamo), and familiar words (rojo, azul, amarillo, gato, perro) — through instruction, guided and independent practice, formative checks, reteaching (contrast waves, real-object color hunts), transfer to home and neighborhood, and rubric-scored summative evidence including a full greeting-plus-name exchange. All five functioning levels are served with authored variants, including facilitated wave routines and real-object word pairing for PRE_SYMBOLIC learners, with six checksum-verified inline-SVG assets.",
});
