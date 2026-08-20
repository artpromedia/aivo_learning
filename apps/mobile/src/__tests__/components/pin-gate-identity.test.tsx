import * as React from "react";
import { render, screen } from "@testing-library/react-native";

/**
 * PIN-gate identity discipline (AIVO-DR-0021-C §04.4 / §09.4) — the unit-level
 * guard for the `learners[0]` bug behind run #111's
 * deeplink-multichild-pin-handoff:
 *
 *   1. A gate opened for a specific learner carries THAT learner's id as its
 *      record attribute (`pin-gate-root` accessibilityValue), whatever the
 *      roster order is.
 *   2. The greeting names the same learner (catalog copy, interpolated name).
 *   3. Swapping the roster order changes NOTHING — the caller's explicit
 *      learnerId prop is the only identity source.
 */
import { PinGate } from "@mobile/screens/PinGate";

const noop = () => {};

/** A parent of two; the gate is addressed to learner TWO. */
const ROSTERS: Array<Array<{ id: string; firstName: string }>> = [
  [
    { id: "l-alpha", firstName: "Mia" },
    { id: "l-beta", firstName: "Leo" },
  ],
  // Same family, swapped order — must not matter.
  [
    { id: "l-beta", firstName: "Leo" },
    { id: "l-alpha", firstName: "Mia" },
  ],
];

test.each(ROSTERS.map((roster, i) => [i, roster] as const))(
  "pin-gate-root carries learner TWO's id regardless of roster order (order %#)",
  (_i, roster) => {
    const beta = roster.find((l) => l.id === "l-beta")!;
    render(<PinGate name={beta.firstName} learnerId={beta.id} bg="#7C5CFC" onUnlock={noop} onExit={noop} />);
    const root = screen.getByTestId("pin-gate-root");
    expect(root.props.accessibilityValue).toEqual({ text: "l-beta" });
    // The greeting is the accessible heading and names learner TWO…
    const title = screen.getByTestId("pin-gate-title");
    expect(title.props.children).toContain("Leo");
    expect(title.props.accessibilityRole ?? title.parent?.props.accessibilityRole).toBeTruthy();
    // …and learner ONE's identity appears nowhere on the gate.
    expect(screen.queryByText(/Mia/)).toBeNull();
  },
);

test("the record attribute never falls back to the first roster entry", () => {
  // Render addressed to alpha to prove the attribute follows the PROP, not
  // any ambient ordering assumption baked into the component.
  render(<PinGate name="Mia" learnerId="l-alpha" bg="#7C5CFC" onUnlock={noop} onExit={noop} />);
  expect(screen.getByTestId("pin-gate-root").props.accessibilityValue).toEqual({ text: "l-alpha" });
});
