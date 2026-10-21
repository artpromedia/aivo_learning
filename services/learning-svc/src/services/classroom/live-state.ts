/**
 * E3 live-session state, teaching signals, review and prepare read models
 * (classroom-live/v1, classroom-signals/v1, classroom-review/v1).
 *
 * The session row is the single ordering point: every command locks it,
 * takes the next `command_seq`, and stamps an expiry, so a delayed command
 * can never reach a later lesson (classroomCommandDisposition). Expiry of a
 * forgotten session is applied lazily (`ends_by`) on the next read/write.
 *
 * Signals are evidence-based and distinct — help requested, access issue,
 * connection stale, not joined, personal break, insufficient evidence,
 * consecutive incorrect checks — each with an observation time and
 * freshness. Inactivity or a lost connection is never labelled confusion;
 * attendance is never merged with understanding.
 */
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import {
  brainStates,
  classroomHelpRequests,
  classroomLiveSessions,
  classroomSessionParticipants,
  curriculumMisconceptions,
  instructionalGroupMembers,
  learnerAccessibilityPrefs,
  learnerMisconceptionHypotheses,
  learnerSettings,
  learnerSkillMastery,
  learners,
  lessonSessions,
  lessonShellEvents,
  teacherLessonAssignments,
} from "@aivo/db";
import {
  effectiveClassroomState,
  signalFreshness,
  type ClassroomLearnerSignal,
  type ClassroomSignalKind,
  type SignalFreshness,
} from "@aivo/aivo-intelligence-contracts";

export type LiveSessionRow = typeof classroomLiveSessions.$inferSelect;
export type ParticipantRow = typeof classroomSessionParticipants.$inferSelect;
export type AssignmentRow = typeof teacherLessonAssignments.$inferSelect;

/** Objective reference carried by an assignment's versioned snapshot. */
export function objectiveRefOf(snapshot: unknown): string | null {
  const s = (snapshot ?? {}) as Record<string, unknown>;
  for (const key of ["objectiveId", "skillCode", "skillId", "code", "objectiveRef"]) {
    const v = s[key];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 160);
  }
  return null;
}

/** Lazily end a session past its auto-end horizon (returns the current row). */
export async function expireIfDue(db: any, session: LiveSessionRow, now = new Date()): Promise<LiveSessionRow> {
  if (session.status !== "live" || session.endsBy.getTime() > now.getTime()) return session;
  const [ended] = await db
    .update(classroomLiveSessions)
    .set({
      status: "ended",
      classMode: "individual",
      groupInstructionGroupId: null,
      endedAt: now,
      endReason: "auto_expired",
      version: sql`${classroomLiveSessions.version} + 1`,
    })
    .where(and(eq(classroomLiveSessions.id, session.id), eq(classroomLiveSessions.status, "live")))
    .returning();
  if (ended) return ended;
  const [current] = await db.select().from(classroomLiveSessions).where(eq(classroomLiveSessions.id, session.id));
  return current;
}

export async function loadLiveSession(db: any, id: string, opts: { forUpdate?: boolean } = {}): Promise<LiveSessionRow | null> {
  const q = db.select().from(classroomLiveSessions).where(eq(classroomLiveSessions.id, id));
  const [row] = opts.forUpdate ? await q.for("update") : await q;
  if (!row) return null;
  return expireIfDue(db, row);
}

export async function learnerGroupIds(db: any, learnerId: string, groupIds: string[] | null = null): Promise<string[]> {
  const rows = await db
    .select({ groupId: instructionalGroupMembers.groupId })
    .from(instructionalGroupMembers)
    .where(
      and(
        eq(instructionalGroupMembers.learnerId, learnerId),
        isNull(instructionalGroupMembers.removedAt),
        ...(groupIds ? [inArray(instructionalGroupMembers.groupId, groupIds.length ? groupIds : ["00000000-0000-0000-0000-000000000000"])] : []),
      ),
    );
  return rows.map((r: { groupId: string }) => r.groupId);
}

export async function learnerEffectiveState(db: any, session: LiveSessionRow, participant: ParticipantRow) {
  const groupIds = session.groupInstructionGroupId ? await learnerGroupIds(db, participant.learnerId, [session.groupInstructionGroupId]) : [];
  return effectiveClassroomState({
    sessionStatus: session.status as "live" | "ended",
    classMode: session.classMode as "individual" | "class_paused" | "group_instruction",
    groupInstructionGroupId: session.groupInstructionGroupId,
    learnerGroupIds: groupIds,
    joinStatus: participant.joinStatus as never,
    personalState: participant.personalState as never,
  });
}

