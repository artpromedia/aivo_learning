import * as React from "react";
import Link from "next/link";
import { FileText, FileCheck2, FilePen, Archive, MessageSquare, SearchX, AlertTriangle } from "lucide-react";
import { listAllArticlesAdmin } from "@/content/source";
import { listDrafts } from "@/lib/admin/content-service";
import { buildIntegrityReport } from "@/lib/admin/reports";
import { readFeedback, readSearchFailures, countSupportRequests } from "@/lib/admin/metrics";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const catalog = listAllArticlesAdmin();
  const drafts = await listDrafts();
  const report = buildIntegrityReport();
  const feedback = await readFeedback();
  const noResult = await readSearchFailures();
  const supportCount = await countSupportRequests();

  const draftCounts = {
    draft: drafts.filter((d) => d.status === "draft").length,
    in_review: drafts.filter((d) => d.status === "in_review").length,
    published: drafts.filter((d) => d.status === "published").length,
    archived: drafts.filter((d) => d.status === "archived").length,
  };

  const Stat = ({ icon: Icon, label, value, href }: { icon: React.ElementType; label: string; value: React.ReactNode; href?: string }) => {
    const inner = (
      <div className="rounded-[16px] border border-[#EFEAF8] bg-white p-5">
        <div className="flex items-center gap-2 text-[13px] font-bold text-[#6B6485]"><Icon className="size-4" aria-hidden /> {label}</div>
        <div className="mt-1.5 font-heading text-2xl font-bold text-[#1C1733]">{value}</div>
      </div>
    );
    return href ? <Link href={href}>{inner}</Link> : inner;
  };

  const integrityIssues =
    report.brokenLinks.length + report.staleArticles.length + report.missingOwners.length +
    report.draftsExposedPublicly.length + report.emptyCategories.length + report.unresolvedPopularQuestions.length;

  return (
    <div className="flex flex-col gap-8">
      {error === "auth" ? <div role="alert" className="rounded-[12px] border border-[#FBD5D5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-error">Your session expired. Please sign in again.</div> : null}

      <div>
        <h1 className="font-heading text-2xl font-bold text-[#1C1733]">Dashboard</h1>
        <p className="mt-1 text-[15px] text-[#5B5470]">Published catalog, editorial drafts, and content health at a glance.</p>
      </div>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Published catalog</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={FileText} label="Published articles" value={catalog.filter((a) => a.status === "published").length} href="/admin/articles" />
          <Stat icon={MessageSquare} label="Feedback entries" value={feedback.length} href="/admin/reports" />
          <Stat icon={SearchX} label="No-result searches" value={noResult.length} href="/admin/reports" />
          <Stat icon={FileCheck2} label="Support requests" value={supportCount} href="/admin/requests" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-[#1C1733]">Editorial drafts</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={FilePen} label="Draft" value={draftCounts.draft} href="/admin/articles?status=draft" />
          <Stat icon={FileCheck2} label="In review" value={draftCounts.in_review} href="/admin/articles?status=in_review" />
          <Stat icon={FileText} label="Published (drafts)" value={draftCounts.published} href="/admin/articles?status=published" />
          <Stat icon={Archive} label="Archived" value={draftCounts.archived} href="/admin/articles?status=archived" />
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-base font-bold text-[#1C1733]">Content health</h2>
          <Link href="/admin/reports" className="text-sm font-bold text-primary hover:underline">View reports</Link>
        </div>
        <div className={`mt-3 flex items-center gap-2 rounded-[14px] border px-5 py-4 text-[15px] font-bold ${integrityIssues === 0 ? "border-[#D6F0E2] bg-[#F1FBF6] text-[#15803D]" : "border-[#FBE6C8] bg-[#FFF8EE] text-[#B45309]"}`}>
          <AlertTriangle className="size-5" aria-hidden />
          {integrityIssues === 0 ? "All content-integrity checks pass." : `${integrityIssues} content-integrity issue(s) to review.`}
        </div>
      </section>
    </div>
  );
}
