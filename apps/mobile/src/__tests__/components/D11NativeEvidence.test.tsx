import * as React from "react";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

const mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => mockWindow,
}));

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

import { ACCESS, C, REGISTER, isTabletSize, learnerTarget } from "@mobile/theme";
import { LearnerHeader } from "@mobile/components/LearnerHeader";
import { LessonShellHeader, PromptCard, StageRoadmap } from "@mobile/components/lessonShellW2";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";

const REPO_ROOT = path.resolve(__dirname, "../../../../..");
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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

describe("D11-R5: native phone and tablet layout, targets, text, contrast, logo, and labels", () => {
  it("phone (390x844): shows collapsed 6-step path by default and expands to all 6 named steps with >=64pt toggle and >=18pt labels", () => {
    mockWindow.width = 390;
    mockWindow.height = 844;
    expect(isTabletSize(390, 844)).toBe(false);

    render(<StageRoadmap variant="top" stageIndex={2} tutor={NOVA} started={true} />);

    expect(screen.getByTestId("lesson-roadmap-top")).toBeTruthy();
    expect(screen.getByTestId("lesson-step-counter")).toBeTruthy();
    const toggle = screen.getByTestId("lesson-roadmap-toggle");
    expect(toggle.props.accessibilityRole).toBe("button");
    expect(toggle.props.accessibilityState).toEqual({ expanded: false });
    const toggleStyle = StyleSheet.flatten(toggle.props.style);
    expect(toggleStyle.minHeight).toBeGreaterThanOrEqual(64);
    expect(screen.queryByTestId("lesson-roadmap-expanded")).toBeNull();

    fireEvent.press(toggle);
    expect(toggle.props.accessibilityState).toEqual({ expanded: true });
    const expanded = screen.getByTestId("lesson-roadmap-expanded");
    expect(expanded).toBeTruthy();

    // All six stages appear with accessible state labels and >=18pt text
    for (let i = 0; i < 6; i += 1) {
      const row = screen.getByTestId(`lesson-roadmap-step-${i}`);
      expect(typeof row.props.accessibilityLabel).toBe("string");
      expect(row.props.accessibilityLabel.length).toBeGreaterThan(0);
      const labelNode = screen.getByTestId(`lesson-roadmap-step-label-${i}`);
      expect(StyleSheet.flatten(labelNode.props.style).fontSize).toBeGreaterThanOrEqual(18);
    }

    fireEvent.press(toggle);
    expect(screen.queryByTestId("lesson-roadmap-expanded")).toBeNull();
  });

  it("tablet portrait (834x1112) and landscape (1112x834): classifies as tablet and shows all 6 named steps visible", () => {
    for (const [width, height] of [[834, 1112], [1112, 834]] as const) {
      mockWindow.width = width;
      mockWindow.height = height;
      expect(isTabletSize(width, height)).toBe(true);

      const { unmount } = render(<StageRoadmap variant="side" stageIndex={3} tutor={NOVA} started={true} />);
      expect(screen.getByTestId("lesson-roadmap-side")).toBeTruthy();
      expect(screen.getByTestId("lesson-step-counter")).toBeTruthy();
      for (let i = 0; i < 6; i += 1) {
        const row = screen.getByTestId(`lesson-roadmap-side-step-${i}`);
        expect(typeof row.props.accessibilityLabel).toBe("string");
        expect(row.props.accessibilityLabel.length).toBeGreaterThan(0);
      }
      unmount();
    }
  });

  it("meets D11 >= 64pt learner target floor across all registers and >= 18pt learner prompt text", () => {
    expect(ACCESS.learnerTarget).toBeGreaterThanOrEqual(64);
    for (const register of Object.keys(REGISTER) as Array<keyof typeof REGISTER>) {
      expect(learnerTarget(register)).toBeGreaterThanOrEqual(64);
      expect(learnerTarget(register, 72)).toBeGreaterThanOrEqual(72);
    }

    render(
      <PromptCard
        tutor={NOVA}
        stageKey="practice"
        text="Which fraction is larger: 3/4 or 2/3?"
        largeText={false}
        autoRead={false}
        onReadAloud={jest.fn()}
      />,
    );
    const promptNode = screen.getByTestId("lesson-prompt-heading");
    expect(promptNode.props.children).toBe("Which fraction is larger: 3/4 or 2/3?");
    expect(StyleSheet.flatten(promptNode.props.style).fontSize).toBeGreaterThanOrEqual(18);
  });

  it("passes WCAG AA >= 4.5:1 contrast across learner access and lesson-shell token pairs", () => {
    const pairs: Array<[string, string, string]> = [
      ["ACCESS.ink on ACCESS.page", ACCESS.ink, ACCESS.page],
      ["ACCESS.ink on ACCESS.surface", ACCESS.ink, ACCESS.surface],
      ["ACCESS.accent on ACCESS.surface", ACCESS.accent, ACCESS.surface],
      ["ACCESS.muted on ACCESS.surface", ACCESS.muted, ACCESS.surface],
      ["C.warmInk on C.card", C.warmInk, C.card],
      ["C.warmInkSoft on C.card", C.warmInkSoft, C.card],
      ["C.white on C.primary", C.white, C.primary],
      ["C.sessionSavedFg on C.sessionSavedBg", C.sessionSavedFg, C.sessionSavedBg],
      ["C.sessionSavingFg on C.sessionSavingBg", C.sessionSavingFg, C.sessionSavingBg],
      ["C.sessionOfflineFg on C.sessionOfflineBg", C.sessionOfflineFg, C.sessionOfflineBg],
      ["C.stateRecoveryFg on C.stateRecoveryBg", C.stateRecoveryFg, C.stateRecoveryBg],
    ];
    for (const [name, fg, bg] of pairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      expect(name.length).toBeGreaterThan(0);
    }
  });

  it("pins the official bundled logo SHA-256 and verifies screen-reader labels in LearnerHeader and LessonShellHeader", () => {
    const mobileLogoBytes = fs.readFileSync(path.join(REPO_ROOT, "apps/mobile/assets/aivo-logo-purple.png"));
    const webLogoBytes = fs.readFileSync(path.join(REPO_ROOT, "apps/web/public/assets/aivo-logo-purple.png"));
    const mobileHash = createHash("sha256").update(mobileLogoBytes).digest("hex");
    const webHash = createHash("sha256").update(webLogoBytes).digest("hex");
    expect(mobileHash).toBe(webHash);

    const headerTree = render(<LearnerHeader name="Sam" />);
    const headerLogo = screen.getByTestId("learner-header-logo");
    expect(headerLogo.props.source).toBe(OFFICIAL_LOGO);
    expect(headerLogo.props.accessibilityRole).toBe("image");
    expect(headerLogo.props.accessibilityLabel).toBe("Aivo Learning");
    const menuBtn = screen.getByTestId("learner-menu");
    expect(menuBtn.props.accessibilityRole).toBe("button");
    expect(typeof menuBtn.props.accessibilityLabel).toBe("string");
    headerTree.unmount();

    for (const narrow of [true, false]) {
      const shellTree = render(
        <LessonShellHeader tutor={NOVA} narrow={narrow} sessionState="saved" onExit={jest.fn()} />,
      );
      const chromeLogo = screen.getByTestId("lesson-chrome-logo");
      expect(chromeLogo.props.source).toBe(OFFICIAL_LOGO);
      expect(chromeLogo.props.accessibilityRole).toBe("image");
      expect(chromeLogo.props.accessibilityLabel).toBe("Aivo Learning");
      const exitBtn = screen.getByTestId("lesson-exit");
      expect(exitBtn.props.accessibilityRole).toBe("button");
      expect(typeof exitBtn.props.accessibilityLabel).toBe("string");
      shellTree.unmount();
    }
  });
});
