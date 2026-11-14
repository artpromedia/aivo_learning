/**
 * Baseline access-mode STATES (audit B14, contract prek12-adaptive-backend/1).
 *
 * The pre-run access check used to offer every response mode (touch,
 * keyboard, speech, partner) as a plain chip and send the choice to start,
 * which recorded it as provenance whatever the device, the learner's
 * approved access profile or the speech service could actually do. A learner
 * who tapped "speech" on a device that never granted the microphone, or whose
 * speech evaluation service was down, got a run labelled "speech" that was in
 * fact typing. An AAC/partner mode was selectable with no adult ever having
 * confirmed it.
 *
 * This module derives, from SERVER truth only, one typed state per mode:
 *
 *   available            the mode can be the primary response mode now;
 *   requires_permission  the mode exists but the DEVICE must grant a
 *                        permission first (speech → microphone); the client
 *                        renders the permission path and NEVER silently
 *                        falls back to another mode under this label;
 *   unavailable          the mode cannot be used (service down / not
 *                        configured / consent missing); `retryable` says
 *                        whether a retry can change the answer;
 *   pending_review       an adult must confirm the mode (AAC / partner)
 *                        before it may be the primary response mode.
 *
 * Every state names its `source` (which truth produced it) and a stable
 * snake_case `reason`. Nothing here is a measurement input: ADR 0009 Rule A —
 * the states steer PRESENTATION and provenance only, never theta or scores
 * (pinned by test/baseline-access-presentation-only.test.ts).
 *
 * Construct restrictions: some items measure the very thing a support would
 * do for the learner — a decoding item cannot be read aloud without ceasing
 * to measure decoding. The policy table below names those constructs (bank
 * AREA keys, see baseline-bank.ts `areaKeyForItem`); the route reports the
 * restrictions that apply to the learner's resolved bank, and baseline-run
 * records `readAloudSuppressed: "construct_restricted"` on a served item
 * instead of silently honouring (or silently dropping) the preference.
 */
import type { AccessFieldSource, BaselineAccessContext } from "./baseline-access-context.js";
import { areaKeyForItem, type BankSnapshot } from "./baseline-bank.js";

export const ACCESS_MODE_KEYS = ["touch", "keyboard", "speech", "partner", "aac", "readAloud"] as const;
export type AccessModeKey = (typeof ACCESS_MODE_KEYS)[number];

/** Response modes a start request may name as `accessPreferences.responseMode`. */
export const RESPONSE_MODE_KEYS = ["touch", "keyboard", "speech", "partner", "aac"] as const;
export type ResponseModeKey = (typeof RESPONSE_MODE_KEYS)[number];

export const ACCESS_MODE_STATES = ["available", "requires_permission", "unavailable", "pending_review"] as const;
export type AccessModeState = (typeof ACCESS_MODE_STATES)[number];

export type AccessModeSource =
  | AccessFieldSource
  | "device_default"
  | "speech_eval_capability"
  | "deployment_config"
  | "pending_revision"
  | "adult_review";

export type AccessModeRecoveryAction =
  | "grant_microphone_permission"
  | "retry"
  | "record_speech_consent"
  | "adult_confirm_access_profile"
  | "contact_support";

export interface AccessModeStatus {
  mode: AccessModeKey;
  state: AccessModeState;
  /** Stable snake_case reason, or null when the mode is simply available. */
  reason: string | null;
  /** Which server truth produced this state. */
  source: AccessModeSource;
  /** Whether asking again (later) can change the state without anyone acting. */
  retryable: boolean;
  /** Adult/official evidence REQUIRES this support (presentation only). */
  required: boolean;
  /** requires_permission only: the device permission the client must obtain. */
  permission?: "microphone";
  /** What clears a non-available state, when something can. */
  recovery?: { action: AccessModeRecoveryAction; revisionId?: string | null };
}

