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
import {
  assessCoverageBlueprint,
  assessSnapshotCoverage,
  BankInsufficientError,
  blueprintReportAsBankCoverage,
  prerequisiteLadderGrades,
} from "../src/services/baseline-bank-readiness.js";
import { makeSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 } from "../src/services/discovery-coverage-blueprint.js";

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

/* ------------------------------------------------------------------------ */
/* Blueprint-aware readiness (discovery-coverage/1) — review B2              */
/* ------------------------------------------------------------------------ */

const BP = DISCOVERY_COVERAGE_BLUEPRINT_V1;
function sectionOf<S extends { section: string }>(r: { sections: S[] }, key: string): S {
  const s = r.sections.find((x) => x.section === key);
  assert.ok(s, `section ${key} is always reported`);
  return s!;
}
/** math + reading items at grades lo..hi, n per grade. */
function academicLadder(lo: number, hi: number, n: number): CoverageItem[] {
  const out: CoverageItem[] = [];
  for (let g = lo; g <= hi; g++) out.push(...items("math", String(g), n), ...items("reading", String(g), n));
  return out;
}

test("B2 probe: 7 math + 1 science at Grade 7 — legacy passes it, the blueprint refuses it", () => {
  const bank = [...items("math", "7", 7), ...items("science", "7", 1)];
  // The legacy aggregate rule is unchanged (its callers depend on it) and
  // still accepts this bank: 8 items across 2 raw subjects.
  assert.equal(assessBankCoverage(bank, "7").adequate, true);

  const r = assessCoverageBlueprint(bank, "7", BP);
  assert.equal(r.adequate, false);
  assert.equal(sectionOf(r, "ela.reading").availability, "unsupported");
  assert.match(r.blockers.join(" "), /ela\.reading: only 0 item/);
  // Math has its floor but no prerequisite ladder below Grade 7.
  assert.deepEqual(sectionOf(r, "math").ladder, {
    depth: 4,
    required: ["6", "5", "4", "3"],
    available: [],
    missing: ["6", "5", "4", "3"],
  });
  assert.match(r.blockers.join(" "), /math: no prerequisite probe at grade\(s\) 6, 5, 4, 3/);
  // Science never counts toward any area.
  assert.deepEqual(r.excluded, { total: 1, inWindow: 1, bySubject: { science: 1 } });
});

test("B2 probe: 4 science + 4 social studies — legacy passes it, the blueprint sees no math and no reading", () => {
  const bank = [...items("science", "7", 4), ...items("social_studies", "7", 4)];
  assert.equal(assessBankCoverage(bank, "7").adequate, true);
  const r = assessCoverageBlueprint(bank, "7", BP);
  assert.equal(r.adequate, false);
  for (const key of ["math", "ela.reading"]) {
    assert.equal(sectionOf(r, key).availability, "unsupported");
    assert.equal(sectionOf(r, key).inWindow, 0);
    assert.equal(sectionOf(r, key).reason, "no_items_for_grade");
  }
  assert.deepEqual(r.excluded.bySubject, { science: 4, social_studies: 4 });
  // Everything in the bank is out of blueprint: no section counted anything.
  assert.equal(
    r.sections.reduce((n, s) => n + s.totalItems, 0),
    0,
  );
});

test("missing writing / SEL / speech are explicit unsupported states, never start blockers", () => {
  const r = assessCoverageBlueprint(academicLadder(3, 10, 4), "7", BP);
  assert.equal(r.adequate, true, r.blockers.join("; "));
  assert.deepEqual(r.blockers, []);
  assert.deepEqual(
    r.sections.map((s) => [s.section, s.availability, s.reason]),
    [
      ["math", "available", null],
      ["ela.reading", "available", null],
      ["ela.writing", "unsupported", "no_items_for_grade"],
      ["sel", "unsupported", "no_age_appropriate_sel_tasks"],
      ["speech", "unsupported", "no_reviewed_speech_tasks"],
    ],
  );
  for (const key of ["ela.writing", "sel", "speech"]) assert.deepEqual(sectionOf(r, key).blockers, []);
});

