// =============================================================================
// candidate-evidence-core.mjs — P01 pure evaluation core.
// -----------------------------------------------------------------------------
// Decides whether ONE exact candidate SHA may pass a promotion phase, from an
// evidence SNAPSHOT (workflow runs, their latest-attempt jobs and bound
// artifact contents) that scripts/ci/candidate-evidence-github.mjs collects
// from the Actions REST API. This module performs NO I/O: every input is a
// value, so every refusal is unit-testable with fixtures
// (scripts/ci/__tests__/verify-candidate-evidence.test.mjs).
//
// Fail-closed rules (each produces a HOLD reason code, never a pass):
//   * identity: repository (+ head repository: no forks), workflow file PATH
//     and numeric workflow ID, triggering event, head branch, exact head SHA
//     (or, for lanes that deploy/test a SHA other than their own head, the
//     SHA recorded in a bound artifact — and then ONLY that SHA; without
//     one (failed before producing it, still running), the SHA its run title
//     names, case-insensitively: a candidate_sha / release_sha / exact-
//     release dispatch at main HEAD for another SHA neither certifies nor
//     holds the HEAD it ran on; release-DAG liveness). A same-named job in
//     any other workflow never counts.
//   * latest wins: the most recently EXECUTED identity-matching run (its
//     latest attempt's start — a re-run of an older run is newer than a run
//     created after it) is THE evidence; its LATEST attempt is judged. An
//     older successful run or attempt does not count. Pending/queued/
//     in-progress => HOLD (never "probably fine"). A notBefore bound (e.g.
//     "audited after this rollout") is judged by when the run's evidence
//     began, not its latest attempt's start. A run that positively
//     identifies ANOTHER environment (e.g. a staging model audit) is not
//     evidence for this one; a run of unknown environment is kept.
//   * every required job must have EXECUTED and succeeded — a skipped
//     required job is a HOLD even though GitHub reports the run "success".
//   * freshness: evidence older than the policy maximum is stale.
//   * artifacts: bound by name + producing run + head SHA + the producing
//     job's execution window of the latest attempt (an artifact left by an
//     older attempt does not count), not expired, and content-validated
//     (release manifest bytes, P07 DB attestation, device certification,
//     store evidence, deploy report, model audit).
//   * scope: FULL requires every component. EMERGENCY-PARTIAL requires an
//     explicit justification for every not-applicable component (waivable
//     components only) and can NEVER emit ROLLOUT_VERIFIED (only
//     ROLLOUT_VERIFIED_PARTIAL). No P01 decision is a production GO: the
//     P11 production certificate is the single GO authority.
//   * model scope is COMMITTED, never typed at dispatch: the release kind
//     and required model pools come from the reviewed scope file's `model`
//     block (production-release-scope.json, read from the evaluator's ref).
//     A post-rollout audit whose declared scope differs (another kind, a
//     subset or superset of pools) is model-scope-mismatch, and model scope
//     additionally needs the SAME audit run's serving-gate canary evidence
//     (python -m model_serving_svc.serving_gate): GO for exactly the
//     committed pools, for this candidate and environment, every canary
//     receipt pinning the artifact the audit observed served
//     (canary-not-bound-to-audit otherwise).
//   * unknown is never a pass: an unobservable API read is a HOLD.
//   * negative evidence is never discarded: a completed run of the trusted
//     workflow for the exact candidate that FAILED and executed after the
//     accepted run's EVIDENCE began (its oldest required job — a partial
//     re-run of an older run carries its old evidence over) holds the
//     candidate even when its event is not one the policy accepts as positive
//     evidence (e.g. the post-deploy workflow_run device lane after a green
//     full lane). So does such a run that concluded CANCELLED (or neutral/
//     stale/...) when a job failed BEFORE the cancellation, or when it is a
//     re-run whose earlier attempt failed or was not observed (cancelling a
//     re-run hides the failed attempt); a job failing only AFTER the
//     cancellation — an always() gate judging cancelled inputs — is not a
//     verdict about the code, and a plain superseded (cancel-in-progress) lane
//     of a non-positive event is not evidence. An identity-matching run still
//     in progress since then is pending. "For the candidate" is its head SHA
//     or — for lanes that test a SHA other than their own head — its bound
//     artifact or its policy-pinned run title (the exact-release device lane
//     that failed before producing any artifact).
//   * a partial re-run never yields a better verdict: the NEWEST
//     identity-matching run executed since the accepted evidence began (the
//     run that would be THE evidence without that partial re-run) is judged
//     in full, recursively, and each reason it would HOLD for (cancelled,
//     failed, skipped required job, unbound artifact, ...) holds the candidate
//     as newer-run-failed / newer-run-inconclusive (its age aside). Only
//     evidence that began after it ("Re-run all jobs", or a newer complete
//     run) supersedes it — for every binding, not only head-SHA lanes.
//   * freshness is measured from the OLDEST required job of the judged run: a
//     "re-run failed jobs" attempt carries the untouched siblings over with
//     their original completion time and must not make them look fresh.
//   * the P07 DB attestation is verified against the candidate's own
//     required-suite manifest, against the evaluator ref's manifest (every
//     service it names and its acceptance-group suites — this catches an
//     older/divergent candidate, but is the SAME bytes when the candidate is
//     the evaluator ref, i.e. main HEAD) AND against the suite floor pinned
//     in this policy (requiredSuites: every required family/IEP suite with a
//     minimum of executed cases). A candidate that drops a required suite or
//     lowers its case count from its own manifest therefore HOLDs unless the
//     release policy itself is changed — an explicit, reviewed edit that
//     changes policy.sha256. Nothing in-repo stops ONE unreviewed commit
//     from editing both (that needs code-owner review of this policy).
//
// Tamper evidence: the verdict carries sha256 over its canonical JSON (sorted
// keys, no whitespace) and — when a key is configured — HMAC-SHA256 over the
// same bytes (the repo's receipt convention: verify-restore-receipt.mjs).
// A sha256 alone only proves self-consistency. A verified HMAC proves only
// that a HOLDER OF THE KEY sealed the verdict (a repository secret is readable
// by a workflow run on any branch) — it is not run identity. A verdict is
// CONSUMED as a decision (anything but HOLD) only when its evaluator is the
// phase's trusted workflow on a trusted ref, online (never an offline
// reproduction), under the committed policy (policy.sha256), AND either its
// HMAC verifies with the configured key or the verdict was read from that
// workflow run's own artifact through the API (checkVerdictRunProvenance /
// `verify --run` — run identity, the preferred provenance).
// =============================================================================

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { verifyCombined as verifyDbCertificationCombined } from "./db-certification.mjs";
import { verifyOne as verifyE2eCertificationManifest } from "./verify-e2e-certification.mjs";
import { MODEL_FAMILY, RELEASE_SCOPES, SERVING_GATE_EVIDENCE_KIND } from "./model-production-readiness.mjs";

export const POLICY_SCHEMA = "aivo.candidate-evidence.policy/v1";
export const SNAPSHOT_SCHEMA = "aivo.candidate-evidence.snapshot/v1";
export const VERDICT_SCHEMA = "aivo.candidate-evidence.verdict/v1";
export const SCOPE_SCHEMA = "aivo.production-release-scope/v1";
export const DEPLOY_REPORT_SCHEMA = "aivo.deploy-report/v1";
// The kind scripts/ci/model-production-readiness.mjs writes (AUDIT_REPORT_KIND).
// P03 (30cc837e) moved the audit to /2 — an authenticated, complete
// observation — while this verifier still demanded /1, so every real
// production audit artifact was refused as artifact-content-invalid and no
// model-scope post-rollout verdict could ever pass. Pinned by a contract test
// (verify-candidate-evidence.test.mjs) against the audit's own constant.
export const MODEL_AUDIT_KIND = "aivo.production-model-audit/2";
/**
 * What a lane that can test a SHA other than its own head (a candidate_sha
 * dispatch) attests once every job that tested it succeeded: the SHA it
 * checked out, the run that wrote the attestation, its head and workflow, and
 * the jobs that tested it. Written by model-runtime-qualification.yml.
 */
export const CANDIDATE_ATTESTATION_SCHEMA = "aivo.candidate-attestation/v1";
export const CANONICALIZATION = "aivo.canonical-json/v1 (UTF-8, object keys sorted by code unit, no insignificant whitespace)";

export const PHASES = Object.freeze(["staging-certification", "pre-mutation", "post-rollout", "production-migration", "mobile-ota", "rollback-target"]);
/**
 * P01 decisions. SINGLE GO AUTHORITY: none of them is a production GO. The
 * post-rollout success decisions are ROLLOUT-scoped — "this exact candidate's
 * controlled installation is verified" (ROLLOUT_VERIFIED on full scope,
 * ROLLOUT_VERIFIED_PARTIAL on a justified emergency-partial scope, which can
 * never become ROLLOUT_VERIFIED). Production GO (FULL_GO | PARTIAL_SCOPED |
 * HOLD | BLOCKED_REAL_ENV) is issued ONLY by the P11 production certificate
 * (scripts/release/production-certificate-core.mjs), which consumes this
 * verdict among its conditions.
 */
export const DECISION = Object.freeze({
  PHASE_PASS: "PHASE_PASS",
  HOLD: "HOLD",
  ROLLOUT_VERIFIED: "ROLLOUT_VERIFIED",
  ROLLOUT_VERIFIED_PARTIAL: "ROLLOUT_VERIFIED_PARTIAL",
});
/** The post-rollout success decisions (a verified controlled installation — never a GO). */
export const ROLLOUT_VERIFIED_DECISIONS = Object.freeze([DECISION.ROLLOUT_VERIFIED, DECISION.ROLLOUT_VERIFIED_PARTIAL]);
/**
 * Decision names this verifier emitted before the single-GO-authority change.
 * A verdict carrying one is refused everywhere it is consumed: a P01 verdict
 * never claims a production GO. (No deploy-production run ever produced one:
 * P01 had not reached main.)
 */
export const RETIRED_GO_DECISIONS = Object.freeze(["FULL_PRODUCTION_GO", "PARTIAL_SCOPED_GO"]);
export const SCOPE_MODES = Object.freeze(["full", "emergency-partial"]);
const SHA_BINDINGS = new Set(["head_sha", "head_sha_or_artifact", "artifact", "none", "current-run"]);
const AGE_BASES = new Set(["oldest-job", "newest-job"]);
/** Conclusions of a completed run that are NEGATIVE evidence about its code. */
const NEGATIVE_CONCLUSIONS = new Set(["failure", "timed_out", "startup_failure"]);
/** Events that test a synthetic merge commit, never the candidate itself. */
const MERGE_COMMIT_EVENTS = new Set(["pull_request", "pull_request_target", "merge_group"]);
/** Evaluator modes: only "online" (inside the trusted workflow run) is consumable. */
export const EVALUATOR_MODES = Object.freeze({ ONLINE: "online", ONLINE_LOCAL: "online-local", OFFLINE: "offline-snapshot" });
const CONTENT_KINDS = new Set([
  "release-manifest",
  "db-certification",
  "e2e-certification",
  "mobile-release-evidence",
  "deploy-report",
  "model-readiness",
  "serving-gate",
  "production-release-verdict",
  "candidate-attestation",
]);

/** Stable reason codes. Reported as "<evidenceId>:<code>". */
export const REASON = Object.freeze({
  POLICY_INVALID: "policy-invalid",
  PHASE_INVALID: "phase-invalid",
  CANDIDATE_INVALID: "candidate-invalid",
  SCOPE_INVALID: "scope-invalid",
  EVIDENCE_UNOBSERVABLE: "evidence-unobservable",
  EVIDENCE_MISSING: "evidence-missing",
  EVIDENCE_PENDING: "evidence-pending",
  EVIDENCE_STALE: "evidence-stale",
  EVIDENCE_TIMESTAMP_INVALID: "evidence-timestamp-invalid",
  EVIDENCE_PREDATES_ROLLOUT: "evidence-predates-rollout",
  RUN_SKIPPED: "run-skipped",
  RUN_FAILED: "run-failed",
  RUN_CANCELLED: "run-cancelled",
  JOB_MISSING: "job-missing",
  JOB_FAILED: "job-failed",
  JOB_CANCELLED: "job-cancelled",
  JOB_SKIPPED: "job-skipped",
  IDENTITY_REPOSITORY_MISMATCH: "identity-repository-mismatch",
  IDENTITY_WORKFLOW_MISMATCH: "identity-workflow-mismatch",
  IDENTITY_EVENT_MISMATCH: "identity-event-mismatch",
  IDENTITY_BRANCH_MISMATCH: "identity-branch-mismatch",
  IDENTITY_SHA_MISMATCH: "identity-sha-mismatch",
  IDENTITY_RUN_MISMATCH: "identity-run-mismatch",
  IDENTITY_ENVIRONMENT_MISMATCH: "identity-environment-mismatch",
  ARTIFACT_MISSING: "artifact-missing",
  ARTIFACT_EXPIRED: "artifact-expired",
  ARTIFACT_NOT_FROM_RUN: "artifact-not-from-run",
  ARTIFACT_NOT_FROM_LATEST_ATTEMPT: "artifact-not-from-latest-attempt",
  ARTIFACT_AMBIGUOUS: "artifact-ambiguous",
  ARTIFACT_UNREADABLE: "artifact-unreadable",
  ARTIFACT_CONTENT_INVALID: "artifact-content-invalid",
  MANIFEST_MISSING: "manifest-missing",
  MANIFEST_DIGEST_MISMATCH: "manifest-digest-mismatch",
  MANIFEST_COMMIT_MISMATCH: "manifest-commit-mismatch",
  MANIFEST_RUN_MISMATCH: "manifest-run-mismatch",
  IMAGE_DIGEST_MISMATCH: "image-digest-mismatch",
  IMAGE_NOT_IN_MANIFEST: "image-not-in-manifest",
  COMPONENT_HELD: "component-held",
  DB_CERTIFICATION_MANIFEST_MISSING: "db-certification-manifest-missing",
  DB_CERTIFICATION_FLOOR_MISSING: "db-certification-floor-missing",
  DB_CERTIFICATION_BELOW_FLOOR: "db-certification-below-floor",
  PRE_MUTATION_VERDICT_MISSING: "pre-mutation-verdict-missing",
  PRE_MUTATION_VERDICT_INVALID: "pre-mutation-verdict-invalid",
  PRE_MUTATION_VERDICT_MISMATCH: "pre-mutation-verdict-mismatch",
  NEWER_RUN_FAILED: "newer-run-failed",
  NEWER_RUN_INCONCLUSIVE: "newer-run-inconclusive",
  PRODUCTION_CHANGED_AFTER_ROLLOUT: "production-changed-after-rollout",
  EVALUATOR_UNTRUSTED: "evaluator-untrusted",
  MODEL_SCOPE_MISMATCH: "model-scope-mismatch",
  CANARY_NOT_BOUND: "canary-not-bound-to-audit",
  // carried merge evidence (policy carryForward)
  CARRY_TREE_MISMATCH: "carry-tree-mismatch",
  CARRY_PR_NOT_MERGED: "carry-pr-not-merged-into-candidate",
  CARRY_PLAN_NOT_FULL: "carry-plan-not-full",
  CARRY_EVENT_NOT_ALLOWED: "carry-event-not-allowed",
  CARRY_SOURCE_ATTEMPT_FAILING: "carry-source-attempt-failing",
  CARRY_ARTIFACT_EXPIRED: "carry-artifact-expired",
  CARRY_POINTER_DISAGREES: "carry-pointer-disagrees",
});

/** carryForward.mode: shadow records the carried verdict beside the normal one; enforce decides on it. */
export const CARRY_FORWARD_MODES = Object.freeze(["shadow", "enforce"]);
/** Events whose runs test the PR's code and may be carried onto its merge commit. */
const CARRY_SOURCE_EVENTS = new Set(["pull_request", "pull_request_review"]);
/** The plan mode under which every suite runs (anything else, e.g. "affected", is never carried). */
export const CI_PLAN_FULL_MODE = "full";

/**
 * The digest a CI plan (plan.json) carries: sha256 over the canonical JSON of
 * the plan WITHOUT its `digest` member, as "sha256:<hex>". The plan producer
 * computes it the same way.
 */
export function ciPlanDigest(plan) {
  const { digest: _digest, ...rest } = isObject(plan) ? plan : {};
  return `sha256:${sha256Hex(canonicalJson(rest))}`;
}

const SHA40_RE = /^[0-9a-f]{40}$/;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WORKFLOW_PATH_RE = /^\.github\/workflows\/[A-Za-z0-9._-]+\.ya?ml$/;
const MIN_JUSTIFICATION = 10;
const HOUR_MS = 3_600_000;
const FUTURE_TOLERANCE_MS = 5 * 60_000;

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

export const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;
const toMs = (iso) => {
  if (typeof iso !== "string") return NaN;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
};
const round2 = (n) => Math.round(n * 100) / 100;
const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isJsonFile = (file) => /\.json$/i.test(String(file));

/**
 * When a run's LATEST attempt started: run_started_at resets on every re-run,
 * so a re-run of an older run is newer than a run created after it. An
 * unreadable time sorts as the NEWEST (unknown order is never "older" — the
 * run must then pass on its own, or count as negative evidence).
 */
export function executedAtMs(run) {
  const created = toMs(run?.createdAt);
  const started = toMs(run?.runStartedAt);
  if (Number.isFinite(created) && Number.isFinite(started)) return Math.max(created, started);
  if (Number.isFinite(started)) return started;
  if (Number.isFinite(created)) return created;
  return Infinity;
}

/** Newest execution first (ties: newer creation, then higher id). */
function byExecutionDesc(a, b) {
  const ea = executedAtMs(a);
  const eb = executedAtMs(b);
  if (ea !== eb) return eb > ea ? 1 : -1;
  const ca = toMs(a.createdAt);
  const cb = toMs(b.createdAt);
  if (Number.isFinite(ca) && Number.isFinite(cb) && ca !== cb) return cb - ca;
  return (b.id ?? 0) - (a.id ?? 0);
}

/** A completed run conclusion that is NEGATIVE evidence about its code. */
export const isNegativeConclusion = (conclusion) => NEGATIVE_CONCLUSIONS.has(conclusion);

/**
 * A completed run conclusion that is neither a pass nor, by itself, negative
 * evidence: cancelled (e.g. superseded by cancel-in-progress), neutral,
 * stale, action_required or unknown. A whole-run "skipped" is not evidence
 * at all and is excluded.
 */
export const isInconclusiveConclusion = (conclusion) => conclusion !== "success" && conclusion !== "skipped" && !NEGATIVE_CONCLUSIONS.has(conclusion);

/**
 * The jobs of an INCONCLUSIVE (e.g. cancelled) attempt that FAILED before it
 * was cancelled: a negative job conclusion completed no later than the
 * earliest cancelled job. A job that fails AFTER the cancellation is its
 * consequence, not a verdict about the code — the `always()` aggregate gate
 * judging cancelled inputs (real Security run 35843762180: scans cancelled
 * 09:36:03-09:36:17, security-gate "failure" 09:36:23; exact-release lane
 * 34181232340: every leg cancelled by 02:47:03, mobile-e2e-verdict "failure"
 * 02:47:17). An unreadable time fails closed (the failure counts); with no
 * cancelled job at all, every failed job counts.
 */
export function failedBeforeCancellation(jobs) {
  const list = Array.isArray(jobs) ? jobs.filter(isObject) : [];
  const cancelTimes = list.filter((j) => j.conclusion === "cancelled").map((j) => toMs(j.completedAt)).filter(Number.isFinite);
  const cancelledAt = cancelTimes.length ? Math.min(...cancelTimes) : Infinity;
  return list.filter((j) => NEGATIVE_CONCLUSIONS.has(j.conclusion) && !(toMs(j.completedAt) > cancelledAt));
}

/**
 * What a completed INCONCLUSIVE (e.g. cancelled) run for the candidate says
 * about it since `sinceMs` — {failed: [detail], inconclusive: [detail]}:
 *   * its latest attempt executed after `sinceMs` and a job failed before
 *     the cancellation => failed;
 *   * it is a RE-RUN: GitHub reports only the latest attempt, and cancelling
 *     a re-run hides a failed earlier attempt. Each earlier attempt that
 *     started after `sinceMs` is judged from `previousAttempts` (the fetch
 *     layer reads /attempts/{n} and that attempt's jobs): negative, or a job
 *     failed before its cancellation => failed; an attempt that was not
 *     observed (or whose jobs were not, when it was itself inconclusive) =>
 *     inconclusive — unknown is never a pass.
 */
