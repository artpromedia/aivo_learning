import { getTranslations } from "next-intl/server";
import { BatchFiveSurface } from "@/components/platform-admin-a/BatchFiveSurface";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { CorrectionsClient } from "./CorrectionsClient";

export default async function CorrectionsPage() {
  const copy = await getTranslations("paA.corrections");
  const session = await requireConsole("corrections");
  const canManage = mayManage(session, "corrections");

  return (
    <BatchFiveSurface>
      <PageHeader
        title={copy("corrections")}
        subtitle={canManage ? copy("reviewAndResolveLearningCorrectionIncidentsImpact") : undefined}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <CorrectionsClient canManage={canManage} />
    </BatchFiveSurface>
  );
}
