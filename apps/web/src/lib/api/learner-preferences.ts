/**
 * My Learning Setup client transport (design handoff D4).
 *
 * Two backends, one surface:
 *   · assessment-svc owns the stored AccessibilityProfile (the canonical
 *     preference blob, `@aivo/accessibility-contract`);
 *   · family-svc owns the accommodation-change requests, the honest path a
 *     learner takes when a support an adult turned on is not theirs to remove.
 *
 * Transport for the STORED PROFILE is the F-10 dual pattern, exactly like the
 * sibling learner clients: assessment-svc through the BFF proxy first, and on
 * the documented setup-degrade codes only (the shared SETUP_CODES set) the
 * in-process mirror /api/assessments/accessibility-preferences/:learnerId,
 * the same contract over the web-local store. That mirror is what lets
 * /learner/setup render its toggles on the self-contained PGlite topology. A
 * real decline (400/403/404) is surfaced, never retried locally.
 *
 * The accommodation-change requests have NO local twin: family-svc alone owns
 * them, so those calls stay single-tree and a failure is reported as a
 * failure. Nothing in this file invents a preference, a floor, or an
 * approver: an unanswered read renders as "we could not open your setup",
 * never as a plausible profile the learner would then edit against.
 *
 * THE REFUSAL VOCABULARY IS THE POINT OF THIS MODULE. assessment-svc answers
 * a learner who tries to switch a required support OFF with
 * `403 { error: "adult_approval_required", fields }` and writes NOTHING, and
 * it answers a caller who does not own the learner with `403 { error:
 * "Forbidden" }`. Same status, opposite meaning, so
 * {@link classifyPreferenceWriteFailure} branches on the error STRING. A
 * client that branched on 403 alone would offer "ask an adult" to somebody
 * whose problem is that they are signed in as the wrong person.
 */
import type { AccessibilityProfile } from "@aivo/accessibility-contract";
import type { Result } from "@/lib/contracts/types";
import { jsonCall, SETUP_CODES } from "./lesson-shell";

/** The error half of a Result, named so the classifier can take one. */
export type PreferenceWriteError = NonNullable<Result<unknown>["error"]>;

/* -------------------------------------------------------------------------- */
/*                          Stored accessibility profile                      */
/* -------------------------------------------------------------------------- */

/** A partial write. Absent keys are untouched: the store patch is a merge. */
export type AccessibilityPatchInput = Partial<AccessibilityProfile>;

/** Read shape. `prefs: null` means nothing stored yet, so defaults apply. */
export interface LearnerPreferencesRead {
  prefs: AccessibilityProfile | null;
}

/** Write shape. `prefs` is the COMPLETE profile as the server now holds it. */
export interface LearnerPreferencesWrite {
  status: "created" | "updated";
  learnerId: string;
  prefs: AccessibilityProfile;
}

const PREFS_BASE = "/api/bff/assessment/api/assessments/accessibility-preferences";
/** The in-process mirror route (same contract, web-local store). */
const PREFS_LOCAL_BASE = "/api/assessments/accessibility-preferences";

/**
 * The F-10 dual transport against the ASSESSMENT service: BFF first, the
 * in-process mirror on the documented setup-degrade codes only (the same
 * SETUP_CODES the lesson-shell dual uses). Both trees answer the SAME
 * contract, so a real decline from one (the two 403s, a 400, a 404) is a
 * decline, never retried locally.
 */
async function dualPrefs<T>(
  svcPath: string,
  localPath: string,
  body?: unknown,
  method?: string,
): Promise<Result<T>> {
  const viaSvc = await jsonCall<T>(svcPath, body, method, "PREFS");
  if (viaSvc.status === "success") return viaSvc;
  if (viaSvc.error && SETUP_CODES.has(viaSvc.error.code)) {
    return jsonCall<T>(localPath, body, method, "PREFS");
  }
  return viaSvc;
}

/**
 * The learner's stored profile, or `{ prefs: null }` when they have never
 * saved one. The caller applies ACCESSIBILITY_DEFAULTS to a null; this module
 * does not, so "nothing stored" and "everything off" stay distinguishable.
 */
export function getLearnerPreferences(learnerId: string): Promise<Result<LearnerPreferencesRead>> {
  const id = encodeURIComponent(learnerId);
  return dualPrefs<LearnerPreferencesRead>(`${PREFS_BASE}/${id}`, `${PREFS_LOCAL_BASE}/${id}`);
}

/**
 * Merge a partial change into the stored profile.
 *
 * The route is a MERGE, which is what makes an offline replay safe: sending
 * the same coalesced patch twice lands the same profile, so the outbox needs
 * no server-side idempotency key of its own. Untouched fields survive, so a
 * patch never has to carry the whole profile (and therefore can never
 * resurrect a stale value the learner changed on another device).
 *
 * ONE body for both trees: the service carries the learner id in the body
 * (its POST path has none), the mirror carries it in the path AND requires
 * the body id to match, so the same `{ learnerId, ...patch }` wire shape
 * serves both.
 */
export function saveLearnerPreferences(
  learnerId: string,
  patch: AccessibilityPatchInput,
): Promise<Result<LearnerPreferencesWrite>> {
  return dualPrefs<LearnerPreferencesWrite>(
    PREFS_BASE,
    `${PREFS_LOCAL_BASE}/${encodeURIComponent(learnerId)}`,
    { learnerId, ...patch },
    "POST",
  );
}

/* -------------------------------------------------------------------------- */
/*                          Why a write did not land                          */
/* -------------------------------------------------------------------------- */

