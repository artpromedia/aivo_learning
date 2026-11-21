import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/shell/Topbar";
import { MegaMenu } from "./MegaMenu";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { HeaderCtas } from "./HeaderCtas";
import { HeaderBar } from "./HeaderBar";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * Global marketing header — the approved reference bar.
 *
 * Wordmark at inline-start, the primary nav geometrically centred between two
 * equal flexible columns (HeaderBar), account actions at inline-end. Below
 * the reference breakpoint (or when a translation would make the columns
 * collide) the nav moves into the compact drawer; Start free stays visible and
 * Log in stays reachable inside the drawer.
 *
 * Server component: the shell, logo, and skip link render statically; only the
 * interactive islands (bar measurement, disclosures, drawer, CTAs) ship JS.
 *  - `role="banner"` comes free from <header> at the document level.
 *  - The skip link is the FIRST tab stop (WCAG 2.4.1) and is the same component
 *    the app shells use, so one Tab + Enter lands in #main on every surface.
 */
export async function SiteHeader() {
  const t = await getTranslations("marketing.nav");
  // Verified store links for the drawer's "Get the app" group — resolved
  // server-side (env is never read by the client drawer) and passed down as
  // serializable props; an empty list means the group is simply absent.
  const storeLinks = resolveAppStoreLinks();

  return (
    <header className="sticky top-0 z-40 border-b border-default bg-canvas text-ink">
      <SkipLink />
      <HeaderBar>
        <div data-header-start="" className="col-start-1 row-start-1 flex justify-self-start">
          <Link href="/" className="flex min-h-11 items-center" aria-label={t("home")}>
            <AivoLogo className="h-auto w-[78px] min-[386px]:w-[87px] min-[1100px]:w-[103px]" />
          </Link>
        </div>

        <MegaMenu />

        <div data-header-end="" className="col-start-2 row-start-1 flex items-center justify-self-end gap-[clamp(8px,1vw,20px)] min-[1100px]:col-start-3 min-[1100px]:group-data-[crowded=true]/bar:col-start-2">
          {/* Icon-only from xl (the trigger keeps its language-naming accessible name); the
              drawer and footer carry the same shared picker at every other width. */}
          <div className="hidden xl:block xl:group-data-[crowded=true]/bar:hidden">
            <LanguageSwitcher variant="light" compact />
          </div>
          <MobileNavDrawer storeLinks={storeLinks} />
          <HeaderCtas />
        </div>
      </HeaderBar>
    </header>
  );
}
