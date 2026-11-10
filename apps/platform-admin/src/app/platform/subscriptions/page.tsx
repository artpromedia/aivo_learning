import { getLocale, getTranslations } from "next-intl/server";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getTenants, readBillingSource } from "@/lib/platform-api/server";
import { SubscriptionsClient } from "./SubscriptionsClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

/**
 * Platform subscriptions console. The list reuses the cross-tenant billing read
 * model (admin-svc → billing accounts); provisioning calls billing-svc
 * (POST /api/billing/admin/subscriptions/create), which routes through the
 * shared `provisionTenantEntitlement` write — set the tenant's licensing tier +
 * seat cap and insert an ACTIVE subscription. Provision is PLATFORM_ADMIN +
 * step-up gated and audited as `billing.subscription.created`.
 */
export default async function SubscriptionsPage() {
  const tb = await getTranslations("platformB.subscriptions");
  const locale = await getLocale();
  const session = await requireConsole("subscriptions");
  const canManage = mayManage(session, "subscriptions");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full accounts array never crosses to the browser (D20). Tenants feed the
  // provision dialog's picker only.
  const [src, tenants] = await Promise.all([readBillingSource(), getTenants()]);
  const rows = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const current = rows.filter((r) => r.status === "current").length;
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  // Unknown when any account has no reported seat count — never a 0 addend.
  const seats = rows.some((r) => r.seats == null) ? null : rows.reduce((n, r) => n + (r.seats ?? 0), 0);

  return (
    <>
      <PageHeader
        title={tb("title")}
        subtitle={tb("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.billingAccounts}
        provenance={src}
        items={[
          { label: tb("count"), value: v(String(rows.length)) },
          { label: tb("current"), value: v(String(current)), tone: "ok" },
          { label: tb("pastDue"), value: v(String(pastDue)), tone: pastDue > 0 ? "danger" : "neutral" },
          { label: tb("seats"), value: seats == null ? null : v(seats.toLocaleString(locale)), foot: tb("seatsFoot") },
        ]}
      />
      <SubscriptionsClient tenants={tenants} canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
