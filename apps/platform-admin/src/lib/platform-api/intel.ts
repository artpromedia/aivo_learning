import "server-only";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { programReadPath } from "@/lib/platform-api/intel-program-path";
import { svcJsonMeta, type SvcMeta, type SvcName } from "./server";
import type { OverviewSourceResult } from "./types";
import {
  OPERATOR_STATUS_PATHS,
  adaptBaseModelPage,
  adaptCampaignStatusPage,
  adaptCandidatePage,
  adaptDeploymentPage,
  baseModelRowFromStatus,
  campaignRowFromStatus,
  candidateRowFromStatus,
  deploymentRowFromStatus,
  type IntelBaseModelRow,
  type IntelCampaignRow,
  type IntelCandidateRow,
  type IntelDeploymentRow,
} from "./operator-status";

// C13: the campaign / base-model / deployment rows now come from the
// VERSIONED operator-status documents (operator-status.ts holds the row
// types and their pure projections so the vitest suite can drive them from
// the producer's fixtures). Re-exported so every existing import keeps
// resolving from this module.
export type { IntelBaseModelRow, IntelCampaignRow, IntelCandidateRow, IntelDeploymentRow };
export {
  heartbeatLabel,
  nextActionLabel,
  progressLabel,
  readinessTone,
  type OperatorEvidenceItem,
  type OperatorNextAction,
} from "./operator-status";

/**
 * Intelligence Operations feeds (design handoff: Intelligence Operations
 * Console). One reader per console area, each an OUTCOME-PRESERVING read that
 * lands in the shared `OverviewSourceResult` envelope:
 *
 *   · a failed read is `unavailable` + machine reason code — never zero,
 *     never a cached value styled as live (design principle 1);
 *   · a refused read is `permission_limited` with data withheld;
 *   · an unset service URL is `not_configured` (identifiable locally);
 *   · a successful read with no rows is `empty` (a truthful zero).
 *
 * Real backends behind each area:
 *   Sources / Sync / Review / Coverage / Licenses → identity-svc's
 *   PLATFORM_ADMIN-only curriculum-sync surface
 *   (services/identity-svc/src/routes/platform-curriculum-sync.ts).
 *   Datasets / Campaigns / Evals / Deployments → model-serving-svc's
 *   model-program + deployment registries.
 *   Audit → admin-svc audit log (the same feed the Global audit console uses).
 *   Alerts → DERIVED server-side from the same real reads (failing/stale
 *   connectors, licence expiry, dead-letter runs) — each alert names its
 *   condition code and clears only when the underlying read clears.
 *   Adaptive policy → no service exposes a policy read model yet; the reader
 *   reports that honestly (`unavailable` + ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED)
 *   instead of inventing serving/shadow metrics.
 *
 * NO fixtures in this module — an intel console never renders invented
 * pipeline state, in any environment. Empty and unavailable states are part
 * of the design and render as themselves.
 */

// ---------------------------------------------------------------------------
// Shared plumbing
// ---------------------------------------------------------------------------

const A = (w: any, ...keys: string[]): any[] => {
  for (const k of keys) if (Array.isArray(w?.[k])) return w[k];
  return Array.isArray(w) ? w : [];
};
const str = (v: any, d = ""): string => (v == null ? d : String(v));
const num = (v: any): number => Number(v ?? 0);
const numOrNull = (v: any): number | null => (v == null ? null : Number(v));
const iso = (v: any): string | null => (v == null ? null : String(v));

