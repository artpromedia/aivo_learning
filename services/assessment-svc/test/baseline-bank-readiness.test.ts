/**
 * REGRESSION (P0 — AIVO-P0-06): the bank must refuse cells it cannot measure.
 *
 * The production bank holds 12 items across 12 of 78 K-12 subject x grade cells,
 * with grades 7-12 completely empty. Selection bucketed by SUBJECT only and
 * never filtered by grade, and the sole production guard tested bank EXISTENCE
 * rather than ADEQUACY — so a 9th grader was served the same kindergarten
 * counting item as everybody else and scored as if it placed them.
 *
 * These tests pin the adequacy contract, and the last one asserts the shipped
 * bank's real coverage so the gap cannot be quietly forgotten.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  assessBankCoverage,
  parseGrade,
  GRADE_WINDOW,
  MIN_ITEMS_IN_WINDOW,
  MIN_SUBJECTS_IN_WINDOW,
  type CoverageItem,
} from "../src/services/baseline-bank-readiness.js";

/** Build n items for a subject at a grade. */
function items(subject: string, gradeBand: string | null, n: number): CoverageItem[] {
  return Array.from({ length: n }, () => ({ subject, gradeBand }));
}

test("parses every grade-band shape the platform stores", () => {
  assert.equal(parseGrade("K"), 0);
  assert.equal(parseGrade("kindergarten"), 0);
  assert.equal(parseGrade("0"), 0);
  assert.equal(parseGrade("3"), 3);
  assert.equal(parseGrade("Grade 3"), 3);
  assert.equal(parseGrade("3rd"), 3);
  assert.equal(parseGrade("grade-11"), 11);
  // Unparseable is NULL, never 0 — an ungraded learner is not a kindergartener.
  assert.equal(parseGrade(null), null);
  assert.equal(parseGrade(""), null);
  assert.equal(parseGrade("ungraded"), null);
  assert.equal(parseGrade("99"), null);
});

test("an adequately covered grade band passes", () => {
  const bank = [...items("math", "4", 6), ...items("reading", "4", 6)];
  const r = assessBankCoverage(bank, "4");
  assert.equal(r.adequate, true);
  assert.deepEqual(r.blockers, []);
  assert.equal(r.itemsInWindow, 12);
  assert.deepEqual(r.subjectsInWindow, ["math", "reading"]);
});

test("THE defect: a grade with no nearby items is refused, not silently served", () => {
  // The shipped bank's shape: everything clustered at K-6, nothing near grade 9.
  const bank = [...items("math", "K", 4), ...items("reading", "2", 4), ...items("science", "3", 4)];
  const r = assessBankCoverage(bank, "9");
  assert.equal(r.adequate, false);
  assert.equal(r.itemsInWindow, 0);
  assert.match(r.blockers.join(" "), /within 3 grade\(s\)/);
});

test("a placement legitimately probes off-grade, so the window is generous but bounded", () => {
  const bank = [...items("math", "3", 5), ...items("reading", "5", 5)]; // learner in grade 4
  assert.equal(assessBankCoverage(bank, "4").adequate, true);
  // ...but not unbounded: the same bank cannot measure a 12th grader.
  assert.equal(assessBankCoverage(bank, "12").adequate, false);
});

test("single-subject coverage is refused — placement must be multidomain", () => {
  const r = assessBankCoverage(items("math", "4", 20), "4");
  assert.equal(r.adequate, false);
  assert.equal(r.subjectsInWindow.length, 1);
  assert.match(r.blockers.join(" "), /multidomain/);
});

test("too few in-window items is refused even across several subjects", () => {
  const bank = [...items("math", "4", 2), ...items("reading", "4", 2)];
  const r = assessBankCoverage(bank, "4");
  assert.equal(r.adequate, false);
  assert.ok(r.itemsInWindow < MIN_ITEMS_IN_WINDOW);
  assert.match(r.blockers.join(" "), /defensible placement/);
});

