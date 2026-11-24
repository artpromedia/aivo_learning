// =============================================================================
// notification-destination.ts — the authoritative destination of an in-app
// notification row (design handoff 01, gap C2).
// -----------------------------------------------------------------------------
// `parent_in_app_notifications` has always stored where an update points
// (`link`, plus `learner_id` / `category` / `template`), but every read route
// handed clients a bare string that both apps then ignored: web hardcoded
// kind "message", Android navigated to a generic screen name with the resource
// id dropped. This module turns the stored link into a VALIDATED, VERSIONED
// destination so a client never has to parse a link, guess a kind from a
// title, or fall back to "the first learner in the roster".
//
// Two invariants the shape exists to hold:
//   1. Possession of a notification grants nothing. `destination` only says
//      WHERE to go; the destination's own read authorizes at read time.
//   2. An unrecognized, foreign or missing link is an HONEST informational
//      row (kind "none" + a reason) — never a guess, never a crash.
// =============================================================================

export type NotificationDestinationKind =
  | "thread"
  | "recommendation"
  | "session"
  | "iep"
  | "report"
  | "billing"
  | "team"
  | "learner"
  | "assessment_request"
  | "none";

export type NotificationDestinationReason =
  | "no_link"
  | "unresolved"
  | "foreign"
  | "learner_mismatch";

export interface NotificationDestination {
  /** Contract version. Clients MUST ignore a destination whose v they don't know. */
  v: 1;
  kind: NotificationDestinationKind;
  /** Canonical first-party RELATIVE path (evt= marker stripped); null when kind = none. */
  path: string | null;
  /** The row's learner_id verbatim — never inferred from a roster. */
  learnerId: string | null;
  /** Entity id captured from the canonical pattern (threadId, sessionId, …). */
  resourceId: string | null;
  /** Only set when kind = none: why nothing is navigable. */
  reason?: NotificationDestinationReason;
}

export interface NotificationRowLike {
  link?: string | null;
  learnerId?: string | null;
  learner_id?: string | null;
}

/**
 * Canonical pattern allowlist — the same routes apps/mobile/src/routeParity.ts
 * mirrors. Segments in [brackets] capture; `kind` and the captured
 * `resourceId` are decided HERE, never by the client.
 */
const PATTERNS: {
  pattern: string;
  kind: Exclude<NotificationDestinationKind, "none">;
  resourceParam?: string;
  /** Fragments this pattern recognizes; a fragment not listed keeps the kind. */
  recommendationFragments?: readonly string[];
}[] = [
  { pattern: "parent/messages/[threadId]", kind: "thread", resourceParam: "threadId" },
  { pattern: "parent/messages", kind: "thread", resourceParam: "thread" },
  {
    pattern: "parent/learners/[learnerId]/sessions/[sessionId]",
    kind: "session",
    resourceParam: "sessionId",
  },
  { pattern: "parent/learners/[learnerId]/sessions", kind: "session" },
  { pattern: "parent/learners/[learnerId]/readiness", kind: "learner" },
  { pattern: "parent/learners/[learnerId]/iep", kind: "iep" },
  { pattern: "parent/learners/[learnerId]/digest", kind: "report" },
  { pattern: "parent/learners/[learnerId]/team", kind: "team" },
  { pattern: "parent/learners/[learnerId]/brain", kind: "recommendation" },
  {
    pattern: "parent/learners/[learnerId]",
    kind: "learner",
    recommendationFragments: ["recommendations"],
  },
  { pattern: "parent/reports", kind: "report" },
  { pattern: "parent/billing", kind: "billing" },
  { pattern: "parent/team", kind: "team" },
];

function none(reason: NotificationDestinationReason, learnerId: string | null): NotificationDestination {
  return { v: 1, kind: "none", path: null, learnerId, resourceId: null, reason };
}

/** Mirror of routeParity.normalizeSegments: old link dialects still resolve. */
function normalizeSegments(segments: string[]): string[] {
  const out = segments[0]?.toLowerCase() === "dashboard" ? segments.slice(1) : segments;
  return out.map((seg, i) => {
    if (seg !== "learner") return seg;
    const leadingRole = out[0]?.toLowerCase();
    return i === 1 && leadingRole !== undefined && leadingRole !== "learner" ? "learners" : seg;
  });
}

function matchPattern(pattern: string, segments: string[]): Record<string, string> | null {
  const parts = pattern.split("/");
  if (parts.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith("[") && part.endsWith("]")) {
      if (segments[i].length === 0) return null;
      params[part.slice(1, -1)] = decodeSegment(segments[i]);
    } else if (part !== segments[i]) {
      return null;
    }
  }
  return params;
}

