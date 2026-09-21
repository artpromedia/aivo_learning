#!/usr/bin/env node
// =============================================================================
// build-release-manifest.mjs
// -----------------------------------------------------------------------------
// Builds the immutable release manifest (schemaVersion 1) from
// ci/components.json plus a set of per-component image digests.
//
// The manifest is the single artifact consumed downstream by
// verify-release-manifest.mjs, deploy-from-manifest.sh and
// rollback-from-manifest.sh. Every deployable image is pinned by BOTH an
// immutable sha-<commit> tag AND an @sha256:<digest>. Mutable tags are never
// emitted.
//
// Inputs (env or argv; argv wins):
//   --commit   <full git sha>   (or env COMMIT / GITHUB_SHA)
//   --ref      <github ref>      (or env REF / GITHUB_REF)
//   --run-id   <run id>          (or env RUN_ID / GITHUB_RUN_ID)
//   --registry <host>            (default: components.json registry)
//   --out      <path>           (default: release/release-manifest.json)
//   one digests source (exactly one required):
//     --digests <path>          a JSON object { "<component>": "sha256:..." }
//                               OR a directory of per-component *.json files,
//                               each { "name"|"component": "...",
//                                      "digest": "sha256:..." } (or a bare
//                                      "sha256:..." string).
//     --components-json <path>  override path to components.json
//   agent certification (REQUIRED — a release manifest without a sealed
//   post-image certification is not deployable; verify-release-manifest.mjs
//   rejects manifests missing this block):
//     --scorecard <path>            SEALED scorecard from agent-certification
//     --evidence-manifest <path>    evidence manifest written at sealing
//     --certification-run-id <id>   workflow run id that sealed it
//   mobile store-release evidence (OPTIONAL here, REQUIRED by the production
//   promotion gate unless the operator waives it with require_mobile=false):
//     --mobile-evidence <path>      mobile-release-evidence.json produced by
//                                   mobile-release.yml (assert-eas-release +
//                                   assert-eas-submission). Embeds a
//                                   manifest.mobileRelease block binding the
//                                   evidence bytes (sha256), git sha, exact
//                                   build ids, store submission ids, bundle
//                                   id / package (checked against
//                                   packages/mobile-store-contract) and the
//                                   production profile. Fail closed on any
//                                   mismatch — a manifest never embeds
//                                   evidence it cannot vouch for.
//
// Fails non-zero (loudly) if any REQUIRED component (required:true, kind !=
// mobile) is missing a valid sha256 digest, or the scorecard is unsealed/
// pre-image/for another commit, or the scorecard's image digests do not
// match the ai-svc / tutor-svc digests in this manifest.
// Pure Node, no external deps.
// =============================================================================

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadStoreContract } from "../check-mobile-store-identity.mjs";

const SCHEMA_VERSION = 1;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
// An all-zero digest is a placeholder, never a pushed image: refused everywhere.
const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
const DEPLOYABLE_KINDS = new Set(["node-service", "python-service", "webapp"]);
// Digest-pinned operational images (C08: backup-dr). Built by the same matrix,
// pinned under manifest.opsImages (not images: they are not service rollouts),
// and bound into their own manifest by scripts/deploy/render-backup-dr-cronjob.mjs.
const OPS_IMAGE_KIND = "ops-image";
const EXECUTION_MODE_HTTP = "post-image-http";
// Which manifest components the scorecard binds by digest.
const CERTIFIED_COMPONENTS = {
  "ai-svc": "aiSvcImageDigest",
  "tutor-svc": "tutorSvcImageDigest",
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "..", "..");

