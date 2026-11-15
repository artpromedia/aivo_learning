// =============================================================================
// restore-drill-gate.test.mjs
// -----------------------------------------------------------------------------
// The release-side half of C08: the release manifest builder / verifier must
// pin the backup-dr ops image by a REAL digest (absent / all-zero pins are
// refused) and the production promotion gate must accept ONLY a fresh,
// passed, hash-bound, signed, identity-bound restore-drill receipt.
//
// Covered:
//   builder   : opsImages.backup-dr emitted from the digest; REQUIRED
//               ops-image missing → refused; all-zero digest → refused
//   verifier  : opsImages digest zero / kind wrong / repository wrong /
//               required ops-image absent → FAIL; plain manifests unchanged
//   receipt   : verifyRestoreReceipt() passes the reference receipt and
//               fails on: stale, future, outcome failed, sha mismatch, wrong
//               HMAC key, unsigned + --require-signature, missing sidecar,
//               image digest not accepted (manifest pin OR live digest),
//               zero digest, wrong stanza, wrong recoveryDb / a weaker
//               required-table set than the gate pins (a manual Job with
//               RECOVERY_DB / REQUIRED_TABLES overridden), empty sentinels, sentinel not
//               found, must-be-absent sentinel present, PITR target not
//               reached, rto 0, orphans/gaps, credentials present, missing
//               receipt, and the RPO bound: stale replay (lag above
//               --max-recovery-lag-hours, or derived from the receipt's own
//               timestamps), WAL-archive gap (recovered segment < archive
//               max / archiveEndReached false), recovered LSN before the
//               backup's stop LSN / backupStopLsnReached false
//   gate      : verify-release-manifest.mjs --require-restore-drill end-to-
//               end (pass; missing receipt; stale; unsigned with
//               --require-restore-signature; manifest without the pin)
//   fetch     : scripts/ci/fetch-restore-receipt.sh with a kubectl shim
//               copies the ConfigMap byte-exact and extracts the live digest;
//               a missing ConfigMap fails closed
//
// Run: node --test scripts/ci/__tests__/restore-drill-gate.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRestoreReceipt } from "../verify-restore-receipt.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const BUILDER = join(ROOT, "scripts", "ci", "build-release-manifest.mjs");
const VERIFIER = join(ROOT, "scripts", "ci", "verify-release-manifest.mjs");
const FETCH = join(ROOT, "scripts", "ci", "fetch-restore-receipt.sh");

const COMMIT = "ab".repeat(20);
const AI_DIGEST = `sha256:${"1".repeat(64)}`;
const TUTOR_DIGEST = `sha256:${"2".repeat(64)}`;
const DR_DIGEST = `sha256:${"d".repeat(64)}`;
const LIVE_DIGEST = `sha256:${"e".repeat(64)}`;
const ZERO = `sha256:${"0".repeat(64)}`;
const KEY = "gate-test-key";

const COMPONENTS = {
  registry: "ghcr.io",
  imagePrefix: "ghcr.io/artpromedia",
  components: [
    { name: "ai-svc", kind: "python-service", image: "aivo-ai-svc", required: true },
    { name: "tutor-svc", kind: "node-service", image: "aivo-tutor-svc", required: true },
    {
      name: "backup-dr",
      kind: "ops-image",
      image: "aivo-pgbackrest",
      required: true,
      deploy: "cronjob-manifest",
      namespace: "aivo-system",
      cronjobManifest: "infra/backup/restore-verify-cronjob.yaml",
    },
  ],
};

function sealedScorecard() {
  return {
    schemaVersion: 2,
    status: "certified",
    executionMode: "post-image-http",
    gitSha: COMMIT,
    aiSvcImageDigest: AI_DIGEST,
    tutorSvcImageDigest: TUTOR_DIGEST,
    provider: { name: "anthropic", model: "anthropic/claude-sonnet-4-6" },
  };
}

function buildFixture({ digests = { "ai-svc": AI_DIGEST, "tutor-svc": TUTOR_DIGEST, "backup-dr": DR_DIGEST }, components = COMPONENTS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "restore-gate-"));
  const componentsPath = join(dir, "components.json");
  writeFileSync(componentsPath, JSON.stringify(components));
  const digestsPath = join(dir, "digests.json");
  writeFileSync(digestsPath, JSON.stringify(digests));
  const scorecardPath = join(dir, "scorecard.json");
  writeFileSync(scorecardPath, JSON.stringify(sealedScorecard()));
  const evidencePath = join(dir, "evidence.json");
  writeFileSync(evidencePath, "{}\n");
  const manifestPath = join(dir, "release-manifest.json");
  const build = spawnSync(
    "node",
    [BUILDER, "--commit", COMMIT, "--ref", "refs/heads/main", "--run-id", "1", "--digests", digestsPath, "--components-json", componentsPath, "--out", manifestPath, "--scorecard", scorecardPath, "--evidence-manifest", evidencePath],
    { encoding: "utf8" }
  );
  return { dir, componentsPath, manifestPath, build };
}

function verify(f, extra = [], env = {}) {
  return spawnSync("node", [VERIFIER, "--manifest", f.manifestPath, "--components-json", f.componentsPath, ...extra], { encoding: "utf8", env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: "", ...env } });
}

function mutateManifest(f, fn) {
  const m = JSON.parse(readFileSync(f.manifestPath, "utf8"));
  fn(m);
  writeFileSync(f.manifestPath, JSON.stringify(m, null, 2));
}

