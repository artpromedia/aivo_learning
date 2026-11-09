/**
 * Stage sound engine — the tiny WebAudio synth from the design prototype
 * (`AivoLearnerStage.dc.html` `snd`/`tone`), ported, not rewritten. Cue
 * frequencies/envelopes live as data in `@aivo/brand` (`STAGE_SOUND`,
 * SPECS §4).
 *
 * Every cue is optional: the engine no-ops when muted, when the platform
 * has no AudioContext, or when construction/resume fails — a muted run is
 * fully playable by contract (GROUNDRULES).
 */
import {
  STAGE_CHORD_ROOTS,
  STAGE_PAD_FREQS,
  STAGE_SOUND,
  stageCountTone,
  type StageSoundCue,
  type StageToneSpec,
} from "@aivo/brand";

/** The slice of AudioContext the synth uses (injectable for tests). */
export interface MinimalAudioContext {
  state: string;
  currentTime: number;
  destination: unknown;
  resume(): unknown;
  createOscillator(): {
    type: OscillatorType;
    frequency: { value: number };
    connect(node: unknown): void;
    start(when: number): void;
    stop(when: number): void;
  };
  createGain(): {
    gain: {
      setValueAtTime(v: number, t: number): void;
      linearRampToValueAtTime(v: number, t: number): void;
      exponentialRampToValueAtTime(v: number, t: number): void;
    };
    connect(node: unknown): void;
  };
}

export interface StageAudioOptions {
  /** Start muted (the sound toggle flips this later). */
  muted?: boolean;
  /** Injectable factory (tests); defaults to the platform AudioContext. */
  createContext?: () => MinimalAudioContext;
}

function defaultContextFactory(): MinimalAudioContext | null {
  const g = globalThis as Record<string, unknown>;
  const Ctor = (g.AudioContext ?? g.webkitAudioContext) as
    | (new () => MinimalAudioContext)
    | undefined;
  return Ctor ? new Ctor() : null;
}

export class StageAudio {
  private muted: boolean;
  private readonly factory: () => MinimalAudioContext | null;
  private ctx: MinimalAudioContext | null = null;

  constructor(options: StageAudioOptions = {}) {
    this.muted = options.muted ?? false;
    this.factory = options.createContext ?? defaultContextFactory;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /**
   * The prototype's `snd(fn)` guard: skip when muted, lazily create the
   * context, resume if suspended, and swallow every failure — sound must
   * never break a lesson.
   */
  private withContext(fn: (ctx: MinimalAudioContext) => void): void {
    if (this.muted) return;
    try {
      if (!this.ctx) this.ctx = this.factory();
      if (!this.ctx) return;
      if (this.ctx.state === "suspended") void this.ctx.resume();
      fn(this.ctx);
    } catch {
      // Sound is always optional.
    }
  }

  /** The prototype's `tone(ac, f, t0, d, type, g)` envelope, verbatim. */
  private tone(ctx: MinimalAudioContext, spec: StageToneSpec): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.value = spec.freq;
    const t = ctx.currentTime + spec.at;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(spec.gain, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + spec.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + spec.dur + 0.05);
  }

  /** Play a named cue from the SPECS §4 map (pick/snap/tap/tick/soft/chime/win). */
  cue(name: StageSoundCue): void {
    this.withContext((ctx) => {
      for (const spec of STAGE_SOUND[name]) this.tone(ctx, spec);
    });
  }

  /** Rising per-item count tone; `n` is the 1-based placement order. */
  count(n: number): void {
    this.withContext((ctx) => this.tone(ctx, stageCountTone(n)));
  }

  /** Single authored tone (e.g. an order step's per-pick `tones` entry). */
  note(freq: number, dur = 0.3): void {
    this.withContext((ctx) => this.tone(ctx, { freq, at: 0, dur, type: "sine", gain: 0.06 }));
  }

  /** Rhythm pad voice (pad index into SPECS §4 pad frequencies). */
  pad(index: number): void {
    const freq = STAGE_PAD_FREQS[index % STAGE_PAD_FREQS.length];
    this.withContext((ctx) =>
      this.tone(ctx, { freq, at: 0, dur: 0.3, type: "sine", gain: 0.06 }),
    );
  }

  /** Chord voice — C / F / G / Am triad on the root from SPECS §4. */
  chord(name: keyof typeof STAGE_CHORD_ROOTS): void {
    const root = STAGE_CHORD_ROOTS[name];
    const minor = name === "Am";
    const third = root * (minor ? 6 / 5 : 5 / 4);
    const fifth = root * (3 / 2);
    this.withContext((ctx) => {
      for (const freq of [root, third, fifth]) {
        this.tone(ctx, { freq, at: 0, dur: 0.5, type: "sine", gain: 0.04 });
      }
    });
  }
}
