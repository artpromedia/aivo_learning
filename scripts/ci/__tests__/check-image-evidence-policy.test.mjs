/**
 * check-image-evidence-policy.test.mjs — the adopted image-evidence policy
 * gate (C10) must refuse wrong/stale evidence, a missing signature, an
 * undispositioned High and a policy-blocking vulnerability under --release,
 * keep the training image from inheriting the inference HOLD, stay honest in
 * the default lane, and describe the real repository at HEAD truthfully.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EVIDENCE_KIND,
  RECORD_FILE,
  TEMPLATE_DIR,
  ageDays,
  catalogerExclusionsFromSelection,
  dispositionIssues,
  emitEvidence,
  evaluateAll,
  loadTemplates,
  readPolicy,
  runSelfTest,
  summarizeGrype,
  syntheticEvidence,
  syntheticRecord,
  syntheticTemplates,
  validateEvidence,
} from "../check-image-evidence-policy.mjs";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-image-evidence-policy.mjs");
const NOW = "2026-09-22T00:00:00Z";
const H = (c) => "sha256:" + c.repeat(64);
const codes = (findings) => findings.map((f) => f.code).sort();
const failing = (findings) => findings.filter((f) => f.failing);

test("the self-test passes (planted shapes detected, clean control clean)", () => {
  const self = runSelfTest({ now: NOW });
  assert.deepEqual(self.problems, []);
  assert.ok(self.ok);
});

test("balancer lane accepts the canonical Dockerfile but cannot qualify an unrecorded or unsigned image", () => {
  const record = syntheticRecord();
  const doc = { ...syntheticEvidence(record), lane: "runtime-balancer", image: "ghcr.io/artpromedia/aivo-runtime-balancer",
    dockerfile: "infra/runpod/balancer/Dockerfile" };
  assert.deepEqual(validateEvidence(doc), []);
  assert.ok(validateEvidence({ ...doc, dockerfile: "infra/untrusted/Dockerfile" }).includes("dockerfile:required"));
  assert.ok(validateEvidence({ ...doc, lane: "runtime-proxy" }).includes("dockerfile:required"));
  assert.ok(validateEvidence({ ...doc, signature: { ...doc.signature, verifiedInRun: false } }).length > 0);
  const findings = evaluateAll({ record, templates: syntheticTemplates(record), evidenceDocs: [{ doc, source: "offline-test" }], now: NOW, release: true });
  assert.ok(failing(findings).some((f) => f.code === "EVIDENCE-UNKNOWN-IMAGE"));
});

test("ageDays and instant parsing accept RFC3339 and bare dates, refuse junk", () => {
  assert.equal(Math.round(ageDays("2026-09-12T06:27:25Z", NOW) * 10) / 10, 9.7);
  assert.equal(ageDays("2026-09-08", NOW), 14);
  assert.ok(Number.isNaN(ageDays("yesterday", NOW)));
});

test("release lane refuses a stale scan, default lane reports it as HOLD", () => {
  const record = syntheticRecord({ dbBuilt: "2026-09-01T00:00:00Z" });
  const rel = evaluateAll({ record, templates: syntheticTemplates(record), now: NOW, release: true });
  assert.deepEqual(codes(rel.filter((f) => f.image.startsWith("image"))), ["SCAN-STALE"]);
  assert.ok(rel.every((f) => f.severity === "P0" && f.failing));
  const def = evaluateAll({ record, templates: syntheticTemplates(record), now: NOW, release: false });
  assert.deepEqual(codes(def.filter((f) => f.image.startsWith("image"))), ["SCAN-STALE"]);
  assert.ok(def.every((f) => f.severity === "HOLD" && !f.failing));
});

test("a missing signature, provenance or SBOM refuses under --release", () => {
  const record = syntheticRecord();
  record.image.attestations.signature.identity = null;
  record.image.attestations.provenance.digest = null;
  record.image.attestations.sbom.digest = H("0");
  const rel = evaluateAll({ record, templates: syntheticTemplates(record), now: NOW, release: true });
  assert.deepEqual(codes(rel), ["PROVENANCE-MISSING", "SBOM-MISSING", "SIGNATURE-MISSING"]);
});

test("High findings block until fixed/accepted by the authority with evidence — open entries never cover", () => {
  const open = [{ status: "open", imageDigest: H("a"), package: "cryptography", owner: "security", requiredAction: "bump the pin" }];
  const record = syntheticRecord({ high: 3, status: "HOLD", dispositions: open });
  const rel = evaluateAll({ record, templates: syntheticTemplates(record), now: NOW, release: true });
  const high = rel.find((f) => f.code === "VULN-HIGH-UNDISPOSITIONED");
  assert.ok(high, codes(rel).join());
  assert.match(high.message, /3 of 3 High/);
  assert.match(high.message, /cryptography \(owner: security\)/);
  assert.match(high.message, /self-test inventory/);
  assert.ok(rel.some((f) => f.code === "SECURITY-REVIEW-HOLD"));
  // an acceptance without authority/decidedAt/evidenceRef is a suppression: structural, even by default
  const hollow = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-1", "CVE-2", "CVE-3"] }];
  const def = evaluateAll({ record: syntheticRecord({ high: 3, dispositions: hollow }), templates: syntheticTemplates(record), now: NOW, release: false });
  assert.deepEqual(codes(failing(def)), ["DISPOSITION-INVALID"]);
  const d = dispositionIssues({ dispositions: hollow }, H("a"));
  assert.equal(d.covered, 0);
  // the real thing clears
  const accepted = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-1", "CVE-2", "CVE-3"], authority: "security reviewer", decidedAt: "2026-09-21T00:00:00Z", evidenceRef: "docs/review.md" }];
  const ok = evaluateAll({ record: syntheticRecord({ high: 3, dispositions: accepted }), templates: syntheticTemplates(record), now: NOW, release: true });
  assert.deepEqual(ok, []);
});

test("a Critical is a policy-blocking vulnerability", () => {
  const record = syntheticRecord({ critical: 2 });
  const rel = evaluateAll({ record, templates: syntheticTemplates(record), now: NOW, release: true });
  assert.deepEqual(codes(rel), ["VULN-CRITICAL"]);
});

test("dispositions are keyed by image digest: training never inherits the inference HOLD", () => {
  const held = syntheticRecord({ high: 9, status: "HOLD" });
  const rel = evaluateAll({ record: held, templates: syntheticTemplates(held), now: NOW, release: true });
  assert.deepEqual(codes(rel.filter((f) => f.image.startsWith("trainingImage"))), []);
  assert.ok(rel.some((f) => f.image.startsWith("image") && f.code === "VULN-HIGH-UNDISPOSITIONED"));
  const crossed = syntheticRecord();
  crossed.trainingImage.securityReview.dispositions = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-9"], authority: "x", decidedAt: "2026-09-21", evidenceRef: "y" }];
  const def = evaluateAll({ record: crossed, templates: syntheticTemplates(crossed), now: NOW, release: false });
  assert.deepEqual(codes(failing(def)), ["DISPOSITION-DIGEST-MISMATCH"]);
});

test("evidence documents: wrong digest, wrong source, stale scan, missing signature, unknown image", () => {
  const record = syntheticRecord();
  const templates = syntheticTemplates(record);
  const ev = (o) => [{ doc: syntheticEvidence(record, o), source: "image-evidence.json" }];
  assert.deepEqual(codes(evaluateAll({ record, templates, evidenceDocs: ev({}), now: NOW, release: true })), []);
  assert.deepEqual(codes(evaluateAll({ record, templates, evidenceDocs: ev({ imageDigest: H("e") }), now: NOW, release: true })), ["EVIDENCE-DIGEST-MISMATCH"]);
  // a fresh, not-yet-pinned build is a HOLD in the default lane, never a structural failure
  assert.deepEqual(failing(evaluateAll({ record, templates, evidenceDocs: ev({ imageDigest: H("e") }), now: NOW, release: false })), []);
  assert.deepEqual(codes(failing(evaluateAll({ record, templates, evidenceDocs: ev({ sourceCommit: "d".repeat(40) }), now: NOW }))), ["EVIDENCE-SOURCE-MISMATCH"]);
  const staleScan = { ...syntheticEvidence(record).scan, dbBuilt: "2026-08-01T00:00:00Z" };
  assert.deepEqual(codes(evaluateAll({ record, templates, evidenceDocs: ev({ scan: staleScan }), now: NOW, release: true })), ["SCAN-STALE"]);
  assert.deepEqual(codes(failing(evaluateAll({ record, templates, evidenceDocs: ev({ signature: { tool: "cosign", identity: "", verifiedInRun: true } }), now: NOW }))), ["EVIDENCE-SHAPE"]);
  assert.deepEqual(codes(failing(evaluateAll({ record, templates, evidenceDocs: ev({ image: "ghcr.io/example/other" }), now: NOW }))), ["EVIDENCE-UNKNOWN-IMAGE"]);
  assert.deepEqual(codes(failing(evaluateAll({ record, templates, evidenceDocs: [{ doc: { kind: "nope" }, source: "x" }], now: NOW }))), ["EVIDENCE-SHAPE"]);
});

test("validateEvidence pins the aivo.image-evidence/1 shape", () => {
  const good = syntheticEvidence(syntheticRecord());
  assert.deepEqual(validateEvidence(good), []);
  assert.equal(good.kind, EVIDENCE_KIND);
  const bad = { ...good, imageDigest: "sha256:" + "0".repeat(64), sourceCommit: "main", scan: { ...good.scan, counts: { critical: 0 } } };
  const issues = validateEvidence(bad);
  assert.ok(issues.some((i) => i.startsWith("imageDigest")));
  assert.ok(issues.some((i) => i.startsWith("sourceCommit")));
  assert.ok(issues.some((i) => i.startsWith("scan.counts")));
});

test("emit binds scope, source, base digest and runtime versions; refuses to invent freshness", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "iep-test-"));
  try {
    const w = (n, o) => { const p = path.join(dir, n); writeFileSync(p, JSON.stringify(o)); return p; };
    const scan = w("scan.json", { descriptor: { name: "grype", version: "0.118.0", configuration: { "fail-on-severity": "high" }, timestamp: "2026-09-20T06:30:00Z", db: { built: "2026-09-20T06:00:00Z" } }, matches: [{ vulnerability: { severity: "Critical" } }, { vulnerability: { severity: "High" } }, { vulnerability: { severity: "High" } }, { vulnerability: { severity: "Negligible" } }] });
    const doc = emitEvidence({
      lane: "training", image: "ghcr.io/example/training", imageDigest: H("b"), sourceCommit: "b".repeat(40),
      baseImage: "pytorch/pytorch", baseTag: "2.8.0", baseDigest: H("c"), platform: "linux/amd64", dockerfile: "docker/Dockerfile.ali-training",
      sbom: w("sbom.json", { bomFormat: "CycloneDX", components: [{}] }), syftVersion: "1.51.1", catalogerSelection: "-binary,-dotnet-deps-binary-cataloger,-graalvm-native-image-cataloger,-model",
      scan, provenance: w("prov.json", {}), floor: w("floor.json", { status: "PASS", torch: "2.8.0+cu128", python: "3.11.9", installed: { transformers: "5.17.0", peft: "0.20.0" } }),
      signatureIdentity: "https://github.com/example/repo/", oidcIssuer: "https://token.actions.githubusercontent.com", workflowRun: "https://github.com/example/repo/actions/runs/1", builtAt: "2026-09-20T07:00:00Z",
    });
    assert.deepEqual(validateEvidence(doc), []);
    assert.deepEqual(doc.scan.counts, { critical: 1, high: 2, medium: 0, low: 0, negligible: 1 });
    assert.equal(doc.scan.dbBuilt, "2026-09-20T06:00:00Z");
    assert.equal(doc.scan.failOn, "high");
    assert.deepEqual(doc.sbom.catalogerExclusions, ["binary", "dotnet-deps-binary-cataloger", "graalvm-native-image-cataloger", "model"]);
    assert.deepEqual(doc.runtimeVersions, { python: "3.11.9", torch: "2.8.0+cu128", transformers: "5.17.0", peft: "0.20.0" });
    assert.equal(doc.baseImage.digest, H("c"));
    assert.equal(doc.sourceCommit, "b".repeat(40));
    assert.throws(() => summarizeGrype({ descriptor: { name: "grype" }, matches: [] }), /scan-db-built-unknown/);
    assert.deepEqual(catalogerExclusionsFromSelection(""), []);
    // the CLI form writes the same document
    const out = path.join(dir, "evidence.json");
    execFileSync(process.execPath, [SCRIPT, "emit", "--lane", "training", "--image", "ghcr.io/example/training", "--image-digest", H("b"), "--source-commit", "b".repeat(40), "--base-image", "pytorch/pytorch", "--base-digest", H("c"), "--platform", "linux/amd64", "--dockerfile", "docker/Dockerfile.ali-training", "--sbom", path.join(dir, "sbom.json"), "--syft-version", "1.51.1", "--scan", scan, "--provenance", path.join(dir, "prov.json"), "--floor", path.join(dir, "floor.json"), "--signature-identity", "https://github.com/example/repo/", "--oidc-issuer", "https://token.actions.githubusercontent.com", "--built-at", "2026-09-20T07:00:00Z", "--out", out], { stdio: ["ignore", "pipe", "pipe"] });
    const written = JSON.parse(readFileSync(out, "utf8"));
    assert.deepEqual(validateEvidence(written), []);
    assert.equal(written.scan.digest, doc.scan.digest);
    assert.equal(written.scan.failOn, "high");
    execFileSync(process.execPath, [SCRIPT, "emit", "--lane", "runtime-balancer", "--image", "ghcr.io/example/balancer", "--image-digest", H("b"), "--source-commit", "b".repeat(40), "--base-image", "python", "--base-digest", H("c"), "--platform", "linux/amd64", "--dockerfile", "infra/runpod/balancer/Dockerfile", "--sbom", path.join(dir, "sbom.json"), "--syft-version", "1.51.1", "--scan", scan, "--provenance", path.join(dir, "prov.json"), "--floor", path.join(dir, "floor.json"), "--signature-identity", "https://github.com/example/repo/.github/workflows/model-runtime-balancer-supply-chain.yml@refs/heads/main", "--oidc-issuer", "https://token.actions.githubusercontent.com", "--built-at", "2026-09-20T07:00:00Z", "--out", out], { stdio: ["ignore", "pipe", "pipe"] });
    const balancer = JSON.parse(readFileSync(out, "utf8"));
    assert.deepEqual(validateEvidence(balancer), []);
    assert.equal(balancer.lane, "runtime-balancer");
    assert.equal(balancer.scan.digest, written.scan.digest);
    assert.equal(balancer.scan.failOn, "high");
    assert.deepEqual(balancer.sbom.catalogerExclusions, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("scan threshold comes from Grype configuration, never a hard-coded fallback", () => {
  const base = { name: "grype", db: { built: "2026-10-28T06:23:30Z" } };
  for (const severity of ["critical", "high", "medium", "low", "negligible"]) {
    assert.equal(summarizeGrype({
      descriptor: { ...base, configuration: { "fail-on-severity": severity } },
      matches: [],
    }).failOn, severity);
  }
  for (const configuration of [undefined, {}, { "fail-on-severity": "" }, { "fail-on-severity": "unrecognized" }]) {
    assert.throws(() => summarizeGrype({ descriptor: { ...base, configuration }, matches: [] }), /scan-fail-on-unknown/);
  }
});

test("the real record at HEAD: adopted policy present, default lane green, release lane names only the runtime proxy", () => {
  const record = JSON.parse(readFileSync(RECORD_FILE, "utf8"));
  const { policy, issues } = readPolicy(record);
  assert.deepEqual(issues, []);
  assert.equal(policy.maxScanAgeDaysForRelease, 14);
  const templates = loadTemplates(TEMPLATE_DIR);
  assert.ok(templates.length >= 5);
  const def = evaluateAll({ record, templates, now: NOW, release: false });
  assert.deepEqual(failing(def), [], JSON.stringify(def, null, 1));
  const rel = evaluateAll({ record, templates, now: NOW, release: true });
  // the inference image is the vLLM 0.32.0 rebuild: 0 Critical / 0 High, so the
  // release lane has nothing to hold on it and every template pins its digest
  assert.deepEqual(rel.filter((f) => f.image.startsWith("image (")), [], codes(rel).join());
  assert.equal(record.image.securityReview.status, "PASS");
  assert.equal(record.image.securityReview.observed.high, 0);
  assert.deepEqual(record.image.securityReview.dispositions, []);
  for (const t of templates.filter((t) => t.imageRepository === record.image.name)) assert.equal(t.imageDigest, record.image.imageDigest);
  // the superseded build's HOLD is history, not erased: its dispositions stay open
  const history = record.image.securityReviewHistory;
  const [previous] = history;
  assert.equal(previous.status, "HOLD");
  for (const d of previous.dispositions) assert.equal(d.status, "open");
  // each superseded review names its successor; the newest names the pinned digest
  history.forEach((h, i) =>
    assert.equal(h.supersededBy, i + 1 < history.length ? history[i + 1].imageDigest : record.image.imageDigest),
  );
  // the training image is clean on its own record — it does not inherit anything
  assert.deepEqual(rel.filter((f) => f.image.startsWith("trainingImage")), []);
  // the runtime proxy has attestations but no recorded severity counts: honest, not a pass
  assert.deepEqual(codes(rel.filter((f) => f.image.startsWith("runtimeProxyImage"))), ["SCAN-COUNTS-UNKNOWN"]);
  // judged after the policy window the inference scan goes stale like any other
  const late = evaluateAll({ record, templates, now: "2026-11-15T00:00:00Z", release: true });
  assert.deepEqual(codes(late.filter((f) => f.image.startsWith("image ("))), ["SCAN-STALE"]);
});

test("CLI: --self-test exits 0; default lane exits 0 at HEAD; --release exits 1 at HEAD", () => {
  const self = spawnSync(process.execPath, [SCRIPT, "--self-test"], { encoding: "utf8" });
  assert.equal(self.status, 0, self.stdout + self.stderr);
  const def = spawnSync(process.execPath, [SCRIPT, "--now", NOW, "--quiet"], { encoding: "utf8" });
  assert.equal(def.status, 0, def.stdout + def.stderr);
  const rel = spawnSync(process.execPath, [SCRIPT, "--release", "--now", NOW, "--json"], { encoding: "utf8" });
  assert.equal(rel.status, 1);
  const doc = JSON.parse(rel.stdout);
  assert.ok(doc.summary.failing >= 1);
  assert.ok(doc.findings.some((f) => f.code === "SCAN-COUNTS-UNKNOWN"));
  assert.ok(!doc.findings.some((f) => f.code === "VULN-HIGH-UNDISPOSITIONED"));
});
