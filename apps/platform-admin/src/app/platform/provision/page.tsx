import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ProvisionWizard } from "./ProvisionWizard";

/**
 * Platform provisioning wizard (§24). A guided, multi-step flow over the
 * atomic pilot/sponsor provisioning backend (POST /api/admin/pilots): pick the
 * org type + engagement, enter details, set seats + term, confirm curriculum
 * behavior, review, and provision — creating the tenant + seat entitlement +
 * first-admin invite in one step. Downstream provisioning (schools, teachers,
 * learners) is handed off to CSV import + the org admin's dashboards, which the
 * result screen links to. PLATFORM_ADMIN + step-up gated.
 */
export default async function ProvisionPage() {
  const session = await requireConsole("provision");
  const canManage = mayManage(session, "provision");
  return (
    <>
      <PageHeader
        title="Provision organization"
        subtitle="Guided setup for a district, nonprofit, or foundation — pilot or subscription — in a few steps."
      />
      <ProvisionWizard canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
