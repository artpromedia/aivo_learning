import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { acknowledgementFacts, alertAck, buildRecord, gateApprovals, limitsFacts, LOAD_PROFILES, main } from "../ops-drill.mjs";

const root = new URL("../../../", import.meta.url);
const at = "2026-10-13T12:00:00Z";

test("empty and missing HPA observations cannot certify a cost ceiling", () => {
  const empty = { items: [] };
  const result = limitsFacts({ hpaBefore: empty, hpaAfter: empty, podsBefore: empty, podsAfter: empty, windowStart: at });
  assert.ok(result.problems.length > 0);
  assert.notEqual(result.facts?.ceiling_respected, "true");
});

test("served rollback target ID with the wrong digest is a failed record", () => {
  const sha = "a".repeat(40);
  const env = { GITHUB_SHA: sha, GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1", GITHUB_REPOSITORY: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY", GITHUB_WORKFLOW_REF: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/ops-drill-model-rollback.yml@refs/heads/main" };
  const record = buildRecord({ kind: "model-rollback", environment: "staging", candidateSha: sha, manifestSha256: "b".repeat(64), owner: "model-oncall", env, needs: {
    rollback: { result: "success", outputs: { pool: "aivo-tutor", deactivated: "new", activated: "old", from_digest: `sha256:${"1".repeat(64)}`, to_digest: `sha256:${"2".repeat(64)}`, rolled_back_at: at } },
    "serving-gate-after-rollback": { result: "success", outputs: { decision: "GO", bindings: JSON.stringify([{ modelId: "aivo-tutor", deploymentId: "old", artifactDigest: `sha256:${"3".repeat(64)}` }]) } },
  } }).record;
  assert.equal(record.outcome, "failed");
  assert.ok(record.factProblems.includes("serving-gate-not-on-rollback-digest"));
});

test("API acknowledgement with a user reference is not human drill proof", () => {
  const result = acknowledgementFacts({ firedAt: at, incident: { id: "INC123", created_at: at, escalation_policy: { id: "POL123" } }, logEntries: [{ type: "acknowledge_log_entry", created_at: at, channel: { type: "api" }, agent: { type: "user_reference", id: "USR123" } }] });
  assert.equal(result.problem, "acknowledged-by-unverified-channel");
});

test("a reused environment approval cannot declare mitigation", () => {
  const review = (id) => ({ state: "approved", environments: ["staging"], user: { login: `owner-${id}`, id, type: "User" } });
  const result = gateApprovals({ start: [review(1)], mitigated: [review(1), review(2)], environment: "staging", dispatchedBy: "dispatcher", startedAt: at, mitigatedAt: at });
  assert.ok(result.problems.includes("approval-missing:mitigated"));
});

test("the drill scenario receives every committed profile without weakening smoke thresholds", () => {
  let source = readFileSync(new URL("e2e/load/ops-capacity.js", root), "utf8").replace(/^import .*;\n/, "").replace("export const options", "const options").replace("export default smoke;", "globalThis.result = options;");
  const smokeOptions = { scenarios: { smoke: { executor: "ramping-vus", stages: [{ duration: "5s", target: 5 }] } }, thresholds: { http_req_failed: ["rate<0.01"] } };
  for (const [profile, stages] of Object.entries(LOAD_PROFILES)) {
    const context = { __ENV: { DRILL_STAGES: stages }, smokeOptions };
    runInNewContext(source, context);
    assert.equal(JSON.stringify(context.result.scenarios.smoke.stages), JSON.stringify(stages.split(",").map((s) => ({ duration: s.split(":")[0], target: Number(s.split(":")[1]) }))), profile);
    assert.equal(context.result.thresholds, smokeOptions.thresholds);
  }
  const workflow = readFileSync(new URL(".github/workflows/ops-drill-capacity-cost.yml", root), "utf8");
  assert.ok(workflow.includes("e2e/load/ops-capacity.js"));
  assert.ok(!workflow.includes("--stage \"$DRILL_STAGES\""));
});

test("CLI refuses missing credentials without issuing requests", async () => {
  let called = false;
  const code = await main(["manifest", "--candidate-sha", "a".repeat(40)], { env: {}, request: async () => { called = true; }, log: () => {}, error: () => {} });
  assert.equal(code, 3);
  assert.equal(called, false);
});

const paging = (over = {}, logs = null) => async (url) => new Response(JSON.stringify(url.includes("/log_entries") ? { log_entries: logs ?? [
  { type: "acknowledge_log_entry", created_at: at, channel: { type: "website" }, agent: { type: "user_reference", id: "USR123", email: "private@example.test" } },
  { type: "resolve_log_entry", created_at: at },
] } : { incidents: [{ id: "INC123", incident_key: "drill-test", status: "resolved", created_at: at, escalation_policy: { id: "POL123" }, description: "do-not-publish", ...over }] }), { status: 200 });
const pagingInput = { dedupKey: "drill-test", firedAt: at, timeoutMinutes: "1", expectedUser: "USR123", expectedPolicy: "POL123", apiToken: "synthetic-test-token", now: () => Date.parse(at) };

test("capacity CLI accepts canonical numeric output names without allowing output injection", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ops-summary-"));
  try {
    const file = join(dir, "summary.json");
    const out = join(dir, "outputs");
    writeFileSync(file, JSON.stringify({ metrics: { vus_max: { max: 10 }, http_reqs: { rate: 5 }, http_req_duration: { "p(95)": 200, "p(99)": 300 }, http_req_failed: { value: 0 } } }));
    assert.equal(await main(["capacity-summary", "--k6-summary", file, "--profile", "baseline"], { env: { GITHUB_OUTPUT: out }, log: () => {}, error: () => {} }), 0);
    assert.match(readFileSync(out, "utf8"), /^p95_ms=200$/m);
    assert.match(readFileSync(out, "utf8"), /^p99_ms=300$/m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("paging rejects wrong owner, policy and ambiguous provider matches", async () => {
  assert.equal((await alertAck({ ...pagingInput, expectedUser: "USR999", request: paging() })).code, "acknowledged-by-wrong-owner");
  assert.equal((await alertAck({ ...pagingInput, expectedPolicy: "POL999", request: paging() })).code, "page-on-wrong-escalation-policy");
  assert.equal((await alertAck({ ...pagingInput, request: async () => new Response(JSON.stringify({ incidents: [{ incident_key: "drill-test" }, { incident_key: "drill-test" }] })) })).code, "page-lookup-ambiguous");
});

test("unresolved human page remains failed with retained provider observations", async () => {
  let clock = Date.parse(at);
  const r = await alertAck({ ...pagingInput, request: paging({ status: "acknowledged" }), now: () => clock, sleep: async () => { clock += 61_000; } });
  assert.equal(r.exit, 2);
  assert.equal(r.code, "page-not-resolved-within-1m");
  assert.equal(r.observation.incident.id, "INC123");
});

test("CLI retains only closed provider fields and binds their exact bytes into outputs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ops-page-"));
  try {
    const file = join(dir, "provider.json");
    const outputs = join(dir, "outputs");
    const env = { PAGERDUTY_API_TOKEN: "synthetic-test-token", CANDIDATE_SHA: "a".repeat(40), DRILL_ENVIRONMENT: "staging", GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "2", GITHUB_OUTPUT: outputs };
    const code = await main(["alert-ack", "--dedup-key", "drill-test", "--fired-at", at, "--timeout-minutes", "1", "--expected-user", "USR123", "--expected-policy", "POL123", "--observations-out", file], { env, request: paging(), now: pagingInput.now, log: () => {}, error: () => {} });
    assert.equal(code, 0);
    const bytes = readFileSync(file);
    const doc = JSON.parse(bytes);
    assert.equal(doc.outcome, "passed");
    assert.equal(doc.workflowRun.attempt, "2");
    assert.doesNotMatch(bytes.toString(), /synthetic-test-token|private@example|do-not-publish/);
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.ok(readFileSync(outputs, "utf8").includes(`provider_observation_sha256=${digest}`));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
