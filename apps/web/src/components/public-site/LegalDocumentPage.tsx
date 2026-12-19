import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { LegalDocumentPage as Original } from "@/components/marketing/inner/LegalDocumentPage";
import { LEGAL_PATHS } from "@/components/marketing/legal-metadata";
import { LEGAL_PUBLICATION, type LegalKey } from "@/content/legal/publication";
import { parseLegalMarkdown } from "@/lib/legal-markdown";
import { findLegalContentViolations } from "@/lib/legal-publication-guard";
import styles from "./LegalDocumentPage.module.css";

const eyebrow: Record<LegalKey, string> = {
  privacy: "Privacy",
  terms: "Legal",
  cookie: "Privacy",
  coppa: "Compliance",
  ferpa: "Compliance",
  accessibility: "Accessibility",
  security: "Security",
  trust: "Trust Center",
  "delete-account": "Privacy",
};

const related = [
  ["privacy", "Privacy Policy"],
  ["terms", "Terms of Service"],
  ["cookie", "Cookie Policy"],
  ["coppa", "COPPA (Children)"],
  ["ferpa", "FERPA (Students)"],
  ["security", "Security"],
  ["accessibility", "Accessibility"],
  ["trust", "Trust Center"],
] as const;

// The shared parser owns the policy text, links, heading IDs and table semantics.
// Remove only its presentational classes, including on nested inline elements.
function documentContent(nodes: ReactNode): ReactNode {
  return Children.map(nodes, node => {
    if (!isValidElement<{ className?: string; children?: ReactNode }>(node)) return node;
    const props = node.props.className ? { className: undefined } : {};
    return cloneElement(node, props, documentContent(node.props.children));
  });
}

type Props = {
  pageKey: LegalKey;
  embedded?: boolean;
  appearance?: "public";
  intro?: ReactNode;
  afterVersion?: ReactNode;
};

export async function LegalDocumentPage({ pageKey, embedded = false, appearance, intro, afterVersion }: Props) {
  if (appearance !== "public") return Original({ pageKey, embedded });

  const Title = embedded ? "h2" : "h1";
  const publication = LEGAL_PUBLICATION[pageKey];
  const tm = await getTranslations("marketing");
  const meta = await getTranslations("legalX.meta");

  function breadcrumb(label: string) {
    return (
      <nav aria-label="Breadcrumb" className={styles.links}>
        <Link href="/">{tm("common.home")}</Link>
        <ChevronRight size={16} aria-hidden />
        <span aria-current="page" lang="en" dir="ltr">{label}</span>
      </nav>
    );
  }

  async function unavailable(reason: string) {
    const t = await getTranslations("legalX.unavailable");
    return (
      <section className={styles.reader}>
        <div className={styles.card}>
          {breadcrumb(t("title"))}
          <strong lang="en" dir="ltr">{eyebrow[pageKey]}</strong>
          <Title className={styles.title}>{t("title")}</Title>
          <p>{t("body", { email: "compliance@aivolearning.com" })}</p>
          <div className={styles.links}>
            <a className={styles.action} href={LEGAL_PATHS[pageKey]}>{t("tryAgain")}</a>
            <a href="mailto:compliance@aivolearning.com">{t("emailUs")}</a>
          </div>
          {process.env.NODE_ENV !== "production" && (
            <p lang="en" dir="ltr" data-legal-withheld-reason={reason}>
              Unavailable ({reason}). This diagnostic line renders in development builds only.
            </p>
          )}
        </div>
      </section>
    );
  }

  if (publication.status !== "published") return unavailable("publication status is draft");
  const md = await fs.readFile(path.join(process.cwd(), "src/content/legal", `${pageKey}.md`), "utf8");
  const violations = findLegalContentViolations(md);
  if (violations.length) {
    console.error(`[legal] withheld ${pageKey}.md: ${violations.join("; ")}`);
    return unavailable(violations.join("; "));
  }

  const { title, meta: description, toc, body } = parseLegalMarkdown(md, {
    tableRegionLabel: meta("tableRegionLabel"),
  });
  const { version, lastUpdated, changeSummary, claimIds } = publication;
  return (
    <div className={styles.reader}>
      <div className={styles.print} lang="en" dir="ltr">
        <strong>{title}</strong>
        <span>v{version} · {lastUpdated} · aivolearning.com{LEGAL_PATHS[pageKey]}</span>
      </div>
      <header className={styles.card}>
        {breadcrumb(title)}
        {intro ?? (
          <div lang="en" dir="ltr">
            <strong>{eyebrow[pageKey]}</strong>
            <Title className={styles.title}>{title}</Title>
            <p>{description}</p>
          </div>
        )}
        <div className={styles.links}>
          <span>{meta("version", { version })}</span>
          <span>{meta("effective", { date: lastUpdated })}</span>
          {changeSummary.length > 0 && <a href="#changes">{meta("whatChanged")}</a>}
        </div>
        {afterVersion}
        {toc.length > 0 && (
          <details className={styles.index}>
            <summary>{meta("onThisPage")}</summary>
            <nav aria-label={meta("onThisPage")}>
              {toc.map(({ id, label }) => <a key={id} href={`#${id}`} lang="en" dir="ltr">{label}</a>)}
            </nav>
          </details>
        )}
      </header>

      <div className={styles.card}>
        <Link className={styles.back} href="/"><ArrowLeft size={18} aria-hidden />{tm("back")}</Link>
        {changeSummary.length > 0 && (
          <div className={styles.changes} id="changes">
            <strong>{meta("changesTitle", { version, date: lastUpdated })}</strong>
            <ul lang="en" dir="ltr">{changeSummary.map(line => <li key={line}>{line}</li>)}</ul>
            <a href="mailto:legal@aivolearning.com?subject=Prior%20policy%20versions">{meta("allVersions")}</a>
          </div>
        )}
        <article
          lang="en"
          dir="ltr"
          data-claim-ids={process.env.NODE_ENV !== "production" && claimIds.length ? claimIds.join(" ") : undefined}
        >
          {documentContent(body)}
        </article>
        <footer className={styles.footer}>
          <p>
            {tm.rich("common.legalTransparency", {
              legal: children => <a href="mailto:legal@aivolearning.com">{children}</a>,
              privacy: children => <a href="mailto:privacy@aivolearning.com">{children}</a>,
            })}
          </p>
          <strong>{tm("common.related")}</strong>
          <nav className={styles.links} aria-label={tm("common.related")}>
            {related.filter(([key]) => key !== pageKey).map(([key, label]) => (
              <Link key={key} href={LEGAL_PATHS[key]} lang="en" dir="ltr">{label}</Link>
            ))}
          </nav>
        </footer>
      </div>
    </div>
  );
}
