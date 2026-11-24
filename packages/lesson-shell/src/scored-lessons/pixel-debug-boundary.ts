/**
 * Pixel: "Catching boundary bugs on purpose" (CSTA 2-AP-17, `csta.2-AP-17`).
 *
 * The skill: test a program with ordinary and boundary inputs, trace a
 * mismatch to the responsible condition, and repair the rule rather than
 * patching a single output. The graph's two evidence statements:
 *   0. "Creates a test table with ordinary and boundary inputs, expected
 *      results, and actual results for a supplied program."
 *   1. "Uses a failing test and an execution trace to identify the
 *      responsible instruction or assumption, keeping an unresolved case
 *      visible."
 *
 * Authored content (draft_pending_review). Not reviewed by a computer science
 * educator, an access specialist, or learners.
 */
import { projectEvidenceForm, type ConstructedResponseDefinition } from "../constructed-response-scoring.js";
import {
  CODES_HAS_REPEAT,
  DEBUG_TEST_TABLE_LANGUAGE_NOTE,
  HEIGHTS_IN_ORDER,
  LEVELS_FIRST_DROP,
  LOANS_ANY_OVERDUE,
  PIXEL_DEBUG_TEST_TABLE,
  PIXEL_DEBUG_TEST_TABLE_DELAYED,
  PIXEL_DEBUG_TEST_TABLE_RECHECK,
  PIXEL_DEBUG_TEST_TABLE_TRANSFER,
  type BoundaryProgram,
} from "../constructed-response-debug-test-table.js";
import type { Step } from "../types.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";

const TARGET = "csta.2-AP-17";
const KEY = "pixel.debug-boundary-error";
const VERSION = 1;

const ONLY_ORDINARY = "only_tested_ordinary_case";
const SWAPPED_DIRECTION = "swapped_comparison_direction";
const PATCHED_OUTPUT = "fixed_output_not_condition";
const MISSED_BOUNDARY = "missed_boundary_value";

const RETEACH_MODEL: Step = {
  id: "db-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Put the cut-off on a number line",
  prompt: "Let's view the cut-off visually on a line instead of reading only code.",
  chunks: [
    "Draw a number line around the cut-off value. Mark one number just below the cut-off, the cut-off itself, and one number just above it.",
    "With '<', the cut-off sits OUTSIDE the passing zone. With '<=', the cut-off sits INSIDE the passing zone.",
    "Always test the exact cut-off value and the nearest neighbor on the other side: that two-input pair immediately separates '<' from '<='.",
  ],
  visual: {
    type: "bars",
    bars: [
      { den: 6, fill: 3, label: "below cut-off", color: "#0F766E" },
      { den: 6, fill: 4, label: "at cut-off", color: "#7C3AED" },
    ],
  },
  readAloud:
    "Put the cut-off value on a number line. Mark one number below it, the cut-off itself, and one number above it. Testing the exact cut-off alongside its nearest neighbor shows right away whether the boundary belongs inside or outside.",
  hints: [],
  brainWhy: "Seeing the boundary on a line turns an invisible operator slip into a clear border.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = {
  id: "db-fresh-parking~reteach-followup",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "A new one, together. A garage offers free parking for stays of 2 hours or less, using: `if hours < 2: fee = 0 else: fee = 5`. Which two-input pair isolates the boundary mismatch?",
  simplePrompt: "Free for 2 hours or less, code says `hours < 2`. Which test pair catches the bug?",
  visual: { type: "scene", emoji: "🅿️", caption: "Parking timer: free up to 2 hours, code checks hours < 2." },
  choices: [
    {
      t: "hours = 1 and hours = 4",
      misconception: {
        id: ONLY_ORDINARY,
        feedback: "Both 1 and 4 match the rule even with '<'. Include the exact cut-off value 2 so the boundary itself gets tested.",
      },
    },
    {
      t: "hours = 2 and hours = 3",
      correct: true,
    },
    {
      t: "hours = 0 and hours = 1",
      misconception: {
        id: MISSED_BOUNDARY,
        feedback: "Both 0 and 1 sit safely below the cut-off. Put the exact cut-off (2) beside its neighbor (3) to expose the border.",
      },
    },
  ],
  reduced: [0, 1],
  hints: [
    "Ask which single hour count gets charged $5 when the policy promises $0.",
    "Pair the exact boundary value 2 with the first value that should pay: 3.",
  ],
  anotherWay: "At hours = 2 the rule expects $0 but `2 < 2` is false and charges $5; at hours = 3 both expect $5.",
  feedbackRight: "Yes — testing hours = 2 (mismatch) beside hours = 3 (expected charge) pins down the border.",
  masteryDelta: 0,
  brainWhy: "A fresh boundary pair together before you debug on your own.",
  objectiveRole: "target",
  constructId: TARGET,
};

