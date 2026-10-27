import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { evaluateProductRoute, summarizeProductRoute } from "./model-product-route.mjs";

// =============================================================================
// Model Production Readiness Audit — a read-only, AUTHENTICATED observation.
//
// Exit 0 ("GO") only when every predicate evaluateAudit() checks holds; every
// failed predicate is a sanitized blocker code with an explanation. P03
// (release review 2026-09-23, F3): the previous predicate was "four
// endpoints observed + four summary PASS values", so a constructed report
// with ZERO ready replicas, registryConfigured=false, replica-local state and
// both pools unservable exited 0. The report never carries raw server or
// kubectl output, credentials or dataset content — only allowlisted
// projections.
// =============================================================================

const execute = promisify(execFile);
const SERVICE = "model-serving-svc";
/** The ADR 0024 pools every audit projects (release scopes may require others). */
const MODEL_IDS = ["aivo-tutor", "aivo-reasoner"];
/** The gateway's AIVO_MODEL_FAMILY (model_serving_svc/contracts.py) — pinned by a parity test. */
export const MODEL_FAMILY = Object.freeze([
  "aivo-educore", "aivo-embed", "aivo-rerank", "aivo-safety", "aivo-kt", "aivo-policy",
  "aivo-formative", "aivo-vision", "aivo-asr", "aivo-tts", "aivo-image", "aivo-math", "aivo-code",
  "aivo-tutor", "aivo-reasoner",
]);
const READINESS_KEYS = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];
const OUTCOMES = ["PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"];
const STAGES = ["offline", "shadow", "staging", "canary", "production"];
const TRAFFIC_STAGES = ["canary", "production"];
const EVIDENCE_STATES = ["measured", "synthetic", "missing", "stale"];
const REGISTRY_TABLE = "model-serving-svc.model_deployment_bindings";
/** The gateway's closed registry-failure vocabulary (model_serving_svc/db.py REGISTRY_REASON_CODES). */
export const REGISTRY_REASONS = Object.freeze([
  "registry-database-unconfigured", "registry-database-unreachable", "registry-database-auth-failed",
  "registry-database-missing", "registry-schema-missing", "registry-permission-denied",
  "registry-query-timeout", "registry-pool-exhausted", "registry-query-failed",
]);
/** dependency_readiness.py READINESS_REASON_CODES beyond the registry vocabulary. */
const READINESS_REASONS = ["shared-state-unprovisioned", "dependency-check-overdue"];
const KNOWN_REASONS = new Set([
  ...REGISTRY_REASONS, ...READINESS_REASONS, "scorecard-ledger-unavailable", "truth-record-unavailable",
  "no-servable-traffic-binding", "no-active-traffic-deployment", "never-deployed",
  "serving-not-qualified", "serving-ceiling-active", "image-security-hold",
  "rollback-target-missing", "no-qualified-rollback-target",
  // Serving gate (routes/serving_gate.py).
  "kill-switch-engaged", "kill-switch-state-unavailable", "runtime-unconfigured",
  "runtime-identity-mismatch", "runtime-version-mismatch", "runtime-not-ready",
  "egress-policy-denied", "reason-unrecognized",
]);
/** Reason codes that carry a short closed suffix (``code:token``). */
const SUFFIXED_REASONS = new Set(["scorecard-authority-refused", "runtime-identity-unreachable"]);
/**
 * The gateway's closed authorization vocabulary (workload_identity.py
 * AuthRejected reasons) — a 401/403/503 names WHICH identity check refused
 * the audit, never the message text. Pinned by a parity test.
 */
