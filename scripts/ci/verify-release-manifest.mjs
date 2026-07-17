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
//
// Inputs (env or argv):
//   --manifest <path>          (or env MANIFEST; default release/release-manifest.json)
//   --components-json <path>   (default ci/components.json)
//
// Pure Node, no external deps.
// =============================================================================

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const MUTABLE_TAGS = new Set(["latest", "main", "stable", "rolling"]);
const ALLOWED_PREFIX = "ghcr.io/artpromedia";
const DEPLOYABLE_KINDS = new Set(["node-service", "python-service", "webapp"]);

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

  // --- certification evidence binding ----------------------------------------
  // When --require-certification is set (the release/production path) the
  // manifest MUST carry a certification block bound to this exact build.
  const requireCert =
    args["require-certification"] === true ||
    String(process.env.REQUIRE_CERTIFICATION || "").toLowerCase() === "true";
  const cert = manifest.certification;
  if (requireCert && (!cert || typeof cert !== "object")) {
    errors.push(
      "manifest has no certification block but --require-certification is set — " +
        "a release must carry live agent-certification evidence",
    );
  }
  if (cert && typeof cert === "object") {
    if (cert.gitSha && manifest.commit && cert.gitSha !== manifest.commit) {
      errors.push(`certification.gitSha (${cert.gitSha}) != manifest commit (${manifest.commit})`);
    }
    for (const [field, svc] of [
      ["aiSvcImageDigest", "ai-svc"],
      ["tutorSvcImageDigest", "tutor-svc"],
    ]) {
      const val = cert[field];
      if (val && !DIGEST_RE.test(val)) errors.push(`certification.${field} is not a sha256 digest`);
      const img = images[svc]?.digest;
      if (val && img && val !== img) {
        errors.push(`certification.${field} (${val}) != manifest ${svc} digest (${img})`);
      }
    }
    if (requireCert) {
      if (!Array.isArray(cert.models) || cert.models.length === 0)
        errors.push("certification.models is empty — no live provider was evaluated");
      if (!cert.corpusHash || !/^sha256:[0-9a-f]{64}$/.test(cert.corpusHash))
        errors.push("certification.corpusHash missing/invalid");
      if (!cert.evidenceDigest || !/^sha256:[0-9a-f]{64}$/.test(cert.evidenceDigest))
        errors.push("certification.evidenceDigest missing/invalid");
    }
  }

  // --- summary table ---------------------------------------------------------
  process.stdout.write(`\nRelease manifest: ${resolve(manifestPath)}\n`);
  process.stdout.write(`commit=${manifest.commit || "<none>"} ref=${manifest.ref || "<none>"} runId=${manifest.runId || "<none>"}\n\n`);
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

  process.stdout.write(`OK: manifest valid (${rows.length} images, all digest-pinned).\n`);
}

main();
