import type { Role } from "@mobile/shared";

export interface NavItem {
  id: string;
  /** key under mobile.nav.* */
  labelKey: string;
  icon: string;
}

/** Per-role navigation (matches the design's NAV map). */
export const NAV: Partial<Record<Role, NavItem[]>> = {
  learner: [
    { id: "home", labelKey: "home", icon: "home" },
    { id: "tutors", labelKey: "stages", icon: "stages" },
    { id: "homework", labelKey: "homework", icon: "notes" },
    { id: "quizzes", labelKey: "quizzes", icon: "notes" },
    { id: "play", labelKey: "play", icon: "tutor" },
    { id: "surfaces", labelKey: "surfaces", icon: "resources" },
    { id: "special-needs", labelKey: "supports", icon: "calm" },
    { id: "calm", labelKey: "calm", icon: "calm" },
    { id: "rewards", labelKey: "rewards", icon: "rewards" },
    { id: "settings", labelKey: "settings", icon: "settings" },
  ],
  parent: [
    { id: "home", labelKey: "home", icon: "home" },
    { id: "learners", labelKey: "learners", icon: "learners" },
    { id: "iep-review", labelKey: "iepReview", icon: "iep" },
    { id: "progress", labelKey: "progress", icon: "progress" },
    { id: "sessions", labelKey: "sessions", icon: "sessions" },
    { id: "calendar", labelKey: "calendar", icon: "calendar" },
    { id: "messages", labelKey: "messages", icon: "messages" },
    { id: "reports", labelKey: "reports", icon: "reports" },
    { id: "resources", labelKey: "tips", icon: "resources" },
    { id: "settings", labelKey: "settings", icon: "settings" },
  ],
  teacher: [
    { id: "home", labelKey: "home", icon: "home" },
    { id: "students", labelKey: "myClass", icon: "students" },
    { id: "gradebook", labelKey: "gradebook", icon: "progress" },
    { id: "quizzes", labelKey: "quizzes", icon: "notes" },
    { id: "iep", labelKey: "ieps", icon: "iep" },
    { id: "assignments", labelKey: "assignments", icon: "notes" },
    { id: "syllabus", labelKey: "syllabus", icon: "syllabus" },
    { id: "calendar", labelKey: "calendar", icon: "calendar" },
    { id: "messages", labelKey: "messages", icon: "messages" },
    { id: "reports", labelKey: "reports", icon: "reports" },
    { id: "settings", labelKey: "settings", icon: "settings" },
  ],
  caregiver: [
    { id: "home", labelKey: "home", icon: "home" },
    { id: "progress", labelKey: "progress", icon: "progress" },
    { id: "assignments", labelKey: "assignments", icon: "notes" },
    { id: "goals", labelKey: "goals", icon: "iep" },
    // Sessions/reports mirror the parent nav — both routes are real for
    // caregivers (routeParity: sessions→ParentSessions, reports→RoleReports)
    // and are gated in App.tsx for the caregiver role.
    { id: "sessions", labelKey: "sessions", icon: "sessions" },
    { id: "calendar", labelKey: "calendar", icon: "calendar" },
    { id: "messages", labelKey: "messages", icon: "messages" },
    { id: "reports", labelKey: "reports", icon: "reports" },
    { id: "access", labelKey: "access", icon: "shield" },
    { id: "resources", labelKey: "tips", icon: "resources" },
    { id: "settings", labelKey: "settings", icon: "settings" },
  ],
  therapist: [
    { id: "home", labelKey: "home", icon: "home" },
    { id: "clients", labelKey: "clients", icon: "students" },
    { id: "goals", labelKey: "goals", icon: "iep" },
    { id: "sessions", labelKey: "sessions", icon: "sessions" },
    { id: "notes", labelKey: "notes", icon: "notes" },
    { id: "calendar", labelKey: "calendar", icon: "calendar" },
    { id: "messages", labelKey: "messages", icon: "messages" },
    { id: "access", labelKey: "access", icon: "shield" },
    { id: "settings", labelKey: "settings", icon: "settings" },
  ],
};

export function navFor(role: Role): NavItem[] {
  return NAV[role] || NAV.learner!;
}

export const ROLES: Role[] = ["learner", "parent", "teacher", "caregiver", "therapist"];
