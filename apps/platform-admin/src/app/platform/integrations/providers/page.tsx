import { redirect } from "next/navigation";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ProviderCatalog } from "./ProviderCatalog";
import { getTranslations } from "next-intl/server";

/**
 * /platform/integrations/providers — the LMS provider registry (D01/CC-01).
 * Versioned definitions, durable test receipts and publish impact live on
 * integration-svc; this console is a client of that single authority.
 */
export default async function PlatformProvidersPage() {
  const session = await requireConsole("integrations");
  if (!hasPermission(session.permissions, Permission.IntegrationsManage)) {
    redirect("/platform/integrations");
  }
  const t = await getTranslations("platformB.providerCatalog");
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />
      <ProviderCatalog operator={operatorOf(session)} />
    </>
  );
}
