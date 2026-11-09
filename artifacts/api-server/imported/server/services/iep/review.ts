/**
 * Section-level review workflow (ADR 0010, Phase 7).
 *
 * Comments, suggested edits (typed patches), clarification requests, formal
 * change requests (blocking), per-section review marks, and discussion
 * resolution — all version-scoped and relationship-scoped. Accepting a
 * suggested edit applies the typed patch as a NEW immutable version (human
 * edit source), which voids open signature requests automatically.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { advanceWorkflow } from "./approvals";
import { patchSchema, validatePatchAgainstContent, applyPatchToContent, type Patch } from "./patches";
import { createVersion, getVersion, projectVersionToLiveTables, type IepVersionContent } from "./versions";
import { createTask, completeTasks } from "./notify";
import { assertLegacyIepWritesAllowed } from "./cutover";

export const IEP_SECTION_KEYS = [
  "overview", "readiness", "evidence", "plaafp", "goals", "accommodations",
  "services", "monitoring", "meetings", "team_review", "approvals",
  "recommendations", "versions", "activity",
] as const;
export type IepSectionKey = (typeof IEP_SECTION_KEYS)[number];

async function requireTeamMember(db: Db, actor: Actor, profileId: string): Promise<s.IepTeamMemberRow> {
  const [member] = await db
    .select()
    .from(s.iepTeamMembers)
    .where(
      and(
        eq(s.iepTeamMembers.tenantId, actor.tenantId),
        eq(s.iepTeamMembers.profileId, profileId),
        eq(s.iepTeamMembers.personId, actor.id),
        eq(s.iepTeamMembers.active, true),
      ),
    );
  if (!member) throw new Error("not_team_member");
  return member;
}

export interface AddCommentInput {
  versionId: string;
  sectionKey: string;
  itemRef?: string;
  kind: "comment" | "suggest_edit" | "request_clarification" | "change_request";
  body: string;
  suggestedPatch?: unknown;
  parentId?: string;
}

/**
 * Add a review comment / suggested edit / clarification request / change
 * request. Every active team member (including advisory caregivers) may
 * comment; suggested edits require review authority; change requests are
 * BLOCKING until resolved.
 */
export async function addComment(db: Db, actor: Actor, learnerId: string, input: AddCommentInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const body = input.body?.trim();
  if (!body) throw new Error("comment_body_required");
  const version = await getVersion(db, actor.tenantId, input.versionId);
  if (!version || version.learnerId !== learnerId) throw new Error("version_not_found");
  const member = await requireTeamMember(db, actor, version.profileId);

  if (input.kind === "suggest_edit") {
    if (!member.canReview) throw new Error("no_review_authority");
    const patch = patchSchema.parse(input.suggestedPatch);
    const errors = validatePatchAgainstContent(patch, version.content as unknown as IepVersionContent);
    if (errors.length > 0) throw new Error(`suggested_patch_invalid: ${errors.map((e) => e.code).join(", ")}`);
  }
  if (input.kind === "change_request" && member.advisory) {
    // Advisory members comment and advise; formal change requests carry
    // blocking weight and require a non-advisory team role.
    throw new Error("advisory_members_cannot_block");
  }

  const [comment] = await db
    .insert(s.iepComments)
    .values({
      tenantId: actor.tenantId,
      profileId: version.profileId,
      versionId: version.id,
      learnerId,
      sectionKey: input.sectionKey,
      itemRef: input.itemRef ?? "",
      authorId: actor.id,
      authorRole: member.role,
      kind: input.kind,
      body,
      suggestedPatch: input.kind === "suggest_edit" ? (input.suggestedPatch as Record<string, unknown>) : {},
      blocking: input.kind === "change_request",
      parentId: input.parentId ?? "",
    })
    .returning();

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: `iep_${input.kind}`,
    resource: `iep/comment/${comment.id}`,
    subjectId: learnerId,
    details: { sectionKey: input.sectionKey, versionId: version.id },
  });

  if (input.kind === "change_request") {
    await publish(db, {
      type: EVENTS.IEP_CHANGES_REQUESTED,
      tenantId: actor.tenantId,
      subjectId: learnerId,
      source: "iep-review",
      payload: { profileId: version.profileId, versionId: version.id, commentId: comment.id, sectionKey: input.sectionKey },
    });
    // Blocking requests task the case manager / approvers to resolve.
    const team = await db
      .select()
      .from(s.iepTeamMembers)
      .where(and(eq(s.iepTeamMembers.tenantId, actor.tenantId), eq(s.iepTeamMembers.profileId, version.profileId), eq(s.iepTeamMembers.active, true)));
    for (const responder of team.filter((m) => m.canApprove && m.personId !== actor.id)) {
      await createTask(db, {
        tenantId: actor.tenantId,
        assigneeId: responder.personId,
        assigneeRole: responder.role,
        learnerId,
        profileId: version.profileId,
        versionId: version.id,
        sectionKey: input.sectionKey,
        kind: "changes_requested",
        title: `Change requested on ${input.sectionKey}`,
        body: body.slice(0, 300),
        deepLink: `/learners/${learnerId}/iep?section=${input.sectionKey}&comment=${comment.id}`,
        sourceRef: comment.id,
        dedupeKey: `changes_requested:${responder.personId}:${comment.id}`,
      });
    }
    await advanceWorkflow(db, actor.tenantId, version.profileId, { actorId: actor.id, actorRole: actor.role });
  }

  return comment;
}

