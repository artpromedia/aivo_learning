// @vitest-environment jsdom
/**
 * AgentResponseCard — 03-agent-spec.md response contract rendering:
 * refusal carries code + deciding body + legitimate path; deterministic
 * fallback is labeled "template from structured data, no AI generation";
 * missing/conflicts render as first-class panels; a stale base blocks the
 * action buttons.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AgentTurnResponse } from "@aivo/iep-contracts";
import { AgentResponseCard } from "./AgentResponseCard";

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

function makeResponse(overrides: Partial<AgentTurnResponse> = {}): AgentTurnResponse {
  return {
    envelope: {
      tenantId: "t1",
      districtId: "d1",
      schoolId: "s1",
      learnerId: "l1",
      audience: "case_manager",
      mode: "learner_summary",
      planId: "p1",
      baseVersionId: "v1",
      activeVersionId: "v1",
      agentProfileVersion: "1",
      promptVersion: "1",
      model: "m",
      modelVersion: "1",
      deploymentId: "dep-1",
      hostingMode: "hosted",
      contractsVersion: "1",
      dataFreshAsOf: "2026-08-13T00:00:00Z",
      correlationId: "corr-1",
    },
    state: "done",
    action: "answer_question",
    answer: [],
    sufficiency: "",
    missing: [],
    conflicts: [],
    refusal: null,
    proposal: null,
    toolReceipts: [],
    reasonCodes: [],
    createdArtifacts: [],
    deterministicFallback: false,
    ...overrides,
  };
}

describe("AgentResponseCard — response header", () => {
  it("always carries audience, base version, data-as-of, and availability", () => {
    render(
      <AgentResponseCard
        audienceLabel="Case Manager"
        baseVersionLabel="Version 4"
        dataAsOf="2026-08-13T00:00:00Z"
        agentAvailable
        response={makeResponse()}
      />,
    );
    expect(text()).toContain("Case Manager");
    expect(text()).toContain("Version 4");
    expect(text()).toContain("2026-08-13T00:00:00Z");
    expect(text()).toContain("Agent available");
  });
});

describe("AgentResponseCard — refusal", () => {
  it("renders the code, the deciding body, and the legitimate path", () => {
    const response = makeResponse({
      state: "policy_refusal",
      action: "abstain",
      refusal: {
        code: "POL-IDEA-ELIG",
        message: "Eligibility determination is a team decision, not something the agent can make.",
        decidingBody: "the IEP eligibility team at a properly convened meeting",
        legitimatePath: "Schedule an eligibility meeting.",
      },
    });
    render(
      <AgentResponseCard audienceLabel="Case Manager" baseVersionLabel="Version 4" dataAsOf={null} agentAvailable response={response} />,
    );
    expect(text()).toContain("POL-IDEA-ELIG");
    expect(text()).toContain("the IEP eligibility team at a properly convened meeting");
    expect(text()).toContain("Schedule an eligibility meeting.");
    const alert = container!.querySelector("[role='alert']");
    expect(alert?.textContent).toContain("POL-IDEA-ELIG");
  });
});

describe("AgentResponseCard — deterministic fallback", () => {
  it("labels the banner exactly: template from structured data, no AI generation", () => {
    const response = makeResponse({ state: "deterministic_fallback", deterministicFallback: true });
    render(
      <AgentResponseCard audienceLabel="Case Manager" baseVersionLabel="Version 4" dataAsOf={null} agentAvailable={false} response={response} />,
    );
    expect(text()).toContain("Template from structured data");
    expect(text()).toContain("no AI generation");
    expect(text()).toContain("Agent unavailable");
  });
});

describe("AgentResponseCard — missing and conflicts are first-class", () => {
  it("renders every missing item and every conflict, never silently averaged", () => {
    const response = makeResponse({
      missing: ["A current reading probe within the last 30 days.", "A signed consent for reevaluation."],
      conflicts: ["Teacher log shows 12/15 trials correct; provider log shows 9/15 for the same date."],
    });
    render(
      <AgentResponseCard audienceLabel="Case Manager" baseVersionLabel="Version 4" dataAsOf={null} agentAvailable response={response} />,
    );
    expect(text()).toContain("Missing evidence");
    expect(text()).toContain("A current reading probe within the last 30 days.");
    expect(text()).toContain("A signed consent for reevaluation.");
    expect(text()).toContain("Conflicting evidence");
    expect(text()).toMatch(/never averaged/i);
    expect(text()).toContain("12/15 trials correct");
  });
});

describe("AgentResponseCard — stale base blocks actions", () => {
  it("shows the assertive stale-base banner and disables every action button", () => {
    const response = makeResponse({ proposal: { title: "x", materiality: "minor", current: "a", proposed: "b", reasonCodes: [], cites: [], impact: "", patches: [] } });
    render(
      <AgentResponseCard audienceLabel="Case Manager" baseVersionLabel="Version 4" dataAsOf={null} agentAvailable staleBase response={response} onSaveDraft={() => {}} onSubmitRecommendation={() => {}} />,
    );
    const alert = container!.querySelector("[role='alert']");
    expect(alert?.textContent).toMatch(/active iep version changed/i);
    const buttons = Array.from(container!.querySelectorAll("button"));
    const saveDraft = buttons.find((b) => /save draft/i.test(b.textContent ?? "")) as HTMLButtonElement;
    const submit = buttons.find((b) => /submit recommendation/i.test(b.textContent ?? "")) as HTMLButtonElement;
    expect(saveDraft.disabled).toBe(true);
    expect(submit.disabled).toBe(true);
  });
});

describe("AgentResponseCard — pending phase", () => {
  it("renders an aria-hidden skeleton, never fabricated narration", () => {
    render(
      <AgentResponseCard audienceLabel="Case Manager" baseVersionLabel="Version 4" dataAsOf={null} agentAvailable pendingPhase="retrieving_evidence" response={null} />,
    );
    const skeleton = container!.querySelector("[aria-hidden='true']");
    expect(skeleton).not.toBeNull();
    expect(text()).toContain("Retrieving evidence");
  });
});
