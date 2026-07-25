import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getSecurityIncidents } from "@/lib/platform-api/server";
import { SecurityClient } from "./SecurityClient";

export default async function SecurityPage() {
  const session = await requireConsole("security");
  const canManage = mayManage(session, "security");
  // Server read feeds the stat strip ONLY; the incident list is fetched by the
  // grid through the cursor endpoint one page at a time.
  const rows = await getSecurityIncidents();

  const open = rows.filter((r) => r.status === "open").length;
  const investigating = rows.filter((r) => r.status === "investigating").length;
  const critical = rows.filter((r) => r.severity === "critical").length;
  const resolved = rows.filter((r) => r.status === "resolved").length;

  return (
    <>
      <PageHeader
        title="Security operations"
        subtitle="Incidents, risks, and policy."
        actions={canManage ? <Button>Open incident</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Open", value: String(open) },
          { label: "Investigating", value: String(investigating), tone: "warn" },
          { label: "Critical", value: String(critical), tone: "danger" },
          { label: "Resolved", value: String(resolved), tone: "ok" },
        ]}
      />
      <SecurityClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
