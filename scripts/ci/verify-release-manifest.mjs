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
//
// Inputs (env or argv):
//   --manifest <path>          (or env MANIFEST; default release/release-manifest.json)
//   --components-json <path>   (default ci/components.json)
//   --scorecard <path>         optional: sealed scorecard file to hash-bind
//   --evidence-manifest <path> optional: evidence manifest file to hash-bind
//
// Pure Node, no external deps.
// =============================================================================

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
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
    }
    if (!DEPLOYABLE_KINDS.has(img.kind)) {
      fail(`invalid kind "${img.kind}"`);
    }
    rows.push(row);
  }

  // --- every REQUIRED component must be present ------------------------------
  const compList = Array.isArray(components.components) ? components.components : [];
  for (const c of compList) {
    if (c.required !== true) continue;
    if (c.kind === "mobile") continue;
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

  // --- summary table ---------------------------------------------------------
  process.stdout.write(`\nRelease manifest: ${resolve(manifestPath)}\n`);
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
    `OK: manifest valid (${rows.length} images, all digest-pinned, post-image agent certification bound).\n`
  );
}

main();
