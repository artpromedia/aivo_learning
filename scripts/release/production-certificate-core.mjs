// =============================================================================
// production-certificate-core.mjs — P11 production certificate. Pure core.
// -----------------------------------------------------------------------------
// Assembles ONE machine-readable production certificate for ONE frozen
// candidate from the decisions the canonical verifiers already made. It never
// re-derives them:
//
//   * P01 candidate-evidence verdicts (pre-mutation + post-rollout) are
//     consumed through candidate-evidence-core.mjs (assessVerdictForSurface —
//     the canonical surface consumption: integrity, SHA, trusted online
//     evaluator, committed policy digest, provenance — plus
//     checkVerdictExpectations / verifyVerdictIntegrity for the pre-mutation
//     verdict). A journey check that names a P01 evidence id reads THAT
//     verdict's evidence entry.
//   * the P07 attestation through db-certification.mjs verifyCombined;
//   * device certifications through verify-e2e-certification.mjs verifyOne;
//   * the production model audit through the P01 verdict's
//     model-production-readiness entry and, for a supplied report,
//     model-production-readiness.mjs evaluateAudit;
//   * restore receipts through verify-restore-receipt.mjs (the C08 gate);
//   * the Evidence Program ledger through check-evidence-launch.mjs
//     evaluateLaunch;
//   * launch coverage through launch-coverage-core.mjs.
//
// Evidence no canonical verifier judged — an ops drill, the serving-gate
// document, a journey execution report — counts ONLY as the output of the
// producer workflow the requirements declare for it (runBindingParts): the
// run the record names, read through the Actions API, must be that workflow
// in this repository, completed with success, on the CANDIDATE commit
// (head_sha), dispatched with the drill's inputs (its title), with the jobs
// that do the work, and with the record's observation inside the run's own
// window; where the producer publishes an artifact, the record's bytes must
// be that artifact's. Measurements come from the run's jobs, never from the
// record. Where no producer exists the requirements declare the gap and the
// condition HOLDs whatever an operator file says. Reports of a P01 lane
// (staging) count only as read from the run the accepted verdict names. A
// P01 job conclusion never proves which suites executed, so it is never a
// real-service execution; a two-tenant check needs a NAMED executed case per
// direction (an actor of each tenant refused the other's data).
//
// Outcome is exactly one of FULL_GO | PARTIAL_SCOPED | HOLD | BLOCKED_REAL_ENV:
//   HOLD              any condition is red, identity-mismatched, stale,
//                     skipped, waived, unverifiable, or missing evidence that
//                     needs no real environment to produce (a CI artifact,
//                     an evidence producer that does not exist yet);
//   BLOCKED_REAL_ENV  nothing is HOLD, but some condition lacks evidence that
//                     only a real environment can produce (production
//                     rollout, device lab, GPU, provider sandbox, a real
//                     drill) or has only rehearsal evidence;
//   PARTIAL_SCOPED    everything required is satisfied and at least one
//                     component/check is NOT_APPLICABLE under an explicit,
//                     justified, unexpired scope constraint that the P01
//                     verdict's own scope agrees with;
//   FULL_GO           every required condition is SATISFIED by non-rehearsal
//                     evidence bound to this candidate, the post-rollout P01
//                     verdict is ROLLOUT_VERIFIED (full scope) with
//                     provenance, and no scope constraint exists. A separate
//                     invariant check (fullGoInvariantProblems) re-proves this
//                     from the certificate itself and downgrades to HOLD
//                     otherwise.
//
// SINGLE GO AUTHORITY: this certificate is the ONLY artifact that can claim a
// production GO. The P01 verdicts are rollout-scoped (PHASE_PASS before the
// installation; ROLLOUT_VERIFIED[_PARTIAL] after it) and are consumed here as
// conditions; deploy-production.yml records a verified rollout and names this
// certificate as the GO authority; operator surfaces render its outcome
// (productionGoSection) as the production GO decision — an outcome other
// than HOLD only with provenance (the production-certificate.yml run it was
// read from — checkCertificateRunProvenance — or a verified HMAC), never
// from a hash-only file.
//
// Tamper evidence follows the P01 verdict convention: sha256 over canonical
// JSON (candidate-evidence-core canonicalJson) and, when a key is configured
// and the evaluation runs online, HMAC-SHA256 over the same bytes. A sha256
// proves only self-consistency. The certificate gates no mutation: the P01
// verdicts remain the MUTATION gates (promotion, re-pin, OTA) — a GO is a
// statement about a release, never a precondition the pipeline waits on.
// =============================================================================

import { createHmac, timingSafeEqual } from "node:crypto";
import {
  CANONICALIZATION,
  DECISION as P01,
  assessVerdictForSurface,
  canonicalJson,
  checkVerdictExpectations,
  sha256Hex,
  verifyVerdictIntegrity,
} from "../ci/candidate-evidence-core.mjs";
import { verifyCombined as verifyDbCertification } from "../ci/db-certification.mjs";
import { verifyOne as verifyE2eCertification } from "../ci/verify-e2e-certification.mjs";
import { AUDIT_REPORT_KIND, SERVING_GATE_EVIDENCE_KIND, evaluateAudit } from "../ci/model-production-readiness.mjs";
import { verifyRestoreReceipt } from "../ci/verify-restore-receipt.mjs";
import { evaluateLaunch } from "../ci/check-evidence-launch.mjs";
import { BASELINE_LEARNING_PROFILE, COVERAGE_REASON, SLICE_STATUS, validateLaunchMatrix } from "./launch-coverage-core.mjs";
import { protectedObservationProblems } from "./protected-observation-core.mjs";
import { enrollmentRouteReceiptProblems } from "./enrollment-route-receipts.mjs";
import { certificationPermitProblems, certificationDigest } from "./enrollment-certification-permit.mjs";

export const CERTIFICATE_SCHEMA = "aivo.production-certificate/v1";
export const REQUIREMENTS_SCHEMA = "aivo.production-certificate.requirements/v1";
export const SCOPE_SCHEMA = "aivo.production-certificate.scope/v1";
export const EXECUTION_SCHEMA = "aivo.journey-execution/v1";
export const OPS_DRILL_SCHEMA = "aivo.ops-drill-record/v1";
export const LAUNCH_LEDGER_SCHEMA = "aivo.launch-ledger/v1";

/** Identity shared by external ledger producers; no commit of evidence into the candidate. */
export function launchLedgerBinding(candidate) {
  return {
    gitSha: candidate?.sha ?? null,
    manifestSha256: candidate?.manifest?.sha256 ?? null,
    images: structuredClone(candidate?.manifest?.doc?.images ?? null),
    opsImages: structuredClone(candidate?.manifest?.doc?.opsImages ?? null),
    schemaJournals: structuredClone(candidate?.schemaJournals ?? null),
  };
}

/**
 * A committed, approval-backed decision that this release does not include
 * Focus. No tool generates one: it is committed to the frozen candidate only
 * from values the product, legal and accessibility owners approved
 * (docs/focus/rollout.md §6).
 */
export const FOCUS_SCOPE_DECISION_SCHEMA = "aivo.focus-scope-decision/v1";
export const FOCUS_SCOPE_DECISION_PATH = "docs/release/focus-scope-decision.json";
export const FOCUS_SCOPE_DECISION = "focus-out-of-scope";
export const FOCUS_SCOPE_APPROVER_ROLES = Object.freeze(["product", "legal", "accessibility"]);

export const OUTCOME = Object.freeze({
  FULL_GO: "FULL_GO",
  PARTIAL_SCOPED: "PARTIAL_SCOPED",
  HOLD: "HOLD",
  BLOCKED_REAL_ENV: "BLOCKED_REAL_ENV",
});

/** Per-condition / per-evidence status. */
export const STATUS = Object.freeze({
  SATISFIED: "SATISFIED",
  NOT_APPLICABLE: "NOT_APPLICABLE",
  MISSING: "MISSING",
  REHEARSAL: "REHEARSAL",
  RED: "RED",
  MISMATCH: "MISMATCH",
  STALE: "STALE",
  SKIPPED: "SKIPPED",
  WAIVED: "WAIVED",
  UNVERIFIABLE: "UNVERIFIABLE",
});

/** What a status contributes to the outcome. */
export const OUTCOME_CLASS = Object.freeze({ OK: "ok", SCOPED: "scoped", BLOCKED: "blocked-real-env", HOLD: "hold" });

export const REASON = Object.freeze({
  REQUIREMENTS_INVALID: "requirements-invalid",
  CANDIDATE_INVALID: "candidate-invalid",
  MANIFEST_MISSING: "manifest-missing",
  MANIFEST_INVALID: "manifest-invalid",
  VERDICT_MISSING: "verdict-missing",
  VERDICT_UNREADABLE: "verdict-unreadable",
  VERDICT_INVALID: "verdict-invalid",
  VERDICT_NOT_PRODUCTION: "verdict-not-production-decision",
  VERDICT_HOLD: "verdict-hold",
  VERDICT_NOT_ACCEPTED: "verdict-not-accepted",
  SHA_MISMATCH: "evidence-sha-mismatch",
  MANIFEST_MISMATCH: "evidence-manifest-mismatch",
  POLICY_MISMATCH: "evidence-policy-mismatch",
  RUN_MISMATCH: "evidence-run-mismatch",
  RUN_NOT_PRODUCER: "evidence-run-not-its-producer",
  RUN_WINDOW: "evidence-outside-run-window",
  RUN_INPUTS: "evidence-run-inputs-not-the-drill",
  IMAGE_MISMATCH: "evidence-image-mismatch",
  SCHEMA_MISMATCH: "evidence-schema-mismatch",
  MODEL_MISMATCH: "evidence-model-mismatch",
  ENVIRONMENT_MISMATCH: "evidence-environment-mismatch",
  CONTENT_MISMATCH: "evidence-content-not-p01-judged",
  EVIDENCE_MISSING: "evidence-missing",
  EVIDENCE_STALE: "evidence-stale",
  EVIDENCE_RED: "evidence-red",
  EVIDENCE_SKIPPED: "evidence-skipped",
  EVIDENCE_NOT_EXECUTED: "evidence-not-executed",
  EVIDENCE_REHEARSAL: "evidence-rehearsal-only",
  EVIDENCE_UNVERIFIABLE: "evidence-unverifiable",
  EVIDENCE_WAIVED: "evidence-waived",
  PRODUCER_MISSING: "evidence-producer-missing",
  PREPARED_NOT_EXECUTED: "drill-prepared-not-executed",
  HUMAN_APPROVAL_MISSING: "drill-human-approval-missing",
  RUNBOOKS_NOT_EXERCISED: "drill-runbooks-not-exercised",
  NO_REAL_SERVICE: "journey-no-real-service-evidence",
  TWO_TENANT: "journey-two-tenant-evidence-missing",
  DEPENDS_ON: "depends-on-condition",
  SCOPE_INVALID: "scope-constraint-invalid",
  SCOPE_P01_MISMATCH: "scope-p01-mismatch",
  NOT_APPLICABLE_UNJUSTIFIED: "not-applicable-without-scope-constraint",
  COVERAGE_MATRIX_INVALID: "coverage-matrix-invalid",
  CLAIM_UNQUALIFIED: "coverage-advertised-claim-unqualified",
  FULL_GO_INVARIANT: "full-go-invariant",
});

const SHA40_RE = /^[0-9a-f]{40}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOUR_MS = 3_600_000;
const FUTURE_TOLERANCE_MS = 5 * 60_000;
const MIN_JUSTIFICATION = 10;
/** Components a certificate scope constraint may take out (the P01 waivable components). */
export const SCOPEABLE_COMPONENTS = Object.freeze(["mobile", "model"]);
/** Evidence classes that are never real evidence. */
const NON_REAL_CLASSES = new Set(["rehearsal"]);

/** Condition kinds whose evidence has a freshness bound (a FULL_GO needs their observation time). */
const DATED_KINDS = new Set(["release-identity", "p01-verdict", "db-certification", "model-audit", "serving-gate", "restore-receipt", "ops-drill", "public-claims"]);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;

const DECISION_DATE_RE = /^\d{4}-\d{2}-\d{2}(T[0-9:.]+(Z|[+-]\d{2}:\d{2}))?$/;

/** Every reason a Focus scope decision is not a complete, approved out-of-scope record ([] = complete). */
export function focusScopeDecisionProblems(d, { now = Date.now() } = {}) {
  if (!isObject(d)) return ["the Focus scope decision is not an object"];
  const out = [];
  if (d.schema !== FOCUS_SCOPE_DECISION_SCHEMA) out.push(`schema must be ${FOCUS_SCOPE_DECISION_SCHEMA}`);
  if (d.decision !== FOCUS_SCOPE_DECISION) out.push(`decision must be ${FOCUS_SCOPE_DECISION}`);
  for (const role of FOCUS_SCOPE_APPROVER_ROLES) if (!nonEmpty(d.approvers?.[role])) out.push(`approvers.${role} must name the approving ${role} owner`);
  if (!nonEmpty(d.approvalRef)) out.push("approvalRef must point at the recorded approval");
  const at = typeof d.approvedAt === "string" && DECISION_DATE_RE.test(d.approvedAt) ? Date.parse(d.approvedAt) : NaN;
  if (!Number.isFinite(at)) out.push("approvedAt must be an ISO date");
  else if (at > now + FUTURE_TOLERANCE_MS) out.push(`approvedAt ${d.approvedAt} is in the future`);
  return out;
}
const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
/** A Maestro step that takes the device offline. */
const OFFLINE_STEP_RE = /^\s*-?\s*setAirplaneMode:\s*enabled\b/m;
/** A learning profile id of the launch coverage matrix ("neurodivergent:autism"). */
const PROFILE_ID_RE = /^[a-z][a-z-]*:[a-z][a-z0-9-]*$/;
const toMs = (iso) => (typeof iso === "string" ? Date.parse(iso) : NaN);
const round2 = (n) => Math.round(n * 100) / 100;
const stem = (flow) => String(flow ?? "").replace(/^.*\//, "").replace(/\.ya?ml$/, "");

// ---------------------------------------------------------------------------
// status algebra
// ---------------------------------------------------------------------------

/** Outcome class of a status (MISSING depends on whether a real environment is needed). */
export function outcomeClassOf(status, { realEnv = false } = {}) {
  switch (status) {
    case STATUS.SATISFIED:
      return OUTCOME_CLASS.OK;
    case STATUS.NOT_APPLICABLE:
      return OUTCOME_CLASS.SCOPED;
    case STATUS.REHEARSAL:
      return OUTCOME_CLASS.BLOCKED;
    case STATUS.MISSING:
      return realEnv ? OUTCOME_CLASS.BLOCKED : OUTCOME_CLASS.HOLD;
    default:
      return OUTCOME_CLASS.HOLD;
  }
}
const CLASS_RANK = { [OUTCOME_CLASS.OK]: 0, [OUTCOME_CLASS.SCOPED]: 1, [OUTCOME_CLASS.BLOCKED]: 2, [OUTCOME_CLASS.HOLD]: 3 };
const STATUS_RANK = {
  [STATUS.SATISFIED]: 0,
  [STATUS.NOT_APPLICABLE]: 1,
  [STATUS.REHEARSAL]: 2,
  [STATUS.MISSING]: 3,
  [STATUS.STALE]: 4,
  [STATUS.SKIPPED]: 4,
  [STATUS.WAIVED]: 4,
  [STATUS.UNVERIFIABLE]: 5,
  [STATUS.MISMATCH]: 6,
  [STATUS.RED]: 7,
};

/** An evidence/condition result. */
function result(status, { realEnv = false, reasons = [], evidenceClass = null, observedAt = null, sources = [], ...rest } = {}) {
  return { status, outcomeClass: outcomeClassOf(status, { realEnv }), evidenceClass, observedAt, sources, reasons, ...rest };
}
const reason = (code, detail) => ({ code, detail: String(detail ?? "").slice(0, 600) });

/** The worst of several results (outcome class first, then status severity). */
function worst(results) {
  const rs = results.filter(Boolean);
  if (rs.length === 0) return result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_MISSING, "no evidence was evaluated")] });
  let w = rs[0];
  for (const r of rs.slice(1)) {
    const a = CLASS_RANK[r.outcomeClass] - CLASS_RANK[w.outcomeClass];
    if (a > 0 || (a === 0 && STATUS_RANK[r.status] > STATUS_RANK[w.status])) w = r;
  }
  return w;
}

function ageHours(iso, now) {
  const t = toMs(iso);
  return Number.isFinite(t) ? round2((now - t) / HOUR_MS) : null;
}

/** Freshness: returns a STALE/UNVERIFIABLE result or null when fresh. */
function freshness(observedAt, maxAgeHours, now, label) {
  const t = toMs(observedAt);
  if (!Number.isFinite(t)) return result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${label}: no observation time — its age is unknown`)] });
  if (t > now + FUTURE_TOLERANCE_MS) return result(STATUS.STALE, { reasons: [reason(REASON.EVIDENCE_STALE, `${label}: dated ${observedAt}, in the future — contradictory, never fresh`)] });
  const age = (now - t) / HOUR_MS;
  if (Number.isFinite(maxAgeHours) && age > maxAgeHours) return result(STATUS.STALE, { reasons: [reason(REASON.EVIDENCE_STALE, `${label}: ${round2(age)}h old (observed ${observedAt}); at most ${maxAgeHours}h`)] });
  return null;
}

// ---------------------------------------------------------------------------
// requirements (static validation)
// ---------------------------------------------------------------------------

const CONDITION_KINDS = new Set([
  "auth-traceability",
  "protected-observation",
  "release-identity",
  "p01-verdict",
  "db-certification",
  "launch-evidence-ledger",
  "model-audit",
  "serving-gate",
  "model-truth",
  "coverage-matrix",
  "public-claims",
  "restore-receipt",
  "ops-drill",
]);
const ITEM_KINDS = new Set(["p01-evidence", "db-suites", "playwright-specs", "device-flows", "execution-record", "producer-gap", "condition-ref"]);
/** Staging report sources and the P01 evidence whose run they must come from. */
export const EXECUTION_SOURCES = Object.freeze({
  "staging-journeys": { p01EvidenceId: "staging", realEnv: true },
  "api-e2e": { p01EvidenceId: "e2e-api-ui", realEnv: false },
});
const PATH_TOKEN_RE = /^((?:e2e|services|apps|packages|scripts|docs|infra|ml)\/[^\s()]+?\.(?:ts|tsx|mjs|yaml|json|md))\b/;
/** The two directions a two-tenant denial check must prove (an actor of each tenant refused the other's data). */
export const TWO_TENANT_DIRECTIONS = Object.freeze(["a-denied-b", "b-denied-a"]);
/** Evidence item kinds whose producer must be a verified workflow run (or a declared producer gap). */
const PRODUCER_FORMATS = new Set(["vitest", "playwright", "json"]);
/**
 * How a derived drill measurement is read from the producing run: a job's
 * duration or conclusion, the run's duration, or (g2) a field of the run's
 * OWN published record — `artifact:<path>` is read only from bytes the CLI
 * fetched from the producer's declared artifact of that run (content-bound),
 * never from an operator's file; it needs a producer.artifact declaration.
 */
const MEASURE_RE = /^(job:[^:]+:(seconds|conclusion)|run:seconds|artifact:[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*)$/;
const RUN_TIME_TOLERANCE_MS = 5 * 60_000;

/** Structural problems of a producer declaration ({workflowPath, artifact?, displayTitle?, requiredJobs?, measure?}). */
function producerProblems(where, owner, { fileExists, needArtifact = false, needFormat = false, requiredMeasurements = [] }) {
  const out = [];
  const prod = owner?.producer;
  if (prod === undefined || prod === null) {
    if (!nonEmpty(owner?.producerGap)) out.push(`${where}: name the workflow that produces this evidence (producer.workflowPath) or declare the gap (producerGap) — an operator file without a producing run is never evidence`);
    return out;
  }
  if (nonEmpty(owner?.producerGap)) out.push(`${where}: declares both a producer and a producer gap`);
  if (!isObject(prod) || !/^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(String(prod.workflowPath ?? ""))) return [...out, `${where}: producer.workflowPath must be a .github/workflows/<file>.yml path`];
  if (!fileExists(prod.workflowPath)) out.push(`${where}: producer workflow ${prod.workflowPath} does not exist`);
  if (needArtifact && !(isObject(prod.artifact) && nonEmpty(prod.artifact.name) && nonEmpty(prod.artifact.file))) out.push(`${where}: producer.artifact {name, file} is required — the evidence is read from the run's own artifact`);
  if (needFormat && !PRODUCER_FORMATS.has(prod.format)) out.push(`${where}: producer.format must be one of ${[...PRODUCER_FORMATS].join(", ")}`);
  if (prod.displayTitle !== undefined) {
    try {
      new RegExp(prod.displayTitle);
    } catch {
      out.push(`${where}: producer.displayTitle is not a valid pattern`);
    }
  }
  for (const j of asList(prod.requiredJobs)) if (!nonEmpty(j)) out.push(`${where}: producer.requiredJobs entries must be job names`);
  for (const [k, v] of Object.entries(prod.measure ?? {})) {
    if (!MEASURE_RE.test(String(v))) out.push(`${where}: producer.measure.${k} must be job:<name>:seconds|conclusion, run:seconds or artifact:<field.path>`);
    else if (String(v).startsWith("artifact:") && !(isObject(prod.artifact) && nonEmpty(prod.artifact.name) && nonEmpty(prod.artifact.file))) out.push(`${where}: producer.measure.${k} reads the run's artifact, but the producer declares no artifact {name, file}`);
  }
  for (const m of requiredMeasurements) if (!Object.hasOwn(prod.measure ?? {}, m)) out.push(`${where}: required measurement ${m} is not derived from the producing run (producer.measure) — a self-declared measurement is never evidence`);
  return out;
}

