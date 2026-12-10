import { describe, expect, it } from "vitest";
import type { CustomerAdminScope, KpiView } from "@/lib/admin-dashboard/types";
import { directReviews, homeLabels, learningLimitations, validHomeScope } from "./model";

const district: CustomerAdminScope = {
  kind: "organization",
  tenantId: "tenant",
  orgKind: "district",
  displayName: null,
};
const campus: CustomerAdminScope = { ...district, kind: "school", schoolId: "campus" };
const caseload: CustomerAdminScope = { ...campus, kind: "caseload" };

describe("Home role and source boundaries", () => {
  it.each([
    ["district_admin", district],
    ["school_admin", campus],
    ["sped_lead", caseload],
  ] as const)("allows %s only for its verified scope", (role, valid) => {
    for (const scope of [district, campus, caseload]) {
      expect(validHomeScope({ role, scope })).toBe(scope === valid);
    }
    expect(validHomeScope({ role, scope: { ...valid, tenantId: "" } })).toBe(false);
    expect(validHomeScope({ role, scope: { ...valid, orgKind: "nonprofit" } })).toBe(false);
    expect(validHomeScope({ role, scope: { ...valid, orgKind: "foundation" } })).toBe(false);
  });

  it("does not render a fallback campus after a denied selection", () => {
    expect(validHomeScope({ role: "school_admin", scope: { ...campus, schoolId: undefined } })).toBe(false);
    expect(validHomeScope({ role: "sped_lead", scope: { ...caseload, schoolId: undefined } })).toBe(false);
  });

  const windows: NonNullable<KpiView["reviewWindows"]> = {
    due30: 14,
    overdue: 0,
    reviewMethod: "schoolIep",
  };
  const review = { id: "iep-reviews", state: "ok", reviewWindows: windows } as const;
  it("preserves directly reported counts including a verified zero", () => {
    expect(directReviews(review)).toEqual(windows);
    expect(directReviews({ ...review, state: "stale" })).toEqual(windows);
  });

  it.each(["permission_limited", "not_configured", "unavailable", "estimated"] as const)(
    "ignores any stale payload attached to %s",
    (state) => {
      expect(directReviews({ ...review, state })).toBeNull();
    },
  );

  it("does not backfill a suppressed or invalid cell", () => {
    expect(directReviews({ ...review, state: "partial", reviewWindows: undefined })).toBeNull();
    expect(directReviews({ ...review, reviewWindows: { ...windows, due30: NaN } })).toBeNull();
    expect(directReviews({ ...review, reviewWindows: { ...windows, overdue: -1 } })).toBeNull();
    expect(directReviews({ ...review, id: "roster-health" })).toBeNull();
  });

  it("localizes each unavailable learning definition", () => {
    for (const locale of ["ar", "fr", "de", "pt", "zh", "ja", "ko", "hi", "es", "en"]) {
      const labels = homeLabels(locale);
      for (const [measure, reason] of learningLimitations) {
        expect(labels[measure]).toBeTruthy();
        expect(labels[reason]).toBeTruthy();
      }
    }
    expect(homeLabels("ar-QA")).toEqual(homeLabels("ar"));
    expect(homeLabels("unsupported")).toEqual(homeLabels("en"));
  });
});
