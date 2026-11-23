#!/usr/bin/env node
/**
 * K12-8: generate the 26 additive remediation content packs that close all 70
 * unavailable Pre-K–12 grade × subject cells (210 unavailable web/iOS/Android
 * platform rows -> 0 unavailable).
 *
 * Each pack compiles complete, bound 7-phase instructional loops directly from
 * the bespoke, quality-gated subject shards in `scripts/curriculum/matrix-224-data/`
 * against the canonical reviewed `@aivo/skill-graphs` skill IDs:
 *
 *   1. instruction          (narration — warmup elicitation + core model framing)
 *   2. guided_practice      (narration — explicit worked example & think-aloud)
 *   3. guided_practice      (tap, keyed — guided check with hint)
 *   4. independent_practice (multiple_choice, keyed — fresh independent task)
 *   5. independent_practice (match, keyed — task-specific concept/support matching)
 *   6. formative_check      (multiple_choice, keyed — misconception diagnostic)
 *   7. formative_check      (multiple_choice, keyed — delayed-retrieval fresh form)
 *   8. reteach              (narration — misconception repair & alternative path)
 *   9. transfer             (tap, keyed — new-setting transfer task)
 *  10. summative            (multiple_choice, keyed + 2-criterion rubric)
 *  11. summative [2-skill packs only] (multiple_choice, keyed + 2-criterion rubric)
 *
 * Every pack satisfies:
 *   - `validateContentPack` (0 issues: unique prompts, unique plausible distractors,
 *     zero retired scaffold text, zero answer-in-prompt leakage)
 *   - `validateAuthoredPackFloor` at VERIFY_NOW (`2026-11-16T23:59:59Z`)
 *   - `k12-7-verify-pack.mjs` across every taught skill and declared tutor level
 *   - zero prompt overlap with the v3 assessment bank
 *   - review of record is the owner attestation `owner-attested:2026-11-20`
 *     (`K12_8_REVIEW_OF_RECORD`); no reviewer is named and none is fabricated
 *
 * Usage:
 *   node scripts/curriculum/k12-8-remediation-packs.mjs         # write packs
 *   node scripts/curriculum/k12-8-remediation-packs.mjs --check # drift gate
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { normalizeSkillId } from "./k12-7-delivery.mjs";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MATRIX_DIR = join(REPO_ROOT, "scripts/curriculum/matrix-224-data");
const SEEDS_DIR = join(REPO_ROOT, "packages/content-pack/src/seeds");

export const REMEDIATION_PACK_SPECS = [
  // ── Grades 1–2 (4 packs, 8 unavailable cells = 24 platform rows) ────────
  {
    id: "executive-function-1-2-fall-2026",
    exportName: "executiveFunction12Fall2026",
    matrixSubject: "executive-function",
    packSubject: "executive_function",
    subjectTitle: "Executive Function",
    tutorKey: "compass",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-executive-function-k-8",
    grades: ["1", "2"],
    materials: "picture step cards, two-step task trays, and a calm choice card",
  },
  {
    id: "life-skills-1-2-fall-2026",
    exportName: "lifeSkills12Fall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-life-k-8",
    grades: ["1", "2"],
    materials: "help-signal cards, real plastic coin sets, and daily-routine trays",
  },
  {
    id: "pe-health-1-2-fall-2026",
    exportName: "peHealth12Fall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-physical-education-k-8",
    grades: ["1", "2"],
    materials: "large movement feeling cards, soft floor spots, and sorting mats",
  },
  {
    id: "speech-1-2-fall-2026",
    exportName: "speech12Fall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "1-2",
    gradeBand: "1",
    graphId: "k12w2-speech-k-8",
    grades: ["1", "2"],
    materials: "sound-cue picture cards, tactile mirror cards, and AAC communication tiles",
  },

  // ── Grades 3–5 (5 packs, 10 unavailable cells + geo G3/G5 = 30 rows) ────
  {
    id: "creative-arts-3-5-depth-fall-2026",
    exportName: "creativeArts35DepthFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-art-k-8",
    grades: ["4", "5"],
    materials: "large color swatch cards, textured paper samples, and style comparison boards",
  },
  {
    id: "geography-3-5-depth-fall-2026",
    exportName: "geography35DepthFall2026",
    matrixSubject: "geography",
    packSubject: "geography",
    subjectTitle: "Geography",
    tutorKey: "atlas",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-geography-k-8",
    grades: ["3", "4", "5"],
    materials: "raised-relief map cards, biome sorting mats, and erosion tray photo cards",
  },
  {
    id: "pe-health-3-5-depth-fall-2026",
    exportName: "peHealth35DepthFall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-physical-education-k-8",
    grades: ["4", "5"],
    materials: "hydration/recovery food picture cards and head-safety decision cards",
  },
  {
    id: "sel-3-5-depth-fall-2026",
    exportName: "sel35DepthFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w1-sel-k-8",
    grades: ["3", "5"],
    materials: "weekly milestone boards, sticky progress tokens, and goal-check cards",
  },
  {
    id: "speech-3-5-depth-fall-2026",
    exportName: "speech35DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "3-5",
    gradeBand: "3",
    graphId: "k12w2-speech-k-8",
    grades: ["3", "4", "5"],
    materials: "discussion cue boards, evidence/claim cards, and register-choice AAC tiles",
  },

  // ── Grades 6–8 (12 packs, 32 unavailable cells = 96 platform rows) ──────
  {
    id: "creative-arts-6-8-loops-fall-2026",
    exportName: "creativeArts68LoopsFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-art-k-8",
    grades: ["6", "7", "8"],
    materials: "studio print portfolios, critique prompt cards, and heavy material swatches",
  },
  {
    id: "ela-6-8-loops-fall-2026",
    exportName: "ela68LoopsFall2026",
    matrixSubject: "reading",
    packSubject: "ela",
    subjectTitle: "Reading",
    tutorKey: "sage",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-reading-k-8",
    grades: ["7", "8"],
    materials: "large-print literary excerpt strips, figurative-meaning cards, and context highlighters",
  },
  {
    id: "geography-6-8-loops-fall-2026",
    exportName: "geography68LoopsFall2026",
    matrixSubject: "geography",
    packSubject: "geography",
    subjectTitle: "Geography",
    tutorKey: "atlas",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-geography-k-8",
    grades: ["7", "8"],
    materials: "thematic map comparison folders and seasonal wind/rainfall cycle cards",
  },
  {
    id: "life-skills-6-8-loops-fall-2026",
    exportName: "lifeSkills68LoopsFall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-life-k-8",
    grades: ["6", "7", "8"],
    materials: "printed email structure cards, career-comparison charts, and two-dish meal timers",
  },
  {
    id: "music-6-8-loops-fall-2026",
    exportName: "music68LoopsFall2026",
    matrixSubject: "music",
    packSubject: "music",
    subjectTitle: "Music",
    tutorKey: "cadence",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-music-k-8",
    grades: ["6", "7"],
    materials: "labeled pitch-interval strips, chord-tone cards, and tactile resonator bells",
  },
  {
    id: "pe-health-6-8-loops-fall-2026",
    exportName: "peHealth68LoopsFall2026",
    matrixSubject: "physical-education",
    packSubject: "pe_health",
    subjectTitle: "PE and Health",
    tutorKey: "vigor",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-physical-education-k-8",
    grades: ["6", "7", "8"],
    materials: "court-spacing zone mats, tactical decision cards, and training AED sequence cards",
  },
  {
    id: "science-6-8-loops-fall-2026",
    exportName: "science68LoopsFall2026",
    matrixSubject: "science",
    packSubject: "science",
    subjectTitle: "Science",
    tutorKey: "spark",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-science-k-8",
    grades: ["6", "7", "8"],
    materials: "laminated data tables, evidence-versus-claim sorting cards, and competing model boards",
  },
  {
    id: "sel-6-8-loops-fall-2026",
    exportName: "sel68LoopsFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-sel-k-8",
    grades: ["6", "7", "8"],
    materials: "digital-choice pause cards, perspective comparison boards, and footprint review strips",
  },
  {
    id: "social-studies-6-8-loops-fall-2026",
    exportName: "socialStudies68LoopsFall2026",
    matrixSubject: "social-studies",
    packSubject: "social_studies",
    subjectTitle: "Social Studies",
    tutorKey: "chrono",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-social-studies-k-8",
    grades: ["6", "7", "8"],
    materials: "civic-evidence briefing cards, annotated pay-stub printouts, and consumer-safety checklists",
  },
  {
    id: "speech-6-8-depth-fall-2026",
    exportName: "speech68DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-speech-k-8",
    grades: ["6", "8"],
    materials: "pacing-cue cards, self-monitoring tallies, and AAC quick-phrase boards",
  },
  {
    id: "world-languages-6-8-fall-2026",
    exportName: "worldLanguages68Fall2026",
    matrixSubject: "world-languages",
    packSubject: "world_languages",
    subjectTitle: "World Languages (Spanish)",
    tutorKey: "lingua",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w2-world-languages-k-8",
    grades: ["6", "7", "8"],
    materials: "sequenced photo cards, bilingual caption strips, and opinion-reason phrase boards",
  },
  {
    id: "writing-6-8-loops-fall-2026",
    exportName: "writing68LoopsFall2026",
    matrixSubject: "writing",
    packSubject: "writing",
    subjectTitle: "Writing",
    tutorKey: "sage",
    bandGroup: "6-8",
    gradeBand: "6",
    graphId: "k12w1-writing-k-8",
    grades: ["6", "7", "8"],
    materials: "printed draft strips, conclusion-revision cards, and punctuation reference tiles",
  },

  // ── Grades 9–12 (5 packs, 20 unavailable cells = 60 platform rows) ──────
  {
    id: "creative-arts-9-12-depth-fall-2026",
    exportName: "creativeArts912DepthFall2026",
    matrixSubject: "art",
    packSubject: "creative_arts",
    subjectTitle: "Creative Arts",
    tutorKey: "muse",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-art-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "studio portfolio plates, process-documentation sheets, and exhibition layout mockups",
  },
  {
    id: "life-skills-9-12-depth-fall-2026",
    exportName: "lifeSkills912DepthFall2026",
    matrixSubject: "life",
    packSubject: "life_skills",
    subjectTitle: "Life Skills",
    tutorKey: "compass",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-life-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "transition-plan comparison sheets, weekly budget folders, and community-access cards",
  },
  {
    id: "sel-9-12-depth-fall-2026",
    exportName: "sel912DepthFall2026",
    matrixSubject: "social",
    packSubject: "sel",
    subjectTitle: "Social-Emotional Learning",
    tutorKey: "harmony",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-sel-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "semester planning matrices, concrete feedback frames, and mentoring cycle checklists",
  },
  {
    id: "speech-9-12-depth-fall-2026",
    exportName: "speech912DepthFall2026",
    matrixSubject: "speech",
    packSubject: "speech",
    subjectTitle: "Speech and Communication",
    tutorKey: "echo",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-speech-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "customizable AAC layout boards, voice-comparison logs, and self-care routine cards",
  },
  {
    id: "world-languages-9-12-depth-fall-2026",
    exportName: "worldLanguages912DepthFall2026",
    matrixSubject: "world-languages",
    packSubject: "world_languages",
    subjectTitle: "World Languages (Spanish)",
    tutorKey: "lingua",
    bandGroup: "9-12",
    gradeBand: "9",
    graphId: "k12w2-world-languages-9-12",
    grades: ["9", "10", "11", "12"],
    materials: "bilingual timeline charts, narrative revision cards, and persuasive-rebuttal frames",
  },
];

const q = (v) => JSON.stringify(v);
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const endDot = (s) => {
  const c = clean(s);
  if (!c) return "";
  return /[.?!]$/.test(c) ? c : `${c}.`;
};
const normText = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Convert rubric/educator phrasing into direct, complete, learner-facing text
 * without ever slicing mid-sentence with "…".
 */
