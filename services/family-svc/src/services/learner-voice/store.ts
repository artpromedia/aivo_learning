/**
 * E5 — learner-voice data access (contract learner-voice/v1).
 *
 * Owners this module READS but never rewrites:
 *   - curriculum authority: teacher_lesson_assignments (objective snapshot),
 *     holiday_learning_plan_items (parent-approved plans), learner_projects
 *     (learning-svc E2) — a goal may only link objectives these already grant;
 *   - workload: resolveLearnerCalendar (the N3 day-capacity owner);
 *   - required supports: learner_settings.accommodations (the adult floor the
 *     accessibility route enforces) and brain_states.active_accommodations;
 *   - relationships: resolveLearnerAccess (ADR 0011 §3) for every audience
 *     member, every adult read and every acknowledgement.
 * Owners it WRITES TO, exactly as their own routes do: accommodation_change_requests
 * (+ parent_notifications) and notification_tasks. It never edits
 * accommodations, curriculum or mastery.
 */
import { isIepCanonicalCutoverEnabled } from "../../lib/iep-cutover.js";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import {
  accommodationChangeRequests,
  brainStates,
  caseloadAssignments,
  holidayLearningPlanItems,
  holidayLearningPlans,
  iepGoals,
  learnerAccessGrants,
  learnerCaregivers,
  learnerGoals,
  learnerParents,
  learnerPortfolioEntries,
  learnerProjectArtifactRevisions,
  learnerProjects,
  learnerReflections,
  learnerSettings,
  learnerSupportCardRevisions,
  learnerTeachers,
  learnerTherapists,
  learnerVoiceReviewItems,
  learnerVoiceShares,
  learners,
  lessonSessions,
  notificationTasks,
  parentNotifications,
  resolveLearnerAccess,
  resolveLearnerCalendar,
  readActiveCanonicalIepVoiceAuthority,
  withTenantContext,
  CANONICAL_IEP_ACCOMMODATIONS_SOURCE,
  CANONICAL_IEP_GOALS_SOURCE,
  CANONICAL_IEP_GOAL_OBJECTIVE_SOURCE,
  type CanonicalIepAccommodationsSource,
  type CanonicalIepGoalsSource,
  type CanonicalIepGoalObjectiveSource,
  teacherLessonAssignments,
  teacherObjectivePins,
  users,
  type LearnerRelationship,
} from "@aivo/db";
import {
  detectSupportRequestConflicts,
  type SupportRequestKey,
  type VoiceConflictKind,
  type VoiceContributorKind,
} from "@aivo/aivo-intelligence-contracts";
import {
  VoiceInputError,
  type GoalInput,
  type GoalPatch,
  type ReflectionInput,
  type ShareAudience,
  type ShareSubjectKind,
  type SupportCardInput,
} from "./validation.js";

export interface VoiceSubject {
  learnerId: string;
  tenantId: string;
  parentId: string | null;
  /** `YYYY-MM-DD` calendar day (learners.date_of_birth is a date since 0382); a Date is read as its UTC day. */
  dateOfBirth: string | Date | null;
  /** The verified caller: the learner's own user, or the helping adult. */
  actorUserId: string;
  actorRole: string;
  contributorKind: VoiceContributorKind;
}

export const POLICY_ADULT_INVOLVEMENT_AGE = 13;