export function inconclusiveRunFindings(r, sinceMs, accepted) {
  const out = { failed: [], inconclusive: [] };
  if (r?.status !== "completed" || !isInconclusiveConclusion(r.conclusion) || !executedAfterSince(r, sinceMs, accepted)) return out;
  const early = failedBeforeCancellation(r.jobs);
  if (early.length) out.failed.push(`concluded ${r.conclusion}, but ${early.map((j) => `"${j.name}" (${j.conclusion})`).join(", ")} failed before it was cancelled`);
  const attempts = Number.isInteger(r.runAttempt) && r.runAttempt > 1 ? r.runAttempt : 1;
  if (attempts === 1) return out;
  const prev = new Map((Array.isArray(r.previousAttempts) ? r.previousAttempts : []).filter(isObject).map((a) => [a.attempt, a]));
  for (let k = 1; k < attempts; k++) {
    const a = prev.get(k);
    if (r.previousAttemptsError || !a) {
      out.inconclusive.push(`attempt ${attempts} concluded ${r.conclusion} and earlier attempt ${k} was not observed${r.previousAttemptsError ? ` (${r.previousAttemptsError})` : ""} — a cancelled re-run can hide a failed attempt`);
      continue;
    }
    const started = toMs(a.runStartedAt);
    if (Number.isFinite(started) && !(started > sinceMs)) continue; // it ran before the accepted evidence began
    if (NEGATIVE_CONCLUSIONS.has(a.conclusion)) out.failed.push(`earlier attempt ${k} concluded ${a.conclusion} (latest attempt ${attempts}: ${r.conclusion})`);
    else if (isInconclusiveConclusion(a.conclusion)) {
      if (!Array.isArray(a.jobs)) out.inconclusive.push(`earlier attempt ${k} concluded ${a.conclusion ?? "?"} and its jobs were not observed`);
      else {
        const f = failedBeforeCancellation(a.jobs);
        if (f.length) out.failed.push(`earlier attempt ${k} concluded ${a.conclusion}, but ${f.map((j) => `"${j.name}" (${j.conclusion})`).join(", ")} failed before it was cancelled`);
      }
    }
  }
  return out;
}

/** The jobs a run presents as `def`'s evidence: its required jobs + job-pattern matches. */
function evidenceJobs(run, def) {
  const out = new Set();
  for (const name of def.requiredJobs ?? []) for (const j of jobsNamed(run, name)) out.add(j);
  for (const jp of def.jobPatterns ?? []) for (const j of run.jobs ?? []) if (globMatch(jp.pattern, j.name)) out.add(j);
  return [...out];
}

/**
 * When the EVIDENCE a run presents began: the earliest start of its required
 * jobs in the latest-attempt job list, and never later than its latest
 * attempt's start. A PARTIAL re-run ("Re-run this job", "Re-run failed
 * jobs") resets run_started_at, but the jobs it did not re-run are carried
 * over with their ORIGINAL times — re-running one cheap job of an old green
 * run must not make its old evidence "newer" than a failure observed since.
 * A "Re-run all jobs" re-executes everything, so its evidence begins with
 * that attempt. An unreadable job start counts as the run's creation (the
 * lower bound of any job start); nothing readable => -Infinity (unknown is
 * never "newer" than a failure).
 */
export function evidenceSinceMs(run, def) {
  let since = executedAtMs(run);
  const created = toMs(run?.createdAt);
  for (const j of evidenceJobs(run, def)) {
    const t = toMs(j.startedAt);
    since = Math.min(since, Number.isFinite(t) ? t : Number.isFinite(created) ? created : -Infinity);
  }
  return Number.isFinite(since) ? since : -Infinity;
}

/** Did run `r`'s latest attempt start after `sinceMs` (ties: a higher id than the accepted run)? */
function executedAfterSince(r, sinceMs, accepted) {
  const er = executedAtMs(r);
  return er > sinceMs || (er === sinceMs && (r.id ?? 0) > (accepted.id ?? 0));
}

/** Glob with `*` (any run of characters, including "/") — branch and job-name patterns. */
export function globMatch(pattern, value) {
  if (typeof pattern !== "string" || typeof value !== "string") return false;
  const re = new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return re.test(value);
}

/** Deterministic JSON: sorted object keys, no whitespace, undefined members dropped. */
export function canonicalJson(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  if (isObject(value)) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  throw new TypeError(`canonicalJson: unsupported ${typeof value}`);
}

function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// policy
// ---------------------------------------------------------------------------

/** Validate a parsed policy; returns problems (empty = valid). */
export function validatePolicy(policy) {
  const problems = [];
  if (!isObject(policy)) return ["policy is not an object"];
  if (policy.schema !== POLICY_SCHEMA) problems.push(`schema must be ${POLICY_SCHEMA}`);
  if (typeof policy.repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(policy.repository)) problems.push("repository must be owner/name");
  if (!isObject(policy.phases)) problems.push("phases must be an object");
  for (const p of PHASES) {
    const ph = policy.phases?.[p];
    if (!isObject(ph) || !nonEmptyString(ph.environment)) {
      problems.push(`phase ${p} needs an environment`);
      continue;
    }
    if (typeof ph.requiresManifest !== "boolean") problems.push(`phase ${p}: requiresManifest must be boolean`);
    const ew = ph.evaluatorWorkflow;
    if (!isObject(ew) || !WORKFLOW_PATH_RE.test(String(ew.path)) || !(Number.isInteger(ew.id) && ew.id > 0) || !Array.isArray(ew.refs) || ew.refs.length === 0 || !ew.refs.every((r) => nonEmptyString(r) && r.startsWith("refs/"))) {
      problems.push(`phase ${p}: evaluatorWorkflow needs {path, numeric id, refs[]} — the only workflow whose verdict for this phase is consumable`);
    }
    const va = ph.verdictArtifact;
    if (!isObject(va) || !nonEmptyString(va.name) || !nonEmptyString(va.file) || !nonEmptyString(va.producerJob)) problems.push(`phase ${p}: verdictArtifact needs {name, file, producerJob}`);
    if (ph.maxVerdictAgeHours !== undefined && !(Number.isFinite(ph.maxVerdictAgeHours) && ph.maxVerdictAgeHours > 0)) problems.push(`phase ${p}: maxVerdictAgeHours must be > 0`);
  }
  for (const p of Object.keys(policy.phases ?? {})) if (!PHASES.includes(p)) problems.push(`unknown phase ${p}`);
  if (!isObject(policy.components) || Object.keys(policy.components).length === 0) problems.push("components must be a non-empty object");
  for (const [id, c] of Object.entries(policy.components ?? {})) {
    if (typeof c?.waivable !== "boolean") problems.push(`component ${id}: waivable must be boolean`);
  }
  const d = policy.defaults ?? {};
  if (!Array.isArray(d.branches) || d.branches.length === 0) problems.push("defaults.branches must be non-empty");
  if (!(Number.isFinite(d.maxAgeHours) && d.maxAgeHours > 0)) problems.push("defaults.maxAgeHours must be > 0");
  if (!Array.isArray(policy.evidence) || policy.evidence.length === 0) return [...problems, "evidence must be a non-empty array"];
  const ids = new Set();
  for (const e of policy.evidence) {
    const where = `evidence ${e?.id ?? "?"}`;
    if (!nonEmptyString(e?.id)) { problems.push("evidence without id"); continue; }
    if (ids.has(e.id)) problems.push(`${where}: duplicate id`);
    ids.add(e.id);
    if (!policy.components?.[e.component]) problems.push(`${where}: unknown component ${e.component}`);
    if (!Array.isArray(e.phases) || e.phases.length === 0 || !e.phases.every((p) => PHASES.includes(p))) problems.push(`${where}: phases must name known phases`);
    if (!WORKFLOW_PATH_RE.test(String(e.workflowPath))) problems.push(`${where}: workflowPath must be a .github/workflows/<file>.yml path`);
    if (!(Number.isInteger(e.workflowId) && e.workflowId > 0)) problems.push(`${where}: workflowId must be the numeric workflow id`);
    if (!Array.isArray(e.events) || e.events.length === 0) problems.push(`${where}: events must be non-empty`);
    if (!SHA_BINDINGS.has(e.shaBinding)) problems.push(`${where}: shaBinding must be one of ${[...SHA_BINDINGS].join(", ")}`);
    if ((e.source === "current-run") !== (e.shaBinding === "current-run")) problems.push(`${where}: source current-run and shaBinding current-run go together`);
    if ((e.shaBinding === "head_sha_or_artifact" || e.shaBinding === "artifact") && !(nonEmptyString(e.shaArtifact?.name) && nonEmptyString(e.shaArtifact?.field) && (e.artifacts ?? []).some((a) => a?.name === e.shaArtifact.name && a.content))) {
      problems.push(`${where}: ${e.shaBinding} needs shaArtifact {name, field} naming a content-bound artifact`);
    }
    if (e.ageBasis !== undefined && !AGE_BASES.has(e.ageBasis)) problems.push(`${where}: ageBasis must be one of ${[...AGE_BASES].join(", ")}`);
    if (e.maxRuns !== undefined && !(Number.isInteger(e.maxRuns) && e.maxRuns > 0)) problems.push(`${where}: maxRuns must be a positive integer`);
    if (!Array.isArray(e.requiredJobs) || e.requiredJobs.length === 0 || !e.requiredJobs.every(nonEmptyString)) problems.push(`${where}: requiredJobs must list job names`);
    for (const jp of e.jobPatterns ?? []) {
      if (!nonEmptyString(jp?.pattern) || !(Number.isInteger(jp.min) && jp.min >= 1)) problems.push(`${where}: jobPatterns need pattern + min >= 1`);
    }
    for (const a of e.artifacts ?? []) {
      if (!nonEmptyString(a?.name) || !nonEmptyString(a?.producerJob)) problems.push(`${where}: artifacts need name + producerJob`);
      if (a?.content !== undefined && (!CONTENT_KINDS.has(a.content) || !nonEmptyString(a.file))) problems.push(`${where}: artifact ${a?.name} content must be a known kind with a file`);
      if (a?.floor !== undefined && !(a.floor === "trusted-manifest" && a.content === "db-certification")) problems.push(`${where}: artifact ${a?.name} floor must be "trusted-manifest" on a db-certification artifact`);
      if (a?.requiredSuites !== undefined) problems.push(...requiredSuitesProblems(a, where));
    }
    const kinds = (e.artifacts ?? []).map((a) => a?.content);
    const gateAt = kinds.indexOf("serving-gate");
    if (gateAt >= 0 && !kinds.slice(0, gateAt).includes("model-readiness")) {
      problems.push(`${where}: a serving-gate artifact must follow the model-readiness artifact of the same run — its canary is bound to that audit`);
    }
    for (const field of ["negativeEvidenceTitle", "subjectTitle"]) {
      if (e[field] === undefined) continue;
      // Only for lanes that test a SHA other than their own head: the title
      // (with {sha} = the SHA the run was dispatched to test) says which SHA
      // a run that left no artifact is about. negativeEvidenceTitle: a failed
      // run so titled is negative evidence about that SHA; subjectTitle: any
      // other title the workflow gives a run naming the SHA it tests (it only
      // keeps such a run off every other SHA). {sha} appears exactly once.
      if (e.shaBinding !== "head_sha_or_artifact" || typeof e[field] !== "string" || e[field].split("{sha}").length !== 2) {
        problems.push(`${where}: ${field} must be a pattern containing {sha} on head_sha_or_artifact evidence ({sha} exactly once)`);
      } else {
        try {
          new RegExp(e[field].replaceAll("{sha}", "0".repeat(40)));
          titleSubjectRe(e[field]);
        } catch {
          problems.push(`${where}: ${field} is not a valid regular expression`);
        }
      }
    }
    if (e.subjectTitle !== undefined && e.negativeEvidenceTitle === undefined) problems.push(`${where}: subjectTitle needs a negativeEvidenceTitle`);
    if (e.otherEnvironmentArtifacts !== undefined && !(Array.isArray(e.otherEnvironmentArtifacts) && e.otherEnvironmentArtifacts.length > 0 && e.otherEnvironmentArtifacts.every(nonEmptyString))) {
      problems.push(`${where}: otherEnvironmentArtifacts must list artifact names`);
    }
    if (e.maxAgeHours !== undefined && !(Number.isFinite(e.maxAgeHours) && e.maxAgeHours > 0)) problems.push(`${where}: maxAgeHours must be > 0`);
    if (e.notBefore !== undefined) {
      const ref = policy.evidence.find((x) => x?.id === e.notBefore?.evidence);
      if (!ref || !nonEmptyString(e.notBefore?.job)) problems.push(`${where}: notBefore must reference an evidence id + job`);
      else if (!e.phases.every((p) => ref.phases?.includes(p))) problems.push(`${where}: notBefore evidence must be required in the same phases`);
    }
  }
  for (const [comp, target] of Object.entries(policy.heldComponentScopes ?? {})) {
    if (!policy.components?.[target]) problems.push(`heldComponentScopes.${comp} names unknown component ${target}`);
  }
  const mutatorWatchProblems = (label, q, phases) => {
    const out = [];
    const ref = policy.evidence.find((x) => x?.id === q?.anchor?.evidence);
    if (!ref || !nonEmptyString(q?.anchor?.job) || !phases.every((p) => ref.phases?.includes(p))) out.push(`${label}.anchor must name an evidence id required in ${phases.join(", ")} + job`);
    // The anchor is read from the judged run's evaluated jobs: it must be a required job.
    else if (!(ref.requiredJobs ?? []).includes(q.anchor.job)) out.push(`${label}.anchor job "${q.anchor.job}" must be a required job of ${ref.id}`);
    if (!Array.isArray(q?.workflows) || q.workflows.length === 0) out.push(`${label}.workflows must be non-empty`);
    for (const w of q?.workflows ?? []) {
      // A watched mutator is pinned by its numeric workflow id, or — a
      // workflow that has no id yet because it is not on the default branch
      // (a drill landing together with this policy) — watched by its FILE
      // NAME (no workflowId): the Actions API lists the runs of
      // workflows/<file>/runs, and every run of that path counts, whatever its
      // id (a re-created workflow is still watched). Watching is fail-safe:
      // a broader match only ever HOLDs more verdicts, never fewer.
      if (!WORKFLOW_PATH_RE.test(String(w?.workflowPath)) || !(w?.workflowId === undefined || (Number.isInteger(w.workflowId) && w.workflowId > 0))) out.push(`${label}.workflows[] need workflowPath + numeric workflowId (or no workflowId: watched by file name)`);
      if (!Array.isArray(w?.mutationJobs) || w.mutationJobs.length === 0 || !w.mutationJobs.every(nonEmptyString)) out.push(`${label} ${w?.workflowPath}: mutationJobs must list job names`);
      if (w?.nonProductionTitle !== undefined) {
        try {
          new RegExp(w.nonProductionTitle);
        } catch {
          out.push(`${label} ${w?.workflowPath}: nonProductionTitle is not a valid regular expression`);
        }
      }
    }
    if (q?.maxRuns !== undefined && !(Number.isInteger(q.maxRuns) && q.maxRuns > 0 && q.maxRuns <= 100)) out.push(`${label}.maxRuns must be an integer in 1..100`);
    return out;
  };
  if (policy.postRolloutQuiescence !== undefined) problems.push(...mutatorWatchProblems("postRolloutQuiescence", policy.postRolloutQuiescence, ["post-rollout"]));
  const rc = policy.releaseCurrency;
  if (rc !== undefined) {
    if (!Array.isArray(rc?.phases) || rc.phases.length === 0 || !rc.phases.every((p) => PHASES.includes(p))) problems.push("releaseCurrency.phases must name known phases");
    else problems.push(...mutatorWatchProblems("releaseCurrency", rc, rc.phases));
  }
  if (policy.carryForward !== undefined) problems.push(...carryForwardProblems(policy));
  return problems;
}

/**
 * policy.carryForward: {mode, evidence[], sourceEvents[], markerJob,
 * carryArtifact, testedTreeArtifact, planArtifact} (each artifact {name, file}).
 * Only head_sha evidence can be carried. An id the policy does not define is
 * inert (a narrowed policy simply has nothing to carry): carry can only ever
 * replace the full-run verdict of evidence that is defined here.
 */
function carryForwardProblems(policy) {
  const cf = policy.carryForward;
  const label = "carryForward";
  if (!isObject(cf)) return [`${label} must be an object`];
  const problems = [];
  if (!CARRY_FORWARD_MODES.includes(cf.mode)) problems.push(`${label}.mode must be one of ${CARRY_FORWARD_MODES.join(", ")}`);
  if (!Array.isArray(cf.evidence) || cf.evidence.length === 0 || !cf.evidence.every(nonEmptyString) || new Set(cf.evidence).size !== cf.evidence.length) {
    problems.push(`${label}.evidence must list distinct evidence ids`);
  } else {
    for (const id of cf.evidence) {
      const e = (Array.isArray(policy.evidence) ? policy.evidence : []).find((x) => x?.id === id);
      if (e && e.shaBinding !== "head_sha") problems.push(`${label}.evidence ${id}: only head_sha evidence can be carried (it is ${e.shaBinding})`);
    }
  }
  if (!Array.isArray(cf.sourceEvents) || cf.sourceEvents.length === 0 || !cf.sourceEvents.every((ev) => CARRY_SOURCE_EVENTS.has(ev)) || new Set(cf.sourceEvents).size !== cf.sourceEvents.length) {
    problems.push(`${label}.sourceEvents must list distinct events among ${[...CARRY_SOURCE_EVENTS].join(", ")}`);
  }
  if (!nonEmptyString(cf.markerJob)) problems.push(`${label}.markerJob must name the carry-forward job of the main push run`);
  const names = [];
  for (const key of ["carryArtifact", "testedTreeArtifact", "planArtifact"]) {
    const a = cf[key];
    if (!isObject(a) || !nonEmptyString(a.name) || !nonEmptyString(a.file)) problems.push(`${label}.${key} needs {name, file}`);
    else names.push(a.name);
  }
  for (const key of ["carryArtifact", "planArtifact"]) {
    if (isObject(cf[key]) && nonEmptyString(cf[key].file) && !isJsonFile(cf[key].file)) problems.push(`${label}.${key}.file must be a .json file`);
  }
  if (new Set(names).size !== names.length) problems.push(`${label}: the carry, tested-tree and plan artifacts need distinct names`);
  return problems;
}

/**
 * The policy-pinned P07 suite floor (artifact requiredSuites): only on a
 * db-certification artifact, {services: {<requiredService>: {<file>: minCases >= 1}}}.
 */
function requiredSuitesProblems(a, where) {
  const label = `${where}: artifact ${a?.name} requiredSuites`;
  const rs = a.requiredSuites;
  if (a.content !== "db-certification") return [`${label} is only valid on a db-certification artifact`];
  if (!isObject(rs) || !isObject(rs.services) || Object.keys(rs.services).length === 0) return [`${label} needs a non-empty services object`];
  const problems = [];
  for (const [svc, suites] of Object.entries(rs.services)) {
    if (!(a.requiredServices ?? []).includes(svc)) problems.push(`${label}: ${svc} must also be a requiredServices entry`);
    if (!isObject(suites) || Object.keys(suites).length === 0) {
      problems.push(`${label}: ${svc} must pin at least one suite`);
      continue;
    }
    for (const [file, min] of Object.entries(suites)) {
      if (!nonEmptyString(file) || !(Number.isInteger(min) && min >= 1)) problems.push(`${label}: ${svc} ${file} needs an integer minimum of executed cases >= 1`);
    }
  }
  return problems;
}

