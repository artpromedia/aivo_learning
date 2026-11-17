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
 *   4. REACH (K12-7). The default is coverage-monotonic: a newer approved
 *      version that holds a qualified pool for ONE subject only is HELD
 *      (typed `narrower_than_serving_default`) and the serving default keeps
 *      every other subject's pool at every grade — under the plain semver
 *      rule it won, and every other subject lost its pool. A session replays
 *      from the version it pinned (its `bankRef` when `bankParams` carries no
 *      version), whatever the default is by then.
 *
 * The fake-DB cases need no Postgres; the last suite repeats the ordering +
 * pinning proof, the v2 content round trip and the reach proof on a real
 * database (unique bank ids, cleaned up).
 */
import { test, beforeEach, afterEach, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  BankVersionUnavailableError,
  acceptedNarrowerVersions,
  buildBaselineSnapshotFromDb,
  clearBankCacheForTest,
  compareBankVersions,
  loadFrozenBank,
  parseAcceptedNarrowerEnv,
  selectDefaultBankVersionFromDb,
  selectServingBankVersion,
} from "../src/services/assessment-bank-db.js";
import { verifySnapshot, snapshotRef, subjectBankVersionsOf } from "../src/services/baseline-bank.js";
import { resolveBaselineSnapshot, sessionSnapshotParams } from "../src/services/baseline-bank-provider.js";
import { assessBankCoverage, gradeLabel } from "../src/services/baseline-bank-readiness.js";
import { bankVersionReach, lostReach, summarizeReach } from "../src/services/bank-version-reach.js";
import { baselineCoverageForGrade, BASELINE_COVERAGE_GRADES } from "../src/services/baseline-coverage.js";
import { assessmentBankVersions } from "@aivo/db";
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

/* ----------------------- K12-7: reach of the default --------------------- */

/**
 * SYNTHETIC fixture items — not curriculum content, never imported anywhere:
 * a qualified pool for ONE subject, `perGrade` items at every grade K-12 on
 * the authored ladder, so the pool passes every floor on its own.
 */
function fixtureSubjectPool(subject: string, perGrade = 4): Array<Record<string, any>> {
  const rows: Array<Record<string, any>> = [];
  for (let grade = 0; grade <= 12; grade += 1) {
    for (let n = 0; n < perGrade; n += 1) {
      rows.push({
        itemKey: `k12-7-fixture.${subject}.g${grade}.${n}`,
        subject,
        skillId: `k12-7-fixture.${subject}.g${grade}.skill${n}`,
        gradeBand: gradeLabel(grade),
        standardCode: null,
        surface: "multiple_choice",
        prompt: `K12-7 fixture item (synthetic, not curriculum content): ${subject} grade ${gradeLabel(grade)} #${n}`,
        choices: [
          { id: "a", label: "Fixture choice A" },
          { id: "b", label: "Fixture choice B" },
        ],
        answerKey: "a",
        hints: [],
        modalities: ["visual"],
        lightReading: false,
        irtA: 1,
        irtB: Number(((grade - 4) * 0.55).toFixed(2)),
        irtC: 0,
        calibrationMethod: "authored_provisional",
        calibrationSampleSize: 0,
        calibrationRunId: null,
      });
    }
  }
  return rows;
}

const NARROW_MATH = fixtureSubjectPool("math");
const reachItems = (rows: Array<Record<string, any>>) =>
  rows.map((r) => ({ subject: r.subject, gradeBand: r.gradeBand ?? null, measure: r.measure ?? null, contentLanguage: r.contentLanguage ?? null }));
/** Every learner × grade × selection the reach cases replay. */
const REACH_GRID = ["legacy-pin-learner-a", "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60"].flatMap((learnerId) =>
  [null, "K", "3", "7", "Grade 10", "12"].flatMap((gradeBand) =>
    [undefined, "discovery-v1"].map((selectionVersion) => ({ learnerId, gradeBand, countPerSubject: 6, selectionVersion })),
  ),
);
const subjectsOf = (snapshot: { items: Array<{ baseline: { subjectId?: string } }> }) =>
  [...new Set(snapshot.items.map((it) => it.baseline.subjectId))].sort();
/** The frozen version rows exactly as the loader reads them from this in-memory database. */
const frozenRowsOf = (bank: ReturnType<typeof fakeBankDb>): Promise<any[]> =>
  bank.db.select().from(assessmentBankVersions).where().orderBy();
