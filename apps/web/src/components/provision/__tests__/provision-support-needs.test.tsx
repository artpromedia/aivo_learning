// @vitest-environment jsdom
/**
 * FX05 — the provisioning wizard's optional "Support needs" step: every field
 * is skippable, and chosen hints travel with the create (the parent
 * assessment can overwrite them later).
 */
import * as React from "react";
import { act } from "react";
import { within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const provisionLearner = vi.fn();
vi.mock("@/lib/api", () => ({
  provisionLearner: (...a: unknown[]) => provisionLearner(...a),
  previewCurriculum: vi.fn(async () => ({ status: "success", data: null })),
  listDistrictSchools: vi.fn(async () => ({ status: "success", data: [] })),
}));
vi.mock("@/lib/api/useResult", () => ({ useResult: () => ({ data: [], status: "success" }) }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));

import { ProvisionLearnerWizard } from "../ProvisionLearnerWizard";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const byText = (text: string) =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(text)) as HTMLButtonElement | undefined;
const click = async (el: HTMLElement | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.click());
};
const type = async (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

beforeEach(() => {
  provisionLearner.mockReset();
  provisionLearner.mockResolvedValue({ status: "error", error: { message: "stop" } });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

async function toSupportStep() {
  view = await renderWithIntl(<ProvisionLearnerWizard audience="school" />);
  await type(q("input") as HTMLInputElement, "Jordan Rivera");
  await click(byText("Continue"));
  expect(view.container.textContent).toContain("Support needs (optional)");
}

async function finish() {
  await click(byText("Continue"));
  await type(q('input[type="email"]') as HTMLInputElement, "guardian@example.com");
  await click(byText("Continue"));
  await click(byText("Continue"));
  await click(byText("Continue"));
  await click(byText("Provision learner"));
}

describe("FX05 provisioning support-needs step", () => {
  it("labels the grade and district school selects", async () => {
    view = await renderWithIntl(<ProvisionLearnerWizard audience="district" />);
    expect(within(view.container).getByRole("combobox", { name: "Grade" })).toBeTruthy();

    await type(q("input") as HTMLInputElement, "Jordan Rivera");
    await click(byText("Continue"));
    await click(byText("Continue"));
    await type(q('input[type="email"]') as HTMLInputElement, "guardian@example.com");
    await click(byText("Continue"));
    await click(byText("Continue"));

    expect(within(view.container).getByRole("combobox", { name: "School" })).toBeTruthy();
  });

  it("is optional — skipping it sends no support fields", async () => {
    await toSupportStep();
    expect(byText("Continue")!.disabled).toBe(false);
    await finish();
    const sent = provisionLearner.mock.calls[0][0];
    expect(sent).toMatchObject({ name: "Jordan Rivera", guardianEmail: "guardian@example.com" });
    expect(sent.hasIep).toBeUndefined();
    expect(sent.functioningLevelHint).toBeUndefined();
    expect(sent.sensoryFlags).toBeUndefined();
    expect(sent.country).toBeUndefined();
    expect(view!.intlErrors).toEqual([]);
  });

  it("forwards the chosen IEP, functioning and sensory hints", async () => {
    await toSupportStep();
    await click(q('[data-testid="support-iep-yes"]'));
    const select = q("#support-functioning") as HTMLSelectElement;
    await act(async () => {
      select.value = "LOW_VERBAL";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(q('[data-testid="support-sensory-auditory"]'));
    await finish();
    expect(provisionLearner.mock.calls[0][0]).toMatchObject({
      hasIep: "yes",
      functioningLevelHint: "LOW_VERBAL",
      sensoryFlags: ["auditory"],
    });
    expect(view!.container.textContent).toContain("Uses a few words to communicate");
  });
});
