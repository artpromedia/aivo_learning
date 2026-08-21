import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { SkipLink } from "@/components/shell/Topbar";
import { appHostUrl } from "@/lib/marketing-links";

const FOOTER: Record<string, { key: string; href: string }[]> = {
  platform: [
    // "AIVO Pad" leads the Platform column while the launch waitlist is live.
    { key: "aivoPad", href: "/aivo-pad" },
    { key: "features", href: "/features" },
    { key: "focus", href: "/focus" },
    { key: "pricing", href: "/pricing" },
    { key: "aiTutors", href: "/tutors" },
    { key: "brainClone", href: "/virtual-brain" },
    { key: "functioningLevels", href: "/functioning-levels" },
  ],
  solutions: [
    { key: "forFamilies", href: "/for-families" },
    { key: "forSchools", href: "/for-schools" },
    { key: "forDistricts", href: "/for-districts" },
    { key: "specialEd", href: "/for-special-education" },
    { key: "iepIntegration", href: "/for-iep-integration" },
  ],
  company: [
    { key: "about", href: "/about" },
    { key: "blog", href: "/blog" },
    { key: "careers", href: "/careers" },
    { key: "contact", href: "/contact" },
    { key: "helpCenter", href: "https://help.aivolearning.com" },
  ],
  legal: [
    { key: "privacy", href: "/privacy" },
    { key: "terms", href: "/terms" },
    { key: "cookie", href: "/cookie" },
    { key: "coppa", href: "/coppa" },
    { key: "ferpa", href: "/ferpa" },
    { key: "deleteAccount", href: "/delete-account" },
    { key: "accessibility", href: "/accessibility" },
    { key: "security", href: "/security" },
    { key: "trust", href: "/trust" },
  ],
};

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("marketing");
  const tl = await getTranslations("marketing.footer.links");

  return (
    <div className="min-h-screen bg-white text-[#1C1733]">
      {/* Same skip link as the app shells (WCAG 2.4.1): one Tab, one Enter,
          past the sticky header straight into the page content. Asserted by
          e2e/tests/ui/a11y-marketing.spec.ts. */}
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-[#ECE7F6] bg-white/85 backdrop-blur">
        <div className="relative mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-6">
          <Link href="/" className="shrink-0"><img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-8 w-auto" /></Link>
          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-6 md:flex">
            <Link href="/how-it-works" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("nav.howItWorks")}</Link>
            <Link href="/tutors" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("nav.tutors")}</Link>
            <Link href="/aivo-pad" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#5B5470] hover:text-primary">
              {t("nav.aivoPad")}
              <span className="rounded-pill bg-primary/10 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-primary">{t("nav.newBadge")}</span>
            </Link>
            <Link href="/for-families" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("nav.families")}</Link>
            <Link href="/for-schools" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("nav.schools")}</Link>
            <Link href="/pricing" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("nav.pricing")}</Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher variant="ghost" />
            {/* Auth lives on the app host only (contract 02/D3): absolute
                links, not relative paths that would 308 through middleware. */}
            <Link href={appHostUrl("/signin")} className="hidden text-sm font-bold text-[#5B5470] hover:text-primary sm:inline">{t("nav.login")}</Link>
            <Link href={appHostUrl("/signup")} className="rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("nav.getStarted")}</Link>
          </div>
        </div>
      </header>

      <main id="main">{children}</main>

      <footer className="border-t border-[#ECE7F6] bg-[#FBFAFE]">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1.2fr]">
          <div>
            <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-8 w-auto" />
            <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-[#5B5470]">{t("footer.tagline")}</p>
          </div>
          {(["platform", "solutions", "company", "legal"] as const).map((col) => (
            <div key={col}>
              <div className="mb-3 text-[13px] font-extrabold text-[#1C1733]">{t(`footer.${col}`)}</div>
              <ul className="flex flex-col gap-2">
                {FOOTER[col].map((l) => (
                  <li key={l.key + l.href}>
                    {/* External links (e.g. help.aivolearning.com) open in a new tab with rel="noopener".
                        Internal links stay as next/link for client-side routing. */}
                    {/^https?:\/\//.test(l.href) ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-[13px] text-[#5B5470] hover:text-primary">{tl(l.key)}</a>
                    ) : (
                      <Link href={l.href} className="text-[13px] text-[#5B5470] hover:text-primary">{tl(l.key)}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-[#ECE7F6]">
          {/* #6B6383 (not the lighter #8A82A0): 12px text needs WCAG AA 4.5:1 on
              this near-white footer — asserted by the marketing axe scan. */}
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-6 py-5 text-[12px] text-[#6B6383]">
            {/* Bare compliance acronyms read as certifications, so the footer routes to the
                page that says exactly what is verified, contractual, and still underway. */}
            <span>
              {t("footer.rights")} · {t("footer.assurance")}{" "}
              <Link href="/trust" className="font-semibold text-primary hover:underline">{t("footer.assuranceLink")}</Link>
            </span>
            <span>{t("footer.builtWith")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