const v2Only = () => fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: V2_ROWS });
const v2ThenNarrow = (reviewState = "approved") =>
  fakeBankDb(
    [
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
      { id: "v3id", version: "v3.0.0", reviewState },
    ],
    { v2id: V2_ROWS, v3id: NARROW_MATH },
  );

test("K12-7 hazard, characterized: the plain semver rule hands the default to a one-subject version that no start can use", () => {
  const rows = [
    { version: "v2.0.0", reviewState: "approved" },
    { version: "v3.0.0", reviewState: "approved" },
  ];
  // Without reach (the rule before K12-7) the newest approved version simply wins…
  assert.equal(selectServingBankVersion(rows, { prodLike: true })!.row.version, "v3.0.0");
  // …and that version alone fails the legacy adequacy gate at every grade (one subject), so in
  // production/staging every /start would answer bank_insufficient; elsewhere every other subject loses its pool.
  for (const g of BASELINE_COVERAGE_GRADES.filter((g) => g.label !== "PreK")) {
    const coverage = assessBankCoverage(NARROW_MATH, g.stored);
    assert.equal(coverage.adequate, false, g.label);
    assert.deepEqual(coverage.subjectsInWindow, ["math"], g.label);
    assert.equal(assessBankCoverage(V2_ROWS as any, g.stored).adequate, true, `v2 @ ${g.label}`);
  }
  // The pool itself IS qualified for its one subject: math keeps every scope v2's math had.
  const lost = lostReach(bankVersionReach(reachItems(V2_ROWS)), bankVersionReach(reachItems(NARROW_MATH)));
  assert.ok(lost.length > 0);
  assert.equal(lost.some((scope) => /\/(pool|section)\/math@/.test(scope)), false, "math gives nothing up");
});

test("K12-7: a newer approved version with ONE subject's pool is held; every other subject keeps its pool at every grade, in both selections", async () => {
  process.env.NODE_ENV = "production"; // the gates fail closed here: a lost pool would throw
  const before = v2Only();
  const pinned = new Map<string, { ref: ReturnType<typeof snapshotRef>; subjects: Array<string | undefined> }>();
  for (const params of REACH_GRID) {
    const snapshot = (await buildBaselineSnapshotFromDb(before.db, params))!;
    pinned.set(JSON.stringify(params), { ref: snapshotRef(snapshot), subjects: subjectsOf(snapshot) });
  }

  // v3.0.0 — frozen, APPROVED, a qualified math pool and nothing else — is published.
  clearBankCacheForTest();
  const warned: string[] = [];
  const realWarn = console.warn;
  console.warn = (...args: unknown[]) => void warned.push(args.map(String).join(" "));
  let after: ReturnType<typeof v2ThenNarrow>;
  try {
    after = v2ThenNarrow();
    assert.equal((await loadFrozenBank(after.db))!.version, "v2.0.0", "the serving default is unchanged");
  } finally {
    console.warn = realWarn;
  }
  assert.ok(
    warned.some((line) => line.includes("baseline-core@v3.0.0") && line.includes("narrower_than_serving_default")),
    "the held version is logged with its typed reason",
  );

  // A NEW start (unpinned) draws exactly the pool it drew before v3 existed: same version, same
  // subjects, same content hash — for every grade, in the legacy and the discovery-v1 selection.
  for (const params of REACH_GRID) {
    const was = pinned.get(JSON.stringify(params))!;
    const now = (await buildBaselineSnapshotFromDb(after.db, params))!;
    assert.equal(now.bankVersion, "v2.0.0", JSON.stringify(params));
    assert.deepEqual(subjectsOf(now), was.subjects, JSON.stringify(params));
    assert.equal(now.itemPoolSnapshotHash, was.ref.itemPoolSnapshotHash, JSON.stringify(params));
    assert.doesNotThrow(() => verifySnapshot(now, was.ref));
    assert.equal(now.items.some((it) => it.baseline.id.startsWith("k12-7-fixture.")), false, "no fixture item is mixed in");
  }

  // The decision, as the inventory reports it.
  clearBankCacheForTest();
  const narrow = v2ThenNarrow();
  const decision = (await selectDefaultBankVersionFromDb(narrow.db, "baseline-core", await frozenRowsOf(narrow), { prodLike: true }))!;
  assert.equal(decision.row.version, "v2.0.0");
  assert.equal(decision.unreviewed, false);
  assert.equal(decision.held.length, 1);
  assert.equal(decision.held[0].row.version, "v3.0.0");
  assert.equal(decision.held[0].reason, "narrower_than_serving_default");
  assert.equal(decision.held[0].keeps, "v2.0.0");
  for (const scope of ["legacy/start@7", "legacy/pool/reading@7", "legacy/pool/science@12", "discovery-v1/start@K", "discovery-v1/section/ela.reading@3"]) {
    assert.ok(decision.held[0].lostScopes.includes(scope), `lost ${scope}`);
  }
  assert.equal(decision.held[0].lostScopes.some((scope) => /\/math@/.test(scope)), false);
  assert.deepEqual(summarizeReach(["legacy/pool/reading@K", "legacy/pool/reading@1", "legacy/pool/reading@unknown"]), [
    "legacy/pool/reading at grade(s) K-1, no grade",
  ]);
});

