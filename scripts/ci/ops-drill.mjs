#!/usr/bin/env node
// =============================================================================
// ops-drill.mjs — the P11 operations-drill PRODUCERS' shared logic (g2).
//
// Four dispatch-only, Environment-gated workflows perform a real, controlled
// drill and publish ONE aivo.ops-drill-record/v1 document as the artifact
// `ops-drill-<kind>` (file ops-drill-record.json) of their own run:
//
//   model-rollback     .github/workflows/ops-drill-model-rollback.yml
//   alert-routing      .github/workflows/ops-drill-alert-routing.yml
//   capacity-cost      .github/workflows/ops-drill-capacity-cost.yml
//   incident-exercise  .github/workflows/ops-drill-incident-exercise.yml
//
// docs/release/production-certificate-requirements.json declares each as the
// producer of its ops.* condition: the certificate counts a record ONLY as the
// bytes of that artifact, read from a run of that workflow on the candidate
// commit, dispatched with the drill's inputs (run title), with the drill's
// jobs green — and derives the measurements from that run. Nothing here marks
// a drill executed: a record exists only because a run executed it, and its
// outcome is `passed` only when every drill job of that run succeeded.
//
// The record is built from the Actions environment (GITHUB_SHA / RUN_ID /
// RUN_ATTEMPT / WORKFLOW_REF / REPOSITORY — never from flags) and from the
// drill jobs' outputs (`toJSON(needs)`), each read in a closed shape. Nothing
// secret is ever an input or an output: service tokens and API keys are read
// from the environment of the ONE step that uses them and never printed.
//
// Subcommands (exit 0 ok, 2 HOLD / refused, 3 BLOCKED_REAL_ENV — a missing
// credential or prerequisite, never a pass):
//   preflight        --kind K --environment E --candidate-sha S
//   manifest         --candidate-sha S                                                                    (env GH_TOKEN, actions:read)
//   record          --kind K --environment E --candidate-sha S --manifest-sha256 M --owner O --out F   (env NEEDS_JSON; GITHUB_ACTOR / GITHUB_TRIGGERING_ACTOR for the game day's no-self-review rule)
//   model-rollback   --gateway-url U --pool P --deployment-id D --read-token-file F --rollback-token-file F
//   alert-page       --base-url U --environment E --candidate-sha S                                       (env ALERTS_PROXY_SERVICE_TOKEN)
//   alert-ack        --dedup-key K --fired-at T --timeout-minutes M                                       (env PAGERDUTY_API_TOKEN)
//   capacity-summary --k6-summary F --profile P
//   limits-check     --before F --after F --pods-before F --pods-after F --window-start T
// =============================================================================

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Hex } from "./candidate-evidence-core.mjs";
import { createGitHubClient, pickZipEntry, readZipEntries } from "./candidate-evidence-github.mjs";
import { OPS_DRILL_SCHEMA } from "../release/production-certificate-core.mjs";

export const EXIT = Object.freeze({ OK: 0, HOLD: 2, BLOCKED_REAL_ENV: 3 });
/** The artifact each drill run publishes its record as (the certificate producer's artifact). */
export const recordArtifact = (kind) => Object.freeze({ name: `ops-drill-${kind}`, file: "ops-drill-record.json" });

/**
 * Each drill: its producer workflow, the Environments it may target, the jobs
 * that perform it (their success is the outcome) and how its measurements are
 * read from those jobs' outputs.
 */
export const DRILLS = Object.freeze({
  "model-rollback": {
    workflowPath: ".github/workflows/ops-drill-model-rollback.yml",
    // STAGING ONLY: a binding rollback changes what production serves, and the
    // P01 postRolloutQuiescence watch list does not name this workflow yet (it
    // has no workflow id until it is on main). Production is allowed only once
    // it is watched there (production-mutation-graph.test.mjs enforces this).
    environments: ["staging"],
    drillJobs: ["rollback", "serving-gate-after-rollback"],
    runbooks: ["docs/aivo-model-program/ROLLBACK_RUNBOOK.md"],
  },
  "alert-routing": {
    workflowPath: ".github/workflows/ops-drill-alert-routing.yml",
    environments: ["staging", "production"],
    drillJobs: ["page"],
    runbooks: ["infra/prometheus/aivo-slo-alerts.yaml", "infra/k8s/ops-alerts-external-monitor.yaml", "scripts/deploy/configure-pagerduty.sh"],
  },
  "capacity-cost": {
    workflowPath: ".github/workflows/ops-drill-capacity-cost.yml",
    environments: ["staging", "production"],
    drillJobs: ["load"],
    runbooks: ["docs/aivo-model-program/CAPACITY_QUALIFICATION.md"],
  },
  "incident-exercise": {
    workflowPath: ".github/workflows/ops-drill-incident-exercise.yml",
    environments: ["staging", "production"],
    drillJobs: ["start", "mitigated"],
    runbooks: [
      "docs/devops/production-deployment-runbook.md",
      "docs/devops/rollback-runbook.md",
      "docs/devops/db-rollback-runbook.md",
      "docs/runbooks/district-dashboard-outage.md",
      "docs/runbooks/dsar-export-credential-exposure.md",
      "docs/runbooks/verification-email-not-received.md",
    ],
  },
});

/** Capacity load profiles: k6 --stage overrides of e2e/load/k6-smoke.js (thresholds unchanged). */
export const LOAD_PROFILES = Object.freeze({
  baseline: "30s:10,3m:10,30s:0",
  "pilot-peak": "1m:50,5m:50,1m:0",
  "classroom-burst": "30s:100,5m:100,1m:0",
});

const SHA40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const SAFE_ID = /^[A-Za-z0-9_.:-]{1,128}$/;
const ROLE = /^[a-z][a-z0-9-]{1,63}$/;
const POOL = /^aivo-[a-z]+$/;
const PD_ID = /^[A-Z0-9]{2,32}$/;
/** A GitHub login (the approvals API's user.login). */
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const iso = (ms) => new Date(ms).toISOString();
const instant = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && Number.isFinite(Date.parse(v)) ? v : null);
const count = (v) => (Number.isFinite(Number(v)) && String(v).trim() !== "" && Number(v) >= 0 ? Number(v) : null);