test("the prerequisite ladder is part of the math + reading floor (a Grade-7-only bank cannot probe down)", () => {
  const atGradeOnly = assessCoverageBlueprint(academicLadder(7, 7, 6), "7", BP);
  assert.equal(atGradeOnly.adequate, false);
  assert.equal(sectionOf(atGradeOnly, "math").availability, "thin");
  assert.equal(sectionOf(atGradeOnly, "ela.reading").availability, "thin");
  // One grade missing from the ladder still blocks; the ladder reaches BELOW
  // the ±3 window (Grade 3 is 4 below Grade 7).
  const gap = assessCoverageBlueprint(
    academicLadder(3, 7, 4).filter((it) => !(it.subject === "reading" && it.gradeBand === "4")),
    "7",
    BP,
  );
  assert.equal(gap.adequate, false);
  assert.deepEqual(sectionOf(gap, "ela.reading").ladder?.missing, ["4"]);
  assert.deepEqual(sectionOf(gap, "math").ladder?.missing, []);
  // Kindergarten has nothing below it; Grade 2 needs 1 and K; depth is bounded at 4.
  assert.deepEqual(prerequisiteLadderGrades(0, 4), []);
  assert.deepEqual(prerequisiteLadderGrades(2, 4), [1, 0]);
  assert.deepEqual(prerequisiteLadderGrades(12, 4), [11, 10, 9, 8]);
  // The legacy ±3 window is reported alongside.
  const full = assessCoverageBlueprint(academicLadder(0, 12, 1), "7", BP);
  assert.equal(sectionOf(full, "math").inWindow, 7); // grades 4-10
  assert.equal(sectionOf(full, "math").belowWindow, 4); // K-3
  assert.equal(sectionOf(full, "math").aboveWindow, 2); // 11-12
});

test("the in-window rule is the BLUEPRINT's gradeWindow (the hash commits to it), not a free-standing constant", () => {
  assert.equal(BP.gradeWindow, GRADE_WINDOW, "v1 reuses the legacy ±3 window");
  const bank = academicLadder(0, 12, 1);
  const narrow = { ...BP, gradeWindow: 1 };
  const v1 = assessCoverageBlueprint(bank, "7", BP);
  const r = assessCoverageBlueprint(bank, "7", narrow);
  assert.equal(sectionOf(v1, "math").inWindow, 7); // grades 4-10
  assert.equal(sectionOf(r, "math").inWindow, 3); // grades 6-8
  assert.deepEqual(sectionOf(r, "math").gradesSpanned, ["6", "7", "8"]);
  assert.equal(sectionOf(r, "math").belowWindow, 6); // K-5
  assert.equal(sectionOf(r, "math").aboveWindow, 4); // 9-12
  assert.match(r.blockers.join(" "), /math: only 3 item\(s\) within 1 grade\(s\) of 7/);
  assert.notEqual(r.blueprintHash, v1.blueprintHash, "a different window is a different blueprint");
});

test("assessSnapshotCoverage requires the grade: leaving it out can never skip the ladder floor", () => {
  // Near items only — no prerequisite probe below Grade 7.
  const nearOnly: ScoredBankItem[] = [];
  for (const subject of ["math", "reading"]) {
    ["7", "7", "7", "6", "6", "6"].forEach((g, i) => nearOnly.push(snapItem(`${subject}-n${i}`, subject, g, { role: "near" })));
  }
  const snap = makeSnapshot({ bankId: "b", bankVersion: "v1.0.0", items: nearOnly });
  assert.throws(() => (assessSnapshotCoverage as any)(snap, BP), /opts\.gradeBand is required/);
  assert.throws(() => (assessSnapshotCoverage as any)(snap, BP, {}), /opts\.gradeBand is required/);
  // Given the grade, the missing ladder is a blocker; an explicitly unknown grade has no ladder to judge.
  const graded = assessSnapshotCoverage(snap, BP, { gradeBand: "7" });
  assert.equal(graded.adequate, false);
  assert.match(graded.blockers.join(" "), /math: no prerequisite probe at grade\(s\) 5, 4, 3/);
  const ungraded = assessSnapshotCoverage(snap, BP, { gradeBand: null });
  assert.equal(ungraded.adequate, true, ungraded.blockers.join("; "));
  assert.equal(sectionOf(ungraded, "math").ladder, null);
});

