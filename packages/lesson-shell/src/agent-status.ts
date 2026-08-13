/**
 * Agent-action status language — the learner-visible "what just happened"
 * line for each accepted agent action.
 *
 * Design: AIVO Learner Shell spec §2 — typed action states (Phase 1: agent
 * actions VISIBLE and confirmed in the lesson shell). Each accepted action
 * maps to ONE approved, calm status sentence; the shell shows it through a
 * single polite live region (AgentStatusLine) only when the action REALLY
 * applied — never for refused or server-plan-only decisions, and never as a
 * spinner or provider text.
 */

/**
 * The closed agent action vocabulary — MUST stay in lockstep with
 * `@aivo/tutor-sdk` `AGENT_ACTION_KINDS` (src/agent-policy.ts) and ai-svc
 * `ACTION_KINDS` (agent/actions.py). Pinned here as literals because
 * @aivo/lesson-shell does not depend on @aivo/tutor-sdk (the SDK sits above
 * this contract package); tests/agent-status.test.ts re-asserts the lockstep
 * against the SDK source.
 */
export const AGENT_STATUS_ACTION_KINDS = [
  "advance",
  "remediate",
  "switch_modality",
  "insert_scaffold",
  "offer_break",
  "end_early",
  "present_surface",
  "say",
] as const;
export type AgentStatusActionKind = (typeof AGENT_STATUS_ACTION_KINDS)[number];

/**
 * Action kind → i18n key name under `learner.lesson.agent.*`.
 *
 * Canonical English strings (the approved copy, mirrored verbatim in
 * `apps/web/messages/en.json` and pinned by tests):
 *   - advance         → statusAdvance         "Preparing the next step"
 *   - remediate       → statusRemediate       "Finding another way to explain it"
 *   - switch_modality → statusSwitchModality  "Switching to a more helpful activity"
 *   - insert_scaffold → statusInsertScaffold  "Getting a helper ready"
 *   - offer_break     → breakOfferTitle       "Want a quick break?"
 *   - end_early       → statusEndEarly        "Let's wrap up here — great work today"
 *   - present_surface → statusPresentSurface  "Setting up your workspace"
 *   - say             → null — the message itself IS the status (rendered in
 *                       full through the coach `say` bubble, never summarized).
 */
export const AGENT_ACTION_STATUS_KEYS: Record<AgentStatusActionKind, string | null> = {
  advance: "statusAdvance",
  remediate: "statusRemediate",
  switch_modality: "statusSwitchModality",
  insert_scaffold: "statusInsertScaffold",
  offer_break: "breakOfferTitle",
  end_early: "statusEndEarly",
  present_surface: "statusPresentSurface",
  say: null,
};

/**
 * The approved canonical English copy, exported for test pinning only —
 * real learner surfaces ALWAYS render via the i18n catalog
 * (`learner.lesson.agent.*`), never from this map.
 */
export const AGENT_ACTION_STATUS_EN: Record<AgentStatusActionKind, string | null> = {
  advance: "Preparing the next step",
  remediate: "Finding another way to explain it",
  switch_modality: "Switching to a more helpful activity",
  insert_scaffold: "Getting a helper ready",
  offer_break: "Want a quick break?",
  end_early: "Let's wrap up here — great work today",
  present_surface: "Setting up your workspace",
  say: null,
};
