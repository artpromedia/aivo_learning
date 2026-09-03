// =============================================================================
// check-network-policy-render.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for the model-plane NetworkPolicy render gate (CC-09
// / CC-10). Pure fixtures prove the YAML-subset parser and the semantic
// analyzers without requiring kustomize/helm; the live gate runs in CI as
// `pnpm ci:network-policy-render` and its mutation-proof self-test as
// `node scripts/ci/check-network-policy-render.mjs --self-test`.
//
// Run: node --test scripts/ci/__tests__/check-network-policy-render.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_MONITORING_FACTS,
  GATEWAY_CALLERS,
  analyzeGateway,
  analyzePlane,
  callerOfPeer,
  checkConformanceProbeParity,
  checkSyncConformanceParity,
  loadHostedProviderDenylist,
  otelEndpointOf,
  parseYamlDocuments,
  prometheusNamespaceOf,
  resolveMonitoringFacts,
  resolveOtelEndpoint,
  resolvePrometheusNamespace,
  resolveSyncEndpoint,
  scanWorkloadSecurity,
} from "../check-network-policy-render.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const D = "0".repeat(64);

const rules = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

test("parser: anchors/aliases, flow style, block scalars, quoting, continuation", () => {
  const [doc] = parseYamlDocuments(
    [
      "labels: &l",
      "  app.kubernetes.io/name: aivo-ali-inference",
      "  aivo.dev/replica: \"a\"",
      "copy: *l",
      "flow: { name: tmp, mountPath: /tmp, readOnly: true }",
      "seq: [Ingress, Egress]",
      "caps: { drop: [\"ALL\"] }",
      "script: |",
      "  import os",
      "  print('x')",
      "note: long plain value",
      "  continued here",
      "list:",
      "- port: 53",
      "  protocol: UDP",
      "- 9090",
      "quoted: 'it''s'",
      "num: 0.25",
      "digest: sha256:" + D,
    ].join("\n"),
  );
  assert.deepEqual(doc.copy, { "app.kubernetes.io/name": "aivo-ali-inference", "aivo.dev/replica": "a" });
  assert.deepEqual(doc.flow, { name: "tmp", mountPath: "/tmp", readOnly: true });
  assert.deepEqual(doc.seq, ["Ingress", "Egress"]);
  assert.deepEqual(doc.caps, { drop: ["ALL"] });
  assert.equal(doc.script, "import os\nprint('x')\n");
  assert.equal(doc.note, "long plain value continued here");
  assert.deepEqual(doc.list, [{ port: 53, protocol: "UDP" }, 9090]);
  assert.equal(doc.quoted, "it's");
  assert.equal(doc.num, 0.25);
  assert.equal(doc.digest, "sha256:" + D);
});

test("parser: anchor copies are independent (alias mutation does not leak)", () => {
  const [doc] = parseYamlDocuments("a: &x\n  k: 1\nb: *x\n");
  doc.b.k = 2;
  assert.equal(doc.a.k, 1);
});

test("parser: refuses merge keys, bad indentation, unknown alias, duplicate keys (fail closed)", () => {
  for (const text of ["a: &x\n  b: 1\nc:\n  <<: *x\n", "a:\n  b: 1\n c: 2\n", "a: *nope\n", "a: 1\na: 2\n"]) {
    assert.throws(() => parseYamlDocuments(text));
  }
});

test("parser: multi-document streams split on --- and drop empty documents", () => {
  const docs = parseYamlDocuments("---\n# only a comment\n---\nkind: A\n---\nkind: B\n...\n");
  assert.deepEqual(docs.map((d) => d.kind), ["A", "B"]);
});

