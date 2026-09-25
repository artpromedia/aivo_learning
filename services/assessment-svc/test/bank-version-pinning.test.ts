/**
 * Bank version selection + pinning (contract §6; critic S10; P01 NEW-pin-rebuild).
 *
 *   1. SEMVER, not varchar order. `assessment_bank_versions.version` is a
 *      varchar: `ORDER BY version DESC` puts `v2.0.0` ABOVE `v10.0.0`, and
 *      the loader used to take the first approved row of that order — it
 *      would serve v2 forever once v10 existed.
 *   2. PINNING. `loadFrozenBank(db, bankId, version)` loads exactly that
 *      frozen version, so a session rebuilding its snapshot keeps the bank
 *      it started on after a newer version is approved (verifySnapshot used
 *      to fail mid-session). The cache is keyed bankId@version.
 *   3. A pinned version that is not servable is a typed refusal in every
 *      environment — never another version, never the dev seed.
 *
 * The fake-DB cases need no Postgres; the last suite repeats the ordering +
 * pinning proof and the v2 content round trip on a real database (unique
 * bank id, cleaned up).
 */
import { test, beforeEach, afterEach, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  BankVersionUnavailableError,
  buildBaselineSnapshotFromDb,
  clearBankCacheForTest,
  compareBankVersions,
  loadFrozenBank,
  selectServingBankVersion,
} from "../src/services/assessment-bank-db.js";
import { verifySnapshot, snapshotRef } from "../src/services/baseline-bank.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const originalEnv = process.env.NODE_ENV;
beforeEach(() => {
  process.env.NODE_ENV = "test";
  clearBankCacheForTest();
});
afterEach(() => {
  process.env.NODE_ENV = originalEnv;
  clearBankCacheForTest();
});

const V2_ROWS = bankRowsFromJson(readBankJson());
/** The v2 rows re-keyed so a test can tell which version served them. */
const rowsTagged = (tag: string) => V2_ROWS.map((r) => ({ ...r, itemKey: `${r.itemKey}@${tag}` }));

test("compareBankVersions: semver precedence, not string order", () => {
  const shuffled = [
    "v10.0.0",
    "garbage-label",
    "v2.0.0",
    "v2.0.0-rc.1",
    "v1.0.0",
    "v2.10.0",
    "v2.9.3",
    "v0.0.1-bank-insufficient-test",
    "v2.0.0-alpha",
    "v2.0.0-alpha.1",
    "v2.0.0-beta.11",
    "v2.0.0-beta.2",
    "2.0.1",
  ];
  assert.deepEqual([...shuffled].sort(compareBankVersions), [
    "garbage-label", // a malformed label ranks below every semver version
    "v0.0.1-bank-insufficient-test",
    "v1.0.0",
    "v2.0.0-alpha",
    "v2.0.0-alpha.1",
    "v2.0.0-beta.2", // numeric prerelease identifiers compare numerically
    "v2.0.0-beta.11",
    "v2.0.0-rc.1",
    "v2.0.0", // a release outranks its prereleases
    "2.0.1",
    "v2.9.3",
    "v2.10.0",
    "v10.0.0",
  ]);
  // The varchar order the loader used to trust gets v2/v10 backwards.
  assert.ok("v2.0.0" > "v10.0.0");
  assert.ok(compareBankVersions("v10.0.0", "v2.0.0") > 0);
});

test("latest = the SEMVER-latest approved version: v10.0.0 beats v2.0.0 (the varchar order said v2)", async () => {
  const { db } = fakeBankDb(
    [
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
      { id: "v10id", version: "v10.0.0", reviewState: "approved" },
    ],
    { v2id: rowsTagged("v2"), v10id: rowsTagged("v10") },
  );
  const bank = await loadFrozenBank(db);
  assert.equal(bank!.version, "v10.0.0");
  assert.ok(bank!.items[0].itemKey.endsWith("@v10"));
});

