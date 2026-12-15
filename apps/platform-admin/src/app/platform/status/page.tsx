import { requireConsole, mayManage } from "@/lib/auth/console";
import { canManageStatusIncidents } from "@/lib/rbac/roles";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import {
  readStatusComponentsSource,
  readStatusIncidentsSource,
  readStatusMaintenancesSource,
} from "@/lib/platform-api/server";
import { StatusPageClient } from "./StatusPageClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { getTranslations } from "next-intl/server";

/**
 * /platform/status — operator surface over status-page-svc (WS5), the SINGLE
 * status store the public status page renders. Set component status, declare
 * incidents, walk the lifecycle (investigating → identified → monitoring →
 * resolved), post public updates, schedule maintenance.
 *
 * Honesty rules:
 *  - every feed keeps its read outcome: unconfigured / unreachable / forbidden
 *    render as explicit states, never as an empty-but-plausible console;
 *  - there are NO fixtures here — an invented incident list is a lie about
 *    production;
 *  - status-page-svc authorizes incident writes separately from component
 *    and maintenance writes. These controls reflect the console grants.
 */
export default async function PlatformStatusPage() {
  const t = await getTranslations("platformB.status");
  const session = await requireConsole("status-page");
  const canManage = mayManage(session, "status-page");
  // D18 choice 8: incident controls follow their own grant (super, DevOps).
  const canManageIncidents = canManage || canManageStatusIncidents(session.role);

  const [components, incidents, maintenances] = await Promise.all([
    readStatusComponentsSource(),
    readStatusIncidentsSource(),
    readStatusMaintenancesSource(),
  ]);

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={canManage && canManageIncidents ? t("subtitle") : undefined}
        actions={canManage || canManageIncidents ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.statusComponents}
        provenance={components}
        items={[{
          label: t("stats.components"),
          value: components.data == null ? null : String(components.data.length),
          foot: t(components.data == null ? "stats.unavailable" : "stats.current"),
        }]}
      />
      <StatStrip
        sourceId={SOURCE_IDS.statusIncidents}
        provenance={incidents}
        items={[{
          label: t("stats.incidents"),
          value: incidents.data == null ? null : String(incidents.data.length),
          foot: t(incidents.data == null ? "stats.unavailable" : "stats.current"),
        }]}
      />
      <StatStrip
        sourceId={SOURCE_IDS.statusMaintenances}
        provenance={maintenances}
        items={[{
          label: t("stats.maintenance"),
          value: maintenances.data == null ? null : String(maintenances.data.length),
          foot: t(maintenances.data == null ? "stats.unavailable" : "stats.current"),
        }]}
      />
      <StatusPageClient
        canManage={canManage}
        canManageIncidents={canManageIncidents}
        components={components.state === "ok" || components.state === "empty" ? (components.data ?? []) : null}
        incidents={incidents.state === "ok" || incidents.state === "empty" ? (incidents.data ?? []) : null}
        maintenances={
          maintenances.state === "ok" || maintenances.state === "empty" ? (maintenances.data ?? []) : null
        }
      />
    </>
  );
}
