import * as React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { listAllArticlesAdmin } from "@/content/source";
import { CATEGORIES, getCategoryById } from "@/content/categories";
import { listDrafts } from "@/lib/admin/content-service";

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    published: "bg-[#E9FBF1] text-[#15803D]",
    draft: "bg-[#F3EEFE] text-primary",
    in_review: "bg-[#FFF8EE] text-[#B45309]",
    archived: "bg-[#F1F5F9] text-[#64748B]",
  };
  return <span className={`rounded-pill px-2.5 py-0.5 text-[12px] font-bold ${map[status] ?? "bg-[#F1F5F9] text-[#64748B]"}`}>{status.replace("_", " ")}</span>;
}

export default async function AdminArticles({ searchParams }: { searchParams: Promise<{ status?: string; category?: string; q?: string }> }) {
  const { status, category, q } = await searchParams;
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
        <h1 className="font-heading text-2xl font-bold text-[#1C1733]">Articles</h1>
        <p className="mt-1 text-[15px] text-[#5B5470]">{rows.length} item(s). The published seed catalog is read-only here; editorial drafts are fully editable.</p>
      </div>

      {/* Filters (GET form → searchParams; works without JS) */}
      <form method="get" action="/admin/articles" className="flex flex-wrap items-end gap-3 rounded-[14px] border border-[#EFEAF8] bg-white p-4">
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">Search</span>
          <input name="q" defaultValue={q} placeholder="Title or slug" className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">Status</span>
          <select name="status" defaultValue={status ?? ""} className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]">
            <option value="">All</option>
            <option value="draft">Draft</option>
            <option value="in_review">In review</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-bold text-[#5B5470]">Category</span>
          <select name="category" defaultValue={category ?? ""} className="rounded-[10px] border border-[#E6E0F4] px-3 py-2 text-[14px]">
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">Filter</button>
        <Link href="/admin/articles" className="text-sm font-bold text-[#5B5470] hover:text-primary">Reset</Link>
      </form>

      <div className="overflow-x-auto rounded-[14px] border border-[#EFEAF8] bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#6B6485]">
            <tr><th className="px-4 py-3">Title</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Source</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.source}-${r.id ?? r.slug}-${i}`} className="border-b border-[#F3F0FA] last:border-0">
                <td className="px-4 py-3 font-semibold text-[#1C1733]">{r.title}</td>
                <td className="px-4 py-3 text-[#5B5470]">{getCategoryById(r.categoryId)?.title ?? r.categoryId}</td>
                <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                <td className="px-4 py-3 text-[#6B6485]">{r.source}</td>
                <td className="px-4 py-3 text-right">
                  {r.source === "draft" ? (
                    <Link href={`/admin/drafts/${r.id}`} className="font-bold text-primary hover:underline">Manage</Link>
                  ) : r.status === "published" ? (
                    <Link href={`/articles/${r.slug}`} className="inline-flex items-center gap-1 font-bold text-[#5B5470] hover:text-primary" target="_blank">View <ExternalLink className="size-3.5" aria-hidden /></Link>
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