test("parser: parses the real plane manifests and conformance job (anchors, flow style)", () => {
  for (const rel of [
    "infra/k8s/model-serving/inference-replicas.yaml",
    "infra/k8s/model-serving/model-cache.yaml",
    "infra/k8s/model-serving/networkpolicy.yaml",
    "infra/k8s/model-serving/conformance/netpol-conformance-job.yaml",
  ]) {
    const docs = parseYamlDocuments(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    assert.ok(docs.length >= 3, `${rel}: ${docs.length} docs`);
    for (const d of docs) assert.ok(d.kind && d.metadata?.name, `${rel}: every doc has kind + name`);
  }
  const replicas = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/inference-replicas.yaml"), "utf8"));
  const depB = replicas.find((d) => d.kind === "Deployment" && d.metadata.name === "aivo-ali-inference-b");
  // *hardened-b alias resolved on every container
  for (const c of [...depB.spec.template.spec.initContainers, ...depB.spec.template.spec.containers]) {
    assert.equal(c.securityContext.readOnlyRootFilesystem, true, `${c.name} securityContext via alias`);
  }
});

test("loadHostedProviderDenylist reads the egress.py denylist (single source of truth)", () => {
  const list = loadHostedProviderDenylist();
  assert.ok(list.includes("openai.com"));
  assert.ok(list.includes("anthropic.com"));
  assert.ok(list.length >= 10);
  assert.throws(() => loadHostedProviderDenylist("nothing here"));
});

const planeFixture = () =>
  parseYamlDocuments(`
kind: NetworkPolicy
metadata: { name: default-deny-all, namespace: p }
spec: { podSelector: {}, policyTypes: [Ingress, Egress] }
---
kind: NetworkPolicy
metadata: { name: inference-ingress, namespace: p }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: aivo-ali-inference } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: gw } }
          podSelector: { matchLabels: { app.kubernetes.io/name: model-serving-svc } }
      ports: [{ protocol: TCP, port: 9090 }]
---
kind: NetworkPolicy
metadata: { name: inference-egress, namespace: p }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: aivo-ali-inference } }
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
---
kind: Deployment
metadata: { name: aivo-ali-inference-a, namespace: p }
spec:
  template:
    metadata: { labels: { app.kubernetes.io/name: aivo-ali-inference, app.kubernetes.io/instance: aivo-ali-inference-a } }
    spec:
      automountServiceAccountToken: false
      securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: runtime-proxy
          image: ghcr.io/x/y@sha256:${D}
          securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: [ALL] } }
          resources: { requests: { cpu: 1m, memory: 1Mi }, limits: { cpu: 1m, memory: 1Mi } }
`);

const ctx = { env: "t", planeNamespace: "p", gatewayNamespace: "gw", source: "fixture", denylist: ["openai.com", "anthropic.com"] };

test("analyzePlane: clean plane fixture has no findings", () => {
  assert.deepEqual(analyzePlane(planeFixture(), ctx), []);
});

test("analyzePlane: gateway namespace drift and orphan selectors are findings", () => {
  const drift = planeFixture();
  drift[1].spec.ingress[0].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-services";
  assert.ok(rules(analyzePlane(drift, ctx)).includes("NETPOL-RUNTIME-INGRESS-SHAPE"));
  const orphan = planeFixture();
  orphan[2].spec.podSelector.matchLabels["app.kubernetes.io/name"] = "vllm";
  const r = rules(analyzePlane(orphan, ctx));
  assert.ok(r.includes("NETPOL-SELECTOR-ORPHAN"));
  assert.ok(r.includes("NETPOL-POD-UNCOVERED"));
});

test("analyzePlane: any ipBlock or hosted-provider reference is refused", () => {
  const cidr = planeFixture();
  cidr[2].spec.egress.push({ to: [{ ipBlock: { cidr: "0.0.0.0/0" } }], ports: [{ protocol: "TCP", port: 443 }] });
  assert.ok(rules(analyzePlane(cidr, ctx)).includes("NETPOL-IPBLOCK"));
  const fqdn = planeFixture();
  fqdn[2].spec.egress[0].toFQDNs = [{ matchPattern: "*.openai.com" }];
  assert.ok(rules(analyzePlane(fqdn, ctx)).includes("NETPOL-HOSTED-PROVIDER-REF"));
});

test("scanWorkloadSecurity: every hardening field is independently detected", () => {
  const base = () => planeFixture().filter((d) => d.kind === "Deployment");
  const cases = [
    ["SEC-RUN-AS-ROOT", (d) => { d[0].spec.template.spec.securityContext.runAsNonRoot = false; }],
    ["SEC-WRITABLE-ROOTFS", (d) => { d[0].spec.template.spec.containers[0].securityContext.readOnlyRootFilesystem = false; }],
    ["SEC-PRIVILEGE-ESCALATION", (d) => { d[0].spec.template.spec.containers[0].securityContext.allowPrivilegeEscalation = true; }],
    ["SEC-CAPABILITIES", (d) => { d[0].spec.template.spec.containers[0].securityContext.capabilities = { drop: [] }; }],
    ["SEC-SECCOMP", (d) => { delete d[0].spec.template.spec.securityContext.seccompProfile; }],
    ["SEC-HOST-NAMESPACE", (d) => { d[0].spec.template.spec.hostPID = true; }],
    ["SEC-RESOURCES", (d) => { delete d[0].spec.template.spec.containers[0].resources.requests.memory; }],
    ["SEC-IMAGE-UNPINNED", (d) => { d[0].spec.template.spec.containers[0].image = "ghcr.io/x/y:v1"; }],
    ["SEC-HOST-PORT", (d) => { d[0].spec.template.spec.containers[0].ports = [{ containerPort: 9090, hostPort: 9090 }]; }],
    ["SEC-SA-TOKEN", (d) => { d[0].spec.template.spec.automountServiceAccountToken = true; }],
  ];
  assert.deepEqual(scanWorkloadSecurity(base(), "fixture", { requireNoServiceAccountToken: true }), []);
  for (const [rule, mutate] of cases) {
    const d = base();
    mutate(d);
    assert.ok(rules(scanWorkloadSecurity(d, "fixture", { requireNoServiceAccountToken: true })).includes(rule), rule);
  }
  const svc = parseYamlDocuments("kind: Service\nmetadata: { name: s }\nspec: { type: LoadBalancer, ports: [{ port: 9090 }] }\n");
  assert.ok(rules(scanWorkloadSecurity(svc, "fixture")).includes("SEC-PUBLIC-SERVICE"));
  const ing = parseYamlDocuments("kind: Ingress\nmetadata: { name: i }\nspec: {}\n");
  assert.ok(rules(scanWorkloadSecurity(ing, "fixture")).includes("SEC-PUBLIC-SERVICE"));
});

const gateway = () =>
  parseYamlDocuments(`
kind: Deployment
metadata: { name: model-serving-svc }
spec:
  template:
    metadata: { labels: { app.kubernetes.io/name: model-serving-svc, app.kubernetes.io/instance: model-serving-svc } }
    spec:
      securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: model-serving-svc
          image: ghcr.io/x/y@sha256:${D}
          securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: [ALL] } }
          resources: { requests: { cpu: 1m, memory: 1Mi }, limits: { cpu: 1m, memory: 1Mi } }
---
kind: NetworkPolicy
metadata: { name: model-serving-svc }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: model-serving-svc, app.kubernetes.io/instance: model-serving-svc } }
  policyTypes: [Ingress, Egress]
  ingress:
    - from: [{ podSelector: { matchLabels: { app.kubernetes.io/name: ai-svc } } }]
      ports: [{ protocol: TCP, port: 3000 }]
    - from: [{ podSelector: { matchLabels: { app.kubernetes.io/name: web-platform-admin } } }]
      ports: [{ protocol: TCP, port: 3000 }]
    - from:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: aivo-ml } }
          podSelector: { matchLabels: { app.kubernetes.io/name: training-campaign-runner } }
      ports: [{ protocol: TCP, port: 3000 }]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: p } }
          podSelector: { matchLabels: { app.kubernetes.io/name: aivo-ali-inference } }
      ports: [{ protocol: TCP, port: 9090 }]
`);

const callerPods = () => ({
  "ai-svc": [{ kind: "Deployment", name: "ai-svc", namespace: null, labels: { "app.kubernetes.io/name": "ai-svc", "app.kubernetes.io/instance": "ai-svc" } }],
  "web-platform-admin": [{ kind: "Deployment", name: "web-platform-admin", namespace: "gw", labels: { "app.kubernetes.io/name": "web-platform-admin", "aivo.dev/surface": "platform-admin" } }],
  "training-campaign-runner": [{ kind: "Job", name: "training-campaign-", namespace: "aivo-ml", labels: { "app.kubernetes.io/name": "training-campaign-runner" } }],
});

test("analyzeGateway: cross-path drift between Helm gateway and kustomize plane is a finding", () => {
  const gctx = { ...ctx, planeDocs: planeFixture(), callerPods: callerPods() };
  assert.deepEqual(analyzeGateway(gateway(), gctx), []);
  // Plane says the gateway lives in "aivo-services" → mismatch with the Helm namespace.
  const plane = planeFixture();
  plane[1].spec.ingress[0].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-services";
  assert.ok(rules(analyzeGateway(gateway(), { ...gctx, planeDocs: plane })).includes("NETPOL-CROSS-PATH-MISMATCH"));
  // Gateway targets a runtime label the plane does not carry.
  const g = gateway();
  g[1].spec.egress[1].to[0].podSelector.matchLabels["app.kubernetes.io/name"] = "vllm";
  assert.ok(rules(analyzeGateway(g, gctx)).includes("NETPOL-CROSS-PATH-MISMATCH"));
  // No caller admitted.
  const g2 = gateway();
  g2[1].spec.ingress = [];
  assert.ok(rules(analyzeGateway(g2, gctx)).includes("NETPOL-GATEWAY-SHAPE"));
});

test("GATEWAY_CALLERS is a closed set anchored to the code that reads a gateway URL", () => {
  assert.deepEqual(GATEWAY_CALLERS.map((c) => c.name), ["ai-svc", "web-platform-admin", "training-campaign-runner"]);
  for (const c of GATEWAY_CALLERS) {
    const src = fs.readFileSync(path.join(ROOT, c.readsIn), "utf8");
    assert.ok(src.includes(c.reads), `${c.readsIn} must read ${c.reads} (caller ${c.name})`);
  }
  // The runner's Job template really carries the label + namespace the peer admits.
  const runner = GATEWAY_CALLERS.find((c) => c.name === "training-campaign-runner");
  // The file carries the runner ServiceAccount (CC-05) before the Job: select by kind.
  const job = parseYamlDocuments(fs.readFileSync(path.join(ROOT, runner.render.file), "utf8")).find((d) => d?.kind === "Job");
  assert.ok(job, `${runner.render.file} must carry a Job document`);
  assert.equal(job.metadata.namespace, runner.namespace);
  assert.equal(job.spec.template.metadata.labels["app.kubernetes.io/name"], runner.name);
  // callerOfPeer: name label + namespace shape must both agree.
  assert.equal(callerOfPeer({ podSelector: { matchLabels: { "app.kubernetes.io/name": "ai-svc" } } })?.name, "ai-svc");
  assert.equal(callerOfPeer({ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "aivo-ml" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "ai-svc" } } }), null);
  assert.equal(callerOfPeer({ podSelector: { matchLabels: { "app.kubernetes.io/name": "training-campaign-runner" } } }), null);
  assert.equal(callerOfPeer({ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "aivo-ml" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "training-campaign-runner" } } })?.name, "training-campaign-runner");
  assert.equal(callerOfPeer({ podSelector: { matchLabels: { "app.kubernetes.io/name": "web-learner" } } }), null);
});

