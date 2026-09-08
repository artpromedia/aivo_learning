/**
 * Focus device agent core — the PURE half of FocusDeviceAgentProvider.
 * Builds sync requests and applies sync responses (entitlement, policy
 * envelope with checksum verification, active-session reconciliation and
 * command handling with cursor ack). Node-tested in
 * src/__tests__/focus-agent.test.ts; the React provider only wires I/O.
 *
 * Fail-safe rules:
 *  - a policy envelope whose checksum does not verify is REJECTED and the
 *    last-known-good policy keeps governing;
 *  - entitlement is stored as-received (server-authoritative); a resolver
 *    that stops granting while a session runs triggers a SAFE release;
 *  - command handling is idempotent — the cursor acks delivery, and every
 *    command action is a no-op when it no longer applies.
 */
import type {
  FocusDeviceCommand,
  FocusPolicyConfig,
  FocusSyncRequest,
  FocusSyncResponse,
  ProtectedSessionType,
} from "./contract.ts";
import { FOCUS_PROTOCOL_VERSION, type FocusCapabilityReport } from "./contract.ts";
import type { FocusCursorStore, FocusEntitlementStore, FocusPolicyStore } from "./stores.ts";

/**
 * The ONE adapter gate (Phase 14): a protected-session screen engages Focus
 * only when the synced policy protects that session type AND entitlement
 * grants (or a reconciliation-delayed grant is explicitly allowed by the
 * machine's own reduced-protection rules — the machine re-checks; this is
 * the cheap pre-flight that keeps unprotected screens at literal zero cost).
 */
export function shouldProtectSession(
  policy: FocusPolicyConfig | null,
  entitlement: { granted: boolean; reconciliationDelayed: boolean } | null,
  sessionType: ProtectedSessionType,
): boolean {
  if (!policy || !policy.enabled) return false;
  if (!policy.protectedSessionTypes.includes(sessionType)) return false;
  if (!entitlement) return false;
  if (entitlement.granted) return true;
  // Delayed reconciliation may proceed ONLY guard-only where the policy
  // explicitly allows reduced protection (never an enforcement claim).
  return entitlement.reconciliationDelayed && policy.reducedProtectionAllowed === "allow";
}

/** What a remote-release settlement actually achieved (machine outcome). */
export interface FocusRemoteReleaseOutcome {
  verified: boolean;
  evidence: "released" | "held" | "unknown";
}

export interface FocusSyncMachinePort {
  activeClientOperationId(): string | null;
  /** The server session id the machine currently carries (adopted ids). */
  activeServerSessionId(): string | null;
  adoptServerView(
    view: { serverSessionId: string; clientOperationId: string } | null,
  ): Promise<void>;
  /** Runs the settlement and reports the REAL platform outcome (null =
   *  nothing to settle). */
  adultRelease(kind: "remote"): Promise<FocusRemoteReleaseOutcome | null>;
  entitlementEnded(): Promise<void>;
  quarantine(): Promise<void>;
  isSessionActive(): boolean;
  /** Resume the open settlement (same clientOperationId), idempotent. */
  retrySettlement(): Promise<void>;
}

/**
 * The release-command rail (audit F05): ack = receipt, verify = the
 * independently observed platform evidence. Implementations attempt the
 * live call and DURABLY queue the op on failure (stable per-command ids),
 * so a restart or offline window resumes instead of losing the rail.
 */
export interface FocusReleaseRailPort {
  ack(releaseId: string): Promise<{ ok: boolean }>;
  verify(
    releaseId: string,
    evidence: { releaseVerified: boolean; releaseEvidence: "released" | "held" | "unknown"; detail?: string },
  ): Promise<{ ok: boolean }>;
}

export interface ApplySyncDeps {
  policyStore: FocusPolicyStore;
  entitlementStore: FocusEntitlementStore;
  cursorStore: FocusCursorStore;
  machine: FocusSyncMachinePort;
  release: FocusReleaseRailPort;
  now(): number;
  onEvent?(event: FocusAgentEvent): void;
}

