/**
 * Atomic curriculum publication — the ONE domain operation behind teacher
 * (family-svc) and district (identity-svc) publishes (syllabus-sync WS5).
 *
 * Everything the two legacy flows did as loose autocommit statements happens
 * here inside a single transaction, serialized by per-scope advisory locks:
 *
 *   validate lifecycle + separation-of-duty + units/objectives/standards
 *   → apply idempotency key → lock (authority, scope, subject)
 *   → supersede prior same-authority assignments (NO one-day overlap:
 *     the previous window ends the day BEFORE the next begins)
 *   → publish/schedule the version → create assignments
 *   → close linked requests → write outbox events → write the audit chain
 *   → commit atomically.
 *
 * Notifications stay OUTSIDE (async after commit) — callers keep their
 * existing email/in-app rails.
 *
 * Date-range model (documented decision): assignment windows remain
 * INCLUSIVE [effective_from, effective_to] as every reader (resolver, hub,
 * coverage SQL) already treats them — but a superseded row now ends on
 * `dayBefore(next.effective_from)`, so two same-authority windows never
 * cover the same date. The historical `effective_to = next.effective_from`
 * overlap is retired.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  curriculumAssignments,
  curriculumObjectiveStandards,
  curriculumRequests,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersions,
  curriculumVersionUnits,
} from "./schema/curriculum-alignment.js";
import { auditEvents } from "./schema/audit.js";
import { appendAudit } from "./audit-append.js";
import { enqueueAdaptiveEvent, type EnqueueAdaptiveEventInput } from "./adaptive-outbox.js";
import { settleCurriculumRevision, type CurriculumDraftRevision } from "./curriculum-revision.js";

export * from "./curriculum-revision.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** brain-svc's pacing worker re-plans the learners an assignment covers. */
export const BRAIN_CURRICULUM_EVENT_PATH = "/api/brain/pacing/internal/curriculum-event";
/** learning-svc's reserve withdraws stored lessons the change makes wrong (CC9, S4). */
export const LEARNING_CURRICULUM_EVENT_PATH = "/api/learning/internal/curriculum-event";
/** The learning-svc twin's key: the brain row keeps its own key, which family-svc's status route reads. */
export const learningCurriculumEventKey = (brainKey: string): string => `learning|${brainKey}`;

/**
 * Enqueue one curriculum assignment event for both consumers, in the caller's
 * transaction. The publishing service's outbox drain delivers both rows
 * (family-svc and identity-svc route `brain-svc` and `learning-svc`).
 */
async function enqueueCurriculumEvent(
  tx: DbLike,
  event: Omit<EnqueueAdaptiveEventInput, "audience" | "targetPath">,
): Promise<void> {
  await enqueueAdaptiveEvent(tx, { ...event, audience: "brain-svc", targetPath: BRAIN_CURRICULUM_EVENT_PATH });
  await enqueueAdaptiveEvent(tx, {
    ...event,
    audience: "learning-svc",
    targetPath: LEARNING_CURRICULUM_EVENT_PATH,
    idempotencyKey: learningCurriculumEventKey(event.idempotencyKey),
  });
}

/** "parent": a guardian's home curriculum for a learner with no school enrollment (D2); ranks below a teacher's plan. */
export type PublicationAuthorityLevel = "teacher" | "district" | "platform" | "parent";

export interface PublicationScope {
  scopeType: "DISTRICT" | "SCHOOL" | "CLASSROOM" | "LEARNER";
  scopeId: string;
  /** Optional scope-owner tenant (e.g. a cross-tenant parent-invited learner). */
  tenantId?: string | null;
}

