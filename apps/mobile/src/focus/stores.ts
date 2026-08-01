/**
 * Focus agent durable state — small JSON envelopes over an injected
 * KeyValueStore (SecureStore on device via @mobile/lib/secureStorage's
 * adapter; an in-memory store in node tests).
 *
 * SecureStore caps values at ~2KB, so every envelope here is size-guarded:
 * the session store trims the free-form authorizationSnapshot before ever
 * exceeding the cap, and refuses (returning false) rather than persisting
 * a truncated/corrupt record.
 *
 * The KeyValueStore interface + JSON helpers are declared locally (not
 * imported from @/lib/offline/storage) so this file loads under plain
 * `node --experimental-strip-types` with no Metro aliases — the same
 * reason lessonLockController.ts owns its own types. The shape is
 * structurally identical, so the device passes the same secureKeyValueStore
 * instance to both stacks.
 */
import {
  type EffectiveFocusPolicy,
  type FocusEntitlementResolution,
  type PersistedFocusSession,
} from "./contract.ts";
import { policyEnvelopeFresh, verifyPolicyEnvelope } from "./checksum.ts";

export interface FocusKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const FOCUS_POLICY_KEY = "@aivo/focus-policy";
export const FOCUS_SESSION_KEY = "@aivo/focus-session";
export const FOCUS_CURSOR_KEY = "@aivo/focus-cursor";
export const FOCUS_ENTITLEMENT_KEY = "@aivo/focus-entitlement";
export const FOCUS_OUTBOX_KEY = "@aivo/focus-outbox";
export const FOCUS_DLQ_KEY = "@aivo/focus-dlq";

/** SecureStore's practical per-value ceiling, minus headroom. */
const MAX_VALUE_BYTES = 1900;

