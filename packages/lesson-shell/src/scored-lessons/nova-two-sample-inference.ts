/**
 * Nova (AP Statistics / Statistics elective, when assigned):
 * "Estimate or test a gap between independent groups"
 * (`aivo.math.12.two-sample-inference`, Grade 12).
 *
 * Course-scoped elective: assigned ONLY when a learner is enrolled in
 * AP Statistics or an equivalent Statistics course; preserves alternative
 * pathways for peers taking Calculus, Precalculus, or Quantitative Reasoning.
 *
 * The graph's two evidence statements:
 *   0. "Checks conditions and uses a two-proportion interval or test to
 *      compare two independent groups, reporting the group order and a
 *      conclusion about the population proportions."
 *   1. "Checks conditions and uses a two-mean interval or test with
 *      independent samples, reporting the group order and a conclusion about
 *      the population means."
 *
 * Authored content (draft_pending_review). Requires a secondary Statistics
 * educator and an access specialist review before serving as graph evidence.
 */
import type { Step } from "../types.js";
import { projectEvidenceForm, type ConstructedResponseDefinition } from "../constructed-response-scoring.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";
import {
  NOVA_TWO_SAMPLE_CHECK_FORM,
  NOVA_TWO_SAMPLE_DELAYED_FORM,
  NOVA_TWO_SAMPLE_RECHECK_FORM,
  NOVA_TWO_SAMPLE_TRANSFER_FORM,
} from "./nova-two-sample-inference-forms.js";

const TARGET = "aivo.math.12.two-sample-inference";
const KEY = "nova.two-sample-inference";
const VERSION = 1;

const CLAIMED_CAUSATION = "claimed_causation_from_observational_data";
const ZERO_IN_INTERVAL = "treated_interval_containing_zero_as_proof_of_difference";
const REVERSED_ORDER = "reversed_group_subtraction_order";
const IGNORED_CONDITIONS = "ignored_independence_or_count_condition";