async function readIntel<T>(opts: {
  svc: SvcName;
  path: string;
  source: string;
  adapt: (w: any) => T;
  isEmpty?: (data: T) => boolean;
  requiredLists?: readonly string[];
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
    const wire = meta.body as Record<string, unknown> | null;
    if (controlPlaneEnabled() && opts.requiredLists?.some(key => !Array.isArray(wire?.[key]))) {
      throw new Error("invalid_collection");
    }
    const stamp = wire?.observedAt ?? wire?.asOf;
    const sourceAsOf = controlPlaneEnabled() && typeof stamp === "string" && Number.isFinite(Date.parse(stamp))
      ? stamp : undefined;
    const data = opts.adapt(meta.body);
    const empty = opts.isEmpty ? opts.isEmpty(data) : Array.isArray(data) && data.length === 0;
    return { ...base, state: empty ? "empty" : "ok", data, ...(sourceAsOf ? { sourceAsOf } : {}) };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/** The honest "this backend does not exist yet" result (adaptive policy). */
export function notServed<T>(source: string, reasonCode: string): OverviewSourceResult<T> {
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
// Curriculum Sources (identity-svc · curriculum-sync connectors)
// ---------------------------------------------------------------------------

export interface IntelSourceRow {
  connectorId: string;
  /** Stable machine code, e.g. "us-ccss-csp". */
  code: string;
  name: string;
  authority: string;
  jurisdiction: string;
  region: string | null;
  framework: string;
  connectorKind: string;
  parserVersion: string;
  verificationStatus: "verified" | "unverified" | "disputed" | "revoked";
  /** Instructional / model-training rights from the descriptor licence block. */
  instructionalAllowed: boolean;
  trainingAllowed: boolean;
  licenseIdentifier: string;
  licenseUntil: string | null;
  refreshCadence: string;
  scheduleEnabled: boolean;
  paused: boolean;
  pausedReason: string | null;
  lastCheckedAt: string | null;
  lastChangedAt: string | null;
  nextCheckAt: string | null;
  lastUpstreamVersion: string | null;
  /** sha256 of the last retrieved artifact — content identity, monospace. */
  lastArtifactSha256: string | null;
  consecutiveFailures: number;
  hasRegisteredAdapter: boolean;
  /** Derived operational state for the State column. */
  state: "healthy" | "sync_failing" | "license_expiring" | "paused" | "drafts_held" | "stale" | "revoked" | "unverified";
  stateReasonCode: string | null;
}

function deriveSourceState(c: {
  paused: boolean;
  consecutiveFailures: number;
  verificationStatus: string;
  licenseUntil: string | null;
}): { state: IntelSourceRow["state"]; reason: string | null } {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  if (c.verificationStatus === "revoked") return { state: "revoked", reason: "SRC_REVOKED" };
  if (c.paused) return { state: "paused", reason: null };
  if (c.consecutiveFailures >= 3) {
    return { state: "sync_failing", reason: `SRC_SYNC_FAILING · ${c.consecutiveFailures} consecutive` };
  }
  if (c.licenseUntil && c.licenseUntil < today) return { state: "license_expiring", reason: "LICENSE_EXPIRED" };
  if (c.licenseUntil && c.licenseUntil <= soon) return { state: "license_expiring", reason: "LICENSE_EXPIRY_30D" };
  // Unverified sources hold their drafts by pipeline contract (sync gate).
  if (c.verificationStatus === "unverified") return { state: "drafts_held", reason: "SRC_UNVERIFIED_DRAFTS_HELD" };
  if (c.verificationStatus === "disputed") return { state: "paused", reason: "AUTHORITY_DISPUTE" };
  return { state: "healthy", reason: null };
}

const adaptSourceRows = (w: any): IntelSourceRow[] =>
  A(w, "connectors").map((c: any) => {
    const d = c.descriptor ?? {};
    const license = d.license ?? {};
    const verification = (["verified", "unverified", "disputed", "revoked"].includes(str(c.verificationStatus))
      ? str(c.verificationStatus)
      : "unverified") as IntelSourceRow["verificationStatus"];
    const licenseUntil = license.licenseEffectiveUntil ? str(license.licenseEffectiveUntil) : null;
    const derived = deriveSourceState({
      paused: Boolean(c.paused),
      consecutiveFailures: num(c.consecutiveFailures),
      verificationStatus: verification,
      licenseUntil,
    });
    return {
      connectorId: str(c.id),
      code: str(c.sourceId),
      name: str(d.displayName ?? d.authorityName ?? c.sourceId),
      authority: str(d.authorityName ?? d.authority, "—"),
      jurisdiction: str(c.jurisdiction),
      region: c.region ? str(c.region) : null,
      framework: str(c.frameworkCode),
      connectorKind: str(c.connectorKind),
      parserVersion: str(c.parserVersion),
      verificationStatus: verification,
      instructionalAllowed: Boolean(license.instructionalUseAllowed),
      trainingAllowed: Boolean(license.modelTrainingUseAllowed),
      licenseIdentifier: str(license.licenseIdentifier, "rights-not-established"),
      licenseUntil,
      refreshCadence: str(c.refreshCadence),
      scheduleEnabled: Boolean(c.scheduleEnabled),
      paused: Boolean(c.paused),
      pausedReason: c.pausedReason ? str(c.pausedReason) : null,
      lastCheckedAt: iso(c.lastCheckedAt),
      lastChangedAt: iso(c.lastChangedAt),
      nextCheckAt: iso(c.nextCheckAt),
      lastUpstreamVersion: c.lastUpstreamVersion ? str(c.lastUpstreamVersion) : null,
      lastArtifactSha256: c.lastArtifactSha256 ? str(c.lastArtifactSha256) : null,
      consecutiveFailures: num(c.consecutiveFailures),
      hasRegisteredAdapter: Boolean(c.hasRegisteredAdapter),
      state: derived.state,
      stateReasonCode: derived.reason,
    };
  });

export const getIntelSources = (): Promise<OverviewSourceResult<IntelSourceRow[]>> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-sync/connectors",
    requiredLists: ["connectors"],
    source: "identity-svc · curriculum-sync connectors",
    adapt: adaptSourceRows,
  });

// ---------------------------------------------------------------------------
// Sync Runs (identity-svc · curriculum-sync runs)
// ---------------------------------------------------------------------------

// Pure pieces (stages, run shape, stage verdicts) live in ./intel-shared so
// client islands can import them without the server-only poison.
export { SYNC_STAGES, stageVerdicts, type SyncStage, type IntelSyncRun } from "./intel-shared";
import type { IntelSyncRun } from "./intel-shared";

const RUN_STATUSES = ["pending", "running", "unchanged", "succeeded", "blocked", "failed", "dead_letter"];

const adaptRun = (r: any): IntelSyncRun => ({
  id: str(r.id),
  connectorId: str(r.connectorId),
  trigger: str(r.trigger, "schedule"),
  stage: str(r.stage, "check"),
  status: (RUN_STATUSES.includes(str(r.status)) ? str(r.status) : "pending") as IntelSyncRun["status"],
  attempts: num(r.attempts),
  maxAttempts: num(r.maxAttempts) || 3,
  startedAt: iso(r.startedAt),
  finishedAt: iso(r.finishedAt),
  createdAt: iso(r.createdAt),
  nextAttemptAt: iso(r.nextAttemptAt),
  errorCode: r.errorCode ? str(r.errorCode) : null,
  blockers: A(r, "blockers").map((b: any) => ({ code: str(b.code), detail: b.detail ? str(b.detail) : undefined })),
  changeDetected: Boolean(r.diffId ?? r.draftVersionId),
  draftVersionId: r.draftVersionId ? str(r.draftVersionId) : null,
  diffId: r.diffId ? str(r.diffId) : null,
  correlationId: str(r.correlationId),
});

export const getIntelSyncRuns = (limit = 100): Promise<OverviewSourceResult<IntelSyncRun[]>> =>
  readIntel({
    svc: "identity",
    path: `/api/platform/curriculum-sync/runs?limit=${Math.min(Math.max(limit, 1), 200)}`,
    requiredLists: ["runs"],
    source: "identity-svc · curriculum-sync runs",
    adapt: (w) => A(w, "runs").map(adaptRun),
  });

// ---------------------------------------------------------------------------
// Curriculum Review (identity-svc · pending source diffs)
// ---------------------------------------------------------------------------

export interface IntelReviewCandidate {
  diffId: string;
  connectorId: string;
  runId: string | null;
  candidateVersionId: string;
  candidateTitle: string | null;
  candidateSubject: string | null;
  candidateStatus: string | null;
  candidateVersionNumber: number | null;
  baselineVersionId: string | null;
  added: number;
  removed: number;
  changed: number;
  reviewState: string;
  createdAt: string | null;
  /** Mean AI mapping confidence when the diff engine reported one. */
  aiConfidence: number | null;
}

const adaptReviewQueue = (w: any): IntelReviewCandidate[] =>
  A(w, "queue").map((entry: any) => {
    const d = entry.diff ?? {};
    const v = entry.candidateVersion ?? {};
    const summary = d.summary ?? d.impact ?? {};
    return {
      diffId: str(d.id),
      connectorId: str(d.connectorId),
      runId: d.runId ? str(d.runId) : null,
      candidateVersionId: str(d.candidateVersionId),
      candidateTitle: v.title ? str(v.title) : null,
      candidateSubject: v.subject ? str(v.subject) : null,
      candidateStatus: v.status ? str(v.status) : null,
      candidateVersionNumber: v.versionNumber == null ? null : num(v.versionNumber),
      baselineVersionId: d.baselineVersionId ? str(d.baselineVersionId) : null,
      added: num(summary.added ?? d.addedCount),
      removed: num(summary.removed ?? d.removedCount),
      changed: num(summary.changed ?? d.changedCount),
      reviewState: str(d.reviewState, "pending"),
      createdAt: iso(d.createdAt),
      aiConfidence: numOrNull(summary.meanConfidence ?? d.meanConfidence),
    };
  });

export const getIntelReviewQueue = (): Promise<OverviewSourceResult<IntelReviewCandidate[]>> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-sync/review-queue",
    requiredLists: ["queue"],
    source: "identity-svc · curriculum-sync review queue",
    adapt: adaptReviewQueue,
  });

