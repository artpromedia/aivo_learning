import { NextResponse } from "next/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { serviceBaseUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-truth probe for the onboarding baseline runner choice.
 *
 * The adaptive baseline (/onboarding/baseline-adaptive) is offered only when
 * BOTH server-side signals hold:
 *   1. the `adaptiveBaselineV2` enterprise flag is on
 *      (AIVO_FEATURE_ADAPTIVE_BASELINE_V2 — set "true" by the production
 *      enterprise configmap, manifest default off), AND
 *   2. assessment-svc is configured (`serviceBaseUrl("assessment")`, i.e.
 *      ASSESSMENT_SVC_URL) — the flow hard-requires it via
 *      `/api/bff/assessment/...` and dead-ends in the self-contained web-BFF
 *      topology without it. This is the SAME signal the BFF proxy uses for
 *      its SERVICE_UNCONFIGURED envelope.
 * When either signal is missing the onboarding flow routes to the legacy
 * local baseline (/onboarding/baseline, persisted via the web BFF) instead
 * of try-and-fail UX. Leaks only boolean config bits — no learner data — so
 * it needs no auth (parity with /api/health).
 */
export async function GET() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  const adaptive = flags.adaptiveBaselineV2 && serviceBaseUrl("assessment") !== null;
  // The legacy 4-question quiz cannot measure ability (no subjects, no grade
  // placement) — it is a demo/dev topology tool, not a production fallback.
  // In a production build it is reachable only with the explicit
  // self-contained-topology opt-in (same switch as the PGlite database).
  const optIn = (process.env.AIVO_ALLOW_PGLITE ?? "").toLowerCase();
  const allowLegacy =
    process.env.NODE_ENV !== "production" || optIn === "1" || optIn === "true";
  return NextResponse.json({ status: "success", data: { adaptive, allowLegacy } });
}
