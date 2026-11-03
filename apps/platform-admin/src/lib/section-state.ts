import type { Freshness } from "@/components/ui/FreshnessBadge";

/**
 * Section state (F12). Every summary and list on a page reports here. The
 * page-wide view (worst freshness, one failure banner) spans all of them;
 * whether a summary's figures may render is keyed per source: a failed read
 * blanks the KPIs only when it declares the same `sourceId`. A source with no
 * id falls back to page-level behaviour (any failure on the page blanks it,
 * and its own failure blanks every summary).
 */
export type SectionSourceStatus = "loading" | "ready" | "failed";

export interface SectionSource {
  id: string;
  /** Provenance label of the read (e.g. "admin-svc · tenants"); undefined = page-level. */
  sourceId?: string;
  kind: "summary" | "list";
  status: SectionSourceStatus;
  /** Freshness of the settled read; ignored while loading, forced to `unavailable` on failure. */
  freshness: Freshness;
}

export interface SectionView {
  /** Worst freshness across settled sources; null until something settles. */
  freshness: Freshness | null;
  /** At least one source failed — the page explains it once, with a retry. */
  failed: boolean;
  /** Figures from the requested source may render: false when a failed read shares its source id (or either side declared none). */
  kpisAvailable: boolean;
}

const RANK: Record<Freshness, number> = { live: 0, estimated: 1, stale: 2, partial: 3, unavailable: 4 };

export function worstFreshness(levels: readonly Freshness[]): Freshness | null {
  let worst: Freshness | null = null;
  for (const level of levels) if (worst == null || RANK[level] > RANK[worst]) worst = level;
  return worst;
}

export function sourceFreshness(source: SectionSource): Freshness | null {
  if (source.status === "loading") return null;
  return source.status === "failed" ? "unavailable" : source.freshness;
}

/** Whether a failed read blanks figures derived from `sourceId`. */
export function failureAffects(failed: SectionSource, sourceId: string | undefined): boolean {
  return sourceId == null || failed.sourceId == null || failed.sourceId === sourceId;
}

/**
 * Compose the page's sources. `forSourceId` is the caller's own source id
 * (undefined = page-level); it only changes `kpisAvailable`.
 */
export function composeSection(sources: readonly SectionSource[], forSourceId?: string): SectionView {
  const failures = sources.filter((s) => s.status === "failed");
  const settled = sources.map(sourceFreshness).filter((f): f is Freshness => f != null);
  return {
    freshness: worstFreshness(settled),
    failed: failures.length > 0,
    kpisAvailable: !failures.some((f) => failureAffects(f, forSourceId)),
  };
}