/** What speech-eval-svc said about speech capture for this learner. */
export interface SpeechCapability {
  /** False when the service could not be reached or answered badly. */
  reachable: boolean;
  /** False when the deployment has no speech-eval service configured at all. */
  configured: boolean;
  captureSupported: boolean;
  /** speech-eval's own reason codes (`provider_unbound`, `consent_required`, …). */
  reasons: string[];
  mode: "live" | "mock" | null;
}

export interface PendingAccessReview {
  /** A newer (not yet approved) adaptive-profile revision declares AAC/partner. */
  requiresAAC: boolean;
  responseMode: string | null;
  revisionId: string | null;
}

export interface AccessModeDerivationInput {
  accessContext: BaselineAccessContext;
  pendingReview: PendingAccessReview | null;
  speech: SpeechCapability;
}

const PARTNER_MODES = new Set(["partner", "aac", "switch_scan", "eye_gaze"]);

function speechStatus(speech: SpeechCapability): AccessModeStatus {
  const base = { mode: "speech" as const, required: false };
  if (!speech.configured) {
    return {
      ...base,
      state: "unavailable",
      reason: "speech_service_not_configured",
      source: "deployment_config",
      retryable: false,
      recovery: { action: "contact_support" },
    };
  }
  if (!speech.reachable) {
    return {
      ...base,
      state: "unavailable",
      reason: "speech_service_unreachable",
      source: "speech_eval_capability",
      retryable: true,
      recovery: { action: "retry" },
    };
  }
  if (!speech.captureSupported) {
    const reason = speech.reasons[0] ?? "speech_capture_unsupported";
    const consent = reason === "consent_required";
    return {
      ...base,
      state: "unavailable",
      reason,
      source: "speech_eval_capability",
      // A missing provider binding or an unverifiable consent can change on
      // the server side; a missing consent needs an adult, and an
      // unsupported language needs an evaluation — neither clears by retrying.
      retryable: reason === "provider_unbound" || reason === "consent_unverifiable",
      recovery: consent ? { action: "record_speech_consent" } : reason === "provider_unbound" || reason === "consent_unverifiable" ? { action: "retry" } : { action: "contact_support" },
    };
  }
  // The server can know the service is ready; only the DEVICE can grant the
  // microphone. Until the client attests that grant, speech is not available.
  return {
    ...base,
    state: "requires_permission",
    reason: "microphone_permission",
    source: "speech_eval_capability",
    retryable: false,
    permission: "microphone",
    recovery: { action: "grant_microphone_permission" },
  };
}

function adultConfirmedStatus(
  mode: "partner" | "aac",
  ctx: BaselineAccessContext,
  pending: PendingAccessReview | null,
): AccessModeStatus {
  const declaredByContext =
    mode === "aac"
      ? ctx.requiresAAC
      : ctx.requiresAAC || (ctx.responseMode !== null && PARTNER_MODES.has(ctx.responseMode));
  if (declaredByContext) {
    const source =
      (mode === "aac" ? ctx.fieldSources.requiresAAC : ctx.fieldSources.responseMode ?? ctx.fieldSources.requiresAAC) ??
      "approved_revision";
    return { mode, state: "available", reason: null, source, retryable: false, required: true };
  }
  const declaredByPending =
    pending !== null &&
    (mode === "aac" ? pending.requiresAAC : pending.requiresAAC || (pending.responseMode !== null && PARTNER_MODES.has(pending.responseMode)));
  if (declaredByPending) {
    return {
      mode,
      state: "pending_review",
      reason: "awaiting_adult_review",
      source: "pending_revision",
      retryable: false,
      required: false,
      recovery: { action: "adult_confirm_access_profile", revisionId: pending!.revisionId },
    };
  }
  return {
    mode,
    state: "pending_review",
    reason: "adult_confirmation_required",
    source: "adult_review",
    retryable: false,
    required: false,
    recovery: { action: "adult_confirm_access_profile", revisionId: null },
  };
}

/**
 * Pure derivation — exported for tests. Order of the returned list is the
 * canonical ACCESS_MODE_KEYS order so clients render deterministically.
 */
