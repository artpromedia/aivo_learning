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
//
// Fails non-zero (loudly) if any REQUIRED component (required:true, kind !=
// mobile) is missing a valid sha256 digest. Pure Node, no external deps.
// =============================================================================

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA_VERSION = 1;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const DEPLOYABLE_KINDS = new Set(["node-service", "python-service", "webapp"]);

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

function main() {
  const args = parseArgs(process.argv.slice(2));

  const commit = args.commit || process.env.COMMIT || process.env.GITHUB_SHA;
  const ref = args.ref || process.env.REF || process.env.GITHUB_REF;
  const runId = args["run-id"] || process.env.RUN_ID || process.env.GITHUB_RUN_ID;
  const digestsPath = args.digests || process.env.DIGESTS;
  const componentsPath =
    args["components-json"] || join(REPO_ROOT, "ci", "components.json");
  const outPath = args.out || join(REPO_ROOT, "release", "release-manifest.json");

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
  const missingRequired = [];

  for (const c of components.components) {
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

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    commit,
    ref,
    runId: String(runId),
    registry,
    builtAt: new Date().toISOString(),
    images,
  };

  // Bind the live agent-certification evidence into the manifest when a sealed
  // scorecard is present. This pins the release to the exact git sha,
  // ai-svc/tutor-svc image digests, provider/model(s), corpus hash and raw
  // evidence digest that certification produced. The scorecard's own gitSha
  // and image digests MUST match this manifest, else the evidence is for a
  // different build and we refuse to emit.
  const scorecardPath = join(REPO_ROOT, "docs", "quality", "agent-eval-scorecard.json");
  let scorecard = null;
  try {
    scorecard = JSON.parse(readFileSync(scorecardPath, "utf8"));
  } catch {
    scorecard = null;
  }
  const requireCert =
    args["require-certification"] === true ||
    String(process.env.REQUIRE_CERTIFICATION || "").toLowerCase() === "true";
  if (requireCert && !scorecard?.evidence) {
    die(
      "--require-certification is set but no sealed agent-eval scorecard " +
        "(docs/quality/agent-eval-scorecard.json) was found — a release manifest " +
        "must carry live certification evidence. Run the live cert (REQUIRE_LIVE_CERT=1).",
    );
  }
  if (scorecard?.evidence) {
    const ev = scorecard.evidence;
    if (ev.gitSha && ev.gitSha !== commit) {
      die(
        `agent-eval scorecard gitSha (${ev.gitSha}) does not match this manifest commit (${commit}) — ` +
          `the certification evidence is for a different build.`,
      );
    }
    const aiImg = images["ai-svc"]?.digest;
    const tutorImg = images["tutor-svc"]?.digest;
    if (aiImg && ev.aiSvcImageDigest && ev.aiSvcImageDigest !== aiImg) {
      die(`scorecard ai-svc digest (${ev.aiSvcImageDigest}) != manifest ai-svc digest (${aiImg}).`);
    }
    if (tutorImg && ev.tutorSvcImageDigest && ev.tutorSvcImageDigest !== tutorImg) {
      die(`scorecard tutor-svc digest (${ev.tutorSvcImageDigest}) != manifest tutor-svc digest (${tutorImg}).`);
    }
    manifest.certification = {
      gitSha: ev.gitSha ?? commit,
      aiSvcImageDigest: ev.aiSvcImageDigest ?? aiImg ?? null,
      tutorSvcImageDigest: ev.tutorSvcImageDigest ?? tutorImg ?? null,
      provider: ev.provider ?? null,
      models: ev.models ?? [],
      corpusHash: ev.corpusHash ?? null,
      evidenceDigest: ev.evidenceDigest ?? null,
    };
  }

  const outAbs = resolve(outPath);
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  process.stdout.write(
    `Wrote release manifest: ${outAbs}\n` +
      `  commit=${commit}\n  tag=${tag}\n  images=${Object.keys(images).length}\n`
  );
}

main();
