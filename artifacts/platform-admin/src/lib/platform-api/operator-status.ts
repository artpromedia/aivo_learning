/**
 * Operator status (C13) — pure, isomorphic adapters over the VERSIONED
 * read model model-serving-svc serves under
 * `/api/model-serving/model-program/status/*` (producer:
 * services/model-serving-svc/src/model_serving_svc/operator_status.py).
 *
 * No "server-only" poison so client islands and vitest can import it; the
 * server readers in ./intel.ts wrap these in the OverviewSourceResult
 * discipline. Runtime validation is zod-free and matches the sibling
 * adapters (model-readiness.ts): a document whose `kind` is not the one
 * expected THROWS, so the read resolves to `unavailable` (adapter_error)
 * instead of an empty-but-plausible table.
 *
 * Honesty rules preserved verbatim from the producer:
 *   - a stale heartbeat renders as "stale (Xs)" — never as 0 %; the last
 *     MEASURED progress stays what it was (`progressLabel`);
 *   - `qualificationState` / `candidateState` / `evaluationState` are the
 *     producer's typed fields — nothing here derives a state from a label;
 *   - `blockedReason` and `nextActions` are rendered VERBATIM: the Python
 *     DTO is the single source, so CLI output and the console agree.
 *
 * The fixtures under __fixtures__/operator-status are the byte-exact output
 * of the Python builders (services/model-serving-svc/tests/
 * test_operator_status_dtos.py regenerates and compares them), and
 * __tests__/operator-status-adapter.test.ts drives every adapter here from
 * them — the two sides cannot drift silently.
 */

export const PAGE_KIND = "aivo.operator-status.page/1";
export const CAMPAIGN_SUMMARY_KIND = "aivo.operator-status.campaign-summary/1";
export const CAMPAIGN_DETAIL_KIND = "aivo.operator-status.campaign-detail/1";
export const CANDIDATE_KIND = "aivo.operator-status.candidate/1";
export const BASE_MODEL_KIND = "aivo.operator-status.base-model/1";
export const DEPLOYMENT_KIND = "aivo.operator-status.deployment/1";
export const READINESS_KIND = "aivo.operator-status.readiness/1";

/** Paths the server readers use (base URL is MODEL_SERVING_SVC_URL). */
export const OPERATOR_STATUS_PATHS = {
  campaigns: "/api/model-serving/model-program/status/campaigns?limit=100",
  campaignDetail: (id: string) => `/api/model-serving/model-program/status/campaigns/${encodeURIComponent(id)}`,
  candidates: "/api/model-serving/model-program/status/candidates?limit=100",
  baseModels: "/api/model-serving/model-program/status/base-models",
  deployments: "/api/model-serving/model-program/status/deployments?limit=200",
  readiness: "/api/model-serving/model-program/status/readiness",
} as const;

export const NEXT_ACTION_KINDS = ["cli", "api", "human"] as const;
export type NextActionKind = (typeof NEXT_ACTION_KINDS)[number];

export const EVIDENCE_STATES = ["measured", "synthetic", "missing", "stale"] as const;
export type EvidenceState = (typeof EVIDENCE_STATES)[number];

export const QUALIFICATION_STATES = ["unevaluated", "evaluating", "qualified", "rejected", "not_applicable"] as const;
export type QualificationState = (typeof QUALIFICATION_STATES)[number];

export const CANDIDATE_STATES = [
  "none",
  "training-completed",
  "upload-pending",
  "evaluating",
  "evaluation-failed",
  "candidate-ready",
  "qualified",
  "rejected",
] as const;
export type CandidateState = (typeof CANDIDATE_STATES)[number];

export const BASE_MODEL_EVALUATION_STATES = ["candidate", "evaluating", "approved", "rejected"] as const;
export type BaseModelEvaluationState = (typeof BASE_MODEL_EVALUATION_STATES)[number];

export const READINESS_OUTCOMES = ["PASS", "HOLD", "BLOCKED_REAL_ENV"] as const;
export type ReadinessOutcome = (typeof READINESS_OUTCOMES)[number];
export const READINESS_RESULTS = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"] as const;
export type ReadinessResultName = (typeof READINESS_RESULTS)[number];

export interface OperatorNextAction {
  action: string;
  kind: NextActionKind;
  command: string | null;
  capability: string | null;
  /** true = the edge exists and every visible prerequisite holds; false = a
   *  visible prerequisite fails (the route would refuse); null = depends on
   *  the caller's authority. */
  allowed: boolean | null;
  operation: string | null;
  runbook: string | null;
  reason: string | null;
}

export interface OperatorEvidenceItem {
  name: string;
  state: EvidenceState;
  provenance: string | null;
  asOf: string | null;
  note: string | null;
}

export interface CampaignHeartbeat {
  lastAt: string | null;
  ageSeconds: number | null;
  /** null = cannot be dated (unknown is neither fresh nor dead). */
  fresh: boolean | null;
  source: string | null;
}

export interface CampaignProgress {
  phase: string | null;
  stepsDone: number | null;
  stepsPlanned: number | null;
  /** Only when both counts are known — never invented. */
  percent: number | null;
  attempt: number | null;
  asOf: string | null;
  measured: boolean;
  schema: string;
}

export interface CampaignRollback {
  rollbackDeploymentId: string | null;
  rollbackAvailable: boolean;
  rollbackTarget: {
    deploymentId: string | null;
    modelId: string | null;
    modelVersion: string | null;
    stage: string | null;
    active: boolean;
    artifactDigest: string | null;
  } | null;
  reason: string | null;
}

