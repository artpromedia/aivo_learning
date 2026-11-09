// @vitest-environment jsdom
/**
 * W4 §6.3 — the readiness route composes the REAL `IepReadiness` surface:
 * the server-computed requirement checklist renders exactly the mocked wire
 * report (statuses, required/optional, blocking list, readiness %), never a
 * fabricated checklist.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const getIepReadiness = vi.fn();
const listIepGenerations = vi.fn();

vi.mock("@/lib/api", () => ({
  getIepReadiness: (...a: unknown[]) => getIepReadiness(...a),
  listIepGenerations: (...a: unknown[]) => listIepGenerations(...a),
  evaluateIepReadiness: vi.fn(),
  waiveIepRequirement: vi.fn(),
  retryIepGeneration: vi.fn(),
}));

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { IepReadiness } from "@/components/iep/IepReadiness";

const REPORT = {
  learnerId: "l1",
  profileId: "p1",
  lifecycleState: "evidence_collecting",
  policy: { id: "pol1", name: "District readiness policy", version: 3 },
  requirements: [
    {
      evidenceType: "teacher_observation",
      required: true,
      status: "pending" as const,
      responsibleRole: "teacher",
      responsiblePersonId: "t1",
      sourceKind: "observation",
      sourceId: "",
      submittedVersion: null,
      submittedAt: null,
      expiresAt: null,
      waived: false,
      waiverReason: "",
    },
    {
      evidenceType: "fall_benchmark",
      required: true,
      status: "complete" as const,
      responsibleRole: "teacher",
      responsiblePersonId: "t1",
      sourceKind: "assessment",
      sourceId: "a1",
      submittedVersion: 1,
      submittedAt: "2026-08-01T00:00:00.000Z",
      expiresAt: null,
      waived: false,
      waiverReason: "",
    },
    {
      evidenceType: "caregiver_input",
      required: false,
      status: "waived" as const,
      responsibleRole: "parent",
      responsiblePersonId: "g1",
      sourceKind: "survey",
      sourceId: "",
      submittedVersion: null,
      submittedAt: null,
      expiresAt: null,
      waived: true,
      waiverReason: "Family unavailable this cycle",
    },
  ],
  readinessPct: 50,
  blocking: ["teacher_observation"],
  ready: false,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getIepReadiness.mockResolvedValue({ status: "success", data: REPORT });
  listIepGenerations.mockResolvedValue({ status: "success", data: [] });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("IepReadiness (staff route composition)", () => {
  it("renders the real requirement checklist exactly as the wire reports it", async () => {
    await act(async () => {
      root.render(<IepReadiness learnerId="l1" backHref="/learners/l1/iep" readOnly={false} />);
    });
    const text = container.textContent ?? "";
    // Every requirement row comes from the report — names, statuses, waiver reason.
    expect(text).toContain("Teacher observation");
    expect(text).toContain("Fall benchmark");
    expect(text).toContain("Caregiver input");
    expect(text).toContain("Pending");
    expect(text).toContain("Complete");
    expect(text).toContain("Waived: Family unavailable this cycle");
    // The blocking list and the server-computed percentage render verbatim.
    expect(text).toContain("Waiting on: Teacher observation");
    expect(text).toContain("50%");
    // The policy identity is the server's, not invented.
    expect(text).toContain("District readiness policy");
    expect(getIepReadiness).toHaveBeenCalledWith("l1");
  });

  it("renders the real waive affordance (the audited waive path exists) on incomplete requirements", async () => {
    await act(async () => {
      root.render(<IepReadiness learnerId="l1" backHref="/learners/l1/iep" readOnly={false} />);
    });
    const buttons = Array.from(container.querySelectorAll("button")).map((b) => b.textContent?.trim());
    expect(buttons).toContain("Waive…");
    expect(buttons).toContain("Revoke waiver…");
  });
});
