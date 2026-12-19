import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { dirForLocale } from "@/i18n/config";
import { LegalDocumentPage } from "./LegalDocumentPage";
import styles from "./TrustStatement.module.css";

const namespaces = {
  evidence: "trustEvidence", security: "trustSecurity", accessibility: "trustAccessibility",
} as const;

type Section = {
  title: string;
  body?: string;
  items?: { title: string; body: string; chip?: string }[];
};

export async function TrustStatement({ page, children }: {
  page: keyof typeof namespaces;
  children: ReactNode;
}) {
  const ns = namespaces[page];
  const [locale, t, common, cta] = await Promise.all([
    getLocale(), getTranslations("marketing.gtm." + ns),
    getTranslations("marketing.common"), getTranslations("marketing.cta"),
  ]);
  const sections = t.raw("sections") as Section[];
  const actions = (
    <div className={styles.actions}>
      <Link href="/institutions/discovery" className={styles.primary}>{cta("bookDiscoveryCall")}</Link>
      <Link href="/trust">{cta("visitTrustCenter")}</Link>
    </div>
  );
  return (
    <div className={styles.page} lang={locale} dir={dirForLocale(locale)}>
      <GtmStructuredData ns={ns} path={"/trust/" + page} />
      <header className={styles.card}>
        <nav aria-label="Breadcrumb" className={styles.path}>
          <Link href="/">{common("home")}</Link>
          <ChevronRight aria-hidden size={17} />
          <span aria-current="page">{t("breadcrumb")}</span>
        </nav>
        <strong>{t("hero.eyebrow")}</strong>
        <h1>{t("hero.title")}</h1>
        <p>{t("hero.lede")}</p>
        {actions}
        {t.has("hero.note") && <p>{t("hero.note")}</p>}
      </header>
      <div className={styles.rows}>{children}</div>
      {page !== "evidence" && (
        <div id="statement" className={styles.statement}>
          <LegalDocumentPage pageKey={page} embedded appearance="public" />
        </div>
      )}
      {sections.map(({ title, body, items }, i) => (
        <section key={title} className={styles.card} id={`section-${i + 1}`}>
          <h2>{title}</h2>
          {body && <p>{body}</p>}
          {items && (
            <div className={styles.items}>
              {items.map(item => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  {item.chip && <span>{item.chip}</span>}
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
      <section className={styles.card}>
        <h2>{t("close.title")}</h2>
        <p>{t("close.body")}</p>
        {actions}
      </section>
    </div>
  );
}
