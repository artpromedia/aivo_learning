import { getTranslations } from "next-intl/server";
import { BILLING_SOURCE_IDS, SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { requireConsole, mayManage, operatorOf, isConsoleAllowed } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readCouponsSource, readCouponAnalyticsSource } from "@/lib/platform-api/server";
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
  const t = await getTranslations("paA.coupons");
  const session = await requireConsole("coupons");
  const canManage = mayManage(session, "coupons");
  const [couponsSrc, analyticsSrc] = await Promise.all([readCouponsSource(), readCouponAnalyticsSource()]);
  const coupons = couponsSrc.data ?? [];
  const analytics = analyticsSrc.data;
  const vc = (s: string) => (couponsSrc.data == null ? null : s);
  const va = (s: string) => (analytics == null ? null : s);

  const active = coupons.filter((c) => c.active).length;

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink href="/platform/coupons/campaigns" variant="secondary">
              {t("priceCampaigns")}
            </ButtonLink>
          </>
        }
      />
      <div className="grid gap-3 md:grid-cols-4">
      <div className="[&>div>div]:grid-cols-1">
      <StatStrip
        sourceId={SOURCE_IDS.coupons}
        provenance={couponsSrc}
        items={[
          { label: t("returnedCodes"), value: vc(String(coupons.length)), foot: couponsSrc.data == null ? undefined : t("activeCodes", { count: active }) },
        ]}
      />
      </div>
      <div className="md:col-span-3 [&>div>div]:md:grid-cols-3">
      <StatStrip sourceId={BILLING_SOURCE_IDS.couponLedger} provenance={analyticsSrc} items={[
          { label: t("redemptions"), value: va(analytics ? analytics.totals.succeeded.toLocaleString() : ""), tone: "ok" },
          {
            label: t("failedAttempts"),
            value: va(analytics ? analytics.totals.failed.toLocaleString() : ""),
            tone: analytics && analytics.totals.failed > 0 ? "warn" : "neutral",
            foot: analytics?.failureReasons[0]
              ? t("top", { value: analytics.failureReasons[0].reason })
              : undefined,
          },
          {
            label: t("campaigns"),
            value: va(String(analytics?.byCampaign.length ?? "")),
            foot: analytics?.byCampaign[0] ? t("top", { value: analytics.byCampaign[0].campaign }) : undefined,
          },
        ]}
      />
      </div>
      </div>
      <CouponsClient
        canManage={canManage}
        operator={{ ...operatorOf(session), role: session.role, canReadAudit: isConsoleAllowed(session, "audit") }}
      />
    </>
  );
}
