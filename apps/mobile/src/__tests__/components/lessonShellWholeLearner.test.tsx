import * as React from "react";
import { AccessibilityInfo, Platform, Vibration } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { WHOLE_LEARNER_VALUE_SCHEMAS, type ClientStep, type WholeLearnerSchema } from "@aivo/lesson-shell";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { WHOLE_LEARNER_GALLERY_FIXTURES } from "../../../../../packages/content-pack/src/whole-learner-exemplars";
import { DomainTaskPanel, type DomainTaskCtx } from "../../components/lessonShellDomain";
import { WholeLearnerSurface, wholeLearnerSurfaceFor } from "../../components/lessonShellWholeLearner";
import { LocaleProvider } from "@mobile/i18n";

jest.setTimeout(120000);
const fixture = (schema: string) => WHOLE_LEARNER_GALLERY_FIXTURES.find(f => f.schema === schema)!;
const stepFor = (schema: string, payload?: unknown) => ({ ...fixture(schema).step, ...(payload ? { domainTask: { ...fixture(schema).step.domainTask, payload } } : {}) }) as unknown as ClientStep;
const modes = ["standard", "supported", "low_verbal", "non_verbal", "pre_symbolic"] as const;
const registers = ["prek2", "g35", "g68", "g912"] as const;
function mount(schema: string, options: Partial<DomainTaskCtx> = {}, locale: "en" | "de" | "ar" = "en") {
  const onRespond = options.onRespond ?? jest.fn().mockResolvedValue({ result: "incorrect" });
  const props = { step: stepFor(schema), register: "g912" as const, presentationMode: "standard" as const, ...options, onRespond, t: (key: string) => key };
  return { ...render(<LocaleProvider initialLocale={locale}><DomainTaskPanel {...props} /></LocaleProvider>), onRespond, props };
}
afterEach(() => jest.restoreAllMocks());