/** One diff row (review decision state + counts + impact aggregates). */
export interface IntelDiffRow {
  id: string;
  connectorId: string;
  runId: string | null;
  candidateVersionId: string;
  previousVersionId: string | null;
  changeCounts: Record<string, number>;
  impactCounts: Record<string, number>;
  changeOrigin: string;
  reviewState: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  diffSha256: string | null;
  createdAt: string | null;
}

const adaptDiffRow = (d: any): IntelDiffRow => ({
  id: str(d.id),
  connectorId: str(d.connectorId),
  runId: d.runId ? str(d.runId) : null,
  candidateVersionId: str(d.candidateVersionId),
  previousVersionId: d.previousVersionId ? str(d.previousVersionId) : null,
  changeCounts: (d.changeCounts ?? {}) as Record<string, number>,
  impactCounts: (d.impactCounts ?? {}) as Record<string, number>,
  changeOrigin: str(d.changeOrigin, "content"),
  reviewState: str(d.reviewState, "pending"),
  reviewedBy: d.reviewedBy ? str(d.reviewedBy) : null,
  reviewedAt: iso(d.reviewedAt),
  reviewNote: d.reviewNote ? str(d.reviewNote) : null,
  diffSha256: d.diffSha256 ? str(d.diffSha256) : null,
  createdAt: iso(d.createdAt),
});

