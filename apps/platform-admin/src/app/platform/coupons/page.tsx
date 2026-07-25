import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getCoupons, getCouponAnalytics } from "@/lib/platform-api/server";
import { CouponsClient } from "./CouponsClient";

/**
 * Coupons & promotions console. Backed by billing-svc's canonical
 * `billing_coupons` store + the `billing_coupon_redemptions` ledger:
 *   - PROVISIONING codes = pilot access (full tenant entitlement: tier +
 *     seats + duration; same shared write the pilot wizard uses)
 *   - SUBSCRIPTION codes = direct subscription-time grants
 *   - DISCOUNT codes = checkout percentage promotions
 * Create / bulk-generate / disable are PLATFORM_ADMIN-gated and audited
 * server-side (billing.coupon.* events); bulk codes are shown ONCE at
 * generation. The analytics strip aggregates the durable redemption ledger,
 * including failed attempts (abuse visibility).
 */
export default async function CouponsPage() {
  const session = await requireConsole("coupons");
  const canManage = mayManage(session, "coupons");
  // `coupons` feeds ONLY the stat strip; the codes list itself is fetched by
  // the grid through the cursor endpoint one page at a time (D20).
  const [coupons, analytics] = await Promise.all([getCoupons(), getCouponAnalytics()]);

  const active = coupons.filter((c) => c.active).length;

  return (
    <>
      <PageHeader
        title="Coupons & promotions"
        subtitle="Pilot access codes, subscription grants, and checkout discounts — create single or bulk campaign codes, track every redemption (including failures), and disable codes instantly."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Codes", value: String(coupons.length), foot: `${active} active` },
          { label: "Redemptions", value: analytics.totals.succeeded.toLocaleString(), tone: "ok" },
          {
            label: "Failed attempts",
            value: analytics.totals.failed.toLocaleString(),
            tone: analytics.totals.failed > 0 ? "warn" : "neutral",
            foot: analytics.failureReasons[0]
              ? `top: ${analytics.failureReasons[0].reason}`
              : undefined,
          },
          {
            label: "Campaigns",
            value: String(analytics.byCampaign.length),
            foot: analytics.byCampaign[0] ? `top: ${analytics.byCampaign[0].campaign}` : undefined,
          },
        ]}
      />
      <CouponsClient canManage={canManage} />
    </>
  );
}
