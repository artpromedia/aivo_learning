import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { composeExplainerScript, deriveExplainerProfile, type ExplainerScene } from "@aivo/lesson-media";
import {
  alignCaptionsToSpeech,
  auditPaletteContrast,
  contrastRatio,
  layoutScene,
  LibfliteLocalFallbackProvider,
  renderExplainerVideo,
  renderNarrationCaptionsAndTranscript,
  RenderRefusal,
  speechIntervalsFrom,
} from "../src/index.js";
import { getTemplateById } from "../../lesson-shell/src/templates/index.js";

function hasFfmpeg(): boolean {
  try {
    const filters = execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8" });
    return /\bflite\b/.test(filters);
  } catch {
    return false;
  }
}
const FFMPEG = hasFfmpeg();

const PROFILE = deriveExplainerProfile({
  renderProfile: { readAloudAuto: false, chunking: false, reducedChoices: false, largeText: false, visualsFirst: true, simplifiedCopy: false, confidenceGoal: false, extraWaitTime: false },
  pacing: "moderate",
  locale: "en",
  tutorSlug: "nova",
});

function novaScript() {
  const t = getTemplateById("nova.comparing-fractions.v1")!;
  return composeExplainerScript({
    lesson: t.lesson as never,
    profile: PROFILE,
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: t.id,
    lessonVersion: t.version,
    lessonContentHash: "sha256:" + "a".repeat(64),
  });
}

describe("palette + layout", () => {
  it("every text pair clears WCAG AA 4.5:1", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 0);
    expect(auditPaletteContrast().every((c) => c.passes)).toBe(true);
  });

  it("draws only storyboard strings and reports an impossible diagram instead of drawing it", () => {
    const scene: ExplainerScene = {
      id: "s1",
      kind: "concept",
      label: "The big idea",
      durationMs: 5000,
      cues: [{ atMs: 0, durationMs: 2000, text: "Thirds are bigger than fourths." }],
      onScreenText: ["numerator"],
      visual: { type: "bars", bars: [{ den: 4, fill: 5, label: "5/4?" }] },
      motionLevel: "none",
      accessibilityDescription: "A bar",
      lessonFactRefs: ["steps[3]"],
    };
    const layout = layoutScene(scene, { tutorName: "Nova" });
    expect(layout.findings.map((f) => f.kind)).toContain("invalid_visual");
    expect(layout.svg).not.toContain("<image");
    expect(layout.renderedStrings).toEqual(expect.arrayContaining(["The big idea", "numerator", "5/4?"]));
  });

  it("an over-long block is reported as overflow, never clipped silently", () => {
    const scene: ExplainerScene = {
      id: "s2",
      kind: "concept",
      label: "Long",
      durationMs: 5000,
      cues: [{ atMs: 0, durationMs: 2000, text: "x" }],
      onScreenText: [],
      visual: { type: "goalCard", text: "word ".repeat(200).trim() },
      motionLevel: "none",
      accessibilityDescription: "A card",
      lessonFactRefs: ["byEnd"],
    };
    expect(layoutScene(scene, { tutorName: "Nova" }).findings.some((f) => f.kind === "overflow")).toBe(true);
  });
});

describe("caption ↔ speech alignment (pure)", () => {
  it("parses silencedetect output into speech intervals", () => {
    const stderr = "[silencedetect] silence_start: 0\n[silencedetect] silence_end: 0.5\n[silencedetect] silence_start: 2.1\n[silencedetect] silence_end: 2.6\n";
    expect(speechIntervalsFrom(stderr, 4000)).toEqual([
      { start: 500, end: 2100 },
      { start: 2600, end: 4000 },
    ]);
  });

  it("flags a caption with no audio and speech with no caption", () => {
    const ok = alignCaptionsToSpeech([{ start: 0, end: 2000 }], [{ start: 200, end: 1800 }]);
    expect(ok.passed).toBe(true);
    const silentCue = alignCaptionsToSpeech([{ start: 0, end: 2000 }, { start: 3000, end: 5000 }], [{ start: 200, end: 1800 }]);
    expect(silentCue.passed).toBe(false);
    const orphan = alignCaptionsToSpeech([{ start: 0, end: 2000 }], [{ start: 200, end: 1800 }, { start: 6000, end: 8000 }]);
    expect(orphan.passed).toBe(false);
  });
});

