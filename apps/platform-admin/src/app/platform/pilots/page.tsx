import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readPilotsSource } from "@/lib/platform-api/server";
import { PilotsClient } from "./PilotsClient";

/**
 * Platform pilots console. Backed by billing-svc's pilot operations read model
 * (GET /api/billing/admin/pilots) — the ACTIVE pilot subscription ⋈ tenant ⋈
 * coupon redemptions + real onboarded learner/parent/therapist counts. A pilot
 * provisioned via the wizard (identity-svc POST /api/admin/pilots) appears here
 * immediately with live seats/learners/expiry diagnostics. Create is
 * PLATFORM_ADMIN + step-up ("pilot.create") gated and audited server-side.
 */
export default async function PilotsPage() {
  const session = await requireConsole("pilots");
  const canManage = mayManage(session, "pilots");
  // The stat strip aggregates the CURRENT read model server-side; the list
  // itself is fetched by the grid through the cursor endpoint one page at a
  // time, so the pilot roster never crosses to the browser as a prop (D20).
  const src = await readPilotsSource();
  const pilots = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const active = pilots.filter((p) => p.status === "active").length;
  const expired = pilots.filter((p) => p.status === "expired").length;
  const learners = pilots.reduce((n, p) => n + p.learnersCreated, 0);
  const seatsAllocated = pilots.reduce((n, p) => n + (p.seatLimit ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Pilots"
        subtitle="District / nonprofit / foundation pilots — provision a pilot tenant, seats, and the first admin invite in one step, then track activation here."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Pilots", value: v(String(pilots.length)) },
          { label: "Active", value: v(String(active)), tone: "ok" },
          { label: "Expired", value: v(String(expired)), tone: expired > 0 ? "warn" : "neutral" },
          { label: "Learners onboarded", value: v(learners.toLocaleString()), foot: `${seatsAllocated.toLocaleString()} seats allocated` },
        ]}
      />
      <PilotsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
