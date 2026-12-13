/**
 * HW-AG1-4: Mobile crash reports and turn-in logs must NEVER carry stroke
 * coordinates, point arrays, SVG paths, or rendered ink images.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { StagePointerEvent } from "../../components/learner-stage/pointerInputNative";

const mockState: {
  onPointerSample: ((e: { nativeEvent: StagePointerEvent }) => void) | null;
} = { onPointerSample: null };

jest.mock("expo-modules-core", () => {
  const ReactLocal = require("react");
  const { View: RNView } = require("react-native");
  const MockNativeView = (props: Record<string, unknown>) => {
    mockState.onPointerSample = props.onPointerSample as typeof mockState.onPointerSample;
    return ReactLocal.createElement(RNView, {
      ...props,
      testID: (props.testID as string) ?? "turnin-canvas",
    });
  };
  return {
    requireOptionalNativeModule: (name: string) => (name === "StagePointer" ? { name: "StagePointer" } : null),
    requireNativeViewManager: (name: string) => (name === "StagePointer" ? MockNativeView : null),
  };
});

jest.mock("@mobile/i18n", () => ({
  useLocale: () => "en",
  useTranslations: () => {
    const t = (key: string) => key;
    t.raw = (key: string) => key;
    return t;
  },
}));

jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
  ScanModalScope: ({ children }: { children: React.ReactNode }) => children,
  ScanControlBar: () => null,
}));

import { scrubHandwritingFromCrashText } from "../../crashReport";
import { HomeworkScratchpadSheet } from "../../components/homeworkJourney";

describe("HW-AG1-4 mobile client stroke privacy (rule H1)", () => {
  it("redacts stroke JSON, point coordinates, SVG paths, and data:image URIs from crash reports", () => {
    const raw =
      'autosave failed strokes:[{"points":[{"x":317,"y":149}]}] path="M 317 149 L 411 203" img=data:image/png;base64,AAAA';
    const scrubbed = scrubHandwritingFromCrashText(raw);
    expect(scrubbed).not.toContain("317");
    expect(scrubbed).not.toContain("149");
    expect(scrubbed).not.toContain("411");
    expect(scrubbed).not.toContain("203");
    expect(scrubbed).not.toContain("data:image");
    expect(scrubbed).not.toContain("M 317");
  });

  it("emits zero coordinates or stroke arrays to console during a mobile turn-in", async () => {
    const spies = [
      jest.spyOn(console, "log").mockImplementation(() => {}),
      jest.spyOn(console, "info").mockImplementation(() => {}),
      jest.spyOn(console, "warn").mockImplementation(() => {}),
      jest.spyOn(console, "error").mockImplementation(() => {}),
      jest.spyOn(console, "debug").mockImplementation(() => {}),
    ];
    try {
      const turnInClient = {
        createSession: jest.fn(async () => ({ sessionId: "sp-priv", pageId: "pg-priv" })),
        autosave: jest.fn(async () => ({ accepted: true })),
        submit: jest.fn(async () => ({ submitted: true, artifactId: "a1", artifactRevision: 1, recognitionId: "r1" })),
        confirm: jest.fn(async () => ({ confirmed: true })),
      };
      const tree = render(
        <HomeworkScratchpadSheet
          learnerId="l-priv"
          assignmentId="ls-priv"
          stepId="step-priv"
          workMode="show_work"
          turnInEnabled
          turnInClient={turnInClient}
          onTurnIn={jest.fn()}
          onClose={jest.fn()}
          hitTarget={48}
        />,
      );

      act(() => {
        mockState.onPointerSample!({
          nativeEvent: { phase: "down", pointerId: 1, pointerType: "pen", samples: [{ x: 317, y: 149, tMs: 10, pressure: 0.7 }] },
        });
        mockState.onPointerSample!({
          nativeEvent: { phase: "up", pointerId: 1, pointerType: "pen", samples: [{ x: 411, y: 203, tMs: 30, pressure: 0.7 }] },
        });
      });

      await act(async () => {
        fireEvent.press(tree.getByTestId("turnin-submit"));
        await Promise.resolve();
      });
      fireEvent.changeText(tree.getByTestId("turnin-answer"), "3/4");
      await act(async () => {
        fireEvent.press(tree.getByTestId("turnin-confirm"));
        await Promise.resolve();
      });

      const allLogged = spies
        .flatMap((s) => s.mock.calls)
        .map((args) => args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "))
        .join("\n");
      expect(allLogged).not.toContain("317");
      expect(allLogged).not.toContain("149");
      expect(allLogged).not.toContain("411");
      expect(allLogged).not.toContain("203");
      expect(allLogged).not.toContain('"strokes"');
      expect(allLogged).not.toContain('"points"');
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});
