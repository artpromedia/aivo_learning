import * as React from "react";
import { Text as RNText } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

import { ScopeGate } from "@mobile/components/LearnerPicker";

describe("B17 (RT-40): ScopeGate distinguishes loading, error, and confirmed permission denial", () => {
  it("shows loading (never 'Not shared') while effective permissions are still loading", () => {
    const ui = render(
      <ScopeGate
        scope="caregiver"
        noAccess={false}
        mustChoose={false}
        hasActive
        permitted={false}
        loading={false}
        effectiveLoading
        sectionKey="sessions"
      >
        <RNText>Secret content</RNText>
      </ScopeGate>,
    );

    expect(ui.getByTestId("scope-gate-loading")).toBeTruthy();
    expect(ui.queryByText(/Not shared/i)).toBeNull();
    expect(ui.queryByText("Secret content")).toBeNull();
  });

  it("shows unavailable with Retry (never 'Not shared') when effective permissions read fails", () => {
    const onRetry = jest.fn();
    const ui = render(
      <ScopeGate
        scope="caregiver"
        noAccess={false}
        mustChoose={false}
        hasActive
        permitted={false}
        loading={false}
        effectiveError
        onRetry={onRetry}
        sectionKey="sessions"
      >
        <RNText>Secret content</RNText>
      </ScopeGate>,
    );

    expect(ui.getByTestId("scope-gate-error")).toBeTruthy();
    expect(ui.queryByText(/Not shared/i)).toBeNull();
    fireEvent.press(ui.getByTestId("scope-gate-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows unavailable with Retry (never blank screen) when grants list read fails", () => {
    const onRetry = jest.fn();
    const ui = render(
      <ScopeGate
        scope="caregiver"
        noAccess={false}
        mustChoose={false}
        hasActive={false}
        permitted={false}
        loading={false}
        grantsError
        onRetry={onRetry}
        sectionKey="goals"
      >
        <RNText>Secret content</RNText>
      </ScopeGate>,
    );

    expect(ui.getByTestId("scope-gate-error")).toBeTruthy();
    expect(ui.queryByText(/Not shared/i)).toBeNull();
    fireEvent.press(ui.getByTestId("scope-gate-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows 'Not shared' only after a successful read confirms the permission is absent", () => {
    const ui = render(
      <ScopeGate
        scope="caregiver"
        noAccess={false}
        mustChoose={false}
        hasActive
        permitted={false}
        loading={false}
        grantsError={false}
        effectiveLoading={false}
        effectiveError={false}
        sectionKey="reports"
      >
        <RNText>Secret content</RNText>
      </ScopeGate>,
    );

    expect(ui.getByTestId("scope-gate-not-shared")).toBeTruthy();
    expect(ui.getByText("Not shared")).toBeTruthy();
    expect(ui.queryByText("Secret content")).toBeNull();
  });
});
