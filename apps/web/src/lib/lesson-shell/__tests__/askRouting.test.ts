import { describe, expect, it } from "vitest";
import { looksLikeAnswer } from "../askRouting";

describe("looksLikeAnswer", () => {
  it("flags math and bare-choice answers so they never go silently to chat", () => {
    for (const s of ["1/3", " 1/3 > 1/4 ", "3", "2/4=1/2", "yes", "B", "no."]) expect(looksLikeAnswer(s)).toBe(true);
  });
  it("lets real questions through", () => {
    for (const s of ["why is 1/3 bigger?", "what does denominator mean", "can you show me again", ""]) expect(looksLikeAnswer(s)).toBe(false);
  });
});
