import type { TeachingVariantId, TeachingVariantSource } from "./teaching-runtime.js";

export interface TeachingVariantSourceLabelInput {
  source: TeachingVariantSource | null | undefined;
  serverVariant: TeachingVariantId | null | undefined;
  interestVariant: TeachingVariantId | null | undefined;
  currentVariant: TeachingVariantId | null | undefined;
  learnerChangedThisSession: boolean;
}

export function teachingVariantSourceLabelKey({
  source,
  serverVariant,
  interestVariant,
  currentVariant,
  learnerChangedThisSession,
}: TeachingVariantSourceLabelInput): "fromInterests" | "youPickedThis" | null {
  if (currentVariant === "plain") return null;
  if (learnerChangedThisSession || source === "learner_choice") return "youPickedThis";
  if (source === "profile_interest" && currentVariant === serverVariant) return "fromInterests";
  if (source == null && currentVariant === interestVariant) return "fromInterests";
  return null;
}
