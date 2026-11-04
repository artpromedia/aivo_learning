// @vitest-environment jsdom
/**
 * FX05 — the parent add-learner step asks the EXACT grade (PreK, K, 1–12),
 * never a band; "not sure" narrows by age but still needs an exact grade;
 * the IEP answer travels with the create, and "unsure" shows the explainer.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const createLearner = vi.fn();
const resolveAffiliation = vi.fn();
vi.mock("@/lib/api", () => ({
  createLearner: (...a: unknown[]) => createLearner(...a),
  mintOperationKey: (prefix = "op") => `${prefix}.test-operation-key-00000001`,
  resolveAffiliation: (...a: unknown[]) => resolveAffiliation(...a),
  getAffiliation: vi.fn(),
  confirmAffiliation: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import AddLearnerPage from "../page";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull();
  await act(async () => el!.click());
};
const typeInto = async (sel: string, value: string) => {
  const input = q(sel) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const typeName = (value: string) => typeInto("#ln-name", value);
// FX10 made the curriculum ZIP a required companion field on this form.
const typeZip = (value = "94110") => typeInto("#ln-zip", value);
const cta = () =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => /Add learner|Continue|Create/i.test(b.textContent ?? "") && !b.hasAttribute("aria-pressed")) as HTMLButtonElement;

beforeEach(() => {
  createLearner.mockReset();
  createLearner.mockResolvedValue({ status: "success", data: { id: "l-1" } });
  resolveAffiliation.mockReset();
  resolveAffiliation.mockResolvedValue({ status: "success", data: null });
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("FX05 add learner — exact grade", () => {
  it("offers all 14 exact grades and no band picker by default", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    const chips = view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])');
    expect(chips).toHaveLength(14);
    expect(q('[data-testid="exact-grade-K"]')?.getAttribute("aria-label")).toBe("Kindergarten");
    expect(q('[data-testid="exact-grade-6"]')?.getAttribute("aria-label")).toBe("Grade 6");
    expect(view.intlErrors).toEqual([]);
  });

  it("requires a grade, then forwards the exact grade and IEP answer unchanged", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeZip();
    expect(cta().disabled).toBe(true);
    await click(q('[data-testid="exact-grade-2"]'));
    await click(Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Yes") ?? null);
    expect(q('[data-testid="iep-yes-next"]')).not.toBeNull();
    expect(cta().disabled).toBe(false);
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Maya",
        grade: "2",
        iep: "yes",
        zipCode: "94110",
        country: "US",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
  });

  it("reuses the same idempotency key when retrying after a network error", async () => {
    createLearner
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "l-1" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeZip();
    await click(q('[data-testid="exact-grade-2"]'));

    await click(cta());
    await click(cta());

    expect(createLearner).toHaveBeenCalledTimes(2);
    const [firstInput] = createLearner.mock.calls[0]!;
    const [secondInput] = createLearner.mock.calls[1]!;
    expect(firstInput).toEqual(secondInput);
    expect(firstInput.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
  });

  it("'not sure' narrows by age band but still needs an exact grade", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Leo");
    await typeZip();
    const toggle = q('button[aria-expanded="false"]');
    await click(toggle);
    expect(view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])')).toHaveLength(0);
    const band = Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent?.startsWith("6–8")) ?? null;
    await click(band);
    const chips = Array.from(view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])'));
    expect(chips.map((c) => c.getAttribute("data-testid"))).toEqual(["exact-grade-6", "exact-grade-7", "exact-grade-8"]);
    expect(cta().disabled).toBe(true);
    await click(q('[data-testid="exact-grade-7"]'));
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        grade: "7",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
  });

  it("'unsure' about an IEP shows the short explainer", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await click(Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Not sure") ?? null);
    expect(q('[data-testid="iep-unsure-explainer"]')?.textContent).toContain("504");
  });

  it.each(WEB_LOCALES)("renders with no missing copy in %s", async (locale) => {
    view = await renderWithIntl(<AddLearnerPage />, { locale, messages: await messagesFor(locale) });
    expect(view.intlErrors).toEqual([]);
  });
});
