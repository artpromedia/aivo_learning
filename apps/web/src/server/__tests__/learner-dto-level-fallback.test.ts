/**
 * Aivo redesign D0: the server-side presentation floor
 * (services/family/learner-dto.ts).
 *
 * `functioningLevel` on the wire drives how much support the learner surfaces
 * render. The mapping used to fall back to 1 for any stored value it did not
 * recognize, so a newer enum member, a bad import or a typo in a migration
 * silently handed the learner the DENSEST screen with the FEWEST supports.
 *
 * This suite pins the corrected rule: an unrecognized value is missing
 * information about a child, and missing information resolves to MORE support
 * (SUPPORTED), never to less. The known values are pinned alongside it so the
 * fix cannot be "achieved" by flattening the whole map.
 */
import { describe, it, expect } from "vitest";
import { toLearnerDto } from "../services/family/learner-dto";

const row = (functioningLevel: string) => ({
  id: "l-1",
  firstName: "Wren",
  lastName: "Adeyemi",
  grade: "Grade 3",
  functioningLevel,
  guardianIds: ["p-1"],
});

const input = { hasIep: false, setupComplete: true };

describe("learner DTO: functioning level fallback", () => {
  it("maps every known stored value to its own level", () => {
    expect(toLearnerDto(row("STANDARD"), input).functioningLevel).toBe(1);
    expect(toLearnerDto(row("SUPPORTED"), input).functioningLevel).toBe(2);
    expect(toLearnerDto(row("LOW_VERBAL"), input).functioningLevel).toBe(3);
    expect(toLearnerDto(row("NON_VERBAL"), input).functioningLevel).toBe(4);
    expect(toLearnerDto(row("PRE_SYMBOLIC"), input).functioningLevel).toBe(5);
  });

  it("an UNRECOGNIZED value resolves to SUPPORTED, never to the least supported level", () => {
    for (const unknown of ["", "  ", "standard", "MODERATE", "LEVEL_1", "null", "EMERGING_SYMBOLIC"]) {
      const level = toLearnerDto(row(unknown), input).functioningLevel;
      expect(level).toBe(2);
      // The regression this file exists for: never 1 on an unknown value.
      expect(level).not.toBe(1);
    }
  });

  it("the fallback changes nothing else about the DTO", () => {
    const dto = toLearnerDto(row("SOMETHING_NEW"), { hasIep: true, setupComplete: false });
    expect(dto).toMatchObject({
      id: "l-1",
      firstName: "Wren",
      gradeBand: "3-5",
      status: "active",
      hasIep: true,
      guardianIds: ["p-1"],
    });
  });
});
