import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LinguaTeachingStudio } from "./index";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { cases, skillIds } from "./test-cases";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
it("covers every mapped row across all ten native studios", () => {
  expect(skillIds).toHaveLength(228); expect(new Set(skillIds).size).toBe(228);
  expect(cases).toHaveLength(228); expect(new Set(cases.map(c => c.spec.kind)).size).toBe(10);
});
it.each(cases)("renders and guides $kind without scoring", async ({ segment, spec }) => {
  const request = jest.spyOn(globalThis, "fetch");
  const onDone = jest.fn();
  const props = { segment, interestSlug: "trains", large: true, awaitingNext: false, cursorKey: `lingua-${spec.kind}-${spec.construct}`, onDone } as unknown as TeachingStudioNativeProps;
  let api = render(<LinguaTeachingStudio {...props} />);
  await act(async () => {});
  expect(api.getByTestId("lingua-scene")).toBeTruthy();
  if (spec.demo.display.mediation) {
    const mediation = spec.demo.display.mediation;
    expect(api.getByText(mediation.notice)).toBeTruthy(); expect(api.getByText(mediation.audience)).toBeTruthy(); expect(api.getByText(mediation.purpose)).toBeTruthy();
    expect(api.getAllByTestId("lingua-mediation-source")).toHaveLength(mediation.cards.length);
    for (const [i, card] of mediation.cards.entries()) {
      expect(api.getAllByTestId("lingua-mediation-text")[i]!.props.children).toBe(card.text);
      expect(api.getAllByTestId("lingua-mediation-text")[i]!.props.accessibilityLanguage).toBe("es");
      expect(api.getByText(`${card.who} · ${card.where} · ${card.when}`).props.accessibilityLanguage).toBe("es");
    }
    expect(api.queryByTestId("lingua-mediation-relay")).toBeNull();
  }
  if (spec.demo.display.composer) {
    const composer = spec.demo.display.composer;
    expect(api.getByTestId("lingua-composer-original").props.children).toBe(composer.original);
    expect(api.getByTestId("lingua-composer-original").props.accessibilityLanguage).toBe("es");
    expect(api.getByText(composer.notice)).toBeTruthy();
    for (const line of composer.plan) expect(api.getByText(line)).toBeTruthy();
    for (const source of composer.sources) { expect(api.getByText(source.label)).toBeTruthy(); expect(api.getByText(source.excerpt)).toBeTruthy(); }
    expect(api.queryByTestId("lingua-composer-meaning")).toBeNull();
    expect(api.queryByTestId("lingua-composer-form")).toBeNull();
  }
  if (spec.demo.display.script) {
    const script = spec.demo.display.script;
    expect(api.getByTestId("lingua-script-text").props.accessibilityLanguage).toBe("es");
    expect(api.getByTestId("lingua-script-text").props.children).toBe(script.text);
    expect(api.getByTestId("lingua-script-convention").props.children).toBe(script.convention);
    expect(api.getByText(script.notice)).toBeTruthy();
    for (const [i, sample] of script.samples.entries()) {
      expect(api.getByTestId(`lingua-script-word-${i}`).props.accessibilityLanguage).toBe("es");
      expect(api.getByTestId(`lingua-script-word-${i}`).props.accessibilityLabel).toBe(sample.word);
      expect(api.getAllByTestId("lingua-script-unit")[i]!.props.children).toBe(sample.unit);
      expect(api.queryByTestId(`lingua-script-syllables-${i}`)?.props.children ?? "").toBe(sample.syllables.join(" · "));
    }
    expect(api.queryByTestId("lingua-script-transcript")?.props.children ?? "").toBe(script.transcript);
    expect(!!api.queryByTestId("lingua-script-dictionary")).toBe(script.dictionary.length > 0);
    expect(api.queryByTestId("lingua-script-selected")).toBeNull();
  } else expect(api.getByText(spec.demo.lines[0]!.text)).toBeTruthy();
  if (spec.demo.display.lexical) {
    const lexical = spec.demo.display.lexical;
    expect(api.getByTestId("lingua-lexical")).toBeTruthy();
    expect(api.getByTestId("lingua-lexical-word").props.accessibilityLanguage).toBe("es");
    expect(api.getByTestId("lingua-lexical-word").props.children).toBe(lexical.word);
    expect(api.getByTestId("lingua-lexical-context").props.children).toBe(lexical.context);
    expect(api.getByText(lexical.medium)).toBeTruthy();
    for (const [i, referent] of lexical.referents.entries()) {
      expect(api.getByTestId(`lingua-referent-${i}`)).toBeTruthy();
      expect(api.getAllByText(referent.description).length).toBeGreaterThan(0);
      expect(api.getAllByText(referent.meaning).length).toBeGreaterThan(0);
    }
    expect(!!api.queryByTestId("lingua-lexical-family")).toBe(lexical.family.length > 0);
    expect(api.queryByTestId("lingua-lexical-selected")).toBeNull();
    expect(api.queryByText("transcript")).toBeNull();
  }
  if (spec.demo.display.form) {
    const form = spec.demo.display.form;
    expect(api.getByTestId("lingua-form")).toBeTruthy();
    expect(api.getByTestId("lingua-form-context").props.accessibilityLanguage).toBe("es");
    expect(api.getByTestId("lingua-form-cue").props.children).toBe(form.cue);
    expect(api.getByTestId("lingua-form-link").props.children).toBe(form.link);
    expect(api.queryByTestId("lingua-form-sentence")).toBeNull();
    expect(api.queryByText("transcript")).toBeNull();
  }
  if (spec.demo.display.entry) {
    const entry = spec.demo.display.entry;
    expect(api.getByTestId("lingua-entry")).toBeTruthy();
    expect(api.getByText(entry.target)).toBeTruthy(); expect(api.getByText(entry.instruction)).toBeTruthy();
    expect(api.getByTestId("lingua-comparison").props.children).toBe(entry.comparison);
    expect(api.getByTestId("lingua-practice").props.children).toBe(entry.practice);
    for (const card of entry.cards) expect(api.getByText(card.text).props.accessibilityLanguage).toBe(card.language);
    expect(api.queryByText("transcript")).toBeNull();
  }
  if (spec.demo.display.speech) {
    expect(api.getByTestId("lingua-speech")).toBeTruthy();
    expect(api.getByTestId("lingua-stress").props.children).toBe(spec.demo.display.speech.focus);
    fireEvent.press(api.getByText("syllables")); expect(api.getByTestId("lingua-syllables")).toBeTruthy();
    fireEvent.press(api.getByText("syllables")); expect(api.queryByTestId("lingua-syllables")).toBeNull();
    fireEvent.changeText(api.getByLabelText("typedEquivalent"), "Hola."); expect(api.getByLabelText("typedEquivalent").props.value).toBe("Hola.");
    fireEvent.press(api.getByText("practised")); expect(api.getByTestId("lingua-participation").props.children).toBe("participationNote");
    expect(api.getByText("accentNote")).toBeTruthy(); expect(api.getByText("practiceOptions")).toBeTruthy();
  }
  if (spec.demo.display.reading) {
    const reading = spec.demo.display.reading;
    expect(api.getByTestId("lingua-reading")).toBeTruthy();
    fireEvent.press(api.getByTestId("lingua-span-1"));
    expect(api.getByTestId("lingua-selected-evidence").props.children.join("")).toContain(reading.spans[0]!.label);
    fireEvent.press(api.getByTestId("lingua-span-1"));
    expect(api.getByTestId("lingua-span-1").props.accessibilityState.selected).toBe(false);
    if (reading.glosses.length) { fireEvent.press(api.getByText("showGlosses")); expect(api.getByTestId("lingua-glosses")).toBeTruthy(); expect(api.getByText(spec.demo.lines[0]!.text)).toBeTruthy(); fireEvent.press(api.getByText("hideGlosses")); expect(api.queryByTestId("lingua-glosses")).toBeNull(); } else { expect(api.queryByText("showGlosses")).toBeNull(); }
  }
  if (spec.demo.interaction) {
    expect(api.getByTestId("lingua-interaction")).toBeTruthy();
    expect(api.getByText("Simulation only — nothing is sent or purchased.")).toBeTruthy();
    expect(api.getByText(spec.demo.interaction.relationship)).toBeTruthy();
    expect(api.getByTestId("lingua-repair").props.children).toBe(segment.model.beats[0]!.state.display.interaction!.repair);
  }
  expect(api.getByText("simulation")).toBeTruthy(); expect(api.getByText("unavailable")).toBeTruthy();
  fireEvent.press(api.getByText("plain"));
  if (spec.demo.display.script) expect(api.getByTestId(spec.demo.display.script.transcript ? "lingua-script-transcript" : "lingua-script-text").props.children).toBe(spec.demo.lines[0]!.text);
  else expect(api.getByText(spec.demo.lines[0]!.text)).toBeTruthy();
  fireEvent.press(api.getByText("allSteps")); expect(api.getByText(segment.model.beats[1]!.caption)).toBeTruthy(); fireEvent.press(api.getByText("backToPlayer"));
  fireEvent.press(api.getByTestId("lingua-next"));
  api.unmount(); api = render(<LinguaTeachingStudio {...props} />); await act(async () => {});
  expect(api.getByText(segment.model.beats[1]!.caption)).toBeTruthy();
  if (spec.demo.display.mediation) {
    const selected = segment.model.beats[1]!.state.display.mediation!;
    expect(api.getByTestId("lingua-mediation-selected").props.children).toBe(selected.selected);
    expect(api.getByTestId("lingua-mediation-selected").props.accessibilityLanguage).toBe(selected.selectedLanguage);
    for (const citation of selected.citations) expect(api.getAllByText(citation.text).length).toBeGreaterThan(0);
  }
  if (spec.demo.display.script) expect(api.getByTestId("lingua-script-selected").props.children).toBe(segment.model.beats[1]!.state.display.script!.selected);
  if (spec.demo.display.lexical) {
    expect(api.getByTestId("lingua-lexical-selected")).toBeTruthy();
    expect(api.getAllByText(segment.model.beats[1]!.state.display.lexical!.selected!.meaning).length).toBeGreaterThan(0);
  }
  if (spec.demo.display.form) {
    expect(api.getByTestId("lingua-form-sentence").props.children).toBe(segment.model.beats[1]!.state.display.form!.sentence);
    expect(api.getByTestId("lingua-form-focus").props.children).toBe(segment.model.beats[1]!.state.display.form!.focus);
  }
  if (spec.demo.interaction) expect(segment.model.beats[1]!.caption).toContain(spec.demo.interaction.alternative.message);
  if (spec.demo.display.composer) {
    const meaning = segment.model.beats[1]!.state.display.composer!;
    expect(api.getByTestId("lingua-composer-revised").props.children).toBe(meaning.meaningDraft);
    expect(api.queryByTestId("lingua-composer-form")).toBeNull();
    fireEvent.press(api.getByTestId("lingua-next"));
    const form = segment.model.beats[2]!.state.display.composer!;
    expect(api.getByText(segment.model.beats[2]!.caption)).toBeTruthy();
    expect(api.getByTestId("lingua-composer-final").props.children).toBe(form.finalDraft);
    expect(api.getByTestId("lingua-composer-final").props.accessibilityLanguage).toBe("es");
    expect(api.getByTestId("lingua-composer-correction").props.children.join("")).toBe(`${form.formBefore} → ${form.formAfter}`);
    expect(api.getByText(form.formReason)).toBeTruthy();
  }
  fireEvent.press(api.getByTestId("lingua-next"));
  if (spec.demo.display.composer) {
    fireEvent.press(api.getByTestId("lingua-choice-2"));
    expect(api.getByTestId("lingua-choice-2").props.accessibilityRole).toBe("button");
    expect(api.getByTestId("lingua-choice-2").props.accessibilityLanguage).toBe("es");
    expect(api.getByTestId("lingua-choice-2").props.accessibilityLabel).toBe(segment.model.guided.choices[2]!.label);
    expect(onDone).not.toHaveBeenCalled();
  }
  fireEvent.press(api.getByTestId("lingua-choice-0")); expect(onDone).not.toHaveBeenCalled();
  if (spec.demo.display.mediation) {
    expect(api.getByTestId("lingua-choice-0").props.accessibilityRole).toBe("button");
    expect(api.getByTestId("lingua-choice-0").props.accessibilityLabel).toBe(segment.model.guided.choices[0]!.label);
    expect(api.getByTestId("lingua-choice-0").props.accessibilityLanguage).toBe(segment.model.guided.choices[0]!.state.display.mediation!.selectedLanguage);
    expect(api.getByTestId("lingua-mediation-selected").props.children).toBe(segment.model.guided.choices[0]!.label);
  }
  if (spec.demo.display.script) {
    expect(api.getByTestId("lingua-choice-0").props.accessibilityRole).toBe("button");
    expect(api.getByTestId("lingua-choice-0").props.accessibilityLabel).toBe(segment.model.guided.choices[0]!.label);
    expect(api.getByTestId("lingua-choice-0").props.accessibilityLanguage).toBe("es");
  }
  expect(api.getByTestId("lingua-response")).toBeTruthy();
  fireEvent.press(api.getByTestId("lingua-choice-1")); fireEvent.press(api.getByTestId("lingua-guided-next"));
  fireEvent.press(api.getByText("noItIsNot")); fireEvent.press(api.getByText("showWhy")); fireEvent.press(api.getByTestId("lingua-next"));
  expect(api.getByText(spec.fresh.prompt)).toBeTruthy();
  fireEvent.press(api.getByTestId("lingua-choice-1")); fireEvent.press(api.getByTestId("lingua-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByText("readyToPractice")); fireEvent.press(api.getByText("readyToPractice"));
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  expect(request).not.toHaveBeenCalled(); request.mockRestore(); api.unmount();
});

it("resumes the composer form beat and emits text-free meaning-choice telemetry", async () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_composer")!;
  const send = jest.fn(), onCursorChange = jest.fn();
  const props = { segment, initialCursor: { stage: "model", beat: 2 }, onCursorChange, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const api = render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>);
  await act(async () => {});
  expect(api.getByTestId("lingua-composer-final").props.children).toBe(segment.model.beats[2]!.state.display.composer!.finalDraft);
  expect(onCursorChange).toHaveBeenCalledWith({ stage: "model", beat: 2 });
  fireEvent.press(api.getByTestId("lingua-next"));
  fireEvent.press(api.getByTestId("lingua-choice-2")); fireEvent.press(api.getByTestId("lingua-choice-1"));
  expect(send.mock.calls.filter(([event]) => event === "teaching_guided_attempt").map(([, , payload]) => payload.correct)).toEqual([false, true]);
  expect(JSON.stringify(send.mock.calls)).not.toContain(segment.model.beats[0]!.state.display.composer!.original);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/answerText|learnerDraft|myDraft|mastery|score/);
  api.unmount();
});

