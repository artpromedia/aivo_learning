import { describe, expect, it } from "vitest";
import { badgeCount, displayName, displayNameFor, initialsFrom, shortNameFrom } from "./index";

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

describe("displayNameFor", () => {
  it("prefers a trimmed person name over email", () => {
    expect(displayNameFor({ name: "  Sarah Hill ", email: "sarah.k@x.org" })).toBe("Sarah Hill");
  });

  it("derives a capitalized first email token when the name is an id", () => {
    expect(displayNameFor({ name: "ppl-alvarez", email: "sarah.k@x.org" })).toBe("Sarah");
    expect(displayNameFor({ name: "550e8400-e29b-41d4-a716-446655440000", email: "sarah.k@x.org" })).toBe("Sarah");
  });

  it("does not display a name equal to the user id", () => {
    expect(displayNameFor({ name: "user-123", userId: "user-123" })).toBeNull();
  });

  it("keeps a human name when it differs from the user id by case", () => {
    expect(displayNameFor({ name: "Liam", userId: "liam" })).toBe("Liam");
  });

  it("rejects prefixed slugs, UUIDs, and long hex identifiers", () => {
    expect(displayNameFor({ name: "ppl-alvarez" })).toBeNull();
    expect(displayNameFor({ name: "550e8400-e29b-41d4-a716-446655440000" })).toBeNull();
    expect(displayNameFor({ name: "a1b2c3d4e5" })).toBeNull();
  });

  it("rejects an exact case-sensitive user id", () => {
    expect(displayNameFor({ name: "liam", userId: "liam" })).toBeNull();
  });

  it("returns null when no non-id display value exists", () => {
    expect(displayNameFor({})).toBeNull();
    expect(displayNameFor({ name: " ", email: "1234@x.org" })).toBeNull();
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
