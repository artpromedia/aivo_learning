import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { RecoveryClient } from "./RecoveryClient";

/**
 * /platform/billing/recovery — provider payment-event recovery + the
 * reconciliation sweep cursor (D06, fixes R15's operator blindness).
 */
export default async function PlatformBillingRecoveryPage() {
  const session = await requireConsole("billing");
  const t = await getTranslations("paA.recovery");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />
      <RecoveryClient canManage={mayManage(session, "billing")} />
    </>
  );
}
