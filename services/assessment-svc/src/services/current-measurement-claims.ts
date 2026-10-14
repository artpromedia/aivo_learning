import { subjectMeasurementSchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  canonicalSubjectKey,
  normalizeGradeBand,
  resolveGradePrecision,
  resolveMeasurementClaimDetail,
} from "@aivo/scoring";
import { loadPinnedScaleArtifacts } from "./scale-artifacts.js";

/** Historical revisions stay immutable; every current wire rechecks governance. */
export async function withCurrentMeasurementClaims<
  T extends { academicPlacements: unknown },
>(
  db: any,
  revision: T,
  enrolledGrade: string | null,
  now = new Date(),
): Promise<T> {
  const pins = await loadPinnedScaleArtifacts(db, process.env, { now });
  const enrolledBand = normalizeGradeBand(enrolledGrade) ?? "K";
  const placements = revision.academicPlacements;
  if (
    !placements ||
    typeof placements !== "object" ||
    Array.isArray(placements)
  )
    return revision;
  const current: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(placements)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      current[key] = value;
      continue;
    }
    const p = value as Record<string, any>;
    const parsed = subjectMeasurementSchema.safeParse(p.measurement);
    if (
      !parsed.success ||
      parsed.data.subjectKey !== canonicalSubjectKey(key)
    ) {
      // A legacy label without independent measurement lineage is not precision.
      const { claim: _claim, measurement: _measurement, ...legacy } = p;
      current[key] = {
        ...legacy,
        calibration: p.calibration === "point" ? "band" : p.calibration,
        exactGradeEquivalent: null,
        precisionMethod: null,
        cutScoreVersion: null,
        precisionReason: "no_artifact",
      };
      continue;
    }
    const m = parsed.data;
    const artifact = pins.bySubject.get(m.subjectKey) ?? null;
    const context = { ...m.lineage, contentLanguage: "en", now };
    const estimate = {
      ...m,
      kernelVersion: m.lineage.kernelVersion,
      estimatorVersion: m.lineage.estimatorVersion,
    };
    const claim = resolveMeasurementClaimDetail({
      estimate,
      artifact,
      context,
      enrolledBand,
    }).claim;
    const precision =
      m.theta === null
        ? null
        : resolveGradePrecision({
            subjectKey: m.subjectKey,
            theta: m.theta,
            independentItemCount: m.independentCount,
            enrolledBand,
            standardError: m.standardError,
            distinctSkills: m.distinctSkills,
            floorBound: m.floorBound,
            ceilingBound: m.ceilingBound,
            converged: m.converged,
            kernelVersion: m.lineage.kernelVersion,
            estimatorVersion: m.lineage.estimatorVersion,
            artifact,
            context,
          });
    current[key] = {
      ...p,
      calibration: precision?.calibration ?? "band",
      bandLabel: precision?.bandLabel ?? null,
      exactGradeEquivalent: precision?.exactGrade ?? null,
      precisionReason: precision?.reason ?? "no_evidence",
      precisionMethod: precision?.method ?? null,
      cutScoreVersion: precision?.cutScoreVersion ?? null,
      claim,
      measurement: { ...m, claim },
    };
  }
  return { ...revision, academicPlacements: current };
}