/** The learner's own lesson session bound to this assignment (existing lesson-shell owner). */
export async function assignmentLessonSessionFor(db: any, learnerId: string, assignmentId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: lessonSessions.id })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        sql`${lessonSessions.sessionData} -> 'lessonShell' -> 'entry' ->> 'assignmentId' = ${assignmentId}`,
      ),
    )
    .orderBy(desc(lessonSessions.startedAt))
    .limit(1);
  return row?.id ?? null;
}

export interface EvidenceSummary {
  attempted: number;
  correct: number;
  supported: number;
  consecutiveIncorrect: number;
  lastEvidenceAt: Date | null;
}

const VERDICT_TYPES = ["answer_correct", "answer_incorrect", "scaffold_applied", "response_recorded"];

/** Server verdicts on the learner's lesson session within the live window. */
export async function sessionEvidence(db: any, lessonSessionId: string | null, since: Date): Promise<EvidenceSummary> {
  const empty: EvidenceSummary = { attempted: 0, correct: 0, supported: 0, consecutiveIncorrect: 0, lastEvidenceAt: null };
  if (!lessonSessionId) return empty;
  const rows = await db
    .select({ eventType: lessonShellEvents.eventType, payload: lessonShellEvents.payload, createdAt: lessonShellEvents.createdAt })
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, lessonSessionId),
        inArray(lessonShellEvents.eventType, VERDICT_TYPES),
        gte(lessonShellEvents.createdAt, since),
        sql`${lessonShellEvents.payload} ? 'verdict'`,
      ),
    )
    .orderBy(desc(lessonShellEvents.createdAt))
    .limit(200);
  const out = { ...empty };
  let streakOpen = true;
  for (const r of rows as Array<{ eventType: string; payload: any; createdAt: Date }>) {
    const verdict = r.payload?.verdict ?? {};
    const graded = r.eventType === "answer_correct" || r.eventType === "answer_incorrect";
    if (!out.lastEvidenceAt) out.lastEvidenceAt = r.createdAt;
    if (graded) out.attempted++;
    if (r.eventType === "answer_correct" && verdict.practice !== "guided") out.correct++;
    if (verdict.practice === "guided" || r.eventType === "scaffold_applied") out.supported++;
    if (streakOpen) {
      if (r.eventType === "answer_incorrect") out.consecutiveIncorrect++;
      else if (graded) streakOpen = false;
    }
  }
  return out;
}

export interface ParticipantView {
  participant: ParticipantRow;
  displayName: string;
  lessonSessionId: string | null;
  evidence: EvidenceSummary;
  openRequests: Array<{ id: string; kind: string; status: string; createdAt: Date }>;
}

export async function participantViews(db: any, session: LiveSessionRow): Promise<ParticipantView[]> {
  const rows = await db
    .select({ participant: classroomSessionParticipants, displayName: learners.name })
    .from(classroomSessionParticipants)
    .innerJoin(learners, eq(classroomSessionParticipants.learnerId, learners.id))
    .where(eq(classroomSessionParticipants.liveSessionId, session.id))
    .orderBy(learners.name);
  const requests = await db
    .select()
    .from(classroomHelpRequests)
    .where(and(eq(classroomHelpRequests.liveSessionId, session.id), inArray(classroomHelpRequests.status, ["open", "acknowledged"])));
  const out: ParticipantView[] = [];
  for (const r of rows as Array<{ participant: ParticipantRow; displayName: string }>) {
    const lessonSessionId = r.participant.lessonSessionId ?? (await assignmentLessonSessionFor(db, r.participant.learnerId, session.assignmentId));
    out.push({
      participant: r.participant,
      displayName: r.displayName,
      lessonSessionId,
      evidence: await sessionEvidence(db, lessonSessionId, session.startedAt),
      openRequests: (requests as any[])
        .filter((q) => q.learnerId === r.participant.learnerId)
        .map((q) => ({ id: q.id, kind: q.kind, status: q.status, createdAt: q.createdAt })),
    });
  }
  return out;
}

