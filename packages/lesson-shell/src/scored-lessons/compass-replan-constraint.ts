/**
 * Compass: "Keep the goal while changing the route"
 * (`aivo.executive-function.10.replan-on-constraint`, Grade 10).
 *
 * The skill: rebuild the affected part of a project when a deadline or
 * resource changes while keeping the original goal intact and weighing a
 * real trade-off. Multiple defensible plans exist; planning quality—never
 * speed of replanning—is what is assessed.
 *
 * Authored content (draft_pending_review). Requires educator and access
 * specialist review before serving as graph evidence.
 */
import { projectEvidenceForm, type ConstructedResponseDefinition } from "../constructed-response-scoring.js";
import {
  CLUB_YEARBOOK,
  COMPASS_REPLAN_SCHEDULE,
  COMPASS_REPLAN_SCHEDULE_DELAYED,
  COMPASS_REPLAN_SCHEDULE_RECHECK,
  COMPASS_REPLAN_SCHEDULE_TRANSFER,
  FOOD_DRIVE_VIDEO,
  GARDEN_BOARD,
  RIVER_BRIEFING,
  replanStimulus,
  type ReplanProject,
} from "../constructed-response-replan.js";
import type { Step } from "../types.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";

const TARGET = "aivo.executive-function.10.replan-on-constraint";
const KEY = "compass.replan-on-constraint";
const VERSION = 1;

const DROPPED_GOAL = "abandoned_core_goal";
const REBUILT_EVERYTHING = "rebuilt_unaffected_steps";
const IGNORED_TRADEOFF = "ignored_constraint_or_tradeoff";

