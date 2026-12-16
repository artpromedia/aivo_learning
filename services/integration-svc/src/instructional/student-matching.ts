/**
 * D20 Phase B Proposal 3: Automatic student matching (SIS ID -> email -> existing LTI/roster link)
 * with a tenant-scoped school-admin unmatched / conflict queue (owner choice #4).
 */
import { and, eq } from "drizzle-orm";
import {
  learners,
  integrationRosterMappings,
  studentMatchQueue,
  users,
} from "@aivo/db";

export interface ExternalStudentCandidate {
  externalStudentId: string;
  sisId?: string | null;
  email?: string | null;
  displayName: string;
  schoolId?: string | null;
}

export interface StudentMatchSummary {
  matchedBySisId: number;
  matchedByEmail: number;
  matchedByExistingLink: number;
  queuedUnmatched: number;
  queuedAmbiguous: number;
}

async function upsertStudentRosterMapping(
  db: any,
  connectionId: string,
  externalStudentId: string,
  learnerId: string,
) {
  const existing = await db
    .select({ id: integrationRosterMappings.id })
    .from(integrationRosterMappings)
    .where(
      and(
        eq(integrationRosterMappings.connectionId, connectionId),
        eq(integrationRosterMappings.externalType, "student"),
        eq(integrationRosterMappings.externalId, externalStudentId),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(integrationRosterMappings)
      .set({ aivoId: learnerId, aivoType: "learner", lastSyncedAt: new Date() } as any)
      .where(eq(integrationRosterMappings.id, existing[0].id));
  } else {
    await db.insert(integrationRosterMappings).values({
      connectionId,
      externalType: "student",
      externalId: externalStudentId,
      aivoId: learnerId,
      aivoType: "learner",
    } as any);
  }
}

export async function matchExternalStudents(
  db: any,
  params: {
    tenantId: string;
    connectionId: string;
    provider: string;
    students: ExternalStudentCandidate[];
  },
): Promise<StudentMatchSummary> {
  // Load all learners + users strictly inside params.tenantId (tenant isolation)
  const tenantLearnerRows: Array<{
    learnerId: string;
    userId: string;
    externalId: string | null;
    email: string | null;
    emailVerified: boolean | null;
  }> = await db
    .select({
      learnerId: learners.id,
      userId: users.id,
      externalId: users.externalId,
      email: users.email,
      emailVerified: users.emailVerified,
    })
    .from(learners)
    .innerJoin(
      users,
      and(eq(users.id, learners.userId), eq(users.tenantId, params.tenantId)),
    )
    .where(eq(learners.tenantId, params.tenantId));

  const bySis = new Map<string, string[]>();
  const byEmail = new Map<string, string[]>();
  for (const r of tenantLearnerRows) {
    if (r.externalId && r.externalId.trim()) {
      const k = r.externalId.trim();
      bySis.set(k, [...(bySis.get(k) ?? []), r.learnerId]);
    }
    // B4.2: auto-match by email ONLY when the Aivo user's email is verified.
    if (r.emailVerified === true && r.email && r.email.trim()) {
      const k = r.email.trim().toLowerCase();
      byEmail.set(k, [...(byEmail.get(k) ?? []), r.learnerId]);
    }
  }

  // Load existing roster / LTI links for this connection
  const existingLinks: Array<{ externalId: string; aivoId: string }> = await db
    .select({ externalId: integrationRosterMappings.externalId, aivoId: integrationRosterMappings.aivoId })
    .from(integrationRosterMappings)
    .where(
      and(
        eq(integrationRosterMappings.connectionId, params.connectionId),
        eq(integrationRosterMappings.externalType, "student"),
      ),
    );
  const validLearnerIds = new Set(tenantLearnerRows.map((r) => r.learnerId));
  const linkByExternal = new Map<string, string>();
  for (const l of existingLinks) {
    if (validLearnerIds.has(l.aivoId)) {
      linkByExternal.set(l.externalId, l.aivoId);
    }
  }

  const summary: StudentMatchSummary = {
    matchedBySisId: 0,
    matchedByEmail: 0,
    matchedByExistingLink: 0,
    queuedUnmatched: 0,
    queuedAmbiguous: 0,
  };
  const now = new Date();

  for (const st of params.students) {
    let matchedLearnerId: string | null = null;
    let queueReason: "unmatched" | "ambiguous_sis_id" | "ambiguous_email" | null = null;
    let candidates: string[] = [];

    // 1. Exact unique SIS ID match
    const sis = st.sisId?.trim();
    if (sis) {
      const sisMatches = bySis.get(sis) ?? [];
      if (sisMatches.length === 1) {
        matchedLearnerId = sisMatches[0];
        summary.matchedBySisId++;
      } else if (sisMatches.length > 1) {
        queueReason = "ambiguous_sis_id";
        candidates = sisMatches;
      }
    }

    // 2. Exact unique case-insensitive email match (when SIS ID did not match or collide)
    if (!matchedLearnerId && !queueReason) {
      const em = st.email?.trim().toLowerCase();
      if (em) {
        const emailMatches = byEmail.get(em) ?? [];
        if (emailMatches.length === 1) {
          matchedLearnerId = emailMatches[0];
          summary.matchedByEmail++;
        } else if (emailMatches.length > 1) {
          queueReason = "ambiguous_email";
          candidates = emailMatches;
        }
      }
    }

    // 3. Existing LTI / roster link
    if (!matchedLearnerId && !queueReason) {
      const linked = linkByExternal.get(st.externalStudentId);
      if (linked) {
        matchedLearnerId = linked;
        summary.matchedByExistingLink++;
      }
    }

    if (matchedLearnerId) {
      await upsertStudentRosterMapping(db, params.connectionId, st.externalStudentId, matchedLearnerId);
      await db
        .update(studentMatchQueue)
        .set({
          status: "matched",
          resolvedLearnerId: matchedLearnerId,
          resolvedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(studentMatchQueue.tenantId, params.tenantId),
            eq(studentMatchQueue.connectionId, params.connectionId),
            eq(studentMatchQueue.externalStudentId, st.externalStudentId),
            eq(studentMatchQueue.status, "pending"),
          ),
        );
      continue;
    }

    const reason = queueReason ?? "unmatched";
    if (reason === "unmatched") summary.queuedUnmatched++;
    else summary.queuedAmbiguous++;

    await db
      .insert(studentMatchQueue)
      .values({
        tenantId: params.tenantId,
        connectionId: params.connectionId,
        schoolId: st.schoolId ?? null,
        provider: params.provider,
        externalStudentId: st.externalStudentId,
        externalSisId: st.sisId?.trim() || null,
        externalEmail: st.email?.trim().toLowerCase() || null,
        displayName: st.displayName,
        reason,
        candidateLearnerIds: candidates,
        status: "pending",
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          studentMatchQueue.tenantId,
          studentMatchQueue.connectionId,
          studentMatchQueue.externalStudentId,
        ],
        set: {
          externalSisId: st.sisId?.trim() || null,
          externalEmail: st.email?.trim().toLowerCase() || null,
          displayName: st.displayName,
          reason,
          candidateLearnerIds: candidates,
          status: "pending",
          updatedAt: now,
        },
      });
  }

  return summary;
}

