import { readRecordParam } from "@aivo/admin-contracts/record-links";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSupportSource } from "@/lib/platform-api/server";
import { SupportClient } from "./SupportClient";

/**
 * /platform/support — support case console. Server page (auth + fetch) →
 * StatStrip + PageHeader → <SupportClient /> (the New-case dialog and the
 * per-case detail drawer live in the client island so they can mutate).
 *
 * `?record=<caseId>` (a dashboard queue row's record link) opens that case's
 * drawer on arrival. The id is shape-checked here; WHETHER the operator may
 * read the case is decided by admin-svc when the drawer fetches it — the
 * parameter names a record, it never grants one.
 */
export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireConsole("support");
  const initialCaseId = readRecordParam(await searchParams);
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
      <SupportClient canManage={canManage} initialCaseId={initialCaseId} />
    </>
  );
}
