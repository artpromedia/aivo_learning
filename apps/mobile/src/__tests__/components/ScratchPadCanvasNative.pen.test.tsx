/**
 * HW-AG1-2: Native ScratchPadCanvasNative pen/palm arbitration —
 *   1. Pen pre-empts an active touch stroke (resting palm discarded).
 *   2. Once pen is seen, subsequent touch contacts are ignored for the session.
 *   3. Native eraser event (`eraser: true`) erases the targeted stroke.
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
      testID: (props.testID as string) ?? "stage-pointer-native-view",
    });
  };
  return {
    requireOptionalNativeModule: (name: string) => (name === "StagePointer" ? { name: "StagePointer" } : null),
    requireNativeViewManager: (name: string) => (name === "StagePointer" ? MockNativeView : null),
  };
});

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
}));

import { ScratchPadCanvasNative } from "../../components/ScratchPadCanvasNative";

describe("HW-AG1-2 ScratchPadCanvasNative pen & palm rejection", () => {
  beforeEach(() => {
    mockState.onPointerSample = null;
  });

  it("pre-empts active touch with pen, ignores later touch for the session, and erases on eraser:true", async () => {
    const onSubmit = jest.fn();
    const tree = render(
      <ScratchPadCanvasNative
        sessionId="sess-palm"
        pageId="page-1"
        template="blank"
        onAutosave={jest.fn().mockResolvedValue(true)}
        onSubmit={onSubmit}
      />,
    );

    const canvas = tree.getByTestId("turnin-canvas");
    fireEvent(canvas, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 600, height: 280 } },
    });

    // Resting palm touches down, then pen pre-empts it
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: { phase: "down", pointerId: 10, pointerType: "touch", samples: [{ x: 400, y: 200, tMs: 1000 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "move", pointerId: 10, pointerType: "touch", samples: [{ x: 410, y: 205, tMs: 1010 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "down", pointerId: 20, pointerType: "pen", samples: [{ x: 80, y: 90, tMs: 1020, pressure: 0.6 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "move", pointerId: 20, pointerType: "pen", samples: [{ x: 140, y: 90, tMs: 1036, pressure: 0.65 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "up", pointerId: 20, pointerType: "pen", samples: [{ x: 140, y: 90, tMs: 1044, pressure: 0.65 }] },
      });
      // Palm lifts — must NOT commit a touch stroke
      mockState.onPointerSample!({
        nativeEvent: { phase: "up", pointerId: 10, pointerType: "touch", samples: [{ x: 410, y: 205, tMs: 1060 }] },
      });
    });

    // Later touch in the same session must be ignored
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: { phase: "down", pointerId: 11, pointerType: "touch", samples: [{ x: 300, y: 180, tMs: 5000 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "up", pointerId: 11, pointerType: "touch", samples: [{ x: 320, y: 180, tMs: 5040 }] },
      });
    });

    await act(async () => {
      fireEvent.press(tree.getByText("submit"));
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [firstSnapshot] = onSubmit.mock.calls[0];
    expect(firstSnapshot.strokes).toHaveLength(1);
    expect(firstSnapshot.strokes[0].points[0].pointerType).toBe("pen");
    expect(firstSnapshot.strokes[0].points[0].x).toBe(80);

    // Native eraser tip erases the stroke
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: { phase: "down", pointerId: 21, pointerType: "pen", eraser: true, samples: [{ x: 80, y: 90, tMs: 6000 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "up", pointerId: 21, pointerType: "pen", eraser: true, samples: [{ x: 120, y: 90, tMs: 6020 }] },
      });
    });

    await act(async () => {
      fireEvent.press(tree.getByText("submit"));
    });

    expect(onSubmit).toHaveBeenCalledTimes(2);
    const [secondSnapshot] = onSubmit.mock.calls[1];
    expect(secondSnapshot.strokes).toHaveLength(0);
  });
});
