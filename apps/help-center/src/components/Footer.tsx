import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";
import { FEATURED_CATEGORIES } from "@/content/categories";
import { MAIN_SITE_URL, STATUS_URL, SUPPORT_EMAIL } from "@/lib/site";

/** Help footer. Every link is real and tested (footer-link integrity test). */
export async function Footer() {
  const t = await getTranslations("help.footer");
  const tn = await getTranslations("help.nav");
  const year = 2026;

  const help = [
    { label: t("links.helpHome"), href: "/" },
    { label: t("links.contact"), href: "/contact" },
    { label: t("links.status"), href: STATUS_URL, external: STATUS_URL.startsWith("http") },
    { label: t("links.accessibility"), href: "/accessibility" },
  ];
  const product = [
    { label: t("links.features"), href: `${MAIN_SITE_URL}/features`, external: true },
    { label: t("links.pricing"), href: `${MAIN_SITE_URL}/pricing`, external: true },
    { label: t("links.tutors"), href: `${MAIN_SITE_URL}/tutors`, external: true },
    { label: t("links.forFamilies"), href: `${MAIN_SITE_URL}/families`, external: true },
    { label: t("links.forSchools"), href: `${MAIN_SITE_URL}/institutions`, external: true },
  ];
  const legal = [
    { label: t("links.privacy"), href: `${MAIN_SITE_URL}/legal/privacy`, external: true },
    { label: t("links.terms"), href: `${MAIN_SITE_URL}/legal/terms`, external: true },
    { label: t("links.security"), href: `${MAIN_SITE_URL}/trust/security`, external: true },
    { label: t("links.trust"), href: `${MAIN_SITE_URL}/trust`, external: true },
    { label: t("links.compliance"), href: "/privacy-data", external: false },
    { label: t("links.coppa"), href: `${MAIN_SITE_URL}/legal/coppa`, external: true },
    { label: t("links.ferpa"), href: `${MAIN_SITE_URL}/legal/ferpa`, external: true },
    { label: t("links.accessibility"), href: `${MAIN_SITE_URL}/trust/accessibility`, external: true },
  ];
  const categories = FEATURED_CATEGORIES.map((c) => ({ label: c.shortTitle ?? c.title, href: `/${c.slug}` }));

  const Col = ({ title, links }: { title: string; links: { label: string; href: string; external?: boolean }[] }) => (
    <div>
      <div className="mb-3 text-sm font-extrabold text-ink">{title}</div>
      <ul className="flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.label + l.href}>
            {l.external ? (
              <a href={l.href} className="text-sm text-muted hover:text-primary">{l.label}</a>
            ) : (
              <Link href={l.href} className="text-sm text-muted hover:text-primary">{l.label}</Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <footer className="border-t border-default bg-surface">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div>
          <a href={MAIN_SITE_URL}><img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={tn("logoAlt")} /></a>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{t("tagline")}</p>
          <p className="mt-3 text-sm text-muted">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-primary hover:underline">{SUPPORT_EMAIL}</a>
          </p>
        </div>
        <Col title={t("cols.help")} links={help} />
        <Col title={t("cols.categories")} links={categories} />
        <Col title={t("cols.product")} links={product} />
        <Col title={t("cols.legal")} links={legal} />
      </div>
      <div className="border-t border-default">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-5 text-xs text-muted">
          <span>© {year} {t("rights")}</span>
          <LanguageSwitcher />
        </div>
      </div>
    </footer>
  );
}