test("K12-7: only frozen, approved material is weighed — a pending newer version is neither served nor read in production", async () => {
  process.env.NODE_ENV = "production";
  const pendingNarrow = v2ThenNarrow("pending_review");
  assert.equal((await loadFrozenBank(pendingNarrow.db))!.version, "v2.0.0");
  assert.deepEqual(pendingNarrow.itemQueries, ["v2id"], "the pending version's items are never loaded to decide the default");
  clearBankCacheForTest();
  // A pending version that would keep every pool still does not serve: reach never substitutes for review.
  const pendingFull = fakeBankDb(
    [
      { id: "v2id", version: "v2.0.0", reviewState: "approved" },
      { id: "v3id", version: "v3.0.0", reviewState: "pending_review" },
    ],
    { v2id: V2_ROWS, v3id: [...V2_ROWS, ...NARROW_MATH] },
  );
  const bank = (await loadFrozenBank(pendingFull.db))!;
  assert.equal(bank.version, "v2.0.0");
  assert.equal(bank.items.length, 321);
});

test("K12-7: a newer version that keeps every pool becomes the default; a session pinned BEFORE it replays the identical snapshot", async () => {
  // The pre-K12-7 persisted shape of a legacy session: bankParams without a
  // version, the bank it started on in bankRef. The hash is the golden one
  // discovery-selection.test.ts pinned for this learner on the v2 bank before
  // any of this existed.
  const GOLDEN_V2_HASH = "fnv1a64-d5c54759e32173dc";
  const persisted = {
    bankParams: { gradeBand: "7", countPerSubject: 6 },
    bankRef: { bankId: "baseline-core", bankVersion: "v2.0.0", itemPoolSnapshotHash: GOLDEN_V2_HASH },
  };
  const started = await resolveBaselineSnapshot(v2Only().db, { learnerId: "legacy-pin-learner-a", ...persisted.bankParams });
  assert.equal(started.itemPoolSnapshotHash, GOLDEN_V2_HASH);

  // v3.0.0 = everything v2 holds plus the new math pool: nothing is given up, so it serves.
  clearBankCacheForTest();
  const superset = () =>
    fakeBankDb(
      [
        { id: "v2id", version: "v2.0.0", reviewState: "approved" },
        { id: "v3id", version: "v3.0.0", reviewState: "approved" },
      ],
      { v2id: V2_ROWS, v3id: [...V2_ROWS, ...NARROW_MATH] },
    );
  assert.equal((await loadFrozenBank(superset().db))!.version, "v3.0.0");

  // The rebuild the service used before K12-7 (bankParams alone) lands on the new default and cannot replay…
  clearBankCacheForTest();
  const unpinned = await resolveBaselineSnapshot(superset().db, { learnerId: "legacy-pin-learner-a", ...persisted.bankParams });
  assert.throws(() => verifySnapshot(unpinned, persisted.bankRef), /bank_snapshot_mismatch/);

  // …the session's own pin rebuilds the frozen version it started on: same version, same content hash.
  clearBankCacheForTest();
  const params = sessionSnapshotParams("legacy-pin-learner-a", persisted);
  assert.equal(params.bankVersion, "v2.0.0");
  const replayed = await resolveBaselineSnapshot(superset().db, params);
  assert.equal(replayed.bankVersion, "v2.0.0");
  assert.equal(replayed.itemPoolSnapshotHash, GOLDEN_V2_HASH);
  assert.doesNotThrow(() => verifySnapshot(replayed, persisted.bankRef));

  // A Discovery session's own bankParams pin wins over bankRef; the dev seed is never pinned as a DB bank version.
  assert.equal(
    sessionSnapshotParams("l", { bankParams: { bankVersion: "v1.0.0" }, bankRef: { bankId: "baseline-core", bankVersion: "v2.0.0" } }).bankVersion,
    "v1.0.0",
  );
  assert.equal(
    "bankVersion" in sessionSnapshotParams("l", { bankParams: { gradeBand: "3" }, bankRef: { bankId: "baseline-fallback", bankVersion: "itembank-v1" } }),
    false,
  );
  assert.equal("bankVersion" in sessionSnapshotParams("l", { bankParams: { gradeBand: "3" } }), false);
});