/**
 * Structural + referential validation of the requirements document.
 * deps: { fileExists(rel), readFile(rel) -> string|null, p01EvidenceIds: Set, dbManifest, journeyManifestIds: Set, maestroFlows: Set }
 */
export function validateRequirements(req, deps = {}) {
  const problems = [];
  const p = (m) => problems.push(m);
  const fileExists = deps.fileExists ?? (() => true);
  if (!isObject(req) || req.schema !== REQUIREMENTS_SCHEMA) return [`not a ${REQUIREMENTS_SCHEMA} document`];
  if (!nonEmpty(req.version)) p("version is required");
  if (req.targetEnvironment !== "production") p("targetEnvironment must be production");
  for (const k of ["postRolloutVerdictMaxAgeHours", "preMutationVerdictMaxAgeHours", "dbCertificationMaxAgeHours", "journeyEvidenceMaxAgeHours", "modelAuditMaxAgeHours", "servingGateMaxAgeHours", "restoreReceiptMaxAgeHours", "restoreRecoveryLagHours", "opsDrillMaxAgeHours"]) {
    if (!(Number.isFinite(req.freshness?.[k]) && req.freshness[k] > 0)) p(`freshness.${k} must be a positive number of hours`);
  }
  const realClasses = new Set(asList(req.realServiceClasses));
  if (realClasses.size === 0) p("realServiceClasses must name the evidence classes that count as a real-service execution");
  for (const c of realClasses) if (NON_REAL_CLASSES.has(c)) p(`realServiceClasses may not include ${c}`);
  const classes = new Set(Object.keys(req.evidenceClasses ?? {}));
  const ids = new Set();
  const check = (cond, where) => {
    if (!nonEmpty(cond.id)) return p(`${where}: id is required`);
    if (ids.has(cond.id)) p(`${where}: duplicate id ${cond.id}`);
    ids.add(cond.id);
  };
  for (const [i, c] of asList(req.conditions).entries()) {
    check(c, `conditions[${i}]`);
    if (!CONDITION_KINDS.has(c.kind)) p(`${c.id}: unknown kind ${c.kind}`);
    if (c.kind === "protected-observation") problems.push(...producerProblems(c.id, c, { fileExists, needArtifact: true }));
    if (c.scopeDecision !== undefined && !(c.kind === "protected-observation" && c.observationKind === "focus-certification" && c.scopeDecision?.ledgerBlock === "focus" && c.scopeDecision?.record === FOCUS_SCOPE_DECISION_PATH)) p(`${c.id}: scopeDecision may only bind the focus-certification observation to the focus ledger block and ${FOCUS_SCOPE_DECISION_PATH}`);
    if (c.observationKind === "enrollment-runtime") problems.push(...producerProblems(`${c.id} route receipts`, { producer: c.routeProducer, producerGap: c.routeProducerGap }, { fileExists, needArtifact: true }));
    if (c.observationKind === "enrollment-runtime" && c.certificationProducer) problems.push(...producerProblems(`${c.id} controlled issuer`, { producer: c.certificationProducer }, { fileExists, needArtifact: true }));
    if (typeof c.waivable !== "boolean") p(`${c.id}: waivable must be true or false`);
    if (typeof c.requiresRealEnvironment !== "boolean") p(`${c.id}: requiresRealEnvironment must be true or false`);
    if (c.waivable && !SCOPEABLE_COMPONENTS.includes(c.component)) p(`${c.id}: only a ${SCOPEABLE_COMPONENTS.join("/")} component condition may be waivable (by scope)`);
    if (!nonEmpty(c.evidenceSource) || !nonEmpty(c.runPackage)) p(`${c.id}: evidenceSource and runPackage are required (what evidence, and how to produce it)`);
    for (const rb of asList(c.runbooks)) if (!fileExists(rb)) p(`${c.id}: runbook ${rb} does not exist`);
    for (const pk of asList(c.preparedPackages)) if (!fileExists(pk)) p(`${c.id}: prepared package ${pk} does not exist`);
    if (c.kind === "p01-verdict" && !["pre-mutation", "post-rollout"].includes(c.phase)) p(`${c.id}: phase must be pre-mutation or post-rollout`);
    if (c.kind === "ops-drill") {
      if (!nonEmpty(c.drillKind)) p(`${c.id}: drillKind is required`);
      // A drill counts only from the workflow run that performed it: its
      // inputs, jobs and timing are read from the run, never from a record.
      for (const m of producerProblems(c.id, c, { fileExists, requiredMeasurements: asList(c.requiredMeasurements) })) p(m);
      if (isObject(c.producer) && asList(c.producer.requiredJobs).length === 0) p(`${c.id}: producer.requiredJobs must name the job(s) that perform the drill`);
      if (isObject(c.producer) && !nonEmpty(c.producer.displayTitle)) p(`${c.id}: producer.displayTitle must pin the run's inputs (a no-op run is not a drill)`);
      // A human exercise (g2 game day): each gate a person approves, and every
      // listed runbook exercised — both read from the producer's own artifact.
      const artifactMeasure = (m) => asList(c.requiredMeasurements).includes(m) && String(c.producer?.measure?.[m] ?? "").startsWith("artifact:");
      if (c.requiredApprovalGates !== undefined) {
        const gates = asList(c.requiredApprovalGates);
        if (!Array.isArray(c.requiredApprovalGates) || gates.length === 0 || gates.some((g) => !nonEmpty(g))) p(`${c.id}: requiredApprovalGates must name the Environment-gated jobs a person approves`);
        for (const g of gates) if (nonEmpty(g) && isObject(c.producer) && !asList(c.producer.requiredJobs).includes(g)) p(`${c.id}: approval gate ${g} is not a required job of the producer`);
        if (!artifactMeasure("approvals")) p(`${c.id}: requiredApprovalGates needs the approvals measurement, read from the producer's artifact (requiredMeasurements + producer.measure.approvals = artifact:<field>)`);
      }
      if (c.requireRunbookCoverage !== undefined) {
        if (typeof c.requireRunbookCoverage !== "boolean") p(`${c.id}: requireRunbookCoverage must be true or false`);
        else if (c.requireRunbookCoverage) {
          if (asList(c.runbooks).length === 0) p(`${c.id}: requireRunbookCoverage needs the runbooks to cover`);
          if (!artifactMeasure("runbooksExercised")) p(`${c.id}: requireRunbookCoverage needs the runbooksExercised measurement, read from the producer's artifact`);
        }
      }
    }
    if (c.kind === "serving-gate") {
      for (const m of producerProblems(c.id, c, { fileExists, needArtifact: true })) p(m);
      if (asList(c.requiredPools).length === 0) p(`${c.id}: requiredPools must name the pools the canary must cover`);
    }
    if (c.kind === "launch-evidence-ledger") {
      for (const m of producerProblems(c.id, c, { fileExists, needArtifact: true })) p(m);
      for (const [block, owner] of Object.entries(c.blockProducers ?? {})) {
        if (!Object.values(LEDGER_BLOCKS).includes(block)) p(`${c.id}: unknown ledger block ${block}`);
        for (const m of producerProblems(`${c.id}.${block}`, owner, { fileExists, needArtifact: true })) p(m);
      }
      const ledgerProducers = [
        ...(c.producer ? [{ producer: c.producer, block: false }] : []),
        ...Object.values(c.blockProducers ?? {}).map((owner) => ({ producer: owner.producer, block: true })),
      ].filter(({ producer }) => producer);
      for (const { producer: prod, block } of ledgerProducers) {
        if ((!Number.isInteger(prod.workflowId) || prod.workflowId <= 0) && !(block && prod.workflowId === null && /numeric workflow IDs remain pending/.test(c.producerGap ?? ""))) p(`${c.id}: ledger producer.workflowId must pin the numeric workflow identity`);
        if (!asList(prod.requiredJobs).length) p(`${c.id}: ledger producer.requiredJobs is required`);
        if (!Array.isArray(prod.branches) || !prod.branches.length || !prod.branches.every(nonEmpty)) p(`${c.id}: ledger producer.branches must pin allowed refs`);
        if (!Array.isArray(prod.events) || !prod.events.length || !prod.events.every(nonEmpty)) p(`${c.id}: ledger producer.events is required`);
        if (prod.candidateBinding !== undefined && prod.candidateBinding !== "record-and-title") p(`${c.id}: unknown ledger producer.candidateBinding`);
      }
    }
  }
  for (const k of ["p01-verdict:post-rollout", "p01-verdict:pre-mutation", "db-certification", "coverage-matrix", "public-claims", "restore-receipt", "release-identity"]) {
    const [kind, phase] = k.split(":");
    if (!asList(req.conditions).some((c) => c.kind === kind && (!phase || c.phase === phase))) p(`a ${k} condition is required`);
  }
  for (const [ji, j] of asList(req.journeys).entries()) {
    check(j, `journeys[${ji}]`);
    if (!nonEmpty(j.p11) || !nonEmpty(j.title)) p(`${j.id}: title and the P11 requirement text are required`);
    for (const mid of asList(j.journeyManifestIds)) if (deps.journeyManifestIds && !deps.journeyManifestIds.has(mid)) p(`${j.id}: journey manifest id ${mid} does not exist in e2e/journeys/journey-manifest.yaml`);
    const checkIds = new Set();
    for (const c of asList(j.checks)) {
      if (!nonEmpty(c.id) || checkIds.has(c.id)) p(`${j.id}: check ids must be unique and non-empty`);
      checkIds.add(c.id);
      const items = asList(c.evidence);
      if (items.length === 0) p(`${j.id}/${c.id}: no evidence is named`);
      // A P01 job conclusion never counts: it does not show which suites ran
      // or whether a case skipped (DATABASE_URL-gated suites self-skip).
      const canBeReal = items.some((it) => ["db-suites", "device-flows", "execution-record", "producer-gap", "condition-ref"].includes(it.kind) || (it.kind === "playwright-specs" && realClasses.has(it.class)));
      if (!canBeReal) p(`${j.id}/${c.id}: no evidence item can be a real-service execution — supplementary evidence alone never satisfies a journey check`);
      if (c.tenants === 2) {
        const declared = new Set(items.flatMap((it) => asList(it.twoTenantCases).map((tc) => tc?.direction)));
        const missing = TWO_TENANT_DIRECTIONS.filter((d) => !declared.has(d));
        if (missing.length) p(`${j.id}/${c.id}: requires two independent tenants but no evidence (or declared gap) covers ${missing.join(" and ")} — an actor of EACH tenant must be refused the other's data`);
      }
      if (c.realServiceRequired === false && !items.every((it) => it.kind === "condition-ref")) p(`${j.id}/${c.id}: only a check made of condition references may waive the real-service execution rule`);
      for (const it of items) {
        const w = `${j.id}/${c.id}/${it.kind}`;
        if (!ITEM_KINDS.has(it.kind)) p(`${w}: unknown evidence kind`);
        if ((it.kind === "p01-evidence" || it.kind === "playwright-specs" || it.kind === "execution-record") && !classes.has(it.class)) p(`${w}: class ${it.class} is not declared in evidenceClasses`);
        if (it.kind === "p01-evidence" && deps.p01EvidenceIds && !deps.p01EvidenceIds.has(it.evidenceId)) p(`${w}: ${it.evidenceId} is not a P01 policy evidence id`);
        if (it.kind === "p01-evidence" && realClasses.has(it.class)) p(`${w}: class ${it.class} is a real-service class, but a P01 job conclusion is not a per-suite execution record (the suites it names may have skipped) — use ci-job-conclusion and name per-suite evidence (db-suites / execution-record) or a producer gap`);
        if (it.kind === "execution-record") for (const m of producerProblems(w, it, { fileExists, needArtifact: true, needFormat: true })) p(m);
        if (it.kind === "playwright-specs" && !EXECUTION_SOURCES[it.source]) p(`${w}: unknown execution source ${it.source}`);
        if (it.kind === "device-flows") {
          if (it.component !== "mobile") p(`${w}: device evidence belongs to the mobile component`);
          for (const pf of asList(it.platforms)) if (!["android", "ios"].includes(pf)) p(`${w}: unknown platform ${pf}`);
          for (const f of asList(it.flows)) if (deps.maestroFlows && !deps.maestroFlows.has(`${stem(f)}.yaml`)) p(`${w}: Maestro flow ${f} does not exist`);
          // An offline flow proves the OFFLINE connectivity of a launch slice: it must be one of the
          // item's flows and actually take the device offline (Maestro setAirplaneMode: enabled).
          for (const f of asList(it.offlineFlows)) {
            if (!asList(it.flows).some((x) => stem(x) === stem(f))) p(`${w}: offline flow ${f} is not one of the item's flows`);
            const text = deps.readFile ? deps.readFile(`apps/mobile/.maestro/flows/${stem(f)}.yaml`) : undefined;
            if (deps.readFile && (text === null || text === undefined)) p(`${w}: offline flow ${f} does not exist`);
            else if (deps.readFile && !OFFLINE_STEP_RE.test(text)) p(`${w}: offline flow ${f} never takes the device offline (no "setAirplaneMode: enabled" step) — it cannot prove offline use`);
          }
        } else if (it.offlineFlows !== undefined) p(`${w}: only device flows can prove offline use (offlineFlows)`);
        // A non-baseline learning profile an item's executed flows/specs exercise: named, and present in their text.
        if (it.learningProfiles !== undefined) {
          if (it.kind !== "device-flows" && it.kind !== "playwright-specs") p(`${w}: only device flows or deployed specs can prove a learning profile (learningProfiles)`);
          const sources = it.kind === "device-flows" ? asList(it.flows).map((f) => `apps/mobile/.maestro/flows/${stem(f)}.yaml`) : asList(it.specs).map((x) => `e2e/${x}`);
          for (const lp of asList(it.learningProfiles)) {
            if (!PROFILE_ID_RE.test(String(lp ?? ""))) p(`${w}: learning profile ${JSON.stringify(lp)} is not a <kind>:<value> id`);
            else if (lp === BASELINE_LEARNING_PROFILE) p(`${w}: ${lp} is the baseline profile every executed journey proves — declare only the non-baseline profiles the flows/specs seed`);
            else if (deps.readFile && !sources.some((src) => (deps.readFile(src) ?? "").includes(lp))) p(`${w}: learning profile ${lp} is named in none of the item's flows/specs — a profile is proven only by evidence that seeds a learner with it`);
          }
        }
        if (it.kind === "db-suites") {
          const svc = deps.dbManifest?.services?.find((s) => s.id === it.service);
          if (deps.dbManifest && !svc) p(`${w}: ${it.service} is not a P07 certified service`);
          for (const s of asList(it.suites)) if (svc && !svc.suites.some((x) => x.file === s)) p(`${w}: ${s} is not a P07 required suite of ${it.service} (only attested suites can prove a journey)`);
        }
        if (it.kind === "producer-gap" && !nonEmpty(it.what)) p(`${w}: a producer gap must say what no suite exercises`);
        if (it.kind === "condition-ref" && !asList(req.conditions).some((x) => x.id === it.condition)) p(`${w}: condition ${it.condition} does not exist`);
        for (const cov of asList(it.covers)) {
          const m = PATH_TOKEN_RE.exec(String(cov));
          if (m && !fileExists(m[1])) p(`${w}: covered suite ${m[1]} does not exist`);
        }
        for (const s of [...asList(it.suites).filter(() => it.kind === "execution-record"), ...asList(it.specs).map((x) => `e2e/${x}`).filter(() => it.kind === "playwright-specs")]) {
          if (!fileExists(s)) p(`${w}: ${s} does not exist`);
        }
        if (it.twoTenantSpecs !== undefined) p(`${w}: twoTenantSpecs is retired — name the executed cases per direction (twoTenantCases)`);
        for (const tc of asList(it.twoTenantCases)) {
          if (!TWO_TENANT_DIRECTIONS.includes(tc?.direction)) p(`${w}: two-tenant case direction must be one of ${TWO_TENANT_DIRECTIONS.join(", ")}`);
          if (it.kind === "producer-gap") continue;
          if (it.kind === "device-flows") {
            if (!asList(it.flows).some((f) => stem(f) === stem(tc?.flow))) p(`${w}: two-tenant flow ${tc?.flow} is not one of the item's flows`);
            continue;
          }
          // A spec case names the executed test by its exact title, which must exist in the spec.
          if (!nonEmpty(tc?.spec) || !nonEmpty(tc?.title)) {
            p(`${w}: a two-tenant case names its spec and test title`);
            continue;
          }
          if (it.kind === "playwright-specs" && !asList(it.specs).includes(tc.spec)) p(`${w}: two-tenant case spec ${tc.spec} is not one of the item's specs`);
          const rel = tc.spec.startsWith("e2e/") ? tc.spec : `e2e/${tc.spec}`;
          const text = deps.readFile ? deps.readFile(rel) : "";
          if (text === null || text === undefined) p(`${w}: two-tenant spec ${rel} does not exist`);
          else if (deps.readFile && !text.includes(tc.title)) p(`${w}: ${rel} has no test titled "${tc.title}"`);
        }
      }
    }
  }
  if (!asList(req.journeys).length) p("no journeys are required");
  return problems;
}

// ---------------------------------------------------------------------------
// scope
// ---------------------------------------------------------------------------

/**
 * The certificate's scope. FULL by default. A constraint takes out a
 * scopeable component (mobile, model) or a `scopeable` journey check, with an
 * explicit justification, ticket and unexpired UTC date, and says how the
 * public claims are constrained to match.
 */
export function resolveCertificateScope(doc, { requirements, now = Date.now() } = {}) {
  const problems = [];
  const constraints = [];
  if (doc === null || doc === undefined) return { mode: "full", constraints, problems };
  if (!isObject(doc) || doc.schema !== SCOPE_SCHEMA) return { mode: "full", constraints, problems: [`scope file is not a ${SCOPE_SCHEMA} document`] };
  const scopeableChecks = new Set();
  for (const j of asList(requirements?.journeys)) for (const c of asList(j.checks)) if (c.scopeable) scopeableChecks.add(`${j.id}/${c.id}`);
  for (const [i, c] of asList(doc.constraints).entries()) {
    const w = `constraints[${i}]`;
    const target = c?.component ?? c?.check;
    if (c?.component !== undefined && !SCOPEABLE_COMPONENTS.includes(c.component)) problems.push(`${w}: component ${c.component} cannot be scoped out (only ${SCOPEABLE_COMPONENTS.join(", ")})`);
    if (c?.check !== undefined && !scopeableChecks.has(c.check)) problems.push(`${w}: journey check ${c.check} is not scopeable`);
    if (!target) problems.push(`${w}: names neither a component nor a journey check`);
    const just = String(c?.justification ?? "").replace(/\s+/g, "");
    if (just.length < MIN_JUSTIFICATION) problems.push(`${w}: justification must be explicit (>= ${MIN_JUSTIFICATION} non-space characters)`);
    if (!nonEmpty(c?.ticket)) problems.push(`${w}: an approval ticket is required`);
    if (!nonEmpty(c?.publicClaimConstraint)) problems.push(`${w}: say how public claims are constrained to match (publicClaimConstraint)`);
    if (!DATE_RE.test(String(c?.expires ?? ""))) problems.push(`${w}: expires must be a UTC date (YYYY-MM-DD)`);
    else if (Date.parse(`${c.expires}T23:59:59Z`) < now) problems.push(`${w}: expired ${c.expires}`);
    constraints.push({ component: c?.component ?? null, check: c?.check ?? null, justification: c?.justification ?? null, ticket: c?.ticket ?? null, expires: c?.expires ?? null, publicClaimConstraint: c?.publicClaimConstraint ?? null });
  }
  return { mode: constraints.length ? "scoped" : "full", constraints, problems };
}

const scopedComponent = (ctx, component) => ctx.scope.problems.length === 0 && ctx.scope.constraints.some((c) => c.component === component);
const scopedCheck = (ctx, id) => ctx.scope.problems.length === 0 && ctx.scope.constraints.some((c) => c.check === id);

// ---------------------------------------------------------------------------
// P01 verdicts
// ---------------------------------------------------------------------------

function classifyVerdictProblems(verdict, { sha, policySha256, integrityOk }) {
  if (!integrityOk) return { status: STATUS.UNVERIFIABLE, code: REASON.VERDICT_INVALID };
  if (verdict?.candidate?.sha !== sha) return { status: STATUS.MISMATCH, code: REASON.SHA_MISMATCH };
  if (verdict?.decision !== P01.HOLD && verdict?.policy?.sha256 !== policySha256) return { status: STATUS.MISMATCH, code: REASON.POLICY_MISMATCH };
  return { status: STATUS.UNVERIFIABLE, code: REASON.VERDICT_INVALID };
}

