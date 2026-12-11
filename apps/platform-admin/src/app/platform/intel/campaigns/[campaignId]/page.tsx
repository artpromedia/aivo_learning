import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { hasPlatformCapability } from "@aivo/security/platform";
import { TRANSITION_OPERATIONS } from "@/lib/platform-api/model-program-operations";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { intelRoleFor } from "@/lib/rbac/intel";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { svcJsonMeta } from "@/lib/platform-api/server";
import {
  OPERATOR_STATUS_PATHS,
  adaptCampaignDetail,
  heartbeatLabel,
  progressLabel,
  type CampaignDetailRow,
} from "@/lib/platform-api/operator-status";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { IdentityPanel } from "@/components/intel/execution/IdentityPanel";
import { EnvironmentBudgetPanel } from "@/components/intel/execution/EnvironmentBudgetPanel";
import { PrerequisitesPanel } from "@/components/intel/execution/PrerequisitesPanel";
import { LiveStatePanel } from "@/components/intel/execution/LiveStatePanel";
import { CheckpointPanel } from "@/components/intel/execution/CheckpointPanel";
import { CandidatePanel } from "@/components/intel/execution/CandidatePanel";
import { BindingPanel } from "@/components/intel/execution/BindingPanel";
import { ReadinessLadder } from "@/components/intel/execution/ReadinessLadder";
import { CANDIDATE_STATE_TONE, QUALIFICATION_TONE, campaignStatusTone } from "@/components/intel/execution/tokens";
import { ExecutionDetailClient } from "./ExecutionDetailClient";
import { getTranslations } from "next-intl/server";

/** Campaign ids are uuids (or the registry's short ids) — anything else is not a route. */
const CAMPAIGN_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/**
 * ONE outcome-preserving read of `campaign-detail/1` (C13:
 * GET /api/model-serving/model-program/status/campaigns/{id}) in the same
 * OverviewSourceResult discipline as lib/platform-api/intel.ts — page-local
 * because that module is C13's (the D01 handoff asks for exactly this
 * document, not a new endpoint). A 404 is `notFound()`; every other failure
 * renders the honest unavailable block, never an empty-but-plausible page.
 */
