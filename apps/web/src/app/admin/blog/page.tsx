import * as React from "react";
import Link from "next/link";
import { Plus, Pencil, ExternalLink } from "lucide-react";
import { getDb } from "@/server/db/client";
import { getActor } from "@/server/core/http";
import { listPosts } from "@/server/services/blog/service";

export const dynamic = "force-dynamic";

const fmt = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default async function AdminBlogPage() {
  const actor = await getActor();
  const posts = actor ? await listPosts(await getDb(), actor) : [];
  const published = posts.filter((p) => p.status === "published").length;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">Blog</h1>
          <p className="text-sm text-muted-faint">{posts.length} {posts.length === 1 ? "post" : "posts"} · {published} published. Published posts appear on the public /blog.</p>
        </div>
        <Link href="/admin/blog/new" className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-5 py-2.5 font-heading text-sm font-semibold text-white shadow-purple">
          <Plus className="size-4" aria-hidden /> New post
        </Link>
      </div>

      <div className="overflow-hidden rounded-[18px] border border-default bg-card shadow-card">
        {posts.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted">No posts yet. Create your first one.</div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-left text-[12px] font-extrabold uppercase tracking-wide text-[#8A82A0]">
                <th className="px-5 py-3">Post</th>
                <th className="hidden px-4 py-3 sm:table-cell">Tag</th>
                <th className="px-4 py-3">Status</th>
                <th className="hidden px-4 py-3 md:table-cell">Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id} className="border-b border-[#F4F1FB] last:border-0">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#F4F1FB] text-lg" aria-hidden>{p.emoji}</span>
                      <div className="min-w-0">
                        <div className="truncate font-heading font-bold text-ink">{p.title}</div>
                        <div className="truncate text-[12px] text-muted-faint">/blog/{p.slug}</div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-4 py-3.5 sm:table-cell"><span className="rounded-pill bg-[#F4F1FB] px-2.5 py-1 text-[11.5px] font-bold text-[#6B5E9E]">{p.tag}</span></td>
                  <td className="px-4 py-3.5">
                    <span className={`rounded-pill px-2.5 py-1 text-[11px] font-extrabold uppercase ${p.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-[#F4F1FB] text-[#6B5E9E]"}`}>{p.status}</span>
                  </td>
                  <td className="hidden px-4 py-3.5 text-[13px] text-muted md:table-cell">{fmt(p.updatedAt)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      {p.status === "published" ? (
                        <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-[#F4F1FB] hover:text-primary" title="View live"><ExternalLink className="size-4" aria-hidden /></a>
                      ) : null}
                      <Link href={`/admin/blog/${p.id}`} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F3EEFE] px-3.5 py-2 text-[13px] font-bold text-primary hover:bg-primary/10"><Pencil className="size-3.5" aria-hidden /> Edit</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
