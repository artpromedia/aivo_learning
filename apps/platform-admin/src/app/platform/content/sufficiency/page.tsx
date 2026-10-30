import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import { ContentSufficiencyListClient } from "./ContentSufficiencyClient";
import { ContentQualificationNotice } from "../ContentQualificationNotice";

export default async function ContentSufficiencyPage() {
  await requireConsole("content-sufficiency");
  const t = await getTranslations("contentSufficiency");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ContentQualificationNotice />
      <ContentSufficiencyListClient />
    </>
  );
}