// Reference receipt — the shape infra/backup/verify-restore.sh writes.
function referenceReceipt(over = {}) {
  const base = {
    schemaVersion: 1,
    kind: "aivo-restore-drill-receipt",
    drillId: "20260921T040000Z-42-abcdef012345",
    outcome: "passed",
    detail: "restore verified against a booted recovery instance of backup 20260921-010000F",
    stanza: "aivo",
    recoveryDb: "aivo",
    restoreSource: "pgbackrest",
    requestedTarget: { type: "latest", time: null },
    backup: { label: "20260921-010000F", type: "full", timestampStart: "2026-09-21T01:00:00Z", timestampStop: "2026-09-21T01:04:00Z", lsnStart: "5/1A000028", lsnStop: "5/1A0F0000", manifestSha256: null, walArchiveMin: "000000010000000500000001", walArchiveMax: "00000001000000050000001B", backupLabelFile: { label: "pgBackRest backup started at 2026-09-21 01:00:00", startWal: "5/1A000028", startTime: "2026-09-21 01:00:00 UTC", checkpoint: "5/1A000060" } },
    recovered: { lsn: "5/1B2C3D40", lastReplayTimestamp: "2026-09-21T03:58:11.123456Z", timelineId: "2", lastReplayedWalSegment: "00000002000000050000001B", backupStopLsnReached: true, archiveEndReached: true, promotedAt: "2026-09-21T04:06:10Z", inRecovery: false, targetReached: null, secondsBeforeTarget: null },
    measured: { drillStartedAt: "2026-09-21T04:00:00Z", restoreSeconds: 240.5, bootSeconds: 120.2, verifySeconds: 9.7, rtoSeconds: 360.7, totalSeconds: 371.1, recoveryLagSeconds: 469, maxRecoveryLagSeconds: 93600 },
    checks: {
      migrationJournal: true,
      requiredTables: [
        { table: "tenants", rows: 812 },
        { table: "learners", rows: 30412 },
        { table: "iep_profiles", rows: 2104 },
        { table: "audit_events", rows: 9812311 },
      ],
      sentinels: [{ table: "tenants", column: "id", value: "6e0d6c1e-3a3d-4a2b-9c48-2f0c2b0c1a11", rows: 1, found: true }],
      sentinelsAbsent: [],
      orphanLearners: 0,
      auditChainGaps: 0,
    },
    image: { digest: DR_DIGEST, repository: "ghcr.io/artpromedia/aivo-pgbackrest" },
    scriptSha256: "9".repeat(64),
    releaseCommit: COMMIT,
    credentials: { sourceConnectionCredentialsPresent: false, repositoryAccess: "read-only" },
    host: "backup-restore-verify-x",
    scratchRoot: "/var/lib/aivo-restore/scratch",
    drillDir: "/var/lib/aivo-restore/scratch/drill-20260921T040000Z-42-abcdef012345",
    generatedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  };
  return deepMerge(base, over);
}

function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) ? deepMerge(a[k], v) : v;
  }
  return out;
}

function pack(receipt, { key = KEY, sign = true, tamperAfterHash = null } = {}) {
  let bytes = Buffer.from(`${JSON.stringify(receipt, null, 2)}\n`, "utf8");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const hmac = sign ? createHmac("sha256", key).update(bytes).digest("hex") : null;
  if (tamperAfterHash) bytes = Buffer.from(tamperAfterHash(bytes.toString("utf8")), "utf8");
  return { receiptBytes: bytes, sha256Sidecar: `${sha}\n`, hmacSidecar: hmac ? `${hmac}\n` : null };
}

function writeReceipt(dir, packed, name = "receipt") {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), packed.receiptBytes);
  writeFileSync(join(dir, `${name}.sha256`), packed.sha256Sidecar);
  if (packed.hmacSidecar) writeFileSync(join(dir, `${name}.hmac`), packed.hmacSidecar);
  return join(dir, `${name}.json`);
}

const okArgs = { hmacKey: KEY, requireSignature: true, acceptedImageDigests: [DR_DIGEST], expectedStanza: "aivo", maxAgeHours: 48 };

// ── builder ──────────────────────────────────────────────────────────────────

