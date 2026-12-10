import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HeaderTools } from "./HeaderTools";
import { MobileNav } from "./MobileNav";
import { MAIN_SITE_URL, SIGNIN_URL } from "@/lib/site";

export async function Header() {
  const t = await getTranslations("help.nav");
  const d = await getTranslations("help.discover");
  const localNav = [
    { label: t("home"), href: "/" },
    { label: t("contact"), href: "/contact" },
    { label: t("status"), href: "/status" },
    { label: d("privacy"), href: "/privacy" },
    { label: d("safety"), href: "/safety" },
  ];
  const topics = [
    { label: t("aiTutors"), href: "/ai-tutors" },
    { label: t("families"), href: "/families-care-teams" },
    { label: t("educators"), href: "/teachers" },
    { label: t("schools"), href: "/schools-districts" },
    { label: t("billing"), href: "/billing-plans" },
  ];
  const marketingNav = [
    { label: t("families"), href: `${MAIN_SITE_URL}/families`, external: true },
    { label: t("schools"), href: `${MAIN_SITE_URL}/institutions`, external: true },
    { label: t("pricing"), href: `${MAIN_SITE_URL}/pricing`, external: true },
    { label: t("trust"), href: `${MAIN_SITE_URL}/trust`, external: true },
  ];
  const signupHref = `${MAIN_SITE_URL}/signup`;

  return (
    <header data-aivo-masthead="help" className="sticky top-0 z-[60] border-b border-default bg-canvas">
      <div data-aivo-nav-row className="mx-auto flex min-h-[68px] max-w-[1200px] items-center gap-2 px-4 sm:px-6 min-[834px]:gap-4">
        <a href={MAIN_SITE_URL} className="shrink-0">
          <img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={t("logoAlt")} className="h-auto w-[88px] min-[834px]:w-[104px]" />
        </a>
        <Link href="/" className="border-s border-default ps-2 text-xs font-semibold text-ink min-[834px]:hidden">{t("helpCenter")}</Link>
        <nav aria-label={t("primaryAria")} className="ms-auto hidden items-center gap-6 min-[1101px]:flex">
          {marketingNav.map(item => <a key={item.href} href={item.href} className="inline-flex min-h-11 items-center text-sm font-medium text-ink-2 hover:text-action">{item.label}</a>)}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-1 min-[834px]:gap-3 lg:ms-4">
          <a href={SIGNIN_URL} className="hidden min-h-11 items-center text-sm font-semibold text-ink-2 min-[834px]:inline-flex">{t("logIn")}</a>
          <a href={signupHref} className="inline-flex min-h-11 items-center rounded-pill bg-action px-3 text-sm font-semibold text-action-fg hover:bg-action-hover min-[834px]:px-4">{t("startFree")}</a>
          <MobileNav items={[...marketingNav, ...localNav.filter((item) => item.href !== "/contact"), ...topics]} signInLabel={t("logIn")} signInHref={SIGNIN_URL} contactLabel={t("contact")} startFreeLabel={t("startFree")} startFreeHref={signupHref} />
        </div>
      </div>
      <HeaderTools label={t("helpCenter")}>
          <nav aria-label={t("mobileNavAria")} className="hidden items-center gap-4 min-[1101px]:flex">
            {localNav.map(item => <Link key={item.href} href={item.href} className="text-sm text-muted hover:text-action">{item.label}</Link>)}
          </nav>
      </HeaderTools>
    </header>
  );
}
