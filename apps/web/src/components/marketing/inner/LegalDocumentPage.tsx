import * as React from "react";
import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronRight, FileText } from "lucide-react";
import { LEGAL_PATHS } from "@/components/marketing/legal-metadata";
import { parseLegalMarkdown } from "@/lib/legal-markdown";
import { findLegalContentViolations } from "@/lib/legal-publication-guard";
import { LEGAL_PUBLICATION, type LegalKey } from "@/content/legal/publication";

export type { LegalKey } from "@/content/legal/publication";

const EYEBROW: Record<LegalKey, string> = {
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
const RELATED: { key: LegalKey; href: string; label: string }[] = [
  { key: "privacy", href: "/privacy", label: "Privacy Policy" },
  { key: "terms", href: "/terms", label: "Terms of Service" },
  { key: "cookie", href: "/cookie", label: "Cookie Policy" },
  { key: "coppa", href: "/coppa", label: "COPPA (Children)" },
  { key: "ferpa", href: "/ferpa", label: "FERPA (Students)" },
  { key: "security", href: "/security", label: "Security" },
  { key: "accessibility", href: "/accessibility", label: "Accessibility" },
  { key: "trust", href: "/trust", label: "Trust Center" },
];

const PRIVACY_QUESTIONS: { t: string; b: string; ref: string; href: string }[] = [
  { t: "q1t", b: "q1b", ref: "§5–7", href: "#5" },
  { t: "q2t", b: "q2b", ref: "§11", href: "#11" },
  { t: "q3t", b: "q3b", ref: "§12", href: "#12" },
  { t: "q4t", b: "q4b", ref: "§15–16", href: "#15" },
  { t: "q5t", b: "q5b", ref: "§3", href: "#3" },
  { t: "q6t", b: "q6b", ref: "§26", href: "#26" },
];

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";
const DOCUMENT_LINK_FOCUS =
  "[&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-action";

function Breadcrumb({ home, label }: { home: string; label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-strong">
      <Link href="/" className={`rounded-sm hover:text-ink ${FOCUS}`}>
        {home}
      </Link>
      <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
      <span aria-current="page" className="font-semibold text-ink">{label}</span>
    </nav>
  );
}

async function UnavailableDocument({ pageKey, reason, embedded }: { pageKey: LegalKey; reason: string; embedded: boolean }) {
  const Title = embedded ? "h2" : "h1";
  const t = await getTranslations("legalX.unavailable");
  const tc = await getTranslations("marketing.common");
  return (
    <>
      <section className="bg-canvas">
        <div className="mx-auto max-w-[1080px] px-6 py-10 lg:py-14">
          <Breadcrumb home={tc("home")} label={t("title")} />
          <p className="font-body text-sm font-bold text-action">{EYEBROW[pageKey]}</p>
          <Title className="mt-3 font-heading text-3xl font-bold leading-[1.07] tracking-[-0.052em] text-ink sm:text-5xl">{t("title")}</Title>
        </div>
      </section>
      <div className="mx-auto max-w-[800px] px-6 pb-16 pt-2">
        <div className="rounded-panel border border-default bg-card p-6 text-center sm:p-8">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-surface text-action" aria-hidden>
            <FileText className="size-6" />
          </span>
          <p className="mx-auto mt-3 max-w-[46ch] text-base leading-relaxed text-muted-strong">
            {t("body", { email: "compliance@aivolearning.com" })}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <a
              href={LEGAL_PATHS[pageKey]}
              className={`rounded-full bg-action px-5 py-2.5 text-sm font-bold text-action-fg hover:bg-action-hover ${FOCUS}`}
            >
              {t("tryAgain")}
            </a>
            <a
              href="mailto:compliance@aivolearning.com"
              className={`rounded-full border border-default bg-card px-5 py-2.5 text-sm font-bold text-ink hover:border-action hover:text-action ${FOCUS}`}
            >
              {t("emailUs")}
            </a>
          </div>
          {process.env.NODE_ENV !== "production" ? (
            <p className="mt-4 text-sm text-muted-strong" data-legal-withheld-reason={reason}>
              Unavailable ({reason}). This diagnostic line renders in development builds only.
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}

async function MetaChips({ pageKey }: { pageKey: LegalKey }) {
  const t = await getTranslations("legalX.meta");
  const record = LEGAL_PUBLICATION[pageKey];
  const chip =
    "rounded-full border border-default bg-surface px-3.5 py-1.5 text-xs font-semibold text-muted-strong";
  return (
    <div className="flex flex-wrap gap-2">
      <span className={chip}>{t("version", { version: record.version })}</span>
      <span className={chip}>{t("effective", { date: record.lastUpdated })}</span>
      {record.changeSummary.length > 0 ? (
        <a
          href="#changes"
          className={`rounded-full border border-default bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-action hover:text-action ${FOCUS}`}
        >
          {t("whatChanged")}
        </a>
      ) : null}
    </div>
  );
}

async function ChangeSummary({ pageKey }: { pageKey: LegalKey }) {
  const t = await getTranslations("legalX.meta");
  const record = LEGAL_PUBLICATION[pageKey];
  if (record.changeSummary.length === 0) return null;
  return (
    <div id="changes" className="mb-8 rounded-card border border-default bg-card p-5">
      <p className="font-body text-xs font-bold text-action">
        {t("changesTitle", { version: record.version, date: record.lastUpdated })}
      </p>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-muted-strong">
        {record.changeSummary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <a
        href="mailto:legal@aivolearning.com?subject=Prior%20policy%20versions"
        className={`mt-2 inline-block text-sm font-bold text-action hover:underline ${FOCUS}`}
      >
        {t("allVersions")}
      </a>
    </div>
  );
}

async function PrivacyLead() {
  const t = await getTranslations("legalX.privacy");
  return (
    <>
      <div className="mx-auto max-w-[1080px] px-6">
        <div className="rounded-panel border border-default bg-card p-6 sm:p-8">
          <p className="font-body text-sm font-bold text-action">{t("eyebrow")}</p>
          <h1 className="mt-3 max-w-[22ch] font-heading text-3xl font-bold leading-[1.07] tracking-[-0.052em] text-ink sm:text-5xl">
            {t("headline")}
          </h1>
          <p className="mt-3.5 max-w-[66ch] text-base leading-relaxed text-muted-strong">{t("lead")}</p>
          <div className="mt-4">
            <MetaChips pageKey="privacy" />
          </div>
        </div>
        <div className="mt-8 rounded-panel border border-default bg-surface p-5 sm:p-6">
          <p className="font-body text-xs font-bold text-action">{t("accessTitle")}</p>
          <p className="mt-2.5 max-w-[90ch] text-base leading-relaxed text-ink-2">{t("accessBody")}</p>
          <p className="mt-2.5 text-sm font-bold text-muted-strong">{t("accessNote")}</p>
        </div>
        <div className="mt-8">
          <p className="mb-3.5 font-heading text-xl font-bold tracking-[-0.03em] text-ink">{t("questionsTitle")}</p>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
            {PRIVACY_QUESTIONS.map((q) => (
              <a
                key={q.t}
                href={q.href}
                className={`block rounded-card border border-default bg-card p-4 transition hover:border-action hover:bg-surface motion-reduce:transition-none ${FOCUS}`}
              >
                <p className="text-sm font-bold text-ink">{t(q.t)}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-strong">
                  {t(q.b, { email: "compliance@aivolearning.com" })}{" "}
                  <span className="font-bold text-action">→ {q.ref}</span>
                </p>
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export async function LegalDocumentPage({ pageKey, embedded = false }: { pageKey: LegalKey; embedded?: boolean }) {
  const Title = embedded ? "h2" : "h1";
  const tm = await getTranslations("marketing");
  const tMeta = await getTranslations("legalX.meta");

  const publication = LEGAL_PUBLICATION[pageKey];
  if (publication.status !== "published") {
    return <UnavailableDocument embedded={embedded} pageKey={pageKey} reason="publication status is draft" />;
  }

  const md = await fs.readFile(path.join(process.cwd(), "src/content/legal", `${pageKey}.md`), "utf8");

  const violations = findLegalContentViolations(md);
  if (violations.length > 0) {
    console.error(`[legal] withheld ${pageKey}.md: ${violations.join("; ")}`);
    return <UnavailableDocument embedded={embedded} pageKey={pageKey} reason={violations.join("; ")} />;
  }

  const { title, meta, toc, body } = parseLegalMarkdown(md);
  const isPrivacy = pageKey === "privacy";
  const tc = await getTranslations("marketing.common");

  return (
    <>
      <div className="hidden border-b border-default pb-2 print:flex print:items-baseline print:justify-between print:gap-3">
        <span className="font-heading text-base font-semibold text-ink">{title}</span>
        <span className="text-xs font-bold text-muted-strong">
          v{publication.version} · {publication.lastUpdated} · aivolearning.com{LEGAL_PATHS[pageKey]}
        </span>
      </div>

      <section className="border-b border-default bg-canvas">
        <div className="mx-auto max-w-[1080px] px-6 py-10 lg:py-14">
          <Breadcrumb home={tc("home")} label={title} />
          {isPrivacy ? (
            <PrivacyLead />
          ) : (
            <>
              <p className="font-body text-sm font-bold text-action">{EYEBROW[pageKey]}</p>
              <Title className="mt-3 max-w-[720px] font-heading text-3xl font-bold leading-[1.07] tracking-[-0.052em] text-ink sm:text-5xl">{title}</Title>
              <p className="mt-3 max-w-[700px] text-base leading-relaxed text-muted-strong">{meta}</p>
              <div className="mt-5">
                <MetaChips pageKey={pageKey} />
              </div>
            </>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-[1180px] gap-8 px-6 pb-16 pt-8 lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 font-body text-xs font-bold text-action">{tMeta("onThisPage")}</p>
            <nav className={`flex max-h-[72vh] flex-col gap-1 overflow-y-auto border-s border-default ps-3 text-sm ${DOCUMENT_LINK_FOCUS}`}>
              {toc.map((s) => (
                <a key={s.id} href={`#${s.id}`} className={`rounded py-1 leading-snug text-ink transition hover:text-action motion-reduce:transition-none ${FOCUS}`}>
                  {s.label}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className={`min-w-0 max-w-[800px] ${DOCUMENT_LINK_FOCUS}`}>
          <Link href="/" className={`mb-6 inline-flex items-center gap-1.5 text-sm font-bold text-action hover:underline ${FOCUS}`}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden /> {tm("back")}
          </Link>

          <details className="mb-6 rounded-card border border-default bg-card p-4 lg:hidden">
            <summary className={`cursor-pointer text-sm font-bold text-ink ${FOCUS}`}>{tMeta("onThisPage")}</summary>
            <nav className={`mt-3 flex flex-col gap-1.5 text-sm ${DOCUMENT_LINK_FOCUS}`}>
              {toc.map((s) => (
                <a key={s.id} href={`#${s.id}`} className={`rounded py-1 text-ink hover:text-action ${FOCUS}`}>
                  {s.label}
                </a>
              ))}
            </nav>
          </details>

          <ChangeSummary pageKey={pageKey} />

          <article
            data-claim-ids={
              process.env.NODE_ENV !== "production" && publication.claimIds.length > 0
                ? publication.claimIds.join(" ")
                : undefined
            }
          >
            {body}
          </article>

          <div className="mt-10 flex items-start gap-3 rounded-panel border border-default bg-surface p-5 text-sm leading-relaxed text-muted-strong">
            <FileText className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
            <p>
              {tm.rich("common.legalTransparency", {
                legal: (c) => <a href="mailto:legal@aivolearning.com" className={`font-semibold text-action hover:underline ${FOCUS}`}>{c}</a>,
                privacy: (c) => <a href="mailto:privacy@aivolearning.com" className={`font-semibold text-action hover:underline ${FOCUS}`}>{c}</a>,
              })}
            </p>
          </div>

          <div className="mt-8">
            <p className="mb-3 font-body text-xs font-bold text-action">{tm("common.related")}</p>
            <div className="flex flex-wrap gap-2">
              {RELATED.filter((r) => r.key !== pageKey).map((r) => (
                <Link
                  key={r.key}
                  href={r.href}
                  className={`rounded-full border border-default bg-card px-4 py-2 text-sm font-bold text-ink transition hover:border-action hover:text-action motion-reduce:transition-none ${FOCUS}`}
                >
                  {r.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
