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

export interface FocusSyncMachinePort {
  activeClientOperationId(): string | null;
  adoptServerView(
    view: { serverSessionId: string; clientOperationId: string } | null,
  ): Promise<void>;
  adultRelease(kind: "remote"): Promise<void>;
  entitlementEnded(): Promise<void>;
  quarantine(): Promise<void>;
  isSessionActive(): boolean;
  /** Resume the open settlement (same clientOperationId), idempotent. */
  retrySettlement(): Promise<void>;
}

export interface ApplySyncDeps {
  policyStore: FocusPolicyStore;
  entitlementStore: FocusEntitlementStore;
  cursorStore: FocusCursorStore;
  machine: FocusSyncMachinePort;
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
        if (deps.machine.isSessionActive()) await deps.machine.adultRelease("remote");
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