function die(msg) {
  process.stderr.write(`ERROR: ${msg}\n`);
  process.exit(1);
}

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
    die(`cannot read ${path}: ${err.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    die(`invalid JSON in ${path}: ${err.message}`);
  }
  return undefined; // unreachable
}

// Load digests from either a single JSON map file or a directory of per-component files.
function loadDigests(digestsPath) {
  const abs = resolve(digestsPath);
  let st;
  try {
    st = statSync(abs);
  } catch (err) {
    die(`--digests path not found: ${abs} (${err.message})`);
  }

  const map = {};
  const record = (name, digest) => {
    if (typeof name !== "string" || name.length === 0) {
      die(`digest entry has no component name (value=${JSON.stringify(digest)})`);
    }
    if (typeof digest !== "string") {
      die(`digest for "${name}" is not a string`);
    }
    if (!DIGEST_RE.test(digest)) {
      die(`digest for "${name}" is not a valid sha256: "${digest}"`);
    }
    if (digest === ZERO_DIGEST) {
      die(`digest for "${name}" is the all-zero placeholder — not a pushed image`);
    }
    map[name] = digest;
  };

  if (st.isDirectory()) {
    const entries = readdirSync(abs).filter((f) => f.endsWith(".json"));
    if (entries.length === 0) {
      die(`no *.json digest files found in directory ${abs}`);
    }
    for (const f of entries) {
      const data = readJson(join(abs, f));
      if (typeof data === "string") {
        // filename (minus .json) is the component name
        record(f.replace(/\.json$/, ""), data);
      } else if (data && typeof data === "object") {
        const name = data.name || data.component || f.replace(/\.json$/, "");
        const digest = data.digest || data.sha256;
        record(name, digest);
      } else {
        die(`unsupported digest file shape: ${f}`);
      }
    }
  } else {
    const data = readJson(abs);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      die(`--digests file must be a JSON object mapping component -> digest: ${abs}`);
    }
    for (const [name, digest] of Object.entries(data)) {
      record(name, digest);
    }
  }
  return map;
}

// Build the agentCertification manifest block from the SEALED scorecard +
// evidence manifest. Every cross-check here is fatal: a manifest must never
// embed a certification that does not bind to exactly this commit and these
// component digests.
function buildAgentCertification({ scorecardPath, evidenceManifestPath, runId, commit, images }) {
  const scorecardBytes = (() => {
    try {
      return readFileSync(scorecardPath);
    } catch (err) {
      die(`cannot read --scorecard ${scorecardPath}: ${err.message}`);
    }
  })();
  const evidenceManifestBytes = (() => {
    try {
      return readFileSync(evidenceManifestPath);
    } catch (err) {
      die(`cannot read --evidence-manifest ${evidenceManifestPath}: ${err.message}`);
    }
  })();
  let card;
  try {
    card = JSON.parse(scorecardBytes.toString("utf8"));
  } catch (err) {
    die(`--scorecard ${scorecardPath} is not valid JSON: ${err.message}`);
  }
  if (!card || typeof card !== "object") {
    die(`--scorecard ${scorecardPath} is not a JSON object`);
  }
  if (card.status !== "certified") {
    die(
      `scorecard status is "${card.status}" — only a SEALED (certified) scorecard may be embedded in a release manifest`
    );
  }
  if (card.executionMode !== EXECUTION_MODE_HTTP) {
    die(
      `scorecard executionMode is "${card.executionMode}" — only "${EXECUTION_MODE_HTTP}" certifies; a pre-image scorecard can never enter a release manifest`
    );
  }
  if (card.gitSha !== commit) {
    die(`scorecard gitSha ${card.gitSha} != manifest commit ${commit} — stale certification`);
  }
  for (const [component, field] of Object.entries(CERTIFIED_COMPONENTS)) {
    const img = images[component];
    if (!img) {
      die(`certification requires component "${component}" in the manifest images`);
    }
    if (typeof card[field] !== "string" || !DIGEST_RE.test(card[field])) {
      die(`scorecard ${field} is not a valid sha256 image digest: ${JSON.stringify(card[field])}`);
    }
    if (card[field] !== img.digest) {
      die(
        `scorecard ${field} ${card[field]} != manifest ${component} digest ${img.digest} — the certified image is not the image being released`
      );
    }
  }
  const provider = card.provider || {};
  if (typeof provider.name !== "string" || provider.name.trim() === "") {
    die("scorecard provider.name missing/empty");
  }
  if (typeof provider.model !== "string" || provider.model.trim() === "") {
    die("scorecard provider.model missing/empty");
  }
  return {
    // sha256 of the SEALED scorecard file, byte-exact — deploy gates re-hash
    // the downloaded scorecard against this before any cluster mutation.
    scorecardSha256: createHash("sha256").update(scorecardBytes).digest("hex"),
    evidenceManifestSha256: createHash("sha256").update(evidenceManifestBytes).digest("hex"),
    provider: {
      name: provider.name,
      model: provider.model,
      ...(typeof provider.modelVersion === "string" && provider.modelVersion
        ? { modelVersion: provider.modelVersion }
        : {}),
    },
    executionMode: card.executionMode,
    workflowRunId: String(runId),
    aiSvcImageDigest: card.aiSvcImageDigest,
    tutorSvcImageDigest: card.tutorSvcImageDigest,
  };
}

// Build the manifest.mobileRelease block from mobile-release-evidence.json.
// Every check is fatal: an embedded mobile binding that does not match this
// exact commit, the store contract and the production profile would let the
// promotion gate "verify" a lie.
function buildMobileRelease({ mobileEvidencePath, commit }) {
  let evidenceBytes;
  try {
    evidenceBytes = readFileSync(mobileEvidencePath);
  } catch (err) {
    die(`cannot read --mobile-evidence ${mobileEvidencePath}: ${err.message}`);
  }
  let ev;
  try {
    ev = JSON.parse(evidenceBytes.toString("utf8"));
  } catch (err) {
    die(`--mobile-evidence ${mobileEvidencePath} is not valid JSON: ${err.message}`);
  }
  let contract;
  try {
    contract = loadStoreContract();
  } catch (err) {
    die(`cannot load packages/mobile-store-contract: ${err.message}`);
  }

  if (ev.result !== "PASS") {
    die(`mobile evidence result is "${ev.result}" — only a PASS evidence file may enter a release manifest`);
  }
  if (ev.submitMode !== "exact-id" || ev.usedLatestFlag === true) {
    die(
      `mobile evidence submitMode is "${ev.submitMode}" (usedLatestFlag=${ev.usedLatestFlag}) — submissions must be exact-build-id, never --latest`
    );
  }
  if (ev.gitSha !== commit) {
    die(`mobile evidence gitSha ${ev.gitSha} != manifest commit ${commit} — stale/foreign mobile release`);
  }
  if (ev.profile !== "production") {
    die(`mobile evidence profile is "${ev.profile}" — only production-profile builds are store releases`);
  }
  if (ev.iosBundleId !== contract.iosBundleId) {
    die(`mobile evidence iosBundleId ${ev.iosBundleId} != contract ${contract.iosBundleId}`);
  }
  if (ev.androidPackage !== contract.androidPackage) {
    die(`mobile evidence androidPackage ${ev.androidPackage} != contract ${contract.androidPackage}`);
  }
  const buildFor = (platform) => {
    const b = Array.isArray(ev.builds) ? ev.builds.find((x) => x.platform === platform) : null;
    if (!b || typeof b.buildId !== "string" || b.buildId === "") {
      die(`mobile evidence has no ${platform} buildId — a store release requires both platforms`);
    }
    return b;
  };
  const ios = buildFor("ios");
  const android = buildFor("android");
  for (const [name, value] of [
    ["iosSubmissionId", ev.iosSubmissionId],
    ["androidSubmissionId", ev.androidSubmissionId],
  ]) {
    if (typeof value !== "string" || value === "") {
      die(`mobile evidence ${name} missing/empty — the build was never submitted to the store`);
    }
  }
  return {
    evidenceSha256: createHash("sha256").update(evidenceBytes).digest("hex"),
    gitSha: ev.gitSha,
    iosBuildId: ios.buildId,
    androidBuildId: android.buildId,
    iosBundleId: ev.iosBundleId,
    androidPackage: ev.androidPackage,
    iosSubmissionId: ev.iosSubmissionId,
    androidSubmissionId: ev.androidSubmissionId,
    profile: ev.profile,
    track: ev.track ?? null,
    submitMode: ev.submitMode,
    evidenceGeneratedAt: ev.generatedAt ?? null,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  const commit = args.commit || process.env.COMMIT || process.env.GITHUB_SHA;
  const ref = args.ref || process.env.REF || process.env.GITHUB_REF;
  const runId = args["run-id"] || process.env.RUN_ID || process.env.GITHUB_RUN_ID;
  const digestsPath = args.digests || process.env.DIGESTS;
  const componentsPath =
    args["components-json"] || join(REPO_ROOT, "ci", "components.json");
  const outPath = args.out || join(REPO_ROOT, "release", "release-manifest.json");
  const scorecardPath = args.scorecard || process.env.AGENT_CERT_SCORECARD;
  const evidenceManifestPath =
    args["evidence-manifest"] || process.env.AGENT_CERT_EVIDENCE_MANIFEST;
  const certificationRunId =
    args["certification-run-id"] || process.env.AGENT_CERT_RUN_ID || runId;

  if (!commit || typeof commit !== "string") {
    die("missing --commit (or COMMIT/GITHUB_SHA): the full commit sha is required");
  }
  if (!/^[0-9a-f]{40}$/.test(commit) && !/^[0-9a-f]{64}$/.test(commit)) {
    die(`--commit must be a full git sha (40 or 64 hex chars), got "${commit}"`);
  }
  if (!ref || typeof ref !== "string") {
    die("missing --ref (or REF/GITHUB_REF)");
  }
  if (!runId) {
    die("missing --run-id (or RUN_ID/GITHUB_RUN_ID)");
  }
  if (!digestsPath || typeof digestsPath !== "string") {
    die("missing --digests <path> (JSON map file OR directory of per-component json)");
  }
  if (!scorecardPath || typeof scorecardPath !== "string") {
    die(
      "missing --scorecard <path> — the SEALED agent-certification scorecard is mandatory: a release manifest without post-image certification is not deployable"
    );
  }
  if (!evidenceManifestPath || typeof evidenceManifestPath !== "string") {
    die("missing --evidence-manifest <path> — the sealed evidence manifest is mandatory");
  }

  const components = readJson(componentsPath);
  if (!Array.isArray(components.components)) {
    die(`${componentsPath} has no "components" array`);
  }
  const registry = args.registry || components.registry || "ghcr.io";
  const imagePrefix = components.imagePrefix;
  if (!imagePrefix) {
    die(`${componentsPath} has no "imagePrefix"`);
  }

  const digests = loadDigests(digestsPath);
  const tag = `sha-${commit}`;

  const images = {};
  const opsImages = {};
  const missingRequired = [];

  for (const c of components.components) {
    if (c.kind === OPS_IMAGE_KIND) {
      const digest = digests[c.name];
      if (!digest) {
        if (c.required === true) missingRequired.push(c.name);
        continue;
      }
      if (!c.image) {
        die(`component "${c.name}" is an ops-image but has no "image"`);
      }
      opsImages[c.name] = {
        repository: `${imagePrefix}/${c.image}`,
        tag,
        digest,
        kind: c.kind,
        ...(typeof c.cronjobManifest === "string" ? { manifestTemplate: c.cronjobManifest } : {}),
      };
      continue;
    }
    if (!DEPLOYABLE_KINDS.has(c.kind)) {
      // mobile / non-image kinds are never in the release manifest.
      continue;
    }
    const digest = digests[c.name];
    if (!digest) {
      if (c.required === true) {
        missingRequired.push(c.name);
      }
      // optional component with no digest: simply omit it.
      continue;
    }
    if (!c.image) {
      die(`component "${c.name}" is deployable (kind=${c.kind}) but has no "image"`);
    }
    images[c.name] = {
      repository: `${imagePrefix}/${c.image}`,
      tag,
      digest,
      kind: c.kind,
    };
  }

  if (missingRequired.length > 0) {
    die(
      `release is missing digests for REQUIRED component(s): ${missingRequired.join(
        ", "
      )}. Refusing to emit an incomplete release manifest.`
    );
  }

  if (Object.keys(images).length === 0) {
    die("no deployable images resolved — refusing to emit an empty release manifest");
  }

  const agentCertification = buildAgentCertification({
    scorecardPath,
    evidenceManifestPath,
    runId: certificationRunId,
    commit,
    images,
  });

  const mobileEvidencePath = args["mobile-evidence"] || process.env.MOBILE_RELEASE_EVIDENCE;
  const mobileRelease =
    mobileEvidencePath && typeof mobileEvidencePath === "string"
      ? buildMobileRelease({ mobileEvidencePath, commit })
      : undefined;

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    commit,
    ref,
    runId: String(runId),
    registry,
    builtAt: new Date().toISOString(),
    images,
    ...(Object.keys(opsImages).length > 0 ? { opsImages } : {}),
    agentCertification,
    ...(mobileRelease ? { mobileRelease } : {}),
  };

  const outAbs = resolve(outPath);
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  process.stdout.write(
    `Wrote release manifest: ${outAbs}\n` +
      `  commit=${commit}\n  tag=${tag}\n  images=${Object.keys(images).length}\n` +
      `  opsImages=${Object.keys(opsImages).join(", ") || "<none>"}\n` +
      `  certification: scorecardSha256=${agentCertification.scorecardSha256} ` +
      `provider=${agentCertification.provider.name}/${agentCertification.provider.model} ` +
      `run=${agentCertification.workflowRunId}\n` +
      (mobileRelease
        ? `  mobileRelease: ios=${mobileRelease.iosBuildId} android=${mobileRelease.androidBuildId} ` +
          `submissions=${mobileRelease.iosSubmissionId}/${mobileRelease.androidSubmissionId} ` +
          `evidenceSha256=${mobileRelease.evidenceSha256}\n`
        : "  mobileRelease: <none embedded> (production promotion requires it unless require_mobile=false)\n")
  );
}

main();
