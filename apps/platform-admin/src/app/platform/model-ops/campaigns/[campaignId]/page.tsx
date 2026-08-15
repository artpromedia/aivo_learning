import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { SourceLine } from "@/components/ui/FreshnessBadge";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { CampaignRunDetail } from "@/components/model-ops/CampaignRunDetail";
import { getModelOpsCampaign } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Campaign detail route (spec 01: /platform/model-ops/campaigns/[campaignId]).
 * The full run record: 14-stage pills with the failed-at note, the
 * orchestrator's last reported metrics (absences render as absences),
 * warnings, reason codes, pins and correlation id. Controls (pause / cancel
 * / retry) live on the campaigns console beside the live poll.
 */
export default async function ModelOpsCampaignDetailPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const view = await requireConsole("model-ops-campaigns");
  const canManage = mayManage(view, "model-ops-campaigns");
  const read = await getModelOpsCampaign(campaignId);
  const campaign = read.data;

  return (
    <>
      <PageHeader
        title={`Campaign ${campaignId}`}
        subtitle="One training campaign, stage by stage. A cancelled or failed campaign never implies completion; unreported stages render did-not-run, never implied success."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <div className="mb-3 text-[12px] font-semibold text-slate-400">
        <Link
          href="/platform/model-ops/campaigns"
          className="font-bold text-aivo-primary hover:text-aivo-primary-dark"
        >
          ← Training campaigns
        </Link>{" "}
        · <MonoCode>{campaignId}</MonoCode>
      </div>

      {campaign == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : (
        <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <CampaignRunDetail campaign={campaign} />
          <div className="border-t border-plane-50 px-5 py-2">
            <SourceLine source={read.source} updated={`read ${read.readAt.slice(11, 16)} UTC`} />
            <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
              {COPY.modelOps.campaignPollNote}
            </p>
          </div>
        </section>
      )}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Pause / cancel / retry run from the Training Campaigns console — guarded, reason
            recorded, step-up gated.
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}
