import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { RecoveryClient } from "./RecoveryClient";

/**
 * /platform/billing/recovery — provider payment-event recovery + the
 * reconciliation sweep cursor (D06, fixes R15's operator blindness).
 */
export default async function PlatformBillingRecoveryPage() {
  await requireConsole("billing");
  return (
    <>
      <PageHeader
        title="Payment recovery"
        subtitle="Durable inbox truth per rail — replay what can be replayed, and never hide what can't."
      />
      <RecoveryClient />
    </>
  );
}
