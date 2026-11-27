import { describe, expect, it } from "vitest";

import { checkSubjectResponse } from "../subject-checkers.js";

const mathEquivalent = (answer: string, expected: string) =>
  checkSubjectResponse({ kind: "math_equivalence", accept: [expected] }, answer).outcome === "met";

describe("math equivalence (symbolic, not string match)", () => {
  it("accepts equivalent fractions, decimals, percents, mixed numbers and expressions", () => {
    expect(mathEquivalent("3/4", "0.75")).toBe(true);
    expect(mathEquivalent("75%", "3/4")).toBe(true);
    expect(mathEquivalent("1 1/2", "3/2")).toBe(true);
    expect(mathEquivalent("2(x+3)", "2x + 6")).toBe(true);
    expect(mathEquivalent("2x + 5", "2x + 6")).toBe(false);
    expect(mathEquivalent("−5", "-5")).toBe(true);
  });

  it("names the misconception behind a wrong answer", () => {
    const add = { kind: "math_equivalence", accept: ["3/4"], operands: ["1/2", "1/4"], operation: "add" } as const;
    expect(checkSubjectResponse(add, "2/6").misconception).toBe("added_denominators");
    expect(checkSubjectResponse({ kind: "math_equivalence", accept: ["-5"] }, "5").misconception).toBe("sign_error");
    expect(checkSubjectResponse({ kind: "math_equivalence", accept: ["4"] }, "1/4").misconception).toBe("reciprocal");
    expect(checkSubjectResponse({ kind: "math_equivalence", accept: ["0.35"] }, "3.5").misconception).toBe("place_value");
    const simplest = checkSubjectResponse({ kind: "math_equivalence", accept: ["3/4"], simplest: true }, "6/8");
    expect(simplest).toMatchObject({ outcome: "not_met", misconception: "not_simplified" });
    expect(simplest.feedback.right).toBeTruthy();
    expect(checkSubjectResponse(add, " ").outcome).toBe("blank");
    expect(checkSubjectResponse(add, "three quarters").outcome).toBe("outside_rubric");
  });
});

describe("science claim-evidence-reasoning", () => {
  const spec = { kind: "science_cer", claimTerms: ["dissolves faster", "faster"], evidence: [42, 95], conceptTerms: ["particles", "energy"] } as const;
  it("meets a full CER and points at the first missing part otherwise", () => {
    expect(checkSubjectResponse(spec, "Sugar dissolves faster in hot water. It took 42 seconds hot and 95 cold, because the particles move with more energy.").outcome).toBe("met");
    expect(checkSubjectResponse(spec, "Sugar dissolves faster in hot water.").misconception).toBe("missing_evidence");
    expect(checkSubjectResponse(spec, "It dissolves faster: 42 seconds versus 95.").misconception).toBe("missing_reasoning");
  });
});

describe("ELA text evidence", () => {
  const passage = "Maya wrapped the injured bird in her scarf and carried it all the way home.";
  const spec = { kind: "ela_evidence", passage, claimTerms: ["kind", "caring"] } as const;
  it("requires a claim, a quote from the passage and the reasoning that links them", () => {
    expect(checkSubjectResponse(spec, "Maya is caring. She \"wrapped the injured bird in her scarf\", which shows she looks after others.").outcome).toBe("met");
    expect(checkSubjectResponse(spec, "Maya is caring because she helps.").misconception).toBe("missing_text_evidence");
  });
});

describe("code, rhythm and world languages", () => {
  it("checks traced program output line by line", () => {
    expect(checkSubjectResponse({ kind: "code_output", expected: "1\n2\n3" }, "1\n2\n3").outcome).toBe("met");
    expect(checkSubjectResponse({ kind: "code_output", expected: "1\n2\n3" }, "1\n2").misconception).toBe("loop_count");
  });
  it("checks a rhythm against the target and names an offset start", () => {
    expect(checkSubjectResponse({ kind: "rhythm_pattern", target: [1, 0, 1, 1] }, [1, 0, 1, 1]).outcome).toBe("met");
    expect(checkSubjectResponse({ kind: "rhythm_pattern", target: [1, 0, 1, 1] }, [1, 1, 0, 1]).misconception).toBe("offset_start");
  });
  it("accepts the phrase and flags missing accents or the wrong article", () => {
    const spec = { kind: "language_acceptance", accept: ["¿Cómo estás?", "la mesa"] } as const;
    expect(checkSubjectResponse(spec, "cómo estás").outcome).toBe("met");
    expect(checkSubjectResponse(spec, "como estas").misconception).toBe("missing_accents");
    expect(checkSubjectResponse(spec, "el mesa").misconception).toBe("article_agreement");
  });
});

describe("every checker returns a structured misconception code and a revision prompt", () => {
  const cases = [
    [{ kind: "math_equivalence", accept: ["3/4"] }, "5/9", "3/4"],
    [{ kind: "science_cer", claimTerms: ["sinks"], evidence: [12], conceptTerms: ["density"] }, "It sinks.", "It sinks because the mass of 12 g gives it a higher density than water."],
    [{ kind: "ela_evidence", passage: "The fox ran into the dark woods to hide.", claimTerms: ["hide"] }, "The fox wanted to hide.", "The fox wanted to hide. The text says \"ran into the dark woods to hide\". This shows it was scared."],
    [{ kind: "code_output", expected: "1\n2\n3" }, "1\n3\n3", "1\n2\n3"],
    [{ kind: "rhythm_pattern", target: [1, 0, 1, 1] }, [1, 1, 0, 0], [1, 0, 1, 1]],
    [{ kind: "language_acceptance", accept: ["buenos días"] }, "hola", "buenos días"],
  ] as const;
  it.each(cases)("%o", (spec, wrong, right) => {
    const missed = checkSubjectResponse(spec as never, wrong as never);
    expect(missed.outcome).toBe("not_met");
    expect(missed.misconception).toMatch(/^[a-z_]+$/);
    expect(missed.revisionPrompt).toBeTruthy();
    const met = checkSubjectResponse(spec as never, right as never);
    expect(met.outcome).toBe("met");
    expect(met.misconception).toBeNull();
    expect(met.revisionPrompt).toBeNull();
  });
});
