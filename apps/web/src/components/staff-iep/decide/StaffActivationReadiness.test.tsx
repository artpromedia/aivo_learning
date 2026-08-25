// @vitest-environment jsdom
/**
 * W4 §7.4 — activation blockers render FROM THE WIRE: the dry-run gate
 * report's checks (ruleId, severity, finding) render verbatim, the activate
 * control is enabled only by the server's `canActivate`, and a blocked
 * real attempt re-renders the server's own report.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
  };
});

const evaluateActivationGate = vi.fn();
const activatePlan = vi.fn();

vi.mock("./canonicalWire", async () => {
  const actual = await vi.importActual<typeof import("./canonicalWire")>("./canonicalWire");
  return {
    ...actual,
    evaluateActivationGate: (...a: unknown[]) => evaluateActivationGate(...a),
    activatePlan: (...a: unknown[]) => activatePlan(...a),
  };
});

import { StaffActivationReadiness } from "./StaffActivationReadiness";

const PLAN = {
  id: "plan1",
  learnerId: "l1",
  lifecycleState: "approved",
  activeVersionId: null,
  effectiveStart: null,
  effectiveEnd: null,
  annualReviewDue: null,
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const VERSION = {
  id: "v3",
  planId: "plan1",
  versionNumber: 3,
  state: "draft",
  reason: "annual_review",
  effectiveStart: null,
  effectiveEnd: null,
  activatedAt: null,
  supersededAt: null,
  amendmentOfVersionId: null,
  contentHash: "abc123",
};

const BLOCKED_REPORT = {
  canActivate: false,
  checks: [
    {
      ruleId: "WAVE1-SIGNATURES-VALID",
      ruleLayer: "federal_baseline",
      severity: "blocking",
      passed: false,
      finding: "No valid signature bound to this exact version's content hash.",
    },
    {
      ruleId: "FB-CONSENT-INITIAL-SERVICES",
      ruleLayer: "federal_baseline",
      severity: "blocking",
      passed: false,
      finding: "Initial provision of services requires granted consent; the latest consent is pending.",
    },
    { ruleId: "FB-SEC-PLAAFP", ruleLayer: "federal_baseline", severity: "blocking", passed: true },
  ],
  plan: PLAN,
  version: VERSION,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listLearnerPlans.mockResolvedValue({ status: "success", data: [PLAN] });
  listPlanVersions.mockResolvedValue({ status: "success", data: [VERSION] });
  evaluateActivationGate.mockResolvedValue({ status: "success", data: BLOCKED_REPORT });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function renderGate() {
  await act(async () => {
    root.render(<StaffActivationReadiness learnerId="l1" />);
  });
}

describe("StaffActivationReadiness", () => {
  it("renders the wire's gate checks verbatim and blocks activation while canActivate is false", async () => {
    await renderGate();
    // The gate read is the real dry-run of the activate route.
    expect(evaluateActivationGate).toHaveBeenCalledWith("plan1");
    const text = container.textContent ?? "";
    // Findings render verbatim from the wire.
    expect(text).toContain("No valid signature bound to this exact version's content hash.");
    expect(text).toContain("Initial provision of services requires granted consent; the latest consent is pending.");
    expect(text).toContain("WAVE1-SIGNATURES-VALID");
    expect(text).toContain("FB-CONSENT-INITIAL-SERVICES");
    // Passed check renders as clear, not hidden.
    expect(text).toContain("FB-SEC-PLAAFP");
    expect(text).toContain("Clear");
    // The activate control is disabled — the server said canActivate:false.
    const activateButton = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Activate version 3"))!;
    expect(activateButton.hasAttribute("disabled")).toBe(true);
    // No real activation call was ever made from a blocked gate render.
    expect(activatePlan).not.toHaveBeenCalled();
  });

  it("activation success is asserted only from the activation response's own version state", async () => {
    evaluateActivationGate.mockResolvedValue({
      status: "success",
      data: { ...BLOCKED_REPORT, canActivate: true, checks: BLOCKED_REPORT.checks.map((c) => ({ ...c, passed: true, finding: undefined })) },
    });
    activatePlan.mockResolvedValue({
      status: "success",
      data: {
        canActivate: true,
        checks: [],
        plan: { ...PLAN, lifecycleState: "active", activeVersionId: "v3" },
        version: { ...VERSION, state: "active", activatedAt: "2026-08-25T10:00:00.000Z" },
      },
    });
    await renderGate();
    const activateButton = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Activate version 3"))!;
    expect(activateButton.hasAttribute("disabled")).toBe(false);
    await act(async () => {
      activateButton.click();
    });
    expect(activatePlan).toHaveBeenCalledWith("plan1");
    expect(container.textContent).toContain("Version 3 is active — recorded by the IEP service.");
  });
});
