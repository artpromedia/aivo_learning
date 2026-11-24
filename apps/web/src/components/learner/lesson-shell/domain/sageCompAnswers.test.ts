import { describe, expect, it } from "vitest";
import { buildSageCompResponse, sageCompQuestionId } from "./sageCompAnswers";

describe("SAGE-COMP answer contract", () => {
  it("uses the scorer's question index when the payload has no explicit id", () => {
    const id = sageCompQuestionId({ q: "Where was the seed?" }, 0);
    expect(id).toBe("0");
    expect(buildSageCompResponse("reading-comprehension", { [id]: "Under the soil" })).toEqual({
      construct: "reading-comprehension",
      answers: { "0": "Under the soil" },
    });
  });

  it("preserves authored question ids", () => {
    expect(sageCompQuestionId({ id: "seed-question" }, 2)).toBe("seed-question");
  });
});
