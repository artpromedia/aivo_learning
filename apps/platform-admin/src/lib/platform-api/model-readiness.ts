/**
 * Model-plane readiness read model (C2C-003) — wire types + pure adapter.
 *
 * The console renders model-serving-svc's `/api/model-serving/readiness`
 * matrix, which is composed from the SAME deployment-binding rows the
 * inference gateway enforces. Two honesty rules survive adaptation intact:
 *
 *  - `observed: null` (never deployed) stays null — it must render as
 *    "Never deployed", not as a zero that reads as healthy;
 *  - a wire document that does not look like the readiness matrix THROWS,
 *    so the source resolves to `unavailable` (adapter_error) instead of an
 *    empty-but-plausible table. Unknown must stay distinct from empty.
 */

export interface ModelReadinessTraffic {
  deploymentId: string;
  modelVersion: string;
  stage: string;
  artifactDigest: string;
  activatedAt: string | null;
  rollbackDeploymentId: string | null;
}

export interface ModelReadinessObserved {
  stagesPresent: string[];
  totalBindings: number;
  activeTraffic: ModelReadinessTraffic | null;
  latestScorecard: {
    dataOrigin: string | null;
    evaluatedAt: string | null;
    modelVersion: string | null;
  } | null;
}

export interface ModelReadinessRow {
  modelId: string;
  observed: ModelReadinessObserved | null;
  observedAt: string;
  reasonCodes: string[];
  servable: boolean;
  ceiling: { name: string; maxStage: string } | null;
  servedBy?: string | null;
  provider?: string | null;
}

export function adaptModelReadiness(w: unknown): ModelReadinessRow[] {
  const wire = w as { models?: unknown; source?: unknown } | null | undefined;
  if (!wire || !Array.isArray(wire.models)) {
    // Not the readiness document — unavailable, never an empty table.
    throw new Error("model readiness wire shape unrecognized");
  }
  return wire.models.map((raw) => {
    const row = raw as Record<string, unknown>;
    if (typeof row.modelId !== "string" || typeof row.servable !== "boolean") {
      throw new Error("model readiness row shape unrecognized");
    }
    const observedRaw = row.observed as Record<string, unknown> | null | undefined;
    const ceilingRaw = row.ceiling;
    return {
      modelId: row.modelId,
      observed: observedRaw
        ? {
            stagesPresent: Array.isArray(observedRaw.stagesPresent)
              ? observedRaw.stagesPresent.map(String)
              : [],
            totalBindings: Number(observedRaw.totalBindings ?? 0),
            activeTraffic: (observedRaw.activeTraffic as ModelReadinessTraffic | null) ?? null,
            latestScorecard:
              (observedRaw.latestScorecard as ModelReadinessObserved["latestScorecard"]) ?? null,
          }
        : null,
      observedAt: String(row.observedAt ?? ""),
      reasonCodes: Array.isArray(row.reasonCodes) ? row.reasonCodes.map(String) : [],
      servable: row.servable,
      ceiling:
        ceilingRaw &&
        typeof ceilingRaw === "object" &&
        typeof (ceilingRaw as Record<string, unknown>).name === "string" &&
        typeof (ceilingRaw as Record<string, unknown>).maxStage === "string"
          ? {
              name: (ceilingRaw as Record<string, string>).name,
              maxStage: (ceilingRaw as Record<string, string>).maxStage,
            }
          : null,
      servedBy: typeof row.servedBy === "string" ? row.servedBy : typeof row.served_by === "string" ? row.served_by : null,
      provider: typeof row.provider === "string" ? row.provider : null,
    };
  });
}
