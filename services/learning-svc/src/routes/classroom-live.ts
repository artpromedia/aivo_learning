/**
 * E3 — Teacher prepare, teach and review (classroom-live/v1,
 * classroom-signals/v1, classroom-review/v1; migration 0327).
 *
 * Authority is re-derived from the canonical roster owners on every request
 * (services/classroom/authority.ts): the teacher of record or an active
 * co-teacher of THIS classroom in the caller's tenant. A client classId,
 * teacherId or the class a UI last selected is never authority, so switching
 * classes cannot carry commands, rosters or private data across.
 *
 * Teach: one live session per classroom, bound to ONE assignment version.
 * Commands lock the session row, take the next sequence number and expire,
 * so a delayed pause can never reach a later lesson (a new session has a new
 * id; the old id answers 409 stale_session). The learner's own break and
 * unresolved access issue always win over a teacher resume. Learners keep
 * entering through the existing lesson-shell prepare path (entrySource
 * teacher_assigned); this route never serves lessons itself.
 *
 * Flag `classroomLiveSessions` OFF refuses new sessions, joins, groups and
 * commands; ending a session, learner break/access controls and all reads
 * keep working.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): the learner's join answers a managed learner whose discovery is
 * not approved 409 { error: "discovery_review_required",
 * state: "missing_brain" } before a participant row is created or moved to
 * joined. The teacher side (sessions, commands, groups, roster, review), the
 * learner's list of live sessions, and the presence, break, access-issue and
 * help routes (which need a joined participant; asking for help is never
 * held) stay open.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import {
  CLASSROOM_COMMAND_KINDS,
  CLASSROOM_COMMAND_TTL_SECONDS,
  CLASSROOM_SESSION_MAX_MINUTES,
  LEARNING_EXPERIENCE_CONTRACTS,
  classroomCommandDisposition,
  groupNameIsNeutral,
  signalFreshness,
  type ClassroomCommandKind,
} from "@aivo/aivo-intelligence-contracts";
import {
  classroomCoTeachers,
  classroomHelpRequests,
  classroomLiveSessions,
  classroomSessionCommands,
  classroomSessionParticipants,
  instructionalGroupMembers,
  instructionalGroups,
  lessonSessions,
  lockClassroomRoster,
  resolveSchoolAccessContext,
  syncStoredClassroomTeacherLinks,
  teacherLessonAssignments,
  type SyncClassroomTeacherLinksResult,
  users,
} from "@aivo/db";
import {
  CLIENT_KEY_RE,
  UUID_RE,
  callerOf,
  emitExperienceEvent,
  experienceEnabledForTenant,
  featureDisabled,
  isUniqueViolation,
  refuse,
  resolveSelfLearner,
  timeRoute,
  type AuthorizedLearnerScope,
  type Caller,
} from "../lib/learning-experience.js";
import { emitLessonAudit, type LessonRunAuditEventType } from "../lib/audit.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { getRealtimeBus, subjects } from "../realtime/bus.js";
import {
  activeCoTeacherIds,
  assertLearnerInClass,
  classroomRoster,
  enrolledSubset,
  listTeacherClassrooms,
  loadClassroom,
  resolveClassroomAuthority,
  rosterCounts,
  type ClassroomRow,
} from "../services/classroom/authority.js";
import { recomputePersonalState } from "../services/classroom/personal-state.js";
import {
  accessNeeds,
  expireIfDue,
  learnerEffectiveState,
  learnerGroupIds,
  loadLiveSession,
  objectiveEvidence,
  objectiveRefOf,
  sessionReview,
  teachingSignals,
  type LiveSessionRow,
  type ParticipantRow,
} from "../services/classroom/live-state.js";

const CONTRACT = LEARNING_EXPERIENCE_CONTRACTS.classroomLive;
const FLAG = "classroomLiveSessions" as const;

type Req = FastifyRequest<{ Params: Record<string, string>; Querystring: Record<string, string | undefined>; Body: any }>;
type CoTeacherChange =
  | { kind: "classroom_not_found" }
  | { kind: "already_teacher_of_record" }
  | { kind: "saved"; replayed: boolean; rejected: SyncClassroomTeacherLinksResult["rejected"] };

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

function sessionView(s: LiveSessionRow) {
  return {
    contract: CONTRACT,
    sessionId: s.id,
    classroomId: s.classroomId,
    assignmentId: s.assignmentId,
    assignmentVersion: s.assignmentVersion,
    objectiveRef: s.objectiveRef,
    status: s.status,
    classMode: s.classMode,
    groupInstructionGroupId: s.groupInstructionGroupId,
    leadUserId: s.leadUserId,
    latestSeq: s.commandSeq,
    version: s.version,
    startedAt: iso(s.startedAt),
    endsBy: iso(s.endsBy),
    endedAt: iso(s.endedAt),
    endReason: s.endReason,
  };
}

function commandView(c: typeof classroomSessionCommands.$inferSelect) {
  return {
    commandId: c.id,
    sessionId: c.liveSessionId,
    seq: c.seq,
    kind: c.kind,
    targetKind: c.targetKind,
    groupId: c.groupId,
    learnerId: c.learnerId,
    issuedAt: iso(c.issuedAt),
    expiresAt: iso(c.expiresAt),
    disposition: c.disposition,
    refusalReason: c.refusalReason,
  };
}

async function audit(db: any, request: FastifyRequest, eventType: LessonRunAuditEventType, tenantId: string, resourceId: string, details: Record<string, unknown>) {
  await emitLessonAudit({ db, request, eventType, tenantId, learnerId: "", resourceType: "classroom", resourceId, details });
}

/** Learner-side session actions: attributed to the signed-in learner and the live session (ids + categories only). */
async function learnerAudit(
  db: any,
  request: FastifyRequest,
  eventType: LessonRunAuditEventType,
  scope: { self: { learnerId: string }; session: LiveSessionRow },
  details: Record<string, unknown>,
) {
  await emitLessonAudit({ db, request, eventType, tenantId: scope.session.tenantId, learnerId: scope.self.learnerId, resourceType: "classroom_live_session", resourceId: scope.session.id, details });
}

async function publish(sessionId: string, payload: Record<string, unknown>): Promise<void> {
  try {
    const bus = await getRealtimeBus();
    await bus.publish(subjects.classroomSession(sessionId), { sessionId, ...payload });
  } catch {
    /* polling /me stays authoritative; a lost push never loses state */
  }
}

/**
 * Teacher-side gate (re-run every request): an authenticated human caller in
 * the classroom's own tenant who is its teacher of record or an active
 * co-teacher (resolveClassroomAuthority). Sends the refusal itself and
 * returns null when denied.
 */
export async function requireClassTeacherAccess(db: any, req: FastifyRequest, reply: FastifyReply, classroomId: string): Promise<{ caller: Caller; classroom: ClassroomRow; role: "lead" | "co_teacher" } | null> {
  const caller = callerOf(req);
  if (!caller) {
    refuse(reply, 401, "authentication_required", "sign in to continue");
    return null;
  }
  const authority = await resolveClassroomAuthority(db, caller, classroomId);
  if (!authority.ok) {
    refuse(reply, authority.status, authority.code, authority.code === "classroom_not_found" ? "class not found" : "you do not teach this class");
    return null;
  }
  return { caller, classroom: authority.classroom, role: authority.role };
}

async function sessionTeacherScope(db: any, req: FastifyRequest, reply: FastifyReply, sessionId: string) {
  if (!UUID_RE.test(sessionId)) {
    refuse(reply, 404, "session_not_found", "session not found");
    return null;
  }
  const session = await loadLiveSession(db, sessionId);
  if (!session) {
    refuse(reply, 404, "session_not_found", "session not found");
    return null;
  }
  const scope = await requireClassTeacherAccess(db, req, reply, session.classroomId);
  if (!scope) return null;
  return { ...scope, session };
}

/**
 * Learner-side gate: the signed-in learner, an ACTIVE enrollment in the
 * session's classroom (re-checked every call) and their participant row.
 */
