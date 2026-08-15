import "server-only";
import { svcJsonMeta, type SvcMeta, type SvcName } from "./server";
import type { OverviewSourceResult } from "./types";
import {
  adaptArtifactDetail,
  adaptArtifactRows,
  adaptAuditEvents,
  adaptAuditFeed,
  adaptBakeoffDetail,
  adaptBakeoffRows,
  adaptCampaignDetail,
  adaptCampaignRows,
  adaptCandidateDetail,
  adaptCandidateRows,
  adaptCapacitySnapshots,
  adaptCoverageRows,
  adaptDeploymentLadder,
  adaptDeploymentRows,
  adaptEvalSuiteRows,
  adaptIncidentRows,
  adaptManifestDetail,
  adaptManifestRows,
  adaptPromotionGates,
  adaptRoutingPolicies,
  adaptScorecardDetail,
  adaptScorecardRows,
  toModelOpsTutorRow,
  type ModelOpsArtifactRow,
  type ModelOpsAuditEvent,
  type ModelOpsAuditFeed,
  type ModelOpsBakeoffRow,
  type ModelOpsCampaignRow,
  type ModelOpsCandidateDetail,
  type ModelOpsCandidateRow,
  type ModelOpsCapacitySnapshot,
  type ModelOpsCoverageRow,
  type ModelOpsDeploymentLadder,
  type ModelOpsDeploymentRow,
  type ModelOpsEvalSuiteRow,
  type ModelOpsIncidentRow,
  type ModelOpsManifestDetail,
  type ModelOpsManifestRow,
  type ModelOpsPromotionGates,
  type ModelOpsRoutingPolicy,
  type ModelOpsScorecardRow,
  type ModelOpsTutorRow,
} from "./model-ops-shared";
import { adaptTutorOpsReadiness } from "./tutor-ops-shared";

/**
 * Model Operations feeds (EduCore Production design handoff, specs 01–12).
 * One reader per console, each an OUTCOME-PRESERVING read in the shared
 * `OverviewSourceResult` envelope (the intel.ts / tutor-ops.ts pattern):
 *
 *   · a failed read is `unavailable` + machine reason code — never zero,
 *     never a cached value styled as live;
 *   · a refused read is `permission_limited` with data withheld;
 *   · an unset service URL is `not_configured`;
 *   · an adapter throw is `unavailable` (adapter_error) — unknown ≠ empty;
 *   · a successful read with no rows is `empty` (a truthful zero).
 *
 * Real backends per console (spec 01 services table):
 *   Candidates / Bake-offs / Datasets / Campaigns / Scorecards / Artifacts /
 *   Deployments / Routing → model-serving-svc (model-program + deployment +
 *   routing registries — the same rows the inference gateway enforces).
 *   Tutor readiness → tutor-svc /api/tutor/agent/ops/readiness (the existing
 *   agent-ops adapter, lifted with model-plane extras).
 *   Audit → audit service events feed.
 *   Capacity → admin-svc GPU telemetry: NO service exposes this read model
 *   yet; the reader reports that honestly (`unavailable` +
 *   CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED) instead of inventing pools.
 *   Incidents → model-ops incident feed: same — honestly `unavailable`
 *   (INCIDENT_FEED_ENDPOINT_NOT_SERVED), never an empty-but-plausible table.
 *
 * Endpoints that a running environment does not serve yet resolve to
 * `unavailable` (http_404) — that IS the correct, truthful render.
 *
 * NO fixtures in this module — a model-ops console never renders invented
 * lifecycle, serving or governance state, in any environment.
 *
 * Acceptance item 11 (learner/parent surfaces never receive provider names,
 * artifact digests, GPU or ranking data) is NOT enforceable from this app:
 * platform-admin is the internal control plane (admin.aivolearning.com only)
 * and serves no learner or parent surface. The enforcing server path is the
 * serving chain itself — services/model-serving-svc routes/invoke.py returns
 * plane-internal attribution (artifactDigest, servingMode) only to the
 * calling backend service, and the learner-facing apps' own BFFs shape what
 * reaches a browser. The response-allowlist test belongs to those surfaces,
 * not here.
 */

