import * as React from "react";
const LEGAL_DOCS = import.meta.glob<string>("/src/content/legal/*.md", { query: "?raw", import: "default" });
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "./PageHero";
import { LEGAL_PATHS } from "./legal-metadata";
import { parseLegalMarkdown } from "@/lib/legal-markdown";
import { findLegalContentViolations } from "@/lib/legal-publication-guard";
import {
  LEGAL_PUBLICATION,
  type LegalKey,
} from "@/content/legal/publication";

export type { LegalKey } from "@/content/legal/publication";

/** Eyebrow category for each legal page. */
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

/** The privacy page's up-front question cards: translated copy + the binding section each links to. */
const PRIVACY_QUESTIONS: { t: string; b: string; ref: string; href: string }[] = [
  { t: "q1t", b: "q1b", ref: "§5–7", href: "#5" },
  { t: "q2t", b: "q2b", ref: "§11", href: "#11" },
  { t: "q3t", b: "q3b", ref: "§12", href: "#12" },
  { t: "q4t", b: "q4b", ref: "§15–16", href: "#15" },
  { t: "q5t", b: "q5b", ref: "§3", href: "#3" },
  { t: "q6t", b: "q6b", ref: "§26", href: "#26" },
];

/**
 * Neutral unavailable state (D3 screen 6): a rendering failure shows a plain
 * "not available right now" with contact + retry routes — never draft text,
 * never "withheld for review" language. The publication guard itself stays.
 */
