/**
 * D14 B1.5 — Plan reviews queue read & view model.
 *
 * Supplies the server-authorized plan-reviews queue behind
 * `/admin/school/sped/reviews` (one click from the School and SPED rebuilt
 * home queues, which omit learner names per Condition 8).
 *
 * Every count tile (`all`, `overdue`, `due7`, `due30`) is computed from the
 * exact same `matchesPlanReviewFilter` predicate that filters `rows`, so a
 * tile's count always equals the rows returned under the same filter.
 */

import type { SessionData } from "@/lib/auth/session";
import { readSchoolSources, type SchoolSourceBag } from "../sources/school";
import type { SchoolOverview } from "@/lib/api";

export type PlanReviewFilter = "all" | "overdue" | "due7" | "due30";
export type PlanReviewSort = "due_asc" | "due_desc" | "learner_asc";

export type UpcomingIepReviewRow = NonNullable<SchoolOverview["upcomingIepReviews"]>[number];

export interface PlanReviewQueueRow {
  id: string;
  learnerId: string;
  learnerName: string;
  reviewDate: string;
  daysUntilReview: number;
  overdue: boolean;
  status: "overdue" | "due_soon" | "upcoming";
  href: string;
}

export interface PlanReviewCountTile {
  key: PlanReviewFilter;
  label: string;
  count: number | null;
  href: string;
  active: boolean;
}

export interface PlanReviewsQueueViewModel {
  state: "ok" | "empty" | "unavailable" | "permission_limited";
  source: string;
  readAt: string;
  sourceAsOf: string | null;
  activeFilter: PlanReviewFilter;
  sort: PlanReviewSort;
  search: string;
  tiles: readonly PlanReviewCountTile[];
  rows: readonly PlanReviewQueueRow[];
  totalUnfiltered: number | null;
}

const PLAN_REVIEW_FILTERS: readonly { key: PlanReviewFilter; label: string; href: string }[] = [
  { key: "all", label: "All reviews", href: "/admin/school/sped/reviews" },
  { key: "overdue", label: "Overdue", href: "/admin/school/sped/reviews?filter=overdue" },
  { key: "due7", label: "Due in 7 days", href: "/admin/school/sped/reviews?filter=due7" },
  { key: "due30", label: "Due in 30 days", href: "/admin/school/sped/reviews?filter=due30" },
];

export function parsePlanReviewFilter(raw: unknown): PlanReviewFilter {
  if (raw === "overdue" || raw === "due7" || raw === "due30") return raw;
  return "all";
}

export function parsePlanReviewSort(raw: unknown): PlanReviewSort {
  if (raw === "due_desc" || raw === "learner_asc") return raw;
  return "due_asc";
}

/** Single predicate shared by both count tiles and filtered queue rows. */
export function matchesPlanReviewFilter(
  row: Pick<UpcomingIepReviewRow, "daysUntilReview" | "overdue">,
  filter: PlanReviewFilter,
): boolean {
  const isOverdue = row.overdue || row.daysUntilReview < 0;
  switch (filter) {
    case "all":
      return true;
    case "overdue":
      return isOverdue;
    case "due7":
      return !isOverdue && row.daysUntilReview <= 7;
    case "due30":
      return !isOverdue && row.daysUntilReview <= 30;
  }
}

function toQueueRow(r: UpcomingIepReviewRow): PlanReviewQueueRow {
  const isOverdue = r.overdue || r.daysUntilReview < 0;
  const status: PlanReviewQueueRow["status"] = isOverdue
    ? "overdue"
    : r.daysUntilReview <= 7
      ? "due_soon"
      : "upcoming";
  return {
    id: `plan-review-${r.learnerId}`,
    learnerId: r.learnerId,
    learnerName: r.learnerName,
    reviewDate: r.reviewDate,
    daysUntilReview: r.daysUntilReview,
    overdue: isOverdue,
    status,
    href: `/admin/school/sped/reviews?learnerId=${encodeURIComponent(r.learnerId)}`,
  };
}

