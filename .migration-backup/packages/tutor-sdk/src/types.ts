/**
 * @aivo/tutor-sdk — public SDK for declaring AIVO tutors.
 *
 * A `TutorDefinition` is a portable description of a tutor — its persona,
 * the capabilities it offers (chat, voice, AAC), the skill graphs it can
 * cover, and the policy gates that must pass before a session can start.
 * Definitions are loaded by `@aivo/tutor-runtime` at session-start time
 * and are the contract between authoring teams and the runtime.
 *
 * Definitions are intentionally serializable JSON-shape values (no closures,
 * no class instances) so they can be stored in postgres, signed for
 * tamper-evidence, and shipped to mobile clients for offline use.
 */
import type { GradeBand, Subject } from "@aivo/skill-graphs";
import type { AgentToolId, TutorActionPolicy, TutorMemoryPolicy } from "./agent-policy.js";

/** Personality styling for a tutor's narration. */
export interface TutorPersona {
  /** Stable id, e.g. `"speech-buddy"`, `"math-coach"`. */
  id: string;
  /** Display name. */
  name: string;
  /** One-line description. */
  tagline: string;
  /** Speaking style — picked up by the TTS layer to choose a voice. */
  voiceStyle: "warm" | "calm" | "playful" | "neutral";
  /** Locale code, e.g. `"en-US"`. */
  locale: string;
}

/** Capability flag a tutor declares it can use. */
export type TutorCapability =
  | "chat"
  | "agentic_guidance"
  | "voice_in"
  | "voice_out"
  | "image_in"
  | "image_out"
  | "aac_input"
  | "switch_scan"
  | "eye_gaze"
  | "draw"
  | "manipulatives"
  | "code_run";

/** Functioning levels supported by a tutor. */
export type TutorFunctioningLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

/** Policy gate — runtime must pass these before starting a session. */
export interface TutorPolicyGates {
  /** Family/caregiver consent record id is required (e.g. for voice in). */
  requiresConsent: boolean;
  /** Minimum age (years). Caller is responsible for verifying age. */
  minAgeYears?: number;
  /** Maximum session length, minutes. Runtime hard-stops at this limit. */
  maxSessionMinutes?: number;
  /** PII-scrubbing must run on every learner utterance. Default true. */
  requirePiiScrubbing?: boolean;
}

/** A tutor definition — the SDK contract between authors and the runtime. */
export interface TutorDefinition {
  /** Stable id, e.g. `"speech-buddy@1.0.0"`. Must include semver tail. */
  id: string;
  /** Schema version — bump when this file's types change. */
  schemaVersion: 1;
  persona: TutorPersona;
  capabilities: readonly TutorCapability[];
  /** Subjects this tutor teaches. */
  subjects: readonly Subject[];
  /** Grade bands this tutor supports. */
  gradeBands: readonly GradeBand[];
  /** Functioning levels this tutor supports out of the box. */
  functioningLevels: readonly TutorFunctioningLevel[];
  /** Skill-graph ids this tutor knows how to cover. */
  skillGraphRefs: readonly string[];
  /** Default content-pack ids the tutor pulls activities from. */
  defaultContentPackRefs: readonly string[];
  /**
   * Per-grade-band authoring status, keyed by `GradeBand`. Optional for
   * backward compatibility, but new tutors should declare it. When present,
   * every entry's key must appear in `gradeBands` (enforced by the SDK
   * validator) — the matrix is a refinement of the declared scope, not a
   * second source of truth for which bands the tutor advertises.
   */
  coverageMatrix?: Partial<Record<GradeBand, TutorCoverageStatus>>;
  /**
   * Wave E (S8): tools the agent loop may call for this tutor. Domain
   * tools may only be declared when their backing service exists —
   * "agentic" without a callable instrument is a parity-gate failure.
   */
  toolset: readonly AgentToolId[];
  /**
   * Wave E (S8): allowed agent actions PER functioning level. Must cover
   * every level in `functioningLevels`; free-text `say` is forbidden at
   * LOW_VERBAL and below (SDK validator + SessionMachine both enforce).
   */
  actionPolicy: TutorActionPolicy;
  /** Wave E (S8/S12): episodic-memory permissions for this tutor. */
  memoryPolicy: TutorMemoryPolicy;
  /** Policy gates — checked at session start. */
  policy: TutorPolicyGates;
  /**
   * Free-form metadata for the authoring team. The runtime ignores this
   * field; the admin CMS surfaces it in the tutor catalog.
   */
  authoringMeta?: Record<string, string>;
}

/**
 * Per-grade-band authoring status. The tutor's `gradeBands` field declares
 * the *catalog scope* (what the tutor advertises). `coverageMatrix` declares,
 * for each of those bands, whether the underlying skill-graph + item-bank
 * content actually exists. The runtime uses this to gate session-start
 * (refuse to plan a session for a learner whose grade is `missing`).
 *
 * Values:
 *   - `"authored"` — a standards-aligned skill graph exists for this band
 *     and the SEED-ITEM FLOOR is met (at least `MIN_AUTHORED_ITEMS_PER_BAND`
 *     TypeScript seed items, checked by `pnpm curriculum:coverage`). This is
 *     an authoring floor, NOT served coverage: the production assessment
 *     bank and the authored-lesson catalog can still be empty for the band.
 *     Served truth lives in `docs/curriculum/k12-coverage-report.json`
 *     (universe layers, real grade-guard servability) and
 *     `docs/release/lesson-coverage-register.md`.
 *   - `"scaffold"` — the band is declared on the SDK side (graph stub or
 *     persona prompt knows about it) but no production content is shipped
 *     yet. Honest signal for the coverage gate.
 *   - `"missing"` — explicitly known-absent. Same runtime behavior as a
 *     missing key on the matrix; the difference is intent — `"missing"`
 *     means "we plan to author it" vs. an absent key meaning "out of scope".
 */
export type TutorCoverageStatus = "authored" | "scaffold" | "missing";

/** Issue codes surfaced by `validateTutorDefinition`. */
export type TutorDefinitionIssueCode =
  | "missing_required_field"
  | "invalid_id"
  | "unsupported_schema_version"
  | "empty_subjects"
  | "empty_grade_bands"
  | "empty_functioning_levels"
  | "empty_skill_graph_refs"
  | "policy_consent_required_for_voice"
  | "duplicate_capability"
  | "coverage_matrix_grade_not_declared"
  | "coverage_matrix_invalid_status"
  | "action_policy_missing_level"
  | "action_policy_unknown_action"
  | "action_policy_say_below_floor"
  | "toolset_unknown_tool"
  | "memory_policy_inconsistent";

export interface TutorDefinitionIssue {
  code: TutorDefinitionIssueCode;
  detail: string;
  /** Path into the definition where the issue was found. */
  path?: string;
}