it("resumes the mediation evidence beat with text-free choice telemetry", async () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_mediation_bridge")!;
  const send = jest.fn(), onCursorChange = jest.fn();
  const props = { segment, initialCursor: { stage: "model", beat: 1 }, onCursorChange, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const api = render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>);
  await act(async () => {});
  expect(api.getByTestId("lingua-mediation-selected").props.children).toBe(segment.model.beats[1]!.state.display.mediation!.selected);
  expect(onCursorChange).toHaveBeenCalledWith({ stage: "model", beat: 1 });
  fireEvent.press(api.getByTestId("lingua-next")); fireEvent.press(api.getByTestId("lingua-choice-0")); fireEvent.press(api.getByTestId("lingua-choice-1"));
  expect(send.mock.calls.filter(([event]) => event === "teaching_guided_attempt").map(([, , payload]) => payload.correct)).toEqual([false, true]);
  const payloads = JSON.stringify(send.mock.calls);
  for (const state of [segment.model.beats[0]!.state, segment.model.guided.state]) for (const card of state.display.mediation!.cards) expect(payloads).not.toContain(card.text);
  expect(payloads).not.toContain(segment.model.guided.choices[1]!.label);
  expect(payloads).not.toMatch(/answerText|learnerDraft|mastery|score/);
  api.unmount();
});

