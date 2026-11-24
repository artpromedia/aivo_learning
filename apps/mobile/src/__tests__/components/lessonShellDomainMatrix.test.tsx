import { DOMAIN_TASK_SCHEMAS, domainSurfaceVariant } from "@aivo/lesson-shell";
import { DOMAIN_TASK_GALLERY_FIXTURES } from "../../../../../packages/content-pack/src/pattern-gallery-fixtures";
import { domainScorerFor } from "../../../../../services/learning-svc/src/services/domain-scorers";
import { act, fireEvent, render } from "@testing-library/react-native";
import { View } from "react-native";
import { DomainPresentationContext, DomainTaskPanel } from "../../components/lessonShellDomain";
import { ScanControls } from "../../components/lessonShellDomainKit";
import { LocaleProvider } from "@mobile/i18n";

jest.mock("../../../../../packages/security/dist/index.js", () => ({}));

const registers = ["prek2", "g35", "g68", "g912"] as const;
const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const modeForLevel = {
  STANDARD: "standard",
  SUPPORTED: "supported",
  LOW_VERBAL: "low_verbal",
  NON_VERBAL: "non_verbal",
  PRE_SYMBOLIC: "pre_symbolic",
} as const;

function panel(
  schema: string,
  payload: Record<string, unknown>,
  register: (typeof registers)[number] = "g35",
  presentationMode: keyof typeof modeForLevel = "SUPPORTED",
) {
  const onRespond = jest.fn();
  const step = {
    id: `matrix-${schema}`,
    stage: "practice",
    kind: "guided",
    prompt: "Try this task.",
    domainTask: { schema, construct: "matrix", scored: true, payload },
  } as never;
  const screen = render(
    <DomainPresentationContext.Provider value={{ register, presentationMode: modeForLevel[presentationMode] }}>
      <DomainTaskPanel step={step} register={register} presentationMode={modeForLevel[presentationMode]} readAloud={jest.fn()} onRespond={onRespond} t={(key) => key} />
    </DomainPresentationContext.Provider>,
  );
  return { ...screen, onRespond };
}

it("renders all 26 schema fixtures for each register and presentation level", () => {
  expect(DOMAIN_TASK_GALLERY_FIXTURES).toHaveLength(26);
  expect(DOMAIN_TASK_GALLERY_FIXTURES.map((fixture) => fixture.schema).sort()).toEqual([...DOMAIN_TASK_SCHEMAS].sort());
  for (const fixture of DOMAIN_TASK_GALLERY_FIXTURES) {
    for (const register of registers) {
      for (const level of levels) {
        const screen = panel(fixture.schema, fixture.step.domainTask.payload as Record<string, unknown>, register, level);
        const root = screen.getByTestId("domain-variant-frame");
        expect(root.props["data-register"]).toBe(register);
        expect(root.props["data-level"]).toBe(level);
        screen.unmount();
      }
    }
  }
});

it("keeps safe-unknown supported flags but disables chunking, and never adds Hear to LING-R", () => {
  const safe = domainSurfaceVariant("FRG-OUT@v1", "g35", "SUPPORTED", { safeUnknown: true });
  const explicit = domainSurfaceVariant("FRG-OUT@v1", "g35", "SUPPORTED");
  expect(safe).toMatchObject({ ...explicit, chunked: false });
  expect(safe.level).toBe("SUPPORTED");
  const screen = panel("LING-R@v1", { passage: "A red boat floats." }, "g35", "SUPPORTED");
  expect(screen.queryByText("learningPatterns.domain.hear")).toBeNull();
  expect(screen.queryByTestId("lingua-hear")).toBeNull();
});

it("renders prek2 audio-first decoding tiles, hides a listed target, and discloses typing", () => {
  const screen = panel("SAGE-DEC@v1", { target: "cat", words: ["cat", "sun"] }, "prek2", "SUPPORTED");
  expect(screen.getByTestId("sage-word-0")).toBeTruthy();
  expect(screen.queryByTestId("sage-answer")).toBeNull();
  expect(screen.getByTestId("sage-hear-word")).toBeTruthy();
  expect(screen.getByTestId("domain-prompt").props.children).toBe("learningPatterns.domain.listenThenTapWord");
  fireEvent.press(screen.getByTestId("domain-type-instead"));
  expect(screen.getByTestId("sage-answer")).toBeTruthy();
  fireEvent.press(screen.getByTestId("sage-word-0"));
  fireEvent.press(screen.getAllByRole("button").at(-1)!);
  expect(screen.onRespond).toHaveBeenCalledWith({
    construct: "matrix",
    answers: expect.objectContaining({ text: "cat" }),
  });
});

