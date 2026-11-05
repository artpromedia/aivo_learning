#!/usr/bin/env node
/**
 * Release gate: the RENDERED admin-svc Deployment must carry the enterprise
 * feature-flags ConfigMap, non-optionally, in BOTH production and staging —
 * and the flag those pods will resolve must be valid and effective.
 *
 * Why (2026-08 district dashboard outage): admin-svc deploys through the
 * aivo-service Helm chart, whose shared values mounted only aivo-common-env
 * + aivo-svc-urls. AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE therefore never
 * reached production admin-svc pods, the district routes were never
 * registered, and every admin-svc-backed widget on /admin died as a silent
 * 404 while /health stayed green. Code, tests, and the enterprise ConfigMap
 * were all individually correct — only the RENDERED deployment was wrong,
 * so only a rendered-manifest gate can hold the fix in place.
 *
 * Asserts, for values-<env>.yaml + values-<env>-admin-svc.yaml:
 *   1. helm template succeeds (same invocation shape as
 *      scripts/deploy/deploy-from-manifest.sh);
 *   2. envFrom carries configMapRef aivo-enterprise-flags with
 *      optional: false — plus aivo-svc-urls and the release's own credential
 *      Secret admin-svc-external (SEC-2: rendered from the release's
 *      ExternalSecret; it replaced the fleet-wide aivo-common-env Secret),
 *      also non-optional (Helm lists REPLACE, so the per-service file must
 *      carry the full set);
 *   3. the readinessProbe targets /ready (the district-capability gate);
 *   4. the aivo-enterprise-flags ConfigMap sets a VALID, truthy
 *      AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE (the effective flag those
 *      pods resolve — an invalid value fails this gate the same way the
 *      pod's readiness would fail closed);
 *   5. production and staging overlays do not DRIFT: the rendered envFrom
 *      set, optionality, and probe paths must be structurally identical —
 *      an overlay that quietly diverges is how "works in staging" ships a
 *      production outage.
 *
 * The analyzer/comparators are exported for unit tests
 * (scripts/ci/__tests__/check-admin-svc-helm-render.test.mjs).
 *
 * Usage: node scripts/ci/check-admin-svc-helm-render.mjs
 * Requires: helm on PATH (GitHub ubuntu runners ship it).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const chart = path.join(repoRoot, "infra", "helm", "aivo-service");
const flagsMap = path.join(
  repoRoot,
  "infra",
  "k8s",
  "base",
  "enterprise",
  "feature-flags-configmap.yaml",
);

const problems = [];
const fail = (msg) => problems.push(msg);

/** Pull the container's envFrom entries + probe paths out of a render. */
export function analyzeRender(rendered) {
  const lines = rendered.split("\n");
  const envFrom = [];
  let readinessPath = null;
  let livenessPath = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const refMatch = line.match(/^\s*-\s+(configMapRef|secretRef):\s*$/);
    if (refMatch) {
      let name = null;
      let optional = null;
      for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
        const nameMatch = lines[j].match(/^\s*name:\s*(\S+)\s*$/);
        const optMatch = lines[j].match(/^\s*optional:\s*(\S+)\s*$/);
        if (nameMatch) name = nameMatch[1];
        if (optMatch) optional = optMatch[1] === "true";
        if (/^\s*-\s/.test(lines[j]) && j > i + 1) break;
      }
      if (name) envFrom.push({ kind: refMatch[1], name, optional });
    }
    if (/^\s*readinessProbe:\s*$/.test(line)) {
      for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
        const pathMatch = lines[j].match(/^\s*path:\s*(\S+)\s*$/);
        if (pathMatch) {
          readinessPath = pathMatch[1];
          break;
        }
      }
    }
    if (/^\s*livenessProbe:\s*$/.test(line)) {
      for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
        const pathMatch = lines[j].match(/^\s*path:\s*(\S+)\s*$/);
        if (pathMatch) {
          livenessPath = pathMatch[1];
          break;
        }
      }
    }
  }
  return { envFrom, readinessPath, livenessPath };
}

/**
 * Overlay-drift comparison (assert 5): production and staging must agree on
 * the STRUCTURE that decides whether a pod boots configured — the envFrom
 * set (kind, name, optionality) and both probe paths. Values that
 * legitimately differ per environment (replicas, resources, hostnames) are
 * outside this comparison on purpose.
 */
export function compareOverlays(byEnv) {
  const drift = [];
  const a = byEnv.production;
  const b = byEnv.staging;
  if (!a || !b) return drift; // render failures are reported separately
  const key = (e) => `${e.kind}:${e.name}:optional=${e.optional}`;
  const setA = new Set(a.envFrom.map(key));
  const setB = new Set(b.envFrom.map(key));
  for (const entry of setA) {
    if (!setB.has(entry)) drift.push(`envFrom ${entry} present in production but not staging`);
  }
  for (const entry of setB) {
    if (!setA.has(entry)) drift.push(`envFrom ${entry} present in staging but not production`);
  }
  if (a.readinessPath !== b.readinessPath) {
    drift.push(`readinessProbe path drift: production=${a.readinessPath} staging=${b.readinessPath}`);
  }
  if (a.livenessPath !== b.livenessPath) {
    drift.push(`livenessProbe path drift: production=${a.livenessPath} staging=${b.livenessPath}`);
  }
  return drift;
}

