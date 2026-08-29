import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { listAllArticlesAdmin } from "@/content/source";
import { CATEGORIES, getCategoryById } from "@/content/categories";
import { listDrafts } from "@/lib/admin/content-service";
import { statusLabel } from "../status-label";

function StatusPill({ status, label }: { status: string; label: string }) {
  const map: Record<string, string> = {
    published: "bg-[#E9FBF1] text-[#15803D]",
    draft: "bg-[#F3EEFE] text-primary",
    in_review: "bg-[#FFF8EE] text-[#B45309]",
    archived: "bg-[#F1F5F9] text-[#64748B]",
  };
  return <span className={`rounded-pill px-2.5 py-0.5 text-[12px] font-bold ${map[status] ?? "bg-[#F1F5F9] text-[#64748B]"}`}>{label}</span>;
}

export default async function AdminArticles({ searchParams }: { searchParams: Promise<{ status?: string; category?: string; q?: string }> }) {
  const { status, category, q } = await searchParams;
  const t = await getTranslations("admin.articles");
  const tStatus = await getTranslations("admin.status");
  const drafts = await listDrafts();

  // Combined view: published catalog (read-only seed) + editorial drafts.
  type Row = { id?: string; slug: string; title: string; status: string; categoryId: string; source: "catalog" | "draft" };
  let rows: Row[] = [
    ...listAllArticlesAdmin().map((a) => ({ slug: a.slug, title: a.title, status: a.status, categoryId: a.categoryId, source: "catalog" as const })),
    ...drafts.map((d) => ({ id: d.id, slug: d.slug, title: d.title, status: d.status, categoryId: d.categoryId, source: "draft" as const })),
  ];

  if (status) rows = rows.filter((r) => r.status === status);
  if (category) rows = rows.filter((r) => r.categoryId === category);
  if (q) {
    const needle = q.toLowerCase();
    rows = rows.filter((r) => r.title.toLowerCase().includes(needle) || r.slug.includes(needle));
  }
  rows.sort((a, b) => a.title.localeCompare(b.title));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#1C1733]">{t("title")}</h1>
        <p className="mt-1 text-[15px] text-[#5B5470]">{t("summary", { count: rows.length })}</p>
      </div>

      {/* Filters (GET form → searchParams; works without JS) */}
      <form method="get" action="/admin/articles" className="flex flex-wrap items-end gap-3 rounded-[14px] border border-[#EFEAF8] bg-white p-4">
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">{t("search")}</span>
          <input name="q" defaultValue={q} placeholder={t("searchPlaceholder")} className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">{t("statusLabel")}</span>
          <select name="status" defaultValue={status ?? ""} className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]">
            <option value="">{t("all")}</option>
            <option value="draft">{tStatus("draft")}</option>
            <option value="in_review">{tStatus("inReview")}</option>
            <option value="published">{tStatus("published")}</option>
            <option value="archived">{tStatus("archived")}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">{t("categoryLabel")}</span>
          <select name="category" defaultValue={category ?? ""} className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]">
            <option value="">{t("all")}</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">{t("filter")}</button>
        <Link href="/admin/articles" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("reset")}</Link>
      </form>

      <div className="overflow-x-auto rounded-[14px] border border-[#EFEAF8] bg-white">
        <table className="w-full text-start text-[14px]">
          <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#6B6485]">
            <tr><th className="px-4 py-3 text-start">{t("colTitle")}</th><th className="px-4 py-3 text-start">{t("colCategory")}</th><th className="px-4 py-3 text-start">{t("colStatus")}</th><th className="px-4 py-3 text-start">{t("colSource")}</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.source}-${r.id ?? r.slug}-${i}`} className="border-b border-[#F3F0FA] last:border-0">
                <td className="px-4 py-3 font-semibold text-[#1C1733]">{r.title}</td>
                <td className="px-4 py-3 text-[#5B5470]">{getCategoryById(r.categoryId)?.title ?? r.categoryId}</td>
                <td className="px-4 py-3"><StatusPill status={r.status} label={statusLabel(tStatus, r.status)} /></td>
                <td className="px-4 py-3 text-[#6B6485]">{r.source === "catalog" ? t("sourceCatalog") : t("sourceDraft")}</td>
                <td className="px-4 py-3 text-end">
                  {r.source === "draft" ? (
                    <Link href={`/admin/drafts/${r.id}`} className="font-bold text-primary hover:underline">{t("manage")}</Link>
                  ) : r.status === "published" ? (
                    <Link href={`/articles/${r.slug}`} className="inline-flex items-center gap-1 font-bold text-[#5B5470] hover:text-primary" target="_blank">{t("view")} <ExternalLink className="size-3.5" aria-hidden /></Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