const RECHECK: Step = {
  id: "db-recheck-battery",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A tablet should show a low-battery warning at 15% or lower. Its code runs `if percent < 15: warn = true`. Testing percent = 10 returns true, percent = 15 returns false, and percent = 20 returns false. Which change fixes the rule without breaking other inputs?",
  simplePrompt: "Warning needed at 15% or lower. Code says `percent < 15`, and 15 returns false. How do you fix it?",
  visual: { type: "scene", emoji: "🔋", caption: "Battery check: expected true at 15%, actual false." },
  choices: [
    {
      t: "Change the condition to `percent <= 15` and re-run 10, 15, and 20",
      correct: true,
    },
    {
      t: "Change the condition to `percent > 15` so 15 stops returning false",
      misconception: {
        id: SWAPPED_DIRECTION,
        feedback: "Flipping to '>' warns when the battery is full (like 20%) and still returns false at 15%. Keep the direction and include 15.",
      },
    },
    {
      t: "Add `if percent == 15: warn = true` and skip re-running other cases",
      misconception: {
        id: PATCHED_OUTPUT,
        feedback: "A special patch hides the boundary operator slip and skips verification. Repair the condition itself and re-test all three inputs.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Check which comparison operator keeps 10 true, makes 15 true, and leaves 20 false."],
  anotherWay: "`percent <= 15` includes the boundary 15 while keeping 10 true and 20 false.",
  feedbackRight: "Right — repairing the condition to `percent <= 15` and re-running the test table resolves the boundary cleanly.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const DELAYED: Step = {
  id: "db-delayed-elevator",
  stage: "show",
  kind: "mcq",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A freight lift permits loads up to and including 400 kg. The controller runs `if load < 400: allow = true`. A test table shows 350 -> true, 400 -> false (expected true), 450 -> false. What is the clean repair?",
  simplePrompt: "Loads up to 400 kg allowed. Code says `load < 400`, and 400 returns false. Pick the clean repair.",
  visual: { type: "scene", emoji: "🏗️", caption: "Lift limit: expected true at 400 kg, actual false." },
  choices: [
    {
      t: "Change the limit number from 400 to 450",
      misconception: {
        id: MISSED_BOUNDARY,
        feedback: "Raising the threshold to 450 would allow unsafe loads between 401 and 449 kg. Keep 400 and fix the operator.",
      },
    },
    {
      t: "Replace `<` with `>` so 400 is no longer rejected",
      misconception: {
        id: SWAPPED_DIRECTION,
        feedback: "Using `>` allows loads above 400 kg and blocks safe loads like 350 kg. Check which side of 400 should be allowed.",
      },
    },
    {
      t: "Change `load < 400` to `load <= 400` and re-run 350, 400, and 450",
      correct: true,
    },
  ],
  reduced: [0, 2],
  hints: ["Which operator accepts 350 and 400 while still blocking 450?"],
  anotherWay: "`load <= 400` allows every load up to and including 400 kg and still blocks 450 kg.",
  feedbackRight: "Yes — `load <= 400` preserves safety above 400 kg and fixes the exact boundary case.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const GUIDED: Step = {
  id: "db-guided",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "Together: a courier gives free standard shipping for boxes weighing 5 kg or less, using `if weight < 5: shipping = 0 else: shipping = 8`. You already tested weight = 3 (got $0, expected $0). What is the smallest contrasting pair of test inputs to check the boundary next?",
  simplePrompt: "Free for 5 kg or less; code says `weight < 5`. Which test pair checks the border?",
  visual: { type: "scene", emoji: "📦", caption: "Shipping rule: free up to 5 kg; code checks weight < 5." },
  choices: [
    {
      t: "weight = 1 and weight = 9",
      misconception: {
        id: ONLY_ORDINARY,
        feedback: "Both 1 and 9 sit far from 5, so both pass even though the boundary is off. Test the cut-off value itself.",
      },
    },
    {
      t: "weight = 5 and weight = 6",
      correct: true,
    },
    {
      t: "weight = 3 and weight = 4",
      misconception: {
        id: MISSED_BOUNDARY,
        feedback: "Both 3 and 4 are inside the free range. Include weight = 5 and the first paid weight beside it.",
      },
    },
  ],
  reduced: [0, 1],
  hints: [
    "One passing ordinary case (3 kg) does not check the cut-off.",
    "Put the exact free limit (5 kg) right next to the first weight that should pay (6 kg).",
  ],
  anotherWay: "At 5 kg the expected shipping is $0 but `5 < 5` returns $8; at 6 kg both expect $8. That pair pinpoints the boundary.",
  feedbackRight: "Exactly — pairing 5 kg and 6 kg immediately surfaces the off-by-one border condition.",
  masteryDelta: 10,
  brainWhy: "Contrasting inputs across a boundary catch errors that habitual cases hide.",
  objectiveRole: "target",
  constructId: TARGET,
  misconceptionReteach: {
    misconceptionId: ONLY_ORDINARY,
    steps: [RETEACH_MODEL, RETEACH_FOLLOWUP],
  },
};

const TEST_TABLE_PRACTICE: Step = {
  id: "db-test-table",
  stage: "practice",
  kind: "mcq",
  purpose: "practice",
  prompt:
    "A quiz awards a badge for scores of 80 or higher using `if score > 80: badge = true`. You build a test table with ordinary and boundary inputs. Which row reveals an unresolved discrepancy between expected and actual results?",
  simplePrompt: "Badge requires 80 or higher; code says `score > 80`. Which test-table row shows a mismatch?",
  visual: {
    type: "passage",
    sentences: [
      "Rule: badge is true when score is 80 or higher.",
      "Code: if score > 80: badge = true else: badge = false.",
    ],
  },
  choices: [
    {
      t: "Input 92 | Expected: true | Actual: true",
      misconception: {
        id: ONLY_ORDINARY,
        feedback: "Input 92 is an ordinary passing case where expected and actual match. Check the row right at the cut-off.",
      },
    },
    {
      t: "Input 74 | Expected: false | Actual: false",
      misconception: {
        id: MISSED_BOUNDARY,
        feedback: "Input 74 stays below 80 so expected and actual agree. Look for the input where expected and actual disagree.",
      },
    },
    {
      t: "Input 80 | Expected: true | Actual: false",
      correct: true,
    },
  ],
  reduced: [0, 2],
  hints: ["Evaluate `80 > 80` carefully — is 80 strictly greater than 80?"],
  anotherWay: "Because `80 > 80` evaluates to false, input 80 produces false when the rule requires true.",
  feedbackRight: "Yes — logging `80 | Expected: true | Actual: false` keeps the failing boundary case visible in the test table.",
  masteryDelta: 10,
  objectiveRole: "target",
  constructId: TARGET,
};

const INDEPENDENT_CHECK: Step = {
  id: "db-check-ticket",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A museum grants youth admission for ages 12 and under with `if age < 12: rate = 'youth' else: rate = 'adult'`. Your trace table records age 9 -> youth (expected youth), age 12 -> adult (expected youth), age 13 -> adult (expected adult). Which repair fixes the responsible instruction?",
  simplePrompt: "Youth rate is 12 and under; code says `age < 12`, and age 12 got adult. Pick the repair.",
  visual: { type: "scene", emoji: "🏛️", caption: "Museum ticket trace: age 12 returned adult instead of youth." },
  choices: [
    {
      t: "Change `age < 12` to `age > 12`",
      misconception: {
        id: SWAPPED_DIRECTION,
        feedback: "Changing `<` to `>` gives youth pricing to adults over 12 and adult pricing to 9-year-olds. Keep `<` and include the boundary.",
      },
    },
    {
      t: "Change `age < 12` to `age <= 12` and re-run ages 9, 12, and 13",
      correct: true,
    },
    {
      t: "Hard-code `rate = 'youth'` for every visitor",
      misconception: {
        id: PATCHED_OUTPUT,
        feedback: "Forcing every visitor to youth breaks age 13. Adjust only the boundary operator and re-test all three rows.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Compare what `< 12` and `<= 12` return for ages 9, 12, and 13."],
  anotherWay: "`age <= 12` includes 9 and 12 in youth while keeping 13 in adult.",
  feedbackRight: "Clean repair — updating the condition to `age <= 12` and re-running 9, 12, and 13 confirms all three cases.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const TRANSFER: Step = {
  id: "db-transfer-thermostat",
  stage: "show",
  kind: "mcq",
  purpose: "transfer",
  prompt:
    "Transfer to a smart fan controller: the fan should turn ON at 26°C or warmer, and stay OFF below 26°C. The code reads `if temp > 26: fan = 'ON' else: fan = 'OFF'`. Which debugging plan follows systematic testing and fixes the exact boundary bug?",
  simplePrompt: "Fan turns ON at 26°C or warmer; code says `temp > 26`. Pick the systematic test-and-repair plan.",
  visual: { type: "scene", emoji: "🌡️", caption: "Smart fan controller: cut-off at 26°C." },
  choices: [
    {
      t: "Test 30°C once; since it returns ON, keep `temp > 26` unchanged",
      misconception: {
        id: ONLY_ORDINARY,
        feedback: "One habitual warm case (30°C) cannot establish systematic debugging because it skips the 26°C boundary.",
      },
    },
    {
      t: "Test 25°C, 26°C, and 27°C; trace the mismatch at 26°C to `>`; update to `temp >= 26` and re-run all three inputs",
      correct: true,
    },
    {
      t: "Raise the cut-off to `temp > 27` so 26°C is no longer near the edge",
      misconception: {
        id: MISSED_BOUNDARY,
        feedback: "Moving the number to 27°C breaks both 26°C and 27°C. Keep the 26°C threshold and include equality with `>=`.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Include one input below 26°C, 26°C itself, and one above 26°C before changing the operator."],
  anotherWay: "Testing 25, 26, and 27 exposes 26 -> OFF; switching `>` to `>=` makes 26 and 27 turn ON while 25 stays OFF.",
  feedbackRight: "Well done — testing below, at, and above 26°C isolated the operator and verified the repair.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const FORMS: ScoredForm[] = [
  {
    formId: "db-guided",
    role: "guided",
    construct: TARGET,
    evidenceStatement: 0,
    family: "code.boundary-test-pair",
    parameters: { operator: "<", threshold: 5, domain: "shipping_weight" },
    context: "courier free-shipping weight tier",
    stimulusFingerprint: "csta.2-AP-17:shipping:weight-lt-5",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice selects the exact boundary (5) paired with its immediate neighbor (6).",
      acceptableVariants: ["Any test table including 5 and 6 (or 4 and 5) that isolates '<' vs '<='."],
    },
    disclosure: [["weight = 5", "weight = 6"]],
  },
  {
    formId: "db-fresh-parking~reteach-followup",
    role: "guided_reteach",
    construct: TARGET,
    evidenceStatement: 0,
    family: "code.boundary-test-pair",
    parameters: { operator: "<", threshold: 2, domain: "parking_hours" },
    context: "garage free-parking stay limit",
    stimulusFingerprint: "csta.2-AP-17:parking:hours-lt-2",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice selects hours = 2 and hours = 3 after number-line reteach.",
      acceptableVariants: [],
    },
    disclosure: [["hours = 2", "hours = 3"]],
  },
  {
    formId: "db-test-table",
    role: "practice",
    construct: TARGET,
    evidenceStatement: 0,
    family: "code.boundary-table-row",
    parameters: { operator: ">", threshold: 80, domain: "quiz_badge" },
    context: "quiz score badge threshold",
    stimulusFingerprint: "csta.2-AP-17:quiz:score-gt-80",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice identifies the boundary row where expected true disagrees with actual false.",
      acceptableVariants: [],
    },
    disclosure: [["Input 80", "Expected: true", "Actual: false"]],
  },
  {
    formId: "db-check-ticket",
    role: "independent",
    construct: TARGET,
    evidenceStatement: 1,
    family: "code.boundary-condition-repair",
    parameters: { operator: "<", repairedOperator: "<=", threshold: 12, domain: "museum_age" },
    context: "museum youth admission age rule",
    stimulusFingerprint: "csta.2-AP-17:museum:age-lt-12",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice repairs `age < 12` to `age <= 12` and re-runs ordinary and boundary tests.",
      acceptableVariants: ["Equivalent condition `age < 13` for integer ages only when explicitly justified; `age <= 12` preserves non-integer age semantics."],
    },
    disclosure: [["age <= 12"]],
  },
  {
    formId: "db-transfer-thermostat",
    role: "transfer",
    construct: TARGET,
    evidenceStatement: 1,
    family: "code.boundary-plan-transfer",
    parameters: { operator: ">", repairedOperator: ">=", threshold: 26, domain: "smart_fan" },
    context: "smart fan thermostat controller",
    stimulusFingerprint: "csta.2-AP-17:thermostat:temp-gt-26",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice tests below/at/above 26°C, repairs `>` to `>=`, and re-runs all three inputs.",
      acceptableVariants: [],
    },
    disclosure: [["temp >= 26"]],
  },
  {
    formId: "db-recheck-battery",
    role: "recheck",
    construct: TARGET,
    evidenceStatement: 1,
    family: "code.boundary-condition-repair",
    parameters: { operator: "<", repairedOperator: "<=", threshold: 15, domain: "battery_warning" },
    context: "tablet low-battery alert threshold",
    stimulusFingerprint: "csta.2-AP-17:battery:percent-lt-15",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice repairs `percent < 15` to `percent <= 15` and re-runs 10, 15, and 20.",
      acceptableVariants: [],
    },
    disclosure: [["percent <= 15"]],
  },
  {
    formId: "db-delayed-elevator",
    role: "delayed",
    construct: TARGET,
    evidenceStatement: 1,
    family: "code.boundary-condition-repair",
    parameters: { operator: "<", repairedOperator: "<=", threshold: 400, domain: "freight_lift" },
    context: "freight lift maximum load check",
    stimulusFingerprint: "csta.2-AP-17:lift:load-lt-400",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice repairs `load < 400` to `load <= 400` and re-runs 350, 400, and 450.",
      acceptableVariants: [],
    },
    disclosure: [["load <= 400"]],
  },
];

