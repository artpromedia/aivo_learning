/**
 * World Languages, Novice Low (Spanish) — Fall 2026.
 *
 * Complete authored instructional sequence for middle-school ACTFL
 * Novice-Low learners, anchored on `actfl-world-languages-novice-low`.
 * Target language: Spanish (labeled explicitly so sibling packs can ship
 * other languages). The arc teaches time-of-day greetings and farewells,
 * the three "friendship questions" (name, age, where you live), reading
 * familiar words on menus and signs, one cultural product (papel picado),
 * and noticing Spanish–English cognates: direct instruction → guided
 * practice → independent practice with formative checks → reteaching →
 * transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SALUDOS_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 120'><g><circle cx='55' cy='42' r='16' fill='#fd5' stroke='#d90' stroke-width='2'/><g stroke='#d90' stroke-width='2' stroke-linecap='round'><line x1='55' y1='16' x2='55' y2='24'/><line x1='55' y1='60' x2='55' y2='68'/><line x1='29' y1='42' x2='37' y2='42'/><line x1='73' y1='42' x2='81' y2='42'/></g><text x='55' y='100' font-size='12' text-anchor='middle' fill='#333'>Buenos días</text></g><g><path d='M130 58 a30 30 0 0 1 60 0 z' fill='#f80'/><line x1='122' y1='58' x2='198' y2='58' stroke='#a60' stroke-width='3'/><text x='160' y='100' font-size='12' text-anchor='middle' fill='#333'>Buenas tardes</text></g><g><path d='M272 24 a19 19 0 1 0 8 36 a15 15 0 1 1 -8 -36 z' fill='#7a8fd4'/><circle cx='246' cy='30' r='2' fill='#7a8fd4'/><circle cx='300' cy='50' r='2' fill='#7a8fd4'/><text x='268' y='100' font-size='12' text-anchor='middle' fill='#333'>Buenas noches</text></g></svg>`;
const DIALOGO_NOMBRE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 115'><rect x='5' y='5' width='135' height='38' rx='12' fill='#e7ddf5' stroke='#7757a8' stroke-width='2'/><text x='72' y='29' font-size='12' text-anchor='middle' fill='#333'>¿Cómo te llamas?</text><polygon points='34,43 50,43 34,58' fill='#e7ddf5' stroke='#7757a8' stroke-width='2'/><rect x='110' y='68' width='135' height='38' rx='12' fill='#d9efe3' stroke='#2e7d5b' stroke-width='2'/><text x='177' y='92' font-size='12' text-anchor='middle' fill='#333'>Me llamo Ana.</text><polygon points='214,68 230,68 230,53' fill='#d9efe3' stroke='#2e7d5b' stroke-width='2'/></svg>`;
const MENU_CAFE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 170'><rect x='5' y='5' width='200' height='160' rx='10' fill='#fff8ec' stroke='#a8763e' stroke-width='4'/><text x='105' y='35' font-size='18' text-anchor='middle' fill='#a33'>MENÚ</text><line x1='60' y1='42' x2='150' y2='42' stroke='#a33' stroke-width='2'/><text x='25' y='70' font-size='13' fill='#333'>agua</text><text x='185' y='70' font-size='13' text-anchor='end' fill='#333'>$1</text><text x='25' y='98' font-size='13' fill='#333'>jugo</text><text x='185' y='98' font-size='13' text-anchor='end' fill='#333'>$2</text><text x='25' y='126' font-size='13' fill='#333'>taco</text><text x='185' y='126' font-size='13' text-anchor='end' fill='#333'>$3</text><text x='25' y='154' font-size='13' fill='#333'>ensalada</text><text x='185' y='154' font-size='13' text-anchor='end' fill='#333'>$4</text></svg>`;
const MERCADO_LETREROS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 78'><g><rect x='5' y='5' width='84' height='68' rx='6' fill='#eaf6ea' stroke='#3a8a3a' stroke-width='2'/><circle cx='47' cy='30' r='11' fill='#d43'/><rect x='45' y='15' width='3' height='7' fill='#6b4a2b'/><text x='47' y='64' font-size='13' text-anchor='middle' fill='#1c4a1c'>FRUTAS</text></g><g><rect x='98' y='5' width='84' height='68' rx='6' fill='#fdf3e3' stroke='#a8763e' stroke-width='2'/><ellipse cx='140' cy='30' rx='18' ry='10' fill='#dda45a'/><path d='M128 27 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0' stroke='#a8763e' fill='none' stroke-width='2'/><text x='140' y='64' font-size='13' text-anchor='middle' fill='#5a3a17'>PAN</text></g><g><rect x='191' y='5' width='84' height='68' rx='6' fill='#eaf1fb' stroke='#3a62a8' stroke-width='2'/><rect x='225' y='20' width='16' height='24' fill='#fff' stroke='#3a62a8' stroke-width='2'/><polygon points='225,20 231,13 247,13 241,20' fill='#cfe0f5' stroke='#3a62a8' stroke-width='2'/><text x='233' y='64' font-size='13' text-anchor='middle' fill='#1c3a6b'>LECHE</text></g></svg>`;
const PAPEL_PICADO_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 84'><line x1='5' y1='12' x2='255' y2='12' stroke='#555' stroke-width='2'/><g><rect x='18' y='12' width='44' height='52' fill='#e3527f'/><circle cx='40' cy='30' r='5' fill='#fff'/><circle cx='30' cy='46' r='4' fill='#fff'/><circle cx='50' cy='46' r='4' fill='#fff'/><polygon points='18,64 29,76 40,64 51,76 62,64' fill='#e3527f'/></g><g><rect x='78' y='12' width='44' height='52' fill='#f6a13c'/><circle cx='100' cy='30' r='5' fill='#fff'/><circle cx='90' cy='46' r='4' fill='#fff'/><circle cx='110' cy='46' r='4' fill='#fff'/><polygon points='78,64 89,76 100,64 111,76 122,64' fill='#f6a13c'/></g><g><rect x='138' y='12' width='44' height='52' fill='#3cb4c7'/><circle cx='160' cy='30' r='5' fill='#fff'/><circle cx='150' cy='46' r='4' fill='#fff'/><circle cx='170' cy='46' r='4' fill='#fff'/><polygon points='138,64 149,76 160,64 171,76 182,64' fill='#3cb4c7'/></g><g><rect x='198' y='12' width='44' height='52' fill='#8bc34a'/><circle cx='220' cy='30' r='5' fill='#fff'/><circle cx='210' cy='46' r='4' fill='#fff'/><circle cx='230' cy='46' r='4' fill='#fff'/><polygon points='198,64 209,76 220,64 231,76 242,64' fill='#8bc34a'/></g></svg>`;
const PRIMOS_PALABRAS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 290 80'><g><rect x='5' y='5' width='88' height='70' rx='8' fill='#fdf1f5' stroke='#b0326b' stroke-width='2'/><text x='49' y='33' font-size='12' text-anchor='middle' fill='#b0326b'>animal</text><line x1='18' y1='42' x2='80' y2='42' stroke='#b0326b' stroke-width='1'/><text x='49' y='63' font-size='12' text-anchor='middle' fill='#333'>animal</text></g><g><rect x='101' y='5' width='88' height='70' rx='8' fill='#f0f6fd' stroke='#2b5fa8' stroke-width='2'/><text x='145' y='33' font-size='12' text-anchor='middle' fill='#2b5fa8'>color</text><line x1='114' y1='42' x2='176' y2='42' stroke='#2b5fa8' stroke-width='1'/><text x='145' y='63' font-size='12' text-anchor='middle' fill='#333'>color</text></g><g><rect x='197' y='5' width='88' height='70' rx='8' fill='#f2fbf3' stroke='#2b8a4a' stroke-width='2'/><text x='241' y='33' font-size='12' text-anchor='middle' fill='#2b8a4a'>chocolate</text><line x1='210' y1='42' x2='272' y2='42' stroke='#2b8a4a' stroke-width='1'/><text x='241' y='63' font-size='12' text-anchor='middle' fill='#333'>chocolate</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "world-languages-novice-low-fall-2026",
  title: "World Languages · Novice Low (Spanish) · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "world_languages",
  // ACTFL Novice Low anchors the middle-school entry point of the
  // `actfl-world-languages-novice-low` graph (grade band 6); the K-5 slice
  // ships separately as world-languages-k-fall-2026.
  gradeBand: "6",
  skillGraphRefs: ["actfl-world-languages-novice-low"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Prompts pair the Spanish phrase with an English support line and printed text; learners respond by speaking Spanish, selecting, or dragging phrase cards without additional scaffolds.",
      supports: ["native-speaker pronunciation audio for every phrase", "printed Spanish with English support line"],
      responseModes: ["verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One phrase is presented at a time with a modeled pronunciation before every speaking item; choice sets stay at three or fewer, phrase cards keep their picture cues, and extra thinking time is always on.",
      supports: ["modeled pronunciation before each speaking turn", "picture cue on every phrase card", "extra thinking time"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Speaking items accept a single Spanish word (hola, agua, a town name) or a touch on the matching phrase card; prompts are re-authored to ask for one word instead of a sentence.",
      supports: ["single-word Spanish answer stems", "tappable phrase-card word bank"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, pointing, or dragging Spanish phrase and picture cards; greeting and question evidence comes from matching cards to situations, never from speech.",
      supports: ["phrase-card matching boards", "situation pictures paired with each Spanish phrase"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object routines: real greeting waves with sun and moon cards, real food packaging for menu words, and photo cards the learner grasps or hands over; evidence is the learner's reach, touch, or give, observed by the facilitator.",
      supports: ["real-object kit (water bottle, fruit, bread, milk carton, sun and moon cards)", "facilitator co-engagement script with wait time"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-saludos-chart",
      kind: "inline_svg",
      src: SALUDOS_CHART_SVG,
      alt: "A greetings chart: a rising sun labeled Buenos días, a setting sun labeled Buenas tardes, and a crescent moon with stars labeled Buenas noches.",
    },
    {
      id: "img-dialogo-nombre",
      kind: "inline_svg",
      src: DIALOGO_NOMBRE_SVG,
      alt: "Two speech bubbles: one asks ¿Cómo te llamas? and the reply bubble answers Me llamo Ana.",
    },
    {
      id: "img-menu-cafe",
      kind: "inline_svg",
      src: MENU_CAFE_SVG,
      alt: "A café menu listing agua for one dollar, jugo for two dollars, taco for three dollars, and ensalada for four dollars.",
    },
    {
      id: "img-mercado-letreros",
      kind: "inline_svg",
      src: MERCADO_LETREROS_SVG,
      alt: "Three market signs: FRUTAS with a red apple, PAN with a loaf of bread, and LECHE with a milk carton.",
    },
    {
      id: "img-papel-picado",
      kind: "inline_svg",
      src: PAPEL_PICADO_SVG,
      alt: "A string of colorful papel picado banners in pink, orange, blue, and green, each with cut-out circles and a pointed paper fringe.",
    },
    {
      id: "img-primos-palabras",
      kind: "inline_svg",
      src: PRIMOS_PALABRAS_SVG,
      alt: "Three word-cousin cards pairing Spanish and English words that match: animal and animal, color and color, chocolate and chocolate.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "wl-nl-inst-01",
      title: "Greetings follow the sun",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      phase: "instruction",
      prompt:
        "Spanish greetings change with the sun. In the morning, say BUENOS DÍAS — good morning. In the afternoon, say BUENAS TARDES — good afternoon. After dark, say BUENAS NOCHES — good night. Any time at all, HOLA works, and when you leave you say ADIÓS. Look at the chart: the sky tells you which greeting to pick.",
      difficulty: "intro",
      assetRefs: ["img-saludos-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Listen and point. Morning sun: buenos días. Setting sun: buenas tardes. Moon: buenas noches. Point to each picture as its greeting plays.",
            responseMode: "pointing",
            supports: ["one greeting shown and spoken at a time", "point-along highlighting on the chart"],
          },
          NON_VERBAL: {
            prompt:
              "Each sky picture lights up while its Spanish greeting plays. Tap the sun or moon that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up a sun card while saying buenos días and a moon card while saying buenas noches. Offer both cards and let the learner grasp or touch one to hear its greeting again.",
            responseMode: "manipulation",
            supports: ["sun and moon real-object cards", "facilitator co-engagement script with wait time"],
          },
        },
      },
    },
    {
      id: "wl-nl-inst-02",
      title: "Three friendship questions",
      skillId: "actfl.nl.com.ask",
      type: "narration",
      phase: "instruction",
      prompt:
        "Three little questions start every Spanish friendship. ¿Cómo te llamas? asks your NAME — answer ME LLAMO and your name. ¿Cuántos años tienes? asks your AGE — answer TENGO, your number, AÑOS. ¿Dónde vives? asks WHERE YOU LIVE — answer VIVO EN and your town. Question, answer — back and forth like a game of catch.",
      difficulty: "intro",
      assetRefs: ["img-dialogo-nombre"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Listen. ¿Cómo te llamas? means your name. Say just your name after the words ME LLAMO. One word is enough.",
            responseMode: "single_word",
            supports: ["one question taught at a time", "single-word answer accepted after the stem"],
          },
          NON_VERBAL: {
            prompt:
              "Each question card lights up with its picture: a name tag, birthday candles, a house. Tap the picture that matches the question you hear.",
            responseMode: "pointing",
            supports: ["picture icons for name, age, and home", "tap-along highlighting"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show the learner their own photo while saying me llamo and the learner's name. Offer the photo and another card; observe the learner reaching for or touching their own photo when their name is spoken.",
            responseMode: "gesture",
            supports: ["learner's own photo card", "reach-and-touch observation protocol"],
          },
        },
      },
    },
    {
      id: "wl-nl-inst-03",
      title: "Reading signs before you can speak",
      skillId: "actfl.nl.interp.menu",
      type: "narration",
      phase: "instruction",
      prompt:
        "You can read some Spanish before you can speak it! On a menu or a sign, hunt for words you already know. AGUA looks like aqua — water. Prices and numbers work just like in English. And words like TACO and CHOCOLATE are spelled the same in both languages. Find the familiar words first, and the whole sign starts to make sense.",
      difficulty: "intro",
      assetRefs: ["img-menu-cafe"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look at the menu. Point to a word you know. Say it — one word, like taco or agua.",
            responseMode: "single_word",
            supports: ["familiar words highlighted one at a time", "single-word read-aloud accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The menu words light up one at a time while they are read aloud. Tap each word that lights up.",
            responseMode: "pointing",
            supports: ["word-by-word highlighting", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "wl-nl-guided-01",
      title: "Hello under the stars",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "It is nine at night and you are saying hello to your neighbor under the stars. Check the chart — which greeting fits?",
      difficulty: "core",
      assetRefs: ["img-saludos-chart"],
      choices: [
        { id: "noches", label: "Buenas noches", correct: true },
        { id: "dias", label: "Buenos días", correct: false },
        { id: "tardes", label: "Buenas tardes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "It is nighttime on the chart. Tap the greeting card that goes with the moon.",
            responseMode: "selection",
            supports: ["moon picture pinned beside the choices", "large tappable phrase cards"],
          },
        },
      },
    },
    {
      id: "wl-nl-guided-02",
      title: "Answer the age question",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "A new classmate asks you: ¿Cuántos años tienes? Listen for the loud word AÑOS — years. Which answer fits the question?",
      difficulty: "core",
      choices: [
        { id: "tengo", label: "Tengo doce años.", correct: true },
        { id: "llamo", label: "Me llamo Marco.", correct: false },
        { id: "vivo", label: "Vivo en Texas.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "wl-nl-guided-03",
      title: "Find agua on the menu",
      skillId: "actfl.nl.interp.menu",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "You are thirsty for plain water at the café. Remember: agua looks like aqua. Find and tap the menu word that means water.",
      difficulty: "core",
      assetRefs: ["img-menu-cafe"],
      choices: [
        { id: "agua", label: "agua", correct: true },
        { id: "jugo", label: "jugo", correct: false },
        { id: "ensalada", label: "ensalada", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the word agua. Then say it: agua.",
            responseMode: "pointing",
            supports: ["menu words spoken on touch", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap the menu word that means water.",
            responseMode: "pointing",
            supports: ["large tap targets on each menu word", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real water bottle, a juice box, and a salad picture card. Say agua and hold out your hand; observe which object the learner reaches for or gives you.",
            responseMode: "manipulation",
            supports: ["real water bottle and juice box props", "reach-and-give observation protocol"],
          },
        },
      },
    },
    {
      id: "wl-nl-guided-04",
      title: "Greet back in Spanish",
      skillId: "actfl.nl.com.greet",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Your friend waves and says: ¡Hola! Greet them back out loud in Spanish — any greeting you know counts.",
      expectedAnswer: "hola|buenos días|buenos dias|buenas tardes|buenas noches",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your friend says: ¡Hola! Say one word back: hola.",
            responseMode: "single_word",
            supports: ["single-word greeting accepted", "modeled pronunciation replay button"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "wl-nl-form-01",
      title: "Check: leaving class",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Class is over and you are heading home. What do you say to your teacher on the way out the door?",
      difficulty: "core",
      choices: [
        { id: "adios", label: "¡Adiós, hasta luego!", correct: true },
        { id: "hola", label: "¡Hola!", correct: false },
        { id: "porfavor", label: "Por favor", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The picture shows a student walking out the door. Tap the Spanish card you would use while leaving.",
            responseMode: "selection",
            supports: ["leaving-the-room picture cue", "phrase cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "wl-nl-form-02",
      title: "Check: ask where they live",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "You want to find out which town your pen pal lives in. Which question do you write?",
      difficulty: "core",
      choices: [
        { id: "vives", label: "¿Dónde vives?", correct: true },
        { id: "llamas", label: "¿Cómo te llamas?", correct: false },
        { id: "anos", label: "¿Cuántos años tienes?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "wl-nl-form-03",
      title: "Check: the fruit stall",
      skillId: "actfl.nl.interp.menu",
      type: "tap",
      phase: "formative_check",
      prompt: "At the market you need apples. Tap the sign for the stall that sells fruit.",
      difficulty: "core",
      assetRefs: ["img-mercado-letreros"],
      choices: [
        { id: "frutas", label: "FRUTAS", correct: true },
        { id: "pan", label: "PAN", correct: false },
        { id: "leche", label: "LECHE", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the FRUTAS sign. Then say the word: frutas.",
            responseMode: "pointing",
            supports: ["signs read aloud on touch", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap the sign with the apple — the stall that sells fruit.",
            responseMode: "pointing",
            supports: ["picture icons on every sign", "large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real apple, a bread roll, and a milk carton. Say frutas and hold out a basket; observe which item the learner picks up or places in the basket.",
            responseMode: "manipulation",
            supports: ["real apple, bread, and milk props", "basket give-and-take routine"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "wl-nl-reteach-01",
      title: "Reteach: one day, three greetings",
      skillId: "actfl.nl.com.greet",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow the greetings down with a one-day story. The sun comes UP — buenos días, the day begins. The sun slides DOWN the afternoon sky — buenas tardes; tardes sounds a little like tardy, late in the day. The moon comes OUT — buenas noches; noches means night. Trace the sun's path across the chart with your finger and say each greeting as you pass it.",
      difficulty: "intro",
      assetRefs: ["img-saludos-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Trace the sun with your finger. Sun up: say días. Sun down: say tardes. Moon: say noches. One word at each stop.",
            responseMode: "single_word",
            supports: ["finger-trace path drawn on the chart", "one-word echo at each stop"],
          },
          NON_VERBAL: {
            prompt:
              "Drag the little sun along its path. At each stop, the matching greeting plays out loud.",
            responseMode: "manipulation",
            supports: ["draggable sun token", "greeting audio at each stop"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: move a sun puppet slowly up, across, and down while the greetings play, then hand the puppet to the learner. Observe the learner moving or tracking the puppet as each greeting sounds.",
            responseMode: "manipulation",
            supports: ["sun puppet prop", "facilitator hand-over-hand path guidance"],
          },
        },
      },
    },
    {
      id: "wl-nl-reteach-02",
      title: "Reteach: listen for the loud word",
      skillId: "actfl.nl.com.ask",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is a trick for the three questions: listen for the loudest word. Hear LLAMAS? They want your NAME — me llamo... Hear AÑOS? They want your AGE — tengo ... años. Hear VIVES? They want your TOWN — vivo en... Match the loud word to its answer stem and you cannot miss.",
      difficulty: "intro",
      assetRefs: ["img-dialogo-nombre"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Listen for one loud word. LLAMAS: point to the name tag. AÑOS: point to the candles. VIVES: point to the house.",
            responseMode: "pointing",
            supports: ["key word played louder and slower", "picture icons for name, age, and home"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "wl-nl-ind-01",
      title: "What did Sofía tell you?",
      skillId: "actfl.nl.com.ask",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your pen pal writes: 'Me llamo Sofía.' What did she just tell you?",
      difficulty: "core",
      choices: [
        { id: "name", label: "Her name", correct: true },
        { id: "age", label: "Her age", correct: false },
        { id: "city", label: "The city where she lives", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "wl-nl-ind-02",
      title: "Question-and-answer catch",
      skillId: "actfl.nl.com.ask",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Play question-and-answer catch: drag each Spanish answer onto the question it matches. The loud words are your clue — llamas, años, vives.",
      difficulty: "core",
      assetRefs: ["img-dialogo-nombre"],
      choices: [
        { id: "a-name", label: "Me llamo Luis.", value: "zone-como-te-llamas" },
        { id: "a-age", label: "Tengo once años.", value: "zone-cuantos-anos" },
        { id: "a-live", label: "Vivo en Chicago.", value: "zone-donde-vives" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each answer card to its question. Cards talk when you touch them.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one answer card offered at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each answer card onto the question with the matching picture: name tag, birthday candles, house.",
            responseMode: "manipulation",
            supports: ["picture icons on question zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out a name badge, birthday candles, and a toy house. Say each answer aloud and guide the learner's hand to place the matching photo card next to the object, fading support as they reach on their own.",
            responseMode: "manipulation",
            supports: ["real objects: name badge, candles, toy house", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    {
      id: "wl-nl-ind-03",
      title: "What does jugo mean?",
      skillId: "actfl.nl.interp.menu",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your little cousin points at the menu line 'jugo ... $2' and asks what it means. Which English word matches jugo?",
      difficulty: "core",
      assetRefs: ["img-menu-cafe"],
      choices: [
        { id: "juice", label: "Juice", correct: true },
        { id: "milk", label: "Milk — but that is leche", correct: false },
        { id: "bread", label: "Bread — but that is pan", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the picture that matches the menu word jugo: the juice glass.",
            responseMode: "selection",
            supports: ["picture answer cards replace text choices", "menu word highlighted on screen"],
          },
        },
      },
    },
    {
      id: "wl-nl-ind-04",
      title: "Papel picado at the fiesta",
      skillId: "actfl.nl.cultures.product",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Strings of papel picado flutter over the plaza during a Mexican fiesta. Look at the picture — what is papel picado?",
      difficulty: "core",
      assetRefs: ["img-papel-picado"],
      choices: [
        { id: "banners", label: "Colorful paper banners with cut-out designs", correct: true },
        { id: "hat", label: "A folded paper hat worn in parades", correct: false },
        { id: "bread", label: "A sweet bread eaten at breakfast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "wl-nl-ind-05",
      title: "Say where you live",
      skillId: "actfl.nl.com.ask",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "A pen pal asks: ¿Dónde vives? Answer out loud in Spanish, starting with VIVO EN and then the name of your town.",
      expectedAnswer: "vivo en",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "¿Dónde vives? Say just your town's name. One word is enough.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "vivo en stem played before the learner's turn"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "wl-nl-trans-01",
      title: "Spanish word hunt at home",
      skillId: "actfl.nl.interp.menu",
      type: "voice",
      phase: "transfer",
      prompt:
        "Go on a word hunt at home: find Spanish on something real — a food label, a shampoo bottle, a game box, a sign. Say the Spanish word you found and what you think it means.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "word-find",
            description: "Locates a genuine Spanish word in the home environment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an object but not a Spanish word, or invents a word.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds a Spanish word with adult help locating or reading it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently finds and says a real Spanish word from a real object.",
              },
            ],
          },
          {
            id: "meaning-guess",
            description: "Uses context or cognate clues to propose a meaning",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Offers no meaning, or a random guess with no clue." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Proposes a meaning using one clue (picture, package, or look-alike spelling) when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains the meaning AND the clue that revealed it (cognate look-alike or context).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find one Spanish word at home. Say just that word out loud.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photos of labels with Spanish words"],
          },
          NON_VERBAL: {
            prompt:
              "Find something at home with a Spanish word on it. Bring it to the camera and point to the word.",
            responseMode: "gesture",
            supports: ["show-and-point response accepted", "facilitator confirms the found word"],
          },
        },
      },
    },
    {
      id: "wl-nl-trans-02",
      title: "Word cousins in music class",
      skillId: "actfl.nl.compare.languages",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "In music class you spot the Spanish word MÚSICA on a poster, and it looks almost exactly like the English word music. What is the best explanation?",
      difficulty: "stretch",
      assetRefs: ["img-primos-palabras"],
      choices: [
        {
          id: "cognates",
          label: "Spanish and English share word cousins — cognates — that grew from the same roots",
          correct: true,
        },
        { id: "typo", label: "Someone spelled the English word wrong on the poster", correct: false },
        {
          id: "extra-letter",
          label: "Spanish words are always English words with one extra letter",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "wl-nl-summ-01",
      title: "Greeting mission: a whole school day",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Your last greeting mission: you arrive at school at eight in the morning and leave for home at three. Which pair of Spanish phrases fits your day, in order?",
      difficulty: "core",
      assetRefs: ["img-saludos-chart"],
      choices: [
        {
          id: "correct-pair",
          label: "Buenos días when you arrive, adiós when you leave",
          correct: true,
        },
        {
          id: "reversed",
          label: "Adiós when you arrive, buenos días when you leave",
          correct: false,
        },
        {
          id: "noches-both",
          label: "Buenas noches for both arriving and leaving",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "time-match",
            description: "Matches the greeting to the time of day",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a greeting that contradicts the time of day.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the right greeting after re-checking the sun chart.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the time-correct greeting immediately, without the chart.",
              },
            ],
          },
          {
            id: "greet-vs-farewell",
            description: "Distinguishes greetings from farewells",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Swaps hello and goodbye phrases or uses one phrase for both.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places hello and goodbye correctly with a prompt about leaving.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places arrival and departure phrases correctly on the first try.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Two picture scenes: arriving at school in the morning, leaving in the afternoon. Tap the phrase pair whose cards match the scenes in order.",
            responseMode: "selection",
            supports: ["scene pictures above each phrase pair", "phrase cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "wl-nl-summ-02",
      title: "Introduce yourself in Spanish",
      skillId: "actfl.nl.com.ask",
      type: "voice",
      phase: "summative",
      prompt:
        "Introduce yourself in Spanish the way you would to a new class: give a greeting, say ME LLAMO and your name, and add your age with TENGO ... AÑOS.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "greeting",
            description: "Opens with a Spanish greeting",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No greeting, or greeting given in English." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a Spanish greeting after a prompt or model.",
              },
              { score: 3, label: "Secure", descriptor: "Opens with an unprompted, understandable Spanish greeting." },
            ],
          },
          {
            id: "name-sentence",
            description: "States their name with the me llamo stem",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says only their name, without a Spanish stem." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses me llamo with support or with stem words out of order.",
              },
              { score: 3, label: "Secure", descriptor: "Says me llamo plus their name clearly and independently." },
            ],
          },
          {
            id: "age-sentence",
            description: "States their age with the tengo ... años frame",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Age missing, or given as a bare number in English." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Produces tengo or años with the number, dropping part of the frame.",
              },
              { score: 3, label: "Secure", descriptor: "Says tengo, the number, and años in order without help." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Build your introduction by pointing: touch the hola card, then the me llamo card and say your name, then touch your age number.",
            responseMode: "pointing",
            supports: ["phrase cards arranged in order", "single spoken word (the learner's name) accepted"],
          },
        },
      },
    },
    {
      id: "wl-nl-summ-03",
      title: "Menu-reading power: spend exactly four dollars",
      skillId: "actfl.nl.interp.menu",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Prove your menu-reading power: you have exactly four dollars to spend on one item at the café. Which menu item costs exactly $4?",
      difficulty: "stretch",
      assetRefs: ["img-menu-cafe"],
      choices: [
        { id: "ensalada", label: "La ensalada", correct: true },
        { id: "taco", label: "El taco", correct: false },
        { id: "jugo", label: "El jugo", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "word-price-link",
            description: "Connects a menu word to its printed price",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks an item without checking its price line.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds the right price after tracing each line with support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Scans the menu and pairs the $4 price with its item unaided.",
              },
            ],
          },
          {
            id: "unfamiliar-word",
            description: "Handles an unfamiliar Spanish word using context",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Stops at the unfamiliar word ensalada and guesses randomly.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses the price context to pick ensalada but cannot say what it might mean.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks ensalada by price AND proposes a sensible meaning (salad, a food).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Four dollar coins are shown. Tap the menu item whose price matches the coins.",
            responseMode: "selection",
            supports: ["coin picture matched to the price format", "menu lines highlight on touch"],
          },
        },
      },
    },
  ],
};

export const worldLanguagesNoviceLowFall2026: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 7-activity starter with a complete Novice-Low Spanish instructional sequence (instruction, guided practice, independent practice, formative checks, reteaching, transfer, summative evidence) covering greetings, the three friendship questions, menu and sign reading, papel picado as a cultural product, and Spanish-English cognates — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
