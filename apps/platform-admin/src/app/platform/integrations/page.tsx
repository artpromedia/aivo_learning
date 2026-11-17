import Link from "next/link";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { operatorOf, requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { getIntegrationsFleet } from "@/lib/platform-api/server";
import { getTranslations } from "next-intl/server";
import { IntegrationsClient } from "./IntegrationsClient";

/**
 * /platform/integrations — fleet-wide integrations health (Classroom Sync
 * design A1, ADR 0044). Content-free by contract: provider-level aggregates
 * only, no tenant learner/course strings, correlation-grade identifiers only
 * inside the per-row "details" disclosure. Per-connection drill-in stays in
 * the district console, not the control plane.
 *
 * Gate: its own `integrations` navKey (command-center spec §3) with a doc-03
 * matrix row — read for every operator family, the same de-facto visibility
 * it had while riding the `settings` key. Ends the duplicate-navKey era.
 */
export default async function PlatformIntegrationsPage() {
  const session = await requireConsole("integrations");
  const t = await getTranslations("platformB.integrations");
  const fleet = await getIntegrationsFleet();
  const canManageProviders = hasPermission(session.permissions, Permission.IntegrationsManage);
  const canReadTenants = hasPermission(session.permissions, Permission.TenantRead);
  const canRetryJobs = hasPermission(session.permissions, Permission.JobsManage);

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          canManageProviders ? (
            /* Versioned provider lifecycle console (D01/CC-01). */
            <Link
              href="/platform/integrations/providers"
              className="text-xs font-bold text-aivo-primary hover:underline"
            >
              {t("providerRegistry")} →
            </Link>
          ) : null
        }
      />
      <IntegrationsClient
        fleet={fleet}
        canManageProviders={canManageProviders}
        canReadTenants={canReadTenants}
        canRetryJobs={canRetryJobs}
        operator={operatorOf(session)}
      />
    </>
  );
}
