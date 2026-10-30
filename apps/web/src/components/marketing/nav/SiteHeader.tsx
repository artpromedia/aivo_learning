import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/shell/Topbar";
import { MegaMenu } from "./MegaMenu";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { HeaderCtas } from "./HeaderCtas";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { SHOP_URL } from "./nav-model";

/**
 * Global marketing header.
 *
 * Server component: the shell, logo, and skip link render statically; only the
 * three interactive islands (mega menu, drawer, audience-aware CTAs) ship JS.
 *
 * Structure notes:
 *  - `role="banner"` comes free from <header> at the document level.
 *  - The skip link is the FIRST tab stop (WCAG 2.4.1) and is the same component
 *    the app shells use, so one Tab + Enter lands in #main on every surface.
 *  - `compact` gives sub-pages the 64px header; the homepage uses 68px.
 *  - The mega-menu panel is positioned against this element, hence `relative`.
 */
export async function SiteHeader({ compact = false }: { compact?: boolean }) {
  const t = await getTranslations("marketing.nav");
  // Verified store links for the drawer's "Get the app" group — resolved
  // server-side (env is never read by the client drawer) and passed down as
  // serializable props; an empty list means the group is simply absent. The
  // desktop header deliberately carries no store badges (footer + homepage do).
  const storeLinks = resolveAppStoreLinks();

  return (
    <header className="sticky top-0 z-40 border-b border-subtle bg-header-surface backdrop-blur-lg">
      <SkipLink />
      <div
        className={`relative mx-auto flex max-w-marketing-home items-center gap-4 px-6 ${
          compact ? "h-header-h-compact" : "h-header-h"
        }`}
      >
        <Link href="/" className="flex min-h-11 shrink-0 items-center" aria-label={t("home")}>
          <Image
            src="/assets/aivo-logo-purple.png"
            alt="Aivo Learning"
            width={112}
            height={28}
            priority
            className={compact ? "h-[26px] w-auto" : "h-7 w-auto"}
          />
        </Link>

        <MegaMenu />
        <a
          href={SHOP_URL}
          className="hidden min-h-11 items-center rounded-lg px-2 py-2 font-body text-sm font-bold text-muted-strong transition duration-fast hover:text-primary lg:inline-flex"
        >
          {t("items.shop")}
        </a>

        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          {/* The shared, contract-driven switcher replaces the bespoke Arabic-only pill:
              every published locale, native names, no flags — same rows as every other
              surface. */}
          {/* From xl, icon-only (the trigger keeps its language-naming accessible name) so it fits
              beside the mega menu and CTAs in every locale (French is the longest). Below lg
              the drawer carries the same picker; from lg to xl the footer control does
              (the mission's rule: a footer control exactly where the header/drawer pair is
              not persistently discoverable). */}
          <div className="hidden xl:block">
            <LanguageSwitcher variant="light" compact />
          </div>
          <HeaderCtas />
          <MobileNavDrawer storeLinks={storeLinks} />
        </div>
      </div>
    </header>
  );
}
