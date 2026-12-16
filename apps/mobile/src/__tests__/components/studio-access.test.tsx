import React from "react";
import { Pressable, Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { ScanModalScope, ScanTarget, SwitchScanProvider } from "../../components/SwitchScan";
import { useLessonCountdownHidden, useUntimedLesson } from "../../lib/studioSlices/lessonTiming";
import { StudioSymbolField, StudioVocabularyContext } from "../../../../../packages/studio-slices/src/native/StudioSymbolField";
import { StudioActionScanContext } from "../../../../../packages/studio-slices/src/native/StudioUI";

jest.mock("@mobile/learnerProfile", () => ({ useLearnerProfile: () => ({ scanning: true, audioFirst: false, scanDelayMs: 5000 }) }));
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));

function SymbolTask() {
  const [message, set] = React.useState({ text: "", symbols: [] as { id: string; label: string }[] });
  return <StudioVocabularyContext.Provider value={{ locale: "en", symbols: [{ id: "river", label: "River" }] }}>
    <StudioActionScanContext.Provider value={(control, label, enabled) => (
      <ScanTarget asChild label={label} enabled={enabled} onActivate={() => control.props.onPress?.(undefined as never)}>{control}</ScanTarget>
    )}>
      <StudioSymbolField label="Build a message" value={message.text} selected={message.symbols}
        allowTyping={false} options={[{ id: "water", label: "Water" }]} onChange={(text, symbols) => set({ text, symbols })} />
      <Text testID="receipt">{JSON.stringify(message.symbols)}</Text>
    </StudioActionScanContext.Provider>
  </StudioVocabularyContext.Provider>;
}

it("constructs and revises an AAC message using saved, core and fringe symbols without a keyboard", () => {
  const ui = render(<SwitchScanProvider><SymbolTask /></SwitchScanProvider>);
  expect(ui.queryByDisplayValue("")).toBeNull();
  expect(ui.getByTestId("switch-scan-current").props.accessibilityLabel).toBe("River");
  fireEvent.press(ui.getByTestId("switch-scan-select"));
  fireEvent.press(ui.getByTestId("studio-symbol-want"));
  fireEvent.press(ui.getByTestId("studio-symbol-water"));
  expect(ui.getByTestId("studio-aac-message").props.children).toBe("River want Water");
  fireEvent.press(ui.getByRole("button", { name: "Remove last symbol" }));
  expect(JSON.parse(ui.getByTestId("receipt").props.children)).toEqual([{ id: "river", label: "River" }, { id: "want", label: "want" }]);
});

it("displays safetyGloss separately and offers pequeño/pequeña composition choices on mobile StudioSymbolField", () => {
  function SpanishSymbolTask() {
    const [message, set] = React.useState({ text: "", symbols: [] as { id: string; label: string }[] });
    return (
      <StudioVocabularyContext.Provider
        value={{
          locale: "es",
          symbols: [
            { id: "all_done", label: "terminé", safetyGloss: "all done" },
            { id: "little", label: "pequeño", compositionLabels: ["pequeño", "pequeña"] },
          ],
        }}
      >
        <StudioSymbolField
          label="Build a message"
          value={message.text}
          selected={message.symbols}
          allowTyping={false}
          options={[]}
          onChange={(text, symbols) => set({ text, symbols })}
        />
        <Text testID="receipt">{JSON.stringify(message.symbols)}</Text>
      </StudioVocabularyContext.Provider>
    );
  }

  const ui = render(<SpanishSymbolTask />);
  expect(ui.getByText("all done")).toBeTruthy();
  expect(ui.getByText("terminé")).toBeTruthy();
  expect(ui.getByText("pequeño")).toBeTruthy();
  expect(ui.getByText("pequeña")).toBeTruthy();

  fireEvent.press(ui.getByTestId("studio-symbol-all_done"));
  fireEvent.press(ui.getByTestId("studio-symbol-little-1"));
  expect(ui.getByTestId("studio-aac-message").props.children).toBe("terminé pequeña");
  expect(JSON.parse(ui.getByTestId("receipt").props.children)).toEqual([
    { id: "all_done", label: "terminé" },
    { id: "little", label: "pequeña" },
  ]);
});

it("keeps a single-switch selection inside the top modal and restores the background cycle", () => {
  const outer = jest.fn(), inside = jest.fn();
  function Controls({ modal }: { modal: boolean }) {
    return <SwitchScanProvider>
      <ScanTarget asChild label="Outside" onActivate={outer}><Pressable><Text>Outside</Text></Pressable></ScanTarget>
      {modal && <ScanModalScope><ScanTarget asChild label="Done" onActivate={inside}><Pressable><Text>Done</Text></Pressable></ScanTarget></ScanModalScope>}
    </SwitchScanProvider>;
  }
  const ui = render(<Controls modal={true} />);
  fireEvent.press(ui.getByTestId("switch-scan-next"));
  fireEvent.press(ui.getByTestId("switch-scan-select"));
  expect(inside).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
  ui.rerender(<Controls modal={false} />);
  fireEvent.press(ui.getByTestId("switch-scan-select"));
  expect(outer).toHaveBeenCalledTimes(1);
});