export interface CandidateSummary {
  state: CandidateState;
  eligible: boolean;
  bundleDigest: string | null;
  adapterDigest: string | null;
  baseWeightsDigest: string | null;
  tokenizerDigest: string | null;
  recipeId: string | null;
  recipeVersion: string | null;
  imageDigest: string | null;
  sourceSha: string | null;
  gpuProfile: string | null;
  remoteKeys: Record<string, string | null> | null;
  remoteVerifiedAt: string | null;
  evaluation: {
    status: "ran" | "not_run" | "failed" | null;
    scorecardDigest: string | null;
    suiteVersion: string | null;
    failedCategories: string[];
    blockers: string[];
  };
  receipts: Record<string, string> | null;
}

export interface CampaignPool {
  pool: string | null;
  ceiling: { name: string; maxStage: string; allowedDataClasses: string[] } | null;
  highestStage: string | null;
  bindings: {
    deploymentId: string | null;
    stage: string | null;
    active: boolean;
    artifactDigest: string | null;
    receiptStatus: string | null;
    rollbackDeploymentId: string | null;
  }[];
}

export interface CampaignStatusRow {
  kind: string;
  schema: string;
  observedAt: string | null;
  id: string;
  name: string | null;
  jobKind: string | null;
  familyMember: string | null;
  modelVersion: string | null;
  track: string | null;
  status: string;
  base: { registryId: string | null; modelRef: string | null; approvalStatus: string | null; approvalStatusKnown: boolean } | null;
  dataset: { manifestIds: string[]; manifestDigests: string[]; roles: string[]; dataOrigins: string[]; releaseId: string | null };
  approvals: {
    createdBy: string | null;
    approvedBy: string | null;
    approvedAt: string | null;
    cancelledBy: string | null;
    cancelledAt: string | null;
    qualifiedBy: string | null;
  };
  attempt: number;
  maxAttempts: number;
  claim: { claimedBy: string | null; leaseExpiresAt: string | null; leaseActive: boolean };
  heartbeat: CampaignHeartbeat;
  staleHeartbeat: boolean;
  progress: CampaignProgress;
  failure: { code: string; detail: string | null; source: string } | null;
  checkpoint: Record<string, unknown> | null;
  artifact: {
    artifactDigest: string | null;
    receiptDigest: string | null;
    receiptPresent: boolean;
    peftAdapter: Record<string, unknown> | null;
    bundle: Record<string, unknown> | null;
  };
  receiptDigests: string[];
  spend: Record<string, number | null> | null;
  candidate: CandidateSummary | null;
  qualificationState: QualificationState;
  qualificationSource: string;
  candidateState: CandidateState;
  pool: CampaignPool;
  rollback: CampaignRollback;
  evidence: OperatorEvidenceItem[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CampaignDetailRow extends CampaignStatusRow {
  config: { configDigest: string | null; evalSuiteVersion: string | null; codeSha: string | null; priority: number | null; keys: string[] };
  manifests: {
    manifestId: string | null;
    role: string | null;
    datasetName: string | null;
    version: string | null;
    manifestDigest: string | null;
    dataOrigin: string | null;
  }[];
  history: {
    fromStatus: string | null;
    toStatus: string | null;
    actor: string | null;
    reason: string | null;
    details: Record<string, unknown> | null;
    createdAt: string | null;
  }[];
  scorecard: {
    scorecardId: string | null;
    dataOrigin: string | null;
    evaluatedAt: string | null;
    evalSuiteVersion: string | null;
    artifactDigest: string | null;
    receiptDigest: string | null;
    passed: boolean | null;
    categories: { category: string; status: string | null }[];
  } | null;
  candidateRecord: Record<string, unknown> | null;
}

export interface CandidateStatusRow {
  kind: string;
  schema: string;
  observedAt: string | null;
  campaignId: string;
  name: string | null;
  jobKind: string | null;
  familyMember: string | null;
  modelVersion: string | null;
  track: string | null;
  campaignStatus: string;
  identityKind: string;
  base: CampaignStatusRow["base"];
  dataset: CampaignStatusRow["dataset"];
  artifact: CampaignStatusRow["artifact"];
  candidate: CandidateSummary;
  candidateState: CandidateState;
  eligible: boolean;
  evaluation: CandidateSummary["evaluation"];
  qualificationState: QualificationState;
  qualificationSource: string;
  pool: CampaignPool;
  rollback: CampaignRollback;
  evidence: OperatorEvidenceItem[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BaseModelStatusRow {
  kind: string;
  observedAt: string | null;
  id: string;
  modelRef: string | null;
  displayName: string | null;
  licenseIdentifier: string | null;
  evaluationState: BaseModelEvaluationState | null;
  weightsDigest: string | null;
  evaluationReportDigest: string | null;
  approval: { approvedBy: string | null; approvedAt: string | null; createdBy: string | null };
  evidence: OperatorEvidenceItem[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  createdAt: string | null;
}

export interface DeploymentStatusRow {
  kind: string;
  observedAt: string | null;
  deploymentId: string;
  modelId: string;
  modelVersion: string | null;
  artifactDigest: string | null;
  stage: string;
  active: boolean;
  identityKind: string;
  pool: string | null;
  gatewayRoute: string | null;
  activatedAt: string | null;
  ageSeconds: number | null;
  receipt: { status: string | null; digest: string | null };
  scorecard: {
    scorecardId: string | null;
    dataOrigin: string | null;
    evaluatedAt: string | null;
    modelVersion: string | null;
    verificationState: string | null;
  } | null;
  certifiedTaskClasses: string[];
  ceiling: { name: string; maxStage: string; issues: string[] } | null;
  rollback: CampaignRollback;
  /** null = the scorecard ledger is unavailable (unknown, not "refused"). */
  servable: boolean | null;
  reasonCodes: string[];
  evidence: OperatorEvidenceItem[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
}

export interface ReadinessResult {
  status: ReadinessOutcome;
  derivedStatus: string | null;
  committedStatus: string | null;
  reasonCodes: string[];
  evidence: OperatorEvidenceItem[];
  gates: { gate: string; owner: string | null; status: string | null }[];
  evidenceAsOf: string | null;
  note: string | null;
}

export interface ReadinessModelRow {
  modelId: string;
  pool: string | null;
  ceiling: { name: string; maxStage: string } | null;
  totalBindings: number | null;
  highestStage: string | null;
  activeTraffic: {
    deploymentId: string | null;
    stage: string | null;
    modelVersion: string | null;
    artifactDigest: string | null;
    rollbackDeploymentId: string | null;
    activatedAt: string | null;
  } | null;
  /** null = registry unconfigured (unknown). */
  servable: boolean | null;
  reasonCodes: string[];
}

export interface ReadinessDocument {
  kind: string;
  observedAt: string | null;
  schema: string;
  registry: string;
  /**
   * P02: a CONFIGURED registry the gateway could not read — the typed reason
   * code (closed vocabulary, model-serving db.REGISTRY_REASON_CODES) and the
   * correlation id that matches ONE sanitized gateway log line. null when the
   * registry was read (or is simply unconfigured: `registry === "unconfigured"`).
   */
  registryError: { reasonCode: string; correlationId: string } | null;
  ledgerState: string;
  evidenceRoot: string;
  results: Record<ReadinessResultName, ReadinessResult>;
  models: ReadinessModelRow[];
  campaigns: { total: number | null; completedWithReceipt: number | null; eligibleCandidates: number | null };
}

export interface StatusPage<T> {
  itemKind: string;
  observedAt: string | null;
  schema: string;
  limit: number;
  count: number;
  nextCursor: string | null;
  items: T[];
  ledgerState?: string;
}

// ---------------------------------------------------------------------------
// Runtime validation (zod-free; throws on an unrecognized document)
// ---------------------------------------------------------------------------

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean => v === true;
const boolOrNull = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const rec = (v: unknown): Rec | null => (isRec(v) ? v : null);

function expectKind(w: unknown, kind: string, what: string): Rec {
  if (!isRec(w) || w.kind !== kind) {
    throw new Error(`${what}: expected kind ${kind}, got ${isRec(w) ? String(w.kind) : typeof w}`);
  }
  return w;
}

function expectPage(w: unknown, itemKind: string): Rec {
  const page = expectKind(w, PAGE_KIND, "operator status page");
  if (page.itemKind !== itemKind || !Array.isArray(page.items)) {
    throw new Error(`operator status page: expected itemKind ${itemKind}`);
  }
  return page;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], what: string): T {
  if (typeof v === "string" && (allowed as readonly string[]).includes(v)) return v as T;
  throw new Error(`${what}: unknown value ${String(v)}`);
}

export function adaptNextAction(raw: unknown): OperatorNextAction {
  if (!isRec(raw) || typeof raw.action !== "string") throw new Error("next action shape unrecognized");
  return {
    action: raw.action,
    kind: oneOf(raw.kind, NEXT_ACTION_KINDS, "next action kind"),
    command: str(raw.command),
    capability: str(raw.capability),
    allowed: boolOrNull(raw.allowed),
    operation: str(raw.operation),
    runbook: str(raw.runbook),
    reason: str(raw.reason),
  };
}

export function adaptEvidenceItem(raw: unknown): OperatorEvidenceItem {
  if (!isRec(raw) || typeof raw.name !== "string") throw new Error("evidence item shape unrecognized");
  return {
    name: raw.name,
    state: oneOf(raw.state, EVIDENCE_STATES, "evidence state"),
    provenance: str(raw.provenance),
    asOf: str(raw.asOf),
    note: str(raw.note),
  };
}

const actions = (v: unknown): OperatorNextAction[] => (Array.isArray(v) ? v.map(adaptNextAction) : []);
const evidence = (v: unknown): OperatorEvidenceItem[] => (Array.isArray(v) ? v.map(adaptEvidenceItem) : []);

function adaptRollback(raw: unknown): CampaignRollback {
  const r = rec(raw) ?? {};
  const t = rec(r.rollbackTarget);
  return {
    rollbackDeploymentId: str(r.rollbackDeploymentId),
    rollbackAvailable: bool(r.rollbackAvailable),
    rollbackTarget: t
      ? {
          deploymentId: str(t.deploymentId),
          modelId: str(t.modelId),
          modelVersion: str(t.modelVersion),
          stage: str(t.stage),
          active: bool(t.active),
          artifactDigest: str(t.artifactDigest),
        }
      : null,
    reason: str(r.reason),
  };
}

function adaptCandidateSummary(raw: unknown): CandidateSummary | null {
  const c = rec(raw);
  if (!c) return null;
  const ev = rec(c.evaluation) ?? {};
  const keys = rec(c.remoteKeys);
  const receipts = rec(c.receipts);
  const evStatus = ev.status;
  return {
    state: oneOf(c.state, CANDIDATE_STATES, "candidate state"),
    eligible: bool(c.eligible),
    bundleDigest: str(c.bundleDigest),
    adapterDigest: str(c.adapterDigest),
    baseWeightsDigest: str(c.baseWeightsDigest),
    tokenizerDigest: str(c.tokenizerDigest),
    recipeId: str(c.recipeId),
    recipeVersion: str(c.recipeVersion),
    imageDigest: str(c.imageDigest),
    sourceSha: str(c.sourceSha),
    gpuProfile: str(c.gpuProfile),
    remoteKeys: keys ? Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, str(v)])) : null,
    remoteVerifiedAt: str(c.remoteVerifiedAt),
    evaluation: {
      status: evStatus === "ran" || evStatus === "not_run" || evStatus === "failed" ? evStatus : null,
      scorecardDigest: str(ev.scorecardDigest),
      suiteVersion: str(ev.suiteVersion),
      failedCategories: strList(ev.failedCategories),
      blockers: strList(ev.blockers),
    },
    receipts: receipts ? Object.fromEntries(Object.entries(receipts).map(([k, v]) => [k, String(v)])) : null,
  };
}

function adaptPool(raw: unknown): CampaignPool {
  const p = rec(raw) ?? {};
  const ceiling = rec(p.ceiling);
  return {
    pool: str(p.pool),
    ceiling: ceiling
      ? { name: String(ceiling.name), maxStage: String(ceiling.maxStage), allowedDataClasses: strList(ceiling.allowedDataClasses) }
      : null,
    highestStage: str(p.highestStage),
    bindings: (Array.isArray(p.bindings) ? p.bindings : []).map((b) => {
      const r = rec(b) ?? {};
      return {
        deploymentId: str(r.deploymentId),
        stage: str(r.stage),
        active: bool(r.active),
        artifactDigest: str(r.artifactDigest),
        receiptStatus: str(r.receiptStatus),
        rollbackDeploymentId: str(r.rollbackDeploymentId),
      };
    }),
  };
}

function adaptCampaignCommon(row: Rec): CampaignStatusRow {
  if (typeof row.id !== "string" || typeof row.status !== "string" || typeof row.staleHeartbeat !== "boolean") {
    throw new Error("campaign status row shape unrecognized");
  }
  const base = rec(row.base);
  const dataset = rec(row.dataset) ?? {};
  const approvals = rec(row.approvals) ?? {};
  const claim = rec(row.claim) ?? {};
  const hb = rec(row.heartbeat) ?? {};
  const progress = rec(row.progress) ?? {};
  const failure = rec(row.failure);
  const artifact = rec(row.artifact) ?? {};
  const spend = rec(row.spend);
  return {
    kind: String(row.kind),
    schema: String(row.schema ?? "unknown"),
    observedAt: str(row.observedAt),
    id: row.id,
    name: str(row.name),
    jobKind: str(row.jobKind),
    familyMember: str(row.familyMember),
    modelVersion: str(row.modelVersion),
    track: str(row.track),
    status: row.status,
    base: base
      ? { registryId: str(base.registryId), modelRef: str(base.modelRef), approvalStatus: str(base.approvalStatus), approvalStatusKnown: bool(base.approvalStatusKnown) }
      : null,
    dataset: {
      manifestIds: strList(dataset.manifestIds),
      manifestDigests: strList(dataset.manifestDigests),
      roles: strList(dataset.roles),
      dataOrigins: strList(dataset.dataOrigins),
      releaseId: str(dataset.releaseId),
    },
    approvals: {
      createdBy: str(approvals.createdBy),
      approvedBy: str(approvals.approvedBy),
      approvedAt: str(approvals.approvedAt),
      cancelledBy: str(approvals.cancelledBy),
      cancelledAt: str(approvals.cancelledAt),
      qualifiedBy: str(approvals.qualifiedBy),
    },
    attempt: num(row.attempt) ?? 0,
    maxAttempts: num(row.maxAttempts) ?? 0,
    claim: { claimedBy: str(claim.claimedBy), leaseExpiresAt: str(claim.leaseExpiresAt), leaseActive: bool(claim.leaseActive) },
    heartbeat: { lastAt: str(hb.lastAt), ageSeconds: num(hb.ageSeconds), fresh: boolOrNull(hb.fresh), source: str(hb.source) },
    staleHeartbeat: row.staleHeartbeat,
    progress: {
      phase: str(progress.phase),
      stepsDone: num(progress.stepsDone),
      stepsPlanned: num(progress.stepsPlanned),
      percent: num(progress.percent),
      attempt: num(progress.attempt),
      asOf: str(progress.asOf),
      measured: bool(progress.measured),
      schema: String(progress.schema ?? row.schema ?? "unknown"),
    },
    failure: failure ? { code: String(failure.code ?? "failure"), detail: str(failure.detail), source: String(failure.source ?? "unknown") } : null,
    checkpoint: rec(row.checkpoint),
    artifact: {
      artifactDigest: str(artifact.artifactDigest),
      receiptDigest: str(artifact.receiptDigest),
      receiptPresent: bool(artifact.receiptPresent),
      peftAdapter: rec(artifact.peftAdapter),
      bundle: rec(artifact.bundle),
    },
    receiptDigests: strList(row.receiptDigests),
    spend: spend ? Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, num(v)])) : null,
    candidate: adaptCandidateSummary(row.candidate),
    qualificationState: oneOf(row.qualificationState, QUALIFICATION_STATES, "qualification state"),
    qualificationSource: String(row.qualificationSource ?? "none"),
    candidateState: oneOf(row.candidateState, CANDIDATE_STATES, "candidate state"),
    pool: adaptPool(row.pool),
    rollback: adaptRollback(row.rollback),
    evidence: evidence(row.evidence),
    blockedReason: str(row.blockedReason),
    nextActions: actions(row.nextActions),
    createdAt: str(row.createdAt),
    updatedAt: str(row.updatedAt),
  };
}

