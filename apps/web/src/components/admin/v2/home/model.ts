import type { CustomerAdminDashboardViewModel, KpiView } from "@/lib/admin-dashboard/types";
import messages from "./messages.json";

export type Dashboard = CustomerAdminDashboardViewModel;
export type Labels = typeof messages.en;

export function homeLabels(locale: string): Labels {
  const lang = locale.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(messages, lang) ? messages[lang as keyof typeof messages] : messages.en;
}

/** The server registry already gated reads. Never offer a fallback campus or
 * a district shortcut if the resolved school scope was denied. */
export function validHomeScope({ role, scope }: Pick<Dashboard, "role" | "scope">): boolean {
  if (scope.orgKind !== "district" || !scope.tenantId) return false;
  if (role === "district_admin") return scope.kind === "organization";
  if (!scope.schoolId) return false;
  return (
    (role === "school_admin" && scope.kind === "school") ||
    (role === "sped_lead" && scope.kind === "caseload")
  );
}

/** Only direct, verified counts. Never split a combined count or derive a
 * suppressed number from the total and the unsuppressed cell. */
export function directReviews(kpi?: Pick<KpiView, "id" | "state" | "reviewWindows">) {
  if (kpi?.id !== "iep-reviews" || !["ok", "empty", "partial", "stale"].includes(kpi.state)) {
    return null;
  }
  const windows = kpi.reviewWindows;
  if (
    !windows ||
    !Number.isSafeInteger(windows.due30) ||
    windows.due30 < 0 ||
    !Number.isSafeInteger(windows.overdue) ||
    windows.overdue < 0
  )
    return null;
  return windows;
}

export const learningLimitations = [
  ["Learners learning this period", "groupMismatch"],
  ["Skills learned independently", "skillsGap"],
  ["Learners not measured yet", "measurementGap"],
  ["Working level and enrolled grade", "levelGap"],
] as const;
