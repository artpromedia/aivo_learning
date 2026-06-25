"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import * as svc from "@/lib/admin/content-service";
import type { HelpAudience } from "@/content/types";

async function makeActor(): Promise<svc.Actor | null> {
  const s = await getSession();
  if (!s) return null;
  return { userId: s.userId, role: s.role, now: new Date().toISOString(), uuid: randomUUID() };
}

function errMessage(e: unknown): string {
  if (e instanceof svc.HelpPermissionError) return `Not allowed: you don't have ${e.permission}.`;
  if (e instanceof svc.HelpWorkflowError) return e.message;
  return "Something went wrong.";
}

export async function createDraftAction(formData: FormData): Promise<void> {
  const actor = await makeActor();
  if (!actor) redirect("/admin?error=auth");
  const audiences = (formData.getAll("audiences") as string[]).filter(Boolean) as HelpAudience[];
  try {
    const draft = await svc.createDraft(
      {
        slug: String(formData.get("slug") ?? "").trim(),
        title: String(formData.get("title") ?? "").trim(),
        summary: String(formData.get("summary") ?? "").trim(),
        body: String(formData.get("body") ?? "").trim(),
        categoryId: String(formData.get("categoryId") ?? "").trim(),
        audiences: audiences.length ? audiences : ["public"],
      },
      actor!,
    );
    revalidatePath("/admin/articles");
    redirect(`/admin/drafts/${draft.id}?msg=created`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    redirect(`/admin/articles/new?error=${encodeURIComponent(errMessage(e))}`);
  }
}

export async function workflowAction(formData: FormData): Promise<void> {
  const actor = await makeActor();
  if (!actor) redirect("/admin?error=auth");
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action") ?? "");
  try {
    if (action === "submit") await svc.submitForReview(id, actor!);
    else if (action === "approve") await svc.approve(id, actor!);
    else if (action === "publish") await svc.publish(id, actor!);
    else if (action === "archive") await svc.archive(id, actor!);
    revalidatePath(`/admin/drafts/${id}`);
    revalidatePath("/admin/articles");
    redirect(`/admin/drafts/${id}?msg=${action}`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    redirect(`/admin/drafts/${id}?error=${encodeURIComponent(errMessage(e))}`);
  }
}

export async function restoreAction(formData: FormData): Promise<void> {
  const actor = await makeActor();
  if (!actor) redirect("/admin?error=auth");
  const id = String(formData.get("id") ?? "");
  const version = Number(formData.get("version") ?? 0);
  try {
    await svc.restoreVersion(id, version, actor!);
    revalidatePath(`/admin/drafts/${id}`);
    redirect(`/admin/drafts/${id}?msg=restored`);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    redirect(`/admin/drafts/${id}?error=${encodeURIComponent(errMessage(e))}`);
  }
}

/** next/navigation redirect() throws a control-flow error we must re-throw. */
function isRedirectError(e: unknown): boolean {
  return typeof e === "object" && e !== null && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT");
}
