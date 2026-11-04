import { NextResponse } from "next/server";
import { DEPLOYMENT_MARKER, missingRequiredSecrets, productionPostureProblems } from "@/lib/env";

/**
 * Readiness endpoint (distinct from /api/health liveness). The readinessProbe
 * points here so a pod that is missing a required runtime secret never becomes
 * Ready — it stays out of the Service and takes no traffic — instead of booting
 * and then 500-ing every MFA/login request (the F-27 / 2026-07-18 admin outage).
 *
 * Liveness stays on the static /api/health so a missing-secret pod is NOT
 * restart-looped (a restart cannot conjure the secret); it simply never joins
 * the endpoints until the web-platform-admin-secrets ExternalSecret delivers
 * the full required set: COOKIE_SECRET, PLATFORM_SESSION_KEY,
 * JWT_PRIVATE_KEY, and INTERNAL_SERVICE_KEY (the shared internal secret the
 * BFF presents to identity-svc's platform MFA completion doors — red-team
 * rounds 3–4; without it every platform login dead-ends at the MFA step).
 * Response carries secret NAMES only, never values.
 */
export function GET() {
  const missing = missingRequiredSecrets();
  const posture = productionPostureProblems();
  if (posture.length > 0) {
    return NextResponse.json(
      {
        status: "unready",
        app: "platform-admin",
        marker: DEPLOYMENT_MARKER,
        reason: "production_posture",
        problems: posture,
        ...(missing.length > 0 ? { missingSecrets: missing } : {}),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  if (missing.length > 0) {
    return NextResponse.json(
      {
        status: "unready",
        app: "platform-admin",
        marker: DEPLOYMENT_MARKER,
        reason: "missing_required_secrets",
        missingSecrets: missing,
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  return NextResponse.json(
    { status: "ready", app: "platform-admin", marker: DEPLOYMENT_MARKER },
    { headers: { "cache-control": "no-store" } },
  );
}
