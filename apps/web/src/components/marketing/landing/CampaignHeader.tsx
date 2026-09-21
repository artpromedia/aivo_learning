import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/shell/Topbar";
import { CampaignCta } from "./CampaignCta";

/**
 * Campaign top bar. Deliberately not SiteHeader: an ad destination carries no
 * mega menu, drawer or language switcher — the logo, three text links back
 * into the site and the one campaign CTA. The skip link stays the first tab
 * stop, as on every other surface.
 */
const LINK =
  "hit-target hidden items-center px-2 font-body text-[12.5px] font-semibold transition hover:text-primary motion-reduce:transition-none sm:inline-flex";

export async function CampaignHeader() {
  const t = await getTranslations("marketing.nav");
  const tc = await getTranslations("marketing.cta");

  return (
    <header role="banner" className="border-b border-subtle bg-card">
      <SkipLink />
      <div className="mx-auto flex h-14 max-w-marketing-page items-center gap-4 px-6 sm:px-10">
        <Link href="/" className="flex min-h-11 shrink-0 items-center" aria-label={t("home")}>
          <Image src="/assets/aivo-logo-purple.png" alt="Aivo Learning" width={104} height={26} priority className="h-[26px] w-auto" />
        </Link>
        <nav aria-label={t("primaryLabel")} className="ms-auto flex items-center gap-1 sm:gap-3">
          <Link href="/families/get-started" className={`${LINK} text-ink`}>
            {t("families")}
          </Link>
          <Link href="/institutions/schools-districts" className={`${LINK} text-muted`}>
            {t("schools")}
          </Link>
          <Link href="/families/pricing" className={`${LINK} text-ink`}>
            {t("pricing")}
          </Link>
          <CampaignCta from="start_topbar" size="header">
            {tc("startFree")}
          </CampaignCta>
        </nav>
      </div>
    </header>
  );
}
