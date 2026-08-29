/**
 * "Just for today": the session-only preference layer (design handoff D4,
 * board 3a section 3).
 *
 * A session choice is a support the learner turns ON for right now without
 * changing what they normally use. It is deliberately the WEAKEST of the
 * three layers in `mergeLearnerPreferences`: it sits above the stored profile
 * and below the adult floor, and it is gone at the end of the session.
 *
 * THREE RULES THIS MODULE OWNS.
 *
 *  1. SESSION CHOICES ONLY EVER ADD. A stored value is `true` or absent, never
 *    `false`. Un-choosing a chip DELETES the override so the stored profile
 *    shows through again; it never writes `false` over a support. That is what
 *    makes the layer structurally incapable of removing a required support,
 *    independently of the floor pass that also protects it.
 *  2. "RESETS TONIGHT" IS ENFORCED, NOT PROMISED. The record carries the local
 *    calendar day it was written on, and a record from an earlier day is
 *    discarded on read. Explicit clearing at the end of a session (the exit
 *    screen and sign-out call {@link clearSessionPrefs}) is the primary path;
 *    this is the backstop for the tab nobody closed, so the chip's copy stays
 *    true even then.
 *  3. A RECORD BELONGS TO ONE LEARNER. The signed-in learner is stamped on it
 *    and checked on read, so a shared device can never carry one learner's
 *    session choices into another learner's lesson.
 *
 * Storage is localStorage, guarded on every touch: server rendering, private
 * browsing and a full quota all have to be non-events. A session choice that
 * cannot be persisted still applies for this page; it simply does not survive
 * a reload, which is the honest degrade.
 */
import type { AccessibilityProfile } from "@aivo/accessibility-contract";

/** Versioned storage key. A record written by an older build is discarded. */
export const SESSION_PREFS_KEY = "aivo.session-prefs.v1";

export const SESSION_PREFS_SCHEMA_VERSION: 1 = 1;

/**
 * The four chips board 3a offers, each mapped to a real profile field so the
 * choice takes effect through the same merge every other layer goes through.
 * Nothing here is a display-only flag: a chip a surface could not honour
 * would be a promise this file cannot keep.
 */
export const SESSION_CHOICE_FIELDS = [
  "quietCelebration",
  "reducedMotion",
  "extraWaitTime",
  "aacEnabled",
] as const;
export type SessionChoiceField = (typeof SESSION_CHOICE_FIELDS)[number];

export function isSessionChoiceField(value: string): value is SessionChoiceField {
  return (SESSION_CHOICE_FIELDS as readonly string[]).includes(value);
}

/** Session overrides: present means "on for today", absent means "not chosen". */
export type SessionPrefs = Partial<Record<SessionChoiceField, true>>;

export interface SessionPrefsRecord {
  schemaVersion: 1;
  /** Whose choices these are. A mismatch discards the record. */
  learnerId: string;
  /** Local calendar day (YYYY-MM-DD) the record was last written on. */
  day: string;
  prefs: SessionPrefs;
}

/** Local calendar day for a clock, in the device's own timezone. */
export function localDay(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = `${now.getMonth() + 1}`.padStart(2, "0");
  const d = `${now.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Shape guard for a value read back from device storage, which is untrusted. */
export function isSessionPrefsRecord(value: unknown): value is SessionPrefsRecord {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  if (r.schemaVersion !== SESSION_PREFS_SCHEMA_VERSION) return false;
  if (typeof r.learnerId !== "string" || r.learnerId.length === 0) return false;
  if (typeof r.day !== "string" || r.day.length === 0) return false;
  if (typeof r.prefs !== "object" || r.prefs === null) return false;
  return Object.entries(r.prefs as Record<string, unknown>).every(
    ([k, v]) => isSessionChoiceField(k) && v === true,
  );
}

/**
 * Keep only what a session layer may contain: known fields, set to `true`.
 * Anything else (an unknown key, a `false`, a string) is dropped rather than
 * coerced, because a session layer that could carry `false` could remove a
 * support.
 */
export function sanitizeSessionPrefs(value: unknown): SessionPrefs {
  const out: SessionPrefs = {};
  if (typeof value !== "object" || value === null) return out;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === true && isSessionChoiceField(key)) out[key] = true;
  }
  return out;
}

/** The session layer as `mergeLearnerPreferences` wants it. */
export function asPreferenceLayer(prefs: SessionPrefs): Partial<AccessibilityProfile> {
  return { ...prefs };
}

/* ------------------------------------------------------------------ */
/* Guarded storage                                                     */
/* ------------------------------------------------------------------ */

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Read today's session choices for this learner. Returns `{}` for every miss
 * there is: no window, storage disabled, corrupt value, an older schema, a
 * different learner, or a record written on an earlier day.
 */
export function readSessionPrefs(learnerId: string, now: Date = new Date()): SessionPrefs {
  const store = storage();
  if (!store) return {};
  try {
    const raw = store.getItem(SESSION_PREFS_KEY);
    if (raw == null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isSessionPrefsRecord(parsed)) return {};
    if (parsed.learnerId !== learnerId) return {};
    if (parsed.day !== localDay(now)) {
      // Yesterday's choices. "Resets tonight" is a claim this file keeps.
      store.removeItem(SESSION_PREFS_KEY);
      return {};
    }
    return sanitizeSessionPrefs(parsed.prefs);
  } catch {
    return {};
  }
}

/** Persist today's session choices. Returns the sanitized value it stored. */
export function writeSessionPrefs(
  learnerId: string,
  prefs: SessionPrefs,
  now: Date = new Date(),
): SessionPrefs {
  const clean = sanitizeSessionPrefs(prefs);
  const store = storage();
  if (!store) return clean;
  try {
    if (Object.keys(clean).length === 0) {
      store.removeItem(SESSION_PREFS_KEY);
      return clean;
    }
    const record: SessionPrefsRecord = {
      schemaVersion: SESSION_PREFS_SCHEMA_VERSION,
      learnerId,
      day: localDay(now),
      prefs: clean,
    };
    store.setItem(SESSION_PREFS_KEY, JSON.stringify(record));
  } catch {
    /* storage full or blocked: the choice still applies to this page */
  }
  return clean;
}

/**
 * End of session: drop every session-only choice.
 *
 * Called from the surfaces that END a learner session, so the next person at
 * this device (or the same learner tomorrow) starts from their stored profile
 * and nothing else. Safe to call anywhere, including where storage does not
 * exist.
 */
export function clearSessionPrefs(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(SESSION_PREFS_KEY);
  } catch {
    /* nothing to clear if storage is unavailable */
  }
}

/** Toggle one chip. `on` adds the override, `off` deletes it (never `false`). */
export function toggleSessionChoice(
  prefs: SessionPrefs,
  field: SessionChoiceField,
  on: boolean,
): SessionPrefs {
  const next: SessionPrefs = { ...prefs };
  if (on) next[field] = true;
  else delete next[field];
  return next;
}