test("K12-7: the session records which bank version each subject's pool came from; a record naming another version is refused", async () => {
  const snapshot = (await buildBaselineSnapshotFromDb(v2Only().db, { learnerId: "pin-learner", gradeBand: "5", countPerSubject: 6 }))!;
  const sources = subjectBankVersionsOf(snapshot);
  assert.deepEqual(Object.keys(sources), ["math", "reading", "science", "sel", "social_studies", "writing"]);
  assert.deepEqual([...new Set(Object.values(sources))], ["v2.0.0"], "one frozen version per snapshot — never a mix");
  // Rebuilding with the recorded map verifies; a map naming another version is a typed refusal.
  clearBankCacheForTest();
  const rebuilt = await buildBaselineSnapshotFromDb(v2Only().db, {
    learnerId: "pin-learner",
    gradeBand: "5",
    countPerSubject: 6,
    bankVersion: "v2.0.0",
    subjectBankVersions: sources,
  });
  assert.equal(rebuilt!.itemPoolSnapshotHash, snapshot.itemPoolSnapshotHash);
  await assert.rejects(
    () =>
      buildBaselineSnapshotFromDb(v2Only().db, {
        learnerId: "pin-learner",
        gradeBand: "5",
        bankVersion: "v2.0.0",
        subjectBankVersions: { ...sources, math: "v3.0.0" },
      }),
    (err: unknown) => err instanceof BankVersionUnavailableError && err.bankVersion === "v3.0.0",
  );
});

