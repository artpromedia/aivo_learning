import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { PrivacyJobsClient } from "./PrivacyJobsClient";
import { getTranslations } from "next-intl/server";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";

export default async function PrivacyJobsPage() {
  const t = await getTranslations("platformB.privacyJobs");
  const session = await requireConsole("compliance");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />
      <ConsoleNote>{t("subtitle")}</ConsoleNote>
      <PrivacyJobsClient
        canManage={
          mayManage(session, "compliance") &&
          session.wireRole === "PLATFORM_ADMIN"
        }
        operator={operatorOf(session)}
        operatorId={session.operatorId}
      />
    </>
  );
}
