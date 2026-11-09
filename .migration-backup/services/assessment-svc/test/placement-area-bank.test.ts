/**
 * BK-F3 — the served bank's placement subjects (services/placement-area-bank.ts),
 * the bank half of the family view's `placementAreas`.
 *
 *   - pure: which items are PLACEMENT items (academic or unrecorded measure,
 *     served language) and how their subject spellings canonicalize; the dev
 *     seed's subjects;
 *   - Postgres: the served version is THE serving rule's (approved wins over
 *     a newer pending version; a pending-only bank serves only outside
 *     production), the area set follows the served version's own items, a
 *     frozen version's subjects are cached while the serving version is
 *     looked up on every call, and only the two bank tables are read.
 *
 * Every DB case writes its own bank id, so the baseline bank the other
 * suites serve is never touched. Skips without DATABASE_URL; REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 (the assessment-svc certification leg).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  SEED_PLACEMENT_BANK,
  clearServedPlacementBankCache,
  loadServedPlacementBank,
  placementSubjectsOf,
  seedPlacementBank,
} from "../src/services/placement-area-bank.js";

/* --------------------------------- pure --------------------------------- */

test("placement items: academic or unrecorded measure in the served language; spellings canonicalize", () => {
  assert.deepEqual(
    placementSubjectsOf([
      { subject: "social_studies" },
      { subject: "math", measure: "academic_irt", contentLanguage: "en" },
      { subject: "life_skills", measure: null, contentLanguage: null },
      { subject: "pe_health" },
      // an SEL task with its own measure is never an academic subject
      { subject: "sel", measure: "sel_task" },
      // content in another language is never served in an "en" snapshot
      { subject: "art", contentLanguage: "es-MX" },
      // an unknown spelling is never guessed
      { subject: "basket weaving" },
      { subject: "ela" },
    ]),
    ["math", "reading", "social-studies", "physical-education", "life"],
  );
  assert.deepEqual(placementSubjectsOf([]), []);
});

test("the dev seed is a served bank with its own identity and its item subjects, canonical", () => {
  const seed = seedPlacementBank();
  assert.equal(seed.bankId, SEED_PLACEMENT_BANK.bankId);
  assert.equal(seed.bankVersion, SEED_PLACEMENT_BANK.bankVersion);
  assert.ok(seed.subjects.length > 0);
  assert.ok(seed.subjects.every((s) => (SUBJECT_IDS as readonly string[]).includes(s)));
  assert.deepEqual(seed.subjects, SUBJECT_IDS.filter((s) => seed.subjects.includes(s)), "SUBJECT_IDS order");
});

/* -------------------------------- Postgres ------------------------------- */

const SKIP = dbSuiteSkip();
const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const TAG = `placement-areas-test-${randomUUID().slice(0, 8)}`;
const MIXED = `${TAG}-mixed`;
const PENDING_ONLY = `${TAG}-pending`;
const EMPTY = `${TAG}-empty`;
let db: any;
let teardown: (() => Promise<void>) | null = null;
const versionIds: string[] = [];

