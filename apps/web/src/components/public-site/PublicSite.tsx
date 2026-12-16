import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { dirForLocale, isValidLocale, localePath } from "@/i18n/config";
import { appHostUrl } from "@/lib/marketing-links";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { PUBLIC_BRAND_NAME } from "@/lib/marketing/public-site-reads";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { ReopenConsentButton } from "@/components/marketing/ConsentBanner";
import { MarketingFooterAppLinks } from "@/components/marketing/app-download/MarketingFooterAppLinks";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";
import { CampaignCta } from "@/components/marketing/landing/CampaignCta";
import { PublicNavigation } from "./PublicNavigation";
import messages from "./Home.messages.json";
import s from "./PublicSite.module.css";

export function homeCopy(locale: string) {
  return messages[isValidLocale(locale) ? locale : "en"];
}

export async function PublicSite({ children, campaign = false }: { children: ReactNode; campaign?: boolean }) {
  const [locale, nav, footer, common, apps] = await Promise.all([
    getLocale(), getTranslations("marketing.nav"), getTranslations("marketing.footer"),
    getTranslations("nav"), getTranslations("marketing.appDownload"),
  ]);
  const path = (href: string) => localePath(locale, href);
  const copy = homeCopy(locale);
  const links = [
    { href: path("/families"), label: nav("groups.families") },
    { href: path("/institutions/schools-districts"), label: nav("schools") },
    { href: path("/tutors"), label: copy.subjects },
    { href: path("/families/pricing"), label: nav("pricing") },
    { href: path("/trust"), label: nav("groups.trust") },
  ];
  const compact = campaign ? await Promise.all([
    getTranslations("marketing.cta"), getTranslations("marketing.start.footer"),
  ]) : null;

  return (
    <div className={s.site} lang={locale} dir={dirForLocale(locale)} data-public-site="">
      <header role="banner" className={s.header} data-aivo-masthead="marketing">
        <a className={s.skip} href="#main">{common("skipToContent")}</a>
        <Link href={path("/")} className={s.brand}>
          <Image src="/assets/aivo-logo-purple-sm.png" alt={PUBLIC_BRAND_NAME}
            width={115} height={46} unoptimized priority />
        </Link>
        {compact ? (
          <nav className={s.campaignLinks} aria-label={nav("primaryLabel")}>
            <Link href={path("/families/get-started")}>{nav("families")}</Link>
            <Link href={path("/institutions/schools-districts")}>{nav("schools")}</Link>
            <Link href={path("/families/pricing")}>{nav("pricing")}</Link>
          </nav>
        ) : <PublicNavigation links={links} label={nav("primaryLabel")}
          openLabel={nav("openMenu")} closeLabel={nav("closeMenu")} />}
        <div className={s.tools}>
          {!compact && <LanguageSwitcher variant="light" compact />}
          {compact ? <CampaignCta from="start_topbar" size="header">{compact[0]("startFree")}</CampaignCta> :
            <a href={appHostUrl("/signin")} className={s.signin}>{nav("items.logIn")}</a>}
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer role="contentinfo" className={s.footer}>
        {compact ? (
          <div>
            <span>{compact[1]("rights", { year: new Date().getFullYear() })} · {compact[1]("scope")}</span>
            <Link href={path("/trust")}>{compact[1]("trust")}</Link>
          </div>
        ) : (
          <>
            <div>
              <Link href={path("/tutors")}>{copy.subjects}</Link>
              <Link href={path("/tutors#examples")}>{copy.homework}</Link>
              <Link href={path("/institutions/special-education")}>{nav("items.specialEducation")}</Link>
              <Link href={path("/family-experiences")}>{nav("items.familyExperiences")}</Link>
              <Link href={path("/platform")}>{nav("groups.platform")}</Link>
              <Link href={path("/partners")}>{nav("groups.partners")}</Link>
              <Link href={path("/contact")}>{nav("items.contact")}</Link>
              <a href="https://shop.aivolearning.com/">{nav("items.shop")}</a>
              <a href="https://help.aivolearning.com/">{nav("items.helpCenter")}</a>
            </div>
            <MarketingFooterAppLinks links={resolveAppStoreLinks()} heading={apps("footerHeading")} labels={appDownloadLabels(apps)} />
            <div>
              <Link href={path("/trust")}>{nav("items.trustCenter")}</Link>
              <Link href={path("/trust/accessibility")}>{nav("items.accessibility")}</Link>
              <Link href={path("/trust/subprocessors")}>{copy.providers}</Link>
              <Link href={path("/legal")}>{footer("legal")}</Link>
              <Link href={path("/privacy")}>{nav("items.privacy")}</Link>
              <Link href={path("/terms")}>{nav("items.terms")}</Link>
              <Link href={path("/coppa")}>{nav("items.coppa")}</Link>
              <Link href={path("/ferpa")}>{nav("items.ferpa")}</Link>
              <ReopenConsentButton label={footer("cookiePreferences")} />
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