it("keeps one audio-first Listen and at most one typing toggle for every listed prek2 schema", () => {
  const samples: Array<[string, unknown]> = [
    ["SAGE-DEC@v1", { target: "cat", words: ["cat", "sun"] }],
    ["SAGE-FLU@v1", { passage: "A short sentence." }],
    ["SAGE-COMP@v1", { questions: [{ q: "Q1", choices: ["yes", "no"] }] }],
    ["SAGE-WRI@v1", { prompt: "Write a sentence." }],
    ["ECHO-COMM@v1", { prompt: "Ask", aacBoard: ["want"] }],
    ["LING-L@v1", { prompt: "Listen", targetUtterance: "hola" }],
    ["LING-R@v1", { prompt: "Read this" }],
    ["LING-S@v1", { prompt: "Say hola" }],
    ["LING-W@v1", { prompt: "Write hola" }],
    ["LANG-SENT@v1", {}],
    ["LANG-TENSE@v1", {}],
  ];
  for (const [schema, payload] of samples) {
    const screen = panel(schema, payload as Record<string, unknown>, "prek2", "LOW_VERBAL");
    const listeningControls = [
      "domain-audio-first",
      "sage-hear-word",
      "sage-hear-sentence-0",
      "echo-hear-message",
      "lingua-hear",
    ].reduce((total, testID) => total + screen.queryAllByTestId(testID).length, 0);
    if (schema === "ECHO-COMM@v1") fireEvent.press(screen.getByText("want"));
    const audioFirst = ["SAGE-DEC@v1", "SAGE-FLU@v1", "ECHO-COMM@v1", "LING-L@v1"].includes(schema);
    expect(listeningControls).toBe(audioFirst ? 1 : 0);
    expect(screen.queryAllByTestId("domain-type-instead").length + screen.queryAllByTestId("domain-typing-toggle").length).toBeLessThanOrEqual(1);
    screen.unmount();
  }
});

it("shows static word chips and an immediately available textarea for readers", () => {
  const screen = panel("SAGE-DEC@v1", { target: "cat", words: ["cat", "sun"] }, "g35", "SUPPORTED");
  expect(screen.getAllByText("cat").length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByTestId("sage-word-0")).toBeNull();
  expect(screen.getByTestId("sage-answer")).toBeTruthy();
});

it("keeps comprehension answers when supported chunk navigation goes back", () => {
  const screen = panel("SAGE-COMP@v1", {
    questions: [
      { q: "What fills the pond?", choices: ["Rain", "Sand"] },
      { q: "Where does it go?", choices: ["Pond", "Sky"] },
    ],
  });
  fireEvent.press(screen.getByTestId("sage-comp-choice-0-0"));
  fireEvent.press(screen.getByTestId("domain-chunk-next"));
  fireEvent.press(screen.getByTestId("sage-comp-choice-1-0"));
  fireEvent.press(screen.getByTestId("domain-chunk-back"));
  expect(screen.getByTestId("sage-comp-choice-0-0").props.accessibilityState.checked).toBe(true);
});

it("uses scan Next/Select to append an ECHO-COMM message tile", async () => {
  const screen = panel("ECHO-COMM@v1", { choices: ["hello", "help"], aacBoard: ["hello", "help"] }, "g35", "NON_VERBAL");
  fireEvent.press(screen.getByTestId("echo-choice-scan-next"));
  fireEvent.press(screen.getByTestId("echo-choice-scan-select"));
  expect(screen.getAllByText("help").length).toBeGreaterThanOrEqual(2);
  fireEvent.press(screen.getByTestId("d02-submit-button"));
  await act(async () => {});
  expect(screen.onRespond).toHaveBeenCalledWith({ message: "help" });
});