export const AUTH_REASONS = Object.freeze([
  "algorithm-not-allowed", "aud-required", "audience-foreign", "critical-extension-unsupported",
  "dual-mode-sunset-unconfigured", "exp-required", "iat-required", "issuer-not-trusted",
  "jti-required", "k8s-claims-inconsistent", "key-revoked", "kid-required",
  "malformed-authorization", "malformed-token", "missing-credentials", "replay-cache-full",
  "replay-detected", "replay-store-unavailable", "replay-store-unprovisioned", "scope-not-granted",
  "signature-invalid", "static-credential-unconfigured", "static-mode-refused-in-production",
  "static-token-sunset", "sub-required", "subject-not-granted", "subject-revoked", "token-expired",
  "token-issued-in-future", "token-not-yet-valid", "token-revoked", "token-too-large",
  "token-ttl-too-long", "token-type-not-allowed", "trust-document-invalid", "trust-unconfigured",
  "unknown-auth-mode", "unknown-kid",
]);
/** Server-minted, sanitized correlation id of ONE gateway log line (db.new_correlation_id). */
const CORRELATION_ID = /^msreg-[0-9a-f]{16}$/;
const correlation = (value) => typeof value === "string" && CORRELATION_ID.test(value) ? value : null;
const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
const COMMIT = /^[0-9a-f]{40}$/;
const SAFE_TOKEN = /^[A-Za-z0-9_.:-]{1,128}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** The four audited registry reads (P02's real-Postgres suite parses this table). */
export const ENDPOINTS = Object.freeze({
  health: "/api/model-serving/health",
  readiness: "/api/model-serving/model-program/status/readiness",
  bindings: "/api/model-serving/readiness",
  datasets: "/api/model-serving/model-program/dataset-releases",
});
/** P03: dependency readiness (/readyz) and the serving gate's read half. */
export const SERVING_ENDPOINTS = Object.freeze({
  dependencies: "/api/model-serving/readyz",
  servingGate: "/api/model-serving/serving-gate",
});
/** Routes behind the gateway's ``read`` scope; the other two are probe/health routes. */
const AUTHENTICATED = new Set(["readiness", "bindings", "datasets", "servingGate"]);
/**
 * The evidence document of the post-rollout serving gate CLI
 * (model_serving_svc/serving_gate.py EVIDENCE_KIND) — the ONLY place a
 * synthetic canary transaction is proven. This read-only audit never
 * consumes one, so it never reports a canary as proven.
 */
export const SERVING_GATE_EVIDENCE_KIND = "aivo.model-serving.serving-gate-evidence/1";

/**
 * The report this audit writes (model-readiness.json). The P01 candidate-
 * evidence verifier (candidate-evidence-core.mjs MODEL_AUDIT_KIND) and the P11
 * production certificate consume exactly this kind; a contract test pins the
 * three together so a report-format bump can never silently HOLD every
 * model-scope promotion.
 */
export const AUDIT_REPORT_KIND = "aivo.production-model-audit/2";

// ── Identity (P03 §4) ────────────────────────────────────────────────────────

export const READ_AUDIENCE = "model-serving:read";
export const GITHUB_OIDC_ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIT_WORKFLOW_PATH = ".github/workflows/model-production-readiness.yml";
/** exp - iat ceilings: the trust document's CI issuer entry allows 900 s; a projected SA token 600..3600 s. */
const MAX_ASSERTION_LIFETIME = { "github-oidc": 900, "token-file": 3600 };
/** An assertion this close to expiry is never presented (it could lapse in flight). */
const EXPIRY_MARGIN_SECONDS = 15;
/** Issues after which the assertion is never PRESENTED (it is not a short-lived read-only credential). */
const UNSAFE_IDENTITY_ISSUES = new Set([
  "audit-identity-malformed", "audit-identity-audience-invalid", "audit-identity-lifetime-too-long",
  "audit-identity-expired", "audit-identity-not-yet-valid", "audit-identity-issuer-unexpected",
]);

// ── Release scope (P03 §2) ───────────────────────────────────────────────────

/**
 * What a release claims, and therefore which of the four governance results
 * must be PASS. An approved-stock release serves an UNMODIFIED upstream
 * checkpoint (contracts.py identityKind approved_stock): no derivative
 * training happened, so no training receipt exists to demand — its
 * qualification is the signed stock record the scorecard authority checks
 * (servingQualified / productionAuthorized). realTrainingProven is still
 * observed and reported, never dropped and never turned into PASS.
 *
 * The declared scope is a CLAIM, not a fact: evaluateAudit checks it against
 * the binding identity kind the serving gate reports for every required
 * pool, and waives a result only when every one of them is observed to be
 * served under the kind that waiver belongs to (`servedAs`).
 */
export const RELEASE_SCOPES = Object.freeze({
  "approved-stock": {
    servedAs: "approved_stock",
    requiredDimensions: ["sourceComplete", "servingQualified", "productionAuthorized"],
    notRequired: {
      realTrainingProven: "approved-stock release: an unmodified upstream checkpoint has no derivative-training receipt; its qualification is the signed stock record",
    },
  },
  "aivo-derivative": {
    servedAs: "aivo_derivative",
    requiredDimensions: [...READINESS_KEYS],
    notRequired: {},
  },
});
/** The gateway's binding identity kinds (contracts.py BINDING_IDENTITY_KINDS) — pinned by a parity test. */
export const BINDING_IDENTITY_KINDS = Object.freeze(["aivo_derivative", "approved_stock"]);
const SCOPE_OF_KIND = Object.freeze(Object.fromEntries(
  Object.entries(RELEASE_SCOPES).map(([releaseKind, definition]) => [definition.servedAs, releaseKind]),
));
/** Gateway observations older (or newer) than this relative to the audit are stale. */
const MAX_OBSERVATION_SKEW_MS = 5 * 60 * 1000;
/** operator_status.DEFAULT_EVIDENCE_MAX_AGE_DAYS. */
const MAX_EVIDENCE_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** At most this many evidence items are projected per result (the rest are counted). */
const MAX_EVIDENCE_ITEMS = 64;
/** operator_status `_evidence_item` names: `pod-qualification`, `serving-scorecard:<key>`, … */
const EVIDENCE_NAME = /^[a-z][a-z0-9-]{0,63}(?::[A-Za-z0-9_.-]{1,64})?$/;
/** Top-level directories a committed evidence ref may name (repo-relative, never absolute). */
const EVIDENCE_PATH = /^(?:apps|docs|infra|ml|packages|scripts|services)(?:\/[A-Za-z0-9_.-]{1,128}){1,16}$/;
/** A committed scorecard id (ml/evals/coverage/supported-matrix.json scorecardId). */
const SCORECARD_ID = /^sc-[a-z0-9][a-z0-9.-]{0,95}$/;
/**
 * How the workflow's expected-image lookup ended (AUDIT_MANIFEST_LOOKUP):
 * a missing manifest names WHY, so a GitHub API failure is never reported
 * as "the candidate has no build".
 */
export const MANIFEST_LOOKUP_STATES = Object.freeze([
  "found", "candidate-sha-invalid", "build-lookup-failed", "no-deployable-build", "manifest-download-failed",
]);

const member = (value, choices) => choices.includes(value) ? value : null;
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
const boolean = (value) => typeof value === "boolean" ? value : null;
const instant = (value) => typeof value === "string" && ISO_INSTANT.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
const safeToken = (value) => typeof value === "string" && SAFE_TOKEN.test(value) ? value : null;
const digest = (value) => typeof value === "string" && DIGEST.test(value) ? value : null;

/**
 * The provenance of one evidence item, kept only when it is an identifier
 * of a closed shape: a sha256 digest (a signed receipt), a repo-relative
 * committed evidence path, or a committed scorecard id. Notes, URLs,
 * absolute paths and anything else project to null.
 */
function evidenceRef(value) {
  if (typeof value !== "string") return null;
  if (DIGEST.test(value) || SCORECARD_ID.test(value)) return value;
  if (EVIDENCE_PATH.test(value) && !value.split("/").some((segment) => segment === "." || segment === "..")) return value;
  return null;
}

function reasonCode(value) {
  if (typeof value !== "string") return null;
  if (KNOWN_REASONS.has(value)) return value;
  const [code, suffix, ...rest] = value.split(":");
  if (rest.length === 0 && SUFFIXED_REASONS.has(code) && /^[A-Za-z0-9_.-]{1,64}$/.test(suffix ?? "")) return value;
  return null;
}

function reasons(values) {
  const entries = Array.isArray(values) ? values : [];
  const recognized = entries.map(reasonCode).filter((value) => value !== null);
  return { reasonCodes: [...new Set(recognized)], otherReasonCount: entries.length - recognized.length };
}

/**
 * The gateway's typed unavailable envelope (503): `{detail: {unavailable}}`
 * from the registry-backed routes, `{unavailable}` from invoke. Only the
 * allowlisted reason codes and the correlation id are kept — the id names
 * ONE sanitized server log line (exception class + SQLSTATE), so an operator
 * can find the precise failure without the audit ever carrying it.
 */
function unavailableEnvelope(body) {
  const envelope = body?.detail?.unavailable ?? body?.unavailable;
  if (!envelope || typeof envelope !== "object" || envelope.state !== "unavailable") return null;
  return { ...reasons(envelope.reasonCodes), correlationId: correlation(envelope.correlationId) };
}

/** workload_identity.AuthRejected.detail(): only the closed reason survives. */
function authReason(body) {
  return member(body?.detail?.reason, AUTH_REASONS);
}

export function summarizeResponse(name, httpStatus, body, options = {}) {
  const base = { httpStatus, observation: "INVALID_RESPONSE" };
  if (httpStatus === 401 || httpStatus === 403) {
    return { ...base, observation: "AUTH_REQUIRED", authReason: authReason(body) };
  }
  if (httpStatus === 404) return { ...base, observation: "ENDPOINT_MISSING" };
  if (name === "dependencies" && (httpStatus === 200 || httpStatus === 503)) return summarizeDependencies(base, body);
  if (httpStatus !== 200) {
    if (httpStatus === 503 && body?.detail?.error === "auth_unavailable") {
      return { ...base, observation: "AUTH_UNAVAILABLE", authReason: authReason(body) };
    }
    const unavailable = httpStatus === 503 ? unavailableEnvelope(body) : null;
    // An audited read's untyped failure (main.py AuditedReadGuard): still a
    // 500 and a blocker, but its correlation id names ONE sanitized gateway
    // log line (exception class + frames), so the failure class is findable.
    const internalError = httpStatus === 500 && body?.detail?.error === "internal-error"
      ? { correlationId: correlation(body.detail.correlationId) } : null;
    return {
      ...base, observation: "UNAVAILABLE", ...(unavailable ? { unavailable } : {}), ...(internalError ? { internalError } : {}),
    };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return base;

  if (name === "health") {
    if (body.status !== "ok") return base;
    return {
      ...base,
      observation: "OBSERVED",
      registryConfigured: boolean(body.registryConfigured),
      authMode: member(body.authMode, ["static", "dual", "identity"]),
      replicaLocalState: boolean(body.sharedState?.replicaLocal),
      // Whether the registry answered the kill-switch read at health time
      // (kill_switch.py) — registryConfigured alone only proves a URL is set.
      registryStoreStatus: member(body.sharedState?.killSwitchStoreStatus,
        ["ok", "unavailable", "unprovisioned", "unknown", "process-local"]),
    };
  }
  if (name === "readiness") {
    if (body.kind !== "aivo.operator-status.readiness/1") return base;
    const results = {};
    for (const key of READINESS_KEYS) {
      const result = body.results?.[key];
      if (!result || !OUTCOMES.includes(result.status)) return base;
      const evidence = Object.fromEntries(EVIDENCE_STATES.map((state) => [state, 0]));
      let unknownEvidence = 0;
      const items = Array.isArray(result.evidence) ? result.evidence : [];
      for (const item of items) {
        if (EVIDENCE_STATES.includes(item?.state)) evidence[item.state] += 1;
        else unknownEvidence += 1;
      }
      results[key] = {
        status: result.status,
        derivedStatus: member(result.derivedStatus, OUTCOMES),
        committedStatus: member(result.committedStatus, OUTCOMES),
        ...reasons(result.reasonCodes),
        // Counts of the evidence items by state…
        evidence: { ...evidence, unknown: unknownEvidence },
        // …and WHICH items (P03 §2: "exact authorization evidence"): each
        // item's allowlisted name, state, closed-shape provenance ref
        // (digest / committed path / scorecard id) and time — never its
        // note, and nothing that does not match those shapes.
        evidenceItems: items.slice(0, MAX_EVIDENCE_ITEMS).map((item) => ({
          name: typeof item?.name === "string" && EVIDENCE_NAME.test(item.name) ? item.name : null,
          state: EVIDENCE_STATES.includes(item?.state) ? item.state : "unknown",
          provenance: evidenceRef(item?.provenance),
          asOf: instant(item?.asOf),
        })),
        evidenceItemsOmitted: Math.max(0, items.length - MAX_EVIDENCE_ITEMS),
        evidenceAsOf: instant(result.evidenceAsOf),
      };
    }
    const registryError = body.registryError && typeof body.registryError === "object"
      ? {
        reasonCode: member(body.registryError.reasonCode, REGISTRY_REASONS),
        correlationId: correlation(body.registryError.correlationId),
      }
      : null;
    return {
      ...base,
      observation: "OBSERVED",
      observedAt: instant(body.observedAt),
      registry: member(body.registry, [REGISTRY_TABLE, "unconfigured", "unavailable"]),
      registryError,
      results,
      campaigns: {
        total: count(body.campaigns?.total),
        completedWithReceipt: count(body.campaigns?.completedWithReceipt),
        eligibleCandidates: count(body.campaigns?.eligibleCandidates),
      },
    };
  }
  if (name === "bindings") {
    if (!Array.isArray(body.models) || body.models.some((model) => !model || typeof model !== "object")) return base;
    const pools = [...new Set([...MODEL_IDS, ...(options.pools ?? []).filter((id) => MODEL_FAMILY.includes(id))])];
    return {
      ...base,
      observation: "OBSERVED",
      observedAt: instant(body.observedAt),
      reportedModels: body.models.length,
      pools: pools.map((modelId) => {
        const model = body.models.find((entry) => entry.modelId === modelId);
        return {
          modelId,
          reported: Boolean(model),
          servable: boolean(model?.servable),
          totalBindings: count(model?.observed?.totalBindings),
          trafficStage: member(model?.observed?.activeTraffic?.stage, TRAFFIC_STAGES),
          rollbackRecorded: model?.observed?.activeTraffic
            ? Boolean(model.observed.activeTraffic.rollbackDeploymentId) : null,
          // The signed serving ceiling the gateway enforces for this pool;
          // capped below canary it is explicitly outside any learner-traffic scope.
          ceiling: model?.ceiling && typeof model.ceiling === "object"
            ? {
              name: /^[a-z_]{1,40}$/.test(String(model.ceiling.name ?? "")) ? model.ceiling.name : null,
              maxStage: member(model.ceiling.maxStage, STAGES),
            }
            : null,
          ...reasons(model?.reasonCodes),
        };
      }),
    };
  }
  if (name === "datasets") {
    if (!Array.isArray(body.releases) || body.releases.some((release) => !release || typeof release !== "object")) return base;
    const statusCounts = {};
    for (const release of body.releases) {
      const status = member(release.status, ["released", "active", "superseded", "rolled_back", "revoked", "deleted"]) ?? "unknown";
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    }
    return {
      ...base,
      observation: "OBSERVED",
      releaseCount: body.releases.length,
      statusCounts,
      learnerDataTrainingAuthorization: "not-established-by-this-audit",
    };
  }
  if (name === "servingGate") return summarizeServingGate(base, body, options.pools ?? []);
  return base;
}

/** GET /readyz (dependency_readiness.py): 200 ready / 503 not-ready, closed shape. */
function summarizeDependencies(base, body) {
  if (!body || typeof body !== "object" || body.kind !== "aivo.model-serving.dependency-readiness/1") return base;
  const ready = base.httpStatus === 200 && body.status === "ready";
  if (!ready && !(base.httpStatus === 503 && body.status === "not-ready")) return base;
  const check = (value) => typeof value === "string" && (value === "ok" || value === "not-checked"
    || ["unprovisioned", "unavailable", "process-local"].includes(value) || KNOWN_REASONS.has(value)) ? value : null;
  const projected = reasons(body.reasonCodes);
  const checks = {
    registry: check(body.checks?.registry),
    schema: check(body.checks?.schema),
    sharedState: check(body.checks?.sharedState),
  };
  // A "ready" that its own document contradicts — failure reasons, or a
  // check that is anything but "ok" (e.g. registry-database-unreachable,
  // sharedState unprovisioned, not-checked) — is not an observation of
  // readiness: nothing from it is trusted, and the audit names why.
  if (ready && (projected.reasonCodes.length > 0 || projected.otherReasonCount > 0)) {
    return { ...base, contradiction: "ready-with-reasons" };
  }
  if (ready && Object.values(checks).some((value) => value !== "ok")) {
    return { ...base, contradiction: "ready-with-failing-checks" };
  }
  return {
    ...base,
    observation: ready ? "OBSERVED" : "NOT_READY",
    ready,
    checkedAt: instant(body.checkedAt),
    checks,
    ...projected,
    correlationId: correlation(body.correlationId),
  };
}

/** GET /serving-gate (routes/serving_gate.py): per required pool, derived facts only. */
function summarizeServingGate(base, body, pools) {
  if (body.kind !== "aivo.model-serving.serving-gate/1" || !Array.isArray(body.pools)
    || !Array.isArray(body.requiredPools)) return base;
  // The gate must answer for EXACTLY the pools the audit asked about.
  if (body.requiredPools.length !== pools.length || body.requiredPools.some((id, i) => id !== pools[i])) return base;
  const projected = [];
  for (const modelId of pools) {
    const pool = body.pools.find((entry) => entry?.modelId === modelId);
    if (!pool || typeof pool !== "object") return base;
    const binding = pool.binding && typeof pool.binding === "object" ? pool.binding : null;
    const identity = pool.runtimeIdentity && typeof pool.runtimeIdentity === "object" ? pool.runtimeIdentity : {};
    projected.push({
      modelId,
      decision: member(pool.decision, ["PASS", "HOLD"]),
      servable: boolean(pool.servable),
      deploymentId: binding ? safeToken(binding.deploymentId) : null,
      artifactDigest: binding ? digest(binding.artifactDigest) : null,
      stage: binding ? member(binding.stage, TRAFFIC_STAGES) : null,
      identityKind: binding ? member(binding.identityKind, BINDING_IDENTITY_KINDS) : null,
      runtimeIdentity: member(identity.status, ["accepted", "mismatch", "unverified", "not-probed"]),
      runtimeReportedDigest: digest(identity.reportedDigest),
      killSwitch: member(pool.killSwitch, ["clear", "engaged", "state-unavailable"]),
      ceiling: pool.ceiling && typeof pool.ceiling === "object"
        ? { maxStage: member(pool.ceiling.maxStage, STAGES) } : null,
      ...reasons(pool.reasonCodes),
    });
  }
  return {
    ...base,
    observation: "OBSERVED",
    observedAt: instant(body.observedAt),
    decision: member(body.decision, ["PASS", "HOLD"]),
    pools: projected,
    // What was OBSERVED about the canary, never a claim of proof: the gate's
    // read route makes no invoke (it reports `observedHere: false`), and this
    // audit consumes no serving-gate evidence document. Proof of a synthetic
    // canary transaction is the CLI's evidence document — a separate input.
    canaryTransaction: {
      observedByThisAudit: false,
      gateReportedObservedHere: boolean(body.canaryTransaction?.observedHere),
      requiredEvidence: SERVING_GATE_EVIDENCE_KIND,
    },
  };
}

const IMAGE = /^ghcr\.io\/artpromedia\/[a-z0-9._/-]+(?::[a-zA-Z0-9._-]+|@sha256:[a-f0-9]{64})$/;

function imageParts(image) {
  if (typeof image !== "string" || !IMAGE.test(image)) return null;
  const at = image.indexOf("@");
  if (at >= 0) return { repository: image.slice(0, at), digest: image.slice(at + 1), tag: null };
  const colon = image.lastIndexOf(":");
  return { repository: image.slice(0, colon), digest: null, tag: image.slice(colon + 1) };
}

/**
 * The Deployment's rollout conditions as two closed values (never the
 * condition messages). ProgressDeadlineExceeded is the reason
 * `kubectl rollout status` treats as a failed rollout; ReplicaFailure=True
 * means the controller cannot create pods (quota, admission).
 *
 * UNKNOWN is null, never false (P03 review): a reconciled Deployment always
 * carries a Progressing condition, so a missing or malformed
 * `status.conditions`, or no Progressing entry with a reason, means the
 * observation does not say whether the rollout failed — `rollout-conditions-
 * unknown`, not "did not fail". ReplicaFailure is added by the controller
 * only while it fails, so its absence from a well-formed list is false.
 */
function rolloutConditions(status) {
  if (!Array.isArray(status?.conditions)) return { progressDeadlineExceeded: null, replicaFailure: null };
  const conditions = status.conditions;
  const find = (type) => conditions.find((condition) => condition?.type === type);
  const progressing = find("Progressing");
  const failure = find("ReplicaFailure");
  return {
    progressDeadlineExceeded: typeof progressing?.reason === "string" && progressing.reason.length > 0
      ? progressing.reason === "ProgressDeadlineExceeded" : null,
    replicaFailure: failure === undefined ? false
      : ["True", "False"].includes(failure?.status) ? failure.status === "True" : null,
  };
}

export function summarizeDeployment(deployment) {
  const containers = deployment.spec?.template?.spec?.containers ?? [];
  const images = containers.map((container) => container?.image);
  const gateway = containers.find((container) => container?.name === SERVICE);
  // Kubernetes omits a zero status count, hence `?? 0`; a present but
  // malformed value projects to null (unknown), never to a count.
  return {
    desiredReplicas: count(deployment.spec?.replicas),
    // status.replicas: every non-terminated pod of EVERY ReplicaSet — old
    // pods still in the Service included (updatedReplicas counts only the
    // current template's).
    totalReplicas: count(deployment.status?.replicas ?? 0),
    readyReplicas: count(deployment.status?.readyReplicas ?? 0),
    availableReplicas: count(deployment.status?.availableReplicas ?? 0),
    updatedReplicas: count(deployment.status?.updatedReplicas ?? 0),
    unavailableReplicas: count(deployment.status?.unavailableReplicas ?? 0),
    ...rolloutConditions(deployment.status),
    generation: count(deployment.metadata?.generation),
    observedGeneration: count(deployment.status?.observedGeneration),
    images: images.filter((image) => imageParts(image) !== null),
    // Only an allowlisted image string is ever repeated; anything else is counted.
    unrecognizedImageCount: images.filter((image) => imageParts(image) === null).length,
    gatewayImage: gateway ? imageParts(gateway.image) : null,
    gatewayContainer: gateway ? (imageParts(gateway.image) ? "recognized" : "unrecognized-image") : "absent",
  };
}

// ── Evaluation ───────────────────────────────────────────────────────────────

/** Why each blocker family prevents GO — rendered into summary.md next to the code. */
const EXPLANATIONS = [
  ["cluster-", "The canonical Deployment/Service could not be read with the selected kubeconfig."],
  ["deploy-held:", "The canonical deploy HOLDS this service until the named operator prerequisite exists."],
  ["deployment-unobserved", "No Deployment was observed, so no replica can be proven."],
  ["replicas-absent", "The Deployment asks for zero (or an unknown number of) replicas."],
  ["replicas-not-ready", "Fewer replicas are Ready than desired (ready/desired) — including zero."],
  ["replicas-unavailable", "Fewer replicas are Available than desired, or the controller counts unavailable replicas."],
  ["rollout-incomplete", "Not every replica runs the current pod template (updatedReplicas < desired)."],
  ["rollout-generation-", "The controller has not observed the current Deployment generation (stale rollout)."],
  ["rollout-old-replicas-pending:", "Pods of an older ReplicaSet (older image or pod template) still exist and can still serve in the Service."],
  ["rollout-updated-unavailable", "Not every pod of the current template is Available (availableReplicas < updatedReplicas)."],
  ["rollout-replica-surplus:", "More pods exist than desired (total/desired): the Deployment is still scaling, not in a steady state."],
  ["rollout-status-inconsistent", "The Deployment status counts contradict each other (fewer pods than updated or Ready pods)."],
  ["rollout-replicas-unknown", "The Deployment status does not give a usable total pod count (status.replicas)."],
  ["rollout-progress-deadline-exceeded", "The rollout exceeded its progress deadline (Progressing=ProgressDeadlineExceeded): a failed rollout."],
  ["rollout-replica-failure", "The controller cannot create the Deployment's pods (ReplicaFailure=True)."],
  ["rollout-conditions-unknown", "The observation does not say whether the rollout failed (progress deadline, replica failure)."],
  ["expected-image-digest-missing:build-lookup-failed", "The GitHub API lookup of the candidate's Build & Publish runs failed "
    + "(authentication, rate limit, outage), so the expected image is unknown — this does NOT mean the candidate has no build."],
  ["expected-image-digest-missing:no-deployable-build", "No successful Build & Publish run for the candidate carries both "
    + "release-manifest and agent-certification-scorecard (the run Deploy — Production would promote)."],
  ["expected-image-digest-missing", "The release candidate's expected image digest is unknown, so the running image cannot be matched."],
  ["source-mapping-", "The candidate SHA and its release manifest do not form a verified source → image mapping."],
  ["expected-identity-invalid", "The release manifest's model-serving entry is malformed."],
  ["image-", "The running gateway image is not the candidate's digest-pinned image."],
  ["release-scope-contradiction:", "The declared release scope contradicts the identity kind the gateway serves for a required pool "
    + "(a stock scope cannot waive a derivative's training receipt; a derivative scope needs a derivative pool)."],
  ["release-scope-unverified:", "The serving gate did not report a known identity kind for this required pool, so the declared "
    + "scope cannot be verified and nothing is waived."],
  ["release-scope-not-committed:", "The declared scope is not the COMMITTED release scope (scripts/ci/production-release-scope.json "
    + "model): an audit of another kind or other pools is a diagnostic, never release evidence — dispatch with release_scope/required_pools = committed."],
  ["release-scope-committed-unavailable", "The committed release scope (scripts/ci/production-release-scope.json model) is missing or "
    + "invalid, so no audit can be the release's — fix the reviewed scope file."],
  ["release-scope-", "The release scope (kind + required pools) is missing or invalid; no implied scope can pass."],
  ["audit-identity-", "The audit's read-only workload identity is missing, unusable or not bound to this workflow."],
  ["gateway-auth-mode:", "The gateway does not run in an identity-verifying auth mode (dual or identity)."],
  ["endpoint-auth-", "The gateway refused the audit's read (401/403/auth unavailable) — named by its closed reason."],
  ["endpoint-missing:", "The audited route is not served by the running image."],
  ["endpoint-unavailable:", "The gateway answered its typed unavailable envelope (reason + correlation id in the report)."],
  ["endpoint-unreachable:", "No HTTP response arrived (timeout, refused redirect, lost tunnel)."],
  ["endpoint-http-error:", "The gateway answered an untyped error status (e.g. 500). A 500 from an audited read of the "
    + "fixed gateway carries internalError.correlationId: grep the pod logs of ALL replicas for it (exception class + frames)."],
  ["endpoint-schema-invalid:", "The response did not match the endpoint's schema; nothing from it is trusted."],
  ["endpoint-not-attempted:", "The read was not sent (no usable identity, or the assertion expired first)."],
  ["endpoint-unobserved:", "The endpoint was never observed in this report."],
  ["service-not-ready:", "The gateway's dependency readiness (/readyz) is not ready — the replica must not be in the Service."],
  ["registry-unconfigured", "The gateway has no registry (registryConfigured=false)."],
  ["registry-configuration-unknown", "The gateway did not say whether a registry is configured."],
  ["shared-state-", "Cross-replica state is replica-local or unknown: kill switch and replay protection are not cluster-wide."],
  ["registry-store:", "The shared kill-switch store did not answer 'ok' at health time."],
  ["registry-state:", "Operator readiness did not read the registry (unconfigured/unavailable)."],
  ["registry-error:", "Operator readiness reported a typed registry failure."],
  ["summary-result-missing:", "A governance result is missing from the readiness document."],
  ["dimension-not-pass:", "A governance result the release scope requires is not PASS."],
  ["summary-contradiction:dependencies:", "The dependency readiness document answers \"ready\" while its own reasons or "
    + "checks report a failure (or a check that was not made); nothing from it is trusted."],
  ["summary-contradiction:serving-gate:", "The serving gate reports a required pool PASS that its own row contradicts: "
    + "reasons, not servable, kill switch not clear, no traffic binding (deployment id / digest / traffic stage), "
    + "or an accepted runtime identity whose reported digest is not the binding's."],
  ["summary-contradiction:", "The readiness summary contradicts its own derivation or the observed serving state."],
  ["evidence-future-dated:", "Evidence is dated after the observation (beyond clock skew): contradictory or tampered, never fresh."],
  ["evidence-", "Required evidence is stale, missing, synthetic or unknown, or an observation is out of date."],
  ["required-pool-", "A pool the release requires is missing, unservable, below a traffic stage or capped by its signed ceiling."],
  ["serving-gate-hold", "The serving gate's read half is HOLD for the required pools."],
  ["serving-pool-hold:", "A required pool is HOLD at the serving gate (first reason shown)."],
  ["runtime-identity-unaccepted:", "The runtime's own identity claim was not accepted for a required pool."],
  ["audit-observation-time-missing", "The report carries no observation time; its freshness cannot be judged."],
];

export function explainBlocker(code) {
  if (code.startsWith("product-route-")) return "ai-svc's deployed learner route is not qualified for the committed tutor pool; this read-only config observation cannot replace a real learner route receipt.";
  const match = EXPLANATIONS.find(([prefix]) => code === prefix || code.startsWith(prefix));
  return match ? match[1] : "Unrecognized blocker — treated as HOLD.";
}

function endpointBlockers(name, summary) {
  switch (summary?.observation) {
    case "OBSERVED":
      return [];
    case "AUTH_REQUIRED":
      return [`endpoint-auth-refused:${name}:${summary.httpStatus}:${summary.authReason ?? "unknown"}`];
    case "AUTH_UNAVAILABLE":
      return [`endpoint-auth-unavailable:${name}:${summary.authReason ?? "unknown"}`];
    case "ENDPOINT_MISSING":
      return [`endpoint-missing:${name}`];
    case "NOT_READY":
      return summary.reasonCodes?.length
        ? summary.reasonCodes.map((code) => `service-not-ready:${code}`) : ["service-not-ready:unknown"];
    case "NOT_ATTEMPTED":
      return [`endpoint-not-attempted:${name}:${summary.failure ?? "unknown"}`];
    case "UNAVAILABLE":
      if (summary.unavailable) {
        const codes = summary.unavailable.reasonCodes?.length ? summary.unavailable.reasonCodes : ["unknown"];
        return codes.map((code) => `endpoint-unavailable:${name}:${code}`);
      }
      if (summary.failure) return [`endpoint-unreachable:${name}:${summary.failure}`];
      return [`endpoint-http-error:${name}:${summary.httpStatus ?? "none"}`];
    case "INVALID_RESPONSE":
      if (summary.contradiction) return [`summary-contradiction:${name}:${summary.contradiction}`];
      return [`endpoint-schema-invalid:${name}:${summary.httpStatus ?? "none"}`];
    default:
      return [`endpoint-unobserved:${name}`];
  }
}

function stale(observedAt, reference, now) {
  const at = Date.parse(observedAt ?? "");
  if (Number.isNaN(at)) return true;
  return at < reference - MAX_OBSERVATION_SKEW_MS || at > now + MAX_OBSERVATION_SKEW_MS;
}

/**
 * The GO predicate. Every observation the report carries is checked; each
 * failure is a sanitized blocker code (explainBlocker says why it blocks).
 * Pure: works on a hand-built report as well as a collected one, and a
 * missing section is itself a blocker — nothing absent is ever read as fine.
 */
export function evaluateAudit(report, { now = Date.now() } = {}) {
  const blockers = [...(Array.isArray(report?.blockers) ? report.blockers : [])];
  const push = (code) => blockers.push(code);
  const endpoints = report?.endpoints ?? {};
  const reference = Date.parse(report?.observedAt ?? "");
  if (Number.isNaN(reference)) push("audit-observation-time-missing");

  // Release scope — explicit, never implied.
  const scope = report?.scope;
  const definition = Object.hasOwn(RELEASE_SCOPES, scope?.releaseKind ?? "") ? RELEASE_SCOPES[scope.releaseKind] : null;
  const requiredPools = Array.isArray(scope?.requiredPools) ? scope.requiredPools : [];
  if (requiredPools.includes("aivo-tutor")) blockers.push(...evaluateProductRoute(report?.productRoute));
  if (!definition) push("release-scope-undefined");
  if (requiredPools.length === 0 || requiredPools.some((id) => !MODEL_FAMILY.includes(id))
    || new Set(requiredPools).size !== requiredPools.length) push("release-scope-invalid:required-pools");

  // …and a claim, checked against what the gateway SERVES (P03 review): the
  // serving gate reports each required pool's binding identity kind. A kind
  // the scope does not cover contradicts it; an unknown kind (no binding,
  // gate unobserved, value outside the vocabulary) leaves it unverified.
  const gate = endpoints.servingGate?.observation === "OBSERVED" ? endpoints.servingGate : null;
  const served = requiredPools.map((id) => ({
    id, kind: member(gate?.pools?.find((entry) => entry?.modelId === id)?.identityKind, BINDING_IDENTITY_KINDS),
  }));
  for (const { id, kind } of served) {
    if (kind === null) push(`release-scope-unverified:${id}`);
    else if (definition?.servedAs === "approved_stock" && kind !== "approved_stock") push(`release-scope-contradiction:${id}:${kind}`);
  }
  if (definition?.servedAs === "aivo_derivative" && served.length > 0 && served.every(({ kind }) => kind === "approved_stock")) {
    push("release-scope-contradiction:aivo-derivative:no-derivative-pool");
  }
  // The results that must PASS: the declared scope's, plus every served
  // kind's own; a waiver survives only when every required pool's kind was
  // observed — otherwise the strictest scope (all four) applies.
  const required = new Set(definition?.requiredDimensions ?? READINESS_KEYS);
  if (served.length === 0 || served.some(({ kind }) => kind === null)) READINESS_KEYS.forEach((key) => required.add(key));
  for (const { kind } of served) {
    if (kind) RELEASE_SCOPES[SCOPE_OF_KIND[kind]].requiredDimensions.forEach((key) => required.add(key));
  }
  const requiredDimensions = READINESS_KEYS.filter((key) => required.has(key));

  // Authenticated observation: an anonymous or withheld read is never GO.
  const mode = report?.access?.mode;
  if (mode !== "workload-identity" && !blockers.some((code) => code.startsWith("audit-identity-"))) {
    push(mode === "withheld" ? "audit-identity-withheld" : "audit-identity-unconfigured");
  }

  // Deployment: installed, fully rolled out, every replica ready and available.
  const d = report?.deployment;
  if (!d) {
    push("deployment-unobserved");
  } else {
    const desired = d.desiredReplicas;
    if (!Number.isSafeInteger(desired) || desired < 1) push("replicas-absent");
    const wanted = Number.isSafeInteger(desired) && desired > 0 ? desired : 1;
    if (!(d.readyReplicas >= wanted)) push(`replicas-not-ready:${count(d.readyReplicas) ?? "unknown"}/${count(desired) ?? "unknown"}`);
    if (!(d.availableReplicas >= wanted) || d.unavailableReplicas !== 0) push("replicas-unavailable");
    if (!(d.updatedReplicas >= wanted)) push("rollout-incomplete");
    if (count(d.generation) === null || count(d.observedGeneration) === null) push("rollout-generation-unknown");
    else if (d.observedGeneration < d.generation) push("rollout-generation-stale");
    // `kubectl rollout status` semantics (P03 review): the rollout is done
    // only when no pod of an older ReplicaSet remains, every updated pod is
    // available, and the Progressing condition has not timed out. The chart
    // rolls with maxUnavailable 0 / maxSurge 25%, so "updated = ready =
    // available = desired" is routinely true while an OLD pod still serves.
    const total = count(d.totalReplicas);
    const updated = count(d.updatedReplicas);
    if (total === null) push("rollout-replicas-unknown");
    else if (updated !== null) {
      if (total > updated) push(`rollout-old-replicas-pending:${total - updated}`);
      else if (total < updated || !(total >= d.readyReplicas)) push("rollout-status-inconsistent");
      else if (Number.isSafeInteger(desired) && desired > 0 && total > desired) push(`rollout-replica-surplus:${total}/${desired}`);
    }
    if (updated !== null && !(d.availableReplicas >= updated)) push("rollout-updated-unavailable");
    if (typeof d.progressDeadlineExceeded !== "boolean" || typeof d.replicaFailure !== "boolean") push("rollout-conditions-unknown");
    if (d.progressDeadlineExceeded === true) push("rollout-progress-deadline-exceeded");
    if (d.replicaFailure === true) push("rollout-replica-failure");
  }

  // Exact image ↔ source identity.
  const expected = report?.expected;
  if (!digest(expected?.imageDigest)) push("expected-image-digest-missing");
  if (!COMMIT.test(String(expected?.sourceSha ?? ""))) push("source-mapping-missing");
  for (const code of Array.isArray(expected?.blockers) ? expected.blockers : []) push(code);
  if (d) {
    const image = d.gatewayImage;
    if (!image) push("image-unrecognized");
    else if (!image.digest) push("image-not-digest-pinned");
    else if (digest(expected?.imageDigest) && (image.digest !== expected.imageDigest
      || image.repository !== expected.repository)) push("image-unexpected");
    if (d.unrecognizedImageCount > 0) push("image-unrecognized");
  }

  // Every endpoint observed; a refusal or failure is always a named blocker.
  for (const name of [...Object.keys(ENDPOINTS), ...Object.keys(SERVING_ENDPOINTS)]) {
    for (const code of endpointBlockers(name, endpoints[name])) push(code);
  }

  const health = endpoints.health;
  if (health?.observation === "OBSERVED") {
    if (health.registryConfigured === false) push("registry-unconfigured");
    else if (health.registryConfigured !== true) push("registry-configuration-unknown");
    if (health.replicaLocalState === true) push("shared-state-replica-local");
    else if (health.replicaLocalState !== false) push("shared-state-unknown");
    if (health.registryStoreStatus !== "ok") push(`registry-store:${health.registryStoreStatus ?? "unknown"}`);
    if (!["dual", "identity"].includes(health.authMode)) push(`gateway-auth-mode:${health.authMode ?? "unknown"}`);
  }

  const dependencies = endpoints.dependencies;
  const serviceReady = dependencies?.observation === "OBSERVED" && dependencies.ready === true ? "READY"
    : dependencies?.observation === "NOT_READY" ? "NOT_READY" : "UNKNOWN";

  const bindings = endpoints.bindings?.observation === "OBSERVED" ? endpoints.bindings : null;
  const bindingPool = (id) => bindings?.pools?.find((pool) => pool.modelId === id) ?? null;
  const readiness = endpoints.readiness?.observation === "OBSERVED" ? endpoints.readiness : null;
  if (readiness) {
    if (readiness.registry !== REGISTRY_TABLE) push(`registry-state:${readiness.registry ?? "unknown"}`);
    if (readiness.registryError) push(`registry-error:${readiness.registryError.reasonCode ?? "unknown"}`);
    if (health?.observation === "OBSERVED" && health.registryConfigured === false && readiness.registry === REGISTRY_TABLE) {
      push("summary-contradiction:registry-configured");
    }
    if (!Number.isNaN(reference) && stale(readiness.observedAt, reference, now)) push("evidence-stale:readiness-observation");
    for (const key of READINESS_KEYS) {
      const result = readiness.results?.[key];
      if (!result) {
        push(`summary-result-missing:${key}`);
        continue;
      }
      const required = requiredDimensions.includes(key);
      if (required && result.status !== "PASS") push(`dimension-not-pass:${key}:${result.status}`);
      if (result.status !== "PASS") continue;
      // A PASS must be what the gateway itself derived AND what the committed
      // record says (status = worst(committed, derived)), with no reasons.
      if (result.derivedStatus !== "PASS") push(`summary-contradiction:${key}:derived-${result.derivedStatus ?? "unknown"}`);
      if (result.committedStatus !== "PASS") push(`summary-contradiction:${key}:committed-${result.committedStatus ?? "unknown"}`);
      if (result.reasonCodes?.length || result.otherReasonCount) push(`summary-contradiction:${key}:reasons-on-pass`);
      if (readiness.registry !== REGISTRY_TABLE) push(`summary-contradiction:${key}:pass-without-registry`);
      if (!required) continue;
      const evidence = result.evidence ?? {};
      if (!evidence.measured) push(`evidence-missing:${key}`);
      if (evidence.missing) push(`evidence-missing:${key}`);
      if (evidence.stale) push(`evidence-stale:${key}`);
      if (evidence.synthetic) push(`evidence-synthetic:${key}`);
      if (evidence.unknown) push(`evidence-unknown:${key}`);
      const asOf = Date.parse(result.evidenceAsOf ?? "");
      if (Number.isNaN(asOf) || (!Number.isNaN(reference) && reference - asOf > MAX_EVIDENCE_AGE_MS)) push(`evidence-stale:${key}`);
      // Freshness is two-sided (P03 review): evidence dated AFTER the
      // observation is contradictory or tampered with — never "fresh", and
      // it could otherwise never expire. The same bound applies to every
      // item's own time.
      const future = (value) => !Number.isNaN(reference) && Date.parse(value ?? "") > reference + MAX_OBSERVATION_SKEW_MS;
      if (future(result.evidenceAsOf) || (result.evidenceItems ?? []).some((item) => future(item?.asOf))) {
        push(`evidence-future-dated:${key}`);
      }
    }
    if (readiness.results?.productionAuthorized?.status === "PASS"
      && !requiredPools.some((id) => bindingPool(id)?.servable === true)) {
      push("summary-contradiction:production-authorized-without-servable-pool");
    }
  }

  if (bindings) {
    if (!Number.isNaN(reference) && stale(bindings.observedAt, reference, now)) push("evidence-stale:bindings-observation");
    for (const id of requiredPools) {
      const pool = bindingPool(id);
      if (!pool || !pool.reported) {
        push(`required-pool-missing:${id}`);
        continue;
      }
      if (pool.servable !== true) push(`required-pool-unservable:${id}`);
      if (!pool.trafficStage) push(`required-pool-no-traffic-stage:${id}`);
      const cap = STAGES.indexOf(pool.ceiling?.maxStage);
      if (pool.ceiling && (cap < 0 || cap < STAGES.indexOf("canary"))) push(`required-pool-ceiling:${id}`);
    }
  }

  if (gate) {
    if (!Number.isNaN(reference) && stale(gate.observedAt, reference, now)) push("evidence-stale:serving-gate-observation");
    if (gate.decision !== "PASS") push("serving-gate-hold");
    for (const id of requiredPools) {
      const pool = gate.pools?.find((entry) => entry.modelId === id);
      if (!pool) {
        push(`required-pool-missing:${id}`);
        continue;
      }
      if (pool.decision !== "PASS") push(`serving-pool-hold:${id}:${pool.reasonCodes?.[0] ?? "unknown"}`);
      if (pool.runtimeIdentity !== "accepted") push(`runtime-identity-unaccepted:${id}:${pool.runtimeIdentity ?? "unknown"}`);
      if (pool.decision === "PASS") {
        // A PASS row must carry the facts a PASS is made of (P03 review):
        // no reasons, servable, lever clear, an actual TRAFFIC binding
        // (deployment id + artifact digest + canary/production stage — the
        // projection nulls anything else), and an accepted runtime identity
        // that reported exactly the binding's digest.
        const contradictions = [];
        if (pool.reasonCodes?.length || pool.otherReasonCount) contradictions.push("reasons-on-pass");
        if (pool.servable !== true) contradictions.push("not-servable");
        if (pool.killSwitch !== "clear") contradictions.push("kill-switch");
        if (!pool.deploymentId || !pool.artifactDigest) contradictions.push("no-binding");
        if (!pool.stage) contradictions.push("no-traffic-stage");
        if (pool.runtimeIdentity === "accepted" && (!pool.artifactDigest || pool.runtimeReportedDigest !== pool.artifactDigest)) {
          contradictions.push("runtime-digest-differs");
        }
        for (const code of contradictions) push(`summary-contradiction:serving-gate:${id}:${code}`);
      }
      if (pool.decision === "PASS" && bindingPool(id) && bindingPool(id).servable !== true) {
        push(`summary-contradiction:serving-gate-vs-bindings:${id}`);
      }
    }
    // The gate's read route never runs an invoke; a document claiming it
    // observed a canary contradicts its own contract.
    if (gate.canaryTransaction?.gateReportedObservedHere === true) push("summary-contradiction:serving-gate:canary-claimed");
  }
  const unique = [...new Set(blockers)];
  const servingBlocker = /^(serving-|runtime-identity-|required-pool-|summary-contradiction:serving-gate|evidence-stale:serving-gate)/;
  // servingReadHalf: what the serving gate's READ route shows (pools,
  // bindings, ceilings, kill switch, runtime identities). It is never canary
  // proof: canaryTransaction is NOT_OBSERVED because this audit consumes no
  // serving-gate evidence document (python -m model_serving_svc.serving_gate
  // produces it; traffic activation requires it separately).
  const servingReadHalf = !gate ? "UNKNOWN"
    : gate.decision === "PASS" && !unique.some((code) => servingBlocker.test(code)) ? "PASS" : "HOLD";
  // requiredDimensions: the governance results this verdict demanded PASS
  // (the verified scope's); all four are always reported in the endpoints.
  return {
    decision: unique.length === 0 ? "GO" : "HOLD",
    serviceReady,
    servingReadHalf,
    canaryTransaction: "NOT_OBSERVED",
    requiredDimensions,
    blockers: unique,
  };
}

export function auditExitCode(report, options) {
  return evaluateAudit(report, options).decision === "GO" ? 0 : 2;
}

// ── Scope, expected identity, identity acquisition ───────────────────────────

/**
 * The release scope from explicit inputs; a missing or invalid one is a
 * blocker, never a default. What the operator DECLARED is kept under
 * `declared*` names: the declaration is a claim evaluateAudit checks
 * against the served identity kinds, and it may refuse a declared waiver —
 * {@link applyVerdictToScope} then records what was actually applied.
 */
export function resolveScope(env = process.env, { committed } = {}) {
  // `committed` (the reviewed production-release-scope.json model block,
  // {releaseKind, requiredPools} | null when absent/invalid) is supplied by
  // the workflow entry point. The dispatch keyword `committed` selects it;
  // an explicit declaration is still accepted as a CLAIM but, when it is not
  // the committed scope, it is a blocker: such an audit is a diagnostic,
  // never release evidence (P01 refuses it as model-scope-mismatch too).
  const useCommitted = (value) => committed !== undefined && String(value ?? "").trim() === COMMITTED_SCOPE_KEYWORD;
  const kindInput = useCommitted(env.AUDIT_RELEASE_SCOPE) ? committed?.releaseKind ?? "" : env.AUDIT_RELEASE_SCOPE ?? "";
  const releaseKind = Object.hasOwn(RELEASE_SCOPES, kindInput) ? kindInput : null;
  const raw = useCommitted(env.AUDIT_REQUIRED_POOLS) ? [...(committed?.requiredPools ?? [])]
    : String(env.AUDIT_REQUIRED_POOLS ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
  const requiredPools = raw.filter((id) => MODEL_FAMILY.includes(id));
  const scope = {
    releaseKind,
    requiredPools: [...new Set(requiredPools)],
    declaredRequiredDimensions: releaseKind ? [...RELEASE_SCOPES[releaseKind].requiredDimensions] : [...READINESS_KEYS],
    declaredNotRequired: releaseKind ? { ...RELEASE_SCOPES[releaseKind].notRequired } : {},
    unrecognizedPoolCount: raw.length - requiredPools.length,
  };
  const blockers = [];
  if (!releaseKind) blockers.push("release-scope-undefined");
  if (raw.length === 0 || scope.unrecognizedPoolCount > 0 || scope.requiredPools.length !== raw.length) {
    blockers.push("release-scope-invalid:required-pools");
  }
  if (committed !== undefined) {
    scope.source = {
      releaseKind: useCommitted(env.AUDIT_RELEASE_SCOPE) ? "committed" : "dispatch",
      requiredPools: useCommitted(env.AUDIT_REQUIRED_POOLS) ? "committed" : "dispatch",
    };
    scope.committed = committed ? { releaseKind: committed.releaseKind, requiredPools: [...committed.requiredPools] } : null;
    if (!committed) blockers.push("release-scope-committed-unavailable");
    else {
      if (releaseKind !== committed.releaseKind) blockers.push("release-scope-not-committed:release-kind");
      const same = scope.requiredPools.length === committed.requiredPools.length
        && scope.requiredPools.every((id) => committed.requiredPools.includes(id));
      if (!same) blockers.push("release-scope-not-committed:required-pools");
    }
  }
  return { scope, blockers };
}

/** The dispatch value that selects the committed scope (the workflow default). */
export const COMMITTED_SCOPE_KEYWORD = "committed";
/** The reviewed release scope file whose `model` block is the release's model scope. */
export const RELEASE_SCOPE_FILE = "scripts/ci/production-release-scope.json";

/**
 * The committed model release scope, validated: {releaseKind, requiredPools}
 * or null when the file, its `model` block or a value is missing/invalid
 * (then nothing can be audited as the committed scope — a blocker, never a
 * default). Read from the workflow's own checkout (the dispatched ref).
 */
export function committedModelScope(document) {
  const model = document?.model;
  if (!model || typeof model !== "object" || Array.isArray(model)) return null;
  const pools = Array.isArray(model.requiredPools) ? model.requiredPools : null;
  if (!Object.hasOwn(RELEASE_SCOPES, model.releaseKind ?? "") || !pools || pools.length === 0
    || !pools.every((id) => MODEL_FAMILY.includes(id)) || new Set(pools).size !== pools.length) return null;
  return { releaseKind: model.releaseKind, requiredPools: [...pools] };
}

export function loadCommittedModelScope(readFile = readFileSync) {
  try {
    return committedModelScope(JSON.parse(readFile(join(REPO_ROOT, RELEASE_SCOPE_FILE), "utf8")));
  } catch {
    return null;
  }
}

/**
 * After evaluation, the scope says what the verdict APPLIED (P03 review):
 * `requiredDimensions` = the results the verdict demanded PASS; a declared
 * waiver appears under `waiversApplied` only when the verdict honoured it,
 * and under `waiversRefused` when the served identity kinds voided it — so
 * the report never states a waiver the audit rejected.
 */
export function applyVerdictToScope(scope, verdict) {
  const required = new Set(verdict?.requiredDimensions ?? READINESS_KEYS);
  const declared = scope?.declaredNotRequired ?? {};
  const pick = (keep) => Object.fromEntries(Object.entries(declared).filter(([key]) => keep(required.has(key))));
  return {
    ...scope,
    requiredDimensions: READINESS_KEYS.filter((key) => required.has(key)),
    waiversApplied: pick((isRequired) => !isRequired),
    waiversRefused: pick((isRequired) => isRequired),
  };
}

/**
 * The candidate's expected gateway image, from the release manifest the
 * canonical deploy consumes (build-release-manifest.mjs): commit = the
 * candidate SHA, images["model-serving-svc"] = {repository, tag sha-<commit>,
 * digest}. Only validated values are reported, plus the manifest's sha256.
 */
export function expectedIdentity({ manifestText, candidateSha, components, lookup }) {
  const blockers = [];
  const result = { sourceSha: null, repository: null, imageDigest: null, manifestSha256: null, buildRunId: null, blockers };
  const sha = COMMIT.test(String(candidateSha ?? "")) ? candidateSha : null;
  if (!sha) blockers.push("source-mapping-missing:candidate-sha");
  if (typeof manifestText !== "string") {
    // WHY the manifest is missing, when the workflow's lookup said so (a
    // gh/API failure is not "the candidate has no build").
    const reason = MANIFEST_LOOKUP_STATES.includes(lookup) && lookup !== "found" ? lookup : "release-manifest";
    blockers.push(`expected-image-digest-missing:${reason}`);
    return result;
  }
  result.manifestSha256 = createHash("sha256").update(manifestText).digest("hex");
  let manifest;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    blockers.push("expected-identity-invalid:manifest");
    return result;
  }
  if (manifest?.schemaVersion !== 1 || !COMMIT.test(String(manifest?.commit ?? ""))) {
    blockers.push("expected-identity-invalid:manifest");
    return result;
  }
  result.buildRunId = /^\d{1,20}$/.test(String(manifest.runId ?? "")) ? String(manifest.runId) : null;
  if (sha && manifest.commit !== sha) {
    blockers.push("source-mapping-mismatch");
    return result;
  }
  const component = (components?.components ?? []).find((entry) => entry?.name === SERVICE);
  const expectedRepository = component?.image && components?.imagePrefix ? `${components.imagePrefix}/${component.image}` : null;
  const image = manifest.images?.[SERVICE];
  if (!image || typeof image !== "object") {
    blockers.push("expected-image-digest-missing:model-serving-svc");
    return result;
  }
  if (!expectedRepository || image.repository !== expectedRepository) blockers.push("expected-identity-invalid:repository");
  if (!digest(image.digest) || image.digest === ZERO_DIGEST) blockers.push("expected-identity-invalid:digest");
  if (image.tag !== `sha-${manifest.commit}`) blockers.push("expected-identity-invalid:tag");
  if (blockers.length > 0) return result;
  Object.assign(result, { sourceSha: manifest.commit, repository: image.repository, imageDigest: image.digest });
  return result;
}

function decodeClaims(token) {
  const parts = String(token).split(".");
  if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims && typeof claims === "object" && !Array.isArray(claims) ? claims : null;
  } catch {
    return null;
  }
}

const SUBJECT = /^[A-Za-z0-9:_./@-]{1,300}$/;

/**
 * Client-side screening of the read assertion BEFORE it is presented. The
 * gateway verifies signature, issuer, grant and scope; this refuses to send
 * anything that is not a short-lived, read-only assertion for exactly
 * model-serving:read — so the audit can never carry an elevated credential.
 * For GitHub OIDC the subject must also be bound to THIS workflow (the
 * operator customizes the repository's OIDC subject to include
 * job_workflow_ref and grants ONLY read to it), so the grant the audit uses
 * cannot be the release pipeline's promote/rollback grant.
 */
export function screenReadAssertion(token, { source, now, environment, repository }) {
  return screenWorkloadAssertion(token, { source, now, environment, repository, audience: READ_AUDIENCE, workflowPath: AUDIT_WORKFLOW_PATH });
}

/**
 * The same screening for any ONE audience and workflow (the serving gate's
 * read + invoke assertions, a drill's rollback assertion): exactly that
 * audience, a short lifetime, not expiring, GitHub's issuer, a subject bound
 * to `workflowPath` (for a reusable workflow: its OWN path — GitHub's
 * job_workflow_ref names the called workflow) and the job's Environment.
 * Issue codes carry `prefix` ("audit-identity" for the audit).
 */
export function screenWorkloadAssertion(token, { source, now, environment, repository, audience, workflowPath, prefix = "audit-identity" }) {
  const claims = decodeClaims(token);
  if (!claims) return { issues: [`${prefix}-malformed`], summary: null };
  const issues = [];
  const aud = typeof claims.aud === "string" ? [claims.aud] : Array.isArray(claims.aud) ? claims.aud : null;
  if (!aud || aud.length !== 1 || aud[0] !== audience) issues.push(`${prefix}-audience-invalid`);
  const { exp, iat, nbf } = claims;
  if (![exp, iat].every((value) => Number.isFinite(value))) return { issues: [...issues, `${prefix}-malformed`], summary: null };
  const nowSeconds = now / 1000;
  const lifetime = exp - iat;
  if (!(lifetime <= MAX_ASSERTION_LIFETIME[source])) issues.push(`${prefix}-lifetime-too-long`);
  if (nowSeconds >= exp - EXPIRY_MARGIN_SECONDS) issues.push(`${prefix}-expired`);
  if (Number.isFinite(nbf) && nbf > nowSeconds + 60) issues.push(`${prefix}-not-yet-valid`);
  let workflowBound = null;
  if (source === "github-oidc") {
    if (claims.iss !== GITHUB_OIDC_ISSUER) issues.push(`${prefix}-issuer-unexpected`);
    const workflow = `${repository}/${workflowPath}@`;
    workflowBound = typeof claims.job_workflow_ref === "string" && claims.job_workflow_ref.startsWith(workflow)
      && typeof claims.sub === "string" && claims.sub.includes(`:job_workflow_ref:${workflow}`);
    if (!workflowBound) issues.push(`${prefix}-subject-not-workflow-bound`);
    if (claims.environment !== environment) issues.push(`${prefix}-environment-mismatch`);
  }
  return {
    issues,
    summary: {
      issuer: typeof claims.iss === "string" && /^https:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9._/-]*)?$/.test(claims.iss) ? claims.iss : null,
      subject: typeof claims.sub === "string" && SUBJECT.test(claims.sub) ? claims.sub : null,
      lifetimeSeconds: Number.isFinite(lifetime) ? Math.round(lifetime) : null,
      expiresAt: new Date(exp * 1000).toISOString(),
      workflowBound,
    },
    expiresAtMs: exp * 1000,
  };
}