test("K12-7 / A4: narrower acceptance requires BOTH exact version AND an approval reference — bare version is refused", async () => {
  assert.deepEqual([...acceptedNarrowerVersions("baseline-core", {})], []);
  // Bare `<bankId>@<version>` without `;approval=<ref>` or with blank `approval=` is REFUSED.
  const bareParsed = parseAcceptedNarrowerEnv("baseline-core", {
    AIVO_BASELINE_BANK_ACCEPT_NARROWER:
      " baseline-core@v3.0.0 , baseline-core@v4.0.0;approval= , baseline-core@v5.0.0;reason=reorg , other-bank@v9.0.0, @v1, baseline-core@, garbage ",
  });
  assert.deepEqual([...bareParsed.accepted.entries()], []);
  assert.deepEqual(
    bareParsed.rejected.map((r) => [r.version, r.reason]),
    [
      ["v3.0.0", "missing_approval_reference"],
      ["v4.0.0", "missing_approval_reference"],
      ["v5.0.0", "missing_approval_reference"],
      [null, "malformed_entry"],
      [null, "malformed_entry"],
      [null, "malformed_entry"],
    ],
  );
  // Valid entry with exact `<bankId>@<version>;approval=<ref>` is accepted with its reference.
  const validParsed = parseAcceptedNarrowerEnv("baseline-core", {
    AIVO_BASELINE_BANK_ACCEPT_NARROWER: " baseline-core@v3.0.0;approval=CAB-2026-11-16 , other-bank@v9.0.0;approval=CAB-9 ",
  });
  assert.deepEqual([...validParsed.accepted.entries()], [["v3.0.0", "CAB-2026-11-16"]]);
  assert.deepEqual(validParsed.rejected, []);
  assert.deepEqual([...acceptedNarrowerVersions("baseline-core", { AIVO_BASELINE_BANK_ACCEPT_NARROWER: "baseline-core@v3.0.0;approval=CAB-2026-11-16" })], ["v3.0.0"]);

  // Direct selectServingBankVersion call without an approvalRef also holds.
  const narrowDirect = selectServingBankVersion(
    [
      { version: "v2.0.0", reviewState: "approved" },
      { version: "v3.0.0", reviewState: "approved" },
    ],
    {
      prodLike: true,
      reachOf: (r) => (r.version === "v2.0.0" ? ["legacy/pool/math@7", "legacy/pool/reading@7"] : ["legacy/pool/math@7"]),
      acceptNarrower: new Map([["v3.0.0", "   "]]),
    },
  )!;
  assert.equal(narrowDirect.row.version, "v2.0.0");
  assert.equal(narrowDirect.acceptedNarrowing.length, 0);

  const before = process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER;
  try {
    process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = "other-bank@v3.0.0;approval=CAB-1";
    assert.equal((await loadFrozenBank(v2ThenNarrow().db))!.version, "v2.0.0", "another bank's acceptance changes nothing");

    // Bare baseline-core@v3.0.0 WITHOUT approval reference is refused and keeps v2.0.0 serving.
    clearBankCacheForTest();
    process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = "baseline-core@v3.0.0";
    assert.equal((await loadFrozenBank(v2ThenNarrow().db))!.version, "v2.0.0", "missing approval ref must refuse narrowing");

    // Valid baseline-core@v3.0.0;approval=CAB-2026-11-16 promotes v3.0.0 and surfaces approvalRef.
    clearBankCacheForTest();
    process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = "baseline-core@v3.0.0;approval=CAB-2026-11-16";
    const narrow = v2ThenNarrow();
    const decision = (await selectDefaultBankVersionFromDb(narrow.db, "baseline-core", await frozenRowsOf(narrow), { prodLike: true }))!;
    assert.equal(decision.row.version, "v3.0.0");
    assert.deepEqual(decision.held, []);
    assert.equal(decision.acceptedNarrowing.length, 1);
    assert.equal(decision.acceptedNarrowing[0].replaced, "v2.0.0");
    assert.equal(decision.acceptedNarrowing[0].approvalRef, "CAB-2026-11-16");
    assert.ok(decision.acceptedNarrowing[0].lostScopes.includes("legacy/pool/reading@7"));
    assert.equal((await loadFrozenBank(v2ThenNarrow().db))!.version, "v3.0.0");
  } finally {
    if (before === undefined) delete process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER;
    else process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = before;
  }
});

test("K12-7: each newer version is judged against the default it would replace (real v1 → v2 → narrow v3 → full v4)", () => {
  const v1Rows = bankRowsFromJson(readBankJson("assessment-bank-v1.json"));
  const reach: Record<string, string[]> = {
    "v1.0.0": bankVersionReach(reachItems(v1Rows)),
    "v2.0.0": bankVersionReach(reachItems(V2_ROWS)),
    "v3.0.0": bankVersionReach(reachItems(NARROW_MATH)),
    "v4.0.0": bankVersionReach(reachItems([...V2_ROWS, ...NARROW_MATH])),
  };
  const rows = Object.keys(reach).map((version) => ({ version, reviewState: "approved" }));
  const pick = (versions: string[]) =>
    selectServingBankVersion(
      rows.filter((r) => versions.includes(r.version)),
      { prodLike: true, reachOf: (row) => reach[row.version] },
    )!;
  // The committed banks: v2 keeps everything v1 validly serves, so v2 is the default (as before K12-7).
  assert.deepEqual(lostReach(reach["v1.0.0"], reach["v2.0.0"]), []);
  assert.equal(pick(["v1.0.0", "v2.0.0"]).row.version, "v2.0.0");
  assert.deepEqual(pick(["v1.0.0", "v2.0.0"]).held, []);
  // The narrow v3 is held against v2…
  const withNarrow = pick(["v1.0.0", "v2.0.0", "v3.0.0"]);
  assert.equal(withNarrow.row.version, "v2.0.0");
  assert.deepEqual(withNarrow.held.map((h) => [h.row.version, h.keeps]), [["v3.0.0", "v2.0.0"]]);
  // …and v4, which carries every v2 pool, takes over from v2 (it is never compared with the held v3).
  const withFull = pick(["v1.0.0", "v2.0.0", "v3.0.0", "v4.0.0"]);
  assert.equal(withFull.row.version, "v4.0.0");
  assert.deepEqual(withFull.held.map((h) => [h.row.version, h.keeps]), [["v3.0.0", "v4.0.0"]]);
  // A pinned load is never subject to the default rule: the held version is still exactly loadable.
  assert.equal(selectServingBankVersion(rows, { version: "v3.0.0", prodLike: true, reachOf: (row) => reach[row.version] })!.row.version, "v3.0.0");
});

