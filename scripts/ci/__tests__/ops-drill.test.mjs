// =============================================================================
// ops-drill.test.mjs — g2: the P11 ops-drill producers' shared logic
// (scripts/ci/ops-drill.mjs). Every drill step fails closed: a missing
// credential is BLOCKED_REAL_ENV, an unexpected answer HOLD, an unknown
// outcome is never reported as done, and the record says `passed` only when
// the run's own drill jobs succeeded with complete facts.
//
// Run: node --test scripts/ci/__tests__/ops-drill.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OPS_DRILL_SCHEMA } from "../../release/production-certificate-core.mjs";
import { sha256Hex } from "../candidate-evidence-core.mjs";
import {
  DRILLS, EXIT, LOAD_PROFILES, acknowledgementFacts, alertAck, alertPage, buildRecord, drillPage, gateApprovals, k6Facts, limitsFacts, main,
  measurementsFor, modelRollback, parseApprovals, preflightProblems, recordArtifact, resolveReleaseManifest, rollbackPrecondition,
} from "../ops-drill.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const REPO = "artpromedia/AIVO-LEARNING-ENTERPRISE-READY";
const SHA = "3f2a9c1d".repeat(5);
const OTHER = "0bad0bad".repeat(5);
const MANIFEST = "a".repeat(64);
const NOW = Date.parse("2026-09-24T10:00:00Z");
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const secret = "drill-credential-must-never-appear";
const envFor = (kind, over = {}) => ({ GITHUB_SHA: SHA, GITHUB_RUN_ID: "91000001", GITHUB_RUN_ATTEMPT: "1", GITHUB_REPOSITORY: REPO, GITHUB_WORKFLOW_REF: `${REPO}/${DRILLS[kind].workflowPath}@refs/heads/main`, GITHUB_ACTOR: "release-manager", GITHUB_TRIGGERING_ACTOR: "release-manager", ...over });
/** One Environment review as the gated jobs' `gh api .../approvals | jq` shapes it. */
const review = (login, id, { state = "approved", environment = "staging", type = "User" } = {}) => ({ state, environments: [environment], user: { login, id, type } });
/** The review history each gated job reads right after its own approval (start: one; mitigated: two). */
const mitigationReview = (login, id, options = {}) => review(login, id, { environment: "staging-incident-mitigation", ...options });
const HISTORY = { start: [review("runbook-owner-a", 5101)], mitigated: [review("runbook-owner-a", 5101), mitigationReview("runbook-owner-b", 5102)] };
const json = (status, body) => new Response(JSON.stringify(body), { status });

describe("preflight: the run IS the drill for the candidate", () => {
  test("dispatched from the candidate, from the drill's own file, against an allowed Environment", () => {
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "staging", candidateSha: SHA, env: envFor("model-rollback") }), []);
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "staging", candidateSha: OTHER, env: envFor("model-rollback") }), ["drill-not-dispatched-from-candidate"]);
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "staging", candidateSha: SHA, env: envFor("alert-routing") }), ["drill-workflow-mismatch"]);
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "local-kind", candidateSha: SHA, env: envFor("model-rollback") }), ["drill-environment-invalid"]);
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "staging", candidateSha: "HEAD", env: envFor("model-rollback") }), ["drill-candidate-sha-invalid"]);
    assert.deepEqual(preflightProblems({ kind: "deployment-rollback", environment: "staging", candidateSha: SHA, env: envFor("model-rollback") }), ["drill-kind-unknown:deployment-rollback"]);
  });

  test("the model-rollback drill is staging-only (a production binding rollback would slip behind the P01 post-rollout verdict)", () => {
    assert.deepEqual(DRILLS["model-rollback"].environments, ["staging"]);
    assert.deepEqual(preflightProblems({ kind: "model-rollback", environment: "production", candidateSha: SHA, env: envFor("model-rollback") }), ["drill-environment-invalid"]);
    assert.equal(buildRecord({ kind: "model-rollback", environment: "production", candidateSha: SHA, manifestSha256: MANIFEST, owner: "platform-oncall", needs: {}, env: envFor("model-rollback"), now: NOW }).record, null, "no production record can be built");
  });

  test("each drill workflow offers exactly the Environments its preflight accepts", () => {
    for (const [kind, drill] of Object.entries(DRILLS)) {
      const res = spawnSync("python3", ["-c", "import json,sys,yaml;d=yaml.safe_load(open(sys.argv[1],encoding='utf-8'));print(json.dumps((d.get('on') or d.get(True))['workflow_dispatch']['inputs']['environment']))", join(ROOT, drill.workflowPath)], { encoding: "utf8" });
      assert.equal(res.status, 0, res.stderr);
      const input = JSON.parse(res.stdout);
      assert.equal(input.type, "choice", kind);
      assert.deepEqual([...input.options].sort(), [...drill.environments].sort(), `${drill.workflowPath} offers exactly ${drill.environments.join("/")}`);
      assert.ok(drill.environments.includes(input.default), `${kind}: its default is allowed`);
    }
  });
});

