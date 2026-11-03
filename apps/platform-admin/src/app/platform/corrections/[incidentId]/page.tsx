import { getTranslations } from "next-intl/server";
import { BatchFiveSurface } from "@/components/platform-admin-a/BatchFiveSurface";
import { notFound } from "next/navigation";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CorrectionDetailClient } from "./CorrectionDetailClient";

export default async function CorrectionDetailPage({
  params,
}: {
  params: Promise<{ incidentId: string }>;
}) {
  const copy = await getTranslations("paA.corrections");
  const session = await requireConsole("corrections");
  const { incidentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(incidentId)) notFound();
  const canManage = mayManage(session, "corrections");

  return (
    <BatchFiveSurface>
      <PageHeader
        title={copy("correctionIncident")}
        subtitle={copy("theServerOwnsTheIncidentStateVersion")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <CorrectionDetailClient incidentId={incidentId} canManage={canManage} />
    </BatchFiveSurface>
  );
}
