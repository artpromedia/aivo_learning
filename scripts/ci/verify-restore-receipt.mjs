#!/usr/bin/env node
// =============================================================================
// verify-restore-receipt.mjs
// -----------------------------------------------------------------------------
// Fail-closed verification of a backup-restore-drill receipt
// (infra/backup/verify-restore.sh → receipt.json + receipt.sha256 [+ .hmac]).
// Used by verify-release-manifest.mjs --require-restore-drill (the production
// promotion prerequisite in deploy-production.yml) and runnable standalone.
//
// A receipt verifies ONLY when ALL of the following hold:
//   - bytes: sha256(receipt.json) == receipt.sha256 sidecar (always required)
//   - signature: with a key (env RESTORE_RECEIPT_HMAC_KEY / --hmac-key-file)
//     the .hmac sidecar MUST exist and equal HMAC-SHA256(key, bytes); with
//     --require-signature a missing key or sidecar is fatal; without a key an
//     unsigned receipt is accepted hash-only WITH a warning
//   - shape: kind aivo-restore-drill-receipt, schemaVersion 1
//   - outcome: "passed" — a failed/refused drill never promotes
//   - freshness: generatedAt within --max-age-hours and not in the future
//   - identity: image.digest is a real sha256 (never all-zero) and is one of
//     the accepted digests (the release manifest's backup-dr pin and/or the
//     digest the cluster's CronJob actually runs); stanza matches
//   - evidence: backup label present, recovered LSN + last-replay timestamp +
//     timeline present, inRecovery false, measured RTO > 0 and recovery lag
//     >= 0, migration journal present, every required table non-empty, at
//     least one REQUIRED sentinel and every sentinel found, every
//     must-be-absent sentinel absent, 0 orphan learners, 0 audit-chain gaps,
//     a PITR target (when requested) reached, and NO source connection
//     credentials present during the drill
//
// Nothing here fabricates evidence: an absent receipt is an error, not a pass.
//
// CLI:
//   node scripts/ci/verify-restore-receipt.mjs --receipt <path>
//     [--sha256 <path>] [--hmac <path>] [--hmac-key-file <path>]
//     [--require-signature] [--image-digest sha256:…]... [--stanza aivo]
//     [--max-age-hours 48]
// =============================================================================

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
export const RECEIPT_KIND = "aivo-restore-drill-receipt";
const LSN_RE = /^[0-9A-F]{1,8}\/[0-9A-F]{1,8}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/;

function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

/**
 * Verify a receipt. Returns { ok, errors, warnings, receipt }.
 * @param {object} p
 * @param {Buffer} p.receiptBytes            exact bytes of receipt.json
 * @param {string|null} p.sha256Sidecar       contents of receipt.sha256
 * @param {string|null} p.hmacSidecar         contents of receipt.hmac (or null)
 * @param {string|null} p.hmacKey             signing key (or null)
 * @param {boolean} p.requireSignature
 * @param {string[]} p.acceptedImageDigests   digests the receipt may name
 * @param {string} p.expectedStanza
 * @param {number|null} p.maxAgeHours
 * @param {number} [p.now]                    epoch ms (tests)
 */
