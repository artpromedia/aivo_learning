import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getAuditEvents } from "@/lib/platform-api/server";
import { AuditClient } from "./AuditClient";

export default async function AuditPage() {
  const session = await requireConsole("audit");
  const canManage = mayManage(session, "audit");
  // The stat strip reads the CURRENT summary server-side; the trail itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full log never crosses to the browser (D20).
  const rows = await getAuditEvents();

  const successes = rows.filter((r) => r.outcome === "success").length;
  const failures = rows.filter((r) => r.outcome === "failure").length;
  const actors = new Set(rows.map((r) => r.actor)).size;

  return (
    <>
      <PageHeader
        title="Global audit"
        subtitle="Cross-tenant, hash-chained audit trail (audit-svc)."
        actions={<ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Events", value: String(rows.length) },
          { label: "Successes", value: String(successes), tone: "ok" },
          { label: "Failures", value: String(failures), tone: "danger" },
          { label: "Actors", value: String(actors) },
        ]}
      />
      <AuditClient canManage={canManage} />
    </>
  );
}
