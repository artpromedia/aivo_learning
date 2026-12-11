import "server-only";
import { hasPermission, Permission } from "@aivo/security/permissions";
import { navForRole } from "@/lib/rbac/nav";
import { canManage, navManagePermission, type PlatformRole } from "@/lib/rbac/roles";
import { canAccessServiceCost } from "@/lib/platform-api/service-cost-access";
import { OPERATOR_MENU_ITEM, PALETTE_ACTIONS, type SerializableNavGroup, type SerializableNavItem } from "./platform-admin-nav";

// Reuse the existing console keys and their registered paths. Child links
// have their own gates and never inherit a parent's mutation authority.
export const WORKSPACES = {
  command: ["overview", "system-health", "status-page", "jobs", "notifications"],
  customers: ["tenants", "provision", "pilots", "leads", "learners", "support"],
  revenue: ["billing", "subscriptions", "seats", "coupons", "campaigns", "padwaitlist", "collaboration-limits"],
  learning: ["learning-evidence", "content", "content-sufficiency", "item-bank", "corrections", "curriculum-mappings", "curriculum-ops", "generation-health", "continuity"],
  models: ["tutor-ops", "model-readiness", "ai-governance", "intel-overview"],
  trust: ["security", "compliance", "privacy-requests", "privacy-jobs", "audit", "impersonation", "exports", "focus-ops"],
  platform: ["feature-flags", "platform-config", "emails", "integrations", "access"],
} as const;

export type WorkspaceId = keyof typeof WORKSPACES;
export type Workspace = SerializableNavGroup & { groupKey: WorkspaceId };
export type PlaneNavigation = {
  groups: Workspace[];
  children: Record<string, SerializableNavItem[]>;
  actions: { label: string; href: string }[];
  settings?: SerializableNavItem;
};

export function controlPlaneNavigation(
  role: PlatformRole,
  permissions: readonly string[],
  t: (key: string) => string,
): PlaneNavigation {
  const has = (key: Permission) => hasPermission(permissions, key);
  const allowed = new Map(navForRole(role, permissions).flatMap((g) => g.items.map((i) => [i.navKey, i.href] as const)));
  const children: PlaneNavigation["children"] = {};
  const entries = new Map<string, SerializableNavItem>();
  const child = (parent: string, navKey: string, href: string, labelKey: string) => {
    if (!allowed.has(parent)) return;
    (children[parent] ??= []).push({ navKey, href, label: t(labelKey) });
  };
  for (const [navKey, href] of allowed) {
    if (navKey.startsWith("intel-") && navKey !== "intel-overview") {
      child("intel-overview", navKey, href, "shell.nav.items." + navKey);
      continue;
    }
    const label = t(navKey === "intel-overview" ? "shell.nav.pills.intelligence" : "shell.nav.items." + navKey);
    entries.set(navKey, { navKey, label, href });
  }
  child("tenants", "deployments", "/platform/tenants/deployments", "schoolDeployments.title");
  child("leads", "district-launch", "/platform/leads/district-launch", "shell.nav.plane.launch");
  child("billing", "recovery", "/platform/billing/recovery", "shell.nav.plane.recovery");
  if (canAccessServiceCost(role)) child("billing", "service-cost", "/platform/billing/service-cost", "serviceCost.title");
  if (role === "super" && has(Permission.IntegrationsManage)) {
    child("integrations", "providers", "/platform/integrations/providers", "platformB.providerCatalog.title");
  }
  child("intel-overview", "adaptive-health", "/platform/intel/adaptive-health", "platformB.intelPages.adaptiveHealth.title");
  child("intel-overview", "capabilities", "/platform/intel/capabilities", "platformB.intelPages.capabilities.title");
  child("impersonation", "support-view-state", "/platform/impersonation/support-view-state", "platformB.supportViewState.title");
  // The DSAR processor and execution services only admit PLATFORM_ADMIN
  // among the nine families, even though Compliance also has other readers.
  if (role === "super" && allowed.has("compliance")) {
    entries.set("privacy-requests", { navKey: "privacy-requests", href: "/platform/privacy/requests", label: t("platformB.privacyRequests.title") });
    entries.set("privacy-jobs", { navKey: "privacy-jobs", href: "/platform/privacy/jobs", label: t("platformB.privacyJobs.title") });
  }
  const groups: Workspace[] = [];
  for (const groupKey of Object.keys(WORKSPACES) as WorkspaceId[]) {
    const items = WORKSPACES[groupKey].flatMap((key) => entries.get(key) ?? []);
    if (!items.length) continue;
    const label = t("shell.nav.plane." + groupKey);
    groups.push({ groupKey, label, pillLabel: label, items });
  }
  const settings = has(Permission.PlatformRead)
    ? { navKey: OPERATOR_MENU_ITEM.navKey, href: OPERATOR_MENU_ITEM.href, label: t("shell.nav.items.settings") }
    : undefined;
  const actions = PALETTE_ACTIONS.filter((a) => {
    if (a.navKey === "settings" ? !settings : !allowed.has(a.navKey)) return false;
    if (a.actionKey === "generateKey" && !has(Permission.SecurityWrite)) return false;
    if (a.actionKey === "inviteOperator" && !has(Permission.StaffProvision)) return false;
    const perm = navManagePermission(a.navKey);
    return !a.manage || (canManage(role, a.navKey) && !!perm && has(perm));
  }).map((a) => ({ label: t("shell.palette.actions." + a.actionKey), href: a.href }));
  return { groups, children, actions, settings };
}
