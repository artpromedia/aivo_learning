#!/usr/bin/env node
/**
 * check-network-policy-edges.mjs  (pnpm ci:network-policy-edges)
 *
 * SEC-2: every Helm service runs a default-deny NetworkPolicy whose
 * in-namespace callers (allowFrom.workloads) and callees (allowTo.workloads)
 * were derived from the service URL variables the code reads. Kubelet probes
 * bypass NetworkPolicy, so a missing edge is a SILENT outage: the rollout
 * stays green while the call is dropped. This gate re-derives the edges from
 * source on every run and compares them with the RENDERED policies.
 *
 * An edge caller → callee exists when the caller's code reads the callee's URL
 * variable: <NAME>_SVC_URL from the aivo-svc-urls ConfigMap
 * (infra/k8s/web/base/svc-urls-configmap.yaml) or one of URL_ALIASES below.
 * Helm services are traced with the secret-scoping tracer (own source + the
 * workspace-package symbols they use); the web apps (ci/components.json
 * kustomize-web sources) are scanned for the variable names.
 *
 * Rules (each fails the gate):
 *   NETPOL-EGRESS-MISSING   a policy-enabled caller has no egress to a callee
 *                           whose URL its code reads.
 *   NETPOL-INGRESS-MISSING  a policy-enabled callee does not admit a caller
 *                           whose code reads its URL.
 *   NETPOL-EDGE-UNUSED      a policy admits / allows an in-namespace workload
 *                           no code path names (least privilege; delete it or
 *                           add the code that needs it).
 *   SCOPE-RENDER-FAILED / RENDER-TOOL-MISSING  as in check-secret-scoping.
 * Only peers that are a bare podSelector on app.kubernetes.io/name are
 * judged; namespace, label-role and ipBlock peers are environment facts.
 *
 * Usage: node scripts/ci/check-network-policy-edges.mjs [--self-test]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseYamlDocuments } from "./check-network-policy-render.mjs";
import {
  ENVIRONMENTS,
  ROOT,
  loadComponents,
  renderHelmService,
  toolAvailable,
  traceHelmServices,
} from "./check-secret-scoping.mjs";

const SCRIPT_NAME = "check-network-policy-edges";
const NAME_LABEL = "app.kubernetes.io/name";

/** URL variables that name a fleet workload without the <NAME>_SVC_URL shape. */
export const URL_ALIASES = Object.freeze({
  ALERTS_PROXY_URL: "alerts-proxy-svc", // packages/ops-alerts default http://alerts-proxy-svc:3000
  COMMS_SERVICE_URL: "comms-svc", // identity-svc legacy name
  MATH_RECOGNIZER_URL: "math-recognizer-svc", // learning-svc
  AIVO_MODEL_GATEWAY_URL: "model-serving-svc", // ai-svc self_hosted_route.py
  WEB_INTERNAL_URL: "web-learner", // admin-svc
  WEB_V2_INTERNAL_URL: "web-learner", // admin-svc
  WEB_SVC_URL: "web-learner", // brain-svc
});

/**
 * URL variable → workload: the <SERVICE>_URL convention for every helm
 * component (e.g. IEP_SVC_URL, read by integration-svc and the web although
 * the ConfigMap does not set it yet — the edge must exist before an operator
 * configures it), the aivo-svc-urls ConfigMap, and URL_ALIASES.
 */
export function urlVariables(root = ROOT) {
  const map = new Map();
  for (const c of loadComponents(root).components) {
    if (c.deploy === "helm") map.set(`${c.name.toUpperCase().replace(/-/g, "_")}_URL`, c.name);
  }
  for (const [k, v] of Object.entries(URL_ALIASES)) map.set(k, v);
  const cm = path.join(root, "infra", "k8s", "web", "base", "svc-urls-configmap.yaml");
  for (const m of fs.readFileSync(cm, "utf8").matchAll(/^\s+([A-Z0-9_]+):\s*"https?:\/\/([a-z0-9-]+)[.:/"]/gm)) {
    map.set(m[1], m[2]);
  }
  return map;
}

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", "dist", "build", "__tests__", "e2e", "tests", "test", "coverage"].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(f);
    else if (/\.(ts|tsx|js|mjs)$/.test(e.name) && !/\.(test|spec)\.|\.d\.ts$/.test(e.name)) yield f;
  }
}

