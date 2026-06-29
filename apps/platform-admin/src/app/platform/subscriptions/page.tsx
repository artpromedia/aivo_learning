import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getBillingRows, getTenants } from "@/lib/platform-api/server";
import { SubscriptionsClient } from "./SubscriptionsClient";

/**
 * Platform subscriptions console. The list reuses the cross-tenant billing read
 * model (admin-svc → billing accounts); provisioning calls billing-svc
 * (POST /api/billing/admin/subscriptions/create), which routes through the
 * shared `provisionTenantEntitlement` write — set the tenant's licensing tier +
 * seat cap and insert an ACTIVE subscription. Provision is PLATFORM_ADMIN +
 * step-up gated and audited as `billing.subscription.created`.
 */
export default async function SubscriptionsPage() {
  const session = await requireConsole("subscriptions");
  const canManage = mayManage(session, "subscriptions");
  const [rows, tenants] = await Promise.all([getBillingRows(), getTenants()]);

  const current = rows.filter((r) => r.status === "current").length;
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  const seats = rows.reduce((n, r) => n + (r.seats || 0), 0);

  return (
    <>
      <PageHeader
        title="Subscriptions"
        subtitle="Provision and review tenant entitlements — licensing tier, seat cap, and plan term in one step."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Subscriptions", value: String(rows.length) },
          { label: "Current", value: String(current), tone: "ok" },
          { label: "Past due", value: String(pastDue), tone: pastDue > 0 ? "danger" : "neutral" },
          { label: "Seats", value: seats.toLocaleString() },
        ]}
      />
      <SubscriptionsClient rows={rows} tenants={tenants} canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
