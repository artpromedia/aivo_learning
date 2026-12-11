import { RoleTaskInputError } from "../lib/role-task-page.js";
import { FastifyInstance, FastifyRequest } from "fastify";
import { asc, eq, and, gte, inArray, lt, desc, sql } from "drizzle-orm";
import { rosterIepSummaries } from "../lib/roster-iep.js";
import { learners, brainStates, iepGoals, runPrincipalScoped, learnerTherapists, therapyGoals, therapySessionNoteEntries, therapySessions } from "@aivo/db";
import { readIdempotencyKey, runReceipted, sendReceipted, ReceiptedConflict } from "../lib/mobile-receipt.js";
import { authenticateRequest, isUuid, runScoped, type AuthUser } from "../auth.js";
import {
  authorizeLearnerRead,
  listCareTeamLearnerIds,
  sendLearnerReadDenied,
  IEP_GOALS_READ,
  IEP_GOAL_CONTRIBUTE,
  PROGRESS_READ,
  THERAPIST_CASELOAD_READ,
  THERAPY_GOALS_READ,
  THERAPY_GOAL_CONTRIBUTE,
  THERAPY_SESSIONS_READ,
} from "../lib/learner-read-access.js";
import {
  getRoleTasksSchema,
  getTherapistNotesDueCountSchema,
  getTherapistSessionNoteHistorySchema,
  getTherapistSessionNotesSchema,
  getTherapistTodaySchema,
  postTherapistSessionNoteSchema,
  postTherapistGoalSchema,
  patchTherapistGoalSchema,
} from "./schemas.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { insufficientEvidence, measureMastery } from "../lib/mastery.js";
import { pageRoster, resolvePageSize, ROSTER_SCAN_LIMIT } from "../lib/teacher-roster.js";
import { assertLegacyIepWritesAllowed, IepCanonicalCutoverError } from "../lib/iep-cutover.js";
import { buildRoleTaskFeed } from "../lib/role-tasks.js";
import { createLogger } from "@aivo/observability";
import { KINDS_BY_ROLE, type RoleTaskRole, type RoleTaskKind } from "@aivo/role-tasks";
import {
  listSessionNotes,
  saveSessionNote,
  sessionNoteHistory,
  type NoteVisibility,
} from "../lib/session-notes.js";
import {
  dayRangeInZone,
  deriveGoalStatus,
  measureGoal,
  parseDurationMinutes,
  resolvePractitioners,
  resolveViewerTimeZone,
  type DayRange,
  type PractitionerIdentity,
} from "../lib/therapy.js";

const sessionNoteLog = createLogger("family-svc.session-notes");