test("analyzeGateway: the caller set is closed — a missing caller and an extra caller are both findings", () => {
  const gctx = { ...ctx, planeDocs: planeFixture(), callerPods: callerPods() };
  const missing = gateway();
  missing[1].spec.ingress.splice(1, 1); // drop web-platform-admin
  const m = analyzeGateway(missing, gctx);
  assert.ok(rules(m).includes("NETPOL-GATEWAY-SHAPE"));
  assert.ok(m.some((f) => f.message.includes("web-platform-admin") && f.message.includes("MODEL_SERVING_SVC_URL")), "names the missing caller and what it reads");
  const extra = gateway();
  extra[1].spec.ingress.push({ from: [{ podSelector: { matchLabels: { "app.kubernetes.io/name": "web-learner" } } }], ports: [{ protocol: "TCP", port: 3000 }] });
  assert.ok(rules(analyzeGateway(extra, gctx)).includes("NETPOL-GATEWAY-SHAPE"));
  const crossNsWithoutNs = gateway();
  delete crossNsWithoutNs[1].spec.ingress[2].from[0].namespaceSelector;
  assert.ok(rules(analyzeGateway(crossNsWithoutNs, gctx)).includes("NETPOL-GATEWAY-SHAPE"));
});

test("analyzeGateway: caller peers must match the callers' REAL rendered pods (labels + namespace)", () => {
  const base = { ...ctx, planeDocs: planeFixture() };
  assert.deepEqual(analyzeGateway(gateway(), { ...base, callerPods: callerPods() }), []);
  // Label drift in the platform-admin render.
  const drift = callerPods();
  drift["web-platform-admin"][0].labels["app.kubernetes.io/name"] = "platform-admin";
  assert.ok(rules(analyzeGateway(gateway(), { ...base, callerPods: drift })).includes("NETPOL-CALLER-MISMATCH"));
  // The runner Job moved namespaces.
  const ns = callerPods();
  ns["training-campaign-runner"][0].namespace = "aivo-training";
  assert.ok(rules(analyzeGateway(gateway(), { ...base, callerPods: ns })).includes("NETPOL-CALLER-MISMATCH"));
  // A same-namespace caller rendered into another namespace.
  const pa = callerPods();
  pa["web-platform-admin"][0].namespace = "aivo-admin";
  assert.ok(rules(analyzeGateway(gateway(), { ...base, callerPods: pa })).includes("NETPOL-CALLER-MISMATCH"));
  // A caller render with no pod template.
  assert.ok(rules(analyzeGateway(gateway(), { ...base, callerPods: { ...callerPods(), "ai-svc": [] } })).includes("NETPOL-CALLER-MISMATCH"));
  // A peer narrower than the real pods (instance label the pods do not carry).
  const narrow = gateway();
  narrow[1].spec.ingress[1].from[0].podSelector.matchLabels["app.kubernetes.io/instance"] = "web-platform-admin-canary";
  assert.ok(rules(analyzeGateway(narrow, { ...base, callerPods: callerPods() })).includes("NETPOL-CALLER-MISMATCH"));
  // Render unavailable is NOT silently PASS here: it is reported by the renderer; the analyzer just does not cross-check.
  assert.deepEqual(analyzeGateway(gateway(), { ...base, callerPods: null }), []);
});