const RETEACH_MODEL: Step = {
  id: "rc-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Sort steps into Keep, Swap, and Trade-off",
  prompt: "Let's map the project into three buckets instead of restarting from scratch.",
  chunks: [
    "Bucket 1 — Keep: list the parts that do not rely on the missing resource. Your research, outline, and finished draft stay intact.",
    "Bucket 2 — Swap: circle ONLY the blocked step and pick a feasible substitute that still fulfills the original goal.",
    "Bucket 3 — Trade-off: name one real cost of the swap (such as using plain visuals or booking a shorter review window) so you plan for it ahead of time.",
  ],
  visual: {
    type: "bars",
    bars: [
      { den: 4, fill: 3, label: "Keep (unaffected)", color: "#0F766E" },
      { den: 4, fill: 1, label: "Swap (blocked step)", color: "#7C3AED" },
    ],
  },
  readAloud:
    "Sort your project into three buckets: Keep the steps that do not need the missing resource, Swap only the blocked step for a feasible alternative that preserves your goal, and name one clear trade-off so nothing surprises you.",
  hints: [],
  brainWhy: "Isolating only the blocked dependency protects energy and keeps the goal reachable.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = {
  id: "rc-fresh-podcast~reteach-followup",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "A new one, together. You have 3 days left to finish a 4-minute community-interview audio piece. Your script and guest confirmation are ready, but the school recording booth closes for repairs. Which plan uses Keep-Swap-Trade-off cleanly?",
  simplePrompt: "Script and guest are ready, but the recording booth closed. Pick the strongest replan.",
  visual: { type: "scene", emoji: "🎙️", caption: "Audio interview: script ready, booth unavailable, 3 days left." },
  choices: [
    {
      t: "Keep the script and guest; swap to a quiet empty classroom with a phone voice memo; note the trade-off of spending 15 minutes trimming background hum",
      correct: true,
    },
    {
      t: "Drop the interview and write a short opinion paragraph instead",
      misconception: {
        id: DROPPED_GOAL,
        feedback: "Switching to an opinion paragraph drops the community-interview goal. Look for a route that keeps the guest interview.",
      },
    },
    {
      t: "Rewrite all interview questions and invite a new guest from scratch",
      misconception: {
        id: REBUILT_EVERYTHING,
        feedback: "Your questions and guest are unaffected by the booth closure. Keep what already works and swap only the recording space.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Which steps do NOT depend on the recording booth?", "Keep the guest and script, swap the recording tool, and name the trade-off."],
  anotherWay: "Only the recording location changed, so keeping the script and guest while recording in a quiet room preserves the goal.",
  feedbackRight: "Exactly — you protected the finished script and guest, swapped only the blocked step, and planned for the audio trade-off.",
  masteryDelta: 0,
  brainWhy: "A fresh constraint together before you replan independently.",
  objectiveRole: "target",
  constructId: TARGET,
};

const RECHECK: Step = {
  id: "rc-recheck-yearbook",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Your club yearbook spread is due Thursday. Captions and layout grid are complete, but the team photographer's memory card with candid shots is lost. Which revision protects the goal with an honest trade-off?",
  simplePrompt: "Captions and layout are done, candid photos are lost, due Thursday. Pick the best revised plan.",
  visual: { type: "scene", emoji: "📖", caption: "Yearbook spread: layout ready, candid photo card lost." },
  choices: [
    {
      t: "Delete the layout grid and captions and redesign a text-only newsletter",
      misconception: {
        id: REBUILT_EVERYTHING,
        feedback: "Your layout grid and captions still work. Keep the unaffected work and replace only the missing images.",
      },
    },
    {
      t: "Keep the grid and captions; collect two verified club photos from members' phones and take one fresh group shot at lunch; accept the trade-off of fewer candid angles to hit Thursday's deadline",
      correct: true,
    },
    {
      t: "Wait until Friday in case the lost memory card shows up",
      misconception: {
        id: IGNORED_TRADEOFF,
        feedback: "Waiting past Thursday misses the deadline without a backup route. Choose a feasible substitute that meets the due date.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Keep the finished layout grid, solve only the missing photos, and check the Thursday deadline."],
  anotherWay: "Gathering member-approved photos plus one new group shot solves the photo gap while keeping the existing layout and deadline.",
  feedbackRight: "Well reasoned — you kept the unaffected layout, substituted feasible photos, and stated the trade-off clearly.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const DELAYED: Step = {
  id: "rc-delayed-garden",
  stage: "show",
  kind: "mcq",
  purpose: "retention",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Your neighborhood herb bed build is scheduled for Saturday morning. Volunteers, soil, and seedlings are confirmed, but the cedar boards are delayed until next Wednesday. Which replan keeps Saturday productive and preserves the herb garden goal?",
  simplePrompt: "Volunteers, soil, and seedlings are ready for Saturday, but cedar boards are delayed. Pick the replan.",
  visual: { type: "scene", emoji: "🌱", caption: "Garden build: volunteers and plants ready, lumber delayed." },
  choices: [
    {
      t: "Cancel the herb garden project for the season",
      misconception: {
        id: DROPPED_GOAL,
        feedback: "A four-day lumber delay does not require giving up the whole herb garden. Check what can move forward safely.",
      },
    },
    {
      t: "Ask volunteers to stand by Saturday morning and hope the truck arrives early",
      misconception: {
        id: IGNORED_TRADEOFF,
        feedback: "Relying on an unconfirmed early delivery ignores the known Wednesday constraint. Plan around the confirmed timeline.",
      },
    },
    {
      t: "Keep the herb-garden goal and confirmed volunteers; use Saturday to clear the bed, mix soil, and pot seedlings temporarily, accepting the trade-off of a 30-minute border install next Thursday",
      correct: true,
    },
  ],
  reduced: [0, 2],
  hints: ["Which tasks do not need the cedar boards yet, and what keeps the seedlings healthy until Wednesday?"],
  anotherWay: "Site prep and temporary potting use Saturday's volunteers without the boards, leaving a short border install once lumber arrives.",
  feedbackRight: "Solid replan — you separated unaffected tasks, protected the seedlings, and accounted for the follow-up trade-off.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const GUIDED: Step = {
  id: "rc-guided",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt:
    "Together: you are preparing a 5-minute slide presentation for civics due tomorrow. Your three evidence slides and speaker notes are done, but the shared projector adapter stops working. Which replan preserves your goal and names a real trade-off?",
  simplePrompt: "Slides and notes are ready, projector adapter broke before tomorrow's talk. Pick the best replan.",
  visual: { type: "scene", emoji: "📊", caption: "Civics talk: slides and notes finished, projector adapter unavailable." },
  choices: [
    {
      t: "Keep your argument and speaker notes; export the three key charts as a one-page handout or shared class link; accept the trade-off of less slide animation so everyone still sees the evidence",
      correct: true,
    },
    {
      t: "Skip the presentation and turn in no evidence",
      misconception: {
        id: DROPPED_GOAL,
        feedback: "Only the display adapter stopped working — your civics argument and evidence are ready. Look for an alternate way to share them.",
      },
    },
    {
      t: "Choose a brand-new civics topic tonight so you do not need charts",
      misconception: {
        id: REBUILT_EVERYTHING,
        feedback: "Your topic, notes, and evidence are already finished. Keep them and swap only how the visuals are displayed.",
      },
    },
  ],
  reduced: [0, 2],
  hints: [
    "Ask which parts of your talk are already done and unaffected by the adapter.",
    "Pick a realistic way to share the existing charts and notice what changes.",
  ],
  anotherWay: "Sharing the existing charts via handout or digital link keeps your argument intact while trading away slide animations.",
  feedbackRight: "Nice work — you kept the finished research and notes, replaced only the display channel, and named the trade-off.",
  masteryDelta: 10,
  brainWhy: "Planning quality means keeping what works and adapting what is blocked.",
  objectiveRole: "target",
  constructId: TARGET,
  misconceptionReteach: {
    misconceptionId: REBUILT_EVERYTHING,
    steps: [RETEACH_MODEL, RETEACH_FOLLOWUP],
  },
};

const IMPACT_PRACTICE: Step = {
  id: "rc-impact-sort",
  stage: "practice",
  kind: "mcq",
  purpose: "practice",
  prompt:
    "A documentary group has four tasks: (1) finalize citations, (2) edit voiceover, (3) film a lab tour, (4) check caption accuracy. The lab closes for maintenance this week. Which task set is directly blocked, and which stays ready to finish now?",
  simplePrompt: "Lab closes this week. Which task is blocked, and which tasks can continue?",
  visual: {
    type: "passage",
    sentences: [
      "Tasks: 1. Finalize citations. 2. Edit voiceover. 3. Film lab tour. 4. Check caption accuracy.",
      "Constraint: The lab room is closed for maintenance all week.",
    ],
  },
  choices: [
    {
      t: "All four tasks must freeze until the lab reopens",
      misconception: {
        id: REBUILT_EVERYTHING,
        feedback: "Citations, voiceover editing, and caption checks do not require entering the lab room. Separate blocked work from unaffected work.",
      },
    },
    {
      t: "Only task 3 (film lab tour) is blocked; tasks 1, 2, and 4 continue while you swap task 3 for still photos or a teacher-approved diagram",
      correct: true,
    },
    {
      t: "None of the tasks are affected; keep the exact schedule unchanged",
      misconception: {
        id: IGNORED_TRADEOFF,
        feedback: "Task 3 physically requires access to the closed lab, so keeping the original filming step ignores the constraint.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Check each numbered task one by one: does it physically require entering the closed lab?"],
  anotherWay: "Only filming inside the lab depends on room access; citations, voiceover, and captions stay unblocked.",
  feedbackRight: "Spot on — isolating task 3 lets three-quarters of the project keep moving without wasted effort.",
  masteryDelta: 10,
  objectiveRole: "target",
  constructId: TARGET,
};

const INDEPENDENT_CHECK: Step = {
  id: "rc-check-exhibit",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  isCheck: true,
  noHintPenalty: true,
  prompt:
    "Your local-history exhibit panel is due Monday. Your timeline, thesis, and two newspaper clippings are ready, but the town archive closed early so you cannot photocopy a third ledger page. Which revised plan best meets the exhibit goal and names a realistic trade-off?",
  simplePrompt: "Timeline, thesis, and two clippings are ready; town archive closed before the third document. Pick the best replan.",
  visual: { type: "scene", emoji: "🗂️", caption: "History exhibit: thesis and two sources ready, third archive copy blocked." },
  choices: [
    {
      t: "Abandon the local-history thesis and switch to a different century",
      misconception: {
        id: DROPPED_GOAL,
        feedback: "Switching centuries throws away your completed timeline and two valid clippings. Keep the core goal and adapt the third evidence slot.",
      },
    },
    {
      t: "Leave a blank box labeled missing source without checking digital public records",
      misconception: {
        id: IGNORED_TRADEOFF,
        feedback: "Leaving an empty evidence slot weakens the exhibit before exploring feasible alternatives like online library scans.",
      },
    },
    {
      t: "Keep the thesis, timeline, and two clippings; substitute a verified digitized city-directory record from the public library website; accept the trade-off of citing a census-style directory instead of a handwritten ledger",
      correct: true,
    },
  ],
  reduced: [1, 2],
  hints: ["Which option keeps your finished timeline and clippings, finds a feasible third source, and names the trade-off?"],
  anotherWay: "Using a verified digital library record keeps the thesis and Monday deadline intact while honestly noting the narrower source format.",
  feedbackRight: "Strong plan — you preserved unaffected evidence, substituted a feasible primary source, and weighed the source trade-off.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const TRANSFER: Step = {
  id: "rc-transfer-robotics",
  stage: "show",
  kind: "mcq",
  purpose: "transfer",
  prompt:
    "Transfer to a robotics showcase: your team planned 60 minutes of full-course rehearsal after school, but bus schedules cut rehearsal to 25 minutes. Your robot already passes straight-line and turn checks; only the ramp climb is untested. Which replan uses the 25 minutes best and states its trade-off?",
  simplePrompt: "Rehearsal dropped from 60 to 25 minutes; only the ramp climb is untested. Pick the strongest replan.",
  visual: { type: "scene", emoji: "🤖", caption: "Robotics showcase: 25-minute window, ramp climb untested." },
  choices: [
    {
      t: "Spend all 25 minutes re-running the straight-line check that already works",
      misconception: {
        id: REBUILT_EVERYTHING,
        feedback: "Re-running already-verified steps uses up the shortened slot without testing the risky ramp climb.",
      },
    },
    {
      t: "Spend 20 minutes testing and tuning the ramp climb plus 5 minutes on one full end-to-end check; accept the trade-off of fewer repeat runs on the already-verified flat section",
      correct: true,
    },
    {
      t: "Try to run the full 60-minute checklist at triple speed and ignore safety checks",
      misconception: {
        id: IGNORED_TRADEOFF,
        feedback: "Cramming 60 minutes of work into 25 minutes ignores the time constraint and risks breaking working parts.",
      },
    },
  ],
  reduced: [0, 1],
  hints: ["Put the scarce 25 minutes on the untested constraint first while saving a quick full check."],
  anotherWay: "Prioritizing the untested ramp climb protects showcase readiness and transparently trades off extra flat-floor repeats.",
  feedbackRight: "Effective replan — focusing the shortened slot on the untested ramp with one full verification run matches the constraint.",
  masteryDelta: 12,
  objectiveRole: "target",
  constructId: TARGET,
};

const FORMS: ScoredForm[] = [
  {
    formId: "rc-guided",
    role: "guided",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-constraint",
    parameters: { constraintType: "hardware_failure", leadTime: "1_day", domain: "civics_presentation" },
    context: "civics presentation missing projector adapter",
    stimulusFingerprint: "aivo.ef.10.replan:civics:projector-adapter",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice preserves completed argument/notes, substitutes chart sharing, and states the trade-off.",
      acceptableVariants: ["Sharing charts via printed handout, shared tablet screen, or whiteboard sketch are all defensible plans."],
    },
    disclosure: [["one-page handout", "slide animation"]],
  },
  {
    formId: "rc-fresh-podcast~reteach-followup",
    role: "guided_reteach",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-constraint",
    parameters: { constraintType: "space_closure", leadTime: "3_days", domain: "community_podcast" },
    context: "community audio interview with closed booth",
    stimulusFingerprint: "aivo.ef.10.replan:podcast:booth-closed",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice keeps script/guest, swaps to quiet classroom + phone memo, and budgets hum cleanup.",
      acceptableVariants: ["Recording via phone memo, library study room, or remote call are all defensible substitutes."],
    },
    disclosure: [["phone voice memo", "background hum"]],
  },
  {
    formId: "rc-impact-sort",
    role: "practice",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.dependency-triage",
    parameters: { constraintType: "room_maintenance", taskCount: 4, domain: "documentary_group" },
    context: "documentary task triage during lab maintenance",
    stimulusFingerprint: "aivo.ef.10.replan:documentary:lab-closed",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice isolates only the blocked filming task while continuing unaffected tasks.",
      acceptableVariants: [],
    },
    disclosure: [["Only task 3", "tasks 1, 2, and 4 continue"]],
  },
  {
    formId: "rc-check-exhibit",
    role: "independent",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-preserve-goal",
    parameters: { constraintType: "missing_source", leadTime: "weekend", domain: "history_exhibit" },
    context: "local-history exhibit missing archive photocopy",
    stimulusFingerprint: "aivo.ef.10.replan:exhibit:archive-closed",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice retains thesis/timeline/clippings, substitutes a verified digitized record, and states the format trade-off.",
      acceptableVariants: ["Any feasible third verified local source (e.g., oral-history transcript or digitized map) with a named trade-off also satisfies the rubric."],
    },
    disclosure: [["digitized city-directory", "handwritten ledger"]],
  },
  {
    formId: "rc-transfer-robotics",
    role: "transfer",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-time-budget",
    parameters: { constraintType: "shortened_window", leadTime: "same_day", domain: "robotics_showcase" },
    context: "robotics showcase shortened rehearsal window",
    stimulusFingerprint: "aivo.ef.10.replan:robotics:rehearsal-cut",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice allocates scarce time to the untested ramp climb plus one integrated verification and names the trade-off.",
      acceptableVariants: ["Any split dedicating most minutes to the untested ramp and reserving a brief full-course check is defensible."],
    },
    disclosure: [["20 minutes testing and tuning the ramp", "flat section"]],
  },
  {
    formId: "rc-recheck-yearbook",
    role: "recheck",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-preserve-goal",
    parameters: { constraintType: "lost_media", leadTime: "2_days", domain: "yearbook_spread" },
    context: "club yearbook spread with lost candid photo card",
    stimulusFingerprint: "aivo.ef.10.replan:yearbook:memory-card-lost",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice keeps layout/captions, gathers verified replacement photos, and accepts fewer candid angles.",
      acceptableVariants: ["Using verified club-archive photos or taking fresh club-meeting photos both satisfy the rubric."],
    },
    disclosure: [["verified club photos", "fewer candid angles"]],
  },
  {
    formId: "rc-delayed-garden",
    role: "delayed",
    construct: TARGET,
    evidenceStatement: 0,
    family: "ef.replan-preserve-goal",
    parameters: { constraintType: "supply_delay", leadTime: "4_days", domain: "herb_garden" },
    context: "neighborhood herb bed with delayed cedar boards",
    stimulusFingerprint: "aivo.ef.10.replan:garden:lumber-delayed",
    scoring: {
      rule: "choice_key",
      description: "Keyed choice keeps volunteers productive on unblocked prep/potting and schedules a brief border install when lumber arrives.",
      acceptableVariants: ["Sourcing reclaimed brick edging or staging seedlings in temporary containers are both defensible plans."],
    },
    disclosure: [["pot seedlings temporarily", "border install"]],
  },
];

