// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import Family from "./Family";
import messages from "./familyMessages.json";

vi.mock("./LessonButton", () => ({
  default: ({ children }: {children: ReactNode}) => <button type="button">{children}</button>,
}));
vi.mock("@aivo/public-claims-registry", () => ({renderableClaims: () => []}));
afterEach(cleanup);

describe("Family pages", () => {
  it.each(Object.keys(messages) as Array<keyof typeof messages>)(
    "uses the selected %s language and keyboard order", (locale) => {
      const t = messages[locale];
      render(<Family path="/" locale={locale} />);
      const tabs = screen.getAllByRole("tab");
      expect(tabs.map((el) => el.textContent)).toEqual(t.stageLabels);
      const next = locale === "ar" ? 4 : 1;
      fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
      expect(document.activeElement).toBe(tabs[next]);
      expect(tabs[next].getAttribute("aria-selected")).toBe("true");
      expect(within(screen.getByRole("tabpanel")).getByText(t.stageTitles[next])).toBeTruthy();
      fireEvent.keyDown(tabs[next], {key: "Home"});
      expect(document.activeElement).toBe(tabs[0]);
      fireEvent.click(tabs[3]);
      expect(within(screen.getByRole("tabpanel")).getByRole("link").getAttribute("href"))
        .toBe("/platform/tour#compare-fractions");
    }
  );
  it("keeps the sample report distinct from the pilot, with navigable questions", () => {
    render(<Family path="/families" locale="en" />);
    expect(screen.getByText(messages.en.fiction)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", {name: messages.en.studio}));
    expect(screen.getByText(messages.en.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", {name: messages.en.profile}));
    expect(screen.getByText(messages.en.library).getAttribute("href")).toBe("/trust/ai-governance");
    expect(document.querySelector("[data-record]")).toBeNull();
    const question = screen.getByText(messages.en.iep);
    fireEvent.click(question);
    expect(question.closest("details")?.open).toBe(true);
  });
  it("passes through the billing component without adding a second offer", () => {
    render(<Family path="/families/pricing" locale="en"><p>Catalog unavailable</p></Family>);
    expect(screen.getByText("Catalog unavailable")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\$/);
    expect(screen.getByText(messages.en.schools).getAttribute("href")).toBe("/institutions/schools-districts#cost");
  });
});
