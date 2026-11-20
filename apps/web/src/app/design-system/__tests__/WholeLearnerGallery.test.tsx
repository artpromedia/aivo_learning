// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { WHOLE_LEARNER_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
import { renderWithIntl } from "@/test/render-with-intl";
import LearningPatternsGallery from "../learning-patterns/LearningPatternsGallery";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/design-system/learning-patterns" }));

describe("P8 gallery fixtures", () => {
  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$cardId renders its registered surface and source path", async f => {
    const r = await renderWithIntl(<LearningPatternsGallery initialState={{ pattern: f.cardId, register: "g912", level: "STANDARD", rm: "1" }} />);
    expect(r.container.querySelector(`[data-whole-schema="${f.schema}"]`)).not.toBeNull();
    expect(r.container.querySelector(`[data-pattern="${f.cardId}"]`)?.getAttribute("data-source-paths")).toBe("domain/wholeLearner/index.tsx");
    expect(r.container.querySelector('[data-reduced-motion="true"]')).not.toBeNull();
    expect(r.intlErrors).toEqual([]);
    r.unmount();
  });
});