function signal(kind: ClassroomSignalKind, observedAt: Date | null, now: Date, detail?: string) {
  return {
    kind,
    observedAt: observedAt ? observedAt.toISOString() : null,
    freshness: signalFreshness(observedAt, now) as SignalFreshness,
    ...(detail ? { detail } : {}),
  };
}

export async function teachingSignals(db: any, session: LiveSessionRow, now = new Date()): Promise<ClassroomLearnerSignal[]> {
  const views = await participantViews(db, session);
  const out: ClassroomLearnerSignal[] = [];
  for (const v of views) {
    const p = v.participant;
    const signals: ClassroomLearnerSignal["signals"] = [];
    const joined = p.joinStatus === "joined";
    if (!joined) signals.push(signal("not_joined", p.leftAt ?? null, now, p.joinStatus));
    for (const q of v.openRequests) {
      signals.push(signal(q.kind === "access_issue" ? "access_issue" : "help_requested", q.createdAt, now, q.kind));
    }
    if (p.personalState === "access_hold" && !v.openRequests.some((q) => q.kind === "access_issue"))
      signals.push(signal("access_issue", p.updatedAt, now, "access_hold"));
    if (p.personalState === "personal_break") signals.push(signal("on_personal_break", p.updatedAt, now));
    if (joined) {
      const seen = signalFreshness(p.lastSeenAt ?? null, now);
      if (seen === "stale" || seen === "unavailable") signals.push(signal("connection_stale", p.lastSeenAt ?? null, now));
      if (v.evidence.consecutiveIncorrect >= 2)
        signals.push(signal("needs_check_in_evidence", v.evidence.lastEvidenceAt, now, `consecutive_incorrect:${v.evidence.consecutiveIncorrect}`));
      else if (v.evidence.attempted < 2) signals.push(signal("insufficient_evidence", v.evidence.lastEvidenceAt, now, `attempted:${v.evidence.attempted}`));
      else signals.push(signal("progressing", v.evidence.lastEvidenceAt, now));
    }
    out.push({
      learnerId: p.learnerId,
      displayName: v.displayName,
      joinStatus: p.joinStatus as never,
      effectiveState: await learnerEffectiveState(db, session, p),
      signals,
      evidence: {
        attempted: v.evidence.attempted,
        correct: v.evidence.correct,
        supported: v.evidence.supported,
        lastEvidenceAt: v.evidence.lastEvidenceAt ? v.evidence.lastEvidenceAt.toISOString() : null,
      },
    });
  }
  return out;
}

const EVIDENCED_MISCONCEPTION_STATUSES = ["supported-by-evidence", "remediation-active", "recurring"];

