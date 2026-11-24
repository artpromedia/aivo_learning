/**
 * Nova (Calculus elective, when assigned): "Find a rate at one input"
 * (`aivo.math.11.derivative-as-limit`, Grade 11).
 *
 * Course-scoped elective: assigned ONLY when a learner is enrolled in
 * Calculus; preserves alternative pathways for learners in Algebra II,
 * Precalculus, or Integrated Math III.
 *
 * The graph's two evidence statements:
 *   0. "Computes secant slopes for two or more smaller nonzero steps toward
 *      a target input and estimates a shared instantaneous rate, with units
 *      when supplied."
 *   1. "Simplifies a polynomial difference quotient for nonzero steps, finds
 *      its limit as the step tends to zero and interprets the resulting point
 *      rate."
 *
 * Authored content (draft_pending_review). Requires a secondary Calculus
 * educator and an access specialist review before serving as graph evidence.
 */
import type { Step } from "../types.js";
import { projectEvidenceForm, type ConstructedResponseDefinition } from "../constructed-response-scoring.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";
import {
  NOVA_DERIVATIVE_CHECK_FORM,
  NOVA_DERIVATIVE_DELAYED_FORM,
  NOVA_DERIVATIVE_RECHECK_FORM,
  NOVA_DERIVATIVE_TRANSFER_FORM,
} from "./nova-derivative-limit-forms.js";

const TARGET = "aivo.math.11.derivative-as-limit";
const KEY = "nova.derivative-as-limit";
const VERSION = 1;

const WIDEST_INTERVAL = "used_widest_interval_slope";
const READ_HEIGHT = "read_function_height_not_slope";
const INVERTED_SLOPE = "inverted_rise_over_run";
const ZERO_BEFORE_CANCEL = "plugged_h_equals_zero_before_cancelling";