/** Age policy: a learner under 13 (by stored date of birth) involves a guardian. Unknown DOB → not asserted. */
export function adultInvolvementPolicy(subject: Pick<VoiceSubject, "dateOfBirth">, now = new Date()): { required: boolean; basis: "under_13" | "13_or_over" | "date_of_birth_unknown" } {
  // Calendar arithmetic on the stored day (never `new Date("YYYY-MM-DD")`
  // read in a local zone): year, month (1-12) and day of the birthday.
  const raw = subject.dateOfBirth;
  let birth: { y: number; m: number; d: number } | null = null;
  if (raw instanceof Date) {
    if (!Number.isNaN(raw.getTime())) birth = { y: raw.getUTCFullYear(), m: raw.getUTCMonth() + 1, d: raw.getUTCDate() };
  } else if (typeof raw === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (match) birth = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
  }
  if (!birth) return { required: false, basis: "date_of_birth_unknown" };
  const nowM = now.getUTCMonth() + 1;
  let age = now.getUTCFullYear() - birth.y;
  const beforeBirthday = nowM < birth.m || (nowM === birth.m && now.getUTCDate() < birth.d);
  if (beforeBirthday) age -= 1;
  return age < POLICY_ADULT_INVOLVEMENT_AGE ? { required: true, basis: "under_13" } : { required: false, basis: "13_or_over" };
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
        .map((k) => [k, stable((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}
export function stableDigest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

// ---------------------------------------------------------------------------
// Authorized objectives (curriculum authority is never changed here)
// ---------------------------------------------------------------------------

export interface AuthorizedObjective {
  ref: string;
  label: string | null;
  source: "assignment" | "project" | "holiday_plan" | "teacher_objective_pin" | CanonicalIepGoalObjectiveSource;
  sourceId: string;
}

function refsFromSnapshot(snapshot: unknown): Array<{ ref: string; label: string | null }> {
  if (!snapshot || typeof snapshot !== "object") return [];
  const s = snapshot as Record<string, unknown>;
  const label = typeof s.objectiveText === "string" ? s.objectiveText : typeof s.title === "string" ? s.title : null;
  const out: Array<{ ref: string; label: string | null }> = [];
  for (const key of ["standardCode", "objectiveId", "skillCode", "conceptId"]) {
    if (typeof s[key] === "string" && (s[key] as string).length > 0) out.push({ ref: s[key] as string, label });
  }
  for (const key of ["skillIds", "objectiveIds", "standardCodes"]) {
    if (Array.isArray(s[key])) for (const v of s[key] as unknown[]) if (typeof v === "string" && v.length > 0) out.push({ ref: v, label });
  }
  return out;
}

async function readVoiceIep(db: any, tenantId: string, learnerId: string) {
  const cutover = await isIepCanonicalCutoverEnabled(tenantId);
  const canonical = await withTenantContext(db, tenantId, tx =>
    readActiveCanonicalIepVoiceAuthority(tx, tenantId, learnerId, { requireActivation: cutover }));
  return { cutover, canonical };
}

export async function authorizedObjectives(db: any, learnerId: string, tenantId: string): Promise<Map<string, AuthorizedObjective>> {
  const out = new Map<string, AuthorizedObjective>();
  const add = (o: AuthorizedObjective) => {
    if (!out.has(o.ref)) out.set(o.ref, o);
  };
  const assignments = await db
    .select({ id: teacherLessonAssignments.id, objectiveSnapshot: teacherLessonAssignments.objectiveSnapshot })
    .from(teacherLessonAssignments)
    .where(
      and(
        eq(teacherLessonAssignments.tenantId, tenantId),
        eq(teacherLessonAssignments.status, "active"),
        sql`${teacherLessonAssignments.learnerIds} @> ${JSON.stringify([learnerId])}::jsonb`,
      ),
    )
    .limit(200);
  for (const a of assignments) for (const r of refsFromSnapshot(a.objectiveSnapshot)) add({ ...r, source: "assignment", sourceId: a.id });

  const projects = await db
    .select({ id: learnerProjects.id, objectiveRefs: learnerProjects.objectiveRefs })
    .from(learnerProjects)
    .where(and(eq(learnerProjects.tenantId, tenantId), eq(learnerProjects.learnerId, learnerId), ne(learnerProjects.status, "archived")))
    .limit(200);
  for (const p of projects) {
    for (const r of Array.isArray(p.objectiveRefs) ? (p.objectiveRefs as unknown[]) : []) {
      const entry = r as { ref?: unknown; label?: unknown };
      if (entry && typeof entry.ref === "string") add({ ref: entry.ref, label: typeof entry.label === "string" ? entry.label : null, source: "project", sourceId: p.id });
    }
  }

  const items = await db
    .select({ planId: holidayLearningPlans.id, objectiveIds: holidayLearningPlanItems.objectiveIds })
    .from(holidayLearningPlanItems)
    .innerJoin(holidayLearningPlans, eq(holidayLearningPlanItems.planId, holidayLearningPlans.id))
    .where(and(eq(holidayLearningPlans.learnerId, learnerId), inArray(holidayLearningPlans.status, ["APPROVED", "ACTIVE", "PAUSED"])))
    .limit(500);
  for (const i of items)
    for (const v of Array.isArray(i.objectiveIds) ? (i.objectiveIds as unknown[]) : [])
      if (typeof v === "string" && v.length > 0) add({ ref: v, label: null, source: "holiday_plan", sourceId: i.planId });

  const pins = await db
    .select({
      id: teacherObjectivePins.id,
      objectiveId: teacherObjectivePins.objectiveId,
      objectiveSnapshot: teacherObjectivePins.objectiveSnapshot,
    })
    .from(teacherObjectivePins)
    .where(and(eq(teacherObjectivePins.tenantId, tenantId), eq(teacherObjectivePins.learnerId, learnerId)))
    .limit(100);
  for (const pin of pins) {
    const snapRefs = refsFromSnapshot(pin.objectiveSnapshot);
    const snapLabel = snapRefs[0]?.label ?? null;
    if (pin.objectiveId) add({ ref: pin.objectiveId, label: snapLabel, source: "teacher_objective_pin", sourceId: pin.id });
    for (const r of snapRefs) add({ ...r, source: "teacher_objective_pin", sourceId: pin.id });
  }

  const { canonical } = await readVoiceIep(db, tenantId, learnerId);
  for (const g of canonical.goals) {
    const label = typeof g.statement === "string" ? g.statement.slice(0, 160) : null;
    for (const sr of Array.isArray(g.standardRefs) ? (g.standardRefs as Array<Record<string, unknown>>) : []) {
      const code = typeof sr?.code === "string" ? sr.code.trim() : "";
      if (code) add({ ref: code, label, source: CANONICAL_IEP_GOAL_OBJECTIVE_SOURCE, sourceId: g.id });
    }
    for (const skr of Array.isArray(g.skillRefs) ? (g.skillRefs as Array<Record<string, unknown>>) : []) {
      const skillId = typeof skr?.skillId === "string" ? skr.skillId.trim() : "";
      if (skillId) add({ ref: skillId, label, source: CANONICAL_IEP_GOAL_OBJECTIVE_SOURCE, sourceId: g.id });
    }
  }

  return out;
}

export async function ownsProject(db: any, learnerId: string, tenantId: string, projectId: string): Promise<{ id: string; objectiveRefs: unknown } | null> {
  const [row] = await db
    .select({ id: learnerProjects.id, objectiveRefs: learnerProjects.objectiveRefs })
    .from(learnerProjects)
    .where(and(eq(learnerProjects.id, projectId), eq(learnerProjects.learnerId, learnerId), eq(learnerProjects.tenantId, tenantId)))
    .limit(1);
  return row ?? null;
}

// ---------------------------------------------------------------------------
// Workload (existing day-capacity owner)
// ---------------------------------------------------------------------------

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export interface WeeklyCapacity {
  weeklyMinutes: number | null;
  committedMinutes: number;
  source: "family_calendar" | "unavailable";
}

export async function weeklyCapacity(db: any, learnerId: string, tenantId: string, excludeGoalId: string | null): Promise<WeeklyCapacity> {
  const calendar = await resolveLearnerCalendar(db, learnerId);
  const committedRows = await db
    .select({ id: learnerGoals.id, minutes: learnerGoals.minutesPerWeek })
    .from(learnerGoals)
    .where(and(eq(learnerGoals.tenantId, tenantId), eq(learnerGoals.learnerId, learnerId), eq(learnerGoals.status, "active")));
  const committedMinutes = committedRows
    .filter((r: { id: string; minutes: number | null }) => r.id !== excludeGoalId)
    .reduce((sum: number, r: { minutes: number | null }) => sum + (r.minutes ?? 0), 0);
  if (calendar.availableMinutes === null) return { weeklyMinutes: null, committedMinutes, source: "unavailable" };
  const restWeekdays = new Set(calendar.restDays.map((d: unknown) => String(d).toLowerCase()).filter((d: string) => WEEKDAYS.includes(d)));
  return { weeklyMinutes: calendar.availableMinutes * (7 - restWeekdays.size), committedMinutes, source: "family_calendar" };
}

export function workloadFit(capacity: WeeklyCapacity, minutesPerWeek: number | null): "fits" | "exceeds_capacity" | "unknown" {
  if (minutesPerWeek === null || capacity.weeklyMinutes === null) return "unknown";
  return capacity.committedMinutes + minutesPerWeek <= capacity.weeklyMinutes ? "fits" : "exceeds_capacity";
}

// ---------------------------------------------------------------------------
// Reflection references must be this learner's own work
// ---------------------------------------------------------------------------

export async function assertReflectionRefs(db: any, subject: VoiceSubject, input: ReflectionInput): Promise<void> {
  const { learnerId, tenantId } = subject;
  const check = async (id: string | null, field: string, table: any) => {
    if (!id) return;
    const [row] = await db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, id), eq(table.learnerId, learnerId), eq(table.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new VoiceInputError("reference_not_found", field, `${field} is not this learner's work`);
  };
  await check(input.goalId, "goalId", learnerGoals);
  await check(input.projectId, "projectId", learnerProjects);
  await check(input.portfolioEntryId, "portfolioEntryId", learnerPortfolioEntries);
  await check(input.lessonSessionId, "lessonSessionId", lessonSessions);
  await check(input.artifactRevisionId, "artifactRevisionId", learnerProjectArtifactRevisions);
}

// ---------------------------------------------------------------------------
// Required accommodations (read-only)
// ---------------------------------------------------------------------------

/** learner_settings key → canonical accommodation code the contract reasons about. */
const SETTINGS_CODE: Record<string, string> = { extendedTime: "extended_time", readAloud: "read_aloud" };
/** Canonical code → accommodation_change_requests field an adult can decide on. */
export const REQUEST_FIELD_FOR_CODE: Record<string, "extendedTime" | "readAloud"> = { extended_time: "extendedTime", read_aloud: "readAloud" };

function codeFromText(text: string): string | null {
  const t = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/\b(extended time|extra time|more time|extendedtime|untimed|1 5x time|double time|time and a half)\b/.test(t)) return "extended_time";
  if (/\b(read aloud|readaloud|text to speech|tts|audio reader|human reader|oral presentation)\b/.test(t)) return "read_aloud";
  if (/\b(partner|peer buddy|peer support|cooperative group)\b/.test(t)) return "partner_support";
  if (/\b(full item set|all items|complete item set|standard item count)\b/.test(t)) return "full_item_set";
  if (/\b(quiet space|separate setting|distraction reduced|small group setting)\b/.test(t)) return "quiet_space";
  if (/\b(movement break|frequent breaks|sensory break)\b/.test(t)) return "movement_break";
  if (/\b(aac|communication device|symbol board)\b/.test(t)) return "aac_support";
  if (/\b(visual support|visual schedule|graphic organizer|picture cue)\b/.test(t)) return "visual_supports";
  return null;
}

export interface ActiveSpedAccommodation {
  id: string;
  code: string | null;
  name: string;
  description: string;
}

export interface ActiveSchoolTeamGoal {
  id: string;
  source: CanonicalIepGoalsSource | "iep_goals";
  domain: string | null;
  statement: string;
  refs: string[];
}

export interface ActiveTeacherPin {
  id: string;
  tutorSlug: string;
  objectiveId: string;
  refs: string[];
  label: string | null;
}

export interface SchoolTeamAuthority {
  spedAccommodations: ActiveSpedAccommodation[];
  goals: ActiveSchoolTeamGoal[];
  teacherPins: ActiveTeacherPin[];
}

export async function loadActiveSchoolTeamAuthority(
  db: any,
  learnerId: string,
  tenantId: string,
): Promise<SchoolTeamAuthority> {
  const { cutover, canonical } = await readVoiceIep(db, tenantId, learnerId);

  const activeAccoms: ActiveSpedAccommodation[] = canonical.accommodations.map((r) => {
    const combined = `${r.name ?? ""} ${r.description ?? ""} ${JSON.stringify(r.settings ?? "")}`;
    return {
      id: String(r.id),
      code: codeFromText(combined),
      name: String(r.name ?? ""),
      description: String(r.description ?? ""),
    };
  });

  const legacyIepGoalRows = cutover ? [] : await db
    .select({
      id: iepGoals.id,
      domain: iepGoals.domain,
      goalText: iepGoals.goalText,
      status: iepGoals.status,
    })
    .from(iepGoals)
    .where(and(eq(iepGoals.learnerId, learnerId), eq(iepGoals.status, "active")))
    .limit(100);

  const goals: ActiveSchoolTeamGoal[] = [
    ...canonical.goals.map((g) => {
      const refs = new Set<string>([String(g.id)]);
      for (const sr of Array.isArray(g.standardRefs) ? (g.standardRefs as Array<Record<string, unknown>>) : []) {
        if (typeof sr?.code === "string" && sr.code.trim()) refs.add(sr.code.trim());
      }
      for (const skr of Array.isArray(g.skillRefs) ? (g.skillRefs as Array<Record<string, unknown>>) : []) {
        if (typeof skr?.skillId === "string" && skr.skillId.trim()) refs.add(skr.skillId.trim());
      }
      return {
        id: String(g.id),
        source: CANONICAL_IEP_GOALS_SOURCE,
        domain: g.domain ? String(g.domain) : null,
        statement: String(g.statement ?? ""),
        refs: [...refs],
      };
    }),
    ...legacyIepGoalRows.map((g: any) => ({
      id: String(g.id),
      source: "iep_goals" as const,
      domain: g.domain ? String(g.domain) : null,
      statement: String(g.goalText ?? ""),
      refs: [String(g.id)],
    })),
  ];

  const pinRows = await db
    .select({
      id: teacherObjectivePins.id,
      tutorSlug: teacherObjectivePins.tutorSlug,
      objectiveId: teacherObjectivePins.objectiveId,
      objectiveSnapshot: teacherObjectivePins.objectiveSnapshot,
    })
    .from(teacherObjectivePins)
    .where(and(eq(teacherObjectivePins.tenantId, tenantId), eq(teacherObjectivePins.learnerId, learnerId)))
    .limit(100);

  const teacherPins: ActiveTeacherPin[] = pinRows.map((p: any) => {
    const snap = refsFromSnapshot(p.objectiveSnapshot);
    const refs = new Set<string>([String(p.id), String(p.objectiveId)]);
    for (const r of snap) refs.add(r.ref);
    return {
      id: String(p.id),
      tutorSlug: String(p.tutorSlug ?? ""),
      objectiveId: String(p.objectiveId ?? ""),
      refs: [...refs],
      label: snap[0]?.label ?? null,
    };
  });

  return { spedAccommodations: activeAccoms, goals, teacherPins };
}

export async function requiredAccommodations(
  db: any,
  learnerId: string,
  tenantId?: string,
  schoolAuthority?: SchoolTeamAuthority,
): Promise<{ codes: string[]; sources: string[]; spedByCode: Map<string, string[]> }> {
  const codes = new Set<string>();
  const sources = new Set<string>();
  const spedByCode = new Map<string, string[]>();
  const [settings] = await db
    .select({ accommodations: learnerSettings.accommodations })
    .from(learnerSettings)
    .where(eq(learnerSettings.learnerId, learnerId))
    .limit(1);
  const stored = (settings?.accommodations ?? {}) as Record<string, unknown>;
  for (const [key, code] of Object.entries(SETTINGS_CODE)) {
    if (stored[key] === true) {
      codes.add(code);
      sources.add("learner_settings");
    }
  }
  const brain = await db
    .select({ active: brainStates.activeAccommodations })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learnerId))
    .limit(5);
  for (const row of brain) {
    for (const entry of Array.isArray(row.active) ? (row.active as unknown[]) : []) {
      const text =
        typeof entry === "string"
          ? entry
          : entry && typeof entry === "object"
            ? String((entry as Record<string, unknown>).code ?? (entry as Record<string, unknown>).name ?? (entry as Record<string, unknown>).label ?? "")
            : "";
      const code = /^[a-z]+(_[a-z]+)+$/.test(text) ? text : codeFromText(text);
      if (code) {
        codes.add(code);
        sources.add("brain_state");
      }
    }
  }
  if (tenantId) {
    const authority = schoolAuthority ?? await loadActiveSchoolTeamAuthority(db, learnerId, tenantId);
    for (const acc of authority.spedAccommodations) {
      if (acc.code) {
        codes.add(acc.code);
        sources.add(CANONICAL_IEP_ACCOMMODATIONS_SOURCE);
        const list = spedByCode.get(acc.code) ?? [];
        list.push(acc.id);
        spedByCode.set(acc.code, list);
      }
    }
  }
  return { codes: [...codes], sources: [...sources], spedByCode };
}

// ---------------------------------------------------------------------------
// Audience resolution (every member re-verified through the canonical resolver)
// ---------------------------------------------------------------------------

export interface AudienceMember {
  userId: string;
  displayName: string;
  relationship: LearnerRelationship;
  role: string;
}

const AUDIENCE_RELATIONSHIPS: Record<ShareAudience, readonly LearnerRelationship[]> = {
  guardians: ["guardian"],
  teachers: ["teacher"],
  care_team: ["caregiver", "therapist"],
};

export function relationshipsForAudience(audience: ShareAudience): readonly LearnerRelationship[] {
  return AUDIENCE_RELATIONSHIPS[audience];
}

async function candidateUserIds(db: any, learner: { id: string; parentId: string | null }, audience: ShareAudience): Promise<string[]> {
  const ids = new Set<string>();
  const grantKinds =
    audience === "guardians"
      ? ["guardian"]
      : audience === "teachers"
        ? ["district_teacher", "parent_invited_teacher"]
        : ["caregiver", "district_therapist", "parent_invited_therapist"];
  const grants = await db
    .select({ userId: learnerAccessGrants.userId })
    .from(learnerAccessGrants)
    .where(and(eq(learnerAccessGrants.learnerId, learner.id), eq(learnerAccessGrants.status, "ACCEPTED"), inArray(learnerAccessGrants.relationship, grantKinds)));
  for (const g of grants) ids.add(g.userId);
  if (audience === "guardians") {
    if (learner.parentId) ids.add(learner.parentId);
    const seats = await db
      .select({ userId: learnerParents.userId })
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learner.id), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"])));
    for (const s of seats) if (s.userId) ids.add(s.userId);
  } else if (audience === "teachers") {
    const rows = await db
      .select({ userId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learner.id), eq(learnerTeachers.status, "ACCEPTED")));
    for (const r of rows) if (r.userId) ids.add(r.userId);
  } else {
    const cg = await db
      .select({ userId: learnerCaregivers.caregiverUserId })
      .from(learnerCaregivers)
      .where(and(eq(learnerCaregivers.learnerId, learner.id), eq(learnerCaregivers.status, "ACCEPTED")));
    for (const r of cg) if (r.userId) ids.add(r.userId);
    const th = await db
      .select({ userId: learnerTherapists.therapistUserId })
      .from(learnerTherapists)
      .where(and(eq(learnerTherapists.learnerId, learner.id), eq(learnerTherapists.status, "ACCEPTED")));
    for (const r of th) if (r.userId) ids.add(r.userId);
    const cl = await db
      .select({ userId: caseloadAssignments.therapistUserId })
      .from(caseloadAssignments)
      .where(and(eq(caseloadAssignments.learnerId, learner.id), eq(caseloadAssignments.status, "active")));
    for (const r of cl) if (r.userId) ids.add(r.userId);
  }
  return [...ids];
}

