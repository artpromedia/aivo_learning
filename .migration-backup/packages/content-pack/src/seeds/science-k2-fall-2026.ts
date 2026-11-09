/**
 * Science, K-2 band — Fall 2026 (second-semester continuation).
 *
 * Complete authored instructional sequence for the `spark` science tutor,
 * anchored on `@aivo/skill-graphs/seeds/ngss-k2-physical-science`. Where
 * `science-k-fall-2026` teaches the kindergarten forces-and-sunlight
 * anchors, this continuation pack moves into the K-2 band's waves and
 * matter strands: vibration and sound (1-PS4-1), light and seeing
 * (1-PS4-2), light meeting materials (1-PS4-3), signalling with light or
 * sound (1-PS4-4), and matter — classifying materials, choosing the
 * right one for a job, rebuilding pieces, and reversible vs. irreversible
 * change (2-PS1-1..4). Sequence: direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * Inline-SVG assets (a vibrating drum, a flashlight beam in a dark room,
 * light meeting three materials, a night-time light signal, the ice-water
 * freeze-melt loop, blocks rebuilt into a new object, a materials tray)
 * keep the pack self-contained; every asset is checksum-verified by the
 * publish floor. Every activity declares its functioning levels
 * explicitly, and every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim
 * carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DRUM_VIBRATION_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 120'><path d='M40 20 q40 -14 80 0' stroke='#888' stroke-width='2' fill='none'/><path d='M45 10 q35 -12 70 0' stroke='#bbb' stroke-width='2' fill='none'/><rect x='35' y='45' width='90' height='50' fill='#c0392b' stroke='#7b241c' stroke-width='2'/><ellipse cx='80' cy='95' rx='45' ry='12' fill='#a93226'/><ellipse cx='80' cy='45' rx='45' ry='12' fill='#f4d03f' stroke='#a8830a' stroke-width='2'/><line x1='118' y1='18' x2='96' y2='40' stroke='#6e4a1f' stroke-width='4'/><circle cx='120' cy='16' r='6' fill='#6e4a1f'/><circle cx='163' cy='38' r='5' fill='#333'/><rect x='166' y='16' width='3' height='22' fill='#333'/></svg>`;
const FLASHLIGHT_DARK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><rect x='0' y='0' width='240' height='120' fill='#1b1b2f'/><rect x='8' y='52' width='30' height='18' rx='4' fill='#8d99ae'/><rect x='38' y='47' width='12' height='28' rx='3' fill='#bfc9d9'/><polygon points='50,49 210,14 210,108 50,73' fill='#fff3b0' opacity='0.85'/><circle cx='138' cy='42' r='6' fill='#8a5a2b'/><circle cx='158' cy='42' r='6' fill='#8a5a2b'/><circle cx='148' cy='53' r='13' fill='#b5651d'/><circle cx='143' cy='50' r='2' fill='#2c1600'/><circle cx='153' cy='50' r='2' fill='#2c1600'/><ellipse cx='148' cy='78' rx='15' ry='12' fill='#b5651d'/><ellipse cx='148' cy='80' rx='7' ry='6' fill='#e0b085'/></svg>`;
const LIGHT_MATERIALS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 165'><g stroke='#f1c40f' stroke-width='4' fill='#f1c40f'><line x1='10' y1='30' x2='48' y2='30'/><polygon points='48,24 60,30 48,36'/></g><rect x='66' y='10' width='22' height='40' fill='#bde0fe' opacity='0.55' stroke='#5d8aa8' stroke-width='2'/><g stroke='#f1c40f' stroke-width='4' fill='#f1c40f'><line x1='94' y1='30' x2='138' y2='30'/><polygon points='138,24 150,30 138,36'/></g><g stroke='#f1c40f' stroke-width='4' fill='#f1c40f'><line x1='10' y1='85' x2='48' y2='85'/><polygon points='48,79 60,85 48,91'/></g><rect x='66' y='65' width='22' height='40' fill='#f2f2f2' stroke='#b5b5b5' stroke-width='2'/><line x1='94' y1='85' x2='126' y2='85' stroke='#f1c40f' stroke-width='4' stroke-dasharray='6 6'/><polygon points='126,79 138,85 126,91' fill='#f1c40f' opacity='0.6'/><g stroke='#f1c40f' stroke-width='4' fill='#f1c40f'><line x1='10' y1='140' x2='48' y2='140'/><polygon points='48,134 60,140 48,146'/></g><rect x='66' y='120' width='22' height='40' fill='#8b5a2b' stroke='#5d3a16' stroke-width='2'/><rect x='96' y='124' width='34' height='34' fill='#3a3a3a' opacity='0.45'/></svg>`;
const SIGNAL_LIGHT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><rect x='0' y='0' width='240' height='120' fill='#22223b'/><circle cx='30' cy='24' r='12' fill='#e8e8f0'/><circle cx='35' cy='21' r='11' fill='#22223b'/><rect x='14' y='72' width='26' height='15' rx='4' fill='#8d99ae'/><rect x='40' y='68' width='10' height='23' rx='3' fill='#bfc9d9'/><line x1='54' y1='78' x2='176' y2='73' stroke='#f9d71c' stroke-width='5' stroke-dasharray='14 11'/><rect x='180' y='48' width='52' height='54' fill='#4a4e69'/><polygon points='176,50 206,26 236,50' fill='#6b7099'/><rect x='196' y='62' width='20' height='20' fill='#f9d71c'/><line x1='206' y1='62' x2='206' y2='82' stroke='#4a4e69' stroke-width='2'/><line x1='196' y1='72' x2='216' y2='72' stroke='#4a4e69' stroke-width='2'/></svg>`;
const ICE_MELT_LOOP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 130'><rect x='16' y='42' width='42' height='42' rx='7' fill='#bde0fe' stroke='#5d8aa8' stroke-width='2'/><line x1='24' y1='52' x2='40' y2='68' stroke='#e7f3ff' stroke-width='3'/><circle cx='86' cy='26' r='9' fill='#ffcc33'/><g stroke='#ffcc33' stroke-width='2'><line x1='86' y1='11' x2='86' y2='15'/><line x1='71' y1='26' x2='75' y2='26'/><line x1='97' y1='26' x2='101' y2='26'/></g><g stroke='#e67e22' stroke-width='4' fill='#e67e22'><line x1='64' y1='55' x2='96' y2='55'/><polygon points='96,48 110,55 96,62'/></g><ellipse cx='150' cy='68' rx='34' ry='13' fill='#74b9ff' stroke='#3a77b5' stroke-width='2'/><path d='M150 92 Q95 122 48 96' stroke='#5d8aa8' stroke-width='4' fill='none'/><polygon points='54,104 42,92 58,88' fill='#5d8aa8'/><g stroke='#a7cdf0' stroke-width='3'><line x1='96' y1='100' x2='96' y2='118'/><line x1='87' y1='109' x2='105' y2='109'/><line x1='90' y1='102' x2='102' y2='116'/><line x1='102' y1='102' x2='90' y2='116'/></g></svg>`;
const BLOCKS_REBUILD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 125'><g stroke='#7b241c' stroke-width='2'><rect x='20' y='86' width='17' height='17' fill='#e74c3c'/><rect x='20' y='68' width='17' height='17' fill='#3498db'/><rect x='72' y='86' width='17' height='17' fill='#3498db'/><rect x='72' y='68' width='17' height='17' fill='#e74c3c'/><rect x='37' y='50' width='17' height='17' fill='#f4d03f'/><rect x='54' y='50' width='17' height='17' fill='#27ae60'/></g><g stroke='#2c3e50' stroke-width='4' fill='#2c3e50'><line x1='104' y1='68' x2='128' y2='68'/><polygon points='128,61 141,68 128,75'/></g><g stroke='#7b241c' stroke-width='2'><rect x='168' y='100' width='17' height='17' fill='#e74c3c'/><rect x='168' y='83' width='17' height='17' fill='#3498db'/><rect x='168' y='66' width='17' height='17' fill='#f4d03f'/><rect x='168' y='49' width='17' height='17' fill='#27ae60'/><rect x='168' y='32' width='17' height='17' fill='#3498db'/><rect x='168' y='15' width='17' height='17' fill='#e74c3c'/></g></svg>`;
const MATERIALS_TRAY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 95'><ellipse cx='38' cy='30' rx='11' ry='16' fill='#b0bec5' stroke='#78909c' stroke-width='2'/><ellipse cx='35' cy='26' rx='4' ry='7' fill='#e3eaee'/><rect x='34' y='45' width='8' height='38' rx='4' fill='#b0bec5' stroke='#78909c' stroke-width='2'/><rect x='92' y='42' width='56' height='30' rx='5' fill='#ffe066' stroke='#c7a500' stroke-width='2'/><circle cx='104' cy='52' r='3' fill='#d9b62e'/><circle cx='120' cy='62' r='3' fill='#d9b62e'/><circle cx='134' cy='50' r='3' fill='#d9b62e'/><circle cx='112' cy='66' r='2' fill='#d9b62e'/><rect x='178' y='35' width='42' height='42' fill='#b5651d' stroke='#7a4413' stroke-width='2'/><line x1='182' y1='46' x2='216' y2='46' stroke='#8f4d15' stroke-width='2'/><line x1='182' y1='58' x2='216' y2='58' stroke='#8f4d15' stroke-width='2'/><line x1='182' y1='70' x2='216' y2='70' stroke='#8f4d15' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "science-k2-fall-2026",
  title: "Science · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "K",
  skillGraphRefs: ["ngss-k2-physical-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written prompts with sound, light, and materials visuals; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "sound effects paired with every vibration visual"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked into one observation at a time with a modeled example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Sound, light, and materials items accept a single word ('vibrate', 'hard') or a touch; prompts are re-authored to ask for one word or a tap on the picture instead of a sentence.",
      supports: ["single-word answer stems", "tap-the-picture answering"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by pointing, tapping, or dragging; vibration evidence comes from tapping the shaking object, light evidence from tapping the lit spot, and materials evidence from drag-to-sort boards, never from speech.",
      supports: ["tap-the-lit-spot answering", "drag-to-sort material boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object sensory exploration and joint attention: the facilitator presents a drum to strike and feel, a flashlight to track, and hard and soft objects to hold; understanding is observed from the learner's strikes, reaches, gaze shifts, and sorting motions rather than symbol selection.",
      supports: ["drum, flashlight, and texture-object kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-drum-vibration",
      kind: "inline_svg",
      src: DRUM_VIBRATION_SVG,
      alt: "A red drum with a yellow top skin, a drumstick striking it, motion lines rippling above the skin, and a music note — the drumhead vibrating as it makes sound.",
    },
    {
      id: "img-flashlight-dark",
      kind: "inline_svg",
      src: FLASHLIGHT_DARK_SVG,
      alt: "In a dark room, a flashlight's yellow beam lights up a teddy bear; everything outside the beam stays dark.",
    },
    {
      id: "img-light-materials",
      kind: "inline_svg",
      src: LIGHT_MATERIALS_SVG,
      alt: "Three light arrows meet three panels: clear glass lets the arrow pass straight through, frosty wax paper lets only a faded dashed arrow through, and a wooden board stops the arrow and casts a dark shadow behind it.",
    },
    {
      id: "img-signal-light",
      kind: "inline_svg",
      src: SIGNAL_LIGHT_SVG,
      alt: "At night under a crescent moon, a flashlight blinks a dashed beam of light across the dark toward the lit window of a neighbor's house.",
    },
    {
      id: "img-ice-melt-loop",
      kind: "inline_svg",
      src: ICE_MELT_LOOP_SVG,
      alt: "An ice cube melts into a blue puddle under a small sun, and a snowflake arrow loops from the puddle back to the ice cube, showing freezing turns the water back into ice.",
    },
    {
      id: "img-blocks-rebuild",
      kind: "inline_svg",
      src: BLOCKS_REBUILD_SVG,
      alt: "Six colored blocks built as a small bridge, an arrow, and then the same six blocks restacked as one tall tower.",
    },
    {
      id: "img-materials-tray",
      kind: "inline_svg",
      src: MATERIALS_TRAY_SVG,
      alt: "Three materials in a row: a shiny metal spoon, a soft yellow sponge with holes, and a hard wooden block with grain lines.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sci-k2-inst-01",
      title: "Sound comes from vibration",
      skillId: "ngss.1-PS4-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every sound starts with a wiggle! When the drumstick taps the drum, the drum's top skin shakes back and forth super fast — scientists call that VIBRATING. The vibration wobbles the air all the way to your ears, and that's what you hear. No vibration, no sound. Touch your throat and hum: you can feel your own sound-maker vibrating!",
      difficulty: "intro",
      assetRefs: ["img-drum-vibration"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap drum. Skin shakes. Shaking makes sound. Point to the shaking drum top.",
            responseMode: "pointing",
            supports: ["drum animates and sounds on touch", "one idea spoken at a time"],
          },
          NON_VERBAL: {
            prompt: "Tap the drum picture to make it shake and boom. Tap the part that wiggles.",
            responseMode: "pointing",
            supports: ["tap-to-play drum animation", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a real drum or tambourine. Help the learner strike it, then immediately place the learner's palm flat on the skin to feel the buzzing fade. Repeat, watching for the learner to strike or reach for the skin on their own.",
            responseMode: "manipulation",
            supports: ["real drum or tambourine kit", "strike-then-feel co-engagement script"],
          },
        },
      },
    },
    {
      id: "sci-k2-inst-02",
      title: "No light, no seeing",
      skillId: "ngss.1-PS4-2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here is a seeing secret: our eyes cannot see things in total darkness. Inside this pitch-dark room you can't see the teddy bear at all — until the flashlight shines on it! Light has to land on an object and bounce to our eyes before we can see it. That's why we can only see what light touches.",
      difficulty: "intro",
      assetRefs: ["img-flashlight-dark"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Dark: no teddy. Light on: teddy! Point to the teddy inside the light beam.",
            responseMode: "pointing",
            supports: ["beam toggles on and off slowly", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the flashlight to switch the beam on and off. Tap the teddy when you can see it.",
            responseMode: "pointing",
            supports: ["tap-to-toggle beam", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k2-inst-03",
      title: "Materials and their properties",
      skillId: "ngss.2-PS1-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Everything is made of some MATERIAL — metal, wood, sponge, glass — and every material has PROPERTIES we can observe: hard or soft, smooth or rough, shiny or dull, bendy or stiff. Look at the tray: the metal spoon is hard and shiny, the sponge is soft and full of holes, the wooden block is hard with a dull, lined surface. Naming properties is how scientists sort the world!",
      difficulty: "intro",
      assetRefs: ["img-materials-tray"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Spoon: hard, shiny. Sponge: soft. Block: hard. Point to each one as it is named.",
            responseMode: "pointing",
            supports: ["one object highlighted at a time", "property word spoken and printed"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sci-k2-guided-01",
      title: "Feel your voice box",
      skillId: "ngss.1-PS4-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Try it with me: put your fingers gently on the front of your throat and hum a long hummmm. What do you feel, and what does it tell us?",
      difficulty: "intro",
      assetRefs: ["img-drum-vibration"],
      choices: [
        { id: "c1", label: "A tickly buzz — my voice box vibrates to make my sound", correct: true },
        { id: "c2", label: "Nothing at all — humming happens only in the air", correct: false },
        { id: "c3", label: "Cold wind — humming blows air out of my neck", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fingers on throat. Hum. Buzzy or still? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "facilitator models the hum first"],
          },
        },
      },
    },
    {
      id: "sci-k2-guided-02",
      title: "Which one lets all the light through?",
      skillId: "ngss.1-PS4-3",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's test materials in the light beam together. Watch the three arrows. Tap the material that lets ALL the light pass straight through.",
      difficulty: "core",
      assetRefs: ["img-light-materials"],
      choices: [
        { id: "glass", label: "The clear glass", correct: true },
        { id: "wax", label: "The frosty wax paper", correct: false },
        { id: "wood", label: "The wooden board", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the see-through one.",
            responseMode: "pointing",
            supports: ["materials named on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the panel where the light arrow comes out the other side just as bright.",
            responseMode: "pointing",
            supports: ["large panel targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a dimmed room, shine a flashlight through a clear cup, then wax paper, then a board, onto the learner's tray. Watch for the learner to reach toward, still to, or track the bright spot when the clear cup lets the light through.",
            responseMode: "gesture",
            supports: ["flashlight and materials kit", "light-tracking observation protocol"],
          },
        },
      },
    },
    {
      id: "sci-k2-guided-03",
      title: "Describe the spoon like a scientist",
      skillId: "ngss.2-PS1-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Observing time! Look closely at the metal spoon on the tray. Which pair of property words describes it best?",
      difficulty: "core",
      assetRefs: ["img-materials-tray"],
      choices: [
        { id: "c1", label: "Hard and shiny", correct: true },
        { id: "c2", label: "Fluffy and soft", correct: false },
        { id: "c3", label: "Squishy and full of holes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the word card that matches the spoon: the shiny-sparkle card or the soft-cloud card.",
            responseMode: "selection",
            supports: ["property words paired with icons", "reduced choice set of two"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sci-k2-form-01",
      title: "Check: see the hidden teddy",
      skillId: "ngss.1-PS4-2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. The toy box is completely dark inside, and a teddy bear is hiding there. What lets you SEE the teddy?",
      difficulty: "core",
      assetRefs: ["img-flashlight-dark"],
      choices: [
        { id: "c1", label: "Shining a flashlight so light lands on the teddy", correct: true },
        { id: "c2", label: "Staring extra hard until your eyes make their own light", correct: false },
        { id: "c3", label: "Waiting quietly — eyes see everything after a while, even in the dark", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The box is dark. Tap the tool that lets you see inside.",
            responseMode: "selection",
            supports: ["picture answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k2-form-02",
      title: "Check: name the fast wiggling",
      skillId: "ngss.1-PS4-1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "A guitar string makes sound when it wiggles back and forth super fast. What is that fast wiggling called? Say the science word.",
      expectedAnswer: "vibration|vibrating|vibrate|a vibration|it vibrates",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fast wiggling that makes sound. Say the word: vi-bra-tion.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "syllable-by-syllable audio model"],
          },
        },
      },
    },
    {
      id: "sci-k2-form-03",
      title: "Check: bring the ice back",
      skillId: "ngss.2-PS1-4",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your ice cube melted into a little puddle of water. Can you get the ice back, and how?",
      difficulty: "core",
      assetRefs: ["img-ice-melt-loop"],
      choices: [
        { id: "c1", label: "Yes — put the water in the freezer and it becomes ice again", correct: true },
        { id: "c2", label: "No — melted ice is gone forever", correct: false },
        { id: "c3", label: "Yes — stir the water really fast until it hardens", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Water back to ice — freezer or spoon? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "freeze-melt loop animates on request"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sci-k2-reteach-01",
      title: "Reteach: rice makes vibration visible",
      skillId: "ngss.1-PS4-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Vibrations can be hard to see, so let's make them visible a different way. Sprinkle a spoonful of dry rice on top of the drum. Now tap the drum near the rice — the rice grains JUMP and dance! The drum skin is shaking underneath them. When the sound stops, the rice sits still. Jumping rice means a vibrating drum, and a vibrating drum means sound.",
      difficulty: "intro",
      assetRefs: ["img-drum-vibration"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the drum and watch the rice jump. Tap again and watch it rest when the sound stops.",
            responseMode: "pointing",
            supports: ["tap-to-play rice animation", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sprinkle real rice on a drum and help the learner strike it. Draw the learner's gaze to the jumping rice, then still the skin with your hand and show the rice resting. Watch for the learner striking again to restart the jumping.",
            responseMode: "manipulation",
            supports: ["drum and rice kit", "strike-watch-still co-engagement script"],
          },
        },
      },
    },
    {
      id: "sci-k2-reteach-02",
      title: "Reteach: curtains open, curtains closed",
      skillId: "ngss.1-PS4-2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's think about seeing a slower way. With the curtains closed, your bedroom is so dark the toys on the shelf seem to disappear. You open the curtains, sunlight pours in, and there they all are! Which sentence tells what really happened?",
      difficulty: "intro",
      choices: [
        { id: "c1", label: "The toys were always there — light landing on them let my eyes see them", correct: true },
        { id: "c2", label: "My eyes shoot out seeing-beams once they warm up", correct: false },
        { id: "c3", label: "The toys left the room in the dark and came back with the sun", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sci-k2-ind-01",
      title: "Cardboard in the beam",
      skillId: "ngss.1-PS4-3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself now. You hold a piece of thick cardboard in front of the flashlight beam. What happens to the light?",
      difficulty: "core",
      assetRefs: ["img-light-materials"],
      choices: [
        { id: "c1", label: "The cardboard blocks it, making a dark shadow behind", correct: true },
        { id: "c2", label: "The light passes straight through like a window", correct: false },
        { id: "c3", label: "The light bounces back and makes the flashlight brighter", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap what appears behind the cardboard when it sits in the beam: the bright spot or the shadow.",
            responseMode: "selection",
            supports: ["picture answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sci-k2-ind-02",
      title: "Sort hard and soft",
      skillId: "ngss.2-PS1-1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Be the materials scientist: drag each object into the HARD bin or the SOFT bin — the metal spoon, the sponge, the wooden block, and a knitted mitten.",
      difficulty: "core",
      assetRefs: ["img-materials-tray"],
      choices: [
        { id: "spoon", label: "Metal spoon", value: "bin-hard" },
        { id: "sponge", label: "Sponge", value: "bin-soft" },
        { id: "block", label: "Wooden block", value: "bin-hard" },
        { id: "mitten", label: "Knitted mitten", value: "bin-soft" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each thing: HARD bin or SOFT bin.",
            responseMode: "manipulation",
            supports: ["bins speak their name on touch", "one object offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each object into its bin — the rock icon bin for hard, the pillow icon bin for soft.",
            responseMode: "manipulation",
            supports: ["icon labels replace words on bins", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a real spoon, sponge, block, and mitten one at a time. Let the learner hold and squeeze each object, then present two baskets and watch which basket the learner places or drops it in, guiding hand-under-hand at first.",
            responseMode: "manipulation",
            supports: ["real texture-object kit with two baskets", "hold-squeeze-place observation protocol"],
          },
        },
      },
    },
    {
      id: "sci-k2-ind-03",
      title: "Pick the seedling window cover",
      skillId: "ngss.2-PS1-2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The class seedlings need a window cover that lets some sunlight reach them but stops birds from seeing in. Using what you tested in the light beam, which material does the job best?",
      difficulty: "stretch",
      assetRefs: ["img-light-materials"],
      choices: [
        { id: "c1", label: "Frosty wax paper — some light gets through, but no clear view", correct: true },
        { id: "c2", label: "A wooden board — seedlings grow better in full darkness", correct: false },
        { id: "c3", label: "Clear plastic wrap — birds can't see through clear things", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-k2-ind-04",
      title: "Six blocks, two builds",
      skillId: "ngss.2-PS1-3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Ray built a little bridge from six blocks. Then he took it apart and used the SAME six blocks to build a tall tower. What does Ray's rebuild show about pieces?",
      difficulty: "core",
      assetRefs: ["img-blocks-rebuild"],
      choices: [
        { id: "c1", label: "A small set of pieces can be taken apart and made into something new", correct: true },
        { id: "c2", label: "Blocks get used up after one build", correct: false },
        { id: "c3", label: "Towers always need brand-new blocks, so Ray's tower is fake", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the six bridge blocks apart, then stack them into the tower outline.",
            responseMode: "manipulation",
            supports: ["drag-to-rebuild block board", "snap-to-outline assistance"],
          },
        },
      },
    },
    {
      id: "sci-k2-ind-05",
      title: "The cooked egg question",
      skillId: "ngss.2-PS1-4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Dad cooks a runny egg in the pan until it turns solid and white. Can cooling the egg make it runny again?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "No — cooking changed the egg in a way that cannot be undone", correct: true },
        { id: "c2", label: "Yes — the fridge slowly un-cooks eggs overnight", correct: false },
        { id: "c3", label: "Yes — flipping it upside down lets the runny part out", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sci-k2-trans-01",
      title: "Goodnight across the yard",
      skillId: "ngss.1-PS4-4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You and your neighbor want to say goodnight across the dark yard without shouting or leaving your rooms. Which plan uses LIGHT to send the message?",
      difficulty: "stretch",
      assetRefs: ["img-signal-light"],
      choices: [
        { id: "c1", label: "Blink a flashlight three times — three blinks means goodnight", correct: true },
        { id: "c2", label: "Whisper 'goodnight' into your pillow very kindly", correct: false },
        { id: "c3", label: "Wave a dark flag in the dark yard with no lamp on it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the flashlight three times to blink the goodnight signal to the window.",
            responseMode: "pointing",
            supports: ["tap-to-blink flashlight", "window lights up when the signal lands"],
          },
        },
      },
    },
    {
      id: "sci-k2-trans-02",
      title: "Invent a family sound signal",
      skillId: "ngss.1-PS4-4",
      type: "voice",
      phase: "transfer",
      prompt:
        "Invent a secret SOUND signal for your home — like two claps meaning 'dinner is ready.' Tell me the sound your signal uses and what the signal means.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "sound-based-signal",
            description: "Signal is built from a sound that can travel across a home",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Describes a signal with no sound in it (a note, a wave) or no signal at all.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a sound (clap, bell, knock) after prompting for how it will be heard.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a clear, repeatable sound that carries room to room.",
              },
            ],
          },
          {
            id: "message-mapping",
            description: "Assigns the signal one agreed meaning",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Signal has no stated meaning." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a meaning but it changes when asked to repeat it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States one fixed meaning for the signal and repeats it consistently.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Make your signal sound — clap, knock, or tap. Then say its meaning in one word, like 'dinner.'",
            responseMode: "single_word",
            supports: ["performed signal plus single word accepted", "facilitator echoes the signal back"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sci-k2-summ-01",
      title: "Explain the big bass",
      skillId: "ngss.1-PS4-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Concert time! The music teacher plucks the giant bass string and a deep BOOM fills the room. What is the string doing to make that sound?",
      difficulty: "core",
      assetRefs: ["img-drum-vibration"],
      choices: [
        { id: "c1", label: "Vibrating — wiggling back and forth so fast it shakes the air", correct: true },
        { id: "c2", label: "Getting warmer — and warmth is what sound is made of", correct: false },
        { id: "c3", label: "Letting out sound that was stored inside it, waiting", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "cause-identification",
            description: "Connects the sound to the string's vibration",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Attributes the sound to warmth, storage, or magic rather than movement.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses vibration after watching the string wobble in slow motion.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses vibration immediately and points to the wiggling string as the cause.",
              },
            ],
          },
          {
            id: "science-vocabulary",
            description: "Uses the word 'vibrate' or 'vibration' correctly (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not use a movement word for the string." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the string 'wiggles' or 'shakes' and accepts 'vibrates' when offered.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses 'vibrates' or 'vibration' spontaneously in the explanation.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Pluck the string on screen. Tap the picture that shows why the boom happens: the wiggling string or the sleeping string.",
            responseMode: "selection",
            supports: ["tap-to-pluck animation", "picture answer targets"],
          },
        },
      },
    },
    {
      id: "sci-k2-summ-02",
      title: "Choose the hamster's nap roof",
      skillId: "ngss.2-PS1-2",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final design pick! The class hamster needs a nap-time roof over one corner of his cage: dark underneath for sleeping, while the rest of the room stays bright. Which material should the class choose, and why?",
      difficulty: "stretch",
      assetRefs: ["img-light-materials"],
      choices: [
        { id: "c1", label: "The wooden board — it blocks light, so the corner under it stays dark", correct: true },
        { id: "c2", label: "The clear glass — glass keeps sleeping corners darkest", correct: false },
        { id: "c3", label: "The frosty wax paper — it blocks every bit of light", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "property-purpose-match",
            description: "Matches the material's light-blocking property to the job",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses by color or favorite material, not by what light does to it.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the board after re-watching the beam test on the three materials.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the board unaided because it blocks light completely.",
              },
            ],
          },
          {
            id: "evidence-from-test",
            description: "Cites the light-beam test as evidence (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reason, or a reason unrelated to light." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Recalls that the board 'made a shadow' when reminded of the test.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that the beam test showed no light passes the board, so under it stays dark.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-k2-summ-03",
      title: "Two builds from five blocks",
      skillId: "ngss.2-PS1-3",
      type: "draw",
      phase: "summative",
      prompt:
        "Show what pieces can do! Draw the same set of five blocks built two different ways: on the left, draw your first build; on the right, draw a totally different thing made from those same five blocks taken apart and rebuilt.",
      difficulty: "stretch",
      assetRefs: ["img-blocks-rebuild"],
      rubric: {
        criteria: [
          {
            id: "same-pieces-reused",
            description: "Both drawings clearly use the same five pieces",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Second build invents new or extra pieces instead of reusing the five.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Both builds use about five pieces; one piece is missing or doubled.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Exactly five matching pieces are countable in both drawings.",
              },
            ],
          },
          {
            id: "distinct-builds",
            description: "The two builds are recognizably different objects",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws the same arrangement twice or one unclear scribble.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Builds differ but only by one moved piece.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Builds are clearly different shapes (like a bridge and a tower).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the five block stickers into a build, take a snapshot, then drag the same stickers into a different build.",
            responseMode: "manipulation",
            supports: ["block-sticker palette replaces freehand drawing", "snapshot button saves each build"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner five real blocks. Build something small together, photograph it, then knock it down gently and invite the learner to stack the same blocks a new way; photograph the second build as the work sample.",
            responseMode: "manipulation",
            supports: ["five-block kit", "photographed work samples for the portfolio"],
          },
        },
      },
    },
  ],
};

export const scienceK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ngss.1-PS4-1",
    "ngss.1-PS4-2",
    "ngss.1-PS4-3",
    "ngss.1-PS4-4",
    "ngss.2-PS1-1",
    "ngss.2-PS1-2",
    "ngss.2-PS1-3",
    "ngss.2-PS1-4",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-item placeholder with a complete second-semester instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) that continues on from science-k-fall-2026's forces-and-sunlight arc into the K-2 band's waves and matter strands — vibration and sound, light and seeing, light meeting materials, signalling with light or sound, classifying materials, choosing materials for a purpose, rebuilding pieces, and reversible vs. irreversible change; adds explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and seven checksum-verified inline-SVG assets.",
});
