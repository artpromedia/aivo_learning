import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Concern } from "@/components/Concern";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.discover");
  return { title: t("safety"), description: t("safetyHelp"), alternates: await localizedAlternates("/safety") };
}

export default function Page() {
  return <Concern kind="safety" />;
}
