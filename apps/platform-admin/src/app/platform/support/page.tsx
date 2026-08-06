import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSupportSource } from "@/lib/platform-api/server";
import { SupportClient } from "./SupportClient";

/**
 * /platform/support — support case console. Server page (auth + fetch) →
 * StatStrip + PageHeader → <SupportClient /> (the New-case dialog and the
 * per-case detail drawer live in the client island so they can mutate).
 */
export default async function SupportPage() {
  const session = await requireConsole("support");
  const canManage = mayManage(session, "support");
  // Server read feeds the stat strip ONLY; the case list itself is fetched by
  // the grid through the cursor endpoint one page at a time.
  const src = await readSupportSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const open = rows.filter((r) => r.status === "open" || r.status === "in_progress").length;
  const escalated = rows.filter((r) => r.status === "escalated").length;
  const urgent = rows.filter((r) => r.priority === "urgent").length;
  const closed = rows.filter((r) => r.status === "resolved" || r.status === "closed").length;

  return (
    <>
      <PageHeader
        title="Platform support"
        subtitle="Cross-tenant support tooling and escalation."
        actions={canManage ? null : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Open", value: v(open), foot: "across the platform" },
          { label: "Escalated", value: v(escalated), tone: "danger" },
          { label: "Urgent", value: v(urgent), tone: "danger" },
          { label: "Closed", value: v(closed), tone: "ok" },
        ]}
      />
      <SupportClient canManage={canManage} />
    </>
  );
}