describe("language integrity", () => {
  it("refuses to narrate a language the speech engine cannot speak, instead of relabelling English", async () => {
    const script = { ...novaScript(), locale: "ja" };
    await expect(renderExplainerVideo(script)).rejects.toBeInstanceOf(RenderRefusal);
  });
});

describe.skipIf(!FFMPEG)("real deterministic render (FFmpeg + libflite present)", () => {
  it("slows the measured narration and its caption when the storyboard specifies early-reader pace", async () => {
    const script = novaScript();
    const scene = script.scenes.find((scene) => scene.kind === "concept")!;
    const cue = scene.cues.find((cue) => cue.text.split(/\s+/).length > 8)!;
    const oneCue = { ...script, scenes: [{ ...scene, cues: [cue] }] };
    const narrationProvider = new LibfliteLocalFallbackProvider();
    const runs = await Promise.all([
      renderNarrationCaptionsAndTranscript(oneCue, { narrationProvider }),
      renderNarrationCaptionsAndTranscript({ ...oneCue, narrationPace: "early_reader" }, { narrationProvider }),
    ]);
    try {
      const [standard, early] = runs;
      const standardCue = standard!.timeline.scenes[0]!.cues[0]!;
      const earlyCue = early!.timeline.scenes[0]!.cues[0]!;
      expect(earlyCue.text).toBe(standardCue.text);
      expect(earlyCue.endMs).toBeGreaterThan(standardCue.endMs);
    } finally {
      await Promise.all(runs.map(({ outDir }) => rm(outDir, { recursive: true, force: true })));
    }
  });

  it("produces playable renditions whose captions match the actual narration audio", async () => {
    const script = novaScript();
    const result = await renderExplainerVideo(script, { stepTimeoutMs: 60_000, encodeTimeoutMs: 240_000 });
    const failed = result.qc.checks.filter((c) => !c.passed);
    expect(failed, JSON.stringify(failed)).toEqual([]);
    expect(result.qc.passed).toBe(true);
    const kinds = result.artifacts.map((a) => a.kind).sort();
    expect(kinds).toEqual(["audio", "captions", "low_data_mp4", "mp4", "poster", "transcript"]);
    const mp4 = result.artifacts.find((a) => a.kind === "mp4")!;
    expect(mp4.bytes).toBeGreaterThan(20_000);
    expect(mp4.checksum).toMatch(/^sha256:[0-9a-f]{64}$/);
    // The file is a real MP4 (ftyp box) — never a storyboard relabelled.
    const head = (await readFile(mp4.path)).subarray(4, 8).toString("latin1");
    expect(head).toBe("ftyp");
    const vtt = await readFile(result.artifacts.find((a) => a.kind === "captions")!.path, "utf8");
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    expect(vtt).toContain("Language: en");
    // Every storyboard cue is captioned, in order.
    const cueCount = script.scenes.reduce((a, s) => a + s.cues.length, 0);
    expect(result.timeline.scenes.flatMap((s) => s.cues)).toHaveLength(cueCount);
    // The encoded timeline is measured from audio; the planned one is kept beside it.
    expect(result.timeline.plannedDurationMs).toBe(script.totalDurationMs);
    expect(result.timeline.encodedDurationMs).toBeGreaterThan(20_000);
  });
});

describe("text measurement uses the real font metrics", () => {
  it("never under-measures bold DejaVu Sans (regression: clipped key-word chip)", async () => {
    const { measureText } = await import("../src/layout.js");
    // 428.1px is the font's own advance for this string at 26px bold (PIL getlength).
    expect(measureText("numerator — the top number", 26, "bold")).toBeGreaterThanOrEqual(428.1);
    // Unknown glyphs measure as a full em: unknown text wraps early, never overflows.
    expect(measureText("漢字", 20)).toBeGreaterThanOrEqual(40);
  });

  it("wraps key-word chips onto a second row instead of dropping one", () => {
    const scene: ExplainerScene = {
      id: "s3",
      kind: "concept",
      label: "The big idea",
      durationMs: 5000,
      cues: [{ atMs: 0, durationMs: 2000, text: "x" }],
      onScreenText: ["numerator — the top number", "denominator — the bottom number"],
      motionLevel: "none",
      accessibilityDescription: "Words",
      lessonFactRefs: ["steps[3]"],
    };
    const layout = layoutScene(scene, { tutorName: "Nova" });
    expect(layout.findings).toEqual([]);
    expect(layout.renderedStrings).toEqual(expect.arrayContaining(["numerator — the top number", "denominator — the bottom number"]));
  });
});
