import type { TeachingVariantSource } from "./teaching-runtime.js";

export function teachingVariantSourceLabelKey(source: TeachingVariantSource | null | undefined): "fromInterests" | "youPickedThis" | null {
  if (source === "profile_interest") return "fromInterests";
  if (source === "learner_choice") return "youPickedThis";
  return null;
}