function pageOf<T>(page: Rec, items: T[]): StatusPage<T> {
  return {
    itemKind: String(page.itemKind),
    observedAt: str(page.observedAt),
    schema: String(page.schema ?? "unknown"),
    limit: num(page.limit) ?? items.length,
    count: num(page.count) ?? items.length,
    nextCursor: str(page.nextCursor),
    items,
    ...(page.ledgerState != null ? { ledgerState: String(page.ledgerState) } : {}),
  };
}

export function adaptCampaignStatusRow(w: unknown): CampaignStatusRow {
  return adaptCampaignCommon(expectKind(w, CAMPAIGN_SUMMARY_KIND, "campaign summary"));
}

export function adaptCampaignStatusPage(w: unknown): StatusPage<CampaignStatusRow> {
  const page = expectPage(w, CAMPAIGN_SUMMARY_KIND);
  return pageOf(page, (page.items as unknown[]).map(adaptCampaignStatusRow));
}

export function adaptCampaignDetail(w: unknown): CampaignDetailRow {
  const wrapped = isRec(w) && isRec(w.campaign) ? w.campaign : w;
  const row = expectKind(wrapped, CAMPAIGN_DETAIL_KIND, "campaign detail");
  const common = adaptCampaignCommon(row);
  const config = rec(row.config) ?? {};
  const scorecard = rec(row.scorecard);
  return {
    ...common,
    config: {
      configDigest: str(config.configDigest),
      evalSuiteVersion: str(config.evalSuiteVersion),
      codeSha: str(config.codeSha),
      priority: num(config.priority),
      keys: strList(config.keys),
    },
    manifests: (Array.isArray(row.manifests) ? row.manifests : []).map((m) => {
      const r = rec(m) ?? {};
      return {
        manifestId: str(r.manifestId),
        role: str(r.role),
        datasetName: str(r.datasetName),
        version: str(r.version),
        manifestDigest: str(r.manifestDigest),
        dataOrigin: str(r.dataOrigin),
      };
    }),
    history: (Array.isArray(row.history) ? row.history : []).map((e) => {
      const r = rec(e) ?? {};
      return {
        fromStatus: str(r.fromStatus),
        toStatus: str(r.toStatus),
        actor: str(r.actor),
        reason: str(r.reason),
        details: rec(r.details),
        createdAt: str(r.createdAt),
      };
    }),
    scorecard: scorecard
      ? {
          scorecardId: str(scorecard.scorecardId),
          dataOrigin: str(scorecard.dataOrigin),
          evaluatedAt: str(scorecard.evaluatedAt),
          evalSuiteVersion: str(scorecard.evalSuiteVersion),
          artifactDigest: str(scorecard.artifactDigest),
          receiptDigest: str(scorecard.receiptDigest),
          passed: boolOrNull(scorecard.passed),
          categories: (Array.isArray(scorecard.categories) ? scorecard.categories : []).map((c) => {
            const r = rec(c) ?? {};
            return { category: String(r.category), status: str(r.status) };
          }),
        }
      : null,
    candidateRecord: rec(row.candidateRecord),
  };
}

