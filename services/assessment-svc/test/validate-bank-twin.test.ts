/**
 * Twin test: packages/item-bank/scripts/validate-bank-lib.mjs (the CI bank gate's rules,
 * plain node, no build) mirrors the serving-side constants it must agree
 * with — the readiness floors, the coverage blueprint `discovery-coverage/1`
 * and the contracts' response-mode vocabulary — and judges the v2 bank
 * exactly as `assessCoverageBlueprint` does, grade by grade. A bank that
 * passes CI therefore cannot be refused at serving time, and a gap CI warns
 * about is the same explicit state the service reports.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { RESPONSE_MODES } from "@aivo/aivo-intelligence-contracts";
import {
  assessCoverageBlueprint,
  GRADE_WINDOW,
  MIN_ITEMS_IN_WINDOW,
  MIN_SUBJECTS_IN_WINDOW,
} from "../src/services/baseline-bank-readiness.js";
import {
  COVERAGE_MEASURES,
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  sectionForBankSubject,
} from "../src/services/discovery-coverage-blueprint.js";
import { readBankJson } from "./helpers/bank-json-db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const validator: any = await import(
  pathToFileURL(path.resolve(here, "../../../packages/item-bank/scripts/validate-bank-lib.mjs")).href
);

test("validate-bank mirrors the readiness floors, the blueprint and the response-mode vocabulary", () => {
  assert.equal(validator.MIN_ITEMS_IN_WINDOW, MIN_ITEMS_IN_WINDOW);
  assert.equal(validator.MIN_SUBJECTS_IN_WINDOW, MIN_SUBJECTS_IN_WINDOW);
  assert.equal(validator.GRADE_WINDOW, GRADE_WINDOW);
  // The validator's blueprint report windows every section by the blueprint's own window.
  assert.equal(validator.GRADE_WINDOW, DISCOVERY_COVERAGE_BLUEPRINT_V1.gradeWindow);
  assert.equal(validator.BLUEPRINT_VERSION, DISCOVERY_COVERAGE_BLUEPRINT_V1.version);
  assert.deepEqual(validator.MEASURES, [...COVERAGE_MEASURES]);
  assert.deepEqual(validator.RESPONSE_MODES, [...RESPONSE_MODES]);
  assert.deepEqual(
    validator.BLUEPRINT_SECTIONS.map((s: any) => [s.key, s.measure, s.learnerTasks, s.minItems, s.prerequisiteDepth, s.gatesStart]),
    DISCOVERY_COVERAGE_BLUEPRINT_V1.sections.map((s) => [s.key, s.measure, s.learnerTasks, s.minItems, s.prerequisiteDepth, s.gatesStart]),
  );
  // The validator speaks raw bank subjects; each resolves to its section server-side.
  for (const s of validator.BLUEPRINT_SECTIONS) {
    for (const subject of s.subjects) assert.equal(sectionForBankSubject(subject), s.key, subject);
  }
  // Every other allowed subject is out of blueprint on both sides.
  const inBlueprint = new Set(validator.BLUEPRINT_SECTIONS.flatMap((s: any) => s.subjects));
  for (const subject of validator.SUBJECTS) {
    if (!inBlueprint.has(subject)) assert.equal(sectionForBankSubject(subject), null, subject);
  }
});

test("validate-bank and assessCoverageBlueprint agree on the v2 bank, grade by grade and section by section", () => {
  const bank = readBankJson();
  const report = validator.blueprintCoverageReport(bank.items);
  assert.deepEqual(report.errors, []);
  for (const { grade, sections } of report.grades) {
    const served = assessCoverageBlueprint(
      bank.items.map((it) => ({ subject: it.subject, gradeBand: it.gradeBand })),
      grade,
      DISCOVERY_COVERAGE_BLUEPRINT_V1,
    );
    for (const s of served.sections) {
      assert.equal(sections[s.section].availability, s.availability, `grade ${grade} ${s.section}`);
      assert.equal(sections[s.section].inWindow, s.inWindow, `grade ${grade} ${s.section}`);
      assert.deepEqual(sections[s.section].ladderMissing, s.ladder?.missing ?? [], `grade ${grade} ${s.section}`);
    }
  }
});
