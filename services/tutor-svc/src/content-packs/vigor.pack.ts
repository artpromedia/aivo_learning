/**
 * Starter content pack for Vigor (Physical Education & Health, K–2).
 *
 * Anchors: `shape-pe-health-k2` skills. Vigor activates a DAPE branch
 * when the learner profile carries motor IEP signals — see
 * `services/tutor-svc/src/lib/dape.ts`.
 *
 * Complete authored instructional sequence for the kindergarten band:
 * locomotor movements (walk, run, hop, gallop), one-foot balance,
 * toss-and-catch with a soft object, warming the body up, and healthy
 * snack choices. Movement activities are performed off-screen and
 * evidenced by facilitator confirmation or learner voice/selection
 * responses; rubrics score observable movement quality. Inline-SVG pose
 * figures and a snack plate keep the pack self-contained; every activity
 * declares its functioning levels explicitly with authored
 * low-communication variants.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const HOP_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 120'><circle cx='50' cy='20' r='12' fill='#ffcc80' stroke='#e65100' stroke-width='3'/><line x1='50' y1='32' x2='50' y2='68' stroke='#1565c0' stroke-width='5'/><line x1='50' y1='42' x2='22' y2='34' stroke='#1565c0' stroke-width='5'/><line x1='50' y1='42' x2='78' y2='34' stroke='#1565c0' stroke-width='5'/><line x1='50' y1='68' x2='48' y2='100' stroke='#1565c0' stroke-width='5'/><line x1='48' y1='100' x2='56' y2='104' stroke='#1565c0' stroke-width='5'/><path d='M50 68 L70 76 L64 92' fill='none' stroke='#1565c0' stroke-width='5'/><line x1='20' y1='114' x2='80' y2='114' stroke='#9e9e9e' stroke-width='3' stroke-dasharray='6 5'/></svg>`;
const GALLOP_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 110 120'><circle cx='62' cy='18' r='12' fill='#ffcc80' stroke='#e65100' stroke-width='3'/><line x1='60' y1='30' x2='52' y2='66' stroke='#2e7d32' stroke-width='5'/><line x1='58' y1='40' x2='84' y2='30' stroke='#2e7d32' stroke-width='5'/><line x1='58' y1='40' x2='34' y2='50' stroke='#2e7d32' stroke-width='5'/><path d='M52 66 L82 80 L86 102' fill='none' stroke='#2e7d32' stroke-width='5'/><path d='M52 66 L30 84 L20 98' fill='none' stroke='#2e7d32' stroke-width='5'/><line x1='8' y1='112' x2='102' y2='112' stroke='#9e9e9e' stroke-width='3'/></svg>`;
const BALANCE_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 110 120'><circle cx='55' cy='18' r='12' fill='#ffcc80' stroke='#e65100' stroke-width='3'/><line x1='55' y1='30' x2='55' y2='70' stroke='#6a1b9a' stroke-width='5'/><line x1='55' y1='40' x2='16' y2='40' stroke='#6a1b9a' stroke-width='5'/><line x1='55' y1='40' x2='94' y2='40' stroke='#6a1b9a' stroke-width='5'/><line x1='55' y1='70' x2='55' y2='108' stroke='#6a1b9a' stroke-width='5'/><path d='M55 70 L76 80 L72 62' fill='none' stroke='#6a1b9a' stroke-width='5'/><line x1='20' y1='110' x2='90' y2='110' stroke='#9e9e9e' stroke-width='3'/></svg>`;
const TOSS_CATCH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 120'><circle cx='30' cy='40' r='10' fill='#ffcc80' stroke='#e65100' stroke-width='2'/><line x1='30' y1='50' x2='30' y2='84' stroke='#c62828' stroke-width='4'/><line x1='30' y1='58' x2='48' y2='46' stroke='#c62828' stroke-width='4'/><line x1='30' y1='84' x2='22' y2='108' stroke='#c62828' stroke-width='4'/><line x1='30' y1='84' x2='40' y2='108' stroke='#c62828' stroke-width='4'/><circle cx='150' cy='40' r='10' fill='#ffcc80' stroke='#e65100' stroke-width='2'/><line x1='150' y1='50' x2='150' y2='84' stroke='#1565c0' stroke-width='4'/><line x1='150' y1='58' x2='132' y2='46' stroke='#1565c0' stroke-width='4'/><line x1='150' y1='84' x2='142' y2='108' stroke='#1565c0' stroke-width='4'/><line x1='150' y1='84' x2='158' y2='108' stroke='#1565c0' stroke-width='4'/><path d='M50 44 Q90 6 130 44' fill='none' stroke='#f57f17' stroke-width='3' stroke-dasharray='7 6'/><circle cx='90' cy='24' r='9' fill='#fdd835' stroke='#f57f17' stroke-width='3'/></svg>`;
const STRETCH_FIGURE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 130'><circle cx='50' cy='30' r='12' fill='#ffcc80' stroke='#e65100' stroke-width='3'/><line x1='50' y1='42' x2='50' y2='82' stroke='#00838f' stroke-width='5'/><line x1='50' y1='50' x2='30' y2='14' stroke='#00838f' stroke-width='5'/><line x1='50' y1='50' x2='70' y2='14' stroke='#00838f' stroke-width='5'/><line x1='50' y1='82' x2='40' y2='114' stroke='#00838f' stroke-width='5'/><line x1='50' y1='82' x2='60' y2='114' stroke='#00838f' stroke-width='5'/><circle cx='26' cy='10' r='4' fill='#fdd835'/><circle cx='74' cy='10' r='4' fill='#fdd835'/><line x1='16' y1='118' x2='84' y2='118' stroke='#9e9e9e' stroke-width='3'/></svg>`;
const SNACK_PLATE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 120'><circle cx='75' cy='62' r='50' fill='#eceff1' stroke='#607d8b' stroke-width='3'/><circle cx='58' cy='48' r='16' fill='#e53935' stroke='#b71c1c' stroke-width='2'/><line x1='58' y1='32' x2='60' y2='24' stroke='#5d4037' stroke-width='3'/><path d='M60 26 q8 -6 12 2' fill='none' stroke='#2e7d32' stroke-width='3'/><g fill='#fb8c00' stroke='#e65100' stroke-width='2'><rect x='78' y='58' width='34' height='8' rx='4'/><rect x='72' y='72' width='34' height='8' rx='4'/></g><path d='M138 46 L166 46 L162 104 L142 104 Z' fill='#b3e5fc' stroke='#0277bd' stroke-width='3'/><line x1='140' y1='60' x2='164' y2='60' stroke='#0277bd' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "vigor-pe-health-k2-starter",
  title: "Vigor — PE & Health K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "K",
  skillGraphRefs: ["shape-pe-health-k2"],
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
        "Movements are modeled with pose figures and narrated cues, performed off-screen in a cleared space, and evidenced by learner self-report selections, spoken reflections, or a facilitator tapping what they observed; health items use picture-supported choices.",
      supports: ["narrated movement modeling with pose figures", "facilitator observation confirmations for off-screen movement"],
      responseModes: ["selection", "verbal", "gesture"],
    },
    SUPPORTED: {
      description:
        "Each movement is broken into one cue at a time (feet, then arms, then eyes) with a modeled demonstration before every try; choice sets stay at three or fewer, rest breaks are offered between movement bouts, and extra thinking time is always on.",
      supports: ["one-cue-at-a-time movement scripts", "modeled demonstration before each try", "built-in rest breaks"],
      responseModes: ["selection", "gesture", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Movement reflections accept a single word or a point at a pose picture instead of a sentence; snack and safety questions accept one-word answers with picture cards.",
      supports: ["single-word reflection stems", "pose and snack picture cards to point at"],
      responseModes: ["single_word", "pointing", "gesture"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by doing the movement while a facilitator taps what was observed, or by the learner pointing at pose pictures and dragging snack cards; no spoken responses are ever required.",
      supports: ["facilitator-tap observation checklists", "point-and-drag picture responses"],
      responseModes: ["gesture", "pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-supported movement play and real-object choices: rocking and stepping with hands held, reaching for a rolled ball, co-stretching, and choosing between real snack items. Evidence is the learner's observable participation — weight shifts, reaches, grasps, releases — recorded by the facilitator.",
      supports: ["hands-held supported movement routines", "real-object snack and ball kits with observation protocol"],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-hop-figure",
      kind: "inline_svg",
      src: HOP_FIGURE_SVG,
      alt: "A stick figure hopping: standing tall on one foot just above the ground line, other knee bent up, arms out for balance.",
    },
    {
      id: "img-gallop-figure",
      kind: "inline_svg",
      src: GALLOP_FIGURE_SVG,
      alt: "A stick figure galloping: leaning forward with the front leg reaching ahead and the back leg trailing behind.",
    },
    {
      id: "img-balance-figure",
      kind: "inline_svg",
      src: BALANCE_FIGURE_SVG,
      alt: "A stick figure balancing on one straight leg with the other foot lifted behind and both arms stretched out wide like airplane wings.",
    },
    {
      id: "img-toss-catch",
      kind: "inline_svg",
      src: TOSS_CATCH_SVG,
      alt: "Two stick figures facing each other with a yellow ball flying between them along a gentle dotted rainbow arc.",
    },
    {
      id: "img-stretch-figure",
      kind: "inline_svg",
      src: STRETCH_FIGURE_SVG,
      alt: "A stick figure warming up: both arms reaching high over its head with little sun sparks at the fingertips.",
    },
    {
      id: "img-snack-plate",
      kind: "inline_svg",
      src: SNACK_PLATE_SVG,
      alt: "A snack plate holding a red apple and two orange carrot sticks, with a cup of water beside it.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "vigor-pe-inst-01",
      title: "Four ways to travel",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our bodies can travel in different ways, and each way has its own rule. WALK: one foot always touches the floor. RUN: both feet fly for a tiny moment — eyes look ahead at your space. HOP: one foot does all the work while the other knee stays up, like the figure in the picture. GALLOP: one foot leads the way and the back foot chases it but never passes. Stand up in your cleared space and try each one with me!",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Walk: one foot down. Run: eyes ahead. Hop: one foot. Gallop: front foot leads. Show me one move.",
            responseMode: "gesture",
            supports: ["one movement cue at a time with its picture", "do-the-move response instead of words"],
          },
          NON_VERBAL: {
            prompt: "Watch each mover picture light up. Copy that move in your space while your helper watches.",
            responseMode: "gesture",
            supports: ["light-up pose pictures as cues", "facilitator confirms each copied move by tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands and take slow steps together, then rock into a gentle gallop rhythm — step-together, step-together. Accept supported stepping, bouncing, or weight-shifting as participation.",
            responseMode: "gesture",
            supports: ["hands-held supported travel routine", "step-together rhythm chant"],
          },
        },
      },
    },
    {
      id: "vigor-pe-inst-02",
      title: "Wake up your muscles",
      skillId: "shape.k2.s3.warmup",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before big playing, our muscles need a wake-up call — that's a warm-up! Watch the stretcher in the picture. Reach both arms up to the sky, s-l-o-w, and hold while we count to five. Now roll your shoulders like big slow wheels, forward five times. Last, march gently in place while you count to ten. Warm muscles are stretchy and strong, so our bodies are ready and safe.",
      difficulty: "intro",
      assetRefs: ["img-stretch-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Warm-up time. Reach up high — hold. Roll shoulders. March slow. Copy each picture.",
            responseMode: "gesture",
            supports: ["one warm-up move per screen with a count", "copy-the-pose response, no words"],
          },
          NON_VERBAL: {
            prompt: "Copy the stretching figure: arms up for the count of five, then slow shoulder rolls.",
            responseMode: "gesture",
            supports: ["animated stretch model with visual counter", "facilitator confirms the hold by tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit facing the learner and guide both their arms gently up over their head, hold briefly, and lower — three times, with a slow 'uuup... and dooown' chant. Accept relaxed guided reaching or independent partial reaches as participation.",
            responseMode: "gesture",
            supports: ["hand-guided reach-and-lower routine", "slow up-down chant pacing"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "vigor-pe-guided-01",
      title: "Spot the hop",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's use our movement eyes together. A HOP happens on one foot, with the other knee held up. Look at the movers and tap the one who is HOPPING.",
      difficulty: "intro",
      assetRefs: ["img-hop-figure", "img-gallop-figure", "img-balance-figure"],
      choices: [
        { id: "hop", label: "The mover on one foot with the other knee lifted", correct: true },
        { id: "gallop", label: "The mover leaning ahead with one leg reaching forward", correct: false },
        { id: "balance", label: "The mover standing frozen with arms out wide", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the hopper.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "pose pictures animate on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the mover on one foot.",
            responseMode: "pointing",
            supports: ["large pose-picture targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "vigor-pe-guided-02",
      title: "Gallop across the room",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Time to move! Stand up, pick a wall, and GALLOP there and back — remember, the same foot leads the whole way. When you're done, tap the sentence that tells what your feet did.",
      difficulty: "core",
      assetRefs: ["img-gallop-figure"],
      choices: [
        { id: "same-lead", label: "My front foot stayed in front the whole way", correct: true },
        { id: "switched", label: "I switched my lead foot every step, like running", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Gallop to the wall and back while your helper watches. Then point to the picture showing how your feet moved.",
            responseMode: "pointing",
            supports: ["facilitator confirms the gallop by tap", "foot-pattern pictures replace sentences"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands or support them at the trunk and travel a short line together in a gallop rhythm — step-together, step-together. Accept supported stepping or rhythmic bouncing along the line as the response.",
            responseMode: "gesture",
            supports: ["supported travel line with floor markers", "step-together rhythm cue"],
          },
        },
      },
    },
    {
      id: "vigor-pe-guided-03",
      title: "Before the big game",
      skillId: "shape.k2.s3.warmup",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt: "We're about to play a running game of tag. Let's decide together: what should our bodies do FIRST?",
      difficulty: "core",
      assetRefs: ["img-stretch-figure"],
      choices: [
        { id: "warmup", label: "Gentle stretches and slow marching to warm up", correct: true },
        { id: "sprint", label: "Run as fast as possible right away", correct: false },
        { id: "nap", label: "Lie down for a long rest on the floor", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Before tag: stretch first, or run fast first? Say one word or point.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture beside each choice"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "vigor-pe-form-01",
      title: "Check: flamingo count of three",
      skillId: "shape.k2.s1.balance",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Balance check! Stand like the figure in the picture — on one foot, arms out wide — while you count to THREE out loud or in your head. Then tap what happened.",
      difficulty: "core",
      assetRefs: ["img-balance-figure"],
      choices: [
        { id: "held", label: "I stayed up for the whole count of three", correct: true },
        { id: "dropped", label: "My lifted foot came down before three", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Balance on one foot like the picture while your helper counts to three, then your helper taps what they saw.",
            responseMode: "gesture",
            supports: ["facilitator observation tap", "visual 1-2-3 counter on screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: support the learner under the arms or at the hands and help them shift weight onto one foot for a moment. Accept a brief supported weight shift, lifting one foot, or steady standing with support as the response.",
            responseMode: "gesture",
            supports: ["supported weight-shift protocol", "facilitator records the hold length"],
          },
        },
      },
    },
    {
      id: "vigor-pe-form-02",
      title: "Check: the always-touching foot",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Movement rules quiz! Which way of traveling keeps ONE foot touching the ground at ALL times?",
      difficulty: "core",
      assetRefs: ["img-gallop-figure"],
      choices: [
        { id: "walk", label: "Walking", correct: true },
        { id: "run", label: "Running", correct: false },
        { id: "jump", label: "Jumping with both feet", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One foot always on the floor — walk, run, or jump? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "each choice animates its feet on touch"],
          },
        },
      },
    },
    {
      id: "vigor-pe-form-03",
      title: "Check: go-power snack",
      skillId: "shape.k2.health.choose",
      type: "tap",
      phase: "formative_check",
      prompt: "Your body is hungry after moving. Tap the snack that gives your body strong GO-power for playing.",
      difficulty: "core",
      assetRefs: ["img-snack-plate"],
      choices: [
        { id: "apple", label: "Crunchy apple slices and carrot sticks", correct: true },
        { id: "candy", label: "A big bag of candy", correct: false },
        { id: "soda", label: "A cup of fizzy soda", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the go-power snack.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "snack names spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the apple and carrots.",
            responseMode: "pointing",
            supports: ["large snack-picture targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "vigor-pe-reteach-01",
      title: "Reteach: grow tree roots",
      skillId: "shape.k2.s1.balance",
      type: "narration",
      phase: "reteach",
      prompt:
        "Wobbly balance? Let's try it a brand-new way — become a TREE. First, pick one spot on the wall and keep your eyes glued to it; still eyes make a still body. Next, spread your arms like branches. Now press your standing foot into the floor and imagine roots growing from your toes deep into the ground. Lift the other foot just a tiny bit — even one finger-width counts. Trees start small and grow tall!",
      difficulty: "intro",
      assetRefs: ["img-balance-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Be a tree. Eyes on one spot. Arms out. Foot pressed down. Lift the other foot a tiny bit.",
            responseMode: "gesture",
            supports: ["one tree cue at a time", "do-the-pose response, no words"],
          },
          NON_VERBAL: {
            prompt: "Copy the tree pose from the picture: eyes on a spot, arms wide, one foot barely lifted.",
            responseMode: "gesture",
            supports: ["step-by-step pose pictures", "facilitator confirms the hold by tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stand behind the learner with hands at their sides. Rock weight slowly to one foot and back, chanting 'tree sways... tree stands'. Accept leaning, weight-shifting, or lifting a heel with support as participation.",
            responseMode: "gesture",
            supports: ["supported sway-and-stand routine", "tree chant pacing cue"],
          },
        },
      },
    },
    {
      id: "vigor-pe-reteach-02",
      title: "Reteach: gallop with magic words",
      skillId: "shape.k2.s1.locomotor",
      type: "narration",
      phase: "reteach",
      prompt:
        "If galloping got mixed up with running, these magic words fix it: 'STEP-together, STEP-together'. Put a sticker or a dot of tape on your front shoe — that's your leader foot. Say the words out loud as you move: the leader foot STEPS ahead, the back foot comes TOGETHER behind it, and the leader never lets the back foot pass. Slow at first, then a little faster, like a pony warming up.",
      difficulty: "intro",
      assetRefs: ["img-gallop-figure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sticker on the front shoe. Move and whisper: step-together, step-together.",
            responseMode: "gesture",
            supports: ["leader-foot sticker cue", "whispered or silent rhythm accepted"],
          },
          NON_VERBAL: {
            prompt: "Sticker on your front shoe. Move with the drum rhythm on screen: step... together... step... together.",
            responseMode: "gesture",
            supports: ["visual rhythm pulse to move with", "facilitator confirms the leader foot stayed in front"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place the learner's hands on your forearms, face them, and travel sideways together in the step-together rhythm, exaggerating the pause between steps. Accept the learner moving with you or bouncing to the rhythm as participation.",
            responseMode: "gesture",
            supports: ["face-to-face supported gallop", "exaggerated step-together pacing"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "vigor-pe-ind-01",
      title: "Balance on both sides",
      skillId: "shape.k2.s1.balance",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Your solo balance mission: balance on your RIGHT foot and count out loud to five, then switch and balance on your LEFT foot counting to five. Which side felt steadier, and what trick did you use to stay up?",
      freeForm: true,
      difficulty: "core",
      assetRefs: ["img-balance-figure"],
      rubric: {
        criteria: [
          {
            id: "attempts-both-sides",
            description: "Attempts the balance on each foot for a counted hold (facilitator observes)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Attempts one side only, or holds are under one count on both sides.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Attempts both sides; one side reaches a three-count hold.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds a counted balance near five on both sides, with visible reset between tries.",
              },
            ],
          },
          {
            id: "names-strategy",
            description: "Identifies a steadying strategy in their reflection",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No strategy named, even when asked what helped." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a strategy when options are offered ('eyes on a spot or arms out?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously names a taught strategy (still eyes, wide arms, pressed foot).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Balance right foot, count five. Balance left foot, count five. Say one word: which side won?",
            responseMode: "single_word",
            supports: ["single-word reflection accepted", "left/right cards to point at instead"],
          },
        },
      },
    },
    {
      id: "vigor-pe-ind-02",
      title: "Five tosses, alligator hands",
      skillId: "shape.k2.s1.toss_catch",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Grab a soft ball or a rolled-up sock. Toss it up about as high as your eyes and catch it with two hands snapping shut like an alligator mouth. Try FIVE tosses, then tap how it went.",
      difficulty: "core",
      assetRefs: ["img-toss-catch"],
      choices: [
        { id: "three-plus", label: "I caught three or more out of five", correct: true },
        { id: "one-two", label: "I caught one or two", correct: false },
        { id: "none", label: "The sock got away every time", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Do five sock tosses with alligator hands while your helper counts catches. Your helper taps the count for you.",
            responseMode: "gesture",
            supports: ["facilitator counts and taps the result", "visual five-toss tracker on screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit close and roll or gently hand the soft ball toward the learner's hands five times. Accept reaching, grasping, holding, or pushing the ball back as catches. Record how many exchanges happened.",
            responseMode: "manipulation",
            supports: ["close-range ball exchange protocol", "soft textured ball kit"],
          },
        },
      },
    },
    {
      id: "vigor-pe-ind-03",
      title: "Catcher's secret",
      skillId: "shape.k2.s1.toss_catch",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Here's a catcher's quiz: where should your EYES be while the ball flies to you?",
      difficulty: "core",
      assetRefs: ["img-toss-catch"],
      choices: [
        { id: "on-ball", label: "On the ball the whole time it flies", correct: true },
        { id: "on-shoes", label: "Down on my shoes", correct: false },
        { id: "closed", label: "Closed tight so I feel brave", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Catching: eyes on the ball, or eyes closed? Say one word or point.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture beside each choice"],
          },
        },
      },
    },
    {
      id: "vigor-pe-ind-04",
      title: "Sort the warm-up moves",
      skillId: "shape.k2.s3.warmup",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Some moves wake up muscles and some are for resting. Drag each card to its box: WARM-UP moves go by the stretching figure, RESTING things go by the pillow.",
      difficulty: "core",
      assetRefs: ["img-stretch-figure"],
      choices: [
        { id: "reach-sky", label: "Reach up to the sky and hold", value: "zone-warmup" },
        { id: "shoulder-rolls", label: "Slow shoulder rolls", value: "zone-warmup" },
        { id: "march-place", label: "Gentle marching in place", value: "zone-warmup" },
        { id: "blanket", label: "Lying still under a blanket", value: "zone-rest" },
        { id: "sleep", label: "Closing your eyes to sleep", value: "zone-rest" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each picture card to the stretching figure or to the pillow.",
            responseMode: "manipulation",
            supports: ["picture-only move cards", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "vigor-pe-ind-05",
      title: "The thirsty body",
      skillId: "shape.k2.health.choose",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "You played hard outside and now your body feels thirsty. Which drink helps your body the very most?",
      difficulty: "core",
      assetRefs: ["img-snack-plate"],
      choices: [
        { id: "water", label: "A cup of cool water", correct: true },
        { id: "soda", label: "A fizzy soda", correct: false },
        { id: "ignore", label: "Nothing — thirst goes away by itself", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "vigor-pe-trans-01",
      title: "Moving through a crowded playground",
      skillId: "shape.k2.s1.locomotor",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You're at a busy playground and the grass is full of kids playing. You need to get to the slide on the other side. Which way of moving keeps EVERYONE safe?",
      difficulty: "stretch",
      choices: [
        { id: "walk-watch", label: "Walk, watching the open spaces in front of you", correct: true },
        { id: "sprint", label: "Run through the crowd as fast as you can", correct: false },
        { id: "backward", label: "Gallop backward as a fun surprise", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Crowded playground. Walk and watch, or run fast? Say one word or point.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "picture beside each choice"],
          },
        },
      },
    },
    {
      id: "vigor-pe-trans-02",
      title: "Be the family snack helper",
      skillId: "shape.k2.health.choose",
      type: "voice",
      phase: "transfer",
      prompt:
        "Tonight, be the snack helper at home! Pick one healthy snack for your family — maybe fruit, veggie sticks, or yogurt. Tell me what you'll pick and why it's good for the bodies in your family.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-snack-plate"],
      rubric: {
        criteria: [
          {
            id: "healthy-selection",
            description: "Chooses a snack that is genuinely an everyday healthy option",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a sometimes-treat (candy, soda) even after healthy examples are offered.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses a healthy snack from offered examples.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a healthy snack beyond the given examples.",
              },
            ],
          },
          {
            id: "body-reason",
            description: "Gives a body-based reason for the choice",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or a non-body reason only ('it's yummy')." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a body reason with a stem ('what does it give your body?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously links the snack to the body ('carrots give go-power / help my eyes').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Snack helper! Say one word: which healthy snack will you pick tonight?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "healthy snack photo menu to point at"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at real snack time, set out a piece of fruit and a cup of water within reach. Name each item as the learner explores. Accept reaching for, holding, or tasting either healthy item as the choice; note which one they went to first.",
            responseMode: "manipulation",
            supports: ["real snack-choice tray", "reach-and-choose observation protocol"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "vigor-pe-summ-01",
      title: "Movement show: three moves in a row",
      skillId: "shape.k2.s1.locomotor",
      type: "tap",
      phase: "summative",
      prompt:
        "It's your movement show! With your grown-up watching: WALK to the wall, HOP back on one foot, then GALLOP one lap with the same foot leading. Your grown-up taps every move that followed its rule.",
      difficulty: "stretch",
      assetRefs: ["img-hop-figure", "img-gallop-figure"],
      choices: [
        { id: "walk-ok", label: "The walk kept one foot on the floor at all times", correct: true },
        { id: "hop-ok", label: "The hop stayed on one foot without switching", correct: true },
        { id: "gallop-ok", label: "The gallop kept the same lead foot the whole lap", correct: true },
      ],
      rubric: {
        criteria: [
          {
            id: "pattern-accuracy",
            description: "Each locomotor movement follows its foot rule (facilitator observes)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "One or none of the three movements follows its rule, even after a re-demonstration.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two movements follow their rules; the third improves with a verbal cue.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three movements follow their rules on the first show, unprompted.",
              },
            ],
          },
          {
            id: "body-control",
            description: "Moves with control and safe spacing (no bumping, falls, or flailing)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Loses control — bumps furniture, falls, or cannot stop at the wall.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mostly controlled with one stumble or wide wobble, self-recovered.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Smooth, controlled travel with clean stops at each change of movement.",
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
              "Do your movement show — walk, hop back, gallop a lap — while your helper watches and taps each move that followed its rule.",
            responseMode: "gesture",
            supports: ["facilitator observation checklist taps", "pose pictures shown as reminders before each move"],
          },
        },
      },
    },
    {
      id: "vigor-pe-summ-02",
      title: "Flamingo five and the steady trick",
      skillId: "shape.k2.s1.balance",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final flamingo challenge! Balance on one foot while your grown-up counts slowly to FIVE. Then answer: which trick keeps a balancer steadiest?",
      difficulty: "stretch",
      assetRefs: ["img-balance-figure"],
      choices: [
        { id: "eyes-spot", label: "Eyes locked on one still spot, arms out wide", correct: true },
        { id: "eyes-closed", label: "Eyes closed with arms squeezed to my sides", correct: false },
        { id: "look-feet", label: "Watching my feet and leaning way forward", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "balance-hold",
            description: "Holds the one-foot balance during the counted five (facilitator observes)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Foot comes down before the count of two on both attempts.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Holds to three or four, or reaches five with a touch-down and restart.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds a steady balance through the full count of five on at least one side.",
              },
            ],
          },
          {
            id: "strategy-knowledge",
            description: "Identifies the effective steadying strategy (observed choice)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a wobble-making option even after trying the tricks out.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the steady trick after re-trying both ways with the facilitator.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the steady trick right away and can show it in their own balance.",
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
      id: "vigor-pe-summ-03",
      title: "Build the power snack plate",
      skillId: "shape.k2.health.choose",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show off your healthy-choice smarts! Build a snack plate for after playing: drag TWO everyday power foods onto the plate and put the sometimes-treats in the sometimes box. Then tell one reason for a food you picked.",
      difficulty: "stretch",
      assetRefs: ["img-snack-plate"],
      choices: [
        { id: "apple-card", label: "Apple slices", value: "zone-plate" },
        { id: "carrot-card", label: "Carrot sticks", value: "zone-plate" },
        { id: "water-card", label: "Cup of water", value: "zone-plate" },
        { id: "candy-card", label: "Candy bar", value: "zone-sometimes" },
        { id: "soda-card", label: "Fizzy soda", value: "zone-sometimes" },
      ],
      rubric: {
        criteria: [
          {
            id: "sorts-foods",
            description: "Sorts everyday power foods onto the plate and treats into the sometimes box (observed placement)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Places treats on the plate or power foods in the sometimes box after re-reading the labels.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Sorts correctly with one self-corrected swap or one label re-read.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Sorts every card correctly on the first pass.",
              },
            ],
          },
          {
            id: "explains-choice",
            description: "Gives a body-based reason for one plate food (follow-up turn, spoken or pointed)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason offered, or 'because I like it' only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a body reason with a sentence stem ('water helps my body...').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously gives a body-based reason ('water puts back what I sweated out').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag two power foods to the plate. Treats go in the sometimes box. Then say one word: why?",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "single-word reason accepted"],
          },
          NON_VERBAL: {
            prompt: "Drag each food picture to the plate or the sometimes box. Then point to the food that helps a thirsty body.",
            responseMode: "manipulation",
            supports: ["picture-only food cards", "point-to-answer follow-up instead of speech"],
          },
        },
      },
    },
  ],
};

export const vigorStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "shape.k2.s1.locomotor",
    "shape.k2.s1.balance",
    "shape.k2.s1.toss_catch",
    "shape.k2.s3.warmup",
    "shape.k2.health.choose",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete 20-activity instructional sequence across all five SHAPE starter skills — direct instruction on the four locomotor patterns and warming up, guided off-screen movement with facilitator confirmation, independent balance/toss/sorting practice with formative checks, tree-roots and step-together reteaches, playground and snack-helper transfer, and a summative movement show, balance challenge, and snack-plate build scored by observable-movement-quality rubrics. Adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG pose and snack assets.",
});