export function adaptCandidateRow(w: unknown): CandidateStatusRow {
  const row = expectKind(w, CANDIDATE_KIND, "candidate");
  if (typeof row.campaignId !== "string" || typeof row.campaignStatus !== "string") {
    throw new Error("candidate row shape unrecognized");
  }
  const candidate = adaptCandidateSummary(row.candidate);
  if (!candidate) throw new Error("candidate row without a candidate block");
  const base = rec(row.base);
  const dataset = rec(row.dataset) ?? {};
  const artifact = rec(row.artifact) ?? {};
  return {
    kind: String(row.kind),
    schema: String(row.schema ?? "unknown"),
    observedAt: str(row.observedAt),
    campaignId: row.campaignId,
    name: str(row.name),
    jobKind: str(row.jobKind),
    familyMember: str(row.familyMember),
    modelVersion: str(row.modelVersion),
    track: str(row.track),
    campaignStatus: row.campaignStatus,
    identityKind: String(row.identityKind ?? "aivo_derivative"),
    base: base
      ? { registryId: str(base.registryId), modelRef: str(base.modelRef), approvalStatus: str(base.approvalStatus), approvalStatusKnown: bool(base.approvalStatusKnown) }
      : null,
    dataset: {
      manifestIds: strList(dataset.manifestIds),
      manifestDigests: strList(dataset.manifestDigests),
      roles: strList(dataset.roles),
      dataOrigins: strList(dataset.dataOrigins),
      releaseId: str(dataset.releaseId),
    },
    artifact: {
      artifactDigest: str(artifact.artifactDigest),
      receiptDigest: str(artifact.receiptDigest),
      receiptPresent: bool(artifact.receiptPresent),
      peftAdapter: rec(artifact.peftAdapter),
      bundle: rec(artifact.bundle),
    },
    candidate,
    candidateState: oneOf(row.candidateState, CANDIDATE_STATES, "candidate state"),
    eligible: bool(row.eligible),
    evaluation: candidate.evaluation,
    qualificationState: oneOf(row.qualificationState, QUALIFICATION_STATES, "qualification state"),
    qualificationSource: String(row.qualificationSource ?? "none"),
    pool: adaptPool(row.pool),
    rollback: adaptRollback(row.rollback),
    evidence: evidence(row.evidence),
    blockedReason: str(row.blockedReason),
    nextActions: actions(row.nextActions),
    createdAt: str(row.createdAt),
    updatedAt: str(row.updatedAt),
  };
}