test("an unknown learner grade applies no window and no ladder (the legacy rule), still per area", () => {
  const r = assessCoverageBlueprint([...items("math", "K", 5), ...items("reading", "11", 5)], null, BP);
  assert.equal(r.grade, null);
  assert.equal(r.adequate, true);
  assert.equal(sectionOf(r, "math").ladder, null);
  assert.equal(sectionOf(r, "math").inWindow, 5);
});

test("the v2 bank against the blueprint, grade by grade (the recorded content gaps)", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const bank = JSON.parse(
    readFileSync(path.resolve(here, "../../../packages/item-bank/data/assessment-bank-v2.json"), "utf8"),
  ) as {
    items: Array<{ subject: string; gradeBand: string; modalities?: string[]; lightReading?: boolean; irt: { b: number } }>;
  };
  const coverage = bank.items.map((it) => ({
    subject: it.subject,
    gradeBand: it.gradeBand,
    modalities: it.modalities,
    lightReading: it.lightReading,
    irtB: it.irt.b,
  }));
  const availability: Record<string, string[]> = {};
  for (const grade of ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]) {
    const r = assessCoverageBlueprint(coverage, grade, BP);
    assert.equal(r.adequate, true, `math + reading floors (with ladders) hold at grade ${grade}: ${r.blockers.join("; ")}`);
    assert.deepEqual(r.excluded.bySubject, { science: 50, social_studies: 41 });
    for (const s of r.sections) (availability[s.section] ??= []).push(`${grade}:${s.availability}`);
  }
  const at = (section: string, state: string) =>
    availability[section].filter((x) => x.endsWith(`:${state}`)).map((x) => x.split(":")[0]);
  assert.deepEqual(at("speech", "unsupported"), ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  // SEL is authored K-6 only: in window through Grade 8, thin at 9, none from 10.
  assert.deepEqual(at("sel", "available"), ["K", "1", "2", "3", "4", "5", "6", "7", "8"]);
  assert.deepEqual(at("sel", "thin"), ["9"]);
  assert.deepEqual(at("sel", "unsupported"), ["10", "11", "12"]);
  // Writing starts at Grade 2, so grades 1-5 cannot fill a writing ladder.
  assert.deepEqual(at("ela.writing", "thin"), ["1", "2", "3", "4", "5"]);
  const g7 = assessCoverageBlueprint(coverage, "7", BP);
  assert.deepEqual(sectionOf(g7, "math").ladder?.available, ["6", "5", "4", "3"]);
  assert.deepEqual(sectionOf(g7, "ela.reading").ladder?.available, ["6", "5", "4", "3"]);
  assert.equal(sectionOf(g7, "sel").inWindow, 9, "Grade 7 has 9 in-window SEL items (G4-G6; critic S12)");
});