/** Dotted-path lookup ("candidate.sha") into a parsed artifact document. */
export function getPath(doc, path) {
  let cur = doc;
  for (const key of String(path).split(".")) {
    if (!isObject(cur)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** Evidence definitions required for a phase, with phase overrides applied. */
export function requiredEvidence(policy, phase) {
  return policy.evidence
    .filter((e) => e.phases.includes(phase))
    .map((e) => {
      const o = e.phaseOverrides?.[phase] ?? {};
      return {
        ...e,
        branches: o.branches ?? e.branches ?? policy.defaults.branches,
        events: o.events ?? e.events,
        maxAgeHours: o.maxAgeHours ?? e.maxAgeHours ?? policy.defaults.maxAgeHours,
      };
    });
}

// ---------------------------------------------------------------------------
// scope
// ---------------------------------------------------------------------------

/**
 * The committed MODEL release scope (scope file `model` block): the release
 * kind (a model-production-readiness.mjs RELEASE_SCOPES key) and the model
 * pools the release requires servable (distinct AIVO model family ids).
 * Returns {model: {releaseKind, requiredPools} | null, problems}. An absent
 * block is null (no committed model scope: a model-scope release HOLDs on
 * model-scope-mismatch); a malformed one is a scope problem.
 */
export function resolveModelScope(block) {
  if (block === undefined || block === null) return { model: null, problems: [] };
  const problems = [];
  if (!isObject(block)) return { model: null, problems: ["scope file: model must be an object {releaseKind, requiredPools}"] };
  const releaseKind = typeof block.releaseKind === "string" && Object.hasOwn(RELEASE_SCOPES, block.releaseKind) ? block.releaseKind : null;
  if (!releaseKind) problems.push(`scope file: model.releaseKind must be one of ${Object.keys(RELEASE_SCOPES).join(", ")}`);
  const pools = Array.isArray(block.requiredPools) ? block.requiredPools : null;
  if (!pools || pools.length === 0 || !pools.every((id) => typeof id === "string" && MODEL_FAMILY.includes(id)) || new Set(pools).size !== pools.length) {
    problems.push("scope file: model.requiredPools must be a non-empty list of distinct AIVO model family ids");
  }
  if (problems.length) return { model: null, problems };
  return { model: { releaseKind, requiredPools: [...pools] }, problems };
}

/**
 * Resolve the release scope from the committed scope file, dispatch-time
 * not-applicable declarations and existing-gate waivers.
 * @returns {{mode, notApplicable: Array<{component, justification, source, ticket?, expires?}>, waivers: Array<{gate, justification}>, model: {releaseKind, requiredPools} | null, problems: string[]}}
 */
export function resolveScope({ policy, requestedMode = null, scopeFile = null, notApplicable = [], waivers = [], now = Date.now() }) {
  const problems = [];
  let model = null;
  const na = new Map();
  const add = (component, entry) => {
    if (na.has(component)) {
      // Two sources for one component: keep both justifications visible.
      const prev = na.get(component);
      na.set(component, { ...prev, justification: `${prev.justification} | ${entry.justification}`, source: `${prev.source}+${entry.source}` });
    } else na.set(component, { component, ...entry });
  };
  if (scopeFile !== null) {
    if (!isObject(scopeFile) || scopeFile.schema !== SCOPE_SCHEMA) problems.push(`scope file must be a ${SCOPE_SCHEMA} document`);
    else if (!isObject(scopeFile.notApplicable ?? {})) problems.push("scope file notApplicable must be an object");
    else {
      const m = resolveModelScope(scopeFile.model);
      model = m.model;
      problems.push(...m.problems);
      for (const [component, e] of Object.entries(scopeFile.notApplicable ?? {})) {
        const justification = typeof e?.justification === "string" ? e.justification.trim() : "";
        if (!nonEmptyString(e?.ticket)) problems.push(`scope file: ${component} needs an approval ticket`);
        if (!DATE_RE.test(String(e?.expires ?? "")) || !Number.isFinite(Date.parse(`${e.expires}T23:59:59Z`))) problems.push(`scope file: ${component} needs expires as a UTC date (YYYY-MM-DD)`);
        else if (Date.parse(`${e.expires}T23:59:59Z`) < now) problems.push(`scope file: ${component} not-applicable approval expired ${e.expires}`);
        add(component, { justification, source: "scope-file", ticket: e?.ticket ?? null, expires: e?.expires ?? null });
      }
    }
  }
  for (const n of notApplicable) add(n.component, { justification: String(n.justification ?? "").trim(), source: n.source ?? "dispatch" });
  for (const entry of na.values()) {
    const comp = policy.components?.[entry.component];
    if (!comp) problems.push(`not-applicable component "${entry.component}" is not a policy component`);
    else if (!comp.waivable) problems.push(`component "${entry.component}" is not waivable — it can never be declared not applicable`);
    if (entry.justification.replace(/\s+/g, "").length < MIN_JUSTIFICATION) problems.push(`not-applicable component "${entry.component}" needs an explicit justification (>= ${MIN_JUSTIFICATION} characters)`);
  }
  const ws = [];
  for (const w of waivers) {
    const justification = String(w.justification ?? "").trim();
    if (!policy.waivableGates?.[w.gate]) problems.push(`waiver "${w.gate}" is not a known waivable gate`);
    if (justification.replace(/\s+/g, "").length < MIN_JUSTIFICATION) problems.push(`waiver "${w.gate}" needs an explicit justification (>= ${MIN_JUSTIFICATION} characters)`);
    ws.push({ gate: w.gate, justification });
  }
  const derived = na.size > 0 || ws.length > 0 ? "emergency-partial" : "full";
  let mode = requestedMode ?? derived;
  if (!SCOPE_MODES.includes(mode)) {
    problems.push(`scope mode must be one of ${SCOPE_MODES.join(", ")}`);
    mode = "emergency-partial";
  } else if (mode === "full" && derived !== "full") {
    problems.push("scope full cannot carry not-applicable components or waivers — a release with any exclusion is emergency-partial");
    mode = "emergency-partial";
  } else if (mode === "emergency-partial" && derived === "full") {
    problems.push("scope emergency-partial must name what is excluded (a not-applicable component or a waiver)");
  }
  const sorted = [...na.values()].sort((a, b) => a.component.localeCompare(b.component));
  return { mode, notApplicable: sorted, waivers: ws.sort((a, b) => a.gate.localeCompare(b.gate)), model, problems };
}

/** Same members, any order (a pool list is a set; duplicates are refused upstream). */
const sameSet = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

/** Problems binding a document's declared model scope to the committed one. */
function modelScopeProblems(label, declared, committed) {
  if (!committed) {
    return [contentProblem(REASON.MODEL_SCOPE_MISMATCH, `${label}: no committed model release scope (production-release-scope.json model {releaseKind, requiredPools}) — model scope is never whatever a dispatch typed`)];
  }
  const out = [];
  if (declared.releaseKind !== undefined && declared.releaseKind !== committed.releaseKind) {
    out.push(contentProblem(REASON.MODEL_SCOPE_MISMATCH, `${label}: release kind ${declared.releaseKind ?? "unspecified"}, the committed scope is ${committed.releaseKind}`));
  }
  if (!sameSet(declared.requiredPools, committed.requiredPools)) {
    out.push(contentProblem(REASON.MODEL_SCOPE_MISMATCH, `${label}: required pools ${JSON.stringify(declared.requiredPools ?? null)}, the committed scope requires exactly ${JSON.stringify(committed.requiredPools)}`));
  }
  return out;
}

// ---------------------------------------------------------------------------
// run / job / artifact evaluation
// ---------------------------------------------------------------------------

function classifyJobConclusion(conclusion) {
  if (conclusion === "success") return null;
  if (conclusion === "skipped") return REASON.JOB_SKIPPED;
  if (conclusion === "cancelled") return REASON.JOB_CANCELLED;
  return REASON.JOB_FAILED;
}

function runIdentityProblems(run, def, { policy, candidateSha, currentRun }) {
  const problems = [];
  if (run.repository !== policy.repository) problems.push({ code: REASON.IDENTITY_REPOSITORY_MISMATCH, detail: `run ${run.id} repository ${run.repository}` });
  if (run.headRepository !== undefined && run.headRepository !== null && run.headRepository !== policy.repository) problems.push({ code: REASON.IDENTITY_REPOSITORY_MISMATCH, detail: `run ${run.id} head repository ${run.headRepository} (fork)` });
  if (run.path !== def.workflowPath) problems.push({ code: REASON.IDENTITY_WORKFLOW_MISMATCH, detail: `run ${run.id} workflow path ${run.path}, trusted ${def.workflowPath}` });
  if (run.workflowId !== def.workflowId) problems.push({ code: REASON.IDENTITY_WORKFLOW_MISMATCH, detail: `run ${run.id} workflow id ${run.workflowId}, trusted ${def.workflowId}` });
  if (!def.events.includes(run.event)) problems.push({ code: REASON.IDENTITY_EVENT_MISMATCH, detail: `run ${run.id} event ${run.event}, allowed ${def.events.join("|")}` });
  if (!def.branches.some((b) => globMatch(b, String(run.headBranch ?? "")))) problems.push({ code: REASON.IDENTITY_BRANCH_MISMATCH, detail: `run ${run.id} branch ${run.headBranch}, allowed ${def.branches.join("|")}` });
  if (def.shaBinding === "head_sha" && run.headSha !== candidateSha) problems.push({ code: REASON.IDENTITY_SHA_MISMATCH, detail: `run ${run.id} head ${run.headSha}` });
  // head_sha_or_artifact: a lane that deploys/tests a SHA other than its own
  // head binds through its artifact — and ONLY through it once its own bound
  // artifact names a SHA: a dispatch at main HEAD for an older candidate
  // (candidate_sha / release_sha) neither certifies HEAD nor counts against
  // it. A run without such an artifact binds by its head. artifact: ONLY the
  // artifact binds (a deploy-production run's head is the workflow ref, never
  // the candidate).
  if (def.shaBinding === "head_sha_or_artifact" && !headOrArtifactBindsCandidate(run, def, candidateSha)) {
    const named = [...artifactShas(run, def)];
    problems.push({ code: REASON.IDENTITY_SHA_MISMATCH, detail: named.length ? `run ${run.id} tested ${named.join(", ")} (its ${def.shaArtifact.name}.${def.shaArtifact.field}), not the candidate` : `run ${run.id} head ${run.headSha} and no ${def.shaArtifact.name}.${def.shaArtifact.field} naming the candidate` });
  }
  if (def.shaBinding === "artifact" && !artifactNamesCandidate(run, def, candidateSha)) {
    problems.push({ code: REASON.IDENTITY_SHA_MISMATCH, detail: `run ${run.id} head ${run.headSha} and no ${def.shaArtifact.name}.${def.shaArtifact.field} naming the candidate` });
  }
  // A run that POSITIVELY identifies another environment (its own artifact is
  // named for it, e.g. model-readiness-staging-<runId>) is not evidence for
  // this phase's environment. A run of unknown environment is kept (a failed
  // production audit that uploaded nothing must still count).
  for (const pattern of def.otherEnvironmentArtifacts ?? []) {
    const name = pattern.replaceAll("{runId}", String(run.id));
    if ((run.artifacts ?? []).some((a) => a.name === name && a.workflowRunId === run.id)) {
      problems.push({ code: REASON.IDENTITY_ENVIRONMENT_MISMATCH, detail: `run ${run.id} uploaded ${name}: it observed another environment` });
    }
  }
  if (def.shaBinding === "current-run" && !(currentRun && run.id === currentRun.id && run.runAttempt === currentRun.attempt)) {
    problems.push({ code: REASON.IDENTITY_RUN_MISMATCH, detail: `run ${run.id} attempt ${run.runAttempt} is not the evaluating run ${currentRun?.id ?? "?"} attempt ${currentRun?.attempt ?? "?"}` });
  }
  return problems;
}

/** Does the run's own (unexpired, content-read) shaArtifact name the candidate? */
function artifactNamesCandidate(run, def, candidateSha) {
  if (!def.shaArtifact) return false;
  const bound = (run.artifacts ?? []).filter((a) => a.name === def.shaArtifact.name && a.workflowRunId === run.id && a.workflowRunHeadSha === run.headSha && !a.expired && isObject(a.content));
  return bound.some((a) => String(getPath(a.content, def.shaArtifact.field) ?? "").toLowerCase() === candidateSha);
}

/** The well-formed SHAs the run's own (unexpired, content-read) shaArtifact names. */
export function artifactShas(run, def) {
  if (!def?.shaArtifact) return new Set();
  const bound = (run?.artifacts ?? []).filter((a) => a.name === def.shaArtifact.name && a.workflowRunId === run.id && a.workflowRunHeadSha === run.headSha && !a.expired && isObject(a.content));
  return new Set(bound.map((a) => String(getPath(a.content, def.shaArtifact.field) ?? "").toLowerCase()).filter((s) => SHA40_RE.test(s)));
}

/** A policy title pattern with {sha} as a named capture of whatever the title carries there. */
function titleSubjectRe(pattern) {
  return new RegExp(pattern.replace("{sha}", "(?<subject>.*)"), "i");
}

/**
 * The policy's negative-evidence title for ONE SHA. Case-insensitive: the
 * run-name carries the raw dispatch input (evaluated before any job), so a
 * run dispatched as `candidate_sha=ABC…` is about abc… — never discarded as
 * negative evidence because of how the input was typed.
 */
export function negativeEvidenceTitleRe(def, sha) {
  if (typeof def?.negativeEvidenceTitle !== "string") return null;
  return new RegExp(def.negativeEvidenceTitle.replaceAll("{sha}", escapeRegExp(String(sha).toLowerCase())), "i");
}

/**
 * The SHA a run's TITLE says it was dispatched to test, for lanes whose
 * run-name carries it (negativeEvidenceTitle / subjectTitle):
 *   {declared: false}                      the title names no SHA (a schedule
 *                                           or plain dispatch): it tested its head;
 *   {declared: true, sha, negative}        it names that SHA (lower-cased);
 *                                           `negative`: by the negative-evidence title;
 *   {declared: true, sha: null, negative}  it names something that is not a
 *                                           commit SHA (a malformed input the
 *                                           workflow refuses before testing
 *                                           anything): about no SHA at all.
 * An unobserved title (null) declares nothing — the run binds by its head.
 */
export function titleSubject(run, def) {
  const title = run?.displayTitle;
  if (typeof title !== "string") return { declared: false };
  for (const [field, negative] of [["negativeEvidenceTitle", true], ["subjectTitle", false]]) {
    if (typeof def?.[field] !== "string") continue;
    const m = titleSubjectRe(def[field]).exec(title);
    if (!m) continue;
    const s = String(m.groups?.subject ?? "").toLowerCase();
    return { declared: true, sha: SHA40_RE.test(s) ? s : null, negative };
  }
  return { declared: false };
}

/**
 * head_sha_or_artifact binding: a run whose own bound artifact names a SHA
 * TESTED that SHA — it binds to it and to nothing else (never to its head:
 * the workflow ref it happened to run on). Without such an artifact (a run
 * that failed before producing it, one still running, or an
 * unreadable/malformed artifact) a run whose TITLE names another SHA (or
 * no commit at all) was dispatched for that SHA: it is never evidence about
 * its head — nor positive evidence about the SHA it names (the title is a
 * dispatch input; only the artifact proves what was tested — the negative-
 * evidence and pending rules bind it to that SHA). Otherwise it binds by its
 * head; the artifact validators then hold a malformed artifact.
 */
export function headOrArtifactBindsCandidate(run, def, candidateSha) {
  const named = artifactShas(run, def);
  if (named.size > 0) return named.has(candidateSha);
  const subject = titleSubject(run, def);
  if (subject.declared && subject.sha !== run.headSha) return false;
  return run.headSha === candidateSha;
}

/**
 * Is run `r` (of the trusted workflow) ABOUT the candidate — and how:
 * "artifact" | "head" | "title" | null. Used for negative, inconclusive and
 * pending evidence, never for positive evidence.
 *   head_sha: its head.
 *   head_sha_or_artifact: its own bound artifact when it has one (only the
 *   SHA it names); else the SHA its title names (a run dispatched for
 *   another SHA — or for no commit — is not about its head); a run titled for
 *   the candidate at another head is about the candidate only by the
 *   negative-evidence title (e.g. not an internal-track store release); else
 *   its head.
 */
export function runIsAboutCandidate(r, def, candidateSha) {
  if (def.shaBinding === "head_sha_or_artifact") {
    const named = artifactShas(r, def);
    if (named.size > 0) return named.has(candidateSha) ? "artifact" : null;
    const subject = titleSubject(r, def);
    if (subject.declared) {
      if (subject.sha !== candidateSha) return null;
      if (r.headSha === candidateSha) return "head";
      return subject.negative ? "title" : null;
    }
  }
  return r.headSha === candidateSha ? "head" : null;
}

function jobsNamed(run, name) {
  return (run.jobs ?? []).filter((j) => j.name === name);
}

function artifactName(spec, run) {
  return spec.name.replaceAll("{runId}", String(run.id));
}

function selectArtifact(spec, run, producerJobs, { skewMs }) {
  const name = artifactName(spec, run);
  const named = (run.artifacts ?? []).filter((a) => a.name === name);
  if (named.length === 0) return { problem: { code: REASON.ARTIFACT_MISSING, detail: `${name} not uploaded by run ${run.id}` } };
  const fromRun = named.filter((a) => a.workflowRunId === run.id && a.workflowRunHeadSha === run.headSha);
  if (fromRun.length === 0) return { problem: { code: REASON.ARTIFACT_NOT_FROM_RUN, detail: `${name} is not bound to run ${run.id} @ ${run.headSha}` } };
  const live = fromRun.filter((a) => a.expired !== true);
  if (live.length === 0) return { problem: { code: REASON.ARTIFACT_EXPIRED, detail: `${name} expired` } };
  const windows = producerJobs
    .map((j) => [toMs(j.startedAt), toMs(j.completedAt)])
    .filter(([s, c]) => Number.isFinite(s) && Number.isFinite(c));
  const inWindow = live.filter((a) => {
    const t = toMs(a.createdAt);
    return Number.isFinite(t) && windows.some(([s, c]) => t >= s - skewMs && t <= c + skewMs);
  });
  if (inWindow.length === 0) {
    return { problem: { code: REASON.ARTIFACT_NOT_FROM_LATEST_ATTEMPT, detail: `${name} was not produced by the latest execution of ${spec.producerJob}` } };
  }
  if (inWindow.length > 1) return { problem: { code: REASON.ARTIFACT_AMBIGUOUS, detail: `${inWindow.length} ${name} artifacts from one producing job` } };
  return { artifact: inWindow[0] };
}

// ---------------------------------------------------------------------------
// artifact content validators (pure)
// ---------------------------------------------------------------------------

const contentProblem = (code, detail) => ({ code, detail });

const CONTENT_VALIDATORS = {
  "release-manifest"(doc, { candidateSha, candidate, run, spec, artifact }) {
    const problems = [];
    if (!isObject(doc) || doc.schemaVersion !== 1 || typeof doc.commit !== "string" || !isObject(doc.images)) {
      return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "not a schemaVersion 1 release manifest")] };
    }
    if (doc.commit !== candidateSha) problems.push(contentProblem(REASON.MANIFEST_COMMIT_MISMATCH, `${spec.role} manifest commit ${doc.commit}`));
    if (spec.role === "build" && String(doc.runId) !== String(run.id)) problems.push(contentProblem(REASON.MANIFEST_RUN_MISMATCH, `manifest runId ${doc.runId} != build run ${run.id}`));
    if (candidate.manifest && artifact.contentSha256 !== candidate.manifest.sha256) {
      problems.push(contentProblem(REASON.MANIFEST_DIGEST_MISMATCH, `${spec.role} manifest sha256 ${artifact.contentSha256} != promoted manifest ${candidate.manifest.sha256}`));
    }
    return { problems, facts: { sha256: artifact.contentSha256, commit: doc.commit, runId: String(doc.runId) } };
  },
  "db-certification"(doc, { candidateSha, context, spec }) {
    const dbm = context.dbCertification;
    if (!dbm?.manifest || !HEX64_RE.test(String(dbm.sha256 ?? ""))) {
      return { problems: [contentProblem(REASON.DB_CERTIFICATION_MANIFEST_MISSING, "the candidate's committed required-suite manifest was not provided")] };
    }
    const problems = verifyDbCertificationCombined(doc, { expectSha: candidateSha, manifest: dbm.manifest, manifestSha: dbm.sha256 })
      .map((f) => contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `${f.code}: ${f.message}`));
    const services = new Map((isObject(doc) && Array.isArray(doc.services) ? doc.services : []).map((s) => [s?.service, s]));
    // Required services: the policy's explicit minimum PLUS (floor) every
    // service the trusted manifest names — data-driven, so a service added to
    // the reviewed manifest (e.g. a third certified DB service) is required
    // as soon as it is present there.
    const floor = spec.floor === "trusted-manifest" ? context.dbCertificationFloor : null;
    const floorOk = spec.floor !== "trusted-manifest" || (isObject(floor?.manifest) && Array.isArray(floor.manifest.services) && HEX64_RE.test(String(floor.sha256 ?? "")));
    if (!floorOk) problems.push(contentProblem(REASON.DB_CERTIFICATION_FLOOR_MISSING, "the trusted (evaluator-ref) required-suite manifest was not provided — the candidate's own manifest alone could drop required suites"));
    const required = [...new Set([...(spec.requiredServices ?? []), ...(floorOk && floor ? floor.manifest.services.map((s) => s.id) : [])])];
    for (const svc of required) {
      const s = services.get(svc);
      const t = s?.totals ?? {};
      if (!s || s.verdict !== "PASS" || !(t.executed > 0) || t.skipped !== 0 || t.todo !== 0 || t.failed !== 0) {
        problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `db-certification service ${svc} not certified (executed=${t.executed} skipped=${t.skipped} failed=${t.failed})`));
      }
    }
    if (floorOk && floor) problems.push(...dbCertificationFloorProblems(services, floor.manifest));
    // The release policy's OWN pinned suite set + minimum executed cases: it
    // does not move with the candidate's manifest (nor with the evaluator
    // ref's, which IS the candidate in the usual promotion of main HEAD).
    if (spec.requiredSuites) problems.push(...dbCertificationPinnedProblems(services, spec.requiredSuites));
    return {
      problems,
      facts: {
        verdict: doc?.verdict ?? null,
        totals: doc?.totals ?? null,
        schemaRevision: doc?.schemaRevision?.latestMigration ?? null,
        requiredServices: required,
        floorManifestSha256: floorOk && floor ? floor.sha256 : null,
        policyPinnedSuites: Object.values(spec.requiredSuites?.services ?? {}).reduce((n, s) => n + Object.keys(s).length, 0),
      },
    };
  },
  "e2e-certification"(doc, { candidateSha, spec }) {
    if (!isObject(doc)) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "not a certification manifest")] };
    // Device evidence for a CANDIDATE must identify the release it ran
    // against (P06; g4): the executed test plan's digest (recomputed from the
    // embedded record, made for this SHA, listing exactly the certified
    // flows) and the served-service SHAs seed-preflight verified — every
    // fixture surface serving THIS SHA. A manifest without them proves a
    // binary passed some flows against some backend, not this release.
    const problems = verifyE2eCertificationManifest(doc, { sha: candidateSha, requireReleaseBinding: true }).map((p) => contentProblem(REASON.ARTIFACT_CONTENT_INVALID, p));
    if (doc.platform !== spec.platform) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `platform ${doc.platform}, expected ${spec.platform}`));
    if (Array.isArray(spec.suites) && !spec.suites.includes(doc.suite)) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `suite ${doc.suite} is not an accepted release suite (${spec.suites.join("|")}) — the device matrix runs only on the full lane`));
    return {
      problems,
      facts: {
        platform: doc.platform,
        suite: doc.suite,
        planned: doc.counts?.planned ?? null,
        passed: doc.counts?.passed ?? null,
        testPlanDigest: isObject(doc.testPlan) ? doc.testPlan.digest ?? null : null,
        servedShas: isObject(doc.servedRelease) && Array.isArray(doc.servedRelease.surfaces)
          ? Object.fromEntries(doc.servedRelease.surfaces.map((s) => [String(s?.name), s?.sha ?? null]))
          : null,
      },
    };
  },
  "mobile-release-evidence"(doc, { candidateSha }) {
    if (!isObject(doc)) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "not mobile release evidence")] };
    const problems = [];
    if (doc.gitSha !== candidateSha) problems.push(contentProblem(REASON.IDENTITY_SHA_MISMATCH, `mobile release evidence gitSha ${doc.gitSha}`));
    if (doc.track !== "production") problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `mobile release track ${doc.track}, expected production`));
    if (doc.profile !== "production") problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `mobile release profile ${doc.profile}, expected production`));
    if (doc.result !== "PASS") problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `mobile release result ${doc.result}`));
    return { problems, facts: { track: doc.track, version: doc.version ?? null } };
  },
  "deploy-report"(doc, { candidateSha, candidate, policy, phaseEnvironment, scope }) {
    if (!isObject(doc) || doc.schema !== DEPLOY_REPORT_SCHEMA) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${DEPLOY_REPORT_SCHEMA} document`)] };
    const problems = [];
    if (doc.environment !== phaseEnvironment) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `deploy report environment ${doc.environment}`));
    if (doc.ok !== true || !Array.isArray(doc.failures) || doc.failures.length > 0) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "deploy report records failures"));
    if (doc.dryRun === true) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "deploy report is a dry run — nothing was installed"));
    if (doc.commit !== candidateSha) problems.push(contentProblem(REASON.MANIFEST_COMMIT_MISMATCH, `deploy report commit ${doc.commit}`));
    if (candidate.manifest && doc.manifestSha256 !== candidate.manifest.sha256) problems.push(contentProblem(REASON.MANIFEST_DIGEST_MISMATCH, `deploy report manifest ${doc.manifestSha256}`));
    const na = new Set(scope.notApplicable.map((n) => n.component));
    const held = Array.isArray(doc.held) ? doc.held : [];
    const heldAccepted = [];
    for (const h of held) {
      const name = typeof h === "string" ? h : h?.name;
      const scopeComponent = policy.heldComponentScopes?.[name];
      if (scopeComponent && na.has(scopeComponent)) heldAccepted.push(name);
      else problems.push(contentProblem(REASON.COMPONENT_HELD, `${name} was HELD (not installed)${scopeComponent ? ` — its ${scopeComponent} scope is not declared not-applicable` : ""}`));
    }
    return { problems, facts: { deployed: doc.deployed ?? [], held: held.map((h) => (typeof h === "string" ? h : h?.name)), heldAcceptedAsNotApplicable: heldAccepted } };
  },
  "model-readiness"(doc, { phaseEnvironment, candidate, spec, scope }) {
    if (!isObject(doc) || doc.kind !== MODEL_AUDIT_KIND) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${MODEL_AUDIT_KIND} report`)] };
    const problems = [];
    if (doc.environment !== phaseEnvironment) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit environment ${doc.environment}`));
    // SCOPE: the audit judged the scope it was given; the release's scope is
    // the COMMITTED one. An audit of another kind or of other pools (a subset
    // such as only aivo-educore, or a superset) is not evidence for it.
    const declared = isObject(doc.scope) ? doc.scope : {};
    problems.push(...modelScopeProblems("audit scope", { releaseKind: declared.releaseKind ?? null, requiredPools: declared.requiredPools }, scope?.model ?? null));
    if (doc.exitCode !== 0) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit exitCode ${doc.exitCode} (HOLD)`));
    if (!Array.isArray(doc.blockers) || doc.blockers.length > 0) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit blockers ${JSON.stringify(doc.blockers ?? null)}`));
    // READINESS: every desired replica Ready (exit 0 with zero Ready replicas is
    // the F3 contradictory shape — never a pass), and the rollout observed.
    const dep = doc.deployment;
    if (!isObject(dep)) {
      problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "audit observed no deployment"));
    } else {
      if (!(Number.isInteger(dep.desiredReplicas) && dep.desiredReplicas > 0 && dep.readyReplicas === dep.desiredReplicas)) {
        problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit observed ${dep.readyReplicas ?? "?"}/${dep.desiredReplicas ?? "?"} Ready replicas — every desired replica (> 0) must be Ready`));
      }
      if (Number.isInteger(dep.generation) && !(Number.isInteger(dep.observedGeneration) && dep.observedGeneration >= dep.generation)) {
        problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit observed generation ${dep.observedGeneration ?? "?"} < ${dep.generation}: the rollout was not observed`));
      }
    }
    // IDENTITY: the audited deployment serves exactly the release manifest's
    // digest for this component (the chart renders <repository>@<digest>).
    let served = null;
    if (spec.imageComponent) {
      const img = candidate.manifest?.doc?.images?.[spec.imageComponent];
      if (!img || !nonEmptyString(img.repository) || !DIGEST_RE.test(String(img.digest ?? ""))) {
        problems.push(contentProblem(REASON.IMAGE_NOT_IN_MANIFEST, `${spec.imageComponent} is not digest-pinned in the promoted release manifest`));
      } else {
        const want = `${img.repository}@${img.digest}`;
        const images = isObject(dep) && Array.isArray(dep.images) ? dep.images.filter((i) => typeof i === "string") : [];
        const sameRepo = images.filter((ref) => imageRepository(ref) === img.repository);
        served = sameRepo;
        if (sameRepo.length === 0) problems.push(contentProblem(REASON.IMAGE_DIGEST_MISMATCH, `audit observed no ${img.repository} container (images: ${images.join(", ") || "none"}), expected ${want}`));
        for (const ref of sameRepo) if (ref !== want) problems.push(contentProblem(REASON.IMAGE_DIGEST_MISMATCH, `audit observed ${ref}, the release manifest pins ${want}`));
      }
    }
    // What the serving gate's READ half showed the audit, per required pool:
    // the served traffic binding the canary evidence must pin (below).
    const gatePools = isObject(doc.endpoints?.servingGate) && Array.isArray(doc.endpoints.servingGate.pools) ? doc.endpoints.servingGate.pools.filter(isObject) : [];
    const pools = (Array.isArray(declared.requiredPools) ? declared.requiredPools : []).map((id) => {
      const p = gatePools.find((x) => x.modelId === id) ?? {};
      return { modelId: id, deploymentId: nonEmptyString(p.deploymentId) ? p.deploymentId : null, artifactDigest: DIGEST_RE.test(String(p.artifactDigest ?? "")) ? p.artifactDigest : null, stage: nonEmptyString(p.stage) ? p.stage : null };
    });
    return {
      problems,
      facts: {
        observedAt: doc.observedAt ?? null,
        readyReplicas: dep?.readyReplicas ?? null,
        desiredReplicas: dep?.desiredReplicas ?? null,
        servedImages: served,
        scope: { releaseKind: declared.releaseKind ?? null, requiredPools: Array.isArray(declared.requiredPools) ? declared.requiredPools : null },
        pools,
      },
    };
  },
  "serving-gate"(doc, { candidateSha, phaseEnvironment, scope, siblings }) {
    // The post-rollout serving gate's evidence (model_serving_svc.serving_gate
    // EVIDENCE_KIND), produced by the SAME run as the audit: service-ready,
    // every committed pool PASS with an accepted runtime identity, and one
    // synthetic canary transaction per pool whose identity-verified receipt
    // pins the gated deployment/digest/stage on the traffic lane. It is bound
    // to the candidate and environment by its subject and to the audited
    // model by the per-pool artifact the audit observed served.
    if (!isObject(doc) || doc.kind !== SERVING_GATE_EVIDENCE_KIND) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${SERVING_GATE_EVIDENCE_KIND} document`)] };
    const problems = [];
    const bad = (detail, code = REASON.ARTIFACT_CONTENT_INVALID) => problems.push(contentProblem(code, detail));
    const subject = isObject(doc.subject) ? doc.subject : {};
    if (subject.candidateSha !== candidateSha) bad(`serving gate ran for candidate ${subject.candidateSha ?? "unknown"}`, REASON.IDENTITY_SHA_MISMATCH);
    if (subject.environment !== phaseEnvironment) bad(`serving gate ran against ${subject.environment ?? "an unknown environment"}, not ${phaseEnvironment}`, REASON.IDENTITY_ENVIRONMENT_MISMATCH);
    if (doc.decision !== "GO") bad(`serving gate ${doc.decision ?? "?"}: ${(Array.isArray(doc.reasonCodes) ? doc.reasonCodes : []).slice(0, 8).join(", ") || "no reason given"} — no canary proof`);
    else if (!Array.isArray(doc.reasonCodes) || doc.reasonCodes.length > 0) bad(`serving gate GO carries reasons ${JSON.stringify(doc.reasonCodes ?? null)}`);
    if (doc.readiness?.status !== "ready") bad(`serving gate readiness ${doc.readiness?.status ?? "unobserved"}`);
    const committed = scope?.model ?? null;
    problems.push(...modelScopeProblems("serving gate", { requiredPools: doc.requiredPools }, committed));
    const audit = siblings?.get("model-readiness") ?? null;
    if (!audit) bad("the serving gate is not accompanied by an audit of the same run — nothing binds its canary to the audited model", REASON.CANARY_NOT_BOUND);
    const gatePools = Array.isArray(doc.pools) ? doc.pools.filter(isObject) : [];
    const txs = Array.isArray(doc.transactions) ? doc.transactions.filter(isObject) : [];
    const required = committed?.requiredPools ?? (Array.isArray(doc.requiredPools) ? doc.requiredPools : []);
    const canaries = [];
    for (const id of required) {
      const p = gatePools.find((x) => x.modelId === id);
      const tx = txs.find((x) => x.modelId === id);
      if (!p) {
        bad(`${id}: not gated by the serving gate`);
        continue;
      }
      if (p.decision !== "PASS" || p.runtimeIdentity !== "accepted" || p.killSwitch !== "clear") bad(`${id}: pool ${p.decision ?? "?"}, runtime identity ${p.runtimeIdentity ?? "?"}, kill switch ${p.killSwitch ?? "?"}`);
      if (!nonEmptyString(p.deploymentId) || !DIGEST_RE.test(String(p.artifactDigest ?? "")) || !["canary", "production"].includes(p.stage)) bad(`${id}: the gate pinned no traffic binding (deployment ${p.deploymentId ?? "?"}, digest ${p.artifactDigest ?? "?"}, stage ${p.stage ?? "?"})`);
      if (!tx) {
        bad(`${id}: no synthetic canary transaction was sent`);
        continue;
      }
      if (tx.httpStatus !== 200 || tx.identityVerified !== true || tx.lane !== "traffic" || tx.guardrailReceipt !== true || tx.outputReturned !== true) {
        bad(`${id}: canary receipt HTTP ${tx.httpStatus ?? "?"}, identityVerified ${tx.identityVerified ?? "?"}, lane ${tx.lane ?? "?"}, guardrail receipt ${tx.guardrailReceipt ?? "?"}, output ${tx.outputReturned ?? "?"}`);
      }
      if (tx.deploymentId !== p.deploymentId || tx.artifactDigest !== p.artifactDigest || tx.runtimeArtifactDigest !== p.artifactDigest || tx.stage !== p.stage) {
        bad(`${id}: the canary was served by ${tx.deploymentId ?? "?"} ${tx.artifactDigest ?? "?"} (runtime ${tx.runtimeArtifactDigest ?? "?"}, ${tx.stage ?? "?"}), not the gated ${p.deploymentId ?? "?"} ${p.artifactDigest ?? "?"} (${p.stage ?? "?"})`);
      }
      // Bound to the AUDITED model: the audit (same run, same candidate
      // image) observed this pool served from exactly this binding.
      const seen = audit?.facts?.pools?.find((x) => x.modelId === id) ?? null;
      if (audit && !seen?.artifactDigest) bad(`${id}: the audit of this run observed no served artifact for this pool — the canary cannot be bound to it`, REASON.CANARY_NOT_BOUND);
      else if (seen && (seen.artifactDigest !== p.artifactDigest || seen.deploymentId !== p.deploymentId)) {
        bad(`${id}: the canary ran ${p.deploymentId ?? "?"} ${p.artifactDigest ?? "?"}, the audit observed ${seen.deploymentId ?? "?"} ${seen.artifactDigest}`, REASON.CANARY_NOT_BOUND);
      }
      canaries.push({ modelId: id, deploymentId: p.deploymentId ?? null, artifactDigest: p.artifactDigest ?? null, stage: p.stage ?? null, httpStatus: tx.httpStatus ?? null });
    }
    // Ordering: dependency/readiness (the audit) before serving (the gate).
    const gateAt = toMs(doc.observedAt);
    const auditAt = toMs(audit?.facts?.observedAt);
    if (!Number.isFinite(gateAt)) bad("serving gate evidence carries no observation time");
    else if (Number.isFinite(auditAt) && gateAt < auditAt - FUTURE_TOLERANCE_MS) bad(`serving gate observed ${doc.observedAt}, before the audit it is bound to (${audit.facts.observedAt})`, REASON.CANARY_NOT_BOUND);
    return { problems, facts: { observedAt: doc.observedAt ?? null, decision: doc.decision ?? null, requiredPools: Array.isArray(doc.requiredPools) ? doc.requiredPools : null, canaries } };
  },
  "candidate-attestation"(doc, { candidateSha, run, def, spec }) {
    // The run's own attestation of WHAT it tested: this candidate, this
    // workflow, this run and its head (an attestation copied from another
    // run, or one naming the run's head while it tested something else,
    // never counts), covering every other required job.
    if (!isObject(doc) || doc.schema !== CANDIDATE_ATTESTATION_SCHEMA) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${CANDIDATE_ATTESTATION_SCHEMA} document`)] };
    const problems = [];
    if (String(doc.sha ?? "").toLowerCase() !== candidateSha) problems.push(contentProblem(REASON.IDENTITY_SHA_MISMATCH, `attestation names ${doc.sha ?? "no SHA"}, not the candidate`));
    if (doc.workflowPath !== def?.workflowPath) problems.push(contentProblem(REASON.IDENTITY_WORKFLOW_MISMATCH, `attestation is for ${doc.workflowPath ?? "no workflow"}, not ${def?.workflowPath}`));
    if (String(doc.runId ?? "") !== String(run.id)) problems.push(contentProblem(REASON.IDENTITY_RUN_MISMATCH, `attestation was written by run ${doc.runId ?? "?"}, not ${run.id}`));
    if (doc.headSha !== run.headSha) problems.push(contentProblem(REASON.IDENTITY_RUN_MISMATCH, `attestation records head ${doc.headSha ?? "?"}, the run's head is ${run.headSha}`));
    const covered = new Set(Array.isArray(doc.jobs) ? doc.jobs : []);
    const missing = (def?.requiredJobs ?? []).filter((j) => j !== spec.producerJob && !covered.has(j));
    if (missing.length) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `attestation does not cover required job(s) ${missing.join(", ")}`));
    return { problems, facts: { sha: doc.sha ?? null, event: doc.event ?? null, headSha: doc.headSha ?? null } };
  },
  "production-release-verdict"(doc, { candidateSha, candidate, policy, run, context }) {
    // The post-rollout verdict of an actual deploy-production run: sealed (and
    // HMAC-verified when a key is configured), online, produced BY this run,
    // a verified rollout (ROLLOUT_VERIFIED[_PARTIAL]) of this exact commit and — when a manifest is being re-pinned —
    // for byte-identical manifest bytes.
    if (!isObject(doc) || doc.schema !== VERDICT_SCHEMA) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${VERDICT_SCHEMA} document`)] };
    const problems = [];
    const hmacKey = context.hmacKey ?? null;
    const integrity = verifyVerdictIntegrity(doc, { hmacKey, requireSignature: Boolean(hmacKey) });
    for (const e of integrity.errors) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `release verdict integrity: ${e}`));
    if (doc.phase !== "post-rollout") problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `release verdict phase ${doc.phase}`));
    if (!ROLLOUT_VERIFIED_DECISIONS.includes(doc.decision)) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, RETIRED_GO_DECISIONS.includes(doc.decision) ? `the release verdict claims ${doc.decision}, a retired decision — a candidate-evidence verdict never issues a production GO` : `the production installation ended ${doc.decision} — its rollout was never verified`));
    if (doc.candidate?.sha !== candidateSha) problems.push(contentProblem(REASON.IDENTITY_SHA_MISMATCH, `release verdict is for ${doc.candidate?.sha}`));
    for (const p of evaluatorProvenanceProblems(doc, policy)) problems.push(contentProblem(REASON.EVALUATOR_UNTRUSTED, p));
    if (String(doc.evaluator?.runId ?? "") !== String(run.id)) problems.push(contentProblem(REASON.IDENTITY_RUN_MISMATCH, `release verdict was evaluated by run ${doc.evaluator?.runId ?? "?"}, not ${run.id}`));
    if (candidate.manifest && doc.candidate?.manifest?.sha256 !== candidate.manifest.sha256) {
      problems.push(contentProblem(REASON.MANIFEST_DIGEST_MISMATCH, `released manifest sha256 ${doc.candidate?.manifest?.sha256 ?? "?"} != ${candidate.manifest.sha256}`));
    }
    // policy.sha256 is recorded, not compared: a release made under an older
    // (then-committed, main-only evaluator) policy must stay re-pinnable.
    return { problems, facts: { decision: doc.decision ?? null, scope: doc.scope?.mode ?? null, verdictSha256: doc.integrity?.sha256 ?? null, manifestSha256: doc.candidate?.manifest?.sha256 ?? null, policySha256: doc.policy?.sha256 ?? null } };
  },
};

/**
 * The evaluator-ref manifest floor: every acceptance-group suite of every
 * service in the evaluator workflow's OWN checkout of the manifest must be in
 * the attestation, certified (suite verdict PASS) and executed. It catches an
 * OLDER or divergent candidate whose manifest dropped such a suite, and makes
 * a service added there (e.g. a third DB service) required. It gives nothing
 * when the candidate IS the evaluator ref (the usual promotion of main HEAD):
 * then both manifests are the same bytes. The policy-pinned floor
 * (dbCertificationPinnedProblems) is what a candidate's own tree cannot lower.
 */
export function dbCertificationFloorProblems(servicesById, floorManifest) {
  const problems = [];
  for (const svc of floorManifest?.services ?? []) {
    const attested = servicesById.get(svc.id);
    if (!attested) continue; // reported by the required-services check
    const suites = new Map((Array.isArray(attested.suites) ? attested.suites : []).map((x) => [x?.file, x]));
    for (const [group, files] of Object.entries(svc.acceptance ?? {})) {
      for (const file of Array.isArray(files) ? files : []) {
        const s = suites.get(file);
        if (!s) problems.push(contentProblem(REASON.DB_CERTIFICATION_BELOW_FLOOR, `${svc.id}: ${file} (acceptance group ${group} of the trusted manifest) is absent from the attestation — the candidate's manifest dropped a required suite`));
        else if (s.verdict !== "PASS" || !(s.counts?.executed >= 1)) problems.push(contentProblem(REASON.DB_CERTIFICATION_BELOW_FLOOR, `${svc.id}: ${file} (acceptance group ${group}) is not certified (verdict ${s.verdict ?? "?"}, executed ${s.counts?.executed ?? "?"})`));
      }
    }
  }
  return problems;
}

