import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { acknowledgementFacts, buildRecord, gateApprovals, limitsFacts, LOAD_PROFILES, main } from "../ops-drill.mjs";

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