export const getIntelDiff = (diffId: string): Promise<OverviewSourceResult<IntelDiffRow>> =>
  readIntel({
    svc: "identity",
    path: `/api/platform/curriculum-sync/diffs/${encodeURIComponent(diffId)}`,
    source: "identity-svc · curriculum-sync diff",
    adapt: (w) => adaptDiffRow(w?.diff ?? w),
    isEmpty: () => false,
  });

/**
 * The full semantic diff document (content-addressed, from object storage).
 * Kept as the diff engine's own shape — the review screen renders sections
 * defensively so a document version bump degrades to "unrenderable section",
 * never to invented content.
 */
export const getIntelDiffDocument = (diffId: string): Promise<OverviewSourceResult<any>> =>
  readIntel({
    svc: "identity",
    path: `/api/platform/curriculum-sync/diffs/${encodeURIComponent(diffId)}/document`,
    source: "identity-svc · semantic diff document",
    adapt: (w) => w,
    isEmpty: () => false,
  });

// ---------------------------------------------------------------------------
// Coverage (identity-svc · per-connector version coverage)
// ---------------------------------------------------------------------------

export interface IntelCoverageRow {
  connectorId: string;
  code: string;
  jurisdiction: string;
  region: string | null;
  framework: string;
  subjectScope: string[];
  verificationStatus: string;
  paused: boolean;
  licenseIdentifier: string;
  /** subject → { status → count } for versions produced by this connector. */
  versionsBySubject: Record<string, Record<string, number>>;
}

