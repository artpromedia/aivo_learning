/**
 * Typed client for the language surface.
 *
 * Thin by design — no optimistic logic here, that lives in the hooks. The one thing this
 * layer owns is the ERROR VOCABULARY: every failure becomes a `LocaleApiError` carrying a
 * stable code, so the UI can render the sentence from `language.error.*` in the user's own
 * language. Nothing in this file produces user-visible English, and a network failure is
 * never quietly converted into a success.
 */
import { apiUrl, authHeaders } from "./wire/base";
import type {
  LanguagePreferenceCapabilities,
  LocaleOption,
  PreferenceSource,
  SupportedLocale,
  UserLanguagePreferencesRecord,
} from "@aivo/i18n-contract";
import type {
  LanguageResolutionSource,
  OrganizationLanguagePolicyInput,
} from "@aivo/i18n-contract/resolver";

/** The scopes a user sets for themselves, as the API field names. */
export type UserLocaleField = "uiLocale" | "notificationLocale" | "preferredContentLocale";

export interface EffectiveLocales {
  uiLocale: SupportedLocale;
  notificationLocale: SupportedLocale;
  preferredContentLocale: SupportedLocale;
  direction: "ltr" | "rtl";
  sources: { ui: LanguageResolutionSource; notification: LanguageResolutionSource; content: LanguageResolutionSource };
  fallbackApplied: boolean;
}

export interface LanguagePreferencesPayload {
  /** False when no row exists yet — the values below are then a resolution, not a choice. */
  stored: boolean;
  preferences: Omit<UserLanguagePreferencesRecord, "userId" | "updatedAt"> & {
    updatedAt: string | null;
  };
  effective: EffectiveLocales;
  organizationPolicy: OrganizationLanguagePolicyInput | null;
  options: LocaleOption[];
  /**
   * Server-computed from authoritative guardianship. Optional so an older payload parses;
   * a consumer must treat absence as all-false — capability is proven, never assumed.
   */
  capabilities?: LanguagePreferenceCapabilities;
}

/**
 * A failure with a stable code.
 *
 * `code` is the contract. There is deliberately no `message` field: a message would be
 * English, and the one place a user must never meet an untranslated sentence is the screen
 * where they are trying to change their language.
 */
export class LocaleApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(code);
    this.name = "LocaleApiError";
  }
}

/**
 * One transport for both surfaces.
 *
 * Web is same-origin and authenticates with the httpOnly `aivo_session` cookie. React Native
 * has neither an implicit origin nor a cookie jar, so `apiUrl` prefixes `EXPO_PUBLIC_API_URL`
 * and `authHeaders` attaches the bearer the mobile app registered at login. Sharing this seam
 * — rather than giving mobile its own language client — is what keeps the two surfaces
 * pointed at the same endpoints, which is the whole premise of "the preference follows the
 * account, not the device".
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      headers: { "content-type": "application/json", ...authHeaders(), ...(init?.headers ?? {}) },
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    // Unreachable is not "saved". The caller reverts on this branch.
    throw new LocaleApiError("NETWORK", 0);
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || body.status === "error") {
    throw new LocaleApiError(
      typeof body.code === "string" ? body.code : "UNKNOWN",
      res.status,
      body.details,
    );
  }
  return body.data as T;
}

export const getLanguagePreferences = () =>
  request<LanguagePreferencesPayload>("/api/account/language-preferences");

/**
 * The anonymous option source: canonical registry rows with readiness/publication, no
 * account or tenant data. Requested with the reader's locale so the exonym line is in their
 * language. Callers hold the bundled registry as the offline fallback — a failed request
 * must degrade to those rows, never to an empty list.
 */
export const getPublicLocaleOptions = (displayLocale: SupportedLocale) =>
  request<{ options: LocaleOption[] }>(
    `/api/public/locale-options?displayLocale=${encodeURIComponent(displayLocale)}`,
  );

/**
 * Write ONE scope.
 *
 * Deliberately not a batch: each row in the settings panel saves on select, so a half-finished
 * visit cannot leave two of three scopes unsaved with no indication of which.
 */
export function setLanguagePreference(
  patch: Partial<Record<UserLocaleField, SupportedLocale | null>> & {
    source?: Extract<PreferenceSource, "self" | "device_hint">;
  },
) {
  return request<LanguagePreferencesPayload>("/api/account/language-preferences", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/* ---------------------------------------------------------------- family cascade */

export type CascadeOutcomeKind = "will_change" | "preserved" | "partially_preserved";
export type LearnerScope = "instructional" | "communication" | "assessment" | "curriculum";

export interface CascadePreviewLearner {
  learnerId: string;
  outcome: CascadeOutcomeKind;
  changingScopes: LearnerScope[];
  preservedScopes: LearnerScope[];
  preservedValues: Partial<Record<LearnerScope, SupportedLocale>>;
  setAt: string | null;
  /** Filled in by the caller from its own learner directory — the API returns ids only. */
  displayName?: string;
}

export interface CascadePreview {
  locale: SupportedLocale;
  scopes: LearnerScope[];
  learners: CascadePreviewLearner[];
  counts: { willChange: number; preserved: number; partiallyPreserved: number };
}

export interface CascadeResultLearner {
  learnerId: string;
  status: "updated" | "preserved" | "failed";
  appliedScopes: LearnerScope[];
  preservedScopes: LearnerScope[];
  /** A stable code the UI maps to `language.cascade.scope*`. Never a sentence. */
  code: string;
}

export interface CascadeResult {
  batchId: string;
  undoToken: string;
  undoExpiresAt: string;
  locale: SupportedLocale;
  learners: CascadeResultLearner[];
  counts: { updated: number; preserved: number; failed: number };
}

/** Browser-generated idempotency key, so a double-tapped Apply cannot cascade twice. */
const idempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `idem-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

export const previewFamilyCascade = (locale: SupportedLocale, scopes?: LearnerScope[]) =>
  request<CascadePreview>("/api/family/language/cascade/preview", {
    method: "POST",
    body: JSON.stringify({ locale, ...(scopes ? { scopes } : {}) }),
  });

export const applyFamilyCascade = (
  locale: SupportedLocale,
  input: { scopes?: LearnerScope[]; overrideLearnerIds?: string[] } = {},
) =>
  request<CascadeResult>("/api/family/language/cascade", {
    method: "POST",
    body: JSON.stringify({ locale, ...input, idempotencyKey: idempotencyKey() }),
  });

export const undoFamilyCascade = (batchId: string, undoToken: string) =>
  request<{ status: string; batchId: string; restored: string[] }>(
    `/api/family/language/cascade/${encodeURIComponent(batchId)}/undo`,
    { method: "POST", body: JSON.stringify({ undoToken }) },
  );