export function verifyRestoreReceipt({
  receiptBytes,
  sha256Sidecar,
  hmacSidecar = null,
  hmacKey = null,
  requireSignature = false,
  acceptedImageDigests = [],
  expectedStanza = "aivo",
  maxAgeHours = 48,
  now = Date.now(),
}) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);

  if (!Buffer.isBuffer(receiptBytes) || receiptBytes.length === 0) {
    return { ok: false, errors: ["restore receipt is empty/missing — no restore drill evidence"], warnings, receipt: null };
  }

  // --- bytes ----------------------------------------------------------------
  const actualSha = createHash("sha256").update(receiptBytes).digest("hex");
  const sidecarSha = typeof sha256Sidecar === "string" ? sha256Sidecar.trim().toLowerCase() : "";
  if (!HEX64_RE.test(sidecarSha)) {
    err("restore receipt has no valid receipt.sha256 sidecar — unhashed evidence never verifies");
  } else if (!safeEqualHex(actualSha, sidecarSha)) {
    err(`sha256(receipt.json) ${actualSha} != receipt.sha256 ${sidecarSha} — the receipt bytes were altered after the drill wrote them`);
  }

  // --- signature ------------------------------------------------------------
  const sidecarHmac = typeof hmacSidecar === "string" ? hmacSidecar.trim().toLowerCase() : "";
  if (hmacKey) {
    if (!HEX64_RE.test(sidecarHmac)) {
      err("a receipt signing key is configured but the receipt carries no receipt.hmac signature — the drill ran without the key or the sidecar was stripped");
    } else {
      const expected = createHmac("sha256", hmacKey).update(receiptBytes).digest("hex");
      if (!safeEqualHex(expected, sidecarHmac)) {
        err("receipt.hmac does not verify with the configured signing key — the receipt was not produced by the drill holding this key, or was altered");
      }
    }
  } else if (requireSignature) {
    err("--require-signature: no receipt signing key available to the verifier (RESTORE_RECEIPT_HMAC_KEY / --hmac-key-file) — a signature cannot be verified, refusing");
  } else if (sidecarHmac) {
    warnings.push("receipt is HMAC-signed but the verifier has no key — signature NOT verified (hash-only)");
  } else {
    warnings.push("receipt is unsigned (hash-only); configure RESTORE_RECEIPT_HMAC_KEY on the drill and the gate for a signed chain");
  }

  // --- parse ----------------------------------------------------------------
  let receipt;
  try {
    receipt = JSON.parse(receiptBytes.toString("utf8"));
  } catch (e) {
    err(`restore receipt is not valid JSON: ${e.message}`);
    return { ok: false, errors, warnings, receipt: null };
  }
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    err("restore receipt is not a JSON object");
    return { ok: false, errors, warnings, receipt: null };
  }
  if (receipt.kind !== RECEIPT_KIND) err(`receipt.kind is ${JSON.stringify(receipt.kind)}, expected "${RECEIPT_KIND}"`);
  if (receipt.schemaVersion !== 1) err(`receipt.schemaVersion is ${JSON.stringify(receipt.schemaVersion)}, expected 1`);

  // --- outcome --------------------------------------------------------------
  if (receipt.outcome !== "passed") {
    err(`restore drill outcome is ${JSON.stringify(receipt.outcome)} (${receipt.detail ?? "no detail"}) — only a PASSED drill is promotion evidence`);
  }

  // --- freshness ------------------------------------------------------------
  const generated = Date.parse(receipt.generatedAt ?? "");
  if (Number.isNaN(generated)) {
    err(`receipt.generatedAt is unparseable: ${JSON.stringify(receipt.generatedAt)}`);
  } else {
    const ageHours = (now - generated) / 3_600_000;
    if (maxAgeHours !== null) {
      if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
        err(`max-age-hours must be a positive number, got ${JSON.stringify(maxAgeHours)}`);
      } else if (ageHours > maxAgeHours) {
        err(`restore drill receipt is STALE: generated ${receipt.generatedAt} (${ageHours.toFixed(1)}h ago) exceeds ${maxAgeHours}h — the daily drill has not passed recently`);
      }
    }
    if (ageHours < -0.25) err(`receipt.generatedAt ${receipt.generatedAt} is in the future — clock/evidence tampering`);
  }

  // --- identity -------------------------------------------------------------
  const digest = receipt.image?.digest;
  if (typeof digest !== "string" || !DIGEST_RE.test(digest)) {
    err(`receipt.image.digest is not a sha256 image digest: ${JSON.stringify(digest)}`);
  } else if (digest === ZERO_DIGEST) {
    err("receipt.image.digest is the all-zero placeholder — the drill did not run on a release-pinned image");
  } else {
    const accepted = acceptedImageDigests.filter((d) => typeof d === "string" && DIGEST_RE.test(d) && d !== ZERO_DIGEST);
    if (accepted.length === 0) {
      err("no accepted image digest to bind the receipt to (release manifest opsImages.backup-dr missing and no live CronJob digest)");
    } else if (!accepted.includes(digest)) {
      err(`receipt.image.digest ${digest} is neither the release manifest's backup-dr pin nor the digest the cluster's CronJob runs (${accepted.join(", ")}) — evidence from an unknown binary`);
    }
  }
  if (receipt.stanza !== expectedStanza) err(`receipt.stanza ${JSON.stringify(receipt.stanza)} != expected ${JSON.stringify(expectedStanza)}`);

  // --- evidence -------------------------------------------------------------
  const backup = receipt.backup ?? {};
  if (typeof backup.label !== "string" || backup.label.trim() === "") err("receipt.backup.label missing — the drill did not record WHICH backup set it restored");
  const rec = receipt.recovered ?? {};
  if (typeof rec.lsn !== "string" || !LSN_RE.test(rec.lsn)) err(`receipt.recovered.lsn is not a WAL location: ${JSON.stringify(rec.lsn)}`);
  if (Number.isNaN(Date.parse(rec.lastReplayTimestamp ?? ""))) err(`receipt.recovered.lastReplayTimestamp missing/unparseable: ${JSON.stringify(rec.lastReplayTimestamp)}`);
  if (rec.inRecovery !== false) err(`receipt.recovered.inRecovery is ${JSON.stringify(rec.inRecovery)} — recovery did not complete (or was never entered)`);
  if (!(typeof rec.timelineId === "string" || typeof rec.timelineId === "number") || String(rec.timelineId).trim() === "") err("receipt.recovered.timelineId missing");
  const target = receipt.requestedTarget ?? {};
  if (target.type === "time") {
    if (rec.targetReached !== true) err(`PITR target ${target.time} requested but receipt.recovered.targetReached is ${JSON.stringify(rec.targetReached)}`);
    if (typeof rec.secondsBeforeTarget !== "number" || rec.secondsBeforeTarget < 0) err("PITR: recovered.secondsBeforeTarget is missing or negative (recovered past the target)");
  } else if (target.type !== "latest") {
    err(`receipt.requestedTarget.type is ${JSON.stringify(target.type)} (expected latest|time)`);
  }
  const m = receipt.measured ?? {};
  if (!(typeof m.rtoSeconds === "number" && Number.isFinite(m.rtoSeconds) && m.rtoSeconds > 0)) err(`receipt.measured.rtoSeconds is not a positive measurement: ${JSON.stringify(m.rtoSeconds)}`);
  if (!(typeof m.recoveryLagSeconds === "number" && Number.isFinite(m.recoveryLagSeconds) && m.recoveryLagSeconds >= 0)) err(`receipt.measured.recoveryLagSeconds is not a measurement: ${JSON.stringify(m.recoveryLagSeconds)}`);
  for (const f of ["restoreSeconds", "bootSeconds", "verifySeconds"]) {
    if (!(typeof m[f] === "number" && Number.isFinite(m[f]) && m[f] >= 0)) err(`receipt.measured.${f} missing`);
  }
  const checks = receipt.checks ?? {};
  if (checks.migrationJournal !== true) err("receipt.checks.migrationJournal is not true — restored DB lacks the migration journal");
  const tables = Array.isArray(checks.requiredTables) ? checks.requiredTables : [];
  if (tables.length === 0) err("receipt.checks.requiredTables is empty — no spine table was verified");
  for (const t of tables) {
    if (!t || typeof t.table !== "string" || !(typeof t.rows === "number" && t.rows > 0)) err(`required table ${JSON.stringify(t?.table)} is not recorded as non-empty (rows=${JSON.stringify(t?.rows)})`);
  }
  const sentinels = Array.isArray(checks.sentinels) ? checks.sentinels : [];
  if (sentinels.length === 0) err("receipt.checks.sentinels is empty — a drill without a REQUIRED sentinel proves nothing about which data came back");
  for (const s of sentinels) {
    if (!s || s.found !== true || !(typeof s.rows === "number" && s.rows > 0)) err(`required sentinel ${JSON.stringify(s?.table)}.${JSON.stringify(s?.column)}=${JSON.stringify(s?.value)} not found after restore`);
  }
  const absent = Array.isArray(checks.sentinelsAbsent) ? checks.sentinelsAbsent : [];
  for (const s of absent) {
    if (!s || s.found !== false || s.rows !== 0) err(`must-be-absent sentinel ${JSON.stringify(s?.table)}.${JSON.stringify(s?.column)}=${JSON.stringify(s?.value)} is present — recovery overshot the target`);
  }
  if (checks.orphanLearners !== 0) err(`receipt.checks.orphanLearners is ${JSON.stringify(checks.orphanLearners)} (expected 0)`);
  if (checks.auditChainGaps !== 0) err(`receipt.checks.auditChainGaps is ${JSON.stringify(checks.auditChainGaps)} (expected 0)`);
  if (receipt.credentials?.sourceConnectionCredentialsPresent !== false) err("receipt.credentials.sourceConnectionCredentialsPresent is not false — the drill may have held source-cluster credentials");
  if (typeof receipt.scriptSha256 !== "string" || !HEX64_RE.test(receipt.scriptSha256)) err("receipt.scriptSha256 missing — the drill did not record the script that produced it");

  return { ok: errors.length === 0, errors, warnings, receipt };
}