test("resolveSyncEndpoint + analyzePlane: the synchronizer must talk to the object store the policy allows", () => {
  const plane = () =>
    parseYamlDocuments(`
kind: NetworkPolicy
metadata: { name: default-deny-all, namespace: p }
spec: { podSelector: {}, policyTypes: [Ingress, Egress] }
---
kind: NetworkPolicy
metadata: { name: sync-egress, namespace: p }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: aivo-model-cache-sync } }
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: minio } }
          podSelector: { matchLabels: { app: minio } }
      ports: [{ protocol: TCP, port: 9000 }]
---
kind: CronJob
metadata: { name: aivo-model-cache-sync, namespace: p }
spec:
  jobTemplate:
    spec:
      template:
        metadata: { labels: { app.kubernetes.io/name: aivo-model-cache-sync } }
        spec:
          automountServiceAccountToken: false
          securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
          containers:
            - name: sync
              image: ghcr.io/x/y@sha256:${D}
              command: [python3, sync.py, sync]
              args: ["--snapshot=$(SNAP)", "--endpoint-url=$(EP)"]
              env:
                - { name: SNAP, value: s }
                - name: EP
                  valueFrom: { configMapKeyRef: { name: store, key: endpoint } }
              securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: [ALL] } }
              resources: { requests: { cpu: 1m, memory: 1Mi }, limits: { cpu: 1m, memory: 1Mi } }
---
kind: ConfigMap
metadata: { name: store, namespace: p }
data: { endpoint: "http://minio.minio.svc.cluster.local:9000" }
`);
  const ep = resolveSyncEndpoint(plane());
  assert.equal(ep.host, "minio.minio.svc.cluster.local");
  assert.equal(ep.port, 9000);
  assert.deepEqual(ep.unresolved, []);
  assert.deepEqual(analyzePlane(plane(), ctx), []);
  const container = (d) => d[2].spec.jobTemplate.spec.template.spec.containers[0];
  const cases = [
    ["no --endpoint-url (boto3 → public AWS S3)", (d) => { container(d).args = ["--snapshot=x"]; }],
    ["public endpoint", (d) => { d[3].data.endpoint = "https://s3.us-east-1.amazonaws.com"; }],
    ["wrong port", (d) => { d[3].data.endpoint = "http://minio.minio.svc.cluster.local:9001"; }],
    ["https default port not opened", (d) => { d[3].data.endpoint = "https://minio.minio.svc.cluster.local"; }],
    ["namespace the policy does not allow", (d) => { d[3].data.endpoint = "http://minio.storage.svc.cluster.local:9000"; }],
    ["unresolvable $(VAR)", (d) => { container(d).env = [{ name: "SNAP", value: "s" }]; }],
    ["not a URL", (d) => { d[3].data.endpoint = "minio:9000"; }],
  ];
  for (const [name, mutate] of cases) {
    const d = plane();
    mutate(d);
    assert.ok(rules(analyzePlane(d, ctx)).includes("NETPOL-SYNC-ENDPOINT-MISMATCH"), name);
  }
  // Inline value and the short .svc form are fine.
  const inline = plane();
  container(inline).args = ["--endpoint-url", "http://minio.minio.svc:9000"];
  assert.deepEqual(analyzePlane(inline, ctx), []);
  // The live cache-sync probe must list the same host:port.
  const job = (v) => [{ kind: "Job", metadata: { name: "netpol-conformance-cache-sync" }, spec: { template: { metadata: { labels: { "app.kubernetes.io/name": "aivo-model-cache-sync" } }, spec: { containers: [{ name: "probe", env: [{ name: "AIVO_NETPOL_EXPECT_ALLOWED_IF_PRESENT", value: v }] }] } } } }];
  assert.deepEqual(checkSyncConformanceParity(job("minio.minio.svc.cluster.local:9000"), ep, "fixture"), []);
  assert.ok(rules(checkSyncConformanceParity(job("minio.minio.svc.cluster.local:9001"), ep, "fixture")).includes("NETPOL-SYNC-ENDPOINT-MISMATCH"));
  assert.ok(rules(checkSyncConformanceParity([], ep, "fixture")).includes("NETPOL-SYNC-ENDPOINT-MISMATCH"));
});

