import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getBillingRows } from "@/lib/platform-api/server";
import { BillingClient } from "./BillingClient";

export default async function BillingPage() {
  const session = await requireConsole("billing");
  const canManage = mayManage(session, "billing");
  // The stat strip reads the CURRENT summary server-side; the account list is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full accounts array never crosses to the browser.
  const rows = await getBillingRows();

  const totalMrr = rows.reduce((sum, r) => sum + r.mrr, 0);
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  const canceled = rows.filter((r) => r.status === "canceled").length;

  return (
    <>
      <PageHeader
        title="Global billing"
        subtitle="Cross-tenant billing operations."
        actions={canManage ? <Button>New invoice</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Total MRR", value: `$${totalMrr.toLocaleString()}` },
          { label: "Accounts", value: String(rows.length) },
          { label: "Past due", value: String(pastDue), tone: "danger" },
          { label: "Canceled", value: String(canceled), tone: "neutral" },
        ]}
      />
      <BillingClient canManage={canManage} />
    </>
  );
}