it("keeps typing and self-attested practice separate from guided or observed-speech telemetry", async () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_speech_rehearsal")!;
  const send = jest.fn(); const onDone = jest.fn();
  const props = { segment, onDone } as unknown as TeachingStudioNativeProps;
  const api = render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>);
  await act(async () => {});
  const initial = send.mock.calls.length;
  fireEvent.changeText(api.getByLabelText("typedEquivalent"), "Texto de práctica.");
  fireEvent.press(api.getByText("practised")); fireEvent.press(api.getByText("practised"));
  expect(api.getAllByTestId("lingua-participation")).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(initial); expect(onDone).not.toHaveBeenCalled();
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/observedSpeech|pronunciationScore/);
  api.unmount();
});

it("emits one telemetry event per action without scoring", async () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_register_roleplay")!;
  const send = jest.fn();
  const props = { segment, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const api = render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>);
  await act(async () => {});
  const events = (type: string) => send.mock.calls.filter(([event]) => event === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  fireEvent.press(api.getByTestId("lingua-next"));
  fireEvent.press(api.getByText("allSteps")); fireEvent.press(api.getByText("backToPlayer"));
  expect(events("teaching_beat_viewed")).toHaveLength(2);
  fireEvent.press(api.getByTestId("lingua-next"));
  fireEvent.press(api.getByTestId("lingua-choice-0")); fireEvent.press(api.getByTestId("lingua-choice-0")); fireEvent.press(api.getByTestId("lingua-choice-1"));
  expect(events("teaching_guided_attempt").map(([, , payload]) => payload)).toEqual([
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 2, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 3, correct: true, hintIndex: 1 },
  ]);
  fireEvent.press(api.getByTestId("lingua-guided-next")); fireEvent.press(api.getByText("noItIsNot")); fireEvent.press(api.getByText("showWhy"));
  expect(events("teaching_misconception_answered")).toHaveLength(1);
  expect(events("teaching_misconception_answered")[0]![2].correct).toBe(true);
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  expect(events("teaching_beat_viewed").map(([, , payload]) => payload.beat)).toEqual([0, 1, 2]);
  fireEvent.press(api.getByTestId("lingua-next"));
  for (let i = 0; i < 101; i++) fireEvent.press(api.getByTestId("lingua-choice-0"));
  expect(events("teaching_guided_attempt")).toHaveLength(104);
  expect(events("teaching_guided_attempt").at(-1)![2].pickedCount).toBe(100);
  fireEvent.press(api.getByText("skipTogether"));
  expect(events("teaching_skipped")).toEqual([["teaching_skipped", "learn", { segmentId: segment.segmentId, stage: "fresh" }]]);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/score|mastery|answerText/);
  api.unmount();
});

