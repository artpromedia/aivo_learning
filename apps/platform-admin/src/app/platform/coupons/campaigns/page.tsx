import { getTranslations } from "next-intl/server";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { canSee } from "@/lib/rbac/roles";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CampaignsClient } from "./CampaignsClient";

/**
 * /platform/coupons/campaigns — seasonal price campaigns (Black Friday,
 * Christmas, Thanksgiving, …). Gated on `campaigns` (PriceCampaignsRead) so
 * Marketing can view and draft campaigns without holding Billing/Coupons, while
 * publish and revoke require BillingManage (Finance Operations or Platform Super
 * Admin) plus step-up verification.
 */
export default async function CampaignsPage() {
  const t = await getTranslations("paA.campaigns");
  const session = await requireConsole("campaigns");
  const canDraft = mayManage(session, "campaigns");
  const canPublish = canSee(session.role, "campaigns") && hasPermission(session.permissions, Permission.BillingManage);
  const showCouponsLink =
    canSee(session.role, "coupons") && hasPermission(session.permissions, Permission.BillingRead);

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            {canDraft || canPublish ? null : <ReadOnlyPill />}
            {showCouponsLink ? (
              <ButtonLink href="/platform/coupons" variant="secondary">
                {t("grantCodes")}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <CampaignsClient
        canManage={canDraft || canPublish}
        canDraft={canDraft}
        canPublish={canPublish}
        operator={operatorOf(session)}
      />
    </>
  );
}
