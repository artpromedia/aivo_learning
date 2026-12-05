// @vitest-environment jsdom
/** FX10: required ZIP (or country outside the US) and the split-ZIP district picker. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const createLearner = vi.fn();
const resolveAffiliation = vi.fn();
const getAffiliation = vi.fn();
const confirmAffiliation = vi.fn();
const suggestLearnerGrade = vi.fn();
vi.mock("@/lib/api", () => ({
  createLearner: (...a: unknown[]) => createLearner(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
  mintOperationKey: (prefix = "op") => `${prefix}.test-operation-key-00000001`,
  resolveAffiliation: (...a: unknown[]) => resolveAffiliation(...a),
  getAffiliation: (...a: unknown[]) => getAffiliation(...a),
  confirmAffiliation: (...a: unknown[]) => confirmAffiliation(...a),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      t.rich = (key: string) => key;
      return t;
    },
  };
});

import Page from "../page";

const cand = (districtId: string, districtName: string, confidence: number) => ({
  districtId, districtName, schoolId: null, schoolName: null, region: "TX", confidence, evidence: [], source: "zip",
});

let root: Root | null = null;
let host: HTMLElement;
beforeEach(async () => {
  vi.clearAllMocks();
  createLearner.mockResolvedValue({ status: "success", data: { id: "L1" } });
  suggestLearnerGrade.mockResolvedValue({
    status: "success",
    data: {
      suggestedGrade: "3", alternatives: [], confidence: "cutoff_rule", ageYears: 8, ageBand: "g35", schoolYear: "2026-27",
      ruleVersion: "grade-placement/1", cutoff: { jurisdiction: "US-TX", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: false },
    },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<Page />));
});
afterEach(() => {
  act(() => root?.unmount());
  host.remove();
});

const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
async function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
// The date of birth suggests the grade once the ZIP or country is in; the parent confirms it.
async function enterDobAndConfirmGrade() {
  await type(q("#ln-dob-day") as HTMLInputElement, "4");
  const month = q("#ln-dob-month") as HTMLSelectElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(month, "6");
    month.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await type(q("#ln-dob-year") as HTMLInputElement, "2018");
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  const confirm = q('[data-testid="grade-confirm"]');
  if (confirm) await act(async () => confirm.click());
}
const submitButton = () =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Continue") || b.textContent?.includes("Add")) as HTMLButtonElement;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe("FX10 onboarding ZIP", () => {
  it("explains why and requires a valid US ZIP before the learner can be created", async () => {
    expect(host.textContent).toContain("So lessons follow what schools near you teach");
    await type(q("#ln-name") as HTMLInputElement, "Ada");
    await enterDobAndConfirmGrade();
    expect(submitButton().disabled).toBe(true);
    await type(q("#ln-zip") as HTMLInputElement, "941");
    expect(submitButton().disabled).toBe(true);
    expect(suggestLearnerGrade).not.toHaveBeenCalled();
    await type(q("#ln-zip") as HTMLInputElement, "94110");
    await enterDobAndConfirmGrade();
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
    expect(submitButton().disabled).toBe(false);
  });

  it("outside the US records the country and optional region instead of a ZIP", async () => {
    resolveAffiliation.mockResolvedValue({ status: "success", data: null });
    await type(q("#ln-name") as HTMLInputElement, "Ada");
    await act(async () => q('[data-testid="onboarding-outside-us"]')!.click());
    expect(q("#ln-zip")).toBeNull();
    expect(q('[data-testid="onboarding-region"]')).not.toBeNull();
    await type(q("#ln-country") as HTMLInputElement, "ca");
    await type(q("#ln-region") as HTMLInputElement, "  Ontario  ");
    await enterDobAndConfirmGrade();
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", country: "CA" });
    await act(async () => submitButton().click());
    await flush();
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        country: "CA",
        region: "Ontario",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
    expect(createLearner.mock.calls[0]![0]).not.toHaveProperty("zipCode");
    expect(resolveAffiliation).not.toHaveBeenCalled();
  });

  it("outside the US allows empty region and blocks invalid control characters in region", async () => {
    await type(q("#ln-name") as HTMLInputElement, "Kemi");
    await act(async () => q('[data-testid="onboarding-outside-us"]')!.click());
    await type(q("#ln-country") as HTMLInputElement, "NG");
    await enterDobAndConfirmGrade();
    expect(submitButton().disabled).toBe(false);

    await type(q("#ln-region") as HTMLInputElement, "Lagos\u0007");
    expect(submitButton().disabled).toBe(true);
    expect(host.textContent).toContain("Enter a valid region or province");

    await type(q("#ln-region") as HTMLInputElement, "");
    expect(submitButton().disabled).toBe(false);
    await act(async () => submitButton().click());
    await flush();
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ country: "NG" }));
    expect(createLearner.mock.calls[0]![0]).not.toHaveProperty("region");
    expect(createLearner.mock.calls[0]![0].country).not.toBe("US");
  });

  it("a ZIP spanning districts shows ranked candidates and saves the parent's pick", async () => {
    resolveAffiliation.mockResolvedValue({
      status: "success",
      data: { requiresConfirmation: true, queryKind: "zip", candidates: [cand("d2", "Lake ISD", 0.3), cand("d1", "Hill ISD", 0.6)], frameworkFallback: { framework: null, status: "none", jurisdiction: null } },
    });
    getAffiliation.mockResolvedValue({ status: "success", data: { learnerId: "L1", affiliation: { schoolingMode: "in_school" }, history: [] } });
    confirmAffiliation.mockResolvedValue({ status: "success", data: { learnerId: "L1", confirmed: true, affiliation: {} } });
    await type(q("#ln-name") as HTMLInputElement, "Ada");
    await type(q("#ln-zip") as HTMLInputElement, "75001");
    await enterDobAndConfirmGrade();
    await act(async () => submitButton().click());
    await flush();
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        zipCode: "75001",
        country: "US",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
    const options = [...host.querySelectorAll('[data-testid="district-candidate"]')].map((b) => b.textContent);
    expect(options[0]).toContain("Hill ISD");
    expect(options[1]).toContain("Lake ISD");
    await act(async () => (host.querySelectorAll('[data-testid="district-candidate"]')[1] as HTMLElement).click());
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Use this district")!.click());
    await flush();
    expect(confirmAffiliation).toHaveBeenCalledWith("L1", expect.objectContaining({ districtId: "d2", districtName: "Lake ISD", confirmed: true, schoolingMode: "in_school" }));
    expect(q('[data-testid="onboarding-district"]')).toBeNull();
  });

  it("a PO-box ZIP asks to confirm the single resolved district; 'not sure' saves nothing", async () => {
    resolveAffiliation.mockResolvedValue({
      status: "success",
      data: { requiresConfirmation: true, queryKind: "zip", candidates: [cand("d1", "Hill ISD", 0.5)], frameworkFallback: { framework: null, status: "none", jurisdiction: null } },
    });
    await type(q("#ln-name") as HTMLInputElement, "Ada");
    await type(q("#ln-zip") as HTMLInputElement, "75001");
    await enterDobAndConfirmGrade();
    await act(async () => submitButton().click());
    await flush();
    expect(host.textContent).toContain("Is this Ada's school district?");
    await act(async () => q('[data-testid="district-not-sure"]')!.click());
    expect(confirmAffiliation).not.toHaveBeenCalled();
    expect(q('[data-testid="onboarding-district"]')).toBeNull();
  });
});