test("builder pins the backup-dr ops image under manifest.opsImages from the built digest", () => {
  const f = buildFixture();
  try {
    assert.equal(f.build.status, 0, f.build.stderr);
    const m = JSON.parse(readFileSync(f.manifestPath, "utf8"));
    assert.deepEqual(m.opsImages, {
      "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: DR_DIGEST, kind: "ops-image", manifestTemplate: "infra/backup/restore-verify-cronjob.yaml" },
    });
    assert.ok(!m.images["backup-dr"], "an ops image is never a service rollout entry");
    const v = verify(f);
    assert.equal(v.status, 0, v.stderr);
    assert.match(v.stdout, /backup-dr \(ops\)/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test("builder refuses a release whose REQUIRED backup-dr digest is absent, and any all-zero digest", () => {
  const absent = buildFixture({ digests: { "ai-svc": AI_DIGEST, "tutor-svc": TUTOR_DIGEST } });
  try {
    assert.equal(absent.build.status, 1);
    assert.match(absent.build.stderr, /missing digests for REQUIRED component\(s\): backup-dr/);
  } finally {
    rmSync(absent.dir, { recursive: true, force: true });
  }
  const zero = buildFixture({ digests: { "ai-svc": AI_DIGEST, "tutor-svc": TUTOR_DIGEST, "backup-dr": ZERO } });
  try {
    assert.equal(zero.build.status, 1);
    assert.match(zero.build.stderr, /digest for "backup-dr" is the all-zero placeholder/);
  } finally {
    rmSync(zero.dir, { recursive: true, force: true });
  }
});

// ── verifier: opsImages ──────────────────────────────────────────────────────

test("verifier rejects zero / mismatched / missing ops-image pins", () => {
  for (const [label, fn, re] of [
    ["zero digest", (m) => (m.opsImages["backup-dr"].digest = ZERO), /opsImage "backup-dr": all-zero digest is a placeholder/],
    ["wrong kind", (m) => (m.opsImages["backup-dr"].kind = "node-service"), /opsImage "backup-dr": invalid kind/],
    ["foreign repository", (m) => (m.opsImages["backup-dr"].repository = "docker.io/library/postgres"), /is not under ghcr.io\/artpromedia/],
    ["mutable tag", (m) => (m.opsImages["backup-dr"].tag = "latest"), /mutable\/non-immutable tag/],
    ["absent pin", (m) => delete m.opsImages, /REQUIRED ops-image component "backup-dr" is missing from manifest opsImages/],
    ["zero image digest", (m) => (m.images["ai-svc"].digest = ZERO), /image "ai-svc": all-zero digest is a placeholder/],
  ]) {
    const f = buildFixture();
    try {
      mutateManifest(f, fn);
      const v = verify(f);
      assert.equal(v.status, 1, label);
      assert.match(v.stderr, re, label);
    } finally {
      rmSync(f.dir, { recursive: true, force: true });
    }
  }
});

// ── receipt verification (library) ──────────────────────────────────────────

test("reference receipt verifies (signed, fresh, identity-bound)", () => {
  const res = verifyRestoreReceipt({ ...pack(referenceReceipt()), ...okArgs });
  assert.deepEqual(res.errors, []);
  assert.equal(res.ok, true);
  // identity may also be the digest the cluster's CronJob runs
  const live = verifyRestoreReceipt({ ...pack(referenceReceipt({ image: { digest: LIVE_DIGEST } })), ...okArgs, acceptedImageDigests: [DR_DIGEST, LIVE_DIGEST] });
  assert.equal(live.ok, true, live.errors.join("; "));
});

test("receipt failures suppress sentinel values and legacy detail without accepting failed recovery", () => {
  const secret = "private-operator-sentinel-value";
  const res = verifyRestoreReceipt({ ...pack(referenceReceipt({ outcome: "failed", detail: secret,
    checks: { sentinels: [{ table: "tenants", column: "id", value: secret, rows: 0, found: false }] },
  })), ...okArgs });
  assert.equal(res.ok, false);
  assert.match(res.errors.join(";"), /required sentinel not found/);
  assert.doesNotMatch(res.errors.join(";") + res.warnings.join(";"), new RegExp(secret));
});

test("receipt rejections: every evidence, freshness, identity and integrity failure", () => {
  const cases = [
    ["stale", pack(referenceReceipt({ generatedAt: new Date(Date.now() - 72 * 3_600_000).toISOString() })), {}, /STALE/],
    ["future", pack(referenceReceipt({ generatedAt: new Date(Date.now() + 2 * 3_600_000).toISOString() })), {}, /in the future/],
    ["failed outcome", pack(referenceReceipt({ outcome: "failed", detail: "sentinel not found" })), {}, /outcome is "failed"/],
    ["sha mismatch", pack(referenceReceipt(), { tamperAfterHash: (s) => s.replace('"passed"', '"passed"  ') }), {}, /bytes were altered/],
    ["wrong key", pack(referenceReceipt(), { key: "other" }), {}, /does not verify with the configured signing key/],
    ["unsigned + required", pack(referenceReceipt(), { sign: false }), {}, /carries no receipt.hmac signature/],
    ["no key but required", pack(referenceReceipt()), { hmacKey: null }, /no receipt signing key available/],
    ["missing sha sidecar", { ...pack(referenceReceipt()), sha256Sidecar: null }, {}, /no valid receipt.sha256 sidecar/],
    ["unknown image", pack(referenceReceipt({ image: { digest: `sha256:${"f".repeat(64)}` } })), {}, /evidence from an unknown binary/],
    ["zero image", pack(referenceReceipt({ image: { digest: ZERO } })), {}, /all-zero placeholder/],
    ["no accepted digest", pack(referenceReceipt()), { acceptedImageDigests: [] }, /no accepted image digest/],
    ["wrong stanza", pack(referenceReceipt({ stanza: "staging" })), {}, /receipt.stanza "staging"/],
    ["no backup label", pack(referenceReceipt({ backup: { label: "" } })), {}, /backup.label missing/],
    ["bad lsn", pack(referenceReceipt({ recovered: { lsn: "n/a" } })), {}, /not a WAL location/],
    ["still in recovery", pack(referenceReceipt({ recovered: { inRecovery: true } })), {}, /recovery did not complete/],
    ["pitr not reached", pack(referenceReceipt({ requestedTarget: { type: "time", time: "2026-09-21 03:00:00+00" }, recovered: { targetReached: false, secondsBeforeTarget: -4 } })), {}, /targetReached is false/],
    ["rto zero", pack(referenceReceipt({ measured: { rtoSeconds: 0 } })), {}, /rtoSeconds is not a positive measurement/],
    ["no lag", pack(referenceReceipt({ measured: { recoveryLagSeconds: null } })), {}, /recoveryLagSeconds is not a measurement/],
    // ── RPO bound: a FRESH, signed, passed receipt over STALE data ──
    ["stale replay (51 days)", pack(referenceReceipt({ recovered: { lastReplayTimestamp: "2026-08-01T04:00:00Z" }, measured: { recoveryLagSeconds: 4406400 } })), {}, /RPO bound violated: receipt.measured.recoveryLagSeconds 4406400 \(1224.0h.*exceeds 26h/],
    ["stale replay, measured lag lies", pack(referenceReceipt({ recovered: { lastReplayTimestamp: "2026-08-01T04:00:00Z" } })), {}, /RPO bound violated: last replayed commit 2026-08-01T04:00:00Z is 1224.1h before promotion/],
    ["lag above a tighter bound", pack(referenceReceipt()), { maxRecoveryLagHours: 0.1 }, /recoveryLagSeconds 469 .*exceeds 0.1h/],
    ["wal-archive gap (segment)", pack(referenceReceipt({ recovered: { lastReplayedWalSegment: "000000020000000500000019" } })), {}, /WAL-archive gap: recovery stopped in segment 000000020000000500000019 but the archive held segments up to 00000001000000050000001B/],
    ["wal-archive gap (flag)", pack(referenceReceipt({ recovered: { archiveEndReached: false } })), {}, /archiveEndReached is false/],
    ["no archive max", pack(referenceReceipt({ backup: { walArchiveMax: null } })), {}, /walArchiveMax is not a WAL segment name/],
    ["no recovered segment", pack(referenceReceipt({ recovered: { lastReplayedWalSegment: null } })), {}, /lastReplayedWalSegment is not a WAL segment name/],
    ["lsn before backup stop", pack(referenceReceipt({ recovered: { lsn: "5/1A0E0000" } })), {}, /recovered.lsn 5\/1A0E0000 is before receipt.backup.lsnStop 5\/1A0F0000/],
    ["no backup stop lsn", pack(referenceReceipt({ backup: { lsnStop: "" } })), {}, /backup.lsnStop is not a WAL location/],
    ["stop lsn flag false", pack(referenceReceipt({ recovered: { backupStopLsnReached: false } })), {}, /backupStopLsnReached is false/],
    ["no journal", pack(referenceReceipt({ checks: { migrationJournal: false } })), {}, /migrationJournal is not true/],
    ["empty table", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0 }] } })), {}, /not recorded as non-empty/],
    // A legitimately-empty acceptance must be the DRILL's own baseline record:
    // emptyAccepted without baselineRows 0, or with rows that are not 0,
    // never verifies.
    ["forged emptyAccepted (no baseline)", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0, emptyAccepted: true }] } })), {}, /not recorded as non-empty/],
    ["forged emptyAccepted (nonzero baseline)", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0, baselineRows: 3, emptyAccepted: true }] } })), {}, /not recorded as non-empty/],
    // The gate recomputes the zero baseline's evidence window itself: an
    // accepted-empty row with no window, or whose window ended before the
    // drilled backup (receipt.backup.timestampStop 2026-09-21T01:04:00Z), is
    // a stale or forged acceptance and never verifies.
    ["forged emptyAccepted (no evidence window)", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0, baselineRows: 0, emptyAccepted: true, baselineDrift: false }] } })), {}, /not recorded as non-empty/],
    ["stale zero baseline (window before the drilled backup)", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0, baselineRows: 0, baselineNotAfter: "2026-09-20T00:00:00Z", emptyAccepted: true, baselineDrift: false }] } })), {}, /not recorded as non-empty/],
    // ── pinned database + table set (a manual Job with RECOVERY_DB /
    //    REQUIRED_TABLES overridden restores the real stanza but verifies
    //    less — refused by the gate's OWN pins, which default to the CronJob
    //    contract and are never taken from the receipt) ──
    ["wrong recovery db", pack(referenceReceipt({ recoveryDb: "postgres" })), {}, /receipt.recoveryDb "postgres" != expected "aivo"/],
    ["weaker table set", pack(referenceReceipt({ checks: { requiredTables: [{ table: "anything", rows: 1 }] } })), {}, /pinned required table set not verified: tenants, learners, iep_profiles, audit_events missing from receipt.checks.requiredTables \(recorded verified: anything\)/],
    ["one pinned table dropped", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 812 }, { table: "learners", rows: 30412 }, { table: "iep_profiles", rows: 2104 }] } })), {}, /pinned required table set not verified: audit_events missing/],
    ["pinned table recorded empty", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 812 }, { table: "learners", rows: 30412 }, { table: "iep_profiles", rows: 2104 }, { table: "audit_events", rows: 0 }] } })), {}, /pinned required table set not verified: audit_events missing/],
    ["pinned table set empty", pack(referenceReceipt()), { requiredTables: [] }, /required-tables must name at least one table/],
    ["pinned table name invalid", pack(referenceReceipt()), { requiredTables: ["tenants", "audit_events; drop"] }, /required-tables carries invalid table names: \["audit_events; drop"\]/],
    ["pinned recovery db empty", pack(referenceReceipt()), { expectedRecoveryDb: "" }, /recovery-db must be a non-empty database name/],
    ["no sentinels", pack(referenceReceipt({ checks: { sentinels: [] } })), {}, /sentinels is empty/],
    ["sentinel not found", pack(referenceReceipt({ checks: { sentinels: [{ table: "tenants", column: "id", value: "x", rows: 0, found: false }] } })), {}, /required sentinel not found/],
    ["absent sentinel present", pack(referenceReceipt({ checks: { sentinelsAbsent: [{ table: "tenants", column: "id", value: "b", rows: 1, found: true }] } })), {}, /must-be-absent sentinel is present/],
    ["orphans", pack(referenceReceipt({ checks: { orphanLearners: 3 } })), {}, /orphanLearners is 3/],
    ["gaps", pack(referenceReceipt({ checks: { auditChainGaps: 1 } })), {}, /auditChainGaps is 1/],
    ["credentials present", pack(referenceReceipt({ credentials: { sourceConnectionCredentialsPresent: true } })), {}, /sourceConnectionCredentialsPresent is not false/],
    ["wrong kind", pack(referenceReceipt({ kind: "something-else" })), {}, /receipt.kind/],
    ["empty receipt", { receiptBytes: Buffer.alloc(0), sha256Sidecar: null, hmacSidecar: null }, {}, /empty\/missing/],
  ];
  for (const [label, packed, over, re] of cases) {
    const res = verifyRestoreReceipt({ ...packed, ...okArgs, ...over });
    assert.equal(res.ok, false, `${label} must fail`);
    assert.ok(res.errors.some((e) => re.test(e)), `${label}: expected ${re} in ${JSON.stringify(res.errors)}`);
  }
  // The verify-2 scenario end to end: a fresh, signed, PASSED, RPO-bounded
  // receipt from `kubectl create job --from=cronjob/backup-restore-verify`
  // with RECOVERY_DB=postgres REQUIRED_TABLES=anything overridden — refused
  // on BOTH pins with the library DEFAULTS (no caller has to remember the
  // flags), and the errors name the override.
  const weaker = verifyRestoreReceipt({ ...pack(referenceReceipt({ recoveryDb: "postgres", checks: { requiredTables: [{ table: "anything", rows: 1 }], sentinels: [{ table: "tenants", column: "name", value: "Tenant One", rows: 1, found: true }] } })), ...okArgs });
  assert.equal(weaker.ok, false, "a weaker-but-fresh receipt promoted");
  assert.equal(weaker.errors.length, 2, weaker.errors.join("; "));
  assert.match(weaker.errors[0], /receipt.recoveryDb "postgres" != expected "aivo".*RECOVERY_DB overridden on a manual Job/);
  assert.match(weaker.errors[1], /pinned required table set not verified.*REQUIRED_TABLES overridden on a manual Job/);
  // a receipt that verified MORE than the pinned set is fine (superset), the
  // pins are configurable, and null disables the table pin EXPLICITLY only
  assert.equal(verifyRestoreReceipt({ ...pack(referenceReceipt()), ...okArgs, requiredTables: ["tenants"] }).ok, true);
  // A pinned table the DRILL accepted as legitimately empty against its
  // trusted backup-time baseline (rows 0, baselineRows 0, emptyAccepted,
  // with a baselineNotAfter evidence window covering the drilled backup)
  // verifies — the fix for the real drill failing on a source database whose
  // iep_profiles genuinely holds 0 rows.
  const emptyBaselineOk = verifyRestoreReceipt({
    ...pack(referenceReceipt({ checks: { requiredTables: [
      { table: "tenants", rows: 812 },
      { table: "learners", rows: 30412 },
      { table: "iep_profiles", rows: 0, baselineRows: 0, baselineNotAfter: "2026-10-01T00:00:00Z", emptyAccepted: true, baselineDrift: false },
      { table: "audit_events", rows: 9812311 },
    ] } })),
    ...okArgs,
  });
  assert.equal(emptyBaselineOk.ok, true, JSON.stringify(emptyBaselineOk.problems));
  assert.equal(verifyRestoreReceipt({ ...pack(referenceReceipt({ recoveryDb: "aivo_blue" })), ...okArgs, expectedRecoveryDb: "aivo_blue" }).ok, true);
  const extra = verifyRestoreReceipt({ ...pack(referenceReceipt()), ...okArgs, requiredTables: ["tenants", "lesson_runs"] });
  assert.equal(extra.ok, false);
  assert.ok(extra.errors.some((e) => /pinned required table set not verified: lesson_runs missing/.test(e)), extra.errors.join("; "));
  assert.equal(verifyRestoreReceipt({ ...pack(referenceReceipt({ checks: { requiredTables: [{ table: "anything", rows: 1 }] } })), ...okArgs, requiredTables: null }).ok, true, "null disables the pinned set explicitly");
  // unsigned receipt without requirement: hash-only with a warning (never silent)
  const soft = verifyRestoreReceipt({ ...pack(referenceReceipt(), { sign: false }), ...okArgs, hmacKey: null, requireSignature: false });
  assert.equal(soft.ok, true);
  assert.match(soft.warnings.join(" "), /unsigned/);
  // RPO bound scoping: a PITR receipt is exempt from the archive-end /
  // segment bound (its target is intentionally in the past) but NOT from the
  // time bound: the target itself must lie inside the window, its last
  // replayed commit must be as fresh as a latest drill's, and the backup's
  // stop LSN must still have been reached.
  const nowMs = Date.now();
  const pgTs = (ms) => `${new Date(ms).toISOString().slice(0, 10)} ${new Date(ms).toISOString().slice(11, 19)}+00`;
  const pitrTargetMs = nowMs - 3 * 3_600_000; // 1h before generatedAt (now - 2h)
  const pitr = referenceReceipt({
    requestedTarget: { type: "time", time: pgTs(pitrTargetMs) },
    recovered: { lastReplayTimestamp: new Date(pitrTargetMs - 2_000).toISOString(), promotedAt: new Date(nowMs - 2.5 * 3_600_000).toISOString(), targetReached: true, secondsBeforeTarget: 2, archiveEndReached: null, lastReplayedWalSegment: "000000020000000500000012" },
    measured: { recoveryLagSeconds: 1800 },
  });
  assert.equal(verifyRestoreReceipt({ ...pack(pitr), ...okArgs }).ok, true, "PITR: a target inside the RPO window is legitimate evidence");
  const pitrShort = verifyRestoreReceipt({ ...pack(referenceReceipt({ ...pitr, recovered: { ...pitr.recovered, lsn: "5/1A000100", backupStopLsnReached: false } })), ...okArgs });
  assert.equal(pitrShort.ok, false);
  assert.ok(pitrShort.errors.some((e) => /before receipt.backup.lsnStop/.test(e)), pitrShort.errors.join("; "));
  // a fresh, signed, PASSED PITR receipt whose target is 60 days old is NOT
  // promotion evidence (it would let a manual PITR job replace a failed daily drill)
  const oldTargetMs = nowMs - 60 * 86_400_000;
  const pitrOld = referenceReceipt({ ...pitr, requestedTarget: { type: "time", time: pgTs(oldTargetMs) }, recovered: { ...pitr.recovered, lastReplayTimestamp: new Date(oldTargetMs - 2_000).toISOString() }, measured: { ...pitr.measured, recoveryLagSeconds: 60 * 86_400 } });
  const oldRes = verifyRestoreReceipt({ ...pack(pitrOld), ...okArgs });
  assert.equal(oldRes.ok, false, "a 60-day-old PITR target passed as fresh evidence");
  assert.ok(oldRes.errors.some((e) => /RPO bound violated: PITR target .* is 143\d\.\dh old at receipt time/.test(e)), oldRes.errors.join("; "));
  // … even when every lag field is made to look fresh (only the target is old)
  const pitrOldLies = referenceReceipt({ ...pitr, requestedTarget: { type: "time", time: pgTs(oldTargetMs) } });
  const liesRes = verifyRestoreReceipt({ ...pack(pitrOldLies), ...okArgs });
  assert.equal(liesRes.ok, false);
  assert.deepEqual(liesRes.errors.filter((e) => /PITR target/.test(e)).length, 1, liesRes.errors.join("; "));
  // … or when the target is inside the window but the last replayed commit is not (quiet/dead archiving)
  const pitrStaleReplay = referenceReceipt({ ...pitr, recovered: { ...pitr.recovered, lastReplayTimestamp: new Date(nowMs - 40 * 3_600_000).toISOString() }, measured: { ...pitr.measured, recoveryLagSeconds: 40 * 3600 } });
  const staleRes = verifyRestoreReceipt({ ...pack(pitrStaleReplay), ...okArgs });
  assert.equal(staleRes.ok, false);
  assert.ok(staleRes.errors.some((e) => /RPO bound violated: receipt.measured.recoveryLagSeconds 144000/.test(e)), staleRes.errors.join("; "));
  assert.ok(staleRes.errors.some((e) => /RPO bound violated: last replayed commit .* before promotion/.test(e)), staleRes.errors.join("; "));
  // an unparseable target cannot be bounded → refused, never assumed fresh
  const pitrBad = referenceReceipt({ ...pitr, requestedTarget: { type: "time", time: "yesterday-ish" } });
  const badRes = verifyRestoreReceipt({ ...pack(pitrBad), ...okArgs });
  assert.equal(badRes.ok, false);
  assert.ok(badRes.errors.some((e) => /requestedTarget.time is unparseable/.test(e)), badRes.errors.join("; "));
  // Postgres timestamp spellings all parse (space separator, +00, microseconds, UTC, ISO)
  for (const t of [pgTs(pitrTargetMs), `${pgTs(pitrTargetMs).slice(0, 19)}.123456+00`, `${pgTs(pitrTargetMs).slice(0, 19)} UTC`, new Date(pitrTargetMs).toISOString(), `${pgTs(pitrTargetMs).slice(0, 19)}+0000`]) {
    const res = verifyRestoreReceipt({ ...pack(referenceReceipt({ ...pitr, requestedTarget: { type: "time", time: t } })), ...okArgs });
    assert.equal(res.ok, true, `${t}: ${res.errors.join("; ")}`);
  }
  // the time bound can be disabled explicitly (null) for PITR as for latest — the stop-LSN bound never is
  assert.equal(verifyRestoreReceipt({ ...pack(pitrOld), ...okArgs, maxRecoveryLagHours: null }).ok, true);
  // the lag bound can be disabled explicitly (null) but the segment bound never is
  const noTimeBound = verifyRestoreReceipt({ ...pack(referenceReceipt({ measured: { recoveryLagSeconds: 4406400 }, recovered: { lastReplayTimestamp: "2026-08-01T04:00:00Z" } })), ...okArgs, maxRecoveryLagHours: null });
  assert.equal(noTimeBound.ok, true);
  const gapNoTimeBound = verifyRestoreReceipt({ ...pack(referenceReceipt({ recovered: { lastReplayedWalSegment: "000000020000000500000019", archiveEndReached: false } })), ...okArgs, maxRecoveryLagHours: null });
  assert.equal(gapNoTimeBound.ok, false);
});

