import { NextResponse } from "next/server";
import { releaseIdentity } from "@/server/core/release-identity";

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
 *
 * `flags` (UX pack 2026-10-19, UX-0/Q01) adds the effective marketing flags
 * with their source and a digest of the enterprise flags, so a staging or
 * production check records the flags it ran against — see
 * server/core/release-identity.ts for what is and is not disclosed.
 */
export async function GET() {
  return NextResponse.json(releaseIdentity(), {
    headers: { "cache-control": "no-store, no-cache, must-revalidate" },
  });
}
