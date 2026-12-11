import "server-only";
import { platformNotificationFeedFor, type PlatformNotificationQuery } from "@aivo/admin-contracts";
import { hasPermission, Permission } from "@aivo/security/permissions";
import type { PlatformSessionView } from "@/lib/auth/console";
import { readPlatformSession } from "@/lib/auth/session";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { canSee, platformRoleFromWire } from "@/lib/rbac/roles";
import { svcJsonMeta } from "./server";

export async function currentNoticeScope(view: PlatformSessionView) {
  if (
    !controlPlaneEnabled() ||
    !view.mfaVerified ||
    platformRoleFromWire(view.wireRole) !== view.role ||
    !hasPermission(view.permissions, Permission.PlatformRead)
  )
    return null;
  const session = await readPlatformSession();
  if (
    !session ||
    !session.mfa ||
    session.impersonator ||
    session.impSessionId ||
    session.role !== view.wireRole ||
    session.userId !== view.operatorId
  )
    return null;
  return {
    tenant: session.tenantId ?? null,
    can: (key: string, permission: Permission) =>
      canSee(view.role, key) && hasPermission(view.permissions, permission),
  };
}

export function noticeSources(scope: NonNullable<Awaited<ReturnType<typeof currentNoticeScope>>>) {
  const keys: ("incidents" | "audit")[] = [];
  if (!scope.tenant && scope.can("security", Permission.SecurityRead)) keys.push("incidents");
  if (!scope.tenant && scope.can("audit", Permission.AuditRead)) keys.push("audit");
  return keys;
}

export function noticeQueryString(query: PlatformNotificationQuery) {
  const params = new URLSearchParams({ filter: query.filter, limit: String(query.limit) });
  if (query.tone) params.set("tone", query.tone);
  if (query.cursor) params.set("cursor", query.cursor);
  return params.toString();
}

export async function scopedNotifications(view: PlatformSessionView, query: PlatformNotificationQuery) {
  const scope = await currentNoticeScope(view);
  const allowed = scope ? noticeSources(scope) : [];
  if (!allowed.length) return { state: "permission_limited" } as const;
  const result = await svcJsonMeta(
    "admin",
    "/api/admin-svc/platform/notifications?" + noticeQueryString(query),
  ).catch(() => null);
  if (!result) return { state: "unavailable" } as const;
  if (!result.ok) {
    if (result.reason === "forbidden" || result.reason === "no_session" || result.status === 401)
      return { state: "permission_limited" } as const;
    if (result.reason === "unconfigured" || result.status === 404)
      return { state: "not_configured" } as const;
    return { state: "unavailable" } as const;
  }
  const parsed = platformNotificationFeedFor(query, allowed).safeParse(result.body);
  if (!parsed.success) return { state: "unavailable" } as const;
  if (!parsed.data.incidents && !parsed.data.audit) return { state: "permission_limited" } as const;
  return { state: "ok", feed: parsed.data } as const;
}
