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
  const { campaignId } = await params;
  if (!CAMPAIGN_ID.test(campaignId)) notFound();
  const view = await requireConsole("intel-campaigns");
  const canManage = mayManage(view, "intel-campaigns");
  const read = await readCampaignDetail(campaignId);
  if (read === "not_found") notFound();
  const detail = read.data;

  return (
    <>
      <PageHeader
        title={detail?.name ?? campaignId}
        subtitle="Execution detail — one campaign, rendered from campaign-detail/1: identities, environment, prerequisites, live state, checkpoint, candidate, binding, readiness and the actions this seat may take."
        actions={
          <>
            <Link href="/platform/intel/campaigns" className="text-[13px] font-bold text-aivo-primary hover:underline">
              ← Training Campaigns
            </Link>
            {canManage ? null : <ReadOnlyPill />}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{campaignId}</MonoCode>
        {detail ? (
          <>
            <IntelBadge tone={campaignStatusTone(detail.status)}>{detail.status.replace(/_/g, " ")}</IntelBadge>
            <IntelBadge tone={CANDIDATE_STATE_TONE[detail.candidateState]}>candidate · {detail.candidateState}</IntelBadge>
            <IntelBadge tone={QUALIFICATION_TONE[detail.qualificationState]}>qualification · {detail.qualificationState.replace(/_/g, " ")}</IntelBadge>
            {detail.candidateState !== "none" ? (
              <Link href="/platform/intel/evals" className="text-[12.5px] font-bold text-aivo-primary hover:underline">
                View in Evaluations →
              </Link>
            ) : null}
          </>
        ) : null}
      </div>
      <StatStrip
        items={[
          { label: "Status", value: detail ? detail.status : null, tone: detail ? (campaignStatusTone(detail.status) === "danger" ? "danger" : campaignStatusTone(detail.status) === "ok" ? "ok" : "info") : "neutral" },
          { label: "Heartbeat", value: detail ? heartbeatLabel(detail) : null, tone: detail?.staleHeartbeat ? "warn" : "ok", foot: detail?.heartbeat.source ? `source ${detail.heartbeat.source}` : "source unknown" },
          { label: "Progress (measured)", value: detail ? progressLabel(detail) : null, tone: detail?.staleHeartbeat ? "warn" : "neutral", foot: "never inferred from elapsed time" },
          { label: "Attempt", value: detail ? `${detail.attempt} / ${detail.maxAttempts || "?"}` : null, tone: "neutral" },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt, sourceAsOf: detail?.observedAt ?? undefined }}
      />

      {detail == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The campaign status endpoint could not be read
          {read.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode> : null}.{" "}
          {read.state === "permission_limited"
            ? "The service refused this operator; nothing is shown."
            : read.state === "not_configured"
              ? "MODEL_SERVING_SVC_URL is unset in this deployment."
              : "Nothing here is real data."}{" "}
          The operator CLI reads the same document: <MonoCode>python ml/scripts/model_program_ops.py status --plan &lt;plan.json&gt; --state-dir &lt;dir&gt;</MonoCode>.
        </div>
      ) : (
        <div className="space-y-4">
          <ReadinessLadder detail={detail} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <IdentityPanel detail={detail} />
            <EnvironmentBudgetPanel detail={detail} />
            <LiveStatePanel detail={detail} />
            <CheckpointPanel detail={detail} />
            <CandidatePanel detail={detail} />
            <BindingPanel detail={detail} />
          </div>
          <PrerequisitesPanel detail={detail} />
          <ExecutionDetailClient detail={detail} intelRole={intelRoleFor(view.role)} canManage={canManage} operator={operatorOf(view)} />
          <div className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
            <ConsoleFooter>
              <span>
                Source: <MonoCode>GET /api/model-serving/model-program/status/campaigns/{campaignId}</MonoCode> (campaign-detail/1) — the same document the operator CLI prints; blocked reason and next actions are rendered verbatim.
              </span>
              <span>
                Console decisions: approve (Platform Admin, Responsible AI Reviewer + step-up) · reject (+ step-up) · queue / retry / cancel / demote (Platform Admin, ML Platform Engineer). Everything else is CLI or release process.
              </span>
            </ConsoleFooter>
          </div>
        </div>
      )}
    </>
  );
}
