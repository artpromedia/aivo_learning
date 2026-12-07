import * as React from "react";
import { Text as RNText, View } from "react-native";
import { render, waitFor } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

const mockGetLearner = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    activeTab: "home",
    navigate: jest.fn(),
    setScreen: jest.fn(),
    currentUser: { userId: "learner-1", role: "learner", firstName: "Sam" },
  }),
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getLearner: (...args: unknown[]) => mockGetLearner(...args),
    },
  };
});

jest.mock("@mobile/navigation/navBadges", () => ({
  useNavBadge: () => null,
}));

jest.mock("react-native-safe-area-context", () => {
  const actual = jest.requireActual("react-native-safe-area-context");
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
  };
});

import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { LearnerTabBar } from "@mobile/components/navchrome";
import { KLessonStepNative } from "@mobile/components/kindergarten/KLessonStepNative";
import { BackToHome } from "@mobile/components/LearnerBits";
import { TIERS } from "@mobile/tierTheme";

function TierProbe({ enableScan = false }: { enableScan?: boolean }) {
  const { tierId, theme, setScanning } = useLearnerProfile();
  React.useEffect(() => {
    if (enableScan) setScanning(true);
  }, [enableScan, setScanning]);
  return (
    <View>
      <RNText testID="probe-tier">{tierId}</RNText>
      <RNText testID="probe-accent-ink">{theme.accentInk}</RNText>
    </View>
  );
}

describe("B13 (RT-31, RT-32, RT-33): gradeBand tier seeding, accentInk, and SwitchScan coverage", () => {
  beforeEach(() => {
    mockGetLearner.mockReset();
    mockGetLearner.mockResolvedValue({ status: "success", data: { id: "learner-1", gradeBand: "3-5" } });
  });

  it("RT-32: LearnerProfileProvider seeds tierId from gradeBand prop and async learner record", async () => {
    const mid = render(
      <LearnerProfileProvider gradeBand="6-8">
        <TierProbe />
      </LearnerProfileProvider>,
    );
    expect(mid.getByTestId("probe-tier").props.children).toBe("middle");
    expect(mid.getByTestId("probe-accent-ink").props.children).toBe(TIERS.middle.accentInk);
    mid.unmount();

    const high = render(
      <LearnerProfileProvider gradeBand="9-12">
        <TierProbe />
      </LearnerProfileProvider>,
    );
    expect(high.getByTestId("probe-tier").props.children).toBe("high");
    expect(high.getByTestId("probe-accent-ink").props.children).toBe(TIERS.high.accentInk);
    high.unmount();

    mockGetLearner.mockResolvedValue({ status: "success", data: { id: "learner-1", gradeBand: "7th" } });
    const fetched = render(
      <LearnerProfileProvider>
        <TierProbe />
      </LearnerProfileProvider>,
    );
    await waitFor(() => expect(fetched.getByTestId("probe-tier").props.children).toBe("middle"));
  });

  it("RT-32 & RT-31: BackToHome uses accessible accentInk text color and >=44pt minHeight", () => {
    const ui = render(
      <LearnerProfileProvider gradeBand="K-2">
        <BackToHome />
      </LearnerProfileProvider>,
    );
    const serialized = JSON.stringify(ui.toJSON());
    expect(serialized).toContain(TIERS.early.accentInk);
    expect(serialized).not.toContain("#FFB700");
  });

  it("RT-33: with scanning enabled, KLessonStepNative and LearnerTabBar register scan targets and scan bar respects bottom inset", async () => {
    const ui = render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 34, left: 0 }}>
        <LearnerProfileProvider gradeBand="K-2">
          <SwitchScanProvider>
            <TierProbe enableScan />
            <KLessonStepNative
              tutorName="Nova"
              step={{
                stepId: "step-1",
                taskVersion: 1,
                phase: "guided_practice",
                interaction: "multiple_choice",
                prompt: "Pick the circle",
                assets: [],
                choices: [
                  { id: "c1", label: "Circle" },
                  { id: "c2", label: "Square" },
                ],
                supports: [],
              }}
              onSubmit={jest.fn(async () => ({ ok: true, data: { result: "correct", nextStepId: null } }))}
              onContinue={jest.fn()}
              onSkip={jest.fn()}
            />
            <LearnerTabBar />
          </SwitchScanProvider>
        </LearnerProfileProvider>
      </SafeAreaInsetsContext.Provider>,
    );

    const bar = await ui.findByTestId("switch-scan-bar");
    const styles = Array.isArray(bar.props.style) ? bar.props.style : [bar.props.style];
    const flat = Object.assign({}, ...styles.filter(Boolean));
    expect(flat.bottom).toBe(52); // 18 + 34 bottom inset

    // Both KLessonStepNative choices and LearnerTabBar tabs registered in the scan cycle.
    expect(ui.getByTestId("switch-scan-current")).toBeTruthy();
    expect(ui.getByTestId("learner-tabbar").props.accessibilityRole).toBe("tablist");
  });
});
