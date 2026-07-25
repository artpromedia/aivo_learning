import { describe, expect, it } from "vitest";
import { badgeCount, displayName, initialsFrom, shortNameFrom } from "./index";

describe("initialsFrom", () => {
  it("takes first + last initial for Latin names", () => {
    expect(initialsFrom("Sarah Hill")).toBe("SH");
    expect(initialsFrom("  david   reyes ")).toBe("DR");
    expect(initialsFrom("María del Carmen Ruiz")).toBe("MR");
  });

  it("gives a single-name user one letter", () => {
    expect(initialsFrom("Prince")).toBe("P");
  });

  it("uses one glyph for CJK names", () => {
    expect(initialsFrom("李明")).toBe("李");
    expect(initialsFrom("山田 太郎")).toBe("山");
    expect(initialsFrom("김민준")).toBe("김");
  });

  it("counts a grapheme cluster as one character", () => {
    expect(initialsFrom("Åsa Ödegård")).toBe("ÅÖ");
  });

  it("returns empty for nothing usable, never a placeholder persona", () => {
    expect(initialsFrom("")).toBe("");
    expect(initialsFrom("   ")).toBe("");
    expect(initialsFrom(null)).toBe("");
    expect(initialsFrom(undefined)).toBe("");
  });
});

describe("shortNameFrom", () => {
  it("returns the first token", () => {
    expect(shortNameFrom("Sarah Hill")).toBe("Sarah");
    expect(shortNameFrom("Grandma Lee")).toBe("Grandma");
  });
  it("is empty when there is no name", () => {
    expect(shortNameFrom(undefined)).toBe("");
  });
});

describe("displayName", () => {
  it("takes the first non-blank candidate", () => {
    expect(displayName(null, "", "  ", "Liam Hill")).toBe("Liam Hill");
  });

  it("returns null rather than inviting an id fallback", () => {
    expect(displayName(undefined, null, "")).toBeNull();
  });
});

describe("badgeCount", () => {
  it("hides zero and caps at 99+", () => {
    expect(badgeCount(0)).toBeNull();
    expect(badgeCount(-3)).toBeNull();
    expect(badgeCount(7)).toBe("7");
    expect(badgeCount(120)).toBe("99+");
  });
});
