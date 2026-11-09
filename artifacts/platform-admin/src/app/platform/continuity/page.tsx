import { BatchFiveSurface } from "@/components/platform-admin-a/BatchFiveSurface";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import PlatformContinuityClient from "./PlatformContinuityClient";

export default async function ContinuityPage() {
  await requireConsole("continuity");
  const t = await getTranslations("paA.continuity");
  return (
    <BatchFiveSurface>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <PlatformContinuityClient />
    </BatchFiveSurface>
  );
}
