/**
 * family-svc ↔ frontend shape reconciliation (M4).
 * `/api/family/activity-feed/{parentId}` returns the parent's own learners (and milestones).
 * Source: services/family-svc/src/routes/parent-dashboard.ts. The endpoint carries {id, name}
 * (name embeds the grade band, e.g. "Mia (K-5)"); the richer Learner fields the service doesn't
 * track (age, functioning level, streak, IEP flag) are defaulted — the fixture fallback and the
 * learner-detail surfaces fill the rest. Real names + ids beat fixtures when a real parent is in.
 */
import type { Learner, IEP, IEPGoal, TeamMember } from "@/lib/contracts/types";

export interface ParentDashboardWire {
  learners: { id: string; name: string; relationship?: string; permissions?: string[] }[];
  activities: unknown[];
}

/**
 * D10 (owner accepted the recommended default on 2026-11-15): family-svc's
 * parent roster marks each entry. `relationship: "owner"` — or no
 * relationship at all, from a family-svc older than D10, whose roster held
 * owned learners only — is the learner's guardian. `"co_parent"` is a
 * co-parent seat whose authority is the seat's own permission profile
 * (`permissions`); it is never a full guardian, and nor is any relationship
 * this build does not know.
 */
export function isGuardianRosterEntry(entry: { relationship?: unknown } | null | undefined): boolean {
  return entry != null && (entry.relationship === undefined || entry.relationship === "owner");
}

export function adaptLearners(w: ParentDashboardWire, parentId: string): Learner[] {
  // D10: a Learner here lists the parent in guardianIds, so co-parent seats
  // (whose profile no client surface reads yet) are left out.
  return (w.learners ?? []).filter((l) => isGuardianRosterEntry(l)).map((l) => {
    const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(l.name ?? "");
    const display = (m ? m[1] : (l.name ?? "")).trim();
    const gradeBand = m ? m[2].trim() : "";
    const [firstName, ...rest] = display.split(/\s+/);
    return {
      id: l.id,
      firstName: firstName || display || "Learner",
      lastName: rest.join(" "),
      age: 0,
      gradeBand,
      // D12: the feed carries no level and no IEP fact. Same safe-unknown
      // fallback as WITHHELD_LEVEL_FALLBACK below (never the densest
      // screen), and both are marked as not facts about the learner.
      functioningLevel: 2,
      // D12: the feed says nothing about setup, so the status is unknown
      // (rendered with no badge), never "active".
      status: "unknown",
      streakDays: 0,
      hasIep: false,
      withheld: ["functioningLevel", "hasIep"],
      guardianIds: parentId ? [parentId] : [],
    };
  });
}

// ── Learner detail (getLearner) — family-svc /api/family/learners/{learnerId}/detail ──
/**
 * The detail wire. Since audit A01/C01 family-svc projects the MINIMUM payload
 * the caller's action covers: `functioningLevel` (clinical policy) and
 * `hasIep` (IEP-goals policy) are ABSENT for a reader whose grant lacks that
 * policy — a caregiver on an academic-only or schedule-only grant, a teacher,
 * a parent-invited therapist. Owners, the learner, platform staff and
 * clinical-scoped grants receive both.
 */
export interface LearnerDetailWire {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  gradeBand: string;
  functioningLevel?: number;
  status?: Learner["status"];
  streakDays?: number;
  hasIep?: boolean;
  guardianIds?: string[];
  /* Onboarding date-of-birth contract (docs/onboarding/dob-grade-wire-contract.md). */
  gradeLevel?: string;
  gradeSource?: Learner["gradeSource"];
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  ageYears?: number | null;
  ageBand?: Learner["ageBand"];
  needsGradeConfirmation?: boolean;
  needsDateOfBirth?: boolean;
  requiresParentConsent?: boolean;
}

/** The date-of-birth contract fields, kept only when the wire carries them typed. */
function placementFields(w: LearnerDetailWire): Partial<Learner> {
  const out: Partial<Learner> = {};
  if (typeof w.gradeLevel === "string") out.gradeLevel = w.gradeLevel;
  if (typeof w.gradeSource === "string" || w.gradeSource === null) out.gradeSource = w.gradeSource;
  if (typeof w.gradeSchoolYear === "string" || w.gradeSchoolYear === null) out.gradeSchoolYear = w.gradeSchoolYear;
  if (typeof w.gradeRuleVersion === "string" || w.gradeRuleVersion === null) out.gradeRuleVersion = w.gradeRuleVersion;
  if (typeof w.ageYears === "number" || w.ageYears === null) out.ageYears = w.ageYears;
  if (typeof w.ageBand === "string" || w.ageBand === null) out.ageBand = w.ageBand;
  if (typeof w.needsGradeConfirmation === "boolean") out.needsGradeConfirmation = w.needsGradeConfirmation;
  if (typeof w.needsDateOfBirth === "boolean") out.needsDateOfBirth = w.needsDateOfBirth;
  if (typeof w.requiresParentConsent === "boolean") out.requiresParentConsent = w.requiresParentConsent;
  return out;
}