export const PIXEL_DEBUG_BOUNDARY: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "pixel",
  subjectKey: "coding",
  subjectName: "Computer Science",
  targetSkillId: TARGET,
  standardCode: "CSTA 2-AP-17",
  gradeBand: "8",
  locale: "en",
  goal: {
    learner: "I can test a program with edge cases and find bugs methodically.",
    evidenceStatements: [
      "Creates a test table with ordinary and boundary inputs, expected results, and actual results for a supplied program.",
      "Uses a failing test and an execution trace to identify the responsible instruction or assumption, keeping an unresolved case visible.",
    ],
  },
  representations: {
    model: "Trace table comparing expected vs actual outputs across ordinary and exact-boundary inputs on a library return rule",
    reteach: "Number-line boundary border showing strict '<' excluding the cut-off vs inclusive '<=' including the cut-off",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "pixel",
    version: VERSION,
    skillCode: "CSTA 2-AP-17 — Test and debug programs systematically",
    graphSkillIds: [TARGET],
    evidenceRole: "graph",
    difficultyBand: "above_grade",
    gradeBand: "8",
    scoredLesson: { key: KEY, version: VERSION },
    lesson: {
      title: "Catching boundary bugs on purpose",
      objective: "Build ordinary and boundary test cases, trace a mismatch to its condition, and verify the repair.",
      why: "A program can pass every usual case and still slip right on the cut-off line.",
      already: [],
      byEnd: "You will pick contrasting boundary test inputs, trace why a cut-off fails, repair the condition, and re-run your tests.",
      skillCode: "CSTA 2-AP-17 — Test and debug programs systematically",
      steps: [
        { id: "db-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "db-checkin",
          stage: "ready",
          kind: "checkin",
          purpose: "entry_check",
          prompt: "When code works on your first try with one easy input, how sure are you it has no bugs?",
          simplePrompt: "If one easy input works, is the code bug-free?",
          choices: [
            { t: "Still need to test edge cases", e: "🧪" },
            { t: "Pretty sure it works", e: "🙂" },
            { t: "Not sure what else to test", e: "🤔" },
          ],
          hints: [],
          brainWhy: "Starting from your current testing habit helps us aim the lesson.",
        },
        {
          id: "db-model",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          constructId: TARGET,
          title: "Trace the exact cut-off",
          prompt: "Watch how a systematic test table finds a hidden boundary bug.",
          vocab: [
            "boundary input — a value sitting directly on a rule's cut-off",
            "execution trace — checking what each instruction actually evaluates to for one input",
          ],
          chunks: [
            "Suppose a library charges no late fee for books kept 7 days or fewer, and writes: `if days < 7: fine = 0 else: fine = 1`.",
            "Predict an ordinary case first: days = 3 gives `3 < 7` (true) -> fine = 0, matching expected 0. One habitual case alone hides the bug!",
            "Now test the boundary pair: days = 7 and days = 8. At days = 7, expected is 0, but `7 < 7` is false -> actual fine = 1. At days = 8, expected and actual are both 1.",
            "The trace isolates `<` as the responsible instruction. Repairing to `days <= 7` and re-running 3, 7, and 8 confirms every row matches.",
          ],
          visual: {
            type: "scene",
            emoji: "📚",
            caption: "Library trace: days = 3 passes, days = 7 exposes `days < 7`, repair to `days <= 7`.",
          },
          readAloud:
            "A library charges no fine for seven days or fewer, but the code checks days less than seven. Testing three days passes, hiding the bug. Testing the boundary pair seven and eight shows seven fails because seven is not less than seven. Changing less than to less than or equal to and re-running all three cases fixes the rule.",
          hints: [],
          brainWhy: "Predict, trace the cut-off, repair the rule, and re-run the table.",
        },
        GUIDED,
        TEST_TABLE_PRACTICE,
        INDEPENDENT_CHECK,
        TRANSFER,
        {
          id: "db-reflect",
          stage: "reflect",
          kind: "reflect",
          purpose: "reflection",
          prompt: "Which debugging move helped you most today?",
          choices: [
            { t: "Testing the exact cut-off value", e: "🎯" },
            { t: "Writing expected vs actual in a table", e: "📋" },
            { t: "Re-running all cases after a repair", e: "🔁" },
          ],
          hints: [],
        },
      ],
      nextUp: "Test compound boolean conditions with multi-variable boundary tables.",
      homeworkTie: null,
    },
  },
  forms: FORMS,
  reserve: { recheck: [RECHECK], delayed: [DELAYED] },
  misconceptions: [
    {
      id: ONLY_ORDINARY,
      description: "Relies on one or more non-boundary interior inputs where `<` and `<=` behave identically.",
      nextAction: "Re-model with a number-line cut-off visual showing why testing only interior values leaves boundary operators unchecked, then serve a fresh contrasting-pair item.",
    },
    {
      id: SWAPPED_DIRECTION,
      description: "Reverses the relational operator (`<` to `>`) instead of preserving direction and adjusting inclusivity.",
      nextAction: "Trace an ordinary passing input through the reversed operator so the learner sees valid cases break, then isolate strict vs inclusive comparison.",
    },
    {
      id: PATCHED_OUTPUT,
      description: "Hard-codes a special-case output or constant instead of fixing the responsible conditional expression.",
      nextAction: "Contrast rule repair with output patching using a second test row that breaks under the patch.",
    },
    {
      id: MISSED_BOUNDARY,
      description: "Shifts the numeric threshold or tests inputs only on one side of the cut-off.",
      nextAction: "Anchor the specification threshold on a number line and pair the exact threshold with its immediate neighbor on the opposite side.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Read-aloud of scenario and code directions", effect: "Construct is logical debugging and boundary analysis, not decoding speed; spoken directions preserve independence." },
      { aid: "High-contrast monospace code view and unlimited untimed trace scratchpad", effect: "Removes visual and working-memory barriers without supplying which operator or test pair is correct." },
      { aid: "Keyboard-only / switch selection of test rows and code edits", effect: "Measures the exact same debugging construct without pointer/drag dexterity." },
    ],
    changeEvidence: [
      { aid: "Worked number-line reteach or highlighting the buggy operator", effect: "Identifies the responsible instruction for the learner; item becomes guided practice and requires the reserve recheck (`db-recheck-battery`) for independent credit." },
      { aid: "Adult verbal hint naming `<=` or the exact boundary value", effect: "Recorded as assisted performance; independent evidence requires a fresh unseen algorithm." },
    ],
  },
  responseMethods: {
    supported: [
      "Keyboard or touch selection of contrasting test pairs and repaired conditions",
      "Screen-reader accessible code blocks and structured trace tables",
      "AAC or switch selection of equivalent debugging choices",
    ],
    notSupported: [
      {
        method: "Timed live-coding race",
        reason: "Speed is outside CSTA 2-AP-17; methodical boundary testing and tracing are untimed.",
      },
    ],
  },
  replacesStudioPractice: null,
};

