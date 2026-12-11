import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { IntelTabs, IntelGap } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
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
  const view = await requireConsole("intel-overview");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).models) return <IntelGap kind="permission_limited"/>;
  const planes = readPlanRetentionHealth();
  const t = await getTranslations("platformB.intelPages.adaptiveHealth");
  return (
    <>
      {enabled && <IntelTabs current="adaptive-health"/>}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={<ReadOnlyPill />}
      />
      {enabled ? <IntelGap kind="healthGap" code={planes[0].read.reasonCode} /> : <PlanRetentionHealth planes={planes} />}
    </>
  );
}
