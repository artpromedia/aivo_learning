/**
 * D04 brain lens client — reads the server projection at
 * GET /api/family/learners/:learnerId/brain/lens (brief P3).
 * The server is authoritative; these types only mirror its wire shape.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

export type LensCapability = "view" | "request" | "edit" | "hidden";
export interface BrainLensField {
  id: string;
  label: string;
  capability: LensCapability;
}
export interface BrainLens {
  role: "guardian" | "caregiver" | "district_therapist" | "parent_invited_therapist" | "district_teacher" | "parent_invited_teacher" | "family_authority";
  relationshipId: string | null;
  scope: { domains: string[]; fields: BrainLensField[] };
  hiddenCount: number;
  provenance: { policy: "default" | "district" | "family"; grantId: string | null; grantedAt: string | null };
}

export const getBrainLens = (learnerId: string) =>
  viaService<BrainLens, BrainLens>(
    "family",
    `/api/family/learners/${encodeURIComponent(learnerId)}/brain/lens`,
    (w) => w,
    () =>
      Promise.resolve({
        status: "error",
        error: { code: "UNAVAILABLE", message: "brain lens unavailable", ref: "AIVO-LENS" },
      } as Result<BrainLens>),
  );

export function capabilityOf(lens: BrainLens | null, fieldId: string): LensCapability {
  if (!lens) return "hidden";
  const row = lens.scope.fields.find((f) => f.id === fieldId);
  return row?.capability ?? "hidden";
}
