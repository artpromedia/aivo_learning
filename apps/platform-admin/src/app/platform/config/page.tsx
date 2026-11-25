import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ConfigClient } from "./ConfigClient";

/**
 * /platform/config — ★Platform configuration (design doc 05 §C; board 2b;
 * gap C). Splits the versioned configuration-change flow out of Settings:
 * changing how the platform behaves is never a plain form save.
 *
 * Every change runs on workforce authority (staff route API064, admin-svc):
 * draft → server dry-run validate → diff (before/after) → justification +
 * change ref → independent review by a second system administrator → the
 * maker verifies a fresh factor bound to the exact terms and applies them →
 * receipt + version bump; history timeline with rollback-to-version, itself a
 * governed change that writes a NEW version. The retired legacy apply and
 * rollback routes are never called. Raw JSON is never the editing surface.
 *
 * Access: the console session decides whether the page is listed; the
 * workforce assignment (sys + settings.edit on the platform scope) decides
 * whether a change can be proposed. A console session without a workforce
 * sign-in sees the sign-in state.
 */
export default async function PlatformConfigPage() {
  const t = await getTranslations("platformB.config");
  await requireConsole("platform-config");

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ConfigClient />
      <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
    </>
  );
}
