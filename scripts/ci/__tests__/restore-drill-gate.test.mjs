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
//               zero digest, wrong stanza, empty sentinels, sentinel not
//               found, must-be-absent sentinel present, PITR target not
//               reached, rto 0, orphans/gaps, credentials present, missing
//               receipt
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
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    backup: { label: "20260921-010000F", type: "full", timestampStart: "2026-09-21T01:00:00Z", timestampStop: "2026-09-21T01:04:00Z", lsnStart: "5/1A000028", lsnStop: "5/1A0F0000", manifestSha256: null, backupLabelFile: { label: "pgbackrest 20260921-010000F", startWal: "5/1A000028", startTime: "2026-09-21 01:00:00 UTC", checkpoint: "5/1A000060" } },
    recovered: { lsn: "5/1B2C3D40", lastReplayTimestamp: "2026-09-21T03:58:11.123456Z", timelineId: "2", promotedAt: "2026-09-21T04:06:10Z", inRecovery: false, targetReached: null, secondsBeforeTarget: null },
    measured: { drillStartedAt: "2026-09-21T04:00:00Z", restoreSeconds: 240.5, bootSeconds: 120.2, verifySeconds: 9.7, rtoSeconds: 360.7, totalSeconds: 371.1, recoveryLagSeconds: 469 },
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
    ["no journal", pack(referenceReceipt({ checks: { migrationJournal: false } })), {}, /migrationJournal is not true/],
    ["empty table", pack(referenceReceipt({ checks: { requiredTables: [{ table: "tenants", rows: 0 }] } })), {}, /not recorded as non-empty/],
    ["no sentinels", pack(referenceReceipt({ checks: { sentinels: [] } })), {}, /sentinels is empty/],
    ["sentinel not found", pack(referenceReceipt({ checks: { sentinels: [{ table: "tenants", column: "id", value: "x", rows: 0, found: false }] } })), {}, /required sentinel .* not found/],
    ["absent sentinel present", pack(referenceReceipt({ checks: { sentinelsAbsent: [{ table: "tenants", column: "id", value: "b", rows: 1, found: true }] } })), {}, /must-be-absent sentinel .* is present/],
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
  // unsigned receipt without requirement: hash-only with a warning (never silent)
  const soft = verifyRestoreReceipt({ ...pack(referenceReceipt(), { sign: false }), ...okArgs, hmacKey: null, requireSignature: false });
  assert.equal(soft.ok, true);
  assert.match(soft.warnings.join(" "), /unsigned/);
});

// ── gate: verify-release-manifest.mjs --require-restore-drill ───────────────

test("production gate: --require-restore-drill passes only with a fresh signed receipt bound to the manifest (or live) digest", () => {
  const f = buildFixture();
  try {
    const receiptPath = writeReceipt(join(f.dir, "restore-drill"), pack(referenceReceipt()));
    const base = ["--require-restore-drill", "--restore-receipt", receiptPath, "--require-restore-signature", "--max-restore-age-hours", "48", "--restore-stanza", "aivo"];
    let v = verify(f, base, { RESTORE_RECEIPT_HMAC_KEY: KEY });
    assert.equal(v.status, 0, v.stderr);
    assert.match(v.stdout, /backup restore-drill receipt verified/);
    assert.match(v.stdout, /restore drill: 20260921T040000Z-42-abcdef012345 outcome=passed backup=20260921-010000F lsn=5\/1B2C3D40/);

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
    [ -f "$SHIM_DIR/cm-$name.json" ] || { echo "Error from server (NotFound): configmaps \\"$name\\" not found" >&2; exit 1; }
    cat "$SHIM_DIR/cm-$name.json"; exit 0;;
  cronjob)
    [ -n "\${SHIM_CRONJOB_IMAGE:-}" ] || exit 1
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
    assert.ok(log.split("\n").filter(Boolean).every((l) => /^kubectl -n aivo-system get /.test(l)), `read-only kubectl only:\n${log}`);
    // the fetched files verify end-to-end through the gate with the live digest
    const res = verifyRestoreReceipt({ receiptBytes: readFileSync(join(out, "receipt.json")), sha256Sidecar: readFileSync(join(out, "receipt.sha256"), "utf8"), hmacSidecar: readFileSync(join(out, "receipt.hmac"), "utf8"), ...okArgs });
    assert.equal(res.ok, true, res.errors.join("; "));
    // missing ConfigMap → exit 1 with the operator remedy
    r = spawnSync("bash", [FETCH, "--namespace", "aivo-system", "--configmap", "absent-receipt", "--out", join(dir, "out2")], { encoding: "utf8", env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /No restore drill receipt.*never published a receipt/);
    // no CronJob → empty live digest + warning (binding then relies on the manifest pin)
    r = spawnSync("bash", [FETCH, "--namespace", "aivo-system", "--out", join(dir, "out3")], { encoding: "utf8", env: { ...env, SHIM_CRONJOB_IMAGE: "" } });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(dir, "out3", "live-image-digest"), "utf8"), "");
    assert.match(r.stdout, /CronJob image unknown/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
