import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { PrivacyRequestsClient } from "./PrivacyRequestsClient";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";

/** /platform/privacy/requests — DSAR/erasure queue (D06/R14). */
export default async function PlatformPrivacyRequestsPage() {
  const t = await getTranslations("platformB.privacyRequests");
  await requireConsole("compliance");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={<Link href="/platform/privacy/jobs" className="font-bold text-aivo-primary underline">{t("executionInspector")} →</Link>}
      />
      <ConsoleNote>{t("subtitle")}</ConsoleNote>
      <PrivacyRequestsClient />
    </>
  );
}