/* --------------------------- real Postgres ------------------------------ */

const SKIP = dbSuiteSkip();
const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
let db: any;
let teardown: (() => Promise<void>) | null = null;
const BANK_ID = `pin-test-${randomUUID().slice(0, 8)}`;
/** K12-7 reach fixture bank: the real v2 content as the serving default, then newer fixture versions. */
const REACH_BANK_ID = `k12-7-fixture-${randomUUID().slice(0, 8)}`;
const versionIds: string[] = [];
let insertFixtureVersion: (
  bankId: string,
  version: string,
  rows: any[],
  opts?: { reviewState?: string; frozen?: boolean },
) => Promise<void>;

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, assessmentBankVersions, assessmentBankItems } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  insertFixtureVersion = async (bankId, version, rows, opts = {}) => {
    const frozen = opts.frozen ?? true;
    const [v] = await db
      .insert(assessmentBankVersions)
      .values({
        bankId,
        version,
        contentHash: `sha256:${"0".repeat(64)}`,
        reviewedBy: "bank-version-pinning test (synthetic reviewer)",
        reviewedAt: new Date(),
        reviewState: opts.reviewState ?? "approved",
        frozen,
        frozenAt: frozen ? new Date() : null,
      })
      .returning();
    versionIds.push(v.id);
    await db.insert(assessmentBankItems).values(rows.map((r) => ({ ...r, bankVersionId: v.id })));
  };
  const insertVersion = (version: string, rows: any[]) => insertFixtureVersion(BANK_ID, version, rows);
  await insertVersion("v2.0.0", V2_ROWS);
  // A FULL bank under the higher version (re-keyed, so a test can tell which
  // version served). It used to be a 5-item slice — a newer version narrower
  // than v2, which the K12-7 reach rule deliberately no longer serves; the
  // narrow case has its own suite below.
  await insertVersion("v10.0.0", V2_ROWS.map((r) => ({ ...r, itemKey: `${r.itemKey}-v10` })));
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
  assert.equal(latest!.items.length, 321);
  assert.ok(latest!.items.every((it) => it.itemKey.endsWith("-v10")));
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