async function readModelOps<T>(opts: {
  svc: SvcName;
  path: string;
  source: string;
  adapt: (w: unknown) => T;
  isEmpty?: (data: T) => boolean;
}): Promise<OverviewSourceResult<T>> {
  const readAt = new Date().toISOString();
  const base = { source: opts.source, readAt };
  const meta: SvcMeta = await svcJsonMeta(opts.svc, opts.path);
  if (!meta.ok) {
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = opts.adapt(meta.body);
    const empty = opts.isEmpty ? opts.isEmpty(data) : Array.isArray(data) && data.length === 0;
    return { ...base, state: empty ? "empty" : "ok", data };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/** The honest "this backend does not exist yet" result (intel.ts pattern). */
function notServed<T>(source: string, reasonCode: string): OverviewSourceResult<T> {
  return {
    state: "unavailable",
    data: null,
    source,
    readAt: new Date().toISOString(),
    reasonCode,
    retryable: false,
  };
}

// ---------------------------------------------------------------------------
// Foundation candidates + bake-offs (model-serving-svc model-program)
// ---------------------------------------------------------------------------

export const getModelOpsCandidates = (): Promise<OverviewSourceResult<ModelOpsCandidateRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/candidates",
    source: "model-serving-svc · base-model candidates",
    adapt: adaptCandidateRows,
  });

export const getModelOpsCandidate = (
  candidateId: string,
): Promise<OverviewSourceResult<ModelOpsCandidateDetail>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/candidates/${encodeURIComponent(candidateId)}`,
    source: "model-serving-svc · base-model candidate",
    adapt: adaptCandidateDetail,
    isEmpty: () => false,
  });

export const getModelOpsBakeoffs = (): Promise<OverviewSourceResult<ModelOpsBakeoffRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/bake-offs",
    source: "model-serving-svc · candidate bake-offs",
    adapt: adaptBakeoffRows,
  });

export const getModelOpsBakeoff = (
  bakeoffId: string,
): Promise<OverviewSourceResult<ModelOpsBakeoffRow>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/bake-offs/${encodeURIComponent(bakeoffId)}`,
    source: "model-serving-svc · candidate bake-off",
    adapt: adaptBakeoffDetail,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Training data (model-serving-svc model-program manifests + coverage)
// ---------------------------------------------------------------------------

export const getModelOpsManifests = (): Promise<OverviewSourceResult<ModelOpsManifestRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/manifests",
    source: "model-serving-svc · dataset manifests",
    adapt: adaptManifestRows,
  });

export const getModelOpsCoverage = (): Promise<OverviewSourceResult<ModelOpsCoverageRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/manifests/coverage",
    source: "model-serving-svc · 14-tutor coverage matrix",
    adapt: adaptCoverageRows,
  });

export const getModelOpsManifest = (
  manifestId: string,
): Promise<OverviewSourceResult<ModelOpsManifestDetail>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/manifests/${encodeURIComponent(manifestId)}`,
    source: "model-serving-svc · dataset manifest",
    adapt: adaptManifestDetail,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Training campaigns (training orchestrator via model-serving-svc)
// ---------------------------------------------------------------------------

export const getModelOpsCampaigns = (): Promise<OverviewSourceResult<ModelOpsCampaignRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/campaigns",
    source: "model-serving-svc · training campaigns",
    adapt: adaptCampaignRows,
  });

export const getModelOpsCampaign = (
  campaignId: string,
): Promise<OverviewSourceResult<ModelOpsCampaignRow>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/campaigns/${encodeURIComponent(campaignId)}`,
    source: "model-serving-svc · training campaign",
    adapt: adaptCampaignDetail,
    isEmpty: () => false,
  });

/** Evaluation-suite catalog for the campaign builder's step 5 pins. */
export const getModelOpsEvalSuites = (): Promise<OverviewSourceResult<ModelOpsEvalSuiteRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/eval-suites",
    source: "model-serving-svc · evaluation suites",
    adapt: adaptEvalSuiteRows,
  });