export function adaptCandidatePage(w: unknown): StatusPage<CandidateStatusRow> {
  const page = expectPage(w, CANDIDATE_KIND);
  return pageOf(page, (page.items as unknown[]).map(adaptCandidateRow));
}

export function adaptBaseModelRow(w: unknown): BaseModelStatusRow {
  const row = expectKind(w, BASE_MODEL_KIND, "base model");
  if (typeof row.id !== "string") throw new Error("base model row shape unrecognized");
  const approval = rec(row.approval) ?? {};
  const state = row.evaluationState;
  return {
    kind: String(row.kind),
    observedAt: str(row.observedAt),
    id: row.id,
    modelRef: str(row.modelRef),
    displayName: str(row.displayName),
    licenseIdentifier: str(row.licenseIdentifier),
    evaluationState:
      typeof state === "string" && (BASE_MODEL_EVALUATION_STATES as readonly string[]).includes(state)
        ? (state as BaseModelEvaluationState)
        : null,
    weightsDigest: str(row.weightsDigest),
    evaluationReportDigest: str(row.evaluationReportDigest),
    approval: { approvedBy: str(approval.approvedBy), approvedAt: str(approval.approvedAt), createdBy: str(approval.createdBy) },
    evidence: evidence(row.evidence),
    blockedReason: str(row.blockedReason),
    nextActions: actions(row.nextActions),
    createdAt: str(row.createdAt),
  };
}

