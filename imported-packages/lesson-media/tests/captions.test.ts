import { describe, expect, it } from "vitest";
import { composeExplainerScript } from "../src/compose.js";
import {
  buildWebVtt,
  cueAt,
  globalCues,
  remainingSeconds,
  sceneAt,
  validateCaptionTiming,
  wrapCaption,
} from "../src/captions.js";
import { composeArgs } from "./fixtures.js";

const script = composeExplainerScript(composeArgs());

describe("caption timeline", () => {
  it("flattens scene cues to a monotonic global timeline", () => {
    const cues = globalCues(script);
    expect(cues.length).toBeGreaterThan(6);
    expect(validateCaptionTiming(cues)).toEqual([]);
    expect(cues[0].startMs).toBe(0);
  });

  it("cueAt finds the active cue and lingers between cues", () => {
    const cues = globalCues(script);
    expect(cueAt(cues, 0)!.text).toBe(cues[0].text);
    const last = cues.at(-1)!;
    expect(cueAt(cues, last.endMs + 500)!.text).toBe(last.text);
  });

  it("sceneAt reports the scene for seek-bar labels", () => {
    expect(sceneAt(script, 0).index).toBe(0);
    const total = script.totalDurationMs;
    expect(sceneAt(script, total - 1).index).toBe(script.scenes.length - 1);
  });

  it("remainingSeconds renders honest word-source data", () => {
    expect(remainingSeconds(90_000, 50_000)).toBe(40);
    expect(remainingSeconds(90_000, 95_000)).toBe(0);
  });
});

describe("wrapCaption", () => {
  it("wraps to the standard 2×32 format without breaking words", () => {
    const lines = wrapCaption("The bottom number tells how many equal pieces we made", 32, 2);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(32);
    expect(lines.join(" ")).toBe("The bottom number tells how many equal pieces we made");
  });

  it("never drops words even when text overflows the line budget", () => {
    const text = Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ");
    const lines = wrapCaption(text, 20, 2);
    expect(lines.join(" ")).toBe(text);
  });
});

describe("WebVTT serialization", () => {
  it("produces a valid WEBVTT document with one cue block per narration cue", () => {
    const vtt = buildWebVtt(script);
    expect(vtt.startsWith("WEBVTT\n")).toBe(true);
    const blocks = vtt.trim().split("\n\n").slice(1);
    expect(blocks.length).toBe(globalCues(script).length);
    expect(blocks[0]).toMatch(/00:00:00\.000 --> 00:00:0\d\.\d{3}/);
  });
});
