import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { alertEvidence, evidence } from "@/lib/platform-api/intel-pipeline";
import { readAuditSource } from "@/lib/platform-api/server";
import { PipelineHeader, IntelGap, EvidenceTable } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import {
  deriveIntelAlerts,
  getIntelLicenses,
  getIntelStale,
  getIntelSyncRuns,
} from "@/lib/platform-api/intel";
import { getAuditEvents } from "@/lib/platform-api/server";
import { AlertsClient } from "./AlertsClient";

/**
 * Alerts & Audit. Alerts are DERIVED from live reads (failing/stale
 * connectors, licence risk, dead-letter runs): a condition-coded alert clears
 * only when its condition clears — acknowledgement records who saw it, never
 * silences it (and since no durable ack store exists yet, the console says
 * exactly that instead of pretending). The audit tab reads the same
 * hash-chained admin audit feed as the Global audit console.
 */
export default async function IntelAlertsPage() {
  const view = await requireConsole("intel-alerts");
  const enabled = controlPlaneEnabled();
  if (enabled) {
    const access = intelAccess(view);
    const t = await getTranslations("platformB.pipeline");
    const recent = await getTranslations("platformOverview");
    const [alerts, audit] = await Promise.all([
      access.licenses ? alertEvidence() : null,
      access.audit ? readAuditSource() : null,
    ]);
    return <>
      <PipelineHeader view={view} selected="alerts" />
      <h1>{t("alerts")}</h1>
      {alerts ? <EvidenceTable title={t("alerts")} read={alerts}/> : <IntelGap kind="permission_limited"/>}
      {audit && <EvidenceTable title={recent("recentActivity")} read={evidence(audit,
        ["since","actor","state"], (rows) => rows.map((r) => [r.action,r.occurredAt,r.actor,r.outcome]))}/>}
    </>;
  }
  const canManage = mayManage(view, "intel-alerts");
  const [stale, licenses, runs, audit] = await Promise.all([
    getIntelStale(),
    getIntelLicenses(),
    getIntelSyncRuns(200),
    getAuditEvents().catch(() => []),
  ]);
  const alerts = deriveIntelAlerts({ stale, licenses, runs });
  const inputsDown = [
    ...(stale.data == null ? [`staleness (${stale.reasonCode ?? "unavailable"})`] : []),
    ...(licenses.data == null ? [`licences (${licenses.reasonCode ?? "unavailable"})`] : []),
    ...(runs.data == null ? [`runs (${runs.reasonCode ?? "unavailable"})`] : []),
  ];

  const ta = await getTranslations("platformB.intelPages.alerts");
  return (
    <>
      <PageHeader
        title={ta("title")}
        subtitle={ta("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <AlertsClient
        alerts={alerts}
        inputsDown={inputsDown}
        audit={audit.map((a) => ({
          id: a.id,
          occurredAt: a.occurredAt,
          actor: a.actor,
          action: a.action,
          target: a.target,
          outcome: a.outcome,
        }))}
        operatorName={view.name}
      />
    </>
  );
}
