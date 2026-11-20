/**
 * @aivo/adaptive-states — Day-One Adaptive Intelligence state vocabulary.
 *
 * Cross-platform (web/mobile) types + presentation resolvers for the adaptive
 * learning surfaces (design_handoff_aivo_day_one_intelligence, doc 03).
 * No policy, no auth, no server access — pure types and pure functions.
 *
 * Relationship to @aivo/state-contract: state-contract names the 22 states a
 * SURFACE can be in (loading, perm.denied, conflict, …) for analytics and the
 * visual-regression matrix. This package names what the DATA and the LEARNER
 * STATE are — how fresh/complete a read is (DataState), where a mutation is in
 * its lifecycle (WorkflowState), and the learner-safe skill vocabulary
 * (LearnerSkillState). A screen combines both: it can be `success.confirm`
 * (state-contract) while rendering a `stale` envelope (this package).
 *
 * Two rules the vocabulary exists to enforce (doc 03):
 *   · unknown never renders as 0%, red, or blank — it is its own state;
 *   · no single green/yellow/red scale across concepts — tones are per-meaning.
 */

export type DataState =
  | "live"
  | "partial"
  | "stale"
  | "unavailable"
  | "unsupported"
  | "not-enough-evidence"
  | "not-run"
  | "degraded";

export type WorkflowState =
  | "draft"
  | "ready"
  | "queued"
  | "in-progress"
  | "paused"
  | "awaiting-review"
  | "approved"
  | "rejected"
  | "superseded"
  | "completed"
  | "failed"
  | "cancelled";

export type LearnerSkillState =
  | "not-assessed"
  | "emerging"
  | "building"
  | "independent"
  | "independent-uncertain"
  | "supported"
  | "remembered-later"
  | "review-due"
  | "fragile"
  | "lapsed-restored"
  | "checking-pattern"
  | "resolved";

/** Every read the UI renders arrives wrapped — unknown is a state, never a zero. */
export interface SourceEnvelope<T> {
  state: DataState;
  data: T | null;
  asOf?: string;
  reason?: string;
}

/** Durable proof of a privileged/async mutation (rendered as "receipt OP-…"). */
export interface OperationReceipt {
  id: string;
  kind: string;
  actor: string;
  at: string;
  scope?: string;
  expiresAt?: string;
}

export type MutationResult<T = undefined> =
  | { ok: true; receipt: OperationReceipt; data?: T }
  | {
      ok: false;
      state: Extract<DataState, "unavailable" | "degraded" | "unsupported">;
      reason: string;
    }
  | { ok: false; state: "conflict"; reason: string };

/**
 * Chip tones map onto brand tints (50-tint background / 600–700 text).
 * Never a single red/green scale; red is reserved for blocked/unavailable
 * infrastructure — never for learner performance.
 */
export type ChipTone =
  | "positive"
  | "supported"
  | "brand"
  | "early"
  | "checking"
  | "blocked"
  | "unknown"
  | "governed";

const DATA_TONE: Record<DataState, ChipTone> = {
  live: "positive",
  partial: "early",
  stale: "early",
  unavailable: "blocked",
  unsupported: "unknown",
  "not-enough-evidence": "unknown",
  "not-run": "unknown",
  degraded: "checking",
};

const SKILL_TONE: Record<LearnerSkillState, ChipTone> = {
  "not-assessed": "unknown",
  emerging: "checking",
  building: "brand",
  independent: "positive",
  "independent-uncertain": "supported",
  supported: "supported",
  "remembered-later": "positive",
  "review-due": "early",
  fragile: "checking",
  "lapsed-restored": "brand",
  "checking-pattern": "checking",
  resolved: "positive",
};

export const dataStateTone = (s: DataState): ChipTone => DATA_TONE[s];
export const skillStateTone = (s: LearnerSkillState): ChipTone => SKILL_TONE[s];

/** i18n key resolvers — UI never embeds English for state labels. */
export const dataStateLabelKey = (s: DataState): string => "states.data." + s;
export const skillStateLabelKey = (s: LearnerSkillState): string => "states.skill." + s;

/** Tailwind class pairs per tone (brand follows the theme action colour: forest in workspaces, purple in .theme-cool). */
export const chipToneClasses: Record<ChipTone, string> = {
  positive: "bg-emerald-50 text-emerald-800 border-emerald-100",
  supported: "bg-teal-50 text-teal-800 border-teal-100",
  brand: "bg-surface text-action border-default",
  early: "bg-amber-50 text-amber-700 border-amber-100",
  checking: "bg-orange-50 text-orange-800 border-orange-100",
  blocked: "bg-red-50 text-red-700 border-red-100",
  unknown: "bg-slate-100 text-slate-700 border-slate-200",
  governed: "bg-indigo-50 text-indigo-800 border-indigo-100",
};

export * from "./view-models";
export * from "./today-plan";
