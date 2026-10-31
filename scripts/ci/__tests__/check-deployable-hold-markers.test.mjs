/**
 * check-deployable-hold-markers.test.mjs — the P10 register gate must name
 * every deployable HOLD marker with an enforced disposition, fail when the
 * tree and the register drift in either direction, refuse every deploy set
 * that still carries a hold (including the parser-only kinds), and describe
 * the committed repository truthfully.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CODES,
  DEPLOY_SETS,
  ENFORCERS,
  REGISTER,
  ROOT,
  SCAN_ROOTS,
  applyDocFiles,
  evaluateDeploySet,
  evaluateTree,
  markersInFile,
  runSelfTest,
  ungatedApplies,
} from "../check-deployable-hold-markers.mjs";
import { parseYamlDocuments } from "../check-network-policy-render.mjs";
import { evaluateAll } from "../check-image-evidence-policy.mjs";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-deployable-hold-markers.mjs");
const codes = (findings) => [...new Set(findings.map((f) => f.code))].sort();
const ZERO = "sha256:" + "0".repeat(64);

/** A throwaway copy of exactly what the gate reads, so a test can mutate it. */
function treeCopy(t) {
  const root = fs.mkdtempSync(path.join(tmpdir(), "hold-register-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  // static proofs; the register-lane enforcer's apply docs live under SCAN_ROOTS
  const proofFiles = Object.values(ENFORCERS).flatMap((e) => (Array.isArray(e.proofs) ? e.proofs.map(([p]) => p) : []));
  for (const rel of [...SCAN_ROOTS, REGISTER, "infra/k8s/model-serving/supply-chain-record.json", ...proofFiles]) {
    const from = path.join(ROOT, rel);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.cpSync(from, path.join(root, rel), { recursive: true });
  }
  const edit = (rel, fn) => fs.writeFileSync(path.join(root, rel), fn(fs.readFileSync(path.join(root, rel), "utf8")));
  return { root, edit };
}

test("the self-test passes and plants every finding code", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  const detected = new Set(
    self.detail.filter((d) => d.includes(" detected")).map((d) => d.split(": ")[1].replace(" detected", "")),
  );
  for (const code of CODES) {
    if (code === "SELF-TEST") continue;
    assert.ok(detected.has(code), `self-test plants ${code}`);
  }
});

test("markersInFile counts values only: YAML comments and JSON prose keys are not markers", () => {
  const yaml = [
    "# PLACEHOLDER in a comment",
    'deploymentId: "dep-x-PLACEHOLDER-shadow"  # PLACEHOLDER trailing prose',
    `imageDigest: "${ZERO}"`,
    "release-target.json: |",
    '  {"modelVersion": "<set-me:modelVersion>", "sourceSha": "<set-me:sourceSha>"}',
  ].join("\n");
  assert.deepEqual(markersInFile("x.yaml", yaml), { placeholder: 1, "all-zero-digest": 1, "set-me": 2 });
  const json = JSON.stringify({
    $comment: "PLACEHOLDER digests are HOLD markers",
    notes: ["<set-me:…> prose"],
    pins: { image: { value: "REPLACE_WITH_DIGEST", resolvedBy: "TODO later" } },
    todo: "TODO: bind",
  });
  assert.deepEqual(markersInFile("x.json", json), { replace: 1, todo: 1 });
  assert.deepEqual(markersInFile("docker/Dockerfile.x", `# ARG X=${ZERO}\nARG X=img@${ZERO}\n`), {
    "all-zero-digest": 1,
  });
});

test("the committed register reconciles with the committed tree (default lane clean)", () => {
  assert.deepEqual(evaluateTree(), []);
});

test("every deploy set still carrying a hold refuses the apply; the pinned conformance job does not", () => {
  const held = (set) => evaluateDeploySet(set).map((f) => f.message);
  assert.deepEqual(held("netpol-conformance"), [], "the conformance job pins the recorded signed image");
  const training = held("training-campaign-job");
  assert.ok(training.includes("training-campaign-job: malformed-image-digest:training-campaign:runner"));
  assert.ok(training.includes("training-campaign-job: ungoverned-first-party-image:training-campaign:runner"));
  const balancer = held("runtime-balancer");
  assert.ok(balancer.some((m) => m.includes("placeholder-binding-value:aivo-runtime-balancer-identity:AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST")));
  assert.ok(balancer.includes("runtime-balancer: malformed-image-digest:aivo-runtime-balancer:balancer"));
  const base = held("model-serving-base");
  assert.ok(base.some((m) => m.includes("placeholder-deployment-id:aivo-ali-binding-tutor-a")));
  assert.ok(base.some((m) => m.includes("placeholder-binding-value:aivo-ali-release-target-tutor-a:release-target.json#modelVersion")));
  assert.deepEqual(held("runtime-balancer-staging"), []);
  assert.deepEqual(Object.keys(DEPLOY_SETS).sort(), ["model-serving-base", "netpol-conformance", "runtime-balancer", "runtime-balancer-staging", "training-campaign-job"]);
});

test("the staging fronts retain the canonical shadow identities, bounded requests and no worker activation", () => {
  const docs = parseYamlDocuments(fs.readFileSync(path.join(ROOT, DEPLOY_SETS["runtime-balancer-staging"][0]), "utf8"));
  assert.equal(docs.length, 10);
  assert.ok(docs.every((d) => d.metadata.namespace === "aivo-staging"));
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/supply-chain-record.json"), "utf8"));
  for (const model of ["tutor", "reasoner"]) {
    const name = `aivo-runtime-balancer-${model}`;
    const profile = JSON.parse(fs.readFileSync(path.join(ROOT, `infra/runpod/serverless/${model}-qualification.json`), "utf8"));
    const target = JSON.parse(fs.readFileSync(path.join(ROOT, `infra/runpod/deployments/dual-model/aivo-ali-inference-${model}-a.json`), "utf8"));
    const data = docs.find((d) => d.kind === "ConfigMap" && d.metadata.name === `${name}-identity`).data;
    assert.equal(data.AIVO_BALANCER_UPSTREAM_MODE, "runpod-serverless");
    assert.equal(data.AIVO_BALANCER_EXPECTED_MODEL_ID, profile.modelId);
    assert.equal(data.AIVO_BALANCER_EXPECTED_POOL, profile.pool);
    assert.equal(data.AIVO_BALANCER_EXPECTED_STAGE, "shadow");
    assert.equal(data.AIVO_BALANCER_EXPECTED_MODEL_VERSION, target.snapshotObjectKey.split("/")[2]);
    assert.equal(data.AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST, target.modelSnapshotDigest);
    assert.equal(Number(data.AIVO_BALANCER_COLD_START_TIMEOUT_SECONDS), profile.coldStartTimeoutSeconds);
    assert.equal(Number(data.AIVO_BALANCER_TIMEOUT_SECONDS), profile.requestTimeoutSeconds);
    assert.equal(data.AIVO_BALANCER_MAX_CONCURRENCY, "1");
    assert.equal(data.AIVO_BALANCER_MAX_QUEUE_DEPTH, "1");
    assert.equal(data.AIVO_BALANCER_MAX_QUEUE_WAIT_SECONDS, "1");
    assert.equal(data.AIVO_BALANCER_MAX_BODY_BYTES, "1048576");
    assert.match(data.AIVO_BALANCER_UPSTREAMS, /^endpoint=https:\/\/[a-z0-9-]+\.api\.runpod\.ai$/);
    const deployment = docs.find((d) => d.kind === "Deployment" && d.metadata.name === name);
    assert.equal(deployment.spec.replicas, 1);
    const pod = deployment.spec.template;
    assert.equal(pod.metadata.labels["app.aivo.dev/role"], "model-runtime");
    assert.equal(pod.spec.automountServiceAccountToken, false);
    assert.equal(pod.spec.securityContext.runAsNonRoot, true);
    const container = pod.spec.containers[0];
    assert.equal(container.image, `${record.runtimeBalancerImage.name}@${record.runtimeBalancerImage.imageDigest}`);
    for (const probe of [container.readinessProbe, container.livenessProbe]) {
      assert.deepEqual(probe.httpGet, { path: "/ping", port: 9090 });
    }
    assert.equal(container.securityContext.allowPrivilegeEscalation, false);
    assert.deepEqual(container.securityContext.capabilities.drop, ["ALL"]);
    const secret = docs.find((d) => d.kind === "ExternalSecret" && d.metadata.name === `${name}-upstreams`);
    assert.deepEqual(secret.spec.data.map((d) => d.secretKey).sort(), [
      "AIVO_BALANCER_ADMIN_TOKEN", "AIVO_BALANCER_INBOUND_TOKEN",
      "AIVO_BALANCER_RUNPOD_API_KEY", "AIVO_BALANCER_UPSTREAM_TOKEN_ENDPOINT",
    ]);
    assert.ok(secret.spec.data.every((d) => d.remoteRef.key === "aivo-staging/model-plane"));
  }
  const policy = docs.find((d) => d.kind === "NetworkPolicy").spec;
  assert.deepEqual(policy.ingress[0].from, [{ podSelector: { matchLabels: { "app.kubernetes.io/name": "model-serving-svc" } } }]);
  assert.deepEqual(policy.ingress[0].ports, [{ protocol: "TCP", port: 9090 }]);
  assert.deepEqual(policy.egress[1].ports, [{ protocol: "TCP", port: 443 }]);
  const gatewayPolicy = docs.find((d) => d.kind === "NetworkPolicy" && d.metadata.name === "model-serving-serverless-balancers").spec;
  assert.deepEqual(gatewayPolicy.podSelector, { matchLabels: { "app.kubernetes.io/name": "model-serving-svc" } });
  assert.deepEqual(gatewayPolicy.policyTypes, ["Egress"]);
  assert.deepEqual(gatewayPolicy.egress[0].ports, [{ protocol: "TCP", port: 9090 }]);
  assert.deepEqual(gatewayPolicy.egress[0].to[0].podSelector, {
    matchLabels: { "app.aivo.dev/role": "model-runtime" },
    matchExpressions: [{ key: "app", operator: "In", values: ["aivo-runtime-balancer-tutor", "aivo-runtime-balancer-reasoner"] }],
  });
});

test("the recorded balancer release evidence matches the signed workflow artifact", () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, "infra/k8s/model-serving/supply-chain-record.json"), "utf8"));
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "infra/runpod/balancer/image-evidence.json"), "utf8"));
  const findings = evaluateAll({
    record: { evidencePolicy: record.evidencePolicy, runtimeBalancerImage: record.runtimeBalancerImage },
    templates: [],
    evidenceDocs: [{ doc, source: "image-evidence-runtime-balancer" }],
    now: doc.builtAt,
    release: true,
  });
  assert.deepEqual(findings, []);
});

