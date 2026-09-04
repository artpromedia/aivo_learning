import * as React from "react";
import { getTranslations } from "next-intl/server";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { AppDownloadSection } from "./AppDownloadSection";
import { appDownloadLabels } from "./labels";

/**
 * Server resolver for the homepage closing band's app module.
 *
 * The band (FinalCtaSection) is a client island that reads the visitor's
 * audience path; it must not read env or translations on the server. This
 * component resolves the verified store links and localized labels once on
 * the server and is passed INTO the band as a slot, so the band stays a
 * client component and the env read stays server-only. Renders null (no slot
 * content at all) when no store is live.
 */
export async function HomepageAppDownload() {
  const links = resolveAppStoreLinks();
  if (links.length === 0) return null;
  const t = await getTranslations("marketing.appDownload");
  return <AppDownloadSection links={links} prompt={t("prompt")} labels={appDownloadLabels(t)} />;
}
