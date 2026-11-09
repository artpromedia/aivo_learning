import { describe, expect, it } from "vitest";
import { STAGE_SOUND } from "@aivo/brand";
import { StageAudio, type MinimalAudioContext } from "../sound.js";

interface RecordedTone {
  type: OscillatorType;
  freq: number;
  start: number;
}

function mockContext(recorded: RecordedTone[], state = "running"): MinimalAudioContext {
  return {
    state,
    currentTime: 0,
    destination: {},
    resume() {
      this.state = "running";
      return Promise.resolve();
    },
    createOscillator() {
      const tone: RecordedTone = { type: "sine", freq: 0, start: -1 };
      return {
        get type() {
          return tone.type;
        },
        set type(v: OscillatorType) {
          tone.type = v;
        },
        frequency: {
          get value() {
            return tone.freq;
          },
          set value(v: number) {
            tone.freq = v;
          },
        },
        connect() {},
        start(when: number) {
          tone.start = when;
          recorded.push(tone);
        },
        stop() {},
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      };
    },
  };
}

describe("StageAudio", () => {
  it("plays the SPECS §4 cues verbatim (win = rising 523/659/784/1047 arpeggio)", () => {
    const tones: RecordedTone[] = [];
    const audio = new StageAudio({ createContext: () => mockContext(tones) });
    audio.cue("win");
    expect(tones.map((t) => t.freq)).toEqual([523, 659, 784, 1047]);
    expect(tones.map((t) => t.start)).toEqual([0, 0.11, 0.22, 0.33]);
  });

  it("count(n) rises per item: 440·1.122ⁿ", () => {
    const tones: RecordedTone[] = [];
    const audio = new StageAudio({ createContext: () => mockContext(tones) });
    audio.count(1);
    audio.count(2);
    expect(tones[0].freq).toBeCloseTo(440 * 1.122, 5);
    expect(tones[1].freq).toBeCloseTo(440 * 1.122 ** 2, 5);
  });

  it("muted runs are silent and never touch the AudioContext", () => {
    const tones: RecordedTone[] = [];
    let created = 0;
    const audio = new StageAudio({
      muted: true,
      createContext: () => {
        created += 1;
        return mockContext(tones);
      },
    });
    for (const cue of Object.keys(STAGE_SOUND) as Array<keyof typeof STAGE_SOUND>) {
      audio.cue(cue);
    }
    audio.count(3);
    audio.pad(0);
    audio.chord("C");
    expect(tones).toHaveLength(0);
    expect(created).toBe(0);
    expect(audio.toggleMuted()).toBe(false);
    audio.cue("tap");
    expect(tones).toHaveLength(1);
  });

  it("no-ops safely when the platform has no AudioContext", () => {
    const audio = new StageAudio({ createContext: () => null as never });
    expect(() => audio.cue("snap")).not.toThrow();
  });

  it("resumes a suspended context before playing (autoplay policies)", () => {
    const tones: RecordedTone[] = [];
    const ctx = mockContext(tones, "suspended");
    const audio = new StageAudio({ createContext: () => ctx });
    audio.cue("pick");
    expect(ctx.state).toBe("running");
    expect(tones.map((t) => t.type)).toEqual(["triangle"]);
    expect(tones[0].freq).toBe(392);
  });

  it("chords voice C major and A minor triads from the SPECS roots", () => {
    const tones: RecordedTone[] = [];
    const audio = new StageAudio({ createContext: () => mockContext(tones) });
    audio.chord("C");
    audio.chord("Am");
    expect(tones.map((t) => Math.round(t.freq))).toEqual([
      262,
      Math.round(262 * 1.25),
      Math.round(262 * 1.5),
      440,
      Math.round(440 * 1.2),
      Math.round(440 * 1.5),
    ]);
  });
});
