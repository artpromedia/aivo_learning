/**
 * Customer-admin page state (F12/F17), the customer twin of the control
 * plane's section state. Every summary (StatStrip) and list (AdminDataGrid)
 * on a page reports its read here. The page-wide view — worst freshness and
 * ONE failure banner with Retry — spans all of them; whether a summary's
 * figures may render is keyed per source: a failed read blanks the KPIs only
 * when it declares the same `sourceId`. A source without an id falls back to
 * page-level behaviour (any failure blanks it, and its own failure blanks
 * every summary).
 *
 * Unknown is not zero: nothing here ever produces a number — it only decides
 * whether a number the caller already holds may be shown.
 */
export type AdminFreshness = "live" | "stale" | "partial" | "estimated" | "unavailable";

export type AdminSourceStatus = "loading" | "ready" | "failed";

export interface AdminSectionSource {
  id: string;
  /** Provenance key of the read (e.g. "district · learners"); undefined = page-level. */
  sourceId?: string;
  kind: "summary" | "list";
  status: AdminSourceStatus;
  /** Freshness of the settled read; ignored while loading, forced to `unavailable` on failure. */
  freshness: AdminFreshness;
}

export interface AdminSectionView {
  /** Worst freshness across settled sources; null until something settles. */
  freshness: AdminFreshness | null;
  /** At least one source failed — the page explains it once, with a retry. */
  failed: boolean;
  /** Every reporting source failed (the whole page is unreadable). */
  allFailed: boolean;
  /** Figures for the requested source may render. */
  kpisAvailable: boolean;
}

const RANK: Record<AdminFreshness, number> = { live: 0, estimated: 1, stale: 2, partial: 3, unavailable: 4 };

export function worstFreshness(levels: readonly AdminFreshness[]): AdminFreshness | null {
  let worst: AdminFreshness | null = null;
  for (const level of levels) if (worst == null || RANK[level] > RANK[worst]) worst = level;
  return worst;
}

export function sourceFreshness(source: AdminSectionSource): AdminFreshness | null {
  if (source.status === "loading") return null;
  return source.status === "failed" ? "unavailable" : source.freshness;
}

/** Whether a failed read blanks figures derived from `sourceId`. */
export function failureAffects(failed: AdminSectionSource, sourceId: string | undefined): boolean {
  return sourceId == null || failed.sourceId == null || failed.sourceId === sourceId;
}

/**
 * Compose the page's sources. `forSourceId` is the caller's own source id
 * (undefined = page-level); it only changes `kpisAvailable`.
 */
export function composeAdminSection(
  sources: readonly AdminSectionSource[],
  forSourceId?: string,
): AdminSectionView {
  const failures = sources.filter((s) => s.status === "failed");
  const settled = sources.map(sourceFreshness).filter((f): f is AdminFreshness => f != null);
  return {
    freshness: worstFreshness(settled),
    failed: failures.length > 0,
    allFailed: sources.length > 0 && failures.length === sources.length,
    kpisAvailable: !failures.some((f) => failureAffects(f, forSourceId)),
  };
}
