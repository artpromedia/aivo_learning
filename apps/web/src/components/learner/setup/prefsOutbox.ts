/**
 * Offline outbox for preference writes (design handoff D4, task 2).
 *
 * A learner changing their setup on a bad connection must not lose the
 * change, and must not be told it landed. This module is the durable middle:
 * a write that could not reach assessment-svc is COALESCED into one pending
 * patch on the device and replayed when the connection comes back.
 *
 * WHY A COALESCED PATCH AND NOT AN OPERATION LOG. The preferences route is a
 * merge (`{...defaults, ...stored, ...patch}`), so replaying the same patch
 * twice lands the same profile: idempotence is a property of the endpoint, not
 * something the queue has to arrange with an id. Coalescing also fixes the
 * ordering hazard an op log has here. If the learner turns bigger text on,
 * off, then on again while offline, an op log replays three writes and any
 * lost middle one leaves the wrong answer; one patch replays the FINAL value
 * per field, which is the only value the learner actually asked for.
 *
 * WHAT REPLAY DOES WITH A REFUSAL. The floor is enforced server-side, so a
 * queued switch-off can still come back
 * `403 { error: "adult_approval_required", fields }` days later. Those fields
 * are removed from the queue and reported to the caller, which surfaces the
 * "ask an adult" affordance; the REST of the patch is replayed straight away,
 * so one refused field never strands the learner's other changes. A refusal
 * this queue cannot fix (a 403 Forbidden, a 400) drops the patch rather than
 * retrying it forever: a poison write must never wedge the queue, which is the
 * same posture the lesson outbox takes with its dead-letter list.
 *
 * Pure except for the two guarded storage helpers, so the replay logic is unit
 * tested under plain Node with a fake sender.
 */
import type { AccessibilityProfile } from "@aivo/accessibility-contract";
import type { Result } from "@/lib/contracts/types";
import {
  classifyPreferenceWriteFailure,
  type AccessibilityPatchInput,
  type LearnerPreferencesWrite,
} from "@/lib/api/learner-preferences";

/** Versioned storage key. A record written by an older build is discarded. */
export const PREFS_OUTBOX_KEY = "aivo.learner-prefs-outbox.v1";

export const PREFS_OUTBOX_SCHEMA_VERSION: 1 = 1;

export interface PrefsOutboxRecord {
  schemaVersion: 1;
  /** Whose pending change this is. A mismatch discards the record. */
  learnerId: string;
  patch: AccessibilityPatchInput;
  /** ISO 8601 timestamp of the first write that could not be delivered. */
  queuedAt: string;
}

/* ------------------------------------------------------------------ */
/* Pure patch algebra                                                  */
/* ------------------------------------------------------------------ */

const BOOLEAN_FIELDS: readonly (keyof AccessibilityProfile)[] = [
  "reducedMotion",
  "highContrast",
  "largeText",
  "dyslexiaFriendlyFont",
  "visualSupports",
  "audioFirst",
  "captionsAlwaysOn",
  "readAloud",
  "calmAudioCues",
  "hapticsEnabled",
  "quietCelebration",
  "shorterSteps",
  "extraHints",
  "breakReminders",
  "extraWaitTime",
  "keyboardOptimized",
  "aacEnabled",
];

/**
 * Keep only contract fields with plausibly-typed values. Storage is
 * untrusted: a patch read back from the device is replayed against the real
 * store, so anything unrecognized is dropped rather than forwarded.
 */
export function sanitizePatch(value: unknown): AccessibilityPatchInput {
  const out: AccessibilityPatchInput = {};
  if (typeof value !== "object" || value === null) return out;
  const raw = value as Record<string, unknown>;
  for (const field of BOOLEAN_FIELDS) {
    if (typeof raw[field] === "boolean") {
      (out as Record<string, unknown>)[field] = raw[field];
    }
  }
  if (typeof raw.aacInputMethod === "string") {
    out.aacInputMethod = raw.aacInputMethod as AccessibilityProfile["aacInputMethod"];
  }
  if (typeof raw.aacScanDelayMs === "number" && Number.isFinite(raw.aacScanDelayMs)) {
    out.aacScanDelayMs = raw.aacScanDelayMs;
  }
  return out;
}

/** Later value wins per field. The pending patch is always the newest intent. */
export function coalescePatch(
  pending: AccessibilityPatchInput,
  incoming: AccessibilityPatchInput,
): AccessibilityPatchInput {
  return { ...pending, ...incoming };
}

/** Remove fields (a refusal, or a field the surface has since resolved). */
export function dropFields(
  patch: AccessibilityPatchInput,
  fields: readonly (keyof AccessibilityProfile)[],
): AccessibilityPatchInput {
  if (fields.length === 0) return { ...patch };
  const out: AccessibilityPatchInput = { ...patch };
  for (const field of fields) delete out[field];
  return out;
}

