import { requireConsole, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ProviderEditor } from "./ProviderEditor";

/** /platform/integrations/providers/[id] — one provider's lifecycle (D01). */
export default async function PlatformProviderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireConsole("integrations");
  const { id } = await params;
  return (
    <>
      <PageHeader
        title="Provider"
        subtitle="Edit, test, publish — published versions are immutable; every save is version-checked."
      />
      <ProviderEditor providerId={id} operator={operatorOf(session)} />
    </>
  );
}
