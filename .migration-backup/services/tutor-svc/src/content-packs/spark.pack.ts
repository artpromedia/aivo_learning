/**
 * Starter content pack for Spark (Science, Grades K–2 Physical Science).
 *
 * Complete authored instructional sequence anchored on NGSS K–2 physical
 * science performance expectations from
 * `@aivo/skill-graphs/seeds/ngss-k2-physical-science`. Spark's
 * backyard-lab arc investigates forces (pushes and pulls, strength and
 * direction) and sunlight's warming effect, with side trips into sound
 * vibration and sorting materials by their properties: direct instruction
 * → guided practice → formative checks → reteaching → independent
 * practice → transfer → summative evidence including a shade-structure
 * design task.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const PUSH_BALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 60'><g stroke='#2c5f9e' fill='#2c5f9e'><line x1='10' y1='30' x2='58' y2='30' stroke-width='6'/><polygon points='58,20 78,30 58,40'/></g><circle cx='104' cy='30' r='22' fill='#e05252' stroke='#6e1414' stroke-width='2'/></svg>`;
const PULL_WAGON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 80'><rect x='60' y='34' width='72' height='24' fill='#c0392b' stroke='#6e1414' stroke-width='2'/><circle cx='78' cy='64' r='9' fill='#333'/><circle cx='116' cy='64' r='9' fill='#333'/><line x1='60' y1='40' x2='30' y2='16' stroke='#555' stroke-width='3'/><g stroke='#2c5f9e' fill='#2c5f9e'><line x1='46' y1='10' x2='20' y2='10' stroke-width='4'/><polygon points='22,2 6,10 22,18'/></g></svg>`;
const RAMP_ROLL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 96'><polygon points='150,20 150,84 12,84' fill='#b58b4c' stroke='#6e4a1f' stroke-width='2'/><circle cx='140' cy='11' r='9' fill='#2fa198' stroke='#0d4f4a' stroke-width='2'/><line x1='132' y1='22' x2='34' y2='78' stroke='#0d4f4a' stroke-width='2' stroke-dasharray='6 4'/><rect x='6' y='72' width='16' height='12' fill='#8e5bd8' stroke='#4a2a80' stroke-width='2'/></svg>`;
const SUN_SHADE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 104'><circle cx='30' cy='22' r='13' fill='#f5c518' stroke='#c9a227'/><g stroke='#f5c518' stroke-width='3'><line x1='30' y1='2' x2='30' y2='7'/><line x1='52' y1='22' x2='47' y2='22'/><line x1='44' y1='8' x2='41' y2='11'/><line x1='44' y1='36' x2='41' y2='33'/></g><rect x='16' y='82' width='68' height='12' fill='#d8d8d8' stroke='#9a9a9a'/><rect x='138' y='52' width='10' height='34' fill='#7a5210'/><circle cx='143' cy='40' r='25' fill='#4a9e4a' stroke='#1d4d1d' stroke-width='2'/><ellipse cx='143' cy='90' rx='32' ry='8' fill='#55606b'/></svg>`;
const MELTING_ICE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 92'><circle cx='22' cy='18' r='12' fill='#f5c518' stroke='#c9a227'/><g stroke='#f5c518' stroke-width='2'><line x1='22' y1='2' x2='22' y2='6'/><line x1='40' y1='18' x2='36' y2='18'/><line x1='34' y1='7' x2='31' y2='10'/></g><rect x='45' y='30' width='36' height='36' rx='6' fill='#bfe3f2' stroke='#5b9fc0' stroke-width='2'/><path d='M50 66 q-3 8 2 11' stroke='#8fd0ea' stroke-width='2' fill='none'/><ellipse cx='64' cy='82' rx='27' ry='6' fill='#8fd0ea'/></svg>`;
const DRUM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 92'><rect x='30' y='42' width='60' height='34' fill='#c0392b' stroke='#6e1414' stroke-width='2'/><ellipse cx='60' cy='42' rx='30' ry='10' fill='#f2e3c6' stroke='#8a6d3b' stroke-width='2'/><g stroke='#555' stroke-width='2' fill='none'><path d='M20 32 q-9 -10 0 -22'/><path d='M100 32 q9 -10 0 -22'/><path d='M60 26 q-4 -8 0 -16'/></g></svg>`;
const MATERIALS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 72'><g fill='#c0c6cf' stroke='#5c6169' stroke-width='2'><ellipse cx='30' cy='20' rx='14' ry='10'/><rect x='26' y='30' width='8' height='34' rx='3'/></g><rect x='82' y='20' width='42' height='42' fill='#b58b4c' stroke='#6e4a1f' stroke-width='2'/><g fill='#f4f4f4' stroke='#c9c9c9' stroke-width='2'><circle cx='168' cy='42' r='14'/><circle cx='180' cy='34' r='11'/><circle cx='156' cy='34' r='11'/><circle cx='168' cy='28' r='10'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "spark-science-k2-starter",
  title: "Spark — Science K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "K",
  skillGraphRefs: ["ngss-k2-physical-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Investigation prompts are spoken and printed with a labeled picture of every setup; learners respond by predicting aloud, tapping, dragging, or drawing their designs without added scaffolds.",
      supports: ["read-aloud prompt audio", "labeled picture of every investigation setup"],
      responseModes: ["verbal", "selection", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each investigation is broken into one observable step at a time with a demonstration replay before every question; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["demonstration replay before each question", "one-step-at-a-time prompts", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Predictions and observations are answerable with one word (push, pull, hot, cold) or a touch; prompts are re-authored as short answer stems so no full-sentence explanation is required.",
      supports: ["one-word science answer stems", "tappable picture answers for every prediction"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping a picture, dragging materials into bins, or pointing at the setup; force and warmth evidence comes from selections and demonstrations, never from speech.",
      supports: ["picture-choice prediction cards", "drag-to-sort material bins"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Investigations become facilitator-guided real-object experiences: rolling balls back and forth, pulling scarves, touching warm and cool surfaces; cause-and-effect understanding is read from the learner's reaches, pushes, and reactions.",
      supports: ["ball, scarf, and warm/cool object kit mirrored on screen", "facilitator co-investigation script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-push-ball",
      kind: "inline_svg",
      src: PUSH_BALL_SVG,
      alt: "A big blue arrow pushing a red ball toward the right.",
    },
    {
      id: "img-pull-wagon",
      kind: "inline_svg",
      src: PULL_WAGON_SVG,
      alt: "A red wagon with two wheels; a blue arrow along its handle points away from the wagon, showing a pull.",
    },
    {
      id: "img-ramp-roll",
      kind: "inline_svg",
      src: RAMP_ROLL_SVG,
      alt: "A teal ball at the top of a wooden ramp with a dashed path rolling down toward a purple cup at the bottom.",
    },
    {
      id: "img-sun-shade",
      kind: "inline_svg",
      src: SUN_SHADE_SVG,
      alt: "The sun shining on an open sidewalk while a leafy tree casts a dark patch of shade beneath it.",
    },
    {
      id: "img-melting-ice",
      kind: "inline_svg",
      src: MELTING_ICE_SVG,
      alt: "The sun shining on an ice cube that is dripping and melting into a puddle.",
    },
    {
      id: "img-drum-vibrate",
      kind: "inline_svg",
      src: DRUM_SVG,
      alt: "A drum with wavy lines above the drumhead showing it shaking as it makes sound.",
    },
    {
      id: "img-materials-trio",
      kind: "inline_svg",
      src: MATERIALS_SVG,
      alt: "Three materials side by side: a shiny metal spoon, a hard wooden block, and a soft white cotton ball.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "spark-k-inst-01",
      title: "Every move needs a force",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Spark's science word today is FORCE — a push or a pull. A push moves things AWAY from you, like the arrow pushing this ball. A pull brings things TOWARD you, like tugging a wagon handle. Nothing starts moving all by itself; something always pushes or pulls it. Let's find forces everywhere!",
      difficulty: "intro",
      assetRefs: ["img-push-ball", "img-pull-wagon"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Push: away. Pull: toward you. Point to the push picture. Now point to the pull picture.",
            responseMode: "pointing",
            supports: ["one force word per screen", "push and pull pictures highlight in turn"],
          },
          NON_VERBAL: {
            prompt: "Watch the arrow move the ball, then the wagon. Tap each picture when its arrow glows.",
            responseMode: "pointing",
            supports: ["tap-along glowing arrows", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: roll a soft ball gently to the learner (a push away from you) and then pull it back with a scarf loop (a pull toward you). Invite the learner to push the ball back to you, hand-over-hand at first.",
            responseMode: "manipulation",
            supports: ["soft ball and scarf kit", "push-it-back turn-taking routine"],
          },
        },
      },
    },
    {
      id: "spark-k-inst-02",
      title: "Sunlight is a heater",
      skillId: "ngss.K-PS3-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here is a warm secret: sunlight HEATS the things it touches. The sidewalk in the sunshine gets warm — sometimes hot! Under the tree, the leaves block the sunlight, so the shady ground stays cool. Scientists check this by touching both spots and comparing.",
      difficulty: "intro",
      assetRefs: ["img-sun-shade"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the sunny sidewalk glow warm-orange and the shade stay cool-blue. Tap each spot as it changes color.",
            responseMode: "pointing",
            supports: ["warm/cool color overlay", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "spark-k-guided-01",
      title: "Gentle push or big push?",
      skillId: "ngss.K-PS2-1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's test together! Spark rolls the ball with a tiny gentle push, then again with a big strong push. Think about our test — tap the push that makes the ball roll FARTHER.",
      difficulty: "intro",
      assetRefs: ["img-push-ball"],
      choices: [
        { id: "strong", label: "The big strong push", correct: true },
        { id: "gentle", label: "The tiny gentle push", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit across from the learner and roll a ball between you. Take turns giving little pushes and big pushes, narrating 'little... BIG!' Watch for the learner pushing harder to send the ball farther — that stronger push is the response.",
            responseMode: "manipulation",
            supports: ["floor ball-rolling routine", "little/big push narration with pauses"],
          },
        },
      },
    },
    {
      id: "spark-k-guided-02",
      title: "Turn the rolling ball",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Uh oh — the ball is rolling straight toward a muddy puddle! We want it to TURN. Let's think like engineers together. What will make the ball change direction?",
      difficulty: "core",
      choices: [
        { id: "side", label: "Give it a push from the side", correct: true },
        { id: "harder", label: "Push it harder from behind", correct: false },
        { id: "wait", label: "Wait — it will turn by itself", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "spark-k-guided-03",
      title: "The two parked toy cars",
      skillId: "ngss.K-PS3-1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Two toy cars sat outside all morning: one on the sunny sidewalk, one in the shade under the tree. Let's use what we know about sunlight. Tap the car that will feel HOTTER.",
      difficulty: "core",
      assetRefs: ["img-sun-shade"],
      choices: [
        { id: "sunny", label: "The car in the sun", correct: true },
        { id: "shady", label: "The car in the shade", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which car is hot? Tap it.",
            responseMode: "pointing",
            supports: ["two-word prompt audio", "warm color glow hint after one miss"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "spark-k-form-01",
      title: "Check: which one is a pull?",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your turn, scientist — no hints. Which of these actions is a PULL?",
      difficulty: "core",
      choices: [
        { id: "drawer", label: "Opening a drawer toward you", correct: true },
        { id: "kick", label: "Kicking a soccer ball", correct: false },
        { id: "doorbell", label: "Pressing a doorbell button", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "spark-k-form-02",
      title: "Check: where does ice melt fastest?",
      skillId: "ngss.K-PS3-1",
      type: "tap",
      phase: "formative_check",
      prompt: "Three ice cubes, three spots. Tap the spot where an ice cube would melt the FASTEST.",
      difficulty: "core",
      assetRefs: ["img-melting-ice"],
      choices: [
        { id: "sun", label: "Out in the sunshine", correct: true },
        { id: "shade", label: "In the shade", correct: false },
        { id: "cooler", label: "Inside a cooler with a lid", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the place where the ice cube turns to water first.",
            responseMode: "selection",
            supports: ["three large picture zones", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "spark-k-form-03",
      title: "Check: push or pull the book?",
      skillId: "ngss.K-PS2-1",
      type: "voice",
      phase: "formative_check",
      prompt: "You slide a book across the table AWAY from you. Is that a push or a pull? Say your answer.",
      expectedAnswer: "push|a push",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Book slides away from you. One word: push or pull?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "push/pull picture cards as backup taps"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "spark-k-reteach-01",
      title: "Reteach: forces with your body",
      skillId: "ngss.K-PS2-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still mixing up push and pull? Let's put the words in our arms. Reach out and give a high-five to the air — your hand moves AWAY. That is a push. Now hug your arms to your tummy — your arms come TOWARD you. That is a pull. High-five equals push. Hug equals pull. Try both!",
      difficulty: "intro",
      assetRefs: ["img-pull-wagon"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "High-five: push. Hug: pull. Do the move and say the word if you can.",
            responseMode: "gesture",
            supports: ["one gesture per word", "word plays each time the gesture is shown"],
          },
          NON_VERBAL: {
            prompt: "Copy Spark: high-five the air for push, hug your arms for pull.",
            responseMode: "gesture",
            supports: ["gesture-matching with on-screen model", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up a scarf and play tug — the learner pulls it toward themselves. Then place a soft ball against their palm and help them push it away. Name each force word exactly as their arms do it.",
            responseMode: "manipulation",
            supports: ["scarf tug and ball push kit", "narrate-the-action force labeling"],
          },
        },
      },
    },
    {
      id: "spark-k-reteach-02",
      title: "Reteach: the two-cups test",
      skillId: "ngss.K-PS3-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's prove the sunlight idea a slower way — with a real test you can run at lunch. Fill two cups with cool water. Put one cup on a sunny windowsill and one inside a dark cupboard. After lunch, dip a finger in each. The sunny cup feels warmer because sunlight touched it all that time. Same cups, same water — only the sunlight was different.",
      difficulty: "intro",
      assetRefs: ["img-sun-shade"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "spark-k-ind-01",
      title: "The stronger push",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Spark taps a toy truck softly and it rolls a tiny bit, then stops. Predict on your own: what will a much STRONGER push do?",
      difficulty: "core",
      choices: [
        { id: "farther", label: "Make it roll farther and faster", correct: true },
        { id: "shorter", label: "Make it roll a shorter way", correct: false },
        { id: "still", label: "Make it stay perfectly still", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "spark-k-ind-02",
      title: "Slow down the speedy ball",
      skillId: "ngss.K-PS2-2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The ball zooms down the ramp SO fast it flies right past the cup! Spark wants the ball to roll slower so it lands inside. Which fix should Spark try?",
      difficulty: "stretch",
      assetRefs: ["img-ramp-roll"],
      choices: [
        { id: "lower", label: "Make the ramp lower and flatter", correct: true },
        { id: "higher", label: "Lift the ramp even higher", correct: false },
        { id: "extra", label: "Add an extra push at the top", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "spark-k-ind-03",
      title: "Sort the materials bin",
      skillId: "ngss.2-PS1-1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Be a materials scientist! Feel with your eyes: drag each thing to its bin — HARD things to the hard bin, SOFT things to the soft bin.",
      difficulty: "core",
      assetRefs: ["img-materials-trio"],
      choices: [
        { id: "spoon", label: "Metal spoon", value: "zone-hard-bin" },
        { id: "block", label: "Wooden block", value: "zone-hard-bin" },
        { id: "cotton", label: "Cotton ball", value: "zone-soft-bin" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each material picture into the bin with the matching texture picture.",
            responseMode: "manipulation",
            supports: ["texture pictures label both bins", "snap-to-bin assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a real spoon, block, and cotton ball one at a time. Let the learner squeeze each, then hold out two baskets — one with a hard starter object, one with a soft one — and watch which basket the learner drops each item into.",
            responseMode: "manipulation",
            supports: ["real hard/soft object kit with model baskets", "squeeze-then-sort routine"],
          },
        },
      },
    },
    {
      id: "spark-k-ind-04",
      title: "What the drum skin does",
      skillId: "ngss.1-PS4-1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Boom, boom! When the drum makes its sound, something happens to the drum skin — rice grains placed on it even hop around. Tap what the drum skin is doing while the sound plays.",
      difficulty: "stretch",
      assetRefs: ["img-drum-vibrate"],
      choices: [
        { id: "shakes", label: "It shakes back and forth", correct: true },
        { id: "still", label: "It stays perfectly still", correct: false },
        { id: "lights", label: "It lights up", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Watch the drum play. Tap the picture that shows what the skin does.",
            responseMode: "selection",
            supports: ["animated picture answers", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "spark-k-ind-05",
      title: "Keep the water bowl cool",
      skillId: "ngss.K-PS3-2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A puppy's water bowl sits outside at noon, and the sun is blazing. Which cover would keep the water COOLEST?",
      difficulty: "core",
      choices: [
        { id: "umbrella", label: "A wide beach umbrella over it", correct: true },
        { id: "plastic", label: "A sheet of clear plastic wrap", correct: false },
        { id: "nothing", label: "No cover at all", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "spark-k-trans-01",
      title: "Force hunt at home",
      skillId: "ngss.K-PS2-1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Forces hide all over your home! Go find ONE push and ONE pull you really do — maybe pushing a chair in, or pulling open the fridge. Tell me both of your forces.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "push-example",
            description: "Names a real action and correctly calls it a push",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an action but labels it with the wrong force word or none.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Correctly labels the push after the adult acts it out or asks 'away or toward you?'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a genuine push from home and calls it a push.",
              },
            ],
          },
          {
            id: "pull-example",
            description: "Names a real action and correctly calls it a pull",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Gives no pull example or repeats the push example.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Correctly labels the pull with a toward/away prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a genuine pull from home and calls it a pull.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Do one push at home. Do one pull. Say each word as you do it: push... pull.",
            responseMode: "single_word",
            supports: ["one word per action accepted", "photo examples of home pushes and pulls"],
          },
        },
      },
    },
    {
      id: "spark-k-trans-02",
      title: "Save the crayons",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You are at the park with your crayon box, and it is a bright sunny afternoon. Crayons melt when they get hot! Where should you leave the box while you play?",
      difficulty: "stretch",
      choices: [
        { id: "bench", label: "Under the shady bench", correct: true },
        { id: "slide", label: "On the sunny slide", correct: false },
        { id: "sandbox", label: "On the sun-baked sandbox wall", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "spark-k-summ-01",
      title: "Bring the wagon home",
      skillId: "ngss.K-PS2-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final force challenge! Spark's wagon is across the yard, and Spark wants it to come TO her. She grabs the handle. What should she do, and why will it work?",
      difficulty: "core",
      assetRefs: ["img-pull-wagon"],
      choices: [
        { id: "pull", label: "Pull the handle toward herself — pulls bring things closer", correct: true },
        { id: "push", label: "Push the wagon away from herself", correct: false },
        { id: "letgo", label: "Let go and wait for the wagon to roll over", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "force-selection",
            description: "Chooses the force that matches the wanted motion",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a push or waiting; direction of the force is not linked to the goal.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the pull after acting it out or hearing toward/away rephrased.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the pull immediately and unaided.",
              },
            ],
          },
          {
            id: "direction-reasoning",
            description: "Explains the choice using direction words (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or restates the answer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses 'toward me' or 'closer' when prompted for a why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains unprompted that pulls move things toward the puller.",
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
      id: "spark-k-summ-02",
      title: "Explain the warm cracker",
      skillId: "ngss.K-PS3-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Spark ran a real test: she left one cracker in the sun and one in the shade. After lunch, the sunny cracker felt warm and the shady one felt cool. WHY was the sunny cracker warm?",
      difficulty: "stretch",
      choices: [
        { id: "sunlight", label: "Sunlight touched it and heated it up", correct: true },
        { id: "shade", label: "The shade heated the other one less on purpose", correct: false },
        { id: "self", label: "Crackers warm up on their own over time", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "cause-identification",
            description: "Identifies sunlight as the cause of the warming",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Attributes the warmth to the cracker itself or to no cause.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks sunlight as the cause after re-hearing the two-cracker setup.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks sunlight as the cause immediately and unaided.",
              },
            ],
          },
          {
            id: "evidence-use",
            description: "Uses the compared crackers as evidence (follow-up voice turn)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Mentions only one cracker or none when asked how we know.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mentions both crackers when prompted to compare them.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that only the sunlight differed, so sunlight made the difference.",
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
      id: "spark-k-summ-03",
      title: "Design a shade shelter",
      skillId: "ngss.K-PS3-2",
      type: "draw",
      phase: "summative",
      prompt:
        "Engineering time! Spark's ice pop is melting in the sun. Draw a shelter you could build to keep it frozen longer — show the sun, your shelter blocking the sunlight, and the ice pop safe in the shade underneath.",
      difficulty: "stretch",
      assetRefs: ["img-melting-ice"],
      rubric: {
        criteria: [
          {
            id: "blocking-design",
            description: "The drawn structure sits between the sun and the ice pop, blocking light",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Structure is beside or below the ice pop; sunlight path is not blocked.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Structure blocks the sun after a prompt to check where the light comes from.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Structure clearly blocks the sun-to-pop path on the first drawing.",
              },
            ],
          },
          {
            id: "design-explanation",
            description: "Names the parts and tells how the shelter keeps the pop cool (dictation ok)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say what the drawn parts do." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the shade-making part when asked which piece blocks the sun.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains unprompted that the roof blocks sunlight so the pop stays cool.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag building pieces — a roof, walls, and posts — onto the canvas to build a shelter that blocks the sun from the ice pop.",
            responseMode: "manipulation",
            supports: ["building-piece palette replaces freehand drawing", "sun-ray overlay shows when the pop is shaded"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: shine a flashlight 'sun' on a toy ice pop. Offer blocks and a cloth and invite the learner to put something between the light and the pop; celebrate when the shadow covers it and photograph the build.",
            responseMode: "manipulation",
            supports: ["flashlight, blocks, and cloth kit", "shadow-check celebration and photographed work sample"],
          },
        },
      },
    },
  ],
};

export const sparkStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ngss.K-PS2-1",
    "ngss.K-PS2-2",
    "ngss.K-PS3-1",
    "ngss.K-PS3-2",
    "ngss.1-PS4-1",
    "ngss.2-PS1-1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete backyard-lab instructional sequence — 20 activities across instruction, guided practice, formative checks, reteaching, independent practice, transfer, and summative evidence covering pushes and pulls, changing motion, sunlight's warming effect, shade design, sound vibration, and sorting materials; explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and seven checksum-verified inline-SVG assets.",
});
