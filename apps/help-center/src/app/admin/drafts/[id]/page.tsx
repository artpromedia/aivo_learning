import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Send, Check, Globe, Archive, RotateCcw, History } from "lucide-react";
import { getSession } from "@/lib/auth";
import { helpPermissionsFor } from "@/lib/admin/permissions";
import { getDraft, getVersions } from "@/lib/admin/content-service";
import { getCategoryById } from "@/content/categories";
import { workflowAction, restoreAction } from "../../actions";

const MSG: Record<string, string> = {
  created: "Draft created.",
  submit: "Submitted for review.",
  approve: "Approved.",
  publish: "Published. Search index invalidated.",
  archive: "Archived.",
  restored: "Restored an earlier version as a new draft.",
};

export default async function DraftDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { id } = await params;
  const { msg, error } = await searchParams;
  const draft = await getDraft(id);
  if (!draft) notFound();
  const versions = await getVersions(id);
  const session = await getSession();
  const perms = helpPermissionsFor(session!.role);

  const can = {
    submit: perms.includes("help.article.update") && draft.status === "draft",
    approve: perms.includes("help.article.review") && draft.status === "in_review",
    publish: perms.includes("help.article.publish") && draft.status !== "published" && draft.status !== "archived",
    archive: perms.includes("help.article.archive") && draft.status !== "archived",
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/articles" className="text-sm font-bold text-[#5B5470] hover:text-primary">← Articles</Link>

      {msg ? <div role="status" className="mt-3 rounded-[12px] border border-[#D6F0E2] bg-[#F1FBF6] px-4 py-3 text-sm font-semibold text-[#15803D]">{MSG[msg] ?? "Done."}</div> : null}
      {error ? <div role="alert" className="mt-3 rounded-[12px] border border-[#FBD5D5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-error">{error}</div> : null}

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#1C1733]">{draft.title}</h1>
          <p className="mt-1 font-mono text-[13px] text-[#8A82A0]">/{draft.slug} · v{draft.version} · {getCategoryById(draft.categoryId)?.title ?? draft.categoryId}</p>
        </div>
        <span className="rounded-pill bg-[#F3EEFE] px-3 py-1 text-[13px] font-bold text-primary">{draft.status.replace("_", " ")}</span>
      </div>

      <p className="mt-3 text-[15px] text-[#5B5470]">{draft.summary}</p>
      <div className="mt-4 rounded-[14px] border border-[#EFEAF8] bg-white p-5 text-[15px] leading-relaxed text-[#3A3553] whitespace-pre-wrap">{draft.body}</div>

      {/* Workflow actions */}
      <div className="mt-6 flex flex-wrap gap-2">
        {can.submit ? <WorkflowButton id={id} action="submit" label="Submit for review" icon={Send} /> : null}
        {can.approve ? <WorkflowButton id={id} action="approve" label="Approve" icon={Check} /> : null}
        {can.publish ? <WorkflowButton id={id} action="publish" label="Publish" icon={Globe} primary /> : null}
        {can.archive ? <WorkflowButton id={id} action="archive" label="Archive" icon={Archive} /> : null}
      </div>
      {!perms.includes("help.article.publish") ? (
        <p className="mt-2 text-[13px] text-[#8A82A0]">Your role can edit and review but not publish — a publisher (Marketing or Platform admin) completes publishing.</p>
      ) : null}

      {/* Version history */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-[#1C1733]"><History className="size-4" aria-hidden /> Version history</h2>
        <div className="overflow-hidden rounded-[14px] border border-[#EFEAF8] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#8A82A0]">
              <tr><th className="px-4 py-2.5">v</th><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">By</th><th className="px-4 py-2.5"></th></tr>
            </thead>
            <tbody>
              {[...versions].reverse().map((v) => (
                <tr key={v.version} className="border-b border-[#F3F0FA] last:border-0">
                  <td className="px-4 py-2.5 font-mono">{v.version}</td>
                  <td className="px-4 py-2.5 text-[#3A3553]">{v.action}</td>
                  <td className="px-4 py-2.5 text-[#5B5470]">{v.status.replace("_", " ")}</td>
                  <td className="px-4 py-2.5 text-[#8A82A0]">{v.actorRole}</td>
                  <td className="px-4 py-2.5 text-right">
                    {perms.includes("help.article.update") && v.version !== draft.version ? (
                      <form action={restoreAction} className="inline">
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="version" value={v.version} />
                        <button type="submit" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary hover:underline"><RotateCcw className="size-3.5" aria-hidden /> Restore</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function WorkflowButton({ id, action, label, icon: Icon, primary }: { id: string; action: string; label: string; icon: React.ElementType; primary?: boolean }) {
  return (
    <form action={workflowAction} className="inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="action" value={action} />
      <button type="submit" className={`inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold ${primary ? "bg-gradient-primary text-white shadow-purple" : "border border-[#E6E0F4] text-[#3A3553] hover:border-primary hover:text-primary"}`}>
        <Icon className="size-4" aria-hidden /> {label}
      </button>
    </form>
  );
}
