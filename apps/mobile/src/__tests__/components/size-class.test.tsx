/** D06: the width size-class helper (compact <600, regular 600-1023,
 *  expanded >=1024) shared by the lesson shell, entry check, AdaptiveDomain
 *  and CareTeam two-pane switches. */
import { sizeClassFor } from "@mobile/theme";

describe("sizeClassFor", () => {
  it("compact below 600", () => {
    expect(sizeClassFor(0)).toBe("compact");
    expect(sizeClassFor(599)).toBe("compact");
  });
  it("regular 600-1023", () => {
    expect(sizeClassFor(600)).toBe("regular");
    expect(sizeClassFor(1023)).toBe("regular");
  });
  it("expanded at 1024+", () => {
    expect(sizeClassFor(1024)).toBe("expanded");
    expect(sizeClassFor(2000)).toBe("expanded");
  });
});