export function adaptBaseModelPage(w: unknown): StatusPage<BaseModelStatusRow> {
  const page = expectPage(w, BASE_MODEL_KIND);
  return pageOf(page, (page.items as unknown[]).map(adaptBaseModelRow));
}

export function adaptDeploymentRow(w: unknown): DeploymentStatusRow {
  const row = expectKind(w, DEPLOYMENT_KIND, "deployment");
  if (typeof row.deploymentId !== "string" || typeof row.modelId !== "string" || typeof row.stage !== "string") {
    throw new Error("deployment status row shape unrecognized");
  }
  const receipt = rec(row.receipt) ?? {};
  const scorecard = rec(row.scorecard);
  const ceiling = rec(row.ceiling);
  return {
    kind: String(row.kind),
    observedAt: str(row.observedAt),
    deploymentId: row.deploymentId,
    modelId: row.modelId,
    modelVersion: str(row.modelVersion),
    artifactDigest: str(row.artifactDigest),
    stage: row.stage,
    active: bool(row.active),
    identityKind: String(row.identityKind ?? "aivo_derivative"),
    pool: str(row.pool),
    gatewayRoute: str(row.gatewayRoute),
    activatedAt: str(row.activatedAt),
    ageSeconds: num(row.ageSeconds),
    receipt: { status: str(receipt.status), digest: str(receipt.digest) },
    scorecard: scorecard
      ? {
          scorecardId: str(scorecard.scorecardId),
          dataOrigin: str(scorecard.dataOrigin),
          evaluatedAt: str(scorecard.evaluatedAt),
          modelVersion: str(scorecard.modelVersion),
          verificationState: str(scorecard.verificationState),
        }
      : null,
    certifiedTaskClasses: strList(row.certifiedTaskClasses),
    ceiling: ceiling ? { name: String(ceiling.name), maxStage: String(ceiling.maxStage), issues: strList(ceiling.issues) } : null,
    rollback: adaptRollback(row.rollback),
    servable: boolOrNull(row.servable),
    reasonCodes: strList(row.reasonCodes),
    evidence: evidence(row.evidence),
    blockedReason: str(row.blockedReason),
    nextActions: actions(row.nextActions),
  };
}

export function adaptDeploymentPage(w: unknown): StatusPage<DeploymentStatusRow> {
  const page = expectPage(w, DEPLOYMENT_KIND);
  return pageOf(page, (page.items as unknown[]).map(adaptDeploymentRow));
}

function adaptReadinessResult(raw: unknown): ReadinessResult {
  const r = rec(raw) ?? {};
  return {
    status: oneOf(r.status, READINESS_OUTCOMES, "readiness outcome"),
    derivedStatus: str(r.derivedStatus),
    committedStatus: str(r.committedStatus),
    reasonCodes: strList(r.reasonCodes),
    evidence: evidence(r.evidence),
    gates: (Array.isArray(r.gates) ? r.gates : []).map((g) => {
      const x = rec(g) ?? {};
      return { gate: String(x.gate ?? ""), owner: str(x.owner), status: str(x.status) };
    }),
    evidenceAsOf: str(r.evidenceAsOf),
    note: str(r.note),
  };
}

export function adaptReadiness(w: unknown): ReadinessDocument {
  const doc = expectKind(w, READINESS_KIND, "readiness");
  const results = rec(doc.results);
  if (!results) throw new Error("readiness document without results");
  for (const name of READINESS_RESULTS) if (!isRec(results[name])) throw new Error(`readiness result missing: ${name}`);
  const campaigns = rec(doc.campaigns) ?? {};
  const registryError = rec(doc.registryError);
  return {
    kind: String(doc.kind),
    observedAt: str(doc.observedAt),
    schema: String(doc.schema ?? "unknown"),
    registry: String(doc.registry ?? "unknown"),
    registryError: registryError
      ? { reasonCode: String(registryError.reasonCode), correlationId: String(registryError.correlationId) }
      : null,
    ledgerState: String(doc.ledgerState ?? "unknown"),
    evidenceRoot: String(doc.evidenceRoot ?? "unknown"),
    results: {
      sourceComplete: adaptReadinessResult(results.sourceComplete),
      realTrainingProven: adaptReadinessResult(results.realTrainingProven),
      servingQualified: adaptReadinessResult(results.servingQualified),
      productionAuthorized: adaptReadinessResult(results.productionAuthorized),
    },
    models: (Array.isArray(doc.models) ? doc.models : []).map((m) => {
      const r = rec(m) ?? {};
      const ceiling = rec(r.ceiling);
      const traffic = rec(r.activeTraffic);
      return {
        modelId: String(r.modelId),
        pool: str(r.pool),
        ceiling: ceiling ? { name: String(ceiling.name), maxStage: String(ceiling.maxStage) } : null,
        totalBindings: num(r.totalBindings),
        highestStage: str(r.highestStage),
        activeTraffic: traffic
          ? {
              deploymentId: str(traffic.deploymentId),
              stage: str(traffic.stage),
              modelVersion: str(traffic.modelVersion),
              artifactDigest: str(traffic.artifactDigest),
              rollbackDeploymentId: str(traffic.rollbackDeploymentId),
              activatedAt: str(traffic.activatedAt),
            }
          : null,
        servable: boolOrNull(r.servable),
        reasonCodes: strList(r.reasonCodes),
      };
    }),
    campaigns: {
      total: num(campaigns.total),
      completedWithReceipt: num(campaigns.completedWithReceipt),
      eligibleCandidates: num(campaigns.eligibleCandidates),
    },
  };
}

