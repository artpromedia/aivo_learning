import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CampaignsClient } from "./CampaignsClient";

/**
 * /platform/coupons/campaigns — seasonal price campaigns (Black Friday,
 * Christmas, Thanksgiving, …). Same `coupons` console gate; the per-record
 * actions follow the server's `capabilities`, and billing-svc re-authorizes
 * every mutation. Price campaigns are kept apart from the pilot/subscription
 * grant codes on /platform/coupons.
 */
export default async function CampaignsPage() {
  const t = await getTranslations("paA.campaigns");
  const session = await requireConsole("coupons");
  const canManage = mayManage(session, "coupons");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink href="/platform/coupons" variant="secondary">
              {t("grantCodes")}
            </ButtonLink>
          </>
        }
      />
      <CampaignsClient canManage={canManage} />
    </>
  );
}
