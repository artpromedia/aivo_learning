import * as React from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { buildIntegrityReport } from "@/lib/admin/reports";
import { ARTICLE_REDIRECTS } from "@/content/redirects";
import { readFeedback, readSearchFailures } from "@/lib/admin/metrics";
import { FEEDBACK_REASONS } from "@/lib/feedback";
import { formatDate } from "@/lib/admin/format";

/** Feedback reason ids (snake_case) → the public site's help.feedback.reasons.* keys. */
const REASON_KEYS: Record<string, string> = {
  unclear: "unclear",
  didnt_work: "didntWork",
  outdated: "outdated",
  not_found: "notFound",
  other: "other",
};

export default async function ReportsPage() {
  const t = await getTranslations("admin.reports");
  const tReasons = await getTranslations("help.feedback.reasons");
  const locale = await getLocale();
  const report = buildIntegrityReport();
  const feedback = await readFeedback();
  const noResult = await readSearchFailures();

  const helpful = feedback.filter((f) => f.helpful).length;
  const notHelpful = feedback.length - helpful;
  const reasonCounts = FEEDBACK_REASONS.map((r) => ({
    ...r,
    label: REASON_KEYS[r.id] ? tReasons(REASON_KEYS[r.id]) : r.label,
    count: feedback.filter((f) => f.reason === r.id).length,
  }));
  const topNoResult = Object.entries(noResult.reduce<Record<string, number>>((acc, r) => { acc[r.query] = (acc[r.query] ?? 0) + 1; return acc; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 20);

  const Section = ({ title, items, empty }: { title: string; items: React.ReactNode[]; empty: string }) => (
    <div className="rounded-lg border border-default bg-canvas p-5">
      <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink">
        {items.length === 0 ? <CheckCircle2 className="size-4 text-[var(--status-ok-fg)]" aria-hidden /> : <AlertTriangle className="size-4 text-[var(--status-warn-fg)]" aria-hidden />}
        {title} <span className="text-muted">({items.length})</span>
      </div>
      {items.length === 0 ? <p className="text-sm text-[var(--status-ok-fg)]">{empty}</p> : <ul className="flex flex-col gap-1 text-sm text-muted">{items.map((it, i) => <li key={i}>{it}</li>)}</ul>}
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-base text-muted">{t("subtitle")}</p>
      </div>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-ink">{t("contentIntegrity")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Section title={t("brokenLinks")} empty={t("brokenLinksEmpty")} items={report.brokenLinks.map((b) => <code key={b.from + b.to} dir="ltr">{b.from} → {b.kind}:{b.to}</code>)} />
          <Section
            title={t("stale")}
            empty={t("staleEmpty")}
            items={report.staleArticles.map((s) => (
              <span key={s.slug}>
                {s.slug}
                {s.expiresReviewAt ? <> ({t("reviewBy", { date: formatDate(locale, s.expiresReviewAt) })})</> : null}
              </span>
            ))}
          />
          <Section title={t("missingOwners")} empty={t("missingOwnersEmpty")} items={report.missingOwners.map((s) => <span key={s}>{s}</span>)} />
          <Section title={t("draftsPublic")} empty={t("draftsPublicEmpty")} items={report.draftsExposedPublicly.map((s) => <span key={s}>{s}</span>)} />
          <Section title={t("emptyCategories")} empty={t("emptyCategoriesEmpty")} items={report.emptyCategories.map((s) => <span key={s}>{s}</span>)} />
          <Section title={t("unresolvedPopular")} empty={t("unresolvedPopularEmpty")} items={report.unresolvedPopularQuestions.map((s) => <span key={s}>{s}</span>)} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-ink">{t("readerFeedback")}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-default bg-canvas p-5"><div className="text-sm font-bold text-muted">{t("total")}</div><div className="mt-1 font-heading text-2xl font-bold text-ink">{feedback.length}</div></div>
          <div className="rounded-lg border border-default bg-canvas p-5"><div className="text-sm font-bold text-muted">{t("helpful")}</div><div className="mt-1 font-heading text-2xl font-bold text-[var(--status-ok-fg)]">{helpful}</div></div>
          <div className="rounded-lg border border-default bg-canvas p-5"><div className="text-sm font-bold text-muted">{t("notHelpful")}</div><div className="mt-1 font-heading text-2xl font-bold text-[var(--status-warn-fg)]">{notHelpful}</div></div>
        </div>
        {notHelpful > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            {reasonCounts.filter((r) => r.count > 0).map((r) => <li key={r.id} className="rounded-pill bg-surface border border-default px-3 py-1 text-muted">{r.label}: <strong>{r.count}</strong></li>)}
          </ul>
        ) : null}
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-ink">{t("noResultTitle")}</h2>
        {topNoResult.length === 0 ? (
          <p className="text-sm text-muted">{t("noResultEmpty")}</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {topNoResult.map(([q, n]) => <li key={q} className="rounded-pill border border-default bg-canvas px-3 py-1 text-muted">“{q}” <strong className="text-primary">×{n}</strong></li>)}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-ink">{t("redirects")}</h2>
        <div className="overflow-hidden rounded-lg border border-default bg-canvas">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-default bg-surface text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5 text-start">{t("colFrom")}</th><th className="px-4 py-2.5 text-start">{t("colTo")}</th><th className="px-4 py-2.5 text-start">{t("colType")}</th></tr></thead>
            <tbody>
              {ARTICLE_REDIRECTS.map((r) => (
                <tr key={r.from} className="border-b border-surface-hover last:border-0">
                  <td className="px-4 py-2.5 font-mono text-muted" dir="ltr">/articles/{r.from}</td>
                  <td className="px-4 py-2.5 font-mono" dir="ltr"><Link href={`/articles/${r.to}`} className="text-primary hover:underline">/articles/{r.to}</Link></td>
                  <td className="px-4 py-2.5 text-muted">{r.permanent ? "301" : "302"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
