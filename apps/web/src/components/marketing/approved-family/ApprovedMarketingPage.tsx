import * as React from "react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { AppDownloadSection } from "@/components/marketing/app-download/AppDownloadSection";
import { MarketingFooterAppLinks } from "@/components/marketing/app-download/MarketingFooterAppLinks";
import { MobileNavAppLink } from "@/components/marketing/app-download/MobileNavAppLink";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import ApprovedFamilySite, { type ApprovedFamilySiteProps } from "./ApprovedFamilySite";

export default async function ApprovedMarketingPage(props: ApprovedFamilySiteProps) {
  const links = resolveAppStoreLinks();
  const t = links.length ? await getTranslations("marketing.appDownload") : null;
  const labels = t ? appDownloadLabels(t) : null;
  return (
    <ApprovedFamilySite
      {...props}
      languagePicker={<LanguageSwitcher compact="belowLg" />}
      mobileAppLinks={t && labels ? <MobileNavAppLink links={links} heading={t("drawerHeading")} labels={labels} /> : null}
      footerAppLinks={t && labels ? <MarketingFooterAppLinks links={links} heading={t("footerHeading")} labels={labels} /> : null}
      homepageAppDownload={t && labels ? <AppDownloadSection links={links} prompt={t("prompt")} labels={labels} /> : null}
    />
  );
}
