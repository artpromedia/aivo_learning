/**
 * Activation-v2 screen contracts — the acceptance criteria a reviewer or
 * regulator would check by hand, pinned as component tests:
 *
 *   B2  the consent checkbox starts UNCHECKED and the CTA is disabled until
 *       it is checked (affirmative consent — never pre-ticked)
 *   B2  nothing is transmitted from the consent screen except the local
 *       affirmation (recordConsentAffirmation), and only after the check
 *   B3  the third-party AI toggle defaults OFF
 *   F1  Free renders FIRST, is selectable in ONE action, and resolves only
 *       on the server-confirmed activation (no fake success)
 *   F1  an already-entitled learner sees the no-resell surface (journey 4)
 */
import * as React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import {
  AiDisclosureScreen,
  CoppaConsentScreen,
} from "@mobile/features/activation-v2/screens/ConsentScreens";
import { PlanScreen } from "@mobile/features/activation-v2/screens/PlanScreen";
import { AlreadyCoveredError } from "@mobile/features/activation-v2/api/activationApi";

// The scaffold pulls safe-area insets; give it a stable frame.
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const affirmation = {
  affirmationId: "affirmation-x",
  policyVersion: "August 26, 2026",
  coppaVersion: "August 15, 2026",
  authority: "parent" as const,
  aiProcessingAllowed: false,
  affirmedAt: "2026-08-26T00:00:00.000Z",
};

describe("B2 — COPPA consent", () => {
  const apiMock = {
    recordConsentAffirmation: jest.fn().mockResolvedValue(affirmation),
    getCurrentPolicyVersions: jest
      .fn()
      .mockResolvedValue({ privacy: "August 26, 2026", coppa: "August 15, 2026" }),
  };

  beforeEach(() => jest.clearAllMocks());

  function mount(onGranted = jest.fn()) {
    return {
      onGranted,
      ...render(
        <CoppaConsentScreen
          api={apiMock}
          authority="parent"
          onGranted={onGranted}
          onDeclined={jest.fn()}
          onPolicy={jest.fn()}
          onBack={jest.fn()}
        />,
      ),
    };
  }

  it("starts UNCHECKED and records nothing until the affirmative check + agree", async () => {
    const { getByTestId, onGranted } = mount();
    expect(getByTestId("act-coppa-checkbox").props.accessibilityState.checked).toBe(false);

    // Agreeing WITHOUT the check must be a no-op (announced, not granted).
    fireEvent.press(getByTestId("act-coppa-agree"));
    await waitFor(() => expect(apiMock.recordConsentAffirmation).not.toHaveBeenCalled());
    expect(onGranted).not.toHaveBeenCalled();

    fireEvent.press(getByTestId("act-coppa-checkbox"));
    expect(getByTestId("act-coppa-checkbox").props.accessibilityState.checked).toBe(true);
    fireEvent.press(getByTestId("act-coppa-agree"));
    await waitFor(() => expect(onGranted).toHaveBeenCalledWith(affirmation));
    expect(apiMock.recordConsentAffirmation).toHaveBeenCalledWith({
      authority: "parent",
      aiProcessingAllowed: false,
    });
  });

  it("offers decline as a real, visible path", () => {
    const { getByTestId } = mount();
    expect(getByTestId("act-coppa-decline")).toBeTruthy();
  });
});

describe("B3 — third-party AI disclosure", () => {
  it("the toggle defaults OFF and saving without touching it decides false", () => {
    const onDecided = jest.fn();
    const { getByTestId } = render(<AiDisclosureScreen onDecided={onDecided} onBack={jest.fn()} />);
    expect(getByTestId("act-ai-toggle").props.value).toBe(false);
    fireEvent.press(getByTestId("act-ai-save"));
    // Declined path shows B4 first (onDecided fires from there) — the save
    // itself must NOT have decided true.
    expect(onDecided).not.toHaveBeenCalledWith(true);
  });

  it("an explicit opt-in decides true", () => {
    const onDecided = jest.fn();
    const { getByTestId } = render(<AiDisclosureScreen onDecided={onDecided} onBack={jest.fn()} />);
    fireEvent(getByTestId("act-ai-toggle"), "valueChange", true);
    fireEvent.press(getByTestId("act-ai-save"));
    expect(onDecided).toHaveBeenCalledWith(true);
  });
});

