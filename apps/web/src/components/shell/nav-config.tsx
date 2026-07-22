import {
  Home,
  Users,
  CalendarClock,
  CalendarDays,
  MessageSquare,
  FileBarChart,
  BookOpen,
  ShieldCheck,
  Bell,
  Settings,
  ClipboardList,
  ClipboardCheck,
  LifeBuoy,
  Upload,
  Target,
  TrendingUp,
  Lightbulb,
  LayoutDashboard,
  Building2,
  GraduationCap,
  NotebookPen,
  ListChecks,
  UserCog,
  Gauge,
  Globe2,
  TabletSmartphone,
  HeartHandshake,
  Mail,
  Send,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/contracts/types";

export interface NavItem {
  /** full i18n key, e.g. "parent.nav.home" */
  key: string;
  href: string;
  icon: LucideIcon;
  /** When set, the item only renders for these roles — used to split the single
   *  admin nav into platform / district / school views. Undefined = all roles. */
  roles?: Role[];
}

export type NavGroup = "parent" | "caregiver" | "teacher" | "therapist" | "admin";

export const NAV: Record<NavGroup, NavItem[]> = {
  parent: [
    { key: "parent.nav.home", href: "/parent/home", icon: Home },
    { key: "parent.nav.learners", href: "/parent/learners", icon: Users },
    { key: "parent.nav.sessions", href: "/parent/sessions", icon: CalendarClock },
    { key: "parent.nav.calendar", href: "/parent/calendar", icon: CalendarDays },
    { key: "parent.nav.messages", href: "/parent/messages", icon: MessageSquare },
    { key: "parent.nav.reports", href: "/parent/reports", icon: FileBarChart },
    { key: "parent.nav.resources", href: "/parent/resources", icon: BookOpen },
    { key: "parent.nav.team", href: "/parent/team", icon: ShieldCheck },
    { key: "parent.nav.privacy", href: "/parent/privacy", icon: ShieldCheck },
    { key: "parent.nav.notifications", href: "/parent/notifications", icon: Bell },
    { key: "parent.nav.settings", href: "/parent/settings", icon: Settings },
  ],
  caregiver: [
    { key: "caregiver.nav.home", href: "/caregiver", icon: Home },
    { key: "caregiver.nav.learners", href: "/caregiver/learners", icon: Users },
    { key: "caregiver.nav.progress", href: "/caregiver/progress", icon: TrendingUp },
    { key: "caregiver.nav.assignments", href: "/caregiver/assignments", icon: NotebookPen },
    { key: "caregiver.nav.goals", href: "/caregiver/goals", icon: Target },
    { key: "caregiver.nav.sessions", href: "/caregiver/sessions", icon: CalendarClock },
    { key: "caregiver.nav.calendar", href: "/caregiver/calendar", icon: CalendarDays },
    { key: "caregiver.nav.messages", href: "/caregiver/messages", icon: MessageSquare },
    { key: "caregiver.nav.reports", href: "/caregiver/reports", icon: FileBarChart },
    { key: "caregiver.nav.resources", href: "/caregiver/resources", icon: Lightbulb },
    { key: "caregiver.nav.notifications", href: "/caregiver/notifications", icon: Bell },
    { key: "caregiver.nav.access", href: "/caregiver/access", icon: ShieldCheck },
    { key: "caregiver.nav.settings", href: "/caregiver/settings", icon: Settings },
  ],
  teacher: [
    { key: "teacher.nav.home", href: "/teacher", icon: Home },
    { key: "teacher.nav.students", href: "/teacher/students", icon: Users },
    { key: "teacher.nav.gradebook", href: "/teacher/gradebook", icon: GraduationCap },
    { key: "teacher.nav.assignments", href: "/teacher/assignments", icon: NotebookPen },
    { key: "teacher.nav.quizzes", href: "/teacher/quizzes", icon: ListChecks },
    { key: "teacher.nav.iep", href: "/teacher/iep", icon: ClipboardList },
    { key: "teacher.nav.syllabus", href: "/teacher/syllabus", icon: BookOpen },
    { key: "teacher.nav.calendar", href: "/teacher/calendar", icon: CalendarDays },
    { key: "teacher.nav.messages", href: "/teacher/messages", icon: MessageSquare },
    { key: "teacher.nav.reports", href: "/teacher/reports", icon: FileBarChart },
    { key: "teacher.nav.settings", href: "/teacher/settings", icon: Settings },
  ],
  therapist: [
    { key: "therapist.nav.home", href: "/therapist", icon: Home },
    { key: "therapist.nav.clients", href: "/therapist/clients", icon: Users },
    { key: "therapist.nav.caseload", href: "/therapist/caseload", icon: ClipboardList },
    { key: "therapist.nav.goals", href: "/therapist/goals", icon: Target },
    { key: "therapist.nav.sessions", href: "/therapist/sessions", icon: CalendarClock },
    { key: "therapist.nav.notes", href: "/therapist/notes", icon: NotebookPen },
    { key: "therapist.nav.messages", href: "/therapist/messages", icon: MessageSquare },
    { key: "therapist.nav.reports", href: "/therapist/reports", icon: FileBarChart },
    { key: "therapist.nav.access", href: "/therapist/access", icon: ShieldCheck },
    { key: "therapist.nav.settings", href: "/therapist/settings", icon: Settings },
  ],
  admin: [
    // Shared landing — the /admin index role-switches the overview component.
    { key: "admin.nav.overview", href: "/admin", icon: LayoutDashboard },
    // Platform-admin consoles have been MOVED to the isolated internal control
    // plane (apps/platform-admin, served only at admin.aivolearning.com). They
    // are intentionally ABSENT from this customer-facing navigation registry, so
    // platform nav data (tenants, global billing, impersonation, feature flags,
    // AI/safety ops, system jobs, cross-tenant search, etc.) is never shipped to
    // a district or school browser (§8). Do not re-add platform routes here.
    // District-admin console (scoped to the caller's tenant by the backend).
    { key: "admin.nav.schools", href: "/admin/district/schools", icon: Building2, roles: ["district_admin"] },
    { key: "admin.nav.learners", href: "/admin/district/learners", icon: GraduationCap, roles: ["district_admin"] },
    { key: "admin.nav.staff", href: "/admin/district/staff", icon: Users, roles: ["district_admin"] },
    { key: "admin.nav.schoolAdmins", href: "/admin/district/admins", icon: UserCog, roles: ["district_admin"] },
    { key: "admin.nav.activity", href: "/admin/district/activity", icon: ClipboardList, roles: ["district_admin"] },
    { key: "admin.nav.analytics", href: "/admin/district/analytics", icon: TrendingUp, roles: ["district_admin"] },
    { key: "admin.nav.compliance", href: "/admin/district/iep", icon: ClipboardCheck, roles: ["district_admin"] },
    { key: "admin.nav.transitionCompliance", href: "/admin/compliance/transition", icon: ClipboardCheck, roles: ["district_admin"] },
    { key: "admin.nav.trust", href: "/admin/safety", icon: ShieldCheck, roles: ["district_admin"] },
    // TENANT-scoped device fleet console (AIVO Pad policy, Lesson Lock,
    // enrollment) for the roles holding device:manage. Lives under
    // /admin/district/* like the other district consoles — a flat
    // /admin/devices route is a banned PLATFORM path (admin-separation),
    // exactly as /admin/district/learners coexists with banned /admin/learners.
    { key: "admin.nav.devices", href: "/admin/district/devices", icon: TabletSmartphone, roles: ["district_admin", "school_admin"] },
    { key: "admin.nav.residency", href: "/admin/compliance/residency", icon: Globe2, roles: ["district_admin"] },
    { key: "admin.nav.interventions", href: "/admin/district/interventions", icon: LifeBuoy, roles: ["district_admin"] },
    { key: "admin.nav.classrooms", href: "/admin/district/classrooms", icon: NotebookPen, roles: ["district_admin"] },
    { key: "admin.nav.families", href: "/admin/district/families", icon: HeartHandshake, roles: ["district_admin"] },
    { key: "admin.nav.curriculum", href: "/admin/district/curriculum", icon: BookOpen, roles: ["district_admin"] },
    { key: "admin.nav.invitations", href: "/admin/district/invitations", icon: Mail, roles: ["district_admin"] },
    { key: "admin.nav.provisioning", href: "/admin/district/provisioning", icon: Send, roles: ["district_admin"] },
    { key: "admin.nav.usage", href: "/admin/district/usage", icon: Gauge, roles: ["district_admin"] },
    { key: "admin.nav.districtSettings", href: "/admin/district/settings", icon: Settings, roles: ["district_admin"] },
    // School-admin console (scoped to the caller's school by the backend).
    // Items shared by school_admin + sped_lead surface the SPED workspace too;
    // principal-only items (notifications, learner import) remain school_admin-
    // only so a SPED lead doesn't see actions they cannot authorize.
    { key: "admin.nav.classes", href: "/admin/school/classes", icon: NotebookPen, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.sped", href: "/admin/school/sped", icon: ClipboardCheck, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.staff", href: "/admin/school/staff", icon: Users, roles: ["school_admin"] },
    { key: "admin.nav.reports", href: "/admin/school/reports", icon: FileBarChart, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.notifications", href: "/admin/school/notifications", icon: Bell, roles: ["school_admin"] },
    { key: "admin.nav.learnerImport", href: "/admin/school/import", icon: Upload, roles: ["school_admin"] },
    // Shared account/settings surface (/admin/settings) — profile plus the
    // admin-svc-backed security-policy / system-health / tenant-record cards.
    // Visible to every admin role in this app; the backend enforces which of
    // those cards the caller may actually read (403s render honestly).
    { key: "admin.nav.settings", href: "/admin/settings", icon: Settings },
  ],
};

/**
 * Nav items visible to a given role within a group. Items without an explicit
 * `roles` list are shown to everyone in the group; admin items are split into
 * platform / district views via `roles`.
 */
export function navItemsForRole(group: NavGroup, role: Role): NavItem[] {
  return NAV[group].filter((item) => !item.roles || item.roles.includes(role));
}