export const COMPASS_REPLAN_CONSTRAINT: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "compass",
  subjectKey: "executive_function",
  subjectName: "Executive Function",
  targetSkillId: TARGET,
  standardCode: "AIVO-EF.10.FLEX.1",
  gradeBand: "10",
  locale: "en",
  goal: {
    learner: "I can rebuild the affected part of a project when a requirement or resource changes.",
    evidenceStatements: [
      "Given a lost source or changed requirement, identify which steps are affected, revise the plan while retaining the agreed goal, and explain a new tradeoff; planning quality, not rapid replanning, is assessed.",
    ],
  },
  representations: {
    model: "Dependency check on a science poster losing color-printer access two days before due date",
    reteach: "Three-bucket Keep / Swap / Trade-off visual isolating blocked dependencies from completed work",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "compass",
    version: VERSION,
    skillCode: "AIVO-EF.10 — Keep the goal while changing the route",
    graphSkillIds: [TARGET],
    evidenceRole: "graph",
    difficultyBand: "above_grade",
    gradeBand: "10",
    scoredLesson: { key: KEY, version: VERSION },
    lesson: {
      title: "Keep the goal while changing the route",
      objective: "Identify which steps a missing resource affects, swap only the blocked path, and state a real trade-off.",
      why: "Real projects hit snags. Good planners protect finished work and adjust the route instead of giving up or restarting.",
      already: [],
      byEnd: "You will isolate a blocked project step, pick an alternate feasible plan, and explain its trade-off.",
      skillCode: "AIVO-EF.10 — Keep the goal while changing the route",
      steps: [
        { id: "rc-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "rc-checkin",
          stage: "ready",
          kind: "checkin",
          purpose: "entry_check",
          prompt: "When a tool or plan falls through right before a deadline, what is your first reaction?",
          simplePrompt: "When a project plan hits a snag, what do you usually do first?",
          choices: [
            { t: "Check what still works", e: "🧭" },
            { t: "Feel stuck and restart", e: "🔄" },
            { t: "Rush and skip steps", e: "⚡" },
          ],
          hints: [],
          brainWhy: "Noticing your habit helps you pick a steady replanning routine.",
        },
        {
          id: "rc-model",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          constructId: TARGET,
          title: "Protect the goal, swap the snag",
          prompt: "Watch how a planner handles a missing resource without throwing away finished work.",
          vocab: [
            "constraint — a fixed limit such as a due date or unavailable tool",
            "trade-off — what a backup route gives up so the main goal still succeeds",
          ],
          chunks: [
            "Suppose a biology poster is due in 2 days. Your data table, conclusions, and sketch are finished, but the school color printer runs out of ink.",
            "Step 1 — Check dependencies: your data, conclusions, and layout sketch do NOT need the color printer. Keep them.",
            "Step 2 — Swap only the blocked piece: print crisp black-and-white panels and highlight key bars with colored markers (or present a clean monochrome legend with patterns).",
            "Step 3 — Name the trade-off: hand-shading takes 20 extra minutes and looks less glossy, yet the science evidence and due date stay fully protected. Notice more than one backup plan can work well.",
          ],
          visual: {
            type: "scene",
            emoji: "🧭",
            caption: "Biology poster: keep data and sketch, swap color print for monochrome + markers, note 20-minute trade-off.",
          },
          readAloud:
            "When a color printer runs out of ink two days before a poster is due, keep your finished data and conclusions, swap only the printing step for black-and-white panels with marker highlights, and budget twenty extra minutes as your trade-off.",
          hints: [],
          brainWhy: "Several backup plans can be sound when they protect the goal and stay honest about trade-offs.",
        },
        GUIDED,
        IMPACT_PRACTICE,
        INDEPENDENT_CHECK,
        TRANSFER,
        {
          id: "rc-reflect",
          stage: "reflect",
          kind: "reflect",
          purpose: "reflection",
          prompt: "Which part of replanning feels most useful for your own projects?",
          choices: [
            { t: "Spotting steps I can keep", e: "✅" },
            { t: "Picking a realistic backup", e: "🛠️" },
            { t: "Naming the trade-off upfront", e: "⚖️" },
          ],
          hints: [],
        },
      ],
      nextUp: "Draft and defend an original open-ended revision plan for one of your own upcoming multi-week tasks.",
      homeworkTie: null,
    },
  },
  forms: FORMS,
  reserve: { recheck: [RECHECK], delayed: [DELAYED] },
  misconceptions: [
    {
      id: DROPPED_GOAL,
      description: "Abandons the agreed project goal or deliverable when a single resource becomes unavailable.",
      nextAction: "Separate the core goal from the specific tool/channel used to deliver it, then brainstorm two tool substitutes.",
    },
    {
      id: REBUILT_EVERYTHING,
      description: "Re-does unaffected completed work or freezes the entire task list instead of isolating the blocked step.",
      nextAction: "Re-model with the Keep / Swap / Trade-off visual so the learner explicitly marks unaffected work first.",
    },
    {
      id: IGNORED_TRADEOFF,
      description: "Assumes the constraint will disappear on its own or compresses impossible work without acknowledging costs.",
      nextAction: "Verify the proposed timeline against the fixed constraint and require naming one concrete trade-off.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Unlimited processing time and untimed reflection breaks", effect: "Evidence statement explicitly assesses planning quality rather than rapid replanning; untimed work preserves the construct." },
      { aid: "Read-aloud of scenario text, visual checklist layout, and keyboard/AAC selection", effect: "Removes reading/motor barriers while keeping dependency analysis and trade-off reasoning with the learner." },
    ],
    changeEvidence: [
      { aid: "Adult sorting the tasks into Keep vs Swap for the learner", effect: "Performs dependency analysis for the learner; requires a fresh scenario (`rc-recheck-yearbook`) for independent evidence." },
      { aid: "Showing the Keep/Swap/Trade-off reteach branch", effect: "Guided practice only; independent credit requires the unexposed reserve check." },
    ],
  },
  responseMethods: {
    supported: [
      "Touch, keyboard, or switch selection of replanning strategies",
      "Screen-reader accessible structured task lists and scenarios",
      "AAC or voice-to-text selection paired with open-ended rubric review when extending beyond selected response",
    ],
    notSupported: [
      {
        method: "Timed speed-replanning drill",
        reason: "Speed violates the objective's explicit rule that planning quality, not rapid replanning, is assessed.",
      },
    ],
  },
  replacesStudioPractice: null,
};