/**
 * Accept a suggested edit: applies its typed patch as a NEW immutable version
 * (source human_edit — AI authorship of v0 is never touched), projects the
 * result into the live tables, and resolves the comment. Requires review
 * authority; the suggester cannot accept their own edit.
 */
export async function acceptSuggestedEdit(db: Db, actor: Actor, learnerId: string, commentId: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [comment] = await db
    .select()
    .from(s.iepComments)
    .where(and(eq(s.iepComments.tenantId, actor.tenantId), eq(s.iepComments.id, commentId)));
  if (!comment || comment.learnerId !== learnerId) throw new Error("comment_not_found");
  if (comment.kind !== "suggest_edit" || comment.status !== "open") throw new Error("not_an_open_suggested_edit");
  const member = await requireTeamMember(db, actor, comment.profileId);
  if (!member.canReview) throw new Error("no_review_authority");
  if (comment.authorId === actor.id) throw new Error("cannot_accept_own_edit");

  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.id, comment.profileId)));
  if (!profile) throw new Error("iep_not_found");
  const currentVersion = await getVersion(db, actor.tenantId, profile.currentVersionId);
  if (!currentVersion) throw new Error("version_not_found");

  const patch = patchSchema.parse(comment.suggestedPatch) as Patch;
  const content = currentVersion.content as unknown as IepVersionContent;
  const errors = validatePatchAgainstContent(patch, content);
  if (errors.length > 0) throw new Error(`suggested_patch_stale: ${errors.map((e) => e.code).join(", ")}`);

  const amended = applyPatchToContent(content, patch);
  const version = await createVersion(db, {
    tenantId: actor.tenantId,
    profileId: comment.profileId,
    learnerId,
    content: amended,
    source: "human_edit",
    createdByKind: "human",
    createdBy: actor.id,
    changeSummary: `Accepted suggested edit from ${comment.authorRole}: ${comment.body.slice(0, 100)}`,
    evidenceSnapshotId: currentVersion.evidenceSnapshotId,
  });
  await projectVersionToLiveTables(db, actor.tenantId, comment.profileId, learnerId, amended);

  await db
    .update(s.iepComments)
    .set({ status: "accepted", resolvedBy: actor.id, resolvedAt: new Date(), updatedAt: new Date() })
    .where(eq(s.iepComments.id, comment.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "accept_iep_suggested_edit",
    resource: `iep/comment/${comment.id}`,
    subjectId: learnerId,
    details: { newVersionId: version.id },
  });
  return { commentId: comment.id, newVersionId: version.id, versionNumber: version.versionNumber };
}

/** Reject a suggested edit (review authority; audited; comment preserved). */
export async function rejectSuggestedEdit(db: Db, actor: Actor, learnerId: string, commentId: string, reason?: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [comment] = await db
    .select()
    .from(s.iepComments)
    .where(and(eq(s.iepComments.tenantId, actor.tenantId), eq(s.iepComments.id, commentId)));
  if (!comment || comment.learnerId !== learnerId) throw new Error("comment_not_found");
  if (comment.status !== "open") throw new Error("comment_not_open");
  const member = await requireTeamMember(db, actor, comment.profileId);
  if (comment.kind === "suggest_edit" && !member.canReview) throw new Error("no_review_authority");

  await db
    .update(s.iepComments)
    .set({ status: "rejected", resolvedBy: actor.id, resolutionNote: reason?.trim() ?? "", resolvedAt: new Date(), updatedAt: new Date() })
    .where(eq(s.iepComments.id, comment.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "reject_iep_suggested_edit",
    resource: `iep/comment/${comment.id}`,
    subjectId: learnerId,
  });
  return { commentId: comment.id, status: "rejected" as const };
}

