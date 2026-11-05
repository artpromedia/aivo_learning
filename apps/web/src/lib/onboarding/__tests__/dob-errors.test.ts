import { describe, expect, it } from "vitest";
import { dobProblemOf } from "../dob-errors";

describe("dobProblemOf", () => {
  it("reads the typed error from call()", () => {
    expect(dobProblemOf({ code: "INVALID_DATE_OF_BIRTH", detail: "too_old" } as never)).toBe("too_old");
    expect(dobProblemOf({ code: "INVALID_DATE_OF_BIRTH", details: { detail: "in_future" } })).toBe("in_future");
  });
  it("reads the service body viaServiceWrite keeps on details (code re-labelled SVC_400)", () => {
    expect(dobProblemOf({ code: "SVC_400", details: { status: "error", error: { code: "INVALID_DATE_OF_BIRTH", detail: "in_future" } } })).toBe("in_future");
    expect(dobProblemOf({ code: "SVC_400", details: { code: "INVALID_DATE_OF_BIRTH", detail: "too_young" } })).toBe("too_young");
  });
  it("defaults an unknown detail and ignores other errors", () => {
    expect(dobProblemOf({ code: "INVALID_DATE_OF_BIRTH" })).toBe("not_a_date");
    expect(dobProblemOf({ code: "SVC_400", details: { error: { code: "OTHER" } } })).toBeNull();
    expect(dobProblemOf(undefined)).toBeNull();
  });
});
