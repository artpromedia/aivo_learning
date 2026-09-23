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
//     SHA recorded in a bound artifact). A same-named job in any other
//     workflow never counts.
//   * latest wins: the most recent identity-matching run is THE evidence;
//     its LATEST attempt is judged. An older successful run or attempt does
//     not count. Pending/queued/in-progress => HOLD (never "probably fine").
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
//     components only) and can NEVER emit FULL_PRODUCTION_GO.
//   * unknown is never a pass: an unobservable API read is a HOLD.
//
// Tamper evidence: the verdict carries sha256 over its canonical JSON (sorted
// keys, no whitespace) and — when a key is configured — HMAC-SHA256 over the
// same bytes (the repo's receipt convention: verify-restore-receipt.mjs).
// =============================================================================

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { verifyCombined as verifyDbCertificationCombined } from "./db-certification.mjs";
import { verifyOne as verifyE2eCertificationManifest } from "./verify-e2e-certification.mjs";

export const POLICY_SCHEMA = "aivo.candidate-evidence.policy/v1";
export const SNAPSHOT_SCHEMA = "aivo.candidate-evidence.snapshot/v1";
export const VERDICT_SCHEMA = "aivo.candidate-evidence.verdict/v1";
export const SCOPE_SCHEMA = "aivo.production-release-scope/v1";
export const DEPLOY_REPORT_SCHEMA = "aivo.deploy-report/v1";
export const MODEL_AUDIT_KIND = "aivo.production-model-audit/1";
export const CANONICALIZATION = "aivo.canonical-json/v1 (UTF-8, object keys sorted by code unit, no insignificant whitespace)";

