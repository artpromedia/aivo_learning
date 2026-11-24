/**
 * Notification row → exact native destination.
 *
 * comms-svc resolves and validates where a row points
 * (services/comms-svc/src/lib/notification-destination.ts) and ships it as
 * `notification.destination`. This module turns that server decision into a
 * RouteIntent through the SAME parity router deep links use, so a tapped
 * notification can only land on a declared, role-scoped screen carrying the
 * exact resource id — never a generic list, never a screen name guessed from
 * the row's kind or title, never the first learner in the roster.
 *
 * Fail-closed, like deep links: a row addressed to another role or with no
 * native destination resolves to the recovery surface instead of navigating
 * somewhere plausible. Landing on the destination is not authorization — the
 * destination screen's own read decides what the viewer may see.
 */
import { requestToken } from "./preparation/requestLink.ts";
import { parseDeepLink } from "./linking.ts";
import {
  resolveDeepRoute,
  type DeepRouteResolution,
  type RouteIntentSource,
} from "./routeParity.ts";
import type { NotificationDestination } from "@/lib/contracts/types";

export type NotificationRouting =
  /** Server says this row is informational (no link, unresolved, foreign, learner mismatch). */
  | { status: "informational"; reason: NonNullable<NotificationDestination["reason"]> | "none" }
  /** The destination metadata itself is unusable — treat as informational, but distinctly. */
  | { status: "malformed" }
  | { status: "assessment_request"; path: string }
  | DeepRouteResolution;

/**
 * @param role the SIGNED-IN role, not the role named in the link.
 */
export function resolveNotificationRouting(
  role: string,
  destination: NotificationDestination | null | undefined,
  source: RouteIntentSource = "internal_link",
): NotificationRouting {
  if (!destination || destination.v !== 1) return { status: "malformed" };
  if (destination.kind === "none" || !destination.path) {
    return { status: "informational", reason: destination.reason ?? "none" };
  }
  // Only a first-party in-app path may enter the router. The service already
  // rejects absolute/protocol-relative/`javascript:` links; this is the
  // client-side floor so a compromised or stale payload cannot bypass it.
  if (!destination.path.startsWith("/") || destination.path.startsWith("//")) {
    return { status: "malformed" };
  }
  if (destination.kind === "assessment_request") {
    return requestToken(destination.path) ? {status:"assessment_request", path:destination.path} : {status:"malformed"};
  }
  // Only a request-typed delivery may carry this private link.
  if (destination.path.startsWith("/assessment-request/")) return {status:"malformed"};
  const link = parseDeepLink(destination.path);
  if (!link || link.kind !== "path") return { status: "malformed" };
  const resolved = resolveDeepRoute(role, link.segments, {
    query: link.query,
    fragment: link.fragment,
    source,
  });
  if (!resolved) return { status: "malformed" };
  return resolved;
}
