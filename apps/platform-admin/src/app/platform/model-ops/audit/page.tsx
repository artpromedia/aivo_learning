import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ChainStatusChip } from "@/components/model-ops/ModelOpsBits";
import { AuditClient } from "@/components/model-ops/AuditClient";
import { getModelOpsAuditFeed } from "@/lib/platform-api/model-ops";

/**
 * Audit & Governance (spec 12, screen 16). Every production decision is
 * attributable to a human approver; every automated act to a service
 * identity. Records are immutable and signature-chained — the header renders
 * the audit service's OWN chain-verification claim (or its honest absence).
 * Export runs ONLY through the audited export queue; there is no synchronous
 * download. Read access includes every model-ops role — the Read-Only
 * Auditor always reads here.
 */
export default async function ModelOpsAuditPage() {
  const view = await requireConsole("model-ops-audit");
  const canManage = mayManage(view, "model-ops-audit");
  const read = await getModelOpsAuditFeed();
  const events = read.data?.events ?? [];

  return (
    <>
      <PageHeader
        title="Audit & governance"
        subtitle="Every production decision is attributable to a human approver; every automated act to a service identity. Events are signed and chained; a failed audit delivery blocks further high-risk operations until acknowledged."
        actions={
          <>
            <ChainStatusChip chain={read.data?.chain ?? null} />
            {canManage ? null : <ReadOnlyPill />}
          </>
        }
      />
      <StatStrip
        items={[
          { label: "Events (page)", value: read.data == null ? null : String(events.length) },
          {
            label: "Signed",
            value:
              read.data == null
                ? null
                : String(events.filter((e) => e.signatureState === "signed").length),
            foot: "signature state as the audit service reports it — never assumed",
            tone: "ok",
          },
          {
            label: "Human actors",
            value: read.data == null ? null : String(events.filter((e) => e.actorKind !== "service").length),
            foot: "human vs service identity is distinguished on every event",
          },
          {
            label: "With receipts",
            value: read.data == null ? null : String(events.filter((e) => e.receiptRef != null).length),
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <AuditClient read={read} />
    </>
  );
}
