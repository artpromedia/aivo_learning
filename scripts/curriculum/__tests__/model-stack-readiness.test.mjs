import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  BASE_SNAPSHOT_REL,
  buildModelStackReadiness,
  projectBaseCoverage,
  readBaseCoverageFromGit,
  serializeBaseSnapshot,
} from "../build-model-stack-readiness.mjs";
import { REMEDIATION_PACK_SPECS } from "../k12-8-remediation-packs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const OUT_DIR = path.join(REPO_ROOT, "docs/curriculum/model-stack-2026-11");

test("Workstream 2 model-stack readiness artifacts match generator output (zero drift)", async () => {
  const { files } = await buildModelStackReadiness();
  for (const [name, expected] of Object.entries(files)) {
    const actual = readFileSync(path.join(OUT_DIR, name), "utf8");
    assert.equal(actual, expected, `${name} drifted from build-model-stack-readiness.mjs`);
  }
});

test("the base snapshot is internally consistent and needs no git history", () => {
  // The generator reads its "before" figures from this committed file, so it
  // runs on a shallow checkout (CI checks out one commit).
  const snapshot = JSON.parse(readFileSync(path.join(REPO_ROOT, BASE_SNAPSHOT_REL), "utf8"));
  assert.equal(snapshot.schema, "aivo.grade-learner-coverage-base-snapshot/v1");
  assert.match(snapshot.baseSha, /^[0-9a-f]{40}$/);
  assert.match(snapshot.sourceSha256, /^[0-9a-f]{64}$/);
  assert.equal(snapshot.platformRowCount, 672);
  assert.equal(
    Object.values(snapshot.statusCounts).reduce((sum, n) => sum + n, 0),
    snapshot.platformRowCount,
    "status counts add up to the row count",
  );
  assert.equal(snapshot.unavailableRows.length, snapshot.statusCounts.unavailable);
  assert.equal(new Set(snapshot.unavailableRows.map((row) => row.id)).size, snapshot.unavailableRows.length);
  for (const row of snapshot.unavailableRows) {
    assert.deepEqual(Object.keys(row), ["id", "cellId", "grade", "subject", "tutor", "blockers"]);
    assert.ok(Array.isArray(row.blockers) && row.blockers.length > 0, `${row.id} names its blockers`);
  }
});

test("the base snapshot equals what the base commit holds", (t) => {
  const raw = readBaseCoverageFromGit();
  if (raw === null) {
    t.skip("the base commit is not in this checkout (shallow clone); the snapshot's own checks still ran");
    return;
  }
  assert.equal(
    readFileSync(path.join(REPO_ROOT, BASE_SNAPSHOT_REL), "utf8"),
    serializeBaseSnapshot(projectBaseCoverage(raw)),
    `${BASE_SNAPSHOT_REL} differs from the base commit; rebuild it with --write-base-snapshot`,
  );
});

test("All 672 platform rows have 0 unavailable and honest 0 passed after K12-8 remediation", () => {
  const glc = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "docs/curriculum/k12-7/grade-learner-coverage.generated.json"), "utf8"),
  );
  assert.equal(glc.platformRows.length, 672);
  const unavailable = glc.platformRows.filter((r) => r.status === "unavailable");
  const passed = glc.platformRows.filter((r) => r.status === "passed");
  const untested = glc.platformRows.filter((r) => r.status === "untested");
  assert.equal(unavailable.length, 0, "Expected 0 unavailable platform rows across all 672 rows");
  assert.equal(passed.length, 0, "Expected 0 passed platform rows until live client journeys execute");
  assert.equal(untested.length, 672);
});

test("Unavailable-cell remediation tickets reconcile all 70 cells (210 platform rows) and 26 K12-8 packs honestly", () => {
  const doc = JSON.parse(
    readFileSync(path.join(OUT_DIR, "unavailable-cell-remediation-tickets.json"), "utf8"),
  );
  assert.equal(doc.schema, "aivo.unavailable-cell-remediation-tickets/v1");
  assert.equal(doc.summary.beforeUnavailableCells, 70);
  assert.equal(doc.summary.beforeUnavailablePlatformRows, 210);
  assert.equal(doc.summary.afterUnavailableCells, 0);
  assert.equal(doc.summary.afterUnavailablePlatformRows, 0);
  assert.equal(doc.summary.afterPassedPlatformRows, 0);
  assert.equal(doc.summary.remediationPacksAuthored, 26);
  assert.equal(doc.tickets.length, 70);
  assert.equal(REMEDIATION_PACK_SPECS.length, 26);

  const uniquePacks = new Set();
  for (const ticket of doc.tickets) {
    assert.equal(ticket.before.platformStatus, "unavailable");
    assert.equal(ticket.after.platformStatus, "untested");
    assert.equal(ticket.after.unavailableCount, 0);
    assert.equal(ticket.after.passedCount, 0);
    assert.equal(ticket.platformRowIds.length, 3);
    // Computed from the pack's release notes: the owner's dated attestation
    // of human review (2026-11-20). No reviewer is named.
    assert.equal(ticket.remediation.reviewStatus, "owner_attested");
    assert.equal(ticket.remediation.reviewOfRecord, "owner-attested:2026-11-20");
    assert.ok(ticket.remediation.contentDigest && ticket.remediation.contentDigest.length >= 32);
    assert.ok(ticket.remediation.skillId);
    assert.equal(ticket.remediation.functioningLevelsCovered.length, 5);
    uniquePacks.add(ticket.remediation.packId);
  }
  assert.equal(uniquePacks.size, 26);

  // Every K12-8 pack states its review of record: the owner's attestation of
  // 2026-11-20, and only that one. No individual reviewer is named, and no
  // pending-review wording remains.
  for (const spec of REMEDIATION_PACK_SPECS) {
    const src = readFileSync(
      path.join(REPO_ROOT, "packages/content-pack/src/seeds", `${spec.id}.ts`),
      "utf8",
    );
    assert.deepEqual(
      [...new Set(src.match(/owner-attested:\d{4}-\d{2}-\d{2}/g) ?? [])],
      ["owner-attested:2026-11-20"],
      `${spec.id}.ts must carry exactly the owner attestation of 2026-11-20`,
    );
    assert.ok(!/reviewer:[^;\n]*;\s?role:/.test(src), `${spec.id}.ts must not name an individual reviewer`);
    assert.ok(!/pending independent/i.test(src), `${spec.id}.ts must not keep pending-review wording`);
  }
});