export async function sessionReview(db: any, session: LiveSessionRow, assignment: AssignmentRow, now = new Date()) {
  const views = await participantViews(db, session);
  const learnerIds = views.map((v) => v.participant.learnerId);
  const attendance = { expected: 0, joined: 0, left: 0, absent: 0, removed: 0 } as Record<string, number>;
  for (const v of views) {
    const status = v.participant.joinStatus === "expected" && session.status === "ended" ? "absent" : v.participant.joinStatus;
    attendance[status] = (attendance[status] ?? 0) + 1;
  }
  const objectiveRef = session.objectiveRef;
  const hypotheses = learnerIds.length
    ? await db
        .select({
          learnerId: learnerMisconceptionHypotheses.learnerId,
          misconceptionId: learnerMisconceptionHypotheses.misconceptionId,
          skillId: learnerMisconceptionHypotheses.skillId,
          supportingEvidenceIds: learnerMisconceptionHypotheses.supportingEvidenceIds,
          lastObservedAt: learnerMisconceptionHypotheses.lastObservedAt,
          label: curriculumMisconceptions.label,
        })
        .from(learnerMisconceptionHypotheses)
        .innerJoin(curriculumMisconceptions, eq(learnerMisconceptionHypotheses.misconceptionId, curriculumMisconceptions.id))
        .where(
          and(
            eq(learnerMisconceptionHypotheses.tenantId, session.tenantId),
            inArray(learnerMisconceptionHypotheses.learnerId, learnerIds),
            inArray(learnerMisconceptionHypotheses.status, EVIDENCED_MISCONCEPTION_STATUSES),
            ...(objectiveRef ? [eq(learnerMisconceptionHypotheses.skillId, objectiveRef)] : []),
          ),
        )
    : [];
  const misconceptionMap = new Map<string, { misconceptionId: string; label: string; learnerIds: string[]; evidenceCount: number; lastObservedAt: string }>();
  for (const h of hypotheses as any[]) {
    const evidence = Array.isArray(h.supportingEvidenceIds) ? h.supportingEvidenceIds.length : 0;
    if (evidence === 0) continue; // never a misconception without evidence
    const entry = misconceptionMap.get(h.misconceptionId) ?? {
      misconceptionId: h.misconceptionId,
      label: h.label,
      learnerIds: [] as string[],
      evidenceCount: 0,
      lastObservedAt: new Date(0).toISOString(),
    };
    if (!entry.learnerIds.includes(h.learnerId)) entry.learnerIds.push(h.learnerId);
    entry.evidenceCount += evidence;
    if (new Date(h.lastObservedAt).toISOString() > entry.lastObservedAt) entry.lastObservedAt = new Date(h.lastObservedAt).toISOString();
    misconceptionMap.set(h.misconceptionId, entry);
  }
  const misconceptions = [...misconceptionMap.values()];
  const checkIns = views
    .map((v) => {
      const reasons: string[] = [];
      if (v.evidence.consecutiveIncorrect >= 2) reasons.push("consecutive_incorrect_checks");
      if (v.openRequests.some((q) => q.kind !== "access_issue")) reasons.push("open_help_request");
      if (v.participant.personalState === "access_hold" || v.openRequests.some((q) => q.kind === "access_issue")) reasons.push("unresolved_access_issue");
      return { learnerId: v.participant.learnerId, displayName: v.displayName, reasons };
    })
    .filter((c) => c.reasons.length > 0);
  const followUpIds = views.filter((v) => v.evidence.consecutiveIncorrect >= 2).map((v) => v.participant.learnerId);
  const catchUpIds = views
    .filter((v) => v.participant.joinStatus !== "joined" && v.participant.joinStatus !== "removed")
    .map((v) => v.participant.learnerId);
  const objective = assignment.objectiveSnapshot ?? {};
  // Each suggestion carries its own teacher-facing `title` (English); `kind`
  // stays the stable key for localized copy. `approveVia.body.title` is the
  // name of the assignment approval would create, not the suggestion's title.
  const nextTeaching: Array<Record<string, unknown>> = [];
  if (followUpIds.length)
    nextTeaching.push({
      kind: "small_group_reteach",
      title: `Small-group reteach: ${assignment.title}`,
      reason: "consecutive_incorrect_checks",
      learnerIds: followUpIds,
      approveVia: {
        method: "POST",
        path: "/api/learning/assignments",
        body: { title: `${assignment.title} — follow-up`, subject: assignment.subject, learnerIds: followUpIds, objectiveSnapshot: objective },
      },
    });
  if (catchUpIds.length)
    nextTeaching.push({
      kind: "catch_up_for_missed_session",
      title: `Catch-up for the missed session: ${assignment.title}`,
      reason: "did_not_join",
      learnerIds: catchUpIds,
      approveVia: {
        method: "POST",
        path: "/api/learning/assignments",
        body: { title: `${assignment.title} — catch up`, subject: assignment.subject, learnerIds: catchUpIds, objectiveSnapshot: objective },
      },
    });
  for (const m of misconceptions)
    nextTeaching.push({ kind: "address_misconception", title: `Address a misconception: ${m.label}`, reason: "evidence_backed_misconception", misconceptionId: m.misconceptionId, learnerIds: m.learnerIds, approveVia: null });
  const evidenced = views.filter((v) => v.evidence.attempted >= 2);
  if (evidenced.length && !followUpIds.length)
    nextTeaching.push({ kind: "continue_to_next_objective", title: "Continue to the next objective", reason: "no_check_in_evidence", learnerIds: evidenced.map((v) => v.participant.learnerId), approveVia: null });
  return {
    contract: "classroom-review/v1" as const,
    sessionId: session.id,
    status: session.status,
    asOf: now.toISOString(),
    assignment: { id: assignment.id, version: session.assignmentVersion, title: assignment.title, objectiveRef },
    attendance,
    understanding: views.map((v) => ({
      learnerId: v.participant.learnerId,
      displayName: v.displayName,
      joinStatus: v.participant.joinStatus,
      evidence: {
        attempted: v.evidence.attempted,
        correct: v.evidence.correct,
        supported: v.evidence.supported,
        lastEvidenceAt: v.evidence.lastEvidenceAt ? v.evidence.lastEvidenceAt.toISOString() : null,
        status: v.evidence.attempted === 0 ? "unavailable" : v.evidence.attempted < 2 ? "insufficient" : "available",
      },
    })),
    misconceptions,
    misconceptionsReason: misconceptions.length ? null : "no_evidence_backed_misconceptions",
    needsCheckIn: checkIns,
    workToReview: views.flatMap((v) =>
      v.openRequests.map((q) => ({ helpRequestId: q.id, learnerId: v.participant.learnerId, kind: q.kind, status: q.status, createdAt: q.createdAt.toISOString() })),
    ),
    nextTeaching,
    integrations: {
      gradebook: { service: "family-svc", path: "/api/family/teacher/grade-assignments" },
      familyMessaging: { service: "comms-svc", path: "/api/comms/threads" },
      classroomSync: { service: "integration-svc", path: "/api/integrations/teacher/classes" },
    },
  };
}