const RETEACH_MODEL: Step = {
  id: "ts-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Check where zero sits on the interval line",
  prompt: "Let's place the confidence interval on a number line with 0 marked in the center.",
  chunks: [
    "Every two-group interval estimates (Group 1 minus Group 2). A positive number means Group 1 is higher; a negative number means Group 2 is higher; 0 means no difference.",
    "If 0 sits INSIDE the interval (for example from -0.05 to +0.09), then 'no real difference between the groups' is still a plausible value.",
    "Only when the ENTIRE interval sits strictly above 0 (or strictly below 0) do we have evidence of a directional gap — and even then, causal claims require random assignment, not an observational survey.",
  ],
  visual: {
    type: "bars",
    bars: [
      { den: 10, fill: 4, label: "negative side (< 0)", color: "#0F766E" },
      { den: 10, fill: 6, label: "positive side (> 0)", color: "#7C3AED" },
    ],
  },
  readAloud:
    "Place zero at the center of the number line. When a confidence interval for Group one minus Group two crosses zero, zero is a plausible value, so the data do not establish a reliable difference between the populations.",
  hints: [],
  brainWhy: "Seeing zero inside versus outside the interval separates plausible chance variation from clear evidence of a gap.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = {
  id: "ts-fresh-sleep~reteach-followup",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "A new one, together. Random independent surveys of weekday and weekend commuters give a 95% confidence interval for (p_weekday - p_weekend) of (-0.06, 0.08), with all conditions met. What conclusion follows?",
  simplePrompt: "95% CI for (p_weekday - p_weekend) is (-0.06, 0.08). What can you conclude?",
  visual: { type: "scene", emoji: "🚌", caption: "Commuter survey: 95% CI for p_weekday - p_weekend is (-0.06, 0.08)." },
  choices: [
    {
      t: "Because 0 lies inside (-0.06, 0.08), the survey does not provide convincing evidence of a difference in population proportions",
      correct: true,
    },
    {
      t: "Weekday commuters definitely have a higher proportion because 0.08 is farther from 0 than -0.06",
      misconception: {
        id: ZERO_IN_INTERVAL,
        feedback: "Even though 0.08 is positive, 0 and negative values are also plausible inside (-0.06, 0.08). Check whether the entire interval stays above 0.",
      },
    },
    {
      t: "Riding on weekdays causes commuters to change habits",
      misconception: {
        id: CLAIMED_CAUSATION,
        feedback: "This study was an observational survey rather than a randomized experiment, and the interval crosses 0.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Ask whether 0 falls between -0.06 and 0.08."],
  anotherWay: "Since -0.06 < 0 < 0.08, no difference (p_weekday = p_weekend) remains plausible.",
  feedbackRight: "Yes — because 0 sits inside (-0.06, 0.08), we cannot claim a clear difference between the two population proportions.",
  masteryDelta: 0,
  brainWhy: "Checking zero on a fresh interval builds steady inference judgment.",
  objectiveRole: "target",
  constructId: TARGET,
};

const RECHECK: Step = {
  id: "ts-recheck-library",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Two independent random groups of East-branch (n = 120) and West-branch (n = 115) patrons are surveyed on e-book borrowing. Both groups have at least 15 borrowers and 15 non-borrowers. A 95% confidence interval for (p_east - p_west) is (0.04, 0.16). Which conclusion is accurate?",
  simplePrompt: "Conditions met; 95% CI for (p_east - p_west) is (0.04, 0.16). Pick the accurate conclusion.",
  visual: { type: "scene", emoji: "📚", caption: "Library survey: 95% CI for p_east - p_west is (0.04, 0.16)." },
  choices: [
    {
      t: "We are 95% confident the East-branch population proportion of e-book borrowers is between 4 and 16 percentage points higher than the West-branch proportion (observational association only)",
      correct: true,
    },
    {
      t: "We are 95% confident the West-branch proportion is between 4 and 16 percentage points higher than East-branch",
      misconception: {
        id: REVERSED_ORDER,
        feedback: "Check the subtraction order: (p_east - p_west) is entirely positive, meaning the first group (East) is higher than the second (West).",
      },
    },
    {
      t: "Visiting the East branch causes patrons to borrow e-books at a higher rate",
      misconception: {
        id: CLAIMED_CAUSATION,
        feedback: "Patrons were surveyed, not randomly assigned to library branches. Report an association between branch populations without claiming causation.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Check the subtraction order (East minus West) and whether this study used random assignment or an observational survey."],
  anotherWay: "All plausible values of (p_east - p_west) are positive from 0.04 to 0.16, indicating East exceeds West in this observational survey.",
  feedbackRight: "Accurate — you respected group order (East minus West), stated uncertainty, and kept causal scope honest.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const DELAYED: Step = {
  id: "ts-delayed-transit",
  stage: "show",
  kind: "mcq",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Independent random audits of Route Red (n = 140) and Route Blue (n = 150) buses check on-time arrivals. All counts exceed 20. A two-proportion z-test for H0: p_red - p_blue = 0 versus Ha: p_red - p_blue != 0 yields p_hat_red - p_hat_blue = -0.09 and p-value = 0.014 at alpha = 0.05. What is the valid conclusion?",
  simplePrompt: "Route Red minus Route Blue = -0.09, p-value = 0.014 (alpha = 0.05). Pick the valid conclusion.",
  visual: { type: "scene", emoji: "🚍", caption: "Transit audit: p_hat_red - p_hat_blue = -0.09, p-value = 0.014." },
  choices: [
    {
      t: "Because p-value 0.014 < 0.05 and the difference (Red - Blue) is negative, there is convincing evidence that Route Blue has a higher population on-time proportion than Route Red",
      correct: true,
    },
    {
      t: "Route Red has a higher on-time proportion because 0.014 is positive",
      misconception: {
        id: REVERSED_ORDER,
        feedback: "A p-value is always positive; the direction comes from p_hat_red - p_hat_blue = -0.09, which shows Red is lower than Blue.",
      },
    },
    {
      t: "The bus paint color causes Route Blue buses to arrive earlier",
      misconception: {
        id: CLAIMED_CAUSATION,
        feedback: "Auditing existing routes is observational; traffic patterns or route length may confound the gap.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Compare the p-value to 0.05, then check the sign of (Red minus Blue)."],
  anotherWay: "p = 0.014 < 0.05 gives convincing evidence of a difference, and Red - Blue < 0 shows Route Blue is higher.",
  feedbackRight: "Well done — you combined the p-value decision with the negative subtraction sign and avoided overclaiming causation.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const GUIDED: Step = {
  id: "ts-guided",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "Together: independent random surveys of West Campus (n = 90) and East Campus (n = 95) students ask whether they pack lunch. Conditions are met, and the 95% confidence interval for (p_west - p_east) is (-0.04, 0.11). What does this interval support?",
  simplePrompt: "95% CI for (p_west - p_east) is (-0.04, 0.11). What does it support?",
  visual: { type: "scene", emoji: "🥪", caption: "Lunch survey: 95% CI for p_west - p_east is (-0.04, 0.11)." },
  choices: [
    {
      t: "Convincing evidence that the first group packs lunch more often because most of the interval is positive",
      misconception: {
        id: ZERO_IN_INTERVAL,
        feedback: "Even when more of the interval is positive, 0 still sits inside (-0.04, 0.11), so equal proportions remain plausible.",
      },
    },
    {
      t: "No convincing evidence of a population difference because 0 is inside (-0.04, 0.11), so chance variation could explain the observed gap",
      correct: true,
    },
    {
      t: "No conclusion can be drawn without knowing the exact number of students in the whole school",
      misconception: {
        id: IGNORED_CONDITIONS,
        feedback: "Once independence and large-count conditions are verified, the confidence interval validly quantifies sampling uncertainty.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Check whether 0 (zero difference between the two groups) falls inside (-0.04, 0.11)."],
  anotherWay: "Plausible values range from -4 percentage points to +11 percentage points, including 0, so a true gap is not established.",
  feedbackRight: "Exactly — when 0 sits inside the interval, sampling variability could easily explain the gap.",
  masteryDelta: 10,
  brainWhy: "Confidence intervals keep uncertainty visible instead of treating every small sample difference as real.",
  objectiveRole: "target",
  constructId: TARGET,
  misconceptionReteach: {
    misconceptionId: ZERO_IN_INTERVAL,
    steps: [RETEACH_MODEL, RETEACH_FOLLOWUP],
  },
};

const TWO_MEAN_PRACTICE: Step = {
  id: "ts-two-mean-conditions",
  stage: "practice",
  kind: "mcq",
  purpose: "practice",
  prompt:
    "An engineer compares battery runtime (hours) for two independent brands using 40 randomly chosen Brand X cells and 40 randomly chosen Brand Y cells. Neither distribution has extreme outliers, and the 95% CI for (mu_X - mu_Y) is (0.8, 2.4) hours. Which statement checks conditions and reports group order accurately?",
  simplePrompt: "Independent n = 40 each, no extreme outliers; 95% CI for (mu_X - mu_Y) is (0.8, 2.4) hours. Pick the valid statement.",
  visual: {
    type: "passage",
    sentences: [
      "Brand X: n = 40, independent random draw. Brand Y: n = 40, independent random draw.",
      "95% two-sample t interval for mu_X - mu_Y: (0.8, 2.4) hours.",
    ],
  },
  choices: [
    {
      t: "Conditions are met (independent random groups, n >= 30 each); we are 95% confident Brand X's mean runtime exceeds Brand Y's mean runtime by 0.8 to 2.4 hours",
      correct: true,
    },
    {
      t: "Conditions are not met because two-mean inference requires identical sample variances before computing an interval",
      misconception: {
        id: IGNORED_CONDITIONS,
        feedback: "Unpooled two-sample t intervals do not require equal variances; independence and sample size / shape conditions are what matter.",
      },
    },
    {
      t: "Brand Y's mean runtime exceeds Brand X's by 0.8 to 2.4 hours",
      misconception: {
        id: REVERSED_ORDER,
        feedback: "Look at the order (mu_X - mu_Y): a positive interval means mu_X is greater than mu_Y.",
      },
    },
  ],
  reduced: [0, 2],
  hints: ["Check n = 40 against the Central Limit Theorem guideline (n >= 30) and check the order mu_X - mu_Y."],
  anotherWay: "Independent draws with n = 40 each satisfy two-sample t conditions, and (0.8, 2.4) > 0 shows Brand X averages longer runtime.",
  feedbackRight: "Clear two-mean inference — both conditions and subtraction order are verified.",
  masteryDelta: 10,
  objectiveRole: "target",
  constructId: TARGET,
};

const INDEPENDENT_CHECK: Step = {
  id: "ts-check-recycling",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Two independent random surveys compare household composting rates in North District (n = 160, 64 yes) and South District (n = 150, 42 yes). Both yes and no counts exceed 10 in each district. A 95% confidence interval for (p_north - p_south) is (0.02, 0.22). Which conclusion is warranted?",
  simplePrompt: "Conditions met; 95% CI for (p_north - p_south) is (0.02, 0.22). Pick the warranted conclusion.",
  visual: { type: "scene", emoji: "♻️", caption: "Composting survey: 95% CI for p_north - p_south is (0.02, 0.22)." },
  choices: [
    {
      t: "Living in North District causes households to compost more often",
      misconception: {
        id: CLAIMED_CAUSATION,
        feedback: "Households were surveyed rather than randomly assigned to districts, so we cannot claim living in North District causes composting.",
      },
    },
    {
      t: "Conditions are met; we are 95% confident North District's population composting proportion is 2 to 22 percentage points higher than South District's, without claiming causation",
      correct: true,
    },
    {
      t: "South District's composting proportion is 2 to 22 percentage points higher than North District's",
      misconception: {
        id: REVERSED_ORDER,
        feedback: "Because (p_north - p_south) is entirely positive, the first group (North District) has the higher proportion.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Check all three pieces: conditions, group order (North minus South), and observational vs causal wording."],
  anotherWay: "With conditions met and the entire interval above 0, North exceeds South by 2 to 22 percentage points as an observational association.",
  feedbackRight: "Well done — you checked conditions, tracked North minus South, and respected the observational scope.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const TRANSFER: Step = {
  id: "ts-transfer-seedlings",
  stage: "show",
  kind: "mcq",
  purpose: "transfer",
  prompt:
    "Transfer to a greenhouse experiment: 70 identical tomato seedlings are randomly assigned—35 to Compost Mix A and 35 to Standard Mix B—and grown independently. After four weeks, a 95% two-mean t interval for (mu_A - mu_B) is (1.4, 3.8) cm with no strong skew. What can you legitimately conclude here that an observational survey could not?",
  simplePrompt: "Randomized greenhouse experiment (n = 35 each): 95% CI for (mu_A - mu_B) is (1.4, 3.8) cm. Pick the valid conclusion.",
  visual: { type: "scene", emoji: "🍅", caption: "Randomized seedling experiment: 95% CI for mu_A - mu_B is (1.4, 3.8) cm." },
  choices: [
    {
      t: "Because seedlings were randomly assigned and the entire interval is above 0, there is convincing evidence that Compost Mix A causes greater mean 4-week height than Mix B by 1.4 to 3.8 cm for seedlings like these",
      correct: true,
    },
    {
      t: "Every single seedling in Mix A will grow at least 1.4 cm taller than every seedling in Mix B",
      misconception: {
        id: IGNORED_CONDITIONS,
        feedback: "A two-mean interval estimates the difference in group MEANS (mu_A - mu_B), not individual seedling-to-seedling guarantees.",
      },
    },
    {
      t: "Because the interval stops at 3.8 cm, zero difference is still plausible",
      misconception: {
        id: ZERO_IN_INTERVAL,
        feedback: "Both endpoints 1.4 and 3.8 sit strictly above 0, so 0 is outside the interval.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Notice two critical details: random assignment to treatments, and that the interval estimates the difference in population MEANS."],
  anotherWay: "Random assignment justifies a causal claim about the mean height increase (1.4 to 3.8 cm) for comparable seedlings, not a guarantee for every individual plant.",
  feedbackRight: "Sharp statistical reasoning — random assignment supports a causal claim about mean height while keeping uncertainty bounded.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const FORMS: ScoredForm[] = [
  {
    formId: "ts-guided",
    role: "guided",
    construct: TARGET,
    evidenceStatement: 0,
    family: "stat.two-prop-zero-check",
    parameters: { interval: "(-0.04, 0.11)", containsZero: true, studyType: "observational" },
    context: "student lunch-packing survey",
    stimulusFingerprint: "aivo.math.12.2samp:lunch:ci-crosses-0",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice concludes no convincing evidence of a difference because 0 lies in (-0.04, 0.11).",
      acceptableVariants: [],
    },
    disclosure: [["0 is inside (-0.04, 0.11)"]],
  },
  {
    formId: "ts-fresh-sleep~reteach-followup",
    role: "guided_reteach",
    construct: TARGET,
    evidenceStatement: 0,
    family: "stat.two-prop-zero-check",
    parameters: { interval: "(-0.06, 0.08)", containsZero: true, studyType: "observational" },
    context: "weekday vs weekend commuter survey",
    stimulusFingerprint: "aivo.math.12.2samp:commuter:ci-crosses-0",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice concludes no convincing difference because 0 lies in (-0.06, 0.08).",
      acceptableVariants: [],
    },
    disclosure: [["0 lies inside (-0.06, 0.08)"]],
  },
  {
    formId: "ts-two-mean-conditions",
    role: "practice",
    construct: TARGET,
    evidenceStatement: 1,
    family: "stat.two-mean-ci",
    parameters: { interval: "(0.8, 2.4)", n1: 40, n2: 40, domain: "battery_runtime" },
    context: "independent battery runtime comparison",
    stimulusFingerprint: "aivo.math.12.2samp:battery:mean-ci",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice confirms independent n >= 30 conditions and reports Brand X exceeds Brand Y by 0.8 to 2.4 hours.",
      acceptableVariants: [],
    },
    disclosure: [["0.8 to 2.4 hours", "Brand X"]],
  },
  {
    formId: "ts-check-recycling",
    role: "independent",
    construct: TARGET,
    evidenceStatement: 0,
    family: "stat.two-prop-inference",
    parameters: { interval: "(0.02, 0.22)", containsZero: false, studyType: "observational", domain: "composting" },
    context: "North vs South district household composting survey",
    stimulusFingerprint: "aivo.math.12.2samp:composting:north-minus-south",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice confirms conditions, preserves North - South order, and avoids causal overclaim.",
      acceptableVariants: [],
    },
    disclosure: [["2 to 22 percentage points", "without claiming causation"]],
  },
  {
    formId: "ts-transfer-seedlings",
    role: "transfer",
    construct: TARGET,
    evidenceStatement: 1,
    family: "stat.two-mean-causal-scope",
    parameters: { interval: "(1.4, 3.8)", n1: 35, n2: 35, studyType: "randomized_experiment", domain: "greenhouse_seedlings" },
    context: "randomized tomato seedling soil-mix experiment",
    stimulusFingerprint: "aivo.math.12.2samp:seedlings:mix-a-minus-b",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice connects random assignment to causal inference on group means (1.4 to 3.8 cm) without overgeneralizing to every individual plant.",
      acceptableVariants: [],
    },
    disclosure: [["Compost Mix A causes greater mean", "1.4 to 3.8 cm"]],
  },
  {
    formId: "ts-recheck-library",
    role: "recheck",
    construct: TARGET,
    evidenceStatement: 0,
    family: "stat.two-prop-inference",
    parameters: { interval: "(0.04, 0.16)", containsZero: false, studyType: "observational", domain: "library_ebooks" },
    context: "East vs West library branch e-book survey",
    stimulusFingerprint: "aivo.math.12.2samp:library:east-minus-west",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice confirms East > West by 4 to 16 percentage points with observational scope.",
      acceptableVariants: [],
    },
    disclosure: [["4 and 16 percentage points", "East-branch"]],
  },
  {
    formId: "ts-delayed-transit",
    role: "delayed",
    construct: TARGET,
    evidenceStatement: 0,
    family: "stat.two-prop-inference",
    parameters: { diff: -0.09, pValue: 0.014, alpha: 0.05, studyType: "observational", domain: "transit_routes" },
    context: "Route Red vs Route Blue on-time bus audit",
    stimulusFingerprint: "aivo.math.12.2samp:transit:red-minus-blue",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice uses p-value < 0.05 and negative Red - Blue sign to conclude Route Blue has a higher population on-time proportion.",
      acceptableVariants: [],
    },
    disclosure: [["Route Blue has a higher population on-time proportion"]],
  },
];

export const NOVA_TWO_SAMPLE_INFERENCE: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "nova",
  subjectKey: "math",
  subjectName: "Mathematics (Statistics)",
  targetSkillId: TARGET,
  standardCode: "AIVO-STAT.12.INF.2",
  gradeBand: "12",
  locale: "en",
  goal: {
    learner: "I can use separate samples to check how much two groups might differ while allowing for chance variation.",
    evidenceStatements: [
      "Checks conditions and uses a two-proportion interval or test to compare two independent groups, reporting the group order and a conclusion about the population proportions.",
      "Checks conditions and uses a two-mean interval or test with independent samples, reporting the group order and a conclusion about the population means.",
    ],
  },
  representations: {
    model: "Four-step check (independence/counts, group order, uncertainty interval, causal scope) on a two-group study-habit survey",
    reteach: "Centered zero-reference number line contrasting intervals that cross 0 against intervals strictly on one side of 0",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "nova",
    version: VERSION,
    skillCode: "AIVO-STAT.12 — Two-sample inference for proportions and means",
    graphSkillIds: [TARGET],
    evidenceRole: "graph",
    difficultyBand: "above_grade",
    gradeBand: "12",
    scoredLesson: { key: KEY, version: VERSION },
    courseScope: {
      courseNames: ["AP Statistics", "Statistics"],
      pathways: ["elective"],
      prerequisiteSkillIds: ["aivo.math.12.construct-confidence-intervals", "aivo.math.12.run-significance-tests"],
      courseAssignmentStatus: "elective_when_assigned",
      gradeDecision:
        "Course-scoped Statistics elective objective; serve only when assigned to an enrolled Statistics learner and preserve Calculus / Precalculus / Quantitative Reasoning alternatives for peers in the same year.",
    },
    lesson: {
      title: "Estimate or test a gap between independent groups",
      objective: "Verify conditions, track subtraction order, interpret uncertainty, and match conclusions to study design when comparing two independent groups.",
      why: "Two groups rarely have identical numbers — inference separates real differences from ordinary chance variation.",
      already: [],
      byEnd: "You will check two-group conditions, read confidence intervals and p-values in context, and state honest scope of inference.",
      skillCode: "AIVO-STAT.12 — Two-sample inference for proportions and means",
      steps: [
        { id: "ts-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "ts-checkin",
          stage: "ready",
          kind: "checkin",
          purpose: "entry_check",
          prompt: "If Group A scores 64% and Group B scores 59% in two small polls, what should you check before claiming Group A is ahead?",
          simplePrompt: "Group A is 64% and Group B is 59% in two polls. What do you check first?",
          choices: [
            { t: "How much chance variation and study design allow", e: "📊" },
            { t: "Nothing — 64% is already bigger than 59%", e: "🔢" },
            { t: "Not sure yet", e: "🤔" },
          ],
          hints: [],
          brainWhy: "Checking uncertainty before making a claim is the core habit of statistical inference.",
        },
        {
          id: "ts-model",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          constructId: TARGET,
          title: "Four checks before claiming a two-group gap",
          prompt: "Watch how a statistician checks conditions, order, uncertainty, and study design together.",
          vocab: [
            "group order — which population is subtracted from which, such as (p_A - p_B)",
            "scope of inference — random sampling supports generalizing to populations; random assignment supports causal claims",
          ],
          chunks: [
            "Suppose independent random surveys of Morning Club (n = 110) and Afternoon Club (n = 105) check daily reading rates, with at least 10 yes and 10 no in each group.",
            "Step 1 — Conditions: two independent random groups and all yes and no counts are at least 10, so the two-proportion interval is valid.",
            "Step 2 — Group order and uncertainty: suppose the 95% confidence interval for (p_morning - p_afternoon) is (0.03, 0.17). Every value is positive, so we estimate Morning Club's population rate is 3 to 17 percentage points higher.",
            "Step 3 — Scope of inference: because students chose their club rather than being randomly assigned, we report an association between club populations and do NOT claim the meeting time causes higher reading.",
          ],
          visual: {
            type: "scene",
            emoji: "📊",
            caption: "Morning minus Afternoon club 95% CI: (0.03, 0.17) — positive gap, observational association only.",
          },
          readAloud:
            "Before claiming a difference between two independent groups, check four things: independence and count conditions, subtraction order, whether zero sits inside the interval, and whether random assignment exists before making any causal claim.",
          hints: [],
          brainWhy: "A valid conclusion names the direction, the plausible size of the gap, and the design limit.",
        },
        GUIDED,
        TWO_MEAN_PRACTICE,
        INDEPENDENT_CHECK,
        TRANSFER,
        {
          id: "ts-reflect",
          stage: "reflect",
          kind: "reflect",
          purpose: "reflection",
          prompt: "Which inference check do you want to double-check every time?",
          choices: [
            { t: "Whether 0 falls inside the interval", e: "🎯" },
            { t: "Which group comes first in subtraction", e: "↔️" },
            { t: "Observational association vs randomized cause", e: "🧪" },
          ],
          hints: [],
        },
      ],
      nextUp: "Compare matched-pairs designs against independent two-sample designs so paired data are never analyzed as independent.",
      homeworkTie: null,
    },
  },
  forms: FORMS,
  reserve: { recheck: [RECHECK], delayed: [DELAYED] },
  misconceptions: [
    {
      id: CLAIMED_CAUSATION,
      description: "Makes a causal claim from an observational survey lacking random assignment to treatments.",
      nextAction: "Contrast random sampling (generalization) with random assignment (causation) using the greenhouse transfer example.",
    },
    {
      id: ZERO_IN_INTERVAL,
      description: "Treats an asymmetric confidence interval containing 0 as convincing evidence of a real population difference.",
      nextAction: "Re-model with the zero-centered number line showing that 0 remains a plausible true difference inside the interval.",
    },
    {
      id: REVERSED_ORDER,
      description: "Interprets a positive or negative interval/difference in the opposite group direction.",
      nextAction: "Write the subtraction expression (Group 1 - Group 2) explicitly above the interval endpoints and test the sign.",
    },
    {
      id: IGNORED_CONDITIONS,
      description: "Skips checking independence/count conditions, invents an equal-variance requirement, or confuses group means with every individual observation.",
      nextAction: "Review the exact two-proportion and two-mean condition checklists and distinguish population parameters from individual outcomes.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Formula sheet, graphing/statistical calculator, and screen-reader navigable tables", effect: "Standard AP Statistics tools leave condition verification, interpretation, and scope-of-inference reasoning with the learner." },
      { aid: "Read-aloud of scenario prompts and untimed response", effect: "Supports reading and processing access without supplying statistical conclusions." },
    ],
    changeEvidence: [
      { aid: "Prompting whether 0 is inside the interval or identifying observational vs experimental design", effect: "Supplies target statistical reasoning; counts as guided practice and requires the reserve recheck (`ts-recheck-library`)." },
    ],
  },
  responseMethods: {
    supported: [
      "Touch, keyboard, or switch selection of statistical interpretations",
      "Screen-reader accessible interval notation and condition summaries",
    ],
    notSupported: [
      {
        method: "Rapid arithmetic computation without context interpretation",
        reason: "The objective measures valid condition checking, group-order reporting, and scope-of-inference interpretation in context.",
      },
    ],
  },
  replacesStudioPractice: null,
};

/* ------------------------------------------------------------------------ */
/* Version 2 (C24): the independent check, the transfer item and the reserve  */
/* forms are answered with the learner's own comparison and conclusion.       */
/* ------------------------------------------------------------------------ */
//
// Version 1 offered prewritten interpretations as choices. In version 2 the
// learner reports the group order, the method and why it fits, the
// conditions, the point estimate, the 95% interval and a conclusion the
// sampling design supports, each read on its own (definitions in
// `nova-two-sample-inference-forms.ts`). Either group order is accepted with
// its sign. Every item uses new data: two independent random surveys for the
// check, the recheck and the delayed form, and a randomized experiment on
// volunteers for the transfer item. The model, the guided item, its reteach
// and the two-mean practice are version 1's, unchanged.
//
// Version 1 stays registered for the sessions prepared on it. Both versions
// pass the one serving gate (`scoredLessonServingGate`): either is offered
// only to a learner enrolled in one of the course-scope courses (AP
// Statistics, Statistics); version 2 only on a client that declares it
// renders evidence forms, and any other client of an enrolled learner is
// offered version 1 (`servableScoredLessonTemplates`).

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

const CHECK_V2 = formStep(NOVA_TWO_SAMPLE_CHECK_FORM, {
  id: "ts-check-bike-lane-work",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Your turn, on your own. Separate random samples of residents in two towns were asked whether they support a new bike lane: 118 of 200 Riverside residents and 81 of 180 Hillcrest residents said yes. Estimate the difference between the two towns' population proportions with a 95% confidence interval, and say what you can conclude.",
  simplePrompt: "Riverside: 118 of 200 said yes. Hillcrest: 81 of 180 said yes. Random samples. Build a 95% interval for the difference and conclude.",
  visual: {
    type: "passage",
    sentences: [
      "Riverside: random sample of 200 residents, 118 said yes.",
      "Hillcrest: random sample of 180 residents, 81 said yes.",
      "The two samples were taken separately.",
    ],
  },
  feedbackRight: "You named the order, checked the conditions, matched the sign to your order, and kept your conclusion to what random samples can show.",
  masteryDelta: 12,
});

const TRANSFER_V2 = formStep(NOVA_TWO_SAMPLE_TRANSFER_FORM, {
  id: "ts-transfer-study-apps-work",
  purpose: "transfer",
  prompt:
    "A new kind of study. 64 student volunteers were randomly assigned to one of two study apps for four weeks: 32 used a Flashcard app and 32 used a Quiz app. Their score gains: Flashcard app mean 14.2 points (SD 3.1), Quiz app mean 11.6 points (SD 3.4); neither group's gains were strongly skewed. Estimate the difference in mean gains with a 95% confidence interval, and say what you can conclude, and about whom.",
  simplePrompt: "Volunteers randomly assigned. Flashcard app: n = 32, mean 14.2, SD 3.1. Quiz app: n = 32, mean 11.6, SD 3.4. Build a 95% interval and conclude.",
  visual: {
    type: "passage",
    sentences: [
      "Flashcard app: 32 volunteers, mean gain 14.2 points, SD 3.1.",
      "Quiz app: 32 volunteers, mean gain 11.6 points, SD 3.4.",
      "Volunteers were randomly assigned to an app.",
    ],
  },
  feedbackRight: "You used the randomized design for what it supports, and kept the conclusion to people like these volunteers.",
  masteryDelta: 12,
});

const RECHECK_V2 = formStep(NOVA_TWO_SAMPLE_RECHECK_FORM, {
  id: "ts-recheck-recycling-work",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "A fresh one, on your own. Separate random samples of households were asked whether they use a curbside recycling bin every week: 54 of 150 Lakeview households and 70 of 140 Pinecrest households said yes. Estimate the difference between the two population proportions with a 95% confidence interval, and say what you can conclude.",
  simplePrompt: "Lakeview: 54 of 150 said yes. Pinecrest: 70 of 140 said yes. Random samples. Build a 95% interval for the difference and conclude.",
  visual: {
    type: "passage",
    sentences: [
      "Lakeview: random sample of 150 households, 54 said yes.",
      "Pinecrest: random sample of 140 households, 70 said yes.",
      "The two samples were taken separately.",
    ],
  },
  feedbackRight: "You named the order, checked the conditions, matched the sign to your order, and kept your conclusion to the two sampled populations.",
  masteryDelta: 12,
});

const DELAYED_V2 = formStep(NOVA_TWO_SAMPLE_DELAYED_FORM, {
  id: "ts-delayed-riders-work",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Separate random samples of bus riders on two routes were asked whether their bus usually arrives on time: 90 of 120 Eastside riders and 78 of 130 Westside riders said yes. Estimate the difference between the two population proportions with a 95% confidence interval, and say what you can conclude.",
  simplePrompt: "Eastside: 90 of 120 said yes. Westside: 78 of 130 said yes. Random samples. Build a 95% interval for the difference and conclude.",
  visual: {
    type: "passage",
    sentences: [
      "Eastside: random sample of 120 riders, 90 said yes.",
      "Westside: random sample of 130 riders, 78 said yes.",
      "The two samples were taken separately.",
    ],
  },
  feedbackRight: "You named the order, checked the conditions, matched the sign to your order, and kept your conclusion to the two sampled populations.",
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
  "Either group order, with the estimate and the interval signed for that order.",
  "A proportion difference as a decimal or in percentage points.",
  "A z or t critical value, and rounding, within each item's tolerance.",
  "A conclusion worded in other ways; one the rubric cannot place goes to a person, never marked wrong.",
];

const FORMS_V2: ScoredForm[] = [
  ...FORMS.filter((form) => form.role === "guided" || form.role === "guided_reteach" || form.role === "practice"),
  workForm(
    {
      formId: CHECK_V2.id,
      role: "independent",
      evidenceStatement: 0,
      family: "stat.two-prop-inference-from-work",
      parameters: { counts: "118/200 vs 81/180", estimate: 0.14, interval: "(0.040, 0.240)", studyType: "random_samples", domain: "bike_lane_survey" },
      context: "Riverside vs Hillcrest bike-lane survey, learner's own interval",
      stimulusFingerprint: "aivo.math.12.2samp:work:bike-lane:riverside-hillcrest",
      disclosure: [["0.04", "0.24"], ["4 and 24 percentage points"]],
    },
    "The learner's own group order, method, conditions, estimate, 95% interval and conclusion, read by nova.two-sample.check@1.",
    WORK_VARIANTS,
  ),
  workForm(
    {
      formId: TRANSFER_V2.id,
      role: "transfer",
      evidenceStatement: 1,
      family: "stat.two-mean-experiment-from-work",
      parameters: { means: "14.2 vs 11.6", sds: "3.1 vs 3.4", n: "32 vs 32", estimate: 2.6, interval: "(0.97, 4.23)", studyType: "randomized_experiment_volunteers", domain: "study_apps" },
      context: "randomized study-app experiment on volunteers, learner's own interval",
      stimulusFingerprint: "aivo.math.12.2samp:work:study-apps:flashcard-quiz",
      disclosure: [["0.97", "4.23"], ["1.0 to 4.2"]],
    },
    "The learner's own group order, method, conditions, estimate, 95% interval and a causal conclusion scoped to people like the volunteers, read by nova.two-sample.transfer@1.",
    WORK_VARIANTS,
  ),
  workForm(
    {
      formId: RECHECK_V2.id,
      role: "recheck",
      evidenceStatement: 0,
      family: "stat.two-prop-inference-from-work",
      parameters: { counts: "54/150 vs 70/140", estimate: -0.14, interval: "(-0.253, -0.027)", studyType: "random_samples", domain: "recycling_survey" },
      context: "Lakeview vs Pinecrest recycling survey, learner's own interval",
      stimulusFingerprint: "aivo.math.12.2samp:work:recycling:lakeview-pinecrest",
      disclosure: [["-0.25", "-0.03"], ["0.03 and 0.25"]],
    },
    "The learner's own group order, method, conditions, estimate, 95% interval and conclusion, read by nova.two-sample.recheck@1.",
    WORK_VARIANTS,
  ),
  workForm(
    {
      formId: DELAYED_V2.id,
      role: "delayed",
      evidenceStatement: 0,
      family: "stat.two-prop-inference-from-work",
      parameters: { counts: "90/120 vs 78/130", estimate: 0.15, interval: "(0.036, 0.264)", studyType: "random_samples", domain: "rider_survey" },
      context: "Eastside vs Westside rider survey, learner's own interval",
      stimulusFingerprint: "aivo.math.12.2samp:work:riders:eastside-westside",
      disclosure: [["0.036", "0.264"], ["0.04", "0.26"]],
    },
    "The learner's own group order, method, conditions, estimate, 95% interval and conclusion, read by nova.two-sample.delayed@1.",
    WORK_VARIANTS,
  ),
];

const LESSON_V1 = NOVA_TWO_SAMPLE_INFERENCE.template.lesson;

export const NOVA_TWO_SAMPLE_INFERENCE_V2: ScoredLessonDefinition = {
  ...NOVA_TWO_SAMPLE_INFERENCE,
  version: VERSION_2,
  template: {
    ...NOVA_TWO_SAMPLE_INFERENCE.template,
    id: `${KEY}.v${VERSION_2}`,
    version: VERSION_2,
    scoredLesson: { key: KEY, version: VERSION_2 },
    lesson: {
      ...LESSON_V1,
      byEnd: "You will compare two independent groups yourself: name the order, check conditions, build an interval, and state a conclusion the study design supports.",
      steps: LESSON_V1.steps.map((step) => {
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
      { aid: "Formula sheet, graphing/statistical calculator, and screen-reader navigable entry of the form", effect: "Standard AP Statistics tools leave the group order, condition checks, interpretation and scope of inference with the learner." },
      { aid: "Read-aloud of scenario prompts and untimed response", effect: "Supports reading and processing access without supplying statistical conclusions." },
    ],
    changeEvidence: [
      { aid: "Prompting whether 0 is inside the interval or identifying observational vs experimental design", effect: "Supplies target statistical reasoning; the form is then supported, never independent, and the reserve recheck (`ts-recheck-recycling-work`) is served." },
    ],
  },
  responseMethods: {
    supported: [
      "Typed, dictated or AAC entry of each field, with screen-reader accessible interval entry",
      "Keyboard or switch navigation of the form fields",
    ],
    notSupported: [
      {
        method: "Rapid arithmetic computation without context interpretation",
        reason: "The objective measures valid condition checking, group-order reporting, and scope-of-inference interpretation in context.",
      },
      {
        method: "Selecting a prewritten interpretation",
        reason: "The form reads the learner's own comparison and conclusion; a selected interpretation cannot show them.",
      },
    ],
  },
};
