#!/usr/bin/env node
/**
 * Rendered-environment gate: resolve what a web pod will ACTUALLY see.
 *
 * The adaptive-baseline flag outage was invisible to every source-level check
 * because each file was individually correct — only the POD'S RESOLVED
 * ENVIRONMENT was wrong (web-learner envFroms aivo-web-flags; the flag lived
 * in a ConfigMap no web pod mounts). This gate performs that resolution the
 * way the kubelet will: it walks web-learner's envFrom/env refs against the
 * ConfigMaps that ship in the SAME kustomization and asserts the environment
 * the container boots with carries what the code reads.
 *
 * The staging/production overlays add namespace, labels and image digests
 * only — they neither add nor remove env sources — so base-level resolution
 * is the operative one. If an overlay ever grows env patches, extend this to
 * render through kustomize; until then this stays dependency-free in CI.
 *
 * Usage: node scripts/ci/verify-rendered-web-env.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = path.join(repoRoot, "infra", "k8s", "web", "base");

/** Env the web-learner container MUST resolve (var -> expected value or null=any). */
const REQUIRED_ENV = {
  AIVO_AUTH_ENTRY_V2: null,
  AIVO_FEATURE_ADAPTIVE_BASELINE_V2: "true",
  AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE: "true",
  AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE: "false",
  ASSESSMENT_SVC_URL: null,
  // Clerk session bridge (ADR 0022): AUTH_PROVIDER must RESOLVE in the pod
  // (aivo-web-flags) — an absent var silently parses as "legacy" and turns the
  // bridge off; the VALUE is env-specific (base "legacy", staging overlay
  // "dual"), so presence is what this gate pins, not a value.
  AUTH_PROVIDER: null,
  BRAIN_SVC_URL: null,
  FAMILY_SVC_URL: null,
  // Without IDENTITY_SVC_URL (aivo-svc-urls) POST /api/auth/clerk/session is a
  // deterministic identity_unconfigured 502 for every Clerk sign-in.
  IDENTITY_SVC_URL: null,
  LEARNING_SVC_URL: null,
};

// Minimal YAML reading for the flat shapes these manifests use. Multi-doc
// files and nested lists in Deployments are handled with targeted parsing —
// not a general YAML parser, and validated by the assertions below (a parse
// failure surfaces as a missing var, never a false pass).
function readYaml(file) {
  return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
}

function parseConfigMapData(text) {
  const m = text.match(/\nmetadata:\n(?:.*\n)*?\s{2}name:\s*(\S+)/);
  const name = m ? m[1] : null;
  const data = {};
  const dataIdx = text.indexOf("\ndata:");
  if (dataIdx !== -1) {
    for (const line of text.slice(dataIdx + 6).split("\n")) {
      if (line.trim() === "" || line.startsWith("  #")) continue;
      if (!/^\s{2}\S/.test(line)) break;
      const kv = line.match(/^\s{2}([A-Za-z0-9_.-]+):\s*"?([^"#]*?)"?\s*(?:#.*)?$/);
      if (kv) data[kv[1]] = kv[2];
    }
  }
  return { name, data };
}

const kustomization = readYaml(path.join(BASE, "kustomization.yaml"));
const resources = [...kustomization.matchAll(/^\s+-\s+(\S+\.yaml)\s*$/gm)].map((m) => m[1]);

const configMaps = new Map();
let deploymentText = null;
for (const rel of resources) {
  const text = readYaml(path.join(BASE, rel));
  if (/kind:\s*ConfigMap/.test(text)) {
    const { name, data } = parseConfigMapData(text);
    if (name) configMaps.set(name, data);
  }
  if (/kind:\s*Deployment/.test(text) && /name:\s*web-learner/.test(text)) {
    deploymentText = text;
  }
}

const problems = [];
if (!deploymentText) {
  problems.push("web-learner Deployment not found among base resources");
} else {
  // envFrom configMapRef names, in order, with their k8s `optional` flag.
  const refs = [...deploymentText.matchAll(
    /configMapRef:\s*\n\s+name:\s*(\S+)(?:\s*\n\s+optional:\s*(true|false))?/g,
  )].map((m) => ({ name: m[1], optional: m[2] === "true" }));
  const effective = {};
  for (const ref of refs) {
    const data = configMaps.get(ref.name);
    if (!data) {
      // aivo-common-env is a Secret; unknown REQUIRED ConfigMap refs outside
      // this kustomization would not exist at pod start — flag them. An
      // `optional: true` ref is the k8s-native declaration that absence is
      // tolerated (the pod starts either way), used for pipeline-provisioned
      // config like aivo-app-links-env (see reusable-deploy.yml) whose
      // enforcement point is the staging journey gate, not pod start — so it
      // is exempt here and contributes nothing to the effective env below.
      if (configMaps.size > 0 && ref.name !== "aivo-common-env" && !ref.optional) {
        problems.push(`web-learner envFroms ConfigMap "${ref.name}" which is NOT in this kustomization`);
      }
      continue;
    }
    Object.assign(effective, data);
  }
  for (const [name, expected] of Object.entries(REQUIRED_ENV)) {
    if (!(name in effective)) {
      problems.push(
        `web-learner's resolved environment is missing ${name} — the code reads it, no mounted ConfigMap provides it`,
      );
    } else if (expected !== null && effective[name] !== expected) {
      problems.push(`web-learner resolves ${name}="${effective[name]}", expected "${expected}"`);
    }
  }
  if (problems.length === 0) {
    console.log(
      `OK: web-learner resolves ${Object.keys(effective).length} env var(s) from ` +
        `${refs.filter((r) => configMaps.has(r.name)).length} mounted ConfigMap(s); all ${Object.keys(REQUIRED_ENV).length} required vars present.`,
    );
    for (const [name, expected] of Object.entries(REQUIRED_ENV)) {
      console.log(`  - ${name}=${effective[name]}${expected === null ? "" : " (pinned)"}`);
    }
  }
}

if (problems.length > 0) {
  console.error("FAIL: rendered web environment is wrong\n");
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
