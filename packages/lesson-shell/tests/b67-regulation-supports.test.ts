/**
 * B6.7 (Gate B, regulation-supports delivery): a profile's `first_then` and
 * `visual_timer` regulation supports reach the RenderProfile as the two
 * learner-safe booleans the widgets read, with brain-svc parity through the
 * shared fixture tests/fixtures/support-profile-projection.json (read by
 * services/brain-svc/tests/test_b67_regulation_supports.py too).
 * `null` in the fixture means the flag is absent from the profile.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { deriveAdaptationProfile, renderFlagForAccommodation, supportProfileAccommodations } from "../src/adaptation.js";
import { renderProfileSchema } from "../src/types.js";

interface ProjectionCase {
  id: string;
  supportProfile: unknown;
  accommodations: string[];
  renderFlags: Record<string, boolean | null>;
}

const fixture = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/support-profile-projection.json"), "utf8"),
) as { cases: ProjectionCase[] };

function derive(supportProfile: unknown) {
  return deriveAdaptationProfile({ learnerTenantId: "t", tutorSlug: "nova", brain: null, supportProfile: supportProfile as never });
}

describe("B6.7 projection (parity fixture)", () => {
  it.each(fixture.cases.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    expect(supportProfileAccommodations(c.supportProfile)).toEqual(c.accommodations);
    const rp = derive(c.supportProfile).renderProfile as Record<string, unknown>;
    for (const [flag, value] of Object.entries(c.renderFlags)) {
      if (value === null) expect(rp[flag], flag).toBeUndefined();
      else expect(rp[flag], flag).toBe(value);
    }
  });
});

describe("B6.7 RenderProfile wire", () => {
  it("the stored tokens turn on the widget flags", () => {
    expect(renderFlagForAccommodation("first_then")).toBe("firstThen");
    expect(renderFlagForAccommodation("Visual timer")).toBe("visualTimer");
  });

  it("the schema carries the two booleans and keeps them optional", () => {
    const rp = derive({ regulation: { supports: ["first_then", "visual_timer"] } }).renderProfile;
    const parsed = renderProfileSchema.parse(JSON.parse(JSON.stringify(rp)));
    expect(parsed).toMatchObject({ firstThen: true, visualTimer: true });
    const without = renderProfileSchema.parse(JSON.parse(JSON.stringify(derive(null).renderProfile)));
    expect("firstThen" in without).toBe(false);
    expect("visualTimer" in without).toBe(false);
  });

  it("no raw accommodation token or clinical term travels: the chips stay as they were", () => {
    const on = derive({ regulation: { supports: ["first_then", "visual_timer"] } }).renderProfile;
    expect(on.supports).toEqual(derive(null).renderProfile.supports);
  });
});