/** Live check: does `userId` (with its own role/tenant) still hold one of `allowed` with the learner? */
export async function liveRelationship(db: any, userId: string, learnerId: string, allowed: readonly LearnerRelationship[]): Promise<{ relationship: LearnerRelationship; role: string; name: string } | null> {
  const [user] = await db
    .select({ id: users.id, role: users.role, tenantId: users.tenantId, name: users.name, deactivatedAt: users.deactivatedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.deactivatedAt) return null;
  const decision = await resolveLearnerAccess(db, {
    actorId: user.id,
    actorRole: String(user.role).toLowerCase(),
    actorTenantId: user.tenantId ?? undefined,
    learnerId,
  });
  if (!decision.allow) return null;
  const relationship = decision.relationships.find((r) => allowed.includes(r));
  return relationship ? { relationship, role: String(user.role), name: user.name } : null;
}

export async function resolveAudience(db: any, learner: { id: string; parentId: string | null }, audience: ShareAudience): Promise<AudienceMember[]> {
  const allowed = AUDIENCE_RELATIONSHIPS[audience];
  const out: AudienceMember[] = [];
  for (const userId of await candidateUserIds(db, learner, audience)) {
    const live = await liveRelationship(db, userId, learner.id, allowed);
    if (live) out.push({ userId, displayName: live.name, relationship: live.relationship, role: live.role });
  }
  return out.sort((a, b) => a.userId.localeCompare(b.userId));
}

// ---------------------------------------------------------------------------
// Projections (what an audience sees — exactly what the learner previewed)
// ---------------------------------------------------------------------------

export function supportCardProjection(row: any) {
  return {
    kind: "support_card" as const,
    revision: row.revision,
    strengths: row.strengths ?? [],
    preferences: row.preferences ?? [],
    usefulSupports: row.usefulSupports ?? [],
    requests: row.requests ?? [],
    contributorKind: row.contributorKind,
    revisedAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

export function goalProjection(row: any) {
  return {
    kind: "goal" as const,
    statement: row.statement,
    nextStep: row.nextStep ?? null,
    status: row.status,
    objectiveRefs: (Array.isArray(row.objectiveRefs) ? row.objectiveRefs : []).map((o: any) => ({ ref: o.ref, label: o.label ?? null })),
    contributorKind: row.contributorKind,
  };
}

export function reflectionProjection(row: any) {
  return {
    kind: "reflection" as const,
    responses: row.responses ?? {},
    about: {
      goalId: row.goalId ?? null,
      projectId: row.projectId ?? null,
      portfolioEntryId: row.portfolioEntryId ?? null,
      lessonSessionId: row.lessonSessionId ?? null,
      artifactRevisionId: row.artifactRevisionId ?? null,
    },
    contributorKind: row.contributorKind,
  };
}

export async function loadShareSubject(db: any, subject: VoiceSubject, kind: ShareSubjectKind, id: string): Promise<Record<string, unknown> | null> {
  const scope = (table: any) => and(eq(table.id, id), eq(table.learnerId, subject.learnerId), eq(table.tenantId, subject.tenantId));
  if (kind === "support_card") {
    const [row] = await db.select().from(learnerSupportCardRevisions).where(scope(learnerSupportCardRevisions)).limit(1);
    return row ? supportCardProjection(row) : null;
  }
  if (kind === "goal") {
    const [row] = await db.select().from(learnerGoals).where(scope(learnerGoals)).limit(1);
    return row && row.status !== "withdrawn" ? goalProjection(row) : null;
  }
  const [row] = await db.select().from(learnerReflections).where(scope(learnerReflections)).limit(1);
  return row && !row.skipped ? reflectionProjection(row) : null;
}

// ---------------------------------------------------------------------------
// Conflict routing to existing review owners
// ---------------------------------------------------------------------------

export const CONFLICT_LEARNER_MESSAGES: Record<VoiceConflictKind, string> = {
  would_remove_required_accommodation: "This change needs a grown-up to look at it first. Your support stays the same until then.",
  policy_requires_adult_involvement: "A grown-up who looks after you will see this request too.",
  exceeds_workload_capacity: "That is more time than your plan has this week. A grown-up will help choose what fits.",
  conflicts_with_curriculum_authority: "Your teacher or grown-up will check how this fits your learning plan first.",
};

export type SchoolTeamConflictSource =
  | CanonicalIepAccommodationsSource
  | CanonicalIepGoalsSource
  | "iep_goals"
  | "teacher_objective_pins";

export interface ConflictMetadata {
  route: "school_team_review";
  source: SchoolTeamConflictSource;
  sources: SchoolTeamConflictSource[];
  conflictingIds: string[];
  accommodationCodes: string[];
  objectiveRefs: string[];
  reason: string;
}

export interface RoutedReviewItem {
  id: string;
  conflictKind: VoiceConflictKind;
  requestKey: string | null;
  routedTo: string;
  routedRefId: string | null;
  learnerMessage: string;
  created: boolean;
  conflictMetadata?: ConflictMetadata | null;
}

export function parseStructuredConflictDetail(detail: unknown): ConflictMetadata | null {
  if (typeof detail !== "string" || !detail.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(detail) as Record<string, unknown>;
    if (parsed.reviewQueue !== "school_team_review" && parsed.route !== "school_team_review") {
      return null;
    }
    const sources = Array.isArray(parsed.sources)
      ? (parsed.sources.filter((s): s is SchoolTeamConflictSource => typeof s === "string") as SchoolTeamConflictSource[])
      : [];
    const primarySource =
      (typeof parsed.source === "string" ? (parsed.source as SchoolTeamConflictSource) : sources[0]) ??
      CANONICAL_IEP_ACCOMMODATIONS_SOURCE;
    return {
      route: "school_team_review",
      source: primarySource,
      sources: sources.length > 0 ? sources : [primarySource],
      conflictingIds: Array.isArray(parsed.conflictingIds)
        ? parsed.conflictingIds.filter((v): v is string => typeof v === "string")
        : [],
      accommodationCodes: Array.isArray(parsed.accommodationCodes)
        ? parsed.accommodationCodes.filter((v): v is string => typeof v === "string")
        : [],
      objectiveRefs: Array.isArray(parsed.objectiveRefs)
        ? parsed.objectiveRefs.filter((v): v is string => typeof v === "string")
        : [],
      reason: typeof parsed.reason === "string" ? parsed.reason : "conflicts_with_school_team_authority",
    };
  } catch {
    return null;
  }
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "will", "have", "your", "want", "need",
  "into", "about", "when", "what", "where", "which", "their", "there", "been", "were", "work",
  "working", "learn", "learning", "goal", "goals", "student", "learner", "given", "using", "across",
  "accuracy", "trials", "consecutive", "out", "over", "more", "less", "only", "just", "like",
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
}

function expressionText(expr: { value?: string | null; symbolRefs?: string[] } | null | undefined): string {
  if (!expr) return "";
  const parts: string[] = [];
  if (typeof expr.value === "string" && expr.value.trim()) parts.push(expr.value.trim());
  if (Array.isArray(expr.symbolRefs) && expr.symbolRefs.length > 0) {
    parts.push(expr.symbolRefs.map((s) => s.replace(/[:._/-]+/g, " ")).join(" "));
  }
  return parts.join(" ").trim();
}

function hasOptOutOrOverrideIntent(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!normalized) return false;
  return /\b(no|not|never|without|skip|skipping|stop|stopping|drop|dropping|remove|removing|avoid|avoiding|turn off|disable|opt out|dont|don t|do not|refuse|replace|instead of|quit|cancel|change iep|lower target|override)\b/.test(
    normalized,
  );
}

function textMatchesTarget(text: string, targetTokens: string[], rawRefs: string[] = []): boolean {
  const lower = text.toLowerCase();
  for (const ref of rawRefs) {
    const cleanRef = ref.trim().toLowerCase();
    if (cleanRef.length >= 3 && lower.includes(cleanRef)) return true;
  }
  if (targetTokens.length === 0) return false;
  const exprTokens = new Set(normalizeTokens(text));
  let hits = 0;
  for (const tok of targetTokens) {
    if (exprTokens.has(tok) || (tok.length >= 5 && lower.includes(tok))) {
      hits += 1;
    }
  }
  return hits >= 1;
}

async function notifyGuardians(tx: any, subject: VoiceSubject, itemId: string, kind: "learner_voice_review" | "learner_voice_teacher_review", audience: ShareAudience): Promise<string> {
  const members = await resolveAudience(tx, { id: subject.learnerId, parentId: subject.parentId }, audience);
  const dedupePrefix = `learner-voice-review:${itemId}`;
  if (members.length) {
    await tx
      .insert(notificationTasks)
      .values(
        members.map((m) => ({
          tenantId: subject.tenantId,
          learnerId: subject.learnerId,
          audienceUserId: m.userId,
          audienceRole: m.role,
          kind,
          // Generic copy: never the learner's own words in a notification.
          title: "A learner asked about their support",
          body: "Your learner asked for a change that needs an adult to review it. Open the review to see what they asked.",
          deepLink: { learnerId: subject.learnerId, path: `/learners/${subject.learnerId}/voice/review/${itemId}` },
          dedupeKey: `${dedupePrefix}:${m.userId}`,
        })),
      )
      .onConflictDoNothing();
  }
  return dedupePrefix;
}

/** Same insert + inbox row the accommodation-request route writes; one pending request per field is reused. */
async function fileAccommodationChangeRequest(tx: any, subject: VoiceSubject, field: "extendedTime" | "readAloud"): Promise<string> {
  const [existing] = await tx
    .select({ id: accommodationChangeRequests.id })
    .from(accommodationChangeRequests)
    .where(
      and(
        eq(accommodationChangeRequests.learnerId, subject.learnerId),
        eq(accommodationChangeRequests.kind, "remove_support"),
        eq(accommodationChangeRequests.field, field),
        eq(accommodationChangeRequests.status, "pending"),
      ),
    )
    .limit(1);
  if (existing) return existing.id;
  const [row] = await tx
    .insert(accommodationChangeRequests)
    .values({
      tenantId: subject.tenantId,
      learnerId: subject.learnerId,
      requestedBy: subject.actorUserId,
      kind: "remove_support",
      field,
      // No reason invented: the learner's card says what they asked for.
      detailKey: null,
      status: "pending",
    })
    .returning({ id: accommodationChangeRequests.id });
  if (subject.parentId) {
    const [learner] = await tx.select({ name: learners.name }).from(learners).where(eq(learners.id, subject.learnerId)).limit(1);
    const who = learner?.name ? learner.name : "Your learner";
    await tx.insert(parentNotifications).values({
      parentId: subject.parentId,
      learnerId: subject.learnerId,
      type: "accommodation_change_request",
      title: `${who} asked about a learning support`,
      actionUrl: `/parent/learners/${subject.learnerId}`,
      urgency: "normal",
    });
  }
  return row.id;
}

export async function routeSchoolTeamConflict(
  tx: any,
  subject: VoiceSubject,
  conflict: {
    requestKey: SupportRequestKey | null;
    kind: VoiceConflictKind;
    metadata: ConflictMetadata;
  },
  refs: { shareId?: string | null; supportCardRevisionId?: string | null; goalId?: string | null },
): Promise<RoutedReviewItem> {
  const serializedDetail = JSON.stringify({
    reviewQueue: "school_team_review",
    ...conflict.metadata,
  });
  const openCandidates = await tx
    .select()
    .from(learnerVoiceReviewItems)
    .where(
      and(
        eq(learnerVoiceReviewItems.tenantId, subject.tenantId),
        eq(learnerVoiceReviewItems.learnerId, subject.learnerId),
        eq(learnerVoiceReviewItems.conflictKind, conflict.kind),
        eq(learnerVoiceReviewItems.status, "open"),
        conflict.requestKey === null
          ? isNull(learnerVoiceReviewItems.requestKey)
          : eq(learnerVoiceReviewItems.requestKey, conflict.requestKey),
        refs.goalId ? eq(learnerVoiceReviewItems.goalId, refs.goalId) : isNull(learnerVoiceReviewItems.goalId),
        refs.supportCardRevisionId
          ? eq(learnerVoiceReviewItems.supportCardRevisionId, refs.supportCardRevisionId)
          : isNull(learnerVoiceReviewItems.supportCardRevisionId),
        refs.shareId ? eq(learnerVoiceReviewItems.shareId, refs.shareId) : isNull(learnerVoiceReviewItems.shareId),
      ),
    );
  const ids = new Set(conflict.metadata.conflictingIds);
  const existing = openCandidates.find((row: any) => {
    const prior = parseStructuredConflictDetail(row.detail);
    return prior?.source === conflict.metadata.source && prior.conflictingIds.length === ids.size &&
      prior.conflictingIds.every(id => ids.has(id));
  });

  if (existing) {
    const existingMeta = parseStructuredConflictDetail(existing.detail) ?? conflict.metadata;
    return {
      id: existing.id,
      conflictKind: conflict.kind,
      requestKey: existing.requestKey,
      routedTo: "school_team_review",
      routedRefId: existing.routedRefId,
      learnerMessage: CONFLICT_LEARNER_MESSAGES[conflict.kind],
      created: false,
      conflictMetadata: existingMeta,
    };
  }
  const [item] = await tx
    .insert(learnerVoiceReviewItems)
    .values({
      tenantId: subject.tenantId,
      learnerId: subject.learnerId,
      shareId: refs.shareId ?? null,
      supportCardRevisionId: refs.supportCardRevisionId ?? null,
      goalId: refs.goalId ?? null,
      requestKey: conflict.requestKey,
      conflictKind: conflict.kind,
      detail: serializedDetail,
      status: "open",
      // Stored as teacher_review_task under 0329's CHECK constraint; detail.reviewQueue
      // marks school_team_review and both teachers + guardians are notified.
      routedTo: "teacher_review_task",
    })
    .returning();
  const routedRefId = await notifyGuardians(tx, subject, item.id, "learner_voice_teacher_review", "teachers");
  await notifyGuardians(tx, subject, item.id, "learner_voice_review", "guardians");
  await tx.update(learnerVoiceReviewItems).set({ routedRefId }).where(eq(learnerVoiceReviewItems.id, item.id));
  return {
    id: item.id,
    conflictKind: conflict.kind,
    requestKey: conflict.requestKey,
    routedTo: "school_team_review",
    routedRefId,
    learnerMessage: CONFLICT_LEARNER_MESSAGES[conflict.kind],
    created: true,
    conflictMetadata: conflict.metadata,
  };
}

export async function routeConflict(
  tx: any,
  subject: VoiceSubject,
  conflict: { requestKey: SupportRequestKey | null; kind: VoiceConflictKind; detail: string },
  refs: { shareId?: string | null; supportCardRevisionId?: string | null; goalId?: string | null; routeToTeachers?: boolean },
): Promise<RoutedReviewItem> {
  const [existing] = await tx
    .select()
    .from(learnerVoiceReviewItems)
    .where(
      and(
        eq(learnerVoiceReviewItems.tenantId, subject.tenantId),
        eq(learnerVoiceReviewItems.learnerId, subject.learnerId),
        eq(learnerVoiceReviewItems.conflictKind, conflict.kind),
        eq(learnerVoiceReviewItems.status, "open"),
        conflict.requestKey === null ? isNull(learnerVoiceReviewItems.requestKey) : eq(learnerVoiceReviewItems.requestKey, conflict.requestKey),
        refs.goalId ? eq(learnerVoiceReviewItems.goalId, refs.goalId) : sql`true`,
      ),
    )
    .limit(1);
  if (existing) {
    const parsedMeta = parseStructuredConflictDetail(existing.detail);
    return {
      id: existing.id,
      conflictKind: conflict.kind,
      requestKey: existing.requestKey,
      routedTo: parsedMeta ? "school_team_review" : existing.routedTo,
      routedRefId: existing.routedRefId,
      learnerMessage: CONFLICT_LEARNER_MESSAGES[conflict.kind],
      created: false,
      ...(parsedMeta ? { conflictMetadata: parsedMeta } : {}),
    };
  }
  const field = conflict.kind === "would_remove_required_accommodation" ? REQUEST_FIELD_FOR_CODE[conflict.detail] : undefined;
  const routedTo = field ? "accommodation_change_request" : refs.routeToTeachers ? "teacher_review_task" : "guardian_review_task";
  const [item] = await tx
    .insert(learnerVoiceReviewItems)
    .values({
      tenantId: subject.tenantId,
      learnerId: subject.learnerId,
      shareId: refs.shareId ?? null,
      supportCardRevisionId: refs.supportCardRevisionId ?? null,
      goalId: refs.goalId ?? null,
      requestKey: conflict.requestKey,
      conflictKind: conflict.kind,
      detail: conflict.detail,
      status: "open",
      routedTo,
    })
    .returning();
  const routedRefId = field
    ? await fileAccommodationChangeRequest(tx, subject, field)
    : await notifyGuardians(tx, subject, item.id, refs.routeToTeachers ? "learner_voice_teacher_review" : "learner_voice_review", refs.routeToTeachers ? "teachers" : "guardians");
  await tx.update(learnerVoiceReviewItems).set({ routedRefId }).where(eq(learnerVoiceReviewItems.id, item.id));
  return { id: item.id, conflictKind: conflict.kind, requestKey: conflict.requestKey, routedTo, routedRefId, learnerMessage: CONFLICT_LEARNER_MESSAGES[conflict.kind], created: true };
}

function findTextSchoolTeamConflicts(
  texts: Array<{ text: string; requestKey: SupportRequestKey | null }>,
  linkedObjectiveRefs: string[],
  authority: SchoolTeamAuthority,
  alreadyFlaggedAccommodationIds: Set<string>,
): Array<{ requestKey: SupportRequestKey | null; kind: VoiceConflictKind; metadata: ConflictMetadata }> {
  const found: Array<{ requestKey: SupportRequestKey | null; kind: VoiceConflictKind; metadata: ConflictMetadata }> = [];
  const linkedSet = new Set(linkedObjectiveRefs);

  // 1. Check free-text/selection expressions against active sped_accommodations
  const matchedAccomIds = new Set<string>();
  const matchedAccomCodes = new Set<string>();
  const accomMatchedEntries = new Set<number>();
  let accomRequestKey: SupportRequestKey | null = null;
  for (let idx = 0; idx < texts.length; idx += 1) {
    const entry = texts[idx];
    if (!hasOptOutOrOverrideIntent(entry.text)) continue;
    const inferredCode = codeFromText(entry.text);
    for (const acc of authority.spedAccommodations) {
      if (alreadyFlaggedAccommodationIds.has(acc.id)) continue;
      const matchesAccom = acc.code
        ? inferredCode === acc.code
        : textMatchesTarget(entry.text, normalizeTokens(acc.name));
      if (matchesAccom) {
        matchedAccomIds.add(acc.id);
        accomMatchedEntries.add(idx);
        if (acc.code) matchedAccomCodes.add(acc.code);
        if (entry.requestKey && !accomRequestKey) accomRequestKey = entry.requestKey;
      }
    }
  }
  if (matchedAccomIds.size > 0) {
    found.push({
      requestKey: accomRequestKey,
      kind: "would_remove_required_accommodation",
      metadata: {
        route: "school_team_review",
        source: CANONICAL_IEP_ACCOMMODATIONS_SOURCE,
        sources: [CANONICAL_IEP_ACCOMMODATIONS_SOURCE],
        conflictingIds: [...matchedAccomIds],
        accommodationCodes: [...matchedAccomCodes],
        objectiveRefs: [],
        reason: "conflicts_with_active_iep_accommodation",
      },
    });
  }

  // 2. Check against active canonical IEP goals / iep_goals and teacher_objective_pins
  const conflictingSources = new Set<SchoolTeamConflictSource>();
  const conflictingIds = new Set<string>();
  const matchedRefs = new Set<string>();
  let authorityRequestKey: SupportRequestKey | null = null;

  for (let idx = 0; idx < texts.length; idx += 1) {
    if (accomMatchedEntries.has(idx)) continue;
    const entry = texts[idx];
    if (!hasOptOutOrOverrideIntent(entry.text)) continue;

    for (const g of authority.goals) {
      const domainTokens = g.domain ? g.domain.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3) : [];
      const stmtTokens = normalizeTokens(g.statement);
      const refLinked = g.refs.some((r) => linkedSet.has(r));
      if (refLinked || textMatchesTarget(entry.text, [...domainTokens, ...stmtTokens], g.refs)) {
        conflictingSources.add(g.source);
        conflictingIds.add(g.id);
        for (const r of g.refs) if (linkedSet.has(r)) matchedRefs.add(r);
        if (entry.requestKey && !authorityRequestKey) authorityRequestKey = entry.requestKey;
      }
    }

    for (const pin of authority.teacherPins) {
      const slugTokens = pin.tutorSlug ? pin.tutorSlug.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3) : [];
      const labelTokens = pin.label ? normalizeTokens(pin.label) : [];
      const refLinked = pin.refs.some((r) => linkedSet.has(r));
      if (refLinked || textMatchesTarget(entry.text, [...slugTokens, ...labelTokens], pin.refs)) {
        conflictingSources.add("teacher_objective_pins");
        conflictingIds.add(pin.id);
        matchedRefs.add(pin.objectiveId);
        if (entry.requestKey && !authorityRequestKey) authorityRequestKey = entry.requestKey;
      }
    }
  }

  if (conflictingIds.size > 0) {
    const sources = [...conflictingSources];
    const primary: SchoolTeamConflictSource = sources.includes(CANONICAL_IEP_GOALS_SOURCE)
      ? CANONICAL_IEP_GOALS_SOURCE
      : sources.includes("iep_goals")
        ? "iep_goals"
        : "teacher_objective_pins";
    found.push({
      requestKey: authorityRequestKey,
      kind: "conflicts_with_curriculum_authority",
      metadata: {
        route: "school_team_review",
        source: primary,
        sources,
        conflictingIds: [...conflictingIds],
        accommodationCodes: [],
        objectiveRefs: [...matchedRefs],
        reason:
          primary === "teacher_objective_pins"
            ? "conflicts_with_teacher_objective_pin"
            : "conflicts_with_active_iep_goal",
      },
    });
  }

  return found;
}