/**
 * Canonical-ish access codes from the shapes the existing owners store:
 * string arrays, `{ code | key | name | type }` objects, or `{ code: true }`
 * maps. Free text is normalized to a slug; nothing is inferred.
 */
export function accommodationsOf(value: unknown): string[] {
  const slug = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
  if (Array.isArray(value)) {
    return value
      .map((v) => (typeof v === "string" ? v : v && typeof v === "object" ? ((v as any).code ?? (v as any).key ?? (v as any).name ?? (v as any).type) : null))
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .map(slug);
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v === true || (v && typeof v === "object" && (v as any).enabled === true))
      .map(([k]) => slug(k));
  }
  return [];
}

/** Adult-only access needs from the existing owners (never learner copy). */
export async function accessNeeds(db: any, learnerIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, Set<string>>();
  const add = (id: string, codes: string[]) => {
    const set = out.get(id) ?? new Set<string>();
    for (const c of codes) set.add(c);
    out.set(id, set);
  };
  if (!learnerIds.length) return new Map();
  const brain = await db.select({ learnerId: brainStates.learnerId, value: brainStates.activeAccommodations }).from(brainStates).where(inArray(brainStates.learnerId, learnerIds));
  for (const r of brain as any[]) add(r.learnerId, accommodationsOf(r.value));
  const settings = await db.select({ learnerId: learnerSettings.learnerId, value: learnerSettings.accommodations }).from(learnerSettings).where(inArray(learnerSettings.learnerId, learnerIds));
  for (const r of settings as any[]) add(r.learnerId, accommodationsOf(r.value));
  const prefs = await db.select({ learnerId: learnerAccessibilityPrefs.learnerId, value: learnerAccessibilityPrefs.prefs }).from(learnerAccessibilityPrefs).where(inArray(learnerAccessibilityPrefs.learnerId, learnerIds));
  for (const r of prefs as any[]) add(r.learnerId, accommodationsOf(r.value));
  return new Map([...out.entries()].map(([k, v]) => [k, [...v].sort()]));
}

export async function objectiveEvidence(db: any, learnerIds: string[], skillId: string | null, now = new Date()) {
  const out = new Map<string, { status: "current" | "stale" | "unavailable"; independentObs: number; supportedObs: number; lastEvidenceAt: string | null }>();
  for (const id of learnerIds) out.set(id, { status: "unavailable", independentObs: 0, supportedObs: 0, lastEvidenceAt: null });
  if (!skillId || !learnerIds.length) return out;
  const rows = await db
    .select({
      learnerId: learnerSkillMastery.learnerId,
      independentObs: learnerSkillMastery.independentObs,
      supportedObs: learnerSkillMastery.supportedObs,
      lastEvidenceAt: learnerSkillMastery.lastEvidenceAt,
    })
    .from(learnerSkillMastery)
    .where(and(inArray(learnerSkillMastery.learnerId, learnerIds), eq(learnerSkillMastery.skillId, skillId)));
  for (const r of rows as any[]) {
    const last: Date | null = r.lastEvidenceAt ?? null;
    const ageDays = last ? (now.getTime() - last.getTime()) / 86_400_000 : Infinity;
    out.set(r.learnerId, {
      status: !last ? "unavailable" : ageDays <= 30 ? "current" : "stale",
      independentObs: r.independentObs ?? 0,
      supportedObs: r.supportedObs ?? 0,
      lastEvidenceAt: last ? last.toISOString() : null,
    });
  }
  return out;
}
