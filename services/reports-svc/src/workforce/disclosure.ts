import type { MetricId } from "./metric-catalog.js";
export interface ReleasedCell {
  metricId: MetricId;
  status: "released" | "unavailable" | "suppressed" | "no_eligible_observations";
  value?: number;
  unit?: string;
}
type CellEvidence = {
  metricId?: unknown; complete?: unknown; protectedSubjects?: unknown; numeratorSubjects?: unknown;
  complementSubjects?: unknown; eligibleUnits?: unknown; value?: unknown; unit?: unknown;
};
const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const units = new Set(["count","ratio","scale-points","days","hours","USD","EUR","GBP","CAD","AUD"]);
/** Copy only the allowlisted DTO. Raw contributor counts, even in metadata, never leave this module. */
export function projectCells(raw: unknown, allowed: readonly MetricId[], minDistinct: number): ReleasedCell[] {
  if (!Number.isSafeInteger(minDistinct) || minDistinct < 10) throw new Error("Invalid publication floor");
  const items: CellEvidence[] = Array.isArray(raw) ? raw.filter(x => x && typeof x === "object") : [];
  return allowed.map(metricId => {
    const matching = items.filter(x => x.metricId === metricId);
    const cell = matching[0];
    if (matching.length !== 1 || cell.complete !== true || !count(cell.protectedSubjects) ||
        !count(cell.numeratorSubjects) || !count(cell.complementSubjects) || !count(cell.eligibleUnits) ||
        cell.numeratorSubjects > cell.protectedSubjects || cell.complementSubjects > cell.protectedSubjects) {
      return {metricId, status:"unavailable"};
    }
    if (cell.protectedSubjects < minDistinct ||
        (cell.numeratorSubjects > 0 && cell.numeratorSubjects < minDistinct) ||
        (cell.complementSubjects > 0 && cell.complementSubjects < minDistinct)) {
      return {metricId, status:"suppressed"};
    }
    if (cell.eligibleUnits === 0) return {metricId, status:"no_eligible_observations"};
    if (typeof cell.value !== "number" || !Number.isFinite(cell.value) ||
        typeof cell.unit !== "string" || !units.has(cell.unit)) return {metricId,status:"unavailable"};
    return {metricId,status:"released",value:cell.value,unit:cell.unit};
  });
}