test("staging cannot pin an unrecorded balancer image while production markers remain holds", (t) => {
  const tree = treeCopy(t);
  tree.edit(DEPLOY_SETS["runtime-balancer-staging"][0], (s) =>
    s.replaceAll(/aivo-runtime-balancer@sha256:[0-9a-f]{64}/g, `aivo-runtime-balancer@sha256:${"e".repeat(64)}`),
  );
  assert.ok(evaluateDeploySet("runtime-balancer-staging", tree.root).some((f) => f.message.includes("unrecorded-image-digest")));
  assert.ok(evaluateDeploySet("runtime-balancer", tree.root).some((f) => f.message.includes("malformed-image-digest")));
  assert.deepEqual(codes(evaluateTree(tree.root)), ["IMAGE-PIN-UNRECORDED"]);
});

test("a new unowned marker in a deployable path fails the default lane", (t) => {
  const tree = treeCopy(t);
  tree.edit("infra/k8s/model-serving/networkpolicy.yaml", (s) => `${s}\n---\napiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: stray\ndata:\n  deploymentId: "dep-stray-PLACEHOLDER"\n`);
  assert.deepEqual(codes(evaluateTree(tree.root)), ["UNREGISTERED-HOLD-MARKER"]);
});

test("replacing a marker with a plausible value without a recorded artifact is caught twice", (t) => {
  const tree = treeCopy(t);
  tree.edit("infra/k8s/training-campaign-job.yaml", (s) =>
    s.replace("sha256:REPLACE_WITH_SIGNED_RUNNER_IMAGE_DIGEST", `sha256:${"a".repeat(64)}`),
  );
  const findings = evaluateTree(tree.root);
  // the register still names the marker (HM-09) and the malformed-digest set hold (SH-01) …
  assert.ok(findings.some((f) => f.code === "HOLD-REGISTER-STALE" && f.message.startsWith("HM-09")));
  assert.ok(findings.some((f) => f.code === "HOLD-REGISTER-STALE" && f.message.startsWith("SH-01")));
  // … and the apply lane still refuses an image no signed lane recorded.
  assert.deepEqual(
    evaluateDeploySet("training-campaign-job", tree.root).map((f) => f.message),
    ["training-campaign-job: ungoverned-first-party-image:training-campaign:runner"],
  );
});

