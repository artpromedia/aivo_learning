#!/usr/bin/env node
/**
 * Compiles the 16 bespoke subject authoring shards under
 * `scripts/curriculum/matrix-224-data/<subject>.json` together with the live
 * repository work order (`docs/curriculum/k12-7/work-order.json` and
 * `docs/curriculum/k12-7/work-order/<subject>.json`) into the complete
 * 224-cell curriculum, assessment inventory, authoring lineage, 208
 * grade-neighbor comparisons, 224 teacher calibration review packets, and
 * 224 reproducible integration evidence cases under:
 *   `docs/curriculum/grade-level-teaching-2026-11/`
 *
 * Usage:
 *   node scripts/curriculum/build-224-matrix.mjs
 *   node scripts/curriculum/build-224-matrix.mjs --check
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_GRADES, CANONICAL_SUBJECTS } from "./validate-subject-authoring.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(__dirname, "matrix-224-data");
const OUT_DIR = path.join(REPO_ROOT, "docs/curriculum/grade-level-teaching-2026-11");
const CELLS_OUT_DIR = path.join(OUT_DIR, "cells");
const PACKETS_OUT_DIR = path.join(OUT_DIR, "review-packets");

const BASE_AUDIT_SHA = "f5f38e83f8e7eff35950f8ea088f9ed0c96948f7";

const REVIEW_RUBRIC_DIMENSIONS = [
  {
    id: "target_and_course_match",
    label: "Target and course match",
    question: "Does the task match the exact taught grade, objective descriptor, and assigned course/band scope?",
  },
  {
    id: "subject_accuracy",
    label: "Subject accuracy",
    question: "Are concepts, terminology, notation, answers, rubrics, and misconception explanations academically accurate?",
  },
  {
    id: "realism_of_task",
    label: "Realism of the task",
    question: "Does the served task reflect an authentic classroom/real-world task a qualified educator would assign?",
  },
  {
    id: "adequacy_of_model",
    label: "Adequacy of the model",
    question: "Does the worked example clearly show the skill with an actionable think-aloud without leaking independent answers?",
  },
  {
    id: "response_specific_feedback",
    label: "Response-specific feedback",
    question: "Does the assistant notice the specific misconception, give neutral response-specific feedback, and route access barriers or ambiguous responses separately?",
  },
  {
    id: "independent_demand",
    label: "Independent demand",
    question: "Does the independent/transfer task use a genuinely fresh stimulus at equivalent cognitive demand with scaffolds faded appropriately?",
  },
  {
    id: "appropriate_register_and_access",
    label: "Appropriate register and access",
    question: "Is the voice age-respectful and neurodiversity-affirming, with construct-preserving accessible alternatives (read-aloud, keyboard/AAC, tactile/visual alts)?",
  },
  {
    id: "validity_of_recorded_claim",
    label: "Validity of the recorded claim",
    question: "Does the recorded evidence type (scored check vs rubric artifact vs 4-state adult observation vs private reflection vs communication practice) stay strictly within valid evidentiary scope?",
  },
];

function sha256Hex(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

const CANDIDATE_BRANCH = "feat/grade-curriculum-224-matrix-and-assessment";

function gradeLabel(g) {
  if (g === "PreK") return "Pre-K";
  if (g === "K") return "K";
  return `Grade ${g}`;
}

function publishingMechanismFor(woRow, cell) {
  if (woRow?.forms?.scoredLesson) {
    return {
      mechanism: "scored-lesson/v1",
      registryPath: "packages/lesson-shell/src/scored-lessons/registry.ts",
      reviewKind: "scored_lesson_forms",
      artifactId: `${woRow.forms.scoredLesson.key}@v${woRow.forms.scoredLesson.version}`,
    };
  }
  if (cell.grade === "PreK") {
    return {
      mechanism: "observation_protocol_pack",
      registryPath: "services/learning-svc/src/services/content-review/registry.ts",
      reviewKind: "objective_teaching_pack",
      artifactId: woRow?.serving?.packs?.[0]?.id ?? `prek-observation-${cell.skillId}`,
    };
  }
  if (cell.skillId === "aivo.science.7.find-patterns-and-error") {
    return {
      mechanism: "objective_teaching_pack + companion concept_bundle (bundle.science.ecosystems.matter-energy)",
      registryPath: "services/learning-svc/src/services/concepts/science-ecosystems-bundle.ts",
      reviewKind: "concept_bundle",
      artifactId: woRow?.serving?.packs?.[0]?.id ?? "bundle.science.ecosystems.matter-energy",
    };
  }
  if (woRow?.serving?.packs?.length > 0) {
    return {
      mechanism: "objective_teaching_pack",
      registryPath: "services/learning-svc/src/services/content-review/registry.ts",
      reviewKind: "objective_teaching_pack",
      artifactId: woRow.serving.packs[0].id,
    };
  }
  return {
    mechanism: "scored-lesson/v1 or objective_teaching_pack (proposed draft awaiting qualification)",
    registryPath: "services/learning-svc/src/services/content-review/registry.ts",
    reviewKind: "scored_lesson_forms",
    artifactId: `proposed.${cell.skillId}`,
  };
}

function buildAssessmentFormInventory(subject, cell, woRow) {
  const pub = publishingMechanismFor(woRow, cell);
  const gSlug = cell.grade.toLowerCase();
  const baseRoot = `aivo.form.${subject}.${gSlug}`;
  const supports = {
    preserveConstruct: cell.supportsAndAccommodations.preserveConstruct,
    changeEvidence: cell.supportsAndAccommodations.changeEvidence,
    alternateMeasurementNeeded: cell.supportsAndAccommodations.alternateMeasurementNeeded,
  };
  const baseDisclosures = cell.workedExample.disclosureTokens;

  const forms = [
    {
      role: "worked_example",
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.worked_example.root`,
      variantId: `${cell.workedExample.formId}.v1`,
      context: cell.workedExample.context,
      stimulus: cell.workedExample.stimulus,
      mediaRef: cell.workedExample.mediaRef,
      allowedSupports: supports,
      answerRationaleOrRubric: cell.workedExample.teacherThinkAloud,
      plausibleDistractors: [],
      scoringExclusions: ["Worked example is instructional modeling only; never generates independent mastery evidence."],
      exposureExclusions: {
        disclosesTokens: baseDisclosures,
        excludedFromIndependentForms: [cell.independentOpportunity.formId, cell.transferOpportunity.formId, ...(cell.delayedRetrieval.applicable ? [cell.delayedRetrieval.formId] : [])],
      },
      equivalentNewForms: [`${cell.workedExample.formId}.parallel-v1`],
      publishingMechanism: pub,
    },
    {
      role: "guided_practice",
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.guided_practice.root`,
      variantId: `${cell.guidedPrompt.formId}.v1`,
      context: cell.guidedPrompt.context,
      stimulus: cell.guidedPrompt.stimulus,
      mediaRef: cell.guidedPrompt.mediaRef,
      allowedSupports: supports,
      answerRationaleOrRubric: `${cell.guidedPrompt.expectedResponse} — ${cell.guidedPrompt.successFeedback}`,
      plausibleDistractors: [
        {
          option: cell.misconceptionAndRouting.realisticLearnerResponse,
          misconceptionId: cell.misconceptionAndRouting.misconceptionId,
          rationale: cell.misconceptionAndRouting.whyPlausible,
        },
      ],
      scoringExclusions: ["Guided practice with hints or reteach never counts as first-exposure independent evidence."],
      exposureExclusions: {
        previouslyExposedForms: [cell.workedExample.formId],
        disclosesTokens: [],
        excludedIfReteachShown: [cell.guidedPrompt.formId],
      },
      equivalentNewForms: [`${cell.guidedPrompt.formId}.reteach-followup-v1`],
      publishingMechanism: pub,
    },
    {
      role: "independent_opportunity",
      evidenceMode: cell.independentOpportunity.evidenceMode,
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.independent.root`,
      variantId: `${cell.independentOpportunity.formId}.v1`,
      context: cell.independentOpportunity.context,
      stimulus: cell.independentOpportunity.stimulus,
      mediaRef: cell.independentOpportunity.mediaRef,
      allowedSupports: supports,
      answerRationaleOrRubric: cell.independentOpportunity.answerKeyOrRubric,
      successCriterion: cell.independentOpportunity.successCriterion,
      plausibleDistractors: cell.independentOpportunity.plausibleDistractors,
      recordingRules: cell.independentOpportunity.recordingRules,
      scoringExclusions: cell.independentOpportunity.scoringExclusions,
      exposureExclusions: {
        previouslyExposedForms: [cell.workedExample.formId, cell.guidedPrompt.formId],
        blockedIfDisclosureSeen: baseDisclosures,
      },
      equivalentNewForms: [`${cell.independentOpportunity.formId}.recheck-v1`],
      publishingMechanism: pub,
    },
    {
      role: "transfer",
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.transfer.root`,
      variantId: `${cell.transferOpportunity.formId}.v1`,
      context: cell.transferOpportunity.context,
      stimulus: cell.transferOpportunity.stimulus,
      mediaRef: cell.transferOpportunity.mediaRef,
      allowedSupports: supports,
      answerRationaleOrRubric: cell.transferOpportunity.expectedResponseOrRubric,
      whatChanged: cell.transferOpportunity.whatChanged,
      plausibleDistractors: [],
      scoringExclusions: ["Excluded if learner previously saw the exact transfer context or received a solution-giving prompt."],
      exposureExclusions: {
        previouslyExposedForms: [cell.workedExample.formId, cell.guidedPrompt.formId, cell.independentOpportunity.formId],
        blockedIfDisclosureSeen: baseDisclosures,
      },
      equivalentNewForms: [`${cell.transferOpportunity.formId}.alt-v1`],
      publishingMechanism: pub,
    },
  ];

  if (cell.delayedRetrieval.applicable) {
    forms.push({
      role: "delayed_retrieval",
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.delayed_retrieval.root`,
      variantId: `${cell.delayedRetrieval.formId}.v1`,
      context: cell.delayedRetrieval.context,
      stimulus: cell.delayedRetrieval.stimulus,
      mediaRef: cell.delayedRetrieval.mediaRef,
      allowedSupports: supports,
      answerRationaleOrRubric: cell.delayedRetrieval.expectedResponseOrRubric,
      rationale: cell.delayedRetrieval.rationale,
      plausibleDistractors: [],
      scoringExclusions: ["Must occur after a retention interval (minimum 7 days) on an unexposed stimulus; never counts as same-session check."],
      exposureExclusions: {
        previouslyExposedForms: [
          cell.workedExample.formId,
          cell.guidedPrompt.formId,
          cell.independentOpportunity.formId,
          cell.transferOpportunity.formId,
        ],
        blockedIfDisclosureSeen: baseDisclosures,
      },
      equivalentNewForms: [`${cell.delayedRetrieval.formId}.alt-v1`],
      publishingMechanism: pub,
    });
  } else {
    forms.push({
      role: "delayed_retrieval",
      applicable: false,
      objectiveId: woRow.id,
      servingSkillId: cell.skillId,
      immutableRootId: `${baseRoot}.delayed_retrieval.not_applicable`,
      variantId: null,
      rationale: cell.delayedRetrieval.rationale,
      publishingMechanism: pub,
    });
  }

  return forms;
}

function buildAuthoringLineage(subjectDoc, cell, woRow, formInventory, contentSha256) {
  const pub = publishingMechanismFor(woRow, cell);
  const pack = woRow?.serving?.packs?.[0] ?? null;
  const template = woRow?.serving?.templates?.[0] ?? null;
  const skillMeta = woRow?.skills?.[0] ?? null;

  return {
    subject: subjectDoc.subject,
    subjectLabel: subjectDoc.subjectLabel,
    tutorSlug: subjectDoc.tutorSlug,
    tutorLabel: subjectDoc.tutorLabel,
    exactTaughtGrade: cell.grade,
    exactTaughtGradeLabel: gradeLabel(cell.grade),
    enrolledGradeOrCourse: cell.courseAndOffering.courseName
      ? `${gradeLabel(cell.grade)} — ${cell.courseAndOffering.courseName}`
      : gradeLabel(cell.grade),
    courseAssignmentRequired: cell.courseAndOffering.courseAssignmentRequired,
    offeringClass: cell.courseAndOffering.offeringClass,
    framework: {
      kind: woRow.authority?.kind ?? "aivo_scope",
      name: woRow.authority?.framework ?? "AIVO",
      edition: woRow.authority?.edition ?? "AIVO K-12 universe 0.1.0-proposed",
      code: woRow.authority?.code ?? null,
      jurisdiction: woRow.authority?.jurisdiction ?? "US illustrative calibration (not universal state equivalence)",
      granularity: woRow.anchor?.bandFlag ? `band (${woRow.anchor.bandFlag})` : "exact_grade",
    },
    objectiveId: woRow.id,
    servingSkillId: cell.skillId,
    graphId: skillMeta?.graph ?? null,
    graphVersion: skillMeta?.graphVersion ?? null,
    lessonAndPackVersions: {
      scoredLesson: woRow.forms?.scoredLesson ?? null,
      packId: pack?.id ?? null,
      packVersion: pack?.version ?? null,
      packContentDigest: pack?.contentDigest ?? null,
      templateId: template?.id ?? null,
      templateVersion: template?.version ?? null,
      publishingMechanism: pub.mechanism,
    },
    activityRolesAndFormLineage: formInventory.map((f) => ({
      role: f.role,
      immutableRootId: f.immutableRootId,
      variantId: f.variantId,
    })),
    permittedResponseMethods: woRow.loop?.responseModes?.length
      ? woRow.loop.responseModes
      : ["selection", "keyboard", "touch", "aac_symbol", "audio_read_aloud", "structured_response"],
    rubricRevision: cell.independentOpportunity.evidenceMode === "rubric_artifact_or_model" ? "v1-draft-pending-review" : "choice-and-criterion-v1-draft",
    misconceptionMapping: {
      misconceptionId: cell.misconceptionAndRouting.misconceptionId,
      alternateRouteKind: cell.misconceptionAndRouting.alternativeRepresentationOrPrerequisite.kind,
      prerequisiteSkillId: cell.misconceptionAndRouting.alternativeRepresentationOrPrerequisite.prerequisiteSkillId,
    },
    skillPrerequisites: skillMeta?.prerequisites ?? [],
    locale: "en-US",
    reviewerState: "draft_pending_review",
    reviewedBy: null,
    decisionDate: null,
    requiredSpecialistGroups: subjectDoc.disciplineCalibration.requiredSpecialistGroups,
    authoritativeCitations: cell.authoritativeCitations,
    trustBoundary: {
      clientWireExcludes: ["answerKeyOrRubric", "plausibleDistractors.rationale", "futureReserveForms", "scoringExclusions"],
      serverSideEnforced: true,
    },
    reversibility: {
      sourceAuthoringFile: `scripts/curriculum/matrix-224-data/${subjectDoc.subject}.json`,
      changeDecisionLog: "Initial 224-cell authored proposal grounded in work-order and audit matrix; reversible by git commit and contentSha256 digest.",
    },
    contentSha256,
  };
}

function buildBacklogDisposition(subject, grade, cell, cellWoRows) {
  const counts = {
    anchoredObjectivesInCell: cellWoRows.length,
    reviewedPlannerComplete: cellWoRows.filter((r) => r.classification === "complete").length,
    structuralComplete: cellWoRows.filter((r) => r.structuralComplete).length,
    partialLoop: cellWoRows.filter((r) => r.classification === "partial").length,
    mappingOnly: cellWoRows.filter((r) => r.classification === "mapping_only").length,
    remainingBacklog: cellWoRows.filter((r) => r.remaining).length,
    withScoredLessonInRepo: cellWoRows.filter((r) => Boolean(r.forms?.scoredLesson)).length,
    humanQualifiedScoredInProduction: 0,
  };

  let remainingDispositionSummary;
  if (counts.anchoredObjectivesInCell === 0) {
    remainingDispositionSummary =
      cell.courseAndOffering.placementResolution === "local_progression_proposed"
        ? `0 exact-grade rows anchored directly at ${gradeLabel(grade)} in current attested work-order; proposed local progression (${cell.skillId}) pending curriculum-owner + framework crosswalk review without mutating attested skill graphs.`
        : `0 exact-grade rows anchored directly at ${gradeLabel(grade)}; served via validated multi-grade band sequence (${cell.skillId}) with explicit grade-specific extension demand documented in grade-neighbor-comparisons.json.`;
  } else if (counts.remainingBacklog === 0) {
    remainingDispositionSummary =
      grade === "PreK"
        ? `All ${counts.anchoredObjectivesInCell} Pre-K objectives have reviewed observation-protocol planner loops; backlog remains open for real-device adult-observation journey receipts and qualified human review sign-off.`
        : `All ${counts.anchoredObjectivesInCell} anchored objectives have reviewed planner loops; cell remains open pending human educator qualification, ordinary-route Today receipts, and physical device evidence.`;
  } else {
    remainingDispositionSummary = `Exemplar row (${cell.skillId}) establishes 1 inspectable teacher-level sequence only. Backlog explicitly remains OPEN for ${counts.remainingBacklog} of ${counts.anchoredObjectivesInCell} anchored objectives (${counts.partialLoop} partial, ${counts.mappingOnly} mapping-only) until each applicable objective has an eligible, human-reviewed path at its advertised scope.`;
  }

  return {
    cellKey: `${subject}:${grade}`,
    backlogStatus: "open",
    offeringClass: cell.courseAndOffering.offeringClass,
    placementResolution: cell.courseAndOffering.placementResolution,
    placementNote: cell.courseAndOffering.placementNote,
    counts,
    exemplarEstablishesSequenceOnly: true,
    remainingDispositionSummary,
    nextConcreteDependencies: [
      "Qualified human review against contentSha256 digest by required specialist groups",
      counts.remainingBacklog > 0
        ? `Author and qualify remaining ${counts.remainingBacklog} open objective(s) in ${subject} ${gradeLabel(grade)}`
        : "Record physical Web/iOS/Android ordinary-route journey receipts for this cell",
    ],
  };
}

function buildTeacherReviewPacket(subjectDoc, cell, woRow, contentSha256, blindPairIds) {
  const payload = {
    packetId: `review-packet.${subjectDoc.subject}.${cell.grade.toLowerCase()}`,
    exactGrade: cell.grade,
    exactGradeLabel: gradeLabel(cell.grade),
    subject: subjectDoc.subject,
    subjectLabel: subjectDoc.subjectLabel,
    tutor: subjectDoc.tutorLabel,
    objectiveId: woRow.id,
    servingSkillId: cell.skillId,
    lessonTitle: cell.lessonTitle,
    sourceObjectiveDescriptor: woRow.descriptor,
    courseAndOffering: cell.courseAndOffering,
    contentDigestSha256: contentSha256,
    reviewerState: "draft_pending_review",
    reviewedBy: null,
    decisionDate: null,
    requiredSpecialistGroups: subjectDoc.disciplineCalibration.requiredSpecialistGroups,
    syntheticLearner: cell.teacherReviewPacket.syntheticLearner,
    illustrativeDisclaimer:
      "Illustrative classroom task and synthetic learner responses are authored for educator calibration only; never attributed to a real teacher or real student.",
    illustrativeClassroomTask: cell.teacherReviewPacket.illustrativeClassroomTask,
    aivoServedTaskSummary: cell.teacherReviewPacket.aivoServedTaskSummary,
    responseCases: cell.teacherReviewPacket.responseCases,
    blindAdjacentGradeComparisonIds: blindPairIds,
    rubric: {
      scale: ["meets", "revise", "outside my scope"],
      reviseRequiredFields: ["itemId", "exactMismatch", "desiredTeachingMove"],
      disagreementResolutionRule:
        "Keep reviewer disagreements visible, resolve against the stated objective descriptor, and recheck changed items against the updated SHA-256 digest.",
      classroomReadinessBoundary:
        "Educator calibration of classroom readiness is strictly separate from any stronger claim of comparative student learning outcomes.",
      dimensions: REVIEW_RUBRIC_DIMENSIONS.map((d) => ({
        ...d,
        rating: null,
        itemId: null,
        exactMismatch: null,
        desiredTeachingMove: null,
      })),
    },
  };
  return {
    ...payload,
    packetDigestSha256: sha256Hex(payload),
  };
}

function renderSubjectReviewPacketsMd(subjectDoc, builtCells) {
  const lines = [
    `# Teacher Calibration Review Packets — ${subjectDoc.subjectLabel} (${subjectDoc.tutorLabel})`,
    "",
    `> **Status**: \`draft_pending_review\` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).`,
    `> **Calibration Authority**: ${subjectDoc.disciplineCalibration.sourceCitation}`,
    `> **Required Specialist Groups**: ${subjectDoc.disciplineCalibration.requiredSpecialistGroups.join(", ")}`,
    "",
    "## Rubric Instructions (All 14 Grades)",
    "Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:",
    "1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.",
    "For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.",
    "",
  ];

  for (const c of builtCells) {
    const p = c.teacherReviewPacket;
    const rc = p.responseCases;
    lines.push(`---`);
    lines.push(`## ${p.exactGradeLabel} — ${p.lessonTitle} (\`${p.servingSkillId}\`)`);
    lines.push(`- **Packet ID**: \`${p.packetId}\` · **Packet Digest**: \`${p.packetDigestSha256.slice(0, 16)}…\` · **Content Digest**: \`${p.contentDigestSha256.slice(0, 16)}…\``);
    lines.push(`- **Objective ID**: \`${p.objectiveId}\` · **Descriptor**: ${p.sourceObjectiveDescriptor}`);
    lines.push(`- **Course / Offering**: \`${p.courseAndOffering.offeringClass}\` (${p.courseAndOffering.courseName ?? "exact/band grade scope"}) · **Placement**: \`${p.courseAndOffering.placementResolution}\``);
    lines.push(`- **Synthetic Learner**: ${p.syntheticLearner.alias} — ${p.syntheticLearner.profileNote}`);
    lines.push(`- **Blind Neighbor Comparison Pair(s)**: ${p.blindAdjacentGradeComparisonIds.map((id) => `\`${id}\``).join(", ")}`);
    lines.push(`- **Illustrative Classroom Task**: ${p.illustrativeClassroomTask}`);
    lines.push(`- **Aivo Served Sequence**: ${p.aivoServedTaskSummary}`);
    lines.push("");
    lines.push("| Case | Learner Response | Assistant Next Utterance | Evidence Entered |");
    lines.push("| --- | --- | --- | --- |");
    for (const [label, key] of [
      ["Independent success", "independentSuccess"],
      ["Realistic misconception", "realisticMisconception"],
      ["Assisted", "assisted"],
      ["Ambiguous", "ambiguous"],
      ["Access barrier", "accessBarrier"],
    ]) {
      const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(`| ${label} | ${esc(rc[key].learnerResponse)} | ${esc(rc[key].assistantNextUtterance)} | ${esc(rc[key].evidenceEntered)} |`);
    }
    lines.push("");
  }
  return lines.join("\n") + "\n";
}

function renderGradeNeighborComparisonsMd(allComparisons) {
  const lines = [
    "# Grade-Neighbor Escalation Matrix (208 Adjacent Grade Pairs Across 16 Subjects)",
    "",
    "Every adjacent grade pair (`13 pairs × 16 subjects = 208 comparisons`) documents what becomes more demanding in vocabulary, reasoning, representation, independence, abstractness, and range of evidence/transfer, plus explicit band-carryover and shared-practice-credit rules.",
    "Blind pair IDs (`blind-pair.<subject>.<idx>`) enable qualified educators to compare grounded adjacent-grade evidence without grade labels.",
    "",
  ];
  const bySubject = new Map();
  for (const c of allComparisons) {
    if (!bySubject.has(c.subject)) bySubject.set(c.subject, []);
    bySubject.get(c.subject).push(c);
  }
  for (const [subj, rows] of bySubject.entries()) {
    lines.push(`## ${rows[0].subjectLabel} (\`${subj}\`, ${rows[0].tutorLabel})`);
    lines.push("");
    lines.push("| Pair | Blind ID | Vocabulary & Reasoning Demand | Representation & Abstractness | Independence & Evidence/Transfer | Band Carryover / Credit Rule |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const r of rows) {
      const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(
        `| ${gradeLabel(r.fromGrade)} → ${gradeLabel(r.toGrade)} | \`${r.blindComparisonPairId}\` | **Vocab:** ${esc(r.vocabularyDemand)} **Reasoning:** ${esc(r.reasoningDemand)} | **Rep:** ${esc(r.representationDemand)} **Abstract:** ${esc(r.abstractnessDemand)} | **Indep:** ${esc(r.independenceDemand)} **Evidence:** ${esc(r.evidenceRangeAndTransfer)} | ${esc(r.bandCarryoverAndSharedCreditRule)} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n") + "\n";
}

function writeOrCheck(filePath, content, checkMode, diffs) {
  if (checkMode) {
    if (!fs.existsSync(filePath)) {
      diffs.push(`MISSING: ${path.relative(REPO_ROOT, filePath)}`);
      return;
    }
    const existing = fs.readFileSync(filePath, "utf8");
    if (existing !== content) {
      diffs.push(`DRIFT: ${path.relative(REPO_ROOT, filePath)}`);
    }
  } else {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
  }
}

function main() {
  const checkMode = process.argv.includes("--check");
  const diffs = [];
  const workOrder = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "docs/curriculum/k12-7/work-order.json"), "utf8"));

  const allNeighborComparisons = [];
  const allReproducibleCases = [];
  const matrixSummaryCells = [];
  let totalAnchoredReconciled = 0;
  let totalRemainingReconciled = 0;
  let totalReviewedLoopsReconciled = 0;
  let totalStructuralReconciled = 0;

  for (const subject of CANONICAL_SUBJECTS) {
    const rawPath = path.join(DATA_DIR, `${subject}.json`);
    if (!fs.existsSync(rawPath)) {
      console.error(`Missing subject authoring file: ${rawPath}`);
      process.exit(1);
    }
    const subjectDoc = JSON.parse(fs.readFileSync(rawPath, "utf8"));
    const woShard = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, `docs/curriculum/k12-7/work-order/${subject}.json`), "utf8"));

    const skillToWo = new Map();
    const woRowsByGrade = new Map(CANONICAL_GRADES.map((g) => [g, []]));
    for (const row of woShard.rows) {
      if (woRowsByGrade.has(row.grade)) {
        woRowsByGrade.get(row.grade).push(row);
      }
      for (const sk of row.skills ?? []) {
        skillToWo.set(sk.id.toLowerCase(), row);
      }
    }

    // Build blind pair IDs for this subject's 13 adjacent transitions
    const subjectComparisons = subjectDoc.gradeNeighborComparisons.map((cmp, idx) => {
      const fromCell = subjectDoc.cells[idx];
      const toCell = subjectDoc.cells[idx + 1];
      const pairObj = {
        blindComparisonPairId: `blind-pair.${subject}.${String(idx + 1).padStart(2, "0")}`,
        subject,
        subjectLabel: subjectDoc.subjectLabel,
        tutorLabel: subjectDoc.tutorLabel,
        fromGrade: cmp.fromGrade,
        toGrade: cmp.toGrade,
        fromSkillId: fromCell.skillId,
        toSkillId: toCell.skillId,
        fromLessonTitle: fromCell.lessonTitle,
        toLessonTitle: toCell.lessonTitle,
        ...cmp,
      };
      allNeighborComparisons.push(pairObj);
      return pairObj;
    });

    const builtCells = [];
    for (let i = 0; i < subjectDoc.cells.length; i++) {
      const cell = subjectDoc.cells[i];
      const woRow = skillToWo.get(cell.skillId.toLowerCase());
      if (!woRow) {
        console.error(`Could not find work-order row for ${subject}[${cell.grade}] skillId=${cell.skillId}`);
        process.exit(1);
      }
      const cellWoRows = woRowsByGrade.get(cell.grade) ?? [];
      const formInventory = buildAssessmentFormInventory(subject, cell, woRow);

      // Compute deterministic SHA-256 digest over authored instructional & assessment payload
      const contentHashPayload = {
        subject,
        grade: cell.grade,
        skillId: cell.skillId,
        objectiveId: woRow.id,
        lessonTitle: cell.lessonTitle,
        courseAndOffering: cell.courseAndOffering,
        entryElicitation: cell.entryElicitation,
        workedExample: cell.workedExample,
        guidedPrompt: cell.guidedPrompt,
        misconceptionAndRouting: cell.misconceptionAndRouting,
        independentOpportunity: cell.independentOpportunity,
        transferOpportunity: cell.transferOpportunity,
        delayedRetrieval: cell.delayedRetrieval,
        supportsAndAccommodations: cell.supportsAndAccommodations,
      };
      const contentSha256 = sha256Hex(contentHashPayload);

      const blindPairIds = [];
      if (i > 0) blindPairIds.push(subjectComparisons[i - 1].blindComparisonPairId);
      if (i < 13) blindPairIds.push(subjectComparisons[i].blindComparisonPairId);

      const authoringLineage = buildAuthoringLineage(subjectDoc, cell, woRow, formInventory, contentSha256);
      const backlogDisposition = buildBacklogDisposition(subject, cell.grade, cell, cellWoRows);
      const teacherReviewPacket = buildTeacherReviewPacket(subjectDoc, cell, woRow, contentSha256, blindPairIds);

      totalAnchoredReconciled += backlogDisposition.counts.anchoredObjectivesInCell;
      totalRemainingReconciled += backlogDisposition.counts.remainingBacklog;
      totalReviewedLoopsReconciled += backlogDisposition.counts.reviewedPlannerComplete;
      totalStructuralReconciled += backlogDisposition.counts.structuralComplete;

      builtCells.push({
        cellKey: `${subject}:${cell.grade}`,
        subject,
        subjectLabel: subjectDoc.subjectLabel,
        tutorSlug: subjectDoc.tutorSlug,
        tutorLabel: subjectDoc.tutorLabel,
        grade: cell.grade,
        gradeLabel: gradeLabel(cell.grade),
        objectiveId: woRow.id,
        servingSkillId: cell.skillId,
        lessonTitle: cell.lessonTitle,
        sourceObjectiveDescriptor: woRow.descriptor,
        courseAndOffering: cell.courseAndOffering,
        entryElicitation: cell.entryElicitation,
        workedExample: cell.workedExample,
        guidedPrompt: cell.guidedPrompt,
        misconceptionAndRouting: cell.misconceptionAndRouting,
        independentOpportunity: cell.independentOpportunity,
        transferOpportunity: cell.transferOpportunity,
        delayedRetrieval: cell.delayedRetrieval,
        supportsAndAccommodations: cell.supportsAndAccommodations,
        assessmentFormInventory: formInventory,
        authoringLineage,
        backlogDisposition,
        teacherReviewPacket,
        authoritativeCitations: cell.authoritativeCitations,
      });

      matrixSummaryCells.push({
        cellKey: `${subject}:${cell.grade}`,
        subject,
        subjectLabel: subjectDoc.subjectLabel,
        tutor: subjectDoc.tutorLabel,
        grade: cell.grade,
        objectiveId: woRow.id,
        servingSkillId: cell.skillId,
        lessonTitle: cell.lessonTitle,
        offeringClass: cell.courseAndOffering.offeringClass,
        placementResolution: cell.courseAndOffering.placementResolution,
        evidenceMode: cell.independentOpportunity.evidenceMode,
        delayedRetrievalApplicable: cell.delayedRetrieval.applicable,
        anchoredObjectivesInCell: backlogDisposition.counts.anchoredObjectivesInCell,
        remainingBacklog: backlogDisposition.counts.remainingBacklog,
        publishingMechanism: authoringLineage.lessonAndPackVersions.publishingMechanism,
        reviewerState: "draft_pending_review",
        contentSha256,
        packetDigestSha256: teacherReviewPacket.packetDigestSha256,
      });

      // Reproducible integration evidence case (1 per exact grade × subject = 224 total)
      const neighborTarget = i < 13 ? subjectComparisons[i] : subjectComparisons[i - 1];
      allReproducibleCases.push({
        caseId: `int-case.${subject}.${cell.grade.toLowerCase()}`,
        cellKey: `${subject}:${cell.grade}`,
        baseAuditSha: BASE_AUDIT_SHA,
        candidateBranch: CANDIDATE_BRANCH,
        syntheticLearner: cell.teacherReviewPacket.syntheticLearner,
        preparedObjective: {
          objectiveId: woRow.id,
          servingSkillId: cell.skillId,
          exactTaughtGrade: cell.grade,
          courseName: cell.courseAndOffering.courseName,
          offeringClass: cell.courseAndOffering.offeringClass,
        },
        servedContentVersion: {
          publishingMechanism: authoringLineage.lessonAndPackVersions.publishingMechanism,
          scoredLesson: authoringLineage.lessonAndPackVersions.scoredLesson,
          packId: authoringLineage.lessonAndPackVersions.packId,
          packVersion: authoringLineage.lessonAndPackVersions.packVersion,
          contentSha256,
        },
        studentWorkAndResponsePaths: {
          independentSuccess: cell.teacherReviewPacket.responseCases.independentSuccess,
          misconceptionToReteachToFreshRetry: {
            initialMisconceptionResponse: cell.teacherReviewPacket.responseCases.realisticMisconception.learnerResponse,
            misconceptionId: cell.misconceptionAndRouting.misconceptionId,
            reteachMove: cell.misconceptionAndRouting.alternativeRepresentationOrPrerequisite,
            freshRetryFormId: `${cell.independentOpportunity.formId}.recheck-v1`,
            evidenceRule: "Misconception and reteach record assisted practice only; independent credit requires fresh unexposed retry form.",
          },
          accessibleEquivalentPath: {
            constructPreservingSupports: cell.supportsAndAccommodations.preserveConstruct,
            accessBarrierResponse: cell.teacherReviewPacket.responseCases.accessBarrier,
          },
          delayedRetrieval: cell.delayedRetrieval.applicable
            ? {
                applicable: true,
                formId: cell.delayedRetrieval.formId,
                minimumIntervalDays: 7,
                evidenceType: "delayed_retention_check",
              }
            : {
                applicable: false,
                rationale: cell.delayedRetrieval.rationale,
              },
        },
        siblingGradeComparison: {
          blindComparisonPairId: neighborTarget.blindComparisonPairId,
          fromGrade: neighborTarget.fromGrade,
          toGrade: neighborTarget.toGrade,
          escalationSummary: neighborTarget.reasoningDemand,
        },
        evidenceAndProgressReturn: {
          evidenceMode: cell.independentOpportunity.evidenceMode,
          currentServingGateState: "draft_pending_review — practice_only until qualified human review approves digest",
          authorizedProgressViewReturn:
            cell.independentOpportunity.evidenceMode === "adult_observation_4_state"
              ? "Authorized adult observation log (4-state ladder; never numeric placement)"
              : cell.independentOpportunity.evidenceMode === "private_reflection_or_practice"
                ? "Private learner reflection journal (excluded from generic analytics and public mastery scores)"
                : "Authorized learner/educator progress view tagged with skillId, contentSha256, and support classification",
        },
        executionMatrix: {
          localContractAndUnitSuite: woRow.forms?.scoredLesson
            ? "verified_local_runtime_contract (scored-lesson/v1 + backend-handoff-vectors.test.mjs)"
            : "verified_local_authoring_and_quality_gate (check-224-matrix-quality.mjs)",
          webBrowserJourney: "not_executed_in_vm_requires_live_deployment_and_integration_owner_receipt",
          iosNativeJourney: "not_executed_in_vm_requires_ios_device_owner_receipt",
          androidNativeJourney: "not_executed_in_vm_requires_android_device_owner_receipt",
          locales: {
            "en-US": "authored_draft_pending_review",
            "es-US_and_other_locales": "not_executed_pending_qualified_localization_and_speaker_review",
          },
        },
      });
    }

    const shardOut = {
      schema: "aivo.grade-curriculum-subject-shard/v1",
      baseAuditSha: BASE_AUDIT_SHA,
      subject,
      subjectLabel: subjectDoc.subjectLabel,
      tutorSlug: subjectDoc.tutorSlug,
      tutorLabel: subjectDoc.tutorLabel,
      disciplineCalibration: subjectDoc.disciplineCalibration,
      cellCount: builtCells.length,
      adjacentNeighborComparisonCount: subjectComparisons.length,
      cells: builtCells,
      gradeNeighborComparisons: subjectComparisons,
    };

    writeOrCheck(path.join(CELLS_OUT_DIR, `${subject}.json`), JSON.stringify(shardOut, null, 2) + "\n", checkMode, diffs);
    writeOrCheck(
      path.join(PACKETS_OUT_DIR, `${subject}.md`),
      renderSubjectReviewPacketsMd(subjectDoc, builtCells),
      checkMode,
      diffs,
    );
  }

  // Reconcile exact 4,428 work-order totals
  if (totalAnchoredReconciled !== workOrder.totals.objectives) {
    console.error(
      `Reconciliation mismatch: summed anchored objectives (${totalAnchoredReconciled}) !== work-order totals.objectives (${workOrder.totals.objectives})`,
    );
    process.exit(1);
  }

  const matrixIndex = {
    schema: "aivo.grade-curriculum-matrix-index/v1",
    baseAuditSha: BASE_AUDIT_SHA,
    candidateBranch: CANDIDATE_BRANCH,
    distinctCounts: {
      accountedGradeSubjectCells: matrixSummaryCells.length,
      applicableCellsWithAuthoredExamples: matrixSummaryCells.length,
      adjacentGradeNeighborComparisons: allNeighborComparisons.length,
      teacherCalibrationReviewPackets: matrixSummaryCells.length,
      reproducibleIntegrationCases: allReproducibleCases.length,
      workOrderObjectivesPreK12: workOrder.totals.objectives,
      workOrderReviewedPlannerLoops: workOrder.totals.reviewedPlannerComplete,
      workOrderStructuralComplete: workOrder.totals.structuralComplete,
      workOrderPartialLoop: workOrder.totals.partialLoop,
      workOrderMappingOnly: workOrder.totals.mappingOnly,
      workOrderRemainingOpenBacklog: workOrder.totals.remaining,
      adultObjectivesCountedSeparately: workOrder.totals.adultCountedSeparately,
      scoredLessonsRegisteredInLessonShell: 6,
      qualifiedScoredTeachingInProduction: 0,
      humanEducatorReviewsRecorded: 0,
      ordinaryRouteExecutedDeviceJourneys: 0,
      realLearnerResearchOutcomesObserved: 0,
    },
    offeringClassBreakdown: Object.fromEntries(
      [...new Set(matrixSummaryCells.map((c) => c.offeringClass))].sort().map((k) => [
        k,
        matrixSummaryCells.filter((c) => c.offeringClass === k).length,
      ]),
    ),
    evidenceModeBreakdown: Object.fromEntries(
      [...new Set(matrixSummaryCells.map((c) => c.evidenceMode))].sort().map((k) => [
        k,
        matrixSummaryCells.filter((c) => c.evidenceMode === k).length,
      ]),
    ),
    placementResolutionBreakdown: Object.fromEntries(
      [...new Set(matrixSummaryCells.map((c) => c.placementResolution))].sort().map((k) => [
        k,
        matrixSummaryCells.filter((c) => c.placementResolution === k).length,
      ]),
    ),
    reconciliationCheck: {
      summedCellAnchoredObjectives: totalAnchoredReconciled,
      summedCellReviewedLoops: totalReviewedLoopsReconciled,
      summedCellStructuralComplete: totalStructuralReconciled,
      summedCellRemainingBacklog: totalRemainingReconciled,
      matchesWorkOrderExactly:
        totalAnchoredReconciled === workOrder.totals.objectives &&
        totalReviewedLoopsReconciled === workOrder.totals.reviewedPlannerComplete &&
        totalStructuralReconciled === workOrder.totals.structuralComplete &&
        totalRemainingReconciled === workOrder.totals.remaining,
    },
    shards: CANONICAL_SUBJECTS.map((s) => `docs/curriculum/grade-level-teaching-2026-11/cells/${s}.json`),
    cells: matrixSummaryCells,
  };

  writeOrCheck(path.join(OUT_DIR, "matrix-index.json"), JSON.stringify(matrixIndex, null, 2) + "\n", checkMode, diffs);

  writeOrCheck(
    path.join(OUT_DIR, "grade-neighbor-comparisons.json"),
    JSON.stringify(
      {
        schema: "aivo.grade-neighbor-comparisons/v1",
        totalComparisons: allNeighborComparisons.length,
        subjects: CANONICAL_SUBJECTS.length,
        adjacentPairsPerSubject: 13,
        comparisons: allNeighborComparisons,
      },
      null,
      2,
    ) + "\n",
    checkMode,
    diffs,
  );

  writeOrCheck(
    path.join(OUT_DIR, "grade-neighbor-comparisons.md"),
    renderGradeNeighborComparisonsMd(allNeighborComparisons),
    checkMode,
    diffs,
  );

  writeOrCheck(
    path.join(OUT_DIR, "224-cell-reproducible-cases.json"),
    JSON.stringify(
      {
        schema: "aivo.224-cell-reproducible-integration-cases/v1",
        baseAuditSha: BASE_AUDIT_SHA,
        candidateBranch: CANDIDATE_BRANCH,
        totalCases: allReproducibleCases.length,
        note: "Synthetic identities and non-identifying artifacts only. Live web/iOS/Android client journeys remain not_executed until executed by the platform/integration owners with device receipts.",
        cases: allReproducibleCases,
      },
      null,
      2,
    ) + "\n",
    checkMode,
    diffs,
  );

  // Master teacher review packets index markdown
  const packetsIndexLines = [
    "# Teacher Calibration Review Packets Index (224 Grade × Subject Cells)",
    "",
    "> **Status**: `draft_pending_review` — **0** real human educator reviews recorded. No agent or synthetic test fixture may attest as a qualified educator.",
    "> **Rubric Scale**: Every packet uses the 8-dimension `*meets*` / `*revise*` / `*outside my scope*` calibration rubric, requiring `itemId`, `exactMismatch`, and `desiredTeachingMove` for every `revise`.",
    "",
    "| Subject | Tutor | Review Packets | Packet File | Data Shard |",
    "| --- | --- | ---: | --- | --- |",
    ...CANONICAL_SUBJECTS.map((s) => {
      const sample = matrixSummaryCells.find((c) => c.subject === s);
      return `| ${sample.subjectLabel} | ${sample.tutor} | 14 (Pre-K–12) | [review-packets/${s}.md](./review-packets/${s}.md) | [cells/${s}.json](./cells/${s}.json) |`;
    }),
    "",
    `- **Total Review Packets**: **${matrixSummaryCells.length}** (14 grades × 16 distinct subjects; Reading ≠ Writing under Sage, Executive Function ≠ Life Skills under Compass).`,
    `- **Blind Adjacent-Grade Comparison Pairs**: **${allNeighborComparisons.length}** ([grade-neighbor-comparisons.md](./grade-neighbor-comparisons.md)).`,
    "",
  ];
  writeOrCheck(path.join(OUT_DIR, "teacher-review-packets.md"), packetsIndexLines.join("\n") + "\n", checkMode, diffs);

  if (checkMode) {
    if (diffs.length > 0) {
      console.error(`224-matrix check FAILED (${diffs.length} out-of-date artifact(s)):`);
      for (const d of diffs) console.error(`  - ${d}`);
      process.exit(1);
    }
    console.log(
      `224-matrix check PASS: ${matrixSummaryCells.length} cells, ${allNeighborComparisons.length} neighbor comparisons, ${totalAnchoredReconciled}/${workOrder.totals.objectives} objectives reconciled.`,
    );
  } else {
    console.log(
      `Built 224-cell curriculum matrix: ${matrixSummaryCells.length} cells, ${allNeighborComparisons.length} grade-neighbor comparisons, ${allReproducibleCases.length} integration cases, ${totalAnchoredReconciled}/${workOrder.totals.objectives} Pre-K–12 objectives reconciled (24 adult separate).`,
    );
  }
}

main();