/* ------------------------------------------------------------------------ */
/* Version 2 (C23): the checks are the learner's own revised plan.           */
/* ------------------------------------------------------------------------ */

/**
 * Version 2 keeps the worked model, the guided item, its reteach and the
 * dependency practice of version 1, adds a worked model of a schedule built
 * from what each task needs, and replaces the four selections (the
 * independent check, the transfer item and the two reserve forms) with
 * evidence forms (constructed-response/v1). Each form asks for the goal in
 * the learner's words, the tasks the change reaches, a schedule the learner
 * builds and the trade-off they accept. They are scored only by the
 * registered definitions in `constructed-response-replan.ts`; the step
 * holds no key, and any feasible schedule is accepted.
 *
 * Version 1 stays registered beside it: a session prepared on
 * `compass.replan-on-constraint.v1` resolves it by template id and is
 * served and scored as it was, and a client that has not declared it can
 * render an evidence form is still selected version 1.
 */
const VERSION_2 = 2;

const SCHEDULE_MODEL: Step = {
  id: "rc-model-schedule",
  stage: "learn",
  kind: "teach",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
  title: "Build the new schedule from what each task needs",
  prompt: "Watch how a planner rebuilds a schedule so every task starts after the tasks it needs.",
  vocab: ["dependency — a task that has to be finished before another task can start"],
  chunks: [
    "A class is making a recipe card for a bake sale. Tasks: W choose the recipe, S buy the flour from the corner shop, O order flour online, T test-bake, C write the card. T needs flour; C needs T.",
    "The corner shop closes for the week, so S cannot happen. First find what it reaches: S, and T because T needed that flour. W and C do not use the shop.",
    "Swap the lost route for one that still works: use O instead of S. Then place each task on a day after everything it needs: W on Day 1, O on Day 2, T on Day 3, C on Day 4. Check the last day against the deadline.",
    "Name the trade-off: online flour costs a little more and the team cannot pick the bag themselves, but the recipe card is still ready on time. More than one order can work, as long as every task waits for what it needs.",
  ],
  visual: { type: "scene", emoji: "🗓️", caption: "Bake sale plan: the shop route is lost, online flour takes its place, every task waits for what it needs." },
  readAloud:
    "When a route is lost, find which tasks it reaches, swap in a route that still works, then place every task on a day after the tasks it needs and check the deadline. Say what the new plan gives up. More than one order can work.",
  hints: [],
  brainWhy: "A schedule built from dependencies shows whether a new plan really works before you start it.",
};

