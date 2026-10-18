import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import PlatformContinuityClient from "./PlatformContinuityClient";

export default async function ContinuityPage() {
  await requireConsole("continuity");
  const t = await getTranslations("platformContinuity");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <PlatformContinuityClient />
    </>
  );
}
