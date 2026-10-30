import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { GRADES, PLATFORMS, buildLessonCoverage, gradesInSpan, loadInputs, renderMarkdown, templateDomains } from "../lesson-coverage-report.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const caps = [
  { tutor: "nova", subject: "math", gradeBands: ["K-2", "3-5", "6-8", "9-12"], readiness: "CONTENT_REVIEW_REQUIRED" },
  { tutor: "sage", subject: "reading", gradeBands: ["K-2", "3-5", "6-8", "9-12"], readiness: "CONTENT_REVIEW_REQUIRED" },
  { tutor: "sage", subject: "writing", gradeBands: ["K-2", "3-5", "6-8", "9-12"], readiness: "CONTENT_REVIEW_REQUIRED" },
];
const tpl = (id, tutorSlug, gradeBand, graphSkillIds = []) => ({ id, tutorSlug, version: 1, gradeBand, graphSkillIds, lesson: { title: id, steps: [] } });
const unsupported = () => ({ cellState: "unsupported", modalityState: "evaluated-limited", cellRef: null });

test("grade spans expand inclusively and reject garbage", () => {
  assert.deepEqual(gradesInSpan("K-2"), ["K", "1", "2"]);
  assert.deepEqual(gradesInSpan("9-12"), ["9", "10", "11", "12"]);
  assert.deepEqual(gradesInSpan("3"), ["3"]);
  assert.deepEqual(gradesInSpan("5-3"), []);
  assert.deepEqual(gradesInSpan(undefined), []);
  assert.deepEqual(gradesInSpan("13"), []);
});

test("dual-domain tutors split by declared graph skills, never double-count", () => {
  assert.deepEqual(templateDomains(tpl("r", "sage", "3", ["ccss-ela.3.RL.2"]), caps), ["reading"]);
  assert.deepEqual(templateDomains(tpl("w", "sage", "3", ["ccss-ela.3.W.1"]), caps), ["writing"]);
  assert.deepEqual(templateDomains(tpl("x", "sage", "3", []), caps), []);
});

test("cells keep intended, authored and serving separate; empty cells are expected-unavailable", () => {
  const report = buildLessonCoverage({
    templates: [tpl("nova.a", "nova", "3"), tpl("hw", "homework", "K-12")],
    capabilities: caps,
    coverageCellFor: unsupported,
    matrixVersion: "t",
  });
  assert.equal(report.totals.cellsPerPlatform, GRADES.length * caps.length);
  assert.equal(report.totals.registeredSubjectTemplates, 1, "homework frames are not subject coverage");
  const g3 = report.cells.find((c) => c.domain === "math" && c.grade === "3");
  assert.equal(g3.caseKind, "learning_candidate");
  assert.equal(g3.intended.advertised, true);
  const g4 = report.cells.find((c) => c.domain === "math" && c.grade === "4");
  assert.equal(g4.caseKind, "expected_unavailable");
  assert.equal(g4.intended.advertised, true, "advertised metadata never implies authored content");
  assert.ok(report.cells.every((c) => c.serving.effective === "unsupported"));
  assert.equal(report.launchDecision, "HOLD");
});

test("a static register never records an executed journey", () => {
  const report = buildLessonCoverage(loadInputs());
  assert.equal(report.totals.journeysExecuted, 0);
  for (const cell of report.cells) for (const p of PLATFORMS) assert.equal(cell.journey[p].status, "NOT_EXECUTED");
});

test("real inventory: 16 domains x 13 grades, no unattributed subject template", () => {
  const report = buildLessonCoverage(loadInputs());
  assert.equal(report.dimensions.domains.length, 16);
  assert.equal(report.totals.cellsPerPlatform, 208);
  assert.equal(report.totals.cellsAllPlatforms, 624);
  assert.deepEqual(report.unattributedTemplates, []);
  assert.equal(report.totals.servingSupported, 0, "update this only with a signed supported cell in the serving matrix");
  assert.ok(report.cells.every((c) => c.measuredPrepare && c.measuredPrepare.enforce !== null), "every cell joins the BX05 prepare measurement");
});

test("committed register is current", () => {
  const report = buildLessonCoverage(loadInputs());
  assert.equal(readFileSync(resolve(ROOT, "docs/release/lesson-coverage-register.json"), "utf8"), JSON.stringify(report, null, 2) + "\n");
  assert.equal(readFileSync(resolve(ROOT, "docs/release/lesson-coverage-register.md"), "utf8"), renderMarkdown(report));
});