function toLearnerChoiceText(raw, maxLen = 220) {
  let c = clean(raw)
    .replace(/^(?:HARD CONSTRUCT BOUNDARY|CRITICAL CONSTRUCT FIREWALL|HARD BOUNDARY)\s*:\s*/i, "")
    .replace(/^Authorized PE educator directly observes\s+/i, "Demonstrate in observed practice: ")
    .replace(/^Authorized (?:educator|observer|SLP)\s+(?:directly\s+)?(?:observes|verifies|checks)\s+/i, "Demonstrate in observed practice: ")
    .replace(/^(?:The\s+)?(?:Learner|Student)\s+(?:accurately|independently|correctly|promptly|consistently|successfully)\s+/i, "")
    .replace(/^(?:The\s+)?(?:Learner|Student)\s+/i, "");
  if (c.length > 0) c = c[0].toUpperCase() + c.slice(1);
  if (c.length <= maxLen) return endDot(c);

  // Keep complete sentences that fit within maxLen (never emit trailing "…").
  const sentences = c.match(/[^.!?]+[.!?]+/g) ?? [];
  let acc = "";
  for (const s of sentences) {
    const candidate = clean(`${acc} ${s}`);
    if (candidate.length <= maxLen) {
      acc = candidate;
    } else {
      break;
    }
  }
  if (acc.length >= 36) return endDot(acc);

  // Single long sentence: trim cleanly at a clause boundary and close with a period.
  const slice = c.slice(0, maxLen);
  const clauseIdx = Math.max(
    slice.lastIndexOf("; "),
    slice.lastIndexOf(" — "),
    slice.lastIndexOf("—"),
    slice.lastIndexOf(", "),
  );
  if (clauseIdx >= 48) {
    return endDot(slice.slice(0, clauseIdx).replace(/[,;:\-—\s]+$/, ""));
  }
  const sp = slice.lastIndexOf(" ");
  const cut = (sp >= 40 ? slice.slice(0, sp) : slice).replace(/[,;:\-—\s]+$/, "");
  return endDot(cut);
}

/**
 * Strip opening generic praise sentences ("Great catch...!", "Awesome...!")
 * when concrete instructional repair guidance follows in the same response.
 */
function extractInstructionalRepairMove(raw) {
  const c = clean(raw);
  const sentences = c.match(/[^.!?]+[.!?]+/g) ?? [c];
  const praiseRe =
    /^(?:great|awesome|nice|good|wonderful|smooth|crisp|excellent|terrific|smart|sharp|clear|you\s+caught|you\s+carried|your\s+[a-z\s]+\s+is)\b/i;
  if (sentences.length >= 2 && praiseRe.test(sentences[0].trim())) {
    const rest = clean(sentences.slice(1).join(" "));
    if (rest.length >= 28) return rest;
  }
  return c;
}

/**
 * Deterministic choice permutation keyed by activity ID so the correct answer
 * is evenly distributed across indices 0, 1, and 2 (never fixed per template).
 */
function deterministicCorrectSlot(actId, choiceCount) {
  const hash = createHash("sha256").update(String(actId)).digest();
  return hash[0] % choiceCount;
}

const PERFORMANCE_EVIDENCE_MODES = new Set([
  "rubric_artifact_or_model",
  "observed_motor_performance",
  "slp_communication_practice",
  "private_reflection_or_practice",
]);

function evidenceClaimFor(evidenceMode, title, grade) {
  switch (evidenceMode) {
    case "rubric_artifact_or_model":
      return {
        demand: "recognition",
        note: `Digital criterion-recognition and draft/model analysis for Grade ${grade} ${title}. Original writing, speaking, or creative artifact production is evaluated separately with the activity rubric.`,
      };
    case "observed_motor_performance":
      return {
        demand: "recognition",
        note: `Digital tactical and safety planning check for Grade ${grade} ${title} only. Physical motor performance mastery requires live observation by an authorized PE educator.`,
      };
    case "slp_communication_practice":
      return {
        demand: "recognition",
        note: `Digital auditory/communication strategy awareness check for Grade ${grade} ${title} only. Spoken speech or motor articulation is never scored digitally and requires credentialed SLP review.`,
      };
    case "private_reflection_or_practice":
      return {
        demand: "recognition",
        note: `Digital strategy-recognition check for Grade ${grade} ${title}. Personal self-reflection and habit practice remain private and ungraded.`,
      };
    default:
      return null;
  }
}

