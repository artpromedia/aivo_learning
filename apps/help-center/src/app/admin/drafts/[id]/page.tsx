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
import { AdminPageHeader, Banner, SectionCard } from "@/components/page-kit";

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
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/admin/articles" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-ink-2 underline-offset-4 hover:text-primary hover:underline">{t("back")}</Link>

      {msgText ? <Banner tone="ok" role="status">{msgText}</Banner> : null}
      {errorText ? <Banner tone="danger" role="alert">{errorText}</Banner> : null}

      <AdminPageHeader title={draft.title} description={draft.summary}>
        <p className="mt-2 font-mono text-sm text-muted" dir="ltr">/{draft.slug} · v{draft.version} · {getCategoryById(draft.categoryId)?.title ?? draft.categoryId}</p>
        <div className="mt-3"><span className="rounded-sm bg-surface-hover px-3 py-1 text-sm font-semibold text-primary">{statusLabel(tStatus, draft.status)}</span></div>
      </AdminPageHeader>

      <SectionCard>
        <div className="whitespace-pre-wrap text-base leading-relaxed text-ink-2">{draft.body}</div>
      </SectionCard>

      {/* Workflow actions */}
      <SectionCard title={t("workflowTitle")} bodyClassName="flex flex-wrap gap-2">
        {can.submit ? <WorkflowButton id={id} action="submit" label={t("submit")} icon={Send} /> : null}
        {can.approve ? <WorkflowButton id={id} action="approve" label={t("approve")} icon={Check} /> : null}
        {can.publish ? <WorkflowButton id={id} action="publish" label={t("publish")} icon={Globe} primary /> : null}
        {can.archive ? <WorkflowButton id={id} action="archive" label={t("archive")} icon={Archive} /> : null}
      </SectionCard>
      {!perms.includes("help.article.publish") ? (
        <p className="mt-2 text-sm text-muted">{t("publisherNote")}</p>
      ) : null}

      {/* Version history */}
      <section className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-ink"><History className="size-4" aria-hidden /> {t("versionHistory")}</h2>
        <div className="overflow-hidden rounded-lg border border-default bg-canvas">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-default bg-surface text-xs font-semibold text-muted">
              <tr><th className="px-4 py-2.5 text-start">{t("colVersion")}</th><th className="px-4 py-2.5 text-start">{t("colAction")}</th><th className="px-4 py-2.5 text-start">{t("colStatus")}</th><th className="px-4 py-2.5 text-start">{t("colBy")}</th><th className="px-4 py-2.5"></th></tr>
            </thead>
            <tbody>
              {[...versions].reverse().map((v) => (
                <tr key={v.version} className="border-b border-surface-hover last:border-0">
                  <td className="px-4 py-2.5 font-mono">{v.version}</td>
                  <td className="px-4 py-2.5 text-ink-2">{versionActionLabel(t, v.action)}</td>
                  <td className="px-4 py-2.5 text-muted">{statusLabel(tStatus, v.status)}</td>
                  <td className="px-4 py-2.5 text-muted">{v.actorRole}</td>
                  <td className="px-4 py-2.5 text-end">
                    {perms.includes("help.article.update") && v.version !== draft.version ? (
                      <form action={restoreAction} className="inline">
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="version" value={v.version} />
                        <button type="submit" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"><RotateCcw className="size-3.5" aria-hidden /> {t("restore")}</button>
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
        <button type="submit" className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-sm px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${primary ? "bg-action text-action-fg hover:bg-action-hover" : "border border-default bg-canvas text-ink-2 hover:border-primary hover:text-primary"}`}>
        <Icon className="size-4" aria-hidden /> {label}
      </button>
    </form>
  );
}