export type FocusAgentEvent =
  | { kind: "policy_accepted"; version: number }
  | { kind: "policy_rejected"; reason: "malformed" | "checksum_mismatch" | "storage_failed" }
  | { kind: "entitlement_updated"; granted: boolean }
  | { kind: "command"; command: FocusDeviceCommand }
  | { kind: "policy_refresh_requested" }
  | { kind: "reverify_requested" };

export interface ApplySyncOutcome {
  policyAccepted: boolean | null;
  commandsHandled: number;
  entitlementGranted: boolean;
}

export function buildFocusSyncRequest(input: {
  capabilityReport: FocusCapabilityReport;
  activeClientOperationId: string | null;
  commandCursor: string | null;
  appliedPolicyVersion: number | null;
  appliedPolicyChecksum: string | null;
}): FocusSyncRequest {
  return {
    protocolVersion: FOCUS_PROTOCOL_VERSION,
    capabilityReport: input.capabilityReport,
    activeClientOperationId: input.activeClientOperationId,
    commandCursor: input.commandCursor,
    appliedPolicyVersion: input.appliedPolicyVersion,
    appliedPolicyChecksum: input.appliedPolicyChecksum,
  };
}

/**
 * Foreground active-session sync cadence (audit F05): sync IS the
 * release-delivery channel, so while a session is live and the app is
 * foreground it polls on a 15-second TARGET. The target is a design goal
 * for the healthy online case — observed delivery depends on network and
 * platform scheduling, and background delivery is never promised beyond
 * platform limits. Consecutive failures back off (30s, then 60s cap) with
 * ±20% jitter so a fleet never thunders in lockstep.
 */
export const FOCUS_ACTIVE_SYNC_TARGET_MS = 15_000;
export const FOCUS_ACTIVE_SYNC_MAX_MS = 60_000;

export function nextActiveSyncDelayMs(consecutiveFailures: number, rand: () => number = Math.random): number {
  const backoff = Math.min(
    FOCUS_ACTIVE_SYNC_TARGET_MS * 2 ** Math.min(Math.max(consecutiveFailures, 0), 2),
    FOCUS_ACTIVE_SYNC_MAX_MS,
  );
  const jitter = 0.9 + rand() * 0.2;
  return Math.round(backoff * jitter);
}

/** Whether a stored entitlement still grants right now (validUntil-aware). */
export function entitlementGrantsNow(
  resolution: { granted: boolean; validUntil: number | null } | null,
  nowMs: number,
): boolean {
  if (!resolution || !resolution.granted) return false;
  return resolution.validUntil === null || nowMs <= resolution.validUntil;
}

