import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { ComposeNative } from "@mobile/components/stage/literacy/ComposeNative";
import { OrganizerNative } from "@mobile/components/stage/literacy/OrganizerNative";
import { TraceNative } from "@mobile/components/stage/literacy/TraceNative";
import { AnnotateNative, ListenNative, ReaderNative, SoundboxNative } from "@mobile/components/stage/literacy/ReadingNative";
import { ConverseNative, RehearseNative } from "@mobile/components/stage/literacy/SpeechNative";
import { bandScene, tutor } from "./band-native-test-utils";

const ladder = () => ({
  hostLanding: null,
  pending: false,
  resolved: false,
  unverifiedMessage: "unverified",
  landed: jest.fn(async () => "wrong" as const),
  serverFeedback: jest.fn(() => null),
  stuck: jest.fn(async () => null),
});

it("sizes every prek2 Reader and Listen button to the register target", async () => {
  const state = ladder();
  const reader = render(
    <ReaderNative
      scene={bandScene("reader", { kind: "reader", mode: "print", lang: "en", lines: [[{ id: "sun", text: "sun" }]] })}
      tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2"
    />,
  );
  await act(async () => { fireEvent.press(reader.getByText("Reading settings")); });
  const listen = render(
    <ListenNative
      scene={bandScene("listen", { kind: "listen", mode: "pick", lang: "en", say: "Find the moon.", speeds: true, options: [{ id: "moon", label: "Moon" }] })}
      tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" singleSwitch
    />,
  );
  for (const button of [...reader.getAllByRole("button"), ...listen.getAllByRole("button")]) {
    expect(StyleSheet.flatten(button.props.style).minHeight).toBe(NATIVE_TOKENS.register.prek2.target);
  }
});

it("ComposeNative starts with an empty tray and submits the tapped token snapshot", async () => {
  const state = ladder();
  const scene = bandScene("compose", {
    kind: "compose", mode: "sentence", lang: "en",
    tokens: [{ id: "subject", text: "Birds" }, { id: "verb", text: "fly." }],
  });
  const { getByTestId, getByText } = render(
    <ComposeNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { fireEvent.press(getByText("Birds")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ sequence: ["subject"] }, expect.anything()));
  expect(getByTestId("literacy-compose")).toBeTruthy();
});

it("OrganizerNative submits card-to-slot assignments and keeps a wrong attempt", async () => {
  const state = ladder();
  const scene = {
    ...bandScene("organizer", {
    kind: "organizer", mode: "sort", lang: "en", template: "Story",
    cards: [{ id: "beginning", text: "Beginning" }],
    slots: [{ id: "opening", label: "Opening", capacity: 1 }],
    }),
    answer: { kind: "assignments", accept: { beginning: ["opening"] }, allowExtra: false },
  } as never;
  const { getByTestId, getByText } = render(
    <OrganizerNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { fireEvent.press(getByText("Beginning")); });
  await act(async () => { fireEvent.press(getByText("Place selected card")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ assignments: { beginning: "opening" } }, expect.anything()));
  expect(getByTestId("literacy-organizer")).toBeTruthy();
});

it("TraceNative scopes Arabic direction to target text and submits the raw stroke sequence", async () => {
  const state = ladder();
  const scene = bandScene("trace", {
    kind: "trace", script: "arabic", lang: "ar", glyph: "ا", mode: "order-quiz", showOrder: true,
    strokes: [{ id: "down", label: "Down", path: [[1, 1], [2, 2]] }],
  });
  const { getByTestId, getByText } = render(
    <TraceNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  expect(StyleSheet.flatten(getByText("ا").props.style).writingDirection).toBe("rtl");
  await act(async () => { fireEvent.press(getByText(/Down/)); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ sequence: ["down"] }, expect.anything()));
});

it("SoundboxNative submits a blend tile as a choice value", async () => {
  const state = ladder();
  const scene = {
    ...bandScene("soundbox", {
      kind: "soundbox", mode: "blend", lang: "en", boxes: 1,
      tiles: [{ id: "sun", text: "sun" }, { id: "up", text: "up" }],
    }),
    answer: { kind: "choice", options: ["sun", "up"] },
  } as never;
  const { getByTestId, getByText } = render(
    <SoundboxNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { fireEvent.press(getByText("sun")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ value: "sun" }, expect.anything()));
});

it("ListenNative removes and resets directions before submitting the exact sequence", async () => {
  const state = ladder();
  const scene = bandScene("listen", {
    kind: "listen", mode: "directions", lang: "en", say: "First, then second.",
    options: [{ id: "first", label: "First" }, { id: "second", label: "Second" }],
  });
  const { getByTestId, getByText } = render(
    <ListenNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { fireEvent.press(getByText("First")); });
  await act(async () => { fireEvent.press(getByText("Second")); });
  await act(async () => { fireEvent.press(getByText("Start over")); });
  await act(async () => { fireEvent.press(getByText("First")); });
  await act(async () => { fireEvent.press(getByText("Second")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ sequence: ["first", "second"] }, expect.anything()));
});

