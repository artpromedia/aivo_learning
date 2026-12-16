import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { PublicHome } from "@/components/public-site/PublicHome";
import { homeCopy, PublicSite } from "@/components/public-site/PublicSite";
import Family from "@/components/gate3/Family";
import Shell from "@/components/gate3/Shell";
import * as React from "react";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { localePath, ogLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import {
  SITE_URL,
  SITE_NAME,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  localizedAlternates,
} from "@/lib/seo";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { AppDownloadSection } from "@/components/marketing/app-download/AppDownloadSection";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.home.meta");
  const locale = await getLocale();
  const copy = oneProductPublicSiteEnabled() ? homeCopy(locale) : null;
  const title = copy ? copy.title + " | " + SITE_NAME : t("title");
  const description = copy?.description ?? t("description");
  return {
    title: { absolute: title },
    description,
    ...(copy ? {} : { keywords: t("keywords") }),
    alternates: await localizedAlternates("/"),
    openGraph: {
      type: "website",
      locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US",
      url: copy ? abs(localePath(locale, "/")) : SITE_URL,
      siteName: SITE_NAME,
      title,
      description,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage() {
  const t = await getTranslations("marketing.home.meta");
  const ta = await getTranslations("marketing.appDownload");
  const locale = await getLocale();
  const copy = oneProductPublicSiteEnabled() ? homeCopy(locale) : null;
  const url = copy ? abs(localePath(locale, "/")) : SITE_URL;
  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": copy ? `${url}#webpage` : `${SITE_URL}/#webpage`,
      url,
      name: copy?.title ?? t("title"),
      description: copy?.description ?? t("description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs(copy ? "/gate3/elementary.webp" : "/family-editorial/logo.png"),
    },
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <MarketingPageView route="/" />
      {copy ? <PublicSite><PublicHome locale={locale} /></PublicSite> : (
      <Shell>
        <Family
          path="/"
          locale={locale}
          appDownload={
            <AppDownloadSection links={resolveAppStoreLinks()} prompt={ta("prompt")} labels={appDownloadLabels(ta)} />
          }
        />
      </Shell>
      )}
    </>
  );
}
