/**
 * M07 — an unmeasured outcome must never wear an evidentiary badge.
 *
 * The /trust/evidence page renders <EvidenceChip level={area.level} /> for
 * every area. Before this fix, "Academic outcome effects" said "Not yet
 * measured" in its body but carried level "capability", so the page showed a
 * green Capability-evidence chip on an outcome we have not measured. These
 * tests read the shipped locale copy and fail if any area whose body admits it
 * is not yet measured claims a substantive evidence level, and confirm the
 * honest `not_measured` level exists and is labeled.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MESSAGES = path.join(process.cwd(), "messages");
const SUBSTANTIVE = new Set([
  "capability",
  "customer_observation",
  "pilot_finding",
  "independent_evaluation",
  "causal_result",
]);
// Locale-specific renderings of "not yet measured" that mark an unmeasured area.
const NOT_MEASURED_HINT =
  /not yet measured|aún no medido|pas encore mesuré|noch nicht gemessen|ainda não medido|尚未测量|未測定|아직 측정되지 않음|لم يُقَس بعد|अभी मापा नहीं गया/i;

const locales = fs
  .readdirSync(MESSAGES)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""));

describe("trust/evidence areas label unmeasured outcomes honestly", () => {
  for (const loc of locales) {
    it(`${loc}: no unmeasured area carries a substantive evidence level`, () => {
      const m = JSON.parse(fs.readFileSync(path.join(MESSAGES, `${loc}.json`), "utf8"));
      const areas = m?.marketing?.gtm?.trustEvidence?.areas as
        | { title: string; body: string; level: string }[]
        | undefined;
      if (!areas) return; // locale without this page section — nothing to assert
      for (const area of areas) {
        if (NOT_MEASURED_HINT.test(area.body)) {
          expect(
            SUBSTANTIVE.has(area.level),
            `${loc}: "${area.title}" admits it is not yet measured but claims evidence level "${area.level}"`,
          ).toBe(false);
          expect(area.level).toBe("not_measured");
        }
      }
    });

    it(`${loc}: the not_measured evidence level has a label`, () => {
      const m = JSON.parse(fs.readFileSync(path.join(MESSAGES, `${loc}.json`), "utf8"));
      const label = m?.marketing?.evidence?.level?.not_measured;
      expect(typeof label).toBe("string");
      expect((label as string).length).toBeGreaterThan(0);
    });
  }
});

describe("English academic-outcome row specifically", () => {
  it("is present and marked not_measured", () => {
    const m = JSON.parse(fs.readFileSync(path.join(MESSAGES, "en.json"), "utf8"));
    const areas = m.marketing.gtm.trustEvidence.areas as { title: string; level: string }[];
    const academic = areas.find((a) => /academic/i.test(a.title));
    expect(academic).toBeTruthy();
    expect(academic!.level).toBe("not_measured");
  });
});
