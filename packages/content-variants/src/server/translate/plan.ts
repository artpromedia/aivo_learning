/**
 * What a run drafts, and in what order (K-T2 steps 5 and 6).
 *
 * A unit is drafted only when its English review is recorded and passed,
 * its marking is confirmed where K-T1 requires it, and some translatable
 * field lacks a current variant in some target locale. Work per locale is
 * the fields with no variant, a stale one, or one whose `sourceHash` no
 * longer matches the English: a re-run never touches a field whose English
 * is unchanged. The queue goes wave by wave (the day of the English review
 * record, oldest first), then by domain order and unit id.
 */
import { CONTENT_DOMAINS, TARGET_LOCALES, type ContentDomain, type ContentUnit, type UnitVariants } from "../../types.js";
import type { SupportedLocale } from "@aivo/i18n-contract";

/** Where a unit's English review stands, as the repository records it. */
export interface EnglishReview {
  /** `unrecorded`: the layer records no English review at all (lessons, scenes). */
  status: "reviewed" | "not_reviewed" | "unrecorded";
  /** The review record's day (YYYY-MM-DD): the wave. */
  wave: string | null;
  /** What the status was read from, e.g. `graph:ccss-math-k`, `item-review:baseline-core@v2.0.0`. */
  evidence: string | null;
}

export const SKIP_REASONS = [
  "english_review_unrecorded",
  "english_not_reviewed",
  "marking_incomplete",
  "no_translatable_fields",
  "current",
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

export interface PlannedUnit {
  unit: ContentUnit;
  review: EnglishReview;
  skip: SkipReason | null;
  /** Per target locale: the field paths to draft. */
  work: Partial<Record<SupportedLocale, string[]>>;
}

export interface TranslationPlan {
  queue: PlannedUnit[];
  skipped: PlannedUnit[];
  counts: Record<SkipReason, number>;
  /** Units queued per wave, in queue order. */
  waves: Array<{ wave: string; units: number }>;
}

/** Translatable fields of `unit` that need a draft given its variants in one locale. */
export function fieldsNeedingDraft(unit: ContentUnit, variants: UnitVariants | undefined): string[] {
  const out: string[] = [];
  for (const field of unit.fields) {
    if (field.role !== "translatable") continue;
    const variant = variants?.fields[field.path];
    if (!variant || variant.status === "stale" || variant.sourceHash !== field.sourceHash) out.push(field.path);
  }
  return out;
}

const UNDATED = "undated";

export function planTranslation(args: {
  units: Iterable<ContentUnit>;
  review: (unit: ContentUnit) => EnglishReview;
  variants: (locale: SupportedLocale, domain: ContentDomain, unitId: string) => UnitVariants | undefined;
  domains?: readonly ContentDomain[];
  locales?: readonly SupportedLocale[];
}): TranslationPlan {
  const domains = new Set(args.domains ?? CONTENT_DOMAINS);
  const locales = args.locales ?? TARGET_LOCALES;
  const counts = Object.fromEntries(SKIP_REASONS.map((r) => [r, 0])) as Record<SkipReason, number>;
  const queue: PlannedUnit[] = [];
  const skipped: PlannedUnit[] = [];
  for (const unit of args.units) {
    if (!domains.has(unit.domain)) continue;
    const review = args.review(unit);
    const entry: PlannedUnit = { unit, review, skip: null, work: {} };
    if (review.status === "unrecorded") entry.skip = "english_review_unrecorded";
    else if (review.status !== "reviewed") entry.skip = "english_not_reviewed";
    else if (!unit.draftable) entry.skip = "marking_incomplete";
    else if (!unit.fields.some((f) => f.role === "translatable")) entry.skip = "no_translatable_fields";
    else {
      for (const locale of locales) {
        const paths = fieldsNeedingDraft(unit, args.variants(locale, unit.domain, unit.unitId));
        if (paths.length > 0) entry.work[locale] = paths;
      }
      if (Object.keys(entry.work).length === 0) entry.skip = "current";
    }
    if (entry.skip) {
      counts[entry.skip] += 1;
      skipped.push(entry);
    } else {
      queue.push(entry);
    }
  }
  const order = (d: ContentDomain) => CONTENT_DOMAINS.indexOf(d);
  queue.sort((a, b) => {
    const wa = a.review.wave ?? UNDATED;
    const wb = b.review.wave ?? UNDATED;
    if (wa !== wb) return wa === UNDATED ? 1 : wb === UNDATED ? -1 : wa < wb ? -1 : 1;
    return order(a.unit.domain) - order(b.unit.domain) || (a.unit.unitId < b.unit.unitId ? -1 : a.unit.unitId > b.unit.unitId ? 1 : 0);
  });
  const waves: TranslationPlan["waves"] = [];
  for (const entry of queue) {
    const wave = entry.review.wave ?? UNDATED;
    const last = waves[waves.length - 1];
    if (last && last.wave === wave) last.units += 1;
    else waves.push({ wave, units: 1 });
  }
  return { queue, skipped, counts, waves };
}
