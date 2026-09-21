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
 * C10: the declared event-transport mode is part of the contract — an explicit
 * JetStream requirement that is not bound refuses readiness.
 * `sha` binds the verdict to the exact deployed commit, same as /api/health.
 */
import { NextResponse } from "next/server";
import { sessionBridgeReadiness } from "@/lib/auth/readiness";
import { transportReadiness } from "@/server/events/transport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gitSha = process.env.GIT_SHA || null;

export async function GET(): Promise<NextResponse> {
  const report = await sessionBridgeReadiness();
  if (report.warnings.length > 0) {
    console.warn(`[ready] warnings: ${report.warnings.join("; ")}`);
  }
  // A10/C10: the event transport is judged against its DECLARED contract.
  // NATS_JETSTREAM=on is an explicit requirement: workloads that depend on
  // durable delivery must not be promoted onto a Core-NATS or in-process
  // fallback, so a non-active JetStream is a PROBLEM (503), not a warning. A
  // plain NATS_URL request that degraded stays a warning (accepted writes are
  // on the persisted event log; only cross-worker fanout is lost).
  const transport = transportReadiness();
  const warnings = [...report.warnings, ...transport.warnings];
  const problems = [...report.problems, ...transport.problems];
  for (const w of transport.warnings) console.warn(`[ready] ${w}`);
  const ok = report.ok && transport.problems.length === 0;
  if (!ok) {
    console.error(`[ready] REFUSING READINESS: ${problems.join("; ")}`);
  }
  return NextResponse.json(
    {
      ok,
      mode: report.mode,
      sha: gitSha,
      eventTransport: transport.status.state,
      eventTransportStatus: {
        required: transport.status.required,
        active: transport.status.active,
        state: transport.status.state,
        meetsContract: transport.status.meetsContract,
        connected: transport.status.connected,
        boundSubjects: transport.status.boundSubjects,
        expectedSubjects: transport.status.expectedSubjects,
        lastError: transport.status.lastError,
      },
      problems,
      warnings,
      time: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