describe("P8 native whole-learner surfaces", () => {
  it("resolves P8 renderers lazily without claiming legacy or unknown schemas", () => {
    for (const f of WHOLE_LEARNER_GALLERY_FIXTURES) expect(wholeLearnerSurfaceFor(f.schema)).toBe(WholeLearnerSurface);
    for (const schema of ["", "UNKNOWN@v1", "CAD-BEAT@v1"]) expect(wholeLearnerSurfaceFor(schema)).toBeUndefined();
  });
  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema renders every register and functioning level", f => {
    for (const register of registers) for (const presentationMode of modes) {
      const r = mount(f.schema, { register, presentationMode, readAloud: jest.fn() });
      expect(r.getByTestId(`whole-${f.schema}`)).toBeTruthy();
      const frame = r.getByTestId("whole-learner-frame");
      expect(frame.props["data-register"]).toBe(register);
      expect(frame.props["data-level"]).toBe(presentationMode.toUpperCase());
      expect(r.queryAllByTestId("whole-state").some(node => node.props.accessibilityLiveRegion === "polite")).toBe(true);
      expect(r.queryByTestId("domain-generic")).toBeNull();
      expect(r.queryByText(/domain\.wholeLearner\./)).toBeNull();
      r.unmount();
    }
  });

  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema rejects malformed activity data without a submission", f => {
    const r = mount(f.schema, { step: stepFor(f.schema, {}) });
    expect(r.getByText(/This activity is not ready to open/)).toBeTruthy();
    expect(r.queryByTestId("whole-save")).toBeNull();
    expect(r.onRespond).not.toHaveBeenCalled();
  });

  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema sends the value schema and never renders a local verdict", async f => {
    const r = mount(f.schema);
    if (["HAR-CHECK@v1", "VIG-FEEL@v1", "VIG-BODY@v1", "VIG-LIT@v1"].includes(f.schema)) fireEvent.press(r.getAllByRole("radio")[0]);
    if (f.schema === "CAD-CHORD@v1") for (let n = 0; n < 3; n++) { fireEvent.press(r.getByTestId(`whole-choice-${n}`)); fireEvent.press(r.getByTestId("whole-choice-I")); }
    if (f.schema === "CAD-LISTEN@v1") fireEvent.press(r.getByText("Tag this segment"));
    expect(r.getByTestId("whole-save").props.accessibilityState.disabled).toBe(false);
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenCalledTimes(1);
    const value = (r.onRespond as jest.Mock).mock.calls[0][0];
    expect(WHOLE_LEARNER_VALUE_SCHEMAS[f.schema as WholeLearnerSchema].safeParse(value).success).toBe(true);
    expect(r.queryByText(/\b(correct|incorrect)\b/i)).toBeNull();
  });

  it.each(["HAR-CHECK@v1", "HAR-GOAL@v1", "MUSE-CRIT@v1"])("%s sharing is private unless explicitly chosen", async schema => {
    const r = mount(schema);
    expect(r.getByTestId("whole-share").props.accessibilityRole).toBe("checkbox");
    expect(r.getByTestId("whole-share").props.accessibilityState.checked).toBe(false);
    if (schema === "HAR-CHECK@v1") fireEvent.press(r.getAllByRole("radio")[0]);
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith(expect.objectContaining({ shareWithAdult: false }));
    fireEvent.press(r.getByTestId("whole-share"));
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith(expect.objectContaining({ shareWithAdult: true }));
  });

  it("limits Pre-K choices, preserves paged state, uses register targets and reads selected labels", async () => {
    const hear = jest.fn();
    const r = mount("HAR-CHECK@v1", { register: "prek2", step: stepFor("HAR-CHECK@v1", { scale: "faces", options: Array.from({ length: 7 }, (_, i) => ({ id: `f${i}`, label: `Feeling ${i}`, glyph: String(i) })) }), readAloud: hear });
    expect(r.getAllByRole("radio")).toHaveLength(4);
    expect(r.getByTestId("whole-choice-f0").props.style).toEqual(expect.arrayContaining([expect.objectContaining({ minHeight: NATIVE_TOKENS.register.prek2.target })]));
    fireEvent.press(r.getByTestId("whole-choice-f1"));
    expect(hear).toHaveBeenLastCalledWith("Feeling 1");
    fireEvent.press(r.getByText("More choices"));
    expect(r.getAllByRole("radio")).toHaveLength(3);
    fireEvent.press(r.getByText("Back"));
    expect(r.getByTestId("whole-choice-f1").props.accessibilityState.checked).toBe(true);
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ optionId: "f1", shareWithAdult: false });
  });

  it("uses tap-tap and move controls to sequence without a client check", async () => {
    const r = mount("COMP-ROUT@v1");
    const ids = (fixture("COMP-ROUT@v1").step.domainTask.payload as { steps: { id: string }[] }).steps.map(s => s.id);
    fireEvent.press(r.getByTestId(`workbench-sequence-item-${ids[0]}`));
    fireEvent.press(r.getByTestId(`workbench-sequence-item-${ids[1]}`));
    fireEvent.press(r.getByTestId(`workbench-sequence-item-${ids[1]}`));
    fireEvent.press(r.getByTestId("workbench-sequence-down"));
    expect(r.queryByTestId("workbench-sequence-check")).toBeNull();
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ order: ids });
  });

  it("cycles activity actions and exposes real checkbox accessibility activation", () => {
    const r = mount("HAR-CHECK@v1");
    const first = r.getAllByRole("radio")[0];
    expect(r.getByTestId("whole-action-state").props.children).toContain(first.props.accessibilityLabel);
    fireEvent.press(r.getByTestId("whole-action-select"));
    expect(r.getAllByRole("radio")[0].props.accessibilityState.checked).toBe(true);
    fireEvent.press(r.getByTestId("whole-action-next"));
    expect(r.getByTestId("whole-action-state").props.children).toContain("2");
    fireEvent(r.getByTestId("whole-share"), "accessibilityAction", { nativeEvent: { actionName: "activate" } });
    expect(r.getByRole("checkbox").props.accessibilityState.checked).toBe(true);
  });

  it.each(["standard", "non_verbal"] as const)("sorts with tap-place and switch controls (%s)", async presentationMode => {
    const r = mount("COMP-SORT@v1", { presentationMode });
    const p = fixture("COMP-SORT@v1").step.domainTask.payload as { items: { id: string }[]; bins: { id: string }[] };
    if (presentationMode === "non_verbal") {
      fireEvent.press(r.getByTestId("workbench-sort-scan-select"));
      for (let i = 0; i < p.items.length; i++) fireEvent.press(r.getByTestId("workbench-sort-scan-next"));
      fireEvent.press(r.getByTestId("workbench-sort-scan-select"));
    } else { fireEvent.press(r.getByTestId(`workbench-sort-item-${p.items[0].id}`)); fireEvent.press(r.getByTestId(`workbench-sort-bin-${p.bins[0].id}`)); }
    expect(r.queryByTestId("workbench-sort-check")).toBeNull();
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ assignments: { [p.items[0].id]: p.bins[0].id } });
  });

  it("keeps work through failed sends and exposes a neutral hint ladder", async () => {
    const respond = jest.fn().mockRejectedValue(new Error("offline"));
    const r = mount("HAR-GOAL@v1", { onRespond: respond });
    fireEvent.changeText(r.getByLabelText("My goal"), "Ask for a quiet space");
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.getByLabelText("My goal").props.value).toBe("Ask for a quiet space");
    expect(r.getByTestId("d02-submit-unconfirmed")).toBeTruthy();
    fireEvent.press(r.getByTestId("whole-hint"));
    expect(r.getByText("Look or listen to the directions again. Notice what you have already tried.")).toBeTruthy();
    expect(r.queryByText(/\b(correct|incorrect)\b/i)).toBeNull();
  });

  it("stops during an in-flight send, defaults seated and stays stopped on a same-task rerender", async () => {
    let finish!: (value: unknown) => void;
    const respond = jest.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(undefined);
    const r = mount("VIG-MOVE@v1", { onRespond: respond });
    expect(r.getByTestId("whole-choice-seated").props.accessibilityState.checked).toBe(true);
    fireEvent.press(r.getByTestId("move-count"));
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    fireEvent.press(r.getByTestId("pain-stop"));
    fireEvent.press(r.getByTestId("move-count"));
    fireEvent.press(r.getByTestId("whole-choice-standing"));
    expect(r.getByTestId("move-count").props.accessibilityState.disabled).toBe(true);
    expect(r.getByText(/will not restart movement/)).toBeTruthy();
    await act(async () => finish({ result: "incorrect" }));
    r.rerender(<LocaleProvider initialLocale="en"><DomainTaskPanel {...r.props} /></LocaleProvider>);
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(respond).toHaveBeenLastCalledWith(expect.objectContaining({ variant: "seated", reps: 1, stoppedForPain: true }));
  });

  it.each([undefined, false])("gates unapproved sensitive content and prompt audio (%s)", districtApproved => {
    const f = fixture("VIG-LIT@v1");
    const hear = jest.fn();
    const step = { ...stepFor("VIG-LIT@v1", { ...f.step.domainTask.payload, topic: "Hidden topic", info: "Hidden content", sensitivity: "sensitive", districtApproved }), prompt: "Hidden prompt" };
    const r = mount("VIG-LIT@v1", { step, register: "prek2", readAloud: hear });
    expect(r.getByTestId("whole-unavailable")).toBeTruthy();
    expect(r.queryByText(/Hidden/)).toBeNull();
    expect(r.queryByTestId("whole-save")).toBeNull();
    fireEvent.press(r.getByText("Explore a general wellbeing alternative"));
    expect(hear).not.toHaveBeenCalled();
    expect(r.onRespond).not.toHaveBeenCalled();
  });

  it("renders an approved info card and keeps an unanswered response disabled", () => {
    const f = fixture("VIG-LIT@v1");
    const r = mount("VIG-LIT@v1", { step: stepFor("VIG-LIT@v1", { ...f.step.domainTask.payload, sensitivity: "sensitive", districtApproved: true }) });
    expect(r.queryByTestId("whole-unavailable")).toBeNull();
    expect(r.getByTestId("whole-save").props.accessibilityState.disabled).toBe(true);
  });

  it("places labelled artwork by tap and accepts description-only expression", async () => {
    const r = mount("MUSE-STUDIO@v1");
    fireEvent.press(r.getByTestId("whole-choice-line"));
    fireEvent.changeText(r.getByLabelText("Optional description for the next element"), "Wind");
    fireEvent.press(r.getByTestId("workbench-canvas-cell-0-1"));
    expect(r.getByTestId("workbench-canvas-cell-0-1").props.accessibilityLabel).toContain("Wind");
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ elements: [{ kind: "line", x: 1, y: 0, description: "Wind" }], description: "" });
    fireEvent.press(r.getByRole("button", { name: "Remove element 1" }));
    fireEvent.changeText(r.getByLabelText("Describe it instead, or add a description"), "A quiet scene");
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ elements: [], description: "A quiet scene" });
  });

  it("builds note durations on the staff and submits authored listening form tags", async () => {
    const r = mount("CAD-STAFF@v1");
    fireEvent.press(r.getByRole("radio", { name: "2 quarter-note beats" }));
    fireEvent.press(r.getByRole("button", { name: "Place or replace D at beat 1" }));
    fireEvent.press(r.getByRole("radio", { name: "Beat 3" }));
    fireEvent.press(r.getByRole("button", { name: "Place or replace E at beat 3" }));
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ measures: [{ description: expect.any(String), notes: [{ pitch: "D", duration: 2 }, { pitch: "E", duration: 2 }] }] });
    r.unmount();
    const listen = mount("CAD-LISTEN@v1");
    fireEvent.press(listen.getByText("Tag this segment"));
    await act(async () => fireEvent.press(listen.getByTestId("whole-save")));
    expect(listen.onRespond).toHaveBeenLastCalledWith({ form: ["A"] });
    expect(listen.getByText(/Non-audio rhythm alternative:/)).toBeTruthy();
  });

  it("keeps integer money in decimal-comma locales and renders English-fallback copy in RTL", async () => {
    const r = mount("COMP-CHANGE@v1", {}, "de");
    expect(r.getByText(/0,75/)).toBeTruthy();
    fireEvent.press(r.getByTestId("whole-choice-25"));
    await act(async () => fireEvent.press(r.getByTestId("whole-save")));
    expect(r.onRespond).toHaveBeenLastCalledWith({ selected: [25] });
    r.unmount();
    const rtl = mount("HAR-CHECK@v1", {}, "ar");
    expect(rtl.getByTestId("whole-HAR-CHECK@v1")).toBeTruthy();
    expect(rtl.queryByText(/domain\.wholeLearner\./)).toBeNull();
  });

  it("makes static numbered beat pulses and guards optional vibration against OS/profile preferences", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const vibrate = jest.spyOn(Vibration, "vibrate").mockClear().mockImplementation(() => {});
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    try {
      const step = { id: "beat", stage: "practice", kind: "guided", domainTask: { schema: "CAD-BEAT@v1", scored: true, construct: "beat", payload: { beats: 4, bpm: 80 } } } as ClientStep;
      const r = mount("HAR-CHECK@v1", { step });
      await waitFor(() => expect(r.getByTestId("whole-haptic").props.accessibilityState.disabled).toBe(false));
      fireEvent.press(r.getByTestId("whole-haptic"));
      fireEvent.press(r.getByTestId("cadence-tap"));
      expect(vibrate).toHaveBeenCalledTimes(1);
      expect(r.getByTestId("whole-beat-0").props.accessibilityState.selected).toBe(true);
      vibrate.mockImplementationOnce(() => { throw new Error("not supported"); });
      fireEvent.press(r.getByTestId("cadence-tap"));
      expect(r.getByTestId("whole-beat-1").props.accessibilityState.selected).toBe(true);
      r.rerender(<LocaleProvider initialLocale="en"><DomainTaskPanel {...r.props} lowStimulation /></LocaleProvider>);
      fireEvent.press(r.getByTestId("cadence-tap"));
      r.rerender(<LocaleProvider initialLocale="en"><DomainTaskPanel {...r.props} reducedMotion /></LocaleProvider>);
      fireEvent.press(r.getByTestId("cadence-tap"));
      expect(vibrate).toHaveBeenCalledTimes(2);
      await act(async () => fireEvent.press(r.getByTestId("whole-save")));
      expect(r.onRespond).toHaveBeenCalledWith({ tapOffsetsMs: [0, expect.any(Number), expect.any(Number), expect.any(Number)], latencyMs: null });
    } finally { Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS }); }
  });

  it.each(["reduced", "unavailable"])("keeps vibration disabled when the OS motion API is %s", async mode => {
    const motion = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled");
    if (mode === "reduced") motion.mockResolvedValue(true); else motion.mockRejectedValue(new Error("unavailable"));
    const vibrate = jest.spyOn(Vibration, "vibrate").mockClear().mockImplementation(() => {});
    const step = { id: "beat-guard", stage: "practice", kind: "guided", domainTask: { schema: "CAD-BEAT@v1", scored: true, construct: "beat", payload: { beats: 2 } } } as ClientStep;
    const r = mount("HAR-CHECK@v1", { step });
    await act(async () => {});
    expect(r.getByTestId("whole-haptic").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(r.getByTestId("cadence-tap"));
    expect(r.getByTestId("whole-beat-0").props.accessibilityState.selected).toBe(true);
    expect(vibrate).not.toHaveBeenCalled();
  });
});
