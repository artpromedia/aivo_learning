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
  const session = await requireConsole("corrections");
  const { incidentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(incidentId)) notFound();
  const canManage = mayManage(session, "corrections");

  return (
    <>
      <PageHeader
        title="Correction incident"
        subtitle="The server owns the incident state, version, and allowed transitions."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <CorrectionDetailClient incidentId={incidentId} canManage={canManage} />
    </>
  );
}