/** Mirrors learner-dto.ts UNKNOWN_LEVEL_FALLBACK: a level we were not told is SUPPORTED, never the densest screen. */
const WITHHELD_LEVEL_FALLBACK: Learner["functioningLevel"] = 2;

function usableLevel(value: unknown): Learner["functioningLevel"] | null {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : null;
}

export function adaptLearnerDetail(w: LearnerDetailWire): Learner {
  const withheld: NonNullable<Learner["withheld"]> = [];
  const level = usableLevel(w.functioningLevel);
  if (level === null) withheld.push("functioningLevel");
  if (typeof w.hasIep !== "boolean") withheld.push("hasIep");
  return {
    id: w.id,
    firstName: w.firstName,
    lastName: w.lastName ?? "",
    age: typeof w.age === "number" ? w.age : 0,
    gradeBand: w.gradeBand ?? "",
    functioningLevel: level ?? WITHHELD_LEVEL_FALLBACK,
    status: w.status ?? "active",
    streakDays: typeof w.streakDays === "number" ? w.streakDays : 0,
    hasIep: w.hasIep === true,
    guardianIds: Array.isArray(w.guardianIds) ? w.guardianIds : [],
    ...placementFields(w),
    ...(withheld.length ? { withheld } : {}),
  };
}

// ── IEP (getIEPForLearner) — family-svc /api/family/iep/{learnerId}/{progress,profile} ──
export interface IepProgressWire {
  goals?: { goalId: string; goalText: string; domain: string; baseline: string; targetCriteria: string; progressPercent: number | null; status: string; progressStatus?: string | null }[];
}
export interface IepProfileWire {
  accommodations?: string[];
  acceptedAccommodations?: string[];
  updatedAt?: string;
}

/**
 * GL-F05: a goal with NO progress figure is `unknown`, not `on_track`.
 *
 * The pre-fix mapper defaulted `progressPercent ?? 0` and then fell through
 * to `on_track`, so an unmeasured goal was presented to a parent as a goal
 * measured at 0% that was nonetheless on track.
 */
function mapGoalStatus(status: string, pct: number | null, released?: string | null): IEPGoal["status"] {
  if (status === "completed" || released === "mastered") return "completed";
  if (released && ["on_track", "accelerating", "maintaining"].includes(released)) return "on_track";
  if (released && ["monitor", "below_expected", "regressing", "access_barrier", "measurement_plan_invalid"].includes(released)) return "review_due";
  if (pct !== null && pct >= 100) return "completed";
  if (status === "review" || status === "review_due") return "review_due";
  if (pct === null) return "unknown";
  return "on_track";
}

function adaptIepGoals(w: IepProgressWire, learnerId: string): IEPGoal[] {
  return (w.goals ?? []).map((g) => {
    // null, not 0: the service sends no percentage when none was measured.
    const pct =
      typeof g.progressPercent === "number" && Number.isFinite(g.progressPercent)
        ? Math.round(g.progressPercent)
        : null;
    return {
      id: g.goalId,
      learnerId,
      title: g.goalText,
      description: `${g.baseline ? `Baseline: ${g.baseline}. ` : ""}Target: ${g.targetCriteria ?? "—"}`,
      area: g.domain || null,
      progressPct: pct,
      // This wire carries IEP progress, not therapy trials: there is no
      // session or evidence count behind it, so those stay null/0 as TRUE
      // values for this source rather than placeholders.
      sessionsDone: 0,
      sessionsTotal: null,
      nextReview: null,
      evidenceCount: { sessions: 0, docs: 0, media: 0 },
      status: mapGoalStatus(g.status, pct, g.progressStatus),
      baseline: g.baseline ?? null,
      targetCriteria: g.targetCriteria ?? null,
    };
  });
}

/** Combine the progress (goals) + profile (accommodations) endpoints into the frontend IEP. */
export function buildIep(learnerId: string, progress: IepProgressWire | null, profile: IepProfileWire | null): IEP {
  return {
    learnerId,
    updatedAt: profile?.updatedAt ?? new Date().toISOString(),
    goals: progress ? adaptIepGoals(progress, learnerId) : [],
    accommodations: profile?.accommodations ?? [],
    acceptedAccommodations: profile?.acceptedAccommodations ?? [],
  };
}