async function UnavailableDocument({ pageKey, reason }: { pageKey: LegalKey; reason: string }) {
  const t = await getTranslations("legalX.unavailable");
  return (
    <>
      <PageHero eyebrow={EYEBROW[pageKey]} title={t("title")} sub="" align="left" />
      <div className="mx-auto max-w-[800px] px-6 pb-20 pt-2">
        <div className="rounded-lg border border-[#EAE4F7] bg-white p-8 text-center">
          <span className="inline-grid size-12 place-items-center rounded-full bg-slate-100 text-xl" aria-hidden>
            <FileText className="size-6" aria-hidden />
          </span>
          <p className="mx-auto mt-3 max-w-[46ch] text-base leading-relaxed text-muted">
            {t("body", { email: "compliance@aivolearning.com" })}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <a
              href={LEGAL_PATHS[pageKey]}
              className="rounded-pill border-[1.5px] border-default px-5 py-2.5 text-sm font-extrabold text-ink hover:bg-surface-hover
            ">
              {t("tryAgain")}
            </a>
            <a
              href="mailto:compliance@aivolearning.com"
              className="rounded-pill border-[1.5px] border-[#E2D9CC] px-5 py-2.5 text-sm font-extrabold text-[var(--learner-warm-ink-soft)] hover:border-default hover:text-ink
            ">
              {t("emailUs")}
            </a>
          </div>
          {process.env.NODE_ENV !== "production" ? (
            <p className="mt-4 text-sm text-[#6B6383]" data-legal-withheld-reason={reason}>
              Unavailable ({reason}). This diagnostic line renders in development builds only.
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** Version / effective chips (+ change-summary anchor when this version has one). */
async function MetaChips({ pageKey, onDark }: { pageKey: LegalKey; onDark: boolean }) {
  const t = await getTranslations("legalX.meta");
  const record = LEGAL_PUBLICATION[pageKey];
  const chip = onDark
    ? "rounded-pill border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold text-white/85"
    : "rounded-pill border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-extrabold text-slate-600";
  return (
    <div className="flex flex-wrap gap-2">
      <span className={chip}>{t("version", { version: record.version })}</span>
      <span className={chip}>{t("effective", { date: record.lastUpdated })}</span>
      {record.changeSummary.length > 0 ? (
        <a
          href="#changes"
          className={
            onDark
              ? "rounded-pill border border-glass-cta bg-ink/25 px-3.5 py-1.5 text-xs font-extrabold text-ink-inverse hover:bg-ink/35"
              : "rounded-pill border border-default bg-surface px-3.5 py-1.5 text-xs font-extrabold text-ink hover:bg-[#EBE3FC]"
          }
        >
          {t("whatChanged")}
        </a>
      ) : null}
    </div>
  );
}

/** What-changed box, rendered from publication metadata (real dates, factual notes). */
async function ChangeSummary({ pageKey }: { pageKey: LegalKey }) {
  const t = await getTranslations("legalX.meta");
  const record = LEGAL_PUBLICATION[pageKey];
  if (record.changeSummary.length === 0) return null;
  return (
    <div id="changes" className="mb-8 rounded-lg border border-slate-100 bg-slate-50 p-5">
      <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-slate-500">
        {t("changesTitle", { version: record.version, date: record.lastUpdated })}
      </p>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed text-slate-600">
        {record.changeSummary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <a
        href="mailto:legal@aivolearning.com?subject=Prior%20policy%20versions"
        className="mt-2 inline-block text-sm font-extrabold text-ink hover:underline
      ">
        {t("allVersions")}
      </a>
    </div>
  );
}

/**
 * The privacy page leads with the learner-confidentiality commitment (D3
 * screen 1): dark hero with the binding headline, then a plain-language
 * summary card and question cards that LINK INTO the binding sections and
 * never replace them.
 */
async function PrivacyLead() {
  const t = await getTranslations("legalX.privacy");
  return (
    <>
      <div className="relative overflow-hidden bg-slate-900">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-36 end-[-60px] size-[420px] rounded-full bg-[rgb(var(--brand-600-rgb)/0.35)] blur-[70px]"
        />
        <div className="relative mx-auto max-w-[1080px] px-6 pb-12 pt-14">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-white/85">{t("eyebrow")}</p>
          <h1 className="mt-3 max-w-[22ch] font-heading text-[clamp(28px,3.6vw,44px)] font-bold leading-[1.1] text-white">
            {t("headline")}
          </h1>
          <p className="mt-3.5 max-w-[66ch] text-base leading-[1.65] text-white/75">{t("lead")}</p>
          <div className="mt-4">
            <MetaChips pageKey="privacy" onDark />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-[1080px] px-6 pt-10">
        <div className="rounded-lg border border-violet-100 bg-[#FAF8FE] p-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{t("accessTitle")}</p>
          <p className="mt-2.5 max-w-[90ch] text-base leading-[1.65] text-slate-700">{t("accessBody")}</p>
          <p className="mt-2.5 text-sm font-bold text-[#6B6383]">{t("accessNote")}</p>
        </div>
        <div className="mt-8">
          <p className="mb-3.5 font-heading text-xl font-semibold text-slate-900">{t("questionsTitle")}</p>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
            {PRIVACY_QUESTIONS.map((q) => (
              <a
                key={q.t}
                href={q.href}
                className="block rounded-lg border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:border-default
              ">
                <p className="text-sm font-extrabold text-slate-900">{t(q.t)}</p>
                <p className="mt-1 text-sm leading-[1.55] text-slate-500">
                  {t(q.b, { email: "compliance@aivolearning.com" })} <span className="font-extrabold text-ink">→ {q.ref}</span>
                </p>
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** Shared renderer for the public legal / compliance pages, driven by src/content/legal/<key>.md. */
export async function LegalPage({ pageKey }: { pageKey: LegalKey }) {
  const tm = await getTranslations("marketing");
  const tMeta = await getTranslations("legalX.meta");

  const publication = LEGAL_PUBLICATION[pageKey];
  if (publication.status !== "published") {
    return <UnavailableDocument pageKey={pageKey} reason="publication status is draft" />;
  }

  const loadDoc = LEGAL_DOCS[`/src/content/legal/${pageKey}.md`];
  if (!loadDoc) throw new Error(`Legal document ${pageKey} not found`);
  const md = await loadDoc();

  // Defense in depth: the build gate (scripts/check-public-claims.mjs) fails CI on
  // draft markers, and this request-time check withholds the page if a draft
  // somehow reaches a deployed image anyway.
  const violations = findLegalContentViolations(md);
  if (violations.length > 0) {
    console.error(`[legal] withheld ${pageKey}.md: ${violations.join("; ")}`);
    return <UnavailableDocument pageKey={pageKey} reason={violations.join("; ")} />;
  }

  const { title, meta, toc, body } = parseLegalMarkdown(md, { tableRegionLabel: tMeta("tableRegionLabel") });
  const isPrivacy = pageKey === "privacy";

  return (
    <>
      {/* Print header: title, version, effective date, canonical URL on paper. */}
      <div className="hidden border-b-2 border-slate-900 pb-2 print:flex print:items-baseline print:justify-between print:gap-3">
        <span className="font-heading text-base font-semibold text-slate-900">{title}</span>
        <span className="text-xs font-bold text-slate-600">
          v{publication.version} · {publication.lastUpdated} · aivolearning.com{LEGAL_PATHS[pageKey]}
        </span>
      </div>

      {isPrivacy ? (
        <PrivacyLead />
      ) : (
        <>
          <PageHero eyebrow={EYEBROW[pageKey]} title={title} sub={meta} align="left" />
          <div className="mx-auto max-w-[1180px] px-6">
            <MetaChips pageKey={pageKey} onDark={false} />
          </div>
        </>
      )}

      <div className="mx-auto grid grid-cols-[minmax(0,1fr)] max-w-[1180px] gap-10 px-6 pb-20 pt-8 lg:grid-cols-[232px_minmax(0,1fr)]">
        {/* Sticky section nav (desktop); logical properties keep it RTL-safe. */}
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.08em] text-[#6B6383]">{tMeta("onThisPage")}</p>
            <nav className="flex max-h-[72vh] flex-col gap-1 overflow-y-auto border-s border-[#ECE7F6] ps-3 text-sm">
              {toc.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="rounded py-1 leading-snug text-ink transition hover:text-ink">{s.label}</a>
              ))}
            </nav>
          </div>
        </aside>

        {/* Document body */}
        <div className="min-w-0 max-w-[800px]">
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-extrabold text-ink hover:underline">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden /> {tm("back")}
          </Link>

          {/* Mobile inline TOC */}
          <details className="mb-6 rounded-lg border border-[#EAE4F7] bg-[#FBFAFE] p-4 lg:hidden">
            <summary className="cursor-pointer text-sm font-extrabold text-ink">{tMeta("onThisPage")}</summary>
            <nav className="mt-3 flex flex-col gap-1.5 text-sm">
              {toc.map((s) => <a key={s.id} href={`#${s.id}`} className="text-ink hover:text-ink">{s.label}</a>)}
            </nav>
          </details>

          <ChangeSummary pageKey={pageKey} />

          {/* Machine-readable governed-claim ids (dev/test builds only). */}
          <article
            className="[overflow-wrap:anywhere]"
            data-claim-ids={
              process.env.NODE_ENV !== "production" && publication.claimIds.length > 0
                ? publication.claimIds.join(" ")
                : undefined
            }
          >
            {body}
          </article>

          <div className="mt-10 flex items-start gap-3 rounded-lg border border-[#EAE4F7] bg-[#F4F1FB] p-5 text-sm leading-relaxed text-muted">
            <FileText className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
            <p>{tm.rich("common.legalTransparency", {
              legal: (c) => <a href="mailto:legal@aivolearning.com" className="font-semibold text-ink hover:underline">{c}</a>,
              privacy: (c) => <a href="mailto:privacy@aivolearning.com" className="font-semibold text-ink hover:underline">{c}</a>,
            })}</p>
          </div>

          {/* Related documents */}
          <div className="mt-8">
            <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.08em] text-[#6B6383]">{tm("common.related")}</p>
            <div className="flex flex-wrap gap-2">
              {RELATED.filter((r) => r.key !== pageKey).map((r) => (
                <Link key={r.key} href={r.href} className="rounded-pill border border-default bg-white px-3.5 py-1.5 text-sm font-bold text-muted transition hover:border-default hover:text-ink">{r.label}</Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