/**
 * The release policy's pinned P07 floor (db-certification artifact
 * requiredSuites): every pinned suite must be in the attestation with suite
 * verdict PASS, zero failed/skipped/todo cases and at least the pinned number
 * of EXECUTED cases — whatever the candidate's manifest (and so its
 * attestation's own minCases) says. Removing a suite or lowering a count is a
 * reviewed change to the policy file (and its policy.sha256), not a silent
 * side effect of editing the test manifest.
 */
export function dbCertificationPinnedProblems(servicesById, requiredSuites) {
  const problems = [];
  for (const [svc, pinned] of Object.entries(requiredSuites?.services ?? {})) {
    const attested = servicesById.get(svc);
    if (!attested) continue; // reported by the required-services check (a pinned service is a required service)
    const suites = new Map((Array.isArray(attested.suites) ? attested.suites : []).map((x) => [x?.file, x]));
    for (const [file, min] of Object.entries(pinned ?? {})) {
      const s = suites.get(file);
      const c = s?.counts ?? {};
      if (!s) {
        problems.push(contentProblem(REASON.DB_CERTIFICATION_BELOW_FLOOR, `${svc}: ${file} (pinned by the release policy, >= ${min} executed) is absent from the attestation — dropping it needs a reviewed change to requiredSuites in candidate-evidence-policy.json`));
      } else if (s.verdict !== "PASS" || !(c.executed >= min) || c.failed !== 0 || c.skipped !== 0 || c.todo !== 0) {
        problems.push(contentProblem(REASON.DB_CERTIFICATION_BELOW_FLOOR, `${svc}: ${file} executed ${c.executed ?? "?"} case(s) (verdict ${s.verdict ?? "?"}, failed ${c.failed ?? "?"}, skipped ${c.skipped ?? "?"}, todo ${c.todo ?? "?"}) — the release policy pins >= ${min} executed, none failed/skipped/todo`));
      }
    }
  }
  return problems;
}

/** Repository part of an image reference (strip @digest, else :tag after the last "/"). */
export function imageRepository(ref) {
  const s = String(ref);
  const at = s.indexOf("@");
  if (at > 0) return s.slice(0, at);
  const slash = s.lastIndexOf("/");
  const colon = s.lastIndexOf(":");
  return colon > slash ? s.slice(0, colon) : s;
}

