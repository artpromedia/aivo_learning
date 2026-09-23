/**
 * The explicit Free-plan answer, normalized so every caller branches on ONE
 * code (P05).
 *
 * Scheduled mobile E2E run 35815707186 (Android shard 3, job 107041748555):
 * both onboarding-school flows stopped on "Something changed while you were
 * working. Reload and try again." after "Continue with Free". billing-svc had
 * answered 409 `{ error: "Tenant has an active subscription…", plan, status }`,
 * the shared transport reported that as a bare `SVC_409`, and the plan
 * station's `SUBSCRIPTION_ACTIVE` branch — written for exactly this answer —
 * never ran, because only the web-only signup helper ever produced that code.
 *
 * billing-svc now types the verdict itself (`code: "SUBSCRIPTION_ACTIVE"`,
 * decided for the named learner). A service that predates that still sends
 * the bare shape; both normalize here, and the details keep what the server
 * said — the plan it named and WHOSE coverage it decided (`learnerId`, absent
 * on a tenant-level verdict) — so the client never claims more than that.
 */
import type { Result } from "@/lib/contracts/types";

export const SUBSCRIPTION_ACTIVE = "SUBSCRIPTION_ACTIVE" as const;

export interface SubscriptionActiveVerdict {
  /** The canonical plan id the server named, when it named one. */
  plan: string | null;
  status: string | null;
  source: string | null;
  /**
   * The learner the server decided coverage FOR. Null means the verdict was
   * about the tenant (legacy service) and says nothing about this child.
   */
  learnerId: string | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

/**
 * True for the typed verdict and for the bare legacy 409 of the same state.
 *
 * The legacy heuristic applies ONLY to an untyped body. A service that types
 * its answer has said what it means: billing-svc's 409 `SPONSORSHIP_ENDED`
 * (h4) says Free was NOT activated and the learner is NOT covered, and its
 * text must never be read as "already covered" — "no active subscription"
 * matches the same pattern.
 */
function isSubscriptionActiveError(error: NonNullable<Result<unknown>["error"]>): boolean {
  const d = (error.details ?? {}) as Record<string, unknown>;
  if (error.code === SUBSCRIPTION_ACTIVE || d.code === SUBSCRIPTION_ACTIVE) return true;
  return (
    error.code === "SVC_409" &&
    d.code === undefined &&
    typeof d.error === "string" &&
    /active subscription/i.test(d.error) &&
    typeof d.plan === "string"
  );
}

/** Rewrites an "already covered" refusal to the one typed code; anything else passes through. */
export function normalizeFreeActivation<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error || !isSubscriptionActiveError(res.error)) return res;
  const d = (res.error.details ?? {}) as Record<string, unknown>;
  const verdict: SubscriptionActiveVerdict = {
    plan: str(d.plan),
    status: str(d.status),
    source: str(d.source),
    learnerId: str(d.learnerId),
  };
  return {
    status: "error",
    error: { ...res.error, code: SUBSCRIPTION_ACTIVE, details: { ...d, ...verdict } },
  };
}

/** The verdict carried by a normalized error, or null for any other failure. */
export function subscriptionActiveVerdict(
  error: Result<unknown>["error"] | null | undefined,
): SubscriptionActiveVerdict | null {
  if (!error || error.code !== SUBSCRIPTION_ACTIVE) return null;
  const d = (error.details ?? {}) as Record<string, unknown>;
  return { plan: str(d.plan), status: str(d.status), source: str(d.source), learnerId: str(d.learnerId) };
}