/* ------------------------------------------------------------------------ */
/* Version 2 (C22): the checks are the learner's own test table and repair.  */
/* ------------------------------------------------------------------------ */

/**
 * Version 2 keeps the worked model, the guided item, its reteach and the
 * practice row of version 1, adds a worked model of a test table for a list
 * program, and replaces the four selections a learner could pass without
 * designing a test (the independent check, the transfer item and the two
 * reserve forms) with evidence forms (constructed-response/v1). Each form
 * asks for the learner's own inputs, the expected result from the rule,
 * what the printed program does, and a repair or a next diagnostic step.
 * They are scored only by the registered definitions in
 * `constructed-response-debug-test-table.ts`; the step holds no key.
 *
 * Version 1 stays registered beside it: a session prepared on
 * `pixel.debug-boundary-error.v1` resolves it by template id and is served
 * and scored as it was, and a client that has not declared it can render
 * an evidence form is still selected version 1.
 */
const VERSION_2 = 2;

const LIST_MODEL: Step = {
  id: "db-model-lists",
  stage: "learn",
  kind: "teach",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
  title: "Design a test table for a list program",
  prompt: "Watch how a test table for a list program picks its own inputs and keeps the rule and the program apart.",
  vocab: ["expected result — what the RULE says the answer should be", "observed result — what the PROGRAM actually does when you trace it"],
  chunks: [
    "Rule: `first_price(prices)` gives the first price, and gives 0 for a list with no prices. Program: `return prices[0]`.",
    "Choose inputs at the edges and in the middle: an empty list `[]`, a list with one value `[7]`, and an ordinary list `[3, 8, 5]`.",
    "Write two columns for each input. Expected comes from the rule: 0, 7, 3. Observed comes from tracing the program: `[]` stops with an error because position 0 is not in the list; `[7]` gives 7; `[3, 8, 5]` gives 3.",
    "The empty-list row is the one that disagrees, so it points at the responsible line. Repair it (check for an empty list before reading position 0), then re-run every row.",
  ],
  visual: { type: "scene", emoji: "📋", caption: "Test table: empty, one value and an ordinary list; the empty row shows the bug." },
  readAloud:
    "To test a list program, choose an empty list, a list with one value, and an ordinary list. For each one write what the rule expects and what the program actually does. The row where they disagree points to the line to repair. Then re-run every row.",
  hints: [],
  brainWhy: "Inputs at the edges of a list find bugs that ordinary lists hide.",
};

