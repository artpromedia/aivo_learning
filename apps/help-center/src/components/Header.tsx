import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowUpRight } from "lucide-react";
import { SearchBox } from "./SearchBox";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";
import { MobileNav } from "./MobileNav";
import { MAIN_SITE_URL, SIGNIN_URL } from "@/lib/site";

/** Help-specific top navigation. Logo, link back to AIVO, primary nav, persistent
 *  search, language, sign-in, and Contact Support — responsive + accessible. */
export async function Header() {
  const t = await getTranslations("help.nav");

  const NAV = [
    { label: t("home"), href: "/" },
    { label: t("aiTutors"), href: "/ai-tutors" },
    { label: t("families"), href: "/families-care-teams" },
    { label: t("educators"), href: "/teachers" },
    { label: t("schools"), href: "/schools-districts" },
    { label: t("billing"), href: "/billing-plans" },
  ];

  const mobileItems = [
    ...NAV,
    { label: t("mainSite"), href: MAIN_SITE_URL, external: true },
    { label: t("status"), href: "/status" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#ECE7F6] bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center gap-4 px-5 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={t("homeAria")}>
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-8 w-auto" />
          <span className="hidden text-[15px] font-bold text-[#5B5470] sm:inline">{t("helpCenter")}</span>
        </Link>

        <nav aria-label={t("primaryAria")} className="hidden items-center gap-5 lg:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="text-sm font-bold text-[#5B5470] hover:text-primary">{item.label}</Link>
          ))}
        </nav>

        <div className="ms-auto hidden min-w-0 max-w-[260px] flex-1 md:block">
          <SearchBox size="sm" />
        </div>

        <div className="flex items-center gap-2 sm:gap-3 md:ms-0 ms-auto">
          <a href={MAIN_SITE_URL} className="hidden items-center gap-0.5 text-sm font-bold text-[#5B5470] hover:text-primary xl:inline-flex">
            {t("mainSite")} <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
          <div className="hidden sm:block"><LanguageSwitcher variant="ghost" /></div>
          <a href={SIGNIN_URL} className="hidden text-sm font-bold text-[#5B5470] hover:text-primary lg:inline">{t("signIn")}</a>
          <Link href="/contact" className="hidden rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:inline-block">
            {t("contact")}
          </Link>
          <MobileNav items={mobileItems} signInLabel={t("signIn")} signInHref={SIGNIN_URL} contactLabel={t("contact")} />
        </div>
      </div>
    </header>
  );
}
