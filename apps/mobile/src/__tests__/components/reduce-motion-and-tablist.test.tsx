import * as React from "react";
import { Modal } from "react-native";
import { render } from "@testing-library/react-native";

let mockReduceMotion = true;

jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    useSafeAreaInsets: () => insets,
    SafeAreaInsetsContext: React.createContext(insets),
  };
});

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    tierId: "early",
    setTierId: jest.fn(),
    level: 2,
    setLevel: jest.fn(),
    presentationMode: "supported",
    setPresentationMode: jest.fn(),
    scanning: false,
    setScanning: jest.fn(),
    audioFirst: false,
    setAudioFirst: jest.fn(),
    scanDelayMs: 1500,
    setScanDelayMs: jest.fn(),
    theme: {
      text: "#1C1733",
      textMuted: "#5C5470",
      card: "#FFFFFF",
      cardBorder: "#ECE7F6",
      bg: "#FFFFFF",
      accent: "#FFB700",
      accentInk: "#854D0E",
    },
    a11y: { hitTarget: 48, reduceMotion: mockReduceMotion, showSecondary: true, showTertiary: true },
  }),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    scenario: "populated",
    screen: "home",
    activeTab: "home",
    setScreen: jest.fn(),
    navigate: jest.fn(),
    openMore: jest.fn(),
    availableRoles: ["learner"],
    switchRole: jest.fn(),
    logout: jest.fn(),
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: () => null,
}));

import { WhyThisSheet } from "@mobile/components/today/WhyThisSheet";
import { BottomTabs, LearnerTabBar, NavRail } from "@mobile/components/navchrome";

const sampleItem = {
  id: "plan-1",
  kind: "lesson",
  title: "Compare fractions",
  estMinutes: 10,
  tutor: { slug: "math", name: "Math", subjectLabel: "Math" },
  whyThis: {
    sections: [],
    evidence: [],
    choices: [],
    footerKey: "planSafe",
    ctaLabelKey: "title",
  },
} as never;

describe("RT-52: reduce-motion modals and tablist accessibility roles", () => {
  it("WhyThisSheet uses animationType='none' when reduceMotion is enabled and 'slide' otherwise", () => {
    mockReduceMotion = true;
    const reduced = render(
      <WhyThisSheet item={sampleItem} onClose={jest.fn()} onStart={jest.fn()} onChoose={jest.fn()} />,
    );
    expect(reduced.UNSAFE_getByType(Modal).props.animationType).toBe("none");
    reduced.unmount();

    mockReduceMotion = false;
    const standard = render(
      <WhyThisSheet item={sampleItem} onClose={jest.fn()} onStart={jest.fn()} onChoose={jest.fn()} />,
    );
    expect(standard.UNSAFE_getByType(Modal).props.animationType).toBe("slide");
  });

  it("BottomTabs, LearnerTabBar, and NavRail expose accessibilityRole='tablist'", () => {
    const bottom = render(<BottomTabs role="parent" onMore={jest.fn()} />);
    expect(bottom.UNSAFE_getAllByProps({ accessibilityRole: "tablist" }).length).toBeGreaterThan(0);
    bottom.unmount();

    const learner = render(<LearnerTabBar />);
    expect(learner.UNSAFE_getAllByProps({ accessibilityRole: "tablist" }).length).toBeGreaterThan(0);
    learner.unmount();

    const rail = render(<NavRail role="learner" />);
    expect(rail.UNSAFE_getAllByProps({ accessibilityRole: "tablist" }).length).toBeGreaterThan(0);
  });
});
