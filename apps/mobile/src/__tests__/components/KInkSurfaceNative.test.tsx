import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { KLessonStepNative, type KStep } from "@mobile/components/kindergarten";
import { KInkSurfaceNative } from "@mobile/components/kindergarten/KInkSurfaceNative";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
const mockLayer = jest.fn();
jest.mock("@mobile/components/learner-stage/StageInkLayerNative", () => ({ StageInkLayerNative: (props: unknown) => { mockLayer(props); return null; } }));

const step: KStep = { stepId: "d1", taskId: "art-k-01", taskVersion: 1, phase: "formative_check", interaction: "draw", functioningLevel: "NON_VERBAL", prompt: "Draw a circle.", supports: [], assets: [], choices: [] };
const stroke = { strokeId: "s1", pointer: "touch" as const, points: [{ x: 0.1, y: 0.1, tMs: 0 }, { x: 0.2, y: 0.2, tMs: 16 }] };

describe("K native ink renderer", () => {
  beforeEach(() => mockLayer.mockClear());
  it("replaces the draw-unavailable note and enables Check only after a real stroke", async () => {
    const onSubmit = jest.fn(async () => ({ ok: true as const, data: { result: "correct" as const, nextStepId: null } }));
    const ui = render(<KLessonStepNative onSkip={() => {}} step={step} tutorName="Muse" onSubmit={onSubmit} onContinue={() => {}} inkSurface={(onStrokes) => <KInkSurfaceNative label={step.prompt} onStrokesChange={onStrokes} />} />);
    expect(ui.queryByTestId("k-draw-unavailable")).toBeNull();
    expect(ui.getByTestId("k-ink")).toBeTruthy();
    expect(ui.getByText("fingerOnly")).toBeTruthy();
    expect(ui.getByTestId("k-submit").props.accessibilityState.disabled).toBe(true);
    const props = mockLayer.mock.calls.at(-1)![0] as { label: string; onEnd(id: string, s: typeof stroke | null): void };
    expect(props.label).toBe("Draw a circle.");
    await act(async () => { props.onEnd("s1", null); });
    expect(ui.getByTestId("k-submit").props.accessibilityState.disabled).toBe(true);
    await act(async () => { props.onEnd("s1", stroke); });
    expect(ui.getByTestId("k-submit").props.accessibilityState.disabled).toBe(false);
    await act(async () => { fireEvent.press(ui.getByTestId("k-ink-clear")); });
    expect(ui.getByTestId("k-submit").props.accessibilityState.disabled).toBe(true);
  });
});
