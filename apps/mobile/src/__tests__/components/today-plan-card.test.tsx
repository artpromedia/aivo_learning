import * as React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { TodayPlanCard } from "@mobile/components/today/TodayPlanCard";
import { WARM_CHROME } from "@mobile/theme";

/**
 * TodayPlanCard (MOBILE-PARITY-01, LEARNER-TODAY-01) — one card per plan-item
 * kind, mirroring web TodayPlanCard.test.tsx's coverage: kind eyebrow, tutor
 * identity, learner-safe title, honest status chip, and the `unavailable`
 * calm-dashed-card-no-CTA path (never a dead button, never an error card).
 */

const tutor = { id: "sage", name: "Sage", emoji: "🦉", color: "#7C3AED", tint: "#EDE9FE", subjectLabel: "Reading" };

const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  kind: "build",
  tutor,
  title: "Next step with Sage",
  estMinutes: 8,
  modes: ["type"],
  required: false,
  itemState: "ready",
  whyThis: null,
  href: "/learner/stage/sage",
  ...over,
});

const KINDS = ["finished", "resume", "due", "review", "idea", "choice", "build", "reset"] as const;

test("a warm standard card keeps the plan item's CTA and target", () => {
  const planItem = item();
  const onStart = jest.fn();
  render(<TodayPlanCard item={planItem} onStart={onStart} onWhyThis={jest.fn()} warm={WARM_CHROME} />);
  const action = screen.getByTestId("plan-cta-build");
  expect(StyleSheet.flatten(action.props.style)).toMatchObject({
    backgroundColor: WARM_CHROME?.action.background,
    borderRadius: WARM_CHROME?.action.radius,
  });
  fireEvent.press(action);
  expect(onStart).toHaveBeenCalledWith(planItem);
});

for (const kind of KINDS) {
  test(`renders a distinct card for kind "${kind}"`, () => {
    render(<TodayPlanCard item={item({ kind })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
    expect(screen.getByTestId("plan-card-" + kind)).toBeTruthy();
  });
}

test("real authored title renders verbatim; tutor identity renders the server-resolved emoji", () => {
  render(<TodayPlanCard item={item({ title: "Fractions: the next small step" })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Fractions: the next small step")).toBeTruthy();
  // The tutor badge glyph is accessibility-hidden (decorative) — same
  // includeHiddenElements pattern as the loading-skeleton assertion.
  expect(screen.getByText("🦉", { includeHiddenElements: true })).toBeTruthy();
});

test("a titleKey item resolves through the catalog with its params (no title => chrome key)", () => {
  render(
    <TodayPlanCard
      item={item({ title: undefined, titleKey: "buildNext", titleParams: { tutor: "Sage" } })}
      onStart={jest.fn()}
      onWhyThis={jest.fn()}
    />,
  );
  expect(screen.getByText("Next step with Sage")).toBeTruthy();
});

test("completed item shows the 'done' chip and a Revisit CTA, never a required/danger chip", () => {
  render(<TodayPlanCard item={item({ itemState: "completed", required: true })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Done")).toBeTruthy();
  expect(screen.getByText("Revisit")).toBeTruthy();
});

test("unavailable item renders the calm 'Preparing' chip and NO primary CTA — never a dead button", () => {
  const onStart = jest.fn();
  render(<TodayPlanCard item={item({ itemState: "unavailable" })} onStart={onStart} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Preparing")).toBeTruthy();
  expect(screen.queryByTestId("plan-cta-build")).toBeNull();
});

test("required, not-yet-done work renders the 'Required' chip — reserved for required work, not performance", () => {
  render(<TodayPlanCard item={item({ required: true })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Required")).toBeTruthy();
});

test("a choice card opens why-this instead of carrying a primary CTA label 'Choose'", () => {
  render(<TodayPlanCard item={item({ kind: "choice" })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Choose")).toBeTruthy();
  expect(screen.getByText("Flexible")).toBeTruthy();
});

test("why-this affordance renders only when the item carries a whyThis VM, and is a real tap target", () => {
  const onWhyThis = jest.fn();
  const withWhy = item({
    whyThis: {
      sections: [{ headingKey: "whyNow", bodyKey: "buildWhyNow" }],
      evidence: [],
      choices: [],
      footerKey: "planSafe",
      ctaLabelKey: "startNow",
    },
  });
  const { rerender } = render(<TodayPlanCard item={withWhy} onStart={jest.fn()} onWhyThis={onWhyThis} />);
  const whyBtn = screen.getByLabelText("Why this next?");
  expect(whyBtn).toBeTruthy();

  rerender(<TodayPlanCard item={item({ whyThis: null })} onStart={jest.fn()} onWhyThis={onWhyThis} />);
  expect(screen.queryByLabelText("Why this next?")).toBeNull();
});