/** A step that serves a planning evidence form. It holds no key, no hint and no alternative explanation. */
function replanStep(id: string, purpose: "independent_check" | "transfer" | "retention", project: ReplanProject, definition: ConstructedResponseDefinition): Step {
  return {
    id,
    stage: "show",
    kind: "mcq",
    purpose,
    ...(purpose === "transfer" ? {} : { isCheck: true, noHintPenalty: true }),
    prompt: "Revise this plan yourself. Keep the goal, name the tasks the change reaches, build a new schedule that works, and say what your plan gives up. Take as long as you need.",
    simplePrompt: "Make a new plan that still reaches the goal, and say what it gives up.",
    visual: { type: "passage", sentences: replanStimulus(project) },
    hints: [],
    feedbackRight: "Your plan keeps the goal, works around the change, and is honest about what it gives up.",
    masteryDelta: 12,
    objectiveRole: "target",
    constructId: TARGET,
    evidenceForm: projectEvidenceForm(definition),
  };
}

const PLAN_CHECK = replanStep("rc-plan-river", "independent_check", RIVER_BRIEFING, COMPASS_REPLAN_SCHEDULE);
const PLAN_TRANSFER = replanStep("rc-plan-video", "transfer", FOOD_DRIVE_VIDEO, COMPASS_REPLAN_SCHEDULE_TRANSFER);
const PLAN_RECHECK = replanStep("rc-plan-yearbook", "independent_check", CLUB_YEARBOOK, COMPASS_REPLAN_SCHEDULE_RECHECK);
const PLAN_DELAYED = replanStep("rc-plan-garden", "retention", GARDEN_BOARD, COMPASS_REPLAN_SCHEDULE_DELAYED);

