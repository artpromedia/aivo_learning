import { describe, it, expect } from "vitest";
import {
  buildPlanReviewsQueueViewModel,
  matchesPlanReviewFilter,
  parsePlanReviewFilter,
  parsePlanReviewSort,
  type PlanReviewFilter,
  type UpcomingIepReviewRow,
} from "../plan-reviews-queue";
import { buildRebuiltSchoolHomeViewModel } from "../school-home";
import { buildRebuiltSpedHomeViewModel } from "../sped-home";
import type { SchoolSourceBag } from "../../sources/school";
import type { CustomerAdminScope } from "../../types";

const READ_AT = "2026-12-16T00:00:00.000Z";

const SAMPLE_REVIEWS: UpcomingIepReviewRow[] = [
  { learnerId: "l-over-2", learnerName: "Maya Patel", reviewDate: "2026-12-10", daysUntilReview: -6, overdue: true },
  { learnerId: "l-over-1", learnerName: "Jordan Lee", reviewDate: "2026-12-15", daysUntilReview: -1, overdue: true },
  { learnerId: "l-due-0", learnerName: "Samira Ortiz", reviewDate: "2026-12-16", daysUntilReview: 0, overdue: false },
  { learnerId: "l-due-7", learnerName: "Caleb Brooks", reviewDate: "2026-12-23", daysUntilReview: 7, overdue: false },
  { learnerId: "l-due-8", learnerName: "Nadia Kim", reviewDate: "2026-12-24", daysUntilReview: 8, overdue: false },
  { learnerId: "l-due-30", learnerName: "Owen Rivera", reviewDate: "2027-01-15", daysUntilReview: 30, overdue: false },
  { learnerId: "l-due-31", learnerName: "Tessa Nguyen", reviewDate: "2027-01-16", daysUntilReview: 31, overdue: false },
];

function okSource(reviews: UpcomingIepReviewRow[]): SchoolSourceBag["schoolIep"] {
  return {
    state: "ok",
    source: "admin-svc · school overview · iep",
    readAt: READ_AT,
    sourceAsOf: READ_AT,
    data: {
      activeIepGoals: 18,
      windows: {
        activeIeps: 18,
        reviewsOverdue: 2,
        reviewsDue7: 2,
        reviewsDue30: 4,
        reviewsDue120: 7,
        windowDays: 30,
      },
      upcomingReviews: reviews,
    },
  };
}

describe("D14 B1.5: plan reviews queue read & tile-count-equals-rows invariant", () => {
  it("each tile count equals the exact number of rows returned under that same filter", () => {
    const baseVm = buildPlanReviewsQueueViewModel({
      schoolIep: okSource(SAMPLE_REVIEWS),
      filter: "all",
      readAt: READ_AT,
    });
    expect(baseVm.state).toBe("ok");
    expect(baseVm.tiles.map((t) => [t.key, t.count])).toEqual([
      ["all", 7],
      ["overdue", 2],
      ["due7", 2],
      ["due30", 4],
    ]);

    for (const tile of baseVm.tiles) {
      const filteredVm = buildPlanReviewsQueueViewModel({
        schoolIep: okSource(SAMPLE_REVIEWS),
        filter: tile.key as PlanReviewFilter,
        readAt: READ_AT,
      });
      expect(filteredVm.rows.length).toBe(tile.count);
      expect(filteredVm.rows.every((r) => matchesPlanReviewFilter(r, tile.key))).toBe(true);
    }
  });

  it("preserves tile-count === filtered-rows invariant when a search term is applied", () => {
    const vm = buildPlanReviewsQueueViewModel({
      schoolIep: okSource(SAMPLE_REVIEWS),
      filter: "all",
      search: "2026-12",
      readAt: READ_AT,
    });
    for (const tile of vm.tiles) {
      const filtered = buildPlanReviewsQueueViewModel({
        schoolIep: okSource(SAMPLE_REVIEWS),
        filter: tile.key,
        search: "2026-12",
        readAt: READ_AT,
      });
      expect(filtered.rows.length).toBe(tile.count);
    }
  });

  it("shows learner names on the authorized queue page while keeping them absent from school & SPED home previews", () => {
    const queueVm = buildPlanReviewsQueueViewModel({
      schoolIep: okSource(SAMPLE_REVIEWS),
      filter: "overdue",
      readAt: READ_AT,
    });
    expect(queueVm.rows.map((r) => r.learnerName)).toEqual(["Maya Patel", "Jordan Lee"]);

    const scope: CustomerAdminScope = {
      kind: "school",
      tenantId: "t-1",
      schoolId: "s-1",
      orgKind: "district",
      displayName: "Oak Elementary",
    };
    const bag: SchoolSourceBag = { schoolIep: okSource(SAMPLE_REVIEWS) };
    const schoolHome = buildRebuiltSchoolHomeViewModel({ scope, bag, period: "30d", readAt: READ_AT });
    const spedHome = buildRebuiltSpedHomeViewModel({
      scope: { ...scope, kind: "caseload" },
      bag,
      period: "30d",
      readAt: READ_AT,
    });
    const homeJson = JSON.stringify({ schoolHome, spedHome });
    for (const r of SAMPLE_REVIEWS) {
      expect(homeJson).not.toContain(r.learnerName);
    }
  });

  it("handles empty, unavailable, and permission_limited states without fabricating counts", () => {
    const emptyVm = buildPlanReviewsQueueViewModel({
      schoolIep: okSource([]),
      readAt: READ_AT,
    });
    expect(emptyVm.state).toBe("empty");
    expect(emptyVm.tiles.every((t) => t.count === 0)).toBe(true);

    const unavailableVm = buildPlanReviewsQueueViewModel({
      schoolIep: { state: "unavailable", source: "admin-svc · school overview · iep", readAt: READ_AT, data: null },
      readAt: READ_AT,
    });
    expect(unavailableVm.state).toBe("unavailable");
    expect(unavailableVm.tiles.every((t) => t.count === null)).toBe(true);
    expect(unavailableVm.rows).toEqual([]);

    const deniedVm = buildPlanReviewsQueueViewModel({
      schoolIep: { state: "permission_limited", source: "admin-svc · school overview · iep", readAt: READ_AT, data: null },
      readAt: READ_AT,
    });
    expect(deniedVm.state).toBe("permission_limited");
    expect(deniedVm.tiles.every((t) => t.count === null)).toBe(true);
  });

  it("parses filter and sort query params fail-closed to defaults", () => {
    expect(parsePlanReviewFilter("overdue")).toBe("overdue");
    expect(parsePlanReviewFilter("bogus")).toBe("all");
    expect(parsePlanReviewSort("learner_asc")).toBe("learner_asc");
    expect(parsePlanReviewSort("bogus")).toBe("due_asc");
  });
});
