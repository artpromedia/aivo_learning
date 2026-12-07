import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import * as Speech from "expo-speech";

jest.mock("expo-speech", () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => [
    { language: "en-US", identifier: "en", name: "English", quality: "Default" },
    { language: "ar-SA", identifier: "ar", name: "Arabic", quality: "Default" },
    { language: "fr-FR", identifier: "fr", name: "French", quality: "Default" },
  ]),
}));

import { LocaleProvider } from "@mobile/i18n";
import { speak, resetSpeechStateForTest, refreshAvailableVoices, subscribeMissingVoice } from "@mobile/speak";

describe("B12 (RT-29): read-aloud defaults to the active app locale", () => {
  beforeEach(() => {
    jest.mocked(Speech.speak).mockClear();
    jest.mocked(Speech.stop).mockClear();
    jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValue([
      { language: "en-US", identifier: "en", name: "English", quality: "Default" as never },
      { language: "ar-SA", identifier: "ar", name: "Arabic", quality: "Default" as never },
      { language: "fr-FR", identifier: "fr", name: "French", quality: "Default" as never },
    ]);
    resetSpeechStateForTest();
  });

  it("under locale 'ar', speak('x') passes an Arabic language tag, while an explicit lang wins", async () => {
    render(
      <LocaleProvider initialLocale="ar">
        <React.Fragment />
      </LocaleProvider>,
    );

    await waitFor(() => {
      speak("x");
      expect(Speech.speak).toHaveBeenCalledWith(
        "x",
        expect.objectContaining({ language: "ar-SA" }),
      );
    });

    jest.mocked(Speech.speak).mockClear();
    speak("bonjour", { lang: "fr-FR" });
    expect(Speech.speak).toHaveBeenCalledWith(
      "bonjour",
      expect.objectContaining({ language: "fr-FR" }),
    );
  });

  it("suppresses wrong-voice playback and signals missing voice when device lacks that language", async () => {
    jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValue([
      { language: "en-US", identifier: "en", name: "English", quality: "Default" as never },
    ]);
    const missingListener = jest.fn();
    const unsub = subscribeMissingVoice(missingListener);
    const onDone = jest.fn();

    render(
      <LocaleProvider initialLocale="ar">
        <React.Fragment />
      </LocaleProvider>,
    );
    await refreshAvailableVoices();
    missingListener.mockClear();

    speak("مرحبا", { onDone });
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(missingListener).toHaveBeenCalledWith("ar-SA");
    expect(onDone).toHaveBeenCalledTimes(1);
    unsub();
  });
});
