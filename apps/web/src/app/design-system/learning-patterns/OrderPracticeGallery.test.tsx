// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClientStep } from "@aivo/lesson-shell/client";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import LearningPatternsPage from "./page";
import { OrderPractice } from "@/components/learner/stage/kit/OrderPractice";

vi.mock("./LearningPatternsGallery", () => ({ default: () => <div>patterns</div> }));
vi.mock("./NovaGallery", () => ({ default: () => <div>nova</div> }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("hidden"); } }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const page = (query: Record<string, string>) => LearningPatternsPage({ searchParams: Promise.resolve(query) });

describe("order practice gallery", () => {
  it("selects practice only by request and preserves production visibility", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "0");
    await expect(page({ practice: "order" })).rejects.toThrow("hidden");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "1");
    const { rerender } = render(await page({}));
    expect(screen.getByText("patterns")).toBeTruthy();
    rerender(await page({ nova: "1" }));
    expect(screen.getByText("nova")).toBeTruthy();
    rerender(await page({ practice: "order" }));
    expect(screen.getByRole("heading", { name: en.learningPatterns.prompts.sequence })).toBeTruthy();
  });

  it.each(["en", "ar"])("uses the official logo, six stages and a local review in %s", async (locale) => {
    const copy = locale === "ar" ? ar : en;
    const { container } = render(await page({ practice: "order", register: "g912", locale }));
    expect(container.firstElementChild?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    const logo = screen.getByRole("img", { name: copy.brand.logoAlt });
    expect(logo.getAttribute("src")).toBe("/assets/aivo-logo-purple-sm.png");
    expect(container.querySelector("[data-stage-coach] img")?.getAttribute("src")).toBe("/assets/cloud-coach/teen.svg");
    const path = container.querySelector("header > ol")!;
    expect([...path.querySelectorAll("li")].map((item) => item.textContent)).toEqual(
      Object.values(copy.learner.lesson.stages),
    );
    expect(path.querySelector('[aria-current="step"]')?.textContent).toBe(copy.learner.lesson.stages.practice);
    fireEvent.click(screen.getByText(copy.learnerScaffold.keepAnswer));
    expect(screen.getByText(copy.learner.lesson.stage.myAnswer)).toBeTruthy();
    fireEvent.click(screen.getByText(copy.generatedLessonWorkspace.revise));
    expect(screen.getByText(copy.learnerScaffold.keepAnswer)).toBeTruthy();
  });
});

const step: ClientStep = {
  id: "plain-order", kind: "order", stage: "practice", purpose: "practice",
  prompt: "Arrange the values", items: [{ t: "8" }, { t: "2" }, { t: "4" }],
};
const boardMessages = {
  learner: { lesson: { stage: en.learner.lesson.stage } },
  domain: { undo: en.domain.undo },
  learnerScaffold: { keepAnswer: en.learnerScaffold.keepAnswer },
  generatedLessonWorkspace: { revise: en.generatedLessonWorkspace.revise },
  learningPatterns: { stateLabels: en.learningPatterns.stateLabels },
};
function board(value: ClientStep, onConfirm = vi.fn()) {
  return (
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={boardMessages}>
      <OrderPractice step={value} register={null} minTargetPx={88} onConfirm={onConfirm} fallback={<div>original</div>} />
    </NextIntlClientProvider>
  );
}

describe("OrderPractice", () => {
  it("keeps tap placement, undo and keyboard moves local until confirmation of original item indexes", () => {
    const confirm = vi.fn();
    const { container } = render(board(step, confirm));
    expect(container.querySelector("section")?.style.getPropertyValue("--order-floor")).toBe("88px");
    const workspace = within(screen.getByRole("region", { name: en.learner.lesson.stage.kit.sequence }));
    fireEvent.click(workspace.getByText("8"));
    fireEvent.click(workspace.getByText("4"));
    expect(screen.getByRole("status").textContent).toContain("2 · 4 · 8");
    fireEvent.click(screen.getByText(en.domain.undo));
    expect(screen.getByRole("status").textContent).toContain("8 · 2 · 4");
    fireEvent.click(workspace.getByText("2"));
    fireEvent.keyDown(workspace.getByText("2"), { key: "ArrowUp" });
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(en.learnerScaffold.keepAnswer));
    expect(confirm.mock.calls).toEqual([[{ order: [1, 0, 2] }]]);
    fireEvent.click(screen.getByText(en.generatedLessonWorkspace.revise));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toContain("2 · 8 · 4");
  });

  it("clears a draft when the served step changes", () => {
    const { rerender } = render(board(step));
    fireEvent.click(screen.getByText("8"));
    fireEvent.click(screen.getByText("4"));
    rerender(board({ ...step, id: "fresh" }));
    expect(screen.getByRole("status").textContent).toContain("8 · 2 · 4");
  });

  it.each<Partial<ClientStep>>([
    { stage: "show" }, { purpose: "independent_check" }, { purpose: undefined },
    { isCheck: true }, { kind: "pads" }, { items: [] },
  ])("returns protected or unsupported steps to the caller (%j)", (change) => {
    const confirm = vi.fn();
    render(board({ ...step, ...change }, confirm));
    expect(screen.getByText("original")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
  });
});
