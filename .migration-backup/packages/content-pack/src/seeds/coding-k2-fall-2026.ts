/**
 * Coding, K-2 — Fall 2026.
 *
 * Complete authored instructional sequence for the `pixel` coding
 * tutor at the kindergarten entry point, anchored on CSTA 1A skills
 * from `@aivo/skill-graphs/seeds/csta-coding-k2`. This pack is the
 * UNPLUGGED foundation: naming the computing devices around us
 * (1A-CS-01), building and following step-by-step algorithms with real
 * objects and arrow tiles (1A-AP-08), and talking about how computers
 * help people (1A-IC-18). Loops and debugging are deliberately left to
 * the grade-1 pack (`coding-1-fall-2026`). The arc runs direct
 * instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets (device cards, sandwich-algorithm step cards,
 * seed-planting step cards, arrow tiles, a crosswalk signal, a waving
 * robot) keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly with authored variants for every
 * low-communication claim.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DEVICE_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='90' height='110' rx='6'/><rect x='105' y='5' width='90' height='110' rx='6'/><rect x='205' y='5' width='90' height='110' rx='6'/></g><rect x='25' y='20' width='50' height='72' rx='6' fill='#333'/><rect x='30' y='27' width='40' height='52' fill='#7ec8e3'/><circle cx='50' cy='86' r='3' fill='#bbb'/><circle cx='150' cy='45' r='16' fill='#b5854e'/><circle cx='139' cy='33' r='6' fill='#b5854e'/><circle cx='161' cy='33' r='6' fill='#b5854e'/><ellipse cx='150' cy='72' rx='19' ry='16' fill='#b5854e'/><circle cx='145' cy='43' r='2' fill='#222'/><circle cx='155' cy='43' r='2' fill='#222'/><ellipse cx='150' cy='50' rx='4' ry='3' fill='#5c3317'/><rect x='220' y='30' width='60' height='38' rx='3' fill='#333'/><rect x='224' y='34' width='52' height='30' fill='#7ec8e3'/><polygon points='214,80 286,80 292,90 208,90' fill='#999'/><g font-family='sans-serif' font-size='11' fill='#036' text-anchor='middle'><text x='50' y='110'>tablet</text><text x='150' y='110'>teddy bear</text><text x='250' y='110'>laptop</text></g></svg>`;
const SANDWICH_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='90' height='110' rx='6'/><rect x='105' y='5' width='90' height='110' rx='6'/><rect x='205' y='5' width='90' height='110' rx='6'/></g><rect x='20' y='55' width='60' height='30' rx='8' fill='#e8c98a' stroke='#c8a05c' stroke-width='2'/><rect x='120' y='55' width='60' height='30' rx='8' fill='#e8c98a' stroke='#c8a05c' stroke-width='2'/><rect x='125' y='50' width='50' height='10' rx='4' fill='#8b5a2b'/><rect x='168' y='18' width='7' height='36' rx='3' fill='#aaa' transform='rotate(20 171 36)'/><rect x='220' y='62' width='60' height='24' rx='8' fill='#e8c98a' stroke='#c8a05c' stroke-width='2'/><rect x='225' y='56' width='50' height='9' rx='4' fill='#8b5a2b'/><rect x='220' y='38' width='60' height='24' rx='8' fill='#f2dba8' stroke='#c8a05c' stroke-width='2'/><g font-family='sans-serif' font-size='12' fill='#036' text-anchor='middle'><text x='50' y='105'>1 bread</text><text x='150' y='105'>2 spread</text><text x='250' y='105'>3 top on</text></g></svg>`;
const SEED_CUP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='90' height='110' rx='6'/><rect x='105' y='5' width='90' height='110' rx='6'/><rect x='205' y='5' width='90' height='110' rx='6'/></g><polygon points='30,45 70,45 64,95 36,95' fill='#e0655a'/><rect x='34' y='60' width='32' height='32' fill='#8b5a2b'/><polygon points='130,45 170,45 164,95 136,95' fill='#e0655a'/><rect x='134' y='60' width='32' height='32' fill='#8b5a2b'/><ellipse cx='150' cy='35' rx='5' ry='8' fill='#f4d59a' stroke='#c8a05c'/><line x1='150' y1='45' x2='150' y2='58' stroke='#999' stroke-width='2' stroke-dasharray='3,3'/><polygon points='230,45 270,45 264,95 236,95' fill='#e0655a'/><rect x='234' y='60' width='32' height='32' fill='#8b5a2b'/><path d='M210 30 h28 l6 10 h-34 Z' fill='#5b8bd0'/><rect x='236' y='20' width='8' height='12' fill='#5b8bd0'/><g fill='#3498db'><ellipse cx='248' cy='48' rx='2.5' ry='5'/><ellipse cx='256' cy='52' rx='2.5' ry='5'/><ellipse cx='252' cy='44' rx='2.5' ry='5'/></g><g font-family='sans-serif' font-size='11' fill='#036' text-anchor='middle'><text x='50' y='110'>1 soil in cup</text><text x='150' y='110'>2 seed in</text><text x='250' y='110'>3 water it</text></g></svg>`;
const ARROW_TILES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 90'><rect x='8' y='25' width='44' height='44' rx='6' fill='#39c'/><circle cx='22' cy='40' r='4' fill='#fff'/><circle cx='38' cy='40' r='4' fill='#fff'/><rect x='20' y='52' width='20' height='4' fill='#fff'/><g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='70' y='25' width='44' height='44' rx='6'/><rect x='130' y='25' width='44' height='44' rx='6'/><rect x='190' y='25' width='44' height='44' rx='6'/></g><g fill='#e67e22'><polygon points='92,32 104,50 97,50 97,62 87,62 87,50 80,50'/><polygon points='152,32 164,50 157,50 157,62 147,62 147,50 140,50'/><polygon points='227,47 209,35 209,42 197,42 197,52 209,52 209,59'/></g><polygon points='272,28 277,42 292,42 280,51 285,66 272,57 259,66 264,51 252,42 267,42' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/></svg>`;
const CROSSWALK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 170'><rect x='30' y='10' width='80' height='130' rx='10' fill='#333'/><rect x='40' y='20' width='60' height='50' rx='6' fill='#111'/><g fill='#e74c3c'><circle cx='70' cy='38' r='7'/><rect x='58' y='48' width='24' height='14' rx='4'/></g><rect x='40' y='80' width='60' height='50' rx='6' fill='#111'/><g fill='#2ecc71'><circle cx='70' cy='92' r='6'/><line x1='70' y1='98' x2='70' y2='112' stroke='#2ecc71' stroke-width='5'/><line x1='70' y1='103' x2='60' y2='110' stroke='#2ecc71' stroke-width='4'/><line x1='70' y1='103' x2='80' y2='96' stroke='#2ecc71' stroke-width='4'/><line x1='70' y1='112' x2='62' y2='124' stroke='#2ecc71' stroke-width='4'/><line x1='70' y1='112' x2='78' y2='124' stroke='#2ecc71' stroke-width='4'/></g><rect x='62' y='140' width='16' height='30' fill='#555'/></svg>`;
const WAVE_ROBOT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 130'><rect x='35' y='40' width='50' height='45' rx='8' fill='#39c'/><rect x='42' y='12' width='36' height='30' rx='6' fill='#5bb'/><circle cx='53' cy='25' r='4' fill='#fff'/><circle cx='67' cy='25' r='4' fill='#fff'/><rect x='50' y='33' width='20' height='3' rx='1.5' fill='#fff'/><line x1='60' y1='12' x2='60' y2='4' stroke='#5bb' stroke-width='3'/><circle cx='60' cy='3' r='3' fill='#e74c3c'/><line x1='35' y1='50' x2='15' y2='30' stroke='#39c' stroke-width='8' stroke-linecap='round'/><circle cx='13' cy='27' r='6' fill='#5bb'/><line x1='85' y1='55' x2='102' y2='70' stroke='#39c' stroke-width='8' stroke-linecap='round'/><g stroke='#39c' stroke-width='9' stroke-linecap='round'><line x1='48' y1='85' x2='48' y2='108'/><line x1='72' y1='85' x2='72' y2='108'/></g><g fill='#5bb'><rect x='40' y='108' width='16' height='8' rx='3'/><rect x='64' y='108' width='16' height='8' rx='3'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "coding-k2-fall-2026",
  title: "Coding · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "K",
  skillGraphRefs: ["csta-coding-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Unplugged coding tasks are spoken and shown with picture cards; learners respond by tapping, dragging step cards into order, or saying steps aloud.",
      supports: ["read-aloud prompt audio", "picture step-cards beside every algorithm task"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Every algorithm is modeled once from start to finish before the learner tries; steps are presented one at a time, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["full model run before each task", "one-step-at-a-time presentation", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Device-naming and step tasks accept a single word or a touch; say-the-steps tasks become point-to-the-next-card tasks so no sentence-level speech is required.",
      supports: ["single-word answer stems", "point-to-the-next-step card overlays"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every task is answerable by tapping or dragging: devices are picked from picture cards, algorithms are built by dragging step cards or arrow tiles into numbered slots, and no spoken step-telling is ever required.",
      supports: ["drag-to-order step cards with numbered slots", "picture-card device boards"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Tasks reduce to facilitator-mediated real-object routines: pressing a real button and watching a device respond, making a real cracker sandwich one handed-over step at a time, and moving a toy robot one hop per tap; evidence is observed from the learner's reach, press, and placement actions.",
      supports: ["real device and step-object kits mirrored on screen", "facilitator cause-and-effect script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-device-cards",
      kind: "inline_svg",
      src: DEVICE_CARDS_SVG,
      alt: "Three picture cards: a tablet with a bright screen, a brown teddy bear, and an open laptop.",
    },
    {
      id: "img-sandwich-steps",
      kind: "inline_svg",
      src: SANDWICH_STEPS_SVG,
      alt: "Three sandwich step cards: 1 a plain slice of bread, 2 a slice being spread with a knife, 3 the top slice stacked on to finish the sandwich.",
    },
    {
      id: "img-seed-cup-steps",
      kind: "inline_svg",
      src: SEED_CUP_SVG,
      alt: "Three planting step cards: 1 a red cup filled with soil, 2 a seed dropping into the soil, 3 a blue watering can sprinkling water on the cup.",
    },
    {
      id: "img-arrow-tiles",
      kind: "inline_svg",
      src: ARROW_TILES_SVG,
      alt: "A blue robot followed by three arrow tiles — up, up, and right — leading to a gold star.",
    },
    {
      id: "img-crosswalk-light",
      kind: "inline_svg",
      src: CROSSWALK_SVG,
      alt: "A crosswalk signal box showing a red stop hand on top and a green walking person below.",
    },
    {
      id: "img-wave-robot",
      kind: "inline_svg",
      src: WAVE_ROBOT_SVG,
      alt: "A friendly blue robot with an antenna waving one arm hello.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "code-k2-inst-01",
      title: "Computers hide inside things",
      skillId: "csta.1A.CS.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A computer is a machine that follows instructions people give it. Computers hide inside lots of things! A tablet has a computer inside — tap it and it lights up and does what you ask. A laptop has one too. But a teddy bear? No buttons, no screen, no instructions — no computer. Here's our test: if you can give it instructions and it does something back, there's a computer inside.",
      difficulty: "intro",
      assetRefs: ["img-device-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Computer inside: tablet — yes. Laptop — yes. Teddy bear — no. Point to each card as I name it.",
            responseMode: "pointing",
            supports: ["cards highlight one at a time", "yes/no audio labels"],
          },
          NON_VERBAL: {
            prompt:
              "Watch each card light up. Green glow means a computer hides inside; gray means no computer. Tap the card that glows.",
            responseMode: "pointing",
            supports: ["tap-along card highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put a real tablet (or a light-up toy with one big button) next to a teddy bear. Guide the learner's hand to press the button and feel the device light up and sound; then press the teddy — nothing happens. Observe the learner returning to press the responsive device again.",
            responseMode: "manipulation",
            supports: ["real light-up device and soft toy pair", "facilitator cause-and-effect script"],
          },
        },
      },
    },
    {
      id: "code-k2-inst-02",
      title: "An algorithm is steps in order",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "An ALGORITHM is a fancy word for steps in order. Watch me make a sandwich with my three step cards. Step 1: put the bread down. Step 2: spread the peanut butter. Step 3: put the top bread on. Done! Now watch what happens if I mix up the order — spread the peanut butter FIRST... right onto the plate! Squish! Steps only work when they are in the right order.",
      difficulty: "intro",
      assetRefs: ["img-sandwich-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Steps in order. One: bread. Two: spread. Three: top on. Point to each card as I say it.",
            responseMode: "pointing",
            supports: ["step cards highlight one at a time", "one-word audio labels"],
          },
          NON_VERBAL: {
            prompt: "The step cards light up in order: 1, 2, 3. Tap each card when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along step highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make a real cracker sandwich together. Hand the learner one item at a time in order — cracker, spreader with soft cheese, top cracker — and guide each step hand-over-hand while counting 'one... two... three'. The learner keeps the sandwich they built.",
            responseMode: "manipulation",
            supports: ["real cracker-sandwich kit", "hand-over-hand step counting"],
          },
        },
      },
    },
    {
      id: "code-k2-inst-03",
      title: "Computers that help people",
      skillId: "csta.1A.IC.18",
      type: "narration",
      phase: "instruction",
      prompt:
        "Computers don't just play — they HELP people. Look at the crosswalk signal by the street. A little computer inside watches the traffic light and follows its instructions: show the red hand when cars are coming, show the green walker when it's safe. That little computer helps keep every single person who crosses the street safe. Computers help us learn, talk to people far away, and stay safe.",
      difficulty: "intro",
      assetRefs: ["img-crosswalk-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The signal helps us. Red hand: stop. Green walker: go. Point to red. Point to green.",
            responseMode: "pointing",
            supports: ["signal halves highlight in turn", "one-word audio labels"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "code-k2-guided-01",
      title: "Find the computer together",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's use our test together: can you give it instructions, and does it do something back? Tap the card that has a computer hiding inside.",
      difficulty: "intro",
      assetRefs: ["img-device-cards"],
      choices: [
        { id: "tablet", label: "The tablet card", correct: true },
        { id: "teddy", label: "The teddy bear card", correct: false },
        { id: "blocks", label: "The wooden blocks card", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the one with a computer inside.",
            responseMode: "pointing",
            supports: ["cards named aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the card with the screen that lights up.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "code-k2-guided-02",
      title: "Build the sandwich algorithm",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's build the sandwich program together. Drag the step cards into order: bread down first, spread second, top bread last.",
      difficulty: "intro",
      assetRefs: ["img-sandwich-steps"],
      choices: [
        { id: "bread", label: "Put the bread down", value: "slot-1" },
        { id: "spread", label: "Spread the peanut butter", value: "slot-2" },
        { id: "top", label: "Put the top bread on", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag the cards: bread, spread, top.",
            responseMode: "manipulation",
            supports: ["cards speak their step on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each sandwich card onto its numbered spot: 1, 2, 3.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay the three printed sandwich cards on the table in mixed order next to the real cracker sandwich you built earlier. Hand the learner one card at a time and observe where they place it on the 1-2-3 strip, guiding hand-under-hand toward the order their own hands just followed.",
            responseMode: "manipulation",
            supports: ["printed step cards and 1-2-3 table strip", "link-back to the real sandwich they made"],
          },
        },
      },
    },
    {
      id: "code-k2-guided-03",
      title: "First step for the seed",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We're writing a planting algorithm for a friend: soil, seed, water. Think about what the seed needs to land in. Which step must come FIRST?",
      difficulty: "core",
      assetRefs: ["img-seed-cup-steps"],
      choices: [
        { id: "soil", label: "Fill the cup with soil", correct: true },
        { id: "seed", label: "Drop the seed into the empty cup", correct: false },
        { id: "water", label: "Water the empty cup", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Planting. What is first? Tap the card.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "step pictures beside each choice"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "code-k2-form-01",
      title: "Check: which one is a computing device?",
      skillId: "csta.1A.CS.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your turn, no hints! Which one of these is a computing device?",
      difficulty: "core",
      choices: [
        { id: "laptop", label: "A laptop", correct: true },
        { id: "sandwich", label: "A sandwich", correct: false },
        { id: "mitten", label: "A mitten", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which one is a computer? Say it or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture beside each choice"],
          },
        },
      },
    },
    {
      id: "code-k2-form-02",
      title: "Check: what comes after scrubbing?",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The hand-washing algorithm goes: turn on the water, get soap, scrub-scrub-scrub, then... What step comes right after scrubbing?",
      difficulty: "core",
      choices: [
        { id: "rinse", label: "Rinse the bubbles off", correct: true },
        { id: "wateron", label: "Turn the water on", correct: false },
        { id: "moresoap", label: "Put more soap on", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "code-k2-form-03",
      title: "Check: the last sandwich step",
      skillId: "csta.1A.AP.8",
      type: "tap",
      phase: "formative_check",
      prompt: "Look at the three sandwich cards. Tap the step card that comes LAST in the algorithm.",
      difficulty: "core",
      assetRefs: ["img-sandwich-steps"],
      choices: [
        { id: "bread", label: "The plain bread card", correct: false },
        { id: "spread", label: "The spreading card", correct: false },
        { id: "top", label: "The top-bread-on card", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the card that finishes the sandwich — the one where the top slice goes on.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "code-k2-reteach-01",
      title: "Reteach: play robot",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow way down and PLAY robot. I'm the robot — you watch what one step at a time looks like. 'Stand up.' I stand up. I don't walk yet, because you didn't say walk! 'Take one step.' I take exactly ONE step. Robots never skip ahead and never guess. When we build an algorithm, we pretend a robot will run it: one card, one move, nothing extra.",
      difficulty: "intro",
      assetRefs: ["img-wave-robot"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Robot game. One word, one move. Say 'up' — robot stands. Say 'step' — robot steps.",
            responseMode: "single_word",
            supports: ["single-word commands accepted", "robot animates after each word"],
          },
          NON_VERBAL: {
            prompt: "Tap one arrow, the robot makes one move. Tap again for the next move. One tap, one move.",
            responseMode: "selection",
            supports: ["tap-to-step robot control", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a toy robot (or any figure) on the table. Tap the learner's hand gently once and hop the robot one space; tap again, hop again. Then pause and wait — observe whether the learner taps or reaches to make the robot hop again. One touch, one hop.",
            responseMode: "gesture",
            supports: ["toy robot one-tap-one-hop routine", "facilitator pause-and-wait script"],
          },
        },
      },
    },
    {
      id: "code-k2-reteach-02",
      title: "Reteach: the instructions test",
      skillId: "csta.1A.CS.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still tricky to spot the computer? Let's test two things side by side, slowly. The teddy bear: squeeze it — soft, but nothing happens. Talk to it — it stays quiet. It can't take instructions. The tablet: tap the picture of a song — music plays! It DID what you asked. That's the whole secret: computers are the things that can follow your instructions.",
      difficulty: "intro",
      assetRefs: ["img-device-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Teddy: no. Tablet: yes. Point to the one that listens to instructions.",
            responseMode: "pointing",
            supports: ["side-by-side compare cards", "one-word audio labels"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "code-k2-ind-01",
      title: "Walk the robot to the star",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "All by yourself now: the robot needs to reach the star. Drag the arrow tiles into order: up, up, then right.",
      difficulty: "core",
      assetRefs: ["img-arrow-tiles"],
      choices: [
        { id: "up1", label: "Up arrow", value: "slot-1" },
        { id: "up2", label: "Second up arrow", value: "slot-2" },
        { id: "right", label: "Right arrow", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the arrow tiles onto spots 1, 2, 3 so the robot reaches the star.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "robot animates after each tile"],
          },
        },
      },
    },
    {
      id: "code-k2-ind-02",
      title: "Pick the order that works",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "A robot is getting dressed for the snow. Which order of steps actually works?",
      difficulty: "core",
      choices: [
        { id: "good", label: "Socks on, boots on, stomp outside", correct: true },
        { id: "boots1", label: "Boots on, socks on, stomp outside", correct: false },
        { id: "stomp1", label: "Stomp outside, boots on, socks on", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "code-k2-ind-03",
      title: "How computers help at school",
      skillId: "csta.1A.IC.18",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Think about the tablets and computers at school. Which one is a REAL way they help us?",
      difficulty: "core",
      choices: [
        { id: "read", label: "They read stories aloud so we can practice", correct: true },
        { id: "lunch", label: "They eat lunch with us", correct: false },
        { id: "shoes", label: "They tie our shoes for us", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "How does the tablet help at school? Tap the real one.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "picture beside each choice"],
          },
        },
      },
    },
    {
      id: "code-k2-ind-04",
      title: "Spot the NOT-computer",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "independent_practice",
      prompt: "Tricky one! All three cards are back. Tap the card that does NOT have a computer inside.",
      difficulty: "stretch",
      assetRefs: ["img-device-cards"],
      choices: [
        { id: "tablet", label: "The tablet card", correct: false },
        { id: "teddy", label: "The teddy bear card", correct: true },
        { id: "laptop", label: "The laptop card", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the one with NO computer.",
            responseMode: "pointing",
            supports: ["cards named aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the soft toy card — the one with no screen and no buttons.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "code-k2-ind-05",
      title: "Say the planting algorithm",
      skillId: "csta.1A.AP.8",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Look at the three planting cards and say the whole algorithm out loud in order — soil, then seed, then water.",
      expectedAnswer:
        "soil seed water|fill the cup with soil put the seed in water it|first soil next seed last water",
      difficulty: "core",
      assetRefs: ["img-seed-cup-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three words in order: soil... seed... water. Say them.",
            responseMode: "single_word",
            supports: ["three single-word turns accepted", "cards highlight as each word is said"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "code-k2-trans-01",
      title: "Teach your tooth-brushing algorithm",
      skillId: "csta.1A.AP.8",
      type: "voice",
      phase: "transfer",
      prompt:
        "Algorithms live at home too! Tonight's mission: teach a grown-up your tooth-brushing algorithm. Practice now — say the steps in order, like a program: what happens first, then what, until your teeth are clean.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "step-completeness",
            description: "Names the essential steps of the routine",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names one step or a jumble of actions ('brush!') with steps missing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names most steps (paste, brush, rinse) but skips one essential step.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names all essential steps from getting the brush to rinsing.",
              },
            ],
          },
          {
            id: "ordering",
            description: "Steps are told in an order that would actually work",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Order would fail if followed exactly (rinse before brushing).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Order works after one self-correction or adult prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Order works first try; a robot could follow it exactly.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tooth-brushing, one word per step: paste... brush... rinse. Say your steps.",
            responseMode: "single_word",
            supports: ["single-word step turns accepted", "step pictures shown as prompts"],
          },
        },
      },
    },
    {
      id: "code-k2-trans-02",
      title: "The video call helper",
      skillId: "csta.1A.IC.18",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Grandma lives far away, but every Sunday you see her face on the tablet and tell her about your week. How is the computer helping your family?",
      difficulty: "stretch",
      choices: [
        { id: "connect", label: "It lets us see and talk to someone far away", correct: true },
        { id: "cook", label: "It cooks Sunday dinner for Grandma", correct: false },
        { id: "bedtime", label: "It makes bedtime come later", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the picture that shows what the video call does: brings a far-away face close.",
            responseMode: "selection",
            supports: ["picture icon on each choice", "choices read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "code-k2-summ-01",
      title: "Build the whole path",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! The robot must reach the star on the far side. Drag all four tiles into a working order: up, right, up, right.",
      difficulty: "stretch",
      assetRefs: ["img-arrow-tiles"],
      choices: [
        { id: "t1", label: "First tile: up", value: "slot-1" },
        { id: "t2", label: "Second tile: right", value: "slot-2" },
        { id: "t3", label: "Third tile: up", value: "slot-3" },
        { id: "t4", label: "Fourth tile: right", value: "slot-4" },
      ],
      rubric: {
        criteria: [
          {
            id: "path-correctness",
            description: "The ordered tiles form a path that reaches the goal",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Tiles placed so the robot misses the star; no fix attempted after running it.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "First run misses, but the learner reorders tiles and reaches the star within two tries.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Tiles form a working path on the first run.",
              },
            ],
          },
          {
            id: "stepwise-checking",
            description: "Checks the path one step at a time (observed via tile-by-tile tracing)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Places all tiles at once without tracing where the robot would go.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Traces some steps with a finger or cursor before running.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Traces the robot's position after every tile before running the program.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the four arrow tiles onto spots 1, 2, 3, 4 so the robot lands on the star.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "robot preview-steps after each tile"],
          },
        },
      },
    },
    {
      id: "code-k2-summ-02",
      title: "The computer-only list",
      skillId: "csta.1A.CS.1",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Last device check! Which list names ONLY things with computers inside?",
      difficulty: "core",
      choices: [
        { id: "all", label: "Tablet, laptop, smartwatch", correct: true },
        { id: "teddy", label: "Tablet, teddy bear, laptop", correct: false },
        { id: "crayon", label: "Crayon, laptop, storybook", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "classification",
            description: "Classifies every item in the list, not just the first",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a list because it starts with a device, without checking the rest.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Rejects one wrong list but needs a prompt to check the other item by item.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Checks every item and picks the all-device list independently.",
              },
            ],
          },
          {
            id: "test-application",
            description: "Explains choices with the instructions test (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or 'because it's shiny'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says a rejected item 'isn't a computer' without saying why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Says a teddy bear or crayon can't follow instructions, so it has no computer.",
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
      id: "code-k2-summ-03",
      title: "Tell how a computer helps your family",
      skillId: "csta.1A.IC.18",
      type: "voice",
      phase: "summative",
      prompt:
        "Your last mission: think of one computer at YOUR home — the tablet, a phone, even the microwave. Tell me who it helps in your family, and what it helps them do.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "real-example",
            description: "Names a real computing device from the child's own environment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names something with no computer (a spoon, a blanket) or nothing at all.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a real device with adult prompting ('what about the phone?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a real device from home.",
              },
            ],
          },
          {
            id: "help-explanation",
            description: "Explains who is helped and how",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says only what the device is, not what it does for anyone." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the helped person OR the help, but not both.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Connects person and help ('the phone helps Mama find the way to work').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One word: which computer at home? One more word: who uses it?",
            responseMode: "single_word",
            supports: ["two single-word turns accepted", "home-device picture menu shown"],
          },
        },
      },
    },
  ],
};

export const codingK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["csta.1A.CS.1", "csta.1A.AP.8", "csta.1A.IC.18"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete kindergarten unplugged-coding sequence (21 activities: instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) across identifying computing devices (1A-CS-01), sequencing algorithms with real objects and arrow tiles (1A-AP-08), and how computers help people (1A-IC-18); loops and debugging move to the grade-1 pack. Includes explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
