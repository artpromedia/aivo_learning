import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { medianOffsetMs, offsetsForTaps } from "./entryCheckOffsets";

export { medianOffsetMs, offsetsForTaps };

/**
 * D01 entry-check audio — native twin of web use-entry-check-audio.ts.
 * Web synthesizes clicks with an AudioContext; native plays two bundled
 * click samples through expo-audio. All tap/beat times share ONE clock
 * (`now()`), and each beat's scheduled time is recorded at the moment the
 * click actually starts, never the planned timer time.
 */

const CLICK_LEAD = require("../../assets/entry-check/click-lead.wav");
const CLICK_TAP = require("../../assets/entry-check/click-tap.wav");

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

function playClick(lead: boolean): void {
  const p = lead ? players?.lead : players?.tap;
  if (!p) return;
  try {
    void p.seekTo(0);
    p.play();
  } catch {
    // a failed replay just misses a beat; taps stay honest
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
  const audio = ensurePlayers();
  if (!audio) return null;
  const bpm = 80;
  const beatMs = (60 / bpm) * 1000;
  const beats = 4;
  const beatTimes: number[] = [];
  const timers = Array.from({ length: beats }, (_, i) =>
    setTimeout(() => {
      beatTimes[i] = now();
      playClick(false);
      onBeat(i);
    }, Math.max(0, 120 + i * beatMs)),
  );
  await new Promise((r) => setTimeout(r, 120 + (beats + 1) * beatMs + 200));
  timers.forEach(clearTimeout);
  const median = medianOffsetMs(tapTimes, beatTimes.filter((b) => b !== undefined));
  return median;
}

export type TimingSchedule = { beatTimes: number[]; stop: () => void };

/** Scheduled beats for a timing task; clicks when `auditory` and audio works. */
export function scheduleTimingTask(
  opts: { bpm: number; leadInBeats: number; tapBeats: number; auditory: boolean },
  onBeat: (index: number, isTap: boolean) => void,
): TimingSchedule | null {
  const beatMs = (60 / opts.bpm) * 1000;
  const total = opts.leadInBeats + opts.tapBeats;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const beatTimes: number[] = new Array(total);
  if (opts.auditory) {
    const audio = ensurePlayers();
    if (!audio) return null; // caller treats this as playback failure
    for (let i = 0; i < total; i++) {
      timers.push(
        setTimeout(() => {
          beatTimes[i] = now();
          playClick(i >= opts.leadInBeats);
          onBeat(i, i >= opts.leadInBeats);
        }, Math.max(0, 120 + i * beatMs)),
      );
    }
  } else {
    // Visual pulse: planned times are the schedule.
    const start = now() + 120;
    for (let i = 0; i < total; i++) {
      beatTimes[i] = start + i * beatMs;
      timers.push(setTimeout(() => onBeat(i, i >= opts.leadInBeats), Math.max(0, beatTimes[i] - now())));
    }
  }
  return { beatTimes, stop: () => timers.forEach(clearTimeout) };
}