/** caller → Set<callee> for every helm service and web app. */
export function deriveEdges({ root = ROOT, traces, urlVars = urlVariables(root) }) {
  const edges = new Map();
  for (const [name, tr] of traces) {
    const out = new Set();
    for (const k of tr.refs.keys()) if (urlVars.has(k) && urlVars.get(k) !== name) out.add(urlVars.get(k));
    edges.set(name, out);
  }
  for (const c of loadComponents(root).components) {
    if (c.deploy !== "kustomize-web" || !c.source) continue;
    const out = new Set();
    for (const f of walk(path.join(root, c.source))) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/\b([A-Z][A-Z0-9_]*_URL)\b/g)) {
        if (urlVars.has(m[1]) && urlVars.get(m[1]) !== c.name) out.add(urlVars.get(m[1]));
      }
    }
    edges.set(c.name, out);
  }
  return edges;
}

const bareName = (peer) =>
  peer && !peer.namespaceSelector && !peer.ipBlock && peer.podSelector?.matchLabels?.[NAME_LABEL] &&
  Object.keys(peer.podSelector.matchLabels).length === 1 && !peer.podSelector.matchExpressions
    ? peer.podSelector.matchLabels[NAME_LABEL]
    : null;

/** Workload names a rendered NetworkPolicy admits (ingress) and allows (egress). */
export function policyEdges(policy) {
  const from = new Set();
  const to = new Set();
  for (const rule of policy.spec?.ingress ?? []) for (const p of rule.from ?? []) if (bareName(p)) from.add(bareName(p));
  for (const rule of policy.spec?.egress ?? []) for (const p of rule.to ?? []) if (bareName(p)) to.add(bareName(p));
  return { from, to };
}

const finding = (env, subject, rule, message) => ({ severity: "P0", env, subject, rule, message });

/**
 * Judge one environment. `policies`: Map<service, {from:Set,to:Set}> for the
 * policy-enabled releases; `edges`: caller → Set<callee>.
 */
export function evaluateEdges({ env, policies, edges }) {
  const findings = [];
  const callersOf = new Map();
  for (const [caller, callees] of edges) {
    for (const callee of callees) {
      if (!callersOf.has(callee)) callersOf.set(callee, new Set());
      callersOf.get(callee).add(caller);
    }
  }
  for (const [svc, pol] of policies) {
    for (const callee of edges.get(svc) ?? []) {
      if (!pol.to.has(callee)) {
        findings.push(finding(env, svc, "NETPOL-EGRESS-MISSING", `${svc} reads ${callee}'s URL but its policy has no egress to it — add it to allowTo.workloads`));
      }
    }
    for (const caller of callersOf.get(svc) ?? []) {
      if (!pol.from.has(caller)) {
        findings.push(finding(env, svc, "NETPOL-INGRESS-MISSING", `${caller} reads ${svc}'s URL but ${svc}'s policy does not admit it — add it to allowFrom.workloads`));
      }
    }
    for (const w of pol.to) {
      if (!(edges.get(svc) ?? new Set()).has(w)) {
        findings.push(finding(env, svc, "NETPOL-EDGE-UNUSED", `${svc}'s policy allows egress to ${w}, which no code path of ${svc} names`));
      }
    }
    for (const w of pol.from) {
      if (!(callersOf.get(svc) ?? new Set()).has(w)) {
        findings.push(finding(env, svc, "NETPOL-EDGE-UNUSED", `${svc}'s policy admits ${w}, whose code never names ${svc}'s URL`));
      }
    }
  }
  return findings;
}

