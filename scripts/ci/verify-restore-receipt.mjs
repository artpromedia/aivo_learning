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
//     digest the cluster's CronJob actually runs); stanza matches; the
//     recovered database (receipt.recoveryDb) is the one the gate pins
//     (--recovery-db, default "aivo") — a drill of another database in the
//     same stanza is not evidence about the application's data
//   - evidence: backup label present, recovered LSN + last-replay timestamp +
//     timeline present, inRecovery false, measured RTO > 0 and recovery lag
//     >= 0, migration journal present, every required table non-empty — or
//     recorded by the drill as legitimately empty against its trusted
//     BACKUP-TIME baseline (rows 0, baselineRows 0, emptyAccepted true) —
//     AND every table the gate pins (--required-tables, default tenants,
//     learners, iep_profiles, audit_events — the CronJob's REQUIRED_TABLES
//     contract) recorded verified the same way (a manual Job that narrows
//     REQUIRED_TABLES cannot publish a weaker-but-accepted receipt), at
//     least one REQUIRED sentinel and every sentinel found, every
//     must-be-absent sentinel absent, 0 orphan learners, 0 audit-chain gaps,
//     a PITR target (when requested) reached, and NO source connection
//     credentials present during the drill
//   - audit history: when the receipt says how audit_events was judged
//     (checks.auditChain, written by drills that carry
//     infra/backup/verify-audit-chain.mjs) the record must be one a PASSING
//     drill can write — hash chain verified by content with 0 failures, or
//     the legacy sequence-only check reported as such. With
//     --require-audit-content-verification the receipt MUST show that every
//     hashed row was recomputed from its content: a legacy-schema receipt and
//     a receipt from a drill image without the verifier are refused. The
//     flag is opt-in so that switching it on in a gate is a reviewed
//     decision (it makes the content-verifying image mandatory).
//   - RPO bound (not just measured): recovered.lsn >= backup.lsnStop (the
//     backup's consistency point was replayed); for a "latest" drill the
//     recovered WAL segment is >= backup.walArchiveMax (the newest archived
//     segment known when the drill started — a WAL-archive gap makes
//     Postgres promote silently short of it, which the drill records as
//     archiveEndReached=false and this verifier re-derives from the segment
//     names); for EVERY drill recoveryLagSeconds (and promotedAt -
//     lastReplayTimestamp, re-derived) <= --max-recovery-lag-hours (default
//     26: the daily cadence plus slack); and a PITR drill's requestedTarget
//     .time must itself lie inside that window (generatedAt - target <=
//     bound) — an arbitrarily old target is not evidence about the current
//     backups and can never stand in for a failed daily drill.
//
// Nothing here fabricates evidence: an absent receipt is an error, not a pass.
//
// CLI:
//   node scripts/ci/verify-restore-receipt.mjs --receipt <path>
//     [--sha256 <path>] [--hmac <path>] [--hmac-key-file <path>]
//     [--require-signature] [--image-digest sha256:…]... [--stanza aivo]
//     [--recovery-db aivo] [--required-tables tenants,learners,iep_profiles,audit_events]
//     [--max-age-hours 48] [--max-recovery-lag-hours 26]
//     [--require-audit-content-verification]
// =============================================================================

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
export const RECEIPT_KIND = "aivo-restore-drill-receipt";
const LSN_RE = /^[0-9A-F]{1,8}\/[0-9A-F]{1,8}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/;
const WAL_SEGMENT_RE = /^[0-9A-F]{24}$/;
// Postgres-style timestamps as operators pass them to RECOVERY_TARGET_TIME
// ("2026-09-19 03:00:00+00", "2026-09-19 03:00:00.123456+00", "… UTC", ISO).
const PG_TS_RE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)\s*(Z|UTC|[+-]\d{2}(?::?\d{2})?)?$/i;