describe("the record: built from the run, passed only when the run's drill jobs succeeded", () => {
  const needs = {
    "model-rollback": () => ({
      preflight: { result: "success" },
      rollback: { result: "success", outputs: { pool: "aivo-tutor", deactivated: "dep-1", activated: "dep-0", from_digest: `sha256:${"1".repeat(64)}`, to_digest: `sha256:${"2".repeat(64)}`, rolled_back_at: iso(NOW - 600_000) } },
      "serving-gate-after-rollback": { result: "success", outputs: { decision: "GO", bindings: JSON.stringify([{ modelId: "aivo-tutor", deploymentId: "dep-0", artifactDigest: `sha256:${"2".repeat(64)}` }]) } },
    }),
    "alert-routing": () => ({ preflight: { result: "success" }, page: { result: "success", outputs: { fired_at: iso(NOW - 900_000), alert_to_page_seconds: "12", acknowledged_by: "user:P1ABCDE", escalation_policy: "PEP0001", acknowledged_at: iso(NOW - 600_000), alert_to_ack_seconds: "300", incident_id: "Q1ABC", resolved_at: iso(NOW - 500_000), provider_observation_sha256: "c".repeat(64) } } }),
    "capacity-cost": () => ({ preflight: { result: "success" }, load: { result: "success", outputs: { profile: "baseline", started_at: iso(NOW - 900_000), vus_max: "10", peak_rps: "9.5", p95_ms: "240", p99_ms: "300", failed_rate: "0", ceiling_respected: "true", hpa_count: "8", max_replicas_seen: "3" } } }),
    "incident-exercise": (history = HISTORY) => ({
      preflight: { result: "success" },
      start: { result: "success", outputs: { started_at: iso(NOW - 3_600_000), runbook: "docs/devops/rollback-runbook.md", scenario: "bad-release-rollback", approvals: JSON.stringify(history.start) } },
      mitigated: { result: "success", outputs: { mitigated_at: iso(NOW - 1_800_000), approvals: JSON.stringify(history.mitigated) } },
    }),
  };
  const build = (kind, over = {}) => buildRecord({ kind, environment: "staging", candidateSha: SHA, manifestSha256: MANIFEST, owner: "platform-oncall", needs: needs[kind](), env: envFor(kind), now: NOW, ...over });

  test("each drill kind produces a passed aivo.ops-drill-record/v1 bound to THIS run", () => {
    for (const kind of Object.keys(DRILLS)) {
      const { record, problems } = build(kind);
      assert.deepEqual(problems, [], kind);
      assert.equal(record.schema, OPS_DRILL_SCHEMA);
      assert.equal(record.drillKind, kind);
      assert.equal(record.outcome, "passed", `${kind}: ${JSON.stringify(record.factProblems)}`);
      assert.equal(record.evidenceClass, "real");
      assert.equal(record.candidateSha, SHA);
      assert.deepEqual(record.workflowRun, { id: "91000001", attempt: 1, path: DRILLS[kind].workflowPath, repository: REPO });
      assert.ok(Date.parse(record.executedAt) < NOW, "executedAt is when the drill ran (inside the run)");
    }
    assert.equal(build("incident-exercise").record.measurements.timeToMitigateSeconds, 1800);
    assert.deepEqual(build("incident-exercise").record.measurements.approvals, {
      dispatchedBy: "release-manager",
      gates: [
        { gate: "start", reviewer: "runbook-owner-a", reviewerId: 5101, reviewerType: "User", effectiveAt: iso(NOW - 3_600_000) },
        { gate: "mitigated", reviewer: "runbook-owner-b", reviewerId: 5102, reviewerType: "User", effectiveAt: iso(NOW - 1_800_000) },
      ],
    }, "who approved each gate, and when that gate took effect");
    assert.deepEqual(build("incident-exercise").record.runbooks, ["docs/devops/rollback-runbook.md"], "a game day names the ONE runbook it exercised");
    assert.equal(build("alert-routing").record.measurements.acknowledgedBy, "user:P1ABCDE");
    assert.deepEqual(recordArtifact("alert-routing"), { name: "ops-drill-alert-routing", file: "ops-drill-record.json" });
  });

  test("a failed drill job, a skipped one or incomplete facts are recorded as failed — never passed", () => {
    const failed = needs["model-rollback"]();
    failed.rollback.result = "failure";
    assert.equal(build("model-rollback", { needs: failed }).record.outcome, "failed");
    const skipped = needs["alert-routing"]();
    skipped.page.result = "skipped";
    assert.equal(build("alert-routing", { needs: skipped }).record.outcome, "failed");
    const noGate = needs["model-rollback"]();
    noGate["serving-gate-after-rollback"].outputs.decision = "HOLD";
    assert.ok(build("model-rollback", { needs: noGate }).record.factProblems.includes("serving-gate-after-rollback-not-go"));
    const ceiling = needs["capacity-cost"]();
    ceiling.load.outputs.ceiling_respected = "false";
    assert.equal(build("capacity-cost", { needs: ceiling }).record.outcome, "failed");
    const injected = needs["incident-exercise"]();
    injected.start.outputs.runbook = "../../etc/passwd";
    assert.equal(build("incident-exercise", { needs: injected }).record.outcome, "failed");
    const human = needs["alert-routing"]();
    human.page.outputs.acknowledged_by = "api";
    assert.equal(build("alert-routing", { needs: human }).record.outcome, "failed");
    const early = needs["incident-exercise"]();
    early.mitigated.outputs.mitigated_at = iso(NOW - 7_200_000);
    assert.equal(build("incident-exercise", { needs: early }).record.outcome, "failed", "mitigated before it started");
    assert.equal(measurementsFor("model-rollback", {}).problems.includes("rollback-facts-invalid"), true);
  });

  test("a game day is passed only when a PERSON other than the dispatcher approved each gate", () => {
    const withHistory = (start, mitigated, over = {}) => build("incident-exercise", { needs: needs["incident-exercise"]({ start, mitigated }), ...over }).record;
    const failedWith = (record, problem) => {
      assert.equal(record.outcome, "failed", problem);
      assert.ok(record.factProblems.includes(problem), `${problem} in ${JSON.stringify(record.factProblems)}`);
    };
    // The verifier's probe: an Environment without required reviewers (staging, which
    // deploy-staging auto-deploys through) — the gates open in seconds, nobody approved.
    failedWith(withHistory([], []), "approval-missing:start");
    failedWith(withHistory([review("runbook-owner-a", 5101)], [review("runbook-owner-a", 5101)]), "approval-missing:mitigated");
    // Approvals of another Environment are not this exercise's.
    failedWith(withHistory([review("runbook-owner-a", 5101, { environment: "production" })], HISTORY.mitigated), "approval-missing:start");
    // A bot / integration approving a gate is not an owner.
    failedWith(withHistory([review("deploy-bot", 9001, { type: "Bot" })], [review("deploy-bot", 9001, { type: "Bot" }), mitigationReview("runbook-owner-b", 5102)]), "approval-by-non-human:start");
    // Self-review: the dispatcher (or whoever re-ran the run) approving their own exercise.
    failedWith(withHistory(HISTORY.start, HISTORY.mitigated, { env: envFor("incident-exercise", { GITHUB_ACTOR: "runbook-owner-b" }) }), "approval-self-review:mitigated");
    failedWith(withHistory(HISTORY.start, HISTORY.mitigated, { env: envFor("incident-exercise", { GITHUB_TRIGGERING_ACTOR: "Runbook-Owner-A" }) }), "approval-self-review:start");
    // A rejection anywhere fails it; a re-run's extra approvals are ambiguous, never counted.
    failedWith(withHistory(HISTORY.start, [...HISTORY.mitigated, review("runbook-owner-c", 5103, { state: "rejected" })]), "approval-rejected");
    failedWith(withHistory([review("runbook-owner-a", 5101), review("runbook-owner-a", 5101)], [...HISTORY.mitigated, review("runbook-owner-a", 5101)]), "approvals-ambiguous:start");
    // The mitigated history must contain the start gate's approval.
    failedWith(withHistory(HISTORY.start, [review("runbook-owner-c", 5103), mitigationReview("runbook-owner-b", 5102)]), "approvals-inconsistent");
    // No review history (the read failed / was removed) is never a pass.
    const unread = needs["incident-exercise"]();
    delete unread.start.outputs.approvals;
    failedWith(build("incident-exercise", { needs: unread }).record, "approvals-unreadable");
    failedWith(withHistory(HISTORY.start, HISTORY.mitigated, { env: envFor("incident-exercise", { GITHUB_ACTOR: "" }) }), "approval-dispatcher-unknown");
  });

  test("the review history is read in a closed shape (no comment, no foreign fields)", () => {
    assert.deepEqual(parseApprovals(JSON.stringify([{ state: "approved", environments: ["staging"], user: { login: "runbook-owner-a", id: 5101, type: "User" }, comment: "ship it" }])), [{ state: "approved", environments: ["staging"], login: "runbook-owner-a", id: 5101, type: "User" }]);
    for (const bad of ["{", "{}", JSON.stringify([{ state: "approved" }]), JSON.stringify([{ state: "maybe", environments: [], user: {} }])]) assert.equal(parseApprovals(bad), null, bad);
    const odd = gateApprovals({ start: JSON.stringify([review("bad login!", 5101)]), mitigated: JSON.stringify([review("bad login!", 5101), mitigationReview("runbook-owner-b", 5102)]), environment: "staging", startedAt: iso(NOW), mitigatedAt: iso(NOW), dispatchedBy: "release-manager" });
    assert.ok(odd.problems.includes("approval-reviewer-unknown:start"), JSON.stringify(odd.problems));
  });

  test("the run identity comes from the Actions environment; invalid inputs build nothing", () => {
    assert.deepEqual(build("model-rollback", { env: envFor("model-rollback", { GITHUB_SHA: OTHER }) }).problems, ["drill-not-dispatched-from-candidate"]);
    assert.deepEqual(build("model-rollback", { manifestSha256: "not-a-digest" }).problems, ["drill-manifest-sha256-invalid"]);
    assert.deepEqual(build("model-rollback", { owner: "Jane Doe <jane@example.com>" }).problems, ["drill-owner-invalid"]);
    assert.deepEqual(build("model-rollback", { env: envFor("model-rollback", { GITHUB_RUN_ID: "" }) }).problems, ["drill-run-id-invalid"]);
    for (const r of [build("model-rollback", { manifestSha256: "x" })]) assert.equal(r.record, null);
  });

  test("the CLI writes the record, and exits non-zero for a failed drill (the run fails too)", async () => {
    const d = mkdtempSync(join(tmpdir(), "g2-record-"));
    try {
      const out = join(d, "ops-drill-record.json");
      const args = ["record", "--kind", "alert-routing", "--environment", "production", "--candidate-sha", SHA, "--manifest-sha256", MANIFEST, "--owner", "platform-oncall", "--out", out];
      const quiet = { log: () => {}, error: () => {}, now: () => NOW };
      assert.equal(await main(args, { ...quiet, env: { ...envFor("alert-routing"), NEEDS_JSON: JSON.stringify(needs["alert-routing"]()) } }), EXIT.OK);
      assert.equal(JSON.parse(readFileSync(out, "utf8")).outcome, "passed");
      const bad = needs["alert-routing"]();
      bad.page.result = "failure";
      assert.equal(await main(args, { ...quiet, env: { ...envFor("alert-routing"), NEEDS_JSON: JSON.stringify(bad) } }), EXIT.HOLD);
      assert.equal(JSON.parse(readFileSync(out, "utf8")).outcome, "failed", "the failed drill is still published — as failed");
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});

describe("model rollback through the deployed route", () => {
  const page = (over = {}) => ({ kind: "aivo.operator-status.page/1", items: [{ deploymentId: "dep-1", modelId: "aivo-tutor", active: true, stage: "canary", artifactDigest: `sha256:${"1".repeat(64)}`, rollback: { rollbackAvailable: true, rollbackTarget: { deploymentId: "dep-0", artifactDigest: `sha256:${"2".repeat(64)}` } }, ...over }] });

  test("preconditions: the named deployment is the pool's ACTIVE traffic binding with an available rollback target", () => {
    assert.deepEqual(rollbackPrecondition(page(), { pool: "aivo-tutor", deploymentId: "dep-1" }).target.deploymentId, "dep-0");
    for (const [p, code] of [
      [page(), "rollback-precondition:binding-not-active", { deploymentId: "dep-9" }],
      [page({ modelId: "aivo-reasoner" }), "rollback-precondition:binding-of-another-pool"],
      [page({ stage: "shadow" }), "rollback-precondition:not-an-active-traffic-binding"],
      [page({ active: false }), "rollback-precondition:not-an-active-traffic-binding"],
      [page({ rollback: { rollbackAvailable: false, rollbackTarget: null } }), "rollback-precondition:no-rollback-target"],
      [{ items: "nope" }, "rollback-precondition:status-unreadable"],
    ].map(([doc, c, o]) => [rollbackPrecondition(doc, { pool: "aivo-tutor", deploymentId: "dep-1", ...(o ?? {}) }), c])) {
      assert.equal(p.problem, code);
    }
  });

  test("ONE rollback call with the rollback identity; its receipt must name exactly the binding and its target", async () => {
    const calls = [];
    const request = async (url, options) => {
      calls.push({ url, method: options.method, auth: options.headers.authorization });
      if (url.includes("/status/deployments")) return json(200, page());
      return json(200, { rolledBack: true, deactivated: "dep-1", activated: "dep-0" });
    };
    const r = await modelRollback({ gatewayUrl: "http://127.0.0.1:1234/", pool: "aivo-tutor", deploymentId: "dep-1", readToken: "READ", rollbackToken: "ROLLBACK", request, now: () => NOW });
    assert.equal(r.exit, EXIT.OK, r.code);
    assert.deepEqual(r.facts, { pool: "aivo-tutor", deactivated: "dep-1", activated: "dep-0", from_digest: `sha256:${"1".repeat(64)}`, to_digest: `sha256:${"2".repeat(64)}`, rolled_back_at: new Date(NOW).toISOString() });
    assert.deepEqual(calls.map((c) => [c.method, c.auth]), [["GET", "Bearer READ"], ["POST", "Bearer ROLLBACK"]], "each identity only for its own call");
    assert.match(calls[1].url, /\/api\/model-serving\/internal\/deployments\/dep-1\/rollback$/);
    assert.ok(!JSON.stringify(r).includes("ROLLBACK") && !JSON.stringify(r).includes("READ"));
  });

  test("fails closed: no identity, a refused/foreign receipt, an unknown outcome — never reported as rolled back", async () => {
    const status = async (url) => (url.includes("/status/") ? json(200, page()) : null);
    assert.equal((await modelRollback({ gatewayUrl: "http://x", pool: "aivo-tutor", deploymentId: "dep-1", readToken: null, rollbackToken: "R" })).exit, EXIT.BLOCKED_REAL_ENV);
    const cases = [
      [async (u) => (await status(u)) ?? json(409, { detail: { error: "rollback_rejected", issues: ["rollback-target-scorecard:scorecard-unverified"] } }), /^rollback-refused:409:rollback-target-scorecard:scorecard-unverified$/],
      [async (u) => (await status(u)) ?? json(200, { rolledBack: true, deactivated: "dep-1", activated: "dep-other" }), /^rollback-refused:200$/],
      [async (u) => (await status(u)) ?? json(200, { rolledBack: false }), /^rollback-refused:200$/],
      [async (u) => { if (await status(u)) return status(u); throw new Error("socket hang up"); }, /^rollback-outcome-unknown$/],
      [async (u) => (await status(u)) ?? new Response("<html>", { status: 502 }), /^rollback-response-unreadable:502$/],
      [async () => json(401, { detail: { reason: "scope-not-granted" } }), /^rollback-precondition:status-http-401$/],
    ];
    for (const [request, code] of cases) {
      const r = await modelRollback({ gatewayUrl: "http://x", pool: "aivo-tutor", deploymentId: "dep-1", readToken: "R", rollbackToken: "W", request, now: () => NOW });
      assert.equal(r.exit, EXIT.HOLD);
      assert.match(r.code, code);
      assert.equal(r.facts, undefined);
    }
    assert.equal((await modelRollback({ gatewayUrl: "http://x", pool: "gpt-4o", deploymentId: "dep-1", readToken: "R", rollbackToken: "W" })).code, "rollback-input-invalid");
  });
});

describe("alert routing: one synthetic page, the paging provider's own record of its owner", () => {
  test("the page is an unmistakable, data-free [DRILL] critical with a per-run dedup key", () => {
    const { body, dedupKey } = drillPage({ environment: "production", candidateSha: SHA, runId: "91000001", runAttempt: "2", now: NOW });
    assert.equal(body.severity, "critical", "info is never paged");
    assert.match(body.title, /^\[DRILL\] synthetic page/);
    assert.equal(body.service, "ops-drill");
    assert.deepEqual(Object.keys(body.context).sort(), ["candidateSha", "drill", "environment", "runId"]);
    assert.equal(dedupKey, `ops-drill:${body.title}`);
    assert.match(dedupKey, /run 91000001\.2$/);
  });

  test("delivery to the paging provider is required; no route credential is BLOCKED_REAL_ENV", async () => {
    const seen = [];
    const ok = async (url, o) => {
      seen.push({ url, headers: o.headers, body: JSON.parse(o.body) });
      return json(200, { delivered: ["pagerduty", "slack"], accepted: 2 });
    };
    const r = await alertPage({ baseUrl: "http://127.0.0.1:9", environment: "production", candidateSha: SHA, runId: "91000001", runAttempt: "1", serviceToken: secret, request: ok, now: () => NOW });
    assert.equal(r.exit, EXIT.OK);
    assert.equal(seen[0].url, "http://127.0.0.1:9/api/alerts/page");
    assert.equal(seen[0].headers["x-service-token"], secret);
    assert.ok(!JSON.stringify(r).includes(secret));
    assert.equal((await alertPage({ baseUrl: "http://x", environment: "production", candidateSha: SHA, runId: "1", runAttempt: "1", serviceToken: "", request: ok })).exit, EXIT.BLOCKED_REAL_ENV);
    const slackOnly = await alertPage({ baseUrl: "http://x", environment: "production", candidateSha: SHA, runId: "1", runAttempt: "1", serviceToken: secret, request: async () => json(200, { delivered: ["slack"] }), now: () => NOW });
    assert.deepEqual([slackOnly.exit, slackOnly.code], [EXIT.HOLD, "alert-not-delivered:200:slack"]);
    const failed = await alertPage({ baseUrl: "http://x", environment: "production", candidateSha: SHA, runId: "1", runAttempt: "1", serviceToken: secret, request: async () => json(502, { error: "all configured channels failed" }), now: () => NOW });
    assert.equal(failed.code, "alert-not-delivered:502:none");
  });

  test("ownership is a PERSON acknowledging the page on the route's escalation policy", () => {
    const fired = iso(NOW - 600_000);
    const incident = { id: "Q1ABC", created_at: iso(NOW - 590_000), escalation_policy: { id: "PEP0001" } };
    const ack = (agent) => [{ type: "trigger_log_entry", created_at: iso(NOW - 590_000) }, { type: "acknowledge_log_entry", created_at: iso(NOW - 300_000), channel: { type: "website" }, agent }];
    assert.deepEqual(acknowledgementFacts({ incident, logEntries: ack({ type: "user_reference", id: "P1ABCDE" }), firedAt: fired }), { alertToPageSeconds: 10, acknowledgedBy: "user:P1ABCDE", policy: "PEP0001", acknowledgedAt: new Date(NOW - 300_000).toISOString(), alertToAckSeconds: 300 });
    assert.equal(acknowledgementFacts({ incident, logEntries: ack({ type: "service_reference", id: "PSVC001" }), firedAt: fired }).problem, "acknowledged-by-non-human");
    assert.equal(acknowledgementFacts({ incident, logEntries: [], firedAt: fired }).pending, true);
    assert.equal(acknowledgementFacts({ incident: { ...incident, escalation_policy: null }, logEntries: [], firedAt: fired }).problem, "page-owner-unknown");
    assert.equal(acknowledgementFacts({ incident: { ...incident, created_at: iso(NOW - 3_600_000) }, logEntries: [], firedAt: fired }).problem, "page-time-inconsistent", "an older incident is not this page");
  });

  test("waits for the acknowledgement with a READ-ONLY key; a timeout or no key never passes", async () => {
    let clock = NOW;
    const incident = { id: "Q1ABC", incident_key: "ops-drill:[DRILL] x", status: "resolved", created_at: iso(NOW + 5_000), escalation_policy: { id: "PEP0001" } };
    let acked = false;
    const auth = [];
    const request = async (url, o) => {
      auth.push(o.headers.authorization);
      if (url.includes("/log_entries")) return json(200, { log_entries: acked ? [{ type: "acknowledge_log_entry", created_at: iso(clock), channel: { type: "website" }, agent: { type: "user_reference", id: "P1ABCDE" } }, { type: "resolve_log_entry", created_at: iso(clock) }] : [] });
      return json(200, { incidents: [incident] });
    };
    const sleep = async (ms) => {
      clock += ms;
      if (clock > NOW + 60_000) acked = true;
    };
    const owner = { expectedUser: "P1ABCDE", expectedPolicy: "PEP0001" };
    const ok = await alertAck({ ...owner, dedupKey: "ops-drill:[DRILL] x", firedAt: iso(NOW), timeoutMinutes: "15", apiToken: secret, request, now: () => clock, sleep, pollMs: 15_000 });
    assert.equal(ok.exit, EXIT.OK, ok.code);
    assert.equal(ok.facts.acknowledged_by, "user:P1ABCDE");
    assert.equal(ok.facts.alert_to_page_seconds, "5");
    assert.ok(auth.every((a) => a === `Token token=${secret}`));
    assert.ok(!JSON.stringify(ok).includes(secret));
    clock = NOW;
    acked = false;
    const never = await alertAck({ ...owner, dedupKey: "k", firedAt: iso(NOW), timeoutMinutes: "1", apiToken: secret, request: async (u) => (u.includes("/log_entries") ? json(200, { log_entries: [] }) : json(200, { incidents: [{ ...incident, incident_key: "k" }] })), now: () => clock, sleep: async (ms) => { clock += ms; }, pollMs: 15_000 });
    assert.deepEqual([never.exit, never.code], [EXIT.HOLD, "page-not-acknowledged-within-1m"]);
    clock = NOW;
    const lost = await alertAck({ ...owner, dedupKey: "k", firedAt: iso(NOW), timeoutMinutes: "1", apiToken: secret, request: async () => json(200, { incidents: [] }), now: () => clock, sleep: async (ms) => { clock += ms; } });
    assert.equal(lost.code, "page-not-found-within-1m");
    clock = NOW;
    const denied = await alertAck({ ...owner, dedupKey: "k", firedAt: iso(NOW), timeoutMinutes: "1", apiToken: secret, request: async () => json(401, {}), now: () => clock, sleep: async (ms) => { clock += ms; } });
    assert.equal(denied.code, "paging-api-http-401-within-1m");
    assert.equal((await alertAck({ dedupKey: "k", firedAt: iso(NOW), timeoutMinutes: "15", apiToken: "" })).exit, EXIT.BLOCKED_REAL_ENV);
    assert.equal((await alertAck({ dedupKey: "k", firedAt: iso(NOW), timeoutMinutes: "600", apiToken: secret })).code, "ack-input-invalid");
  });
});

describe("capacity and cost limits", () => {
  test("peak load from k6's summary export; the committed profiles are bounded", () => {
    assert.deepEqual(k6Facts({ metrics: { vus_max: { max: 50 }, http_reqs: { rate: 41.23456 }, http_req_duration: { "p(95)": 312.5, "p(99)": 400 }, http_req_failed: { value: 0 } } }), { vus_max: 50, peak_rps: 41.235, p95_ms: 312.5, p99_ms: 400, failed_rate: 0 });
    assert.ok(Object.values(k6Facts({ metrics: {} })).every((v) => v === null));
    for (const stages of Object.values(LOAD_PROFILES)) assert.match(stages, /^(\d+[sm]:\d{1,3},)*\d+[sm]:0$/, "ramps down to zero");
  });

  test("the ceiling held: within maxReplicas, not saturated wanting more, no restart or OOM kill in the window", () => {
    const hpa = (current, max = 10, limited = false) => ({ items: [{ metadata: { name: "web-learner" }, spec: { maxReplicas: max }, status: { currentReplicas: current, conditions: limited ? [{ type: "ScalingLimited", status: "True", reason: "TooManyReplicas" }] : [] } }] });
    const pods = (restarts = 0, oomAt = null) => ({ items: [{ metadata: { name: "web-learner-abc" }, status: { containerStatuses: [{ name: "app", restartCount: restarts, lastState: oomAt ? { terminated: { reason: "OOMKilled", finishedAt: oomAt } } : {} }] } }] });
    const start = iso(NOW - 600_000);
    const ok = limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(6), podsBefore: pods(), podsAfter: pods(), windowStart: start });
    assert.deepEqual(ok, { problems: [], facts: { ceiling_respected: "true", hpa_count: "1", max_replicas_seen: "6" } });
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(10, 10, true), podsBefore: pods(), podsAfter: pods(), windowStart: start }).problems, ["hpa-at-ceiling-wanting-more:web-learner"]);
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(11, 10), podsBefore: pods(), podsAfter: pods(), windowStart: start }).problems, ["hpa-above-ceiling:web-learner"]);
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(3), podsBefore: pods(0), podsAfter: pods(1), windowStart: start }).problems, ["container-restarted:web-learner-abc/app"]);
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(3), podsBefore: pods(0, iso(NOW - 900_000)), podsAfter: pods(0, iso(NOW - 60_000)), windowStart: start }).problems, ["container-oom-killed:web-learner-abc/app"]);
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(3), podsBefore: pods(0, iso(NOW - 900_000)), podsAfter: pods(0, iso(NOW - 900_000)), windowStart: start }).problems, [], "an OOM kill before the window is not this load's");
    assert.deepEqual(limitsFacts({ hpaBefore: null, hpaAfter: hpa(3), podsBefore: pods(), podsAfter: pods(), windowStart: start }).problems, ["limits-observation-unreadable"]);
    assert.deepEqual(limitsFacts({ hpaBefore: hpa(2), hpaAfter: hpa(3), podsBefore: pods(), podsAfter: pods(), windowStart: "later" }).problems, ["limits-window-unknown"]);
  });
});

