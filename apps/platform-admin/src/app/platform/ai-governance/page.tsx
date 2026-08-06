import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readAiCostsSource, readSafetyIncidentsSource } from "@/lib/platform-api/server";
import { AiGovernanceClient } from "./AiGovernanceClient";

/**
 * /platform/ai-governance — two server-cursor grids: per-tenant AI spend/
 * budgets and AI safety incidents. Governance view; mutations (budget caps) are
 * out of scope of this read surface.
 */
export default async function AiGovernancePage() {
  await requireConsole("ai-governance");
  // The stat strip reads the CURRENT summaries server-side; the lists
  // themselves are fetched by the grids through the cursor endpoints one page
  // at a time, so neither dataset crosses to the browser in full (D20).
  const [costsSrc, incidentsSrc] = await Promise.all([readAiCostsSource(), readSafetyIncidentsSource()]);
  const costs = costsSrc.data ?? [];
  const incidents = incidentsSrc.data ?? [];
  const vc = (s: string) => (costsSrc.data == null ? null : s);
  const vi = (s: string) => (incidentsSrc.data == null ? null : s);

  const spend = costs.reduce((a, c) => a + c.costUsd24h, 0);
  const overCap = costs.filter((c) => c.exceeded).length;
  const open = incidents.filter((i) => i.status !== "resolved").length;
  const high = incidents.filter((i) => i.severity === "high" || i.severity === "critical").length;

  return (
    <>
      <PageHeader title="AI governance" subtitle="Per-tenant AI spend, budgets, and safety incidents." actions={<ReadOnlyPill />} />
      <StatStrip
        provenance={costsSrc}
        items={[
          { label: "AI spend (24h)", value: vc(`$${spend.toFixed(2)}`), tone: "info" },
          { label: "Over budget", value: vc(String(overCap)), tone: overCap ? "danger" : "ok" },
          { label: "Open safety", value: vi(String(open)), tone: open ? "warn" : "ok" },
          { label: "High severity", value: vi(String(high)), tone: high ? "danger" : "ok" },
        ]}
      />
      <AiGovernanceClient />
    </>
  );
}
