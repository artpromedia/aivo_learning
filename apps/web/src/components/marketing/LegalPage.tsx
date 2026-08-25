import * as React from "react";
import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "./PageHero";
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

/** Honest notice rendered when a document is withheld instead of served as draft text. */
function WithheldDocument({ pageKey, reason }: { pageKey: LegalKey; reason: string }) {
  return (
    <>
      <PageHero eyebrow={EYEBROW[pageKey]} title="This document is being revised" sub="" align="left" />
      <div className="mx-auto max-w-[800px] px-6 pb-20 pt-2">
        <div className="flex items-start gap-3 rounded-[16px] border border-[#EAE4F7] bg-[#FBFAFE] p-6 text-[15px] leading-relaxed text-[#3A3553]">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="mb-2">
              We only publish documents on this page when every statement in them is accurate and
              verifiable. This document is being revised to meet that bar, so we have taken it down
              rather than show you something we cannot stand behind.
            </p>
            <p>
              For questions in the meantime, contact{" "}
              <a href="mailto:legal@aivolearning.com" className="font-semibold text-primary hover:underline">legal@aivolearning.com</a>{" "}
              or{" "}
              <a href="mailto:privacy@aivolearning.com" className="font-semibold text-primary hover:underline">privacy@aivolearning.com</a>.
            </p>
            {process.env.NODE_ENV !== "production" ? (
              <p className="mt-3 text-[13px] text-[#6B6383]" data-legal-withheld-reason={reason}>
                Withheld ({reason}). This diagnostic line renders in development builds only.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

/** Shared renderer for the public legal / compliance pages, driven by src/content/legal/<key>.md. */
export async function LegalPage({ pageKey }: { pageKey: LegalKey }) {
  const tm = await getTranslations("marketing");

  const publication = LEGAL_PUBLICATION[pageKey];
  if (publication.status !== "published") {
    return <WithheldDocument pageKey={pageKey} reason="publication status is draft" />;
  }

  const md = await fs.readFile(path.join(process.cwd(), "src/content/legal", `${pageKey}.md`), "utf8");

  // Defense in depth: the build gate (scripts/check-public-claims.mjs) fails CI on
  // draft markers, and this request-time check withholds the page if a draft
  // somehow reaches a deployed image anyway.
  const violations = findLegalContentViolations(md);
  if (violations.length > 0) {
    console.error(`[legal] withheld ${pageKey}.md: ${violations.join("; ")}`);
    return <WithheldDocument pageKey={pageKey} reason={violations.join("; ")} />;
  }

  const { title, meta, toc, body } = parseLegalMarkdown(md);

  return (
    <>
      <PageHero eyebrow={EYEBROW[pageKey]} title={title} sub={meta} align="left" />

      <div className="mx-auto grid max-w-[1180px] gap-10 px-6 pb-20 pt-2 lg:grid-cols-[232px_minmax(0,1fr)]">
        {/* Sticky section nav (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#6B6383]">{tm("common.onThisPage")}</p>
            <nav className="flex max-h-[72vh] flex-col gap-1 overflow-y-auto border-l border-[#ECE7F6] pl-3 text-[13px]">
              {toc.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="rounded py-1 leading-snug text-[#6B6383] transition hover:text-primary">{s.label}</a>
              ))}
            </nav>
          </div>
        </aside>

        {/* Document body */}
        <div className="min-w-0 max-w-[800px]">
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> {tm("back")}
          </Link>

          {/* Mobile inline TOC */}
          <details className="mb-6 rounded-[14px] border border-[#EAE4F7] bg-[#FBFAFE] p-4 lg:hidden">
            <summary className="cursor-pointer text-sm font-extrabold text-[#1C1733]">{tm("common.onThisPage")}</summary>
            <nav className="mt-3 flex flex-col gap-1.5 text-[13.5px]">
              {toc.map((s) => <a key={s.id} href={`#${s.id}`} className="text-[#6B6383] hover:text-primary">{s.label}</a>)}
            </nav>
          </details>

          {/* Machine-readable governed-claim ids (dev/test builds only). */}
          <article
            data-claim-ids={
              process.env.NODE_ENV !== "production" && publication.claimIds.length > 0
                ? publication.claimIds.join(" ")
                : undefined
            }
          >
            {body}
          </article>

          <div className="mt-10 flex items-start gap-3 rounded-[16px] border border-[#EAE4F7] bg-[#F4F1FB] p-5 text-[14px] leading-relaxed text-[#5B5470]">
            <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <p>{tm.rich("common.legalTransparency", {
              legal: (c) => <a href="mailto:legal@aivolearning.com" className="font-semibold text-primary hover:underline">{c}</a>,
              privacy: (c) => <a href="mailto:privacy@aivolearning.com" className="font-semibold text-primary hover:underline">{c}</a>,
            })}</p>
          </div>

          {/* Related documents */}
          <div className="mt-8">
            <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#6B6383]">{tm("common.related")}</p>
            <div className="flex flex-wrap gap-2">
              {RELATED.filter((r) => r.key !== pageKey).map((r) => (
                <Link key={r.key} href={r.href} className="rounded-pill border border-[#EAE4F7] bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#5B5470] transition hover:border-primary/40 hover:text-primary">{r.label}</Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
