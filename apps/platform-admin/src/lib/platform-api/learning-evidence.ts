export interface EvidenceSummary {
  generatedAt: string;
  sourceAsOf: string | null;
  dataQuality: { totalEvents: number; excludedIncompleteCohort: number; weeksObserved: number; sampleSizeWarning: boolean };
}
export type EvidenceRead = { status: "success"; data: EvidenceSummary } | { status: "error"; reason: "forbidden" | "unavailable" };
export async function getLearningEvidence(): Promise<EvidenceRead> {
  try {
    const res = await fetch("/api/bff/admin/api/admin-svc/platform/learning-evidence?days=42", { cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok) return { status: "error", reason: res.status === 403 ? "forbidden" : "unavailable" };
    const data = await res.json() as EvidenceSummary;
    if (!data || typeof data.generatedAt !== "string" || !data.dataQuality ||
      ![data.dataQuality.totalEvents, data.dataQuality.excludedIncompleteCohort, data.dataQuality.weeksObserved].every(v => typeof v === "number" && Number.isFinite(v) && v >= 0) ||
      (data.sourceAsOf !== null && typeof data.sourceAsOf !== "string")) {
      return { status: "error", reason: "unavailable" };
    }
    return { status: "success", data };
  } catch {
    return { status: "error", reason: "unavailable" };
  }
}