/** A step that serves a debugging evidence form. It holds no key, no hint and no alternative explanation. */
function testTableStep(id: string, purpose: "independent_check" | "transfer" | "retention", program: BoundaryProgram, definition: ConstructedResponseDefinition): Step {
  return {
    id,
    stage: "show",
    kind: "mcq",
    purpose,
    ...(purpose === "transfer" ? {} : { isCheck: true, noHintPenalty: true }),
    prompt: "Test this program on purpose. Design your own test table with ordinary and boundary inputs, then repair the line that causes the problem, or say which test you would run next.",
    simplePrompt: "Make your own tests for this program, then fix the line that causes the problem.",
    visual: { type: "passage", sentences: [program.rule, ...program.program, DEBUG_TEST_TABLE_LANGUAGE_NOTE] },
    hints: [],
    feedbackRight: "Your table tests the edges and the middle, and your repair fixes the responsible line.",
    masteryDelta: 12,
    objectiveRole: "target",
    constructId: TARGET,
    evidenceForm: projectEvidenceForm(definition),
  };
}

const TABLE_CHECK = testTableStep("db-table-heights", "independent_check", HEIGHTS_IN_ORDER, PIXEL_DEBUG_TEST_TABLE);
const TABLE_TRANSFER = testTableStep("db-table-loans", "transfer", LOANS_ANY_OVERDUE, PIXEL_DEBUG_TEST_TABLE_TRANSFER);
const TABLE_RECHECK = testTableStep("db-table-levels", "independent_check", LEVELS_FIRST_DROP, PIXEL_DEBUG_TEST_TABLE_RECHECK);
const TABLE_DELAYED = testTableStep("db-table-codes", "retention", CODES_HAS_REPEAT, PIXEL_DEBUG_TEST_TABLE_DELAYED);

