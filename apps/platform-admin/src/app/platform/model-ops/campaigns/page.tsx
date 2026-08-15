import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { CampaignsClient } from "@/components/model-ops/CampaignsClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsCampaigns } from "@/lib/platform-api/model-ops";

/**
 * Training Campaigns (spec 07, screen 05; absorbs the intel Training
 * Campaigns console). A model becomes AIVO EduCore only when a campaign
 * completes: versioned artifact, digest, signed receipt, model card,
 * scorecard, deployment binding. A cancelled or failed campaign never
 * implies completion; costs the orchestrator did not measure render as
 * absent, never invented.
 *
 * RSC shell: gate + one server read (stat strip provenance + the island's
 * initial data). The island owns selection, the 15-second progress poll
 * (SSE-compatible read model — the UI never extrapolates between events),
 * the guarded pause/cancel/retry controls and the 10-step builder wizard.
 */
export default async function ModelOpsCampaignsPage() {
  const view = await requireConsole("model-ops-campaigns");
  const canManage = mayManage(view, "model-ops-campaigns");
  const read = await getModelOpsCampaigns();
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Training campaigns"
        subtitle="A model becomes AIVO EduCore only when a campaign completes: versioned artifact, digest, signed receipt, model card, scorecard, deployment binding. A cancelled or failed campaign never implies completion."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Campaigns", value: read.data == null ? null : String(rows.length) },
          {
            label: "Training",
            value:
              read.data == null
                ? null
                : String(rows.filter((c) => ["training", "running", "checkpointed"].includes(c.status)).length),
            tone: "info",
          },
          {
            label: "Awaiting approval",
            value:
              read.data == null
                ? null
                : String(rows.filter((c) => c.status === "draft" && c.approvals.length < 2).length),
            tone: "warn",
            foot: read.data == null ? undefined : "two distinct humans; the requester cannot self-approve",
          },
          {
            label: "Failed / cancelled",
            value:
              read.data == null
                ? null
                : String(rows.filter((c) => ["failed", "cancelled", "evaluation_failed"].includes(c.status)).length),
            tone: "danger",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <CampaignsClient
        initial={read}
        canManage={canManage}
        role={modelOpsRoleFor(view.role)}
        operator={operatorOf(view)}
      />

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Launch / pause / cancel: ML Platform + two-person approval, step-up gated. Recipes pin
            their stage plan; estimates are measured or absent.
          </span>
          <span>A draft can be discarded without an audit trail — a submission cannot.</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