/** Parse a Postgres/ISO timestamp to epoch ms; NaN when unparseable. A missing zone is read as UTC. */
export function parsePgTimestamp(value) {
  if (typeof value !== "string") return NaN;
  const m = PG_TS_RE.exec(value.trim());
  if (!m) return Date.parse(value);
  let tz = m[3] ?? "Z";
  if (/^utc$/i.test(tz)) tz = "Z";
  else if (/^[+-]\d{2}$/.test(tz)) tz = `${tz}:00`;
  else if (/^[+-]\d{4}$/.test(tz)) tz = `${tz.slice(0, 3)}:${tz.slice(3)}`;
  return Date.parse(`${m[1]}T${m[2]}${tz}`);
}
export const DEFAULT_MAX_RECOVERY_LAG_HOURS = 26;
// The CronJob contract (infra/backup/restore-verify-cronjob.yaml RECOVERY_DB /
// REQUIRED_TABLES): what a receipt must have verified to count as evidence
// about the application's data. Pinned here so a manual Job created from the
// CronJob with those env vars overridden can never publish a weaker receipt
// that the gate accepts.
export const DEFAULT_RECOVERY_DB = "aivo";
export const DEFAULT_REQUIRED_TABLES = Object.freeze(["tenants", "learners", "iep_profiles", "audit_events"]);
const TABLE_NAME_RE = /^[a-z_][a-z0-9_]*$/;

/** Parse a comma/space-separated table list ("a,b c") into a de-duplicated array. */
export function parseTableList(value) {
  if (typeof value !== "string") return [];
  return [...new Set(value.split(/[\s,]+/).map((t) => t.trim()).filter(Boolean))];
}