export async function supportCardConflicts(
  tx: any,
  subject: VoiceSubject,
  cardOrRequests: SupportCardInput | SupportRequestKey[],
  revisionId: string,
): Promise<RoutedReviewItem[]> {
  const requests: SupportRequestKey[] = Array.isArray(cardOrRequests)
    ? cardOrRequests
    : cardOrRequests.requests.map((r) => r.requestKey);
  const authority = await loadActiveSchoolTeamAuthority(tx, subject.learnerId, subject.tenantId);
  const required = await requiredAccommodations(tx, subject.learnerId, subject.tenantId, authority);
  const policy = adultInvolvementPolicy(subject);
  const conflicts = detectSupportRequestConflicts({
    requests,
    requiredAccommodations: required.codes,
    requiresAdultInvolvement: policy.required && requests.length > 0,
  });

  const out: RoutedReviewItem[] = [];
  const alreadyFlaggedAccomIds = new Set<string>();

  for (const c of conflicts) {
    const spedIds =
      c.kind === "would_remove_required_accommodation" ? required.spedByCode.get(c.detail) : undefined;
    if (spedIds && spedIds.length > 0) {
      for (const id of spedIds) alreadyFlaggedAccomIds.add(id);
      out.push(
        await routeSchoolTeamConflict(
          tx,
          subject,
          {
            requestKey: c.requestKey,
            kind: c.kind,
            metadata: {
              route: "school_team_review",
              source: CANONICAL_IEP_ACCOMMODATIONS_SOURCE,
              sources: [CANONICAL_IEP_ACCOMMODATIONS_SOURCE],
              conflictingIds: spedIds,
              accommodationCodes: [c.detail],
              objectiveRefs: [],
              reason: "would_remove_iep_accommodation",
            },
          },
          { supportCardRevisionId: revisionId },
        ),
      );
    } else {
      out.push(await routeConflict(tx, subject, c, { supportCardRevisionId: revisionId }));
    }
  }

  if (!Array.isArray(cardOrRequests)) {
    const texts: Array<{ text: string; requestKey: SupportRequestKey | null }> = [];
    for (const pref of cardOrRequests.preferences) {
      const t = expressionText(pref.expression);
      if (t) texts.push({ text: `${pref.context} ${t}`, requestKey: null });
    }
    for (const req of cardOrRequests.requests) {
      const t = expressionText(req.expression);
      if (t) texts.push({ text: `${req.context ?? ""} ${t}`, requestKey: req.requestKey });
    }
    const extraConflicts = findTextSchoolTeamConflicts(texts, [], authority, alreadyFlaggedAccomIds);
    for (const ec of extraConflicts) {
      out.push(await routeSchoolTeamConflict(tx, subject, ec, { supportCardRevisionId: revisionId }));
    }
  }

  return out;
}

