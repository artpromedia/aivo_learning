import { render, fireEvent, act } from "@testing-library/react-native";
import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { DomainTaskPanel } from "../../components/lessonShellDomain";
import type { Step } from "@aivo/lesson-shell";

const t = (k: string, v?: Record<string, string | number>) =>
  v ? `${k}:${JSON.stringify(v)}` : k;

function step(schema: string, payload: unknown, scored = true): Step {
  return {
    id: "s1", kind: "mcq", stage: "practice",
    domainTask: { schema, construct: "c", scored, payload },
  } as unknown as Step;
}

function panel(schema: string, payload: unknown, scored = true, readAloud?: (text: string, opts?: { lang?: string }) => void) {
  const onRespond = jest.fn();
  const r = render(<DomainTaskPanel step={step(schema, payload, scored)} onRespond={onRespond} readAloud={readAloud} t={t} />);
  return { ...r, onRespond };
}

describe("D03 mobile domain surfaces", () => {
  it("Sage renders construct + submits", () => {
    const { getByTestId, getAllByText, onRespond } = panel("SAGE-DEC@v1", { words: ["cat"] });
    expect(getByTestId("sage-construct")).toBeTruthy();
    fireEvent.press(getAllByText("domain.check")[0]);
    expect(onRespond).toHaveBeenCalled();
  });

  it("EchoComm AAC board sends joined message", () => {
    const { getByText, onRespond } = panel("ECHO-COMM@v1", { aacBoard: ["want"] }, true, jest.fn());
    const boardLegend = getByText("domain.echo.boardAria");
    expect(StyleSheet.flatten(boardLegend.props.style)).toMatchObject({
      position: "absolute", width: 1, height: 1, opacity: 0,
    });
    fireEvent.press(getByText("want"));
    fireEvent.press(getByText("domain.send"));
    expect(onRespond).toHaveBeenCalledWith({ message: "want" });
  });

  it("EchoComm comprehension plays its prompt aloud", () => {
    const readAloud = jest.fn();
    const { getByTestId } = panel("ECHO-COMM@v1", {
      mode: "comprehension",
      prompt: "Listen to this message.",
      choices: ["hello", "goodbye"],
    }, true, readAloud);
    expect(getByTestId("echo-hear-prompt")).toBeTruthy();
    fireEvent.press(getByTestId("echo-hear-prompt"));
    expect(readAloud).toHaveBeenCalledWith("Listen to this message.", { scope: "stimulus" });
  });

  it("PixelCode honest run-unavailable", () => {
    const { getByTestId } = panel("PIXEL-CODE@v1", {});
    expect(getByTestId("pixel-run-unavailable")).toBeTruthy();
  });
  it("PixelCode does not display an execution result without its served program", () => {
    const { queryByTestId } = panel("PIXEL-CODE@v1", { execution: { status: "ok", stdout: "hi" } });
    expect(queryByTestId("pixel-run-result")).toBeNull();
  });
  it("PixelCode renders execution result", () => {
    const { getByTestId } = panel("PIXEL-CODE@v1", { program: "print(1)", execution: { status: "ok", stdout: "hi" } });
    expect(getByTestId("pixel-run-result")).toBeTruthy();
  });
  it("PixelCode identifies served program output as stale after edits", () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    try {
      const { getByTestId } = panel("PIXEL-CODE@v1", { program: "print(1)", execution: { status: "ok", stdout: "1" } });
      expect(getByTestId("pixel-example-program").props.children).toBe("print(1)");
      fireEvent.changeText(getByTestId("pixel-editor"), "print(2)");
      expect(getByTestId("pixel-run-stale")).toBeTruthy();
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith("domain.pixel.outputStale");
    } finally {
      announce.mockRestore();
    }
  });

  it("MuseProcess unscored note + share", () => {
    const { getByTestId, getByText, onRespond } = panel("MUSE-PROC@v1", { prompt: "p" }, false);
    expect(getByTestId("domain-unscored")).toBeTruthy();
    fireEvent.press(getByText("domain.share"));
    expect(onRespond).toHaveBeenCalled();
  });

  it("SparkPOE prediction submits", () => {
    const { getByTestId, getByText, onRespond } = panel("SPARK-POE@v1", {});
    fireEvent.changeText(getByTestId("spark-prediction"), "floats");
    fireEvent.press(getByText("domain.check"));
    expect((onRespond as jest.Mock).mock.calls[0][0].prediction).toBe("floats");
  });

  it("ChronoSequence reorder via buttons", () => {
    const { getAllByText, getByTestId, getByText, onRespond } = panel("CHR-SEQ@v1", { events: ["B", "A"] });
    fireEvent.press(getByTestId("workbench-sequence-item-0:B"));
    fireEvent.press(getAllByText("↓")[0]);
    fireEvent.press(getByText("domain.check"));
    expect(onRespond).toHaveBeenCalledWith({ order: ["A", "B"] });
  });

  it("ChronoSource two sources", () => {
    const { getByTestId, getByText, onRespond } = panel("CHR-SRC@v1", { sources: [{ id: "a", title: "A" }, { id: "b", title: "B" }] });
    expect(getByTestId("chrono-src-a")).toBeTruthy();
    fireEvent.press(getByText("domain.check"));
    expect((onRespond as jest.Mock).mock.calls[0][0].sourceIds).toEqual(["a", "b"]);
  });

  it("AtlasMap text steps", () => {
    const { getByTestId } = panel("ATL-MAP@v1", { textSteps: ["north"] });
    expect(getByTestId("atlas-text-steps")).toBeTruthy();
  });

  it("CadenceBeat taps then submit", () => {
    const { getByTestId, getByText, onRespond } = panel("CAD-BEAT@v1", { beats: 2 });
    fireEvent.press(getByTestId("cadence-tap"));
    fireEvent.press(getByTestId("cadence-tap"));
    fireEvent.press(getByText("domain.check"));
    expect((onRespond as jest.Mock).mock.calls[0][0].tapOffsetsMs).toHaveLength(2);
  });

  it("CadenceNote multi-pick", () => {
    const { getByText, onRespond } = panel("CAD-NOTE@v1", { notes: ["C"] });
    fireEvent.press(getByText("C"));
    fireEvent.press(getByText("domain.check"));
    expect(onRespond).toHaveBeenCalledWith({ noteId: "C" });
  });

  it("VigorHealth participation", () => {
    const { getByTestId, getByText, onRespond } = panel("VIG-HLTH@v1", { topic: "x" }, false);
    expect(getByTestId("domain-unscored")).toBeTruthy();
    fireEvent.press(getByText("domain.share"));
    expect((onRespond as jest.Mock).mock.calls[0][0].participation).toBe(true);
  });

  it("Forge build/test/revise", () => {
    const { getByTestId, getByText, onRespond } = panel("FRG-OUT@v1", { sections: ["intro"] });
    fireEvent.changeText(getByTestId("forge-test"), "ok");
    fireEvent.press(getByText("domain.check"));
    expect((onRespond as jest.Mock).mock.calls[0][0].testNote).toBe("ok");
  });

  it("CompassSeq undo + submit", () => {
    const { getByTestId, getByText, onRespond } = panel("COMP-SEQ@v1", { steps: ["a", "b"] });
    fireEvent.press(getByText("a"));
    fireEvent.press(getByTestId("compass-undo"));
    fireEvent.press(getByText("a"));
    fireEvent.press(getByText("b"));
    fireEvent.press(getByText("domain.check"));
    expect(onRespond).toHaveBeenCalledWith({ order: ["a", "b"] });
  });

  it("HarmonyFeelings multi + share", async () => {
    const { getByTestId, getByText, onRespond } = panel("HAR-ID@v1", { items: [{ id: "f1", label: "happy" }], multiAnswer: true, shareSkippable: true });
    fireEvent.press(getByText("happy"));
    fireEvent.press(getByTestId("harmony-share"));
    expect(onRespond).toHaveBeenCalledWith({ shareRequested: true, selected: ["f1"] });
    // The shared submit guard holds the second press until the first settles.
    await act(async () => {});
    fireEvent.press(getByText("domain.check"));
    expect(onRespond).toHaveBeenLastCalledWith({ ids: ["f1"] });
  });
});