/** Post-rollout verdict: the verified rollout (a condition of the GO, never the GO), consumed as every operator surface consumes it. */
function assessPostRollout(ctx, cond) {
  const src = ctx.p01?.postRollout;
  const realEnv = true;
  if (!src || (!src.verdict && !src.readError && !src.source)) {
    return result(STATUS.MISSING, { realEnv, reasons: [reason(REASON.VERDICT_MISSING, "no post-rollout candidate-evidence verdict for this candidate: it exists only after a deploy-production run installed the candidate")] });
  }
  if (src.readError || !src.verdict) return result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.VERDICT_UNREADABLE, src.readError ?? "empty verdict")] , sources: [src.source] });
  const v = src.verdict;
  const a = assessVerdictForSurface(v, { expectSha: ctx.sha, hmacKey: ctx.p01.hmacKey ?? null, policy: ctx.p01.policy ?? null, policySha256: ctx.p01.policySha256 ?? null, provenance: src.provenance ?? null });
  const base = { sources: [src.source], observedAt: v.generatedAt ?? null, evidenceClass: "deployed" };
  if (!a.valid) {
    if (a.notProductionDecision) return result(STATUS.MISMATCH, { ...base, reasons: a.problems.map((m) => reason(REASON.VERDICT_NOT_PRODUCTION, m)) });
    const { status, code } = classifyVerdictProblems(v, { sha: ctx.sha, policySha256: ctx.p01.policySha256, integrityOk: a.integrity.ok });
    return result(status, { ...base, reasons: a.problems.map((m) => reason(code, m)) });
  }
  const reasons = [];
  if (!asList(cond.acceptDecisions).includes(a.decision)) {
    const r = result(STATUS.RED, { ...base, reasons: [reason(REASON.VERDICT_HOLD, `post-rollout decision ${a.decision}${(v.reasonCodes ?? []).length ? `: ${v.reasonCodes.slice(0, 12).join(", ")}${v.reasonCodes.length > 12 ? ` (+${v.reasonCodes.length - 12})` : ""}` : ""}`)] });
    r.decision = a.decision;
    return r;
  }
  if (ctx.manifestSha256 && v.candidate?.manifest?.sha256 !== ctx.manifestSha256) reasons.push(reason(REASON.MANIFEST_MISMATCH, `the verdict binds release manifest ${v.candidate?.manifest?.sha256 ?? "none"}, the certificate binds ${ctx.manifestSha256}`));
  if (reasons.length) return result(STATUS.MISMATCH, { ...base, reasons });
  const stale = freshness(v.generatedAt, ctx.req.freshness.postRolloutVerdictMaxAgeHours, ctx.now, "post-rollout verdict");
  if (stale) return { ...stale, ...base, reasons: stale.reasons };
  const r = result(STATUS.SATISFIED, { ...base, provenance: a.provenance });
  r.decision = a.decision;
  return r;
}

/** Pre-mutation verdict of the SAME deploy-production run (PHASE_PASS, provenance established). */
function assessPreMutation(ctx, cond) {
  const src = ctx.p01?.preMutation;
  if (!src || (!src.verdict && !src.readError && !src.source)) {
    return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.VERDICT_MISSING, "no pre-mutation candidate-evidence verdict: deploy-production.yml has not evaluated this candidate")] });
  }
  if (src.readError || !src.verdict) return result(STATUS.UNVERIFIABLE, { sources: [src.source], reasons: [reason(REASON.VERDICT_UNREADABLE, src.readError ?? "empty verdict")] });
  const v = src.verdict;
  const base = { sources: [src.source], observedAt: v.generatedAt ?? null, evidenceClass: "deployed" };
  const integrity = verifyVerdictIntegrity(v, { hmacKey: ctx.p01.hmacKey ?? null });
  const problems = [...integrity.errors];
  if (integrity.ok) {
    problems.push(...checkVerdictExpectations(v, { expectSha: ctx.sha, expectPhase: "pre-mutation", expectEnvironment: ctx.req.targetEnvironment, policy: ctx.p01.policy ?? undefined, policySha256: ctx.p01.policySha256 ?? undefined }));
    if (v.decision !== P01.HOLD && !(integrity.signature === "verified" || src.provenance?.ok === true)) {
      problems.push("provenance not established: read the verdict from its deploy-production run (API) or verify its HMAC");
    }
    for (const pr of src.provenance && !src.provenance.ok ? asList(src.provenance.problems) : []) problems.push(`run provenance: ${pr}`);
  }
  if (problems.length) {
    const { status, code } = classifyVerdictProblems(v, { sha: ctx.sha, policySha256: ctx.p01.policySha256, integrityOk: integrity.ok });
    return result(status, { ...base, reasons: problems.map((m) => reason(code, m)) });
  }
  if (!asList(cond.acceptDecisions).includes(v.decision)) return result(STATUS.RED, { ...base, reasons: [reason(REASON.VERDICT_HOLD, `pre-mutation decision ${v.decision}: ${(v.reasonCodes ?? []).slice(0, 12).join(", ")}`)] });
  const reasons = [];
  if (ctx.manifestSha256 && v.candidate?.manifest?.sha256 !== ctx.manifestSha256) reasons.push(reason(REASON.MANIFEST_MISMATCH, `the pre-mutation verdict binds manifest ${v.candidate?.manifest?.sha256 ?? "none"}, not ${ctx.manifestSha256}`));
  const post = ctx.p01?.postRollout?.verdict;
  if (post && String(post.evaluator?.runId ?? "") !== String(v.evaluator?.runId ?? "")) reasons.push(reason(REASON.RUN_MISMATCH, `the pre-mutation verdict comes from run ${v.evaluator?.runId ?? "?"}, the post-rollout verdict from run ${post.evaluator?.runId ?? "?"}`));
  if (reasons.length) return result(STATUS.MISMATCH, { ...base, reasons });
  const stale = freshness(v.generatedAt, ctx.req.freshness.preMutationVerdictMaxAgeHours, ctx.now, "pre-mutation verdict");
  if (stale) return { ...stale, ...base, reasons: stale.reasons };
  return result(STATUS.SATISFIED, base);
}

/** The accepted post-rollout verdict (or null) — the source every p01-evidence item reads. */
const acceptedVerdict = (ctx) => (ctx.postRollout?.status === STATUS.SATISFIED ? ctx.p01.postRollout.verdict : null);
const verdictEvidence = (ctx, id) => acceptedVerdict(ctx)?.evidence?.find((e) => e?.id === id) ?? null;

/** Why evidence that must be read from the post-rollout verdict is unavailable. */
function verdictUnavailable(ctx, what) {
  const post = ctx.postRollout;
  const missing = !post || post.status === STATUS.MISSING;
  return result(STATUS.MISSING, {
    realEnv: missing,
    reasons: [reason(REASON.VERDICT_NOT_ACCEPTED, `${what}: ${missing ? "no post-rollout verdict exists for this candidate yet" : `the post-rollout verdict is ${post.status}`} — the certificate reads this evidence only from an accepted production verdict`)],
  });
}

/** When a P01 verdict is accepted, an artifact the certificate reads must be the bytes P01 judged. */
function p01ContentBinding(ctx, evidenceId, artifactName, sha256) {
  const entry = verdictEvidence(ctx, evidenceId);
  if (!entry) return null;
  const a = asList(entry.artifacts).find((x) => x?.name === artifactName);
  if (!a || !HEX64_RE.test(String(a.contentSha256 ?? ""))) return null;
  if (a.contentSha256 !== sha256) return result(STATUS.MISMATCH, { reasons: [reason(REASON.CONTENT_MISMATCH, `${artifactName}: sha256 ${sha256 ?? "unknown"} is not the content the P01 verdict judged (${a.contentSha256}, run ${entry.runId})`)] });
  return "bound";
}

// ---------------------------------------------------------------------------
// producing-run binding (operator-named records)
// ---------------------------------------------------------------------------

/**
 * A record an operator names (an ops drill, a serving-gate document, a
 * journey execution report) is evidence ONLY through the workflow run that
 * produced it, read back through the Actions API by the CLI
 * (provenance.run) — and, when the producer publishes an artifact, only as
 * the exact bytes of that artifact (provenance.content). This binds the
 * record to its run: the declared producer workflow, this repository, a
 * completed success, the CANDIDATE commit (run.head_sha), the run's own time
 * window around the record's observation, the run's inputs (its title) and
 * the jobs that performed the work. Returns the failing parts (empty = bound).
 */
export function runBindingParts(ctx, rec, producer, { observedAt = null, label = "record", externalCandidate = false } = {}) {
  const parts = [];
  const pv = rec?.provenance;
  const run = pv?.run;
  const fail = (status, code, detail) => parts.push(result(status, { reasons: [reason(code, `${label}: ${detail}`)] }));
  if (pv?.verified !== true || !isObject(run)) {
    fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, `the workflow run that produced it was not read through the Actions API (${pv?.detail ?? "no provenance"}) — a file on an operator's disk is not evidence`);
    return parts;
  }
  const repo = ctx.p01?.policy?.repository ?? null;
  if (repo && (run.repository !== repo || (run.headRepository && run.headRepository !== repo))) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, `run ${run.id} is a ${run.headRepository ?? run.repository ?? "?"} run, not ${repo}`);
  if (run.path !== producer.workflowPath) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, `run ${run.id} is ${run.path ?? "?"}, but this evidence is produced by ${producer.workflowPath}`);
  if (Object.hasOwn(producer, "workflowId") && (!Number.isInteger(producer.workflowId) || producer.workflowId <= 0 || run.workflowId !== producer.workflowId)) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "numeric workflow identity is missing or differs from the declared producer");
  if (producer.branches && !producer.branches.includes(run.headBranch)) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "producer ref is not declared");
  if (producer.events && !producer.events.includes(run.event)) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "producer event is not declared");
  if (producer.bindAttempt === true) {
    if (!Number.isInteger(run.attempt) || String(rec.doc?.workflowRun?.attempt) !== String(run.attempt) || String(rec.doc?.workflowRun?.id) !== String(run.id) || rec.doc?.workflowRun?.path !== run.path || !run.headRepository || run.headRepository !== repo) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "record is not the current non-fork run/attempt/path");
    const content = pv.content;
    if (!/^sha256:[0-9a-f]{64}$/.test(content?.archiveDigest ?? "") || toMs(content?.createdAt) < toMs(run.startedAt) - RUN_TIME_TOLERANCE_MS || toMs(content?.createdAt) > toMs(run.completedAt) + RUN_TIME_TOLERANCE_MS || !Number.isFinite(toMs(content?.createdAt))) fail(STATUS.UNVERIFIABLE, REASON.CONTENT_MISMATCH, "artifact was not published during the latest attempt with an API archive digest");
  }
  if (run.status !== "completed" || run.conclusion !== "success") fail(STATUS.RED, REASON.EVIDENCE_RED, `run ${run.id} is ${run.status ?? "?"}/${run.conclusion ?? "?"}`);
  if (externalCandidate) {
    if (run.event !== "workflow_dispatch" || !String(run.displayTitle ?? "").includes(ctx.sha) || !SHA40_RE.test(String(run.headSha ?? ""))) fail(STATUS.MISMATCH, REASON.SHA_MISMATCH, "external ledger producer must be dispatched with the full candidate SHA in its title");
  } else if (run.headSha !== ctx.sha) fail(STATUS.MISMATCH, REASON.SHA_MISMATCH, `run ${run.id} ran ${run.headSha ?? "an unknown commit"}, not the candidate`);
  const start = toMs(run.startedAt ?? run.createdAt);
  const end = toMs(run.completedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, `run ${run.id} has no start/completion time`);
  else {
    const t = toMs(observedAt);
    if (!Number.isFinite(t)) fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, "carries no observation time to bind to its run");
    else if (t < start - RUN_TIME_TOLERANCE_MS || t > end + RUN_TIME_TOLERANCE_MS) fail(STATUS.MISMATCH, REASON.RUN_WINDOW, `observed ${observedAt}, outside run ${run.id} (${run.startedAt ?? run.createdAt} … ${run.completedAt})`);
  }
  if (nonEmpty(producer.displayTitle) && !new RegExp(producer.displayTitle).test(String(run.displayTitle ?? ""))) {
    fail(STATUS.RED, REASON.RUN_INPUTS, `run ${run.id} ("${String(run.displayTitle ?? "").slice(0, 120)}") was not dispatched as the drill (${producer.displayTitle})`);
  }
  for (const name of asList(producer.requiredJobs)) {
    const j = asList(run.jobs).find((x) => x?.name === name);
    if (!j) fail(STATUS.RED, REASON.RUN_INPUTS, `run ${run.id} has no ${name} job — the drill did not run`);
    else if (j.conclusion !== "success") fail(STATUS.RED, REASON.EVIDENCE_RED, `run ${run.id} job ${name} is ${j.conclusion ?? "?"}`);
  }
  if (isObject(producer.artifact)) {
    const c = pv.content;
    if (!(isObject(c) && c.fromArtifact === true && c.artifact === producer.artifact.name && c.file === producer.artifact.file && HEX64_RE.test(String(c.sha256 ?? "")) && c.sha256 === rec.sha256)) {
      fail(STATUS.UNVERIFIABLE, REASON.CONTENT_MISMATCH, `its bytes were not read from run ${run.id}'s ${producer.artifact.name} artifact (${producer.artifact.file}) — operator-supplied content is not the run's output`);
    }
  }
  return parts;
}

/**
 * A measurement derived from the producing run (never from an operator's
 * record): job timings/conclusions, or — `artifact:<path>` — a field of the
 * record ONLY when its bytes are that run's declared artifact (the content
 * binding runBindingParts also requires); otherwise unknown (null).
 */
function deriveMeasurement(run, spec, rec = null, producer = null) {
  const [kind, name, what] = String(spec).split(":");
  if (kind === "artifact") {
    const c = rec?.provenance?.content;
    const bound = isObject(producer?.artifact) && isObject(c) && c.fromArtifact === true && c.artifact === producer.artifact.name && c.file === producer.artifact.file && HEX64_RE.test(String(c.sha256 ?? "")) && c.sha256 === rec?.sha256;
    if (!bound) return null;
    let cur = rec.doc;
    for (const key of name.split(".")) cur = isObject(cur) && Object.hasOwn(cur, key) ? cur[key] : undefined;
    return cur === undefined ? null : cur;
  }
  if (kind === "run") {
    const a = toMs(run?.startedAt ?? run?.createdAt);
    const b = toMs(run?.completedAt);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 1000) : null;
  }
  const j = asList(run?.jobs).find((x) => x?.name === name);
  if (!j) return null;
  if (what === "conclusion") return j.conclusion === "success" ? "passed" : j.conclusion ?? null;
  const a = toMs(j.startedAt);
  const b = toMs(j.completedAt);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 1000) : null;
}

// ---------------------------------------------------------------------------
// conditions
// ---------------------------------------------------------------------------

function evalReleaseIdentity(ctx) {
  if (Object.hasOwn(ctx.candidate, "checkoutSha") && ctx.candidate.checkoutSha !== ctx.sha) return result(STATUS.MISMATCH, { reasons: [reason(REASON.SHA_MISMATCH, "candidate checkout is dirty or is not the exact frozen candidate")] });
  const m = ctx.candidate.manifest;
  if (!m || !isObject(m.doc)) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.MANIFEST_MISSING, "no Build & Publish release manifest for the candidate was supplied — image digests are unbound")] });
  const reasons = [];
  if (m.doc.schemaVersion !== 1) reasons.push(reason(REASON.MANIFEST_INVALID, `release manifest schemaVersion ${m.doc.schemaVersion}`));
  if (m.doc.commit !== ctx.sha) return result(STATUS.MISMATCH, { reasons: [reason(REASON.SHA_MISMATCH, `release manifest commit ${m.doc.commit} is not the candidate ${ctx.sha}`)] });
  const images = Object.entries(m.doc.images ?? {});
  if (images.length === 0) reasons.push(reason(REASON.MANIFEST_INVALID, "release manifest pins no images"));
  for (const [name, img] of images) if (!DIGEST_RE.test(String(img?.digest ?? ""))) reasons.push(reason(REASON.MANIFEST_INVALID, `${name} is not digest-pinned`));
  if (reasons.length) return result(STATUS.RED, { reasons });
  return result(STATUS.SATISFIED, { evidenceClass: "release-artifact", observedAt: m.doc.builtAt ?? null, sources: [m.source ?? "release-manifest.json"] });
}

function evalDbCertification(ctx) {
  const att = ctx.evidence.dbAttestation;
  // An artifact the accepted verdict judged but that could not be read is unverifiable, never merely missing.
  if (att?.fetchError) return result(STATUS.UNVERIFIABLE, { sources: [att.source ?? "db-certification-attestation"], reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `the P07 attestation the accepted verdict judged could not be read: ${att.fetchError}`)] });
  if (!att || !isObject(att.doc)) return result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_MISSING, "no P07 db-certification-attestation for the candidate (ci.yml db-certification job artifact)")] });
  const dbm = ctx.candidate.dbManifest;
  const base = { sources: [att.source], observedAt: att.doc.generatedAt ?? null, evidenceClass: "ci-real-db" };
  if (!dbm?.manifest) return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "the candidate's required-suite manifest is unavailable — the attestation cannot be verified")] });
  const failures = verifyDbCertification(att.doc, { expectSha: ctx.sha, manifest: dbm.manifest, manifestSha: dbm.sha256 });
  if (failures.some((f) => f.code === "combined.sha-mismatch")) return result(STATUS.MISMATCH, { ...base, reasons: failures.map((f) => reason(REASON.SHA_MISMATCH, `${f.code}: ${f.message}`)) });
  if (failures.some((f) => f.code === "combined.manifest-mismatch")) return result(STATUS.MISMATCH, { ...base, reasons: failures.map((f) => reason(REASON.POLICY_MISMATCH, `${f.code}: ${f.message}`)) });
  if (failures.length) {
    const skipped = failures.some((f) => f.code === "combined.service-counts" && /skipped=[1-9]|todo=[1-9]/.test(f.message));
    return result(skipped ? STATUS.SKIPPED : STATUS.RED, { ...base, reasons: failures.map((f) => reason(skipped ? REASON.EVIDENCE_SKIPPED : REASON.EVIDENCE_RED, `${f.code}: ${f.message}`)) });
  }
  // Schema identity: every journal the attestation certified is the candidate's.
  const schemaReasons = [];
  const journals = ctx.candidate.schemaJournals ?? null;
  const revisions = asList(att.doc.schemaRevisions).length ? asList(att.doc.schemaRevisions) : att.doc.schemaRevision ? [{ journal: "packages/db/drizzle/meta/_journal.json", ...att.doc.schemaRevision }] : [];
  if (!journals) schemaReasons.push(reason(REASON.EVIDENCE_UNVERIFIABLE, "the candidate's migration journals are unavailable — the certified schema cannot be bound"));
  else {
    if (revisions.length === 0) schemaReasons.push(reason(REASON.SCHEMA_MISMATCH, "the attestation names no schema revision"));
    for (const r of revisions) {
      const j = journals[r.journal];
      if (!j) schemaReasons.push(reason(REASON.SCHEMA_MISMATCH, `the attestation certified journal ${r.journal}, which the candidate does not have`));
      else if (r.latestMigration !== j.latestTag || (r.journalSha256 && j.sha256 && r.journalSha256 !== j.sha256)) {
        schemaReasons.push(reason(REASON.SCHEMA_MISMATCH, `${r.journal}: certified ${r.latestMigration} (${r.journalSha256 ?? "?"}), the candidate's journal ends at ${j.latestTag} (${j.sha256})`));
      }
    }
  }
  if (schemaReasons.length) return result(schemaReasons.every((r) => r.code === REASON.EVIDENCE_UNVERIFIABLE) ? STATUS.UNVERIFIABLE : STATUS.MISMATCH, { ...base, reasons: schemaReasons });
  const bound = acceptedVerdict(ctx) ? p01ContentBinding(ctx, "db-certification", "db-certification-attestation", att.sha256) : null;
  if (bound && bound !== "bound") return { ...bound, ...base, reasons: bound.reasons };
  const stale = freshness(att.doc.generatedAt, ctx.req.freshness.dbCertificationMaxAgeHours, ctx.now, "db-certification attestation");
  if (stale) return { ...stale, ...base, reasons: stale.reasons };
  return result(STATUS.SATISFIED, { ...base, bound: bound === "bound", schemaRevisions: revisions.map((r) => ({ journal: r.journal, latestMigration: r.latestMigration ?? null, journalSha256: r.journalSha256 ?? null })) });
}

const LEDGER_BLOCKS = Object.freeze({
  staging_evidence: "staging",
  signed_mobile_artifacts: "signedMobile",
  post_image_certification: "postImageCertification",
  no_learner_p0: "learnerDefects",
  a11y_required_combos: "accessibilityMatrix",
  focus_external_requirements: "focus",
  analytics_healthy: "analytics",
});

