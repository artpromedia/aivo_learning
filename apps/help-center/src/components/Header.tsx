import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HeaderTools } from "./HeaderTools";
import { MobileNav } from "./MobileNav";
import { MAIN_SITE_URL, SIGNIN_URL } from "@/lib/site";

export async function Header() {
  const t = await getTranslations("help.nav");
  const localNav = [
    { label: t("home"), href: "/" },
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
    <header className="sticky top-0 z-[60] border-b border-default bg-canvas">
      <div className="help-container grid min-h-20 grid-cols-[1fr_auto] items-center gap-3 min-[1100px]:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 flex-col items-start gap-1 min-[390px]:flex-row min-[390px]:items-center min-[390px]:gap-2">
          <a href={MAIN_SITE_URL} className="shrink-0">
            <img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={t("logoAlt")} className="h-auto w-[88px] min-[834px]:w-[104px]" />
          </a>
          <Link href="/" className="text-xs font-semibold leading-tight text-ink min-[390px]:border-s min-[390px]:border-default min-[390px]:ps-2 min-[834px]:hidden">{t("helpCenter")}</Link>
        </div>
        <nav aria-label={t("primaryAria")} className="hidden items-center gap-6 min-[1100px]:flex">
          {marketingNav.map(item => <a key={item.href} href={item.href} className="inline-flex min-h-11 items-center text-sm font-[650] text-ink-2 underline-offset-[5px] hover:text-action hover:underline aria-[current=page]:underline aria-[current=page]:decoration-action">{item.label}</a>)}
        </nav>
        <div className="flex shrink-0 items-center justify-end gap-2 min-[1100px]:gap-5">
          <a href={SIGNIN_URL} className="hidden min-h-11 items-center text-sm font-semibold text-ink min-[1100px]:inline-flex">{t("logIn")}</a>
          <a href={signupHref} className="inline-flex min-h-12 items-center rounded-pill bg-action px-4 text-sm font-bold text-action-fg hover:bg-action-hover min-[1100px]:px-6">{t("startFree")}</a>
          <MobileNav items={[...marketingNav, ...localNav]} signInLabel={t("logIn")} signInHref={SIGNIN_URL} contactLabel={t("contact")} startFreeLabel={t("startFree")} startFreeHref={signupHref} />
        </div>
      </div>
      <HeaderTools label={t("helpCenter")}>
          <nav aria-label={t("mobileNavAria")} className="hidden items-center gap-4 xl:flex">
            {localNav.map(item => <Link key={item.href} href={item.href} className="text-sm font-[650] text-muted underline-offset-[5px] hover:text-action hover:underline aria-[current=page]:underline aria-[current=page]:decoration-action">{item.label}</Link>)}
          </nav>
      </HeaderTools>
    </header>
  );
}
