import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Privacy-safe RELEASE-IDENTITY marker (M01).
 *
 * Returns the exact commit the SERVED build was produced from
 * (apps/web/Dockerfile runner: ARG GIT_COMMIT → ENV GIT_SHA), so a post-publish
 * gate (scripts/ci/verify-release-identity.sh) can confirm the live site is the
 * intended release by its build IDENTITY — never by scraping page appearance.
 * `null` outside image builds (local dev); consumers treat null as "identity
 * unknown", never a match. No PII, unauthenticated (same posture as /health).
 */
const gitSha = process.env.GIT_SHA || null;
const builtAt = process.env.BUILD_TIME || null;

export async function GET() {
  return NextResponse.json(
    { sha: gitSha, builtAt, time: new Date().toISOString() },
    { headers: { "cache-control": "no-store, no-cache, must-revalidate" } },
  );
}
