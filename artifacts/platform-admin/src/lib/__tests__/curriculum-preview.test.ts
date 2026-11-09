/**
 * CC-12 — the curriculum-mapping preview renders the resolver's verdict as
 * itself: a resolved authority with NO seeded district scope is a real
 * answer (edition, language, server-derived coverage), an unresolved verdict
 * surfaces its explicit reason and the languages to choose from, an older
 * district-only answer still renders, and nothing is claimed for absent
 * coverage.
 */
import { describe, expect, it } from "vitest";
import { describeJurisdictionPreview } from "@/lib/platform-api/curriculum-preview";

describe("describeJurisdictionPreview", () => {
  it("renders a resolved authority even when districtId is null", () => {
    const out = describeJurisdictionPreview({
      status: "resolved",
      districtId: null,
      districtName: null,
      authority: { authorityId: "sa-moe", edition: "2023", language: "ar" },
      coverage: { state: "registered", contentServed: false },
    });
    expect(out).toEqual({ result: "no seeded district scope → sa-moe (2023, ar) · coverage registered" });
  });

  it("prefixes the district scope when one resolved", () => {
    const out = describeJurisdictionPreview({
      status: "resolved",
      districtId: "ae-dubai",
      districtName: "Dubai (KHDA)",
      authority: { authorityId: "ae-moe", edition: "2024", language: "en" },
      coverage: { state: "content_grounded" },
    });
    expect(out).toEqual({ result: "Dubai (KHDA) → ae-moe (2024, en) · coverage content_grounded" });
  });

  it("never claims a coverage state the server did not send", () => {
    const out = describeJurisdictionPreview({
      status: "resolved",
      districtId: null,
      authority: { authorityId: "ng-nerdc" },
      coverage: null,
    });
    expect(out).toEqual({ result: "no seeded district scope → ng-nerdc (?, ?) · coverage unknown" });
  });

  it("surfaces the explicit unresolved reason, languages and message", () => {
    const out = describeJurisdictionPreview({
      status: "unresolved",
      reason: "language_selection_required",
      availableLanguages: ["ar", "en"],
      message: "edition ae-moe:2024 is published in ar, en — pass `language`",
      upstreamStatus: 409,
    });
    expect(out).toEqual({
      error:
        "Unresolved: language_selection_required (languages: ar, en) — edition ae-moe:2024 is published in ar, en — pass `language`",
    });
  });

  it("renders an unresolved reason without languages or message", () => {
    expect(describeJurisdictionPreview({ status: "unresolved", reason: "country_unknown", availableLanguages: [] })).toEqual({
      error: "Unresolved: country_unknown",
    });
  });

  it("still renders a pre-CC-12 district-only answer", () => {
    expect(
      describeJurisdictionPreview({ districtId: "us-ca-x", districtName: "X USD", frameworkCode: "US-CCSS", frameworkName: "Common Core" }),
    ).toEqual({ result: "X USD → Common Core (US-CCSS)" });
  });

  it("falls back to the honest empty state for anything else", () => {
    expect(describeJurisdictionPreview(undefined)).toEqual({ error: "No jurisdiction resolved for that location." });
    expect(describeJurisdictionPreview({})).toEqual({ error: "No jurisdiction resolved for that location." });
    // An unresolved body without a reason is not a verdict the panel may echo.
    expect(describeJurisdictionPreview({ status: "unresolved" })).toEqual({ error: "No jurisdiction resolved for that location." });
    // "resolved" without authority pins is not a CC-12 answer.
    expect(describeJurisdictionPreview({ status: "resolved", districtId: null })).toEqual({ error: "No jurisdiction resolved for that location." });
  });
});
