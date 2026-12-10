import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { appHostUrl } from "@/lib/marketing-links";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { SiteHeader } from "@/components/marketing/nav/SiteHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { ReopenConsentButton } from "@/components/marketing/ConsentBanner";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { MobileNavAppLink } from "@/components/marketing/app-download/MobileNavAppLink";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";
import Navigation from "./Navigation";
import s from "./Shell.module.css";

export default async function Shell({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const signin = appHostUrl("/signin");
  // Server-only read of the verified store listings; empty when none is live.
  const stores = resolveAppStoreLinks();
  const ta = await getTranslations("marketing.appDownload");
  return (
    <div className={s.shell} data-gate3="">
      {locale === "en" ? (
        <header role="banner" data-aivo-masthead="marketing" className={s.header}>
          <a className={s.skip} href="#main">
            Skip to content
          </a>
          <div className={s.row} data-aivo-nav-row>
            <Link href="/" aria-label="Aivo Learning home">
              <Image
                className={s.logo}
                src="/gate3/logo.png"
                alt="Aivo Learning"
                width={103}
                height={42}
                priority
                unoptimized
              />
            </Link>
            <Navigation
              language={<LanguageSwitcher variant="light" compact />}
              signin={signin}
              apps={
                stores.length > 0 ? (
                  <MobileNavAppLink links={stores} heading={ta("drawerHeading")} labels={appDownloadLabels(ta)} />
                ) : undefined
              }
            />
            <div className={s.account}>
              <a href={signin}>Sign in</a>
              <Link data-cta="primary" href={appHostUrl("/signup")} className={s.cta}>
                Start free
              </Link>
            </div>
          </div>
        </header>
      ) : (
        <SiteHeader />
      )}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      {locale === "en" && (
        <div className={s.resources}>
          <Link href="/legal">Legal documents</Link>
          <Link href="/trust/subprocessors">Service providers</Link>
          <Link href="https://shop.aivolearning.com/">Shop</Link>
          <Link href="https://help.aivolearning.com/">Help Center</Link>
          <ReopenConsentButton label="Cookie choices" />
        </div>
      )}
      <SiteFooter />
    </div>
  );
}