/**
 * The four honest outcomes of a refused preference write.
 *
 *  · adult_approval_required  the patch would remove a support an adult set.
 *                             NOTHING was written, so the surface must not
 *                             show the change and then take it back: it
 *                             leaves the control where it was and offers the
 *                             accommodation-change request.
 *  · forbidden                this caller does not own this learner. Not a
 *                             floor, not something an adult can approve.
 *  · transport                offline, unreachable, unconfigured, 5xx. The
 *                             patch is queued and replayed; the surface says
 *                             "waiting to save", never "saved".
 *  · rejected                 any other refusal (400, 404). Nothing to retry.
 */
export type PreferenceWriteFailure =
  | { kind: "adult_approval_required"; fields: (keyof AccessibilityProfile)[] }
  | { kind: "forbidden" }
  | { kind: "transport" }
  | { kind: "rejected" };

/** Failure codes that mean "the network or the service, not the request". */
const TRANSPORT_CODES = new Set([
  "NETWORK",
  "SERVICE_UNCONFIGURED",
  "SERVICE_UNREACHABLE",
  "SVC_408",
  "SVC_429",
  "SVC_500",
  "SVC_502",
  "SVC_503",
  "SVC_504",
]);

/** Field names the caller may safely treat as refused floor entries. */
function refusedFields(details: unknown): (keyof AccessibilityProfile)[] {
  const raw = (details as { fields?: unknown } | null | undefined)?.fields;
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is keyof AccessibilityProfile => typeof f === "string" && f.length > 0);
}

/**
 * Turn a transport-level error into the refusal the surface reacts to.
 *
 * Branches on the error STRING for the two 403s, exactly as the service
 * documents them. An `adult_approval_required` with no `fields` array is
 * still treated as an adult refusal (the honest reading of the error name),
 * just without the per-field marks.
 */
export function classifyPreferenceWriteFailure(
  error: PreferenceWriteError | undefined,
): PreferenceWriteFailure {
  if (!error) return { kind: "transport" };
  if (TRANSPORT_CODES.has(error.code)) return { kind: "transport" };
  if (error.code === "SVC_403") {
    if (error.message === "adult_approval_required") {
      return { kind: "adult_approval_required", fields: refusedFields(error.details) };
    }
    return { kind: "forbidden" };
  }
  return { kind: "rejected" };
}

/* -------------------------------------------------------------------------- */
/*                        Accommodation change requests                       */
/* -------------------------------------------------------------------------- */

/** What the learner is asking for. Mirrors family-svc's closed set. */
export const ACCOMMODATION_REQUEST_KINDS = ["remove_support", "change_method", "other"] as const;
export type AccommodationRequestKind = (typeof ACCOMMODATION_REQUEST_KINDS)[number];

/**
 * The fields a `remove_support` request can name: the ones an approval has
 * somewhere to land (family-svc SETTINGS_KEY_BY_REQUEST_FIELD). Asking about
 * anything else is refused by the service, so the surface offers the ask only
 * for these.
 */
export const REMOVABLE_SUPPORT_FIELDS = [
  "readAloud",
  "visualSupports",
  "breakReminders",
  "reducedMotion",
  "highContrast",
] as const;
export type RemovableSupportField = (typeof REMOVABLE_SUPPORT_FIELDS)[number];

export function isRemovableSupportField(value: string): value is RemovableSupportField {
  return (REMOVABLE_SUPPORT_FIELDS as readonly string[]).includes(value);
}

export const ACCOMMODATION_REQUEST_STATUSES = [
  "pending",
  "approved",
  "declined",
  "cancelled",
] as const;
export type AccommodationRequestStatus = (typeof ACCOMMODATION_REQUEST_STATUSES)[number];

/**
 * One row of the learner's "waiting on an adult" list.
 *
 * `approverName` is null whenever the service could not resolve a name, and
 * null means the surface renders no name at all. There is no fallback string
 * here on purpose: "your adult" reads like a person and is not one.
 */
export interface AccommodationChangeRequest {
  id: string;
  kind: string;
  field: string;
  detailKey: string | null;
  status: string;
  requestedAt: string | null;
  resolvedAt: string | null;
  approverName: string | null;
}

const REQUESTS_BASE = "/api/bff/family/api/family";

/** Everything the learner has asked an adult about, newest first. */
export function listAccommodationRequests(
  learnerId: string,
): Promise<Result<{ requests: AccommodationChangeRequest[] }>> {
  return jsonCall<{ requests: AccommodationChangeRequest[] }>(
    `${REQUESTS_BASE}/accommodation-change-requests/${encodeURIComponent(learnerId)}`,
    undefined,
    undefined,
    "ACCOM",
  );
}

/**
 * File one. Nothing changes when it lands: it puts the question in an adult's
 * inbox and gives the learner a row they can take back. No free text: `field`
 * and the optional `detailKey` are closed enums the service re-validates.
 */
export function createAccommodationRequest(input: {
  learnerId: string;
  kind: AccommodationRequestKind;
  field: string;
  detailKey?: string;
}): Promise<Result<{ id: string; status: string; requestedAt: string | null }>> {
  return jsonCall<{ id: string; status: string; requestedAt: string | null }>(
    `${REQUESTS_BASE}/accommodation-change-request`,
    input,
    "POST",
    "ACCOM",
  );
}

/** The learner takes their own ask back. Learner-self only, server-side. */
export function cancelAccommodationRequest(
  learnerId: string,
  requestId: string,
): Promise<Result<{ id: string; status: string; resolvedAt: string | null }>> {
  return jsonCall<{ id: string; status: string; resolvedAt: string | null }>(
    `${REQUESTS_BASE}/accommodation-change-requests/${encodeURIComponent(
      learnerId,
    )}/${encodeURIComponent(requestId)}/cancel`,
    {},
    "POST",
    "ACCOM",
  );
}
