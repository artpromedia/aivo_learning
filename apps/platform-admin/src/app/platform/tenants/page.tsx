import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, ButtonLink } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readTenantsSource } from "@/lib/platform-api/server";
import { TenantsClient } from "./TenantsClient";

/**
 * /platform/tenants — server page (auth) → StatStrip + PageHeader → client
 * island. The island owns interactivity (grid, drawer, confirm-gated
 * mutations).
 */
export default async function TenantsPage() {
  const session = await requireConsole("tenants");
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
        title="Tenants & districts"
        subtitle="Cross-tenant provisioning and lifecycle."
        actions={
          canManage ? (
            canProvision ? <ButtonLink href="/platform/provision">New tenant</ButtonLink> : null
          ) : (
            <ReadOnlyPill />
          )
        }
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Total tenants", value: v(tenants.length), foot: "across the platform" },
          { label: "Active", value: v(active), tone: "ok" },
          { label: "Trials", value: v(trial), tone: "warn" },
          { label: "Suspended", value: v(suspended), tone: "danger" },
        ]}
      />
      <TenantsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
