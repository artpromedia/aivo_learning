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
      // Minimal ICU: `{n, plural, one {...} other {...}}` (with `#`) then plain `{var}`.
      const withPlural = raw.replace(/\{(\w+), plural,((?:\s*\w+\s*\{[^{}]*\})+)\s*\}/g, (_, name: string, branches: string) => {
        const n = Number(vals?.[name]);
        const map: Record<string, string> = {};
        for (const m of branches.matchAll(/(\w+)\s*\{([^{}]*)\}/g)) map[m[1]!] = m[2]!;
        return (map[n === 1 ? "one" : "other"] ?? map.other ?? "").replace(/#/g, String(n));
      });
      return withPlural.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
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
    // NO activation control renders while the server says canActivate:false
    // — the action is absent, not disabled (design handoff Surface E2).
    expect(Array.from(container.querySelectorAll("button")).some((b) => /activate version/i.test(b.textContent ?? ""))).toBe(false);
    expect(text).toContain("Activation is blocked — 2 readiness checks are outstanding.");
    // No real activation call was ever made from a blocked gate render.
    expect(activatePlan).not.toHaveBeenCalled();
  });

  it("renders structured readiness blockers from the wire with deep links to the owning section", async () => {
    evaluateActivationGate.mockResolvedValue({
      status: "success",
      data: {
        ...BLOCKED_REPORT,
        readinessBlockers: [
          { code: "responsibility_missing", ruleId: "JOURNEY-RESPONSIBILITIES-ASSIGNED", subjectKind: "accommodation", subjectId: "acc-1", summary: "Extended time — 1.5×", section: "accommodations", action: "responsibility.assign" },
        ],
      },
    });
    await renderGate();
    const text = container.textContent ?? "";
    expect(text).toContain("Extended time — 1.5×");
    expect(text).toContain("responsibility_missing");
    const link = container.querySelector('a[href="/staff/iep/l1/edit#accommodations"]');
    expect(link).toBeTruthy();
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
        receipt: { id: "v3", actorId: "u-cm", authorityBasis: "case_manager", policyVersion: "2026.09.1", at: "2026-08-25T10:00:00.000Z", contentHash: "abc123", responsibilitiesDelivered: 4 },
      },
    });
    await renderGate();
    // Gate passed → the REVIEW control renders (never a bare activate button).
    const reviewButton = Array.from(container.querySelectorAll("button")).find((b) => /review activation/i.test(b.textContent ?? ""))!;
    expect(reviewButton).toBeTruthy();
    await act(async () => {
      reviewButton.click();
    });
    // The review names the exact version + hash before the human confirms.
    expect(container.textContent).toContain("sha256 · abc123");
    expect(container.textContent).toContain("You're activating Version 3 (abc123)");
    const activateButton = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Activate version 3"))!;
    expect(activateButton.hasAttribute("disabled")).toBe(false);
    await act(async () => {
      activateButton.click();
    });
    expect(activatePlan).toHaveBeenCalledWith("plan1");
    expect(container.textContent).toContain("Version 3 is active — recorded by the IEP service.");
    // The S12 staging journey waits on this hook (not on the sentence), and
    // reads the activated version from it.
    const confirmed = container.querySelector('[data-testid="iep-activation-confirmed"]');
    expect(confirmed?.getAttribute("data-version")).toBe("3");
    expect(confirmed?.textContent).toContain("Version 3 is active");
    // The receipt renders from the server response only.
    expect(container.textContent).toContain("Receipt");
    expect(container.textContent).toContain("4 responsibilities");
  });
});