/** Read receipt + sidecars from disk (sidecars default to <receipt>.sha256 / .hmac). */
export function loadReceiptFiles(receiptPath, { sha256Path, hmacPath } = {}) {
  const base = receiptPath.replace(/\.json$/, "");
  const shaPath = sha256Path ?? `${base}.sha256`;
  const hPath = hmacPath ?? `${base}.hmac`;
  return {
    receiptBytes: existsSync(receiptPath) ? readFileSync(receiptPath) : Buffer.alloc(0),
    sha256Sidecar: existsSync(shaPath) ? readFileSync(shaPath, "utf8") : null,
    hmacSidecar: existsSync(hPath) ? readFileSync(hPath, "utf8") : null,
  };
}

export function resolveHmacKey({ keyFile, env = process.env } = {}) {
  if (keyFile) return readFileSync(keyFile, "utf8").replace(/\n+$/, "");
  const v = env.RESTORE_RECEIPT_HMAC_KEY;
  return typeof v === "string" && v !== "" ? v : null;
}

function parseArgs(argv) {
  const out = { "image-digest": [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    const hasValue = next !== undefined && !next.startsWith("--");
    if (key === "image-digest") {
      if (hasValue) out["image-digest"].push(next);
      i += hasValue ? 1 : 0;
      continue;
    }
    if (!hasValue) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.receipt || typeof args.receipt !== "string") {
    process.stderr.write("ERROR: --receipt <path> is required\n");
    process.exit(2);
  }
  const files = loadReceiptFiles(args.receipt, {
    sha256Path: typeof args.sha256 === "string" ? args.sha256 : undefined,
    hmacPath: typeof args.hmac === "string" ? args.hmac : undefined,
  });
  let hmacKey = null;
  try {
    hmacKey = resolveHmacKey({ keyFile: typeof args["hmac-key-file"] === "string" ? args["hmac-key-file"] : undefined });
  } catch (e) {
    process.stderr.write(`ERROR: cannot read --hmac-key-file: ${e.message}\n`);
    process.exit(1);
  }
  const maxAge = typeof args["max-age-hours"] === "string" ? Number(args["max-age-hours"]) : 48;
  const res = verifyRestoreReceipt({
    ...files,
    hmacKey,
    requireSignature: Boolean(args["require-signature"]),
    acceptedImageDigests: args["image-digest"],
    expectedStanza: typeof args.stanza === "string" ? args.stanza : "aivo",
    maxAgeHours: maxAge,
  });
  for (const w of res.warnings) process.stderr.write(`WARN: ${w}\n`);
  if (res.receipt) {
    const r = res.receipt;
    process.stdout.write(
      `restore drill ${r.drillId ?? "?"}: outcome=${r.outcome} backup=${r.backup?.label ?? "?"} lsn=${r.recovered?.lsn ?? "?"} ` +
        `lastReplay=${r.recovered?.lastReplayTimestamp ?? "?"} rto=${r.measured?.rtoSeconds ?? "?"}s lag=${r.measured?.recoveryLagSeconds ?? "?"}s ` +
        `image=${r.image?.digest ?? "?"} generatedAt=${r.generatedAt ?? "?"}\n`
    );
  }
  if (!res.ok) {
    process.stderr.write("ERROR: restore drill receipt verification FAILED:\n");
    for (const e of res.errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }
  process.stdout.write("OK: restore drill receipt verified (fresh, passed, hash-bound, identity-bound).\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
