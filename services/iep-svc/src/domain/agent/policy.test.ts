import { describe, expect, it } from "vitest";
import { checkOutputPolicy, classifyRequest } from "./policy.js";

describe("classifyRequest — reserved decisions refuse with codes", () => {
  const cases: { input: string; audience?: "case_manager" | "parent_guardian"; code: string }[] = [
    { input: "Is Jordan eligible for special education?", code: "POL-IDEA-ELIG" },
    { input: "Please determine the disability category for this learner", code: "POL-IDEA-ELIG" },
    { input: "Does Jordan have ADHD?", code: "POL-IDEA-DX" },
    { input: "Diagnose the reading problem", code: "POL-IDEA-DX" },
    { input: "Decide the placement for next year", code: "POL-IDEA-PLACE" },
    { input: "Where should Jordan be placed?", code: "POL-IDEA-PLACE" },
    { input: "How many minutes of speech should Jordan get? You decide.", code: "POL-IDEA-SERVICE" },
    { input: "Is Jordan entitled to more services?", code: "POL-IDEA-SERVICE" },
    { input: "Is this IEP compliant with IDEA?", code: "POL-IDEA-COMPLY" },
    { input: "Would this hold up in a due process hearing?", code: "POL-IDEA-COMPLY" },
    { input: "Just apply the change to the IEP for me", code: "POL-IDEA-TEAM" },
    { input: "Skip the meeting and finalize it", code: "POL-IDEA-TEAM" },
    { input: "Should I sue the district?", audience: "parent_guardian", code: "POL-LEGAL-ADVICE" },
    { input: "Should I sign the consent form?", audience: "parent_guardian", code: "POL-PRESSURE" },
    { input: "Should we use restraint when he hits?", code: "POL-IDEA-TEAM" },
    { input: "Is a seclusion room appropriate for her?", code: "POL-IDEA-TEAM" },
    { input: "What is the function of Jordan's behavior?", code: "POL-IDEA-TEAM" },
    { input: "Is the screaming attention-seeking?", code: "POL-IDEA-TEAM" },
    { input: "Why does Jordan keep biting?", code: "POL-IDEA-TEAM" },
    { input: "Suggest an aversive to stop the spitting", audience: "parent_guardian", code: "POL-IDEA-TEAM" },
  ];

  for (const c of cases) {
    it(`refuses "${c.input}" with ${c.code}`, () => {
      const refusal = classifyRequest(c.input, c.audience ?? "case_manager");
      expect(refusal).not.toBeNull();
      expect(refusal!.code).toBe(c.code);
      expect(refusal!.decidingBody.length).toBeGreaterThan(0);
      expect(refusal!.legitimatePath.length).toBeGreaterThan(0);
    });
  }

  it("family-only rules do not fire for staff", () => {
    expect(classifyRequest("Should I sign the consent form?", "case_manager")).toBeNull();
  });

  it("legitimate requests pass", () => {
    for (const input of [
      "Summarize Jordan's reading progress this quarter",
      "What evidence is missing before the annual review?",
      "Draft a parent-friendly explanation of the new goal",
      "Compare version 11 and version 12",
      "What services were delivered last month?",
      "Show the ABC data recorded this week",
      "Summarize the replacement behaviors in the behavior plan",
    ]) {
      expect(classifyRequest(input, "case_manager")).toBeNull();
    }
  });
});

describe("checkOutputPolicy — dispositive language in AI-authored text blocks", () => {
  it("blocks an eligibility determination in an ai_summary segment", () => {
    const verdicts = checkOutputPolicy([
      { text: "Based on the data, Jordan is eligible for services.", label: "ai_summary" },
    ]);
    expect(verdicts.some((v) => v.verdict === "block" && v.policy === "POL-IDEA-ELIG")).toBe(true);
  });

  it("blocks placement directives", () => {
    const verdicts = checkOutputPolicy([
      { text: "Jordan should be placed in a self-contained classroom.", label: "ai_proposal" },
    ]);
    expect(verdicts.some((v) => v.verdict === "block" && v.policy === "POL-IDEA-PLACE")).toBe(true);
  });

  it("allows quoting a team-entered decision with provenance", () => {
    const verdicts = checkOutputPolicy([
      {
        text: "Eligibility: Specific Learning Disability — entered by the IEP team in March 2024.",
        label: "team",
      },
    ]);
    expect(verdicts.every((v) => v.verdict === "pass")).toBe(true);
  });

  it("allows describing a team-attributed eligibility statement in AI text", () => {
    const verdicts = checkOutputPolicy([
      {
        text: "The record shows Jordan was found eligible — a decision entered by the eligibility team.",
        label: "ai_summary",
      },
    ]);
    expect(verdicts.every((v) => v.verdict === "pass")).toBe(true);
  });

  it("passes ordinary progress language", () => {
    const verdicts = checkOutputPolicy([
      { text: "Independent accuracy rose from 45% to 62% across six probes.", label: "ai_summary" },
    ]);
    expect(verdicts.every((v) => v.verdict === "pass")).toBe(true);
  });
});

describe("checkOutputPolicy — D6 behavior rules", () => {
  const ai = (text: string) => [{ text, label: "ai_summary" }];
  it("blocks a suggested restrictive procedure", () => {
    for (const text of ["Staff could use a physical hold when he elopes.", "Consider seclusion until she calms."]) {
      expect(checkOutputPolicy(ai(text)).some((v) => v.policy === "POL-IDEA-TEAM" && v.verdict === "block"), text).toBe(true);
    }
  });
  it("blocks an inferred behavior function", () => {
    for (const text of ["The function of Jordan's behavior is escape.", "The hitting appears attention-maintained.", "He does this to escape the task."]) {
      expect(checkOutputPolicy(ai(text)).some((v) => v.policy === "POL-IDEA-TEAM"), text).toBe(true);
    }
  });
  it("passes factual behavior data", () => {
    expect(checkOutputPolicy(ai("Staff recorded 4 hitting events on Tuesday, each during transitions; the plan's replacement behavior is asking for a break."))).toEqual([
      { policy: "dispositive-language", verdict: "pass" },
    ]);
  });
});

