/**
 * Readiness probe (workstream 2) — the session-bridge boot contract as an
 * endpoint. /api/health remains LIVENESS (DB reachability); this route is
 * what the k8s readinessProbe should target so a deployment missing its
 * cookie secret, identity-svc URL, or Clerk publishable configuration NEVER
 * takes auth traffic — the rollout stalls with the previous ReplicaSet still
 * serving, instead of the first user's login discovering the hole as a 500.
 *
 * 200 {ok:true} when the contract holds; 503 with the problem KEYS (variable
 * names and dependency states only — never a secret value) when it does not.
 * `sha` binds the verdict to the exact deployed commit, same as /api/health.
 */
import { NextResponse } from "next/server";
import { sessionBridgeReadiness } from "@/lib/auth/readiness";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gitSha = process.env.GIT_SHA || null;

export async function GET(): Promise<NextResponse> {
  const report = await sessionBridgeReadiness();
  if (report.warnings.length > 0) {
    console.warn(`[ready] warnings: ${report.warnings.join("; ")}`);
  }
  if (!report.ok) {
    console.error(`[ready] REFUSING READINESS: ${report.problems.join("; ")}`);
  }
  return NextResponse.json(
    {
      ok: report.ok,
      mode: report.mode,
      sha: gitSha,
      problems: report.problems,
      warnings: report.warnings,
      time: new Date().toISOString(),
    },
    { status: report.ok ? 200 : 503 },
  );
}
