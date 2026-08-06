import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { getIntegrations } from "@/lib/platform-api/server";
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
  await requireConsole("integrations");
  const integrations = await getIntegrations();

  return (
    <>
      <PageHeader
        title="Integrations health"
        subtitle="Fleet-wide provider connections — aggregates only; district consoles hold the tenant-scoped detail."
      />
      <IntegrationsClient integrations={integrations} />
    </>
  );
}
