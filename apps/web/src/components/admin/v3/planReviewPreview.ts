import { validSchoolData } from "@/lib/admin-dashboard/sources/overview-validation";
import type { SchoolOverview, OverviewSourceEnvelope } from "@/lib/api";
import type { SchoolCaseloadWire } from "@/lib/api/iepCanonical";
import type { Result } from "@/lib/contracts/types";

export type Review = NonNullable<SchoolOverview["upcomingIepReviews"]>[number];
type Windows = NonNullable<SchoolOverview["iepWindows"]>;
type Source = Pick<OverviewSourceEnvelope, "state" | "readAt" | "snapshotAt">;
export type QueueData = {
  rows: Review[];
  windows: Pick<Windows, "reviewsOverdue" | "reviewsDue7" | "reviewsDue30" | "reviewsDue120">;
  source: Source;
  roster?: SchoolCaseloadWire;
};

export function failed(error?: Result<unknown>["error"]): Result<QueueData> {
  return { status: "error", error };
}

// Both workspace versions use the same validation and disclosure boundary.
// Preserve totals separately from the limited list and discard extra fields.
export function projectReviewPreview(
  source: Source,
  activeIepGoals: SchoolOverview["activeIepGoals"],
  windows: SchoolOverview["iepWindows"],
  rows: SchoolOverview["upcomingIepReviews"],
  roster?: SchoolCaseloadWire,
): Result<QueueData> {
  const { state, readAt, snapshotAt } = source;
  if (state === "permission_limited" || state === "not_configured") {
    return failed({ code: state, message: "" });
  }
  if (
    state === "unavailable" ||
    !rows ||
    !windows ||
    windows.windowDays !== 120 ||
    !validSchoolData("schoolIep", { activeIepGoals, windows, upcomingReviews: rows }) ||
    windows.reviewsDue7 > windows.reviewsDue30 ||
    windows.reviewsDue30 > windows.reviewsDue120 ||
    rows.length > windows.reviewsOverdue + windows.reviewsDue120 ||
    (state === "empty" && (rows.length || windows.reviewsOverdue || windows.reviewsDue120)) ||
    rows.some(
      (r) =>
        !r.learnerId ||
        !r.learnerName.trim() ||
        typeof r.reviewDate !== "string" ||
        !Number.isFinite(Date.parse(r.reviewDate)),
    )
  )
    return failed();
  const { reviewsOverdue, reviewsDue7, reviewsDue30, reviewsDue120 } = windows;
  return {
    status: "success",
    data: {
      source: { state, readAt, snapshotAt },
      rows: rows.map(({ learnerId, learnerName, reviewDate, daysUntilReview, overdue }) => ({
        learnerId,
        learnerName,
        reviewDate,
        daysUntilReview,
        overdue,
      })),
      windows: { reviewsOverdue, reviewsDue7, reviewsDue30, reviewsDue120 },
      roster,
    },
  };
}