// ── preflight ────────────────────────────────────────────────────────────────

/**
 * The run IS the drill for the candidate: dispatched from the candidate's own
 * commit (the certificate binds run.head_sha), from the drill's workflow file,
 * against an Environment the drill may target.
 */
export function preflightProblems({ kind, environment, candidateSha, env }) {
  const problems = [];
  const drill = DRILLS[kind];
  if (!drill) return [`drill-kind-unknown:${SAFE_ID.test(String(kind)) ? kind : "invalid"}`];
  if (!drill.environments.includes(environment)) problems.push("drill-environment-invalid");
  if (!SHA40.test(String(candidateSha ?? ""))) problems.push("drill-candidate-sha-invalid");
  else if (candidateSha !== env.GITHUB_SHA) problems.push("drill-not-dispatched-from-candidate");
  const ref = String(env.GITHUB_WORKFLOW_REF ?? "");
  if (!ref.startsWith(`${env.GITHUB_REPOSITORY}/${drill.workflowPath}@`)) problems.push("drill-workflow-mismatch");
  return problems;
}

// ── the release manifest the drill ran ───────────────────────────────────────

/**
 * The candidate's release manifest by deploy-production's own rule: the
 * NEWEST successful Build & Publish run (the P01 policy's pinned workflow id)
 * for the SHA whose unexpired artifacts include BOTH release-manifest and
 * agent-certification-scorecard. Returns the sha256 of release-manifest.json
 * (what the certificate compares to the promoted manifest) or a closed
 * problem — a drill never runs without knowing the release it exercises.
 */