function ledgerRecordParts(ctx, rec, producer) {
  const d = rec?.doc;
  const parts = [];
  const fail = (status, code, detail) => parts.push(result(status, { reasons: [reason(code, detail)] }));
  if (rec?.loadError) fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, rec.loadError);
  if (d?.schema !== LAUNCH_LEDGER_SCHEMA) fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, `not a ${LAUNCH_LEDGER_SCHEMA} producer record`);
  if (canonicalJson(d?.release ?? null) !== canonicalJson(launchLedgerBinding(ctx.candidate))) fail(STATUS.MISMATCH, REASON.SHA_MISMATCH, "launch ledger candidate/manifest/image/schema binding differs from the frozen release");
  const stale = freshness(d?.observedAt, ctx.req.freshness.journeyEvidenceMaxAgeHours, ctx.now, "launch ledger");
  if (stale) parts.push(stale);
  const pv = rec?.provenance;
  if (pv?.via === "p01-current-source") {
    if (pv.verified !== true || !["build", "staging", "mobile-store-release"].includes(pv.evidenceId) || pv.candidateSha !== ctx.sha || pv.manifestSha256 !== ctx.manifestSha256 || !/^sha256:[0-9a-f]{64}$/.test(String(pv.archiveDigest ?? "")) || !/^[0-9a-f]{64}$/.test(String(pv.artifactSha256 ?? "")) || !Number.isInteger(pv.artifactId) || pv.blockSha256 !== sha256Hex(canonicalJson(d?.[pv.block] ?? null))) fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, "machine-derived ledger block has no current canonical P01 artifact proof");
    return parts;
  }
  if (!producer) {
    fail(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, "no declared launch-ledger producer; an unsigned operator assertion is not evidence");
    return parts;
  }
  parts.push(...runBindingParts(ctx, rec, producer, { observedAt: d?.observedAt, label: "launch ledger", externalCandidate: producer.candidateBinding === "record-and-title" }));
  const run = pv?.run;
  if (!asList(producer.branches).includes(run?.headBranch) || !asList(producer.events).includes(run?.event)) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "launch ledger producer event/ref is not declared");
  if (run?.workflowId !== producer.workflowId) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "launch ledger numeric workflow identity does not match its declared producer");
  if (!run?.headRepository || run.headRepository !== ctx.p01.policy.repository) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "launch ledger producer head repository is unproven or a fork");
  if (!Number.isInteger(run?.attempt) || String(d?.workflowRun?.attempt) !== String(run.attempt) || String(d?.workflowRun?.id) !== String(run?.id) || d?.workflowRun?.path !== run?.path) fail(STATUS.MISMATCH, REASON.RUN_NOT_PRODUCER, "launch ledger is not the producer's current run/attempt/path");
  const content = pv?.content;
  const created = toMs(content?.createdAt);
  if (!content?.archiveDigest || !/^sha256:[0-9a-f]{64}$/.test(content.archiveDigest) || !Number.isFinite(created) || created < toMs(run?.startedAt) - RUN_TIME_TOLERANCE_MS || created > toMs(run?.completedAt) + RUN_TIME_TOLERANCE_MS) fail(STATUS.UNVERIFIABLE, REASON.CONTENT_MISMATCH, "launch ledger artifact lacks an API digest or was not created in the latest attempt");
  return parts;
}

function evalLaunchLedger(ctx, cond) {
  const l = ctx.evidence.launchLedger;
  if (!l || !isObject(l.doc)) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, "external launch ledger is unavailable")] });
  const doc = { ...l.doc };
  for (const [block, rec] of Object.entries(l.records ?? {})) doc[block] = rec.doc?.[block] ?? null;
  const focusRecord = l.records?.focus ?? l;
  const report = evaluateLaunch(doc, ctx.sha, { focusRequirements: focusRecord.doc?.focusRequirements ?? null });
  const parts = [];
  for (const c of report.criteria) {
    if (asList(cond.mobileCriteria).includes(c.id) && scopedComponent(ctx, "mobile")) {
      parts.push(result(STATUS.NOT_APPLICABLE, { reasons: [reason("scoped-out", `${c.id}: mobile is out of this certificate's scope`)] }));
      continue;
    }
    const key = LEDGER_BLOCKS[c.id];
    const rec = l.records?.[key] ?? l;
    if (c.status === "pass") {
      const proof = ledgerRecordParts(ctx, rec, cond.blockProducers?.[key]?.producer ?? cond.producer);
      if (rec.provenance?.via === "p01-current-source" && rec.provenance.block !== key) proof.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "machine proof is for a different ledger block")] }));
      if (!["staging", "signedMobile", "postImageCertification"].includes(key)) {
        if (rec.provenance?.via === "p01-current-source") proof.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "machine proof cannot attest human evidence")] }));
        const b = doc[key];
        if (!nonEmpty(b?.evidenceRef)) proof.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${key}: substantive evidenceRef is required`)] }));
        if (["learnerDefects", "accessibilityMatrix"].includes(key) || (key === "focus" && b?.inclusive !== false)) {
          if (!LOGIN_RE.test(String(b?.reviewer ?? ""))) proof.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${key}: actual human reviewer is required`)] }));
          const reviewed = freshness(b?.reviewedAt, ctx.req.freshness.journeyEvidenceMaxAgeHours, ctx.now, `${key} review`);
          if (reviewed) proof.push(reviewed);
        }
      }
      if (proof.length) { c.status = "fail"; c.reason = proof.flatMap((p) => p.reasons).map((r) => r.detail).join("; "); }
      parts.push(...proof);
      continue;
    }
    const block = doc[key];
    const gitSha = isObject(block) ? block.gitSha ?? null : null;
    if (gitSha === null) parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `${c.id}: ${c.reason}`)] }));
    else if (gitSha !== ctx.sha) parts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.SHA_MISMATCH, `${c.id}: ${c.reason}`)] }));
    else parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${c.id}: ${c.reason}`)] }));
  }
  const base = { sources: [l.source, ...Object.values(l.records ?? {}).map((r) => r.source)], evidenceClass: "producer-artifact", criteria: report.criteria.map((c) => ({ id: c.id, status: c.status, reason: c.reason })), producerRuns: Object.entries(l.records ?? {}).map(([block, r]) => ({ block, runId: r.provenance?.run?.id ?? r.provenance?.runId ?? null, attempt: r.provenance?.run?.attempt ?? null, artifactSha256: r.sha256 ?? null })) };
  if (parts.length === 0) return result(STATUS.SATISFIED, base);
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

function scopedOut(ctx, cond) {
  const verdictNa = asList(acceptedVerdict(ctx)?.scope?.notApplicable).some((n) => n?.component === cond.component);
  if (!cond.component) return null;
  if (scopedComponent(ctx, cond.component)) return result(STATUS.NOT_APPLICABLE, { reasons: [reason("scoped-out", `${cond.component} is out of this certificate's scope (${ctx.scope.constraints.find((c) => c.component === cond.component)?.justification})`)] });
  if (verdictNa) return result(STATUS.RED, { reasons: [reason(REASON.NOT_APPLICABLE_UNJUSTIFIED, `the P01 verdict treats ${cond.component} as not applicable, but this certificate's scope has no constraint for it`)] });
  return null;
}

function evalModelAudit(ctx, cond) {
  const na = scopedOut(ctx, cond);
  if (na) return na;
  const report = ctx.evidence.modelAudit;
  const entry = verdictEvidence(ctx, "model-production-readiness");
  const base = { evidenceClass: "deployed", sources: [] };
  const own = [];
  if (report?.fetchError) {
    base.sources.push(report.source ?? "model-readiness");
    own.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `the audit report the accepted verdict judged could not be read: ${report.fetchError}`)] }));
  }
  if (report && isObject(report.doc)) {
    base.sources.push(report.source);
    const d = report.doc;
    if (d.kind !== AUDIT_REPORT_KIND) own.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `not a ${AUDIT_REPORT_KIND} report (kind ${d.kind})`)] }));
    else {
      if (d.environment !== ctx.req.targetEnvironment) own.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.ENVIRONMENT_MISMATCH, `the audit observed ${d.environment}, not ${ctx.req.targetEnvironment}`)] }));
      const verdict = evaluateAudit(d, { now: toMs(d.observedAt) || ctx.now });
      if (verdict.decision !== "GO") own.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `audit ${verdict.decision}: ${verdict.blockers.slice(0, 10).join(", ")}`)] }));
      if (d.verdict?.decision && d.verdict.decision !== verdict.decision) own.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `the report claims ${d.verdict.decision}; its own observations evaluate to ${verdict.decision}`)] }));
      const img = ctx.candidate.manifest?.doc?.images?.["model-serving-svc"];
      if (img && DIGEST_RE.test(String(img.digest ?? ""))) {
        const want = `${img.repository}@${img.digest}`;
        const served = asList(d.deployment?.images).filter((ref) => String(ref).startsWith(`${img.repository}@`));
        if (served.length === 0 || served.some((ref) => ref !== want)) own.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.IMAGE_MISMATCH, `audit observed ${served.join(", ") || "no model-serving container"}, the manifest pins ${want}`)] }));
      }
      const stale = freshness(d.observedAt, ctx.req.freshness.modelAuditMaxAgeHours, ctx.now, "model readiness audit");
      if (stale) own.push(stale);
      if (acceptedVerdict(ctx)) {
        const bound = p01ContentBinding(ctx, "model-production-readiness", entry?.artifacts?.[0]?.name ?? "", report.sha256);
        if (bound && bound !== "bound") own.push(bound);
      }
    }
    base.observedAt = d.observedAt ?? null;
    base.modelIdentity = { servedImages: asList(d.deployment?.images), pools: asList(d.endpoints?.servingGate?.pools).map((pl) => ({ modelId: pl?.modelId ?? null, artifactDigest: pl?.artifactDigest ?? null, identityKind: pl?.identityKind ?? null })) };
  }
  if (acceptedVerdict(ctx)) {
    if (!entry) own.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_MISSING, "the accepted post-rollout verdict carries no model-production-readiness evidence")] }));
    else if (entry.status === "PASS") {
      base.observedAt = base.observedAt ?? entry.completedAt ?? null;
      base.sources.push(`P01 post-rollout verdict evidence model-production-readiness (run ${entry.runId})`);
      // The freshness bound holds on every path — the verdict's own record of
      // the audit run is as old as that run.
      const stale = freshness(entry.completedAt, ctx.req.freshness.modelAuditMaxAgeHours, ctx.now, "model readiness audit (P01 evidence)");
      if (stale) own.push(stale);
      // The accepted report itself must be read: its observations (served
      // digest, pools) bind the model identity the serving gate is checked
      // against. A fetch that failed is never replaced by the weaker record.
      if (!report || !isObject(report.doc)) {
        if (!report?.fetchError) own.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `the audit report the accepted verdict judged (run ${entry.runId}) was not read — its observations cannot be bound to the candidate`)] }));
      } else own.push(result(STATUS.SATISFIED, {}));
    } else own.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `P01 model-production-readiness is ${entry.status}`)] }));
  } else if (!report || report.fetchError || own.length === 0) return { ...verdictUnavailable(ctx, "production model readiness audit"), ...base };
  const w = worst(own);
  return { ...w, ...base, reasons: own.flatMap((r) => r.reasons) };
}

function evalServingGate(ctx, cond) {
  const na = scopedOut(ctx, cond);
  if (na) return na;
  const g = ctx.evidence.servingGate;
  if (!g || !isObject(g.doc)) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, "no post-rollout serving-gate evidence (synthetic canary through the deployed route)")] });
  const d = g.doc;
  const base = { sources: [g.source], observedAt: d.observedAt ?? null, evidenceClass: "deployed" };
  if (d.kind !== SERVING_GATE_EVIDENCE_KIND) return result(STATUS.RED, { ...base, reasons: [reason(REASON.EVIDENCE_RED, `not a ${SERVING_GATE_EVIDENCE_KIND} document`)] });
  const parts = [];
  const push = (status, code, detail, opts = {}) => parts.push(result(status, { ...opts, reasons: [reason(code, detail)] }));
  if (d.decision === "BLOCKED_REAL_ENV") push(STATUS.MISSING, REASON.EVIDENCE_MISSING, `serving gate BLOCKED_REAL_ENV: ${asList(d.reasonCodes).slice(0, 8).join(", ")}`, { realEnv: true });
  else if (d.decision !== "GO") push(STATUS.RED, REASON.EVIDENCE_RED, `serving gate ${d.decision}: ${asList(d.reasonCodes).slice(0, 8).join(", ")}`);
  // Coverage: every pool the release requires was gated AND sent a canary
  // transaction whose receipt pins the gated artifact. A GO over no pools, or
  // over other pools, proves nothing about this release.
  const required = asList(cond.requiredPools);
  if (asList(d.pools).length === 0) push(STATUS.RED, REASON.EVIDENCE_RED, "the serving gate evidence covers no pools");
  // Model identity: the canary's pools must be the ones the audit saw served.
  const auditPools = ctx.results.get("model.production-readiness-audit")?.modelIdentity?.pools ?? [];
  for (const id of required) {
    const pl = asList(d.pools).find((x) => x?.modelId === id);
    const tx = asList(d.transactions).find((x) => x?.modelId === id);
    if (!asList(d.requiredPools).includes(id)) push(STATUS.RED, REASON.EVIDENCE_RED, `the gate was not run for required pool ${id} (requiredPools ${JSON.stringify(asList(d.requiredPools))})`);
    if (!pl) {
      push(STATUS.RED, REASON.EVIDENCE_RED, `required pool ${id} is not in the gate's pools`);
      continue;
    }
    if (!DIGEST_RE.test(String(pl.artifactDigest ?? ""))) push(STATUS.RED, REASON.EVIDENCE_RED, `${id}: the gate pinned no artifact digest`);
    if (pl.decision !== "PASS" || pl.runtimeIdentity !== "accepted") push(STATUS.RED, REASON.EVIDENCE_RED, `${id}: pool ${pl.decision ?? "?"}, runtime identity ${pl.runtimeIdentity ?? "?"}`);
    if (!tx) push(STATUS.RED, REASON.EVIDENCE_RED, `${id}: no canary transaction was sent`);
    else if (tx.httpStatus !== 200 || tx.artifactDigest !== pl.artifactDigest || tx.runtimeArtifactDigest !== pl.artifactDigest) push(STATUS.MISMATCH, REASON.MODEL_MISMATCH, `${id}: the canary receipt (HTTP ${tx.httpStatus ?? "?"}, ${tx.artifactDigest ?? "?"} / runtime ${tx.runtimeArtifactDigest ?? "?"}) does not pin the gated artifact ${pl.artifactDigest ?? "?"}`);
    const seen = auditPools.find((x) => x.modelId === id);
    if (!seen?.artifactDigest) push(STATUS.UNVERIFIABLE, REASON.EVIDENCE_UNVERIFIABLE, `${id}: the production audit's observed artifact for this pool is unknown (no audit report was read, or it names none) — the canary cannot be bound to the audited model`);
    else if (DIGEST_RE.test(String(pl.artifactDigest ?? "")) && seen.artifactDigest !== pl.artifactDigest) push(STATUS.MISMATCH, REASON.MODEL_MISMATCH, `${id}: the canary ran ${pl.artifactDigest}, the audit observed ${seen.artifactDigest}`);
  }
  // Provenance: the gate document counts only as the output of its producing
  // workflow run (the candidate's commit, this repository, the run's own
  // artifact). No workflow produces it today, so an operator-committed file
  // is never more than unverifiable.
  if (!isObject(cond.producer)) push(STATUS.UNVERIFIABLE, REASON.PRODUCER_MISSING, `no workflow produces the serving-gate evidence (${cond.producerGap ?? "no producer declared"}) — an operator-supplied document cannot be bound to production, the candidate or a run`);
  else parts.push(...runBindingParts(ctx, g, cond.producer, { observedAt: d.observedAt, label: g.source ?? "serving-gate evidence" }));
  const rollout = verdictEvidence(ctx, "production-rollout");
  const rolledOut = toMs(rollout?.completedAt);
  if (Number.isFinite(rolledOut) && toMs(d.observedAt) < rolledOut) push(STATUS.STALE, REASON.EVIDENCE_STALE, `the serving gate observed ${d.observedAt}, before this rollout finished (${rollout.completedAt})`);
  const stale = freshness(d.observedAt, ctx.req.freshness.servingGateMaxAgeHours, ctx.now, "serving gate");
  if (stale) parts.push(stale);
  if (parts.length === 0) return result(STATUS.SATISFIED, { ...base, pools: asList(d.pools).map((pl) => ({ modelId: pl?.modelId ?? null, artifactDigest: pl?.artifactDigest ?? null, stage: pl?.stage ?? null })) });
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

const FOUR_RESULTS = Object.freeze(["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"]);

function evalModelTruth(ctx, cond) {
  const na = scopedOut(ctx, cond);
  if (na) return na;
  const t = ctx.candidate.modelTruth;
  if (!t || !isObject(t.doc)) return result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_MISSING, "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json is unavailable at the candidate")] });
  const block = t.doc.runpodExecutionPathStatus;
  const base = { sources: [t.source], evidenceClass: "record", fourResults: {} };
  const parts = [];
  for (const key of FOUR_RESULTS) {
    const r = block?.[key];
    const status = r?.status ?? "UNKNOWN";
    base.fourResults[key] = { status, evidenceAsOf: r?.evidenceAsOf ?? null };
    const open = asList(r?.gates).filter((g) => g?.status !== "PASS").map((g) => `${g?.status}: ${String(g?.gate ?? "").slice(0, 90)}`);
    if (status === "PASS" || (status === "NOT_APPLICABLE" && key === "realTrainingProven")) continue;
    if (status === "BLOCKED_REAL_ENV") parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `${key} BLOCKED_REAL_ENV (${r?.evidenceAsOf ?? "?"}): ${open.slice(0, 3).join("; ")}`)] }));
    else if (status === "HOLD" || status === "FAIL") parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${key} ${status} (${r?.evidenceAsOf ?? "?"}): ${open.slice(0, 3).join("; ")}`)] }));
    else parts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${key} status ${status}`)] }));
  }
  if (parts.length === 0) return result(STATUS.SATISFIED, base);
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

function evalPublicClaims(ctx) {
  const c = ctx.evidence.publicClaims;
  if (!c || !isObject(c.findings)) return result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_MISSING, "the public-claims audit was not run against the candidate's copy")] });
  const base = { sources: [c.source], evidenceClass: "static-audit", observedAt: c.observedAt ?? null };
  if (c.sha && c.sha !== ctx.sha) return result(STATUS.MISMATCH, { ...base, reasons: [reason(REASON.SHA_MISMATCH, `the audit scanned ${c.sha}, not the candidate`)] });
  if (!c.sha) return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "the audited tree's commit is unknown")] });
  // Only a release-mode run judges advertised claims against qualification; a per-change run lists them.
  if (c.findings.mode !== "release") return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `the audit ran in ${c.findings.mode ?? "an unknown"} mode, not release mode (check-public-claims.mjs --release): advertised claims resting on unqualified slices were not judged`)] });
  const s = c.findings.summary ?? {};
  const blocking = (s.p0 ?? 0) + (s.p1 ?? 0);
  if (!Number.isInteger(s.p0) || !Number.isInteger(s.p1)) return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "the audit report carries no P0/P1 summary")] });
  if (blocking > 0) {
    const top = asList(c.findings.findings).filter((f) => f.severity === "P0" || f.severity === "P1").slice(0, 8).map((f) => `${f.severity} ${f.file}:${f.line} ${f.message}`);
    return result(STATUS.RED, { ...base, reasons: [reason(REASON.EVIDENCE_RED, `${s.p0} P0 / ${s.p1} P1 public-claims findings`), ...top.map((t) => reason(REASON.EVIDENCE_RED, t))] });
  }
  return result(STATUS.SATISFIED, base);
}

function evalRestore(ctx, cond) {
  const waived = asList(acceptedVerdict(ctx)?.scope?.waivers).find((w) => w?.gate === "restore-drill");
  if (waived) return result(STATUS.WAIVED, { reasons: [reason(REASON.EVIDENCE_WAIVED, `the promotion waived the restore drill (${waived.justification ?? "no justification"}) — a waiver is never a disaster-recovery drill`)] });
  const r = ctx.evidence.restore;
  if (!r || !r.receiptBytes) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, "no restore-drill receipt from the production cluster (backup-restore-receipt ConfigMap)")] });
  const accepted = [ctx.candidate.manifest?.doc?.opsImages?.["backup-dr"]?.digest, r.liveImageDigest].filter((d) => DIGEST_RE.test(String(d ?? "")));
  const v = verifyRestoreReceipt({
    receiptBytes: r.receiptBytes,
    sha256Sidecar: r.sha256Sidecar ?? null,
    hmacSidecar: r.hmacSidecar ?? null,
    hmacKey: r.hmacKey ?? null,
    requireSignature: false,
    acceptedImageDigests: accepted,
    expectedStanza: cond.stanza,
    expectedRecoveryDb: cond.recoveryDb,
    requiredTables: cond.requiredTables,
    maxAgeHours: ctx.req.freshness.restoreReceiptMaxAgeHours,
    maxRecoveryLagHours: ctx.req.freshness.restoreRecoveryLagHours,
    now: ctx.now,
  });
  const rc = v.receipt ?? {};
  const base = {
    sources: [r.source],
    observedAt: rc.generatedAt ?? null,
    evidenceClass: "real",
    measurements: rc.measured
      ? {
          drillId: rc.drillId ?? null,
          restoreSource: rc.restoreSource ?? null,
          target: rc.requestedTarget?.type ?? null,
          rtoSeconds: rc.measured.rtoSeconds ?? null,
          recoveryLagSeconds: rc.measured.recoveryLagSeconds ?? null,
          restoreSeconds: rc.measured.restoreSeconds ?? null,
          backupLabel: rc.backup?.label ?? null,
          recoveredLsn: rc.recovered?.lsn ?? null,
          isolation: rc.credentials ? { sourceConnectionCredentialsPresent: rc.credentials.sourceConnectionCredentialsPresent, repositoryAccess: rc.credentials.repositoryAccess ?? null } : null,
          imageDigest: rc.image?.digest ?? null,
        }
      : null,
  };
  if (!v.ok) {
    const stale = v.errors.some((e) => /STALE|in the future/.test(e));
    const image = v.errors.some((e) => /image digest|image\.digest|accepted image digest/.test(e));
    const status = image ? STATUS.MISMATCH : stale && v.errors.every((e) => /STALE|in the future/.test(e)) ? STATUS.STALE : STATUS.RED;
    return result(status, { ...base, reasons: v.errors.map((e) => reason(image && /image/.test(e) ? REASON.IMAGE_MISMATCH : stale && /STALE|future/.test(e) ? REASON.EVIDENCE_STALE : REASON.EVIDENCE_RED, e)) });
  }
  if (!asList(cond.realRestoreSources).includes(rc.restoreSource)) {
    return result(STATUS.REHEARSAL, { ...base, reasons: [reason(REASON.EVIDENCE_REHEARSAL, `restoreSource ${rc.restoreSource ?? "unknown"} is a rehearsal source — only ${asList(cond.realRestoreSources).join(", ")} restores the production stanza`)] });
  }
  if (!r.hmacKey) {
    const gate = r.gateJob;
    if (!(isObject(gate) && gate.conclusion === "success" && gate.job === "verify-restore-drill" && String(gate.runId ?? "") === String(acceptedVerdict(ctx)?.evaluator?.runId ?? "?"))) {
      return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, "the receipt's HMAC was not verified here (no key) and no successful verify-restore-drill job of the certified deploy-production run vouches for it")] });
    }
    base.signature = `verified by ${gate.job} of deploy-production run ${gate.runId} (the C08 gate, production key)`;
  } else base.signature = "HMAC verified with the configured key";
  return result(STATUS.SATISFIED, base);
}

