import type { Result } from "@/lib/contracts/types";
import type { CorrectionExplanation } from "@/lib/contracts/corrections";
import { viaService } from "./wire/transport";

function unavailable(): Promise<Result<CorrectionExplanation>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNAVAILABLE",
      message: "Correction explanations are unavailable.",
      ref: "AIVO-CORRECTIONS-503",
    },
  });
}

export function getCorrectionExplanation(
  incidentId: string,
  learnerId: string,
): Promise<Result<CorrectionExplanation>> {
  return viaService<CorrectionExplanation, CorrectionExplanation>(
    "learning",
    `/api/learning/corrections/incidents/${encodeURIComponent(incidentId)}/explanation?learnerId=${encodeURIComponent(learnerId)}`,
    (wire) => wire,
    unavailable,
  );
}