/** A snapshot item, optionally with the discovery-v1 tags. */
function snapItem(id: string, subject: string, grade: string | null, extra: Partial<ScoredBankItem> = {}): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subject}.x`,
      difficulty: 0,
      modalities: ["visual"],
      lightReading: false,
      subjectId: subject,
      ...(grade !== null ? { gradeBand: grade } : {}),
    },
    prompt: `Prompt ${id}`,
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    ...extra,
  };
}

test("assessSnapshotCoverage: the post-selection check sees what the snapshot actually holds", () => {
  const good: ScoredBankItem[] = [];
  for (const subject of ["math", "reading"]) {
    ["7", "7", "7", "6", "6", "6"].forEach((g, i) => good.push(snapItem(`${subject}-n${i}`, subject, g, { role: "near" })));
    for (const g of ["6", "5", "4", "3"]) good.push(snapItem(`${subject}-p${g}`, subject, g, { role: "prerequisite_probe" }));
  }
  const ok = assessSnapshotCoverage(makeSnapshot({ bankId: "b", bankVersion: "v1.0.0", items: good }), BP, { gradeBand: "7" });
  assert.equal(ok.adequate, true, ok.blockers.join("; "));
  assert.deepEqual(sectionOf(ok, "math").ladder?.missing, []);
  assert.deepEqual(sectionOf(ok, "math").byRole, { near: 6, prerequisite_probe: 4, sel_task: 0, untagged: 0 });
  assert.equal(sectionOf(ok, "sel").availability, "unsupported");

  // A legacy-shaped snapshot: science in it, no gradeBand to prove a ladder.
  const legacy = [
    ...[0, 1, 2, 3].map((i) => snapItem(`m${i}`, "math", null)),
    ...[0, 1, 2, 3].map((i) => snapItem(`r${i}`, "reading", null)),
    snapItem("s1", "science", null),
    snapItem("ss1", "social_studies", null),
  ];
  const bad = assessSnapshotCoverage(makeSnapshot({ bankId: "b", bankVersion: "v1.0.0", items: legacy }), BP, { gradeBand: "7" });
  assert.equal(bad.adequate, false);
  assert.deepEqual(bad.outOfBlueprint, { total: 2, bySubject: { science: 1, social_studies: 1 } });
  assert.match(bad.blockers.join(" "), /2 out-of-blueprint item\(s\) selected/);
  assert.match(bad.blockers.join(" "), /math: no prerequisite probe/);

  // Uncalibrated items never count toward a floor; a speech learner task is a selection defect.
  const thin = assessSnapshotCoverage(
    makeSnapshot({
      bankId: "b",
      bankVersion: "v1.0.0",
      items: [
        ...[0, 1, 2, 3].map((i) => snapItem(`mu${i}`, "math", "K", { uncalibrated: true })),
        ...[0, 1, 2, 3].map((i) => snapItem(`rk${i}`, "reading", "K")),
        snapItem("sp1", "speech", "K"),
      ],
    }),
    BP,
    { gradeBand: "K" },
  );
  assert.equal(sectionOf(thin, "math").items, 0);
  assert.equal(sectionOf(thin, "math").uncalibrated, 4);
  assert.equal(thin.adequate, false);
  assert.match(thin.blockers.join(" "), /speech: 1 learner task\(s\) selected/);
});

test("BankInsufficientError: additive per-area blockers; the legacy report shape is untouched", () => {
  const legacyReport = assessBankCoverage(items("math", "K", 3), "9");
  const legacyOnly = new BankInsufficientError(legacyReport);
  assert.deepEqual(legacyOnly.report, legacyReport);
  assert.equal("areas" in legacyOnly.report, false);

  const blueprint = assessCoverageBlueprint([...items("math", "7", 7), ...items("science", "7", 1)], "7", BP);
  const err = new BankInsufficientError(blueprintReportAsBankCoverage(blueprint), blueprint);
  assert.equal(err.code, "bank_insufficient");
  assert.equal(err.report.adequate, false);
  assert.equal(err.report.blueprintVersion, "discovery-coverage/1");
  assert.deepEqual(err.report.subjectsInWindow, ["math"]);
  assert.deepEqual(
    err.report.areas?.map((a) => [a.section, a.availability, a.blockers.length > 0]),
    [
      ["math", "thin", true],
      ["ela.reading", "unsupported", true],
      ["ela.writing", "unsupported", false],
      ["sel", "unsupported", false],
      ["speech", "unsupported", false],
    ],
  );
  assert.match(err.message, /ela\.reading: only 0 item/);
});