export const getIntelCoverage = (): Promise<OverviewSourceResult<IntelCoverageRow[]>> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-sync/coverage",
    source: "identity-svc · curriculum-sync coverage",
    adapt: (w) =>
      A(w, "coverage").map((c: any) => ({
        connectorId: str(c.connectorId),
        code: str(c.sourceId),
        jurisdiction: str(c.jurisdiction),
        region: c.region ? str(c.region) : null,
        framework: str(c.frameworkCode),
        subjectScope: Array.isArray(c.subjectScope) ? c.subjectScope.map(String) : [],
        verificationStatus: str(c.verificationStatus, "unverified"),
        paused: Boolean(c.paused),
        licenseIdentifier: str(c.licenseIdentifier, "rights-not-established"),
        versionsBySubject: c.versionsBySubject ?? {},
      })),
  });

/**
 * Learner-resolution counts (assignments ⋈ learners) come from the separate
 * curriculum-ops aggregate; the coverage console reads it independently so a
 * failure there degrades ONLY those cells (rendered Unavailable, not zero) —
 * per-cell honesty exactly as the design's partial banner demonstrates.
 */
export interface IntelCoverageResolution {
  learners: number | null;
  covered: number | null;
  fallback: number | null;
}

export const getIntelCoverageResolution = (): Promise<OverviewSourceResult<IntelCoverageResolution>> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-ops",
    source: "identity-svc · curriculum-ops coverage aggregate",
    adapt: (w) => ({
      learners: numOrNull(w?.coverage?.learners),
      covered: numOrNull(w?.coverage?.covered),
      fallback: numOrNull(w?.coverage?.fallback),
    }),
    isEmpty: (d) => d.learners == null && d.covered == null && d.fallback == null,
  });

// ---------------------------------------------------------------------------
// Licenses (identity-svc · licence review, ComplianceRead-gated)
// ---------------------------------------------------------------------------

export interface IntelLicenseRow {
  connectorId: string;
  code: string;
  jurisdiction: string;
  licenseIdentifier: string;
  rightsHolder: string;
  instructionalAllowed: boolean;
  trainingAllowed: boolean;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  agreementReference: string | null;
  state: "current" | "expiring" | "expired" | "not_yet_effective" | "rights_not_established";
}

const adaptLicenseRow = (r: any): IntelLicenseRow => ({
  connectorId: str(r.connectorId),
  code: str(r.sourceId),
  jurisdiction: str(r.jurisdiction),
  licenseIdentifier: str(r.licenseIdentifier, "rights-not-established"),
  rightsHolder: str(r.rightsHolder, "—"),
  instructionalAllowed: Boolean(r.instructionalUseAllowed),
  trainingAllowed: Boolean(r.modelTrainingUseAllowed),
  effectiveFrom: iso(r.licenseEffectiveFrom),
  effectiveUntil: iso(r.licenseEffectiveUntil),
  agreementReference: r.agreementReference ? str(r.agreementReference) : null,
  state: (["current", "expiring", "expired", "not_yet_effective", "rights_not_established"].includes(str(r.state))
    ? str(r.state)
    : "rights_not_established") as IntelLicenseRow["state"],
});

export const getIntelLicenses = (): Promise<
  OverviewSourceResult<{ needsAttention: IntelLicenseRow[]; current: IntelLicenseRow[] }>
> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-sync/license-review?horizonDays=30",
    requiredLists: ["needsAttention", "current"],
    source: "identity-svc · curriculum-sync licence review",
    adapt: (w) => ({
      needsAttention: A(w, "needsAttention").map(adaptLicenseRow),
      current: A(w, "current").map(adaptLicenseRow),
    }),
    isEmpty: (d) => d.needsAttention.length === 0 && d.current.length === 0,
  });

// ---------------------------------------------------------------------------
// Training-source cards (model-serving-svc · source-card registry, CC-11)
// ---------------------------------------------------------------------------

// Pure adapter pieces live in ./intel-source-cards so client islands and the
// vitest suite import them without the server-only poison.
export {
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_STATES,
  adaptSourceCardRow,
  adaptSourceCardRows,
  awaitingReview,
  sourceCardAttention,
  type IntelSourceCardRow,
  type SourceCardClassification,
  type SourceCardState,
} from "./intel-source-cards";
import { adaptSourceCardRows, type IntelSourceCardRow } from "./intel-source-cards";

/**
 * Every training-source card revision the registry holds (migration 0250):
 * evidence, verbatim-licence digest, tri-state rights facts, automation
 * suggestion, derived state and decision count. Decisions themselves are
 * signed events recorded through the governed API — this console renders
 * them, it never records them.
 */
export const getIntelSourceCards = (): Promise<OverviewSourceResult<IntelSourceCardRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: programReadPath("/model-program/source-cards"),
    source: "model-serving-svc · training-source cards",
    adapt: adaptSourceCardRows,
  });

// ---------------------------------------------------------------------------
// Stale / failing sources (drives derived alerts + overview health)
// ---------------------------------------------------------------------------

export interface IntelStaleRow {
  connectorId: string;
  code: string;
  jurisdiction: string;
  verificationStatus: string;
  refreshCadence: string;
  lastCheckedAt: string | null;
  consecutiveFailures: number;
  staleBySla: boolean;
  failing: boolean;
}

export const getIntelStale = (): Promise<
  OverviewSourceResult<{ stale: IntelStaleRow[]; healthy: IntelStaleRow[] }>
> =>
  readIntel({
    svc: "identity",
    path: "/api/platform/curriculum-sync/stale",
    requiredLists: ["stale", "healthy"],
    source: "identity-svc · curriculum-sync staleness",
    adapt: (w) => {
      const row = (r: any): IntelStaleRow => ({
        connectorId: str(r.connectorId),
        code: str(r.sourceId),
        jurisdiction: str(r.jurisdiction),
        verificationStatus: str(r.verificationStatus, "unverified"),
        refreshCadence: str(r.refreshCadence),
        lastCheckedAt: iso(r.lastCheckedAt),
        consecutiveFailures: num(r.consecutiveFailures),
        staleBySla: Boolean(r.staleBySla),
        failing: Boolean(r.failing),
      });
      return { stale: A(w, "stale").map(row), healthy: A(w, "healthy").map(row) };
    },
    isEmpty: (d) => d.stale.length === 0 && d.healthy.length === 0,
  });

// ---------------------------------------------------------------------------
// Model plane (model-serving-svc · model program + deployments)
// ---------------------------------------------------------------------------

export interface IntelDatasetRow {
  id: string;
  status: string;
  purpose: string | null;
  itemCount: number | null;
  sourceCount: number | null;
  rightsSummary: string | null;
  consentScope: string | null;
  builtAt: string | null;
  contentDigest: string | null;
  blockedReason: string | null;
  /** Grant/source lineage entries when the registry serves them. */
  lineage: { sourceId: string; grantId: string | null; items: number | null; rights: string | null }[];
}

