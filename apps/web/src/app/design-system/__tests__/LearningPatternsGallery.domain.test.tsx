// @vitest-environment jsdom
"use client";

import { render } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { DOMAIN_TASK_GALLERY_FIXTURES, P4_PATTERN_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
import LearningPatternsGallery from "../learning-patterns/LearningPatternsGallery";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, back: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/design-system/learning-patterns",
}));

const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

describe("domain learning-pattern gallery", () => {
  it("renders all 26 cards at every level without the unavailable state", () => {
    for (const fixture of DOMAIN_TASK_GALLERY_FIXTURES) {
      for (const level of levels) {
        const { container, unmount } = render(
          <NextIntlClientProvider locale="en" messages={messages as unknown as AbstractIntlMessages}>
            <LearningPatternsGallery initialState={{ pattern: fixture.cardId, register: "g35", level }} />
          </NextIntlClientProvider>,
        );
        expect(container.textContent).not.toContain("This activity can't be shown right now");
        const card = container.querySelector(`[data-pattern="${fixture.cardId}"]`);
        expect(card?.textContent).toContain(fixture.schema);
        unmount();
      }
    }
  });

  it("renders every P4 card at each density without an unavailable state", () => {
    for (const fixture of P4_PATTERN_GALLERY_FIXTURES) {
      for (const register of ["prek2", "g35", "g68", "g912"] as const) {
        const { container, unmount } = render(
          <NextIntlClientProvider locale="en" messages={messages as unknown as AbstractIntlMessages}>
            <LearningPatternsGallery initialState={{ pattern: fixture.cardId, register, level: "STANDARD" }} />
          </NextIntlClientProvider>,
        );
        expect(container.textContent).not.toContain("This activity can't be shown right now");
        expect(container.querySelector(`[data-pattern="${fixture.cardId}"]`)).toBeTruthy();
        unmount();
      }
    }
  });
});
