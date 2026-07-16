/**
 * Math, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence for the `nova` math tutor,
 * anchored on CCSS-Math K skills from `@aivo/skill-graphs/seeds/ccss-math-k`.
 * The arc teaches counting with one-to-one correspondence, comparing
 * groups, addition/subtraction readiness, and flat-shape identification:
 * direct instruction → guided practice → independent practice with
 * formative checks → reteaching → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained (no CDN dependency for
 * cold-start); every asset is checksum-verified by the publish floor.
 * Every activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const APPLES_3_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 40'><g fill='#e23'><circle cx='15' cy='20' r='12'/><circle cx='45' cy='20' r='12'/><circle cx='75' cy='20' r='12'/></g></svg>`;
const APPLES_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 40'><g fill='#e23'><circle cx='15' cy='20' r='12'/><circle cx='45' cy='20' r='12'/><circle cx='75' cy='20' r='12'/><circle cx='105' cy='20' r='12'/><circle cx='135' cy='20' r='12'/></g></svg>`;
const TEN_FRAME_7_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 100'><g stroke='#333' fill='none'><rect x='0' y='0' width='250' height='100'/><line x1='50' y1='0' x2='50' y2='100'/><line x1='100' y1='0' x2='100' y2='100'/><line x1='150' y1='0' x2='150' y2='100'/><line x1='200' y1='0' x2='200' y2='100'/><line x1='0' y1='50' x2='250' y2='50'/></g><g fill='#36c'><circle cx='25' cy='25' r='16'/><circle cx='75' cy='25' r='16'/><circle cx='125' cy='25' r='16'/><circle cx='175' cy='25' r='16'/><circle cx='225' cy='25' r='16'/><circle cx='25' cy='75' r='16'/><circle cx='75' cy='75' r='16'/></g></svg>`;
const COMPARE_GROUPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 60'><g fill='#f80'><circle cx='20' cy='20' r='10'/><circle cx='50' cy='20' r='10'/><circle cx='80' cy='20' r='10'/><circle cx='20' cy='45' r='10'/></g><g fill='#08f'><circle cx='150' cy='20' r='10'/><circle cx='180' cy='20' r='10'/></g></svg>`;
const SQUARE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect x='5' y='5' width='50' height='50' fill='#39c' stroke='#036' stroke-width='2'/></svg>`;
const TRIANGLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><polygon points='30,5 55,55 5,55' fill='#fa3' stroke='#840' stroke-width='2'/></svg>`;
const CIRCLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='25' fill='#9c3' stroke='#360' stroke-width='2'/></svg>`;
const CUBES_ADD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 50'><g fill='#c33' stroke='#611'><rect x='5' y='10' width='28' height='28'/><rect x='40' y='10' width='28' height='28'/><rect x='75' y='10' width='28' height='28'/></g><text x='115' y='32' font-size='24' fill='#333'>+</text><g fill='#33c' stroke='#116'><rect x='135' y='10' width='28' height='28'/><rect x='170' y='10' width='28' height='28'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "math-k-fall-2026",
  title: "Math · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "K",
  skillGraphRefs: ["ccss-math-k"],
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
        "Full spoken and written prompts with on-screen visuals; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "visual models beside every count"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked into one instruction at a time with a modeled example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Counting and comparing items accept a single-word or pointing response; prompts are re-authored to ask for one word or a touch instead of a sentence.",
      supports: ["single-word answer stems", "touch-to-count highlighting"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by pointing, tapping, or dragging; counting evidence comes from tapping each object once and shape evidence from matching, never from speech.",
      supports: ["tap-each-object counting overlay", "drag-to-match shape boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object manipulation and joint attention: the facilitator presents counters and foam shapes the learner moves, groups, or hands over; quantity and shape evidence is observed from the learner's actions rather than symbol selection.",
      supports: ["physical counter and shape kits mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-three-apples",
      kind: "inline_svg",
      src: APPLES_3_SVG,
      alt: "Three red apples in a row.",
    },
    {
      id: "img-five-apples",
      kind: "inline_svg",
      src: APPLES_5_SVG,
      alt: "Five red apples in a row.",
    },
    {
      id: "img-ten-frame-7",
      kind: "inline_svg",
      src: TEN_FRAME_7_SVG,
      alt: "A ten frame with seven blue counters: five filling the top row and two in the bottom row.",
    },
    {
      id: "img-compare-groups",
      kind: "inline_svg",
      src: COMPARE_GROUPS_SVG,
      alt: "Two groups of dots: a group of four orange dots and a group of two blue dots.",
    },
    { id: "img-square", kind: "inline_svg", src: SQUARE_SVG, alt: "A blue square." },
    { id: "img-triangle", kind: "inline_svg", src: TRIANGLE_SVG, alt: "An orange triangle." },
    { id: "img-circle", kind: "inline_svg", src: CIRCLE_SVG, alt: "A green circle." },
    {
      id: "img-cubes-add",
      kind: "inline_svg",
      src: CUBES_ADD_SVG,
      alt: "Three red cubes, a plus sign, and two blue cubes.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-k-inst-01",
      title: "Counting one at a time",
      skillId: "ccss-math.K.CC.B.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "When we count, we touch one thing and say one number. Watch: I touch the first apple and say ONE. I touch the next apple and say TWO. I touch the last apple and say THREE. The last number I say tells how many there are — three apples!",
      difficulty: "intro",
      assetRefs: ["img-three-apples"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch me count. Touch one apple. Say one number. One. Two. Three. Three apples!",
            responseMode: "pointing",
            supports: ["each apple highlights as it is counted", "single-word count-along"],
          },
          NON_VERBAL: {
            prompt: "Watch each apple light up while the numbers play. Tap the apple that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place three real counters in front of the learner. Move one counter to the side each time the screen counts, hand-over-hand if needed.",
            responseMode: "manipulation",
            supports: ["physical counter kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "math-k-inst-02",
      title: "Naming flat shapes",
      skillId: "ccss-math.K.G.B.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "Shapes have names, and their sides and corners tell us which is which. A triangle has three straight sides and three corners. A square has four equal sides and four corners. A circle is perfectly round — no corners at all!",
      difficulty: "intro",
      assetRefs: ["img-square", "img-triangle", "img-circle"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Triangle: three sides. Square: four sides. Circle: round. Point to each shape as it is named.",
            responseMode: "pointing",
            supports: ["one shape shown at a time", "shape name spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Each shape lights up while its name plays. Tap the shape that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a foam triangle, square, and circle to hold and trace while the screen shows each one.",
            responseMode: "manipulation",
            supports: ["physical shape kit", "trace-the-edge co-engagement"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-k-guided-01",
      title: "Count the apples together",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt: "Let's count together — touch each apple as we go. How many apples are there?",
      difficulty: "intro",
      assetRefs: ["img-three-apples"],
      choices: [
        { id: "c1", label: "2", correct: false },
        { id: "c2", label: "3", correct: true },
        { id: "c3", label: "4", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the apples. Say the number.",
            responseMode: "single_word",
            supports: ["apples highlight one at a time", "number choices also tappable"],
          },
          NON_VERBAL: {
            prompt: "Tap each apple one time. Then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-k-guided-02",
      title: "Ten frame: how many counters?",
      skillId: "ccss-math.K.CC.A.3",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "This ten frame has a full row of five on top and two more on the bottom. Count on from five with me: five... six... seven! Which number shows how many counters there are?",
      difficulty: "core",
      assetRefs: ["img-ten-frame-7"],
      choices: [
        { id: "c1", label: "6", correct: false },
        { id: "c2", label: "7", correct: true },
        { id: "c3", label: "8", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-k-guided-03",
      title: "Which group has more?",
      skillId: "ccss-math.K.CC.C.6",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Look at the orange dots and the blue dots. Let's match them one to one — every blue dot gets an orange partner, and some orange dots are left over. Tap the group that has MORE.",
      difficulty: "core",
      assetRefs: ["img-compare-groups"],
      choices: [
        { id: "orange", label: "The orange group", correct: true },
        { id: "blue", label: "The blue group", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which group has more? Tap it.",
            responseMode: "pointing",
            supports: ["matching lines drawn between the groups", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the bigger group of dots.",
            responseMode: "pointing",
            supports: ["groups outlined as single tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make a pile of four counters and a pile of two counters. Offer both piles and observe which the learner reaches for when asked for 'more'.",
            responseMode: "gesture",
            supports: ["physical counter piles", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-k-form-01",
      title: "Check: count five apples",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Now you try on your own. How many apples are in this row?",
      difficulty: "core",
      assetRefs: ["img-five-apples"],
      choices: [
        { id: "c1", label: "4", correct: false },
        { id: "c2", label: "5", correct: true },
        { id: "c3", label: "6", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the apples. Say how many.",
            responseMode: "single_word",
            supports: ["touch-to-count highlighting", "number-word audio confirmation"],
          },
          NON_VERBAL: {
            prompt: "Tap each apple once, then tap the number that tells how many.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-k-form-02",
      title: "Check: say what comes next",
      skillId: "ccss-math.K.CC.A.2",
      type: "voice",
      phase: "formative_check",
      prompt: "I will start counting and you finish: eight, nine, ... What number comes next?",
      expectedAnswer: "ten|10",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Eight, nine ... say the next number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "math-k-form-03",
      title: "Check: find the triangle",
      skillId: "ccss-math.K.G.A.1",
      type: "tap",
      phase: "formative_check",
      prompt: "Tap the shape with exactly three sides.",
      difficulty: "core",
      assetRefs: ["img-square", "img-triangle", "img-circle"],
      choices: [
        { id: "sq", label: "Square", correct: false },
        { id: "tri", label: "Triangle", correct: true },
        { id: "cir", label: "Circle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the triangle.",
            responseMode: "pointing",
            supports: ["shape names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the shape with three sides.",
            responseMode: "pointing",
            supports: ["large shape targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the foam triangle, square, and circle. Ask the learner to hand you the triangle; accept a reach or sustained touch as the response.",
            responseMode: "manipulation",
            supports: ["physical shape kit", "reach-and-give observation protocol"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-k-reteach-01",
      title: "Reteach: touch and count",
      skillId: "ccss-math.K.CC.B.4",
      type: "narration",
      phase: "reteach",
      prompt:
        "If we count too fast, we might skip an apple or count one twice! Let's slow down. Touch ONE apple, say ONE number. Slide it away. Touch the next apple, say the next number. The apples we slide away are already counted — we never count them again.",
      difficulty: "intro",
      assetRefs: ["img-five-apples"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Slow count. Touch one. Say one. Touch next. Say two.",
            responseMode: "pointing",
            supports: ["slowed highlight pacing", "counted apples fade out"],
          },
          NON_VERBAL: {
            prompt: "Tap each apple slowly. Each apple fades when it is counted.",
            responseMode: "pointing",
            supports: ["counted objects fade out", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use five real counters. Guide the learner's hand to slide one counter into a cup for each count word. The cup keeps counted items out of reach.",
            responseMode: "manipulation",
            supports: ["counter-and-cup kit", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    {
      id: "math-k-reteach-02",
      title: "Reteach: count on from five",
      skillId: "ccss-math.K.CC.A.3",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "The top row of the ten frame is always five — we don't need to recount it! Put your finger on the five, then count the bottom row: six, seven. How many counters in this ten frame?",
      difficulty: "intro",
      assetRefs: ["img-ten-frame-7"],
      choices: [
        { id: "c1", label: "5", correct: false },
        { id: "c2", label: "7", correct: true },
        { id: "c3", label: "10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-k-ind-01",
      title: "Count and pick the number",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Count the counters in the ten frame all by yourself. How many are there?",
      difficulty: "core",
      assetRefs: ["img-ten-frame-7"],
      choices: [
        { id: "c1", label: "7", correct: true },
        { id: "c2", label: "8", correct: false },
        { id: "c3", label: "9", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap each counter once. Then tap how many.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-k-ind-02",
      title: "Add the cubes",
      skillId: "ccss-math.K.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Three red cubes join two blue cubes. How many cubes are there in all?",
      difficulty: "core",
      assetRefs: ["img-cubes-add"],
      choices: [
        { id: "c1", label: "2", correct: false },
        { id: "c2", label: "5", correct: true },
        { id: "c3", label: "6", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap every cube once — red and blue. Then tap the number that tells how many in all.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "cubes group together after tapping"],
          },
        },
      },
    },
    {
      id: "math-k-ind-03",
      title: "Sort the shapes",
      skillId: "ccss-math.K.MD.B.3",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Drag each shape to its name: put the square on SQUARE, the triangle on TRIANGLE, and the circle on CIRCLE.",
      difficulty: "core",
      assetRefs: ["img-square", "img-triangle", "img-circle"],
      choices: [
        { id: "sq", label: "Square", value: "zone-square" },
        { id: "tri", label: "Triangle", value: "zone-triangle" },
        { id: "cir", label: "Circle", value: "zone-circle" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each shape to its name.",
            responseMode: "manipulation",
            supports: ["zones speak their name on touch", "one shape offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each shape onto its matching outline.",
            responseMode: "manipulation",
            supports: ["outline silhouettes replace word labels", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use the foam shape kit and a sorting tray with a raised outline for each shape. Invite the learner to place each shape into its matching well.",
            responseMode: "manipulation",
            supports: ["raised-outline sorting tray", "hand-under-hand guidance"],
          },
        },
      },
    },
    {
      id: "math-k-ind-04",
      title: "Which group has fewer?",
      skillId: "ccss-math.K.CC.C.6",
      type: "tap",
      phase: "independent_practice",
      prompt: "Look at both groups of dots. Tap the group that has FEWER dots.",
      difficulty: "stretch",
      assetRefs: ["img-compare-groups"],
      choices: [
        { id: "orange", label: "The orange dots", correct: false },
        { id: "blue", label: "The blue dots", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the small group.",
            responseMode: "pointing",
            supports: ["matching lines drawn between the groups", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "math-k-ind-05",
      title: "Count out loud to ten",
      skillId: "ccss-math.K.CC.A.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "Count out loud from one all the way to ten.",
      expectedAnswer: "one two three four five six seven eight nine ten|1 2 3 4 5 6 7 8 9 10",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-k-trans-01",
      title: "Math at snack time",
      skillId: "ccss-math.K.OA.A.2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At snack time you have 4 crackers. You eat 1 cracker. How many crackers are left on your plate?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "3 crackers", correct: true },
        { id: "c2", label: "4 crackers", correct: false },
        { id: "c3", label: "5 crackers", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at snack time, set out four crackers. Have the learner eat or remove one, then invite them to touch each remaining cracker while you count aloud together.",
            responseMode: "manipulation",
            supports: ["real snack items as counters", "joint-attention counting routine"],
          },
        },
      },
    },
    {
      id: "math-k-trans-02",
      title: "Shape hunt in your room",
      skillId: "ccss-math.K.G.A.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Look around the room you are in right now. Find something shaped like a circle — a clock, a plate, a wheel. Say what you found.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "identification",
            description: "Identifies a real object whose face or outline is a circle",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an object but its shape is not circular.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a circular object with adult prompting or gesture support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a genuinely circular object from the environment.",
              },
            ],
          },
          {
            id: "shape-language",
            description: "Uses shape vocabulary to justify the choice",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No shape word used; names the object only." },
              { score: 2, label: "Developing", descriptor: "Uses 'circle' or 'round' when prompted." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously explains that the object is a circle / round.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find a circle in your room. Say its name — one word is great.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photos of circular objects"],
          },
          NON_VERBAL: {
            prompt: "Find a circle in your room. Point to it, or bring it to the camera.",
            responseMode: "gesture",
            supports: ["point-or-show response accepted", "facilitator confirms the find"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-k-summ-01",
      title: "Show all your counting",
      skillId: "ccss-math.K.CC.B.5",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last one on counting! Count the apples in this row very carefully. How many apples are there in all?",
      difficulty: "core",
      assetRefs: ["img-five-apples"],
      choices: [
        { id: "c1", label: "Exactly 5", correct: true },
        { id: "c2", label: "Exactly 3", correct: false },
        { id: "c3", label: "Exactly 7", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "one-to-one",
            description: "Counts each object exactly once (observed via tap/touch trace)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Skips or double-counts objects; count trace does not match object count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Counts accurately with pacing support or one self-correction.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Counts each object exactly once, unaided, on the first attempt.",
              },
            ],
          },
          {
            id: "cardinality",
            description: "Reports the last count word as the quantity",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Recounts or names a different number when asked how many.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States the correct total after a prompt to recall the last word counted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Immediately states the correct total without recounting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the apples. Say or tap how many.",
            responseMode: "single_word",
            supports: ["touch-to-count highlighting", "tappable number answers"],
          },
          NON_VERBAL: {
            prompt: "Tap each apple one time. Then tap the number that tells how many in all.",
            responseMode: "selection",
            supports: ["tap-each-object counting overlay", "large answer targets"],
          },
        },
      },
    },
    {
      id: "math-k-summ-02",
      title: "Compare and explain",
      skillId: "ccss-math.K.CC.C.7",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Think about the numbers 6 and 9 — just the numbers, no pictures this time. Which number is greater?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "9 is greater", correct: true },
        { id: "c2", label: "6 is greater", correct: false },
        { id: "c3", label: "They are equal", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "comparison",
            description: "Compares written numerals without object support",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses incorrectly or needs objects to compare.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly after counting up on fingers or a number line.",
              },
              { score: 3, label: "Secure", descriptor: "Chooses correctly from numeral knowledge alone." },
            ],
          },
          {
            id: "reasoning",
            description: "Explains the comparison (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or restates the answer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "References counting order ('9 comes after 6').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "References magnitude ('9 is three more than 6' or equivalent).",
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
      id: "math-k-summ-03",
      title: "Build and draw a shape picture",
      skillId: "ccss-math.K.G.B.6",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw a house using at least one square, one triangle, and one circle. The square can be the wall, the triangle the roof, and the circle a window — or make your own design!",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "composition",
            description: "Composes a larger figure from simple shapes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws shapes separately without joining them into a figure.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Joins two shapes into a recognizable figure; third shape missing or detached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Joins square, triangle, and circle into one coherent figure.",
              },
            ],
          },
          {
            id: "shape-accuracy",
            description: "Drawn shapes are identifiable as their names",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shapes are not distinguishable from one another.",
              },
              { score: 2, label: "Developing", descriptor: "Two of three shapes are clearly identifiable." },
              { score: 3, label: "Secure", descriptor: "All three shapes are clearly identifiable." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag shape stickers — a square, a triangle, and a circle — to build a house on the canvas.",
            responseMode: "manipulation",
            supports: ["shape-sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer foam shapes on a felt board. Invite the learner to stack or arrange the shapes; photograph the arrangement as the work sample.",
            responseMode: "manipulation",
            supports: ["felt board and foam shape kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const mathKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ccss-math.K.CC.A.1",
    "ccss-math.K.CC.A.2",
    "ccss-math.K.CC.A.3",
    "ccss-math.K.CC.B.4",
    "ccss-math.K.CC.B.5",
    "ccss-math.K.CC.C.6",
    "ccss-math.K.CC.C.7",
    "ccss-math.K.OA.A.1",
    "ccss-math.K.OA.A.2",
    "ccss-math.K.G.A.1",
    "ccss-math.K.G.B.4",
    "ccss-math.K.G.B.6",
    "ccss-math.K.MD.B.3",
  ],
  releaseNotes:
    "Version 2.0.0: complete instructional sequence (instruction, guided practice, independent practice, formative checks, reteaching, transfer, summative evidence) with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified visual assets.",
});
