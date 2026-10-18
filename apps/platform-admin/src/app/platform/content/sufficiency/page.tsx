import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import { ContentSufficiencyListClient } from "./ContentSufficiencyClient";

export default async function ContentSufficiencyPage() {
  await requireConsole("content-sufficiency");
  const t = await getTranslations("contentSufficiency");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ContentSufficiencyListClient />
    </>
  );
}
