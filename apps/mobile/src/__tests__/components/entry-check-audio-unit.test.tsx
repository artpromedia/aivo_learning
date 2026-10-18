/**
 * entryCheckAudio unit tests: a click that cannot be started marks the
 * schedule playbackFailed (a missed click is never scored as heard), and a
 * player-load timeout makes runSoundCheck fail and scheduleTimingTask flag
 * playbackFailed.
 */

const mockPlay = jest.fn();
const mockSeekTo = jest.fn();
const mockRemove = jest.fn();
let mockIsLoaded = true;
const mockCreateAudioPlayer = jest.fn(() => ({
  get isLoaded() { return mockIsLoaded; },
  play: mockPlay,
  seekTo: mockSeekTo,
  remove: mockRemove,
}));
const mockSetAudioMode = jest.fn(() => Promise.resolve());

jest.mock("expo-audio", () => ({
  createAudioPlayer: (...a: unknown[]) => mockCreateAudioPlayer(...a),
  setAudioModeAsync: (...a: unknown[]) => mockSetAudioMode(...a),
}));

import {
  runSoundCheck,
  scheduleTimingTask,
  releaseEntryCheckAudio,
  waitForPlayersLoaded,
} from "@mobile/lib/entryCheckAudio";

beforeEach(() => {
  jest.clearAllMocks();
  mockIsLoaded = true;
  releaseEntryCheckAudio();
  mockCreateAudioPlayer.mockImplementation(() => ({
    get isLoaded() { return mockIsLoaded; },
    play: mockPlay,
    seekTo: mockSeekTo,
    remove: mockRemove,
  }));
});

test("a play() throw marks the timing schedule playbackFailed", async () => {
  mockPlay.mockImplementation(() => { throw new Error("native dead"); });
  const beats: number[] = [];
  const s = scheduleTimingTask(
    { bpm: 240, leadInBeats: 1, tapBeats: 1, auditory: true },
    (i) => beats.push(i),
  );
  expect(s).not.toBeNull();
  await new Promise((r) => setTimeout(r, 900));
  expect(beats.length).toBeGreaterThan(0);
  expect(s!.playbackFailed()).toBe(true);
  s!.stop();
}, 10000);

test("a play() throw makes runSoundCheck return null (failed, not heard)", async () => {
  mockPlay.mockImplementation(() => { throw new Error("native dead"); });
  const result = await runSoundCheck(() => undefined, []);
  expect(result).toBeNull();
}, 10000);

test("load timeout: runSoundCheck returns null when players never load", async () => {
  mockIsLoaded = false;
  const result = await runSoundCheck(() => undefined, []);
  expect(result).toBeNull();
}, 10000);

test("load timeout: scheduleTimingTask flags playbackFailed", async () => {
  mockIsLoaded = false;
  const beats: number[] = [];
  const s = scheduleTimingTask(
    { bpm: 240, leadInBeats: 1, tapBeats: 1, auditory: true },
    (i) => beats.push(i),
  );
  expect(s).not.toBeNull();
  await waitForPlayersLoaded({ lead: { isLoaded: false }, tap: { isLoaded: false } } as never, 200);
  await new Promise((r) => setTimeout(r, 2300));
  expect(s!.playbackFailed()).toBe(true);
  s!.stop();
}, 10000);

test("Android STATE_ENDED: a finished click (isLoaded=false) still replays every beat", async () => {
  // On Android the native isLoaded getter is playbackState == STATE_READY —
  // after a short click ends it reads false. Replays must still seekTo+play.
  let ended = false;
  mockIsLoaded = true;
  mockPlay.mockImplementation(() => { ended = true; });
  mockSeekTo.mockImplementation(() => { ended = false; return Promise.resolve(); });
  const calls: string[] = [];
  mockCreateAudioPlayer.mockImplementation(() => ({
    get isLoaded() { return !ended; },
    play: () => { calls.push("play"); ended = true; },
    seekTo: () => { calls.push("seek"); ended = false; return Promise.resolve(); },
    remove: mockRemove,
  }));
  const beats: number[] = [];
  const s = scheduleTimingTask(
    { bpm: 240, leadInBeats: 1, tapBeats: 3, auditory: true },
    (i) => beats.push(i),
  );
  expect(s).not.toBeNull();
  await new Promise((r) => setTimeout(r, 1400));
  expect(beats.filter((i) => i >= 0).length).toBe(4);
  // Every beat attempted a replay even though isLoaded read false after
  // each click ended — and the seek always lands before the play.
  expect(calls.filter((c) => c === "play").length).toBe(4);
  expect(calls.filter((c) => c === "seek").length).toBe(4);
  expect(s!.playbackFailed()).toBe(false);
  s!.stop();
}, 10000);

test("visual pulse schedules need no audio and never report playbackFailed", async () => {
  mockIsLoaded = false;
  const s = scheduleTimingTask(
    { bpm: 240, leadInBeats: 1, tapBeats: 1, auditory: false },
    () => undefined,
  );
  expect(s).not.toBeNull();
  await new Promise((r) => setTimeout(r, 100));
  expect(s!.playbackFailed()).toBe(false);
  s!.stop();
}, 10000);
