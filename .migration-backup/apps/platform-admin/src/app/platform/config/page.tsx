import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { ConfigClient } from "./ConfigClient";

/**
 * /platform/config — ★Platform configuration (design doc 05 §C; board 2b;
 * gap C). Splits the versioned configuration-change flow out of Settings:
 * changing how the platform behaves is never a plain form save.
 *
 * Every change: draft → server validate → diff (before/after) → justification
 * + change ref → step-up (`platform.config` scope → StepUpScope
 * "config:update") → apply or schedule → receipt + version bump; history
 * timeline with rollback-to-version (flow #12). Raw JSON is a read-only
 * inspect view, never the editing surface.
 *
 * Access (doc 03): super manages; devops, security and engineering read.
 */
export default async function PlatformConfigPage() {
  const t = await getTranslations("platformB.config");
  const session = await requireConsole("platform-config");
  const canManage = mayManage(session, "platform-config");

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? null : <ReadOnlyPill />}
      />
      <ConfigClient canManage={canManage} operator={operatorOf(session)} />
      <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
    </>
  );
}
