/**
 * The error display boundary (audit UI-STR-04).
 *
 * `Result.error` carries `{ code, message, ref?, details? }`. The `message` is
 * the SERVICE's own text — "identity request failed", a raw response body, a
 * provider string — written for an engineer reading a log, always in English,
 * and never reviewed as product copy. Screens were rendering it directly:
 *
 *     setError(res.error?.message ?? t("error"));
 *
 * which makes the backend's wording take PRECEDENCE over the localized
 * message the screen already has. This module inverts that: the structured
 * `code` selects reviewed, translated copy, and the screen's own fallback is
 * used for anything unrecognised. `message` never reaches the UI.
 *
 * What is NOT done here, deliberately:
 *   • failures are not hidden — a failed save is still reported as failed, and
 *     `errorText` always returns something the reader can act on;
 *   • validation detail is not flattened away — `fieldErrors` surfaces
 *     allowlisted per-field messages so the form can focus the right input;
 *   • the support reference is kept when the service actually provided one.
 *     `ref` is an opaque correlation id (AIVO-IDENTITY-503), which is exactly
 *     the kind of operator value that BELONGS in the UI — shown as a labelled
 *     reference, not as the explanation.
 */

/**
 * The error envelope a `Result<T>` carries on failure.
 *
 * `code` and `message` are optional here even though the canonical `Result`
 * type declares both: some call sites build a narrower object, and an envelope
 * missing its code must still be presentable (it falls back to the caller's
 * own copy) rather than a type error that pushes the site back to rendering
 * `message`. `message` is declared only so it is visibly NOT read — nothing in
 * this module touches it.
 */
export interface ResultError {
  code?: string;
  message?: string;
  ref?: string;
  details?: Record<string, unknown>;
}

/**
 * Message keys under the `errors` namespace, by structured error code.
 *
 * Grouped by what the reader can DO about it, which is what the copy has to
 * tell them — not by which service failed.
 */
const CODE_MESSAGE_KEY: Readonly<Record<string, string>> = Object.freeze({
  // The request never reached a service, or the service is not reachable.
  NETWORK: "offline",
  SERVICE_UNREACHABLE: "unreachable",
  SERVICE_UNCONFIGURED: "unavailable",
  ECONNREFUSED: "unreachable",
  SVC_502: "unreachable",
  SVC_503: "unavailable",
  SVC_504: "timeout",
  REQUEST_TIMEOUT: "timeout",
  SVC_408: "timeout",

  // The service answered, but not with what was asked for.
  SVC_400: "invalid",
  SVC_422: "invalid",
  SVC_401: "signedOut",
  SVC_403: "denied",
  FORBIDDEN: "denied",
  SVC_404: "notFound",
  SVC_409: "conflict",
  STATE_CHANGED: "stateChanged",
  VERSION_CONFLICT: "versionConflict",
  SVC_429: "rateLimited",
  SVC_500: "serverError",
  learner_plan_lookup_failed: "unavailable",
  enterprise_seat_lookup_failed: "learnerPlanSeatUnavailable",
  enterprise_contract_lookup_failed: "learnerPlanContractUnavailable",
  enterprise_contract_missing: "learnerPlanContractUnavailable",
  seat_pool_lookup_failed: "learnerPlanTierUnavailable",

  // Gates the product understands and can route out of.
  SUBSCRIPTION_REQUIRED: "subscriptionRequired",
  STEP_UP_REQUIRED: "stepUpRequired",

  // Domain refusals that are not faults: the request was understood and
  // declined for a reason the reader can act on.
  already_decided: "alreadyDecided",
  ALREADY_DECIDED: "alreadyDecided",
  // IEP consent decisions (C07, iep-svc lib/consent-binding.ts
  // CONSENT_REFUSALS): the service refuses with a guardian-facing sentence
  // and a stable code; the `en` copy below is that sentence verbatim, so the
  // page renders the refusal itself — localized, never softened into a
  // success and never claiming which transferred-rights case applies.
  CONSENT_DECISION_DENIED: "consentDecisionDenied",
  CONSENT_BINDING_STALE: "consentBindingStale",
  CONSENT_REFERENCE_INVALID: "consentReferenceInvalid",
  // The document changed under the signer. Safety-critical: the reader must
  // not be told "try again" for something they must re-READ first.
  version_hash_mismatch: "versionChanged",
  VERSION_HASH_MISMATCH: "versionChanged",
  // The account is authorized to be here but lacks this specific capability.
  IEP_CAPABILITY_REQUIRED: "capabilityRequired",
  CAPABILITY_REQUIRED: "capabilityRequired",

  // The envelope itself was unusable.
  SVC_PARSE: "badResponse",
  BAD_ENVELOPE: "badResponse",
});

