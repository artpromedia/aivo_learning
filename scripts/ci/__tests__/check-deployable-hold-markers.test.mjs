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
  evaluateDeploySet,
  evaluateTree,
  markersInFile,
  runSelfTest,
} from "../check-deployable-hold-markers.mjs";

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
  assert.ok(balancer.includes("runtime-balancer: ungoverned-first-party-image:aivo-runtime-balancer:balancer"));
  const base = held("model-serving-base");
  assert.ok(base.some((m) => m.includes("placeholder-deployment-id:aivo-ali-binding-tutor-a")));
  assert.ok(base.some((m) => m.includes("placeholder-binding-value:aivo-ali-release-target-tutor-a:release-target.json#modelVersion")));
  assert.deepEqual(Object.keys(DEPLOY_SETS).sort(), ["model-serving-base", "netpol-conformance", "runtime-balancer", "training-campaign-job"]);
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
  assert.deepEqual(codes(findings), ["HOLD-UNENFORCED"]);
  assert.ok(findings.every((f) => f.message.startsWith("HM-09")));
  const balancer = treeCopy(t);
  balancer.edit("infra/runpod/balancer/k8s.yaml", (s) => s.replace("--deployable runtime-balancer", "--deployable"));
  assert.ok(evaluateTree(balancer.root).some((f) => f.code === "HOLD-UNENFORCED" && f.message.startsWith("HM-10")));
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