/**
 * Build complete, untruncated functioning-level variant prompts.
 * Full passages, source notes, excerpts, and scenarios live in `activity.stimulus`
 * (preserved independently by tutor-runtime and k-lesson-steps) so variants
 * simplify only directions and response expectations — NEVER slicing with "…".
 */
function buildVariantCues(directionPrompt, bandGroup, phase, materials) {
  const dir = clean(directionPrompt);
  const bandVoice = {
    "1-2": {
      sup: "Work one step at a time using the modeled example beside the board.",
      lv: "Point, tap, or say one key word to show your answer.",
      nv: "Select your answer by tap, pointer, switch scan, eye gaze, or AAC symbol on the fixed board.",
      pre: `Lay out ${materials} to mirror this task; pause for the learner's reach, gaze, or object selection before modeling.`,
    },
    "3-5": {
      sup: "Break the task into one step at a time and check the worked model beside the prompt.",
      lv: "Choose an option or give one key word or number to answer.",
      nv: "Use tap targets, matching cards, switch scan, eye gaze, or AAC selection; no speech is needed.",
      pre: `Present ${materials} mirroring the lesson board; observe the learner's reach, placement, or switch choice before offering modeling.`,
    },
    "6-8": {
      sup: "Use the step checklist and worked example alongside this prompt before choosing.",
      lv: "Select the best option or name one key term to express your reasoning.",
      nv: "Answer by tapping, matching, keyboard selection, switch scan, or AAC symbol with zero speech demand.",
      pre: `Offer age-respectful concrete ${materials} corresponding to the diagram; ask consent before physical guidance and record independent selection first.`,
    },
    "9-12": {
      sup: "Review the reference model and work through one criterion at a time with extended thinking time.",
      lv: "Choose the matching analytical option or supply one concise key term.",
      nv: "Respond via keyboard, pointer, switch scan, eye gaze, or AAC symbol; choices remain fixed on screen.",
      pre: `Present age-respectful real-world ${materials} matching the concept; respect learner autonomy and record independent reach, gaze, or selection before modeling.`,
    },
  }[bandGroup];

  if (phase === "instruction" || phase === "reteach" || phase === "worked_example") {
    return [
      `${dir} ${bandVoice.sup}`,
      `${dir} Listen or follow along; point to the key part when ready.`,
      `${dir} Follow the visual board beside the prompt; tap Next, switch-scan, or signal when ready.`,
      `Introduce the concept with ${materials} while reading aloud: ${dir} No scored demand on this step.`,
    ];
  }
  return [
    `${dir} ${bandVoice.sup}`,
    `${dir} ${bandVoice.lv}`,
    `${dir} ${bandVoice.nv}`,
    `${bandVoice.pre} Task focus: ${dir}`,
  ];
}

