/**
 * task-support@v1 session rollup over the PERSISTED step outcomes.
 *
 * Adults see what kind of evidence each attempt was — choosing a form,
 * rebuilding a model, building with a frame, producing independently,
 * using it somewhere new — and whether it was independent, supported or
 * still uncertain. Nothing here is a mastery claim: the existing mastery
 * owner decides that from the same observations.
 */
import type { StepOutcome, StepTaskEvidence } from "../types.js";

export interface TaskEvidenceRollup {
  contractVersion: "task-support@v1";
  byDemand: Array<{ demand: string; independent: number; supported: number; uncertain: number }>;
  observed: Array<{ dimension: string; demonstrated: number; notDemonstrated: number; uncertain: number }>;
}

const DEMAND_PHRASE: Record<string, string> = {
  recognition: "Chose the right form from options",
  reconstruction: "Rebuilt a model sentence",
  cued_formulation: "Built a sentence with a frame, joining word or word bank",
  independent_generation: "Made their own sentence",
  transfer: "Used it in a new situation",
};

function targetIndependence(ev: StepTaskEvidence): "independent" | "supported" | "guided" {
  const rank = { independent: 2, supported: 1, guided: 0 } as const;
  let worst: "independent" | "supported" | "guided" = "independent";
  for (const d of ev.dimensions) {
    if (d.role !== "target" || d.status === "not_assessed") continue;
    if (rank[d.independence] < rank[worst]) worst = d.independence;
  }
  return worst;
}

export function rollupTaskEvidence(outcomes: readonly StepOutcome[]): TaskEvidenceRollup | null {
  const evs = outcomes.map((o) => o.taskEvidence).filter((e): e is StepTaskEvidence => Boolean(e));
  if (evs.length === 0) return null;
  const demand = new Map<string, { independent: number; supported: number; uncertain: number }>();
  const dims = new Map<string, { demonstrated: number; notDemonstrated: number; uncertain: number }>();
  for (const ev of evs) {
    const row = demand.get(ev.evidencedDemand) ?? { independent: 0, supported: 0, uncertain: 0 };
    if (ev.result !== "correct" && ev.result !== "incorrect") row.uncertain++;
    else if (targetIndependence(ev) === "independent") row.independent++;
    else row.supported++;
    demand.set(ev.evidencedDemand, row);
    for (const d of ev.dimensions) {
      if (d.status === "not_assessed") continue;
      const r = dims.get(d.dimension) ?? { demonstrated: 0, notDemonstrated: 0, uncertain: 0 };
      if (d.status === "demonstrated") r.demonstrated++;
      else if (d.status === "not_demonstrated") r.notDemonstrated++;
      else r.uncertain++;
      dims.set(d.dimension, r);
    }
  }
  return {
    contractVersion: "task-support@v1",
    byDemand: [...demand.entries()].map(([d, v]) => ({ demand: d, ...v })).sort((a, b) => a.demand.localeCompare(b.demand)),
    observed: [...dims.entries()].map(([d, v]) => ({ dimension: d, ...v })).sort((a, b) => a.dimension.localeCompare(b.dimension)),
  };
}

/** One plain-language adult line per task-support outcome. */
export function taskEvidenceFlags(outcomes: readonly StepOutcome[]): string[] {
  const flags: string[] = [];
  for (const o of outcomes) {
    const ev = o.taskEvidence;
    if (!ev) continue;
    const independence = targetIndependence(ev);
    const help = independence === "independent" ? "" : independence === "supported" ? " with support" : " after seeing a model";
    if (ev.schema === "NOVA-WP@v1") {
      const rel = ev.dimensions.find((d) => d.dimension === "relationship");
      const relLine = rel?.status === "demonstrated" ? " and showed how the amounts relate" : rel?.status === "not_demonstrated" ? "; still working on showing how the amounts relate" : "";
      if (ev.result === "correct") flags.push(`Solved a story problem${relLine}${help}`);
      else if (ev.result === "incorrect") flags.push(`Worked on a story problem${relLine}`);
      else flags.push("Worked on a story problem (saved, not scored)");
      continue;
    }
    const phrase = DEMAND_PHRASE[ev.evidencedDemand] ?? "Practised sentences";
    if (ev.result === "correct") flags.push(`${phrase}${help}`);
    else if (ev.result === "incorrect") flags.push(`${phrase} — still practising`);
    else if (ev.result === "needs_review") flags.push(`${phrase} — saved for an adult to review`);
    else flags.push(`${phrase} — saved, not scored`);
  }
  return flags;
}
