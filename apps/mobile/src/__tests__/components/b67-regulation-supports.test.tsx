/**
 * B6.7 (Gate B, regulation-supports delivery), served session to widget on
 * native. The render profile is built the way the server builds it
 * (@aivo/lesson-shell deriveAdaptationProfile from a support profile, then
 * renderProfileSchema.parse as the wire does) and passed to the widget the
 * way TutorStage passes `session.renderProfile`. Native also declares both
 * widgets on prepare, so the server serves them instead of refusing.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";
import { deriveAdaptationProfile, renderProfileSchema, type RenderProfile } from "@aivo/lesson-shell";
import type { RegulationSupportSource } from "@aivo/learner-ui/regulation-supports";
import { prepareClientCapabilities } from "@/lib/lesson-shell/clientCapabilities";
import { LessonRegulationSupportsNative } from "@mobile/components/RegulationSupportsNative";
import { mobileLessonClientCapabilities } from "@mobile/lib/learnerPresentationAdapter";

function servedProfile(regulation: string[] | null): RenderProfile {
  const derived = deriveAdaptationProfile({
    learnerTenantId: "t",
    tutorSlug: "nova",
    brain: null,
    supportProfile: (regulation ? { regulation: { supports: regulation } } : null) as never,
  });
  return renderProfileSchema.parse(JSON.parse(JSON.stringify(derived.renderProfile)));
}

function renderWidget(renderProfile: RenderProfile, paused = false) {
  return render(
    <LessonRegulationSupportsNative
      source={renderProfile as RegulationSupportSource | null}
      firstLabel="Practice"
      thenLabel="Check in"
      stepKey="session:step"
      plannedSeconds={null}
      paused={paused}
    />,
  );
}

describe("B6.7 native regulation supports", () => {
  it("native declares both widgets on prepare", () => {
    const product = Object.getOwnPropertyDescriptor(globalThis.navigator ?? {}, "product");
    Object.defineProperty(globalThis, "navigator", { value: { ...(globalThis.navigator ?? {}), product: "ReactNative" }, configurable: true });
    try {
      expect(prepareClientCapabilities({ ...mobileLessonClientCapabilities(), generated_actions: true })).toMatchObject({
        first_then: true,
        visual_timer: true,
        generated_actions: true,
      });
    } finally {
      if (product) Object.defineProperty(globalThis.navigator, "product", product);
    }
  });

  it("a served profile with both supports shows the strip and the timer", () => {
    const rp = servedProfile(["first_then", "visual_timer"]);
    expect(rp).toMatchObject({ firstThen: true, visualTimer: true });
    const ui = renderWidget(rp);
    expect(ui.getByTestId("lesson-first-then-strip")).toBeTruthy();
    expect(ui.getByTestId("lesson-visual-timer")).toBeTruthy();
  });

  it("one support shows only its widget", () => {
    const ui = renderWidget(servedProfile(["first_then"]));
    expect(ui.getByTestId("lesson-first-then-strip")).toBeTruthy();
    expect(ui.queryByTestId("lesson-visual-timer")).toBeNull();
  });

  it("a profile without them, or saying false, shows neither", () => {
    for (const rp of [servedProfile(null), { ...servedProfile(null), firstThen: false, visualTimer: false }]) {
      const ui = renderWidget(rp);
      expect(ui.queryByTestId("lesson-first-then-strip")).toBeNull();
      expect(ui.queryByTestId("lesson-visual-timer")).toBeNull();
      ui.unmount();
    }
  });

  it("the timer stays on screen while the learner is on a break", () => {
    const ui = renderWidget(servedProfile(["visual_timer"]), true);
    expect(ui.getByTestId("lesson-visual-timer")).toBeTruthy();
  });
});
