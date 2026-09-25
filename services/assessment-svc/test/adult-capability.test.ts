/**
 * Adult / post-secondary capability state (GL-A5-4 remainder — WS4).
 *
 * Pins the honesty rules:
 *   - adult grade bands are RECOGNIZED, not parseGrade()-nulled into the
 *     whole-child-bank path;
 *   - with zero qualified adult content the capability is UNSUPPORTED with
 *     a typed reason — never a fabricated instrument;
 *   - child (K-12) items NEVER count toward adult coverage, and items in
 *     unapproved/unfrozen bank versions never qualify;
 *   - the state flips subject-by-subject only when adult-authored items in
 *     frozen+approved versions reach the SAME floors K-12 runs require;
 *   - a reviewed Speech / SEL task (non-academic measure) or content in
 *     another language (migration 0297 columns) never counts: the baseline
 *     never serves it as a scored academic item.
 *
 * DB-backed tests use the shared test database and clean up after
 * themselves; they skip without one (same pattern as assessment-bank-db).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isAdultGradeBand } from "../src/services/adult-capability.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let db: any;
let sqlTag: any;
let adultCapabilityReport: any;
const cleanupVersionIds: string[] = [];

before(async () => {
  if (SKIP) return;
  const { createDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  ({ adultCapabilityReport } = await import("../src/services/adult-capability.js"));
  db = createDb(URL);
  sqlTag = sql;
});

after(async () => {
  if (SKIP || cleanupVersionIds.length === 0) return;
  for (const id of cleanupVersionIds) {
    await db.execute(sqlTag`DELETE FROM assessment_bank_items WHERE bank_version_id = ${id}`);
    await db.execute(sqlTag`DELETE FROM assessment_bank_versions WHERE id = ${id}`);
  }
});

test("adult grade-band recognition is explicit and conservative", () => {
  assert.equal(isAdultGradeBand("ADULT"), true);
  assert.equal(isAdultGradeBand("adult"), true);
  assert.equal(isAdultGradeBand(" Post-Secondary "), true);
  assert.equal(isAdultGradeBand("postsecondary"), true);
  // K-12 and unknown bands stay on their existing path — never guessed adult.
  assert.equal(isAdultGradeBand("12"), false);
  assert.equal(isAdultGradeBand("Grade 12"), false);
  assert.equal(isAdultGradeBand("k"), false);
  assert.equal(isAdultGradeBand(null), false);
  assert.equal(isAdultGradeBand(undefined), false);
  assert.equal(isAdultGradeBand(""), false);
});

async function insertVersion(opts: { reviewState: string; frozen: boolean }): Promise<string> {
  const id = randomUUID();
  cleanupVersionIds.push(id);
  await db.execute(sqlTag`
    INSERT INTO assessment_bank_versions
      (id, bank_id, version, content_hash, reviewed_by, reviewed_at, review_state, frozen, frozen_at)
    VALUES
      (${id}, ${"adult-cap-test-" + id.slice(0, 8)}, 'v1.0.0', ${"sha256:" + id.replaceAll("-", "")},
       'adult-capability-test', NOW(), ${opts.reviewState}, ${opts.frozen}, NOW())
  `);
  return id;
}

async function insertItems(
  versionId: string,
  subject: string,
  gradeBand: string,
  count: number,
  recorded: { measure?: string; contentLanguage?: string } = {},
) {
  for (let i = 0; i < count; i += 1) {
    await db.execute(sqlTag`
      INSERT INTO assessment_bank_items
        (id, bank_version_id, item_key, subject, skill_id, grade_band, prompt, choices,
         answer_key, irt_a, irt_b, irt_c, calibration_method, measure, content_language)
      VALUES
        (${randomUUID()}, ${versionId}, ${subject + "-" + gradeBand + "-" + i}, ${subject},
         ${subject + ".adult." + i}, ${gradeBand}, 'test prompt',
         ${JSON.stringify([{ id: "a", label: "A", correct: true }, { id: "b", label: "B" }])},
         'a', 1.0, 0.0, 0.0, 'test', ${recorded.measure ?? null}, ${recorded.contentLanguage ?? null})
    `);
  }
}

test("zero qualified adult content reports UNSUPPORTED with a typed reason", { skip: SKIP }, async () => {
  const report = await adultCapabilityReport(db);
  assert.equal(report.stage, "ADULT");
  assert.equal(report.supported, false);
  assert.ok(
    report.reason === "no_qualified_adult_instrument" || report.reason === "insufficient_adult_coverage",
  );
  assert.equal(report.requirements.gradeBand, "ADULT");
  assert.equal(report.requirements.review, "frozen_and_approved_bank_version");
});

test("adult Speech / SEL tasks and other-language items never count toward adult coverage (migration 0297)", { skip: SKIP }, async () => {
  // Enough adult items in FOUR subjects of one approved+frozen version — but
  // only writing is servable as a scored English academic item.
  const version = await insertVersion({ reviewState: "approved", frozen: true });
  try {
    await insertItems(version, "writing", "ADULT", 8, { measure: "academic_irt", contentLanguage: "en" });
    await insertItems(version, "speech", "ADULT", 8, { measure: "communication_measure" });
    await insertItems(version, "sel", "ADULT", 8, { measure: "sel_task" });
    await insertItems(version, "reading", "ADULT", 8, { contentLanguage: "es-MX" });
    const report = await adultCapabilityReport(db);
    assert.deepEqual(
      report.subjects.filter((s: any) => s.qualifiedItems > 0).map((s: any) => s.subject),
      ["writing"],
      "only the academic, English items qualify",
    );
    assert.equal(report.supported, false);
    assert.equal(report.reason, "insufficient_adult_coverage");
  } finally {
    // This version's rows would otherwise count in the next test's report.
    await db.execute(sqlTag`DELETE FROM assessment_bank_items WHERE bank_version_id = ${version}`);
    await db.execute(sqlTag`DELETE FROM assessment_bank_versions WHERE id = ${version}`);
  }
});

test("child items and unapproved adult items never count; qualified adult items flip the state", { skip: SKIP }, async () => {
  // Child items in an approved+frozen version: NOT adult coverage.
  const childVersion = await insertVersion({ reviewState: "approved", frozen: true });
  await insertItems(childVersion, "math", "3", 10);
  let report = await adultCapabilityReport(db);
  assert.equal(report.supported, false);
  assert.ok(!report.subjects.some((s: any) => s.qualifiedItems > 0 && s.subject === "math" && s.supported));

  // Adult items in a PENDING-review version: still not qualified.
  const pendingVersion = await insertVersion({ reviewState: "pending_review", frozen: true });
  await insertItems(pendingVersion, "math", "ADULT", 10);
  report = await adultCapabilityReport(db);
  assert.equal(report.supported, false);

  // Adult items in approved+frozen versions, reaching the floors in TWO
  // subjects (MIN_ITEMS_IN_WINDOW=8, MIN_SUBJECTS_IN_WINDOW=2): supported.
  const qualified = await insertVersion({ reviewState: "approved", frozen: true });
  await insertItems(qualified, "math", "ADULT", 8);
  await insertItems(qualified, "reading", "ADULT", 8);
  report = await adultCapabilityReport(db);
  const math = report.subjects.find((s: any) => s.subject === "math");
  const reading = report.subjects.find((s: any) => s.subject === "reading");
  assert.equal(math?.supported, true);
  assert.equal(reading?.supported, true);
  assert.equal(report.supported, true);
  assert.equal(report.reason, null);
});
