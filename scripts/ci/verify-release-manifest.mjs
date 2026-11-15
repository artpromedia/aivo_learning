#!/usr/bin/env node
// =============================================================================
// verify-release-manifest.mjs
// -----------------------------------------------------------------------------
// Independent, fail-closed validation of a release manifest against the
// canonical contracts and ci/components.json. Run this in CI BEFORE any deploy.
//
// Exits 0 only if the manifest is fully valid. Any of the following is fatal:
//   - schemaVersion != 1
//   - missing commit
//   - any image carries a mutable tag (latest/main/stable/rolling)
//   - any digest not matching /^sha256:[0-9a-f]{64}$/
//   - any repository not under ghcr.io/artpromedia
//   - any REQUIRED component (required:true, kind != mobile) missing from images
//   - agentCertification block missing/malformed: scorecardSha256 /
//     evidenceManifestSha256 not 64-hex, provider {name, model} empty,
//     workflowRunId empty, executionMode != "post-image-http", or the
//     certification's aiSvcImageDigest / tutorSvcImageDigest not matching the
//     manifest's own ai-svc / tutor-svc component digests
//   - with --scorecard: sha256(file) != agentCertification.scorecardSha256,
//     or the scorecard's gitSha != manifest commit
//   - with --evidence-manifest: sha256(file) != evidenceManifestSha256
//   - with --require-mobile-evidence (production promotion gate): FAIL when
//     manifest.mobileRelease is missing, its gitSha != manifest commit, the
//     bundle id / Android package differ from packages/mobile-store-contract,
//     the profile is not "production", any buildId/submissionId is empty, or
//     submitMode != "exact-id" (a --latest submission never verifies). With
//     --mobile-evidence <path>: additionally sha256(file) must equal
//     mobileRelease.evidenceSha256, the evidence must be result=PASS, carry
//     the same ids, and (with --max-age-hours N) be newer than N hours.
//   - opsImages (C08): every entry is validated like an image (ghcr.io/
//     artpromedia repository, sha-<commit> tag, sha256 digest, kind
//     ops-image); an all-zero digest is a placeholder and FAILS anywhere; every
//     REQUIRED kind=ops-image component must be pinned.
//   - with --require-restore-drill (production promotion prerequisite):
//     --restore-receipt <path> must be a FRESH (--max-restore-age-hours,
//     default 48), RPO-BOUNDED (--max-restore-recovery-lag-hours, default
//     26: recovered through the newest archived WAL segment and the last
//     replayed commit no older than the bound), PASSED, sha256-bound (and HMAC-verified when
//     RESTORE_RECEIPT_HMAC_KEY / --restore-hmac-key-file is set; mandatory
//     with --require-restore-signature) backup-restore-drill receipt whose
//     image digest is the manifest's opsImages.backup-dr pin or the digest the
//     cluster's CronJob runs (--restore-live-image-digest), carrying backup
//     identity, recovered LSN/time, measured RTO/lag and required sentinel
//     checks (scripts/ci/verify-restore-receipt.mjs), and which verified the
//     PINNED database (--restore-db, default aivo) and the PINNED table set
//     (--restore-required-tables, default tenants,learners,iep_profiles,
//     audit_events — the CronJob's REQUIRED_TABLES contract; every named
//     table must be recorded non-empty, so a manual Job with RECOVERY_DB /
//     REQUIRED_TABLES overridden cannot publish a weaker receipt that
//     promotes). A missing receipt is a FAILURE — historical evidence is
//     never assumed. With --require-restore-audit-content-verification (P7,
//     off unless given) the receipt must also show the restored audit history
//     recomputed from its content (verify-restore-receipt.mjs
//     --require-audit-content-verification).
//
// Inputs (env or argv):
//   --manifest <path>          (or env MANIFEST; default release/release-manifest.json)
//   --components-json <path>   (default ci/components.json)
//   --scorecard <path>         optional: sealed scorecard file to hash-bind
//   --evidence-manifest <path> optional: evidence manifest file to hash-bind
//   --require-mobile-evidence  flag: enforce the mobileRelease binding
//   --mobile-evidence <path>   optional: evidence file to hash-bind
//   --max-age-hours <n>        optional: reject evidence older than n hours
//
// Pure Node, no external deps (the store contract is parsed from source via
// scripts/check-mobile-store-identity.mjs — values are never restated here).
// =============================================================================

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadStoreContract } from "../check-mobile-store-identity.mjs";
import { DEFAULT_MAX_RECOVERY_LAG_HOURS, DEFAULT_RECOVERY_DB, DEFAULT_REQUIRED_TABLES, loadReceiptFiles, parseTableList, resolveHmacKey, verifyRestoreReceipt } from "./verify-restore-receipt.mjs";

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
const OPS_IMAGE_KIND = "ops-image";
const RESTORE_DRILL_COMPONENT = "backup-dr";
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const SHA_RE = /^[0-9a-f]{40}$/;
const MUTABLE_TAGS = new Set(["latest", "main", "stable", "rolling"]);
const ALLOWED_PREFIX = "ghcr.io/artpromedia";
const DEPLOYABLE_KINDS = new Set(["node-service", "python-service", "webapp"]);
const EXECUTION_MODE_HTTP = "post-image-http";
const CERTIFIED_COMPONENTS = {
  "ai-svc": "aiSvcImageDigest",
  "tutor-svc": "tutorSvcImageDigest",
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "..", "..");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

