/**
 * The recipient notice page's budget for CANONICAL GUARDIAN-ROSTER READS
 * (h4, P08 review).
 *
 * WHY A BUDGET. P08 removed the per-pod roster cache (it let a revoked
 * guardian be authorized from process memory), so every guardian decision on
 * the notice page is now one request to family-svc — whose roster route is
 * key-gated and deliberately outside its per-IP limiter. The web side bounds
 * that load: per user and per tenant, shared across replicas through the
 * distributed limiter (server/core/ratelimit.ts).
 *
 * WHAT THE BUDGET MUST NOT DO. P08 checked the limiter BEFORE any authority
 * decision, for every caller. Two consequences, both on the page a guardian
 * or counselor lands on from a child-safety alert:
 *   - in production a Redis outage makes the shared limiter deny every
 *     request (fail closed — right for brute-force guards), so EVERY
 *     recipient got "can't be opened right now", including an assigned
 *     counselor whose authority needs no family-svc read at all, and a
 *     guardian whose authority family-svc could have decided;
 *   - a missing or broken REDIS_URL makes the limiter THROW, so the page was
 *     a server error instead of any answer.
 * A rate limiter is load shedding, not an authorization control: its outage
 * says nothing about who may read the notice, and the authority decision
 * itself stays canonical and fail-closed (authority.ts). So:
 *
 *   1. the budget is consulted ONLY right before a canonical roster read —
 *      never for a counselor (decided web-locally), a caller with no rows
 *      (decided before authority), or the self-contained topology (no
 *      network read). Those never depend on Redis;
 *   2. a HEALTHY shared limiter that says "over budget" is honoured: no
 *      roster read, the page shows its temporarily-unavailable state (no
 *      child or review detail) — the P08 behaviour;
 *   3. an UNAVAILABLE shared limiter (the store threw, or it answers every
 *      key — even one nobody has ever hit — with a denial, which is how
 *      ratelimit.ts reports a Redis error in production) degrades to a
 *      PER-REPLICA window with the same budgets. Abuse protection stays
 *      (a flood is still cut off, at budget × replicas instead of budget),
 *      and a recipient whose authority family-svc can decide is served.
 *
 * Nothing here decides who may see the notice; it only decides whether this
 * request may spend a roster read now.
 */
import {
  DEFAULT_LIMIT,
  DEFAULT_TENANT_LIMIT,
  DEFAULT_WINDOW_MS,
  checkRateLimitPolicy,
  hitRateLimit,
  peekSharedRateLimit,
  rateLimitKey,
  type RateLimitPolicy,
  type RateLimitResult,
} from "@/server/core/ratelimit";

export const NOTICE_VIEW_BUCKET = "safety:notice:view";

/**
 * A key nobody ever HITS (it is only peeked): a healthy store always reports
 * it within budget, so a denial for it can only mean the store itself is
 * failing closed.
 */
const LIMITER_PROBE_KEY = rateLimitKey({ scope: "ip", id: "safety-notice-limiter-probe", bucket: "safety:notice:probe" });

export type RosterReadAdmission =
  | { admitted: true; limiter: "shared" | "per_replica_fallback" }
  | { admitted: false; limiter: "shared" | "per_replica_fallback" };

function policiesFor(input: { userId: string; tenantId: string }): RateLimitPolicy[] {
  return [
    { scope: "user", id: input.userId, bucket: NOTICE_VIEW_BUCKET, limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    { scope: "tenant", id: input.tenantId, bucket: NOTICE_VIEW_BUCKET, limit: DEFAULT_TENANT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
  ];
}

/** Is the SHARED limiter unable to answer (as opposed to answering "over budget")? */
async function sharedLimiterUnavailable(): Promise<boolean> {
  try {
    return !(await peekSharedRateLimit(LIMITER_PROBE_KEY, 1)).ok;
  } catch {
    return true;
  }
}

let degradedLogged = false;

/**
 * May this notice load spend one canonical roster read now? See the header
 * for the fail modes. Never throws.
 */
export async function admitNoticeRosterRead(input: { userId: string; tenantId: string }): Promise<RosterReadAdmission> {
  const policies = policiesFor(input);
  let shared: RateLimitResult | null = null;
  try {
    shared = await checkRateLimitPolicy(policies);
  } catch {
    shared = null; // the store could not be resolved (REDIS_URL missing/broken)
  }
  if (shared?.ok) {
    degradedLogged = false; // a later outage is reported again
    return { admitted: true, limiter: "shared" };
  }
  if (shared && !(await sharedLimiterUnavailable())) return { admitted: false, limiter: "shared" };

  // The shared limiter is down: the same budgets, per replica.
  if (!degradedLogged) {
    degradedLogged = true;
    console.warn(
      "[safety-notice] shared rate limiter unavailable — notice roster reads are bounded per replica until it recovers",
    );
  }
  const local = policies.map((p) => hitRateLimit(`safety-notice-fallback:${rateLimitKey(p)}`, p.limit, p.windowMs));
  return { admitted: local.every((r) => r.ok), limiter: "per_replica_fallback" };
}
