import { redirect } from "next/navigation";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ProviderEditor } from "./ProviderEditor";
import { getTranslations } from "next-intl/server";

/** /platform/integrations/providers/[id] — one provider's lifecycle (D01). */
export default async function PlatformProviderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireConsole("integrations");
  if (!hasPermission(session.permissions, Permission.IntegrationsManage)) {
    redirect("/platform/integrations");
  }
  const { id } = await params;
  const t = await getTranslations("platformB.providerDetail");
  return (
    <>
      <PageHeader
        title={t("pageTitle")}
        subtitle={t("pageSubtitle")}
      />
      <ProviderEditor providerId={id} operator={operatorOf(session)} />
    </>
  );
}