/** What gives a reads-past-the-end form's repair away: the repaired condition, in any of its listed spellings. */
const pastEndDisclosure = (name: string): string[][] => [[`i < len(${name}) - 1`], [`i + 1 < len(${name})`], [`i <= len(${name}) - 2`]];

const tableForm = (formId: string, role: ScoredForm["role"], family: string, program: BoundaryProgram, context: string, fingerprint: string, disclosure: string[][]): ScoredForm => ({
  formId,
  role,
  construct: TARGET,
  evidenceStatement: role === "transfer" ? 1 : 0,
  family,
  parameters: { programFormId: program.formId, defect: program === LOANS_ANY_OVERDUE ? "skips_first_element" : "reads_past_end", boundaryInputs: "empty_and_single", observedBasis: "learner_report" },
  context,
  stimulusFingerprint: fingerprint,
  scoring: {
    rule: "constructed_response",
    description: `Scored only from the learner's own test table and repair, by the registered definition ${program.formId}@1. The observed column is the learner's report (a trace or a run made elsewhere), compared with what the printed program does; it is never a verified run.`,
    acceptableVariants: [
      "Any three or more different input lists that include a boundary list (no values or one value) and an ordinary list.",
      "Any listed sound repair, in any spacing; a different sound repair or a justified next diagnostic step is kept for educator review.",
    ],
  },
  disclosure,
});