// ---------------------------------------------------------------------------
// Render helpers — pure, shared by the console pages
// ---------------------------------------------------------------------------

/** "fresh (30s)" / "stale (1800s)" / "unknown" — never a percentage. */
export function heartbeatLabel(row: Pick<CampaignStatusRow, "heartbeat" | "staleHeartbeat">): string {
  const age = row.heartbeat.ageSeconds;
  if (row.heartbeat.fresh === null) return "unknown";
  if (row.staleHeartbeat || row.heartbeat.fresh === false) return `stale (${age ?? "?"}s)`;
  return `fresh (${age ?? "?"}s)`;
}

/**
 * The progress cell. A stale heartbeat renders as "stale (Xs)" and the last
 * MEASURED value stays visible beside it — it is never rewritten to 0 %.
 * Unmeasured progress renders as "not measured", never as 0 %.
 */
export function progressLabel(row: {
  heartbeat: CampaignHeartbeat;
  staleHeartbeat: boolean;
  progress?: { percent: number | null } | null;
  percent?: number | null;
}): string {
  const pct = row.progress ? row.progress.percent : (row.percent ?? null);
  const measured = pct == null ? "not measured" : `${pct}%`;
  if (row.staleHeartbeat) return `stale (${row.heartbeat.ageSeconds ?? "?"}s) · last measured ${measured}`;
  return measured;
}

/** One line per action, verbatim from the producer. */
export function nextActionLabel(a: OperatorNextAction): string {
  const gate = a.allowed === false ? " [refused now]" : a.allowed === true ? "" : " [needs authority]";
  const via = a.kind === "cli" ? "CLI" : a.kind === "api" ? "API" : "HUMAN";
  return `${a.action} · ${via}${a.capability ? ` · ${a.capability}` : ""}${gate}`;
}

export function readinessTone(status: ReadinessOutcome): "ok" | "warn" | "danger" {
  return status === "PASS" ? "ok" : status === "HOLD" ? "warn" : "danger";
}

// ---------------------------------------------------------------------------
// Intel console row projections — the row types ./intel.ts exported before
// C13 keep every field (compatibility); the typed status fields are ADDED.
// Pure, so the vitest suite can drive them from the producer's fixtures.
// ---------------------------------------------------------------------------