export function isEmptyPatch(patch: AccessibilityPatchInput): boolean {
  return Object.keys(patch).length === 0;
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

function isRecord(value: unknown): value is PrefsOutboxRecord {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  if (r.schemaVersion !== PREFS_OUTBOX_SCHEMA_VERSION) return false;
  if (typeof r.learnerId !== "string" || r.learnerId.length === 0) return false;
  if (typeof r.queuedAt !== "string") return false;
  return typeof r.patch === "object" && r.patch !== null;
}

/** The pending patch for this learner, or `{}` for every miss there is. */
export function readPrefsOutbox(learnerId: string): AccessibilityPatchInput {
  const store = storage();
  if (!store) return {};
  try {
    const raw = store.getItem(PREFS_OUTBOX_KEY);
    if (raw == null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.learnerId !== learnerId) return {};
    return sanitizePatch(parsed.patch);
  } catch {
    return {};
  }
}

/** Persist (or clear, when empty) the pending patch. */
export function writePrefsOutbox(
  learnerId: string,
  patch: AccessibilityPatchInput,
  nowIso: string = new Date().toISOString(),
): void {
  const store = storage();
  if (!store) return;
  try {
    if (isEmptyPatch(patch)) {
      store.removeItem(PREFS_OUTBOX_KEY);
      return;
    }
    const record: PrefsOutboxRecord = {
      schemaVersion: PREFS_OUTBOX_SCHEMA_VERSION,
      learnerId,
      patch,
      queuedAt: nowIso,
    };
    store.setItem(PREFS_OUTBOX_KEY, JSON.stringify(record));
  } catch {
    /* storage full or blocked: the change stays in memory for this page */
  }
}

export function clearPrefsOutbox(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(PREFS_OUTBOX_KEY);
  } catch {
    /* nothing to clear if storage is unavailable */
  }
}

/* ------------------------------------------------------------------ */
/* Replay                                                              */
/* ------------------------------------------------------------------ */

export type ReconcileStatus =
  /** Nothing was queued. */
  | "empty"
  /** The whole patch landed. */
  | "sent"
  /** Some fields need an adult; anything else that could land, did. */
  | "refused"
  /** Transport failure: the patch stays queued for the next attempt. */
  | "kept"
  /** Permanently refused (not ours, malformed): dropped so nothing wedges. */
  | "dropped";

export interface ReconcileOutcome {
  status: ReconcileStatus;
  /** The stored profile as the server now holds it, when a write landed. */
  prefs: AccessibilityProfile | null;
  /** Fields the server refused because an adult set them. */
  refusedFields: (keyof AccessibilityProfile)[];
  /** What the caller should keep queued. Always safe to persist verbatim. */
  remaining: AccessibilityPatchInput;
}

export type PatchSender = (
  patch: AccessibilityPatchInput,
) => Promise<Result<LearnerPreferencesWrite>>;

/**
 * Replay one coalesced patch.
 *
 * At most two sends: the first with everything queued, and, if the floor
 * refused some fields, a second with the remainder. The caller persists
 * `remaining` and applies `prefs` when it is non-null. Nothing here writes to
 * storage, so a test drives it with a fake sender and no DOM.
 */
export async function reconcilePrefsOutbox(
  patch: AccessibilityPatchInput,
  send: PatchSender,
): Promise<ReconcileOutcome> {
  const clean = sanitizePatch(patch);
  if (isEmptyPatch(clean)) {
    return { status: "empty", prefs: null, refusedFields: [], remaining: {} };
  }

  const first = await send(clean);
  if (first.status === "success" && first.data) {
    return { status: "sent", prefs: first.data.prefs, refusedFields: [], remaining: {} };
  }

  const failure = classifyPreferenceWriteFailure(first.error);
  if (failure.kind === "transport") {
    return { status: "kept", prefs: null, refusedFields: [], remaining: clean };
  }
  if (failure.kind !== "adult_approval_required") {
    // Forbidden or malformed. Retrying cannot change the answer, and a patch
    // that can never land must not sit in the queue pretending it might.
    return { status: "dropped", prefs: null, refusedFields: [], remaining: {} };
  }

  const refusedFields = failure.fields;
  const rest = dropFields(clean, refusedFields);
  if (isEmptyPatch(rest)) {
    return { status: "refused", prefs: null, refusedFields, remaining: {} };
  }

  const second = await send(rest);
  if (second.status === "success" && second.data) {
    return { status: "refused", prefs: second.data.prefs, refusedFields, remaining: {} };
  }
  const secondFailure = classifyPreferenceWriteFailure(second.error);
  return {
    status: "refused",
    prefs: null,
    refusedFields,
    // Only a transport failure is worth another attempt; anything else the
    // second send reports is as permanent as it was the first time.
    remaining: secondFailure.kind === "transport" ? rest : {},
  };
}
