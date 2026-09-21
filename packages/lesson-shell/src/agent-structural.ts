/**
 * Agent structural actions — the pure engine behind the lesson shell's
 * `switch_modality` application.
 *
 * Design: AIVO Design Program Spec 2 (agent actions structurally real in the
 * lesson shell; closes GAP TAP-12 for switch_modality).
 *
 * The agent may ASK for a different modality; this module answers the only
 * question the shell can act on honestly: which alternate presentations of
 * the current step GENUINELY exist? Candidates derive exclusively from what
 * the authored template already carries —
 *   - an authored visual asset            → a visual-first presentation,
 *   - a speakable prompt/readAloud script → an auditory (spoken) presentation,
 *   - an authored simplePrompt variant    → a reading (simpler-words) presentation,
 * — plus the render flags already in force (a modality a flag already serves
 * is NOT a new variant). There is deliberately NO kinesthetic candidate: no
 * authored template carries an alternate manipulative variant of a step, and
 * inventing one would be generation, which this engine never does.
 *
 * `applySwitchModality` is pure and deterministic: it returns a re-presented
 * copy of the SAME step (same id/kind/stage, same choices/answer/scoring,
 * same hints) with only the `presentation` flags set — or an honest refusal.
 */
import type { ClientLesson, ClientStep, RenderProfile, StepKind } from "./types.js";

/** The closed modality vocabulary — mirrors ai-svc SwitchModalityAction. */
export const STEP_MODALITIES = ["visual", "auditory", "kinesthetic", "reading"] as const;
export type StepModality = (typeof STEP_MODALITIES)[number];

/** The real presentation mechanic that backs each honest variant. */
export type ModalityMeans = "visuals_first" | "auto_read_aloud" | "simplified_text";

export interface ModalityCandidate {
  modality: StepModality;
  means: ModalityMeans;
}

export type SwitchModalityRefusal =
  /** No step exists at that cursor. */
  | "no_step"
  /** Not a member of the closed modality vocabulary. */
  | "unknown_modality"
  /** The step is already presented in that modality. */
  | "already_presented"
  /** No authored variant exists for that modality on this step. */
  | "no_variant";

export type SwitchModalityResult =
  | { ok: true; step: ClientStep; modality: StepModality; means: ModalityMeans }
  | { ok: false; reason: SwitchModalityRefusal };

/**
 * Step kinds whose prompt/visual render through the shell's standard canvas
 * (TutorPromptBubble + StepVisualView). Stage-rendered kinds (manipulate,
 * ink) carry their own scene presentation and welcome/intake are structural
 * framing — none of those can be honestly re-presented by these flags.
 */
const PRESENTABLE_KINDS: ReadonlySet<StepKind> = new Set<StepKind>([
  "checkin",
  "teach",
  "guided",
  "mcq",
  "speak",
  "order",
  "reflect",
  "exit",
  "pads",
  "move",
]);

/**
 * Which alternate presentations GENUINELY exist for this step. Conservative
 * by design: no authored asset (or the flag already in force serves the
 * modality) → not a candidate; no candidates → empty list, and the caller
 * refuses honestly instead of pretending.
 */
export function describeModalityCandidates(
  step: ClientStep,
  renderProfile?: RenderProfile | null,
): ModalityCandidate[] {
  if (!PRESENTABLE_KINDS.has(step.kind)) return [];
  const current = step.presentation?.modality ?? null;
  const candidates: ModalityCandidate[] = [];

  // visual: only when the template authored a visual for this step, and the
  // visuals-first accommodation isn't already leading with it.
  if (step.visual && !renderProfile?.visualsFirst && current !== "visual") {
    candidates.push({ modality: "visual", means: "visuals_first" });
  }

  // auditory: a text prompt with read-aloud — the shell's real TTS path can
  // speak the authored readAloud script (or the prompt itself). Not a
  // variant when auto read-aloud is already on.
  const speakable = (step.readAloud ?? step.prompt).trim().length > 0;
  if (speakable && !renderProfile?.readAloudAuto && current !== "auditory") {
    candidates.push({ modality: "auditory", means: "auto_read_aloud" });
  }

  // kinesthetic: deliberately never offered — no authored template carries an
  // alternate manipulative variant of a step, and this engine never generates.

  // reading: only when the template authored a simplePrompt that actually
  // differs, and simplifiedCopy isn't already serving it.
  const simple = step.simplePrompt?.trim() ?? "";
  if (simple && simple !== step.prompt.trim() && !renderProfile?.simplifiedCopy && current !== "reading") {
    candidates.push({ modality: "reading", means: "simplified_text" });
  }

  return candidates;
}

/**
 * Re-present the step at `stepIndex` in `modality` — or refuse honestly.
 * Pure and deterministic; the returned step differs from the input ONLY in
 * its `presentation` flags (the skill/prompt/answer contract is untouched:
 * scoring fields, choices, answers, hints and identity are all preserved).
 */
export function applySwitchModality(
  lesson: ClientLesson,
  stepIndex: number,
  modality: StepModality,
  renderProfile?: RenderProfile | null,
): SwitchModalityResult {
  const step = lesson.steps[stepIndex];
  if (!step) return { ok: false, reason: "no_step" };
  if (!STEP_MODALITIES.includes(modality)) return { ok: false, reason: "unknown_modality" };
  if (step.presentation?.modality === modality) return { ok: false, reason: "already_presented" };

  const candidate = describeModalityCandidates(step, renderProfile).find(
    (c) => c.modality === modality,
  );
  if (!candidate) return { ok: false, reason: "no_variant" };

  const presentation =
    candidate.means === "visuals_first"
      ? { modality, visualsFirst: true as const }
      : candidate.means === "auto_read_aloud"
        ? { modality, autoReadAloud: true as const }
        : { modality, simplifiedText: true as const };

  return {
    ok: true,
    step: { ...step, presentation },
    modality,
    means: candidate.means,
  };
}