// ---------------------------------------------------------------------------
// evidence evaluation
// ---------------------------------------------------------------------------

function evaluateEvidence(def, { snapshot, policy, phase, candidate, candidateSha, contentSha = null, scope, context, now, currentRun, anchors }) {
  const entry = {
    id: def.id,
    component: def.component,
    workflowPath: def.workflowPath,
    workflowId: def.workflowId,
    status: "HOLD",
    reasons: [],
  };
  const hold = (code, detail) => entry.reasons.push({ code, detail });
  const observed = snapshot?.evidence?.[def.id];
  if (!observed) {
    hold(REASON.EVIDENCE_UNOBSERVABLE, "no observation was collected for this evidence");
    return entry;
  }
  for (const err of observed.errors ?? []) hold(REASON.EVIDENCE_UNOBSERVABLE, String(err));
  if (entry.reasons.length) return entry;

  const skewMs = (policy.defaults.artifactClockSkewSeconds ?? 120) * 1000;
  const runs = Array.isArray(observed.runs) ? observed.runs : [];
  const ignored = [];
  let candidates = [];
  for (const run of runs) {
    const problems = runIdentityProblems(run, def, { policy, candidateSha, currentRun });
    if (problems.length) ignored.push({ runId: run.id, reasons: problems });
    else candidates.push(run);
  }
  // Whole-run skips (e.g. a workflow_run lane whose gate did not apply) are
  // not evidence; they are recorded, never counted.
  const skipped = candidates.filter((r) => r.status === "completed" && r.conclusion === "skipped");
  candidates = candidates.filter((r) => !(r.status === "completed" && r.conclusion === "skipped"));
  for (const r of skipped) ignored.push({ runId: r.id, reasons: [{ code: REASON.RUN_SKIPPED, detail: `run ${r.id} skipped as a whole` }] });
  if (def.notBefore) {
    const anchor = anchors.get(`${def.notBefore.evidence}::${def.notBefore.job}`);
    if (!Number.isFinite(anchor)) {
      hold(REASON.EVIDENCE_PREDATES_ROLLOUT, `no completed ${def.notBefore.job} in ${def.notBefore.evidence} to anchor this observation`);
      entry.ignoredRuns = ignored;
      return entry;
    }
    // Judged by when the run's EVIDENCE began (its oldest required job, never
    // later than its latest attempt's start): a re-run of the audit after the
    // rollout is an observation after the rollout, but re-running some OTHER
    // job of a pre-rollout audit carries the old observation over unchanged.
    const since = new Map(candidates.map((r) => [r, evidenceSinceMs(r, def)]));
    const before = candidates.filter((r) => !(since.get(r) >= anchor));
    candidates = candidates.filter((r) => since.get(r) >= anchor);
    for (const r of before) ignored.push({ runId: r.id, reasons: [{ code: REASON.EVIDENCE_PREDATES_ROLLOUT, detail: `run ${r.id}: its evidence began before ${def.notBefore.job} completed` }] });
  }
  if (ignored.length) entry.ignoredRuns = ignored;
  if (candidates.length === 0) {
    hold(REASON.EVIDENCE_MISSING, `no ${def.workflowPath} run satisfies the identity policy for ${candidateSha}`);
    const codes = new Set();
    for (const i of ignored) for (const r of i.reasons) codes.add(r.code);
    for (const code of [...codes].sort()) hold(code, `${ignored.filter((i) => i.reasons.some((r) => r.code === code)).length} run(s) rejected`);
    return entry;
  }
  // Latest EXECUTION wins (run_started_at resets on a re-run): a failed re-run
  // of an older-created run that executed after a green, later-created run
  // is the newest evidence about this candidate — never outvoted by creation
  // order.
  candidates.sort(byExecutionDesc);
  const run = candidates[0];
  Object.assign(entry, {
    runId: run.id,
    runAttempt: run.runAttempt,
    event: run.event,
    headBranch: run.headBranch,
    headSha: run.headSha,
    runStatus: run.status,
    conclusion: run.conclusion,
    htmlUrl: run.htmlUrl ?? null,
  });
  if (candidates.length > 1) entry.supersededRuns = candidates.slice(1).map((r) => ({ runId: r.id, runAttempt: r.runAttempt, conclusion: r.conclusion }));
  if (Array.isArray(run.previousAttempts) && run.previousAttempts.length) {
    // Recorded compactly (attempt, conclusion, start) — never the job lists.
    entry.previousAttempts = run.previousAttempts.filter(isObject).map((a) => ({ attempt: a.attempt, conclusion: a.conclusion ?? null, ...(a.runStartedAt ? { runStartedAt: a.runStartedAt } : {}) }));
  }
  // "Newer than the accepted run" is measured against when its EVIDENCE
  // began, not when its latest attempt started: a partial re-run of an older
  // run (e.g. "Re-run this job" on its cheap gate job) wins selection above
  // but carries its old evidence over — every failure (or still-running run)
  // for the candidate observed since that evidence began still counts.
  const acceptedSince = evidenceSinceMs(run, def);
  entry.evidenceSince = Number.isFinite(acceptedSince) ? new Date(acceptedSince).toISOString() : null;

  // --- negative evidence is never discarded --------------------------------
  // A run of the SAME trusted workflow (repository, no fork, path + id,
  // allowed branch) FOR THE EXACT CANDIDATE whose latest attempt executed
  // AFTER the accepted run's evidence began and completed as a failure is
  // negative evidence about this candidate even if its event is not one the
  // policy accepts as positive evidence (e.g. the post-deploy workflow_run
  // device lane failing after a green scheduled full lane). "For the
  // candidate" (runIsAboutCandidate): its head SHA; for a lane that tests a
  // SHA other than its own head (head_sha_or_artifact) its bound artifact
  // (then only the SHA it names), else the SHA its title names — the
  // operator-dispatched exact-release device lane / candidate_sha /
  // release_sha dispatch runs at main HEAD and, when it fails before
  // producing any artifact (e.g. at seed-preflight), only its title names
  // the SHA it was dispatched for: negative evidence about THAT SHA (case-
  // insensitively), never about the HEAD it ran on. Merge-commit events
  // (pull_request*) test other code and are excluded; artifact-only /
  // current-run evidence has no such lanes.
  const titlePending = [];
  if (def.shaBinding === "head_sha" || def.shaBinding === "head_sha_or_artifact") {
    const forCandidate = (r) => runIsAboutCandidate(r, def, candidateSha);
    const negatives = [];
    const inconclusive = [];
    for (const r of runs) {
      if (r.id === run.id || MERGE_COMMIT_EVENTS.has(r.event)) continue;
      if (r.status !== "completed") {
        // A dispatch for the candidate that is still running at another head
        // (bound only by its title — not an identity-matching run, so the
        // pending rule below cannot see it) has an outcome nobody knows yet.
        if (def.events.includes(r.event) && executedAfterSince(r, acceptedSince, run) && forCandidate(r) === "title" && runIdentityProblems(r, { ...def, shaBinding: "none" }, { policy, candidateSha, currentRun }).length === 0) titlePending.push(r);
        continue;
      }
      const negative = NEGATIVE_CONCLUSIONS.has(r.conclusion) && executedAfterSince(r, acceptedSince, run);
      // A cancelled (or otherwise inconclusive) run is not a verdict by
      // itself — post-deploy device lanes are superseded by cancel-in-progress
      // as a matter of course — but a job that failed BEFORE the cancellation
      // is, and so is a failed earlier attempt a cancelled re-run hides.
      const findings = negative ? null : inconclusiveRunFindings(r, acceptedSince, run);
      if (!negative && findings.failed.length === 0 && findings.inconclusive.length === 0) continue;
      const via = forCandidate(r);
      if (!via) continue;
      // Trusted-workflow identity (event and SHA binding aside — the binding is `via`).
      if (runIdentityProblems(r, { ...def, events: [r.event], shaBinding: "none" }, { policy, candidateSha, currentRun }).length) continue;
      if (negative) negatives.push({ r, via, detail: `concluded ${r.conclusion}` });
      else if (findings.failed.length) negatives.push({ r, via, detail: findings.failed.join("; ") });
      else inconclusive.push({ r, via, detail: findings.inconclusive.join("; ") });
    }
    const since = entry.evidenceSince ?? "an unknown time";
    for (const { r, via, detail } of negatives) {
      hold(REASON.NEWER_RUN_FAILED, `run ${r.id} (${r.event}, attempt ${r.runAttempt}) of ${def.workflowPath} for this candidate (bound by ${via}) ${detail} after the accepted run ${run.id}'s evidence began (${since})`);
    }
    for (const { r, via, detail } of inconclusive) {
      hold(REASON.NEWER_RUN_INCONCLUSIVE, `run ${r.id} (${r.event}, attempt ${r.runAttempt}) of ${def.workflowPath} for this candidate (bound by ${via}): ${detail} — after the accepted run ${run.id}'s evidence began (${since})`);
    }
    if (negatives.length) entry.newerFailedRuns = negatives.map(({ r, via }) => ({ runId: r.id, event: r.event, runAttempt: r.runAttempt, conclusion: r.conclusion, boundBy: via, htmlUrl: r.htmlUrl ?? null }));
    if (inconclusive.length) entry.newerInconclusiveRuns = inconclusive.map(({ r, via }) => ({ runId: r.id, event: r.event, runAttempt: r.runAttempt, conclusion: r.conclusion, boundBy: via, htmlUrl: r.htmlUrl ?? null }));
  }
  // An identity-matching run for the candidate that is still running and
  // started after the accepted evidence began has an outcome nobody knows
  // yet: pending, never "probably fine" (only reachable when the accepted
  // run was re-run in part — otherwise the newer run would BE the evidence).
  const pending = [...candidates.filter((r) => r !== run && r.status !== "completed" && executedAfterSince(r, acceptedSince, run)), ...titlePending];
  for (const r of pending) {
    hold(REASON.EVIDENCE_PENDING, `run ${r.id} (${r.event}, attempt ${r.runAttempt}) for this candidate${titlePending.includes(r) ? " (bound by title)" : ""} is ${r.status} and started after the accepted run ${run.id}'s evidence began (${entry.evidenceSince ?? "an unknown time"})`);
  }
  if (pending.length) entry.newerPendingRuns = pending.map((r) => ({ runId: r.id, event: r.event, runAttempt: r.runAttempt, status: r.status, htmlUrl: r.htmlUrl ?? null }));

  const isCurrent = def.shaBinding === "current-run";
  // --- a partial re-run never yields a better verdict ----------------------
  // The accepted run wins selection by its latest attempt, but its evidence
  // began earlier. Without that partial re-run the NEWEST identity-matching
  // run executed since would be THE evidence and judged in full — a
  // cancelled run, a skipped required job, an unbound artifact (the base
  // judged the newest run and HOLDs on all of these). So that run is judged
  // here exactly as if it had been selected (recursively: its own newer runs
  // count against it) and every reason it would HOLD for holds the
  // candidate. Its age is not re-judged (the accepted run's is). Only a
  // "Re-run all jobs" — evidence that began after it — supersedes it.
  const newest = isCurrent ? null : candidates.find((r) => r !== run && executedAfterSince(r, acceptedSince, run));
  if (newest && newest.status === "completed" && !(entry.newerFailedRuns ?? []).some((n) => n.runId === newest.id)) {
    const sub = evaluateEvidence(def, {
      snapshot: { ...snapshot, evidence: { ...snapshot.evidence, [def.id]: { ...observed, runs: runs.filter((r) => r !== run) } } },
      policy,
      phase,
      candidate,
      candidateSha,
      scope,
      context,
      now,
      currentRun,
      anchors: new Map(anchors),
    });
    const carried = sub.reasons.filter((r) => r.code !== REASON.EVIDENCE_STALE);
    // A failed job is a failure about the code unless the run was cancelled
    // and it failed only afterwards (an always() gate judging cancelled inputs).
    const jobFailureIsVerdict = !isInconclusiveConclusion(newest.conclusion) || failedBeforeCancellation(newest.jobs).length > 0;
    const codeFor = (c) => {
      if (c === REASON.RUN_FAILED || c === REASON.NEWER_RUN_FAILED || (c === REASON.JOB_FAILED && jobFailureIsVerdict)) return REASON.NEWER_RUN_FAILED;
      if (c === REASON.EVIDENCE_PENDING || c === REASON.EVIDENCE_UNOBSERVABLE) return c; // unknown stays unknown
      return REASON.NEWER_RUN_INCONCLUSIVE;
    };
    for (const r of carried) {
      const code = codeFor(r.code);
      hold(code, `run ${newest.id} (${newest.event}, attempt ${newest.runAttempt}) executed after the accepted run ${run.id}'s evidence began (${entry.evidenceSince ?? "an unknown time"}) and, judged as the evidence, HOLDs: ${r.code} — ${r.detail}`);
    }
    if (carried.length) {
      entry.newerRuns = [{ runId: newest.id, event: newest.event, runAttempt: newest.runAttempt, conclusion: newest.conclusion, reasonCodes: [...new Set(carried.map((r) => r.code))].sort(), htmlUrl: newest.htmlUrl ?? null }];
    }
  }
  // An unfinished run cannot be judged: jobs that have not been scheduled yet
  // are pending (not missing), artifacts are not produced yet and age is not
  // final. Only already-final job failures are reported alongside "pending".
  const runPending = !isCurrent && run.status !== "completed";
  if (!isCurrent) {
    if (runPending) hold(REASON.EVIDENCE_PENDING, `run ${run.id} attempt ${run.runAttempt} is ${run.status}`);
    else if (run.conclusion === "cancelled") hold(REASON.RUN_CANCELLED, `run ${run.id} attempt ${run.runAttempt} cancelled`);
    else if (run.conclusion !== "success") hold(REASON.RUN_FAILED, `run ${run.id} attempt ${run.runAttempt} concluded ${run.conclusion}`);
  }
  if (run.jobsComplete !== true) hold(REASON.EVIDENCE_UNOBSERVABLE, `job list for run ${run.id} was not fully observed`);

  // --- required jobs (latest executions) --------------------------------
  const jobEntries = [];
  const evaluated = [];
  const judge = (job, label) => {
    evaluated.push(job);
    jobEntries.push({ name: job.name, id: job.id, runAttempt: job.runAttempt ?? null, status: job.status, conclusion: job.conclusion ?? null, completedAt: job.completedAt ?? null });
    if (job.status !== "completed") hold(REASON.EVIDENCE_PENDING, `${label} is ${job.status}`);
    else {
      const code = classifyJobConclusion(job.conclusion);
      if (code) hold(code, `${label} concluded ${job.conclusion}`);
    }
  };
  for (const name of def.requiredJobs) {
    const found = jobsNamed(run, name);
    if (found.length === 0 && !runPending) hold(REASON.JOB_MISSING, `required job "${name}" absent from run ${run.id}`);
    for (const j of found) judge(j, `required job "${name}"`);
  }
  for (const jp of def.jobPatterns ?? []) {
    const found = (run.jobs ?? []).filter((j) => globMatch(jp.pattern, j.name));
    if (found.length < jp.min && !runPending) hold(REASON.JOB_MISSING, `${found.length} job(s) match "${jp.pattern}", need >= ${jp.min}`);
    for (const j of found) judge(j, `job "${j.name}"`);
  }
  entry.jobs = jobEntries;
  if (runPending) {
    // Report what is already final; age and artifacts are judged once it completes.
    entry.status = "HOLD";
    return entry;
  }

  // --- freshness ----------------------------------------------------------
  // Evidence is as old as its OLDEST required part: "re-run failed jobs"
  // carries the untouched siblings over with their ORIGINAL completion time,
  // so re-running one job must not make an expired scan look fresh. The
  // current run's rollout (ageBasis newest-job) is judged by when it finished
  // — a post-rollout verdict re-run days later describes an old rollout.
  const completions = evaluated.map((j) => toMs(j.completedAt)).filter(Number.isFinite);
  const basis = def.ageBasis ?? "oldest-job";
  const completedAtMs = completions.length ? (basis === "newest-job" ? Math.max(...completions) : Math.min(...completions)) : toMs(run.updatedAt);
  if (completions.length) {
    entry.newestJobCompletedAt = new Date(Math.max(...completions)).toISOString();
    entry.ageBasis = basis;
  }
  if (Number.isFinite(completedAtMs)) {
    entry.completedAt = new Date(completedAtMs).toISOString();
    entry.ageHours = round2((now - completedAtMs) / HOUR_MS);
    const future = completions.some((t) => t > now + FUTURE_TOLERANCE_MS) || completedAtMs > now + FUTURE_TOLERANCE_MS;
    if (future) hold(REASON.EVIDENCE_TIMESTAMP_INVALID, `a completion time is in the future (newest ${entry.newestJobCompletedAt ?? entry.completedAt})`);
    else if (entry.ageHours > def.maxAgeHours) hold(REASON.EVIDENCE_STALE, `evidence is ${entry.ageHours}h old (${basis === "newest-job" ? "since its last job completed" : "its oldest required job"}; max ${def.maxAgeHours}h)`);
  } else if (!entry.reasons.some((r) => r.code === REASON.EVIDENCE_PENDING)) {
    hold(REASON.EVIDENCE_TIMESTAMP_INVALID, "no completion time observable");
  }
  for (const j of evaluated) {
    const t = toMs(j.completedAt);
    if (j.status === "completed" && Number.isFinite(t)) anchors.set(`${def.id}::${j.name}`, Math.max(anchors.get(`${def.id}::${j.name}`) ?? -Infinity, t));
  }

  // --- bound artifacts ------------------------------------------------------
  const artifactEntries = [];
  const facts = {};
  // Content already judged in THIS run (by kind), for artifacts bound to an
  // earlier one of the same run (the serving gate to its audit).
  const siblings = new Map();
  for (const spec of def.artifacts ?? []) {
    const producers = jobsNamed(run, spec.producerJob).filter((j) => j.status === "completed" && j.conclusion === "success");
    const { artifact, problem } = selectArtifact(spec, run, producers, { skewMs });
    if (problem) {
      hold(problem.code, problem.detail);
      continue;
    }
    const a = { name: artifact.name, id: artifact.id, digest: artifact.digest ?? null, createdAt: artifact.createdAt };
    if (spec.content) {
      a.contentSha256 = artifact.contentSha256 ?? null;
      if (artifact.contentError || !isObject(artifact.content) || !HEX64_RE.test(String(artifact.contentSha256 ?? ""))) {
        hold(REASON.ARTIFACT_UNREADABLE, `${artifact.name}: ${artifact.contentError ?? `${spec.file} not readable`}`);
      } else {
        const { problems, facts: f } = CONTENT_VALIDATORS[spec.content](artifact.content, {
          // The commit a content artifact must attest: the candidate, or —
          // for a carried PR run — the tested commit whose tree equals the
          // candidate's (evaluateCarriedEvidence checks that binding).
          candidateSha: contentSha ?? candidateSha,
          candidate,
          run,
          def,
          spec,
          artifact,
          policy,
          scope,
          context,
          siblings,
          phaseEnvironment: policy.phases[phase].environment,
        });
        for (const p of problems) hold(p.code, `${artifact.name}: ${p.detail}`);
        if (f) facts[artifact.name] = f;
        siblings.set(spec.content, { facts: f ?? null, ok: problems.length === 0 });
      }
    }
    artifactEntries.push(a);
  }
  if (artifactEntries.length) entry.artifacts = artifactEntries;
  if (Object.keys(facts).length) entry.facts = facts;
  entry.status = entry.reasons.length ? "HOLD" : "PASS";
  return entry;
}

// ---------------------------------------------------------------------------
// carried merge evidence (policy carryForward)
// ---------------------------------------------------------------------------
//
// A main push run whose carry-forward marker job succeeded and uploaded
// carry.json {sourceRunId, sourceAttempt, prNumber, testedTree} may stand on
// the PR run that tested the merged code. The pointer is never trusted: the
// merged PR, its newest run of the same workflow and the trees are resolved
// here from what the fetch layer observed, and the SOURCE run is judged with
// every check a full run gets (evaluateEvidence) plus the carry bindings.

/** Reasons about the candidate from the trusted workflow's own runs that no carry can lift. */
const CARRY_INHERITED_CODES = new Set([REASON.NEWER_RUN_FAILED, REASON.NEWER_RUN_INCONCLUSIVE, REASON.EVIDENCE_PENDING, REASON.EVIDENCE_UNOBSERVABLE]);
/** Where a content kind records the commit it attests (the PR run's checkout, not its head). */
export const CONTENT_SUBJECT_PATH = Object.freeze({ "db-certification": "subject.sha" });

const positiveInt = (v) => (Number.isInteger(v) && v > 0 ? v : typeof v === "string" && /^[1-9]\d{0,15}$/.test(v) ? Number(v) : null);

/** "retention in effect N day(s), expired <iso>" from the artifact's own created/expires times. */
export function artifactRetentionNote(a) {
  const created = toMs(a?.createdAt);
  const expires = toMs(a?.expiresAt);
  if (!Number.isFinite(created) || !Number.isFinite(expires)) return "the API reported no expiry time, so the retention in effect is unknown";
  return `retention in effect ${round2((expires - created) / (24 * HOUR_MS))} day(s); expired ${a.expiresAt}`;
}