export const getIntelDatasets = (): Promise<OverviewSourceResult<IntelDatasetRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: programReadPath("/model-program/manifests"),
    requiredLists: ["manifests"],
    source: "model-serving-svc · dataset manifests",
    adapt: (w) =>
      A(w, "manifests").map((m: any) => ({
        id: str(m.id ?? m.manifest_id),
        status: str(m.status, "draft"),
        purpose: m.purpose ? str(m.purpose) : null,
        itemCount: numOrNull(m.item_count ?? m.itemCount),
        sourceCount: numOrNull(m.source_count ?? m.sourceCount ?? (Array.isArray(m.sources) ? m.sources.length : null)),
        rightsSummary: m.rights_summary ? str(m.rights_summary) : null,
        consentScope: m.consent_scope ? str(m.consent_scope) : null,
        builtAt: iso(m.built_at ?? m.builtAt),
        contentDigest: m.content_digest ? str(m.content_digest) : null,
        blockedReason: m.blocked_reason ? str(m.blocked_reason) : null,
        lineage: A(m, "sources", "lineage").map((s: any) => ({
          sourceId: str(s.source_id ?? s.id),
          grantId: s.grant_id ? str(s.grant_id) : null,
          items: numOrNull(s.item_count ?? s.items),
          rights: s.rights ? str(s.rights) : null,
        })),
      })),
  });

/**
 * Training campaigns — C13: read from the VERSIONED status endpoint
 * (`campaign-summary/1` pages) instead of the raw registry listing, which
 * omitted every progress/heartbeat/candidate field the console expected.
 * The projection keeps every pre-C13 row field and ADDS the typed ones;
 * `blockedReason` / `nextActions` are the producer's, rendered verbatim.
 */
export const getIntelCampaigns = (): Promise<OverviewSourceResult<IntelCampaignRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: OPERATOR_STATUS_PATHS.campaigns,
    source: "model-serving-svc · campaign status (campaign-summary/1)",
    adapt: (w) => adaptCampaignStatusPage(w).items.map(campaignRowFromStatus),
  });

/** Completed runs as CANDIDATES (derivative qualification) — a separate
 *  document kind from the base-model registry's evaluation rows. */
export const getIntelCandidates = (): Promise<OverviewSourceResult<IntelCandidateRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: OPERATOR_STATUS_PATHS.candidates,
    source: "model-serving-svc · candidates (candidate/1)",
    adapt: (w) => adaptCandidatePage(w).items.map(candidateRowFromStatus),
  });

/**
 * Base-model registry — C13: `base-model/1` documents with the TYPED
 * `evaluationState` (candidate | evaluating | approved | rejected). This is
 * base-model EVALUATION, distinct from derivative qualification (see
 * getIntelCandidates); the legacy `decision` string is kept only for
 * compatibility and is never parsed by the consoles.
 */
export const getIntelBaseModels = (): Promise<OverviewSourceResult<IntelBaseModelRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: OPERATOR_STATUS_PATHS.baseModels,
    source: "model-serving-svc · base-model status (base-model/1)",
    adapt: (w) => adaptBaseModelPage(w).items.map(baseModelRowFromStatus),
  });

/**
 * Deployments — C13: `deployment/1` documents. The old adapter read
 * `rollback_target` / `rollbackTarget`, keys the registry never served, so
 * `rollback_deployment_id` was always dropped; the row now maps the
 * producer's `rollback` block (id, availability, resolved target) and the
 * serve-time verdict (`servable`, `reasonCodes`, ceiling) verbatim.
 */
export const getIntelDeployments = (): Promise<OverviewSourceResult<IntelDeploymentRow[]>> =>
  readIntel({
    svc: "model-serving",
    path: OPERATOR_STATUS_PATHS.deployments,
    source: "model-serving-svc · deployment status (deployment/1)",
    adapt: (w) => adaptDeploymentPage(w).items.map(deploymentRowFromStatus),
  });

// ---------------------------------------------------------------------------
// Derived alerts — computed from the SAME real reads, condition-coded
// ---------------------------------------------------------------------------

export interface IntelAlert {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  conditionCode: string;
  /** Console that owns the condition (deep-link target). */
  href: string;
  since: string | null;
  /** Message keys + values for the rendered title/detail (platformB.intelPages.alerts.derived). */
  copy?: { titleKey: string; detailKey: string; values: Record<string, string | number> };
}