export async function resolveStudentMatchQueueItem(
  db: any,
  params: {
    tenantId: string;
    queueItemId: string;
    actorUserId: string;
    action: "match" | "dismiss";
    learnerId?: string;
    /** When set (e.g. SCHOOL_ADMIN), restrict resolution to queue items in these schools. */
    allowedSchoolIds?: readonly string[];
  },
): Promise<{ ok: true; status: "matched" | "dismissed" } | { ok: false; error: string }> {
  const [item] = await db
    .select()
    .from(studentMatchQueue)
    .where(
      and(
        eq(studentMatchQueue.id, params.queueItemId),
        eq(studentMatchQueue.tenantId, params.tenantId),
      ),
    )
    .limit(1);

  if (!item) return { ok: false, error: "queue_item_not_found" };
  if (
    params.allowedSchoolIds !== undefined &&
    (!item.schoolId || !params.allowedSchoolIds.includes(item.schoolId))
  ) {
    return { ok: false, error: "queue_item_not_found" };
  }

  const now = new Date();
  if (params.action === "dismiss") {
    await db
      .update(studentMatchQueue)
      .set({
        status: "dismissed",
        resolvedByUserId: params.actorUserId,
        resolvedAt: now,
        updatedAt: now,
      })
      .where(and(eq(studentMatchQueue.id, item.id), eq(studentMatchQueue.tenantId, params.tenantId)));
    return { ok: true, status: "dismissed" };
  }

  if (!params.learnerId) return { ok: false, error: "learner_id_required" };
  // Enforce strict tenant isolation on target learner
  const [lr] = await db
    .select({ id: learners.id, schoolId: learners.schoolId })
    .from(learners)
    .where(and(eq(learners.id, params.learnerId), eq(learners.tenantId, params.tenantId)))
    .limit(1);
  if (!lr) return { ok: false, error: "learner_not_in_tenant" };
  // A school-scoped resolver (SCHOOL_ADMIN) may only map a roster entry to a
  // learner in one of its own schools. A learner elsewhere in the tenant, or
  // with no school, answers exactly like an unknown learner and nothing is
  // written, so the refusal does not reveal that the learner exists.
  if (
    params.allowedSchoolIds !== undefined &&
    (!lr.schoolId || !params.allowedSchoolIds.includes(lr.schoolId))
  ) {
    return { ok: false, error: "learner_not_in_tenant" };
  }

  await upsertStudentRosterMapping(db, item.connectionId, item.externalStudentId, lr.id);
  await db
    .update(studentMatchQueue)
    .set({
      status: "matched",
      resolvedLearnerId: lr.id,
      resolvedByUserId: params.actorUserId,
      resolvedAt: now,
      updatedAt: now,
    })
    .where(and(eq(studentMatchQueue.id, item.id), eq(studentMatchQueue.tenantId, params.tenantId)));

  return { ok: true, status: "matched" };
}