async function learnerScope(db: any, req: FastifyRequest, reply: FastifyReply, sessionId: string, opts: { createIfMissing?: boolean; discoveryGate?: boolean } = {}) {
  const self = await resolveSelfLearner(db, req, reply);
  if (!self) return null;
  // Discovery release (join only), before the session read and any participant write.
  if (opts.discoveryGate && (await holdUntilDiscoveryReleased(db, reply, self.tenantId, self.learnerId))) return null;
  if (!UUID_RE.test(sessionId)) {
    refuse(reply, 404, "session_not_found", "session not found");
    return null;
  }
  const session = await loadLiveSession(db, sessionId);
  if (!session || session.tenantId !== self.tenantId) {
    refuse(reply, 404, "session_not_found", "session not found");
    return null;
  }
  const classroom = await loadClassroom(db, session.classroomId);
  const enrolled = classroom ? await assertLearnerInClass(db, classroom, self.learnerId) : false;
  let [participant] = await db
    .select()
    .from(classroomSessionParticipants)
    .where(and(eq(classroomSessionParticipants.liveSessionId, session.id), eq(classroomSessionParticipants.learnerId, self.learnerId)));
  if (!enrolled) {
    if (participant && participant.joinStatus !== "removed") {
      await db
        .update(classroomSessionParticipants)
        .set({ joinStatus: "removed", updatedAt: new Date(), version: sql`${classroomSessionParticipants.version} + 1` })
        .where(eq(classroomSessionParticipants.id, participant.id));
    }
    refuse(reply, 403, "learner_not_enrolled", "you are not in this class", { recovery: { action: "continue_individually" } });
    return null;
  }
  if (!participant) {
    const [assignment] = await db.select().from(teacherLessonAssignments).where(eq(teacherLessonAssignments.id, session.assignmentId));
    const cohort: string[] = Array.isArray(assignment?.learnerIds) ? assignment.learnerIds : [];
    if (!cohort.includes(self.learnerId)) {
      refuse(reply, 403, "learner_not_enrolled", "this class activity is not assigned to you", { recovery: { action: "continue_individually" } });
      return null;
    }
    if (!opts.createIfMissing) {
      refuse(reply, 409, "not_joined", "join the class activity first", { recovery: { action: "join" } });
      return null;
    }
    // Late joiner / roster change after start: a participant row is created on join.
    [participant] = await db
      .insert(classroomSessionParticipants)
      .values({ tenantId: session.tenantId, learnerId: self.learnerId, liveSessionId: session.id, joinStatus: "expected" })
      .onConflictDoNothing()
      .returning();
    if (!participant)
      [participant] = await db
        .select()
        .from(classroomSessionParticipants)
        .where(and(eq(classroomSessionParticipants.liveSessionId, session.id), eq(classroomSessionParticipants.learnerId, self.learnerId)));
  }
  return { self, session, classroom: classroom!, participant: participant as ParticipantRow };
}

/**
 * Keep participants aligned with the CURRENT roster: removed enrollments
 * become `removed`; newly enrolled cohort learners appear as `expected`.
 */
async function syncRoster(db: any, session: LiveSessionRow, classroom: ClassroomRow): Promise<void> {
  const roster = await classroomRoster(db, classroom);
  const rosterIds = new Set(roster.map((r) => r.learnerId));
  const parts = await db.select().from(classroomSessionParticipants).where(eq(classroomSessionParticipants.liveSessionId, session.id));
  const removed = (parts as ParticipantRow[]).filter((p) => !rosterIds.has(p.learnerId) && p.joinStatus !== "removed").map((p) => p.id);
  if (removed.length)
    await db
      .update(classroomSessionParticipants)
      .set({ joinStatus: "removed", updatedAt: new Date(), version: sql`${classroomSessionParticipants.version} + 1` })
      .where(inArray(classroomSessionParticipants.id, removed));
  if (session.status !== "live") return;
  const [assignment] = await db.select({ learnerIds: teacherLessonAssignments.learnerIds }).from(teacherLessonAssignments).where(eq(teacherLessonAssignments.id, session.assignmentId));
  const cohort = new Set<string>(Array.isArray(assignment?.learnerIds) ? (assignment.learnerIds as string[]) : []);
  const have = new Set((parts as ParticipantRow[]).map((p) => p.learnerId));
  const additions = [...rosterIds].filter((id) => cohort.has(id) && !have.has(id));
  if (additions.length)
    await db
      .insert(classroomSessionParticipants)
      .values(additions.map((learnerId) => ({ tenantId: session.tenantId, learnerId, liveSessionId: session.id, joinStatus: "expected" })))
      .onConflictDoNothing();
}

async function learnerStateBody(db: any, session: LiveSessionRow, participant: ParticipantRow, now = new Date()) {
  const groupIds = await learnerGroupIds(db, participant.learnerId);
  const commands = await db
    .select()
    .from(classroomSessionCommands)
    .where(
      and(
        eq(classroomSessionCommands.liveSessionId, session.id),
        gt(classroomSessionCommands.seq, participant.lastAckedSeq),
        eq(classroomSessionCommands.disposition, "applied"),
        gt(classroomSessionCommands.expiresAt, now),
      ),
    )
    .orderBy(classroomSessionCommands.seq);
  const relevant = (commands as Array<typeof classroomSessionCommands.$inferSelect>).filter(
    (c) => c.targetKind === "all" || (c.targetKind === "group" && c.groupId && groupIds.includes(c.groupId)) || (c.targetKind === "learner" && c.learnerId === participant.learnerId),
  );
  return {
    contract: CONTRACT,
    sessionId: session.id,
    status: session.status,
    classMode: session.classMode,
    effectiveState: await learnerEffectiveState(db, session, participant),
    personalState: participant.personalState,
    joinStatus: participant.joinStatus,
    lessonSessionId: participant.lessonSessionId,
    commandsSince: relevant.map(commandView),
    lastAckedSeq: participant.lastAckedSeq,
    latestSeq: session.commandSeq,
    serverTime: now.toISOString(),
    // Essential access controls (read-aloud, response method, break) stay
    // available in EVERY paused state; the client never hides them.
    accessControlsAvailable: true,
  };
}

function lessonEntryFor(learnerId: string, assignment: { id: string; version: number; metadata?: unknown }) {
  const tutorSlug = (assignment.metadata as Record<string, unknown> | null)?.tutorSlug;
  return {
    action: "prepare_lesson",
    method: "POST",
    path: "/api/learning/lesson-shell/prepare",
    body: {
      learnerId,
      entrySource: "teacher_assigned",
      assignmentId: assignment.id,
      assignmentVersion: assignment.version,
      ...(typeof tutorSlug === "string" ? { tutorSlug } : {}),
    },
  };
}