function expiredArtifactProblem(run, name) {
  const a = (run.artifacts ?? []).find((x) => x.name === name && x.workflowRunId === run.id && x.expired === true);
  return { code: REASON.CARRY_ARTIFACT_EXPIRED, detail: `${name} of run ${run.id} expired (${artifactRetentionNote(a)}) — carried evidence is unobservable; run the suites on main or raise the artifact retention` };
}

/**
 * An artifact the run uploaded during its LATEST attempt (no producer job is
 * pinned): bound to the run and its head, not expired, created no earlier
 * than the latest attempt started, and unique.
 */
function selectAttemptArtifact(spec, run, { skewMs }) {
  const named = (run.artifacts ?? []).filter((a) => a.name === spec.name);
  if (named.length === 0) return { problem: { code: REASON.ARTIFACT_MISSING, detail: `${spec.name} not uploaded by run ${run.id}` } };
  const fromRun = named.filter((a) => a.workflowRunId === run.id && a.workflowRunHeadSha === run.headSha);
  if (fromRun.length === 0) return { problem: { code: REASON.ARTIFACT_NOT_FROM_RUN, detail: `${spec.name} is not bound to run ${run.id} @ ${run.headSha}` } };
  const live = fromRun.filter((a) => a.expired !== true);
  if (live.length === 0) return { problem: expiredArtifactProblem(run, spec.name) };
  const since = executedAtMs(run);
  const inAttempt = live.filter((a) => {
    const t = toMs(a.createdAt);
    return Number.isFinite(t) && Number.isFinite(since) && t >= since - skewMs;
  });
  if (inAttempt.length === 0) return { problem: { code: REASON.ARTIFACT_NOT_FROM_LATEST_ATTEMPT, detail: `${spec.name} was not produced by attempt ${run.runAttempt} of run ${run.id}` } };
  if (inAttempt.length > 1) return { problem: { code: REASON.ARTIFACT_AMBIGUOUS, detail: `${inAttempt.length} ${spec.name} artifacts in run ${run.id}` } };
  return { artifact: inAttempt[0] };
}

/**
 * The carried verdict for `def`, given its normal (full-run) entry. Returns
 * {carry: "ABSENT" | "PASS" | "HOLD", reasons, ...facts}. ABSENT: the
 * accepted run is not a carrier (no marker job) — nothing is carried.
 */
function evaluateCarriedEvidence(def, normal, { snapshot, policy, phase, candidate, candidateSha, scope, context, now, currentRun }) {
  const cf = policy.carryForward;
  const observed = snapshot?.evidence?.[def.id];
  const runs = Array.isArray(observed?.runs) ? observed.runs : [];
  const carrier = normal.runId != null ? runs.find((r) => r.id === normal.runId) ?? null : null;
  const markers = carrier ? jobsNamed(carrier, cf.markerJob) : [];
  if (!carrier || markers.length === 0) {
    return { carry: "ABSENT", reasons: [], detail: carrier ? `run ${carrier.id} has no ${cf.markerJob} job — nothing is carried` : "no accepted run — nothing is carried" };
  }
  const out = { carry: "HOLD", carrierRunId: carrier.id, reasons: [] };
  const hold = (code, detail) => out.reasons.push({ code, detail });
  const finish = () => {
    out.carry = out.reasons.length ? "HOLD" : "PASS";
    return out;
  };
  const skewMs = (policy.defaults.artifactClockSkewSeconds ?? 120) * 1000;
  for (const r of normal.reasons) if (CARRY_INHERITED_CODES.has(r.code)) hold(r.code, r.detail);

  // --- the carrier: the candidate's own main push run ---------------------
  if (carrier.event !== "push") hold(REASON.IDENTITY_EVENT_MISMATCH, `carrier run ${carrier.id} event ${carrier.event}: only the candidate's main push run carries evidence`);
  if (carrier.status !== "completed") hold(REASON.EVIDENCE_PENDING, `carrier run ${carrier.id} attempt ${carrier.runAttempt} is ${carrier.status}`);
  else if (carrier.conclusion !== "success") hold(carrier.conclusion === "cancelled" ? REASON.RUN_CANCELLED : REASON.RUN_FAILED, `carrier run ${carrier.id} attempt ${carrier.runAttempt} concluded ${carrier.conclusion}`);
  for (const m of markers) {
    if (m.status !== "completed") hold(REASON.EVIDENCE_PENDING, `marker job "${m.name}" of run ${carrier.id} is ${m.status}`);
    else {
      const code = classifyJobConclusion(m.conclusion);
      if (code) hold(code, `marker job "${m.name}" of run ${carrier.id} concluded ${m.conclusion}`);
    }
  }
  for (const j of evidenceJobs(carrier, def)) {
    if (j.status === "completed" && j.conclusion !== "success" && j.conclusion !== "skipped") {
      hold(classifyJobConclusion(j.conclusion), `carrier run ${carrier.id}: "${j.name}" concluded ${j.conclusion} — only a carried (skipped) or green job stands beside a carry`);
    }
  }

  const c = observed?.carry;
  if (!isObject(c) || c.carrierRunId !== carrier.id) {
    hold(REASON.EVIDENCE_UNOBSERVABLE, `the carried evidence of run ${carrier.id} was not observed`);
    return finish();
  }
  for (const err of c.errors ?? []) hold(REASON.EVIDENCE_UNOBSERVABLE, `carry-forward: ${err}`);

  // --- the pointer (carry.json), produced by the marker job ----------------
  let pointer = null;
  const markersOk = markers.filter((j) => j.status === "completed" && j.conclusion === "success");
  const ptr = selectArtifact({ name: cf.carryArtifact.name, producerJob: cf.markerJob }, carrier, markersOk, { skewMs });
  if (ptr.problem) {
    const p = ptr.problem.code === REASON.ARTIFACT_EXPIRED ? expiredArtifactProblem(carrier, cf.carryArtifact.name) : ptr.problem;
    hold(p.code, p.detail);
  } else if (ptr.artifact.contentError || !isObject(ptr.artifact.content)) {
    hold(REASON.ARTIFACT_UNREADABLE, `${ptr.artifact.name}: ${ptr.artifact.contentError ?? `${cf.carryArtifact.file} not readable`}`);
  } else {
    const p = ptr.artifact.content;
    const parsed = { sourceRunId: positiveInt(p.sourceRunId), sourceAttempt: positiveInt(p.sourceAttempt), prNumber: positiveInt(p.prNumber), testedTree: String(p.testedTree ?? "").toLowerCase() };
    const bad = Object.entries(parsed).filter(([k, v]) => (k === "testedTree" ? !SHA40_RE.test(v) : v === null)).map(([k]) => k);
    if (bad.length) hold(REASON.ARTIFACT_CONTENT_INVALID, `${ptr.artifact.name}: ${cf.carryArtifact.file} needs ${bad.join(", ")} (positive integers; testedTree a 40-hex tree)`);
    else pointer = parsed;
    out.pointer = { sourceRunId: p.sourceRunId ?? null, sourceAttempt: p.sourceAttempt ?? null, prNumber: p.prNumber ?? null, testedTree: p.testedTree ?? null };
  }

  // --- tree(C) and the PR merged into C (resolved by the verifier) ---------
  const tree = String(c.candidateTree ?? "").toLowerCase();
  if (!SHA40_RE.test(tree)) hold(REASON.EVIDENCE_UNOBSERVABLE, `the tree of candidate ${candidateSha} was not observed (git/commits)`);
  else out.candidateTree = tree;
  const pulls = Array.isArray(c.pulls) ? c.pulls.filter(isObject) : [];
  const merged = pulls.filter(
    (p) => nonEmptyString(p.mergedAt) && String(p.mergeCommitSha ?? "").toLowerCase() === candidateSha && p.baseRepository === policy.repository && def.branches.some((b) => globMatch(b, String(p.baseRef ?? ""))),
  );
  const pr = merged.length === 1 ? merged[0] : null;
  if (!pr) {
    const seen = pulls.map((p) => `#${p.number} ${p.mergedAt ? `merged into ${p.baseRef ?? "?"} as ${p.mergeCommitSha ?? "?"}` : (p.state ?? "open")}`).join(", ");
    hold(
      REASON.CARRY_PR_NOT_MERGED,
      merged.length
        ? `${merged.length} PRs (${merged.map((p) => `#${p.number}`).join(", ")}) claim merge commit ${candidateSha} — ambiguous`
        : `no PR from GET commits/${candidateSha}/pulls was merged into ${def.branches.join("|")} with merge_commit_sha ${candidateSha}${seen ? ` (seen: ${seen})` : ""}`,
    );
  } else out.prNumber = pr.number;
  if (pointer && pr && pointer.prNumber !== pr.number) hold(REASON.CARRY_POINTER_DISAGREES, `carry.json names PR #${pointer.prNumber}; the PR merged into ${candidateSha} is #${pr.number}`);

  // --- the source run carry.json names, and the one the verifier resolves --
  const src = pointer && isObject(c.sourceRun) && c.sourceRun.id === pointer.sourceRunId ? c.sourceRun : null;
  if (pointer && !src) hold(REASON.EVIDENCE_UNOBSERVABLE, `source run ${pointer.sourceRunId} named by carry.json was not observed`);
  let identityOk = false;
  if (src) {
    Object.assign(out, { sourceRunId: src.id, sourceAttempt: src.runAttempt, sourceEvent: src.event });
    const before = out.reasons.length;
    if (src.repository !== policy.repository || (src.headRepository != null && src.headRepository !== policy.repository)) {
      hold(REASON.IDENTITY_REPOSITORY_MISMATCH, `source run ${src.id} repository ${src.repository}, head repository ${src.headRepository} — a fork run never carries`);
    }
    if (src.path !== def.workflowPath || src.workflowId !== def.workflowId) hold(REASON.IDENTITY_WORKFLOW_MISMATCH, `source run ${src.id} is ${src.path} (id ${src.workflowId}), not ${def.workflowPath} (id ${def.workflowId})`);
    if (!cf.sourceEvents.includes(src.event)) hold(REASON.CARRY_EVENT_NOT_ALLOWED, `source run ${src.id} is a ${src.event} run on ${src.headBranch}; carried evidence comes only from ${cf.sourceEvents.join("|")} runs`);
    if (pr && src.headSha !== pr.headSha) hold(REASON.IDENTITY_SHA_MISMATCH, `source run ${src.id} head ${src.headSha} is not PR #${pr.number}'s head ${pr.headSha}`);
    identityOk = out.reasons.length === before;
    if (pointer.sourceAttempt !== src.runAttempt) hold(REASON.CARRY_POINTER_DISAGREES, `carry.json names attempt ${pointer.sourceAttempt} of run ${src.id}; its latest attempt is ${src.runAttempt}`);
  }
  if (pr) {
    const resolved = (Array.isArray(c.resolvedRuns) ? c.resolvedRuns : [])
      .filter(isObject)
      .filter(
        (r) =>
          r.repository === policy.repository &&
          (r.headRepository == null || r.headRepository === policy.repository) &&
          r.path === def.workflowPath &&
          r.workflowId === def.workflowId &&
          cf.sourceEvents.includes(r.event) &&
          r.headSha === pr.headSha &&
          !(r.status === "completed" && r.conclusion === "skipped"),
      )
      .sort(byExecutionDesc);
    const newest = resolved[0] ?? null;
    out.resolvedSourceRunId = newest?.id ?? null;
    if (!newest) hold(REASON.EVIDENCE_MISSING, `no ${def.workflowPath} ${cf.sourceEvents.join("|")} run for PR #${pr.number} head ${pr.headSha} was found`);
    else if (src && newest.id !== src.id) hold(REASON.CARRY_POINTER_DISAGREES, `carry.json names run ${src.id}; the newest ${def.workflowPath} run the verifier finds for PR #${pr.number} head ${pr.headSha} is ${newest.id}`);
  }
  if (!src || !identityOk) return finish();

  // --- earlier attempts: a re-run that turned a failure green is not carried
  if (Number.isInteger(src.runAttempt) && src.runAttempt > 1) {
    const prev = new Map((Array.isArray(src.previousAttempts) ? src.previousAttempts : []).filter(isObject).map((a) => [a.attempt, a]));
    for (let k = 1; k < src.runAttempt; k++) {
      const a = prev.get(k);
      if (src.previousAttemptsError || !a) {
        hold(REASON.EVIDENCE_UNOBSERVABLE, `source run ${src.id}: earlier attempt ${k} was not observed${src.previousAttemptsError ? ` (${src.previousAttemptsError})` : ""}`);
        continue;
      }
      if (NEGATIVE_CONCLUSIONS.has(a.conclusion)) {
        hold(REASON.CARRY_SOURCE_ATTEMPT_FAILING, `source run ${src.id}: attempt ${k} concluded ${a.conclusion} before attempt ${src.runAttempt} — a failure turned green by a re-run is never carried (run the suites on main)`);
      } else if (a.conclusion !== "success") {
        if (!Array.isArray(a.jobs)) hold(REASON.EVIDENCE_UNOBSERVABLE, `source run ${src.id}: earlier attempt ${k} concluded ${a.conclusion ?? "?"} and its jobs were not observed`);
        else {
          const f = failedBeforeCancellation(a.jobs);
          if (f.length) hold(REASON.CARRY_SOURCE_ATTEMPT_FAILING, `source run ${src.id}: attempt ${k} concluded ${a.conclusion}, but ${f.map((j) => `"${j.name}" (${j.conclusion})`).join(", ")} failed before it was cancelled`);
        }
      }
    }
  }

  // --- the source run's own tested tree and plan --------------------------
  const tt = selectAttemptArtifact(cf.testedTreeArtifact, src, { skewMs });
  if (tt.problem) hold(tt.problem.code, `source run ${src.id}: ${tt.problem.detail}`);
  else if (tt.artifact.contentError || typeof tt.artifact.content !== "string") hold(REASON.ARTIFACT_UNREADABLE, `${tt.artifact.name}: ${tt.artifact.contentError ?? `${cf.testedTreeArtifact.file} not readable`}`);
  else {
    const t = tt.artifact.content.trim().toLowerCase();
    if (!SHA40_RE.test(t)) hold(REASON.ARTIFACT_CONTENT_INVALID, `${tt.artifact.name}: ${cf.testedTreeArtifact.file} is not a 40-hex tree id`);
    else {
      out.testedTree = t;
      if (out.candidateTree && t !== out.candidateTree) hold(REASON.CARRY_TREE_MISMATCH, `source run ${src.id} tested tree ${t}; candidate ${candidateSha} has tree ${out.candidateTree} — the merged code is not the code that was tested`);
      if (pointer && pointer.testedTree !== t) hold(REASON.CARRY_POINTER_DISAGREES, `carry.json records tested tree ${pointer.testedTree}; source run ${src.id}'s own ${tt.artifact.name} says ${t}`);
    }
  }
  const pl = selectAttemptArtifact(cf.planArtifact, src, { skewMs });
  if (pl.problem) hold(pl.problem.code, `source run ${src.id}: ${pl.problem.detail}`);
  else if (pl.artifact.contentError || !isObject(pl.artifact.content)) hold(REASON.ARTIFACT_UNREADABLE, `${pl.artifact.name}: ${pl.artifact.contentError ?? `${cf.planArtifact.file} not readable`}`);
  else {
    const plan = pl.artifact.content;
    out.planMode = plan.mode ?? null;
    if (String(plan.mode ?? "").toLowerCase() !== CI_PLAN_FULL_MODE) hold(REASON.CARRY_PLAN_NOT_FULL, `source run ${src.id} ran plan mode ${plan.mode ?? "unset"} — only a ${CI_PLAN_FULL_MODE}-mode run proves every suite`);
    if (!DIGEST_RE.test(String(plan.digest ?? "")) || plan.digest !== ciPlanDigest(plan)) {
      hold(REASON.ARTIFACT_CONTENT_INVALID, `${pl.artifact.name}: digest ${plan.digest ?? "missing"} does not verify (sha256 over the canonical plan without digest)`);
    }
  }

  // --- the commit the source run's attestations name ----------------------
  let contentSha = null;
  const subjects = new Set();
  for (const spec of def.artifacts ?? []) {
    const path = CONTENT_SUBJECT_PATH[spec.content];
    if (!path) continue;
    for (const a of src.artifacts ?? []) {
      if (a.name !== artifactName(spec, src) || a.workflowRunId !== src.id || a.expired || !isObject(a.content)) continue;
      const s = String(getPath(a.content, path) ?? "").toLowerCase();
      if (SHA40_RE.test(s)) subjects.add(s);
    }
  }
  if (subjects.size > 1) hold(REASON.ARTIFACT_CONTENT_INVALID, `source run ${src.id}'s attestations name different commits (${[...subjects].join(", ")})`);
  else if (subjects.size === 1) {
    [contentSha] = subjects;
    const st = String(c.commitTrees?.[contentSha] ?? "").toLowerCase();
    if (!SHA40_RE.test(st)) hold(REASON.EVIDENCE_UNOBSERVABLE, `the tree of attested commit ${contentSha} was not observed`);
    else if (out.candidateTree && st !== out.candidateTree) hold(REASON.CARRY_TREE_MISMATCH, `source run ${src.id} attested commit ${contentSha} (tree ${st}); candidate ${candidateSha} has tree ${out.candidateTree}`);
  }

  // --- every existing check, applied to the source run --------------------
  const srcDef = { ...def, events: [...cf.sourceEvents], branches: ["*"], notBefore: undefined };
  const sub = evaluateEvidence(srcDef, {
    snapshot: { ...snapshot, evidence: { ...snapshot.evidence, [def.id]: { runs: [src], errors: [] } } },
    policy,
    phase,
    candidate,
    candidateSha: src.headSha,
    contentSha,
    scope,
    context,
    now,
    currentRun,
    anchors: new Map(),
  });
  for (const r of sub.reasons) {
    if (r.code === REASON.ARTIFACT_EXPIRED) {
      const name = String(r.detail).replace(/ expired$/, "");
      const p = expiredArtifactProblem(src, name);
      hold(p.code, `source run ${src.id}: ${p.detail}`);
    } else hold(r.code, `source run ${src.id}: ${r.detail}`);
  }
  out.source = {
    runId: src.id,
    runAttempt: src.runAttempt,
    event: src.event,
    headBranch: src.headBranch ?? null,
    headSha: src.headSha,
    completedAt: sub.completedAt ?? null,
    ageHours: sub.ageHours ?? null,
    ...(sub.artifacts ? { artifacts: sub.artifacts } : {}),
    ...(sub.facts ? { facts: sub.facts } : {}),
  };
  return finish();
}

/**
 * Record the carried verdict on the evidence entry `e` (in place) and return
 * the reasons each verdict holds for: {decided, other}. shadow: decided =
 * the normal (full-run) reasons, unchanged. enforce: a valid carry decides
 * (no reasons); an invalid carry adds its reasons to the full run's; without
 * a carry the full run decides as before.
 */
function applyCarryForward(e, def, args) {
  const cf = args.policy.carryForward;
  const carried = evaluateCarriedEvidence(def, e, args);
  const normalReasons = e.reasons;
  const key = (r) => `${r.code}\u0000${r.detail}`;
  let carriedReasons;
  if (carried.carry === "ABSENT") carriedReasons = normalReasons;
  else if (carried.carry === "PASS") carriedReasons = [];
  else {
    const seen = new Set(normalReasons.map(key));
    carriedReasons = [...normalReasons, ...carried.reasons.filter((r) => !seen.has(key(r))).map((r) => ({ code: r.code, detail: `carry-forward: ${r.detail}` }))];
  }
  const normalStatus = e.status;
  const carriedStatus = carriedReasons.length ? "HOLD" : "PASS";
  const { carry, reasons, ...facts } = carried;
  e.carryForward = { mode: cf.mode, carry, normalStatus, carriedStatus, disagreement: normalStatus !== carriedStatus, ...facts, reasons };
  if (cf.mode === "enforce") {
    if (carry !== "ABSENT") {
      e.carryForward.normalReasons = normalReasons;
      e.reasons = carriedReasons;
      e.status = carriedStatus;
    }
    return { decided: carriedReasons, other: normalReasons };
  }
  return { decided: normalReasons, other: carriedReasons };
}

function candidateChecks({ candidate, candidateSha, phase, policy }) {
  const reasons = [];
  if (!SHA40_RE.test(String(candidateSha))) reasons.push({ code: REASON.CANDIDATE_INVALID, detail: `candidate sha "${candidateSha}" is not a full 40-hex commit` });
  // Fail closed: a phase that does not explicitly waive the manifest needs it.
  const needsManifest = policy?.phases?.[phase]?.requiresManifest !== false;
  const m = candidate.manifest;
  if (!m) {
    if (needsManifest) reasons.push({ code: REASON.MANIFEST_MISSING, detail: "the promoted release manifest was not provided" });
    return reasons;
  }
  if (!isObject(m.doc) || m.doc.schemaVersion !== 1 || !isObject(m.doc.images)) {
    reasons.push({ code: REASON.MANIFEST_MISSING, detail: "promoted release manifest is not a schemaVersion 1 manifest" });
    return reasons;
  }
  if (m.doc.commit !== candidateSha) reasons.push({ code: REASON.MANIFEST_COMMIT_MISMATCH, detail: `promoted manifest commit ${m.doc.commit}` });
  const byRepo = new Map(Object.entries(m.doc.images).map(([name, img]) => [img?.repository, { name, digest: img?.digest }]));
  for (const ref of candidate.images ?? []) {
    const at = ref.lastIndexOf("@");
    const repo = at > 0 ? ref.slice(0, at) : "";
    const digest = at > 0 ? ref.slice(at + 1) : "";
    if (!repo || !DIGEST_RE.test(digest)) {
      reasons.push({ code: REASON.IMAGE_DIGEST_MISMATCH, detail: `promoted image ${ref} is not <repository>@sha256:<digest>` });
      continue;
    }
    const inManifest = byRepo.get(repo);
    if (!inManifest) reasons.push({ code: REASON.IMAGE_NOT_IN_MANIFEST, detail: `${repo} is promoted but absent from the release manifest` });
    else if (inManifest.digest !== digest) reasons.push({ code: REASON.IMAGE_DIGEST_MISMATCH, detail: `${repo}: promoted ${digest} != manifest ${inManifest.name} ${inManifest.digest}` });
  }
  return reasons;
}

