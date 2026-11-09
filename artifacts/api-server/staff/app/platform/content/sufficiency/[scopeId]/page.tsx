import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { mayManage, requireConsole } from "@/lib/auth/console";
import { ContentSufficiencyDetailClient } from "../ContentSufficiencyClient";
import { ContentQualificationNotice } from "../../ContentQualificationNotice";

export default async function ContentSufficiencyScopePage({ params }: { params: Promise<{ scopeId: string }> }) {
  const [{ scopeId }, session, t] = await Promise.all([
    params,
    requireConsole("content-sufficiency"),
    getTranslations("contentSufficiency"),
  ]);
  return (
    <>
      <PageHeader title={t("detail.title")} subtitle={t("subtitle")} />
      <ContentQualificationNotice />
      <ContentSufficiencyDetailClient scopeId={scopeId} canManage={mayManage(session, "content-sufficiency")} />
    </>
  );
}
