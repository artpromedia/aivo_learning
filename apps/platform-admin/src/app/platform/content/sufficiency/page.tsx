import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { mayManage, requireConsole } from "@/lib/auth/console";
import { ContentSufficiencyListClient } from "./ContentSufficiencyClient";
import { ContentQualificationNotice } from "../ContentQualificationNotice";

export default async function ContentSufficiencyPage() {
  const session = await requireConsole("content-sufficiency");
  const t = await getTranslations("contentSufficiency");
  const canManage = mayManage(session, "content-sufficiency");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <ContentQualificationNotice />
      <ContentSufficiencyListClient canManage={canManage} />
    </>
  );
}
