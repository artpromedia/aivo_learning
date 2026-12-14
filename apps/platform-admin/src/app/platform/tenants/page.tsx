import { controlPlaneEnabled } from "@/lib/control-plane";
import { Records, RecordLink } from "@/components/control-records/records";
import type { RecordQuery } from "@/lib/platform-api/control-records";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, ButtonLink } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readTenantsSource } from "@/lib/platform-api/server";
import { TenantsClient } from "./TenantsClient";
import { getTranslations } from "next-intl/server";

/**
 * /platform/tenants — server page (auth) → StatStrip + PageHeader → client
 * island. The island owns interactivity (grid, drawer, confirm-gated
 * mutations).
 */
export default async function TenantsPage({ searchParams }: { searchParams?: Promise<RecordQuery> }) {
  const t = await getTranslations("tenants");
  const session = await requireConsole("tenants");
  const enabled = controlPlaneEnabled();
  if (enabled) {
    const query = (await searchParams) ?? {};
    if (query.records === "1" || query.record !== undefined) {
      if (query.record !== undefined) return <Records owner="tenants" session={session} query={query} />;
      const { TenantViews } = await import("@/components/private-workspace/TenantViews");
      return <>
        <TenantViews />
        <Records owner="tenants" session={session} query={query} />
      </>;
    }
  }
  const canManage = mayManage(session, "tenants");
  // Tenant creation IS the provisioning wizard (atomic tenant + entitlement +
  // first-admin invite) — there is no separate direct-create flow, so the CTA
  // navigates there and appears only for operators who can run the wizard.
  const canProvision = mayManage(session, "provision");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full tenant list never crosses to the browser (D20).
  const src = await readTenantsSource();
  const tenants = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const active = tenants.filter((t) => t.status === "active").length;
  const trial = tenants.filter((t) => t.status === "trial").length;
  const suspended = tenants.filter((t) => t.status === "suspended").length;

  return (
    <>
      <PageHeader
        title={t("page.title")}
        subtitle={t("page.subtitle")}
        actions={
          canManage ? (
            canProvision ? <ButtonLink href="/platform/provision">{t("page.newTenant")}</ButtonLink> : null
          ) : (
            <ReadOnlyPill />
          )
        }
      />
      {enabled && <RecordLink owner="tenants" />}
      <StatStrip
        provenance={src}
        items={[
          { label: t("page.total"), value: v(tenants.length), foot: t("page.acrossPlatform") },
          { label: t("active"), value: v(active), tone: "ok" },
          { label: t("page.trials"), value: v(trial), tone: "warn" },
          { label: t("suspended"), value: v(suspended), tone: "danger" },
        ]}
      />
      <TenantsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