const RETEACH_MODEL: Step = {
  id: "dl-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Cancel h before letting h approach 0",
  prompt: "Let's look at the algebra behind the shrinking-step table so you can see why the slopes settle on one number.",
  chunks: [
    "For f(x) = x^2 at a point a, the secant slope over a nonzero step h is ((a + h)^2 - a^2) / h.",
    "Expand the top: (a^2 + 2ah + h^2 - a^2) / h = (2ah + h^2) / h.",
    "Because h is nonzero on every interval, divide out h to get 2a + h. Now let h shrink toward 0: 2a + h settles at 2a — NOT the height a^2, and NOT the slope from the widest gap.",
  ],
  visual: {
    type: "bars",
    bars: [
      { den: 10, fill: 5, label: "h = 0.5", color: "#0F766E" },
      { den: 10, fill: 1, label: "h = 0.1", color: "#7C3AED" },
    ],
  },
  readAloud:
    "Write the difference quotient for x squared: a plus h squared minus a squared, all divided by h. Expand and cancel the nonzero factor h to get two a plus h. As h shrinks toward zero, the slope settles at two a.",
  hints: [],
  brainWhy: "Connecting the shrinking table to the simplified expression explains why the limit exists even though h cannot equal zero first.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = {
  id: "dl-fresh-five~reteach-followup",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "A new one, together. For f(x) = x^2 near x = 5, secant slopes over shrinking steps h = 1, 0.1, 0.01 are 11, 10.1, 10.01. What instantaneous rate do these slopes approach at x = 5?",
  simplePrompt: "Slopes near x = 5 are 11, 10.1, 10.01. What rate do they approach?",
  visual: { type: "scene", emoji: "📉", caption: "f(x) = x^2 near x = 5: h = 1 -> 11, h = 0.1 -> 10.1, h = 0.01 -> 10.01." },
  choices: [
    {
      t: "25",
      misconception: {
        id: READ_HEIGHT,
        feedback: "25 is the function height f(5), not the rate of change. Follow the sequence 11, 10.1, 10.01 as h shrinks.",
      },
    },
    {
      t: "10",
      correct: true,
    },
    {
      t: "11",
      misconception: {
        id: WIDEST_INTERVAL,
        feedback: "11 is the average slope across the widest step h = 1. Watch which single number 11, 10.1, 10.01 closes in on.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Look at the decimals shrinking: .1, then .01. What stays fixed in front?"],
  anotherWay: "Using 2a + h with a = 5 gives 10 + h; as h approaches 0, the slope approaches 10.",
  feedbackRight: "Yes — the secant slopes settle on 10, matching 2(5) as h shrinks to 0.",
  masteryDelta: 0,
  brainWhy: "One fresh limit together before your independent checks.",
  objectiveRole: "target",
  constructId: TARGET,
};

const RECHECK: Step = {
  id: "dl-recheck-rocket",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A probe's height in meters is h(t) = 3t^2. Secant slopes from t = 2 over shrinking steps delta_t = 0.5, 0.1, 0.01 are 13.5 m/s, 12.3 m/s, and 12.03 m/s. What is the estimated instantaneous upward rate at t = 2 seconds?",
  simplePrompt: "h(t) = 3t^2 near t = 2: slopes are 13.5, 12.3, 12.03 m/s. Estimate the rate at t = 2.",
  visual: { type: "scene", emoji: "🚀", caption: "Probe height h(t) = 3t^2: shrinking secant slopes near t = 2 s." },
  choices: [
    {
      t: "12 m/s",
      correct: true,
    },
    {
      t: "13.5 m/s",
      misconception: {
        id: WIDEST_INTERVAL,
        feedback: "13.5 m/s is the average rate across the widest half-second window. Follow the trend as delta_t shrinks toward 0.",
      },
    },
    {
      t: "0.083 s/m",
      misconception: {
        id: INVERTED_SLOPE,
        feedback: "That value flips delta_t over delta_h. Keep change in height divided by change in time (m/s).",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Compare 13.5, 12.3, and 12.03: what target value do those slopes converge to?"],
  anotherWay: "On [2, 2 + h], (3(2 + h)^2 - 12) / h = 12 + 3h, which approaches 12 m/s as h tends to 0.",
  feedbackRight: "Right — the shrinking secant slopes approach an instantaneous rate of 12 m/s at t = 2 s.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const DELAYED: Step = {
  id: "dl-delayed-cart",
  stage: "show",
  kind: "mcq",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A lab cart's position in centimeters is p(t) = t^2 + 2t. Over shrinking steps from t = 3 (delta_t = 1, 0.1, 0.01), average velocities are 9 cm/s, 8.1 cm/s, and 8.01 cm/s. What instantaneous velocity does this table indicate at t = 3 s?",
  simplePrompt: "p(t) = t^2 + 2t near t = 3: slopes are 9, 8.1, 8.01 cm/s. Estimate the rate at t = 3.",
  visual: { type: "scene", emoji: "🛒", caption: "Lab cart p(t) = t^2 + 2t: shrinking average velocities near t = 3 s." },
  choices: [
    {
      t: "15 cm",
      misconception: {
        id: READ_HEIGHT,
        feedback: "15 cm is the cart's position p(3), not its velocity. Read the limiting value of the slope sequence.",
      },
    },
    {
      t: "9 cm/s",
      misconception: {
        id: WIDEST_INTERVAL,
        feedback: "9 cm/s covers the full 1-second step [3, 4]. Check where 9, 8.1, and 8.01 settle as delta_t shrinks.",
      },
    },
    {
      t: "8 cm/s",
      correct: true,
    },
  ],
  reduced: [0, 2],
  hints: ["Look at 9, 8.1, 8.01 as the interval shrinks toward 0 seconds."],
  anotherWay: "((3 + h)^2 + 2(3 + h) - 15) / h = 8 + h, which approaches 8 cm/s as h tends to 0.",
  feedbackRight: "Yes — the cart's instantaneous velocity at t = 3 s approaches 8 cm/s.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const GUIDED: Step = {
  id: "dl-guided",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "Together: for f(x) = x^2 near x = 2, the secant slope is 5 on [2, 3] (h = 1), 4.1 on [2, 2.1] (h = 0.1), and 4.01 on [2, 2.01] (h = 0.01). What local slope at x = 2 do these shrinking intervals approach?",
  simplePrompt: "Slopes near x = 2 are 5, 4.1, 4.01. What slope do they approach?",
  visual: { type: "scene", emoji: "📈", caption: "f(x) = x^2 near x = 2: h = 1 -> 5, h = 0.1 -> 4.1, h = 0.01 -> 4.01." },
  choices: [
    {
      t: "5",
      misconception: {
        id: WIDEST_INTERVAL,
        feedback: "5 is the slope over the widest gap h = 1. Notice how the slope keeps dropping as h gets smaller: 5, 4.1, 4.01.",
      },
    },
    {
      t: "4",
      correct: true,
    },
    {
      t: "0.25",
      misconception: {
        id: INVERTED_SLOPE,
        feedback: "0.25 is 1/4, which divides change in x by change in y. Slope is always change in y divided by change in x.",
      },
    },
  ],
  reduced: [0, 1],
  hints: [
    "Follow the numbers as h shrinks from 1 to 0.1 to 0.01.",
    "The extra piece above 4 shrinks by a factor of 10 each step.",
  ],
  anotherWay: "4.1 is 4 + 0.1 and 4.01 is 4 + 0.01; as h shrinks toward 0, the secant slope settles at 4.",
  feedbackRight: "Right — 5, 4.1, 4.01 closes in on a local slope of 4 at x = 2.",
  masteryDelta: 10,
  brainWhy: "Watching secant slopes tighten around one value builds the meaning of the derivative.",
  objectiveRole: "target",
  constructId: TARGET,
  misconceptionReteach: {
    misconceptionId: WIDEST_INTERVAL,
    steps: [RETEACH_MODEL, RETEACH_FOLLOWUP],
  },
};

const QUOTIENT_PRACTICE: Step = {
  id: "dl-quotient",
  stage: "practice",
  kind: "mcq",
  purpose: "practice",
  prompt:
    "For g(x) = 3x^2 at x = 1 and nonzero step h, simplify the difference quotient (g(1 + h) - g(1)) / h and find its limit as h approaches 0.",
  simplePrompt: "Simplify (3(1 + h)^2 - 3) / h for h != 0, then take the limit as h -> 0.",
  visual: {
    type: "passage",
    sentences: [
      "g(1 + h) = 3(1 + 2h + h^2) = 3 + 6h + 3h^2.",
      "g(1) = 3, so (g(1 + h) - g(1)) / h = (6h + 3h^2) / h for h != 0.",
    ],
  },
  choices: [
    {
      t: "Undefined because plugging h = 0 gives 0/0",
      misconception: {
        id: ZERO_BEFORE_CANCEL,
        feedback: "Plugging h = 0 before dividing out the nonzero factor h leaves 0/0. Divide by h first while h != 0, then let h tend to 0.",
      },
    },
    {
      t: "Simplifies to 6 + 3h for h != 0, so the limit as h -> 0 is 6",
      correct: true,
    },
    {
      t: "Simplifies to 3 + 3h, so the limit as h -> 0 is 3",
      misconception: {
        id: READ_HEIGHT,
        feedback: "3 is g(1), the function value. Check the middle term of 3(1 + 2h + h^2): 3 times 2h is 6h.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Factor h out of (6h + 3h^2) before letting h approach 0."],
  anotherWay: "(6h + 3h^2)/h = h(6 + 3h)/h = 6 + 3h for h != 0; letting h -> 0 gives 6.",
  feedbackRight: "Clean algebra — cancelling nonzero h yields 6 + 3h, giving an exact point rate of 6.",
  masteryDelta: 10,
  objectiveRole: "target",
  constructId: TARGET,
};

const INDEPENDENT_CHECK: Step = {
  id: "dl-check-distance",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A cyclist's distance in meters is s(t) = 2t^2. Compute the trend from the secant-slope table at t = 2: delta_t = 0.5 gives 9.0 m/s, delta_t = 0.1 gives 8.2 m/s, delta_t = 0.01 gives 8.02 m/s. What is the instantaneous speed at t = 2 seconds?",
  simplePrompt: "s(t) = 2t^2 near t = 2: slopes are 9.0, 8.2, 8.02 m/s. Find the instantaneous speed at t = 2.",
  visual: { type: "scene", emoji: "🚴", caption: "Cyclist distance s(t) = 2t^2 near t = 2 s." },
  choices: [
    {
      t: "9.0 m/s",
      misconception: {
        id: WIDEST_INTERVAL,
        feedback: "9.0 m/s is the average speed over the full 0.5-second window [2, 2.5]. Trace where the table converges as delta_t shrinks.",
      },
    },
    {
      t: "0.125 s/m",
      misconception: {
        id: INVERTED_SLOPE,
        feedback: "0.125 is delta_t / delta_s instead of delta_s / delta_t. Speed measures meters per second.",
      },
    },
    {
      t: "8 m/s",
      correct: true,
    },
  ],
  reduced: [0, 2],
  hints: ["Compare 9.0, 8.2, and 8.02: notice how the excess over 8 equals 2 times delta_t."],
  anotherWay: "(2(2 + h)^2 - 8) / h = 8 + 2h; as h approaches 0, the speed approaches 8 m/s.",
  feedbackRight: "Yes — the secant slopes converge to an instantaneous speed of 8 m/s at t = 2 s.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const TRANSFER: Step = {
  id: "dl-transfer-tank",
  stage: "show",
  kind: "mcq",
  purpose: "transfer",
  prompt:
    "Transfer to a draining water tank whose volume in liters is V(t) = 50 - t^2. For nonzero h near t = 4 minutes, (V(4 + h) - V(4)) / h simplifies to -8 - h. What does the limit as h -> 0 tell you about the tank at t = 4 minutes?",
  simplePrompt: "V(t) = 50 - t^2 has simplified quotient -8 - h at t = 4 min. Interpret the limit as h -> 0.",
  visual: { type: "scene", emoji: "🚰", caption: "Draining tank V(t) = 50 - t^2 at t = 4 minutes." },
  choices: [
    {
      t: "Water volume is decreasing at an instantaneous rate of 8 liters per minute at t = 4 minutes",
      correct: true,
    },
    {
      t: "The tank holds 34 liters total, so the drain rate is 34 liters per minute",
      misconception: {
        id: READ_HEIGHT,
        feedback: "34 liters is the amount V(4) remaining in the tank, not how fast it is draining. Use the limit of -8 - h.",
      },
    },
    {
      t: "The rate cannot be found because h cannot equal 0 in the original fraction",
      misconception: {
        id: ZERO_BEFORE_CANCEL,
        feedback: "The factor h already cancelled for nonzero h, leaving -8 - h, whose limit as h approaches 0 is -8 L/min.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Take the limit of -8 - h as h -> 0 and pay attention to the negative sign and units (liters per minute)."],
  anotherWay: "As h -> 0, -8 - h approaches -8, meaning volume is dropping at 8 L/min right at t = 4 minutes.",
  feedbackRight: "Precisely — a point rate of -8 L/min means the tank is draining at 8 liters per minute at t = 4 minutes.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const FORMS: ScoredForm[] = [
  {
    formId: "dl-guided",
    role: "guided",
    construct: TARGET,
    evidenceStatement: 0,
    family: "calc.secant-slope-limit",
    parameters: { fn: "x^2", point: 2, targetRate: 4 },
    context: "abstract parabola f(x) = x^2 at x = 2",
    stimulusFingerprint: "aivo.math.11.deriv:x2:a=2",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice estimates limiting slope 4 from shrinking secant slopes 5, 4.1, 4.01.",
      acceptableVariants: [],
    },
    disclosure: [["slope of 4", "x = 2"]],
  },
  {
    formId: "dl-fresh-five~reteach-followup",
    role: "guided_reteach",
    construct: TARGET,
    evidenceStatement: 0,
    family: "calc.secant-slope-limit",
    parameters: { fn: "x^2", point: 5, targetRate: 10 },
    context: "parabola f(x) = x^2 at x = 5 after algebraic reteach",
    stimulusFingerprint: "aivo.math.11.deriv:x2:a=5",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice identifies limiting slope 10 from 11, 10.1, 10.01.",
      acceptableVariants: [],
    },
    disclosure: [["10.01", "settle on 10"]],
  },
  {
    formId: "dl-quotient",
    role: "practice",
    construct: TARGET,
    evidenceStatement: 1,
    family: "calc.difference-quotient-poly",
    parameters: { fn: "3x^2", point: 1, simplified: "6 + 3h", targetRate: 6 },
    context: "polynomial difference quotient for g(x) = 3x^2 at x = 1",
    stimulusFingerprint: "aivo.math.11.deriv:3x2:a=1",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice cancels nonzero h to 6 + 3h and finds limit 6.",
      acceptableVariants: [],
    },
    disclosure: [["6 + 3h"]],
  },
  {
    formId: "dl-check-distance",
    role: "independent",
    construct: TARGET,
    evidenceStatement: 0,
    family: "calc.instantaneous-rate-table",
    parameters: { fn: "2t^2", point: 2, targetRate: "8 m/s", domain: "cyclist" },
    context: "cyclist distance table s(t) = 2t^2",
    stimulusFingerprint: "aivo.math.11.deriv:2t2:t=2",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice estimates instantaneous speed 8 m/s from shrinking intervals.",
      acceptableVariants: [],
    },
    disclosure: [["8 m/s"]],
  },
  {
    formId: "dl-transfer-tank",
    role: "transfer",
    construct: TARGET,
    evidenceStatement: 1,
    family: "calc.point-rate-interpretation",
    parameters: { fn: "50 - t^2", point: 4, targetRate: "-8 L/min", domain: "draining_tank" },
    context: "draining water tank volume V(t) = 50 - t^2",
    stimulusFingerprint: "aivo.math.11.deriv:50-t2:t=4",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice interprets -8 L/min as volume decreasing at 8 liters per minute at t = 4.",
      acceptableVariants: [],
    },
    disclosure: [["8 liters per minute"]],
  },
  {
    formId: "dl-recheck-rocket",
    role: "recheck",
    construct: TARGET,
    evidenceStatement: 0,
    family: "calc.instantaneous-rate-table",
    parameters: { fn: "3t^2", point: 2, targetRate: "12 m/s", domain: "probe_height" },
    context: "probe height table h(t) = 3t^2",
    stimulusFingerprint: "aivo.math.11.deriv:3t2:t=2",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice estimates instantaneous upward rate 12 m/s at t = 2 s.",
      acceptableVariants: [],
    },
    disclosure: [["12 m/s"]],
  },
  {
    formId: "dl-delayed-cart",
    role: "delayed",
    construct: TARGET,
    evidenceStatement: 0,
    family: "calc.instantaneous-rate-table",
    parameters: { fn: "t^2 + 2t", point: 3, targetRate: "8 cm/s", domain: "lab_cart" },
    context: "lab cart position table p(t) = t^2 + 2t",
    stimulusFingerprint: "aivo.math.11.deriv:t2+2t:t=3",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice estimates instantaneous velocity 8 cm/s at t = 3 s.",
      acceptableVariants: [],
    },
    disclosure: [["8 cm/s"]],
  },
];

export const NOVA_DERIVATIVE_LIMIT: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "nova",
  subjectKey: "math",
  subjectName: "Mathematics (Calculus)",
  targetSkillId: TARGET,
  standardCode: "AIVO-CALC.11.DERIV.1",
  gradeBand: "11",
  locale: "en",
  goal: {
    learner: "I can shrink the gap between two inputs and use the resulting slopes to estimate the slope at one point.",
    evidenceStatements: [
      "Computes secant slopes for two or more smaller nonzero steps toward a target input and estimates a shared instantaneous rate, with units when supplied.",
      "Simplifies a polynomial difference quotient for nonzero steps, finds its limit as the step tends to zero and interprets the resulting point rate.",
    ],
  },
  representations: {
    model: "Shrinking-interval secant slope table for d(t) = t^2 approaching t = 3 (h = 1, 0.1, 0.01 -> 7, 6.1, 6.01 -> 6 m/s)",
    reteach: "Algebraic simplification of polynomial difference quotient ((a + h)^2 - a^2)/h = 2a + h cancelling nonzero h before taking the limit",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "nova",
    version: VERSION,
    skillCode: "AIVO-CALC.11 — Derivative as limit of secant slopes",
    graphSkillIds: [TARGET],
    evidenceRole: "graph",
    difficultyBand: "above_grade",
    gradeBand: "11",
    scoredLesson: { key: KEY, version: VERSION },
    courseScope: {
      courseNames: ["Calculus", "AP Calculus AB"],
      pathways: ["elective"],
      prerequisiteSkillIds: ["aivo.math.11.estimate-limits", "ccss-math.HSF.IF.B.6"],
      courseAssignmentStatus: "elective_when_assigned",
      gradeDecision:
        "Course-scoped Calculus elective objective; serve only when assigned to an enrolled Calculus learner and preserve Algebra II / Precalculus / Integrated Math III alternatives for peers in the same year.",
    },
    lesson: {
      title: "Find a rate at one input",
      objective: "Use shrinking secant intervals and simplified difference quotients to find an instantaneous rate of change.",
      why: "Average rate needs two moments, yet speedometers and growth rates ask how fast a quantity changes at one instant.",
      already: [],
      byEnd: "You will read a shrinking-step slope table, simplify a difference quotient, and interpret a local rate with units.",
      skillCode: "AIVO-CALC.11 — Derivative as limit of secant slopes",
      steps: [
        { id: "dl-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "dl-checkin",
          stage: "ready",
          kind: "checkin",
          purpose: "entry_check",
          prompt: "If you know a runner's position at every second, how could you estimate their speed right at t = 3 seconds?",
          simplePrompt: "How would you estimate speed at one exact second?",
          choices: [
            { t: "Measure average speed over a tiny window around t = 3", e: "⏱️" },
            { t: "Just read their position at t = 3", e: "📍" },
            { t: "Not sure yet", e: "🤔" },
          ],
          hints: [],
          brainWhy: "Connecting average rate to a tiny window sets up the derivative idea.",
        },
        {
          id: "dl-model",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          constructId: TARGET,
          title: "Shrink the interval, watch the slope settle",
          prompt: "Watch how secant slopes over smaller and smaller steps reveal a single local rate.",
          vocab: [
            "secant slope — average rate of change between two inputs (f(a + h) - f(a)) / h",
            "instantaneous rate — the single value secant slopes approach as h shrinks toward 0",
          ],
          chunks: [
            "Suppose a runner's distance in meters is d(t) = t^2, and we want the speed right at t = 3 seconds.",
            "We cannot plug h = 0 straight into (d(3 + h) - d(3)) / h because 0/0 has no value. Instead, shrink the step h toward 0.",
            "For h = 1 on [3, 4]: (16 - 9) / 1 = 7 m/s. For h = 0.1 on [3, 3.1]: (9.61 - 9) / 0.1 = 6.1 m/s. For h = 0.01 on [3, 3.01]: (9.0601 - 9) / 0.01 = 6.01 m/s.",
            "The secant slopes 7, 6.1, 6.01 settle on 6 m/s — the local instantaneous rate at t = 3 s (not the distance 9 meters).",
          ],
          visual: {
            type: "scene",
            emoji: "⏱️",
            caption: "d(t) = t^2 near t = 3 s: h = 1 -> 7 m/s, h = 0.1 -> 6.1 m/s, h = 0.01 -> 6.01 m/s -> limit 6 m/s.",
          },
          readAloud:
            "For distance d of t equals t squared near t equals three, shrink the step h from one to zero point one to zero point zero one. The average slopes go seven, six point one, six point zero one, settling on an instantaneous speed of six meters per second.",
          hints: [],
          brainWhy: "Shrinking intervals keep division legal while zooming in on one instant.",
        },
        GUIDED,
        QUOTIENT_PRACTICE,
        INDEPENDENT_CHECK,
        TRANSFER,
        {
          id: "dl-reflect",
          stage: "reflect",
          kind: "reflect",
          purpose: "reflection",
          prompt: "What made the instantaneous rate click today?",
          choices: [
            { t: "Seeing the table decimals shrink toward one number", e: "🔢" },
            { t: "Cancelling h before taking the limit", e: "✏️" },
            { t: "Distinguishing rate units from position units", e: "📏" },
          ],
          hints: [],
        },
      ],
      nextUp: "Connect the limit definition to tangent-line equations and derivative rules.",
      homeworkTie: null,
    },
  },
  forms: FORMS,
  reserve: { recheck: [RECHECK], delayed: [DELAYED] },
  misconceptions: [
    {
      id: WIDEST_INTERVAL,
      description: "Reports the average slope over the largest interval instead of the limit as h shrinks to 0.",
      nextAction: "Re-model with the algebraic form 2a + h so the learner sees the h term vanish as h shrinks, then serve a fresh shrinking-table item.",
    },
    {
      id: READ_HEIGHT,
      description: "Confuses function value f(a) (height/position) with instantaneous rate of change f'(a) (slope).",
      nextAction: "Contrast units (meters vs meters per second) and compare position values against slope ratios side by side.",
    },
    {
      id: INVERTED_SLOPE,
      description: "Computes run over rise (delta_x / delta_y) instead of rise over run (delta_y / delta_x).",
      nextAction: "Anchor slope units as output-unit per input-unit and recompute one secant ratio step by step.",
    },
    {
      id: ZERO_BEFORE_CANCEL,
      description: "Substitutes h = 0 into the unsimplified quotient and concludes no instantaneous rate exists.",
      nextAction: "Show factor cancellation while h != 0 before evaluating the limit as h -> 0.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Four-function calculator and tabular screen-reader navigation", effect: "Arithmetic lookup does not supply the limit concept or unit interpretation; independence is preserved." },
      { aid: "Read-aloud of scenario text, enlarged equation rendering, and untimed work", effect: "Supports reading and visual access without altering the calculus construct." },
    ],
    changeEvidence: [
      { aid: "Pre-simplifying the difference quotient or highlighting the limiting value", effect: "Supplies target algebraic or limit reasoning; scored as guided practice and requires reserve recheck (`dl-recheck-rocket`)." },
    ],
  },
  responseMethods: {
    supported: [
      "Touch, keyboard, or switch selection with accessible math verbalization",
      "Screen-reader navigable secant-slope tables and algebraic expressions",
    ],
    notSupported: [
      {
        method: "Timed mental-arithmetic speed drill",
        reason: "Construct is instantaneous rate as a limit of secant slopes, not rapid decimal division.",
      },
    ],
  },
  replacesStudioPractice: null,
};