it("keeps native sequence tap-tap/move controls and the Harmony share response", async () => {
  const sequence = panel("CHR-SEQ@v1", { events: ["Plant", "Water", "Sprout"] });
  fireEvent.press(sequence.getByTestId("workbench-sequence-item-0:Plant"));
  fireEvent.press(sequence.getByTestId("workbench-sequence-item-2:Sprout"));
  expect(sequence.getByTestId("workbench-sequence-up")).toBeTruthy();
  fireEvent.press(sequence.getAllByRole("button").at(-1)!);
  expect(sequence.onRespond).toHaveBeenCalledWith({ order: expect.any(Array) });
  sequence.unmount();

  const compass = panel("COMP-SEQ@v1", { steps: ["Socks", "Shoes"] });
  fireEvent.press(compass.getByTestId("workbench-sequence-item-0:Socks"));
  fireEvent.press(compass.getByTestId("workbench-sequence-item-1:Shoes"));
  fireEvent.press(compass.getAllByRole("button").at(-1)!);
  expect(compass.onRespond).toHaveBeenCalledWith({ order: expect.any(Array) });
  compass.unmount();

  const harmony = panel("HAR-ID@v1", { items: [{ id: "calm", label: "Calm" }], multiAnswer: true, shareSkippable: true });
  fireEvent.press(harmony.getByTestId("harmony-choice-0"));
  fireEvent.press(harmony.getByTestId("harmony-share"));
  await act(async () => {});
  expect(harmony.onRespond).toHaveBeenCalledWith({ shareRequested: true, selected: ["calm"] });
});

it("pipes native CAD and HAR response bodies through the real domain scorers", () => {
  const beat = panel("CAD-BEAT@v1", { beats: 3 });
  fireEvent.press(beat.getByTestId("cadence-tap"));
  fireEvent.press(beat.getByTestId("cadence-tap"));
  fireEvent.press(beat.getByTestId("cadence-tap"));
  fireEvent.press(beat.getByText("domain.check"));
  const beatValue = (beat.onRespond as jest.Mock).mock.calls[0][0];
  expect(beatValue).toEqual({ tapOffsetsMs: expect.any(Array), latencyMs: null });
  const beatScorer = domainScorerFor("CAD-BEAT@v1");
  expect(beatScorer).not.toBeNull();
  expect(beatScorer!(beatValue, {})).not.toBe("malformed");
  beat.unmount();

  const note = panel("CAD-NOTE@v1", { notes: ["C", "E"], stimulus: { url: "https://example.test/note.mp3" } });
  fireEvent.press(note.getByTestId("cadence-note-choice-0"));
  fireEvent.press(note.getByText("domain.check"));
  const noteValue = (note.onRespond as jest.Mock).mock.calls[0][0];
  expect(noteValue).toEqual({ noteId: "C" });
  const noteScorer = domainScorerFor("CAD-NOTE@v1");
  expect(noteScorer).not.toBeNull();
  expect(noteScorer!(noteValue, { noteId: "C" })).toBe("correct");
  note.unmount();

  const harmony = panel("HAR-ID@v1", { items: [{ id: "f1", label: "happy" }], multiAnswer: true, shareSkippable: true });
  fireEvent.press(harmony.getByTestId("harmony-choice-0"));
  fireEvent.press(harmony.getByText("domain.check"));
  const harmonyValue = (harmony.onRespond as jest.Mock).mock.calls[0][0];
  expect(harmonyValue).toEqual({ ids: ["f1"] });
  const harmonyScorer = domainScorerFor("HAR-ID@v1");
  expect(harmonyScorer).not.toBeNull();
  expect(harmonyScorer!(harmonyValue, { ids: ["f1"] })).toBe("correct");
  harmony.unmount();
});

it("submits the selected ECHO-COMM comprehension choice id", () => {
  const echo = panel("ECHO-COMM@v1", { mode: "comprehension", choices: ["hello", "goodbye"] });
  fireEvent.press(echo.getByTestId("echo-comprehension-choice-1"));
  fireEvent.press(echo.getByText("domain.check"));
  const value = (echo.onRespond as jest.Mock).mock.calls[0][0];
  expect(value).toEqual({ choiceId: "goodbye" });
  const scorer = domainScorerFor("ECHO-COMM@v1");
  expect(scorer).not.toBeNull();
  expect(scorer!(value, { mode: "comprehension", choiceId: "goodbye" })).toBe("correct");
  echo.unmount();
});

it("keeps one Atlas route list and submit, with tap-tap and unchanged route ids", async () => {
  const screen = panel("ATL-MAP@v1", { routeNodes: [{ id: "start", label: "Start" }, { id: "finish", label: "Finish" }], textSteps: ["Start", "Finish"] });
  expect(screen.getByText("domain.atlas.emptyItinerary")).toBeTruthy();
  const checks = screen.getAllByRole("button").filter((button) => button.findAllByType(require("react-native").Text).some((text) => text.props.children === "domain.check"));
  expect(checks).toHaveLength(1);
  expect(checks[0].props.accessibilityState?.disabled ?? checks[0].props.disabled).toBe(true);
  fireEvent.press(screen.getByTestId("atlas-add-finish"));
  fireEvent.press(screen.getByTestId("atlas-add-start"));
  fireEvent.press(screen.getByTestId("atlas-move-down-finish"));
  fireEvent.press(checks[0]);
  await act(async () => {});
  expect(screen.onRespond).toHaveBeenCalledWith({ route: ["start", "finish"] });
});

