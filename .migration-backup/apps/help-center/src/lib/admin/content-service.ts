/**
 * Admin content workflow service. Manages article DRAFTS with a draft → in_review
 * → published → archived lifecycle, full version history, RBAC on every mutation,
 * audit events, and search-index invalidation on publish.
 *
 * It is backed by the durable store: each mutation appends the new draft state to
 * `help_drafts` (last-write-wins per id = current state) and a snapshot to
 * `help_article_versions` (the append log = the version history). In production
 * these map to the Postgres help_articles / help_article_versions tables; the
 * contract is identical.
 */
import { appendRecord, readRecords } from "@/lib/store";
import { hasDb } from "@/lib/db/client";
import { dbSnapshotDraft, dbListDrafts, dbGetVersions } from "@/lib/db/repos";
import { emitAudit } from "@/lib/audit";
import { invalidateSearchIndex } from "@/lib/search";
import { hasHelpPermission, type HelpPermission } from "./permissions";
import type { AivoRole } from "@/lib/auth";
import type { HelpAudience, HelpStatus } from "@/content/types";

export interface Actor { userId: string; role: AivoRole; now: string; uuid: string }

export interface DraftRecord {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  categoryId: string;
  audiences: HelpAudience[];
  status: HelpStatus;
  version: number;
  approvedBy?: string;
  reviewedAt?: string;
  ownerId: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface VersionRecord {
  articleId: string;
  version: number;
  status: HelpStatus;
  title: string;
  summary: string;
  body: string;
  action: string;
  actorId: string;
  actorRole: string;
  at: string;
}

export class HelpPermissionError extends Error {
  constructor(public permission: HelpPermission) { super(`Missing permission: ${permission}`); this.name = "HelpPermissionError"; }
}
/** Stable, catalog-addressable reasons a workflow mutation can be refused. The admin UI maps
 *  a code to a translated sentence (admin.errors.*) — the English `message` is for logs. */
export const HELP_WORKFLOW_ERROR_CODES = [
  "draftNotFound",
  "archivedLocked",
  "submitOnlyDraft",
  "approveOnlyInReview",
  "alreadyPublished",
  "publishNeedsApproval",
  "versionNotFound",
  "generic",
] as const;
export type HelpWorkflowErrorCode = (typeof HELP_WORKFLOW_ERROR_CODES)[number];

export class HelpWorkflowError extends Error {
  constructor(message: string, public readonly code: HelpWorkflowErrorCode = "generic") { super(message); this.name = "HelpWorkflowError"; }
}

function requirePerm(actor: Actor, perm: HelpPermission): void {
  if (!hasHelpPermission(actor.role, perm)) throw new HelpPermissionError(perm);
}

async function snapshot(draft: DraftRecord, action: string, actor: Actor): Promise<void> {
  if (hasDb()) {
    // DB: help_article_versions is the append log (snapshot jsonb = draft state).
    await dbSnapshotDraft(draft, action, actor);
  } else {
    const version: VersionRecord = {
      articleId: draft.id, version: draft.version, status: draft.status,
      title: draft.title, summary: draft.summary, body: draft.body,
      action, actorId: actor.userId, actorRole: actor.role, at: actor.now,
    };
    await appendRecord("help_article_versions", version as unknown as Record<string, unknown>);
    await appendRecord("help_drafts", draft as unknown as Record<string, unknown>);
  }
  await emitAudit({
    action: `help_center.article.${action}`,
    entityType: "help_article",
    entityId: draft.id,
    outcome: "success",
    actorId: actor.userId,
    actorRole: actor.role,
    details: { slug: draft.slug, status: draft.status, version: draft.version },
    occurredAt: actor.now,
  });
}

/** Current state of every draft (last write per id wins). */
export async function listDrafts(): Promise<DraftRecord[]> {
  if (hasDb()) return dbListDrafts();
  const all = await readRecords<DraftRecord>("help_drafts");
  const byId = new Map<string, DraftRecord>();
  for (const d of all) byId.set(d.id, d);
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDraft(id: string): Promise<DraftRecord | undefined> {
  return (await listDrafts()).find((d) => d.id === id);
}

export async function getVersions(id: string): Promise<VersionRecord[]> {
  if (hasDb()) return dbGetVersions(id);
  return (await readRecords<VersionRecord>("help_article_versions"))
    .filter((v) => v.articleId === id)
    .sort((a, b) => a.version - b.version);
}

export interface NewDraftInput {
  slug: string; title: string; summary: string; body: string;
  categoryId: string; audiences: HelpAudience[];
}

export async function createDraft(input: NewDraftInput, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.create");
  const draft: DraftRecord = {
    id: actor.uuid,
    slug: input.slug,
    title: input.title,
    summary: input.summary,
    body: input.body,
    categoryId: input.categoryId,
    audiences: input.audiences,
    status: "draft",
    version: 1,
    ownerId: actor.userId,
    updatedBy: actor.userId,
    createdAt: actor.now,
    updatedAt: actor.now,
  };
  await snapshot(draft, "created", actor);
  return draft;
}

export async function updateDraft(id: string, patch: Partial<NewDraftInput>, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.update");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  if (current.status === "archived") throw new HelpWorkflowError("Archived articles can't be edited; restore a version first", "archivedLocked");
  const next: DraftRecord = {
    ...current, ...patch,
    version: current.version + 1,
    status: "draft",
    approvedBy: undefined,
    reviewedAt: undefined,
    updatedBy: actor.userId,
    updatedAt: actor.now,
  };
  await snapshot(next, "updated", actor);
  return next;
}

export async function submitForReview(id: string, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.update");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  if (current.status !== "draft") throw new HelpWorkflowError("Only drafts can be submitted for review", "submitOnlyDraft");
  const next = { ...current, status: "in_review" as HelpStatus, version: current.version + 1, updatedBy: actor.userId, updatedAt: actor.now };
  await snapshot(next, "submitted_for_review", actor);
  return next;
}

export async function approve(id: string, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.review");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  if (current.status !== "in_review") throw new HelpWorkflowError("Only in-review articles can be approved", "approveOnlyInReview");
  const next = { ...current, version: current.version + 1, approvedBy: actor.userId, reviewedAt: actor.now, updatedBy: actor.userId, updatedAt: actor.now };
  await snapshot(next, "approved", actor);
  return next;
}

export async function publish(id: string, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.publish");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  if (current.status === "published") throw new HelpWorkflowError("Already published", "alreadyPublished");
  if (!current.approvedBy && current.status !== "in_review") {
    throw new HelpWorkflowError("Submit for review and approve before publishing", "publishNeedsApproval");
  }
  const next = { ...current, status: "published" as HelpStatus, version: current.version + 1, updatedBy: actor.userId, updatedAt: actor.now };
  await snapshot(next, "published", actor);
  invalidateSearchIndex(); // publish invalidates the cache + search index
  return next;
}

export async function archive(id: string, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.archive");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  const next = { ...current, status: "archived" as HelpStatus, version: current.version + 1, updatedBy: actor.userId, updatedAt: actor.now };
  await snapshot(next, "archived", actor);
  invalidateSearchIndex();
  return next;
}

/** Roll back to a prior version's content (creates a new draft version). */
export async function restoreVersion(id: string, version: number, actor: Actor): Promise<DraftRecord> {
  requirePerm(actor, "help.article.update");
  const current = await getDraft(id);
  if (!current) throw new HelpWorkflowError("Draft not found", "draftNotFound");
  const versions = await getVersions(id);
  const target = versions.find((v) => v.version === version);
  if (!target) throw new HelpWorkflowError("Version not found", "versionNotFound");
  const next: DraftRecord = {
    ...current,
    title: target.title, summary: target.summary, body: target.body,
    status: "draft", approvedBy: undefined, reviewedAt: undefined,
    version: current.version + 1, updatedBy: actor.userId, updatedAt: actor.now,
  };
  await snapshot(next, `restored_v${version}`, actor);
  return next;
}