test("committed plane manifests: the synchronizer's endpoint resolves to the MinIO Service the policy allows and the live probe lists it", () => {
  const docs = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/model-cache.yaml"), "utf8"));
  const ep = resolveSyncEndpoint(docs);
  assert.equal(ep.host, "minio.minio.svc.cluster.local");
  assert.equal(ep.port, 9000);
  const conformance = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/conformance/netpol-conformance-job.yaml"), "utf8"));
  assert.deepEqual(checkSyncConformanceParity(conformance, ep, "conformance"), []);
});

test("committed gateway values admit exactly the closed caller set; the scraper is a metricsScrape fact equal to the PrometheusRule namespace (source-level, no helm needed)", () => {
  const scraperNs = resolvePrometheusNamespace().namespace;
  for (const env of ["staging", "production"]) {
    const [values] = parseYamlDocuments(fs.readFileSync(path.join(ROOT, `infra/helm/aivo-service/values-${env}-model-serving-svc.yaml`), "utf8"));
    const peers = values.networkPolicy.ingress.flatMap((r) => r.from);
    const callers = peers.map((p) => callerOfPeer(p)?.name).filter(Boolean).sort();
    assert.deepEqual(callers, [...GATEWAY_CALLERS.map((c) => c.name)].sort(), `values-${env}: closed caller set`);
    assert.equal(peers.filter((p) => !callerOfPeer(p)).length, 0, `values-${env}: no hand-written non-caller peer (the scraper comes from metricsScrape)`);
    assert.equal(values.networkPolicy.metricsScrape.enabled, true);
    assert.equal(values.networkPolicy.metricsScrape.namespace, scraperNs, `values-${env}: scraper namespace must be the PrometheusRule namespace (${scraperNs})`);
    assert.deepEqual(values.networkPolicy.metricsScrape.podLabels, { "app.kubernetes.io/name": "prometheus" });
    for (const r of values.networkPolicy.ingress) assert.deepEqual(r.ports, [{ protocol: "TCP", port: 3000 }]);
    // seccomp is scoped to this release (the chart default is deliberately unchanged, see values.yaml).
    assert.deepEqual(values.podSecurityContext, { seccompProfile: { type: "RuntimeDefault" } });
    // The helm test pod impersonates ONLY ai-svc (name+instance Service selector); never a name-only-selected caller.
    assert.deepEqual(values.networkPolicy.conformanceTest.podLabels, { "app.kubernetes.io/name": "ai-svc" });
  }
});