// ── Care team (listTeamMembers) — family-svc /api/family/collaboration/{learnerId}/members ──
interface MemberRow { id: string; status?: string; invitedAt?: string; acceptedAt?: string | null }
export interface MembersWire {
  teachers?: (MemberRow & { teacherEmail?: string })[];
  caregivers?: (MemberRow & { caregiverEmail?: string })[];
  therapists?: (MemberRow & { therapistEmail?: string })[];
  // Co-parent/guardian seats (learner_parents rows). Older payloads omit the
  // array entirely — absent must yield no rows, never a crash.
  parents?: (MemberRow & { parentEmail?: string; isPrimary?: boolean })[];
}
function memberStatus(s?: string): TeamMember["status"] {
  switch (s) {
    case "ACCEPTED":
    case "ACTIVE":
      return "accepted";
    case "REVOKED":
      return "revoked";
    case "DECLINED":
      return "declined";
    case "EXPIRED":
      return "expired";
    default:
      return "invited"; // PENDING (and any unknown) reads as a pending invite
  }
}
function nameFromEmail(email: string): string {
  return email.split("@")[0] || "Member";
}
// ── Contribution hub (family-svc /api/family/collaboration/{learnerId}/contributions) ──
/** One informant's value inside a per-field conflict. `sharedWithViewer`
 *  comes from the server — a false means the value stays hidden from this
 *  viewer and the row renders without it. */
export interface InformantConflictWire {
  field: string;
  submitters?: { submittedBy: string | null; sharedWithViewer: boolean; value?: unknown }[];
}
export interface ContributionMemberWire {
  id: string;
  kind: "teacher" | "caregiver" | "therapist" | "parent";
  displayName: string | null;
  email: string;
  status: string;
  /** True on the owning parent's own seat (learners.parent_id). */
  isPrimary?: boolean;
  contributed: boolean;
  lastContributionAt: string | null;
  /** WS3 retained versions: null = no history exists (pre-versioning rows),
   *  [] = authoritatively none. Never inferred client-side. */
  touchedFields?: string[] | null;
  versions?: { version: number; createdAt: string; touchedFields: string[] }[];
  informantConflicts?: InformantConflictWire[] | null;
}
export interface ContributionsWire {
  members?: ContributionMemberWire[];
  voices?: { invited: number; contributed: number };
}
/** Keyed by invite/member id — the page joins these onto its member rows. */
export function adaptContributions(w: ContributionsWire): Map<string, ContributionMemberWire> {
  const out = new Map<string, ContributionMemberWire>();
  for (const m of w.members ?? []) if (m.id) out.set(m.id, m);
  return out;
}

/** family-svc `submitters[]` → the contributor-row `values[]` shape.
 *  `informant` is the submitter's user id (nullable — never a guess). */
export function conflictValues(c: InformantConflictWire): { informant: string; sharedWithViewer: boolean; value?: unknown }[] {
  return (c.submitters ?? []).map((s) => ({ informant: s.submittedBy ?? "", sharedWithViewer: s.sharedWithViewer, ...(s.sharedWithViewer ? { value: s.value } : {}) }));
}

export function adaptTeamMembers(w: MembersWire): TeamMember[] {
  const out: TeamMember[] = [];
  for (const t of w.teachers ?? []) out.push({ id: t.id, name: nameFromEmail(t.teacherEmail ?? ""), email: t.teacherEmail ?? "", teamRole: "teacher", status: memberStatus(t.status), invitedAt: t.invitedAt, acceptedAt: t.acceptedAt ?? undefined });
  for (const c of w.caregivers ?? []) out.push({ id: c.id, name: nameFromEmail(c.caregiverEmail ?? ""), email: c.caregiverEmail ?? "", teamRole: "caregiver", status: memberStatus(c.status), invitedAt: c.invitedAt, acceptedAt: c.acceptedAt ?? undefined });
  for (const th of w.therapists ?? []) out.push({ id: th.id, name: nameFromEmail(th.therapistEmail ?? ""), email: th.therapistEmail ?? "", teamRole: "therapist", status: memberStatus(th.status), invitedAt: th.invitedAt, acceptedAt: th.acceptedAt ?? undefined });
  // Every parent seat is a member — the primary parent's own seat included
  // (their submission carries versions, touched fields and conflicts like a
  // teammate's). isPrimary lets the UI label the viewer's row.
  for (const p of w.parents ?? []) {
    out.push({ id: p.id, name: nameFromEmail(p.parentEmail ?? ""), email: p.parentEmail ?? "", teamRole: "parent", status: memberStatus(p.status), isPrimary: p.isPrimary === true, invitedAt: p.invitedAt, acceptedAt: p.acceptedAt ?? undefined });
  }
  return out;
}