describe("F1 — plan placement + Free one-tap", () => {
  const baseProps = {
    learnerName: "Alex",
    planMeta: {
      pro: { name: "AIVO Pro", priceLabel: "$119.00", trialDays: 14 },
      premium: { name: "AIVO Premium", priceLabel: "$149.99", trialDays: 14 },
    },
    storePriceFor: () => null,
    storeRail: "none" as const,
    alreadyResolvedPlan: null,
    onChoosePaid: jest.fn(),
    onRestore: jest.fn(),
  };

  it("Free is a single action and resolves only after the server confirms", async () => {
    let confirmed = false;
    const onResolved = jest.fn();
    const onContinueFree = jest.fn().mockImplementation(async () => {
      confirmed = true;
    });
    const { getByTestId } = render(
      <PlanScreen {...baseProps} onContinueFree={onContinueFree} onResolved={onResolved} />,
    );
    fireEvent.press(getByTestId("plan-free-continue"));
    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(confirmed).toBe(true);
  });

  it("a failed free activation does NOT resolve the step", async () => {
    const onResolved = jest.fn();
    const onContinueFree = jest.fn().mockRejectedValue(new Error("billing down"));
    const { getByTestId } = render(
      <PlanScreen {...baseProps} onContinueFree={onContinueFree} onResolved={onResolved} />,
    );
    fireEvent.press(getByTestId("plan-free-continue"));
    await waitFor(() => expect(onContinueFree).toHaveBeenCalled());
    expect(onResolved).not.toHaveBeenCalled();
  });

  it("Free answered 'this learner is already covered' renders the no-resell surface, not the failure copy (h4)", async () => {
    const onResolved = jest.fn();
    const onContinueFree = jest.fn().mockRejectedValue(new AlreadyCoveredError("premium"));
    const { getByTestId, queryByTestId, queryByText } = render(
      <PlanScreen {...baseProps} onContinueFree={onContinueFree} onResolved={onResolved} />,
    );
    fireEvent.press(getByTestId("plan-free-continue"));
    await waitFor(() => expect(getByTestId("act-plan-resolved")).toBeTruthy());
    expect(queryByTestId("plan-free-continue")).toBeNull();
    expect(queryByText(/couldn|try again/i)).toBeNull();
    // Continuing is the parent's action; Free was never claimed.
    expect(onResolved).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("act-plan-resolved-continue"));
    expect(onResolved).toHaveBeenCalledTimes(1);
  });

  it("an existing entitlement renders the no-resell surface instead of the cards", () => {
    const onResolved = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <PlanScreen
        {...baseProps}
        alreadyResolvedPlan="premium"
        onContinueFree={jest.fn()}
        onResolved={onResolved}
      />,
    );
    expect(queryByTestId("plan-free-continue")).toBeNull();
    expect(queryByTestId("plan-pro-card")).toBeNull();
    fireEvent.press(getByTestId("act-plan-resolved-continue"));
    expect(onResolved).toHaveBeenCalled();
  });

  it("renders Free BEFORE the paid cards in the tree (plan-order contract)", () => {
    const { toJSON } = render(
      <PlanScreen {...baseProps} onContinueFree={jest.fn()} onResolved={jest.fn()} />,
    );
    const flat = JSON.stringify(toJSON());
    const freeAt = flat.indexOf("act-plan-free-card");
    const proAt = flat.indexOf("plan-pro-card");
    expect(freeAt).toBeGreaterThan(-1);
    expect(proAt).toBeGreaterThan(-1);
    expect(freeAt).toBeLessThan(proAt);
  });
});
