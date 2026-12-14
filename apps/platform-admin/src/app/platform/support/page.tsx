import Link from "next/link";
import { readRecordParam, readReturnParam } from "@aivo/admin-contracts/record-links";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSupportSource } from "@/lib/platform-api/server";
import { SupportClient } from "./SupportClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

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
  const tb = await getTranslations("platformB.support");
  const session = await requireConsole("support");
  const params = await searchParams;
  const initialCaseId = readRecordParam(params);
  const returnHref = readReturnParam(params, ["/platform"]);
  const canManage = mayManage(session, "support");
  // Server read feeds the stat strip ONLY; the case list itself is fetched by
  // the grid through the cursor endpoint one page at a time.
  const src = await readSupportSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  // All four counts come from the same first page, ordered by creation date.
  const scope = tb("openFoot");
  const open = rows.filter((r) => r.status === "open" || r.status === "in_progress").length;
  const escalated = rows.filter((r) => r.status === "escalated").length;
  const urgent = rows.filter((r) => r.priority === "urgent").length;
  const closed = rows.filter((r) => r.status === "resolved" || r.status === "closed").length;

  return (
    <>
      <PageHeader
        title={tb("title")}
        subtitle={tb("subtitle")}
        actions={canManage ? null : <ReadOnlyPill />}
      />
      {returnHref ? (
        <div className="mb-3">
          <Link href={returnHref} className="text-sm font-semibold text-action underline-offset-2 hover:underline">
            {tb("back")}
          </Link>
        </div>
      ) : null}
      <StatStrip
        sourceId={SOURCE_IDS.supportTickets}
        provenance={src}
        items={[
          { label: tb("open"), value: v(open), foot: scope },
          { label: tb("escalated"), value: v(escalated), foot: scope, tone: "danger" },
          { label: tb("urgent"), value: v(urgent), foot: scope, tone: "danger" },
          { label: tb("closed"), value: v(closed), foot: scope, tone: "ok" },
        ]}
      />
      <SupportClient
        key={`${session.operatorId}:${session.wireRole}:${session.permissions.join(",")}`}
        canManage={canManage}
        selfId={session.operatorId}
        initialCaseId={initialCaseId}
      />
    </>
  );
}
