#!/usr/bin/env node
/**
 * G4 Pre-K–12 Runtime Serving Coverage & Machine-Generated Unserved Cells Report
 *
 * Intersects the committed Pre-K–12 objective work order (4,428 Pre-K–12
 * objectives across 14 grades × 16 subjects = 224 cells; 24 adult entries kept
 * separate), band-sequence crosswalk, high-school math course inventory,
 * static lesson-coverage register (preserving its 13 × 16 = 208 K–12 inventory),
 * studio-kind checklist (preserving its 40 + 128 = 168 denominators), runtime
 * flag policy, and G4 digest-attested teaching packs / concept bundles.
 *
 * Usage:
 *   node scripts/release/unserved-coverage-cells.mjs --write
 *   node scripts/release/unserved-coverage-cells.mjs --check
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "../..");

export const GRADES = Object.freeze([
  "PreK",
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
]);

export const DEVELOPMENTAL_BANDS = Object.freeze({
  PreK: ["PreK"],
  "K-2": ["K", "1", "2"],
  "3-5": ["3", "4", "5"],
  "6-8": ["6", "7", "8"],
  "9-12": ["9", "10", "11", "12"],
});

export const SUBJECTS = Object.freeze([
  "art",
  "coding",
  "engineering",
  "executive-function",
  "geography",
  "life",
  "math",
  "music",
  "physical-education",
  "reading",
  "science",
  "social",
  "social-studies",
  "speech",
  "world-languages",
  "writing",
]);

export const PLATFORMS = Object.freeze(["web", "ios", "android"]);

export const SUBJECT_TUTOR = Object.freeze({
  math: "nova",
  reading: "sage",
  writing: "sage",
  science: "spark",
  "social-studies": "chrono",
  coding: "pixel",
  speech: "echo",
  social: "harmony",
  geography: "atlas",
  music: "cadence",
  "physical-education": "vigor",
  "world-languages": "lingua",
  engineering: "forge",
  "executive-function": "compass",
  life: "compass",
  art: "muse",
});

/** Placement measurement scope per subject (Discovery v1 academic scope vs subject probes). */
export const SUBJECT_MEASUREMENT_SCOPE = Object.freeze({
  math: { discoveryAcademicEstimate: true, fallbackInstrument: "frozen_bank_or_within_subject_probe" },
  reading: { discoveryAcademicEstimate: true, fallbackInstrument: "frozen_bank_or_within_subject_probe" },
  writing: { discoveryAcademicEstimate: true, fallbackInstrument: "frozen_bank_or_within_subject_probe" },
  science: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_entry_check_or_within_subject_probe" },
  "social-studies": { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_within_subject_probe" },
  coding: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_within_subject_probe" },
  speech: { discoveryAcademicEstimate: false, fallbackInstrument: "governed_slp_observation_non_academic" },
  social: { discoveryAcademicEstimate: false, fallbackInstrument: "sel_non_academic_task_observation" },
  geography: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_within_subject_probe" },
  music: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_participation_or_probe" },
  "physical-education": { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_participation_observation" },
  "world-languages": { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_course_within_subject_probe" },
  engineering: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_within_subject_probe" },
  "executive-function": { discoveryAcademicEstimate: false, fallbackInstrument: "functional_support_observation" },
  life: { discoveryAcademicEstimate: false, fallbackInstrument: "functional_life_skills_observation" },
  art: { discoveryAcademicEstimate: false, fallbackInstrument: "enrolled_grade_creative_participation" },
});

const G4_OBJECTIVE_PACK_METADATA = Object.freeze([
  {
    packId: "pack.nova.ccss-math.3.NF.A.3a",
    subject: "math",
    grade: "3",
    tutor: "nova",
    skillId: "ccss-math.3.NF.A.3a",
    studioKind: "fraction_ops",
    role: "elementary_benchmark",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
  {
    packId: "pack.sage.ccss-ela.1.RF.4c",
    subject: "reading",
    grade: "1",
    tutor: "sage",
    skillId: "ccss-ela.1.RF.4c",
    studioKind: "phrase_reader",
    role: "elementary_benchmark",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
  {
    packId: "pack.nova.ccss-math.5.NF.A.1",
    subject: "math",
    grade: "5",
    tutor: "nova",
    skillId: "ccss-math.5.NF.A.1",
    studioKind: "fraction_ops",
    role: "regression_probe",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
  {
    packId: "pack.sage.ccss-ela.4.RL.1",
    subject: "reading",
    grade: "4",
    tutor: "sage",
    skillId: "ccss-ela.4.RL.1",
    studioKind: "evidence_board",
    role: "regression_probe",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
  {
    packId: "pack.sage.ccss-ela.5.RI.2",
    subject: "reading",
    grade: "5",
    tutor: "sage",
    skillId: "ccss-ela.5.RI.2",
    studioKind: "main_idea_map",
    role: "regression_probe",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
  {
    packId: "pack.sage.ccss-writing.4.W.1",
    subject: "writing",
    grade: "4",
    tutor: "sage",
    skillId: "ccss-writing.4.W.1",
    studioKind: "paragraph_frame",
    role: "regression_probe",
    forms: ["worked_example", "guided", "independent", "misconception_reteach", "post_help_fresh", "delayed_equivalent"],
    staticReviewStatus: "draft_pending_review",
  },
]);

function bandForGrade(grade) {
  for (const [band, grades] of Object.entries(DEVELOPMENTAL_BANDS)) {
    if (grades.includes(grade)) return band;
  }
  throw new Error(`Unknown grade: ${grade}`);
}

function sha256File(absPath) {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}

function readJson(absPath) {
  return JSON.parse(readFileSync(absPath, "utf8"));
}

function normalizeSkillGrade(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (s === "PRE_K" || s === "PreK") return "PreK";
  if (GR_SET.has(s)) return s;
  return null;
}
const GR_SET = new Set(GRADES);

function parsePolicyBoolean(raw, fallback = false) {
  if (typeof raw === "boolean") return raw;
  if (typeof raw !== "string") return fallback;
  const norm = raw.trim().toLowerCase();
  if (norm === "true" || norm === "1" || norm === "yes" || norm === "on") return true;
  if (norm === "false" || norm === "0" || norm === "no" || norm === "off") return false;
  if (norm.startsWith("true ")) return true;
  if (norm.startsWith("false ")) return false;
  return fallback;
}

function parsePolicyToken(raw, fallback) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  return raw.trim().split(/\s+/)[0];
}

function resolveEnvRuntimePolicy(runtimePolicy, envName) {
  const flags = Array.isArray(runtimePolicy?.flags) ? runtimePolicy.flags : [];
  const valueOf = (flagName, service = "learning-svc") => {
    const entry = flags.find((f) => f.flag === flagName && (!service || f.service === service))
      ?? flags.find((f) => f.flag === flagName);
    return entry?.[envName]?.value ?? null;
  };
  const lessonScriptMode = parsePolicyToken(valueOf("AIVO_LESSON_SCRIPT_MODE"), "authored_only");
  const generatedLessonsEnabled = parsePolicyBoolean(valueOf("AIVO_FEATURE_GENERATED_LESSONS"), false);
  const studioPracticeLessonsEnabled = parsePolicyBoolean(valueOf("AIVO_FEATURE_STUDIO_PRACTICE_LESSONS"), true);
  const draftConceptContent = parsePolicyToken(valueOf("AIVO_DRAFT_CONCEPT_CONTENT"), "deny");
  const instructionContractEnforcement = parsePolicyToken(valueOf("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT"), "record");
  const scoredLessonsEnabled = parsePolicyBoolean(valueOf("AIVO_FEATURE_SCORED_LESSONS"), false);
  const offlinePackagesEnabled = parsePolicyBoolean(valueOf("AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES", null), false);
  return {
    lessonScriptMode,
    generatedLessonsEnabled,
    generatedLessonsPolicyEligible: lessonScriptMode !== "authored_only" && generatedLessonsEnabled,
    studioPracticeLessonsEnabled,
    draftConceptContent,
    instructionContractEnforcement,
    scoredLessonsEnabled,
    offlinePackagesEnabled,
  };
}

/**
 * X-05: Derive effective per-environment runtime configuration directly from
 * the resolved `adaptive-runtime-policy.json` (never hard-coded literals) and
 * keep static policy eligibility distinct from observed served provenance.
 */
export function deriveEffectiveRuntimeConfiguration(runtimePolicy, { policyDigest } = {}) {
  const production = resolveEnvRuntimePolicy(runtimePolicy, "production");
  const staging = resolveEnvRuntimePolicy(runtimePolicy, "staging");
  return {
    locale: "en",
    lessonScriptMode: production.lessonScriptMode,
    generatedLessonsEnabled: production.generatedLessonsEnabled,
    studioPracticeLessonsEnabled: production.studioPracticeLessonsEnabled,
    draftConceptContentDefaultProduction: production.draftConceptContent,
    offlinePackagesDefaultEnabled: production.offlinePackagesEnabled,
    environments: { production, staging },
    observedServedProvenance: {
      recorded: false,
      source: "none",
      note: "Static runtime-policy eligibility only; observed served provenance (authored vs generated vs fallback) is recorded separately from executed candidate receipts.",
    },
    platforms: PLATFORMS,
    policyDigest: policyDigest ?? createHash("sha256").update(JSON.stringify(runtimePolicy)).digest("hex").slice(0, 16),
    declaredRoutesCount: Array.isArray(runtimePolicy?.routes) ? runtimePolicy.routes.length : 4,
  };
}

export function computePreK12ServingCoverage({ repoRoot = DEFAULT_REPO_ROOT, runtimePolicyOverride = null } = {}) {
  const workOrderPath = path.join(repoRoot, "docs/curriculum/k12-7/work-order.json");
  const bandSequencePath = path.join(repoRoot, "docs/curriculum/k12-7/band-sequence.json");
  const hsMathPath = path.join(repoRoot, "docs/curriculum/k12-7/hs-math-course-inventory.json");
  const registerPath = path.join(repoRoot, "docs/release/lesson-coverage-register.json");
  const studioChecklistPath = path.join(repoRoot, "docs/teaching-studios/studio-kind-checklist.json");
  const runtimePolicyPath = path.join(repoRoot, "docs/release/adaptive-runtime-policy.json");

  const workOrder = readJson(workOrderPath);
  const bandSequence = readJson(bandSequencePath);
  const hsMath = readJson(hsMathPath);
  const register = readJson(registerPath);
  const studioChecklist = readJson(studioChecklistPath);
  const runtimePolicy = runtimePolicyOverride ?? readJson(runtimePolicyPath);
  const runtimePolicySha256 = runtimePolicyOverride
    ? createHash("sha256").update(JSON.stringify(runtimePolicyOverride)).digest("hex")
    : sha256File(runtimePolicyPath);

  // Load all 16 subject work-order shards to verify exact objective counts & taught-grade crosswalks.
  const shardRows = [];
  const taughtObjectivesByCell = new Map(); // `${subject}:${grade}` -> Set<objectiveId>
  for (const subject of SUBJECTS) {
    const shard = readJson(path.join(repoRoot, "docs/curriculum/k12-7/work-order", `${subject}.json`));
    for (const row of shard.rows ?? []) {
      shardRows.push(row);
      for (const sk of row.skills ?? []) {
        const g = normalizeSkillGrade(sk.grade);
        if (g) {
          const k = `${subject}:${g}`;
          if (!taughtObjectivesByCell.has(k)) taughtObjectivesByCell.set(k, new Set());
          taughtObjectivesByCell.get(k).add(row.id);
        }
      }
    }
  }

  const uniqueObjectiveIds = new Set(shardRows.map((r) => r.id));
  if (uniqueObjectiveIds.size !== workOrder.totals.objectives) {
    throw new Error(`Work-order shard objective count mismatch: ${uniqueObjectiveIds.size} !== ${workOrder.totals.objectives}`);
  }

  const byAnchorCell = new Map();
  for (const entry of workOrder.bySubjectGrade) {
    byAnchorCell.set(`${entry.subject}:${entry.grade}`, entry);
  }

  const authoredGradesByDomain = new Map();
  for (const d of register.byDomain ?? []) {
    authoredGradesByDomain.set(d.domain, new Set(d.gradesWithAuthored ?? []));
  }

  const bandSummaryBySubjectBand = new Map();
  for (const s of bandSequence.summary ?? []) {
    for (const g of s.bandGrades ?? []) {
      const k = `${s.subject}:${g}`;
      if (!bandSummaryBySubjectBand.has(k)) bandSummaryBySubjectBand.set(k, []);
      bandSummaryBySubjectBand.get(k).push({
        framework: s.framework,
        anchorGrade: s.anchorGrade,
        entries: s.entries,
        laterInBand: s.placement?.later_in_band ?? 0,
        anchorAndLater: s.placement?.anchor_and_later ?? 0,
      });
    }
  }

  const cells = [];
  const unservedCells = [];
  let zeroAnchoredCount = 0;

  for (const subject of SUBJECTS) {
    const tutor = SUBJECT_TUTOR[subject];
    const authoredGrades = authoredGradesByDomain.get(subject) ?? new Set();
    const measurement = SUBJECT_MEASUREMENT_SCOPE[subject];

    for (const grade of GRADES) {
      const band = bandForGrade(grade);
      const cellKey = `${subject}:${grade}`;
      const anchorStats = byAnchorCell.get(cellKey) ?? null;
      const anchoredObjectives = anchorStats?.objectives ?? 0;
      const reviewedPlannerComplete = anchorStats?.reviewedPlannerComplete ?? 0;
      const structuralComplete = anchorStats?.structuralComplete ?? 0;
      const partialLoop = anchorStats?.partialLoop ?? 0;
      const mappingOnly = anchorStats?.mappingOnly ?? 0;
      const taughtHereCount = taughtObjectivesByCell.get(cellKey)?.size ?? 0;
      const bandCrosswalk = bandSummaryBySubjectBand.get(cellKey) ?? [];
      const hasAuthoredTemplate = grade === "PreK" ? false : authoredGrades.has(grade);
      const g4Packs = G4_OBJECTIVE_PACK_METADATA.filter((p) => p.subject === subject && p.grade === grade);
      const hasG7ScienceBridge = subject === "science" && (grade === "7" || grade === "5");

      if (anchoredObjectives === 0) zeroAnchoredCount += 1;

      const servingBranch =
        grade === "PreK"
          ? "prek_observation"
          : grade === "K"
            ? "k_lesson_session"
            : hasAuthoredTemplate || g4Packs.length > 0 || hasG7ScienceBridge
              ? "lesson_shell_prepare"
              : reviewedPlannerComplete > 0
                ? "tutor_agent_plan"
                : "lesson_shell_prepare";

      const causeCodes = [];
      if (anchoredObjectives === 0) {
        if (subject === "math" && grade === "10") {
          causeCodes.push("hs_course_crosswalk_pending_appendix_a");
        }
        if (taughtHereCount > 0 || bandCrosswalk.length > 0) {
          causeCodes.push("no_exact_grade_anchor_resolved_via_band_sequence");
        } else {
          causeCodes.push("no_curriculum_objective_anchored_at_grade");
        }
      } else {
        if (mappingOnly > 0) causeCodes.push("mapping_only_missing_reviewed_teaching_loop");
        if (partialLoop > 0) causeCodes.push("partial_loop_missing_authored_evidence_slot");
      }

      if (subject === "math" && ["9", "10", "11", "12"].includes(grade)) {
        causeCodes.push("hs_math_course_spine_draft_pending_review");
        if (grade === "11" || grade === "12") {
          causeCodes.push("elective_calculus_or_statistics_units_pending_review");
        }
      }

      if (grade !== "PreK" && grade !== "K" && !hasAuthoredTemplate) {
        causeCodes.push("no_authored_lesson_shell_template_for_exact_domain_grade");
      }

      if (grade === "K" && reviewedPlannerComplete > 0) {
        causeCodes.push("k_lesson_service_assignment_caller_unwired_rotation_only");
      }

      if (servingBranch === "tutor_agent_plan") {
        causeCodes.push("tutor_agent_plan_requires_sealed_image_scorecard");
      }

      if (g4Packs.length > 0 || hasG7ScienceBridge) {
        causeCodes.push("g4_pack_or_bundle_requires_current_digest_human_review_rows");
      }

      causeCodes.push("candidate_device_journey_certificate_not_executed");

      let servingClassification;
      if (grade === "PreK" && reviewedPlannerComplete === anchoredObjectives && anchoredObjectives > 0) {
        servingClassification = "provisional_observation_or_pack";
      } else if (grade === "K" && reviewedPlannerComplete > 0) {
        servingClassification = "provisional_observation_or_pack";
      } else if (hasAuthoredTemplate && reviewedPlannerComplete > 0) {
        servingClassification = "ready_to_teach_reviewed";
      } else if (grade !== "PreK") {
        // Under default production flags (`authored_only` + `studioPracticeLessons: true`),
        // unauthored K–12 cells with studio practice fall back to labelled practice-only;
        // when studioPracticeLessons is off or objective-enforced, prepare returns empty_curriculum.
        servingClassification = hasAuthoredTemplate ? "practice_only_studio_or_unbound" : "practice_only_or_explicit_unavailable";
      } else {
        servingClassification = "explicit_unavailable";
      }

      const platformStates = {};
      for (const platform of PLATFORMS) {
        platformStates[platform] = {
          onlineServing: servingClassification,
          offlineCapability: platform === "web" ? "limited_read_and_sync_only" : "grant_bound_when_flag_and_package_verified",
          supportedInputs:
            platform === "web"
              ? ["choice_tap", "keyboard_type", "pointer_ink", "switch_scan", "audio_tts"]
              : ["choice_tap", "onscreen_type", "stylus_or_touch_ink", "switch_control", "audio_tts"],
          qualifiedJourneyExecuted: false,
        };
      }

      const cellRecord = {
        cellId: `${subject}:${grade}`,
        band,
        grade,
        subject,
        tutor,
        servingBranch,
        measurementScope: measurement,
        objectives: {
          anchored: anchoredObjectives,
          reviewedPlannerComplete,
          structuralComplete,
          partialLoop,
          mappingOnly,
          taughtAtGradeViaSkillGraph: taughtHereCount,
        },
        bandCrosswalk,
        hasAuthoredLessonShellTemplate: hasAuthoredTemplate,
        g4Packs: g4Packs.map((p) => ({
          packId: p.packId,
          skillId: p.skillId,
          studioKind: p.studioKind,
          role: p.role,
          staticReviewStatus: p.staticReviewStatus,
        })),
        g7ToG5ScienceBridgeBound: hasG7ScienceBridge,
        servingClassification,
        qualifiedScoredRoute: false,
        platforms: platformStates,
        unservedCauseCodes: causeCodes,
      };
      cells.push(cellRecord);

      const fullyReviewedObjectives = anchoredObjectives > 0 && reviewedPlannerComplete === anchoredObjectives;
      if (!fullyReviewedObjectives || servingClassification !== "ready_to_teach_reviewed") {
        unservedCells.push({
          cellId: cellRecord.cellId,
          band,
          grade,
          subject,
          tutor,
          servingBranch,
          anchoredObjectives,
          reviewedPlannerComplete,
          unservedObjectives: Math.max(0, anchoredObjectives - reviewedPlannerComplete),
          servingClassification,
          causeCodes,
        });
      }
    }
  }

  // Verify independent domain assertions for dual-domain tutors (Sage: reading vs writing; Compass: EF vs life).
  const readingCells = cells.filter((c) => c.subject === "reading");
  const writingCells = cells.filter((c) => c.subject === "writing");
  const efCells = cells.filter((c) => c.subject === "executive-function");
  const lifeCells = cells.filter((c) => c.subject === "life");

  const sum = (arr, fn) => arr.reduce((acc, x) => acc + fn(x), 0);

  return {
    schema: "aivo.unserved-coverage-cells/v1",
    note: "Machine-generated by scripts/release/unserved-coverage-cells.mjs — do not edit by hand. Preserves docs/release/lesson-coverage-register.{json,md} static K–12 inventory (208 cells) and docs/teaching-studios/studio-kind-checklist.json denominators (168 tutor×kind pairs).",
    inputs: {
      workOrderSha256: sha256File(workOrderPath),
      bandSequenceSha256: sha256File(bandSequencePath),
      hsMathCourseInventorySha256: sha256File(hsMathPath),
      lessonCoverageRegisterSha256: sha256File(registerPath),
      studioKindChecklistSha256: sha256File(studioChecklistPath),
      adaptiveRuntimePolicySha256: runtimePolicySha256,
    },
    effectiveRuntimeConfiguration: deriveEffectiveRuntimeConfiguration(runtimePolicy, {
      policyDigest: runtimePolicySha256.slice(0, 16),
    }),
    denominators: {
      grades: GRADES.length,
      developmentalBands: Object.keys(DEVELOPMENTAL_BANDS).length,
      subjects: SUBJECTS.length,
      gradeSubjectCells: cells.length,
      platformGradeSubjectCells: cells.length * PLATFORMS.length,
      zeroAnchoredGradeSubjectCells: zeroAnchoredCount,
      preK12Objectives: workOrder.totals.objectives,
      adultObjectivesCountedSeparately: workOrder.totals.adultCountedSeparately,
      reviewedPlannerLoopComplete: workOrder.totals.reviewedPlannerComplete,
      structuralCoverageComplete: workOrder.totals.structuralComplete,
      partialTeachingLoops: workOrder.totals.partialLoop,
      mappingOnlyObjectives: workOrder.totals.mappingOnly,
      remainingPreK12Objectives: workOrder.totals.remaining,
      staticLessonCoverageRegisterK12CellsPreserved: register.totals.cellsPerPlatform,
      studioKindChecklistTotalPairsPreserved: studioChecklist.tutor_kind_count,
    },
    tutorDomainSeparation: {
      sage: {
        tutor: "sage",
        domains: ["reading", "writing"],
        readingObjectives: sum(readingCells, (c) => c.objectives.anchored),
        readingReviewedComplete: sum(readingCells, (c) => c.objectives.reviewedPlannerComplete),
        readingAuthoredShellGrades: readingCells.filter((c) => c.hasAuthoredLessonShellTemplate).map((c) => c.grade),
        writingObjectives: sum(writingCells, (c) => c.objectives.anchored),
        writingReviewedComplete: sum(writingCells, (c) => c.objectives.reviewedPlannerComplete),
        writingAuthoredShellGrades: writingCells.filter((c) => c.hasAuthoredLessonShellTemplate).map((c) => c.grade),
        independentlyTracked: true,
      },
      compass: {
        tutor: "compass",
        domains: ["executive-function", "life"],
        executiveFunctionObjectives: sum(efCells, (c) => c.objectives.anchored),
        executiveFunctionReviewedComplete: sum(efCells, (c) => c.objectives.reviewedPlannerComplete),
        lifeSkillsObjectives: sum(lifeCells, (c) => c.objectives.anchored),
        lifeSkillsReviewedComplete: sum(lifeCells, (c) => c.objectives.reviewedPlannerComplete),
        independentlyTracked: true,
      },
    },
    g4BenchmarksAndBridges: {
      elementaryBenchmarks: G4_OBJECTIVE_PACK_METADATA.filter((p) => p.role === "elementary_benchmark"),
      regressionProbes: G4_OBJECTIVE_PACK_METADATA.filter((p) => p.role === "regression_probe"),
      middleSchoolScienceBridge: {
        conceptId: "science.ecosystems.matter-energy",
        bundleId: "bundle.science.ecosystems.matter-energy",
        grade7TargetSkillId: "aivo.sci.g7.ecosystems-matter-energy",
        grade5PrerequisiteSkillId: "ngss.5-PS1-1",
        bridgeTemplateId: "spark.particle-matter-bridge.g5.v1",
        targetTemplateId: "spark.ecosystems-matter-energy.g7.v1",
        staticReviewStatus: "draft_pending_review",
        promotionRule: "Serves under AIVO_DRAFT_CONCEPT_CONTENT=deny only when learning_content_reviews holds current-digest human approvals",
      },
      secondaryMathCourseSpineGap: {
        inventoryStatus: hsMath.status,
        releaseRowId: hsMath.releaseRow.id,
        releaseRowStatus: hsMath.releaseRow.status,
        totalHsObjectives: hsMath.totals.objectives,
        ccssHsBandBlockedOnAppendixA: hsMath.totals.sourceRetrievalBlocked,
        electiveCalculusObjectives: hsMath.totals.bySubDomain.calculus,
        electiveApStatisticsObjectives: hsMath.totals.bySubDomain["ap-statistics"],
        reason: hsMath.releaseRow.reason,
      },
    },
    unservedSummary: {
      totalCells: cells.length,
      unservedOrPartiallyServedCells: unservedCells.length,
      fullyReviewedReadyCells: cells.length - unservedCells.length,
    },
    unservedCells,
    cells,
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const outPath = path.join(DEFAULT_REPO_ROOT, "docs/release/unserved-coverage-cells.generated.json");
  const report = computePreK12ServingCoverage({ repoRoot: DEFAULT_REPO_ROOT });
  const serialized = `${JSON.stringify(report, null, 2)}\n`;

  if (args.has("--check")) {
    if (!existsSync(outPath)) {
      console.error(`Missing ${outPath}; run node scripts/release/unserved-coverage-cells.mjs --write`);
      process.exit(1);
    }
    const existing = readFileSync(outPath, "utf8");
    if (existing !== serialized) {
      console.error(`${outPath} is out of date; run node scripts/release/unserved-coverage-cells.mjs --write`);
      process.exit(1);
    }
    console.log("unserved-coverage-cells.generated.json is current");
    return;
  }

  writeFileSync(outPath, serialized, "utf8");
  console.log(`wrote ${outPath} (${report.denominators.gradeSubjectCells} cells, ${report.unservedCells.length} unserved/partial)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