async function readCampaignDetail(campaignId: string): Promise<OverviewSourceResult<CampaignDetailRow> | "not_found"> {
  const readAt = new Date().toISOString();
  const base = { source: "model-serving-svc · campaign status (campaign-detail/1)", readAt };
  const meta = await svcJsonMeta("model-serving", OPERATOR_STATUS_PATHS.campaignDetail(campaignId));
  if (!meta.ok) {
    if (meta.reason === "http_404") return "not_found";
    if (meta.reason === "forbidden") return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    if (meta.reason === "unconfigured") return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    return { ...base, state: "ok", data: adaptCampaignDetail(meta.body) };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/**
 * Execution detail (D01) — the one RunPod operations view for a campaign,
 * rendered from the C13 `campaign-detail/1` document: admitted identities,
 * environment + budget, prerequisites with the exact next action, live
 * state / heartbeat / measured-or-unknown progress, checkpoint + resume,
 * candidate + evaluation + ceiling, live binding + rollback target, the
 * four-rung readiness ladder, and the actions the backend exposes for this
 * seat (client island). Single column under 768px.
 */
export default async function IntelCampaignExecutionPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const common = await getTranslations("platformB.common");
  const t = await getTranslations("platformB.intelPages.campaigns");
  const { campaignId } = await params;
  if (!CAMPAIGN_ID.test(campaignId)) notFound();
  const view = await requireConsole("intel-campaigns");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("campaigns")) {
    return <RestrictedStage view={view} stage="campaigns" />;
  }
  const canManage = mayManage(view, "intel-campaigns");
  const read = await readCampaignDetail(campaignId);
  if (read === "not_found") notFound();
  const detail = read.data;
  const consoleActions = enabled && detail ? detail.nextActions.filter((action) => {
    const prefix = "model_program.campaign.transition.";
    if (!canManage || action.kind !== "api" || action.allowed === false || !action.operation?.startsWith(prefix)) return false;
    const target = action.operation.slice(prefix.length);
    const rule = TRANSITION_OPERATIONS[target];
    return !!rule && hasPlatformCapability(intelAccess(view).claims, rule.capability);
  }) : [];

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="campaigns" />}
      <PageHeader
        title={detail?.name ?? campaignId}
        subtitle={t("detail.subtitle")}
        actions={
          <>
            <Link href="/platform/intel/campaigns" className="text-sm font-bold text-aivo-primary hover:underline">
              {t("detail.back")}
            </Link>
            {canManage ? null : <ReadOnlyPill />}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{campaignId}</MonoCode>
        {detail ? (
          <>
            <IntelBadge tone={campaignStatusTone(detail.status)}>{detail.status.replace(/_/g, " ")}</IntelBadge>
            <IntelBadge tone={CANDIDATE_STATE_TONE[detail.candidateState]}>{t("candidateBadge", { state: detail.candidateState })}</IntelBadge>
            <IntelBadge tone={QUALIFICATION_TONE[detail.qualificationState]}>{t("qualificationBadge", { state: detail.qualificationState.replace(/_/g, " ") })}</IntelBadge>
            {detail.candidateState !== "none" ? (
              <Link href="/platform/intel/evals" className="text-xs font-bold text-aivo-primary hover:underline">
                {t("viewInEvals")}
              </Link>
            ) : null}
          </>
        ) : null}
      </div>
      <StatStrip
        items={[
          { label: t("detail.stats.status"), value: detail ? detail.status : null, tone: detail ? (campaignStatusTone(detail.status) === "danger" ? "danger" : campaignStatusTone(detail.status) === "ok" ? "ok" : "info") : "neutral" },
          { label: t("facts.heartbeat"), value: detail ? heartbeatLabel(detail) : null, tone: detail?.staleHeartbeat ? "warn" : "ok", foot: detail?.heartbeat.source ? t("detail.stats.source", { source: detail.heartbeat.source }) : t("detail.stats.sourceUnknown") },
          { label: t("detail.stats.progress"), value: detail ? progressLabel(detail) : null, tone: detail?.staleHeartbeat ? "warn" : "neutral", foot: t("detail.stats.progressFoot") },
          { label: t("facts.attempt"), value: detail ? `${detail.attempt} / ${detail.maxAttempts || "?"}` : null, tone: "neutral" },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt, sourceAsOf: detail?.observedAt ?? undefined }}
      />

      {detail == null ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
          {t("unavailable")}
          {read.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{read.reasonCode.toUpperCase()}</MonoCode> : null}.{" "}
          {read.state === "permission_limited"
            ? t("detail.forbidden")
            : read.state === "not_configured"
              ? t("detail.unconfigured")
              : t("detail.notReal")}{" "}
          {t("detail.cliHint")} <MonoCode>python ml/scripts/model_program_ops.py status --plan &lt;plan.json&gt; --state-dir &lt;dir&gt;</MonoCode>.
        </div>
      ) : (
        <div className="space-y-4">
          <ReadinessLadder detail={detail} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <IdentityPanel detail={detail} />
            <EnvironmentBudgetPanel detail={detail} />
            <LiveStatePanel detail={detail} />
            <CheckpointPanel detail={detail} />
            <CandidatePanel detail={detail} tableRegionLabel={common("tableRegion")} />
            <BindingPanel detail={detail} tableRegionLabel={common("tableRegion")} />
          </div>
          <PrerequisitesPanel detail={detail} />
          {(!enabled || consoleActions.length > 0) && <ExecutionDetailClient
            detail={enabled ? { ...detail, nextActions: consoleActions } : detail}
            intelRole={intelRoleFor(view.role)} canManage={canManage} operator={operatorOf(view)}
            consoleOnly={enabled} />}
          <div className="rounded-lg border border-plane-200 bg-white ">
            <ConsoleFooter>
              <span>
                {t("footer.sourceLabel")} <MonoCode>GET /api/model-serving/model-program/status/campaigns/{campaignId}</MonoCode> {t("detail.footerSource")}
              </span>
              <span>
                {t("detail.footerDecisions")}
              </span>
            </ConsoleFooter>
          </div>
        </div>
      )}
    </>
  );
}