export function registerClassroomLiveRoutes(app: FastifyInstance, db: any): void {
  // ── Classes (multi-class + co-teacher scope) ───────────────────────────────
  app.get("/api/learning/teacher/classes", async (req, reply) => {
    const caller = callerOf(req);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    const classes = await listTeacherClassrooms(db, caller);
    const counts = await rosterCounts(db, classes.map((c) => c.id));
    const live = classes.length
      ? await db
          .select({ id: classroomLiveSessions.id, classroomId: classroomLiveSessions.classroomId, endsBy: classroomLiveSessions.endsBy })
          .from(classroomLiveSessions)
          .where(and(inArray(classroomLiveSessions.classroomId, classes.map((c) => c.id)), eq(classroomLiveSessions.status, "live")))
      : [];
    const now = Date.now();
    const liveBy = new Map((live as any[]).filter((l) => l.endsBy.getTime() > now).map((l) => [l.classroomId, l.id]));
    return {
      contract: CONTRACT,
      classes: classes.map((c) => ({
        classroomId: c.id,
        name: c.name,
        subject: c.subject,
        gradeLevel: c.gradeLevel,
        role: c.role,
        rosterCount: counts.get(c.id) ?? 0,
        liveSessionId: liveBy.get(c.id) ?? null,
      })),
    };
  });

  app.get("/api/learning/classes/:classroomId/roster", async (req: Req, reply) => {
    const scope = await requireClassTeacherAccess(db, req, reply, req.params.classroomId);
    if (!scope) return;
    const roster = await classroomRoster(db, scope.classroom);
    await audit(db, req, "CLASSROOM_ROSTER_READ", scope.classroom.tenantId, scope.classroom.id, { role: scope.role, count: roster.length });
    return {
      contract: CONTRACT,
      classroomId: scope.classroom.id,
      role: scope.role,
      learners: roster.map((r) => ({ learnerId: r.learnerId, displayName: r.displayName, enrolledAt: iso(r.enrolledAt) })),
    };
  });

  // ── Co-teacher scope (school-admin authority only) ─────────────────────────
  const coTeacherChange = async (req: Req, reply: FastifyReply, add: boolean) => {
    const caller = callerOf(req);
    if (!caller || caller.isService) return refuse(reply, 401, "authentication_required", "sign in to continue");
    const classroom = await loadClassroom(db, req.params.classroomId);
    if (!classroom) return refuse(reply, 404, "classroom_not_found", "class not found");
    if (caller.role !== "PLATFORM_ADMIN") {
      const auth = (req as any).auth ?? {};
      const scope = await resolveSchoolAccessContext(db, { sub: caller.sub, role: caller.role, tenantId: caller.tenantId ?? undefined, schoolId: auth.schoolId }, classroom.schoolId);
      if (!scope.ok || scope.ctx.tenantId !== classroom.tenantId) return refuse(reply, 404, "classroom_not_found", "class not found");
    }
    const userId = req.params.userId;
    if (!UUID_RE.test(userId)) return refuse(reply, 400, "invalid_user_id", "userId must be a uuid");
    const [user] = await db.select({ id: users.id, role: users.role, tenantId: users.tenantId, deactivatedAt: users.deactivatedAt }).from(users).where(eq(users.id, userId));
    if (!user || user.tenantId !== classroom.tenantId) return refuse(reply, 404, "user_not_found", "user not found");
    if (add && (user.role !== "TEACHER" || user.deactivatedAt)) return refuse(reply, 422, "co_teacher_must_be_teacher", "a co-teacher must be an active teacher");
    const change: CoTeacherChange = await db.transaction(async (tx: any): Promise<CoTeacherChange> => {
      const locked = await lockClassroomRoster(tx, classroom.tenantId, classroom.id);
      if (!locked) return { kind: "classroom_not_found" };
      if (add && locked.teacherId === userId) return { kind: "already_teacher_of_record" };
      const rows = add
        ? await tx
          .insert(classroomCoTeachers)
          .values({ tenantId: classroom.tenantId, classroomId: classroom.id, userId, status: "active", addedByUserId: caller.sub })
          .onConflictDoNothing()
          .returning({ id: classroomCoTeachers.id })
        : await tx
          .update(classroomCoTeachers)
          .set({ status: "removed", removedAt: new Date(), removedByUserId: caller.sub })
          .where(and(
            eq(classroomCoTeachers.tenantId, classroom.tenantId), eq(classroomCoTeachers.classroomId, classroom.id),
            eq(classroomCoTeachers.userId, userId), eq(classroomCoTeachers.status, "active"),
          ))
          .returning({ id: classroomCoTeachers.id });
      const { rejected } = await syncStoredClassroomTeacherLinks(tx, {
        tenantId: classroom.tenantId, classroomId: classroom.id, actorUserId: caller.sub,
        source: "classroom", removedTeacherIds: !add && rows.length ? [userId] : [],
      });
      return { kind: "saved", replayed: rows.length === 0, rejected };
    });
    if (change.kind === "classroom_not_found") return refuse(reply, 404, change.kind, "class not found");
    if (change.kind === "already_teacher_of_record") return refuse(reply, 409, change.kind, "this teacher already leads the class");
    if (change.rejected.length) {
      learningRouteLog.logger.warn("Some classroom members could not be linked", {
        rejected: change.rejected.map(({ kind, reason }) => ({ kind, reason })),
      });
    }
    await audit(db, req, "CLASSROOM_CO_TEACHER_CHANGED", classroom.tenantId, classroom.id, {
      change: add ? "added" : "removed", userId, replay: change.replayed,
    });
    return reply.code(add && !change.replayed ? 201 : 200).send({
      contract: CONTRACT, classroomId: classroom.id, userId, status: add ? "active" : "removed", replayed: change.replayed,
    });
  };
  // Explicit handlers (not a bare expression arrow) so the shared, audited
  // grant/revoke path is visible from each registration.
  app.put("/api/learning/classes/:classroomId/co-teachers/:userId", async (req: Req, reply) => {
    return coTeacherChange(req, reply, true);
  });
  app.delete("/api/learning/classes/:classroomId/co-teachers/:userId", async (req: Req, reply) => {
    return coTeacherChange(req, reply, false);
  });

  // ── Prepare ────────────────────────────────────────────────────────────────
  app.get("/api/learning/classes/:classroomId/prepare", async (req: Req, reply) => {
    const scope = await requireClassTeacherAccess(db, req, reply, req.params.classroomId);
    if (!scope) return;
    const assignmentId = String(req.query.assignmentId ?? "");
    if (!UUID_RE.test(assignmentId)) return refuse(reply, 400, "invalid_assignment_id", "assignmentId must be a uuid");
    const [assignment] = await db
      .select()
      .from(teacherLessonAssignments)
      .where(and(eq(teacherLessonAssignments.id, assignmentId), eq(teacherLessonAssignments.tenantId, scope.classroom.tenantId)));
    if (!assignment) return refuse(reply, 404, "assignment_not_found", "assignment not found");
    const roster = await classroomRoster(db, scope.classroom);
    const cohort = new Set<string>(Array.isArray(assignment.learnerIds) ? assignment.learnerIds : []);
    if (!roster.some((r) => cohort.has(r.learnerId))) return refuse(reply, 409, "assignment_not_in_class", "this assignment does not target learners in this class");
    const objectiveRef = objectiveRefOf(assignment.objectiveSnapshot);
    const ids = roster.map((r) => r.learnerId);
    const [evidence, needs] = await Promise.all([objectiveEvidence(db, ids, objectiveRef), accessNeeds(db, ids)]);
    const previewPath = (learnerId: string) =>
      `/api/learning/teacher/target-preview?learnerId=${learnerId}&subject=${encodeURIComponent(assignment.subject)}&classId=${scope.classroom.id}`;
    return {
      contract: CONTRACT,
      audience: "teacher_only",
      classroom: { classroomId: scope.classroom.id, name: scope.classroom.name, role: scope.role },
      assignment: {
        assignmentId: assignment.id,
        version: assignment.version,
        status: assignment.status,
        title: assignment.title,
        subject: assignment.subject,
        objectiveSnapshot: assignment.objectiveSnapshot ?? null,
        objectiveRef,
      },
      learners: roster.map((r) => ({
        learnerId: r.learnerId,
        displayName: r.displayName,
        inAssignment: cohort.has(r.learnerId),
        evidence: evidence.get(r.learnerId),
        // Adult-only: never rendered on a learner surface or group name.
        accessNeeds: needs.get(r.learnerId) ?? [],
        preview: { method: "GET", path: previewPath(r.learnerId) },
        supportCard: { service: "family-svc", path: `/api/family/learners/${r.learnerId}/voice/support-card/shared-view` },
      })),
      representativePreview: roster[0] ? { method: "GET", path: previewPath(roster[0].learnerId) } : null,
      evidenceNote: "evidence status reflects recorded observations only; unavailable means no evidence yet, not a deficit",
    };
  });

  // ── Temporary instructional groups ─────────────────────────────────────────
  const groupView = async (g: typeof instructionalGroups.$inferSelect) => {
    const members = await db
      .select({ learnerId: instructionalGroupMembers.learnerId })
      .from(instructionalGroupMembers)
      .where(and(eq(instructionalGroupMembers.groupId, g.id), isNull(instructionalGroupMembers.removedAt)));
    return {
      groupId: g.id,
      classroomId: g.classroomId,
      objectiveRef: g.objectiveRef,
      displayName: g.displayName,
      status: g.status,
      version: g.version,
      learnerIds: members.map((m: { learnerId: string }) => m.learnerId).sort(),
      createdAt: iso(g.createdAt),
      dissolvedAt: iso(g.dissolvedAt),
    };
  };

  app.get("/api/learning/classes/:classroomId/groups", async (req: Req, reply) => {
    const scope = await requireClassTeacherAccess(db, req, reply, req.params.classroomId);
    if (!scope) return;
    const rows = await db
      .select()
      .from(instructionalGroups)
      .where(and(eq(instructionalGroups.classroomId, scope.classroom.id), eq(instructionalGroups.status, "active")))
      .orderBy(instructionalGroups.createdAt);
    return { contract: CONTRACT, groups: await Promise.all(rows.map(groupView)) };
  });

  app.post("/api/learning/classes/:classroomId/groups", async (req: Req, reply) => {
    const scope = await requireClassTeacherAccess(db, req, reply, req.params.classroomId);
    if (!scope) return;
    if (!(await experienceEnabledForTenant(db, req, FLAG, { tenantId: scope.classroom.tenantId }))) return featureDisabled(reply, "classroom");
    const body = (req.body ?? {}) as { clientRequestId?: string; objectiveRef?: string; displayName?: string; learnerIds?: string[] };
    if (!CLIENT_KEY_RE.test(String(body.clientRequestId ?? ""))) return refuse(reply, 400, "invalid_client_request_id", "clientRequestId required");
    const objectiveRef = String(body.objectiveRef ?? "").trim().slice(0, 160);
    if (!objectiveRef) return refuse(reply, 400, "objective_required", "groups are objective-specific");
    const displayName = String(body.displayName ?? "").trim();
    if (!groupNameIsNeutral(displayName)) return refuse(reply, 422, "group_name_not_neutral", "use a neutral name learners can see (no support or ability labels)");
    const learnerIds = [...new Set((body.learnerIds ?? []).map(String))];
    const enrolled = await enrolledSubset(db, scope.classroom, learnerIds);
    const outside = learnerIds.filter((id) => !enrolled.has(id));
    if (outside.length) return refuse(reply, 403, "learner_not_enrolled", "every member must be enrolled in this class", { refusedLearnerIds: outside });
    const [existing] = await db
      .select()
      .from(instructionalGroups)
      .where(and(eq(instructionalGroups.classroomId, scope.classroom.id), eq(instructionalGroups.clientRequestId, body.clientRequestId!)));
    if (existing) {
      const view = await groupView(existing);
      if (existing.objectiveRef !== objectiveRef || existing.displayName !== displayName) return refuse(reply, 409, "idempotency_key_conflict", "clientRequestId reused with a different group");
      return { ...view, replayed: true };
    }
    const group = await db.transaction(async (tx: any) => {
      const [g] = await tx
        .insert(instructionalGroups)
        .values({ tenantId: scope.classroom.tenantId, classroomId: scope.classroom.id, objectiveRef, displayName, status: "active", createdByUserId: scope.caller.sub, clientRequestId: body.clientRequestId! })
        .returning();
      if (learnerIds.length)
        await tx.insert(instructionalGroupMembers).values(learnerIds.map((learnerId) => ({ tenantId: g.tenantId, learnerId, groupId: g.id })));
      return g;
    });
    await audit(db, req, "CLASSROOM_GROUP_CHANGED", scope.classroom.tenantId, group.id, { change: "created", memberCount: learnerIds.length });
    return reply.code(201).send(await groupView(group));
  });

  const groupScope = async (req: Req, reply: FastifyReply) => {
    const groupId = req.params.groupId;
    if (!UUID_RE.test(groupId)) {
      refuse(reply, 404, "group_not_found", "group not found");
      return null;
    }
    const [group] = await db.select().from(instructionalGroups).where(eq(instructionalGroups.id, groupId));
    if (!group) {
      refuse(reply, 404, "group_not_found", "group not found");
      return null;
    }
    const scope = await requireClassTeacherAccess(db, req, reply, group.classroomId);
    if (!scope) return null;
    return { ...scope, group };
  };

  app.patch("/api/learning/groups/:groupId", async (req: Req, reply) => {
    const scope = await groupScope(req, reply);
    if (!scope) return;
    const body = (req.body ?? {}) as { expectedVersion?: number; displayName?: string; addLearnerIds?: string[]; removeLearnerIds?: string[] };
    if (!Number.isInteger(body.expectedVersion)) return refuse(reply, 400, "expected_version_required", "expectedVersion required");
    if (scope.group.status !== "active") return refuse(reply, 409, "group_not_found", "group was dissolved");
    if (body.displayName !== undefined && !groupNameIsNeutral(String(body.displayName).trim()))
      return refuse(reply, 422, "group_name_not_neutral", "use a neutral name learners can see");
    const add = [...new Set((body.addLearnerIds ?? []).map(String))];
    const enrolled = await enrolledSubset(db, scope.classroom, add);
    const outside = add.filter((id) => !enrolled.has(id));
    if (outside.length) return refuse(reply, 403, "learner_not_enrolled", "every member must be enrolled in this class", { refusedLearnerIds: outside });
    const remove = [...new Set((body.removeLearnerIds ?? []).map(String))].filter((id) => UUID_RE.test(id));
    const result = await db.transaction(async (tx: any) => {
      const [updated] = await tx
        .update(instructionalGroups)
        .set({
          ...(body.displayName !== undefined ? { displayName: String(body.displayName).trim() } : {}),
          version: sql`${instructionalGroups.version} + 1`,
        })
        .where(and(eq(instructionalGroups.id, scope.group.id), eq(instructionalGroups.version, body.expectedVersion!), eq(instructionalGroups.status, "active")))
        .returning();
      if (!updated) return null;
      if (remove.length)
        await tx
          .update(instructionalGroupMembers)
          .set({ removedAt: new Date() })
          .where(and(eq(instructionalGroupMembers.groupId, updated.id), inArray(instructionalGroupMembers.learnerId, remove), isNull(instructionalGroupMembers.removedAt)));
      if (add.length)
        await tx
          .insert(instructionalGroupMembers)
          .values(add.map((learnerId) => ({ tenantId: updated.tenantId, learnerId, groupId: updated.id })))
          .onConflictDoNothing();
      return updated;
    });
    if (!result) {
      const [current] = await db.select({ version: instructionalGroups.version }).from(instructionalGroups).where(eq(instructionalGroups.id, scope.group.id));
      return refuse(reply, 409, "stale_version", "the group changed since you opened it", { currentVersion: current?.version });
    }
    await audit(db, req, "CLASSROOM_GROUP_CHANGED", scope.classroom.tenantId, result.id, { change: "edited", added: add.length, removed: remove.length });
    return groupView(result);
  });

  app.post("/api/learning/groups/:groupId/dissolve", async (req: Req, reply) => {
    const scope = await groupScope(req, reply);
    if (!scope) return;
    if (scope.group.status === "dissolved") return { ...(await groupView(scope.group)), replayed: true };
    const [inUse] = await db
      .select({ id: classroomLiveSessions.id })
      .from(classroomLiveSessions)
      .where(and(eq(classroomLiveSessions.groupInstructionGroupId, scope.group.id), eq(classroomLiveSessions.status, "live")));
    if (inUse) return refuse(reply, 409, "group_in_use", "end the group instruction before dissolving the group", { sessionId: inUse.id });
    const [g] = await db
      .update(instructionalGroups)
      .set({ status: "dissolved", dissolvedAt: new Date(), version: sql`${instructionalGroups.version} + 1` })
      .where(eq(instructionalGroups.id, scope.group.id))
      .returning();
    await audit(db, req, "CLASSROOM_GROUP_CHANGED", scope.classroom.tenantId, g.id, { change: "dissolved" });
    return groupView(g);
  });

  // ── Teach: start a live session ────────────────────────────────────────────
  app.post("/api/learning/classes/:classroomId/live-sessions", async (req: Req, reply) => {
    const done = timeRoute("classroom", "start_session");
    try {
      const scope = await requireClassTeacherAccess(db, req, reply, req.params.classroomId);
      if (!scope) return;
      if (!(await experienceEnabledForTenant(db, req, FLAG, { tenantId: scope.classroom.tenantId }))) return featureDisabled(reply, "classroom");
      const body = (req.body ?? {}) as { clientRequestId?: string; assignmentId?: string };
      if (!CLIENT_KEY_RE.test(String(body.clientRequestId ?? ""))) return refuse(reply, 400, "invalid_client_request_id", "clientRequestId required");
      if (!UUID_RE.test(String(body.assignmentId ?? ""))) return refuse(reply, 400, "invalid_assignment_id", "assignmentId must be a uuid");
      const [replay] = await db
        .select()
        .from(classroomLiveSessions)
        .where(and(eq(classroomLiveSessions.classroomId, scope.classroom.id), eq(classroomLiveSessions.clientRequestId, body.clientRequestId!)));
      if (replay) {
        if (replay.assignmentId !== body.assignmentId) return refuse(reply, 409, "idempotency_key_conflict", "clientRequestId reused for another assignment");
        return { ...sessionView(await expireIfDue(db, replay)), replayed: true };
      }
      const [assignment] = await db
        .select()
        .from(teacherLessonAssignments)
        .where(and(eq(teacherLessonAssignments.id, body.assignmentId!), eq(teacherLessonAssignments.tenantId, scope.classroom.tenantId)));
      if (!assignment) return refuse(reply, 404, "assignment_not_found", "assignment not found");
      if (assignment.status !== "active") return refuse(reply, 409, "assignment_not_active", "this assignment was withdrawn");
      const teachers = new Set([scope.classroom.teacherId, ...(await activeCoTeacherIds(db, scope.classroom))].filter(Boolean));
      if (!teachers.has(assignment.teacherId)) return refuse(reply, 409, "assignment_not_in_class", "the assignment belongs to a teacher outside this class");
      const roster = await classroomRoster(db, scope.classroom);
      const cohort = new Set<string>(Array.isArray(assignment.learnerIds) ? assignment.learnerIds : []);
      const expected = roster.filter((r) => cohort.has(r.learnerId)).map((r) => r.learnerId);
      if (!expected.length) return refuse(reply, 409, "assignment_not_in_class", "this assignment does not target learners in this class");
      const [live] = await db
        .select()
        .from(classroomLiveSessions)
        .where(and(eq(classroomLiveSessions.classroomId, scope.classroom.id), eq(classroomLiveSessions.status, "live")));
      if (live) {
        const current = await expireIfDue(db, live);
        if (current.status === "live") return refuse(reply, 409, "session_already_live", "this class already has a live session", { sessionId: current.id });
      }
      const now = new Date();
      let session: LiveSessionRow;
      try {
        session = await db.transaction(async (tx: any) => {
          const [s] = await tx
            .insert(classroomLiveSessions)
            .values({
              tenantId: scope.classroom.tenantId,
              classroomId: scope.classroom.id,
              assignmentId: assignment.id,
              assignmentVersion: assignment.version,
              objectiveRef: objectiveRefOf(assignment.objectiveSnapshot),
              startedByUserId: scope.caller.sub,
              leadUserId: scope.caller.sub,
              status: "live",
              classMode: "individual",
              clientRequestId: body.clientRequestId!,
              startedAt: now,
              endsBy: new Date(now.getTime() + CLASSROOM_SESSION_MAX_MINUTES * 60_000),
            })
            .returning();
          await tx.insert(classroomSessionParticipants).values(expected.map((learnerId) => ({ tenantId: s.tenantId, learnerId, liveSessionId: s.id, joinStatus: "expected" })));
          await emitExperienceEvent(tx, {
            feature: "classroom",
            event: "session_started",
            tenantId: s.tenantId,
            aggregateType: "classroom_live_session",
            aggregateId: s.id,
            transitionKey: "start",
            contract: CONTRACT,
            categories: { expectedLearners: expected.length, role: scope.role },
          });
          return s;
        });
      } catch (err) {
        if (isUniqueViolation(err)) {
          const [winner] = await db
            .select()
            .from(classroomLiveSessions)
            .where(and(eq(classroomLiveSessions.classroomId, scope.classroom.id), eq(classroomLiveSessions.status, "live")));
          return refuse(reply, 409, "session_already_live", "this class already has a live session", { sessionId: winner?.id ?? null });
        }
        throw err;
      }
      await audit(db, req, "CLASSROOM_SESSION_STARTED", session.tenantId, session.id, { assignmentId: assignment.id, assignmentVersion: assignment.version, expected: expected.length });
      return reply.code(201).send(sessionView(session));
    } finally {
      done();
    }
  });

  app.get("/api/learning/classroom-sessions/:sessionId", async (req: Req, reply) => {
    const scope = await sessionTeacherScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    await syncRoster(db, scope.session, scope.classroom);
    const counts = await db
      .select({ joinStatus: classroomSessionParticipants.joinStatus, n: sql<number>`count(*)::int` })
      .from(classroomSessionParticipants)
      .where(eq(classroomSessionParticipants.liveSessionId, scope.session.id))
      .groupBy(classroomSessionParticipants.joinStatus);
    return { ...sessionView(scope.session), role: scope.role, attendance: Object.fromEntries(counts.map((c: any) => [c.joinStatus, Number(c.n)])) };
  });

  // ── Learner: discover, join, state, ack, break, access, heartbeat, help ────
  app.get("/api/learning/learner/classroom-sessions", async (req, reply) => {
    const self = await resolveSelfLearner(db, req, reply);
    if (!self) return;
    const rows = await db
      .select({ participant: classroomSessionParticipants, session: classroomLiveSessions })
      .from(classroomSessionParticipants)
      .innerJoin(classroomLiveSessions, eq(classroomSessionParticipants.liveSessionId, classroomLiveSessions.id))
      .where(and(eq(classroomSessionParticipants.learnerId, self.learnerId), eq(classroomLiveSessions.status, "live"), eq(classroomLiveSessions.tenantId, self.tenantId)));
    const out = [];
    for (const r of rows as Array<{ participant: ParticipantRow; session: LiveSessionRow }>) {
      const session = await expireIfDue(db, r.session);
      if (session.status !== "live" || r.participant.joinStatus === "removed") continue;
      const classroom = await loadClassroom(db, session.classroomId);
      if (!classroom || !(await assertLearnerInClass(db, classroom, self.learnerId))) continue;
      const [assignment] = await db.select().from(teacherLessonAssignments).where(eq(teacherLessonAssignments.id, session.assignmentId));
      out.push({
        sessionId: session.id,
        classroomName: classroom.name,
        assignmentId: session.assignmentId,
        assignmentVersion: session.assignmentVersion,
        joinStatus: r.participant.joinStatus,
        effectiveState: await learnerEffectiveState(db, session, r.participant),
        join: { method: "POST", path: `/api/learning/classroom-sessions/${session.id}/join` },
        lessonEntry: assignment ? lessonEntryFor(self.learnerId, assignment) : null,
      });
    }
    return { contract: CONTRACT, sessions: out };
  });

  app.post("/api/learning/classroom-sessions/:sessionId/join", async (req: Req, reply) => {
    const done = timeRoute("classroom", "join");
    try {
      if (!(await experienceEnabledForTenant(db, req, FLAG))) return featureDisabled(reply, "classroom");
      const scope = await learnerScope(db, req, reply, req.params.sessionId, { createIfMissing: true, discoveryGate: true });
      if (!scope) return;
      if (scope.session.status !== "live")
        return refuse(reply, 409, "session_ended", "this class activity has ended", { recovery: { action: "continue_individually" } });
      const body = (req.body ?? {}) as { lessonSessionId?: string };
      let lessonSessionId: string | null = scope.participant.lessonSessionId;
      if (body.lessonSessionId !== undefined) {
        if (!UUID_RE.test(String(body.lessonSessionId))) return refuse(reply, 400, "invalid_lesson_session_id", "lessonSessionId must be a uuid");
        const [ls] = await db
          .select({ id: lessonSessions.id, learnerId: lessonSessions.learnerId, assignmentId: sql<string | null>`${lessonSessions.sessionData} -> 'lessonShell' -> 'entry' ->> 'assignmentId'` })
          .from(lessonSessions)
          .where(eq(lessonSessions.id, body.lessonSessionId!));
        if (!ls || ls.learnerId !== scope.self.learnerId || ls.assignmentId !== scope.session.assignmentId)
          return refuse(reply, 409, "lesson_session_not_for_assignment", "start this assignment from your lesson first", {
            recovery: lessonEntryForRecovery(scope.self, scope.session),
          });
        lessonSessionId = ls.id;
      }
      const now = new Date();
      const [updated] = await db
        .update(classroomSessionParticipants)
        .set({
          joinStatus: "joined",
          joinedAt: scope.participant.joinedAt ?? now,
          lastSeenAt: now,
          leftAt: null,
          lessonSessionId,
          updatedAt: now,
          version: sql`${classroomSessionParticipants.version} + 1`,
        })
        .where(eq(classroomSessionParticipants.id, scope.participant.id))
        .returning();
      const lateJoin = scope.participant.joinStatus === "expected" && scope.session.commandSeq > 0;
      await learnerAudit(db, req, "CLASSROOM_SESSION_JOINED", scope, {
        classroomId: scope.session.classroomId,
        previousJoinStatus: scope.participant.joinStatus,
        lateJoin,
        lessonSessionLinked: lessonSessionId !== null,
      });
      const [assignment] = await db.select().from(teacherLessonAssignments).where(eq(teacherLessonAssignments.id, scope.session.assignmentId));
      await publish(scope.session.id, { type: "participant", learnerId: scope.self.learnerId });
      return {
        ...(await learnerStateBody(db, scope.session, updated)),
        lateJoin,
        lessonEntry: assignment ? lessonEntryFor(scope.self.learnerId, assignment) : null,
      };
    } finally {
      done();
    }
  });

  function lessonEntryForRecovery(self: AuthorizedLearnerScope, session: LiveSessionRow) {
    return {
      action: "prepare_lesson",
      path: "/api/learning/lesson-shell/prepare",
      body: { learnerId: self.learnerId, entrySource: "teacher_assigned", assignmentId: session.assignmentId, assignmentVersion: session.assignmentVersion },
    };
  }

  app.get("/api/learning/classroom-sessions/:sessionId/me", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    const [touched] = await db
      .update(classroomSessionParticipants)
      .set({ lastSeenAt: new Date() })
      .where(eq(classroomSessionParticipants.id, scope.participant.id))
      .returning();
    return learnerStateBody(db, scope.session, touched ?? scope.participant);
  });

  app.post("/api/learning/classroom-sessions/:sessionId/me/heartbeat", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    const now = new Date();
    // The teacher sees `connection_stale` once presence goes stale; a routine
    // heartbeat is not audited, but the reconnect that clears that signal is.
    const prior = signalFreshness(scope.participant.lastSeenAt ?? null, now);
    await db.update(classroomSessionParticipants).set({ lastSeenAt: now }).where(eq(classroomSessionParticipants.id, scope.participant.id));
    if (prior === "stale" || prior === "unavailable") await learnerAudit(db, req, "CLASSROOM_CONNECTION_RESTORED", scope, { previousPresence: prior });
    return { contract: CONTRACT, sessionId: scope.session.id, status: scope.session.status, latestSeq: scope.session.commandSeq, serverTime: now.toISOString() };
  });

  app.post("/api/learning/classroom-sessions/:sessionId/me/ack", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    const seq = Number(((req.body ?? {}) as { seq?: unknown }).seq);
    if (!Number.isInteger(seq) || seq < 0) return refuse(reply, 400, "invalid_seq", "seq must be a non-negative integer");
    const now = new Date();
    if (scope.session.status !== "live") return { contract: CONTRACT, sessionId: scope.session.id, seq, disposition: "stale_session", applied: false };
    if (seq > scope.session.commandSeq) return refuse(reply, 409, "unknown_seq", "no such command in this session", { latestSeq: scope.session.commandSeq });
    const [command] = seq > 0
      ? await db
          .select()
          .from(classroomSessionCommands)
          .where(and(eq(classroomSessionCommands.liveSessionId, scope.session.id), eq(classroomSessionCommands.seq, seq)))
      : [null];
    const disposition = command
      ? classroomCommandDisposition({ commandSessionId: command.liveSessionId, currentSessionId: scope.session.id, sessionStatus: "live", expiresAt: command.expiresAt, now })
      : "applied";
    await db
      .update(classroomSessionParticipants)
      .set({ lastAckedSeq: sql`GREATEST(${classroomSessionParticipants.lastAckedSeq}, ${seq})`, lastSeenAt: now })
      .where(eq(classroomSessionParticipants.id, scope.participant.id));
    // One row per newly acknowledged command (a re-sent ack of an older seq moves nothing).
    if (seq > scope.participant.lastAckedSeq)
      await learnerAudit(db, req, "CLASSROOM_COMMAND_ACKNOWLEDGED", scope, { seq, disposition, previousAckedSeq: scope.participant.lastAckedSeq });
    return { contract: CONTRACT, sessionId: scope.session.id, seq, disposition, applied: disposition === "applied" };
  });

  app.post("/api/learning/classroom-sessions/:sessionId/me/break", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    const on = ((req.body ?? {}) as { on?: unknown }).on === true;
    const p = scope.participant;
    // The learner owns only their break flag: turning it off restores a
    // teacher stop or an open access hold, never clears them.
    const updated = await db.transaction((tx: any) => recomputePersonalState(tx, p.id, { learnerBreak: on, lastSeenAt: new Date() }));
    if (p.learnerBreak !== on) await learnerAudit(db, req, "CLASSROOM_BREAK_CHANGED", scope, { on, personalState: updated?.personalState ?? null });
    await publish(scope.session.id, { type: "participant", learnerId: p.learnerId });
    return learnerStateBody(db, scope.session, updated);
  });

  app.post("/api/learning/classroom-sessions/:sessionId/me/access-issue", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    const clientRequestId = String(((req.body ?? {}) as { clientRequestId?: unknown }).clientRequestId ?? "");
    if (!CLIENT_KEY_RE.test(clientRequestId)) return refuse(reply, 400, "invalid_client_request_id", "clientRequestId required");
    const { updated, created } = await db.transaction(async (tx: any) => {
      const [inserted] = await tx
        .insert(classroomHelpRequests)
        .values({ tenantId: scope.session.tenantId, learnerId: scope.self.learnerId, liveSessionId: scope.session.id, kind: "access_issue", status: "open", clientRequestId })
        .onConflictDoNothing()
        .returning({ id: classroomHelpRequests.id });
      // The hold is derived from open access issues; the learner's break and a
      // teacher stop are kept underneath it.
      return { updated: await recomputePersonalState(tx, scope.participant.id), created: inserted ?? null };
    });
    // A replayed clientRequestId changes nothing and is not re-audited.
    if (created) await learnerAudit(db, req, "CLASSROOM_HELP_REQUESTED", scope, { helpRequestId: created.id, kind: "access_issue", personalState: updated?.personalState ?? null });
    await publish(scope.session.id, { type: "help", learnerId: scope.self.learnerId });
    return learnerStateBody(db, scope.session, updated);
  });

  app.post("/api/learning/classroom-sessions/:sessionId/help-requests", async (req: Req, reply) => {
    const scope = await learnerScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    if (scope.session.status !== "live") return refuse(reply, 409, "session_ended", "this class activity has ended", { recovery: { action: "ask_an_adult" } });
    const body = (req.body ?? {}) as { clientRequestId?: string; kind?: string };
    if (!CLIENT_KEY_RE.test(String(body.clientRequestId ?? ""))) return refuse(reply, 400, "invalid_client_request_id", "clientRequestId required");
    const kind = body.kind === "check_in" ? "check_in" : body.kind === "help" || body.kind === undefined ? "help" : null;
    if (!kind) return refuse(reply, 400, "invalid_kind", "kind must be help or check_in");
    const [created] = await db
      .insert(classroomHelpRequests)
      .values({ tenantId: scope.session.tenantId, learnerId: scope.self.learnerId, liveSessionId: scope.session.id, kind, status: "open", clientRequestId: body.clientRequestId! })
      .onConflictDoNothing()
      .returning();
    const row =
      created ??
      (
        await db
          .select()
          .from(classroomHelpRequests)
          .where(and(eq(classroomHelpRequests.liveSessionId, scope.session.id), eq(classroomHelpRequests.learnerId, scope.self.learnerId), eq(classroomHelpRequests.clientRequestId, body.clientRequestId!)))
      )[0];
    if (created) {
      await learnerAudit(db, req, "CLASSROOM_HELP_REQUESTED", scope, { helpRequestId: created.id, kind: created.kind });
      await publish(scope.session.id, { type: "help", learnerId: scope.self.learnerId });
    }
    return reply.code(created ? 201 : 200).send({
      contract: CONTRACT,
      helpRequestId: row.id,
      kind: row.kind,
      status: row.status,
      replayed: !created,
      createdAt: iso(row.createdAt),
    });
  });

  // ── Teacher: help acknowledgement / resolution ─────────────────────────────
  const helpScope = async (req: Req, reply: FastifyReply) => {
    const id = req.params.helpRequestId;
    if (!UUID_RE.test(id)) {
      refuse(reply, 404, "help_request_not_found", "not found");
      return null;
    }
    const [help] = await db.select().from(classroomHelpRequests).where(eq(classroomHelpRequests.id, id));
    if (!help) {
      refuse(reply, 404, "help_request_not_found", "not found");
      return null;
    }
    const scope = await sessionTeacherScope(db, req, reply, help.liveSessionId);
    if (!scope) return null;
    return { ...scope, help };
  };

  app.post("/api/learning/help-requests/:helpRequestId/acknowledge", async (req: Req, reply) => {
    const scope = await helpScope(req, reply);
    if (!scope) return;
    const [u] = await db
      .update(classroomHelpRequests)
      .set({ status: "acknowledged", acknowledgedByUserId: scope.caller.sub, acknowledgedAt: new Date() })
      .where(and(eq(classroomHelpRequests.id, scope.help.id), eq(classroomHelpRequests.status, "open")))
      .returning();
    if (u)
      await emitExperienceEvent(db, {
        feature: "classroom",
        event: "help_acknowledged",
        tenantId: u.tenantId,
        aggregateType: "classroom_help_request",
        aggregateId: u.id,
        transitionKey: "acknowledged",
        contract: CONTRACT,
        categories: { kind: u.kind },
      });
    const row = u ?? scope.help;
    await publish(scope.session.id, { type: "help", learnerId: row.learnerId });
    return { contract: CONTRACT, helpRequestId: row.id, status: row.status, acknowledgedAt: iso(row.acknowledgedAt) };
  });

  app.post("/api/learning/help-requests/:helpRequestId/resolve", async (req: Req, reply) => {
    const scope = await helpScope(req, reply);
    if (!scope) return;
    const row = await db.transaction(async (tx: any) => {
      const [u] = await tx
        .update(classroomHelpRequests)
        .set({ status: "resolved", resolvedAt: new Date(), acknowledgedByUserId: scope.help.acknowledgedByUserId ?? scope.caller.sub, acknowledgedAt: scope.help.acknowledgedAt ?? new Date() })
        .where(and(eq(classroomHelpRequests.id, scope.help.id), inArray(classroomHelpRequests.status, ["open", "acknowledged"])))
        .returning();
      // Resolving an access issue re-derives the state: the hold lifts only when
      // no other access issue is open, and the learner's break / a teacher
      // stop underneath it are restored, never cleared.
      if (u && u.kind === "access_issue") {
        const [p] = await tx
          .select({ id: classroomSessionParticipants.id })
          .from(classroomSessionParticipants)
          .where(and(eq(classroomSessionParticipants.liveSessionId, u.liveSessionId), eq(classroomSessionParticipants.learnerId, u.learnerId)));
        if (p) await recomputePersonalState(tx, p.id);
      }
      return u ?? scope.help;
    });
    await publish(scope.session.id, { type: "help", learnerId: row.learnerId });
    return { contract: CONTRACT, helpRequestId: row.id, status: row.status, resolvedAt: iso(row.resolvedAt) };
  });

  // ── Teacher commands (ordered, scoped, expiring) ───────────────────────────
  app.post("/api/learning/classroom-sessions/:sessionId/commands", async (req: Req, reply) => {
    const done = timeRoute("classroom", "command");
    try {
      const pre = await sessionTeacherScope(db, req, reply, req.params.sessionId);
      if (!pre) return;
      const body = (req.body ?? {}) as { clientCommandId?: string; kind?: string; targetKind?: string; groupId?: string; learnerId?: string };
      if (!CLIENT_KEY_RE.test(String(body.clientCommandId ?? ""))) return refuse(reply, 400, "invalid_client_command_id", "clientCommandId required");
      const kind = body.kind as ClassroomCommandKind;
      if (!(CLASSROOM_COMMAND_KINDS as readonly string[]).includes(kind)) return refuse(reply, 400, "invalid_command", "unknown command kind");
      if (kind !== "end_session" && !(await experienceEnabledForTenant(db, req, FLAG, { tenantId: pre.classroom.tenantId }))) return featureDisabled(reply, "classroom");
      const targetKind =
        kind === "start_group_instruction" || kind === "end_group_instruction" ? "group" : kind === "stop_learner" || kind === "resume_learner" ? "learner" : "all";
      if (body.targetKind !== undefined && body.targetKind !== targetKind) return refuse(reply, 400, "invalid_target", `${kind} targets ${targetKind}`);
      if (targetKind === "group" && !UUID_RE.test(String(body.groupId ?? ""))) return refuse(reply, 400, "group_required", "groupId required");
      if (targetKind === "learner" && !UUID_RE.test(String(body.learnerId ?? ""))) return refuse(reply, 400, "learner_required", "learnerId required");
      const groupId = targetKind === "group" ? body.groupId! : null;
      const learnerId = targetKind === "learner" ? body.learnerId! : null;

      if (groupId) {
        const [g] = await db.select().from(instructionalGroups).where(eq(instructionalGroups.id, groupId));
        if (!g || g.classroomId !== pre.classroom.id || (kind === "start_group_instruction" && g.status !== "active"))
          return refuse(reply, 404, "group_not_found", "group not found in this class");
      }
      if (learnerId && !(await assertLearnerInClass(db, pre.classroom, learnerId))) return refuse(reply, 403, "learner_not_enrolled", "learner is not in this class");

      const now = new Date();
      const result = await db.transaction(async (tx: any) => {
        const [locked] = await tx.select().from(classroomLiveSessions).where(eq(classroomLiveSessions.id, pre.session.id)).for("update");
        const [existing] = await tx
          .select()
          .from(classroomSessionCommands)
          .where(and(eq(classroomSessionCommands.liveSessionId, locked.id), eq(classroomSessionCommands.clientCommandId, body.clientCommandId!)));
        if (existing) {
          if (existing.kind !== kind || existing.groupId !== groupId || existing.learnerId !== learnerId) return { kind: "conflict" as const };
          return { kind: "replay" as const, command: existing, session: locked };
        }
        const session = await expireIfDue(tx, locked, now);
        const expiresAt = new Date(now.getTime() + CLASSROOM_COMMAND_TTL_SECONDS * 1000);
        const disposition = classroomCommandDisposition({ commandSessionId: pre.session.id, currentSessionId: session.id, sessionStatus: session.status as "live" | "ended", expiresAt, now });
        if (disposition !== "applied") return { kind: "stale" as const, session };
        const seq = session.commandSeq + 1;
        let sessionPatch: Record<string, unknown> = {};
        let commandDisposition: "applied" | "refused" = "applied";
        let refusalReason: string | null = null;
        let event: string | null = null;
        switch (kind) {
          case "pause_class":
            sessionPatch = { classMode: "class_paused", groupInstructionGroupId: null };
            event = "class_paused";
            break;
          case "resume_class":
            // Personal breaks / access holds / teacher stops live on the participant rows and are untouched.
            sessionPatch = { classMode: "individual", groupInstructionGroupId: null };
            event = "class_resumed";
            break;
          case "start_group_instruction":
            sessionPatch = { classMode: "group_instruction", groupInstructionGroupId: groupId };
            event = "group_instruction_started";
            break;
          case "end_group_instruction":
            if (session.classMode === "group_instruction" && session.groupInstructionGroupId === groupId) {
              sessionPatch = { classMode: "individual", groupInstructionGroupId: null };
              event = "group_instruction_ended";
            } else {
              commandDisposition = "refused";
              refusalReason = "group_not_in_instruction";
            }
            break;
          case "stop_learner":
          case "resume_learner": {
            const [p] = await tx
              .select()
              .from(classroomSessionParticipants)
              .where(and(eq(classroomSessionParticipants.liveSessionId, session.id), eq(classroomSessionParticipants.learnerId, learnerId!)));
            // The teacher owns only the stop flag: a resume never clears the
            // learner's break or an open access hold (they still show).
            if (!p) {
              commandDisposition = "refused";
              refusalReason = "learner_not_participating";
            } else {
              await recomputePersonalState(tx, p.id, { teacherStopped: kind === "stop_learner" });
            }
            break;
          }
          case "end_session":
            sessionPatch = { status: "ended", classMode: "individual", groupInstructionGroupId: null, endedAt: now, endReason: "teacher_ended" };
            event = "session_ended";
            break;
        }
        const [command] = await tx
          .insert(classroomSessionCommands)
          .values({
            tenantId: session.tenantId,
            liveSessionId: session.id,
            seq,
            kind,
            targetKind,
            groupId,
            learnerId,
            issuedByUserId: pre.caller.sub,
            clientCommandId: body.clientCommandId!,
            issuedAt: now,
            expiresAt,
            disposition: commandDisposition,
            refusalReason,
          })
          .returning();
        const [updated] = await tx
          .update(classroomLiveSessions)
          .set({ ...sessionPatch, commandSeq: seq, version: sql`${classroomLiveSessions.version} + 1` })
          .where(eq(classroomLiveSessions.id, session.id))
          .returning();
        if (kind === "end_session")
          await tx
            .update(classroomSessionParticipants)
            .set({ joinStatus: "absent", updatedAt: now })
            .where(and(eq(classroomSessionParticipants.liveSessionId, session.id), eq(classroomSessionParticipants.joinStatus, "expected")));
        if (event)
          await emitExperienceEvent(tx, {
            feature: "classroom",
            event,
            tenantId: session.tenantId,
            aggregateType: "classroom_live_session",
            aggregateId: session.id,
            transitionKey: `seq:${seq}`,
            contract: CONTRACT,
            categories: { role: pre.role, targetKind },
          });
        return { kind: "applied" as const, command, session: updated };
      });
      if (result.kind === "conflict") return refuse(reply, 409, "idempotency_key_conflict", "clientCommandId reused for a different command");
      if (result.kind === "stale")
        return refuse(reply, 409, "stale_session", "this class session has ended; the command had no effect", { recovery: { action: "start_new_session" }, sessionStatus: result.session.status });
      if (result.kind === "applied") {
        await audit(db, req, "CLASSROOM_COMMAND_ISSUED", result.session.tenantId, result.session.id, { kind, seq: result.command.seq, targetKind, disposition: result.command.disposition, role: pre.role });
        await publish(result.session.id, { type: kind === "end_session" ? "ended" : "command", seq: result.command.seq });
      }
      return reply.code(result.kind === "applied" ? 201 : 200).send({ command: commandView(result.command), session: sessionView(result.session), replayed: result.kind === "replay" });
    } finally {
      done();
    }
  });

  app.post("/api/learning/classroom-sessions/:sessionId/lead", async (req: Req, reply) => {
    const scope = await sessionTeacherScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    if (scope.session.status !== "live") return refuse(reply, 409, "session_ended", "this class session has ended");
    const [updated] = await db
      .update(classroomLiveSessions)
      .set({ leadUserId: scope.caller.sub, version: sql`${classroomLiveSessions.version} + 1` })
      .where(and(eq(classroomLiveSessions.id, scope.session.id), eq(classroomLiveSessions.status, "live")))
      .returning();
    if (!updated) return refuse(reply, 409, "session_ended", "this class session has ended");
    await audit(db, req, "CLASSROOM_COMMAND_ISSUED", updated.tenantId, updated.id, { kind: "take_lead", role: scope.role, previousLead: scope.session.leadUserId });
    await publish(updated.id, { type: "lead" });
    return sessionView(updated);
  });

  app.post("/api/learning/classroom-sessions/:sessionId/end", async (req: Req, reply) => {
    const scope = await sessionTeacherScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    if (scope.session.status !== "live") return { ...sessionView(scope.session), replayed: true };
    const now = new Date();
    const updated = await db.transaction(async (tx: any) => {
      const [u] = await tx
        .update(classroomLiveSessions)
        .set({ status: "ended", classMode: "individual", groupInstructionGroupId: null, endedAt: now, endReason: "teacher_ended", version: sql`${classroomLiveSessions.version} + 1` })
        .where(and(eq(classroomLiveSessions.id, scope.session.id), eq(classroomLiveSessions.status, "live")))
        .returning();
      if (!u) return null;
      await tx
        .update(classroomSessionParticipants)
        .set({ joinStatus: "absent", updatedAt: now })
        .where(and(eq(classroomSessionParticipants.liveSessionId, u.id), eq(classroomSessionParticipants.joinStatus, "expected")));
      await tx
        .update(classroomHelpRequests)
        .set({ status: "expired" })
        .where(and(eq(classroomHelpRequests.liveSessionId, u.id), eq(classroomHelpRequests.status, "open"), inArray(classroomHelpRequests.kind, ["help", "check_in"])));
      await emitExperienceEvent(tx, {
        feature: "classroom",
        event: "session_ended",
        tenantId: u.tenantId,
        aggregateType: "classroom_live_session",
        aggregateId: u.id,
        transitionKey: "end",
        contract: CONTRACT,
        categories: { role: scope.role, reason: "teacher_ended" },
      });
      return u;
    });
    const final = updated ?? (await loadLiveSession(db, scope.session.id))!;
    await audit(db, req, "CLASSROOM_SESSION_ENDED", final.tenantId, final.id, { reason: final.endReason, role: scope.role });
    await publish(final.id, { type: "ended" });
    return sessionView(final);
  });

  // ── Signals + review ───────────────────────────────────────────────────────
  app.get("/api/learning/classroom-sessions/:sessionId/signals", async (req: Req, reply) => {
    const scope = await sessionTeacherScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    await syncRoster(db, scope.session, scope.classroom);
    const now = new Date();
    return {
      contract: LEARNING_EXPERIENCE_CONTRACTS.classroomSignals,
      sessionId: scope.session.id,
      status: scope.session.status,
      classMode: scope.session.classMode,
      asOf: now.toISOString(),
      learners: await teachingSignals(db, scope.session, now),
      note: "signals are observations with freshness; inactivity or a lost connection is not confusion",
    };
  });

  app.get("/api/learning/classroom-sessions/:sessionId/review", async (req: Req, reply) => {
    const scope = await sessionTeacherScope(db, req, reply, req.params.sessionId);
    if (!scope) return;
    await syncRoster(db, scope.session, scope.classroom);
    const [assignment] = await db.select().from(teacherLessonAssignments).where(eq(teacherLessonAssignments.id, scope.session.assignmentId));
    return sessionReview(db, scope.session, assignment);
  });

  // ── Realtime (SSE): ids + seq only; clients re-read /me or /signals ────────
  app.get("/api/learning/classroom-sessions/:sessionId/stream", async (req: Req, reply) => {
    const sessionId = req.params.sessionId;
    if (!UUID_RE.test(sessionId)) return refuse(reply, 404, "session_not_found", "session not found");
    const caller = callerOf(req);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    let reauthorize: () => Promise<boolean>;
    let session: LiveSessionRow | null;
    if (caller.role === "LEARNER") {
      const scope = await learnerScope(db, req, reply, sessionId);
      if (!scope) return;
      session = scope.session;
      reauthorize = async () => assertLearnerInClass(db, scope.classroom, scope.self.learnerId);
    } else {
      const scope = await sessionTeacherScope(db, req, reply, sessionId);
      if (!scope) return;
      session = scope.session;
      reauthorize = async () => (await resolveClassroomAuthority(db, caller, scope.classroom.id)).ok;
    }
    if (session.status !== "live") return refuse(reply, 409, "session_ended", "this class session has ended", { recovery: { action: "continue_individually" } });
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    reply.raw.write(`event: state\ndata: ${JSON.stringify({ sessionId, latestSeq: session.commandSeq })}\n\n`);
    const bus = await getRealtimeBus();
    let closed = false;
    const end = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      void unsubscribe();
      try {
        reply.raw.end();
      } catch {
        /* already ended */
      }
    };
    const unsubscribe = await bus.subscribe(subjects.classroomSession(sessionId), async (payload) => {
      if (closed) return;
      // Re-authorize on EVERY delivery: an enrollment removal or a lost
      // co-teacher scope ends the stream instead of leaking further state.
      if (!(await reauthorize())) {
        try {
          reply.raw.write(`event: access_ended\ndata: ${JSON.stringify({ sessionId })}\n\n`);
        } catch {
          /* closed */
        }
        return end();
      }
      const p = (payload ?? {}) as Record<string, unknown>;
      try {
        reply.raw.write(`event: ${p.type === "ended" ? "ended" : "changed"}\ndata: ${JSON.stringify({ sessionId, seq: p.seq ?? null, type: p.type ?? "changed" })}\n\n`);
      } catch {
        return end();
      }
      if (p.type === "ended") end();
    });
    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(`event: ping\ndata: ${Date.now()}\n\n`);
      } catch {
        end();
      }
    }, 25_000);
    req.raw.on("close", end);
    req.raw.on("error", end);
  });
}