export interface PublishCurriculumVersionInput {
  versionId: string;
  /** Authenticated actor (route-level authn/authz already done). */
  actorId: string;
  actorRole: string | null;
  /** Tenant the operation runs under; null only for platform publishes. */
  tenantId: string | null;
  scopes: PublicationScope[];
  effectiveFrom: string;
  /** Server-resolved school-local date for scheduling; omitted legacy callers retain UTC. */
  calendarToday?: string;
  effectiveTo?: string | null;
  gradeLevel?: string | null;
  changeSummary?: string | null;
  authorityLevel: PublicationAuthorityLevel;
  /** Stamped on assignment rows ("teacher_publish" | "district_publish"). */
  reason: string;
  /**
   * Publication idempotency key. A replayed request (same key) returns the
   * assignments the first request created — never duplicates. Optional for
   * legacy callers; strongly recommended.
   */
  idempotencyKey?: string | null;
  /** Version statuses this caller's policy allows publishing from. */
  publishableStatuses: readonly string[];
  /**
   * Link an ALREADY-PUBLISHED version to further scopes (teacher
   * syllabus-link) through this same transaction: scope lock, supersede,
   * assignment, outbox and audit are identical to a publish, but the
   * immutable version row is never rewritten (it must already be PUBLISHED;
   * the replaced version stays PUBLISHED and linkable), a live assignment of
   * the same version on a scope is reused whatever its window start, a live
   * assignment with no recorded authority is replaced like a same-authority
   * one, and — with `rejectOtherAuthority` — a live assignment of another
   * (higher) authority level on a target scope fails `authority_conflict`
   * UNDER the scope lock before anything is written.
   */
  linkExisting?: { rejectOtherAuthority: boolean; endedReason?: string } | null;
  acceptUnverifiedStandards?: boolean;
  separationOfDuty?: {
    /** Approve-and-publish by the same actor requires acknowledgement. */
    require: boolean;
    secondApprovalAcknowledged?: boolean;
  };
  /**
   * Close linked curriculum_requests (teacher flow): open requests from
   * these learners for this subject+teacher move to PUBLISHED.
   */
  closeRequestsFor?: { teacherUserId: string; learnerIds: string[] } | null;
  /** For the audit row. */
  requestContext?: { ip?: string | null; userAgent?: string | null };
  sourceService: string;
  auditEventType?: string;
  /**
   * SG05: the draft revision the actor reviewed. Compared with the stored
   * revision INSIDE the publication transaction (the version row is locked),
   * so a save that landed after the review can never be published unseen.
   * Omitted by legacy callers: the publish is then audited as unbound.
   */
  expectedRevision?: number | null;
}

export type PublishFailureCode =
  | "version_not_found"
  | "already_published"
  | "not_publishable"
  | "second_approval_required"
  | "no_units"
  | "invalid_standards"
  | "unverified_standards"
  | "invalid_effective_window"
  | "no_scopes"
  | "revision_conflict"
  | "authority_conflict";

export interface PublishFailure {
  ok: false;
  code: PublishFailureCode;
  message: string;
  invalidCodes?: string[];
  pendingCodes?: string[];
  /** Set on `revision_conflict`: the revision the stored content is at. */
  currentRevision?: CurriculumDraftRevision;
  /** `authority_conflict`: the authority level that holds the scope. */
  conflictAuthorityLevel?: string;
}

export interface PublishSuccess {
  ok: true;
  versionId: string;
  assignmentIds: string[];
  /** Scopes that already carried this exact live assignment (idempotent). */
  alreadyAssigned: Array<{ scopeType: string; scopeId: string; assignmentId: string }>;
  supersededVersionIds: string[];
  endedAssignmentIds: string[];
  scheduled: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** True when the whole request was an idempotency-key replay. */
  idempotentReplay: boolean;
  /** The exact draft revision that was published (absent on a replay). */
  revision?: CurriculumDraftRevision;
}

export type PublishOutcome = PublishSuccess | PublishFailure;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LIVE_STATUSES = ["active", "scheduled"] as const;