/**
 * Alerts are DERIVED from live reads, never stored fabrications: a failing
 * connector, an SLA-stale source, an expiring/expired licence, a dead-letter
 * run. Each alert clears only when its underlying condition clears — there
 * is no ack store yet (no alerts-svc), and the console says so instead of
 * pretending acknowledgements persist.
 */
export function deriveIntelAlerts(inputs: {
  stale: OverviewSourceResult<{ stale: IntelStaleRow[]; healthy: IntelStaleRow[] }>;
  licenses: OverviewSourceResult<{ needsAttention: IntelLicenseRow[]; current: IntelLicenseRow[] }>;
  runs: OverviewSourceResult<IntelSyncRun[]>;
}): IntelAlert[] {
  const alerts: IntelAlert[] = [];
  for (const row of inputs.stale.data?.stale ?? []) {
    if (row.failing) {
      alerts.push({
        id: `failing:${row.connectorId}`,
        severity: "critical",
        title: `Source sync failing — ${row.code}`,
        detail: `${row.consecutiveFailures} consecutive failed runs. Draft production is stalled for this source.`,
        conditionCode: "SYNC_SRC_FAILING",
        copy: { titleKey: "failingTitle", detailKey: "failingDetail", values: { code: row.code, failures: row.consecutiveFailures } },
        href: "/platform/intel/sources",
        since: row.lastCheckedAt,
      });
    } else if (row.staleBySla) {
      alerts.push({
        id: `stale:${row.connectorId}`,
        severity: "warning",
        title: `Source stale — ${row.code}`,
        detail: `No successful check inside 1.5× its ${row.refreshCadence} cadence window.`,
        conditionCode: "SYNC_SRC_STALE",
        copy: { titleKey: "staleTitle", detailKey: "staleDetail", values: { code: row.code, cadence: String(row.refreshCadence) } },
        href: "/platform/intel/sources",
        since: row.lastCheckedAt,
      });
    }
  }
  for (const lic of inputs.licenses.data?.needsAttention ?? []) {
    alerts.push({
      id: `license:${lic.connectorId}`,
      severity: lic.state === "expired" ? "critical" : "warning",
      title: `Licence ${lic.state === "expired" ? "expired" : lic.state.replace(/_/g, " ")} — ${lic.code}`,
      detail: `${lic.licenseIdentifier} · rights holder ${lic.rightsHolder}${lic.effectiveUntil ? ` · until ${lic.effectiveUntil}` : ""}`,
      conditionCode: lic.state === "expired" ? "LICENSE_EXPIRED" : "LICENSE_EXPIRY_30D",
      copy: {
        titleKey: "licenseTitle",
        detailKey: lic.effectiveUntil ? "licenseDetailUntil" : "licenseDetail",
        values: {
          state: lic.state.replace(/_/g, " "),
          code: lic.code,
          licence: lic.licenseIdentifier,
          holder: lic.rightsHolder,
          until: lic.effectiveUntil ?? "",
        },
      },
      href: "/platform/intel/licenses",
      since: lic.effectiveUntil,
    });
  }
  for (const run of inputs.runs.data ?? []) {
    if (run.status === "dead_letter") {
      alerts.push({
        id: `dlq:${run.id}`,
        severity: "critical",
        title: "Sync run dead-lettered",
        detail: `Run ${run.id.slice(0, 8)} exhausted ${run.maxAttempts} attempts${run.errorCode ? ` (${run.errorCode})` : ""}. Requeue after fixing the cause.`,
        conditionCode: "SYNC_RUN_DEAD_LETTER",
        copy: {
          titleKey: "deadLetterTitle",
          detailKey: run.errorCode ? "deadLetterDetailCode" : "deadLetterDetail",
          values: { id: run.id.slice(0, 8), max: run.maxAttempts, error: run.errorCode ?? "" },
        },
        href: "/platform/intel/sync",
        since: run.finishedAt ?? run.createdAt,
      });
    }
  }
  const sev = { critical: 0, warning: 1, info: 2 } as const;
  return alerts.sort((a, b) => sev[a.severity] - sev[b.severity]);
}