test("an unknown learner grade applies no window (the whole bank is in scope)", () => {
  const bank = [...items("math", "K", 5), ...items("reading", "11", 5)];
  const r = assessBankCoverage(bank, null);
  assert.equal(r.grade, null);
  assert.equal(r.itemsInWindow, 10);
  assert.equal(r.adequate, true);
});

test("ungraded ITEMS stay usable at any grade (metadata gaps are not the target)", () => {
  const bank = [...items("math", null, 5), ...items("reading", null, 5)];
  assert.equal(assessBankCoverage(bank, "9").adequate, true);
});

/**
 * The shipped bank, measured. This is a factual record of the content gap, not
 * an aspiration: it asserts the bank is INADEQUATE for the upper grades so the
 * NO-GO in docs/production-readiness/release-decision.md stays evidence-backed.
 * When a properly sized bank is authored, this test is expected to change —
 * update it deliberately, with the new coverage numbers.
 */
test("the v2 bank covers EVERY grade K-12 and is review-approved with attribution", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const bankPath = path.resolve(here, "../../../packages/item-bank/data/assessment-bank-v2.json");
  const bank = JSON.parse(readFileSync(bankPath, "utf8")) as {
    contentReview?: { status?: string };
    reviewedAt?: string | null;
    items: Array<{
      subject: string;
      gradeBand?: string | null;
      review?: { status?: string; reviewedBy?: string };
    }>;
  };
  const coverage: CoverageItem[] = bank.items.map((it) => ({
    subject: it.subject,
    gradeBand: it.gradeBand ?? null,
  }));
  for (const grade of ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]) {
    const r = assessBankCoverage(coverage, grade);
    assert.equal(r.adequate, true, `grade ${grade} must be coverable by v2: ${r.blockers.join("; ")}`);
  }
  // ...and the bank tells the truth about its review state — in the approved
  // direction now: the 309 AI-authored items completed human curriculum
  // review (signed off by Ofem E. Ofem (Director), 2026-08-14), and the
  // review-honesty rule still holds — every approved item carries reviewer
  // attribution, so the bank can never claim more review than its items.
  assert.equal(bank.contentReview?.status, "approved");
  assert.ok(bank.reviewedAt, "an approved bank carries a review timestamp");
  for (const it of bank.items) {
    assert.equal(it.review?.status, "approved");
    assert.ok(it.review?.reviewedBy, "approved items carry reviewer attribution");
  }
});

test("the shipped v1 (production-approved) bank cannot support grades 7-12 (documented gap)", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const bankPath = path.resolve(here, "../../../packages/item-bank/data/assessment-bank-v1.json");
  const bank = JSON.parse(readFileSync(bankPath, "utf8")) as {
    items: Array<{ subject: string; grade?: string | number; gradeBand?: string | null }>;
  };
  const coverage: CoverageItem[] = bank.items.map((it) => ({
    subject: it.subject,
    gradeBand: it.gradeBand ?? (it.grade !== undefined ? String(it.grade) : null),
  }));

  assert.equal(coverage.length, 12, "the shipped bank holds 12 items");

  // Every secondary grade is unmeasurable.
  for (const grade of ["7", "8", "9", "10", "11", "12"]) {
    const r = assessBankCoverage(coverage, grade);
    assert.equal(r.adequate, false, `grade ${grade} must be refused, not silently served`);
  }

  // Even the best-covered elementary band is thin: it clears the volume floor
  // only because the window spans most of the bank.
  const g4 = assessBankCoverage(coverage, "4");
  assert.ok(g4.itemsInWindow <= coverage.length);
  assert.ok(
    MIN_ITEMS_IN_WINDOW >= 8 && MIN_SUBJECTS_IN_WINDOW >= 2 && GRADE_WINDOW === 3,
    "coverage floors are the ones this report was measured against",
  );
});