/* ------------------------------------------------------------------------ */
/* Version 2 (C8): the independent check, the transfer item and the reserve   */
/* forms are answered with the learner's own work in an evidence form.        */
/* ------------------------------------------------------------------------ */
//
// Version 1 offered the instantaneous rate and its interpretation as
// choices, so a check could be passed by recognising a number. In version 2
// the learner computes secant slopes for shrinking nonzero steps, simplifies
// the difference quotient, states the limit (with its unit in the transfer
// setting) and says what it means; the definitions are in
// `nova-derivative-limit-forms.ts`. The guided item, its reteach and the
// scored practice are version 1's, unchanged. The worked model moves to
// t = 4 so it no longer works the check's own function and point (version
// 1's model computed d(t) = t^2 at t = 3, which is f(x) = x^2 at x = 3).
//
// Version 1 stays registered: a session prepared on it resolves its
// template by id and is served and scored as before. Both versions pass the
// one serving gate (`scoredLessonServingGate`): either is offered only to a
// learner enrolled in one of the course-scope courses; version 2 only on a
// client that declares it renders evidence forms, and any other client of
// an enrolled learner is offered version 1 (`servableScoredLessonTemplates`).

const VERSION_2 = 2;

/** A step answered by the learner's own work in an evidence form: no key, no hint, no worked alternative. */
function formStep(definition: ConstructedResponseDefinition, step: Omit<Step, "kind" | "hints" | "evidenceForm" | "objectiveRole" | "constructId" | "stage">): Step {
  return {
    stage: "show",
    kind: "mcq",
    hints: [],
    objectiveRole: "target",
    constructId: TARGET,
    ...step,
    evidenceForm: projectEvidenceForm(definition),
  } as Step;
}

