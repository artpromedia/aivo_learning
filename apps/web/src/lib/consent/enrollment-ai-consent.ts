/**
 * The ONE enrollment consent and the third-party-AI question for existing
 * families (product owner decisions, 2026-12-03).
 *
 *   • Enrollment: a single consent step tells the parent plainly that AI
 *     models create the child's lessons and the baseline assessment and work
 *     with the assessments the parent provides, from the child's learning
 *     profile and the curriculum behind their plan; and that until Aivo's own
 *     models are qualified a third-party AI provider runs them. The copy
 *     points to the subprocessor list for the provider's name: public copy
 *     names no model provider (scripts/check-public-claims.mjs). Agreeing
 *     records the third-party-AI permission with the
 *     base consent: scope `ai_tutoring,data_processing,third_party_ai`.
 *   • Existing families: a parent whose learner's active guardian consent
 *     lacks `third_party_ai` never saw that disclosure. They are asked ONCE
 *     (see `needsThirdPartyAiPrompt`); "Not now" records nothing on the
 *     server and is remembered on the device only.
 *
 * Shared by the web app and the mobile app (which imports apps/web/src via
 * `@/`). Framework-free.
 */

/** The scope the enrollment consent records (sorted, as the server stores it). */
export const ENROLLMENT_CONSENT_SCOPE = "ai_tutoring,data_processing,third_party_ai";

/** The scope token for third-party AI processing (same token ai-svc reads). */
export const THIRD_PARTY_AI_SCOPE_TOKEN = "third_party_ai";

/**
 * Version of the AI-use disclosure text the parent agrees to (the copy under
 * `parent.aiConsent.disclosure` and the agreement lines that point to it).
 * Change it whenever that wording changes, so each recorded consent names the
 * text the parent actually saw.
 */
export const AI_DISCLOSURE_TEXT_VERSION = "enrollment-ai-disclosure/2026-12-04";

/**
 * The evidence reference recorded with a grant made on the disclosure: the
 * surface the parent acted on plus the disclosure text version (the current
 * one unless the caller captured the version when the parent agreed). The
 * server stamps its consent policy version on the row separately.
 */
export function aiDisclosureEvidenceRef(surface: string, textVersion: string = AI_DISCLOSURE_TEXT_VERSION): string {
  return `${surface};policy-text=${textVersion}`;
}

/** True when a consent scope string names the third-party-AI token. */
export function scopeIncludesThirdPartyAi(scope: string | null | undefined): boolean {
  return (scope ?? "")
    .split(",")
    .map((token) => token.trim())
    .includes(THIRD_PARTY_AI_SCOPE_TOKEN);
}

/** What the ask-once decision reads from GET /api/compliance/consent. */
export interface ThirdPartyAiPromptFacts {
  /** Any active consent carries `third_party_ai`. */
  thirdPartyAi: boolean;
  /** An active GUARDIAN decision exists (the only kind the permission can extend). */
  guardianActive?: boolean;
  /** Some consent row for this learner, current or past, carried `third_party_ai`. */
  thirdPartyAiEverGranted?: boolean;
}

/**
 * Whether to ask the parent about third-party AI for this learner.
 *
 * Only when an active guardian consent exists, it lacks `third_party_ai`, and
 * no consent for this learner ever carried it. The last condition keeps the
 * question to parents who never saw a disclosure: a parent who agreed (at
 * enrollment or here) and later turned third-party AI off in Privacy settings
 * is not asked again on any device. Missing facts (an older server) never
 * show the question.
 */
export function needsThirdPartyAiPrompt(facts: ThirdPartyAiPromptFacts): boolean {
  return facts.guardianActive === true && facts.thirdPartyAi === false && facts.thirdPartyAiEverGranted === false;
}

const safeKeyPart = (value: string): string => String(value).replace(/[^A-Za-z0-9._-]/g, "_");

/**
 * Device-local key that remembers "Not now" for one signed-in adult and one
 * learner. Characters are limited to what expo-secure-store accepts, so the
 * web (localStorage) and the mobile app (SecureStore) use the same key.
 */
export function thirdPartyAiPromptKey(userId: string, learnerId: string): string {
  return `aivo.thirdPartyAiPrompt.v1.${safeKeyPart(userId)}.${safeKeyPart(learnerId)}`;
}
