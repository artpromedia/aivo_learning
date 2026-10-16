import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { DeploymentsClient } from "./DeploymentsClient";
import { getTranslations } from "next-intl/server";

export default async function DeploymentsPage() {
  const session = await requireConsole("tenants");
  const t = await getTranslations("schoolDeployments");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <DeploymentsClient canManage={mayManage(session, "tenants")} />
    </>
  );
}
