import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/shell/Topbar";
import { MegaMenu } from "./MegaMenu";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { HeaderCtas } from "./HeaderCtas";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { AivoLogo } from "@/components/brand/AivoLogo";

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
    <header data-aivo-masthead="marketing" className="sticky top-0 z-40 border-b border-default bg-canvas">
      <SkipLink />
      <div
        data-aivo-nav-row
        className={`relative mx-auto grid max-w-[1460px] grid-cols-[1fr_auto] items-center gap-3 px-[clamp(12px,1.5vw,26px)] min-[1101px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] ${
          compact ? "min-h-[64px]" : "min-h-[64px] min-[1101px]:min-h-[76px]"
        }`}
      >
        <Link href="/" className="flex min-h-11 items-center justify-self-start" aria-label={t("home")}>
          <AivoLogo className={compact ? "h-[34px] w-auto" : "h-[34px] w-auto min-[1101px]:h-[40px]"} />
        </Link>

        <MegaMenu />
        <div className="flex items-center justify-self-end gap-2.5 sm:gap-4">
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