test("Full-band readiness manifest reconciles 224 cells, 4,428 Pre-K–12 + 24 adult objectives, 8 working levels, and 6 IEP states", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(OUT_DIR, "full-band-readiness-manifest.json"), "utf8"),
  );
  assert.equal(manifest.schema, "aivo.full-band-readiness-manifest/v1");
  assert.equal(manifest.denominators.grades, 14);
  assert.equal(manifest.denominators.developmentalBands, 5);
  assert.equal(manifest.denominators.subjects, 16);
  assert.equal(manifest.denominators.gradeSubjectCells, 224);
  assert.equal(manifest.denominators.platformGradeSubjectCells, 672);
  assert.equal(manifest.denominators.preK12Objectives, 4428);
  assert.equal(manifest.denominators.adultObjectivesCountedSeparately, 24);
  assert.equal(manifest.denominators.platformRowsBefore.unavailable, 210);
  assert.equal(manifest.denominators.platformRowsAfter.unavailable, 0);
  assert.equal(manifest.denominators.platformRowsAfter.passed, 0);
  assert.equal(manifest.cells.length, 224);
  assert.deepEqual(
    manifest.iepAccessStateContracts.map((s) => s.state),
    ["no_iep", "accommodation", "modified_goal", "amendment", "withdrawal", "authority_unavailable"],
  );

  const requiredWorkingLevels = [
    "on_grade_level",
    "below_grade_within_3",
    "above_grade_within_3",
    "distant_gap_gt_3_grades",
    "lowest_foundational_entry_point",
    "highest_advanced_course",
    "subject_ceiling",
    "unknown_at_entry",
  ];
  for (const cell of manifest.cells) {
    for (const wl of requiredWorkingLevels) {
      assert.ok(wl in cell.workingLevelCoverage, `${cell.cellId} missing working level ${wl}`);
    }
    assert.ok(cell.reproducibleCaseLink?.caseId, `${cell.cellId} missing reproducibleCaseLink`);
    assert.ok(cell.requiredSpecialistQualifications.length > 10);
  }
});

test("Prerequisite & extension graph audit inspects all 113 SEED_GRAPHS read-only and surfaces structural defects", () => {
  const audit = JSON.parse(
    readFileSync(path.join(OUT_DIR, "prerequisite-extension-graph-audit.json"), "utf8"),
  );
  assert.equal(audit.schema, "aivo.prerequisite-extension-graph-audit/v1");
  assert.equal(audit.totals.seedGraphCount, 113);
  assert.equal(audit.totals.danglingPrerequisiteCount, 0);
  assert.equal(audit.totals.cycleCount, 0);
  assert.equal(audit.totals.totalCrossGraphEdges, 0);
  assert.ok(audit.totals.prekToKUnlinkedRoots > 0);
  assert.ok(audit.totals.g8ToG9RestartRoots > 0);
  assert.equal(audit.totals.subjectsMissingPostGrade12Extensions, 15);
  assert.ok(
    audit.structuralFindings.subjectTagMismatches.some((m) => m.graphId === "k12w2-writing-9-12"),
    "Must document k12w2-writing-9-12 subject tag defect without mutating attested graph",
  );
});

test("Assessment & discovery gap manifest preserves exact offline baseline-core v2 and v3 bank truths", () => {
  const gap = JSON.parse(
    readFileSync(path.join(OUT_DIR, "assessment-and-discovery-gap-manifest.json"), "utf8"),
  );
  assert.equal(gap.schema, "aivo.assessment-and-discovery-gap-manifest/v1");
  assert.equal(gap.baselineCoreV2.totalItems, 321);
  assert.equal(gap.baselineCoreV2.multipleChoiceFraction, 1);
  assert.equal(gap.baselineCoreV2.provisionalCount, 309);
  assert.equal(gap.baselineCoreV2.fieldCalibratedCount, 12);
  assert.equal(gap.baselineCoreV2.outsideAbsB3Count, 74);
  assert.equal(gap.baselineCoreV2.bySubject.speech ?? 0, 0);
  assert.equal(gap.assessmentBankV3.totalAuthoredItems, 18810);
  assert.equal(gap.assessmentBankV3.totalAcceptedForImport, 0);
  assert.equal(gap.discoveryBlueprintAsymmetry.gradeWindow, 3);
  assert.equal(gap.discoveryBlueprintAsymmetry.prerequisiteDepth, 4);
  assert.ok(gap.discoveryBlueprintAsymmetry.subjectsOutsideDiscoveryV1.includes("science"));
  assert.ok(gap.discoveryBlueprintAsymmetry.subjectsOutsideDiscoveryV1.includes("social-studies"));
  assert.ok(gap.missingGradeVsUnknownLevelCases.length >= 5);
});
