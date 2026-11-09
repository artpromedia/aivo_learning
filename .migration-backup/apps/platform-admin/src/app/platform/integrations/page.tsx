import Link from "next/link";
import { requireConsole } from "@/lib/auth/console";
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
  await requireConsole("integrations");
  const t = await getTranslations("platformB.integrations");
  const fleet = await getIntegrationsFleet();

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          /* Versioned provider lifecycle console (D01/CC-01). */
          <Link
            href="/platform/integrations/providers"
            className="text-xs font-bold text-aivo-primary hover:underline"
          >
            {t("providerRegistry")} →
          </Link>
        }
      />
      <IntegrationsClient fleet={fleet} />
    </>
  );
}