const MODEL_V2: Step = {
  id: "dl-model-v2",
  stage: "learn",
  kind: "teach",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
  title: "Shrink the interval, watch the slope settle",
  prompt: "Watch how secant slopes over smaller and smaller steps reveal a single local rate.",
  vocab: [
    "secant slope — average rate of change between two inputs (f(a + h) - f(a)) / h",
    "instantaneous rate — the single value secant slopes approach as h shrinks toward 0",
  ],
  chunks: [
    "Suppose a runner's distance in meters is d(t) = t^2, and we want the speed right at t = 4 seconds.",
    "We cannot plug h = 0 straight into (d(4 + h) - d(4)) / h because 0/0 has no value. Instead, shrink the step h toward 0.",
    "For h = 1 on [4, 5]: (25 - 16) / 1 = 9 m/s. For h = 0.1 on [4, 4.1]: (16.81 - 16) / 0.1 = 8.1 m/s. For h = 0.01 on [4, 4.01]: (16.0801 - 16) / 0.01 = 8.01 m/s.",
    "The secant slopes 9, 8.1, 8.01 settle on 8 m/s — the local instantaneous rate at t = 4 s (not the distance 16 meters).",
  ],
  visual: {
    type: "scene",
    emoji: "⏱️",
    caption: "d(t) = t^2 near t = 4 s: h = 1 -> 9 m/s, h = 0.1 -> 8.1 m/s, h = 0.01 -> 8.01 m/s -> limit 8 m/s.",
  },
  readAloud:
    "For distance d of t equals t squared near t equals four, shrink the step h from one to zero point one to zero point zero one. The average slopes go nine, eight point one, eight point zero one, settling on an instantaneous speed of eight meters per second.",
  hints: [],
  brainWhy: "Shrinking intervals keep division legal while zooming in on one instant.",
};

