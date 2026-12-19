import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { TodayPlanCard } from "@mobile/components/today/TodayPlanCard";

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

for (const kind of KINDS) {
  test(`renders a distinct card for kind "${kind}"`, () => {
    render(<TodayPlanCard item={item({ kind })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
    expect(screen.getByTestId("plan-card-" + kind)).toBeTruthy();
  });
}

test("real authored title renders verbatim with translated subject and no tutor name or emoji", () => {
  render(<TodayPlanCard item={item({ title: "Fractions: the next small step" })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getByText("Fractions: the next small step")).toBeTruthy();
  expect(screen.getByText("Reading & Writing · about 8 min")).toBeTruthy();
  expect(screen.queryByText(/Sage/)).toBeNull();
  expect(screen.queryByText("🦉", { includeHiddenElements: true })).toBeNull();
});

test("a titleKey item resolves through the catalog without tutor names (no title => chrome key)", () => {
  render(
    <TodayPlanCard
      item={item({ title: undefined, titleKey: "buildNext" })}
      onStart={jest.fn()}
      onWhyThis={jest.fn()}
    />,
  );
  expect(screen.getByText("Next step")).toBeTruthy();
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

test("a choice card carries a single Choose CTA without a redundant status pill", () => {
  render(<TodayPlanCard item={item({ kind: "choice" })} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.getAllByText("Choose")).toHaveLength(1);
  expect(screen.queryByText("Flexible")).toBeNull();
});

test("why-this button is omitted from the learner card (P4)", () => {
  const withWhy = item({
    whyThis: {
      sections: [{ headingKey: "whyNow", bodyKey: "buildWhyNow" }],
      evidence: [],
      choices: [],
      footerKey: "planSafe",
      ctaLabelKey: "startNow",
    },
  });
  render(<TodayPlanCard item={withWhy} onStart={jest.fn()} onWhyThis={jest.fn()} />);
  expect(screen.queryByLabelText("Why this next?")).toBeNull();
});
