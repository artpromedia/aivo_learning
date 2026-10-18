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
  // The stat strip reads the CURRENT summary server-side; the account list is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full accounts array never crosses to the browser.
  const src = await readBillingSource();
  const rows = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const totalMrr = rows.reduce((sum, r) => sum + r.mrr, 0);
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  const canceled = rows.filter((r) => r.status === "canceled").length;

  return (
    <>
      {/* No "New invoice" CTA: invoices are written exclusively by the Stripe
          webhook pipeline — there is no operator-facing invoice-create backend,
          so there is no invoice-create affordance. */}
      <PageHeader
        title="Global billing"
        subtitle="Cross-tenant billing operations."
        actions={
          <span className="flex items-center gap-3">
            {/* Provider payment-event recovery console (D06/R15). */}
            <Link
              href="/platform/billing/recovery"
              className="text-[12.5px] font-bold text-aivo-primary hover:underline"
            >
              Payment recovery →
            </Link>
            {canAccessServiceCost(session.role) && (
              <Link
                href="/platform/billing/service-cost"
                className="text-[12.5px] font-bold text-aivo-primary hover:underline"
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
          { label: "Total MRR", value: v(`$${totalMrr.toLocaleString()}`) },
          { label: "Accounts", value: v(String(rows.length)) },
          { label: "Past due", value: v(String(pastDue)), tone: "danger" },
          { label: "Canceled", value: v(String(canceled)), tone: "neutral" },
        ]}
      />
      <BillingClient canManage={canManage} />
    </>
  );
}
