import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { medianOffsetMs, offsetsForTaps } from "./entryCheckOffsets";

export { medianOffsetMs, offsetsForTaps };

/**
 * D01 entry-check audio — native twin of web use-entry-check-audio.ts.
 * Web synthesizes clicks with an AudioContext; native plays two bundled
 * click samples through expo-audio. All tap/beat times share ONE clock
 * (`now()`), and each beat's scheduled time is recorded at the moment the
 * click actually starts, never the planned timer time. Playback only —
 * microphone permission is disabled in app.json.
 */

const CLICK_LEAD = require("../../assets/entry-check/click-lead.wav");
const CLICK_TAP = require("../../assets/entry-check/click-tap.wav");

/** Give the players about 2 s to finish loading before giving up. */
const LOAD_TIMEOUT_MS = 2000;

/** One monotonic-ish clock for beats and taps (Hermes has performance.now). */
export const now = (): number => {
  const perf = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof perf?.now === "function" ? perf.now() : Date.now();
};

let players: { lead: AudioPlayer; tap: AudioPlayer } | null = null;
function ensurePlayers(): { lead: AudioPlayer; tap: AudioPlayer } | null {
  if (players) return players;
  try {
    players = { lead: createAudioPlayer(CLICK_LEAD), tap: createAudioPlayer(CLICK_TAP) };
    return players;
  } catch {
    return null;
  }
}

/** Shared by both entry points: iOS silent switch must not mute the clicks. */
async function primeAudio(): Promise<{ lead: AudioPlayer; tap: AudioPlayer } | null> {
  const audio = ensurePlayers();
  if (!audio) return null;
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
  } catch {
    // mode call failed; try playing anyway — tap data stays honest
  }
  return audio;
}

/** Wait until both players report loaded; resolves false on timeout. */
export function waitForPlayersLoaded(
  p: { lead: AudioPlayer; tap: AudioPlayer },
  timeoutMs: number = LOAD_TIMEOUT_MS,
): Promise<boolean> {
  const loaded = () => p.lead.isLoaded && p.tap.isLoaded;
  if (loaded()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const started = now();
    const tick = setInterval(() => {
      if (loaded()) {
        clearInterval(tick);
        resolve(true);
      } else if (now() - started >= timeoutMs) {
        clearInterval(tick);
        resolve(false);
      }
    }, 50);
  });
}

/** Returns false when the click could not actually be started. */
async function playClick(lead: boolean): Promise<boolean> {
  const p = lead ? players?.lead : players?.tap;
  if (!p) return false;
  try {
    // await the seek: on Android a finished click is STATE_ENDED, where
    // play() is a no-op until the seek lands — and where the native
    // `isLoaded` property (playbackState == STATE_READY) reads false, so
    // it must NOT gate replays (load is already enforced by
    // waitForPlayersLoaded before any schedule starts).
    await p.seekTo(0);
    p.play();
    return true;
  } catch {
    return false; // a failed replay must mark playbackFailed, not count as heard
  }
}

export function releaseEntryCheckAudio(): void {
  try { players?.lead.remove(); players?.tap.remove(); } catch { /* noop */ }
  players = null;
}

/**
 * Access-check click track: 4 clicks at 80bpm while the learner taps along.
 * Returns the median tap offset in ms, or null when audio cannot start
 * (caller reports audio "failed"/"declined" — never a wrong answer).
 */
export async function runSoundCheck(
  onBeat: (beatIndex: number) => void,
  tapTimes: number[],
): Promise<number | null> {
  const audio = await primeAudio();
  if (!audio) return null;
  if (!(await waitForPlayersLoaded(audio))) return null;
  const bpm = 80;
  const beatMs = (60 / bpm) * 1000;
  const beats = 4;
  const beatTimes: number[] = [];
  let playbackFailed = false;
  const timers = Array.from({ length: beats }, (_, i) =>
    setTimeout(() => {
      beatTimes[i] = now();
      void playClick(false).then((ok) => { if (!ok) playbackFailed = true; });
      onBeat(i);
    }, Math.max(0, 120 + i * beatMs)),
  );
  await new Promise((r) => setTimeout(r, 120 + (beats + 1) * beatMs + 200));
  timers.forEach(clearTimeout);
  if (playbackFailed) return null;
  const median = medianOffsetMs(tapTimes, beatTimes.filter((b) => b !== undefined));
  return median;
}

export type TimingSchedule = { beatTimes: number[]; stop: () => void; playbackFailed: () => boolean };

/** Scheduled beats for a timing task; clicks when `auditory` and audio works. */
export function scheduleTimingTask(
  opts: { bpm: number; leadInBeats: number; tapBeats: number; auditory: boolean },
  onBeat: (index: number, isTap: boolean) => void,
): TimingSchedule | null {
  const beatMs = (60 / opts.bpm) * 1000;
  const total = opts.leadInBeats + opts.tapBeats;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const beatTimes: number[] = new Array(total);
  let failed = false;
  if (opts.auditory) {
    const audio = ensurePlayers();
    if (!audio) return null; // caller treats this as playback failure
    // Start clicks only once both samples are loaded; a load timeout also
    // counts as playback failure (no silent scoring of unheard beats).
    waitForPlayersLoaded(audio).then((ok) => {
      if (!ok) {
        failed = true;
        onBeat(-1, false);
        return;
      }
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      for (let i = 0; i < total; i++) {
        timers.push(
          setTimeout(() => {
            beatTimes[i] = now();
            void playClick(i >= opts.leadInBeats).then((ok) => { if (!ok) failed = true; });
            onBeat(i, i >= opts.leadInBeats);
          }, Math.max(0, 120 + i * beatMs)),
        );
      }
    });
  } else {
    // Visual pulse: planned times are the schedule.
    const start = now() + 120;
    for (let i = 0; i < total; i++) {
      beatTimes[i] = start + i * beatMs;
      timers.push(setTimeout(() => onBeat(i, i >= opts.leadInBeats), Math.max(0, beatTimes[i] - now())));
    }
  }
  return { beatTimes, stop: () => timers.forEach(clearTimeout), playbackFailed: () => failed };
}