/** Compare two WAL locations "X/Y"; returns <0, 0, >0 (null when malformed). */
export function compareLsn(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !LSN_RE.test(a) || !LSN_RE.test(b)) return null;
  const [ah, al] = a.split("/").map((x) => BigInt(`0x${x}`));
  const [bh, bl] = b.split("/").map((x) => BigInt(`0x${x}`));
  const av = (ah << 32n) | al;
  const bv = (bh << 32n) | bl;
  return av < bv ? -1 : av > bv ? 1 : 0;
}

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
 * @param {string} [p.expectedRecoveryDb]     the database the drill must have verified (default "aivo")
 * @param {string[]|null} [p.requiredTables]  tables the receipt must record non-empty (default the CronJob's four; null disables explicitly, [] is an error)
 * @param {number|null} p.maxAgeHours
 * @param {number|null} [p.maxRecoveryLagHours] RPO time bound for "latest" drills (null disables)
 * @param {boolean} [p.requireAuditContentVerification] refuse a receipt whose audit rows were not recomputed from their content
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
  expectedRecoveryDb = DEFAULT_RECOVERY_DB,
  requiredTables = DEFAULT_REQUIRED_TABLES,
  maxAgeHours = 48,
  maxRecoveryLagHours = DEFAULT_MAX_RECOVERY_LAG_HOURS,
  requireAuditContentVerification = false,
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
    err("restore receipt is not valid JSON (contents suppressed)");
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
    err(`restore drill outcome is ${JSON.stringify(receipt.outcome)} (detail suppressed) — only a PASSED drill is promotion evidence`);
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
  // The recovered DATABASE is pinned too: a drill of "postgres" (or any other
  // database in the stanza) restores the same backup for real but verifies
  // nothing about the application's data.
  if (typeof expectedRecoveryDb !== "string" || expectedRecoveryDb.trim() === "") {
    err(`recovery-db must be a non-empty database name, got ${JSON.stringify(expectedRecoveryDb)}`);
  } else if (receipt.recoveryDb !== expectedRecoveryDb) {
    err(`receipt.recoveryDb ${JSON.stringify(receipt.recoveryDb)} != expected ${JSON.stringify(expectedRecoveryDb)} — the drill verified a different database than the one this gate pins (RECOVERY_DB overridden on a manual Job?)`);
  }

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
  const lagOk = typeof m.recoveryLagSeconds === "number" && Number.isFinite(m.recoveryLagSeconds) && m.recoveryLagSeconds >= 0;
  if (!lagOk) err(`receipt.measured.recoveryLagSeconds is not a measurement: ${JSON.stringify(m.recoveryLagSeconds)}`);

  // --- RPO bound ------------------------------------------------------------
  // Consistency point: the backup's stop LSN must have been replayed.
  if (typeof backup.lsnStop !== "string" || !LSN_RE.test(backup.lsnStop)) {
    err(`receipt.backup.lsnStop is not a WAL location: ${JSON.stringify(backup.lsnStop)} — the consistency point the recovery had to reach is unknown`);
  } else if (typeof rec.lsn === "string" && LSN_RE.test(rec.lsn)) {
    const cmp = compareLsn(rec.lsn, backup.lsnStop);
    if (cmp === null || cmp < 0) err(`receipt.recovered.lsn ${rec.lsn} is before receipt.backup.lsnStop ${backup.lsnStop} — the restored cluster never reached the backup's consistency point`);
  }
  if (rec.backupStopLsnReached !== true) err(`receipt.recovered.backupStopLsnReached is ${JSON.stringify(rec.backupStopLsnReached)} — the drill did not prove the backup's stop LSN was replayed`);
  if (target.type === "latest") {
    // Newest archived segment must have been replayed through (WAL-archive
    // gap → silent promote short of it). Re-derived from the segment names,
    // never trusted from the flag alone; timelines differ, so compare the
    // 16-hex segment id after the 8-hex timeline prefix.
    const max = backup.walArchiveMax;
    const seg = rec.lastReplayedWalSegment;
    if (typeof max !== "string" || !WAL_SEGMENT_RE.test(max)) {
      err(`receipt.backup.walArchiveMax is not a WAL segment name: ${JSON.stringify(max)} — the archive extent the recovery had to reach is unknown`);
    } else if (typeof seg !== "string" || !WAL_SEGMENT_RE.test(seg)) {
      err(`receipt.recovered.lastReplayedWalSegment is not a WAL segment name: ${JSON.stringify(seg)}`);
    } else if (seg.slice(8) < max.slice(8)) {
      err(`WAL-archive gap: recovery stopped in segment ${seg} but the archive held segments up to ${max} — the recovered data is silently truncated`);
    }
    if (rec.archiveEndReached !== true) err(`receipt.recovered.archiveEndReached is ${JSON.stringify(rec.archiveEndReached)} — the drill did not prove it replayed through the newest archived WAL segment`);
  }
  // Time bound — EVERY drill: the last replayed commit must be recent enough
  // for the backup cadence (a 51-day-old lastReplayTimestamp is not
  // "recovered"). A PITR drill is NOT exempt: its target must lie inside the
  // same window, otherwise a manual / misconfigured point-in-time drill at any
  // old target would overwrite a failed daily drill with fresh "evidence".
  if (maxRecoveryLagHours !== null) {
    if (!Number.isFinite(maxRecoveryLagHours) || maxRecoveryLagHours <= 0) {
      err(`max-recovery-lag-hours must be a positive number, got ${JSON.stringify(maxRecoveryLagHours)}`);
    } else {
      const boundMs = maxRecoveryLagHours * 3_600_000;
      if (lagOk && m.recoveryLagSeconds > maxRecoveryLagHours * 3600) {
        err(`RPO bound violated: receipt.measured.recoveryLagSeconds ${m.recoveryLagSeconds} (${(m.recoveryLagSeconds / 3600).toFixed(1)}h; last replayed commit ${rec.lastReplayTimestamp}) exceeds ${maxRecoveryLagHours}h — the recovered data is stale (WAL-archive gap or dead archiving)`);
      }
      // Belt and braces: the lag is also re-derived from the timestamps the
      // drill recorded (promotedAt - lastReplayTimestamp), so a receipt whose
      // measured lag does not match its own evidence is refused.
      const promoted = Date.parse(rec.promotedAt ?? "");
      const lastReplay = Date.parse(rec.lastReplayTimestamp ?? "");
      if (!Number.isNaN(promoted) && !Number.isNaN(lastReplay)) {
        const derivedHours = (promoted - lastReplay) / 3_600_000;
        if (derivedHours > maxRecoveryLagHours) err(`RPO bound violated: last replayed commit ${rec.lastReplayTimestamp} is ${derivedHours.toFixed(1)}h before promotion at ${rec.promotedAt} (bound ${maxRecoveryLagHours}h)`);
      }
      if (target.type === "time") {
        const targetMs = parsePgTimestamp(target.time);
        if (Number.isNaN(targetMs)) {
          err(`receipt.requestedTarget.time is unparseable: ${JSON.stringify(target.time)} — a PITR target that cannot be bounded is not promotion evidence`);
        } else if (!Number.isNaN(generated)) {
          const targetAgeHours = (generated - targetMs) / 3_600_000;
          if (generated - targetMs > boundMs) {
            err(`RPO bound violated: PITR target ${target.time} is ${targetAgeHours.toFixed(1)}h old at receipt time ${receipt.generatedAt} (bound ${maxRecoveryLagHours}h) — a point-in-time drill outside the RPO window proves nothing about the current backups and cannot stand in for a latest drill`);
          }
        }
      }
    }
  }
  for (const f of ["restoreSeconds", "bootSeconds", "verifySeconds"]) {
    if (!(typeof m[f] === "number" && Number.isFinite(m[f]) && m[f] >= 0)) err(`receipt.measured.${f} missing`);
  }
  const checks = receipt.checks ?? {};
  if (checks.migrationJournal !== true) err("receipt.checks.migrationJournal is not true — restored DB lacks the migration journal");
  const tables = Array.isArray(checks.requiredTables) ? checks.requiredTables : [];
  if (tables.length === 0) err("receipt.checks.requiredTables is empty — no spine table was verified");
  // A table counts as VERIFIED when it restored non-empty, OR when the drill
  // accepted a legitimately empty restore against its trusted BACKUP-TIME
  // baseline (rows 0, baselineRows 0, emptyAccepted true — the drill's own
  // record of the baseline comparison) AND this gate can independently place
  // the drilled backup inside the baseline's evidence window (baselineNotAfter
  // >= the receipt's own backup timestamp). The gate recomputes the window
  // rather than trusting emptyAccepted alone, so a stale zero baseline (or a
  // receipt forged around one) cannot keep excusing an incorrectly empty
  // restore after the source gains rows. An empty table without all of that
  // is still a failure: the baseline can accept legitimate emptiness, never
  // excuse lost data.
  const backupTimeMs = Date.parse(
    (typeof backup.timestampStop === "string" && backup.timestampStop) ||
    (typeof backup.backupLabelFile?.startTime === "string" && backup.backupLabelFile.startTime) ||
    "",
  );
  const tableVerified = (t) =>
    t &&
    typeof t.table === "string" &&
    typeof t.rows === "number" &&
    (t.rows > 0 ||
      (t.rows === 0 &&
        t.baselineRows === 0 &&
        t.emptyAccepted === true &&
        typeof t.baselineNotAfter === "string" &&
        Number.isFinite(Date.parse(t.baselineNotAfter)) &&
        Number.isFinite(backupTimeMs) &&
        backupTimeMs <= Date.parse(t.baselineNotAfter)));
  for (const t of tables) {
    if (!tableVerified(t)) err(`required table ${JSON.stringify(t?.table)} is not recorded as non-empty (rows=${JSON.stringify(t?.rows)}) and carries no accepted backup-time baseline of 0 whose evidence window (baselineNotAfter) covers the drilled backup`);
  }
  // The gate's OWN table set: every pinned table must appear in the receipt
  // as verified. The receipt's list is what the drill's REQUIRED_TABLES env
  // said; a manual Job narrowing it to one arbitrary table is refused here.
  if (requiredTables !== null) {
    if (!Array.isArray(requiredTables) || requiredTables.length === 0) {
      err(`required-tables must name at least one table (got ${JSON.stringify(requiredTables)}) — pass null to disable the pinned set explicitly, never an empty list`);
    } else {
      const bad = requiredTables.filter((t) => typeof t !== "string" || !TABLE_NAME_RE.test(t));
      if (bad.length > 0) err(`required-tables carries invalid table names: ${JSON.stringify(bad)}`);
      const verified = new Set(tables.filter(tableVerified).map((t) => t.table));
      const missing = requiredTables.filter((t) => typeof t === "string" && TABLE_NAME_RE.test(t) && !verified.has(t));
      if (missing.length > 0) {
        err(`pinned required table set not verified: ${missing.join(", ")} missing from receipt.checks.requiredTables (recorded verified: ${[...verified].join(", ") || "none"}) — the drill checked a weaker table set than this gate requires (REQUIRED_TABLES overridden on a manual Job?)`);
      }
    }
  }
  const sentinels = Array.isArray(checks.sentinels) ? checks.sentinels : [];
  if (sentinels.length === 0) err("receipt.checks.sentinels is empty — a drill without a REQUIRED sentinel proves nothing about which data came back");
  for (const s of sentinels) {
    if (!s || s.found !== true || !(typeof s.rows === "number" && s.rows > 0)) err("required sentinel not found after restore (identity suppressed)");
  }
  const absent = Array.isArray(checks.sentinelsAbsent) ? checks.sentinelsAbsent : [];
  for (const s of absent) {
    if (!s || s.found !== false || s.rows !== 0) err("must-be-absent sentinel is present — recovery overshot the target (identity suppressed)");
  }
  if (checks.orphanLearners !== 0) err(`receipt.checks.orphanLearners is ${JSON.stringify(checks.orphanLearners)} (expected 0)`);
  if (checks.auditChainGaps !== 0) err(`receipt.checks.auditChainGaps is ${JSON.stringify(checks.auditChainGaps)} (expected 0)`);
  // How the audit history was judged. Receipts written before the drill
  // verified audit CONTENT carry no checks.auditChain block; that alone is not
  // an error (see --require-audit-content-verification). A block that IS
  // present must be one a passing drill can write.
  const chain = checks.auditChain;
  const chainMode = chain && typeof chain === "object" && !Array.isArray(chain) ? String(chain.mode).slice(0, 40) : null;
  if (chain !== undefined && chain !== null) {
    if (chainMode === null) err("receipt.checks.auditChain is not an object");
    else if (chain.mode === "hash-chain") {
      if (chain.contentVerified !== true) err("receipt.checks.auditChain records a hash chain that was NOT verified by content — a passing drill never writes that");
      if (chain.failures?.total !== 0) err(`receipt.checks.auditChain.failures.total is ${JSON.stringify(chain.failures?.total ?? null)} (expected 0)`);
      if (chain.cannotVerify !== null && chain.cannotVerify !== undefined) err("receipt.checks.auditChain records that the audit history could not be verified");
    } else if (chain.mode === "legacy-seq") {
      if (chain.contentVerified !== false) err("receipt.checks.auditChain claims content verification for the legacy sequence-only check, which verifies no content");
    } else {
      err(`receipt.checks.auditChain.mode is ${JSON.stringify(chainMode)} — not a mode a passing drill records`);
    }
  }
  // P8: the web BFF database's audit chain (checks.webAuditChain). Absent or
  // null on receipts from drills without RECOVERY_WEB_DB (today's receipts);
  // "not-enabled" while no start point after the X20 fix is configured; a
  // recorded verification must be one a passing drill writes.
  const web = checks.webAuditChain;
  if (web !== undefined && web !== null) {
    const webMode = typeof web === "object" && !Array.isArray(web) ? String(web.mode).slice(0, 40) : null;
    if (webMode === null) err("receipt.checks.webAuditChain is not an object");
    else if (typeof web.db !== "string" || !/^[a-z_][a-z0-9_]{0,62}$/.test(web.db) || web.profile !== "aivo_web") err("receipt.checks.webAuditChain does not name the web BFF database and the aivo_web profile");
    else if (web.mode === "hash-chain") {
      if (web.contentVerified !== true) err("receipt.checks.webAuditChain records a web chain that was NOT verified by content — a passing drill never writes that");
      if (web.failures?.total !== 0) err(`receipt.checks.webAuditChain.failures.total is ${JSON.stringify(web.failures?.total ?? null)} (expected 0)`);
      if (web.cannotVerify !== null && web.cannotVerify !== undefined) err("receipt.checks.webAuditChain records that the web audit history could not be verified");
      if (typeof web.verifyFrom !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(web.verifyFrom)) err("receipt.checks.webAuditChain does not record its start point (verifyFrom)");
    } else if (web.mode === "not-enabled") {
      if (web.contentVerified !== false) err("receipt.checks.webAuditChain claims content verification for a web chain that was not enabled");
    } else {
      err(`receipt.checks.webAuditChain.mode is ${JSON.stringify(webMode)} — not a mode a passing drill records`);
    }
  }
  if (requireAuditContentVerification) {
    if (chain === undefined || chain === null) {
      err("audit content verification is required but the receipt carries no checks.auditChain — it comes from a drill image without the content verifier (linkage / sequence only)");
    } else if (chain.mode !== "hash-chain" || chain.contentVerified !== true) {
      err(`audit content verification is required but the receipt records audit mode ${JSON.stringify(chainMode)} — the restored audit rows were not recomputed from their content`);
    } else {
      if (!(Number.isInteger(chain.hashedRows) && chain.hashedRows > 0)) err("audit content verification is required but the receipt records no hashed row that was recomputed");
      if (typeof receipt.auditChainVerifierSha256 !== "string" || !HEX64_RE.test(receipt.auditChainVerifierSha256)) err("audit content verification is required but the receipt does not name the verifier that judged the rows (auditChainVerifierSha256)");
    }
  }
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
  const maxLag = typeof args["max-recovery-lag-hours"] === "string" ? Number(args["max-recovery-lag-hours"]) : DEFAULT_MAX_RECOVERY_LAG_HOURS;
  // A flag given without a value (--recovery-db / --required-tables followed
  // by another flag) pins an empty value, which verifyRestoreReceipt refuses —
  // never silently the default.
  const recoveryDb = args["recovery-db"] === undefined ? DEFAULT_RECOVERY_DB : typeof args["recovery-db"] === "string" ? args["recovery-db"] : "";
  const requiredTables = args["required-tables"] === undefined ? DEFAULT_REQUIRED_TABLES : parseTableList(typeof args["required-tables"] === "string" ? args["required-tables"] : "");
  const res = verifyRestoreReceipt({
    ...files,
    hmacKey,
    requireSignature: Boolean(args["require-signature"]),
    acceptedImageDigests: args["image-digest"],
    expectedStanza: typeof args.stanza === "string" ? args.stanza : "aivo",
    expectedRecoveryDb: recoveryDb,
    requiredTables,
    maxAgeHours: maxAge,
    maxRecoveryLagHours: maxLag,
    requireAuditContentVerification: Boolean(args["require-audit-content-verification"]),
  });
  for (const w of res.warnings) process.stderr.write(`WARN: ${w}\n`);
  if (res.receipt) {
    const r = res.receipt;
    process.stdout.write(
      `restore drill ${r.drillId ?? "?"}: outcome=${r.outcome} backup=${r.backup?.label ?? "?"} lsn=${r.recovered?.lsn ?? "?"} ` +
        `lastReplay=${r.recovered?.lastReplayTimestamp ?? "?"} rto=${r.measured?.rtoSeconds ?? "?"}s lag=${r.measured?.recoveryLagSeconds ?? "?"}s ` +
        `segment=${r.recovered?.lastReplayedWalSegment ?? "?"} archiveMax=${r.backup?.walArchiveMax ?? "?"} ` +
        `image=${r.image?.digest ?? "?"} db=${r.recoveryDb ?? "?"} tables=${Array.isArray(r.checks?.requiredTables) ? r.checks.requiredTables.map((t) => t?.table).join(",") : "?"} generatedAt=${r.generatedAt ?? "?"}\n`
    );
  }
  if (!res.ok) {
    process.stderr.write("ERROR: restore drill receipt verification FAILED:\n");
    for (const e of res.errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }
  process.stdout.write("OK: restore drill receipt verified (fresh, passed, hash-bound, identity-bound, RPO-bounded).\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
