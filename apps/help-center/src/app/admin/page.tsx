import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FileText, FileCheck2, FilePen, Archive, MessageSquare, SearchX, AlertTriangle, CheckCircle2 } from "lucide-react";
import { listAllArticlesAdmin } from "@/content/source";
import { listDrafts } from "@/lib/admin/content-service";
import { buildIntegrityReport } from "@/lib/admin/reports";
import { readFeedback, readSearchFailures, countSupportRequests } from "@/lib/admin/metrics";
import { AdminPageHeader, Banner, SectionCard } from "@/components/page-kit";
import { adminErrorText } from "./errors";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations("admin.dashboard");
  const tStatus = await getTranslations("admin.status");
  const tErrors = await getTranslations("admin.errors");
  const errorText = adminErrorText(tErrors, error);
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
      <div className="rounded-md border border-default bg-canvas p-5 transition hover:border-primary">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-2"><Icon className="size-4" aria-hidden /> {label}</div>
        <div className="mt-1.5 font-heading text-2xl font-bold text-ink">{value}</div>
      </div>
    );
    return href ? <Link href={href}>{inner}</Link> : inner;
  };

  const integrityIssues =
    report.brokenLinks.length + report.staleArticles.length + report.missingOwners.length +
    report.draftsExposedPublicly.length + report.emptyCategories.length + report.unresolvedPopularQuestions.length;
  const HealthIcon = integrityIssues === 0 ? CheckCircle2 : AlertTriangle;

  return (
    <div className="flex flex-col gap-7">
      {errorText ? <Banner tone="danger" role="alert">{errorText}</Banner> : null}
      <AdminPageHeader title={t("title")} description={t("subtitle")} />

      <SectionCard title={t("publishedCatalog")} bodyClassName="p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={FileText} label={t("publishedArticles")} value={catalog.filter((a) => a.status === "published").length} href="/admin/articles" />
          <Stat icon={MessageSquare} label={t("feedbackEntries")} value={feedback.length} href="/admin/reports" />
          <Stat icon={SearchX} label={t("noResultSearches")} value={noResult.length} href="/admin/reports" />
          <Stat icon={FileCheck2} label={t("supportRequests")} value={supportCount} href="/admin/requests" />
        </div>
      </SectionCard>

      <SectionCard title={t("editorialDrafts")} bodyClassName="p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={FilePen} label={tStatus("draft")} value={draftCounts.draft} href="/admin/articles?status=draft" />
          <Stat icon={FileCheck2} label={tStatus("inReview")} value={draftCounts.in_review} href="/admin/articles?status=in_review" />
          <Stat icon={FileText} label={t("publishedDrafts")} value={draftCounts.published} href="/admin/articles?status=published" />
          <Stat icon={Archive} label={tStatus("archived")} value={draftCounts.archived} href="/admin/articles?status=archived" />
        </div>
      </SectionCard>

      <section className="rounded-md border border-default bg-canvas p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold text-ink">{t("contentHealth")}</h2>
          <Link href="/admin/reports" className="text-sm font-bold text-primary hover:underline">{t("viewReports")}</Link>
        </div>
        <div className={`mt-3 flex items-center gap-2 rounded-lg border px-5 py-4 text-base font-bold ${integrityIssues === 0 ? "border-[var(--status-ok-fg)] bg-[var(--status-ok-bg)] text-[var(--status-ok-fg)]" : "border-[var(--status-warn-fg)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]"}`}>
          <HealthIcon className="size-5" aria-hidden />
          {integrityIssues === 0 ? t("healthPass") : t("healthIssues", { count: integrityIssues })}
        </div>
      </section>
    </div>
  );
}