export async function detectGoalSchoolTeamConflicts(
  tx: any,
  subject: VoiceSubject,
  input: {
    statement?: { value?: string | null; symbolRefs?: string[] } | null;
    nextStep?: { value?: string | null; symbolRefs?: string[] } | null;
    objectiveRefs?: string[];
  },
): Promise<Array<{ requestKey: null; kind: VoiceConflictKind; metadata: ConflictMetadata }>> {
  const authority = await loadActiveSchoolTeamAuthority(tx, subject.learnerId, subject.tenantId);
  if (
    authority.spedAccommodations.length === 0 &&
    authority.goals.length === 0 &&
    authority.teacherPins.length === 0
  ) {
    return [];
  }
  const texts: Array<{ text: string; requestKey: null }> = [];
  const stmtText = expressionText(input.statement);
  if (stmtText) texts.push({ text: stmtText, requestKey: null });
  const nextText = expressionText(input.nextStep);
  if (nextText) texts.push({ text: nextText, requestKey: null });
  if (texts.length === 0) return [];
  const detected = findTextSchoolTeamConflicts(texts, input.objectiveRefs ?? [], authority, new Set());
  return detected.map((d) => ({ requestKey: null, kind: d.kind, metadata: d.metadata }));
}


/**
 * The live status of the owner a review item was routed to. A decided
 * accommodation request settles the item (persisted, idempotent); a review
 * task reports its delivery state. The item never changes accommodations.
 */
