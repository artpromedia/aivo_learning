import { describe, expect, it } from "vitest";
import {
  HOMEWORK_DOMAIN_CATALOG,
  resolveHomeworkStudioDomainStrict,
  selectHomeworkModelCard,
} from "./homeworkStudioModel";

describe("homework studio model disclosure", () => {
  it("keeps catalog model prompts hidden until disclosure is verified", () => {
    for (const domain of HOMEWORK_DOMAIN_CATALOG) {
      expect(selectHomeworkModelCard({ domain, problemText: domain.studioTitle })).toEqual({
        kind: "neutral",
        cue: "Which part can you start?",
      });
    }
  });

  it("fails closed for solved fraction, heat-transfer, and inference prompts", () => {
    const cases = [
      { subject: "math", problemText: "Add 1/2 and 1/6" },
      { subject: "science", problemText: "Explain why ice melts faster on metal than on wood" },
      { subject: "ela", problemText: "Maya takes an umbrella when the sky is dark. What can you infer?" },
    ];
    for (const item of cases) {
      const domain = resolveHomeworkStudioDomainStrict(item);
      expect(selectHomeworkModelCard({ domain, problemText: item.problemText })).toEqual({
        kind: "neutral",
        cue: "Which part can you start?",
      });
    }
  });

  it("fails closed for unknown subjects and unrelated skills", () => {
    const math = resolveHomeworkStudioDomainStrict({ subject: "math" });
    expect(selectHomeworkModelCard({ domain: math, problemText: "Find the slope of this line" }).kind).toBe("neutral");
    expect(resolveHomeworkStudioDomainStrict({ subject: "unknown subject" })).toBeNull();
    expect(selectHomeworkModelCard({ domain: null, problemText: "Try this" })).toEqual({
      kind: "neutral",
      cue: "Which part can you start?",
    });
  });

  it("requires explicit verification, a matching skill, and no shared problem content", () => {
    const math = HOMEWORK_DOMAIN_CATALOG.find((domain) => domain.domainKey === "math")!;
    const verified = {
      ...math,
      parallelModel: {
        ...math.parallelModel,
        disclosureVerified: true,
        skillTags: ["coded"],
        parallelPrompt: "Balance both parts",
        steps: ["Use an unknown value"],
      },
    };
    expect(selectHomeworkModelCard({ domain: verified, problemText: "Solve this coded puzzle" }).kind).toBe("example");
    const overlapping = {
      ...verified,
      parallelModel: { ...verified.parallelModel, parallelPrompt: "Practice with 1/2" },
    };
    expect(selectHomeworkModelCard({ domain: overlapping, problemText: "Solve this coded puzzle with 1/2" }).kind).toBe("neutral");
    expect(selectHomeworkModelCard({ domain: math, problemText: "Solve this equation" }).kind).toBe("neutral");
  });
});
