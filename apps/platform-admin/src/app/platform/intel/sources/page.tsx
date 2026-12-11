import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { intelRoleFor } from "@/lib/rbac/intel";
import { getIntelSourceCards, getIntelSources } from "@/lib/platform-api/intel";
import { SourcesClient } from "./SourcesClient";

/**
 * Curriculum Sources — the source registry console. Registry rows come from
 * identity-svc's PLATFORM_ADMIN-only curriculum-sync connector surface; every
 * mutation (run-now, pause/resume, verification decisions, licensing edits)
 * goes back through the same audited endpoints via the BFF.
 */
export default async function IntelSourcesPage() {
  const t = await getTranslations("platformB.intelPages");
  const view = await requireConsole("intel-sources");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("sources")) {
    return <RestrictedStage view={view} stage="sources" />;
  }
  const canManage = mayManage(view, "intel-sources");
  const [sources, cards] = await Promise.all([getIntelSources(), getIntelSourceCards()]);
  const rows = sources.data ?? [];
  const failing = rows.filter((r) => r.state === "sync_failing").length;
  const licenseRisk = rows.filter((r) => r.state === "license_expiring").length;

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="sources" />}
      <PageHeader
        title={t("sources.title")}
        subtitle={t("sources.subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("sources.stats.sources"), value: sources.data == null ? null : String(rows.length) },
          {
            label: t("sources.stats.syncFailing"),
            value: sources.data == null ? null : String(failing),
            tone: failing > 0 ? "danger" : "ok",
          },
          {
            label: t("sources.stats.licenseRisk"),
            value: sources.data == null ? null : String(licenseRisk),
            tone: licenseRisk > 0 ? "warn" : "ok",
          },
          {
            label: t("sources.stats.verified"),
            value: sources.data == null ? null : String(rows.filter((r) => r.verificationStatus === "verified").length),
            tone: "ok",
          },
        ]}
        provenance={{ state: sources.state, source: sources.source, readAt: sources.readAt }}
      />
      <SourcesClient
        initial={rows}
        cards={cards.data}
        cardsState={cards.state}
        cardsReasonCode={cards.reasonCode ?? null}
        readState={sources.state}
        reasonCode={sources.reasonCode ?? null}
        intelRole={intelRoleFor(view.role)}
        operatorName={view.name}
      />
    </>
  );
}
