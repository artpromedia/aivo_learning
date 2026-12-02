#!/usr/bin/env node
/**
 * Guard: every enterprise feature flag the WEB SERVER reads must be mounted
 * into the ConfigMap the web pods actually envFrom.
 *
 * Why this exists (P0 — deployment reachability, found in the production
 * readiness sweep at 57a8e6a):
 *
 *   apps/web resolves enterprise flags with @aivo/feature-flags
 *   (resolveEnterpriseFlags / districtEnterpriseModeEnabled), which reads
 *   `process.env` INSIDE THE WEB POD. The web frontends deploy from
 *   infra/k8s/web via reusable-deploy.yml — NOT the aivo-service Helm chart —
 *   so `web-learner` only ever sees the ConfigMaps it envFroms:
 *   aivo-common-env, aivo-svc-urls and aivo-web-flags.
 *
 *   `aivo-enterprise-flags` (infra/k8s/base/enterprise/feature-flags-configmap.yaml)
 *   is mounted by the Helm-deployed BACKEND services and is never visible to a
 *   web pod. A flag that lives only there silently resolves to its code
 *   default (false) in production. Two shipped, enabled features were dark in
 *   production because of exactly this:
 *     • AIVO_FEATURE_ADAPTIVE_BASELINE_V2   → onboarding never advertised the
 *       server-authoritative adaptive baseline.
 *     • AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE → /admin/district rendered its
 *       "not enabled for this deployment" wall.
 *
 * Static source scanners and unit tests could not see this: the code, the
 * tests and the enterprise ConfigMap were all correct in isolation. Only the
 * pod's rendered environment was wrong. This guard closes that gap in CI.
 *
 * Usage:
 *   node scripts/ci/check-web-feature-flags.mjs        # verify (exit 1 on drift)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./listed-files.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const FLAG_SRC = path.join(repoRoot, "packages", "feature-flags", "src", "enterprise-flags.ts");
const WEB_SRC = path.join(repoRoot, "apps", "web", "src");
const WEB_FLAGS_MAP = path.join(
  repoRoot,
  "infra",
  "k8s",
  "web",
  "base",
  "feature-flags-configmap.yaml",
);
const ENTERPRISE_FLAGS_MAP = path.join(
  repoRoot,
  "infra",
  "k8s",
  "base",
  "enterprise",
  "feature-flags-configmap.yaml",
);

const problems = [];
function fail(msg) {
  problems.push(msg);
}

/** flagKey -> ENV_VAR, parsed from the single source of truth. */
function parseFlagEnvVars() {
  const src = fs.readFileSync(FLAG_SRC, "utf8");
  const block = src.match(/export const ENTERPRISE_FLAG_ENV_VARS = \{([\s\S]*?)\n\} as const;/);
  if (!block) {
    console.error(`FAIL: could not parse ENTERPRISE_FLAG_ENV_VARS from ${FLAG_SRC}`);
    process.exit(1);
  }
  const map = new Map();
  for (const m of block[1].matchAll(/^\s*([A-Za-z0-9_]+):\s*"([A-Z0-9_]+)"/gm)) {
    map.set(m[1], m[2]);
  }
  return map;
}

/**
 * Every .ts/.tsx file under apps/web/src. The root must exist; a directory
 * below it came from a listing and may have been removed since
 * (listed-files.mjs).
 */
function walk(dir, out = [], list = fs.readdirSync) {
  for (const entry of list(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      walk(p, out, readListedDir);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

/** Parse a flat `data:` block of a single-document ConfigMap into KEY -> value. */
function parseConfigMapData(file) {
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l === "data:");
  if (start === -1) {
    console.error(`FAIL: no top-level 'data:' block in ${file}`);
    process.exit(1);
  }
  const data = new Map();
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") continue;
    // A non-indented, non-comment line ends the block.
    if (!/^\s/.test(line)) break;
    const m = line.match(/^\s{2}([A-Za-z0-9_.-]+):\s*"?([^"#]*?)"?\s*(?:#.*)?$/);
    if (m) data.set(m[1], m[2]);
  }
  return data;
}

const flagEnvVars = parseFlagEnvVars();
const webFiles = walk(WEB_SRC);

// Tests deliberately drive flags through injected sources rather than the pod
// environment, so they must not force a production ConfigMap entry.
const isTestFile = (f) =>
  f.includes(`${path.sep}__tests__${path.sep}`) || /\.(test|spec)\.tsx?$/.test(f);

/**
 * Which enterprise flags does apps/web read? Two shapes, both counted:
 *   1. `flags.<key>` on a resolveEnterpriseFlags() result.
 *   2. a direct `process.env.AIVO_FEATURE_*` / env-var string reference
 *      (e.g. districtEnterpriseModeEnabled's var, referenced by name).
 */
const required = new Map(); // ENV_VAR -> Set<sourceFile>
for (const file of webFiles) {
  if (isTestFile(file)) continue;
  const text = readListedFile(file);
  if (text === null) continue; // listed, then removed: nothing to scan
  const rel = path.relative(repoRoot, file);
  for (const [key, envVar] of flagEnvVars) {
    const readsAsFlagKey = new RegExp(`\\bflags\\.${key}\\b`).test(text);
    const readsAsEnvVar = text.includes(envVar);
    if (readsAsFlagKey || readsAsEnvVar) {
      if (!required.has(envVar)) required.set(envVar, new Set());
      required.get(envVar).add(rel);
    }
  }
}

const webData = parseConfigMapData(WEB_FLAGS_MAP);
const entData = parseConfigMapData(ENTERPRISE_FLAGS_MAP);

for (const [envVar, files] of [...required].sort()) {
  if (!webData.has(envVar)) {
    const where = [...files].sort().slice(0, 3).join(", ");
    fail(
      `${envVar} is read by the web server (${where}) but is NOT in aivo-web-flags ` +
        `(${path.relative(repoRoot, WEB_FLAGS_MAP)}).\n` +
        `        web pods envFrom aivo-web-flags only — a flag missing there resolves to its\n` +
        `        code default (false) in production, silently disabling the feature.`,
    );
    continue;
  }
  // When both maps declare it, the values must agree — otherwise the platform
  // decision recorded in aivo-enterprise-flags and the behaviour web actually
  // gets diverge, which is the same class of silent drift.
  if (entData.has(envVar) && entData.get(envVar) !== webData.get(envVar)) {
    fail(
      `${envVar} disagrees between ConfigMaps: aivo-web-flags="${webData.get(envVar)}" vs ` +
        `aivo-enterprise-flags="${entData.get(envVar)}". Keep them in lockstep.`,
    );
  }
}

if (problems.length > 0) {
  console.error("FAIL: web feature-flag ConfigMap drift\n");
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    `\n  Fix: add the flag to the data: block of ${path.relative(repoRoot, WEB_FLAGS_MAP)}.`,
  );
  process.exit(1);
}

console.log(
  `OK: ${required.size} enterprise flag(s) read by apps/web are all mounted into aivo-web-flags.`,
);
for (const [envVar] of [...required].sort()) {
  console.log(`  - ${envVar}="${webData.get(envVar)}"`);
}
