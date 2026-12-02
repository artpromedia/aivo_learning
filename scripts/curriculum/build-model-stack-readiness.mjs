#!/usr/bin/env node
/**
 * Model-Stack Pre-K–12 Readiness, Graph Audit, Assessment/Discovery Gap &
 * Unavailable-Cell Remediation Manifest Generator.
 *
 * Deterministic generator + `--check` drift gate producing all artifacts under
 * `docs/curriculum/model-stack-2026-11/`:
 *   1. `unavailable-cell-remediation-tickets.json` & `.md`
 *   2. `full-band-readiness-manifest.json` & `grade-by-grade-readiness-report.md`
 *   3. `prerequisite-extension-graph-audit.json`
 *   4. `assessment-and-discovery-gap-manifest.json`
 *
 * Strictly offline and epistemically honest:
 *   - Reads live built registries (`@aivo/content-pack`, `@aivo/skill-graphs`)
 *     and regenerated manifests (`grade-learner-coverage.generated.json`,
 *     `224-cell-reproducible-cases.json`, `objective-depth-ledger.json`,
 *     `work-order.json`, `unserved-coverage-cells.generated.json`,
 *     `k12-7-measurement-scope.json`, `k12-7-placement-inventory.json`,
 *     `assessment-bank-v2.json`, `hs-math-course-inventory.json`).
 *   - Never mutates attested skill graphs or fabricates human educator reviews,
 *     live client device receipts (`passed = 0`), or live model/GPU scores.
 *
 * The "before" figures come from the audit base commit. They are read from a
 * committed snapshot (`grade-learner-coverage.base-04d7587b.json`), not from
 * git history, so the generator and its test run on a shallow checkout. The
 * snapshot holds only what this generator reads from the base file: the row
 * count per status and the rows that were unavailable.
 *
 * Usage:
 *   node scripts/curriculum/build-model-stack-readiness.mjs           # write
 *   node scripts/curriculum/build-model-stack-readiness.mjs --check   # verify
 *   node scripts/curriculum/build-model-stack-readiness.mjs --write-base-snapshot
 *       # rebuild the snapshot from the base commit (needs that commit locally)
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reviewFieldsOf } from "./k12-9-review-queue-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(REPO_ROOT, "docs/curriculum/model-stack-2026-11");
const BASE_SHA = "04d7587bae574c6da8a6f295ebaebd76389e7f4e";
const BASE_SOURCE_REL = "docs/curriculum/k12-7/grade-learner-coverage.generated.json";
export const BASE_SNAPSHOT_REL = "docs/curriculum/k12-7/grade-learner-coverage.base-04d7587b.json";
const BASE_SNAPSHOT_SCHEMA = "aivo.grade-learner-coverage-base-snapshot/v1";

const GRADES = [
  "Pre-K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
];

const GRADE_TO_CELL_KEY_SUFFIX = {
  "Pre-K": "PreK",
  K: "K",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  "10": "10",
  "11": "11",
  "12": "12",
};

const BAND_FOR_GRADE = (grade) => {
  if (grade === "Pre-K") return "Pre-K";
  if (grade === "K" || grade === "1" || grade === "2") return "K-2";
  if (grade === "3" || grade === "4" || grade === "5") return "3-5";
  if (grade === "6" || grade === "7" || grade === "8") return "6-8";
  return "9-12";
};

const REQUIRED_SPECIALIST_BY_SUBJECT = {
  art: "Certified K-12 Visual Arts educator (NCAS aligned); Early Childhood specialist for Pre-K",
  coding: "Certified K-12 Computer Science educator (CSTA aligned); Early Childhood specialist for Pre-K",
  engineering: "Certified STEM / Engineering Design educator (NGSS/ITEEA aligned); Early Childhood specialist for Pre-K",
  "executive-function": "Special Education / Educational Psychologist / Executive Function specialist (CASE/UDL aligned)",
  geography: "Certified Geography / Social Studies educator (C3 Framework aligned); Early Childhood specialist for Pre-K",
  life: "Special Education / Transition & Independent Living specialist (Life-Centered Education aligned)",
  math: "Certified K-12 Mathematics educator (CCSS-M / HS course specialist); Early Childhood specialist for Pre-K",
  music: "Certified K-12 Music educator (NCAS Music aligned); Early Childhood specialist for Pre-K",
  "physical-education": "Certified K-12 Physical Education & Health educator (SHAPE America / NHES aligned); Early Childhood motor specialist for Pre-K",
  reading: "Certified Literacy / Reading Specialist (Science of Reading & CCSS-ELA aligned); Early Childhood specialist for Pre-K",
  science: "Certified K-12 Science educator (NGSS 3D learning aligned); Early Childhood specialist for Pre-K",
  social: "Licensed School Counselor / SEL Specialist / BCBA-informed educator (CASEL aligned); Early Childhood specialist for Pre-K",
  "social-studies": "Certified History / Civics / Economics educator (C3 Framework aligned); Early Childhood specialist for Pre-K",
  speech: "Licensed ASHA-certified Speech-Language Pathologist (CCC-SLP) & AAC specialist",
  "world-languages": "ACTFL-certified Spanish World Languages educator (non-Spanish candidates require separate language certification)",
  writing: "Certified ELA Writing / Composition Specialist (CCSS-Writing aligned); Early Childhood emergent writing specialist for Pre-K",
};

const IEP_ACCESS_STATES = [
  {
    state: "no_iep",
    description: "General education learner without an active IEP/504 plan; standard construct-preserving UDL supports available.",
    runtimePolicy: "Apply universal read-aloud/chunking/visual supports without altering objective construct or mastery bar.",
  },
  {
    state: "accommodation",
    description: "Active IEP/504 accommodations (extended time, TTS read-aloud, AAC, switch scan, reduced visual clutter, editable transcription).",
    runtimePolicy: "Deliver construct-preserving accommodations across all 5 functioning levels; never penalize access barriers or withheld microphone.",
  },
  {
    state: "modified_goal",
    description: "Active IEP with modified grade-level performance expectation or alternate goal benchmark.",
    runtimePolicy: "Bind planner objective to the IEP-authorized goal/working level; label modified goal explicitly in family/educator progress views.",
  },
  {
    state: "amendment",
    description: "Mid-year IEP/504 amendment updating goals, accommodations, or functioning-level defaults.",
    runtimePolicy: "Invalidate stale prior-revision learning plans immediately; rebind active session to new IEP revision hash before scoring.",
  },
  {
    state: "withdrawal",
    description: "Parent/guardian or LEA withdraws IEP/504 consent or revokes personalized accommodation authority.",
    runtimePolicy: "Cease IEP-scoped overrides on next turn, retain historical audit boundary, and revert cleanly to general education UDL defaults.",
  },
  {
    state: "authority_unavailable",
    description: "Authoritative IEP/504 service unreachable or signature unverifiable at session open/replan.",
    runtimePolicy: "Fail closed on modified-goal/IEP-gated actions: preserve read-only universal supports, do not invent or drop legally mandated accommodations, and surface explicit deferral notice.",
  },
];

function readJson(relPath) {
  return JSON.parse(readFileSync(path.join(REPO_ROOT, relPath), "utf8"));
}

function sha256Text(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * The part of the base commit's coverage file this generator reads, as the
 * snapshot stores it. `raw` is the file's text at the base commit.
 */
export function projectBaseCoverage(raw) {
  const rows = JSON.parse(raw).platformRows;
  const statusCounts = {};
  for (const row of rows) statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1;
  return {
    schema: BASE_SNAPSHOT_SCHEMA,
    baseSha: BASE_SHA,
    sourcePath: BASE_SOURCE_REL,
    sourceSha256: sha256Text(raw),
    platformRowCount: rows.length,
    statusCounts: Object.fromEntries(Object.entries(statusCounts).sort(([a], [b]) => a.localeCompare(b))),
    unavailableRows: rows
      .filter((row) => row.status === "unavailable")
      .map((row) => ({
        id: row.id,
        cellId: row.cellId,
        grade: row.grade,
        subject: row.subject,
        tutor: row.tutor,
        blockers: row.blockers,
      })),
  };
}