export const PHASES = Object.freeze(["staging-certification", "pre-mutation", "post-rollout"]);
export const DECISION = Object.freeze({
  PHASE_PASS: "PHASE_PASS",
  HOLD: "HOLD",
  FULL_PRODUCTION_GO: "FULL_PRODUCTION_GO",
  PARTIAL_SCOPED_GO: "PARTIAL_SCOPED_GO",
});
export const SCOPE_MODES = Object.freeze(["full", "emergency-partial"]);
const SHA_BINDINGS = new Set(["head_sha", "head_sha_or_artifact", "none", "current-run"]);
const CONTENT_KINDS = new Set([
  "release-manifest",
  "db-certification",
  "e2e-certification",
  "mobile-release-evidence",
  "deploy-report",
  "model-readiness",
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
  PRE_MUTATION_VERDICT_MISSING: "pre-mutation-verdict-missing",
  PRE_MUTATION_VERDICT_INVALID: "pre-mutation-verdict-invalid",
  PRE_MUTATION_VERDICT_MISMATCH: "pre-mutation-verdict-mismatch",
});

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
    if (!isObject(policy.phases?.[p]) || !nonEmptyString(policy.phases[p].environment)) problems.push(`phase ${p} needs an environment`);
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
    if (e.shaBinding === "head_sha_or_artifact" && !(nonEmptyString(e.shaArtifact?.name) && nonEmptyString(e.shaArtifact?.field) && (e.artifacts ?? []).some((a) => a?.name === e.shaArtifact.name && a.content))) {
      problems.push(`${where}: head_sha_or_artifact needs shaArtifact {name, field} naming a content-bound artifact`);
    }
    if (!Array.isArray(e.requiredJobs) || e.requiredJobs.length === 0 || !e.requiredJobs.every(nonEmptyString)) problems.push(`${where}: requiredJobs must list job names`);
    for (const jp of e.jobPatterns ?? []) {
      if (!nonEmptyString(jp?.pattern) || !(Number.isInteger(jp.min) && jp.min >= 1)) problems.push(`${where}: jobPatterns need pattern + min >= 1`);
    }
    for (const a of e.artifacts ?? []) {
      if (!nonEmptyString(a?.name) || !nonEmptyString(a?.producerJob)) problems.push(`${where}: artifacts need name + producerJob`);
      if (a?.content !== undefined && (!CONTENT_KINDS.has(a.content) || !nonEmptyString(a.file))) problems.push(`${where}: artifact ${a?.name} content must be a known kind with a file`);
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
  return problems;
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
 * Resolve the release scope from the committed scope file, dispatch-time
 * not-applicable declarations and existing-gate waivers.
 * @returns {{mode, notApplicable: Array<{component, justification, source, ticket?, expires?}>, waivers: Array<{gate, justification}>, problems: string[]}}
 */
export function resolveScope({ policy, requestedMode = null, scopeFile = null, notApplicable = [], waivers = [], now = Date.now() }) {
  const problems = [];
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
  return { mode, notApplicable: sorted, waivers: ws.sort((a, b) => a.gate.localeCompare(b.gate)), problems };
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
  if (def.shaBinding === "head_sha_or_artifact" && run.headSha !== candidateSha) {
    const bound = (run.artifacts ?? []).filter((a) => a.name === def.shaArtifact.name && a.workflowRunId === run.id && a.workflowRunHeadSha === run.headSha && !a.expired && isObject(a.content));
    if (!bound.some((a) => String(a.content[def.shaArtifact.field] ?? "").toLowerCase() === candidateSha)) {
      problems.push({ code: REASON.IDENTITY_SHA_MISMATCH, detail: `run ${run.id} head ${run.headSha} and no ${def.shaArtifact.name}.${def.shaArtifact.field} naming the candidate` });
    }
  }
  if (def.shaBinding === "current-run" && !(currentRun && run.id === currentRun.id && run.runAttempt === currentRun.attempt)) {
    problems.push({ code: REASON.IDENTITY_RUN_MISMATCH, detail: `run ${run.id} attempt ${run.runAttempt} is not the evaluating run ${currentRun?.id ?? "?"} attempt ${currentRun?.attempt ?? "?"}` });
  }
  return problems;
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
    for (const svc of spec.requiredServices ?? []) {
      const s = services.get(svc);
      const t = s?.totals ?? {};
      if (!s || s.verdict !== "PASS" || !(t.executed > 0) || t.skipped !== 0 || t.todo !== 0 || t.failed !== 0) {
        problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `db-certification service ${svc} not certified (executed=${t.executed} skipped=${t.skipped} failed=${t.failed})`));
      }
    }
    return { problems, facts: { verdict: doc?.verdict ?? null, totals: doc?.totals ?? null, schemaRevision: doc?.schemaRevision?.latestMigration ?? null } };
  },
  "e2e-certification"(doc, { candidateSha, spec }) {
    if (!isObject(doc)) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, "not a certification manifest")] };
    const problems = verifyE2eCertificationManifest(doc, { sha: candidateSha }).map((p) => contentProblem(REASON.ARTIFACT_CONTENT_INVALID, p));
    if (doc.platform !== spec.platform) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `platform ${doc.platform}, expected ${spec.platform}`));
    if (Array.isArray(spec.suites) && !spec.suites.includes(doc.suite)) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `suite ${doc.suite} is not an accepted release suite (${spec.suites.join("|")}) — the device matrix runs only on the full lane`));
    return { problems, facts: { platform: doc.platform, suite: doc.suite, planned: doc.counts?.planned ?? null, passed: doc.counts?.passed ?? null } };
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
  "model-readiness"(doc, { phaseEnvironment }) {
    if (!isObject(doc) || doc.kind !== MODEL_AUDIT_KIND) return { problems: [contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `not a ${MODEL_AUDIT_KIND} report`)] };
    const problems = [];
    if (doc.environment !== phaseEnvironment) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit environment ${doc.environment}`));
    if (doc.exitCode !== 0) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit exitCode ${doc.exitCode} (HOLD)`));
    if (!Array.isArray(doc.blockers) || doc.blockers.length > 0) problems.push(contentProblem(REASON.ARTIFACT_CONTENT_INVALID, `audit blockers ${JSON.stringify(doc.blockers ?? null)}`));
    return { problems, facts: { observedAt: doc.observedAt ?? null } };
  },
};

// ---------------------------------------------------------------------------
// evidence evaluation
// ---------------------------------------------------------------------------