function decodeSegment(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

/**
 * A link is first-party only when it is a single-slash-rooted relative path.
 * Absolute URLs, protocol-relative "//host", javascript:/data: payloads,
 * backslash smuggling ("/\\evil.com") and control characters are foreign.
 */
function isFirstPartyPath(link: string): boolean {
  if (!link.startsWith("/")) return false;
  if (link.startsWith("//")) return false;
  if (link.includes("\\")) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(link)) return false;
  if (/^\/+\s*[a-z][a-z0-9+.-]*:/i.test(link)) return false;
  return true;
}

/**
 * Resolve the stored link into the destination contract.
 *
 * `learnerId` in the returned object is always the ROW's learner id: the path
 * may name a learner too, and when the two disagree we trust neither (a row
 * addressed to learner A must never open learner B's surface).
 */
export function resolveNotificationDestination(row: NotificationRowLike): NotificationDestination {
  const learnerId = (row.learnerId ?? row.learner_id ?? null) as string | null;
  const rawLink = typeof row.link === "string" ? row.link.trim() : "";
  if (rawLink.length === 0) return none("no_link", learnerId);
  if (!isFirstPartyPath(rawLink)) return none("foreign", learnerId);

  const hashAt = rawLink.indexOf("#");
  const fragment = hashAt === -1 ? "" : rawLink.slice(hashAt + 1);
  const beforeHash = hashAt === -1 ? rawLink : rawLink.slice(0, hashAt);
  const qAt = beforeHash.indexOf("?");
  const pathname = qAt === -1 ? beforeHash : beforeHash.slice(0, qAt);
  const rawQuery = qAt === -1 ? "" : beforeHash.slice(qAt + 1);

  // The evt= dedupe marker is bookkeeping for insertParentInAppNotificationOnce,
  // not part of the destination; every other param (?run=, ?thread=) is kept.
  const query = new Map<string, string>();
  const keptQuery: string[] = [];
  for (const pair of rawQuery.split("&")) {
    if (pair.length === 0) continue;
    const eq = pair.indexOf("=");
    const key = decodeSegment(eq === -1 ? pair : pair.slice(0, eq));
    const value = eq === -1 ? "" : decodeSegment(pair.slice(eq + 1));
    if (key === "evt") continue;
    query.set(key, value);
    keptQuery.push(pair);
  }

  // Only server-minted, single-use request paths belong to the assessment intake.
  // Token ownership and current child access are verified again when the recipient opens it.
  if (/^\/assessment-request\/[A-Za-z0-9_-]{43}$/.test(pathname) && !fragment && keptQuery.length === 0) {
    return { v: 1, kind: "assessment_request", path: pathname, learnerId: null, resourceId: null };
  }

  // Only the two coordinator sources and a learner's own account path are emitted by the
  // readiness consumer. An invalid scope or extra query parameter is never forwarded.
  const preparation = /^\/discovery-preparation\/([A-Za-z0-9-]+)$/.exec(pathname);
  if (preparation && !fragment && keptQuery.length === 1 && /^source=(family|district)$/.test(keptQuery[0]!)) {
    if (learnerId && preparation[1] !== learnerId) return none("learner_mismatch",learnerId);
    return { v: 1, kind: "learner", path: pathname+"?"+keptQuery[0], learnerId, resourceId: null };
  }
  if (pathname === "/learner/baseline" && !fragment && keptQuery.length === 0) {
    return { v: 1, kind: "learner", path: pathname, learnerId, resourceId: null };
  }

  const segments = normalizeSegments(
    pathname.split("/").filter((s) => s.length > 0),
  );
  if (segments.length === 0) return none("unresolved", learnerId);

  for (const entry of PATTERNS) {
    const params = matchPattern(entry.pattern, segments);
    if (!params) continue;

    // The path names a learner AND the row is addressed to a different one:
    // the metadata contradicts itself, so nothing is navigable.
    if (params.learnerId && learnerId && params.learnerId !== learnerId) {
      return none("learner_mismatch", learnerId);
    }

    let kind: Exclude<NotificationDestinationKind, "none"> = entry.kind;
    if (entry.recommendationFragments?.includes(fragment)) kind = "recommendation";

    let resourceId: string | null = null;
    if (entry.resourceParam) {
      resourceId = params[entry.resourceParam] ?? query.get(entry.resourceParam) ?? null;
    }
    // A thread route with no thread named is the inbox, not a thread.
    if (entry.kind === "thread" && entry.resourceParam === "thread" && !resourceId) {
      return none("unresolved", learnerId);
    }

    const path =
      `/${segments.join("/")}` +
      (keptQuery.length > 0 ? `?${keptQuery.join("&")}` : "") +
      (fragment.length > 0 ? `#${fragment}` : "");
    return { v: 1, kind, path, learnerId, resourceId };
  }

  return none("unresolved", learnerId);
}
