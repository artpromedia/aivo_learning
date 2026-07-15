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
    "learners/[learnerId]/brain-clone-watch": { mobileScreen: "brain-clone-watch", component: "BrainCloneWatch" },
    "learners/[learnerId]/brain-profile": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/edit": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/gradebook": { mobileScreen: "gradebook", component: "Gradebook" },
    "learners/[learnerId]/homework": { mobileScreen: "homework", component: "Homework" },
    "learners/[learnerId]/iep": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/progress": { mobileScreen: "progress", component: "GuardianProgress" },
    "learners/[learnerId]/team": { mobileScreen: "care-team", component: "CareTeam" },
    "learners/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    privacy: { mobileScreen: "privacy", component: "Privacy" },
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
    "students/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    syllabus: { mobileScreen: "syllabus", component: "TeacherSyllabus" },
  },
  therapist: {
    "": { mobileScreen: "home", component: "TherapistHome" },
    access: { mobileScreen: "access", component: "TherapistAccess" },
    caseload: { mobileScreen: "clients", component: "TherapistHome" },
    clients: { mobileScreen: "clients", component: "TherapistHome" },
    goals: { mobileScreen: "goals", component: "TherapistGoals" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notes: { mobileScreen: "notes", component: "TherapistNotes" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    sessions: { mobileScreen: "sessions", component: "TherapistSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
};

export const MOBILE_PARITY_ROLE_ORDER: AppRole[] = ["learner", "parent", "caregiver", "teacher", "therapist"];