function evaluateEvidence(def, { snapshot, policy, phase, candidate, candidateSha, scope, context, now, currentRun, anchors }) {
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
    const before = candidates.filter((r) => !(toMs(r.createdAt) >= anchor));
    candidates = candidates.filter((r) => toMs(r.createdAt) >= anchor);
    for (const r of before) ignored.push({ runId: r.id, reasons: [{ code: REASON.EVIDENCE_PREDATES_ROLLOUT, detail: `run ${r.id} started before ${def.notBefore.job} completed` }] });
  }
  if (ignored.length) entry.ignoredRuns = ignored;
  if (candidates.length === 0) {
    hold(REASON.EVIDENCE_MISSING, `no ${def.workflowPath} run satisfies the identity policy for ${candidateSha}`);
    const codes = new Set();
    for (const i of ignored) for (const r of i.reasons) codes.add(r.code);
    for (const code of [...codes].sort()) hold(code, `${ignored.filter((i) => i.reasons.some((r) => r.code === code)).length} run(s) rejected`);
    return entry;
  }
  candidates.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt) || b.id - a.id);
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
  if (Array.isArray(run.previousAttempts) && run.previousAttempts.length) entry.previousAttempts = run.previousAttempts;

  const isCurrent = def.shaBinding === "current-run";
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
  const completions = evaluated.map((j) => toMs(j.completedAt)).filter(Number.isFinite);
  const completedAtMs = completions.length ? Math.max(...completions) : toMs(run.updatedAt);
  if (Number.isFinite(completedAtMs)) {
    entry.completedAt = new Date(completedAtMs).toISOString();
    entry.ageHours = round2((now - completedAtMs) / HOUR_MS);
    if (completedAtMs > now + FUTURE_TOLERANCE_MS) hold(REASON.EVIDENCE_TIMESTAMP_INVALID, `completedAt ${entry.completedAt} is in the future`);
    else if (!isCurrent && entry.ageHours > def.maxAgeHours) hold(REASON.EVIDENCE_STALE, `evidence is ${entry.ageHours}h old (max ${def.maxAgeHours}h)`);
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
          candidateSha,
          candidate,
          run,
          spec,
          artifact,
          policy,
          scope,
          context,
          phaseEnvironment: policy.phases[phase].environment,
        });
        for (const p of problems) hold(p.code, `${artifact.name}: ${p.detail}`);
        if (f) facts[artifact.name] = f;
      }
    }
    artifactEntries.push(a);
  }
  if (artifactEntries.length) entry.artifacts = artifactEntries;
  if (Object.keys(facts).length) entry.facts = facts;
  entry.status = entry.reasons.length ? "HOLD" : "PASS";
  return entry;
}

function candidateChecks({ candidate, candidateSha, phase }) {
  const reasons = [];
  if (!SHA40_RE.test(String(candidateSha))) reasons.push({ code: REASON.CANDIDATE_INVALID, detail: `candidate sha "${candidateSha}" is not a full 40-hex commit` });
  const needsManifest = phase !== "staging-certification";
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

function preMutationChecks({ context, candidateSha, candidate, scope, policySha256, currentRun }) {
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
  const scopeKey = (s) => canonicalJson({ mode: s?.mode ?? null, na: (s?.notApplicable ?? []).map((n) => n.component).sort(), waivers: (s?.waivers ?? []).map((w) => w.gate).sort() });
  if (scopeKey(v.scope) !== scopeKey(scope)) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: "pre-mutation verdict was evaluated under a different release scope" });
  if (!currentRun || String(v.evaluator?.runId ?? "") !== String(currentRun.id)) reasons.push({ code: REASON.PRE_MUTATION_VERDICT_MISMATCH, detail: `pre-mutation verdict was produced by run ${v.evaluator?.runId ?? "?"}, not this deployment run` });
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
  for (const r of candidateChecks({ candidate: candidate ?? {}, candidateSha, phase })) push("candidate", r);
  for (const p of scope?.problems ?? []) push("scope", { code: REASON.SCOPE_INVALID, detail: p });
  if (snapshot && (snapshot.schema !== SNAPSHOT_SCHEMA || snapshot.candidateSha !== candidateSha || snapshot.repository !== policy.repository)) {
    push("snapshot", { code: REASON.EVIDENCE_UNOBSERVABLE, detail: "evidence snapshot does not describe this candidate/repository" });
  }

  const evidence = [];
  if (policyProblems.length === 0 && phaseOk) {
    const notApplicable = new Map((scope?.notApplicable ?? []).map((n) => [n.component, n]));
    const anchors = new Map();
    // current-run evidence first: it anchors notBefore constraints.
    const defs = requiredEvidence(policy, phase).sort((a, b) => (a.shaBinding === "current-run" ? -1 : 0) - (b.shaBinding === "current-run" ? -1 : 0));
    for (const def of defs) {
      const na = notApplicable.get(def.component);
      if (na && policy.components[def.component]?.waivable) {
        evidence.push({ id: def.id, component: def.component, workflowPath: def.workflowPath, workflowId: def.workflowId, status: "NOT_APPLICABLE", justification: na.justification, reasons: [] });
        continue;
      }
      const e = evaluateEvidence(def, { snapshot, policy, phase, candidate: candidate ?? {}, candidateSha, scope: scope ?? { notApplicable: [] }, context, now, currentRun, anchors });
      evidence.push(e);
      for (const r of e.reasons) push(def.id, r);
    }
    evidence.sort((a, b) => policy.evidence.findIndex((x) => x.id === a.id) - policy.evidence.findIndex((x) => x.id === b.id));
    if (phase === "post-rollout") for (const r of preMutationChecks({ context, candidateSha, candidate: candidate ?? {}, scope: scope ?? {}, policySha256, currentRun })) push("pre-mutation-verdict", r);
  }

  let decision;
  if (reasons.length > 0) decision = DECISION.HOLD;
  else if (phase !== "post-rollout") decision = DECISION.PHASE_PASS;
  else decision = scope.mode === "full" ? DECISION.FULL_PRODUCTION_GO : DECISION.PARTIAL_SCOPED_GO;
  // Structural guarantee, independent of the branch above.
  if (scope?.mode !== "full" && decision === DECISION.FULL_PRODUCTION_GO) decision = DECISION.HOLD;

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
    scope: { mode: scope?.mode ?? null, notApplicable: scope?.notApplicable ?? [], waivers: scope?.waivers ?? [] },
    policy: { schema: policy?.schema ?? null, sha256: policySha256 ?? null },
    evaluator,
    evidence,
    reasonCodes,
    reasons,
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
 * HMAC without a key is hash-only (warning).
 */