test("pinning a record-governed image to an unrecorded digest is a contradiction, never a hold", (t) => {
  const tree = treeCopy(t);
  tree.edit("infra/k8s/model-serving/conformance/netpol-conformance-job.yaml", (s) =>
    s.replace(/aivo-ali-inference@sha256:[0-9a-f]{64}/, `aivo-ali-inference@sha256:${"e".repeat(64)}`),
  );
  assert.deepEqual(codes(evaluateTree(tree.root)), ["IMAGE-PIN-UNRECORDED"]);
  assert.ok(evaluateDeploySet("netpol-conformance", tree.root).some((f) => f.message.includes("unrecorded-image-digest")));
});

test("an enforcer whose refusal disappears from the tree no longer counts", (t) => {
  const tree = treeCopy(t);
  tree.edit("infra/runpod/provision.mjs", (s) => s.replaceAll("I-UNDERSTAND-THIS-LANE-IS-RETIRED", "ACK"));
  const findings = evaluateTree(tree.root);
  assert.deepEqual(codes(findings), ["HOLD-UNENFORCED"]);
  assert.ok(findings[0].message.startsWith("HM-12"));
});

test("an apply path that stops naming its pre-apply gate is no longer enforced", (t) => {
  const tree = treeCopy(t);
  tree.edit("infra/k8s/training-campaign-job.yaml", (s) =>
    s.replace("node scripts/ci/check-deployable-hold-markers.mjs --deployable training-campaign-job", "kubectl create -f it"),
  );
  const findings = evaluateTree(tree.root);
  // the header's own `kubectl create -f infra/k8s/training-campaign-job.yaml`
  // is now an ungated apply as well
  assert.deepEqual(codes(findings), ["HOLD-APPLY-UNGATED", "HOLD-UNENFORCED"]);
  assert.ok(findings.filter((f) => f.code === "HOLD-UNENFORCED").every((f) => f.message.startsWith("HM-09")));
  const balancer = treeCopy(t);
  balancer.edit("infra/runpod/balancer/k8s.yaml", (s) => s.replace("--deployable runtime-balancer", "--deployable"));
  assert.ok(evaluateTree(balancer.root).some((f) => f.code === "HOLD-UNENFORCED" && f.message.startsWith("HM-10")));
});