/**
 * Resolve a discussion (incl. blocking change requests). Conflict resolution
 * authority per policy: approvers and case managers resolve; the requester may
 * withdraw their own.
 */
export async function resolveComment(db: Db, actor: Actor, learnerId: string, commentId: string, note?: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [comment] = await db
    .select()
    .from(s.iepComments)
    .where(and(eq(s.iepComments.tenantId, actor.tenantId), eq(s.iepComments.id, commentId)));
  if (!comment || comment.learnerId !== learnerId) throw new Error("comment_not_found");
  if (comment.status !== "open") throw new Error("comment_not_open");
  const member = await requireTeamMember(db, actor, comment.profileId);
  const isOwn = comment.authorId === actor.id;
  if (comment.blocking && !isOwn && !member.canApprove) throw new Error("no_resolution_authority");

  await db
    .update(s.iepComments)
    .set({
      status: isOwn && comment.blocking ? "withdrawn" : "resolved",
      resolvedBy: actor.id,
      resolutionNote: note?.trim() ?? "",
      resolvedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(s.iepComments.id, comment.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "resolve_iep_discussion",
    resource: `iep/comment/${comment.id}`,
    subjectId: learnerId,
    details: { blocking: comment.blocking },
  });
  if (comment.blocking) {
    await completeTasks(db, actor.tenantId, {
      learnerId,
      kinds: ["changes_requested"],
      versionId: comment.versionId,
      completedBy: actor.id,
    });
    await advanceWorkflow(db, actor.tenantId, comment.profileId, { actorId: actor.id, actorRole: actor.role });
  }
  return { commentId: comment.id, status: "resolved" as const };
}

/** Mark a section reviewed for a version (idempotent per reviewer+section). */
export async function markSectionReviewed(db: Db, actor: Actor, learnerId: string, versionId: string, sectionKey: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/meetings/:id/decisions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const version = await getVersion(db, actor.tenantId, versionId);
  if (!version || version.learnerId !== learnerId) throw new Error("version_not_found");
  const member = await requireTeamMember(db, actor, version.profileId);
  if (!member.canReview) throw new Error("no_review_authority");

  await db
    .insert(s.iepReviewMarks)
    .values({ tenantId: actor.tenantId, profileId: version.profileId, versionId, sectionKey, reviewerId: actor.id })
    .onConflictDoNothing({ target: [s.iepReviewMarks.versionId, s.iepReviewMarks.sectionKey, s.iepReviewMarks.reviewerId] });
  await db.update(s.iepTeamMembers).set({ lastActivityAt: new Date(), updatedAt: new Date() }).where(eq(s.iepTeamMembers.id, member.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "mark_iep_section_reviewed",
    resource: `iep/version/${versionId}`,
    subjectId: learnerId,
    details: { sectionKey },
  });
  const marks = await db
    .select()
    .from(s.iepReviewMarks)
    .where(and(eq(s.iepReviewMarks.tenantId, actor.tenantId), eq(s.iepReviewMarks.versionId, versionId), eq(s.iepReviewMarks.reviewerId, actor.id)));
  return { versionId, sectionKey, reviewedSections: marks.map((m) => m.sectionKey) };
}

/** Threaded comments for a section/version (relationship-scoped read). */
export async function listComments(db: Db, actor: Actor, learnerId: string, filter: { versionId?: string; sectionKey?: string } = {}) {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const conds = [eq(s.iepComments.tenantId, actor.tenantId), eq(s.iepComments.learnerId, learnerId)];
  if (filter.versionId) conds.push(eq(s.iepComments.versionId, filter.versionId));
  if (filter.sectionKey) conds.push(eq(s.iepComments.sectionKey, filter.sectionKey));
  return db
    .select()
    .from(s.iepComments)
    .where(and(...conds))
    .orderBy(desc(s.iepComments.createdAt));
}
