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
 * JetStream requirement that is not bound refuses readiness. The transport's
 * reason is exposed as a stable code (`errorCode`); the broker's free-text
 * error stays in the server log (this endpoint is unauthenticated).
 * `sha` binds the verdict to the exact deployed commit, same as /api/health.
 */
import { NextResponse } from "next/server";
import { sessionBridgeReadiness } from "@/lib/auth/readiness";
import { durableTransportRequested, getTransportStatus, transportReadiness } from "@/server/events/transport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gitSha = process.env.GIT_SHA || null;

/** How long one probe waits for an in-flight transport boot before reporting (bounded; k8s timeoutSeconds is 1 s by default). */
const bootWaitMs = (): number => Math.max(0, Math.min(10_000, Number(process.env.READY_TRANSPORT_BOOT_WAIT_MS ?? 750)));

export async function GET(): Promise<NextResponse> {
  const report = await sessionBridgeReadiness();
  if (report.warnings.length > 0) {
    console.warn(`[ready] warnings: ${report.warnings.join("; ")}`);
  }
  // C10: the transport binds inside getDb(), which nothing calls before the
  // first DB-touching request — on a fresh pod this probe arrives first. Start
  // (or join) the eager boot so the bind is attempted without user traffic,
  // and wait a bounded time for it; the verdict below is then judged against
  // the DECLARED mode either way (an un-attempted JetStream requirement is a
  // 503, never "in_process_default").
  if (durableTransportRequested() && !getTransportStatus().attempted) {
    const { awaitEagerTransportBoot } = await import("@/server/events/eager-boot");
    await awaitEagerTransportBoot(bootWaitMs());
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
  if (transport.status.lastError && !transport.status.meetsContract) {
    // Server log only — never on the wire.
    console.error(`[ready] event transport ${transport.status.state} (${transport.status.errorCode ?? "unknown"}): ${transport.status.lastError}`);
  }
  return NextResponse.json(
    {
      ok,
      mode: report.mode,
      sha: gitSha,
      eventTransport: transport.status.state,
      eventTransportStatus: {
        attempted: transport.status.attempted,
        required: transport.status.required,
        active: transport.status.active,
        state: transport.status.state,
        meetsContract: transport.status.meetsContract,
        connected: transport.status.connected,
        boundSubjects: transport.status.boundSubjects,
        expectedSubjects: transport.status.expectedSubjects,
        errorCode: transport.status.errorCode,
      },
      problems,
      warnings,
      time: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