const planForm = (formId: string, role: ScoredForm["role"], family: string, project: ReplanProject, context: string, fingerprint: string, disclosure: string[][]): ScoredForm => ({
  formId,
  role,
  construct: TARGET,
  evidenceStatement: 0,
  family,
  parameters: { projectFormId: project.formId, constraintType: project.lostSource.length > 0 ? "lost_source" : "earlier_deadline", tasks: project.tasks.length, people: project.people, deadlineDay: project.deadlineDay },
  context,
  stimulusFingerprint: fingerprint,
  scoring: {
    rule: "constructed_response",
    description: `Scored only from the learner's own goal statement, affected tasks, schedule and trade-off, by the registered definition ${project.formId}@1. Any schedule that keeps every needed task, respects every dependency and the deadline${project.lostSource.length > 0 ? " and leaves out the lost source" : ""} is accepted; speed and the way the learner answers are not graded.`,
    acceptableVariants: [
      "Any feasible schedule: tasks may sit with either person and in any order the dependencies allow.",
      "A trade-off or a goal in words the keyword reading does not cover, or a box with a task the list does not have, is kept for educator review.",
    ],
  },
  disclosure,
});

const FORMS_V2: ScoredForm[] = [
  ...FORMS.filter((form) => form.role === "guided" || form.role === "guided_reteach" || form.role === "practice"),
  planForm("rc-plan-river", "independent", "ef.replan-schedule-lost-source", RIVER_BRIEFING, "river safety briefing missing the testing kit", "aivo.ef.10.replan:river-briefing:kit-lost", [["Day 2", "R and I"], ["without K"]]),
  planForm("rc-plan-video", "transfer", "ef.replan-schedule-deadline", FOOD_DRIVE_VIDEO, "food drive video with an earlier deadline", "aivo.ef.10.replan:food-video:deadline-earlier", [["without T"], ["drop T"]]),
  planForm("rc-plan-yearbook", "recheck", "ef.replan-schedule-lost-source", CLUB_YEARBOOK, "robotics yearbook pages missing the memory card", "aivo.ef.10.replan:yearbook:card-lost", [["Day 2", "A and W"], ["without C"]]),
  planForm("rc-plan-garden", "delayed", "ef.replan-schedule-lost-source", GARDEN_BOARD, "community garden board missing the notebook", "aivo.ef.10.replan:garden-board:notebook-lost", [["Day 2", "G and V"], ["without N"]]),
];

