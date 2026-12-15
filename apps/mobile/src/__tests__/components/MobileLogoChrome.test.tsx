import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { Image } from "react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    screen: "home",
    setScreen: jest.fn(),
    logout: jest.fn(),
  }),
}));

jest.mock("@mobile/learnerProfile", () => {
  const { TIERS, a11yFor } = jest.requireActual("@mobile/tierTheme");
  return {
    useLearnerProfile: () => ({
      tierId: "early",
      setTierId: jest.fn(),
      level: 1,
      setLevel: jest.fn(),
      scanning: false,
      setScanning: jest.fn(),
      audioFirst: false,
      setAudioFirst: jest.fn(),
      scanDelayMs: 1500,
      setScanDelayMs: jest.fn(),
      theme: TIERS.early,
      a11y: a11yFor(1),
    }),
  };
});

jest.mock("@mobile/components/TutorTile", () => ({
  TutorTile: () => null,
}));

jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ScanModalScope: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ScanControlBar: () => null,
}));

jest.mock("@mobile/lib/useAnnounce", () => ({
  useAnnounce: jest.fn(),
}));

import { LearnerHeader } from "@mobile/components/LearnerHeader";
import { LessonShellHeader } from "@mobile/components/lessonShellW2";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";

const OFFICIAL_LOGO = require("@assets/aivo-logo-purple.png");

const NOVA: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  subject: "Math",
  promise: "Patterns and problem solving",
  color: "#5b21b6",
  tint: "#ede9fe",
  emoji: "🔵",
};

describe("D11-R3: mobile learner header & lesson chrome official logo", () => {
  it("LearnerHeader renders the official bundled logo with a translated accessibilityLabel", () => {
    const { UNSAFE_getAllByType } = render(<LearnerHeader name="Sam" />);
    const logo = screen.getByTestId("learner-header-logo");
    expect(logo.props.source).toBe(OFFICIAL_LOGO);
    expect(logo.props.accessibilityRole).toBe("image");
    expect(logo.props.accessibilityLabel).toBe("Aivo Learning");
    expect(UNSAFE_getAllByType(Image).length).toBeGreaterThanOrEqual(1);
  });

  it("LessonShellHeader renders the official bundled logo with a translated accessibilityLabel on phone", () => {
    render(
      <LessonShellHeader
        tutor={NOVA}
        narrow={true}
        sessionState="saved"
        onExit={jest.fn()}
      />,
    );
    const logo = screen.getByTestId("lesson-chrome-logo");
    expect(logo.props.source).toBe(OFFICIAL_LOGO);
    expect(logo.props.accessibilityRole).toBe("image");
    expect(logo.props.accessibilityLabel).toBe("Aivo Learning");
  });

  it("LessonShellHeader renders the official bundled logo with a translated accessibilityLabel on tablet", () => {
    render(
      <LessonShellHeader
        tutor={NOVA}
        narrow={false}
        sessionState="saved"
        onExit={jest.fn()}
      />,
    );
    const logo = screen.getByTestId("lesson-chrome-logo");
    expect(logo.props.source).toBe(OFFICIAL_LOGO);
    expect(logo.props.accessibilityRole).toBe("image");
    expect(logo.props.accessibilityLabel).toBe("Aivo Learning");
  });
});
