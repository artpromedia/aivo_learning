import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readAuditSource } from "@/lib/platform-api/server";
import { AuditClient } from "./AuditClient";

export default async function AuditPage() {
  const session = await requireConsole("audit");
  const canManage = mayManage(session, "audit");
  // The stat strip reads the CURRENT summary server-side; the trail itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full log never crosses to the browser (D20).
  const src = await readAuditSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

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
        provenance={src}
        items={[
          { label: "Events", value: v(rows.length) },
          { label: "Successes", value: v(successes), tone: "ok" },
          { label: "Failures", value: v(failures), tone: "danger" },
          { label: "Actors", value: v(actors) },
        ]}
      />
      <AuditClient canManage={canManage} />
    </>
  );
}
