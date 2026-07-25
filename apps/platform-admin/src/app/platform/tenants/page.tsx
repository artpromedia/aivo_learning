import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getTenants } from "@/lib/platform-api/server";
import { TenantsClient } from "./TenantsClient";

/**
 * /platform/tenants — server page (auth) → StatStrip + PageHeader → client
 * island. The island owns interactivity (grid, drawer, confirm-gated
 * mutations).
 */
export default async function TenantsPage() {
  const session = await requireConsole("tenants");
  const canManage = mayManage(session, "tenants");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full tenant list never crosses to the browser (D20).
  const tenants = await getTenants();

  const active = tenants.filter((t) => t.status === "active").length;
  const trial = tenants.filter((t) => t.status === "trial").length;
  const suspended = tenants.filter((t) => t.status === "suspended").length;

  return (
    <>
      <PageHeader
        title="Tenants & districts"
        subtitle="Cross-tenant provisioning and lifecycle."
        actions={canManage ? <Button>New tenant</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Total tenants", value: String(tenants.length), foot: "across the platform" },
          { label: "Active", value: String(active), tone: "ok" },
          { label: "Trials", value: String(trial), tone: "warn" },
          { label: "Suspended", value: String(suspended), tone: "danger" },
        ]}
      />
      <TenantsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
