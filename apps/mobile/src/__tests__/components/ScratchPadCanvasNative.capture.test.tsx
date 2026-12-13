/**
 * HW-AG1-1: ScratchPadCanvasNative mounts the native StagePointer view when
 * available so stylus events become `pointerType: "pen"` with `t`, `pressure`,
 * and optional `tiltX`/`tiltY`, while respecting stroke/point caps and thinning.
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

describe("HW-AG1-1 ScratchPadCanvasNative StagePointer pen capture", () => {
  beforeEach(() => {
    mockState.onPointerSample = null;
  });

  it("mounts StagePointer native view and records pen, touch, and mouse pointer streams with t and pressure", async () => {
    const onAutosave = jest.fn().mockResolvedValue(true);
    const onSubmit = jest.fn();
    const tree = render(
      <ScratchPadCanvasNative
        sessionId="sess-hw1"
        pageId="page-1"
        template="math_grid"
        onAutosave={onAutosave}
        onSubmit={onSubmit}
      />,
    );

    const nativeView = tree.queryByTestId("turnin-canvas") ?? tree.queryByTestId("stage-pointer-native-view");
    expect(nativeView).toBeTruthy();
    expect(mockState.onPointerSample).toBeInstanceOf(Function);

    fireEvent(nativeView!, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 600, height: 280 } },
    });

    // Touch stroke first (before pen locks session in HW-AG1-2)
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "down",
          pointerId: 1,
          pointerType: "touch",
          samples: [{ x: 30, y: 40, tMs: 1000 }],
        },
      });
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "move",
          pointerId: 1,
          pointerType: "touch",
          samples: [{ x: 60, y: 40, tMs: 1016 }],
        },
      });
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "up",
          pointerId: 1,
          pointerType: "touch",
          samples: [{ x: 60, y: 40, tMs: 1024 }],
        },
      });
    });

    // Pen stroke with coalesced samples and pressure
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "down",
          pointerId: 2,
          pointerType: "pen",
          samples: [{ x: 100, y: 120, tMs: 2000, pressure: 0.45 }],
        },
      });
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "move",
          pointerId: 2,
          pointerType: "pen",
          samples: [
            { x: 120, y: 120, tMs: 2012, pressure: 0.62 },
            { x: 145, y: 125, tMs: 2024, pressure: 0.78 },
          ],
        },
      });
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "up",
          pointerId: 2,
          pointerType: "pen",
          samples: [{ x: 145, y: 125, tMs: 2032, pressure: 0.78 }],
        },
      });
    });

    // Mouse stroke
    act(() => {
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "down",
          pointerId: 3,
          pointerType: "mouse",
          samples: [{ x: 200, y: 50, tMs: 3000 }],
        },
      });
      mockState.onPointerSample!({
        nativeEvent: {
          phase: "up",
          pointerId: 3,
          pointerType: "mouse",
          samples: [{ x: 230, y: 50, tMs: 3020 }],
        },
      });
    });

    await act(async () => {
      fireEvent.press(tree.getByText("submit"));
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [snapshot] = onSubmit.mock.calls[0];
    expect(snapshot.strokes).toHaveLength(3);

    expect(snapshot.strokes[0].points[0]).toMatchObject({
      x: 30,
      y: 40,
      t: 0,
      pointerType: "touch",
    });

    const penStroke = snapshot.strokes[1];
    expect(penStroke.points.length).toBeGreaterThanOrEqual(3);
    expect(penStroke.points[0]).toMatchObject({
      x: 100,
      y: 120,
      t: 0,
      pointerType: "pen",
      pressure: 0.45,
    });
    expect(penStroke.points[1]).toMatchObject({
      x: 120,
      y: 120,
      t: 12,
      pointerType: "pen",
      pressure: 0.62,
    });
    expect(penStroke.points[2]).toMatchObject({
      x: 145,
      y: 125,
      t: 24,
      pointerType: "pen",
      pressure: 0.78,
    });

    expect(snapshot.strokes[2].points[0]).toMatchObject({
      x: 200,
      y: 50,
      t: 0,
      pointerType: "mouse",
    });
  });
});