const V1_STEPS = COMPASS_REPLAN_CONSTRAINT.template.lesson.steps;
const v1Step = (id: string): Step => V1_STEPS.find((step) => step.id === id)!;

export const COMPASS_REPLAN_CONSTRAINT_V2: ScoredLessonDefinition = {
  ...COMPASS_REPLAN_CONSTRAINT,
  version: VERSION_2,
  representations: {
    model: "Dependency check on a science poster losing color-printer access two days before due date, then a day-by-day schedule rebuilt from task dependencies for a bake-sale recipe card",
    reteach: COMPASS_REPLAN_CONSTRAINT.representations.reteach,
  },
  template: {
    ...COMPASS_REPLAN_CONSTRAINT.template,
    id: `${KEY}.v${VERSION_2}`,
    version: VERSION_2,
    scoredLesson: { key: KEY, version: VERSION_2 },
    lesson: {
      ...COMPASS_REPLAN_CONSTRAINT.template.lesson,
      objective: "Name the tasks a change reaches, build a revised schedule that keeps the goal, and explain its trade-off.",
      byEnd: "You will revise a project plan yourself: keep the goal, name the affected tasks, build a schedule that works, and explain its trade-off.",
      steps: [
        v1Step("rc-welcome"),
        v1Step("rc-checkin"),
        v1Step("rc-model"),
        SCHEDULE_MODEL,
        GUIDED,
        IMPACT_PRACTICE,
        PLAN_CHECK,
        PLAN_TRANSFER,
        v1Step("rc-reflect"),
      ],
    },
  },
  forms: FORMS_V2,
  reserve: { recheck: [PLAN_RECHECK], delayed: [PLAN_DELAYED] },
  aids: {
    preserveIndependence: [
      ...COMPASS_REPLAN_CONSTRAINT.aids.preserveIndependence,
      { aid: "Typed, dictated, AAC or switch entry of the goal, the task letters, the schedule boxes and the trade-off", effect: "Every route fills the same form and is read the same way; task letters are read in any case and with any separator." },
    ],
    changeEvidence: [
      { aid: "An adult placing tasks in the schedule or naming the affected tasks", effect: "The plan is no longer the learner's own; a fresh project is needed for independent evidence." },
      ...COMPASS_REPLAN_CONSTRAINT.aids.changeEvidence,
    ],
  },
  responseMethods: {
    supported: [
      "Touch, keyboard, or switch selection on the guided and practice items",
      "Typed, dictated or AAC entry of the goal, task letters, schedule boxes and trade-off",
      "Screen-reader accessible task lists and a structured schedule table with labelled days and people",
    ],
    notSupported: [
      ...COMPASS_REPLAN_CONSTRAINT.responseMethods.notSupported,
      { method: "Selecting a prewritten plan in place of building one", reason: "A supplied plan does not show the learner's own revised schedule or trade-off; the evidence form reads the learner's plan." },
    ],
  },
};