// ---------------------------------------------------------------------------
// Evaluations / scorecards
// ---------------------------------------------------------------------------

export const getModelOpsScorecards = (): Promise<OverviewSourceResult<ModelOpsScorecardRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/scorecards",
    source: "model-serving-svc · evaluation scorecards",
    adapt: adaptScorecardRows,
  });

export const getModelOpsScorecard = (
  scorecardId: string,
): Promise<OverviewSourceResult<ModelOpsScorecardRow>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/scorecards/${encodeURIComponent(scorecardId)}`,
    source: "model-serving-svc · evaluation scorecard",
    adapt: adaptScorecardDetail,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Artifact registry
// ---------------------------------------------------------------------------

export const getModelOpsArtifacts = (): Promise<OverviewSourceResult<ModelOpsArtifactRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/model-program/artifacts",
    source: "model-serving-svc · artifact registry",
    adapt: adaptArtifactRows,
  });

export const getModelOpsArtifact = (
  artifactId: string,
): Promise<OverviewSourceResult<ModelOpsArtifactRow>> =>
  readModelOps({
    svc: "model-serving",
    path: `/model-program/artifacts/${encodeURIComponent(artifactId)}`,
    source: "model-serving-svc · registered artifact",
    adapt: adaptArtifactDetail,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Deployment ladder
// ---------------------------------------------------------------------------

export const getModelOpsDeployments = (): Promise<OverviewSourceResult<ModelOpsDeploymentRow[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/api/model-serving/deployments",
    source: "model-serving-svc · deployment bindings",
    adapt: adaptDeploymentRows,
  });

/**
 * The ladder-console read: the SAME registry rows plus the optional
 * per-stage report block (explicit empty-stage cards carry the last
 * completed report ref; an unserved block renders the honest "no prior
 * report served" line).
 */
export const getModelOpsDeploymentLadder = (): Promise<OverviewSourceResult<ModelOpsDeploymentLadder>> =>
  readModelOps({
    svc: "model-serving",
    path: "/api/model-serving/deployments",
    source: "model-serving-svc · deployment bindings",
    adapt: adaptDeploymentLadder,
    isEmpty: (d) => d.deployments.length === 0,
  });

/**
 * Promotion gates for ONE deployment, evaluated live server-side (spec 08).
 * model-serving-svc does not serve this endpoint yet — the read resolves to
 * `unavailable` (http_404), which renders "gates could not be read — unknown
 * gates are not passed gates", never an all-clear. The confirm re-fetches at
 * open through the BFF; the server refuses regardless of what any client saw.
 */
export const getModelOpsPromotionGates = (
  deploymentId: string,
): Promise<OverviewSourceResult<ModelOpsPromotionGates>> =>
  readModelOps({
    svc: "model-serving",
    path: `/api/model-serving/deployments/${encodeURIComponent(deploymentId)}/promotion-gates`,
    source: "model-serving-svc · promotion gates",
    adapt: adaptPromotionGates,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Tutor readiness (tutor-svc agent-ops readiness + model-plane extras)
// ---------------------------------------------------------------------------

export const getModelOpsTutorReadiness = (): Promise<
  OverviewSourceResult<{ generatedAt: string; windowDays: number; tutors: ModelOpsTutorRow[] }>
> =>
  readModelOps({
    svc: "tutor",
    path: "/api/tutor/agent/ops/readiness",
    source: "tutor-svc · agent ops readiness",
    adapt: (w) => {
      const matrix = adaptTutorOpsReadiness(w);
      return { ...matrix, tutors: matrix.tutors.map(toModelOpsTutorRow) };
    },
    isEmpty: (d) => d.tutors.length === 0,
  });

/**
 * Per-tutor readiness HISTORY — no service serves one yet (tutor-svc's ops
 * API serves only the current matrix; the lifecycle row is the persisted
 * head of the history). Honest `unavailable` + reason code — the detail
 * page renders the absence, never an invented timeline.
 */
export const getModelOpsTutorHistory = (
  _tutorKey: string,
): Promise<OverviewSourceResult<never[]>> =>
  Promise.resolve(
    notServed("tutor-svc · readiness history", "READINESS_HISTORY_ENDPOINT_NOT_SERVED"),
  );

// ---------------------------------------------------------------------------
// Routing policy
// ---------------------------------------------------------------------------

export const getModelOpsRoutingPolicies = (): Promise<OverviewSourceResult<ModelOpsRoutingPolicy[]>> =>
  readModelOps({
    svc: "model-serving",
    path: "/api/model-serving/model-program/routing-policies",
    source: "model-serving-svc · routing policies",
    adapt: adaptRoutingPolicies,
  });

// ---------------------------------------------------------------------------
// Capacity & cost — admin-svc GPU telemetry DOES NOT EXIST yet
// ---------------------------------------------------------------------------

/**
 * No service exposes the GPU capacity/cost read model yet (spec 11 names
 * admin-svc telemetry as the eventual source). The reader says so honestly —
 * every capacity figure renders Unavailable ("It is not zero."), never an
 * invented pool table. When admin-svc ships the endpoint, swap this for a
 * readModelOps call over `adaptCapacitySnapshots`.
 */
export const getModelOpsCapacity = (): Promise<OverviewSourceResult<ModelOpsCapacitySnapshot[]>> =>
  Promise.resolve(
    notServed("admin-svc · GPU capacity telemetry", "CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED"),
  );

// ---------------------------------------------------------------------------
// Incidents — the model-ops incident feed DOES NOT EXIST yet
// ---------------------------------------------------------------------------

/**
 * No incident service exposes a model-ops incident read model yet (spec 12).
 * Honest `unavailable` + reason code — never an empty-but-plausible "no
 * incidents" table, which would read as "all clear". When the feed ships,
 * swap this for a readModelOps call over `adaptIncidentRows`.
 */
export const getModelOpsIncidents = (): Promise<OverviewSourceResult<ModelOpsIncidentRow[]>> =>
  Promise.resolve(notServed("incident service · model-ops incidents", "INCIDENT_FEED_ENDPOINT_NOT_SERVED"));

/**
 * Single-incident read for /platform/model-ops/incidents/[incidentId] — the
 * same honest absence as the list until the feed exists. When it ships, swap
 * for a readModelOps call over `adaptIncidentDetail` at
 * `/incidents/${encodeURIComponent(incidentId)}`.
 */
export const getModelOpsIncident = (
  _incidentId: string,
): Promise<OverviewSourceResult<ModelOpsIncidentRow>> =>
  Promise.resolve(notServed("incident service · model-ops incident", "INCIDENT_FEED_ENDPOINT_NOT_SERVED"));

// ---------------------------------------------------------------------------
// Audit & governance (audit service events feed, scoped to model-ops)
// ---------------------------------------------------------------------------

export const getModelOpsAuditEvents = (limit = 100): Promise<OverviewSourceResult<ModelOpsAuditEvent[]>> =>
  readModelOps({
    svc: "audit",
    path: `/events?scope=model-ops&limit=${Math.min(Math.max(limit, 1), 200)}`,
    source: "audit service · model-ops events",
    adapt: adaptAuditEvents,
  });

/**
 * The audit console read: one events page + chain-verification status +
 * server total, in one envelope. The chain block is the audit service's own
 * claim — when it is absent the header renders "verification unavailable",
 * never an assumed "verified".
 */
export const getModelOpsAuditFeed = (limit = 100): Promise<OverviewSourceResult<ModelOpsAuditFeed>> =>
  readModelOps({
    svc: "audit",
    path: `/events?scope=model-ops&limit=${Math.min(Math.max(limit, 1), 200)}`,
    source: "audit service · model-ops events",
    adapt: adaptAuditFeed,
    isEmpty: (d) => d.events.length === 0,
  });

// Re-export the pure pieces so console pages/islands import one module.
export * from "./model-ops-shared";
