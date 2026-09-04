import type { ReactNode } from "react";
import { chipToneClasses, type ChipTone } from "@aivo/adaptive-states";

/**
 * Adaptive-state chip (design_handoff_aivo_day_one_intelligence doc 03).
 * Tone carries the MEANING (positive/early/checking/…), never a raw color —
 * red is reserved for blocked infrastructure, never learner performance.
 */
export function StateChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={
        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold " +
        chipToneClasses[tone]
      }
    >
      {children}
    </span>
  );
}
