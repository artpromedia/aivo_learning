import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/shell/Topbar";
import { MegaMenu } from "./MegaMenu";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { HeaderCtas } from "./HeaderCtas";
import { flag } from "@/lib/marketing/flags";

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
  const arPublished = flag("locale.ar.published");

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

        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          {arPublished ? (
            <Link
              href="/ar"
              lang="ar"
              className="rounded-pill border border-default bg-card px-2.5 py-1.5 font-body text-xs font-extrabold text-muted-strong transition hover:text-primary"
            >
              AR
            </Link>
          ) : null}
          <HeaderCtas />
          <MobileNavDrawer arPublished={arPublished} />
        </div>
      </div>
    </header>
  );
}