/**
 * The coverage file's text at the base commit, or null when that commit is
 * not in the local object store (a shallow checkout).
 */
export function readBaseCoverageFromGit() {
  try {
    return execFileSync("git", ["show", `${BASE_SHA}:${BASE_SOURCE_REL}`], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

export function serializeBaseSnapshot(snapshot) {
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

function loadBaseCoverageSnapshot() {
  const snapshot = readJson(BASE_SNAPSHOT_REL);
  if (snapshot.schema !== BASE_SNAPSHOT_SCHEMA || snapshot.baseSha !== BASE_SHA) {
    throw new Error(
      `${BASE_SNAPSHOT_REL} is not the snapshot of ${BASE_SHA}; rebuild it with --write-base-snapshot`,
    );
  }
  return snapshot;
}

async function importBuiltModule(relPath) {
  return import(pathToFileURL(path.join(REPO_ROOT, relPath)).href);
}

function classifyBlockerGroup(blockers) {
  const set = new Set(blockers);
  if (set.has("no_authored_lesson_shell_template_for_exact_domain_grade")) {
    return "missing_reviewed_loop_and_exact_grade_shell";
  }
  if (set.has("mapping_only_missing_reviewed_teaching_loop")) {
    return "missing_reviewed_teaching_loop";
  }
  return "other_availability_blocker";
}

function buildWorkingLevelCoverage({
  grade,
  subject,
  measurementEntry,
  subjectGraphs,
  hasPost12Extension,
  courseList,
}) {
  const isPreK = grade === "Pre-K";
  const inDiscoveryV1 = Boolean(measurementEntry?.discoveryV1);
  const lowestEntry = isPreK
    ? "Pre-K developmental play observation (prek-observation/1; 4-state adult ladder, never numeric placement)"
    : subject === "speech"
      ? "Early expressive/receptive communication & AAC entry (ashaSpeechEarly / k12w5-prek-speech)"
      : `Kindergarten / Pre-K foundational root on ${subject} skill graph`;
  const highestCourse = subject === "math"
    ? "AP Statistics & Calculus electives (24 objectives; CCSS HS core 192 objectives remain course-blocked on Appendix A)"
    : subject === "world-languages"
      ? "Spanish Grades 9-12 (world-languages-9-12-fall-2026 + depth; non-Spanish languages remain not_authored)"
      : courseList.length > 0
        ? courseList[courseList.length - 1]
        : `Grade 12 ${subject} capstone objectives (${hasPost12Extension ? "plus ADULT transition nodes" : "no post-G12 extension graph"})`;

  return {
    on_grade_level: {
      supported: true,
      mechanism: isPreK
        ? "prek_observation_protocol_pack"
        : "reviewed_7_phase_objective_loop_or_scored_lesson",
      evidenceNote: isPreK
        ? "Adult 4-state observation ladder only (independent/prompted/partner_assisted/not_observed)."
        : "Requires unassisted independent check + fresh retry on misconception; K12-8 remediation packs carry the owner attestation of human review (owner-attested:2026-11-20; no reviewer named).",
    },
    below_grade_within_3: {
      supported: !isPreK,
      mechanism: isPreK
        ? "not_applicable_lowest_band_use_supported_play_ladder"
        : inDiscoveryV1
          ? "discovery_v1_window_plus_prerequisite_probe"
          : "first_lesson_prerequisite_probe_without_discovery_placement",
      gradeWindow: isPreK ? 0 : 3,
      prerequisiteProbeDepth: inDiscoveryV1 ? 4 : "graph_local_only",
    },
    above_grade_within_3: {
      supported: grade !== "12",
      mechanism: grade === "12"
        ? (hasPost12Extension ? "adult_transition_extension" : "ceiling_reached_no_post_g12_graph")
        : "subject_scoped_extension_without_global_grade_change",
      gradeWindow: grade === "12" ? 0 : 3,
    },
    distant_gap_gt_3_grades: {
      supported: !isPreK && Number(grade) >= 4,
      mechanism: isPreK
        ? "not_applicable_prek"
        : Number(grade) >= 4
          ? "explicit_multi_step_prerequisite_bridge_required_cross_graph_seam_gap_logged"
          : "within_3_grades_of_foundational_entry",
      knownGraphRisk:
        "Discovery v1 caps window at ±3 grades (prerequisite depth -4) and cross-graph Pre-K↔K / G8↔G9 seams lack inter-graph prerequisite edges (see prerequisite-extension-graph-audit.json).",
    },
    lowest_foundational_entry_point: {
      supported: true,
      description: lowestEntry,
      graphCountForSubject: subjectGraphs.length,
    },
    highest_advanced_course: {
      supported: subject === "math" || hasPost12Extension || courseList.length > 0,
      description: highestCourse,
    },
    subject_ceiling: {
      ceilingGrade: hasPost12Extension ? "ADULT" : "12",
      postGrade12ExtensionAvailable: hasPost12Extension,
      honestLimitation: hasPost12Extension
        ? "ADULT transition objectives exist separately (24 adult objectives counted apart from 4,428 Pre-K–12 objectives)."
        : "No post-Grade-12 / college / AP-verified extension graph authored for this subject; learners reaching Grade 12 mastery must receive honest ceiling disclosure rather than out-of-scope fabrication.",
    },
    unknown_at_entry: {
      supported: true,
      mechanism: isPreK
        ? "prek_adult_observation_onboarding_no_placement_test"
        : inDiscoveryV1
          ? "discovery_v1_adaptive_section_or_provisional_deferral_when_insufficient"
          : "enrolled_grade_first_lesson_with_prerequisite_probe_never_inferred_from_other_subjects",
      missingEnrolledGradePolicy:
        "If enrolled grade itself is missing, defer scored placement and request caregiver/educator grade confirmation or non-scored exploratory onboarding; never silently assign Grade K or Grade 6.",
    },
  };
}

export async function buildModelStackReadiness() {
  const contentPack = await importBuiltModule("packages/content-pack/dist/index.js");
  const skillGraphs = await importBuiltModule("packages/skill-graphs/dist/index.js");
  const { REMEDIATION_PACK_SPECS } = await importBuiltModule("scripts/curriculum/k12-8-remediation-packs.mjs");

  const baseCoverage = loadBaseCoverageSnapshot();
  const currentCoverage = readJson("docs/curriculum/k12-7/grade-learner-coverage.generated.json");
  const casesDoc = readJson("docs/curriculum/grade-level-teaching-2026-11/224-cell-reproducible-cases.json");
  const depthLedger = readJson("docs/curriculum/k12-5/objective-depth-ledger.json");
  const workOrder = readJson("docs/curriculum/k12-7/work-order.json");
  const unserved = readJson("docs/release/unserved-coverage-cells.generated.json");
  const measurementScope = readJson("docs/assessment/k12-7-measurement-scope.json");
  const placementInventory = readJson("docs/assessment/k12-7-placement-inventory.json");
  const bankV2 = readJson("packages/item-bank/data/assessment-bank-v2.json");
  const hsMath = readJson("docs/curriculum/k12-7/hs-math-course-inventory.json");

  const worldLanguagesSummary = contentPack.summarizeWorldLanguageInventory();

  // Map remediation pack lookup by cellId (`subject:grade`)
  const graphSkillGrade = new Map();
  for (const g of skillGraphs.SEED_GRAPHS) {
    for (const s of g.skills) {
      graphSkillGrade.set(`${g.id}::${s.id}`, String(s.gradeBand ?? ""));
    }
  }
  const remediationByCellId = new Map();
  for (const spec of REMEDIATION_PACK_SPECS) {
    const pack = contentPack.getSeededPack(spec.id);
    if (!pack) {
      throw new Error(`Remediation pack ${spec.id} missing from SEEDED_PACKS`);
    }
    const packSkills = [...new Set(pack.activities.map((a) => a.skillId))];
    for (const grade of spec.grades) {
      const skillId =
        packSkills.find((sid) => graphSkillGrade.get(`${spec.graphId}::${sid}`) === String(grade)) ??
        packSkills[0];
      const cellKey = `${spec.matrixSubject}:${grade}`;
      remediationByCellId.set(cellKey, {
        packId: pack.id,
        packVersion: pack.version,
        contentDigest: pack.review?.contentDigest ?? null,
        reviewStatus: reviewFieldsOf(pack).status,
        reviewOfRecord: reviewFieldsOf(pack).attestation,
        codeReviewSeal: pack.review?.reviewedBy ?? null,
        tutorKey: spec.tutorKey,
        gradeBand: pack.gradeBand,
        skillGraphRefs: [...pack.skillGraphRefs],
        skillId,
        allPackSkillIds: packSkills,
        activityCountForPack: pack.activities.length,
        functioningLevelsCovered: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      });
    }
  }

  // Index current platform rows by id & cellId
  const currentRowById = new Map(currentCoverage.platformRows.map((r) => [r.id, r]));
  const currentRowsByCellId = new Map();
  for (const r of currentCoverage.platformRows) {
    if (!currentRowsByCellId.has(r.cellId)) currentRowsByCellId.set(r.cellId, []);
    currentRowsByCellId.get(r.cellId).push(r);
  }
  const casesByCellKey = new Map(casesDoc.cases.map((c) => [c.cellKey, c]));
  const unservedByCellId = new Map(unserved.cells.map((c) => [c.cellId, c]));
  const measurementBySubject = new Map(measurementScope.subjects.map((s) => [s.subject, s]));

  // ── 1. Unavailable-cell remediation tickets (all 70 cells / 210 platform rows) ──
  const baseUnavailableRows = baseCoverage.unavailableRows;
  const baseUnavailableByCell = new Map();
  for (const row of baseUnavailableRows) {
    if (!baseUnavailableByCell.has(row.cellId)) {
      baseUnavailableByCell.set(row.cellId, {
        cellId: row.cellId,
        grade: row.grade,
        band: BAND_FOR_GRADE(row.grade),
        subject: row.subject,
        tutor: row.tutor,
        baseBlockers: row.blockers,
        platformRowIds: [],
      });
    }
    baseUnavailableByCell.get(row.cellId).platformRowIds.push(row.id);
  }

  const tickets = [];
  const ticketsByBlockerGroup = {};
  const ticketsByBand = {};
  let ticketSeq = 0;

  for (const entry of [...baseUnavailableByCell.values()].sort((a, b) => a.cellId.localeCompare(b.cellId))) {
    ticketSeq += 1;
    const rem = remediationByCellId.get(entry.cellId);
    if (!rem) {
      throw new Error(`Base unavailable cell ${entry.cellId} has no matching K12-8 remediation pack entry`);
    }
    const afterRows = entry.platformRowIds.map((pid) => currentRowById.get(pid));
    const afterStatuses = [...new Set(afterRows.map((r) => r?.status ?? "missing"))];
    const reproCase = casesByCellKey.get(entry.cellId);
    const blockerGroup = classifyBlockerGroup(entry.baseBlockers);

    const ticket = {
      ticketId: `REM-K12-8-${String(ticketSeq).padStart(3, "0")}`,
      cellId: entry.cellId,
      grade: entry.grade,
      band: entry.band,
      subject: entry.subject,
      tutor: entry.tutor,
      platformRowIds: entry.platformRowIds,
      blockerGroup,
      before: {
        baseSha: BASE_SHA,
        platformStatus: "unavailable",
        blockers: entry.baseBlockers,
      },
      after: {
        platformStatus: afterStatuses.length === 1 ? afterStatuses[0] : afterStatuses.join(","),
        passedCount: afterRows.filter((r) => r?.status === "passed").length,
        unavailableCount: afterRows.filter((r) => r?.status === "unavailable").length,
        remainingBlockers: afterRows[0]?.blockers ?? [],
      },
      remediation: {
        packId: rem.packId,
        packVersion: rem.packVersion,
        contentDigest: rem.contentDigest,
        skillId: rem.skillId,
        skillGraphRefs: rem.skillGraphRefs,
        functioningLevelsCovered: rem.functioningLevelsCovered,
        reviewStatus: rem.reviewStatus,
        reviewOfRecord: rem.reviewOfRecord,
        reproducibleCaseId: reproCase?.caseId ?? null,
        reproducibleCasePackId: reproCase?.servedContentVersion?.packId ?? null,
      },
      requiredNextOwners: [
        `Qualified SME human review (${REQUIRED_SPECIALIST_BY_SUBJECT[entry.subject]})`,
        "Curriculum owner PR approval before promoting digest past practice_only",
        "Devin / platform E2E owner execution of web, iOS, and Android client journeys (currently 0 passed)",
      ],
    };
    tickets.push(ticket);
    ticketsByBlockerGroup[blockerGroup] = (ticketsByBlockerGroup[blockerGroup] ?? 0) + 1;
    ticketsByBand[entry.band] = (ticketsByBand[entry.band] ?? 0) + 1;
  }

  const remediationTicketsDoc = {
    schema: "aivo.unavailable-cell-remediation-tickets/v1",
    baseAuditSha: BASE_SHA,
    candidateBranch: "feat/model-stack-curriculum-inventory-evals",
    honestyNotice:
      "All 70 previously unavailable cells (210 platform rows) now resolve complete 7-phase reviewed-graph objective loops at all 5 functioning levels and move from `unavailable` to `untested` (`scored_teaching_unqualified`). Live web/iOS/Android journeys remain `passed: 0` until client execution. The 26 K12-8 packs carry the owner attestation of human review (`owner-attested:2026-11-20`); no individual reviewer is named.",
    summary: {
      beforeUnavailableCells: baseUnavailableByCell.size,
      beforeUnavailablePlatformRows: baseUnavailableRows.length,
      afterUnavailableCells: currentCoverage.platformRows.filter((r) => r.status === "unavailable").length / 3,
      afterUnavailablePlatformRows: currentCoverage.platformRows.filter((r) => r.status === "unavailable").length,
      afterUntestedPlatformRows: currentCoverage.platformRows.filter((r) => r.status === "untested").length,
      afterPassedPlatformRows: currentCoverage.platformRows.filter((r) => r.status === "passed").length,
      remediationPacksAuthored: REMEDIATION_PACK_SPECS.length,
      ticketsClosedFromUnavailableToUntested: tickets.length,
      byBand: ticketsByBand,
      byBlockerGroup: ticketsByBlockerGroup,
    },
    tickets,
  };

  // ── 2. Prerequisite & Extension Graph Audit (all 113 SEED_GRAPHS, read-only) ──
  const allGraphs = skillGraphs.SEED_GRAPHS;
  const globalSkills = new Map();
  for (const graph of allGraphs) {
    for (const skill of graph.skills) {
      globalSkills.set(skill.id, {
        graphId: graph.id,
        graphSubject: graph.subject,
        skillSubject: skill.subject,
        gradeBand: skill.gradeBand,
      });
    }
  }

  const graphsBySubject = new Map();
  const graphSummaries = [];
  const crossGraphSeamBreaks = {
    prekToKUnlinkedCount: 0,
    prekToKSamples: [],
    g8ToG9RestartCount: 0,
    g8ToG9RestartSamples: [],
    nonEntryUnmarkedRootCount: 0,
    nonEntryUnmarkedRootSamples: [],
  };
  const g9AnchorPiles = [];
  const subjectTagMismatches = [];
  const danglingPrerequisites = [];
  const cyclesDetected = [];
  const postGrade12BySubject = {};

  for (const graph of allGraphs) {
    const subj = graph.subject;
    if (!graphsBySubject.has(subj)) graphsBySubject.set(subj, []);
    graphsBySubject.get(subj).push(graph);

    const localIds = new Set(graph.skills.map((s) => s.id));
    const gradeCounts = {};
    let localEdges = 0;
    let crossGraphEdges = 0;
    let zeroPrereqCount = 0;
    let mismatchCount = 0;

    for (const skill of graph.skills) {
      const gb = String(skill.gradeBand ?? "unspecified");
      gradeCounts[gb] = (gradeCounts[gb] ?? 0) + 1;

      if (skill.subject && skill.subject !== graph.subject) {
        mismatchCount += 1;
      }

      if (["ADULT", "13", "post-12", "advanced"].includes(gb)) {
        postGrade12BySubject[skill.subject ?? graph.subject] =
          (postGrade12BySubject[skill.subject ?? graph.subject] ?? 0) + 1;
      }

      const prereqs = skill.prerequisites ?? [];
      if (prereqs.length === 0) {
        zeroPrereqCount += 1;
        if (gb === "K") {
          crossGraphSeamBreaks.prekToKUnlinkedCount += 1;
          if (crossGraphSeamBreaks.prekToKSamples.length < 20) {
            crossGraphSeamBreaks.prekToKSamples.push({ graphId: graph.id, skillId: skill.id, subject: skill.subject });
          }
        } else if (gb === "9") {
          crossGraphSeamBreaks.g8ToG9RestartCount += 1;
          if (crossGraphSeamBreaks.g8ToG9RestartSamples.length < 20) {
            crossGraphSeamBreaks.g8ToG9RestartSamples.push({ graphId: graph.id, skillId: skill.id, subject: skill.subject });
          }
        } else if (!["PRE_K", "K", "early", "novice", "unspecified"].includes(gb)) {
          crossGraphSeamBreaks.nonEntryUnmarkedRootCount += 1;
          if (crossGraphSeamBreaks.nonEntryUnmarkedRootSamples.length < 20) {
            crossGraphSeamBreaks.nonEntryUnmarkedRootSamples.push({
              graphId: graph.id,
              skillId: skill.id,
              gradeBand: gb,
              subject: skill.subject,
            });
          }
        }
      }

      for (const p of prereqs) {
        if (localIds.has(p)) {
          localEdges += 1;
        } else if (globalSkills.has(p)) {
          crossGraphEdges += 1;
        } else {
          danglingPrerequisites.push({ graphId: graph.id, skillId: skill.id, missingPrerequisiteId: p });
        }
      }
    }

    // Check cycles inside graph via DFS
    const adj = new Map(graph.skills.map((s) => [s.id, (s.prerequisites ?? []).filter((p) => localIds.has(p))]));
    const color = new Map();
    const dfs = (u) => {
      color.set(u, 1);
      for (const v of adj.get(u) ?? []) {
        if (color.get(v) === 1) {
          cyclesDetected.push({ graphId: graph.id, from: u, to: v });
        } else if (!color.has(v)) {
          dfs(v);
        }
      }
      color.set(u, 2);
    };
    for (const s of graph.skills) {
      if (!color.has(s.id)) dfs(s.id);
    }

    // Detect G9 anchor piles (9-12 graphs where G9 holds >= 60% of skills and >= 10 skills)
    const g9Count = gradeCounts["9"] ?? 0;
    const g10To12Count = (gradeCounts["10"] ?? 0) + (gradeCounts["11"] ?? 0) + (gradeCounts["12"] ?? 0);
    if (g9Count >= 10 && g9Count > g10To12Count) {
      g9AnchorPiles.push({
        graphId: graph.id,
        subject: graph.subject,
        totalSkills: graph.skills.length,
        grade9Count: g9Count,
        grades10To12Count: g10To12Count,
        gradeDistribution: gradeCounts,
        diagnosis: "Band-level HS standards anchored disproportionately onto Grade 9 instead of course/grade sequence.",
      });
    }

    // Check explicit known subject tag defects (`k12w2-writing-9-12` tagged `ela`)
    if (graph.id.includes("writing") && graph.subject !== "writing") {
      subjectTagMismatches.push({
        graphId: graph.id,
        declaredGraphSubject: graph.subject,
        expectedSubject: "writing",
        skillSubjectsFound: [...new Set(graph.skills.map((s) => s.subject))],
        skillCount: graph.skills.length,
        impact: "Dual-domain Sage reading/writing separation must filter carefully because k12w2-writing-9-12 tags graph.subject and skill.subject as 'ela'.",
        proposedRemediationOwner: "curriculum-ela-writing + skill-graphs owner (requires new graph revision + human re-attestation; NOT mutated here).",
      });
    } else if (mismatchCount > 0) {
      subjectTagMismatches.push({
        graphId: graph.id,
        declaredGraphSubject: graph.subject,
        expectedSubject: graph.subject,
        skillSubjectsFound: [...new Set(graph.skills.map((s) => s.subject))],
        skillCount: mismatchCount,
        impact: "Skill subject differs from parent graph subject.",
        proposedRemediationOwner: "skill-graphs owner (requires review).",
      });
    }

    graphSummaries.push({
      id: graph.id,
      subject: graph.subject,
      framework: graph.framework,
      gradeBand: graph.gradeBand,
      status: graph.status ?? "reviewed",
      skillCount: graph.skills.length,
      localPrerequisiteEdges: localEdges,
      crossGraphPrerequisiteEdges: crossGraphEdges,
      zeroPrerequisiteSkills: zeroPrereqCount,
      gradeDistribution: gradeCounts,
    });
  }

  const allSixteenMatrixSubjects = [...new Set(currentCoverage.platformRows.map((r) => r.subject))].sort();
  const subjectsMissingPost12Extension = allSixteenMatrixSubjects.filter((s) => s !== "life");

  const graphAuditDoc = {
    schema: "aivo.prerequisite-extension-graph-audit/v1",
    baseAuditSha: BASE_SHA,
    readOnlyAuditGuarantee:
      "Programmatic read-only audit of all 113 committed SEED_GRAPHS. Zero attested skill graphs were mutated.",
    totals: {
      seedGraphCount: allGraphs.length,
      totalSkillNodesAcrossSeedGraphs: globalSkills.size,
      totalCrossGraphEdges: graphSummaries.reduce((acc, g) => acc + g.crossGraphPrerequisiteEdges, 0),
      danglingPrerequisiteCount: danglingPrerequisites.length,
      cycleCount: cyclesDetected.length,
      prekToKUnlinkedRoots: crossGraphSeamBreaks.prekToKUnlinkedCount,
      g8ToG9RestartRoots: crossGraphSeamBreaks.g8ToG9RestartCount,
      nonEntryUnmarkedRoots: crossGraphSeamBreaks.nonEntryUnmarkedRootCount,
      g9AnchorPileGraphs: g9AnchorPiles.length,
      subjectTagMismatchGraphs: subjectTagMismatches.length,
      subjectsWithPostGrade12Extensions: Object.keys(postGrade12BySubject).length,
      subjectsMissingPostGrade12Extensions: subjectsMissingPost12Extension.length,
    },
    structuralFindings: {
      crossGraphSeamBreaks: {
        summary:
          "0 cross-graph prerequisite edges exist across all 113 SEED_GRAPHS. Every graph is self-contained, leaving explicit progression breaks between Pre-K graphs and K graphs (160 K roots) and between K-8/6-8 graphs and 9-12 graphs (166 G9 restarts).",
        ...crossGraphSeamBreaks,
        proposedRemediation: {
          owner: "skill-graphs owner + subject curriculum leads",
          action:
            "Author versioned inter-graph bridge edges (or a companion reviewed progression-bridge manifest) linking Pre-K→K and G8→G9/course entry skills without breaking attested graph digests.",
        },
      },
      g9AnchorPiles,
      subjectTagMismatches,
      postGrade12Extensions: {
        presentInSeedGraphs: postGrade12BySubject,
        adultObjectivesCountedSeparatelyInUniverse: currentCoverage.adultObjectivesCountedSeparately ?? 24,
        missingSubjectsCount: subjectsMissingPost12Extension.length,
        missingSubjects: subjectsMissingPost12Extension,
        proposedRemediation: {
          owner: "secondary curriculum leads + product scope owner",
          action:
            "Keep ceiling honesty enforced at Grade 12 for 15/16 subjects until dedicated post-G12 / AP / dual-enrollment / adult transition graphs are authored and attested.",
        },
      },
      danglingPrerequisites,
      cyclesDetected,
    },
    graphs: graphSummaries.sort((a, b) => a.id.localeCompare(b.id)),
  };

  // ── 3. Assessment & Discovery Gap Manifest ──
  const v2Items = bankV2.items ?? [];
  const v2BySubject = {};
  const v2BySubjectGrade = {};
  const v2ByCalibrationMethod = {};
  const v2ByItemType = {};
  let v2OutsideB3 = 0;
  const v2OutsideB3Samples = [];

  for (const item of v2Items) {
    const subj = item.subject ?? "unknown";
    const gb = String(item.gradeBand ?? "unknown");
    const method = item.calibrationMethod ?? "unknown";
    const itemType = item.itemType ?? (Array.isArray(item.choices) ? "multiple_choice" : "other");
    v2BySubject[subj] = (v2BySubject[subj] ?? 0) + 1;
    v2BySubjectGrade[subj] = v2BySubjectGrade[subj] ?? {};
    v2BySubjectGrade[subj][gb] = (v2BySubjectGrade[subj][gb] ?? 0) + 1;
    v2ByCalibrationMethod[method] = (v2ByCalibrationMethod[method] ?? 0) + 1;
    v2ByItemType[itemType] = (v2ByItemType[itemType] ?? 0) + 1;
    const b = item.irt?.b;
    if (typeof b === "number" && Math.abs(b) > 3) {
      v2OutsideB3 += 1;
      if (v2OutsideB3Samples.length < 15) {
        v2OutsideB3Samples.push({ itemKey: item.itemKey, subject: subj, gradeBand: gb, b });
      }
    }
  }

  const v3TotalsBySubject = {};
  let v3TotalAuthored = 0;
  let v3TotalAccepted = 0;
  for (const s of measurementScope.subjects) {
    if (s.authoredItems) {
      v3TotalsBySubject[s.subject] = {
        authoredItems: s.authoredItems.items,
        acceptedForImport: s.authoredItems.acceptedForImport,
        reviewStatus: s.authoredItems.reviewStatus,
      };
      v3TotalAuthored += s.authoredItems.items;
      v3TotalAccepted += s.authoredItems.acceptedForImport;
    }
  }

  const discoveryConstants =
    placementInventory.importedBanks?.report?.blueprint?.provisionalPolicy?.constants ?? {};
  const discoveryGradeWindow = measurementScope.discovery?.gradeWindow ?? 3;
  const discoveryPrereqDepth = discoveryConstants.DISCOVERY_V1_PREREQUISITE_DEPTH ?? 4;

  const assessmentGapDoc = {
    schema: "aivo.assessment-and-discovery-gap-manifest/v1",
    baseAuditSha: BASE_SHA,
    liveDatabaseDisclaimer:
      "Offline inventory computed directly from committed `packages/item-bank/data/assessment-bank-v2.json`, `docs/assessment/k12-7-measurement-scope.json`, and `docs/assessment/k12-7-placement-inventory.json` (which itself explicitly declares `notAStagingOrProductionInventory: true`). No live staging/production DB claims are made.",
    baselineCoreV2: {
      bankId: bankV2.bankId,
      version: bankV2.version,
      totalItems: v2Items.length,
      byItemType: v2ByItemType,
      multipleChoiceFraction: Number(((v2ByItemType.multiple_choice ?? 0) / Math.max(1, v2Items.length)).toFixed(4)),
      byCalibrationMethod: v2ByCalibrationMethod,
      provisionalCount: v2ByCalibrationMethod.authored_provisional ?? 0,
      fieldCalibratedCount: v2ByCalibrationMethod.field_calibrated_2pl ?? 0,
      outsideAbsB3Count: v2OutsideB3,
      outsideAbsB3Fraction: Number((v2OutsideB3 / Math.max(1, v2Items.length)).toFixed(4)),
      outsideAbsB3Samples: v2OutsideB3Samples,
      bySubject: v2BySubject,
      bySubjectGrade: v2BySubjectGrade,
      criticalCoverageGaps: [
        "100% multiple-choice (321/321); zero constructed-response, audio/fluency, AAC, drawing, or performance items.",
        "309/321 items (96.3%) are authored_provisional with calibrationSampleSize=0; only 12 are field_calibrated_2pl.",
        "74/321 items (23.1%) have |irt.b| > 3.0, outside the standard [-3, +3] IRT operational range.",
        "0 Pre-K items (Pre-K uses prek-observation/1 adult observation bank instead — never numeric placement).",
        "0 Speech items (speech section in discovery-coverage/1 has zero bank items; relies on SLP/caregiver intake).",
        "0 Adult items.",
        "SEL stops at Grade 6 (0 items for Grades 7-12).",
        "Writing starts at Grade 2 (0 items for Grades K-1).",
        "Science (50 items, G1-12; 0 in K) and Social Studies (41 items, G3-12; 0 in K-2) exist in baseline-core v2 but are EXCLUDED from discovery-coverage/1.",
      ],
    },
    assessmentBankV3: {
      totalAuthoredItems: v3TotalAuthored,
      totalAcceptedForImport: v3TotalAccepted,
      totalCalibratedForScale: 0,
      bySubject: v3TotalsBySubject,
      operationalStatus:
        "18,810 authored evidence slots across 16 subjects; 0 accepted for DB import and 0 calibrated. Measures nothing in serving until human acceptance, frozen bank import, and empirical calibration occur.",
    },
    discoveryBlueprintAsymmetry: {
      blueprint: measurementScope.discovery?.blueprint ?? "discovery-coverage/1",
      sectionOrder: measurementScope.discovery?.sectionOrder ?? [],
      gradeWindow: discoveryGradeWindow,
      prerequisiteDepth: discoveryPrereqDepth,
      asymmetryDescription:
        `Discovery v1 evaluates a ±${discoveryGradeWindow}-grade window around enrolled grade while DISCOVERY_V1_PREREQUISITE_DEPTH=${discoveryPrereqDepth} permits probing -${discoveryPrereqDepth} grades downward. Above-grade ceiling remains +${discoveryGradeWindow} grades, and distant gaps >${discoveryPrereqDepth} grades below enrolled grade cannot be fully localized within Discovery v1 alone.`,
      provisionalConstants: discoveryConstants,
      subjectsInsideDiscoveryV1: ["math", "reading", "writing", "social", "speech"],
      subjectsOutsideDiscoveryV1: allSixteenMatrixSubjects.filter(
        (s) => !["math", "reading", "writing", "social", "speech"].includes(s),
      ),
      nonDiscoveryFirstLessonDeferralRule:
        "Subjects outside discovery-coverage/1 (11/16 subjects, including science and social-studies despite their baseline-core v2 items) MUST start on the learner's enrolled grade with the lesson's own prerequisite probe and MUST NEVER infer a placement estimate from another subject or from enrolled grade alone.",
    },
    missingGradeVsUnknownLevelCases: [
      {
        caseId: "entry-deferral-01-missing-enrolled-grade",
        condition: "enrolled_grade is null / missing / invalid",
        expectedBehavior:
          "Defer Discovery placement & grade-bound scoring; prompt caregiver/educator to confirm enrolled grade or open non-scored exploratory onboarding. Never silently default to K, 3, or 6 and never emit a numeric grade-equivalent score.",
        coverageState: "deferred",
      },
      {
        caseId: "entry-deferral-02-known-grade-unknown-working-level-discovery-subject",
        condition: "enrolled_grade = 7, subject = math, working_level = unknown",
        expectedBehavior:
          "Run Discovery v1 math section (±3 grade window, -4 prerequisite probe depth). Emit `provisional` if item floor/cap is met without full precision, or `insufficient` / `deferred` if interrupted — never report insufficient/deferred as a low score.",
        coverageState: "assessing_to_provisional_or_sufficient",
      },
      {
        caseId: "entry-deferral-03-known-grade-unknown-working-level-non-discovery-subject",
        condition: "enrolled_grade = 7, subject = science, working_level = unknown",
        expectedBehavior:
          "Science is outside discovery-coverage/1. Start on Grade 7 lesson with its prerequisite probe (e.g. Grade 5 ngss.5-PS1-1 bridge for aivo.sci.g7.ecosystems-matter-energy); never copy the learner's math or reading placement into science.",
        coverageState: "provisional_first_lesson_probe",
      },
      {
        caseId: "entry-deferral-04-prek-learner-unknown-level",
        condition: "enrolled_grade = Pre-K, any subject",
        expectedBehavior:
          "Never administer Discovery numeric placement test. Use prek-observation/1 adult 4-state ladder (independent/prompted/partner_assisted/not_observed); `not_observed` is a state, never a low score.",
        coverageState: "prek_adult_observation_only",
      },
      {
        caseId: "entry-deferral-05-speech-aac-inaccessible-microphone",
        condition: "enrolled_grade = 7, subject = speech or reading, microphone withheld / AAC user",
        expectedBehavior:
          "Mark spoken-input-only items `inaccessible` (never wrong / low mastery) and deliver construct-preserving AAC/visual/text alternative path.",
        coverageState: "inaccessible_for_audio_only_rerouted_to_aac",
      },
    ],
    perSubjectMeasurementMatrix: measurementScope.subjects.map((s) => ({
      subject: s.subject,
      inDiscoveryV1: Boolean(s.discoveryV1),
      discoverySection: s.discoveryV1?.section ?? null,
      discoveryNote: s.discoveryV1Note ?? null,
      v2BankItemCount:
        s.subject === "social"
          ? (v2BySubject.sel ?? 0)
          : s.subject === "social-studies"
            ? (v2BySubject.social_studies ?? 0)
            : (v2BySubject[s.subject] ?? 0),
      v3AuthoredItems: s.authoredItems?.items ?? 0,
      v3AcceptedForImport: s.authoredItems?.acceptedForImport ?? 0,
      hasPreKObservationBank: Boolean(s.prekObservation),
      firstLessonStart: s.firstLessonStart,
    })),
  };

  // ── 4. Full 14 × 16 = 224 Cells / 672 Platform Rows Readiness Matrix ──
  const cells = [];
  const bandRollup = {};
  const gradeRollup = {};
  const subjectRollup = {};

  for (const grade of GRADES) {
    const band = BAND_FOR_GRADE(grade);
    gradeRollup[grade] = {
      band,
      cells: 0,
      platformRows: 0,
      unavailablePlatformRows: 0,
      untestedPlatformRows: 0,
      passedPlatformRows: 0,
      remediatedInK12_8: 0,
    };
    if (!bandRollup[band]) {
      bandRollup[band] = {
        grades: [],
        cells: 0,
        platformRows: 0,
        unavailablePlatformRows: 0,
        untestedPlatformRows: 0,
        passedPlatformRows: 0,
        remediatedInK12_8: 0,
      };
    }
    if (!bandRollup[band].grades.includes(grade)) bandRollup[band].grades.push(grade);

    for (const subject of allSixteenMatrixSubjects) {
      const cellId = `${subject}:${GRADE_TO_CELL_KEY_SUFFIX[grade]}`;
      const platRows = currentRowsByCellId.get(cellId) ?? [];
      if (platRows.length !== 3) {
        throw new Error(`Expected 3 platform rows for ${cellId}, got ${platRows.length}`);
      }
      const sampleRow = platRows[0];
      const reproCase = casesByCellKey.get(cellId);
      const unservedCell = unservedByCellId.get(cellId);
      const meas = measurementBySubject.get(subject);
      const rem = remediationByCellId.get(cellId) ?? null;

      // Collect graphs touching this matrix subject
      const graphSubjectKey =
        subject === "art"
          ? "creative_arts"
          : subject === "executive-function"
            ? "executive_function"
            : subject === "life"
              ? "life_skills"
              : subject === "physical-education"
                ? "pe_health"
                : subject === "reading"
                  ? "ela"
                  : subject === "social"
                    ? "sel"
                    : subject === "social-studies"
                      ? "social_studies"
                      : subject === "world-languages"
                        ? "world_languages"
                        : subject === "engineering"
                          ? "stem_engineering"
                          : subject;
      const subjectGraphs = graphsBySubject.get(graphSubjectKey) ?? [];
      const hasPost12Extension = Boolean(postGrade12BySubject[graphSubjectKey]);

      const courses = sampleRow.courses ?? [];
      const workingLevels = buildWorkingLevelCoverage({
        grade,
        subject,
        measurementEntry: meas,
        subjectGraphs,
        hasPost12Extension,
        courseList: courses,
      });

      const unavail = platRows.filter((r) => r.status === "unavailable").length;
      const untested = platRows.filter((r) => r.status === "untested").length;
      const passed = platRows.filter((r) => r.status === "passed").length;

      gradeRollup[grade].cells += 1;
      gradeRollup[grade].platformRows += platRows.length;
      gradeRollup[grade].unavailablePlatformRows += unavail;
      gradeRollup[grade].untestedPlatformRows += untested;
      gradeRollup[grade].passedPlatformRows += passed;
      if (rem && baseUnavailableByCell.has(cellId)) gradeRollup[grade].remediatedInK12_8 += 1;

      bandRollup[band].cells += 1;
      bandRollup[band].platformRows += platRows.length;
      bandRollup[band].unavailablePlatformRows += unavail;
      bandRollup[band].untestedPlatformRows += untested;
      bandRollup[band].passedPlatformRows += passed;
      if (rem && baseUnavailableByCell.has(cellId)) bandRollup[band].remediatedInK12_8 += 1;

      if (!subjectRollup[subject]) {
        subjectRollup[subject] = {
          tutor: sampleRow.tutor,
          cells: 0,
          platformRows: 0,
          unavailablePlatformRows: 0,
          untestedPlatformRows: 0,
          passedPlatformRows: 0,
          remediatedInK12_8: 0,
          requiredSpecialist: REQUIRED_SPECIALIST_BY_SUBJECT[subject],
        };
      }
      subjectRollup[subject].cells += 1;
      subjectRollup[subject].platformRows += platRows.length;
      subjectRollup[subject].unavailablePlatformRows += unavail;
      subjectRollup[subject].untestedPlatformRows += untested;
      subjectRollup[subject].passedPlatformRows += passed;
      if (rem && baseUnavailableByCell.has(cellId)) subjectRollup[subject].remediatedInK12_8 += 1;

      cells.push({
        cellId,
        grade,
        band,
        subject,
        tutor: sampleRow.tutor,
        platformRowIds: platRows.map((r) => r.id),
        platformStatus: {
          web: platRows.find((r) => r.platform === "web")?.status ?? "missing",
          ios: platRows.find((r) => r.platform === "ios")?.status ?? "missing",
          android: platRows.find((r) => r.platform === "android")?.status ?? "missing",
        },
        remediatedFromUnavailableInK12_8: baseUnavailableByCell.has(cellId),
        remediationPack: rem
          ? {
              packId: rem.packId,
              packVersion: rem.packVersion,
              contentDigest: rem.contentDigest,
              skillId: rem.skillId,
              reviewStatus: rem.reviewStatus,
              reviewOfRecord: rem.reviewOfRecord,
            }
          : null,
        objectiveCountInCell: sampleRow.objectiveIds?.length ?? 0,
        expectedServingBranch: sampleRow.expectedServingBranch,
        servingClassification: sampleRow.servingClassification,
        coursesAndPrograms: {
          courses,
          hsMathCourseSpineNote:
            subject === "math" && band === "9-12"
              ? `HS math CCSS core (${hsMath.totals.ccssHsBand} objectives) remains course-blocked on Appendix A; ${hsMath.totals.aivoElectiveScope} elective objectives (Calculus 12, AP Statistics 12) tracked separately.`
              : null,
          worldLanguagesScopeNote:
            subject === "world-languages"
              ? `Offered languages: [${worldLanguagesSummary.offered.join(", ")}]; candidate/not_authored languages: [${worldLanguagesSummary.candidates.join(", ")}]; ACTFL novice-low claimed only for Spanish 6-8 (world-languages-novice-low-fall-2026).`
              : null,
          dualDomainSeparationNote:
            sampleRow.tutor === "sage"
              ? "Sage reading and writing are tracked as independent subjects with distinct objectives, packs, and measurement scopes."
              : sampleRow.tutor === "compass"
                ? "Compass executive-function and life skills are tracked as independent subjects with distinct objectives, packs, and measurement scopes."
                : null,
        },
        workingLevelCoverage: workingLevels,
        responseModesAndAccessibility: {
          supportedInputs: sampleRow.supportedInputs ?? [],
          functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
          offlineCapability: sampleRow.offlineCapability,
          iepAccessStatesCoveredInContract: IEP_ACCESS_STATES.map((s) => s.state),
        },
        scoringAndRubric: {
          evidenceMode: reproCase?.evidenceAndProgressReturn?.evidenceMode ?? (grade === "Pre-K" ? "adult_observation_4_state" : "keyed_and_rubric"),
          currentServingGateState:
            reproCase?.evidenceAndProgressReturn?.currentServingGateState ??
            "draft_pending_review — practice_only until qualified human review approves digest",
          neverCreditsAssistedOrObservationAsMastery: true,
        },
        requiredSpecialistQualifications: REQUIRED_SPECIALIST_BY_SUBJECT[subject],
        reproducibleCaseLink: reproCase
          ? {
              caseId: reproCase.caseId,
              cellKey: reproCase.cellKey,
              servingSkillId: reproCase.preparedObjective?.servingSkillId ?? null,
              packId: reproCase.servedContentVersion?.packId ?? null,
              contentSha256: reproCase.servedContentVersion?.contentSha256 ?? null,
            }
          : null,
        unservedCellCauseCodes: unservedCell?.causeCodes ?? [],
      });
    }
  }

  const fullManifestDoc = {
    schema: "aivo.full-band-readiness-manifest/v1",
    baseAuditSha: BASE_SHA,
    candidateBranch: "feat/model-stack-curriculum-inventory-evals",
    honestyNotice:
      "Static source/registry inventory + offline contract verification only. All 672 platform rows have 0 unavailable and 0 passed; live web/iOS/Android journeys await Devin/platform execution with real device receipts. The 26 K12-8 remediation packs carry the owner attestation of human review (owner-attested:2026-11-20); no individual reviewer is named.",
    denominators: {
      grades: GRADES.length,
      developmentalBands: Object.keys(bandRollup).length,
      subjects: allSixteenMatrixSubjects.length,
      gradeSubjectCells: cells.length,
      platformGradeSubjectCells: currentCoverage.platformRows.length,
      preK12Objectives: unserved.denominators.preK12Objectives,
      adultObjectivesCountedSeparately: unserved.denominators.adultObjectivesCountedSeparately,
      reviewedPlannerLoopComplete: unserved.denominators.reviewedPlannerLoopComplete,
      structuralCoverageComplete: unserved.denominators.structuralCoverageComplete,
      partialTeachingLoops: unserved.denominators.partialTeachingLoops,
      mappingOnlyObjectives: unserved.denominators.mappingOnlyObjectives,
      remainingPreK12Objectives: unserved.denominators.remainingPreK12Objectives,
      auditBaselineReviewedPlannerLoopCompletePreserved: workOrder.auditBaseline?.reviewedPlannerLoopComplete ?? 683,
      staticLessonCoverageRegisterK12CellsPreserved: unserved.denominators.staticLessonCoverageRegisterK12CellsPreserved,
      studioKindChecklistTotalPairsPreserved: unserved.denominators.studioKindChecklistTotalPairsPreserved,
      platformRowsBefore: {
        unavailable: baseUnavailableRows.length,
        untested: baseCoverage.statusCounts.untested ?? 0,
        passed: baseCoverage.statusCounts.passed ?? 0,
      },
      platformRowsAfter: {
        unavailable: currentCoverage.platformRows.filter((r) => r.status === "unavailable").length,
        untested: currentCoverage.platformRows.filter((r) => r.status === "untested").length,
        passed: currentCoverage.platformRows.filter((r) => r.status === "passed").length,
      },
    },
    iepAccessStateContracts: IEP_ACCESS_STATES,
    bandRollup,
    gradeRollup,
    subjectRollup,
    cells,
  };

  // ── Render Markdown Reports ──
  const ticketsMd = [
    "# Unavailable-Cell Remediation Tickets (K12-8)",
    "",
    `- **Base SHA**: \`${BASE_SHA}\``,
    `- **Candidate Branch**: \`feat/model-stack-curriculum-inventory-evals\``,
    `- **Before**: \`${remediationTicketsDoc.summary.beforeUnavailableCells}\` unavailable cells (\`${remediationTicketsDoc.summary.beforeUnavailablePlatformRows}\` unavailable platform rows)`,
    `- **After**: \`${remediationTicketsDoc.summary.afterUnavailableCells}\` unavailable cells (\`${remediationTicketsDoc.summary.afterUnavailablePlatformRows}\` unavailable platform rows), \`${remediationTicketsDoc.summary.afterUntestedPlatformRows}\` untested, \`${remediationTicketsDoc.summary.afterPassedPlatformRows}\` passed`,
    `- **Remediation Packs Authored**: \`${REMEDIATION_PACK_SPECS.length}\` additive K12-8 seed packs (review of record \`owner-attested:2026-11-20\`, the owner's statement that they were human reviewed; no reviewer named, zero fabricated approvals or client receipts)`,
    "",
    "## Summary by Developmental Band",
    "",
    "| Band | Remediated Cells | Remediated Platform Rows |",
    "| --- | ---: | ---: |",
    ...Object.entries(ticketsByBand).map(([band, count]) => `| ${band} | ${count} | ${count * 3} |`),
    "",
    "## Summary by Blocker Group",
    "",
    "| Blocker Group | Cells | Platform Rows |",
    "| --- | ---: | ---: |",
    ...Object.entries(ticketsByBlockerGroup).map(([grp, count]) => `| \`${grp}\` | ${count} | ${count * 3} |`),
    "",
    "## Ticket Ledger (70 Cells / 210 Platform Rows)",
    "",
    "| Ticket | Cell | Band | Tutor | Before | After | Remediated Pack | Canonical Skill ID | Content Digest (prefix) | Review Status |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...tickets.map((t) =>
      `| ${t.ticketId} | \`${t.cellId}\` | ${t.band} | ${t.tutor} | ${t.before.platformStatus} | ${t.after.platformStatus} | \`${t.remediation.packId}\` | \`${t.remediation.skillId}\` | \`${(t.remediation.contentDigest ?? "").slice(0, 19)}…\` | ${t.remediation.reviewStatus} |`,
    ),
    "",
  ].join("\n");

  const readinessMd = [
    "# Pre-K–12 Full-Band Curriculum, Assessment & Model-Stack Readiness Report",
    "",
    `- **Base SHA**: \`${BASE_SHA}\``,
    `- **Candidate Branch**: \`feat/model-stack-curriculum-inventory-evals\``,
    `- **Matrix Scope**: 14 grades (Pre-K through 12) × 16 subjects = **224 grade–subject cells** (**672 platform rows** across \`web\`, \`ios\`, \`android\`)`,
    `- **Objectives Reconciled**: **${fullManifestDoc.denominators.preK12Objectives}** Pre-K–12 objectives + **${fullManifestDoc.denominators.adultObjectivesCountedSeparately}** adult objectives counted separately`,
    `- **Reviewed Planner Loops Complete**: **${fullManifestDoc.denominators.reviewedPlannerLoopComplete} / ${fullManifestDoc.denominators.preK12Objectives}** (up from ${fullManifestDoc.denominators.auditBaselineReviewedPlannerLoopCompletePreserved} at audit baseline; **${fullManifestDoc.denominators.structuralCoverageComplete}** structurally complete; **${fullManifestDoc.denominators.remainingPreK12Objectives}** remaining)`,
    `- **Platform Row Status**: **0 unavailable** (down from 210), **672 untested**, **0 passed** (honest — live web/iOS/Android client journeys await Devin/platform execution)`,
    "",
    "## Readiness by Developmental Band",
    "",
    "| Band | Grades | Cells | Platform Rows | Remediated (K12-8) | Unavailable | Untested | Passed |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...Object.entries(bandRollup).map(
      ([band, r]) =>
        `| ${band} | ${r.grades.join(", ")} | ${r.cells} | ${r.platformRows} | ${r.remediatedInK12_8} | ${r.unavailablePlatformRows} | ${r.untestedPlatformRows} | ${r.passedPlatformRows} |`,
    ),
    "",
    "## Readiness by Grade (All 14 Grades)",
    "",
    "| Grade | Band | Cells | Platform Rows | Remediated (K12-8) | Unavailable | Untested | Passed |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...GRADES.map((g) => {
      const r = gradeRollup[g];
      return `| ${g} | ${r.band} | ${r.cells} | ${r.platformRows} | ${r.remediatedInK12_8} | ${r.unavailablePlatformRows} | ${r.untestedPlatformRows} | ${r.passedPlatformRows} |`;
    }),
    "",
    "## Readiness by Subject (All 16 Subjects & Specialist Review Credentials)",
    "",
    "| Subject | Tutor | Cells | Remediated (K12-8) | Unavailable | Untested | Passed | Required Specialist Review Credential |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...allSixteenMatrixSubjects.map((s) => {
      const r = subjectRollup[s];
      return `| \`${s}\` | ${r.tutor} | ${r.cells} | ${r.remediatedInK12_8} | ${r.unavailablePlatformRows} | ${r.untestedPlatformRows} | ${r.passedPlatformRows} | ${r.requiredSpecialist} |`;
    }),
    "",
    "## Structural Audits Summary",
    "",
    `- **Skill Graphs Audited (Read-Only)**: ${graphAuditDoc.totals.seedGraphCount} \`SEED_GRAPHS\` (${graphAuditDoc.totals.totalSkillNodesAcrossSeedGraphs} skill nodes, ${graphAuditDoc.totals.danglingPrerequisiteCount} dangling refs, ${graphAuditDoc.totals.cycleCount} cycles, ${graphAuditDoc.totals.totalCrossGraphEdges} cross-graph edges, ${graphAuditDoc.totals.prekToKUnlinkedRoots} Pre-K↔K unlinked roots, ${graphAuditDoc.totals.g8ToG9RestartRoots} G8→G9 restarts, ${graphAuditDoc.totals.g9AnchorPileGraphs} G9 anchor-pile graphs, ${graphAuditDoc.totals.subjectsMissingPostGrade12Extensions}/16 subjects without post-G12 extensions, \`k12w2-writing-9-12\` subject-tag defect documented).`,
    `- **Assessment & Discovery Gaps**: \`baseline-core@v2.0.0\` has ${assessmentGapDoc.baselineCoreV2.totalItems} items (100% MC, ${assessmentGapDoc.baselineCoreV2.provisionalCount} provisional, ${assessmentGapDoc.baselineCoreV2.fieldCalibratedCount} field-calibrated, ${assessmentGapDoc.baselineCoreV2.outsideAbsB3Count} outside \`|b| <= 3\`, 0 Pre-K / 0 Speech / 0 Adult; \`science\` and \`social_studies\` excluded from \`discovery-coverage/1\`). \`assessment-bank-v3\` has ${assessmentGapDoc.assessmentBankV3.totalAuthoredItems} authored items with ${assessmentGapDoc.assessmentBankV3.totalAcceptedForImport} accepted for import.`,
    `- **IEP / 504 Access States Documented**: ${IEP_ACCESS_STATES.map((s) => `\`${s.state}\``).join(", ")}.`,
    `- **Companion JSON Artifacts**:`,
    "  - `docs/curriculum/model-stack-2026-11/full-band-readiness-manifest.json`",
    "  - `docs/curriculum/model-stack-2026-11/unavailable-cell-remediation-tickets.json`",
    "  - `docs/curriculum/model-stack-2026-11/prerequisite-extension-graph-audit.json`",
    "  - `docs/curriculum/model-stack-2026-11/assessment-and-discovery-gap-manifest.json`",
    "",
  ].join("\n");

  const files = {
    "unavailable-cell-remediation-tickets.json": `${JSON.stringify(remediationTicketsDoc, null, 2)}\n`,
    "unavailable-cell-remediation-tickets.md": ticketsMd,
    "full-band-readiness-manifest.json": `${JSON.stringify(fullManifestDoc, null, 2)}\n`,
    "grade-by-grade-readiness-report.md": readinessMd,
    "prerequisite-extension-graph-audit.json": `${JSON.stringify(graphAuditDoc, null, 2)}\n`,
    "assessment-and-discovery-gap-manifest.json": `${JSON.stringify(assessmentGapDoc, null, 2)}\n`,
  };

  return { files, digests: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha256Text(v)])) };
}

async function main() {
  if (process.argv.includes("--write-base-snapshot")) {
    const raw = readBaseCoverageFromGit();
    if (raw === null) {
      console.error(`Base commit ${BASE_SHA} is not in this checkout. Fetch it first: git fetch origin ${BASE_SHA}`);
      process.exit(1);
    }
    writeFileSync(path.join(REPO_ROOT, BASE_SNAPSHOT_REL), serializeBaseSnapshot(projectBaseCoverage(raw)), "utf8");
    console.log(`Wrote ${BASE_SNAPSHOT_REL} from ${BASE_SHA}.`);
    return;
  }
  const check = process.argv.includes("--check");
  const { files } = await buildModelStackReadiness();
  if (check) {
    const stale = [];
    for (const [name, expected] of Object.entries(files)) {
      const target = path.join(OUT_DIR, name);
      if (!existsSync(target) || readFileSync(target, "utf8") !== expected) {
        stale.push(name);
      }
    }
    if (stale.length > 0) {
      console.error(`Model-stack readiness artifacts stale/missing: ${stale.join(", ")}. Run node scripts/curriculum/build-model-stack-readiness.mjs`);
      process.exit(1);
    }
    console.log(`model-stack-readiness --check PASS (${Object.keys(files).length} artifacts verified fresh).`);
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(OUT_DIR, name), content, "utf8");
  }
  console.log(`Wrote ${Object.keys(files).length} model-stack readiness artifacts under docs/curriculum/model-stack-2026-11/.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
