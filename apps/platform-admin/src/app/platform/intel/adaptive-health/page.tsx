import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { readPlanRetentionHealth } from "@/lib/adaptive-intel/readers";
import { PlanRetentionHealth } from "@/components/adaptive-intel/PlanRetentionHealth";

/**
 * Adaptive Intelligence Operations — Today-Plan / Retention health
 * (IA doc 01: Retention & Review · Today Plan Health).
 *
 * The real stores for these planes are web-local (apps/web's
 * web_adaptive_daily_plans / web_retention_checks families) and the control
 * plane has no web-app DB access by architecture; no platform service
 * exports an aggregate over them yet. This console therefore renders the
 * HONEST cross-plane unavailable state with its runbook — the designed
 * deliverable until backend dependency 9 (aggregate ops telemetry) lands.
 * No metric here is ever fabricated; unknown renders as unknown.
 */
export default async function AdaptiveHealthPage() {
  await requireConsole("intel-overview");
  const planes = readPlanRetentionHealth();
  return (
    <>
      <PageHeader
        title="Today Plan & Retention health"
        subtitle="Operational health of the Today-Plan composer and the retention/review scheduler. These planes serve learners from the web-local seam; their telemetry is not yet exported to the control plane."
        actions={<ReadOnlyPill />}
      />
      <PlanRetentionHealth planes={planes} />
    </>
  );
}