const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
/** An absent measurement: unknown, or an empty list (an exercise of no runbook, no approval). */
const measurementAbsent = (v) => v === undefined || v === null || (Array.isArray(v) && v.length === 0);

/**
 * The game day's approvals, as the producing run's own record states them
 * ({dispatchedBy, gates: [{gate, reviewer, reviewerType, ...}]}): each required
 * gate approved by exactly one PERSON (GitHub user type "User") who is not the
 * one who dispatched the run. Returns the problems (empty = every gate
 * approved by someone else).
 */
function approvalProblems(approvals, gates) {
  if (!isObject(approvals) || !Array.isArray(approvals.gates)) return ["the record carries no {dispatchedBy, gates} approvals"];
  const out = [];
  const dispatcher = LOGIN_RE.test(String(approvals.dispatchedBy ?? "")) ? approvals.dispatchedBy.toLowerCase() : null;
  if (!dispatcher) out.push("the record does not name who dispatched the exercise");
  for (const gate of gates) {
    const a = approvals.gates.filter((g) => isObject(g) && g.gate === gate);
    if (a.length !== 1) {
      out.push(`gate ${gate}: ${a.length} approvals recorded — exactly one person must approve it`);
      continue;
    }
    const g = a[0];
    if (!LOGIN_RE.test(String(g.reviewer ?? "")) || g.reviewerType !== "User") out.push(`gate ${gate} was not approved by a person (${g.reviewerType ?? "unknown reviewer"})`);
    else if (dispatcher && g.reviewer.toLowerCase() === dispatcher) out.push(`gate ${gate} was approved by ${g.reviewer}, who dispatched the exercise (self-review)`);
  }
  return out;
}

function evalOpsDrill(ctx, cond) {
  const na = scopedOut(ctx, cond);
  if (na) return na;
  const parts = [];
  const base = { sources: [], evidenceClass: "real", runbooks: asList(cond.runbooks) };
  // Prepared-but-not-executed packages are never evidence.
  for (const pk of asList(cond.preparedPackages)) {
    const doc = ctx.evidence.preparedPackages?.[pk];
    base.sources.push(pk);
    if (!isObject(doc)) parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `${pk} is unavailable`)] }));
    else if (doc.executed !== true) parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.PREPARED_NOT_EXECUTED, `${pk}: ${doc.status ?? "not executed"} — a prepared drill is not a drill`)] }));
  }
  const records = asList(ctx.evidence.opsDrills).filter((d) => d?.doc?.drillKind === cond.drillKind);
  const producer = isObject(cond.producer) ? cond.producer : null;
  if (!producer) {
    // No workflow performs this drill: no record can be bound to a run that
    // did it, so none is evidence — however it is filled in.
    for (const rec of records) base.sources.push(rec.source);
    parts.push(result(STATUS.MISSING, { reasons: [reason(REASON.PRODUCER_MISSING, `no workflow performs the ${cond.drillKind} drill (${cond.producerGap ?? "no producer declared"})${records.length ? `; ${records.length} operator record(s) ignored — a record without its producing run is not evidence` : ""}`)] }));
  } else if (records.length === 0) {
    parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `no ${cond.drillKind} drill record (${OPS_DRILL_SCHEMA}) naming a ${producer.workflowPath} run for the candidate`)] }));
  } else {
    const judged = records.map((rec) => {
      const d = rec.doc;
      base.sources.push(rec.source);
      const own = [];
      const bad = (status, code, detail) => own.push(result(status, { reasons: [reason(code, `${rec.source}: ${detail}`)] }));
      if (d.schema !== OPS_DRILL_SCHEMA) return result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${rec.source}: not a ${OPS_DRILL_SCHEMA} record`)] });
      if (d.evidenceClass !== "real") return result(STATUS.REHEARSAL, { reasons: [reason(REASON.EVIDENCE_REHEARSAL, `${rec.source}: evidenceClass ${d.evidenceClass} — a rehearsal is not a real controlled drill`)] });
      if (d.candidateSha !== ctx.sha) bad(STATUS.MISMATCH, REASON.SHA_MISMATCH, `drill ran for ${d.candidateSha}`);
      if (!HEX64_RE.test(String(d.manifestSha256 ?? ""))) bad(STATUS.RED, REASON.MANIFEST_INVALID, "manifestSha256 is required — the drill names the release manifest it ran");
      else if (ctx.manifestSha256 && d.manifestSha256 !== ctx.manifestSha256) bad(STATUS.MISMATCH, REASON.MANIFEST_MISMATCH, `drill ran manifest ${d.manifestSha256}`);
      if (d.workflowRun?.path !== undefined && d.workflowRun.path !== producer.workflowPath) bad(STATUS.RED, REASON.RUN_NOT_PRODUCER, `the drill must name its ${producer.workflowPath} run (names ${d.workflowRun.path})`);
      const run = rec.provenance?.run ?? null;
      // Environment from the run's own inputs (its title), never from the record alone.
      const envFromRun = nonEmpty(producer.environmentFrom) && run ? new RegExp(producer.environmentFrom).exec(String(run.displayTitle ?? ""))?.[1] ?? null : null;
      const environment = envFromRun ?? d.environment;
      if (!["staging", "production"].includes(environment)) return result(STATUS.REHEARSAL, { reasons: [reason(REASON.EVIDENCE_REHEARSAL, `${rec.source}: environment ${environment} is not a real environment`)] });
      if (envFromRun && d.environment !== envFromRun) bad(STATUS.MISMATCH, REASON.ENVIRONMENT_MISMATCH, `the record says ${d.environment}, run ${run.id} ran ${envFromRun}`);
      const executedAt = d.executedAt ?? null;
      own.push(...runBindingParts(ctx, rec, producer, { observedAt: executedAt, label: rec.source }));
      if (d.outcome !== "passed") bad(STATUS.RED, REASON.EVIDENCE_RED, `outcome ${d.outcome}`);
      // Measurements come from the run (job timings / conclusions), never from the record.
      const measurements = {};
      for (const [k, spec] of Object.entries(producer.measure ?? {})) measurements[k] = run ? deriveMeasurement(run, spec, rec, producer) : null;
      const missing = asList(cond.requiredMeasurements).filter((m) => measurementAbsent(measurements[m]));
      if (missing.length && run) bad(STATUS.RED, REASON.EVIDENCE_RED, `measurements not derivable from run ${run.id}: ${missing.join(", ")}`);
      // A human exercise counts only with a person's approval of each gate (never the dispatcher's own).
      if (asList(cond.requiredApprovalGates).length && run && !measurementAbsent(measurements.approvals)) {
        for (const problem of approvalProblems(measurements.approvals, asList(cond.requiredApprovalGates))) bad(STATUS.RED, REASON.HUMAN_APPROVAL_MISSING, problem);
      }
      const stale = freshness(executedAt, ctx.req.freshness.opsDrillMaxAgeHours, ctx.now, rec.source);
      if (stale) own.push(stale);
      if (own.length) {
        const w = worst(own);
        return { ...w, reasons: own.flatMap((x) => x.reasons) };
      }
      return result(STATUS.SATISFIED, { observedAt: executedAt, measurements: { ...measurements, environment, run: `${run.path} run ${run.id}` } });
    });
    // Any satisfied, verified real drill counts; a bad record never hides behind a good one.
    const bad = judged.filter((j) => j.outcomeClass === OUTCOME_CLASS.HOLD);
    const goods = judged.filter((j) => j.status === STATUS.SATISFIED);
    const good = goods[0];
    if (bad.length) parts.push(...bad);
    else if (good && cond.requireRunbookCoverage === true) {
      // One game day exercises ONE runbook: the condition is met only when the
      // satisfied records together cover every listed runbook.
      const exercised = new Set(goods.flatMap((g) => (Array.isArray(g.measurements?.runbooksExercised) ? g.measurements.runbooksExercised : [])));
      const listed = asList(cond.runbooks);
      const notYet = listed.filter((rb) => !exercised.has(rb));
      base.observedAt = goods.map((g) => g.observedAt).sort()[0];
      base.measurements = { runbooksExercised: listed.filter((rb) => exercised.has(rb)), runbooksNotExercised: notYet, exercises: goods.map((g) => g.measurements) };
      if (notYet.length) parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.RUNBOOKS_NOT_EXERCISED, `${notYet.length} of ${listed.length} listed runbooks have no passed, fresh exercise of the candidate: ${notYet.join(", ")}`)] }));
    } else if (good) {
      base.observedAt = good.observedAt;
      base.measurements = good.measurements;
    } else parts.push(...judged);
  }
  if (parts.length === 0) return result(STATUS.SATISFIED, base);
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

// ---------------------------------------------------------------------------
// journeys
// ---------------------------------------------------------------------------

function itemP01Evidence(ctx, it) {
  if (!acceptedVerdict(ctx)) return verdictUnavailable(ctx, `P01 evidence ${it.evidenceId}`);
  const e = verdictEvidence(ctx, it.evidenceId);
  const base = { evidenceClass: it.class, sources: [`P01 post-rollout verdict evidence ${it.evidenceId}${e?.runId ? ` (run ${e.runId})` : ""}`], observedAt: e?.completedAt ?? null };
  if (!e) return result(STATUS.RED, { ...base, reasons: [reason(REASON.EVIDENCE_MISSING, `the accepted post-rollout verdict carries no ${it.evidenceId} evidence`)] });
  if (e.status === "NOT_APPLICABLE") return result(STATUS.NOT_APPLICABLE, { ...base, component: e.component ?? null, reasons: [reason("p01-not-applicable", `${it.evidenceId}: ${e.justification ?? "not applicable"}`)] });
  if (e.status !== "PASS") return result(STATUS.RED, { ...base, reasons: [reason(REASON.EVIDENCE_RED, `${it.evidenceId} is ${e.status} in the post-rollout verdict`)] });
  return result(STATUS.SATISFIED, base);
}

function itemDbSuites(ctx, it) {
  const db = ctx.results.get("db.real-postgres-certification");
  const att = ctx.evidence.dbAttestation?.doc;
  const base = { evidenceClass: "ci-real-db", sources: [`P07 attestation ${it.service}`], observedAt: att?.generatedAt ?? null };
  if (!db || db.status === STATUS.MISSING) return result(STATUS.MISSING, { ...base, reasons: [reason(REASON.EVIDENCE_MISSING, `no P07 attestation proves ${it.service} ${asList(it.suites).length} suite(s)`)] });
  if (db.status !== STATUS.SATISFIED) return result(STATUS.UNVERIFIABLE, { ...base, reasons: [reason(REASON.DEPENDS_ON, `the P07 attestation is ${db.status}`)] });
  const svc = asList(att?.services).find((s) => s?.service === it.service);
  if (!svc) return result(STATUS.RED, { ...base, reasons: [reason(REASON.EVIDENCE_MISSING, `the attestation has no ${it.service} leg`)] });
  const parts = [];
  for (const file of asList(it.suites)) {
    const s = asList(svc.suites).find((x) => x?.file === file);
    const c = s?.counts ?? {};
    if (!s) parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_NOT_EXECUTED, `${it.service} ${file} is absent from the attestation`)] }));
    else if ((c.skipped ?? 0) > 0 || (c.todo ?? 0) > 0) parts.push(result(STATUS.SKIPPED, { reasons: [reason(REASON.EVIDENCE_SKIPPED, `${it.service} ${file}: ${c.skipped} skipped, ${c.todo ?? 0} todo`)] }));
    else if (s.verdict !== "PASS" || (c.failed ?? 0) > 0 || !((c.executed ?? 0) > 0)) parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${it.service} ${file}: verdict ${s.verdict}, executed ${c.executed ?? 0}, failed ${c.failed ?? 0}`)] }));
  }
  if (parts.length === 0) return result(STATUS.SATISFIED, base);
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

function executionRecords(ctx, source) {
  return asList(ctx.evidence.journeyExecutions).filter((r) => (r?.fetchError && r.fetchSource === source) || (r?.doc?.schema === EXECUTION_SCHEMA && r.doc.source === source));
}

/**
 * Judge the execution reports of one source for a check's files. Reports of a
 * P01 lane (staging, API/UI E2E) count only as read from the run the accepted
 * verdict names; every other source only as the artifact of its declared
 * producer run, bound to the candidate (runBindingParts). Returns the result
 * plus the two-tenant directions whose named test cases executed and passed.
 */
function judgeExecution(ctx, it, source, files, { realEnv, cls, p01EvidenceId, producer = null, producerGap = null }) {
  const recs = executionRecords(ctx, source);
  const base = { evidenceClass: cls, sources: recs.map((r) => r.source ?? source) };
  const parts = [];
  if (!p01EvidenceId && !producer) {
    return result(STATUS.MISSING, { ...base, reasons: [reason(REASON.PRODUCER_MISSING, `no workflow produces the ${source} execution report (${producerGap ?? "no producer declared"})${recs.length ? `; ${recs.length} operator report(s) ignored — a report without its producing run is not evidence` : ""}`)] });
  }
  for (const r of recs.filter((x) => x.fetchError)) parts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `the ${source} report of the run the accepted verdict judged could not be read: ${r.fetchError}`)] }));
  const docs = recs.filter((x) => !x.fetchError);
  if (docs.length === 0 && parts.length === 0) return result(STATUS.MISSING, { ...base, realEnv, reasons: [reason(REASON.EVIDENCE_MISSING, `no ${source} execution report for the candidate`)] });
  const forCandidate = docs.filter((r) => r.doc.sha === ctx.sha);
  for (const r of docs.filter((x) => x.doc.sha !== ctx.sha)) parts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.SHA_MISMATCH, `${r.source} executed ${r.doc.sha ?? "an unknown commit"}, not the candidate`)] }));
  if (p01EvidenceId) {
    // A P01 lane's report counts only as read from the run the accepted verdict names.
    for (const r of forCandidate) {
      if (r.provenance?.verified !== true || r.provenance?.via !== "p01-accepted-run") parts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${r.source}: not read from the ${p01EvidenceId} run the P01 verdict accepted (${r.provenance?.detail ?? "no provenance"})`)] }));
    }
    if (acceptedVerdict(ctx)) {
      const e = verdictEvidence(ctx, p01EvidenceId);
      for (const r of forCandidate) {
        const runId = String(r.provenance?.runId ?? r.doc.runId ?? "");
        if (e?.runId && (runId !== String(e.runId) || String(r.doc.runId ?? "") !== String(e.runId))) parts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.RUN_MISMATCH, `${r.source} comes from run ${r.doc.runId ?? "?"}, the P01 verdict accepted ${p01EvidenceId} run ${e.runId}`)] }));
      }
    }
  } else {
    for (const r of forCandidate) parts.push(...runBindingParts(ctx, r, producer, { observedAt: r.doc.observedAt, label: r.source }));
  }
  let newest = null;
  for (const f of files) {
    const agg = { passed: 0, failed: 0, skipped: 0 };
    for (const r of forCandidate) {
      const s = r.doc.specs?.[f];
      if (!s) continue;
      agg.passed += s.passed ?? 0;
      agg.failed += s.failed ?? 0;
      agg.skipped += s.skipped ?? 0;
      if (!newest || toMs(r.doc.observedAt) > toMs(newest)) newest = r.doc.observedAt;
    }
    if (agg.failed > 0) parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${f}: ${agg.failed} failed`)] }));
    else if (agg.skipped > 0) parts.push(result(STATUS.SKIPPED, { reasons: [reason(REASON.EVIDENCE_SKIPPED, `${f}: ${agg.skipped} skipped — every required case must execute`)] }));
    else if (agg.passed === 0) parts.push(result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_NOT_EXECUTED, `${f} did not execute in ${source}`)] }));
  }
  if (newest) {
    const stale = freshness(newest, ctx.req.freshness.journeyEvidenceMaxAgeHours, ctx.now, source);
    if (stale) parts.push(stale);
  }
  // Two-tenant cases: a direction is proven only by its named test having
  // executed and passed in every report of the candidate that ran it.
  const provenDirections = [];
  for (const tc of asList(it.twoTenantCases)) {
    if (!nonEmpty(tc?.spec) || !nonEmpty(tc?.title)) continue;
    const statuses = forCandidate.map((r) => r.doc.cases?.[tc.spec]?.[tc.title]).filter((x) => x !== undefined);
    if (statuses.length && statuses.every((x) => x === "passed")) provenDirections.push(tc.direction);
  }
  if (parts.length === 0) return result(STATUS.SATISFIED, { ...base, observedAt: newest, provenDirections });
  const w = worst(parts);
  return { ...w, ...base, observedAt: newest, reasons: parts.flatMap((p) => p.reasons), provenDirections: [] };
}

function itemPlaywright(ctx, it) {
  const src = EXECUTION_SOURCES[it.source];
  return judgeExecution(ctx, it, it.source, asList(it.specs), { realEnv: src?.realEnv ?? true, cls: it.class, p01EvidenceId: src?.p01EvidenceId ?? null });
}

function itemExecutionRecord(ctx, it) {
  return judgeExecution(ctx, it, it.source, asList(it.suites), { realEnv: it.requiresRealEnvironment !== false, cls: it.class, p01EvidenceId: null, producer: isObject(it.producer) ? it.producer : null, producerGap: it.producerGap ?? null });
}