const CHECK_V2 = formStep(NOVA_DERIVATIVE_CHECK_FORM, {
  id: "dl-check-parabola-work",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Your turn, on your own. For f(x) = x^2 at x = 3, work out secant slopes for nonzero steps that get closer to 0, simplify the difference quotient, and say what value the slopes approach and what it means.",
  simplePrompt: "f(x) = x^2 at x = 3: make a slope table for small steps, simplify the quotient, and find where the slopes settle.",
  visual: { type: "scene", emoji: "📈", caption: "f(x) = x^2 near x = 3." },
  feedbackRight: "Your slope table, your simplified quotient and your limit all agree. That is the instantaneous rate at x = 3.",
  masteryDelta: 12,
});

const TRANSFER_V2 = formStep(NOVA_DERIVATIVE_TRANSFER_FORM, {
  id: "dl-transfer-cart-work",
  purpose: "transfer",
  prompt:
    "A new setting. A cart's position in meters is s(t) = t^2 + 5t, with t in seconds. Show your work to find how fast the cart is moving at t = 1 second: a slope table for shrinking steps, the simplified difference quotient, the limit with its unit, and what it means.",
  simplePrompt: "s(t) = t^2 + 5t meters. Find how fast the cart moves at t = 1 second, and show your work.",
  visual: { type: "scene", emoji: "🛒", caption: "Cart position s(t) = t^2 + 5t meters near t = 1 s." },
  feedbackRight: "Your table, your quotient and your unit fit together: that is the cart's velocity at t = 1 second.",
  masteryDelta: 12,
});

