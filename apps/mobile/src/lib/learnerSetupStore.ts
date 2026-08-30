/**
 * Device layers of My Learning Setup on native (design handoff D4).
 *
 * The web surface keeps two small records in localStorage: the session-only
 * "just for today" choices and the coalesced offline patch of preference
 * writes that could not reach assessment-svc. On native the same records live
 * in SecureStore (the storage primitive the app already bundles; both records
 * are tiny JSON envelopes, far under the ~2KB per-value cap).
 *
 * EVERYTHING SEMANTIC IS IMPORTED, NOT REIMPLEMENTED: the record shapes, the
 * sanitizers, the one-learner-one-record rule and the local-day reset all come
 * from the shared web modules (sessionPrefs.ts / prefsOutbox.ts), so the two
 * platforms cannot drift on what a session choice or a pending patch MEANS.
 * This file swaps only the storage transport, exactly as those modules'
 * notes describe for a native host.
 *
 * Every read and write is guarded: a throwing store degrades to "no record",
 * never to a broken screen. A record that fails validation (other learner,
 * other day, other schema) reads as empty, and the day-boundary reset deletes
 * the stale record so "resets tonight" stays true on this platform too.
 */
import { secureKeyValueStore } from "./secureStorage";
import {
  SESSION_PREFS_KEY,
  SESSION_PREFS_SCHEMA_VERSION,
  isSessionPrefsRecord,
  localDay,
  sanitizeSessionPrefs,
  type SessionPrefs,
  type SessionPrefsRecord,
} from "@/components/learner/setup/sessionPrefs";
import {
  PREFS_OUTBOX_KEY,
  PREFS_OUTBOX_SCHEMA_VERSION,
  isEmptyPatch,
  sanitizePatch,
  type PrefsOutboxRecord,
} from "@/components/learner/setup/prefsOutbox";
import type { AccessibilityPatchInput } from "@/lib/api/learner-preferences";

/* ------------------------------------------------------------------ */
/* Session-only choices ("just for today")                             */
/* ------------------------------------------------------------------ */

/**
 * Today's session choices for this learner. Empty for every miss there is:
 * nothing stored, unreadable store, corrupt value, another learner's record,
 * or a record written on an earlier day (which is deleted, not reused).
 */
export async function readSessionPrefsNative(
  learnerId: string,
  now: Date = new Date(),
): Promise<SessionPrefs> {
  try {
    const raw = await secureKeyValueStore.getItem(SESSION_PREFS_KEY);
    if (raw == null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isSessionPrefsRecord(parsed)) return {};
    if (parsed.learnerId !== learnerId) return {};
    if (parsed.day !== localDay(now)) {
      await secureKeyValueStore.removeItem(SESSION_PREFS_KEY);
      return {};
    }
    return sanitizeSessionPrefs(parsed.prefs);
  } catch {
    return {};
  }
}

/** Persist today's choices. Returns the sanitized value it stored. */
export async function writeSessionPrefsNative(
  learnerId: string,
  prefs: SessionPrefs,
  now: Date = new Date(),
): Promise<SessionPrefs> {
  const clean = sanitizeSessionPrefs(prefs);
  try {
    if (Object.keys(clean).length === 0) {
      await secureKeyValueStore.removeItem(SESSION_PREFS_KEY);
      return clean;
    }
    const record: SessionPrefsRecord = {
      schemaVersion: SESSION_PREFS_SCHEMA_VERSION,
      learnerId,
      day: localDay(now),
      prefs: clean,
    };
    await secureKeyValueStore.setItem(SESSION_PREFS_KEY, JSON.stringify(record));
  } catch {
    /* storage full or blocked: the choice still applies in memory */
  }
  return clean;
}

/**
 * End of session: drop every session-only choice. Called when the learner
 * session ends (sign-out or role switch, wired in App.tsx), so the next
 * person on this device starts from their own stored profile and nothing
 * else. Safe to call anywhere, including where the store throws.
 */
export async function clearSessionPrefsNative(): Promise<void> {
  try {
    await secureKeyValueStore.removeItem(SESSION_PREFS_KEY);
  } catch {
    /* nothing to clear when storage is unavailable */
  }
}

/* ------------------------------------------------------------------ */
/* Pending preference patch (offline outbox)                           */
/* ------------------------------------------------------------------ */

function isOutboxRecord(value: unknown): value is PrefsOutboxRecord {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  if (r.schemaVersion !== PREFS_OUTBOX_SCHEMA_VERSION) return false;
  if (typeof r.learnerId !== "string" || r.learnerId.length === 0) return false;
  if (typeof r.queuedAt !== "string") return false;
  return typeof r.patch === "object" && r.patch !== null;
}

/** The pending patch for this learner, or `{}` for every miss there is. */
export async function readPrefsOutboxNative(learnerId: string): Promise<AccessibilityPatchInput> {
  try {
    const raw = await secureKeyValueStore.getItem(PREFS_OUTBOX_KEY);
    if (raw == null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isOutboxRecord(parsed) || parsed.learnerId !== learnerId) return {};
    return sanitizePatch(parsed.patch);
  } catch {
    return {};
  }
}

/** Persist (or clear, when empty) the pending patch. */
export async function writePrefsOutboxNative(
  learnerId: string,
  patch: AccessibilityPatchInput,
  nowIso: string = new Date().toISOString(),
): Promise<void> {
  try {
    if (isEmptyPatch(patch)) {
      await secureKeyValueStore.removeItem(PREFS_OUTBOX_KEY);
      return;
    }
    const record: PrefsOutboxRecord = {
      schemaVersion: PREFS_OUTBOX_SCHEMA_VERSION,
      learnerId,
      patch,
      queuedAt: nowIso,
    };
    await secureKeyValueStore.setItem(PREFS_OUTBOX_KEY, JSON.stringify(record));
  } catch {
    /* storage full or blocked: the change stays in memory for this visit */
  }
}
