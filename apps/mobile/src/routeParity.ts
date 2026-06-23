import type { Role } from "@mobile/shared";

type AppRole = Extract<Role, "learner" | "parent" | "caregiver" | "teacher" | "therapist">;

export interface MobileRouteParity {
  mobileScreen: string;
  component: string;
}

export const WEB_TO_MOBILE_ROUTE_PARITY: Record<AppRole, Record<string, MobileRouteParity>> = {
  learner: {
    "": { mobileScreen: "home", component: "LearnerHome" },
    calm: { mobileScreen: "calm", component: "Calm" },
    homework: { mobileScreen: "homework", component: "Homework" },
    rewards: { mobileScreen: "rewards", component: "Rewards" },
    settings: { mobileScreen: "settings", component: "Settings" },
    "special-needs": { mobileScreen: "special-needs", component: "SpecialNeeds" },
    "stage/[tutorId]": { mobileScreen: "stage", component: "TutorStage" },
    stages: { mobileScreen: "tutors", component: "Tutors" },
    surfaces: { mobileScreen: "surfaces", component: "LearnerSurfaces" },
  },
  parent: {
    "": { mobileScreen: "home", component: "ParentHome" },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    home: { mobileScreen: "home", component: "ParentHome" },
    learners: { mobileScreen: "learners", component: "ParentHome" },
    "learners/[learnerId]": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/brain-profile": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/gradebook": { mobileScreen: "gradebook", component: "Gradebook" },
    "learners/[learnerId]/homework": { mobileScreen: "homework", component: "Homework" },
    "learners/[learnerId]/iep": { mobileScreen: "learner-detail", component: "LearnerDetail" },
    "learners/[learnerId]/progress": { mobileScreen: "progress", component: "GuardianProgress" },
    "learners/[learnerId]/team": { mobileScreen: "care-team", component: "CareTeam" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    privacy: { mobileScreen: "privacy", component: "Privacy" },
    reports: { mobileScreen: "reports", component: "ParentReports" },
    resources: { mobileScreen: "resources", component: "Resources" },
    sessions: { mobileScreen: "sessions", component: "ParentSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
  caregiver: {
    "": { mobileScreen: "home", component: "CaregiverHome" },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    messages: { mobileScreen: "messages", component: "Messages" },
    progress: { mobileScreen: "progress", component: "GuardianProgress" },
    resources: { mobileScreen: "resources", component: "Resources" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
  teacher: {
    "": { mobileScreen: "home", component: "TeacherHome" },
    calendar: { mobileScreen: "calendar", component: "StandardPage" },
    iep: { mobileScreen: "iep", component: "TeacherIep" },
    messages: { mobileScreen: "messages", component: "Messages" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    settings: { mobileScreen: "settings", component: "Settings" },
    students: { mobileScreen: "students", component: "TeacherHome" },
    syllabus: { mobileScreen: "syllabus", component: "TeacherSyllabus" },
  },
  therapist: {
    "": { mobileScreen: "home", component: "TherapistHome" },
    clients: { mobileScreen: "clients", component: "TherapistHome" },
    goals: { mobileScreen: "goals", component: "TherapistGoals" },
    messages: { mobileScreen: "messages", component: "Messages" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    sessions: { mobileScreen: "sessions", component: "TherapistSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
};

export const MOBILE_PARITY_ROLE_ORDER: AppRole[] = ["learner", "parent", "caregiver", "teacher", "therapist"];
