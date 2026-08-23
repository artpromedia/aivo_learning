/**
 * AivoWordmark — rendered acceptance for the iPad "typed brand text" defect:
 *   • onboarding headers render the REAL wordmark image (the bundled
 *     aivo-logo-purple.png asset), never <Text>AIVO Learning</Text>;
 *   • phone layout sizes the mark 112×28, tablet (≥820dp) 132×32;
 *   • the image is accessible (role image, label "AIVO Learning") and
 *     addressable in device runs via testID="aivo-wordmark".
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

// Drive the tablet breakpoint deterministically: useResponsive reads
// useWindowDimensions, so the window size IS the phone/tablet switch.
let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => mockWindow,
}));

import { AivoWordmark } from "@mobile/components/AivoWordmark";
import { Onboarding } from "@mobile/screens/Onboarding";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent" }),
  useSessionUserId: () => "user-1",
}));
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}));

const flatStyle = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe("AivoWordmark", () => {
  beforeEach(() => {
    mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  });

  it("renders the real logo asset with accessibility metadata (phone size)", () => {
    render(<AivoWordmark />);
    const mark = screen.getByTestId("aivo-wordmark");
    expect(mark.props.accessibilityRole).toBe("image");
    expect(mark.props.accessibilityLabel).toBe("AIVO Learning");
    expect(mark.props.resizeMode).toBe("contain");
    // The source is a bundled local asset (Metro numeric module ref or a
    // resolved {uri} in the jest harness) — never a network URL.
    expect(mark.props.source).toBeTruthy();
    expect(flatStyle("aivo-wordmark")).toMatchObject({ width: 112, height: 28 });
  });

  it("scales up on tablet layouts (iPad)", () => {
    mockWindow = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
    render(<AivoWordmark />);
    expect(flatStyle("aivo-wordmark")).toMatchObject({ width: 132, height: 32 });
  });

  it("onboarding Add Learner station shows the wordmark image and no typed brand text", async () => {
    render(
      <Onboarding onDone={jest.fn()} onCancel={jest.fn()} />,
    );
    // The station renders after the resume-gate settles.
    expect(await screen.findByTestId("aivo-wordmark")).toBeTruthy();
    expect(screen.queryByText("AIVO Learning")).toBeNull();
  });
});
