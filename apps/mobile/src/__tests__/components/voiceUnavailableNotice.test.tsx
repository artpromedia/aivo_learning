import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import * as Speech from "expo-speech";
import { VoiceUnavailableNotice, voiceAvailabilityFor } from "@mobile/components/VoiceUnavailableNotice";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, vals?: Record<string, string>) => `${key}:${vals?.language ?? ""}`,
}));
jest.mock("expo-speech", () => ({ getAvailableVoicesAsync: jest.fn() }));

const voices = Speech.getAvailableVoicesAsync as jest.Mock;

describe("VoiceUnavailableNotice", () => {
  it("matches voices on the base language", () => {
    expect(voiceAvailabilityFor([], "ar")).toBe("unknown");
    expect(voiceAvailabilityFor([{ language: "de-DE" }], "de")).toBe("available");
    expect(voiceAvailabilityFor([{ language: "en-US" }], "hi")).toBe("unavailable");
  });

  it("says so calmly when no voice speaks the lesson language", async () => {
    voices.mockResolvedValue([{ language: "en-US" }]);
    const screen = render(<VoiceUnavailableNotice lang="hi" enabled languageName={(l) => `name-${l}`} />);
    await waitFor(() => expect(screen.getByTestId("lesson-voice-unavailable")).toBeTruthy());
    expect(screen.getByText("voiceUnavailable:name-hi")).toBeTruthy();
  });

  it("stays silent when a voice exists, read-aloud is off, or the language is unknown", async () => {
    voices.mockResolvedValue([{ language: "hi-IN" }]);
    const a = render(<VoiceUnavailableNotice lang="hi" enabled languageName={(l) => l} />);
    await waitFor(() => expect(voices).toHaveBeenCalled());
    expect(a.queryByTestId("lesson-voice-unavailable")).toBeNull();
    voices.mockResolvedValue([{ language: "en-US" }]);
    const b = render(<VoiceUnavailableNotice lang="ar" enabled={false} languageName={(l) => l} />);
    const c = render(<VoiceUnavailableNotice lang={null} enabled languageName={(l) => l} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(b.queryByTestId("lesson-voice-unavailable")).toBeNull();
    expect(c.queryByTestId("lesson-voice-unavailable")).toBeNull();
  });
});