it("AnnotateNative switch scan cycles through sentence and tag targets", async () => {
  const state = ladder();
  const scene = bandScene("annotate", {
    kind: "annotate", mode: "evidence", lang: "en",
    passages: [{ id: "passage", sentences: [{ id: "sentence", text: "A clear detail." }] }],
    tags: [{ id: "detail", label: "Detail" }],
  });
  const { getByTestId, getByText } = render(
    <AnnotateNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" singleSwitch />,
  );
  await act(async () => { fireEvent.press(getByText("Next sentence")); });
  await act(async () => { fireEvent.press(getByText("Select")); });
  await act(async () => { fireEvent.press(getByText("Next tag")); });
  await act(async () => { fireEvent.press(getByText("Select")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ assignments: { sentence: "detail" } }, expect.anything()));
});

it("RehearseNative single-switch selection submits the picture sequence and marks tried work", async () => {
  const state = ladder();
  const scene = bandScene("rehearse", {
    kind: "rehearse", mode: "retell", lang: "en",
    pictures: [{ id: "seed", label: "Plant a seed" }, { id: "water", label: "Water the seed" }],
    checklist: [{ id: "beginning", label: "I shared what happened first." }],
  });
  const { getByTestId, getByText } = render(
    <RehearseNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" singleSwitch />,
  );
  await act(async () => { fireEvent.press(getByText("Next")); });
  await act(async () => { fireEvent.press(getByText("Select")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ sequence: ["water"] }, expect.anything()));
  expect(getByText(/Water the seed.*tried/)).toBeTruthy();
});

it("ConverseNative changes a reply, submits turn assignments, and applies RTL to target text", async () => {
  const state = ladder();
  const scene = bandScene("converse", {
    kind: "converse", mode: "conversation", lang: "fr-FR",
    partner: { name: "Camille" }, goal: "Use a polite request.",
    turns: [
      { id: "request", line: "Que voudrais-tu ?", options: [{ id: "short", text: "Un jus." }, { id: "polite", text: "Un jus, s'il vous plaît." }] },
      { id: "thanks", line: "Voilà.", options: [{ id: "thanks", text: "Merci beaucoup." }] },
    ],
  });
  const { getByTestId, getByText } = render(
    <ConverseNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { fireEvent.press(getByText("Un jus.")); });
  await act(async () => { fireEvent.press(getByText("Un jus, s'il vous plaît.")); });
  await act(async () => { fireEvent.press(getByText("Merci beaucoup.")); });
  await act(async () => { fireEvent.press(getByTestId("band-check")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({
    assignments: { request: "polite", thanks: "thanks" },
  }, expect.anything()));
  const rtlScene = { ...scene, bandActivity: { ...scene.bandActivity!, lang: "ar" } } as typeof scene;
  const { getAllByText } = render(
    <ConverseNative scene={rtlScene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  expect(getAllByText(/Que voudrais-tu/).some((element) => StyleSheet.flatten(element.props.style).writingDirection === "rtl")).toBe(true);
});

it("ReaderNative recovers from corrupt storage and persists Easier reading", async () => {
  const getItem = AsyncStorage.getItem as jest.Mock;
  const setItem = AsyncStorage.setItem as jest.Mock;
  getItem.mockResolvedValueOnce("{broken");
  const state = ladder();
  const scene = bandScene("reader", {
    kind: "reader", mode: "print", lang: "en",
    lines: [[{ id: "word", text: "hello" }]],
  });
  const { getByText } = render(
    <ReaderNative scene={scene} tutor={tutor} awaitingNext={false} ladder={state as never} register="prek2" />,
  );
  await act(async () => { await Promise.resolve(); });
  await act(async () => { fireEvent.press(getByText("Reading settings")); });
  await act(async () => { fireEvent.press(getByText("Easier reading")); });
  await waitFor(() => {
    const saved = setItem.mock.calls.map(([, value]) => JSON.parse(value as string) as Record<string, unknown>);
    expect(saved).toContainEqual(expect.objectContaining({ fontFamily: "sans", letterSpacing: 0.1, wordSpacing: 0.3, lineHeight: 1.8 }));
  });
});

// The lesson walk (.maestro/helpers/submit-lesson-band.yaml) answers a print
// reader by tapping its first word: Check stays disabled until a word is
// picked, and the tap itself submits.
it("ReaderNative (print) gives every word a stable position id and submits the tapped word", async () => {
  const state = ladder();
  const { getByTestId } = render(
    <ReaderNative
      scene={bandScene("reader", { kind: "reader", mode: "print", lang: "en", lines: [[{ id: "sun", text: "sun" }, { id: "is", text: "is" }], [{ id: "up", text: "up." }]] })}
      tutor={tutor} awaitingNext={false} ladder={state as never} register="g35"
    />,
  );
  expect(getByTestId("band-check").props.accessibilityState.disabled).toBe(true);
  expect(getByTestId("band-reader-word-0-1")).toBeTruthy();
  expect(getByTestId("band-reader-word-1-0")).toBeTruthy();
  await act(async () => { fireEvent.press(getByTestId("band-reader-word-0-0")); });
  await waitFor(() => expect(state.landed).toHaveBeenCalledWith({ value: "sun" }, expect.anything()));
});