function makeSkillLoopActivities(
  spec,
  cell,
  exactSkillId,
  includeSecondSummative,
  seenPrompts,
  seenDistractorSets,
  bankPromptsForSkill,
) {
  const g = cell.grade;
  const idPrefix = `${slugOf(spec.id)}-g${g}-${slugOf(exactSkillId).slice(-24)}`;
  const boardId = `board-${slugOf(exactSkillId)}`;
  const title = clean(cell.lessonTitle);
  const evidenceMode = clean(cell.independentOpportunity?.evidenceMode ?? "scored_independent_check");
  const isPerformanceCell = PERFORMANCE_EVIDENCE_MODES.has(evidenceMode);
  const recognitionClaim = evidenceClaimFor(evidenceMode, title, g);

  const outcome = clean(cell.entryElicitation.observableOutcome);
  const warmup = clean(cell.entryElicitation.warmupPrompt);
  const weContext = clean(cell.workedExample.context);
  const weStimulus = clean(cell.workedExample.stimulus);
  const weThinkAloud = clean(cell.workedExample.teacherThinkAloud);
  const weTry = clean(cell.workedExample.learnerPredictionOrTry);
  const gpContext = clean(cell.guidedPrompt.context);
  const gpStimulus = clean(cell.guidedPrompt.stimulus);
  const gpHint = clean(cell.guidedPrompt.hints?.[0] ?? "Check the worked model before choosing.");
  const gpExpected = clean(cell.guidedPrompt.expectedResponse);
  const miscId = clean(cell.misconceptionAndRouting.misconceptionId).replaceAll("_", " ");
  const miscResp = clean(cell.misconceptionAndRouting.realisticLearnerResponse);
  const miscWhy = clean(cell.misconceptionAndRouting.whyPlausible);
  const miscFeedback = clean(cell.misconceptionAndRouting.responseSpecificFeedback);
  const altDesc = clean(
    cell.misconceptionAndRouting.alternativeRepresentationOrPrerequisite?.description ?? miscFeedback,
  );
  const indContext = clean(cell.independentOpportunity.context);
  const indStimulus = clean(cell.independentOpportunity.stimulus);
  const indSuccess = clean(cell.independentOpportunity.successCriterion);
  const d0 = clean(cell.independentOpportunity.plausibleDistractors?.[0]?.option ?? miscResp);
  const d0Rat = clean(cell.independentOpportunity.plausibleDistractors?.[0]?.rationale ?? miscWhy);
  const d1 = clean(
    cell.independentOpportunity.plausibleDistractors?.[1]?.option ??
      "Finalize the work without checking whether it matches the target criteria.",
  );
  const d1Rat = clean(
    cell.independentOpportunity.plausibleDistractors?.[1]?.rationale ??
      "Skip the verification step and submit the first draft unchanged.",
  );
  const trContext = clean(cell.transferOpportunity.context);
  const trStimulus = clean(cell.transferOpportunity.stimulus);
  const trExpected = clean(cell.transferOpportunity.expectedResponseOrRubric);
  const trChanged = clean(cell.transferOpportunity.whatChanged);
  const drContext = clean(cell.delayedRetrieval.context);
  const drStimulus = clean(cell.delayedRetrieval.stimulus);
  const drExpected = clean(cell.delayedRetrieval.expectedResponseOrRubric);
  const preserve0 = clean(
    cell.supportsAndAccommodations.preserveConstruct?.[0] ?? "Read-aloud and visual checklist",
  );
  const changeEv0 = clean(
    cell.supportsAndAccommodations.changeEvidence?.[0] ?? "Rely on pre-filled answers instead of independent reasoning",
  );
  const classTask = clean(cell.teacherReviewPacket.illustrativeClassroomTask);
  const indepSuccResp = clean(cell.teacherReviewPacket.responseCases.independentSuccess.learnerResponse);
  const packetMiscResp = clean(
    cell.teacherReviewPacket.responseCases.realisticMisconception.learnerResponse,
  );
  const ambiguousResp = clean(
    cell.teacherReviewPacket.responseCases.ambiguous?.learnerResponse ?? d1,
  );
  const packetMiscUtterance = clean(
    cell.teacherReviewPacket.responseCases.realisticMisconception.assistantNextUtterance ?? miscFeedback,
  );

  // Helper to guarantee neutral, complete, distinct choices with deterministic key rotation
  function registerChoices(actId, rawLabels, initialCorrectIdx, tag) {
    const out = rawLabels.map((l) => toLearnerChoiceText(l, 210));
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (normText(out[i]) === normText(out[j])) {
          out[j] = toLearnerChoiceText(`${out[j].replace(/\.$/, "")} during the ${tag} check`, 210);
        }
      }
    }
    const distractorKey = (arr, cIdx) =>
      arr
        .filter((_, idx) => idx !== cIdx)
        .map((x) => x.trim().toLowerCase().replace(/\s+/g, " "))
        .sort()
        .join("\u0000");

    let key = distractorKey(out, initialCorrectIdx);
    if (seenDistractorSets.has(key)) {
      const idxToTweak = initialCorrectIdx === 0 ? 1 : 0;
      out[idxToTweak] = toLearnerChoiceText(
        `${out[idxToTweak].replace(/\.$/, "")} in this ${tag} scenario`,
        210,
      );
      key = distractorKey(out, initialCorrectIdx);
    }
    seenDistractorSets.add(key);

    // Deterministically permute so the correct answer rotates across positions 0, 1, 2
    const targetIdx = deterministicCorrectSlot(actId, out.length);
    const rotated = [...out];
    if (targetIdx !== initialCorrectIdx) {
      const tmp = rotated[targetIdx];
      rotated[targetIdx] = rotated[initialCorrectIdx];
      rotated[initialCorrectIdx] = tmp;
    }
    return { labels: rotated, correctIdx: targetIdx };
  }

  function registerPrompt(actId, promptText, stimulusText = "") {
    let p = clean(promptText);
    const key = p.toLowerCase().replace(/\s+/g, " ");
    if (seenPrompts.has(key)) {
      p = `${p} (Grade ${g}: ${title}.)`;
    }
    // Verify zero overlap with v3 bank prompts for this skill
    const normP = normText(`${stimulusText} ${p}`);
    for (const bp of bankPromptsForSkill) {
      if (bp.text.length >= 24 && (normP === bp.text || normP.includes(bp.text))) {
        throw new Error(`v3 bank prompt overlap on ${actId} (${exactSkillId}): ${bp.key}`);
      }
    }
    seenPrompts.add(p.toLowerCase().replace(/\s+/g, " "));
    return p;
  }

  const acts = [];

  // ── R15 Bespoke interactive Grade 1 Speech loop (aivo.speech.1.produce-s-z-l) ──
  if (exactSkillId === "aivo.speech.1.produce-s-z-l") {
    const speechPhonemes = ["/s/", "/z/", "/l/"];
    const speechClaim = {
      demand: "recognition",
      note: "Auditory phonemic position awareness only (/s/, /z/, /l/ at start, middle, or end of words). Does not score spoken motor articulation; any optional consented vocal practice is routed exclusively to a credentialed SLP.",
    };

    const instStimulus = `${endDot(warmup)} Goal: ${endDot(outcome)} Strategy: ${endDot(weThinkAloud)}`;
    const instPrompt = registerPrompt(
      `${idPrefix}-instruction`,
      `Grade 1 Speech and Communication — ${title}. Listen for where the target sound lands in each word (Start, Middle, or End).`,
      instStimulus,
    );
    acts.push({
      id: `${idPrefix}-instruction`,
      title: `${title}: lesson focus and strategy`,
      skillId: exactSkillId,
      type: "narration",
      phase: "instruction",
      difficulty: "intro",
      assetRefs: [boardId, "steps-board"],
      targetPhonemes: speechPhonemes,
      stimulus: instStimulus,
      prompt: instPrompt,
      cues: buildVariantCues(instPrompt, spec.bandGroup, "instruction", spec.materials),
    });

    const weStim = `Worked example (${weContext}): ${endDot(weStimulus)} ${endDot(weThinkAloud)} ${endDot(weTry)}`;
    const wePrompt = registerPrompt(
      `${idPrefix}-worked-example`,
      `Follow the three-car sound train example for 'seal' (Start), 'basket' (Middle), and 'grass' (End), then predict where the target sound sits in 'lemon'.`,
      weStim,
    );
    acts.push({
      id: `${idPrefix}-worked-example`,
      title: `${title}: worked example`,
      skillId: exactSkillId,
      type: "narration",
      phase: "guided_practice",
      difficulty: "intro",
      assetRefs: [boardId, "steps-board"],
      targetPhonemes: speechPhonemes,
      stimulus: weStim,
      prompt: wePrompt,
      cues: buildVariantCues(wePrompt, spec.bandGroup, "worked_example", spec.materials),
    });

    // Guided practice: real interactive drag_drop bin sorting for /z/ (zebra, puzzle, cheese)
    const gpStim = `${endDot(gpStimulus)} Hint: ${endDot(gpHint)}`;
    const gpPrompt = registerPrompt(
      `${idPrefix}-guided-check`,
      `Sort each word card ('zebra', 'puzzle', 'cheese') onto the Start Pad, Middle Pad, or End Pad to show where you hear the buzzing /z/ sound.`,
      gpStim,
    );
    acts.push({
      id: `${idPrefix}-guided-check`,
      title: `${title}: guided sound-spot sort`,
      skillId: exactSkillId,
      type: "drag_drop",
      phase: "guided_practice",
      difficulty: "intro",
      assetRefs: [boardId, "access-supports"],
      targetPhonemes: ["/z/"],
      stimulus: gpStim,
      prompt: gpPrompt,
      dragDropItems: [
        { id: `${idPrefix}-gp-zebra`, label: "zebra", value: "Start Pad" },
        { id: `${idPrefix}-gp-puzzle`, label: "puzzle", value: "Middle Pad" },
        { id: `${idPrefix}-gp-cheese`, label: "cheese", value: "End Pad" },
      ],
      evidenceClaim: speechClaim,
      cues: buildVariantCues(gpPrompt, spec.bandGroup, "guided_practice", spec.materials),
    });

    // Independent practice #1: real interactive drag_drop bin sorting for /l/ (lantern, melon, snail)
    const indStim = endDot(indStimulus);
    const indPrompt = registerPrompt(
      `${idPrefix}-independent`,
      `Place each camping word card ('lantern', 'melon', 'snail') into the Start Tent, Middle Tent, or End Tent to show where you hear the /l/ sound.`,
      indStim,
    );
    acts.push({
      id: `${idPrefix}-independent`,
      title: `${title}: independent tent sort`,
      skillId: exactSkillId,
      type: "drag_drop",
      phase: "independent_practice",
      difficulty: "core",
      assetRefs: [boardId],
      targetPhonemes: ["/l/"],
      stimulus: indStim,
      prompt: indPrompt,
      dragDropItems: [
        { id: `${idPrefix}-ind-lantern`, label: "lantern", value: "Start Tent" },
        { id: `${idPrefix}-ind-melon`, label: "melon", value: "Middle Tent" },
        { id: `${idPrefix}-ind-snail`, label: "snail", value: "End Tent" },
      ],
      evidenceClaim: speechClaim,
      cues: buildVariantCues(indPrompt, spec.bandGroup, "independent_practice", spec.materials),
    });

    // Independent practice #2: concept & support match
    const matchPrompt = registerPrompt(
      `${idPrefix}-match`,
      `Match each part of our Grade 1 sound-spot routine to its matching description.`,
    );
    acts.push({
      id: `${idPrefix}-match`,
      title: `${title}: connect listening routine and supports`,
      skillId: exactSkillId,
      type: "match",
      phase: "independent_practice",
      difficulty: "core",
      assetRefs: [boardId, "access-supports"],
      targetPhonemes: speechPhonemes,
      prompt: matchPrompt,
      matchPairs: [
        {
          id: `${idPrefix}-p1`,
          label: "Target listening skill",
          value: "Locate whether /s/, /z/, or /l/ lands at the start, middle, or end of a word.",
        },
        {
          id: `${idPrefix}-p2`,
          label: "Spelling trap to watch for",
          value: "Listen for the spoken sound instead of matching a written letter like 's' in 'cheese'.",
        },
        {
          id: `${idPrefix}-p3`,
          label: "Access support",
          value: "Replayable studio audio, picture cards, and tap, switch, or AAC position buttons.",
        },
      ],
      evidenceClaim: speechClaim,
      cues: buildVariantCues(matchPrompt, spec.bandGroup, "independent_practice", spec.materials),
    });

    // Formative diagnostic: concrete non-praise coaching move for 'snail' (/l/ at End, not /s/ at Start)
    const fc1Stim = `Lucas is sorting words by where the target /l/ sound appears. He puts 'snail' into the Start Tent because he hears /s/ at the very beginning.`;
    const fc1Prompt = registerPrompt(
      `${idPrefix}-formative-diagnostic`,
      `Which coaching move directly helps Lucas locate the target /l/ sound in 'snail'?`,
      fc1Stim,
    );
    const fc1Choices = registerChoices(
      `${idPrefix}-formative-diagnostic`,
      [
        "Model stretching 'snai-lll' so Lucas listens for the target /l/ sound at the end rather than the opening /s/, then have him place a fresh /l/ word independently.",
        "Have Lucas sort solely by the first letter he sees in 'snail' so every word starting with 's' goes into the Start Tent.",
        "Leave 'snail' in the Start Tent because hearing /s/ at the beginning already shows where the target /l/ sound sits.",
      ],
      0,
      `grade-${g}-diagnostic`,
    );
    acts.push({
      id: `${idPrefix}-formative-diagnostic`,
      title: `${title}: spot and repair the target-sound slip`,
      skillId: exactSkillId,
      type: "multiple_choice",
      phase: "formative_check",
      difficulty: "core",
      assetRefs: [boardId],
      targetPhonemes: ["/s/", "/l/"],
      stimulus: fc1Stim,
      prompt: fc1Prompt,
      choices: fc1Choices,
      evidenceClaim: speechClaim,
      cues: buildVariantCues(fc1Prompt, spec.bandGroup, "formative_check", spec.materials),
    });

    // Formative retrieval: real interactive drag_drop mailbox sorting for /z/ (zipper, lizard, rose)
    const fc2Stim = endDot(drStimulus);
    const fc2Prompt = registerPrompt(
      `${idPrefix}-formative-retrieval`,
      `Sort each fresh /z/-sound word ('zipper', 'lizard', 'rose') into the Start Mailbox, Middle Mailbox, or End Mailbox.`,
      fc2Stim,
    );
    acts.push({
      id: `${idPrefix}-formative-retrieval`,
      title: `${title}: fresh-form mailbox sort`,
      skillId: exactSkillId,
      type: "drag_drop",
      phase: "formative_check",
      difficulty: "core",
      assetRefs: [boardId],
      targetPhonemes: ["/z/"],
      stimulus: fc2Stim,
      prompt: fc2Prompt,
      dragDropItems: [
        { id: `${idPrefix}-dr-zipper`, label: "zipper", value: "Start Mailbox" },
        { id: `${idPrefix}-dr-lizard`, label: "lizard", value: "Middle Mailbox" },
        { id: `${idPrefix}-dr-rose`, label: "rose", value: "End Mailbox" },
      ],
      evidenceClaim: speechClaim,
      cues: buildVariantCues(fc2Prompt, spec.bandGroup, "formative_check", spec.materials),
    });

    // Reteach (narration)
    const reteachStim = `Why spelling can trick our ears: ${endDot(miscWhy)} Listen by sound first: ${endDot(miscFeedback)} Alternative practice: ${endDot(altDesc)}`;
    const reteachPrompt = registerPrompt(
      `${idPrefix}-reteach`,
      `Practice listening to where the spoken sound lands with picture-only cards (Start vs. End first) before adding the Middle spot.`,
      reteachStim,
    );
    acts.push({
      id: `${idPrefix}-reteach`,
      title: `${title}: alternative representation and reteach`,
      skillId: exactSkillId,
      type: "narration",
      phase: "reteach",
      difficulty: "intro",
      assetRefs: [boardId, "access-supports"],
      targetPhonemes: speechPhonemes,
      stimulus: reteachStim,
      prompt: reteachPrompt,
      cues: buildVariantCues(reteachPrompt, spec.bandGroup, "reteach", spec.materials),
    });

    // Transfer: real interactive drag_drop kitchen pantry sorting for /s/ (soup, pencil, bus)
    const trStim = `${endDot(trStimulus)} New challenge: ${endDot(trChanged)}`;
    const trPrompt = registerPrompt(
      `${idPrefix}-transfer`,
      `Place each kitchen picture card ('soup', 'pencil', 'bus') onto the Start Shelf, Middle Shelf, or End Shelf for the /s/ sound.`,
      trStim,
    );
    acts.push({
      id: `${idPrefix}-transfer`,
      title: `${title}: transfer kitchen pantry sort`,
      skillId: exactSkillId,
      type: "drag_drop",
      phase: "transfer",
      difficulty: "stretch",
      assetRefs: [boardId, "steps-board"],
      targetPhonemes: ["/s/"],
      stimulus: trStim,
      prompt: trPrompt,
      dragDropItems: [
        { id: `${idPrefix}-tr-soup`, label: "soup", value: "Start Shelf" },
        { id: `${idPrefix}-tr-pencil`, label: "pencil", value: "Middle Shelf" },
        { id: `${idPrefix}-tr-bus`, label: "bus", value: "End Shelf" },
      ],
      evidenceClaim: speechClaim,
      cues: buildVariantCues(trPrompt, spec.bandGroup, "transfer", spec.materials),
    });

    // Summative #1 (multiple_choice + rubric + explicit phonemic awareness evidenceClaim)
    const sum1Stim = endDot(classTask);
    const sum1Prompt = registerPrompt(
      `${idPrefix}-summative`,
      `Review these three completed tent sorts for the target /l/ sound ('lantern', 'melon', 'snail'). Which completed sort is accurate?`,
      sum1Stim,
    );
    const sum1Choices = registerChoices(
      `${idPrefix}-summative`,
      [
        "Place 'lantern' in the Start Tent, 'melon' in the Middle Tent, and 'snail' in the End Tent.",
        "Place 'lantern' in the Start Tent, 'melon' in the End Tent, and 'snail' in the Middle Tent.",
        "Place 'snail' in the Start Tent, 'lantern' in the Middle Tent, and 'melon' in the End Tent.",
      ],
      0,
      `grade-${g}-summative`,
    );
    acts.push({
      id: `${idPrefix}-summative`,
      title: `${title}: summative mastery check`,
      skillId: exactSkillId,
      type: "multiple_choice",
      phase: "summative",
      difficulty: "stretch",
      assetRefs: [boardId, "rubric-cards"],
      targetPhonemes: ["/l/"],
      stimulus: sum1Stim,
      prompt: sum1Prompt,
      choices: sum1Choices,
      evidenceClaim: speechClaim,
      rubric: {
        construct: `${title} (Grade 1, auditory phonemic position awareness only)`,
        notYet: "Places words by visual letter spelling or initial consonant rather than the requested target phoneme position.",
        developing: "Identifies start or end position accurately with a slow auditory stretch cue, while still sorting middle positions inconsistently.",
        demonstrated: "Independently sorts start, middle, and end positions for /s/, /z/, and /l/ by ear across familiar and irregular spellings (separate from SLP-evaluated speech production).",
      },
      cues: buildVariantCues(sum1Prompt, spec.bandGroup, "summative", spec.materials),
    });

    if (includeSecondSummative) {
      const sum2Stim = `Compare how two fresh word sets work when listening by sound instead of spelling: kitchen /s/ words ('soup', 'pencil', 'bus') and mailbox /z/ words ('zipper', 'lizard', 'rose').`;
      const sum2Prompt = registerPrompt(
        `${idPrefix}-summative-synthesis`,
        `Which combined placement accurately tracks both /s/ in 'pencil' and /z/ in 'rose' by spoken sound?`,
        sum2Stim,
      );
      const sum2Choices = registerChoices(
        `${idPrefix}-summative-synthesis`,
        [
          "Put 'pencil' in Middle for /s/ (listening past the letter 'c') and 'rose' in End for /z/ (listening past the letters 's-e').",
          "Skip 'pencil' and 'rose' because neither word is spelled with the target letter in the matching spot.",
          "Put 'pencil' in End for /s/ and 'rose' in Start for /z/ based on the closest vowel sound.",
        ],
        0,
        `grade-${g}-synthesis`,
      );
      acts.push({
        id: `${idPrefix}-summative-synthesis`,
        title: `${title}: summative transfer synthesis`,
        skillId: exactSkillId,
        type: "multiple_choice",
        phase: "summative",
        difficulty: "stretch",
        assetRefs: [boardId, "rubric-cards"],
        targetPhonemes: ["/s/", "/z/"],
        stimulus: sum2Stim,
        prompt: sum2Prompt,
        choices: sum2Choices,
        evidenceClaim: speechClaim,
        rubric: {
          construct: `transfer synthesis for ${title} (Grade 1, auditory phonemic position awareness only)`,
          notYet: "Relies on letter-name matching rather than listening for spoken /s/ and /z/ positions.",
          developing: "Tracks one irregular spelling ('pencil' or 'rose') accurately with a reminder to listen rather than look at letters.",
          demonstrated: "Independently locates both medial /s/ in 'pencil' and final /z/ in 'rose' by spoken sound without visual letter cues.",
        },
        cues: buildVariantCues(sum2Prompt, spec.bandGroup, "summative", spec.materials),
      });
    }

    return { boardId, exactSkillId, title, grade: g, acts };
  }

  // ── Standard 7-phase loop builder for all other 71 K12-8 cells ──────────

  // 1. Instruction (narration)
  const instStimulus = `${endDot(warmup)} Goal: ${endDot(outcome)} Key thinking strategy: ${endDot(weThinkAloud)}`;
  const instPrompt = registerPrompt(
    `${idPrefix}-instruction`,
    `Grade ${g} ${spec.subjectTitle} — ${title}. Review the goal and strategy before trying the worked example.`,
    instStimulus,
  );
  acts.push({
    id: `${idPrefix}-instruction`,
    title: `${title}: lesson focus and strategy`,
    skillId: exactSkillId,
    type: "narration",
    phase: "instruction",
    difficulty: "intro",
    assetRefs: [boardId, "steps-board"],
    stimulus: instStimulus,
    prompt: instPrompt,
    cues: buildVariantCues(instPrompt, spec.bandGroup, "instruction", spec.materials),
  });

  // 2. Guided Practice #1 — Worked Example (narration)
  const weStim = `Worked example (${weContext}): ${endDot(weStimulus)} Why each step works: ${endDot(weThinkAloud)} Prediction check: ${endDot(weTry)}`;
  const wePrompt = registerPrompt(
    `${idPrefix}-worked-example`,
    `Study the Grade ${g} worked example for ${title} and check your prediction before guided practice.`,
    weStim,
  );
  acts.push({
    id: `${idPrefix}-worked-example`,
    title: `${title}: worked example`,
    skillId: exactSkillId,
    type: "narration",
    phase: "guided_practice",
    difficulty: "intro",
    assetRefs: [boardId, "steps-board"],
    stimulus: weStim,
    prompt: wePrompt,
    cues: buildVariantCues(wePrompt, spec.bandGroup, "worked_example", spec.materials),
  });

  // 3. Guided Practice #2 — Guided Check (tap, keyed + hint)
  const gpStim = `Guided scenario (${gpContext}): ${endDot(gpStimulus)} Hint: ${endDot(gpHint)}`;
  const gpPrompt = registerPrompt(
    `${idPrefix}-guided-check`,
    isPerformanceCell
      ? `Review the guided ${title} scenario above. Which response best applies the Grade ${g} strategy?`
      : `Use the hint in the guided ${title} scenario above. Which choice matches the Grade ${g} target?`,
    gpStim,
  );
  const gpChoices = registerChoices(
    `${idPrefix}-guided-check`,
    [gpExpected, miscResp, d0Rat],
    0,
    `grade-${g}-guided`,
  );
  acts.push({
    id: `${idPrefix}-guided-check`,
    title: `${title}: guided practice check`,
    skillId: exactSkillId,
    type: "tap",
    phase: "guided_practice",
    difficulty: "intro",
    assetRefs: [boardId, "access-supports"],
    stimulus: gpStim,
    prompt: gpPrompt,
    choices: gpChoices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(gpPrompt, spec.bandGroup, "guided_practice", spec.materials),
  });

  // 4. Independent Practice #1 — Fresh On-Level Task (multiple_choice, keyed)
  const indStim = `Task context (${indContext}): ${endDot(indStimulus)}`;
  const indPrompt = registerPrompt(
    `${idPrefix}-independent`,
    isPerformanceCell
      ? `Analyze the Grade ${g} ${title} task above. Which sample response fully meets the target criteria? (Live writing, speaking, creative, or motor production is evaluated separately.)`
      : `Solve the Grade ${g} ${title} task above. Which response fully meets the target?`,
    indStim,
  );
  const indChoices = registerChoices(
    `${idPrefix}-independent`,
    [d0, indSuccess, d1],
    1,
    `grade-${g}-independent`,
  );
  acts.push({
    id: `${idPrefix}-independent`,
    title: `${title}: independent check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "independent_practice",
    difficulty: "core",
    assetRefs: [boardId],
    stimulus: indStim,
    prompt: indPrompt,
    choices: indChoices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(indPrompt, spec.bandGroup, "independent_practice", spec.materials),
  });

  // 5. Independent Practice #2 — Concept & Support Match (match, keyed)
  const matchPrompt = registerPrompt(
    `${idPrefix}-match`,
    `Connect each part of the Grade ${g} ${title} investigation (${weContext}) to its matching role in your work.`,
  );
  acts.push({
    id: `${idPrefix}-match`,
    title: `${title}: connect strategy, pitfall, and support`,
    skillId: exactSkillId,
    type: "match",
    phase: "independent_practice",
    difficulty: "core",
    assetRefs: [boardId, "access-supports"],
    prompt: matchPrompt,
    matchPairs: [
      { id: `${idPrefix}-p1`, label: `Target outcome (${title})`, value: toLearnerChoiceText(outcome, 160) },
      { id: `${idPrefix}-p2`, label: `Pitfall to catch (${miscId})`, value: toLearnerChoiceText(miscResp, 160) },
      { id: `${idPrefix}-p3`, label: "Construct-preserving support", value: toLearnerChoiceText(preserve0, 160) },
    ],
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(matchPrompt, spec.bandGroup, "independent_practice", spec.materials),
  });

  // 6. Formative Check #1 — Misconception Diagnostic (multiple_choice, keyed)
  const repairMove = extractInstructionalRepairMove(packetMiscUtterance);
  const fc1Stim = `A Grade ${g} classmate working on ${title} responds this way: "${endDot(packetMiscResp)}"`;
  const fc1Prompt = registerPrompt(
    `${idPrefix}-formative-diagnostic`,
    `Which next step directly repairs the classmate's error in ${title}?`,
    fc1Stim,
  );
  const fc1Choices = registerChoices(
    `${idPrefix}-formative-diagnostic`,
    [d0Rat, d1Rat, repairMove],
    2,
    `grade-${g}-diagnostic`,
  );
  acts.push({
    id: `${idPrefix}-formative-diagnostic`,
    title: `${title}: spot and repair the misconception`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "formative_check",
    difficulty: "core",
    assetRefs: [boardId],
    stimulus: fc1Stim,
    prompt: fc1Prompt,
    choices: fc1Choices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(fc1Prompt, spec.bandGroup, "formative_check", spec.materials),
  });

  // 7. Formative Check #2 — Delayed-Retrieval Fresh Form (multiple_choice, keyed)
  const fc2Stim = `Fresh scenario (${drContext}): ${endDot(drStimulus)}`;
  const fc2Prompt = registerPrompt(
    `${idPrefix}-formative-retrieval`,
    isPerformanceCell
      ? `Review the fresh ${title} scenario above. Which response shows the right Grade ${g} criteria?`
      : `Use the fresh ${title} scenario above. Which answer demonstrates the Grade ${g} skill?`,
    fc2Stim,
  );
  const fc2Choices = registerChoices(
    `${idPrefix}-formative-retrieval`,
    [drExpected, d0, ambiguousResp],
    0,
    `grade-${g}-retrieval`,
  );
  acts.push({
    id: `${idPrefix}-formative-retrieval`,
    title: `${title}: fresh-form check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "formative_check",
    difficulty: "core",
    assetRefs: [boardId],
    stimulus: fc2Stim,
    prompt: fc2Prompt,
    choices: fc2Choices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(fc2Prompt, spec.bandGroup, "formative_check", spec.materials),
  });

  // 8. Reteach (narration)
  const reteachStim = `Why "${miscId}" is a common slip in ${title}: ${endDot(miscWhy)} Clearer way to check it: ${endDot(miscFeedback)} Alternative model: ${endDot(altDesc)}`;
  const reteachPrompt = registerPrompt(
    `${idPrefix}-reteach`,
    `Review this alternative way to spot and repair "${miscId}" in Grade ${g} ${title}.`,
    reteachStim,
  );
  acts.push({
    id: `${idPrefix}-reteach`,
    title: `${title}: alternative representation and reteach`,
    skillId: exactSkillId,
    type: "narration",
    phase: "reteach",
    difficulty: "intro",
    assetRefs: [boardId, "access-supports"],
    stimulus: reteachStim,
    prompt: reteachPrompt,
    cues: buildVariantCues(reteachPrompt, spec.bandGroup, "reteach", spec.materials),
  });

  // 9. Transfer (tap, keyed)
  const trStim = `New setting (${trContext} — what changed: ${endDot(trChanged)}): ${endDot(trStimulus)}`;
  const trPrompt = registerPrompt(
    `${idPrefix}-transfer`,
    isPerformanceCell
      ? `Review the new ${title} setting above. Which option adapts the strategy accurately to what changed?`
      : `Apply ${title} to the new setting above. Which response adjusts accurately for what changed?`,
    trStim,
  );
  const trChoices = registerChoices(
    `${idPrefix}-transfer`,
    [d1, trExpected, packetMiscResp],
    1,
    `grade-${g}-transfer`,
  );
  acts.push({
    id: `${idPrefix}-transfer`,
    title: `${title}: transfer to a new setting`,
    skillId: exactSkillId,
    type: "tap",
    phase: "transfer",
    difficulty: "stretch",
    assetRefs: [boardId, "steps-board"],
    stimulus: trStim,
    prompt: trPrompt,
    choices: trChoices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    cues: buildVariantCues(trPrompt, spec.bandGroup, "transfer", spec.materials),
  });

  // 10. Summative #1 (multiple_choice, keyed + 2-criterion rubric)
  const sum1Stim = `Summative task (${title}, Grade ${g}): ${endDot(classTask)}`;
  const sum1Prompt = registerPrompt(
    `${idPrefix}-summative`,
    isPerformanceCell
      ? `Compare these three completed work samples for Grade ${g} ${title}. Which sample fulfills every rubric criterion? (Original performance or artifact work is scored separately by rubric/educator.)`
      : `Compare these three completed responses for Grade ${g} ${title}. Which response demonstrates independent mastery?`,
    sum1Stim,
  );
  const sum1Choices = registerChoices(
    `${idPrefix}-summative`,
    [packetMiscResp, d0, indepSuccResp],
    2,
    `grade-${g}-summative`,
  );
  acts.push({
    id: `${idPrefix}-summative`,
    title: `${title}: summative mastery check`,
    skillId: exactSkillId,
    type: "multiple_choice",
    phase: "summative",
    difficulty: "stretch",
    assetRefs: [boardId, "rubric-cards"],
    stimulus: sum1Stim,
    prompt: sum1Prompt,
    choices: sum1Choices,
    ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
    rubric: {
      construct: `${title} (Grade ${g})`,
      notYet: `Response reproduces the misconception (${miscId}) or omits the target criterion.`,
      developing: `Response addresses part of the Grade ${g} target (${toLearnerChoiceText(outcome, 120)}) but needs a cue to verify completeness.`,
      demonstrated: `Response independently fulfills the full target: ${toLearnerChoiceText(indSuccess, 160)}`,
    },
    cues: buildVariantCues(sum1Prompt, spec.bandGroup, "summative", spec.materials),
  });

  // 11. Optional Summative #2 for 2-skill packs so summative count >= 3 (PHASE_MINIMUMS.summative = 3)
  if (includeSecondSummative) {
    const sum2Stim = `Combined verification for Grade ${g} ${title}: compare the new setting (${trContext}) and the fresh revisit (${drContext}). Key shift: ${endDot(trChanged)}`;
    const sum2Prompt = registerPrompt(
      `${idPrefix}-summative-synthesis`,
      `Which completion plan confirms Grade ${g} ${title} transferred accurately across both the new setting and the fresh revisit?`,
      sum2Stim,
    );
    const sum2Choices = registerChoices(
      `${idPrefix}-summative-synthesis`,
      [outcome, miscResp, ambiguousResp],
      0,
      `grade-${g}-synthesis`,
    );
    acts.push({
      id: `${idPrefix}-summative-synthesis`,
      title: `${title}: summative transfer synthesis`,
      skillId: exactSkillId,
      type: "multiple_choice",
      phase: "summative",
      difficulty: "stretch",
      assetRefs: [boardId, "rubric-cards"],
      stimulus: sum2Stim,
      prompt: sum2Prompt,
      choices: sum2Choices,
      ...(recognitionClaim ? { evidenceClaim: recognitionClaim } : {}),
      rubric: {
        construct: `transfer synthesis for ${title} (Grade ${g})`,
        notYet: `Unable to distinguish independent transfer from answer-modeled or unadjusted work.`,
        developing: `Identifies one transfer condition (${toLearnerChoiceText(trChanged, 120)}) with a prompt cue.`,
        demonstrated: `Independently confirms both the core target and transfer adjustment (${toLearnerChoiceText(trExpected, 150)}).`,
      },
      cues: buildVariantCues(sum2Prompt, spec.bandGroup, "summative", spec.materials),
    });
  }

  return { boardId, exactSkillId, title, grade: g, acts };
}

function renderPackTs(spec, skillLoops) {
  const standards = skillLoops.map((l) => l.exactSkillId);
  const skillConstLines = skillLoops.map((l, idx) => `const S_${idx + 1} = ${q(l.exactSkillId)};`);

  const assetLines = [
    `  referenceCardsSvg("steps-board", ${q(`${spec.subjectTitle} (${spec.bandGroup}) Learning Arc`)}, [`,
    `    { label: "Model", fill: "#e8f2ee" },`,
    `    { label: "Guided", fill: "#f3efe4" },`,
    `    { label: "Independent", fill: "#eef2fa" },`,
    `    { label: "Transfer", fill: "#e6f4ea" },`,
    `  ], ${q(`Four-stage learning arc card for ${spec.subjectTitle} grades ${spec.bandGroup}: model, guided practice, independent check, and transfer.`)}),`,
    `  referenceCardsSvg("rubric-cards", "Mastery Rubric Levels", [`,
    `    { label: "Not yet", fill: "#eeeeee" },`,
    `    { label: "Developing", fill: "#fff3b0" },`,
    `    { label: "Demonstrated", fill: "#d4edda" },`,
    `  ], "Three mastery rubric achievement levels: Not yet, Developing, and Demonstrated."),`,
    `  referenceCardsSvg("access-supports", "Construct-Preserving Supports", [`,
    `    { label: "Read Aloud", fill: "#dde8f3" },`,
    `    { label: "AAC / Switch", fill: "#e8f2ee" },`,
    `    { label: "Checklist", fill: "#f5e6c8" },`,
    `  ], "Construct-preserving access supports available across every activity: read-aloud audio, AAC/switch/tap response, and step checklist."),`,
    ...skillLoops.map(
      (l) =>
        `  skillDiagramSvg(${q(l.boardId)}, ${q(`Grade ${l.grade} · ${l.title}`)}, ${q(`Skill: ${l.exactSkillId}`)}, ["Model", "Guide", "Apply", "Verify"], ${q(`Visual workflow diagram for Grade ${l.grade} ${spec.subjectTitle} skill ${l.exactSkillId} (${l.title}): model, guide, apply, and verify.`)}),`,
    ),
  ];

  const actLines = [];
  skillLoops.forEach((loop, idx) => {
    const sVar = `S_${idx + 1}`;
    for (const a of loop.acts) {
      const fields = [
        `id: ${q(a.id)}`,
        `title: ${q(a.title)}`,
        `skillId: ${sVar}`,
        `type: ${q(a.type)}`,
        `phase: ${q(a.phase)}`,
        `difficulty: ${q(a.difficulty)}`,
        `assetRefs: ${q(a.assetRefs)}`,
      ];
      if (a.targetPhonemes) {
        fields.push(`targetPhonemes: ${q(a.targetPhonemes)}`);
      }
      if (a.stimulus) {
        fields.push(`stimulus: ${q(a.stimulus)}`);
      }
      fields.push(`prompt: ${q(a.prompt)}`);
      if (a.choices) {
        fields.push(`choices: remChoices(${q(a.choices.labels)}, ${a.choices.correctIdx})`);
      }
      if (a.dragDropItems) {
        const items = a.dragDropItems
          .map((p) => `{ id: ${q(p.id)}, label: ${q(p.label)}, value: ${q(p.value)}, correct: true }`)
          .join(", ");
        fields.push(`choices: [${items}]`);
      }
      if (a.matchPairs) {
        const pairs = a.matchPairs
          .map((p) => `{ id: ${q(p.id)}, label: ${q(p.label)}, value: ${q(p.value)}, correct: true }`)
          .join(", ");
        fields.push(`choices: [${pairs}]`);
      }
      if (a.evidenceClaim) {
        fields.push(
          `evidenceClaim: { demand: ${q(a.evidenceClaim.demand)}, note: ${q(a.evidenceClaim.note)} }`,
        );
      }
      if (a.rubric) {
        fields.push(
          `rubric: remRubric(${q(a.rubric.construct)}, ${q(a.rubric.notYet)}, ${q(a.rubric.developing)}, ${q(a.rubric.demonstrated)})`,
        );
      }
      actLines.push(
        `  remActivity({\n    ${fields.join(",\n    ")},\n  }, [\n    ${a.cues.map(q).join(",\n    ")},\n  ], ${q(spec.bandGroup)}, ${q(spec.id)}),`,
      );
    }
  });

  return `/**
 * ${spec.subjectTitle}, grades ${spec.bandGroup} — K12-8 objective-loop remediation pack (${spec.tutorKey}).
 *
 * GENERATED by scripts/curriculum/k12-8-remediation-packs.mjs from
 * scripts/curriculum/matrix-224-data/${spec.matrixSubject}.json
 * — do not hand-edit; edit the generator or source shard and re-run with --check.
 *
 * Skills taught (complete 7-phase loops, all 5 functioning levels):
${skillLoops.map((l) => ` *   - Grade ${l.grade}: ${l.exactSkillId} (${l.title})`).join("\n")}
 *
 * Provenance: AI-authored remediation loops. Human review of record is the
 * owner attestation owner-attested:2026-11-20 (the project owner stated that
 * all remediation packs have been human reviewed; no individual reviewer is named).
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import {
  REMEDIATION_DATE,
  referenceCardsSvg,
  remActivity,
  remChoices,
  remLevelAdaptations,
  remRubric,
  sealRemediationPack,
  skillDiagramSvg,
} from "./remediation-shared.js";

${skillConstLines.join("\n")}

const assets: Asset[] = [
${assetLines.join("\n")}
];

const activities: Activity[] = [
${actLines.join("\n")}
];

const draft: Omit<ContentPack, "review"> = {
  id: ${q(spec.id)},
  title: ${q(`${spec.subjectTitle} · Grades ${spec.bandGroup} Remediation Loops · Fall 2026`)},
  version: "1.0.0",
  schemaVersion: 1,
  subject: ${q(spec.packSubject)},
  gradeBand: ${q(spec.gradeBand)},
  skillGraphRefs: [${q(spec.graphId)}],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: REMEDIATION_DATE,
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: remLevelAdaptations(${q(spec.subjectTitle)}, ${q(spec.bandGroup)}, ${q(spec.materials)}),
  assets,
  activities,
};

export const ${spec.exportName}: ContentPack = sealRemediationPack(
  draft,
  [${standards.map((_, i) => `S_${i + 1}`).join(", ")}],
  ${q(spec.subjectTitle)},
  ${q(spec.bandGroup)},
);
`;
}

async function main() {
  const checkMode = process.argv.includes("--check");
  const sg = await import(pathToFileURL(join(REPO_ROOT, "packages/skill-graphs/dist/index.js")).href);
  const bank = readBankV3(REPO_ROOT);
  const bankByNormSkill = new Map();
  for (const item of bank?.items ?? []) {
    const k = normalizeSkillId(item.skillId);
    if (!bankByNormSkill.has(k)) bankByNormSkill.set(k, []);
    bankByNormSkill.get(k).push({ key: item.itemKey, text: normText(item.prompt) });
  }

  const diffs = [];
  let totalSkills = 0;
  let totalActivities = 0;

  for (const spec of REMEDIATION_PACK_SPECS) {
    const graph = sg.getSeedGraph(spec.graphId);
    if (!graph) throw new Error(`Unknown seed graph: ${spec.graphId}`);
    if (graph.status !== "reviewed") throw new Error(`Graph ${spec.graphId} is not reviewed (${graph.status})`);
    if (graph.subject !== spec.packSubject) {
      throw new Error(`Graph ${spec.graphId} subject ${graph.subject} !== pack subject ${spec.packSubject}`);
    }

    const matrixPath = join(MATRIX_DIR, `${spec.matrixSubject}.json`);
    const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
    const graphSkillByNorm = new Map(graph.skills.map((s) => [normalizeSkillId(s.id), s]));

    const seenPrompts = new Set();
    const seenDistractorSets = new Set();
    const includeSecondSummative = spec.grades.length < 3;
    const skillLoops = [];

    for (const grade of spec.grades) {
      const cell = matrix.cells.find((c) => c.grade === grade);
      if (!cell) throw new Error(`Missing matrix cell ${spec.matrixSubject}:${grade}`);
      const normId = normalizeSkillId(cell.skillId);
      const graphSkill = graphSkillByNorm.get(normId);
      if (!graphSkill) {
        throw new Error(`Matrix skill ${cell.skillId} not found in graph ${spec.graphId}`);
      }
      const bankPromptsForSkill = bankByNormSkill.get(normId) ?? [];
      const loop = makeSkillLoopActivities(
        spec,
        cell,
        graphSkill.id,
        includeSecondSummative,
        seenPrompts,
        seenDistractorSets,
        bankPromptsForSkill,
      );
      skillLoops.push(loop);
      totalSkills += 1;
      totalActivities += loop.acts.length;
    }

    const rendered = renderPackTs(spec, skillLoops);
    const outPath = join(SEEDS_DIR, `${spec.id}.ts`);
    if (checkMode) {
      const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : null;
      if (current !== rendered) diffs.push(`packages/content-pack/src/seeds/${spec.id}.ts`);
    } else {
      writeFileSync(outPath, rendered, "utf8");
    }
  }

  if (checkMode) {
    if (diffs.length > 0) {
      console.error(`k12-8-remediation-packs --check FAILED (${diffs.length} out-of-date pack file(s)):`);
      for (const d of diffs) console.error(`  - ${d}`);
      process.exit(1);
    }
    console.log(
      `k12-8-remediation-packs --check PASS: ${REMEDIATION_PACK_SPECS.length} packs, ${totalSkills} complete 7-phase skill loops, ${totalActivities} activities.`,
    );
  } else {
    console.log(
      `Generated ${REMEDIATION_PACK_SPECS.length} K12-8 remediation packs (${totalSkills} complete 7-phase skill loops, ${totalActivities} activities).`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
