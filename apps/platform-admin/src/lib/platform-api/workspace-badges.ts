import "server-only";
import { platformBadgeResponseFor, type PlatformBadgeResponse } from "@aivo/admin-contracts";
import { Permission } from "@aivo/security/permissions";
import type { PlatformSessionView } from "@/lib/auth/console";
import { currentNoticeScope, noticeSources } from "./scoped-notifications";
import { svcJsonMeta } from "./server";

const destinations = {
  notificationsUnread: "notifications",
  securityOpen: "security",
  jobsFailed: "jobs",
  supportEscalated: "support",
};
export type NavigationCounts = Partial<Record<string, { count: string; label: string }>>;

/** One server read per shell. Only verified exact figures become client props. */
export async function navigationCounts(
  view: PlatformSessionView,
  locale: string,
  t: (key: string) => string,
): Promise<NavigationCounts> {
  const scope = await currentNoticeScope(view);
  if (!scope) return {};
  const allowed: (keyof PlatformBadgeResponse)[] = [];
  const notices = noticeSources(scope);
  if (notices.length) allowed.push("notificationsUnread");
  if (notices.includes("incidents")) allowed.push("securityOpen");
  if (!scope.tenant && scope.can("jobs", Permission.JobsRead)) allowed.push("jobsFailed");
  if (scope.can("support", Permission.SupportRead)) allowed.push("supportEscalated");
  if (!allowed.length) return {};
  const response = await svcJsonMeta("admin", "/api/admin-svc/platform/workspace-badges").catch(() => null);
  if (!response?.ok) return {};
  const parsed = platformBadgeResponseFor(allowed).safeParse(response.body);
  if (!parsed.success) return {};
  const labels: NavigationCounts = {};
  const format = new Intl.NumberFormat(locale);
  for (const key of allowed) {
    const item = parsed.data[key];
    if (item?.state !== "ok" && item?.state !== "empty") continue;
    if (item.data === null) continue;
    labels[destinations[key]] = {
      count: format.format(item.data.count),
      label: t("shell.workspaceBadges." + key),
    };
  }
  return labels;
}