/**
 * Post-rollout quiescence: the verdict describes the state THIS run installed
 * only if no other production mutation (promotion, rollback, production
 * migration) ran — or is pending — after this run's backend rollout
 * completed. A post-rollout job re-run days later after a rollback would
 * otherwise mint a verified rollout for a state production no longer runs.
 */
function evaluateQuiescence({ policy, snapshot, anchors, currentRun }) {
  const q = policy.postRolloutQuiescence;
  return evaluateMutatorsQuiet({
    policy,
    watch: q,
    id: "production-quiescence",
    component: "production-rollout",
    observation: snapshot?.quiescence,
    anchor: anchors.get(`${q.anchor.evidence}::${q.anchor.job}`),
    anchorLabel: `this run's ${q.anchor.job}`,
    excludeRunIds: currentRun ? [currentRun.id] : [],
    consequence: "the verdict would describe a state production no longer runs (promote again)",
  });
}

/**
 * Release currency (mobile-ota): the commit's verified release must be what
 * production CURRENTLY runs — no promotion or production rollback mutated
 * production after that release run's backend rollout completed. Anchored on
 * the ACCEPTED production-release run (excluded itself).
 */
function evaluateReleaseCurrency({ policy, snapshot, anchors, evidence }) {
  const rc = policy.releaseCurrency;
  const release = evidence.find((e) => e.id === rc.anchor.evidence);
  return evaluateMutatorsQuiet({
    policy,
    watch: rc,
    id: "release-currency",
    component: policy.evidence.find((e) => e.id === rc.anchor.evidence)?.component ?? "production-release",
    observation: snapshot?.releaseCurrency,
    anchor: anchors.get(`${rc.anchor.evidence}::${rc.anchor.job}`),
    anchorLabel: `the release run ${release?.runId ?? "?"}'s ${rc.anchor.job}`,
    excludeRunIds: release?.runId != null ? [release.runId] : [],
    consequence: "that release is no longer what production runs (publish an OTA of the current verified release instead)",
  });
}

/**
 * Shared mutator watch: HOLD when any watched production mutation job of the
 * watched workflows ran (completed at/after the anchor) or is pending, or a
 * watched run is active with its mutation jobs not yet scheduled. A watched
 * reusable-workflow call (`caller / callee`) that GitHub lists under its bare
 * caller name — it never expanded because it was SKIPPED (e.g. migrate-
 * production on the nightly migration-cycle run or a staging dispatch) — is
 * judged under that name: skipped is not a mutation, anything else is.
 */
function evaluateMutatorsQuiet({ policy, watch, id, component, observation, anchor, anchorLabel, excludeRunIds, consequence }) {
  const entry = {
    id,
    component,
    workflowPath: watch.workflows.map((w) => w.workflowPath).join(", "),
    status: "HOLD",
    reasons: [],
  };
  const hold = (code, detail) => entry.reasons.push({ code, detail });
  if (!Number.isFinite(anchor)) {
    hold(REASON.EVIDENCE_PREDATES_ROLLOUT, `no completed ${watch.anchor.job} in ${watch.anchor.evidence} to anchor the ${id} check`);
    return entry;
  }
  entry.since = new Date(anchor).toISOString();
  const obs = observation;
  if (!isObject(obs)) {
    hold(REASON.EVIDENCE_UNOBSERVABLE, "no observation of the production mutators was collected");
    return entry;
  }
  for (const err of obs.errors ?? []) hold(REASON.EVIDENCE_UNOBSERVABLE, String(err));
  const excluded = new Set((excludeRunIds ?? []).map(String));
  const intervening = [];
  let observed = 0;
  for (const run of Array.isArray(obs.runs) ? obs.runs : []) {
    const wf = watch.workflows.find((w) => w.workflowPath === run.path && (w.workflowId === undefined || w.workflowId === run.workflowId));
    if (!wf || run.repository !== policy.repository) continue;
    observed++;
    if (excluded.has(String(run.id))) continue;
    if (wf.nonProductionTitle && new RegExp(wf.nonProductionTitle).test(String(run.displayTitle ?? ""))) continue;
    if (run.jobsComplete !== true) {
      hold(REASON.EVIDENCE_UNOBSERVABLE, `job list of ${wf.workflowPath} run ${run.id} was not fully observed`);
      continue;
    }
    const callers = new Set(wf.mutationJobs.filter((m) => m.includes(" / ")).map((m) => m.slice(0, m.indexOf(" / "))));
    const mjobs = (run.jobs ?? []).filter((j) => wf.mutationJobs.includes(j.name) || callers.has(j.name));
    let why = null;
    for (const j of mjobs) {
      if (j.status !== "completed") {
        why = `${j.name} is ${j.status}`;
        break;
      }
      if (j.conclusion === "skipped") continue;
      const t = toMs(j.completedAt);
      if (!Number.isFinite(t) || t >= anchor) {
        why = `${j.name} ${j.conclusion} at ${j.completedAt ?? "?"}`;
        break;
      }
    }
    if (!why && run.status !== "completed" && mjobs.length === 0) why = `run is ${run.status}; its mutation jobs are not scheduled yet`;
    if (why) intervening.push({ runId: run.id, workflowPath: wf.workflowPath, displayTitle: run.displayTitle ?? null, why });
  }
  for (const i of intervening) {
    hold(REASON.PRODUCTION_CHANGED_AFTER_ROLLOUT, `${i.workflowPath} run ${i.runId}${i.displayTitle ? ` (${i.displayTitle})` : ""}: ${i.why} — after ${anchorLabel} completed; ${consequence}`);
  }
  entry.observedRuns = observed;
  if (intervening.length) entry.interveningRuns = intervening;
  entry.status = entry.reasons.length ? "HOLD" : "PASS";
  return entry;
}

/**
 * Is `evaluator` the trusted, online evaluation of `phase`? (the phase's
 * evaluatorWorkflow, by repository + workflow file path, on a trusted ref,
 * with a run id). Environment-reported, so on its own it is only a claim:
 * consumption additionally needs an HMAC or API run provenance.
 */
export function evaluatorTrustProblems(evaluator, policy, phase) {
  const ew = policy?.phases?.[phase]?.evaluatorWorkflow;
  if (!isObject(ew)) return [`phase ${phase} names no trusted evaluator workflow`];
  const problems = [];
  if (evaluator?.mode !== EVALUATOR_MODES.ONLINE) {
    problems.push(`evaluator mode ${evaluator?.mode ?? "unknown"} — only an online evaluation inside the trusted workflow run is a decision (offline reproductions and local previews never are)`);
  }
  if (evaluator?.repository !== policy.repository) problems.push(`evaluator repository ${evaluator?.repository ?? "unknown"} is not ${policy.repository}`);
  const ref = String(evaluator?.workflowRef ?? "");
  const at = ref.lastIndexOf("@");
  const wf = at > 0 ? ref.slice(0, at) : "";
  const gitRef = at > 0 ? ref.slice(at + 1) : "";
  if (wf !== `${policy.repository}/${ew.path}`) problems.push(`evaluator workflow ${wf || "unknown"} is not ${policy.repository}/${ew.path}`);
  if (!ew.refs.some((r) => globMatch(r, gitRef))) problems.push(`evaluator ref ${gitRef || "unknown"} is not a trusted ref (${ew.refs.join(", ")})`);
  if (!/^[1-9]\d*$/.test(String(evaluator?.runId ?? ""))) problems.push("evaluator run id is missing");
  return problems;
}

/** Provenance fields of a sealed verdict (for consuming anything but HOLD). */
export function evaluatorProvenanceProblems(verdict, policy) {
  if (!isObject(policy)) return ["no policy is available to check the verdict's evaluator"];
  const problems = evaluatorTrustProblems(verdict?.evaluator, policy, verdict?.phase);
  if (verdict?.repository !== policy.repository) problems.push(`verdict repository ${verdict?.repository ?? "unknown"} is not ${policy.repository}`);
  return problems;
}

/**
 * Key-less provenance: the verdict as PUBLISHED by the phase's trusted
 * workflow run — the run (repository, no fork, workflow path + id, trusted
 * branch) and its artifact (name, produced by the phase's verdict job during
 * the latest attempt, not expired) were read through the Actions API, the
 * zip's bytes matched the API digest (fetch layer) and the verdict inside
 * names that run as its evaluator. A local copy must equal it exactly.
 * @param {object} p
 * @param {object} p.run  normalized run with jobs/artifacts (+ artifact content)
 */
export function checkVerdictRunProvenance({ policy, phase, run, localVerdict = null }) {
  const problems = [];
  const ph = policy?.phases?.[phase];
  if (!isObject(ph)) return { ok: false, problems: [`unknown phase ${phase}`], verdict: null };
  const ew = ph.evaluatorWorkflow;
  const va = ph.verdictArtifact;
  if (!isObject(run)) return { ok: false, problems: ["the evaluating run was not observed"], verdict: null };
  if (run.repository !== policy.repository) problems.push(`run ${run.id} repository ${run.repository}`);
  if (run.headRepository && run.headRepository !== policy.repository) problems.push(`run ${run.id} head repository ${run.headRepository} (fork)`);
  if (run.path !== ew.path || run.workflowId !== ew.id) problems.push(`run ${run.id} is ${run.path} (id ${run.workflowId}), not the ${phase} evaluator ${ew.path} (id ${ew.id})`);
  if (!ew.refs.some((r) => globMatch(r, `refs/heads/${run.headBranch}`))) problems.push(`run ${run.id} ran on ${run.headBranch}, not a trusted ref (${ew.refs.join(", ")})`);
  if (run.jobsComplete !== true) problems.push(`job list of run ${run.id} was not fully observed`);
  const producers = jobsNamed(run, va.producerJob).filter((j) => j.status === "completed");
  const { artifact, problem } = selectArtifact({ name: va.name, producerJob: va.producerJob }, run, producers, { skewMs: (policy.defaults?.artifactClockSkewSeconds ?? 120) * 1000 });
  let verdict = null;
  if (problem) problems.push(`${problem.code}: ${problem.detail}`);
  else if (artifact.contentError || !isObject(artifact.content)) problems.push(`${va.name}: ${artifact.contentError ?? `${va.file} not readable`}`);
  else {
    verdict = artifact.content;
    if (String(verdict.evaluator?.runId ?? "") !== String(run.id)) problems.push(`the published verdict names evaluator run ${verdict.evaluator?.runId ?? "?"}, not ${run.id}`);
    if (verdict.phase !== phase) problems.push(`the published verdict is phase ${verdict.phase}, expected ${phase}`);
    if (localVerdict !== null) {
      let same = false;
      try {
        same = canonicalJson(localVerdict) === canonicalJson(verdict);
      } catch {
        same = false;
      }
      if (!same) problems.push(`the verdict file differs from the one run ${run.id} published (artifact ${artifact.id})`);
    }
  }
  return { ok: problems.length === 0, problems, verdict, runId: run.id, artifactId: artifact?.id ?? null, artifactDigest: artifact?.digest ?? null };
}

function preMutationChecks({ context, candidateSha, candidate, scope, policy, policySha256, currentRun }) {
  const pm = context.preMutation;
  if (!pm || !pm.verdict) return [{ code: REASON.PRE_MUTATION_VERDICT_MISSING, detail: "post-rollout requires this run's pre-mutation verdict" }];
  const reasons = [];
  if (!pm.integrity?.ok) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_INVALID, detail: `integrity: ${(pm.integrity?.errors ?? ["not verified"]).join("; ")}` });
  const v = pm.verdict;
  if (v.schema !== VERDICT_SCHEMA || v.phase !== "pre-mutation") reasons.push({ code: REASON.PRE_MUTATION_VERDICT_INVALID, detail: `not a ${VERDICT_SCHEMA} pre-mutation verdict` });
  if (v.decision !== DECISION.PHASE_PASS) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_INVALID, detail: `pre-mutation decision ${v.decision}` });
  if (v.candidate?.sha !== candidateSha) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: `pre-mutation verdict is for ${v.candidate?.sha}` });
  if (candidate.manifest && v.candidate?.manifest?.sha256 !== candidate.manifest.sha256) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: "pre-mutation verdict bound a different release manifest" });
  if (v.policy?.sha256 !== policySha256) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: "pre-mutation verdict was evaluated under a different policy" });
  const scopeKey = (s) => canonicalJson({ mode: s?.mode ?? null, na: (s?.notApplicable ?? []).map((n) => n.component).sort(), waivers: (s?.waivers ?? []).map((w) => w.gate).sort(), model: s?.model ?? null });
  if (scopeKey(v.scope) !== scopeKey(scope)) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: "pre-mutation verdict was evaluated under a different release scope" });
  if (!currentRun || String(v.evaluator?.runId ?? "") !== String(currentRun.id)) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: `pre-mutation verdict was produced by run ${v.evaluator?.runId ?? "?"}, not this deployment run` });
  // Same-run provenance: the file came from THIS run's own artifact (only its
  // jobs can upload there); its evaluator must be the trusted online job.
  for (const p of evaluatorProvenanceProblems(v, policy)) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_INVALID, detail: `provenance: ${p}` });
  return reasons;
}

/**
 * Evaluate one candidate for one phase. Pure: returns the (unsealed) verdict.
 * @param {object} p
 * @param {object} p.policy          validated policy
 * @param {string} p.policySha256    sha256 of the committed policy bytes
 * @param {string} p.phase
 * @param {{sha: string, manifest?: {sha256: string, doc: object, path?: string}, images?: string[]}} p.candidate
 * @param {ReturnType<typeof resolveScope>} p.scope
 * @param {object} p.snapshot        SNAPSHOT_SCHEMA document
 * @param {object} [p.context]       { dbCertification: {manifest, sha256}, preMutation: {verdict, integrity} }
 * @param {{id: number, attempt: number}} [p.currentRun]
 * @param {object} [p.evaluator]     provenance of the evaluating job (recorded, not trusted)
 * @param {number} [p.now]           epoch ms
 */
export function evaluateCandidate({ policy, policySha256, phase, candidate, scope, snapshot, context = {}, currentRun = null, evaluator = {}, now = Date.now() }) {
  const reasons = [];
  const push = (evidenceId, r) => reasons.push({ evidenceId, code: r.code, detail: r.detail });
  const policyProblems = validatePolicy(policy);
  for (const p of policyProblems) push("policy", { code: REASON.POLICY_INVALID, detail: p });
  const phaseOk = PHASES.includes(phase);
  if (!phaseOk) push("phase", { code: REASON.PHASE_INVALID, detail: `unknown phase ${phase}` });
  const candidateSha = String(candidate?.sha ?? "").toLowerCase();
  for (const r of candidateChecks({ candidate: candidate ?? {}, candidateSha, phase, policy })) push("candidate", r);
  for (const p of scope?.problems ?? []) push("scope", { code: REASON.SCOPE_INVALID, detail: p });
  if (snapshot && (snapshot.schema !== SNAPSHOT_SCHEMA || snapshot.candidateSha !== candidateSha || snapshot.repository !== policy.repository)) {
    push("snapshot", { code: REASON.EVIDENCE_UNOBSERVABLE, detail: "evidence snapshot does not describe this candidate/repository" });
  }

  const evidence = [];
  const anchors = new Map();
  // carryForward: the reasons of the verdict NOT decided on, per carried evidence id.
  const cf = policyProblems.length === 0 && phaseOk && isObject(policy.carryForward) ? policy.carryForward : null;
  const otherReasons = new Map();
  const carryRows = [];
  if (policyProblems.length === 0 && phaseOk) {
    const notApplicable = new Map((scope?.notApplicable ?? []).map((n) => [n.component, n]));
    // current-run evidence first: it anchors notBefore constraints.
    const defs = requiredEvidence(policy, phase).sort((a, b) => (a.shaBinding === "current-run" ? -1 : 0) - (b.shaBinding === "current-run" ? -1 : 0));
    for (const def of defs) {
      const na = notApplicable.get(def.component);
      if (na && policy.components[def.component]?.waivable) {
        evidence.push({ id: def.id, component: def.component, workflowPath: def.workflowPath, workflowId: def.workflowId, status: "NOT_APPLICABLE", justification: na.justification, reasons: [] });
        continue;
      }
      const args = { snapshot, policy, phase, candidate: candidate ?? {}, candidateSha, scope: scope ?? { notApplicable: [] }, context, now, currentRun, anchors };
      const e = evaluateEvidence(def, args);
      evidence.push(e);
      if (cf && cf.evidence.includes(def.id)) {
        const { decided, other } = applyCarryForward(e, def, args);
        for (const r of decided) push(def.id, r);
        otherReasons.set(def.id, other);
        const cfe = e.carryForward;
        carryRows.push({ id: def.id, carry: cfe.carry, normalStatus: cfe.normalStatus, carriedStatus: cfe.carriedStatus, disagreement: cfe.disagreement, carrierRunId: cfe.carrierRunId ?? null, sourceRunId: cfe.sourceRunId ?? null, prNumber: cfe.prNumber ?? null });
      } else for (const r of e.reasons) push(def.id, r);
    }
    evidence.sort((a, b) => policy.evidence.findIndex((x) => x.id === a.id) - policy.evidence.findIndex((x) => x.id === b.id));
    if (phase === "post-rollout") {
      for (const r of preMutationChecks({ context, candidateSha, candidate: candidate ?? {}, scope: scope ?? {}, policy, policySha256, currentRun })) push("pre-mutation-verdict", r);
      if (policy.postRolloutQuiescence) {
        const q = evaluateQuiescence({ policy, snapshot, anchors, currentRun });
        evidence.push(q);
        for (const r of q.reasons) push(q.id, r);
      }
    }
    if (policy.releaseCurrency?.phases?.includes(phase)) {
      const c = evaluateReleaseCurrency({ policy, snapshot, anchors, evidence });
      evidence.push(c);
      for (const r of c.reasons) push(c.id, r);
    }
  }
  // An evaluation that runs inside Actions but NOT in this phase's trusted
  // workflow on a trusted ref is not this gate — it can never pass.
  if (evaluator?.mode === EVALUATOR_MODES.ONLINE && phaseOk && policyProblems.length === 0) {
    for (const p of evaluatorTrustProblems(evaluator, policy, phase)) push("evaluator", { code: REASON.EVALUATOR_UNTRUSTED, detail: p });
  }

  const decide = (rs) => {
    let d;
    if (rs.length > 0) d = DECISION.HOLD;
    else if (phase !== "post-rollout") d = DECISION.PHASE_PASS;
    else d = scope.mode === "full" ? DECISION.ROLLOUT_VERIFIED : DECISION.ROLLOUT_VERIFIED_PARTIAL;
    // Structural guarantee, independent of the branch above: an
    // emergency-partial scope never yields the full-scope decision.
    if (scope?.mode !== "full" && d === DECISION.ROLLOUT_VERIFIED) d = DECISION.HOLD;
    return d;
  };
  const decision = decide(reasons);
  // Both verdicts are recorded; only cf.mode says which one decided.
  let carryForward = null;
  if (cf && carryRows.length) {
    const alt = [...reasons.filter((r) => !otherReasons.has(r.evidenceId)), ...[...otherReasons].flatMap(([id, rs]) => rs.map((r) => ({ evidenceId: id, code: r.code, detail: r.detail })))];
    const altDecision = decide(alt);
    const enforce = cf.mode === "enforce";
    const altCodes = [...new Set(alt.map((r) => `${r.evidenceId}:${r.code}`))].sort();
    carryForward = {
      mode: cf.mode,
      decidedOn: enforce ? "carried" : "normal",
      normalDecision: enforce ? altDecision : decision,
      carriedDecision: enforce ? decision : altDecision,
      disagreement: altDecision !== decision,
      evidence: carryRows,
      ...(enforce ? { normalReasonCodes: altCodes } : { carriedReasonCodes: altCodes }),
    };
  }

  const reasonCodes = [...new Set(reasons.map((r) => `${r.evidenceId}:${r.code}`))].sort();
  return {
    schema: VERDICT_SCHEMA,
    generatedAt: new Date(now).toISOString(),
    repository: policy?.repository ?? null,
    environment: phaseOk ? (policy?.phases?.[phase]?.environment ?? null) : null,
    phase,
    decision,
    candidate: {
      sha: candidateSha,
      manifest: candidate?.manifest
        ? {
            sha256: candidate.manifest.sha256,
            commit: candidate.manifest.doc?.commit ?? null,
            buildRunId: candidate.manifest.doc?.runId != null ? String(candidate.manifest.doc.runId) : null,
            images: Object.fromEntries(Object.entries(candidate.manifest.doc?.images ?? {}).map(([n, i]) => [n, i?.digest ?? null]).sort(([a], [b]) => a.localeCompare(b))),
            opsImages: Object.fromEntries(Object.entries(candidate.manifest.doc?.opsImages ?? {}).map(([n, i]) => [n, i?.digest ?? null]).sort(([a], [b]) => a.localeCompare(b))),
          }
        : null,
      promotedImages: [...(candidate?.images ?? [])].sort(),
    },
    scope: { mode: scope?.mode ?? null, notApplicable: scope?.notApplicable ?? [], waivers: scope?.waivers ?? [], model: scope?.model ?? null },
    policy: { schema: policy?.schema ?? null, sha256: policySha256 ?? null },
    evaluator,
    evidence,
    reasonCodes,
    reasons,
    ...(carryForward ? { carryForward } : {}),
    summary: {
      required: evidence.length,
      pass: evidence.filter((e) => e.status === "PASS").length,
      hold: evidence.filter((e) => e.status === "HOLD").length,
      notApplicable: evidence.filter((e) => e.status === "NOT_APPLICABLE").length,
    },
  };
}