function level(pct: number): "new" | "building" | "on_grade" | "advanced" {
  if (pct >= 85) return "advanced";
  if (pct >= 70) return "on_grade";
  if (pct >= 40) return "building";
  return "new";
}
// masteryAvg is gone (R19): averaging "no evidence" to 0 is exactly the
// defect — the caseload now uses the canonical measureMastery, whose
// insufficient-evidence result is null, never zero ability.
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
const initials = (name: string) => (name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();

/** Composite therapist caseload + KPIs (M4/Phase-2): the therapist's ACCEPTED learner_therapists,
 * joined with mastery (brain_states) + IEP (iep_goals) into RosterStudent[] / Kpi[]. */
export async function registerTherapistRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /** The clinician's own day, never the server's. See lib/therapy.ts. */
  async function viewerDay(
    request: FastifyRequest,
    userId: string,
    now: Date = new Date(),
  ): Promise<DayRange> {
    const hint = (request.query as { tz?: string } | undefined)?.tz ?? null;
    const { timeZone, source } = await resolveViewerTimeZone(db, userId, hint);
    return dayRangeInZone(now, timeZone, source);
  }

  const fmtTimeInZone = (d: Date, timeZone: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);

  /** One projected session row, with unknowns left unknown. */
  interface ProjectedSession {
    id: string;
    learnerId: string;
    startsAt: string;
    /** null when no duration was recorded — never a default 45 minutes. */
    endsAt: string | null;
    durationMinutes: number | null;
    /** The recorded discipline (SLP/OT/PT/...), null when unrecorded. */
    discipline: string | null;
    provider: string | null;
    credentials: string | null;
    focus: string | null;
    hasNote: boolean;
  }

  /**
   * Project therapy_sessions rows into session facts.
   *
   * `focus` comes from the goal domains the session actually addressed, or
   * the learner's own therapy-goal domain — not a constant. `provider` and
   * `discipline` come from the care-team link the session records.
   */
  async function projectSessions(
    rows: Record<string, any>[],
    tenantId: string | null,
  ): Promise<ProjectedSession[]> {
    const practitioners = await resolvePractitioners(
      db,
      tenantId,
      rows.map((r) => r.therapistId).filter((id): id is string => Boolean(id)),
    );
    // Goal domains, for the focus of a session that names the goals it worked.
    const goalIds = [
      ...new Set(
        rows.flatMap((r) => (Array.isArray(r.goalsAddressed) ? r.goalsAddressed : [])),
      ),
    ].filter(isUuid);
    // A batch may contain several learners. A goal id in legacy JSON is
    // only a reference, never authority to display a different child's goal.
    const domainByGoal = new Map<string, string>();
    const key = (tenant: string, learner: string, goal: string) => `${tenant}:${learner}:${goal}`;
    if (goalIds.length > 0) {
      const goalRows = await db
        .select({ id: therapyGoals.id, domain: therapyGoals.domain, learnerId: therapyGoals.learnerId, tenantId: therapyGoals.tenantId })
        .from(therapyGoals)
        .where(and(
          inArray(therapyGoals.id, goalIds),
          inArray(therapyGoals.learnerId, rows.map((r) => r.learnerId)),
          inArray(therapyGoals.tenantId, rows.map((r) => r.tenantId)),
        ));
      for (const g of goalRows) if (g.domain) domainByGoal.set(key(g.tenantId, g.learnerId, g.id), g.domain);
    }

    return rows.map((row) => {
      const start = row.sessionDate instanceof Date ? row.sessionDate : new Date(row.sessionDate);
      const minutes = parseDurationMinutes(row.duration);
      const link = row.therapistId ? practitioners.get(row.therapistId) : undefined;
      const practitioner: PractitionerIdentity | undefined =
        link && link.learnerId === row.learnerId && link.tenantId === row.tenantId ? link : undefined;
      const addressed = Array.isArray(row.goalsAddressed) ? row.goalsAddressed : [];
      const domains = [
        ...new Set(
          addressed
            .map((id: unknown) => (typeof id === "string" ? domainByGoal.get(key(row.tenantId, row.learnerId, id)) : undefined))
            .filter((d: string | undefined): d is string => Boolean(d)),
        ),
      ];
      return {
        id: row.id,
        learnerId: row.learnerId,
        startsAt: start.toISOString(),
        endsAt: minutes !== null ? new Date(start.getTime() + minutes * 60_000).toISOString() : null,
        durationMinutes: minutes,
        discipline: practitioner?.specialty ?? null,
        provider: practitioner?.specialty ?? null,
        credentials: practitioner?.credentials ?? null,
        focus: domains.length > 0 ? domains.join(", ") : null,
        hasNote: typeof row.notes === "string" && row.notes.trim().length > 0,
      };
    });
  }

  type CaseloadClaims = Pick<AuthUser, "sub" | "tenantId" | "role">;

  /** Thrown by the caseload loaders when the relationship lookup fails; routes answer the uniform closed denial. */
  class CaseloadUnavailable extends Error {}

  /**
   * The learner ids on the clinician's caseload, DECIDED under `policy`
   * (audit A01 / C01 fix round 2, F2). This used to be "every learner with
   * an ACCEPTED learner_therapists row" — no canonical grant, tombstone,
   * expiry, permission or sensitivity — so a relationship the parent had
   * revoked / suspended (or a grant that expired, or a zero-permission grant)
   * still listed the learner, their IEP flag, mastery and the clinical
   * therapy-session list while every per-learner read denied it. Now the
   * canonical bulk decision (`listCareTeamLearnerIds` → the resolver's own
   * grant entries: canonical grants with permissions, legacy links at the
   * catalogue defaults, active caseload assignments, minus B11 tombstones)
   * decides membership per surface; a lookup failure is a closed read, never
   * an empty caseload. A clinician holding two accepted roles on one learner
   * still yields ONE learner (the decision is per learner).
   */
  async function caseloadIdsUnder<K extends string>(
    claims: CaseloadClaims,
    policy: typeof THERAPY_SESSIONS_READ,
    extras?: Record<K, typeof THERAPY_SESSIONS_READ>,
  ) {
    const access = await listCareTeamLearnerIds(db, claims, policy, extras);
    if (!access.ok) throw new CaseloadUnavailable(access.reason);
    return access;
  }

  /** Answer the uniform closed denial for a caseload lookup failure; rethrow anything else. */
  function denyIfUnavailable(err: unknown, reply: any) {
    if (err instanceof CaseloadUnavailable) {
      return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
    }
    throw err;
  }

  /**
   * Bounded caseload read model (R19, 2026-09-17 recheck) — the therapist
   * mirror of the teacher roster fix (lib/teacher-roster.ts).
   *
   * The pre-fix loop ran SIX sequential queries PER learner over an
   * unbounded id list, and averaged missing mastery evidence to 0 — an
   * unassessed child read as "0% · new". Now: bounded flat statements
   * regardless of caseload size (capped in SQL, truncation REPORTED), and
   * mastery uses the canonical measurement — no evidence is
   * `insufficient_evidence` with null pct/level, never zero ability.
   *
   * Membership is the canonical caseload decision (THERAPIST_CASELOAD_READ);
   * each row's extras are tiered from the same grant facts — `hasIep` /
   * `goalsCount` on IEP_GOALS_READ, `mastery` on PROGRESS_READ, today's
   * sessions on THERAPY_SESSIONS_READ — and OMITTED (named in `withheld`)
   * when the reader's authority does not cover them, never sent as a
   * placeholder value.
   */
  async function caseload(claims: CaseloadClaims, day: DayRange) {
    const access = await caseloadIdsUnder(claims, THERAPIST_CASELOAD_READ, {
      iep: IEP_GOALS_READ,
      // The therapy-goal domain shown as `focus` is therapy-goal existence +
      // content (C01 fix round 3, F6) — tiered on the goals policy.
      goals: THERAPY_GOALS_READ,
      mastery: PROGRESS_READ,
      sessions: THERAPY_SESSIONS_READ,
    });
    const learnerIds = access.learnerIds;
    const tiersFor = (learnerId: string) =>
      access.extras.get(learnerId) ?? { iep: false, goals: false, mastery: false, sessions: false };
    if (learnerIds.length === 0) return { rows: [], truncated: false, linkedTotal: 0, tiersFor };

    // Learners, ordered and CAPPED in SQL; one extra row detects truncation.
    const learnerRows = await runPrincipalScoped(db, claims, tx => tx
      .select({ id: learners.id, name: learners.name, tenantId: learners.tenantId })
      .from(learners)
      .where(inArray(learners.id, learnerIds))
      .orderBy(asc(learners.name), asc(learners.id))
      .limit(ROSTER_SCAN_LIMIT + 1));
    const truncated = learnerRows.length > ROSTER_SCAN_LIMIT;
    const scoped = truncated ? learnerRows.slice(0, ROSTER_SCAN_LIMIT) : learnerRows;
    const ids = scoped.map((r) => String(r.id));
    if (ids.length === 0) return { rows: [], truncated, linkedTotal: learnerIds.length, tiersFor };

    const now = new Date();
    const [brainRows, iepByLearner, therapyGoalRows, lastSessionRows, todayRows] =
      await Promise.all([
        db
          .select({
            learnerId: brainStates.learnerId,
            masteryLevels: brainStates.masteryLevels,
            updatedAt: brainStates.updatedAt,
          })
          .from(brainStates)
          .where(inArray(brainStates.learnerId, ids)),
        rosterIepSummaries(db, scoped.filter(learner => tiersFor(learner.id).iep), now),
        db
          .select({
            learnerId: therapyGoals.learnerId,
            domain: therapyGoals.domain,
            createdAt: therapyGoals.createdAt,
          })
          .from(therapyGoals)
          .where(inArray(therapyGoals.learnerId, ids)),
        // The most recent session that has actually HAPPENED (upper-bounded
        // at now), so a future appointment is not reported as "last active".
        db
          .select({
            learnerId: therapySessions.learnerId,
            lastAt: sql<Date | null>`max(${therapySessions.sessionDate})`,
          })
          .from(therapySessions)
          .where(and(inArray(therapySessions.learnerId, ids), lt(therapySessions.sessionDate, now)))
          .groupBy(therapySessions.learnerId),
        // GL-F05: TODAY is a half-open range in the CLINICIAN's timezone —
        // one ranged query across the whole caseload, kept in order.
        db
          .select()
          .from(therapySessions)
          .where(
            and(
              inArray(therapySessions.learnerId, ids),
              gte(therapySessions.sessionDate, day.start),
              lt(therapySessions.sessionDate, day.endExclusive),
            ),
          )
          .orderBy(therapySessions.sessionDate),
      ]);

    // A learner can hold more than one brain row historically; keep the newest.
    const brainByLearner = new Map<string, { masteryLevels: unknown; updatedAt: Date | null }>();
    for (const row of brainRows as any[]) {
      const prev = brainByLearner.get(String(row.learnerId));
      const at = row.updatedAt ? new Date(row.updatedAt) : null;
      if (!prev || (at && (!prev.updatedAt || at > prev.updatedAt))) {
        brainByLearner.set(String(row.learnerId), { masteryLevels: row.masteryLevels, updatedAt: at });
      }
    }
    // Latest therapy-goal domain per learner (flat read, reduced here —
    // caseloads are tens, goals per learner a handful).
    const focusByLearner = new Map<string, { domain: string | null; at: number }>();
    for (const row of therapyGoalRows as any[]) {
      const at = row.createdAt ? new Date(row.createdAt).getTime() : 0;
      const prev = focusByLearner.get(String(row.learnerId));
      if (!prev || at > prev.at) {
        focusByLearner.set(String(row.learnerId), { domain: row.domain ?? null, at });
      }
    }
    const lastByLearner = new Map<string, Date | null>(
      (lastSessionRows as any[]).map((r) => [
        String(r.learnerId),
        r.lastAt ? new Date(r.lastAt) : null,
      ]),
    );
    // Project today's sessions ONCE per tenant (practitioner resolution is
    // tenant-scoped), then bucket per learner in their stored order.
    const tenantByLearner = new Map<string, string | null>(
      scoped.map((r) => [String(r.id), r.tenantId ? String(r.tenantId) : null]),
    );
    const todayByTenant = new Map<string | null, Record<string, any>[]>();
    for (const row of todayRows as any[]) {
      const tenantId = tenantByLearner.get(String(row.learnerId)) ?? null;
      const list = todayByTenant.get(tenantId) ?? [];
      list.push(row);
      todayByTenant.set(tenantId, list);
    }
    const todayByLearner = new Map<string, ProjectedSession[]>();
    for (const [tenantId, rows] of todayByTenant) {
      const projected = await projectSessions(rows, tenantId);
      for (const session of projected) {
        const list = todayByLearner.get(String(session.learnerId)) ?? [];
        list.push(session);
        todayByLearner.set(String(session.learnerId), list);
      }
    }

    const rows = scoped.map((learner: any) => {
      const tiers = tiersFor(String(learner.id));
      const brain = brainByLearner.get(String(learner.id));
      // No evidence is UNKNOWN, never 0% ability (R19).
      const mastery = brain
        ? measureMastery(brain.masteryLevels, brain.updatedAt, now)
        : insufficientEvidence();
      const measured = mastery.value !== null;
      const iep = iepByLearner.get(String(learner.id));
      const name = (learner.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
      const lastAt = lastByLearner.get(String(learner.id)) ?? null;
      const todaySessions = tiers.sessions ? (todayByLearner.get(String(learner.id)) ?? []) : [];
      const firstToday = todaySessions[0];
      const withheld: string[] = [];
      if (!tiers.iep) withheld.push("hasIep", "goalsCount");
      if (!tiers.goals) withheld.push("focus");
      if (!tiers.mastery) withheld.push("mastery", "masteryPct", "masteryLevel", "lastActive", "lastActiveAt");
      if (!tiers.sessions) withheld.push("todaySessions", "todaySessionCount", "nextSession", "time");
      return {
        id: learner.id,
        name,
        initials: initials(name),
        avatarColor: COLORS[name.length % COLORS.length],
        // No therapy goal on file is NOT "Therapy" — say nothing rather than
        // implying a focus nobody recorded. Projected only when the reader's
        // authority covers the therapy goals (THERAPY_GOALS_READ tier).
        ...(tiers.goals ? { focus: focusByLearner.get(String(learner.id))?.domain ?? null } : {}),
        ...(tiers.iep ? { hasIep: iep?.hasIep ?? false, goalsCount: iep?.goals ?? 0 } : {}),
        ...(tiers.mastery
          ? {
              masteryPct: measured ? Math.round(mastery.value!) : null,
              masteryLevel: measured ? level(mastery.value!) : null,
              /** The measurement with its provenance — render this, not a bare number. */
              mastery,
              lastActive: lastAt ? lastAt.toISOString().slice(0, 10) : null,
              lastActiveAt: lastAt ? lastAt.toISOString() : null,
            }
          : {}),
        ...(tiers.sessions
          ? {
              /** EVERY session today, in order — not just the first. */
              todaySessions,
              todaySessionCount: todaySessions.length,
              ...(firstToday
                ? {
                    nextSession: `Today ${fmtTimeInZone(new Date(firstToday.startsAt), day.timeZone)}`,
                    time: fmtTimeInZone(new Date(firstToday.startsAt), day.timeZone),
                  }
                : {}),
            }
          : {}),
        ...(withheld.length ? { withheld } : {}),
      };
    });
    return { rows, truncated, linkedTotal: learnerIds.length, tiersFor };
  }

  /** `caseload`, answering the uniform closed denial on a lookup failure (null after replying). */
  async function caseloadOr403(claims: CaseloadClaims, day: DayRange, reply: any) {
    try {
      return await caseload(claims, day);
    } catch (err) {
      denyIfUnavailable(err, reply);
      return null;
    }
  }

  /** The caseload ids under the sessions/notes policy, or null after the closed denial. */
  async function caseloadIdsOr403(claims: CaseloadClaims, reply: any): Promise<string[] | null> {
    try {
      return await caseloadIds(claims);
    } catch (err) {
      denyIfUnavailable(err, reply);
      return null;
    }
  }

  app.get("/api/family/therapist/caseload", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const day = await viewerDay(request, claims.sub);
    const facts = await caseloadOr403(claims, day, reply);
    if (!facts) return;
    const query = (request.query ?? {}) as { pageSize?: string; cursor?: string };
    // Paged shape ONLY when asked for (D05 "support paged caseloads"): the
    // shipped clients read the plain array and keep doing so.
    if (query.pageSize !== undefined || query.cursor !== undefined) {
      return pageRoster(
        facts.rows,
        query.cursor ?? null,
        resolvePageSize(query.pageSize),
        facts.truncated,
      );
    }
    reply.header("x-caseload-truncated", String(facts.truncated));
    return facts.rows;
  });

  // Today's REAL sessions across the caseload (drives the therapist home
  // "today" panel — previously the whole caseload was presented as having a
  // 9:00 session every day).
  app.get("/api/family/therapist/today", { schema: getTherapistTodaySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const day = await viewerDay(request, claims.sub);
    const facts = await caseloadOr403(claims, day, reply);
    if (!facts) return;
    return facts.rows.filter((s) => (s.todaySessionCount ?? 0) > 0);
  });

  app.get("/api/family/therapist/kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const day = await viewerDay(request, claims.sub);
    const facts = await caseloadOr403(claims, day, reply);
    if (!facts) return;
    const c = facts.rows;
    const goals = c.reduce((a, s) => a + (s.goalsCount ?? 0), 0);
    // Session counts derive ONLY from the rows whose sessions tier the
    // reader's authority covers (C01 fix round 3, F6) — the same rule that
    // withholds `todaySessions` on the row and the learner on /sessions.
    const ids = c.filter((s) => facts.tiersFor(String(s.id)).sessions).map((s) => s.id);
    let sessionsToday = 0;
    let sessions30d = 0;
    let sessionsUpcoming = 0;
    if (ids.length) {
      const now = new Date();
      const since = new Date(now.getTime() - 30 * 86_400_000);
      const rows = await db
        .select({ sessionDate: therapySessions.sessionDate })
        .from(therapySessions)
        .where(inArray(therapySessions.learnerId, ids));
      for (const r of rows) {
        const at = r.sessionDate instanceof Date ? r.sessionDate : new Date(r.sessionDate as unknown as string);
        if (!Number.isFinite(at.getTime())) continue;
        // Half-open, timezone-aware. The pre-fix `at >= today` had no upper
        // bound, so every FUTURE session was counted as one held today.
        if (at >= day.start && at < day.endExclusive) sessionsToday += 1;
        if (at >= since && at < now) sessions30d += 1;
        if (at >= now) sessionsUpcoming += 1;
      }
    }
    return [
      { label: "Caseload", value: String(c.length) },
      { label: "Active goals", value: String(goals) },
      { label: "Sessions today", value: String(sessionsToday) },
      { label: "Sessions (30d)", value: String(sessions30d) },
      { label: "Upcoming", value: String(sessionsUpcoming) },
    ];
  });

  /**
   * The learners whose therapy sessions / session notes / session summaries
   * the caller may read: the canonical caseload decided under
   * THERAPY_SESSIONS_READ (see caseloadIdsUnder). Deduped per learner by
   * construction.
   */
  async function caseloadIds(claims: CaseloadClaims): Promise<string[]> {
    return (await caseloadIdsUnder(claims, THERAPY_SESSIONS_READ)).learnerIds;
  }

  // Therapy goals for a learner → frontend IEPGoal[] (listTherapyGoals).
  // Audit A01 (C01 fix round 1, F2): decided per action by the canonical
  // policy (THERAPY_GOALS_READ — `therapist.goals.view` / `caregiver.goals.view`,
  // tombstone- and expiry-aware) instead of "an ACCEPTED learner_therapists
  // row exists". PLATFORM_ADMIN, the owner and an active caseload keep it.
  app.get("/api/family/therapist/goals/:learnerId", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const decision = await authorizeLearnerRead(db, claims, learnerId, THERAPY_GOALS_READ);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);
    const goalWhere = claims.role === "PLATFORM_ADMIN"
      ? eq(therapyGoals.learnerId, learnerId)
      : and(eq(therapyGoals.learnerId, learnerId), eq(therapyGoals.tenantId, claims.tenantId));
    const rows = await db.select().from(therapyGoals).where(goalWhere).orderBy(desc(therapyGoals.createdAt));
    if (rows.length === 0) return [];

    // GL-F05: real evidence counts. The pre-fix projection returned
    // `sessionsDone: 0, evidenceCount: {0,0,0}` for every goal, so a goal
    // worked in twelve sessions looked identical to one never worked.
    // `goalsAddressed` on each session is the link, and it is already
    // written by the note form (routes/family-goals.ts).
    const goalTenants = new Map(rows.map((goal) => [goal.id, goal.tenantId]));
    const sessionRows = await db
      .select({
        id: therapySessions.id,
        tenantId: therapySessions.tenantId,
        sessionDate: therapySessions.sessionDate,
        goalsAddressed: therapySessions.goalsAddressed,
        notes: therapySessions.notes,
        progressUpdates: therapySessions.progressUpdates,
      })
      .from(therapySessions)
      .where(eq(therapySessions.learnerId, learnerId));

    const now = new Date();
    const sessionsByGoal = new Map<string, number>();
    const notesByGoal = new Map<string, number>();
    for (const session of sessionRows) {
      const at = session.sessionDate ? new Date(session.sessionDate) : null;
      // Only sessions that have actually been HELD count as evidence.
      if (!at || !Number.isFinite(at.getTime()) || at.getTime() > now.getTime()) continue;
      const addressed = Array.isArray(session.goalsAddressed) ? session.goalsAddressed : [];
      const hasNote = typeof session.notes === "string" && session.notes.trim().length > 0;
      // A repeated JSON reference is still one held session and one note.
      for (const goalId of new Set(addressed)) {
        if (typeof goalId !== "string" || goalTenants.get(goalId) !== session.tenantId) continue;
        sessionsByGoal.set(goalId, (sessionsByGoal.get(goalId) ?? 0) + 1);
        if (hasNote) notesByGoal.set(goalId, (notesByGoal.get(goalId) ?? 0) + 1);
      }
    }

    return rows.map((g) => {
      const measurement = measureGoal(
        {
          currentProgress: g.currentProgress,
          baseline: g.baseline,
          targetCriteria: g.targetCriteria,
          updatedAt: g.updatedAt ?? g.createdAt ?? null,
        },
        now,
      );
      const sessionsDone = sessionsByGoal.get(g.id) ?? 0;
      // No review date is recorded anywhere in therapy_goals, so it is null
      // — the pre-fix "" rendered as a blank date field that looked like a
      // missing value the clinician had failed to fill in.
      const nextReview: string | null = null;
      return {
        id: g.id,
        learnerId,
        title: g.goalText,
        description: g.goalText,
        // The goal's OWN domain, not a constant "Therapy".
        area: g.domain ?? null,
        /**
         * null means NOT MEASURED. The pre-fix 0 was indistinguishable from
         * a goal genuinely measured at zero, and the UI drew a 0% bar for
         * both.
         */
        progressPct: measurement.kind === "insufficient_evidence" ? null : measurement.pct,
        /** The full measurement, including the clinician's own words. */
        measurement,
        sessionsDone,
        /** null when no trial target is recorded — not 0. */
        sessionsTotal: null,
        nextReview,
        evidenceCount: {
          sessions: sessionsDone,
          docs: notesByGoal.get(g.id) ?? 0,
          // No media is linked to therapy goals in this schema; 0 here is a
          // true count, not a placeholder.
          media: 0,
        },
        status: deriveGoalStatus(g.status, measurement, nextReview, now),
        baseline: measurement.baseline,
        targetCriteria: measurement.target,
        updatedAt: g.updatedAt ? new Date(g.updatedAt).toISOString() : null,
      };
    });
  });

  // ── C8 TherapistGoals: goal create / update (receipted, idempotency-keyed) ──
  //
  // Authority is the canonical care-team write policy THERAPY_GOAL_CONTRIBUTE
  // (`therapist.goals.write`, clinical sensitivity, teachers excluded) — the
  // same decision POST /api/family/therapy-goals uses — denied with its typed
  // reason code. Tenant and actor come from the session only. Every write
  // needs an Idempotency-Key and answers an OperationReceipt; an update needs
  // the goal's `expectedUpdatedAt` and a stale one is 409
  // `goal_version_conflict` carrying the current goal (never applied over a
  // newer version). Nothing invents progress: a new goal's progress is null.
  const GOAL_STATUSES = new Set(["active", "completed"]);
  const GOAL_TEXT_MAX = 2000;
  const GOAL_FIELD_MAX = 255;

  function therapyGoalView(row: typeof therapyGoals.$inferSelect) {
    return {
      id: row.id,
      learnerId: row.learnerId,
      title: row.goalText,
      area: row.domain ?? null,
      baseline: row.baseline ?? null,
      targetCriteria: row.targetCriteria ?? null,
      currentProgress: row.currentProgress ?? null,
      status: row.status ?? "active",
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    };
  }

  type GoalFields = { goalText?: string; domain?: string | null; baseline?: string | null; targetCriteria?: string | null; currentProgress?: string | null; status?: string };

  /** Closed-shape body validation; returns the parsed fields or a 422 body. */
  function parseGoalFields(body: Record<string, unknown>, opts: { create: boolean }): { ok: true; fields: GoalFields } | { ok: false; error: Record<string, unknown> } {
    const allowed = new Set(["goalText", "domain", "baseline", "targetCriteria", "currentProgress", "status", "expectedUpdatedAt", "operationId", "requestId"]);
    for (const k of Object.keys(body)) {
      if (!allowed.has(k)) return { ok: false, error: { error: "validation", code: "unknown_field", field: k } };
    }
    const fields: GoalFields = {};
    if (body.goalText !== undefined || opts.create) {
      const text = typeof body.goalText === "string" ? body.goalText.trim() : "";
      if (!text || text.length > GOAL_TEXT_MAX) return { ok: false, error: { error: "validation", code: "invalid_goal_text", max: GOAL_TEXT_MAX } };
      fields.goalText = text;
    }
    for (const k of ["domain", "baseline", "targetCriteria", "currentProgress"] as const) {
      const v = body[k];
      if (v === undefined) continue;
      if (v !== null && (typeof v !== "string" || v.length > GOAL_FIELD_MAX)) {
        return { ok: false, error: { error: "validation", code: `invalid_${k}`, max: GOAL_FIELD_MAX } };
      }
      fields[k] = typeof v === "string" && v.trim() ? v.trim() : null;
    }
    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !GOAL_STATUSES.has(body.status)) {
        return { ok: false, error: { error: "validation", code: "invalid_status", allowed: [...GOAL_STATUSES] } };
      }
      fields.status = body.status;
    }
    if (opts.create && fields.status === undefined) fields.status = "active";
    return { ok: true, fields };
  }

  async function authorizeGoalWrite(claims: AuthUser, learnerId: string, reply: any): Promise<boolean> {
    if (!isUuid(learnerId)) {
      reply.code(404).send({ error: "learner_not_found", code: "learner_not_found" });
      return false;
    }
    let decision: Awaited<ReturnType<typeof authorizeLearnerRead>>;
    try {
      decision = await authorizeLearnerRead(db, claims, learnerId, THERAPY_GOAL_CONTRIBUTE);
    } catch {
      reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      return false;
    }
    if (!decision.allow) {
      sendLearnerReadDenied(reply, decision);
      return false;
    }
    return true;
  }

  app.post("/api/family/therapist/goals/:learnerId", { schema: postTherapistGoalSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    const { learnerId } = request.params as { learnerId: string };
    const key = readIdempotencyKey(request, reply, { required: true });
    if (key === undefined) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (typeof body !== "object" || Array.isArray(body)) return reply.code(422).send({ error: "validation", code: "invalid_body" });
    const parsed = parseGoalFields(body, { create: true });
    if (!parsed.ok) return reply.code(422).send(parsed.error);
    if (!(await authorizeGoalWrite(claims, learnerId, reply))) return;
    const fields = parsed.fields;
    return sendReceipted(request, reply, () =>
      runReceipted({
        db,
        request,
        claims,
        route: "POST /api/family/therapist/goals/:learnerId",
        idempotencyKey: key,
        requestFacts: { learnerId, fields },
        capability: "therapist.goal.create",
        resourceType: "therapy_goal",
        learnerId,
        auditEventType: "THERAPY_GOAL_CREATED",
        auditDetails: () => ({ fields: Object.keys(fields).sort() }),
        actionLabel: "Therapy goal created",
        resourceIdOf: (row: typeof therapyGoals.$inferSelect) => row.id,
        successStatus: 201,
        mutate: async (tx) => {
          const [link] = await tx
            .select({ id: learnerTherapists.id })
            .from(learnerTherapists)
            .where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.therapistUserId, claims.sub), eq(learnerTherapists.status, "ACCEPTED")))
            .limit(1);
          const now = new Date();
          const [row] = await tx
            .insert(therapyGoals)
            .values({
              tenantId: claims.tenantId,
              learnerId,
              therapistId: link?.id ?? null,
              goalText: fields.goalText!,
              domain: fields.domain ?? null,
              baseline: fields.baseline ?? null,
              targetCriteria: fields.targetCriteria ?? null,
              currentProgress: fields.currentProgress ?? null,
              status: fields.status ?? "active",
              createdAt: now,
              updatedAt: now,
            })
            .returning();
          return row;
        },
        respond: (row, receipt) => ({ goal: therapyGoalView(row), receipt }),
      }),
    );
  });

  app.patch("/api/family/therapist/goals/:learnerId/:goalId", { schema: patchTherapistGoalSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    const { learnerId, goalId } = request.params as { learnerId: string; goalId: string };
    const key = readIdempotencyKey(request, reply, { required: true });
    if (key === undefined) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (typeof body !== "object" || Array.isArray(body)) return reply.code(422).send({ error: "validation", code: "invalid_body" });
    const expected = typeof body.expectedUpdatedAt === "string" ? new Date(body.expectedUpdatedAt) : null;
    if (!expected || !Number.isFinite(expected.getTime())) {
      return reply.code(422).send({ error: "validation", code: "expected_updated_at_required" });
    }
    const parsed = parseGoalFields(body, { create: false });
    if (!parsed.ok) return reply.code(422).send(parsed.error);
    if (Object.keys(parsed.fields).length === 0) return reply.code(422).send({ error: "validation", code: "no_changes" });
    if (!(await authorizeGoalWrite(claims, learnerId, reply))) return;
    if (!isUuid(goalId)) return reply.code(404).send({ error: "goal_not_found", code: "goal_not_found" });
    const fields = parsed.fields;
    return sendReceipted(request, reply, () =>
      runReceipted({
        db,
        request,
        claims,
        route: "PATCH /api/family/therapist/goals/:learnerId/:goalId",
        idempotencyKey: key,
        requestFacts: { learnerId, goalId, expectedUpdatedAt: expected.toISOString(), fields },
        capability: "therapist.goal.update",
        resourceType: "therapy_goal",
        learnerId,
        auditEventType: "THERAPY_GOAL_UPDATED",
        auditDetails: () => ({ fields: Object.keys(fields).sort() }),
        actionLabel: "Therapy goal updated",
        resourceIdOf: (row: typeof therapyGoals.$inferSelect) => row.id,
        successStatus: 200,
        mutate: async (tx) => {
          const scope = and(eq(therapyGoals.id, goalId), eq(therapyGoals.learnerId, learnerId), eq(therapyGoals.tenantId, claims.tenantId));
          const [current] = await tx.select().from(therapyGoals).where(scope).limit(1);
          if (!current) throw new ReceiptedConflict(404, { error: "goal_not_found", code: "goal_not_found" });
          const [row] = await tx
            .update(therapyGoals)
            .set({ ...fields, updatedAt: new Date() })
            .where(and(scope, sql`date_trunc('milliseconds', ${therapyGoals.updatedAt}) = ${expected.toISOString()}::timestamp`))
            .returning();
          if (!row) {
            throw new ReceiptedConflict(409, {
              error: "goal_version_conflict",
              code: "goal_version_conflict",
              retryable: false,
              current: therapyGoalView(current),
            });
          }
          return row;
        },
        respond: (row, receipt) => ({ goal: therapyGoalView(row), receipt }),
      }),
    );
  });

  // Therapy sessions across the caseload → frontend Session[] (listTherapySessions).
  app.get("/api/family/therapist/sessions", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIdsOr403(claims, reply);
    if (!ids) return;
    if (ids.length === 0) return [];
    // Cursor-based history: `?before=<iso>` walks backwards, `?limit=` caps
    // the page. The pre-fix route returned a fixed newest-30 with no way to
    // reach anything older.
    const query = (request.query ?? {}) as { before?: string; limit?: string };
    const before = query.before ? new Date(query.before) : null;
    const limit = Math.min(
      Math.max(Number.parseInt(query.limit ?? "30", 10) || 30, 1),
      200,
    );
    const where =
      before && Number.isFinite(before.getTime())
        ? and(inArray(therapySessions.learnerId, ids), lt(therapySessions.sessionDate, before))
        : inArray(therapySessions.learnerId, ids);
    const rows = await db
      .select()
      .from(therapySessions)
      .where(where)
      .orderBy(desc(therapySessions.sessionDate))
      .limit(limit);
    // GL-F05: every session used to be reported as a 45-minute SLP session
    // focused on "Speech & Language", whatever the record said. An OT's
    // session was presented to a clinician as speech therapy.
    const projected = await projectSessions(rows, claims.tenantId ?? null);
    // C8 TherapistSessions (additive): the note-of-record revision per
    // session, so an offline composer can send it back as `baseVersion` and
    // get a typed 409 `version_conflict` instead of amending over a newer
    // note. null = no filed note yet (the first final needs no baseVersion).
    const noteVersionBySession = new Map<string, number>();
    if (projected.length > 0) {
      const versions = await db
        .select({
          sessionId: therapySessionNoteEntries.sessionId,
          version: sql<number>`max(${therapySessionNoteEntries.version})::int`,
        })
        .from(therapySessionNoteEntries)
        .where(
          and(
            inArray(therapySessionNoteEntries.sessionId, projected.map((p) => p.id)),
            sql`${therapySessionNoteEntries.state} in ('final', 'amended')`,
          ),
        )
        .groupBy(therapySessionNoteEntries.sessionId);
      for (const v of versions) noteVersionBySession.set(v.sessionId, Number(v.version));
    }
    return projected.map((p) => ({
      noteVersion: noteVersionBySession.get(p.id) ?? null,
      id: p.id,
      learnerId: p.learnerId,
      title: p.discipline ? `${p.discipline} session` : "Therapy session",
      kind: "therapy" as const,
      /** Absent when the care-team link records no specialty. */
      ...(p.discipline ? { provider: p.discipline, discipline: p.discipline } : {}),
      ...(p.credentials ? { credentials: p.credentials } : {}),
      startsAt: p.startsAt,
      /** null when no duration was recorded — never an assumed 45 minutes. */
      endsAt: p.endsAt,
      durationMinutes: p.durationMinutes,
      ...(p.focus ? { focus: p.focus } : {}),
      hasNote: p.hasNote,
    }));
  });

  /**
   * Count of completed sessions still missing their note.
   *
   * "Due" is a fact the database already holds, not a judgement: a session
   * whose `sessionDate` has passed and whose `notes` column is null or blank.
   * Nothing here infers lateness from a schedule or a policy the services do
   * not encode.
   *
   * The nav registry has declared `notes.due` on the therapist's Notes
   * destination all along with no endpoint behind it, so the badge stayed
   * dark rather than showing an obligation derived on the device.
   */
  /**
   * ONE session-note write path (GL-F06).
   *
   * Replaces four disconnected ones: a collaboration insight (web), a
   * caregiver observation (mobile), and a note row in the web BFF's own
   * separate database — none of which carried a sessionId that could clear
   * the notes-due badge, and none of which appeared in the other client's
   * history.
   *
   * `expectedLearnerId` is the guard against a draft that followed the user
   * to a different learner: the note is filed against the SESSION's learner,
   * and a mismatch is refused rather than silently reassigned.
   */
  app.post("/api/family/therapist/session-notes", { schema: postTherapistSessionNoteSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const body = (request.body ?? {}) as {
      sessionId?: string;
      learnerId?: string;
      body?: string;
      state?: string;
      visibility?: string;
      structured?: Record<string, unknown>;
      clientRequestId?: string;
      baseVersion?: number;
    };
    if (!body.sessionId) return reply.code(400).send({ error: "sessionId is required" });
    // A malformed id names no session. Answered like an unknown one, rather
    // than letting the uuid cast fail inside the query as a 500.
    if (!isUuid(body.sessionId)) return reply.code(404).send({ error: "session_not_found", code: "session_not_found" });
    if (typeof body.body !== "string" || !body.body.trim()) {
      return reply.code(400).send({ error: "body is required" });
    }
    const state = body.state === "final" ? "final" : "draft";
    const visibility: NoteVisibility =
      body.visibility === "parent_visible" ? "parent_visible" : "care_team";

    let result: Awaited<ReturnType<typeof saveSessionNote>>;
    try {
      result = await saveSessionNote(
        db,
        {
          sessionId: body.sessionId,
          expectedLearnerId: body.learnerId ?? null,
          authorUserId: claims.sub,
          authorRole: claims.role,
          tenantId: claims.tenantId,
          body: body.body,
          state,
          visibility,
          structured: body.structured ?? {},
          clientRequestId: body.clientRequestId ?? null,
          baseVersion: typeof body.baseVersion === "number" ? body.baseVersion : null,
        },
        { allowAnyLearner: claims.role === "PLATFORM_ADMIN" },
      );
    } catch (err) {
      // P05: an unexpected storage failure used to escape as Fastify's
      // default 500, whose `message` — and the onError log line — carried
      // the driver's "Failed query: insert … params: …" text: the clinical
      // note body and ids, in a log sink and a response. Record only what
      // correlates the failure (operation, SQLSTATE, constraint, request id)
      // and answer a typed, retryable 500. The client keeps the draft.
      const cause = (err as { cause?: { code?: unknown; constraint_name?: unknown } })?.cause;
      const sqlstate =
        typeof cause?.code === "string"
          ? cause.code
          : typeof (err as { code?: unknown })?.code === "string"
            ? String((err as { code?: unknown }).code)
            : null;
      const ref = String((request as { requestId?: unknown }).requestId ?? request.id ?? "");
      sessionNoteLog.error("session_note_write_failed", {
        op: state === "final" ? "session_note.file" : "session_note.draft",
        sqlstate,
        constraint: typeof cause?.constraint_name === "string" ? cause.constraint_name : null,
        request_id: ref || null,
      });
      return reply.code(500).send({ error: "session_note_write_failed", ...(ref ? { ref } : {}) });
    }

    if (!result.ok) {
      if (result.code === "session_not_found") {
        return reply.code(404).send({ error: "session_not_found", code: "session_not_found" });
      }
      if (result.code === "learner_mismatch") {
        // The editor's context changed after the text was typed. Say which
        // learner the session actually belongs to so the client can ask.
        return reply.code(409).send({
          error: "learner_mismatch",
          code: "learner_mismatch",
          retryable: false,
          detail:
            "this note was submitted for a different learner than the session belongs to",
          sessionLearnerId: result.sessionLearnerId,
        });
      }
      if (result.code === "version_conflict") {
        return reply.code(409).send({
          error: "version_conflict",
          code: "version_conflict",
          retryable: false,
          currentVersion: result.currentVersion,
          currentBody: result.currentBody,
        });
      }
      if (result.code === "idempotency_key_conflict") {
        // The key already names a DIFFERENT write; nothing was saved, and the
        // client must re-submit this text under a fresh key.
        return reply.code(409).send({
          error: "idempotency_key_conflict",
          code: "idempotency_key_conflict",
          retryable: false,
          detail: "this request id was already used for a different note write; nothing was saved",
        });
      }
      if (result.code === "empty_body") {
        return reply.code(400).send({ error: "body is required" });
      }
      if (result.code === "unstorable_characters") {
        // A validation answer, not a retryable server fault: the same text
        // can never be stored. Nothing of the note is echoed.
        return reply.code(400).send({ error: "body_contains_unstorable_characters" });
      }
      return reply.code(403).send({ error: "not_authorized", code: "not_authorized" });
    }

    await emitFamilyAudit({
      db,
      request,
      eventType:
        state !== "final"
          ? "THERAPY_SESSION_NOTE_DRAFTED"
          : result.entry.state === "amended"
            ? "THERAPY_SESSION_NOTE_AMENDED"
            : "THERAPY_SESSION_NOTE_FILED",
      tenantId: claims.tenantId || null,
      learnerId: result.entry.learnerId,
      resourceId: result.entry.id,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        sessionId: result.entry.sessionId,
        state: result.entry.state,
        version: result.entry.version,
        deduped: result.deduped,
      },
    });

    return reply.code(result.deduped ? 200 : 201).send({
      note: result.entry,
      /** True when the notes-due badge for this session has now cleared. */
      clearedNotesDue: result.mirrored,
      deduped: result.deduped,
    });
  });

  /**
   * The shared note history — the SAME rows on web and mobile.
   *
   * R13 (2026-09-17 recheck): this list previously checked the caseload only
   * when a learnerId filter was supplied — a session-only or unfiltered
   * request reached the tenant-wide note list with no permitted-learner
   * predicate, and no note-read role was asserted. Now:
   *   - only THERAPIST (or PLATFORM_ADMIN) may read this clinical list;
   *   - a sessionId is resolved to ITS learner and checked against the
   *     caller's caseload before listing (same rule as the history route);
   *   - conflicting learner/session filters fail closed;
   *   - every non-admin query carries the caseload predicate in SQL, so an
   *     unfiltered list returns only the caller's own subjects.
   */
  app.get("/api/family/therapist/session-notes", { schema: getTherapistSessionNotesSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const role = String(claims.role ?? "").toUpperCase();
    if (role !== "THERAPIST" && role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }
    const isPlatformAdmin = role === "PLATFORM_ADMIN";
    const query = (request.query ?? {}) as { sessionId?: string; learnerId?: string; limit?: string };
    const ids = isPlatformAdmin ? null : await caseloadIdsOr403(claims, reply);
    if (!isPlatformAdmin && !ids) return;
    if (query.learnerId && ids && !ids.includes(query.learnerId)) {
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    }
    if (query.sessionId) {
      const [session] = isUuid(query.sessionId)
        ? await db
            .select({ learnerId: therapySessions.learnerId })
            .from(therapySessions)
            .where(eq(therapySessions.id, query.sessionId))
            .limit(1)
        : [];
      // C01 fix round 4 (F4): a non-admin receives the ONE uniform denial for
      // an unknown (or non-uuid) session id and for a real session off their
      // caseload alike — the `200 []` that used to answer an unknown id told
      // a clinician off the caseload which therapy-session ids exist (the
      // /history sibling was closed the same way in round 3). PLATFORM_ADMIN
      // (full authority, nothing to leak) keeps the empty list.
      if (ids && (!session || !ids.includes(session.learnerId))) {
        return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
      }
      if (!session) return [];
      if (query.learnerId && query.learnerId !== session.learnerId) {
        // Conflicting filters fail closed: the caller's context has drifted
        // (e.g. a learner switch), so refuse rather than guess which one wins.
        return reply.code(400).send({ error: "learner_session_mismatch" });
      }
    }
    const notes = await listSessionNotes(db, claims.tenantId, {
      sessionId: query.sessionId,
      learnerId: query.learnerId,
      // The caseload predicate rides inside the query itself — an omitted
      // filter can only ever return the caller's own subjects.
      allowedLearnerIds: ids ?? undefined,
      // The caller sees their OWN draft, never another author's working copy.
      forAuthorUserId: claims.sub,
      limit: query.limit ? Number.parseInt(query.limit, 10) : undefined,
    });
    return notes;
  });

  /** One session's full version chain, oldest first — the amendment audit. */
  app.get("/api/family/therapist/session-notes/:sessionId/history", { schema: getTherapistSessionNoteHistorySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { sessionId } = request.params as { sessionId: string };
    // Decide the caseload FIRST (C01 fix round 3, F7): a principal off the
    // caseload receives the ONE uniform denial for an unknown session id and
    // a real one alike — the 404 that used to precede the caseload check told
    // a stranger which session ids exist. PLATFORM_ADMIN (full authority,
    // nothing to leak) keeps the 404.
    const isPlatformAdmin = claims.role === "PLATFORM_ADMIN";
    const ids = isPlatformAdmin ? [] : await caseloadIdsOr403(claims, reply);
    if (!ids) return;
    const [session] = isUuid(sessionId)
      ? await db
          .select({ learnerId: therapySessions.learnerId })
          .from(therapySessions)
          .where(eq(therapySessions.id, sessionId))
          .limit(1)
      : [];
    if (!isPlatformAdmin && (!session || !ids.includes(session.learnerId))) {
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    }
    if (!session) return reply.code(404).send({ error: "session_not_found" });
    return sessionNoteHistory(db, sessionId);
  });

  app.get("/api/family/therapist/notes-due-count", { schema: getTherapistNotesDueCountSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIdsOr403(claims, reply);
    if (!ids) return;
    if (ids.length === 0) return { count: 0 };
    const rows = await db
      .select({ sessionDate: therapySessions.sessionDate, notes: therapySessions.notes })
      .from(therapySessions)
      .where(inArray(therapySessions.learnerId, ids));
    const now = Date.now();
    const count = rows.filter((r) => {
      const at = r.sessionDate instanceof Date ? r.sessionDate : new Date(r.sessionDate as unknown as string);
      if (!Number.isFinite(at.getTime()) || at.getTime() > now) return false; // not held yet
      return !r.notes || r.notes.trim().length === 0;
    }).length;
    return { count };
  });

  /**
   * The caller's task feed (GL-F08).
   *
   * Replaces the fixed false/zero inputs the three home resolvers received:
   * teacher reviewQueueCount/classStartingSoon, therapist accessException /
   * sessionWithinHour / goalAtReviewThreshold / iepInputRequested, caregiver
   * observationRequested.
   *
   * `coverage` is what makes it honest: every kind the role's resolver can
   * consume is reported as `available` (an empty list really means no work),
   * `unavailable` (the read FAILED — the client must not render "all caught
   * up"), or `no_producer` (nothing in the platform produces it yet, stated
   * openly instead of sent as `false`).
   */
  app.get("/api/family/tasks", { schema: getRoleTasksSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    if (!isUuid(claims.sub) || !isUuid(claims.tenantId)) return reply.code(403).send({ error: "task_principal_forbidden" });
    const requested = (request.query as { role?: string } | undefined)?.role;
    // The role comes from the VERIFIED claims; a query hint may only narrow
    // to a role the caller actually holds.
    const role = String(claims.role ?? "").toLowerCase() as RoleTaskRole;
    if (!Object.hasOwn(KINDS_BY_ROLE, role) || (requested !== undefined && requested !== role)) {
      return reply.code(403).send({
        error: "role_not_supported",
        detail: "task feed not available for this role",
      });
    }
    // "Today" means today where the VIEWER is: their stored timezone first,
    // then a validated ?tz hint, then UTC. Resolved here because only the
    // request can see it.
    const day = await viewerDay(request, claims.sub);
    const query = request.query as { learnerId?: string; kind?: RoleTaskKind; limit?: number; cursor?: string };
    try {
      return await buildRoleTaskFeed({
        db, role, viewerUserId: claims.sub, tenantId: claims.tenantId, day,
        learnerId: query.learnerId, kind: query.kind, limit: query.limit, cursor: query.cursor,
      });
    } catch (err) {
      if (err instanceof RoleTaskInputError) return reply.code(err.statusCode).send({ error: err.code });
      throw err;
    }
  });

  // Therapist reports across the caseload → frontend Report[] (listTherapistReports).
  // Only learners with at least one REAL session get a summary, stamped with
  // that session's date (was: a fabricated list-index date for every learner).
  app.get("/api/family/therapist/reports", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ids = await caseloadIdsOr403(claims, reply);
    if (!ids) return;
    const out = [];
    for (const learnerId of ids) {
      const sessions = await db
        .select({
          sessionDate: therapySessions.sessionDate,
          goalsAddressed: therapySessions.goalsAddressed,
          notes: therapySessions.notes,
          progressUpdates: therapySessions.progressUpdates,
        })
        .from(therapySessions)
        .where(eq(therapySessions.learnerId, learnerId))
        .orderBy(desc(therapySessions.sessionDate))
        .limit(5);
      const last = sessions[0];
      if (!last?.sessionDate) continue;
      const [learnerRow] = await db
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      const goals = await db
        .select({
          goalText: therapyGoals.goalText,
          status: therapyGoals.status,
          currentProgress: therapyGoals.currentProgress,
        })
        .from(therapyGoals)
        .where(eq(therapyGoals.learnerId, learnerId))
        .limit(10);
      const at =
        last.sessionDate instanceof Date
          ? last.sessionDate
          : new Date(last.sessionDate as unknown as string);
      const asOf = at.toISOString();
      const domainLines: string[] = sessions.map((s) => {
        const sAt =
          s.sessionDate instanceof Date
            ? s.sessionDate.toISOString().slice(0, 10)
            : String(s.sessionDate).slice(0, 10);
        const notePreview =
          typeof s.notes === "string" && s.notes.trim().length > 0
            ? s.notes.trim().slice(0, 160)
            : "Session recorded";
        return `Session ${sAt}: ${notePreview}`;
      });
      for (const g of goals) {
        const prog =
          typeof g.currentProgress === "string" && g.currentProgress.trim().length > 0
            ? g.currentProgress.trim()
            : typeof g.currentProgress === "number" && Number.isFinite(g.currentProgress)
              ? `${Math.round(g.currentProgress)}%`
              : "progress unrecorded";
        domainLines.push(
          `Therapy goal: ${g.goalText ?? "Goal"} — ${prog}${g.status ? ` (${g.status})` : ""}`,
        );
      }
      out.push({
        id: `rpt-therapy-${learnerId}`,
        learnerId,
        title: learnerRow?.name
          ? `Therapy Session Summary — ${learnerRow.name}`
          : "Therapy Session Summary",
        type: "therapy",
        generatedAt: asOf,
        sourceAsOf: asOf,
        derivedLive: true,
        datasetVersion: `therapist-summary.v2:${asOf}`,
        summary: `${sessions.length} recent therapy session(s) recorded${learnerRow?.name ? ` for ${learnerRow.name}` : ""}.`,
        currentSummary: `Latest session recorded ${asOf.slice(0, 10)}; ${goals.length} therapy goal(s) tracked.`,
        domainLines,
      });
    }
    return out;
  });

  // Write: a teacher/therapist contributes a goal to a learner's IEP (contributeToIep).
  app.post("/api/family/iep/:learnerId/contribute", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };

    // A contributor's home tenant can differ from the learner's tenant. The
    // learner's cutover decision owns this record, after relationship authorization.
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner" });
    const decision = await authorizeLearnerRead(db, claims, learnerId, IEP_GOAL_CONTRIBUTE);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);
    const [learner] = await runScoped(db, claims, (tx) => tx.select({ tenantId: learners.tenantId })
      .from(learners).where(eq(learners.id, learnerId)).limit(1));
    if (!learner?.tenantId) {
      return reply.code(503).send({ error: "The learner's IEP workspace could not be loaded", code: "iep_workspace_unavailable" });
    }

    try {
      await assertLegacyIepWritesAllowed(learner.tenantId, "POST /api/iep/learners/:learnerId/provider-contributions");
    } catch (err) {
      if (err instanceof IepCanonicalCutoverError) {
        return reply.status(410).send({
          error: "iep-legacy-write-retired",
          canonical: err.canonical,
          detail: "This tenant has cut over to the canonical IEP service.",
        });
      }
      throw err;
    }

    const body = (request.body ?? {}) as { goalText?: string; domain?: string };
    // A contribution is what the contributor WROTE. An empty body used to be
    // turned into an active goal made of default text — a legal-record row
    // nobody authored. No content, no row.
    const goalText = typeof body.goalText === "string" ? body.goalText.trim() : "";
    if (!goalText) {
      return reply.status(400).send({
        error: "contribution_requires_content",
        detail: "Send the contribution in goalText; nothing was recorded.",
      });
    }
    const [goal] = await db
      .insert(iepGoals)
      .values({
        learnerId,
        goalText,
        domain: typeof body.domain === "string" && body.domain.trim() ? body.domain.trim() : "Therapy",
        // The care team's input, not a team-approved goal: it is recorded
        // for review, never as active plan content.
        status: "proposed",
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "IEP_GOAL_CONTRIBUTED",
      tenantId: learner.tenantId,
      learnerId,
      resourceId: goal?.id ?? null,
      actor: { userId: claims.sub, role: claims.role },
      details: { domain: body.domain ?? "Therapy", contributorRole: claims.role },
    });

    return { contributed: true };
  });
}