test("latest still honours the review gate: an unapproved newer version never outranks an approved one in prod", async () => {
  process.env.NODE_ENV = "production";
  const { db } = fakeBankDb(
    [
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
      { id: "v10id", version: "v10.0.0", reviewState: "pending_review" },
    ],
    { v2id: rowsTagged("v2"), v10id: rowsTagged("v10") },
  );
  assert.equal((await loadFrozenBank(db))!.version, "v2.0.0");
  // dev/test fall back to the semver-latest frozen version only when NOTHING is approved.
  assert.equal(
    selectServingBankVersion(
      [
        { version: "v2.0.0", reviewState: "pending_review" },
        { version: "v10.0.0", reviewState: "pending_review" },
      ],
      { prodLike: false },
    )?.row.version,
    "v10.0.0",
  );
});

test("a pinned version loads EXACTLY that version, even after a newer one is approved (cache keyed bankId@version)", async () => {
  const fake = fakeBankDb(
    [
      { id: "v1id", version: "v1.0.0", reviewState: "approved" },
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
    ],
    { v1id: rowsTagged("v1"), v2id: rowsTagged("v2") },
  );
  const pinned = await loadFrozenBank(fake.db, "baseline-core", "v1.0.0");
  assert.equal(pinned!.version, "v1.0.0");
  assert.ok(pinned!.items.every((it) => it.itemKey.endsWith("@v1")));
  const latest = await loadFrozenBank(fake.db);
  assert.equal(latest!.version, "v2.0.0", "the unpinned rule never answers from the pinned entry");
  // Both are cached under their own key: no further queries.
  const queriesBefore = fake.itemQueries.length;
  assert.equal((await loadFrozenBank(fake.db, "baseline-core", "v1.0.0"))!.version, "v1.0.0");
  assert.equal((await loadFrozenBank(fake.db))!.version, "v2.0.0");
  assert.equal(fake.itemQueries.length, queriesBefore);
  assert.deepEqual(fake.itemQueries, ["v1id", "v2id"]);
});

test("a session pinned to its bank survives a mid-session approval; the unpinned rebuild would drift", async () => {
  const learner = { learnerId: "pin-learner", gradeBand: "7", countPerSubject: 6 };
  const before = fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: V2_ROWS });
  const started = await buildBaselineSnapshotFromDb(before.db, learner);
  const ref = snapshotRef(started!);

  // v3 (different content) is approved while the session is in flight.
  clearBankCacheForTest();
  const v3Rows = V2_ROWS.map((r) => ({ ...r, irtB: r.irtB + 0.25 }));
  const after = fakeBankDb(
    [
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
      { id: "v3id", version: "v3.0.0", reviewState: "approved" },
    ],
    { v2id: V2_ROWS, v3id: v3Rows },
  );
  const pinnedRebuild = await buildBaselineSnapshotFromDb(after.db, { ...learner, bankVersion: ref.bankVersion });
  assert.doesNotThrow(() => verifySnapshot(pinnedRebuild!, ref));
  assert.equal(pinnedRebuild!.itemPoolSnapshotHash, ref.itemPoolSnapshotHash);

  clearBankCacheForTest();
  const unpinnedRebuild = await buildBaselineSnapshotFromDb(after.db, learner);
  assert.throws(() => verifySnapshot(unpinnedRebuild!, ref), /bank_snapshot_mismatch/);
});