function sortRows(rows: PlanReviewQueueRow[], sort: PlanReviewSort): PlanReviewQueueRow[] {
  const copy = [...rows];
  switch (sort) {
    case "due_desc":
      return copy.sort((a, b) => b.daysUntilReview - a.daysUntilReview || a.learnerName.localeCompare(b.learnerName));
    case "learner_asc":
      return copy.sort((a, b) => a.learnerName.localeCompare(b.learnerName) || a.daysUntilReview - b.daysUntilReview);
    case "due_asc":
    default:
      return copy.sort((a, b) => a.daysUntilReview - b.daysUntilReview || a.learnerName.localeCompare(b.learnerName));
  }
}

export function buildPlanReviewsQueueViewModel(params: {
  schoolIep: SchoolSourceBag["schoolIep"] | undefined;
  filter?: PlanReviewFilter;
  sort?: PlanReviewSort;
  search?: string;
  readAt: string;
}): PlanReviewsQueueViewModel {
  const activeFilter = params.filter ?? "all";
  const sort = params.sort ?? "due_asc";
  const search = (params.search ?? "").trim();
  const src = params.schoolIep;
  const sourceLabel = src?.source ?? "admin-svc · school overview · iep";
  const sourceAsOf = src?.sourceAsOf ?? null;

  if (!src || src.state === "permission_limited") {
    return {
      state: src?.state === "permission_limited" ? "permission_limited" : "unavailable",
      source: sourceLabel,
      readAt: params.readAt,
      sourceAsOf,
      activeFilter,
      sort,
      search,
      tiles: PLAN_REVIEW_FILTERS.map((f) => ({
        key: f.key,
        label: f.label,
        count: null,
        href: f.href,
        active: f.key === activeFilter,
      })),
      rows: [],
      totalUnfiltered: null,
    };
  }

  if (src.state !== "ok" || !src.data || src.data.upcomingReviews === null) {
    return {
      state: "unavailable",
      source: sourceLabel,
      readAt: params.readAt,
      sourceAsOf,
      activeFilter,
      sort,
      search,
      tiles: PLAN_REVIEW_FILTERS.map((f) => ({
        key: f.key,
        label: f.label,
        count: null,
        href: f.href,
        active: f.key === activeFilter,
      })),
      rows: [],
      totalUnfiltered: null,
    };
  }

  const baseRows = src.data.upcomingReviews;
  const needle = search.toLowerCase();
  const searchMatched = needle
    ? baseRows.filter(
        (r) =>
          r.learnerName.toLowerCase().includes(needle) ||
          r.reviewDate.toLowerCase().includes(needle),
      )
    : baseRows;

  // Tiles count the same search-scoped set through the exact same filter predicate.
  const tiles: PlanReviewCountTile[] = PLAN_REVIEW_FILTERS.map((f) => ({
    key: f.key,
    label: f.label,
    count: searchMatched.filter((r) => matchesPlanReviewFilter(r, f.key)).length,
    href: f.href,
    active: f.key === activeFilter,
  }));

  const filtered = sortRows(
    searchMatched.filter((r) => matchesPlanReviewFilter(r, activeFilter)).map(toQueueRow),
    sort,
  );

  return {
    state: baseRows.length === 0 ? "empty" : "ok",
    source: sourceLabel,
    readAt: params.readAt,
    sourceAsOf,
    activeFilter,
    sort,
    search,
    tiles,
    rows: filtered,
    totalUnfiltered: baseRows.length,
  };
}

/**
 * Server-authorized read for the plan reviews queue page. Re-authorizes via
 * `readSchoolSources` on every call; never caches across callers.
 */
export async function readPlanReviewsQueue(
  session: SessionData,
  schoolId: string,
  options: {
    scopeKind?: "school" | "caseload";
    period?: string;
    filter?: PlanReviewFilter;
    sort?: PlanReviewSort;
    search?: string;
    readAt?: string;
  } = {},
): Promise<PlanReviewsQueueViewModel> {
  const bag = await readSchoolSources(
    session,
    schoolId,
    ["schoolIep"],
    options.scopeKind ?? "school",
    options.period ?? "30d",
  );
  return buildPlanReviewsQueueViewModel({
    schoolIep: bag.schoolIep,
    filter: options.filter,
    sort: options.sort,
    search: options.search,
    readAt: options.readAt ?? new Date().toISOString(),
  });
}
