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
  LayoutGrid,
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
  Sparkles,
  Leaf,
  Star,
  Gamepad2,
  Lock,
  FileDown,
  KeyRound,
  RefreshCcw,
  type LucideIcon,
} from "lucide-react";
import {
  desktopSections as registryDesktopSections,
  moreMenu as registryMoreMenu,
  phoneTabs as registryPhoneTabs,
  railDestinations as registryRail,
  webDestinations,
  type NavDestination,
  type NavRole,
} from "@aivo/nav-registry";
import type { Role } from "@/lib/contracts/types";
import { WHOLE_LEARNER_POLICY_API_SHIPPED } from "@/lib/api/whole-learner-policy-shipped";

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

/** Registry icon name → lucide component. The registry stays framework-free. */
const ICONS: Record<string, LucideIcon> = {
  Home, Users, CalendarClock, CalendarDays, MessageSquare, FileBarChart, BookOpen,
  ShieldCheck, Bell, Settings, ClipboardList, Target, TrendingUp, Lightbulb,
  GraduationCap, NotebookPen, ListChecks, HeartHandshake, Sparkles, Leaf, Star,
  Gamepad2, LayoutGrid, Lock, RefreshCcw,
};

/** The lucide component for a registry destination (Home is the safe default). */
export function iconFor(destination: NavDestination): LucideIcon {
  return ICONS[destination.icon] ?? Home;
}

/** A destination's link target. Learner-scoped patterns take the active learner. */
export function hrefFor(destination: NavDestination, activeLearnerId?: string | null): string {
  if (!destination.route.includes("[")) return destination.route;
  if (!activeLearnerId) return "";
  return destination.route.replace(/\[[^\]]+\]/g, activeLearnerId);
}

/** Tenant rollout facts that decide whether a registry destination exists on the web. */
export interface WebNavRollout {
  focusSessions: boolean;
}

const FOCUS_CENTER_ROUTE = "/parent/focus";

/**
 * With Focus off for the tenant the Focus Center leaves the navigation. The
 * route itself stays reachable: notifications and Stripe returns land there,
 * and it still lists a running session's release control and history.
 */
export function webDestinationVisible(destination: NavDestination, rollout: WebNavRollout): boolean {
  return rollout.focusSessions || destination.route !== FOCUS_CENTER_ROUTE;
}

const PRODUCT_ROLES: NavRole[] = ["parent", "caregiver", "teacher", "therapist"];

export function primaryDestinationsForRole(role: NavRole): NavDestination[] {
  return webDestinations(role)
    .filter((destination) => destination.route && !destination.route.includes("["))
    .slice(0, 7);
}

/**
 * Flat list for the legacy `NAV` API. Learner-parameterized destinations (the
 * parent's Living IEP, whose route carries `[learnerId]`) are omitted here
 * because a flat list has no learner context to resolve them against — the
 * registry-driven chrome below renders them with `hrefFor(destination, id)`.
 */
const asNavItems = (role: NavRole): NavItem[] =>
  primaryDestinationsForRole(role).map((destination) => ({
    key: destination.labelKey,
    href: destination.route,
    icon: iconFor(destination),
  }));

/**
 * Per-role navigation.
 *
 * The four product roles are generated from @aivo/nav-registry — the single
 * source of truth shared with apps/mobile and the route-parity audit. The admin
 * group stays declared here: the admin consoles are a different product surface
 * with their own role-splitting rules, and they have no mobile counterpart.
 */
