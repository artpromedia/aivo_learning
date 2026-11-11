import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render } from "@testing-library/react-native";
import { getTeachingDomain, type Lesson } from "@aivo/lesson-shell";
import { generateMuseSegment } from "../../../../../../packages/lesson-shell/src/teaching/domains/muse";
import { MuseStudioNative } from "../domains/muse/MuseStudioNative";
import { EchoTeachingStudio } from "../domains/echo";
import type { DisplayModel } from "../domains/muse/MuseStateView";
import type { TeachingStudioNativeProps } from "../../TeachingStudioNative";
import { purgeTeachingStudioState, setTeachingStudioAccount, writeTeachingStudioState } from "@mobile/lib/teachingStudioState";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));

const disk = new Map<string, string>();
beforeEach(() => {
  disk.clear();
  setTeachingStudioAccount("learner-1");
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => disk.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { disk.set(k, v); });
  (AsyncStorage.getAllKeys as jest.Mock).mockImplementation(async () => [...disk.keys()]);
  (AsyncStorage.multiRemove as jest.Mock).mockImplementation(async (keys: string[]) => { keys.forEach(k => disk.delete(k)); });
});

const museSegment = () => generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "paper-garden", gradeBand: "35" }, { segmentId: "muse-durable" })!;
const museProps = (segment: unknown) => ({ segment, tutorName: "Muse", tutorColor: "#805ad5", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), initialCursor: { stage: "create", beat: 0 } }) as unknown as TeachingStudioNativeProps;

it("a saved Muse version survives a process restart for the same learner only, and is purged on sign-out", async () => {
  const segment = museSegment();
  const option = (segment.model as unknown as DisplayModel).create.options[0]!.id;
  const first = render(<MuseStudioNative {...museProps(segment)} />);
  await act(async () => {});
  fireEvent.press(first.getByTestId(`muse-create-${option}`));
  fireEvent.changeText(first.getByLabelText("reflection"), "I moved the big shape.");
  await act(async () => { fireEvent.press(first.getByTestId("muse-save")); });
  expect(first.getByText("artifactSaved")).toBeTruthy();
  expect([...disk.keys()].some(k => k.startsWith("aivo.teaching-studio.learner-1.muse-artifact/"))).toBe(true);
  first.unmount();

  const restarted = render(<MuseStudioNative {...museProps(segment)} />);
  await act(async () => {});
  expect(restarted.getByDisplayValue("I moved the big shape.")).toBeTruthy();
  expect(restarted.getByText("artifactSaved")).toBeTruthy();
  restarted.unmount();

  setTeachingStudioAccount("learner-2");
  const other = render(<MuseStudioNative {...museProps(segment)} />);
  await act(async () => {});
  expect(other.queryByDisplayValue("I moved the big shape.")).toBeNull();
  other.unmount();

  await purgeTeachingStudioState("learner-1");
  expect(disk.size).toBe(0);
});

it("a Muse save that cannot reach device storage says so instead of claiming it was kept", async () => {
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error("disk full"));
  const segment = museSegment();
  const api = render(<MuseStudioNative {...museProps(segment)} />);
  await act(async () => {});
  fireEvent.press(api.getByTestId(`muse-create-${(segment.model as unknown as DisplayModel).create.options[0]!.id}`));
  await act(async () => { fireEvent.press(api.getByTestId("muse-save")); });
  expect(api.getByText("artifactNativeUnsaved")).toBeTruthy();
});

function echoSentence() {
  const lesson = { steps: [{ id: "t1", stage: "learn", kind: "teach", prompt: "", hints: [] }] } as unknown as Lesson;
  return getTeachingDomain("echo")!.attach!(lesson, { tutorSlug: "echo", templateId: "echo-test", skillCode: "asha.speech.1.grammar" })!.steps[0]!.teaching!;
}