test("a runbook that applies a held set without its gate fails CI and un-enforces the set's entries", (t) => {
  const tree = treeCopy(t);
  const doc = path.join(tree.root, "docs", "ops", "runbook.md");
  fs.mkdirSync(path.dirname(doc), { recursive: true });
  fs.writeFileSync(doc, "Wire the balancer:\n\n```bash\nkubectl apply -f infra/runpod/balancer/k8s.yaml\n```\n");
  const findings = evaluateTree(tree.root);
  assert.deepEqual(codes(findings), ["HOLD-APPLY-UNGATED", "HOLD-UNENFORCED"]);
  const ungated = findings.find((f) => f.code === "HOLD-APPLY-UNGATED");
  assert.equal(ungated.evidence, "docs/ops/runbook.md:4");
  const unenforced = new Set(findings.filter((f) => f.code === "HOLD-UNENFORCED").map((f) => f.message.split(":")[0]));
  assert.deepEqual([...unenforced].sort(), ["HM-10", "HM-11", "HM-15", "HM-16"]);
  // the gate on the line above guards the path again
  fs.writeFileSync(
    doc,
    "```bash\nnode scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer\nkubectl apply -f infra/runpod/balancer/k8s.yaml\n```\n",
  );
  assert.deepEqual(evaluateTree(tree.root), []);
});