export const REQUIRED_REFS = [
  // SEC-2: the release's own non-optional credential Secret (chart
  // templates/externalsecret.yaml target) — it replaced aivo-common-env, which
  // carried every service's secrets; check-secret-scoping.mjs judges its keys.
  { name: "admin-svc-external", kind: "secretRef" },
  { name: "aivo-svc-urls", kind: "configMapRef" },
  { name: "aivo-enterprise-flags", kind: "configMapRef" },
];

function main() {
try {
  execFileSync("helm", ["version", "--short"], { stdio: "pipe" });
} catch {
  console.error(
    "FAIL: helm is not available on PATH — this release gate cannot run. Install helm (the deploy pipeline depends on these renders).",
  );
  process.exit(1);
}



const analysesByEnv = {};
for (const env of ["production", "staging"]) {
  const shared = path.join(chart, `values-${env}.yaml`);
  const svc = path.join(chart, `values-${env}-admin-svc.yaml`);
  if (!fs.existsSync(svc)) {
    fail(`${env}: missing per-service values file ${path.relative(repoRoot, svc)}`);
    continue;
  }
  let rendered;
  try {
    rendered = execFileSync(
      "helm",
      [
        "template",
        "admin-svc",
        chart,
        "-f",
        shared,
        "-f",
        svc,
        "--set",
        "serviceName=admin-svc",
        "--set",
        "image.repository=ghcr.io/artpromedia/aivo-admin-svc",
        "--set",
        "image.digest=sha256:0000000000000000000000000000000000000000000000000000000000000000",
        "--show-only",
        "templates/deployment.yaml",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (err) {
    fail(`${env}: helm template failed: ${String(err.stderr || err.message).slice(0, 400)}`);
    continue;
  }

  const analysis = analyzeRender(rendered);
  analysesByEnv[env] = analysis;
  const { envFrom, readinessPath } = analysis;
  for (const required of REQUIRED_REFS) {
    const found = envFrom.find((e) => e.name === required.name && e.kind === required.kind);
    if (!found) {
      fail(
        `${env}: rendered admin-svc Deployment is missing ${required.kind} ${required.name} in envFrom ` +
          `(Helm lists REPLACE — the per-service values file must carry every required entry)`,
      );
      continue;
    }
    if (found.optional !== false) {
      fail(
        `${env}: envFrom ${required.kind} ${required.name} must be explicitly non-optional ` +
          `(optional: false) — a missing map must fail the rollout loudly, never boot a half-configured pod`,
      );
    }
  }
  if (readinessPath !== "/ready") {
    fail(
      `${env}: admin-svc readinessProbe must target /ready (got ${readinessPath ?? "<none>"}) — ` +
        `/health is dependency-free liveness and cannot gate the district capability`,
    );
  }
}

// (5) Overlay drift: production and staging renders must agree structurally.
for (const drift of compareOverlays(analysesByEnv)) {
  fail(`overlay drift: ${drift} — production and staging must not diverge on boot-critical structure`);
}

// (4) Effective flag in the referenced ConfigMap: valid AND enabled.
const mapText = fs.readFileSync(flagsMap, "utf8");
const valueMatch = mapText.match(
  /^\s{2}AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE:\s*"?([^"\n#]*?)"?\s*(?:#.*)?$/m,
);
if (!valueMatch) {
  fail(
    `aivo-enterprise-flags does not declare AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE — the admin-svc ` +
      `readiness gate requires the mounted map to carry it explicitly in production/staging`,
  );
} else {
  const normalized = valueMatch[1].trim().toLowerCase();
  const truthy = ["1", "true", "yes", "on"].includes(normalized);
  const falsy = ["0", "false", "no", "off", ""].includes(normalized);
  if (!truthy && !falsy) {
    fail(
      `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE has invalid value "${valueMatch[1]}" in ` +
        `${path.relative(repoRoot, flagsMap)} — pods would fail readiness closed; fix it here first`,
    );
  } else if (!truthy) {
    // Districts are GA: shipping the authoritative map with the capability
    // killed is a deliberate platform decision that must not pass CI
    // silently. Flip this assertion only alongside that recorded decision.
    fail(
      `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE is "${valueMatch[1]}" (disabled) in ` +
        `${path.relative(repoRoot, flagsMap)} — the district console is GA; disabling it platform-wide ` +
        `is an incident-level decision, not a default this gate lets drift through`,
    );
  }
}

if (problems.length > 0) {
  console.error("FAIL: admin-svc Helm render gate\n");
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  "OK: rendered admin-svc Deployment (production + staging) mounts aivo-enterprise-flags non-optionally, " +
    "probes /ready, carries no overlay drift, and the effective district flag is valid + enabled.",
);
}

// Import-safe for unit tests; executable as the CI gate.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