function itemDeviceFlows(ctx, it) {
  if (scopedComponent(ctx, "mobile")) return result(STATUS.NOT_APPLICABLE, { evidenceClass: "deployed-device", component: "mobile", reasons: [reason("scoped-out", "mobile is out of this certificate's scope")] });
  const parts = [];
  const base = { evidenceClass: "deployed-device", sources: [] };
  let newest = null;
  for (const platform of asList(it.platforms)) {
    const failed = asList(ctx.evidence.deviceCertifications).filter((c) => c?.fetchError && c.platform === platform);
    for (const c of failed) parts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${platform}: the device certification the accepted verdict judged could not be read: ${c.fetchError}`)] }));
    const certs = asList(ctx.evidence.deviceCertifications).filter((c) => c?.doc?.platform === platform);
    if (certs.length === 0 && failed.length) continue;
    if (certs.length === 0) {
      parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `no ${platform} device certification (e2e-certification-${platform}) for the candidate`)] }));
      continue;
    }
    for (const c of certs) {
      base.sources.push(c.source);
      const problems = verifyE2eCertification(c.doc, { sha: ctx.sha });
      if (problems.some((p) => /^sha mismatch/.test(p))) {
        parts.push(result(STATUS.MISMATCH, { reasons: problems.map((p) => reason(REASON.SHA_MISMATCH, `${platform}: ${p}`)) }));
        continue;
      }
      if (acceptedVerdict(ctx)) {
        const bound = p01ContentBinding(ctx, "mobile-device-certification", `e2e-certification-${platform}`, c.sha256);
        if (bound && bound !== "bound") parts.push(bound);
      }
      for (const f of asList(it.flows)) {
        const rec = asList(c.doc.flows).find((x) => stem(x?.flow) === stem(f));
        if (!rec) parts.push(result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_NOT_EXECUTED, `${platform}: ${f} is not in the certified plan`)] }));
        else if (rec.status === "not-executed" || rec.status === "missing") parts.push(result(STATUS.SKIPPED, { reasons: [reason(REASON.EVIDENCE_SKIPPED, `${platform}: ${f} ${rec.status}`)] }));
        else if (rec.status !== "passed") parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${platform}: ${f} ${rec.status}${rec.classification ? ` (${rec.classification})` : ""}`)] }));
        else if (it.requireLedgerCheck && rec.ledgerCheck !== "passed") parts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${platform}: ${f} passed on the device but its server ledger check is ${rec.ledgerCheck ?? "missing"}`)] }));
      }
      if (problems.length && !parts.some((p) => p.status === STATUS.RED)) parts.push(result(STATUS.RED, { reasons: problems.map((p) => reason(REASON.EVIDENCE_RED, `${platform}: ${p}`)) }));
      const at = c.doc.generatedAt ?? c.doc.finishedAt ?? null;
      if (at && (!newest || toMs(at) > toMs(newest))) newest = at;
    }
  }
  if (newest) {
    const stale = freshness(newest, ctx.req.freshness.journeyEvidenceMaxAgeHours, ctx.now, "device certification");
    if (stale) parts.push(stale);
  }
  // Every flow passed on every platform: each two-tenant flow case is proven.
  if (parts.length === 0) return result(STATUS.SATISFIED, { ...base, observedAt: newest, provenDirections: asList(it.twoTenantCases).filter((tc) => nonEmpty(tc?.flow)).map((tc) => tc.direction) });
  const w = worst(parts);
  return { ...w, ...base, observedAt: newest, reasons: parts.flatMap((p) => p.reasons) };
}

function evalItem(ctx, it) {
  switch (it.kind) {
    case "p01-evidence":
      return itemP01Evidence(ctx, it);
    case "db-suites":
      return itemDbSuites(ctx, it);
    case "playwright-specs":
      return itemPlaywright(ctx, it);
    case "execution-record":
      return itemExecutionRecord(ctx, it);
    case "device-flows":
      return itemDeviceFlows(ctx, it);
    case "producer-gap":
      return result(STATUS.MISSING, { reasons: [reason(REASON.PRODUCER_MISSING, it.what)] });
    case "condition-ref": {
      const c = ctx.results.get(it.condition);
      if (c?.status === STATUS.SATISFIED) return result(STATUS.SATISFIED, { evidenceClass: c.evidenceClass, sources: [`condition ${it.condition}`], observedAt: c.observedAt ?? null });
      return { ...result(c?.status ?? STATUS.MISSING, { reasons: [reason(REASON.DEPENDS_ON, `${it.condition} is ${c?.status ?? "not evaluated"}`)] }), outcomeClass: c?.outcomeClass ?? OUTCOME_CLASS.HOLD };
    }
    default:
      return result(STATUS.RED, { reasons: [reason(REASON.REQUIREMENTS_INVALID, `unknown evidence kind ${it.kind}`)] });
  }
}

function evalJourney(ctx, j) {
  const realClasses = new Set(asList(ctx.req.realServiceClasses));
  const checks = [];
  for (const c of asList(j.checks)) {
    const checkId = `${j.id}/${c.id}`;
    if (c.scopeable && scopedCheck(ctx, checkId)) {
      checks.push({ id: c.id, what: c.what, ...result(STATUS.NOT_APPLICABLE, { reasons: [reason("scoped-out", `${checkId} is out of this certificate's scope`)] }), items: [] });
      continue;
    }
    const items = asList(c.evidence).map((it) => ({ kind: it.kind, ref: it.evidenceId ?? it.service ?? it.source ?? it.condition ?? null, declared: { platforms: asList(it.platforms), offlineFlows: asList(it.offlineFlows), learningProfiles: asList(it.learningProfiles) }, ...evalItem(ctx, it) }));
    // NOT_APPLICABLE items must be justified by THIS certificate's scope.
    for (const i of items) {
      if (i.status === STATUS.NOT_APPLICABLE && !(i.component && scopedComponent(ctx, i.component))) {
        Object.assign(i, result(STATUS.RED, { evidenceClass: i.evidenceClass, sources: i.sources, reasons: [reason(REASON.NOT_APPLICABLE_UNJUSTIFIED, `${i.ref}: not applicable in the P01 verdict but not scoped out by this certificate`)] }));
      }
    }
    let agg = worst(items);
    const satisfied = items.filter((i) => i.status === STATUS.SATISFIED);
    // A P01 job conclusion is never a real-service execution, whatever class
    // a requirement gives it: it does not show which suites ran or skipped.
    const real = satisfied.filter((i) => i.kind !== "p01-evidence" && realClasses.has(i.evidenceClass));
    const extra = [];
    const allScopedOut = items.every((i) => i.status === STATUS.NOT_APPLICABLE);
    if (!allScopedOut && (agg.outcomeClass === OUTCOME_CLASS.OK || agg.outcomeClass === OUTCOME_CLASS.SCOPED)) {
      if (c.realServiceRequired !== false && real.length === 0) extra.push(reason(REASON.NO_REAL_SERVICE, "no real-service execution satisfies this check (job conclusions, in-process, static or scoped-out evidence only)"));
      if (c.tenants === 2) {
        const proven = new Set(real.flatMap((i) => asList(i.provenDirections)));
        const missing = TWO_TENANT_DIRECTIONS.filter((d) => !proven.has(d));
        if (missing.length) extra.push(reason(REASON.TWO_TENANT, `no satisfied real-service case proves ${missing.join(" and ")} — an actor of each of two independent synthetic tenants must be refused the other's data`));
      }
    }
    if (extra.length) agg = result(STATUS.MISSING, { reasons: extra });
    checks.push({ id: c.id, what: c.what, status: agg.status, outcomeClass: agg.outcomeClass, reasons: [...agg.reasons, ...items.filter((i) => i !== agg).flatMap((i) => (i.status === STATUS.SATISFIED ? [] : i.reasons))].filter((r, idx, all) => all.findIndex((x) => x.code === r.code && x.detail === r.detail) === idx), items });
  }
  const w = worst(checks.map((c) => ({ ...c })));
  // What this journey's satisfied real evidence exercised, for launch coverage: the device classes
  // it ran on, the learning profiles of the learners it seeded (the baseline, plus any non-baseline
  // profile an item declares and names in its flows/specs), and the connectivity per platform
  // ("online:<platform>", and "offline:<platform>" only from a flow that took the device offline).
  const devicesProven = new Set();
  const profilesProven = new Set();
  const connectivityProven = new Set();
  for (const c of checks) {
    for (const i of c.items) {
      if (i.status !== STATUS.SATISFIED) continue;
      const device = i.kind === "device-flows";
      const web = i.kind === "playwright-specs" && i.evidenceClass === "deployed";
      if (!device && !web) continue;
      devicesProven.add(device ? "mobile" : "web");
      profilesProven.add(BASELINE_LEARNING_PROFILE);
      for (const lp of asList(i.declared?.learningProfiles)) profilesProven.add(lp);
      const platforms = device ? asList(i.declared?.platforms) : ["web"];
      for (const pf of platforms) {
        connectivityProven.add(`online:${pf}`);
        if (device && asList(i.declared?.offlineFlows).length) connectivityProven.add(`offline:${pf}`);
      }
    }
  }
  return {
    status: w.status,
    outcomeClass: w.outcomeClass,
    evidenceClass: null,
    observedAt: null,
    sources: [],
    devicesProven: [...devicesProven].sort(),
    profilesProven: [...profilesProven].sort(),
    connectivityProven: [...connectivityProven].sort(),
    reasons: checks.filter((c) => c.status !== STATUS.SATISFIED).flatMap((c) => c.reasons.map((r) => ({ code: r.code, detail: `${c.id}: ${r.detail}` }))),
    checks: checks.map((c) => ({ id: c.id, what: c.what, status: c.status, outcomeClass: c.outcomeClass, reasons: c.reasons, evidence: c.items.map((i) => ({ kind: i.kind, ref: i.ref, status: i.status, evidenceClass: i.evidenceClass, observedAt: i.observedAt ?? null, sources: i.sources ?? [] })) })),
  };
}

function evalCoverage(ctx) {
  const cov = ctx.evidence.coverage;
  if (!cov || !isObject(cov.matrix)) return result(STATUS.MISSING, { reasons: [reason(REASON.EVIDENCE_MISSING, "docs/release/launch-coverage-matrix.json is unavailable at the candidate")] });
  const journeyStatus = (id) => ctx.results.get(id)?.status ?? "NOT_EVALUATED";
  const journeyDevices = (id) => new Set(asList(ctx.results.get(id)?.devicesProven));
  const journeyProfiles = (id) => new Set(asList(ctx.results.get(id)?.profilesProven));
  const journeyConnectivity = (id) => new Set(asList(ctx.results.get(id)?.connectivityProven));
  const v = validateLaunchMatrix(cov.matrix, { servingMatrix: cov.servingMatrix ?? null, fileExists: cov.fileExists ?? (() => true), journeyIds: new Set(asList(ctx.req.journeys).map((j) => j.id)), journeyStatus, journeyDevices, journeyProfiles, journeyConnectivity });
  const base = { sources: [cov.source], evidenceClass: "record", matrix: { version: cov.matrix.version ?? null, sha256: cov.sha256 ?? null } };
  if (v.problems.length) return result(STATUS.RED, { ...base, reasons: v.problems.map((p) => reason(REASON.COVERAGE_MATRIX_INVALID, p)) });
  const advertised = v.slices.filter((s) => s.advertised);
  const qualified = v.slices.filter((s) => s.status === SLICE_STATUS.QUALIFIED);
  base.supportedScope = qualified.filter((s) => s.advertised).map((s) => s.id);
  base.slices = v.slices.map((s) => ({ id: s.id, advertised: s.advertised, status: s.status, evaluationState: s.evaluationState, reasons: s.reasons.map((r) => r.code) }));
  base.claims = v.claims;
  const parts = [];
  const sliceParts = new Map();
  for (const s of advertised.filter((x) => x.status !== SLICE_STATUS.QUALIFIED)) {
    const codes = new Set(s.reasons.map((r) => r.code));
    const detail = `advertised slice ${s.id} is unqualified: ${s.reasons.map((r) => `${r.code} (${r.detail})`).join("; ")}`;
    let part;
    if (codes.has(COVERAGE_REASON.EVALUATION_FAILED)) part = result(STATUS.RED, { reasons: [reason(COVERAGE_REASON.EVALUATION_FAILED, detail)] });
    else if (codes.has(COVERAGE_REASON.RIGHTS_MISSING) || codes.has(COVERAGE_REASON.RIGHTS_NOT_CLEARED) || codes.has(COVERAGE_REASON.JOURNEY_MISSING)) part = result(STATUS.MISSING, { reasons: [reason([...codes].find((c) => c.startsWith("coverage-rights") || c === COVERAGE_REASON.JOURNEY_MISSING), detail)] });
    else part = result(STATUS.MISSING, { realEnv: true, reasons: [reason([...codes][0], detail)] });
    parts.push(part);
    sliceParts.set(s.id, part);
  }
  if (advertised.length === 0) parts.push(result(STATUS.RED, { reasons: [reason(REASON.COVERAGE_MATRIX_INVALID, "the matrix advertises nothing — a launch with no advertised scope is not a scope")] }));
  // Every advertised claim public copy makes is named when any slice it asserts is unqualified: nothing
  // waives it. It weighs what its slices weigh (a claim over real-environment-blocked slices is blocked
  // on the real environment; over a failed evaluation, red).
  for (const c of v.claims.filter((x) => x.state === "advertised" && x.unqualifiedSlices.length)) {
    const w = worst(c.unqualifiedSlices.map((id) => sliceParts.get(id)));
    parts.push({ ...w, reasons: [reason(REASON.CLAIM_UNQUALIFIED, `advertised claim ${c.id} (public copy: ${c.patterns.map((x) => `/${x}/`).join(", ")}) rests on ${c.unqualifiedSlices.length} unqualified slice(s): ${c.unqualifiedSlices.join(", ")} — qualify them, or narrow the copy and withdraw the claim`)] });
  }
  if (parts.length === 0) return result(STATUS.SATISFIED, base);
  const w = worst(parts);
  return { ...w, ...base, reasons: parts.flatMap((p) => p.reasons) };
}

// ---------------------------------------------------------------------------
// the certificate
// ---------------------------------------------------------------------------

/**
 * NOT_APPLICABLE for a protected observation only when the launch ledger's
 * block for it is bound to this candidate, says inclusive:false, and carries a
 * complete committed scope decision. Anything less (no decision, an
 * incomplete one, inclusive or unbound) returns null: the observation applies.
 */
function scopeDecisionNotApplicable(ctx, cond) {
  const key = cond.scopeDecision?.ledgerBlock;
  if (!key) return null;
  const l = ctx.evidence.launchLedger;
  const b = (l?.records?.[key] ?? l)?.doc?.[key];
  if (!isObject(b) || b.inclusive !== false || b.gitSha !== ctx.sha) return null;
  const d = b.scopeDecision;
  if (!isObject(d) || d.path !== cond.scopeDecision.record || !HEX64_RE.test(String(d.sha256 ?? "")) || focusScopeDecisionProblems(d, { now: ctx.now }).length) return null;
  const decision = { path: d.path, sha256: d.sha256, decision: d.decision, approvalRef: d.approvalRef, approvedAt: d.approvedAt, approvers: Object.fromEntries(FOCUS_SCOPE_APPROVER_ROLES.map((role) => [role, d.approvers[role]])) };
  const who = FOCUS_SCOPE_APPROVER_ROLES.map((role) => `${role} ${d.approvers[role]}`).join(", ");
  return result(STATUS.NOT_APPLICABLE, { focusScope: { inclusive: false, decision }, reasons: [reason("scope-decision", `${key} is out of this release's scope by decision ${d.approvalRef} (approved ${d.approvedAt} by ${who}; ${d.path} sha256 ${d.sha256})`)] });
}

function evalProtectedObservation(ctx, cond) {
  const outOfScope = scopeDecisionNotApplicable(ctx, cond);
  if (outOfScope) return outOfScope;
  const rec = ctx.evidence.protectedObservations?.find((record) => record.doc?.kind === cond.observationKind);
  if (!rec) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, `no protected ${cond.observationKind} producer record`)] });
  if (!cond.producer) return result(STATUS.UNVERIFIABLE, { realEnv: true, reasons: [reason(REASON.PRODUCER_MISSING, cond.producerGap ?? "protected observation producer unavailable")] });
  const parts = runBindingParts(ctx, rec, cond.producer, { observedAt: rec.doc.observedAt, label: cond.id, externalCandidate: cond.producer.candidateBinding === "record-and-title" });
  let transactionalRoutesVerified = false;
  let enrollmentAuthorityClass = null;
  if (cond.observationKind === "enrollment-runtime") {
    const routes = ctx.evidence.enrollmentRoutes;
    if (!cond.routeProducer || !routes) parts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.PRODUCER_MISSING, cond.routeProducerGap ?? "declared protected transactional route receipts unavailable")] }));
    else {
      const routeParts = runBindingParts(ctx, routes, cond.routeProducer, { observedAt: routes.doc?.observedAt, label: "transactional enrollment routes", externalCandidate: cond.routeProducer.candidateBinding === "record-and-title" });
      const environment = cond.routeProducer.environmentFrom ? new RegExp(cond.routeProducer.environmentFrom).exec(String(routes.provenance?.run?.displayTitle ?? ""))?.[1] : null;
      if (!environment || environment !== ctx.req.targetEnvironment || environment !== routes.doc?.environment) routeParts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.ENVIRONMENT_MISMATCH, "transactional route producer title/environment mismatch")] }));
      if (!Number.isSafeInteger(cond.routeProducer.workflowId) || cond.routeProducer.workflowId <= 0 ||
          routes.provenance?.run?.workflowId !== cond.routeProducer.workflowId ||
          routes.provenance?.run?.headBranch !== "main" ||
          !Number.isSafeInteger(routes.provenance?.run?.attempt) ||
          routes.doc?.workflowRun?.attempt !== routes.provenance?.run?.attempt)
        routeParts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.RUN_NOT_PRODUCER, "transactional route producer numeric workflow ID/main/latest attempt mismatch")] }));
      if (routes.doc?.authorizationClass === "CERTIFICATION_ONLY") {
        enrollmentAuthorityClass = "CONTROLLED_CERTIFICATION_FIXTURE";
        for (const service of ["web", "billing"]) {
          const issuer = routes.certifications?.[service], permit = issuer?.doc;
          if (!issuer || !cond.certificationProducer) {
            routeParts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.PRODUCER_MISSING, `${service}: no independently approved issuer is configured; permit is not a GO`)] }));
            continue;
          }
          const issuerWorkflowId = cond.certificationProducer.workflowId;
          if (!Number.isSafeInteger(issuerWorkflowId) || issuerWorkflowId <= 0) {
            routeParts.push(result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.PRODUCER_MISSING, `${service}: no registered numeric issuer workflow ID; permit is not a GO`)] }));
            continue;
          }
          routeParts.push(...runBindingParts(ctx, issuer, { ...cond.certificationProducer, workflowId: issuerWorkflowId }, { observedAt: permit?.issuedAt, label: `${service} controlled certification-only permit`, externalCandidate: true }));
          const workers = rec.doc?.payload?.workers?.filter((worker) => worker.service === service) ?? [];
          const snapshots = workers.map((worker) => worker.snapshot);
          const baseline = snapshots[0]?.baselineConfigSha256;
          if (!HEX64_RE.test(String(baseline ?? "")) || snapshots.length === 0 || snapshots.some((s) => s?.service !== service || s?.state !== "ACTIVE" || s?.baselineConfigSha256 !== baseline || s?.certificationPermitSha256 !== permit?.integrity?.sha256)) routeParts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.EVIDENCE_RED, `${service}: ALL actual serving workers must have the identical ACTIVE signed fixture permit and service configuration`)] }));
          const actualP01 = issuer.authorities?.p01Verdict, actualAssessment = issuer.authorities?.assessment;
          const latestP01 = ctx.p01?.preMutation?.verdict;
          if (!actualP01 || !actualAssessment || certificationDigest(canonicalJson(actualP01)) !== certificationDigest(canonicalJson(latestP01 ?? {}))) routeParts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_RED, `${service}: independently observed P01 source is not the candidate's current signed pre-mutation authority`)] }));
          try {
            for (const p of certificationPermitProblems(permit, { now: Date.parse(routes.doc.observedAt), service, certificationKey: ctx.certification?.keys?.[service] ?? ctx.certification?.key, p01Key: ctx.p01?.hmacKey, p11Key: ctx.certification?.p11Key, p01Policy: ctx.p01?.policy, p01PolicySha256: ctx.p01?.policySha256, issuerWorkflowId, candidateSha: ctx.sha, manifestSha256: ctx.manifestSha256, repository: ctx.p01?.policy?.repository, environment: ctx.req.targetEnvironment, policySha256: ctx.candidate.enrollmentPolicy?.policySha256, readerSha256: ctx.candidate.enrollmentPolicy?.readerSha256, baselineConfigSha256: baseline, catalogSha256: permit?.catalogSha256, requirementsSha256: ctx.requirementsSha256, matrixSha256: ctx.evidence.coverage?.sha256, p01Verdict: actualP01, p01VerdictSha256: certificationDigest(canonicalJson(actualP01 ?? {})), assessment: actualAssessment, assessmentSha256: actualAssessment?.integrity?.sha256, maxSourceAgeHours: ctx.req.freshness?.preMutationVerdictMaxAgeHours })) routeParts.push(result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, `${service}: ${p}`)] }));
          } catch { routeParts.push(result(STATUS.UNVERIFIABLE, { reasons: [reason(REASON.EVIDENCE_UNVERIFIABLE, `${service}: signed fixture permit/source could not be verified`)] })); }
        }
      } else enrollmentAuthorityClass = "PUBLIC_GO_ONLY";
      routeParts.push(...enrollmentRouteReceiptProblems(routes, { candidate: ctx.candidate, repository: ctx.p01.policy.repository, environment: ctx.req.targetEnvironment, now: ctx.now }).map((problem) => result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, problem)] })));
      transactionalRoutesVerified = routeParts.length === 0;
      parts.push(...routeParts);
    }
  }
  parts.push(...protectedObservationProblems(rec.doc, { kind: cond.observationKind, candidate: ctx.candidate, now: ctx.now, transactionalRoutesVerified }).map((problem) => result(STATUS.RED, { reasons: [reason(REASON.EVIDENCE_RED, problem)] })));
  if (rec.doc.repository !== ctx.p01.policy.repository || rec.doc.environment !== ctx.req.targetEnvironment) parts.push(result(STATUS.MISMATCH, { reasons: [reason(REASON.ENVIRONMENT_MISMATCH, "protected observation repository/environment mismatch")] }));
  return parts.length ? { ...worst(parts), enrollmentAuthorityClass, reasons: parts.flatMap((part) => part.reasons) } : result(STATUS.SATISFIED, { realEnv: true, enrollmentAuthorityClass });
}

const EVALUATORS = {
  "auth-traceability": (ctx) => {
    const rec = ctx.evidence.authTraceability;
    const evidence = verdictEvidence(ctx, "staging");
    if (!rec || rec.provenance?.via !== "p01-accepted-run" || rec.provenance?.verified !== true || String(rec.provenance.runId) !== String(evidence?.runId)) return result(STATUS.MISSING, { realEnv: true, reasons: [reason(REASON.EVIDENCE_MISSING, "current canonical staging auth traceability artifact unavailable")] });
    const problems = protectedObservationProblems({ schema: "aivo.protected-launch-observation/v1", kind: "auth-traceability", candidateSha: ctx.sha, manifestSha256: ctx.manifestSha256, images: ctx.candidate.manifest?.doc?.images, schemaJournals: ctx.candidate.schemaJournals, payload: rec.doc.authTraceability }, { kind: "auth-traceability", candidate: ctx.candidate, now: ctx.now });
    if (rec.doc.launchAuthVerdict !== "pass") problems.push("staging producer did not certify every canonical host and auth row");
    if (!HEX64_RE.test(ctx.candidate.authRequirementsSha256 ?? "") || rec.doc.authTraceability?.requirementsSha256 !== ctx.candidate.authRequirementsSha256) problems.push("auth traceability requirements differ from the frozen canonical registry");
    const stale = freshness(rec.doc.observedAt ?? evidence?.completedAt, ctx.req.freshness.journeyEvidenceMaxAgeHours, ctx.now, "staging auth traceability");
    return problems.length ? result(STATUS.RED, { reasons: problems.map((problem) => reason(REASON.EVIDENCE_RED, problem)) }) : stale ?? result(STATUS.SATISFIED, { realEnv: true });
  },
  "protected-observation": evalProtectedObservation,
  "release-identity": evalReleaseIdentity,
  "db-certification": evalDbCertification,
  "launch-evidence-ledger": evalLaunchLedger,
  "model-audit": evalModelAudit,
  "serving-gate": evalServingGate,
  "model-truth": evalModelTruth,
  "public-claims": evalPublicClaims,
  "restore-receipt": evalRestore,
  "ops-drill": evalOpsDrill,
};