it.each(["model", "guided", "misconception", "reteach", "fresh", "done"])("restores the server %s cursor and publishes it once without a provider", async stage => {
  const { segment } = cases[0]!;
  const onCursorChange = jest.fn();
  const initialCursor = { stage, beat: stage === "model" ? 1 : 0 };
  const props = { segment, initialCursor, onCursorChange, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const api = render(<LinguaTeachingStudio {...props} />);
  await act(async () => {});
  expect(onCursorChange.mock.calls).toEqual([[initialCursor]]);
  if (stage === "model") {
    expect(api.getByText(segment.model.beats[1]!.caption)).toBeTruthy();
    fireEvent.press(api.getByTestId("lingua-next"));
    expect(onCursorChange.mock.calls).toEqual([[initialCursor], [{ stage: "guided", beat: 0 }]]);
  } else if (stage === "reteach") expect(api.getByText(segment.model.misconception.reteach[0]!.caption)).toBeTruthy();
  else if (stage === "fresh") expect(api.getByText(segment.model.misconception.fresh.prompt)).toBeTruthy();
  else if (stage === "guided") expect(api.getByText(segment.model.guided.prompt)).toBeTruthy();
  else if (stage === "misconception") expect(api.getByText(segment.model.misconception.prompt)).toBeTruthy();
  else expect(api.getByText("doneNote")).toBeTruthy();
  api.unmount();
});

it.each([{ stage: "unknown", beat: 0 }, { stage: "model", beat: -1 }, { stage: "model", beat: 0.5 }])("rejects malformed server cursors %j", async initialCursor => {
  const onCursorChange = jest.fn();
  const props = { segment: cases[0]!.segment, initialCursor, onCursorChange, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const api = render(<LinguaTeachingStudio {...props} />); await act(async () => {});
  expect(onCursorChange).toHaveBeenCalledWith({ stage: "model", beat: 0 });
  api.unmount();
});

it("clamps an oversized beat and keeps a same-key local cursor ahead of the server", async () => {
  const { segment } = cases[0]!;
  const onCursorChange = jest.fn();
  const props = { segment, cursorKey: "lingua-server-precedence", initialCursor: { stage: "model", beat: 999 }, onCursorChange, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  let api = render(<LinguaTeachingStudio {...props} />); await act(async () => {});
  expect(onCursorChange).toHaveBeenLastCalledWith({ stage: "model", beat: segment.model.beats.length - 1 });
  fireEvent.press(api.getByTestId("lingua-next")); api.unmount(); onCursorChange.mockClear();
  api = render(<LinguaTeachingStudio {...props} />); await act(async () => {});
  expect(onCursorChange.mock.calls).toEqual([[{ stage: "guided", beat: 0 }]]);
  expect(api.getByText(segment.model.guided.prompt)).toBeTruthy(); api.unmount();
});
