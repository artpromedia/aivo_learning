// @vitest-environment jsdom
/**
 * RT D2 screens 1–3 hard-fail fidelity checks (IMPLEMENTATION-MAP §5):
 *
 *  - Save draft / Create task / Submit recommendation call the TYPED
 *    artifacts endpoint — the body carries only references (turnId,
 *    proposalHash, planId, baseVersionId, requestKey) and NEVER free text.
 *  - The entity link renders ONLY after commit (no link in pending).
 *  - Reload/replay restores the STORED validated response content verbatim.
 *  - A stale_base_version conflict preserves the user's work and offers a
 *    safe refresh — nothing is silently overwritten.
 *  - A retry reuses the SAME requestKey (one entity, never duplicates).
 *  - A real per-turn reauthorization denial (F04) ends the session view.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AgentTurnResponse } from "@aivo/iep-contracts";

const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const listAgentSessions = vi.fn();
const getAgentSession = vi.fn();
const createAgentSession = vi.fn();
const createAgentTurn = vi.fn();
const createAgentArtifact = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    listAgentSessions: (...a: unknown[]) => listAgentSessions(...a),
    getAgentSession: (...a: unknown[]) => getAgentSession(...a),
    createAgentSession: (...a: unknown[]) => createAgentSession(...a),
    createAgentTurn: (...a: unknown[]) => createAgentTurn(...a),
    createAgentArtifact: (...a: unknown[]) => createAgentArtifact(...a),
  };
});

vi.mock("@/lib/api/useLearnerNames", () => ({
  useLearnerNames: () => () => "Maya Rodriguez",
}));

import { AgentWorkspace, committedArtifactHref } from "../AgentWorkspace";
import { AgentResponseCard, CITATION_CAVEAT } from "../AgentResponseCard";

const CONTENT_HASH = "a".repeat(64);

function makeResponse(overrides: Partial<AgentTurnResponse> = {}): AgentTurnResponse {
  return {
    envelope: {
      tenantId: "t1",
      districtId: "d1",
      schoolId: "s1",
      learnerId: "l1",
      audience: "case_manager",
      mode: "goal_drafting",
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
      dataFreshAsOf: "2026-09-19T00:00:00Z",
      correlationId: "corr-1",
    },
    state: "done",
    action: "answer_question",
    answer: [
      {
        text: "By March 2027, when given a grade-level passage, the learner will read 60 words correct per minute.",
        label: "ai_proposal",
        cites: [{ evidenceId: "e1", kind: "goal_observation" }],
        material: true,
      },
    ],
    sufficiency: "Grounded in 2 dated observations.",
    missing: [],
    conflicts: [],
    refusal: null,
    proposal: null,
    toolReceipts: [],
    reasonCodes: [],
    createdArtifacts: [],
    deterministicFallback: false,
    turnId: "t1",
    contentHash: CONTENT_HASH,
    ...overrides,
  };
}

const PLAN = {
  id: "p1",
  learnerId: "l1",
  lifecycleState: "active",
  activeVersionId: "v1",
  effectiveStart: "2026-03-12",
  effectiveEnd: null,
  annualReviewDue: null,
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const VERSION_V1 = {
  id: "v1",
  planId: "p1",
  versionNumber: 4,
  state: "active",
  reason: "annual",
  effectiveStart: "2026-03-12",
  effectiveEnd: null,
  activatedAt: "2026-03-12T00:00:00Z",
  supersededAt: null,
  amendmentOfVersionId: null,
  contentHash: "h4",
};

const SESSION = {
  id: "s1",
  learnerId: "l1",
  planId: "p1",
  audience: "case_manager",
  mode: "goal_drafting",
  language: null,
  state: "active",
  createdBy: "u1",
  createdAt: "2026-09-19T00:00:00Z",
};

const STORED_TURN = {
  id: "t1",
  sessionId: "s1",
  state: "done",
  action: "answer_question",
  createdAt: "2026-09-19T00:00:00Z",
  explanation: "Drafted a fluency goal.",
  input: "Draft a reading fluency goal",
  mode: "goal_drafting",
  requestKey: "rk-turn-1",
  response: makeResponse(),
  createdArtifacts: [] as { kind: string; id: string }[],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listLearnerPlans.mockReset().mockResolvedValue({ status: "success", data: [PLAN] });
  listPlanVersions.mockReset().mockResolvedValue({ status: "success", data: [VERSION_V1] });
  listAgentSessions.mockReset().mockResolvedValue({ status: "success", data: [SESSION] });
  getAgentSession.mockReset().mockResolvedValue({ status: "success", data: { ...SESSION, turns: [STORED_TURN] } });
  createAgentSession.mockReset();
  createAgentTurn.mockReset();
  createAgentArtifact.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
  });
  // Flush the boot's chained reads.
  await act(async () => {});
}

const text = () => container!.textContent ?? "";
const buttons = () => Array.from(container!.querySelectorAll("button"));
const findButton = (re: RegExp) => buttons().find((b) => re.test(b.textContent ?? ""));

async function click(el: Element) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  await act(async () => {});
}

function setTextareaValue(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AgentWorkspace — replay restores the stored validated response", () => {
  it("renders exactly the stored content on reload, plus learner identity and the version banner", async () => {
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    // The stored validated segment text, verbatim — never a re-generation.
    expect(text()).toContain(
      "By March 2027, when given a grade-level passage, the learner will read 60 words correct per minute.",
    );
    // Learner identity + VERSION_BANNER_META on every screen.
    expect(text()).toContain("Maya Rodriguez");
    expect(text()).toContain("CURRENT ACTIVE");
    expect(text()).toContain("Version 4");
    // No natural-language regeneration happened on reload.
    expect(createAgentTurn).not.toHaveBeenCalled();
  });

  it("restores a committed artifact as committed (link present) without any new call", async () => {
    getAgentSession.mockResolvedValue({
      status: "success",
      data: { ...SESSION, turns: [{ ...STORED_TURN, createdArtifacts: [{ kind: "draft", id: "d9" }] }] },
    });
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    const link = container!.querySelector(`a[href="${committedArtifactHref("draft", "l1", "d9")}"]`);
    expect(link).not.toBeNull();
    expect(createAgentArtifact).not.toHaveBeenCalled();
  });
});

describe("AgentWorkspace — typed save actions (hard-fail: never free text)", () => {
  it("Save draft posts ONLY typed references — no natural-language body, no turn call", async () => {
    createAgentArtifact.mockResolvedValue({
      status: "success",
      data: { state: "committed", kind: "draft", entityId: "d1", href: "/iep/plans/p1/agent-drafts/d1", turnId: "t1", created: true },
    });
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    await click(findButton(/^save draft$/i)!);

    expect(createAgentArtifact).toHaveBeenCalledTimes(1);
    const [sessionId, body] = createAgentArtifact.mock.calls[0] as [string, Record<string, unknown>];
    expect(sessionId).toBe("s1");
    expect(body).toMatchObject({
      kind: "draft",
      turnId: "t1",
      proposalHash: CONTENT_HASH,
      planId: "p1",
      baseVersionId: "v1",
    });
    expect(typeof body.requestKey).toBe("string");
    // NEVER a natural-language instruction, never an `input` field.
    expect(Object.keys(body)).not.toContain("input");
    expect(JSON.stringify(body)).not.toMatch(/save this|create a task|submit this|as a draft/i);
    expect(createAgentTurn).not.toHaveBeenCalled();
  });

  it("renders the entity link ONLY after commit — pending shows no link", async () => {
    let resolve!: (v: unknown) => void;
    createAgentArtifact.mockReturnValue(new Promise((r) => (resolve = r)));
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    await click(findButton(/^save draft$/i)!);

    // Pending: no entity link anywhere, and the pending copy says why.
    expect(text()).toContain("No entity link yet");
    expect(container!.querySelector(`a[href="${committedArtifactHref("draft", "l1", "d1")}"]`)).toBeNull();

    await act(async () => {
      resolve({
        status: "success",
        data: { state: "committed", kind: "draft", entityId: "d1", href: "/iep/plans/p1/agent-drafts/d1", turnId: "t1", created: true },
      });
    });
    await act(async () => {});
    const link = container!.querySelector(`a[href="${committedArtifactHref("draft", "l1", "d1")}"]`);
    expect(link).not.toBeNull();
    expect(link!.textContent).toMatch(/view saved draft/i);
  });

  it("a retry after a transient write failure reuses the SAME requestKey", async () => {
    createAgentArtifact
      .mockResolvedValueOnce({
        status: "error",
        error: { code: "write_failed", message: "Transient writer failure.", ref: "x" },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { state: "committed", kind: "draft", entityId: "d1", href: "/iep/plans/p1/agent-drafts/d1", turnId: "t1", created: true },
      });
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    await click(findButton(/^save draft$/i)!);
    expect(text()).toMatch(/retrying reuses the same request key/i);
    await click(findButton(/^save draft$/i)!);

    expect(createAgentArtifact).toHaveBeenCalledTimes(2);
    const key1 = (createAgentArtifact.mock.calls[0][1] as { requestKey: string }).requestKey;
    const key2 = (createAgentArtifact.mock.calls[1][1] as { requestKey: string }).requestKey;
    expect(key1).toBe(key2);
  });

  it("stale_base_version conflict preserves the user's work and offers a safe refresh", async () => {
    createAgentArtifact.mockResolvedValue({
      status: "error",
      error: {
        code: "stale_base_version",
        message: "The plan's active version has moved since this turn was drafted.",
        ref: "x",
        details: { error: "…", code: "stale_base_version", activeVersionId: "v2" },
      },
    });
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);

    // Unsent composer edits, present before the conflict…
    const composer = container!.querySelector("#agent-composer") as HTMLTextAreaElement;
    act(() => setTextareaValue(composer, "unsent edit the user typed"));

    await click(findButton(/^save draft$/i)!);

    // Conflict is shown with the changed-version info…
    expect(text()).toContain("The plan changed while you worked");
    expect(text()).toContain("v2".slice(0, 2));
    expect(text()).toMatch(/your edits are kept/i);
    // …and NOTHING was lost: transcript entry and composer edits survive.
    expect(text()).toContain("Draft a reading fluency goal");
    expect((container!.querySelector("#agent-composer") as HTMLTextAreaElement).value).toBe(
      "unsent edit the user typed",
    );

    // Safe refresh re-reads the plan and points at the new active version —
    // still without clearing anything.
    listLearnerPlans.mockResolvedValue({ status: "success", data: [{ ...PLAN, activeVersionId: "v2" }] });
    listPlanVersions.mockResolvedValue({
      status: "success",
      data: [{ ...VERSION_V1, id: "v2", versionNumber: 5 }, { ...VERSION_V1, state: "superseded" }],
    });
    await click(findButton(/refresh with the current version/i)!);
    expect(text()).toContain("Version 5");
    expect(text()).toContain("Draft a reading fluency goal");
    // The old response is now honestly stale: actions blocked until rebased.
    expect(text()).toMatch(/active iep version changed/i);
  });

  it("a real per-turn reauthorization denial ends the session view honestly (F04)", async () => {
    createAgentArtifact.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "x" },
    });
    await render(<AgentWorkspace learnerId="l1" backHref="/learners/l1/iep" />);
    await click(findButton(/^save draft$/i)!);

    expect(text()).toContain("This session ended");
    expect(text()).toMatch(/an open tab is not permanent authority/i);
    const back = container!.querySelector('a[href="/learners/l1/iep"]');
    expect(back?.textContent).toMatch(/back to caseload/i);
    // The workspace is gone — no composer, no action buttons.
    expect(container!.querySelector("#agent-composer")).toBeNull();
  });
});

describe("AgentResponseCard — mandatory citation caveat (verbatim copy)", () => {
  it("renders the caveat line whenever a segment carries citations", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const cardRoot = createRoot(el);
    act(() => {
      cardRoot.render(
        <AgentResponseCard
          audienceLabel="Case Manager"
          baseVersionLabel="Version 4"
          dataAsOf={null}
          agentAvailable
          response={makeResponse()}
        />,
      );
    });
    expect(el.textContent).toContain("open the source to confirm");
    expect(el.textContent).toContain(CITATION_CAVEAT);
    act(() => cardRoot.unmount());
    el.remove();
  });
});
