/**
 * Pedagogy turn context — the compact, versioned rendering of a tutor's
 * `TutorPedagogyPack` that rides in the agent turn context in place of
 * "name + tagline + generic rules" alone.
 *
 * Deliberately bounded: the turn budget is small, so the renderer selects
 * only what changes THIS turn's decision — the register for the learner's
 * band, the active misconception hypotheses with their observable
 * signals, the representation ladder, the domain tool rules, and the
 * safety boundaries. The full pack still binds by VERSION through the
 * plan's provenance and the decision-trace envelope.
 */
import type {
  TutorLearningPlanV2,
  TutorPedagogyPack,
  TutorPedagogyGradeBand,
} from "@aivo/aivo-intelligence-contracts";

/** Version tag for the rendered context block (traceable in prompts). */
export const PEDAGOGY_CONTEXT_VERSION = "pedagogy-context@1";

/** Hard cap on the rendered block so a rich pack can't blow the budget. */
const MAX_CONTEXT_CHARS = 1_800;

export interface PedagogyContextInput {
  pack: TutorPedagogyPack;
  /** The learner's grade band (register selection). */
  gradeBand?: string;
  /** Active plan, when the session runs under one. */
  plan?: Pick<
    TutorLearningPlanV2,
    "misconceptionHypotheses" | "representationLadder" | "objective"
  > | null;
}

/** Render the bounded pedagogy block, or null when nothing applies. */
export function renderPedagogyContext(input: PedagogyContextInput): string | null {
  const { pack } = input;
  const lines: string[] = [
    `Domain pedagogy (${pack.tutorKey} pack v${pack.packVersion}):`,
    `Teach in this cycle: ${pack.teachingCycle.join(" → ")}.`,
    `Representations, easiest first: ${pack.representationLadder.map((r) => r.kind).join(" → ")}.`,
  ];

  const band = input.gradeBand as TutorPedagogyGradeBand | undefined;
  const register = band ? pack.gradeBandLadder[band] : undefined;
  if (register) {
    lines.push(
      `Register for grade ${band}: ${register.register} Autonomy: ${register.autonomy}`,
    );
    if (register.ageRespectNote) {
      lines.push(`Age respect: ${register.ageRespectNote}`);
    }
  }

  // The objective precedes the watch-list so the bounded block can never
  // truncate away WHAT this session teaches.
  if (input.plan?.objective) {
    lines.push(`Session objective: ${input.plan.objective.statement}`);
  }

  const hypotheses = input.plan?.misconceptionHypotheses ?? [];
  if (hypotheses.length > 0) {
    const byId = new Map(pack.misconceptionTaxonomy.map((m) => [m.id, m]));
    const rendered = hypotheses
      .map((h) => {
        const entry = byId.get(h.misconceptionId);
        if (!entry) return null;
        return `- ${entry.label} (${h.priorLikelihood} prior): watch for ${entry.signals[0] ?? "its signals"}; remedy: ${entry.remediation.scaffold}`;
      })
      .filter((s): s is string => s !== null)
      .slice(0, 3);
    if (rendered.length > 0) {
      lines.push("Misconceptions to watch this session:", ...rendered);
    }
  }

  const toolRules = pack.toolPolicy.rules.slice(0, 3);
  if (toolRules.length > 0) {
    lines.push(
      "Tool rules: " + toolRules.map((r) => `${r.toolId} — ${r.rule}`).join("; ") + ".",
    );
  }

  const boundaries = pack.safetyBoundaries.slice(0, 3);
  if (boundaries.length > 0) {
    lines.push("Never cross: " + boundaries.map((b) => b.rule).join("; ") + ".");
  }

  const block = lines.join("\n");
  return block.length > MAX_CONTEXT_CHARS ? block.slice(0, MAX_CONTEXT_CHARS) : block;
}