// ---------------------------------------------------------------------------
// tamper evidence
// ---------------------------------------------------------------------------

function withoutIntegrity(verdict) {
  const { integrity, ...rest } = verdict;
  return rest;
}

/** Attach sha256 (+ HMAC-SHA256 when a key is given) over the canonical JSON. */
export function sealVerdict(verdict, { hmacKey = null } = {}) {
  const body = canonicalJson(withoutIntegrity(verdict));
  return {
    ...withoutIntegrity(verdict),
    integrity: {
      canonicalization: CANONICALIZATION,
      sha256: sha256Hex(body),
      hmac: hmacKey ? { algorithm: "hmac-sha256", value: createHmac("sha256", hmacKey).update(body).digest("hex") } : null,
    },
  };
}

/**
 * Verify a sealed verdict. Mirrors verify-restore-receipt.mjs: with a key the
 * HMAC MUST exist and verify; requireSignature without a key refuses; an
 * HMAC without a key is hash-only (warning). `signature` reports whether the
 * HMAC was actually verified ("verified") — sha256 alone ("absent" /
 * "unverified") proves only self-consistency, never provenance.
 */
export function verifyVerdictIntegrity(verdict, { hmacKey = null, requireSignature = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!isObject(verdict) || verdict.schema !== VERDICT_SCHEMA) return { ok: false, errors: [`not a ${VERDICT_SCHEMA} document`], warnings, signature: "absent" };
  const integrity = verdict.integrity;
  if (!isObject(integrity) || !HEX64_RE.test(String(integrity.sha256 ?? ""))) return { ok: false, errors: ["verdict carries no integrity.sha256 — unsealed evidence never verifies"], warnings, signature: "absent" };
  let body;
  try {
    body = canonicalJson(withoutIntegrity(verdict));
  } catch (e) {
    return { ok: false, errors: [`verdict is not canonicalizable: ${e.message}`], warnings, signature: "absent" };
  }
  if (!safeEqualHex(sha256Hex(body), integrity.sha256)) errors.push("integrity.sha256 does not match the verdict content — the verdict was altered after sealing");
  const sig = isObject(integrity.hmac) ? String(integrity.hmac.value ?? "").toLowerCase() : "";
  let signature = sig ? "unverified" : "absent";
  if (hmacKey) {
    if (!HEX64_RE.test(sig)) errors.push("a verdict signing key is configured but the verdict carries no HMAC — produced without the key or the signature was stripped");
    else if (!safeEqualHex(createHmac("sha256", hmacKey).update(body).digest("hex"), sig)) errors.push("integrity.hmac does not verify with the configured key — altered or produced by another signer");
    else if (errors.length === 0) signature = "verified";
  } else if (requireSignature) {
    errors.push("--require-signature: no verdict signing key available (CANDIDATE_EVIDENCE_HMAC_KEY) — a signature cannot be verified, refusing");
  } else if (sig) {
    warnings.push("verdict is HMAC-signed but no key is configured — signature NOT verified (hash-only: self-consistency, not provenance)");
  } else {
    warnings.push("verdict is unsigned (hash-only: self-consistency, not provenance); configure CANDIDATE_EVIDENCE_HMAC_KEY for a signed chain or verify it from its run (--run)");
  }
  return { ok: errors.length === 0, errors, warnings, signature };
}

/** Problems with the committed policy digest a non-HOLD verdict must carry. */
export function policyDigestProblems(verdict, policySha256) {
  if (verdict?.decision === DECISION.HOLD) return [];
  if (!HEX64_RE.test(String(policySha256 ?? ""))) return ["no committed policy digest is available to compare the verdict's policy with — never a decision"];
  if (verdict?.policy?.sha256 !== policySha256) {
    return [
      `policy: the verdict was evaluated under policy sha256 ${verdict?.policy?.sha256 ?? "unknown"}, not the committed policy ${policySha256} — a verdict evaluated under another (possibly weakened) policy is not this policy's decision (to check a release made under an earlier committed policy, pass that policy file with --policy: git show <evaluator.workflowSha>:scripts/ci/candidate-evidence-policy.json)`,
    ];
  }
  return [];
}

/** Problems with a verdict's age at the moment it is CONSUMED (TOCTOU bound). */
export function verdictAgeProblems(verdict, { maxAgeHours, now = Date.now() }) {
  const t = toMs(verdict?.generatedAt);
  if (!Number.isFinite(t)) return [`verdict generatedAt ${verdict?.generatedAt ?? "missing"} is not a timestamp — its age is unknown`];
  if (t > now + FUTURE_TOLERANCE_MS) return [`verdict generatedAt ${verdict.generatedAt} is in the future`];
  const age = round2((now - t) / HOUR_MS);
  if (age > maxAgeHours) {
    return [`verdict is ${age}h old (generated ${verdict.generatedAt}); it may be consumed for at most ${maxAgeHours}h — evidence can go stale or red while an approval waits: re-evaluate (re-run the whole workflow run) instead`];
  }
  return [];
}

/**
 * Consumer-side expectations: returns problems (empty = acceptable). With a
 * policy, a verdict that is anything but HOLD must also name the phase's
 * trusted, online evaluator (evaluatorProvenanceProblems) — an offline
 * reproduction or a local preview is never a decision — and, with
 * `policySha256`, must have been evaluated under exactly that committed
 * policy. `maxAgeHours` bounds how old the verdict may be when consumed.
 */
export function checkVerdictExpectations(verdict, { expectSha = null, expectPhase = null, expectDecisions = null, expectEnvironment = null, expectImages = null, policy = undefined, policySha256 = undefined, maxAgeHours = null, now = Date.now() } = {}) {
  const problems = [];
  if (expectSha && verdict?.candidate?.sha !== String(expectSha).toLowerCase()) problems.push(`verdict is for ${verdict?.candidate?.sha}, expected ${expectSha}`);
  if (expectPhase && verdict?.phase !== expectPhase) problems.push(`verdict phase ${verdict?.phase}, expected ${expectPhase} — a verdict passes its own phase only`);
  if (expectEnvironment && verdict?.environment !== expectEnvironment) problems.push(`verdict environment ${verdict?.environment}, expected ${expectEnvironment}`);
  // Every image a consuming mutation is about to roll out must be one the
  // verdict evaluated (candidate.promotedImages): a deploy job can never roll
  // out a digest the verdict never saw, whatever its caller passed it.
  if (Array.isArray(expectImages)) {
    const evaluated = new Set(Array.isArray(verdict?.candidate?.promotedImages) ? verdict.candidate.promotedImages : []);
    for (const ref of expectImages) if (!evaluated.has(ref)) problems.push(`image ${ref} is not one the verdict evaluated (${[...evaluated].join(", ") || "none"})`);
  }
  if (expectDecisions && !expectDecisions.includes(verdict?.decision)) problems.push(`verdict decision ${verdict?.decision}, expected one of ${expectDecisions.join(", ")}`);
  if (verdict?.decision === DECISION.ROLLOUT_VERIFIED && verdict?.scope?.mode !== "full") problems.push("ROLLOUT_VERIFIED on a non-full scope is invalid");
  if (ROLLOUT_VERIFIED_DECISIONS.includes(verdict?.decision) && verdict?.phase !== "post-rollout") problems.push(`${verdict.decision} is only valid for the post-rollout phase`);
  // Single GO authority: a P01 verdict is never a production GO; the retired
  // GO names are refused outright (only the P11 certificate issues a GO).
  if (RETIRED_GO_DECISIONS.includes(verdict?.decision)) problems.push(`decision ${verdict.decision} is retired — a candidate-evidence verdict never issues a production GO (the P11 production certificate is the only GO authority)`);
  if (verdict?.decision !== DECISION.HOLD && (verdict?.reasons?.length ?? 0) > 0) problems.push("a non-HOLD verdict carries hold reasons");
  if (policy !== undefined && verdict?.decision !== DECISION.HOLD) {
    for (const p of evaluatorProvenanceProblems(verdict, policy)) problems.push(`provenance: ${p}`);
  }
  if (policySha256 !== undefined) problems.push(...policyDigestProblems(verdict, policySha256));
  if (maxAgeHours !== null && maxAgeHours !== undefined) problems.push(...verdictAgeProblems(verdict, { maxAgeHours, now }));
  return problems;
}

export const PROVENANCE_HINT =
  "provenance not established — a sha256 seal only proves self-consistency: read the verdict from its workflow run (`verify --run <id>`; surfaces: CANDIDATE_EVIDENCE_RUN_ID=<id> — run identity) or verify its HMAC with CANDIDATE_EVIDENCE_HMAC_KEY (proves only that a key holder sealed it)";

/** How a verified HMAC is labelled: key possession, not run identity. */
export const HMAC_PROVENANCE_LABEL = "HMAC verified (sealed by a CANDIDATE_EVIDENCE_HMAC_KEY holder — not run identity; prefer --run)";

// ---------------------------------------------------------------------------
// operator surfaces
// ---------------------------------------------------------------------------

/**
 * How an operator surface (readiness report, release-evidence page, runbook
 * command) must consume a verdict: integrity + SHA binding are re-checked,
 * and anything invalid is displayed as HOLD — a surface never re-derives or
 * upgrades a decision. `expectSha` may be a full SHA or an unambiguous prefix
 * (>= 7 hex) when a surface only knows a short snapshot id. A decision other
 * than HOLD is displayed only with PROVENANCE: the phase's trusted online
 * evaluator, the committed policy (`policySha256`) AND (a verified HMAC, or
 * `provenance` — the result of checkVerdictRunProvenance for the run the
 * surface read it from). A surface renders the production ROLLOUT
 * verification, so only a post-rollout verdict for the production environment
 * can be one: a pre-mutation (in flight), staging-certification or any other
 * phase's verdict is shown as HOLD — "not the production rollout verdict". A
 * surface that does not know which SHA it describes never shows a decision
 * ("SHA unknown"). SINGLE GO AUTHORITY: even a valid ROLLOUT_VERIFIED is
 * never presented as a production GO — only the P11 production certificate
 * issues one (production-certificate-core.mjs productionGoSection).
 */
export const PRODUCTION_DECISION_PHASE = "post-rollout";
export function assessVerdictForSurface(verdict, { expectSha = null, hmacKey = null, policy = null, policySha256 = null, provenance = null } = {}) {
  const integrity = verifyVerdictIntegrity(verdict, { hmacKey });
  const problems = [...integrity.errors];
  const scopeProblems = [];
  if (integrity.errors.length === 0) {
    problems.push(...checkVerdictExpectations(verdict, {}));
    const want = typeof expectSha === "string" ? expectSha.trim().toLowerCase() : "";
    if (!want) problems.push("SHA unknown — the surface did not name the commit it describes, so no verdict can be its production rollout verdict");
    else if (!(/^[0-9a-f]{7,40}$/.test(want) && String(verdict.candidate?.sha ?? "").startsWith(want))) {
      problems.push(`verdict is for ${verdict.candidate?.sha}, not ${expectSha}`);
    }
    // Only the production post-rollout verdict verifies the production rollout.
    const productionEnv = policy?.phases?.[PRODUCTION_DECISION_PHASE]?.environment ?? "production";
    if (verdict.phase !== PRODUCTION_DECISION_PHASE) {
      scopeProblems.push(
        verdict.phase === "pre-mutation"
          ? "not the production rollout verdict: a pre-mutation verdict is IN FLIGHT (candidate qualification before the controlled installation) — only the post-rollout verdict verifies the rollout"
          : `not the production rollout verdict: a ${verdict.phase ?? "unknown"}-phase verdict — only the post-rollout verdict for ${productionEnv} is`,
      );
    }
    if (verdict.environment !== productionEnv) scopeProblems.push(`not the production rollout verdict: the verdict is for environment ${verdict.environment ?? "unknown"}, not ${productionEnv}`);
    if (verdict.decision !== DECISION.HOLD) {
      for (const p of evaluatorProvenanceProblems(verdict, policy)) problems.push(`provenance: ${p}`);
      problems.push(...policyDigestProblems(verdict, policySha256));
      if (provenance && !provenance.ok) for (const p of provenance.problems ?? []) problems.push(`run provenance: ${p}`);
      if (!(integrity.signature === "verified" || provenance?.ok === true)) problems.push(PROVENANCE_HINT);
    }
  }
  const valid = problems.length === 0 && scopeProblems.length === 0;
  return {
    valid,
    notProductionDecision: problems.length === 0 && scopeProblems.length > 0,
    problems: [...scopeProblems, ...problems],
    integrity,
    // Run identity (the API artifact) is preferred and reported when present.
    provenance: valid && verdict.decision !== DECISION.HOLD ? (provenance?.ok === true ? "run" : "hmac") : null,
    decision: valid ? verdict.decision : DECISION.HOLD,
  };
}

/**
 * The "production rollout verification" section every operator surface
 * renders (the P01 post-rollout verdict — NOT the production GO, which only
 * the P11 certificate issues). Inputs are what the surface read (a file, or
 * the run artifact through the API — nothing is recomputed):
 *   - no source            => HOLD, not established
 *   - unreadable source    => HOLD
 *   - invalid/foreign/tampered/unproven verdict => HOLD (with the reasons)
 *   - valid verdict with provenance => its own decision, verbatim
 */
export const ROLLOUT_SECTION_HEADING = "Production rollout verification (canonical P01 verdict — not the production GO)";
export const GO_AUTHORITY_NOTE =
  "_Not a production GO: the production GO decision is issued only by the P11 production certificate (FULL_GO | PARTIAL_SCOPED | HOLD | BLOCKED_REAL_ENV; `production-certificate.yml`), which consumes this verdict as one of its conditions._";
export function productionDecisionSection({ source = null, verdict = null, readError = null, expectSha = null, hmacKey = null, policy = null, policySha256 = null, provenance = null, heading = ROLLOUT_SECTION_HEADING } = {}) {
  const lines = [`## ${heading}`, "", GO_AUTHORITY_NOTE, ""];
  let decision = DECISION.HOLD;
  if (!source) {
    lines.push("**Rollout verification: HOLD — not established.** No post-rollout candidate-evidence verdict was supplied for this SHA.");
    lines.push("Read the post-rollout verdict of the `deploy-production.yml` run from its artifact (`CANDIDATE_EVIDENCE_RUN_ID=<run id>` with a");
    lines.push("GITHUB_TOKEN — run-identity provenance), or supply the downloaded `post-rollout-verdict.json` (`CANDIDATE_EVIDENCE_VERDICT=<path>`,");
    lines.push("HMAC-verified with `CANDIDATE_EVIDENCE_HMAC_KEY` — proves only that a key holder sealed it).");
  } else if (readError || !verdict) {
    lines.push(`**Rollout verification: HOLD** — the verdict at \`${source}\` is unreadable (${readError ?? "empty"}).`);
  } else {
    const a = assessVerdictForSurface(verdict, { expectSha, hmacKey, policy, policySha256, provenance });
    decision = a.decision;
    const label = a.valid ? ` (${verdict.phase})` : a.notProductionDecision ? ` — not the production rollout verdict (${verdict.phase ?? "unknown"} verdict for ${verdict.environment ?? "unknown"}), treated as HOLD` : " — verdict INVALID, treated as HOLD";
    lines.push(`**Rollout verification: ${a.decision}**${label} · source \`${source}\`${a.provenance ? ` · provenance: ${a.provenance === "hmac" ? HMAC_PROVENANCE_LABEL : `workflow run ${provenance?.runId} artifact (API) — run identity`}` : ""}`);
    for (const p of a.problems) lines.push(`- invalid: ${p}`);
    lines.push("");
    lines.push(renderVerdictMarkdown(verdict, { heading: "Candidate evidence verdict", integrity: a.integrity }));
  }
  lines.push("");
  lines.push("Verify independently: `node scripts/ci/verify-candidate-evidence.mjs verify --run <deploy-production run id> --expect-sha <sha> --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL` (GITHUB_TOKEN — run identity, preferred; or `--verdict <file> --require-signature` with CANDIDATE_EVIDENCE_HMAC_KEY — proves only that a key holder sealed it).");
  lines.push("");
  return { decision, markdown: lines.join("\n") };
}

const mdCell = (v) => String(v ?? "—").replaceAll("|", "\\|").replaceAll("\n", " ");

/** Markdown rendering shared by the job summary and the readiness reports. */
export function renderVerdictMarkdown(verdict, { heading = "Candidate evidence verdict", integrity = null } = {}) {
  const lines = [];
  lines.push(`### ${heading}: **${verdict.decision}** (${verdict.phase}, ${verdict.environment ?? "?"})`);
  lines.push("");
  lines.push(`- candidate: \`${verdict.candidate?.sha}\``);
  if (verdict.candidate?.manifest) lines.push(`- release manifest sha256: \`${verdict.candidate.manifest.sha256}\` (build run ${verdict.candidate.manifest.buildRunId ?? "?"})`);
  lines.push(`- scope: ${verdict.scope?.mode}${(verdict.scope?.notApplicable ?? []).length ? ` — not applicable: ${verdict.scope.notApplicable.map((n) => `${n.component} (${n.justification})`).join("; ")}` : ""}${(verdict.scope?.waivers ?? []).length ? ` — waivers: ${verdict.scope.waivers.map((w) => `${w.gate} (${w.justification})`).join("; ")}` : ""}`);
  if (isObject(verdict.scope?.model)) lines.push(`- committed model scope: ${verdict.scope.model.releaseKind} [${(verdict.scope.model.requiredPools ?? []).join(", ")}]`);
  lines.push(`- generated: ${verdict.generatedAt}; policy sha256 \`${verdict.policy?.sha256 ?? "?"}\``);
  const ev = verdict.evaluator ?? {};
  lines.push(`- evaluator: ${ev.mode ?? "unknown"}${ev.runId ? ` run ${ev.runId}${ev.runAttempt ? ` attempt ${ev.runAttempt}` : ""}` : ""}${ev.workflowRef ? ` (\`${ev.workflowRef}\`${ev.workflowSha ? ` @ \`${String(ev.workflowSha).slice(0, 12)}\`` : ""})` : ""}${ev.mode && ev.mode !== EVALUATOR_MODES.ONLINE ? " — NOT a decision (reproduction/preview only)" : ""}`);
  if (isObject(verdict.carryForward)) {
    const cfv = verdict.carryForward;
    const rows = (cfv.evidence ?? []).map((e) => `${e.id}: ${e.carry === "ABSENT" ? "no carry" : `carry ${e.carry}${e.sourceRunId ? ` from run ${e.sourceRunId}` : ""}${e.prNumber ? ` (PR #${e.prNumber})` : ""}`}`);
    lines.push(`- carry-forward (${cfv.mode}): decided on the ${cfv.decidedOn} verdict — normal ${cfv.normalDecision}, carried ${cfv.carriedDecision}${cfv.disagreement ? " (DISAGREE)" : ""}; ${rows.join("; ")}`);
  }
  if (integrity) lines.push(`- integrity: ${integrity.ok ? "verified" : `INVALID (${integrity.errors.join("; ")})`}${integrity.warnings?.length ? ` — ${integrity.warnings.join("; ")}` : ""}`);
  else lines.push(`- integrity: sha256 \`${verdict.integrity?.sha256 ?? "unsealed"}\`${verdict.integrity?.hmac ? " + HMAC" : " (unsigned)"}`);
  lines.push("");
  lines.push("| evidence | status | workflow | run / attempt | completed | age (h) | reasons |");
  lines.push("| --- | --- | --- | --- | --- | ---: | --- |");
  for (const e of verdict.evidence ?? []) {
    const run = e.runId ? `${e.runId} / ${e.runAttempt ?? "?"}` : "—";
    const why = e.status === "NOT_APPLICABLE" ? `N/A: ${e.justification}` : (e.reasons ?? []).map((r) => `${r.code}: ${r.detail}`).slice(0, 4).join("<br>");
    lines.push(`| ${mdCell(e.id)} | ${e.status} | \`${mdCell(e.workflowPath)}\` | ${mdCell(run)} | ${mdCell(e.completedAt)} | ${mdCell(e.ageHours)} | ${mdCell(why || "—")} |`);
  }
  const other = (verdict.reasons ?? []).filter((r) => !(verdict.evidence ?? []).some((e) => e.id === r.evidenceId));
  if (other.length) {
    lines.push("");
    lines.push("Other hold reasons:");
    for (const r of other) lines.push(`- \`${r.evidenceId}:${r.code}\` ${r.detail}`);
  }
  lines.push("");
  return lines.join("\n");
}
