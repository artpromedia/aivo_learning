import { describe, expect, it } from "vitest";
import type { IepPriorWrittenNotice } from "@aivo/iep-contracts";
import { deterministicPwnNarrative, pwnBlockingIssues, pwnIssuanceIssues } from "./pwn.js";

function completePwn(): IepPriorWrittenNotice {
  return {
    id: "pwn-1",
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    noticeId: "n1",
    action: { kind: "proposed", description: "Amend the reading goal target from 65% to 80%." },
    explanation: "Six probes show independent accuracy above the current criterion.",
    evidenceReliedUpon: [{ evidenceId: "e1", kind: "goal_observation" }],
    proceduralSafeguardsStatement:
      "You are protected by IDEA's procedural safeguards; a copy is enclosed.",
    assistanceResources: ["Parent Training and Information Center: 555-0100"],
    optionsConsidered: [
      { option: "Keep the current target", rejectedReason: "The data shows the criterion is already met." },
    ],
    issuingAgency: "Kennedy Elementary, Unified District",
    language: "en",
    authorId: "u-author",
    reviewerId: "u-reviewer",
    reviewerCountersignedAt: "2026-10-20T00:00:00Z",
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: "2026-10-19T00:00:00Z",
    createdBy: "u-author",
    source: "human_entry",
  };
}

describe("pwnBlockingIssues", () => {
  it("passes a complete PWN", () => {
    expect(pwnBlockingIssues(completePwn())).toHaveLength(0);
  });

  const requiredFields: [string, (p: IepPriorWrittenNotice) => void][] = [
    ["action.description", (p) => (p.action = { kind: "proposed", description: "" })],
    ["explanation", (p) => (p.explanation = " ")],
    ["evidenceReliedUpon", (p) => (p.evidenceReliedUpon = [])],
    ["proceduralSafeguardsStatement", (p) => (p.proceduralSafeguardsStatement = "")],
    ["assistanceResources", (p) => (p.assistanceResources = [])],
    ["optionsConsidered", (p) => (p.optionsConsidered = [])],
    ["issuingAgency", (p) => (p.issuingAgency = "")],
    ["language", (p) => (p.language = "")],
  ];

  for (const [field, mutate] of requiredFields) {
    it(`blocks when ${field} is empty`, () => {
      const p = completePwn();
      mutate(p);
      expect(pwnBlockingIssues(p)).toContain(`pwn-missing:${field}`);
    });
  }

  it("blocks an option missing its rejection reason", () => {
    const p = completePwn();
    p.optionsConsidered = [{ option: "Do nothing", rejectedReason: "" }];
    expect(pwnBlockingIssues(p)).toContain("pwn-missing:optionsConsidered");
  });
});

describe("pwnIssuanceIssues", () => {
  it("requires reviewer countersign beyond content completeness", () => {
    const p = completePwn();
    p.reviewerCountersignedAt = undefined;
    expect(pwnIssuanceIssues(p)).toContain("pwn-missing:reviewerCountersignedAt");
  });
});

describe("deterministicPwnNarrative", () => {
  it("returns null while any required field is empty — never pads", () => {
    const p = completePwn();
    p.explanation = "";
    expect(deterministicPwnNarrative(p)).toBeNull();
  });

  it("assembles narrative strictly from typed facts", () => {
    const text = deterministicPwnNarrative(completePwn())!;
    expect(text).toContain("proposes the following action");
    expect(text).toContain("Amend the reading goal target");
    expect(text).toContain("Keep the current target");
    expect(text).toContain("Parent Training and Information Center");
    // Nothing invented: the narrative carries only typed-field content.
    expect(text).not.toMatch(/diagnos|eligib|placement/i);
  });
});
