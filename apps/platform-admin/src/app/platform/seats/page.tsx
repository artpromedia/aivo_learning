import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readSeatsSource } from "@/lib/platform-api/server";
import { SeatsClient } from "./SeatsClient";

/**
 * Seat-enforcement console (§16). Shows live per-tenant seat utilization for
 * B2B (seat-licensed) tenants — `used` is the same learner count identity-svc
 * enforces against at provisioning time, so the console and the gate agree.
 * Operators can adjust a tenant's cap (the override the spec calls for):
 * tenant:write + step-up, audited; raising lets provisioning continue, lowering
 * blocks new learners without removing existing ones.
 */
export default async function SeatsPage() {
  const session = await requireConsole("seats");
  const canManage = mayManage(session, "seats");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time.
  const src = await readSeatsSource();
  const rows = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const capacity = rows.reduce((n, r) => n + (r.seatLimit ?? 0), 0);
  const used = rows.reduce((n, r) => n + r.used, 0);
  const over = rows.filter((r) => r.status === "over").length;
  const near = rows.filter((r) => r.status === "warn").length;

  return (
    <>
      <PageHeader
        title="Seat enforcement"
        subtitle="Live seat utilization across seat-licensed tenants. Spot tenants near or over capacity and adjust caps."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Tenants", value: v(String(rows.length)) },
          { label: "Seats used / capacity", value: v(`${used.toLocaleString()} / ${capacity.toLocaleString()}`) },
          { label: "Near capacity", value: v(String(near)), tone: near > 0 ? "warn" : "neutral" },
          { label: "Over capacity", value: v(String(over)), tone: over > 0 ? "danger" : "ok" },
        ]}
      />
      <SeatsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
