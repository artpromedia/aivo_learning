"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Trash2, Send, Save, Loader2 } from "lucide-react";
import { parseLegalMarkdown } from "@/lib/legal-markdown";

export interface BlogDraft {
  id?: string;
  slug?: string;
  title: string;
  excerpt: string;
  body: string;
  tag: string;
  emoji: string;
  authorName: string;
  status: "draft" | "published";
}

const INPUT = "h-[44px] w-full rounded-input border border-[#E2DBF0] bg-white px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary";
const LABEL = "mb-1.5 block text-[12.5px] font-extrabold uppercase tracking-wide text-[#8A82A0]";

export function BlogEditor({ initial }: { initial?: BlogDraft }) {
  const router = useRouter();
  const [f, setF] = React.useState<BlogDraft>(
    initial ?? { title: "", excerpt: "", body: "", tag: "Updates", emoji: "📝", authorName: "AIVO Team", status: "draft" },
  );
  const [preview, setPreview] = React.useState(false);
  const [busy, setBusy] = React.useState<"" | "draft" | "published" | "delete">("");
  const [error, setError] = React.useState("");
  const set = (k: keyof BlogDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const rendered = React.useMemo(() => (preview ? parseLegalMarkdown(f.body).body : null), [preview, f.body]);

  async function save(status: "draft" | "published") {
    if (!f.title.trim()) { setError("A title is required."); return; }
    setBusy(status); setError("");
    const payload = { title: f.title, slug: f.slug || undefined, excerpt: f.excerpt, body: f.body, tag: f.tag, emoji: f.emoji, authorName: f.authorName, status };
    const url = initial?.id ? `/api/admin/blog/${initial.id}` : "/api/admin/blog";
    try {
      const res = await fetch(url, { method: initial?.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") throw new Error(json?.error?.message ?? "Save failed");
      router.push("/admin/blog");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setBusy("");
    }
  }

  async function remove() {
    if (!initial?.id) return;
    if (!window.confirm("Delete this post? This cannot be undone.")) return;
    setBusy("delete"); setError("");
    try {
      const res = await fetch(`/api/admin/blog/${initial.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== "success") throw new Error(json?.error?.message ?? "Delete failed");
      router.push("/admin/blog");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
      setBusy("");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      {/* editor */}
      <div className="rounded-[18px] border border-[#EFEAF8] bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-ink">{initial?.id ? "Edit post" : "New post"}</h2>
          <span className={`rounded-pill px-2.5 py-1 text-[11px] font-extrabold uppercase ${f.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-[#F4F1FB] text-[#6B5E9E]"}`}>{f.status}</span>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <label className={LABEL} htmlFor="b-title">Title</label>
            <input id="b-title" className={INPUT} value={f.title} onChange={set("title")} placeholder="A clear, friendly headline" />
          </div>
          <div className="grid gap-4 sm:grid-cols-[80px_1fr_1fr]">
            <div>
              <label className={LABEL} htmlFor="b-emoji">Emoji</label>
              <input id="b-emoji" className={`${INPUT} text-center text-lg`} value={f.emoji} onChange={set("emoji")} maxLength={4} />
            </div>
            <div>
              <label className={LABEL} htmlFor="b-tag">Tag</label>
              <input id="b-tag" className={INPUT} value={f.tag} onChange={set("tag")} placeholder="Routines" />
            </div>
            <div>
              <label className={LABEL} htmlFor="b-author">Author</label>
              <input id="b-author" className={INPUT} value={f.authorName} onChange={set("authorName")} />
            </div>
          </div>
          <div>
            <label className={LABEL} htmlFor="b-slug">Slug <span className="font-semibold normal-case text-[#A8A2BC]">(optional — auto from title)</span></label>
            <input id="b-slug" className={INPUT} value={f.slug ?? ""} onChange={set("slug")} placeholder="calmer-evenings" />
          </div>
          <div>
            <label className={LABEL} htmlFor="b-excerpt">Excerpt</label>
            <textarea id="b-excerpt" rows={2} className={`${INPUT} h-auto resize-y py-2.5`} value={f.excerpt} onChange={set("excerpt")} placeholder="One or two sentences shown on the blog index." />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className={`${LABEL} mb-0`} htmlFor="b-body">Body <span className="font-semibold normal-case text-[#A8A2BC]">(Markdown)</span></label>
              <button type="button" onClick={() => setPreview((p) => !p)} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F4F1FB] px-3 py-1 text-[12px] font-extrabold text-primary">
                {preview ? <><Pencil className="size-3.5" aria-hidden /> Write</> : <><Eye className="size-3.5" aria-hidden /> Preview</>}
              </button>
            </div>
            <textarea id="b-body" rows={16} className={`${INPUT} h-auto resize-y py-3 font-mono text-[13px] leading-relaxed`} value={f.body} onChange={set("body")} placeholder={"## A heading\n\nWrite your post here. Use **bold**, lists, and > callouts."} />
          </div>

          {error ? <p className="rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">{error}</p> : null}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!!busy} onClick={() => save("published")} className="inline-flex items-center gap-2 rounded-input bg-gradient-primary px-5 py-3 font-heading text-sm font-semibold text-white shadow-purple disabled:opacity-60">
              {busy === "published" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} {f.status === "published" ? "Save & keep live" : "Publish"}
            </button>
            <button type="button" disabled={!!busy} onClick={() => save("draft")} className="inline-flex items-center gap-2 rounded-input border-[1.5px] border-[#E4DDF4] bg-white px-5 py-3 font-heading text-sm font-semibold text-primary disabled:opacity-60">
              {busy === "draft" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} {f.status === "published" ? "Unpublish (save draft)" : "Save draft"}
            </button>
            {initial?.id ? (
              <button type="button" disabled={!!busy} onClick={remove} className="ml-auto inline-flex items-center gap-2 rounded-input px-4 py-3 font-heading text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60">
                {busy === "delete" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />} Delete
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* live preview */}
      <div className="rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-6">
        <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#A8A2BC]">Live preview</p>
        <div className="overflow-hidden rounded-[16px] border border-[#EFEAF8] bg-white">
          <div className="flex h-[120px] items-center justify-center text-[52px]" style={{ background: "#F3EEFE" }}>{f.emoji || "📝"}</div>
          <div className="p-5">
            <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-primary">{f.tag || "Updates"}</span>
            <h3 className="mt-2 font-heading text-xl font-bold leading-snug text-ink">{f.title || "Untitled post"}</h3>
            {f.excerpt ? <p className="mt-2 text-sm leading-relaxed text-muted">{f.excerpt}</p> : null}
            {preview ? <div className="mt-4 border-t border-[#F0ECF8] pt-3">{rendered}</div> : <p className="mt-3 text-[12.5px] italic text-[#A8A2BC]">Toggle “Preview” to render the Markdown body.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