test("checkConformanceProbeParity: helm test probe must equal the plane ConfigMap probe", () => {
  const job = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/conformance/netpol-conformance-job.yaml"), "utf8"));
  const probe = job.find((d) => d.kind === "ConfigMap").data["probe.py"];
  assert.ok(probe.includes("AIVO_NETPOL_EXPECT_DENIED"));
  const pod = (script) => [{ kind: "Pod", metadata: { name: "t", annotations: { "helm.sh/hook": "test" } }, spec: { containers: [{ name: "c", command: ["python3", "-c", script], env: [{ name: "AIVO_NETPOL_EXPECT_DENIED", value: "a:1" }, { name: "AIVO_NETPOL_EXPECT_ALLOWED", value: "b:2" }] }] } }];
  assert.deepEqual(checkConformanceProbeParity(pod(probe), job, "fixture"), []);
  assert.ok(rules(checkConformanceProbeParity(pod(probe + "\n# tampered"), job, "fixture")).includes("NETPOL-CONFORMANCE-PROBE-DRIFT"));
  // The committed values files carry the identical probe (source-level parity, no helm needed).
  for (const env of ["staging", "production"]) {
    const values = parseYamlDocuments(fs.readFileSync(path.join(ROOT, `infra/helm/aivo-service/values-${env}-model-serving-svc.yaml`), "utf8"));
    assert.equal(values[0].networkPolicy.conformanceTest.command[2], probe, `values-${env}-model-serving-svc.yaml probe parity`);
    assert.equal(values[0].networkPolicy.forbidIpBlockEgress, true);
    assert.equal(values[0].networkPolicy.enabled, true);
  }
});

