import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { mayManage, requireConsole } from "@/lib/auth/console";
import { ContentSufficiencyListClient } from "./ContentSufficiencyClient";
import { ContentQualificationNotice } from "../ContentQualificationNotice";

export default async function ContentSufficiencyPage() {
  const session = await requireConsole("content-sufficiency");
  const t = await getTranslations("contentSufficiency");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ContentQualificationNotice />
      <ContentSufficiencyListClient canManage={mayManage(session, "content-sufficiency")} />
    </>
  );
}
