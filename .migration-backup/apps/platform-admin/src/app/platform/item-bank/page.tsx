import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readDomainItemsSource } from "@/lib/platform-api/server";
import { ItemBankClient } from "./ItemBankClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { getTranslations } from "next-intl/server";

/**
 * /platform/item-bank — abc-design §A governance console for the domain item
 * bank (learning-svc via admin-svc). Approvals are four-eyes enforced
 * upstream; flagged items surface calibration stats, never auto-retire.
 */
export default async function ItemBankPage() {
  const t = await getTranslations("platformB.itemBank");
  const session = await requireConsole("item-bank");
  const canManage = mayManage(session, "item-bank");
  const src = await readDomainItemsSource();
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.domainItems}
        provenance={src}
        items={[
          { label: t("items"), value: null, foot: t("summaryUnavailable") },
          { label: t("approved"), value: null, foot: t("summaryUnavailable"), tone: "ok" },
          { label: t("inReview"), value: null, foot: t("summaryUnavailable"), tone: "warn" },
          { label: t("draft"), value: null, foot: t("summaryUnavailable"), tone: "neutral" },
        ]}
      />
      <ItemBankClient canManage={canManage} me={session.operatorId ?? ""} operator={operatorOf(session)} />
    </>
  );
}
