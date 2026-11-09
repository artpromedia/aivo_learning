import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { DeploymentDetailClient } from "./DeploymentDetailClient";
import { getTranslations } from "next-intl/server";

export default async function DeploymentDetailPage({ params }: { params: Promise<{ deploymentId: string }> }) {
  const session = await requireConsole("tenants");
  const { deploymentId } = await params;
  const t = await getTranslations("schoolDeployments");
  return (
    <>
      <PageHeader title={t("detailTitle")} subtitle={t("detailSubtitle")} />
      <DeploymentDetailClient id={deploymentId} canManage={mayManage(session, "tenants")} operator={operatorOf(session)} />
    </>
  );
}