export function verifyVerdictIntegrity(verdict, { hmacKey = null, requireSignature = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!isObject(verdict) || verdict.schema !== VERDICT_SCHEMA) return { ok: false, errors: [`not a ${VERDICT_SCHEMA} document`], warnings };
  const integrity = verdict.integrity;
  if (!isObject(integrity) || !HEX64_RE.test(String(integrity.sha256 ?? ""))) return { ok: false, errors: ["verdict carries no integrity.sha256 — unsealed evidence never verifies"], warnings };
  let body;
  try {
    body = canonicalJson(withoutIntegrity(verdict));
  } catch (e) {
    return { ok: false, errors: [`verdict is not canonicalizable: ${e.message}`], warnings };
  }
  if (!safeEqualHex(sha256Hex(body), integrity.sha256)) errors.push("integrity.sha256 does not match the verdict content — the verdict was altered after sealing");
  const sig = isObject(integrity.hmac) ? String(integrity.hmac.value ?? "").toLowerCase() : "";
  if (hmacKey) {
    if (!HEX64_RE.test(sig)) errors.push("a verdict signing key is configured but the verdict carries no HMAC — produced without the key or the signature was stripped");
    else if (!safeEqualHex(createHmac("sha256", hmacKey).update(body).digest("hex"), sig)) errors.push("integrity.hmac does not verify with the configured key — altered or produced by another signer");
  } else if (requireSignature) {
    errors.push("--require-signature: no verdict signing key available (CANDIDATE_EVIDENCE_HMAC_KEY) — a signature cannot be verified, refusing");
  } else if (sig) {
    warnings.push("verdict is HMAC-signed but no key is configured — signature NOT verified (hash-only)");
  } else {
    warnings.push("verdict is unsigned (hash-only); configure CANDIDATE_EVIDENCE_HMAC_KEY for a signed chain");
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Consumer-side expectations: returns problems (empty = acceptable). */
export function checkVerdictExpectations(verdict, { expectSha = null, expectPhase = null, expectDecisions = null, expectEnvironment = null } = {}) {
  const problems = [];
  if (expectSha && verdict?.candidate?.sha !== String(expectSha).toLowerCase()) problems.push(`verdict is for ${verdict?.candidate?.sha}, expected ${expectSha}`);
  if (expectPhase && verdict?.phase !== expectPhase) problems.push(`verdict phase ${verdict?.phase}, expected ${expectPhase} — a verdict passes its own phase only`);
  if (expectEnvironment && verdict?.environment !== expectEnvironment) problems.push(`verdict environment ${verdict?.environment}, expected ${expectEnvironment}`);
  if (expectDecisions && !expectDecisions.includes(verdict?.decision)) problems.push(`verdict decision ${verdict?.decision}, expected one of ${expectDecisions.join(", ")}`);
  if (verdict?.decision === DECISION.FULL_PRODUCTION_GO && verdict?.scope?.mode !== "full") problems.push("FULL_PRODUCTION_GO on a non-full scope is invalid");
  if ([DECISION.FULL_PRODUCTION_GO, DECISION.PARTIAL_SCOPED_GO].includes(verdict?.decision) && verdict?.phase !== "post-rollout") problems.push(`${verdict.decision} is only valid for the post-rollout phase`);
  if (verdict?.decision !== DECISION.HOLD && (verdict?.reasons?.length ?? 0) > 0) problems.push("a non-HOLD verdict carries hold reasons");
  return problems;
}

// ---------------------------------------------------------------------------
// operator surfaces
// ---------------------------------------------------------------------------

/**
 * How an operator surface (readiness report, release-evidence page, runbook
 * command) must consume a verdict: integrity + SHA binding are re-checked,
 * and anything invalid is displayed as HOLD — a surface never re-derives or
 * upgrades a decision. `expectSha` may be a full SHA or an unambiguous prefix
 * (>= 7 hex) when a surface only knows a short snapshot id.
 */
export function assessVerdictForSurface(verdict, { expectSha = null, hmacKey = null } = {}) {
  const integrity = verifyVerdictIntegrity(verdict, { hmacKey });
  const problems = [...integrity.errors];
  if (integrity.errors.length === 0) {
    problems.push(...checkVerdictExpectations(verdict, {}));
    const want = typeof expectSha === "string" ? expectSha.toLowerCase() : null;
    if (want && !(/^[0-9a-f]{7,40}$/.test(want) && String(verdict.candidate?.sha ?? "").startsWith(want))) {
      problems.push(`verdict is for ${verdict.candidate?.sha}, not ${expectSha}`);
    }
  }
  return { valid: problems.length === 0, problems, integrity, decision: problems.length === 0 ? verdict.decision : DECISION.HOLD };
}

/**
 * The "production decision" section every operator surface renders. Inputs
 * are what the surface read from disk (nothing is fetched or recomputed):
 *   - no source            => HOLD, not established
 *   - unreadable source    => HOLD
 *   - invalid/foreign/tampered verdict => HOLD (with the reasons)
 *   - valid verdict        => its own decision, verbatim
 */
export function productionDecisionSection({ source = null, verdict = null, readError = null, expectSha = null, hmacKey = null, heading = "Production candidate verdict (canonical, P01)" } = {}) {
  const lines = [`## ${heading}`, ""];
  let decision = DECISION.HOLD;
  if (!source) {
    lines.push("**Production decision: HOLD — not established.** No candidate-evidence verdict was supplied for this SHA.");
    lines.push("Supply the `post-rollout-verdict.json` (artifact `candidate-evidence-post-rollout`) — or, for a promotion in flight, the");
    lines.push("`pre-mutation-verdict.json` — of the `deploy-production.yml` run (`CANDIDATE_EVIDENCE_VERDICT=<path>`).");
  } else if (readError || !verdict) {
    lines.push(`**Production decision: HOLD** — the verdict at \`${source}\` is unreadable (${readError ?? "empty"}).`);
  } else {
    const a = assessVerdictForSurface(verdict, { expectSha, hmacKey });
    decision = a.decision;
    lines.push(`**Production decision: ${a.decision}**${a.valid ? ` (${verdict.phase})` : " — verdict INVALID, treated as HOLD"} · source \`${source}\``);
    for (const p of a.problems) lines.push(`- invalid: ${p}`);
    lines.push("");
    lines.push(renderVerdictMarkdown(verdict, { heading: "Candidate evidence verdict", integrity: a.integrity }));
  }
  lines.push("");
  lines.push("Verify independently: `node scripts/ci/verify-candidate-evidence.mjs verify --verdict <file> --expect-sha <sha> --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO,PARTIAL_SCOPED_GO [--require-signature]`.");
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
  lines.push(`- generated: ${verdict.generatedAt}; policy sha256 \`${verdict.policy?.sha256 ?? "?"}\``);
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
