/**
 * AG6 (CS3, CS7) — Mobile low-stimulation lesson mode, Calm app-wide
 * "Dim everything" persistence, hapticsEnabled, extraHints, and photosensitive
 * protection.
 */
import * as React from "react";
import { Platform, Text, Vibration } from "react-native";
import { act, render, waitFor } from "@testing-library/react-native";

let mockCurrentUser: { userId: string; role: string; gradeBand?: string } | null = {
  userId: "lrn-ag6",
  role: "learner",
  gradeBand: "3-5",
};

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    currentUser: mockCurrentUser,
    setScreen: jest.fn(),
    canGoBack: false,
    goBack: jest.fn(),
  }),
}));

jest.mock("@mobile/shared", () => ({
  api: {
    getLearner: jest.fn().mockResolvedValue({ status: "success", data: { gradeBand: "3-5" } }),
  },
}));

jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", nativeName: (l: string) => l }),
  useTranslations: () => (k: string) => k,
}));

import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import {
  _resetMobileCalmDimForTests,
  readMobileCalmDim,
  triggerMobileHaptic,
  writeMobileCalmDim,
} from "@mobile/lib/lowStimulation";

function ProfileProbe() {
  const p = useLearnerProfile();
  return (
    <Text testID="ag6-probe">
      {JSON.stringify({
        lowStimulation: p.lowStimulation,
        calmDimmed: p.calmDimmed,
        photosensitive: p.photosensitive,
        cviPresentation: p.cviPresentation,
        hapticsEnabled: p.hapticsEnabled,
        extraHints: p.extraHints,
        calmAudioCues: p.calmAudioCues,
        quietCelebration: p.quietCelebration,
        reduceMotion: p.a11y.reduceMotion,
        motionBudget: p.a11y.motionBudget,
      })}
    </Text>
  );
}

describe("AG6 (CS3, CS7) — Mobile LearnerProfileProvider low-stimulation, Calm dim, haptics & extraHints", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    _resetMobileCalmDimForTests();
    mockCurrentUser = { userId: "lrn-ag6", role: "learner", gradeBand: "3-5" };
  });

  afterEach(() => {
    global.fetch = originalFetch;
    act(() => {
      _resetMobileCalmDimForTests();
    });
    jest.restoreAllMocks();
  });

  it("seeds lowStimulation, hapticsEnabled, extraHints, calmAudioCues, and quietCelebration from canonical prefs", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        prefs: {
          lowStimulation: true,
          hapticsEnabled: true,
          extraHints: true,
          calmAudioCues: true,
          quietCelebration: true,
        },
      }),
    }) as unknown as typeof fetch;

    const screen = render(
      <LearnerProfileProvider>
        <ProfileProbe />
      </LearnerProfileProvider>,
    );

    await waitFor(() => {
      const data = JSON.parse(screen.getByTestId("ag6-probe").props.children);
      expect(data.lowStimulation).toBe(true);
      expect(data.hapticsEnabled).toBe(true);
      expect(data.extraHints).toBe(true);
      expect(data.calmAudioCues).toBe(true);
      expect(data.quietCelebration).toBe(true);
      expect(data.reduceMotion).toBe(true);
      expect(data.motionBudget).toBe(0);
    });
  });

  it("enforces photosensitive protection: forces lowStimulation, zero motion, and suppresses haptics", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        prefs: {
          photosensitive: true,
          hapticsEnabled: true,
          lowStimulation: false,
        },
      }),
    }) as unknown as typeof fetch;

    const screen = render(
      <LearnerProfileProvider>
        <ProfileProbe />
      </LearnerProfileProvider>,
    );

    await waitFor(() => {
      const data = JSON.parse(screen.getByTestId("ag6-probe").props.children);
      expect(data.photosensitive).toBe(true);
      expect(data.lowStimulation).toBe(true);
      expect(data.reduceMotion).toBe(true);
      expect(data.motionBudget).toBe(0);
      expect(data.hapticsEnabled).toBe(false);
    });
  });

  it("propagates Calm 'Dim everything' across the whole mobile learner app until undone", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ prefs: {} }),
    }) as unknown as typeof fetch;

    const screen = render(
      <LearnerProfileProvider>
        <ProfileProbe />
      </LearnerProfileProvider>,
    );

    expect(JSON.parse(screen.getByTestId("ag6-probe").props.children).calmDimmed).toBe(false);

    act(() => {
      writeMobileCalmDim("lrn-ag6", true);
    });

    await waitFor(() => {
      const data = JSON.parse(screen.getByTestId("ag6-probe").props.children);
      expect(data.calmDimmed).toBe(true);
      expect(data.lowStimulation).toBe(true);
      expect(data.quietCelebration).toBe(true);
      expect(data.reduceMotion).toBe(true);
      expect(data.motionBudget).toBe(0);
    });
    expect(readMobileCalmDim("lrn-other")).toBe(false);

    act(() => {
      writeMobileCalmDim("lrn-ag6", false);
    });

    await waitFor(() => {
      const data = JSON.parse(screen.getByTestId("ag6-probe").props.children);
      expect(data.calmDimmed).toBe(false);
      expect(data.lowStimulation).toBe(false);
    });
  });

  it("gates triggerMobileHaptic on hapticsEnabled and blocks when reducedMotion or photosensitive", () => {
    const vibSpy = jest.spyOn(Vibration, "vibrate").mockImplementation(() => {});
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });

    try {
      expect(triggerMobileHaptic(false)).toBe(false);
      expect(triggerMobileHaptic(true, { photosensitive: true })).toBe(false);
      expect(triggerMobileHaptic(true, { reducedMotion: true })).toBe(false);
      expect(vibSpy).not.toHaveBeenCalled();

      expect(triggerMobileHaptic(true, { durationMs: 25 })).toBe(true);
      expect(vibSpy).toHaveBeenCalledWith(25);
    } finally {
      Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
    }
  });
});
