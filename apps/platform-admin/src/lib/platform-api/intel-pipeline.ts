import "server-only";
import type { PlatformPipelineResponse, PlatformPipelineStage } from "@aivo/admin-contracts";
import type { PlatformSessionView } from "@/lib/auth/console";
import { ageBetween } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "./types";
import { readPolicy } from "./intel-policy";
import { intelAccess, stages } from "./intel-access";
import {
  deriveIntelAlerts, getIntelCandidates, getIntelCampaigns, getIntelDatasets, getIntelDeployments,
  getIntelLicenses, getIntelReviewQueue, getIntelSources, getIntelSourceCards, getIntelStale, getIntelSyncRuns,
} from "./intel";

type Access = ReturnType<typeof intelAccess>;
type Field = string | null;
type RecordFields = [string, Field, Field, Field];
type Labels = [string, string, string];

export function unavailableIntel(
  reasonCode: string, source: string, state: "permission_limited" | "not_configured" = "not_configured",
): OverviewSourceResult<never> {
  return { source, state, reasonCode, data: null, readAt: new Date().toISOString(), retryable: false };
}

export const withheld = () => unavailableIntel("forbidden", "platform", "permission_limited");

// Offline contract fallback only. Mounted summaries use readPipeline and never a capped page.
export function pipelineSummary(access: Access): PlatformPipelineResponse {
  const readAt = new Date().toISOString();
  return { stages: stages.map((stage) => {
    const allowed = access.canSummarize(stage);
    return { stage, result: {
      state: allowed ? "not_configured" : "permission_limited",
      source: allowed ? "admin-svc.pipeline" : "platform",
      reasonCode: allowed ? "INTEL_PIPELINE_NOT_CONFIGURED" : "forbidden",
      data: null, sourceAsOf: null, missingSources: [], readAt,
    } };
  }) };
}

export function evidence<T>(
  read: OverviewSourceResult<T>, labels: Labels, project: (data: T) => RecordFields[],
) {
  const { data, source, state, reasonCode, readAt, sourceAsOf, missingSources } = read;
  const rows = data == null || ["permission_limited", "unavailable", "not_configured"].includes(state)
    ? [] : project(data);
  return {
    labels, rows, source, state, reasonCode, readAt, sourceAsOf, missingSources,
    age: ageBetween(sourceAsOf, readAt),
  };
}
export type Evidence = ReturnType<typeof evidence>;

export async function alertEvidence() {
  const [stale, licenses, runs] = await Promise.all([getIntelStale(), getIntelLicenses(), getIntelSyncRuns(200)]);
  const reads = [stale, licenses, runs];
  const missing = reads.filter((r) => r.data == null || r.state === "partial");
  const available = reads.some((r) => r.data != null);
  const alerts = available ? deriveIntelAlerts({ stale, licenses, runs }) : null;
  const result: OverviewSourceResult<NonNullable<typeof alerts>> = {
    source: "identity-svc", readAt: new Date().toISOString(),
    state: !available
      ? reads.every((r) => r.state === reads[0].state) ? reads[0].state : "unavailable"
      : missing.length ? "partial" : alerts?.length ? "ok" : "empty",
    data: alerts,
    missingSources: missing.map((r) => r.source),
    reasonCode: missing.length ? "INTEL_ALERT_INPUT_MISSING" : undefined,
  };
  return evidence(result, ["risk", "stage", "since"], (rows) =>
    rows.map((r) => [r.conditionCode, r.severity, r.href, r.since]));
}

export async function cardEvidence() {
  return evidence(await getIntelSourceCards(), ["state", "version", "rights"], (rows) =>
    rows.map((r) => [r.sourceId, r.state, r.version, r.modelTraining]));
}

export async function readStage(view: PlatformSessionView, stage: PlatformPipelineStage): Promise<Evidence> {
  const access = intelAccess(view);
  const noSource = ["state", "stage", "source"] satisfies Labels;
  if (!access.stages.includes(stage)) return evidence(withheld(), noSource, () => []);
  if (!access.canSummarize(stage)) {
    // Source cards have a different owner and authority from curriculum connectors.
    if (access.models && ["sources", "licenses", "review"].includes(stage)) return cardEvidence();
    return evidence(withheld(), noSource, () => []);
  }
  switch (stage) {
    case "sources": return evidence(await getIntelSources(), ["verification", "state", "next"], (rows) =>
      rows.map((r) => [r.code, r.verificationStatus, r.state, r.nextCheckAt]));
    case "sync": return evidence(await getIntelSyncRuns(200), ["stage", "state", "reason"], (rows) =>
      rows.map((r) => [r.id, r.stage, r.status, r.errorCode]));
    case "review": return evidence(await getIntelReviewQueue(), ["state", "source", "version"], (rows) =>
      rows.map((r) => [r.diffId, r.reviewState, r.connectorId, r.candidateVersionId]));
    case "licenses": return evidence(await getIntelLicenses(), ["state", "rights", "until"], (data) =>
      [...data.needsAttention, ...data.current].map((r) => [r.code, r.state, r.licenseIdentifier, r.effectiveUntil]));
    case "datasets": return evidence(await getIntelDatasets(), ["state", "rights", "reason"], (rows) =>
      rows.map((r) => [r.id, r.status, r.rightsSummary, r.blockedReason]));
    case "campaigns": return evidence(await getIntelCampaigns(), ["state", "stage", "version"], (rows) =>
      rows.map((r) => [r.id, r.status, r.phase, r.modelVersion]));
    case "evals": return evidence(await getIntelCandidates(), ["state", "evals", "qualification"], (rows) =>
      rows.map((r) => [r.campaignId, r.candidateState, r.evaluationStatus, r.qualificationState]));
    case "deployments": return evidence(await getIntelDeployments(), ["stage", "version", "rollback"], (rows) =>
      rows.map((r) => [r.id, r.stage, r.modelVersion, r.rollbackTarget]));
    case "alerts": return alertEvidence();
    case "policy": {
      const {planner,ranker} = await readPolicy();
      const pair = planner.data && ranker.data ? [planner.data,ranker.data] : null;
      const sourceAsOf = pair ? new Date(Math.min(...pair.map(row=>Date.parse(row.verifiedAt)))).toISOString() : undefined;
      return evidence({source:"admin-svc.policy",state:planner.state,data:pair,readAt:planner.readAt,
        sourceAsOf,reasonCode:planner.reasonCode ?? undefined}, ["version","state","verification"],
        rows=>rows.map((row,index)=>[index ? "ranker" : "planner",row.revision,row.mode,row.decision]));
    }
  }
}

export function policyGap(): import("@aivo/admin-contracts").PlatformPolicyResponse {
  const result = { state: "not_configured" as const, source: "admin-svc.policy", data: null,
    readAt: new Date().toISOString(), sourceAsOf: null, missingSources: [],
    reasonCode: "ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED" };
  return { planner: result, ranker: result };
}

export function evaluationGap(): import("@aivo/admin-contracts").PlatformEvaluationResponse[] {
  return (["suites", "holdouts", "checks"] as const).map((section) => ({
    section, result: {
      state: "not_configured", source: "admin-svc.evaluation-registry", data: null,
      readAt: new Date().toISOString(), sourceAsOf: null, missingSources: [],
      reasonCode: "EVALUATION_REGISTRY_ENDPOINT_NOT_SERVED",
    },
  }));
}