/** The calendar day before an ISO date (UTC-stable civil-date math). */
export function dayBefore(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function fail(code: PublishFailureCode, message: string, extra?: Partial<PublishFailure>): PublishFailure {
  return { ok: false, code, message, ...extra };
}

/** Deterministic advisory-lock key per (tenant, scope, subject). */
function lockKey(tenantId: string | null, scope: PublicationScope, subject: string): string {
  return `curriculum-publish|${tenantId ?? "platform"}|${scope.scopeType}|${scope.scopeId}|${subject}`;
}

function assignmentIdemKey(base: string, scope: PublicationScope): string {
  return `${base}|${scope.scopeType}|${scope.scopeId}`.slice(0, 160);
}

/**
 * Publish (or schedule) a curriculum version to a set of scopes, atomically.
 *
 * Route responsibilities that stay with the caller: authentication, role
 * checks, scope-membership authorization (accepted teacher relationships,
 * classroom ownership, district RBAC), and post-commit notifications.
 */
export async function publishCurriculumVersion(
  db: DbLike,
  input: PublishCurriculumVersionInput,
): Promise<PublishOutcome> {
  if (input.scopes.length === 0) {
    return fail("no_scopes", "Select at least one scope to publish to");
  }
  if (!ISO_DATE.test(input.effectiveFrom)) {
    return fail("invalid_effective_window", "effectiveFrom must be YYYY-MM-DD");
  }
  if (input.calendarToday !== undefined && !ISO_DATE.test(input.calendarToday)) {
    return fail("invalid_effective_window", "calendarToday must be YYYY-MM-DD");
  }
  const effectiveTo =
    typeof input.effectiveTo === "string" && ISO_DATE.test(input.effectiveTo)
      ? input.effectiveTo
      : null;
  if (effectiveTo && effectiveTo <= input.effectiveFrom) {
    return fail("invalid_effective_window", "effectiveTo must be after effectiveFrom");
  }

  return await db.transaction(async (tx: DbLike): Promise<PublishOutcome> => {
    // ---- Serialize per affected (tenant, scope, subject) ------------------
    // Locks are taken in sorted order so two multi-scope publishes cannot
    // deadlock; xact-scoped so COMMIT/ROLLBACK releases them.
    const [versionRow] = await tx
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, input.versionId))
      .for("update");
    if (!versionRow) return fail("version_not_found", "Version not found");
    if (input.tenantId !== null && versionRow.tenantId !== null && versionRow.tenantId !== input.tenantId) {
      // Tenant isolation: a caller can never publish another tenant's version.
      return fail("version_not_found", "Version not found");
    }
    const subject: string = versionRow.subject;
    const scopeTenantOf = (s: PublicationScope): string | null =>
      s.tenantId !== undefined ? s.tenantId : (input.tenantId ?? versionRow.tenantId ?? null);
    const keys = input.scopes.map((s) => lockKey(scopeTenantOf(s), s, subject)).sort();
    for (const key of keys) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`);
    }

    // ---- Idempotency replay ----------------------------------------------
    if (input.idempotencyKey) {
      const idemKeys = input.scopes.map((s) => assignmentIdemKey(input.idempotencyKey!, s));
      const existing = await tx
        .select()
        .from(curriculumAssignments)
        .where(inArray(curriculumAssignments.idempotencyKey, idemKeys));
      if (existing.length > 0) {
        return {
          ok: true,
          versionId: input.versionId,
          assignmentIds: existing.map((a: { id: string }) => a.id),
          alreadyAssigned: existing.map((a: { scopeType: string; scopeId: string; id: string }) => ({
            scopeType: a.scopeType,
            scopeId: a.scopeId,
            assignmentId: a.id,
          })),
          supersededVersionIds: [],
          endedAssignmentIds: [],
          scheduled: existing.some((a: { status: string }) => a.status === "scheduled"),
          effectiveFrom: input.effectiveFrom,
          effectiveTo,
          idempotentReplay: true,
        };
      }
    }

    // ---- Lifecycle + separation of duty ----------------------------------
    if (input.linkExisting && versionRow.status !== "PUBLISHED") {
      // A link never publishes: the human publication gate stays upstream.
      return fail("not_publishable", `Only a published version can be linked (this one is ${versionRow.status}).`);
    }
    if (!input.publishableStatuses.includes(versionRow.status)) {
      if (versionRow.status === "PUBLISHED") {
        return fail("already_published", "Version is already published");
      }
      return fail(
        "not_publishable",
        `A ${versionRow.status} version cannot be published — review it first.`,
      );
    }
    // ---- Exact revision (SG05) --------------------------------------------
    // The row is locked, and every revision-aware save takes the same lock,
    // so the content read below is the content this transaction publishes.
    // Content an untracked writer changed since the last recorded revision
    // advances the revision first — a caller naming the old one is refused.
    // A link acts on a version that is already PUBLISHED: its revision and
    // hash are the publication receipt, so they are read, never recorded or
    // advanced here (the version row is not rewritten by a link).
    const settled = await settleCurriculumRevision(tx, versionRow, {
      bump: false,
      frozen: Boolean(input.linkExisting),
    });
    if (
      input.expectedRevision !== undefined &&
      input.expectedRevision !== null &&
      input.expectedRevision !== settled.revision.number
    ) {
      return fail(
        "revision_conflict",
        "This draft changed after you reviewed it. Review the current content before publishing.",
        { currentRevision: settled.revision },
      );
    }

    if (input.separationOfDuty?.require) {
      const sameActor = versionRow.approvedBy != null && versionRow.approvedBy === input.actorId;
      if (sameActor && input.separationOfDuty.secondApprovalAcknowledged !== true) {
        return fail(
          "second_approval_required",
          "You approved this version. Publishing also requires a second admin, or an explicit second-approval acknowledgement.",
        );
      }
    }

    // ---- Units / objectives / standards gates ----------------------------
    // (A link reuses a version that already passed these gates when a human
    // published it; publication, not linking, is where content is judged.)
    let unverifiedStandardsAccepted = false;
    if (!input.linkExisting) {
      const units = await tx
        .select({ id: curriculumVersionUnits.id })
        .from(curriculumVersionUnits)
        .where(eq(curriculumVersionUnits.versionId, input.versionId));
      if (units.length === 0) {
        return fail("no_units", "A version with no units cannot teach");
      }
      const unitIds = units.map((u: { id: string }) => u.id);
      const objectives = await tx
        .select({ id: curriculumUnitObjectives.id })
        .from(curriculumUnitObjectives)
        .where(inArray(curriculumUnitObjectives.unitId, unitIds));
      const objectiveIds = objectives.map((o: { id: string }) => o.id);
      const standards =
        objectiveIds.length > 0
          ? await tx
              .select({
                code: curriculumObjectiveStandards.standardCode,
                validationStatus: curriculumObjectiveStandards.validationStatus,
              })
              .from(curriculumObjectiveStandards)
              .where(inArray(curriculumObjectiveStandards.objectiveId, objectiveIds))
          : [];
      const invalid = standards.filter((s: { validationStatus: string }) => s.validationStatus === "invalid");
      if (invalid.length > 0) {
        return fail("invalid_standards", "Invalid standard codes block publication — fix or remove them.", {
          invalidCodes: invalid.map((s: { code: string }) => s.code),
        });
      }
      const pending = standards.filter((s: { validationStatus: string }) => s.validationStatus === "pending");
      if (pending.length > 0 && input.acceptUnverifiedStandards !== true) {
        return fail(
          "unverified_standards",
          "Some standard codes are not yet verified against the catalogue.",
          { pendingCodes: pending.map((s: { code: string }) => s.code) },
        );
      }
      unverifiedStandardsAccepted = pending.length > 0;
    }

    const now = new Date();
    const today = input.calendarToday ?? todayIsoUtc();
    const scheduled = input.effectiveFrom > today;

    // ---- Supersede prior same-authority live assignments ------------------
    const scopeIds = input.scopes.map((s) => s.scopeId);
    const prior = await tx
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          inArray(curriculumAssignments.scopeId, scopeIds),
          eq(curriculumAssignments.subject, subject),
          inArray(curriculumAssignments.status, [...LIVE_STATUSES]),
        ),
      )
      .for("update");

    const scopePairs = new Set(input.scopes.map((s) => `${s.scopeType}|${s.scopeId}`));
    const scopeTenants = new Map<string, string | null>(
      input.scopes.map((s) => [`${s.scopeType}|${s.scopeId}`, scopeTenantOf(s)]),
    );
    if (input.linkExisting?.rejectOtherAuthority) {
      // Checked under the scope lock and BEFORE any write: a mandate that
      // landed between the caller's read and this transaction is still seen.
      for (const row of prior) {
        const scopeKey = `${row.scopeType}|${row.scopeId}`;
        if (!scopePairs.has(scopeKey)) continue;
        const expectedTenant = scopeTenants.get(scopeKey) ?? input.tenantId;
        if (expectedTenant !== null && row.tenantId !== null && row.tenantId !== expectedTenant) continue;
        const level =
          row.authorityLevel ??
          (row.reason === "teacher_publish" ? "teacher" : row.reason === "district_publish" ? "district" : null);
        if (level && level !== input.authorityLevel && level !== "unknown") {
          return fail("authority_conflict", `A live ${level}-level assignment holds this scope for ${subject}.`, {
            conflictAuthorityLevel: level,
          });
        }
      }
    }
    const alreadyAssigned: PublishSuccess["alreadyAssigned"] = [];
    const endedAssignmentIds: string[] = [];
    const supersededVersionIds = new Set<string>();
    const supersededEvents: Array<Record<string, unknown>> = [];

    for (const row of prior) {
      const scopeKey = `${row.scopeType}|${row.scopeId}`;
      if (!scopePairs.has(scopeKey)) continue;
      // Tenant guard: never touch another tenant's rows even on scope-id
      // collision.
      const expectedTenant = scopeTenants.get(scopeKey) ?? input.tenantId;
      if (expectedTenant !== null && row.tenantId !== null && row.tenantId !== expectedTenant) continue;
      // Exact duplicate: same version, same scope, same window start →
      // idempotent success for that scope, no new row.
      if (
        row.curriculumVersionId === input.versionId &&
        (row.effectiveFrom === input.effectiveFrom || Boolean(input.linkExisting))
      ) {
        alreadyAssigned.push({ scopeType: row.scopeType, scopeId: row.scopeId, assignmentId: row.id });
        continue;
      }
      // Authority policy: a publish supersedes ONLY assignments of its own
      // authority level, preserving legitimate cross-level precedence
      // (teacher over district) that the resolver arbitrates read-side.
      const rowAuthority =
        row.authorityLevel ??
        (row.reason === "teacher_publish" ? "teacher" : row.reason === "district_publish" ? "district" : null);
      const unowned = rowAuthority === null || rowAuthority === "unknown";
      if (rowAuthority !== input.authorityLevel && !(input.linkExisting && unowned)) continue;
      const endedReason = scheduled
        ? "superseded_by_scheduled_version"
        : (input.linkExisting?.endedReason ?? "superseded_by_new_version");

      const newEnd = dayBefore(input.effectiveFrom);
      if (scheduled) {
        // Future cutover: the prior assignment keeps teaching until the day
        // before the new window opens — status stays live, only the window
        // shortens. No gap, no overlap, no ambiguity at the boundary.
        await tx
          .update(curriculumAssignments)
          .set({ effectiveTo: newEnd, updatedAt: now })
          .where(eq(curriculumAssignments.id, row.id));
      } else {
        await tx
          .update(curriculumAssignments)
          .set({
            status: "ended",
            effectiveTo: newEnd,
            endedBy: input.actorId,
            endedReason,
            updatedAt: now,
          })
          .where(eq(curriculumAssignments.id, row.id));
        endedAssignmentIds.push(row.id);
      }
      if (row.curriculumVersionId !== input.versionId) {
        supersededVersionIds.add(row.curriculumVersionId);
      }
      supersededEvents.push({
        assignmentId: row.id,
        curriculumVersionId: row.curriculumVersionId,
        tenantId: row.tenantId ?? null,
        scopeType: row.scopeType,
        scopeId: row.scopeId,
        subject,
        effectiveFrom: row.effectiveFrom,
        effectiveTo: newEnd,
        authorityLevel: rowAuthority ?? "unknown",
        endedReason,
      });
    }

    // ---- Publish the version ---------------------------------------------
    // A link reuses the published version as it stands (immutable row).
    if (!input.linkExisting) {
      await tx
        .update(curriculumVersions)
        .set({
          status: "PUBLISHED",
          publishedAt: versionRow.publishedAt ?? now,
          publishedBy: versionRow.publishedBy ?? input.actorId,
          approvedAt: versionRow.approvedAt ?? now,
          approvedBy: versionRow.approvedBy ?? input.actorId,
          effectiveFrom: input.effectiveFrom,
          effectiveTo,
          changeSummary: input.changeSummary
            ? String(input.changeSummary).slice(0, 2000)
            : versionRow.changeSummary,
          supersedesVersionId:
            versionRow.supersedesVersionId ??
            (supersededVersionIds.size === 1 ? [...supersededVersionIds][0] : null),
          updatedAt: now,
        })
        .where(eq(curriculumVersions.id, input.versionId));
    }

    // ---- Create assignments ----------------------------------------------
    const createdIds: string[] = [];
    const createdEvents: Array<Record<string, unknown>> = [];
    for (const scope of input.scopes) {
      if (alreadyAssigned.some((a) => a.scopeType === scope.scopeType && a.scopeId === scope.scopeId)) {
        continue;
      }
      const scopeTenant = scopeTenantOf(scope);
      const [asg] = await tx
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: input.versionId,
          tenantId: scopeTenant,
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
          subject,
          gradeLevel: input.gradeLevel ?? versionRow.gradeLevel ?? null,
          effectiveFrom: input.effectiveFrom,
          effectiveTo,
          status: scheduled ? "scheduled" : "active",
          assignedBy: input.actorId,
          reason: input.reason,
          authorityLevel: input.authorityLevel,
          idempotencyKey: input.idempotencyKey ? assignmentIdemKey(input.idempotencyKey, scope) : null,
        })
        .returning({ id: curriculumAssignments.id });
      createdIds.push(asg.id);
      createdEvents.push({
        assignmentId: asg.id,
        curriculumVersionId: input.versionId,
        tenantId: scopeTenant,
        scopeType: scope.scopeType,
        scopeId: scope.scopeId,
        subject,
        gradeLevel: input.gradeLevel ?? versionRow.gradeLevel ?? null,
        effectiveFrom: input.effectiveFrom,
        effectiveTo,
        authorityLevel: input.authorityLevel,
      });
    }

    // ---- Supersede orphaned published versions (tenant-scoped) ------------
    // (A link replaces a scope's source; it is not a revision of the version
    // it replaced, which stays PUBLISHED and linkable.)
    for (const oldVersionId of input.linkExisting ? [] : supersededVersionIds) {
      const remaining = await tx
        .select({ id: curriculumAssignments.id })
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.curriculumVersionId, oldVersionId),
            inArray(curriculumAssignments.status, [...LIVE_STATUSES]),
          ),
        );
      if (remaining.length === 0) {
        await tx
          .update(curriculumVersions)
          .set({ status: "SUPERSEDED", updatedAt: now })
          .where(and(eq(curriculumVersions.id, oldVersionId), eq(curriculumVersions.status, "PUBLISHED")));
      }
    }

    // ---- Close linked requests -------------------------------------------
    if (input.closeRequestsFor && input.closeRequestsFor.learnerIds.length > 0) {
      const linked = await tx
        .select()
        .from(curriculumRequests)
        .where(
          and(
            eq(curriculumRequests.teacherUserId, input.closeRequestsFor.teacherUserId),
            eq(curriculumRequests.subject, subject),
            inArray(curriculumRequests.status, ["ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"]),
            inArray(curriculumRequests.learnerId, input.closeRequestsFor.learnerIds),
          ),
        );
      for (const req of linked) {
        const events = Array.isArray(req.statusEvents) ? req.statusEvents : [];
        await tx
          .update(curriculumRequests)
          .set({
            status: "PUBLISHED",
            linkedVersionId: input.versionId,
            statusEvents: [
              ...events,
              { at: now.toISOString(), from: req.status, to: "PUBLISHED", actorId: input.actorId },
            ],
            updatedAt: now,
          })
          .where(eq(curriculumRequests.id, req.id));
      }
    }

    // ---- Outbox events (same transaction — event iff commit) --------------
    const eventBase = input.idempotencyKey ?? `publish|${input.versionId}|${input.effectiveFrom}`;
    for (const ev of createdEvents) {
      await enqueueCurriculumEvent(tx, {
        tenantId: (ev.tenantId as string | null) ?? null,
        eventType: scheduled ? "curriculum.assignment.scheduled" : "curriculum.assignment.published",
        aggregateType: "curriculum_assignment",
        aggregateId: String(ev.assignmentId),
        payload: ev,
        sourceService: input.sourceService,
        idempotencyKey: `curriculum-assignment-live|${ev.assignmentId}`,
      });
    }
    for (const ev of supersededEvents) {
      await enqueueCurriculumEvent(tx, {
        tenantId: (ev.tenantId as string | null) ?? null,
        eventType: "curriculum.assignment.superseded",
        aggregateType: "curriculum_assignment",
        aggregateId: String(ev.assignmentId),
        payload: ev,
        sourceService: input.sourceService,
        idempotencyKey: `curriculum-assignment-superseded|${ev.assignmentId}|${eventBase}`,
      });
    }

    // ---- Audit chain (inside the transaction — atomic with the change) ----
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: input.tenantId ?? versionRow.tenantId ?? null,
      userId: input.actorId,
      onBehalfOfId: null,
      eventType: input.auditEventType ?? "CURRICULUM_VERSION_PUBLISHED",
      resourceType: "curriculum",
      resourceId: input.versionId,
      details: {
        callerRole: input.actorRole,
        scopes: input.scopes,
        subject,
        effectiveFrom: input.effectiveFrom,
        effectiveTo,
        scheduled,
        assignmentIds: createdIds,
        alreadyAssigned,
        endedAssignmentIds,
        supersededVersionIds: [...supersededVersionIds],
        authorityLevel: input.authorityLevel,
        idempotencyKey: input.idempotencyKey ?? null,
        unverifiedStandardsAccepted,
        revision: settled.revision.number,
        contentHash: settled.revision.hash,
        revisionBound: input.expectedRevision !== undefined && input.expectedRevision !== null,
        validatedRevision: settled.validatedRevision,
        ...(input.linkExisting ? { linkedExistingVersion: true } : {}),
      },
      ipAddress: input.requestContext?.ip ?? null,
      userAgent: input.requestContext?.userAgent ?? null,
    });

    return {
      ok: true,
      versionId: input.versionId,
      assignmentIds: createdIds,
      alreadyAssigned,
      supersededVersionIds: [...supersededVersionIds],
      endedAssignmentIds,
      scheduled,
      effectiveFrom: input.effectiveFrom,
      effectiveTo,
      idempotentReplay: false,
      revision: settled.revision,
    };
  });
}

/**
 * Atomically end every live assignment of a version and archive/end it —
 * the shared rollback/archive primitive (teacher archive, district end).
 */
export async function endCurriculumAssignments(
  db: DbLike,
  input: {
    actorId: string;
    actorRole: string | null;
    tenantId: string | null;
    /** End all live assignments for this version… */
    versionId?: string;
    /** …or exactly this assignment. */
    assignmentId?: string;
    endedReason: string;
    archiveVersion?: boolean;
    sourceService: string;
    requestContext?: { ip?: string | null; userAgent?: string | null };
  },
): Promise<{ ok: true; endedAssignmentIds: string[] } | { ok: false; code: "not_found" }> {
  return await db.transaction(async (tx: DbLike) => {
    const now = new Date();
    const today = todayIsoUtc();
    const where = input.assignmentId
      ? eq(curriculumAssignments.id, input.assignmentId)
      : and(
          eq(curriculumAssignments.curriculumVersionId, input.versionId ?? ""),
          inArray(curriculumAssignments.status, [...LIVE_STATUSES]),
        );
    const rows = await tx.select().from(curriculumAssignments).where(where).for("update");
    const live = rows.filter(
      (r: { status: string; tenantId: string | null }) =>
        (LIVE_STATUSES as readonly string[]).includes(r.status) &&
        (input.tenantId === null || r.tenantId === null || r.tenantId === input.tenantId),
    );
    if (live.length === 0 && input.assignmentId) return { ok: false as const, code: "not_found" as const };
    const endedIds: string[] = [];
    for (const row of live) {
      await tx
        .update(curriculumAssignments)
        .set({
          status: "ended",
          effectiveTo: today,
          endedBy: input.actorId,
          endedReason: input.endedReason,
          updatedAt: now,
        })
        .where(eq(curriculumAssignments.id, row.id));
      endedIds.push(row.id);
      await enqueueCurriculumEvent(tx, {
        tenantId: row.tenantId ?? null,
        eventType: "curriculum.assignment.ended",
        aggregateType: "curriculum_assignment",
        aggregateId: row.id,
        payload: {
          assignmentId: row.id,
          curriculumVersionId: row.curriculumVersionId,
          tenantId: row.tenantId ?? null,
          scopeType: row.scopeType,
          scopeId: row.scopeId,
          subject: row.subject,
          effectiveFrom: row.effectiveFrom,
          effectiveTo: today,
          authorityLevel: row.authorityLevel ?? "unknown",
          endedReason: input.endedReason,
        },
        sourceService: input.sourceService,
        idempotencyKey: `curriculum-assignment-ended|${row.id}`,
      });
    }
    if (input.archiveVersion && input.versionId) {
      await tx
        .update(curriculumVersions)
        .set({ status: "ARCHIVED", updatedAt: now })
        .where(eq(curriculumVersions.id, input.versionId));
    }
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: input.tenantId,
      userId: input.actorId,
      onBehalfOfId: null,
      eventType: "CURRICULUM_ASSIGNMENT_ENDED",
      resourceType: "curriculum",
      resourceId: input.versionId ?? input.assignmentId ?? "",
      details: {
        callerRole: input.actorRole,
        endedAssignmentIds: endedIds,
        endedReason: input.endedReason,
        archivedVersion: Boolean(input.archiveVersion),
      },
      ipAddress: input.requestContext?.ip ?? null,
      userAgent: input.requestContext?.userAgent ?? null,
    });
    return { ok: true as const, endedAssignmentIds: endedIds };
  });
}

/** Re-export used by callers that verify source eligibility before publish. */
export { curriculumSources };