test("the committed operator docs run the gate before every apply of a deploy set", () => {
  const docs = applyDocFiles();
  assert.deepEqual(ungatedApplies(docs), []);
  // the three applies the review found ungated are among the scanned ones
  for (const rel of ["infra/runpod/README.md", "docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md"]) {
    assert.ok(docs[rel], `${rel} is scanned`);
    assert.match(docs[rel], /--deployable runtime-balancer\n(?:.*\n)?.*kubectl apply -f infra\/runpod\/balancer\/k8s/);
  }
});

test("the held balancer manifests fail closed on their own: every balancer image is a non-pullable marker", () => {
  for (const rel of ["infra/runpod/balancer/k8s.yaml", "infra/runpod/balancer/k8s-dual-model.yaml"]) {
    const docs = parseYamlDocuments(fs.readFileSync(path.join(ROOT, rel), "utf8"));
    const images = docs
      .filter((d) => d?.kind === "Deployment")
      .flatMap((d) => d.spec.template.spec.containers.map((c) => c.image));
    assert.ok(images.length >= 1, rel);
    for (const image of images) {
      assert.match(image, /^ghcr\.io\/artpromedia\/aivo-runtime-balancer@sha256:REPLACE_WITH_[A-Z_]+$/, `${rel}: ${image}`);
      assert.doesNotMatch(image, /dd8a0323/, "the withdrawn unsigned pin is back");
    }
  }
});

test("re-pinning the withdrawn unsigned balancer image is refused, never a resolution", (t) => {
  const tree = treeCopy(t);
  const withdrawn =
    "ghcr.io/artpromedia/aivo-runtime-balancer:2026-09-04@sha256:dd8a0323d8d070b73d9fcf2ab6fa4d9d022fdb9b1cc7f97a9eddd5e80094fceb";
  tree.edit("infra/runpod/balancer/k8s.yaml", (s) =>
    s.replace("ghcr.io/artpromedia/aivo-runtime-balancer@sha256:REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST", withdrawn),
  );
  const messages = evaluateTree(tree.root).map((f) => `${f.code} ${f.message}`);
  assert.ok(messages.some((m) => m.startsWith("HOLD-REGISTER-STALE HM-15")), messages.join("\n"));
  assert.ok(messages.some((m) => m.startsWith("HOLD-UNENFORCED HM-10: enforcer non-pullable-image-marker lost its refusal")));
  assert.ok(evaluateDeploySet("runtime-balancer", tree.root).some((f) => f.message.includes("unrecorded-image-digest:aivo-runtime-balancer:balancer")));
});

test("a register entry cannot drop its enforcer or claim a scope it lacks", (t) => {
  const tree = treeCopy(t);
  tree.edit(REGISTER, (s) => {
    const doc = JSON.parse(s);
    doc.entries.find((e) => e.id === "HM-10").enforcedBy = ["model-serving-manifests-deployable"];
    doc.entries.find((e) => e.id === "HM-09").enforcedBy = [];
    return JSON.stringify(doc);
  });
  const messages = evaluateTree(tree.root).map((f) => `${f.code} ${f.message}`);
  assert.ok(messages.some((m) => m.startsWith("HOLD-UNENFORCED HM-10: enforcer model-serving-manifests-deployable does not cover")));
  assert.ok(messages.some((m) => m.startsWith("HOLD-UNENFORCED HM-09: names no enforcer")));
});

test("the CLI exits 1 on the held deploy sets and 0 on the register lane", () => {
  const lane = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(lane.status, 0, lane.stdout + lane.stderr);
  assert.match(lane.stdout, /markers hold=\d+ build-input-hold=2 retired=8/);
  const apply = spawnSync(process.execPath, [SCRIPT, "--deployable", "training-campaign-job"], { encoding: "utf8" });
  assert.equal(apply.status, 1);
  assert.match(apply.stdout, /DEPLOY-SET-HELD/);
  const unknown = spawnSync(process.execPath, [SCRIPT, "--deployable", "everything"], { encoding: "utf8" });
  assert.equal(unknown.status, 1);
});