it("restores countdowns only after all untimed lesson surfaces leave", () => {
  function Lesson() { useUntimedLesson(true); return null; }
  function Chrome() { return <Text testID="chip">{useLessonCountdownHidden() ? "untimed" : "duration"}</Text>; }
  function App({ count }: { count: number }) {
    return <><Chrome />{Array.from({ length: count }, (_, i) => <Lesson key={i} />)}</>;
  }
  const ui = render(<App count={2} />);
  expect(ui.getByTestId("chip").props.children).toBe("untimed");
  act(() => ui.rerender(<App count={1} />));
  expect(ui.getByTestId("chip").props.children).toBe("untimed");
  ui.rerender(<App count={0} />);
  expect(ui.getByTestId("chip").props.children).toBe("duration");
});

import { DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE, LESSON_ENVELOPE_CONTRACT } from "@aivo/lesson-studio/client";
import { LearningStudioHost } from "../../components/studio/LearningStudioHost";
jest.mock("../../components/media/ContentPackMediaActivity", () => ({ ContentPackMediaActivity: () => null }));

const envelope = {
  contract: LESSON_ENVELOPE_CONTRACT, envelopeId: "timing-example", pipeline: "lesson_studio", theme: "standard",
  objective: { skillCode: "shapes", title: "Identify shapes", targetGrade: "K" }, deliveryLevel: "K",
  bridgeSkills: [], steps: [{ id: "shapes", stage: "learn", kind: "teach", prompt: "Look at the square.",
    timerPolicy: { timed: true, seconds: 20 }, metadata: { chunks: ["It has four sides."] } }],
  media: [], accommodationsApplied: [], renderProfile: DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  learnerContextDigest: "sha256:0123456789abcdef",
  gateReceipts: { runnerVersion: "fixture", evaluatedAt: "2026-11-27T10:00:00.000Z", allPassed: true,
    checks: [{ gateId: "exact-target", status: "passed", note: "Synthetic shape check" }],
    reviewVerdict: { verdictId: "fixture", reviewerModelId: "fixture-reviewer", reviewerModelFamily: "reviewer",
      generatorModelFamily: "generator", passed: true } },
};

it("reads the prompt and chunks on demand without an automatic-read accommodation", () => {
  const speech = jest.fn();
  const ui = render(<LearningStudioHost enabled envelope={envelope} onReadAloud={speech} />);
  fireEvent.press(ui.getByTestId("studio-read-aloud-button"));
  expect(speech).toHaveBeenCalledWith("Look at the square. It has four sides.", undefined);
  ui.rerender(<LearningStudioHost enabled envelope={{...envelope, steps: [{...envelope.steps[0], readAloud: false}]}} onReadAloud={speech} />);
  expect(ui.queryByTestId("studio-read-aloud-button")).toBeNull();
});

it.each(["extraWaitTime", "extended_time"])("removes timed policy from the visible step and delegated renderers for %s", accommodation => {
  const renderStep = jest.fn(() => <Text>Untimed activity</Text>);
  const candidate = {
    ...envelope,
    ...(accommodation === "extraWaitTime"
      ? { renderProfile: { ...envelope.renderProfile, extraWaitTime: true } }
      : { accommodationsApplied: [{ token: "extended_time", verified: true, propertyChecked: "timerPolicy" }] }),
  };
  const ui = render(<LearningStudioHost enabled envelope={candidate} renderStep={renderStep} />);
  expect(ui.getByText("Untimed activity")).toBeTruthy();
  expect(renderStep).toHaveBeenCalledWith(expect.objectContaining({
    step: expect.objectContaining({ timerPolicy: { timed: false, disabled: true } }),
    envelope: expect.objectContaining({ steps: [expect.objectContaining({ timerPolicy: { timed: false, disabled: true } })] }),
  }));
  expect(candidate.steps[0].timerPolicy).toEqual({ timed: true, seconds: 20 });
});

it("G6.4: StudioUI default native action targets meet >=64pt and body text meets >=18pt", () => {
  const { ui } = require("../../../../../packages/studio-slices/src/native/StudioUI") as typeof import("../../../../../packages/studio-slices/src/native/StudioUI");
  const actionStyle = ui.action as { minHeight?: number };
  const bodyStyle = ui.body as { fontSize?: number; lineHeight?: number };
  expect(actionStyle.minHeight).toBeGreaterThanOrEqual(64);
  expect(bodyStyle.fontSize).toBeGreaterThanOrEqual(18);
  expect(bodyStyle.lineHeight).toBeGreaterThanOrEqual(27);
});