test("chart defaults keep NetworkPolicy opt-in (no silent outage for other services) and do not change every pod's securityContext", () => {
  const [values] = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/helm/aivo-service/values.yaml"), "utf8"));
  assert.equal(values.networkPolicy.enabled, false);
  assert.equal(values.networkPolicy.metricsScrape.enabled, false);
  assert.equal(values.networkPolicy.metricsScrape.namespace, resolvePrometheusNamespace().namespace, "chart default scraper namespace = PrometheusRule namespace");
  // A chart-wide seccompProfile would restart all 31 Helm services: it stays out of the default.
  assert.deepEqual(values.podSecurityContext, { fsGroup: 1001, runAsNonRoot: true });
  for (const env of ["staging", "production"]) {
    const [v] = parseYamlDocuments(fs.readFileSync(path.join(ROOT, `infra/helm/aivo-service/values-${env}.yaml`), "utf8"));
    assert.equal(v.networkPolicy.enabled, false, `values-${env}.yaml must not enable the policy for every service`);
  }
});

test("telemetry namespaces are REPO FACTS: PrometheusRule namespace (scraper) and OTEL_EXPORTER_OTLP_ENDPOINT host (collector), which differ", () => {
  const prom = resolvePrometheusNamespace();
  assert.equal(prom.namespace, "aivo-monitoring");
  assert.ok(prom.sources.length >= 5, `sources: ${prom.sources.join(", ")}`);
  assert.ok(prom.sources.includes("infra/prometheus/model-plane-egress-alerts.yaml"));
  for (const env of ["staging", "production"]) {
    const otel = resolveOtelEndpoint(env);
    assert.deepEqual({ service: otel.service, namespace: otel.namespace, port: otel.port }, { service: "otel-collector", namespace: "monitoring", port: 4317 }, env);
    const facts = resolveMonitoringFacts(env);
    assert.equal(facts.prometheusNamespace, "aivo-monitoring");
    assert.equal(facts.otelNamespace, "monitoring");
    assert.notEqual(facts.prometheusNamespace, facts.otelNamespace, "the in-repo discrepancy the policies must respect");
  }
  // Resolvers fail closed.
  const rule = (ns) => ({ kind: "PrometheusRule", metadata: ns ? { name: "r", namespace: ns } : { name: "r" } });
  assert.deepEqual(prometheusNamespaceOf([{ file: "a", docs: [rule("x")] }, { file: "b", docs: [rule(null)] }]), { namespace: "x", sources: ["a"] });
  assert.throws(() => prometheusNamespaceOf([{ file: "a", docs: [rule("x")] }, { file: "b", docs: [rule("y")] }]), /disagree/);
  assert.throws(() => prometheusNamespaceOf([{ file: "a", docs: [rule(null)] }]), /no namespaced PrometheusRule/);
  assert.equal(otelEndpointOf("http://otel-collector.monitoring.svc.cluster.local:4317", "t").namespace, "monitoring");
  assert.throws(() => otelEndpointOf("https://otlp.example.com:4317", "t"), /not an in-cluster/);
  assert.throws(() => otelEndpointOf(undefined, "t"), /missing/);
  // The committed plane policy + both overlays state the same facts.
  const plane = parseYamlDocuments(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/networkpolicy.yaml"), "utf8"));
  const ingress = plane.find((d) => d.metadata.name === "aivo-ali-inference-ingress");
  assert.equal(ingress.spec.ingress[1].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"], prom.namespace);
  assert.equal(ingress.spec.ingress[1].from[0].podSelector.matchLabels["app.kubernetes.io/name"], "prometheus");
  const egress = plane.find((d) => d.metadata.name === "aivo-ali-inference-egress");
  assert.equal(egress.spec.egress[1].to[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"], "monitoring");
  for (const env of ["staging", "production"]) {
    const [k] = parseYamlDocuments(fs.readFileSync(path.join(ROOT, `infra/k8s/overlays/model-serving/${env}/kustomization.yaml`), "utf8"));
    const scraperPatch = k.patches.find((p) => p.patch.includes("/spec/ingress/1/from/0/namespaceSelector"));
    assert.ok(scraperPatch, `${env}: overlay pins the scraper namespace explicitly`);
    assert.ok(scraperPatch.patch.includes(`value: ${prom.namespace}`), `${env}: pinned to ${prom.namespace}`);
  }
});

test("analyzePlane/analyzeGateway: a scrape or OTel peer in the wrong namespace/port is NETPOL-MONITORING-NAMESPACE-MISMATCH", () => {
  const plane = () => {
    const d = planeFixture();
    d[1].spec.ingress.push({ from: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "aivo-monitoring" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "prometheus" } } }], ports: [{ protocol: "TCP", port: 9090 }] });
    d[2].spec.egress.push({ to: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "monitoring" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "otel-collector" } } }], ports: [{ protocol: "TCP", port: 4317 }] });
    return d;
  };
  const pctx = { ...ctx, monitoring: DEFAULT_MONITORING_FACTS };
  assert.deepEqual(analyzePlane(plane(), pctx), []);
  const promDrift = plane();
  promDrift[1].spec.ingress[1].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "monitoring";
  const f1 = analyzePlane(promDrift, pctx);
  assert.deepEqual(rules(f1), ["NETPOL-MONITORING-NAMESPACE-MISMATCH"]);
  assert.ok(f1[0].message.includes("aivo-monitoring") && f1[0].message.includes("PrometheusRule"));
  const otelDrift = plane();
  otelDrift[2].spec.egress[1].to[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-monitoring";
  assert.ok(rules(analyzePlane(otelDrift, pctx)).includes("NETPOL-MONITORING-NAMESPACE-MISMATCH"));
  const otelPort = plane();
  otelPort[2].spec.egress[1].ports[0].port = 4318;
  assert.ok(rules(analyzePlane(otelPort, pctx)).includes("NETPOL-MONITORING-NAMESPACE-MISMATCH"));
  // The facts drive the verdict: the same fixture against other facts is a finding (no hard-coded namespace anywhere).
  assert.ok(rules(analyzePlane(plane(), { ...ctx, monitoring: { prometheusNamespace: "observability", otelNamespace: "monitoring", otelPort: 4317 } })).includes("NETPOL-MONITORING-NAMESPACE-MISMATCH"));
  assert.ok(rules(analyzePlane(plane(), { ...ctx, monitoring: { prometheusNamespace: "aivo-monitoring", otelNamespace: "telemetry", otelPort: 4317 } })).includes("NETPOL-MONITORING-NAMESPACE-MISMATCH"));
  // Gateway side.
  const gw = () => {
    const d = gateway();
    d[1].spec.ingress.push({ from: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "aivo-monitoring" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "prometheus" } } }], ports: [{ protocol: "TCP", port: 3000 }] });
    d[1].spec.egress.push({ to: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "monitoring" } }, podSelector: { matchLabels: { "app.kubernetes.io/name": "otel-collector" } } }], ports: [{ protocol: "TCP", port: 4317 }] });
    return d;
  };
  const gctx = { ...pctx, planeDocs: planeFixture(), callerPods: callerPods() };
  assert.deepEqual(analyzeGateway(gw(), gctx), []);
  const gwProm = gw();
  gwProm[1].spec.ingress[3].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "monitoring";
  assert.deepEqual(rules(analyzeGateway(gwProm, gctx)), ["NETPOL-MONITORING-NAMESPACE-MISMATCH"]);
  const gwOtel = gw();
  gwOtel[1].spec.egress[2].to[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-monitoring";
  assert.ok(rules(analyzeGateway(gwOtel, gctx)).includes("NETPOL-MONITORING-NAMESPACE-MISMATCH"));
});