export async function resolveReleaseManifest({ client, repository, sha, buildWorkflowId, buildWorkflowPath }) {
  if (!SHA40.test(String(sha))) return { problem: "release-manifest-candidate-invalid" };
  if (!(Number.isInteger(buildWorkflowId) && buildWorkflowId > 0)) return { problem: "release-manifest-build-workflow-unknown" };
  let runs;
  try {
    const data = await client.getJson(`/repos/${repository}/actions/workflows/${buildWorkflowId}/runs?head_sha=${sha}&status=success&per_page=20&exclude_pull_requests=true`);
    runs = (Array.isArray(data?.workflow_runs) ? data.workflow_runs : [])
      .filter((r) => r?.head_sha === sha && r.conclusion === "success" && r.path === buildWorkflowPath && r.repository?.full_name === repository)
      .sort((x, y) => Date.parse(y.run_started_at ?? y.created_at) - Date.parse(x.run_started_at ?? x.created_at));
  } catch {
    return { problem: "release-manifest-build-lookup-failed" };
  }
  for (const run of runs) {
    let manifest;
    try {
      const { items } = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/artifacts`, "artifacts", { maxPages: 3 });
      const live = items.filter((x) => x?.expired !== true && x?.workflow_run?.id === run.id);
      manifest = live.find((x) => x.name === "release-manifest");
      if (!manifest || !live.some((x) => x.name === "agent-certification-scorecard")) continue;
      const zip = await client.downloadArtifactZip(repository, manifest.id);
      const bytes = pickZipEntry(readZipEntries(zip), "release-manifest.json");
      const doc = JSON.parse(bytes.toString("utf8"));
      if (doc?.schemaVersion !== 1 || doc.commit !== sha) return { problem: "release-manifest-commit-mismatch" };
      return { sha256: sha256Hex(bytes), buildRunId: String(run.id) };
    } catch {
      return { problem: "release-manifest-download-failed" };
    }
  }
  return { problem: "release-manifest-no-deployable-build" };
}

// ── the record ───────────────────────────────────────────────────────────────

const outputsOf = (needs, job) => (isObject(needs?.[job]?.outputs) ? needs[job].outputs : {});
const resultOf = (needs, job) => needs?.[job]?.result ?? "missing";

// ── the game day's Environment approvals ─────────────────────────────────────

/**
 * This run's Environment review history as a gated job read it
 * (GET /repos/{repo}/actions/runs/{id}/approvals, shaped by the workflow to
 * [{state, environments: [name], user: {login, id, type}}]); null when it is
 * not that shape. The free-text review comment is never carried.
 */
export function parseApprovals(raw) {
  let doc;
  try {
    doc = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!Array.isArray(doc)) return null;
  const out = [];
  for (const a of doc) {
    if (!isObject(a) || !["approved", "rejected", "pending"].includes(a.state) || !Array.isArray(a.environments) || !isObject(a.user)) return null;
    out.push({
      state: a.state,
      environments: a.environments.filter((e) => typeof e === "string"),
      login: LOGIN.test(String(a.user.login ?? "")) ? a.user.login : null,
      id: Number.isInteger(a.user.id) && a.user.id > 0 ? a.user.id : null,
      type: typeof a.user.type === "string" ? a.user.type : null,
    });
  }
  return out;
}

/**
 * Who approved each gate of a game day. The `start` and `mitigated` jobs are
 * gated by distinct protected Environments and each reads the run's review history in
 * its first step, which GitHub runs only after that gate was approved: at
 * `start` exactly ONE approval of the Environment exists (the start gate's),
 * at `mitigated` exactly ONE in each Environment. An Environment without
 * required reviewers leaves none — the exercise is then nobody's and fails.
 * Each approval must be a PERSON (GitHub user type "User") who neither
 * dispatched nor re-ran the run (no self-review); any rejection, a re-run's
 * extra approvals or an unreadable history fails the exercise. GitHub records
 * no time on an approval, so each gate's time is its job's first step
 * (startedAt / mitigatedAt), taken right after the approval.
 */
export function gateApprovals({ start, mitigated, environment, startedAt = null, mitigatedAt = null, dispatchedBy = null, triggeredBy = null }) {
  const s = parseApprovals(start);
  const m = parseApprovals(mitigated);
  if (!s || !m) return { approvals: null, problems: ["approvals-unreadable"] };
  const problems = [];
  const mitigationEnvironment = `${environment}-incident-mitigation`;
  const ofEnv = (list, name = environment) => list.filter((a) => a.environments.includes(name));
  if ([...ofEnv(s), ...ofEnv(m), ...ofEnv(m, mitigationEnvironment)].some((a) => a.state === "rejected")) problems.push("approval-rejected");
  const atStart = ofEnv(s).filter((a) => a.state === "approved");
  const atMitigated = ofEnv(m, mitigationEnvironment).filter((a) => a.state === "approved");
  if (atStart.length === 0) problems.push("approval-missing:start");
  else if (atStart.length > 1) problems.push("approvals-ambiguous:start");
  if (atMitigated.length === 0) problems.push("approval-missing:mitigated");
  else if (atMitigated.length > 1) problems.push("approvals-ambiguous:mitigated");
  if (problems.length) return { approvals: null, problems };
  // A separate protected Environment forces a fresh mitigation review.
  const first = atStart[0];
  const retained = ofEnv(m).filter((a) => a.state === "approved");
  if (retained.length !== 1 || retained[0].login !== first.login || retained[0].id !== first.id) return { approvals: null, problems: ["approvals-inconsistent"] };
  const second = atMitigated[0];
  if (second.id === first.id) problems.push("approval-not-independent");
  const dispatcher = LOGIN.test(String(dispatchedBy ?? "")) ? dispatchedBy : null;
  const rerunBy = LOGIN.test(String(triggeredBy ?? "")) ? triggeredBy : null;
  if (!dispatcher) problems.push("approval-dispatcher-unknown");
  const own = new Set([dispatcher, rerunBy].filter(Boolean).map((x) => x.toLowerCase()));
  const gates = [["start", first, startedAt], ["mitigated", second, mitigatedAt]].map(([gate, a, at]) => ({ gate, reviewer: a.login, reviewerId: a.id, reviewerType: a.type, effectiveAt: at }));
  for (const g of gates) {
    if (!g.reviewer || !g.reviewerId) problems.push(`approval-reviewer-unknown:${g.gate}`);
    else if (g.reviewerType !== "User") problems.push(`approval-by-non-human:${g.gate}`);
    else if (own.has(g.reviewer.toLowerCase())) problems.push(`approval-self-review:${g.gate}`);
    if (!g.effectiveAt) problems.push(`approval-time-unknown:${g.gate}`);
  }
  return { approvals: { dispatchedBy: dispatcher, gates }, problems };
}

/**
 * Drill measurements from the drill jobs' outputs (closed shapes; unknown
 * stays null). `environment` and `env` (the Actions environment) are needed by
 * the game day, whose approvals are of that Environment and must not be the
 * dispatcher's.
 */
export function measurementsFor(kind, needs, { environment = null, env = {} } = {}) {
  const problems = [];
  if (kind === "model-rollback") {
    const r = outputsOf(needs, "rollback");
    const g = outputsOf(needs, "serving-gate-after-rollback");
    let bindings = [];
    try {
      bindings = JSON.parse(g.bindings ?? "[]");
    } catch {
      bindings = [];
    }
    const pool = POOL.test(String(r.pool ?? "")) ? r.pool : null;
    const activated = SAFE_ID.test(String(r.activated ?? "")) ? r.activated : null;
    const deactivated = SAFE_ID.test(String(r.deactivated ?? "")) ? r.deactivated : null;
    const served = Array.isArray(bindings) ? bindings.find((b) => isObject(b) && b.modelId === pool) : null;
    const m = {
      pool,
      deactivated,
      activated,
      fromDigest: DIGEST.test(String(r.from_digest ?? "")) ? r.from_digest : null,
      toDigest: DIGEST.test(String(r.to_digest ?? "")) ? r.to_digest : null,
      rolledBackAt: instant(r.rolled_back_at),
      servingGateAfterRollback: ["GO", "HOLD", "BLOCKED_REAL_ENV"].includes(g.decision) ? g.decision : null,
      servedAfterRollback: served && SAFE_ID.test(String(served.deploymentId ?? "")) ? served.deploymentId : null,
      servedDigestAfterRollback: served && DIGEST.test(String(served.artifactDigest ?? "")) ? served.artifactDigest : null,
    };
    if (!pool || !activated || !deactivated || activated === deactivated) problems.push("rollback-facts-invalid");
    if (m.servingGateAfterRollback !== "GO") problems.push("serving-gate-after-rollback-not-go");
    if (m.servedAfterRollback !== activated) problems.push("serving-gate-not-on-rollback-target");
    if (!m.fromDigest || !m.toDigest || m.servedDigestAfterRollback !== m.toDigest) problems.push("serving-gate-not-on-rollback-digest");
    return { measurements: m, executedAt: m.rolledBackAt, problems };
  }
  if (kind === "alert-routing") {
    // One Environment-gated job pages and then waits for the owner.
    const p = outputsOf(needs, "page");
    const a = p;
    const m = {
      firedAt: instant(p.fired_at),
      alertToPageSeconds: count(a.alert_to_page_seconds),
      acknowledgedBy: /^user:[A-Z0-9]{2,32}$/.test(String(a.acknowledged_by ?? "")) ? a.acknowledged_by : null,
      ownerEscalationPolicy: PD_ID.test(String(a.escalation_policy ?? "")) ? a.escalation_policy : null,
      acknowledgedAt: instant(a.acknowledged_at),
      alertToAckSeconds: count(a.alert_to_ack_seconds),
      incidentId: PD_ID.test(String(a.incident_id ?? "")) ? a.incident_id : null,
      resolvedAt: instant(a.resolved_at),
      providerObservationSha256: HEX64.test(String(a.provider_observation_sha256 ?? "")) ? a.provider_observation_sha256 : null,
    };
    if (m.alertToPageSeconds === null || !m.acknowledgedBy || !m.ownerEscalationPolicy || !m.acknowledgedAt) problems.push("acknowledgement-facts-invalid");
    if (m.alertToAckSeconds === null || !m.incidentId || !m.resolvedAt || Date.parse(m.resolvedAt) < Date.parse(m.acknowledgedAt)) problems.push("page-closure-facts-invalid");
    if (!m.providerObservationSha256) problems.push("page-provider-observation-missing");
    return { measurements: m, executedAt: m.firedAt, problems };
  }
  if (kind === "capacity-cost") {
    // One Environment-gated job loads the candidate and checks the limits.
    const l = outputsOf(needs, "load");
    const c = l;
    const m = {
      profile: Object.hasOwn(LOAD_PROFILES, l.profile ?? "") ? l.profile : null,
      scope: "bff-smoke-hpa-limits",
      startedAt: instant(l.started_at),
      peakLoad: {
        vusMax: count(l.vus_max),
        httpReqsPerSecond: count(l.peak_rps),
        p95Ms: count(l.p95_ms),
        p99Ms: count(l.p99_ms),
        failedRate: count(l.failed_rate),
      },
      costCeilingRespected: c.ceiling_respected === "true" ? true : c.ceiling_respected === "false" ? false : null,
      hpaCount: count(c.hpa_count),
      maxReplicasSeen: count(c.max_replicas_seen),
    };
    if (!m.profile || Object.values(m.peakLoad).some((v) => v === null)) problems.push("load-facts-invalid");
    const expectedVus = Math.max(...String(LOAD_PROFILES[m.profile] ?? "").split(",").map((s) => Number(s.split(":")[1])));
    if (m.peakLoad.vusMax !== expectedVus || !(m.peakLoad.httpReqsPerSecond > 0)) problems.push("load-profile-not-executed");
    if (!(m.hpaCount > 0) || !(m.maxReplicasSeen > 0)) problems.push("limits-facts-invalid");
    if (m.costCeilingRespected !== true) problems.push("cost-ceiling-not-respected");
    return { measurements: m, executedAt: m.startedAt, problems };
  }
  if (kind === "incident-exercise") {
    const s = outputsOf(needs, "start");
    const d = outputsOf(needs, "mitigated");
    const startedAt = instant(s.started_at);
    const mitigatedAt = instant(d.mitigated_at);
    const runbook = DRILLS["incident-exercise"].runbooks.includes(s.runbook) ? s.runbook : null;
    // Between the two approvals (each gated job's first step runs right after its approval).
    const seconds = startedAt && mitigatedAt ? Math.round((Date.parse(mitigatedAt) - Date.parse(startedAt)) / 1000) : null;
    const { approvals, problems: approvalProblems } = gateApprovals({ start: s.approvals, mitigated: d.approvals, environment, startedAt, mitigatedAt, dispatchedBy: env.GITHUB_ACTOR, triggeredBy: env.GITHUB_TRIGGERING_ACTOR });
    const m = {
      runbooksExercised: runbook ? [runbook] : [],
      scenario: /^[a-z0-9][a-z0-9-]{2,63}$/.test(String(s.scenario ?? "")) ? s.scenario : null,
      startedAt,
      mitigatedAt,
      timeToMitigateSeconds: seconds !== null && seconds >= 0 ? seconds : null,
      approvals,
    };
    if (!runbook || !m.scenario || m.timeToMitigateSeconds === null) problems.push("exercise-facts-invalid");
    problems.push(...approvalProblems);
    return { measurements: m, executedAt: startedAt, problems };
  }
  return { measurements: {}, executedAt: null, problems: ["drill-kind-unknown"] };
}

/**
 * The aivo.ops-drill-record/v1 document for THIS run. `outcome` is `passed`
 * only when every drill job succeeded AND its facts are complete; the run
 * identity comes from the Actions environment.
 */
export function buildRecord({ kind, environment, candidateSha, manifestSha256, owner, needs, env, now = Date.now() }) {
  const problems = preflightProblems({ kind, environment, candidateSha, env });
  if (!HEX64.test(String(manifestSha256 ?? ""))) problems.push("drill-manifest-sha256-invalid");
  if (!ROLE.test(String(owner ?? ""))) problems.push("drill-owner-invalid");
  if (!/^[1-9]\d{0,19}$/.test(String(env.GITHUB_RUN_ID ?? ""))) problems.push("drill-run-id-invalid");
  if (!/^[1-9]\d{0,3}$/.test(String(env.GITHUB_RUN_ATTEMPT ?? ""))) problems.push("drill-run-attempt-invalid");
  if (problems.length) return { record: null, problems };
  const drill = DRILLS[kind];
  const jobResults = Object.fromEntries(drill.drillJobs.map((j) => [j, resultOf(needs, j)]));
  const { measurements, executedAt, problems: factProblems } = measurementsFor(kind, needs, { environment, env });
  const allGreen = Object.values(jobResults).every((r) => r === "success");
  const outcome = allGreen && factProblems.length === 0 ? "passed" : "failed";
  return {
    problems: [],
    record: {
      schema: OPS_DRILL_SCHEMA,
      drillKind: kind,
      evidenceClass: "real",
      candidateSha,
      manifestSha256,
      environment,
      workflowRun: {
        id: String(env.GITHUB_RUN_ID),
        attempt: /^[1-9]\d{0,3}$/.test(String(env.GITHUB_RUN_ATTEMPT ?? "")) ? Number(env.GITHUB_RUN_ATTEMPT) : null,
        path: drill.workflowPath,
        repository: env.GITHUB_REPOSITORY,
      },
      owner,
      outcome,
      // When the drill itself happened (inside this run); the record's own
      // creation time when a failed drill left no time behind.
      executedAt: executedAt ?? iso(now),
      recordedAt: iso(now),
      jobs: jobResults,
      measurements,
      ...(factProblems.length ? { factProblems } : {}),
      // A game day exercises ONE runbook per run; the others follow their drill's runbooks.
      runbooks: kind === "incident-exercise" ? measurements.runbooksExercised : drill.runbooks,
    },
  };
}

// ── model rollback (through the deployed route) ─────────────────────────────

/** The active traffic binding the operator named, with a qualified rollback target. */
export function rollbackPrecondition(page, { pool, deploymentId }) {
  const items = isObject(page) && Array.isArray(page.items) ? page.items.filter(isObject) : null;
  if (!items) return { problem: "rollback-precondition:status-unreadable" };
  const item = items.find((i) => i.deploymentId === deploymentId);
  if (!item) return { problem: "rollback-precondition:binding-not-active" };
  if (item.modelId !== pool) return { problem: "rollback-precondition:binding-of-another-pool" };
  if (item.active !== true || !["canary", "production"].includes(item.stage)) return { problem: "rollback-precondition:not-an-active-traffic-binding" };
  const target = isObject(item.rollback?.rollbackTarget) ? item.rollback.rollbackTarget : null;
  if (item.rollback?.rollbackAvailable !== true || !target || !SAFE_ID.test(String(target.deploymentId ?? ""))) return { problem: "rollback-precondition:no-rollback-target" };
  if (!DIGEST.test(String(target.artifactDigest ?? "")) || !DIGEST.test(String(item.artifactDigest ?? ""))) return { problem: "rollback-precondition:digest-unknown" };
  return { target: { deploymentId: target.deploymentId, artifactDigest: DIGEST.test(String(target.artifactDigest ?? "")) ? target.artifactDigest : null }, fromDigest: DIGEST.test(String(item.artifactDigest ?? "")) ? item.artifactDigest : null };
}

export async function modelRollback({ gatewayUrl, pool, deploymentId, readToken, rollbackToken, request = fetch, now = Date.now }) {
  if (!POOL.test(String(pool)) || !SAFE_ID.test(String(deploymentId))) return { exit: EXIT.HOLD, code: "rollback-input-invalid" };
  if (!readToken || !rollbackToken) return { exit: EXIT.BLOCKED_REAL_ENV, code: "rollback-identity-unconfigured" };
  const base = String(gatewayUrl).replace(/\/+$/, "");
  const statusUrl = `${base}/api/model-serving/model-program/status/deployments?modelId=${encodeURIComponent(pool)}&active=true`;
  let page;
  try {
    const res = await request(statusUrl, { method: "GET", redirect: "error", headers: { authorization: `Bearer ${readToken}` }, signal: AbortSignal.timeout(20000) });
    if (res.status !== 200) return { exit: EXIT.HOLD, code: `rollback-precondition:status-http-${res.status}` };
    page = JSON.parse(await res.text());
  } catch {
    return { exit: EXIT.HOLD, code: "rollback-precondition:gateway-unreachable" };
  }
  const pre = rollbackPrecondition(page, { pool, deploymentId });
  if (pre.problem) return { exit: EXIT.HOLD, code: pre.problem };
  const rolledBackAt = iso(now());
  let body;
  let status;
  try {
    const res = await request(`${base}/api/model-serving/internal/deployments/${encodeURIComponent(deploymentId)}/rollback`, {
      method: "POST", redirect: "error", headers: { authorization: `Bearer ${rollbackToken}`, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(30000),
    });
    status = res.status;
    body = JSON.parse(await res.text());
  } catch {
    // The outcome of the POST is unknown: never reported as rolled back.
    return { exit: EXIT.HOLD, code: status ? `rollback-response-unreadable:${status}` : "rollback-outcome-unknown" };
  }
  if (status !== 200 || body?.rolledBack !== true || body.deactivated !== deploymentId || body.activated !== pre.target.deploymentId) {
    const issues = Array.isArray(body?.detail?.issues) ? body.detail.issues.filter((i) => typeof i === "string" && /^[a-z][a-z0-9:/._-]{0,120}$/.test(i)).slice(0, 4) : [];
    return { exit: EXIT.HOLD, code: `rollback-refused:${status}${issues.length ? `:${issues.join(",")}` : ""}` };
  }
  return { exit: EXIT.OK, facts: { pool, deactivated: deploymentId, activated: pre.target.deploymentId, from_digest: pre.fromDigest ?? "", to_digest: pre.target.artifactDigest ?? "", rolled_back_at: rolledBackAt } };
}

// ── alert routing (production paging route → paging provider) ──────────────

/** The synthetic page: unmistakably a drill, no customer data, a stable dedup key per run attempt. */
export function drillPage({ environment, candidateSha, runId, runAttempt, now }) {
  const title = `[DRILL] synthetic page — alert-routing drill run ${runId}.${runAttempt}`;
  return {
    body: {
      id: `ops-drill-alert-routing-${runId}-${runAttempt}`,
      service: "ops-drill",
      severity: "critical",
      title,
      message: "Synthetic alert-routing drill (no customer impact, no action on systems). Acknowledge it in the paging tool: the drill measures delivery and the acknowledging owner.",
      context: { drill: "alert-routing", environment, candidateSha, runId: String(runId) },
      occurredAt: iso(now),
    },
    // alerts-proxy-svc forwarders.ts: dedup_key = `${service}:${title}` (250 chars).
    dedupKey: `ops-drill:${title}`.slice(0, 250),
  };
}

export async function alertPage({ baseUrl, environment, candidateSha, runId, runAttempt, serviceToken, request = fetch, now = Date.now }) {
  if (!serviceToken) return { exit: EXIT.BLOCKED_REAL_ENV, code: "alert-route-credential-unconfigured" };
  if (!SHA40.test(String(candidateSha)) || !DRILLS["alert-routing"].environments.includes(environment)) return { exit: EXIT.HOLD, code: "alert-input-invalid" };
  const firedAt = now();
  const { body, dedupKey } = drillPage({ environment, candidateSha, runId, runAttempt, now: firedAt });
  let res;
  let doc;
  try {
    res = await request(`${String(baseUrl).replace(/\/+$/, "")}/api/alerts/page`, {
      method: "POST", redirect: "error", headers: { "content-type": "application/json", "x-service-token": serviceToken }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
    });
    doc = JSON.parse(await res.text());
  } catch {
    return { exit: EXIT.HOLD, code: res ? `alert-route-response-unreadable:${res.status}` : "alert-route-unreachable" };
  }
  const delivered = Array.isArray(doc?.delivered) ? doc.delivered.filter((c) => typeof c === "string") : [];
  if (res.status !== 200 || !delivered.includes("pagerduty")) return { exit: EXIT.HOLD, code: `alert-not-delivered:${res.status}:${delivered.join("+") || "none"}` };
  return { exit: EXIT.OK, facts: { fired_at: iso(firedAt), dedup_key: dedupKey, delivered: delivered.join(",") } };
}

/** From the paging provider's own records: when the page arrived and WHO (a human) acknowledged it. */
export function acknowledgementFacts({ incident, logEntries, firedAt, expectedUser, expectedPolicy }) {
  if (!isObject(incident) || !PD_ID.test(String(incident.id ?? ""))) return { problem: "page-not-found" };
  const createdMs = Date.parse(incident.created_at ?? "");
  const firedMs = Date.parse(firedAt ?? "");
  if (!Number.isFinite(createdMs) || !Number.isFinite(firedMs) || createdMs < firedMs - 60_000) return { problem: "page-time-inconsistent" };
  const policy = PD_ID.test(String(incident.escalation_policy?.id ?? "")) ? incident.escalation_policy.id : null;
  if (!policy) return { problem: "page-owner-unknown" };
  if (expectedPolicy && policy !== expectedPolicy) return { problem: "page-on-wrong-escalation-policy" };
  const ack = (Array.isArray(logEntries) ? logEntries : []).filter((e) => isObject(e) && e.type === "acknowledge_log_entry")
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0];
  if (!ack) return { pending: true, alertToPageSeconds: Math.max(0, Math.round((createdMs - firedMs) / 1000)), policy };
  // Ownership is a PERSON on the route acknowledging it — an integration or
  // an API auto-acknowledgement proves nothing about the on-call owner.
  if (ack.agent?.type !== "user_reference" || !PD_ID.test(String(ack.agent?.id ?? ""))) return { problem: "acknowledged-by-non-human" };
  if (!["website", "web_trigger", "sms", "email"].includes(ack.channel?.type)) return { problem: "acknowledged-by-unverified-channel" };
  if (expectedUser && ack.agent.id !== expectedUser) return { problem: "acknowledged-by-wrong-owner" };
  const ackMs = Date.parse(ack.created_at ?? "");
  if (!Number.isFinite(ackMs) || ackMs < createdMs) return { problem: "ack-time-inconsistent" };
  return {
    alertToPageSeconds: Math.max(0, Math.round((createdMs - firedMs) / 1000)),
    acknowledgedBy: `user:${ack.agent.id}`,
    policy,
    acknowledgedAt: iso(Date.parse(ack.created_at)),
    alertToAckSeconds: Math.max(0, Math.round((ackMs - firedMs) / 1000)),
  };
}

export async function alertAck({ dedupKey, firedAt, timeoutMinutes, expectedUser, expectedPolicy, apiToken, request = fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pollMs = 15_000 }) {
  if (!apiToken) return { exit: EXIT.BLOCKED_REAL_ENV, code: "paging-api-credential-unconfigured" };
  const minutes = Number(timeoutMinutes);
  if (!instant(firedAt) || typeof dedupKey !== "string" || dedupKey.length === 0 || dedupKey.length > 250 || !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 60)) return { exit: EXIT.HOLD, code: "ack-input-invalid" };
  if (!PD_ID.test(String(expectedUser ?? "")) || !PD_ID.test(String(expectedPolicy ?? ""))) return { exit: EXIT.HOLD, code: "ack-owner-unconfigured" };
  const headers = { authorization: `Token token=${apiToken}`, accept: "application/vnd.pagerduty+json;version=2" };
  const deadline = now() + minutes * 60_000;
  const since = iso(Date.parse(firedAt) - 60_000);
  const get = async (url) => {
    const res = await request(url, { method: "GET", redirect: "error", headers, signal: AbortSignal.timeout(20000) });
    if (res.status !== 200) throw new Error(`paging-api-http-${res.status}`);
    return JSON.parse(await res.text());
  };
  let last = "page-not-found";
  let observation = null;
  while (now() <= deadline) {
    try {
      const list = await get(`https://api.pagerduty.com/incidents?incident_key=${encodeURIComponent(dedupKey)}&since=${encodeURIComponent(since)}&time_zone=UTC&statuses%5B%5D=triggered&statuses%5B%5D=acknowledged&statuses%5B%5D=resolved`);
      const incidents = (Array.isArray(list?.incidents) ? list.incidents : []).filter((i) => i?.incident_key === dedupKey);
      if (list?.more === true || incidents.length > 1) return { exit: EXIT.HOLD, code: "page-lookup-ambiguous" };
      const incident = incidents[0];
      if (incident) {
        if (!PD_ID.test(String(incident.id ?? ""))) return { exit: EXIT.HOLD, code: "page-id-invalid" };
        const entries = await get(`https://api.pagerduty.com/incidents/${encodeURIComponent(incident.id)}/log_entries?is_overview=false&time_zone=UTC&limit=100`);
        observation = {
          schema: "aivo.ops-paging-observation/v1",
          incident: { id: incident.id, key: dedupKey, status: ["triggered", "acknowledged", "resolved"].includes(incident.status) ? incident.status : null, createdAt: instant(incident.created_at), escalationPolicyId: PD_ID.test(String(incident.escalation_policy?.id ?? "")) ? incident.escalation_policy.id : null },
          completeHistory: entries?.more !== true,
          events: (Array.isArray(entries?.log_entries) ? entries.log_entries : []).filter((e) => ["trigger_log_entry", "acknowledge_log_entry", "resolve_log_entry"].includes(e?.type)).map((e) => ({
            type: e.type, createdAt: instant(e.created_at),
            actorId: PD_ID.test(String(e.agent?.id ?? "")) ? e.agent.id : null,
            actorType: ["user_reference", "service_reference", "integration_reference"].includes(e.agent?.type) ? e.agent.type : "unverified",
            channel: ["website", "web_trigger", "sms", "email", "api"].includes(e.channel?.type) ? e.channel.type : "unverified",
          })),
        };
        if (entries?.more === true) return { exit: EXIT.HOLD, code: "page-history-incomplete", observation };
        const f = acknowledgementFacts({ incident, logEntries: entries?.log_entries, firedAt, expectedUser, expectedPolicy });
        if (f.problem) return { exit: EXIT.HOLD, code: f.problem, observation };
        if (!f.pending) {
          const resolved = (entries?.log_entries ?? []).find((e) => e?.type === "resolve_log_entry" && instant(e.created_at) && Date.parse(e.created_at) >= Date.parse(f.acknowledgedAt));
          if (incident.status === "resolved" && resolved) return { exit: EXIT.OK, observation, facts: { alert_to_page_seconds: String(f.alertToPageSeconds), alert_to_ack_seconds: String(f.alertToAckSeconds), acknowledged_by: f.acknowledgedBy, escalation_policy: f.policy, acknowledged_at: f.acknowledgedAt, incident_id: incident.id, resolved_at: resolved.created_at } };
          last = "page-not-resolved";
        } else last = "page-not-acknowledged";
      }
    } catch (e) {
      last = /^paging-api-http-\d{3}$/.test(String(e?.message)) ? e.message : "paging-api-unreachable";
    }
    await sleep(pollMs);
  }
  return { exit: EXIT.HOLD, code: `${last}-within-${minutes}m`, observation };
}

