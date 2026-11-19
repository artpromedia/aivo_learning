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
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";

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