const RECHECK_V2 = formStep(NOVA_DERIVATIVE_RECHECK_FORM, {
  id: "dl-recheck-double-parabola-work",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A fresh one, on your own. For g(x) = 2x^2 at x = 1, work out secant slopes for nonzero steps that get closer to 0, simplify the difference quotient, and say what value the slopes approach and what it means.",
  simplePrompt: "g(x) = 2x^2 at x = 1: make a slope table for small steps, simplify the quotient, and find where the slopes settle.",
  visual: { type: "scene", emoji: "📐", caption: "g(x) = 2x^2 near x = 1." },
  feedbackRight: "Your slope table, your simplified quotient and your limit all agree at x = 1.",
  masteryDelta: 12,
});

const DELAYED_V2 = formStep(NOVA_DERIVATIVE_DELAYED_FORM, {
  id: "dl-delayed-shifted-parabola-work",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "For k(x) = x^2 + x at x = 2, work out secant slopes for nonzero steps that get closer to 0, simplify the difference quotient, and say what value the slopes approach and what it means.",
  simplePrompt: "k(x) = x^2 + x at x = 2: make a slope table for small steps, simplify the quotient, and find where the slopes settle.",
  visual: { type: "scene", emoji: "📊", caption: "k(x) = x^2 + x near x = 2." },
  feedbackRight: "Your slope table, your simplified quotient and your limit all agree at x = 2.",
  masteryDelta: 12,
});

