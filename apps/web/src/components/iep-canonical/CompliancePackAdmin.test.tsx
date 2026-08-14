// @vitest-environment jsdom
/**
 * CompliancePackAdmin — truthfulness invariants:
 *   1. The fictional US-ZZ pack renders a prominent "fictional — conformance
 *      testing only" banner, not just inline list text.
 *   2. HUMAN-TYPED-NAME-APPROVAL-FORM: approverName is typed, never
 *      pre-filled; the form states service/AI actors are rejected.
 *   3. Approve is offered only for draft/legal_review packs.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CompliancePackWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listCompliancePacks = vi.fn();
const getCompliancePack = vi.fn();
const approveCompliancePack = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listCompliancePacks: (...a: unknown[]) => listCompliancePacks(...a),
    getCompliancePack: (...a: unknown[]) => getCompliancePack(...a),
    approveCompliancePack: (...a: unknown[]) => approveCompliancePack(...a),
  };
});

import { CompliancePackAdmin } from "./CompliancePackAdmin";

const FEDERAL: CompliancePackWire = {
  id: "pack-federal", tenantId: "t1", jurisdiction: "US", layer: "federal_baseline", name: "Federal Baseline (IDEA)",
  version: "1.0.0", state: "approved", sourceAuthority: "34 CFR Part 300", effectiveStart: "2026-01-01", effectiveEnd: null,
  timelineRules: [1, 2, 3], requiredSections: [1], transitionAgeDefault: 16,
  approvedBy: "admin-1", approvedAt: "2026-01-01T00:00:00Z",
  legalReview: { approverName: "Jamie Rivera", approverRole: "District Compliance Officer", approvedAt: "2026-01-01T00:00:00Z", sourceDocuments: ["idea.gov"], effectiveStart: "2026-01-01", limitations: "Federal only" },
  createdAt: "2025-12-01T00:00:00Z",
};

const FICTIONAL: CompliancePackWire = {
  id: "pack-uszz", tenantId: "t1", jurisdiction: "US-ZZ", layer: "state_required",
  name: "Example State (fictional — conformance testing only)",
  version: "1.0.0", state: "draft", sourceAuthority: "FICTIONAL — invented for overlay-machinery conformance testing; cites no real statute or regulation.",
  effectiveStart: null, effectiveEnd: null, timelineRules: [1], requiredSections: [], transitionAgeDefault: 14,
  approvedBy: null, approvedAt: null, legalReview: null, createdAt: "2025-12-01T00:00:00Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listCompliancePacks.mockReset();
  getCompliancePack.mockReset();
  approveCompliancePack.mockReset();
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
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";
function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function click(el: Element) {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}

describe("CompliancePackAdmin — list + fictional pack banner", () => {
  it("renders the fictional US-ZZ pack's name prominently in a distinct banner", async () => {
    listCompliancePacks.mockResolvedValue({ status: "success", data: [FEDERAL, FICTIONAL] });
    await render(<CompliancePackAdmin />);
    const alerts = container!.querySelectorAll('[role="alert"]');
    const hasFictionalBanner = [...alerts].some((el) => /fictional — conformance testing only/i.test(el.textContent ?? ""));
    expect(hasFictionalBanner).toBe(true);
  });

  it("renders pack state chips from the closed vocabulary", async () => {
    listCompliancePacks.mockResolvedValue({ status: "success", data: [FEDERAL, FICTIONAL] });
    await render(<CompliancePackAdmin />);
    expect(text()).toContain("Approved");
    expect(text()).toContain("Draft");
  });

  it("an empty pack list renders an honest empty state", async () => {
    listCompliancePacks.mockResolvedValue({ status: "success", data: [] });
    await render(<CompliancePackAdmin />);
    expect(text()).toMatch(/no compliance packs yet/i);
  });
});

describe("CompliancePackAdmin — approval gate", () => {
  it("an approved pack does NOT offer the approval form — read-only", async () => {
    listCompliancePacks.mockResolvedValue({ status: "success", data: [FEDERAL] });
    getCompliancePack.mockResolvedValue({ status: "success", data: FEDERAL });
    await render(<CompliancePackAdmin />);
    const button = [...container!.querySelectorAll("button")].find((b) => b.textContent?.includes("Federal Baseline"))!;
    await act(async () => {
      click(button);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(container!.querySelector("#cp-approver-name")).toBeNull();
    expect(text()).toMatch(/approve.*only offered on draft or legal-review/i);
  });

  it("HUMAN-TYPED-NAME-APPROVAL-FORM: a draft pack offers a typed approver-name field and states service/AI actors are rejected", async () => {
    listCompliancePacks.mockResolvedValue({ status: "success", data: [FICTIONAL] });
    getCompliancePack.mockResolvedValue({ status: "success", data: FICTIONAL });
    await render(<CompliancePackAdmin />);
    const button = [...container!.querySelectorAll("button")].find((b) => b.textContent?.includes("Example State"))!;
    await act(async () => {
      click(button);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    const nameInput = container!.querySelector<HTMLInputElement>("#cp-approver-name")!;
    expect(nameInput).toBeTruthy();
    expect(nameInput.value).toBe(""); // never pre-filled
    expect(text()).toMatch(/service account or ai actor is rejected/i);

    const roleInput = container!.querySelector<HTMLInputElement>("#cp-approver-role")!;
    const startInput = container!.querySelector<HTMLInputElement>("#cp-eff-start")!;
    const limitInput = container!.querySelector<HTMLTextAreaElement>("#cp-limitations")!;
    approveCompliancePack.mockResolvedValue({ status: "success", data: { ...FICTIONAL, state: "approved" } });

    await act(async () => {
      setValue(nameInput, "Taylor Nguyen");
      setValue(roleInput, "District Compliance Officer");
      setValue(startInput, "2026-09-01");
      setValue(limitInput, "Conformance testing only");
    });
    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(approveCompliancePack).toHaveBeenCalledWith(
      "pack-uszz",
      expect.objectContaining({ approverName: "Taylor Nguyen", approverRole: "District Compliance Officer" }),
    );
    expect(text()).toMatch(/pack approved/i);
  });
});
