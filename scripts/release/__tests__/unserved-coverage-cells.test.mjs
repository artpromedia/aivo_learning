import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computePreK12ServingCoverage,
  DEVELOPMENTAL_BANDS,
  GRADES,
  PLATFORMS,
  SUBJECTS,
} from "../unserved-coverage-cells.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

test("Pre-K–12 serving coverage preserves exact audit denominators and 224 grade×subject cells", () => {
  const report = computePreK12ServingCoverage({ repoRoot: REPO_ROOT });
  assert.equal(report.schema, "aivo.unserved-coverage-cells/v1");
  assert.equal(GRADES.length, 14);
  assert.equal(Object.keys(DEVELOPMENTAL_BANDS).length, 5);
  assert.equal(SUBJECTS.length, 16);
  assert.equal(PLATFORMS.length, 3);

  assert.equal(report.denominators.gradeSubjectCells, 224);
  assert.equal(report.denominators.platformGradeSubjectCells, 672);
  assert.equal(report.denominators.zeroAnchoredGradeSubjectCells, 16);
  assert.equal(report.denominators.preK12Objectives, 4428);
  assert.equal(report.denominators.adultObjectivesCountedSeparately, 24);
  assert.equal(report.denominators.reviewedPlannerLoopComplete, 4428);
  assert.equal(report.denominators.structuralCoverageComplete, 4428);
  assert.equal(report.denominators.partialTeachingLoops, 0);
  assert.equal(report.denominators.mappingOnlyObjectives, 0);
  assert.equal(report.denominators.remainingPreK12Objectives, 0);

  // Static lesson-coverage-register and studio-kind-checklist denominators stay untouched.
  assert.equal(report.denominators.staticLessonCoverageRegisterK12CellsPreserved, 208);
  assert.equal(report.denominators.studioKindChecklistTotalPairsPreserved, 168);
  const peCells = report.unservedCells.filter((cell) => cell.subject === "physical-education");
  assert.ok(peCells.length > 0);
  assert.ok(peCells.every((cell) => cell.tutor === "vigor"));
});

test("dual-domain tutors (Sage reading vs writing; Compass EF vs life) keep independent coverage and measurement scope", () => {
  const report = computePreK12ServingCoverage({ repoRoot: REPO_ROOT });
  const { sage, compass } = report.tutorDomainSeparation;

  assert.equal(sage.independentlyTracked, true);
  assert.notEqual(sage.readingObjectives, sage.writingObjectives);
  assert.notDeepEqual(sage.readingAuthoredShellGrades, sage.writingAuthoredShellGrades);

  assert.equal(compass.independentlyTracked, true);
  assert.notEqual(compass.executiveFunctionObjectives, compass.lifeSkillsObjectives);

  // Discovery v1 academic estimates apply only to math, reading, and writing — never science or speech/SEL.
  const mathG5 = report.cells.find((c) => c.cellId === "math:5");
  const sciG7 = report.cells.find((c) => c.cellId === "science:7");
  const speechG2 = report.cells.find((c) => c.cellId === "speech:2");
  assert.equal(mathG5.measurementScope.discoveryAcademicEstimate, true);
  assert.equal(sciG7.measurementScope.discoveryAcademicEstimate, false);
  assert.equal(speechG2.measurementScope.discoveryAcademicEstimate, false);
});

test("elementary benchmarks, middle-school science bridge, HS math course gap, and committed JSON are current", () => {
  const report = computePreK12ServingCoverage({ repoRoot: REPO_ROOT });
  const benchIds = report.g4BenchmarksAndBridges.elementaryBenchmarks.map((b) => `${b.tutor}:${b.skillId}:${b.studioKind}`);
  assert.deepEqual(benchIds, [
    "nova:ccss-math.3.NF.A.3a:fraction_ops",
    "sage:ccss-ela.1.RF.4c:phrase_reader",
  ]);

  assert.equal(
    report.g4BenchmarksAndBridges.middleSchoolScienceBridge.grade7TargetSkillId,
    "aivo.sci.g7.ecosystems-matter-energy",
  );
  assert.equal(
    report.g4BenchmarksAndBridges.middleSchoolScienceBridge.grade5PrerequisiteSkillId,
    "ngss.5-PS1-1",
  );

  const hsGap = report.g4BenchmarksAndBridges.secondaryMathCourseSpineGap;
  assert.equal(hsGap.releaseRowStatus, "blocked");
  assert.equal(hsGap.totalHsObjectives, 216);
  assert.equal(hsGap.ccssHsBandBlockedOnAppendixA, 192);
  assert.equal(hsGap.electiveCalculusObjectives, 12);
  assert.equal(hsGap.electiveApStatisticsObjectives, 12);

  // Every unserved cell names at least one concrete cause code.
  assert.ok(report.unservedCells.length > 0);
  for (const cell of report.unservedCells) {
    assert.ok(Array.isArray(cell.causeCodes) && cell.causeCodes.length > 0, `${cell.cellId} missing causeCodes`);
  }

  const committed = readFileSync(
    path.join(REPO_ROOT, "docs/release/unserved-coverage-cells.generated.json"),
    "utf8",
  );
  assert.equal(committed, `${JSON.stringify(report, null, 2)}\n`);
});

test("X-05: effectiveRuntimeConfiguration derives per-environment policy flags and keeps observed provenance separate", () => {
  const baseline = computePreK12ServingCoverage({ repoRoot: REPO_ROOT });
  const cfg = baseline.effectiveRuntimeConfiguration;
  const policy = JSON.parse(readFileSync(path.join(REPO_ROOT, "docs/release/adaptive-runtime-policy.json"), "utf8"));
  const expectedProdMode = policy.flags.find((f) => f.flag === "AIVO_LESSON_SCRIPT_MODE").production.value;
  const expectedStgMode = policy.flags.find((f) => f.flag === "AIVO_LESSON_SCRIPT_MODE").staging.value;

  assert.equal(cfg.lessonScriptMode, expectedProdMode);
  assert.equal(cfg.environments.production.lessonScriptMode, expectedProdMode);
  assert.equal(cfg.environments.staging.lessonScriptMode, expectedStgMode);
  assert.equal(cfg.observedServedProvenance.recorded, false);
  assert.equal(cfg.observedServedProvenance.source, "none");

  // Mutating a fixture flag must change the generated report per environment.
  const mutatedPolicy = structuredClone(policy);
  const modeFlag = mutatedPolicy.flags.find((f) => f.flag === "AIVO_LESSON_SCRIPT_MODE");
  const genFlag = mutatedPolicy.flags.find((f) => f.flag === "AIVO_FEATURE_GENERATED_LESSONS");
  modeFlag.production.value = "authored_only";
  genFlag.production.value = "false";
  modeFlag.staging.value = "llm_required";
  genFlag.staging.value = "true";

  const mutated = computePreK12ServingCoverage({ repoRoot: REPO_ROOT, runtimePolicyOverride: mutatedPolicy });
  assert.equal(mutated.effectiveRuntimeConfiguration.lessonScriptMode, "authored_only");
  assert.equal(mutated.effectiveRuntimeConfiguration.generatedLessonsEnabled, false);
  assert.equal(mutated.effectiveRuntimeConfiguration.environments.production.generatedLessonsPolicyEligible, false);
  assert.equal(mutated.effectiveRuntimeConfiguration.environments.staging.lessonScriptMode, "llm_required");
  assert.equal(mutated.effectiveRuntimeConfiguration.environments.staging.generatedLessonsPolicyEligible, true);
  assert.equal(mutated.effectiveRuntimeConfiguration.observedServedProvenance.recorded, false);
});

