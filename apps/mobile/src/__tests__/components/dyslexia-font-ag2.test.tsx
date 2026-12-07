/**
 * AG2 (CS1): Mobile Atkinson Hyperlegible font assets + canonical contract preference.
 *
 * Locks:
 *  1. Atkinson Hyperlegible TTF files (400 & 700) and SIL OFL 1.1 license are
 *     vendored under apps/mobile/assets/fonts and registered in app.json + App.tsx.
 *  2. LearnerReadingProvider switches ApprovedType <Text> to Atkinson Hyperlegible
 *     with loose letterSpacing and comfortable lineHeight when dyslexiaFriendlyFont
 *     is enabled.
 *  3. LearnerProfileProvider seeds dyslexiaFriendlyFont from the shared canonical
 *     accessibility-preferences contract instead of a hardcoded local toggle.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { StyleSheet } from "react-native";
import { render, screen, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ currentUser: { userId: "learner-dys-1", role: "learner", gradeBand: "G3_5" } }),
}));

jest.mock("@mobile/shared", () => ({
  api: {
    getLearner: jest.fn(async () => ({ status: "success", data: { id: "learner-dys-1", gradeBand: "G3_5" } })),
  },
}));

import { LearnerReadingProvider, Text } from "@mobile/components/ApprovedType";
import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import { DYSLEXIA_FONT } from "@mobile/theme";

const MOBILE_ROOT = path.resolve(__dirname, "../../..");

describe("AG2 — mobile Atkinson Hyperlegible assets and registration", () => {
  it("bundles Atkinson Hyperlegible 400/700 TTFs and SIL OFL 1.1 license and registers them in app.json and App.tsx", () => {
    const fontsDir = path.join(MOBILE_ROOT, "assets/fonts");
    const regular = path.join(fontsDir, "AtkinsonHyperlegible_400Regular.ttf");
    const bold = path.join(fontsDir, "AtkinsonHyperlegible_700Bold.ttf");
    const license = path.join(fontsDir, "AtkinsonHyperlegible-OFL.txt");

    expect(fs.statSync(regular).size).toBeGreaterThan(20_000);
    expect(fs.statSync(bold).size).toBeGreaterThan(20_000);
    expect(fs.readFileSync(license, "utf8")).toContain("SIL Open Font License");

    const appJson = JSON.parse(fs.readFileSync(path.join(MOBILE_ROOT, "app.json"), "utf8"));
    const fontPlugin = appJson.expo.plugins.find(
      (entry: unknown) => Array.isArray(entry) && entry[0] === "expo-font",
    );
    expect(fontPlugin[1].fonts).toContain("./assets/fonts/AtkinsonHyperlegible_400Regular.ttf");
    expect(fontPlugin[1].fonts).toContain("./assets/fonts/AtkinsonHyperlegible_700Bold.ttf");

    const appTsx = fs.readFileSync(path.join(MOBILE_ROOT, "App.tsx"), "utf8");
    expect(appTsx).toContain("AtkinsonHyperlegible_400Regular");
    expect(appTsx).toContain("AtkinsonHyperlegible_700Bold");
  });
});

describe("AG2 — ApprovedType + LearnerProfileProvider dyslexia typography", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("applies Atkinson Hyperlegible regular/bold and loose spacing under LearnerReadingProvider", () => {
    render(
      <LearnerReadingProvider dyslexiaFriendlyFont={true} largeText={false}>
        <Text testID="body-line" style={{ fontSize: 16 }}>
          Reading line
        </Text>
        <Text testID="heading-line" accessibilityRole="header" style={{ fontSize: 20 }}>
          Lesson heading
        </Text>
      </LearnerReadingProvider>,
    );

    const bodyStyle = StyleSheet.flatten(screen.getByTestId("body-line").props.style);
    expect(bodyStyle.fontFamily).toBe(DYSLEXIA_FONT.regular);
    expect(bodyStyle.letterSpacing).toBeGreaterThanOrEqual(0.5);
    expect(bodyStyle.lineHeight).toBeGreaterThanOrEqual(25);

    const headingStyle = StyleSheet.flatten(screen.getByTestId("heading-line").props.style);
    expect(headingStyle.fontFamily).toBe(DYSLEXIA_FONT.bold);
    expect(headingStyle.letterSpacing).toBeGreaterThanOrEqual(0.5);
  });

  it("reads dyslexiaFriendlyFont from the shared accessibility-preferences contract", async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        prefs: { dyslexiaFriendlyFont: true, largeText: false },
      }),
    })) as unknown as typeof fetch;

    function Probe() {
      const { dyslexiaFriendlyFont } = useLearnerProfile();
      return (
        <Text testID="probe-text" style={{ fontSize: 16 }}>
          {dyslexiaFriendlyFont ? "dyslexia-on" : "dyslexia-off"}
        </Text>
      );
    }

    render(
      <LearnerProfileProvider>
        <Probe />
      </LearnerProfileProvider>,
    );

    await waitFor(() => expect(screen.getByText("dyslexia-on")).toBeTruthy());
    const style = StyleSheet.flatten(screen.getByTestId("probe-text").props.style);
    expect(style.fontFamily).toBe(DYSLEXIA_FONT.regular);
  });
});

describe("AG2 / CC2 parity — mobile learnerRenderSettings matches render-settings-parity.json", () => {
  const { learnerRenderSettings } = require("@aivo/accessibility-contract") as typeof import("@aivo/accessibility-contract");
  const fixturePath = path.resolve(
    MOBILE_ROOT,
    "../../packages/accessibility-contract/fixtures/render-settings-parity.json",
  );
  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
    cases: Array<{
      name: string;
      prefs: Record<string, unknown> | null;
      sensory: { visual?: string | null; auditory?: string | null; mode?: string | null } | null;
      expected: {
        dyslexiaFont: boolean;
        lowStimulation: boolean;
        hapticsEnabled: boolean;
        extraHints: boolean;
      };
    }>;
  };

  it.each(fixture.cases)("case: $name", ({ prefs, sensory, expected }) => {
    expect(learnerRenderSettings(prefs, sensory)).toEqual(expected);
  });
});
