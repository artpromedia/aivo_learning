/**
 * Learner Stage motion + sound tokens — the single source for the timings
 * and cue frequencies specified in the design handoff
 * (`design_handoff_learner_stage/SPECS.md` §3–§4). The Stage/Shell
 * renderers and the `@aivo/stage-engine` runtime consume these; nothing
 * re-declares a duration or frequency locally.
 *
 * These are *data* tokens only. The WebAudio synth that plays the cues
 * lives in `@aivo/stage-engine` (ported from the design prototype); the
 * brand package stays dependency- and side-effect-free.
 */

/** Easings used by the Stage (SPECS §3). */
export const STAGE_EASE = {
  /** The settle curve — snap-settle, return-home, card arrivals. */
  settle: "cubic-bezier(0, 0, 0.2, 1)",
  standard: "ease",
  inOut: "ease-in-out",
} as const;

/** Motion map (SPECS §3). Durations in ms unless noted. */
export const STAGE_MOTION = {
  /** Snap settle / return home. */
  snapSettleMs: 400,
  /** Grab lift: 200 ms ease, scale 1.14. */
  grabLiftMs: 200,
  grabLiftScale: 1.14,
  /** Eligible drop zone while an item is in flight: scale 1.12. */
  zoneEligibleScale: 1.12,
  /** Count badge pop: 350 ms, overshoot 1.35. */
  badgePopMs: 350,
  badgePopOvershoot: 1.35,
  /** Card / scaffold arrive: scaleIn .86→1 with +10 px rise. */
  cardArriveMinMs: 300,
  cardArriveMaxMs: 500,
  scaffoldArriveMs: 500,
  /** Wrong wiggle: 400 ms, ±7 px, never red. */
  wrongWiggleMs: 400,
  wrongWigglePx: 7,
  /** Incorrect scene dim: to opacity 0.28 over 600 ms, auto-release 1.6 s. */
  sceneDimMs: 600,
  sceneDimOpacity: 0.28,
  sceneDimReleaseMs: 1600,
  /** Celebration burst: particles 1.1–1.9 s; caps per band. */
  celebrationMinMs: 1100,
  celebrationMaxMs: 1900,
  celebrationParticleCap: 26,
  celebrationParticleCapBand912: 10,
  /** Theme pack crossfade. */
  themeCrossfadeMs: 700,
  /** Idle bob / coach float loop (off for reduced motion + 9–12). */
  idleBobMinMs: 3400,
  idleBobMaxMs: 4000,
  /** Read-aloud word highlight cadence. */
  readAloudWordMs: 320,
  /** Breathing circle: 3.6 s per phase, 3 cycles. */
  breathingPhaseMs: 3600,
  breathingCycles: 3,
  /** Code-grid robot step / rhythm beat step. */
  robotStepMs: 420,
  beatStepMs: 520,
} as const;

/** Oscillator wave — mirrors the DOM `OscillatorType` union (brand builds without the DOM lib). */
export type StageOscillator = "sine" | "square" | "sawtooth" | "triangle";

/** One synth voice in a cue (relative start + duration, seconds). */
export interface StageToneSpec {
  freq: number;
  /** Offset from cue start, seconds. */
  at: number;
  /** Envelope length, seconds. */
  dur: number;
  type: StageOscillator;
  gain: number;
}

/**
 * Sound cue map (SPECS §4) — every cue optional; a muted run is fully
 * playable. Frequencies/envelopes ported verbatim from the prototype synth
 * (`AivoLearnerStage.dc.html` `sPick`/`sSnap`/`sCount`/…).
 */
export const STAGE_SOUND = {
  /** pick: triangle 392 Hz, 120 ms. */
  pick: [{ freq: 392, at: 0, dur: 0.12, type: "triangle", gain: 0.045 }],
  /** snap: sine 523→659 Hz two-note. */
  snap: [
    { freq: 523, at: 0, dur: 0.1, type: "sine", gain: 0.06 },
    { freq: 659, at: 0.07, dur: 0.12, type: "sine", gain: 0.05 },
  ],
  /** tap/key: triangle 600 Hz, 50 ms. */
  tap: [{ freq: 600, at: 0, dur: 0.05, type: "triangle", gain: 0.03 }],
  /** read-aloud tick: sine 1150 Hz, 40 ms/word. */
  tick: [{ freq: 1150, at: 0, dur: 0.04, type: "sine", gain: 0.018 }],
  /** soft (incorrect): falling sine 330→294 Hz — gentle, never a buzzer. */
  soft: [
    { freq: 330, at: 0, dur: 0.3, type: "sine", gain: 0.035 },
    { freq: 294, at: 0.18, dur: 0.35, type: "sine", gain: 0.03 },
  ],
  /** scaffold chime: sine 880→1109 Hz — support arrives as a gift. */
  chime: [
    { freq: 880, at: 0, dur: 0.25, type: "sine", gain: 0.04 },
    { freq: 1109, at: 0.12, dur: 0.3, type: "sine", gain: 0.035 },
  ],
  /** win: rising arpeggio 523/659/784/1047, 110 ms apart. */
  win: [
    { freq: 523, at: 0, dur: 0.22, type: "sine", gain: 0.055 },
    { freq: 659, at: 0.11, dur: 0.22, type: "sine", gain: 0.055 },
    { freq: 784, at: 0.22, dur: 0.22, type: "sine", gain: 0.055 },
    { freq: 1047, at: 0.33, dur: 0.22, type: "sine", gain: 0.055 },
  ],
} as const satisfies Record<string, readonly StageToneSpec[]>;

export type StageSoundCue = keyof typeof STAGE_SOUND;

/**
 * count(n): rising per-item tone — sine 440·1.122ⁿ, 200 ms. `n` is the
 * 1-based placement order.
 */
export function stageCountTone(n: number): StageToneSpec {
  return { freq: 440 * Math.pow(1.122, n), at: 0, dur: 0.2, type: "sine", gain: 0.06 };
}

/** Rhythm pad voices (SPECS §4): drum/clap/bell pads. */
export const STAGE_PAD_FREQS = [196, 330, 660] as const;

/** Chord roots for the pad chord voices: C / F / G / Am triads. */
export const STAGE_CHORD_ROOTS = { C: 262, F: 349, G: 392, Am: 440 } as const;
