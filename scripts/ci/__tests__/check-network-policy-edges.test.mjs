// =============================================================================
// check-network-policy-edges.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for the SEC-2 NetworkPolicy edge gate: pure fixtures,
// no helm. The live gate and its planted-drift self-test run in CI as
// `pnpm ci:network-policy-edges:selftest && pnpm ci:network-policy-edges`.
//
// Run: node --test scripts/ci/__tests__/check-network-policy-edges.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOT } from "../check-secret-scoping.mjs";
import { evaluateEdges, policyEdges, urlVariables } from "../check-network-policy-edges.mjs";

const peer = (name) => ({ podSelector: { matchLabels: { "app.kubernetes.io/name": name } } });
const policy = ({ from = [], to = [], extraIngress = [], extraEgress = [] }) => ({
  kind: "NetworkPolicy",
  spec: {
    ingress: [{ from: from.map(peer) }, ...extraIngress],
    egress: [{ to: to.map(peer) }, ...extraEgress],
  },
});

test("policyEdges reads only bare in-namespace name peers", () => {
  const p = policyEdges(
    policy({
      from: ["web-learner"],
      to: ["identity-svc"],
      extraIngress: [
        { from: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "ingress-nginx" } } }] },
        { from: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "aivo-ml" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "runner" } } }] },
      ],
      extraEgress: [{ to: [{ podSelector: { matchLabels: { "cnpg.io/cluster": "aivo-prod-pg" } } }, { ipBlock: { cidr: "10.0.0.1/32" } }] }],
    }),
  );
  assert.deepEqual([...p.from], ["web-learner"]);
  assert.deepEqual([...p.to], ["identity-svc"]);
});

test("evaluateEdges: consistent policies pass", () => {
  const edges = new Map([
    ["tutor-svc", new Set(["identity-svc"])],
    ["web-learner", new Set(["tutor-svc", "identity-svc"])],
    ["identity-svc", new Set()],
  ]);
  const policies = new Map([
    ["tutor-svc", policyEdges(policy({ from: ["web-learner"], to: ["identity-svc"] }))],
    ["identity-svc", policyEdges(policy({ from: ["tutor-svc", "web-learner"] }))],
  ]);
  assert.deepEqual(evaluateEdges({ env: "production", policies, edges }), []);
});

test("evaluateEdges: a missing egress, a missing ingress and an unused allowance all fail", () => {
  const edges = new Map([
    ["tutor-svc", new Set(["identity-svc"])],
    ["identity-svc", new Set()],
  ]);
  const policies = new Map([
    ["tutor-svc", policyEdges(policy({ to: [] }))],
    ["identity-svc", policyEdges(policy({ from: ["billing-svc"] }))],
  ]);
  const rules = evaluateEdges({ env: "production", policies, edges }).map((f) => `${f.subject}:${f.rule}`).sort();
  assert.deepEqual(rules, ["identity-svc:NETPOL-EDGE-UNUSED", "identity-svc:NETPOL-INGRESS-MISSING", "tutor-svc:NETPOL-EGRESS-MISSING"]);
});

test("urlVariables covers the ConfigMap, the <SERVICE>_URL convention and the aliases", () => {
  const vars = urlVariables(ROOT);
  assert.equal(vars.get("IDENTITY_SVC_URL"), "identity-svc");
  assert.equal(vars.get("IEP_SVC_URL"), "iep-svc", "convention, not in the ConfigMap yet");
  assert.equal(vars.get("AIVO_MODEL_GATEWAY_URL"), "model-serving-svc");
  assert.equal(vars.get("WEB_SVC_URL"), "web-learner");
});