it("Echo keeps its practice mode, typed draft and cursor across a process restart", async () => {
  // A fresh cursorKey per run: the in-memory cursor map is what a restart loses.
  const props = { segment: echoSentence(), interestSlug: null, large: false, reducedMotion: true, awaitingNext: false, onDone: jest.fn() } as unknown as TeachingStudioNativeProps;
  const first = render(<EchoTeachingStudio {...props} cursorKey="sess-echo:t1" />);
  await act(async () => {});
  fireEvent.press(first.getByTestId("echo-skip"));
  fireEvent.press(first.getByText("practice"));
  await act(async () => { fireEvent.changeText(first.getByTestId("echo-typed-draft"), "I want the red cup."); });
  first.unmount();
  const saved = [...disk.entries()].find(([k]) => k.includes("echo/"))!;
  disk.set(saved[0].replace("sess-echo%3At1", "sess-echo%3At1-restart"), saved[1]);

  const restarted = render(<EchoTeachingStudio {...props} cursorKey="sess-echo:t1-restart" />);
  await act(async () => {});
  expect(restarted.getByTestId("echo-typed-draft").props.value).toBe("I want the red cup.");
  expect(restarted.getByText("yourTurn")).toBeTruthy();
});

it("overlapping writes to one key land in call order, so an older draft never wins", async () => {
  let releaseFirst!: () => void;
  (AsyncStorage.setItem as jest.Mock)
    .mockImplementationOnce((k: string, v: string) => new Promise<void>(done => { releaseFirst = () => { disk.set(k, v); done(); }; }));
  const first = writeTeachingStudioState("echo/k", { typed: "old" });
  const second = writeTeachingStudioState("echo/k", { typed: "new" });
  await Promise.resolve();
  releaseFirst();
  await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
  expect(JSON.parse(disk.get("aivo.teaching-studio.learner-1.echo/k")!)).toEqual({ typed: "new" });
});

it("Muse keeps Next locked until the saved version is on the device", async () => {
  let finish!: () => void;
  (AsyncStorage.setItem as jest.Mock).mockImplementationOnce((k: string, v: string) => new Promise<void>(done => { finish = () => { disk.set(k, v); done(); }; }));
  const segment = museSegment();
  const api = render(<MuseStudioNative {...museProps(segment)} />);
  await act(async () => {});
  fireEvent.press(api.getByTestId(`muse-create-${(segment.model as unknown as DisplayModel).create.options[0]!.id}`));
  await act(async () => { fireEvent.press(api.getByTestId("muse-save")); });
  expect(api.getByTestId("muse-create-next").props.accessibilityState?.disabled).toBe(true);
  await act(async () => { finish(); });
  expect(api.getByTestId("muse-create-next").props.accessibilityState?.disabled).toBe(false);
  expect(api.getByText("artifactSaved")).toBeTruthy();
});

it("a write queued before sign-out never lands after the purge", async () => {
  let releaseFirst!: () => void;
  (AsyncStorage.setItem as jest.Mock)
    .mockImplementationOnce((k: string, v: string) => new Promise<void>(done => { releaseFirst = () => { disk.set(k, v); done(); }; }));
  const first = writeTeachingStudioState("echo/k", { typed: "one" });
  const queued = writeTeachingStudioState("echo/k", { typed: "two" });
  await Promise.resolve();
  const purge = purgeTeachingStudioState("learner-1");
  releaseFirst();
  await purge;
  await expect(queued).resolves.toBe(false);
  await first;
  expect(disk.size).toBe(0);
});

it("Muse: an older save finishing late neither unlocks Next for a newer save nor lets the startup read undo it", async () => {
  const releases: Array<() => void> = [];
  (AsyncStorage.setItem as jest.Mock).mockImplementation((k: string, v: string) => new Promise<void>(done => { releases.push(() => { disk.set(k, v); done(); }); }));
  let releaseRead!: (v: string | null) => void;
  (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise(done => { releaseRead = done; }));
  const segment = museSegment();
  const options = (segment.model as unknown as DisplayModel).create.options;
  const api = render(<MuseStudioNative {...museProps(segment)} />);
  fireEvent.press(api.getByTestId(`muse-create-${options[0]!.id}`));
  await act(async () => { fireEvent.press(api.getByTestId("muse-save")); });
  fireEvent.changeText(api.getByLabelText("reflection"), "Second idea.");
  await act(async () => { fireEvent.press(api.getByTestId("muse-save")); });
  await act(async () => { releaseRead(JSON.stringify({ pick: options[1]!.id, reflection: "Stale.", guidedEvidence: [] })); });
  expect(api.getByDisplayValue("Second idea.")).toBeTruthy();
  await act(async () => { releases.shift()!(); });
  expect(api.getByTestId("muse-create-next").props.accessibilityState?.disabled).toBe(true);
  await act(async () => { releases.shift()!(); });
  expect(api.getByTestId("muse-create-next").props.accessibilityState?.disabled).toBe(false);
});
