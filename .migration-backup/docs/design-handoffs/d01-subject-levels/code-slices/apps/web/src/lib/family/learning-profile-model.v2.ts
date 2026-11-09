/**
 * View-model helpers for the four-area Learning Profile. Pure functions, unit-tested.
 * Invariants (extend `learning-profile-model.ts` 1–4):
 *  5. A point renders only from a calibrated contract (calibration "point" + finite uncertainty + artifact). Otherwise degrade.
 *  6. A missing ELA subdomain is null — never the sibling's value.
 *  7. Exactly four Discovery areas, fixed order; unknown keys are dropped (warned), never rendered.
 *  8. Staleness and coverage come from server fields only.
 */
import {
  DISCOVERY_AREA_ORDER,
  isDiscoveryAreaKey,
  type CoverageState,
  type DiscoveryArea,
  type DiscoveryAreaKey,
  type DiscoveryBundle,
  type ElaSubdomainKey,
  type FamilyAcademicPlacementV2,
  type FamilyLearningProfileViewV2,
} from "@/lib/api/family-learning-profile.v2";

export type Precision =
  | { kind: "point"; value: number; uncertainty: number; testOnly: boolean }
  | { kind: "band"; label: string }
  | { kind: "none" };

export function precisionFor(p: FamilyAcademicPlacementV2 | null | undefined): Precision {
  if (!p) return { kind: "none" };
  const u = p.estimate?.uncertainty;
  const artifact = p.calibrationArtifact;
  const artifactOk = !!artifact && !!artifact.artifactId && (artifact.scope === "test_only" || !!artifact.approvedAt);
  const exact = (p as { exactGradeEquivalent?: unknown }).exactGradeEquivalent;
  if (p.calibration === "point" && typeof exact === "number" && Number.isFinite(exact) && typeof u === "number" && Number.isFinite(u) && artifactOk) {
    return { kind: "point", value: exact, uncertainty: u, testOnly: artifact.scope === "test_only" };
  }
  const band = (p as { bandLabel?: unknown }).bandLabel;
  if (typeof band === "string" && band.trim()) return { kind: "band", label: band.trim() };
  return { kind: "none" };
}

/** Server-authored display string or null. Numbers are accepted only for point placements (they are scale values). */
export function asDisplay(v: unknown, precision: Precision): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number" && Number.isFinite(v) && precision.kind === "point") return v.toFixed(1);
  return null;
}

export function isStale(p: FamilyAcademicPlacementV2 | null | undefined): boolean {
  return p?.evidence?.stale === true;
}

export function placementFor(view: Pick<FamilyLearningProfileViewV2, "academicPlacements">, subjectKey: string): FamilyAcademicPlacementV2 | null {
  return view.academicPlacements.find((p) => (p as { subjectKey?: string }).subjectKey === subjectKey) ?? null;
}

export interface SubdomainRow { key: ElaSubdomainKey; placement: FamilyAcademicPlacementV2 | null }
/** Always both rows; a missing subdomain stays null (invariant 6). */
export function elaSubdomainRows(view: Pick<FamilyLearningProfileViewV2, "academicPlacements">): SubdomainRow[] {
  return (["reading", "writing"] as const).map((key) => ({ key, placement: placementFor(view, key) }));
}

export function areaTiles(discovery: DiscoveryBundle | null | undefined): DiscoveryArea[] {
  const byKey = new Map<DiscoveryAreaKey, DiscoveryArea>();
  for (const a of discovery?.areas ?? []) {
    if (isDiscoveryAreaKey(a.key)) byKey.set(a.key, a);
    else if (process.env.NODE_ENV !== "production") console.warn(`[learning-profile] ignoring non-baseline Discovery area "${String(a.key)}"`);
  }
  return DISCOVERY_AREA_ORDER.map((key) => byKey.get(key) ?? { key, state: "not_started" as CoverageState });
}

export function coverageFor(discovery: DiscoveryBundle | null | undefined, key: DiscoveryAreaKey): CoverageState {
  return areaTiles(discovery).find((a) => a.key === key)?.state ?? "not_started";
}

/** "n of 4 areas" — only usable evidence counts; science/social studies can never contribute. */
export function discoveryCoverageCount(discovery: DiscoveryBundle | null | undefined): number {
  return areaTiles(discovery).filter((a) => a.state === "sufficient" || a.state === "provisional").length;
}

/** Pre-P01 fallback: infer tile states from placement presence only. Never marks Speech/SEL complete. */
export function legacyAreaTiles(view: Pick<FamilyLearningProfileViewV2, "academicPlacements">): DiscoveryArea[] {
  const has = (k: string) => !!placementFor(view, k);
  return [
    { key: "math", state: has("math") ? "provisional" : "not_started" },
    { key: "ela", state: has("ela") || has("reading") || has("writing") ? "provisional" : "not_started" },
    { key: "speech", state: "not_started" },
    { key: "sel", state: "not_started" },
  ];
}
