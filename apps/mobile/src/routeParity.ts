import type { Role } from "@mobile/shared";

type AppRole = Extract<Role, "learner" | "parent" | "caregiver" | "teacher" | "therapist">;

export interface MobileRouteParity {
  mobileScreen: string;
  component: string;
}

/**
 * Dynamic web segments are mirrored as literal "[paramName]" strings (e.g.
 * "learners/[learnerId]/edit", "stage/[tutorId]", "resources/[slug]"). The
 * literal brackets are deliberate — the mobile-parity audit uses them to
 * confirm the deep-link contract carries every dynamic web route.
 */
export const WEB_TO_MOBILE_ROUTE_PARITY: Record<AppRole, Record<string, MobileRouteParity>> = {
  learner: {
    "": { mobileScreen: "home", component: "LearnerHome" },
    calm: { mobileScreen: "calm", component: "Calm" },
    homework: { mobileScreen: "homework", component: "Homework" },
    // Guided homework-session surface (web /learner/homework/[assignmentId]).
    // Mobile works assignments inside the same Homework screen (assignment is
    // selected in-screen), so the deep link maps to it.
    "homework/[assignmentId]": { mobileScreen: "homework", component: "Homework" },
    // Learner quiz list (web /learner/quizzes; the web take surface /quiz/[id]
    // is hosted in-screen by the mobile Quizzes screen).
    quizzes: { mobileScreen: "quizzes", component: "Quizzes" },
    rewards: { mobileScreen: "rewards", component: "Rewards" },
    settings: { mobileScreen: "settings", component: "Settings" },
    "special-needs": { mobileScreen: "special-needs", component: "SpecialNeeds" },
    "stage/[tutorId]": { mobileScreen: "stage", component: "TutorStage" },
    stages: { mobileScreen: "tutors", component: "Tutors" },
    surfaces: { mobileScreen: "surfaces", component: "LearnerSurfaces" },
  },
  parent: {
    "": { mobileScreen: "home", component: "ParentHome" },
    // Web's upgrade landing (LearnerPlanManager) = per-learner plan card, Free
    // weekly-usage meter, and the Pro additional-subject picker (server-
    // authoritative getLearnerSubjects/setLearnerSubjects). The mobile Billing
    // screen hosts the SAME per-learner "Manage learning plan" surface (plus the
    // family plan switch), so this deep link lands on genuine feature parity.
    "billing/upgrade": { mobileScreen: "billing", component: "Billing" },
    // Post-checkout Stripe redirect landing — mobile returns to the same billing
    // screen, which reflects the updated plan once the webhook activates it.
    "billing/success": { mobileScreen: "billing", component: "Billing" },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    home: { mobileScreen: "home", component: "ParentHome" },
    learners: { mobileScreen: "learners", component: "ParentHome" },
    "learners/[learnerId]": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    // Main Brain parent surface (design handoff MB-11): the durable task
    // center + server-projected findings/evidence — same reads as the web
    // /parent/learners/[id]/brain page via the shared api layer.
    "learners/[learnerId]/brain": { mobileScreen: "brain", component: "ParentBrain" },
    "learners/[learnerId]/brain-clone-watch": { mobileScreen: "brain-clone-watch", component: "BrainCloneWatch" },
    "learners/[learnerId]/brain-profile": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    // GEN-ED Curriculum hub (ADR 0013): web renders it as a dedicated page;
    // mobile hosts the same reads (getCurriculumHub + listCurriculumRequests)
    // as the Curriculum tab of the learner profile — same pattern as the
    // gradebook/homework sibling routes above.
    "learners/[learnerId]/curriculum": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/edit": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    // Web renders gradebook/homework as tabs of the learner profile; the
    // learner-only Gradebook/Homework screens are never routed for adult
    // roles in App.tsx, so mapping to them was a dead link. Adults land on
    // the same LearnerDetail surface (its Progress tab carries the lesson-run
    // rows both web tabs read via listLessonRuns).
    "learners/[learnerId]/gradebook": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/homework": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/iep": { mobileScreen: "iep-review", component: "ParentIepReview" },
    "learners/[learnerId]/progress": { mobileScreen: "progress", component: "GuardianProgress" },
    // Baseline Readiness Center (ADR 0014, board 1d) — parent-only surface;
    // contextual (reached from CareTeam / ParentHome), so it has no nav-registry
    // destination and destinations.ts derives it from this row.
    "learners/[learnerId]/readiness": { mobileScreen: "readiness", component: "BaselineReadiness" },
    "learners/[learnerId]/team": { mobileScreen: "care-team", component: "CareTeam" },
    "learners/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    privacy: { mobileScreen: "privacy", component: "Privacy" },
    // Top-level parent Progress (web /parent/progress), scoped to the parent's
    // active learner — the web half of a destination mobile already carried.
    progress: { mobileScreen: "progress", component: "GuardianProgress" },
    "privacy/consent": { mobileScreen: "privacy", component: "Privacy" },
    "privacy/delete": { mobileScreen: "privacy", component: "Privacy" },
    "privacy/export": { mobileScreen: "privacy", component: "Privacy" },
    reports: { mobileScreen: "reports", component: "ParentReports" },
    resources: { mobileScreen: "resources", component: "Resources" },
    "resources/[slug]": { mobileScreen: "resources", component: "Resources" },
    sessions: { mobileScreen: "sessions", component: "ParentSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
    team: { mobileScreen: "care-team", component: "CareTeam" },
  },
  caregiver: {
    "": { mobileScreen: "home", component: "CaregiverHome" },
    access: { mobileScreen: "access", component: "CaregiverAccess" },
    assignments: { mobileScreen: "assignments", component: "CaregiverAssignments" },
    // Main Brain caregiver view (design handoff MB-11): same durable task
    // center + server-projected findings screen the parent uses — the server
    // scopes tasks to the caregiver audience and projects findings for the
    // caregiver relationship, so the shared screen stays honest per role.
    brain: { mobileScreen: "brain", component: "ParentBrain" },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    goals: { mobileScreen: "goals", component: "CaregiverGoals" },
    learners: { mobileScreen: "home", component: "CaregiverHome" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    progress: { mobileScreen: "progress", component: "GuardianProgress" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    resources: { mobileScreen: "resources", component: "Resources" },
    "resources/[slug]": { mobileScreen: "resources", component: "Resources" },
    sessions: { mobileScreen: "sessions", component: "ParentSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
  teacher: {
    "": { mobileScreen: "home", component: "TeacherHome" },
    assignments: { mobileScreen: "assignments", component: "TeacherAssignments" },
    calendar: { mobileScreen: "calendar", component: "TeacherCalendar" },
    gradebook: { mobileScreen: "gradebook", component: "TeacherGradebook" },
    iep: { mobileScreen: "iep", component: "TeacherIep" },
    "learners/provision": { mobileScreen: "provision", component: "ProvisionLearner" },
    messages: { mobileScreen: "messages", component: "Messages" },
    quizzes: { mobileScreen: "quizzes", component: "TeacherQuizzes" },
    "quizzes/[id]": { mobileScreen: "quizzes", component: "TeacherQuizzes" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    settings: { mobileScreen: "settings", component: "Settings" },
    students: { mobileScreen: "students", component: "TeacherHome" },
    // Main Brain professional insights (design handoff MB-11): the same
    // BD-01 findings + BD-02 evidence reads as the web adaptive page.
    "students/[learnerId]/adaptive": { mobileScreen: "adaptive", component: "BrainInsights" },
    "students/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    syllabus: { mobileScreen: "syllabus", component: "TeacherSyllabus" },
  },
  therapist: {
    "": { mobileScreen: "home", component: "TherapistHome" },
    access: { mobileScreen: "access", component: "TherapistAccess" },
    caseload: { mobileScreen: "clients", component: "TherapistHome" },
    clients: { mobileScreen: "clients", component: "TherapistHome" },
    // Main Brain professional insights (design handoff MB-11), same shared
    // screen as the teacher entry — reads are identical for both roles.
    "clients/[learnerId]/adaptive": { mobileScreen: "adaptive", component: "BrainInsights" },
    goals: { mobileScreen: "goals", component: "TherapistGoals" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notes: { mobileScreen: "notes", component: "TherapistNotes" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    sessions: { mobileScreen: "sessions", component: "TherapistSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
};

export const MOBILE_PARITY_ROLE_ORDER: AppRole[] = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Typed deep-link routing (general paths → real screens)
// ---------------------------------------------------------------------------

/** What a resolved general deep link asks the shell to do. */
export interface ResolvedDeepRoute {
  screen: string;
  /** learnerId captured from a [learnerId] segment, if any. */
  learnerId: string | null;
  /** tutor slug captured from stage/[tutorId], if any. */
  stageTutor: string | null;
}

/**
 * Resolve a web-shaped path against the declared route-parity table for the
 * signed-in role — the SAME table the parity audit checks, so every declared
 * route is a real runtime navigation, not just a static mapping.
 *
 * The first segment may name the app role (web URLs are role-prefixed, e.g.
 * /parent/learners/123). A link addressed to a DIFFERENT role than the one
 * signed in resolves to null: navigating a learner session onto an adult
 * surface (or vice versa) from an external link is never allowed — the link
 * is dropped rather than mis-scoped (wrong-account handling).
 */
/**
 * Normalize legacy link dialects still present in OLD notification rows /
 * emails so they land on today's canonical routes instead of dropping:
 *   - "/dashboard/parent/..." — the pre-superapp URL prefix;
 *   - ".../learner/<id>/..." — the singular form of today's "learners/<id>".
 * New emitters write canonical links; this keeps years of stored links live.
 * (Foreign-host absolute URLs — e.g. Stripe invoices — never reach here: the
 * shell opens them with the OS browser, not the in-app router.)
 */
function normalizeSegments(segments: string[]): string[] {
  const out = segments[0]?.toLowerCase() === "dashboard" ? segments.slice(1) : segments;
  return out.map((seg, i) => {
    if (seg !== "learner") return seg;
    // ".../<adult-role>/learner/<id>/..." is always the legacy singular form.
    // A LEADING "learner" is left alone: it is the learner role's own URL
    // prefix (web /learner/...), and rewriting it would let a learner-role
    // link mis-resolve against an adult's roster routes.
    const afterAdultRolePrefix =
      i === 1 && out[0]?.toLowerCase() in WEB_TO_MOBILE_ROUTE_PARITY && out[0]?.toLowerCase() !== "learner";
    return afterAdultRolePrefix ? "learners" : seg;
  });
}

export function resolveDeepRoute(role: string, rawSegments: string[]): ResolvedDeepRoute | null {
  const table = WEB_TO_MOBILE_ROUTE_PARITY[role as AppRole];
  if (!table) return null;
  const segments = normalizeSegments(rawSegments);
  let rest = segments;
  const maybeRole = segments[0]?.toLowerCase();
  if (maybeRole && maybeRole in WEB_TO_MOBILE_ROUTE_PARITY) {
    if (maybeRole !== role) return null; // link addressed to a different role
    rest = segments.slice(1);
  }

  // Most-specific first: more literal segments win over parameter captures.
  const patterns = Object.keys(table).sort((a, b) => literalCount(b) - literalCount(a) || b.length - a.length);
  for (const pattern of patterns) {
    const parts = pattern === "" ? [] : pattern.split("/");
    if (parts.length !== rest.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.startsWith("[") && part.endsWith("]")) {
        params[part.slice(1, -1)] = decodeURIComponent(rest[i]);
      } else if (part !== rest[i]) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    return {
      screen: table[pattern].mobileScreen,
      learnerId: params.learnerId ?? null,
      stageTutor: params.tutorId ?? null,
    };
  }
  return null;
}

function literalCount(pattern: string): number {
  if (pattern === "") return 0;
  return pattern.split("/").filter((p) => !p.startsWith("[")).length;
}
