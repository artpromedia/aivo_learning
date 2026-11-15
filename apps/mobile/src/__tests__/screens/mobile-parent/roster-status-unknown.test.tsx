/**
 * D12 (owner accepted the recommended default on 2026-11-15): on the native
 * parent roster a learner whose setup no service answered for (`unknown`)
 * renders no status badge; known statuses keep theirs.
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { RosterStatusBadge } from "@mobile/screens/ParentHome";

const label = (key: "active" | "setup") => `badge.${key}`;

describe("RosterStatusBadge (D12)", () => {
  it("renders no badge for an unknown status", () => {
    const view = render(<RosterStatusBadge status="unknown" label={label} />);
    expect(view.toJSON()).toBeNull();
  });

  it("renders no badge for inactive, as before", () => {
    expect(render(<RosterStatusBadge status="inactive" label={label} />).toJSON()).toBeNull();
  });

  it("keeps the active and setup badges", () => {
    render(<RosterStatusBadge status="active" label={label} />);
    expect(screen.getByText("badge.active")).toBeTruthy();
    render(<RosterStatusBadge status="setup_needed" label={label} />);
    expect(screen.getByText("badge.setup")).toBeTruthy();
  });
});