test("Postgres (K12-7): a NEWER frozen, approved version holding one subject's pool leaves every other subject and grade served as before", { skip: SKIP }, async () => {
  const { assessmentBankVersions: versions } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const frozenRows = () =>
    db.select().from(versions).where(and(eq(versions.bankId, REACH_BANK_ID), eq(versions.frozen, true)));
  /** What a NEW baseline can measure from the default, per grade and subject, under both selections. */
  const reachOfDefault = async () => {
    clearBankCacheForTest();
    const bank = (await loadFrozenBank(db, REACH_BANK_ID))!;
    return {
      version: bank.version,
      itemCount: bank.items.length,
      fixtureItems: bank.items.filter((it) => it.itemKey.startsWith("k12-7-fixture.")).length,
      grades: BASELINE_COVERAGE_GRADES.filter((g) => g.label !== "PreK").map((g) => {
        const c = baselineCoverageForGrade(bank.items, g.stored, { selection: "legacy" });
        return {
          grade: g.label,
          legacyStart: c.legacy.adequate,
          discoveryStart: c.discovery.adequate,
          subjects: c.subjects.map((s) => [s.subject, s.itemsInWindow, s.measurable]),
          sections: c.discovery.sections.map((s) => [s.section, s.availability, s.inWindow]),
        };
      }),
    };
  };
  const envBefore = process.env.NODE_ENV;
  try {
    // The serving default: the real, review-approved v2 content.
    await insertFixtureVersion(REACH_BANK_ID, "v2.0.0", V2_ROWS);
    process.env.NODE_ENV = "production";
    const before = await reachOfDefault();
    assert.equal(before.version, "v2.0.0");
    assert.equal(before.itemCount, 321);
    assert.ok(before.grades.every((g) => g.legacyStart && g.discoveryStart), "v2 starts at every grade K-12");

    // Published afterwards, all NEWER than the default:
    //   v3.0.0  frozen + approved, a qualified math pool and nothing else  → held
    //   v4.0.0  every v2 pool plus the math pool, approved but NOT frozen   → never read
    //   v5.0.0  every v2 pool plus the math pool, frozen but pending review → never served in production
    await insertFixtureVersion(REACH_BANK_ID, "v3.0.0", NARROW_MATH);
    await insertFixtureVersion(REACH_BANK_ID, "v4.0.0", [...V2_ROWS, ...NARROW_MATH], { frozen: false });
    await insertFixtureVersion(REACH_BANK_ID, "v5.0.0", [...V2_ROWS, ...NARROW_MATH], { reviewState: "pending_review" });

    for (const env of ["production", "staging", "test"]) {
      process.env.NODE_ENV = env;
      assert.deepEqual(await reachOfDefault(), before, `${env}: reach of the default is unchanged`);
    }

    process.env.NODE_ENV = "production";
    clearBankCacheForTest();
    const decision = (await selectDefaultBankVersionFromDb(db, REACH_BANK_ID, await frozenRows(), { prodLike: true }))!;
    assert.equal(decision.row.version, "v2.0.0");
    assert.deepEqual(
      decision.held.map((h) => [h.row.version, h.reason, h.keeps]),
      [["v3.0.0", "narrower_than_serving_default", "v2.0.0"]],
      "only the approved narrow version is held: the pending and the unfrozen one were never candidates",
    );
    for (const scope of ["legacy/start@K", "legacy/start@12", "legacy/pool/reading@6", "legacy/pool/writing@12", "discovery-v1/start@9"]) {
      assert.ok(decision.held[0].lostScopes.includes(scope), `v3 would give up ${scope}`);
    }

    // The held version is still exactly loadable by a pin (it is frozen and approved) — it is only not the default.
    clearBankCacheForTest();
    assert.equal((await loadFrozenBank(db, REACH_BANK_ID, "v3.0.0"))!.items.length, NARROW_MATH.length);
    // The unfrozen and (in production) the pending version are not loadable even by a pin.
    assert.equal(await loadFrozenBank(db, REACH_BANK_ID, "v4.0.0"), null);
    assert.equal(await loadFrozenBank(db, REACH_BANK_ID, "v5.0.0"), null);

    // Once the full version is review-approved it keeps every pool and becomes the default.
    await db.update(versions).set({ reviewState: "approved" }).where(and(eq(versions.bankId, REACH_BANK_ID), eq(versions.version, "v5.0.0")));
    const afterApproval = await reachOfDefault();
    assert.equal(afterApproval.version, "v5.0.0");
    assert.equal(afterApproval.fixtureItems, NARROW_MATH.length);
    assert.ok(afterApproval.grades.every((g) => g.legacyStart && g.discoveryStart));
    for (const [i, g] of afterApproval.grades.entries()) {
      for (const [subject, inWindow] of g.subjects) {
        const was = before.grades[i].subjects.find((s) => s[0] === subject)!;
        assert.ok((inWindow as number) >= (was[1] as number), `${subject} @ ${g.grade} keeps its pool`);
      }
    }
  } finally {
    process.env.NODE_ENV = envBefore;
    clearBankCacheForTest();
  }
});