/**
 * Evaluate the certificate. Pure: returns the unsealed certificate.
 * @param {object} input
 * @param {object} input.requirements     the committed requirements document (+ requirementsSha256)
 * @param {object} input.candidate        { sha, manifest: {doc, sha256, source}|null, dbManifest: {manifest, sha256}|null,
 *                                          schemaJournals: {<journal path>: {latestTag, sha256}}|null, modelTruth: {doc, sha256, source}|null }
 * @param {object} input.p01              { policy, policySha256, hmacKey, preMutation: {source, verdict, provenance, readError}, postRollout: {...} }
 * @param {object} input.evidence         { dbAttestation, launchLedger, modelAudit, servingGate, restore, journeyExecutions[],
 *                                          deviceCertifications[], opsDrills[], preparedPackages{}, publicClaims, coverage }
 * @param {object|null} input.scope       the certificate scope document (null = full)
 * @param {object} [input.evaluator]      provenance of the evaluation (recorded)
 * @param {object} [input.inputDigests]   {name: sha256} of every input document (recorded)
 * @param {number} [input.now]
 */
export function evaluateCertificate(input) {
  const now = Number.isFinite(input?.now) ? input.now : Date.now();
  const req = input?.requirements;
  const sha = String(input?.candidate?.sha ?? "").toLowerCase();
  const top = [];
  if (!isObject(req) || req.schema !== REQUIREMENTS_SCHEMA) top.push(reason(REASON.REQUIREMENTS_INVALID, `not a ${REQUIREMENTS_SCHEMA} document`));
  if (!SHA40_RE.test(sha)) top.push(reason(REASON.CANDIDATE_INVALID, "the candidate must be one exact 40-hex commit"));
  const scope = resolveCertificateScope(input?.scope ?? null, { requirements: req, now });
  for (const p of scope.problems) top.push(reason(REASON.SCOPE_INVALID, p));
  const ctx = {
    now,
    req: isObject(req) ? req : { freshness: {}, conditions: [], journeys: [] },
    sha,
    scope,
    p01: input?.p01 ?? {},
    candidate: input?.candidate ?? {},
    manifestSha256: input?.candidate?.manifest?.sha256 ?? null,
    evidence: input?.evidence ?? {},
    certification: input?.certification ?? {},
    requirementsSha256: input?.requirementsSha256 ?? null,
    results: new Map(),
  };
  const conditions = [];
  const record = (cond, r, extra = {}) => {
    const entry = {
      id: cond.id,
      category: cond.category,
      title: cond.title,
      kind: cond.kind,
      required: true,
      status: r.status,
      outcomeClass: r.outcomeClass,
      evidenceClass: r.evidenceClass ?? null,
      observedAt: r.observedAt ?? null,
      ageHours: r.observedAt ? ageHours(r.observedAt, now) : null,
      sources: asList(r.sources).filter(Boolean),
      reasons: r.reasons ?? [],
      evidenceSource: cond.evidenceSource ?? null,
      runPackage: r.status === STATUS.SATISFIED ? null : cond.runPackage ?? null,
      ...extra,
    };
    for (const k of ["measurements", "signature", "schemaRevisions", "fourResults", "modelIdentity", "pools", "criteria", "producerRuns", "supportedScope", "slices", "claims", "matrix", "decision", "provenance", "bound", "runbooks", "checks", "devicesProven", "profilesProven", "connectivityProven", "enrollmentAuthorityClass", "focusScope"]) {
      if (r[k] !== undefined) entry[k] = r[k];
    }
    conditions.push(entry);
    ctx.results.set(cond.id, { ...r, ...entry });
  };

  if (top.length === 0) {
    // P01 verdicts first: every p01-evidence item reads the accepted post-rollout verdict.
    const post = asList(req.conditions).find((c) => c.kind === "p01-verdict" && c.phase === "post-rollout");
    ctx.postRollout = post ? assessPostRollout(ctx, post) : null;
    // A certificate scope constraint must agree with the P01 verdict's own scope.
    const verdict = acceptedVerdict(ctx);
    if (verdict) {
      const verdictNa = new Set(asList(verdict.scope?.notApplicable).map((n) => n?.component));
      for (const c of scope.constraints) {
        if (c.component && !verdictNa.has(c.component)) top.push(reason(REASON.SCOPE_P01_MISMATCH, `the certificate scopes out ${c.component}, but the production verdict required it (scope ${verdict.scope?.mode}) — the certificate cannot narrow what production was certified for`));
      }
      // A gate the promotion waived (branch governance, the Clerk matrix) is
      // not evidence: no certificate outcome may rest on it. The restore-drill
      // waiver is judged by the restore condition itself (WAIVED).
      for (const w of asList(verdict.scope?.waivers)) {
        if (w?.gate === "restore-drill") continue;
        top.push(reason(REASON.EVIDENCE_WAIVED, `the production verdict waived the ${w?.gate ?? "unknown"} gate (${w?.justification ?? "no justification"}) — a waived gate is never evidence, so the certificate cannot be FULL_GO or PARTIAL_SCOPED over it`));
      }
    }
    const order = [...asList(req.conditions)].sort((a, b) => (a.kind === "p01-verdict" ? -1 : 0) - (b.kind === "p01-verdict" ? -1 : 0));
    for (const cond of order) {
      if (cond.kind === "coverage-matrix") continue;
      let r;
      if (cond.kind === "p01-verdict") r = cond.phase === "post-rollout" ? ctx.postRollout : assessPreMutation(ctx, cond);
      else r = EVALUATORS[cond.kind]?.(ctx, cond) ?? result(STATUS.RED, { reasons: [reason(REASON.REQUIREMENTS_INVALID, `no evaluator for ${cond.kind}`)] });
      // Evidence that needs no real environment to produce is never "blocked".
      if (cond.requiresRealEnvironment === false && r.status === STATUS.MISSING) r = { ...r, outcomeClass: OUTCOME_CLASS.HOLD };
      record(cond, r);
    }
    for (const j of asList(req.journeys)) {
      const r = evalJourney(ctx, j);
      record({ id: j.id, category: "journey", title: j.title, kind: "journey", evidenceSource: `P11 journey requirement (${asList(j.journeyManifestIds).join(", ")})`, runPackage: "Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation" }, r, { p11: j.p11, journeyManifestIds: asList(j.journeyManifestIds) });
    }
    const cov = asList(req.conditions).find((c) => c.kind === "coverage-matrix");
    if (cov) record(cov, evalCoverage(ctx));
    // Keep the requirements' order (journeys after conditions).
    const idx = (id) => {
      const i = asList(req.conditions).findIndex((c) => c.id === id);
      return i >= 0 ? i : asList(req.conditions).length + asList(req.journeys).findIndex((j) => j.id === id);
    };
    conditions.sort((a, b) => idx(a.id) - idx(b.id));
  }

  const classes = conditions.map((c) => c.outcomeClass);
  let outcome;
  if (top.length || classes.includes(OUTCOME_CLASS.HOLD)) outcome = OUTCOME.HOLD;
  else if (classes.includes(OUTCOME_CLASS.BLOCKED)) outcome = OUTCOME.BLOCKED_REAL_ENV;
  else if (classes.includes(OUTCOME_CLASS.SCOPED) || scope.constraints.length) outcome = OUTCOME.PARTIAL_SCOPED;
  else outcome = OUTCOME.FULL_GO;
  // PARTIAL_SCOPED needs every NOT_APPLICABLE justified by a constraint and a P01 GO.
  if (outcome === OUTCOME.PARTIAL_SCOPED && !(ctx.postRollout?.status === STATUS.SATISFIED)) outcome = OUTCOME.HOLD;
  if (outcome === OUTCOME.PARTIAL_SCOPED && ctx.results.get("enrollment.runtime-enforcement")?.status !== STATUS.SATISFIED) {
    outcome = OUTCOME.HOLD;
    top.push(reason(REASON.EVIDENCE_MISSING, "PARTIAL_SCOPED requires current ACTIVE enforcement on every serving worker and transactional route proof"));
  }

  const verdict = ctx.postRollout?.status === STATUS.SATISFIED ? ctx.p01.postRollout.verdict : null;
  const m = ctx.candidate.manifest?.doc ?? null;
  const observed = conditions.map((c) => toMs(c.observedAt)).filter(Number.isFinite);
  const cert = {
    schema: CERTIFICATE_SCHEMA,
    generatedAt: new Date(now).toISOString(),
    repository: ctx.p01?.policy?.repository ?? null,
    targetEnvironment: ctx.req.targetEnvironment ?? null,
    outcome,
    candidate: {
      sha,
      manifest: m
        ? {
            sha256: ctx.manifestSha256,
            commit: m.commit ?? null,
            buildRunId: m.runId != null ? String(m.runId) : null,
            images: Object.fromEntries(Object.entries(m.images ?? {}).map(([n, i]) => [n, i?.digest ?? null]).sort(([a], [b]) => a.localeCompare(b))),
            opsImages: Object.fromEntries(Object.entries(m.opsImages ?? {}).map(([n, i]) => [n, i?.digest ?? null]).sort(([a], [b]) => a.localeCompare(b))),
          }
        : null,
      schema: ctx.results.get("db.real-postgres-certification")?.schemaRevisions ?? null,
      model: {
        servingImage: m?.images?.["model-serving-svc"]?.digest ?? null,
        truth: ctx.results.get("model.program-truth")?.fourResults ?? null,
        truthSha256: ctx.candidate.modelTruth?.sha256 ?? null,
        observed: ctx.results.get("model.production-readiness-audit")?.modelIdentity ?? null,
      },
    },
    scope: { mode: scope.mode, constraints: scope.constraints, supportedScope: ctx.results.get("coverage.launch-matrix")?.supportedScope ?? [] },
    requirements: { schema: req?.schema ?? null, version: req?.version ?? null, sha256: input?.requirementsSha256 ?? null },
    p01: {
      policySha256: ctx.p01?.policySha256 ?? null,
      postRollout: verdict ? { decision: verdict.decision, runId: verdict.evaluator?.runId ?? null, verdictSha256: verdict.integrity?.sha256 ?? null, generatedAt: verdict.generatedAt ?? null } : { decision: null, status: ctx.postRollout?.status ?? STATUS.MISSING },
    },
    evidenceAge: observed.length ? { oldest: new Date(Math.min(...observed)).toISOString(), newest: new Date(Math.max(...observed)).toISOString(), oldestAgeHours: round2((now - Math.min(...observed)) / HOUR_MS) } : null,
    conditions,
    reasons: top,
    reasonCodes: [...new Set([...top.map((r) => `certificate:${r.code}`), ...conditions.flatMap((c) => c.reasons.map((r) => `${c.id}:${r.code}`))])].sort(),
    summary: {
      conditions: conditions.length,
      satisfied: conditions.filter((c) => c.status === STATUS.SATISFIED).length,
      notApplicable: conditions.filter((c) => c.status === STATUS.NOT_APPLICABLE).length,
      blockedRealEnv: conditions.filter((c) => c.outcomeClass === OUTCOME_CLASS.BLOCKED).length,
      hold: conditions.filter((c) => c.outcomeClass === OUTCOME_CLASS.HOLD).length,
    },
    evaluator: input?.evaluator ?? { mode: "unknown" },
    inputs: input?.inputDigests ?? {},
  };
  // Structural guarantee, independent of the path above.
  if (cert.outcome === OUTCOME.FULL_GO) {
    const problems = fullGoInvariantProblems(cert);
    if (problems.length) {
      cert.outcome = OUTCOME.HOLD;
      for (const p of problems) cert.reasons.push(reason(REASON.FULL_GO_INVARIANT, p));
      cert.reasonCodes = [...new Set([...cert.reasonCodes, `certificate:${REASON.FULL_GO_INVARIANT}`])].sort();
    }
  }
  return cert;
}

/**
 * FULL_GO re-proven from the certificate alone: every condition SATISFIED
 * with non-rehearsal evidence and an observation time, no scope constraint,
 * the post-rollout decision ROLLOUT_VERIFIED (full-scope verified rollout), a
 * manifest and a schema bound.
 */
