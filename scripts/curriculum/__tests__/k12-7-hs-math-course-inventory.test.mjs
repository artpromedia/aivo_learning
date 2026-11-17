import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildHsMathCourseInventory,
  renderHsMathCourseInventoryMarkdown,
} from "../k12-7-hs-math-course-inventory.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

describe("k12-7 high-school math course inventory (A7)", () => {
  test("maps course, unit, split, (+) status, and page/table reference against a labelled Appendix A fixture while staying draft_pending_review", () => {
    const mathUniverse = {
      entries: [
        {
          id: "u.math.ccss-m.hsa-rei-b-4",
          subject: "math",
          subDomain: "algebra-hs",
          grade: "9",
          source: { framework: "CCSS-M", code: "HSA-REI.B.4" },
          descriptor: "Solve quadratic equations in one variable",
          flags: ["hs_band_scope_sequence_pending"],
        },
        {
          id: "u.math.ccss-m.hsn-cn-c-8",
          subject: "math",
          subDomain: "number-quantity-hs",
          grade: "9",
          source: { framework: "CCSS-M", code: "HSN-CN.C.8" },
          descriptor: "Extend polynomial identities to the complex numbers",
          flags: ["hs_band_scope_sequence_pending"],
        },
        {
          id: "u.math.aivo.calculus.12.chain-rule",
          subject: "math",
          subDomain: "calculus",
          grade: "12",
          source: { aivoScope: true },
          descriptor: "Apply the chain rule to composite functions",
          flags: [],
        },
      ],
    };

    const labelledFixture = {
      framework: "CCSS-Math-Appendix-A",
      title: "Labelled unit-test Appendix A fixture",
      retrieved: true,
      fixtureLabel: "TEST_FIXTURE_ONLY",
      mappings: {
        "HSA-REI.B.4": {
          plus: false,
          traditional: {
            course: "Algebra I",
            unit: "Unit 5: Quadratic Functions and Modeling",
            split: "split_with_algebra_ii",
            reference: "Appendix A p. 29 (Traditional Pathway Table)",
          },
          integrated: {
            course: "Mathematics II",
            unit: "Unit 2: Quadratic Functions, Equations, and Relations",
            split: "whole_standard",
            reference: "Appendix A p. 94 (Integrated Pathway Table)",
          },
        },
        "HSN-CN.C.8": {
          plus: true,
          traditional: {
            course: "Algebra II",
            unit: "Unit 1: Polynomial, Rational, and Radical Relationships",
            split: "whole_standard",
            reference: "Appendix A p. 34 (Traditional Pathway Table)",
          },
          integrated: {
            course: "Mathematics III",
            unit: "Unit 2: Polynomial Functions",
            split: "whole_standard",
            reference: "Appendix A p. 111 (Integrated Pathway Table)",
          },
        },
      },
    };

    const doc = buildHsMathCourseInventory({
      mathUniverse,
      appendixASource: labelledFixture,
      releaseScope: { rows: [{ id: "seq.hs.math.course-spine", status: "blocked", blocked: { missingDependency: "needs review" } }] },
    });

    assert.equal(doc.status, "draft_pending_review");
    assert.equal(doc.releaseRow.id, "seq.hs.math.course-spine");
    assert.equal(doc.releaseRow.status, "blocked");
    assert.equal(doc.totals.objectives, 3);
    assert.equal(doc.totals.ccssHsBand, 2);
    assert.equal(doc.totals.aivoElectiveScope, 1);
    assert.equal(doc.totals.mappedDraftPendingReview, 2);

    const rei = doc.objectives.find((o) => o.code === "HSA-REI.B.4");
    assert.equal(rei.plusStatus, false);
    assert.equal(rei.traditional.course, "Algebra I");
    assert.equal(rei.traditional.split, "split_with_algebra_ii");
    assert.equal(rei.integrated.course, "Mathematics II");
    assert.match(rei.traditional.reference, /Appendix A p\. 29/);

    const cn8 = doc.objectives.find((o) => o.code === "HSN-CN.C.8");
    assert.equal(cn8.plusStatus, true);
    assert.equal(cn8.traditional.course, "Algebra II");

    const calc = doc.objectives.find((o) => o.subDomain === "calculus");
    assert.equal(calc.traditional.course, "Calculus");
    assert.equal(calc.assignmentState, "aivo_scope_units_pending_review");

    const md = renderHsMathCourseInventoryMarkdown(doc);
    assert.match(md, /draft_pending_review/);
    assert.match(md, /seq\.hs\.math\.course-spine.*blocked/);
    assert.match(md, /Algebra I · Unit 5/);
  });

  test("committed universe and retrieval fixture yield 216 objectives (192 blocked retrieval, 24 elective) without inventing assignments", () => {
    const mathUniverse = JSON.parse(
      readFileSync(join(REPO_ROOT, "packages/skill-graphs/data/k12-universe/math.json"), "utf8"),
    );
    const fixture = JSON.parse(
      readFileSync(join(REPO_ROOT, "docs/curriculum/k12-7/fixtures/ccss-math-appendix-a-fixture.json"), "utf8"),
    );
    const scope = JSON.parse(
      readFileSync(join(REPO_ROOT, "docs/release/adaptive-learning-scope-matrix.json"), "utf8"),
    );

    const doc = buildHsMathCourseInventory({
      mathUniverse,
      appendixASource: fixture,
      releaseScope: scope,
    });

    assert.equal(doc.status, "draft_pending_review");
    assert.equal(doc.releaseRow.status, "blocked");
    assert.equal(doc.source.retrieved, false);
    assert.equal(doc.totals.objectives, 216);
    assert.equal(doc.totals.ccssHsBand, 192);
    assert.equal(doc.totals.aivoElectiveScope, 24);
    assert.equal(doc.totals.sourceRetrievalBlocked, 192);
    assert.equal(doc.totals.mappedDraftPendingReview, 0);
  });
});
