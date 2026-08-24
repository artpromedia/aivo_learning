/**
 * GET /api/__test__/status — staging-only fixture-route diagnostics for the
 * WEB surface (mobile E2E final delta). Registered semantics mirror the four
 * services' probes exactly (each service's src/routes/test-helpers.ts):
 *
 *   - gate off (WEB_TEST_MODE unset or production) → 404 (indistinguishable);
 *   - token unset or header mismatch               → 401 {error:"fixture-auth"};
 *   - otherwise → 200 {ok, service:"web", testMode, fixtureAuth, sha}.
 *
 * Deliberate, narrow exception to 404-indistinguishability: this probe lets
 * CI tell "test mode off" from "token mismatch" from "available" and unlocks
 * NO mutating route — learner-readiness/pro-entitlement below keep the strict
 * 404-on-mismatch guard.
 */
import { NextResponse } from "next/server";
import { webTestModeEnabled, fixtureAuthOk } from "@/server/core/fixture-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!webTestModeEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!process.env.FIXTURE_AUTH_TOKEN || !fixtureAuthOk(req.headers.get("x-fixture-auth"))) {
    return NextResponse.json({ error: "fixture-auth" }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    service: "web",
    testMode: true,
    fixtureAuth: "ok",
    sha: process.env.GIT_SHA || process.env.GIT_COMMIT || null,
  });
}