/** The mobileRelease binding a store-release evidence file describes (null when unreadable). */
function mobileReleaseFromEvidence(path, errors) {
  let bytes;
  let ev;
  try {
    bytes = readFileSync(path);
    ev = JSON.parse(bytes.toString("utf8"));
  } catch (err) {
    errors.push(`cannot read --mobile-evidence ${path}: ${err.message}`);
    return null;
  }
  if (!ev || typeof ev !== "object" || Array.isArray(ev)) return null;
  const buildId = (platform) => (Array.isArray(ev.builds) ? ev.builds : []).find((b) => b?.platform === platform)?.buildId ?? null;
  return {
    evidenceSha256: createHash("sha256").update(bytes).digest("hex"),
    gitSha: ev.gitSha,
    iosBuildId: buildId("ios"),
    androidBuildId: buildId("android"),
    iosBundleId: ev.iosBundleId,
    androidPackage: ev.androidPackage,
    iosSubmissionId: ev.iosSubmissionId,
    androidSubmissionId: ev.androidSubmissionId,
    profile: ev.profile,
    track: ev.track,
    submitMode: ev.submitMode,
  };
}

function readJson(path) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    process.stderr.write(`ERROR: cannot read ${path}: ${err.message}\n`);
    process.exit(1);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    process.stderr.write(`ERROR: invalid JSON in ${path}: ${err.message}\n`);
    process.exit(1);
  }
  return undefined; // unreachable
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath =
    args.manifest ||
    process.env.MANIFEST ||
    join(REPO_ROOT, "release", "release-manifest.json");
  const componentsPath =
    args["components-json"] || join(REPO_ROOT, "ci", "components.json");

  const manifest = readJson(manifestPath);
  const components = readJson(componentsPath);

  const errors = [];

  // --- top-level shape -------------------------------------------------------
  if (manifest.schemaVersion !== 1) {
    errors.push(
      `schemaVersion must be 1, got ${JSON.stringify(manifest.schemaVersion)}`
    );
  }
  if (!manifest.commit || typeof manifest.commit !== "string") {
    errors.push("missing/invalid commit");
  } else if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/.test(manifest.commit)) {
    errors.push(`commit is not a full git sha: "${manifest.commit}"`);
  }
  if (manifest.registry && manifest.registry !== "ghcr.io") {
    errors.push(`registry must be ghcr.io, got "${manifest.registry}"`);
  }
  if (!manifest.images || typeof manifest.images !== "object" || Array.isArray(manifest.images)) {
    errors.push("images must be an object");
  }

  const images = manifest.images && typeof manifest.images === "object" ? manifest.images : {};
  const rows = [];

  for (const [name, img] of Object.entries(images)) {
    const row = { name, repository: "?", tag: "?", digest: "?", status: "OK" };
    const fail = (m) => {
      errors.push(`image "${name}": ${m}`);
      row.status = "FAIL";
    };

    if (!img || typeof img !== "object") {
      fail("entry is not an object");
      rows.push(row);
      continue;
    }
    row.repository = img.repository || "?";
    row.tag = img.tag || "?";
    row.digest = img.digest || "?";

    if (typeof img.repository !== "string" || !img.repository.startsWith(`${ALLOWED_PREFIX}/`)) {
      fail(`repository "${img.repository}" is not under ${ALLOWED_PREFIX}/`);
    }
    if (typeof img.tag !== "string" || img.tag.length === 0) {
      fail("missing tag");
    } else if (MUTABLE_TAGS.has(img.tag) || !img.tag.startsWith("sha-")) {
      fail(`mutable/non-immutable tag "${img.tag}" (must be sha-<commit>)`);
    } else if (manifest.commit && img.tag !== `sha-${manifest.commit}`) {
      fail(`tag "${img.tag}" does not match sha-${manifest.commit}`);
    }
    if (typeof img.digest !== "string" || !DIGEST_RE.test(img.digest)) {
      fail(`invalid digest "${img.digest}"`);
    } else if (img.digest === ZERO_DIGEST) {
      fail("all-zero digest is a placeholder, not a pushed image");
    }
    if (!DEPLOYABLE_KINDS.has(img.kind)) {
      fail(`invalid kind "${img.kind}"`);
    }
    rows.push(row);
  }

  // --- ops images (digest-pinned operational images, e.g. backup-dr) --------
  const opsImages =
    manifest.opsImages && typeof manifest.opsImages === "object" && !Array.isArray(manifest.opsImages)
      ? manifest.opsImages
      : {};
  if (manifest.opsImages !== undefined && (typeof manifest.opsImages !== "object" || Array.isArray(manifest.opsImages) || manifest.opsImages === null)) {
    errors.push("opsImages must be an object when present");
  }
  for (const [name, img] of Object.entries(opsImages)) {
    const row = { name: `${name} (ops)`, repository: "?", tag: "?", digest: "?", status: "OK" };
    const fail = (m) => {
      errors.push(`opsImage "${name}": ${m}`);
      row.status = "FAIL";
    };
    if (!img || typeof img !== "object") {
      fail("entry is not an object");
      rows.push(row);
      continue;
    }
    row.repository = img.repository || "?";
    row.tag = img.tag || "?";
    row.digest = img.digest || "?";
    if (typeof img.repository !== "string" || !img.repository.startsWith(`${ALLOWED_PREFIX}/`)) {
      fail(`repository "${img.repository}" is not under ${ALLOWED_PREFIX}/`);
    }
    if (typeof img.tag !== "string" || img.tag.length === 0) {
      fail("missing tag");
    } else if (MUTABLE_TAGS.has(img.tag) || !img.tag.startsWith("sha-")) {
      fail(`mutable/non-immutable tag "${img.tag}" (must be sha-<commit>)`);
    } else if (manifest.commit && img.tag !== `sha-${manifest.commit}`) {
      fail(`tag "${img.tag}" does not match sha-${manifest.commit}`);
    }
    if (typeof img.digest !== "string" || !DIGEST_RE.test(img.digest)) {
      fail(`invalid digest "${img.digest}"`);
    } else if (img.digest === ZERO_DIGEST) {
      fail("all-zero digest is a placeholder, not a pushed image");
    }
    if (img.kind !== OPS_IMAGE_KIND) {
      fail(`invalid kind "${img.kind}" (must be ${OPS_IMAGE_KIND})`);
    }
    rows.push(row);
  }

  // --- every REQUIRED component must be present ------------------------------
  const compList = Array.isArray(components.components) ? components.components : [];
  for (const c of compList) {
    if (c.required !== true) continue;
    if (c.kind === "mobile") continue;
    if (c.kind === OPS_IMAGE_KIND) {
      if (!opsImages[c.name]) {
        errors.push(`REQUIRED ops-image component "${c.name}" is missing from manifest opsImages — its image was not built/pinned for this release`);
      }
      continue;
    }
    if (!DEPLOYABLE_KINDS.has(c.kind)) continue;
    if (!images[c.name]) {
      errors.push(`REQUIRED component "${c.name}" is missing from manifest images`);
    }
  }

  // --- agent certification (mandatory, fail-closed) --------------------------
  const cert = manifest.agentCertification;
  if (!cert || typeof cert !== "object" || Array.isArray(cert)) {
    errors.push(
      "agentCertification block is missing — a release manifest without a sealed post-image agent certification is not deployable"
    );
  } else {
    for (const field of ["scorecardSha256", "evidenceManifestSha256"]) {
      if (typeof cert[field] !== "string" || !SHA256_HEX_RE.test(cert[field])) {
        errors.push(
          `agentCertification.${field} is not a 64-hex sha256: ${JSON.stringify(cert[field])}`
        );
      }
    }
    if (cert.executionMode !== EXECUTION_MODE_HTTP) {
      errors.push(
        `agentCertification.executionMode is ${JSON.stringify(cert.executionMode)} — only "${EXECUTION_MODE_HTTP}" certifies a release (pre-image scorecards never do)`
      );
    }
    const provider = cert.provider;
    if (!provider || typeof provider !== "object" || Array.isArray(provider)) {
      errors.push("agentCertification.provider must be an object {name, model}");
    } else {
      if (typeof provider.name !== "string" || provider.name.trim() === "") {
        errors.push("agentCertification.provider.name missing/empty");
      }
      if (typeof provider.model !== "string" || provider.model.trim() === "") {
        errors.push("agentCertification.provider.model missing/empty");
      }
    }
    if (typeof cert.workflowRunId !== "string" || cert.workflowRunId.trim() === "") {
      errors.push("agentCertification.workflowRunId missing/empty");
    }
    for (const [component, field] of Object.entries(CERTIFIED_COMPONENTS)) {
      if (typeof cert[field] !== "string" || !DIGEST_RE.test(cert[field])) {
        errors.push(
          `agentCertification.${field} is not a valid sha256 image digest: ${JSON.stringify(cert[field])}`
        );
        continue;
      }
      const img = images[component];
      if (!img) {
        errors.push(
          `agentCertification binds "${component}" but the manifest has no such image`
        );
      } else if (img.digest !== cert[field]) {
        errors.push(
          `agentCertification.${field} ${cert[field]} != manifest ${component} digest ${img.digest} — the certified image is not the image being released`
        );
      }
    }
  }

  // --- optional file bindings (deploy gates pass the downloaded artifacts) ---
  const scorecardArg = args.scorecard;
  if (scorecardArg && cert && typeof cert === "object") {
    let scorecardBytes;
    try {
      scorecardBytes = readFileSync(scorecardArg);
    } catch (err) {
      errors.push(`cannot read --scorecard ${scorecardArg}: ${err.message}`);
    }
    if (scorecardBytes) {
      const actual = createHash("sha256").update(scorecardBytes).digest("hex");
      if (actual !== cert.scorecardSha256) {
        errors.push(
          `sha256(--scorecard file) ${actual} != agentCertification.scorecardSha256 ${cert.scorecardSha256} — the scorecard on hand is not the one this manifest certifies`
        );
      }
      try {
        const card = JSON.parse(scorecardBytes.toString("utf8"));
        if (card.gitSha !== manifest.commit) {
          errors.push(
            `--scorecard gitSha ${card.gitSha} != manifest commit ${manifest.commit} — stale certification`
          );
        }
        // Bind the scorecard's OWN digest fields to the manifest images: an
        // edited manifest cannot re-point a genuine scorecard at different
        // images without tripping this.
        for (const [component, field] of Object.entries(CERTIFIED_COMPONENTS)) {
          const img = images[component];
          if (img && card[field] !== img.digest) {
            errors.push(
              `--scorecard ${field} ${card[field]} != manifest ${component} digest ${img.digest} — the scorecard does not certify the image being released`
            );
          }
        }
      } catch (err) {
        errors.push(`--scorecard is not valid JSON: ${err.message}`);
      }
    }
  }
  const evidenceManifestArg = args["evidence-manifest"];
  if (evidenceManifestArg && cert && typeof cert === "object") {
    let emBytes;
    try {
      emBytes = readFileSync(evidenceManifestArg);
    } catch (err) {
      errors.push(`cannot read --evidence-manifest ${evidenceManifestArg}: ${err.message}`);
    }
    if (emBytes) {
      const actual = createHash("sha256").update(emBytes).digest("hex");
      if (actual !== cert.evidenceManifestSha256) {
        errors.push(
          `sha256(--evidence-manifest file) ${actual} != agentCertification.evidenceManifestSha256 ${cert.evidenceManifestSha256}`
        );
      }
    }
  }

  // --- mobile store-release evidence (production promotion gate) ------------
  const requireMobile = Boolean(args["require-mobile-evidence"]);
  const mobileEvidenceArg =
    typeof args["mobile-evidence"] === "string" ? args["mobile-evidence"] : null;
  const maxAgeHours =
    typeof args["max-age-hours"] === "string" ? Number(args["max-age-hours"]) : null;
  if (requireMobile) {
    let mr = manifest.mobileRelease;
    if ((!mr || typeof mr !== "object" || Array.isArray(mr)) && mobileEvidenceArg) {
      // The manifest is built at push, before the Mobile Release that
      // certifies the same commit can exist: the evidence on hand is then the
      // binding, held to every check below against the manifest commit.
      mr = mobileReleaseFromEvidence(mobileEvidenceArg, errors);
    }
    if (!mr || typeof mr !== "object" || Array.isArray(mr)) {
      errors.push(
        "manifest.mobileRelease is missing and no readable --mobile-evidence was given — production promotion requires mobile store-release evidence for this commit (run Mobile Release, or dispatch with require_mobile=false + a recorded reason for an emergency non-store promotion)"
      );
    } else {
      let contract = null;
      try {
        contract = loadStoreContract();
      } catch (err) {
        errors.push(`cannot load packages/mobile-store-contract: ${err.message}`);
      }
      if (typeof mr.evidenceSha256 !== "string" || !SHA256_HEX_RE.test(mr.evidenceSha256)) {
        errors.push(`mobileRelease.evidenceSha256 is not a 64-hex sha256: ${JSON.stringify(mr.evidenceSha256)}`);
      }
      if (mr.gitSha !== manifest.commit) {
        errors.push(`mobileRelease.gitSha ${mr.gitSha} != manifest commit ${manifest.commit} — stale/foreign mobile release`);
      }
      if (contract && mr.iosBundleId !== contract.iosBundleId) {
        errors.push(`mobileRelease.iosBundleId ${JSON.stringify(mr.iosBundleId)} != contract ${contract.iosBundleId}`);
      }
      if (contract && mr.androidPackage !== contract.androidPackage) {
        errors.push(`mobileRelease.androidPackage ${JSON.stringify(mr.androidPackage)} != contract ${contract.androidPackage}`);
      }
      if (mr.profile !== "production") {
        errors.push(`mobileRelease.profile is ${JSON.stringify(mr.profile)} — only production-profile builds are store releases`);
      }
      if (mr.track !== undefined && mr.track !== "production") {
        errors.push(`mobileRelease.track is ${JSON.stringify(mr.track)} — only production-track releases reach the stores`);
      }
      if (mr.submitMode !== "exact-id") {
        errors.push(
          `mobileRelease.submitMode is ${JSON.stringify(mr.submitMode)} — submissions must be exact-build-id ("--latest" evidence never verifies)`
        );
      }
      for (const field of ["iosBuildId", "androidBuildId", "iosSubmissionId", "androidSubmissionId"]) {
        if (typeof mr[field] !== "string" || mr[field].trim() === "") {
          errors.push(`mobileRelease.${field} missing/empty — the store release is incomplete`);
        }
      }

      if (mobileEvidenceArg) {
        let evBytes = null;
        try {
          evBytes = readFileSync(mobileEvidenceArg);
        } catch (err) {
          errors.push(`cannot read --mobile-evidence ${mobileEvidenceArg}: ${err.message}`);
        }
        if (evBytes) {
          const actual = createHash("sha256").update(evBytes).digest("hex");
          if (actual !== mr.evidenceSha256) {
            errors.push(
              `sha256(--mobile-evidence file) ${actual} != mobileRelease.evidenceSha256 ${mr.evidenceSha256} — the evidence on hand is not the one this manifest binds`
            );
          }
          try {
            const ev = JSON.parse(evBytes.toString("utf8"));
            if (ev.result !== "PASS") {
              errors.push(`--mobile-evidence result is ${JSON.stringify(ev.result)} — only PASS evidence promotes`);
            }
            if (ev.gitSha !== manifest.commit) {
              errors.push(`--mobile-evidence gitSha ${ev.gitSha} != manifest commit ${manifest.commit}`);
            }
            if (ev.releaseMode !== undefined && ev.releaseMode !== "build" && ev.releaseMode !== "carry-forward") {
              errors.push(`--mobile-evidence releaseMode ${JSON.stringify(ev.releaseMode)} is unknown`);
            }
            if (ev.releaseMode === "carry-forward") {
              const nb = ev.nativeBaseline;
              if (!nb || !SHA_RE.test(String(nb.gitSha ?? "")) || !/^[1-9][0-9]*$/.test(String(nb.runId ?? "")) || !SHA256_HEX_RE.test(String(nb.evidenceSha256 ?? ""))) {
                errors.push("--mobile-evidence is a carry-forward without a well-formed nativeBaseline {gitSha, runId, evidenceSha256}");
              }
              for (const platform of ["ios", "android"]) {
                const b = (Array.isArray(ev.builds) ? ev.builds : []).find((x) => x?.platform === platform);
                if (!b || !/^[0-9a-f]{40}$/.test(String(b.runtimeVersion ?? "")) || ev.nativeFingerprints?.[platform] !== b.runtimeVersion) {
                  errors.push(`--mobile-evidence carry-forward ${platform} fingerprint ${ev.nativeFingerprints?.[platform]} != store build runtimeVersion ${b?.runtimeVersion}`);
                }
              }
            }
            if (ev.submitMode !== "exact-id" || ev.usedLatestFlag === true) {
              errors.push(
                `--mobile-evidence submitMode=${JSON.stringify(ev.submitMode)} usedLatestFlag=${JSON.stringify(ev.usedLatestFlag)} — exact-build-id submission is required`
              );
            }
            const evBuildId = (platform) =>
              (Array.isArray(ev.builds) ? ev.builds : []).find((b) => b?.platform === platform)?.buildId ?? null;
            if (evBuildId("ios") !== mr.iosBuildId) {
              errors.push(`--mobile-evidence ios buildId ${evBuildId("ios")} != mobileRelease.iosBuildId ${mr.iosBuildId}`);
            }
            if (evBuildId("android") !== mr.androidBuildId) {
              errors.push(
                `--mobile-evidence android buildId ${evBuildId("android")} != mobileRelease.androidBuildId ${mr.androidBuildId}`
              );
            }
            if (ev.iosSubmissionId !== mr.iosSubmissionId || ev.androidSubmissionId !== mr.androidSubmissionId) {
              errors.push("--mobile-evidence submission ids do not match the manifest mobileRelease binding");
            }
            if (maxAgeHours !== null) {
              if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
                errors.push(`--max-age-hours must be a positive number, got ${JSON.stringify(args["max-age-hours"])}`);
              } else {
                const generated = Date.parse(ev.generatedAt ?? "");
                if (Number.isNaN(generated)) {
                  errors.push(`--mobile-evidence generatedAt is unparseable: ${JSON.stringify(ev.generatedAt)}`);
                } else {
                  const ageHours = (Date.now() - generated) / 3_600_000;
                  if (ageHours > maxAgeHours) {
                    errors.push(
                      `--mobile-evidence is stale: generated ${ev.generatedAt} (${ageHours.toFixed(1)}h ago) exceeds --max-age-hours ${maxAgeHours}`
                    );
                  }
                  if (ageHours < -0.25) {
                    errors.push(`--mobile-evidence generatedAt ${ev.generatedAt} is in the future — clock/evidence tampering`);
                  }
                }
              }
            }
          } catch (err) {
            errors.push(`--mobile-evidence is not valid JSON: ${err.message}`);
          }
        }
      }
    }
  }

  // --- backup restore-drill receipt (production promotion prerequisite) ------
  const requireRestoreDrill = Boolean(args["require-restore-drill"]);
  let restoreSummary = "";
  if (requireRestoreDrill) {
    const receiptArg = typeof args["restore-receipt"] === "string" ? args["restore-receipt"] : null;
    const liveDigestArg =
      typeof args["restore-live-image-digest"] === "string" ? args["restore-live-image-digest"].trim() : "";
    const maxRestoreAge =
      typeof args["max-restore-age-hours"] === "string" ? Number(args["max-restore-age-hours"]) : 48;
    // RPO bound (--max-restore-recovery-lag-hours): the drill's last replayed
    // commit must be recent enough for the backup cadence — a fresh receipt
    // over stale data is refused.
    const maxRestoreLag =
      typeof args["max-restore-recovery-lag-hours"] === "string"
        ? Number(args["max-restore-recovery-lag-hours"])
        : DEFAULT_MAX_RECOVERY_LAG_HOURS;
    const expectedStanza = typeof args["restore-stanza"] === "string" ? args["restore-stanza"] : "aivo";
    // Pinned database + table set (C08): a flag given without a value pins an
    // empty value, which the receipt verifier refuses — never the default.
    const expectedRecoveryDb =
      args["restore-db"] === undefined ? DEFAULT_RECOVERY_DB : typeof args["restore-db"] === "string" ? args["restore-db"] : "";
    const restoreRequiredTables =
      args["restore-required-tables"] === undefined
        ? DEFAULT_REQUIRED_TABLES
        : parseTableList(typeof args["restore-required-tables"] === "string" ? args["restore-required-tables"] : "");
    const pin = opsImages[RESTORE_DRILL_COMPONENT];
    if (!pin || typeof pin !== "object" || typeof pin.digest !== "string") {
      errors.push(
        `manifest.opsImages.${RESTORE_DRILL_COMPONENT} is missing — the restore-drill image is not pinned by this release, so no receipt can be bound to it`
      );
    }
    if (!receiptArg) {
      errors.push(
        "--require-restore-drill needs --restore-receipt <path> (fetch it read-only with scripts/ci/fetch-restore-receipt.sh) — a promotion without restore-drill evidence is refused"
      );
    } else {
      let hmacKey = null;
      try {
        hmacKey = resolveHmacKey({
          keyFile: typeof args["restore-hmac-key-file"] === "string" ? args["restore-hmac-key-file"] : undefined,
        });
      } catch (err) {
        errors.push(`cannot read --restore-hmac-key-file: ${err.message}`);
      }
      const files = loadReceiptFiles(receiptArg);
      const accepted = [];
      if (pin && typeof pin.digest === "string") accepted.push(pin.digest);
      if (liveDigestArg) accepted.push(liveDigestArg);
      const res = verifyRestoreReceipt({
        ...files,
        hmacKey,
        requireSignature: Boolean(args["require-restore-signature"]),
        acceptedImageDigests: accepted,
        expectedStanza,
        expectedRecoveryDb,
        requiredTables: restoreRequiredTables,
        maxAgeHours: maxRestoreAge,
        maxRecoveryLagHours: maxRestoreLag,
        // P7 (owner-accepted default, 2026-11-15): only after the P5 dry run
        // has passed on restored production data does the release owner turn
        // this on (deploy-production.yml reads a repository variable that is
        // unset by default). Off: the receipt is judged exactly as before.
        requireAuditContentVerification: Boolean(args["require-restore-audit-content-verification"]),
      });
      for (const w of res.warnings) process.stderr.write(`WARN: restore drill: ${w}\n`);
      for (const e of res.errors) errors.push(`restore drill: ${e}`);
      if (res.receipt) {
        const r = res.receipt;
        restoreSummary =
          `restore drill: ${r.drillId ?? "?"} outcome=${r.outcome} backup=${r.backup?.label ?? "?"} ` +
          `lsn=${r.recovered?.lsn ?? "?"} lastReplay=${r.recovered?.lastReplayTimestamp ?? "?"} ` +
          `rto=${r.measured?.rtoSeconds ?? "?"}s lag=${r.measured?.recoveryLagSeconds ?? "?"}s ` +
          `segment=${r.recovered?.lastReplayedWalSegment ?? "?"} archiveMax=${r.backup?.walArchiveMax ?? "?"} ` +
          `target=${r.requestedTarget?.type === "time" ? r.requestedTarget.time : "latest"} ` +
          `image=${r.image?.digest ?? "?"} db=${r.recoveryDb ?? "?"} ` +
          `tables=${Array.isArray(r.checks?.requiredTables) ? r.checks.requiredTables.map((t) => t?.table).join(",") : "?"} ` +
          `generatedAt=${r.generatedAt ?? "?"}\n`;
      }
    }
  }

  // --- summary table ---------------------------------------------------------
  process.stdout.write(`\nRelease manifest: ${resolve(manifestPath)}\n`);
  if (restoreSummary) process.stdout.write(restoreSummary);
  process.stdout.write(`commit=${manifest.commit || "<none>"} ref=${manifest.ref || "<none>"} runId=${manifest.runId || "<none>"}\n`);
  process.stdout.write(
    cert && typeof cert === "object"
      ? `certification: scorecardSha256=${cert.scorecardSha256 || "<none>"} provider=${cert.provider?.name || "?"}/${cert.provider?.model || "?"} run=${cert.workflowRunId || "<none>"}\n\n`
      : "certification: <MISSING>\n\n"
  );
  const header = ["COMPONENT", "REPOSITORY", "TAG", "DIGEST", "STATUS"];
  const widths = header.map((h) => h.length);
  const printable = rows.map((r) => [
    r.name,
    r.repository,
    r.tag,
    r.digest === "?" ? "?" : `${r.digest.slice(0, 19)}…`,
    r.status,
  ]);
  for (const r of printable) {
    r.forEach((cell, i) => {
      widths[i] = Math.max(widths[i], String(cell).length);
    });
  }
  const fmt = (cells) =>
    cells.map((c, i) => String(c).padEnd(widths[i])).join("  ");
  process.stdout.write(`${fmt(header)}\n`);
  process.stdout.write(`${widths.map((w) => "-".repeat(w)).join("  ")}\n`);
  for (const r of printable) process.stdout.write(`${fmt(r)}\n`);
  process.stdout.write("\n");

  if (errors.length > 0) {
    process.stderr.write("ERROR: release manifest verification FAILED:\n");
    for (const e of errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }

  process.stdout.write(
    `OK: manifest valid (${rows.length} images, all digest-pinned, post-image agent certification bound${
      requireMobile ? ", mobile store-release evidence bound" : ""
    }${requireRestoreDrill ? ", backup restore-drill receipt verified" : ""}).\n`
  );
}

main();
