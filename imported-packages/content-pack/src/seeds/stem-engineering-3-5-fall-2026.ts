/**
 * STEM Engineering, Grades 3-5 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `ngss-engineering-design-3-5` (NGSS 3-5-ETS1). The arc runs one design
 * story — an egg-drop lander built from straws, a paper cup, and tape —
 * through the whole cycle: defining the problem with criteria and
 * constraints, imagining and comparing solutions, planning fair drop
 * tests, improving from data, and documenting everything in an
 * engineering notebook. Direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer to
 * home investigations → summative evidence on a fresh design brief.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DESIGN_CYCLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 220'><circle cx='130' cy='110' r='62' fill='none' stroke='#999' stroke-width='3' stroke-dasharray='7 6'/><polygon points='186,88 198,104 178,106' fill='#999'/><polygon points='74,132 62,116 82,114' fill='#999'/><rect x='95' y='8' width='70' height='26' rx='6' fill='#2a7de1'/><text x='130' y='26' font-size='12' text-anchor='middle' fill='#fff' font-family='sans-serif'>ASK</text><rect x='192' y='64' width='64' height='26' rx='6' fill='#8a4fd3'/><text x='224' y='82' font-size='11' text-anchor='middle' fill='#fff' font-family='sans-serif'>IMAGINE</text><rect x='168' y='176' width='60' height='26' rx='6' fill='#1f9d55'/><text x='198' y='194' font-size='12' text-anchor='middle' fill='#fff' font-family='sans-serif'>PLAN</text><rect x='34' y='176' width='64' height='26' rx='6' fill='#e8710a'/><text x='66' y='194' font-size='11' text-anchor='middle' fill='#fff' font-family='sans-serif'>CREATE</text><rect x='4' y='64' width='66' height='26' rx='6' fill='#d3387f'/><text x='37' y='82' font-size='11' text-anchor='middle' fill='#fff' font-family='sans-serif'>IMPROVE</text><text x='130' y='115' font-size='12' text-anchor='middle' fill='#555' font-family='sans-serif'>TEST</text></svg>`;
const EGG_LANDER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 140'><path d='M20 45 a40 40 0 0 1 80 0 z' fill='#e8710a'/><path d='M40 45 a20 32 0 0 1 40 0' fill='none' stroke='#b3560a' stroke-width='2'/><line x1='20' y1='45' x2='47' y2='95' stroke='#555' stroke-width='2'/><line x1='60' y1='45' x2='60' y2='92' stroke='#555' stroke-width='2'/><line x1='100' y1='45' x2='73' y2='95' stroke='#555' stroke-width='2'/><ellipse cx='60' cy='102' rx='10' ry='13' fill='#fff3d6' stroke='#c9a36a' stroke-width='2'/><path d='M45 95 L75 95 L70 125 L50 125 Z' fill='#d9d9d9' stroke='#888' stroke-width='2' fill-opacity='0.75'/><line x1='50' y1='125' x2='38' y2='138' stroke='#f2c14e' stroke-width='4'/><line x1='70' y1='125' x2='82' y2='138' stroke='#f2c14e' stroke-width='4'/></svg>`;
const DROP_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 140'><text x='120' y='12' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>Drops survived out of 5</text><line x1='30' y1='18' x2='30' y2='110' stroke='#333' stroke-width='2'/><line x1='30' y1='110' x2='210' y2='110' stroke='#333' stroke-width='2'/><rect x='45' y='30' width='36' height='80' fill='#2a7de1'/><text x='63' y='26' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>4</text><rect x='100' y='50' width='36' height='60' fill='#1f9d55'/><text x='118' y='46' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>3</text><rect x='155' y='90' width='36' height='20' fill='#e8710a'/><text x='173' y='86' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>1</text><text x='63' y='122' font-size='8' text-anchor='middle' fill='#333' font-family='sans-serif'>parachute</text><text x='118' y='122' font-size='8' text-anchor='middle' fill='#333' font-family='sans-serif'>straw legs</text><text x='173' y='122' font-size='8' text-anchor='middle' fill='#333' font-family='sans-serif'>bare cup</text></svg>`;
const NOTEBOOK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 120'><rect x='20' y='6' width='140' height='108' fill='#fffdf5' stroke='#bbb' stroke-width='2'/><circle cx='20' cy='22' r='4' fill='none' stroke='#888' stroke-width='2'/><circle cx='20' cy='46' r='4' fill='none' stroke='#888' stroke-width='2'/><circle cx='20' cy='70' r='4' fill='none' stroke='#888' stroke-width='2'/><circle cx='20' cy='94' r='4' fill='none' stroke='#888' stroke-width='2'/><path d='M40 34 a14 14 0 0 1 28 0 z' fill='#e8710a'/><line x1='40' y1='34' x2='48' y2='52' stroke='#555' stroke-width='1.5'/><line x1='68' y1='34' x2='60' y2='52' stroke='#555' stroke-width='1.5'/><rect x='47' y='52' width='14' height='10' fill='#d9d9d9' stroke='#888'/><line x1='84' y1='24' x2='70' y2='30' stroke='#d3387f' stroke-width='1.5'/><text x='86' y='27' font-size='8' fill='#d3387f' font-family='sans-serif'>parachute</text><line x1='40' y1='78' x2='150' y2='78' stroke='#ccc' stroke-width='2'/><line x1='40' y1='92' x2='150' y2='92' stroke='#ccc' stroke-width='2'/><text x='40' y='74' font-size='9' fill='#555' font-family='sans-serif'>Test 1: egg safe!</text><text x='40' y='106' font-size='9' fill='#555' font-family='sans-serif'>Next: shorter strings</text></svg>`;
const MATERIALS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 95'><rect x='4' y='66' width='192' height='20' rx='4' fill='#c9a36a'/><line x1='16' y1='62' x2='34' y2='18' stroke='#f2c14e' stroke-width='4'/><line x1='28' y1='62' x2='46' y2='18' stroke='#e07b7b' stroke-width='4'/><line x1='40' y1='62' x2='58' y2='18' stroke='#2a7de1' stroke-width='4'/><line x1='52' y1='62' x2='70' y2='18' stroke='#1f9d55' stroke-width='4'/><circle cx='100' cy='48' r='17' fill='#7fb3e6' stroke='#3d6ea5' stroke-width='2'/><circle cx='100' cy='48' r='7' fill='#fff'/><path d='M130 32 L156 32 L151 64 L135 64 Z' fill='#d9d9d9' stroke='#888' stroke-width='2'/><ellipse cx='177' cy='50' rx='11' ry='15' fill='#fff3d6' stroke='#c9a36a' stroke-width='2'/></svg>`;
const TWO_DESIGNS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'><line x1='120' y1='8' x2='120' y2='142' stroke='#bbb' stroke-width='2' stroke-dasharray='5 5'/><circle cx='18' cy='18' r='11' fill='#2a7de1'/><text x='18' y='23' font-size='12' text-anchor='middle' fill='#fff' font-family='sans-serif'>A</text><path d='M30 60 a30 30 0 0 1 60 0 z' fill='#e8710a'/><line x1='30' y1='60' x2='50' y2='100' stroke='#555' stroke-width='2'/><line x1='90' y1='60' x2='70' y2='100' stroke='#555' stroke-width='2'/><path d='M48 100 L72 100 L68 124 L52 124 Z' fill='#d9d9d9' stroke='#888' stroke-width='2'/><ellipse cx='60' cy='106' rx='8' ry='10' fill='#fff3d6' stroke='#c9a36a'/><circle cx='138' cy='18' r='11' fill='#1f9d55'/><text x='138' y='23' font-size='12' text-anchor='middle' fill='#fff' font-family='sans-serif'>B</text><polygon points='180,50 145,120 215,120' fill='none' stroke='#f2c14e' stroke-width='5'/><line x1='162' y1='86' x2='198' y2='86' stroke='#f2c14e' stroke-width='4'/><line x1='180' y1='50' x2='180' y2='120' stroke='#f2c14e' stroke-width='3'/><ellipse cx='180' cy='100' rx='9' ry='12' fill='#fff3d6' stroke='#c9a36a' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-3-5-fall-2026",
  title: "STEM Engineering · Grades 3-5 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "3",
  skillGraphRefs: ["ngss-engineering-design-3-5"],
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
        "Full spoken and written design briefs with diagrams beside every question; learners respond by selecting, speaking, dragging design cards, or sketching without additional scaffolds.",
      supports: ["read-aloud prompt audio", "design-cycle anchor chart available on demand"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Design briefs are chunked into one rule at a time with a worked example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Every design question accepts a single word or a touch: criteria/constraint sorting becomes goal-or-limit taps, and improvement ideas can be named in one or two words.",
      supports: ["single-word answer stems", "tappable goal/limit choice cards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping or dragging: designs are compared by tapping cards, the cycle is ordered by dragging steps, and test data is read by tapping bars — never by speech.",
      supports: ["drag-and-drop design cards", "tap-to-choose chart overlays"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated exploration of real build materials — straws, paper cups, tape, and a plastic egg the learner holds, places, and hands over; design evidence is observed from the learner's reaching, placing, and building actions rather than symbol selection.",
      supports: ["real build-material kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-design-cycle",
      kind: "inline_svg",
      src: DESIGN_CYCLE_SVG,
      alt: "The engineering design cycle: five labeled steps — Ask, Imagine, Plan, Create, Improve — arranged in a circle around the word Test, with arrows showing the loop repeats.",
    },
    {
      id: "img-egg-lander",
      kind: "inline_svg",
      src: EGG_LANDER_SVG,
      alt: "An egg-drop lander: an orange paper parachute with strings holding a paper cup, an egg tucked inside the cup, and two straw legs angled out below.",
    },
    {
      id: "img-drop-chart",
      kind: "inline_svg",
      src: DROP_CHART_SVG,
      alt: "A bar chart titled 'Drops survived out of 5': the parachute lander survived 4, the straw-legs lander 3, and the bare cup 1.",
    },
    {
      id: "img-notebook",
      kind: "inline_svg",
      src: NOTEBOOK_SVG,
      alt: "An engineering notebook page with a small labeled sketch of a parachute lander, the note 'Test 1: egg safe!', and the plan 'Next: shorter strings'.",
    },
    {
      id: "img-materials",
      kind: "inline_svg",
      src: MATERIALS_SVG,
      alt: "The allowed build materials on a tray: colored straws, a roll of tape, a paper cup, and an egg.",
    },
    {
      id: "img-two-designs",
      kind: "inline_svg",
      src: TWO_DESIGNS_SVG,
      alt: "Two egg-lander designs side by side: design A hangs the cup and egg from a wide parachute; design B holds the egg inside a triangular cage built from straws.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "stem35-inst-01",
      title: "Engineers start with a problem",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Engineers are problem solvers, and every problem comes with two kinds of rules. Your challenge: an egg must survive a fall from the top of a bookshelf. What success looks like is called the CRITERIA — here, the egg does not crack. The limits you must work within are called the CONSTRAINTS — you may use only ten straws, one paper cup, and an arm's length of tape. Say them back: criteria tell you WHAT to achieve; constraints tell you what you MAY use.",
      difficulty: "intro",
      assetRefs: ["img-materials", "img-egg-lander"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The egg must not crack — that is the GOAL. Ten straws, one cup, a little tape — those are the LIMITS. Point to the egg. Now point to the materials.",
            responseMode: "pointing",
            supports: ["one-line chunked audio", "each material highlights as it is named"],
          },
          NON_VERBAL: {
            prompt:
              "Watch each material light up as it is named. Then tap the picture of the egg — the thing your design must protect.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real plastic egg, a paper cup, straws, and tape. Name each item as the screen shows it, place it in the learner's hands, and observe whether the learner reaches for or holds each material as its name is repeated.",
            responseMode: "manipulation",
            supports: ["real build-material kit", "reach-and-hold observation protocol"],
          },
        },
      },
    },
    {
      id: "stem35-inst-02",
      title: "The design cycle",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Engineers work in a loop called the design cycle. First they ASK what the problem really is. Then they IMAGINE many ideas — never just one, because the first idea is rarely the best. They PLAN by sketching the strongest idea, CREATE it from real materials, and TEST it. And when a test fails? They do not quit — they IMPROVE the design and travel the loop again. Failure is information, not the end.",
      difficulty: "intro",
      assetRefs: ["img-design-cycle"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ask. Imagine. Plan. Create. Improve. Point to each word on the circle as it lights up.",
            responseMode: "pointing",
            supports: ["one step lights up at a time", "step names spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Each step of the design circle lights up in order. Tap the step that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "stem35-inst-03",
      title: "Your engineering notebook",
      skillId: "ngss.eng.3-5.notebook",
      type: "narration",
      phase: "instruction",
      prompt:
        "Real engineers write everything down. An engineering notebook holds your sketch, the materials you used, and what happened in every test — especially the failures. When someone asks, 'What have you already tried?', the notebook answers. The routine is simple: sketch the design first, label its parts, then write one sentence about the result and one about what to try next.",
      difficulty: "intro",
      assetRefs: ["img-notebook"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "stem35-guided-01",
      title: "Criteria or constraint?",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's sort the egg-drop rules together. Take this one: 'The egg must not crack.' Remember our test — criteria describe success, constraints limit how you build. Which is it?",
      difficulty: "intro",
      assetRefs: ["img-egg-lander"],
      choices: [
        { id: "criterion", label: "A criterion — it describes what success looks like", correct: true },
        { id: "constraint", label: "A constraint — it limits which materials you may use", correct: false },
        { id: "neither", label: "Neither — it is only a friendly suggestion", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "'Egg must not crack.' Is that the GOAL or a LIMIT? Tap GOAL or LIMIT.",
            responseMode: "selection",
            supports: ["two-card goal/limit choice", "icons on every card"],
          },
        },
      },
    },
    {
      id: "stem35-guided-02",
      title: "Imagine more than one way",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Design A hangs the cup from a paper parachute to slow the fall. Design B builds a straw cage to soak up the crash. Both could work! Why do engineers sketch MORE than one idea before building anything?",
      difficulty: "core",
      assetRefs: ["img-two-designs"],
      choices: [
        {
          id: "compare",
          label: "Comparing several ideas helps you pick the one that best meets the criteria",
          correct: true,
        },
        { id: "full", label: "Drawing many ideas makes the notebook look full", correct: false },
        { id: "worst", label: "The first idea is always the worst one", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Look at design A, then design B. Tap the card that shows why two ideas beat one: 'compare, then choose the best.'",
            responseMode: "selection",
            supports: ["picture-supported answer cards", "designs highlight as they are compared"],
          },
        },
      },
    },
    {
      id: "stem35-guided-03",
      title: "Plan a fair drop test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We will test design A against design B by dropping each one. For the test to be FAIR, we change only one thing: the design. Which test plan does that?",
      difficulty: "core",
      choices: [
        {
          id: "same",
          label: "Drop both designs from the same shelf onto the same floor with the same size egg",
          correct: true,
        },
        { id: "height", label: "Drop design A from the table and design B from the roof", correct: false },
        { id: "floor", label: "Test design A on soft carpet and design B on hard concrete", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fair test: only the design changes. Tap the plan where everything else stays the same.",
            responseMode: "selection",
            supports: ["same/different icons on each plan card", "one-line prompt audio"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "stem35-form-01",
      title: "Check: spot the constraint",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your teacher adds a new rule to the egg-drop challenge: 'Finished landers must fit inside a shoebox.' What kind of rule is that?",
      difficulty: "core",
      choices: [
        {
          id: "constraint",
          label: "A constraint — it limits the size of what you may build",
          correct: true,
        },
        { id: "criterion", label: "A criterion — it says the egg must survive the fall", correct: false },
        { id: "result", label: "A test result — it tells what happened during a drop", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "New rule: the lander must fit in the box. Goal or limit? Say one word or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "goal/limit cards also tappable"],
          },
        },
      },
    },
    {
      id: "stem35-form-02",
      title: "Check: read the results",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The chart shows how many drops each lander survived out of five: parachute 4, straw legs 3, bare cup 1. Which conclusion does this data support?",
      difficulty: "core",
      assetRefs: ["img-drop-chart"],
      choices: [
        {
          id: "parachute",
          label: "The parachute lander protected the egg best in this test",
          correct: true,
        },
        { id: "simple", label: "The bare cup is best because it is the simplest", correct: false },
        { id: "equal", label: "All three landers protected the egg equally well", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Look at the three bars. Tap the tallest bar — that lander kept the egg safe most often.",
            responseMode: "pointing",
            supports: ["bars are enlarged tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "stem35-form-03",
      title: "Check: what goes in the notebook?",
      skillId: "ngss.eng.3-5.notebook",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Your first drop test just finished. Say ONE thing you should write or draw in your engineering notebook about it.",
      expectedAnswer:
        "what happened|the result|if the egg cracked|the egg cracked|it broke|it worked|a sketch|a drawing|what i tried|the materials|the design|how it landed|what to fix|what to change|what to try next",
      difficulty: "core",
      assetRefs: ["img-notebook"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The test is done. Notebook time! Say one word: what do you write down?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "sentence-starter picture cards"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "stem35-reteach-01",
      title: "Reteach: goals and limits, the backpack way",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still mixing up criteria and constraints? Think about packing a backpack for a hike. The GOAL of the hike: you stay fed and dry — that is your criteria. The LIMITS: the backpack only holds so much, and you must carry it yourself — those are your constraints. The egg drop works exactly the same way. Goal: the egg survives. Limits: only these materials, only this size. When you hear a rule, ask: is this about SUCCESS, or about WHAT I MAY USE?",
      difficulty: "intro",
      assetRefs: ["img-materials"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Goal = egg safe. Limit = only these things. Point to the egg for GOAL. Point to the straws for LIMIT.",
            responseMode: "pointing",
            supports: ["slowed pacing with one idea per screen", "goal and limit icons"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up the allowed materials one at a time — straws, cup, tape — plus one not-allowed item such as a pillow. Offer each item and guide the learner to place allowed items into the build tray and push the not-allowed item aside. Observe each placing or pushing action.",
            responseMode: "manipulation",
            supports: ["allowed/not-allowed sorting tray", "hand-under-hand guidance as needed"],
          },
        },
      },
    },
    {
      id: "stem35-reteach-02",
      title: "Reteach: one change at a time",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is WHY a fair test changes only one thing. Imagine dropping design A from a low shelf and design B from a high shelf — and B's egg cracks. Was it the design's fault, or the taller drop? You cannot tell! The clues are tangled together. But when everything else stays the same — same shelf, same egg, same floor — any difference in the results can only come from the one thing you changed: the design. One change means one clear answer.",
      difficulty: "intro",
      assetRefs: ["img-two-designs"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the two drop pictures: same shelf, same egg, same floor. Only the lander is different. Tap the one thing that changed between the pictures.",
            responseMode: "pointing",
            supports: ["side-by-side comparison highlighting", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "stem35-ind-01",
      title: "Order the design cycle",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "drag_drop",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "The prompt lists the design-cycle steps in order: evidences placing the stated cycle, not independent recall or sequencing of the steps." },
      prompt:
        "Put the design-cycle steps in order all by yourself, starting with the step where you figure out the problem: Ask, Imagine, Plan, Create, Improve.",
      difficulty: "core",
      assetRefs: ["img-design-cycle"],
      choices: [
        { id: "ask", label: "Ask", value: "slot-1" },
        { id: "imagine", label: "Imagine", value: "slot-2" },
        { id: "plan", label: "Plan", value: "slot-3" },
        { id: "create", label: "Create", value: "slot-4" },
        { id: "improve", label: "Improve", value: "slot-5" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the five step cards onto the circle, following the arrows around the loop.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "step icons on every card"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out five printed step cards with their icons in a circle on the table. Model the loop once by tapping each card in order, then invite the learner to hand you each next card as you point around the circle. Accept handing or placing as the response.",
            responseMode: "manipulation",
            supports: ["printed step-card kit", "hand-next-card co-engagement routine"],
          },
        },
      },
    },
    {
      id: "stem35-ind-02",
      title: "Pick the design that fits ALL the rules",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "The shoebox rule is now in effect: landers must fit inside the box. Design A's parachute is wider than the box; design B's straw cage fits inside it. Both kept the egg safe in testing. Tap the design that meets ALL the rules.",
      difficulty: "core",
      assetRefs: ["img-two-designs"],
      choices: [
        { id: "design-a", label: "Design A — the wide parachute", correct: false },
        { id: "design-b", label: "Design B — the straw cage", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which lander fits in the box? Tap it.",
            responseMode: "pointing",
            supports: ["shoebox outline drawn over both designs", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt: "A box outline appears over each design. Tap the design that fits inside its outline.",
            responseMode: "pointing",
            supports: ["large design tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "stem35-ind-03",
      title: "Use data to choose the next step",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your parachute lander survived 4 drops out of 5. The one failure happened when the parachute strings tangled in the air. What is the smartest improvement to try next?",
      difficulty: "core",
      assetRefs: ["img-drop-chart"],
      choices: [
        {
          id: "strings",
          label: "Keep the parachute but shorten the strings so they cannot tangle",
          correct: true,
        },
        { id: "restart", label: "Throw the whole design away and start again from zero", correct: false },
        { id: "rocks", label: "Add heavy rocks to the cup so it falls even faster", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "stem35-ind-04",
      title: "Say your improvement",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Your straw-cage lander cracked the egg on its second drop — one corner of the cage bent flat when it hit. Say ONE change you would make before the next test.",
      expectedAnswer:
        "more straws|extra straws|double the straws|stronger corner|fix the corner|add tape|more tape|tape the corner|add padding|add paper|crumple paper|make the cage bigger|thicker legs|add a cushion|reinforce it|double it up",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The corner bent flat. Say one fix — one or two words is fine.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "fix-idea picture prompts"],
          },
        },
      },
    },
    {
      id: "stem35-ind-05",
      title: "Test more than once",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Nia dropped her lander three separate times instead of once before deciding it worked. Why is repeating the test a good idea?",
      difficulty: "stretch",
      choices: [
        {
          id: "pattern",
          label: "One lucky or unlucky drop can fool you — repeated tests show the true pattern",
          correct: true,
        },
        { id: "longer", label: "More tests make the notebook take longer to read", correct: false },
        { id: "harden", label: "The egg's shell grows stronger with every drop", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "stem35-trans-01",
      title: "Fair tests in the kitchen",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At home you want to find out which paper-towel brand is strongest. You wet one sheet of each brand and hang a spoon from it. What must stay the SAME in every trial for your kitchen test to be fair?",
      difficulty: "stretch",
      choices: [
        {
          id: "everything",
          label: "The amount of water and the spoon — everything except the brand",
          correct: true,
        },
        { id: "nothing", label: "Nothing — testing each towel a different way is more fun", correct: false },
        { id: "color", label: "Only the color printed on the towels", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "stem35-trans-02",
      title: "Find a problem worth solving",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Look around your home or classroom for a real problem a small invention could fix — a door that slams, pencils that roll off the desk, a backpack that tips over. Say the problem, ONE criterion for success, and ONE constraint you would have to work within.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "problem-identification",
            description: "Names a real, specific, fixable problem from their environment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no problem, or names something too vague to design for ('stuff is bad').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a real problem with adult prompting or without a specific place or object.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a specific, observable problem an invention could address.",
              },
            ],
          },
          {
            id: "criteria-constraint-language",
            description: "States a criterion for success and a constraint using design vocabulary",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "States neither a success condition nor a limit.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a success condition OR a limit, or mixes the two up when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States one clear criterion and one clear constraint and labels which is which.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find one problem near you — like 'pencils roll away.' Say it in a few words.",
            responseMode: "single_word",
            supports: ["short-phrase answers accepted", "example problem picture cards"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "stem35-summ-01",
      title: "Design brief: the marble mail chute",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "A brand-new challenge to show what you know. Build a chute that carries a marble from the desk into a cup on the floor. The rules: the marble must land in the cup every time; you may use only two paper tubes and one strip of tape. Which answer sorts these rules correctly?",
      difficulty: "core",
      choices: [
        {
          id: "sorted",
          label: "Criterion: the marble lands in the cup every time. Constraints: two tubes, one strip of tape",
          correct: true,
        },
        {
          id: "swapped",
          label: "Criterion: use only two tubes. Constraint: the marble lands in the cup",
          correct: false,
        },
        {
          id: "all-criteria",
          label: "Both rules are criteria, because both of them mention the chute",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "rule-classification",
            description: "Classifies success rules as criteria and limits as constraints in a new brief",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Sorts rules randomly or swaps criteria and constraints.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Sorts correctly after a hint recalling the goal-versus-limit test.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Sorts correctly on the first attempt in an unfamiliar design brief.",
              },
            ],
          },
          {
            id: "vocabulary-use",
            description: "Uses the words criteria and constraints accurately (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not use either term, or uses them interchangeably." },
              { score: 2, label: "Developing", descriptor: "Uses one term correctly with prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses both terms correctly while explaining the sort.",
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
      id: "stem35-summ-02",
      title: "Explain the improvement loop",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Marcus's marble chute worked only 2 times out of 5 — the marble kept jumping out at the sharp bend. He rebuilt the bend as a gentle curve, and the marble landed 5 out of 5. Which sentence best describes what Marcus did as an engineer?",
      difficulty: "stretch",
      choices: [
        {
          id: "evidence",
          label: "He used the test evidence to find the weak spot and improved exactly that part",
          correct: true,
        },
        { id: "luck", label: "He got lucky — the new curve had nothing to do with the results", correct: false },
        { id: "exciting", label: "He should have kept the sharp bend because it looked more exciting", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "evidence-use",
            description: "Connects a specific test observation to the design change it motivated",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Treats the redesign as luck or preference; no link to the test data.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Notes the design changed after the test but cannot name which observation drove it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the failure point from the data and the matching targeted fix.",
              },
            ],
          },
          {
            id: "iteration-reasoning",
            description: "Explains why improving beats restarting or stopping (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or says testing again is pointless." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says improving is good but cannot say what to keep and what to change.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains keeping what worked and changing only the failing part, then retesting.",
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
      id: "stem35-summ-03",
      title: "Notebook page: sketch your lander",
      skillId: "ngss.eng.3-5.notebook",
      type: "draw",
      phase: "summative",
      prompt:
        "Make a finished notebook page for your best egg-drop lander. Sketch the design, label at least TWO parts (like 'parachute' or 'straw leg'), and mark the spot where the egg rides.",
      difficulty: "stretch",
      assetRefs: ["img-notebook"],
      rubric: {
        criteria: [
          {
            id: "sketch-completeness",
            description: "Sketch shows a buildable design with the egg's position marked",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing is not recognizable as a lander, or the egg's position is missing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Lander is recognizable and the egg is placed, but key parts are missing or floating.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Lander is complete and connected, with the egg clearly positioned inside the design.",
              },
            ],
          },
          {
            id: "labeling",
            description: "Parts are labeled so another engineer could build from the page",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No labels, or labels do not match the drawn parts." },
              {
                score: 2,
                label: "Developing",
                descriptor: "One accurate label connects to its part.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Two or more accurate labels connect clearly to their parts.",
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
              "Build the notebook page by dragging part stickers — cup, parachute, straws, egg — onto the page, then drag the two label tags onto the parts they name.",
            responseMode: "manipulation",
            supports: ["part-sticker palette replaces freehand drawing", "snap-to-page assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner the real cup, straws, and plastic egg. Invite the learner to place the egg where it rides in the lander and to attach one straw; photograph the build as the notebook page. Observe the placing and attaching actions as the evidence.",
            responseMode: "manipulation",
            supports: ["real build-material kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const stemEngineering35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ngss.eng.3-5.ETS1-1",
    "ngss.eng.3-5.ETS1-2",
    "ngss.eng.3-5.ETS1-3.test",
    "ngss.eng.3-5.ETS1-3.iterate",
    "ngss.eng.3-5.notebook",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with a complete egg-drop design-story instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence across a fresh design brief), explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets including a design-cycle diagram and fair-test data chart.",
});
