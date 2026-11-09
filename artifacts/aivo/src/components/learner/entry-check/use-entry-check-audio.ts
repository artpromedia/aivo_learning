"use client";
/**
 * D01 entry-check audio — the REAL sound check and beat scheduler
 * (brief P2b). Web Audio only, client-side measurement, the SERVER still
 * scores: the access check yields calibratedLatencyMs (median tap offset
 * across 4 clicks @80bpm) which the server stores and applies.
 */
import { useCallback, useRef } from "react";

function ctxNow(ctx: AudioContext | null): number | null {
  return ctx ? ctx.currentTime : null;
}

/**
 * Run the access-check click track: 4 clicks at 80bpm while the learner
 * taps along. Returns the median |tap - scheduled beat| in ms, or null
 * when audio cannot start (the caller reports audio "failed"/"declined").
 */
export async function runSoundCheck(
  onBeat: (beatIndex: number) => void,
  tapTimes: number[],
): Promise<number | null> {
  const AC = typeof window !== "undefined" ? (window.AudioContext ?? (window as any).webkitAudioContext) : null;
  if (!AC) return null;
  let ctx: AudioContext;
  try {
    ctx = new AC();
    await ctx.resume();
  } catch {
    return null;
  }
  try {
    const bpm = 80;
    const beatSec = 60 / bpm;
    const start = ctx.currentTime + 0.15;
    const beats = 4;
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.0001;
    oscGain.connect(ctx.destination);
    for (let i = 0; i < beats; i++) {
      const t = start + i * beatSec;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
      const ms = t * 1000;
      setTimeout(() => onBeat(i), Math.max(0, ms - performance.now()));
    }
    // Wait for the last beat plus one beat of slack.
    const totalMs = (beats + 1) * beatSec * 1000 + 200;
    await new Promise((r) => setTimeout(r, totalMs));
    if (tapTimes.length === 0) return null;
    // Map each tap to the nearest scheduled beat.
    const beatTimes = Array.from({ length: beats }, (_, i) => start + i * beatSec).map((s) => s * 1000);
    const perfBase = performance.now() - ctxNow(ctx)! * 1000;
    const ctxTapTimes = tapTimes.map((p) => (p - perfBase));
    const offsets = ctxTapTimes.map((p) => {
      const nearest = beatTimes.reduce((best, b) => (Math.abs(b - p) < Math.abs(best - p) ? b : best));
      return p - nearest;
    });
    offsets.sort((a, b) => Math.abs(a) - Math.abs(b));
    const mid = Math.floor(offsets.length / 2);
    const median = offsets.length % 2 === 0 ? (offsets[mid - 1] + offsets[mid]) / 2 : offsets[mid];
    return Math.round(median);
  } finally {
    try { await ctx.close(); } catch { /* noop */ }
  }
}

/** Scheduled beat times (ms on performance.now() clock) for a timing task. */
export function scheduleTimingTask(
  opts: { bpm: number; leadInBeats: number; tapBeats: number; auditory: boolean },
  onBeat: (index: number, isTap: boolean) => void,
): { beatTimes: number[]; stop: () => void } | null {
  const AC = typeof window !== "undefined" ? (window.AudioContext ?? (window as any).webkitAudioContext) : null;
  const beatSec = 60 / opts.bpm;
  const total = opts.leadInBeats + opts.tapBeats;
  const timers: ReturnType<typeof setTimeout>[] = [];
  let ctx: AudioContext | null = null;
  const perfStart = performance.now() + 120;
  const beatTimes = Array.from({ length: total }, (_, i) => perfStart + i * beatSec * 1000);
  if (opts.auditory && AC) {
    try {
      ctx = new AC();
      const startAt = ctx.currentTime + 0.12;
      const perfToCtx = startAt * 1000 - perfStart;
      for (let i = 0; i < total; i++) {
        const t = startAt + i * beatSec;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = i < opts.leadInBeats ? 660 : 880;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      }
      // Rebase beatTimes onto the audio clock for accurate offsets.
      const rebased = beatTimes.map((b) => b + perfToCtx);
      for (let i = 0; i < total; i++) {
        timers.push(setTimeout(() => onBeat(i, i >= opts.leadInBeats), rebased[i] - performance.now()));
      }
      return {
        beatTimes: rebased,
        stop: () => { timers.forEach(clearTimeout); void ctx?.close().catch(() => {}); },
      };
    } catch {
      ctx = null;
    }
  }
  // Visual pulse (or no audio stack): timers only.
  for (let i = 0; i < total; i++) {
    timers.push(setTimeout(() => onBeat(i, i >= opts.leadInBeats), beatTimes[i] - performance.now()));
  }
  const audioCtx = ctx as AudioContext | null;
  return {
    beatTimes,
    stop: () => { timers.forEach(clearTimeout); void audioCtx?.close().catch(() => {}); },
  };
}

/** Tap offsets relative to each scheduled tap-beat time. */
export function offsetsForTaps(taps: number[], beatTimes: number[], leadInBeats: number): number[] {
  const tapBeats = beatTimes.slice(leadInBeats);
  return taps.map((p) => {
    const nearest = tapBeats.reduce((best, b) => (Math.abs(b - p) < Math.abs(best - p) ? b : best), tapBeats[0] ?? 0);
    return Math.round(p - nearest);
  });
}
