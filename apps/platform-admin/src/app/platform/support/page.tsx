import Link from "next/link";
import { readRecordParam, readReturnParam } from "@aivo/admin-contracts/record-links";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSupportSource, svcJsonMeta, type SvcMeta } from "@/lib/platform-api/server";
import { SupportClient } from "./SupportClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// A missing bucket is not zero. Keep the two dimensions separate: urgent
// tickets also have a status, so they must never be added to a status total.
function queueCounts(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { byStatus, byPriority, asOf, total } = body as Record<string, unknown>;
  if (!byStatus || typeof byStatus !== "object" || !byPriority || typeof byPriority !== "object") return null;
  const { open, in_progress, escalated, resolved, closed } = byStatus as Record<string, unknown>;
  const { urgent } = byPriority as Record<string, unknown>;
  if (!isCount(open) || !isCount(in_progress) || !isCount(escalated) || !isCount(resolved)
    || !isCount(closed) || !isCount(urgent) || !isCount(total) || urgent > total
    || open + in_progress + escalated + resolved + closed !== total
    || typeof asOf !== "string" || !Number.isFinite(Date.parse(asOf))) return null;
  return { open: open + in_progress, escalated, urgent, closed: resolved + closed, asOf };
}

async function supportCounts() {
  let response: SvcMeta;
  try {
    response = await svcJsonMeta("admin", "/api/admin-svc/support/tickets/summary");
  } catch {
    response = { ok: false, reason: "network" };
  }
  if (!response.ok && (response.reason === "forbidden" || response.reason === "no_session"
    || response.status === 401 || response.status === 403)) {
    return { kind: "denied" } as const;
  }
  const summary = response.ok ? queueCounts(response.body) : null;
  if (summary) {
    return {
      kind: "queue",
      counts: summary,
      provenance: { state: "ok", readAt: new Date().toISOString(), sourceAsOf: summary.asOf },
    } as const;
  }

  // Only a separately successful read can show the explicitly scoped sample.
  // Never infer totals from the current tab, search results or cursor page.
  const src = await readSupportSource();
  if (src.state === "permission_limited") return { kind: "denied" } as const;
  const rows = src.data;
  return {
    kind: "sample",
    counts: rows ? {
      open: rows.filter((r) => r.status === "open" || r.status === "in_progress").length,
      escalated: rows.filter((r) => r.status === "escalated").length,
      urgent: rows.filter((r) => r.priority === "urgent").length,
      closed: rows.filter((r) => r.status === "resolved" || r.status === "closed").length,
    } : null,
    provenance: { state: src.state, readAt: src.readAt, sourceAsOf: src.sourceAsOf },
  } as const;
}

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
  // Care shares the case queue, but never sees the support-view surface.
  const canRequestView = canManage && (session.role === "support" || session.role === "super")
    && mayManage(session, "impersonation");
  const result = await supportCounts();
  if (result.kind === "denied") {
    return <p role="alert" className="support-alert">{tb("errors.denied")}</p>;
  }
  const scope = result.kind === "sample" ? tb("openFoot") : undefined;
  const value = (key: "open" | "escalated" | "urgent" | "closed") =>
    result.counts ? String(result.counts[key]) : null;

  return (
    <>
      <PageHeader
        title={tb("title")}
        subtitle={tb("subtitle")}
        actions={canManage ? null : <ReadOnlyPill />}
      />
      {returnHref ? (
        <div className="mb-3">
          <Link href={returnHref} className="inline-flex min-h-11 items-center text-base font-semibold text-ink underline underline-offset-2">
            {tb("back")}
          </Link>
        </div>
      ) : null}
      {result.kind === "sample" && <p className="support-muted mb-3">{tb("casework.summaryUnavailable")}</p>}
      <StatStrip
        sourceId={SOURCE_IDS.supportTickets}
        localTimestamps
        provenance={{ ...result.provenance, source: tb("gridHeading") }}
        items={[
          { id: "open", label: tb("open"), value: value("open"), foot: scope },
          { id: "escalated", label: tb("escalated"), value: value("escalated"), foot: scope, tone: "danger" },
          { id: "urgent", label: tb("urgent"), value: value("urgent"), foot: scope, tone: "danger" },
          { id: "closed", label: tb("closed"), value: value("closed"), foot: scope, tone: "ok" },
        ]}
      />
      <SupportClient
        key={`${session.operatorId}:${session.wireRole}:${session.permissions.join(",")}`}
        canManage={canManage}
        canRequestView={canRequestView}
        selfId={session.operatorId}
        initialCaseId={initialCaseId}
      />
    </>
  );
}