export const NAV: Record<NavGroup, NavItem[]> = {
  parent: asNavItems("parent"),
  caregiver: asNavItems("caregiver"),
  teacher: asNavItems("teacher"),
  therapist: asNavItems("therapist"),
  admin: [
    // Shared landing — the /admin index role-switches the overview component.
    { key: "admin.nav.overview", href: "/admin", icon: LayoutDashboard, roles: ["district_admin", "school_admin", "sped_lead"] },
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
    { key: "admin.nav.billing", href: "/admin/sponsor", icon: HeartHandshake, roles: ["district_admin", "sponsor_admin"] },
    { key: "admin.nav.facilitators", href: "/admin/sponsor/facilitators", icon: HeartHandshake, roles: ["district_admin", "sponsor_admin"] },
    { key: "admin.nav.schoolAdmins", href: "/admin/district/admins", icon: UserCog, roles: ["district_admin"] },
    { key: "admin.nav.activity", href: "/admin/district/activity", icon: ClipboardList, roles: ["district_admin"] },
    { key: "admin.nav.corrections", href: "/admin/district/corrections", icon: ShieldCheck, roles: ["district_admin"] },
    { key: "admin.nav.analytics", href: "/admin/district/analytics", icon: TrendingUp, roles: ["district_admin"] },
    { key: "admin.nav.continuity", href: "/admin/continuity", icon: HeartHandshake, roles: ["district_admin", "school_admin"] },
    // The tenant-scoped Learner Evidence dashboard stays here until B1's
    // platform-scoped read ships; then it moves to platform-admin and this
    // entry is removed. Operation receipts have no list endpoint yet (B2), so
    // there is no /admin/receipts index entry. Single receipts open from the
    // action that produced them.
    { key: "admin.nav.evidence", href: "/admin/evidence", icon: FileBarChart, roles: ["district_admin"] },
    { key: "admin.nav.compliance", href: "/admin/district/iep", icon: ClipboardCheck, roles: ["district_admin"] },
    { key: "admin.nav.compliancePacks", href: "/admin/district/compliance-packs", icon: ClipboardCheck, roles: ["district_admin"] },
    ...(WHOLE_LEARNER_POLICY_API_SHIPPED
      ? [{ key: "admin.nav.wholeLearnerContent", href: "/admin/district/whole-learner-content", icon: ShieldCheck, roles: ["district_admin"] } satisfies NavItem]
      : []),
    // Compliance hub (R4): one entry over data residency + transition
    // compliance; the hub page links to both consoles.
    { key: "admin.nav.complianceHub", href: "/admin/compliance", icon: Globe2, roles: ["district_admin"] },
    { key: "admin.nav.trust", href: "/admin/safety", icon: ShieldCheck, roles: ["district_admin"] },
    // TENANT-scoped device fleet console (Aivo Pad policy, Lesson Lock,
    // enrollment) for the roles holding device:manage. Lives under
    // /admin/district/* like the other district consoles — a flat
    // /admin/devices route is a banned PLATFORM path (admin-separation),
    // exactly as /admin/district/learners coexists with banned /admin/learners.
    { key: "admin.nav.devices", href: "/admin/district/devices", icon: TabletSmartphone, roles: ["district_admin", "school_admin"] },
    { key: "admin.nav.interventions", href: "/admin/district/interventions", icon: LifeBuoy, roles: ["district_admin"] },
    { key: "admin.nav.classrooms", href: "/admin/district/classrooms", icon: NotebookPen, roles: ["district_admin"] },
    { key: "admin.nav.families", href: "/admin/district/families", icon: HeartHandshake, roles: ["district_admin"] },
    { key: "admin.nav.curriculum", href: "/admin/district/curriculum", icon: BookOpen, roles: ["district_admin"] },
    { key: "admin.nav.baselinePolicies", href: "/admin/district/baseline-policies", icon: ClipboardCheck, roles: ["district_admin"] },
    { key: "admin.nav.invitations", href: "/admin/district/invitations", icon: Mail, roles: ["district_admin"] },
    { key: "admin.nav.provisioning", href: "/admin/district/provisioning", icon: Send, roles: ["district_admin"] },
    { key: "admin.nav.deployment", href: "/admin/district/deployment", icon: Building2, roles: ["district_admin"] },
    { key: "admin.nav.usage", href: "/admin/district/usage", icon: Gauge, roles: ["district_admin"] },
    // ★Data & integrations consoles (admin enterprise design, packets A6–A8).
    // Reports & exports is the async, policy-checked export workflow; SSO and
    // SCIM are the org identity consoles. District/sponsor admins only.
    { key: "admin.nav.exports", href: "/admin/district/exports", icon: FileDown, roles: ["district_admin"] },
    { key: "admin.nav.sso", href: "/admin/district/sso", icon: KeyRound, roles: ["district_admin"] },
    { key: "admin.nav.scim", href: "/admin/district/scim", icon: RefreshCcw, roles: ["district_admin"] },
    // ★Classroom Sync (ADR 0044): LMS/classroom provider connections, course
    // mapping, sync policy + health. Lives in the phone "More" sheet — the
    // four district phone tabs are named by doc 11 and stay unchanged.
    { key: "admin.nav.integrations", href: "/admin/district/integrations", icon: RefreshCcw, roles: ["district_admin"] },
    { key: "admin.nav.migrationCenter", href: "/admin/district/migration", icon: Upload, roles: ["district_admin"] },
    { key: "admin.nav.districtSettings", href: "/admin/district/settings", icon: Settings, roles: ["district_admin"] },
    // School-admin console (scoped to the caller's school by the backend).
    // Items shared by school_admin + sped_lead surface the SPED workspace too;
    // principal-only items (notifications, learner import) remain school_admin-
    // only so a SPED lead doesn't see actions they cannot authorize.
    // The SPED consoles lead the school block (doc 02 SPED-scoped nav): after
    // the shared /admin overview, a SPED lead's first phone tabs are their own
    // consoles. Principals share the same routes read-mostly (doc 07).
    { key: "admin.nav.sped", href: "/admin/school/sped", icon: ClipboardCheck, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.spedReviews", href: "/admin/school/sped/reviews", icon: CalendarClock, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.spedCaseload", href: "/admin/school/sped/caseload", icon: Users, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.spedInterventions", href: "/admin/school/sped/interventions", icon: LifeBuoy, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.supportCases", href: "/admin/school/support-cases", icon: LifeBuoy, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.classes", href: "/admin/school/classes", icon: NotebookPen, roles: ["school_admin", "sped_lead"] },
    // The learner directory (admin-estate pass): the destination the jump
    // palette's school learner hits open. Both school roles hold LearnerRead;
    // unlike staff, a SPED lead belongs here.
    { key: "admin.nav.schoolLearners", href: "/admin/school/learners", icon: GraduationCap, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.continuity", href: "/admin/continuity", icon: HeartHandshake, roles: ["school_admin"] },
    { key: "admin.nav.staff", href: "/admin/school/staff", icon: Users, roles: ["school_admin"] },
    { key: "admin.nav.reports", href: "/admin/school/reports", icon: FileBarChart, roles: ["school_admin", "sped_lead"] },
    { key: "admin.nav.safeguardingAccess", href: "/admin/school/safeguarding-access", icon: ShieldCheck, roles: ["school_admin"] },
    { key: "admin.nav.notifications", href: "/admin/school/notifications", icon: Bell, roles: ["school_admin"] },
    { key: "admin.nav.learnerImport", href: "/admin/school/import", icon: Upload, roles: ["school_admin"] },
    // ★Classroom Sync, school view (ADR 0044, handoff S1–S4): course mapping +
    // people linking over the school's slice of the district's LMS connections.
    // Principal-only (SPED leads have no classroom-sync authority server-side);
    // district admins use /admin/district/integrations. Phone: More sheet —
    // school_admin's four named tabs (doc 11) stay unchanged.
    { key: "admin.nav.schoolIntegrations", href: "/admin/school/integrations", icon: RefreshCcw, roles: ["school_admin"] },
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

/**
 * Grouped admin navigation (redesign Phase 11, SPEC §4–6). The flat
 * role-filtered list becomes ≤6 understandable workflow groups per role.
 *
 * Grouping is a PARTITION of `navItemsForRole` output — it can only arrange
 * items the role already holds, never add one, so no role gains access
 * through regrouping and no unauthorized label/href reaches the browser.
 * Any authorized item a group map misses lands in the role's LAST group
 * (nothing authorized becomes deep-link-only).
 *
 * Group labels localize via `admin.navGroups.*`; district labels adapt to
 * sponsor orgKind through the same `org.term.*` data as everything else —
 * label substitution, no fork.
 */
export interface AdminNavGroup {
  id: string;
  /** i18n key under admin.navGroups.* */
  labelKey: string;
  items: NavItem[];
}

const ADMIN_GROUP_DEFS: Readonly<
  Partial<Record<Role, ReadonlyArray<{ id: string; labelKey: string; hrefs: readonly string[] }>>>
> = {
  district_admin: [
    { id: "command-center", labelKey: "admin.navGroups.commandCenter", hrefs: ["/admin"] },
    {
      id: "org-people",
      labelKey: "admin.navGroups.orgPeople",
      hrefs: [
        "/admin/district/schools",
        "/admin/district/learners",
        "/admin/district/staff",
        "/admin/sponsor",
        "/admin/sponsor/facilitators",
        "/admin/district/admins",
        "/admin/district/families",
        "/admin/district/invitations",
      ],
    },
    {
      id: "learning-support",
      labelKey: "admin.navGroups.learningSupport",
      hrefs: [
        "/admin/district/classrooms",
        "/admin/district/curriculum",
        "/admin/district/baseline-policies",
        "/admin/district/iep",
        "/admin/district/compliance-packs",
        ...(WHOLE_LEARNER_POLICY_API_SHIPPED ? ["/admin/district/whole-learner-content"] : []),
        "/admin/district/interventions",
        "/admin/district/analytics",
        "/admin/continuity",
      ],
    },
    {
      id: "data-ops",
      labelKey: "admin.navGroups.dataOps",
      hrefs: [
        "/admin/district/provisioning",
        "/admin/district/deployment",
        "/admin/district/usage",
        "/admin/district/devices",
        "/admin/district/integrations",
        "/admin/district/migration",
        "/admin/district/corrections",
        "/admin/district/exports",
      ],
    },
    {
      id: "trust-admin",
      labelKey: "admin.navGroups.trustAdmin",
      hrefs: [
        "/admin/safety",
        "/admin/compliance",
        "/admin/district/activity",
        "/admin/district/sso",
        "/admin/district/scim",
        "/admin/district/settings",
        "/admin/settings",
      ],
    },
  ],
  sponsor_admin: [
    {
      id: "command-center",
      labelKey: "admin.navGroups.commandCenter",
      hrefs: ["/admin/sponsor", "/admin/sponsor/facilitators"],
    },
    {
      id: "trust-admin",
      labelKey: "admin.navGroups.trustAdmin",
      hrefs: ["/admin/settings"],
    },
  ],
  school_admin: [
    { id: "command-center", labelKey: "admin.navGroups.commandCenter", hrefs: ["/admin"] },
    {
      id: "school-ops",
      labelKey: "admin.navGroups.schoolOps",
      hrefs: [
        "/admin/school/learners",
        "/admin/school/classes",
        "/admin/school/staff",
        "/admin/school/import",
        "/admin/school/integrations",
        "/admin/district/devices",
      ],
    },
    {
      id: "sped-support",
      labelKey: "admin.navGroups.spedSupport",
      hrefs: [
        "/admin/school/sped",
        "/admin/school/sped/reviews",
        "/admin/school/sped/caseload",
        "/admin/school/sped/interventions",
        "/admin/school/support-cases",
      ],
    },
    {
      id: "insights-admin",
      labelKey: "admin.navGroups.insightsAdmin",
      hrefs: [
        "/admin/school/reports",
        "/admin/school/safeguarding-access",
        "/admin/school/notifications",
        "/admin/continuity",
        "/admin/settings",
      ],
    },
  ],
  sped_lead: [
    { id: "command-center", labelKey: "admin.navGroups.today", hrefs: ["/admin"] },
    {
      id: "sped-work",
      labelKey: "admin.navGroups.spedWork",
      hrefs: [
        "/admin/school/sped",
        "/admin/school/sped/reviews",
        "/admin/school/sped/caseload",
        "/admin/school/sped/interventions",
        "/admin/school/support-cases",
      ],
    },
    {
      id: "context-account",
      labelKey: "admin.navGroups.contextAccount",
      hrefs: ["/admin/school/learners", "/admin/school/classes", "/admin/school/reports", "/admin/settings"],
    },
  ],
};

/**
 * The grouped desktop navigation for an admin role. Pure partition of the
 * role-filtered flat list: every authorized item appears in exactly one
 * group; items the group map doesn't name fall into the role's last group.
 */
export function adminNavGroups(role: Role): AdminNavGroup[] {
  const items = navItemsForRole("admin", role);
  const defs = ADMIN_GROUP_DEFS[role];
  if (!defs || defs.length === 0) {
    return [{ id: "all", labelKey: "admin.navGroups.commandCenter", items }];
  }
  const byHref = new Map(items.map((item) => [item.href, item]));
  const used = new Set<string>();
  const groups: AdminNavGroup[] = defs.map((def) => {
    const groupItems: NavItem[] = [];
    for (const href of def.hrefs) {
      const item = byHref.get(href);
      if (item) {
        groupItems.push(item);
        used.add(href);
      }
    }
    return { id: def.id, labelKey: def.labelKey, items: groupItems };
  });
  // Safety net: anything authorized but unmapped stays reachable.
  const leftovers = items.filter((item) => !used.has(item.href));
  if (leftovers.length > 0) groups[groups.length - 1].items.push(...leftovers);
  return groups.filter((group) => group.items.length > 0);
}

/**
 * Phone tabs per admin role (admin design doc 11) — the four consoles that own
 * the bottom bar under 768px. Doc 11 names them per role, and registry order
 * cannot express that: the SPED cluster leads the school block for SPED leads,
 * which would otherwise displace a principal's Classes/Import tabs. Everything
 * not tabbed stays reachable through the More sheet (doc 02 rule 2).
 */
export const ADMIN_PHONE_TABS: Readonly<Partial<Record<Role, readonly string[]>>> = {
  district_admin: ["/admin", "/admin/district/learners", "/admin/district/iep", "/admin/district/exports"],
  sponsor_admin: ["/admin/sponsor", "/admin/sponsor/facilitators", "/admin/settings"],
  school_admin: ["/admin", "/admin/school/classes", "/admin/school/import", "/admin/school/reports"],
  // Redesign Phase 11: a SPED lead's day is Today → Reviews → Caseload →
  // Interventions; the SPED families/consent console stays one tap away in
  // More.
  sped_lead: [
    "/admin",
    "/admin/school/sped/reviews",
    "/admin/school/sped/caseload",
    "/admin/school/sped/interventions",
  ],
};

/**
 * The admin phone layout: the role's named tabs (falling back to the first
 * four registry items for roles doc 11 doesn't name), and everything else in
 * More — nothing authorized is deep-link-only.
 */
export function adminPhoneLayout(role: Role): { tabs: NavItem[]; more: NavItem[] } {
  const items = navItemsForRole("admin", role);
  const named = ADMIN_PHONE_TABS[role];
  if (!named) return { tabs: items.slice(0, 4), more: items.slice(4) };
  const tabs = named
    .map((href) => items.find((item) => item.href === href))
    .filter((item): item is NavItem => item !== undefined);
  const more = items.filter((item) => !tabs.includes(item));
  return { tabs, more };
}

/** True when a nav group is one of the registry-driven product roles. */
export function isRegistryRole(group: NavGroup): group is Exclude<NavGroup, "admin"> {
  return (PRODUCT_ROLES as string[]).includes(group);
}

/**
 * Registry views the responsive shell renders from. The admin group has no
 * registry entry, so callers fall back to the flat `navItemsForRole` list.
 */
export const registry = {
  sections: registryDesktopSections,
  rail: registryRail,
  phoneTabs: registryPhoneTabs,
  more: registryMoreMenu,
  all: webDestinations,
};

export type { NavDestination, NavRole };
