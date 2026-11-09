import * as React from "react";
import { render, fireEvent, screen, cleanup, within } from "@testing-library/react-native";
import Gallery, { prototypeLink } from "../../design-gallery/AdaptiveApprovalsGallery";
import { parseDeepLink } from "../../linking";
import { captureCases } from "../../../../web/src/app/design-system/adaptive-approvals/specimens";
import { Platform } from "react-native";

afterEach(cleanup);
describe("dev-only adaptive approval prototype", () => {
  it.each(captureCases)("renders $id", value => {
    render(<Gallery {...value} />);
    expect(screen.getByTestId("approval-screen")).toBeTruthy();
  });
  it.each(["loading", "offline", "unavailable", "denied", "stale", "iep"] as const)("renders the %s web recovery adapter without native findNodeHandle", state => {
    const descriptor = Object.getOwnPropertyDescriptor(Platform, "OS")!;
    Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
    try {
      render(<Gallery screen="detail" state={state} />);
      expect(screen.getByTestId("approval-screen")).toBeTruthy();
      const kind = { loading: "processing", offline: "offline", unavailable: "upstream-unavailable", denied: "forbidden", stale: "conflict", iep: "processing" }[state];
      expect(within(screen.getByTestId("recovery-" + kind)).getByRole("button", { name: "Back to suggestions" })).toBeTruthy();
    } finally {
      Object.defineProperty(Platform, "OS", descriptor);
    }
  });
  it("confirms an approval without claiming application", () => {
    render(<Gallery screen="detail" />);
    fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    expect(screen.queryByText("Confirmed receipt")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
    expect(screen.getByText("Confirmed receipt")).toBeTruthy();
    expect(screen.queryByText("Changes start from the next lesson.")).toBeNull();
  });
  it.each(["iep", "consent"] as const)("does not allow %s decisions", state => {
      render(<Gallery screen="detail" state={state} />);
      expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
  it("keeps parent authority after a delegated teacher decision", () => {
    render(<Gallery screen="detail" role="teacher" delegation type="delivery_level_change" />);
    fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
    expect(screen.getAllByText("Parent · waiting").length).toBeGreaterThan(0);
    expect(screen.queryByText("Confirmed receipt")).toBeNull();
  });
  it("uses the existing parent path and recommendations fragment", () => {
    expect(parseDeepLink(prototypeLink)).toMatchObject({ kind: "path", segments: ["parent", "learners", "learner-synthetic-01"], fragment: "recommendations" });
    render(<Gallery />);
    fireEvent.press(screen.getByRole("button", { name: "Preview notification entry" }));
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
  });
  it.each(["Amend", "Decline", "Not now"])("supports %s with explicit fixture confirmation", label => {
      render(<Gallery screen="detail" />);
      fireEvent.press(screen.getByRole("button", { name: label }));
      if (label === "Amend") fireEvent.changeText(screen.getByLabelText("Your proposed change"), "Optional visual cue");
      fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
      expect(screen.getByText("Confirmed receipt")).toBeTruthy();
  });
  it.each(["ar", "zh", "ja", "ko"] as const)("renders real %s messages", locale => {
      render(<Gallery locale={locale} screen="detail" />);
      expect(screen.queryByText("Review proposed changes to learning support.")).toBeNull();
      expect(screen.getByTestId("approval-screen")).toBeTruthy();
  });
});
