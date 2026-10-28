// @vitest-environment jsdom
/** StepperRow at 360px: only the active label is visible below sm. */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (k: string) => k }));

import { StepperRow, type Step } from "../Stepper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("StepperRow", () => {
  it("keeps every label for assistive tech but shows only the active one on phones", () => {
    const steps: Step[] = [
      { label: "About you", state: "done" },
      { label: "Add learner", state: "active", num: "2" },
      { label: "Plan", state: "todo", num: "3" },
      { label: "Assessment", state: "todo", num: "4" },
      { label: "Ready", state: "todo", num: "5" },
    ];
    const el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<StepperRow steps={steps} />));
    const label = (i: number) => document.querySelector(`[data-testid="stepper-row-label-${i}"]`)!;
    expect(label(1).className).toContain("truncate");
    expect(label(1).className).not.toContain("sr-only");
    for (const i of [0, 2, 3, 4]) {
      expect(label(i).className).toContain("sr-only");
      expect(label(i).className).toContain("sm:not-sr-only");
      expect(label(i).textContent).toBe(steps[i].label);
    }
  });
});
