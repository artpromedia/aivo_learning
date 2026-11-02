import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readAiCostsSource, readSafetyIncidentsSource } from "@/lib/platform-api/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { AiGovernanceClient } from "./AiGovernanceClient";

/** Read-only tenant costs and the first moderation page use independent sources. */
export default async function AiGovernancePage() {
  const t = await getTranslations("platformB.aiGovernance");
  await requireConsole("ai-governance");
  const [costsSrc, incidentsSrc] = await Promise.all([readAiCostsSource(), readSafetyIncidentsSource()]);
  const costs = costsSrc.data ?? [];
  const incidents = incidentsSrc.data ?? [];
  const vc = (s: string) => (costsSrc.data == null ? null : s);
  const vi = (s: string) => (incidentsSrc.data == null ? null : s);

  const spend = costs.reduce((a, c) => a + c.costUsd24h, 0);
  const overCap = costs.filter((c) => c.exceeded).length;
  const open = incidents.filter((i) => i.status === "open").length;
  const reviewing = incidents.filter((i) => i.status === "reviewing").length;

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={<ReadOnlyPill />} />
      <StatStrip
        sourceId={SOURCE_IDS.aiCosts}
        provenance={costsSrc}
        items={[
          { label: t("spend"), value: vc(`$${spend.toFixed(2)}`), tone: "info" },
          { label: t("overBudget"), value: costs.every((c) => c.budgetAvailable === true) ? vc(String(overCap)) : null, tone: overCap ? "danger" : "ok" },
        ]}
      />
      <StatStrip sourceId={SOURCE_IDS.moderation} provenance={incidentsSrc} items={[
          { label: t("openSafety"), value: vi(String(open)), tone: open ? "warn" : "ok" },
          { label: t("reviewing"), value: vi(String(reviewing)), tone: reviewing ? "warn" : "ok" },
        ]}
      />
      <AiGovernanceClient />
      <div className="grid gap-4 lg:grid-cols-2">
        <UnavailablePanel title={t("chartTitle")} reason={t("chartBody")} />
        <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
      </div>
    </>
  );
}