const FORMS_V2: ScoredForm[] = [
  ...FORMS.filter((form) => form.role === "guided" || form.role === "guided_reteach" || form.role === "practice"),
  tableForm("db-table-heights", "independent", "code.boundary-test-table", HEIGHTS_IN_ORDER, "height list order check", "csta.2-AP-17:heights:in-order-reads-past-end", pastEndDisclosure("heights")),
  tableForm("db-table-loans", "transfer", "code.boundary-test-table-transfer", LOANS_ANY_OVERDUE, "library loans overdue check", "csta.2-AP-17:loans:any-overdue-skips-first", [["i = 0", "days"]]),
  tableForm("db-table-levels", "recheck", "code.boundary-test-table", LEVELS_FIRST_DROP, "river level first drop", "csta.2-AP-17:levels:first-drop-reads-past-end", pastEndDisclosure("levels")),
  tableForm("db-table-codes", "delayed", "code.boundary-test-table", CODES_HAS_REPEAT, "door code repeat check", "csta.2-AP-17:codes:has-repeat-reads-past-end", pastEndDisclosure("codes")),
];

const V1_STEPS = PIXEL_DEBUG_BOUNDARY.template.lesson.steps;
const v1Step = (id: string): Step => V1_STEPS.find((step) => step.id === id)!;