describe("the release manifest the drill ran (deploy-production's own selection rule)", () => {
  const manifest = (commit = SHA) => Buffer.from(`${JSON.stringify({ schemaVersion: 1, commit, images: {} }, null, 2)}\n`);
  const client = ({ runs, artifacts, zips, fail = false }) => ({
    getJson: async () => {
      if (fail) throw new Error("HTTP 502");
      return { workflow_runs: runs };
    },
    listAll: async (path) => ({ items: artifacts[path.split("/").at(-2)] ?? [], complete: true }),
    downloadArtifactZip: async (_repo, id) => zips[id],
  });
  // A minimal stored-entry zip of one file.
  function zipOf(name, bytes) {
    const nameBuf = Buffer.from(name);
    const crc = (() => {
      let c = ~0;
      for (const b of bytes) {
        c ^= b;
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
      return ~c >>> 0;
    })();
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16); central.writeUInt32LE(bytes.length, 20); central.writeUInt32LE(bytes.length, 24); central.writeUInt16LE(nameBuf.length, 28);
    const end = Buffer.alloc(22);
    const cdOffset = local.length + nameBuf.length + bytes.length;
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length + nameBuf.length, 12); end.writeUInt32LE(cdOffset, 16);
    return Buffer.concat([local, nameBuf, bytes, central, nameBuf, end]);
  }
  const run = (id, started) => ({ id, head_sha: SHA, conclusion: "success", path: ".github/workflows/build-artifacts.yml", repository: { full_name: REPO }, run_started_at: started });
  const both = (id, zipId) => [{ id: zipId, name: "release-manifest", expired: false, workflow_run: { id } }, { id: zipId + 1, name: "agent-certification-scorecard", expired: false, workflow_run: { id } }];
  const args = { repository: REPO, sha: SHA, buildWorkflowId: 302784704, buildWorkflowPath: ".github/workflows/build-artifacts.yml" };

  test("the newest successful build with BOTH artifacts; the sha256 of release-manifest.json", async () => {
    const bytes = manifest();
    const c = client({ runs: [run(1, "2026-09-23T10:00:00Z"), run(2, "2026-09-23T12:00:00Z"), run(3, "2026-09-23T14:00:00Z")], artifacts: { 1: both(1, 10), 2: both(2, 20), 3: [{ id: 30, name: "release-manifest", expired: false, workflow_run: { id: 3 } }] }, zips: { 20: zipOf("release-manifest.json", bytes), 10: zipOf("release-manifest.json", manifest()) } });
    assert.deepEqual(await resolveReleaseManifest({ client: c, ...args }), { sha256: sha256Hex(bytes), buildRunId: "2" }, "run 3 lacks the scorecard; run 2 is the newest deployable");
  });

  test("never a guess: a foreign commit, no deployable build or a failed lookup is a named problem", async () => {
    const c = client({ runs: [run(2, "2026-09-23T12:00:00Z")], artifacts: { 2: both(2, 20) }, zips: { 20: zipOf("release-manifest.json", manifest(OTHER)) } });
    assert.deepEqual(await resolveReleaseManifest({ client: c, ...args }), { problem: "release-manifest-commit-mismatch" });
    assert.deepEqual(await resolveReleaseManifest({ client: client({ runs: [], artifacts: {}, zips: {} }), ...args }), { problem: "release-manifest-no-deployable-build" });
    assert.deepEqual(await resolveReleaseManifest({ client: client({ fail: true }), ...args }), { problem: "release-manifest-build-lookup-failed" });
    assert.deepEqual(await resolveReleaseManifest({ client: client({ runs: [{ ...run(2, "x"), path: ".github/workflows/other.yml" }], artifacts: { 2: both(2, 20) }, zips: {} }), ...args }), { problem: "release-manifest-no-deployable-build" }, "a same-SHA run of another workflow never counts");
    assert.deepEqual(await resolveReleaseManifest({ client: client({ runs: [], artifacts: {}, zips: {} }), ...args, buildWorkflowId: undefined }), { problem: "release-manifest-build-workflow-unknown" });
  });

  test("the CLI needs a token (BLOCKED_REAL_ENV without one) and prints no secret", async () => {
    const logs = [];
    const out = (l) => logs.push(String(l));
    assert.equal(await main(["manifest", "--candidate-sha", SHA], { env: { GITHUB_REPOSITORY: REPO }, log: out, error: out }), EXIT.BLOCKED_REAL_ENV);
    const d = mkdtempSync(join(tmpdir(), "g2-out-"));
    try {
      const gh = join(d, "out");
      writeFileSync(gh, "");
      const code = await main(["alert-page", "--base-url", "http://127.0.0.1:9", "--environment", "production", "--candidate-sha", SHA], {
        env: { ...envFor("alert-routing"), GITHUB_OUTPUT: gh, ALERTS_PROXY_SERVICE_TOKEN: secret }, request: async () => json(200, { delivered: ["pagerduty"] }), now: () => NOW, log: out, error: out,
      });
      assert.equal(code, EXIT.OK);
      const outputs = readFileSync(gh, "utf8");
      assert.match(outputs, /^fired_at=.*\ndedup_key=ops-drill:\[DRILL\] synthetic page .*\ndelivered=pagerduty\n$/);
      assert.ok(!outputs.includes(secret) && !logs.join("\n").includes(secret));
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});
