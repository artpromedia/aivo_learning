import { describe, expect, it } from "vitest";
import { privateRequestPath, privateRequestReturn } from "./request-link";
const token = "A".repeat(43);
describe("assessment request link and sign-out continuation", () => {
  it("retains the same opaque request for the next signed-in person", () => {
    expect(privateRequestReturn(privateRequestPath(token))).toBe(
      "/assessment-request/" + token,
    );
  });
  it.each([
    "//elsewhere.test/path",
    "/parent/home",
    "/assessment-request/..",
    "/assessment-request/short",
    "/assessment-request/" + token + "?next=elsewhere",
    "/assessment-request/" + token + "#learner",
    "/assessment-request/" + token + "%2f..",
    undefined,
  ])("rejects an unrelated continuation", (candidate) => {
    expect(privateRequestReturn(candidate)).toBeNull();
  });
});