export function runEdgeGate({ root = ROOT, envs = Object.keys(ENVIRONMENTS), traces = null, extraValuesFor = () => [] } = {}) {
  if (!toolAvailable("helm")) {
    return [finding("*", "helm", "RENDER-TOOL-MISSING", "helm is not installed — the gate cannot prove anything and fails closed")];
  }
  const traced = traces ?? traceHelmServices(root).traces;
  const edges = deriveEdges({ root, traces: traced });
  const comp = loadComponents(root);
  const findings = [];
  for (const env of envs) {
    const namespace = comp.environments[env].namespace;
    const policies = new Map();
    for (const name of traced.keys()) {
      let docs;
      try {
        docs = parseYamlDocuments(renderHelmService({ env, service: name, namespace, extraValues: extraValuesFor(env, name) }));
      } catch (err) {
        findings.push(finding(env, name, "SCOPE-RENDER-FAILED", `helm template failed: ${String(err.stderr || err.message).slice(0, 400)}`));
        continue;
      }
      const policy = docs.find((d) => d?.kind === "NetworkPolicy" && d.metadata?.name === name);
      if (policy) policies.set(name, policyEdges(policy));
    }
    findings.push(...evaluateEdges({ env, policies, edges }));
  }
  return findings;
}

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "netpol-edges-selftest-"));
  const { traces } = traceHelmServices(ROOT);
  // Planted: brain-svc forgets its web-learner callee; i18n-svc admits a caller that never calls it.
  const plant = (env, svc) => {
    if (svc === "brain-svc") {
      const f = path.join(tmp, "brain.yaml");
      fs.writeFileSync(f, "networkPolicy:\n  allowTo:\n    workloads: [ai-svc, assessment-svc, audit-svc, curriculum-svc, identity-svc, learning-svc, mastery-svc, recommendation-svc]\n");
      return [f];
    }
    if (svc === "i18n-svc") {
      const f = path.join(tmp, "i18n.yaml");
      fs.writeFileSync(f, "networkPolicy:\n  allowFrom:\n    workloads: [status-page-svc, web-learner, tutor-svc]\n");
      return [f];
    }
    return [];
  };
  const subset = new Map([...traces]);
  const findings = runEdgeGate({ envs: ["production"], traces: subset, extraValuesFor: plant });
  fs.rmSync(tmp, { recursive: true, force: true });
  const want = [
    ["brain-svc", "NETPOL-EGRESS-MISSING"],
    ["i18n-svc", "NETPOL-EDGE-UNUSED"],
  ];
  const missing = want.filter(([s, r]) => !findings.some((f) => f.subject === s && f.rule === r));
  const unexpected = findings.filter((f) => !want.some(([s, r]) => f.subject === s && f.rule === r) && f.subject !== "web-learner");
  for (const [s, r] of want) console.log(`  ${missing.some(([ms, mr]) => ms === s && mr === r) ? "FAIL" : "PASS"}  planted ${r} on ${s} is detected`);
  console.log(`  ${unexpected.length ? "FAIL" : "PASS"}  nothing else fires`);
  for (const f of unexpected) console.log(`        unexpected: ${f.subject} ${f.rule} — ${f.message}`);
  return missing.length === 0 && unexpected.length === 0;
}

function main(argv) {
  if (argv.includes("--self-test")) {
    console.log(`${SCRIPT_NAME} --self-test: planted edge drift through the real render`);
    if (!toolAvailable("helm")) {
      console.error("  FAIL  helm is not installed (fail closed)");
      return 1;
    }
    const ok = selfTest();
    console.log(`${SCRIPT_NAME} --self-test: ${ok ? "OK" : "FAILED"}`);
    return ok ? 0 : 1;
  }
  const findings = runEdgeGate();
  if (findings.length) {
    console.error(`${SCRIPT_NAME}: ${findings.length} finding(s):`);
    for (const f of findings) console.error(`  [${f.rule}] ${f.env} ${f.subject}: ${f.message}`);
    return 1;
  }
  console.log(`${SCRIPT_NAME}: OK — every rendered NetworkPolicy admits exactly the callers, and allows exactly the callees, its code names.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exit(main(process.argv.slice(2)));
}