export const PIXEL_DEBUG_BOUNDARY_V2: ScoredLessonDefinition = {
  ...PIXEL_DEBUG_BOUNDARY,
  version: VERSION_2,
  representations: {
    model: "Trace table comparing expected vs actual outputs across ordinary and exact-boundary inputs on a library return rule, then a test table for a list program with an empty, a one-value and an ordinary list",
    reteach: PIXEL_DEBUG_BOUNDARY.representations.reteach,
  },
  template: {
    ...PIXEL_DEBUG_BOUNDARY.template,
    id: `${KEY}.v${VERSION_2}`,
    version: VERSION_2,
    scoredLesson: { key: KEY, version: VERSION_2 },
    lesson: {
      ...PIXEL_DEBUG_BOUNDARY.template.lesson,
      objective: "Design your own ordinary and boundary tests, compare expected with observed results, and repair the responsible line.",
      byEnd: "You will design a test table with your own ordinary and boundary inputs, record expected and observed results, and repair the line that causes the bug.",
      steps: [
        v1Step("db-welcome"),
        v1Step("db-checkin"),
        v1Step("db-model"),
        LIST_MODEL,
        GUIDED,
        TEST_TABLE_PRACTICE,
        TABLE_CHECK,
        TABLE_TRANSFER,
        v1Step("db-reflect"),
      ],
    },
  },
  forms: FORMS_V2,
  reserve: { recheck: [TABLE_RECHECK], delayed: [TABLE_DELAYED] },
  aids: {
    preserveIndependence: [
      ...PIXEL_DEBUG_BOUNDARY.aids.preserveIndependence,
      { aid: "Typed, dictated, AAC or switch entry of each table cell and the repair", effect: "Every route fills the same form and is read the same way; none supplies an input, a result or the repair." },
    ],
    changeEvidence: [
      { aid: "An adult or a tool choosing the test inputs, or running the program for the learner", effect: "The table is no longer the learner's own test design; a fresh unseen program is needed for independent evidence." },
      ...PIXEL_DEBUG_BOUNDARY.aids.changeEvidence,
    ],
  },
  responseMethods: {
    supported: [
      "Keyboard or touch selection on the guided and practice items",
      "Typed, dictated or AAC entry of the test table cells and the repair line",
      "Screen-reader accessible program lines and a structured table with labelled columns",
    ],
    notSupported: [
      ...PIXEL_DEBUG_BOUNDARY.responseMethods.notSupported,
      { method: "Selecting a listed repair in place of designing the table", reason: "Identifying the faulty line alone does not show test design; the evidence form reads the learner's own table." },
    ],
  },
};