/**
 * The approved read identity for the audit's GETs (PRODUCTION_AUTH_MIGRATION.md
 * §6.3: CI OIDC tokens with audience model-serving:<scope>). Sources:
 *   github-oidc — the job's OIDC token for audience model-serving:read
 *                 (needs `id-token: write`; no secret, nothing minted here);
 *   token-file  — a projected ServiceAccount token (audience model-serving:read)
 *                 when the collector runs in-cluster.
 * Never logs or returns the request token; failures are codes only.
 */
export async function acquireReadAssertion({ env = process.env, request = fetch, readFile = readFileSync } = {}) {
  const source = env.AUDIT_IDENTITY_SOURCE;
  if (source === "github-oidc") return acquireGithubOidcAssertion({ env, request, audience: READ_AUDIENCE });
  return acquireFileAssertion({ env, readFile, source });
}

/**
 * The job's GitHub OIDC token for exactly ONE audience (the job needs
 * `id-token: write`; nothing is minted here and no secret is involved).
 * Never logs or returns the request token; failures are status codes only.
 */
export async function acquireGithubOidcAssertion({ env = process.env, request = fetch, audience }) {
  const source = "github-oidc";
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const bearer = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  // Absent: the job lacks `id-token: write` — an operator prerequisite.
  if (!url || !bearer) return { source, status: "unconfigured" };
  let target;
  try {
    target = new URL(url);
    if (target.protocol !== "https:") return { source, status: "acquisition-failed" };
    target.searchParams.set("audience", audience);
  } catch {
    return { source, status: "acquisition-failed" };
  }
  try {
    const response = await request(target.toString(), {
      method: "GET",
      headers: { authorization: `bearer ${bearer}`, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    const text = await response.text();
    if (response.status !== 200) return { source, status: "acquisition-failed" };
    const value = JSON.parse(text)?.value;
    if (typeof value !== "string" || value.length === 0 || value.length > 8192) return { source, status: "acquisition-failed" };
    return { source, status: "acquired", token: value };
  } catch {
    return { source, status: "acquisition-failed" };
  }
}

function acquireFileAssertion({ env, readFile, source }) {
  if (source === "token-file") {
    const path = env.AUDIT_READ_TOKEN_FILE;
    if (!path) return { source, status: "unconfigured" };
    try {
      const token = String(readFile(path, "utf8")).trim();
      return token ? { source, status: "acquired", token } : { source, status: "unconfigured" };
    } catch {
      return { source, status: "unconfigured" };
    }
  }
  return { source: source ? "unknown" : null, status: "unconfigured" };
}

// ── Cluster reads ────────────────────────────────────────────────────────────

/** kubectl failure → allowlisted class; raw output (server URLs, identity hints) never escapes. */
function kubectlFailureClass(error) {
  const stderr = String(error?.stderr ?? "");
  if (/\bNotFound\b|not found/i.test(stderr)) return "not-found";
  if (/\bForbidden\b|Unauthorized/i.test(stderr)) return "forbidden";
  return "unreachable";
}

async function kubectlJson(namespace, kind, name = SERVICE) {
  let stdout;
  try {
    ({ stdout } = await execute("kubectl", ["--request-timeout=20s", "-n", namespace, "get", kind, name, "-o", "json"], {
      timeout: 25000, maxBuffer: 2 * 1024 * 1024,
    }));
  } catch (error) {
    const failure = kubectlFailureClass(error);
    throw new Error(failure === "not-found" ? `cluster-read-not-found:${kind}`
      : failure === "forbidden" ? `cluster-read-forbidden:${kind}` : `cluster-unreachable:${kind}`);
  }
  return JSON.parse(stdout);
}

/** Presence only (`-o name`): an operator-provisioned object's contents are never fetched into the report. */
async function kubectlPresence(namespace, kind, name) {
  try {
    await execute("kubectl", ["--request-timeout=20s", "-n", namespace, "get", kind, name, "-o", "name"], {
      timeout: 25000, maxBuffer: 64 * 1024,
    });
    return "present";
  } catch (error) {
    const failure = kubectlFailureClass(error);
    return failure === "not-found" ? "absent" : failure;
  }
}

/**
 * A short, unsalted sha256 prefix of the selected kubeconfig's API-server
 * URL — a CORRELATION aid (two audits read the same API server), not a
 * secret and not an identity check: the committed server inventory names the
 * single k3s control plane, so the value is trivially recomputable, and when
 * staging and production share one API server it is the SAME for both. The
 * environment discriminator is the namespace (from ci/components.json) the
 * Deployment was read in. The URL itself never enters the report.
 * Compare with: kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | sha256sum | cut -c1-16
 */
async function kubectlClusterFingerprint() {
  try {
    const { stdout } = await execute("kubectl", ["config", "view", "--minify", "-o", "jsonpath={.clusters[0].cluster.server}"], {
      timeout: 10000, maxBuffer: 64 * 1024,
    });
    const server = stdout.trim();
    return server ? `sha256:${createHash("sha256").update(server).digest("hex").slice(0, 16)}` : null;
  } catch {
    return null;
  }
}

const K8S_NAME = /^[a-z0-9]([-a-z0-9.]{0,251}[a-z0-9])?$/;

/**
 * The target the CANONICAL release mechanism installs, read from the same
 * registry scripts/deploy/deploy-from-manifest.sh deploys from
 * (ci/components.json): environment namespace, the component's k8sDeployment
 * (the chart names Deployment and Service after the release) and its
 * operator-provisioned deployPrerequisites (absent ⇒ the deploy HOLDS it).
 */
export function canonicalTarget(environment, components = loadComponents()) {
  const namespace = components?.environments?.[environment]?.namespace;
  const component = (components?.components ?? []).find((entry) => entry?.name === SERVICE);
  const deployment = component?.k8sDeployment;
  if (!K8S_NAME.test(String(namespace ?? "")) || !K8S_NAME.test(String(deployment ?? ""))) {
    throw new Error("canonical-target-unresolved");
  }
  const prerequisites = (component.deployPrerequisites ?? []).map((entry) => {
    if (!["configmap", "secret"].includes(entry?.kind) || !K8S_NAME.test(String(entry?.name ?? ""))) {
      throw new Error("canonical-target-unresolved");
    }
    return { kind: entry.kind, name: entry.name };
  });
  return { namespace, deployment, prerequisites };
}

function loadComponents() {
  return JSON.parse(readFileSync(join(REPO_ROOT, "ci/components.json"), "utf8"));
}

function transportFailure(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "timeout";
  if (/redirect/i.test(String(error?.cause?.message ?? error?.message ?? ""))) return "redirect-refused";
  return "transport";
}

function openTunnel(namespace, port) {
  return new Promise((resolveTunnel, rejectTunnel) => {
    const child = spawn("kubectl", ["-n", namespace, "port-forward", "--address=127.0.0.1", `service/${SERVICE}`, `:${port}`], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      rejectTunnel(new Error("tunnel-unavailable"));
    }, 25000);
    child.on("error", () => { clearTimeout(timer); rejectTunnel(new Error("tunnel-unavailable")); });
    child.on("exit", () => { clearTimeout(timer); rejectTunnel(new Error("tunnel-unavailable")); });
    child.stdout.on("data", (chunk) => {
      output = (output + chunk.toString()).slice(-4096);
      const match = /Forwarding from 127\.0\.0\.1:(\d+) ->/.exec(output);
      if (!match) return;
      clearTimeout(timer);
      resolveTunnel({ baseUrl: `http://127.0.0.1:${match[1]}`, close: () => child.kill() });
    });
  });
}

/**
 * Read-only inventory of the canonical target (P02): which cluster the
 * selected kubeconfig names (fingerprint only), the namespace/resource names
 * the release mechanism uses, whether each exists, and — when the Deployment
 * is absent — whether deploy-from-manifest.sh would HOLD it on a missing
 * operator prerequisite (production audit 35845313162 read
 * cluster-read-not-found:deployment; Deploy — Production run 35136952736
 * summarised `held: model-serving-svc (missing
 * configmap/model-serving-workload-trust)`). Never mutates anything.
 */
async function inventory(report, target, deploymentState, dependencies) {
  const presence = dependencies.readPresence ?? kubectlPresence;
  const fingerprint = dependencies.clusterFingerprint ?? kubectlClusterFingerprint;
  const resources = { [`deployment/${target.deployment}`]: deploymentState };
  if (deploymentState === "present" || deploymentState === "absent") {
    for (const { kind, name } of target.prerequisites) {
      const state = await presence(target.namespace, kind, name);
      resources[`${kind}/${name}`] = ["present", "absent", "forbidden", "unreachable"].includes(state) ? state : "unreachable";
    }
  }
  const missing = target.prerequisites.filter(({ kind, name }) => resources[`${kind}/${name}`] === "absent");
  const canonicalInstall = deploymentState === "present" ? "installed"
    : deploymentState !== "absent" ? "unknown"
      : missing.length > 0 ? "held-missing-prerequisite"
        : target.prerequisites.every(({ kind, name }) => resources[`${kind}/${name}`] === "present") ? "not-installed" : "unknown";
  const server = await fingerprint();
  report.inventory = {
    source: "ci/components.json",
    namespace: target.namespace,
    clusterFingerprint: typeof server === "string" && /^sha256:[0-9a-f]{16}$/.test(server) ? server : null,
    resources,
    canonicalInstall,
  };
  for (const { kind, name } of missing) report.blockers.push(`deploy-held:${kind}/${name}`);
}

/** One GET through the tunnel: drained, parsed only on 200/503, projected. */
async function observe(request, url, name, headers, pools) {
  let response;
  try {
    response = await request(url, {
      method: "GET", redirect: "error", signal: AbortSignal.timeout(10000), ...(headers ? { headers } : {}),
    });
  } catch (error) {
    // No response at all: a timeout, a refused redirect, or a lost
    // connection/tunnel — named, never guessed into an HTTP status.
    return { observation: "UNAVAILABLE", httpStatus: null, failure: transportFailure(error) };
  }
  let text;
  try {
    // Every body is drained (keep-alive hygiene through the port-forward);
    // only 200/401/403/500/503 are parsed, and only projected.
    text = await response.text();
  } catch (error) {
    return {
      observation: "UNAVAILABLE", httpStatus: response.status,
      failure: transportFailure(error) === "timeout" ? "timeout" : "body-unreadable",
    };
  }
  let body = null;
  if ([200, 401, 403, 500, 503].includes(response.status)) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  return summarizeResponse(name, response.status, body, { pools });
}

export async function collectAudit(environment, dependencies = {}) {
  if (!["production", "staging"].includes(environment)) throw new Error("invalid-environment");
  const env = dependencies.env ?? process.env;
  const now = dependencies.now ?? Date.now;
  const target = canonicalTarget(environment, dependencies.components);
  const { namespace } = target;
  const readResource = dependencies.readResource ?? kubectlJson;
  const tunnel = dependencies.openTunnel ?? openTunnel;
  const request = dependencies.request ?? fetch;
  const { scope, blockers: scopeBlockers } = dependencies.scope
    ?? resolveScope(env, dependencies.committedScope === undefined ? {} : { committed: dependencies.committedScope });
  const report = {
    kind: AUDIT_REPORT_KIND, environment, observedAt: new Date(now()).toISOString(),
    access: { mode: "anonymous-diagnostic", source: null, audience: READ_AUDIENCE, issuer: null, subject: null,
      lifetimeSeconds: null, expiresAt: null, workflowBound: null },
    scope, expected: null, inventory: null, deployment: null, endpoints: {}, blockers: [...scopeBlockers],
  };

  // Expected identity: the candidate's release manifest (never assumed).
  let manifestText = dependencies.manifestText;
  if (manifestText === undefined && env.AUDIT_RELEASE_MANIFEST) {
    try {
      manifestText = readFileSync(env.AUDIT_RELEASE_MANIFEST, "utf8");
    } catch {
      manifestText = undefined;
    }
  }
  const components = dependencies.components ?? loadComponents();
  report.expected = expectedIdentity({
    manifestText, candidateSha: env.AUDIT_CANDIDATE_SHA, components, lookup: env.AUDIT_MANIFEST_LOOKUP,
  });
  report.blockers.push(...report.expected.blockers);

  // Read identity: acquired and screened BEFORE any cluster read.
  const acquired = await (dependencies.acquireIdentity ?? acquireReadAssertion)({ env, request: dependencies.identityRequest ?? fetch });
  let token = null;
  let tokenExpiresAt = null;
  report.access.source = acquired?.source ?? null;
  if (acquired?.status === "acquired") {
    const screened = screenReadAssertion(acquired.token, {
      source: acquired.source, now: now(), environment, repository: env.GITHUB_REPOSITORY ?? "artpromedia/AIVO-LEARNING-ENTERPRISE-READY",
    });
    Object.assign(report.access, screened.summary ?? {});
    report.blockers.push(...screened.issues);
    if (screened.issues.some((issue) => UNSAFE_IDENTITY_ISSUES.has(issue))) {
      report.access.mode = "withheld";
    } else {
      report.access.mode = "workload-identity";
      token = acquired.token;
      tokenExpiresAt = screened.expiresAtMs;
    }
  } else if (acquired?.status === "acquisition-failed") {
    report.access.mode = "withheld";
    report.blockers.push("audit-identity-acquisition-failed");
  } else {
    // Unconfigured: diagnostic anonymous reads only (the gateway decides
    // whether its legacy window still admits them); never a GO.
    report.blockers.push("audit-identity-unconfigured");
  }
  const pools = scope.requiredPools;

  if (pools.includes("aivo-tutor")) {
    try {
      report.productRoute = summarizeProductRoute(await readResource(namespace, "deployment", "ai-svc"), {
        manifestText, candidateSha: env.AUDIT_CANDIDATE_SHA, components, namespace, summarizeDeployment,
      });
    } catch {
      report.productRoute = { observation: "UNOBSERVED", proof: "deployment-config-only" };
    }
  }

  let connection;
  let deploymentState = "unreachable";
  try {
    let deployment;
    try {
      deployment = await readResource(namespace, "deployment", target.deployment);
      deploymentState = "present";
    } catch (error) {
      const detail = String(error?.message ?? "");
      deploymentState = detail.startsWith("cluster-read-not-found") ? "absent"
        : detail.startsWith("cluster-read-forbidden") ? "forbidden" : "unreachable";
      throw error;
    }
    report.deployment = summarizeDeployment(deployment);
    const service = await readResource(namespace, "service", target.deployment);
    const ports = service.spec?.ports ?? [];
    const port = (ports.find((entry) => entry.name === "http") ?? ports[0])?.port;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("service-port-unavailable");
    connection = await tunnel(namespace, port);
    const reads = [
      ...Object.entries(ENDPOINTS),
      ["dependencies", SERVING_ENDPOINTS.dependencies],
      ["servingGate", `${SERVING_ENDPOINTS.servingGate}?pools=${encodeURIComponent(pools.join(","))}`],
    ];
    for (const [name, path] of reads) {
      if (name === "servingGate" && pools.length === 0) {
        report.endpoints[name] = { observation: "NOT_ATTEMPTED", httpStatus: null, failure: "release-scope-invalid" };
        continue;
      }
      let headers;
      if (AUTHENTICATED.has(name)) {
        if (report.access.mode === "withheld") {
          // A configured identity that failed is never downgraded to anonymous.
          report.endpoints[name] = { observation: "NOT_ATTEMPTED", httpStatus: null, failure: "identity-unusable" };
          continue;
        }
        if (token) {
          if (now() >= tokenExpiresAt - 5000) {
            report.endpoints[name] = { observation: "NOT_ATTEMPTED", httpStatus: null, failure: "identity-expired" };
            report.blockers.push("audit-identity-expired");
            continue;
          }
          headers = { authorization: `Bearer ${token}` };
        }
      }
      report.endpoints[name] = await observe(request, `${connection.baseUrl}${path}`, name, headers, pools);
    }
  } catch (error) {
    // Only failure classes minted above (or the generic fallback) are
    // reportable — anything else stays behind the opaque blocker.
    const detail = String(error?.message ?? "");
    report.blockers.push(
      /^(cluster-read-not-found|cluster-read-forbidden|cluster-unreachable|service-port-unavailable|tunnel-unavailable)\b/.test(detail)
        ? detail
        : "cluster-resource-or-tunnel-unavailable",
    );
  } finally {
    connection?.close();
    token = null;
  }
  try {
    await inventory(report, target, deploymentState, dependencies);
  } catch {
    report.inventory = { source: "ci/components.json", namespace, clusterFingerprint: null, resources: {}, canonicalInstall: "unknown" };
  }
  report.verdict = evaluateAudit(report, { now: now() });
  report.scope = applyVerdictToScope(report.scope, report.verdict);
  report.blockers = report.verdict.blockers;
  report.exitCode = report.verdict.decision === "GO" ? 0 : 2;
  return report;
}

export function renderSummary(report) {
  const verdict = report.verdict ?? evaluateAudit(report);
  const rows = verdict.blockers.map((code) => `| \`${code}\` | ${explainBlocker(code)} |`);
  const scope = report.scope ?? {};
  return [
    `## Model Production Readiness (${report.environment})`,
    "",
    "Read-only observations, not a deployment or authorization. Dataset counts do not authorize learner data for training.",
    "",
    `**Decision: ${verdict.decision}** — service-ready: ${verdict.serviceReady}; `
      + `serving (read half): ${verdict.servingReadHalf}; canary transaction: ${verdict.canaryTransaction}; `
      + `access: ${report.access?.mode ?? "unknown"}; scope: ${scope.releaseKind ?? "undefined"} `
      + `[${(scope.requiredPools ?? []).join(", ")}]; required results: ${(verdict.requiredDimensions ?? []).join(", ")} `
      + "(the declared scope is checked against each required pool's served identity kind). "
      + "No synthetic canary transaction was observed by this read-only audit: only the post-rollout "
      + `serving gate's evidence document (\`${SERVING_GATE_EVIDENCE_KIND}\`, from \`python -m model_serving_svc.serving_gate\`, `
      + "the `serving-gate` job of this workflow when dispatched with run_serving_gate) proves one, and the post-rollout "
      + "verdict requires it separately. GO here is a read-only readiness observation, not canary proof.",
    "",
    ...(rows.length ? ["| Blocker | Why it prevents GO |", "| --- | --- |", ...rows, ""] : ["No blockers observed.", ""]),
    "```json",
    JSON.stringify(report, null, 2),
    "```",
    "",
  ].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    // The workflow's checkout (the dispatched ref) carries the reviewed scope.
    const report = await collectAudit(process.env.AUDIT_ENVIRONMENT, { committedScope: loadCommittedModelScope() });
    const directory = process.env.AUDIT_OUTPUT_DIR;
    if (!directory) throw new Error("output-directory-required");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const json = JSON.stringify(report, null, 2);
    writeFileSync(join(directory, "model-readiness.json"), `${json}\n`, { mode: 0o600 });
    writeFileSync(join(directory, "summary.md"), renderSummary(report), { mode: 0o600 });
    console.log(json);
    process.exitCode = report.exitCode;
  } catch {
    console.error("Model readiness audit failed; raw command and response output withheld.");
    process.exitCode = 2;
  }
}
