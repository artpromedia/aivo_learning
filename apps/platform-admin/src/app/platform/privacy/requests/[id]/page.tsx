import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { RequestDetailClient } from "./RequestDetailClient";
import { getTranslations } from "next-intl/server";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";

/** /platform/privacy/requests/[id] — completion timeline + export cleanup (D06/R14). */
export default async function PlatformPrivacyRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("platformB.privacyRequestDetail");
  await requireConsole("compliance");
  const { id } = await params;
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />
      <ConsoleNote>{t("subtitle")}</ConsoleNote>
      <RequestDetailClient requestId={id} />
    </>
  );
}
