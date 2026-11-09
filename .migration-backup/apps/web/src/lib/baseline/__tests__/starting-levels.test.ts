import { describe, expect, it } from "vitest";
import { startingLevels } from "../startingLevels";
import type { BaselinePlacement } from "@/lib/api/baseline-new";

const row = (p: Partial<BaselinePlacement>): BaselinePlacement => ({
  subjectKey: "math", tutorSlug: "nova", status: "placed", deliveryBand: "3", confidence: 0.8, itemsSeen: 6, ...p,
});

describe("startingLevels (FX01)", () => {
  it("maps each BX02 status to one card per tutor", () => {
    const out = startingLevels([
      row({}),
      row({ subjectKey: "coding", tutorSlug: "pixel", status: "not_measured", deliveryBand: "5" }),
      row({ subjectKey: "writing", tutorSlug: "quill", status: "insufficient_items", deliveryBand: "5" }),
      row({ subjectKey: "social", tutorSlug: "harmony", status: "observation", deliveryBand: null }),
      row({ subjectKey: "speech", tutorSlug: null, status: "not_measured", deliveryBand: null }),
    ]);
    expect(out).toEqual([
      { tutorSlug: "nova", kind: "placed", band: "3", status: "placed" },
      { tutorSlug: "pixel", kind: "finding", band: null, status: "not_measured" },
      { tutorSlug: "quill", kind: "finding", band: null, status: "insufficient_items" },
      { tutorSlug: "harmony", kind: "observation", band: null, status: "observation" },
    ]);
  });

  it("a multi-subject tutor starts at its lowest placed band", () => {
    const out = startingLevels([
      row({ subjectKey: "science", tutorSlug: "sage", deliveryBand: "4" }),
      row({ subjectKey: "social_studies", tutorSlug: "sage", deliveryBand: "2" }),
    ]);
    expect(out).toEqual([{ tutorSlug: "sage", kind: "placed", band: "2", status: "placed" }]);
  });

  it("earlyDone keeps only placed rows; the rest find their level in the first lesson", () => {
    const out = startingLevels(
      [row({}), row({ subjectKey: "social", tutorSlug: "harmony", status: "observation", deliveryBand: null })],
      { earlyDone: true },
    );
    expect(out.map((r) => r.kind)).toEqual(["placed", "finding"]);
  });

  it("a placed row without a usable band is not shown as a level", () => {
    expect(startingLevels([row({ deliveryBand: "band-3" })])[0]?.kind).toBe("finding");
  });
});