export function deriveAccessModeStates(input: AccessModeDerivationInput): AccessModeStatus[] {
  const { accessContext: ctx, pendingReview, speech } = input;
  const touch: AccessModeStatus = { mode: "touch", state: "available", reason: null, source: "device_default", retryable: false, required: false };
  const keyboard: AccessModeStatus = { mode: "keyboard", state: "available", reason: null, source: "device_default", retryable: false, required: false };
  const readAloud: AccessModeStatus = {
    mode: "readAloud",
    state: "available",
    reason: null,
    source: ctx.requiresReadAloud ? (ctx.fieldSources.requiresReadAloud ?? "approved_revision") : "device_default",
    retryable: false,
    required: ctx.requiresReadAloud,
  };
  return [
    touch,
    keyboard,
    speechStatus(speech),
    adultConfirmedStatus("partner", ctx, pendingReview),
    adultConfirmedStatus("aac", ctx, pendingReview),
    readAloud,
  ];
}

/** `accessPreferences.microphonePermission` the client may attest on start. */
export type MicrophonePermissionAttestation = "granted" | "denied" | "undetermined";

/**
 * Whether a requested primary response mode may be used, given its derived
 * state and (for speech) the client's device-permission attestation. The
 * attestation is recorded as provenance; the server cannot verify a device
 * permission, so it is NEVER used to upgrade an `unavailable` or
 * `pending_review` state — only `requires_permission` → usable.
 */
export type ResponseModeVerdict =
  | { ok: true }
  | { ok: false; state: AccessModeState; reason: string | null; retryable: boolean; recovery?: AccessModeStatus["recovery"] };

/** The verdict for a mode the derivation does not know (defensive). */
export const UNKNOWN_MODE_VERDICT: ResponseModeVerdict = { ok: false, state: "unavailable", reason: "unknown_mode", retryable: false };

