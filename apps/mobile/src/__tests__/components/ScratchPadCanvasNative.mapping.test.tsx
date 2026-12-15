import * as React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { ScratchPadCanvasNative } from "../../components/ScratchPadCanvasNative";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
}));

describe("AG1-5 ScratchPadCanvasNative pointer-to-viewBox mapping (MI-03)", () => {
  const widths = [375, 768, 1024];
  const height = 280;

  it.each(widths)(
    "sizes viewBox to measured container (%d x 280) and maps centre and every edge to the matching viewBox point",
    (width) => {
      const onSubmit = jest.fn();
      const onAutosave = jest.fn().mockResolvedValue(true);
      const tree = render(
        <ScratchPadCanvasNative
          sessionId="sess-1"
          pageId="page-1"
          template="blank"
          onAutosave={onAutosave}
          onSubmit={onSubmit}
        />,
      );

      // Find the canvas responder container (has onLayout + onResponderGrant)
      const canvasWrap = tree.UNSAFE_getAllByType(require("react-native").View).find(
        (node) => typeof node.props.onResponderGrant === "function" && typeof node.props.onLayout === "function",
      );
      expect(canvasWrap).toBeTruthy();

      fireEvent(canvasWrap!, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width, height } },
      });

      // The rendered Svg viewBox must match the measured container dimensions so no letterboxing occurs.
      const svgNode = tree.UNSAFE_getByType(require("react-native-svg").default);
      expect(svgNode.props.viewBox).toBe(`0 0 ${width} ${height}`);

      const probes = [
        { x: width / 2, y: height / 2 },
        { x: 0, y: height / 2 },
        { x: width, y: height / 2 },
        { x: width / 2, y: 0 },
        { x: width / 2, y: height },
      ];

      for (const p of probes) {
        fireEvent(canvasWrap!, "responderGrant", {
          nativeEvent: { locationX: p.x, locationY: p.y },
        });
        fireEvent(canvasWrap!, "responderRelease", {
          nativeEvent: { locationX: p.x, locationY: p.y },
        });
      }

      // Inspect the rendered stroke paths to verify points landed under the touch coordinates.
      const paths = tree.UNSAFE_getAllByType(require("react-native-svg").Path);
      expect(paths.length).toBe(probes.length);
      probes.forEach((p, idx) => {
        const d: string = paths[idx].props.d;
        const m = /^M\s+([\d.]+)\s+([\d.]+)/.exec(d);
        expect(m).toBeTruthy();
        expect(Number(m![1])).toBeCloseTo(p.x, 1);
        expect(Number(m![2])).toBeCloseTo(p.y, 1);
      });
    },
  );
});