async function readParsed<T>(store: FocusKeyValueStore, key: string): Promise<T | null> {
  try {
    const raw = await store.getItem(key);
    if (raw == null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null; // corrupt/unavailable state degrades, never crashes
  }
}

async function writeValue(store: FocusKeyValueStore, key: string, value: unknown): Promise<boolean> {
  try {
    await store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Policy store (last-known-good, checksum-verified)                    */
/* ------------------------------------------------------------------ */

export interface StoredFocusPolicy {
  envelope: EffectiveFocusPolicy;
  /** Epoch ms when this envelope was accepted (verified) on-device. */
  acceptedAt: number;
}

export type PolicyAcceptOutcome =
  | { accepted: true }
  | { accepted: false; reason: "malformed" | "checksum_mismatch" | "storage_failed" };

export interface FocusPolicyStore {
  /** The last-known-good envelope, or null when none was ever accepted. */
  load(): Promise<StoredFocusPolicy | null>;
  /**
   * Verify + adopt a synced envelope. A checksum mismatch REJECTS the
   * envelope and keeps the last-known-good governing — a tampered or
   * corrupted policy must never be enforced.
   */
  accept(envelope: EffectiveFocusPolicy, nowMs: number): Promise<PolicyAcceptOutcome>;
  clear(): Promise<void>;
}

export function createFocusPolicyStore(
  store: FocusKeyValueStore,
  key: string = FOCUS_POLICY_KEY,
): FocusPolicyStore {
  return {
    async load() {
      const stored = await readParsed<StoredFocusPolicy>(store, key);
      if (!stored || !stored.envelope) return null;
      // Integrity re-check on every read: a value corrupted at rest is as
      // untrustworthy as one corrupted in flight.
      if (!verifyPolicyEnvelope(stored.envelope).ok) return null;
      return stored;
    },
    async accept(envelope, nowMs) {
      const verdict = verifyPolicyEnvelope(envelope);
      if (!verdict.ok) return { accepted: false, reason: verdict.reason };
      const ok = await writeValue(store, key, {
        envelope,
        acceptedAt: nowMs,
      } satisfies StoredFocusPolicy);
      if (!ok) return { accepted: false, reason: "storage_failed" };
      return { accepted: true };
    },
    async clear() {
      try {
        await store.removeItem(key);
      } catch {
        /* nothing to clear */
      }
    },
  };
}

/**
 * Effective-policy read used by readiness: fresh = within the envelope's
 * validUntil AND within the offline lifetime the policy itself grants past
 * acceptance. Past that, the policy is honestly stale (a readiness stop
 * state) — protection never engages from a policy nobody stands behind.
 */
export function evaluatePolicyFreshness(
  stored: StoredFocusPolicy,
  nowMs: number,
): { fresh: boolean } {
  if (policyEnvelopeFresh(stored.envelope, nowMs)) return { fresh: true };
  const lifetimeMs = stored.envelope.config.offlinePolicyLifetimeHours * 60 * 60 * 1000;
  return { fresh: nowMs <= stored.acceptedAt + lifetimeMs };
}

/* ------------------------------------------------------------------ */
/* Session store (PersistedFocusSession across process death)           */
/* ------------------------------------------------------------------ */

export interface FocusSessionStore {
  load(): Promise<PersistedFocusSession | null>;
  /** Persist (or clear with null). Returns false when storage refused. */
  save(session: PersistedFocusSession | null): Promise<boolean>;
}

/** Fit a session record under the SecureStore cap, trimming the free-form
 *  snapshot first — the identity/idempotency fields are never dropped. */
export function fitSessionRecord(session: PersistedFocusSession): PersistedFocusSession {
  let candidate = session;
  if (JSON.stringify(candidate).length > MAX_VALUE_BYTES) {
    candidate = { ...session, authorizationSnapshot: {} };
  }
  return candidate;
}

export function createFocusSessionStore(
  store: FocusKeyValueStore,
  key: string = FOCUS_SESSION_KEY,
): FocusSessionStore {
  return {
    async load() {
      const session = await readParsed<PersistedFocusSession>(store, key);
      if (!session || typeof session.clientOperationId !== "string" || !session.state) return null;
      return session;
    },
    async save(session) {
      if (session === null) {
        try {
          await store.removeItem(key);
          return true;
        } catch {
          return false;
        }
      }
      return writeValue(store, key, fitSessionRecord(session));
    },
  };
}

/* ------------------------------------------------------------------ */
/* Command cursor + entitlement snapshots                               */
/* ------------------------------------------------------------------ */

export interface FocusCursorStore {
  get(): Promise<string | null>;
  set(cursor: string | null): Promise<void>;
}

export function createFocusCursorStore(
  store: FocusKeyValueStore,
  key: string = FOCUS_CURSOR_KEY,
): FocusCursorStore {
  return {
    async get() {
      try {
        return await store.getItem(key);
      } catch {
        return null;
      }
    },
    async set(cursor) {
      try {
        if (cursor === null) await store.removeItem(key);
        else await store.setItem(key, cursor);
      } catch {
        /* cursor loss is safe: commands re-deliver and handling is idempotent */
      }
    },
  };
}

export interface StoredFocusEntitlement {
  resolution: FocusEntitlementResolution;
  syncedAt: number;
}

export interface FocusEntitlementStore {
  load(): Promise<StoredFocusEntitlement | null>;
  save(resolution: FocusEntitlementResolution, nowMs: number): Promise<void>;
  clear(): Promise<void>;
}

export function createFocusEntitlementStore(
  store: FocusKeyValueStore,
  key: string = FOCUS_ENTITLEMENT_KEY,
): FocusEntitlementStore {
  return {
    async load() {
      const stored = await readParsed<StoredFocusEntitlement>(store, key);
      if (!stored || !stored.resolution || typeof stored.resolution.granted !== "boolean") {
        return null;
      }
      return stored;
    },
    async save(resolution, nowMs) {
      await writeValue(store, key, { resolution, syncedAt: nowMs } satisfies StoredFocusEntitlement);
    },
    async clear() {
      try {
        await store.removeItem(key);
      } catch {
        /* nothing to clear */
      }
    },
  };
}