export async function withLiveOwnerStatus(db: any, item: any): Promise<any> {
  let ownerStatus: string = "unknown";
  if (item.routedTo === "accommodation_change_request" && item.routedRefId) {
    const [req] = await db
      .select({ status: accommodationChangeRequests.status, resolvedBy: accommodationChangeRequests.resolvedBy, resolvedAt: accommodationChangeRequests.resolvedAt })
      .from(accommodationChangeRequests)
      .where(eq(accommodationChangeRequests.id, item.routedRefId))
      .limit(1);
    ownerStatus = req?.status ?? "unavailable";
    if (item.status === "open" && req && req.status !== "pending") {
      const status = req.status === "approved" ? "resolved" : "declined";
      await db
        .update(learnerVoiceReviewItems)
        .set({ status, resolvedByUserId: req.resolvedBy ?? null, resolvedAt: req.resolvedAt ?? new Date(), resolution: `accommodation_request_${req.status}` })
        .where(and(eq(learnerVoiceReviewItems.id, item.id), eq(learnerVoiceReviewItems.status, "open")));
      item = { ...item, status, resolution: `accommodation_request_${req.status}` };
    }
  } else if (item.routedRefId) {
    const tasks = await db
      .select({ status: notificationTasks.status })
      .from(notificationTasks)
      .where(sql`${notificationTasks.dedupeKey} LIKE ${item.routedRefId + ":%"}`)
      .limit(20);
    ownerStatus = tasks.length === 0 ? "no_reviewer_available" : tasks.some((t: { status: string }) => t.status === "completed") ? "completed" : tasks.some((t: { status: string }) => t.status === "delivered") ? "delivered" : "pending";
  }
  return { ...item, ownerStatus };
}

export function learnerFacingReviewStatus(status: string): "waiting_for_grown_up" | "done" | "grown_up_said_not_now" {
  return status === "resolved" ? "done" : status === "declined" ? "grown_up_said_not_now" : "waiting_for_grown_up";
}

export async function listShares(db: any, subject: Pick<VoiceSubject, "learnerId" | "tenantId">) {
  return db
    .select()
    .from(learnerVoiceShares)
    .where(and(eq(learnerVoiceShares.tenantId, subject.tenantId), eq(learnerVoiceShares.learnerId, subject.learnerId)))
    .orderBy(desc(learnerVoiceShares.createdAt))
    .limit(100);
}

