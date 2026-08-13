// @vitest-environment jsdom
/**
 * ProvenancePill — 03-agent-spec.md provenance table + client rule: a
 * material segment labeled verified/team/family/learner with ZERO cites
 * renders the "uncited — verify" warning pill instead. Every pill carries a
 * TEXT label, never color alone (06-accessibility-localization.md).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ProvenanceLabel } from "@aivo/iep-contracts";
import { ProvenancePill } from "./ProvenancePill";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const text = () => container!.textContent ?? "";

const LABELS: { label: ProvenanceLabel; expectedText: string }[] = [
  { label: "verified", expectedText: "Verified record" },
  { label: "team", expectedText: "Team-entered" },
  { label: "family", expectedText: "Family-entered" },
  { label: "learner", expectedText: "Learner-entered" },
  { label: "ai_summary", expectedText: "AI summary" },
  { label: "ai_proposal", expectedText: "AI proposal" },
];

describe("ProvenancePill — text labels always present", () => {
  it("renders the human-readable label for every provenance value, well-cited", () => {
    for (const { label, expectedText } of LABELS) {
      render(<ProvenancePill label={label} citeCount={1} material={true} />);
      expect(text(), label).toContain(expectedText);
    }
  });

  it("renders a label even for non-material, uncited statements (no citation gate applies)", () => {
    render(<ProvenancePill label="verified" citeCount={0} material={false} />);
    expect(text()).toContain("Verified record");
    expect(text()).not.toContain("uncited");
  });
});

describe("ProvenancePill — uncited-material warning", () => {
  it("swaps to the 'uncited — verify' warning pill for a material claim with zero citations", () => {
    for (const label of ["verified", "team", "family", "learner"] as ProvenanceLabel[]) {
      render(<ProvenancePill label={label} citeCount={0} material={true} />);
      expect(text(), label).toContain("uncited");
      expect(text(), label).toContain("verify");
    }
  });

  it("does NOT warn once at least one citation backs the claim", () => {
    render(<ProvenancePill label="team" citeCount={2} material={true} />);
    expect(text()).not.toContain("uncited");
    expect(text()).toContain("Team-entered");
  });

  it("the warning pill still carries readable text, not just a color change", () => {
    render(<ProvenancePill label="family" citeCount={0} material={true} />);
    const pill = container!.querySelector("[role='note']");
    expect(pill).not.toBeNull();
    expect(pill!.textContent).toMatch(/uncited/i);
  });
});
