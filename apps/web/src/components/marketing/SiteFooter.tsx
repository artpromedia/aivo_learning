import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { NAV, FOOTER_EXTRA, FOOTER_LEGAL, SHOP_URL } from "./nav/nav-model";
import { ReopenConsentButton } from "./ConsentBanner";
import { appHostUrl } from "@/lib/marketing-links";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { MarketingFooterAppLinks } from "./app-download/MarketingFooterAppLinks";
import { appDownloadLabels } from "./app-download/labels";

/**
 * Global marketing footer.
 *
 * Built from the same NAV model as the header and drawer, so the three cannot
 * drift — the pre-redesign footer kept its own literal list and did drift
 * (it led the Platform column with the device, and buried the Trust Center).
 *
 * The assurance line deliberately does not print bare compliance acronyms —
 * an acronym row in a footer reads as a wall of completed certifications. It
 * links to the page that says exactly what is verified, contractual, and
 * underway.
 *
 * `text-footer-fg` is the darker of the two candidate neutrals: 12px text needs
 * 4.5:1 on this near-white surface and the marketing axe scan asserts it.
 */
export async function SiteFooter() {
  const t = await getTranslations("marketing.nav");
  const tf = await getTranslations("marketing.footer");
  const ta = await getTranslations("marketing.appDownload");
  const year = new Date().getFullYear();
  // Verified store listings (server-only env read, fail closed). When present
  // they add one more column — "Get the app" — so every public marketing page
  // exposes the app; when absent the grid simply has one column fewer.
  const storeLinks = resolveAppStoreLinks();
  const columns = storeLinks.length > 0 ? "xl:grid-cols-[1.4fr_repeat(7,1fr)]" : "xl:grid-cols-[1.4fr_repeat(6,1fr)]";

  return (
    <footer className="border-t border-subtle bg-footer">
      {/* xl pins brand + link groups to ONE row inside the 1200px container —
          auto-fit alone wraps "More" onto a second line; min() keeps 320px clean. */}
      <div className={`mx-auto grid max-w-marketing-home grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-x-5 gap-y-7 px-6 pb-5 pt-12 ${columns}`}>
        <div className="min-w-0">
          <Image src="/assets/aivo-logo-purple.png" alt="Aivo Learning" width={104} height={26} className="h-[26px] w-auto" />
          <p className="mt-3 max-w-[240px] font-body text-[13px] leading-relaxed text-muted">{tf("tagline")}</p>
        </div>

        {NAV.map((group) => (
          <div key={group.id}>
            <h2 className="mb-1 font-body text-xs font-extrabold text-ink">{t(`groups.${group.key}`)}</h2>
            <ul className="flex flex-col">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="inline-flex min-h-11 min-w-11 items-center font-body text-[13px] text-muted transition hover:text-primary">
                    {t(`items.${item.key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <h2 className="mb-1 font-body text-xs font-extrabold text-ink">{tf("more")}</h2>
          <ul className="flex flex-col">
            {FOOTER_EXTRA.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="inline-flex min-h-11 min-w-11 items-center font-body text-[13px] text-muted transition hover:text-primary">
                  {t(`items.${item.key}`)}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={appHostUrl("/signin")}
                className="inline-flex min-h-11 min-w-11 items-center font-body text-[13px] text-muted transition hover:text-primary"
              >
                {t("items.logIn")}
              </a>
            </li>
            <li>
              <a
                href="https://help.aivolearning.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 min-w-11 items-center font-body text-[13px] text-muted transition hover:text-primary"
              >
                {t("items.helpCenter")}
              </a>
            </li>
            <li>
              <a
                href={SHOP_URL}
                className="inline-flex min-h-11 min-w-11 items-center font-body text-[13px] text-muted transition hover:text-primary"
              >
                {t("items.shop")}
              </a>
            </li>
          </ul>
        </div>

        <MarketingFooterAppLinks links={storeLinks} heading={ta("footerHeading")} labels={appDownloadLabels(ta)} />
      </div>

      <div className="border-t border-subtle">
        {/* The persistent language control for widths where the header cannot carry one
            (below xl the header shows the drawer or nothing) — and a conventional footer
            affordance everywhere else. Same shared picker, same contract-driven rows. */}
        <div className="mx-auto flex max-w-marketing-home justify-end px-6 pt-4 xl:hidden">
          <LanguageSwitcher variant="light" />
        </div>
        <div className="mx-auto flex max-w-marketing-home flex-wrap items-center justify-between gap-2 px-6 py-4">
          <span className="font-body text-xs text-footer-fg">
            {tf("rights", { year })} · {tf("assurance")}{" "}
            <Link href="/trust" className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary hover:underline">
              {tf("assuranceLink")}
            </Link>
          </span>
          <span className="flex flex-wrap items-center gap-3">
            {FOOTER_LEGAL.map((item) => (
              <Link key={item.href} href={item.href} className="inline-flex min-h-11 min-w-11 items-center font-body text-xs text-footer-fg hover:text-primary">
                {t(`items.${item.key}`)}
              </Link>
            ))}
            <ReopenConsentButton label={tf("cookiePreferences")} />
          </span>
        </div>
      </div>
    </footer>
  );
}
