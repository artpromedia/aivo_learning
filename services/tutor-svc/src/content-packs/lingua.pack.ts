/**
 * Lingua — World Languages, ACTFL Novice Low (grade 6) starter pack.
 *
 * Complete authored instructional sequence for the `lingua` world-languages
 * tutor, anchored on the ACTFL Novice-Low slice from
 * `@aivo/skill-graphs/seeds/actfl-world-languages-novice-low`, with Spanish
 * as the target language. The arc teaches greetings and introductions,
 * asking and answering the three survival questions (name, age, where you
 * live), reading familiar words on a café menu, recognizing a cultural
 * product (papel picado), and comparing Spanish to English through
 * cognates: direct instruction → guided practice → independent practice
 * with formative checks → reteaching → transfer to real settings →
 * summative evidence. Middle-school register throughout.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const GREETINGS_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 110'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='102' height='96' rx='6'/><rect x='114' y='2' width='102' height='96' rx='6'/><rect x='226' y='2' width='102' height='96' rx='6'/></g><line x1='10' y1='52' x2='96' y2='52' stroke='#795' stroke-width='3'/><path d='M33 52 a20 20 0 0 1 40 0 z' fill='#fc3' stroke='#e8a000' stroke-width='2'/><g stroke='#e8a000' stroke-width='2'><line x1='53' y1='22' x2='53' y2='29'/><line x1='36' y1='30' x2='41' y2='35'/><line x1='70' y1='30' x2='65' y2='35'/></g><text x='12' y='74' font-size='12' fill='#333' font-family='sans-serif'>¡Buenos días!</text><text x='24' y='90' font-size='10' fill='#777' font-family='sans-serif'>morning</text><circle cx='165' cy='36' r='17' fill='#fc3' stroke='#e8a000' stroke-width='2'/><g stroke='#e8a000' stroke-width='2'><line x1='165' y1='8' x2='165' y2='15'/><line x1='141' y1='36' x2='148' y2='36'/><line x1='182' y1='36' x2='189' y2='36'/><line x1='149' y1='20' x2='154' y2='25'/><line x1='181' y1='20' x2='176' y2='25'/></g><text x='120' y='74' font-size='12' fill='#333' font-family='sans-serif'>¡Buenas tardes!</text><text x='134' y='90' font-size='10' fill='#777' font-family='sans-serif'>afternoon</text><path d='M290 20 a17 17 0 1 0 8 32 a14 14 0 1 1 -8 -32' fill='#ffd76e' stroke='#c9a53f' stroke-width='2'/><g fill='#fff'><circle cx='247' cy='24' r='2'/><circle cx='258' cy='44' r='1.5'/><circle cx='245' cy='54' r='2'/></g><rect x='228' y='4' width='98' height='58' fill='#1b2a5e' opacity='0.25'/><text x='230' y='74' font-size='12' fill='#333' font-family='sans-serif'>¡Buenas noches!</text><text x='250' y='90' font-size='10' fill='#777' font-family='sans-serif'>night</text></svg>`;
const CAFE_MENU_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 180'><rect x='4' y='4' width='202' height='172' rx='10' fill='#fdf6e3' stroke='#8a6d3b' stroke-width='3'/><text x='48' y='30' font-size='18' fill='#8a4513' font-family='serif'>Café Sol</text><line x1='20' y1='40' x2='190' y2='40' stroke='#8a6d3b' stroke-width='2'/><text x='20' y='64' font-size='14' fill='#333' font-family='sans-serif'>agua</text><text x='150' y='64' font-size='14' fill='#333' font-family='sans-serif'>$10</text><text x='20' y='88' font-size='14' fill='#333' font-family='sans-serif'>jugo de manzana</text><text x='150' y='88' font-size='14' fill='#333' font-family='sans-serif'>$18</text><text x='20' y='112' font-size='14' fill='#333' font-family='sans-serif'>pan</text><text x='150' y='112' font-size='14' fill='#333' font-family='sans-serif'>$15</text><text x='20' y='136' font-size='14' fill='#333' font-family='sans-serif'>sopa</text><text x='150' y='136' font-size='14' fill='#333' font-family='sans-serif'>$25</text><text x='20' y='160' font-size='14' fill='#333' font-family='sans-serif'>ensalada</text><text x='150' y='160' font-size='14' fill='#333' font-family='sans-serif'>$30</text></svg>`;
const DIALOGUE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 130'><circle cx='45' cy='95' r='20' fill='#fcd7a0' stroke='#b5813c' stroke-width='2'/><path d='M25 95 a20 20 0 0 1 40 0' fill='#5b4632'/><circle cx='275' cy='95' r='20' fill='#e8b98a' stroke='#a97a4a' stroke-width='2'/><path d='M255 95 a20 20 0 0 1 40 0' fill='#2e2a26'/><rect x='10' y='8' width='150' height='44' rx='10' fill='#e8f2ff' stroke='#4a7fbf' stroke-width='2'/><path d='M40 52 l6 14 l10 -14 z' fill='#e8f2ff' stroke='#4a7fbf' stroke-width='2'/><text x='20' y='26' font-size='12' fill='#123' font-family='sans-serif'>¡Hola!</text><text x='20' y='44' font-size='12' fill='#123' font-family='sans-serif'>¿Cómo te llamas?</text><rect x='175' y='8' width='134' height='44' rx='10' fill='#ffeede' stroke='#bf7a4a' stroke-width='2'/><path d='M270 52 l-6 14 l-10 -14 z' fill='#ffeede' stroke='#bf7a4a' stroke-width='2'/><text x='185' y='34' font-size='12' fill='#321' font-family='sans-serif'>Me llamo Ana.</text></svg>`;
const QUESTION_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='102' height='112' rx='8'/><rect x='114' y='2' width='102' height='112' rx='8'/><rect x='226' y='2' width='102' height='112' rx='8'/></g><text x='16' y='28' font-size='15' fill='#125' font-family='sans-serif'>¿Cómo te</text><text x='16' y='46' font-size='15' fill='#125' font-family='sans-serif'>llamas?</text><rect x='24' y='62' width='58' height='30' rx='4' fill='#fdd' stroke='#b66'/><text x='30' y='82' font-size='11' fill='#733' font-family='sans-serif'>HELLO my</text><text x='128' y='28' font-size='15' fill='#125' font-family='sans-serif'>¿Cuántos años</text><text x='128' y='46' font-size='15' fill='#125' font-family='sans-serif'>tienes?</text><rect x='134' y='60' width='24' height='34' rx='3' fill='#fce8b8' stroke='#b90'/><path d='M146 60 v-6 m0 0 l-4 4 m4 -4 l4 4' stroke='#b90' fill='none'/><text x='164' y='84' font-size='18' fill='#a60' font-family='sans-serif'>12</text><text x='240' y='28' font-size='15' fill='#125' font-family='sans-serif'>¿Dónde</text><text x='240' y='46' font-size='15' fill='#125' font-family='sans-serif'>vives?</text><rect x='250' y='72' width='40' height='24' fill='#cfe8cf' stroke='#585'/><polygon points='245,72 270,54 295,72' fill='#8b5a2b'/><rect x='265' y='82' width='10' height='14' fill='#585'/></svg>`;
const FIESTA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><line x1='0' y1='14' x2='300' y2='14' stroke='#555' stroke-width='2'/><g stroke-width='1.5'><rect x='12' y='16' width='44' height='54' fill='#f66' stroke='#a22'/><rect x='72' y='16' width='44' height='54' fill='#6cf' stroke='#26a'/><rect x='132' y='16' width='44' height='54' fill='#fc6' stroke='#a72'/><rect x='192' y='16' width='44' height='54' fill='#9d6' stroke='#472'/><rect x='252' y='16' width='44' height='54' fill='#e7a' stroke='#a27'/></g><g fill='#fff'><polygon points='34,30 40,40 34,50 28,40'/><polygon points='94,30 100,40 94,50 88,40'/><polygon points='154,30 160,40 154,50 148,40'/><polygon points='214,30 220,40 214,50 208,40'/><polygon points='274,30 280,40 274,50 268,40'/><circle cx='34' cy='60' r='4'/><circle cx='94' cy='60' r='4'/><circle cx='154' cy='60' r='4'/><circle cx='214' cy='60' r='4'/><circle cx='274' cy='60' r='4'/></g><ellipse cx='90' cy='96' rx='16' ry='13' fill='#d33' stroke='#822' stroke-width='2'/><rect x='104' y='92' width='26' height='8' rx='4' fill='#a86' stroke='#653'/><ellipse cx='195' cy='96' rx='16' ry='13' fill='#2a9' stroke='#166' stroke-width='2'/><rect x='163' y='92' width='26' height='8' rx='4' fill='#a86' stroke='#653'/></svg>`;
const WORD_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 130'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='4' y='6' width='150' height='50' rx='8'/><rect x='166' y='6' width='150' height='50' rx='8'/><rect x='4' y='70' width='150' height='50' rx='8'/><rect x='166' y='70' width='150' height='50' rx='8'/></g><text x='22' y='36' font-size='17' fill='#125' font-family='sans-serif'>chocolate</text><text x='184' y='36' font-size='17' fill='#125' font-family='sans-serif'>animal</text><text x='22' y='100' font-size='17' fill='#125' font-family='sans-serif'>pan</text><text x='184' y='100' font-size='17' fill='#125' font-family='sans-serif'>agua</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "lingua-world-languages-nl-starter",
  title: "Lingua — World Languages Novice Low Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  gradeBand: "6",
  skillGraphRefs: ["actfl-world-languages-novice-low"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Spanish is presented with audio, print, and a picture anchor together; learners respond in short spoken Spanish phrases or by selecting, and every new phrase is modeled with syllable-level pronunciation first.",
      supports: ["native-speaker audio model on every Spanish phrase", "print + picture shown with all audio"],
      responseModes: ["verbal", "selection", "text"],
    },
    SUPPORTED: {
      description:
        "New Spanish is chunked to one phrase at a time with an English gloss on request, slowed audio replays, and sentence starters (Me llamo ___) so learners always have a frame to complete.",
      supports: ["slowed replay and English gloss on request", "sentence frames for every speaking task"],
      responseModes: ["verbal", "single_word", "selection"],
    },
    LOW_VERBAL: {
      description:
        "Speaking tasks reduce to one key Spanish word (hola, adiós, agua) or a point to the printed phrase; comprehension is shown by matching Spanish to pictures rather than producing sentences.",
      supports: ["one-word Spanish targets with approximation scoring", "point-to-phrase alternative on speaking items"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable without speech: learners show comprehension by tapping the matching picture, word card, or menu line, and greeting turns are completed with a wave or a tapped phrase card the tutor voices aloud.",
      supports: ["phrase cards the tutor voices when tapped", "picture-matching versions of every speaking task"],
      responseModes: ["selection", "pointing", "gesture", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "Spanish becomes part of real routines: the facilitator pairs hola and adiós with greeting gestures, and pairs food words with the real cup and bread they name, honoring a reach, wave, or sustained look as participation in the language.",
      supports: ["greeting-routine and real-object pairing scripts for facilitators", "same Spanish audio at every repetition so words become predictable cues"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-greetings-chart",
      kind: "inline_svg",
      src: GREETINGS_CHART_SVG,
      alt: "A three-panel time-of-day greeting chart: a rising sun with '¡Buenos días!' (morning), a high sun with '¡Buenas tardes!' (afternoon), and a moon with stars with '¡Buenas noches!' (night).",
    },
    {
      id: "img-cafe-menu",
      kind: "inline_svg",
      src: CAFE_MENU_SVG,
      alt: "A café menu board titled 'Café Sol' listing agua $10, jugo de manzana $18, pan $15, sopa $25, and ensalada $30.",
    },
    {
      id: "img-dialogue",
      kind: "inline_svg",
      src: DIALOGUE_SVG,
      alt: "Two students talking with speech bubbles: one asks '¡Hola! ¿Cómo te llamas?' and the other answers 'Me llamo Ana.'",
    },
    {
      id: "img-question-cards",
      kind: "inline_svg",
      src: QUESTION_CARDS_SVG,
      alt: "Three question cards with picture clues: '¿Cómo te llamas?' with a name tag, '¿Cuántos años tienes?' with a birthday candle and the number 12, and '¿Dónde vives?' with a house.",
    },
    {
      id: "img-fiesta",
      kind: "inline_svg",
      src: FIESTA_SVG,
      alt: "A string of five colorful papel picado paper banners with cut-out diamond and circle patterns, above two maracas.",
    },
    {
      id: "img-word-cards",
      kind: "inline_svg",
      src: WORD_CARDS_SVG,
      alt: "Four Spanish word cards in a grid: chocolate, animal, pan, and agua.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "lingua-inst-01",
      title: "Greetings around the clock",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      phase: "instruction",
      prompt:
        "Your first Spanish superpower: greeting people. 'Hola' (OH-la) works any time, like 'hi'. For the time of day, Spanish speakers say '¡Buenos días!' in the morning, '¡Buenas tardes!' in the afternoon, and '¡Buenas noches!' at night. To introduce yourself, use 'Me llamo...' (may YAH-mo) — 'my name is'. Listen to me meet someone: '¡Buenos días! Me llamo Lingua.' Now the greeting chart is yours — match the sun and moon to each phrase.",
      difficulty: "intro",
      assetRefs: ["img-greetings-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One word opens every door: 'hola'. Listen: OH-la. Point to each panel as its greeting plays, and try 'hola' once if you like.",
            responseMode: "pointing",
            supports: ["one chart panel highlighted at a time", "single-word imitation invited, never required"],
          },
          NON_VERBAL: {
            prompt: "Each greeting plays while its sky lights up — morning sun, afternoon sun, night moon. Tap the panel that matches what you hear.",
            responseMode: "pointing",
            supports: ["tap-along panel highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make 'hola' a real greeting ritual. Each time someone joins the learner's space, say '¡Hola!' with a big wave, then pause and offer your hand. A wave, reach, or look back is the learner's hola — return it every time so the word predicts connection.",
            responseMode: "gesture",
            supports: ["consistent hola-plus-wave greeting ritual", "facilitator script pairing the same audio with every arrival"],
          },
        },
      },
    },
    {
      id: "lingua-inst-02",
      title: "The three survival questions",
      skillId: "actfl.nl.com.ask",
      type: "narration",
      phase: "instruction",
      prompt:
        "Three questions unlock almost every first conversation in Spanish. One: '¿Cómo te llamas?' — what's your name? Answer: 'Me llamo' + your name. Two: '¿Cuántos años tienes?' — how old are you? Answer: 'Tengo' + number + 'años' — 'Tengo doce años' means I'm twelve. Three: '¿Dónde vives?' — where do you live? Answer: 'Vivo en' + your town. Notice the pattern: each answer recycles a word from its question — llamas/llamo, tienes/tengo, vives/vivo. That echo is your cheat code.",
      difficulty: "intro",
      assetRefs: ["img-question-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three question cards: name (¿Cómo?), age (¿Cuántos?), home (¿Dónde?). Point to each card as it plays. Say any key word you can.",
            responseMode: "pointing",
            supports: ["picture clue enlarged with each question", "key word only — no full sentences asked for"],
          },
          NON_VERBAL: {
            prompt: "Each question card lights up with its picture clue — name tag, birthday candle, house. Tap the card that matches the question you hear.",
            responseMode: "pointing",
            supports: ["picture-clue matching instead of speaking", "question audio replays on request"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "lingua-guided-01",
      title: "Introduce yourself",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "A new classmate says: '¡Hola! ¿Cómo te llamas?' Use the frame we learned — say 'Me llamo' and then your name. I'll listen for the 'me llamo' part.",
      expectedAnswer: "me llamo|me yamo|mi nombre es",
      difficulty: "core",
      assetRefs: ["img-dialogue"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The frame says 'Me llamo ___'. Say just your name to finish it — I'll say the 'me llamo' part for you.",
            responseMode: "single_word",
            evidenceClaim: { demand: "cued_formulation", note: "The learner supplies only their name; the app says 'me llamo': evidences completing the frame, not producing it." },
            supports: ["tutor voices the sentence frame", "learner completes with a single word (their name)"],
          },
        },
      },
    },
    {
      id: "lingua-guided-02",
      title: "Nine at night",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "It's 9:00 p.m. and you're greeting your neighbor as the stars come out. Check the chart: which greeting fits?",
      difficulty: "core",
      assetRefs: ["img-greetings-chart"],
      choices: [
        { id: "noches", label: "¡Buenas noches!", correct: true },
        { id: "dias", label: "¡Buenos días!", correct: false },
        { id: "tardes", label: "¡Buenas tardes!", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Nighttime. Stars out. Tap the night greeting.",
            responseMode: "selection",
            supports: ["greetings spoken aloud on touch", "moon panel of the chart highlighted as a clue"],
          },
          NON_VERBAL: {
            prompt: "The sky shows stars and a moon. Tap the greeting that goes with that sky.",
            responseMode: "selection",
            supports: ["chart panels beside the answer choices", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "lingua-guided-03",
      title: "Match question to answer",
      skillId: "actfl.nl.com.ask",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Remember the echo pattern — each answer recycles a word from its question. Match each Spanish question to the answer that echoes it.",
      difficulty: "core",
      assetRefs: ["img-question-cards"],
      choices: [
        { id: "q-name", label: "¿Cómo te llamas?", value: "Me llamo Ana." },
        { id: "q-age", label: "¿Cuántos años tienes?", value: "Tengo doce años." },
        { id: "q-live", label: "¿Dónde vives?", value: "Vivo en Chicago." },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Match the pairs that share a word: llamas–llamo, tienes–tengo, vives–vivo. Drag each question to its echo.",
            responseMode: "manipulation",
            supports: ["shared word highlighted in both cards", "one pair presented at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each question card onto the answer card that repeats one of its words.",
            responseMode: "manipulation",
            supports: ["matching words shown in bold in both cards", "snap-to-match assistance"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "lingua-form-01",
      title: "Check: what is your pen pal asking?",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your pen pal from Oaxaca writes: '¿Cuántos años tienes?' What do they want to know?",
      difficulty: "core",
      choices: [
        { id: "age", label: "How old you are", correct: true },
        { id: "live", label: "Where you live", correct: false },
        { id: "name", label: "What your name is", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "'¿Cuántos años tienes?' — tap what it asks.",
            responseMode: "selection",
            supports: ["question card with birthday-candle clue shown", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Listen to the question, then tap the picture clue it matches: birthday candle, house, or name tag.",
            responseMode: "selection",
            supports: ["picture-clue answer choices", "audio replay on request"],
          },
        },
      },
    },
    {
      id: "lingua-form-02",
      title: "Check: jugo de manzana",
      skillId: "actfl.nl.interp.menu",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Scan the Café Sol menu and find 'jugo de manzana' for $18. Which drink would arrive at your table?",
      difficulty: "core",
      assetRefs: ["img-cafe-menu"],
      choices: [
        { id: "juice", label: "Apple juice", correct: true },
        { id: "soda", label: "Orange soda", correct: false },
        { id: "milk", label: "A glass of milk", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find 'jugo de manzana' on the menu. Tap the drink it means.",
            responseMode: "selection",
            supports: ["menu line highlighted", "drink pictures as answer choices"],
          },
          NON_VERBAL: {
            prompt: "The menu line 'jugo de manzana' is glowing. Tap the picture of the drink it names.",
            responseMode: "selection",
            supports: ["picture answer choices", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "lingua-form-03",
      title: "Check: say goodbye",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      phase: "formative_check",
      prompt: "Class is ending and I'm heading out the door. Send me off in Spanish — say goodbye.",
      expectedAnswer: "adiós|adios|hasta luego|chao|chau",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "I'm leaving. Say 'adiós'.",
            responseMode: "single_word",
            supports: ["one-word target with approximation scoring", "model replay on request"],
          },
          NON_VERBAL: {
            prompt: "I'm leaving! Wave goodbye, or tap the 'adiós' card so I hear it.",
            responseMode: "gesture",
            supports: ["wave or card tap accepted as the goodbye", "tutor voices the tapped card"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build an adiós ritual. Whenever anyone leaves the learner's space, say '¡Adiós!' with a slow wave, then gently pause. Any wave, arm lift, or look toward the door is the learner's adiós — narrate it back ('¡Adiós! You said goodbye!').",
            responseMode: "gesture",
            supports: ["consistent adiós-plus-wave leaving ritual", "same audio cue at every departure"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "lingua-reteach-01",
      title: "Reteach: greetings in slow motion",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      phase: "reteach",
      prompt:
        "Mixing up the greetings? Let's rebuild them syllable by syllable, with the sky as your anchor. Sun coming UP — BWEH-nos DEE-as. 'Días' means days, and mornings start the day. Sun already HIGH — BWEH-nas TAR-des. 'Tardes' sounds like 'tardy' — the day is running late. Moon OUT — BWEH-nas NO-ches. 'Noches' — think 'nocturnal', animals of the night. Say each one slowly while you touch its sky.",
      difficulty: "intro",
      assetRefs: ["img-greetings-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sun up: días. Sun high: tardes. Moon: noches. Touch each sky and try just its last word.",
            responseMode: "single_word",
            supports: ["one syllable modeled at a time", "final-word-only production accepted"],
          },
          NON_VERBAL: {
            prompt: "Touch the rising sun when you hear 'días', the high sun for 'tardes', the moon for 'noches'.",
            responseMode: "pointing",
            supports: ["listen-and-touch matching in slowed audio", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "lingua-reteach-02",
      title: "Reteach: be a word detective",
      skillId: "actfl.nl.interp.menu",
      type: "narration",
      phase: "reteach",
      prompt:
        "Feeling lost on the menu? Here's the Novice-Low secret: you never need every word — you need the words you KNOW. Be a detective. Clue one: cognates, words that look like English. 'Sopa' looks like soup... because it is! Clue two: words we've already met — agua, pan. Clue three: prices and pictures tell you it's food, not a math test. Skip what you don't know. Circle what you do. That's real reading in a new language.",
      difficulty: "intro",
      assetRefs: ["img-cafe-menu"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Detective time. Find 'sopa' on the menu. It looks like 'soup'. Point to it and say 'sopa' if you can.",
            responseMode: "pointing",
            supports: ["one clue word hunted at a time", "single-word production optional"],
          },
          NON_VERBAL: {
            prompt: "Be a word detective: tap every menu word that looks like an English word you know.",
            responseMode: "pointing",
            supports: ["tapped words glow and speak", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "lingua-ind-01",
      title: "Order water at Café Sol",
      skillId: "actfl.nl.interp.menu",
      type: "tap",
      phase: "independent_practice",
      prompt: "You're at Café Sol on a hot afternoon and you just want water. Tap the menu word you'd point to for the server.",
      difficulty: "core",
      assetRefs: ["img-cafe-menu"],
      choices: [
        { id: "agua", label: "agua", correct: true },
        { id: "pan", label: "pan", correct: false },
        { id: "sopa", label: "sopa", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "You want water. Tap 'agua' on the menu.",
            responseMode: "selection",
            supports: ["menu words spoken on touch", "water-glass picture beside the target"],
          },
          NON_VERBAL: {
            prompt: "Thirsty! Tap the menu word for water so the server knows.",
            responseMode: "selection",
            supports: ["menu lines as large tap targets", "tapped word is voiced to the server character"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at drink time, hold up a real cup of water and a cracker. Say 'agua' while lifting the cup, wait, and honor a reach or gaze toward either item — always naming the water 'agua' so the Spanish word rides along with the real routine.",
            responseMode: "gesture",
            supports: ["real drink-choice routine with consistent Spanish labels", "reach-or-gaze choice honored immediately"],
          },
        },
      },
    },
    {
      id: "lingua-ind-02",
      title: "Your turn to ask",
      skillId: "actfl.nl.com.ask",
      type: "voice",
      phase: "independent_practice",
      prompt: "Flip the script — now YOU interview ME. Ask me where I live, in Spanish.",
      expectedAnswer: "dónde vives|donde vives|¿dónde vives?",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ask me about my home: say the key word '¿dónde?' while pointing at the house card.",
            responseMode: "single_word",
            supports: ["key question word accepted as the full ask", "house card shown as the meaning anchor"],
          },
        },
      },
    },
    {
      id: "lingua-ind-03",
      title: "What is papel picado?",
      skillId: "actfl.nl.cultures.product",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "At a fiesta in Mexico, you look up and see papel picado strung across the street, fluttering over the maracas players. What is papel picado?",
      difficulty: "core",
      assetRefs: ["img-fiesta"],
      choices: [
        { id: "banners", label: "Colorful cut-paper banners hung for celebrations", correct: true },
        { id: "stew", label: "A spicy stew served at parties", correct: false },
        { id: "dance", label: "A partner dance with stomping steps", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Papel picado — find it in the fiesta picture and tap what it is.",
            responseMode: "selection",
            supports: ["banners highlighted in the picture", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the part of the fiesta picture that shows papel picado.",
            responseMode: "pointing",
            supports: ["picture regions as tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "lingua-ind-04",
      title: "Cognate sort",
      skillId: "actfl.nl.compare.languages",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Some Spanish words are near-twins of English words — cognates. Others you just have to learn. Sort the four word cards: drag the look-alikes to LOOKS LIKE ENGLISH and the rest to BRAND-NEW WORD.",
      difficulty: "core",
      assetRefs: ["img-word-cards"],
      choices: [
        { id: "chocolate", label: "chocolate", value: "zone-cognate" },
        { id: "animal", label: "animal", value: "zone-cognate" },
        { id: "pan", label: "pan", value: "zone-new" },
        { id: "agua", label: "agua", value: "zone-new" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Twins or not? Drag each word card: English look-alikes to one side, new words to the other.",
            responseMode: "manipulation",
            supports: ["one card offered at a time", "cards spoken aloud in both languages on touch"],
          },
          NON_VERBAL: {
            prompt: "Drag each Spanish card next to its English twin if it has one; drag the rest to the new-words box.",
            responseMode: "manipulation",
            supports: ["English twin cards displayed in the cognate zone", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "lingua-ind-05",
      title: "Use the look-alike clue",
      skillId: "actfl.nl.compare.languages",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You spot the word 'música' on a Spanish playlist. It looks almost exactly like an English word. What's the smartest Novice-Low move?",
      difficulty: "stretch",
      choices: [
        { id: "clue", label: "Use the English look-alike 'music' as a clue to its meaning", correct: true },
        { id: "never", label: "Ignore the resemblance — Spanish words never overlap with English", correct: false },
        { id: "opposite", label: "Assume look-alike words always mean something completely different", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "'Música' looks like an English word. Tap the strategy card that uses that clue.",
            responseMode: "selection",
            supports: ["strategy cards with icons (lightbulb, X, question mark)", "choices read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "lingua-trans-01",
      title: "Greet someone in real life",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      phase: "transfer",
      prompt:
        "Take Spanish outside this app today: greet someone at home or at school in Spanish — the right greeting for the time of day, plus 'Me llamo...' if they don't know you. Then come back and tell me exactly what you said and how it went.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "greeting-appropriateness",
            description: "Chooses a greeting that fits the time of day (or the all-purpose hola)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Greeting missing or mismatched (buenos días at night) with no self-correction." },
              { score: 2, label: "Developing", descriptor: "Appropriate greeting chosen after checking the chart or being reminded." },
              { score: 3, label: "Secure", descriptor: "Appropriate greeting chosen independently and reported accurately." },
            ],
          },
          {
            id: "comprehensibility",
            description: "The Spanish produced would be understood by a sympathetic listener",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Reported phrase is not recognizable as the target Spanish." },
              { score: 2, label: "Developing", descriptor: "Recognizable with effort; key syllables present (bwe-nos, ya-mo)." },
              { score: 3, label: "Secure", descriptor: "Clearly recognizable greeting and introduction a native speaker would follow." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mission: say 'hola' to one real person today. Come back and tell me who — one word, their name, is enough.",
            responseMode: "single_word",
            supports: ["single-word mission and single-word report", "hola audio model to rehearse before trying"],
          },
          NON_VERBAL: {
            prompt: "Mission: greet one real person with a wave while your 'hola' card plays. Back here, tap who you greeted: family, friend, or teacher.",
            responseMode: "selection",
            supports: ["voiced hola card to carry on the device", "who-did-you-greet picture choices for the report"],
          },
        },
      },
    },
    {
      id: "lingua-trans-02",
      title: "PAN at the market",
      skillId: "actfl.nl.interp.menu",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Different place, same detective skills: at a neighborhood market in Mexico City, a shelf is labeled 'PAN — $15'. What will you find on that shelf?",
      difficulty: "stretch",
      choices: [
        { id: "bread", label: "Fresh bread", correct: true },
        { id: "cookware", label: "Pots and pans for cooking", correct: false },
        { id: "fish", label: "Packages of frozen fish", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The sign says 'PAN'. Tap the picture of what's on the shelf.",
            responseMode: "selection",
            supports: ["picture answer choices", "menu word 'pan' shown with its café picture as a memory link"],
          },
          NON_VERBAL: {
            prompt: "Shelf sign: 'PAN'. Tap the food picture that belongs on that shelf.",
            responseMode: "selection",
            supports: ["large picture targets", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "lingua-summ-01",
      title: "Meet Señora Ruiz",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      phase: "summative",
      prompt:
        "Final performance! It's morning, and Señora Ruiz greets you: '¡Buenos días! ¿Cómo te llamas?' Give her the full package: the matching greeting back, then introduce yourself with 'me llamo' and your name.",
      expectedAnswer: "buenos días me llamo|buenos dias me llamo|buenos días, me llamo|hola me llamo",
      difficulty: "stretch",
      assetRefs: ["img-dialogue"],
      rubric: {
        criteria: [
          {
            id: "exchange-completeness",
            description: "Produces both moves of the exchange: return greeting + self-introduction",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Produces neither move, or only an English response." },
              { score: 2, label: "Developing", descriptor: "Produces one move in Spanish (greeting OR me llamo + name)." },
              { score: 3, label: "Secure", descriptor: "Produces both moves in Spanish in a natural order." },
            ],
          },
          {
            id: "pronunciation-clarity",
            description: "Spanish is comprehensible to a sympathetic listener",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Target phrases not recognizable even with context." },
              { score: 2, label: "Developing", descriptor: "Recognizable with minor distortions (yamo/llamo, dias flat)." },
              { score: 3, label: "Secure", descriptor: "Phrases clearly recognizable on first listen." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Señora Ruiz says '¡Buenos días!' Say 'días' back, then your name when I cue 'me llamo...'.",
            responseMode: "single_word",
            evidenceClaim: { demand: "cued_formulation", note: "Echoes 'días' and gives a name after a supplied 'me llamo' cue: evidences the cued exchange, not the full greeting-plus-introduction." },
            supports: ["exchange broken into two one-word turns", "tutor carries the sentence frames"],
          },
        },
      },
    },
    {
      id: "lingua-summ-02",
      title: "Finish the dialogue",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Read this chat between two students and pick the line that finishes it correctly.\n\nAna: '¿Dónde vives?'\nBen: ___",
      difficulty: "core",
      choices: [
        { id: "vivo", label: "Vivo en Miami.", correct: true },
        { id: "tengo", label: "Tengo doce años.", correct: false },
        { id: "llamo", label: "Me llamo Ben.", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "question-answer-alignment",
            description: "Matches the answer to the question actually asked (not just any memorized phrase)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses an answer to a different question and cannot say why it fails." },
              { score: 2, label: "Developing", descriptor: "Chooses correctly after the echo pattern (vives/vivo) is pointed out." },
              { score: 3, label: "Secure", descriptor: "Chooses correctly at once and can point to the vives/vivo echo." },
            ],
          },
          {
            id: "meaning-recognition",
            description: "Demonstrates understanding of what the completed dialogue means",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot state what Ana asked or what Ben answered." },
              { score: 2, label: "Developing", descriptor: "States the gist of one line of the dialogue in English." },
              { score: 3, label: "Secure", descriptor: "States what both lines mean in English." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ana asks '¿Dónde vives?' Tap Ben's correct answer — look for the word twin of 'vives'.",
            responseMode: "selection",
            supports: ["echo word highlighted in the question", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Ana's question has a house clue. Tap the answer card whose word echoes 'vives'.",
            responseMode: "selection",
            supports: ["house picture clue beside the question", "matching word bolded in each choice"],
          },
        },
      },
    },
    {
      id: "lingua-summ-03",
      title: "Order for the table",
      skillId: "actfl.nl.interp.menu",
      type: "tap",
      phase: "summative",
      prompt:
        "Last stop: Café Sol, with a friend. Your job is to order bread AND water for the table. Tap BOTH menu words the server needs to hear.",
      difficulty: "stretch",
      assetRefs: ["img-cafe-menu"],
      choices: [
        { id: "pan", label: "pan", correct: true },
        { id: "agua", label: "agua", correct: true },
        { id: "sopa", label: "sopa", correct: false },
        { id: "jugo", label: "jugo de manzana", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "word-recognition",
            description: "Identifies the target food words among distractor menu lines",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Selects neither target word, or taps lines at random." },
              { score: 2, label: "Developing", descriptor: "Selects one target word correctly; the other missed or wrong." },
              { score: 3, label: "Secure", descriptor: "Selects exactly pan and agua with no extra taps." },
            ],
          },
          {
            id: "task-completion",
            description: "Completes the full real-world ordering task (both items, in one go)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Needs the task restated for each item." },
              { score: 2, label: "Developing", descriptor: "Completes both items with one reminder of what the table needs." },
              { score: 3, label: "Secure", descriptor: "Completes the two-item order independently on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Order two things: bread and water. Tap 'pan'. Tap 'agua'.",
            responseMode: "selection",
            supports: ["order broken into two single taps", "menu words spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "The table needs bread and water. Tap the two menu lines that order them.",
            responseMode: "selection",
            supports: ["food pictures beside each menu line", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real piece of bread and a real cup of water at snack time. Name each in Spanish — 'pan', 'agua' — as you offer them one at a time. Honor each reach or gaze with the item, repeating its Spanish name as you hand it over.",
            responseMode: "gesture",
            supports: ["real snack items paired with consistent Spanish labels", "one-item-at-a-time offer with immediate honoring"],
          },
        },
      },
    },
  ],
};

export const linguaStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "actfl.nl.com.greet",
    "actfl.nl.com.ask",
    "actfl.nl.interp.menu",
    "actfl.nl.cultures.product",
    "actfl.nl.compare.languages",
  ],
  releaseNotes:
    "Version 2.0.0: full ACTFL Novice-Low instructional sequence in introductory Spanish — time-of-day greetings and introductions, the three survival questions, café-menu interpretive reading, papel picado as a cultural product, and cognate-based language comparison — with authored selection, pointing, gesture, and facilitator-mediated real-object variants on every low-communication level claimed, rubrics for performance and summative evidence, and six checksum-verified inline-SVG visuals.",
});
