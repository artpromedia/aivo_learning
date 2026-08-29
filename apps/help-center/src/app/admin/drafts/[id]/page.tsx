import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Send, Check, Globe, Archive, RotateCcw, History } from "lucide-react";
import { getSession } from "@/lib/auth";
import { helpPermissionsFor } from "@/lib/admin/permissions";
import { getDraft, getVersions } from "@/lib/admin/content-service";
import { getCategoryById } from "@/content/categories";
import { workflowAction, restoreAction } from "../../actions";
import { adminErrorText } from "../../errors";
import { statusLabel, versionActionLabel } from "../../status-label";

const MSG_KEYS = {
  created: "msgCreated",
  submit: "msgSubmit",
  approve: "msgApprove",
  publish: "msgPublish",
  archive: "msgArchive",
  restored: "msgRestored",
} as const;

export default async function DraftDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { id } = await params;
  const { msg, error } = await searchParams;
  const draft = await getDraft(id);
  if (!draft) notFound();
  const t = await getTranslations("admin.draft");
  const tStatus = await getTranslations("admin.status");
  const tErrors = await getTranslations("admin.errors");
  const errorText = adminErrorText(tErrors, error);
  const msgText = msg ? t(MSG_KEYS[msg as keyof typeof MSG_KEYS] ?? "msgDone") : null;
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
      <Link href="/admin/articles" className="text-sm font-bold text-[#5B5470] hover:text-primary">{t("back")}</Link>

      {msgText ? <div role="status" className="mt-3 rounded-[12px] border border-[#D6F0E2] bg-[#F1FBF6] px-4 py-3 text-sm font-semibold text-[#15803D]">{msgText}</div> : null}
      {errorText ? <div role="alert" className="mt-3 rounded-[12px] border border-[#FBD5D5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-error">{errorText}</div> : null}

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#1C1733]">{draft.title}</h1>
          <p className="mt-1 font-mono text-[13px] text-[#6B6485]" dir="ltr">/{draft.slug} · v{draft.version} · {getCategoryById(draft.categoryId)?.title ?? draft.categoryId}</p>
        </div>
        <span className="rounded-pill bg-[#F3EEFE] px-3 py-1 text-[13px] font-bold text-primary">{statusLabel(tStatus, draft.status)}</span>
      </div>

      <p className="mt-3 text-[15px] text-[#5B5470]">{draft.summary}</p>
      <div className="mt-4 rounded-[14px] border border-[#EFEAF8] bg-white p-5 text-[15px] leading-relaxed text-[#3A3553] whitespace-pre-wrap">{draft.body}</div>

      {/* Workflow actions */}
      <div className="mt-6 flex flex-wrap gap-2">
        {can.submit ? <WorkflowButton id={id} action="submit" label={t("submit")} icon={Send} /> : null}
        {can.approve ? <WorkflowButton id={id} action="approve" label={t("approve")} icon={Check} /> : null}
        {can.publish ? <WorkflowButton id={id} action="publish" label={t("publish")} icon={Globe} primary /> : null}
        {can.archive ? <WorkflowButton id={id} action="archive" label={t("archive")} icon={Archive} /> : null}
      </div>
      {!perms.includes("help.article.publish") ? (
        <p className="mt-2 text-[13px] text-[#6B6485]">{t("publisherNote")}</p>
      ) : null}

      {/* Version history */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-[#1C1733]"><History className="size-4" aria-hidden /> {t("versionHistory")}</h2>
        <div className="overflow-hidden rounded-[14px] border border-[#EFEAF8] bg-white">
          <table className="w-full text-start text-[14px]">
            <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#6B6485]">
              <tr><th className="px-4 py-2.5 text-start">{t("colVersion")}</th><th className="px-4 py-2.5 text-start">{t("colAction")}</th><th className="px-4 py-2.5 text-start">{t("colStatus")}</th><th className="px-4 py-2.5 text-start">{t("colBy")}</th><th className="px-4 py-2.5"></th></tr>
            </thead>
            <tbody>
              {[...versions].reverse().map((v) => (
                <tr key={v.version} className="border-b border-[#F3F0FA] last:border-0">
                  <td className="px-4 py-2.5 font-mono">{v.version}</td>
                  <td className="px-4 py-2.5 text-[#3A3553]">{versionActionLabel(t, v.action)}</td>
                  <td className="px-4 py-2.5 text-[#5B5470]">{statusLabel(tStatus, v.status)}</td>
                  <td className="px-4 py-2.5 text-[#6B6485]">{v.actorRole}</td>
                  <td className="px-4 py-2.5 text-end">
                    {perms.includes("help.article.update") && v.version !== draft.version ? (
                      <form action={restoreAction} className="inline">
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="version" value={v.version} />
                        <button type="submit" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary hover:underline"><RotateCcw className="size-3.5" aria-hidden /> {t("restore")}</button>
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
