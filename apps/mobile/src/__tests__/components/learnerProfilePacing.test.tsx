import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Pressable, View } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import { resolveMobileLearnerPresentation } from "@mobile/lib/learnerPresentationAdapter";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    currentUser: { role: "learner", userId: "learner-pacing-1", gradeBand: "3-5" },
  }),
}));

jest.mock("@mobile/shared", () => ({
  api: {
    getLearner: jest.fn(async () => ({ status: "success", data: { gradeBand: "3-5" } })),
  },
}));

function ProfileProbe() {
  const profile = useLearnerProfile();
  return (
    <View>
      <Text testID="shorter-steps">{String(profile.shorterSteps)}</Text>
      <Text testID="break-reminders">{String(profile.breakReminders)}</Text>
      <Text testID="keyboard-optimized">{String(profile.keyboardOptimized)}</Text>
      <Pressable testID="toggle-shorter" onPress={() => profile.setShorterSteps(!profile.shorterSteps)} />
      <Pressable testID="toggle-breaks" onPress={() => profile.setBreakReminders(!profile.breakReminders)} />
      <Pressable testID="toggle-keyboard" onPress={() => profile.setKeyboardOptimized(!profile.keyboardOptimized)} />
    </View>
  );
}

describe("AG2-4 mobile pacing parity (shorterSteps, breakReminders, keyboardOptimized)", () => {
  const origFetch = global.fetch;

  afterEach(() => {
    global.fetch = origFetch;
    jest.restoreAllMocks();
  });

  it("hydrates shorterSteps, breakReminders, and keyboardOptimized from canonical accessibility-preferences and syncs updates", async () => {
    const fetchMock = jest.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return { ok: true, json: async () => ({ ok: true }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          prefs: {
            shorterSteps: true,
            breakReminders: true,
            keyboardOptimized: true,
          },
        }),
      } as Response;
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const ui = render(
      <LearnerProfileProvider>
        <ProfileProbe />
      </LearnerProfileProvider>,
    );

    await waitFor(() => {
      expect(ui.getByTestId("shorter-steps").props.children).toBe("true");
      expect(ui.getByTestId("break-reminders").props.children).toBe("true");
      expect(ui.getByTestId("keyboard-optimized").props.children).toBe("true");
    });

    await act(async () => {
      fireEvent.press(ui.getByTestId("toggle-shorter"));
    });
    expect(ui.getByTestId("shorter-steps").props.children).toBe("false");
    const postCalls = fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "POST");
    expect(postCalls.length).toBeGreaterThanOrEqual(1);
    expect(JSON.parse(String(postCalls[0]![1]!.body))).toMatchObject({
      learnerId: "learner-pacing-1",
      shorterSteps: false,
    });
  });

  it("defaults all three fields safely to false outside LearnerProfileProvider", () => {
    const ui = render(<ProfileProbe />);
    expect(ui.getByTestId("shorter-steps").props.children).toBe("false");
    expect(ui.getByTestId("break-reminders").props.children).toBe("false");
    expect(ui.getByTestId("keyboard-optimized").props.children).toBe("false");
  });

  it("wires shorterSteps, breakReminders, and keyboardOptimized into resolveMobileLearnerPresentation matching web", () => {
    const pres = resolveMobileLearnerPresentation({
      register: "g35",
      renderProfile: {
        chunking: false,
        breakReminders: false,
        extraWaitTime: false,
      },
      learnerProfile: {
        shorterSteps: true,
        breakReminders: true,
        keyboardOptimized: true,
      },
    });
    expect(pres.pacing).toBe("extended");
    expect(pres.chunking).toBe(true);
    expect(pres.breakReminders).toBe(true);
    expect(pres.keyboardOptimized).toBe(true);
    expect(pres.preferredResponseMethod).toBe("type");

    // Switch scanning stays higher priority than keyboardOptimized (matching web)
    const switchPres = resolveMobileLearnerPresentation({
      register: "g35",
      learnerProfile: {
        scanning: true,
        keyboardOptimized: true,
      },
    });
    expect(switchPres.preferredResponseMethod).toBe("switch");
  });
});