it("keeps text-only Atlas steps submittable with an empty route", async () => {
  const screen = panel("ATL-MAP@v1", { textSteps: ["Turn left at the next street."] });
  expect(screen.getByTestId("atlas-text-steps")).toBeTruthy();
  expect(screen.queryByText("domain.atlas.availableStops")).toBeNull();
  expect(screen.queryByText("domain.atlas.itinerary")).toBeNull();
  expect(screen.queryByTestId("atlas-clear")).toBeNull();
  expect(screen.queryByTestId("atlas-undo")).toBeNull();
  const check = screen.getAllByRole("button").find((button) =>
    button.findAllByType(require("react-native").Text).some((text) => text.props.children === "domain.check"),
  )!;
  expect(check.props.accessibilityState?.disabled ?? check.props.disabled).toBe(false);
  fireEvent.press(check);
  await act(async () => {});
  expect(screen.onRespond).toHaveBeenCalledWith({ route: [] });
});

it("lets single-switch users add stops through the available-stop scan controls", async () => {
  const screen = panel("ATL-MAP@v1", {
    routeNodes: [
      { id: "c", label: "Cedar" },
      { id: "a", label: "Amber" },
      { id: "b", label: "Birch" },
    ],
  }, "g35", "NON_VERBAL");
  fireEvent.press(screen.getByTestId("atlas-add-scan-next"));
  fireEvent.press(screen.getByTestId("atlas-add-scan-select"));
  fireEvent.press(screen.getByTestId("atlas-add-scan-next"));
  fireEvent.press(screen.getByTestId("atlas-add-scan-select"));

  const check = screen.getAllByRole("button").find((button) =>
    button.findAllByType(require("react-native").Text).some((text) => text.props.children === "domain.check"),
  )!;
  expect(check.props.accessibilityState?.disabled ?? check.props.disabled).toBe(false);
  fireEvent.press(check);
  await act(async () => {});
  expect(screen.onRespond).toHaveBeenCalledWith({ route: ["b", "a"] });
});

it("exposes ScanControls Next and Select as separate accessibility buttons", () => {
  const screen = render(
    <LocaleProvider initialLocale="en">
      <ScanControls labels={["A", "B"]} onSelect={jest.fn()} testID="scan-controls" register="g35" />
    </LocaleProvider>,
  );
  const group = screen.UNSAFE_getAllByType(View).find((view) => view.props.accessibilityLabel);
  expect(group?.props.accessible).not.toBe(true);
  expect(group?.props.accessibilityRole).toBe("toolbar");
  expect(screen.getAllByRole("button")).toHaveLength(2);
  expect(screen.getByTestId("scan-controls-next")).toBeTruthy();
  expect(screen.getByTestId("scan-controls-select")).toBeTruthy();
});

it("keeps distinct Atlas directions and text-only fallback on native", () => {
  const screen = panel("ATL-MAP@v1", { routeNodes: [{ id: "start", label: "Start" }], textSteps: ["Turn left"] });
  expect(screen.getByText("1. Turn left")).toBeTruthy();
  screen.unmount();
  const fallback = panel("ATL-MAP@v1", { textSteps: ["Turn left"] });
  expect(fallback.getByText("1. Turn left")).toBeTruthy();
});

it("keeps NOVA-RATIO decimal entry in the string-valued cells shape", () => {
  const onRespond = jest.fn();
  const step = {
    id: "matrix-NOVA-RATIO@v1",
    stage: "practice",
    kind: "guided",
    domainTask: { schema: "NOVA-RATIO@v1", construct: "matrix", scored: true, payload: { rows: [{ cells: [null] }] } },
  } as never;
  const ratio = render(
    <LocaleProvider initialLocale="de">
      <DomainPresentationContext.Provider value={{ register: "g35", presentationMode: "standard" }}>
        <DomainTaskPanel step={step} register="g35" presentationMode="standard" readAloud={jest.fn()} onRespond={onRespond} t={(key) => key} />
      </DomainPresentationContext.Provider>
    </LocaleProvider>,
  );
  fireEvent.changeText(ratio.getByTestId("workbench-number-input"), "1,25");
  expect(ratio.getByTestId("workbench-number-input").props.accessibilityHint).toBeUndefined();
  fireEvent.press(ratio.getAllByRole("button").at(-1)!);
  expect(onRespond).toHaveBeenCalledWith({ cells: { "0:0": "1,25" } });
});