export async function applyFocusSyncResponse(
  res: FocusSyncResponse,
  deps: ApplySyncDeps,
): Promise<ApplySyncOutcome> {
  const now = deps.now();

  // 1. Entitlement (server-authoritative snapshot, persisted for offline).
  await deps.entitlementStore.save(res.entitlement, now);
  deps.onEvent?.({ kind: "entitlement_updated", granted: res.entitlement.granted });
  const grants = entitlementGrantsNow(res.entitlement, now);
  if (!grants && deps.machine.isSessionActive()) {
    // Entitlement ended mid-session → SAFE release, never a stranded child.
    await deps.machine.entitlementEnded();
  }

  // 2. Policy envelope — verify-then-adopt; mismatch keeps last-good.
  let policyAccepted: boolean | null = null;
  if (res.policy) {
    const outcome = await deps.policyStore.accept(res.policy, now);
    policyAccepted = outcome.accepted;
    if (outcome.accepted) {
      deps.onEvent?.({ kind: "policy_accepted", version: res.policy.version });
    } else {
      deps.onEvent?.({ kind: "policy_rejected", reason: outcome.reason });
    }
  }

  // 3. Active-session reconciliation (ids fill in; remote settles release).
  await deps.machine.adoptServerView(res.activeSession);

  // 3b. Server-known strands: the server still holds THIS device's operation
  // as settled-but-unverified. When it is the operation the machine carries,
  // resume the settlement — a device that came back reachable settles itself
  // instead of waiting for an adult to notice. (An operation the device no
  // longer carries has no local truth to finish with; the adult recovery
  // rails own that path.)
  const strands = res.awaitingRecovery ?? [];
  if (strands.length > 0) {
    const mine = deps.machine.activeClientOperationId();
    if (mine !== null && strands.some((row) => row.clientOperationId === mine)) {
      await deps.machine.retrySettlement();
    }
  }

  // 4. Commands (idempotent), then ack via the cursor.
  let commandsHandled = 0;
  for (const command of res.commands) {
    deps.onEvent?.({ kind: "command", command });
    switch (command.kind) {
      case "focus_release":
        await handleFocusReleaseCommand(command, deps);
        commandsHandled++;
        break;
      case "focus_policy_refresh":
        deps.onEvent?.({ kind: "policy_refresh_requested" });
        commandsHandled++;
        break;
      case "focus_reverify":
        deps.onEvent?.({ kind: "reverify_requested" });
        commandsHandled++;
        break;
      case "focus_quarantine":
        await deps.machine.quarantine();
        commandsHandled++;
        break;
    }
  }
  if (res.commandCursor !== null) await deps.cursorStore.set(res.commandCursor);

  return { policyAccepted, commandsHandled, entitlementGranted: res.entitlement.granted };
}

/**
 * ONE remote-release command, worked end to end (audit F05):
 *
 *   1. ACK receipt on the per-command endpoint — receipt is a fact of its
 *      own and never a release claim. (The cursor is delivery bookkeeping,
 *      not an acknowledgement; the server's rail waits for THIS call.)
 *   2. BIND to the target session: a command carrying a sessionId that is
 *      not the machine's current server session is STALE (redelivered for
 *      an earlier session) — it must never release the session that is
 *      running now. It is reported verify(false, stale_session_target) so
 *      the adult rail fails visibly instead of hanging; the server-side
 *      terminal convergence completes it when the old session's verified
 *      evidence already landed.
 *   3. SETTLE through the machine (duplicates collapse onto the in-flight
 *      settlement), then VERIFY with the independently observed platform
 *      evidence — verified:false stays false, never normalized.
 *
 * Redelivery is the retry: a command stays on the sync channel until the
 * ack lands, and every step here is idempotent.
 */
export async function handleFocusReleaseCommand(
  command: FocusDeviceCommand,
  deps: Pick<ApplySyncDeps, "machine" | "release">,
): Promise<void> {
  const targetSessionId =
    typeof command.payload.sessionId === "string" && command.payload.sessionId.length > 0
      ? command.payload.sessionId
      : null;
  const ack = await deps.release.ack(command.id);

  const mine = deps.machine.activeServerSessionId();
  if (targetSessionId !== null && targetSessionId !== mine) {
    if (ack.ok) {
      await deps.release.verify(command.id, {
        releaseVerified: false,
        releaseEvidence: "unknown",
        detail: "stale_session_target",
      });
    }
    return;
  }

  const outcome = deps.machine.isSessionActive()
    ? await deps.machine.adultRelease("remote")
    : null;
  if (!ack.ok) return; // ack is queued durably; redelivery re-runs this rail
  if (outcome) {
    await deps.release.verify(command.id, {
      releaseVerified: outcome.verified,
      releaseEvidence: outcome.evidence,
      ...(outcome.verified ? {} : { detail: "native_release_unverified" }),
    });
  } else {
    // Nothing to settle on this device (the session is already gone). The
    // verified terminal for the target — if one landed — completes the
    // command server-side; otherwise this honest gap fails the rail
    // visibly rather than leaving the adult watching a spinner.
    await deps.release.verify(command.id, {
      releaseVerified: false,
      releaseEvidence: "unknown",
      detail: "no_active_session",
    });
  }
}
