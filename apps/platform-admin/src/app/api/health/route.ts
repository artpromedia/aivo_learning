import { NextResponse } from "next/server";
import { DEPLOYMENT_MARKER, releaseSha } from "@/lib/env";

/**
 * Health endpoint. Returns the deployment marker so host-routing tests can prove
 * admin.aivolearning.com and district.aivolearning.com resolve to DIFFERENT
 * deployments (§19 host routing), and the build `sha` so release verification
 * can tie admin evidence to the exact build (UX pack 2026-10-19, Q01/Q17).
 * Exempt from the host allowlist and route isolation (cluster probes).
 */
export function GET() {
  const sha = releaseSha(process.env.GIT_SHA) ?? releaseSha(process.env.AGENT_BUILD_SHA);
  return NextResponse.json(
    { status: "ok", app: "platform-admin", marker: DEPLOYMENT_MARKER, sha },
    { headers: { "cache-control": "no-store" } },
  );
}
