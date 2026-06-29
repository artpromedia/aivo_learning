import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getTenants } from "@/lib/platform-api/server";
import { PilotsClient } from "./PilotsClient";

/**
 * Platform pilots console. Pilots are tenants of type PILOT, so the list reuses
 * the tenant read model; provisioning calls the identity-svc orchestration
 * (POST /api/admin/pilots) which atomically creates the tenant, allocates the
 * seat cap + billing entitlement, and emails the first district-admin invite.
 * Create is PLATFORM_ADMIN + step-up gated and audited server-side.
 */
export default async function PilotsPage() {
  const session = await requireConsole("pilots");
  const canManage = mayManage(session, "pilots");
  const pilots = (await getTenants()).filter((t) => t.type === "pilot");

  const active = pilots.filter((p) => p.status === "active").length;
  const trial = pilots.filter((p) => p.status === "trial").length;
  const seats = pilots.reduce((n, p) => n + (p.seats || 0), 0);

  return (
    <>
      <PageHeader
        title="Pilots"
        subtitle="District / nonprofit pilot programs — provision a pilot tenant, seats, and the first admin invite in one step."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Pilots", value: String(pilots.length) },
          { label: "Active", value: String(active), tone: "ok" },
          { label: "Trial", value: String(trial), tone: trial > 0 ? "warn" : "neutral" },
          { label: "Seats allocated", value: seats.toLocaleString() },
        ]}
      />
      <PilotsClient rows={pilots} canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