export function responseModeAdmissible(
  status: AccessModeStatus,
  attestation: MicrophonePermissionAttestation | undefined,
): ResponseModeVerdict {
  if (status.state === "available") return { ok: true };
  if (status.state === "requires_permission" && attestation === "granted") return { ok: true };
  return {
    ok: false,
    state: status.state,
    reason: status.state === "requires_permission" ? (attestation === "denied" ? "microphone_permission_denied" : "microphone_permission_required") : status.reason,
    retryable: status.retryable,
    ...(status.recovery ? { recovery: status.recovery } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Construct restrictions
// ─────────────────────────────────────────────────────────────────────────

export type RestrictedSupport = "readAloud" | "speech";

export interface ConstructRestriction {
  /** Bank AREA key (baseline-bank.ts `areaKeyForItem`): what the item measures. */
  construct: string;
  refuses: RestrictedSupport[];
  reason: string;
  /** Items of this construct in the learner's resolved bank; absent when the bank could not be resolved. */
  itemCount?: number;
}

/**
 * Supports a construct REFUSES because applying them would stop the item
 * measuring what it is for. Keyed by bank area key. Deliberately narrow:
 * decoding / letter-sound / word-reading items (CCSS RF, PreK letter_sounds)
 * are the unambiguous case — reading the stem aloud answers the item.
 * Comprehension constructs are NOT listed: read-aloud there is a recognised
 * accommodation and the lightReading tie-break already prefers lighter
 * items for read-aloud learners.
 */
export const CONSTRUCT_SUPPORT_POLICY: Readonly<Record<string, { refuses: RestrictedSupport[]; reason: string }>> = Object.freeze({
  letter_sounds: { refuses: ["readAloud"], reason: "construct_measures_decoding" },
});

/** Does this construct refuse the given support? Pure. */
export function constructRefuses(construct: string | undefined, support: RestrictedSupport): boolean {
  if (!construct) return false;
  return CONSTRUCT_SUPPORT_POLICY[construct]?.refuses.includes(support) ?? false;
}

/**
 * The restrictions that apply to a resolved bank: the policy constructs that
 * actually have items in it, with counts. A bank that could not be resolved
 * yields the whole policy with no counts (`source: "policy"`) so a client
 * still learns the rule.
 */
export function constructRestrictionsFor(snapshot: BankSnapshot | null): { source: "bank" | "policy"; restrictions: ConstructRestriction[] } {
  if (!snapshot) {
    return {
      source: "policy",
      restrictions: Object.entries(CONSTRUCT_SUPPORT_POLICY).map(([construct, p]) => ({ construct, refuses: [...p.refuses], reason: p.reason })),
    };
  }
  const counts = new Map<string, number>();
  for (const item of snapshot.items) {
    if (item.uncalibrated === true) continue;
    const area = areaKeyForItem(item);
    if (area in CONSTRUCT_SUPPORT_POLICY) counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  const restrictions = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([construct, itemCount]) => ({
      construct,
      refuses: [...CONSTRUCT_SUPPORT_POLICY[construct]!.refuses],
      reason: CONSTRUCT_SUPPORT_POLICY[construct]!.reason,
      itemCount,
    }));
  return { source: "bank", restrictions };
}

// ─────────────────────────────────────────────────────────────────────────
// speech-eval-svc capability client
// ─────────────────────────────────────────────────────────────────────────

const DEFAULT_SPEECH_TIMEOUT_MS = 1500;

/**
 * Ask speech-eval-svc whether speech capture is supported for this learner
 * (`GET /api/speech-eval/capabilities?lang=&learnerId=`). Never throws: an
 * unset URL is `configured:false`; a network failure, timeout or non-2xx is
 * `reachable:false` (the caller reports `unavailable` + `retryable:true`).
 * `learnerId` folds the learner's speech-capture consent into the verdict,
 * which needs a caller identity — the incoming bearer token is forwarded.
 */
export async function loadSpeechCapability(input: {
  learnerId: string;
  lang: string;
  authorization?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  log?: { warn: (obj: object, msg?: string) => void };
}): Promise<SpeechCapability> {
  const env = input.env ?? process.env;
  const base = (env.SPEECH_EVAL_SVC_URL || "").trim().replace(/\/+$/, "");
  if (!base) return { reachable: false, configured: false, captureSupported: false, reasons: ["speech_service_not_configured"], mode: null };
  const doFetch = input.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? (Number(env.SPEECH_EVAL_CAPABILITY_TIMEOUT_MS) || DEFAULT_SPEECH_TIMEOUT_MS));
  try {
    const url = `${base}/api/speech-eval/capabilities?lang=${encodeURIComponent(input.lang)}&learnerId=${encodeURIComponent(input.learnerId)}`;
    const res = await doFetch(url, {
      headers: { accept: "application/json", ...(input.authorization ? { authorization: input.authorization } : {}) },
      signal: controller.signal,
    });
    if (!res.ok) {
      input.log?.warn({ status: res.status }, "[baseline-access-modes] speech-eval capabilities non-2xx");
      return { reachable: false, configured: true, captureSupported: false, reasons: [`speech_eval_http_${res.status}`], mode: null };
    }
    const body = (await res.json()) as {
      mode?: "live" | "mock";
      capture?: { captureSupported?: boolean; reasons?: string[] };
    };
    const capture = body.capture;
    if (!capture || typeof capture.captureSupported !== "boolean") {
      return { reachable: false, configured: true, captureSupported: false, reasons: ["speech_eval_capture_missing"], mode: body.mode ?? null };
    }
    return {
      reachable: true,
      configured: true,
      captureSupported: capture.captureSupported,
      reasons: Array.isArray(capture.reasons) ? capture.reasons.filter((r): r is string => typeof r === "string") : [],
      mode: body.mode ?? null,
    };
  } catch (err) {
    input.log?.warn({ err_message: (err as Error)?.message }, "[baseline-access-modes] speech-eval capabilities unreachable");
    return { reachable: false, configured: true, captureSupported: false, reasons: ["speech_service_unreachable"], mode: null };
  } finally {
    clearTimeout(timer);
  }
}
