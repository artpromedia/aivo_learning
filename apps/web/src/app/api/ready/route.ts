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
import { getTransportState, durableTransportRequested } from "@/server/events/transport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gitSha = process.env.GIT_SHA || null;

export async function GET(): Promise<NextResponse> {
  const report = await sessionBridgeReadiness();
  if (report.warnings.length > 0) {
    console.warn(`[ready] warnings: ${report.warnings.join("; ")}`);
  }
  // A10: a durable-transport downgrade is a real operational degradation, not a
  // silent default. Surface it honestly (a warning, not a hard 503 — accepted
  // writes stay on the persisted event log; only cross-worker fanout is lost).
  const eventTransport = getTransportState();
  const warnings = [...report.warnings];
  if (durableTransportRequested() && eventTransport === "durable_degraded") {
    warnings.push("event_transport_degraded: NATS_URL is set but the durable transport is not active (in-process fanout only)");
    console.warn(`[ready] ${warnings[warnings.length - 1]}`);
  }
  if (!report.ok) {
    console.error(`[ready] REFUSING READINESS: ${report.problems.join("; ")}`);
  }
  return NextResponse.json(
    {
      ok: report.ok,
      mode: report.mode,
      sha: gitSha,
      eventTransport,
      problems: report.problems,
      warnings,
      time: new Date().toISOString(),
    },
    { status: report.ok ? 200 : 503 },
  );
}
