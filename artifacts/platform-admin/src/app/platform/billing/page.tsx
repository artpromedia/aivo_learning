import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readBillingSource } from "@/lib/platform-api/server";
import { BillingClient } from "./BillingClient";
import { canAccessServiceCost } from "@/lib/platform-api/service-cost-access";
import { getTranslations } from "next-intl/server";

export default async function BillingPage() {
  const session = await requireConsole("billing");
  const canManage = mayManage(session, "billing");
  const t = await getTranslations("serviceCost");
  const copy = await getTranslations("platformB.billing");
  // The stat strip reads the CURRENT summary server-side; the account list is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full accounts array never crosses to the browser.
  const src = await readBillingSource();
  const rows = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  // MRR is reported only when EVERY account carries a measured recurring
  // revenue value; admin-svc's account list has none today, so this reads
  // "unavailable" rather than a fabricated $0.
  const measured = rows.every((r) => r.mrr != null) && rows.length > 0;
  const totalMrr = measured ? rows.reduce((sum, r) => sum + (r.mrr ?? 0), 0) : null;
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  const canceled = rows.filter((r) => r.status === "canceled").length;

  return (
    <>
      {/* No "New invoice" CTA: invoices are written exclusively by the Stripe
          webhook pipeline — there is no operator-facing invoice-create backend,
          so there is no invoice-create affordance. */}
      <PageHeader
        title={copy("title")}
        subtitle={copy("description")}
        actions={
          <span className="flex items-center gap-3">
            {/* Provider payment-event recovery console (D06/R15). */}
            <Link
              href="/platform/billing/recovery"
              className="text-xs font-bold text-aivo-primary hover:underline"
            >
              {copy("paymentRecovery")}</Link>
            {canAccessServiceCost(session.role) && (
              <Link
                href="/platform/billing/service-cost"
                className="text-xs font-bold text-aivo-primary hover:underline"
              >
                {t("title")}
              </Link>
            )}
            {canManage ? null : <ReadOnlyPill />}
          </span>
        }
      />
      <StatStrip
        provenance={src}
        items={[
          { label: copy("totalMrr"), value: totalMrr == null ? null : v(`$${totalMrr.toLocaleString()}`) },
          { label: copy("accounts"), value: v(String(rows.length)) },
          { label: copy("pastDue"), value: v(String(pastDue)), tone: "danger" },
          { label: copy("canceled"), value: v(String(canceled)), tone: "neutral" },
        ]}
      />
      <BillingClient canManage={canManage} />
    </>
  );
}
