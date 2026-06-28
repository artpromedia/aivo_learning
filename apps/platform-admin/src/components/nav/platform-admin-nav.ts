import {
  LayoutDashboard,
  Building2,
  UserCog,
  CreditCard,
  Flag,
  ShieldAlert,
  ScrollText,
  BrainCircuit,
  Activity,
  ListChecks,
  ClipboardCheck,
  LifeBuoy,
  BookOpen,
  SlidersHorizontal,
  GraduationCap,
  Users,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { Permission } from "@aivo/security/permissions";

/**
 * Platform Admin navigation registry (§8).
 * ------------------------------------------------------------------
 * This registry exists ONLY in apps/platform-admin and is never bundled into
 * the customer-facing enterprise app. Each entry carries the permission the
 * actor must hold; items the actor cannot use are filtered server-side BEFORE
 * render, so a Platform Finance operator never receives the markup or hrefs for
 * tenant-suspension controls, etc. (no client-side "hide after render").
 */
export interface PlatformNavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Permission required to see + use this item. */
  permission: Permission;
}

export const PLATFORM_NAV: PlatformNavItem[] = [
  { key: "overview", label: "Overview", href: "/platform", icon: LayoutDashboard, permission: Permission.PlatformRead },
  { key: "tenants", label: "Tenants & districts", href: "/platform/tenants", icon: Building2, permission: Permission.TenantRead },
  { key: "learners", label: "Learners", href: "/platform/learners", icon: GraduationCap, permission: Permission.LearnerRead },
  { key: "impersonation", label: "Impersonation", href: "/platform/impersonation", icon: UserCog, permission: Permission.PlatformRead },
  { key: "billing", label: "Global billing", href: "/platform/billing", icon: CreditCard, permission: Permission.BillingRead },
  { key: "collaboration-limits", label: "Collaboration limits", href: "/platform/collaboration-limits", icon: SlidersHorizontal, permission: Permission.BillingManage },
  { key: "feature-flags", label: "Feature flags", href: "/platform/feature-flags", icon: Flag, permission: Permission.FeatureFlagsRead },
  { key: "security", label: "Security operations", href: "/platform/security", icon: ShieldAlert, permission: Permission.SecurityRead },
  { key: "audit", label: "Global audit", href: "/platform/audit", icon: ScrollText, permission: Permission.AuditRead },
  { key: "ai-governance", label: "AI governance", href: "/platform/ai-governance", icon: BrainCircuit, permission: Permission.AiRead },
  { key: "system-health", label: "System health", href: "/platform/system-health", icon: Activity, permission: Permission.PlatformRead },
  { key: "jobs", label: "Background jobs", href: "/platform/jobs", icon: ListChecks, permission: Permission.JobsManage },
  { key: "compliance", label: "Compliance", href: "/platform/compliance", icon: ClipboardCheck, permission: Permission.ComplianceRead },
  { key: "support", label: "Platform support", href: "/platform/support", icon: LifeBuoy, permission: Permission.SupportRead },
  { key: "content", label: "Global content", href: "/platform/content", icon: BookOpen, permission: Permission.ContentManage },
  { key: "access", label: "Access & operators", href: "/platform/access", icon: Users, permission: Permission.UserRead },
  { key: "settings", label: "Settings", href: "/platform/settings", icon: Settings, permission: Permission.PlatformRead },
];

/** Filter the registry to the items an actor's permission set allows. */
export function navForPermissions(
  items: PlatformNavItem[],
  check: (p: Permission) => boolean,
): PlatformNavItem[] {
  return items.filter((item) => check(item.permission));
}