test("a pinned version that is absent — or pending in production — is a typed refusal, never a substitute", async () => {
  const fake = () =>
    fakeBankDb(
      [
        { id: "v1id", version: "v1.0.0", reviewState: "approved" },
        { id: "v2id", version: "v2.0.0", reviewState: "pending_review" },
      ],
      { v1id: rowsTagged("v1"), v2id: rowsTagged("v2") },
    ).db;
  for (const env of ["test", "production"]) {
    process.env.NODE_ENV = env;
    clearBankCacheForTest();
    const err = await buildBaselineSnapshotFromDb(fake(), { learnerId: "l", gradeBand: "3", bankVersion: "v9.9.9" }).then(
      () => null,
      (e) => e,
    );
    assert.ok(err instanceof BankVersionUnavailableError, `${env}: ${String(err)}`);
    assert.equal(err.code, "bank_version_unavailable");
    assert.equal(err.bankVersion, "v9.9.9");
  }
  // A pinned PENDING version: never in production/staging...
  process.env.NODE_ENV = "staging";
  clearBankCacheForTest();
  assert.equal(await loadFrozenBank(fake(), "baseline-core", "v2.0.0"), null);
  await assert.rejects(
    () => buildBaselineSnapshotFromDb(fake(), { learnerId: "l", gradeBand: "3", bankVersion: "v2.0.0" }),
    BankVersionUnavailableError,
  );
  // ...while dev/test keep the same loud fallback the latest rule has.
  process.env.NODE_ENV = "test";
  clearBankCacheForTest();
  assert.equal((await loadFrozenBank(fake(), "baseline-core", "v2.0.0"))!.version, "v2.0.0");
  // No db at all + a pin: still a refusal (the seed is never a pinned bank).
  await assert.rejects(
    () => buildBaselineSnapshotFromDb(null, { learnerId: "l", gradeBand: "3", bankVersion: "v1.0.0" }),
    BankVersionUnavailableError,
  );
});

/* --------------------------- real Postgres ------------------------------ */

const SKIP = dbSuiteSkip();
const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
let db: any;
let teardown: (() => Promise<void>) | null = null;
const BANK_ID = `pin-test-${randomUUID().slice(0, 8)}`;
const versionIds: string[] = [];

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, assessmentBankVersions, assessmentBankItems } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const insertVersion = async (version: string, rows: any[]) => {
    const [v] = await db
      .insert(assessmentBankVersions)
      .values({
        bankId: BANK_ID,
        version,
        contentHash: `sha256:${"0".repeat(64)}`,
        reviewedBy: "bank-version-pinning test",
        reviewedAt: new Date(),
        reviewState: "approved",
        frozen: true,
        frozenAt: new Date(),
      })
      .returning();
    versionIds.push(v.id);
    await db.insert(assessmentBankItems).values(rows.map((r) => ({ ...r, bankVersionId: v.id })));
  };
  await insertVersion("v2.0.0", V2_ROWS);
  await insertVersion("v10.0.0", V2_ROWS.slice(0, 5).map((r) => ({ ...r, itemKey: `${r.itemKey}-v10` })));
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

test("Postgres: varchar ORDER BY puts v2 above v10; the loader still serves v10, and a v2 pin serves v2", { skip: SKIP }, async () => {
  const { assessmentBankVersions } = await import("@aivo/db");
  const { desc, eq } = await import("drizzle-orm");
  const sqlOrder = await db
    .select({ version: assessmentBankVersions.version })
    .from(assessmentBankVersions)
    .where(eq(assessmentBankVersions.bankId, BANK_ID))
    .orderBy(desc(assessmentBankVersions.version));
  assert.deepEqual(
    sqlOrder.map((r: any) => r.version),
    ["v2.0.0", "v10.0.0"],
    "the database's own order is lexical — the bug the loader must not inherit",
  );
  const latest = await loadFrozenBank(db, BANK_ID);
  assert.equal(latest!.version, "v10.0.0");
  assert.equal(latest!.items.length, 5);
  const pinned = await loadFrozenBank(db, BANK_ID, "v2.0.0");
  assert.equal(pinned!.version, "v2.0.0");
  assert.equal(pinned!.items.length, 321);
});

test("Postgres: the v2 content round-trips unchanged, so the fake-DB snapshot pins hold on a real database", { skip: SKIP }, async () => {
  const fromDb = await loadFrozenBank(db, BANK_ID, "v2.0.0");
  clearBankCacheForTest();
  const fromFake = await loadFrozenBank(
    fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: V2_ROWS }).db,
    BANK_ID,
    "v2.0.0",
  );
  const byKey = (items: any[]) => [...items].sort((a, b) => a.itemKey.localeCompare(b.itemKey));
  assert.deepEqual(byKey(fromDb!.items), byKey(fromFake!.items));
});