export interface IntelCampaignRow {
  id: string;
  status: string;
  goal: string | null;
  baseModel: string | null;
  manifestId: string | null;
  approvedBy: string | null;
  stepsDone: number | null;
  stepsTotal: number | null;
  failureCode: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  // C13 — typed fields from campaign-summary/1 (never derived from labels).
  name: string | null;
  jobKind: string | null;
  familyMember: string | null;
  modelVersion: string | null;
  track: string | null;
  schema: string;
  phase: string | null;
  /** The last MEASURED percent or null — stays as measured under a stale heartbeat. */
  percent: number | null;
  heartbeat: CampaignHeartbeat;
  staleHeartbeat: boolean;
  attempt: number;
  maxAttempts: number;
  claimedBy: string | null;
  failureDetail: string | null;
  candidateState: CandidateState;
  qualificationState: QualificationState;
  eligible: boolean;
  failedCategories: string[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  pool: string | null;
  highestStage: string | null;
  ceilingName: string | null;
  rollbackDeploymentId: string | null;
  artifactDigest: string | null;
  receiptDigest: string | null;
  checkpointStep: number | null;
  releaseId: string | null;
  evidence: OperatorEvidenceItem[];
}

export function campaignRowFromStatus(c: CampaignStatusRow): IntelCampaignRow {
  const step = c.checkpoint?.step;
  return {
    id: c.id,
    status: c.status,
    goal: null,
    baseModel: c.base?.modelRef ?? c.base?.registryId ?? null,
    manifestId: c.dataset.manifestIds[0] ?? null,
    approvedBy: c.approvals.approvedBy,
    stepsDone: c.progress.stepsDone,
    stepsTotal: c.progress.stepsPlanned,
    failureCode: c.failure?.code ?? null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    name: c.name,
    jobKind: c.jobKind,
    familyMember: c.familyMember,
    modelVersion: c.modelVersion,
    track: c.track,
    schema: c.schema,
    phase: c.progress.phase,
    percent: c.progress.percent,
    heartbeat: c.heartbeat,
    staleHeartbeat: c.staleHeartbeat,
    attempt: c.attempt,
    maxAttempts: c.maxAttempts,
    claimedBy: c.claim.claimedBy,
    failureDetail: c.failure?.detail ?? null,
    candidateState: c.candidateState,
    qualificationState: c.qualificationState,
    eligible: c.candidate?.eligible ?? false,
    failedCategories: c.candidate?.evaluation.failedCategories ?? [],
    blockedReason: c.blockedReason,
    nextActions: c.nextActions,
    pool: c.pool.pool,
    highestStage: c.pool.highestStage,
    ceilingName: c.pool.ceiling?.name ?? null,
    rollbackDeploymentId: c.rollback.rollbackDeploymentId,
    artifactDigest: c.artifact.artifactDigest,
    receiptDigest: c.artifact.receiptDigest,
    checkpointStep: typeof step === "number" ? step : null,
    releaseId: c.dataset.releaseId,
    evidence: c.evidence,
  };
}

export interface IntelCandidateRow {
  campaignId: string;
  name: string | null;
  campaignStatus: string;
  familyMember: string | null;
  modelVersion: string | null;
  jobKind: string | null;
  identityKind: string;
  candidateState: CandidateState;
  eligible: boolean;
  qualificationState: QualificationState;
  qualificationSource: string;
  evaluationStatus: "ran" | "not_run" | "failed" | null;
  failedCategories: string[];
  blockers: string[];
  bundleDigest: string | null;
  adapterDigest: string | null;
  artifactDigest: string | null;
  receiptDigest: string | null;
  remoteVerifiedAt: string | null;
  pool: string | null;
  highestStage: string | null;
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  evidence: OperatorEvidenceItem[];
  updatedAt: string | null;
}

export function candidateRowFromStatus(c: CandidateStatusRow): IntelCandidateRow {
  return {
    campaignId: c.campaignId,
    name: c.name,
    campaignStatus: c.campaignStatus,
    familyMember: c.familyMember,
    modelVersion: c.modelVersion,
    jobKind: c.jobKind,
    identityKind: c.identityKind,
    candidateState: c.candidateState,
    eligible: c.eligible,
    qualificationState: c.qualificationState,
    qualificationSource: c.qualificationSource,
    evaluationStatus: c.evaluation.status,
    failedCategories: c.evaluation.failedCategories,
    blockers: c.evaluation.blockers,
    bundleDigest: c.candidate.bundleDigest,
    adapterDigest: c.candidate.adapterDigest,
    artifactDigest: c.artifact.artifactDigest,
    receiptDigest: c.artifact.receiptDigest,
    remoteVerifiedAt: c.candidate.remoteVerifiedAt,
    pool: c.pool.pool,
    highestStage: c.pool.highestStage,
    blockedReason: c.blockedReason,
    nextActions: c.nextActions,
    evidence: c.evidence,
    updatedAt: c.updatedAt,
  };
}

export interface IntelBaseModelRow {
  id: string;
  provider: string | null;
  status: string;
  /** Kept for compatibility; equals `evaluationState`. Never parse it — use the typed field. */
  decision: string | null;
  evaluations: { gate: string; result: string | null; passed: boolean | null; safety: boolean }[];
  // C13 — base-model EVALUATION (registry), distinct from derivative qualification.
  modelRef: string | null;
  displayName: string | null;
  evaluationState: BaseModelEvaluationState | null;
  approvedBy: string | null;
  approvedAt: string | null;
  evaluationReportDigest: string | null;
  weightsDigest: string | null;
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  evidence: OperatorEvidenceItem[];
}

export function baseModelRowFromStatus(m: BaseModelStatusRow): IntelBaseModelRow {
  const provider = m.modelRef && m.modelRef.includes(":") ? m.modelRef.split(":")[0]! : null;
  return {
    id: m.id,
    provider,
    status: m.evaluationState ?? "registered",
    decision: m.evaluationState,
    evaluations: [],
    modelRef: m.modelRef,
    displayName: m.displayName,
    evaluationState: m.evaluationState,
    approvedBy: m.approval.approvedBy,
    approvedAt: m.approval.approvedAt,
    evaluationReportDigest: m.evaluationReportDigest,
    weightsDigest: m.weightsDigest,
    blockedReason: m.blockedReason,
    nextActions: m.nextActions,
    evidence: m.evidence,
  };
}

export interface IntelDeploymentRow {
  id: string;
  modelId: string;
  modelVersion: string | null;
  stage: string;
  active: boolean;
  surface: string | null;
  /** The rollback pointer — read from the producer's `rollback` block (the field the old adapter dropped). */
  rollbackTarget: string | null;
  artifactDigest: string | null;
  createdAt: string | null;
  // C13
  rollbackDeploymentId: string | null;
  rollbackAvailable: boolean;
  rollbackTargetStage: string | null;
  rollbackTargetVersion: string | null;
  rollbackReason: string | null;
  identityKind: string;
  receiptStatus: string | null;
  receiptDigest: string | null;
  scorecardId: string | null;
  scorecardDataOrigin: string | null;
  ceilingName: string | null;
  ceilingMaxStage: string | null;
  servable: boolean | null;
  reasonCodes: string[];
  blockedReason: string | null;
  nextActions: OperatorNextAction[];
  pool: string | null;
  gatewayRoute: string | null;
  evidence: OperatorEvidenceItem[];
}

export function deploymentRowFromStatus(d: DeploymentStatusRow): IntelDeploymentRow {
  return {
    id: d.deploymentId,
    modelId: d.modelId,
    modelVersion: d.modelVersion,
    stage: d.stage,
    active: d.active,
    surface: d.gatewayRoute,
    rollbackTarget: d.rollback.rollbackDeploymentId,
    artifactDigest: d.artifactDigest,
    createdAt: d.activatedAt,
    rollbackDeploymentId: d.rollback.rollbackDeploymentId,
    rollbackAvailable: d.rollback.rollbackAvailable,
    rollbackTargetStage: d.rollback.rollbackTarget?.stage ?? null,
    rollbackTargetVersion: d.rollback.rollbackTarget?.modelVersion ?? null,
    rollbackReason: d.rollback.reason,
    identityKind: d.identityKind,
    receiptStatus: d.receipt.status,
    receiptDigest: d.receipt.digest,
    scorecardId: d.scorecard?.scorecardId ?? null,
    scorecardDataOrigin: d.scorecard?.dataOrigin ?? null,
    ceilingName: d.ceiling?.name ?? null,
    ceilingMaxStage: d.ceiling?.maxStage ?? null,
    servable: d.servable,
    reasonCodes: d.reasonCodes,
    blockedReason: d.blockedReason,
    nextActions: d.nextActions,
    pool: d.pool,
    gatewayRoute: d.gatewayRoute,
    evidence: d.evidence,
  };
}