export function fullGoInvariantProblems(cert) {
  const problems = [];
  if (cert?.scope?.mode !== "full" || asList(cert?.scope?.constraints).length) problems.push("a scoped certificate is never FULL_GO");
  if (cert?.p01?.postRollout?.decision !== P01.ROLLOUT_VERIFIED) problems.push(`the post-rollout decision is ${cert?.p01?.postRollout?.decision ?? "absent"}, not ROLLOUT_VERIFIED`);
  if (!cert?.candidate?.manifest?.sha256) problems.push("no release manifest is bound");
  if (!asList(cert?.candidate?.schema).length) problems.push("no certified schema identity is bound");
  if (asList(cert?.reasons).length) problems.push("certificate-level reasons exist");
  if (!asList(cert?.conditions).length) problems.push("no conditions were evaluated");
  for (const c of asList(cert?.conditions)) {
    if (c.status !== STATUS.SATISFIED) problems.push(`${c.id} is ${c.status}`);
    if (c.evidenceClass && NON_REAL_CLASSES.has(c.evidenceClass)) problems.push(`${c.id} rests on ${c.evidenceClass} evidence`);
    if (DATED_KINDS.has(c.kind) && !c.observedAt) problems.push(`${c.id} has no observation time`);
    for (const ch of asList(c.checks)) {
      if (ch.status !== STATUS.SATISFIED) problems.push(`${c.id}/${ch.id} is ${ch.status}`);
      for (const e of asList(ch.evidence)) if (e.status !== STATUS.SATISFIED || NON_REAL_CLASSES.has(e.evidenceClass)) problems.push(`${c.id}/${ch.id}/${e.ref} is ${e.status} (${e.evidenceClass})`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// tamper evidence (the P01 verdict convention)
// ---------------------------------------------------------------------------

function withoutIntegrity(cert) {
  const { integrity, ...rest } = cert;
  return rest;
}

export function sealCertificate(cert, { hmacKey = null } = {}) {
  const body = canonicalJson(withoutIntegrity(cert));
  return {
    ...withoutIntegrity(cert),
    integrity: {
      canonicalization: CANONICALIZATION,
      sha256: sha256Hex(body),
      hmac: hmacKey ? { algorithm: "hmac-sha256", value: createHmac("sha256", hmacKey).update(body).digest("hex") } : null,
    },
  };
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a ?? ""), "hex");
  const y = Buffer.from(String(b ?? ""), "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export function verifyCertificateIntegrity(cert, { hmacKey = null, requireSignature = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!isObject(cert) || cert.schema !== CERTIFICATE_SCHEMA) return { ok: false, errors: [`not a ${CERTIFICATE_SCHEMA} document`], warnings, signature: "absent" };
  const integrity = cert.integrity;
  if (!isObject(integrity) || !HEX64_RE.test(String(integrity.sha256 ?? ""))) return { ok: false, errors: ["the certificate carries no integrity.sha256 — an unsealed certificate never verifies"], warnings, signature: "absent" };
  const body = canonicalJson(withoutIntegrity(cert));
  if (!safeEqualHex(sha256Hex(body), integrity.sha256)) errors.push("integrity.sha256 does not match the certificate content — it was altered after sealing");
  const sig = isObject(integrity.hmac) ? String(integrity.hmac.value ?? "").toLowerCase() : "";
  let signature = sig ? "unverified" : "absent";
  if (hmacKey) {
    if (!HEX64_RE.test(sig)) errors.push("a signing key is configured but the certificate carries no HMAC");
    else if (!safeEqualHex(createHmac("sha256", hmacKey).update(body).digest("hex"), sig)) errors.push("integrity.hmac does not verify with the configured key");
    else if (errors.length === 0) signature = "verified";
  } else if (requireSignature) errors.push("--require-signature: no signing key is available (PRODUCTION_CERTIFICATE_HMAC_KEY)");
  else warnings.push(sig ? "HMAC present but no key configured — hash-only (self-consistency, not provenance)" : "unsigned (hash-only: self-consistency, not provenance)");
  return { ok: errors.length === 0, errors, warnings, signature };
}

/** How far an outcome is from a GO: a stated outcome may be more conservative than its conditions, never less. */
const OUTCOME_RANK = { [OUTCOME.FULL_GO]: 0, [OUTCOME.PARTIAL_SCOPED]: 1, [OUTCOME.BLOCKED_REAL_ENV]: 2, [OUTCOME.HOLD]: 3 };

/**
 * The certificate agrees with ITSELF (re-proven from its content alone, like
 * the FULL_GO invariant): every condition's outcome class is the one its
 * status implies, the summary counts are the conditions' counts, and the
 * outcome is no better than the one its conditions, reasons and scope
 * derive (evaluateCertificate's rule). A sha256 seal only proves nothing was
 * altered after sealing — a certificate hand-built and then sealed can say
 * anything; this catches the ones that contradict themselves.
 */
export function certificateConsistencyProblems(cert) {
  const problems = [];
  const conditions = asList(cert?.conditions);
  if (cert?.outcome === OUTCOME.PARTIAL_SCOPED && conditions.filter((condition) => condition.id === "enrollment.runtime-enforcement" && condition.status === STATUS.SATISFIED).length !== 1) problems.push("PARTIAL_SCOPED lacks exactly one satisfied serving runtime enforcement condition");
  for (const c of conditions) {
    const expected =
      c?.status === STATUS.MISSING ? [OUTCOME_CLASS.BLOCKED, OUTCOME_CLASS.HOLD] : [outcomeClassOf(c?.status)];
    if (!expected.includes(c?.outcomeClass)) problems.push(`${c?.id ?? "?"}: status ${c?.status} cannot have outcome class ${c?.outcomeClass}`);
  }
  const counted = {
    conditions: conditions.length,
    satisfied: conditions.filter((c) => c?.status === STATUS.SATISFIED).length,
    notApplicable: conditions.filter((c) => c?.status === STATUS.NOT_APPLICABLE).length,
    blockedRealEnv: conditions.filter((c) => c?.outcomeClass === OUTCOME_CLASS.BLOCKED).length,
    hold: conditions.filter((c) => c?.outcomeClass === OUTCOME_CLASS.HOLD).length,
  };
  for (const [k, n] of Object.entries(counted)) {
    if (cert?.summary?.[k] !== n) problems.push(`summary.${k} is ${cert?.summary?.[k] ?? "absent"}, but the conditions count ${n}`);
  }
  const classes = conditions.map((c) => c?.outcomeClass);
  let derived;
  if (asList(cert?.reasons).length || classes.includes(OUTCOME_CLASS.HOLD) || conditions.length === 0) derived = OUTCOME.HOLD;
  else if (classes.includes(OUTCOME_CLASS.BLOCKED)) derived = OUTCOME.BLOCKED_REAL_ENV;
  else if (classes.includes(OUTCOME_CLASS.SCOPED) || asList(cert?.scope?.constraints).length) derived = cert?.p01?.postRollout?.decision ? OUTCOME.PARTIAL_SCOPED : OUTCOME.HOLD;
  else derived = OUTCOME.FULL_GO;
  if (cert?.outcome in OUTCOME_RANK && OUTCOME_RANK[cert.outcome] < OUTCOME_RANK[derived]) problems.push(`outcome ${cert.outcome}, but its own conditions, reasons and scope derive ${derived}`);
  return problems;
}

/** Consumer expectations: the certificate describes THIS candidate, under THESE requirements, recently enough. */
export function checkCertificateExpectations(cert, { expectSha = null, expectOutcomes = null, requirementsSha256 = null, maxAgeHours = null, now = Date.now() } = {}) {
  const problems = [];
  if (expectSha && cert?.candidate?.sha !== String(expectSha).toLowerCase()) problems.push(`the certificate is for ${cert?.candidate?.sha}, expected ${expectSha}`);
  if (expectOutcomes && !expectOutcomes.includes(cert?.outcome)) problems.push(`outcome ${cert?.outcome}, expected one of ${expectOutcomes.join(", ")}`);
  if (requirementsSha256 && cert?.requirements?.sha256 !== requirementsSha256) problems.push(`the certificate was evaluated under requirements ${cert?.requirements?.sha256 ?? "unknown"}, not the committed ${requirementsSha256} — evidence under another (possibly weaker) requirement set is not this decision`);
  if (!Object.values(OUTCOME).includes(cert?.outcome)) problems.push(`outcome ${cert?.outcome} is not one of ${Object.values(OUTCOME).join(", ")}`);
  if (cert?.outcome === OUTCOME.FULL_GO) problems.push(...fullGoInvariantProblems(cert).map((p) => `FULL_GO invariant: ${p}`));
  problems.push(...certificateConsistencyProblems(cert).map((p) => `inconsistent: ${p}`));
  if (maxAgeHours !== null && maxAgeHours !== undefined) {
    const t = toMs(cert?.generatedAt);
    if (!Number.isFinite(t) || (now - t) / HOUR_MS > maxAgeHours) problems.push(`the certificate (${cert?.generatedAt}) is older than ${maxAgeHours}h`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// operator surfaces: the production GO decision (single GO authority)
// ---------------------------------------------------------------------------

export const GO_SECTION_HEADING = "Production GO decision (P11 production certificate — the single GO authority)";

/**
 * The workflow whose run PUBLISHES the certificate. Key-less provenance (the
 * P01 `--run` convention): the certificate as that run published it, read
 * back through the Actions API — this repository (no fork), this workflow
 * file on main, a trusted event, its `certificate` job's latest execution,
 * its one unexpired `production-certificate-<sha>` artifact (zip bytes
 * matching the API digest), the certificate inside naming that run as its
 * online evaluator, and the run's own outcome agreeing with it (evaluate
 * exits 0 only on FULL_GO / PARTIAL_SCOPED; verify and upload must pass).
 * The workflow is pinned by PATH: it has no numeric id on main yet (it has
 * never run there — pin its id here once it has).
 */
export const CERTIFICATE_WORKFLOW = Object.freeze({
  path: ".github/workflows/production-certificate.yml",
  branches: Object.freeze(["main"]),
  events: Object.freeze(["workflow_run", "workflow_dispatch"]),
  job: "certificate",
  artifactPattern: /^production-certificate-([0-9a-f]{40})$/,
  file: "certificate.json",
  steps: Object.freeze({ evaluate: "Evaluate the production certificate", verify: "Verify the certificate as a consumer would", upload: "Upload the certificate" }),
});
const PASSING_OUTCOMES = new Set([OUTCOME.FULL_GO, OUTCOME.PARTIAL_SCOPED]);

/**
 * Run-identity provenance of a certificate. `run` is the normalized run
 * (candidate-evidence-github normalizeRun) with `jobs` (+ each job's `steps`
 * {name, conclusion}), `jobsComplete` and `artifacts` (normalized, the
 * certificate artifact carrying `content` or `contentError`). A local copy,
 * when given, must equal the published certificate exactly. Pure.
 */
export function checkCertificateRunProvenance({ repository, run, localCertificate = null, skewMs = 120_000 }) {
  const W = CERTIFICATE_WORKFLOW;
  const problems = [];
  if (!isObject(run)) return { ok: false, problems: ["the certificate run was not observed"], certificate: null };
  if (!repository || run.repository !== repository) problems.push(`run ${run.id} repository ${run.repository ?? "?"} is not ${repository ?? "the release repository"}`);
  if (run.headRepository && run.headRepository !== repository) problems.push(`run ${run.id} head repository ${run.headRepository} (fork)`);
  if (run.path !== W.path) problems.push(`run ${run.id} is ${run.path ?? "?"}, not ${W.path}`);
  if (!W.branches.includes(run.headBranch)) problems.push(`run ${run.id} ran on ${run.headBranch ?? "?"}, not ${W.branches.join("|")}`);
  if (!W.events.includes(run.event)) problems.push(`run ${run.id} event ${run.event ?? "?"} is not ${W.events.join("|")}`);
  if (run.status !== "completed") problems.push(`run ${run.id} is ${run.status ?? "?"}`);
  if (run.jobsComplete !== true) problems.push(`the job list of run ${run.id} was not fully observed`);
  const jobs = asList(run.jobs).filter((j) => j?.name === W.job);
  const job = jobs.length === 1 ? jobs[0] : null;
  if (!job) problems.push(`run ${run.id} has ${jobs.length} "${W.job}" jobs, expected one`);
  else if (job.status !== "completed") problems.push(`run ${run.id} job ${W.job} is ${job.status}`);
  // The one certificate artifact of THIS run, produced during the latest execution of its job.
  const named = asList(run.artifacts).filter((a) => W.artifactPattern.test(String(a?.name ?? "")) && a.workflowRunId === run.id && a.expired !== true);
  let artifact = null;
  let certificate = null;
  if (named.length !== 1) problems.push(`run ${run.id} has ${named.length} unexpired production-certificate-<sha> artifacts, expected one`);
  else {
    artifact = named[0];
    const t = toMs(artifact.createdAt);
    const s = toMs(job?.startedAt);
    const c = toMs(job?.completedAt);
    if (!(Number.isFinite(t) && Number.isFinite(s) && Number.isFinite(c) && t >= s - skewMs && t <= c + skewMs)) problems.push(`${artifact.name} was not produced by the latest execution of run ${run.id}'s ${W.job} job`);
    if (artifact.contentError || !isObject(artifact.content)) problems.push(`${artifact.name}: ${artifact.contentError ?? `${W.file} not readable`}`);
    else certificate = artifact.content;
  }
  if (certificate) {
    const ev = certificate.evaluator ?? {};
    if (ev.mode !== "online") problems.push(`the published certificate was evaluated ${ev.mode ?? "?"}, not online`);
    if (String(ev.runId ?? "") !== String(run.id)) problems.push(`the published certificate names evaluator run ${ev.runId ?? "?"}, not ${run.id}`);
    if (ev.repository !== repository) problems.push(`the published certificate names evaluator repository ${ev.repository ?? "?"}`);
    if (!W.branches.some((b) => ev.workflowRef === `${repository}/${W.path}@refs/heads/${b}`)) problems.push(`the published certificate names evaluator workflow ${ev.workflowRef ?? "?"}`);
    const nameSha = W.artifactPattern.exec(artifact.name)?.[1];
    if (certificate.candidate?.sha !== nameSha) problems.push(`${artifact.name} carries a certificate for ${certificate.candidate?.sha ?? "?"}`);
    // The run's own conclusion agrees with the outcome it published.
    const steps = Array.isArray(job?.steps) ? job.steps : null;
    const step = (n) => steps?.find((x) => x?.name === n) ?? null;
    if (!steps) problems.push(`the steps of run ${run.id}'s ${W.job} job were not observed`);
    else {
      for (const n of [W.steps.verify, W.steps.upload]) if (step(n)?.conclusion !== "success") problems.push(`run ${run.id} step "${n}" is ${step(n)?.conclusion ?? "absent"}`);
      const evaluated = step(W.steps.evaluate)?.conclusion;
      const expected = PASSING_OUTCOMES.has(certificate.outcome) ? "success" : "failure";
      if (evaluated !== expected) problems.push(`run ${run.id} step "${W.steps.evaluate}" is ${evaluated ?? "absent"}, but a ${certificate.outcome} certificate exits ${expected === "success" ? 0 : 1}`);
    }
    if (PASSING_OUTCOMES.has(certificate.outcome) && run.conclusion !== "success") problems.push(`run ${run.id} concluded ${run.conclusion ?? "?"}, but published a ${certificate.outcome} certificate`);
    if (localCertificate !== null) {
      let same = false;
      try {
        same = canonicalJson(localCertificate) === canonicalJson(certificate);
      } catch {
        same = false;
      }
      if (!same) problems.push(`the certificate file differs from the one run ${run.id} published (artifact ${artifact.id})`);
    }
  }
  return { ok: problems.length === 0, problems, certificate, runId: run.id, artifactId: artifact?.id ?? null, artifactName: artifact?.name ?? null };
}

/**
 * The "production GO decision" section every operator surface renders: the
 * P11 certificate's outcome, verbatim, ONLY when the certificate verifies
 * (sealed and unaltered, for the SHA the surface describes — a full SHA or an
 * unambiguous >= 7-hex prefix — under the committed requirements, the FULL_GO
 * invariant re-proven, consistent with itself (condition classes, summary
 * counts, outcome), within `maxAgeHours` when given) AND — for any outcome
 * other than HOLD — carries PROVENANCE: a verified
 * PRODUCTION_CERTIFICATE_HMAC_KEY signature, or `provenance` (the result of
 * checkCertificateRunProvenance for the production-certificate.yml run it
 * was read from, PRODUCTION_CERTIFICATE_RUN_ID). A sha256 seal proves only
 * self-consistency — anyone can hand-build a FULL_GO document and seal it —
 * so a hash-only certificate renders HOLD ("unproven: hash-only"). Anything
 * else — no certificate, unreadable, tampered, foreign, evaluated under other
 * requirements — renders HOLD. The P01 rollout verification is rendered
 * separately (candidate-evidence-core productionDecisionSection) and is never
 * the GO. Pure: the caller reads the file / the run.
 */
export function productionGoSection({ source = null, certificate = null, readError = null, expectSha = null, hmacKey = null, provenance = null, requirementsSha256 = null, maxAgeHours = null, now = Date.now(), heading = GO_SECTION_HEADING } = {}) {
  const lines = [`## ${heading}`, ""];
  let outcome = OUTCOME.HOLD;
  let valid = false;
  let proven = null;
  if (!source) {
    lines.push("**Production GO decision: HOLD — no production certificate.** No P11 certificate was supplied for this SHA; no other artifact (a P01 verdict, a deployment record, a lane decision) can claim a production GO.");
    lines.push("Read the `production-certificate-<sha>` artifact of the `production-certificate.yml` run (`PRODUCTION_CERTIFICATE_RUN_ID=<run id>` with a GITHUB_TOKEN — run identity), or supply the downloaded `certificate.json` (`PRODUCTION_CERTIFICATE=<path>`), which shows a decision other than HOLD only when HMAC-verified with `PRODUCTION_CERTIFICATE_HMAC_KEY`.");
  } else if (readError || !certificate) {
    lines.push(`**Production GO decision: HOLD** — the certificate at \`${source}\` is unreadable (${readError ?? "empty"}).`);
    for (const p of provenance?.problems ?? []) lines.push(`- invalid: ${p}`);
  } else {
    const integrity = verifyCertificateIntegrity(certificate, { hmacKey });
    const problems = [...integrity.errors];
    if (integrity.ok) {
      const want = typeof expectSha === "string" ? expectSha.trim().toLowerCase() : "";
      if (!want) problems.push("SHA unknown — the surface did not name the commit it describes, so no certificate can be its GO decision");
      else if (!(/^[0-9a-f]{7,40}$/.test(want) && String(certificate.candidate?.sha ?? "").startsWith(want))) problems.push(`the certificate is for ${certificate.candidate?.sha}, not ${expectSha}`);
      if (!HEX64_RE.test(String(requirementsSha256 ?? ""))) problems.push("no committed requirements digest is available to compare the certificate with — never a GO decision");
      problems.push(...checkCertificateExpectations(certificate, { requirementsSha256: HEX64_RE.test(String(requirementsSha256 ?? "")) ? requirementsSha256 : null, maxAgeHours, now }));
    }
    // A run-identity read that failed is never ignored (whatever the outcome).
    if (provenance && !provenance.ok) problems.push(...asList(provenance.problems).map((p) => `provenance: ${p}`));
    let samePublished = false;
    try {
      samePublished = Boolean(provenance?.ok) && canonicalJson(provenance.certificate) === canonicalJson(certificate);
    } catch {
      samePublished = false;
    }
    proven = integrity.signature === "verified" ? "hmac" : samePublished ? "run" : null;
    let unproven = false;
    if (problems.length === 0 && certificate.outcome !== OUTCOME.HOLD && !proven) {
      unproven = true;
      problems.push(`unproven: hash-only — the certificate claims ${certificate.outcome}, but a sha256 seal proves only self-consistency (anyone can build and seal one). Read it from its production-certificate.yml run (PRODUCTION_CERTIFICATE_RUN_ID=<run id> — run identity) or verify its HMAC (PRODUCTION_CERTIFICATE_HMAC_KEY)`);
    }
    valid = problems.length === 0;
    outcome = valid ? certificate.outcome : OUTCOME.HOLD;
    const label = valid ? "" : unproven ? ` — unproven (hash-only; the certificate claims ${certificate.outcome}), treated as HOLD` : " — certificate INVALID, treated as HOLD";
    const via = valid && proven === "hmac" ? " · HMAC verified" : valid && proven === "run" ? ` · provenance: production-certificate.yml run ${provenance.runId} artifact (API) — run identity` : "";
    lines.push(`**Production GO decision: ${outcome}**${label} · source \`${source}\`${via}`);
    for (const p of problems) lines.push(`- ${unproven && p.startsWith("unproven") ? "" : "invalid: "}${p}`);
    if (valid) {
      const s = certificate.summary ?? {};
      lines.push(`- candidate \`${certificate.candidate?.sha}\`; generated ${certificate.generatedAt}; requirements ${certificate.requirements?.version ?? "?"}`);
      lines.push(`- conditions: ${s.satisfied ?? "?"} satisfied, ${s.hold ?? "?"} hold, ${s.blockedRealEnv ?? "?"} blocked-real-env, ${s.notApplicable ?? "?"} not applicable`);
      for (const r of asList(certificate.reasons).slice(0, 5)) lines.push(`- ${r.code}: ${r.detail}`);
    }
  }
  lines.push("");
  lines.push("Verify independently: `node scripts/release/production-certificate.mjs verify --run <production-certificate run id> --expect-sha <sha> --require-provenance` (GITHUB_TOKEN — run identity; or `--certificate <certificate.json> --require-provenance` with PRODUCTION_CERTIFICATE_HMAC_KEY; summary: `… summarize --certificate <certificate.json>`).");
  lines.push("");
  return { outcome, valid, provenance: valid ? proven : null, markdown: lines.join("\n") };
}

// ---------------------------------------------------------------------------
// journey execution records (normalization of real reports)
// ---------------------------------------------------------------------------

/** Playwright JSON reporter output -> per-spec counts. */
export function normalizePlaywrightReport(report, { source, sha, runId = null, observedAt = null, workflowRun = null } = {}) {
  const specs = {};
  // Per test title: "passed" only if every project's run of it passed,
  // "failed" if any failed, "skipped" otherwise (named two-tenant cases).
  const cases = {};
  const RANK = { passed: 0, skipped: 1, failed: 2 };
  const walk = (suite) => {
    for (const s of asList(suite?.suites)) walk(s);
    for (const spec of asList(suite?.specs)) {
      const file = String(spec.file ?? suite?.file ?? "").replace(/^\.?\/?/, "");
      const key = file.startsWith("tests/") ? file : `tests/${file.replace(/^.*?tests\//, "")}`;
      const agg = (specs[key] ??= { passed: 0, failed: 0, skipped: 0, flaky: 0 });
      for (const t of asList(spec.tests)) {
        const st = t.status ?? (asList(t.results).at(-1)?.status === "skipped" ? "skipped" : null);
        let outcome;
        if (st === "skipped") {
          agg.skipped += 1;
          outcome = "skipped";
        } else if (st === "expected") {
          agg.passed += 1;
          outcome = "passed";
        } else if (st === "flaky") {
          agg.passed += 1;
          agg.flaky += 1;
          outcome = "passed";
        } else {
          agg.failed += 1;
          outcome = "failed";
        }
        const title = String(spec.title ?? "");
        const byTitle = (cases[key] ??= {});
        if (title && (byTitle[title] === undefined || RANK[outcome] > RANK[byTitle[title]])) byTitle[title] = outcome;
      }
    }
  };
  for (const s of asList(report?.suites)) walk(s);
  return { schema: EXECUTION_SCHEMA, source, sha: sha ? String(sha).toLowerCase() : null, runId: runId != null ? String(runId) : null, workflowRun: workflowRunOf(workflowRun), observedAt: observedAt ?? report?.stats?.startTime ?? null, specs, cases };
}

/** The workflow run that produced a report ({id, path}) — what the CLI verifies through the API. */
function workflowRunOf(run) {
  return isObject(run) && run.id != null && nonEmpty(run.path) ? { id: String(run.id), path: run.path } : null;
}

/** Vitest JSON reporter output (--reporter=json) -> per-file counts, repo-relative. */
export function normalizeVitestReport(report, { source, sha, runId = null, observedAt = null, repoRoot = "", workflowRun = null } = {}) {
  const specs = {};
  for (const f of asList(report?.testResults)) {
    const name = String(f.name ?? "").replace(repoRoot ? new RegExp(`^${repoRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?`) : /^$/, "");
    const agg = (specs[name] ??= { passed: 0, failed: 0, skipped: 0 });
    for (const a of asList(f.assertionResults)) {
      if (a.status === "passed") agg.passed += 1;
      else if (a.status === "failed") agg.failed += 1;
      else agg.skipped += 1;
    }
  }
  const started = Number.isFinite(report?.startTime) ? new Date(report.startTime).toISOString() : null;
  return { schema: EXECUTION_SCHEMA, source, sha: sha ? String(sha).toLowerCase() : null, runId: runId != null ? String(runId) : null, workflowRun: workflowRunOf(workflowRun), observedAt: observedAt ?? started, specs };
}

// ---------------------------------------------------------------------------
// operator summary (rendered from the SAME certificate object)
// ---------------------------------------------------------------------------

const cell = (v) => String(v ?? "—").replaceAll("|", "\\|").replaceAll("\n", " ");

export function renderCertificateMarkdown(cert, { integrity = null, maxReasons = 3 } = {}) {
  const L = [];
  L.push(`# Production certificate — ${cert.outcome}`);
  L.push("");
  if (integrity && !integrity.ok) {
    L.push(`> **INVALID CERTIFICATE** — ${integrity.errors.join("; ")}. Treat as HOLD.`);
    L.push("");
  }
  L.push(`- candidate: \`${cert.candidate?.sha ?? "?"}\` → ${cert.targetEnvironment ?? "?"}`);
  L.push(`- release manifest: ${cert.candidate?.manifest ? `\`${cert.candidate.manifest.sha256}\` (build run ${cert.candidate.manifest.buildRunId ?? "?"})` : "**not bound**"}`);
  L.push(`- schema: ${asList(cert.candidate?.schema).length ? cert.candidate.schema.map((s) => `\`${s.journal}\` @ ${s.latestMigration}`).join(", ") : "**not bound**"}`);
  const t = cert.candidate?.model?.truth;
  L.push(`- model: serving image ${cert.candidate?.model?.servingImage ? `\`${cert.candidate.model.servingImage}\`` : "not pinned"}; four results ${t ? Object.entries(t).map(([k, v]) => `${k} ${v.status}`).join(", ") : "unknown"}`);
  L.push(`- scope: ${cert.scope?.mode}${asList(cert.scope?.constraints).length ? ` — ${cert.scope.constraints.map((c) => `${c.component ?? c.check} out (${c.justification}; ticket ${c.ticket}; expires ${c.expires})`).join("; ")}` : ""}; qualified advertised slices: ${asList(cert.scope?.supportedScope).length ? cert.scope.supportedScope.join(", ") : "none"}`);
  L.push(`- P01 post-rollout verdict: ${cert.p01?.postRollout?.decision ? `${cert.p01.postRollout.decision} (run ${cert.p01.postRollout.runId}, verdict sha256 \`${cert.p01.postRollout.verdictSha256}\`)` : `none accepted (${cert.p01?.postRollout?.status ?? "missing"})`}`);
  L.push(`- requirements: ${cert.requirements?.version ?? "?"} (sha256 \`${cert.requirements?.sha256 ?? "?"}\`); generated ${cert.generatedAt}; evaluator ${cert.evaluator?.mode ?? "?"}${cert.evaluator?.runId ? ` run ${cert.evaluator.runId}` : ""}`);
  L.push(`- evidence age: ${cert.evidenceAge ? `oldest ${cert.evidenceAge.oldest} (${cert.evidenceAge.oldestAgeHours}h)` : "no dated evidence"}`);
  L.push(`- integrity: sha256 \`${cert.integrity?.sha256 ?? "unsealed"}\`${cert.integrity?.hmac ? " + HMAC" : " (unsigned)"}`);
  L.push(`- summary: ${cert.summary?.satisfied}/${cert.summary?.conditions} satisfied, ${cert.summary?.hold} HOLD, ${cert.summary?.blockedRealEnv} BLOCKED_REAL_ENV, ${cert.summary?.notApplicable} not applicable`);
  L.push("");
  if (asList(cert.reasons).length) {
    L.push("Certificate-level reasons:");
    for (const r of cert.reasons) L.push(`- \`${r.code}\` ${r.detail}`);
    L.push("");
  }
  L.push("| condition | status | outcome class | evidence | observed | why (first reasons) |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const c of asList(cert.conditions)) {
    const why = c.reasons.slice(0, maxReasons).map((r) => `\`${r.code}\` ${r.detail}`).join("<br>") + (c.reasons.length > maxReasons ? `<br>(+${c.reasons.length - maxReasons} more)` : "");
    L.push(`| ${cell(c.id)} | ${c.status} | ${c.outcomeClass} | ${cell(c.evidenceClass)} | ${cell(c.observedAt)} | ${cell(why || "—")} |`);
  }
  const journeys = asList(cert.conditions).filter((c) => c.kind === "journey");
  if (journeys.length) {
    L.push("");
    L.push("## Journey checks");
    for (const j of journeys) {
      L.push("");
      L.push(`### ${j.id} — ${j.status}`);
      L.push("");
      L.push("| check | status | evidence (kind: ref → status) |");
      L.push("| --- | --- | --- |");
      for (const ch of asList(j.checks)) L.push(`| ${cell(ch.id)} | ${ch.status} | ${cell(ch.evidence.map((e) => `${e.kind}: ${e.ref ?? "—"} → ${e.status}`).join("; "))} |`);
    }
  }
  const pending = asList(cert.conditions).filter((c) => c.runPackage && c.outcomeClass !== OUTCOME_CLASS.OK);
  if (pending.length) {
    L.push("");
    L.push("## What produces the missing evidence");
    L.push("");
    for (const c of pending) L.push(`- **${c.id}** (${c.status}): ${c.runPackage}`);
  }
  L.push("");
  L.push("This summary is rendered from the certificate object; verify the object itself: `node scripts/release/production-certificate.mjs verify --certificate <file> --expect-sha <sha>`.");
  L.push("");
  return L.join("\n");
}
