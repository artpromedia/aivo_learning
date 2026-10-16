import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readDomainItemsSource } from "@/lib/platform-api/server";
import { ItemBankClient } from "./ItemBankClient";

/**
 * /platform/item-bank — abc-design §A governance console for the domain item
 * bank (learning-svc via admin-svc). Approvals are four-eyes enforced
 * upstream; flagged items surface calibration stats, never auto-retire.
 */
export default async function ItemBankPage() {
  const session = await requireConsole("item-bank");
  const canManage = mayManage(session, "item-bank");
  const src = await readDomainItemsSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  return (
    <>
      <PageHeader
        title="Domain item bank"
        subtitle="Scored domain-task items: drafts, review, approval and calibration flags."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Items", value: v(rows.length), foot: "across the bank" },
          { label: "Approved", value: v(rows.filter((r) => r.status === "approved").length), tone: "ok" },
          { label: "In review", value: v(rows.filter((r) => r.status === "in_review").length), tone: "warn" },
          { label: "Draft", value: v(rows.filter((r) => r.status === "draft").length), tone: "neutral" },
        ]}
      />
      <ItemBankClient canManage={canManage} me={session.operatorId ?? ""} />
    </>
  );
}
