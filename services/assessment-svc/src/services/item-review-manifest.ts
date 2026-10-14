import { createHash } from "node:crypto";
import {
  inventoryItemsFromBankJson,
  recomputeImportContentHash,
} from "./bank-inventory.js";
import { canonicalSubjectKey } from "@aivo/scoring";

/** Offline audit only. Authored labels and sample sizes are not field proof. */
export function itemReviewManifest(
  bank: { bankId: string; version: string; items: any[] },
  subjects: readonly string[],
) {
  return {
    version: "item-review-calibration/1",
    bankId: bank.bankId,
    bankVersion: bank.version,
    bankContentHash: recomputeImportContentHash(
      bank.bankId,
      bank.version,
      inventoryItemsFromBankJson(bank as any),
    ),
    parsedDocumentHash: `sha256:${createHash("sha256").update(JSON.stringify(bank)).digest("hex")}`,
    productionQualification: "not_evidenced",
    exposure: {
      counts: "not_collected_in_this_offline_manifest",
      operatorRequirement:
        "Bind actual administrations to bank/version/item; review reuse and coaching exposure before calibration. Do not treat missing counts as zero.",
    },
    uncertainty:
      "Authored IRT values order probes; they do not establish grade precision. Independent evidence plus an applicable approved scale artifact is required.",
    humanSignoff: {
      measurement: "required_not_evidenced",
      fieldCalibration: "required_not_evidenced",
      fairnessDIF: "required_not_evidenced",
    },
    fairnessDIFRequiredGroups: [
      "language",
      "disability/access mode",
      "grade/age",
      "jurisdiction",
      "demographic groups with lawful adequate samples",
    ],
    constructReviewRequired: [
      "blueprint skill and answer semantics",
      "read-aloud versus decoding construct",
      "response-mode equivalence",
      "language and cultural bias",
      "independent versus assisted conditions",
    ],
    coverage: subjects.flatMap((subject) =>
      Array.from({ length: 13 }, (_, g) => {
        const grade = g === 0 ? "K" : String(g);
        const items = bank.items.filter(
          (i) =>
            canonicalSubjectKey(i.subject) === subject &&
            String(i.gradeBand) === grade,
        );
        const difficulty = items.map((i) => i.irt?.b).filter(Number.isFinite);
        const skills = new Set(items.map((i) => i.skillId));
        return {
          subject,
          grade,
          count: items.length,
          distinctSkills: skills.size,
          difficulty: difficulty.length
            ? {
                min: Math.min(...difficulty),
                max: Math.max(...difficulty),
                belowMinusOne: difficulty.filter((b) => b < -1).length,
                minusOneToOne: difficulty.filter((b) => b >= -1 && b <= 1)
                  .length,
                aboveOne: difficulty.filter((b) => b > 1).length,
              }
            : null,
          independentSixItemFloor:
            items.length >= 6 && skills.size >= 2
              ? "quantity_only_not_validation"
              : "insufficient",
          reviewedBlueprint: "operator_must_verify_applicability_and_depth",
        };
      }),
    ),
    items: bank.items.map((i) => ({
      itemKey: i.itemKey,
      subject: canonicalSubjectKey(i.subject),
      bankSubject: i.subject,
      grade: i.gradeBand,
      skillId: i.skillId,
      standardCode: i.standardCode ?? null,
      authoredIrt: i.irt ?? null,
      reportedCalibrationMethod: i.calibrationMethod ?? null,
      reportedSampleSize: i.calibrationSampleSize ?? null,
      calibrationRunId: i.calibrationRunId ?? null,
      fieldCalibrationVerified: false,
      exposureCount: null,
      uncertainty: "not_estimated",
      review: i.review ?? null,
      fairnessDIF: "not_evidenced",
    })),
  };
}
