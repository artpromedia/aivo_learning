import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/config";

describe("correction notice translations", () => {
  it("provides localized notice copy for every supported web locale", () => {
    const keys = [
      "eyebrow",
      "title",
      "loading",
      "notAvailable",
      "notFound",
      "unavailable",
      "whatChanged",
      "savedWork",
      "skills",
      "before",
      "after",
      "noSkillReceipts",
      "skillRecomputed",
      "skillReviewRequired",
      "skillRetracted",
      "skillUpdated",
      "notAffected",
      "reviewPending",
      "updated",
    ];
    for (const locale of locales) {
      const catalog = JSON.parse(
        readFileSync(
          path.join(process.cwd(), "messages", `${locale}.json`),
          "utf8",
        ),
      );
      for (const key of keys)
        expect(
          catalog.correctionNotice?.[key],
          `${locale}: correctionNotice.${key}`,
        ).toBeTruthy();
      expect(catalog.correctionNotice).not.toHaveProperty("nextCheck");
    }
  });
});
