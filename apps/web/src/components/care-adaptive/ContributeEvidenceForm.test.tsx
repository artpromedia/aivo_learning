// @vitest-environment jsdom
/**
 * ContributeEvidenceForm (CARE-EVIDENCE-02) — the contribution form is honest:
 *   • renders the structured fields (setting/observed/support/outcome/
 *     confidence) and the never-writes-mastery guarantee;
 *   • submit stays disabled until an observation is entered;
 *   • an unavailable mutation renders the DESIGNED "recording care
 *     observations isn't available yet" state — no fake success, no receipt;
 *   • the entered observation survives the unavailable state (nothing lost).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const submitCareEvidence = vi.fn();
vi.mock("./api", () => ({
  submitCareEvidence: (...args: unknown[]) => submitCareEvidence(...args),
}));

import { ContributeEvidenceForm } from "./ContributeEvidenceForm";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  submitCareEvidence.mockReset();
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const submitButton = () =>
  Array.from(document.body.querySelectorAll("button")).find((b) => b.type === "submit")!;

function setObserved(text: string) {
  const field = document.getElementById("care-ev-observed") as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("ContributeEvidenceForm", () => {
  it("renders the structured fields and the mastery guarantee", () => {
    render(<ContributeEvidenceForm learnerId="learner-a" />);
    expect(document.getElementById("care-ev-setting")).toBeTruthy();
    expect(document.getElementById("care-ev-observed")).toBeTruthy();
    expect(document.getElementById("care-ev-support")).toBeTruthy();
    expect(document.getElementById("care-ev-outcome")).toBeTruthy();
    expect(document.getElementById("care-ev-confidence")).toBeTruthy();
    expect(document.body.textContent).toContain("never academic mastery");
    // Empty observation ⇒ nothing to submit yet.
    expect(submitButton().disabled).toBe(true);
  });

  it("an unavailable mutation renders the designed state — no fake success, text preserved", async () => {
    submitCareEvidence.mockResolvedValue({
      ok: false,
      state: "unavailable",
      reason: "SERVICE_UNCONFIGURED",
    });
    render(<ContributeEvidenceForm learnerId="learner-a" />);
    setObserved("Used the picture schedule before homework and it helped.");
    expect(submitButton().disabled).toBe(false);
    await act(async () => {
      submitButton().click();
    });
    expect(submitCareEvidence).toHaveBeenCalledWith(
      "learner-a",
      expect.objectContaining({
        observed: "Used the picture schedule before homework and it helped.",
      }),
    );
    expect(document.body.textContent).toContain(
      "Recording care observations isn’t available yet",
    );
    // No optimistic success, no invented receipt.
    expect(document.body.textContent).not.toContain("Recorded");
    expect(document.body.textContent).not.toContain("receipt");
    // The adult's words are still on screen.
    const field = document.getElementById("care-ev-observed") as HTMLTextAreaElement;
    expect(field.value).toContain("picture schedule");
  });

  it("renders nothing without a learner in scope", () => {
    render(<ContributeEvidenceForm learnerId={null} />);
    expect(document.body.querySelector("form")).toBeNull();
  });
});
