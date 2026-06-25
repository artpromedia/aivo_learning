import * as React from "react";
import Link from "next/link";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { buildIntegrityReport } from "@/lib/admin/reports";
import { ARTICLE_REDIRECTS } from "@/content/redirects";
import { readRecords } from "@/lib/store";
import { FEEDBACK_REASONS } from "@/lib/feedback";

export default async function ReportsPage() {
  const report = buildIntegrityReport();
  const feedback = await readRecords<{ helpful: boolean; reason?: string; slug: string }>("help_feedback");
  const noResult = await readRecords<{ query: string }>("help_search_failures");

  const helpful = feedback.filter((f) => f.helpful).length;
  const notHelpful = feedback.length - helpful;
  const reasonCounts = FEEDBACK_REASONS.map((r) => ({ ...r, count: feedback.filter((f) => f.reason === r.id).length }));
  const topNoResult = Object.entries(noResult.reduce<Record<string, number>>((acc, r) => { acc[r.query] = (acc[r.query] ?? 0) + 1; return acc; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 20);

  const Section = ({ title, items, empty }: { title: string; items: React.ReactNode[]; empty: string }) => (
    <div className="rounded-[14px] border border-[#EFEAF8] bg-white p-5">
      <div className="mb-2 flex items-center gap-2 font-heading text-[15px] font-bold text-[#1C1733]">
        {items.length === 0 ? <CheckCircle2 className="size-4 text-[#15803D]" aria-hidden /> : <AlertTriangle className="size-4 text-[#B45309]" aria-hidden />}
        {title} <span className="text-[#8A82A0]">({items.length})</span>
      </div>
      {items.length === 0 ? <p className="text-[14px] text-[#15803D]">{empty}</p> : <ul className="flex flex-col gap-1 text-[14px] text-[#5B5470]">{items.map((it, i) => <li key={i}>{it}</li>)}</ul>}
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#1C1733]">Reports</h1>
        <p className="mt-1 text-[15px] text-[#5B5470]">Content integrity, reader feedback, search gaps, and redirects.</p>
      </div>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Content integrity</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Section title="Broken internal links" empty="No broken links." items={report.brokenLinks.map((b) => <code key={b.from + b.to}>{b.from} → {b.kind}:{b.to}</code>)} />
          <Section title="Past review deadline" empty="No stale articles." items={report.staleArticles.map((s) => <span key={s.slug}>{s.slug} (review by {s.expiresReviewAt?.slice(0, 10)})</span>)} />
          <Section title="Missing owners" empty="Every article has an owner." items={report.missingOwners.map((s) => <span key={s}>{s}</span>)} />
          <Section title="Drafts exposed publicly" empty="No drafts are public." items={report.draftsExposedPublicly.map((s) => <span key={s}>{s}</span>)} />
          <Section title="Empty categories" empty="Every category has content." items={report.emptyCategories.map((s) => <span key={s}>{s}</span>)} />
          <Section title="Unresolved popular questions" empty="All popular questions resolve." items={report.unresolvedPopularQuestions.map((s) => <span key={s}>{s}</span>)} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Reader feedback</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-[14px] border border-[#EFEAF8] bg-white p-5"><div className="text-[13px] font-bold text-[#8A82A0]">Total</div><div className="mt-1 font-heading text-2xl font-bold text-[#1C1733]">{feedback.length}</div></div>
          <div className="rounded-[14px] border border-[#EFEAF8] bg-white p-5"><div className="text-[13px] font-bold text-[#8A82A0]">Helpful</div><div className="mt-1 font-heading text-2xl font-bold text-[#15803D]">{helpful}</div></div>
          <div className="rounded-[14px] border border-[#EFEAF8] bg-white p-5"><div className="text-[13px] font-bold text-[#8A82A0]">Not helpful</div><div className="mt-1 font-heading text-2xl font-bold text-[#B45309]">{notHelpful}</div></div>
        </div>
        {notHelpful > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2 text-[13px]">
            {reasonCounts.filter((r) => r.count > 0).map((r) => <li key={r.id} className="rounded-pill bg-[#FBFAFE] border border-[#EFEAF8] px-3 py-1 text-[#5B5470]">{r.label}: <strong>{r.count}</strong></li>)}
          </ul>
        ) : null}
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Search no-result report</h2>
        {topNoResult.length === 0 ? (
          <p className="text-[14px] text-[#5B5470]">No no-result searches logged yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-[14px]">
            {topNoResult.map(([q, n]) => <li key={q} className="rounded-pill border border-[#EFEAF8] bg-white px-3 py-1 text-[#5B5470]">“{q}” <strong className="text-primary">×{n}</strong></li>)}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Redirects</h2>
        <div className="overflow-hidden rounded-[14px] border border-[#EFEAF8] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#8A82A0]"><tr><th className="px-4 py-2.5">From</th><th className="px-4 py-2.5">To</th><th className="px-4 py-2.5">Type</th></tr></thead>
            <tbody>
              {ARTICLE_REDIRECTS.map((r) => (
                <tr key={r.from} className="border-b border-[#F3F0FA] last:border-0">
                  <td className="px-4 py-2.5 font-mono text-[#5B5470]">/articles/{r.from}</td>
                  <td className="px-4 py-2.5 font-mono"><Link href={`/articles/${r.to}`} className="text-primary hover:underline">/articles/{r.to}</Link></td>
                  <td className="px-4 py-2.5 text-[#8A82A0]">{r.permanent ? "301" : "302"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
