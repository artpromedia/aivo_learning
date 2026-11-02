import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { Card, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CollaborationLimitsClient } from "./CollaborationLimitsClient";

/**
 * /platform/collaboration-limits — a FORM console (not a table). Provisions the
 * per-learner care-team seat limits for an Enterprise contract. Every role must
 * be set explicitly; the resolver denies parent-managed invitations until then.
 */
export default async function CollaborationLimitsPage() {
  const t = await getTranslations("paA.collaborationLimits");
  const session = await requireConsole("collaboration-limits");
  const canManage = mayManage(session, "collaboration-limits");

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <CollaborationLimitsClient canManage={canManage} operator={operatorOf(session)} />
      <Card><h2 className="text-sm font-bold">{t("gapTitle")}</h2><p className="text-sm">{t("gapBody")}</p></Card>
    </>
  );
}