test("Postgres (C6): bounded default-version cache picks up newly approved version mid-process while pinned version stays fixed", { skip: SKIP }, async () => {
  const ttlBefore = process.env.AIVO_BASELINE_BANK_CACHE_TTL_MS;
  const envBefore = process.env.NODE_ENV;
  const refreshBankId = `c6-refresh-${randomUUID().slice(0, 8)}`;
  try {
    process.env.NODE_ENV = "production";
    process.env.AIVO_BASELINE_BANK_CACHE_TTL_MS = "25";
    clearBankCacheForTest();

    await insertFixtureVersion(refreshBankId, "v2.0.0", V2_ROWS);
    const startA = await loadFrozenBank(db, refreshBankId);
    assert.equal(startA!.version, "v2.0.0");
    assert.equal(startA!.items.length, V2_ROWS.length);

    // Approve a cumulative v3.0.0 mid-process WITHOUT calling clearBankCacheForTest().
    const v3Rows = [...V2_ROWS, ...NARROW_MATH];
    await insertFixtureVersion(refreshBankId, "v3.0.0", v3Rows);

    // Within TTL (<25ms) the cached v2 default may still answer, so wait past TTL.
    await new Promise((r) => setTimeout(r, 40));

    // A new unpinned start now picks up v3.0.0 without process restart or cache clear.
    const startB = await loadFrozenBank(db, refreshBankId);
    assert.equal(startB!.version, "v3.0.0");
    assert.equal(startB!.items.length, v3Rows.length);

    // Session A's pinned version v2.0.0 still loads v2.0.0 identically.
    const pinnedA = await loadFrozenBank(db, refreshBankId, "v2.0.0");
    assert.equal(pinnedA!.version, "v2.0.0");
    assert.equal(pinnedA!.items.length, V2_ROWS.length);
  } finally {
    if (ttlBefore === undefined) delete process.env.AIVO_BASELINE_BANK_CACHE_TTL_MS;
    else process.env.AIVO_BASELINE_BANK_CACHE_TTL_MS = ttlBefore;
    process.env.NODE_ENV = envBefore;
    clearBankCacheForTest();
  }
});

test("Postgres (A4): narrower bank acceptance requires an approval reference and audits both acceptances and refusals", { skip: SKIP }, async () => {
  const { auditEvents } = await import("@aivo/db");
  const { desc, eq } = await import("drizzle-orm");
  const envBefore = process.env.NODE_ENV;
  const acceptBefore = process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER;
  const a4BankId = `a4-audit-${randomUUID().slice(0, 8)}`;
  try {
    process.env.NODE_ENV = "production";
    await insertFixtureVersion(a4BankId, "v2.0.0", V2_ROWS);
    await insertFixtureVersion(a4BankId, "v3.0.0", NARROW_MATH);

    // 1. Bare `<bankId>@v3.0.0` without approval reference is refused and audited.
    clearBankCacheForTest();
    process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = `${a4BankId}@v3.0.0`;
    const refusedBank = (await loadFrozenBank(db, a4BankId))!;
    assert.equal(refusedBank.version, "v2.0.0");

    const refusedRows = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.resourceId, `${a4BankId}@v3.0.0`))
      .orderBy(desc(auditEvents.seq));
    assert.equal(refusedRows.length, 1);
    assert.equal(refusedRows[0].eventType, "BASELINE_NARROWER_BANK_REFUSED");
    assert.equal(refusedRows[0].resourceType, "assessment_bank_version");
    assert.equal((refusedRows[0].details as any).reason, "missing_approval_reference");
    assert.equal((refusedRows[0].details as any).requestedVersion, "v3.0.0");
    assert.ok(typeof refusedRows[0].hash === "string" && refusedRows[0].hash.length === 64);

    // 2. `<bankId>@v3.0.0;approval=CAB-2026-11-16` promotes v3.0.0 and audits acceptance with approvalRef.
    clearBankCacheForTest();
    process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = `${a4BankId}@v3.0.0;approval=CAB-2026-11-16`;
    const acceptedBank = (await loadFrozenBank(db, a4BankId))!;
    assert.equal(acceptedBank.version, "v3.0.0");

    const auditRows = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.resourceId, `${a4BankId}@v3.0.0`))
      .orderBy(desc(auditEvents.seq));
    assert.equal(auditRows.length, 2);
    assert.equal(auditRows[0].eventType, "BASELINE_NARROWER_BANK_ACCEPTED");
    assert.equal((auditRows[0].details as any).approvalRef, "CAB-2026-11-16");
    assert.equal((auditRows[0].details as any).acceptedVersion, "v3.0.0");
    assert.equal((auditRows[0].details as any).replacedVersion, "v2.0.0");
    assert.ok((auditRows[0].details as any).lostScopeCount > 0);
    assert.equal(auditRows[0].prevHash, refusedRows[0].hash, "hash-chained onto prior audit row");
  } finally {
    if (acceptBefore === undefined) delete process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER;
    else process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER = acceptBefore;
    process.env.NODE_ENV = envBefore;
    clearBankCacheForTest();
  }
});
