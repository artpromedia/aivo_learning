/**
 * Instructional language context (V1.4 additive — Day-One Workstream 9).
 *
 * Static UI translations are not instructional multilingualism. A
 * `LanguageContext` states, per learner, which language each function runs in
 * AND how capable the platform honestly is in that combination — so a locale
 * can never be "supported" merely because a UI bundle exists.
 *
 * Invariants enforced by shape:
 * - Capability is a CLOSED state vocabulary, never a bare locale string: a
 *   consumer cannot read a locale's presence as capability.
 * - Assessment equivalence is its own state: reviewed items + measurement
 *   equivalence evidence gate `certified`; nothing infers it from content or
 *   interface support.
 * - Fallback is explicit: `explicitFallbackLanguage` names the
 *   policy/consent-approved fallback, or is null — meaning an unsupported
 *   combination renders an honest capability state instead of silently
 *   switching language.
 */

/* --------------------------- Capability states -------------------------- */

/**
 * Honest capability of one language function (ASR, TTS, instructional
 * content, assessment equivalence) for the resolved language:
 * - `certified`: evaluated and approved for learner-facing use in this
 *   function (content/measurement gates passed).
 * - `supported`: works and may serve, but the full certification gate has not
 *   passed — surfaces must disclose reduced assurance.
 * - `interface-only`: only UI chrome exists in this language; the function
 *   itself must not claim it.
 * - `unavailable`: normally capable but cannot serve right now (outage,
 *   missing deployment).
 * - `unsupported`: no validated support; an explicit capability state, never
 *   a silent English switch.
 */
export const LANGUAGE_CAPABILITY_STATES = [
  "certified",
  "supported",
  "interface-only",
  "unavailable",
  "unsupported",
] as const;
export type LanguageCapabilityState =
  (typeof LANGUAGE_CAPABILITY_STATES)[number];

/* ------------------------ Bilingual scaffold policy ---------------------- */

/**
 * How two languages may cooperate inside instruction:
 * - `none`: monolingual delivery in the instruction language.
 * - `glossary-support`: key academic terms glossed in the partner language.
 * - `partner-language-explanations`: concepts may be explained in the partner
 *   language while target academic vocabulary stays in the instruction
 *   language.
 * - `full-bilingual`: instruction presented in both languages side by side.
 */
export const BILINGUAL_SCAFFOLD_POLICIES = [
  "none",
  "glossary-support",
  "partner-language-explanations",
  "full-bilingual",
] as const;
export type BilingualScaffoldPolicy =
  (typeof BILINGUAL_SCAFFOLD_POLICIES)[number];

/* ------------------------------ The context ----------------------------- */

/**
 * Language codes are BCP-47 (base code or code-with-region, e.g. "es",
 * "es-US"), matching the @aivo/events language-event convention. The five
 * language fields are deliberately separate — interface, instruction,
 * response, assessment and care-team communication legitimately differ.
 */
export interface LanguageContext {
  /** UI locale of the learner surface. */
  interfaceLocale: string;
  /** Language instruction is delivered in. */
  instructionLanguage: string;
  /** Language the learner responds in. */
  responseLanguage: string;
  /** Language assessment items are served in (equivalence-gated). */
  assessmentLanguage: string;
  /** Language for care-team communication (reports, notifications). */
  careTeamLanguage: string;
  bilingualScaffoldPolicy: BilingualScaffoldPolicy;
  /** Script/transliteration preference id (e.g. ISO 15924 code), or null. */
  scriptPreference: string | null;
  /** Speech recognition capability for the response language. */
  asrCapability: LanguageCapabilityState;
  /** Speech synthesis capability for the instruction language. */
  ttsCapability: LanguageCapabilityState;
  /** Instructional-content certification for the instruction language. */
  instructionalContentCertification: LanguageCapabilityState;
  /** Measurement-equivalence certification for the assessment language. */
  assessmentEquivalence: LanguageCapabilityState;
  /**
   * Explicit, policy/consent-approved fallback language for functions whose
   * capability is not servable — or null: no fallback is authorized and the
   * surface must render the honest capability state instead.
   */
  explicitFallbackLanguage: string | null;
}
