import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-truth probe for the onboarding baseline runner choice.
 *
 * The adaptive baseline (/onboarding/baseline-adaptive) hard-requires
 * assessment-svc (`/api/bff/assessment/...`); in the self-contained web-BFF
 * topology that service is unconfigured and the flow dead-ends. This probe
 * exposes the SAME server-side signal the BFF proxy uses for its
 * SERVICE_UNCONFIGURED envelope (`serviceBaseUrl("assessment")`), so the
 * onboarding flow can route to the legacy local baseline (/onboarding/baseline,
 * persisted via the web BFF) instead of try-and-fail UX. Leaks only a boolean
 * config bit — no learner data — so it needs no auth (parity with /api/health).
 */
export async function GET() {
  const adaptive = serviceBaseUrl("assessment") !== null;
  // The legacy 4-question quiz cannot measure ability (no subjects, no grade
  // placement) — it is a demo/dev topology tool, not a production fallback.
  // In a production build it is reachable only with the explicit
  // self-contained-topology opt-in (same switch as the PGlite database).
  const optIn = (process.env.AIVO_ALLOW_PGLITE ?? "").toLowerCase();
  const allowLegacy =
    process.env.NODE_ENV !== "production" || optIn === "1" || optIn === "true";
  return NextResponse.json({ status: "success", data: { adaptive, allowLegacy } });
}
