// @vitest-environment jsdom
/**
 * SchoolAffiliationForm — the web half of the external-school-only
 * confirmation defect ("Nothing was changed" on iPad; same contract bug on
 * web):
 *   • external school typed + NO district candidate selected → confirm CTA
 *     enabled, and the PATCH body carries NO districtId/districtName keys
 *     (absent — never null) with dataSource=parent_external_school;
 *   • selected-district control keeps district strings + nces_database;
 *   • failures render TYPED recovery copy (403 ownership, 503 unavailable)
 *     and retain the sanitized support reference (AIVO-SVC-<status>).
 *
 * Translations resolve from the REAL messages/en.json so the test locks the
 * shipped copy, not a mocked key echo.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const CANDIDATES = [
  {
    districtId: "4818300",
    districtName: "Mansfield ISD",
    schoolId: null,
    schoolName: null,
    region: "TX",
    confidence: 0.82,
    evidence: ["postal_code_overlap"],
    source: "nces_database",
  },
  {
    districtId: "4816230",
    districtName: "Duncanville ISD",
    schoolId: null,
    schoolName: null,
    region: "TX",
    confidence: 0.4,
    evidence: ["postal_code_overlap"],
    source: "nces_database",
  },
];

const mockResolve = vi.fn(async () => ({
  status: "success" as const,
  data: {
    requiresConfirmation: true,
    queryKind: "zip" as const,
    candidates: CANDIDATES,
    frameworkFallback: { framework: "TEKS", status: "standards_aligned", jurisdiction: "US-TX" },
  },
}));
let mockConfirmResult: unknown = {
  status: "success",
  data: { learnerId: "l1", affiliation: { schoolingMode: "in_school" }, confirmed: true },
};
const mockConfirm = vi.fn(async () => mockConfirmResult);

vi.mock("@/lib/api", () => ({
  resolveAffiliation: (...args: unknown[]) => mockResolve(...(args as [])),
  confirmAffiliation: (...args: unknown[]) => mockConfirm(...(args as [])),
}));

import { SchoolAffiliationForm } from "./SchoolAffiliationForm";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
beforeEach(() => {
  mockResolve.mockClear();
  mockConfirm.mockClear();
  mockConfirmResult = {
    status: "success",
    data: { learnerId: "l1", affiliation: { schoolingMode: "in_school" }, confirmed: true },
  };
});

function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const click = async (el: Element) =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === text) as HTMLButtonElement;
const typeInto = async (input: HTMLInputElement, value: string) =>
  act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const bodyText = () => document.body.textContent ?? "";

async function openSchoolBoundWithCandidates(onConfirmed = vi.fn()) {
  render(<SchoolAffiliationForm learnerId="l1" learnerName="Ana" onConfirmed={onConfirmed} />);
  await click(buttonByText("Attends a school"));
  await typeInto(document.body.querySelector('input[autocomplete="postal-code"]') as HTMLInputElement, "76063");
  await click(buttonByText("Find school districts"));
  expect(bodyText()).toContain("Mansfield ISD");
  return onConfirmed;
}

describe("external-school-only confirmation", () => {
  it("enables the CTA, omits district keys, labels parent_external_school, advances on success", async () => {
    const onConfirmed = await openSchoolBoundWithCandidates();

    const confirmBtn = buttonByText("Confirm school");
    expect(confirmBtn.disabled).toBe(true);

    await typeInto(
      document.body.querySelector('input[placeholder="School name"]') as HTMLInputElement,
      "Collin Powell Elementary",
    );
    // Still gated on the explicit confirmation checkbox.
    expect(buttonByText("Confirm school").disabled).toBe(true);
    await click(document.body.querySelector('input[type="checkbox"]') as HTMLInputElement);
    expect(buttonByText("Confirm school").disabled).toBe(false);

    await click(buttonByText("Confirm school"));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [learnerId, payload] = mockConfirm.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(learnerId).toBe("l1");
    // The defect's exact contract: keys ABSENT, never null.
    expect("districtId" in payload).toBe(false);
    expect("districtName" in payload).toBe(false);
    expect(payload.externalSchool).toEqual({ name: "Collin Powell Elementary", type: "public" });
    expect((payload.evidence as Record<string, unknown>).dataSource).toBe("parent_external_school");
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("control: a picked district rides as strings with the NCES data source", async () => {
    const onConfirmed = await openSchoolBoundWithCandidates();

    const card = [...document.body.querySelectorAll('[role="radio"]')].find((el) =>
      (el.textContent ?? "").includes("Mansfield ISD"),
    )!;
    await click(card);
    await click(document.body.querySelector('input[type="checkbox"]') as HTMLInputElement);
    await click(buttonByText("Confirm school"));

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [, payload] = mockConfirm.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(payload.districtId).toBe("4818300");
    expect(payload.districtName).toBe("Mansfield ISD");
    expect((payload.evidence as Record<string, unknown>).dataSource).toBe("nces_database");
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });
});

describe("typed confirmation failures", () => {
  async function failWith(error: Record<string, unknown>) {
    const onConfirmed = await openSchoolBoundWithCandidates();
    mockConfirmResult = { status: "error", error };
    await typeInto(
      document.body.querySelector('input[placeholder="School name"]') as HTMLInputElement,
      "Collin Powell Elementary",
    );
    await click(document.body.querySelector('input[type="checkbox"]') as HTMLInputElement);
    await click(buttonByText("Confirm school"));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    return onConfirmed;
  }

  it("403 renders the ownership copy and keeps the sanitized reference", async () => {
    const onConfirmed = await failWith({ code: "SVC_403", message: "identity request failed", ref: "AIVO-SVC-403" });
    expect(bodyText()).toContain("This learner is not connected to the current parent account.");
    expect(bodyText()).toContain("Reference: AIVO-SVC-403");
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("503 renders the temporarily-unavailable copy with its reference", async () => {
    const onConfirmed = await failWith({ code: "SVC_503", message: "identity request failed", ref: "AIVO-SVC-503" });
    expect(bodyText()).toContain("School connection is temporarily unavailable. You may skip and return later.");
    expect(bodyText()).toContain("Reference: AIVO-SVC-503");
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});

describe("learning-context editor fields (CTX)", () => {
  it("hybrid confirmation is GATED on the subject map, and the payload carries the context fields", async () => {
    const onConfirmed = vi.fn();
    render(<SchoolAffiliationForm learnerId="l1" learnerName="Ana" onConfirmed={onConfirmed} />);
    await click(buttonByText("A mix of both"));
    await typeInto(document.body.querySelector('input[autocomplete="postal-code"]') as HTMLInputElement, "76063");
    await click(buttonByText("Find school districts"));
    const card = [...document.body.querySelectorAll('[role="radio"]')].find((el) =>
      (el.textContent ?? "").includes("Mansfield ISD"),
    )!;
    await click(card);
    await click(document.body.querySelector('input[type="checkbox"]') as HTMLInputElement);

    // Hybrid completion gate: no subject mapped → confirm stays disabled.
    expect(bodyText()).toContain("Map at least one subject to confirm a hybrid arrangement.");
    expect(buttonByText("Confirm school").disabled).toBe(true);

    // Map Math → School via the grid, pick framework + rhythm + date.
    const mathRow = [...document.body.querySelectorAll('[role="group"]')].find(
      (el) => el.getAttribute("aria-label") === "Math",
    )!;
    await click([...mathRow.querySelectorAll("button")].find((b) => b.textContent === "School")!);
    expect(bodyText()).toContain("1 of 8 subjects mapped");
    expect(buttonByText("Confirm school").disabled).toBe(false);

    const selects = [...document.body.querySelectorAll("select")];
    const frameworkSelect = selects.find((s) =>
      [...s.options].some((o) => o.value === "state_standards"),
    ) as HTMLSelectElement;
    const rhythmSelect = selects.find((s) =>
      [...s.options].some((o) => o.value === "semesters"),
    ) as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
      setter.call(frameworkSelect, "state_standards");
      frameworkSelect.dispatchEvent(new Event("change", { bubbles: true }));
      setter.call(rhythmSelect, "semesters");
      rhythmSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await click(buttonByText("Confirm school"));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [, payload] = mockConfirm.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(payload.schoolingMode).toBe("hybrid");
    expect(payload.curriculumFramework).toBe("state_standards");
    expect(payload.scheduleRhythm).toBe("semesters");
    expect(payload.subjectSourcePolicies).toEqual({ math: "school" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("collect variant hides the learning-context fieldset (the assessment owns those questions)", async () => {
    render(
      <SchoolAffiliationForm
        learnerId="l1"
        learnerName="Ana"
        variant="collect"
        fixedMode="in_school"
        onCollect={vi.fn()}
      />,
    );
    expect(bodyText()).not.toContain("Curriculum framework");
    expect(bodyText()).not.toContain("Schedule rhythm");
    expect(document.body.querySelector('input[type="date"]')).toBeNull();
  });
});
