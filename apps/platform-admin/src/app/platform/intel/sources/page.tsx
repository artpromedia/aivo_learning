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
  const view = await requireConsole("intel-sources");
  const canManage = mayManage(view, "intel-sources");
  const [sources, cards] = await Promise.all([getIntelSources(), getIntelSourceCards()]);
  const rows = sources.data ?? [];
  const failing = rows.filter((r) => r.state === "sync_failing").length;
  const licenseRisk = rows.filter((r) => r.state === "license_expiring").length;

  return (
    <>
      <PageHeader
        title="Curriculum Sources"
        subtitle="The verified authority registry behind curriculum sync: connectors, rights, verification decisions, and operational state per source."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Sources", value: sources.data == null ? null : String(rows.length) },
          {
            label: "Sync failing",
            value: sources.data == null ? null : String(failing),
            tone: failing > 0 ? "danger" : "ok",
          },
          {
            label: "License risk",
            value: sources.data == null ? null : String(licenseRisk),
            tone: licenseRisk > 0 ? "warn" : "ok",
          },
          {
            label: "Verified",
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
