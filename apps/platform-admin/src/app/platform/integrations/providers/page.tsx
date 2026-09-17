import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ProviderCatalog } from "./ProviderCatalog";

/**
 * /platform/integrations/providers — the LMS provider registry (D01/CC-01).
 * Versioned definitions, durable test receipts and publish impact live on
 * integration-svc; this console is a client of that single authority.
 */
export default async function PlatformProvidersPage() {
  await requireConsole("integrations");
  return (
    <>
      <PageHeader
        title="Provider registry"
        subtitle="Versioned LMS provider definitions — configure, test, publish. Adapters are installed by engineering; a name or URL never installs a vendor."
      />
      <ProviderCatalog />
    </>
  );
}