// ── capacity / cost ──────────────────────────────────────────────────────────

/** Peak load from k6's --summary-export (the thresholds already failed the run if breached). */
export function k6Facts(summary) {
  const m = isObject(summary?.metrics) ? summary.metrics : {};
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
  const round = (v) => (v === null ? null : Math.round(v * 1000) / 1000);
  return {
    vus_max: num(m.vus_max?.max ?? m.vus_max?.value),
    peak_rps: round(num(m.http_reqs?.rate)),
    p95_ms: round(num(m.http_req_duration?.["p(95)"])),
    p99_ms: round(num(m.http_req_duration?.["p(99)"])),
    failed_rate: round(num(m.http_req_failed?.value ?? m.http_req_failed?.rate)),
  };
}

/**
 * Limits held under the load: every HPA stayed within maxReplicas (the cost
 * ceiling), none hit it wanting more (ScalingLimited/TooManyReplicas — the
 * load exceeded what the ceiling allows), and no container restarted or was
 * OOM-killed during the window.
 */
export function limitsFacts({ hpaBefore, hpaAfter, podsBefore, podsAfter, windowStart }) {
  const problems = [];
  const items = (doc) => (Array.isArray(doc?.items) ? doc.items.filter(isObject) : null);
  const [hb, ha, pb, pa] = [items(hpaBefore), items(hpaAfter), items(podsBefore), items(podsAfter)];
  if (!hb || !ha || !pb || !pa) return { problems: ["limits-observation-unreadable"], facts: null };
  if ([hb, ha, pb, pa].some((v) => v.length === 0)) return { problems: ["limits-observation-empty"], facts: null };
  const start = Date.parse(windowStart ?? "");
  if (!Number.isFinite(start)) return { problems: ["limits-window-unknown"], facts: null };
  let maxSeen = 0;
  const beforeNames = hb.map((h) => h.metadata?.name).sort();
  const afterNames = ha.map((h) => h.metadata?.name).sort();
  if (JSON.stringify(beforeNames) !== JSON.stringify(afterNames)) problems.push("limits-hpa-set-changed");
  for (const h of [...hb, ...ha]) {
    const name = String(h.metadata?.name ?? "?");
    const max = h.spec?.maxReplicas;
    const current = h.status?.currentReplicas;
    if (!Number.isInteger(max) || max < 1 || !Number.isInteger(current) || current < 1) {
      problems.push(`hpa-unreadable:${name}`);
      continue;
    }
    maxSeen = Math.max(maxSeen, current);
    if (current > max) problems.push(`hpa-above-ceiling:${name}`);
    const limited = (h.status?.conditions ?? []).find((c) => c?.type === "ScalingLimited" && c.status === "True" && c.reason === "TooManyReplicas");
    if (limited) problems.push(`hpa-at-ceiling-wanting-more:${name}`);
  }
  const restarts = (doc) => new Map(items(doc).flatMap((p) => (p.status?.containerStatuses ?? []).map((c) => [`${p.metadata?.name}/${c.name}`, c.restartCount ?? 0])));
  const before = restarts(podsBefore);
  for (const p of pa) {
    if (!Array.isArray(p.status?.containerStatuses) || p.status.containerStatuses.length === 0) problems.push("limits-pod-status-unreadable");
    for (const c of p.status?.containerStatuses ?? []) {
      const key = `${p.metadata?.name}/${c.name}`;
      if (before.has(key) && (c.restartCount ?? 0) > before.get(key)) problems.push(`container-restarted:${key}`);
      if (!before.has(key) && c.restartCount > 0) problems.push(`new-container-restarted:${key}`);
      const t = c.lastState?.terminated;
      if (t?.reason === "OOMKilled" && Date.parse(t.finishedAt ?? "") >= start) problems.push(`container-oom-killed:${key}`);
    }
  }
  return { problems, facts: { ceiling_respected: String(problems.length === 0), hpa_count: String(ha.length), max_replicas_seen: String(maxSeen) } };
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
}
function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}
function readToken(path) {
  try {
    return readFileSync(path, "utf8").trim() || null;
  } catch {
    return null;
  }
}
function outputs(env, facts) {
  for (const [k, v] of Object.entries(facts)) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(k) || /[\r\n]/.test(String(v))) throw new Error("output-invalid");
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${k}=${v}\n`);
  }
}

export async function main(argv = process.argv.slice(2), { env = process.env, request = fetch, now = Date.now, log = console.log, error = console.error } = {}) {
  const [command, ...rest] = argv;
  const a = (name) => arg(rest, name);
  const fail = (exit, code) => {
    error(`::error title=Ops drill::${code}`);
    return exit;
  };
  try {
    if (command === "preflight") {
      const problems = preflightProblems({ kind: a("--kind"), environment: a("--environment"), candidateSha: a("--candidate-sha"), env });
      if (problems.length) return fail(EXIT.HOLD, problems.join(", "));
      log(`drill ${a("--kind")} for ${a("--candidate-sha")} in ${a("--environment")}: preflight ok`);
      return EXIT.OK;
    }
    if (command === "manifest") {
      const policy = JSON.parse(readFileSync(new URL("./candidate-evidence-policy.json", import.meta.url), "utf8"));
      const build = (policy.evidence ?? []).find((e) => e?.id === "build");
      let client;
      try {
        client = createGitHubClient({ token: env.GH_TOKEN, fetchImpl: request });
      } catch {
        return fail(EXIT.BLOCKED_REAL_ENV, "release-manifest-token-unconfigured");
      }
      const r = await resolveReleaseManifest({ client, repository: env.GITHUB_REPOSITORY, sha: a("--candidate-sha"), buildWorkflowId: build?.workflowId, buildWorkflowPath: build?.workflowPath });
      if (r.problem) return fail(EXIT.HOLD, r.problem);
      outputs(env, { sha256: r.sha256, build_run_id: r.buildRunId });
      log(`release manifest sha256 ${r.sha256} (Build & Publish run ${r.buildRunId})`);
      return EXIT.OK;
    }
    if (command === "record") {
      let needs = {};
      try {
        needs = JSON.parse(env.NEEDS_JSON ?? "{}");
      } catch {
        needs = {};
      }
      const { record, problems } = buildRecord({ kind: a("--kind"), environment: a("--environment"), candidateSha: a("--candidate-sha"), manifestSha256: a("--manifest-sha256"), owner: a("--owner"), needs, env, now: now() });
      if (!record) return fail(EXIT.HOLD, problems.join(", "));
      writeFileSync(a("--out"), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o644 });
      log(`ops drill record: ${record.drillKind} ${record.environment} outcome=${record.outcome}${record.factProblems ? ` (${record.factProblems.join(", ")})` : ""}`);
      // The record is published either way; a failed drill fails the run.
      return record.outcome === "passed" ? EXIT.OK : EXIT.HOLD;
    }
    if (command === "model-rollback") {
      const r = await modelRollback({ gatewayUrl: a("--gateway-url"), pool: a("--pool"), deploymentId: a("--deployment-id"), readToken: readToken(a("--read-token-file")), rollbackToken: readToken(a("--rollback-token-file")), request, now });
      if (r.exit !== EXIT.OK) return fail(r.exit, r.code);
      outputs(env, r.facts);
      log(`rolled back ${r.facts.deactivated} -> ${r.facts.activated} (${r.facts.pool})`);
      return EXIT.OK;
    }
    if (command === "alert-page") {
      const r = await alertPage({ baseUrl: a("--base-url"), environment: a("--environment"), candidateSha: a("--candidate-sha"), runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT ?? "1", serviceToken: env.ALERTS_PROXY_SERVICE_TOKEN, request, now });
      if (r.exit !== EXIT.OK) return fail(r.exit, r.code);
      outputs(env, r.facts);
      log(`synthetic page delivered via ${r.facts.delivered} at ${r.facts.fired_at}`);
      return EXIT.OK;
    }
    if (command === "alert-ack") {
      const r = await alertAck({ dedupKey: a("--dedup-key"), firedAt: a("--fired-at"), timeoutMinutes: a("--timeout-minutes"), expectedUser: a("--expected-user"), expectedPolicy: a("--expected-policy"), apiToken: env.PAGERDUTY_API_TOKEN, request, now });
      const path = a("--observations-out");
      if (r.observation && path) {
        const doc = { ...r.observation, candidateSha: env.CANDIDATE_SHA, environment: env.DRILL_ENVIRONMENT, workflowRun: { id: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT }, outcome: r.exit === EXIT.OK ? "passed" : "failed" };
        const bytes = `${JSON.stringify(doc, null, 2)}\n`;
        writeFileSync(path, bytes, { mode: 0o600 });
        if (r.facts) r.facts.provider_observation_sha256 = sha256Hex(Buffer.from(bytes));
      }
      if (r.exit !== EXIT.OK) return fail(r.exit, r.code);
      outputs(env, r.facts);
      log(`page after ${r.facts.alert_to_page_seconds}s, acknowledged by ${r.facts.acknowledged_by} (policy ${r.facts.escalation_policy})`);
      return EXIT.OK;
    }
    if (command === "capacity-summary") {
      const profile = a("--profile");
      if (!Object.hasOwn(LOAD_PROFILES, profile ?? "")) return fail(EXIT.HOLD, "load-profile-invalid");
      const f = k6Facts(readJson(a("--k6-summary")));
      if (Object.values(f).some((v) => v === null)) return fail(EXIT.HOLD, "k6-summary-incomplete");
      const expectedVus = Math.max(...LOAD_PROFILES[profile].split(",").map((s) => Number(s.split(":")[1])));
      if (f.vus_max !== expectedVus || !(f.peak_rps > 0)) return fail(EXIT.HOLD, "load-profile-not-executed");
      outputs(env, { profile, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v)])) });
      log(`peak load: ${JSON.stringify(f)}`);
      return EXIT.OK;
    }
    if (command === "limits-check") {
      const { problems, facts } = limitsFacts({ hpaBefore: readJson(a("--before")), hpaAfter: readJson(a("--after")), podsBefore: readJson(a("--pods-before")), podsAfter: readJson(a("--pods-after")), windowStart: a("--window-start") });
      if (facts) outputs(env, facts);
      if (problems.length) return fail(EXIT.HOLD, problems.slice(0, 10).join(", "));
      log(`limits held (${facts.hpa_count} HPA, max ${facts.max_replicas_seen} replicas)`);
      return EXIT.OK;
    }
  } catch (e) {
    return fail(EXIT.HOLD, /^[a-z-]+$/.test(String(e?.message)) ? e.message : "drill-step-failed");
  }
  error("usage: ops-drill.mjs <preflight|record|model-rollback|alert-page|alert-ack|capacity-summary|limits-check> (see header)");
  return EXIT.HOLD;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
