/**
 * Maintenance helpers for the pipeline (K-T2) and the repository check.
 *
 * - `markStale` lowers a variant to `stale` when its English changed. It
 *   changes `status` and nothing else: never the text, never the reviewer.
 * - `reviewWrites` lists every variant a run marked reviewed or gave a
 *   reviewer it did not have, so a pipeline run can prove it set no
 *   reviewer and marked nothing reviewed. Only the review console writes
 *   those fields. Re-drafting a stale text clears its reviewer, which is
 *   allowed. K-T4: it also lists an item's placement block that became
 *   `reviewed` or gained a reviewer, and a per-locale calibration that was
 *   recorded.
 */
import type { ContentUnit, FieldVariant, PlacementItemState, VariantFile } from "../types.js";

/** The `path` a placement-block review write is reported under. */
export const PLACEMENT_PATH = "$placement";

export interface StaleChange {
  unitId: string;
  path: string;
  from: FieldVariant["status"];
}

/**
 * Return a copy of `file` in which every non-stale variant whose
 * `sourceHash` no longer matches the current English is `stale`.
 * Variants of unknown units or paths are left as they are (the validator
 * reports them as orphans).
 */
export function markStale(
  file: VariantFile,
  units: ReadonlyMap<string, ContentUnit>,
): { file: VariantFile; changes: StaleChange[] } {
  const changes: StaleChange[] = [];
  const out: VariantFile = { ...file, units: {} };
  for (const [unitId, unitVariants] of Object.entries(file.units)) {
    const unit = units.get(unitId);
    const hashes = new Map(unit?.fields.map((f) => [f.path, f.sourceHash]) ?? []);
    const fields: Record<string, FieldVariant> = {};
    for (const [path, variant] of Object.entries(unitVariants.fields)) {
      const current = hashes.get(path);
      if (current !== undefined && variant.status !== "stale" && variant.sourceHash !== current) {
        fields[path] = { ...variant, status: "stale" };
        changes.push({ unitId, path, from: variant.status });
      } else {
        fields[path] = variant;
      }
    }
    out.units[unitId] = { ...unitVariants, fields };
  }
  return { file: out, changes };
}

export interface ReviewWrite {
  locale: string;
  unitId: string;
  path: string;
  detail: string;
}

/**
 * Compare two versions of the variant files and list every variant that
 * became `reviewed`, or whose `reviewer` / `reviewedAt` was set to a new
 * value. Clearing them (a stale text replaced by a new machine draft) is
 * not a review write. A machine pipeline run must return an empty list.
 */
export function reviewWrites(before: readonly VariantFile[], after: readonly VariantFile[]): ReviewWrite[] {
  const key = (locale: string, domain: string, unitId: string, path: string) => `${locale}\u0000${domain}\u0000${unitId}\u0000${path}`;
  const previous = new Map<string, FieldVariant>();
  for (const file of before) {
    for (const [unitId, unit] of Object.entries(file.units)) {
      for (const [path, variant] of Object.entries(unit.fields)) previous.set(key(file.locale, file.domain, unitId, path), variant);
    }
  }
  const previousPlacement = new Map<string, PlacementItemState>();
  for (const file of before) {
    for (const [unitId, unit] of Object.entries(file.units)) {
      if (unit.placement) previousPlacement.set(key(file.locale, file.domain, unitId, PLACEMENT_PATH), unit.placement);
    }
  }
  const writes: ReviewWrite[] = [];
  for (const file of after) {
    for (const [unitId, unit] of Object.entries(file.units)) {
      // K-T4: the item-level placement review and the per-locale calibration
      // are written only by the review console and the reviewed calibration
      // step, never by a pipeline run.
      if (unit.placement) {
        const old = previousPlacement.get(key(file.locale, file.domain, unitId, PLACEMENT_PATH));
        const p = unit.placement;
        if (p.reviewState === "reviewed" && old?.reviewState !== "reviewed") {
          writes.push({ locale: file.locale, unitId, path: PLACEMENT_PATH, detail: `placement became reviewed (was ${old?.reviewState ?? "absent"})` });
        } else if (
          (p.reviewer !== null && p.reviewer !== (old?.reviewer ?? null)) ||
          (p.reviewedAt !== null && p.reviewedAt !== (old?.reviewedAt ?? null)) ||
          (p.reviewedUnitHash !== null && p.reviewedUnitHash !== (old?.reviewedUnitHash ?? null))
        ) {
          writes.push({ locale: file.locale, unitId, path: PLACEMENT_PATH, detail: "placement reviewer, reviewedAt or reviewedUnitHash set" });
        }
        if (p.calibration.status === "calibrated" && JSON.stringify(p.calibration) !== JSON.stringify(old?.calibration ?? null)) {
          writes.push({ locale: file.locale, unitId, path: `${PLACEMENT_PATH}.calibration`, detail: "a per-locale calibration was recorded" });
        }
      }
      for (const [path, variant] of Object.entries(unit.fields)) {
        const old = previous.get(key(file.locale, file.domain, unitId, path));
        const wasReviewed = old?.status === "reviewed";
        if (variant.status === "reviewed" && !wasReviewed) {
          writes.push({ locale: file.locale, unitId, path, detail: `status became reviewed (was ${old?.status ?? "absent"})` });
        } else if (
          (variant.reviewer !== null && variant.reviewer !== (old?.reviewer ?? null)) ||
          (variant.reviewedAt !== null && variant.reviewedAt !== (old?.reviewedAt ?? null))
        ) {
          writes.push({ locale: file.locale, unitId, path, detail: "reviewer or reviewedAt set" });
        }
      }
    }
  }
  return writes;
}
