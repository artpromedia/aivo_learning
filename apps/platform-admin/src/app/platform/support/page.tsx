import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getSupportCases } from "@/lib/platform-api/server";
import { SupportClient } from "./SupportClient";

/**
 * /platform/support — read-only support console. Follows the tenants template:
 * server page (auth + fetch) → StatStrip + PageHeader → <SupportClient />.
 */
export default async function SupportPage() {
  const session = await requireConsole("support");
  const canManage = mayManage(session, "support");
  const rows = await getSupportCases();

  const open = rows.filter((r) => r.status === "open").length;
  const escalated = rows.filter((r) => r.status === "escalated").length;
  const urgent = rows.filter((r) => r.priority === "urgent").length;
  const closed = rows.filter((r) => r.status === "closed").length;

  return (
    <>
      <PageHeader
        title="Platform support"
        subtitle="Cross-tenant support tooling and escalation."
        actions={canManage ? <Button>New case</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Open", value: String(open), foot: "across the platform" },
          { label: "Escalated", value: String(escalated), tone: "danger" },
          { label: "Urgent", value: String(urgent), tone: "danger" },
          { label: "Closed", value: String(closed), tone: "ok" },
        ]}
      />
      <SupportClient rows={rows} canManage={canManage} />
    </>
  );
}