/** A form record for a step answered in an evidence form: scored by the registered definition the step's form names. */
function workForm(form: Omit<ScoredForm, "construct" | "scoring">, description: string, variants: string[]): ScoredForm {
  return {
    construct: TARGET,
    ...form,
    scoring: {
      rule: "constructed_response",
      description,
      acceptableVariants: variants,
    },
  };
}

const WORK_VARIANTS = [
  "Any two or three nonzero steps of different sizes, from either side, at least one within 0.1 of 0; fractions or decimals; slopes rounded.",
  "A symmetric difference (f(a + h) - f(a - h)) / (2h) for each step.",
  "The quotient's terms in either order, with or without a trailing 'for h != 0'.",
];

const FORMS_V2: ScoredForm[] = [
  ...FORMS.filter((form) => form.role === "guided" || form.role === "guided_reteach" || form.role === "practice"),
  workForm(
    {
      formId: CHECK_V2.id,
      role: "independent",
      evidenceStatement: 0,
      family: "calc.derivative-from-work",
      parameters: { fn: "x^2", point: 3, simplified: "6 + h", targetRate: 6 },
      context: "abstract parabola f(x) = x^2 at x = 3, learner's own slope table",
      stimulusFingerprint: "aivo.math.11.deriv:work:x2:a=3",
      disclosure: [["6 + h"], ["h + 6"]],
    },
    "The learner's own secant table, simplified quotient 6 + h, limit 6 and meaning, read by nova.derivative-limit.check@1.",
    WORK_VARIANTS,
  ),
  workForm(
    {
      formId: TRANSFER_V2.id,
      role: "transfer",
      evidenceStatement: 1,
      family: "calc.derivative-from-work-in-context",
      parameters: { fn: "t^2 + 5t", point: 1, simplified: "7 + h", targetRate: "7 m/s", domain: "cart_position" },
      context: "cart position s(t) = t^2 + 5t meters at t = 1 second",
      stimulusFingerprint: "aivo.math.11.deriv:work:t2+5t:t=1",
      disclosure: [["7 + h"], ["h + 7"], ["7 m/s"]],
    },
    "The learner's own secant table, simplified quotient 7 + h, velocity 7 m/s with its unit and a rate interpretation, read by nova.derivative-limit.transfer@1.",
    [...WORK_VARIANTS, "The unit as m/s, meters per second or metres per second."],
  ),
  workForm(
    {
      formId: RECHECK_V2.id,
      role: "recheck",
      evidenceStatement: 0,
      family: "calc.derivative-from-work",
      parameters: { fn: "2x^2", point: 1, simplified: "4 + 2h", targetRate: 4 },
      context: "parabola g(x) = 2x^2 at x = 1, learner's own slope table",
      stimulusFingerprint: "aivo.math.11.deriv:work:2x2:a=1",
      disclosure: [["4 + 2h"], ["2h + 4"]],
    },
    "The learner's own secant table, simplified quotient 4 + 2h, limit 4 and meaning, read by nova.derivative-limit.recheck@1.",
    WORK_VARIANTS,
  ),
  workForm(
    {
      formId: DELAYED_V2.id,
      role: "delayed",
      evidenceStatement: 0,
      family: "calc.derivative-from-work",
      parameters: { fn: "x^2 + x", point: 2, simplified: "5 + h", targetRate: 5 },
      context: "parabola k(x) = x^2 + x at x = 2, learner's own slope table",
      stimulusFingerprint: "aivo.math.11.deriv:work:x2+x:a=2",
      disclosure: [["5 + h"], ["h + 5"]],
    },
    "The learner's own secant table, simplified quotient 5 + h, limit 5 and meaning, read by nova.derivative-limit.delayed@1.",
    WORK_VARIANTS,
  ),
];