/**
 * Service-unavailability codes follow a shape (`<SERVICE>_SERVICE_UNAVAILABLE`,
 * `<SERVICE>_SERVICE_UNCONFIGURED`, `<SERVICE>_BACKEND_UNAVAILABLE`). Matching
 * the shape means a new service does not need a new entry to get correct copy —
 * and, critically, does not fall through to rendering the raw message.
 */
function shapedKey(code: string): string | null {
  if (/_SERVICE_UNAVAILABLE$|_BACKEND_UNAVAILABLE$/.test(code)) return "unavailable";
  if (/_SERVICE_UNCONFIGURED$/.test(code)) return "unavailable";
  if (/^SVC_5\d\d$/.test(code)) return "serverError";
  if (/^SVC_4\d\d$/.test(code)) return "invalid";
  return null;
}

/** The `errors.*` key for a structured code, or null when we don't know it. */
export function errorMessageKey(error: ResultError | null | undefined): string | null {
  const code = (error?.code ?? "").trim();
  if (!code) return null;
  return CODE_MESSAGE_KEY[code] ?? shapedKey(code);
}

/** Every key this module can ask for — the catalog gate asserts they all exist. */
export const ERROR_MESSAGE_KEYS: readonly string[] = Object.freeze([
  ...new Set([...Object.values(CODE_MESSAGE_KEY), "unavailable", "serverError", "invalid"]),
]);

/**
 * Localized text for a failed `Result`.
 *
 * @param error     the `Result.error` envelope, or null/undefined
 * @param translate resolves an `errors.*` key (e.g. `(k) => tErrors(k)`)
 * @param fallback  the SCREEN's own reviewed copy for "this didn't work",
 *                  used when the code is not one we recognise. Callers always
 *                  pass one, so an unknown failure still says something
 *                  specific to what the reader was doing.
 *
 * The service's `message` is never consulted.
 */
export function errorText(
  error: ResultError | null | undefined,
  translate: (key: string) => string,
  fallback: string,
): string {
  const key = errorMessageKey(error);
  return key ? translate(key) : fallback;
}

/**
 * The support reference to show alongside the message, when the service
 * actually gave one. Never invented: no ref means no reference line, because a
 * made-up code wastes a support agent's time and the reader's.
 */
export function supportRef(error: ResultError | null | undefined): string | null {
  const ref = (error?.ref ?? "").trim();
  return ref.length > 0 ? ref : null;
}

/** True when retrying the same request could plausibly succeed. */
export function isRetryable(error: ResultError | null | undefined): boolean {
  const key = errorMessageKey(error);
  return key === "offline" || key === "unreachable" || key === "timeout" || key === "unavailable" ||
    key === "serverError" || key === "rateLimited";
}

/** True when the failure means the person must sign in again. */
export const isSignedOut = (error: ResultError | null | undefined): boolean =>
  errorMessageKey(error) === "signedOut";

/** True when the failure is an authorization denial, not a fault. */
export const isDenied = (error: ResultError | null | undefined): boolean =>
  errorMessageKey(error) === "denied";

/* ----------------------------- validation detail ---------------------------- */

/**
 * Per-field validation messages the service returned, restricted to an
 * allowlist of fields the caller actually renders.
 *
 * Only the field NAMES cross this boundary — the values are message keys or
 * plain booleans, never server prose. A form uses this to mark and focus the
 * offending input; the wording stays the screen's own, in the reader's
 * language. Anything outside the allowlist is dropped rather than displayed,
 * so an unexpected payload cannot become visible text.
 */
export function invalidFields(
  error: ResultError | null | undefined,
  allowed: readonly string[],
): string[] {
  const details = error?.details;
  if (!details || typeof details !== "object") return [];
  const raw =
    (details.fields as unknown) ??
    (details.errors as unknown) ??
    (details.validation as unknown);
  const names: string[] =
    Array.isArray(raw)
      ? raw.filter((v): v is string => typeof v === "string")
      : raw && typeof raw === "object"
        ? Object.keys(raw as Record<string, unknown>)
        : [];
  return names.filter((name) => allowed.includes(name));
}
