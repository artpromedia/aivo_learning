import * as React from "react";
import type { ProvenanceLabel } from "@aivo/iep-contracts";
import { Pill } from "./Pill";
import { PROVENANCE_META, UNCITED_WARNING } from "./tokens";

export interface ProvenancePillProps {
  label: ProvenanceLabel;
  /** Number of citations backing this statement. */
  citeCount: number;
  /** Whether the statement is a material fact (subject to the citation gate). */
  material: boolean;
  id?: string;
  className?: string;
}

/**
 * 03-agent-spec.md client rule: a segment labeled verified/team/family/
 * learner with ZERO cites renders the "uncited — verify" warning pill
 * instead of its normal provenance pill, and is excluded from draft
 * insertion by the caller. `ai_summary`/`ai_proposal` are model output and
 * are exempt from this swap (they cite by construction or are themselves
 * the proposal). Text label is always present — never color-only.
 */
export function ProvenancePill({ label, citeCount, material, id, className }: ProvenancePillProps) {
  const requiresCitation = material && (label === "verified" || label === "team" || label === "family" || label === "learner");
  const uncited = requiresCitation && citeCount === 0;
  if (uncited) {
    return (
      <Pill
        visual={UNCITED_WARNING}
        id={id}
        className={className}
        role="note"
        aria-label={`${PROVENANCE_META[label].label}, uncited — verify before use`}
      />
    );
  }
  return <Pill visual={PROVENANCE_META[label]} id={id} className={className} />;
}