// ── gate: verify-release-manifest.mjs --require-restore-drill ───────────────

test("audit history: a recorded auditChain must be one a passing drill writes; --require-audit-content-verification refuses legacy and pre-verifier receipts", () => {
  const verified = {
    checks: { auditChain: { mode: "hash-chain", contentVerified: true, rows: 9812311, hashedRows: 9812000, preChainUnhashedRows: 311, seqGaps: 17, firstSeq: "1", lastSeq: "9812400", failures: { total: 0, rows: 0 }, firstFailure: null, truncated: false, keySets: {}, cannotVerify: null } },
    auditChainVerifierSha256: "7".repeat(64),
  };
  const legacy = { checks: { auditChain: { mode: "legacy-seq", contentVerified: false, sequenceGaps: 0 } } };
  const check = (over, extra = {}) => verifyRestoreReceipt({ ...pack(referenceReceipt(over)), ...okArgs, ...extra });
  const need = { requireAuditContentVerification: true };

  // without the flag: content-verified, legacy and pre-verifier receipts all pass
  for (const over of [verified, legacy, {}]) {
    const res = check(over);
    assert.deepEqual(res.errors, []);
  }
  // with the flag: only the content-verified receipt passes
  assert.deepEqual(check(verified, need).errors, []);
  assert.match(check(legacy, need).errors.join(";"), /audit content verification is required but the receipt records audit mode "legacy-seq" — the restored audit rows were not recomputed from their content/);
  assert.match(check({}, need).errors.join(";"), /audit content verification is required but the receipt carries no checks\.auditChain — it comes from a drill image without the content verifier/);
  assert.match(check(deepMerge(verified, { checks: { auditChain: { hashedRows: 0 } } }), need).errors.join(";"), /records no hashed row that was recomputed/);
  assert.match(check({ checks: verified.checks }, need).errors.join(";"), /does not name the verifier that judged the rows/);

  // a block that is present must be consistent with a pass — flag or not
  const bad = [
    [{ checks: { auditChain: { mode: "hash-chain", contentVerified: false, failures: { total: 0 }, cannotVerify: null } } }, /NOT verified by content/],
    [{ checks: { auditChain: { mode: "hash-chain", contentVerified: true, failures: { total: 2 }, cannotVerify: null } } }, /auditChain\.failures\.total is 2 \(expected 0\)/],
    [{ checks: { auditChain: { mode: "hash-chain", contentVerified: true, cannotVerify: null } } }, /auditChain\.failures\.total is null \(expected 0\)/],
    [{ checks: { auditChain: { mode: "hash-chain", contentVerified: true, failures: { total: 0 }, cannotVerify: "row stream carried 3 row(s)" } } }, /could not be verified/],
    [{ checks: { auditChain: { mode: "legacy-seq", contentVerified: true, sequenceGaps: 0 } } }, /claims content verification for the legacy sequence-only check/],
    [{ checks: { auditChain: { mode: "refused-half-schema", contentVerified: false } } }, /mode is "refused-half-schema" — not a mode a passing drill records/],
    [{ checks: { auditChain: { mode: "refused-unsupported-shape", contentVerified: false } } }, /not a mode a passing drill records/],
    [{ checks: { auditChain: "hash-chain" } }, /auditChain is not an object/],
    [{ checks: { auditChain: [] } }, /auditChain is not an object/],
  ];
  for (const [over, re] of bad) {
    const res = check(over);
    assert.equal(res.ok, false, JSON.stringify(over));
    assert.match(res.errors.join(";"), re);
  }

  // CLI: the flag reaches the verifier
  const dir = mkdtempSync(join(tmpdir(), "restore-audit-gate-"));
  try {
    const cli = (receipt, flags) => spawnSync("node", [join(ROOT, "scripts", "ci", "verify-restore-receipt.mjs"), "--receipt", writeReceipt(dir, pack(receipt)), "--require-signature", "--image-digest", DR_DIGEST, ...flags], { encoding: "utf8", env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: KEY } });
    assert.equal(cli(referenceReceipt(legacy), []).status, 0);
    const refused = cli(referenceReceipt(legacy), ["--require-audit-content-verification"]);
    assert.equal(refused.status, 1, refused.stdout + refused.stderr);
    assert.match(refused.stderr, /audit content verification is required but the receipt records audit mode "legacy-seq"/);
    assert.equal(cli(referenceReceipt(verified), ["--require-audit-content-verification"]).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("P8: a recorded web BFF audit chain (checks.webAuditChain) must be one a passing drill writes; receipts without it are unchanged", () => {
  const check = (over) => verifyRestoreReceipt({ ...pack(referenceReceipt(over)), ...okArgs });
  const verified = { checks: { webAuditChain: { db: "aivo_web", profile: "aivo_web", mode: "hash-chain", contentVerified: true, verifyFrom: "2026-11-20T00:00:00Z", rows: 512, hashedRows: 512, tenants: 7, failures: { total: 0, rows: 0 }, firstFailure: null, truncated: false, cannotVerify: null } } };
  const notEnabled = { checks: { webAuditChain: { db: "aivo_web", profile: "aivo_web", mode: "not-enabled", contentVerified: false } } };
  for (const over of [{}, { checks: { webAuditChain: null } }, verified, notEnabled]) assert.deepEqual(check(over).errors, [], JSON.stringify(over));
  const web = (patch) => ({ checks: { webAuditChain: { ...verified.checks.webAuditChain, ...patch } } });
  const bad = [
    [web({ contentVerified: false }), /web chain that was NOT verified by content/],
    [web({ failures: { total: 1, rows: 1 } }), /webAuditChain\.failures\.total is 1 \(expected 0\)/],
    [web({ cannotVerify: "row stream carried 3 row(s)" }), /web audit history could not be verified/],
    [web({ verifyFrom: null }), /does not record its start point/],
    [web({ verifyFrom: "2026-11-20" }), /does not record its start point/],
    [web({ db: "Aivo Web" }), /does not name the web BFF database/],
    [web({ profile: "aivo" }), /does not name the web BFF database/],
    [web({ mode: "refused-unsupported-shape", contentVerified: false }), /not a mode a passing drill records/],
    [{ checks: { webAuditChain: { ...notEnabled.checks.webAuditChain, contentVerified: true } } }, /claims content verification for a web chain that was not enabled/],
    [{ checks: { webAuditChain: "hash-chain" } }, /webAuditChain is not an object/],
  ];
  for (const [over, re] of bad) {
    const res = check(over);
    assert.equal(res.ok, false, JSON.stringify(over));
    assert.match(res.errors.join(";"), re);
  }
});

test("P8: the CronJob names aivo_web as its second database, and only an operator-provisioned start point enables its audit check", () => {
  const cron = readFileSync(join(ROOT, "infra", "backup", "restore-verify-cronjob.yaml"), "utf8");
  assert.match(cron, /- \{ name: RECOVERY_DB, value: "aivo" \}/, "the pinned promotion contract is unchanged");
  assert.match(cron, /- \{ name: RECOVERY_WEB_DB, value: "aivo_web" \}/);
  assert.match(cron, /- name: RECOVERY_WEB_AUDIT_VERIFY_FROM\n\s+valueFrom: \{ configMapKeyRef: \{ name: backup-dr-drill-config, key: RECOVERY_WEB_AUDIT_VERIFY_FROM, optional: true \} \}/, "the start point is the operator's, never a committed value");
  assert.doesNotMatch(cron, /RECOVERY_WEB_AUDIT_VERIFY_FROM, value:/);
});

test("production gate: --require-restore-drill passes only with a fresh signed receipt bound to the manifest (or live) digest", () => {
  const f = buildFixture();
  try {
    const receiptPath = writeReceipt(join(f.dir, "restore-drill"), pack(referenceReceipt()));
    // exactly what deploy-production.yml passes (the seam test pins the workflow to these)
    const base = ["--require-restore-drill", "--restore-receipt", receiptPath, "--require-restore-signature", "--max-restore-age-hours", "48", "--restore-stanza", "aivo", "--restore-db", "aivo", "--restore-required-tables", "tenants,learners,iep_profiles,audit_events"];
    let v = verify(f, base, { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, v.stderr);
    assert.match(v.stdout, /backup restore-drill receipt verified/);
    assert.match(v.stdout, /restore drill: 20260921T040000Z-42-abcdef012345 outcome=passed backup=20260921-010000F lsn=5\/1B2C3D40/);
    assert.match(v.stdout, /archiveMax=00000001000000050000001B target=latest image=sha256:d{64} db=aivo tables=tenants,learners,iep_profiles,audit_events generatedAt=/, "the summary names the requested target (latest vs a PITR time), the database and the verified table set");
    assert.match(v.stdout, /segment=00000002000000050000001B archiveMax=00000001000000050000001B/);
    // pinned database / table set through the gate: a manual Job's weaker
    // receipt (RECOVERY_DB=postgres, REQUIRED_TABLES=anything) is refused with
    // the workflow's flags AND with no flags at all (fail-closed defaults)
    const weaker = writeReceipt(join(f.dir, "weaker"), pack(referenceReceipt({ recoveryDb: "postgres", checks: { requiredTables: [{ table: "anything", rows: 1 }] } })));
    for (const flags of [base.slice(3), base.slice(3, 8)]) {
      v = verify(f, [...base.slice(0, 2), weaker, ...flags], { RESTORE_RECEIPT_HMAC_KEY: KEY });
      assert.equal(v.status, 1, `a weaker-but-fresh receipt promoted with flags ${flags.join(" ")}`);
      assert.match(v.stderr, /restore drill: receipt.recoveryDb "postgres" != expected "aivo"/);
      assert.match(v.stderr, /restore drill: pinned required table set not verified: tenants, learners, iep_profiles, audit_events missing/);
    }
    v = verify(f, [...base.slice(0, 8), "--restore-db", "postgres", ...base.slice(10)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1, "the reference receipt (db aivo) must not satisfy a gate pinning another database");
    assert.match(v.stderr, /receipt.recoveryDb "aivo" != expected "postgres"/);
    v = verify(f, [...base.slice(0, 10), "--restore-required-tables", "tenants,learners,iep_profiles,audit_events,lesson_runs"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /pinned required table set not verified: lesson_runs missing/);
    v = verify(f, [...base.slice(0, 10), "--restore-required-tables", "tenants"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, `a superset of the pinned tables verifies:\n${v.stderr}`);
    // a flag given without a value pins an EMPTY value and is refused (never the default)
    v = verify(f, [...base.slice(0, 10), "--restore-required-tables", "--restore-db", "aivo"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /required-tables must name at least one table/);
    v = verify(f, [...base.slice(0, 8), "--restore-db", ...base.slice(10)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /recovery-db must be a non-empty database name/);
    // RPO bound through the gate: a FRESH signed passed receipt over stale
    // data is refused, at the default bound and at an explicit one
    const staleData = writeReceipt(join(f.dir, "stale-data"), pack(referenceReceipt({ recovered: { lastReplayTimestamp: "2026-08-01T04:00:00Z" }, measured: { recoveryLagSeconds: 4406400 } })));
    v = verify(f, [...base.slice(0, 2), staleData, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1, "stale recovered data must not promote");
    assert.match(v.stderr, /restore drill: RPO bound violated: receipt.measured.recoveryLagSeconds 4406400/);
    v = verify(f, [...base, "--max-restore-recovery-lag-hours", "26"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, v.stderr);
    v = verify(f, [...base, "--max-restore-recovery-lag-hours", "0.05"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /exceeds 0.05h/);
    const gap = writeReceipt(join(f.dir, "gap"), pack(referenceReceipt({ recovered: { lastReplayedWalSegment: "000000020000000500000010", archiveEndReached: false } })));
    v = verify(f, [...base.slice(0, 2), gap, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /WAL-archive gap/);

    // receipt produced by the image the CronJob currently runs (previous release)
    const livePath = writeReceipt(join(f.dir, "live"), pack(referenceReceipt({ image: { digest: LIVE_DIGEST } })));
    v = verify(f, [...base.slice(0, 2), livePath, ...base.slice(3), "--restore-live-image-digest", LIVE_DIGEST], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, v.stderr);
    v = verify(f, [...base.slice(0, 2), livePath, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1, "without the live digest the foreign receipt is refused");
    assert.match(v.stderr, /evidence from an unknown binary/);

    // no receipt at all
    v = verify(f, ["--require-restore-drill"], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /needs --restore-receipt/);
    v = verify(f, [...base.slice(0, 2), join(f.dir, "nope.json"), ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /restore receipt is empty\/missing/);

    // stale / failed / unsigned
    const stale = writeReceipt(join(f.dir, "stale"), pack(referenceReceipt({ generatedAt: new Date(Date.now() - 90 * 3_600_000).toISOString() })));
    v = verify(f, [...base.slice(0, 2), stale, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /restore drill: restore drill receipt is STALE/);
    const failed = writeReceipt(join(f.dir, "failed"), pack(referenceReceipt({ outcome: "failed", detail: "refused" })));
    v = verify(f, [...base.slice(0, 2), failed, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /outcome is "failed"/);
    const unsigned = writeReceipt(join(f.dir, "unsigned"), pack(referenceReceipt(), { sign: false }));
    v = verify(f, [...base.slice(0, 2), unsigned, ...base.slice(3)], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /carries no receipt.hmac signature/);
    v = verify(f, base, { RESTORE_RECEIPT_HMAC_KEY: "" });
    assert.equal(v.status, 1, "the gate itself must hold the key");
    assert.match(v.stderr, /no receipt signing key available/);

    // manifest without the pin can never bind a receipt
    mutateManifest(f, (m) => delete m.opsImages);
    v = verify(f, base, { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /opsImages.backup-dr is missing/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test("P7 production gate: --require-restore-audit-content-verification is off unless given; given, only a content-verified receipt promotes", () => {
  const f = buildFixture();
  try {
    const base = (path) => ["--require-restore-drill", "--restore-receipt", path, "--require-restore-signature", "--max-restore-age-hours", "48", "--restore-stanza", "aivo", "--restore-db", "aivo", "--restore-required-tables", "tenants,learners,iep_profiles,audit_events"];
    const verified = {
      checks: { auditChain: { mode: "hash-chain", contentVerified: true, rows: 9812311, hashedRows: 9812000, preChainUnhashedRows: 311, seqGaps: 17, firstSeq: "1", lastSeq: "9812400", failures: { total: 0, rows: 0 }, firstFailure: null, truncated: false, keySets: {}, cannotVerify: null } },
      auditChainVerifierSha256: "7".repeat(64),
    };
    const preVerifier = writeReceipt(join(f.dir, "pre-verifier"), pack(referenceReceipt()));
    const legacy = writeReceipt(join(f.dir, "legacy"), pack(referenceReceipt({ checks: { auditChain: { mode: "legacy-seq", contentVerified: false, sequenceGaps: 0 } } })));
    const content = writeReceipt(join(f.dir, "content"), pack(referenceReceipt(verified)));
    // Off (today's gate): every passing receipt promotes, as before.
    for (const path of [preVerifier, legacy, content]) {
      const v = verify(f, base(path), { RESTORE_RECEIPT_HMAC_KEY: KEY });
      assert.equal(v.status, 0, v.stderr);
    }
    // On: a receipt whose audit rows were not recomputed from content is refused.
    const flag = "--require-restore-audit-content-verification";
    let v = verify(f, [...base(preVerifier), flag], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /restore drill: audit content verification is required but the receipt carries no checks\.auditChain/);
    v = verify(f, [...base(legacy), flag], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /restore drill: audit content verification is required but the receipt records audit mode "legacy-seq"/);
    v = verify(f, [...base(content), flag], { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, v.stderr);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

// ── fetch script (kubectl shim) ──────────────────────────────────────────────

const KUBECTL_SHIM = `#!/usr/bin/env bash
set -u
printf 'kubectl %s\\n' "$*" >> "$SHIM_LOG"
ns=""; kind=""; name=""; out=""
while [ $# -gt 0 ]; do
  case "$1" in
    -n) ns="$2"; shift 2;;
    get) kind="$2"; name="$3"; shift 3;;
    -o) out="$2"; shift 2;;
    *) shift;;
  esac
done
case "$kind" in
  configmap)
    [ "\${SHIM_FORBIDDEN:-}" != "yes" ] || { echo "Forbidden: private API error" >&2; exit 1; }
    [ -f "$SHIM_DIR/cm-$name.json" ] || exit 0
    cat "$SHIM_DIR/cm-$name.json"; exit 0;;
  cronjob)
    [ "\${SHIM_CRONJOB_FORBIDDEN:-}" != "yes" ] || { echo "Forbidden: private API error" >&2; exit 1; }
    [ -n "\${SHIM_CRONJOB_IMAGE:-}" ] || exit 0
    printf '%s' "$SHIM_CRONJOB_IMAGE"; exit 0;;
esac
exit 1
`;

test("fetch-restore-receipt.sh copies the ConfigMap byte-exact, extracts the live digest, and fails closed without a receipt", () => {
  const dir = mkdtempSync(join(tmpdir(), "restore-fetch-"));
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "kubectl"), KUBECTL_SHIM);
    chmodSync(join(bin, "kubectl"), 0o755);
    const packed = pack(referenceReceipt());
    const cm = {
      apiVersion: "v1",
      kind: "ConfigMap",
      metadata: { name: "backup-restore-receipt", namespace: "aivo-system" },
      data: { "receipt.json": packed.receiptBytes.toString("utf8"), "receipt.sha256": packed.sha256Sidecar.trim(), "receipt.hmac": packed.hmacSidecar.trim(), "receipt.hmac-key-id": "backup-dr-receipt-signing" },
    };
    writeFileSync(join(dir, "cm-backup-restore-receipt.json"), JSON.stringify(cm));
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, SHIM_LOG: join(dir, "shim.log"), SHIM_DIR: dir, SHIM_CRONJOB_IMAGE: `ghcr.io/artpromedia/aivo-pgbackrest@${LIVE_DIGEST}` };
    const out = join(dir, "out");
    let r = spawnSync("bash", [FETCH, "--namespace", "aivo-system", "--out", out], { encoding: "utf8", env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(out, "receipt.json")).toString(), packed.receiptBytes.toString(), "byte-exact copy (hash still matches)");
    assert.equal(readFileSync(join(out, "receipt.sha256"), "utf8").trim(), packed.sha256Sidecar.trim());
    assert.equal(readFileSync(join(out, "receipt.hmac"), "utf8").trim(), packed.hmacSidecar.trim());
    assert.equal(readFileSync(join(out, "live-image-digest"), "utf8"), LIVE_DIGEST);
    const log = readFileSync(join(dir, "shim.log"), "utf8");
    assert.ok(log.split("\n").filter(Boolean).every((l) => /^kubectl --request-timeout=30s -n aivo-system get /.test(l)), `read-only kubectl only:\n${log}`);
    // the fetched files verify end-to-end through the gate with the live digest
    const res = verifyRestoreReceipt({ receiptBytes: readFileSync(join(out, "receipt.json")), sha256Sidecar: readFileSync(join(out, "receipt.sha256"), "utf8"), hmacSidecar: readFileSync(join(out, "receipt.hmac"), "utf8"), ...okArgs });
    assert.equal(res.ok, true, res.errors.join("; "));
    // missing ConfigMap → exit 1 with the operator remedy
    r = spawnSync("bash", [FETCH, "--namespace", "aivo-system", "--configmap", "absent-receipt", "--out", join(dir, "out2")], { encoding: "utf8", env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /No restore drill receipt.*approved bootstrap/);
    // Unknown installed identity cannot be mistaken for verified evidence.
    r = spawnSync("bash", [FETCH, "--namespace", "aivo-system", "--out", join(dir, "out3")], { encoding: "utf8", env: { ...env, SHIM_CRONJOB_IMAGE: "" } });
    assert.equal(r.status, 1, r.stderr);
    assert.equal(existsSync(join(dir, "out3", "receipt.json")), false);
    assert.match(r.stderr, /Restore image invalid/);
    for (const image of ["ghcr.io/artpromedia/aivo-pgbackrest:latest", `ghcr.io/other/backup@${LIVE_DIGEST}`, `ghcr.io/artpromedia/aivo-pgbackrest@sha256:${"0".repeat(64)}`]) {
      r = spawnSync("bash", [FETCH, "--out", out], { encoding: "utf8", env: { ...env, SHIM_CRONJOB_IMAGE: image } });
      assert.equal(r.status, 1);
      assert.match(r.stderr, /Restore image invalid/);
      assert.equal(existsSync(join(out, "receipt.json")), false);
    }
    r = spawnSync("bash", [FETCH, "--out", out], { encoding: "utf8", env: { ...env, SHIM_CRONJOB_FORBIDDEN: "yes" } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Restore image access unavailable/);
    assert.doesNotMatch(r.stderr, /private API error|Restore image invalid/);
    // Failed retrieval also discards files from an earlier successful fetch.
    r = spawnSync("bash", [FETCH, "--out", out], { encoding: "utf8", env: { ...env, SHIM_FORBIDDEN: "yes" } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /access unavailable.*Absence has not been established/);
    assert.doesNotMatch(r.stderr, /No restore drill receipt|private API error/);
    assert.equal(existsSync(join(out, "receipt.json")), false);
    // Metadata in the authorized retrieval channel must match the requested namespace.
    writeFileSync(join(dir, "cm-backup-restore-receipt.json"), JSON.stringify({ ...cm, metadata: { ...cm.metadata, namespace: "other" } }));
    r = spawnSync("bash", [FETCH, "--out", out], { encoding: "utf8", env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /identity invalid/);
    assert.equal(existsSync(join(out, "receipt.json")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