const LESSON_V1 = NOVA_DERIVATIVE_LIMIT.template.lesson;

export const NOVA_DERIVATIVE_LIMIT_V2: ScoredLessonDefinition = {
  ...NOVA_DERIVATIVE_LIMIT,
  version: VERSION_2,
  representations: {
    model: "Shrinking-interval secant slope table for d(t) = t^2 approaching t = 4 (h = 1, 0.1, 0.01 -> 9, 8.1, 8.01 -> 8 m/s)",
    reteach: NOVA_DERIVATIVE_LIMIT.representations.reteach,
  },
  template: {
    ...NOVA_DERIVATIVE_LIMIT.template,
    id: `${KEY}.v${VERSION_2}`,
    version: VERSION_2,
    scoredLesson: { key: KEY, version: VERSION_2 },
    lesson: {
      ...LESSON_V1,
      byEnd: "You will build a shrinking-step slope table, simplify a difference quotient, and interpret a local rate with units.",
      steps: LESSON_V1.steps.map((step) => {
        if (step.id === "dl-model") return MODEL_V2;
        if (step.id === INDEPENDENT_CHECK.id) return CHECK_V2;
        if (step.id === TRANSFER.id) return TRANSFER_V2;
        return step;
      }),
    },
  },
  forms: FORMS_V2,
  reserve: { recheck: [RECHECK_V2], delayed: [DELAYED_V2] },
  aids: {
    preserveIndependence: [
      { aid: "Four-function calculator and screen-reader navigable entry of the slope table", effect: "Arithmetic and entry access do not supply the limit concept, the simplification or the interpretation; independence is preserved." },
      { aid: "Read-aloud of scenario text, enlarged equation rendering, and untimed work", effect: "Supports reading and visual access without altering the calculus construct." },
    ],
    changeEvidence: [
      { aid: "Pre-simplifying the difference quotient or filling in the slope table", effect: "Supplies part of the target work; the form is then supported, never independent, and the reserve recheck (`dl-recheck-double-parabola-work`) is served." },
    ],
  },
  responseMethods: {
    supported: [
      "Typed, dictated or AAC entry of each table cell, expression and sentence, with accessible math verbalization",
      "Keyboard or switch navigation of the slope table and the form fields",
    ],
    notSupported: [
      {
        method: "Timed mental-arithmetic speed drill",
        reason: "Construct is instantaneous rate as a limit of secant slopes, not rapid decimal division.",
      },
      {
        method: "Selecting a prewritten rate or interpretation",
        reason: "The form reads the learner's own slopes, quotient and interpretation; a selected value cannot show them.",
      },
    ],
  },
};
