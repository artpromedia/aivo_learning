import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { intelRoleFor } from "@/lib/rbac/intel";
import { getIntelSources, getIntelSyncRuns } from "@/lib/platform-api/intel";
import { SyncRunsClient } from "./SyncRunsClient";

/**
 * Sync Runs — the pipeline attempt ledger. Stage honesty is the whole screen:
 * a run shows exactly which stage failed (Check → Fetch → Parse → Normalize →
 * Diff); later stages render "did not run", never implied success.
 */
export default async function IntelSyncPage() {
  const view = await requireConsole("intel-sync");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("sync")) {
    return <RestrictedStage view={view} stage="sync" />;
  }
  const canManage = mayManage(view, "intel-sync");
  const [runs, sources] = await Promise.all([getIntelSyncRuns(200), getIntelSources()]);
  const rows = runs.data ?? [];
  const nameByConnector = new Map(
    (sources.data ?? []).map((s) => [s.connectorId, `${s.code} · ${s.name}`]),
  );

  const failed24h = rows.filter(
    (r) =>
      r.status === "failed" &&
      r.createdAt != null &&
      Date.now() - new Date(r.createdAt).getTime() < 86_400_000,
  ).length;

  const ts = await getTranslations("platformB.intelPages.sync");
  return (
    <>
      {enabled && <PipelineHeader view={view} selected="sync" />}
      <PageHeader
        title={ts("title")}
        subtitle={ts("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          {
            label: ts("stats.queued"),
            value: runs.data == null ? null : String(rows.filter((r) => r.status === "pending").length),
            tone: "info",
          },
          {
            label: ts("runs.chips.running"),
            value: runs.data == null ? null : String(rows.filter((r) => r.status === "running").length),
            tone: "info",
          },
          {
            label: ts("stats.failed24h"),
            value: runs.data == null ? null : String(failed24h),
            tone: failed24h > 0 ? "warn" : "ok",
          },
          {
            label: ts("runs.chips.dead_letter"),
            value: runs.data == null ? null : String(rows.filter((r) => r.status === "dead_letter").length),
            tone: rows.some((r) => r.status === "dead_letter") ? "danger" : "ok",
          },
        ]}
        provenance={{ state: runs.state, source: runs.source, readAt: runs.readAt }}
      />
      <SyncRunsClient
        initial={rows}
        connectorNames={Object.fromEntries(nameByConnector)}
        readState={runs.state}
        reasonCode={runs.reasonCode ?? null}
        intelRole={intelRoleFor(view.role)}
        operatorName={view.name}
      />
    </>
  );
}