function item(subject: string, n: number, extra: Record<string, unknown> = {}) {
  return {
    itemKey: `${subject}.${n}`,
    subject,
    skillId: `test.${subject}.${n}`,
    gradeBand: "4",
    prompt: `Synthetic ${subject} item ${n}`,
    choices: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
    answerKey: "a",
    irtA: 1,
    irtB: 0,
    calibrationMethod: "authored_provisional",
    ...extra,
  };
}

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, assessmentBankVersions, assessmentBankItems } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const insert = async (bankId: string, version: string, reviewState: string, items: Array<Record<string, unknown>>) => {
    const [v] = await db
      .insert(assessmentBankVersions)
      .values({
        bankId,
        version,
        contentHash: `sha256:${"0".repeat(64)}`,
        reviewedBy: "placement-area-bank test (synthetic)",
        reviewedAt: new Date(),
        reviewState,
        frozen: true,
        frozenAt: new Date(),
      })
      .returning();
    versionIds.push(v.id);
    if (items.length > 0) await db.insert(assessmentBankItems).values(items.map((it) => ({ ...it, bankVersionId: v.id })));
  };
  // Approved v1: math + social studies academic, an SEL task with its own
  // measure, a science item in Spanish only.
  await insert(MIXED, "v1.0.0", "approved", [
    item("math", 1),
    item("math", 2, { measure: "academic_irt", contentLanguage: "en" }),
    item("social_studies", 1),
    item("sel", 1, { measure: "sel_task" }),
    item("science", 1, { contentLanguage: "es" }),
  ]);
  // A newer PENDING version holding art and music: never served while v1 is approved.
  await insert(MIXED, "v2.0.0", "pending_review", [item("art", 1), item("music", 1)]);
  // A bank with only a pending version.
  await insert(PENDING_ONLY, "v1.0.0", "pending_review", [item("geography", 1), item("coding", 1)]);
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  for (const id of versionIds) {
    await db.execute(sql`DELETE FROM assessment_bank_items WHERE bank_version_id = ${id}`);
    await db.execute(sql`DELETE FROM assessment_bank_versions WHERE id = ${id}`);
  }
  await teardown?.();
});

/** A db on the same pool that records every statement issued through it. */
function recordingDb(statements: string[]) {
  return drizzle(db.$client, { logger: { logQuery: (query: string) => void statements.push(query) } });
}

test("the area set follows the SERVED version's own items (approved v1 beats a newer pending v2)", { skip: SKIP }, async () => {
  clearServedPlacementBankCache();
  for (const prodLike of [true, false]) {
    const served = await loadServedPlacementBank(db, { bankId: MIXED, prodLike });
    assert.deepEqual(served, { bankId: MIXED, bankVersion: "v1.0.0", subjects: ["math", "social-studies"] }, `prodLike=${prodLike}`);
  }
});

test("a pending-only bank serves only outside production; nothing servable is null, never invented", { skip: SKIP }, async () => {
  clearServedPlacementBankCache();
  assert.equal(await loadServedPlacementBank(db, { bankId: PENDING_ONLY, prodLike: true }), null);
  assert.deepEqual(await loadServedPlacementBank(db, { bankId: PENDING_ONLY, prodLike: false }), {
    bankId: PENDING_ONLY,
    bankVersion: "v1.0.0",
    subjects: ["coding", "geography"],
  });
  assert.equal(await loadServedPlacementBank(db, { bankId: EMPTY, prodLike: false }), null);
  assert.equal(await loadServedPlacementBank(db, { bankId: EMPTY, prodLike: true, seedFallback: true }), null);
  assert.deepEqual(await loadServedPlacementBank(db, { bankId: EMPTY, prodLike: false, seedFallback: true }), seedPlacementBank());
});

test("a frozen version's subjects are cached; the serving version is read on every call; only bank tables", { skip: SKIP }, async () => {
  clearServedPlacementBankCache();
  const first: string[] = [];
  await loadServedPlacementBank(recordingDb(first), { bankId: MIXED, prodLike: true });
  const second: string[] = [];
  const again = await loadServedPlacementBank(recordingDb(second), { bankId: MIXED, prodLike: true });
  assert.equal(first.length, 2, "versions, then the served version's distinct item subjects");
  assert.equal(second.length, 1, "cached subjects: only the serving-version lookup");
  assert.deepEqual(again?.subjects, ["math", "social-studies"]);
  const tables = new Set<string>();
  for (const s of [...first, ...second]) {
    assert.match(s, /^\s*select\b/i, `read-only: ${s}`);
    for (const m of s.matchAll(/\b(?:from|join)\s+"?([a-z_][a-z0-9_]*)"?/gi)) tables.add(m[1]);
  }
  assert.deepEqual([...tables].sort(), ["assessment_bank_items", "assessment_bank_versions"]);
});
